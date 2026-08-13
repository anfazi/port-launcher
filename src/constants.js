// Shared tunables and static lookup tables used across main-process modules.

const MAX_LOG_LINES = 2000;
const LOG_TAIL_MAX_BYTES = 300 * 1024; // read at most this many trailing bytes when tailing a log file
const LOG_FILE_SCAN_LIMIT = 40; // stop scanning once this many candidate log files are found
const LOG_FILE_SCAN_MAX_DEPTH = 6;

// Dev-server output that signals a hot-reload / restart is starting. When one
// of these appears the accumulated logs are wiped so they don't pile up
// (the main source of renderer lag) and the user only sees the fresh
// reload's output.
const RELOAD_MARKERS = [
  /file change detected/i, // tsc --watch / NestJS
  /restarting due to changes/i, // nodemon
  /\[nodemon\]\s+starting/i, // nodemon
  /compiling\.\.\./i, // webpack / Next.js / Angular
  /\[vite\][^\r\n]*(hmr update|page reload)/i, // vite
  /\bhmr\b[^\r\n]*update/i, // generic HMR
];

// Common services used by Laragon, checked via process name in tasklist.
// This is the most reliable approach since Laragon has no official CLI to
// report the status of all services at once.
const LARAGON_SERVICES = [
  { key: 'apache', label: 'Apache', exe: 'httpd.exe' },
  { key: 'nginx', label: 'Nginx', exe: 'nginx.exe' },
  { key: 'mysql', label: 'MySQL', exe: 'mysqld.exe' },
  { key: 'mariadb', label: 'MariaDB', exe: 'mariadbd.exe' },
  { key: 'postgresql', label: 'PostgreSQL', exe: 'postgres.exe' },
  { key: 'redis', label: 'Redis', exe: 'redis-server.exe' },
  { key: 'memcached', label: 'Memcached', exe: 'memcached.exe' },
  { key: 'mailpit', label: 'Mailpit', exe: 'mailpit.exe' },
  { key: 'mailhog', label: 'MailHog', exe: 'mailhog.exe' },
  { key: 'phpcgi', label: 'PHP (php-cgi)', exe: 'php-cgi.exe' },
];

// Ports are usually NOT in package.json (that's just a list of scripts).
// They typically live in .env files (PORT=xxxx) or directly in the entry
// point code such as app.listen(xxxx) / main.ts / server.js.
const PORT_DETECT_FILES = [
  '.env',
  '.env.local',
  '.env.development',
  '.env.development.local',
  'src/main.ts',
  'src/main.js',
  'src/index.ts',
  'src/index.js',
  'server.js',
  'index.js',
  'app.js',
];

// Looser regex: catches error.log, error_log, php_error_log,
// php_errors.log (plural), access.log, etc. - anything containing the
// word "error" or "access" ending in .log
const LARAGON_LOG_FILE_PATTERN = /(error[\w.-]*\.log$|error_log$|php_error_log$|access\.log$)/i;
const LARAGON_LOG_SKIP_DIRS = new Set(['www', 'node_modules', '.git', 'vendor', 'cache']);

// How often to re-check whether a just-started project's server has come up
// (process-tree/port scan), and how long to wait before giving up and just
// showing it as running anyway.
const PORT_STARTUP_POLL_MS = 1500;
const PORT_STARTUP_TIMEOUT_MS = 30000;

// Dev-server stdout lines that name the port they bound to. Best-effort -
// covers common tools (Vite, CRA/webpack-dev-server, Express/Nest-style
// console.log) but isn't exhaustive; the process-tree poll is the fallback
// for anything that doesn't match.
const PORT_LOG_PATTERNS = [
  /local:\s*https?:\/\/[^\s:]+:(\d{2,5})/i,
  /https?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0):(\d{2,5})/i,
  /listening on\D*(\d{2,5})/i,
  /server (?:started|running)\D*(\d{2,5})/i,
];

module.exports = {
  MAX_LOG_LINES,
  LOG_TAIL_MAX_BYTES,
  LOG_FILE_SCAN_LIMIT,
  LOG_FILE_SCAN_MAX_DEPTH,
  RELOAD_MARKERS,
  LARAGON_SERVICES,
  PORT_DETECT_FILES,
  LARAGON_LOG_FILE_PATTERN,
  LARAGON_LOG_SKIP_DIRS,
  PORT_STARTUP_POLL_MS,
  PORT_STARTUP_TIMEOUT_MS,
  PORT_LOG_PATTERNS,
};
