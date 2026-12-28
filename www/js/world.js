(function (root) {
  'use strict';
  const EG = root.EG || (root.EG = {});
  const node = typeof module !== 'undefined';
  if (node) { require('./config.js'); require('./random.js'); }
  const R = EG.random || require('./random.js');

  const T = { WATER: 0, SAND: 1, GRASS: 2, FOREST: 3, STONE: 4 };
  const O = { NONE: 0, PINE: 1, OAK: 2, BUSH: 3, ROCK: 4, FLOWERS: 5, REEDS: 6 };

  function generate(cfg) {
    const W = cfg.MAP_W, H = cfg.MAP_H, S = cfg.SEED, n = W * H;
    const terrain = new Uint8Array(n), object = new Uint8Array(n), owner = new Uint8Array(n);
    const countries = cfg.COUNTRIES.filter(c => c.active).map(c => ({
      id: c.id, name: c.name, color: c.color,
      cx: Math.round(c.capital[0] * W), cy: Math.round(c.capital[1] * H)
    }));
    const inside = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
    // Присвоить ничью землю в круге. Чужая земля не отбирается: границы встают сами, когда государства встречаются.
    const claim = (k, cx, cy, r) => {
      let got = 0;
      for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(H - 1, Math.ceil(cy + r)); y++)
        for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(W - 1, Math.ceil(cx + r)); x++)
          if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r && owner[y * W + x] === 255) { owner[y * W + x] = k; got++; }
      if (got) api.version++;
      return got;
    };

    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x;
      owner[i] = 255; // ничья земля
      const height = R.fbm(x / 22, y / 22, S), wet = R.fbm(x / 17, y / 17, S + 5);
      if (height < 0.27) terrain[i] = T.WATER;
      else if (height > 0.73) terrain[i] = T.STONE;
      else if (wet > 0.55) terrain[i] = T.FOREST;
      else terrain[i] = T.GRASS;
    }

    // Реки текут сверху вниз.
    [[0.07, 30], [0.56, 70]].forEach(([start, salt]) => {
      for (let y = 0; y < H; y++) {
        const x = Math.round(start * W + (R.fbm(y / 24, salt, S) - 0.5) * 42 + (R.noise(y / 7, salt, S) - 0.5) * 7);
        for (let dx = -1; dx <= 1; dx++) if (inside(x + dx, y)) terrain[y * W + x + dx] = T.WATER;
      }
    });

    // Свободные площадки вокруг будущих столиц.
    countries.forEach(c => {
      for (let y = c.cy - 14; y <= c.cy + 14; y++) for (let x = c.cx - 14; x <= c.cx + 14; x++) {
        if (inside(x, y) && Math.hypot(x - c.cx, y - c.cy) < 9 + R.noise(x / 3, y / 3, S) * 5) {
          terrain[y * W + x] = T.GRASS;
          c.clear = true;
        }
      }
    });

    // Песчаные берега.
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (terrain[i] === T.WATER) continue;
      let shore = false;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++)
        if (inside(x + dx, y + dy) && terrain[(y + dy) * W + x + dx] === T.WATER) shore = true;
      if (shore && R.noise(x / 6, y / 6, S + 40) > 0.35) terrain[i] = T.SAND;
    }

    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, t = terrain[i], r = R.hash(x, y, S + 7);
      const nearCapital = countries.some(c => Math.hypot(x - c.cx, y - c.cy) < 9);
      const pineZone = R.fbm(x / 20, y / 20, S + 8) > 0.5;
      if (t === T.FOREST) { if (r < 0.86) object[i] = pineZone ? O.PINE : O.OAK; else if (r < 0.92) object[i] = O.BUSH; }
      else if (t === T.GRASS) {
        if (nearCapital) { if (r < 0.03) object[i] = O.FLOWERS; }
        else if (r < 0.035) object[i] = O.OAK; else if (r < 0.065) object[i] = O.BUSH; else if (r < 0.11) object[i] = O.FLOWERS;
      } else if (t === T.STONE) { if (r < 0.34) object[i] = O.ROCK; else if (r < 0.42) object[i] = O.PINE; }
      else if (t === T.SAND) { if (r < 0.12) object[i] = O.REEDS; else if (r < 0.15) object[i] = O.ROCK; }
    }

    // Месторождения: у каждой столицы свой набор, чтобы никто не остался без ресурсов.
    const deposit = new Uint8Array(n);
    const spot = (cx, cy, kind, ground) => {
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!inside(cx + dx, cy + dy)) continue;
        const i = (cy + dy) * W + cx + dx;
        terrain[i] = ground; object[i] = O.NONE;
        if (kind && Math.abs(dx) + Math.abs(dy) < 2) deposit[i] = kind;
      }
    };
    countries.forEach(c => {
      const dir = c.cx < W / 2 ? -1 : 1;
      spot(c.cx + dir * 15, c.cy - 9, 1, T.STONE);  // уголь
      spot(c.cx + dir * 17, c.cy + 8, 2, T.STONE);  // руда
      spot(c.cx - dir * 14, c.cy + 13, 3, T.SAND);  // нефть
      spot(c.cx - dir * 13, c.cy - 14, 4, T.SAND);  // газ
      spot(c.cx + dir * 9, c.cy + 16, 0, T.STONE);  // камень
    });

    countries.forEach((c, k) => {
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const r = 20 + (R.fbm(x / 6, y / 6, S + 33) - 0.5) * 6;
        if (owner[y * W + x] === 255 && (x - c.cx) ** 2 + (y - c.cy) ** 2 <= r * r) owner[y * W + x] = k;
      }
    });

    const api = { version: 0 };
    const index = (x, y) => Math.max(0, Math.min(H - 1, y)) * W + Math.max(0, Math.min(W - 1, x));
    return Object.assign(api, {
      width: W, height: H, seed: S, countries, terrain, object, owner, deposit, inside, claim,
      terrainAt: (x, y) => terrain[index(x, y)],
      objectAt: (x, y) => object[index(x, y)],
      ownerAt: (x, y) => owner[index(x, y)]
    });
  }

  EG.T = T; EG.O = O;
  EG.world = { generate };
  if (node) module.exports = { generate, T, O };
})(typeof window !== 'undefined' ? window : globalThis);
