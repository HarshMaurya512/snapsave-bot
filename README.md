# SnapSave Bot – Smart Windows Screenshot Manager

**SnapSave Bot** is a lightweight, Windows 11 Fluent-inspired floating desktop assistant that automatically detects whenever you capture a screenshot and asks where you want to save it.

Instead of forcing you to manage a bulky desktop window, SnapSave Bot runs quietly in your Windows System Tray and pops up a sleek, draggable assistant widget in the corner of your screen when a new screenshot arrives.

---

## Key Features

- **Dual Screenshot Detection Engine**
  - **Filesystem Watcher (`chokidar`)**: Monitors Windows `Pictures\Screenshots`, OneDrive `Pictures\Screenshots` (if present), and any custom folders you add (e.g., ShareX, Lightshot, Greenshot output folders).
  - **Clipboard Watcher**: Detects clipboard-only screenshots (such as **Windows Snipping Tool `Win + Shift + S`** before saving) and deduplicates them against filesystem saves so you never get double popups.
  - **File Stabilization & Safety**: Waits until files finish writing and Windows write locks clear; handles rapid consecutive captures via a queue; ignores files written by SnapSave itself.
- **Floating Assistant Popup**
  - Always-on-top, frameless rounded Fluent widget with an animated bot avatar and instant image preview.
  - Displays: *"Hey! Where would you like to save this screenshot?"*
  - Editable filename (auto-generated as `Screenshot_YYYY-MM-DD_HH-mm-ss`), format selector (`Original`, `PNG`, `JPG`, `WebP`), quick **Recent** & **Default** folder chips, native Windows **Browse** dialog, inline **New Folder** creator, **Copy** to clipboard, **Save**, and **Cancel**.
  - Avoids interrupting full-screen applications unnecessarily (`showInactive` + full-screen deferral option).
- **Safe File Management**
  - Collision-free naming (`_1`, `_2`, ...) so existing files are never overwritten.
  - Writes to a temporary file, verifies non-zero size and valid image metadata, renames atomically, and **only removes the original screenshot after the destination copy is verified**.
- **Main Dashboard & System Tray**
  - **Overview**: Total screenshots saved, today's screenshots, storage managed, active monitored folders, and recent captures.
  - **Screenshot History**: Searchable gallery with thumbnails, dimensions, saved paths, Open Image, Open Folder, and Delete actions.
  - **Folder Management**: Add/remove monitored folders with live status badges, set default destination, toggle *Remember Last Folder*, and view recent destinations.
  - **Settings**: Start with Windows, automatic popup toggle, popup corner position, notification sound, default image format, clipboard monitoring, keep vs. move original, full-screen deferral, and Dark / Light themes.
  - **System Tray**: Open Dashboard, Pause/Resume Detection, Open Settings, Exit SnapSave.

---

## Project Architecture

```text
snapsave-bot/
├── assets/                          # App icon (.ico/.png) and tray status icons
├── electron/
│   ├── ipc/
│   │   └── validators.ts            # Strict IPC payload & path validation/sanitization
│   ├── services/
│   │   ├── clipboardWatcher.ts      # Lightweight clipboard image monitor & deduplication
│   │   ├── fileManager.ts           # Safe transfer, verification, PNG/JPG/WebP conversion
│   │   ├── folderManager.ts         # Subfolder creation & monitored folder health checks
│   │   ├── fullscreenDetector.ts    # Windows foreground full-screen app detection
│   │   ├── screenshotWatcher.ts     # Chokidar watcher, file stabilization, self-ignore cache
│   │   ├── settingsService.ts       # electron-store persistence, history & stats
│   │   └── trayService.ts           # Windows system tray icon & context menu
│   ├── windows/
│   │   ├── dashboardWindow.ts       # Main dashboard BrowserWindow (hide-to-tray on close)
│   │   └── floatingAssistant.ts     # Floating popup BrowserWindow (alwaysOnTop, showInactive)
│   ├── main.ts                      # Electron entry point, lifecycle, queue & IPC handlers
│   ├── preload.ts                   # Secure contextBridge API (no Node integration in renderer)
│   └── types.ts                     # Shared TypeScript domain contracts
├── src/
│   ├── components/
│   │   ├── BotAvatar.tsx            # Expressive SnapSave Bot SVG avatar
│   │   ├── Dashboard.tsx            # Overview, History, Folder Management, Settings UI
│   │   └── FloatingAssistant.tsx    # Floating popup widget UI
│   ├── utils/
│   │   ├── formatters.ts            # Byte/date/path formatting helpers
│   │   └── sound.ts                 # Web Audio API Fluent notification chimes
│   ├── App.tsx                      # View router (?view=popup | ?view=dashboard) & theme sync
│   ├── index.css                    # Tailwind CSS & window drag region utilities
│   ├── main.tsx                     # React entry point
│   └── types.ts                     # Renderer TypeScript definitions
├── scripts/
│   └── generate-icons.mjs           # Generates multi-res icon.ico, icon.png, and tray icons
├── tests/
│   ├── fileManager.test.ts          # Conversion, collision avoidance, verified save tests
│   ├── validatorsAndSettings.test.ts# IPC validation, folder creation, settings/stats tests
│   └── watchers.test.ts             # Watcher stabilization, rapid capture & clipboard tests
├── package.json
├── tsconfig.json
├── tsconfig.main.json
├── vite.config.ts
└── tailwind.config.js
```

---

## Setup & Development

### Prerequisites
- **Windows 10 / Windows 11**
- **Node.js 20+** and **npm**

### Install & Run in Development

```bash
npm install
npm run dev
```

### Build & Run Production Bundle Locally

```bash
npm run build
npm start
```

### Build Windows Installer (`.exe`)

```bash
npm run dist:win
```

The NSIS Windows installer (`SnapSave Bot-Setup-1.0.0.exe`) and unpacked executable (`win-unpacked/SnapSave Bot.exe`) will be generated in `release/`.

---

## Testing Instructions

### 1. Automated Unit & Integration Tests

```bash
npm test
```

Runs the Vitest suite covering:
- Filename & folder name sanitization and IPC request validation.
- Safe screenshot saving, PNG → JPG / WebP conversion, collision avoidance, and verified destination checks before removing originals.
- Filesystem watcher stabilization, ignoring self-written paths, rapid consecutive screenshots, missing folder handling, and clipboard deduplication.
- Persistent settings, recent folders MRU, and daily/total statistics.

### 2. Manual End-to-End Windows Testing

1. Launch SnapSave Bot (`npm start` or run the installed app).
2. **Windows Snipping Tool (`Win + Shift + S`)**: Take a snip. Confirm the floating bot popup appears near the bottom-right corner with the preview, filename, and destination options.
3. **Rapid Consecutive Screenshots**: Take 3 screenshots quickly (`Win + PrintScreen` or drop 3 PNGs into `Pictures\Screenshots`). Confirm the `+2 queued` badge appears and each screenshot can be saved sequentially.
4. **Folder & Format Options**:
   - Click **New Folder**, create a subfolder inside the popup, switch format to `WebP`, rename the file, and click **Save**.
   - Verify the popup displays confirmation and automatically disappears, and the WebP file exists in the new folder.
5. **System Tray & Dashboard**:
   - Close the Dashboard window; verify SnapSave Bot stays in the Windows system tray.
   - Right-click the tray icon → **Pause Screenshot Detection**, verify icon/status changes, then **Resume Screenshot Detection**.
   - Open **Screenshot History** and verify thumbnails, Open Image, Open Folder, and Delete actions.

---

## Security Notes

- `contextIsolation: true`, `nodeIntegration: false`, and `sandbox: true` are enforced on all `BrowserWindow` instances.
- All IPC messages pass through strict runtime validators (`electron/ipc/validators.ts`).
- The renderer never receives raw Node `fs` or unrestricted filesystem APIs.
