(function (root) {
  'use strict';
  const EG = root.EG || (root.EG = {});

  // Вся «живая» картинка: стройка с краном, машины, люди, дым, техника, погода, вода.
  EG.createFx = function (world, game, cfg) {
    const TS = cfg.TILE, W = world.width, TOP = EG.BUILDING_TOP;
    const R = EG.random;
    const smoke = [], bursts = [], agents = [], jets = [], booms = [], puffs = [], fires = [];
    let roadTiles = [], roadKey = -1, spawnT = 0, tm = 0, seed = 1;
    const rnd = () => R.hash(seed++, 7, 99);
    const water = [];
    for (let y = 0; y < world.height; y++) for (let x = 0; x < world.width; x++)
      if (world.terrain[y * W + x] === EG.T.WATER && R.hash(x, y, 77) < 0.07) water.push([x, y, R.hash(x, y, 78) * 6.28]);
    const clouds = [0, 1, 2, 3, 4, 5].map(i => ({ x: R.hash(i, 1, 5), y: R.hash(i, 2, 5), s: 0.6 + R.hash(i, 3, 5) }));
    const weather = Array.from({ length: 70 }, (_, i) => ({ x: R.hash(i, 1, 6), y: R.hash(i, 2, 6), v: 0.6 + R.hash(i, 3, 6) }));

    const SMOKERS = { refinery: [[32, 14], [40, 20]], factory: [[W * 0 + 38, 2]], matplant: [[35, 6]], coalmine: [[24, 4]], tankplant: [[30, 14]], oilrig: [[11, -8]], gaswell: [[26, 0]] };
    const COLORS = ['#d8372c', '#2f7fc1', '#f4f4ef', '#e9a82b', '#3f8a63', '#7a5fc1', '#222a33'];

    function refreshRoads() {
      let count = 0; for (let i = 0; i < game.road.length; i++) if (game.road[i]) count++;
      if (count === roadKey) return;
      roadKey = count; roadTiles = [];
      for (let i = 0; i < game.road.length; i++) if (game.road[i]) roadTiles.push(i);
    }
    const isRoad = (x, y) => world.inside(x, y) && game.road[y * W + x];
    function nextTile(a) {
      const opts = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => isRoad(a.tx + dx, a.ty + dy));
      if (!opts.length) return false;
      const forward = opts.filter(([dx, dy]) => !(dx === -a.dx && dy === -a.dy));
      const pool = forward.length ? forward : opts;
      const straight = pool.find(([dx, dy]) => dx === a.dx && dy === a.dy);
      const [dx, dy] = straight && rnd() < 0.75 ? straight : pool[Math.floor(rnd() * pool.length)];
      a.dx = dx; a.dy = dy; a.tx += dx; a.ty += dy;
      return true;
    }
    function spawn(kind) {
      if (!roadTiles.length) return;
      const i = roadTiles[Math.floor(rnd() * roadTiles.length)];
      const a = { kind, x: i % W, y: (i / W) | 0, dx: 0, dy: 0, color: COLORS[Math.floor(rnd() * COLORS.length)], speed: kind === 'car' ? 2.4 + rnd() : 0.7 + rnd() * 0.4 };
      a.tx = a.x; a.ty = a.y;
      if (nextTile(a)) agents.push(a);
    }

    function flame(g, x, y, sc, seed) {
      const t = tm * 9 + seed * 1.7, h = (5 + Math.sin(t) * 2) * sc;
      g.fillStyle(0xe0392b, 0.95); g.fillRect(x - 2 * sc, y - h * 0.7, 4 * sc, h * 0.7);
      g.fillStyle(0xff8a1f, 1); g.fillRect(x - 1.4 * sc, y - h, 3 * sc, h * 0.8);
      g.fillStyle(0xffd23f, 1); g.fillRect(x - 0.7 * sc, y - h * 0.6, 1.5 * sc, h * 0.5);
    }

    function crane(g, b, d, t) {
      const x0 = b.x * TS, y0 = b.y * TS, w = d.w * TS, h = d.h * TS, p = b.progress;
      const top = y0 - TOP + (1 - p) * (h + TOP);
      // леса вокруг растущего здания
      g.lineStyle(1, 0x5a4a2a, 1);
      [x0 - 1, x0 + w + 1].forEach(x => g.lineBetween(x, y0 + h, x, top));
      for (let y = y0 + h - 5; y > top; y -= 7) { g.lineBetween(x0 - 1, y, x0 + w + 1, y); }
      g.fillStyle(0xe0b04a, 1); g.fillRect(x0 - 2, top - 2, w + 4, 2);
      // кран
      const tx = x0 + w + 3, base = y0 + h, tower = Math.max(46, h + 34);
      g.fillStyle(0x3a3f46, 1); g.fillRect(tx - 5, base - 3, 12, 4);
      g.fillStyle(0xf0b429, 1); g.fillRect(tx - 1, base - tower, 3, tower);
      for (let y = base - tower + 3; y < base - 3; y += 6) { g.lineStyle(1, 0x3a3f46, 1); g.lineBetween(tx - 1, y, tx + 2, y + 5); }
      const a = Math.sin(t * 1.7 + b.id) * 0.9, L = 34, jx = tx - Math.cos(a) * L, jy = base - tower - 1;
      g.lineStyle(3, 0xf0b429, 1); g.lineBetween(tx + 10, jy, tx - Math.cos(a) * L, jy + Math.sin(a) * 2);
      g.fillStyle(0x333a42, 1); g.fillRect(tx + 6, jy - 1, 8, 5); g.fillStyle(0x4a90b8, 1); g.fillRect(tx - 2, jy - 5, 5, 4);
      const trolley = tx - Math.cos(a) * L * (0.35 + 0.3 * Math.sin(t * 0.9));
      const hook = Math.min(base - 8, top - 4 + 10 + 10 * Math.sin(t * 2.3 + 1));
      g.lineStyle(1, 0x222222, 1); g.lineBetween(trolley, jy + 1, trolley, hook);
      g.fillStyle(0xd8372c, 1); g.fillRect(trolley - 3, hook, 7, 4);
      // искры сварки и пыль
      if (((t * 8) | 0) % 2) { g.fillStyle(0xfff3a0, 1); g.fillRect(x0 + 4 + R.hash((t * 6) | 0, b.id, 1) * (w - 8), top + 1, 2, 2); }
      g.fillStyle(0xcdbf9a, 0.5);
      for (let k = 0; k < 4; k++) { const q = (t * 0.8 + k * 0.25) % 1; g.fillCircle(x0 + 6 + k * (w - 12) / 3, y0 + h - q * 8, 2 + q * 3); }
      // полоса стройки
      g.fillStyle(0x1b222a, 1); g.fillRect(x0 + 2, top - 9, w - 4, 4);
      g.fillStyle(0x8ce05a, 1); g.fillRect(x0 + 3, top - 8, Math.round((w - 6) * p), 2);
    }

    function draw(g, cam, dt, season, night) {
      tm += dt; g.clear();
      const Q = { low: 0.3, medium: 0.65, high: 1 }[cfg.quality] || 1;
      const a = cam.toWorld(0, 0), z = cam.toWorld(cam.viewW, cam.viewH);
      const vis = (x, y, m = 64) => x > a.x - m && x < z.x + m && y > a.y - m && y < z.y + m;
      refreshRoads();

      // Вода мерцает.
      if (cam.zoom > 0.7 && Q > 0.5) for (const [x, y, ph] of water) {
        if (!vis(x * TS, y * TS, 16)) continue;
        const v = Math.sin(tm * 2.2 + ph);
        if (v > 0.45) { g.fillStyle(0xffffff, (v - 0.45) * 0.9); g.fillRect(x * TS + 3, y * TS + 7, 5, 1); g.fillRect(x * TS + 5, y * TS + 8, 3, 1); }
      }

      // Здания: стройка, значки, дым, техника.
      game.buildings.forEach(b => {
        const d = EG.BUILDINGS[b.type], x0 = b.x * TS, y0 = b.y * TS, w = d.w * TS, h = d.h * TS;
        if (!vis(x0, y0, 80)) return;
        if (b.progress < 1) return crane(g, b, d, tm);
        if (b.owner !== 0 && b.owner !== undefined) { /* чужие здания рисуются так же */ }
        if (b.status !== 'работает') {
          const bad = b.status.startsWith('склад') || b.status.startsWith('не хватает') ? 0xf0b429 : 0xe0392b, bob = Math.sin(tm * 5) * 1.5;
          g.fillStyle(0xffffff, 1); g.fillRect(x0 + w / 2 - 6, y0 - 15 + bob, 12, 13);
          g.fillStyle(bad, 1); g.fillRect(x0 + w / 2 - 5, y0 - 14 + bob, 10, 11);
          g.fillStyle(0xffffff, 1); g.fillRect(x0 + w / 2 - 1, y0 - 12 + bob, 2, 5); g.fillRect(x0 + w / 2 - 1, y0 - 5 + bob, 2, 2);
        } else {
          (SMOKERS[b.type] || []).forEach(([sx, sy], k) => { if (rnd() < dt * 3) smoke.push({ x: x0 + Math.min(sx, w - 4), y: y0 + sy - TOP / 2, age: 0, vx: 4 + rnd() * 4, r: 2 + k }); });
          if (b.type === 'townhall') { // флаг колышется
            const fx = x0 + 24, fy = y0 - 9 + 0;
            g.fillStyle(0xffcf4a, 1); for (let i = 0; i < 8; i++) g.fillRect(fx + 1 + i, fy + Math.round(Math.sin(tm * 6 - i * 0.8) * 1.4), 1, 5);
          }
          if (b.type === 'barracks') for (let i = 0; i < 6; i++) { // строй солдат ходит перед базой
            const q = (tm * 14 + i * 7) % (w + 20) - 10;
            g.fillStyle(0x2d3a22, 1); g.fillRect(x0 + q, y0 + h - 3 + (i % 2), 2, 3); g.fillStyle(0xe6c9a0, 1); g.fillRect(x0 + q, y0 + h - 4 + (i % 2), 2, 1);
          }
          if (b.type === 'tankplant') {
            const q = (Math.sin(tm * 0.6 + b.id) + 1) / 2 * (w - 14);
            g.fillStyle(0x2f3626, 1); g.fillRect(x0 + q, y0 + h - 8, 12, 6); g.fillStyle(0x4f5a3c, 1); g.fillRect(x0 + q + 1, y0 + h - 9, 8, 5); g.fillStyle(0x2f3626, 1); g.fillRect(x0 + q + 6, y0 + h - 8, 8, 1);
          }
          if (b.type === 'airdefense') { const r = tm * 1.5; g.lineStyle(2, 0xc0392b, 1); g.lineBetween(x0 + 8, y0 + 6, x0 + 8 + Math.cos(r) * 7, y0 + 6 - Math.abs(Math.sin(r)) * 9); }
          if ((b.type === 'airbase' || b.type === 'airport') && !jets.some(j => j.id === b.id)) jets.push({ id: b.id, t: rnd() * 8 });
          if (b.type === 'rocketbase') { // пусковые: ракета встаёт и уходит
            [0, 1].forEach(k => { const x = x0 + 4 + k * 20, y = y0 + h - 7; g.fillStyle(0x2f3626, 1); g.fillRect(x, y, 14, 5); g.fillStyle(0x4f5a3c, 1); g.fillRect(x + 1, y - 1, 9, 4); g.fillStyle(0x15181c, 1); g.fillRect(x + 2, y + 5, 3, 1); g.fillRect(x + 9, y + 5, 3, 1);
              const cyc = (tm + b.id * 2.3 + k * 4) % 12; const up = cyc < 3 ? Math.min(1, cyc) : 0;
              if (up > 0) { g.fillStyle(0xcfd5d9, 1); g.fillRect(x + 3 - up * 2, y - 2 - 11 * up, 3, 10 * up + 2); g.fillStyle(0xc0392b, 1); g.fillRect(x + 3 - up * 2, y - 3 - 11 * up, 3, 2); }
              if (cyc > 3 && cyc < 3.8) { const q = (cyc - 3) * 70; g.fillStyle(0xffb347, 1); g.fillRect(x + 1, y - 12 - q, 3, 5); g.fillStyle(0xe8edf1, 0.6); g.fillCircle(x + 2, y - 8 - q * 0.5, 3); }
            });
          }
          if (b.type === 'dronefactory') for (let k = 0; k < 3; k++) { // дроны кружат над заводом
            const a = tm * 1.8 + k * 2.1 + b.id, dx = x0 + w / 2 + Math.cos(a) * (w / 2 + 4), dy = y0 - 4 + Math.sin(a * 1.3) * 8;
            g.fillStyle(0x15181c, 1); g.fillRect(dx - 2, dy, 5, 1); g.fillRect(dx, dy - 1, 1, 3);
            g.fillStyle(0xdfe6ea, 0.7); g.fillRect(dx - 3 + (((tm * 30) | 0) % 2) * 4, dy - 1, 2, 1);
          }
          if (b.type === 'shipyard') for (let k = 0; k < Math.min(3, 1 + Math.floor(game.countries[b.owner].army.ships)); k++) { // корабли выходят в море
            const q = (Math.sin(tm * 0.35 + k * 2 + b.id) + 1) / 2, sx = x0 + 6 + q * (w - 22), sy = y0 + h - 11 + k * 3;
            g.fillStyle(0x000000, 0.25); g.fillRect(sx + 1, sy + 4, 16, 2); g.fillStyle(0x5d6770, 1); g.fillRect(sx, sy, 16, 4); g.fillStyle(0x8a949c, 1); g.fillRect(sx + 3, sy - 3, 6, 3); g.fillStyle(0x3a4148, 1); g.fillRect(sx + 11, sy - 2, 4, 2);
            g.fillStyle(0xffffff, 0.5); g.fillRect(sx - 5, sy + 2, 5, 1);
          }
          if (b.type === 'outpost') { const fx = x0 + 22, fy = y0 - 9; g.fillStyle(0x2f7a45, 1); for (let i = 0; i < 8; i++) g.fillRect(fx + i, fy + Math.round(Math.sin(tm * 6 - i * 0.8) * 1.3), 1, 5); }
          if (b.type === 'institute') { g.fillStyle(0x9fd3ea, 0.5 + 0.4 * Math.sin(tm * 3)); g.fillCircle(x0 + 30, y0 + 6 - 14 + 14, 2); }
          if (b.type === 'port') { const q = (tm * 5) % (w + 30); g.fillStyle(0x1b222a, 1); g.fillRect(x0 + w - q, y0 + h + 5, 14, 5); g.fillStyle(0xd8372c, 1); g.fillRect(x0 + w - q + 2, y0 + h + 3, 8, 3); }
        }
        if (b.flash > 0) { b.flash -= dt; g.fillStyle(0xffffff, Math.max(0, b.flash) * 1.2); g.fillRect(x0, y0 - TOP + 6, w, h + TOP - 6); }
      });

      // Самолёты взлетают с полосы.
      jets.forEach(j => {
        const b = game.buildings.get(j.id); if (!b) return;
        const d = EG.BUILDINGS[b.type], x0 = b.x * TS, y0 = b.y * TS, w = d.w * TS, h = d.h * TS;
        j.t += dt; const c = j.t % 9;
        if (c > 5) return;
        const f = c / 5, px = x0 + 4 + f * (w + 120), lift = Math.max(0, f - 0.35) * 70, py = y0 + h - 9 - lift * 0.6;
        g.fillStyle(0x000000, 0.25); g.fillRect(px - 8, y0 + h - 7, 14 - lift * 0.1, 2);
        g.fillStyle(0xdfe6ea, 1); g.fillRect(px - 8, py - 1, 16, 3); g.fillRect(px - 2, py - 6, 4, 13); g.fillStyle(0x4a90b8, 1); g.fillRect(px + 4, py - 1, 3, 1);
        g.fillStyle(0xffb347, 0.8); g.fillRect(px - 12, py, 4, 1);
      });

      // Дым.
      for (let i = smoke.length - 1; i >= 0; i--) {
        const s = smoke[i]; s.age += dt; s.x += s.vx * dt; s.y -= 12 * dt;
        if (s.age > 2.4 || smoke.length > 160 * Q) { smoke.splice(i, 1); continue; }
        g.fillStyle(s.dark ? 0x35383d : 0xe8edf1, (s.dark ? 0.7 : 0.55) * (1 - s.age / 2.4)); g.fillCircle(s.x, s.y, s.r + s.age * 2.2);
      }

      // Машины и люди на дорогах.
      spawnT += dt;
      if (spawnT > 0.4) {
        spawnT = 0;
        const cars = agents.filter(q => q.kind === 'car').length, walkers = agents.length - cars;
        if (cars < Math.min(36 * Q, roadTiles.length / 6)) spawn('car');
        if (game.countries[game.me].pop > 200 && walkers < Math.min(40 * Q, roadTiles.length / 4)) spawn('walk');
      }
      for (let i = agents.length - 1; i >= 0; i--) {
        const q = agents[i];
        if (!isRoad(q.tx, q.ty)) { agents.splice(i, 1); continue; }
        let step = q.speed * dt;
        while (step > 0) {
          const dx = q.tx - q.x, dy = q.ty - q.y, dist = Math.hypot(dx, dy);
          if (dist <= step) { q.x = q.tx; q.y = q.ty; step -= dist; if (!nextTile(q)) { agents.splice(i, 1); break; } }
          else { q.x += dx / dist * step; q.y += dy / dist * step; step = 0; }
        }
        if (!agents[i] || agents[i] !== q) continue;
        const cx = q.x * TS + 8, cy = q.y * TS + 8;
        if (!vis(cx, cy, 16)) continue;
        const off = q.kind === 'car' ? 3 : 6.5, ox = -q.dy * off, oy = q.dx * off, c = parseInt(q.color.substr(1), 16);
        if (q.kind === 'car') {
          const horiz = q.dx !== 0, wd = horiz ? 7 : 4, ht = horiz ? 4 : 7;
          g.fillStyle(0x000000, 0.3); g.fillRect(cx + ox - wd / 2 + 1, cy + oy - ht / 2 + 1, wd, ht);
          g.fillStyle(c, 1); g.fillRect(cx + ox - wd / 2, cy + oy - ht / 2, wd, ht);
          g.fillStyle(0x9fd3ea, 1); g.fillRect(cx + ox - (horiz ? 0 : 1.5) + q.dx * 1, cy + oy - (horiz ? 1.5 : 0) + q.dy * 1, horiz ? 2 : 3, horiz ? 3 : 2);
          g.fillStyle(0xfff3a0, 1); g.fillRect(cx + ox + q.dx * 3, cy + oy + q.dy * 3, 1, 1);
        } else {
          g.fillStyle(c, 1); g.fillRect(cx + ox - 1, cy + oy - 1, 2, 2); g.fillStyle(0xe6c9a0, 1); g.fillRect(cx + ox - 1, cy + oy - 2, 2, 1);
        }
      }

      // Вспышки при окончании стройки.
      for (let i = bursts.length - 1; i >= 0; i--) {
        const s = bursts[i]; s.t += dt;
        if (s.t > 1) { bursts.splice(i, 1); continue; }
        g.lineStyle(2, 0xfff3a0, 1 - s.t); g.strokeCircle(s.x, s.y, s.t * s.r);
        for (let k = 0; k < 10; k++) { const ang = k * 0.628 + s.t, rr = s.t * s.r * 0.8; g.fillStyle(k % 2 ? 0xffd23f : 0xffffff, 1 - s.t); g.fillRect(s.x + Math.cos(ang) * rr, s.y + Math.sin(ang) * rr - s.t * 8, 2, 2); }
      }

      // События войны.
      while (game.events.length) {
        const e = game.events.shift();
        if (e.type === 'boom') booms.push({ x: e.x * TS, y: e.y * TS, t: 0, size: e.size || 2 });
        else if (e.type === 'intercept') puffs.push({ x: e.x * TS, y: e.y * TS, t: 0 });
        else if (e.type === 'battle') for (let k = 0; k < 6; k++) booms.push({ x: e.x * TS + (k - 3) * 6, y: e.y * TS + (k % 2) * 8, t: -k * 0.12, size: 1 });
      }
      // Руины и пожары.
      game.ruins.forEach(r => {
        const x0 = r.x * TS, y0 = r.y * TS, w = r.w * TS, h = r.h * TS;
        if (!vis(x0, y0, 40)) return;
        g.fillStyle(0x2b2b2e, 1); g.fillRect(x0 + 1, y0 + h * 0.3, w - 2, h * 0.7);
        g.fillStyle(0x4a4a50, 1); for (let k = 0; k < 5; k++) g.fillRect(x0 + 3 + R.hash(k, r.x, 3) * (w - 8), y0 + h * 0.4 + R.hash(k, r.y, 4) * h * 0.4, 4, 3);
        if (game.day - r.day < 40) for (let k = 0; k < 3; k++) flame(g, x0 + 6 + k * (w - 12) / 2, y0 + h * 0.55, 1 + (k % 2) * 0.3, k);
      });
      game.buildings.forEach(b => {
        if (b.progress < 1 || b.hp === undefined || b.hp >= 100) return;
        const d = EG.BUILDINGS[b.type], x0 = b.x * TS, y0 = b.y * TS, w = d.w * TS, h = d.h * TS;
        if (!vis(x0, y0, 40)) return;
        if (b.hp < 70) for (let k = 0; k < (b.hp < 35 ? 4 : 2); k++) flame(g, x0 + 4 + R.hash(b.id, k, 8) * (w - 8), y0 + h * (0.2 + R.hash(b.id, k, 9) * 0.6), 1, k + b.id);
        if (b.hp < 70 && rnd() < dt * 4) smoke.push({ x: x0 + w / 2, y: y0, age: 0, vx: 3, r: 3, dark: true });
        g.fillStyle(0x1b222a, 1); g.fillRect(x0 + 2, y0 - 7, w - 4, 4);
        g.fillStyle(b.hp > 50 ? 0xf0b429 : 0xe0392b, 1); g.fillRect(x0 + 3, y0 - 6, (w - 6) * b.hp / 100, 2);
      });
      // Снаряды в полёте: тонкая линия траектории, огненный след, рой дронов, самолёты.
      game.war.flying.forEach(p => {
        const f = Math.min(1, p.t / p.dur), ax = p.ax * TS, ay = p.ay * TS, bx = p.tx * TS, by = p.ty * TS;
        if (!vis(ax, ay, 4000)) return;
        const lift = p.w === 'missiles' ? Math.min(70, Math.hypot(bx - ax, by - ay) * 0.18) : p.w === 'drones' ? 4 : 10;
        const at = q => ({ x: ax + (bx - ax) * q, y: ay + (by - ay) * q - Math.sin(Math.PI * q) * lift });
        g.lineStyle(1 / Math.max(0.5, cam.zoom), 0xffffff, 0.25); g.lineBetween(ax, ay, bx, by);
        const h = at(f);
        if (p.w === 'missiles' || p.w === 'ships') {
          for (let k = 1; k <= 7; k++) { const q = at(Math.max(0, f - k * 0.015)); g.fillStyle(k < 3 ? 0xffb347 : 0xdfe6ea, 0.8 - k * 0.1); g.fillCircle(q.x, q.y, 2.4 - k * 0.2); }
          g.fillStyle(0xffffff, 1); g.fillRect(h.x - 1.5, h.y - 1.5, 3, 3); g.fillStyle(0xff7a1a, 1); g.fillRect(h.x - 1, h.y - 1, 2, 2);
        } else if (p.w === 'drones') {
          const j = Math.sin(tm * 30 + p.tx * 7) * 2;
          g.fillStyle(0x15181c, 1); g.fillRect(h.x - 2 + j, h.y - 1, 5, 2); g.fillRect(h.x - 1 + j, h.y - 2, 3, 4);
          if (((tm * 8) | 0) % 2) { g.fillStyle(0xff3030, 1); g.fillRect(h.x + j, h.y, 1, 1); }
        } else {
          g.fillStyle(0x000000, 0.25); g.fillRect(h.x - 6, h.y + lift + 2, 12, 2);
          g.fillStyle(0xdfe6ea, 1); g.fillRect(h.x - 7, h.y - 1, 14, 3); g.fillRect(h.x - 2, h.y - 6, 4, 13); g.fillStyle(0xffb347, 0.8); g.fillRect(h.x - 11, h.y, 4, 1);
        }
      });
      // Перехват: белая вспышка и облачко.
      for (let i = puffs.length - 1; i >= 0; i--) {
        const q = puffs[i]; q.t += dt;
        if (q.t > 0.9) { puffs.splice(i, 1); continue; }
        g.lineStyle(2, 0xffffff, 1 - q.t); g.strokeCircle(q.x, q.y, 3 + q.t * 22);
        g.fillStyle(0xe8edf1, 0.8 - q.t); g.fillCircle(q.x, q.y, 6 + q.t * 10);
        g.fillStyle(0xfff3a0, 1 - q.t * 1.5); g.fillCircle(q.x, q.y, Math.max(0.1, 5 - q.t * 8));
      }
      // Взрывы.
      for (let i = booms.length - 1; i >= 0; i--) {
        const q = booms[i]; q.t += dt;
        if (q.t < 0) continue;
        if (q.t > 1.4) { booms.splice(i, 1); continue; }
        const rr = 8 * q.size, f = q.t / 1.4;
        g.fillStyle(0xff7a1a, 1 - f); g.fillCircle(q.x, q.y, rr * (0.4 + f * 1.1));
        g.fillStyle(0xffd23f, 1 - f * 1.2); g.fillCircle(q.x, q.y, rr * (0.8 - f * 0.6) + 1);
        g.fillStyle(0xffffff, Math.max(0, 0.9 - f * 3)); g.fillCircle(q.x, q.y, rr * 0.5);
        g.lineStyle(2, 0xffe9a8, 1 - f); g.strokeCircle(q.x, q.y, rr * (0.6 + f * 2.2));
        if (rnd() < dt * 8) smoke.push({ x: q.x + (rnd() - 0.5) * rr, y: q.y, age: 0, vx: 2, r: 4, dark: true });
      }

      // Облака отбрасывают тени, зимой идёт снег, осенью летят листья, весной дождь.
      g.fillStyle(0x0a1a2a, 0.1);
      if (Q > 0.5) clouds.forEach(c => {
        const wx = ((c.x * 1.4 + tm * 0.004 * c.s) % 1.4 - 0.2) * world.width * TS, wy = c.y * world.height * TS;
        if (vis(wx, wy, 200)) { g.fillEllipse(wx, wy, 120 * c.s, 50 * c.s); g.fillEllipse(wx + 50 * c.s, wy + 10, 80 * c.s, 36 * c.s); }
      });
      if (night > 0.02) { // ночь: город светится окнами
        g.fillStyle(0x0a1230, night * 0.62); g.fillRect(a.x - 20, a.y - 20, z.x - a.x + 40, z.y - a.y + 40);
        game.buildings.forEach(b => {
          if (b.progress < 1 || b.status !== 'работает') return;
          const d = EG.BUILDINGS[b.type], x0 = b.x * TS, y0 = b.y * TS;
          if (!vis(x0, y0, 40)) return;
          g.fillStyle(0xffd27a, night * 0.28); g.fillCircle(x0 + d.w * 8, y0 + d.h * 8, 14 + d.w * 6);
          g.fillStyle(0xffe9a8, night * 0.95);
          for (let k = 0; k < 3 + d.w * d.h; k++) g.fillRect(x0 + 3 + R.hash(b.id, k, 11) * (d.w * TS - 6), y0 + 2 + R.hash(b.id, k, 12) * (d.h * TS - 4), 2, 2);
        });
        if (Q > 0.5) for (let i = 0; i < roadTiles.length; i += 4) { const x = (roadTiles[i] % W) * TS + 8, y = ((roadTiles[i] / W) | 0) * TS + 8; if (vis(x, y, 8)) { g.fillStyle(0xffe08a, night * 0.55); g.fillCircle(x, y, 3.2); } }
      }
      if (season !== 'summer') weather.forEach((p, i) => {
        if (i > weather.length * Q) return;
        const sx = (p.x + (season === 'winter' ? Math.sin(tm + i) * 0.02 : tm * 0.05)) % 1, sy = (p.y + tm * (season === 'spring' ? 0.9 : 0.12) * p.v) % 1;
        const wp = cam.toWorld(((sx + 1) % 1) * cam.viewW, sy * cam.viewH), k = 1 / cam.zoom;
        if (season === 'winter') { g.fillStyle(0xffffff, 0.9); g.fillRect(wp.x, wp.y, 2 * k, 2 * k); }
        else if (season === 'autumn') { g.fillStyle(i % 2 ? 0xd97423 : 0xf2a638, 0.9); g.fillRect(wp.x, wp.y, 2.5 * k, 2 * k); }
        else { g.lineStyle(k, 0xbcd8ff, 0.5); g.lineBetween(wp.x, wp.y, wp.x - 2 * k, wp.y + 7 * k); }
      });
    }

    return { draw, burst(b) { const d = EG.BUILDINGS[b.type]; b.flash = 0.5; bursts.push({ x: b.x * TS + d.w * 8, y: b.y * TS + d.h * 8, t: 0, r: 40 + d.w * 8 }); } };
  };
})(typeof window !== 'undefined' ? window : globalThis);
