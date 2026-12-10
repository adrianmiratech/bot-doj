@echo off
cd /d "%~dp0"
:inicio
node bot.mjs >> bot.log 2>&1
timeout /t 5 /nobreak >nul
goto inicio
