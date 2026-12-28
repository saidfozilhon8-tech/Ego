(function (root) {
  'use strict';
  const EG = root.EG || (root.EG = {});

  // Зданий улучшать нельзя. Улучшаются только технологии: каждая стоит денег, требует Научный институт и идёт месяцами.
  EG.TECH_CATS = { ballistics: 'Баллистика', pvo: 'ПВО', drones: 'Дроны', armor: 'Броня', air: 'Авиация и флот', economy: 'Экономика' };
  const T = (id, cat, name, desc, cost, days, req, fx) => ({ id, cat, name, desc, cost, days, req, fx });
  EG.TECHS = [
    T('ball1', 'ballistics', 'Мощные двигатели', 'Дальность ракет +15 клеток', 150000, 90, [], { mrange: 15 }),
    T('ball2', 'ballistics', 'Точное наведение', 'Урон ракет +30%', 250000, 150, ['ball1'], { mdmg: 0.3 }),
    T('ball3', 'ballistics', 'Гиперзвук', 'Дальность +25, урон +30%, труднее сбить', 500000, 240, ['ball2'], { mrange: 25, mdmg: 0.3, mevade: 0.3 }),
    T('pvo1', 'pvo', 'Радары нового поколения', 'ПВО сбивает на 25% больше', 150000, 90, [], { pvo: 0.25 }),
    T('pvo2', 'pvo', 'Скоростные перехватчики', 'ПВО сбивает ещё на 35% больше', 280000, 150, ['pvo1'], { pvo: 0.35 }),
    T('pvo3', 'pvo', 'Многоуровневая оборона', 'ПВО сбивает ещё на 50% больше', 500000, 240, ['pvo2'], { pvo: 0.5 }),
    T('drone1', 'drones', 'FPV-дроны: дальность', 'Дальность дронов +10 клеток', 120000, 80, [], { drange: 10 }),
    T('drone2', 'drones', 'Дроны-камикадзе: боевая часть', 'Урон дронов +40%', 220000, 140, ['drone1'], { ddmg: 0.4 }),
    T('drone3', 'drones', 'Рои с ИИ-наведением', 'Дальность +15, урон +40%, труднее сбить', 400000, 220, ['drone2'], { drange: 15, ddmg: 0.4, devade: 0.3 }),
    T('armor1', 'armor', 'Усиленная броня', 'Танки сильнее на 30%', 140000, 90, [], { armor: 0.3 }),
    T('armor2', 'armor', 'Активная защита', 'Танки сильнее ещё на 40%', 300000, 160, ['armor1'], { armor: 0.4 }),
    T('air1', 'air', 'Авиация: двигатели', 'Дальность самолётов +15, урон +30%', 200000, 120, [], { jrange: 15, jdmg: 0.3 }),
    T('air2', 'air', 'Малозаметность', 'Урон самолётов +30%, труднее сбить', 400000, 200, ['air1'], { jdmg: 0.3, jevade: 0.3 }),
    T('navy1', 'air', 'Флот: крылатые ракеты', 'Дальность кораблей +15, урон +30%', 220000, 140, [], { srange: 15, sdmg: 0.3 }),
    T('agro1', 'economy', 'Агротехнологии', 'Еды +20%', 100000, 60, [], { food: 0.2 }),
    T('ind1', 'economy', 'Автоматизация', 'Производство +15%', 150000, 90, [], { prod: 0.15 }),
    T('ind2', 'economy', 'Робототехника', 'Производство ещё +20%', 300000, 160, ['ind1'], { prod: 0.2 }),
    T('logi1', 'economy', 'Логистика', 'Поставки быстрее на 15%', 120000, 70, [], { logi: 0.15 }),
    T('fin1', 'economy', 'Финансовые технологии', 'Налоги +10%', 150000, 90, [], { tax: 0.1 }),
    T('build1', 'economy', 'Строительные технологии', 'Стройка дешевле на 15%', 120000, 70, [], { build: -0.15 }),
    T('med1', 'economy', 'Современная медицина', 'Настроение жителей +4', 120000, 70, [], { sat: 4 })
  ];
  EG.tech = id => EG.TECHS.find(t => t.id === id);

  EG.extensions = EG.extensions || [];
  EG.extensions.push(function (game) {
    const labs = k => {
      let science = 0;
      game.buildings.forEach(b => {
        if (b.owner !== k || b.progress < 1 || !b.linked) return;
        if (b.type === 'institute') science += 1; else if (b.type === 'university') science += 0.5;
      });
      return science;
    };
    game.science = labs;
    game.canResearch = (k, id) => {
      const t = EG.tech(id), c = game.countries[k];
      if (!t) return 'Нет такой технологии';
      if (c.tech.done[id]) return 'Уже изучено';
      if (c.tech.cur) return 'Уже идёт другое исследование';
      if (!t.req.every(r => c.tech.done[r])) return 'Сначала изучите: ' + t.req.map(r => EG.tech(r).name).join(', ');
      if (labs(k) < 1) return 'Нужен Научный институт с дорогой до Дворца';
      if (c.money < t.cost) return 'Не хватает денег';
      return null;
    };
    game.research = (k, id) => {
      const err = game.canResearch(k, id);
      if (err) return err;
      const c = game.countries[k], t = EG.tech(id);
      c.money -= t.cost; c.month.expense.construction += t.cost;
      c.tech.cur = id; c.tech.prog = 0;
      return null;
    };
    // Ход исследования: скорость растёт с числом институтов и университетов.
    game.hooks.push(() => {
      game.countries.forEach((c, k) => {
        if (!c.tech.cur) return;
        const s = labs(k);
        if (s < 1) return;
        c.tech.prog += Math.min(3, s);
        const t = EG.tech(c.tech.cur);
        if (c.tech.prog >= t.days) {
          c.tech.done[t.id] = true; c.tech.cur = null; c.tech.prog = 0;
          game.notify(k, 'Исследование завершено: ' + t.name, game.humans.has(k) ? 'good' : 'info');
        }
      });
    });
  });
})(typeof window !== 'undefined' ? window : globalThis);
