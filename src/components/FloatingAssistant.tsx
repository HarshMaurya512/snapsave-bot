import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Folder,
  FolderOpen,
  FolderPlus,
  Layers,
  Save,
  Sparkles,
  X
} from 'lucide-react';
import { AppSettings, DetectedScreenshot, ImageFormat } from '../types';
import { formatBytes, getFolderDisplayName } from '../utils/formatters';
import { playDetectChime, playSuccessChime } from '../utils/sound';
import { BotAvatar } from './BotAvatar';

interface FloatingAssistantProps {
  settings: AppSettings;
  onSettingsChanged: (updated: AppSettings) => void;
}

export const FloatingAssistant: React.FC<FloatingAssistantProps> = ({
  settings,
  onSettingsChanged
}) => {
  const [detected, setDetected] = useState<DetectedScreenshot | null>(null);
  const [queueCount, setQueueCount] = useState(0);
  const [fileName, setFileName] = useState('');
  const [format, setFormat] = useState<ImageFormat>(settings.defaultFormat || 'original');
  const [selectedFolder, setSelectedFolder] = useState('');
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [statusError, setStatusError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [copiedFeedback, setCopiedFeedback] = useState(false);
  const [savedPathFeedback, setSavedPathFeedback] = useState<string | null>(null);

  const lastChimedIdRef = useRef<string>('');
  const autoHideTimerRef = useRef<number | null>(null);

  const resolveInitialFolder = (s: AppSettings): string => {
    if (s.rememberLastFolder && s.lastUsedFolder) {
      return s.lastUsedFolder;
    }
    return s.defaultDestination;
  };

  useEffect(() => {
    if (!selectedFolder) {
      setSelectedFolder(resolveInitialFolder(settings));
    }
    setFormat(settings.defaultFormat || 'original');
  }, [settings]);

  const applyDetected = (current: DetectedScreenshot | null, count: number) => {
    if (autoHideTimerRef.current) {
      window.clearTimeout(autoHideTimerRef.current);
      autoHideTimerRef.current = null;
    }

    setDetected(current);
    setQueueCount(count);
    setStatusError(null);
    setSavedPathFeedback(null);
    setCreatingFolder(false);
    setNewFolderName('');

    if (current) {
      setFileName(current.fileName);
      setSelectedFolder(resolveInitialFolder(settings));
      setFormat(settings.defaultFormat || 'original');
      if (settings.notificationSound && lastChimedIdRef.current !== current.id) {
        lastChimedIdRef.current = current.id;
        playDetectChime();
      }
    }
  };

  useEffect(() => {
    void window.snapsave.getPopupState().then((payload) => {
      applyDetected(payload.current, payload.queueCount);
    });

    const unsub = window.snapsave.onPopupScreenshot((payload) => {
      applyDetected(payload.current, payload.queueCount);
    });

    return () => {
      unsub();
      if (autoHideTimerRef.current) {
        window.clearTimeout(autoHideTimerRef.current);
      }
    };
  }, [settings.notificationSound, settings.defaultFormat, settings.rememberLastFolder, settings.lastUsedFolder, settings.defaultDestination]);

  const handleBrowse = async () => {
    setStatusError(null);
    const chosen = await window.snapsave.browseFolder(selectedFolder);
    if (chosen) {
      setSelectedFolder(chosen);
    }
  };

  const handleCreateFolder = async () => {
    if (!newFolderName.trim()) {
      setStatusError('Please enter a folder name.');
      return;
    }
    setStatusError(null);
    const res = await window.snapsave.createFolder(selectedFolder, newFolderName.trim());
    if (res.success && res.createdPath) {
      setSelectedFolder(res.createdPath);
      setCreatingFolder(false);
      setNewFolderName('');
    } else {
      setStatusError(res.error || 'Could not create folder.');
    }
  };

  const handleCopy = async () => {
    if (!detected) return;
    const res = await window.snapsave.copyDetectedToClipboard(detected.id);
    if (res.success) {
      setCopiedFeedback(true);
      setTimeout(() => setCopiedFeedback(false), 1600);
    } else {
      setStatusError(res.error || 'Copy failed');
    }
  };

  const handleDismiss = async () => {
    if (!detected) return;
    await window.snapsave.dismissScreenshot(detected.id);
  };

  const handleSave = async () => {
    if (!detected || isSaving) return;
    if (!selectedFolder.trim()) {
      setStatusError('Please select a destination folder.');
      return;
    }

    setIsSaving(true);
    setStatusError(null);

    try {
      const res = await window.snapsave.saveScreenshot({
        id: detected.id,
        destinationFolder: selectedFolder,
        fileName: fileName.trim() || detected.fileName,
        format
      });

      if (!res.success) {
        setStatusError(res.error || 'Failed to save screenshot.');
        setIsSaving(false);
        return;
      }

      if (settings.notificationSound) {
        playSuccessChime();
      }

      // Refresh local settings copy for recent folders
      const dash = await window.snapsave.getDashboardData();
      onSettingsChanged(dash.settings);

      const savedId = detected.id;
      setSavedPathFeedback(res.savedPath || selectedFolder);
      setIsSaving(false);

      // Show brief saved feedback then advance queue or auto-disappear
      autoHideTimerRef.current = window.setTimeout(() => {
        void window.snapsave.dismissScreenshot(savedId);
      }, 1300);
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Unexpected save error.');
      setIsSaving(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !creatingFolder && !isSaving && !savedPathFeedback) {
      e.preventDefault();
      void handleSave();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      void handleDismiss();
    }
  };

  // Build deduplicated quick folder chips (Default + Recent)
  const quickFolders: Array<{ label: string; path: string; isDefault?: boolean }> = [];
  const seen = new Set<string>();
  if (settings.defaultDestination) {
    seen.add(settings.defaultDestination.toLowerCase());
    quickFolders.push({
      label: `${getFolderDisplayName(settings.defaultDestination)}`,
      path: settings.defaultDestination,
      isDefault: true
    });
  }
  for (const rf of settings.recentFolders) {
    const key = rf.toLowerCase();
    if (!seen.has(key) && quickFolders.length < 4) {
      seen.add(key);
      quickFolders.push({
        label: getFolderDisplayName(rf),
        path: rf
      });
    }
  }

  return (
    <div
      onKeyDown={handleKeyDown}
      className="w-screen h-screen p-2.5 flex items-center justify-center bg-transparent"
    >
      <div className="w-full h-full rounded-2xl border border-slate-200/80 dark:border-white/15 bg-white/95 dark:bg-[#0f172a]/95 backdrop-blur-xl shadow-2xl shadow-black/40 flex flex-col overflow-hidden animate-slide-up text-slate-900 dark:text-slate-100">
        {/* Draggable Header */}
        <div className="drag-region flex items-center justify-between px-3.5 py-2.5 border-b border-slate-200/70 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03]">
          <div className="flex items-center gap-2.5">
            <BotAvatar mood={savedPathFeedback ? 'saved' : 'alert'} size={32} />
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-semibold tracking-tight">SnapSave Bot</span>
                <Sparkles className="w-3 h-3 text-cyan-400" />
                {queueCount > 1 && (
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-cyan-500/15 text-cyan-400 border border-cyan-500/30">
                    <Layers className="w-2.5 h-2.5" />
                    +{queueCount - 1} queued
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-tight">
                {detected ? detected.sourceAppHint : 'Ready'}
              </p>
            </div>
          </div>

          <button
            onClick={() => void handleDismiss()}
            title="Dismiss (Esc)"
            className="no-drag p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-white/10 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        {savedPathFeedback ? (
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center animate-fade-in">
            <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 mb-3">
              <Check className="w-7 h-7" />
            </div>
            <h3 className="text-sm font-semibold mb-1">Screenshot Saved!</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 break-all line-clamp-2 mb-4 max-w-[320px]">
              {savedPathFeedback}
            </p>
            <div className="flex items-center gap-2">
              <button
                onClick={() => void window.snapsave.openFile(savedPathFeedback)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/15 transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Open Image
              </button>
              <button
                onClick={() => void window.snapsave.openFolder(savedPathFeedback)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-cyan-500/15 text-cyan-500 hover:bg-cyan-500/25 transition-colors"
              >
                <FolderOpen className="w-3.5 h-3.5" />
                Open Folder
              </button>
            </div>
          </div>
        ) : (
          <div className="flex-1 flex flex-col p-3.5 gap-2.5 overflow-hidden">
            {/* Bot greeting bubble */}
            <div className="px-3 py-2 rounded-xl bg-gradient-to-r from-blue-500/10 to-cyan-500/10 border border-cyan-500/20 text-xs font-medium text-slate-800 dark:text-cyan-100">
              Hey! Where would you like to save this screenshot?
            </div>

            {/* Preview box */}
            <div className="relative h-[148px] rounded-xl bg-slate-100 dark:bg-slate-950/70 border border-slate-200/80 dark:border-white/10 flex items-center justify-center overflow-hidden group">
              {detected?.previewDataUrl ? (
                <img
                  src={detected.previewDataUrl}
                  alt="Screenshot preview"
                  className="max-w-full max-h-full object-contain"
                />
              ) : (
                <span className="text-xs text-slate-400">Waiting for screenshot...</span>
              )}
              {detected && (
                <div className="absolute bottom-1.5 left-1.5 right-1.5 flex items-center justify-between pointer-events-none">
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-black/65 text-white backdrop-blur-sm">
                    {detected.width} × {detected.height} · {formatBytes(detected.byteSize)}
                  </span>
                  <button
                    onClick={() => void handleCopy()}
                    className="pointer-events-auto inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium bg-black/65 hover:bg-black/85 text-white backdrop-blur-sm transition-colors"
                    title="Copy screenshot to clipboard"
                  >
                    {copiedFeedback ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-400" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        Copy
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>

            {/* Filename + Format row */}
            <div className="grid grid-cols-[1fr_92px] gap-2">
              <div>
                <label className="block text-[10px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                  Filename
                </label>
                <input
                  type="text"
                  value={fileName}
                  onChange={(e) => setFileName(e.target.value)}
                  placeholder="Screenshot name"
                  className="w-full px-2.5 py-1.5 rounded-lg text-xs bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-white/10 focus:outline-none focus:ring-2 focus:ring-cyan-500/50"
                />
              </div>
              <div>
                <label className="block text-[10px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                  Format
                </label>
                <select
                  value={format}
                  onChange={(e) => setFormat(e.target.value as ImageFormat)}
                  className="w-full px-2 py-1.5 rounded-lg text-xs bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-white/10 focus:outline-none focus:ring-2 focus:ring-cyan-500/50"
                >
                  <option value="original">
                    Orig ({detected?.originalExt?.replace('.', '').toUpperCase() || 'PNG'})
                  </option>
                  <option value="png">PNG</option>
                  <option value="jpg">JPG</option>
                  <option value="webp">WebP</option>
                </select>
              </div>
            </div>

            {/* Destination Folder Section */}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <label className="text-[10px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Save Destination
                </label>
                <button
                  onClick={() => setCreatingFolder((prev) => !prev)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-cyan-500 hover:text-cyan-400 transition-colors"
                >
                  <FolderPlus className="w-3 h-3" />
                  New Folder
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <div
                  className="flex-1 flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-white/10 min-w-0"
                  title={selectedFolder}
                >
                  <Folder className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
                  <span className="text-xs truncate">{selectedFolder || 'Choose folder...'}</span>
                </div>
                <button
                  onClick={() => void handleBrowse()}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-200/80 dark:bg-white/10 hover:bg-slate-300/80 dark:hover:bg-white/15 transition-colors shrink-0"
                >
                  Browse
                </button>
              </div>

              {/* Inline New Folder Creator */}
              {creatingFolder && (
                <div className="flex items-center gap-1.5 animate-fade-in">
                  <input
                    type="text"
                    value={newFolderName}
                    onChange={(e) => setNewFolderName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void handleCreateFolder();
                      }
                    }}
                    placeholder="New folder name..."
                    autoFocus
                    className="flex-1 px-2.5 py-1 rounded-lg text-xs bg-slate-100 dark:bg-slate-800 border border-cyan-500/40 focus:outline-none focus:ring-2 focus:ring-cyan-500/50"
                  />
                  <button
                    onClick={() => void handleCreateFolder()}
                    className="px-2.5 py-1 rounded-lg text-xs font-medium bg-cyan-500 text-slate-950 hover:bg-cyan-400 transition-colors"
                  >
                    Create
                  </button>
                  <button
                    onClick={() => {
                      setCreatingFolder(false);
                      setNewFolderName('');
                    }}
                    className="px-2 py-1 rounded-lg text-xs text-slate-400 hover:text-slate-200"
                  >
                    Cancel
                  </button>
                </div>
              )}

              {/* Quick chips: Default + Recent folders */}
              {quickFolders.length > 0 && (
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  {quickFolders.map((qf) => {
                    const active = qf.path.toLowerCase() === selectedFolder.toLowerCase();
                    return (
                      <button
                        key={qf.path}
                        onClick={() => setSelectedFolder(qf.path)}
                        title={qf.path}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium whitespace-nowrap border transition-colors ${
                          active
                            ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-500'
                            : 'bg-slate-100 dark:bg-white/5 border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/10'
                        }`}
                      >
                        <Folder className="w-2.5 h-2.5" />
                        {qf.isDefault ? `Default (${qf.label})` : qf.label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {statusError && (
              <p className="text-[11px] text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded-lg px-2.5 py-1">
                {statusError}
              </p>
            )}

            {/* Action Buttons */}
            <div className="mt-auto flex items-center justify-between pt-1">
              <button
                onClick={() => void window.snapsave.openDashboard('overview')}
                className="text-[11px] text-slate-500 hover:text-cyan-400 transition-colors"
              >
                Dashboard
              </button>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => void handleDismiss()}
                  className="px-3.5 py-1.5 rounded-xl text-xs font-medium bg-slate-200/80 dark:bg-white/10 hover:bg-slate-300 dark:hover:bg-white/15 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={() => void handleSave()}
                  disabled={!detected || isSaving}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-xs font-semibold bg-gradient-to-r from-blue-600 to-cyan-500 hover:from-blue-500 hover:to-cyan-400 text-white shadow-lg shadow-cyan-500/25 disabled:opacity-50 transition-all"
                >
                  <Save className="w-3.5 h-3.5" />
                  {isSaving ? 'Saving...' : 'Save'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
