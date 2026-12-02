@echo off
setlocal
cd /d "%~dp0"
set "PATH=%~dp0vendor\node;%~dp0vendor\pgsql\bin;%PATH%"
if exist "%~dp0vendor\node\node.exe" (
  set "NODE=%~dp0vendor\node\node.exe"
) else (
  set "NODE=node"
)
"%NODE%" "scripts\backup-db.mjs" %*
echo.
pause
