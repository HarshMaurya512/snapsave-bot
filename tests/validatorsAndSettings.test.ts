import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FolderManagerService } from '../electron/services/folderManager';
import { SettingsService } from '../electron/services/settingsService';
import {
  sanitizeFileName,
  sanitizeFolderName,
  validatePartialSettings,
  validateSaveRequest
} from '../electron/ipc/validators';

describe('Validators, FolderManager, and SettingsService', () => {
  let tmpRoot: string;

  beforeEach(() => {
    tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'snapsave-set-'));
  });

  afterEach(() => {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  it('sanitizes filenames and folder names against Windows invalid characters', () => {
    expect(sanitizeFileName('my:bad/file*name?.png')).toBe('my_bad_file_name_.png');
    expect(sanitizeFolderName('Work<2026>')).toBe('Work2026');
    expect(() => sanitizeFolderName('...')).toThrow();
  });

  it('validates save requests and partial settings strictly', () => {
    const req = validateSaveRequest({
      id: 'abc-123',
      destinationFolder: tmpRoot,
      fileName: 'Shot:1',
      format: 'webp',
      copyToClipboard: true
    });
    expect(req.fileName).toBe('Shot_1');
    expect(req.format).toBe('webp');

    expect(() =>
      validateSaveRequest({
        id: 'abc',
        destinationFolder: 'relative/path',
        fileName: 'test',
        format: 'png'
      })
    ).toThrow();

    const partial = validatePartialSettings({
      theme: 'light',
      popupPosition: 'top-left',
      autoPopup: false
    });
    expect(partial.theme).toBe('light');
    expect(partial.popupPosition).toBe('top-left');
    expect(partial.autoPopup).toBe(false);
  });

  it('creates new folders safely and reports monitored folder statuses', () => {
    const fm = new FolderManagerService();
    const res = fm.createNewFolder(tmpRoot, 'BugReports');
    expect(res.success).toBe(true);
    expect(fs.existsSync(res.createdPath!)).toBe(true);

    const missing = path.join(tmpRoot, 'DoesNotExist');
    const statuses = fm.getMonitoredStatuses([res.createdPath!, missing], [res.createdPath!]);
    expect(statuses[0].exists).toBe(true);
    expect(statuses[0].readable).toBe(true);
    expect(statuses[0].isDefault).toBe(true);
    expect(statuses[1].exists).toBe(false);
  });

  it('persists settings, recent folders, and today/total stats', () => {
    const picturesDir = path.join(tmpRoot, 'Pictures');
    fs.mkdirSync(picturesDir, { recursive: true });

    const settingsSvc = new SettingsService({
      cwd: tmpRoot,
      name: 'test-config',
      picturesDir
    });

    const folderA = path.join(tmpRoot, 'FolderA');
    const folderB = path.join(tmpRoot, 'FolderB');
    settingsSvc.addRecentFolder(folderA);
    settingsSvc.addRecentFolder(folderB);

    const s = settingsSvc.getSettings();
    expect(s.lastUsedFolder).toBe(path.normalize(folderB));
    expect(s.recentFolders[0]).toBe(path.normalize(folderB));

    settingsSvc.addHistoryRecord({
      id: 'h1',
      fileName: 'Shot1.png',
      savedPath: path.join(folderB, 'Shot1.png'),
      destinationFolder: folderB,
      format: 'PNG',
      width: 100,
      height: 100,
      byteSize: 2048,
      source: 'clipboard',
      sourceAppHint: 'Clipboard',
      savedAt: new Date().toISOString()
    });

    const stats = settingsSvc.getStats();
    expect(stats.totalSaved).toBe(1);
    expect(stats.todaySaved).toBe(1);
    expect(stats.totalBytes).toBe(2048);
  });
});
