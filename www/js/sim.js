(function (root) {
  'use strict';
  const EG = root.EG || (root.EG = {});
  if (typeof module !== 'undefined') { require('./catalog.js'); require('./world.js'); }
  const { BUILDINGS, ROAD, RES, UNITS, DEPOSITS, BRIDGE_FACTOR, BUILD_SECONDS } = EG;
  const T = EG.T, O = EG.O;
  const WAGE = 400, DEBT_RATE = 0.02, BASE_STORAGE = 600, EXPORT_PRICE = 0.5;
  const MONTHS = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
  function createGame(world) {
    const W = world.width, H = world.height, n = W * H;
    const road = new Uint8Array(n), cleared = new Uint8Array(n);
    const occupied = new Int32Array(n);
    const game = {
      world, road, cleared, occupied, buildings: new Map(), nextId: 1,
      day: 60, // 1 марта первого года
      ruins: [], events: [], notes: [], hooks: [],
      countries: world.countries.map(() => ({
        money: EG.CONFIG.START_BUDGET, pop: 1000, army: Object.fromEntries(Object.keys(UNITS).map(u => [u, 0])), military: 0, might: 0, tax: 0.2, satisfaction: 60,
        tech: { done: {}, cur: null, prog: 0 }, bonus: 1,
        stocks: { wood: 100, stone: 100, metal: 40, coal: 60, oil: 0, gas: 0, fuel: 0, food: 300, materials: 300, goods: 40 },
        month: emptyFlow(), last: null, gdpPrev: 0, growth: 0, info: null
      }))
    };
    function emptyFlow() { return { income: { tax: 0, business: 0, sales: 0, export: 0 }, expense: { upkeep: 0, roads: 0, army: 0, social: 0, interest: 0, construction: 0 }, made: {}, used: {}, gdp: 0 }; }

    const at = (x, y) => y * W + x;
    const each = (b, fn) => { const d = BUILDINGS[b.type]; for (let y = b.y; y < b.y + d.h; y++) for (let x = b.x; x < b.x + d.w; x++) fn(x, y); };
    const around = (b, fn) => {
      const d = BUILDINGS[b.type];
      for (let x = b.x; x < b.x + d.w; x++) { fn(x, b.y - 1); fn(x, b.y + d.h); }
      for (let y = b.y; y < b.y + d.h; y++) { fn(b.x - 1, y); fn(b.x + d.w, y); }
    };

    // Сумма эффектов изученных технологий.
    game.fx = (k, key) => {
      const done = game.countries[k].tech.done; let v = 0;
      for (const t of EG.TECHS || []) if (done[t.id] && t.fx[key]) v += t.fx[key];
      return v;
    };
    game.notify = (k, text, kind) => { game.notes.push({ k, text, kind: kind || 'info', day: game.day }); if (game.notes.length > 60) game.notes.shift(); };

    // Кто из государств ведёт человек. В одиночной игре это 0, в сетевой — несколько.
    game.me = 0; game.humans = new Set([0]);
    game.setTax = (k, t) => { if (![0.1, 0.2, 0.3].includes(t)) return 'Недопустимая ставка'; game.countries[k].tax = t; return null; };
    game.date = () => ({ day: (game.day % 30) + 1, month: MONTHS[Math.floor(game.day / 30) % 12], year: Math.floor(game.day / 360) + 1 });
    game.season = () => { const m = Math.floor(game.day / 30) % 12; return m < 2 || m === 11 ? 'winter' : m < 5 ? 'spring' : m < 8 ? 'summer' : 'autumn'; };

    // Цена стройки: деньги + докупка недостающих стройматериалов с наценкой 50%.
    game.price = (type, k = 0) => {
      const d = BUILDINGS[type], have = Math.min(d.mat, Math.floor(game.countries[k].stocks.materials));
      const m = 1 + game.fx(k, 'build');
      return { money: Math.round((d.cost + (d.mat - have) * RES.materials[1] * 1.5) * m), materials: have };
    };

    game.check = (type, x, y, k = 0) => {
      const d = BUILDINGS[type];
      let needOk = !d.need || d.need === 'grass';
      if (d.unique && [...game.buildings.values()].some(b => b.type === type && b.owner === k)) return 'Уже построено';
      for (let ty = y; ty < y + d.h; ty++) for (let tx = x; tx < x + d.w; tx++) {
        if (!world.inside(tx, ty)) return 'За краем карты';
        const i = at(tx, ty), t = world.terrain[i];
        if (world.owner[i] !== k) return world.owner[i] === 255 ? 'Ничья земля: расширьте границы заставой' : 'Чужая территория';
        if (t === T.WATER) return 'Нельзя строить на воде';
        if (occupied[i]) return 'Место занято зданием';
        if (road[i]) return 'Мешает дорога';
        if (d.need === 'stone' && t === T.STONE) needOk = true;
        if (d.need === 'grass' && t !== T.GRASS && t !== T.FOREST) return 'Ферме нужна плодородная земля';
        if (DEPOSITS[world.deposit[i]] && DEPOSITS[world.deposit[i]][0] === d.need) needOk = true;
      }
      const near = (r, test) => {
        for (let ty = y - r; ty < y + d.h + r; ty++) for (let tx = x - r; tx < x + d.w + r; tx++)
          if (world.inside(tx, ty) && test(at(tx, ty))) return true;
        return false;
      };
      if (d.need === 'trees') { let c = 0; near(3, i => { if ((world.object[i] === O.PINE || world.object[i] === O.OAK) && !cleared[i]) c++; return false; }); needOk = c >= 6; }
      if (d.need === 'water') needOk = near(2, i => world.terrain[i] === T.WATER);
      if (!needOk) return { stone: 'Ставьте на каменистой земле', trees: 'Рядом нужен лес', water: 'Нужна вода рядом',
        coal: 'Ставьте на залежь угля', metal: 'Ставьте на залежь руды', oil: 'Ставьте на нефть', gas: 'Ставьте на газ' }[d.need];
      if (game.countries[k].money < game.price(type, k).money) return 'Не хватает денег';
      return null;
    };

    function clearTile(i, k) {
      if (!cleared[i] && world.object[i]) {
        if (world.object[i] === O.PINE || world.object[i] === O.OAK) game.countries[k].stocks.wood += 2;
        cleared[i] = 1;
      }
    }

    game.place = (type, x, y, k = 0, instant) => {
      const error = game.check(type, x, y, k);
      if (error) return { error };
      const c = game.countries[k], p = game.price(type, k);
      c.money -= p.money; c.stocks.materials -= p.materials; c.month.expense.construction += p.money;
      const b = { id: game.nextId++, type, x, y, owner: k, progress: instant ? 1 : 0, hp: 100, status: instant ? 'работает' : 'стройка', eff: 0 };
      game.buildings.set(b.id, b);
      { const dd = BUILDINGS[type]; world.claim(k, x + dd.w / 2, y + dd.h / 2, dd.claim || (type === 'townhall' ? 16 : 8)); }
      each(b, (tx, ty) => { occupied[at(tx, ty)] = b.id; clearTile(at(tx, ty), k); });
      return { building: b };
    };

    // Стройка идёт по настоящему времени: всегда 5 секунд, на любой скорости игры.
    game.build = seconds => {
      const done = [];
      game.buildings.forEach(b => {
        if (b.progress >= 1) return;
        b.progress = Math.min(1, b.progress + seconds / BUILD_SECONDS);
        if (b.progress > 0.9999) { b.progress = 1; done.push(b); }
      });
      if (done.length) game.refresh();
      return done;
    };
    game.demolish = b => { each(b, (x, y) => { occupied[at(x, y)] = 0; }); game.buildings.delete(b.id); };

    // Повреждения и руины.
    game.destroy = b => {
      const d = BUILDINGS[b.type], c = game.countries[b.owner];
      game.demolish(b);
      game.ruins.push({ x: b.x, y: b.y, w: d.w, h: d.h, day: game.day });
      if (d.housing) c.pop = Math.max(50, c.pop - Math.min(c.pop * 0.12, d.housing * 0.2));
      game.events.push({ type: 'boom', x: b.x + d.w / 2, y: b.y + d.h / 2, size: 2 });
      game.notify(b.owner, d.name + ' уничтожен(а)!', game.humans.has(b.owner) ? 'war' : 'info');
    };
    game.damage = (b, dmg) => { b.hp = (b.hp === undefined ? 100 : b.hp) - dmg; if (b.hp <= 0) { game.destroy(b); return true; } return false; };

    // Подъезд: кратчайший путь по свободным клеткам своей земли до ближайшей дороги.
    game.driveway = (start, k) => {
      // Цель: любая своя дорога или клетка вплотную ко Дворцу.
      const goal = new Uint8Array(n);
      game.buildings.forEach(t => { if (t.owner === k && t.type === 'townhall') around(t, (x, y) => { if (world.inside(x, y)) goal[at(x, y)] = 1; }); });
      const seen = new Uint8Array(n), qx = [start.x], qy = [start.y], prev = [-1];
      if (!world.inside(start.x, start.y)) return null;
      seen[at(start.x, start.y)] = 1;
      for (let q = 0; q < qx.length && q < 2500; q++) {
        const x = qx[q], y = qy[q], i = at(x, y);
        if (occupied[i] || world.owner[i] !== k || world.terrain[i] === T.WATER) continue;
        if (road[i] || goal[i]) { const path = []; for (let p = q; p >= 0; p = prev[p]) path.push({ x: qx[p], y: qy[p] }); return path.reverse().reverse(); }
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx, ny = y + dy;
          if (!world.inside(nx, ny) || seen[at(nx, ny)]) continue;
          seen[at(nx, ny)] = 1; qx.push(nx); qy.push(ny); prev.push(q);
        }
      }
      return null;
    };
    // Ставит здание и сразу тянет к нему дорогу. Если не вышло, всё возвращает.
    game.placeConnected = (type, x, y, k, instant) => {
      const c = game.countries[k], before = [c.money, c.stocks.materials, c.month.expense.construction];
      const res = game.place(type, x, y, k, instant);
      if (res.error) return res;
      const b = res.building, d = BUILDINGS[type];
      if (type !== 'townhall') {
        let route = null;
        const starts = [];
        for (let yy = y; yy < y + d.h; yy++) { starts.push({ x: x - 1, y: yy }, { x: x + d.w, y: yy }); }
        for (let xx = x; xx < x + d.w; xx++) { starts.push({ x: xx, y: y - 1 }, { x: xx, y: y + d.h }); }
        for (const st of starts) { const r = game.driveway(st, k); if (r && (!route || r.length < route.length)) route = r; }
        if (!route || game.buildRoad(route, k).error) { game.demolish(b); [c.money, c.stocks.materials, c.month.expense.construction] = before; return { error: 'Нет подъезда' }; }
      }
      return res;
    };

    // Путь дороги: сначала по горизонтали, потом по вертикали.
    // Путь для дороги из A в B. variant: 0 — сначала по горизонтали, 1 — сначала по вертикали, 2 — умный обход преград.
    const lPath = (a, b, vertFirst) => {
      const out = [{ x: a.x, y: a.y }];
      let { x, y } = a;
      const goX = () => { while (x !== b.x) { x += Math.sign(b.x - x); out.push({ x, y }); } };
      const goY = () => { while (y !== b.y) { y += Math.sign(b.y - y); out.push({ x, y }); } };
      if (vertFirst) { goY(); goX(); } else { goX(); goY(); }
      return out;
    };
    const smartPath = (a, b, k) => {
      const W = world.width, H = world.height, N = W * H, INF = 1e9;
      const dist = new Float64Array(N * 4).fill(INF), prev = new Int32Array(N * 4).fill(-1);
      const heap = []; // [cost, state]
      const push = (c, st) => { heap.push([c, st]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
      const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { let l = 2 * i + 1, r = l + 1, m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
      const D = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      const cost = i => {
        if (world.owner[i] !== k || occupied[i]) return INF;
        return road[i] ? 0.3 : world.terrain[i] === T.WATER ? 5 : 1;
      };
      const si = at(a.x, a.y), gi = at(b.x, b.y);
      if (cost(gi) >= INF || cost(si) >= INF) return null;
      for (let d = 0; d < 4; d++) { dist[si * 4 + d] = 0; push(0, si * 4 + d); }
      let end = -1, steps = 0;
      while (heap.length && steps++ < 60000) {
        const [c, st] = pop();
        if (c > dist[st]) continue;
        const i = st >> 2, d = st & 3;
        if (i === gi) { end = st; break; }
        const x = i % W, y = (i / W) | 0;
        for (let nd = 0; nd < 4; nd++) {
          const nx = x + D[nd][0], ny = y + D[nd][1];
          if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
          const ni = ny * W + nx, step = cost(ni);
          if (step >= INF) continue;
          const nc = c + step + (nd !== d ? 0.45 : 0), ns = ni * 4 + nd;
          if (nc < dist[ns]) { dist[ns] = nc; prev[ns] = st; push(nc, ns); }
        }
      }
      if (end < 0) return null;
      const out = [];
      for (let st = end; st >= 0; st = prev[st]) out.push({ x: (st >> 2) % W, y: ((st >> 2) / W) | 0 });
      return out.reverse();
    };
    game.path = (a, b, k = 0, variant = 0) => {
      if (variant === 2) return smartPath(a, b, k) || lPath(a, b, false);
      return lPath(a, b, variant === 1);
    };
    // Варианты пути: сначала те, что можно построить, самые дешёвые вперёд. Одинаковые не повторяются.
    game.pathOptions = (a, b, k = 0) => {
      const seen = new Set(), list = [];
      [0, 1, 2].forEach(v => {
        const tiles = game.path(a, b, k, v), sig = tiles.map(t => t.x + ',' + t.y).join(';');
        if (seen.has(sig)) return;
        seen.add(sig);
        const plan = game.planRoad(tiles, k);
        list.push({ tiles, plan, variant: v, turns: tiles.reduce((n, t, i) => n + (i > 1 && (t.x - tiles[i - 1].x !== tiles[i - 1].x - tiles[i - 2].x) ? 1 : 0), 0) });
      });
      list.sort((p, q) => (p.plan.error ? 1 : 0) - (q.plan.error ? 1 : 0) || (p.plan.cost || 0) - (q.plan.cost || 0) || p.turns - q.turns);
      return list;
    };
    game.planRoad = (tiles, k = 0) => {
      let cost = 0; const todo = [];
      for (const { x, y } of tiles) {
        if (!world.inside(x, y)) return { error: 'За краем карты' };
        const i = at(x, y);
        if (world.owner[i] !== k) return { error: 'Чужая территория' };
        if (occupied[i]) return { error: 'На пути здание' };
        if (road[i]) continue;
        cost += ROAD.cost * (world.terrain[i] === T.WATER ? BRIDGE_FACTOR : 1); todo.push({ x, y });
      }
      if (cost > game.countries[k].money) return { error: 'Не хватает денег', cost };
      return { cost, todo };
    };
    game.buildRoad = (tiles, k = 0) => {
      const plan = game.planRoad(tiles, k);
      if (plan.error) return plan;
      const c = game.countries[k];
      c.money -= plan.cost; c.month.expense.construction += plan.cost;
      for (const { x, y } of plan.todo) { road[at(x, y)] = 1; clearTile(at(x, y), k); }
      return plan;
    };
    game.removeRoad = (x, y, k = 0) => {
      const i = at(x, y);
      if (world.owner[i] !== k || !road[i]) return false;
      road[i] = 0; return true;
    };

    // Здание работает, если вдоль дорог соединено с Администрацией.
    function connect(list) {
      const seen = new Uint8Array(n), queue = [];
      const seed = (x, y) => { if (world.inside(x, y) && road[at(x, y)] && !seen[at(x, y)]) { seen[at(x, y)] = 1; queue.push(at(x, y)); } };
      list.forEach(b => { if (b.type === 'townhall' && b.progress >= 1) around(b, seed); });
      for (let q = 0; q < queue.length; q++) {
        const x = queue[q] % W, y = (queue[q] / W) | 0;
        seed(x + 1, y); seed(x - 1, y); seed(x, y + 1); seed(x, y - 1);
      }
      list.forEach(b => {
        b.linked = false;
        around(b, (x, y) => { if (world.inside(x, y) && seen[at(x, y)]) b.linked = true; });
      });
    }

    const NO_ROAD = 'нет дороги до Дворца правительства';

    function tickCountry(k) {
      const c = game.countries[k], list = [...game.buildings.values()].filter(b => b.owner === k);
      connect(list);
      const ready = list.filter(b => b.progress >= 1);
      const on = ready.filter(b => b.linked);
      list.forEach(b => { b.eff = 0; b.status = b.progress < 1 ? 'стройка' : b.linked ? 'работает' : NO_ROAD; });

      // Рабочие: сначала еда и управление, потом всё по порядку постройки.
      const workforce = Math.floor(c.pop * 0.6);
      let free = workforce, jobs = 0;
      const rank = b => (b.type === 'townhall' || b.type === 'farm' || b.type === 'port' ? 0 : 1);
      [...on].sort((a, b) => rank(a) - rank(b) || a.id - b.id).forEach(b => {
        const need = BUILDINGS[b.type].jobs, got = Math.min(need, free);
        free -= got; jobs += need;
        b.staff = (need ? got / need : 1) * Math.max(0.1, (b.hp === undefined ? 100 : b.hp) / 100);
        b.workers = got;
        if (got < need) b.status = got ? 'не хватает рабочих' : 'нет рабочих';
      });

      let logistics = 1, cap = BASE_STORAGE;
      on.forEach(b => { if (BUILDINGS[b.type].logistics) logistics += BUILDINGS[b.type].logistics * b.staff; });
      logistics = Math.min(1.6, logistics + game.fx(k, 'logi'));
      ready.forEach(b => { cap += BUILDINGS[b.type].storage || 0; });

      const take = (b, share) => {
        let f = share;
        for (const [r, q] of Object.entries(BUILDINGS[b.type].use || {})) {
          const need = q / 30;
          if (c.stocks[r] < need * f) { f = c.stocks[r] / need; b.status = 'нет сырья: ' + RES[r][0]; }
        }
        for (const [r, q] of Object.entries(BUILDINGS[b.type].use || {})) {
          const v = q / 30 * f; c.stocks[r] = Math.max(0, c.stocks[r] - v); c.month.used[r] = (c.month.used[r] || 0) + v; c.month.gdp -= v * RES[r][1];
        }
        return f;
      };
      const earn = (key, v) => { c.money += v; c.month.income[key] += v; };
      const pay = (key, v) => { c.money -= v; c.month.expense[key] += v; };

      // Производство.
      const season = game.season();
      on.filter(b => BUILDINGS[b.type].make).forEach(b => {
        let f = b.staff * logistics * (1 + game.fx(k, 'prod'));
        if (b.type === 'farm') f *= { winter: 0.6, spring: 1, summer: 1.2, autumn: 1.1 }[season] * (1 + game.fx(k, 'food'));
        f = take(b, f); b.eff = f;
        for (const [r, q] of Object.entries(BUILDINGS[b.type].make)) {
          const v = q / 30 * f; c.stocks[r] += v; c.month.made[r] = (c.month.made[r] || 0) + v; c.month.gdp += v * RES[r][1];
          earn('business', v * RES[r][1] * c.tax * 0.5);
        }
      });

      // Армия: базы набирают войска, пока есть место, сырьё и люди.
      const limits = Object.fromEntries(Object.keys(UNITS).map(u => [u, 0]));
      ready.forEach(b => { const d = BUILDINGS[b.type]; if (d.unit) limits[d.unit] += d.cap; });
      on.filter(b => BUILDINGS[b.type].unit).forEach(b => {
        const d = BUILDINGS[b.type], room = limits[d.unit] - c.army[d.unit];
        b.eff = b.staff;
        if (room <= 0) return;
        const f = take(b, b.staff);
        c.army[d.unit] += Math.min(room, d.rate / 30 * f);
      });
      for (const u of Object.keys(limits)) c.army[u] = Math.min(c.army[u], limits[u]);

      // Остальные здания просто работают в меру набранных людей.
      on.forEach(b => { const d = BUILDINGS[b.type]; if (!d.make && !d.unit) b.eff = b.staff; });

      // Излишки сверх половины склада сами продаются на мировом рынке.
      for (const r of Object.keys(RES)) {
        const extra = c.stocks[r] - cap * 0.5;
        if (extra > 0) { c.stocks[r] -= extra; earn('export', extra * RES[r][1] * (game.partners && game.partners(k) ? 0.75 : EXPORT_PRICE)); }
      }

      // Услуги и жильё.
      const sum = key => on.reduce((s, b) => s + (BUILDINGS[b.type][key] || 0) * b.eff, 0);
      const housing = on.reduce((s, b) => s + (BUILDINGS[b.type].housing || 0), 0);
      const cover = v => Math.min(1, v / Math.max(1, c.pop));
      const health = cover(sum('health')), school = cover(sum('school')), uni = cover(sum('uni')), safety = cover(sum('safety')), trade = cover(sum('trade'));
      const education = Math.min(1, school * 0.7 + uni * 0.3);

      // Потребление.
      const eat = c.pop * 0.1 / 30, fed = eat ? Math.min(1, c.stocks.food / eat) : 1;
      const ate = Math.min(c.stocks.food, eat); c.stocks.food -= ate; c.month.used.food = (c.month.used.food || 0) + ate;
      const sold = Math.min(c.stocks.goods, c.pop * 0.015 / 30 * trade);
      c.stocks.goods -= sold; c.month.used.goods = (c.month.used.goods || 0) + sold;

      // Деньги (один день = 1/30 месяца).
      const employed = workforce - free;
      earn('tax', employed * WAGE * (1 + education * 0.3 + game.fx(k, 'tax')) * c.tax * (c.bonus || 1) / 30);
      earn('sales', (sold * RES.goods[1] + ate * RES.food[1] * trade) * c.tax);
      earn('business', (Math.min(sum('business'), c.pop * 8) + Math.min(sum('tourism'), c.pop * 8)) * c.tax / 30);
      c.month.gdp += employed * WAGE / 30;
      pay('upkeep', ready.reduce((s, b) => s + BUILDINGS[b.type].upkeep, 0) / 30);
      let roads = 0;
      for (let i = 0; i < n; i++) if (road[i] && world.owner[i] === k) roads += ROAD.upkeep;
      pay('roads', roads / 30);
      pay('army', Object.entries(UNITS).reduce((s, [u, d]) => s + c.army[u] * d.upkeep, 0) / 30);
      pay('social', c.pop * 6 / 30);
      if (c.money < 0) pay('interest', -c.money * DEBT_RATE / 30);

      // Настроение и миграция.
      const homes = cover(housing), work = workforce ? employed / workforce : 1;
      const comfort = Math.min(12, sum('comfort'));
      const target = Math.max(0, Math.min(100, game.fx(k, 'sat') + homes * 28 + work * 22 + fed * 22 + health * 10 + education * 9 + safety * 8 + trade * 8 + comfort - (c.tax - 0.2) * 150));
      c.satisfaction += (target - c.satisfaction) * 0.1;
      if (c.satisfaction > 45 && housing > c.pop && fed >= 1)
        c.pop = Math.min(housing, c.pop + (c.pop * 0.2 + 120) * (c.satisfaction - 45) / 55 / 30);
      else if (c.satisfaction < 30 || fed < 0.5) c.pop = Math.max(100, c.pop - c.pop * 0.03 / 30);

      c.military = Object.entries(UNITS).reduce((s, [u, d]) => s + Math.floor(c.army[u]) * d.power * (u === 'tanks' ? 1 + game.fx(k, 'armor') : 1), 0);
      list.forEach(b => { if (b.hp !== undefined && b.hp < 100 && c.money > 0) b.hp = Math.min(100, b.hp + 1.5); });
      const gdp = (c.last ? c.last.gdp : 0) / 1000;
      c.might = Math.round(c.military + c.pop / 10 + gdp);
      c.info = { workforce, employed, jobs, unemployed: free, housing, health, education, safety, trade, fed, cap, homes, limits };
    }

    game.tick = () => {
      game.day++;
      game.countries.forEach((c, k) => tickCountry(k));
      game.ruins = game.ruins.filter(r => game.day - r.day < 120);
      (game.hooks || []).forEach(h => h());
      if (game.day % 30 === 0) game.countries.forEach(c => {
        c.growth = c.gdpPrev > 0 ? (c.month.gdp - c.gdpPrev) / c.gdpPrev : 0;
        c.gdpPrev = c.month.gdp; c.last = c.month; c.month = emptyFlow();
      });
    };
    // Связность и состояние без хода времени: сразу после стройки или сноса.
    game.refresh = () => {
      const list = [...game.buildings.values()];
      game.countries.forEach((c, k) => connect(list.filter(b => b.owner === k)));
      list.forEach(b => {
        if (b.progress < 1) b.status = 'стройка';
        else if (!b.linked) b.status = NO_ROAD;
        else if (b.status === 'стройка' || b.status === NO_ROAD) b.status = 'работает';
      });
    };

    const rle = arr => { const out = []; for (let i = 0; i < arr.length;) { let j = i; while (j < arr.length && arr[j] === arr[i]) j++; out.push(arr[i], j - i); i = j; } return out; };
    const unrle = (out, arr) => { let p = 0; for (let i = 0; i < out.length; i += 2) { arr.fill(out[i], p, p + out[i + 1]); p += out[i + 1]; } };
    game.save = () => JSON.stringify({ v: 3, seed: world.seed, day: game.day, nextId: game.nextId, countries: game.countries, dip: game.dip, ruins: game.ruins,
      owner: rle(world.owner), buildings: [...game.buildings.values()],
      tiles: [...Array(n).keys()].filter(i => road[i] || cleared[i]).map(i => [i, road[i], cleared[i]]) });
    game.load = text => {
      const s = JSON.parse(text);
      if (s.v !== 3 || s.seed !== world.seed || s.countries.length !== game.countries.length) return false;
      game.day = s.day; game.nextId = s.nextId; game.countries = s.countries; game.dip = s.dip; game.ruins = s.ruins || []; unrle(s.owner, world.owner); world.version++;
      road.fill(0); cleared.fill(0); occupied.fill(0); game.buildings.clear();
      s.tiles.forEach(([i, r, c]) => { road[i] = r; cleared[i] = c; });
      s.buildings.forEach(b => { game.buildings.set(b.id, b); each(b, (x, y) => { occupied[at(x, y)] = b.id; }); });
      return true;
    };
    (EG.extensions || []).forEach(f => f(game));
    return game;
  }

  EG.createGame = createGame;
  if (typeof module !== 'undefined') module.exports = { createGame };
})(typeof window !== 'undefined' ? window : globalThis);
