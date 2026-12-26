$ErrorActionPreference = "Stop"

$srcDir = Join-Path $PSScriptRoot "workspace-file-tree"
$pluginsRoot = Join-Path $env:USERPROFILE ".gemini\config\plugins"
$dstDir = Join-Path $pluginsRoot "workspace-file-tree"

if (-not (Test-Path (Join-Path $srcDir "plugin.json"))) {
  throw "未找到 $srcDir\plugin.json，请先完整解压压缩包后再运行本脚本。"
}

$nodeCmd = Get-Command node -ErrorAction SilentlyContinue
if (-not $nodeCmd) {
  Write-Warning "未检测到 node 命令，请先安装 Node.js >= 22.5（推荐 v24）后再使用。"
} else {
  Write-Host "检测到 Node.js: $(& node -v)" -ForegroundColor Cyan
}

New-Item -ItemType Directory -Force -Path $pluginsRoot | Out-Null
if (Test-Path $dstDir) {
  Write-Host "检测到已有旧版本，正在覆盖更新..." -ForegroundColor Yellow
  Remove-Item -LiteralPath $dstDir -Recurse -Force
}

Copy-Item -LiteralPath $srcDir -Destination $dstDir -Recurse -Force
Write-Host "`n安装成功！插件已安装到: $dstDir" -ForegroundColor Green
Write-Host "请打开或重启 Antigravity，在「插件」中确认开启 agy-better-sidebar，即可从右侧栏 + -> 插件 -> agy-better-sidebar 打开。" -ForegroundColor Green
