// Сборка веб-версии: www -> dist + локальная копия Phaser (игра работает без интернета).
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const dist = path.join(root, 'dist');
const phaser = path.join(root, 'node_modules', 'phaser', 'dist', 'phaser.min.js');
if (!fs.existsSync(phaser)) { console.error('Phaser не установлен: выполните npm install'); process.exit(1); }
fs.rmSync(dist, { recursive: true, force: true });
fs.cpSync(path.join(root, 'www'), dist, { recursive: true });
fs.mkdirSync(path.join(dist, 'vendor'), { recursive: true });
fs.copyFileSync(phaser, path.join(dist, 'vendor', 'phaser.min.js'));
console.log('Готово: dist/');
