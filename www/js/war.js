(function (root) {
  'use strict';
  const EG = root.EG || (root.EG = {});

  // Как в ролике: баллистика бьёт далеко, дроны-камикадзе роем, ПВО перехватывает, флот и авиация добивают.
  EG.WEAPONS = {
    missiles: { name: 'Баллистические ракеты', unit: 'missiles', by: ['rocketbase'], range: 90, dmg: 80, splash: 2.5, rate: 2.5, loss: 1, vis: 10, key: 'm' },
    drones:   { name: 'Дроны-камикадзе', unit: 'drones', by: ['dronefactory'], range: 40, dmg: 25, splash: 0, rate: 8, loss: 1, vis: 14, key: 'd' },
    jets:     { name: 'Авиаудар', unit: 'jets', by: ['airbase', 'airport'], range: 65, dmg: 45, splash: 1.5, rate: 4, loss: 0.1, vis: 6, key: 'j' },
    ships:    { name: 'Флот: залп', unit: 'ships', by: ['shipyard', 'port'], range: 55, dmg: 40, splash: 1.5, rate: 3, loss: 0.05, vis: 6, key: 's' }
  };
  EG.TARGETS = { any: 'Любые цели', army: 'Военные объекты', economy: 'Экономика', city: 'Города', capital: 'Дворец правительства' };

  EG.extensions = EG.extensions || [];
  EG.extensions.push(function (game) {
    const BUILDINGS = EG.BUILDINGS, world = game.world;
    game.war = { flying: [] };
    const center = b => { const d = BUILDINGS[b.type]; return { x: b.x + d.w / 2, y: b.y + d.h / 2 }; };
    const kindOf = b => { const d = BUILDINGS[b.type]; return b.type === 'townhall' ? 'capital' : d.cat === 'army' ? 'army' : d.cat === 'home' || d.cat === 'social' ? 'city' : 'economy'; };

    game.weapon = (k, w) => {
      const W = EG.WEAPONS[w], f = W.key;
      return { name: W.name, range: W.range + game.fx(k, f + 'range'), dmg: W.dmg * (1 + game.fx(k, f + 'dmg')), splash: W.splash, evade: game.fx(k, f + 'evade'), rate: W.rate, vis: W.vis, loss: W.loss, by: W.by };
    };
    game.launchers = (k, w) => [...game.buildings.values()].filter(b => b.owner === k && b.progress >= 1 && EG.WEAPONS[w].by.includes(b.type));

    // Какие цели достижимы и откуда.
    game.targets = (a, b, w, category) => {
      const W = game.weapon(a, w), launch = game.launchers(a, w).map(center), out = [];
      if (!launch.length) return { error: 'Нет пусковых: постройте ' + EG.WEAPONS[w].by.map(t => BUILDINGS[t].name).join(' или ') };
      game.buildings.forEach(t => {
        if (t.owner !== b || t.progress < 1) return;
        if (category !== 'any' && kindOf(t) !== category) return;
        const c = center(t); let best = null, bd = 1e9;
        for (const l of launch) { const dd = Math.hypot(l.x - c.x, l.y - c.y); if (dd < bd) { bd = dd; best = l; } }
        if (bd <= W.range) out.push({ b: t, from: best, dist: bd });
      });
      if (!out.length) return { error: 'Целей нет в зоне поражения (дальность ' + Math.round(W.range) + ' клеток)' };
      return { list: out, weapon: W };
    };

    game.strike = (a, b, w, count, category) => {
      if (!game.atWar(a, b)) return { error: 'Сначала нужна война' };
      const A = game.countries[a], B = game.countries[b], W = EG.WEAPONS[w];
      count = Math.min(Math.floor(count), Math.floor(A.army[W.unit]));
      if (count < 1) return { error: 'Нет такого оружия на складе' };
      const t = game.targets(a, b, w, category);
      if (t.error) return t;
      const pvo = Math.floor(B.army.pvo) * t.weapon.rate * (1 + game.fx(b, 'pvo')) * (1 - t.weapon.evade);
      const ratio = Math.min(0.95, pvo / count), nVis = Math.min(count, t.weapon.vis), weight = count / nVis;
      const down = Math.round(ratio * nVis), flags = Array.from({ length: nVis }, (_, i) => i < down).sort(() => Math.random() - 0.5);
      A.army[W.unit] -= count * W.loss;
      for (let i = 0; i < nVis; i++) {
        const pick = t.list[Math.floor(Math.random() * t.list.length)], c = center(pick.b);
        const spread = w === 'drones' ? 1.2 : 0.4;
        game.war.flying.push({ id: (game.war.seq = (game.war.seq || 0) + 1), w, ax: pick.from.x, ay: pick.from.y, tx: c.x + (Math.random() - 0.5) * spread, ty: c.y + (Math.random() - 0.5) * spread, t: 0,
          dur: Math.min(9, 1.6 + pick.dist * 0.06), icept: flags[i], weight: weight, dmg: t.weapon.dmg * weight, splash: t.weapon.splash, target: pick.b.id, att: a, def: b });
      }
      game.events.push({ type: 'launch', a });
      game.notify(b, EG.WEAPONS[w].name + ' от ' + game.countryName(a) + ': ' + count + ' шт., ПВО перехватит ~' + Math.round(ratio * 100) + '%', 'war');
      game.addRel(a, b, -5);
      return { ok: true, text: 'Запущено ' + count + ' (' + EG.WEAPONS[w].name.toLowerCase() + '), ПВО врага перехватит ~' + Math.round(ratio * 100) + '%' };
    };

    // Полёт и попадания в реальном времени.
    game.warStep = dt => {
      const list = game.war.flying;
      for (let i = list.length - 1; i >= 0; i--) {
        const p = list[i]; p.t += dt;
        const end = p.icept ? p.dur * 0.6 : p.dur;
        if (p.t < end) continue;
        list.splice(i, 1);
        const f = end / p.dur, x = p.ax + (p.tx - p.ax) * f, y = p.ay + (p.ty - p.ay) * f;
        if (p.icept) { game.events.push({ type: 'intercept', x, y }); continue; }
        game.events.push({ type: 'boom', x: p.tx, y: p.ty, size: p.w === 'missiles' ? 3 : p.w === 'drones' ? 1 : 2 });
        const b = game.buildings.get(p.target);
        const hit = [];
        if (b) hit.push([b, p.dmg]);
        if (p.splash) game.buildings.forEach(o => {
          if (o === b || o.owner !== p.def) return;
          const c = center(o);
          if (Math.hypot(c.x - p.tx, c.y - p.ty) <= p.splash) hit.push([o, p.dmg * 0.5]);
        });
        hit.forEach(([o, dmg]) => game.damage(o, dmg));
      }
    };

    // Наземный штурм у границы: победитель сдвигает границу.
    game.assault = (a, b, frac) => {
      if (!game.atWar(a, b)) return { error: 'Сначала нужна война' };
      if (!game.touching(a, b)) return { error: 'Государства не граничат: штурм возможен только у общей границы' };
      const A = game.countries[a], B = game.countries[b];
      const sA = Math.floor(A.army.soldiers * frac), tA = Math.floor(A.army.tanks * frac);
      const atk = sA + tA * 40 * (1 + game.fx(a, 'armor'));
      if (atk < 20) return { error: 'Слишком мало войск для штурма' };
      const def = Math.max(5, (B.army.soldiers + B.army.tanks * 40 * (1 + game.fx(b, 'armor'))) * 1.25 + B.army.pvo * 10);
      const r = atk / def;
      const la = r >= 1 ? 0.12 + 0.1 / r : Math.min(0.9, 0.5 + 0.3 * (1 - r)), ld = r >= 1 ? 0.35 + 0.25 * Math.min(1, r - 1) : 0.1 + 0.25 * r;
      A.army.soldiers -= sA * la; A.army.tanks -= tA * la;
      B.army.soldiers *= 1 - ld; B.army.tanks *= 1 - ld;
      const W = world.width, H = world.height, front = [];
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        if (world.owner[y * W + x] !== b) continue;
        if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => world.inside(x + dx, y + dy) && world.owner[(y + dy) * W + x + dx] === a)) front.push([x, y]);
      }
      if (!front.length) return { error: 'Линия фронта не найдена' };
      const [fx, fy] = front[Math.floor(Math.random() * front.length)];
      game.events.push({ type: 'battle', x: fx, y: fy });
      let text = 'Штурм не удался: потеряно ' + Math.round(sA * la) + ' солдат и ' + Math.round(tA * la) + ' танков';
      if (r >= 1.15) {
        const rad = 3 + Math.min(4, (r - 1) * 4);
        let tiles = 0;
        for (let y = Math.max(0, Math.floor(fy - rad)); y <= Math.min(H - 1, Math.ceil(fy + rad)); y++)
          for (let x = Math.max(0, Math.floor(fx - rad)); x <= Math.min(W - 1, Math.ceil(fx + rad)); x++)
            if ((x - fx) ** 2 + (y - fy) ** 2 <= rad * rad && world.owner[y * W + x] === b) { world.owner[y * W + x] = a; tiles++; }
        [...game.buildings.values()].forEach(o => {
          if (o.owner !== b) return;
          const c = center(o);
          if (world.owner[Math.floor(c.y) * W + Math.floor(c.x)] === a) { o.owner = a; o.hp = Math.min(o.hp || 100, 40); } // захваченные здания переходят к победителю
        });
        world.version++; game.updateBorders(); game.events.push({ type: 'territory' });
        text = 'Победа! Граница сдвинута: захвачено ' + tiles + ' клеток';
      }
      game.notify(b, 'Штурм от ' + game.countryName(a) + (r >= 1.15 ? ': потеряна земля!' : ' отбит'), 'war');
      game.addRel(a, b, -3);
      return { ok: true, text, win: r >= 1.15 };
    };
  });
})(typeof window !== 'undefined' ? window : globalThis);
