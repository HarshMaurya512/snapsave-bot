import fs from 'fs';
import os from 'os';
import path from 'path';
import sharp from 'sharp';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  FileManagerService,
  generateDefaultFileName,
  inspectImageBuffer,
  resolveUniquePath
} from '../electron/services/fileManager';
import { DetectedScreenshot } from '../electron/types';

async function makeTestPng(color: { r: number; g: number; b: number }): Promise<Buffer> {
  return sharp({
    create: {
      width: 120,
      height: 80,
      channels: 4,
      background: { ...color, alpha: 1 }
    }
  })
    .png()
    .toBuffer();
}

describe('FileManagerService', () => {
  let tmpRoot: string;
  let srcDir: string;
  let dstDir: string;
  let stagingDir: string;
  let fileManager: FileManagerService;

  beforeEach(() => {
    tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'snapsave-fm-'));
    srcDir = path.join(tmpRoot, 'src');
    dstDir = path.join(tmpRoot, 'dst');
    stagingDir = path.join(tmpRoot, 'staging');
    fs.mkdirSync(srcDir, { recursive: true });
    fs.mkdirSync(dstDir, { recursive: true });
    fileManager = new FileManagerService(stagingDir);
  });

  afterEach(() => {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  it('generates formatted timestamp filenames', () => {
    const dt = new Date(2026, 11, 15, 9, 5, 7);
    expect(generateDefaultFileName(dt)).toBe('Screenshot_2026-12-15_09-05-07');
  });

  it('prevents overwriting existing files using incremental suffixes', () => {
    fs.writeFileSync(path.join(dstDir, 'capture.png'), 'existing-1');
    fs.writeFileSync(path.join(dstDir, 'capture_1.png'), 'existing-2');

    const candidate = resolveUniquePath(dstDir, 'capture', '.png');
    expect(path.basename(candidate)).toBe('capture_2.png');
  });

  it('saves and converts PNG to WebP and JPG, verifying destination before removing original', async () => {
    const pngBuf = await makeTestPng({ r: 30, g: 144, b: 255 });
    const origPath = path.join(srcDir, 'orig.png');
    fs.writeFileSync(origPath, pngBuf);

    const inspected = await inspectImageBuffer(pngBuf);
    const detected: DetectedScreenshot = {
      id: 'test-1',
      source: 'folder',
      sourceAppHint: 'Snipping Tool / Windows',
      originalPath: origPath,
      fileName: 'MyCapture',
      originalExt: '.png',
      previewDataUrl: inspected.previewDataUrl,
      width: inspected.width,
      height: inspected.height,
      byteSize: inspected.byteSize,
      detectedAt: new Date().toISOString(),
      hash: inspected.hash
    };

    const ignored: string[] = [];
    const webpRes = await fileManager.saveScreenshot({
      detected,
      request: {
        id: 'test-1',
        destinationFolder: dstDir,
        fileName: 'MyCapture',
        format: 'webp'
      },
      keepOriginalFile: false,
      registerIgnorePath: (p) => ignored.push(p)
    });

    expect(webpRes.success).toBe(true);
    expect(webpRes.savedPath).toBe(path.join(dstDir, 'MyCapture.webp'));
    expect(fs.existsSync(webpRes.savedPath!)).toBe(true);
    // Original should be safely removed after verified copy
    expect(fs.existsSync(origPath)).toBe(false);
    expect(ignored).toContain(webpRes.savedPath);

    const meta = await sharp(fs.readFileSync(webpRes.savedPath!)).metadata();
    expect(meta.format).toBe('webp');
    expect(meta.width).toBe(120);
  });

  it('keeps original file when keepOriginalFile is true and supports JPG conversion', async () => {
    const pngBuf = await makeTestPng({ r: 250, g: 80, b: 40 });
    const origPath = path.join(srcDir, 'keep.png');
    fs.writeFileSync(origPath, pngBuf);
    const inspected = await inspectImageBuffer(pngBuf);

    const detected: DetectedScreenshot = {
      id: 'test-2',
      source: 'folder',
      sourceAppHint: 'ShareX',
      originalPath: origPath,
      fileName: 'KeepCapture',
      originalExt: '.png',
      previewDataUrl: inspected.previewDataUrl,
      width: inspected.width,
      height: inspected.height,
      byteSize: inspected.byteSize,
      detectedAt: new Date().toISOString(),
      hash: inspected.hash
    };

    const jpgRes = await fileManager.saveScreenshot({
      detected,
      request: {
        id: 'test-2',
        destinationFolder: dstDir,
        fileName: 'KeepCapture',
        format: 'jpg'
      },
      keepOriginalFile: true,
      registerIgnorePath: () => {}
    });

    expect(jpgRes.success).toBe(true);
    expect(jpgRes.savedPath).toBe(path.join(dstDir, 'KeepCapture.jpg'));
    expect(fs.existsSync(origPath)).toBe(true);
    const meta = await sharp(fs.readFileSync(jpgRes.savedPath!)).metadata();
    expect(meta.format).toBe('jpeg');
  });

  it('fails safely without touching original when source bytes are missing', async () => {
    const detected: DetectedScreenshot = {
      id: 'missing-1',
      source: 'folder',
      sourceAppHint: 'Monitored Folder',
      originalPath: path.join(srcDir, 'does-not-exist.png'),
      fileName: 'Missing',
      originalExt: '.png',
      previewDataUrl: '',
      width: 10,
      height: 10,
      byteSize: 100,
      detectedAt: new Date().toISOString(),
      hash: 'abc'
    };

    const res = await fileManager.saveScreenshot({
      detected,
      request: {
        id: 'missing-1',
        destinationFolder: dstDir,
        fileName: 'Missing',
        format: 'original'
      },
      keepOriginalFile: false,
      registerIgnorePath: () => {}
    });

    expect(res.success).toBe(false);
    expect(res.error).toBeTruthy();
  });
});
