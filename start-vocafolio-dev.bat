@echo off
title Vocafolio
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\start-vocafolio.ps1" -Dev
if errorlevel 1 pause
