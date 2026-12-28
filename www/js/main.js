(function () {
  'use strict';
  const EG = window.EG, cfg = EG.CONFIG;
  const errorBox = document.getElementById('error');
  const fail = m => { errorBox.textContent = 'Ошибка: ' + m; errorBox.hidden = false; };
  window.addEventListener('error', e => fail(e.message));
  if (!window.Phaser) return fail('не загрузился движок Phaser. Проверьте интернет и откройте игру заново.');

  // Сетевая игра: после перезагрузки страницы подключаемся к серверу и получаем стартовое состояние.
  let online = null;
  try { online = JSON.parse(sessionStorage.getItem('eg-online') || 'null'); } catch (e) { online = null; }
  if (online) {
    document.querySelector('#title-status').lastChild.textContent = 'Подключаемся к серверу…';
    EG.net.join(online, init => launch(init, online), text => { fail(text); setTimeout(() => { sessionStorage.removeItem('eg-online'); location.reload(); }, 2500); });
  } else launch(null, null);

  function launch(init, online) {
  if (online) EG.title.skip();
  const SAVE = 'egodiplomacy-save-3', OPTS = 'egodiplomacy-opts';
  const DAY_MS = 1500;
  // Настройки новой игры: сколько государств и насколько умён ИИ.
  let options = { countries: 4, difficulty: 'normal', quality: 'high', sound: 1, music: 1 };
  try { Object.assign(options, JSON.parse(localStorage.getItem(OPTS) || '{}')); } catch (e) { /* настройки по умолчанию */ }
  const prefs = { quality: options.quality, sound: options.sound, music: options.music };
  if (init) Object.assign(options, init.options);
  cfg.quality = prefs.quality;
  cfg.COUNTRIES.forEach((c, i) => { c.active = i < options.countries; });
  cfg.difficulty = options.difficulty;
  const world = EG.world.generate(cfg);
  const game = EG.createGame(world);
  let loaded = false;
  if (init) {
    game.me = init.slot; game.humans = new Set(init.humans); loaded = game.load(init.snapshot);
  } else {
    try { const text = localStorage.getItem(SAVE); if (text) loaded = game.load(text); } catch (e) { console.warn('сохранение не прочитано', e); }
    if (!loaded) game.bootstrapAI();
  }
  game.updateBorders(); game.applyDifficulty();
  game.refresh();
  let pendingSnap = null;
  if (online) {
    game.difficulty = options.difficulty;
    EG.net.wrap(game);
    EG.net.on(m => {
      if (m.t === 'snap') pendingSnap = m;
      else if (m.t === 'notes') m.list.forEach(n => game.notes.push(n));
      else if (m.t === 'cmd_err') actions.toast(m.text, 'bad');
      else if (m.t === 'speedset') { speed = m.v; ui.update(speed); }
      else if (m.t === 'closed') { fail('Связь с сервером потеряна. Переподключаемся…'); setTimeout(() => location.reload(), 2500); }
    });
  }
  EG.sound.set({ sound: prefs.sound, music: prefs.music });
  const painter = EG.art.createPainter(world, cfg, game);
  const fx = EG.createFx(world, game, cfg);
  const TS = cfg.TILE, PX = painter.size, C = cfg.CHUNK;
  const camera = EG.createCamera(world.width * TS, world.height * TS, cfg.MAX_ZOOM);
  const chunks = new Map(), sprites = new Map(), textures = new Set();
  let scene, ui, marks, anim, labels = [];
  let speed = 1, clock = 0, season = game.season(), filterLinear = false, resetting = false;
  let tool = null, selection = null, dirtyMarks = true, pulse = 0, seenVersion = -1;

  const save = () => { if (resetting) return; if (online) return; try { localStorage.setItem(SAVE, game.save()); } catch (e) { console.warn('не удалось сохранить', e); } };
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
  window.addEventListener('pagehide', save);
  const filter = () => camera.zoom < 1 ? Phaser.Textures.FilterMode.LINEAR : Phaser.Textures.FilterMode.NEAREST;

  function home() { const c = world.countries[game.me]; camera.centerOn(c.cx * TS, c.cy * TS, Math.max(1.6, camera.viewW / 420)); }

  function dirty(x, y) {
    for (let cy = Math.floor((y - 2) / C); cy <= Math.floor((y + 2) / C); cy++)
      for (let cx = Math.floor((x - 2) / C); cx <= Math.floor((x + 2) / C); cx++) { const chunk = chunks.get(cx + ':' + cy); if (chunk) chunk.season = null; }
  }
  const dirtyBuilding = b => { const d = EG.BUILDINGS[b.type]; for (let y = 0; y <= d.h; y += 2) for (let x = 0; x <= d.w; x += 2) dirty(b.x + x, b.y + y); };

  function updateChunks(budgetMs) {
    const a = camera.toWorld(0, 0), b = camera.toWorld(camera.viewW, camera.viewH);
    const x0 = Math.max(0, Math.floor(a.x / PX)), x1 = Math.min(Math.ceil(world.width / C) - 1, Math.floor(b.x / PX));
    const y0 = Math.max(0, Math.floor(a.y / PX)), y1 = Math.min(Math.ceil(world.height / C) - 1, Math.floor(b.y / PX));
    const start = performance.now();
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const id = x + ':' + y;
      let chunk = chunks.get(id);
      if (chunk && chunk.season === season) continue;
      if (performance.now() - start > budgetMs) return;
      if (!chunk) {
        const key = 'chunk-' + id;
        chunk = { texture: scene.textures.addCanvas(key, painter.makeCanvas(PX, PX)) };
        scene.add.image(x * PX, y * PX, key).setOrigin(0, 0).setDepth(0);
        chunks.set(id, chunk);
      }
      painter.paintChunk(chunk.texture.getSourceImage(), x, y, season);
      chunk.season = season; chunk.texture.refresh(); chunk.texture.setFilter(filter());
    }
  }

  function textureFor(type) {
    const winter = season === 'winter', key = ['b', type, winter ? 'w' : 's'].join('-');
    if (!textures.has(key)) { scene.textures.addCanvas(key, EG.paintBuilding(type, winter)).setFilter(filter()); textures.add(key); }
    return key;
  }

  // Картинки зданий. Пока идёт стройка, здание «вырастает» снизу вверх.
  function syncSprites() {
    sprites.forEach((s, id) => { if (!game.buildings.has(id)) { s.image.destroy(); sprites.delete(id); } });
    game.buildings.forEach(b => {
      const key = textureFor(b.type);
      let s = sprites.get(b.id);
      if (!s || s.key !== key) {
        if (s) s.image.destroy();
        const image = scene.add.image(b.x * TS, b.y * TS - EG.BUILDING_TOP, key).setOrigin(0, 0).setDepth(1 + (b.y + EG.BUILDINGS[b.type].h) / 1000);
        s = { image, key, h: scene.textures.get(key).getSourceImage().height, w: scene.textures.get(key).getSourceImage().width, crop: -1 };
        sprites.set(b.id, s);
      }
      growSprite(b, s);
    });
    dirtyMarks = true;
  }
  function growSprite(b, s) {
    const c = b.progress >= 1 ? 1 : Math.round(b.progress * 100) / 100;
    if (c === s.crop) return;
    s.crop = c;
    if (c >= 1) s.image.setCrop(); else s.image.setCrop(0, Math.floor(s.h * (1 - c)), s.w, Math.ceil(s.h * c) + 1);
  }

  // Границы: у каждого государства своя линия. Где земли встречаются, встаёт двойная граница.
  function drawMarks() {
    const z = camera.zoom, W = world.width, H = world.height, hex = c => parseInt(c.substr(1), 16);
    marks.clear();
    const edge = (o, x1, y1, x2, y2) => {
      if (o === 255) return;
      marks.lineStyle(3 / z, hex(world.countries[o].color), 0.95); marks.lineBetween(x1, y1, x2, y2);
    };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const o = world.owner[y * W + x];
      if (x + 1 < W) { const r = world.owner[y * W + x + 1]; if (r !== o) { edge(o, (x + 1) * TS - 1, y * TS, (x + 1) * TS - 1, y * TS + 11); edge(r, (x + 1) * TS + 1, y * TS + 5, (x + 1) * TS + 1, y * TS + 16); } }
      if (y + 1 < H) { const d = world.owner[(y + 1) * W + x]; if (d !== o) { edge(o, x * TS, (y + 1) * TS - 1, x * TS + 11, (y + 1) * TS - 1); edge(d, x * TS + 5, (y + 1) * TS + 1, x * TS + 16, (y + 1) * TS + 1); } }
    }
    labels.forEach(l => l.setScale(1 / z));
  }

  // Рамки выбора пульсируют.
  function drawGhost(g) {
    const a = 0.3 + 0.15 * Math.sin(pulse * 6), lw = 2 / camera.zoom;
    const box = (x, y, w, h, color) => { g.fillStyle(color, a); g.fillRect(x * TS, y * TS, w * TS, h * TS); g.lineStyle(lw, color, 1); g.strokeRect(x * TS, y * TS, w * TS, h * TS); };
    if (selection) box(selection.x, selection.y, selection.w, selection.h, 0xffffff);
    if (!tool) return;
    if (tool.type && tool.at) box(tool.at.x, tool.at.y, EG.BUILDINGS[tool.type].w, EG.BUILDINGS[tool.type].h, tool.error ? 0xff4533 : 0x6dff5a);
    if (tool.road === true && tool.from) {
      const tiles = tool.to && tool.tiles ? tool.tiles : [tool.from];
      tiles.forEach(t => {
        const i = t.y * world.width + t.x;
        const bad = world.owner[i] !== game.me || game.occupied[i];
        box(t.x, t.y, 1, 1, bad ? 0xff4533 : game.road[i] ? 0x4fc3ff : 0x6dff5a);
      });
      // Точки А и Б обведены крупнее.
      g.lineStyle(3 / camera.zoom, 0xffd23f, 1); g.strokeRect(tool.from.x * TS - 1, tool.from.y * TS - 1, TS + 2, TS + 2);
      if (tool.to) { g.lineStyle(3 / camera.zoom, 0xffffff, 1); g.strokeRect(tool.to.x * TS - 1, tool.to.y * TS - 1, TS + 2, TS + 2); }
    }
  }

  const money = v => Math.round(v).toLocaleString('ru-RU');
  function describeTool() {
    if (!tool) return ui.action(null);
    if (tool.type) {
      const d = EG.BUILDINGS[tool.type], price = game.price(tool.type, game.me);
      if (!tool.at) return ui.action(d.name + ': нажмите на карту, куда поставить.', false);
      tool.error = game.check(tool.type, tool.at.x, tool.at.y, game.me);
      return ui.action(d.name + ': ' + (tool.error || money(price.money) + (d.mat > price.materials ? ' (с докупкой материалов)' : ' и ' + d.mat + ' материалов') + '. Стройка 5 секунд'), !tool.error);
    }
    if (tool.road === 'erase') return ui.action('Нажимайте на дорогу, чтобы убрать её.', false);
    if (!tool.from) return ui.action('Дорога: нажмите на точку А (начало).', false);
    if (!tool.to) return ui.action('Дорога: теперь нажмите на точку Б (конец). Точку А можно сбросить повторным нажатием на неё.', false);
    const opts = game.pathOptions(tool.from, tool.to, game.me);
    tool.opts = opts; tool.pick = (tool.pick || 0) % opts.length;
    const cur = opts[tool.pick];
    tool.tiles = cur.tiles; tool.error = cur.plan.error;
    const n = cur.plan.todo ? cur.plan.todo.length : 0;
    ui.action('Путь А → Б: ' + (cur.plan.error ? cur.plan.error + '. Нажмите другую точку Б' + (opts.length > 1 ? ' или «Другой путь».' : '.') : (n ? money(cur.plan.cost) + ' за ' + n + ' кл. Нажмите «Построить» или выберите другую точку Б.' : 'здесь уже есть дорога')) + (opts.length > 1 ? ' Вариант ' + (tool.pick + 1) + ' из ' + opts.length + '.' : ''), !cur.plan.error && n > 0, opts.length > 1);
  }

  function changed() { game.refresh(); syncSprites(); ui.update(speed); save(); }

  const actions = {
    home,
    setSpeed(v) { if (online) { if (v) EG.net.send({ t: 'speed', v }); return; } speed = v; ui.update(speed); },
    online: () => online ? { names: init.names } : null,
    leaveOnline() { try { sessionStorage.removeItem('eg-online'); } catch (e) { /* ок */ } EG.net.close(); location.reload(); },
    prefs: () => ({ ...prefs }),
    setPref(k, v) {
      prefs[k] = v; cfg.quality = prefs.quality; EG.sound.set({ sound: prefs.sound, music: prefs.music });
      try { localStorage.setItem(OPTS, JSON.stringify({ ...JSON.parse(localStorage.getItem(OPTS) || '{}'), quality: prefs.quality, sound: prefs.sound, music: prefs.music })); } catch (e) { /* ок */ }
    },
    choose(type) { selection = null; tool = { type }; describeTool(); },
    chooseRoad(kind) { selection = null; tool = { road: kind }; describeTool(); },
    cancel() { tool = null; if (ui) ui.action(null); },
    deselect() { selection = null; },
    confirm() {
      if (!tool) return;
      if (tool.type && tool.at) {
        const result = game.place(tool.type, tool.at.x, tool.at.y, game.me);
        if (result.building) { EG.sound.play('place'); dirtyBuilding(result.building); tool.at = null; if (EG.BUILDINGS[tool.type].unique) tool = null; }
      } else if (tool.from && tool.to) {
        const tiles = tool.tiles || game.path(tool.from, tool.to, game.me);
        if (!game.buildRoad(tiles, game.me).error) { EG.sound.play('place'); tiles.forEach(t => dirty(t.x, t.y)); tool.from = tool.to; tool.to = null; tool.pick = 0; tool.tiles = null; }
      }
      changed(); describeTool();
    },
    altRoad() { if (tool && tool.road === true) { tool.pick = (tool.pick || 0) + 1; describeTool(); } },
    changed,
    demolish(b) { dirtyBuilding(b); game.demolish(b); changed(); },
    options: () => ({ ...options }),
    toast(text, kind) { ui.toast(text, kind); },
    reset(o) { resetting = true; try { localStorage.removeItem(SAVE); if (o) localStorage.setItem(OPTS, JSON.stringify(o)); } catch (e) { /* нечего стирать */ } location.reload(); }
  };

  function tap(p) {
    const w = camera.toWorld(p.x, p.y), x = Math.floor(w.x / TS), y = Math.floor(w.y / TS);
    if (!world.inside(x, y)) return;
    if (tool) {
      if (tool.type) { const d = EG.BUILDINGS[tool.type]; tool.at = { x: x - (d.w >> 1), y: y - (d.h >> 1) }; }
      else if (tool.road === 'erase') { if (game.removeRoad(x, y, game.me)) { dirty(x, y); changed(); } }
      else if (!tool.from) { tool.from = { x, y }; tool.to = null; tool.error = null; tool.pick = 0; }
      else if (tool.from.x === x && tool.from.y === y) { tool.from = null; tool.to = null; tool.tiles = null; }
      else { tool.to = { x, y }; tool.pick = 0; }
      return describeTool();
    }
    const id = game.occupied[y * world.width + x];
    if (id) { const b = game.buildings.get(id), d = EG.BUILDINGS[b.type]; ui.show('building', b); selection = { x: b.x, y: b.y, w: d.w, h: d.h }; }
    else { ui.show('tile', { x, y }); selection = { x, y, w: 1, h: 1 }; }
  }

  function create() {
    scene = this;
    marks = this.add.graphics().setDepth(4);
    anim = this.add.graphics().setDepth(6);
    labels = world.countries.map(c => this.add.text(c.cx * TS, (c.cy - 6) * TS, '★ ' + c.name, {
      fontFamily: 'sans-serif', fontSize: '15px', fontStyle: 'bold', color: c.color, stroke: '#16222b', strokeThickness: 4
    }).setOrigin(0.5).setDepth(7));
    ui = EG.createUI(world, game, painter, camera, actions);
    ui.setSeason(season);
    syncSprites();
    camera.resize(this.scale.width, this.scale.height);
    home();
    this.scale.on('resize', size => camera.resize(size.width, size.height));
    EG.attachInput(this.game.canvas, camera, tap);
    ui.update(speed);
    if (!online) {
      let hasSave = false; try { hasSave = !!localStorage.getItem(SAVE); } catch (e) { /* нет */ }
      EG.title.ready({ play() {}, newGame() { ui.show('newgame'); }, online() { ui.show('online'); }, settings() { ui.show('settings'); } }, hasSave);
    }
    actions.mainMenu = () => { ui.close(); EG.title.show(); };
  }

  // В сетевой игре попадания считает сервер, здесь только красивый полёт и вспышки.
  const fired = new Set();
  function visualWar(dt) {
    const list = game.war.flying;
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i]; p.t += dt;
      const end = p.icept ? p.dur * 0.6 : p.dur;
      if (p.t < end) continue;
      list.splice(i, 1);
      if (fired.has(p.id)) continue;
      fired.add(p.id);
      const f = end / p.dur;
      if (p.icept) game.events.push({ type: 'intercept', x: p.ax + (p.tx - p.ax) * f, y: p.ay + (p.ty - p.ay) * f });
      else game.events.push({ type: 'boom', x: p.tx, y: p.ty, size: p.w === 'missiles' ? 3 : p.w === 'drones' ? 1 : 2 });
    }
  }
  let drawnZoom = 0;
  function update(time, delta) {
    const dt = Math.min(delta, 100) / 1000;
    pulse += dt;
    camera.glide(delta);
    const view = this.cameras.main;
    view.setZoom(camera.zoom);
    view.centerOn(camera.x, camera.y);

    // Стройка идёт в реальном времени: 5 секунд, на любой скорости игры и даже на паузе.
    if (pendingSnap) {
      const m = pendingSnap; pendingSnap = null;
      game.load(m.save); game.war.flying.length = 0; m.fly.forEach(p => { if (!fired.has(p.id)) game.war.flying.push(p); });
      game.refresh(); syncSprites(); ui.update(speed);
    }
    if (!online) game.warStep(dt); else visualWar(dt);
    const done = game.build(dt);
    let refreshed = false;
    if (done.length) { done.forEach(b => { fx.burst(b); dirtyBuilding(b); if (b.owner === game.me) EG.sound.play('done'); }); refreshed = true; save(); }
    sprites.forEach((s, id) => { const b = game.buildings.get(id); if (b && s.crop !== 1) growSprite(b, s); });

    if (!online && speed && !tool && !EG.title.open && ui.panel !== 'build' && !document.hidden) {
      clock += Math.min(delta, 200) * speed;
      while (clock >= DAY_MS) { clock -= DAY_MS; game.tick(); refreshed = true; if (game.day % 10 === 0) save(); }
    }
    if (refreshed) {
      if (game.season() !== season) { season = game.season(); ui.setSeason(season); sprites.forEach(s => s.image.destroy()); sprites.clear(); }
      syncSprites(); ui.update(speed);
    }

    const linear = camera.zoom < 1;
    if (linear !== filterLinear) {
      filterLinear = linear;
      chunks.forEach(c => c.texture.setFilter(filter()));
      textures.forEach(k => this.textures.get(k).setFilter(filter()));
    }
    updateChunks(14);
    if (dirtyMarks || camera.zoom !== drawnZoom) { drawnZoom = camera.zoom; dirtyMarks = false; drawMarks(); }
    marks.setAlpha(0.65 + 0.35 * Math.sin(pulse * 2.5));

    // Ночь приходит и уходит каждые ~3 минуты.
    const cyc = 0.5 - 0.5 * Math.cos(pulse / 190 * 6.283), night = Math.max(0, Math.min(1, (cyc - 0.6) * 3));
    game.events.forEach(e => { if (e.type === 'boom') EG.sound.play('boom'); else if (e.type === 'intercept') EG.sound.play('intercept'); else if (e.type === 'launch') EG.sound.play('launch'); });
    fx.draw(anim, camera, dt, season, night);
    while (game.notes.length) {
      const n = game.notes.shift();
      if (n.k !== game.me) continue;
      if (n.text.startsWith('ВОЙНА')) ui.banner(n.text);
      ui.toast(n.text, n.kind); ui.update(speed);
      EG.sound.play(n.kind === 'war' ? 'alert' : n.kind === 'offer' ? 'offer' : n.kind === 'bad' ? 'bad' : n.kind === 'good' ? 'coin' : 'click');
    }
    if (world.version !== seenVersion) { seenVersion = world.version; dirtyMarks = true; ui.setSeason(season); }
    drawGhost(anim);
  }

  EG.debug = { game, camera, actions };

  new Phaser.Game({
    type: Phaser.AUTO, parent: 'game', backgroundColor: '#1c3a52', pixelArt: true,
    scale: { mode: Phaser.Scale.RESIZE, width: '100%', height: '100%' },
    scene: { create, update }
  });
  }
})();
