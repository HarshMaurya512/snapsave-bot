import path from 'path';
import { AppSettings, ImageFormat, PopupPosition, SaveScreenshotRequest, ThemeMode } from '../types';

const VALID_FORMATS = new Set<ImageFormat>(['original', 'png', 'jpg', 'webp']);
const VALID_POSITIONS = new Set<PopupPosition>(['bottom-right', 'bottom-left', 'top-right', 'top-left']);
const VALID_THEMES = new Set<ThemeMode>(['dark', 'light']);

export function assertNonEmptyString(val: unknown, fieldName: string, maxLen = 1024): string {
  if (typeof val !== 'string') {
    throw new Error(`Invalid ${fieldName}: expected string`);
  }
  const trimmed = val.trim();
  if (!trimmed || trimmed.length > maxLen) {
    throw new Error(`Invalid ${fieldName}: must be 1..${maxLen} characters`);
  }
  if (trimmed.includes('\0')) {
    throw new Error(`Invalid ${fieldName}: null byte not allowed`);
  }
  return trimmed;
}

export function assertAbsolutePath(val: unknown, fieldName: string): string {
  const str = assertNonEmptyString(val, fieldName, 2048);
  const normalized = path.normalize(str);
  if (!path.isAbsolute(normalized)) {
    throw new Error(`Invalid ${fieldName}: must be an absolute path`);
  }
  return normalized;
}

export function sanitizeFileName(name: string): string {
  // Strip Windows-forbidden characters and path separators
  const cleaned = name
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '_')
    .replace(/\.+$/g, '')
    .trim();
  return cleaned || `Screenshot_${Date.now()}`;
}

export function sanitizeFolderName(name: string): string {
  const cleaned = name
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '')
    .replace(/^\.+|\.+$/g, '')
    .trim();
  if (!cleaned || cleaned === '.' || cleaned === '..') {
    throw new Error('Folder name contains invalid characters or is empty.');
  }
  return cleaned;
}

export function validateSaveRequest(raw: unknown): SaveScreenshotRequest {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Invalid save request payload');
  }
  const obj = raw as Record<string, unknown>;
  const id = assertNonEmptyString(obj.id, 'id', 128);
  const destinationFolder = assertAbsolutePath(obj.destinationFolder, 'destinationFolder');
  const rawFileName = assertNonEmptyString(obj.fileName, 'fileName', 255);
  const fileName = sanitizeFileName(rawFileName);
  const format = obj.format as ImageFormat;
  if (!VALID_FORMATS.has(format)) {
    throw new Error(`Invalid format: ${String(obj.format)}`);
  }
  const copyToClipboard = Boolean(obj.copyToClipboard);
  return { id, destinationFolder, fileName, format, copyToClipboard };
}

export function validatePartialSettings(raw: unknown): Partial<AppSettings> {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Invalid settings payload');
  }
  const obj = raw as Record<string, unknown>;
  const out: Partial<AppSettings> = {};

  if ('startWithWindows' in obj && typeof obj.startWithWindows === 'boolean') {
    out.startWithWindows = obj.startWithWindows;
  }
  if ('autoPopup' in obj && typeof obj.autoPopup === 'boolean') {
    out.autoPopup = obj.autoPopup;
  }
  if ('popupPosition' in obj && typeof obj.popupPosition === 'string' && VALID_POSITIONS.has(obj.popupPosition as PopupPosition)) {
    out.popupPosition = obj.popupPosition as PopupPosition;
  }
  if ('notificationSound' in obj && typeof obj.notificationSound === 'boolean') {
    out.notificationSound = obj.notificationSound;
  }
  if ('defaultFormat' in obj && typeof obj.defaultFormat === 'string' && VALID_FORMATS.has(obj.defaultFormat as ImageFormat)) {
    out.defaultFormat = obj.defaultFormat as ImageFormat;
  }
  if ('monitoredFolders' in obj && Array.isArray(obj.monitoredFolders)) {
    out.monitoredFolders = obj.monitoredFolders
      .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      .map((item) => assertAbsolutePath(item, 'monitoredFolder'));
  }
  if ('defaultDestination' in obj && typeof obj.defaultDestination === 'string') {
    out.defaultDestination = assertAbsolutePath(obj.defaultDestination, 'defaultDestination');
  }
  if ('rememberLastFolder' in obj && typeof obj.rememberLastFolder === 'boolean') {
    out.rememberLastFolder = obj.rememberLastFolder;
  }
  if ('lastUsedFolder' in obj && typeof obj.lastUsedFolder === 'string') {
    out.lastUsedFolder = obj.lastUsedFolder.trim()
      ? assertAbsolutePath(obj.lastUsedFolder, 'lastUsedFolder')
      : '';
  }
  if ('recentFolders' in obj && Array.isArray(obj.recentFolders)) {
    out.recentFolders = obj.recentFolders
      .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      .map((item) => assertAbsolutePath(item, 'recentFolder'))
      .slice(0, 12);
  }
  if ('clipboardMonitoring' in obj && typeof obj.clipboardMonitoring === 'boolean') {
    out.clipboardMonitoring = obj.clipboardMonitoring;
  }
  if ('keepOriginalFile' in obj && typeof obj.keepOriginalFile === 'boolean') {
    out.keepOriginalFile = obj.keepOriginalFile;
  }
  if ('pauseDuringFullscreen' in obj && typeof obj.pauseDuringFullscreen === 'boolean') {
    out.pauseDuringFullscreen = obj.pauseDuringFullscreen;
  }
  if ('theme' in obj && typeof obj.theme === 'string' && VALID_THEMES.has(obj.theme as ThemeMode)) {
    out.theme = obj.theme as ThemeMode;
  }
  if ('isPaused' in obj && typeof obj.isPaused === 'boolean') {
    out.isPaused = obj.isPaused;
  }

  return out;
}
