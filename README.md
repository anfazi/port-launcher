# Port Launcher

A lightweight cross-platform (Windows, macOS, Linux) desktop app for starting, stopping, and monitoring local dev-server commands — with an integrated port inspector and a Laragon control panel. Built with Electron and no bundler: plain HTML/CSS/JS in the renderer, plain CommonJS modules in the main process.

## Features

- **Project management** — add any folder + command (`yarn start:dev`, `npm run start`, ...), toggle it on/off with a switch, and watch live stdout/stderr in a searchable log panel.
- **Grouped, searchable overview** — every project shown as a card, grouped by an optional **Group** field (with autocomplete from your existing groups), filterable by name/path/command/group. Run/Stop everything at once, or scoped to one group. Click a group's name to collapse/expand it.
- **Open in browser** — jump straight to `http://localhost:<port>` for any running project with a port set, one click from its card.
- **Auto-detection (folder)** — picking a project folder scans it for a listening port (`.env`, `app.listen(...)`) and for `package.json` `"scripts"`, offering both as one-click suggestions. Manual entry always still works.
- **Auto-detection (running server) + starting indicator** — when you start a project, its card shows a "Starting…" progress bar until the server's port is confirmed. The port is detected by watching stdout for it (fast path) and, in parallel, by scanning which port is actually `LISTENING` under the started process's tree (fallback for servers that don't print a recognizable port line) - whichever resolves first fills in the Port field if it wasn't set already. Gives up after 30s so the indicator never spins forever.
- **Edit Project** — change a project's name, folder, command, port, or group after the fact, from its card or its log panel.
- **Port Monitor** — every TCP port currently `LISTENING` on the machine, with owning PID and process name, and a one-click kill.
- **Per-project port check** — "Check Port" shows what's bound to a project's port and lets you kill a stuck process (the classic `EADDRINUSE` fix).
- **Laragon integration** — service status for Apache/Nginx/MySQL/MariaDB/PostgreSQL/Redis/Memcached/Mailpit/MailHog/PHP-CGI, start Laragon, reload Nginx/Apache config, and auto-detect + tail PHP/Apache/Nginx error logs.
- **Log panel** — regex-free substring search with match highlighting and prev/next navigation, copy all, clear, auto-clear on hot-reload detection, dark/light theme.

## Requirements

- **Windows** — port/process inspection uses `netstat`, `tasklist`, `taskkill` and PowerShell.
- **macOS / Linux** — uses `lsof` and `ps` (preinstalled on macOS) and process-group signals to stop a project's whole process tree.
- The **Laragon** tab is Windows-only and is hidden on other platforms.
- [Node.js](https://nodejs.org) (only needed once, to install Electron on first run). The repo ships an `.nvmrc`; with [nvm](https://github.com/nvm-sh/nvm) (macOS/Linux), run `nvm install && nvm use` in this folder. (`nvm-windows` does not read `.nvmrc`; install the version manually.)

### Tested with

| | Version |
|---|---|
| Last tested on macOS (Apple Silicon, macOS 15.6) | Node.js **v24.24.0**, Electron **33.4.11** |

## Getting started

1. Copy or clone this folder anywhere.
2. Double-click `launcher.bat`.
   - First run: creates a "Port Launcher" shortcut on your Desktop, then installs Electron automatically (needs internet, ~100–200 MB).
   - Every run after that: starts immediately.

On macOS/Linux (or manually on any OS):

```bash
npm install
npm start
```

## Usage

### Adding a project

In the sidebar, fill in:

| Field | Notes |
|---|---|
| Project Name | Any label, e.g. "Oda Backend" |
| Folder Path | Type it or click 📂 to browse. Triggers port/script auto-detection. |
| Command | e.g. `yarn start:dev`. If auto-detected `package.json` scripts appear, click one to fill this in. |
| Port *(optional)* | Enables the Check Port / live-status dot features. Auto-detected suggestions appear as chips. |
| Group *(optional)* | Free text; start typing to see existing groups as suggestions. |

Click **+ Add Project**.

### The Project view (default on launch)

Every project appears as a card, grouped by its Group field ("Ungrouped" last). Use the search box to filter by name, path, command, or group. **Run All** / **Stop All** in the header act on every project; each group heading has its own Run/Stop pair scoped to just that group.

From a card you can:
- Flip the switch (top-right) to start/stop the command.
- Click the card body to open its log panel.
- Command and port are shown as pill badges under the path.
- Use the icon row (bottom-right): open the project's port in your browser (grayed out with a tooltip until it has a port and is running), edit the project, or delete it (stops the process first, with a confirmation).

### The log panel

- Search with the box or `Ctrl+F`; matches highlight yellow (current match orange). `Enter` / **Next** / **Prev** step through them.
- **Copy All** copies the full log to the clipboard; **Clear** empties the current view.
- **Auto-clear on reload** (on by default) wipes the log automatically when a hot-reload/restart is detected (tsc/nodemon/webpack/Vite/HMR), so long dev sessions don't pile up and lag the UI.
- **Open Terminal in Folder** opens a terminal at the project's path.
- **Check Port** shows what's bound to the project's port, with a **Kill** button per PID.

### Port Monitor

Click the **Port Monitor** tab and it scans immediately - every TCP port currently `LISTENING`, with its PID and process name. Click **Refresh** any time to re-scan. Filter the list and kill any entry directly.

### Laragon panel

Click the **Laragon** tab.

Laragon has no official CLI to reliably start-all or force-stop services from outside itself. The practical workaround used here:

- **One-time setup**: in Laragon itself, open **Menu → Preferences → Auto Start** and check the services you want. After that, this app's **▶ Start via Laragon** button launches Laragon, which then auto-starts those services with no further clicks.
- **Stopping services**: there's no equally reliable trick — killing service processes directly from outside Laragon can leave Laragon's own state out of sync. Open Laragon and use its own **Stop All**.

Also available:
- **Reload Nginx / Reload Apache** — official Laragon CLI feature (reloads config; doesn't start a stopped service).
- **Auto-detect Logs** — scans your Laragon install for `error.log` / `error_log` / `php_error_log` / `access.log` files (checking the `tmp` folder first, since that's where PHP's error log usually lives).
- **Log viewer** — tails the selected file every 2s (pausable), with the same search/copy/clear tools as the project log panel.

If your Laragon isn't at the default `C:\laragon\laragon.exe`, click **Browse** in the Laragon panel and save the correct path.

### Dark / light mode

Click the moon/sun icon at the top of the sidebar. Your preference is remembered.

## Data storage

Nothing project-specific lives in this repo folder. Your project list and Laragon path are stored by Electron in your user profile:

```
%APPDATA%\port-launcher\projects.json
%APPDATA%\port-launcher\laragon.json
```

A fresh clone or pull on a new machine starts with an empty project list and the default Laragon path — nothing machine-specific to worry about leaking into the repo.

> This app was previously named `yarn-toggle-electron`. On first launch after updating, it automatically copies `projects.json`/`laragon.json` from the old `%APPDATA%\yarn-toggle-electron\` folder if the new one doesn't have them yet, so existing installs keep their saved projects.

## Project structure

```
main.js                  Electron entry point: creates the window, wires up IPC
preload.js                contextBridge API surface exposed to the renderer

src/
  constants.js             Shared tunables: log caps, reload markers, Laragon service list, ...
  lib/                      Plain Node modules, one responsibility each
    projectStore.js           Project list persistence + CRUD
    laragonConfigStore.js     Laragon path persistence
    processManager.js         Start/stop child processes
    portDetector.js            Detects a just-started server's port (log line + process-tree poll)
    logStore.js                In-memory log buffer + hot-reload auto-clear
    portUtils.js                netstat/tasklist/taskkill wrappers
    scriptDetector.js           Port + package.json script detection
    laragonStatus.js            Service status via tasklist
    laragonControl.js           Launch/reload Laragon
    laragonLogs.js               Error-log discovery + tailing
    windowContext.js             Shared reference to the main BrowserWindow
  ipc/                      ipcMain handlers, grouped by concern
    projectsIpc.js, portsIpc.js, laragonIpc.js

renderer/
  index.html
  styles.css
  scripts/                  One file per concern, loaded as plain (non-module) scripts
    utils.js                  HTML/regex escaping, custom modal, theme toggle
    searchController.js       Shared log-search/highlight logic
    projectsView.js           Project overview grid + per-project log panel
    editProjectModal.js       Edit Project modal
    laragonView.js            Laragon panel
    portMonitorView.js        Port Monitor panel
    nav.js                    Top-level Project / Port Monitor / Laragon nav
    app.js                    Composition root: keyboard shortcuts, IPC event listeners
```

No bundler or build step: the renderer is loaded directly via `<script src="...">` tags, in dependency order.

## Security notes

- The renderer runs with `contextIsolation: true` and `nodeIntegration: false`; all Node/OS access happens in the main process behind the fixed API surface in `preload.js`.
- Actions that take user-controlled paths (opening a terminal in a project folder, launching/reloading Laragon) use `spawn`/`execFile` with argument arrays rather than interpolated shell strings, plus path-existence and character validation, to avoid OS command injection.
- Port and PID values are validated as plain integers before being passed to `taskkill`.
- Port lookups (`Check Port`, Port Monitor) parse `netstat` output in JavaScript rather than piping untrusted input through `findstr`.
- "Open in browser" only ever sends a bare port number over IPC; the `http://localhost:<port>` URL passed to `shell.openExternal` is built and validated in the main process, never a renderer-supplied string.

## Troubleshooting

**`npm start` fails with `Electron failed to install correctly, please delete node_modules/electron and try installing again`:**

Check `node -v`. On macOS (arm64), Node.js v24.16.0 was seen to exit the Electron install step without error while leaving `node_modules/electron/dist` half-extracted and `path.txt` missing. Switch to a known-good version and reinstall Electron:

```bash
nvm install && nvm use      # picks the version in .nvmrc
rm -rf node_modules/electron
npm install
cat node_modules/electron/path.txt    # should print Electron.app/Contents/MacOS/Electron
```

If macOS shows "Malware Blocked and Moved to Trash" for `Electron.app`, do not restore it from the Trash or disable Gatekeeper. It was observed once, with Electron 31.7.7 on macOS 15.6, and did not occur with Electron 33.4.11.

**A project fails to start immediately with `[FAILED TO START] spawn C:\WINDOWS\system32\cmd.exe ENOENT`** (or a similar "Windows shell not found" message):

Project commands run through Windows' shell (`cmd.exe`), located via the `ComSpec` environment variable. On some machines `ComSpec` is stale or wrong - moved/reinstalled Windows, a corrupted profile, or the app launched under a restricted service account - even though `cmd.exe` itself is fine. The app already falls back to `%SystemRoot%\System32\cmd.exe` / `%windir%\System32\cmd.exe` if `ComSpec` doesn't check out, so this only surfaces when none of those resolve either. To fix it:

1. Open a terminal and run `echo %ComSpec%` and `echo %SystemRoot%`. Confirm the paths they print actually exist (e.g. in File Explorer).
2. If `SystemRoot` isn't `C:\Windows` (Windows installed on another drive, or a portable install), that's why - update `ComSpec` to match: System Properties → Advanced → Environment Variables → System variables → `ComSpec` → `%SystemRoot%\System32\cmd.exe`. Reboot afterward (environment variables are cached per session).
3. If the paths look right but `cmd.exe` is missing there, check whether antivirus quarantined it, then run `sfc /scannow` to repair system files.

## Pinning to the taskbar

`launcher.bat` already creates a "Port Launcher" shortcut on your Desktop the first time you run it (Windows won't let you pin a `.bat` file directly, so the shortcut points at `wscript.exe` running `scripts\start-hidden.vbs` instead — a real executable, and thus pinnable).

1. Right-click that Desktop shortcut and choose **Pin to taskbar** (or drag it there).
2. From then on, the taskbar icon runs `launcher.bat` silently in the background and opens the app window directly.

If you move this project folder, delete the old Desktop shortcut and run `launcher.bat` once (or `scripts\make-shortcut.vbs` directly) to regenerate it with the new path.

## Contributing

This is an internal tool without a formal contribution process — issues and PRs are still welcome if you're working from this repo.
