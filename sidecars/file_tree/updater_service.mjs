import { execFile } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
export const PLUGIN_ROOT = resolve(__dirname, '..', '..');

const REPO_SLUG = 'Yunc-Huang/agy-better-sidebar';
const LATEST_RELEASE_API = `https://api.github.com/repos/${REPO_SLUG}/releases/latest`;
const ALLOWED_ASSET_HOSTS = new Set(['github.com', 'objects.githubusercontent.com']);

export function getCurrentVersion() {
  try {
    const pkg = JSON.parse(readFileSync(join(PLUGIN_ROOT, 'plugin.json'), 'utf8'));
    return String(pkg.version || '0.0.0').replace(/^v/i, '');
  } catch {
    return '0.0.0';
  }
}

export function isGitCheckout() {
  return existsSync(join(PLUGIN_ROOT, '.git'));
}

export function compareSemver(a, b) {
  const parse = (v) =>
    String(v || '')
      .trim()
      .replace(/^v/i, '')
      .split('-')[0]
      .split('.')
      .map((n) => Number.parseInt(n, 10) || 0);
  const pa = parse(a);
  const pb = parse(b);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) return diff > 0 ? 1 : -1;
  }
  return 0;
}

function isAllowedDownloadUrl(rawUrl) {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'https:') return false;
    return ALLOWED_ASSET_HOSTS.has(u.hostname);
  } catch {
    return false;
  }
}

export async function checkForUpdate({ timeoutMs = 8000 } = {}) {
  const currentVersion = getCurrentVersion();
  const gitCheckout = isGitCheckout();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);

  try {
    const res = await fetch(LATEST_RELEASE_API, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': `agy-better-sidebar/${currentVersion}`,
      },
      signal: ctrl.signal,
    });
    if (!res.ok) {
      throw Object.assign(new Error(`GitHub API 请求失败 (HTTP ${res.status})`), { status: 502 });
    }
    const data = await res.json();
    const tagName = String(data.tag_name || '').trim();
    const latestVersion = tagName.replace(/^v/i, '');
    const assets = Array.isArray(data.assets) ? data.assets : [];
    const zipAsset =
      assets.find((a) => /^workspace-file-tree-.*\.zip$/i.test(String(a?.name || ''))) ||
      assets.find((a) => /\.zip$/i.test(String(a?.name || ''))) ||
      null;

    return {
      currentVersion,
      latestVersion: latestVersion || currentVersion,
      tagName: tagName || `v${currentVersion}`,
      hasUpdate: latestVersion ? compareSemver(latestVersion, currentVersion) > 0 : false,
      isGitCheckout: gitCheckout,
      releaseUrl: String(data.html_url || `https://github.com/${REPO_SLUG}/releases`),
      releaseName: String(data.name || tagName || ''),
      releaseNotes: String(data.body || '').slice(0, 1200),
      publishedAt: String(data.published_at || ''),
      assetName: zipAsset ? String(zipAsset.name) : '',
      assetUrl: zipAsset ? String(zipAsset.browser_download_url || '') : '',
      assetSize: zipAsset ? Number(zipAsset.size) || 0 : 0,
    };
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw Object.assign(new Error('检查更新超时，请检查网络连接'), { status: 504 });
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

function encodePsCommand(script) {
  return Buffer.from(script, 'utf16le').toString('base64');
}

function psSingleQuote(str) {
  return `'${String(str).replace(/'/g, "''")}'`;
}

function extractZip(zipPath, destDir) {
  return new Promise((resolvePromise, rejectPromise) => {
    if (process.platform === 'win32') {
      const script = `Expand-Archive -LiteralPath ${psSingleQuote(zipPath)} -DestinationPath ${psSingleQuote(destDir)} -Force`;
      execFile(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-EncodedCommand', encodePsCommand(script)],
        { windowsHide: true, timeout: 60000 },
        (err, _stdout, stderr) => {
          if (err) rejectPromise(new Error(stderr?.trim() || err.message));
          else resolvePromise();
        }
      );
    } else {
      execFile('unzip', ['-o', zipPath, '-d', destDir], { timeout: 60000 }, (err, _stdout, stderr) => {
        if (err) rejectPromise(new Error(stderr?.trim() || err.message));
        else resolvePromise();
      });
    }
  });
}

function runGitPull() {
  return new Promise((resolvePromise, rejectPromise) => {
    execFile(
      'git',
      ['pull', '--ff-only'],
      { cwd: PLUGIN_ROOT, windowsHide: true, timeout: 30000, encoding: 'utf8' },
      (err, stdout, stderr) => {
        if (err) rejectPromise(new Error((stderr || stdout || err.message || '').trim()));
        else resolvePromise(String(stdout || '').trim());
      }
    );
  });
}

function replacePluginContents(srcDir, dstDir) {
  // Remove existing entries in dstDir except .git (if any), then copy fresh files from srcDir.
  for (const name of readdirSync(dstDir)) {
    if (name === '.git') continue;
    rmSync(join(dstDir, name), { recursive: true, force: true });
  }
  cpSync(srcDir, dstDir, { recursive: true, force: true });
}

export async function applyUpdate({ onWillRestart } = {}) {
  if (isGitCheckout()) {
    // For git-based development checkouts, refuse blind overwrite and attempt fast-forward pull instead.
    const statusOut = await new Promise((resolvePromise) => {
      execFile(
        'git',
        ['status', '--porcelain'],
        { cwd: PLUGIN_ROOT, windowsHide: true, timeout: 5000, encoding: 'utf8' },
        (_err, stdout) => resolvePromise(String(stdout || '').trim())
      );
    });
    if (statusOut) {
      throw Object.assign(
        new Error('检测到当前插件目录为 Git 开发仓库且存在未提交改动，已阻止自动覆盖。请先提交或暂存本地修改后再更新。'),
        { status: 409 }
      );
    }
    const pullOut = await runGitPull();
    const nextVersion = getCurrentVersion();
    if (onWillRestart) setTimeout(onWillRestart, 400);
    return {
      ok: true,
      method: 'git-pull',
      version: nextVersion,
      message: pullOut || '已通过 git pull 同步最新代码',
    };
  }

  const info = await checkForUpdate();
  if (!info.hasUpdate) {
    return {
      ok: true,
      method: 'noop',
      version: info.currentVersion,
      message: `当前已是最新版本 v${info.currentVersion}`,
    };
  }
  if (!info.assetUrl || !isAllowedDownloadUrl(info.assetUrl)) {
    throw Object.assign(new Error('未找到可安全下载的发布压缩包'), { status: 400 });
  }

  const workDir = mkdtempSync(join(tmpdir(), 'agy-bs-update-'));
  const zipPath = join(workDir, info.assetName || 'update.zip');
  const extractDir = join(workDir, 'extracted');

  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 60000);
    let buf;
    try {
      const res = await fetch(info.assetUrl, {
        headers: { 'User-Agent': `agy-better-sidebar/${info.currentVersion}` },
        redirect: 'follow',
        signal: ctrl.signal,
      });
      if (!res.ok) {
        throw Object.assign(new Error(`下载发布包失败 (HTTP ${res.status})`), { status: 502 });
      }
      if (res.url && !isAllowedDownloadUrl(res.url)) {
        throw Object.assign(new Error('下载重定向地址不在允许的白名单域名内'), { status: 403 });
      }
      buf = Buffer.from(await res.arrayBuffer());
    } finally {
      clearTimeout(timer);
    }

    writeFileSync(zipPath, buf);
    await extractZip(zipPath, extractDir);

    const candidate = existsSync(join(extractDir, 'workspace-file-tree', 'plugin.json'))
      ? join(extractDir, 'workspace-file-tree')
      : existsSync(join(extractDir, 'plugin.json'))
        ? extractDir
        : '';
    if (!candidate) {
      throw new Error('发布包结构异常，未找到 plugin.json');
    }

    replacePluginContents(candidate, PLUGIN_ROOT);
    if (onWillRestart) setTimeout(onWillRestart, 450);

    return {
      ok: true,
      method: 'release-zip',
      version: info.latestVersion,
      message: `已更新至 v${info.latestVersion}，插件正在自动重载…`,
    };
  } finally {
    try { rmSync(workDir, { recursive: true, force: true }); } catch {}
  }
}
