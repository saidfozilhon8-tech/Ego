// Запуск настоящей сборки в браузере (выполняется в GitHub Actions).
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('file://' + path.resolve(__dirname, '..', 'dist', 'index.html'));
  await page.waitForTimeout(5000);
  await page.screenshot({ path: 'screenshot.png' });
  const loading = await page.isVisible('#title-status');
  await browser.close();
  if (loading || errors.length) { console.error('Игра не запустилась:', errors); process.exit(1); }
  console.log('Игра запустилась без ошибок');
})();
