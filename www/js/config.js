(function (root) {
  'use strict';
  const EG = root.EG || (root.EG = {});

  EG.CONFIG = {
    TILE: 16,          // пикселей в одной клетке
    CHUNK: 16,         // клеток в стороне чанка
    MAP_W: 192,
    MAP_H: 128,
    SEED: 20261216,
    MAX_ZOOM: 5,
    SERVER: '',        // адрес вашего сервера по умолчанию (например ego.onrender.com); пусто — вводится в игре
    START_BUDGET: 2000000,
    // 6 мест под государства; в версии 1.0 включены первые два.
    COUNTRIES: [
      { id: 'player', name: 'Оазия',      color: '#ffcf4a', capital: [0.24, 0.52], active: true },
      { id: 'ai1',    name: 'Северогорье', color: '#ff6a55', capital: [0.76, 0.46], active: true },
      { id: 'ai2',    name: 'Речная Лига', color: '#4fc3ff', capital: [0.50, 0.14], active: true },
      { id: 'ai3',    name: 'Степной Союз', color: '#b98cff', capital: [0.50, 0.86], active: true },
      { id: 'ai4',    name: 'Лесной Край', color: '#6fe08a', capital: [0.14, 0.14], active: false },
      { id: 'ai5',    name: 'Каменный Берег', color: '#ff9ad5', capital: [0.86, 0.86], active: false }
    ]
  };

  if (typeof module !== 'undefined') module.exports = EG;
})(typeof window !== 'undefined' ? window : globalThis);
