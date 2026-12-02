@echo off
setlocal
powershell.exe -NoLogo -NoProfile -ExecutionPolicy RemoteSigned -File "%~dp0Start-Application.ps1" -Mode Demo %*
set "appExitCode=%ERRORLEVEL%"
if not "%appExitCode%"=="0" pause
exit /b %appExitCode%
