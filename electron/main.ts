import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import {
  app,
  BrowserWindow,
  clipboard,
  dialog,
  ipcMain,
  nativeImage,
  shell
} from 'electron';
import {
  AppSettings,
  DashboardData,
  DetectedScreenshot,
  PopupStatePayload
} from './types';
import {
  assertAbsolutePath,
  assertNonEmptyString,
  validatePartialSettings,
  validateSaveRequest
} from './ipc/validators';
import {
  getDefaultScreenshotFolders,
  SettingsService
} from './services/settingsService';
import { FileManagerService } from './services/fileManager';
import { FolderManagerService } from './services/folderManager';
import {
  RecentHashTracker,
  ScreenshotWatcherService
} from './services/screenshotWatcher';
import { ClipboardWatcherService } from './services/clipboardWatcher';
import { isFullscreenAppActive } from './services/fullscreenDetector';
import { FloatingAssistantWindow } from './windows/floatingAssistant';
import { DashboardWindow } from './windows/dashboardWindow';
import { TrayService } from './services/trayService';

interface QueuedScreenshot {
  detected: DetectedScreenshot;
  buffer: Buffer;
}

const isDev = !app.isPackaged && process.env.NODE_ENV !== 'production' && Boolean(process.env.VITE_DEV_SERVER_URL || process.argv.includes('--dev'));
const devServerUrl = process.env.VITE_DEV_SERVER_URL || 'http://localhost:5173';

function resolveAssetPath(filename: string): string {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'app.asar', 'assets', filename);
  }
  return path.join(__dirname, '..', 'assets', filename);
}

function getAssetsDir(): string {
  if (app.isPackaged) {
    const resAssets = path.join(process.resourcesPath, 'assets');
    if (fs.existsSync(resAssets)) return resAssets;
  }
  const localAssets = path.join(__dirname, '..', 'assets');
  if (fs.existsSync(localAssets)) return localAssets;
  return path.join(process.resourcesPath, 'assets');
}

class SnapSaveApplication {
  private settingsService!: SettingsService;
  private fileManager!: FileManagerService;
  private folderManager!: FolderManagerService;
  private hashTracker!: RecentHashTracker;
  private screenshotWatcher!: ScreenshotWatcherService;
  private clipboardWatcher!: ClipboardWatcherService;
  private floatingAssistant!: FloatingAssistantWindow;
  private dashboardWindow!: DashboardWindow;
  private trayService!: TrayService;

  private pendingQueue: QueuedScreenshot[] = [];
  private fullscreenRetryTimer: NodeJS.Timeout | null = null;
  private isHandlingFullscreen = false;

  async init(): Promise<void> {
    const picturesDir = app.getPath('pictures');
    const userDataDir = app.getPath('userData');
    const stagingDir = path.join(userDataDir, 'staging');

    this.settingsService = new SettingsService({
      cwd: userDataDir,
      picturesDir
    });
    this.fileManager = new FileManagerService(stagingDir);
    this.folderManager = new FolderManagerService();
    this.hashTracker = new RecentHashTracker(12000);

    const assetsDir = getAssetsDir();
    const distHtmlPath = path.join(__dirname, '..', 'dist', 'index.html');
    const preloadPath = path.join(__dirname, 'preload.js');
    const iconPath = path.join(assetsDir, 'icon.png');
    const trayActivePath = path.join(assetsDir, 'tray-active.png');
    const trayPausedPath = path.join(assetsDir, 'tray-paused.png');

    // Only use Vite dev server when explicitly launched in dev mode (`npm run dev` / `--dev`)
    const useViteDev = !app.isPackaged && isDev && (await this.isDevServerReachable());

    this.floatingAssistant = new FloatingAssistantWindow({
      isDev: useViteDev,
      devUrl: devServerUrl,
      distHtmlPath,
      preloadPath,
      iconPath
    });

    this.dashboardWindow = new DashboardWindow({
      isDev: useViteDev,
      devUrl: devServerUrl,
      distHtmlPath,
      preloadPath,
      iconPath
    });

    this.trayService = new TrayService({
      activeIconPath: fs.existsSync(trayActivePath) ? trayActivePath : iconPath,
      pausedIconPath: fs.existsSync(trayPausedPath) ? trayPausedPath : iconPath,
      callbacks: {
        onOpenDashboard: () => this.dashboardWindow.show('overview'),
        onOpenSettings: () => this.dashboardWindow.show('settings'),
        onTogglePause: () => this.togglePause(),
        onExit: () => {
          this.dashboardWindow.setQuitting(true);
          app.quit();
        }
      }
    });

    this.screenshotWatcher = new ScreenshotWatcherService({
      hashTracker: this.hashTracker
    });

    this.clipboardWatcher = new ClipboardWatcherService({
      hashTracker: this.hashTracker,
      provider: {
        availableFormats: () => clipboard.availableFormats(),
        readImagePng: () => {
          const img = clipboard.readImage();
          if (img.isEmpty()) return null;
          return img.toPNG();
        }
      }
    });

    this.setupWatcherListeners();
    this.registerIpcHandlers();

    const settings = this.settingsService.getSettings();
    this.floatingAssistant.setPosition(settings.popupPosition);
    this.trayService.init(settings.isPaused);

    this.screenshotWatcher.setPaused(settings.isPaused);
    this.screenshotWatcher.start(settings.monitoredFolders);

    this.clipboardWatcher.setPaused(settings.isPaused);
    this.clipboardWatcher.setEnabled(settings.clipboardMonitoring);
    this.clipboardWatcher.start();

    this.applyLoginItemSetting(settings.startWithWindows);

    // Pre-create hidden floating popup window so first screenshot appears instantaneously
    this.floatingAssistant.create();

    // Show dashboard on first launch (when no history exists yet) or when launched with --dashboard
    const stats = this.settingsService.getStats();
    if (stats.totalSaved === 0 || process.argv.includes('--dashboard')) {
      this.dashboardWindow.show('overview');
    }
  }

  private async isDevServerReachable(): Promise<boolean> {
    if (isDev) return true;
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 350);
      const res = await fetch(devServerUrl, { signal: controller.signal });
      clearTimeout(timeout);
      return res.ok;
    } catch {
      return false;
    }
  }

  private applyLoginItemSetting(startWithWindows: boolean): void {
    try {
      if (app.isPackaged) {
        app.setLoginItemSettings({
          openAtLogin: startWithWindows,
          path: app.getPath('exe')
        });
      }
    } catch {
      // Ignore in non-packaged dev environments
    }
  }

  private setupWatcherListeners(): void {
    const onDetected = async (payload: { detected: DetectedScreenshot; buffer: Buffer }) => {
      const settings = this.settingsService.getSettings();
      if (settings.isPaused || !settings.autoPopup) {
        return;
      }

      // Stage clipboard screenshots safely to disk in case queue sits for a while
      if (payload.detected.source === 'clipboard') {
        try {
          const stagedPath = await this.fileManager.stageBuffer(
            payload.detected.id,
            payload.buffer
          );
          payload.detected.originalPath = stagedPath;
        } catch {
          // Keep in-memory buffer fallback
        }
      }

      // Avoid duplicates already in queue
      if (this.pendingQueue.some((item) => item.detected.hash === payload.detected.hash)) {
        return;
      }

      this.pendingQueue.push(payload);
      await this.presentQueueIfAllowed();
    };

    this.screenshotWatcher.on('screenshot', (payload) => {
      void onDetected(payload);
    });

    this.clipboardWatcher.on('screenshot', (payload) => {
      void onDetected(payload);
    });

    this.screenshotWatcher.on('watch-error', () => {
      this.pushDashboardUpdate();
    });
  }

  private getCurrentPopupPayload(): PopupStatePayload {
    return {
      current: this.pendingQueue.length > 0 ? this.pendingQueue[0].detected : null,
      queueCount: this.pendingQueue.length
    };
  }

  private async presentQueueIfAllowed(): Promise<void> {
    if (this.pendingQueue.length === 0) {
      return;
    }

    const settings = this.settingsService.getSettings();
    if (settings.pauseDuringFullscreen && !this.isHandlingFullscreen) {
      this.isHandlingFullscreen = true;
      try {
        const fullscreen = await isFullscreenAppActive();
        if (fullscreen) {
          this.scheduleFullscreenRetry();
          return;
        }
      } finally {
        this.isHandlingFullscreen = false;
      }
    }

    if (this.fullscreenRetryTimer) {
      clearTimeout(this.fullscreenRetryTimer);
      this.fullscreenRetryTimer = null;
    }

    this.floatingAssistant.showWithPayload(this.getCurrentPopupPayload());
  }

  private scheduleFullscreenRetry(): void {
    if (this.fullscreenRetryTimer) return;
    this.fullscreenRetryTimer = setTimeout(() => {
      this.fullscreenRetryTimer = null;
      void this.presentQueueIfAllowed();
    }, 3000);
  }

  private advanceQueue(): void {
    if (this.pendingQueue.length > 0) {
      this.floatingAssistant.showWithPayload(this.getCurrentPopupPayload());
    } else {
      this.floatingAssistant.hide();
    }
  }

  private buildDashboardData(): DashboardData {
    const settings = this.settingsService.getSettings();
    const defaultFolders = getDefaultScreenshotFolders(app.getPath('pictures'));
    const monitoredStatuses = this.folderManager.getMonitoredStatuses(
      settings.monitoredFolders,
      defaultFolders
    );

    return {
      stats: this.settingsService.getStats(),
      settings,
      monitoredStatuses,
      history: this.settingsService.getHistory()
    };
  }

  private pushDashboardUpdate(): void {
    this.dashboardWindow.pushUpdate(this.buildDashboardData());
  }

  private togglePause(): boolean {
    const current = this.settingsService.getSettings();
    const nextPaused = !current.isPaused;
    this.settingsService.updateSettings({ isPaused: nextPaused });
    this.screenshotWatcher.setPaused(nextPaused);
    this.clipboardWatcher.setPaused(nextPaused);
    this.trayService.updateState(nextPaused);
    this.pushDashboardUpdate();
    return nextPaused;
  }

  private registerIpcHandlers(): void {
    ipcMain.handle('popup:get-state', () => {
      return this.getCurrentPopupPayload();
    });

    ipcMain.handle('popup:save-screenshot', async (_event, rawReq: unknown) => {
      const req = validateSaveRequest(rawReq);
      const index = this.pendingQueue.findIndex((q) => q.detected.id === req.id);
      if (index === -1) {
        return { success: false, error: 'Screenshot is no longer in the queue.' };
      }

      const item = this.pendingQueue[index];
      const settings = this.settingsService.getSettings();

      const result = await this.fileManager.saveScreenshot({
        detected: item.detected,
        sourceBuffer: item.buffer,
        request: req,
        keepOriginalFile: settings.keepOriginalFile,
        registerIgnorePath: (p) => this.screenshotWatcher.registerIgnorePath(p)
      });

      if (!result.success) {
        return result;
      }

      if (req.copyToClipboard && result.savedPath && fs.existsSync(result.savedPath)) {
        try {
          const img = nativeImage.createFromPath(result.savedPath);
          if (!img.isEmpty()) {
            const png = img.toPNG();
            this.clipboardWatcher.ignoreHash(
              crypto.createHash('sha256').update(png).digest('hex')
            );
            clipboard.writeImage(img);
          }
        } catch {
          // Non-fatal clipboard copy error
        }
      }

      this.settingsService.addRecentFolder(req.destinationFolder);
      if (result.record) {
        this.settingsService.addHistoryRecord(result.record);
      }

      this.pendingQueue.splice(index, 1);
      this.pushDashboardUpdate();

      // Note: frontend triggers dismiss/advance after showing brief success feedback,
      // or we update payload if more items remain in queue.
      return result;
    });

    ipcMain.handle('popup:dismiss-screenshot', (_event, rawId: unknown) => {
      const id = assertNonEmptyString(rawId, 'id', 128);
      const index = this.pendingQueue.findIndex((q) => q.detected.id === id);
      if (index !== -1) {
        const [removed] = this.pendingQueue.splice(index, 1);
        if (removed.detected.source === 'clipboard' && removed.detected.originalPath) {
          this.fileManager.cleanupStagedFile(removed.detected.originalPath);
        }
      }
      this.advanceQueue();
    });

    ipcMain.handle('popup:copy-detected', (_event, rawId: unknown) => {
      try {
        const id = assertNonEmptyString(rawId, 'id', 128);
        const item = this.pendingQueue.find((q) => q.detected.id === id);
        if (!item) {
          return { success: false, error: 'Screenshot not found.' };
        }
        const img = nativeImage.createFromBuffer(item.buffer);
        if (img.isEmpty()) {
          return { success: false, error: 'Unable to decode image for clipboard.' };
        }
        const png = img.toPNG();
        this.clipboardWatcher.ignoreHash(
          crypto.createHash('sha256').update(png).digest('hex')
        );
        clipboard.writeImage(img);
        return { success: true };
      } catch (err) {
        return {
          success: false,
          error: err instanceof Error ? err.message : 'Failed to copy to clipboard.'
        };
      }
    });

    ipcMain.handle('folder:browse', async (event, rawInitialPath?: unknown) => {
      const senderWin = BrowserWindow.fromWebContents(event.sender);
      const defaultPath =
        typeof rawInitialPath === 'string' && rawInitialPath.trim() && fs.existsSync(rawInitialPath)
          ? path.normalize(rawInitialPath)
          : this.settingsService.getSettings().defaultDestination;

      const options: Electron.OpenDialogOptions = {
        title: 'Choose Destination Folder',
        defaultPath,
        properties: ['openDirectory', 'createDirectory']
      };

      const res = senderWin
        ? await dialog.showOpenDialog(senderWin, options)
        : await dialog.showOpenDialog(options);

      if (res.canceled || res.filePaths.length === 0) {
        return null;
      }
      return path.normalize(res.filePaths[0]);
    });

    ipcMain.handle('folder:create', (_event, payload: unknown) => {
      if (!payload || typeof payload !== 'object') {
        return { success: false, error: 'Invalid folder request.' };
      }
      const { parentFolder, folderName } = payload as Record<string, unknown>;
      const validParent = assertAbsolutePath(parentFolder, 'parentFolder');
      const validName = assertNonEmptyString(folderName, 'folderName', 120);
      return this.folderManager.createNewFolder(validParent, validName);
    });

    ipcMain.handle('shell:open-file', async (_event, rawPath: unknown) => {
      const target = assertAbsolutePath(rawPath, 'filePath');
      if (!fs.existsSync(target)) {
        return { success: false, error: 'File no longer exists on disk.' };
      }
      const err = await shell.openPath(target);
      return err ? { success: false, error: err } : { success: true };
    });

    ipcMain.handle('shell:open-folder', async (_event, rawPath: unknown) => {
      const target = assertAbsolutePath(rawPath, 'targetPath');
      if (!fs.existsSync(target)) {
        return { success: false, error: 'Folder or file no longer exists on disk.' };
      }
      const stat = fs.statSync(target);
      if (stat.isFile()) {
        shell.showItemInFolder(target);
        return { success: true };
      }
      const err = await shell.openPath(target);
      return err ? { success: false, error: err } : { success: true };
    });

    ipcMain.handle('dashboard:get-data', () => {
      return this.buildDashboardData();
    });

    ipcMain.handle('settings:update', (_event, rawPartial: unknown) => {
      const partial = validatePartialSettings(rawPartial);
      const updated = this.settingsService.updateSettings(partial);

      if ('startWithWindows' in partial) {
        this.applyLoginItemSetting(updated.startWithWindows);
      }
      if ('monitoredFolders' in partial) {
        this.screenshotWatcher.updateFolders(updated.monitoredFolders);
      }
      if ('clipboardMonitoring' in partial) {
        this.clipboardWatcher.setEnabled(updated.clipboardMonitoring);
      }
      if ('popupPosition' in partial) {
        this.floatingAssistant.setPosition(updated.popupPosition);
      }
      if ('isPaused' in partial) {
        this.screenshotWatcher.setPaused(updated.isPaused);
        this.clipboardWatcher.setPaused(updated.isPaused);
        this.trayService.updateState(updated.isPaused);
      }

      this.pushDashboardUpdate();
      return updated;
    });

    ipcMain.handle('folder:add-monitored', async (event, rawPath?: unknown) => {
      let chosenPath: string | null = null;
      if (typeof rawPath === 'string' && rawPath.trim()) {
        chosenPath = assertAbsolutePath(rawPath, 'folderPath');
      } else {
        const senderWin = BrowserWindow.fromWebContents(event.sender);
        const opts: Electron.OpenDialogOptions = {
          title: 'Select Screenshot Folder to Monitor',
          defaultPath: app.getPath('pictures'),
          properties: ['openDirectory']
        };
        const res = senderWin
          ? await dialog.showOpenDialog(senderWin, opts)
          : await dialog.showOpenDialog(opts);
        if (!res.canceled && res.filePaths[0]) {
          chosenPath = path.normalize(res.filePaths[0]);
        }
      }

      if (!chosenPath) {
        return { added: false };
      }

      const { added, settings } = this.settingsService.addMonitoredFolder(chosenPath);
      if (added) {
        this.screenshotWatcher.updateFolders(settings.monitoredFolders);
        this.pushDashboardUpdate();
      }
      return { added, path: chosenPath };
    });

    ipcMain.handle('folder:remove-monitored', (_event, rawPath: unknown) => {
      const folderPath = assertAbsolutePath(rawPath, 'folderPath');
      const updated = this.settingsService.removeMonitoredFolder(folderPath);
      this.screenshotWatcher.updateFolders(updated.monitoredFolders);
      this.pushDashboardUpdate();
      return updated;
    });

    ipcMain.handle('history:delete', (_event, payload: unknown) => {
      if (!payload || typeof payload !== 'object') return false;
      const { id, deleteFile } = payload as Record<string, unknown>;
      const validId = assertNonEmptyString(id, 'id', 128);
      const removed = this.settingsService.deleteHistoryRecord(validId);
      if (!removed) return false;

      if (deleteFile === true && removed.savedPath && fs.existsSync(removed.savedPath)) {
        try {
          fs.unlinkSync(removed.savedPath);
        } catch {
          // Ignore file delete error if locked
        }
      }
      this.pushDashboardUpdate();
      return true;
    });

    ipcMain.handle('history:clear', () => {
      this.settingsService.clearHistory();
      this.pushDashboardUpdate();
      return true;
    });

    ipcMain.handle('app:toggle-pause', () => {
      return this.togglePause();
    });

    ipcMain.handle('app:open-dashboard', (_event, rawTab?: unknown) => {
      const tab = typeof rawTab === 'string' ? rawTab : 'overview';
      this.dashboardWindow.show(tab);
    });

    ipcMain.handle('window:minimize', (event) => {
      BrowserWindow.fromWebContents(event.sender)?.minimize();
    });

    ipcMain.handle('window:maximize', (event) => {
      const win = BrowserWindow.fromWebContents(event.sender);
      if (!win) return;
      if (win.isMaximized()) win.unmaximize();
      else win.maximize();
    });

    ipcMain.handle('window:close', (event) => {
      BrowserWindow.fromWebContents(event.sender)?.close();
    });
  }

  showDashboard(tab = 'overview'): void {
    this.dashboardWindow?.show(tab);
  }

  async shutdown(): Promise<void> {
    if (this.fullscreenRetryTimer) {
      clearTimeout(this.fullscreenRetryTimer);
      this.fullscreenRetryTimer = null;
    }
    await this.screenshotWatcher?.stop();
    this.clipboardWatcher?.stop();
    this.trayService?.destroy();
    this.floatingAssistant?.destroy();
    this.dashboardWindow?.destroy();
  }
}

const snapsaveApp = new SnapSaveApplication();

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    // Focus dashboard if user launches app a second time
    snapsaveApp.showDashboard('overview');
  });

  app.whenReady().then(async () => {
    await snapsaveApp.init();
  });

  // Keep running quietly in tray when all windows are closed
  app.on('window-all-closed', () => {
    // Do not quit on Windows; tray owns lifecycle
  });

  app.on('before-quit', () => {
    void snapsaveApp.shutdown();
  });
}
