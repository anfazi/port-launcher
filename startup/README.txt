HOW TO USE (Command Toggle Runner)
====================================

INSTALLATION
------------
1. Make sure Node.js is installed on your Windows PC.
   Check with: node -v (in CMD)
   If missing, download from https://nodejs.org

2. Keep ALL files in one folder:

   yarn-toggle-electron/
   ├── main.js
   ├── preload.js
   ├── index.html
   ├── package.json
   └── launcher.bat

3. Double-click "launcher.bat"
   - First run: automatically installs Electron (needs internet, may take
     a while, ~100-200MB).
   - Next runs: starts fast, opens the app window directly.

MANAGING PROJECTS
------------------
1. In the bottom-left sidebar, fill in:
   - Project Name     : any name, e.g. "Scone Backend"
   - Folder Path      : e.g. D:\Gadag\Neuronworks\Project\scone-new
                        (or click "Browse" to pick it via a folder picker)
   - Command          : e.g. yarn start:dev
   - Port (optional)  : e.g. 3000 - enables the Check/Kill Port feature
                        (auto-detected suggestions may appear as chips
                        after picking a folder, based on .env / main.ts /
                        server.js content - click a chip to use it)
   Then click "+ Add Project".

2. Each project appears as a card with its own toggle switch to
   start/stop the command.

3. Click a project card to open its log panel on the right.

4. In the log panel:
   - Type in the "Search logs..." box or press Ctrl+F to jump to it.
     Matches are highlighted yellow (current match in orange).
   - Press Enter / "Next" / "Prev" to jump between matches.
   - "Copy All" copies the entire log to your clipboard.
   - "Clear" empties the log currently shown on screen.
   - Log text can be selected and copied with your mouse and Ctrl+C
     like normal text.

5. To remove a project, click the "x" button on its card (any running
   process is stopped automatically first).

6. Closing the app (clicking X) automatically stops all running
   processes.

7. PORT FEATURE (if a port was set):
   - Click "Check Port" in the log panel to see which process is using
     that port (PID and LISTENING status usually appear).
   - If there's a leftover stuck process (commonly the cause of
     EADDRINUSE errors), click "Kill" next to its PID to force-kill it.
   - If the port is free, you'll see a green "Port is free" message.

8. OPEN CMD FEATURE:
   - Click "Open CMD in Folder" to open a regular Command Prompt window
     already pointed at that project's folder. Useful for manual
     commands like git, npm install, yarn add, etc.

DARK / LIGHT MODE
-------------------
Click the moon/sun icon (top-right of the sidebar header) to switch
between dark and light theme. Your preference is remembered
automatically for next time.

LARAGON INTEGRATION
---------------------
There's a "Laragon" card fixed above the project list in the sidebar.
Click it to open the Laragon control panel.

Important, honest limitation: Laragon has NO official CLI to "start all"
or force-stop services reliably from outside the app itself (verified
against official docs and the Laragon community). However, there IS a
reliable one-time workaround for starting:

  ONE-TIME SETUP (in Laragon itself):
  Open Laragon → Menu → Preferences → "Auto Start" → check the services
  you want to auto-start (Apache/Nginx, MySQL, etc).

  After that, this app's "Start via Laragon" button will silently launch
  those services with no extra clicks needed - Laragon's own auto-start
  preference does the work.

  For stopping, there's no equally reliable trick: force-killing service
  processes directly (outside Laragon) can leave Laragon's own internal
  state out of sync with reality. So "Stop via Laragon App" simply opens
  Laragon for you - from there, click "Stop All" inside its own window
  as usual.

The features here:

0. START VIA LARAGON / STOP VIA LARAGON APP - the two buttons at the top:
   - "Start via Laragon" launches Laragon (which, if the Auto Start
     preference above is set, immediately starts your configured
     services with no further clicks).
   - "Stop via Laragon App" opens Laragon's own window so you can click
     "Stop All" there yourself.

1. SERVICE STATUS - scans running processes (Apache, Nginx, MySQL,
   MariaDB, PostgreSQL, Redis, Memcached, Mailpit, MailHog, PHP-CGI) via
   Windows tasklist. Green dot = running, gray = stopped. Auto-refreshes
   every 5 seconds.

3. RELOAD NGINX / RELOAD APACHE - this is an OFFICIAL Laragon feature
   (calls "laragon.exe reload nginx/apache"), useful for reloading
   config without a manual restart. Note: this reloads config, it does
   not start a stopped service.

4. AUTO-DETECT LOGS - since PHP/Apache/Nginx error log locations vary
   depending on the installed version (e.g.
   bin\php\php-8.2.x\logs\php_error_log, or the "tmp" folder), this
   button scans your Laragon installation folder automatically looking
   for files like error.log / error_log / php_error_log / php_errors.log
   / access.log. Results appear as a clickable list.

5. LOG VIEWER - click one of the found log files, its content appears
   and auto-refreshes every 2 seconds (can be paused with the
   "Pause Auto-refresh" button). Same as the project panel: searchable
   (Ctrl+F), Copy All, and Clear (Clear genuinely empties the view -
   it won't be refilled with old content).

SETTING THE LARAGON PATH:
- Default path is already set to: C:\laragon\laragon.exe
- If your Laragon path is different, click "Browse" in the Laragon
  panel to pick laragon.exe directly, then click "Save".

NOTES
-----
- Commands are written as a single line, e.g. "yarn start:dev",
  "npm run dev", "node server.js", etc. - automatically split into
  command + arguments.
- Project data (name, path, command, port) is stored permanently at:
  %APPDATA%\yarn-toggle-electron\projects.json
  To reset all projects, delete that file and reopen the app.
- To turn this into a standalone .exe later (no npm install needed,
  no Node.js required on other PCs), "electron-builder" can be used -
  just ask, and I'll set up the configuration.

PINNING TO THE WINDOWS TASKBAR
-------------------------------
Windows does not allow pinning a .bat file directly to the taskbar
(only real .exe targets can be pinned). Here's the workaround included
in this folder:

1. Double-click "make-shortcut.vbs" ONCE.
   - This creates a shortcut called "Command Toggle Runner" on your
     Desktop. A confirmation popup will appear when it's done.

2. Right-click that new Desktop shortcut and choose "Pin to taskbar"
   (or just drag the shortcut onto your taskbar).
   - This works because the shortcut's target is wscript.exe (a real
     executable) running "start-hidden.vbs" behind the scenes, instead
     of pointing at launcher.bat directly.

3. From now on, just click the taskbar icon to start the app - it runs
   launcher.bat silently in the background (no black CMD window flash)
   and opens the app window directly.

Note: on first run (if node_modules isn't installed yet), there's a
short delay with no visible progress window since it runs hidden - this
is expected, just wait a few seconds for the Electron window to appear.
If you'd rather see the install progress the first time, run
"launcher.bat" directly (double-click it, not the shortcut) just once
first, then use the pinned taskbar shortcut afterwards.

If you ever move this project folder to a different location, re-run
"make-shortcut.vbs" once to regenerate the shortcut with the correct
new path (the old pinned shortcut would otherwise point to the wrong
folder).

PUSHING THIS TO GIT

--------------------
A .gitignore is included. The main thing it excludes is node_modules/
(regenerated automatically on first run via launcher.bat, no need to
commit it).

Important: none of your personal setup (project list, folder paths,
Laragon path) lives inside this project folder, so there's nothing
machine-specific to worry about leaking into the repo. All of that is
stored separately by Electron in:
  %APPDATA%\yarn-toggle-electron\projects.json
  %APPDATA%\yarn-toggle-electron\laragon.json

This means: when you (or a teammate) clone/pull this repo on a new
machine, the app starts with an empty project list and the default
Laragon path (C:\laragon\laragon.exe). You just add your projects again
through the "+ Add Project" form and adjust the Laragon path if needed
via the "Browse" button - a one-time step per machine.
