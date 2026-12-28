@echo off
chcp 65001 >nul
title Эгодипломатия 2.0 - сервер
where node >nul 2>nul
if errorlevel 1 (
  echo Не найден Node.js. Скачайте версию 22 или новее: https://nodejs.org
  pause
  exit /b 1
)
if not exist node_modules\phaser (
  echo Первый запуск: ставлю движок игры...
  call npm install --omit=dev --silent
)
node server\server.js
pause
