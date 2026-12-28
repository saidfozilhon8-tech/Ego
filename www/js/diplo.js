(function (root) {
  'use strict';
  const EG = root.EG || (root.EG = {});

  EG.extensions = EG.extensions || [];
  EG.extensions.push(function (game) {
    const N = game.countries.length, world = game.world, W = world.width, H = world.height;
    const mat = v => Array.from({ length: N }, () => Array(N).fill(v));
    game.dip = { truce: mat(0), rel: mat(0), treaty: mat(''), war: mat(false), offers: [], history: [], nextOffer: 1, touch: mat(false), strength: 0 };
    const D = () => game.dip;
    const name = k => world.countries[k].name;
    const set = (m, a, b, v) => { m[a][b] = v; m[b][a] = v; };
    const clamp = v => Math.max(-100, Math.min(100, v));
    const nameOf = name;
    game.countryName = nameOf;

    game.relation = (a, b) => D().rel[a][b];
    game.atWar = (a, b) => D().war[a][b];
    game.treaty = (a, b) => D().treaty[a][b];
    game.addRel = (a, b, v) => { const r = clamp(D().rel[a][b] + v); set(D().rel, a, b, r); };
    game.partners = k => D().treaty[k].some((t, j) => (t === 'trade' || t === 'alliance') && !D().war[k][j]);

    // Где государства соприкасаются: границы встают сами.
    game.updateBorders = () => {
      const t = mat(false), o = world.owner;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const a = o[y * W + x]; if (a === 255) continue;
        const r = x + 1 < W ? o[y * W + x + 1] : 255, d = y + 1 < H ? o[(y + 1) * W + x] : 255;
        if (r !== 255 && r !== a) { t[a][r] = t[r][a] = true; }
        if (d !== 255 && d !== a) { t[a][d] = t[d][a] = true; }
      }
      D().touch = t;
    };
    game.touching = (a, b) => D().touch[a][b];

    function incoming(from, to, type) {
      const d = D();
      if (d.offers.some(o => o.from === from && o.to === to && o.type === type)) return;
      d.offers.push({ id: d.nextOffer++, from, to, type, day: game.day });
      if (game.humans.has(to)) game.notify(to, nameOf(from) + (type === 'trade' ? ' предлагает торговое соглашение' : type === 'alliance' ? ' предлагает союз' : ' просит мира'), 'offer');
    }
    game.offer = incoming;

    function sign(a, b, type) {
      set(D().treaty, a, b, type); game.addRel(a, b, type === 'alliance' ? 10 : 6);
      [a, b].forEach(h => { if (game.humans.has(h)) game.notify(h, 'Договор: ' + nameOf(a) + ' и ' + nameOf(b) + (type === 'alliance' ? ' заключили союз' : ' заключили торговое соглашение'), 'good'); });
    }
    const aiAccepts = (me, from, type) => {
      const r = game.relation(me, from);
      if (game.atWar(me, from)) return false;
      if (type === 'trade') return r >= 15;
      if (type === 'alliance') return r >= 55 && game.countries[from].might > 0;
      return false;
    };

    // Предложения от игрока к ИИ.
    game.propose = (a, b, type) => {
      if (game.atWar(a, b)) return { error: 'Идёт война' };
      if (D().treaty[a][b] === type || (type === 'trade' && D().treaty[a][b] === 'alliance')) return { error: 'Уже есть такой договор' };
      if (game.humans.has(b)) { incoming(a, b, type); return { ok: 'Предложение отправлено: ' + nameOf(b) }; }
      if (aiAccepts(b, a, type)) { sign(a, b, type); return { ok: nameOf(b) + ' согласилось' }; }
      game.addRel(a, b, -2);
      return { error: nameOf(b) + ' отказалось (отношения ' + Math.round(game.relation(a, b)) + ', нужно ' + (type === 'trade' ? 15 : 55) + ')' };
    };
    game.answerOffer = (id, yes) => {
      const d = D(), i = d.offers.findIndex(o => o.id === id);
      if (i < 0) return;
      const o = d.offers.splice(i, 1)[0];
      if (!yes) { game.addRel(o.from, o.to, -3); return; }
      if (o.type === 'peace') game.makePeace(o.from, o.to, true); else sign(o.from, o.to, o.type);
    };
    game.gift = (a, b, amount) => {
      const c = game.countries[a];
      if (c.money < amount) return 'Не хватает денег';
      c.money -= amount; game.countries[b].money += amount; game.addRel(a, b, amount / 5000);
      if (game.humans.has(b)) game.notify(b, nameOf(a) + ' подарило вам ' + Math.round(amount).toLocaleString('ru-RU'), 'good');
      return null;
    };
    game.sanction = (a, b) => { game.addRel(a, b, -15); if (D().treaty[a][b]) { set(D().treaty, a, b, ''); } };
    game.declareWar = (a, b) => {
      if (a === b || game.atWar(a, b)) return 'Уже война';
      if (D().treaty[a][b] === 'alliance') return 'Нельзя напасть на союзника: сначала расторгните союз';
      if (D().treaty[a][b]) game.countries.forEach((c, j) => { if (j !== a && j !== b) game.addRel(a, j, -8); });
      set(D().treaty, a, b, ''); set(D().war, a, b, true); set(D().rel, a, b, -100);
      game.events.push({ type: 'war', a, b });
      game.countries.forEach((c, h) => { if (game.humans.has(h)) game.notify(h, h === a || h === b ? 'ВОЙНА: ' + nameOf(a) + ' и ' + nameOf(b) : nameOf(a) + ' объявило войну ' + nameOf(b), 'war'); });
      return null;
    };
    game.makePeace = (a, b, forced) => {
      if (!game.atWar(a, b)) return 'Войны нет';
      const ca = game.countries[a], cb = game.countries[b];
      // ИИ принимает мир, если проигрывает или устал.
      const weaker = (k, o) => game.countries[k].military < game.countries[o].military * 0.8;
      if (!forced && game.humans.has(b)) { incoming(a, b, 'peace'); return null; }
      if (!forced && !(weaker(b, a) || game.relation(a, b) > -70 || D().warDays && D().warDays[a + ':' + b] > 90)) return nameOf(b) + ' отказывается от мира';
      set(D().war, a, b, false); set(D().rel, a, b, -5);
      D().truce = D().truce || mat(0); set(D().truce, a, b, game.day + 150);
      game.countries.forEach((c, h) => { if (game.humans.has(h)) game.notify(h, 'Мир: ' + nameOf(a) + ' и ' + nameOf(b), 'good'); });
      return null;
    };

    // Торговля. Цена зависит от договора и расстояния.
    game.history = () => D().history;
    game.dist = (a, b) => { const A = world.countries[a], B = world.countries[b]; return Math.hypot(A.cx - B.cx, A.cy - B.cy); };
    game.quote = (a, b, res, mode) => {
      const base = EG.RES[res][1], t = D().treaty[a][b], deal = t === 'alliance' ? 0.85 : t === 'trade' ? 0.92 : 1;
      const post = 1 + game.dist(a, b) / 250 * (1 - Math.min(0.5, game.countries[a].stocks.materials > 0 ? 0 : 0));
      return mode === 'buy' ? base * 1.15 * deal * post : base * 0.85 / deal * (2 - post);
    };
    game.trade = (a, b, res, qty, mode) => {
      if (game.atWar(a, b)) return 'Война: торговля закрыта';
      if (!D().treaty[a][b] && game.relation(a, b) < 0) return 'Нужен договор или хорошие отношения';
      const A = game.countries[a], B = game.countries[b], price = game.quote(a, b, res, mode), total = Math.round(price * qty);
      if (mode === 'buy') {
        if (B.stocks[res] - 100 < qty) return nameOf(b) + ' столько не продаст';
        if (A.money < total) return 'Не хватает денег';
        A.money -= total; B.money += total; B.stocks[res] -= qty; A.stocks[res] += qty;
      } else {
        if (A.stocks[res] < qty) return 'Нет столько на складе';
        if (B.money < total) return nameOf(b) + ' не может столько заплатить';
        A.money += total; B.money -= total; A.stocks[res] -= qty; B.stocks[res] += qty;
      }
      game.addRel(a, b, 0.4);
      if (game.humans.has(a)) { D().history.unshift({ day: game.day, partner: b, res, qty, total, mode }); if (D().history.length > 60) D().history.pop(); }
      A.month.income.export += mode === 'sell' ? total : 0;
      return null;
    };

    game.hooks.push(() => {
      const d = D();
      if (game.day % 10 === 0) game.updateBorders();
      d.offers = d.offers.filter(o => game.day - o.day < 60);
      for (let a = 0; a < N; a++) for (let b = a + 1; b < N; b++) {
        if (d.war[a][b]) { d.rel[a][b] = d.rel[b][a] = -100; d.warDays = d.warDays || {}; const key = a + ':' + b; d.warDays[key] = (d.warDays[key] || 0) + 1; d.warDays[b + ':' + a] = d.warDays[key]; continue; }
        let r = d.rel[a][b];
        const t = d.treaty[a][b];
        r -= Math.sign(r) * 0.03;
        if (t === 'trade') r += 0.12; else if (t === 'alliance') r += 0.2;
        if (d.touch[a][b] && !t) r -= 0.06; // соседи без договора понемногу портят отношения
        d.rel[a][b] = d.rel[b][a] = clamp(r);
      }
    });
    // Разные характеры: у каждой пары свои стартовые отношения.
    for (let a = 0; a < N; a++) for (let b = a + 1; b < N; b++) { const v = Math.round(-45 + EG.random.hash(a, b, 4242) * 80); set(D().rel, a, b, game.humans.has(a) || game.humans.has(b) ? Math.max(v, -10) : v); }
    game.updateBorders();
  });
})(typeof window !== 'undefined' ? window : globalThis);
