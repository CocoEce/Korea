@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Installer Node.js 24 puis relancer ce fichier. & pause & exit /b 1)
start "" /b cmd /c "timeout /t 2 >nul & start http://127.0.0.1:4173/"
node local.mjs
pause
