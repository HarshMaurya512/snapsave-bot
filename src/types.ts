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

export interface CreateFolderResult {
  success: boolean;
  createdPath?: string;
  error?: string;
}

export interface PopupStatePayload {
  current: DetectedScreenshot | null;
  queueCount: number;
}

export interface SnapSaveAPI {
  // Popup actions
  getPopupState: () => Promise<PopupStatePayload>;
  saveScreenshot: (req: SaveScreenshotRequest) => Promise<SaveScreenshotResult>;
  dismissScreenshot: (id: string) => Promise<void>;
  copyDetectedToClipboard: (id: string) => Promise<{ success: boolean; error?: string }>;
  browseFolder: (initialPath?: string) => Promise<string | null>;
  createFolder: (parentFolder: string, folderName: string) => Promise<CreateFolderResult>;
  openFile: (filePath: string) => Promise<{ success: boolean; error?: string }>;
  openFolder: (targetPath: string) => Promise<{ success: boolean; error?: string }>;
  onPopupScreenshot: (callback: (payload: PopupStatePayload) => void) => () => void;

  // Dashboard & settings actions
  getDashboardData: () => Promise<DashboardData>;
  updateSettings: (partial: Partial<AppSettings>) => Promise<AppSettings>;
  addMonitoredFolder: (folderPath?: string) => Promise<{ added: boolean; path?: string; error?: string }>;
  removeMonitoredFolder: (folderPath: string) => Promise<AppSettings>;
  deleteHistoryRecord: (id: string, deleteFile?: boolean) => Promise<boolean>;
  clearHistory: () => Promise<boolean>;
  togglePause: () => Promise<boolean>;
  openDashboard: (tab?: string) => Promise<void>;
  minimizeWindow: () => Promise<void>;
  maximizeWindow: () => Promise<void>;
  closeWindow: () => Promise<void>;
  onDashboardUpdated: (callback: (data: DashboardData) => void) => () => void;
  onNavigateTab: (callback: (tab: string) => void) => () => void;
}

declare global {
  interface Window {
    snapsave: SnapSaveAPI;
  }
}
