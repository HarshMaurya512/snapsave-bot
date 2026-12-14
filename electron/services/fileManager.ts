import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import sharp from 'sharp';
import {
  DetectedScreenshot,
  ImageFormat,
  SaveScreenshotRequest,
  SaveScreenshotResult,
  ScreenshotRecord
} from '../types';
import { sanitizeFileName } from '../ipc/validators';

export function generateDefaultFileName(date = new Date()): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `Screenshot_${yyyy}-${mm}-${dd}_${hh}-${min}-${ss}`;
}

export function normalizeExtension(ext: string): string {
  const lower = ext.toLowerCase();
  if (!lower.startsWith('.')) return `.${lower}`;
  return lower;
}

export function resolveUniquePath(folder: string, baseName: string, ext: string): string {
  const safeBase = sanitizeFileName(baseName);
  const normExt = normalizeExtension(ext);
  const firstCandidate = path.join(folder, `${safeBase}${normExt}`);
  if (!fs.existsSync(firstCandidate)) {
    return firstCandidate;
  }

  for (let i = 1; i <= 9999; i++) {
    const candidate = path.join(folder, `${safeBase}_${i}${normExt}`);
    if (!fs.existsSync(candidate)) {
      return candidate;
    }
  }

  return path.join(folder, `${safeBase}_${Date.now()}${normExt}`);
}

export interface InspectedImage {
  width: number;
  height: number;
  format: string;
  byteSize: number;
  hash: string;
  previewDataUrl: string;
  thumbnailDataUrl: string;
}

export async function inspectImageBuffer(buffer: Buffer): Promise<InspectedImage> {
  const hash = crypto.createHash('sha256').update(buffer).digest('hex');
  const image = sharp(buffer, { failOn: 'none' });
  const metadata = await image.metadata();

  const width = metadata.width || 0;
  const height = metadata.height || 0;
  const format = metadata.format || 'png';

  const previewBuffer = await sharp(buffer, { failOn: 'none' })
    .resize({ width: 640, height: 400, fit: 'inside', withoutEnlargement: true })
    .png({ compressionLevel: 6 })
    .toBuffer();

  const thumbBuffer = await sharp(buffer, { failOn: 'none' })
    .resize({ width: 280, height: 180, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 78 })
    .toBuffer();

  return {
    width,
    height,
    format,
    byteSize: buffer.length,
    hash,
    previewDataUrl: `data:image/png;base64,${previewBuffer.toString('base64')}`,
    thumbnailDataUrl: `data:image/webp;base64,${thumbBuffer.toString('base64')}`
  };
}

export function getTargetExtension(originalExt: string, format: ImageFormat): string {
  if (format === 'original') {
    const norm = normalizeExtension(originalExt || '.png');
    if (['.png', '.jpg', '.jpeg', '.webp'].includes(norm)) {
      return norm;
    }
    return '.png';
  }
  if (format === 'jpg') return '.jpg';
  if (format === 'webp') return '.webp';
  return '.png';
}

export async function convertImageBuffer(buffer: Buffer, targetExt: string): Promise<Buffer> {
  const norm = normalizeExtension(targetExt);
  const pipeline = sharp(buffer, { failOn: 'none' });

  if (norm === '.jpg' || norm === '.jpeg') {
    return pipeline.flatten({ background: { r: 255, g: 255, b: 255 } }).jpeg({ quality: 92 }).toBuffer();
  }
  if (norm === '.webp') {
    return pipeline.webp({ quality: 90 }).toBuffer();
  }
  return pipeline.png({ compressionLevel: 6 }).toBuffer();
}

export class FileManagerService {
  private stagingDir: string;

  constructor(stagingDir: string) {
    this.stagingDir = stagingDir;
    fs.mkdirSync(this.stagingDir, { recursive: true });
  }

  async stageBuffer(id: string, buffer: Buffer): Promise<string> {
    const stagedPath = path.join(this.stagingDir, `${id}.png`);
    await fs.promises.writeFile(stagedPath, buffer);
    return stagedPath;
  }

  cleanupStagedFile(stagedPath?: string): void {
    if (!stagedPath) return;
    try {
      const resolved = path.resolve(stagedPath);
      const resolvedStaging = path.resolve(this.stagingDir);
      if (resolved.startsWith(resolvedStaging) && fs.existsSync(resolved)) {
        fs.unlinkSync(resolved);
      }
    } catch {
      // Ignore cleanup errors
    }
  }

  async saveScreenshot(params: {
    detected: DetectedScreenshot;
    sourceBuffer?: Buffer;
    request: SaveScreenshotRequest;
    keepOriginalFile: boolean;
    registerIgnorePath: (filePath: string) => void;
  }): Promise<SaveScreenshotResult> {
    const { detected, request, keepOriginalFile, registerIgnorePath } = params;
    let tempDestPath: string | null = null;

    try {
      if (!fs.existsSync(request.destinationFolder)) {
        fs.mkdirSync(request.destinationFolder, { recursive: true });
      }

      // Check destination folder write access
      await fs.promises.access(request.destinationFolder, fs.constants.W_OK);

      // Load source bytes
      let inputBuffer: Buffer;
      if (params.sourceBuffer && params.sourceBuffer.length > 0) {
        inputBuffer = params.sourceBuffer;
      } else if (detected.originalPath && fs.existsSync(detected.originalPath)) {
        inputBuffer = await fs.promises.readFile(detected.originalPath);
      } else {
        return {
          success: false,
          error: 'Source screenshot is no longer available on disk.'
        };
      }

      const targetExt = getTargetExtension(detected.originalExt, request.format);
      const finalPath = resolveUniquePath(request.destinationFolder, request.fileName, targetExt);

      // Prevent watcher from re-detecting the file we write
      registerIgnorePath(finalPath);

      let outputBuffer: Buffer;
      const origNorm = normalizeExtension(detected.originalExt || '.png');
      if (request.format === 'original' && targetExt === origNorm) {
        outputBuffer = inputBuffer;
      } else {
        outputBuffer = await convertImageBuffer(inputBuffer, targetExt);
      }

      // Write to a temporary file inside the destination directory first
      tempDestPath = path.join(
        request.destinationFolder,
        `.snapsave_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.tmp`
      );
      registerIgnorePath(tempDestPath);

      await fs.promises.writeFile(tempDestPath, outputBuffer);

      // Verify destination temporary file before moving into final place
      const stat = await fs.promises.stat(tempDestPath);
      if (!stat.isFile() || stat.size === 0) {
        throw new Error('Destination verification failed: written file is empty.');
      }

      // Read back via Buffer (avoids libvips holding a Windows file lock on tempDestPath)
      const verifiedBuffer = await fs.promises.readFile(tempDestPath);
      const verifiedMeta = await sharp(verifiedBuffer, { failOn: 'none' }).metadata();
      if (!verifiedMeta.width || !verifiedMeta.height) {
        throw new Error('Destination verification failed: image metadata invalid.');
      }

      // Re-check uniqueness right before rename in case of race condition
      const safeFinalPath = fs.existsSync(finalPath)
        ? resolveUniquePath(request.destinationFolder, request.fileName, targetExt)
        : finalPath;
      registerIgnorePath(safeFinalPath);

      await fs.promises.rename(tempDestPath, safeFinalPath);
      tempDestPath = null;

      // Final verification on destination path
      const finalStat = await fs.promises.stat(safeFinalPath);
      if (!finalStat.isFile() || finalStat.size === 0) {
        throw new Error('Final destination file verification failed.');
      }

      // Generate compact thumbnail for history
      const thumbBuf = await sharp(outputBuffer, { failOn: 'none' })
        .resize({ width: 280, height: 180, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 75 })
        .toBuffer();

      // Only delete original AFTER destination copy is completely verified
      if (detected.source === 'folder' && detected.originalPath && !keepOriginalFile) {
        const srcNorm = path.normalize(detected.originalPath).toLowerCase();
        const dstNorm = path.normalize(safeFinalPath).toLowerCase();
        if (srcNorm !== dstNorm && fs.existsSync(detected.originalPath)) {
          try {
            await fs.promises.unlink(detected.originalPath);
          } catch {
            // Non-fatal: destination is already safely saved and verified
          }
        }
      } else if (detected.source === 'clipboard' && detected.originalPath) {
        this.cleanupStagedFile(detected.originalPath);
      }

      const record: ScreenshotRecord = {
        id: detected.id,
        fileName: path.basename(safeFinalPath),
        savedPath: safeFinalPath,
        destinationFolder: request.destinationFolder,
        format: targetExt.replace('.', '').toUpperCase(),
        width: verifiedMeta.width || detected.width,
        height: verifiedMeta.height || detected.height,
        byteSize: finalStat.size,
        source: detected.source,
        sourceAppHint: detected.sourceAppHint,
        savedAt: new Date().toISOString(),
        thumbnailDataUrl: `data:image/webp;base64,${thumbBuf.toString('base64')}`,
        existsOnDisk: true
      };

      return {
        success: true,
        savedPath: safeFinalPath,
        record
      };
    } catch (err) {
      if (tempDestPath && fs.existsSync(tempDestPath)) {
        try {
          fs.unlinkSync(tempDestPath);
        } catch {
          // Ignore temp cleanup failure
        }
      }
      return {
        success: false,
        error: err instanceof Error ? err.message : 'Failed to save screenshot safely.'
      };
    }
  }
}
