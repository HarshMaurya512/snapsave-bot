import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clipboard,
  ExternalLink,
  Folder,
  FolderOpen,
  FolderPlus,
  HardDrive,
  History,
  Image as ImageIcon,
  LayoutDashboard,
  Minus,
  Monitor,
  Moon,
  Pause,
  Play,
  Search,
  Settings as SettingsIcon,
  Square,
  Sun,
  Trash2,
  X
} from 'lucide-react';
import {
  AppSettings,
  DashboardData,
  ImageFormat,
  PopupPosition,
  ScreenshotRecord
} from '../types';
import { formatBytes, formatDateTime, getFolderDisplayName } from '../utils/formatters';
import { BotAvatar } from './BotAvatar';

type TabKey = 'overview' | 'history' | 'folders' | 'settings';

interface DashboardProps {
  data: DashboardData;
  onDataChange: (data: DashboardData) => void;
}

export const Dashboard: React.FC<DashboardProps> = ({ data, onDataChange }) => {
  const [activeTab, setActiveTab] = useState<TabKey>('overview');
  const [searchQuery, setSearchQuery] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<ScreenshotRecord | null>(null);
  const [deleteFileToo, setDeleteFileToo] = useState(false);

  useEffect(() => {
    const unsubNav = window.snapsave.onNavigateTab((tab) => {
      if (tab === 'overview' || tab === 'history' || tab === 'folders' || tab === 'settings') {
        setActiveTab(tab);
      }
    });
    return unsubNav;
  }, []);

  const { stats, settings, monitoredStatuses, history } = data;

  const updateSettings = async (partial: Partial<AppSettings>) => {
    const updated = await window.snapsave.updateSettings(partial);
    onDataChange({ ...data, settings: updated });
  };

  const handleTogglePause = async () => {
    await window.snapsave.togglePause();
    const fresh = await window.snapsave.getDashboardData();
    onDataChange(fresh);
  };

  const handleBrowseDefaultDest = async () => {
    const chosen = await window.snapsave.browseFolder(settings.defaultDestination);
    if (chosen) {
      await updateSettings({ defaultDestination: chosen });
    }
  };

  const handleAddMonitoredFolder = async () => {
    const res = await window.snapsave.addMonitoredFolder();
    if (res.added) {
      const fresh = await window.snapsave.getDashboardData();
      onDataChange(fresh);
    }
  };

  const handleRemoveMonitoredFolder = async (folderPath: string) => {
    await window.snapsave.removeMonitoredFolder(folderPath);
    const fresh = await window.snapsave.getDashboardData();
    onDataChange(fresh);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    await window.snapsave.deleteHistoryRecord(deleteTarget.id, deleteFileToo);
    setDeleteTarget(null);
    setDeleteFileToo(false);
    const fresh = await window.snapsave.getDashboardData();
    onDataChange(fresh);
  };

  const handleClearHistory = async () => {
    await window.snapsave.clearHistory();
    const fresh = await window.snapsave.getDashboardData();
    onDataChange(fresh);
  };

  const filteredHistory = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return history;
    return history.filter(
      (item) =>
        item.fileName.toLowerCase().includes(q) ||
        item.savedPath.toLowerCase().includes(q) ||
        item.sourceAppHint.toLowerCase().includes(q)
    );
  }, [history, searchQuery]);

  const activeFolderCount = monitoredStatuses.filter((s) => s.exists && s.readable).length;

  const navItems: Array<{ id: TabKey; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'history', label: 'Screenshot History', icon: <History className="w-4 h-4" /> },
    { id: 'folders', label: 'Folder Management', icon: <Folder className="w-4 h-4" /> },
    { id: 'settings', label: 'Settings', icon: <SettingsIcon className="w-4 h-4" /> }
  ];

  return (
    <div className="w-screen h-screen flex flex-col bg-slate-50 dark:bg-[#0b0f17] text-slate-900 dark:text-slate-100 select-none">
      {/* Custom Windows 11-inspired Title Bar */}
      <header className="drag-region h-12 px-4 flex items-center justify-between border-b border-slate-200 dark:border-white/10 bg-white/80 dark:bg-[#0f172a]/90 backdrop-blur-xl shrink-0">
        <div className="flex items-center gap-3">
          <BotAvatar mood={settings.isPaused ? 'paused' : 'idle'} size={28} />
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold tracking-tight">SnapSave Bot</span>
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-200/70 dark:bg-white/10 text-slate-600 dark:text-slate-300">
              v1.0
            </span>
          </div>
        </div>

        <div className="no-drag flex items-center gap-2">
          <button
            onClick={() => void handleTogglePause()}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border transition-colors ${
              settings.isPaused
                ? 'bg-amber-500/15 border-amber-500/30 text-amber-500 hover:bg-amber-500/25'
                : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-500 hover:bg-emerald-500/25'
            }`}
          >
            {settings.isPaused ? (
              <>
                <Play className="w-3 h-3" />
                Paused — Resume
              </>
            ) : (
              <>
                <Pause className="w-3 h-3" />
                Monitoring Active
              </>
            )}
          </button>

          <button
            onClick={() =>
              void updateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })
            }
            title="Toggle Dark / Light Theme"
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-white/10 transition-colors"
          >
            {settings.theme === 'dark' ? (
              <Sun className="w-4 h-4" />
            ) : (
              <Moon className="w-4 h-4" />
            )}
          </button>

          <div className="w-px h-4 bg-slate-200 dark:bg-white/10 mx-1" />

          <button
            onClick={() => void window.snapsave.minimizeWindow()}
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-200/60 dark:hover:bg-white/10 transition-colors"
            title="Minimize"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => void window.snapsave.maximizeWindow()}
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-200/60 dark:hover:bg-white/10 transition-colors"
            title="Maximize"
          >
            <Square className="w-3 h-3" />
          </button>
          <button
            onClick={() => void window.snapsave.closeWindow()}
            className="p-2 rounded-lg text-slate-500 hover:bg-rose-500 hover:text-white transition-colors"
            title="Hide to System Tray"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* Main Content Layout */}
      <div className="flex-1 flex overflow-hidden">
        {/* Sidebar Navigation */}
        <aside className="w-60 p-3 border-r border-slate-200 dark:border-white/10 bg-white/60 dark:bg-[#0f172a]/50 flex flex-col justify-between shrink-0">
          <nav className="flex flex-col gap-1">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-medium transition-all ${
                    active
                      ? 'bg-gradient-to-r from-blue-600/15 to-cyan-500/15 text-cyan-600 dark:text-cyan-400 border border-cyan-500/30 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/60 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Tray Hint Card */}
          <div className="p-3.5 rounded-2xl bg-slate-100/90 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/10">
            <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 mb-1">
              Runs quietly in Tray
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              Closing this window keeps SnapSave Bot active in your Windows system tray. Take a screenshot with{' '}
              <span className="font-mono text-cyan-600 dark:text-cyan-400">Win+Shift+S</span> anytime!
            </p>
          </div>
        </aside>

        {/* Tab Content Area */}
        <main className="flex-1 overflow-y-auto p-6">
          {activeTab === 'overview' && (
            <div className="max-w-5xl mx-auto flex flex-col gap-6 animate-fade-in">
              <div>
                <h1 className="text-xl font-semibold tracking-tight">Overview</h1>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Smart background assistant for Snipping Tool, Print Screen, ShareX, and Lightshot.
                </p>
              </div>

              {/* Stats Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard
                  icon={<ImageIcon className="w-5 h-5 text-cyan-500" />}
                  label="Total Saved"
                  value={String(stats.totalSaved)}
                  sub="All-time screenshots"
                />
                <StatCard
                  icon={<CheckCircle2 className="w-5 h-5 text-emerald-500" />}
                  label="Today's Screenshots"
                  value={String(stats.todaySaved)}
                  sub="Captured today"
                />
                <StatCard
                  icon={<HardDrive className="w-5 h-5 text-blue-500" />}
                  label="Storage Managed"
                  value={formatBytes(stats.totalBytes)}
                  sub="Total saved volume"
                />
                <StatCard
                  icon={<Folder className="w-5 h-5 text-indigo-500" />}
                  label="Monitored Folders"
                  value={`${activeFolderCount}/${monitoredStatuses.length}`}
                  sub={settings.clipboardMonitoring ? '+ Clipboard active' : 'Clipboard off'}
                />
              </div>

              {/* Detection Status Banner */}
              <div className="p-4 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.03] flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <BotAvatar mood={settings.isPaused ? 'paused' : 'alert'} size={42} />
                  <div>
                    <h2 className="text-sm font-semibold">
                      {settings.isPaused
                        ? 'Screenshot detection is currently paused'
                        : 'SnapSave Bot is actively watching for screenshots'}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Default destination:{' '}
                      <span className="font-medium text-slate-700 dark:text-slate-200">
                        {settings.defaultDestination}
                      </span>
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setActiveTab('folders')}
                    className="px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/15 transition-colors"
                  >
                    Manage Folders
                  </button>
                  <button
                    onClick={() => void handleTogglePause()}
                    className="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-cyan-500 text-slate-950 hover:bg-cyan-400 transition-colors"
                  >
                    {settings.isPaused ? 'Resume Detection' : 'Pause Detection'}
                  </button>
                </div>
              </div>

              {/* Recent Screenshots */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-sm font-semibold">Recent Screenshots</h2>
                  {history.length > 0 && (
                    <button
                      onClick={() => setActiveTab('history')}
                      className="text-xs font-medium text-cyan-500 hover:text-cyan-400"
                    >
                      View all ({history.length})
                    </button>
                  )}
                </div>

                {history.length === 0 ? (
                  <EmptyHistoryState />
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {history.slice(0, 6).map((rec) => (
                      <ScreenshotCard key={rec.id} record={rec} />
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'history' && (
            <div className="max-w-5xl mx-auto flex flex-col gap-5 animate-fade-in">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="text-xl font-semibold tracking-tight">Screenshot History</h1>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Browse, open, or manage all screenshots saved through SnapSave Bot.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search filename or folder..."
                      className="pl-8 pr-3 py-1.5 rounded-xl text-xs bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 focus:outline-none focus:ring-2 focus:ring-cyan-500/40 w-56"
                    />
                  </div>
                  {history.length > 0 && (
                    <button
                      onClick={() => void handleClearHistory()}
                      className="px-3 py-1.5 rounded-xl text-xs font-medium text-rose-500 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/20 transition-colors"
                    >
                      Clear History
                    </button>
                  )}
                </div>
              </div>

              {filteredHistory.length === 0 ? (
                <EmptyHistoryState filtered={searchQuery.trim().length > 0} />
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {filteredHistory.map((rec) => (
                    <ScreenshotCard
                      key={rec.id}
                      record={rec}
                      onRequestDelete={() => {
                        setDeleteTarget(rec);
                        setDeleteFileToo(false);
                      }}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'folders' && (
            <div className="max-w-4xl mx-auto flex flex-col gap-6 animate-fade-in">
              <div>
                <h1 className="text-xl font-semibold tracking-tight">Folder Management</h1>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Configure monitored screenshot directories, default save destination, and recent folders.
                </p>
              </div>

              {/* Default Destination */}
              <section className="p-4 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.03] flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-semibold">Default Save Destination</h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Used automatically unless "Remember Last Folder" picks your previous location.
                    </p>
                  </div>
                  <button
                    onClick={() => void handleBrowseDefaultDest()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-cyan-500/15 text-cyan-500 hover:bg-cyan-500/25 border border-cyan-500/30 transition-colors"
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    Change Default
                  </button>
                </div>
                <div className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-900/70 border border-slate-200 dark:border-white/10 text-xs font-mono truncate">
                  {settings.defaultDestination}
                </div>
                <ToggleRow
                  title="Remember Last Used Folder"
                  description="Automatically pre-select the previous destination folder in the floating popup."
                  checked={settings.rememberLastFolder}
                  onChange={(val) => void updateSettings({ rememberLastFolder: val })}
                />
              </section>

              {/* Monitored Folders */}
              <section className="p-4 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.03] flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-semibold">Monitored Screenshot Folders</h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      SnapSave Bot watches these folders for new PNG, JPG, JPEG, and WebP screenshots.
                    </p>
                  </div>
                  <button
                    onClick={() => void handleAddMonitoredFolder()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-gradient-to-r from-blue-600 to-cyan-500 text-white hover:opacity-95 transition-opacity"
                  >
                    <FolderPlus className="w-3.5 h-3.5" />
                    Add Folder
                  </button>
                </div>

                <div className="flex flex-col gap-2">
                  {monitoredStatuses.length === 0 ? (
                    <p className="text-xs text-slate-500 py-4 text-center">
                      No monitored folders configured. Add a folder or enable Clipboard Monitoring.
                    </p>
                  ) : (
                    monitoredStatuses.map((status) => (
                      <div
                        key={status.path}
                        className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-slate-100/80 dark:bg-slate-900/60 border border-slate-200/80 dark:border-white/10"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <Folder className="w-4 h-4 text-cyan-500 shrink-0" />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-medium truncate">{status.path}</span>
                              {status.isDefault && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] bg-blue-500/15 text-blue-400">
                                  Windows Default
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5 mt-0.5">
                              {status.exists && status.readable ? (
                                <span className="inline-flex items-center gap-1 text-[11px] text-emerald-500">
                                  <CheckCircle2 className="w-3 h-3" /> Active
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-[11px] text-amber-500">
                                  <AlertTriangle className="w-3 h-3" /> {status.error || 'Unavailable'}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {status.exists && (
                            <button
                              onClick={() => void window.snapsave.openFolder(status.path)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-cyan-400 hover:bg-white/10"
                              title="Open in Explorer"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            onClick={() => void handleRemoveMonitoredFolder(status.path)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10"
                            title="Remove monitored folder"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </section>

              {/* Recent Destinations */}
              <section className="p-4 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.03] flex flex-col gap-3">
                <h2 className="text-sm font-semibold">Recent Destinations</h2>
                {settings.recentFolders.length === 0 ? (
                  <p className="text-xs text-slate-500">No recent destinations yet.</p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {settings.recentFolders.map((rf) => (
                      <div
                        key={rf}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-100/70 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/10"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-medium truncate">{getFolderDisplayName(rf)}</p>
                          <p className="text-[10px] text-slate-500 truncate">{rf}</p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            onClick={() => void updateSettings({ defaultDestination: rf })}
                            className="px-2 py-1 rounded-md text-[10px] font-medium bg-cyan-500/10 text-cyan-500 hover:bg-cyan-500/20"
                          >
                            Set Default
                          </button>
                          <button
                            onClick={() => void window.snapsave.openFolder(rf)}
                            className="p-1 rounded-md text-slate-400 hover:text-slate-200"
                            title="Open folder"
                          >
                            <FolderOpen className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {activeTab === 'settings' && (
            <div className="max-w-3xl mx-auto flex flex-col gap-5 animate-fade-in">
              <div>
                <h1 className="text-xl font-semibold tracking-tight">Settings</h1>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Customize detection behavior, popup placement, image conversion, and appearance.
                </p>
              </div>

              <section className="p-4 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.03] flex flex-col divide-y divide-slate-200/70 dark:divide-white/10">
                <ToggleRow
                  title="Start with Windows"
                  description="Launch SnapSave Bot quietly in the system tray when you sign in."
                  checked={settings.startWithWindows}
                  onChange={(val) => void updateSettings({ startWithWindows: val })}
                />
                <ToggleRow
                  title="Automatic Floating Popup"
                  description="Show the floating assistant widget automatically whenever a screenshot is detected."
                  checked={settings.autoPopup}
                  onChange={(val) => void updateSettings({ autoPopup: val })}
                />
                <ToggleRow
                  title="Clipboard Screenshot Monitoring"
                  description="Detect screenshots copied to the clipboard (e.g., Windows Snipping Tool Win+Shift+S before saving)."
                  checked={settings.clipboardMonitoring}
                  onChange={(val) => void updateSettings({ clipboardMonitoring: val })}
                />
                <ToggleRow
                  title="Notification Sound"
                  description="Play a gentle chime when a new screenshot is detected or saved."
                  checked={settings.notificationSound}
                  onChange={(val) => void updateSettings({ notificationSound: val })}
                />
                <ToggleRow
                  title="Keep Original Screenshot in Monitored Folder"
                  description="Off (recommended): safely verifies destination copy then removes original. On: keeps a copy in both places."
                  checked={settings.keepOriginalFile}
                  onChange={(val) => void updateSettings({ keepOriginalFile: val })}
                />
                <ToggleRow
                  title="Avoid Interrupting Full-Screen Apps"
                  description="Defer showing the popup while a full-screen game or video player is active."
                  checked={settings.pauseDuringFullscreen}
                  onChange={(val) => void updateSettings({ pauseDuringFullscreen: val })}
                />
              </section>

              <section className="p-4 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.03] grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium mb-1.5">Popup Position</label>
                  <select
                    value={settings.popupPosition}
                    onChange={(e) =>
                      void updateSettings({ popupPosition: e.target.value as PopupPosition })
                    }
                    className="w-full px-3 py-2 rounded-xl text-xs bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-white/10 focus:outline-none focus:ring-2 focus:ring-cyan-500/40"
                  >
                    <option value="bottom-right">Bottom Right</option>
                    <option value="bottom-left">Bottom Left</option>
                    <option value="top-right">Top Right</option>
                    <option value="top-left">Top Left</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium mb-1.5">Default Image Format</label>
                  <select
                    value={settings.defaultFormat}
                    onChange={(e) =>
                      void updateSettings({ defaultFormat: e.target.value as ImageFormat })
                    }
                    className="w-full px-3 py-2 rounded-xl text-xs bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-white/10 focus:outline-none focus:ring-2 focus:ring-cyan-500/40"
                  >
                    <option value="original">Original Format</option>
                    <option value="png">Convert to PNG</option>
                    <option value="jpg">Convert to JPG</option>
                    <option value="webp">Convert to WebP</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium mb-1.5">Theme</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => void updateSettings({ theme: 'dark' })}
                      className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-medium border transition-colors ${
                        settings.theme === 'dark'
                          ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-400'
                          : 'bg-slate-100 dark:bg-white/5 border-slate-200 dark:border-white/10'
                      }`}
                    >
                      <Moon className="w-3.5 h-3.5" /> Dark
                    </button>
                    <button
                      onClick={() => void updateSettings({ theme: 'light' })}
                      className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-medium border transition-colors ${
                        settings.theme === 'light'
                          ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-600'
                          : 'bg-slate-100 dark:bg-white/5 border-slate-200 dark:border-white/10'
                      }`}
                    >
                      <Sun className="w-3.5 h-3.5" /> Light
                    </button>
                  </div>
                </div>
              </section>
            </div>
          )}
        </main>
      </div>

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-white/15 p-5 shadow-2xl">
            <h3 className="text-sm font-semibold mb-1">Remove Screenshot Entry?</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-3 break-all">
              {deleteTarget.fileName}
            </p>
            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 mb-4 cursor-pointer">
              <input
                type="checkbox"
                checked={deleteFileToo}
                onChange={(e) => setDeleteFileToo(e.target.checked)}
                className="rounded border-slate-400 text-rose-500 focus:ring-rose-500"
              />
              Also permanently delete the file from disk
            </label>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setDeleteTarget(null)}
                className="px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/15"
              >
                Cancel
              </button>
              <button
                onClick={() => void handleConfirmDelete()}
                className="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-rose-500 text-white hover:bg-rose-400"
              >
                Remove
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const StatCard: React.FC<{
  icon: React.ReactNode;
  label: string;
  value: string;
  sub: string;
}> = ({ icon, label, value, sub }) => (
  <div className="p-4 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.03] flex flex-col gap-2">
    <div className="flex items-center justify-between">
      <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</span>
      <div className="p-2 rounded-xl bg-slate-100 dark:bg-white/5">{icon}</div>
    </div>
    <div className="text-2xl font-bold tracking-tight">{value}</div>
    <div className="text-[11px] text-slate-500 dark:text-slate-400">{sub}</div>
  </div>
);

const ScreenshotCard: React.FC<{
  record: ScreenshotRecord;
  onRequestDelete?: () => void;
}> = ({ record, onRequestDelete }) => (
  <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.03] overflow-hidden flex flex-col group">
    <div className="relative h-36 bg-slate-100 dark:bg-slate-950/70 flex items-center justify-center overflow-hidden">
      {record.thumbnailDataUrl ? (
        <img
          src={record.thumbnailDataUrl}
          alt={record.fileName}
          className="max-w-full max-h-full object-contain group-hover:scale-[1.02] transition-transform"
        />
      ) : (
        <ImageIcon className="w-8 h-8 text-slate-400" />
      )}
      <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-black/65 text-white backdrop-blur-sm">
        {record.format}
      </span>
    </div>

    <div className="p-3 flex flex-col gap-1.5 flex-1">
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-semibold truncate" title={record.fileName}>
          {record.fileName}
        </p>
      </div>
      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate" title={record.savedPath}>
        {record.destinationFolder}
      </p>
      <div className="flex items-center justify-between text-[10px] text-slate-400 mt-auto pt-1">
        <span>{formatDateTime(record.savedAt)}</span>
        <span>
          {record.width}×{record.height} · {formatBytes(record.byteSize)}
        </span>
      </div>

      <div className="flex items-center gap-1.5 pt-2 border-t border-slate-200/70 dark:border-white/10 mt-1">
        <button
          onClick={() => void window.snapsave.openFile(record.savedPath)}
          disabled={record.existsOnDisk === false}
          className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 rounded-lg text-[11px] font-medium bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/15 disabled:opacity-40 transition-colors"
        >
          <ExternalLink className="w-3 h-3" />
          Open
        </button>
        <button
          onClick={() => void window.snapsave.openFolder(record.savedPath)}
          className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 rounded-lg text-[11px] font-medium bg-cyan-500/10 text-cyan-500 hover:bg-cyan-500/20 transition-colors"
        >
          <FolderOpen className="w-3 h-3" />
          Folder
        </button>
        {onRequestDelete && (
          <button
            onClick={onRequestDelete}
            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
            title="Remove from history"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  </div>
);

const ToggleRow: React.FC<{
  title: string;
  description: string;
  checked: boolean;
  onChange: (val: boolean) => void;
}> = ({ title, description, checked, onChange }) => (
  <div className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-4">
    <div>
      <p className="text-xs font-medium">{title}</p>
      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{description}</p>
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
        checked ? 'bg-cyan-500' : 'bg-slate-300 dark:bg-slate-700'
      }`}
    >
      <span
        className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
          checked ? 'translate-x-4' : 'translate-x-0'
        }`}
      />
    </button>
  </div>
);

const EmptyHistoryState: React.FC<{ filtered?: boolean }> = ({ filtered }) => (
  <div className="p-10 rounded-2xl border border-dashed border-slate-300 dark:border-white/15 flex flex-col items-center justify-center text-center">
    <div className="w-12 h-12 rounded-2xl bg-cyan-500/10 text-cyan-500 flex items-center justify-center mb-3">
      {filtered ? <Search className="w-6 h-6" /> : <Monitor className="w-6 h-6" />}
    </div>
    <h3 className="text-sm font-semibold mb-1">
      {filtered ? 'No matching screenshots' : 'No screenshots saved yet'}
    </h3>
    <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm">
      {filtered
        ? 'Try searching for a different filename or destination folder.'
        : 'Press Win + Shift + S, Print Screen, or capture a screenshot with ShareX/Lightshot — SnapSave Bot will pop up automatically!'}
    </p>
    {!filtered && (
      <div className="mt-4 inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-100 dark:bg-white/5 text-[11px] text-slate-600 dark:text-slate-300">
        <Clipboard className="w-3.5 h-3.5 text-cyan-500" />
        Clipboard + Folder monitoring ready
      </div>
    )}
  </div>
);
