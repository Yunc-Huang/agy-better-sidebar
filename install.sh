#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SRC_DIR="$SCRIPT_DIR/workspace-file-tree"
PLUGINS_ROOT="$HOME/.gemini/config/plugins"
DST_DIR="$PLUGINS_ROOT/workspace-file-tree"

if [ ! -f "$SRC_DIR/plugin.json" ]; then
  echo "错误：未找到 $SRC_DIR/plugin.json，请先完整解压压缩包后再运行。" >&2
  exit 1
fi

if ! command -v node >/dev/null 2>&1; then
  echo "警告：未检测到 node 命令，请先安装 Node.js >= 22.5（推荐 v24）。" >&2
else
  echo "检测到 Node.js: $(node -v)"
fi

mkdir -p "$PLUGINS_ROOT"
rm -rf "$DST_DIR"
cp -R "$SRC_DIR" "$DST_DIR"

echo ""
echo "安装成功！插件已安装到: $DST_DIR"
echo "请打开或重启 Antigravity，在「插件」中确认开启 agy-better-sidebar，即可从右侧栏 + -> 插件 -> agy-better-sidebar 打开。"
