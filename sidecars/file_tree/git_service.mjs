import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fsPathToUri, readFilePreview, resolveSafeChild, uriToFsPath } from './fs_service.mjs';

function runGit(cwd, args, timeoutMs = 6000) {
  return new Promise((resolvePromise, rejectPromise) => {
    execFile(
      'git',
      ['-c', 'core.quotepath=false', ...args],
      { cwd, windowsHide: true, timeout: timeoutMs, maxBuffer: 8 * 1024 * 1024, encoding: 'utf8' },
      (err, stdout, stderr) => {
        if (err) {
          rejectPromise(new Error((stderr || err.message || '').trim()));
          return;
        }
        resolvePromise(String(stdout ?? ''));
      }
    );
  });
}

function parsePorcelainStatus(raw) {
  const entries = [];
  const tokens = raw.split('\0');
  for (let i = 0; i < tokens.length; i++) {
    const entry = tokens[i];
    if (!entry || entry.length < 4) continue;
    const x = entry[0];
    const y = entry[1];
    const pathPart = entry.slice(3);
    let origPath = '';
    if (x === 'R' || x === 'C' || y === 'R' || y === 'C') {
      origPath = tokens[i + 1] || '';
      i++;
    }
    const cleanPath = pathPart.replace(/\/+$/, '');
    const isUntracked = x === '?' && y === '?';
    const staged = x !== ' ' && x !== '?';
    const unstaged = y !== ' ' && y !== '?';
    let code = 'M';
    if (isUntracked) code = 'U';
    else if (x === 'A' || y === 'A') code = 'A';
    else if (x === 'D' || y === 'D') code = 'D';
    else if (x === 'R' || y === 'R') code = 'R';
    else if (x === 'U' || y === 'U') code = 'C';

    entries.push({
      path: cleanPath,
      origPath,
      name: basename(cleanPath) || cleanPath,
      dir: dirname(cleanPath) === '.' ? '' : dirname(cleanPath),
      indexStatus: x,
      workTreeStatus: y,
      code,
      isUntracked,
      staged,
      unstaged,
    });
  }
  return entries;
}

function parseRefNames(refsRaw) {
  if (!refsRaw) return [];
  return refsRaw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      const headMatch = /^HEAD -> (.+)$/.exec(s);
      if (headMatch) return { name: headMatch[1], isHead: true };
      return { name: s, isHead: false };
    })
    .filter((r) => r.name !== 'HEAD');
}

function parseNumstat(raw) {
  const map = new Map();
  if (!raw) return map;
  for (const line of String(raw).split(/\r?\n/)) {
    if (!line.trim()) continue;
    const parts = line.split('\t');
    if (parts.length < 3) continue;
    const addStr = parts[0].trim();
    const delStr = parts[1].trim();
    const rawPath = parts.slice(2).join('\t').trim().replace(/\\/g, '/');
    const isBinary = addStr === '-' || delStr === '-';
    const stat = {
      added: isBinary ? 0 : (Number(addStr) || 0),
      removed: isBinary ? 0 : (Number(delStr) || 0),
      isBinary,
    };
    map.set(rawPath, stat);
  }
  return map;
}

function getUntrackedFileStat(rootPath, relPath) {
  try {
    const preview = readFilePreview({ rootPath, relPath });
    if (preview.kind === 'image' || preview.kind === 'binary') {
      return { added: 0, removed: 0, isBinary: true };
    }
    const content = preview.content || '';
    const lineCount = content ? content.split(/\r?\n/).length : 0;
    return { added: lineCount, removed: 0, isBinary: false };
  } catch {
    return null;
  }
}

export async function getGitOverview({ rootPath, branch = '', limit = 60 }) {
  const cleanRoot = uriToFsPath(rootPath);
  if (!cleanRoot || !existsSync(cleanRoot)) {
    return { isGitRepo: false, rootPath: cleanRoot };
  }

  try {
    const inside = (await runGit(cleanRoot, ['rev-parse', '--is-inside-work-tree'])).trim();
    if (inside !== 'true') return { isGitRepo: false, rootPath: cleanRoot };
  } catch {
    return { isGitRepo: false, rootPath: cleanRoot };
  }

  let currentBranch = 'HEAD';
  try {
    currentBranch = (await runGit(cleanRoot, ['rev-parse', '--abbrev-ref', 'HEAD'])).trim() || 'HEAD';
  } catch {}

  let statusRaw = '';
  try {
    statusRaw = await runGit(cleanRoot, ['status', '--porcelain=v1', '-z', '-uall']);
  } catch {}

  let numstatRaw = '';
  try {
    numstatRaw = await runGit(cleanRoot, ['diff', 'HEAD', '--numstat']);
  } catch {
    try {
      numstatRaw = await runGit(cleanRoot, ['diff', '--numstat']);
    } catch {}
  }
  const numstatMap = parseNumstat(numstatRaw);

  const changes = parsePorcelainStatus(statusRaw).map((item) => {
    let stat = numstatMap.get(item.path) || null;
    if (!stat && item.isUntracked) {
      stat = getUntrackedFileStat(cleanRoot, item.path);
    }
    return {
      ...item,
      added: stat?.added ?? 0,
      removed: stat?.removed ?? 0,
      isBinary: Boolean(stat?.isBinary),
      hasStat: Boolean(stat),
      uri: fsPathToUri(join(cleanRoot, item.path)),
    };
  });

  let branches = [];
  try {
    const brOut = await runGit(cleanRoot, ['branch', '--format=%(refname:short)']);
    branches = brOut
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
  } catch {}

  const logArgs = [
    'log',
    `-n`,
    String(Math.min(Math.max(Number(limit) || 60, 10), 150)),
    '--format=%H%x1f%h%x1f%P%x1f%D%x1f%s%x1f%an%x1f%ar%x1f%ct%x1e',
  ];
  if (branch && branch !== '__all__') {
    logArgs.push(branch);
  } else {
    logArgs.push('--all');
  }

  const commits = [];
  try {
    const logOut = await runGit(cleanRoot, logArgs);
    for (const rec of logOut.split('\x1e')) {
      const trimmed = rec.trim();
      if (!trimmed) continue;
      const [hash, shortHash, parentsRaw, refsRaw, subject, author, relativeTime, ct] = trimmed.split('\x1f');
      if (!hash) continue;
      commits.push({
        hash,
        shortHash,
        parents: parentsRaw ? parentsRaw.split(' ').filter(Boolean) : [],
        refs: parseRefNames(refsRaw),
        subject: subject || '(无提交信息)',
        author: author || '',
        relativeTime: relativeTime || '',
        timestampMs: ct ? Number(ct) * 1000 : 0,
      });
    }
  } catch {}

  return {
    isGitRepo: true,
    rootPath: cleanRoot,
    branch: currentBranch,
    dirty: changes.length > 0,
    changes,
    branches,
    commits,
  };
}

export async function gitStageFile({ rootPath, relPath }) {
  const { root } = resolveSafeChild(rootPath, relPath);
  await runGit(root, ['add', '--', relPath]);
  return { ok: true };
}

export async function gitUnstageFile({ rootPath, relPath }) {
  const { root } = resolveSafeChild(rootPath, relPath);
  try {
    await runGit(root, ['restore', '--staged', '--', relPath]);
  } catch {
    await runGit(root, ['reset', 'HEAD', '--', relPath]);
  }
  return { ok: true };
}

export async function gitCommit({ rootPath, message, stageAll = true }) {
  const msg = String(message || '').trim();
  if (!msg) {
    throw Object.assign(new Error('请输入提交信息'), { status: 400 });
  }
  const { root } = resolveSafeChild(rootPath, '');
  if (stageAll) {
    await runGit(root, ['add', '-A']);
  }
  await runGit(root, ['commit', '-m', msg]);
  return { ok: true };
}

export async function gitCommitFiles({ rootPath, hash }) {
  const cleanHash = String(hash || '').trim();
  if (!/^[0-9a-f]{4,40}$/i.test(cleanHash)) {
    throw Object.assign(new Error('无效的提交哈希'), { status: 400 });
  }
  const { root } = resolveSafeChild(rootPath, '');
  const [out, statOut] = await Promise.all([
    runGit(root, ['diff-tree', '--no-commit-id', '--name-status', '-r', '--root', cleanHash]),
    runGit(root, ['diff-tree', '--no-commit-id', '--numstat', '-r', '--root', cleanHash]).catch(() => ''),
  ]);
  const statMap = parseNumstat(statOut);
  const files = [];
  for (const line of out.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const parts = line.split('\t');
    const code = parts[0]?.[0] || 'M';
    const filePath = parts[parts.length - 1] || '';
    if (filePath) {
      const normalized = filePath.replace(/\\/g, '/');
      const stat = statMap.get(normalized) || null;
      files.push({
        code,
        path: filePath,
        name: basename(filePath),
        added: stat?.added ?? 0,
        removed: stat?.removed ?? 0,
        isBinary: Boolean(stat?.isBinary),
        hasStat: Boolean(stat),
        uri: fsPathToUri(join(root, filePath)),
      });
    }
  }
  return { hash: cleanHash, files };
}

function parseUnifiedDiff(raw) {
  const rawLines = raw.split(/\r?\n/);
  const lines = [];
  let added = 0;
  let removed = 0;
  let oldLn = 0;
  let newLn = 0;
  let inPatch = false;
  let isBinary = false;
  const MAX_LINES = 800;

  for (const line of rawLines) {
    if (/^Binary files .* differ$/i.test(line) || /^GIT binary patch$/i.test(line)) {
      isBinary = true;
      break;
    }
    if (line.startsWith('@@ ')) {
      inPatch = true;
      const m = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@(.*)$/.exec(line);
      if (m) {
        oldLn = Number(m[1]);
        newLn = Number(m[2]);
      }
      if (lines.length < MAX_LINES) {
        lines.push({ type: 'hunk', text: line, oldLn: '', newLn: '' });
      }
      continue;
    }
    if (!inPatch) continue;
    if (lines.length >= MAX_LINES) continue;

    if (line.startsWith('+')) {
      added++;
      lines.push({ type: 'add', text: line.slice(1), oldLn: '', newLn: newLn++ });
    } else if (line.startsWith('-')) {
      removed++;
      lines.push({ type: 'del', text: line.slice(1), oldLn: oldLn++, newLn: '' });
    } else if (line.startsWith('\\')) {
      lines.push({ type: 'meta', text: line, oldLn: '', newLn: '' });
    } else {
      const content = line.startsWith(' ') ? line.slice(1) : line;
      lines.push({ type: 'ctx', text: content, oldLn: oldLn++, newLn: newLn++ });
    }
  }

  return {
    isBinary,
    added,
    removed,
    truncated: rawLines.length > MAX_LINES && lines.length >= MAX_LINES,
    lines,
  };
}

export async function gitCommitFileDiff({ rootPath, hash, relPath }) {
  const cleanHash = String(hash || '').trim();
  if (!/^[0-9a-f]{4,40}$/i.test(cleanHash)) {
    throw Object.assign(new Error('无效的提交哈希'), { status: 400 });
  }
  const cleanRel = String(relPath || '').replace(/\\/g, '/').replace(/^\/+/, '');
  if (!cleanRel) {
    throw Object.assign(new Error('缺少文件路径'), { status: 400 });
  }
  const { root } = resolveSafeChild(rootPath, cleanRel);
  const raw = await runGit(root, [
    'diff-tree',
    '--root',
    '-p',
    '--no-color',
    '-U3',
    cleanHash,
    '--',
    cleanRel,
  ]);

  return {
    hash: cleanHash,
    relPath: cleanRel,
    ...parseUnifiedDiff(raw),
  };
}

export async function gitWorkingFileDiff({ rootPath, relPath, staged = false, untracked = false }) {
  const cleanRel = String(relPath || '').replace(/\\/g, '/').replace(/^\/+/, '');
  if (!cleanRel) {
    throw Object.assign(new Error('缺少文件路径'), { status: 400 });
  }
  const { root } = resolveSafeChild(rootPath, cleanRel);

  if (untracked) {
    const preview = readFilePreview({ rootPath: root, relPath: cleanRel });
    if (preview.kind === 'image' || preview.kind === 'binary') {
      return { relPath: cleanRel, isBinary: true, added: 0, removed: 0, truncated: false, lines: [] };
    }
    const content = preview.content || '';
    const rawLines = content ? content.split(/\r?\n/) : [];
    const MAX_LINES = 800;
    const lines = [];
    if (rawLines.length > 0) {
      lines.push({ type: 'hunk', text: `@@ -0,0 +1,${rawLines.length} @@ (新文件)`, oldLn: '', newLn: '' });
      const take = Math.min(rawLines.length, MAX_LINES - 1);
      for (let i = 0; i < take; i++) {
        lines.push({ type: 'add', text: rawLines[i], oldLn: '', newLn: i + 1 });
      }
    }
    return {
      relPath: cleanRel,
      isBinary: false,
      added: rawLines.length,
      removed: 0,
      truncated: Boolean(preview.truncated) || rawLines.length > MAX_LINES - 1,
      lines,
    };
  }

  let raw = '';
  try {
    raw = await runGit(root, ['diff', 'HEAD', '--no-color', '-U3', '--', cleanRel]);
  } catch {
    // Fallback for repositories with unborn HEAD (no commits yet)
    raw = await runGit(root, ['diff', ...(staged ? ['--cached'] : []), '--no-color', '-U3', '--', cleanRel]);
  }

  if (!raw.trim() && staged) {
    try {
      raw = await runGit(root, ['diff', '--cached', '--no-color', '-U3', '--', cleanRel]);
    } catch {}
  }

  return {
    relPath: cleanRel,
    ...parseUnifiedDiff(raw),
  };
}
