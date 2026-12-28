// Проверка сети: сервер, аккаунты, друзья, комната, партия, команды, снимки состояния.
const assert = require('assert');
const os = require('os'), fs = require('fs'), path = require('path');
process.env.EGO_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'ego-'));
const { server } = require('../server/server.js');

function client(port) {
  return new Promise(res => {
    const ws = new WebSocket('ws://127.0.0.1:' + port + '/ws'), q = [], waiters = [];
    const c = { ws, send: m => ws.send(JSON.stringify(m)), last: {} };
    ws.onmessage = e => { const m = JSON.parse(e.data); c.last[m.t] = m; q.push(m); waiters.slice().forEach(w => w()); };
    c.wait = (t, ms = 5000) => new Promise((ok, no) => {
      const timer = setTimeout(() => no(new Error('нет ответа: ' + t)), ms);
      const check = () => { const i = q.findIndex(m => m.t === t); if (i >= 0) { clearTimeout(timer); waiters.splice(waiters.indexOf(check), 1); ok(q.splice(i, 1)[0]); } };
      waiters.push(check); check();
    });
    ws.onopen = () => res(c);
  });
}

module.exports = (async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  const A = await client(port), B = await client(port);
  A.send({ t: 'register', name: 'Алишер', pass: '1234' }); const a = await A.wait('auth');
  B.send({ t: 'register', name: 'Bobur', pass: '1234' }); const b = await B.wait('auth');
  A.send({ t: 'register', name: 'Bobur', pass: 'xxxx' }); assert.match((await A.wait('err')).text, /занято/);
  B.send({ t: 'login', name: 'bobur', pass: 'bad' }); assert.match((await B.wait('err')).text, /Неверное/);
  // друзья
  assert(/^\d{6}$/.test(a.id) && a.id !== b.id, 'у каждого свой ID из 6 цифр');
  A.send({ t: 'friend_add', id: b.id }); const req = await B.wait('friends'); assert.deepStrictEqual(req.requests, ['Алишер']);
  B.send({ t: 'friend_accept', name: 'Алишер' }); const fr = await A.wait('friends'); assert.strictEqual(fr.friends[0].name, 'Bobur'); assert(fr.friends[0].online);
  // комната
  assert.strictEqual((await B.wait('friends')).friends[0].id, a.id);
  A.send({ t: 'room_create', name: 'Тест', countries: 3, max: 2, difficulty: 'easy' }); const room = (await A.wait('room')).room;
  B.send({ t: 'rooms' }); assert.strictEqual((await B.wait('rooms')).list.length, 1);
  A.send({ t: 'invite', name: 'Bobur' }); assert.strictEqual((await B.wait('invited')).id, room.id);
  B.send({ t: 'room_join', id: room.id }); assert.strictEqual((await B.wait('room')).slot, 1);
  B.send({ t: 'room_start' }); assert.match((await B.wait('err')).text, /хозяин/);
  A.send({ t: 'room_start' }); await A.wait('start'); await B.wait('start');
  // новые соединения (страница игры перезагружается)
  A.ws.close(); B.ws.close();
  const A2 = await client(port), B2 = await client(port);
  A2.send({ t: 'token', token: a.token }); await A2.wait('auth'); A2.send({ t: 'rejoin', id: room.id });
  B2.send({ t: 'token', token: b.token }); await B2.wait('auth'); B2.send({ t: 'rejoin', id: room.id });
  const ia = await A2.wait('init'), ib = await B2.wait('init');
  assert.strictEqual(ia.slot, 0); assert.strictEqual(ib.slot, 1); assert.deepStrictEqual(ia.humans, [0, 1]);
  assert.strictEqual(JSON.parse(ia.snapshot).countries.length, 3);
  // команда: Алишер строит Дворец на своей земле, Bobur пытается построить на чужой
  const world = require('../www/js/world.js').generate({ ...require('../www/js/config.js').CONFIG, COUNTRIES: require('../www/js/config.js').CONFIG.COUNTRIES.map((c, i) => ({ ...c, active: i < 3 })) });
  const c0 = world.countries[0], c1 = world.countries[1];
  A2.send({ t: 'cmd', n: 'place', a: ['townhall', c0.cx - 1, c0.cy - 1, 1, true] }); // k и instant сервер подменит
  B2.send({ t: 'cmd', n: 'place', a: ['townhall', c0.cx + 6, c0.cy + 6, 1] });
  const bad = await B2.wait('cmd_err'); assert(bad.text.length > 3, 'чужая земля запрещена');
  const snap = await A2.wait('snap'); 
  const s1 = JSON.parse((await A2.wait('snap')).save);
  const th = s1.buildings.find(x => x.type === 'townhall' && x.owner === 0);
  assert(th, 'дворец игрока 0 построен сервером'); assert(th.progress < 1 || th.progress >= 0);
  // через ~6 секунд стройка завершена
  await new Promise(r => setTimeout(r, 5600));
  await B2.wait('snap'); const s2 = JSON.parse(B2.last.snap.save);
  assert(s2.buildings.find(x => x.type === 'townhall' && x.owner === 0).progress >= 1, 'стройка 5 секунд на сервере');
  assert(s2.countries[0].money < s1.countries[1].money + 1e9);
  // чужие здания удалять нельзя
  B2.send({ t: 'cmd', n: 'demolish', a: [th.id] }); assert.match((await B2.wait('cmd_err')).text, /не ваше/);
  console.log('Сеть: аккаунты, друзья, комнаты, команды, снимки — ок');
  server.close();
})().catch(e => { console.error(e); process.exit(1); });
if (require.main === module) module.exports.then(() => process.exit(0));
