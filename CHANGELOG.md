# 更新日志 (Changelog)

本项目遵循 [Semantic Versioning](https://semver.org/lang/zh-CN/) 语义化版本规范与 [Conventional Commits](https://www.conventionalcommits.org/zh-hans/) 提交规范。

## [1.0.0] - 2026-12-02

`workspace-file-tree` 首个正式发行版本，提供完整的 Antigravity 侧栏工作区文件管理、代码高亮预览、Markdown 所见即所得编辑、Git 管理与本轮文件追踪能力。

### 新增 (Added)

- **工作区文件树浏览器**：
  - 自动跟随当前对话工作区（支持多根目录），并提供手动目录切换与最近浏览记录。
  - 支持单子目录链条自动压缩、点文件与 `.gitignore` 规则识别淡化、全局文件名搜索与键盘导航（方向键、`Enter`、`Space`、`F2`）。
  - 基于 `fs.watch` 递归监听目录变更并自动局部刷新，保留已展开节点与滚动位置。
  - 支持右键菜单与快捷按钮：新建文件/文件夹、重命名、复制相对/绝对路径、发送文件路径到当前对话、跳转到 Antigravity 原生侧栏文件标签、系统默认程序打开与资源管理器定位。
- **代码高亮与增强预览**：
  - 内置零依赖多语言代码高亮模块（`highlighter.js`），支持 JS/TS、Python、JSON、HTML/XML、CSS、Shell/PowerShell、YAML/TOML、Markdown 源码及 C/C++/Java/Go/Rust/SQL 等语法着色与明暗双主题自适应。
  - 增强 Markdown 渲染，支持 `h1`–`h6` 标题、带语言标识与语法高亮的围栏代码块、任务清单、表格、多行引用以及工作区相对路径图片预览。
- **在线编辑与 Markdown 所见即所得**：
  - 新增 `POST /api/save` 保存接口，支持工作区路径安全校验与基于修改时间的外部冲突检测（`409` 提示及强制覆盖选项）。
  - 支持文本/代码文件在线编辑（`Tab` 缩进、`Ctrl+S` 保存、未保存提示与离开确认）。
  - 新增 Markdown 所见即所得富文本编辑器（`md_wysiwyg.js`），提供排版工具栏、复选框实时勾选、`# ` / `## ` / `### ` / `> ` / `- ` / `1. ` 快捷输入及纯文本模式双向无损切换。
- **底部可折叠拖拽叠层（Git 与本轮文件）**：
  - 新增 **Git 面板**：支持更改列表查看、单文件暂存/取消暂存、`Ctrl+Enter` 提交、分支筛选与可视化提交图。
  - 新增 **本轮文件面板**：只读解析当前对话本地工具调用记录，支持按 `全部 / 写入 / 编辑 / 读取` 过滤并快速定位文件。
- **视觉与插件体验**：
  - 提供透明背景矢量插件图标（`assets/logo.svg`）。
  - 为常见文件后缀绘制专属可辨识 SVG 图标（Markdown `M↓`、JSON `{ }`、`JS`/`TS`、Python、HTML/CSS、图片、PDF、Word、Shell、YAML 等）。
  - 双行分组顶部工具栏与预览头部布局，适配窄侧栏视图。
