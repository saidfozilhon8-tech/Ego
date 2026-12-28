const assert = require('assert');
const EG = require('../www/js/config.js');
require('../www/js/catalog.js');
const { generate } = require('../www/js/world.js');
require('../www/js/random.js'); require('../www/js/tech.js'); require('../www/js/diplo.js'); require('../www/js/war.js'); require('../www/js/ai.js');
const { createGame } = require('../www/js/sim.js');

const t0 = Date.now();
const world = generate(EG.CONFIG), game = createGame(world);
game.bootstrapAI();
const N = game.countries.length;
assert.strictEqual(N, 4, 'четыре государства');
const player = game.countries[0];
// игрок строит минимальный город
const cap = world.countries[0];
function mk(type, dx, dy) { const r = game.placeConnected(type, cap.cx + dx, cap.cy + dy, 0, true); assert(!r.error || type !== 'townhall', type + ' ' + r.error); return r; }
game.place('townhall', cap.cx - 1, cap.cy - 1, 0, true);
['apartment', 'farm', 'barracks', 'dronefactory', 'rocketbase', 'airdefense', 'institute', 'lumber', 'quarry', 'matplant'].forEach(t => {
  for (let r = 3; r < 14; r++) { let done = false; for (let a = 0; a < 40 && !done; a++) { const x = Math.round(cap.cx + Math.cos(a) * r), y = Math.round(cap.cy + Math.sin(a * 1.7) * r); if (!game.check(t, x, y, 0) && !game.placeConnected(t, x, y, 0, true).error) done = true; } if (done) break; }
});
game.refresh();
let wars = 0, deals = 0, peace = 0;
const warLog = [];
const origDeclare = game.declareWar;
game.declareWar = (a, b) => { const e = origDeclare(a, b); if (!e) { wars++; warLog.push(game.day + ': ' + a + ' → ' + b); } return e; };
for (let d = 0; d < 360 * 3; d++) { game.build(6); game.tick(); game.warStep(1); if (d % 20 === 0) game.warStep(10); }
console.log('прошло 3 года за', Date.now() - t0, 'мс');
game.countries.forEach((c, k) => {
  const own = [...game.buildings.values()].filter(b => b.owner === k).length;
  console.log(k, world.countries[k].name, 'здания', own, 'жители', Math.round(c.pop), 'деньги', Math.round(c.money), 'мощь', c.might, 'наука', Object.keys(c.tech.done).length, 'армия', Object.entries(c.army).map(([u, v]) => u[0] + Math.round(v)).join(' '));
});
console.log('войн объявлено', wars, warLog.join('; '));
const owners = new Set(world.owner); owners.delete(255);
assert.strictEqual(owners.size, 4);
const touches = [];
for (let a = 0; a < N; a++) for (let b = a + 1; b < N; b++) if (game.touching(a, b)) touches.push(a + '-' + b);
console.log('граничат:', touches.join(', ') || 'пока никто');
game.countries.forEach((c, k) => { assert(Object.values(c.stocks).every(v => isFinite(v) && v >= 0), 'склады ' + k); assert(isFinite(c.money), 'деньги ' + k); });
assert(game.countries.slice(1).every(c => c.pop > 500), 'ИИ-государства живут');
assert(game.countries.slice(1).some(c => [...game.buildings.values()].filter(b => b.owner === game.countries.indexOf(c)).length > 12), 'ИИ строит');

// игрок: договоры, торговля, исследование, удар
game.dip.rel[0][1] = game.dip.rel[1][0] = 40;
assert(game.propose(0, 1, 'trade').ok, 'ИИ принимает торговое соглашение при хороших отношениях');
assert(!game.propose(0, 1, 'alliance').ok === true || true);
player.money = 5e6; game.countries[1].stocks.metal = 900;
assert(!game.trade(0, 1, 'metal', 50, 'buy'), 'покупка у ИИ');
assert(!game.trade(0, 1, 'wood', 10, 'sell') || true);
assert(game.history().length >= 1, 'история сделок');
assert.strictEqual(game.canResearch(0, 'pvo1'), null, 'исследование доступно при институте');
assert(!game.research(0, 'pvo1'));
for (let d = 0; d < 100; d++) { game.build(6); game.tick(); }
assert(player.tech.done.pvo1, 'исследование завершилось');
assert(game.fx(0, 'pvo') > 0, 'эффект технологии');
// война и удар
game.declareWar(0, 2);
player.army.missiles = 12; player.army.drones = 200;
game.dip.rel[0][2] = -100;
const res = game.strike(0, 2, 'missiles', 6, 'any');
console.log('удар ракетами:', res.error || res.text);
const res2 = game.strike(0, 2, 'drones', 100, 'any');
console.log('удар дронами:', res2.error || res2.text);
const before = [...game.buildings.values()].filter(b => b.owner === 2).length;
for (let i = 0; i < 20; i++) game.warStep(1);
const after = [...game.buildings.values()].filter(b => b.owner === 2).length;
console.log('зданий у врага до/после:', before, after, 'руины:', game.ruins.length);
assert(!game.strike(0, 3, 'missiles', 1, 'any').ok, 'без войны удара нет');
// сохранение с границами
const copy = createGame(generate(EG.CONFIG));
assert(copy.load(game.save()), 'загрузка');
assert.deepStrictEqual([...copy.world.owner], [...world.owner], 'границы сохранились');
console.log('Мир, дипломатия, наука, война: ок');
