@echo off
rem Start moshaver on localhost so browser microphone access is permitted.
cd /d "%~dp0"
where python >nul 2>nul
if not errorlevel 1 (
  start "Moshaver local server" /min python "%~dp0serve_local.py"
  exit /b
)
where py >nul 2>nul
if not errorlevel 1 (
  start "Moshaver local server" /min py -3 "%~dp0serve_local.py"
  exit /b
)
echo Python 3 is required for the local microphone. Opening the app as a file instead;
echo speech recognition will remain unavailable until you install Python 3 or use HTTPS/localhost.
start "" "%~dp0index.html"
pause
