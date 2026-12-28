(function (root) {
  'use strict';
  const EG = root.EG || (root.EG = {});

  const LEVELS = {
    easy:   { period: 4, bonus: 0.85, mil: 0.5, aggr: 0.4, name: 'Лёгкая' },
    normal: { period: 3, bonus: 1.0, mil: 1.0, aggr: 1.0, name: 'Нормальная' },
    hard:   { period: 2, bonus: 1.25, mil: 1.5, aggr: 1.6, name: 'Сложная' }
  };
  EG.AI_LEVELS = LEVELS;
  const AGGRESSION = [0, 0.7, 1, 0.85, 0.6, 1];
  const TECH_ORDER = ['pvo1', 'ball1', 'drone1', 'ind1', 'armor1', 'agro1', 'pvo2', 'ball2', 'drone2', 'fin1', 'armor2', 'build1', 'ind2', 'air1', 'pvo3', 'drone3', 'ball3', 'navy1', 'air2', 'logi1', 'med1'];

  EG.extensions = EG.extensions || [];
  EG.extensions.push(function (game) {
    const B = EG.BUILDINGS, world = game.world, W = world.width, H = world.height, N = game.countries.length;
    const level = () => LEVELS[game.difficulty || (EG.CONFIG && EG.CONFIG.difficulty) || 'normal'] || LEVELS.normal;
    game.applyDifficulty = () => game.countries.forEach((c, k) => { if (!game.humans.has(k)) c.bonus = level().bonus; });
    game.applyDifficulty();
    const rnd = () => Math.random();

    const counts = k => { const m = {}; game.buildings.forEach(b => { if (b.owner === k) m[b.type] = (m[b.type] || 0) + 1; }); return m; };
    const mine = k => [...game.buildings.values()].filter(b => b.owner === k);

    // Где поставить: случайные точки около своих зданий. Для месторождений и берега свои правила.
    function spots(k, type, toward) {
      const d = B[type], own = mine(k), out = [];
      const base = own.length ? own : [{ x: world.countries[k].cx, y: world.countries[k].cy }];
      const tries = d.need === 'grass' || d.need === 'trees' || d.need === 'stone' ? 70 : 40;
      if (['coal', 'metal', 'oil', 'gas'].includes(d.need)) {
        const kind = { coal: 1, metal: 2, oil: 3, gas: 4 }[d.need], list = [];
        for (let i = 0; i < world.deposit.length; i++) if (world.deposit[i] === kind && world.owner[i] === k) list.push(i);
        for (let n = 0; n < Math.min(list.length, 8); n++) { const i = list[Math.floor(rnd() * list.length)]; out.push([(i % W) - (rnd() < 0.5 ? 0 : 1), ((i / W) | 0) - (rnd() < 0.5 ? 0 : 1)]); }
        return out;
      }
      if (d.need === 'water') {
        for (let n = 0; n < 400 && out.length < 12; n++) {
          const x = Math.floor(rnd() * W), y = Math.floor(rnd() * H);
          if (world.owner[y * W + x] === k && world.terrain[y * W + x] !== 0) out.push([x, y]);
        }
        return out;
      }
      for (let n = 0; n < tries; n++) {
        const o = base[Math.floor(rnd() * base.length)], r = 2 + rnd() * (type === 'outpost' ? 14 : 9), a = rnd() * 6.283;
        out.push([Math.round(o.x + Math.cos(a) * r), Math.round(o.y + Math.sin(a) * r)]);
      }
      if (toward) out.sort((p, q) => Math.hypot(p[0] - toward.x, p[1] - toward.y) - Math.hypot(q[0] - toward.x, q[1] - toward.y));
      return out;
    }
    function build(k, type, toward) {
      let tried = 0;
      for (const [x, y] of spots(k, type, toward)) {
        if (game.check(type, x, y, k)) continue;
        const r = game.placeConnected(type, x, y, k);
        if (!r.error) return true;
        if (++tried >= 4) break;
      }
      return false;
    }
    // Куда тянуться границе: к ближайшему чужому государству.
    const frontier = k => {
      let best = null, bd = 1e9;
      world.countries.forEach((c, j) => { if (j === k) return; const d = game.dist(k, j); if (d < bd) { bd = d; best = c; } });
      return best ? { x: best.cx, y: best.cy } : null;
    };

    game.bootstrapAI = () => {
      for (let k = 0; k < N; k++) {
        if (game.humans.has(k)) continue;
        const c = world.countries[k];
        game.place('townhall', c.cx - 1, c.cy - 1, k, true);
        ['apartment', 'apartment', 'farm', 'shop', 'barracks', 'lumber'].forEach(t => {
          for (let tries = 0; tries < 30; tries++) {
            const a = rnd() * 6.283, r = 4 + rnd() * 7, x = Math.round(c.cx + Math.cos(a) * r), y = Math.round(c.cy + Math.sin(a) * r);
            if (!game.check(t, x, y, k) && !game.placeConnected(t, x, y, k, true).error) break;
          }
        });
      }
      game.refresh();
    };

    const BIG = ['institute', 'rocketbase', 'airbase', 'tankplant', 'shipyard', 'dronefactory', 'office'];
    function economy(k) {
      const c = game.countries[k], n = counts(k), i = c.info || {}, L = level();
      const money = c.money, reserve = 100000;
      const can = type => money - reserve >= B[type].cost;
      if (!n.townhall) return build(k, 'townhall');
      // 1. необходимое
      const need = [];
      if ((i.housing || 0) < c.pop + 150) need.push('apartment');
      if ((n.farm || 0) + (n.port || 0) < Math.ceil(c.pop / 2500) + 1) need.push('farm');
      if (!n.lumber) need.push('lumber');
      if (!n.quarry) need.push('quarry');
      if (!n.matplant && n.lumber && n.quarry) need.push('matplant');
      if (!n.oremine) need.push('oremine');
      if (n.oremine && !n.oilrig) need.push('oilrig');
      if (n.oilrig && !n.refinery) need.push('refinery');
      if (!n.shop || c.pop > n.shop * 2500) need.push('shop');
      if (!n.barracks) need.push('barracks');
      if (!n.airdefense) need.push('airdefense');
      // 2. наука и армия: на них копим деньги
      const big = [];
      if (!n.institute && c.pop > 1000) big.push('institute');
      const wantMil = c.pop * 0.6 * L.mil, mil = [];
      if ((n.airdefense || 0) < 1 + Math.floor(c.pop / 3000)) mil.push('airdefense');
      if (c.military < wantMil || c.pop > 2500) {
        if (n.oremine) mil.push('dronefactory', 'tankplant');
        if (n.oilrig && n.refinery) mil.push('rocketbase', 'airbase', 'shipyard');
        if ((n.barracks || 0) < 1 + Math.floor(c.pop / 5000)) mil.push('barracks');
        const order = ['dronefactory', 'tankplant', 'rocketbase', 'airbase', 'shipyard', 'barracks', 'airdefense'];
        mil.sort((p, q) => ((n[p] || 0) - (n[q] || 0)) || order.indexOf(p) - order.indexOf(q));
      }
      big.push(...mil);
      // 3. развитие экономики
      const extra = [];
      if (!n.coalmine && n.oremine) extra.push('coalmine');
      if (!n.factory && n.oremine && n.coalmine) extra.push('factory');
      if (!n.oilrig && n.oremine) extra.push('oilrig');
      if (!n.refinery && n.oilrig) extra.push('refinery');
      if (!n.school && c.pop > 1500) extra.push('school');
      if (!n.hospital && c.pop > 2000) extra.push('hospital');
      if (!n.police && c.pop > 2500) extra.push('police');
      if (!n.warehouse && c.pop > 3000) extra.push('warehouse');
      if (!n.office && c.pop > 4000) extra.push('office');
      if ((i.unemployed || 0) > 250) extra.push('factory');
      for (const t of need) if (can(t) && build(k, t)) return true;
      for (const t of big) {
        if (can(t)) { if (build(k, t)) return true; } else return false; // копим на дорогое здание
      }
      if (money > 250000 && game.day % 6 < 3 && can('outpost') && build(k, 'outpost', frontier(k))) return true;
      for (const t of extra) if (can(t) && build(k, t)) return true;
      return false;
    }

    function research(k) {
      const c = game.countries[k];
      if (c.tech.cur || c.money < 450000) return;
      for (const id of TECH_ORDER) if (!game.canResearch(k, id)) { if (c.money >= EG.tech(id).cost + 350000) game.research(k, id); return; }
    }

    function politics(k) {
      const c = game.countries[k], L = level();
      for (let j = 0; j < N; j++) {
        if (j === k) continue;
        const o = game.countries[j], r = game.relation(k, j), ratio = (c.military + 1) / (o.military + 1);
        if (game.atWar(k, j)) {
          if (!game.dip.warDays) game.dip.warDays = {};
          const days = game.dip.warDays[k + ':' + j] || 0;
          if ((ratio < 0.6 || days > 150) && rnd() < 0.25) { if (game.humans.has(j)) game.offer(k, j, 'peace'); else game.makePeace(k, j, true); continue; }
          fight(k, j, ratio);
        } else {
          const near = game.touching(k, j) || game.dist(k, j) < 80;
          if (r < -10 && near && (game.dip.truce[k][j] || 0) < game.day && ratio > 1.15 && c.military > 300 && game.treaty(k, j) !== 'alliance' && rnd() < 0.12 * (AGGRESSION[k] || 0.7) * L.aggr) game.declareWar(k, j);
          else if (game.treaty(k, j) === '' && r >= 15 && rnd() < 0.08) { if (game.humans.has(j)) game.offer(k, j, 'trade'); else if (game.propose(k, j, 'trade').ok) { /* подписали */ } }
          else if (game.treaty(k, j) === 'trade' && r >= 60 && rnd() < 0.05) { if (game.humans.has(j)) game.offer(k, j, 'alliance'); else game.propose(k, j, 'alliance'); }
        }
      }
    }
    function fight(k, j, ratio) {
      const c = game.countries[k];
      const cats = ['army', 'economy', 'city', 'economy', 'army', 'capital'];
      for (const [w, min] of [['missiles', 4], ['drones', 40], ['jets', 3], ['ships', 2]]) {
        const stock = Math.floor(c.army[EG.WEAPONS[w].unit]);
        if (stock < min) continue;
        const r = game.strike(k, j, w, Math.max(min, Math.floor(stock * 0.7)), cats[Math.floor(rnd() * cats.length)]);
        if (r.ok) break;
      }
      if (ratio > 1.6 && game.touching(k, j) && rnd() < 0.4) game.assault(k, j, 0.6);
    }

    game.hooks.push(() => {
      const L = level();
      for (let k = 0; k < N; k++) {
        if (game.humans.has(k)) continue;
        if ((game.day + k) % L.period === 0) { try { economy(k); } catch (e) { console.warn('ИИ', k, e); } }
        if ((game.day + k) % 15 === 0) research(k);
        if ((game.day + k) % 5 === 0) politics(k);
      }
    });
  });
})(typeof window !== 'undefined' ? window : globalThis);
