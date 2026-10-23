@echo off
title Lingua
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\start-lingua.ps1"
if errorlevel 1 pause
