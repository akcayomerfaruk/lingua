@echo off
setlocal
chcp 65001 >nul
title Lingua Backend
cd /d "%~dp0..\backend"
echo ==============================================
echo   LINGUA BACKEND - Port 8010
 echo ==============================================
.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8010 --no-use-colors
echo.
echo Backend durdu.
pause
