#!/bin/sh
cd "$(dirname "$0")"
command -v node >/dev/null 2>&1 || { echo "Не найден Node.js (нужна версия 22+): https://nodejs.org"; exit 1; }
[ -d node_modules/phaser ] || npm install --omit=dev --silent
exec node server/server.js
