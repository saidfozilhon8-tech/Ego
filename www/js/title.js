// Главное меню: нарисованный в пикселях живой фон (город, кран, флаги, самолёт) и кнопки.
(function (root) {
  'use strict';
  const EG = root.EG = root.EG || {};
  const W = 192, H = 108;
  const hash = (a, b) => { let h = (a * 374761393 + b * 668265263) ^ 0x5bd1e995; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const FLAGS = ['#ffb21f', '#e8483a', '#3fa7ff', '#9a6bff'];
  let canvas, g, t = 0, timer = null, open = true;

  const rect = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), w, h); };
  function sky() {
    const bands = ['#4fb0f2', '#62bdf5', '#78c9f7', '#93d6f9', '#b3e3fb', '#d3eefa', '#f1f5e3', '#ffeec0', '#ffe2a0'];
    bands.forEach((c, i) => rect(0, i * 8, W, 9, c));
    // солнце с лучами
    const sx = 138, sy = 52;
    g.fillStyle = 'rgba(255,244,190,0.35)'; g.beginPath(); g.arc(sx, sy, 22 + Math.sin(t) * 1.2, 0, 6.3); g.fill();
    g.fillStyle = 'rgba(255,244,190,0.5)'; g.beginPath(); g.arc(sx, sy, 15, 0, 6.3); g.fill();
    g.fillStyle = '#fff6b8'; g.beginPath(); g.arc(sx, sy, 9, 0, 6.3); g.fill();
  }
  function clouds() {
    for (let i = 0; i < 7; i++) {
      const sp = 2 + hash(i, 1) * 4, x = ((hash(i, 2) * (W + 80) + t * sp) % (W + 80)) - 40, y = 8 + hash(i, 3) * 38, s = 0.7 + hash(i, 4) * 0.9;
      rect(x, y + 3 * s, 26 * s, 5 * s, '#ffffff'); rect(x + 4 * s, y, 14 * s, 5 * s, '#ffffff'); rect(x + 14 * s, y + 1 * s, 10 * s, 5 * s, '#ffffff');
      rect(x, y + 7 * s, 26 * s, 2 * s, '#dcecf7');
    }
  }
  function mountains(base, amp, seed, col, snow, step) {
    for (let x = 0; x < W; x += step) {
      const h = base - (Math.abs(Math.sin(x * 0.045 + seed) * 0.6 + Math.sin(x * 0.11 + seed * 2) * 0.4)) * amp;
      rect(x, h, step, H - h, col);
      if (snow && h < base - amp * 0.62) rect(x, h, step, 2, '#ffffff');
    }
  }
  function hills(base, amp, seed, col, dark) {
    for (let x = 0; x < W; x++) {
      const h = base - (Math.sin(x * 0.03 + seed) * 0.5 + 0.5) * amp - Math.sin(x * 0.09 + seed * 3) * 1.5;
      rect(x, h, 1, H - h, col);
      if (x % 7 === 0 && hash(x, seed) > 0.4) { rect(x, h - 3, 3, 3, dark); rect(x + 1, h - 5, 1, 2, dark); } // деревья
    }
  }
  function river() {
    for (let y = 78; y < H; y++) {
      const cx = 78 + Math.sin(y * 0.18) * 9 + (y - 78) * 0.9, w = 5 + (y - 78) * 0.55;
      rect(cx - w / 2, y, w, 1, '#4aa9e8');
      if (((y * 7 + Math.floor(t * 3)) % 9) === 0) rect(cx - w / 4, y, 3, 1, '#d8f1ff');
    }
  }
  function city() {
    // дворец с золотым куполом
    const bx = 80, by = 76;
    rect(bx - 16, by - 12, 32, 12, '#f4efe2'); rect(bx - 16, by - 13, 32, 2, '#d9d1bc');
    for (let i = 0; i < 6; i++) rect(bx - 14 + i * 5.6, by - 11, 2, 11, '#e1dac6');
    rect(bx - 8, by - 20, 16, 8, '#f8f4ea'); rect(bx - 6, by - 17, 12, 3, '#8fd0f0');
    rect(bx - 6, by - 24, 12, 4, '#e9b32a'); rect(bx - 4, by - 27, 8, 3, '#f5c63a'); rect(bx - 2, by - 29, 4, 2, '#ffd95a'); rect(bx - 0.5, by - 36, 1, 7, '#c9c9c9');
    const fl = Math.sin(t * 6) * 1.2; rect(bx + 0.5, by - 36, 6, 3, '#e8483a'); rect(bx + 6, by - 35 + fl, 2, 2, '#e8483a');
    // небоскрёбы и дома
    const towers = [[28, 14, 34, '#9fb6c8'], [42, 10, 24, '#b8c9d6'], [112, 12, 38, '#a8bdcf'], [126, 10, 26, '#c6d3dd'], [140, 14, 30, '#9fb6c8'], [14, 11, 20, '#c6d3dd']];
    towers.forEach(([x, w, h, c], i) => {
      rect(x, by - h, w, h, c); rect(x, by - h, w, 2, '#e9f2f8');
      for (let yy = by - h + 4; yy < by - 3; yy += 4) for (let xx = x + 2; xx < x + w - 2; xx += 4) rect(xx, yy, 2, 2, hash(xx + i, yy) > 0.35 ? '#ffe9a0' : '#6f8aa0');
    });
    // дома поменьше
    for (let i = 0; i < 9; i++) { const x = 6 + i * 20 + (i % 2) * 4; if (x > 60 && x < 100) continue; rect(x, by - 7 - (i % 3) * 2, 9, 7 + (i % 3) * 2, ['#f2c79a', '#e8a38a', '#f6e1a8'][i % 3]); rect(x - 1, by - 8 - (i % 3) * 2, 11, 2, '#c8553d'); }
    // кран с анимацией
    const kx = 160, ky = by - 6;
    rect(kx, ky - 40, 3, 40, '#f4b81c'); for (let y = ky - 40; y < ky; y += 4) rect(kx, y, 3, 1, '#a87a10');
    const sw = Math.sin(t * 0.8) * 8;
    rect(kx - 22 + sw * 0.3, ky - 42, 40, 3, '#f4b81c'); rect(kx - 25 + sw * 0.3, ky - 43, 4, 5, '#555');
    const hx = kx - 14 + sw * 0.3; rect(hx, ky - 39, 1, 14 + Math.sin(t * 1.6) * 4, '#222'); rect(hx - 2, ky - 25 + Math.sin(t * 1.6) * 4, 5, 4, '#e8483a');
    // флаги четырёх государств
    FLAGS.forEach((c, i) => { const x = 20 + i * 44; rect(x, by - 30 + (i % 2) * 6, 1, 30 - (i % 2) * 6, '#e8e2d0'); const f = Math.sin(t * 5 + i) * 1.2; rect(x + 1, by - 30 + (i % 2) * 6, 8, 5, c); rect(x + 8, by - 29 + (i % 2) * 6 + f, 2, 3, c); });
    // дорога и машины
    rect(0, by, W, 6, '#4a4f58'); for (let x = 0; x < W; x += 8) rect(x, by + 3, 4, 1, '#f5e9a0');
    for (let i = 0; i < 4; i++) { const dir = i % 2 ? -1 : 1, x = ((i * 53 + t * (14 + i * 3) * dir) % (W + 20) + (W + 20)) % (W + 20) - 10; rect(x, by + (dir > 0 ? 3.5 : 0.5), 6, 2, ['#e8483a', '#3fa7ff', '#ffffff', '#ffb21f'][i]); rect(x + (dir > 0 ? 4 : 0), by + (dir > 0 ? 3.5 : 0.5), 2, 1, '#bfe6ff'); }
  }
  function jets() {
    const x = ((t * 22) % (W + 120)) - 60, y = 26 + Math.sin(t * 0.7) * 3;
    rect(x - 40, y + 1, 40, 1, 'rgba(255,255,255,0.8)'); rect(x - 28, y + 1, 28, 2, 'rgba(255,255,255,0.5)');
    rect(x, y, 10, 2, '#dfe6ea'); rect(x + 2, y - 3, 3, 8, '#cfd8de'); rect(x + 8, y, 3, 1, '#4a90b8');
    const x2 = x - 22, y2 = y + 8;
    rect(x2 - 30, y2 + 1, 30, 1, 'rgba(255,255,255,0.6)'); rect(x2, y2, 8, 2, '#dfe6ea'); rect(x2 + 2, y2 - 2, 3, 6, '#cfd8de');
    for (let i = 0; i < 3; i++) { const bx = ((t * 9 + i * 60) % (W + 40)) - 20, by = 14 + i * 9 + Math.sin(t * 3 + i) * 2; rect(bx, by, 2, 1, '#3a4a5a'); rect(bx + 2, by - 1 + Math.sin(t * 12 + i) * 1, 2, 1, '#3a4a5a'); }
  }
  function frame() {
    if (!open) return;
    t += 0.07;
    sky(); clouds(); jets();
    mountains(66, 30, 1, '#9cc3e6', true, 2);
    mountains(72, 20, 5, '#79a9d4', false, 2);
    hills(76, 10, 2, '#86d65e', '#3f9a3c');
    river();
    city();
    hills(98, 14, 4, '#58b447', '#2f7f35');
    // цветы на переднем плане
    for (let i = 0; i < 26; i++) { const x = hash(i, 9) * W, y = 92 + hash(i, 10) * 15; rect(x, y, 1, 1, ['#ff6aa2', '#ffe14d', '#ffffff'][i % 3]); }
  }
  function start() {
    canvas = document.getElementById('title-bg');
    if (!canvas) return;
    canvas.width = W; canvas.height = H; g = canvas.getContext('2d');
    frame(); timer = setInterval(frame, 66);
  }
  EG.title = {
    get open() { return open; },
    start,
    // Игра готова: показываем кнопки. hooks: {play, newGame, online, settings}, hasSave — есть ли что продолжать.
    ready(hooks, hasSave) {
      document.getElementById('title-status').hidden = true;
      const box = document.getElementById('title-buttons'); box.hidden = false;
      document.getElementById('title-play').textContent = hasSave ? 'Продолжить' : 'Играть';
      const bind = (id, fn) => { document.getElementById(id).onclick = () => { EG.title.hide(); fn(); }; };
      bind('title-play', hooks.play); bind('title-new', hooks.newGame); bind('title-online', hooks.online); bind('title-settings', hooks.settings);
    },
    hide() { open = false; clearInterval(timer); const el = document.getElementById('title'); el.classList.add('gone'); setTimeout(() => { el.hidden = true; }, 500); },
    show() {
      const el = document.getElementById('title'); el.hidden = false; void el.offsetWidth; el.classList.remove('gone'); open = true; clearInterval(timer); timer = setInterval(frame, 66);
    },
    skip() { open = false; const el = document.getElementById('title'); if (el) el.hidden = true; clearInterval(timer); }
  };
  if (typeof document !== 'undefined') document.addEventListener('DOMContentLoaded', start);
})(typeof window !== 'undefined' ? window : globalThis);
