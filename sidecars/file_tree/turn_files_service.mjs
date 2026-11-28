import { existsSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fsPathToUri } from './fs_service.mjs';

function readVarint(buf, offset) {
  let val = 0n;
  let shift = 0n;
  let i = offset;
  while (i < buf.length && i - offset < 10) {
    const b = buf[i++];
    if (i - offset === 10 && b > 1) break;
    val |= BigInt(b & 0x7f) << shift;
    if ((b & 0x80) === 0) return [Number(val), i];
    shift += 7n;
  }
  return [0, buf.length];
}

function parsePbMap(buf) {
  const fields = new Map();
  let i = 0;
  while (i < buf.length) {
    try {
      const [tag, nextI] = readVarint(buf, i);
      i = nextI;
      const fn = tag >>> 3;
      const wt = tag & 7;
      if (fn === 0) break;
      if (!fields.has(fn)) fields.set(fn, []);
      if (wt === 0) {
        const [val, nI] = readVarint(buf, i);
        i = nI;
        fields.get(fn).push(val);
      } else if (wt === 2) {
        const [len, nI] = readVarint(buf, i);
        i = nI;
        if (len < 0 || i + len > buf.length) break;
        fields.get(fn).push(buf.subarray(i, i + len));
        i += len;
      } else if (wt === 5) {
        fields.get(fn).push(buf.subarray(i, i + 4));
        i += 4;
      } else if (wt === 1) {
        fields.get(fn).push(buf.subarray(i, i + 8));
        i += 8;
      } else {
        break;
      }
    } catch {
      break;
    }
  }
  return fields;
}

function conversationDirectories() {
  const dataDir = process.env.ANTIGRAVITY_EXECUTABLE_DATA_DIR;
  if (dataDir) {
    const root = resolve(dataDir);
    for (let dir = root; dir !== dirname(dir); dir = dirname(dir)) {
      if (basename(dir) === 'sidecar_data') return [join(dirname(dir), 'conversations')];
    }
    return [join(root, 'conversations')];
  }
  return ['antigravity', 'antigravity-ide', 'antigravity-cli'].map((product) =>
    join(homedir(), '.gemini', product, 'conversations')
  );
}

function resolveConversationDb(conversationId) {
  if (!conversationId || typeof conversationId !== 'string' || !/^[0-9a-zA-Z_-]+$/.test(conversationId)) {
    return null;
  }
  for (const dir of conversationDirectories()) {
    const p = join(dir, `${conversationId}.db`);
    if (existsSync(p)) return p;
  }
  return null;
}

function safeFileSize(filePath) {
  try {
    const st = statSync(filePath);
    return st.isFile() ? st.size : null;
  } catch {
    return null;
  }
}

function extractEntriesFromTool(toolName, args, meta) {
  const out = [];
  if (toolName === 'read_file') {
    const p = args?.Path || args?.path;
    if (p) out.push({ action: 'read', actionLabel: '读取', path: p, size: null });
  } else if (toolName === 'write_file') {
    const p = args?.Path || args?.path;
    if (p) {
      const byteSize = typeof args?.Content === 'string'
        ? Buffer.byteLength(args.Content, 'utf8')
        : safeFileSize(p);
      out.push({ action: 'write', actionLabel: '写入', path: p, size: byteSize });
    }
  } else if (toolName === 'edit_file') {
    const p = args?.Path || args?.path;
    if (p) {
      const byteSize = typeof args?.Replacement === 'string'
        ? Buffer.byteLength(args.Replacement, 'utf8')
        : null;
      out.push({ action: 'edit', actionLabel: '编辑', path: p, size: byteSize });
    }
  } else if (toolName === 'mcp_agy-fast_fast_apply_edits' && Array.isArray(args?.edits)) {
    for (const ed of args.edits) {
      if (!ed?.path) continue;
      const isCreate = typeof ed.create === 'string';
      out.push({
        action: isCreate ? 'write' : 'edit',
        actionLabel: isCreate ? '写入' : '编辑',
        path: ed.path,
        size: isCreate ? Buffer.byteLength(ed.create, 'utf8') : null,
      });
    }
  } else if (toolName === 'mcp_agy-fast_fast_read_slices') {
    const paths = new Set();
    for (const p of [...(args?.paths || []), ...(args?.outlines || [])]) {
      if (typeof p === 'string') paths.add(p);
    }
    for (const s of args?.slices || []) {
      if (typeof s?.path === 'string') paths.add(s.path);
    }
    for (const p of paths) {
      out.push({ action: 'read', actionLabel: '读取', path: p, size: null });
    }
  }
  return out.map((item) => ({ ...item, ...meta }));
}

export function readTurnFiles(conversationId, { limit = 200 } = {}) {
  const dbPath = resolveConversationDb(conversationId);
  if (!dbPath) {
    return { available: false, counts: { all: 0, write: 0, edit: 0, read: 0 }, items: [] };
  }

  let db;
  try {
    db = new DatabaseSync(dbPath, { readOnly: true });
    const rows = db
      .prepare('SELECT idx, status, metadata, error_details FROM steps WHERE step_type = 132 ORDER BY idx DESC LIMIT ?')
      .all(Math.min(Math.max(Number(limit) || 200, 20), 500));

    const items = [];
    const counts = { all: 0, write: 0, edit: 0, read: 0 };

    for (const row of rows) {
      if (!row.metadata) continue;
      const metaBuf = Buffer.isBuffer(row.metadata) ? row.metadata : Buffer.from(row.metadata);
      const top = parsePbMap(metaBuf);
      const callBuf = top.get(4)?.[0];
      if (!Buffer.isBuffer(callBuf)) continue;
      const callFields = parsePbMap(callBuf);
      const toolName = Buffer.isBuffer(callFields.get(2)?.[0]) ? callFields.get(2)[0].toString('utf8') : '';
      if (!toolName) continue;

      const argsRaw = Buffer.isBuffer(callFields.get(3)?.[0]) ? callFields.get(3)[0].toString('utf8') : '';
      let args = {};
      try {
        args = argsRaw ? JSON.parse(argsRaw) : {};
      } catch {
        continue;
      }

      // Timestamp: field 8 (finished) or field 1 (created)
      const tsBuf = top.get(8)?.[0] || top.get(1)?.[0];
      let timestampMs = 0;
      if (Buffer.isBuffer(tsBuf)) {
        const tsFields = parsePbMap(tsBuf);
        const sec = tsFields.get(1)?.[0] || 0;
        if (sec > 0) timestampMs = sec * 1000;
      }

      const isError = Boolean(row.error_details && row.error_details.length > 0) || row.status === 4 || row.status === 5;
      const extracted = extractEntriesFromTool(toolName, args, {
        idx: row.idx,
        isError,
        timestampMs,
      });

      for (const item of extracted) {
        counts.all++;
        if (item.action === 'write') counts.write++;
        else if (item.action === 'edit') counts.edit++;
        else if (item.action === 'read') counts.read++;

        items.push({
          ...item,
          name: basename(item.path) || item.path,
          uri: fsPathToUri(item.path),
        });
      }
    }

    return { available: true, counts, items };
  } catch (err) {
    return { available: false, error: err?.message || String(err), counts: { all: 0, write: 0, edit: 0, read: 0 }, items: [] };
  } finally {
    try { db?.close(); } catch {}
  }
}
