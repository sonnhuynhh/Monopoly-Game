@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Can cai Node.js 20 tro len de mo may chu phong.
  echo Tai Node.js tai https://nodejs.org
  pause
  exit /b 1
)
echo Mo trinh duyet tai http://127.0.0.1:8787
echo Ban be cung Wi-Fi dung dia chi LAN in ben duoi.
echo Giu cua so nay mo trong khi choi. Nhan Ctrl+C de dung.
node server.cjs
pause
