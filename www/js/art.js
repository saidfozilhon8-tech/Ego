(function (root) {
  'use strict';
  const EG = root.EG || (root.EG = {});
  const R = EG.random, T = EG.T, O = EG.O;

  const SEASONS = {
    spring: { name: 'Весна', grass: ['#62a83c', '#6fb544', '#7cc24c', '#8ccd57'], forest: ['#3d7a30', '#478937', '#52963d'],
      oak: ['#1f5228', '#2f7232', '#46933c', '#6cb84a'], pine: ['#123c2a', '#1d5435', '#2a6e3e', '#41894a'], water: ['#2a63b0', '#3579c4', '#4a93d4'], flowers: ['#ffffff', '#ff8fb8', '#ffe45c'] },
    summer: { name: 'Лето', grass: ['#5d9a34', '#68a63b', '#74b142', '#83bc4a'], forest: ['#356b29', '#3e7830', '#488536'],
      oak: ['#184522', '#27632a', '#3a8032', '#5aa13e'], pine: ['#0f3326', '#184a30', '#246138', '#387a43'], water: ['#24579f', '#2e6db6', '#4287c8'], flowers: ['#ffe45c', '#ff7a5c', '#c59bff'] },
    autumn: { name: 'Осень', grass: ['#8f9636', '#9da23d', '#abad45', '#bbb850'], forest: ['#6d6f2a', '#7b7b30', '#8a8536'],
      oak: ['#6e2a16', '#a8461c', '#d97423', '#f2a638'], pine: ['#143227', '#1f4731', '#2b5c39', '#417344'], water: ['#2a507f', '#356597', '#487cab'], flowers: ['#c9702a', '#a83c24', '#e8b84a'] },
    winter: { name: 'Зима', grass: ['#cbd9e4', '#d8e4ed', '#e5eef4', '#f1f7fa'], forest: ['#aabecd', '#b8cad7', '#c6d6e0'],
      oak: ['#4d4a50', '#77767e', '#b9c6d2', '#f2f7fb'], pine: ['#16352f', '#2a5149', '#8fadb4', '#eef5f8'], water: ['#38628f', '#46769f', '#6493b6'], flowers: ['#ffffff', '#c4d8ea', '#ffffff'] }
  };
  const rgb = hex => [1, 3, 5].map(i => parseInt(hex.substr(i, 2), 16));

  function makeCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

  // Рисование объекта в буфер 24x28: всё по пикселям, без сглаживания.
  function sprite(paint) {
    const c = makeCanvas(24, 28), g = c.getContext('2d');
    const px = (x, y, col, w, h) => { g.fillStyle = col; g.fillRect(x, y, w || 1, h || 1); };
    const oval = (cx, cy, rx, ry, col) => {
      for (let y = -ry; y <= ry; y++) {
        const w = Math.round(rx * Math.sqrt(1 - (y * y) / ((ry + 0.5) ** 2)));
        px(cx - w, cy + y, col, w * 2 + 1, 1);
      }
    };
    paint(px, oval);
    return c;
  }

  function buildSprites(p) {
    const shadow = oval => oval(15, 24, 8, 3, 'rgba(10,25,30,0.34)');
    const list = {};
    const variants = fn => [0, 1, 2].map(v => sprite((px, oval) => fn(px, oval, v)));

    list[O.OAK] = variants((px, oval, v) => {
      const [d, m, l, h] = p.oak, r = 7 + (v === 1 ? 1 : v === 2 ? -1 : 0);
      shadow(oval);
      px(11, 18, '#4a2f1e', 3, 7); px(11, 18, '#6b4529', 1, 7);
      if (p === SEASONS.winter) { // голые ветки со снегом
        px(11, 7 + v, '#4a2f1e', 2, 12 - v);
        [[-1, 14, 6], [1, 13, 7], [-1, 10, 5], [1, 9, 4]].forEach(([side, y, len]) => {
          for (let k = 1; k <= len; k++) {
            const x = 12 + side * k, yy = y - (k >> 1);
            px(x, yy, '#4a2f1e'); px(x, yy - 1, '#f2f7fb');
          }
        });
        px(11, 6 + v, '#f2f7fb', 2, 1);
        return;
      }
      oval(12, 13, r + 1, r, '#14241c');
      oval(12, 13, r, r - 1, d); oval(11, 12, r - 1, r - 2, m); oval(10, 10, r - 3, r - 4, l); oval(9, 9, 2, 1, h);
      for (let k = 0; k < 22; k++) {
        const x = 12 + Math.round((R.hash(k, v, 1) - 0.5) * r * 1.6), y = 13 + Math.round((R.hash(k, v, 2) - 0.5) * r * 1.4);
        px(x, y, R.hash(k, v, 3) > 0.5 ? h : d, 2, 1);
      }
    });
    list[O.PINE] = variants((px, oval, v) => {
      const [d, m, l, h] = p.pine, top = 2 + v * 2;
      shadow(oval);
      px(11, 21, '#3d281b', 3, 4);
      const tiers = 3, step = (21 - top) / tiers;
      for (let t = tiers - 1; t >= 0; t--) {
        const y0 = Math.round(top + t * step), rows = Math.round(step) + 3;
        for (let y = 0; y < rows; y++) {
          const w = Math.round(1 + y * (0.8 + t * 0.18));
          px(12 - w - 1, y0 + y, '#0c221c', w * 2 + 3, 1);
          px(12 - w, y0 + y, m, w, 1); px(12, y0 + y, d, w + 1, 1);
          px(12 - w, y0 + y, y % 2 ? l : h, Math.max(1, w >> 1), 1);
        }
      }
      px(12, top - 1, h);
    });
    list[O.BUSH] = variants((px, oval, v) => {
      const [d, m, l, h] = p.oak;
      oval(14, 23, 6, 2, 'rgba(10,25,30,0.3)');
      oval(11, 20, 5, 4, d); oval(10, 19, 4, 3, m); oval(9, 18, 2, 1, l); px(8 + v, 17, h, 2, 1);
      if (v === 2) { px(12, 20, '#d9463b'); px(9, 21, '#d9463b'); }
    });
    list[O.ROCK] = variants((px, oval, v) => {
      oval(15, 23, 7, 2, 'rgba(10,20,30,0.34)');
      const r = 4 + v;
      oval(12, 20, r + 1, 4, '#2f3438'); oval(12, 20, r, 3, '#6d757a'); oval(11, 19, r - 1, 2, '#8d969b'); px(9, 17, '#c3cbd0', 3, 1);
      if (p === SEASONS.winter) px(9, 17, '#f4f9fc', r + 1, 2);
    });
    list[O.FLOWERS] = variants((px, oval, v) => {
      for (let k = 0; k < 5; k++) {
        const x = 5 + Math.floor(R.hash(k, v, 4) * 13), y = 14 + Math.floor(R.hash(k, v, 5) * 9);
        px(x, y + 1, p.oak[2], 1, 2); px(x, y, p.flowers[(k + v) % 3], 2, 1);
      }
    });
    list[O.REEDS] = variants((px, oval, v) => {
      for (let k = 0; k < 6; k++) {
        const x = 6 + k * 2 + (v % 2), h = 5 + Math.floor(R.hash(k, v, 6) * 6);
        px(x, 23 - h, p === SEASONS.winter ? '#b9a77e' : '#7d9a3a', 1, h); px(x, 22 - h, '#8a5a2e', 1, 2);
      }
    });
    return list;
  }

  function createPainter(world, cfg, game) {
    const TS = cfg.TILE, size = cfg.CHUNK * TS, cache = {};
    function assets(season) {
      if (!cache[season]) {
        const p = SEASONS[season];
        cache[season] = { sprites: buildSprites(p), grass: p.grass.map(rgb), forest: p.forest.map(rgb), water: p.water.map(rgb),
          sand: (season === 'winter' ? ['#d6d2c4', '#e3dfd2', '#c9c5b8'] : ['#d9bd7c', '#e6cc8e', '#c8aa6a']).map(rgb),
          stone: (season === 'winter' ? ['#aab4bd', '#c0c9d1', '#949ea8'] : ['#7f8a6a', '#8e9878', '#6f795c']).map(rgb) };
      }
      return cache[season];
    }

    // Тип поверхности в пикселе: координаты слегка "дрожат", поэтому берега и опушки неровные.
    function surface(wx, wy) {
      const jx = (R.noise(wx / 9, wy / 9, 91) - 0.5) * 13, jy = (R.noise(wx / 9, wy / 9, 92) - 0.5) * 13;
      return world.terrainAt(Math.floor((wx + jx) / TS), Math.floor((wy + jy) / TS));
    }

    function paintGround(ctx, cx, cy, a) {
      const img = ctx.createImageData(size, size), data = img.data;
      const ox = cx * size, oy = cy * size, P = size + 8, map = new Uint8Array(P * P);
      for (let y = 0; y < P; y++) for (let x = 0; x < P; x++) map[y * P + x] = surface(ox + x - 4, oy + y - 4);

      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const wx = ox + x, wy = oy + y, m = (y + 4) * P + x + 4, t = map[m];
        // Крупные пятна + зерно 2x2.
        const patch = R.noise(wx / 26, wy / 26, 3) * 0.7 + R.hash(wx >> 1, wy >> 1, 4) * 0.45 - 0.08;
        const pick = list => list[Math.max(0, Math.min(list.length - 1, Math.floor(patch * list.length)))];
        let c;
        if (t === T.WATER) {
          const land = d => map[m - d] !== T.WATER || map[m + d] !== T.WATER || map[m - d * P] !== T.WATER || map[m + d * P] !== T.WATER;
          if (land(1)) c = [205, 232, 238];
          else if (land(3)) c = a.water[2];
          else {
            c = a.water[R.noise(wx / 40, wy / 40, 6) > 0.52 ? 1 : 0];
            if (R.noise(wx / 10, wy / 3, 8) > 0.76 && (wy % 5) === 0) c = a.water[2];
          }
        } else if (t === T.SAND) c = pick(a.sand);
        else if (t === T.STONE) c = pick(a.stone);
        else {
          c = pick(t === T.FOREST ? a.forest : a.grass);
          const blade = R.hash(wx, wy >> 1, 12);
          if (blade > 0.975) c = [c[0] + 18, c[1] + 20, c[2] + 8];
          else if (blade < 0.02) c = [c[0] - 18, c[1] - 20, c[2] - 8];
        }
        // Обрыв у воды: тёмная кромка земли.
        if (t !== T.WATER && map[m + 2 * P] === T.WATER) c = [c[0] * 0.62, c[1] * 0.55, c[2] * 0.5];
        const i = (y * size + x) * 4;
        data[i] = c[0]; data[i + 1] = c[1]; data[i + 2] = c[2]; data[i + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
    }

    function paintDeposits(ctx, cx, cy) {
      const C = cfg.CHUNK, look = { 1: ['#17181c', '#3b3d45'], 2: ['#8c4a2a', '#e08a4e'], 3: ['#120f16', '#4b3d63'], 4: ['#6fb8c9', '#e2fbff'] };
      for (let ty = cy * C; ty < (cy + 1) * C; ty++) for (let tx = cx * C; tx < (cx + 1) * C; tx++) {
        const kind = world.deposit[ty * world.width + tx];
        if (!kind) continue;
        const x = (tx - cx * C) * TS, y = (ty - cy * C) * TS, [dark, light] = look[kind];
        for (let k = 0; k < 7; k++) {
          const px = x + 1 + Math.floor(R.hash(tx, ty, 30 + k) * 11), py = y + 1 + Math.floor(R.hash(tx, ty, 50 + k) * 11);
          ctx.fillStyle = dark; ctx.fillRect(px, py, kind === 3 ? 6 : 4, 3);
          ctx.fillStyle = light; ctx.fillRect(px, py, 2, 1);
        }
      }
    }

    // Дорога рисуется по соседям, поэтому повороты и перекрёстки получаются сами.
    function paintRoads(ctx, cx, cy) {
      const C = cfg.CHUNK, W = world.width;
      const has = (x, y) => world.inside(x, y) && game.road[y * W + x];
      const dirs = [[0, -1], [1, 0], [0, 1], [-1, 0]];
      for (let ty = cy * C; ty < (cy + 1) * C; ty++) for (let tx = cx * C; tx < (cx + 1) * C; tx++) {
        if (!has(tx, ty)) continue;
        const x = (tx - cx * C) * TS, y = (ty - cy * C) * TS;
        const fill = (dx, dy, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x + dx, y + dy, w, h); };
        if (world.terrainAt(tx, ty) === T.WATER) { fill(0, 0, 16, 16, '#7f8a94'); fill(1, 1, 14, 14, '#aab4bd'); }
        const band = (width, color) => {
          const m = (16 - width) >> 1;
          fill(m, m, width, width, color);
          let any = false;
          dirs.forEach(([dx, dy]) => {
            if (!has(tx + dx, ty + dy)) return;
            any = true;
            fill(dx < 0 ? 0 : dx > 0 ? m + width : m, dy < 0 ? 0 : dy > 0 ? m + width : m, dx ? m : width, dy ? m : width, color);
          });
          if (!any) fill(0, m, 16, width, color);
        };
        band(14, '#c9ccc6'); band(10, '#454b53');
        const h = has(tx - 1, ty) || has(tx + 1, ty), v = has(tx, ty - 1) || has(tx, ty + 1);
        if (!(h && v)) { if (h || !v) fill(4, 8, 7, 1, '#f4f4ee'); else fill(8, 4, 1, 7, '#f4f4ee'); }
      }
    }

    function paintChunk(canvas, cx, cy, season) {
      const a = assets(season), ctx = canvas.getContext('2d'), C = cfg.CHUNK;
      ctx.imageSmoothingEnabled = false;
      paintGround(ctx, cx, cy, a);
      paintDeposits(ctx, cx, cy);
      paintRoads(ctx, cx, cy);
      // Объекты соседних клеток тоже рисуются, чтобы кроны не обрезались на стыках.
      for (let ty = cy * C - 1; ty < (cy + 1) * C + 2; ty++) for (let row = 0; row < 2; row++)
        for (let tx = cx * C - 1; tx < (cx + 1) * C + 1; tx++) {
          if (!world.inside(tx, ty) || ((tx & 1) !== row)) continue;
          const kind = world.objectAt(tx, ty), i = ty * world.width + tx;
          if (!kind || game.cleared[i] || game.road[i] || game.occupied[i]) continue;
          const variant = Math.floor(R.hash(tx, ty, 21) * 3);
          const dx = Math.round((R.hash(tx, ty, 22) - 0.5) * 7), dy = Math.round((R.hash(tx, ty, 23) - 0.5) * 6) + row * 3;
          ctx.drawImage(a.sprites[kind][variant], (tx - cx * C) * TS - 4 + dx, (ty - cy * C) * TS - 10 + dy);
        }
    }

    function paintOverview(canvas, season) {
      const a = assets(season), ctx = canvas.getContext('2d');
      canvas.width = world.width; canvas.height = world.height;
      const img = ctx.createImageData(world.width, world.height);
      for (let y = 0; y < world.height; y++) for (let x = 0; x < world.width; x++) {
        const t = world.terrainAt(x, y);
        let c = t === T.WATER ? a.water[1] : t === T.SAND ? a.sand[0] : t === T.STONE ? a.stone[0] : t === T.FOREST ? a.forest[0] : a.grass[2];
        const o = world.ownerAt(x, y);
        if (o !== 255 && t !== T.WATER) { const col = rgb(world.countries[o].color); c = [(c[0] * 0.55 + col[0] * 0.45) | 0, (c[1] * 0.55 + col[1] * 0.45) | 0, (c[2] * 0.55 + col[2] * 0.45) | 0]; }
        if (world.ownerAt(x + 1, y) !== o || world.ownerAt(x, y + 1) !== o) c = [255, 255, 255];
        img.data.set([c[0], c[1], c[2], 255], (y * world.width + x) * 4);
      }
      ctx.putImageData(img, 0, 0);
    }

    return { paintChunk, paintOverview, size, makeCanvas };
  }

  EG.art = { createPainter, SEASONS };
})(window);
