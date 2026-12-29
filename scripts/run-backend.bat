@echo off
setlocal
chcp 65001 >nul
title Vocafolio Backend
cd /d "%~dp0..\backend"
echo ==============================================
echo   VOCAFOLIO BACKEND - Port 8020
echo ==============================================
call .\mvnw.cmd -q spring-boot:run
echo.
echo Backend durdu.
pause
