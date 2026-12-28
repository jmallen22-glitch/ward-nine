@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed yet. Get it from https://nodejs.org then run this again.
  start https://nodejs.org
  pause
  exit /b
)
if not exist node_modules call npm install
start "" http://localhost:8080/status
echo Ward Nine is starting. Keep this window open while you play.
for /f "delims=" %%k in ('node owner-key.mjs') do if not defined OWNER_KEY set "OWNER_KEY=%%k"
echo Your owner key is in the file data\owner-key.txt. Do not share it.
node server\server.js
pause
