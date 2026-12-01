import { execFile } from 'node:child_process';
import {
  existsSync,
  lstatSync,
  mkdirSync,
  openSync,
  readFileSync,
  readSync,
  readdirSync,
  realpathSync,
  renameSync,
  statSync,
  watch,
  writeFileSync,
  closeSync,
} from 'node:fs';
import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const MAX_COMPACT_DEPTH = 12;
const DEFAULT_PREVIEW_MAX_BYTES = 512 * 1024; // 512 KB
const MAX_RAW_BYTES = 25 * 1024 * 1024; // 25 MB
const SEARCH_MAX_RESULTS = 150;
const SEARCH_MAX_VISITED = 12000;
const WATCHER_IDLE_MS = 15 * 60 * 1000;

const ALWAYS_SKIP_SEARCH_DIRS = new Set([
  '.git',
  'node_modules',
  '.venv',
  'venv',
  '__pycache__',
  '.next',
  '.nuxt',
  'dist',
  'build',
  'target',
]);

const IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.gif', '.svg', '.webp', '.ico', '.bmp', '.avif']);
const MARKDOWN_EXTS = new Set(['.md', '.markdown', '.mdx']);
const BINARY_EXTS = new Set([
  '.pdf', '.epub', '.mobi', '.azw3',
  '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx',
  '.zip', '.rar', '.7z', '.tar', '.gz', '.bz2', '.xz',
  '.exe', '.dll', '.so', '.dylib', '.bin', '.wasm', '.pyc', '.class', '.jar',
  '.mp3', '.wav', '.flac', '.ogg', '.m4a', '.mp4', '.mkv', '.avi', '.mov', '.webm',
  '.ttf', '.otf', '.woff', '.woff2', '.eot',
  '.db', '.sqlite', '.sqlite3', '.psd', '.ai',
]);

const MIME_MAP = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.bmp': 'image/bmp',
  '.avif': 'image/avif',
  '.pdf': 'application/pdf',
  '.epub': 'application/epub+zip',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.ts': 'text/typescript; charset=utf-8',
  '.py': 'text/x-python; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.yaml': 'application/yaml; charset=utf-8',
  '.yml': 'application/yaml; charset=utf-8',
};

export function mimeForExt(ext) {
  return MIME_MAP[String(ext || '').toLowerCase()] || 'application/octet-stream';
}

export function uriToFsPath(input) {
  if (typeof input !== 'string') return '';
  const trimmed = input.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('file://')) {
    try {
      return resolve(fileURLToPath(trimmed));
    } catch {
      let raw = decodeURIComponent(trimmed.replace(/^file:\/\//i, ''));
      if (/^\/[A-Za-z]:/.test(raw)) raw = raw.slice(1);
      return resolve(raw);
    }
  }
  return resolve(trimmed);
}

export function fsPathToUri(absPath) {
  try {
    return pathToFileURL(resolve(absPath)).href;
  } catch {
    return '';
  }
}

export function normalizeRelPath(relPath) {
  if (!relPath || relPath === '.') return '';
  return relPath.split(sep).join('/').replace(/^\/+/, '');
}

export function isPathInside(rootPath, targetPath) {
  const realRoot = safeRealpath(rootPath);
  const realTarget = safeRealpath(targetPath);
  if (!realRoot || !realTarget) return false;
  const rel = relative(realRoot, realTarget);
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
}

function safeRealpath(p) {
  try {
    return realpathSync(p);
  } catch {
    try {
      const parent = realpathSync(dirname(p));
      return join(parent, basename(p));
    } catch {
      return null;
    }
  }
}

export function resolveSafeChild(rootPath, relPath = '') {
  const cleanRoot = uriToFsPath(rootPath);
  if (!cleanRoot || !existsSync(cleanRoot)) {
    throw Object.assign(new Error('工作区目录不存在'), { status: 404 });
  }
  const rootStat = statSync(cleanRoot);
  if (!rootStat.isDirectory()) {
    throw Object.assign(new Error('指定路径不是目录'), { status: 400 });
  }
  const normalizedRel = String(relPath || '').replace(/\\/g, '/').replace(/^\/+/, '');
  const target = normalizedRel ? resolve(cleanRoot, normalizedRel) : cleanRoot;
  if (!isPathInside(cleanRoot, target)) {
    throw Object.assign(new Error('禁止访问工作区之外的路径'), { status: 403 });
  }
  return { root: cleanRoot, target };
}

function sortEntries(a, b) {
  if (a.isDir !== b.isDir) return a.isDir ? -1 : 1;
  const aDot = a.name.startsWith('.');
  const bDot = b.name.startsWith('.');
  if (aDot !== bDot) return aDot ? -1 : 1;
  return a.name.localeCompare(b.name, 'zh-Hans-CN', { numeric: true, sensitivity: 'base' });
}

// Cache gitignore results per (root, dirRel) briefly so rapid refreshes stay fast.
const ignoreCache = new Map();
const IGNORE_CACHE_TTL_MS = 4000;

function checkGitIgnored(rootPath, relPaths) {
  if (!relPaths.length) return Promise.resolve(new Set());
  if (!existsSync(join(rootPath, '.git'))) {
    return Promise.resolve(new Set());
  }
  const cacheKey = `${rootPath}\0${relPaths.join('\0')}`;
  const cached = ignoreCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < IGNORE_CACHE_TTL_MS) {
    return Promise.resolve(cached.set);
  }
  return new Promise((resolvePromise) => {
    const child = execFile(
      'git',
      ['check-ignore', '--stdin', '-z'],
      { cwd: rootPath, windowsHide: true, timeout: 2000, maxBuffer: 2 * 1024 * 1024 },
      (err, stdout) => {
        // git check-ignore exits 1 when no paths are ignored; that is normal.
        const ignored = new Set();
        if (stdout) {
          for (const item of String(stdout).split('\0')) {
            if (item) ignored.add(item.replace(/\\/g, '/').replace(/\/+$/, ''));
          }
        }
        ignoreCache.set(cacheKey, { ts: Date.now(), set: ignored });
        if (ignoreCache.size > 200) {
          const oldestKey = ignoreCache.keys().next().value;
          ignoreCache.delete(oldestKey);
        }
        resolvePromise(ignored);
      }
    );
    child.on('error', () => resolvePromise(new Set()));
    try {
      child.stdin.end(relPaths.join('\0') + '\0');
    } catch {
      resolvePromise(new Set());
    }
  });
}

function readRawDirEntries(absDir) {
  let dirents;
  try {
    dirents = readdirSync(absDir, { withFileTypes: true });
  } catch {
    return [];
  }
  const items = [];
  for (const d of dirents) {
    const full = join(absDir, d.name);
    let isDir = d.isDirectory();
    let isSymlink = d.isSymbolicLink();
    let size = 0;
    let mtimeMs = 0;
    try {
      const st = isSymlink ? statSync(full) : lstatSync(full);
      isDir = st.isDirectory();
      size = isDir ? 0 : st.size;
      mtimeMs = st.mtimeMs;
    } catch {
      // Broken symlink or unreadable entry
    }
    items.push({
      name: d.name,
      absPath: full,
      isDir,
      isSymlink,
      size,
      mtimeMs,
    });
  }
  return items;
}

function checkDirHasChildren(absDir, showHidden) {
  try {
    const entries = readdirSync(absDir, { withFileTypes: true });
    if (showHidden) return entries.length > 0;
    return entries.some((e) => !e.name.startsWith('.'));
  } catch {
    return false;
  }
}

export async function listDirectory({
  rootPath,
  relPath = '',
  showHidden = true,
  compactFolders = true,
}) {
  const { root, target } = resolveSafeChild(rootPath, relPath);
  const rawItems = readRawDirEntries(target);

  const visibleItems = showHidden
    ? rawItems
    : rawItems.filter((item) => !item.name.startsWith('.'));

  visibleItems.sort(sortEntries);

  const relPathsForGit = visibleItems.map((item) => normalizeRelPath(relative(root, item.absPath)));
  const ignoredSet = await checkGitIgnored(root, relPathsForGit);

  const nodes = [];
  for (const item of visibleItems) {
    const itemRel = normalizeRelPath(relative(root, item.absPath));
    const isHidden = item.name.startsWith('.');
    const isIgnored = item.name === '.git' || ignoredSet.has(itemRel);

    if (item.isDir) {
      let currentAbs = item.absPath;
      let currentRel = itemRel;
      let displayName = item.name;
      const segments = [{ name: item.name, relPath: itemRel, absPath: item.absPath }];
      let anyHidden = isHidden;
      let anyIgnored = isIgnored;

      // Compact single-child directory chains (e.g. .mnemon/runtime)
      if (compactFolders && item.name !== '.git') {
        const visitedReal = new Set([safeRealpath(currentAbs)]);
        let depth = 0;
        while (depth < MAX_COMPACT_DEPTH) {
          const subRaw = readRawDirEntries(currentAbs);
          const subVisible = showHidden
            ? subRaw
            : subRaw.filter((s) => !s.name.startsWith('.'));
          if (subVisible.length !== 1 || !subVisible[0].isDir) break;
          const onlyChild = subVisible[0];
          const realNext = safeRealpath(onlyChild.absPath);
          if (!realNext || visitedReal.has(realNext)) break;
          visitedReal.add(realNext);

          const nextRel = normalizeRelPath(relative(root, onlyChild.absPath));
          displayName = `${displayName}/${onlyChild.name}`;
          currentAbs = onlyChild.absPath;
          currentRel = nextRel;
          segments.push({ name: onlyChild.name, relPath: nextRel, absPath: onlyChild.absPath });
          if (onlyChild.name.startsWith('.')) anyHidden = true;
          depth++;
        }
      }

      nodes.push({
        name: item.name,
        displayName,
        relPath: currentRel,
        absPath: currentAbs,
        uri: fsPathToUri(currentAbs),
        isDir: true,
        isHidden: anyHidden,
        isIgnored: anyIgnored,
        isSymlink: item.isSymlink,
        hasChildren: checkDirHasChildren(currentAbs, showHidden),
        segments,
        mtimeMs: item.mtimeMs,
      });
    } else {
      const ext = extname(item.name).toLowerCase();
      nodes.push({
        name: item.name,
        displayName: item.name,
        relPath: itemRel,
        absPath: item.absPath,
        uri: fsPathToUri(item.absPath),
        isDir: false,
        isHidden,
        isIgnored,
        isSymlink: item.isSymlink,
        ext,
        size: item.size,
        mtimeMs: item.mtimeMs,
      });
    }
  }

  return {
    rootPath: root,
    rootName: basename(root) || root,
    rootUri: fsPathToUri(root),
    relPath: normalizeRelPath(relative(root, target)),
    entries: nodes,
  };
}

function looksBinary(buffer) {
  const len = Math.min(buffer.length, 8192);
  let suspicious = 0;
  for (let i = 0; i < len; i++) {
    const b = buffer[i];
    if (b === 0) return true;
    if (b < 7 || (b > 14 && b < 32 && b !== 27)) suspicious++;
  }
  return len > 0 && suspicious / len > 0.2;
}

export function readFilePreview({ rootPath, relPath, maxBytes = DEFAULT_PREVIEW_MAX_BYTES }) {
  const { root, target } = resolveSafeChild(rootPath, relPath);
  if (!existsSync(target)) {
    throw Object.assign(new Error('文件不存在'), { status: 404 });
  }
  const st = statSync(target);
  if (st.isDirectory()) {
    throw Object.assign(new Error('目标是目录，无法作为文件预览'), { status: 400 });
  }

  const name = basename(target);
  const ext = extname(name).toLowerCase();
  const normalizedRel = normalizeRelPath(relative(root, target));
  const uri = fsPathToUri(target);
  const mime = mimeForExt(ext);
  const base = {
    name,
    relPath: normalizedRel,
    absPath: target,
    uri,
    ext,
    mime,
    size: st.size,
    mtimeMs: st.mtimeMs,
  };

  if (IMAGE_EXTS.has(ext)) {
    return { ...base, kind: 'image' };
  }

  if (BINARY_EXTS.has(ext)) {
    return { ...base, kind: 'binary' };
  }

  const limit = Math.min(Math.max(Number(maxBytes) || DEFAULT_PREVIEW_MAX_BYTES, 4096), 2 * 1024 * 1024);
  const readLen = Math.min(st.size, limit);
  const buf = Buffer.alloc(readLen);
  if (readLen > 0) {
    const fd = openSync(target, 'r');
    try {
      readSync(fd, buf, 0, readLen, 0);
    } finally {
      closeSync(fd);
    }
  }

  if (looksBinary(buf)) {
    return { ...base, kind: 'binary' };
  }

  const content = buf.toString('utf-8');
  const truncated = st.size > readLen;
  const lineCount = content ? content.split(/\r?\n/).length : 0;
  const kind = MARKDOWN_EXTS.has(ext) ? 'markdown' : 'text';

  return {
    ...base,
    kind,
    content,
    truncated,
    loadedBytes: readLen,
    lineCount,
  };
}

export function writeFileContent({ rootPath, relPath, content, expectedMtimeMs = null, force = false }) {
  const { root, target } = resolveSafeChild(rootPath, relPath);
  if (!existsSync(target)) {
    throw Object.assign(new Error('文件不存在'), { status: 404 });
  }
  const st = statSync(target);
  if (st.isDirectory()) {
    throw Object.assign(new Error('目标是目录，无法保存'), { status: 400 });
  }
  const ext = extname(target).toLowerCase();
  if (IMAGE_EXTS.has(ext) || BINARY_EXTS.has(ext)) {
    throw Object.assign(new Error('不支持直接编辑二进制或图片文件'), { status: 400 });
  }
  if (typeof content !== 'string') {
    throw Object.assign(new Error('无效的文件内容'), { status: 400 });
  }
  if (!force && expectedMtimeMs != null && Math.abs(st.mtimeMs - Number(expectedMtimeMs)) > 5) {
    const err = new Error('文件已在磁盘上被外部修改，请先刷新或选择强制覆盖');
    err.status = 409;
    err.conflict = true;
    throw err;
  }

  writeFileSync(target, content, 'utf-8');
  const nextStat = statSync(target);
  const lineCount = content ? content.split(/\r?\n/).length : 0;
  return {
    ok: true,
    relPath: normalizeRelPath(relative(root, target)),
    absPath: target,
    uri: fsPathToUri(target),
    size: nextStat.size,
    mtimeMs: nextStat.mtimeMs,
    lineCount,
  };
}

export function readRawFile({ rootPath, relPath }) {
  const { target } = resolveSafeChild(rootPath, relPath);
  if (!existsSync(target)) {
    throw Object.assign(new Error('文件不存在'), { status: 404 });
  }
  const st = statSync(target);
  if (st.isDirectory()) {
    throw Object.assign(new Error('目标是目录'), { status: 400 });
  }
  if (st.size > MAX_RAW_BYTES) {
    throw Object.assign(new Error('文件超过预览体积上限 (25 MB)'), { status: 413 });
  }
  const ext = extname(target).toLowerCase();
  return {
    body: readFileSync(target),
    contentType: mimeForExt(ext),
    status: 200,
    headers: { 'Cache-Control': 'no-store' },
  };
}

export function searchWorkspace({ rootPath, query, showHidden = true, maxResults = SEARCH_MAX_RESULTS }) {
  const { root } = resolveSafeChild(rootPath, '');
  const q = String(query || '').trim().toLowerCase();
  if (!q) return { rootPath: root, query: '', matches: [], truncated: false };

  const tokens = q.split(/\s+/).filter(Boolean);
  const matches = [];
  const queue = [''];
  let visited = 0;
  let truncated = false;
  const visitedDirs = new Set([safeRealpath(root)]);

  while (queue.length > 0 && matches.length < maxResults) {
    const currentRel = queue.shift();
    const currentAbs = currentRel ? join(root, currentRel) : root;
    const entries = readRawDirEntries(currentAbs);
    entries.sort(sortEntries);

    for (const entry of entries) {
      visited++;
      if (visited > SEARCH_MAX_VISITED) {
        truncated = true;
        break;
      }
      const isHidden = entry.name.startsWith('.');
      if (!showHidden && isHidden) continue;
      const entryRel = currentRel ? `${currentRel}/${entry.name}` : entry.name;
      const haystack = entryRel.toLowerCase();
      const matched = tokens.every((tok) => haystack.includes(tok));

      if (matched) {
        matches.push({
          name: entry.name,
          displayName: entry.name,
          relPath: entryRel,
          absPath: entry.absPath,
          uri: fsPathToUri(entry.absPath),
          isDir: entry.isDir,
          isHidden,
          isIgnored: entry.name === '.git' || ALWAYS_SKIP_SEARCH_DIRS.has(entry.name),
          ext: entry.isDir ? '' : extname(entry.name).toLowerCase(),
          size: entry.size,
          mtimeMs: entry.mtimeMs,
        });
        if (matches.length >= maxResults) {
          truncated = true;
          break;
        }
      }

      if (entry.isDir && !ALWAYS_SKIP_SEARCH_DIRS.has(entry.name)) {
        const rp = safeRealpath(entry.absPath);
        if (rp && !visitedDirs.has(rp)) {
          visitedDirs.add(rp);
          queue.push(entryRel);
        }
      }
    }
    if (truncated) break;
  }

  return { rootPath: root, query: q, matches, truncated };
}

export function createEntry({ rootPath, parentRelPath = '', name, type = 'file' }) {
  const trimmedName = String(name || '').trim();
  if (!trimmedName || trimmedName === '.' || trimmedName === '..' || /[\\/:*?"<>|\x00-\x1f]/.test(trimmedName)) {
    throw Object.assign(new Error('文件名包含非法字符或为空'), { status: 400 });
  }
  const { root, target: parentDir } = resolveSafeChild(rootPath, parentRelPath);
  const newPath = resolve(parentDir, trimmedName);
  if (!isPathInside(root, newPath)) {
    throw Object.assign(new Error('目标路径超出工作区范围'), { status: 403 });
  }
  if (existsSync(newPath)) {
    throw Object.assign(new Error('同名文件或文件夹已存在'), { status: 409 });
  }
  if (type === 'dir') {
    mkdirSync(newPath, { recursive: false });
  } else {
    writeFileSync(newPath, '', 'utf-8');
  }
  return {
    ok: true,
    relPath: normalizeRelPath(relative(root, newPath)),
    absPath: newPath,
    uri: fsPathToUri(newPath),
  };
}

export function renameEntry({ rootPath, relPath, newName }) {
  const trimmedName = String(newName || '').trim();
  if (!trimmedName || trimmedName === '.' || trimmedName === '..' || /[\\/:*?"<>|\x00-\x1f]/.test(trimmedName)) {
    throw Object.assign(new Error('新名称包含非法字符或为空'), { status: 400 });
  }
  const { root, target } = resolveSafeChild(rootPath, relPath);
  if (target === root) {
    throw Object.assign(new Error('不能重命名工作区根目录'), { status: 400 });
  }
  if (!existsSync(target)) {
    throw Object.assign(new Error('原文件或文件夹不存在'), { status: 404 });
  }
  const nextPath = resolve(dirname(target), trimmedName);
  if (!isPathInside(root, nextPath)) {
    throw Object.assign(new Error('目标路径超出工作区范围'), { status: 403 });
  }
  if (existsSync(nextPath) && nextPath.toLowerCase() !== target.toLowerCase()) {
    throw Object.assign(new Error('同名文件或文件夹已存在'), { status: 409 });
  }
  renameSync(target, nextPath);
  return {
    ok: true,
    relPath: normalizeRelPath(relative(root, nextPath)),
    absPath: nextPath,
    uri: fsPathToUri(nextPath),
  };
}

function encodePsCommand(script) {
  return Buffer.from(script, 'utf16le').toString('base64');
}

function psSingleQuote(str) {
  return `'${String(str).replace(/'/g, "''")}'`;
}

export function openExternally({ rootPath, relPath }) {
  const { target } = resolveSafeChild(rootPath, relPath);
  if (!existsSync(target)) {
    throw Object.assign(new Error('目标路径不存在'), { status: 404 });
  }
  return new Promise((resolvePromise, rejectPromise) => {
    if (process.platform === 'win32') {
      const winPath = target.replace(/\//g, '\\');
      const script = `Start-Process -FilePath ${psSingleQuote(winPath)}`;
      execFile(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-EncodedCommand', encodePsCommand(script)],
        { windowsHide: true, timeout: 10000 },
        (err, _stdout, stderr) => {
          if (err) rejectPromise(new Error(stderr?.trim() || err.message));
          else resolvePromise({ ok: true, path: target });
        }
      );
    } else if (process.platform === 'darwin') {
      execFile('open', [target], { timeout: 10000 }, (err) =>
        err ? rejectPromise(err) : resolvePromise({ ok: true, path: target })
      );
    } else {
      execFile('xdg-open', [target], { timeout: 10000 }, (err) =>
        err ? rejectPromise(err) : resolvePromise({ ok: true, path: target })
      );
    }
  });
}

export function revealInExplorer({ rootPath, relPath }) {
  const { target } = resolveSafeChild(rootPath, relPath);
  if (!existsSync(target)) {
    throw Object.assign(new Error('目标路径不存在'), { status: 404 });
  }
  return new Promise((resolvePromise, rejectPromise) => {
    if (process.platform === 'win32') {
      const winPath = target.replace(/\//g, '\\');
      const script = `Start-Process -FilePath 'explorer.exe' -ArgumentList ${psSingleQuote(`/select,"${winPath}"`)}`;
      execFile(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-EncodedCommand', encodePsCommand(script)],
        { windowsHide: true, timeout: 10000 },
        (err, _stdout, stderr) => {
          if (err) rejectPromise(new Error(stderr?.trim() || err.message));
          else resolvePromise({ ok: true, path: target });
        }
      );
    } else if (process.platform === 'darwin') {
      execFile('open', ['-R', target], () => resolvePromise({ ok: true, path: target }));
    } else {
      const dir = statSync(target).isDirectory() ? target : dirname(target);
      execFile('xdg-open', [dir], () => resolvePromise({ ok: true, path: target }));
    }
  });
}

export class WorkspaceWatcherPool {
  #entries = new Map();
  #gcTimer = null;

  constructor() {
    this.#gcTimer = setInterval(() => this.#evictIdle(), 60_000);
    this.#gcTimer.unref?.();
  }

  touch(rootPath) {
    const cleanRoot = uriToFsPath(rootPath);
    if (!cleanRoot || !existsSync(cleanRoot)) {
      return { rev: 0, watching: false, lastChangedAt: 0 };
    }
    let rec = this.#entries.get(cleanRoot);
    if (rec) {
      rec.lastAccessAt = Date.now();
      return { rev: rec.rev, watching: rec.watching, lastChangedAt: rec.lastChangedAt };
    }
    rec = {
      root: cleanRoot,
      rev: 1,
      watching: false,
      lastAccessAt: Date.now(),
      lastChangedAt: Date.now(),
      debounceTimer: null,
      watcher: null,
    };
    this.#startWatcher(rec);
    this.#entries.set(cleanRoot, rec);
    return { rev: rec.rev, watching: rec.watching, lastChangedAt: rec.lastChangedAt };
  }

  bump(rootPath) {
    const cleanRoot = uriToFsPath(rootPath);
    const rec = this.#entries.get(cleanRoot);
    if (rec) {
      rec.rev += 1;
      rec.lastChangedAt = Date.now();
      ignoreCache.clear();
    }
  }

  #startWatcher(rec) {
    const onEvent = (_eventType, filename) => {
      const f = String(filename || '').replace(/\\/g, '/');
      // Ignore rapid git lock churn
      if (f.endsWith('.lock') && f.includes('.git/')) return;
      if (rec.debounceTimer) clearTimeout(rec.debounceTimer);
      rec.debounceTimer = setTimeout(() => {
        rec.debounceTimer = null;
        rec.rev += 1;
        rec.lastChangedAt = Date.now();
        ignoreCache.clear();
      }, 220);
      rec.debounceTimer.unref?.();
    };

    try {
      const w = watch(rec.root, { recursive: true }, onEvent);
      w.on('error', () => {
        rec.watching = false;
      });
      w.unref?.();
      rec.watcher = w;
      rec.watching = true;
    } catch {
      try {
        const w = watch(rec.root, { recursive: false }, onEvent);
        w.on('error', () => {
          rec.watching = false;
        });
        w.unref?.();
        rec.watcher = w;
        rec.watching = true;
      } catch {
        rec.watching = false;
      }
    }
  }

  #evictIdle() {
    const now = Date.now();
    for (const [key, rec] of this.#entries) {
      if (now - rec.lastAccessAt > WATCHER_IDLE_MS) {
        this.#closeEntry(rec);
        this.#entries.delete(key);
      }
    }
  }

  #closeEntry(rec) {
    if (rec.debounceTimer) clearTimeout(rec.debounceTimer);
    try {
      rec.watcher?.close();
    } catch {}
  }

  closeAll() {
    if (this.#gcTimer) clearInterval(this.#gcTimer);
    for (const rec of this.#entries.values()) {
      this.#closeEntry(rec);
    }
    this.#entries.clear();
  }
}
