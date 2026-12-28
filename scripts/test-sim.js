const assert = require('assert');
const EG = require('../www/js/config.js');
require('../www/js/catalog.js');
const { generate } = require('../www/js/world.js');
const { createGame } = require('../www/js/sim.js');

const world = generate(EG.CONFIG), game = createGame(world), c = game.countries[0];
const cap = world.countries[0];

assert(!game.buildRoad(game.path({ x: cap.cx - 18, y: cap.cy }, { x: cap.cx + 18, y: cap.cy })).error, 'дорога строится');
// Кратчайший путь в обход зданий до уже построенной дороги.
function driveway(start) {
  const queue = [[start]], seen = new Set([start.x + ':' + start.y]);
  for (let q = 0; q < queue.length && q < 4000; q++) {
    const path = queue[q], p = path[path.length - 1], i = p.y * world.width + p.x;
    if (!world.inside(p.x, p.y) || game.occupied[i] || world.owner[i] !== 0 || world.terrain[i] === 0) continue;
    if (game.road[i]) return path;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = { x: p.x + dx, y: p.y + dy }, key = n.x + ':' + n.y;
      if (!seen.has(key)) { seen.add(key); queue.push([...path, n]); }
    }
  }
  return null;
}
function auto(type) {
  for (let r = 0; r < 40; r++) for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) {
    const x = cap.cx + dx, y = cap.cy + dy;
    if (game.check(type, x, y)) continue;
    const before = [c.money, c.stocks.materials];
    const b = game.place(type, x, y).building;
    const route = driveway({ x: x - 1, y });
    if (!route || game.buildRoad(route).error) { game.demolish(b); [c.money, c.stocks.materials] = before; continue; }
    return b;
  }
  throw new Error('нет места: ' + type);
}
const made = ['townhall', 'farm', 'apartment', 'apartment', 'shop', 'lumber', 'quarry', 'coalmine', 'matplant', 'school', 'barracks'].map(auto);
assert(game.check('townhall', 5, 5), 'дворец только один');
assert(game.check('house', world.countries[1].cx, world.countries[1].cy), 'на чужой земле строить нельзя');

assert.strictEqual(game.build(4.9).length, 0, 'за 4,9 секунды ещё строится');
assert.strictEqual(game.build(0.1).length, made.length, 'ровно через 5 секунд всё готово');
for (let d = 0; d < 360; d++) game.tick();
const l = c.last, sum = o => Object.values(o).reduce((a, b) => a + b, 0);
console.log('через год: население', Math.round(c.pop), 'настроение', Math.round(c.satisfaction), 'деньги', Math.round(c.money),
  'доход', Math.round(sum(l.income)), 'расход', Math.round(sum(l.expense)), 'экспорт', Math.round(l.income.export), 'солдаты', Math.round(c.army.soldiers), 'мощь', c.might);
assert(c.pop > 1500, 'население растёт');
assert(Object.values(c.stocks).every(v => v >= 0 && isFinite(v)), 'склады в порядке');
assert(l.income.export > 0, 'излишки продаются');
assert(Math.round(c.army.soldiers) === 1000 && c.military >= 1000, 'армия набирается до предела');
assert(sum(l.income) > sum(l.expense) * 1.3, 'разумная держава хорошо зарабатывает');

const lone = game.place('house', cap.cx - 3, cap.cy - 12);
if (lone.building) { game.build(5); assert(lone.building.status.startsWith('нет дороги'), 'без дороги не работает'); }

const copy = createGame(world);
assert(copy.load(game.save()));
assert.strictEqual(copy.buildings.size, game.buildings.size, 'сохранение восстанавливает здания');
game.tick(); copy.tick();
assert(Math.abs(game.countries[0].money - copy.countries[0].money) < 1e-6, 'после загрузки расчёт тот же');
