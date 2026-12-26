@echo off
cd /d "%~dp0"
"%~dp0backend\.venv\Scripts\python.exe" "%~dp0launcher.py" --data-dir "%~dp0backend" %*
if errorlevel 1 pause
