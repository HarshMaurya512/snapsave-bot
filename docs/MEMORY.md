# Engineering Memory & Lessons Learned — SnapSave Bot

This file captures concrete technical findings and gotchas discovered while building, testing, and packaging **SnapSave Bot** on Windows.

---

## 1. Windows `sharp` File Lock (`EPERM` / `EBUSY`)
- **Symptom**: Calling `sharp(tempDestPath).metadata()` on a file path caused subsequent `fs.promises.rename()` or test cleanup `fs.rmSync()` to fail with `EPERM` on Windows because libvips holds an open cached handle to the file.
- **Resolution**: Always read files into a `Buffer` via `fs.promises.readFile(...)` and pass the `Buffer` to `sharp(buffer)`—never pass file paths directly to `sharp(...)`.

## 2. Node / libuv `fs-event.c` Assertion on Windows 8.3 Short Paths
- **Symptom**: Watching a directory whose path contained a Windows 8.3 short segment (e.g., `C:\Users\HARSHM~1\AppData\Local\Temp\...` from `os.tmpdir()`) triggered a native libuv crash: `Assertion failed: !_wcsnicmp(filename, dir, dirlen), file src\win\fs-event.c, line 72`.
- **Resolution**: Normalize and resolve watched directories and ignored paths via `fs.realpathSync.native(...)` inside `ScreenshotWatcherService` (`electron/services/screenshotWatcher.ts`) so Chokidar always watches canonical long Windows paths.

## 3. npm 11 `allow-scripts` Behavior
- **Symptom**: `npm install` skipped postinstall scripts for `electron`, `esbuild`, and `sharp`, leaving `node_modules\electron\dist\electron.exe` absent until their install scripts were executed.
- **Resolution**: Explicitly ran `node node_modules/electron/install.js`, `node node_modules/esbuild/install.js`, and `node node_modules/sharp/install/check.js` and verified `electron.exe` and `sharp` versions.

## 4. `electron-builder` on Windows Without Developer Mode / Under Application Control
- **Symptom 1**: Extracting `winCodeSign-2.6.0.7z` failed with `ERROR: Cannot create symbolic link : A required privilege is not held by the client` for `darwin/10.12/lib/*.dylib`.
- **Symptom 2**: Default NSIS uninstaller extraction spawned the newly built unsigned `SnapSave Bot-Setup-1.0.0.exe`, which Windows Application Control blocked (`An Application Control policy has blocked this file`).
- **Resolution**: Set `"signAndEditExecutable": false` in `package.json` `build.win`, and added a custom NSIS script at `assets/installer.nsi` (using `UNINSTALL_APP_KEY` and `WriteUninstaller` directly inside `makensis.exe`). Note that running the unsigned `.exe` directly on locked-down Windows machines requires code signing or an Application Control exception, whereas `npm start` executes via the signed Electron runtime.

## 5. `npm start` vs `npm run dev` Port `5173` Guard
- **Symptom**: Probing `http://localhost:5173` unconditionally caused `npm start` to attach to an unrelated Vite server if port `5173` happened to be in use by another project.
- **Resolution**: Gated `useViteDev` in `electron/main.ts` on explicit `--dev` / `VITE_DEV_SERVER_URL` (`npm run dev`), ensuring `npm start` always loads `dist/index.html`.
