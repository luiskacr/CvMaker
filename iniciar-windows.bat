@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Instale Node 24 desde https://nodejs.org & pause & exit /b 1)
node scripts\start.mjs
if errorlevel 1 pause
