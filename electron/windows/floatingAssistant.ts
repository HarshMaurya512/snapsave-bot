import path from 'path';
import { BrowserWindow, screen } from 'electron';
import { PopupPosition, PopupStatePayload } from '../types';

const POPUP_WIDTH = 416;
const POPUP_HEIGHT = 532;
const EDGE_MARGIN = 16;

export class FloatingAssistantWindow {
  private win: BrowserWindow | null = null;
  private isDev: boolean;
  private devUrl: string;
  private distHtmlPath: string;
  private preloadPath: string;
  private iconPath: string;
  private currentPosition: PopupPosition = 'bottom-right';
  private userMoved = false;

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

  private getCoordinates(position: PopupPosition): { x: number; y: number } {
    const { workArea } = screen.getPrimaryDisplay();
    switch (position) {
      case 'bottom-left':
        return {
          x: workArea.x + EDGE_MARGIN,
          y: workArea.y + workArea.height - POPUP_HEIGHT - EDGE_MARGIN
        };
      case 'top-right':
        return {
          x: workArea.x + workArea.width - POPUP_WIDTH - EDGE_MARGIN,
          y: workArea.y + EDGE_MARGIN
        };
      case 'top-left':
        return {
          x: workArea.x + EDGE_MARGIN,
          y: workArea.y + EDGE_MARGIN
        };
      case 'bottom-right':
      default:
        return {
          x: workArea.x + workArea.width - POPUP_WIDTH - EDGE_MARGIN,
          y: workArea.y + workArea.height - POPUP_HEIGHT - EDGE_MARGIN
        };
    }
  }

  create(): BrowserWindow {
    if (this.win && !this.win.isDestroyed()) {
      return this.win;
    }

    const coords = this.getCoordinates(this.currentPosition);

    this.win = new BrowserWindow({
      width: POPUP_WIDTH,
      height: POPUP_HEIGHT,
      x: coords.x,
      y: coords.y,
      frame: false,
      transparent: true,
      resizable: false,
      maximizable: false,
      minimizable: false,
      fullscreenable: false,
      alwaysOnTop: true,
      skipTaskbar: true,
      show: false,
      hasShadow: false,
      icon: this.iconPath,
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        preload: this.preloadPath
      }
    });

    this.win.setAlwaysOnTop(true, 'floating');
    this.win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: false });

    this.win.on('moved', () => {
      this.userMoved = true;
    });

    this.win.on('closed', () => {
      this.win = null;
    });

    if (this.isDev) {
      void this.win.loadURL(`${this.devUrl}/?view=popup`);
    } else {
      void this.win.loadFile(this.distHtmlPath, { query: { view: 'popup' } });
    }

    return this.win;
  }

  setPosition(position: PopupPosition): void {
    this.currentPosition = position;
    this.userMoved = false;
    if (this.win && !this.win.isDestroyed()) {
      const coords = this.getCoordinates(position);
      this.win.setPosition(coords.x, coords.y, false);
    }
  }

  showWithPayload(payload: PopupStatePayload): void {
    const win = this.create();
    if (!this.userMoved) {
      const coords = this.getCoordinates(this.currentPosition);
      win.setPosition(coords.x, coords.y, false);
    }

    const sendPayload = () => {
      if (!win.isDestroyed()) {
        win.webContents.send('popup:screenshot', payload);
        if (!win.isVisible()) {
          // Use showInactive so we don't steal focus from user's active workflow
          win.showInactive();
        }
      }
    };

    if (win.webContents.isLoading()) {
      win.webContents.once('did-finish-load', sendPayload);
    } else {
      sendPayload();
    }
  }

  updatePayload(payload: PopupStatePayload): void {
    if (this.win && !this.win.isDestroyed()) {
      this.win.webContents.send('popup:screenshot', payload);
    }
  }

  hide(): void {
    if (this.win && !this.win.isDestroyed() && this.win.isVisible()) {
      this.win.hide();
      this.userMoved = false;
    }
  }

  getWindow(): BrowserWindow | null {
    return this.win && !this.win.isDestroyed() ? this.win : null;
  }

  destroy(): void {
    if (this.win && !this.win.isDestroyed()) {
      this.win.destroy();
      this.win = null;
    }
  }
}
