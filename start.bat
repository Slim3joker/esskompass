@echo off
rem Startet den Esskompass unter Windows ohne Docker. Vorher einmal: npm ci und npm run build
cd /d "%~dp0"
if not exist ".next\BUILD_ID" (
  echo Die App ist noch nicht gebaut. Bitte zuerst "npm ci" und "npm run build" ausfuehren.
  pause
  exit /b 1
)
title Esskompass - Fenster offen lassen
echo Adresse: http://localhost:3000   Dieses Fenster offen lassen, solange du die App nutzt.
call npm start
pause
