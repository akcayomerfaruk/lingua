@echo off
setlocal
chcp 65001 >nul
title Vocafolio Frontend
cd /d "%~dp0..\frontend"
echo ==============================================
echo   VOCAFOLIO FRONTEND - Port 5173
echo ==============================================
rem Calling node directly prevents npm/cmd from replacing the window title.
node node_modules\vite\bin\vite.js build --logLevel warn
if errorlevel 1 goto end
node node_modules\vite\bin\vite.js preview
:end
echo.
echo Frontend durdu.
pause
