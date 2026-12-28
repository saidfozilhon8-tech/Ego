#!/usr/bin/env node
// Сервер Эгодипломатии 2.0: без внешних библиотек.
//  • раздаёт игру (http://IP:3000) — по Wi‑Fi можно открыть с телефона;
//  • WebSocket: аккаунты, друзья, комнаты;
//  • сама партия считается здесь (сервер главный), игроки шлют команды.
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const os = require('os');

const ROOT = process.env.EGO_WWW || path.join(__dirname, '..', 'www');
const DATA = process.env.EGO_DATA || path.join(__dirname, 'data');
const PORT = +process.env.PORT || 3000;

const EG = require('../www/js/config.js');
require('../www/js/catalog.js');
const { generate } = require('../www/js/world.js');
['random', 'tech', 'diplo', 'war', 'ai'].forEach(m => require('../www/js/' + m + '.js'));
const { createGame } = require('../www/js/sim.js');
require('../www/js/net.js');
const CMDS = EG.NET_CMDS;

// ---------- База: аккаунты и друзья (файл JSON) ----------
fs.mkdirSync(DATA, { recursive: true });
const DB_FILE = path.join(DATA, 'db.json');
let db = { users: {} };
try { db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8')); } catch (e) { /* первый запуск */ }
// У каждого игрока есть личный ID из 6 цифр: по нему добавляют в друзья.
const newId = () => { let id; do { id = String(100000 + crypto.randomInt(900000)); } while (Object.values(db.users).some(u => u.id === id)); return id; };
Object.values(db.users).forEach(u => { if (!u.id) u.id = newId(); });
let dbTimer = null;
const saveDb = () => { clearTimeout(dbTimer); dbTimer = setTimeout(() => fs.writeFile(DB_FILE, JSON.stringify(db), () => {}), 300); };
const key = n => String(n).trim().toLowerCase();
const hashPass = (pass, salt) => crypto.scryptSync(pass, salt, 32).toString('hex');
const validName = n => /^[A-Za-z0-9А-Яа-яЁё_\-]{3,16}$/.test(n);

// ---------- Минимальный WebSocket (RFC 6455) ----------
function accept(req, socket) {
  const k = req.headers['sec-websocket-key'];
  if (!k) return socket.destroy();
  const h = crypto.createHash('sha1').update(k + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + h + '\r\n\r\n');
  const client = { socket, buf: Buffer.alloc(0), frag: [], alive: true, user: null, room: null, onmsg: null, onclose: null };
  socket.on('data', d => { client.buf = Buffer.concat([client.buf, d]); try { parse(client); } catch (e) { socket.destroy(); } });
  socket.on('close', () => { client.alive = false; client.onclose && client.onclose(); });
  socket.on('error', () => socket.destroy());
  return client;
}
function parse(c) {
  for (;;) {
    const b = c.buf;
    if (b.length < 2) return;
    const fin = !!(b[0] & 0x80), op = b[0] & 15, masked = !!(b[1] & 0x80);
    let len = b[1] & 127, off = 2;
    if (len === 126) { if (b.length < 4) return; len = b.readUInt16BE(2); off = 4; }
    else if (len === 127) { if (b.length < 10) return; len = Number(b.readBigUInt64BE(2)); off = 10; }
    if (len > 4 * 1024 * 1024) throw new Error('слишком большой кадр');
    if (b.length < off + (masked ? 4 : 0) + len) return;
    let payload = b.subarray(off + (masked ? 4 : 0), off + (masked ? 4 : 0) + len);
    if (masked) { const m = b.subarray(off, off + 4); payload = Buffer.from(payload.map((x, i) => x ^ m[i & 3])); }
    c.buf = b.subarray(off + (masked ? 4 : 0) + len);
    if (op === 8) return c.socket.end();
    if (op === 9) { sendFrame(c, 10, payload); continue; }
    if (op === 10) continue;
    c.frag.push(payload);
    if (fin) { const text = Buffer.concat(c.frag).toString('utf8'); c.frag = []; c.onmsg && c.onmsg(text); }
  }
}
function sendFrame(c, op, payload) {
  if (!c.alive) return;
  const n = payload.length; let head;
  if (n < 126) head = Buffer.from([0x80 | op, n]);
  else if (n < 65536) { head = Buffer.alloc(4); head[0] = 0x80 | op; head[1] = 126; head.writeUInt16BE(n, 2); }
  else { head = Buffer.alloc(10); head[0] = 0x80 | op; head[1] = 127; head.writeBigUInt64BE(BigInt(n), 2); }
  c.socket.write(Buffer.concat([head, payload]));
}
const send = (c, msg) => sendFrame(c, 1, Buffer.from(JSON.stringify(msg)));

// ---------- Пользователи онлайн, друзья ----------
const online = new Map(); // key -> client
const roomOf = k => { const c = online.get(k); const r = c && c.room && rooms.get(c.room); return r && !r.game ? r.id : null; };
const publicFriends = u => u.friends.map(n => ({ name: db.users[n].name, id: db.users[n].id, online: online.has(n), room: roomOf(n) }));
function pushFriends(k) {
  const c = online.get(k), u = db.users[k];
  if (c && u) send(c, { t: 'friends', id: u.id, friends: publicFriends(u), requests: u.requests.map(n => db.users[n].name) });
}
function notifyFriendsPresence(k) { (db.users[k] ? db.users[k].friends : []).forEach(pushFriends); }
function authOk(c, k) {
  const u = db.users[k];
  if (online.has(k) && online.get(k) !== c) { try { online.get(k).socket.destroy(); } catch (e) { /* ок */ } }
  c.user = k; online.set(k, c);
  send(c, { t: 'auth', name: u.name, id: u.id, token: u.token, friends: publicFriends(u), requests: u.requests.map(n => db.users[n].name) });
  notifyFriendsPresence(k);
}

// ---------- Комнаты и партии ----------
const rooms = new Map();
let roomSeq = 1;
const DAY_MS = 1500;
const roomInfo = r => ({ id: r.id, name: r.name, host: db.users[r.host].name, players: r.players.map(k => db.users[k].name), max: r.max, countries: r.countries, difficulty: r.difficulty, started: !!r.game });
const roomSend = (r, msg) => r.players.forEach(k => { const c = online.get(k); if (c && c.room === r.id) send(c, msg); });
const lobbyList = () => [...rooms.values()].map(roomInfo);
function pushRoom(r) {
  r.players.forEach(k => notifyFriendsPresence(k)); r.players.forEach(k => { const c = online.get(k); if (c && c.room === r.id) send(c, { t: 'room', room: roomInfo(r), slot: r.players.indexOf(k) }); }); }

function startGame(r) {
  const cfg = { ...EG.CONFIG, COUNTRIES: EG.CONFIG.COUNTRIES.map((c, i) => ({ ...c, active: i < r.countries })) };
  const world = generate(cfg), game = createGame(world);
  game.difficulty = r.difficulty;
  game.humans = new Set(r.players.map((_, i) => i));
  game.bootstrapAI(); game.updateBorders(); game.applyDifficulty(); game.refresh();
  r.world = world; r.game = game; r.clock = 0; r.speed = 1; r.snapT = 0; r.last = Date.now();
}

function stepRoom(r, dt) {
  const g = r.game;
  g.warStep(dt); g.build(dt);
  r.clock += dt * 1000 * r.speed;
  let ticked = false;
  while (r.clock >= DAY_MS) { r.clock -= DAY_MS; g.tick(); ticked = true; if (g.day % 15 === 0) saveRoom(r); }
  if (ticked) g.refresh();
  // Заметки раздаём адресатам, остальные события отправляем всем.
  const notes = g.notes.splice(0);
  r.players.forEach((k, slot) => {
    const c = online.get(k);
    if (c && c.room === r.id) { const mine = notes.filter(n => n.k === slot); if (mine.length) send(c, { t: 'notes', list: mine }); }
  });
  r.snapT += dt;
  const flying = g.war.flying.length > 0;
  if (r.snapT >= (flying ? 0.25 : 1) || ticked) { r.snapT = 0; broadcastSnap(r); }
  g.events.length = 0;
}
function broadcastSnap(r, only) {
  const g = r.game;
  const msg = { t: 'snap', save: g.save(), fly: g.war.flying, speed: r.speed };
  const text = JSON.stringify(msg);
  (only ? [only] : r.players.map(k => online.get(k))).forEach(c => { if (c && c.alive && c.room === r.id) sendFrame(c, 1, Buffer.from(text)); });
}
function saveRoom(r) {
  try { fs.mkdirSync(path.join(DATA, 'rooms'), { recursive: true }); fs.writeFile(path.join(DATA, 'rooms', r.id + '.json'), JSON.stringify({ meta: roomInfo(r), players: r.players, save: r.game.save() }), () => {}); } catch (e) { /* не критично */ }
}
setInterval(() => {
  const now = Date.now();
  rooms.forEach(r => {
    if (!r.game) return;
    const dt = Math.min(0.5, (now - r.last) / 1000); r.last = now;
    try { stepRoom(r, dt); } catch (e) { console.error('ошибка в комнате', r.id, e); }
  });
}, 100);

function leaveRoom(c) {
  if (!c.room) return;
  const r = rooms.get(c.room); c.room = null;
  notifyFriendsPresence(c.user);
  if (!r) return;
  if (!r.game) { // в лобби: игрок уходит насовсем
    r.players = r.players.filter(k => k !== c.user);
    if (!r.players.length) rooms.delete(r.id);
    else { if (r.host === c.user) r.host = r.players[0]; pushRoom(r); }
  }
}
function execCommand(r, slot, m) {
  const g = r.game, name = m.n, spec = CMDS[name];
  if (spec === undefined || !Array.isArray(m.a)) return { error: 'Неизвестная команда' };
  const a = m.a.slice(0, 8);
  if (name === 'demolish') {
    const b = g.buildings.get(a[0]);
    if (!b || b.owner !== slot) return { error: 'Это не ваше здание' };
    g.demolish(b); return { ok: true };
  }
  if (name === 'answerOffer') {
    const o = g.dip.offers.find(x => x.id === a[0]);
    if (!o || o.to !== slot) return { error: 'Нет такого предложения' };
    g.answerOffer(a[0], !!a[1]); return { ok: true };
  }
  a[spec] = slot;
  if (name === 'place' || name === 'placeConnected') a[4] = false; // мгновенная стройка только для служебных нужд
  if ((name === 'propose' || name === 'gift' || name === 'sanction' || name === 'declareWar' || name === 'makePeace' || name === 'trade' || name === 'strike' || name === 'assault') && (a[1] === slot || !g.countries[a[1]])) return { error: 'Неверная цель' };
  if (name === 'makePeace') a[2] = false;
  return g[name](...a);
}

function onMessage(c, text) {
  let m; try { m = JSON.parse(text); } catch (e) { return; }
  const err = t => send(c, { t: 'err', text: t });
  switch (m.t) {
    case 'ping': return send(c, { t: 'pong' });
    case 'register': {
      const name = String(m.name || '').trim(), pass = String(m.pass || '');
      if (!validName(name)) return err('Имя: 3–16 символов, буквы, цифры, _ и -');
      if (pass.length < 4) return err('Пароль не короче 4 символов');
      if (db.users[key(name)]) return err('Такое имя уже занято');
      const salt = crypto.randomBytes(16).toString('hex');
      db.users[key(name)] = { name, salt, hash: hashPass(pass, salt), token: crypto.randomBytes(24).toString('hex'), id: newId(), friends: [], requests: [] };
      saveDb(); return authOk(c, key(name));
    }
    case 'login': {
      const u = db.users[key(m.name)];
      if (!u || hashPass(String(m.pass || ''), u.salt) !== u.hash) return err('Неверное имя или пароль');
      return authOk(c, key(m.name));
    }
    case 'token': {
      const k = Object.keys(db.users).find(x => db.users[x].token === m.token);
      if (!k) return err('Нужно войти заново');
      return authOk(c, k);
    }
  }
  if (!c.user) return err('Сначала войдите');
  const me = db.users[c.user];
  switch (m.t) {
    case 'friend_add': {
      const k = m.id ? Object.keys(db.users).find(x => db.users[x].id === String(m.id).trim()) : key(m.name), u = db.users[k];
      if (!u) return err('Игрок не найден');
      if (k === c.user) return err('Это вы');
      if (me.friends.includes(k)) return err('Уже в друзьях');
      if (me.requests.includes(k)) { me.requests = me.requests.filter(x => x !== k); me.friends.push(k); u.friends.push(c.user); saveDb(); pushFriends(c.user); return pushFriends(k); }
      if (!u.requests.includes(c.user)) u.requests.push(c.user);
      saveDb(); pushFriends(k); return send(c, { t: 'info', text: 'Заявка отправлена: ' + u.name });
    }
    case 'friend_accept': {
      const k = key(m.name);
      if (!me.requests.includes(k)) return err('Нет такой заявки');
      me.requests = me.requests.filter(x => x !== k); me.friends.push(k); db.users[k].friends.push(c.user);
      saveDb(); pushFriends(c.user); return pushFriends(k);
    }
    case 'friend_remove': {
      const k = key(m.name);
      me.friends = me.friends.filter(x => x !== k); me.requests = me.requests.filter(x => x !== k);
      if (db.users[k]) db.users[k].friends = db.users[k].friends.filter(x => x !== c.user);
      saveDb(); pushFriends(c.user); return pushFriends(k);
    }
    case 'rooms': return send(c, { t: 'rooms', list: lobbyList() });
    case 'room_create': {
      leaveRoom(c);
      const countries = Math.max(2, Math.min(6, +m.countries || 4)), max = Math.max(2, Math.min(countries, +m.max || 2));
      const r = { id: 'r' + (roomSeq++), name: String(m.name || 'Партия').slice(0, 24), host: c.user, players: [c.user], max, countries, difficulty: ['easy', 'normal', 'hard'].includes(m.difficulty) ? m.difficulty : 'normal', game: null };
      rooms.set(r.id, r); c.room = r.id; return pushRoom(r);
    }
    case 'room_join': {
      const r = rooms.get(m.id);
      if (!r) return err('Комната не найдена');
      if (r.game) return err('Партия уже идёт');
      if (r.players.length >= r.max) return err('Комната заполнена');
      leaveRoom(c);
      if (!r.players.includes(c.user)) r.players.push(c.user);
      c.room = r.id; return pushRoom(r);
    }
    case 'room_leave': leaveRoom(c); return send(c, { t: 'room', room: null });
    case 'invite': {
      const k = key(m.name), t = online.get(k), r = rooms.get(c.room);
      if (!r || !t) return err('Друг не в сети или вы не в комнате');
      return send(t, { t: 'invited', from: me.name, id: r.id, name: r.name });
    }
    case 'room_start': {
      const r = rooms.get(c.room);
      if (!r || r.host !== c.user) return err('Начать может только хозяин комнаты');
      if (!r.game) startGame(r);
      return roomSend(r, { t: 'start', id: r.id });
    }
    case 'rejoin': {
      const r = rooms.get(m.id);
      if (!r || !r.game) return err('Партия не найдена');
      const slot = r.players.indexOf(c.user);
      if (slot < 0) return err('Вы не участник этой партии');
      c.room = r.id;
      send(c, { t: 'init', options: { countries: r.countries, difficulty: r.difficulty }, slot, humans: r.players.map((_, i) => i), names: r.players.map(k => db.users[k].name), snapshot: r.game.save(), speed: r.speed });
      return;
    }
    case 'speed': {
      const r = rooms.get(c.room);
      if (r && r.game && r.host === c.user && [1, 2, 4].includes(m.v)) { r.speed = m.v; roomSend(r, { t: 'speedset', v: m.v }); }
      return;
    }
    case 'cmd': {
      const r = rooms.get(c.room);
      if (!r || !r.game) return;
      const slot = r.players.indexOf(c.user);
      if (slot < 0) return;
      let res; try { res = execCommand(r, slot, m); } catch (e) { res = { error: 'Ошибка команды' }; }
      if (res && res.error) send(c, { t: 'cmd_err', text: res.error });
      else if (typeof res === 'string') send(c, { t: 'cmd_err', text: res });
      broadcastSnap(r);
      return;
    }
  }
}

// ---------- HTTP: раздача игры ----------
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.json': 'application/json', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent((req.url || '/').split('?')[0]);
  if (p === '/health') { res.writeHead(200); return res.end('ok'); }
  if (p.endsWith('/')) p += 'index.html';
  if (p === '/vendor/phaser.min.js' && !fs.existsSync(path.join(ROOT, 'vendor', 'phaser.min.js'))) {
    const local = path.join(__dirname, '..', 'node_modules', 'phaser', 'dist', 'phaser.min.js');
    if (fs.existsSync(local)) return fs.createReadStream(local).on('open', () => res.writeHead(200, { 'Content-Type': MIME['.js'] })).pipe(res);
    res.writeHead(302, { Location: 'https://cdn.jsdelivr.net/npm/phaser@3.90.0/dist/phaser.min.js' }); return res.end();
  }
  const file = path.normalize(path.join(ROOT, p));
  if (!file.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (e, data) => {
    if (e) { res.writeHead(404); return res.end('Не найдено'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
});
server.on('upgrade', (req, socket) => {
  const c = accept(req, socket);
  if (!c) return;
  c.onmsg = text => { try { onMessage(c, text); } catch (e) { console.error(e); } };
  c.onclose = () => {
    const k = c.user;
    leaveRoom(c);
    if (k && online.get(k) === c) { online.delete(k); notifyFriendsPresence(k); }
  };
});

function lanAddresses() {
  const out = [];
  Object.values(os.networkInterfaces()).forEach(l => l.forEach(i => { if (i.family === 'IPv4' && !i.internal) out.push(i.address); }));
  return out;
}
if (require.main === module) {
  server.listen(PORT, '0.0.0.0', () => {
    console.log('Эгодипломатия 2.0 — сервер запущен на порту ' + PORT);
    console.log('По Wi‑Fi откройте на телефоне:  ' + (lanAddresses().map(a => 'http://' + a + ':' + PORT).join('   ') || 'http://<IP компьютера>:' + PORT));
  });
}
module.exports = { server, rooms, db, PORT };
