(() => {
const urlParams = new URLSearchParams(window.location.search);
const SIDECAR_TOKEN = urlParams.get('token') || '';

const state = {
  // Active workspace roots: [{ uri, path, name }]
  roots: [],
  hostRootPaths: [],
  conversationId: '',
  pinnedPath: '',
  manualOverride: false,
  recent: [],
  rootHistory: [],
  rootHistoryIndex: -1,
  _navigatingHistory: false,
  // Preferences
  showHidden: true,
  compactFolders: true,
  mdRendered: true,
  mdWysiwyg: true,
  wrapLines: false,
  layoutMode: 'auto', // 'auto' | 'vertical' | 'horizontal'
  showToolbarLabels: true,
  autoCheckUpdate: true,
  autoInstallUpdate: false,
  updateInfo: null,
  updateChecking: false,
  updateApplying: false,
  // Tree cache: Map<dirKey, entries[]> where dirKey = `${rootPath}\0${relPath}`
  dirCache: new Map(),
  // Expanded keys: Set<dirKey>
  expanded: new Set(),
  // Watch revisions per rootPath
  watchRevs: new Map(),
  uiVersion: '',
  _reloadHintShown: false,
  _backendBannerDismissed: false,
  // Flattened visible rows for keyboard navigation
  visibleRows: [],
  // Selection & Preview
  selectedKey: '',
  selectedRow: null,
  preview: null, // { rootPath, relPath, data }
  isEditing: false,
  editorDirty: false,
  editorDraft: '',
  // Search
  searchQuery: '',
  searchResults: null, // [{ rootPath, rootName, matches, truncated }]
  searchTimer: null,
  // Modal callback
  modalSubmit: null,
  // Layout
  horizontalSplit: false,
  lastAutoWide: false,
  previewMaximized: false,
  // Bottom drawer (Git + 本轮文件)
  drawerCollapsed: false,
  drawerTab: 'git', // 'git' | 'turnFiles'
  gitChangesOpen: true,
  gitGraphOpen: true,
  gitBranchFilter: '__all__',
  gitData: null,
  expandedCommitHash: '',
  expandedCommitFileKey: '',
  expandedChangePath: '',
  commitFilesCache: new Map(),
  commitDiffCache: new Map(),
  changeDiffCache: new Map(),
  tfFilter: 'all',
  turnFilesData: null,
};

const $ = (id) => document.getElementById(id);

const els = {
  searchInput: $('search-input'),
  searchClear: $('search-clear'),
  btnGoBack: $('btn-go-back'),
  btnGoForward: $('btn-go-forward'),
  btnGoParent: $('btn-go-parent'),
  btnNewFile: $('btn-new-file'),
  btnNewFolder: $('btn-new-folder'),
  btnCollapseAll: $('btn-collapse-all'),
  btnRefresh: $('btn-refresh'),
  btnToggleLayout: $('btn-toggle-layout'),
  layoutQuickLabel: $('layout-quick-label'),
  btnPinWorkspace: $('btn-pin-workspace'),
  btnSettings: $('btn-settings'),
  btnPathBar: $('btn-path-bar'),
  settingsBackdrop: $('settings-backdrop'),
  settingsClose: $('settings-close'),
  settingsDone: $('settings-done'),
  settingCompactFolders: $('setting-compact-folders'),
  settingShowHidden: $('setting-show-hidden'),
  settingLayoutMode: $('setting-layout-mode'),
  settingToolbarLabels: $('setting-toolbar-labels'),
  settingWrapLines: $('setting-wrap-lines'),
  settingMdEditMode: $('setting-md-edit-mode'),
  settingsUpdateDot: $('settings-update-dot'),
  updateVersionLabel: $('update-version-label'),
  updateStatusText: $('update-status-text'),
  btnCheckUpdate: $('btn-check-update'),
  btnApplyUpdate: $('btn-apply-update'),
  linkReleaseNotes: $('link-release-notes'),
  settingAutoCheckUpdate: $('setting-auto-check-update'),
  settingAutoInstallUpdate: $('setting-auto-install-update'),
  appShell: $('app'),
  rightCol: $('right-col'),
  manualBar: $('manual-bar'),
  manualPathInput: $('manual-path-input'),
  manualPathGo: $('manual-path-go'),
  manualPathReset: $('manual-path-reset'),
  backendUpdateBanner: $('backend-update-banner'),
  backendUpdateText: $('backend-update-text'),
  backendUpdateClose: $('backend-update-close'),
  splitContainer: $('split-container'),
  treePane: $('tree-pane'),
  treeContent: $('tree-content'),
  splitter: $('splitter'),
  previewPane: $('preview-pane'),
  previewIcon: $('preview-icon'),
  previewName: $('preview-name'),
  previewMeta: $('preview-meta'),
  previewBody: $('preview-body'),
  btnMdMode: $('btn-md-mode'),
  btnMdEditMode: $('btn-md-edit-mode'),
  btnEditFile: $('btn-edit-file'),
  btnSaveFile: $('btn-save-file'),
  btnWrapMode: $('btn-wrap-mode'),
  btnCopyPreview: $('btn-copy-preview'),
  btnOpenTab: $('btn-open-tab'),
  btnOpenExt: $('btn-open-ext'),
  btnMaximizePreview: $('btn-maximize-preview'),
  btnClosePreview: $('btn-close-preview'),
  watchDot: $('watch-dot'),
  statusText: $('status-text'),
  statusHint: $('status-hint'),
  contextMenu: $('context-menu'),
  modalBackdrop: $('modal-backdrop'),
  modalTitle: $('modal-title'),
  modalSubtitle: $('modal-subtitle'),
  modalInput: $('modal-input'),
  modalError: $('modal-error'),
  modalCancel: $('modal-cancel'),
  modalConfirm: $('modal-confirm'),
  toast: $('toast'),
  drawerSplitter: $('drawer-splitter'),
  bottomDrawer: $('bottom-drawer'),
  tabGit: $('tab-git'),
  tabTurnFiles: $('tab-turn-files'),
  gitChangesBadge: $('git-changes-badge'),
  turnFilesBadge: $('turn-files-badge'),
  btnDrawerRefresh: $('btn-drawer-refresh'),
  btnDrawerToggle: $('btn-drawer-toggle'),
  panelGit: $('panel-git'),
  panelTurnFiles: $('panel-turn-files'),
  gitCommitInput: $('git-commit-input'),
  btnGitCommit: $('btn-git-commit'),
  gitChangesToggle: $('git-changes-toggle'),
  gitChangesCount: $('git-changes-count'),
  gitChangesList: $('git-changes-list'),
  gitGraphToggle: $('git-graph-toggle'),
  gitBranchSelect: $('git-branch-select'),
  gitGraphList: $('git-graph-list'),
  gitBranchLabel: $('git-branch-label'),
  tfList: $('tf-list'),
  tfCountAll: $('tf-count-all'),
  tfCountWrite: $('tf-count-write'),
  tfCountEdit: $('tf-count-edit'),
  tfCountRead: $('tf-count-read'),
};

function dirKey(rootPath, relPath = '') {
  return `${rootPath}\0${relPath}`;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatSize(bytes) {
  if (bytes == null || Number.isNaN(bytes)) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function formatTime(ms) {
  if (!ms) return '';
  try {
    const d = new Date(ms);
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  } catch {
    return '';
  }
}

let toastTimer = null;
function showToast(msg) {
  els.toast.textContent = msg;
  els.toast.hidden = false;
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    els.toast.hidden = true;
  }, 2100);
}

async function apiPost(path, payload = {}, { timeoutMs = 15000 } = {}) {
  const fetcher = window.sidecar?.fetch ? window.sidecar.fetch.bind(window.sidecar) : fetch;
  const headers = { 'Content-Type': 'application/json' };
  if (SIDECAR_TOKEN && !window.sidecar?.fetch) {
    headers['X-Sidecar-Token'] = SIDECAR_TOKEN;
  }
  const signal = typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(timeoutMs) : undefined;
  const res = await fetcher(path, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
    signal,
  });
  const text = await res.text();
  let json = {};
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = { error: text || `HTTP ${res.status}` };
  }
  if (!res.ok) {
    throw new Error(json.error || `请求失败 (${res.status})`);
  }
  return json;
}

/* ==================== Icons ==================== */
function folderSvg(open, dimmed) {
  const color = dimmed ? 'var(--ft-folder-dim)' : 'var(--ft-folder)';
  if (open) {
    return `<svg viewBox="0 0 20 20" width="20" height="20" fill="none">
      <path d="M2.2 5.2A1.7 1.7 0 0 1 3.9 3.5h3.7l1.5 1.7h6.9a1.6 1.6 0 0 1 1.6 1.6v1.2H4.2a1.3 1.3 0 0 0-1.26.98L2.2 12V5.2Z" fill="${color}" opacity="0.88"/>
      <path d="M3.4 8.5h13.7a1 1 0 0 1 .97 1.24l-1.35 5.4A1.5 1.5 0 0 1 15.26 16.3H3.6a1.4 1.4 0 0 1-1.36-1.74l1.16-6.06Z" fill="${color}"/>
    </svg>`;
  }
  return `<svg viewBox="0 0 20 20" width="20" height="20" fill="none">
    <path d="M2.3 5.2A1.7 1.7 0 0 1 4 3.5h3.8l1.6 1.8h6.6a1.7 1.7 0 0 1 1.7 1.7v7.6a1.7 1.7 0 0 1-1.7 1.7H4a1.7 1.7 0 0 1-1.7-1.7V5.2Z" fill="${color}"/>
    <path d="M2.3 7h15.4" stroke="rgba(255,255,255,0.28)" stroke-width="0.9"/>
  </svg>`;
}

function gitFileSvg() {
  return `<svg viewBox="0 0 20 20" width="20" height="20" fill="none">
    <rect x="4.1" y="4.1" width="11.8" height="11.8" rx="2.4" transform="rotate(45 10 10)" fill="var(--ft-git)"/>
    <circle cx="8.3" cy="7.5" r="1.2" fill="#fff"/>
    <circle cx="11.9" cy="10.2" r="1.2" fill="#fff"/>
    <circle cx="8.3" cy="12.7" r="1.2" fill="#fff"/>
    <path d="M8.3 8.6v3M9.2 8.2l1.8 1.4" stroke="#fff" stroke-width="1.2" stroke-linecap="round"/>
  </svg>`;
}

function fileSvg(name, ext) {
  const lower = String(name || '').toLowerCase();
  if (lower === '.gitignore' || lower === '.gitattributes' || lower === '.gitmodules') {
    return gitFileSvg();
  }
  const e = String(ext || '').toLowerCase();

  // Markdown: M↓ logo
  if (e === '.md' || e === '.markdown' || e === '.mdx') {
    return `<svg viewBox="0 0 20 20" width="20" height="20" fill="none">
      <rect x="1.8" y="3.5" width="16.4" height="13" rx="2.4" fill="#2563eb"/>
      <path d="M4.3 13V7l2.5 3.1L9.3 7v6" stroke="#fff" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M13.7 7v5.5m0 0-1.9-1.9m1.9 1.9 1.9-1.9" stroke="#fff" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`;
  }

  // JSON: { } curly braces
  if (e === '.json' || e === '.jsonc') {
    return `<svg viewBox="0 0 20 20" width="20" height="20" fill="none">
      <rect x="2" y="2" width="16" height="16" rx="3.2" fill="#f59e0b" opacity="0.16"/>
      <path d="M7.8 4.8C6.5 4.8 6 5.4 6 6.6v1.8c0 .8-.4 1.3-1.2 1.6.8.3 1.2.8 1.2 1.6v1.8c0 1.2.5 1.8 1.8 1.8" stroke="#d97706" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M12.2 4.8c1.3 0 1.8.6 1.8 1.8v1.8c0 .8.4 1.3 1.2 1.6-.8.3-1.2.8-1.2 1.6v1.8c0 1.2-.5 1.8-1.8 1.8" stroke="#d97706" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`;
  }

  // JavaScript / JSX
  if (['.js', '.mjs', '.cjs', '.jsx'].includes(e)) {
    return `<svg viewBox="0 0 20 20" width="20" height="20" fill="none">
      <rect x="2.2" y="2.2" width="15.6" height="15.6" rx="2.8" fill="#facc15"/>
      <path d="M9.4 9.5v4.3c0 1.2-.7 1.8-1.7 1.8-.7 0-1.2-.3-1.5-.8" stroke="#1f2937" stroke-width="1.55" stroke-linecap="round"/>
      <path d="M15.2 10.6c-.3-.7-.9-1-1.7-1-.9 0-1.6.5-1.6 1.3 0 .8.6 1.1 1.7 1.5 1.1.3 1.7.7 1.7 1.6 0 .9-.8 1.6-1.9 1.6-1 0-1.7-.4-2.1-1.2" stroke="#1f2937" stroke-width="1.45" stroke-linecap="round"/>
    </svg>`;
  }

  // TypeScript / TSX
  if (e === '.ts' || e === '.tsx') {
    return `<svg viewBox="0 0 20 20" width="20" height="20" fill="none">
      <rect x="2.2" y="2.2" width="15.6" height="15.6" rx="2.8" fill="#2563eb"/>
      <path d="M5.2 9.8h4.2M7.3 9.8v5.6" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>
      <path d="M14.9 10.6c-.3-.6-.9-.9-1.6-.9-.9 0-1.5.5-1.5 1.2 0 .8.6 1.1 1.6 1.4 1 .3 1.6.7 1.6 1.5 0 .9-.7 1.5-1.8 1.5-.9 0-1.6-.4-2-1.1" stroke="#fff" stroke-width="1.45" stroke-linecap="round"/>
    </svg>`;
  }

  // Python
  if (e === '.py' || e === '.pyw') {
    return `<svg viewBox="0 0 20 20" width="20" height="20" fill="none">
      <path d="M10 2.4c-2.6 0-2.5 1.2-2.5 1.2v1.8h5v.6H6.1S3.5 5.7 3.5 9.6c0 3.9 2.2 3.7 2.2 3.7h1.3v-1.9s-.1-2.2 2.2-2.2h3.7s2.1 0 2.1-2V4.4s.3-2-5-2Z" fill="#3b82f6"/>
      <path d="M10 17.6c2.6 0 2.5-1.2 2.5-1.2v-1.8h-5V14h6.4s2.6.3 2.6-3.6c0-3.9-2.2-3.7-2.2-3.7H13v1.9s.1 2.2-2.2 2.2H7.1s-2.1 0-2.1 2v2.8s-.3 2 5 2Z" fill="#eab308"/>
      <circle cx="8.1" cy="4.2" r="0.7" fill="#fff"/>
      <circle cx="11.9" cy="15.8" r="0.7" fill="#fff"/>
    </svg>`;
  }

  // HTML / XML / SVG code
  if (['.html', '.htm', '.xml'].includes(e)) {
    return `<svg viewBox="0 0 20 20" width="20" height="20" fill="none">
      <rect x="2" y="2.8" width="16" height="14.4" rx="2.6" fill="#ea580c" opacity="0.16"/>
      <path d="M7.3 6.7 3.9 10l3.4 3.3M12.7 6.7 16.1 10l-3.4 3.3M11 5.8 9 14.2" stroke="#ea580c" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`;
  }

  // CSS / SCSS / LESS
  if (['.css', '.scss', '.less'].includes(e)) {
    return `<svg viewBox="0 0 20 20" width="20" height="20" fill="none">
      <rect x="2" y="2.8" width="16" height="14.4" rx="2.6" fill="#0ea5e9" opacity="0.16"/>
      <path d="M6.5 7.5h7M5.5 10.2h7.5M7 12.9h6.5" stroke="#0284c7" stroke-width="1.6" stroke-linecap="round"/>
      <circle cx="14.5" cy="12.9" r="1.1" fill="#0284c7"/>
    </svg>`;
  }

  // Images
  if (['.png', '.jpg', '.jpeg', '.gif', '.svg', '.webp', '.ico', '.bmp', '.avif'].includes(e)) {
    return `<svg viewBox="0 0 20 20" width="20" height="20" fill="none">
      <rect x="2.2" y="3" width="15.6" height="14" rx="2.4" fill="#10b981" opacity="0.18" stroke="#10b981" stroke-width="1.4"/>
      <circle cx="7" cy="7.4" r="1.4" fill="#10b981"/>
      <path d="M3.6 15l3.7-4 2.8 2.6 2.7-3.2 3.6 4.6H3.6Z" fill="#10b981"/>
    </svg>`;
  }

  // PDF
  if (e === '.pdf') {
    return `<svg viewBox="0 0 20 20" width="20" height="20" fill="none">
      <path d="M4.2 2.4A1.4 1.4 0 0 1 5.6 1h5.8l4.4 4.4v12.2a1.4 1.4 0 0 1-1.4 1.4H5.6a1.4 1.4 0 0 1-1.4-1.4V2.4Z" fill="#ef4444"/>
      <path d="M11.4 1v3.6a.8.8 0 0 0 .8.8h3.6" fill="#fca5a5"/>
      <text x="10" y="14.2" text-anchor="middle" fill="#fff" font-size="5.6" font-weight="700" font-family="sans-serif">PDF</text>
    </svg>`;
  }

  // Word / Docx
  if (e === '.doc' || e === '.docx') {
    return `<svg viewBox="0 0 20 20" width="20" height="20" fill="none">
      <path d="M4.2 2.4A1.4 1.4 0 0 1 5.6 1h5.8l4.4 4.4v12.2a1.4 1.4 0 0 1-1.4 1.4H5.6a1.4 1.4 0 0 1-1.4-1.4V2.4Z" fill="#2563eb"/>
      <path d="M11.4 1v3.6a.8.8 0 0 0 .8.8h3.6" fill="#93c5fd"/>
      <path d="M6.4 9.5l1.3 5.2 1.4-4.1 1.4 4.1 1.3-5.2" stroke="#fff" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`;
  }

  // Shell / Terminal scripts
  if (['.sh', '.bash', '.zsh', '.ps1', '.bat', '.cmd'].includes(e)) {
    return `<svg viewBox="0 0 20 20" width="20" height="20" fill="none">
      <rect x="2" y="3" width="16" height="14" rx="2.5" fill="#334155"/>
      <path d="M5.4 7.4 8.4 10l-3 2.6M9.8 12.6h4.6" stroke="#38bdf8" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`;
  }

  // YAML / TOML / Config
  if (['.yml', '.yaml', '.toml', '.ini', '.env'].includes(e) || lower.startsWith('.env')) {
    return `<svg viewBox="0 0 20 20" width="20" height="20" fill="none">
      <rect x="2" y="2.8" width="16" height="14.4" rx="2.6" fill="#8b5cf6" opacity="0.16"/>
      <circle cx="6.4" cy="7.4" r="1.2" fill="#7c3aed"/>
      <circle cx="6.4" cy="12.6" r="1.2" fill="#7c3aed"/>
      <path d="M9.4 7.4h5.2M9.4 12.6h5.2" stroke="#7c3aed" stroke-width="1.6" stroke-linecap="round"/>
    </svg>`;
  }

  // Text files: lined page
  if (e === '.txt' || e === '.log') {
    return `<svg viewBox="0 0 20 20" width="20" height="20" fill="none">
      <path d="M4.5 2.4A1.4 1.4 0 0 1 5.9 1h5.7l4.2 4.2v12.4a1.4 1.4 0 0 1-1.4 1.4H5.9a1.4 1.4 0 0 1-1.4-1.4V2.4Z" fill="var(--ft-file)" opacity="0.88"/>
      <path d="M11.6 1v3.4a.8.8 0 0 0 .8.8h3.4" fill="#fff" opacity="0.45"/>
      <path d="M6.8 8.6h6.4M6.8 11.4h6.4M6.8 14.2h4.2" stroke="#fff" stroke-width="1.3" stroke-linecap="round" opacity="0.9"/>
    </svg>`;
  }

  // Generic fallback file
  return `<svg viewBox="0 0 20 20" width="20" height="20" fill="none">
    <path d="M4.5 2.7A1.5 1.5 0 0 1 6 1.2h5.6L15.8 5.4v11.9a1.5 1.5 0 0 1-1.5 1.5H6a1.5 1.5 0 0 1-1.5-1.5V2.7Z" fill="var(--ft-file)" opacity="0.85"/>
    <path d="M11.6 1.2v3.3a.9.9 0 0 0 .9.9h3.3L11.6 1.2Z" fill="#ffffff" opacity="0.42"/>
  </svg>`;
}

function chevronSvg() {
  return `<svg viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
    <path d="M4.2 2.5 7.8 6 4.2 9.5"/>
  </svg>`;
}

/* ==================== Antigravity Native Open ==================== */
function openInAntigravity(uri, name) {
  if (!uri) {
    showToast('缺少文件 URI');
    return;
  }
  if (window.sidecar?.ui?.toggleAuxPane) {
    window.sidecar.ui.toggleAuxPane({ tabType: 'fileView', uri });
    showToast(`已在侧栏打开 ${name || '文件'}`);
  } else {
    showToast('当前环境不支持侧栏文件标签跳转');
  }
}

async function openExternal(rootPath, relPath, name) {
  try {
    await apiPost('/api/open-external', { rootPath, relPath });
    showToast(`已在外部打开 ${name || ''}`);
  } catch (err) {
    showToast(`打开失败: ${err.message}`);
  }
}

async function revealExternal(rootPath, relPath) {
  try {
    await apiPost('/api/reveal', { rootPath, relPath });
  } catch (err) {
    showToast(`定位失败: ${err.message}`);
  }
}

async function copyText(text, label) {
  try {
    await navigator.clipboard.writeText(text);
    showToast(`已复制${label}`);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      showToast(`已复制${label}`);
    } catch {
      showToast('复制失败');
    } finally {
      ta.remove();
    }
  }
}

/* ==================== Workspace Loading & Refresh ==================== */
function getParentDirPath(fsPath) {
  const raw = String(fsPath || '').trim();
  if (!raw) return '';
  // Windows drive root: C:\ or C:/
  if (/^[A-Za-z]:[\\/]*$/.test(raw)) return '';
  // POSIX root: /
  if (/^\/+$/.test(raw)) return '';
  const stripped = raw.replace(/[\\/]+$/, '');
  const idx = Math.max(stripped.lastIndexOf('\\'), stripped.lastIndexOf('/'));
  if (idx < 0) return '';
  // Windows child of drive root: C:\foo -> C:\
  if (/^[A-Za-z]:$/.test(stripped.slice(0, idx))) {
    return `${stripped.slice(0, idx)}\\`;
  }
  // POSIX child of root: /foo -> /
  if (idx === 0) return '/';
  return stripped.slice(0, idx);
}

function updateNavButtons() {
  const root = state.roots[0];
  if (els.btnGoParent) {
    const parent = root ? getParentDirPath(root.path) : '';
    els.btnGoParent.disabled = !parent;
    els.btnGoParent.title = parent ? `前往上级目录 (${parent})` : '前往上级目录（不可用）';
  }
  if (els.btnGoBack) {
    const canBack = state.rootHistoryIndex > 0;
    els.btnGoBack.disabled = !canBack;
    els.btnGoBack.title = canBack
      ? `后退 (${state.rootHistory[state.rootHistoryIndex - 1]})`
      : '后退（无历史目录）';
  }
  if (els.btnGoForward) {
    const canFwd = state.rootHistoryIndex >= 0 && state.rootHistoryIndex < state.rootHistory.length - 1;
    els.btnGoForward.disabled = !canFwd;
    els.btnGoForward.title = canFwd
      ? `前进 (${state.rootHistory[state.rootHistoryIndex + 1]})`
      : '前进（无后续目录）';
  }
}

function recordRootHistory(fsPath) {
  const clean = String(fsPath || '').trim();
  if (!clean) return;
  const cur = state.rootHistoryIndex >= 0 ? state.rootHistory[state.rootHistoryIndex] : '';
  if (cur && cur.toLowerCase() === clean.toLowerCase()) return;
  state.rootHistory = state.rootHistory.slice(0, state.rootHistoryIndex + 1);
  state.rootHistory.push(clean);
  if (state.rootHistory.length > 50) {
    state.rootHistory.shift();
  }
  state.rootHistoryIndex = state.rootHistory.length - 1;
}

async function navigateRootHistory(delta) {
  const nextIdx = state.rootHistoryIndex + delta;
  if (nextIdx < 0 || nextIdx >= state.rootHistory.length) return;
  const prevIdx = state.rootHistoryIndex;
  const targetPath = state.rootHistory[nextIdx];
  state.rootHistoryIndex = nextIdx;
  state._navigatingHistory = true;
  try {
    const ok = await openManualRoot(targetPath);
    if (!ok) {
      state.rootHistoryIndex = prevIdx;
    }
  } finally {
    state._navigatingHistory = false;
    updateNavButtons();
  }
}

async function openParentDirectory(rootPath) {
  const target = rootPath || state.roots[0]?.path || '';
  const parent = getParentDirPath(target);
  if (!parent) {
    showToast('已到达磁盘根目录');
    return;
  }
  await openManualRoot(parent);
}

function getActiveConversationId() {
  return String(window.sidecar?.conversationId || urlParams.get('conversationId') || '').trim();
}

function normalizePathForCompare(input) {
  let s = String(input || '').trim();
  if (!s) return '';
  if (/^file:\/\//i.test(s)) {
    try {
      s = decodeURIComponent(s.replace(/^file:\/\//i, ''));
      if (/^\/[A-Za-z]:/.test(s)) s = s.slice(1);
    } catch {}
  }
  s = s.replace(/\\/g, '/').replace(/\/+$/, '');
  if (/^[A-Za-z]:$/.test(s)) s += '/';
  return s.toLowerCase();
}

function isSameAsHostDefault() {
  if (state.hostRootPaths.length === 0) return false;
  if (state.roots.length !== state.hostRootPaths.length) return false;
  const cur = state.roots.map((r) => normalizePathForCompare(r.path)).sort();
  const host = state.hostRootPaths.map((p) => normalizePathForCompare(p)).sort();
  return cur.every((p, idx) => p && p === host[idx]);
}

function isCurrentDirPinned() {
  if (!state.pinnedPath || state.roots.length !== 1) return false;
  return normalizePathForCompare(state.roots[0].path) === normalizePathForCompare(state.pinnedPath);
}

function updatePinButton() {
  if (!els.btnPinWorkspace) return;
  const convId = state.conversationId || getActiveConversationId();
  if (!convId || state.roots.length === 0) {
    els.btnPinWorkspace.hidden = true;
    return;
  }
  const pinnedHere = isCurrentDirPinned();
  const differsFromHost = state.hostRootPaths.length > 0
    ? !isSameAsHostDefault()
    : Boolean(state.manualOverride);
  const shouldShow = pinnedHere || differsFromHost;
  els.btnPinWorkspace.hidden = !shouldShow;
  els.btnPinWorkspace.classList.toggle('active', pinnedHere);
  els.btnPinWorkspace.title = pinnedHere
    ? '已锁定到当前对话（点击取消锁定，仍停留在当前目录）'
    : '将当前目录锁定到当前对话';
}

async function toggleConversationPin() {
  const convId = state.conversationId || getActiveConversationId();
  if (!convId) {
    showToast('当前未关联对话，无法锁定');
    return;
  }
  if (state.roots.length === 0) return;

  if (isCurrentDirPinned()) {
    try {
      await apiPost('/api/conversation-pin/clear', { conversationId: convId });
      state.pinnedPath = '';
      updatePinButton();
      updateStatus();
      showToast('已取消对话工作区锁定');
    } catch (err) {
      showToast(`取消锁定失败: ${err.message}`);
    }
    return;
  }

  try {
    const res = await apiPost('/api/conversation-pin/set', {
      conversationId: convId,
      path: state.roots[0].path,
    });
    state.pinnedPath = res.pin?.path || state.roots[0].path;
    state.manualOverride = true;
    els.manualPathReset.hidden = false;
    updatePinButton();
    updateStatus();
    showToast(`已将 ${res.pin?.name || state.roots[0].name} 锁定到当前对话`);
  } catch (err) {
    showToast(`锁定失败: ${err.message}`);
  }
}

function basenameFromUri(uri) {
  try {
    let decoded = decodeURIComponent(uri.replace(/^file:\/\//i, ''));
    decoded = decoded.replace(/[\\/]+$/, '');
    const parts = decoded.split(/[\\/]/).filter(Boolean);
    return parts[parts.length - 1] || decoded;
  } catch {
    return uri;
  }
}

async function setWorkspacesFromUris(uris, { fromManual = false } = {}) {
  if (!fromManual && state.manualOverride) return;
  const cleanUris = Array.isArray(uris) ? uris.filter((u) => typeof u === 'string' && u.trim()) : [];
  const nextRoots = cleanUris.map((uri) => ({
    uri,
    path: uri,
    name: basenameFromUri(uri),
  }));

  const prevSig = state.roots.map((r) => r.uri).join('|');
  const nextSig = nextRoots.map((r) => r.uri).join('|');

  if (prevSig !== nextSig) {
    state.roots = nextRoots;
    state.dirCache.clear();
    state.expanded.clear();
    state.watchRevs.clear();
    state.selectedKey = '';
    state.selectedRow = null;
    state.expandedChangePath = '';
    state.expandedCommitHash = '';
    state.expandedCommitFileKey = '';
    state.changeDiffCache.clear();
    state.commitFilesCache.clear();
    state.commitDiffCache.clear();
    state._lastGitDataJson = '';
    closePreview();
    if (nextRoots.length > 0) {
      await loadInitialRoots();
    } else {
      updateNavButtons();
      updatePinButton();
      renderTree();
      updateStatus();
    }
  } else if (nextRoots.length === 0) {
    renderTree();
    updateStatus();
  }
}

async function loadInitialRoots() {
  const resolved = [];
  for (const r of state.roots) {
    try {
      const data = await apiPost('/api/list', {
        rootPath: r.path,
        relPath: '',
        showHidden: state.showHidden,
        compactFolders: state.compactFolders,
      });
      const rootObj = { uri: data.rootUri, path: data.rootPath, name: data.rootName };
      resolved.push(rootObj);
      const key = dirKey(data.rootPath, '');
      state.dirCache.set(key, data.entries);
      state.expanded.add(key);
      state.watchRevs.set(data.rootPath, data.rev);
      els.watchDot.classList.toggle('live', Boolean(data.watching));
    } catch (err) {
      console.warn('Failed to load root:', r.path, err);
    }
  }
  state.roots = resolved;
  if (resolved[0]?.path && !state._navigatingHistory) {
    recordRootHistory(resolved[0].path);
  }
  updateNavButtons();
  updatePinButton();
  renderTree();
  updateStatus();
  refreshDrawerData();
}

async function loadDir(rootPath, relPath) {
  const data = await apiPost('/api/list', {
    rootPath,
    relPath,
    showHidden: state.showHidden,
    compactFolders: state.compactFolders,
  });
  state.dirCache.set(dirKey(data.rootPath, data.relPath), data.entries);
  state.watchRevs.set(data.rootPath, data.rev);
  els.watchDot.classList.toggle('live', Boolean(data.watching));
  return data;
}

async function refreshExpandedDirs({ spin = false } = {}) {
  if (spin) els.btnRefresh.classList.add('spinning');
  try {
    const keysToRefresh = [...state.expanded];
    for (const r of state.roots) {
      const rk = dirKey(r.path, '');
      if (!keysToRefresh.includes(rk)) keysToRefresh.unshift(rk);
    }
    await Promise.all(
      keysToRefresh.map(async (k) => {
        const idx = k.indexOf('\0');
        const rootPath = k.slice(0, idx);
        const relPath = k.slice(idx + 1);
        try {
          await loadDir(rootPath, relPath);
        } catch {
          // Directory may have been deleted; collapse it cleanly.
          state.dirCache.delete(k);
          state.expanded.delete(k);
        }
      })
    );

    if (state.searchQuery) {
      await runSearch(state.searchQuery);
    } else {
      renderTree();
    }

    // Refresh open preview if its mtime changed
    if (state.preview) {
      await refreshActivePreview(true);
    }
    refreshDrawerData();
    updateStatus();
  } finally {
    if (spin) setTimeout(() => els.btnRefresh.classList.remove('spinning'), 280);
  }
}

const THEME_CACHE_KEY = 'agy_bs_theme_vars_v1';
const THEME_VAR_NAMES = ['--background', '--foreground', '--muted-foreground', '--border', '--primary', '--card'];

function snapshotThemeVars() {
  try {
    const cs = getComputedStyle(document.documentElement);
    const saved = {};
    for (const k of THEME_VAR_NAMES) {
      const v = cs.getPropertyValue(k).trim();
      if (v) saved[k] = v;
    }
    if (saved['--background']) {
      sessionStorage.setItem(THEME_CACHE_KEY, JSON.stringify(saved));
    }
  } catch {}
}

async function pollWatchVersions() {
  if (document.visibilityState !== 'visible') return;
  const latestConvId = getActiveConversationId();
  if (latestConvId && state.conversationId && latestConvId !== state.conversationId) {
    state.conversationId = latestConvId;
    state.manualOverride = false;
    state.pinnedPath = '';
    els.manualPathReset.hidden = true;
    await bootstrapWorkspaces();
    return;
  }
  if (state.roots.length === 0) return;
  try {
    const { states, uiVersion, backendChanged, backendFiles } = await apiPost('/api/watch-version', {
      roots: state.roots.map((r) => r.path),
    });
    if (els.backendUpdateBanner) {
      if (backendChanged) {
        const list = Array.isArray(backendFiles) && backendFiles.length ? `（${backendFiles.join(', ')}）` : '';
        const msg = `后端已更新${list}，请停用再启用插件以生效`;
        if (els.backendUpdateText) {
          els.backendUpdateText.textContent = msg;
          els.backendUpdateText.title = msg;
        }
        if (!state._backendBannerDismissed) {
          els.backendUpdateBanner.hidden = false;
        }
      } else {
        els.backendUpdateBanner.hidden = true;
        state._backendBannerDismissed = false;
      }
    }
    if (uiVersion) {
      if (!state.uiVersion) {
        state.uiVersion = uiVersion;
        snapshotThemeVars();
      } else if (uiVersion !== state.uiVersion) {
        if (state.isEditing && state.editorDirty) {
          if (!state._reloadHintShown) {
            state._reloadHintShown = true;
            showToast('检测到插件已更新，保存后刷新页面即可生效');
          }
        } else {
          snapshotThemeVars();
          window.location.reload();
          return;
        }
      }
    }
    let changed = false;
    let anyLive = false;
    for (const r of state.roots) {
      const st = states?.[r.path];
      if (!st) continue;
      if (st.watching) anyLive = true;
      const prev = state.watchRevs.get(r.path) ?? 0;
      if (st.rev && st.rev !== prev) {
        state.watchRevs.set(r.path, st.rev);
        changed = true;
      }
    }
    els.watchDot.classList.toggle('live', anyLive);
    if (changed) {
      await refreshExpandedDirs({ spin: false });
    }
  } catch {
    // Silent retry on next tick
  }
}

/* ==================== Search ==================== */
async function runSearch(query) {
  const q = query.trim();
  state.searchQuery = q;
  els.searchClear.hidden = !q;
  if (!q) {
    state.searchResults = null;
    renderTree();
    updateStatus();
    return;
  }
  const results = [];
  for (const r of state.roots) {
    try {
      const data = await apiPost('/api/search', {
        rootPath: r.path,
        query: q,
        showHidden: state.showHidden,
      });
      results.push({ rootPath: r.path, rootName: r.name, ...data });
    } catch {}
  }
  // Guard against stale response
  if (state.searchQuery !== q) return;
  state.searchResults = results;
  renderTree();
  updateStatus();
}

/* ==================== Tree Rendering ==================== */
function buildFlatRows() {
  const rows = [];
  if (state.searchQuery && state.searchResults) {
    for (const group of state.searchResults) {
      for (const item of group.matches) {
        const parentDir = item.relPath.includes('/') ? item.relPath.slice(0, item.relPath.lastIndexOf('/')) : '';
        rows.push({
          key: `search:${group.rootPath}\0${item.relPath}`,
          rootPath: group.rootPath,
          rootName: group.rootName,
          relPath: item.relPath,
          absPath: item.absPath,
          uri: item.uri,
          name: item.name,
          displayName: item.name,
          subPath: state.roots.length > 1 ? `${group.rootName}/${parentDir}` : parentDir,
          isDir: item.isDir,
          isRoot: false,
          isHidden: item.isHidden,
          isIgnored: item.isIgnored,
          ext: item.ext,
          size: item.size,
          depth: 0,
          isSearchResult: true,
        });
      }
    }
    return rows;
  }

  for (const root of state.roots) {
    const rootK = dirKey(root.path, '');
    const isExpanded = state.expanded.has(rootK);
    rows.push({
      key: rootK,
      rootPath: root.path,
      rootName: root.name,
      relPath: '',
      absPath: root.path,
      uri: root.uri,
      name: root.name,
      displayName: root.name,
      isDir: true,
      isRoot: true,
      isHidden: false,
      isIgnored: false,
      hasChildren: true,
      expanded: isExpanded,
      depth: 0,
    });
    if (isExpanded) {
      appendChildren(rows, root, '', 1);
    }
  }
  return rows;
}

function appendChildren(rows, root, parentRel, depth) {
  const entries = state.dirCache.get(dirKey(root.path, parentRel)) || [];
  for (const item of entries) {
    const k = dirKey(root.path, item.relPath);
    const expanded = item.isDir && state.expanded.has(k);
    rows.push({
      key: k,
      rootPath: root.path,
      rootName: root.name,
      relPath: item.relPath,
      absPath: item.absPath,
      uri: item.uri,
      name: item.name,
      displayName: item.displayName,
      isDir: item.isDir,
      isRoot: false,
      isHidden: item.isHidden,
      isIgnored: item.isIgnored,
      hasChildren: item.hasChildren,
      expanded,
      ext: item.ext,
      size: item.size,
      mtimeMs: item.mtimeMs,
      depth,
    });
    if (expanded) {
      appendChildren(rows, root, item.relPath, depth + 1);
    }
  }
}

function renderTree() {
  if (state.roots.length === 0) {
    state.visibleRows = [];
    renderEmptyWorkspaceState();
    return;
  }

  const rows = buildFlatRows();
  state.visibleRows = rows;

  const frag = document.createDocumentFragment();

  if (state.searchQuery && state.searchResults) {
    const total = rows.length;
    const anyTruncated = state.searchResults.some((g) => g.truncated);
    const hint = document.createElement('div');
    hint.className = 'section-hint';
    hint.textContent = total
      ? `找到 ${total}${anyTruncated ? '+' : ''} 个匹配项`
      : `未找到与 “${state.searchQuery}” 匹配的文件`;
    frag.appendChild(hint);
  }

  for (const row of rows) {
    const el = document.createElement('div');
    const dimmed = row.isHidden || row.isIgnored;
    el.className = [
      'tree-row',
      row.isRoot ? 'is-root' : '',
      dimmed ? 'is-dimmed' : '',
      state.selectedKey === row.key ? 'selected' : '',
    ].filter(Boolean).join(' ');
    el.dataset.key = row.key;
    el.setAttribute('role', 'treeitem');
    if (row.isDir) el.setAttribute('aria-expanded', String(Boolean(row.expanded)));
    el.title = row.relPath ? `${row.relPath}` : row.absPath;

    const baseIndent = row.isSearchResult ? 6 : 4 + row.depth * 14;
    el.style.paddingLeft = `${baseIndent}px`;

    if (!row.isSearchResult && row.depth > 0) {
      const guides = document.createElement('div');
      guides.className = 'indent-guides';
      guides.style.left = '4px';
      for (let i = 0; i < row.depth; i++) {
        const g = document.createElement('span');
        g.className = 'indent-guide';
        guides.appendChild(g);
      }
      el.appendChild(guides);
    }

    // Chevron (hidden for files & search results to keep rows ultra clean)
    if (!row.isSearchResult) {
      const chev = document.createElement('span');
      const showChevron = row.isDir && row.hasChildren !== false;
      chev.className = `chevron${row.expanded ? ' expanded' : ''}${showChevron ? '' : ' empty'}`;
      if (showChevron) chev.innerHTML = chevronSvg();
      el.appendChild(chev);
    }

    // Icon
    const icon = document.createElement('span');
    icon.className = 'node-icon';
    icon.innerHTML = row.isDir ? folderSvg(row.expanded, dimmed) : fileSvg(row.name, row.ext);
    el.appendChild(icon);

    // Label
    const label = document.createElement('span');
    label.className = 'tree-label';
    label.textContent = row.displayName;
    if (row.subPath) {
      const sub = document.createElement('span');
      sub.className = 'tree-subpath';
      sub.textContent = row.subPath;
      label.appendChild(sub);
    }
    el.appendChild(label);

    // Hover quick actions
    const actions = document.createElement('span');
    actions.className = 'row-actions';
    if (!row.isDir) {
      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'row-action-btn';
      openBtn.title = '在侧栏文件标签中打开';
      openBtn.innerHTML = `<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 3.5H3.5A1.5 1.5 0 0 0 2 5v7.5A1.5 1.5 0 0 0 3.5 14H11a1.5 1.5 0 0 0 1.5-1.5v-3"/><path d="M9.5 2H14v4.5"/><path d="M8 8l6-6"/></svg>`;
      openBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        openInAntigravity(row.uri, row.name);
      });
      actions.appendChild(openBtn);
    } else {
      const addBtn = document.createElement('button');
      addBtn.type = 'button';
      addBtn.className = 'row-action-btn';
      addBtn.title = '在此文件夹新建文件';
      addBtn.innerHTML = `<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M8 3.5v9M3.5 8h9"/></svg>`;
      addBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        openCreateModal(row.rootPath, row.relPath, 'file');
      });
      actions.appendChild(addBtn);
    }
    el.appendChild(actions);

    el.addEventListener('click', () => handleRowClick(row));
    el.addEventListener('dblclick', (e) => {
      e.preventDefault();
      handleRowDoubleClick(row);
    });
    el.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      selectRow(row);
      showContextMenu(e.clientX, e.clientY, row);
    });

    frag.appendChild(el);
  }

  els.treeContent.replaceChildren(frag);
}

function renderEmptyWorkspaceState() {
  const wrap = document.createElement('div');
  wrap.className = 'empty-state';
  wrap.innerHTML = `
    <div style="opacity:0.9">${folderSvg(false, false).replace('width="20" height="20"', 'width="42" height="42"')}</div>
    <div class="empty-state-title">当前对话未绑定工作区</div>
    <div class="empty-state-desc">打开项目内的对话会自动显示工作区文件树，也可以手动输入本地目录路径浏览。</div>
  `;
  const openBtn = document.createElement('button');
  openBtn.type = 'button';
  openBtn.className = 'mini-btn primary';
  openBtn.textContent = '手动指定目录';
  openBtn.addEventListener('click', () => {
    els.manualBar.hidden = false;
    els.manualPathInput.focus();
  });
  wrap.appendChild(openBtn);

  if (state.recent.length > 0) {
    const recWrap = document.createElement('div');
    recWrap.className = 'recent-list';
    const label = document.createElement('div');
    label.className = 'recent-label';
    label.textContent = '最近浏览的工作区';
    recWrap.appendChild(label);
    for (const item of state.recent) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'recent-item';
      btn.innerHTML = `<span class="recent-item-name">${escapeHtml(item.name)}</span><span class="recent-item-path">${escapeHtml(item.path)}</span>`;
      btn.addEventListener('click', () => openManualRoot(item.path));
      recWrap.appendChild(btn);
    }
    wrap.appendChild(recWrap);
  }

  els.treeContent.replaceChildren(wrap);
}

function selectRow(row) {
  state.selectedKey = row.key;
  state.selectedRow = row;
  for (const el of els.treeContent.querySelectorAll('.tree-row.selected')) {
    el.classList.remove('selected');
  }
  const activeEl = els.treeContent.querySelector(`.tree-row[data-key="${CSS.escape(row.key)}"]`);
  if (activeEl) activeEl.classList.add('selected');
}

async function toggleDirectory(row) {
  const k = dirKey(row.rootPath, row.relPath);
  if (state.expanded.has(k)) {
    state.expanded.delete(k);
    renderTree();
  } else {
    state.expanded.add(k);
    if (!state.dirCache.has(k)) {
      try {
        await loadDir(row.rootPath, row.relPath);
      } catch (err) {
        state.expanded.delete(k);
        showToast(`无法读取目录: ${err.message}`);
      }
    }
    renderTree();
  }
}

async function handleRowClick(row) {
  selectRow(row);
  if (row.isDir) {
    if (row.isSearchResult) {
      // Jump out of search and expand parent chain to this directory
      state.searchQuery = '';
      state.searchResults = null;
      els.searchInput.value = '';
      els.searchClear.hidden = true;
      await expandPathChain(row.rootPath, row.relPath, true);
      return;
    }
    await toggleDirectory(row);
  } else {
    await openPreview(row.rootPath, row.relPath);
  }
}

function handleRowDoubleClick(row) {
  if (!row.isDir) {
    openInAntigravity(row.uri, row.name);
  }
}

async function expandPathChain(rootPath, targetRelPath, expandTarget = false) {
  const rootKey = dirKey(rootPath, '');
  state.expanded.add(rootKey);
  if (!state.dirCache.has(rootKey)) await loadDir(rootPath, '');

  const parts = targetRelPath.split('/').filter(Boolean);
  let acc = '';
  const limit = expandTarget ? parts.length : Math.max(0, parts.length - 1);
  for (let i = 0; i < limit; i++) {
    acc = acc ? `${acc}/${parts[i]}` : parts[i];
    const k = dirKey(rootPath, acc);
    state.expanded.add(k);
    try {
      await loadDir(rootPath, acc);
    } catch {}
  }
  state.selectedKey = dirKey(rootPath, targetRelPath);
  renderTree();
}

/* ==================== Quick Preview & Editor ==================== */
function confirmDiscardUnsaved() {
  if (!state.isEditing || !state.editorDirty) return true;
  return window.confirm('当前文件有未保存的修改，确定放弃修改吗？');
}

async function openPreview(rootPath, relPath) {
  if (
    state.preview &&
    (state.preview.rootPath !== rootPath || state.preview.relPath !== relPath) &&
    !confirmDiscardUnsaved()
  ) {
    return;
  }
  state.isEditing = false;
  state.editorDirty = false;
  state.editorDraft = '';
  els.previewPane.hidden = false;
  els.splitter.hidden = false;
  if (!state.horizontalSplit && !state.drawerCollapsed) {
    // Free up vertical space when preview opens in stacked layout
    setDrawerCollapsed(true);
  }
  applyLayout();
  els.previewName.textContent = relPath.split('/').pop() || relPath;
  els.previewMeta.textContent = '正在加载预览…';
  els.previewBody.innerHTML = '';

  try {
    const data = await apiPost('/api/preview', { rootPath, relPath });
    state.preview = { rootPath, relPath, data };
    renderPreview();
    applyLayout();
  } catch (err) {
    els.previewMeta.textContent = '加载失败';
    els.previewBody.innerHTML = `<div class="binary-card"><div class="binary-info">${escapeHtml(err.message)}</div></div>`;
  }
}

async function refreshActivePreview(silent = false) {
  if (!state.preview) return;
  if (state.isEditing && state.editorDirty) return;
  const { rootPath, relPath, data: prev } = state.preview;
  try {
    const next = await apiPost('/api/preview', { rootPath, relPath });
    if (next.mtimeMs !== prev.mtimeMs || next.size !== prev.size || next.content !== prev.content) {
      const scrollTop = els.previewBody.scrollTop;
      state.preview = { rootPath, relPath, data: next };
      if (state.isEditing) state.editorDraft = next.content || '';
      renderPreview();
      els.previewBody.scrollTop = scrollTop;
    }
  } catch {
    if (!silent) closePreview(true);
  }
}

function closePreview(force = false) {
  if (!force && !confirmDiscardUnsaved()) return;
  state.preview = null;
  state.isEditing = false;
  state.editorDirty = false;
  state.editorDraft = '';
  state.previewMaximized = false;
  els.previewPane.hidden = true;
  els.splitter.hidden = true;
  applyLayout();
}

async function saveCurrentFile({ force = false } = {}) {
  if (!state.preview || !state.isEditing) return;
  const { rootPath, relPath, data } = state.preview;
  const content = state.editorDraft;
  try {
    const res = await apiPost('/api/save', {
      rootPath,
      relPath,
      content,
      expectedMtimeMs: data.mtimeMs,
      force,
    });
    state.preview.data = {
      ...data,
      content,
      size: res.size,
      mtimeMs: res.mtimeMs,
      lineCount: res.lineCount,
      truncated: false,
    };
    state.editorDirty = false;
    renderPreviewHeaderOnly();
    showToast(`已保存 ${data.name}`);
    await refreshExpandedDirs({ spin: false });
  } catch (err) {
    if (String(err.message || '').includes('外部修改') && window.confirm(`${err.message}\n\n是否强制覆盖磁盘文件？`)) {
      return saveCurrentFile({ force: true });
    }
    showToast(`保存失败: ${err.message}`);
  }
}

function toggleEditMode() {
  if (!state.preview?.data) return;
  const data = state.preview.data;
  if (data.kind !== 'text' && data.kind !== 'markdown') return;
  if (data.truncated) {
    showToast('文件过大已截断，请点击「打开文件」在主编辑器中编辑');
    return;
  }
  if (state.isEditing) {
    if (state.editorDirty && !window.confirm('当前有未保存的修改，确定退出编辑并放弃修改吗？')) {
      return;
    }
    state.isEditing = false;
    state.editorDirty = false;
    state.editorDraft = '';
  } else {
    state.isEditing = true;
    state.editorDirty = false;
    state.editorDraft = data.content || '';
  }
  renderPreview();
}

function renderPreviewHeaderOnly() {
  if (!state.preview) return;
  const { data } = state.preview;
  const editable = (data.kind === 'text' || data.kind === 'markdown') && !data.truncated;
  els.previewIcon.innerHTML = fileSvg(data.name, data.ext);
  els.previewName.innerHTML = `${escapeHtml(data.name)}${state.isEditing && state.editorDirty ? '<span class="dirty-dot" title="未保存">●</span>' : ''}`;
  els.previewName.title = data.absPath;

  const metaParts = [formatSize(data.size)];
  if (data.lineCount != null) metaParts.push(`${data.lineCount} 行`);
  if (state.isEditing) metaParts.push(state.editorDirty ? '编辑中 · 未保存' : '编辑中');
  else if (data.mtimeMs) metaParts.push(formatTime(data.mtimeMs));
  els.previewMeta.textContent = metaParts.filter(Boolean).join(' · ');

  els.btnEditFile.hidden = !editable;
  els.btnEditFile.textContent = state.isEditing ? '退出编辑' : '编辑';
  els.btnEditFile.classList.toggle('active', state.isEditing);
  els.btnSaveFile.hidden = !state.isEditing;
  els.btnSaveFile.disabled = !state.editorDirty;

  els.btnMdEditMode.hidden = !(state.isEditing && data.kind === 'markdown');
  els.btnMdEditMode.textContent = state.mdWysiwyg ? '纯文本' : '所见即所得';
  els.btnMdMode.hidden = state.isEditing || data.kind !== 'markdown';
  els.btnMdMode.textContent = state.mdRendered ? '源码' : '渲染';
  els.btnWrapMode.hidden = !(
    (state.isEditing && !(data.kind === 'markdown' && state.mdWysiwyg)) ||
    data.kind === 'text' ||
    (data.kind === 'markdown' && !state.mdRendered)
  );
  els.btnWrapMode.classList.toggle('active', state.wrapLines);
  els.btnCopyPreview.hidden = !(data.kind === 'text' || data.kind === 'markdown');
}

const MAX_HIGHLIGHT_EDIT_BYTES = 150 * 1024;
const MAX_HIGHLIGHT_EDIT_LINES = 2500;

function renderHighlightedCodeHtml(text, ext) {
  const normalized = String(text ?? '').replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  const highlighted = window.ftHighlighter?.highlightLines
    ? window.ftHighlighter.highlightLines(lines, ext || '')
    : lines.map((l) => escapeHtml(l));
  // Preserve exact line height for empty lines without injecting extra horizontal spaces on middle lines;
  // only pad a trailing empty line so <pre> never collapses the final newline height.
  for (let i = 0; i < lines.length; i++) {
    if (lines[i] === '') {
      highlighted[i] = i === lines.length - 1 ? ' ' : '';
    }
  }
  return highlighted.join('\n');
}

function insertTextPreservingUndo(ta, text) {
  ta.focus();
  try {
    if (document.execCommand && document.execCommand('insertText', false, text)) {
      return;
    }
  } catch {}
  const start = ta.selectionStart;
  const end = ta.selectionEnd;
  if (typeof ta.setRangeText === 'function') {
    ta.setRangeText(text, start, end, 'end');
  } else {
    ta.value = ta.value.slice(0, start) + text + ta.value.slice(end);
    ta.selectionStart = ta.selectionEnd = start + text.length;
  }
  ta.dispatchEvent(new Event('input', { bubbles: true }));
}

function createCodeEditorElement({ value, ext, wrapLines, onChange, onSave }) {
  const wrap = document.createElement('div');
  wrap.className = 'editor-wrap';

  const textStr = String(value ?? '');
  const lineCount = textStr ? textStr.split(/\r?\n/).length : 1;
  const byteSize = textStr.length * 2;
  const lang = window.ftHighlighter?.detectLang ? window.ftHighlighter.detectLang(ext || '') : 'plain';
  const overLimit = byteSize > MAX_HIGHLIGHT_EDIT_BYTES || lineCount > MAX_HIGHLIGHT_EDIT_LINES;
  const useHighlight = Boolean(window.ftHighlighter?.highlightLines && lang !== 'plain' && !overLimit);

  if (overLimit && lang !== 'plain') {
    showToast('文件较大，编辑模式已自动切换为纯文本以保证流畅');
  }

  const ta = document.createElement('textarea');
  ta.spellcheck = false;
  ta.setAttribute('autocomplete', 'off');
  ta.setAttribute('autocorrect', 'off');
  ta.setAttribute('autocapitalize', 'off');
  ta.value = textStr;

  const wireCommonKeys = (afterEdit) => {
    ta.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        onSave();
        return;
      }
      if (e.key === 'Tab') {
        e.preventDefault();
        insertTextPreservingUndo(ta, '  ');
        afterEdit?.();
      }
    });
  };

  if (!useHighlight) {
    ta.className = `editor-textarea${wrapLines ? ' wrap' : ''}`;
    ta.addEventListener('input', () => onChange(ta.value));
    wireCommonKeys();
    wrap.appendChild(ta);
    return { element: wrap, textarea: ta, highlighted: false };
  }

  const scroll = document.createElement('div');
  scroll.className = 'editor-scroll';

  const stage = document.createElement('div');
  stage.className = `editor-stage${wrapLines ? ' wrap' : ''}`;

  const pre = document.createElement('pre');
  pre.className = 'editor-highlight';
  pre.setAttribute('aria-hidden', 'true');
  const codeEl = document.createElement('code');
  codeEl.innerHTML = renderHighlightedCodeHtml(textStr, ext);
  pre.appendChild(codeEl);

  ta.className = 'editor-textarea editor-overlay';

  let rafId = 0;
  let lastRendered = textStr;
  const syncHighlightNow = () => {
    rafId = 0;
    const cur = ta.value;
    if (cur === lastRendered) return;
    lastRendered = cur;
    codeEl.innerHTML = renderHighlightedCodeHtml(cur, ext);
  };

  const scheduleHighlight = () => {
    if (rafId) return;
    rafId = requestAnimationFrame(syncHighlightNow);
  };

  // Guard against any browser attempt to scroll the inner overlay textarea directly
  ta.addEventListener('scroll', () => {
    if (ta.scrollTop !== 0) {
      scroll.scrollTop += ta.scrollTop;
      ta.scrollTop = 0;
    }
    if (ta.scrollLeft !== 0) {
      scroll.scrollLeft += ta.scrollLeft;
      ta.scrollLeft = 0;
    }
  });

  // Keep caret inside the outer scroll viewport on typing or cursor navigation
  let mirrorEl = null;
  const ensureCaretVisible = () => {
    if (!scroll.isConnected) return;
    const pos = ta.selectionEnd ?? ta.selectionStart ?? 0;
    const before = ta.value.slice(0, pos);
    const cs = getComputedStyle(ta);
    const lineHeight = parseFloat(cs.lineHeight) || 19.375;
    const padTop = parseFloat(cs.paddingTop) || 10;
    const padLeft = parseFloat(cs.paddingLeft) || 12;

    let caretTop = padTop;
    let caretLeft = padLeft;

    if (!wrapLines) {
      const nlIdx = before.lastIndexOf('\n');
      const row = before.split('\n').length - 1;
      caretTop = padTop + row * lineHeight;
      const colText = nlIdx === -1 ? before : before.slice(nlIdx + 1);
      // Estimate x only when horizontally scrollable
      if (scroll.scrollWidth > scroll.clientWidth) {
        if (!mirrorEl) {
          mirrorEl = document.createElement('span');
          mirrorEl.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;white-space:pre;';
          document.body.appendChild(mirrorEl);
        }
        mirrorEl.style.font = cs.font;
        mirrorEl.style.fontVariantLigatures = 'none';
        mirrorEl.style.tabSize = cs.tabSize;
        mirrorEl.textContent = colText;
        caretLeft = padLeft + mirrorEl.getBoundingClientRect().width;
      }
    } else {
      // Exact wrapped caret measurement via a matching hidden mirror box
      if (!mirrorEl) {
        mirrorEl = document.createElement('div');
        mirrorEl.style.cssText = 'position:fixed;top:-99999px;left:-99999px;visibility:hidden;pointer-events:none;box-sizing:border-box;';
        document.body.appendChild(mirrorEl);
      }
      mirrorEl.style.width = `${ta.clientWidth}px`;
      mirrorEl.style.padding = cs.padding;
      mirrorEl.style.font = cs.font;
      mirrorEl.style.fontVariantLigatures = 'none';
      mirrorEl.style.lineHeight = cs.lineHeight;
      mirrorEl.style.letterSpacing = cs.letterSpacing;
      mirrorEl.style.tabSize = cs.tabSize;
      mirrorEl.style.whiteSpace = 'pre-wrap';
      mirrorEl.style.overflowWrap = 'break-word';
      mirrorEl.style.wordBreak = 'break-word';
      mirrorEl.textContent = before;
      const marker = document.createElement('span');
      marker.textContent = '\u200b';
      mirrorEl.appendChild(marker);
      caretTop = marker.offsetTop;
    }

    const viewTop = scroll.scrollTop;
    const viewBottom = viewTop + scroll.clientHeight;
    const marginY = lineHeight * 1.2;
    if (caretTop < viewTop + padTop) {
      scroll.scrollTop = Math.max(0, caretTop - padTop);
    } else if (caretTop + lineHeight > viewBottom - 8) {
      scroll.scrollTop = caretTop + marginY - scroll.clientHeight;
    }

    if (!wrapLines && scroll.scrollWidth > scroll.clientWidth) {
      const viewLeft = scroll.scrollLeft;
      const viewRight = viewLeft + scroll.clientWidth;
      if (caretLeft < viewLeft + padLeft) {
        scroll.scrollLeft = Math.max(0, caretLeft - padLeft - 16);
      } else if (caretLeft > viewRight - 24) {
        scroll.scrollLeft = caretLeft - scroll.clientWidth + 32;
      }
    }
  };

  ta.addEventListener('input', () => {
    scheduleHighlight();
    onChange(ta.value);
    requestAnimationFrame(ensureCaretVisible);
  });

  ta.addEventListener('compositionend', () => {
    syncHighlightNow();
    onChange(ta.value);
    requestAnimationFrame(ensureCaretVisible);
  });

  ta.addEventListener('keyup', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown', 'Enter'].includes(e.key)) {
      ensureCaretVisible();
    }
  });

  wireCommonKeys(() => {
    syncHighlightNow();
    requestAnimationFrame(ensureCaretVisible);
  });

  // Clean up detached mirror node if editor is replaced
  const cleanupObserver = new MutationObserver(() => {
    if (!wrap.isConnected) {
      if (rafId) cancelAnimationFrame(rafId);
      if (mirrorEl) {
        mirrorEl.remove();
        mirrorEl = null;
      }
      cleanupObserver.disconnect();
    }
  });
  cleanupObserver.observe(els.previewBody, { childList: true });

  stage.appendChild(pre);
  stage.appendChild(ta);
  scroll.appendChild(stage);
  wrap.appendChild(scroll);
  return { element: wrap, textarea: ta, highlighted: true };
}

function renderPreview() {
  if (!state.preview) return;
  const { rootPath, relPath, data } = state.preview;
  renderPreviewHeaderOnly();

  if (data.kind === 'image') {
    const rawParams = new URLSearchParams({
      rootPath,
      relPath,
      v: String(Math.floor(data.mtimeMs || Date.now())),
    });
    if (SIDECAR_TOKEN) rawParams.set('sig', SIDECAR_TOKEN);
    const imgUrl = `/api/raw?${rawParams.toString()}`;
    els.previewBody.innerHTML = `<div class="image-preview-wrap"><img src="${escapeHtml(imgUrl)}" alt="${escapeHtml(data.name)}" /></div>`;
    return;
  }

  if (data.kind === 'binary') {
    const extLabel = (data.ext || 'file').replace(/^\./, '').toUpperCase() || 'FILE';
    els.previewBody.innerHTML = `
      <div class="binary-card">
        <span class="binary-badge">${escapeHtml(extLabel)}</span>
        <div class="binary-info">该文件为二进制/文档格式（${escapeHtml(formatSize(data.size))}），可直接跳转打开。</div>
        <div class="binary-btns">
          <button type="button" class="mini-btn primary" data-binary-action="tab">在侧栏标签打开</button>
          <button type="button" class="mini-btn" data-binary-action="ext">用系统默认程序打开</button>
          <button type="button" class="mini-btn" data-binary-action="reveal">在资源管理器显示</button>
        </div>
      </div>`;
    els.previewBody.querySelector('[data-binary-action="tab"]')?.addEventListener('click', () => openInAntigravity(data.uri, data.name));
    els.previewBody.querySelector('[data-binary-action="ext"]')?.addEventListener('click', () => openExternal(rootPath, relPath, data.name));
    els.previewBody.querySelector('[data-binary-action="reveal"]')?.addEventListener('click', () => revealExternal(rootPath, relPath));
    return;
  }

  if (state.isEditing) {
    if (data.kind === 'markdown' && state.mdWysiwyg && window.ftMdWysiwyg?.createWysiwygEditor) {
      const initialHtml = renderMarkdownSafe(state.editorDraft, { rootPath, relPath });
      const editor = window.ftMdWysiwyg.createWysiwygEditor({
        initialHtml,
        onChange: (nextMd) => {
          state.editorDraft = nextMd;
          state.editorDirty = state.editorDraft !== (data.content || '');
          renderPreviewHeaderOnly();
        },
        onSave: () => saveCurrentFile(),
      });
      els.previewBody.replaceChildren(editor.element);
      requestAnimationFrame(() => editor.focus());
      return;
    }

    const prevTa = els.previewBody.querySelector('.editor-textarea');
    const prevScrollEl = els.previewBody.querySelector('.editor-scroll') || prevTa;
    const savedScrollTop = prevScrollEl ? prevScrollEl.scrollTop : 0;
    const savedScrollLeft = prevScrollEl ? prevScrollEl.scrollLeft : 0;
    const savedSelStart = prevTa ? prevTa.selectionStart : null;
    const savedSelEnd = prevTa ? prevTa.selectionEnd : null;

    const editor = createCodeEditorElement({
      value: state.editorDraft,
      ext: data.ext || '',
      wrapLines: state.wrapLines,
      onChange: (nextVal) => {
        state.editorDraft = nextVal;
        state.editorDirty = state.editorDraft !== (data.content || '');
        renderPreviewHeaderOnly();
      },
      onSave: () => saveCurrentFile(),
    });
    els.previewBody.replaceChildren(editor.element);
    requestAnimationFrame(() => {
      editor.textarea.focus();
      if (savedSelStart != null && savedSelEnd != null) {
        try { editor.textarea.setSelectionRange(savedSelStart, savedSelEnd); } catch {}
      }
      const nextScrollEl = els.previewBody.querySelector('.editor-scroll') || editor.textarea;
      if (nextScrollEl) {
        nextScrollEl.scrollTop = savedScrollTop;
        nextScrollEl.scrollLeft = savedScrollLeft;
      }
    });
    return;
  }

  if (data.kind === 'markdown' && state.mdRendered) {
    const wrap = document.createElement('div');
    wrap.className = 'md-preview';
    wrap.innerHTML = renderMarkdownSafe(data.content || '', { rootPath, relPath });
    wrap.addEventListener('click', (e) => {
      const a = e.target.closest('a[href]');
      if (!a) return;
      const rawHref = (a.getAttribute('href') || '').trim();
      if (!rawHref) return;

      // 1. In-page anchor link (#...)
      if (rawHref.startsWith('#')) {
        e.preventDefault();
        const idRaw = rawHref.slice(1);
        let decoded = idRaw;
        try { decoded = decodeURIComponent(idRaw); } catch {}
        const slug = slugifyMdHeading(decoded);
        const headings = Array.from(wrap.querySelectorAll('h1,h2,h3,h4,h5,h6,[id]'));
        const target = headings.find((el) => el.id === decoded || el.id === idRaw || (slug && el.id === slug));
        if (target) {
          target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        } else {
          showToast(`未找到锚点：#${decoded}`);
        }
        return;
      }

      // 2. External http(s) / mailto link
      if (/^(https?:|mailto:)/i.test(rawHref)) {
        e.preventDefault();
        window.open(rawHref, '_blank', 'noopener,noreferrer');
        return;
      }

      // 3. Relative workspace document link (e.g. STARTUP.md, ./CHANGELOG.md)
      const relWithoutHash = rawHref.split('#')[0].split('?')[0];
      if (relWithoutHash) {
        e.preventDefault();
        const targetRel = resolveRelativeDocPath(relWithoutHash, { rootPath, relPath });
        if (targetRel) {
          openPreview(rootPath, targetRel);
        }
      }
    });
    els.previewBody.replaceChildren(wrap);
  } else {
    const lines = (data.content || '').split(/\r?\n/);
    const highlighted = window.ftHighlighter?.highlightLines
      ? window.ftHighlighter.highlightLines(lines, data.ext || '')
      : lines.map((l) => escapeHtml(l) || ' ');
    const table = document.createElement('table');
    table.className = `code-table${state.wrapLines ? ' wrap' : ''}`;
    const tbody = document.createElement('tbody');
    const frag = document.createDocumentFragment();
    for (let i = 0; i < lines.length; i++) {
      const tr = document.createElement('tr');
      const tdLn = document.createElement('td');
      tdLn.className = 'code-ln';
      tdLn.textContent = String(i + 1);
      const tdCode = document.createElement('td');
      tdCode.className = 'code-line';
      tdCode.innerHTML = highlighted[i] || ' ';
      tr.appendChild(tdLn);
      tr.appendChild(tdCode);
      frag.appendChild(tr);
    }
    tbody.appendChild(frag);
    table.appendChild(tbody);
    els.previewBody.replaceChildren(table);
  }

  if (data.truncated) {
    const banner = document.createElement('div');
    banner.className = 'truncated-banner';
    banner.innerHTML = `<span>文件较大，当前仅预览前 ${escapeHtml(formatSize(data.loadedBytes))}（共 ${escapeHtml(formatSize(data.size))}）</span>`;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'mini-btn primary';
    btn.textContent = '在侧栏打开全文';
    btn.addEventListener('click', () => openInAntigravity(data.uri, data.name));
    banner.appendChild(btn);
    els.previewBody.appendChild(banner);
  }
}

/* ==================== Safe Lightweight Markdown Renderer ==================== */
function slugifyMdHeading(text) {
  return String(text || '')
    .replace(/<[^>]+>/g, '')
    .trim()
    .toLowerCase()
    .replace(/[\s]+/g, '-')
    .replace(/[^\p{L}\p{N}_-]+/gu, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

function resolveRelativeDocPath(href, ctx) {
  if (!ctx?.rootPath) return '';
  const baseDir = ctx.relPath && ctx.relPath.includes('/')
    ? ctx.relPath.slice(0, ctx.relPath.lastIndexOf('/'))
    : '';
  const cleanSrc = String(href || '').replace(/\\/g, '/').replace(/^\.\//, '');
  const joined = baseDir ? `${baseDir}/${cleanSrc}` : cleanSrc;
  const parts = [];
  for (const seg of joined.split('/')) {
    if (!seg || seg === '.') continue;
    if (seg === '..') { if (parts.length) parts.pop(); }
    else parts.push(seg);
  }
  return parts.join('/');
}

function resolveMdImageUrl(src, ctx) {
  if (/^https?:\/\//i.test(src)) return src;
  if (!ctx?.rootPath) return '';
  const baseDir = ctx.relPath && ctx.relPath.includes('/')
    ? ctx.relPath.slice(0, ctx.relPath.lastIndexOf('/'))
    : '';
  const cleanSrc = src.replace(/\\/g, '/').replace(/^\.\//, '');
  const joined = baseDir ? `${baseDir}/${cleanSrc}` : cleanSrc;
  const parts = [];
  for (const seg of joined.split('/')) {
    if (!seg || seg === '.') continue;
    if (seg === '..') { if (parts.length) parts.pop(); }
    else parts.push(seg);
  }
  const params = new URLSearchParams({ rootPath: ctx.rootPath, relPath: parts.join('/') });
  if (SIDECAR_TOKEN) params.set('sig', SIDECAR_TOKEN);
  return `/api/raw?${params.toString()}`;
}

function parseHtmlAttrs(attrStr) {
  const attrs = {};
  const re = /([a-zA-Z_:][a-zA-Z0-9_.:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
  let m;
  while ((m = re.exec(attrStr || '')) !== null) {
    attrs[m[1].toLowerCase()] = m[2] ?? m[3] ?? m[4] ?? '';
  }
  return attrs;
}

function sanitizeHref(href) {
  const h = String(href || '').trim();
  if (!h) return '';
  if (/^javascript:/i.test(h) || /^data:/i.test(h) || /^vbscript:/i.test(h)) return '';
  return h;
}

function sanitizeSafeImgTag(attrStr, ctx) {
  const a = parseHtmlAttrs(attrStr);
  const rawSrc = a.src || '';
  if (!rawSrc) return '';
  const resolved = resolveMdImageUrl(rawSrc, ctx);
  if (!resolved) return escapeHtml(a.alt || '');
  const parts = [
    `src="${escapeHtml(resolved)}"`,
    `data-md-src="${escapeHtml(rawSrc)}"`,
    `alt="${escapeHtml(a.alt || '')}"`,
    'loading="lazy"',
  ];
  if (a.width && /^\d+(%|px)?$/i.test(a.width)) parts.push(`width="${escapeHtml(a.width)}"`);
  if (a.height && /^\d+(%|px)?$/i.test(a.height)) parts.push(`height="${escapeHtml(a.height)}"`);
  return `<img ${parts.join(' ')} />`;
}

function sanitizeSafeInlineHtml(raw, ctx) {
  // Temporarily stash whitelisted safe HTML tags before escaping remaining text
  const tokens = [];
  const stash = (html) => {
    const idx = tokens.push(html) - 1;
    return `\u0000MDHTML${idx}\u0000`;
  };

  let s = String(raw || '');
  // <img> tags
  s = s.replace(/<img\b([^>]*?)\/?\s*>/gi, (_, attrs) => stash(sanitizeSafeImgTag(attrs, ctx)));
  // <br> tags
  s = s.replace(/<br\s*\/?>/gi, () => stash('<br/>'));
  // <a> tags
  s = s.replace(/<a\b([^>]*?)>/gi, (_, attrs) => {
    const a = parseHtmlAttrs(attrs);
    const href = sanitizeHref(a.href);
    if (!href) return stash('<a>');
    const isExternal = /^https?:\/\//i.test(href);
    return stash(
      `<a href="${escapeHtml(href)}"${isExternal ? ' target="_blank" rel="noopener noreferrer"' : ''}>`
    );
  });
  s = s.replace(/<\/a>/gi, () => stash('</a>'));
  // Basic formatting tags
  s = s.replace(/<(\/?)(strong|b|em|i|del|s|code)>/gi, (_, slash, tag) =>
    stash(`<${slash}${tag.toLowerCase()}>`)
  );
  return { text: s, tokens };
}

function formatInlineMd(text, ctx) {
  const { text: stashed, tokens } = sanitizeSafeInlineHtml(text, ctx);
  let s = escapeHtml(stashed);
  s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
  s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, alt, src) => {
    const resolved = resolveMdImageUrl(src, ctx);
    return resolved ? `<img src="${escapeHtml(resolved)}" data-md-src="${escapeHtml(src)}" alt="${alt}" loading="lazy" />` : alt;
  });
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (full, label, rawHref) => {
    const href = sanitizeHref(rawHref);
    if (!href) return label;
    const isExternal = /^https?:\/\//i.test(href);
    return `<a href="${escapeHtml(href)}"${isExternal ? ' target="_blank" rel="noopener noreferrer"' : ''}>${label}</a>`;
  });
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/__([^_]+)__/g, '<strong>$1</strong>');
  s = s.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  s = s.replace(/~~([^~]+)~~/g, '<del>$1</del>');
  if (tokens.length > 0) {
    s = s.replace(/\u0000MDHTML(\d+)\u0000/g, (_, idx) => tokens[Number(idx)] ?? '');
  }
  return s;
}

function renderMdCodeBlock(codeLines, lang) {
  const highlighted = window.ftHighlighter?.highlightLines
    ? window.ftHighlighter.highlightLines(codeLines, lang || '')
    : codeLines.map((l) => escapeHtml(l));
  const langHtml = lang ? `<div class="md-code-lang">${escapeHtml(lang)}</div>` : '';
  return `<div class="md-code-block">${langHtml}<pre><code>${highlighted.join('\n')}</code></pre></div>`;
}

function renderMarkdownSafe(md, ctx = null) {
  const lines = String(md || '').replace(/\r\n/g, '\n').split('\n');
  const out = [];
  let inCode = false;
  let codeLang = '';
  let codeBuf = [];
  let inUl = false;
  let inOl = false;

  const closeLists = () => {
    if (inUl) { out.push('</ul>'); inUl = false; }
    if (inOl) { out.push('</ol>'); inOl = false; }
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const fenceMatch = /^\s*```([A-Za-z0-9_+-]*)/.exec(line);
    if (fenceMatch) {
      closeLists();
      if (inCode) {
        out.push(renderMdCodeBlock(codeBuf, codeLang));
        codeBuf = [];
        codeLang = '';
        inCode = false;
      } else {
        inCode = true;
        codeLang = fenceMatch[1] || '';
      }
      continue;
    }
    if (inCode) {
      codeBuf.push(line);
      continue;
    }

    const trimmed = line.trim();
    if (!trimmed) {
      closeLists();
      continue;
    }

    if (/^([-*_])\1{2,}$/.test(trimmed)) {
      closeLists();
      out.push('<hr/>');
      continue;
    }

    // Safe HTML <details>...</details> block
    if (/^<details\b[^>]*>$/i.test(trimmed)) {
      closeLists();
      const innerLines = [];
      let summaryHtml = '详情';
      i++;
      while (i < lines.length && !/^<\/details>$/i.test(lines[i].trim())) {
        const cur = lines[i].trim();
        const sumMatch = /^<summary\b[^>]*>([\s\S]*?)<\/summary>$/i.exec(cur);
        if (sumMatch) {
          summaryHtml = formatInlineMd(sumMatch[1], ctx);
        } else {
          innerLines.push(lines[i]);
        }
        i++;
      }
      out.push(`<details><summary>${summaryHtml}</summary>${renderMarkdownSafe(innerLines.join('\n'), ctx)}</details>`);
      continue;
    }

    // Safe HTML single-line or multi-line <h1..h6 align="...">...</h1>
    const htmlHeadingMatch = /^<h([1-6])\b([^>]*)>([\s\S]*?)<\/h\1>$/i.exec(trimmed);
    if (htmlHeadingMatch) {
      closeLists();
      const lvl = htmlHeadingMatch[1];
      const attrs = parseHtmlAttrs(htmlHeadingMatch[2]);
      const align = /^(left|center|right)$/i.test(attrs.align || '') ? ` style="text-align:${attrs.align.toLowerCase()}"` : '';
      const id = attrs.id || slugifyMdHeading(htmlHeadingMatch[3]);
      const idAttr = id ? ` id="${escapeHtml(id)}"` : '';
      out.push(`<h${lvl}${idAttr}${align}>${formatInlineMd(htmlHeadingMatch[3], ctx)}</h${lvl}>`);
      continue;
    }

    // Safe HTML <p align="...">...</p> block
    const htmlPOpen = /^<p\b([^>]*)>([\s\S]*)$/i.exec(trimmed);
    if (htmlPOpen) {
      closeLists();
      const attrs = parseHtmlAttrs(htmlPOpen[1]);
      const align = /^(left|center|right)$/i.test(attrs.align || '') ? ` style="text-align:${attrs.align.toLowerCase()}"` : '';
      let body = htmlPOpen[2];
      const closeInSame = /^(.*)<\/p>\s*$/i.exec(body);
      if (closeInSame) {
        out.push(`<p${align}>${formatInlineMd(closeInSame[1], ctx)}</p>`);
      } else {
        const buf = body ? [body] : [];
        while (i + 1 < lines.length) {
          i++;
          const lt = lines[i].trim();
          const closeMatch = /^(.*)<\/p>\s*$/i.exec(lt);
          if (closeMatch) {
            if (closeMatch[1].trim()) buf.push(closeMatch[1].trim());
            break;
          }
          if (lt) buf.push(lt);
        }
        out.push(`<p${align}>${formatInlineMd(buf.join('\n'), ctx)}</p>`);
      }
      continue;
    }

    // Safe HTML standalone <img ... />
    if (/^<img\b[^>]*\/?>$/i.test(trimmed)) {
      closeLists();
      out.push(`<p>${formatInlineMd(trimmed, ctx)}</p>`);
      continue;
    }

    const hMatch = /^(#{1,6})\s+(.+)$/.exec(line);
    if (hMatch) {
      closeLists();
      const lvl = hMatch[1].length;
      const slug = slugifyMdHeading(hMatch[2]);
      const idAttr = slug ? ` id="${escapeHtml(slug)}"` : '';
      out.push(`<h${lvl}${idAttr}>${formatInlineMd(hMatch[2], ctx)}</h${lvl}>`);
      continue;
    }

    if (/^\s*>\s?/.test(line)) {
      closeLists();
      const quoteLines = [line.replace(/^\s*>\s?/, '')];
      while (i + 1 < lines.length && /^\s*>\s?/.test(lines[i + 1])) {
        i++;
        quoteLines.push(lines[i].replace(/^\s*>\s?/, ''));
      }
      out.push(`<blockquote>${quoteLines.map((q) => formatInlineMd(q, ctx)).join('<br/>')}</blockquote>`);
      continue;
    }

    // Markdown table
    if (trimmed.includes('|') && i + 1 < lines.length && /^\s*\|?[\s:-]+\|[\s|:-]*$/.test(lines[i + 1])) {
      closeLists();
      const parseCells = (rowStr) => rowStr.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
      const headers = parseCells(line);
      i += 2;
      const bodyRows = [];
      while (i < lines.length && lines[i].includes('|') && lines[i].trim()) {
        bodyRows.push(parseCells(lines[i]));
        i++;
      }
      i--;
      out.push('<table><thead><tr>' + headers.map((h) => `<th>${formatInlineMd(h, ctx)}</th>`).join('') + '</tr></thead><tbody>');
      for (const r of bodyRows) {
        out.push('<tr>' + r.map((c) => `<td>${formatInlineMd(c, ctx)}</td>`).join('') + '</tr>');
      }
      out.push('</tbody></table>');
      continue;
    }

    const ulMatch = /^\s*[-*+]\s+(.+)$/.exec(line);
    if (ulMatch) {
      if (inOl) { out.push('</ol>'); inOl = false; }
      if (!inUl) { out.push('<ul>'); inUl = true; }
      const taskMatch = /^\[( |x|X)\]\s+(.*)$/.exec(ulMatch[1]);
      if (taskMatch) {
        const checked = taskMatch[1].toLowerCase() === 'x';
        out.push(`<li class="md-task-item"><span class="md-task-box${checked ? ' checked' : ''}" contenteditable="false">${checked ? '✓' : ''}</span>${formatInlineMd(taskMatch[2], ctx)}</li>`);
      } else {
        out.push(`<li>${formatInlineMd(ulMatch[1], ctx)}</li>`);
      }
      continue;
    }

    const olMatch = /^\s*\d+\.\s+(.+)$/.exec(line);
    if (olMatch) {
      if (inUl) { out.push('</ul>'); inUl = false; }
      if (!inOl) { out.push('<ol>'); inOl = true; }
      out.push(`<li>${formatInlineMd(olMatch[1], ctx)}</li>`);
      continue;
    }

    closeLists();
    out.push(`<p>${formatInlineMd(line, ctx)}</p>`);
  }

  closeLists();
  if (inCode) {
    out.push(renderMdCodeBlock(codeBuf, codeLang));
  }
  return out.join('\n');
}

/* ==================== Context Menu ==================== */
function hideContextMenu() {
  els.contextMenu.hidden = true;
}

function showContextMenu(x, y, row) {
  const items = [];
  if (!row.isDir) {
    items.push({ label: '在侧栏文件标签打开', action: () => openInAntigravity(row.uri, row.name) });
    items.push({ label: '快速预览', action: () => openPreview(row.rootPath, row.relPath) });
    items.push({ label: '用系统默认程序打开', action: () => openExternal(row.rootPath, row.relPath, row.name) });
    items.push({ label: '在资源管理器中显示', action: () => revealExternal(row.rootPath, row.relPath) });
    items.push({ sep: true });
  } else {
    items.push({ label: row.expanded ? '折叠文件夹' : '展开文件夹', action: () => toggleDirectory(row) });
    if (row.isRoot) {
      const parent = getParentDirPath(row.absPath);
      if (parent) {
        items.push({ label: '前往上级目录', action: () => openParentDirectory(row.absPath) });
      }
    } else {
      items.push({ label: '设为工作区打开', action: () => openManualRoot(row.absPath) });
    }
    items.push({ label: '在此新建文件', action: () => openCreateModal(row.rootPath, row.relPath, 'file') });
    items.push({ label: '在此新建文件夹', action: () => openCreateModal(row.rootPath, row.relPath, 'dir') });
    items.push({ label: '在资源管理器中显示', action: () => revealExternal(row.rootPath, row.relPath) });
    items.push({ sep: true });
  }

  items.push({ label: '复制相对路径', action: () => copyText(row.relPath || row.name, '相对路径') });
  items.push({ label: '复制绝对路径', action: () => copyText(row.absPath, '绝对路径') });

  if (!row.isDir && window.sidecar?.conversationId && window.sidecar?.agent?.sendMessage) {
    items.push({
      label: '发送文件路径到当前对话',
      action: async () => {
        try {
          await window.sidecar.agent.sendMessage(`请查看文件：${row.absPath}`);
          showToast('已发送到当前对话');
        } catch (err) {
          showToast(`发送失败: ${err.message}`);
        }
      },
    });
  }

  if (!row.isRoot) {
    items.push({ sep: true });
    items.push({ label: '重命名', action: () => openRenameModal(row) });
  }

  const frag = document.createDocumentFragment();
  for (const it of items) {
    if (it.sep) {
      const sep = document.createElement('div');
      sep.className = 'ctx-sep';
      frag.appendChild(sep);
    } else {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ctx-item';
      btn.textContent = it.label;
      btn.addEventListener('click', () => {
        hideContextMenu();
        it.action();
      });
      frag.appendChild(btn);
    }
  }
  els.contextMenu.replaceChildren(frag);
  els.contextMenu.hidden = false;

  const rect = els.contextMenu.getBoundingClientRect();
  const left = Math.min(x, window.innerWidth - rect.width - 8);
  const top = Math.min(y, window.innerHeight - rect.height - 8);
  els.contextMenu.style.left = `${Math.max(4, left)}px`;
  els.contextMenu.style.top = `${Math.max(4, top)}px`;
}

/* ==================== Modal (Create / Rename) ==================== */
function openModal({ title, subtitle, initialValue = '', placeholder = '', onSubmit }) {
  els.modalTitle.textContent = title;
  els.modalSubtitle.textContent = subtitle || '';
  els.modalInput.value = initialValue;
  els.modalInput.placeholder = placeholder;
  els.modalError.hidden = true;
  state.modalSubmit = onSubmit;
  els.modalBackdrop.hidden = false;
  requestAnimationFrame(() => {
    els.modalInput.focus();
    els.modalInput.select();
  });
}

function closeModal() {
  els.modalBackdrop.hidden = true;
  state.modalSubmit = null;
}

function getTargetDirForCreate() {
  if (state.selectedRow) {
    if (state.selectedRow.isDir) {
      return { rootPath: state.selectedRow.rootPath, parentRelPath: state.selectedRow.relPath };
    }
    const rel = state.selectedRow.relPath;
    const parentRel = rel.includes('/') ? rel.slice(0, rel.lastIndexOf('/')) : '';
    return { rootPath: state.selectedRow.rootPath, parentRelPath: parentRel };
  }
  if (state.roots.length > 0) {
    return { rootPath: state.roots[0].path, parentRelPath: '' };
  }
  return null;
}

function openCreateModal(rootPath, parentRelPath, type) {
  openModal({
    title: type === 'dir' ? '新建文件夹' : '新建文件',
    subtitle: parentRelPath ? `位置：${parentRelPath}/` : '位置：工作区根目录',
    placeholder: type === 'dir' ? '输入文件夹名称' : '输入文件名（如 notes.md）',
    onSubmit: async (name) => {
      const res = await apiPost('/api/create', { rootPath, parentRelPath, name, type });
      state.expanded.add(dirKey(rootPath, parentRelPath));
      await refreshExpandedDirs({ spin: false });
      showToast(type === 'dir' ? `已创建文件夹 ${name}` : `已创建文件 ${name}`);
      if (type === 'file' && res.relPath) {
        await openPreview(rootPath, res.relPath);
      }
    },
  });
}

function openRenameModal(row) {
  const currentLeaf = row.relPath.split('/').pop() || row.name;
  openModal({
    title: '重命名',
    subtitle: row.relPath,
    initialValue: currentLeaf,
    placeholder: '输入新名称',
    onSubmit: async (newName) => {
      if (newName === currentLeaf) return;
      await apiPost('/api/rename', { rootPath: row.rootPath, relPath: row.relPath, newName });
      await refreshExpandedDirs({ spin: false });
      showToast(`已重命名为 ${newName}`);
    },
  });
}

/* ==================== Manual Root Switch ==================== */
async function openManualRoot(inputPath) {
  const p = String(inputPath || '').trim();
  if (!p) return false;
  try {
    const data = await apiPost('/api/validate-root', { path: p });
    state.manualOverride = true;
    state.recent = data.recent || state.recent;
    els.manualPathReset.hidden = false;
    els.manualBar.hidden = true;
    await setWorkspacesFromUris([data.workspace.uri], { fromManual: true });
    showToast(`已打开 ${data.workspace.name}`);
    return true;
  } catch (err) {
    showToast(err.message);
    return false;
  }
}

/* ==================== Status Bar ==================== */
function updateStatus() {
  if (state.roots.length === 0) {
    els.statusText.textContent = '未绑定工作区';
    els.watchDot.classList.remove('live');
    return;
  }
  const names = state.roots.map((r) => r.name).join(' · ');
  if (state.searchQuery && state.searchResults) {
    const count = state.visibleRows.length;
    els.statusText.textContent = `${names} · 匹配 ${count} 项`;
  } else {
    els.statusText.textContent = isCurrentDirPinned()
      ? `已锁定：${names}`
      : state.manualOverride
        ? `手动目录：${names}`
        : names;
  }
}

/* ==================== Settings (Persisted in localStorage) ==================== */
const SETTINGS_KEY = 'agy_bs_settings_v1';

function loadSettings() {
  try {
    const raw = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
    if (typeof raw.compactFolders === 'boolean') state.compactFolders = raw.compactFolders;
    if (typeof raw.showHidden === 'boolean') state.showHidden = raw.showHidden;
    if (typeof raw.wrapLines === 'boolean') state.wrapLines = raw.wrapLines;
    if (typeof raw.mdWysiwyg === 'boolean') state.mdWysiwyg = raw.mdWysiwyg;
    if (typeof raw.showToolbarLabels === 'boolean') state.showToolbarLabels = raw.showToolbarLabels;
    if (typeof raw.autoCheckUpdate === 'boolean') state.autoCheckUpdate = raw.autoCheckUpdate;
    if (typeof raw.autoInstallUpdate === 'boolean') state.autoInstallUpdate = raw.autoInstallUpdate;
    if (['auto', 'vertical', 'horizontal'].includes(raw.layoutMode)) state.layoutMode = raw.layoutMode;
  } catch {}
}

function saveSettings() {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({
      compactFolders: state.compactFolders,
      showHidden: state.showHidden,
      wrapLines: state.wrapLines,
      mdWysiwyg: state.mdWysiwyg,
      showToolbarLabels: state.showToolbarLabels,
      autoCheckUpdate: state.autoCheckUpdate,
      autoInstallUpdate: state.autoInstallUpdate,
      layoutMode: state.layoutMode,
    }));
  } catch {}
}

function syncSettingsControls() {
  if (els.appShell) {
    els.appShell.classList.toggle('hide-toolbar-labels', !state.showToolbarLabels);
  }
  if (els.settingCompactFolders) els.settingCompactFolders.checked = state.compactFolders;
  if (els.settingShowHidden) els.settingShowHidden.checked = state.showHidden;
  if (els.settingLayoutMode) els.settingLayoutMode.value = state.layoutMode;
  if (els.settingToolbarLabels) els.settingToolbarLabels.checked = state.showToolbarLabels;
  if (els.settingWrapLines) els.settingWrapLines.checked = state.wrapLines;
  if (els.settingMdEditMode) els.settingMdEditMode.value = state.mdWysiwyg ? 'wysiwyg' : 'source';
  if (els.settingAutoCheckUpdate) els.settingAutoCheckUpdate.checked = state.autoCheckUpdate;
  if (els.settingAutoInstallUpdate) els.settingAutoInstallUpdate.checked = state.autoInstallUpdate;
}

async function loadUpdateMeta() {
  try {
    const info = await apiPost('/api/update/info', {}, { timeoutMs: 3000 });
    if (els.updateVersionLabel && info?.currentVersion) {
      els.updateVersionLabel.textContent = `当前版本：v${info.currentVersion}${info.isGitCheckout ? ' (Git)' : ''}`;
    }
  } catch {}
}

function renderUpdateStatus(text, cls = '') {
  if (!els.updateStatusText) return;
  els.updateStatusText.textContent = text;
  els.updateStatusText.className = `update-status-text${cls ? ` ${cls}` : ''}`;
}

async function checkPluginUpdate({ silent = false } = {}) {
  if (state.updateChecking || state.updateApplying) return;
  state.updateChecking = true;
  if (els.btnCheckUpdate) {
    els.btnCheckUpdate.disabled = true;
    els.btnCheckUpdate.textContent = '检查中…';
  }
  if (!silent) renderUpdateStatus('正在连接 GitHub…');

  try {
    const info = await apiPost('/api/update/check', {}, { timeoutMs: 10000 });
    state.updateInfo = info;
    if (els.updateVersionLabel && info.currentVersion) {
      els.updateVersionLabel.textContent = `当前版本：v${info.currentVersion}${info.isGitCheckout ? ' (Git)' : ''}`;
    }
    if (info.hasUpdate) {
      renderUpdateStatus(`发现新版本 v${info.latestVersion}`, 'has-update');
      if (els.settingsUpdateDot) els.settingsUpdateDot.hidden = false;
      if (els.btnApplyUpdate) {
        els.btnApplyUpdate.hidden = false;
        els.btnApplyUpdate.textContent = info.isGitCheckout ? 'Git 拉取更新' : `更新至 v${info.latestVersion}`;
      }
      if (els.linkReleaseNotes && info.releaseUrl) {
        els.linkReleaseNotes.href = info.releaseUrl;
        els.linkReleaseNotes.hidden = false;
      }
      if (silent && state.autoInstallUpdate) {
        showToast(`发现新版本 v${info.latestVersion}，正在自动更新…`);
        await applyPluginUpdate();
      } else if (silent) {
        showToast(`发现新版本 v${info.latestVersion}，可在「设置」中更新`);
      }
    } else {
      renderUpdateStatus('已是最新版本');
      if (els.settingsUpdateDot) els.settingsUpdateDot.hidden = true;
      if (els.btnApplyUpdate) els.btnApplyUpdate.hidden = true;
      if (els.linkReleaseNotes) els.linkReleaseNotes.hidden = true;
      if (!silent) showToast(`当前已是最新版本 v${info.currentVersion}`);
    }
  } catch (err) {
    renderUpdateStatus(silent ? '自动检查失败' : (err?.message || '检查失败'), 'is-error');
    if (!silent) showToast(`检查更新失败: ${err?.message || err}`);
  } finally {
    state.updateChecking = false;
    if (els.btnCheckUpdate) {
      els.btnCheckUpdate.disabled = false;
      els.btnCheckUpdate.textContent = '检查更新';
    }
  }
}

async function applyPluginUpdate() {
  if (state.updateApplying) return;
  state.updateApplying = true;
  if (els.btnApplyUpdate) {
    els.btnApplyUpdate.disabled = true;
    els.btnApplyUpdate.textContent = '更新中…';
  }
  renderUpdateStatus('正在下载并应用更新…', 'has-update');
  try {
    const res = await apiPost('/api/update/apply', {}, { timeoutMs: 70000 });
    renderUpdateStatus(res.message || '更新完成，正在重载…', 'has-update');
    showToast(res.message || '更新完成，插件正在自动重载…');
    if (els.settingsUpdateDot) els.settingsUpdateDot.hidden = true;
  } catch (err) {
    renderUpdateStatus(err?.message || '更新失败', 'is-error');
    showToast(`更新失败: ${err?.message || err}`);
  } finally {
    state.updateApplying = false;
    if (els.btnApplyUpdate) {
      els.btnApplyUpdate.disabled = false;
      els.btnApplyUpdate.textContent = '立即更新';
    }
  }
}

function openSettings() {
  syncSettingsControls();
  loadUpdateMeta();
  els.settingsBackdrop.hidden = false;
}

function closeSettings() {
  els.settingsBackdrop.hidden = true;
}

function resolveHorizontalSplit() {
  if (state.layoutMode === 'horizontal') return true;
  if (state.layoutMode === 'vertical') return false;
  return window.innerWidth >= 560;
}

/* ==================== Layout & Splitter Drag ==================== */
function applyLayout() {
  const hasPreview = !els.previewPane.hidden;
  const useHorizontal = state.horizontalSplit;
  els.splitContainer.classList.toggle('is-horizontal', useHorizontal);
  els.rightCol.classList.toggle('has-preview', hasPreview);
  els.rightCol.classList.toggle('is-drawer-collapsed', state.drawerCollapsed);
  els.splitContainer.classList.toggle('is-preview-max', Boolean(state.previewMaximized && hasPreview));
  els.splitter.hidden = !(useHorizontal || hasPreview);
  if (els.btnToggleLayout) {
    els.btnToggleLayout.classList.toggle('active', useHorizontal);
    els.btnToggleLayout.title = useHorizontal
      ? '当前：左右分栏（点击切换为上下分栏）'
      : '当前：上下分栏（点击切换为左右分栏）';
  }
  if (els.layoutQuickLabel) {
    els.layoutQuickLabel.textContent = useHorizontal ? '左右' : '上下';
  }
  els.btnMaximizePreview.classList.toggle('active', state.previewMaximized);
  if (!useHorizontal) {
    els.treePane.style.flex = '';
  } else {
    els.rightCol.style.flex = '';
  }
}

function initSplitter() {
  let dragging = false;
  let startPos = 0;
  let startSize = 0;

  els.splitter.addEventListener('mousedown', (e) => {
    dragging = true;
    const horiz = els.splitContainer.classList.contains('is-horizontal');
    startPos = horiz ? e.clientX : e.clientY;
    startSize = horiz
      ? els.treePane.getBoundingClientRect().width
      : els.rightCol.getBoundingClientRect().height;
    els.splitter.classList.add('dragging');
    document.body.style.cursor = horiz ? 'col-resize' : 'row-resize';
    e.preventDefault();
  });

  window.addEventListener('mousemove', (e) => {
    if (!dragging) return;
    const horiz = els.splitContainer.classList.contains('is-horizontal');
    const rect = els.splitContainer.getBoundingClientRect();
    if (horiz) {
      const delta = e.clientX - startPos;
      const next = Math.min(Math.max(startSize + delta, 140), rect.width - 240);
      els.treePane.style.flex = `0 0 ${Math.round(next)}px`;
    } else {
      const delta = startPos - e.clientY;
      const next = Math.min(Math.max(startSize + delta, 160), rect.height - 110);
      els.rightCol.style.flex = `0 0 ${Math.round(next)}px`;
    }
  });

  window.addEventListener('mouseup', () => {
    if (!dragging) return;
    dragging = false;
    els.splitter.classList.remove('dragging');
    document.body.style.cursor = '';
  });
}

/* ==================== Keyboard Navigation ==================== */
function initKeyboard() {
  els.treePane.addEventListener('keydown', async (e) => {
    if (state.visibleRows.length === 0) return;
    const idx = state.visibleRows.findIndex((r) => r.key === state.selectedKey);

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const next = state.visibleRows[Math.min(idx + 1, state.visibleRows.length - 1)] || state.visibleRows[0];
      selectRow(next);
      scrollRowIntoView(next.key);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const prev = state.visibleRows[Math.max(idx - 1, 0)] || state.visibleRows[0];
      selectRow(prev);
      scrollRowIntoView(prev.key);
    } else if (e.key === 'ArrowRight' && idx >= 0) {
      e.preventDefault();
      const row = state.visibleRows[idx];
      if (row.isDir && !row.expanded) await toggleDirectory(row);
    } else if (e.key === 'ArrowLeft' && idx >= 0) {
      e.preventDefault();
      const row = state.visibleRows[idx];
      if (row.isDir && row.expanded) await toggleDirectory(row);
    } else if (e.key === 'Enter' && idx >= 0) {
      e.preventDefault();
      const row = state.visibleRows[idx];
      if (row.isDir) await toggleDirectory(row);
      else openInAntigravity(row.uri, row.name);
    } else if (e.key === ' ' && idx >= 0) {
      e.preventDefault();
      const row = state.visibleRows[idx];
      if (!row.isDir) await openPreview(row.rootPath, row.relPath);
    } else if (e.key === 'F2' && idx >= 0) {
      const row = state.visibleRows[idx];
      if (!row.isRoot) {
        e.preventDefault();
        openRenameModal(row);
      }
    }
  });
}

function scrollRowIntoView(key) {
  const el = els.treeContent.querySelector(`.tree-row[data-key="${CSS.escape(key)}"]`);
  el?.scrollIntoView({ block: 'nearest' });
}

/* ==================== Event Wiring ==================== */
function wireEvents() {
  els.searchInput.addEventListener('input', () => {
    const val = els.searchInput.value;
    els.searchClear.hidden = !val;
    if (state.searchTimer) clearTimeout(state.searchTimer);
    state.searchTimer = setTimeout(() => runSearch(val), 180);
  });

  els.searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      els.searchInput.value = '';
      runSearch('');
      els.treePane.focus();
    }
  });

  els.searchClear.addEventListener('click', () => {
    els.searchInput.value = '';
    runSearch('');
    els.searchInput.focus();
  });

  els.btnGoBack.addEventListener('click', () => {
    navigateRootHistory(-1);
  });

  els.btnGoForward.addEventListener('click', () => {
    navigateRootHistory(1);
  });

  els.btnGoParent.addEventListener('click', () => {
    openParentDirectory(state.roots[0]?.path);
  });

  els.btnNewFile.addEventListener('click', () => {
    const target = getTargetDirForCreate();
    if (!target) return showToast('请先打开工作区');
    openCreateModal(target.rootPath, target.parentRelPath, 'file');
  });

  els.btnNewFolder.addEventListener('click', () => {
    const target = getTargetDirForCreate();
    if (!target) return showToast('请先打开工作区');
    openCreateModal(target.rootPath, target.parentRelPath, 'dir');
  });

  els.btnCollapseAll.addEventListener('click', () => {
    state.expanded.clear();
    for (const r of state.roots) {
      state.expanded.add(dirKey(r.path, ''));
    }
    renderTree();
  });

  els.btnRefresh.addEventListener('click', () => refreshExpandedDirs({ spin: true }));

  els.backendUpdateClose?.addEventListener('click', () => {
    state._backendBannerDismissed = true;
    els.backendUpdateBanner.hidden = true;
  });

  els.btnPinWorkspace.addEventListener('click', toggleConversationPin);

  els.btnToggleLayout.addEventListener('click', () => {
    const nextHorizontal = !state.horizontalSplit;
    state.horizontalSplit = nextHorizontal;
    applyLayout();
    showToast(nextHorizontal ? '已切换为左右分栏（跨阈值时仍自动适配）' : '已切换为上下分栏（跨阈值时仍自动适配）');
  });

  els.btnSettings.addEventListener('click', openSettings);
  els.settingsClose.addEventListener('click', closeSettings);
  els.settingsDone.addEventListener('click', closeSettings);
  els.settingsBackdrop.addEventListener('click', (e) => {
    if (e.target === els.settingsBackdrop) closeSettings();
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !els.settingsBackdrop.hidden) {
      closeSettings();
    }
  });

  els.settingCompactFolders.addEventListener('change', async () => {
    state.compactFolders = els.settingCompactFolders.checked;
    saveSettings();
    await refreshExpandedDirs({ spin: false });
  });

  els.settingShowHidden.addEventListener('change', async () => {
    state.showHidden = els.settingShowHidden.checked;
    saveSettings();
    await refreshExpandedDirs({ spin: false });
  });

  els.settingLayoutMode.addEventListener('change', () => {
    state.layoutMode = els.settingLayoutMode.value;
    state.lastAutoWide = window.innerWidth >= 560;
    state.horizontalSplit = resolveHorizontalSplit();
    saveSettings();
    applyLayout();
  });

  els.settingToolbarLabels.addEventListener('change', () => {
    state.showToolbarLabels = els.settingToolbarLabels.checked;
    saveSettings();
    syncSettingsControls();
  });

  els.settingWrapLines.addEventListener('change', () => {
    state.wrapLines = els.settingWrapLines.checked;
    saveSettings();
    if (state.preview) renderPreview();
  });

  els.settingMdEditMode.addEventListener('change', () => {
    state.mdWysiwyg = els.settingMdEditMode.value === 'wysiwyg';
    saveSettings();
    if (state.preview?.data?.kind === 'markdown' && state.isEditing) {
      renderPreview();
    }
  });

  els.btnCheckUpdate.addEventListener('click', () => checkPluginUpdate({ silent: false }));
  els.btnApplyUpdate.addEventListener('click', () => applyPluginUpdate());
  els.settingAutoCheckUpdate.addEventListener('change', () => {
    state.autoCheckUpdate = els.settingAutoCheckUpdate.checked;
    saveSettings();
  });
  els.settingAutoInstallUpdate.addEventListener('change', () => {
    state.autoInstallUpdate = els.settingAutoInstallUpdate.checked;
    saveSettings();
  });

  els.btnMaximizePreview.addEventListener('click', () => {
    state.previewMaximized = !state.previewMaximized;
    applyLayout();
  });

  window.addEventListener('resize', () => {
    if (state.layoutMode !== 'auto') return;
    const wide = window.innerWidth >= 560;
    if (wide !== state.lastAutoWide) {
      state.lastAutoWide = wide;
      if (wide !== state.horizontalSplit) {
        state.horizontalSplit = wide;
        applyLayout();
      }
    }
  });

  els.btnPathBar.addEventListener('click', () => {
    els.manualBar.hidden = !els.manualBar.hidden;
    if (!els.manualBar.hidden) {
      if (state.roots[0]) els.manualPathInput.value = state.roots[0].path;
      els.manualPathInput.focus();
      els.manualPathInput.select();
    }
  });

  els.manualPathGo.addEventListener('click', () => openManualRoot(els.manualPathInput.value));
  els.manualPathInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') openManualRoot(els.manualPathInput.value);
    else if (e.key === 'Escape') els.manualBar.hidden = true;
  });

  els.manualPathReset.addEventListener('click', async () => {
    const convId = state.conversationId || getActiveConversationId();
    if (convId && state.pinnedPath) {
      try {
        await apiPost('/api/conversation-pin/clear', { conversationId: convId });
      } catch {}
      state.pinnedPath = '';
    }
    state.manualOverride = false;
    els.manualPathReset.hidden = true;
    els.manualBar.hidden = true;
    await bootstrapWorkspaces({ skipPin: true });
    showToast('已恢复跟随当前工作区');
  });

  // Preview header controls
  els.btnEditFile.addEventListener('click', toggleEditMode);
  els.btnSaveFile.addEventListener('click', () => saveCurrentFile());
  els.btnMdEditMode.addEventListener('click', () => {
    state.mdWysiwyg = !state.mdWysiwyg;
    renderPreview();
  });

  els.btnMdMode.addEventListener('click', () => {
    state.mdRendered = !state.mdRendered;
    renderPreview();
  });

  els.btnWrapMode.addEventListener('click', () => {
    state.wrapLines = !state.wrapLines;
    renderPreview();
  });

  els.btnCopyPreview.addEventListener('click', () => {
    const content = state.isEditing ? state.editorDraft : state.preview?.data?.content;
    if (content != null) {
      copyText(content, '文件内容');
    }
  });

  els.btnOpenTab.addEventListener('click', () => {
    if (state.preview?.data) {
      openInAntigravity(state.preview.data.uri, state.preview.data.name);
    }
  });

  els.btnOpenExt.addEventListener('click', () => {
    if (state.preview) {
      openExternal(state.preview.rootPath, state.preview.relPath, state.preview.data?.name);
    }
  });

  els.btnClosePreview.addEventListener('click', () => closePreview(false));

  // Context menu dismissal
  window.addEventListener('click', hideContextMenu);
  window.addEventListener('blur', hideContextMenu);
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      hideContextMenu();
      if (!els.modalBackdrop.hidden) closeModal();
    }
  });

  // Modal controls
  els.modalCancel.addEventListener('click', closeModal);
  els.modalBackdrop.addEventListener('click', (e) => {
    if (e.target === els.modalBackdrop) closeModal();
  });

  const submitModal = async () => {
    const val = els.modalInput.value.trim();
    if (!val) {
      els.modalError.textContent = '名称不能为空';
      els.modalError.hidden = false;
      return;
    }
    try {
      els.modalError.hidden = true;
      const fn = state.modalSubmit;
      if (fn) await fn(val);
      closeModal();
    } catch (err) {
      els.modalError.textContent = err.message || '操作失败';
      els.modalError.hidden = false;
    }
  };
  els.modalConfirm.addEventListener('click', submitModal);
  els.modalInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') submitModal();
  });

  // Instant re-check when panel regains visibility/focus
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') pollWatchVersions();
  });
  window.addEventListener('focus', () => pollWatchVersions());
}

/* ==================== Bootstrap ==================== */
async function bootstrapWorkspaces({ skipPin = false } = {}) {
  state.conversationId = getActiveConversationId();

  // Load recent workspaces right away so empty state is useful
  try {
    const rec = await apiPost('/api/recent', {}, { timeoutMs: 2500 });
    state.recent = rec.recent || [];
  } catch {}

  let hostUris = [];
  if (window.sidecar?.getWorkspaceUris) {
    // Wait up to 700ms for host push; fall back to conversation metadata if host doesn't push.
    hostUris = await Promise.race([
      window.sidecar.getWorkspaceUris().catch(() => []),
      new Promise((resolve) => setTimeout(() => resolve([]), 700)),
    ]);
  }

  // Fallback via conversation metadata when host didn't push workspace URIs
  if (hostUris.length === 0 && state.conversationId) {
    try {
      const resolved = await apiPost('/api/resolve-workspace', { conversationId: state.conversationId }, { timeoutMs: 3500 });
      state.recent = resolved.recent || state.recent;
      if (Array.isArray(resolved.workspaces) && resolved.workspaces.length > 0) {
        hostUris = resolved.workspaces.map((w) => w.uri);
      }
    } catch {}
  }

  state.hostRootPaths = hostUris.map((u) => normalizePathForCompare(u)).filter(Boolean);

  // Restore conversation-pinned workspace if available
  if (!skipPin && state.conversationId) {
    try {
      const pinRes = await apiPost('/api/conversation-pin/get', { conversationId: state.conversationId }, { timeoutMs: 2500 });
      if (pinRes?.pin?.uri) {
        state.pinnedPath = pinRes.pin.path;
        state.manualOverride = true;
        els.manualPathReset.hidden = false;
        await setWorkspacesFromUris([pinRes.pin.uri], { fromManual: true });
        return;
      }
      if (pinRes?.stalePath) {
        state.pinnedPath = '';
        showToast('此前锁定的目录已不存在，已恢复默认工作区');
      }
    } catch {}
  }

  if (hostUris.length > 0) {
    await setWorkspacesFromUris(hostUris);
    return;
  }

  updatePinButton();
  renderTree();
  updateStatus();
}

async function init() {
  try {
    loadSettings();
    state.lastAutoWide = window.innerWidth >= 560;
    state.horizontalSplit = resolveHorizontalSplit();
    syncSettingsControls();
    wireEvents();
    wireDrawerEvents();
    initSplitter();
    initDrawerSplitter();
    initKeyboard();
    applyLayout();

    // Subscribe to live host workspace switches
    if (window.sidecar?.onWorkspaceChange) {
      window.sidecar.onWorkspaceChange((uris) => {
        const cleanUris = Array.isArray(uris) ? uris.filter((u) => typeof u === 'string' && u.trim()) : [];
        state.hostRootPaths = cleanUris.map((u) => normalizePathForCompare(u)).filter(Boolean);
        if (!state.manualOverride) {
          setWorkspacesFromUris(cleanUris);
        } else {
          updatePinButton();
        }
      });
    }

    await bootstrapWorkspaces();
    await refreshDrawerData();
    loadUpdateMeta();
    if (state.autoCheckUpdate) {
      setTimeout(() => checkPluginUpdate({ silent: true }), 2500);
    }
    setInterval(pollWatchVersions, 1400);
    setInterval(() => {
      if (document.visibilityState === 'visible' && !state.drawerCollapsed && state.drawerTab === 'turnFiles') {
        refreshTurnFiles();
      }
    }, 3000);
  } catch (err) {
    els.statusText.textContent = `初始化失败: ${err?.message || err}`;
    els.treeContent.innerHTML = `<div class="empty-state"><div class="empty-state-title">初始化失败</div><div class="empty-state-desc">${escapeHtml(err?.message || String(err))}</div></div>`;
  }
}

/* ==================== Bottom Drawer (Git + 本轮文件) ==================== */
function formatRelativeTime(ms) {
  if (!ms) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return '刚刚';
  const min = Math.floor(diffSec / 60);
  if (min < 60) return `${min} 分钟前`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr} 小时前`;
  const day = Math.floor(hr / 24);
  if (day === 1) return '昨天';
  if (day < 30) return `${day} 天前`;
  return formatTime(ms).split(' ')[0];
}

function initDrawerSplitter() {
  let dragging = false;
  let startY = 0;
  let startHeight = 0;

  els.drawerSplitter.addEventListener('mousedown', (e) => {
    if (state.drawerCollapsed) {
      setDrawerCollapsed(false);
    }
    dragging = true;
    startY = e.clientY;
    startHeight = els.bottomDrawer.getBoundingClientRect().height;
    els.drawerSplitter.classList.add('dragging');
    document.body.style.cursor = 'row-resize';
    e.preventDefault();
  });

  window.addEventListener('mousemove', (e) => {
    if (!dragging) return;
    const horiz = els.splitContainer.classList.contains('is-horizontal');
    const hasPreview = !els.previewPane.hidden;
    const total = (!horiz && !hasPreview)
      ? els.splitContainer.getBoundingClientRect().height
      : els.rightCol.getBoundingClientRect().height;
    const delta = startY - e.clientY;
    const next = Math.min(Math.max(startHeight + delta, 120), Math.max(180, total - 110));
    if (!horiz && !hasPreview) {
      els.rightCol.style.flex = `0 0 ${Math.round(next)}px`;
    } else {
      els.bottomDrawer.style.flex = `0 0 ${Math.round(next)}px`;
    }
  });

  window.addEventListener('mouseup', () => {
    if (!dragging) return;
    dragging = false;
    els.drawerSplitter.classList.remove('dragging');
    document.body.style.cursor = '';
  });
}

function setDrawerCollapsed(collapsed) {
  state.drawerCollapsed = Boolean(collapsed);
  els.bottomDrawer.classList.toggle('collapsed', state.drawerCollapsed);
  els.drawerSplitter.hidden = state.drawerCollapsed;
  applyLayout();
}

function setDrawerTab(tab) {
  state.drawerTab = tab;
  const isGit = tab === 'git';
  els.tabGit.classList.toggle('active', isGit);
  els.tabGit.setAttribute('aria-selected', String(isGit));
  els.tabTurnFiles.classList.toggle('active', !isGit);
  els.tabTurnFiles.setAttribute('aria-selected', String(!isGit));
  els.panelGit.hidden = !isGit;
  els.panelTurnFiles.hidden = isGit;
  if (state.drawerCollapsed) setDrawerCollapsed(false);
  refreshDrawerData();
}

async function refreshDrawerData({ spin = false } = {}) {
  if (spin) els.btnDrawerRefresh.classList.add('spinning');
  try {
    await Promise.all([refreshGit(), refreshTurnFiles()]);
  } finally {
    if (spin) setTimeout(() => els.btnDrawerRefresh.classList.remove('spinning'), 280);
  }
}

async function refreshGit() {
  const root = state.roots[0];
  let nextData = null;
  if (root) {
    try {
      nextData = await apiPost('/api/git/overview', {
        rootPath: root.path,
        branch: state.gitBranchFilter,
        limit: 60,
      });
    } catch (err) {
      nextData = { isGitRepo: false, error: err.message };
    }
  }
  const nextJson = JSON.stringify(nextData);
  const changed = nextJson !== state._lastGitDataJson;
  if (!changed && els.gitGraphList.dataset.rendered === '1') {
    if (state.expandedChangePath && nextData?.isGitRepo) {
      const activeItem = (nextData.changes || []).find((c) => c.path === state.expandedChangePath);
      if (activeItem) loadWorkingDiff(nextData.rootPath, activeItem);
    }
    return;
  }
  state._lastGitDataJson = nextJson;
  state.gitData = nextData;
  if (changed) {
    state.changeDiffCache.clear();
  }
  renderGit();

  // Keep expanded working-tree diff fresh after file edits or stage/unstage
  if (changed && state.expandedChangePath && nextData?.isGitRepo) {
    const activeItem = (nextData.changes || []).find((c) => c.path === state.expandedChangePath);
    if (!activeItem) {
      state.expandedChangePath = '';
      renderGit();
    } else {
      loadWorkingDiff(nextData.rootPath, activeItem);
    }
  }
}

async function loadWorkingDiff(rootPath, item) {
  const pathKey = item.path;
  const prevJson = JSON.stringify(state.changeDiffCache.get(pathKey) || null);
  let nextDiff;
  try {
    nextDiff = await apiPost('/api/git/working-diff', {
      rootPath,
      relPath: item.path,
      staged: Boolean(item.staged),
      untracked: Boolean(item.isUntracked),
    });
  } catch (err) {
    nextDiff = { error: err.message };
  }
  const nextJson = JSON.stringify(nextDiff);
  state.changeDiffCache.set(pathKey, nextDiff);
  if (state.expandedChangePath === pathKey && nextJson !== prevJson) {
    renderGit();
  }
}

function renderGitRowStatsHtml(item) {
  if (!item?.hasStat) return '';
  if (item.isBinary) {
    return '<span class="git-row-stats"><span class="git-stat-bin">bin</span></span>';
  }
  const add = Number(item.added) || 0;
  const del = Number(item.removed) || 0;
  if (add === 0 && del === 0) return '';
  const parts = [];
  if (add > 0) parts.push(`<span class="git-stat-add">+${add}</span>`);
  if (del > 0) parts.push(`<span class="git-stat-del">−${del}</span>`);
  return `<span class="git-row-stats">${parts.join('')}</span>`;
}

function renderGit() {
  const panelScrollTop = els.panelGit.scrollTop;
  const prevDiffScroll = els.gitGraphList.querySelector('.git-diff-scroll');
  const prevDiffKey = state.expandedCommitFileKey;
  const prevDiffScrollTop = prevDiffScroll ? prevDiffScroll.scrollTop : 0;
  const prevDiffScrollLeft = prevDiffScroll ? prevDiffScroll.scrollLeft : 0;
  const prevChangeDiffScroll = els.gitChangesList.querySelector('.git-diff-scroll');
  const prevChangePath = state.expandedChangePath;
  const prevChangeScrollTop = prevChangeDiffScroll ? prevChangeDiffScroll.scrollTop : 0;
  const prevChangeScrollLeft = prevChangeDiffScroll ? prevChangeDiffScroll.scrollLeft : 0;

  const d = state.gitData;
  if (!d || !d.isGitRepo) {
    els.gitChangesBadge.hidden = true;
    els.gitChangesCount.textContent = '0';
    els.gitCommitInput.placeholder = '当前目录不是 Git 仓库';
    els.gitCommitInput.disabled = true;
    els.btnGitCommit.disabled = true;
    els.gitChangesList.innerHTML = `<div class="drawer-empty">${state.roots.length ? '当前工作区未初始化 Git 仓库' : '未绑定工作区'}</div>`;
    els.gitGraphList.innerHTML = '';
    els.gitGraphList.dataset.rendered = '1';
    els.gitBranchLabel.textContent = '';
    return;
  }

  els.gitCommitInput.disabled = false;
  els.btnGitCommit.disabled = false;
  els.gitCommitInput.placeholder = `Message (Ctrl+Enter to commit on "${d.branch}")`;
  els.gitBranchLabel.textContent = `⎇ ${d.branch}${d.dirty ? '*' : ''}`;

  const changes = d.changes || [];
  els.gitChangesCount.textContent = String(changes.length);
  els.gitChangesBadge.textContent = String(changes.length);
  els.gitChangesBadge.hidden = changes.length === 0;

  // Populate branch filter select while preserving selection
  const currentOpt = state.gitBranchFilter;
  const opts = ['<option value="__all__">所有分支</option>'];
  for (const br of d.branches || []) {
    opts.push(`<option value="${escapeHtml(br)}">${escapeHtml(br)}</option>`);
  }
  els.gitBranchSelect.innerHTML = opts.join('');
  els.gitBranchSelect.value = d.branches?.includes(currentOpt) ? currentOpt : '__all__';

  // Render changes
  els.gitChangesList.hidden = !state.gitChangesOpen;
  if (changes.length === 0) {
    els.gitChangesList.innerHTML = '<div class="drawer-empty">工作区干净，暂无未提交更改</div>';
  } else {
    const frag = document.createDocumentFragment();
    for (const item of changes) {
      const isDiffOpen = state.expandedChangePath === item.path;
      const row = document.createElement('div');
      row.className = `git-change-row${isDiffOpen ? ' active-diff' : ''}`;
      row.title = `${item.path}\n单击在 Git 栏查看 Diff · 双击打开文件`;
      row.innerHTML = `
        <span class="git-change-icon">${fileSvg(item.name, item.name.includes('.') ? '.' + item.name.split('.').pop() : '').replace(/width="20" height="20"/g, 'width="15" height="15"')}</span>
        <span class="git-change-name">${escapeHtml(item.name)}</span>
        <span class="git-change-dir">${escapeHtml(item.dir)}</span>
        <span class="git-change-actions"></span>
        ${renderGitRowStatsHtml(item)}
        <span class="git-status-badge git-status-${escapeHtml(item.code)}">${escapeHtml(item.code)}</span>
      `;
      const actWrap = row.querySelector('.git-change-actions');
      const stageBtn = document.createElement('button');
      stageBtn.type = 'button';
      stageBtn.className = 'row-action-btn';
      stageBtn.title = item.staged && !item.unstaged ? '取消暂存' : '暂存更改';
      stageBtn.textContent = item.staged && !item.unstaged ? '−' : '+';
      stageBtn.addEventListener('click', async (e) => {
        e.stopPropagation();
        try {
          await apiPost(item.staged && !item.unstaged ? '/api/git/unstage' : '/api/git/stage', {
            rootPath: d.rootPath,
            relPath: item.path,
          });
          await refreshGit();
        } catch (err) {
          showToast(err.message);
        }
      });
      actWrap.appendChild(stageBtn);

      row.addEventListener('click', async () => {
        if (state.expandedChangePath === item.path) {
          state.expandedChangePath = '';
          renderGit();
          return;
        }
        state.expandedChangePath = item.path;
        renderGit();
        await loadWorkingDiff(d.rootPath, item);
      });
      row.addEventListener('dblclick', () => {
        if (item.code !== 'D') openInAntigravity(item.uri, item.name);
      });
      frag.appendChild(row);

      if (isDiffOpen) {
        frag.appendChild(
          buildInlineDiffElement(d.rootPath, item, state.changeDiffCache.get(item.path), () => {
            state.expandedChangePath = '';
            renderGit();
          })
        );
      }
    }
    els.gitChangesList.replaceChildren(frag);
  }

  // Render commit graph
  els.gitGraphList.hidden = !state.gitGraphOpen;
  const commits = d.commits || [];
  if (commits.length === 0) {
    els.gitGraphList.innerHTML = '<div class="drawer-empty">暂无提交记录</div>';
  } else {
    const frag = document.createDocumentFragment();
    for (const c of commits) {
      const row = document.createElement('div');
      row.className = 'git-commit-row';
      row.title = `${c.shortHash} · ${c.author} · ${c.relativeTime}\n${c.subject}`;

      const rail = document.createElement('span');
      rail.className = 'git-rail-line';
      const dot = document.createElement('span');
      dot.className = 'git-rail-dot';
      row.appendChild(rail);
      row.appendChild(dot);

      for (const rf of c.refs || []) {
        const pill = document.createElement('span');
        pill.className = 'git-ref-pill';
        pill.textContent = rf.isHead ? `✓ ⎇ ${rf.name}` : rf.name;
        row.appendChild(pill);
      }

      const msg = document.createElement('span');
      msg.className = 'git-commit-msg';
      msg.textContent = c.subject;
      row.appendChild(msg);

      row.addEventListener('click', async () => {
        if (state.expandedCommitHash === c.hash) {
          state.expandedCommitHash = '';
          renderGit();
          return;
        }
        state.expandedCommitHash = c.hash;
        if (!state.commitFilesCache.has(c.hash)) {
          try {
            const res = await apiPost('/api/git/commit-files', { rootPath: d.rootPath, hash: c.hash });
            state.commitFilesCache.set(c.hash, res.files || []);
          } catch {
            state.commitFilesCache.set(c.hash, []);
          }
        }
        renderGit();
      });

      frag.appendChild(row);

      if (state.expandedCommitHash === c.hash) {
        const files = state.commitFilesCache.get(c.hash) || [];
        const box = document.createElement('div');
        box.className = 'git-commit-files';
        if (files.length === 0) {
          box.innerHTML = '<div class="drawer-empty" style="padding:4px">无文件变更详情</div>';
        } else {
          for (const f of files) {
            const diffKey = `${c.hash}\0${f.path}`;
            const isDiffOpen = state.expandedCommitFileKey === diffKey;
            const fRow = document.createElement('div');
            fRow.className = `git-change-row${isDiffOpen ? ' active-diff' : ''}`;
            fRow.title = '单击在 Git 栏查看 Diff · 双击打开文件';
            fRow.innerHTML = `
              <span class="git-change-name">${escapeHtml(f.name)}</span>
              <span class="git-change-dir">${escapeHtml(f.path)}</span>
              ${renderGitRowStatsHtml(f)}
              <span class="git-status-badge git-status-${escapeHtml(f.code)}">${escapeHtml(f.code)}</span>
            `;
            fRow.addEventListener('click', async () => {
              if (state.expandedCommitFileKey === diffKey) {
                state.expandedCommitFileKey = '';
                renderGit();
                return;
              }
              state.expandedCommitFileKey = diffKey;
              if (!state.commitDiffCache.has(diffKey)) {
                renderGit();
                try {
                  const diffRes = await apiPost('/api/git/commit-diff', {
                    rootPath: d.rootPath,
                    hash: c.hash,
                    relPath: f.path,
                  });
                  state.commitDiffCache.set(diffKey, diffRes);
                } catch (err) {
                  state.commitDiffCache.set(diffKey, { error: err.message });
                }
              }
              renderGit();
            });
            fRow.addEventListener('dblclick', () => openInAntigravity(f.uri, f.name));
            box.appendChild(fRow);

            if (isDiffOpen) {
              box.appendChild(buildInlineDiffElement(d.rootPath, f, state.commitDiffCache.get(diffKey)));
            }
          }
        }
        frag.appendChild(box);
      }
    }
    els.gitGraphList.replaceChildren(frag);
  }
  els.gitGraphList.dataset.rendered = '1';
  if (prevChangePath && state.expandedChangePath === prevChangePath) {
    const nextChangeScroll = els.gitChangesList.querySelector('.git-diff-scroll');
    if (nextChangeScroll) {
      nextChangeScroll.scrollTop = prevChangeScrollTop;
      nextChangeScroll.scrollLeft = prevChangeScrollLeft;
    }
  }
  if (prevDiffKey && state.expandedCommitFileKey === prevDiffKey) {
    const nextDiffScroll = els.gitGraphList.querySelector('.git-diff-scroll');
    if (nextDiffScroll) {
      nextDiffScroll.scrollTop = prevDiffScrollTop;
      nextDiffScroll.scrollLeft = prevDiffScrollLeft;
    }
  }
  els.panelGit.scrollTop = panelScrollTop;
}

function buildInlineDiffElement(rootPath, file, diffData, onClose) {
  const wrap = document.createElement('div');
  wrap.className = 'git-inline-diff';

  const head = document.createElement('div');
  head.className = 'git-diff-head';

  const stats = document.createElement('span');
  stats.className = 'git-diff-stats';
  if (!diffData) {
    stats.textContent = '正在加载 Diff…';
  } else if (diffData.error) {
    stats.textContent = '加载失败';
  } else if (diffData.isBinary) {
    stats.textContent = '二进制文件';
  } else {
    stats.innerHTML = `<span class="git-stat-add">+${diffData.added || 0}</span><span class="git-stat-del">−${diffData.removed || 0}</span>`;
  }
  head.appendChild(stats);

  const acts = document.createElement('span');
  acts.className = 'git-diff-actions';
  if (file.code !== 'D') {
    const previewBtn = document.createElement('button');
    previewBtn.type = 'button';
    previewBtn.className = 'git-diff-mini-btn';
    previewBtn.textContent = '预览全文';
    previewBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      openPreview(rootPath, file.path);
    });
    acts.appendChild(previewBtn);
  }
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'git-diff-mini-btn';
  closeBtn.textContent = '收起';
  closeBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (onClose) onClose();
    else {
      state.expandedCommitFileKey = '';
      renderGit();
    }
  });
  acts.appendChild(closeBtn);
  head.appendChild(acts);
  wrap.appendChild(head);

  if (!diffData) {
    return wrap;
  }
  if (diffData.error) {
    const msg = document.createElement('div');
    msg.className = 'drawer-empty';
    msg.textContent = diffData.error;
    wrap.appendChild(msg);
    return wrap;
  }
  if (diffData.isBinary) {
    const msg = document.createElement('div');
    msg.className = 'drawer-empty';
    msg.textContent = '该文件为二进制格式，无法展示文本 Diff';
    wrap.appendChild(msg);
    return wrap;
  }
  const lines = diffData.lines || [];
  if (lines.length === 0) {
    const msg = document.createElement('div');
    msg.className = 'drawer-empty';
    msg.textContent = '无文本内容差异';
    wrap.appendChild(msg);
    return wrap;
  }

  const scroll = document.createElement('div');
  scroll.className = 'git-diff-scroll';
  const table = document.createElement('table');
  table.className = 'git-diff-table';
  const tbody = document.createElement('tbody');
  const frag = document.createDocumentFragment();

  for (const ln of lines) {
    const tr = document.createElement('tr');
    tr.className = `git-diff-row ${ln.type}`;
    if (ln.type === 'hunk') {
      const td = document.createElement('td');
      td.colSpan = 4;
      td.className = 'git-diff-code';
      td.textContent = ln.text;
      tr.appendChild(td);
    } else {
      const tdOld = document.createElement('td');
      tdOld.className = 'git-diff-ln';
      tdOld.textContent = ln.oldLn === '' ? '' : String(ln.oldLn);

      const tdNew = document.createElement('td');
      tdNew.className = 'git-diff-ln';
      tdNew.textContent = ln.newLn === '' ? '' : String(ln.newLn);

      const tdSign = document.createElement('td');
      tdSign.className = 'git-diff-sign';
      tdSign.textContent = ln.type === 'add' ? '+' : ln.type === 'del' ? '−' : ' ';

      const tdCode = document.createElement('td');
      tdCode.className = 'git-diff-code';
      tdCode.textContent = ln.text || ' ';

      tr.appendChild(tdOld);
      tr.appendChild(tdNew);
      tr.appendChild(tdSign);
      tr.appendChild(tdCode);
    }
    frag.appendChild(tr);
  }
  tbody.appendChild(frag);
  table.appendChild(tbody);
  scroll.appendChild(table);
  if (diffData.truncated) {
    const note = document.createElement('div');
    note.className = 'drawer-empty';
    note.textContent = 'Diff 较长，已截断显示前 800 行';
    scroll.appendChild(note);
  }
  wrap.appendChild(scroll);
  return wrap;
}

async function submitGitCommit() {
  const d = state.gitData;
  if (!d?.isGitRepo) return;
  const msg = els.gitCommitInput.value.trim();
  if (!msg) return showToast('请输入提交信息');
  try {
    await apiPost('/api/git/commit', { rootPath: d.rootPath, message: msg, stageAll: true });
    els.gitCommitInput.value = '';
    showToast('提交成功');
    await refreshExpandedDirs({ spin: false });
  } catch (err) {
    showToast(`提交失败: ${err.message}`);
  }
}

async function refreshTurnFiles() {
  const convId = window.sidecar?.conversationId || urlParams.get('conversationId') || '';
  if (!convId) {
    state.turnFilesData = { available: false, counts: { all: 0, write: 0, edit: 0, read: 0 }, items: [] };
    renderTurnFiles();
    return;
  }
  try {
    state.turnFilesData = await apiPost('/api/turn-files', { conversationId: convId, limit: 200 });
  } catch {
    state.turnFilesData = { available: false, counts: { all: 0, write: 0, edit: 0, read: 0 }, items: [] };
  }
  renderTurnFiles();
}

function renderTurnFiles() {
  const data = state.turnFilesData || { counts: { all: 0, write: 0, edit: 0, read: 0 }, items: [] };
  const counts = data.counts || { all: 0, write: 0, edit: 0, read: 0 };
  els.tfCountAll.textContent = String(counts.all);
  els.tfCountWrite.textContent = String(counts.write);
  els.tfCountEdit.textContent = String(counts.edit);
  els.tfCountRead.textContent = String(counts.read);
  els.turnFilesBadge.textContent = String(counts.all);
  els.turnFilesBadge.hidden = counts.all === 0;

  const filtered = (data.items || []).filter((item) => state.tfFilter === 'all' || item.action === state.tfFilter);
  if (filtered.length === 0) {
    els.tfList.innerHTML = `<div class="drawer-empty">${data.available ? '暂无匹配的文件操作记录' : '当前对话暂无文件操作记录'}</div>`;
    return;
  }

  const frag = document.createDocumentFragment();
  for (const item of filtered) {
    const row = document.createElement('div');
    row.className = 'tf-row';
    row.title = item.path;
    row.innerHTML = `
      <span class="tf-action ${escapeHtml(item.action)}">${escapeHtml(item.actionLabel)}</span>
      ${item.isError ? '<span class="tf-err-tag">出错</span>' : ''}
      <span class="tf-path">${escapeHtml(item.path)}</span>
      ${item.size != null ? `<span class="tf-size">${escapeHtml(formatSize(item.size))}</span>` : ''}
      <span class="tf-time">${escapeHtml(formatRelativeTime(item.timestampMs))}</span>
    `;
    row.addEventListener('click', () => {
      // If inside current workspace root, open inline preview; otherwise open in Antigravity tab
      const matchedRoot = state.roots.find((r) => item.path.toLowerCase().startsWith(r.path.toLowerCase()));
      if (matchedRoot) {
        const rel = item.path.slice(matchedRoot.path.length).replace(/^[\\/]+/, '').replace(/\\/g, '/');
        if (rel) {
          openPreview(matchedRoot.path, rel);
          return;
        }
      }
      openInAntigravity(item.uri, item.name);
    });
    row.addEventListener('dblclick', () => openInAntigravity(item.uri, item.name));
    frag.appendChild(row);
  }
  els.tfList.replaceChildren(frag);
}

function wireDrawerEvents() {
  els.tabGit.addEventListener('click', () => setDrawerTab('git'));
  els.tabTurnFiles.addEventListener('click', () => setDrawerTab('turnFiles'));
  els.btnDrawerToggle.addEventListener('click', () => setDrawerCollapsed(!state.drawerCollapsed));
  els.btnDrawerRefresh.addEventListener('click', () => refreshDrawerData({ spin: true }));

  els.btnGitCommit.addEventListener('click', submitGitCommit);
  els.gitCommitInput.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      submitGitCommit();
    }
  });

  els.gitChangesToggle.addEventListener('click', () => {
    state.gitChangesOpen = !state.gitChangesOpen;
    els.gitChangesToggle.querySelector('.git-sec-chev')?.classList.toggle('expanded', state.gitChangesOpen);
    els.gitChangesList.hidden = !state.gitChangesOpen;
  });

  els.gitGraphToggle.addEventListener('click', () => {
    state.gitGraphOpen = !state.gitGraphOpen;
    els.gitGraphToggle.querySelector('.git-sec-chev')?.classList.toggle('expanded', state.gitGraphOpen);
    els.gitGraphList.hidden = !state.gitGraphOpen;
  });

  els.gitBranchSelect.addEventListener('change', () => {
    state.gitBranchFilter = els.gitBranchSelect.value || '__all__';
    refreshGit();
  });

  for (const pill of document.querySelectorAll('.tf-pill')) {
    pill.addEventListener('click', () => {
      state.tfFilter = pill.dataset.tfFilter || 'all';
      for (const p of document.querySelectorAll('.tf-pill')) {
        p.classList.toggle('active', p === pill);
      }
      renderTurnFiles();
    });
  }
}

init();
})();
