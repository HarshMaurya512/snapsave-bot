# Product Requirements Document (PRD) — SnapSave Bot

## 1. Product Vision
**SnapSave Bot** is a lightweight, friendly Windows desktop assistant that detects screenshots automatically and asks where to save them via a compact floating popup—behaving like a smart desktop bot rather than a bulky traditional desktop app.

## 2. Target Users & Workflows
Windows users who capture screenshots frequently using:
- **Windows Snipping Tool (`Win + Shift + S`)** (clipboard-first and/or saved to `Pictures\Screenshots`)
- **Print Screen / `Win + PrintScreen`**
- **ShareX, Lightshot, Greenshot**, or any tool writing images to monitored folders

## 3. Core Functional Requirements

### 3.1 Screenshot Detection Engine
- Monitor Windows default `Pictures\Screenshots` (and OneDrive `Pictures\Screenshots` if present).
- Allow users to add/remove custom monitored directories.
- Detect newly created `.png`, `.jpg`, `.jpeg`, and `.webp` files.
- Support clipboard image monitoring for clipboard-only captures.
- Wait until files finish writing and Windows file locks are released before reading/previewing.
- Deduplicate identical captures across filesystem and clipboard watchers.
- Queue rapid consecutive screenshots without dropping captures.
- Ignore files written or moved internally by SnapSave Bot.
- Handle missing folders and permission errors gracefully without crashing.

### 3.2 Floating Bot Assistant
- Compact, rounded, frameless, always-on-top widget near a configurable screen corner (default: bottom-right).
- Draggable header with bot avatar (`BotAvatar`), source hint, and queue badge (`+N queued`).
- Displays screenshot preview, resolution, byte size, and message: `"Hey! Where would you like to save this screenshot?"`
- Editable filename (auto-generated `Screenshot_YYYY-MM-DD_HH-mm-ss`) and format selector (`Original`, `PNG`, `JPG`, `WebP`).
- Buttons for **Save**, **Cancel**, **Browse**, **New Folder**, and **Copy**.
- Automatically disappears after saving (or advances to next queued screenshot).
- Avoids stealing focus (`showInactive`) and defers popups when a full-screen application is active (configurable).

### 3.3 Folder & File Management
- **Browse Folder**: Native Windows folder picker (`dialog.showOpenDialog`).
- **Recent Folders** & **Default Folder** quick chips.
- **Create New Folder**: Inline subfolder creation inside the popup.
- **Remember Last Folder**: Auto-selects the previous destination.
- Collision-safe naming (`_1`, `_2`, ...) to prevent overwriting existing files.
- Verified transfer safety: write temporary file, verify non-zero size & valid image metadata, atomically rename, and only remove the original file after verification succeeds (when *Keep Original* is disabled).
- Open saved image and open destination folder actions.

### 3.4 Main Dashboard & System Tray
- **Overview**: Total saved count, today's screenshots, storage managed, active monitored folders, recent captures.
- **Screenshot History**: Searchable gallery with thumbnails, filename, date/time, saved location, open/folder/delete actions.
- **Folder Management**: Monitored folder health statuses (`Active`, `Unavailable`), default destination, recent destinations.
- **Settings**: Start with Windows, automatic popup toggle, popup corner position, notification sound, default image format, clipboard monitoring, keep original toggle, full-screen deferral, Dark/Light theme.
- **System Tray**: Open Dashboard, Pause/Resume Screenshot Detection, Open Settings, Exit SnapSave; closing Dashboard hides to tray so monitoring continues.

## 4. Non-Functional Requirements
- `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true` in all renderer windows.
- Validated IPC payloads (`electron/ipc/validators.ts`); no unrestricted filesystem exposure to renderer.
- Low idle CPU/memory footprint (event-driven `chokidar` + lightweight `clipboard.availableFormats()` guard).
- Windows NSIS installer (`.exe`) built with `electron-builder`.
