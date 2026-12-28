// Один HTML для быстрой проверки на телефоне (Phaser загружается из интернета).
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, 'www', f), 'utf8');
const html = read('index.html')
  .replace('<link rel="stylesheet" href="css/style.css">', () => '<style>\n' + read('css/style.css') + '</style>')
  .replace('vendor/phaser.min.js', 'https://cdn.jsdelivr.net/npm/phaser@3.90.0/dist/phaser.min.js')
  .replace(/<script src="(js\/[^"]+)"><\/script>/g, (m, f) => '<script>\n' + read(f) + '</script>');
fs.writeFileSync(path.join(root, 'egodiplomacy-test.html'), html);
