export type ImageFormat = 'original' | 'png' | 'jpg' | 'webp';
export type PopupPosition = 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left';
export type ThemeMode = 'dark' | 'light';
export type ScreenshotSource = 'folder' | 'clipboard';

export interface DetectedScreenshot {
  id: string;
  source: ScreenshotSource;
  sourceAppHint: string;
  originalPath?: string;
  fileName: string;
  originalExt: string;
  previewDataUrl: string;
  width: number;
  height: number;
  byteSize: number;
  detectedAt: string;
  hash: string;
}

export interface SaveScreenshotRequest {
  id: string;
  destinationFolder: string;
  fileName: string;
  format: ImageFormat;
  copyToClipboard?: boolean;
}

export interface SaveScreenshotResult {
  success: boolean;
  savedPath?: string;
  error?: string;
  record?: ScreenshotRecord;
}

export interface ScreenshotRecord {
  id: string;
  fileName: string;
  savedPath: string;
  destinationFolder: string;
  format: string;
  width: number;
  height: number;
  byteSize: number;
  source: ScreenshotSource;
  sourceAppHint: string;
  savedAt: string;
  thumbnailDataUrl?: string;
  existsOnDisk?: boolean;
}

export interface MonitoredFolderStatus {
  path: string;
  exists: boolean;
  readable: boolean;
  isDefault: boolean;
  error?: string;
}

export interface AppSettings {
  startWithWindows: boolean;
  autoPopup: boolean;
  popupPosition: PopupPosition;
  notificationSound: boolean;
  defaultFormat: ImageFormat;
  monitoredFolders: string[];
  defaultDestination: string;
  rememberLastFolder: boolean;
  lastUsedFolder: string;
  recentFolders: string[];
  clipboardMonitoring: boolean;
  keepOriginalFile: boolean;
  pauseDuringFullscreen: boolean;
  theme: ThemeMode;
  isPaused: boolean;
}

export interface DashboardData {
  stats: {
    totalSaved: number;
    todaySaved: number;
    totalBytes: number;
  };
  settings: AppSettings;
  monitoredStatuses: MonitoredFolderStatus[];
  history: ScreenshotRecord[];
}

export interface CreateFolderRequest {
  parentFolder: string;
  folderName: string;
}

export interface CreateFolderResult {
  success: boolean;
  createdPath?: string;
  error?: string;
}

export interface PopupStatePayload {
  current: DetectedScreenshot | null;
  queueCount: number;
}
