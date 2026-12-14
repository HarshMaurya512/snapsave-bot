# System Architecture — SnapSave Bot

## 1. High-Level Process Model
SnapSave Bot follows Electron's multi-process security architecture:

- **Main Process (`electron/main.ts`)**: Owns application lifecycle, single-instance lock, detection services, queue management, file operations, Windows system tray, and window management.
- **Preload Bridge (`electron/preload.ts`)**: Exposes a minimal, typed `window.snapsave` API via `contextBridge` with zero direct Node or `fs` access.
- **Sandboxed Renderer (`src/`)**: Single React + Tailwind CSS bundle routed by `?view=popup` (`FloatingAssistant`) or `?view=dashboard` (`Dashboard`).

```mermaid
flowchart LR
  FS["Chokidar Watcher<br/>(Pictures/Screenshots + Custom)"] --> Q["Pending Queue<br/>& Hash Deduplicator"]
  CB["Clipboard Watcher<br/>(Win+Shift+S)"] --> Q
  Q -->|"Fullscreen Check"| POP["FloatingAssistant<br/>BrowserWindow"]
  POP -->|"IPC: popup:save-screenshot"| VAL["IPC Validators"]
  VAL --> FM["FileManagerService<br/>(Sharp + Atomic Verify)"]
  FM --> STORE["SettingsService<br/>(electron-store)"]
  STORE --> DASH["Dashboard<br/>BrowserWindow"]
  TRAY["TrayService<br/>(System Tray)"] --> DASH
```

## 2. Directory & Module Breakdown

| Path | Responsibility |
| :--- | :--- |
| `electron/main.ts` | `SnapSaveApplication` coordinator, queue, IPC handlers, single-instance lock |
| `electron/preload.ts` | Secure `contextBridge` API (`window.snapsave`) |
| `electron/types.ts` | Shared TypeScript interfaces for main process |
| `electron/ipc/validators.ts` | Strict validation & Windows path/filename sanitization |
| `electron/services/screenshotWatcher.ts` | `ScreenshotWatcherService`, `RecentHashTracker`, `waitForFileStable` |
| `electron/services/clipboardWatcher.ts` | `ClipboardWatcherService` with `availableFormats()` pre-check |
| `electron/services/fileManager.ts` | `FileManagerService`, `inspectImageBuffer`, `convertImageBuffer`, `resolveUniquePath` |
| `electron/services/folderManager.ts` | `FolderManagerService` (subfolder creation & monitored folder status checks) |
| `electron/services/settingsService.ts` | `SettingsService` (`electron-store` persistence, history, stats) |
| `electron/services/fullscreenDetector.ts` | `isFullscreenAppActive` Win32 foreground bounds check |
| `electron/services/trayService.ts` | `TrayService` dynamic active/paused icon & context menu |
| `electron/windows/floatingAssistant.ts` | `FloatingAssistantWindow` corner positioning & `showInactive()` |
| `electron/windows/dashboardWindow.ts` | `DashboardWindow` hide-to-tray lifecycle |
| `src/components/FloatingAssistant.tsx` | Floating assistant UI & keyboard shortcuts |
| `src/components/Dashboard.tsx` | Overview, History, Folder Management, Settings UI |
| `src/components/BotAvatar.tsx` | Animated SVG bot avatar (`idle`, `alert`, `saved`, `paused`) |

## 3. Detection & Deduplication Flow
1. **Filesystem event (`chokidar` `add`)** triggers `waitForFileStable`, confirming size stability across intervals and verifying Windows read-lock release (`fs.promises.open`).
2. **Self-write suppression**: Paths registered via `registerIgnorePath` (temp files and final destination writes) are skipped.
3. **Clipboard tick (`750ms`)** calls `clipboard.availableFormats()` first; only reads image bytes when an `image/*` format exists.
4. **Cross-source deduplication**: Both watchers share `RecentHashTracker` (SHA-256 buffer hash with TTL) so a Snipping Tool capture that hits both clipboard and `Pictures\Screenshots` only triggers one popup.
5. **Queueing**: `pendingQueue` holds consecutive captures sequentially and displays `+N queued` in the floating widget.

## 4. IPC Channels
- **Popup**: `popup:get-state`, `popup:save-screenshot`, `popup:dismiss-screenshot`, `popup:copy-detected`, `popup:screenshot` (event)
- **Folders & Shell**: `folder:browse`, `folder:create`, `folder:add-monitored`, `folder:remove-monitored`, `shell:open-file`, `shell:open-folder`
- **Dashboard & App**: `dashboard:get-data`, `dashboard:updated` (event), `dashboard:navigate-tab` (event), `settings:update`, `history:delete`, `history:clear`, `app:toggle-pause`, `app:open-dashboard`, `window:minimize`, `window:maximize`, `window:close`
