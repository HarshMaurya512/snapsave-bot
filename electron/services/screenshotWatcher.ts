import crypto from 'crypto';
import { EventEmitter } from 'events';
import fs from 'fs';
import path from 'path';
import chokidar, { FSWatcher } from 'chokidar';
import { DetectedScreenshot } from '../types';
import { generateDefaultFileName, inspectImageBuffer } from './fileManager';

const SUPPORTED_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp']);

export class RecentHashTracker {
  private hashes = new Map<string, number>();
  private ttlMs: number;

  constructor(ttlMs = 10000) {
    this.ttlMs = ttlMs;
  }

  has(hash: string): boolean {
    this.prune();
    return this.hashes.has(hash);
  }

  record(hash: string): void {
    this.prune();
    this.hashes.set(hash, Date.now());
  }

  private prune(): void {
    const now = Date.now();
    for (const [k, ts] of this.hashes.entries()) {
      if (now - ts > this.ttlMs) {
        this.hashes.delete(k);
      }
    }
  }
}

export function inferSourceAppHint(filePath: string): string {
  const lower = filePath.toLowerCase();
  const base = path.basename(lower);
  if (lower.includes('sharex')) return 'ShareX';
  if (lower.includes('lightshot')) return 'Lightshot';
  if (lower.includes('greenshot')) return 'Greenshot';
  if (lower.includes('screenshots') || base.startsWith('screenshot')) {
    return 'Snipping Tool / Windows';
  }
  return 'Monitored Folder';
}

export async function waitForFileStable(
  filePath: string,
  options?: { maxAttempts?: number; intervalMs?: number }
): Promise<boolean> {
  const maxAttempts = options?.maxAttempts ?? 25;
  const intervalMs = options?.intervalMs ?? 120;

  let lastSize = -1;
  let stableCount = 0;

  for (let i = 0; i < maxAttempts; i++) {
    try {
      if (!fs.existsSync(filePath)) {
        return false;
      }
      const stat = await fs.promises.stat(filePath);
      if (!stat.isFile()) {
        return false;
      }

      // Try opening for read to ensure Windows write lock has been released
      const fh = await fs.promises.open(filePath, 'r');
      await fh.close();

      if (stat.size > 0 && stat.size === lastSize) {
        stableCount += 1;
        if (stableCount >= 2) {
          return true;
        }
      } else {
        stableCount = 0;
        lastSize = stat.size;
      }
    } catch {
      // File may still be locked by writing process; wait and retry
      stableCount = 0;
    }

    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }

  // Final check if file exists and has non-zero size
  try {
    const stat = await fs.promises.stat(filePath);
    return stat.isFile() && stat.size > 0;
  } catch {
    return false;
  }
}

export interface ScreenshotWatcherOptions {
  hashTracker: RecentHashTracker;
  stabilizeIntervalMs?: number;
  stabilizeAttempts?: number;
}

function toCanonicalPath(targetPath: string): string {
  const norm = path.normalize(targetPath);
  try {
    if (fs.existsSync(norm)) {
      return fs.realpathSync.native(norm);
    }
    const parent = path.dirname(norm);
    if (fs.existsSync(parent)) {
      return path.join(fs.realpathSync.native(parent), path.basename(norm));
    }
  } catch {
    // Fallback to normalized path
  }
  return norm;
}

export class ScreenshotWatcherService extends EventEmitter {
  private watcher: FSWatcher | null = null;
  private monitoredFolders: string[] = [];
  private activeWatchedKey = '';
  private ignorePaths = new Map<string, number>();
  private inFlightPaths = new Set<string>();
  private hashTracker: RecentHashTracker;
  private isPaused = false;
  private rescanTimer: NodeJS.Timeout | null = null;
  private stabilizeIntervalMs: number;
  private stabilizeAttempts: number;

  constructor(options: ScreenshotWatcherOptions) {
    super();
    this.hashTracker = options.hashTracker;
    this.stabilizeIntervalMs = options.stabilizeIntervalMs ?? 120;
    this.stabilizeAttempts = options.stabilizeAttempts ?? 25;
  }

  registerIgnorePath(filePath: string, ttlMs = 15000): void {
    const norm = toCanonicalPath(filePath).toLowerCase();
    this.ignorePaths.set(norm, Date.now() + ttlMs);
  }

  private isPathIgnored(filePath: string): boolean {
    const norm = toCanonicalPath(filePath).toLowerCase();
    const expiry = this.ignorePaths.get(norm);
    if (!expiry) return false;
    if (Date.now() > expiry) {
      this.ignorePaths.delete(norm);
      return false;
    }
    return true;
  }

  setPaused(paused: boolean): void {
    this.isPaused = paused;
  }

  start(folders: string[]): void {
    this.monitoredFolders = folders.map((f) => path.normalize(f));
    this.rebuildWatcher();

    if (!this.rescanTimer) {
      // Periodically verify if a previously missing folder (like Pictures/Screenshots) now exists
      this.rescanTimer = setInterval(() => {
        this.rebuildWatcherIfChanged();
      }, 15000);
    }
  }

  updateFolders(folders: string[]): void {
    this.monitoredFolders = folders.map((f) => path.normalize(f));
    this.rebuildWatcher();
  }

  private getReadableFolders(): string[] {
    const readable: string[] = [];
    for (const folder of this.monitoredFolders) {
      try {
        if (fs.existsSync(folder) && fs.statSync(folder).isDirectory()) {
          fs.accessSync(folder, fs.constants.R_OK);
          // Resolve 8.3 short paths (e.g. HARSHM~1) to canonical paths so Windows libuv fs-event never asserts
          const canonical = fs.realpathSync.native(folder);
          readable.push(canonical);
        }
      } catch (err) {
        this.emit('watch-error', {
          folder,
          error: err instanceof Error ? err.message : 'Folder access error'
        });
      }
    }
    return readable;
  }

  private rebuildWatcherIfChanged(): void {
    const readable = this.getReadableFolders();
    const nextKey = readable.map((f) => f.toLowerCase()).sort().join('|');
    if (nextKey !== this.activeWatchedKey) {
      this.rebuildWatcher();
    }
  }

  private rebuildWatcher(): void {
    if (this.watcher) {
      void this.watcher.close();
      this.watcher = null;
    }

    const readable = this.getReadableFolders();
    this.activeWatchedKey = readable.map((f) => f.toLowerCase()).sort().join('|');

    if (readable.length === 0) {
      return;
    }

    this.watcher = chokidar.watch(readable, {
      ignoreInitial: true,
      persistent: true,
      depth: 2,
      awaitWriteFinish: false,
      ignorePermissionErrors: true
    });

    this.watcher.on('add', (filePath) => {
      void this.handlePotentialFile(filePath);
    });

    this.watcher.on('error', (error) => {
      this.emit('watch-error', {
        folder: '',
        error: error instanceof Error ? error.message : String(error)
      });
    });
  }

  async handlePotentialFile(filePath: string): Promise<void> {
    if (this.isPaused) return;

    const norm = path.normalize(filePath);
    const normLower = norm.toLowerCase();
    const baseName = path.basename(norm);

    if (baseName.startsWith('.snapsave_') || baseName.endsWith('.tmp')) {
      return;
    }

    const ext = path.extname(normLower);
    if (!SUPPORTED_EXTENSIONS.has(ext)) {
      return;
    }

    if (this.isPathIgnored(norm) || this.inFlightPaths.has(normLower)) {
      return;
    }

    this.inFlightPaths.add(normLower);

    try {
      const stable = await waitForFileStable(norm, {
        intervalMs: this.stabilizeIntervalMs,
        maxAttempts: this.stabilizeAttempts
      });

      if (!stable || this.isPaused || this.isPathIgnored(norm)) {
        return;
      }

      const buffer = await fs.promises.readFile(norm);
      if (buffer.length === 0) return;

      const quickHash = crypto.createHash('sha256').update(buffer).digest('hex');
      if (this.hashTracker.has(quickHash)) {
        return;
      }
      this.hashTracker.record(quickHash);

      const inspected = await inspectImageBuffer(buffer);
      if (inspected.width === 0 || inspected.height === 0) {
        return;
      }

      const detected: DetectedScreenshot = {
        id: crypto.randomUUID(),
        source: 'folder',
        sourceAppHint: inferSourceAppHint(norm),
        originalPath: norm,
        fileName: generateDefaultFileName(),
        originalExt: ext,
        previewDataUrl: inspected.previewDataUrl,
        width: inspected.width,
        height: inspected.height,
        byteSize: inspected.byteSize,
        detectedAt: new Date().toISOString(),
        hash: inspected.hash
      };

      this.emit('screenshot', { detected, buffer });
    } catch (err) {
      this.emit('watch-error', {
        folder: path.dirname(norm),
        error: err instanceof Error ? err.message : 'Failed reading detected file'
      });
    } finally {
      this.inFlightPaths.delete(normLower);
    }
  }

  async stop(): Promise<void> {
    if (this.rescanTimer) {
      clearInterval(this.rescanTimer);
      this.rescanTimer = null;
    }
    if (this.watcher) {
      await this.watcher.close();
      this.watcher = null;
    }
    this.activeWatchedKey = '';
  }
}
