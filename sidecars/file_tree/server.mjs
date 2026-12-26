import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync, watch, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SidecarApp, Response } from 'sidecar_sdk';
import {
  WorkspaceWatcherPool,
  createEntry,
  fsPathToUri,
  listDirectory,
  openExternally,
  readFilePreview,
  readRawFile,
  renameEntry,
  revealInExplorer,
  searchWorkspace,
  uriToFsPath,
  writeFileContent,
} from './fs_service.mjs';
import {
  getGitOverview,
  gitCommit,
  gitCommitFileDiff,
  gitCommitFiles,
  gitStageFile,
  gitUnstageFile,
  gitWorkingFileDiff,
} from './git_service.mjs';
import { readTurnFiles } from './turn_files_service.mjs';
import { applyUpdate, checkForUpdate, getCurrentVersion, isGitCheckout } from './updater_service.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const UI_TOKEN = process.env.ANTIGRAVITY_SIDECAR_UI_TOKEN?.trim() || '';
const DATA_DIR = process.env.ANTIGRAVITY_EXECUTABLE_DATA_DIR?.trim() || '';
const RECENT_FILE = DATA_DIR ? join(DATA_DIR, 'recent_workspaces.json') : '';
const PINS_FILE = DATA_DIR ? join(DATA_DIR, 'conversation_pins.json') : '';
const MAX_CONVERSATION_PINS = 200;
const DEV_HOT_RELOAD = isGitCheckout() || process.env.AGY_BS_DEV === '1';
const SERVER_BOOT_ID = String(Date.now());
const FRONTEND_FILES = new Set(['index.html', 'app.js', 'styles.css', 'highlighter.js', 'md_wysiwyg.js']);
let uiRev = 1;
const changedBackendFiles = new Set();

function fileStatSig(absPath) {
  try {
    const st = statSync(absPath);
    return `${st.size}:${Math.trunc(st.mtimeMs)}`;
  } catch {
    return '';
  }
}

function startSelfWatcher() {
  const sigCache = new Map();
  let uiTimer = null;
  let backendTimer = null;
  let watcher = null;

  const snapshotFile = (name) => {
    const p = join(__dirname, name);
    sigCache.set(name, fileStatSig(p));
  };

  for (const name of FRONTEND_FILES) snapshotFile(name);
  for (const name of ['server.mjs', 'fs_service.mjs', 'git_service.mjs', 'turn_files_service.mjs', 'updater_service.mjs']) {
    snapshotFile(name);
  }

  try {
    watcher = watch(__dirname, { recursive: false }, (_eventType, filename) => {
      const name = String(filename || '');
      if (!name) return;
      const abs = join(__dirname, name);

      if (FRONTEND_FILES.has(name)) {
        if (uiTimer) clearTimeout(uiTimer);
        uiTimer = setTimeout(() => {
          uiTimer = null;
          const next = fileStatSig(abs);
          const prev = sigCache.get(name) || '';
          if (next && next !== prev) {
            sigCache.set(name, next);
            uiRev += 1;
          }
        }, 250);
        uiTimer.unref?.();
        return;
      }

      if (/\.mjs$/i.test(name)) {
        if (backendTimer) clearTimeout(backendTimer);
        backendTimer = setTimeout(() => {
          backendTimer = null;
          const next = fileStatSig(abs);
          const prev = sigCache.get(name) || '';
          if (next && next !== prev) {
            sigCache.set(name, next);
            changedBackendFiles.add(name);
          }
        }, 500);
        backendTimer.unref?.();
      }
    });
    watcher.on('error', () => {});
    watcher.unref?.();
  } catch {}

  return () => {
    if (uiTimer) clearTimeout(uiTimer);
    if (backendTimer) clearTimeout(backendTimer);
    try { watcher?.close(); } catch {}
  };
}

const watchers = new WorkspaceWatcherPool();

function installEpipeGuard() {
  const isEpipe = (err) => err?.code === 'EPIPE';
  for (const stream of [process.stdout, process.stderr]) {
    stream?.on?.('error', (err) => {
      if (!isEpipe(err)) throw err;
    });
  }
  process.on('uncaughtException', (err) => {
    if (isEpipe(err)) return;
    try { console.error('[agy-better-sidebar] uncaughtException:', err); } catch {}
    process.exit(1);
  });
  process.on('unhandledRejection', (err) => {
    if (isEpipe(err)) return;
    try { console.error('[agy-better-sidebar] unhandledRejection:', err); } catch {}
  });
}

function runAgentApiAsync(args, { projectId } = {}) {
  const env = { ...process.env };
  if (projectId) env.ANTIGRAVITY_PROJECT_ID = projectId;
  const exe = env.ANTIGRAVITY_AGENTAPI_EXE;
  const file = exe || 'agentapi';
  const execArgs = exe ? ['agentapi', ...args] : args;
  return new Promise((resolvePromise, rejectPromise) => {
    execFile(
      file,
      execArgs,
      { encoding: 'utf-8', env, windowsHide: true, timeout: 10000, maxBuffer: 8 * 1024 * 1024 },
      (err, stdout) => {
        if (err) {
          rejectPromise(err);
          return;
        }
        try {
          const out = String(stdout ?? '').trim();
          resolvePromise(out ? JSON.parse(out) : {});
        } catch (parseErr) {
          rejectPromise(parseErr);
        }
      }
    );
  });
}

function readRecentWorkspaces() {
  if (!RECENT_FILE || !existsSync(RECENT_FILE)) return [];
  try {
    const raw = JSON.parse(readFileSync(RECENT_FILE, 'utf-8'));
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((p) => typeof p === 'string' && p.trim() && existsSync(p))
      .slice(0, 12)
      .map((p) => ({ path: p, name: basename(p) || p, uri: fsPathToUri(p) }));
  } catch {
    return [];
  }
}

function recordRecentWorkspace(fsPath) {
  if (!RECENT_FILE || !fsPath) return;
  try {
    mkdirSync(dirname(RECENT_FILE), { recursive: true });
    let list = [];
    if (existsSync(RECENT_FILE)) {
      try {
        const parsed = JSON.parse(readFileSync(RECENT_FILE, 'utf-8'));
        if (Array.isArray(parsed)) list = parsed.filter((x) => typeof x === 'string');
      } catch {}
    }
    const clean = resolve(fsPath);
    const next = [clean, ...list.filter((x) => x.toLowerCase() !== clean.toLowerCase())].slice(0, 12);
    writeFileSync(RECENT_FILE, JSON.stringify(next, null, 2), 'utf-8');
  } catch {}
}

function isValidConvId(convId) {
  return typeof convId === 'string' && /^[0-9a-zA-Z_-]+$/.test(convId);
}

function readConversationPinsMap() {
  if (!PINS_FILE || !existsSync(PINS_FILE)) return {};
  try {
    const raw = JSON.parse(readFileSync(PINS_FILE, 'utf-8'));
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  } catch {
    return {};
  }
}

function writeConversationPinsMap(map) {
  if (!PINS_FILE) return;
  try {
    mkdirSync(dirname(PINS_FILE), { recursive: true });
    const entries = Object.entries(map)
      .filter(([k, v]) => isValidConvId(k) && v && typeof v.path === 'string' && v.path.trim())
      .sort((a, b) => (Number(b[1].pinnedAt) || 0) - (Number(a[1].pinnedAt) || 0))
      .slice(0, MAX_CONVERSATION_PINS);
    writeFileSync(PINS_FILE, JSON.stringify(Object.fromEntries(entries), null, 2), 'utf-8');
  } catch {}
}

function getConversationPin(convId) {
  if (!isValidConvId(convId)) return { pin: null, stalePath: '' };
  const map = readConversationPinsMap();
  const rec = map[convId];
  if (!rec?.path) return { pin: null, stalePath: '' };
  const fsPath = uriToFsPath(rec.path);
  try {
    if (fsPath && existsSync(fsPath) && statSync(fsPath).isDirectory()) {
      return {
        pin: {
          path: fsPath,
          uri: fsPathToUri(fsPath),
          name: basename(fsPath) || fsPath,
          pinnedAt: Number(rec.pinnedAt) || 0,
        },
        stalePath: '',
      };
    }
  } catch {}
  delete map[convId];
  writeConversationPinsMap(map);
  return { pin: null, stalePath: rec.path };
}

function setConversationPin(convId, inputPath) {
  if (!isValidConvId(convId)) {
    throw Object.assign(new Error('缺少有效的对话 ID，无法锁定到对话'), { status: 400 });
  }
  const fsPath = uriToFsPath(inputPath);
  if (!fsPath || !existsSync(fsPath) || !statSync(fsPath).isDirectory()) {
    throw Object.assign(new Error('目标目录不存在或不是有效目录'), { status: 404 });
  }
  const clean = resolve(fsPath);
  const pinnedAt = Date.now();
  const map = readConversationPinsMap();
  map[convId] = { path: clean, pinnedAt };
  writeConversationPinsMap(map);
  watchers.touch(clean);
  recordRecentWorkspace(clean);
  return {
    path: clean,
    uri: fsPathToUri(clean),
    name: basename(clean) || clean,
    pinnedAt,
  };
}

function clearConversationPin(convId) {
  if (!isValidConvId(convId)) return false;
  const map = readConversationPinsMap();
  if (!(convId in map)) return false;
  delete map[convId];
  writeConversationPinsMap(map);
  return true;
}

function jsonError(err) {
  const status = typeof err?.status === 'number' ? err.status : 500;
  return new Response(JSON.stringify({ error: err?.message || String(err) }), {
    status,
    contentType: 'application/json; charset=utf-8',
  });
}

function readStatic(filename, contentType) {
  return () => {
    try {
      return new Response(readFileSync(join(__dirname, filename), 'utf-8'), {
        status: 200,
        contentType,
        headers: {
          'Cache-Control': 'no-store',
          'Access-Control-Allow-Origin': '*',
        },
      });
    } catch (err) {
      return new Response(`Error loading ${filename}: ${err.message}`, {
        status: 500,
        contentType: 'text/plain; charset=utf-8',
      });
    }
  };
}

async function resolveConversationWorkspaces(conversationId) {
  if (!conversationId || !/^[0-9a-zA-Z_-]+$/.test(conversationId)) {
    return [];
  }
  try {
    const data = await runAgentApiAsync(['get-conversation-metadata', conversationId]);
    const meta =
      data?.response?.conversationMetadata?.metadata ??
      data?.response?.conversation_metadata?.metadata ??
      data?.conversationMetadata?.metadata ??
      data?.metadata;
    const uris = meta?.workspaceUris ?? meta?.workspace_uris ?? [];
    if (!Array.isArray(uris)) return [];
    const results = [];
    for (const uri of uris) {
      const fsPath = uriToFsPath(uri);
      if (fsPath && existsSync(fsPath)) {
        try {
          if (statSync(fsPath).isDirectory()) {
            results.push({ uri: fsPathToUri(fsPath), path: fsPath, name: basename(fsPath) || fsPath });
          }
        } catch {}
      }
    }
    return results;
  } catch {
    return [];
  }
}

async function main() {
  installEpipeGuard();
  const app = new SidecarApp();

  app.page('/', readStatic('index.html', 'text/html; charset=utf-8'));
  app.page('/index.html', readStatic('index.html', 'text/html; charset=utf-8'));
  app.page('/styles.css', readStatic('styles.css', 'text/css; charset=utf-8'));
  app.page('/highlighter.js', readStatic('highlighter.js', 'application/javascript; charset=utf-8'));
  app.page('/md_wysiwyg.js', readStatic('md_wysiwyg.js', 'application/javascript; charset=utf-8'));
  app.page('/app.js', readStatic('app.js', 'application/javascript; charset=utf-8'));

  app.api('/api/resolve-workspace', async (data = {}) => {
    const convId = String(data.conversationId || app.config?.conversationId || '').trim();
    const workspaces = await resolveConversationWorkspaces(convId);
    for (const ws of workspaces) {
      watchers.touch(ws.path);
      recordRecentWorkspace(ws.path);
    }
    return {
      workspaces,
      recent: readRecentWorkspaces(),
    };
  }, 'POST');

  app.api('/api/validate-root', (data = {}) => {
    try {
      const raw = String(data.path || '').trim();
      const fsPath = uriToFsPath(raw);
      if (!fsPath || !existsSync(fsPath)) {
        return jsonError(Object.assign(new Error('目录不存在，请检查路径'), { status: 404 }));
      }
      if (!statSync(fsPath).isDirectory()) {
        return jsonError(Object.assign(new Error('输入的路径是文件而不是目录'), { status: 400 }));
      }
      watchers.touch(fsPath);
      recordRecentWorkspace(fsPath);
      return {
        workspace: {
          uri: fsPathToUri(fsPath),
          path: fsPath,
          name: basename(fsPath) || fsPath,
        },
        recent: readRecentWorkspaces(),
      };
    } catch (err) {
      return jsonError(err);
    }
  }, 'POST');

  app.api('/api/list', async (data = {}) => {
    try {
      const rootPath = uriToFsPath(data.rootPath || data.rootUri || '');
      const result = await listDirectory({
        rootPath,
        relPath: data.relPath || '',
        showHidden: data.showHidden !== false,
        compactFolders: data.compactFolders !== false,
      });
      const watchState = watchers.touch(result.rootPath);
      recordRecentWorkspace(result.rootPath);
      return { ...result, rev: watchState.rev, watching: watchState.watching };
    } catch (err) {
      return jsonError(err);
    }
  }, 'POST');

  app.api('/api/watch-version', (data = {}) => {
    const roots = Array.isArray(data.roots) ? data.roots : [];
    const states = {};
    for (const r of roots) {
      const fsPath = uriToFsPath(r);
      if (fsPath) states[r] = watchers.touch(fsPath);
    }
    if (!DEV_HOT_RELOAD) {
      return { states };
    }
    return {
      states,
      uiVersion: `${SERVER_BOOT_ID}-${uiRev}`,
      backendChanged: changedBackendFiles.size > 0,
      backendFiles: [...changedBackendFiles],
    };
  }, 'POST');

  app.api('/api/preview', (data = {}) => {
    try {
      return readFilePreview({
        rootPath: data.rootPath || data.rootUri || '',
        relPath: data.relPath || '',
        maxBytes: data.maxBytes,
      });
    } catch (err) {
      return jsonError(err);
    }
  }, 'POST');

  app.api('/api/save', (data = {}) => {
    try {
      const rootPath = data.rootPath || data.rootUri || '';
      const result = writeFileContent({
        rootPath,
        relPath: data.relPath || '',
        content: data.content,
        expectedMtimeMs: data.expectedMtimeMs ?? null,
        force: Boolean(data.force),
      });
      watchers.bump(rootPath);
      return result;
    } catch (err) {
      const status = typeof err?.status === 'number' ? err.status : 500;
      return new Response(JSON.stringify({ error: err?.message || String(err), conflict: Boolean(err?.conflict) }), {
        status,
        contentType: 'application/json; charset=utf-8',
      });
    }
  }, 'POST');

  // Authenticated GET endpoint for <img> preview tags
  app.api('/api/raw', (data = {}) => {
    try {
      if (UI_TOKEN && data.sig !== UI_TOKEN) {
        return new Response(JSON.stringify({ error: 'unauthorized' }), {
          status: 401,
          contentType: 'application/json; charset=utf-8',
        });
      }
      const res = readRawFile({
        rootPath: data.rootPath || data.rootUri || '',
        relPath: data.relPath || '',
      });
      return new Response(res.body, {
        status: res.status,
        contentType: res.contentType,
        headers: res.headers,
      });
    } catch (err) {
      return jsonError(err);
    }
  }, 'GET');

  app.api('/api/search', (data = {}) => {
    try {
      return searchWorkspace({
        rootPath: data.rootPath || data.rootUri || '',
        query: data.query || '',
        showHidden: data.showHidden !== false,
      });
    } catch (err) {
      return jsonError(err);
    }
  }, 'POST');

  app.api('/api/create', (data = {}) => {
    try {
      const rootPath = data.rootPath || data.rootUri || '';
      const result = createEntry({
        rootPath,
        parentRelPath: data.parentRelPath || '',
        name: data.name,
        type: data.type === 'dir' ? 'dir' : 'file',
      });
      watchers.bump(rootPath);
      return result;
    } catch (err) {
      return jsonError(err);
    }
  }, 'POST');

  app.api('/api/rename', (data = {}) => {
    try {
      const rootPath = data.rootPath || data.rootUri || '';
      const result = renameEntry({
        rootPath,
        relPath: data.relPath || '',
        newName: data.newName,
      });
      watchers.bump(rootPath);
      return result;
    } catch (err) {
      return jsonError(err);
    }
  }, 'POST');

  app.api('/api/open-external', async (data = {}) => {
    try {
      return await openExternally({
        rootPath: data.rootPath || data.rootUri || '',
        relPath: data.relPath || '',
      });
    } catch (err) {
      return jsonError(err);
    }
  }, 'POST');

  app.api('/api/reveal', async (data = {}) => {
    try {
      return await revealInExplorer({
        rootPath: data.rootPath || data.rootUri || '',
        relPath: data.relPath || '',
      });
    } catch (err) {
      return jsonError(err);
    }
  }, 'POST');

  app.api('/api/recent', () => ({ recent: readRecentWorkspaces() }), 'POST');

  // Conversation-level workspace pin APIs
  app.api('/api/conversation-pin/get', (data = {}) => {
    const convId = String(data.conversationId || app.config?.conversationId || '').trim();
    return getConversationPin(convId);
  }, 'POST');

  app.api('/api/conversation-pin/set', (data = {}) => {
    try {
      const convId = String(data.conversationId || app.config?.conversationId || '').trim();
      const pin = setConversationPin(convId, data.path || data.rootPath || data.rootUri || '');
      return { ok: true, pin };
    } catch (err) {
      return jsonError(err);
    }
  }, 'POST');

  app.api('/api/conversation-pin/clear', (data = {}) => {
    const convId = String(data.conversationId || app.config?.conversationId || '').trim();
    return { ok: true, cleared: clearConversationPin(convId) };
  }, 'POST');

  // Git drawer APIs
  app.api('/api/git/overview', async (data = {}) => {
    try {
      return await getGitOverview({
        rootPath: data.rootPath || data.rootUri || '',
        branch: data.branch || '',
        limit: data.limit || 60,
      });
    } catch (err) {
      return jsonError(err);
    }
  }, 'POST');

  app.api('/api/git/stage', async (data = {}) => {
    try {
      const rootPath = data.rootPath || data.rootUri || '';
      const res = await gitStageFile({ rootPath, relPath: data.relPath || '' });
      watchers.bump(rootPath);
      return res;
    } catch (err) {
      return jsonError(err);
    }
  }, 'POST');

  app.api('/api/git/unstage', async (data = {}) => {
    try {
      const rootPath = data.rootPath || data.rootUri || '';
      const res = await gitUnstageFile({ rootPath, relPath: data.relPath || '' });
      watchers.bump(rootPath);
      return res;
    } catch (err) {
      return jsonError(err);
    }
  }, 'POST');

  app.api('/api/git/commit', async (data = {}) => {
    try {
      const rootPath = data.rootPath || data.rootUri || '';
      const res = await gitCommit({
        rootPath,
        message: data.message,
        stageAll: data.stageAll !== false,
      });
      watchers.bump(rootPath);
      return res;
    } catch (err) {
      return jsonError(err);
    }
  }, 'POST');

  app.api('/api/git/commit-files', async (data = {}) => {
    try {
      return await gitCommitFiles({
        rootPath: data.rootPath || data.rootUri || '',
        hash: data.hash || '',
      });
    } catch (err) {
      return jsonError(err);
    }
  }, 'POST');

  app.api('/api/git/commit-diff', async (data = {}) => {
    try {
      return await gitCommitFileDiff({
        rootPath: data.rootPath || data.rootUri || '',
        hash: data.hash || '',
        relPath: data.relPath || data.path || '',
      });
    } catch (err) {
      return jsonError(err);
    }
  }, 'POST');

  app.api('/api/git/working-diff', async (data = {}) => {
    try {
      return await gitWorkingFileDiff({
        rootPath: data.rootPath || data.rootUri || '',
        relPath: data.relPath || data.path || '',
        staged: Boolean(data.staged),
        untracked: Boolean(data.untracked),
      });
    } catch (err) {
      return jsonError(err);
    }
  }, 'POST');

  // Turn files API
  app.api('/api/turn-files', (data = {}) => {
    try {
      const convId = String(data.conversationId || app.config?.conversationId || '').trim();
      return readTurnFiles(convId, { limit: data.limit || 200 });
    } catch (err) {
      return jsonError(err);
    }
  }, 'POST');

  let shutdownRef = () => {};

  // Update APIs
  app.api('/api/update/info', () => ({
    currentVersion: getCurrentVersion(),
    isGitCheckout: isGitCheckout(),
  }), 'POST');

  app.api('/api/update/check', async () => {
    try {
      return await checkForUpdate();
    } catch (err) {
      return jsonError(err);
    }
  }, 'POST');

  app.api('/api/update/apply', async () => {
    try {
      return await applyUpdate({ onWillRestart: () => shutdownRef() });
    } catch (err) {
      return jsonError(err);
    }
  }, 'POST');

  const ready = app.run();

  // Replace built-in sync agentapi handlers with async ones so metadata lookups never stall the event loop.
  app.api('/_sidecar/send-message', (data = {}) => {
    const args = ['send-message'];
    if (data.title) args.push('--title', data.title);
    args.push(data.conversationId, data.message);
    return runAgentApiAsync(args, { projectId: data.projectId });
  }, 'POST');
  app.api('/_sidecar/new-conversation', (data = {}) =>
    runAgentApiAsync(['new-conversation', '--model', data.model || 'flash', data.message], { projectId: data.projectId }),
    'POST'
  );
  app.api('/_sidecar/get-conversation-metadata', (data = {}) =>
    runAgentApiAsync(['get-conversation-metadata', data.conversationId]),
    'POST'
  );

  await ready;

  let shuttingDown = false;
  let stopSelfWatcher = () => {};
  const shutdown = async () => {
    if (shuttingDown) return;
    shuttingDown = true;
    stopSelfWatcher();
    watchers.closeAll();
    try { await app.close(); } catch {}
    process.exit(0);
  };
  shutdownRef = shutdown;
  if (DEV_HOT_RELOAD) {
    stopSelfWatcher = startSelfWatcher();
  }
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('[agy-better-sidebar] startup failed:', err);
  process.exit(1);
});
