@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo 正在启动本地服务...
where node >nul 2>nul
if errorlevel 1 (
  echo 没找到 Node.js，直接双击 index.html 也能用。
  start "" "index.html"
  pause
  exit /b
)
start "" "http://127.0.0.1:8848"
node server.js
pause
