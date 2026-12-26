# agy-better-sidebar (v1.3.1) 安装说明

本插件为 Antigravity 侧栏（Auxiliary Pane）插件，**零第三方依赖**，开箱即用。

---

## 环境要求

- **Antigravity Desktop**（支持 Sidecar 插件）
- **Node.js >= 22.5**（推荐 Node 24；其中「本轮文件」面板依赖 Node 内置 `node:sqlite`，其余功能在 Node 20+ 均可运行）
- **Git**（可选，仅「Git 更改与提交图」面板与 `.gitignore` 淡化需要）

---

## 安装步骤（二选一）

> 发布包由 GitHub Actions 在推送 `v*` 标签后自动构建，并发布到 [GitHub Releases](https://github.com/Yunc-Huang/agy-better-sidebar/releases)。

### 方式一：一键脚本安装（推荐）

1. 前往 [GitHub Releases](https://github.com/Yunc-Huang/agy-better-sidebar/releases) 下载最新版本压缩包（如 `workspace-file-tree-v1.3.1.zip`）并解压到任意临时目录。
2. 根据你的系统运行对应安装脚本：
   - **Windows (PowerShell)**：右键 `install.ps1` →「使用 PowerShell 运行」，或在终端执行：
     ```powershell
     powershell -ExecutionPolicy Bypass -File .\install.ps1
     ```
   - **macOS / Linux**：在解压目录终端执行：
     ```bash
     bash ./install.sh
     ```

### 方式二：手动复制安装

1. 解压压缩包，将其中的 `workspace-file-tree` 文件夹整体复制到 Antigravity 全局插件目录：
   - **Windows**：`%USERPROFILE%\.gemini\config\plugins\workspace-file-tree`
     （完整路径示例：`C:\Users\你的用户名\.gemini\config\plugins\workspace-file-tree`）
   - **macOS / Linux**：`~/.gemini/config/plugins/workspace-file-tree`
2. 确认目录内直接包含 `plugin.json`、`README.md`、`assets/`、`sidecars/`（不要多套一层目录）。

---

## 启用与使用

1. 打开 **Antigravity**（若安装前已打开，建议重启一次以确保 Sidecar 进程正常拉起）。
2. 进入左侧栏 **Customizations / 插件管理**，找到 **agy-better-sidebar** 并确认开关处于开启状态。
3. 在对话右侧栏点击右上角 **`＋` → `插件` → `agy-better-sidebar`** 即可打开面板：
   - **单击文件**：底部内联预览（支持多语言代码高亮、Markdown 渲染与图片预览）。
   - **点击「编辑」**：支持文本/代码在线编辑与 **Markdown 所见即所得编辑**（`Ctrl+S` 保存）。
   - **双击文件 / 点「打开文件」**：直接跳转到 Antigravity 原生侧栏文件标签。
   - **底部可折叠叠层**：上拉或点击切换 **Git**（更改提交 + 提交图 + 内联 Diff）与 **本轮文件**（当前对话读写记录）。

---

## 常见问题排查

- **提示 `node` 未找到或「本轮文件」无数据**：在终端执行 `node -v` 确认版本为 `v22.5+` 或 `v24+` 并已加入系统 `PATH`。
- **菜单里看不到 agy-better-sidebar**：检查 `%USERPROFILE%\.gemini\config\plugins\workspace-file-tree\plugin.json` 路径是否正确（避免套了两层 `workspace-file-tree`），并重启 Antigravity。
- **查看运行日志**：Sidecar 日志位于 `~/.gemini/antigravity/sidecar_data/workspace-file-tree/file_tree/logs/sidecar.log`。
