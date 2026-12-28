(function (root) {
  'use strict';
  const EG = root.EG || (root.EG = {});

  // Пиксельные здания: вид сверху чуть спереди (крыша + фасад), тень вправо-вниз.
  EG.BUILDING_TOP = 28; // запас над участком под высокие крыши и трубы

  function shade(hex, k) {
    const v = [1, 3, 5].map(i => Math.max(0, Math.min(255, Math.round(parseInt(hex.substr(i, 2), 16) * k))));
    return '#' + v.map(x => x.toString(16).padStart(2, '0')).join('');
  }

  EG.paintBuilding = function (type, winter) {
    const d = EG.BUILDINGS[type], TS = EG.CONFIG.TILE, TOP = EG.BUILDING_TOP;
    const W = d.w * TS, H = d.h * TS;
    const canvas = document.createElement('canvas');
    canvas.width = W + 6; canvas.height = H + TOP + 4;
    const g = canvas.getContext('2d');
    const r = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y + TOP, w, h); };
    const oval = (cx, cy, rx, ry, c) => {
      for (let y = -ry; y <= ry; y++) { const w = Math.round(rx * Math.sqrt(1 - y * y / ((ry + 0.5) ** 2))); r(cx - w, cy + y, w * 2 + 1, 1, c); }
    };
    const snow = c => winter ? '#eef5fa' : c;

    function block(x, y, w, depth, height, roof, wall, windows) {
      r(x + 4, y + 4, w, depth, 'rgba(10,20,30,0.3)');
      const top = y - height + 4;
      r(x - 1, top - 1, w + 2, depth + height - 2, '#1b222a');
      r(x, top, w, depth - 4, snow(roof));
      r(x, top, w, 2, winter ? '#ffffff' : shade(roof, 1.3));
      r(x, top + ((depth - 4) >> 1), w, 1, winter ? '#c3d3df' : shade(roof, 0.75));
      const face = top + depth - 4;
      r(x, face, w, height, wall);
      r(x, face, w, 1, shade(wall, 0.65));
      r(x + w - 3, face, 3, height, shade(wall, 0.8));
      if (windows !== false) for (let wy = face + 2; wy + 3 <= face + height; wy += 5)
        for (let wx = x + 2; wx + 3 <= x + w - 1; wx += 5) { r(wx, wy, 3, 3, '#2b4258'); r(wx, wy, 1, 1, '#ffe59a'); }
    }
    function gable(x, y, w, depth, roof, wall) {
      block(x, y, w, depth, 6, roof, wall);
      r(x, y - 2 + ((depth - 4) >> 1), w, 2, winter ? '#ffffff' : shade(roof, 1.45));
      r(x + w - 6, y - 4, 3, 4, '#6d4a3a');
    }
    const chimney = (x, y, h) => {
      r(x, y - h, 5, h, '#8b8f93'); r(x + 3, y - h, 2, h, '#666a70'); r(x, y - h, 5, 3, '#c0392b');
      oval(x + 5, y - h - 4, 3, 2, 'rgba(235,240,245,0.8)'); oval(x + 10, y - h - 7, 2, 2, 'rgba(235,240,245,0.55)');
    };
    const tank = (x, y, rad, c) => { oval(x + 3, y + 3, rad, rad - 2, 'rgba(10,20,30,0.3)'); oval(x, y, rad, rad - 1, '#1b222a'); oval(x, y, rad - 1, rad - 2, c); oval(x - 2, y - 2, rad >> 1, (rad >> 1) - 1, shade(c, 1.35)); };
    const ground = () => {}; // никаких площадок: здание стоит прямо на земле
    const field = (c, c2) => { r(1, 1, W - 2, H - 2, winter ? '#dfe8ee' : c); for (let y = 3; y < H - 3; y += 4) r(2, y, W - 4, 2, winter ? '#c9d6de' : c2); };
    const tree = (x, y) => { oval(x + 2, y + 3, 4, 2, 'rgba(10,25,30,0.3)'); oval(x, y, 4, 4, '#1f5228'); oval(x - 1, y - 1, 2, 2, winter ? '#eef5fa' : '#46933c'); };
    const pile = (x, y, c) => { oval(x, y, 6, 4, shade(c, 0.6)); oval(x - 1, y - 1, 4, 3, c); oval(x - 2, y - 2, 2, 1, shade(c, 1.4)); };

    const solar = (x, y, w, h) => { r(x, y, w, h, '#1f3f66'); for (let i = 0; i < w; i += 4) r(x + i, y, 1, h, '#5f86b3'); r(x, y + (h >> 1), w, 1, '#5f86b3'); };
    const glass = (x, y, w, h) => { r(x, y, w, h, '#2f5d85'); r(x, y, w, 1, '#a9dcf2'); for (let i = 0; i < w; i += 5) r(x + i, y + 1, 2, h - 1, '#4d86b0'); };
    const draw = {
      house() { block(3, 8, 14, 16, 10, '#dfe5ea', '#f2eee4'); solar(5, 11, 8, 4); block(17, 12, 12, 14, 8, '#c9d1d8', '#d9d3c6'); tree(6, H - 4); },
      apartment() { block(2, 5, W - 6, 17, 16, '#cfd6dc', '#e5e1d6'); solar(6, 3, 8, 5); r(20, -2, 5, 4, '#7b848c'); tree(6, H - 4); tree(W - 8, H - 4); },
      complex() { block(2, 6, 18, 18, 22, '#cfd6dc', '#dcdad0'); block(24, 10, 20, 18, 18, '#b8c2cb', '#e9e5da'); block(10, 30, 28, 13, 8, '#d8dde1', '#cfc8b6'); solar(26, 6, 10, 5); tree(5, H - 5); tree(W - 7, H - 6); },
      farm() { field('#7a5a34', '#5f4022'); for (let y = 3; y < H - 3; y += 4) r(3, y, W - 6, 2, winter ? '#e8f0f5' : y < H / 2 ? '#d8b84a' : '#6aa336'); block(3, 4, 16, 14, 7, '#c9ced2', '#b9bfc4', false); tank(W - 9, 9, 6, '#dfe3e6'); r(W - 22, H - 12, 8, 4, '#d8372c'); r(W - 20, H - 14, 4, 3, '#2b4258'); },
      lumber() { block(2, 6, 20, 15, 7, '#7a5232', '#a97a48', false); for (let k = 0; k < 3; k++) { r(5, H - 12 + k * 4, 22, 3, '#8a5a30'); r(26, H - 12 + k * 4, 2, 3, '#e3c08a'); } },
      quarry() { oval(13, 17, 11, 9, '#6c7360'); oval(13, 18, 7, 5, '#4f5546'); pile(24, 8, '#b8bfc4'); r(20, 22, 9, 6, '#f0b429'); r(17, 24, 3, 2, '#333'); },
      coalmine() { block(2, 14, 14, 13, 6, '#5a5f66', '#8a6a4a'); r(20, 2, 2, 20, '#333a42'); r(26, 2, 2, 20, '#333a42'); r(19, 2, 10, 2, '#333a42'); oval(24, 5, 3, 3, '#c0392b'); pile(23, 27, '#2e2e33'); },
      oremine() { block(2, 12, 16, 14, 8, '#7b5a46', '#a9a39a'); r(22, 1, 2, 19, '#4a3a30'); r(16, 1, 12, 2, '#4a3a30'); pile(24, 26, '#b8663a'); },
      oilrig() { for (let y = -8; y < 20; y += 2) { const w = 3 + (y + 8) * 0.32 | 0; r(10 - w, y, 2, 2, '#3a3f46'); r(10 + w, y, 2, 2, '#3a3f46'); if (y % 6 === 0) r(10 - w, y, w * 2 + 2, 1, '#565c64'); } r(9, -10, 4, 3, '#c0392b'); tank(23, 22, 7, '#3d4248'); },
      gaswell() { tank(10, 11, 8, '#d9a53c'); tank(23, 22, 6, '#d9a53c'); r(9, 18, 3, 10, '#7b848c'); r(9, 26, 16, 3, '#7b848c'); r(25, 3, 2, 10, '#555'); oval(26, 2, 2, 3, '#ff9b30'); },
      matplant() { block(2, 8, 26, 20, 9, '#8f9aa4', '#b9a88a'); solar(5, 8, 14, 5); tank(37, 13, 7, '#c7c2b4'); chimney(33, 26, 16); },
      refinery() { tank(11, 12, 9, '#c9ced2'); tank(34, 11, 9, '#c9ced2'); tank(11, 33, 9, '#b5563c'); r(22, 6, 4, 36, '#8b949c'); r(10, 22, 30, 3, '#8b949c'); chimney(32, 40, 26); chimney(40, 34, 18); },
      factory() { for (let k = 0; k < 4; k++) block(2 + k * 9, 10, 9, 18, 9, k % 2 ? '#7d8a95' : '#97a5b0', '#c7b59a'); chimney(W - 9, 8, 14); },
      warehouse() { block(2, 6, 26, 18, 8, '#9aa6b0', '#b98a55', false); r(10, 17, 10, 7, '#4a3320'); r(3, H - 6, 6, 5, '#c98d46'); r(11, H - 5, 5, 4, '#b07a3a'); },
      barracks() { block(2, 4, 28, 14, 7, '#6f7d55', '#8c9a6c'); block(4, 20, 22, 10, 5, '#5f6b48', '#7d8a5e', false); r(34, 4, 2, 22, '#444'); r(36, 4, 8, 5, '#2f7a45'); r(36, 6, 8, 1, '#fff'); },
      tankplant() { block(2, 8, 30, 22, 10, '#6f7d55', '#8c9a6c'); r(36, 14, 9, 7, '#4f5a3c'); r(38, 12, 5, 3, '#3d462f'); r(40, 10, 8, 1, '#2f3626'); r(36, H - 12, 9, 7, '#4f5a3c'); r(38, H - 14, 5, 3, '#3d462f'); chimney(28, 30, 14); },
      airbase() { r(2, H - 16, W - 4, 13, '#3d4249'); for (let x = 6; x < W - 6; x += 9) r(x, H - 10, 5, 1, '#f4f4ef'); block(3, 6, 36, 14, 8, '#8d98a2', '#a7b0a0'); r(44, -4, 7, 18, '#cfd5da'); r(41, -7, 13, 6, '#2b4258'); r(60, 8, 24, 3, '#9aa5ad'); r(68, 2, 4, 16, '#9aa5ad'); },
      airdefense() { r(3, 12, 26, 6, '#4f5a3c'); r(5, 6, 8, 8, '#6f7d55'); r(18, 6, 8, 8, '#6f7d55'); r(7, -8, 3, 16, '#2f3626'); r(20, -8, 3, 16, '#2f3626'); r(5, -9, 7, 2, '#c0392b'); r(18, -9, 7, 2, '#c0392b'); },
      outpost() { block(3, 6, 12, 12, 8, '#6f7d55', '#8c9a6c'); r(20, -10, 2, 28, '#555'); r(22, -10, 9, 6, '#2f7a45'); r(22, -8, 9, 1, '#fff'); r(2, H - 7, 16, 4, '#8a7f66'); },
      institute() { block(2, 8, 38, 20, 12, '#dbe6ee', '#f1efe6'); glass(6, 20, 30, 7); oval(30, 6, 8, 7, '#1b222a'); oval(30, 6, 7, 6, '#cfe3f0'); oval(28, 4, 3, 2, '#fff'); r(29, -6, 1, 6, '#444'); r(25, -6, 9, 1, '#999'); },
      rocketbase() { block(2, 6, 22, 14, 8, '#6f7d55', '#8c9a6c'); [0, 1, 2].forEach(k => { const x = 28 + k * 6; r(x, 6, 4, 26, '#9aa58a'); r(x + 1, 3, 2, 4, '#c0392b'); r(x, 30, 4, 3, '#444'); }); r(4, H - 12, 18, 6, '#4f5a3c'); r(6, H - 14, 14, 3, '#2f3626'); },
      dronefactory() { block(2, 7, 28, 18, 9, '#8fa0ad', '#c4ccd2'); glass(4, 18, 24, 5); [0, 1, 2].forEach(k => { const x = 6 + k * 9; r(x, 2, 5, 1, '#222'); r(x + 2, 3, 1, 2, '#222'); r(x, 4, 5, 1, '#222'); }); r(34, H - 9, 10, 5, '#6f7d55'); },
      shipyard() { block(2, 5, 24, 14, 9, '#7b8791', '#b6bec4'); r(30, 3, 3, 26, '#f0b429'); r(30, 3, 18, 3, '#f0b429'); r(45, 6, 1, 10, '#333'); r(2, H - 14, W - 6, 10, '#2f5d85'); r(6, H - 12, 26, 5, '#555d66'); r(8, H - 14, 8, 3, '#8a949c'); },
      townhall() {
        block(4, 14, 38, 24, 11, '#e9efe9', '#f1ead5');
        for (let x = 8; x < 40; x += 6) r(x, 35, 2, 9, '#fffaf0');
        oval(23, 12, 9, 8, '#1b222a'); oval(23, 12, 8, 7, '#d6a93a'); oval(21, 10, 3, 2, '#fff0b0'); r(23, -9, 1, 15, '#444');
      },
      hospital() { block(2, 8, W - 6, 19, 12, '#e9f0f4', '#f4f4ef'); glass(6, 19, 30, 6); r(19, 2, 10, 4, '#d8372c'); r(22, -1, 4, 10, '#d8372c'); },
      school() { block(2, 8, W - 6, 17, 10, '#d8dde1', '#f0d27c'); r(20, -2, 8, 8, '#efe6cc'); oval(24, 2, 2, 2, '#2b4258'); r(19, -4, 10, 2, '#8a3b30'); },
      university() { block(2, 12, 12, 30, 12, '#8fb0c8', '#e3d7b8'); block(34, 12, 12, 30, 12, '#8fb0c8', '#e3d7b8'); block(13, 10, 22, 18, 16, '#cfd6dc', '#efe6cc'); tree(24, 38); },
      fire() { block(2, 6, 25, 17, 9, '#c9402f', '#d9493a', false); r(5, 17, 8, 8, '#f4f4ef'); r(16, 17, 8, 8, '#f4f4ef'); r(23, -6, 6, 12, '#d9493a'); },
      police() { block(2, 6, 25, 17, 9, '#3a5b9a', '#dfe4ea'); r(11, 3, 4, 3, '#d8372c'); r(16, 3, 4, 3, '#3b82f6'); },
      shop() { block(3, 7, 24, 17, 8, '#e6ebef', '#efe0c0'); glass(5, 17, 20, 6); r(3, 7, 24, 3, '#d8372c'); },
      mall() { block(3, 10, 40, 32, 12, '#dde3e7', '#e9e4da'); glass(8, 6, 30, 12); r(14, 36, 18, 4, '#d8372c'); },
      office() { block(5, 10, 20, 17, 28, '#b8c9d6', '#7fb4cc'); glass(6, 8, 18, 14); r(14, -15, 2, 8, '#ddd'); },
      bus() { block(2, 4, 24, 11, 6, '#e9a82b', '#efe6cc'); [4, 18].forEach((x, k) => { r(x, H - 13, 9, 11, k ? '#2f7fc1' : '#d8372c'); r(x + 1, H - 11, 7, 3, '#cfeaf5'); }); },
      cargo() { block(2, 5, 22, 14, 7, '#8f9aa4', '#a9a39a'); ['#c0392b', '#2f7fc1', '#3f8a63', '#e9a82b'].forEach((c, k) => r(26 + (k % 2) * 10, 3 + (k >> 1) * 8, 9, 6, c)); r(10, 22, 20, 2, '#f0b429'); },
      port() { for (let x = 3; x < W - 3; x += 5) r(x, 18, 1, H - 20, '#7a5f3c'); block(2, 6, 22, 14, 8, '#3d6b8f', '#d9d3c3'); r(30, -6, 3, 24, '#f0b429'); r(30, -6, 16, 3, '#f0b429'); r(43, -3, 1, 10, '#333'); r(27, 22, 16, 7, '#c0392b'); r(30, 20, 8, 3, '#f4f4ef'); },
      airport() { r(2, H - 18, W - 4, 15, '#4a4f55'); for (let x = 6; x < W - 6; x += 9) r(x, H - 11, 5, 1, '#fff'); block(3, 8, 44, 16, 9, '#a9c6d8', '#e9e4da'); r(56, -8, 7, 24, '#e9e4da'); r(53, -11, 13, 7, '#2b4258'); }
    };
    // мягкая тень под зданием вместо площадки
    g.fillStyle = 'rgba(10,25,30,0.18)'; g.fillRect(3, TOP + H - 5, W - 3, 5);
    draw[type]();
    return canvas;
  };
})(window);
