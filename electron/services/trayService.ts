import fs from 'fs';
import { Menu, Tray, nativeImage } from 'electron';

export interface TrayCallbacks {
  onOpenDashboard: () => void;
  onOpenSettings: () => void;
  onTogglePause: () => void;
  onExit: () => void;
}

export class TrayService {
  private tray: Tray | null = null;
  private activeIconPath: string;
  private pausedIconPath: string;
  private callbacks: TrayCallbacks;
  private isPaused = false;

  constructor(options: {
    activeIconPath: string;
    pausedIconPath: string;
    callbacks: TrayCallbacks;
  }) {
    this.activeIconPath = options.activeIconPath;
    this.pausedIconPath = options.pausedIconPath;
    this.callbacks = options.callbacks;
  }

  private loadIcon(iconPath: string): Electron.NativeImage {
    if (fs.existsSync(iconPath)) {
      const img = nativeImage.createFromPath(iconPath);
      if (!img.isEmpty()) {
        return img.resize({ width: 16, height: 16 });
      }
    }
    return nativeImage.createEmpty();
  }

  init(initialPaused: boolean): void {
    if (this.tray) return;
    this.isPaused = initialPaused;

    const icon = this.loadIcon(initialPaused ? this.pausedIconPath : this.activeIconPath);
    this.tray = new Tray(icon);
    this.updateState(initialPaused);

    this.tray.on('click', () => {
      this.callbacks.onOpenDashboard();
    });

    this.tray.on('double-click', () => {
      this.callbacks.onOpenDashboard();
    });
  }

  updateState(paused: boolean): void {
    this.isPaused = paused;
    if (!this.tray) return;

    const icon = this.loadIcon(paused ? this.pausedIconPath : this.activeIconPath);
    if (!icon.isEmpty()) {
      this.tray.setImage(icon);
    }

    this.tray.setToolTip(
      paused ? 'SnapSave Bot — Detection Paused' : 'SnapSave Bot — Monitoring Screenshots'
    );

    const menu = Menu.buildFromTemplate([
      {
        label: 'SnapSave Bot',
        enabled: false
      },
      {
        label: paused ? 'Status: Paused' : 'Status: Active Monitoring',
        enabled: false
      },
      { type: 'separator' },
      {
        label: 'Open Dashboard',
        click: () => this.callbacks.onOpenDashboard()
      },
      {
        label: paused ? 'Resume Screenshot Detection' : 'Pause Screenshot Detection',
        click: () => this.callbacks.onTogglePause()
      },
      {
        label: 'Open Settings',
        click: () => this.callbacks.onOpenSettings()
      },
      { type: 'separator' },
      {
        label: 'Exit SnapSave',
        click: () => this.callbacks.onExit()
      }
    ]);

    this.tray.setContextMenu(menu);
  }

  destroy(): void {
    if (this.tray) {
      this.tray.destroy();
      this.tray = null;
    }
  }
}
