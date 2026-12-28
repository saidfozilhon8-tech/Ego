(function (root) {
  'use strict';
  const EG = root.EG || (root.EG = {});
  const $ = id => document.getElementById(id);
  const TERRAIN = ['Вода', 'Песчаный берег', 'Луг', 'Лес', 'Каменистая земля'];
  const num = v => Math.round(v).toLocaleString('ru-RU');
  const pct = v => Math.round(v * 100) + '%';
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const sum = o => Object.values(o).reduce((a, b) => a + b, 0);

  EG.createUI = function (world, game, painter, camera, actions) {
    const cfg = EG.CONFIG;
    let open = null, tab = 'industry', selected = null, held = false;
    // Пока палец на панели, она не перерисовывается, иначе нажатие может потеряться.
    $('panel').addEventListener('pointerdown', () => { held = true; });
    ['pointerup', 'pointercancel'].forEach(n => window.addEventListener(n, () => setTimeout(() => { held = false; }, 50)));
    const c = () => game.countries[game.me];
    // Состояние сетевой панели.
    const ol = { fields: { url: EG.net ? EG.net.defaultUrl() : '' }, connected: false, user: null, friends: [], requests: [], rooms: [], room: null, invites: [], msg: '', newRoom: { countries: 4, max: 2, difficulty: 'normal' } };
    // Подключение к серверу; если есть сохранённый вход, заходим сами.
    function connectNow() {
      const f = ol.fields; ol.msg = 'Подключаюсь…'; ol.trying = true; if (open === 'online') render();
      EG.net.open(f.url).then(() => {
        ol.connected = true; ol.msg = ''; ol.url = f.url; ol.trying = false;
        let tk = {}; try { tk = JSON.parse(localStorage.getItem('eg-token') || '{}'); } catch (e) { /* нет */ }
        if (tk[f.url]) EG.net.send({ t: 'token', token: tk[f.url] });
        if (open === 'online') render();
      }).catch(e => { ol.msg = e.message; ol.trying = false; if (open === 'online') render(); });
    }
    const rerender = () => { if (open === 'online') render(); };
    if (EG.net) EG.net.on(m => {
      if (m.t === 'auth') {
        ol.user = m.name; ol.id = m.id; ol.friends = m.friends; ol.requests = m.requests; ol.msg = ''; ol.url = ol.fields.url;
        try { const tk = JSON.parse(localStorage.getItem('eg-token') || '{}'); tk[ol.fields.url] = m.token; localStorage.setItem('eg-token', JSON.stringify(tk)); } catch (e) { /* ок */ }
        ol.token = m.token; EG.net.send({ t: 'rooms' });
      } else if (m.t === 'err') ol.msg = m.text;
      else if (m.t === 'info') ol.msg = m.text;
      else if (m.t === 'friends') { if (m.id) ol.id = m.id; ol.friends = m.friends; ol.requests = m.requests; }
      else if (m.t === 'rooms') ol.rooms = m.list;
      else if (m.t === 'room') { ol.room = m.room; ol.msg = ''; if (!m.room) EG.net.send({ t: 'rooms' }); }
      else if (m.t === 'invited') { ol.invites = (ol.invites || []).concat(m); actions.toast('Приглашение в игру от ' + m.from, 'offer'); }
      else if (m.t === 'start') { try { sessionStorage.setItem('eg-online', JSON.stringify({ url: ol.url, token: ol.token, room: m.id })); } catch (e) { /* ок */ } location.reload(); }
      else if (m.t === 'closed') { ol.connected = false; ol.user = null; ol.room = null; }
      else return;
      rerender();
    });
    $('country').textContent = world.countries[game.me].name;
    $('zoom-in').onclick = () => camera.zoomAt(1.4, camera.viewW / 2, camera.viewH / 2);
    $('zoom-out').onclick = () => camera.zoomAt(1 / 1.4, camera.viewW / 2, camera.viewH / 2);
    document.querySelectorAll('#speed button').forEach(b => { b.onclick = () => actions.setSpeed(+b.dataset.speed); });
    document.querySelectorAll('#tools button').forEach(b => { b.onclick = () => {
      if (b.dataset.open === 'road') { close(); return actions.chooseRoad(true); }
      open === b.dataset.open ? close() : show(b.dataset.open);
    }; });
    $('panel-close').onclick = () => close();
    $('action-ok').onclick = () => actions.confirm();
    $('action-cancel').onclick = () => actions.cancel();
    $('action-alt').onclick = () => actions.altRoad();

    const body = () => $('panel-body');
    const line = (label, value, cls) => { const d = el('div', 'line'); d.append(el('span', '', label), el('span', cls, value)); body().append(d); };
    const head = text => body().append(el('div', 'head', text));
    const button = (text, fn, cls) => { const b = el('button', cls, text); b.onclick = fn; return b; };
    function card(icon, title, text, fn) {
      const b = button('', fn, 'card'), info = el('span');
      info.append(el('b', '', title), el('span', '', text));
      if (icon) b.append(icon);
      b.append(info); body().append(b);
    }
    const resList = o => Object.entries(o || {}).map(([r, q]) => EG.RES[r][0].toLowerCase() + ' ' + q).join(', ');

    function describe(type) {
      const d = EG.BUILDINGS[type], out = [];
      if (d.housing) out.push('жильё ' + num(d.housing));
      if (d.make) out.push('в месяц: ' + resList(d.make));
      if (d.use) out.push('сырьё: ' + resList(d.use));
      if (d.unit) out.push(EG.UNITS[d.unit].name.toLowerCase() + ': +' + d.rate + '/мес, до ' + num(d.cap));
      if (d.health) out.push('медицина на ' + num(d.health) + ' чел.');
      if (d.school) out.push('школа на ' + num(d.school) + ' чел.');
      if (d.uni) out.push('образование на ' + num(d.uni) + ' чел.');
      if (d.safety) out.push('безопасность на ' + num(d.safety) + ' чел.');
      if (d.trade) out.push('торговля на ' + num(d.trade) + ' чел.');
      if (d.business) out.push('налоги с бизнеса');
      if (d.tourism) out.push('доход от туризма');
      if (d.comfort) out.push('настроение +' + d.comfort);
      if (d.storage) out.push('склад +' + d.storage);
      if (d.logistics) out.push('производство +' + pct(d.logistics));
      if (type === 'townhall') out.push('центр управления: к нему должны вести дороги');
      return out.join(' · ');
    }

    const strike = { foe: 1, w: 'missiles', cat: 'any' };
    let wtab = 'dip';
    const rel = r => (r >= 40 ? 'good' : r <= -20 ? 'bad' : '');
    function worldDip() {
      const d = game.dip;
      d.offers.filter(o => o.to === game.me).forEach(o => {
        const box = el('div', 'offer');
        box.append(el('b', '', world.countries[o.from].name + (o.type === 'trade' ? ' предлагает торговое соглашение' : o.type === 'alliance' ? ' предлагает союз' : ' просит мира')));
        const r = el('div', 'btns');
        r.append(button('Принять', () => { game.answerOffer(o.id, true); actions.changed(); render(); }), button('Отклонить', () => { game.answerOffer(o.id, false); render(); }));
        box.append(r); body().append(box);
      });
      world.countries.forEach((cn, j) => {
        if (!j) return;
        const o = game.countries[j], r = Math.round(game.relation(game.me, j)), war = game.atWar(game.me, j), t = game.treaty(game.me, j);
        const box = el('div', 'offer'), h = el('b', '', cn.name); h.style.color = cn.color; box.append(h);
        box.append(el('div', rel(r), 'Отношения ' + r + ' · ' + (war ? 'ВОЙНА' : t === 'alliance' ? 'союз' : t === 'trade' ? 'торговый договор' : 'нет договора') + (game.touching(game.me, j) ? ' · граничим' : '')));
        box.append(el('div', '', 'Мощь ' + num(o.might) + ' · жителей ' + num(o.pop) + ' · расстояние ' + Math.round(game.dist(game.me, j))));
        const b = el('div', 'btns');
        const say = e => { actions.toast(e || 'Готово', e ? 'bad' : 'good'); actions.changed(); render(); };
        if (war) b.append(button('Предложить мир', () => say(game.makePeace(game.me, j))));
        else {
          b.append(button('Подарок 50 000', () => say(game.gift(game.me, j, 50000))));
          if (t !== 'trade' && t !== 'alliance') b.append(button('Торговый договор', () => { const x = game.propose(game.me, j, 'trade'); say(x.error); }));
          if (t !== 'alliance') b.append(button('Союз', () => { const x = game.propose(game.me, j, 'alliance'); say(x.error); }));
          b.append(button('Ухудшить', () => { game.sanction(game.me, j); say(); }));
          b.append(button('Объявить войну', () => { if (confirm('Объявить войну: ' + cn.name + '?')) say(game.declareWar(game.me, j)); }, 'danger'));
        }
        box.append(b); body().append(box);
      });
      head('Союзников нельзя атаковать. Договоры улучшают отношения и цены торговли.');
    }
    function worldTrade() {
      const partners = world.countries.map((x, j) => j).filter(j => j !== game.me && !game.atWar(game.me, j));
      if (!partners.length) return body().append(el('div', '', 'Со всеми идёт война: торговля закрыта.'));
      if (!partners.includes(trade.p)) trade.p = partners[0];
      const r0 = el('div', 'btns');
      partners.forEach(j => r0.append(button(world.countries[j].name, () => { trade.p = j; render(); }, trade.p === j ? 'on' : '')));
      body().append(r0);
      const t = game.treaty(game.me, trade.p);
      body().append(el('div', t ? 'good' : '', t ? 'Договор: цены выгоднее' : 'Без договора цены хуже. Нужны хорошие отношения.'));
      const A = game.countries[game.me], B = game.countries[trade.p];
      for (const [r, [name]] of Object.entries(EG.RES)) {
        const row = el('div', 'tr'), info = el('div', '', name + ': у вас ' + num(A.stocks[r]) + ', у них ' + num(B.stocks[r]));
        const bs = el('div', 'btns');
        const go = (mode, q) => { const e = game.trade(game.me, trade.p, r, q, mode); actions.toast(e || (mode === 'buy' ? 'Куплено ' : 'Продано ') + q + ' · ' + name, e ? 'bad' : 'good'); actions.changed(); render(); };
        bs.append(button('Купить 50 · ' + num(game.quote(game.me, trade.p, r, 'buy') * 50), () => go('buy', 50)), button('Продать 50 · ' + num(game.quote(game.me, trade.p, r, 'sell') * 50), () => go('sell', 50)));
        row.append(info, bs); body().append(row);
      }
      head('История сделок');
      const hist = game.history();
      let sum2 = 0; hist.forEach(h => { sum2 += h.mode === 'sell' ? h.total : -h.total; });
      line('Итог торговли', (sum2 >= 0 ? '+' : '−') + num(Math.abs(sum2)), sum2 >= 0 ? 'good' : 'bad');
      hist.slice(0, 12).forEach(h => line((h.mode === 'sell' ? 'Продано ' : 'Куплено ') + h.qty + ' · ' + EG.RES[h.res][0] + ' · ' + world.countries[h.partner].name, (h.mode === 'sell' ? '+' : '−') + num(h.total), h.mode === 'sell' ? 'good' : 'bad'));
    }
    function worldScience() {
      const s = c(), sc = game.science(game.me);
      line('Скорость науки', sc ? 'x' + Math.min(3, sc).toFixed(1) + ' (институты и университеты)' : 'нужен Научный институт', sc ? 'good' : 'bad');
      if (s.tech.cur) { const t = EG.tech(s.tech.cur); line('Изучается', t.name + ' ' + pct(s.tech.prog / t.days), 'good'); }
      for (const [cat, name] of Object.entries(EG.TECH_CATS)) {
        head(name);
        EG.TECHS.filter(t => t.cat === cat).forEach(t => {
          const done = s.tech.done[t.id], err = done ? null : game.canResearch(game.me, t.id);
          const b = button('', () => {
            if (done) return;
            if (err) return actions.toast(err, 'bad');
            const e = game.research(game.me, t.id); actions.toast(e || 'Исследование начато: ' + t.name, e ? 'bad' : 'good'); actions.changed(); render();
          }, 'card'), info = el('span');
          info.append(el('b', '', (done ? '✓ ' : '') + t.name), el('span', '', t.desc + (done ? '' : ' · ' + num(t.cost) + ' · ' + t.days + ' дн.' + (err ? ' · ' + err : ''))));
          b.append(info); b.style.opacity = done ? 0.6 : err && s.tech.cur !== t.id ? 0.75 : 1; body().append(b);
        });
      }
    }
    const trade = { p: 1 };

    const panels = {
      build() {
        $('panel-title').textContent = 'Строительство';
        for (const [key, name] of Object.entries(EG.CATEGORIES)) $('panel-tabs').append(button(name, () => { tab = key; render(); }, key === tab ? 'on' : ''));
        for (const [type, d] of Object.entries(EG.BUILDINGS)) {
          if (d.cat !== tab) continue;
          const price = num(d.cost) + ' · материалы ' + d.mat + ' · содержание ' + num(d.upkeep) + '/мес · работников ' + d.jobs;
          card(EG.paintBuilding(type, false), d.name, price + '. ' + describe(type), () => { close(); actions.choose(type); });
        }
      },
      economy() {
        $('panel-title').textContent = 'Экономика';
        const s = c(), month = s.last || s.month;
        line('Казна', num(s.money), s.money < 0 ? 'bad' : 'good');
        line('Долг', s.money < 0 ? num(-s.money) + ' (2% в месяц)' : 'нет');
        line('Экономический рост', !s.last ? 'после месяца' : s.growth > 1 ? 'больше 100%' : pct(s.growth), s.growth < 0 ? 'bad' : 'good');
        head(s.last ? 'За прошлый месяц' : 'С начала месяца');
        const inc = month.income, out = month.expense;
        [['Продажа излишков за границу', inc.export], ['Подоходный налог', inc.tax], ['Налоги с предприятий', inc.business], ['Налог с продаж', inc.sales]].forEach(([n, v]) => line(n, '+' + num(v), 'good'));
        [['Содержание зданий', out.upkeep], ['Дороги', out.roads], ['Армия', out.army], ['Социальные расходы', out.social], ['Проценты по долгу', out.interest], ['Строительство', out.construction]].forEach(([n, v]) => line(n, '−' + num(v), 'bad'));
        const balance = sum(inc) - sum(out);
        line('Итог', (balance >= 0 ? '+' : '−') + num(Math.abs(balance)), balance >= 0 ? 'good' : 'bad');
        head('Налоговая ставка');
        const row = el('div', 'row');
        [0.1, 0.2, 0.3].forEach(t => row.append(button(pct(t), () => { game.setTax(game.me, t); render(); }, s.tax === t ? 'on' : '')));
        body().append(row);
        head('Склады (вместимость ' + num(s.info ? s.info.cap : 600) + ')');
        for (const [r, [name]] of Object.entries(EG.RES)) line(name, num(s.stocks[r]) + '  +' + num(month.made[r] || 0) + ' / −' + num(month.used[r] || 0));
        head('Всё, что сверх половины склада, продаётся за границу. Торговля с игроками будет на этапе 4.');
      },
      people() {
        $('panel-title').textContent = 'Население';
        const s = c(), i = s.info || {};
        line('Жителей', num(s.pop));
        line('Настроение', Math.round(s.satisfaction) + ' из 100', s.satisfaction < 45 ? 'bad' : 'good');
        line('Жильё', num(i.housing || 0) + ' мест', (i.housing || 0) < s.pop ? 'bad' : 'good');
        line('Трудоспособных', num(i.workforce || 0));
        line('Занято', num(i.employed || 0));
        line('Безработных', num(i.unemployed || 0), i.unemployed > i.workforce * 0.15 ? 'bad' : '');
        line('Рабочих мест', num(i.jobs || 0));
        head('Потребности');
        [['Еда', i.fed], ['Медицина', i.health], ['Образование', i.education], ['Безопасность', i.safety], ['Магазины', i.trade]]
          .forEach(([n, v]) => line(n, pct(v || 0), (v || 0) < 0.6 ? 'bad' : 'good'));
        head('Люди приезжают, когда есть свободное жильё, еда и настроение выше 45.');
      },
      menu() {
        $('panel-title').textContent = 'Меню';
        card(null, 'Главное меню', 'Вернуться на стартовый экран', () => { actions.mainMenu(); });
        card(null, 'Жители', 'Население, работа, потребности', () => show('people'));
        card(null, 'К моей столице', 'Вернуть камеру на место', () => { close(); actions.home(); });
        card(null, 'Вся карта', 'Отдалить до предела', () => { close(); camera.centerOn(camera.x, camera.y, camera.minZoom()); });
        card(null, 'Убрать дорогу', 'Нажимайте на клетки с дорогой', () => { close(); actions.chooseRoad('erase'); });
        card(null, 'Онлайн и друзья', 'Аккаунт, друзья, комнаты, игра по сети и Wi‑Fi', () => show('online'));
        card(null, 'Настройки', 'Звук, музыка, качество графики', () => show('settings'));
        card(null, 'Новая игра', 'Число государств и сложность ИИ', () => show('newgame'));
      },
      settings() {
        $('panel-title').textContent = 'Настройки';
        const p = actions.prefs();
        head('Звуки');
        const r1 = el('div', 'btns');
        r1.append(button('Вкл', () => { actions.setPref('sound', 1); render(); }, p.sound ? 'on' : ''), button('Выкл', () => { actions.setPref('sound', 0); render(); }, !p.sound ? 'on' : ''));
        body().append(r1);
        head('Музыка');
        const r2 = el('div', 'btns');
        r2.append(button('Вкл', () => { actions.setPref('music', 1); render(); }, p.music ? 'on' : ''), button('Выкл', () => { actions.setPref('music', 0); render(); }, !p.music ? 'on' : ''));
        body().append(r2);
        head('Качество графики');
        const r3 = el('div', 'btns');
        [['low', 'Низкое'], ['medium', 'Среднее'], ['high', 'Высокое']].forEach(([k, n]) => r3.append(button(n, () => { actions.setPref('quality', k); render(); }, p.quality === k ? 'on' : '')));
        body().append(r3);
        body().append(el('div', '', 'Низкое: меньше машин, людей, погоды и теней. Включайте на слабых телефонах.'));
      },
      online() {
        $('panel-title').textContent = 'Онлайн и друзья';
        const f = ol.fields;
        const field = (key, ph, type) => { const i = el('input'); i.placeholder = ph; i.type = type || 'text'; i.value = f[key] || ''; i.oninput = () => { f[key] = i.value; }; i.autocapitalize = 'off'; i.autocomplete = 'off'; return i; };
        if (ol.msg) body().append(el('div', 'offer', ol.msg));
        if (actions.online()) {
          head('Сетевая партия');
          body().append(el('div', '', 'Вы играете по сети. Игроки: ' + (actions.online().names || []).join(', ')));
          body().append(button('Выйти из сетевой партии', () => actions.leaveOnline(), 'danger'));
          return;
        }
        if (!ol.connected && !ol.trying && !ol.autoTried && f.url) { ol.autoTried = true; setTimeout(connectNow, 0); }
        if (!ol.connected) {
          head('Сервер');
          body().append(el('div', '', 'Адрес сервера: компьютер с запущенным «node server/server.js» (в локальной сети — IP компьютера, например 192.168.1.5:3000) или адрес вашего сервера в интернете.'));
          body().append(field('url', 'адрес:порт'));
          body().append(button('Подключиться', connectNow));
          return;
        }
        if (!ol.user) {
          head('Вход');
          body().append(field('name', 'имя игрока'), field('pass', 'пароль', 'password'));
          const r = el('div', 'btns');
          r.append(button('Войти', () => EG.net.send({ t: 'login', name: f.name, pass: f.pass })), button('Создать аккаунт', () => EG.net.send({ t: 'register', name: f.name, pass: f.pass })));
          body().append(r);
          return;
        }
        head('Вы: ' + ol.user);
        const idBox = el('div', 'offer'); idBox.append(el('b', '', 'Ваш ID: ' + ol.id), el('span', '', 'Скажите его другу — он добавит вас в друзья по этому номеру.'));
        idBox.append(button('Скопировать ID', () => { try { navigator.clipboard.writeText(String(ol.id)); ol.msg = 'ID скопирован'; } catch (e) { ol.msg = 'Запомните ID: ' + ol.id; } render(); }));
        body().append(idBox);
        if (ol.room) {
          const rm = ol.room;
          body().append(el('div', 'offer', 'Комната «' + rm.name + '» · ' + rm.players.length + '/' + rm.max + ' · государств ' + rm.countries + ' · ' + (EG.AI_LEVELS[rm.difficulty] || {}).name));
          body().append(el('div', '', 'Игроки: ' + rm.players.join(', ') + '. Свободные места займёт ИИ.'));
          const r = el('div', 'btns');
          if (rm.host === ol.user) r.append(button('Начать игру', () => EG.net.send({ t: 'room_start' })));
          r.append(button('Выйти из комнаты', () => EG.net.send({ t: 'room_leave' }), 'danger'));
          body().append(r);
        } else {
          head('Новая комната');
          const o = ol.newRoom;
          body().append(field('rname', 'название комнаты'));
          const a = el('div', 'btns'); a.append(el('span', '', 'Государств:'));
          [2, 3, 4, 5, 6].forEach(n => a.append(button(String(n), () => { o.countries = n; o.max = Math.min(o.max, n); render(); }, o.countries === n ? 'on' : '')));
          body().append(a);
          const b = el('div', 'btns'); b.append(el('span', '', 'Игроков:'));
          for (let n = 2; n <= o.countries; n++) b.append(button(String(n), () => { o.max = n; render(); }, o.max === n ? 'on' : ''));
          body().append(b);
          const d = el('div', 'btns');
          Object.entries(EG.AI_LEVELS).forEach(([k, v]) => d.append(button(v.name, () => { o.difficulty = k; render(); }, o.difficulty === k ? 'on' : '')));
          body().append(d);
          body().append(button('Создать комнату', () => EG.net.send({ t: 'room_create', name: f.rname || (ol.user + ' игра'), countries: o.countries, max: o.max, difficulty: o.difficulty })));
          head('Комнаты');
          body().append(button('Обновить список', () => EG.net.send({ t: 'rooms' })));
          if (!ol.rooms.length) body().append(el('div', '', 'Пока нет комнат.'));
          ol.rooms.filter(r => !r.started).forEach(r => body().append(button(r.name + ' · ' + r.host + ' · ' + r.players.length + '/' + r.max, () => EG.net.send({ t: 'room_join', id: r.id }), 'card')));
        }
        (ol.invites || []).forEach(iv => body().append(button('Приглашение от ' + iv.from + ': «' + iv.name + '»', () => { EG.net.send({ t: 'room_join', id: iv.id }); ol.invites = []; render(); }, 'card')));
        head('Друзья');
        body().append(field('friend', 'ID друга (6 цифр) или имя'), button('Добавить в друзья', () => { const v = String(f.friend || '').trim(); EG.net.send(/^\d{6}$/.test(v) ? { t: 'friend_add', id: v } : { t: 'friend_add', name: v }); f.friend = ''; render(); }));
        ol.requests.forEach(n => body().append(button('Заявка от ' + n + ' — принять', () => EG.net.send({ t: 'friend_accept', name: n }), 'card')));
        ol.friends.forEach(fr => {
          const row = el('div', 'tr'); row.append(el('span', '', (fr.online ? '🟢 ' : '⚪ ') + fr.name + ' · ID ' + fr.id));
          const bs = el('div', 'btns');
          if (fr.room && !ol.room) bs.append(button('Зайти к другу', () => EG.net.send({ t: 'room_join', id: fr.room })));
          if (ol.room && fr.online) bs.append(button('Пригласить', () => { EG.net.send({ t: 'invite', name: fr.name }); }));
          bs.append(button('Убрать', () => EG.net.send({ t: 'friend_remove', name: fr.name }), 'danger'));
          row.append(bs); body().append(row);
        });
        body().append(button('Выйти из аккаунта', () => { try { localStorage.setItem('eg-token', '{}'); } catch (e) { /* ок */ } EG.net.close(); ol.connected = false; ol.user = null; ol.room = null; render(); }));
      },
      newgame() {
        $('panel-title').textContent = 'Новая игра';
        const o = actions.options();
        head('Государств в мире');
        const r1 = el('div', 'btns');
        [2, 3, 4, 5, 6].forEach(n => r1.append(button(String(n), () => { o.countries = n; render(); }, o.countries === n ? 'on' : '')));
        body().append(r1);
        head('Сложность ИИ');
        const r2 = el('div', 'btns');
        Object.entries(EG.AI_LEVELS).forEach(([k, v]) => r2.append(button(v.name, () => { o.difficulty = k; render(); }, o.difficulty === k ? 'on' : '')));
        body().append(r2);
        body().append(el('div', '', 'Чем сложнее, тем быстрее ИИ строится, богаче и агрессивнее.'));
        body().append(button('Начать заново', () => { if (confirm('Сохранение будет стёрто. Начать?')) actions.reset(o); }));
      },
      army() {
        $('panel-title').textContent = 'Армия и мощь';
        const s = c(), i = s.info || { limits: {} };
        line('Мощь державы', num(s.might), 'good');
        line('Военная сила', num(s.military));
        let upkeep = 0;
        for (const [u, d] of Object.entries(EG.UNITS)) {
          upkeep += s.army[u] * d.upkeep;
          line(d.name + ' (сила ' + d.power + ')', num(s.army[u]) + ' из ' + num((i.limits || {})[u] || 0));
        }
        line('Содержание армии', '−' + num(upkeep) + ' в месяц', 'bad');
        head('Война');
        const foes = game.countries.map((x, j) => j).filter(j => j !== game.me && game.atWar(game.me, j));
        if (!foes.length) { body().append(el('div', '', 'Вы ни с кем не воюете. Войну объявляют во вкладке «Мир → Дипломатия».')); }
        else {
          if (!foes.includes(strike.foe)) strike.foe = foes[0];
          const r0 = el('div', 'btns');
          foes.forEach(j => r0.append(button(world.countries[j].name, () => { strike.foe = j; render(); }, strike.foe === j ? 'on' : '')));
          body().append(r0);
          const r1 = el('div', 'btns');
          Object.entries(EG.WEAPONS).forEach(([w, d]) => r1.append(button(d.name.replace('Баллистические ракеты', 'Ракеты').replace('Дроны-камикадзе', 'Дроны') + ' ' + Math.floor(s.army[d.unit]), () => { strike.w = w; render(); }, strike.w === w ? 'on' : '')));
          body().append(r1);
          const r2 = el('div', 'btns');
          Object.entries(EG.TARGETS).forEach(([k, n]) => r2.append(button(n, () => { strike.cat = k; render(); }, strike.cat === k ? 'on' : '')));
          body().append(r2);
          const W = EG.WEAPONS[strike.w], stock = Math.floor(s.army[W.unit]);
          const t = game.targets(game.me, strike.foe, strike.w, strike.cat);
          const wp = game.weapon(game.me, strike.w);
          const pvo = Math.floor(game.countries[strike.foe].army.pvo);
          line('Дальность', Math.round(wp.range) + ' клеток · урон ' + Math.round(wp.dmg));
          line('ПВО врага', pvo + ' комплексов');
          body().append(el('div', t.error ? 'bad' : 'good', t.error || 'Достижимых целей: ' + t.list.length));
          const r3 = el('div', 'btns');
          [0.25, 0.5, 1].forEach(f => r3.append(button('Пуск ' + pct(f) + ' (' + Math.floor(stock * f) + ')', () => {
            const res = game.strike(game.me, strike.foe, strike.w, Math.max(1, Math.floor(stock * f)), strike.cat);
            actions.toast(res.error || res.text, res.error ? 'bad' : 'war'); render();
          })));
          body().append(r3);
          body().append(button('Штурм границы (60% войск)', () => {
            const res = game.assault(game.me, strike.foe, 0.6); actions.toast(res.error || res.text, res.error ? 'bad' : res.win ? 'good' : 'war'); actions.changed(); render();
          }));
          head('ПВО сбивает часть ракет и дронов. Чтобы пробить оборону, запускайте больше или изучайте технологии.');
        }
        head('Войска набирают военная база, танковый завод, авиабаза, ПВО, ракетная база, дроновый завод и верфь. Улучшаются только технологии (Мир → Наука).');
      },
      world() {
        $('panel-title').textContent = 'Мир';
        [['dip', 'Дипломатия'], ['trade', 'Торговля'], ['science', 'Наука']].forEach(([k, n]) => $('panel-tabs').append(button(n, () => { wtab = k; render(); }, wtab === k ? 'on' : '')));
        ({ dip: worldDip, trade: worldTrade, science: worldScience })[wtab]();
      },
      building() {
        const b = selected, d = EG.BUILDINGS[b.type];
        $('panel-title').textContent = d.name;
        line('Состояние', b.progress < 1 ? 'стройка ' + pct(b.progress) : b.status, b.status === 'работает' ? 'good' : 'bad');
        if (d.jobs) line('Работники', num(b.workers || 0) + ' из ' + d.jobs);
        line('Содержание', num(d.upkeep) + ' в месяц');
        body().append(el('div', '', describe(b.type)));
        const row = el('div', 'row');
        row.append(button('Снести', () => { if (confirm('Снести «' + d.name + '»?')) { actions.demolish(b); close(); } }));
        body().append(row);
      },
      tile() {
        const { x, y } = selected, i = y * world.width + x, dep = EG.DEPOSITS[world.deposit[i]];
        $('panel-title').textContent = dep ? dep[1] : game.road[i] ? 'Дорога' : TERRAIN[world.terrain[i]];
        line('Государство', world.owner[i] === 255 ? 'Ничья земля' : world.countries[world.owner[i]].name);
        line('Клетка', x + ' : ' + y);
      }
    };

    let shown = '';
    function render() {
      if (!open) return;
      if (open === 'building' && !game.buildings.has(selected.id)) return close();
      const scroll = shown === open + tab + wtab ? body().scrollTop : 0;
      $('panel-tabs').replaceChildren(); body().replaceChildren();
      panels[open]();
      shown = open + tab + wtab;
      body().scrollTop = scroll;
    }
    function show(name, what) { actions.cancel(); open = name; if (what) selected = what; $('panel').hidden = false; shown = ''; render(); }
    function close() { open = null; $('panel').hidden = true; actions.deselect(); }

    function hint() {
      const list = [...game.buildings.values()].filter(b => b.owner === game.me);
      const has = type => list.some(b => b.type === type);
      const s = c(), i = s.info || {};
      const stuck = list.filter(b => b.progress >= 1 && b.status.startsWith('нет дороги')).length;
      if (!has('townhall')) return 'Шаг 1: постройте Дворец правительства (Стройка → Город).';
      if (!list.some(b => b.type === 'townhall' && b.linked)) return 'Шаг 2: проведите дорогу вплотную ко Дворцу.';
      if (!['house', 'apartment', 'complex'].some(has)) return 'Шаг 3: постройте жильё у дороги.';
      if (!has('farm') && !has('port')) return 'Шаг 4: постройте агрокомплекс, иначе еда кончится.';
      if (!has('barracks')) return 'Шаг 5: постройте военную базу: сильная держава нужна всем.';
      if (!has('institute')) return 'Шаг 6: Научный институт откроет технологии (Мир → Наука).';
      if (!has('outpost')) return 'Совет: Застава расширяет границы. Строить можно только на своей земле.';
      if (stuck) return 'Зданий без дороги: ' + stuck + '. Подведите к ним дорогу.';
      if (s.money < 0) return 'Казна в долгу: сократите расходы или поднимите налоги.';
      if ((i.housing || 0) < s.pop + 50) return 'Не хватает жилья: новые люди не приедут.';
      if (i.fed < 1) return 'Не хватает еды.';
      if (i.unemployed > 150) return 'Много безработных: откройте предприятия.';
      return '';
    }

    return {
      show, close, refresh: render,
      toast(text, kind) {
        const box = $('toasts'), t = el('div', 'toast ' + (kind || 'info'), text);
        box.append(t); while (box.children.length > 4) box.firstChild.remove();
        setTimeout(() => t.remove(), 5200);
      },
      banner(text) {
        const b = $('banner'); b.textContent = text; b.hidden = false; b.classList.remove('go'); void b.offsetWidth; b.classList.add('go');
        setTimeout(() => { b.hidden = true; }, 3200);
      },
      get panel() { return open; },
      update(speed) {
        const s = c(), d = game.date(), month = s.last;
        const balance = month ? sum(month.income) - sum(month.expense) + month.expense.construction : null;
        const txt = num(s.money), moneyEl = $('money');
        if (moneyEl.textContent !== txt) { moneyEl.classList.remove('tick'); void moneyEl.offsetWidth; moneyEl.classList.add('tick'); }
        moneyEl.textContent = txt;
        $('flow').textContent = balance === null ? 'бюджет' : (balance >= 0 ? '+' : '−') + num(Math.abs(balance)) + '/мес';
        $('date').textContent = d.day + ' ' + d.month + ', год ' + d.year + ' · ' + EG.art.SEASONS[game.season()].name;
        const foes = game.countries.map((x, j) => j).filter(j => j !== game.me && game.atWar(game.me, j));
        $('stats').textContent = 'Жители ' + num(s.pop) + ' · мощь ' + num(s.might) + (foes.length ? ' · ВОЙНА' : '');
        $('stats').classList.toggle('bad', foes.length > 0);
        const offers = game.dip.offers.filter(o => o.to === game.me).length;
        document.querySelector('#tools [data-open=world]').textContent = offers ? 'Мир •' + offers : 'Мир';
        document.querySelectorAll('#speed button').forEach(b => b.classList.toggle('on', +b.dataset.speed === speed));
        const h = hint(); $('hint').textContent = h; $('hint').hidden = !h;
        if (!held && (open === 'economy' || open === 'people' || open === 'building' || open === 'army' || open === 'world')) render();
      },
      action(text, canConfirm, alt) {
        $('action').hidden = !text;
        $('action-alt').hidden = !alt;
        if (!text) return;
        $('action-text').textContent = text;
        $('action-ok').hidden = !canConfirm;
      },
      setSeason() { /* миникарты больше нет */ }
    };
  };
})(typeof window !== 'undefined' ? window : globalThis);
