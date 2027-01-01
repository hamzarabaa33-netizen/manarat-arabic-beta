@echo off
setlocal
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\check-requirements-10.ps1"
if errorlevel 1 (pause & exit /b 1)
if /I "%~1"=="--ai" goto withai
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\serve-local.ps1" -NoAI
goto finished
:withai
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\serve-local.ps1"
:finished
if errorlevel 1 pause
