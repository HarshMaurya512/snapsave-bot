import fs from 'fs';
import os from 'os';
import path from 'path';
import sharp from 'sharp';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  RecentHashTracker,
  ScreenshotWatcherService
} from '../electron/services/screenshotWatcher';
import { ClipboardWatcherService } from '../electron/services/clipboardWatcher';
import { DetectedScreenshot } from '../electron/types';

async function makeUniquePng(seed: number): Promise<Buffer> {
  return sharp({
    create: {
      width: 64,
      height: 64,
      channels: 4,
      background: { r: (seed * 47) % 255, g: (seed * 83) % 255, b: (seed * 131) % 255, alpha: 1 }
    }
  })
    .png()
    .toBuffer();
}

describe('ScreenshotWatcherService & ClipboardWatcherService', () => {
  let tmpDir: string;
  let watchDir: string;
  let watcher: ScreenshotWatcherService;
  let hashTracker: RecentHashTracker;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'snapsave-watch-'));
    watchDir = path.join(tmpDir, 'Screenshots');
    fs.mkdirSync(watchDir, { recursive: true });
    hashTracker = new RecentHashTracker(10000);
    watcher = new ScreenshotWatcherService({
      hashTracker,
      stabilizeIntervalMs: 30,
      stabilizeAttempts: 10
    });
  });

  afterEach(async () => {
    await watcher.stop();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('detects new screenshots, ignores self-saved paths, and handles rapid consecutive captures', async () => {
    const detectedList: DetectedScreenshot[] = [];
    watcher.on('screenshot', ({ detected }: { detected: DetectedScreenshot }) => {
      detectedList.push(detected);
    });

    watcher.start([watchDir]);
    // Give chokidar a moment to initialize watch handles on Windows
    await new Promise((r) => setTimeout(r, 250));

    // Ignored path (simulates SnapSave writing its own file)
    const ignoredFile = path.join(watchDir, 'self_saved.png');
    watcher.registerIgnorePath(ignoredFile);
    fs.writeFileSync(ignoredFile, await makeUniquePng(99));

    // Ignored non-image file
    fs.writeFileSync(path.join(watchDir, 'notes.txt'), 'not an image');

    // Rapid consecutive screenshots (4 distinct images created back-to-back)
    for (let i = 1; i <= 4; i++) {
      const buf = await makeUniquePng(i);
      fs.writeFileSync(path.join(watchDir, `Screenshot_${i}.png`), buf);
    }

    // Duplicate content in another filename should be deduplicated
    fs.writeFileSync(path.join(watchDir, 'Screenshot_1_dup.png'), await makeUniquePng(1));

    await new Promise((r) => setTimeout(r, 900));

    expect(detectedList.length).toBe(4);
    expect(detectedList.every((d) => d.source === 'folder')).toBe(true);
    expect(detectedList.some((d) => d.originalPath === ignoredFile)).toBe(false);
  });

  it('handles missing folders gracefully without crashing', () => {
    const missingDir = path.join(tmpDir, 'NonExistentFolder');
    expect(() => watcher.start([missingDir])).not.toThrow();
  });

  it('detects clipboard screenshots and deduplicates against recent folder hashes', async () => {
    let currentPng: Buffer | null = await makeUniquePng(10);
    const clipWatcher = new ClipboardWatcherService({
      hashTracker,
      pollIntervalMs: 100,
      provider: {
        availableFormats: () => (currentPng ? ['image/png'] : []),
        readImagePng: () => currentPng
      }
    });

    const events: DetectedScreenshot[] = [];
    clipWatcher.on('screenshot', ({ detected }: { detected: DetectedScreenshot }) => {
      events.push(detected);
    });

    // Startup should seed initial clipboard image and NOT emit
    clipWatcher.start();
    await clipWatcher.tick();
    expect(events.length).toBe(0);

    // New clipboard image should emit
    currentPng = await makeUniquePng(20);
    await clipWatcher.tick();
    expect(events.length).toBe(1);
    expect(events[0].source).toBe('clipboard');

    // Same image again should NOT emit
    await clipWatcher.tick();
    expect(events.length).toBe(1);

    // Pause prevents emission
    clipWatcher.setPaused(true);
    currentPng = await makeUniquePng(30);
    await clipWatcher.tick();
    expect(events.length).toBe(1);

    clipWatcher.stop();
  });
});
