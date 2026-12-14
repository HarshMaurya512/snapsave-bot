# Tasks & Milestones — SnapSave Bot

## Completed

### Phase 1: Project Initialization & Tooling
- [x] Scaffold Vite + React + TypeScript + Tailwind CSS + Electron project (`package.json`, `vite.config.ts`, `tsconfig*.json`, `tailwind.config.js`)
- [x] Generate multi-resolution Windows `.ico`, `.png`, and tray status icons (`scripts/generate-icons.mjs`)

### Phase 2: Main Process & Core Services
- [x] Implement strict IPC validators and Windows path/filename sanitization (`electron/ipc/validators.ts`)
- [x] Implement persistent settings, history, and daily/total statistics (`electron/services/settingsService.ts`)
- [x] Implement safe file transfers, collision avoidance, and PNG/JPG/WebP conversion (`electron/services/fileManager.ts`)
- [x] Implement folder creation and monitored directory status checks (`electron/services/folderManager.ts`)
- [x] Implement secure `contextBridge` preload (`electron/preload.ts`) and coordinator (`electron/main.ts`)

### Phase 3: Screenshot & Clipboard Detection Engines
- [x] Implement Chokidar folder monitoring with file stabilization, rapid queue, and self-write suppression (`electron/services/screenshotWatcher.ts`)
- [x] Implement lightweight clipboard monitoring and cross-source SHA-256 deduplication (`electron/services/clipboardWatcher.ts`)
- [x] Implement Windows full-screen app detection (`electron/services/fullscreenDetector.ts`)

### Phase 4: Floating Assistant UI
- [x] Build animated `BotAvatar` and `FloatingAssistant` widget (`src/components/FloatingAssistant.tsx`, `electron/windows/floatingAssistant.ts`)
- [x] Add filename editing, format selection, Browse, Recent/Default chips, inline New Folder creation, Copy, Save, Cancel, and Web Audio chimes

### Phase 5: Dashboard & System Tray
- [x] Build Overview, Screenshot History, Folder Management, and Settings views (`src/components/Dashboard.tsx`)
- [x] Build Windows System Tray integration and hide-to-tray window lifecycle (`electron/services/trayService.ts`, `electron/windows/dashboardWindow.ts`)

### Phase 6: Automated Testing & Packaging
- [x] Write and pass 12 Vitest tests (`tests/fileManager.test.ts`, `tests/watchers.test.ts`, `tests/validatorsAndSettings.test.ts`)
- [x] Configure `electron-builder` NSIS script (`assets/installer.nsi`) and build `SnapSave Bot-Setup-1.0.0.exe`
- [x] Publish source repository to GitHub (`HarshMaurya512/snapsave-bot`)

## Future Enhancements (Backlog)
- [ ] Optional OCR text extraction / auto-tagging for saved screenshots
- [ ] Custom global hotkeys for pausing detection or reopening last saved capture
- [ ] Code signing certificate integration for Windows Smart App Control compatibility
