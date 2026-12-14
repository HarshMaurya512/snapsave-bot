import { contextBridge, ipcRenderer, IpcRendererEvent } from 'electron';
import { AppSettings, DashboardData, PopupStatePayload, SaveScreenshotRequest } from './types';

contextBridge.exposeInMainWorld('snapsave', {
  // Floating popup APIs
  getPopupState: () => ipcRenderer.invoke('popup:get-state'),
  saveScreenshot: (req: SaveScreenshotRequest) => ipcRenderer.invoke('popup:save-screenshot', req),
  dismissScreenshot: (id: string) => ipcRenderer.invoke('popup:dismiss-screenshot', id),
  copyDetectedToClipboard: (id: string) => ipcRenderer.invoke('popup:copy-detected', id),
  browseFolder: (initialPath?: string) => ipcRenderer.invoke('folder:browse', initialPath),
  createFolder: (parentFolder: string, folderName: string) =>
    ipcRenderer.invoke('folder:create', { parentFolder, folderName }),
  openFile: (filePath: string) => ipcRenderer.invoke('shell:open-file', filePath),
  openFolder: (targetPath: string) => ipcRenderer.invoke('shell:open-folder', targetPath),

  onPopupScreenshot: (callback: (payload: PopupStatePayload) => void) => {
    const listener = (_event: IpcRendererEvent, payload: PopupStatePayload) => callback(payload);
    ipcRenderer.on('popup:screenshot', listener);
    return () => ipcRenderer.removeListener('popup:screenshot', listener);
  },

  // Dashboard & settings APIs
  getDashboardData: () => ipcRenderer.invoke('dashboard:get-data'),
  updateSettings: (partial: Partial<AppSettings>) =>
    ipcRenderer.invoke('settings:update', partial),
  addMonitoredFolder: (folderPath?: string) =>
    ipcRenderer.invoke('folder:add-monitored', folderPath),
  removeMonitoredFolder: (folderPath: string) =>
    ipcRenderer.invoke('folder:remove-monitored', folderPath),
  deleteHistoryRecord: (id: string, deleteFile?: boolean) =>
    ipcRenderer.invoke('history:delete', { id, deleteFile }),
  clearHistory: () => ipcRenderer.invoke('history:clear'),
  togglePause: () => ipcRenderer.invoke('app:toggle-pause'),
  openDashboard: (tab?: string) => ipcRenderer.invoke('app:open-dashboard', tab),
  minimizeWindow: () => ipcRenderer.invoke('window:minimize'),
  maximizeWindow: () => ipcRenderer.invoke('window:maximize'),
  closeWindow: () => ipcRenderer.invoke('window:close'),

  onDashboardUpdated: (callback: (data: DashboardData) => void) => {
    const listener = (_event: IpcRendererEvent, data: DashboardData) => callback(data);
    ipcRenderer.on('dashboard:updated', listener);
    return () => ipcRenderer.removeListener('dashboard:updated', listener);
  },

  onNavigateTab: (callback: (tab: string) => void) => {
    const listener = (_event: IpcRendererEvent, tab: string) => callback(tab);
    ipcRenderer.on('dashboard:navigate-tab', listener);
    return () => ipcRenderer.removeListener('dashboard:navigate-tab', listener);
  }
});
