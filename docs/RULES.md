# Engineering & Security Rules — SnapSave Bot

## 1. Electron Security Rules
- Always keep `contextIsolation: true`, `nodeIntegration: false`, and `sandbox: true` on every `BrowserWindow`.
- Never expose `ipcRenderer`, `fs`, `path`, or `child_process` directly to the renderer; expose only scoped methods in `electron/preload.ts`.
- Validate and sanitize every IPC argument in `electron/ipc/validators.ts` (`assertAbsolutePath`, `sanitizeFileName`, `sanitizeFolderName`, `validateSaveRequest`, `validatePartialSettings`).
- Maintain strict Content Security Policy in `index.html` (`default-src 'self'`, `script-src 'self'`).

## 2. Windows Filesystem & Image Handling Rules
- **Never pass file paths directly to `sharp(filePath)` for verification or post-write inspection.** On Windows, libvips caches file handles, causing `EPERM` / `EBUSY` errors during subsequent `rename` or cleanup. Always read into a `Buffer` via `fs.promises.readFile` and pass the `Buffer` to `sharp(buffer)`.
- **Always canonicalize watched paths with `fs.realpathSync.native(folder)`** before passing them to `chokidar.watch`. Windows 8.3 short paths (e.g., `HARSHM~1`) trigger a libuv assertion crash (`src\win\fs-event.c`) if mixed with long directory names returned by `ReadDirectoryChangesW`.
- **Never delete an original screenshot until the destination copy is verified**: write to `.snapsave_*.tmp`, verify `stat.size > 0` and valid `sharp` image metadata, atomically rename to a collision-free target (`resolveUniquePath`), and only then remove the original if `keepOriginalFile` is `false`.
- **Always register target and temp paths with `registerIgnorePath`** before writing so Chokidar never re-detects SnapSave's own writes.

## 3. UX & Focus Discipline
- Use `win.showInactive()` for the floating assistant so popups never steal keyboard focus from the user's active application.
- Respect `pauseDuringFullscreen` before displaying the floating assistant.
- Closing the Dashboard window must hide it to the Windows system tray rather than quitting the background watcher; quitting is explicit via the tray's **Exit SnapSave** menu item.

## 4. Development & Build Hygiene
- Keep `useViteDev` gated behind explicit `--dev` / `VITE_DEV_SERVER_URL` flags so `npm start` never attaches to an unrelated Vite server on port `5173`.
- Never commit `node_modules/`, `dist/`, `dist-electron/`, or `release/` (enforced by `.gitignore`).
- All backend changes must pass `npx tsc --noEmit`, `npm run build`, and `npm test`.
