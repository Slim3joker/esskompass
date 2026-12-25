@echo off
rem Startet den Esskompass unter Windows ohne Docker. Vorher einmal: npm ci und npm run build
cd /d "%~dp0"
chcp 65001 >nul
title Esskompass - Fenster offen lassen
call npm start
pause
