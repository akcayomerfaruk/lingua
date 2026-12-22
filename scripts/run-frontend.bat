@echo off
setlocal
chcp 65001 >nul
title Lingua Frontend
cd /d "%~dp0..\frontend"
echo ==============================================
echo   LINGUA FRONTEND - Port 5173
echo ==============================================
rem Calling node directly prevents npm/cmd from replacing the window title.
node node_modules\vite\bin\vite.js --mode java --host 127.0.0.1 --port 5173 --strictPort
echo.
echo Frontend durdu.
pause
