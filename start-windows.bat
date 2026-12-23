@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Install Node 24 from https://nodejs.org & pause & exit /b 1)
node scripts\start.mjs
if errorlevel 1 pause
