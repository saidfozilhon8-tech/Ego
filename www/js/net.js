// Сеть: подключение к серверу Эгодипломатии (аккаунты, друзья, комнаты, сама игра).
// Сервер один и тот же для интернета и для локальной сети: node server/server.js
(function (root) {
  'use strict';
  const EG = root.EG = root.EG || {};
  // Команды игрока, которые идут на сервер. Номер аргумента — это «кто действует» (его сервер подставит сам).
  EG.NET_CMDS = {
    place: 3, placeConnected: 3, buildRoad: 1, removeRoad: 2, demolish: -1, research: 0, propose: 0, answerOffer: -1,
    gift: 0, sanction: 0, declareWar: 0, makePeace: 0, trade: 0, strike: 0, assault: 0, setTax: 0
  };

  const handlers = new Set();
  let ws = null, pingTimer = null, wantUrl = '';

  function normalize(url) {
    url = String(url || '').trim();
    if (!url) return '';
    if (!/^wss?:\/\//.test(url)) {
      const host = url.replace(/^https?:\/\//, '');
      // Адрес в локальной сети (IP, localhost, явный порт) — без шифрования; домен в интернете — защищённый wss.
      const local = /^(\d{1,3}\.){3}\d{1,3}(:\d+)?(\/|$)/.test(host) || /^localhost(:\d+)?(\/|$)/.test(host) || /:\d+(\/|$)/.test(host);
      url = (/^https:/.test(url) || (!/^http:/.test(url) && !local) ? 'wss://' : 'ws://') + host;
    }
    return url.replace(/\/+$/, '') + (/\/ws$/.test(url) ? '' : '/ws');
  }
  function defaultUrl() {
    try { const s = localStorage.getItem('eg-server'); if (s) return s; } catch (e) { /* нет памяти */ }
    if (root.location && /^https?:$/.test(root.location.protocol) && root.location.port !== '') return root.location.host;
    return (EG.CONFIG && EG.CONFIG.SERVER) || '';
  }

  const net = EG.net = {
    defaultUrl, normalize,
    get connected() { return !!ws && ws.readyState === 1; },
    on(fn) { handlers.add(fn); return () => handlers.delete(fn); },
    send(msg) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(msg)); },
    close() { if (ws) { try { ws.onclose = null; ws.close(); } catch (e) { /* уже закрыто */ } } ws = null; clearInterval(pingTimer); },
    // Открыть соединение. Возвращает Promise.
    open(url) {
      const full = normalize(url);
      return new Promise((resolve, reject) => {
        if (!full) return reject(new Error('Укажите адрес сервера'));
        net.close(); wantUrl = url;
        let settled = false;
        try { ws = new WebSocket(full); } catch (e) { return reject(new Error('Неверный адрес сервера')); }
        const timer = setTimeout(() => { if (!settled) { settled = true; reject(new Error('Сервер не отвечает')); try { ws.close(); } catch (e) { /* ничего */ } } }, 7000);
        ws.onopen = () => { settled = true; clearTimeout(timer); try { localStorage.setItem('eg-server', url); } catch (e) { /* ладно */ } pingTimer = setInterval(() => net.send({ t: 'ping' }), 20000); resolve(); };
        ws.onerror = () => { if (!settled) { settled = true; clearTimeout(timer); reject(new Error('Не удалось подключиться к серверу')); } };
        ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch (x) { return; } handlers.forEach(h => h(m)); };
        ws.onclose = () => { clearInterval(pingTimer); handlers.forEach(h => h({ t: 'closed' })); };
      });
    },
    // Войти в уже начатую партию после перезагрузки страницы.
    join(online, onInit, onFail) {
      let done = false;
      const stop = net.on(m => {
        if (m.t === 'auth') net.send({ t: 'rejoin', id: online.room });
        else if (m.t === 'init' && !done) { done = true; stop(); onInit(m); }
        else if (m.t === 'err' && !done) { done = true; stop(); onFail(m.text); }
      });
      net.open(online.url).then(() => net.send({ t: 'token', token: online.token })).catch(e => { if (!done) { done = true; onFail(e.message); } });
    },
    // Все изменения игрока идут и в локальную игру (мгновенный отклик), и на сервер (он главный).
    wrap(game) {
      let depth = 0;
      Object.keys(EG.NET_CMDS).forEach(name => {
        const orig = game[name];
        if (!orig) return;
        game[name] = (...a) => {
          if (depth) return orig(...a); // вложенный вызов (например, дорога внутри placeConnected): на сервер уйдёт только внешняя команда
          depth++; let r; try { r = orig(...a); } finally { depth--; }
          const args = a.map(x => (x && typeof x === 'object' && x.id !== undefined && x.type !== undefined && x.owner !== undefined) ? x.id : x);
          net.send({ t: 'cmd', n: name, a: args });
          return r;
        };
      });
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
