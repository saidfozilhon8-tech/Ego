const assert = require('assert');
const { CONFIG } = require('../www/js/config.js');
const { generate, T } = require('../www/js/world.js');
const { createCamera } = require('../www/js/camera.js');

const world = generate(CONFIG);
assert.strictEqual(world.countries.length, 4, 'в игре четыре государства');
world.countries.forEach((c, k) => {
  assert.strictEqual(world.terrainAt(c.cx, c.cy), T.GRASS, 'столица на суше');
  assert.strictEqual(world.ownerAt(c.cx, c.cy), k, 'столица на своей территории');
});
assert.deepStrictEqual(generate(CONFIG).terrain, world.terrain, 'мир детерминирован');
const six = generate({ ...CONFIG, COUNTRIES: CONFIG.COUNTRIES.map(c => ({ ...c, active: true })) });
assert.strictEqual(new Set(six.owner).size, 7, 'архитектура держит 6 государств (+ нейтральная земля)');

const cam = createCamera(3072, 2048, 5);
cam.resize(390, 844); cam.centerOn(1000, 1000, 2);
const before = cam.toWorld(100, 200);
cam.zoomAt(1.5, 100, 200);
const after = cam.toWorld(100, 200);
assert(Math.abs(before.x - after.x) < 1e-6 && Math.abs(before.y - after.y) < 1e-6, 'точка под пальцем не уезжает');
cam.pan(1e6, 1e6);
assert(cam.toWorld(0, 0).x >= -1e-6, 'камера не выходит за карту');
cam.zoomAt(1e-6, 0, 0);
assert(Math.abs(cam.zoom - 390 / 3072) < 1e-9, 'вся карта помещается по ширине');
require('./test-sim.js');
require('./test-world.js');
const { createGame } = require('../www/js/sim.js');
{
  // Дороги: из А в Б показываются несколько путей, преграды обходятся.
  const w = generate(CONFIG), g = createGame(w), c = w.countries[0];
  g.place('townhall', c.cx - 1, c.cy - 1, 0, true);
  const A = { x: c.cx - 8, y: c.cy + 4 }, B = { x: c.cx + 8, y: c.cy + 10 };
  const opts = g.pathOptions(A, B, 0);
  assert(opts.length >= 2, 'есть варианты пути (сначала по горизонтали / по вертикали)');
  assert(opts[0].tiles[0].x === A.x && opts[0].tiles[opts[0].tiles.length - 1].x === B.x, 'путь идёт из А в Б');
  assert(opts[0].tiles.every((t, i, a) => !i || Math.abs(t.x - a[i - 1].x) + Math.abs(t.y - a[i - 1].y) === 1), 'путь без разрывов');
  // стена из зданий поперёк прямого пути: умный вариант должен обойти
  g.place('barracks', c.cx, c.cy + 6, 0, true);
  const around = g.pathOptions({ x: c.cx - 3, y: c.cy + 7 }, { x: c.cx + 6, y: c.cy + 7 }, 0).filter(o => !o.plan.error);
  assert(around.length >= 1, 'здание на пути обходится');
}
{
  global.EG = global.EG || {}; require('../www/js/net.js');
  const n = global.EG.net.normalize;
  assert.strictEqual(n('192.168.1.5:3000'), 'ws://192.168.1.5:3000/ws');
  assert.strictEqual(n('ego.onrender.com'), 'wss://ego.onrender.com/ws');
  assert.strictEqual(n('https://ego.onrender.com/'), 'wss://ego.onrender.com/ws');
  assert.strictEqual(n('localhost:3000'), 'ws://localhost:3000/ws');
}
require('./test-net.js').then(() => { console.log('Все проверки пройдены'); process.exit(0); });

