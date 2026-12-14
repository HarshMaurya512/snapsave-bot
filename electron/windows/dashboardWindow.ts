import { BrowserWindow } from 'electron';
import { DashboardData } from '../types';

export class DashboardWindow {
  private win: BrowserWindow | null = null;
  private isDev: boolean;
  private devUrl: string;
  private distHtmlPath: string;
  private preloadPath: string;
  private iconPath: string;
  private isQuitting = false;

  constructor(options: {
    isDev: boolean;
    devUrl: string;
    distHtmlPath: string;
    preloadPath: string;
    iconPath: string;
  }) {
    this.isDev = options.isDev;
    this.devUrl = options.devUrl;
    this.distHtmlPath = options.distHtmlPath;
    this.preloadPath = options.preloadPath;
    this.iconPath = options.iconPath;
  }

  setQuitting(quitting: boolean): void {
    this.isQuitting = quitting;
  }

  show(tab?: string): BrowserWindow {
    if (this.win && !this.win.isDestroyed()) {
      if (this.win.isMinimized()) {
        this.win.restore();
      }
      this.win.show();
      this.win.focus();
      if (tab) {
        this.win.webContents.send('dashboard:navigate-tab', tab);
      }
      return this.win;
    }

    this.win = new BrowserWindow({
      width: 1080,
      height: 720,
      minWidth: 920,
      minHeight: 620,
      frame: false,
      titleBarStyle: 'hidden',
      backgroundColor: '#0b0f17',
      show: false,
      icon: this.iconPath,
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        preload: this.preloadPath
      }
    });

    this.win.once('ready-to-show', () => {
      if (this.win && !this.win.isDestroyed()) {
        this.win.show();
        if (tab) {
          this.win.webContents.send('dashboard:navigate-tab', tab);
        }
      }
    });

    this.win.on('close', (event) => {
      if (!this.isQuitting) {
        // Keep SnapSave running quietly in the Windows system tray
        event.preventDefault();
        this.win?.hide();
      }
    });

    this.win.on('closed', () => {
      this.win = null;
    });

    if (this.isDev) {
      void this.win.loadURL(`${this.devUrl}/?view=dashboard`);
    } else {
      void this.win.loadFile(this.distHtmlPath, { query: { view: 'dashboard' } });
    }

    return this.win;
  }

  pushUpdate(data: DashboardData): void {
    if (this.win && !this.win.isDestroyed()) {
      this.win.webContents.send('dashboard:updated', data);
    }
  }

  getWindow(): BrowserWindow | null {
    return this.win && !this.win.isDestroyed() ? this.win : null;
  }

  destroy(): void {
    this.isQuitting = true;
    if (this.win && !this.win.isDestroyed()) {
      this.win.destroy();
      this.win = null;
    }
  }
}
