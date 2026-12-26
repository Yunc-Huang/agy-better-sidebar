<p align="center">
  <img src="assets/logo.svg" alt="agy-better-sidebar logo" width="64" height="64" />
</p>

<h1 align="center">agy-better-sidebar</h1>

<p align="center">
  <strong>为 Antigravity 带来更好的侧边栏体验</strong><br/>
  不用反复切出对话窗口：看目录、预览高亮代码、所见即所得改 Markdown、查看 Git 提交图与 Diff、追踪 AI 本轮改动，一站搞定。
</p>

<p align="center">
  <a href="#为什么选择-agy-better-sidebar">优点与特色</a> ·
  <a href="#核心特色与使用场景">功能演示</a> ·
  <a href="#1-分钟快速安装">快速安装</a> ·
  <a href="#常用操作速查">快捷操作</a> ·
  <a href="#常见问题">常见问题</a> ·
  <a href="https://github.com/Yunc-Huang/agy-better-sidebar/releases">下载安装包</a>
</p>

<p align="center">
  <img src="assets/screenshots/01-horizontal-code-preview.png" alt="宽屏左右分栏与多语言代码高亮预览" width="100%" />
</p>

---

## 为什么选择 agy-better-sidebar

- **类 VS Code 侧栏体验，一站搞定**：把文件树、代码高亮与编辑、Git 暂存与 Diff 直接搬到对话旁，一边和 AI 对话一边操作项目，不必反复切出窗口。
- **开箱即用，零第三方依赖**：不需要 `npm install`，不依赖任何外部服务；下载后运行一行安装脚本就能直接用。
- **不只是只读目录树，能看更能改**：支持多语言代码高亮、图片预览、在线文本编辑（自带磁盘冲突防覆盖保护），以及**像 Typora 一样的 Markdown 所见即所得编辑**。
- **内置轻量 Git 工作台**：不用开终端，就能在侧栏查看未提交更改、单文件暂存、`Ctrl+Enter` 一键提交、看分支提交图，甚至**直接在 Git 栏展开内联代码 Diff**。
- **专为 AI 协作设计的「本轮文件」追踪**：自动汇总 AI 在当前对话里**写入 / 编辑 / 读取**过的所有文件，点一下就能复查改动。
- **自适应侧栏空间**：窄侧栏自动上下排布、打开预览时自动折叠底部面板腾空间；拉宽（`≥ 560px`）自动切换左右分栏，还支持一键全屏（`⤢`）专注阅读。

---

## 核心特色与使用场景

打开 `agy-better-sidebar` 后，它会自动跟随当前对话所属的工作区（支持多根目录）；如果想临时浏览电脑里其他目录，点右上角 **「目录」** 输入路径回车即可（会自动记住最近访问记录）。

### 1. 浏览文件、代码高亮预览与在线编辑

<p align="center">
  <img src="assets/screenshots/05-code-inline-edit.png" alt="侧栏在线编辑代码与未保存提示" width="100%" />
</p>

- **单击任意文件**：在侧栏内即时预览（代码自动带行号与多语言语法高亮，图片直接显示，二进制文件展示元信息）。
- **直接修改文件**：点击预览栏里的 **「编辑」** 即可在线改动，按 `Ctrl+S` 保存。如果文件期间被 AI 或其他编辑器改过，保存时会提醒冲突，不会误覆盖。
- **随时切换视图**：
  - 点击右上角分栏按钮可在 **左右分栏 / 上下分栏** 间切换（侧栏拉宽到 `≥ 560px` 也会自动切左右分栏）。
  - 点击预览区右上角 **`⤢`** 可一键全屏查看或编辑，再点一次恢复。
  - **双击文件** 或点击 **「打开文件」**，可直接跳转到 Antigravity 原生文件标签页。

---

### 2. 像 Typora 一样编辑 Markdown

<p align="center">
  <img src="assets/screenshots/03-markdown-wysiwyg.png" alt="Markdown 所见即所得富文本编辑" width="100%" />
</p>

- 单击 `.md` 文件会自动渲染标题、表格、任务清单、引用块、相对路径图片和带高亮的代码块。
- 点击 **「编辑」** 默认进入 **所见即所得** 模式：
  - 可用顶部排版栏设置标题、加粗、列表、任务清单、代码块和链接；
  - 也支持行首输入 `# `、`## `、`- `、`1. `、`> ` 实时转换格式，任务清单复选框可直接点击勾选；
  - 点 **「纯文本」** 可随时切回 Markdown 源码编辑，两种模式无缝互通。

---

### 3. 在侧栏直接管理 Git 与查看内联 Diff

<p align="center">
  <img src="assets/screenshots/02-tree-and-git-diff.png" alt="窄侧栏文件树、Git 更改、提交图与内联 Diff" width="440" />
</p>

- **文件树一眼看清结构**：单子目录链条自动压缩（如 `sidecars/file_tree`、`.github/workflows`），常见文件后缀带专属图标，`.gitignore` 忽略项自动淡化，目录变动实时无感刷新。
- **快速暂存与提交**：在底部 **Git** 面板中可查看所有未提交文件（`M`/`U`/`A`/`D`/`R`），支持单文件暂存或取消暂存；在输入框写好提交说明后按 **`Ctrl+Enter`** 即可一键暂存并提交。
- **提交图 + 内联代码 Diff**：支持按分支筛选提交历史；点击任意一条提交记录展开改动文件列表，再**单击文件名即可直接在 Git 栏查看带行号的红绿 Diff**，不用离开侧栏。

---

### 4. 一眼追踪 AI「本轮文件」+ 秒搜全项目

<p align="center">
  <img src="assets/screenshots/04-search-and-turn-files.png" alt="全局实时搜索与本轮文件追踪面板" width="440" />
</p>

- **本轮文件追踪**：点击底部 **「本轮文件」** 标签，自动列出当前对话中 AI 操作过的所有文件，支持按 **全部 / 写入 / 编辑 / 读取** 筛选，并显示操作时间与文件大小，点击即可立刻打开复查。
- **全局实时搜索**：在顶部搜索框输入关键词，立即跨目录匹配文件名与路径（自动跳过 `.git`、`node_modules` 等目录）。

---

## 1 分钟快速安装

**环境要求**：Antigravity Desktop + **Node.js >= 22.5**（推荐 Node 24；仅「Git 面板」需要系统已装 Git）。

### 第 1 步：下载并解压

前往 [GitHub Releases](https://github.com/Yunc-Huang/agy-better-sidebar/releases) 下载最新版本的压缩包（例如 `workspace-file-tree-v1.4.0.zip`），解压到任意临时文件夹。

### 第 2 步：运行一键安装脚本

在解压出来的文件夹中，按你的系统执行对应命令：

- **Windows（PowerShell）**：右键 `install.ps1` →「使用 PowerShell 运行」，或在终端执行：
  ```powershell
  powershell -ExecutionPolicy Bypass -File .\install.ps1
  ```
- **macOS / Linux**：在终端执行：
  ```bash
  bash ./install.sh
  ```

<details>
<summary>或者手动复制安装（点击展开）</summary>

将解压后的 `workspace-file-tree` 文件夹整体复制到 Antigravity 全局插件目录：

- **Windows**：`%USERPROFILE%\.gemini\config\plugins\workspace-file-tree`
- **macOS / Linux**：`~/.gemini/config/plugins/workspace-file-tree`

确认该目录内直接包含 `plugin.json`、`assets/`、`sidecars/`（不要多套一层 `workspace-file-tree` 文件夹）。

</details>

### 第 3 步：在 Antigravity 中打开

1. **重启 Antigravity**（确保新安装的插件被加载）。
2. 在左侧栏进入 **Customizations / 插件管理**，确认 **agy-better-sidebar** 开关已打开。
3. 回到任意对话，点击右侧栏右上角的 **`＋` → `插件` → `agy-better-sidebar`**，侧栏工作台就会出现并自动同步当前项目目录。

> 更多安装细节见 [STARTUP.md](STARTUP.md)。

---

## 常用操作速查

| 想做什么 | 怎么操作 |
| --- | --- |
| 预览文件 | **单击**文件 |
| 在 Antigravity 原生标签打开 | **双击**文件，或点预览区 **「打开文件」** |
| 新建 / 重命名 / 复制路径 / 发路径给 AI / 资源管理器定位 | **右键**任意文件或文件夹 |
| 键盘浏览目录树 | `↑` `↓` 移动，`←` `→` 折叠/展开，`Enter`/`Space` 打开，`F2` 重命名 |
| 保存正在编辑的文件 | **`Ctrl+S`**（支持磁盘外部修改冲突提示） |
| 一键暂存并提交 Git 更改 | 在 Git 输入框按 **`Ctrl+Enter`** |

---

## 常见问题

- **菜单里看不到 `agy-better-sidebar`**：请确认插件路径为 `~/.gemini/config/plugins/workspace-file-tree/plugin.json`（避免解压时多套了一层文件夹），并**重启 Antigravity**。
- **「本轮文件」面板没有数据或提示找不到 `node`**：在终端运行 `node -v`，确认 Node.js 版本为 `v22.5+`（推荐 v24）且已加入系统 `PATH`。
- **排查运行异常**：Sidecar 日志位于 `~/.gemini/antigravity/sidecar_data/agy-better-sidebar/file_tree/logs/sidecar.log`。

---

## 最近更新

### v1.4.0（2026-12-26）

- Git 更改内联 Diff 与 `+N −M` 增删统计。
- 右键子文件夹设为工作区，顶部新增后退/前进/前往上级目录导航。
- 工具栏文字标签与持久化设置面板（含自动分栏断点下调至 `560px`）。
- GitHub Releases 检查更新与自动更新（开发期热重载与 Release 包隔离）。
- Markdown 预览器支持 GitHub 常用安全 HTML 标签、页内锚点与相对文档跳转，并补充白天模式场景截图。

完整版本历史见 [CHANGELOG.md](CHANGELOG.md)。

---

## 致谢与许可证

- **致谢**：本插件的许多功能设计与交互形态参考了 [DSH-better-sidebar](https://github.com/omdsh-dev/DSH-better-sidebar)，在此向原作者致谢。
- **更新日志**：完整版本历史见 [CHANGELOG.md](CHANGELOG.md)。
- **许可证**：本项目采用 [MIT](LICENSE) 许可证。
