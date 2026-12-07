@echo off
chcp 65001 >nul
cd /d "%~dp0"
set ELECTRON_RUN_AS_NODE=
if not exist "apps\desktop\dist-electron\main.cjs" (
  echo 首次启动，正在构建「早点睡觉」...
  call npm run build
)
start "" /b npm start
