(function (root) {
  'use strict';
  const EG = root.EG || (root.EG = {});

  EG.RES = {
    wood: ['Дерево', 60], stone: ['Камень', 60], metal: ['Металл', 150], coal: ['Уголь', 90], oil: ['Нефть', 180],
    gas: ['Газ', 160], fuel: ['Топливо', 300], food: ['Еда', 100], materials: ['Стройматериалы', 200], goods: ['Товары', 400]
  };
  EG.DEPOSITS = { 1: ['coal', 'Залежь угля'], 2: ['metal', 'Залежь руды'], 3: ['oil', 'Нефтяное месторождение'], 4: ['gas', 'Газовое месторождение'] };
  EG.CATEGORIES = { home: 'Жильё', industry: 'Заработок', army: 'Армия', social: 'Город', trade: 'Торговля', transport: 'Транспорт' };
  EG.UNITS = {
    soldiers: { name: 'Солдаты', power: 1, upkeep: 15 },
    tanks: { name: 'Танки', power: 40, upkeep: 250 },
    jets: { name: 'Самолёты', power: 150, upkeep: 900 },
    pvo: { name: 'Комплексы ПВО', power: 100, upkeep: 500 },
    missiles: { name: 'Баллистические ракеты', power: 60, upkeep: 400 },
    drones: { name: 'Дроны', power: 2, upkeep: 10 },
    ships: { name: 'Корабли', power: 120, upkeep: 800 }
  };

  // Все здания сразу современные и максимальные: улучшений нет.
  const B = (cat, name, w, h, cost, mat, upkeep, jobs, extra) => Object.assign({ cat, name, w, h, cost, mat, upkeep, jobs }, extra);

  EG.BUILDINGS = {
    house:     B('home', 'Современный дом', 2, 2, 40000, 20, 300, 0, { housing: 300 }),
    apartment: B('home', 'Жилая высотка', 2, 2, 110000, 60, 900, 0, { housing: 900 }),
    complex:   B('home', 'Жилой квартал', 3, 3, 280000, 160, 2200, 0, { housing: 2600 }),

    farm:      B('industry', 'Агрокомплекс', 3, 3, 60000, 15, 700, 30, { make: { food: 260 }, need: 'grass' }),
    lumber:    B('industry', 'Лесокомбинат', 2, 2, 50000, 0, 700, 25, { make: { wood: 170 }, need: 'trees' }),
    quarry:    B('industry', 'Каменный карьер', 2, 2, 60000, 0, 800, 30, { make: { stone: 170 }, need: 'stone' }),
    coalmine:  B('industry', 'Угольная шахта', 2, 2, 100000, 20, 1200, 45, { make: { coal: 200 }, need: 'coal' }),
    oremine:   B('industry', 'Рудник', 2, 2, 130000, 30, 1500, 45, { make: { metal: 130 }, need: 'metal' }),
    oilrig:    B('industry', 'Нефтяная вышка', 2, 2, 180000, 40, 1800, 35, { make: { oil: 130 }, need: 'oil' }),
    gaswell:   B('industry', 'Газовый комплекс', 2, 2, 150000, 30, 1600, 25, { make: { gas: 130 }, need: 'gas' }),
    matplant:  B('industry', 'Стройкомбинат', 3, 2, 140000, 20, 1800, 55, { use: { wood: 80, stone: 80 }, make: { materials: 130 } }),
    refinery:  B('industry', 'Нефтезавод', 3, 3, 300000, 80, 3800, 75, { use: { oil: 100 }, make: { fuel: 90 } }),
    factory:   B('industry', 'Фабрика товаров', 3, 2, 240000, 70, 3000, 95, { use: { metal: 60, coal: 40 }, make: { goods: 90 } }),
    warehouse: B('industry', 'Склад', 2, 2, 60000, 20, 400, 10, { storage: 900 }),

    barracks:  B('army', 'Военная база', 3, 2, 150000, 60, 1500, 20, { unit: 'soldiers', rate: 200, cap: 1000 }),
    tankplant: B('army', 'Танковый завод', 3, 3, 350000, 120, 3500, 60, { unit: 'tanks', rate: 6, cap: 30, use: { metal: 40, fuel: 10 } }),
    airbase:   B('army', 'Авиабаза', 6, 3, 700000, 250, 7000, 80, { unit: 'jets', rate: 2, cap: 12, use: { fuel: 40, metal: 20 } }),
    airdefense:B('army', 'Комплекс ПВО', 2, 2, 220000, 80, 2000, 15, { unit: 'pvo', rate: 3, cap: 3 }),
    rocketbase:B('army', 'Ракетная база', 3, 3, 450000, 150, 4500, 50, { unit: 'missiles', rate: 3, cap: 24, use: { metal: 40, fuel: 30 } }),
    dronefactory:B('army', 'Дроновый завод', 3, 2, 260000, 90, 2800, 60, { unit: 'drones', rate: 60, cap: 400, use: { metal: 20, coal: 5 } }),
    shipyard:  B('army', 'Верфь', 3, 3, 400000, 150, 4000, 70, { unit: 'ships', rate: 1, cap: 6, use: { metal: 60, fuel: 20 }, need: 'water' }),
    outpost:   B('army', 'Застава', 2, 2, 30000, 10, 300, 5, { claim: 12 }),

    townhall:  B('social', 'Дворец правительства', 3, 3, 120000, 30, 1500, 20, { unique: true }),
    institute: B('social', 'Научный институт', 3, 2, 220000, 80, 3000, 60, { science: 1 }),
    hospital:  B('social', 'Медцентр', 3, 2, 160000, 60, 3000, 50, { health: 5000 }),
    school:    B('social', 'Школа', 3, 2, 100000, 40, 1600, 30, { school: 4000 }),
    university:B('social', 'Университет', 3, 3, 300000, 120, 4500, 80, { uni: 10000 }),
    fire:      B('social', 'Служба спасения', 2, 2, 80000, 30, 1200, 15, { safety: 3000 }),
    police:    B('social', 'Полиция', 2, 2, 80000, 30, 1200, 15, { safety: 3000 }),

    shop:      B('trade', 'Супермаркет', 2, 2, 50000, 15, 400, 15, { trade: 1500 }),
    mall:      B('trade', 'Торговый центр', 3, 3, 260000, 100, 2800, 90, { trade: 8000 }),
    office:    B('trade', 'Бизнес-центр', 2, 2, 250000, 90, 2200, 110, { business: 30000 }),

    bus:       B('transport', 'Автовокзал', 2, 2, 60000, 20, 800, 15, { comfort: 6 }),
    cargo:     B('transport', 'Логистический центр', 3, 2, 160000, 60, 1800, 40, { storage: 1200, logistics: 0.2 }),
    port:      B('transport', 'Морской порт', 3, 2, 240000, 90, 2800, 60, { make: { food: 150 }, storage: 800, need: 'water' }),
    airport:   B('transport', 'Аэропорт', 6, 3, 650000, 300, 7000, 150, { tourism: 30000, comfort: 8 })
  };

  EG.ROAD = { name: 'Дорога', cost: 1500, upkeep: 10 };
  EG.BRIDGE_FACTOR = 5;
  EG.BUILD_SECONDS = 5;
  if (typeof module !== 'undefined') module.exports = EG;
})(typeof window !== 'undefined' ? window : globalThis);
