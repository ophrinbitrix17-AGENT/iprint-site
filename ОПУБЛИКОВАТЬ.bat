@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo Публикация сайта iPrint...
powershell -NoProfile -ExecutionPolicy Bypass -File ".\publish.ps1"
echo.
pause
