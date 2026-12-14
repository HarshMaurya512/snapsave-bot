import fs from 'fs';
import os from 'os';
import path from 'path';
import Store from 'electron-store';
import { AppSettings, ScreenshotRecord } from '../types';

interface StoreSchema {
  settings: AppSettings;
  history: ScreenshotRecord[];
  lifetimeSavedCount: number;
  lifetimeSavedBytes: number;
}

export function getDefaultScreenshotFolders(picturesDir?: string): string[] {
  const pics = picturesDir || path.join(os.homedir(), 'Pictures');
  const candidates = [
    path.join(pics, 'Screenshots'),
    path.join(os.homedir(), 'OneDrive', 'Pictures', 'Screenshots')
  ];

  const unique: string[] = [];
  for (const dir of candidates) {
    const norm = path.normalize(dir);
    // Always include primary Pictures/Screenshots; include OneDrive variant only if it exists
    if (norm === path.normalize(candidates[0]) || fs.existsSync(norm)) {
      if (!unique.some((u) => u.toLowerCase() === norm.toLowerCase())) {
        unique.push(norm);
      }
    }
  }
  return unique;
}

export function createDefaultSettings(picturesDir?: string): AppSettings {
  const pics = picturesDir || path.join(os.homedir(), 'Pictures');
  const defaultDest = path.join(pics, 'SnapSave');
  const monitored = getDefaultScreenshotFolders(pics);

  return {
    startWithWindows: false,
    autoPopup: true,
    popupPosition: 'bottom-right',
    notificationSound: true,
    defaultFormat: 'original',
    monitoredFolders: monitored,
    defaultDestination: defaultDest,
    rememberLastFolder: true,
    lastUsedFolder: defaultDest,
    recentFolders: [defaultDest],
    clipboardMonitoring: true,
    keepOriginalFile: false,
    pauseDuringFullscreen: true,
    theme: 'dark',
    isPaused: false
  };
}

export class SettingsService {
  private store: Store<StoreSchema>;
  private picturesDir: string;

  constructor(options?: { cwd?: string; name?: string; picturesDir?: string }) {
    this.picturesDir = options?.picturesDir || path.join(os.homedir(), 'Pictures');
    const defaults = createDefaultSettings(this.picturesDir);

    this.store = new Store<StoreSchema>({
      name: options?.name || 'snapsave-config',
      cwd: options?.cwd,
      defaults: {
        settings: defaults,
        history: [],
        lifetimeSavedCount: 0,
        lifetimeSavedBytes: 0
      }
    });

    // Ensure default destination directory exists safely if missing
    this.ensureDefaultDestinationExists();
  }

  private ensureDefaultDestinationExists(): void {
    const dest = this.getSettings().defaultDestination;
    try {
      if (dest && !fs.existsSync(dest)) {
        fs.mkdirSync(dest, { recursive: true });
      }
    } catch {
      // Non-fatal if drive is unavailable; handled gracefully during save
    }
  }

  getSettings(): AppSettings {
    const stored = this.store.get('settings');
    const defaults = createDefaultSettings(this.picturesDir);
    return {
      ...defaults,
      ...stored,
      monitoredFolders: Array.isArray(stored?.monitoredFolders)
        ? stored.monitoredFolders
        : defaults.monitoredFolders,
      recentFolders: Array.isArray(stored?.recentFolders)
        ? stored.recentFolders
        : defaults.recentFolders
    };
  }

  updateSettings(partial: Partial<AppSettings>): AppSettings {
    const current = this.getSettings();
    const updated: AppSettings = { ...current, ...partial };
    this.store.set('settings', updated);
    return updated;
  }

  addRecentFolder(folderPath: string): AppSettings {
    const normalized = path.normalize(folderPath);
    const current = this.getSettings();
    const filtered = current.recentFolders.filter(
      (f) => f.toLowerCase() !== normalized.toLowerCase()
    );
    const recentFolders = [normalized, ...filtered].slice(0, 8);
    return this.updateSettings({
      recentFolders,
      lastUsedFolder: normalized
    });
  }

  addMonitoredFolder(folderPath: string): { added: boolean; settings: AppSettings } {
    const normalized = path.normalize(folderPath);
    const current = this.getSettings();
    if (current.monitoredFolders.some((f) => f.toLowerCase() === normalized.toLowerCase())) {
      return { added: false, settings: current };
    }
    const updated = this.updateSettings({
      monitoredFolders: [...current.monitoredFolders, normalized]
    });
    return { added: true, settings: updated };
  }

  removeMonitoredFolder(folderPath: string): AppSettings {
    const normalized = path.normalize(folderPath);
    const current = this.getSettings();
    return this.updateSettings({
      monitoredFolders: current.monitoredFolders.filter(
        (f) => f.toLowerCase() !== normalized.toLowerCase()
      )
    });
  }

  getHistory(): ScreenshotRecord[] {
    const list = this.store.get('history') || [];
    return list.map((item) => ({
      ...item,
      existsOnDisk: fs.existsSync(item.savedPath)
    }));
  }

  addHistoryRecord(record: ScreenshotRecord): void {
    const current = this.store.get('history') || [];
    const next = [record, ...current].slice(0, 500);
    this.store.set('history', next);
    this.store.set('lifetimeSavedCount', (this.store.get('lifetimeSavedCount') || 0) + 1);
    this.store.set('lifetimeSavedBytes', (this.store.get('lifetimeSavedBytes') || 0) + record.byteSize);
  }

  deleteHistoryRecord(id: string): ScreenshotRecord | null {
    const current = this.store.get('history') || [];
    const target = current.find((item) => item.id === id) || null;
    if (!target) return null;
    this.store.set(
      'history',
      current.filter((item) => item.id !== id)
    );
    return target;
  }

  clearHistory(): void {
    this.store.set('history', []);
  }

  getStats(): { totalSaved: number; todaySaved: number; totalBytes: number } {
    const history = this.store.get('history') || [];
    const now = new Date();
    const todayPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')}`;

    let todaySaved = 0;
    for (const item of history) {
      const d = new Date(item.savedAt);
      const itemDate = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;
      if (itemDate === todayPrefix) {
        todaySaved += 1;
      }
    }

    const totalSaved = Math.max(this.store.get('lifetimeSavedCount') || 0, history.length);
    const totalBytes = Math.max(
      this.store.get('lifetimeSavedBytes') || 0,
      history.reduce((sum, item) => sum + (item.byteSize || 0), 0)
    );

    return { totalSaved, todaySaved, totalBytes };
  }
}
