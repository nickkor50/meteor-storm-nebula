/* ==========================================================================
 * «Метеорный шторм» — космическая аркада на реакцию.
 * Управление: стрелки/A-D, мышь или палец; пробел или кнопка «Щит».
 * Реклама: полноэкранная перед новой попыткой (после 15 секунд игры)
 * и rewarded-видео за возрождение (один раз за попытку).
 * ========================================================================== */
(function () {
  'use strict';

  // Отдельный полигон рейдеров: /?raiderlab=1 (или raiders-test.html).
  // Только эти три корабля, без метеоров, боссов, стрельбы игрока и заданий.
  var RAIDER_LAB = /[?&]raiderlab=1(?:&|$)/.test(location.search);

  var Platform = window.YG;
  var I18N = window.MSI18N;

  function tr(key, vars) {
    return I18N ? I18N.t(key, vars) : key;
  }

  /* ======================================================================
   * Настройки
   * ==================================================================== */

  var CFG = {
    // Полноэкранная реклама перед новой попыткой:
    adMinRunSeconds: 15,       // не показываем, если попытка длилась меньше 15 с
    adCooldownMs: 45000,       // между показанными блоками — не чаще, чем раз в 45 с
    adAttemptCooldownMs: 10000, // между попытками показа — не чаще, чем раз в 10 с

    // Rewarded-реклама за возрождение:
    reviveEnabled: true,       // false — полностью отключить возрождение за рекламу

    // Геймплей:
    shieldCost: 3,         // кристаллов на щит
    reviveEnergy: 1,       // энергия после возрождения
    fireInterval: 0.15,    // интервал автоогня, с
    maxAsteroids: 44,
    maxParticles: 420,
    comboWindow: 3.0,      // серия сгорает, если 3 секунды не сбивать метеоры
    comboCells: 5,         // каждые 5 сбитых подряд повышают множитель
    maxMultiplier: 5,
    startInvuln: 1.2,
    reviveInvuln: 2.6,
    shieldInvuln: 1.3,
    crystalChance: 0.16,
    shieldCrystalChance: 0.06,

    // Волны и временные бонусы:
    waveSeconds: 15,             // длительность волны, с
    sectorWaves: 5,              // волн в секторе; после них — босс и новый сектор
    powerupChance: 0.035,        // шанс случайного бонуса с метеора
    powerupCooldownSeconds: 9,   // случайные бонусы — не чаще раза в 9 с
    beamTickInterval: 0.13,      // как часто плазменный луч наносит урон, с
    magnetPullSpeed: 0.9,        // скорость притяжения пикапов (доля H в секунду)
    slowFactor: 0.55,            // множитель скорости метеоров под замедлением

    // Клавиатурное управление кораблём: скорость в долях экрана в секунду и
    // сглаживание разгона/торможения (1/с). Меньше — плавнее и не так резко.
    keySpeedX: 0.55,
    keySpeedY: 0.48,
    keySmooth: 16,

    // Фон:
    bgWarpSeconds: 1.7           // длительность эффекта гиперпрыжка, с
  };

  // Версия сохранений — новая, чтобы прогресс игроков начался с чистого листа.
  // Старые ключи v1 удаляются ниже; звук остаётся в v1 и не сбрасывается.
  var BEST_KEY = 'meteor-storm.best.v2';
  var SOUND_KEY = 'meteor-storm.sound.v1';
  var MUSIC_ON_KEY = 'meteor-storm.musicOn.v1';
  var MUSIC_VOLUME_KEY = 'meteor-storm.musicVolume.v1';
  var SFX_VOLUME_KEY = 'meteor-storm.sfxVolume.v1';
  var LANGUAGE_KEY = 'meteor-storm.lang.v1';
  var LANGUAGE_MANUAL_KEY = 'meteor-storm.lang.manual.v1';
  var GOD_KEY = 'meteor-storm.god.v1';
  var SHIPS_RESET_KEY = 'meteor-storm.shipsReset.v1';
  var RATING_KEY = 'meteor-storm.rating.v1';
  var SECTOR_KEY = 'meteor-storm.sector.v2';
  var OLD_KEYS = [
    'meteor-storm.best.v1',
    'meteor-storm.wave.v1',
    'meteor-storm.ships.v1',
    'meteor-storm.ship.selected.v1',
    GOD_KEY,
    SHIPS_RESET_KEY
  ];

  // Музыка из свободной библиотеки OpenGameArt.org (лицензии и авторы — в audio/CREDITS.md).
  // Фоновая музыка выбирается автоматически по сектору (цикл 1–5), боевая тема — по боссу
  // (боссы 1–5, затем снова по кругу). В настройках звука треки можно послушать.
  // Файлы подключаются лениво (Audio создаётся только при запуске трека).
  var MUSIC_TRACKS = [
    { id: 'iridescent-alt', title: 'Тихая глубина', subtitle: 'Спокойный космический эмбиент', file: 'audio/iridescent-deep-alt-loop.ogg', author: 'Tsorthan Grove', license: 'CC0' },
    { id: 'space-dungeon', title: 'Космическое подземелье', subtitle: 'Тёмный синтвейв · 100 BPM', file: 'audio/space-dungeon.ogg', author: 'MintoDog', license: 'CC0' },
    { id: 'hard-battle', title: 'Разряд', subtitle: 'Энергичный EDM · 140 BPM', file: 'audio/hard-battle.ogg', author: 'MintoDog', license: 'CC0' },
    { id: 'ominous', title: 'Зловещий горизонт', subtitle: 'Тёмный sci-fi эмбиент', file: 'audio/ominous-sci-fi-menu.ogg', author: 'Eric Matyas', license: 'CC BY 3.0' },
    { id: 'deep-space', title: 'Глубокий космос', subtitle: 'Тёмная механическая атмосфера', file: 'audio/deep-space-outpost.mp3', author: 'Eric Matyas', license: 'CC BY 3.0' }
  ];
  var SECTOR_MUSIC = ['iridescent-alt', 'space-dungeon', 'hard-battle', 'ominous', 'deep-space'];
  var BOSS_TRACKS = [
    { id: 'heavy-battle', bossId: 'golem', title: 'Тяжёлый бой', subtitle: 'Металл · 110 BPM · сдержаннее', file: 'audio/boss-heavy-battle.ogg', author: 'MintoDog', license: 'CC0', bpm: 110 },
    { id: 'space-skirmish', bossId: 'eye', title: 'Схватка в пустоте', subtitle: 'Боевой синтвейв · 130 BPM', file: 'audio/boss-space-skirmish.ogg', author: 'MintoDog', license: 'CC0', bpm: 130 },
    { id: 'hard-boss-battle', bossId: 'hydra', title: 'Перегрузка', subtitle: 'Жёсткий синтвейв · 200 BPM', file: 'audio/boss-hard-boss-battle.ogg', author: 'MintoDog', license: 'CC0', bpm: 200 },
    { id: 'pixel-damnation', bossId: 'sentinel', title: 'Пиксельная погибель', subtitle: 'Быстрый агрессивный металл', file: 'audio/boss-pixel-damnation.ogg', author: 'YannZ', license: 'CC BY 4.0', bpm: 133 },
    { id: 'space-battle', bossId: 'sovereign', title: 'Космический бой', subtitle: 'Синтезаторная босс-тема · 175 BPM', file: 'audio/boss-space-battle.ogg', author: 'MintoDog', license: 'CC0', bpm: 175 }
  ];

  // Pikabu-сборка хостится архивом на GamePush: все десять треков лежат в
  // audio/ рядом с игрой и подключаются только с этого же адреса.
  // Внешних аудиозеркал и ссылок на сторонние ресурсы здесь нет.

  var TIER_RADIUS = [13, 22, 34];  // маленький, средний, большой (умножается на U)
  var TIER_SCORE = [10, 25, 50];
  var TIER_STYLE = [
    { body: '#463758', rim: 'rgba(255, 196, 107, 0.95)', halo: 'rgba(255, 170, 80, 0.13)', spark: '#ffd27a' },
    { body: '#473356', rim: 'rgba(255, 138, 92, 0.95)', halo: 'rgba(255, 120, 80, 0.14)', spark: '#ff9a66' },
    { body: '#452e4d', rim: 'rgba(255, 95, 143, 0.95)', halo: 'rgba(255, 80, 140, 0.14)', spark: '#ff7aa8' }
  ];

  // Кривая сложности волн. Раньше частота спавна, скорость и доля крупных метеоров
  // упирались в потолок уже к 70–120 с, поэтому «Разведчик» мог дожить до 20-х волн.
  // Теперь после первого сектора давление продолжает расти: интервал спавна снижается
  // до 0.15 с, скорость не ограничивается, а доля крупных/средних метеоров растёт
  // до 36% / 54%. Это делает более поздние волны заметно опаснее и мотивирует
  // пересаживаться на новые корабли.
  var WAVE_DIFFICULTY = {
    spawnBase: 0.95,            // интервал спавна на старте, с
    spawnSlopeEarly: 0.0095,    // снижение интервала в первые 75 с
    spawnSlopeLate: 0.0009,     // дальнейшее снижение после первого сектора
    spawnLateStart: 75,         // с — начало второго участка кривой
    spawnMin: 0.15,             // минимальный интервал спавна, с
    speedSlope: 0.0045,         // прирост множителя скорости метеоров за секунду
    largeBase: 0.05,            // доля крупных метеоров после 12 с
    largeRampStart: 12,
    largeRamp: 0.0045,
    largeMax: 0.36,
    mediumBase: 0.2,
    mediumRamp: 0.004,
    mediumMax: 0.54,
    driftBase: 0.02,            // базовый горизонтальный дрейф (доля ширины экрана)
    driftRamp: 0.0004,
    driftCapTime: 250           // после 250 с дрейф не растёт
  };

  // Кристаллы для щита. С каждым новым кругом боссов шанс выпадения кристалла
  // уменьшается: factor = 1 / (1 + cyclePenalty × cycle). Формула всегда остаётся
  // положительной, поэтому кристаллы не исчезают полностью даже на очень поздних кругах.
  var CRYSTAL_SCALING = {
    cyclePenalty: 0.4
  };

  // Снимок кривой сложности для момента t (сек игрового времени). Используется и
  // спавном метеоров, и отладкой/тестами, чтобы параметры нельзя было развести.
  function difficultyProfile(t) {
    t = Math.max(0, Number(t) || 0);
    var interval = WAVE_DIFFICULTY.spawnBase -
      Math.min(t, WAVE_DIFFICULTY.spawnLateStart) * WAVE_DIFFICULTY.spawnSlopeEarly -
      Math.max(0, t - WAVE_DIFFICULTY.spawnLateStart) * WAVE_DIFFICULTY.spawnSlopeLate;
    var largeChance = t < WAVE_DIFFICULTY.largeRampStart
      ? 0
      : Math.min(
          WAVE_DIFFICULTY.largeMax,
          WAVE_DIFFICULTY.largeBase + (t - WAVE_DIFFICULTY.largeRampStart) * WAVE_DIFFICULTY.largeRamp
        );
    var mediumChance = Math.min(
      WAVE_DIFFICULTY.mediumMax,
      WAVE_DIFFICULTY.mediumBase + t * WAVE_DIFFICULTY.mediumRamp
    );
    return {
      time: t,
      spawnInterval: Math.max(WAVE_DIFFICULTY.spawnMin, interval),
      speedFactor: 1 + t * WAVE_DIFFICULTY.speedSlope,
      largeChance: largeChance,
      mediumChance: mediumChance,
      driftRatio: WAVE_DIFFICULTY.driftBase +
        Math.min(t, WAVE_DIFFICULTY.driftCapTime) * WAVE_DIFFICULTY.driftRamp,
      maxAsteroids: CFG.maxAsteroids
    };
  }

  // Текущий круг боссов: 0 — первая пятёрка, 1 — вторая и т. д.
  function currentBossCycle() {
    return Math.floor((game.bossesDefeated || 0) / BOSSES.length);
  }

  function crystalDropFactor(cycle) {
    cycle = Math.max(0, Math.floor(Number(cycle) || 0));
    // 1 / (1 + 0.4 × cycle): cycle 0 → 1, cycle 1 → 0.714, cycle 2 → 0.556…
    // Нижняя граница нужна только для защиты от машинного нуля на абсурдных циклах.
    return Math.max(1e-9, 1 / (1 + CRYSTAL_SCALING.cyclePenalty * cycle));
  }

  function crystalDropProfile(cycle) {
    cycle = Math.max(0, Math.floor(Number(cycle) || 0));
    var factor = crystalDropFactor(cycle);
    return {
      cycle: cycle,
      factor: factor,
      normalChance: CFG.crystalChance * factor,
      shieldChance: CFG.shieldCrystalChance * factor
    };
  }

  // Временные бонусы: name — имя для тоста/флоатера, short — подпись в HUD,
  // color/glow — цвета капсулы и чипа, duration — длительность в секундах.
  var POWERUPS = {
    triple: { name: 'ТРОЙНОЙ ВЫСТРЕЛ', short: 'ТРОЙНОЙ', color: '#ffd166', glow: 'rgba(255, 209, 102, 0.55)', duration: 8 },
    beam: { name: 'ПЛАЗМЕННЫЙ ЛУЧ', short: 'ЛУЧ', color: '#ff7ad9', glow: 'rgba(255, 122, 217, 0.55)', duration: 5 },
    score: { name: '×2 ОЧКИ', short: '×2 ОЧКИ', color: '#b6ff7a', glow: 'rgba(182, 255, 122, 0.5)', duration: 10 },
    slow: { name: 'ЗАМЕДЛЕНИЕ ВРЕМЕНИ', short: 'ЗАМЕДЛЕНИЕ', color: '#8fd4ff', glow: 'rgba(143, 212, 255, 0.5)', duration: 6 },
    magnet: { name: 'МАГНИТ', short: 'МАГНИТ', color: '#b18cff', glow: 'rgba(177, 140, 255, 0.5)', duration: 8 }
  };
  var POWERUP_ORDER = ['triple', 'beam', 'score', 'slow', 'magnet'];

  // Корабли. unlockSector — индекс сектора (с нуля), при достижении которого корабль
  // открывается (0 — доступен сразу; сектор 1 открывается после 1-го босса и т.д.).
  // Особенности: moveSpeed — множитель скорости манёвра, fireRate — множитель интервала
  // автоогня, shieldCost — кристаллов на щит, drone — дрон-охотник (droneCount — сколько
  // дронов, droneDamage — урон их выстрелов), autoShield — период автощита в секундах,
  // scoreMult — множитель очков, buffMult — множитель длительности бонусов.
  // shot — своё орудие: style (модель снаряда), count — выстрелов за залп,
  // tripleCount — выстрелов под бонусом «ТРОЙНОЙ», damage, speed, размеры, цвета.
  var SHIPS = [
    {
      id: 'scout', name: 'Разведчик', perk: 'Манёвренность +15%', unlockSector: 0,
      moveSpeed: 1.15, fireRate: 1, shieldCost: 3, drone: false, scoreMult: 1, buffMult: 1,
      shot: {
        style: 'plasma', count: 1, tripleCount: 3, damage: 1, speed: 1.0,
        len: 30, width: 3.0, core: 2.4, radius: 4.0,
        rgb: '120, 245, 255', hot: '235, 255, 255', spark: '#aef9ff'
      },
      colors: {
        top: '#f2feff', mid: '#8ff1ff', low: '#3f8dff', deep: '#2b3bd2',
        stroke: 'rgba(220, 250, 255, 0.92)', cockpit: 'rgba(8, 18, 56, 0.9)',
        glass: 'rgba(170, 250, 255, 0.85)', glow: 'rgba(90, 225, 255, 0.85)',
        accent: '#ff8ec4', flame: ['rgba(255,255,255,0.95)', 'rgba(120,240,255,0.8)', 'rgba(90,80,255,0)']
      }
    },
    {
      id: 'striker', name: 'Штурмовик', perk: 'Скорострельность +25%', unlockSector: 1,
      moveSpeed: 1, fireRate: 0.8, shieldCost: 3, drone: false, scoreMult: 1, buffMult: 1,
      shot: {
        style: 'flame', count: 1, tripleCount: 3, damage: 1, speed: 1.06,
        len: 34, width: 3.9, core: 2.9, radius: 4.4,
        rgb: '255, 170, 80', hot: '255, 244, 205', spark: '#ffd27a'
      },
      colors: {
        top: '#fff3d6', mid: '#ffc24d', low: '#ff7a3d', deep: '#a8231f',
        stroke: 'rgba(255, 224, 180, 0.92)', cockpit: 'rgba(58, 12, 8, 0.9)',
        glass: 'rgba(255, 240, 190, 0.85)', glow: 'rgba(255, 150, 60, 0.85)',
        accent: '#ffe08a', flame: ['rgba(255,255,255,0.95)', 'rgba(255,200,90,0.8)', 'rgba(255,80,40,0)']
      }
    },
    {
      id: 'warden', name: 'Страж',
      perk: 'Автощит каждые 25 с · тяжёлый выстрел ×1.6 · щит за 2 кристалла',
      unlockSector: 2,
      moveSpeed: 1, fireRate: 1, shieldCost: 2, autoShield: 25, drone: false, scoreMult: 1, buffMult: 1,
      shot: {
        style: 'orb', count: 1, tripleCount: 3, damage: 1.6, speed: 0.9,
        len: 22, width: 5.0, core: 4.6, radius: 6.0,
        rgb: '110, 250, 215', hot: '235, 255, 250', spark: '#9dffdf'
      },
      colors: {
        top: '#eafff9', mid: '#6ff3cf', low: '#22b89a', deep: '#0b5670',
        stroke: 'rgba(200, 255, 240, 0.92)', cockpit: 'rgba(4, 34, 32, 0.9)',
        glass: 'rgba(180, 255, 235, 0.85)', glow: 'rgba(80, 240, 200, 0.85)',
        accent: '#a8ffea', flame: ['rgba(255,255,255,0.95)', 'rgba(120,255,220,0.8)', 'rgba(0,120,140,0)']
      }
    },
    {
      id: 'reaper', name: 'Жнец',
      perk: 'Два дрона-охотника: сами стреляют по метеорам (урон ×1.75)',
      unlockSector: 3,
      moveSpeed: 1, fireRate: 1, shieldCost: 3, drone: true, droneCount: 2, droneDamage: 1.75, droneInterval: 0.38,
      scoreMult: 1, buffMult: 1,
      shot: {
        style: 'needle', count: 1, tripleCount: 3, damage: 1, speed: 1.07,
        len: 38, width: 2.6, core: 2.6, radius: 4.2,
        rgb: '200, 150, 255', hot: '250, 235, 255', spark: '#d9b8ff'
      },
      colors: {
        top: '#f6ecff', mid: '#c9a2ff', low: '#8455ff', deep: '#35208a',
        stroke: 'rgba(235, 215, 255, 0.92)', cockpit: 'rgba(20, 8, 48, 0.9)',
        glass: 'rgba(240, 190, 255, 0.85)', glow: 'rgba(160, 110, 255, 0.85)',
        accent: '#ff7ae0', flame: ['rgba(255,255,255,0.95)', 'rgba(210,150,255,0.8)', 'rgba(90,40,220,0)']
      }
    },
    {
      id: 'omega', name: 'Омега',
      perk: '×2 очки · бонусы +50% · 3 выстрела (с бонусом — 6)',
      unlockSector: 4,
      moveSpeed: 1, fireRate: 1, shieldCost: 3, drone: false, scoreMult: 2, buffMult: 1.5,
      shot: {
        style: 'trident', count: 3, tripleCount: 6, damage: 0.9, speed: 1.0,
        len: 32, width: 3.4, core: 3.0, radius: 4.8,
        rgb: '255, 205, 100', hot: '255, 250, 220', spark: '#ffe08a'
      },
      colors: {
        top: '#fffbe8', mid: '#ffe07a', low: '#ff9d2e', deep: '#b3144f',
        stroke: 'rgba(255, 240, 180, 0.95)', cockpit: 'rgba(50, 8, 20, 0.9)',
        glass: 'rgba(255, 245, 200, 0.9)', glow: 'rgba(255, 200, 90, 0.9)',
        accent: '#ff6fb5', flame: ['rgba(255,255,255,0.95)', 'rgba(255,220,120,0.85)', 'rgba(255,80,60,0)']
      }
    },
    {
      // Финальный корабль: сочетает возможности предыдущих.
      // Ребаланс: урон основного орудия и дрона 0.7; один дрон стреляет раз в 7 с; автощит 40 с.
      id: 'singularity', name: 'Сингулярность',
      perk: 'Универсал: манёвр +5%, огонь +10%, автощит раз в 50 с, дрон раз в 9 с, 3/6 выстрелов ×0.55 урона, ×2 очки',
      unlockSector: 5,
      moveSpeed: 1.05, fireRate: 0.9, shieldCost: 3, autoShield: 50,
      drone: true, droneCount: 1, droneDamage: 0.5, droneInterval: 9,
      scoreMult: 2, buffMult: 1.35,
      shot: {
        style: 'nova', count: 3, tripleCount: 6, damage: 0.55, speed: 1.02,
        len: 36, width: 4.0, core: 3.4, radius: 5.2,
        rgb: '255, 225, 170', hot: '255, 255, 255', spark: '#ffe3a8'
      },
      colors: {
        top: '#fffdf6', mid: '#d8c7ff', low: '#7df3ff', deep: '#3a1d8a',
        stroke: 'rgba(245, 240, 255, 0.95)', cockpit: 'rgba(18, 10, 48, 0.92)',
        glass: 'rgba(255, 245, 220, 0.9)', glow: 'rgba(190, 160, 255, 0.9)',
        accent: '#ffd166', flame: ['rgba(255,255,255,0.95)', 'rgba(180,220,255,0.8)', 'rgba(255,120,220,0)']
      }
    }
  ];

  /* ======================================================================
   * ЛАБОРАТОРИЯ УДЕРЖАНИЯ.
   * Отдельный экспериментальный слой: выбор модулей после босса, аномалия
   * каждого сектора и нематериальные цели пилота. Базовые корабли здесь
   * ослаблены относительно v7, а модули возвращают и меняют их силу.
   * ==================================================================== */
  var LAB_RELICS = [
    {
      id: 'rapid', max: 3, glyph: 'ϟ', color: '#7df3ff',
      title: { ru: 'Разгон орудия', en: 'Gun Overdrive' },
      desc: { ru: 'Темп стрельбы +12% за уровень.', en: 'Fire rate +12% per level.' }
    },
    {
      id: 'damage', max: 3, glyph: '✦', color: '#ffb86b',
      title: { ru: 'Тяжёлый калибр', en: 'Heavy Caliber' },
      desc: { ru: 'Урон основного орудия +30% за уровень.', en: 'Main weapon damage +30% per level.' }
    },
    {
      id: 'prism', max: 2, glyph: '⋔', color: '#d7a6ff',
      title: { ru: 'Призматический залп', en: 'Prism Volley' },
      desc: { ru: 'Каждый залп выпускает на один снаряд больше.', en: 'Each salvo fires one extra projectile.' }
    },
    {
      id: 'economy', max: 2, glyph: '◈', color: '#8fffe3',
      title: { ru: 'Экономный контур', en: 'Frugal Circuit' },
      desc: { ru: 'Ручной щит стоит на 1 кристалл меньше (минимум 1).', en: 'Manual shield costs 1 crystal less (minimum 1).' }
    },
    {
      id: 'resonance', max: 3, glyph: '∞', color: '#ffd166',
      title: { ru: 'Резонанс серии', en: 'Combo Resonance' },
      desc: { ru: 'Окно серии +0.5 с за уровень.', en: 'Combo window +0.5 s per level.' }
    },
    {
      id: 'phase', max: 2, glyph: '◌', color: '#82e6ff',
      title: { ru: 'Фазовый контур', en: 'Phase Circuit' },
      desc: { ru: 'После ручного щита неуязвимость +0.6 с за уровень.', en: 'Manual shield grants +0.6 s invulnerability per level.' }
    },
    {
      id: 'harvest', max: 2, glyph: '❖', color: '#69f0ff',
      title: { ru: 'Гравитационный захват', en: 'Gravity Harvest' },
      desc: { ru: 'Шанс выпадения кристаллов +40% за уровень.', en: 'Crystal drop chance +40% per level.' }
    },
    {
      id: 'buffer', max: 2, glyph: '◷', color: '#ff8ed1',
      title: { ru: 'Стазис-контур', en: 'Stasis Circuit' },
      desc: { ru: 'Временные бонусы длятся +30% за уровень.', en: 'Power-up duration +30% per level.' }
    },
    {
      id: 'salvage', max: 3, glyph: '✹', color: '#ff9f6e',
      title: { ru: 'Плазменный след', en: 'Plasma Wake' },
      desc: { ru: 'Очки за врагов, уничтоженных щитом, +100% за уровень.', en: 'Score from shield kills +100% per level.' }
    },
    {
      id: 'escort', max: 2, glyph: '◎', color: '#b496ff',
      title: { ru: 'Верный эскорт', en: 'Loyal Escort' },
      desc: { ru: 'К кораблю добавляется один вспомогательный дрон за уровень.', en: 'Adds one auxiliary hunter drone per level.' }
    }
  ];

  // Правило сектора всегда состоит из ограничения и компенсации очками или
  // ресурсами. Это не просто рост HP: меняется рисунок угрозы и решения игрока.
  var LAB_ANOMALIES = [
    {
      id: 'ion', glyph: '≋', color: '#7df3ff',
      title: { ru: 'Ионный шторм', en: 'Ion Storm' },
      text: { ru: 'Скорость угроз +20% · очки ×1.2', en: 'Hazard speed +20% · score ×1.2' },
      mods: { hostileSpeed: 1.20, score: 1.20 }
    },
    {
      id: 'drought', glyph: '◇', color: '#ffb86b',
      title: { ru: 'Энергетическая засуха', en: 'Energy Drought' },
      text: { ru: 'Кристаллы реже на 40% · очки ×1.35', en: 'Crystal drops −40% · score ×1.35' },
      mods: { crystals: 0.60, score: 1.35 }
    },
    {
      id: 'swarm', glyph: '⁙', color: '#ff7aa8',
      title: { ru: 'Метеорный рой', en: 'Meteor Swarm' },
      text: { ru: 'Плотность метеоров +22% · очки ×1.18', en: 'Meteor density +22% · score ×1.18' },
      mods: { spawn: 0.78, score: 1.18 }
    },
    {
      id: 'bounty', glyph: '❖', color: '#80ffe0',
      title: { ru: 'Кристальный дождь', en: 'Crystal Rain' },
      text: { ru: 'Кристаллов +80% · скорость угроз +12% · очки ×1.1', en: 'Crystals +80% · hazard speed +12% · score ×1.1' },
      mods: { crystals: 1.80, hostileSpeed: 1.12, score: 1.10 }
    },
    {
      id: 'fragile', glyph: '◈', color: '#a2b7ff',
      title: { ru: 'Хрупкий щит', en: 'Fragile Shield' },
      text: { ru: 'Щит стоит на 1 кристалл дороже · очки ×1.4', en: 'Shield costs 1 extra crystal · score ×1.4' },
      mods: { shieldExtra: 1, score: 1.40 }
    },
    {
      id: 'turbulence', glyph: '≈', color: '#c69bff',
      title: { ru: 'Турбулентность', en: 'Turbulence' },
      text: { ru: 'Боковой дрейф метеоров ×2.4 · очки ×1.25', en: 'Meteor sideways drift ×2.4 · score ×1.25' },
      mods: { drift: 2.40, score: 1.25 }
    },
    {
      id: 'overheat', glyph: '♨', color: '#ff9f6e',
      title: { ru: 'Перегрев орудия', en: 'Weapon Overheat' },
      text: { ru: 'Темп огня игрока −15% · кристаллов +20% · очки ×1.35', en: 'Player fire rate −15% · crystals +20% · score ×1.35' },
      mods: { playerFire: 1.15, crystals: 1.20, score: 1.35 }
    },
    {
      id: 'supernova', glyph: '✹', color: '#ff6f91',
      title: { ru: 'Сверхновая', en: 'Supernova' },
      text: { ru: 'Скорость угроз +25% · очки ×1.5', en: 'Hazard speed +25% · score ×1.5' },
      mods: { hostileSpeed: 1.25, score: 1.50 }
    }
  ];

  /* НОВЫЙ ПУЛ: только корабельные улучшения. Десять прежних общих модулей
   * больше не выдаются. Названия и эффекты ниже — именно арсенал выбранного
   * корабля; после босса случайные три карточки берутся только из его пула. */
  var LAB_SHIP_UPGRADES = [
    // ---------- РАЗВЕДЧИК: скорость, уклонение, точный выстрел ----------
    { id: 'sc_dash', ship: 'scout', max: 2, glyph: '»', color: '#7df3ff', title: { ru: 'Фазовый рывок', en: 'Phase Dash' }, desc: { ru: 'Активный рывок по движению (Shift / кнопка), 0.26 с неуязвимости. II: взрыв в точке старта.', en: 'Active dash along movement (Shift / button), 0.26 s invulnerability. II: blast at launch point.' } },
    { id: 'sc_mirage', ship: 'scout', max: 2, glyph: '◌', color: '#b49bff', title: { ru: 'Мираж', en: 'Mirage' }, desc: { ru: 'После рывка или щита остаётся голограмма-ловушка; через 0.8 с взрывается. II: сильнее и сносит снаряды.', en: 'A decoy stays after dash or shield and explodes after 0.8 s. II: stronger and clears shots.' } },
    { id: 'sc_strafe', ship: 'scout', max: 2, glyph: '⇥', color: '#7dffb2', title: { ru: 'Стрейф-залп', en: 'Strafing Volley' }, desc: { ru: 'При движении боком крылья стреляют наискось с уроном 60% за уровень.', en: 'While moving sideways, wing guns fire diagonally for 60% damage per level.' } },
    { id: 'sc_trail', ship: 'scout', max: 2, glyph: '∿', color: '#ff9f6e', title: { ru: 'Плазменный след', en: 'Plasma Wake' }, desc: { ru: 'За движущимся кораблём остаётся плазменный след, сжигающий метеоры.', en: 'A plasma wake behind the moving ship burns meteors.' } },
    { id: 'sc_mark', ship: 'scout', max: 2, glyph: '◎', color: '#ffd166', title: { ru: 'Метка снайпера', en: 'Sniper Mark' }, desc: { ru: 'Раз в 5 с отмечает крупнейшую цель: урон по ней ×1.3 / ×1.55.', en: 'Every 5 s marks the largest target: damage against it ×1.3 / ×1.55.' } },
    { id: 'sc_twin', ship: 'scout', max: 2, glyph: '⋔', color: '#8fd4ff', title: { ru: 'Парные орудия', en: 'Twin Guns' }, desc: { ru: 'Добавляет один боковой луч в каждом залпе за уровень.', en: 'Adds one extra side projectile per salvo per level.' } },
    // ---------- ШТУРМОВИК: темп, нагрев, очередь ----------
    { id: 'st_heat', ship: 'striker', max: 2, glyph: '♨', color: '#ff9f6e', title: { ru: 'Раскалённый ствол', en: 'Heated Barrel' }, desc: { ru: 'Попадания поджигают цель: она горит и получает урон со временем.', en: 'Hits ignite the target: it burns and takes damage over time.' } },
    { id: 'st_pierce', ship: 'striker', max: 2, glyph: '➶', color: '#ffe08a', title: { ru: 'Бронебойная очередь', en: 'Armor-Piercing Burst' }, desc: { ru: 'Каждый 4-й / 3-й залп пробивает 1 / 2 цели, теряя часть урона.', en: 'Every 4th / 3rd salvo pierces 1 / 2 targets with reduced damage.' } },
    { id: 'st_double', ship: 'striker', max: 2, glyph: 'Ⅱ', color: '#ffc46b', title: { ru: 'Двойная лента', en: 'Twin Belt' }, desc: { ru: 'Каждый второй залп стреляет двойной очередью.', en: 'Every second salvo fires a double burst.' } },
    { id: 'st_arc', ship: 'striker', max: 2, glyph: '✹', color: '#ff6f91', title: { ru: 'Огненная дуга', en: 'Flame Arc' }, desc: { ru: 'Трассеры поджигают область вокруг цели, задевая соседние метеоры.', en: 'Tracers ignite a small area around the target, splashing nearby meteors.' } },
    { id: 'st_vent', ship: 'striker', max: 2, glyph: '⟫', color: '#7df3ff', title: { ru: 'Форсаж после щита', en: 'Post-Shield Overdrive' }, desc: { ru: 'Ручной щит включает шквальный огонь на 1.8 / 2.6 с.', en: 'Manual shield starts rapid overdrive for 1.8 / 2.6 s.' } },
    { id: 'st_heavy', ship: 'striker', max: 2, glyph: '✦', color: '#ffb86b', title: { ru: 'Крупный калибр', en: 'Heavy Caliber' }, desc: { ru: 'Снаряды крупнее и сильнее на 25% за уровень, но летят на 8% медленнее.', en: 'Projectiles are 25% stronger per level, larger and 8% slower.' } },
    // ---------- СТРАЖ: эволюция щитов и тяжёлого орудия ----------
    { id: 'wa_pulse', ship: 'warden', max: 2, glyph: '◎', color: '#8fffe3', title: { ru: 'Ответный импульс', en: 'Retaliation Pulse' }, desc: { ru: 'Автощит при срабатывании наносит урон врагам и боссу вокруг.', en: 'When auto-shield blocks a hit, it damages nearby enemies and the boss.' } },
    { id: 'wa_reso', ship: 'warden', max: 2, glyph: '↻', color: '#7df3ff', title: { ru: 'Резонанс контуров', en: 'Circuit Resonance' }, desc: { ru: 'Ручной щит ускоряет перезарядку автощита на 4 / 6 с.', en: 'Manual shield advances auto-shield cooldown by 4 / 6 s.' } },
    { id: 'wa_shatter', ship: 'warden', max: 2, glyph: '➤', color: '#ffd166', title: { ru: 'Дробящий снаряд', en: 'Shattering Slug' }, desc: { ru: 'Тяжёлый снаряд пробивает 1 / 2 дополнительных врага, теряя 20% урона.', en: 'Heavy slug pierces 1 / 2 additional enemies, losing 20% damage each.' } },
    { id: 'wa_retaliate', ship: 'warden', max: 2, glyph: 'ϟ', color: '#ffb86b', title: { ru: 'Залп возмездия', en: 'Retaliation Salvo' }, desc: { ru: 'После автощита 2 / 3 с тяжёлый снаряд расщепляется на 3 / 5 лучей.', en: 'After auto-shield, for 2 / 3 s the heavy slug splits into 3 / 5 shots.' } },
    { id: 'wa_echo', ship: 'warden', max: 2, glyph: '◉', color: '#9fffe8', title: { ru: 'Эхо щитовой волны', en: 'Shockwave Echo' }, desc: { ru: 'После взрывной волны ручного щита через 0.55 с расходится второе кольцо: сносит новые снаряды и бьёт по области. II: больше и сильнее.', en: 'After the manual shield blast, a second ring expands 0.55 s later, clearing new shots and damaging the area. II: larger and stronger.' } },
    { id: 'wa_core', ship: 'warden', max: 2, glyph: '⊕', color: '#ffcf87', title: { ru: 'Утяжелённый корпус', en: 'Heavy Core' }, desc: { ru: 'Тяжёлый снаряд: +20% урона и +18% радиуса за уровень.', en: 'Heavy slug: +20% damage and +18% radius per level.' } },
    // ---------- ЖНЕЦ: рой, маркировка, служебные дроны ----------
    { id: 're_extra', ship: 'reaper', max: 2, glyph: '◎', color: '#b496ff', title: { ru: 'Ещё один охотник', en: 'Another Hunter' }, desc: { ru: 'К двум родным дронам добавляется ещё один за уровень (3, затем 4).', en: 'Adds one more drone to the two native ones per level (3, then 4).' } },
    { id: 're_squad', ship: 'reaper', max: 2, glyph: '≋', color: '#ff8ed1', title: { ru: 'Боевое звено', en: 'Squadron' }, desc: { ru: 'Все дроны периодически бьют по одной цели тяжёлым залпом; II: чаще и сильнее.', en: 'All drones periodically fire a heavy volley at one target; II: faster and stronger.' } },
    { id: 're_mark', ship: 'reaper', max: 2, glyph: '◈', color: '#ffd166', title: { ru: 'Дрон-маркер', en: 'Drone Marker' }, desc: { ru: 'Дроны метят цель: весь урон по ней +20% / +35% на 3 с.', en: 'Drones mark a target: all damage to it +20% / +35% for 3 s.' } },
    { id: 're_collect', ship: 'reaper', max: 2, glyph: '❖', color: '#7df3ff', title: { ru: 'Дроны-сборщики', en: 'Collector Drones' }, desc: { ru: 'Дроны притягивают кристаллы и капсулы; II: сильнее и на большем радиусе.', en: 'Drones pull crystals and capsules; II: stronger and with a larger radius.' } },
    { id: 're_shrapnel', ship: 'reaper', max: 2, glyph: '✸', color: '#ff9f6e', title: { ru: 'Осколочные дроны', en: 'Shrapnel Drones' }, desc: { ru: 'Метеор, добитый дроном, взрывается и задевает соседей.', en: 'A meteor finished by a drone explodes and damages its neighbours.' } },
    { id: 're_surge', ship: 'reaper', max: 2, glyph: '⟫', color: '#d7a6ff', title: { ru: 'Разгон роя', en: 'Swarm Surge' }, desc: { ru: 'Дроны стреляют чаще на 25% за уровень, затем им нужна короткая перезарядка.', en: 'Drones fire 25% faster per level, then need a short recharge.' } },
    // ---------- ОМЕГА: бонусы, казино, множители ----------
    { id: 'om_clone', ship: 'omega', max: 2, glyph: '⧉', color: '#ffd166', title: { ru: 'Дупликатор капсул', en: 'Capsule Duplicator' }, desc: { ru: 'Каждая 3-я / 2-я капсула даёт второй случайный бонус на 60% / 75% времени.', en: 'Every 3rd / 2nd capsule grants a second random buff at 60% / 75% duration.' } },
    { id: 'om_cascade', ship: 'omega', max: 2, glyph: '∞', color: '#ff8ed1', title: { ru: 'Каскад', en: 'Cascade' }, desc: { ru: 'Убийства под бонусом продлевают его; предел — двойная длительность.', en: 'Kills during a buff extend it up to twice its original duration.' } },
    { id: 'om_jackpot', ship: 'omega', max: 2, glyph: '★', color: '#ffe08a', title: { ru: 'Джекпот', en: 'Jackpot' }, desc: { ru: 'Под активным бонусом каждые 12 / 8 убийств появляется золотой метеор с наградой.', en: 'During a buff every 12 / 8 kills spawns a golden meteor with a reward.' } },
    { id: 'om_grandprix', ship: 'omega', max: 2, glyph: '✺', color: '#ffb86b', title: { ru: 'Гран-при', en: 'Grand Prix' }, desc: { ru: 'Окончание бонуса выпускает импульс, сносящий метеоры и часть снарядов.', en: 'When a buff expires it releases a pulse that clears meteors and nearby shots.' } },
    { id: 'om_echo', ship: 'omega', max: 2, glyph: '≋', color: '#b49bff', title: { ru: 'Плазменное эхо', en: 'Plasma Echo' }, desc: { ru: 'Каждый третий залп через 0.38 с повторяется ослабленной копией.', en: 'Every third salvo echoes again after 0.38 s at reduced damage.' } },
    { id: 'om_wide', ship: 'omega', max: 2, glyph: '⋔', color: '#8fd4ff', title: { ru: 'Расширенный тризубец', en: 'Wide Trident' }, desc: { ru: 'Добавляет ещё один луч к тройному залпу за уровень.', en: 'Adds one more shot to the trident salvo per level.' } },
    // ---------- СИНГУЛЯРНОСТЬ: специализация гибрида ----------
    { id: 'si_drone', ship: 'singularity', max: 2, glyph: '◎', color: '#b496ff', title: { ru: 'Второй дрон', en: 'Second Drone' }, desc: { ru: 'К уже имеющемуся дрону добавляется ещё один за уровень.', en: 'Adds one more drone to the existing one per level.' } },
    { id: 'si_horizon', ship: 'singularity', max: 2, glyph: '◉', color: '#c69bff', title: { ru: 'Горизонт событий', en: 'Event Horizon' }, desc: { ru: 'Ручной щит при готовом автощите создаёт чёрную дыру: стягивает врагов и взрывается.', en: 'Manual shield with ready auto-shield creates a black hole that pulls enemies then explodes.' } },
    { id: 'si_crystal', ship: 'singularity', max: 2, glyph: '❖', color: '#7df3ff', title: { ru: 'Кристальный резонатор', en: 'Crystal Resonator' }, desc: { ru: 'Каждый собранный кристалл ускоряет перезарядку автощита на 1.5 / 2.5 с.', en: 'Each collected crystal advances auto-shield cooldown by 1.5 / 2.5 s.' } },
    { id: 'si_sync', ship: 'singularity', max: 2, glyph: '⌁', color: '#ff7ad9', title: { ru: 'Синхронный выстрел', en: 'Synchronized Shot' }, desc: { ru: 'Каждый 9-й / 6-й залп даёт дрону выстрелить пробивающим тяжёлым лучом.', en: 'Every 9th / 6th salvo makes the drone fire a piercing heavy beam.' } },
    { id: 'si_polarity', ship: 'singularity', max: 2, glyph: '☯', color: '#ffd166', title: { ru: 'Двойная полярность', en: 'Dual Polarity' }, desc: { ru: 'Чередует тяжёлый медленный и слабый скорострельный режимы. II: щит переключает вручную.', en: 'Alternates heavy slow and light rapid modes. II: shield toggles manually.' } },
    { id: 'si_core', ship: 'singularity', max: 2, glyph: '✦', color: '#ffcf87', title: { ru: 'Усиление ядра', en: 'Core Overclock' }, desc: { ru: 'Прямое усиление: урон +20% и темп огня +6% за уровень.', en: 'Direct upgrade: +20% damage and +6% fire rate per level.' } }
  ];
  LAB_RELICS = LAB_SHIP_UPGRADES;

  var LAB_HAZARDS = [
    { id: 'storm', glyph: '☄', color: '#7df3ff', title: { ru: 'Метеорный шторм', en: 'Meteor Storm' }, text: { ru: 'Классический плотный поток метеоров', en: 'Classic dense meteor stream' } },
    { id: 'fighters', glyph: '➤', color: '#ff7a90', title: { ru: 'Эскадрилья рейдеров', en: 'Raider Squadron' }, text: { ru: 'Малые корабли маневрируют и стреляют в ответ', en: 'Small ships manoeuvre and shoot back' } },
    { id: 'debris', glyph: '▣', color: '#ffc46b', title: { ru: 'Обломки станции', en: 'Station Debris' }, text: { ru: 'Медленные бронированные куски корпуса и панели', en: 'Slow armoured hull sections and panels' } },
    { id: 'ice', glyph: '❄', color: '#8fd4ff', title: { ru: 'Ледяные осколки', en: 'Ice Shards' }, text: { ru: 'Осколки кометы летят и дрейфуют как метеоры', en: 'Comet shards drift and fall like meteors' } },
    { id: 'comets', glyph: '☄', color: '#ffb86b', title: { ru: 'Быстрые кометы', en: 'Fast Comets' }, text: { ru: 'Прямые стремительные трассы с огненным хвостом', en: 'Straight high-speed runs with a blazing tail' } }
  ];
  LAB_RELICS = LAB_RELICS.map(function (r) { return r; });

  var LAB_DAILY_POOL = [
    { id: 'kills', key: 'kills', target: 130, tier: { ru: 'Разминка', en: 'Warm-up' }, title: { ru: 'Разбить 130 метеоров', en: 'Destroy 130 meteors' } },
    { id: 'crystals', key: 'crystals', target: 28, tier: { ru: 'Разминка', en: 'Warm-up' }, title: { ru: 'Собрать 28 кристаллов', en: 'Collect 28 crystals' } },
    { id: 'shields', key: 'shields', target: 8, tier: { ru: 'Разминка', en: 'Warm-up' }, title: { ru: 'Активировать щит 8 раз', en: 'Activate the shield 8 times' } },
    { id: 'combo', key: 'combo4', target: 1, tier: { ru: 'Манёвр', en: 'Maneuver' }, title: { ru: 'Собрать серию ×4', en: 'Reach a ×4 combo' } },
    { id: 'wave', key: 'waveBest', target: 12, tier: { ru: 'Манёвр', en: 'Maneuver' }, title: { ru: 'Дожить до 12-й волны', en: 'Reach wave 12' } }
  ];
  var LAB_DAILY_BOSS = { id: 'boss', key: 'bosses', target: 1, tier: { ru: 'Подвиг', en: 'Feat' }, title: { ru: 'Победить босса', en: 'Defeat a boss' } };
  var LAB_MASTERY_STEPS = [1, 3, 5];
  var LAB_STORE_KEY = 'meteor-storm.retention-lab.v1';

  var UNLOCKED_KEY = 'meteor-storm.ships.v2';
  var SELECTED_SHIP_KEY = 'meteor-storm.ship.selected.v2';

  // Пять боссов: по одному перед переходом в новый сектор. У каждого своя
  // моделька (drawBoss) и свой набор атак (updateBossAttack).
  var BOSSES = [
    { id: 'golem', name: 'ГЛЫБА', hp: 60, radius: 80, sway: 0.26, swaySpeed: 0.9, accent: '#ffb066', accent2: '#ff5a3c', rgb: '255, 176, 102', hot: '255, 241, 214' },
    { id: 'eye', name: 'ОКО БЕЗДНЫ', hp: 80, radius: 82, sway: 0.30, swaySpeed: 1.05, accent: '#c68cff', accent2: '#7df3ff', rgb: '198, 140, 255', hot: '244, 236, 255' },
    { id: 'hydra', name: 'ГИДРА', hp: 130, radius: 86, sway: 0.28, swaySpeed: 1.15, accent: '#6ff3a8', accent2: '#d8ff7a', rgb: '125, 255, 176', hot: '241, 255, 232' },
    { id: 'sentinel', name: 'КРЕСТОНОСЕЦ', hp: 150, radius: 90, sway: 0.22, swaySpeed: 0.85, accent: '#ffd166', accent2: '#b18cff', rgb: '255, 209, 102', hot: '255, 247, 220' },
    { id: 'sovereign', name: 'ВЛАДЫКА ТЬМЫ', hp: 170, radius: 96, sway: 0.24, swaySpeed: 0.95, accent: '#ff6fb5', accent2: '#ffd166', rgb: '255, 143, 196', hot: '255, 240, 246' }
  ];

  // Тайминги драматичного выхода босса. Мирный трек начинает гаснуть за 1.6 с
  // до появления босса и продолжает затухать, пока тот выезжает (всего 2.8 с).
  // Когда босс встал в позицию, ровно 3.0 с длится щит-«зарядка» — это и есть
  // три секунды полной тишины. Затем боевая тема резко входит по быстрой
  // ease-out кривой за 0.32 с; щит взрывается волной и начинается бой.
  var BOSS_WARNING_BAR = 1.5;
  var BOSS_ENTER_TIME = 1.2;
  var BOSS_SHIELD_TIME = 3.0;
  var BOSS_INTRO_TIME = BOSS_ENTER_TIME + BOSS_SHIELD_TIME;
  var BOSS_MUSIC_FADE_TIME = 2.8;
  var BOSS_MUSIC_SILENCE_TIME = BOSS_SHIELD_TIME;
  var BOSS_MUSIC_ENTRY_TIME = 0.32;

  // Плавное появление HP-бара за 1.5 с до появления босса. Музыкальный таймлайн
  // живёт отдельно в bossMusicTransition(): он тянется сквозь выезд босса.
  function bossWarningInfo() {
    if (game.boss) return null;
    if (state !== 'playing' && state !== 'paused') return null;
    var boundaryWave = (game.bossesDefeated + 1) * CFG.sectorWaves;
    if (game.wave !== boundaryWave) return null;
    var boundaryTime = boundaryWave * CFG.waveSeconds;
    var start = boundaryTime - BOSS_WARNING_BAR;
    if (game.time < start || game.time >= boundaryTime) return null;
    var elapsed = game.time - start;
    var def = BOSSES[game.bossesDefeated % BOSSES.length] || null;
    var cycle = Math.max(0, Math.floor(game.bossesDefeated / BOSSES.length));
        var hp = def ? Math.max(1, Math.round(def.hp * 1.8 * (1 + 0.60 * cycle))) : 0;
    return {
      phase: 'bar',
      elapsed: elapsed,
      start: start,
      boundaryTime: boundaryTime,
      lead: BOSS_WARNING_BAR,
      barStart: start,
      def: def,
      hp: hp,
      cycle: cycle
    };
  }

  // Музыкальная раскадровка затишья. Она не обрывается на границе волны:
  // fade-out начинается за 1.6 с до босса, идёт всё время его выезда (1.2 с)
  // и заканчивается ровно при появлении щита. Щит длится BOSS_MUSIC_SILENCE_TIME
  // (3.0 с) — в это время звучит абсолютная тишина. После него Music запускает
  // быстрый вход боевой темы. Если босс вызван отладочным forceBoss (intro=0),
  // раскадровка не применяется — тема входит сразу.
  function bossMusicTransition() {
    if (state !== 'playing' && state !== 'paused') return null;
    if (game.boss) {
      if (!(game.boss.intro > 0)) return null;
      var total = game.boss.introTotal || BOSS_INTRO_TIME;
      var elapsed = total - game.boss.intro;
      var enterTime = game.boss.enterTime || BOSS_ENTER_TIME;
      var boundaryTimeBoss = (game.bossesDefeated + 1) * CFG.sectorWaves * CFG.waveSeconds;
      if (elapsed < enterTime) {
        // До босса уже прошло (FADE_TIME - ENTER_TIME) секунд затухания.
        var fadeElapsed = Math.max(0, BOSS_MUSIC_FADE_TIME - enterTime) + elapsed;
        return {
          phase: 'fade-out', elapsed: fadeElapsed, total: BOSS_MUSIC_FADE_TIME,
          progress: clamp(fadeElapsed / BOSS_MUSIC_FADE_TIME, 0, 1), boundaryTime: boundaryTimeBoss
        };
      }
      var silenceTime = game.boss.shieldTime || BOSS_MUSIC_SILENCE_TIME;
      var silenceElapsed = Math.max(0, elapsed - enterTime);
      return {
        phase: 'silence', elapsed: silenceElapsed, total: silenceTime,
        progress: clamp(silenceElapsed / Math.max(0.01, silenceTime), 0, 1), boundaryTime: boundaryTimeBoss
      };
    }
    var boundaryWave = (game.bossesDefeated + 1) * CFG.sectorWaves;
    if (game.wave !== boundaryWave) return null;
    var boundaryTime = boundaryWave * CFG.waveSeconds;
    var start = boundaryTime - (BOSS_MUSIC_FADE_TIME - BOSS_ENTER_TIME);
    if (game.time < start || game.time >= boundaryTime) return null;
    var fadeElapsedBeforeBoss = game.time - start;
    return {
      phase: 'fade-out', elapsed: fadeElapsedBeforeBoss, total: BOSS_MUSIC_FADE_TIME,
      progress: clamp(fadeElapsedBeforeBoss / BOSS_MUSIC_FADE_TIME, 0, 1), boundaryTime: boundaryTime
    };
  }

  // Что показывать в верхнем HUD: либо живого босса, либо его HP-бар,
  // который плавно появляется за 1.5 с до выезда босса.
  function bossBarView() {
    if (game.boss) return { name: game.boss.name, hp: game.boss.hp, maxHp: game.boss.maxHp };
    var warning = bossWarningInfo();
    if (warning && warning.phase === 'bar' && warning.def) {
      return { name: warning.def.name, hp: warning.hp, maxHp: warning.hp };
    }
    return null;
  }

  // Прогресс выезда 0..1: 1 — босс уже на месте (в том числе в фазе щита).
  function bossSlideProgress(b) {
    if (!b || !(b.intro > 0)) return 1;
    var total = b.introTotal || BOSS_INTRO_TIME;
    var enterTime = b.enterTime || BOSS_ENTER_TIME;
    var elapsed = total - b.intro;
    return clamp(elapsed / Math.max(0.05, enterTime), 0, 1);
  }

  // Декоративные объекты на заднем плане. Это только антураж: они не участвуют
  // в коллизиях, не дают очков и не влияют на сложность. weight — относительная
  // частота; broken ship и обломки боссов — «редко», остальные — «очень редко».
  var DECOR_TYPES = [
    { id: 'ship', weight: 24, radius: 25, baseSpeed: 0.105, alphaMin: 0.50, alphaMax: 0.68 },
    { id: 'bossDebris', weight: 22, radius: 28, baseSpeed: 0.094, alphaMin: 0.48, alphaMax: 0.64 },
    { id: 'toilet', weight: 4, radius: 21, baseSpeed: 0.112, alphaMin: 0.50, alphaMax: 0.66 },
    { id: 'pizza', weight: 4, radius: 20, baseSpeed: 0.108, alphaMin: 0.50, alphaMax: 0.66 },
    { id: 'booth', weight: 4, radius: 23, baseSpeed: 0.102, alphaMin: 0.50, alphaMax: 0.66 }
  ];
  var DECOR_MAX = 9;
  var DECOR_SPRITE_SIZE = 192;
  var DECOR_ART_RADIUS = 70;
  // Множитель частоты фонового декора: 0.5 = объекты появляются вдвое реже.
  var DECOR_SPAWN_FREQUENCY = 0.5;

  // Фоновые темы. Сектор меняет тему после победы над боссом; порядок — порядок массива.
  var BG_THEMES = [
    { id: 'deep', name: 'ГЛУБОКИЙ КОСМОС', base: ['#03020c', '#090524', '#120a2e'], starSpeed: 1.0, scrim: 0.12 },
    { id: 'planets', name: 'ПЛАНЕТЫ-ГИГАНТЫ', base: ['#040b18', '#07162e', '#0c2040'], starSpeed: 0.8, scrim: 0.15 },
    { id: 'ring', name: 'КОЛЬЦА ГИГАНТА', base: ['#050b14', '#0b1a2a', '#12263a'], starSpeed: 1.15, scrim: 0.14 },
    { id: 'blackhole', name: 'ЧЁРНАЯ ДЫРА', base: ['#02010a', '#07031a', '#100524'], starSpeed: 0.7, scrim: 0.06 },
    { id: 'galaxy', name: 'СПИРАЛЬНАЯ ГАЛАКТИКА', base: ['#040418', '#0a0a2a', '#150a33'], starSpeed: 0.55, scrim: 0.13 },
    { id: 'nebula', name: 'ТУМАННОСТИ', base: ['#080314', '#130a2b', '#1b0d3a'], starSpeed: 0.9, scrim: 0.13 },
    { id: 'pulsar', name: 'ПУЛЬСАР', base: ['#020610', '#041020', '#071a2a'], starSpeed: 1.1, scrim: 0.08 }
  ];

  /* ======================================================================
   * DOM
   * ==================================================================== */

  function $(id) { return document.getElementById(id); }

  var canvas = $('game');
  var ctx = canvas.getContext('2d', { alpha: false });

  var el = {
    hud: $('hud'),
    score: $('hud-score'),
    best: $('hud-best'),
    combo: $('hud-combo'),
    btnPause: $('btn-pause'),
    btnShield: $('btn-shield'),
    btnDash: $('btn-dash'),
    dashLabel: $('dash-label'),
    labLiveTools: $('lab-live-tools'),
    btnLabLiveToggle: $('btn-lab-live-toggle'),
    labLivePanel: $('lab-live-panel'),
    btnLabInvulnLive: $('btn-lab-invuln-live'),
    labLiveShips: $('lab-live-ships'),
    labLiveNote: $('lab-live-note'),
    pips: Array.prototype.slice.call(document.querySelectorAll('.shield-pips i')),
    hudWave: $('hud-wave'),
    hudSector: $('hud-sector'),
    hudCenter: document.querySelector('.hud-center'),
    waveFill: $('wave-bar-fill'),
    effects: $('hud-effects'),
    bossBar: $('boss-bar'),
    bossName: $('boss-name'),
    bossHpFill: $('boss-hp-fill'),
    anomalyChip: $('hud-anomaly'),
    relicList: $('hud-relics'),

    menu: $('screen-menu'),
    menuBest: $('menu-best'),
    menuBestSector: $('menu-best-sector'),
    menuShipName: $('menu-ship-name'),
    menuShipHint: $('menu-ship-hint'),
    menuShipCount: $('menu-ship-count'),
    menuShipPreview: $('menu-ship-preview'),
    menuRatingSource: $('menu-rating-source'),
    menuRatingList: $('menu-rating-list'),
    btnPlay: $('btn-play'),
    btnTutorial: $('btn-tutorial'),
    vkSupportLink: $('vk-support-link'),
    btnShipsMenu: $('btn-ships-menu'),
    btnSoundMenu: $('btn-sound-menu'),
    btnResetProgress: $('btn-reset-progress'),
    btnLangMenu: $('btn-lang-menu'),
    soundLabel: $('sound-label'),
    btnGoalsMenu: $('btn-goals-menu'),
    goalsLabel: $('goals-label'),
    btnWarpMenu: $('btn-warp-menu'),
    warpLabel: $('warp-label'),
    warpMenuFrame: $('warp-menu-frame'),
    warpArt: $('warp-art'),
    warpCaption: $('warp-caption'),
    menuDaily: $('menu-contract-hub'),
    menuDailyRow: $('menu-daily-row'),
    menuDailyKicker: $('menu-daily-kicker'),
    menuDailyProgress: $('menu-daily-progress'),
    menuDailyTitle: $('menu-daily-title'),
    menuDailySub: $('menu-daily-sub'),
    menuDailyPips: $('menu-daily-pips'),
    menuDailyRule: $('menu-daily-rule'),
    btnMenuDailyGoals: $('btn-menu-daily-goals'),
    btnMenuDailyAd: $('btn-menu-reward-video'),
    dailyRewardScreen: $('screen-daily-reward'),
    dailyRewardEyebrow: $('daily-reward-eyebrow'),
    dailyRewardTitle: $('daily-reward-title'),
    dailyRewardLead: $('daily-reward-lead'),
    dailyRewardAmount: $('daily-reward-amount'),
    dailyRewardUse: $('daily-reward-use'),
    dailyRewardStreak: $('daily-reward-streak'),
    dailyRewardFoot: $('daily-reward-foot'),
    btnDailyRewardClaim: $('btn-daily-reward-claim'),

    relicScreen: $('screen-relic'),
    relicEyebrow: $('relic-eyebrow'),
    relicTitle: $('relic-title'),
    relicLead: $('relic-lead'),
    relicChoices: $('relic-choices'),
    relicHint: $('relic-hint'),

    goalsScreen: $('screen-goals'),
    goalsEyebrow: $('goals-eyebrow'),
    goalsTitle: $('goals-title'),
    goalsSummary: $('goals-summary'),
    dailyTitle: $('daily-title'),
    dailyResetNote: $('daily-reset-note'),
    dailyContracts: $('daily-contracts'),
    dailyResetPanel: $('daily-reset-panel'),
    dailyResetTitle: $('daily-reset-title'),
    dailyResetSub: $('daily-reset-sub'),
    dailyResetNote: $('daily-reset-note'),
    btnDailyResetAd: $('btn-daily-reset-ad'),
    masteryTitle: $('mastery-title'),
    masteryNote: $('mastery-note'),
    masteryGrid: $('mastery-grid'),
    btnGoalsPlay: $('btn-goals-play'),
    btnGoalsBack: $('btn-goals-back'),

    ships: $('screen-ships'),
    shipGrid: $('ship-grid'),
    btnShipsPlay: $('btn-ships-play'),
    btnShipsBack: $('btn-ships-back'),

    soundScreen: $('screen-sound'),
    soundTracks: $('sound-tracks'),
    bossTracks: $('boss-tracks'),
    btnSfxToggle: $('btn-sfx-toggle'),
    btnMusicToggle: $('btn-music-toggle'),
    musicVolume: $('music-volume'),
    musicVolumeLabel: $('music-volume-label'),
    sfxVolume: $('sfx-volume'),
    sfxVolumeLabel: $('sfx-volume-label'),
    btnSoundBack: $('btn-sound-back'),

    resetConfirm: $('screen-reset-confirm'),
    btnResetConfirmNo: $('btn-reset-confirm-no'),
    btnResetConfirmYes: $('btn-reset-confirm-yes'),

    pause: $('screen-pause'),
    btnResume: $('btn-resume'),
    btnPauseMenu: $('btn-pause-menu'),
    btnSoundPause: $('btn-sound-pause'),
    btnLangPause: $('btn-lang-pause'),
    soundLabelPause: $('sound-label-pause'),

    adCountdown: $('screen-ad-countdown'),
    adCountdownValue: $('ad-countdown-value'),
    adCountdownTitle: $('ad-countdown-title'),

    over: $('screen-over'),
    overEyebrow: $('over-eyebrow'),
    overScore: $('over-score'),
    overTime: $('over-time'),
    overBest: $('over-best'),
    overRecord: $('over-record'),
    btnRevive: $('btn-revive'),
    btnRestart: $('btn-restart'),
    btnToMenu: $('btn-to-menu'),
    overRatingSource: $('over-rating-source'),
    overRatingCurrent: $('over-rating-current'),
    btnRatingAuth: $('btn-rating-auth'),
    overRatingList: $('over-rating-list'),
    overRatingNote: $('over-rating-note'),
    overBusy: $('over-busy'),

    ad: $('screen-ad'),
    toast: $('toast'),

    tutorial: $('vk-tutorial'),
    tutorialStep: $('vk-tutorial-step'),
    tutorialTitle: $('vk-tutorial-title'),
    tutorialText: $('vk-tutorial-text'),
    tutorialPlay: $('vk-tutorial-play'),
    tutorialExit: $('vk-tutorial-exit'),

    shipReward: $('ship-reward'),
    shipRewardPreview: $('ship-reward-preview'),
    shipRewardName: $('ship-reward-name'),
    shipRewardPerk: $('ship-reward-perk'),
    shipRewardContext: $('ship-reward-context')
  };

  /* ======================================================================
   * Утилиты
   * ==================================================================== */

  var TAU = Math.PI * 2;

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rand(a, b) { return a + Math.random() * (b - a); }

  function formatTime(sec) {
    var s = Math.max(0, Math.floor(sec));
    if (s < 60) return tr('unit.sec', { n: s });
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  }

  function formatInt(n) {
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  }

  function loadBest() {
    try {
      var raw = parseInt(localStorage.getItem(BEST_KEY), 10);
      return Number.isFinite(raw) && raw > 0 ? raw : 0;
    } catch (err) {
      return 0;
    }
  }

  function saveBest(value) {
    try { localStorage.setItem(BEST_KEY, String(value)); } catch (err) { /* приватный режим */ }
    scheduleCloudSave();
  }

  /* ----------------------------------------------------------------------
   * Рейтинг: локальный топ-20 (fallback, если онлайн-лидерборд недоступен)
   * -------------------------------------------------------------------- */

  var RATING_MAX = 20;

  function localRatingCompare(a, b) {
    if (b.score !== a.score) return b.score - a.score;
    return (a.at || 0) - (b.at || 0);
  }

  function loadLocalRatings() {
    try {
      var raw = JSON.parse(localStorage.getItem(RATING_KEY) || '[]');
      if (!Array.isArray(raw)) return [];
      var out = [];
      for (var i = 0; i < raw.length; i++) {
        var e = raw[i];
        if (!e) continue;
        var score = Math.floor(Number(e.score));
        if (!Number.isFinite(score) || score <= 0) continue;
        out.push({
          id: String(e.id || ('old-' + i)),
          score: score,
          sector: Math.max(0, Math.floor(Number(e.sector) || 0)),
          bosses: Math.max(0, Math.floor(Number(e.bosses) || 0)),
          cycle: Math.max(0, Math.floor(Number(e.cycle) || 0)),
          at: Math.max(0, Math.floor(Number(e.at) || 0))
        });
      }
      out.sort(localRatingCompare);
      return out.slice(0, RATING_MAX);
    } catch (err) {
      return [];
    }
  }

  function saveLocalRatings() {
    try {
      localStorage.setItem(RATING_KEY, JSON.stringify(localRatings.slice(0, RATING_MAX)));
    } catch (err) { /* приватный режим */ }
  }

  function addLocalRating(score, sector, bosses) {
    score = Math.floor(Number(score) || 0);
    if (score <= 0) return null;
    var now = Date.now();
    var entry = {
      id: now + '-' + Math.floor(Math.random() * 1000000000),
      score: score,
      sector: Math.max(0, Math.floor(Number(sector) || 0)),
      bosses: Math.max(0, Math.floor(Number(bosses) || 0)),
      cycle: Math.max(0, Math.floor((Number(bosses) || 0) / BOSSES.length)),
      at: now
    };
    localRatings.push(entry);
    localRatings.sort(localRatingCompare);
    while (localRatings.length > RATING_MAX) localRatings.pop();
    saveLocalRatings();
    return entry;
  }

  function loadBestSector() {
    try {
      var raw = parseInt(localStorage.getItem(SECTOR_KEY), 10);
      return Number.isFinite(raw) && raw > 0 ? raw : 0;
    } catch (err) {
      return 0;
    }
  }

  function saveBestSector(value) {
    try { localStorage.setItem(SECTOR_KEY, String(value)); } catch (err) { /* приватный режим */ }
    scheduleCloudSave();
  }

  // Однократная очистка прогресса старой версии (v1). Запускается при старте.
  function clearOldProgress() {
    try {
      for (var i = 0; i < OLD_KEYS.length; i++) localStorage.removeItem(OLD_KEYS[i]);
    } catch (err) { /* ignore */ }
  }

  // Гарантированное однократное обнуление прогресса при первом запуске этой версии:
  // чистим и старые ключи, и ключи v2 (на случай, если они уже успели появиться),
  // затем ставим метку, чтобы дальнейший прогресс сохранялся.
  function resetProgressOnce() {
    try {
      if (localStorage.getItem('meteor-storm.reset.v2') === '1') return false;
      var keys = OLD_KEYS.concat([BEST_KEY, SECTOR_KEY, UNLOCKED_KEY, SELECTED_SHIP_KEY, GOD_KEY, SHIPS_RESET_KEY]);
      for (var i = 0; i < keys.length; i++) localStorage.removeItem(keys[i]);
      localStorage.setItem('meteor-storm.reset.v2', '1');
      return true;
    } catch (err) {
      return false;
    }
  }

  function loadSoundPref() {
    try { return localStorage.getItem(SOUND_KEY) !== '0'; } catch (err) { return true; }
  }

  function loadMusicEnabled() {
    try { return localStorage.getItem(MUSIC_ON_KEY) !== '0'; } catch (err) { return true; }
  }

  function loadMusicVolume() {
    try {
      var raw = parseFloat(localStorage.getItem(MUSIC_VOLUME_KEY));
      if (Number.isFinite(raw)) return clamp(raw, 0, 1);
    } catch (err) { /* ignore */ }
    return 0.5;
  }

  function loadSfxVolume() {
    try {
      var raw = parseFloat(localStorage.getItem(SFX_VOLUME_KEY));
      if (Number.isFinite(raw)) return clamp(raw, 0, 1);
    } catch (err) { /* ignore */ }
    return 1;
  }

  function blurActiveElement() {
    try {
      var a = document.activeElement;
      if (a && a !== document.body && typeof a.blur === 'function') a.blur();
    } catch (err) { /* ignore */ }
  }

  /* ----------------------------------------------------------------------
   * Корабли: прогресс, сохранение, выбор
   * -------------------------------------------------------------------- */

  function loadUnlockedShips() {
    try {
      var raw = JSON.parse(localStorage.getItem(UNLOCKED_KEY) || '[]');
      if (!Array.isArray(raw)) return [];
      return raw.filter(function (id) {
        return SHIPS.some(function (s) { return s.id === id; });
      });
    } catch (err) {
      return [];
    }
  }

  function saveUnlockedShips() {
    try { localStorage.setItem(UNLOCKED_KEY, JSON.stringify(unlockedShips)); } catch (err) { /* ignore */ }
    scheduleCloudSave();
  }

  function loadSelectedShipId() {
    try { return localStorage.getItem(SELECTED_SHIP_KEY) || ''; } catch (err) { return ''; }
  }

  function saveSelectedShipId(id) {
    try { localStorage.setItem(SELECTED_SHIP_KEY, id); } catch (err) { /* ignore */ }
    scheduleCloudSave();
  }

  /* ----------------------------------------------------------------------
   * Облачное сохранение прогресса в аккаунте Яндекс Игр
   *
   * Локальные ключи остаются основным быстрым хранилищем. При готовности SDK
   * прогресс читается из Player.getData([ключ]) и объединяется с локальным
   * (рекорд/сектор — максимум, корабли — объединение), а изменения рекорда,
   * сектора, набора кораблей и выбранного корабля отправляются через
   * Player.setData({...}, true) с небольшой задержкой. Без SDK, без доступа к
   * данным Player или в офлайне игра продолжает работать с localStorage.
   * -------------------------------------------------------------------- */

  var cloud = {
    loaded: false,      // первая попытка чтения из Player уже выполнена
    available: false,   // Player.getData()/setData() доступны
    authorized: false,  // игрок авторизован в Яндексе (для информации/отладки)
    applying: false,    // сейчас применяем облачные данные, не сохраняем их обратно
    pending: false,     // есть несохранённые локальные изменения
    timer: 0,
    chain: Promise.resolve(),
    epoch: 0,           // растёт при сбросе, чтобы старые ответы getData не откатили сброс
    lastLoad: null,
    lastSave: null
  };

  function progressSnapshot() {
    var shipId = SHIPS[game.shipIndex] ? SHIPS[game.shipIndex].id : SHIPS[0].id;
    return {
      version: 1,
      best: Math.max(0, Math.floor(best)),
      bestSector: Math.max(0, Math.floor(bestSector)),
      unlockedShips: unlockedShips.filter(function (id) {
        return SHIPS.some(function (s) { return s.id === id; });
      }),
      selectedShip: shipId
    };
  }

  function sanitizeCloudProgress(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var known = {};
    for (var i = 0; i < SHIPS.length; i++) known[SHIPS[i].id] = true;
    var ships = [];
    if (Array.isArray(raw.unlockedShips)) {
      for (var j = 0; j < raw.unlockedShips.length; j++) {
        var id = raw.unlockedShips[j];
        if (known[id] && ships.indexOf(id) === -1) ships.push(id);
      }
    }
    return {
      version: 1,
      best: Math.max(0, Math.floor(Number(raw.best) || 0)),
      bestSector: Math.max(0, Math.floor(Number(raw.bestSector) || 0)),
      unlockedShips: ships,
      selectedShip: known[raw.selectedShip] ? raw.selectedShip : ''
    };
  }

  function sameShipSet(a, b) {
    if (a.length !== b.length) return false;
    for (var i = 0; i < a.length; i++) {
      if (b.indexOf(a[i]) === -1) return false;
    }
    return true;
  }

  function progressSame(a, b) {
    return !!a && !!b &&
      a.best === b.best &&
      a.bestSector === b.bestSector &&
      a.selectedShip === b.selectedShip &&
      sameShipSet(a.unlockedShips || [], b.unlockedShips || []);
  }

  function mergeCloudProgress(local, remote) {
    var merged = {
      version: 1,
      best: Math.max(local.best || 0, remote.best || 0),
      bestSector: Math.max(local.bestSector || 0, remote.bestSector || 0),
      unlockedShips: [],
      selectedShip: ''
    };
    for (var i = 0; i < SHIPS.length; i++) {
      var id = SHIPS[i].id;
      if ((local.unlockedShips || []).indexOf(id) !== -1 ||
          (remote.unlockedShips || []).indexOf(id) !== -1 ||
          SHIPS[i].unlockSector <= 0) {
        merged.unlockedShips.push(id);
      }
    }
    var localSelected = merged.unlockedShips.indexOf(local.selectedShip) !== -1 ? local.selectedShip : '';
    var remoteSelected = merged.unlockedShips.indexOf(remote.selectedShip) !== -1 ? remote.selectedShip : '';
    var remoteAhead = (remote.best || 0) > (local.best || 0) ||
      (remote.bestSector || 0) > (local.bestSector || 0);
    merged.selectedShip = (remoteAhead ? remoteSelected : localSelected) ||
      localSelected || remoteSelected || SHIPS[0].id;
    return merged;
  }

  function applyCloudProgress(merged) {
    cloud.applying = true;
    try {
      best = merged.best;
      bestSector = merged.bestSector;
      unlockedShips = merged.unlockedShips.slice();
      saveBest(best);
      saveBestSector(bestSector);
      saveUnlockedShips();
      // Текущий забег не меняет корабль на лету: выбор из облака применяем
      // в меню и на экране итогов (следующий забег уже с ним).
      if (state === 'menu' || state === 'dead') {
        var idx = 0;
        for (var i = 0; i < SHIPS.length; i++) {
          if (SHIPS[i].id === merged.selectedShip && isShipUnlocked(i)) { idx = i; break; }
        }
        game.shipIndex = idx;
        saveSelectedShipId(SHIPS[idx].id);
      }
      syncShipProgress();
      if (shipCards.length) refreshShipCards();
      updateHud(true);
      renderRating();
    } finally {
      cloud.applying = false;
    }
  }

  function scheduleCloudSave() {
    if (cloud.applying || !cloud.loaded || !cloud.available) return;
    cloud.pending = true;
    if (cloud.timer) return;
    cloud.timer = setTimeout(function () {
      cloud.timer = 0;
      if (!cloud.pending) return;
      cloud.pending = false;
      pushCloudSnapshot(progressSnapshot());
    }, 450);
  }

  function pushCloudSnapshot(snapshot) {
    if (!Platform || typeof Platform.saveCloudProgress !== 'function') {
      return Promise.resolve({ ok: false, reason: 'unavailable' });
    }
    var epoch = cloud.epoch;
    var task = cloud.chain.then(function () {
      // Сброс прогресса или смена аккаунта уже отменили этот снимок.
      if (epoch !== cloud.epoch) return null;
      return Platform.saveCloudProgress(snapshot);
    }).then(function (res) {
      if (res === null) return cloud.lastSave;
      cloud.lastSave = res || null;
      if (res && res.ok) {
        cloud.loaded = true;
        cloud.available = true;
        cloud.authorized = !!res.authorized;
      }
      return cloud.lastSave;
    }, function () {
      cloud.lastSave = { ok: false, reason: 'error' };
      return cloud.lastSave;
    });
    cloud.chain = task.catch(function () { return null; });
    return task;
  }

  function syncCloudProgress() {
    if (!Platform || typeof Platform.getCloudProgress !== 'function') {
      cloud.loaded = true;
      cloud.available = false;
      return Promise.resolve({ ok: false, reason: 'unavailable' });
    }
    var epoch = cloud.epoch;
    return Promise.resolve().then(function () {
      return Platform.getCloudProgress();
    }).then(function (res) {
      if (epoch !== cloud.epoch) return res; // сброс прогресса уже отменил этот ответ
      cloud.loaded = true;
      cloud.lastLoad = res || null;
      if (!res || !res.ok) {
        cloud.available = false;
        cloud.authorized = !!(res && res.authorized);
        return res;
      }
      cloud.available = true;
      cloud.authorized = !!res.authorized;
      var remote = sanitizeCloudProgress(res.progress);
      if (remote) {
        var local = progressSnapshot();
        var merged = mergeCloudProgress(local, remote);
        if (!progressSame(local, merged)) applyCloudProgress(merged);
        if (!progressSame(merged, remote)) scheduleCloudSave();
      } else {
        // В аккаунте ещё нет прогресса — забираем локальный.
        cloud.pending = true;
        scheduleCloudSave();
      }
      return res;
    }).catch(function () {
      if (epoch === cloud.epoch) {
        cloud.loaded = true;
        cloud.available = false;
        cloud.authorized = false;
        cloud.lastLoad = { ok: false, reason: 'error' };
      }
      return cloud.lastLoad;
    });
  }

  // После входа через Яндекс старые отложенные снимки относятся к гостевому
  // профилю: отменяем их и заново читаем прогресс уже из аккаунта.
  function syncCloudAfterAuth() {
    cloud.epoch += 1;
    if (cloud.timer) {
      clearTimeout(cloud.timer);
      cloud.timer = 0;
    }
    cloud.pending = false;
    return syncCloudProgress();
  }

  function resetCloudProgressAfterReset() {
    cloud.epoch += 1;
    if (cloud.timer) {
      clearTimeout(cloud.timer);
      cloud.timer = 0;
    }
    cloud.pending = false;
    var snapshot = progressSnapshot();
    return pushCloudSnapshot(snapshot).then(function (res) {
      if (res && res.ok) cloud.loaded = true;
      return res;
    });
  }

  function resetAllProgress() {
    if (state !== 'menu') return;
    cloud.applying = true;
    try {
      best = 0;
      bestSector = 0;
      localRatings = [];
      unlockedShips = [SHIPS[0].id];
      game.shipIndex = 0;
      game.god = false;
      saveBest(0);
      saveBestSector(0);
      saveUnlockedShips();
      saveSelectedShipId(SHIPS[0].id);
      try {
        localStorage.removeItem(RATING_KEY);
        localStorage.removeItem(GOD_KEY);
        localStorage.removeItem(SHIPS_RESET_KEY);
        localStorage.removeItem(LAB_STORE_KEY);
      } catch (err) { /* ignore */ }
      lab = { day: labDateKey(), claimed: false, rewardMode: '', resetReady: false, streak: 0, lastClaimDate: '', dailyStars: 0, warpTokens: 0, lastDeathSector: 0, hasLastDeath: false, rewardPending: false, counters: labEmptyCounters(), shipBest: {} };
      saveLab();
      refreshLabMenu();
    } finally {
      cloud.applying = false;
    }
    resetRun();
    if (shipCards.length) refreshShipCards();
    updateHud(true);
    renderRating();
    showToast(tr('toast.reset'), 1800);
    if (Platform && typeof Platform.saveCloudProgress === 'function' &&
        (cloud.loaded || Platform.available === true)) {
      resetCloudProgressAfterReset().then(function (res) {
        if (res && !res.ok && res.reason === 'error') {
        showToast(tr('toast.resetCloudError'), 2600);
        }
      });
    }
  }

  /* ----------------------------------------------------------------------
   * Язык интерфейса: русский / английский
   *
   * При старте берём сохранённый выбор; когда SDK готов, определяем язык
   * пользователя через ysdk.environment.i18n.lang (Platform.getLanguage()).
   * Ручной выбор игрока сохраняется и имеет приоритет. Для be/kk/uk/uz
   * берётся русский, для остальных неподдержанных — английский.
   * -------------------------------------------------------------------- */

  var LANGUAGE_LABELS = { ru: 'Русский', en: 'English' };

  function readLanguagePreference() {
    try {
      var saved = localStorage.getItem(LANGUAGE_KEY);
      return {
        language: saved ? I18N.normalize(saved) : 'ru',
        manual: localStorage.getItem(LANGUAGE_MANUAL_KEY) === '1'
      };
    } catch (err) {
      return { language: 'ru', manual: false };
    }
  }

  function persistLanguage(lang, manual) {
    try {
      localStorage.setItem(LANGUAGE_KEY, lang);
      if (manual) localStorage.setItem(LANGUAGE_MANUAL_KEY, '1');
    } catch (err) { /* ignore */ }
  }

  function localizeGameData() {
    var i;
    for (i = 0; i < MUSIC_TRACKS.length; i++) {
      MUSIC_TRACKS[i].title = tr('music.' + MUSIC_TRACKS[i].id + '.title');
      MUSIC_TRACKS[i].subtitle = tr('music.' + MUSIC_TRACKS[i].id + '.subtitle');
    }
    for (i = 0; i < BOSS_TRACKS.length; i++) {
      BOSS_TRACKS[i].title = tr('music.' + BOSS_TRACKS[i].id + '.title');
      BOSS_TRACKS[i].subtitle = tr('music.' + BOSS_TRACKS[i].id + '.subtitle');
    }
    for (i = 0; i < SHIPS.length; i++) {
      SHIPS[i].name = tr('ship.' + SHIPS[i].id + '.name');
      SHIPS[i].perk = tr('ship.' + SHIPS[i].id + '.perk');
    }
    for (i = 0; i < BOSSES.length; i++) {
      BOSSES[i].name = tr('boss.' + BOSSES[i].id + '.name');
    }
    for (i = 0; i < POWERUP_ORDER.length; i++) {
      var power = POWERUP_ORDER[i];
      POWERUPS[power].name = tr('powerup.' + power + '.name');
      POWERUPS[power].short = tr('powerup.' + power + '.short');
    }
    for (i = 0; i < BG_THEMES.length; i++) {
      BG_THEMES[i].name = tr('theme.' + BG_THEMES[i].id + '.name');
    }
  }

  function updateLanguageButtons() {
    var next = I18N.getLanguage() === 'ru' ? 'en' : 'ru';
    var label = LANGUAGE_LABELS[next];
    if (el.btnLangMenu) el.btnLangMenu.textContent = label;
    if (el.btnLangPause) el.btnLangPause.textContent = label;
  }

  function refreshLanguageUi() {
    if (!uiReady) return;
    if (Music && typeof Music.stopPreview === 'function') Music.stopPreview();
    localizeGameData();
    if (shipCards.length) {
      buildShipCards();
      refreshShipCards();
    }
    buildSoundTracks();
    buildBossTracks();
    updateSoundUi();
    for (var type in effectEls) {
      if (Object.prototype.hasOwnProperty.call(effectEls, type) && effectEls[type].chip && effectEls[type].chip.firstChild) {
        effectEls[type].chip.firstChild.textContent = POWERUPS[type].short;
      }
    }
    game.announcements.length = 0;
    game.floaters.length = 0;
    updateHud(true);
    renderRating();
    updateLanguageButtons();
    refreshLabLocalization();
  }

  function setGameLanguage(lang, options) {
    options = options || {};
    var normalized = I18N.normalize(lang);
    I18N.setLanguage(normalized);
    if (options.manual) languageManual = true;
    if (options.persist !== false) persistLanguage(normalized, !!options.manual);
    localizeGameData();
    document.documentElement.lang = normalized;
    I18N.apply(document);
    updateLanguageButtons();
    if (vkTutorial.active) setVkTutorialStep(vkTutorial.step);
    if (options.refresh !== false) refreshLanguageUi();
    return normalized;
  }

  function applySdkLanguage() {
    if (!Platform || typeof Platform.getLanguage !== 'function') return;
    var detected = I18N.normalize(Platform.getLanguage());
    if (languageManual) return;
    if (detected !== I18N.getLanguage()) {
      setGameLanguage(detected, { persist: true });
    } else {
      persistLanguage(detected, false);
      updateLanguageButtons();
    }
  }

  function toggleLanguage() {
    var next = I18N.getLanguage() === 'ru' ? 'en' : 'ru';
    setGameLanguage(next, { manual: true, persist: true });
    Sound.ui();
  }

  function activeShip() {
    return SHIPS[game.shipIndex] || SHIPS[0];
  }

  function shieldNeed() {
    var def = activeShip();
    var base = def && def.shieldCost ? def.shieldCost : CFG.shieldCost;
    return Math.max(1, base - relicLevel('economy') + anomalyMods().shieldExtra);
  }

  function isShipUnlocked(index) {
    var def = SHIPS[index];
    if (!def) return false;
    return def.unlockSector <= 0 || unlockedShips.indexOf(def.id) !== -1;
  }

  // Досинхронизация при загрузке: если лучший достигнутый сектор уже перекрывает
  // порог (например, сохранение от старой версии игры), корабль открывается.
  function syncShipProgress() {
    var changed = false;
    for (var i = 0; i < SHIPS.length; i++) {
      var def = SHIPS[i];
      if ((def.unlockSector <= 0 || bestSector >= def.unlockSector) && unlockedShips.indexOf(def.id) === -1) {
        unlockedShips.push(def.id);
        changed = true;
      }
    }
    if (changed) saveUnlockedShips();
  }

  function resolveSelectedShipIndex() {
    var savedId = loadSelectedShipId();
    for (var i = 0; i < SHIPS.length; i++) {
      if (SHIPS[i].id === savedId && isShipUnlocked(i)) return i;
    }
    return 0;
  }

  function allShipsUnlocked() {
    for (var i = 0; i < SHIPS.length; i++) {
      if (!isShipUnlocked(i)) return false;
    }
    return true;
  }

  // Открытие кораблей при достижении нового сектора (после победы над боссом):
  // сектор 1 — «Штурмовик», 2 — «Страж», 3 — «Жнец», 4 — «Омега», 5 — «Сингулярность».
  function checkShipUnlocks() {
    if (state !== 'playing' && state !== 'dead') return;
    if (game.sector > bestSector) {
      bestSector = game.sector;
      saveBestSector(bestSector);
    }
    for (var i = 1; i < SHIPS.length; i++) {
      var def = SHIPS[i];
      if (def.unlockSector > 0 && game.sector >= def.unlockSector && unlockedShips.indexOf(def.id) === -1) {
        unlockedShips.push(def.id);
        saveUnlockedShips();
    announce(tr('reward.newShip', { name: def.name.toUpperCase() }), true);
        Sound.unlockShip();
        game.flash = Math.max(game.flash, 0.18);
        game.flashColor = '255, 220, 140';
    showShipReward(def, tr('reward.sector', { n: game.sector + 1 }));
        if (shipCards.length) refreshShipCards();
      }
    }
  }

  /* ======================================================================
   * Состояние
   * ==================================================================== */

  var W = 1, H = 1, DPR = 1, U = 1;
  var state = 'menu';               // menu | playing | paused | dead
  var worldTime = 0;                // визуальное время (стоит на паузе)
  var loopLast = 0;
  var resizeRaf = 0;
  var adPending = false;            // идёт показ рекламы / ожидание ответа SDK
  // Нативные рекламные окна могут прислать blur уже после закрытия плеера.
  // Не считаем такой blur уходом игрока: иначе игра остаётся на скрытой паузе.
  var AD_FOCUS_SETTLE_MS = 1200;
  var adFocusGuardUntil = 0;
  // После закрытия рекламы три секунды показываем обратный отсчёт и
  // продолжаем игру сами — без клика мышью или касания.
  var AD_RESUME_COUNTDOWN_MS = 3000;
  var adCountdownActive = false;
  var adCountdownExpired = false;
  var adCountdownTimer = 0;
  var adCountdownDeadline = 0;
  var adCountdownShown = 0;
  var adCountdownKind = '';
  var overVisible = false;
  var overTimer = 0;
  var lastFullscreenAt = -1e9;          // время последнего показанного полноэкранного блока
  var lastFullscreenAttemptAt = -1e9;   // время последней попытки показа
  var windowFocused = true;             // фокус окна: blur/focus, возврат вкладки, действие пользователя
  var best = loadBest();
  var bestSector = loadBestSector();
  var localRatings = loadLocalRatings();
  var onlineRatings = null;            // записи онлайн-лидерборда (если доступен)
  var ratingSource = 'local';          // 'online' | 'local'
  var ratingLoading = false;
  var ratingForcePending = false;
  var ratingRemoteFailed = false;
  var ratingLastFetchAt = 0;
  var ratingLastSubmit = null;         // результат последней отправки текущего забега
  var ratingAuth = { known: false, authorized: false, authAvailable: false, busy: false };
  var ratingPendingScore = 0;          // окончательный результат, ожидающий отправки после входа
  var ratingPendingExtra = '';
  var runRatingFinalized = false;      // забег уже занесён в рейтинг
  var soundEnabled = loadSoundPref();
  var sfxVolume = loadSfxVolume();
  var musicEnabled = loadMusicEnabled();
  var musicVolume = loadMusicVolume();
  // Временные запреты от платформы (GamePush Sounds API: mute/mute:sfx/
  // mute:music). Они не меняют выбор игрока в localStorage и не включают звук
  // обратно после рекламы, если игрок сам отключил музыку или эффекты.
  var sdkSfxMuted = false;
  var sdkMusicMuted = false;
  function sfxActive() { return soundEnabled && !sdkSfxMuted; }
  function musicActive() { return musicEnabled && !sdkMusicMuted; }
  var unlockedShips = [];               // id открытых кораблей (заполняется в initShips)
  var shipCards = [];                   // DOM-карточки экрана «Корабли»
  var soundTrackEls = {};               // DOM-карточки фоновых треков в настройках звука
  var bossTrackEls = {};                // DOM-карточки боевых треков в настройках звука
  var pausedReasons = new Set();    // 'user' | 'platform' | 'hidden' | 'blur'
  var vkTutorial = { active: false, step: -1, originX: 0, originY: 0 };
  var keys = new Set();
  var input = { mode: 'keys', targetX: 0, targetY: 0, keyVX: 0, keyVY: 0, drag: null };
  var languageManual = false;
  var uiReady = false;
  var hudCache = { score: null, best: null, bestSector: null, combo: null, energy: null, shieldCost: null, shieldReady: null, wave: null, sector: null, bossActive: null, bossName: null, bossHp: null };
  var effectEls = {};   // чипы активных бонусов в HUD (заполняется в initEffectChips)
  var decorSpriteCache = {}; // замутнённые спрайты фоновых объектов (лениво, по kind+variant)

  var game = {
    time: 0,
    score: 0,
    combo: 0,
    comboTimer: 0,
    energy: 1,
    invuln: 0,
    reviveUsed: false,
    newRecord: false,

    wave: 1,
    sector: 0,
    bossesDefeated: 0,
    relics: {},
    relicChoices: [],
    relicSeq: 0,
    anomalyShownKey: '',
    hazardList: ['storm'],
    dashTime: 0, dashCD: 0, dashVX: 0, dashVY: 0,
    mirages: [], trails: [], trailTimer: 0, echoWaves: [],
    markTarget: null, markTimer: 0, markScan: 0,
    arcCooldown: 0, overdriveTimer: 0, retaliateTimer: 0,
    ramCooldown: 0, squadronTimer: 3.2, droneRest: 0, droneHeat: 0,
    bossMarkTimer: 0, capsuleCounter: 0, jackpotCounter: 0,
    echoCounter: 0, blackhole: null, syncCharge: 0,
    polarityHeavy: true, polarityTimer: 6,
    raiderAttacks: { scout: 0, raider: 0, dread: 0 },
    firstRaiderPlan: [], raiderRareTimer: 40,
    boss: null,
    bossShots: [],
    shipIndex: 0,
    droneTimers: [0.35, 0.55],
    droneShots: [0, 0],
    autoShieldCD: 0,
    salvoId: 0,
    effects: { triple: 0, beam: 0, score: 0, slow: 0, magnet: 0 },
    lastPowerup: null,
    powerupCooldown: 0,
    beamTickTimer: 0,
    announcements: [],
    spawnPaused: false,

    spawnTimer: 0,
    fireTimer: 0,
    decorTimer: 0,

    decor: [],
    asteroids: [],
    bullets: [],
    crystals: [],
    powerups: [],
    particles: [],
    rings: [],
    floaters: [],

    shake: 0,
    flash: 0,
    flashColor: '255, 255, 255',
    god: false,

    ship: { x: 0, y: 0, w: 46, h: 54, tilt: 0 },
    stars: [],
    bgTheme: 0,
    bgGrad: null,
    bgOverlay: null,
    bgSprites: null,
    bgManual: false,
    bgFlow: 0,
    warp: null
  };

  /* ======================================================================
   * Звук (WebAudio, без внешних файлов)
   * ==================================================================== */

  var Sound = {
    ctx: null,
    master: null,
    outputGain: 1,   // локальная съёмка: общий фейд громкости SFX
    noiseBuffer: null,
    _beam: null,   // осцилляторы «гудения» плазменного луча

    _ensure: function () {
      if (this.ctx) return this.ctx;
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = (sfxActive() ? 0.5 * sfxVolume : 0) * this.outputGain;
        this.master.connect(this.ctx.destination);

        var len = Math.floor(this.ctx.sampleRate * 1.0);
        var buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        var data = buf.getChannelData(0);
        for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        this.noiseBuffer = buf;
      } catch (err) {
        this.ctx = null;
        this.master = null;
      }
      return this.ctx;
    },

    _applyGain: function () {
      if (!this.master || !this.ctx) return;
      var target = (sfxActive() ? 0.5 * sfxVolume : 0) * this.outputGain;
      try {
        this.master.gain.setTargetAtTime(target, this.ctx.currentTime, 0.02);
      } catch (err) {
        this.master.gain.value = target;
      }
    },

    unlock: function () {
      var c = this._ensure();
      if (c && c.state === 'suspended') {
        try { c.resume().catch(function () {}); } catch (err) { /* ignore */ }
      }
    },

    suspend: function () {
      if (this.ctx && this.ctx.state === 'running') {
        try { this.ctx.suspend().catch(function () {}); } catch (err) { /* ignore */ }
      }
    },

    resume: function () {
      if (!sfxActive()) return;
      var c = this._ensure();
      if (c && c.state === 'suspended') {
        try { c.resume().catch(function () {}); } catch (err) { /* ignore */ }
      }
    },

    toggle: function () {
      this.unlock();
      setSoundEnabled(!soundEnabled);
      if (soundEnabled) this.ui();
    },

    tone: function (freq, endFreq, dur, type, gain, when) {
      if (!sfxActive()) return;
      var c = this._ensure();
      if (!c) return;
      if (c.state === 'suspended') { try { c.resume().catch(function () {}); } catch (err) { /* ignore */ } }
      var t0 = c.currentTime + (when || 0);
      var osc = c.createOscillator();
      var g = c.createGain();
      osc.type = type || 'square';
      osc.frequency.setValueAtTime(Math.max(1, freq), t0);
      if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(1, endFreq), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g);
      g.connect(this.master);
      osc.start(t0);
      osc.stop(t0 + dur + 0.03);
    },

    noise: function (dur, gain, filterStart, filterEnd, when) {
      if (!sfxActive()) return;
      var c = this._ensure();
      if (!c || !this.noiseBuffer) return;
      if (c.state === 'suspended') { try { c.resume().catch(function () {}); } catch (err) { /* ignore */ } }
      var t0 = c.currentTime + (when || 0);
      var src = c.createBufferSource();
      src.buffer = this.noiseBuffer;
      var f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(filterStart, t0);
      f.frequency.exponentialRampToValueAtTime(Math.max(40, filterEnd), t0 + dur);
      var g = c.createGain();
      g.gain.setValueAtTime(Math.max(0.0002, gain), t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f);
      f.connect(g);
      g.connect(this.master);
      src.start(t0);
      src.stop(t0 + dur + 0.02);
    },

    shoot: function () {
      var f = 520 + Math.random() * 70;
      this.tone(f, f * 0.5, 0.06, 'triangle', 0.035);
    },
    hit: function () { this.tone(190, 85, 0.07, 'square', 0.045); },
    explode: function (tier) {
      this.noise(0.16 + tier * 0.09, 0.09 + tier * 0.05, 1300 + tier * 400, 120, 0);
      this.tone(150 - tier * 22, 45, 0.2 + tier * 0.06, 'sine', 0.08);
    },
    pickup: function () {
      this.tone(880, 1320, 0.09, 'sine', 0.07);
      this.tone(1320, 1760, 0.1, 'sine', 0.05, 0.06);
    },
    shield: function () {
      this.tone(220, 1200, 0.34, 'sawtooth', 0.055);
      this.noise(0.38, 0.11, 3000, 220, 0.02);
    },
    death: function () {
      this.noise(0.7, 0.28, 1400, 60, 0);
      this.tone(180, 30, 0.7, 'sawtooth', 0.11);
    },
    comboUp: function () { this.tone(660, 990, 0.08, 'square', 0.04); },
    powerup: function () {
      this.tone(660, 990, 0.1, 'triangle', 0.06);
      this.tone(880, 1320, 0.1, 'triangle', 0.055, 0.07);
      this.tone(1320, 1760, 0.14, 'triangle', 0.05, 0.14);
    },
    waveUp: function () {
      this.tone(392, 523, 0.16, 'triangle', 0.05);
      this.tone(523, 784, 0.22, 'triangle', 0.045, 0.13);
    },
    unlockShip: function () {
      this.tone(523, 784, 0.14, 'triangle', 0.06);
      this.tone(659, 988, 0.14, 'triangle', 0.055, 0.11);
      this.tone(784, 1175, 0.22, 'triangle', 0.06, 0.22);
      this.noise(0.3, 0.05, 4000, 800, 0.24);
    },
    warp: function () {
      this.tone(140, 900, 0.75, 'sawtooth', 0.05);
      this.noise(0.8, 0.14, 300, 5000, 0.02);
      this.tone(900, 1800, 0.35, 'triangle', 0.04, 0.55);
    },
    bossEnter: function () {
      this.tone(120, 52, 1.0, 'sawtooth', 0.09);
      this.tone(180, 90, 0.75, 'square', 0.04, 0.12);
      this.noise(0.9, 0.08, 500, 110, 0.02);
    },
    bossHit: function () {
      this.tone(170, 80, 0.05, 'square', 0.04);
    },
    droneShot: function () {
      this.tone(700, 980, 0.06, 'triangle', 0.022);
    },
    bossCharge: function () {
      this.tone(160, 620, 1.0, 'sawtooth', 0.035);
    },
    bossBeam: function () {
      this.noise(0.45, 0.16, 5200, 500, 0);
      this.tone(880, 160, 0.42, 'sawtooth', 0.06);
    },
    bossDown: function () {
      this.noise(1.2, 0.26, 2400, 70, 0);
      this.tone(260, 40, 1.1, 'sawtooth', 0.11);
      this.tone(520, 80, 0.7, 'triangle', 0.06, 0.08);
    },
    beamOn: function () {
      if (!sfxActive()) return;
      var c = this._ensure();
      if (!c) return;
      if (c.state === 'suspended') { try { c.resume().catch(function () {}); } catch (err) { /* ignore */ } }
      this.beamOff(0.02);
      try {
        var osc = c.createOscillator();
        var osc2 = c.createOscillator();
        var filter = c.createBiquadFilter();
        var gain = c.createGain();
        osc.type = 'sawtooth';
        osc.frequency.value = 92;
        osc2.type = 'sine';
        osc2.frequency.value = 138;
        filter.type = 'lowpass';
        filter.frequency.value = 620;
        gain.gain.value = 0.0001;
        osc.connect(filter);
        osc2.connect(filter);
        filter.connect(gain);
        gain.connect(this.master);
        var t0 = c.currentTime;
        gain.gain.setTargetAtTime(0.045, t0, 0.04);
        osc.start(t0);
        osc2.start(t0);
        this._beam = { osc: osc, osc2: osc2, gain: gain };
      } catch (err) {
        this._beam = null;
      }
    },
    beamOff: function (fade) {
      var b = this._beam;
      this._beam = null;
      if (!b || !this.ctx) return;
      try {
        var t = this.ctx.currentTime;
        b.gain.gain.cancelScheduledValues(t);
        b.gain.gain.setTargetAtTime(0.0001, t, fade || 0.06);
        b.osc.stop(t + 0.4);
        b.osc2.stop(t + 0.4);
      } catch (err) { /* ignore */ }
    },
    beamHit: function () { this.noise(0.05, 0.03, 2400, 800, 0); },
    ui: function () { this.tone(660, 880, 0.05, 'triangle', 0.04); }
  };

  /* ----------------------------------------------------------------------
   * Музыка (Audio): фоновый трек сектора + боевая тема босса (из пяти).
   * Текущие элементы Audio и затухающие «старые» (oldEls) с кроссфейдом.
   * Перед боссом — плавное затухание фона 2.8 с (оно тянется сквозь выезд
   * босса), затем 3.0 с полной тишины, пока горит щит. Боевая тема врывается
   * с нуля резким подъёмом за 0.32 с по ease-out кривой в момент снятия щита.
   * -------------------------------------------------------------------- */

  var Music = {
    unlocked: false,
    suspended: false,
    preview: null,       // { kind: 'ambient' | 'boss', id } — временное прослушивание
    ambientEl: null,
    ambientId: '',
    forcedAmbientId: '', // локальный показ-съёмка: принудительная фоновая тема
    bossEl: null,
    bossId: '',
    volAmbient: 0,       // прогресс плавного появления 0..1 (громкость — по sin-кривой)
    volBoss: 0,
    oldEls: [],          // старые треки, которые сейчас плавно затухают (кроссфейд)
    exitHold: 0,         // пауза перед возвратом фоновой музыки после победы над боссом
    outputGain: 1,       // локальная съёмка: общий фейд громкости музыки
    _bossWas: false,
    _entryBoss: null,    // объект босса, для которого уже запускался fade-in темы
    entry: null,         // короткий fade-in боевой темы после затишья: { targetId, beat }

    _track: function (id) {
      for (var i = 0; i < MUSIC_TRACKS.length; i++) {
        if (MUSIC_TRACKS[i].id === id) return MUSIC_TRACKS[i];
      }
      return null;
    },
    _bossTrack: function (id) {
      for (var i = 0; i < BOSS_TRACKS.length; i++) {
        if (BOSS_TRACKS[i].id === id) return BOSS_TRACKS[i];
      }
      return null;
    },
    _autoBossTrack: function () {
      if (!game.boss) return null;
      var track = BOSS_TRACKS[game.boss.index % BOSS_TRACKS.length];
      if (track && track.bossId === game.boss.id) return track;
      for (var i = 0; i < BOSS_TRACKS.length; i++) {
        if (BOSS_TRACKS[i].bossId === game.boss.id) return BOSS_TRACKS[i];
      }
      return null;
    },
    _sectorAmbientId: function () {
      if (state === 'menu') return SECTOR_MUSIC[0];
      if (this.forcedAmbientId && this._track(this.forcedAmbientId)) return this.forcedAmbientId;
      var idx = ((game.sector % SECTOR_MUSIC.length) + SECTOR_MUSIC.length) % SECTOR_MUSIC.length;
      return SECTOR_MUSIC[idx] || SECTOR_MUSIC[0];
    },
    unlock: function () {
      this.unlocked = true;
      if (this.ambientEl) this.ambientEl._retryAfter = 0;
      if (this.bossEl) this.bossEl._retryAfter = 0;
    },
    _tryPlay: function (audio) {
      if (!audio || !audio.paused) return;
      var now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
      if (audio._retryAfter && now < audio._retryAfter) return;
      try {
        var p = audio.play();
        if (p && typeof p.catch === 'function') {
          p.catch(function () { audio._retryAfter = now + 900; });
        }
      } catch (err) {
        audio._retryAfter = now + 900;
      }
    },
    // Отправить текущий трек в плавное затухание (кроссфейд при смене/победе).
    // dur — необязательная длительность именно этого затухания (по умолчанию 1.6 с).
    _retire: function (el, vol, dur) {
      if (!el) return;
      if (el.paused || vol <= 0.001) {
        try { el.pause(); } catch (err) { /* ignore */ }
        return;
      }
      for (var i = 0; i < this.oldEls.length; i++) {
        if (this.oldEls[i].el === el) return;
      }
      this.oldEls.push({ el: el, vol: vol, dur: dur || 1.6 });
    },
    // Боевая тема следующего босса (или текущего, если бой уже идёт).
    _upcomingBossTrack: function () {
      if (game.boss) return this._autoBossTrack();
      var def = BOSSES[game.bossesDefeated % BOSSES.length];
      if (!def) return null;
      for (var i = 0; i < BOSS_TRACKS.length; i++) {
        if (BOSS_TRACKS[i].bossId === def.id) return BOSS_TRACKS[i];
      }
      return null;
    },
    // В последней волне сектора заранее подгружаем тему следующего босса —
    // к затишью она уже готова и стартует ровно в момент начала боя.
    _preloadUpcomingBoss: function () {
      if (!musicActive() || this.preview || adPending || !this.unlocked) return;
      if (state !== 'playing' || game.boss) return;
      var boundaryWave = (game.bossesDefeated + 1) * CFG.sectorWaves;
      if (game.wave !== boundaryWave) return;
      var track = this._upcomingBossTrack();
      if (track) this._ensureBoss(track.id);
    },
    // Затишье перед боссом. Фон плавно гаснет 2.8 с, заканчивая затухание
    // ровно к появлению щита; затем 3.0 с тишины. Боевая тема здесь ещё
    // молчит и только предзагружена: она резко войдёт после щита босса.
    _bossPrelude: function () {
      if (!musicActive() || this.preview || adPending || !this.unlocked) return null;
      if (state !== 'playing') return null;
      var stage = bossMusicTransition();
      if (!stage) return null;
      var track = this._upcomingBossTrack();
      if (!track) return null;
      return {
        targetId: track.id,
        bpm: track.bpm || 120,
        elapsed: stage.elapsed,
        lead: stage.total,
        progress: stage.progress,
        boundaryTime: stage.boundaryTime,
        phase: stage.phase
      };
    },
    // Во время затишья боевая тема только подгружается (paused, volume 0).
    // Фон уходит по equal-power кривой _gain(1-p): длинный мягкий спад без
    // раннего провала, а затем полностью замолкает на три секунды щита.
    _updateBossPrelude: function (prelude) {
      var boss = this._ensureBoss(prelude.targetId);
      if (boss) {
        if (!boss.paused) { try { boss.pause(); } catch (err) { /* ignore */ } }
        try { if (boss.currentTime > 0.001) boss.currentTime = 0; } catch (err) { /* ignore */ }
        try { boss.volume = 0; } catch (err) { /* ignore */ }
      }
      this.volBoss = 0;

      var a = this._ensureAmbient(this._sectorAmbientId());
      if (!a) return;
      if (!this.suspended && prelude.phase === 'fade-out') this._tryPlay(a);
      var p = clamp(prelude.progress, 0, 1);
      // Equal-power fade-out: complements _gain() fade-in, so the dimming is
      // smooth all the way down instead of collapsing in the first half-second.
      var vol = prelude.phase === 'fade-out' ? this._gain(1 - p) : 0;
      this.volAmbient = vol;
      try { a.volume = clamp(vol * musicVolume * this.outputGain, 0, 1); } catch (err) { /* ignore */ }
      if (vol <= 0.001) {
        try { if (!a.paused) a.pause(); } catch (err) { /* ignore */ }
      }
    },
    // Начало резкого входа боевой темы: фон уже должен быть погашен.
    // В штатном сценарии он погашен затишьем и паузой, пока босс в щите;
    // при отладочном forceBoss просто останавливаем его, чтобы не было наложения.
    _startBossEntry: function (track) {
      var el = this._ensureBoss(track.id);
      if (!el) { this.entry = null; return; }
      if (this.ambientEl) {
        try { this.ambientEl.pause(); this.ambientEl.volume = 0; } catch (err) { /* ignore */ }
      }
      this.volAmbient = 0;
      try { el.pause(); } catch (err) { /* ignore */ }
      try { el.currentTime = 0; } catch (err) { /* ignore */ }
      try { el.volume = 0; } catch (err) { /* ignore */ }
      this.volBoss = 0;
      this.entry = { targetId: track.id, duration: BOSS_MUSIC_ENTRY_TIME };
    },
    // Резкий вход боевой темы за 0.32 с по ease-out кривой 1-(1-p)^4:
    // уже к четверти входа громкость звучит почти как полная, но старт
    // остаётся плавным (без щелчка). Прогресс берётся из currentTime
    // аудио, поэтому пауза автоматически замораживает вход.
    _updateBossEntry: function () {
      var entry = this.entry;
      if (!entry) return false;
      var el = this.bossEl;
      if (!el || this.bossId !== entry.targetId) { this.entry = null; return false; }
      if (!this.suspended) this._tryPlay(el);
      if (this.ambientEl) {
        try { this.ambientEl.pause(); this.ambientEl.volume = 0; } catch (err) { /* ignore */ }
      }
      this.volAmbient = 0;

      var cur = 0;
      try { cur = el.currentTime || 0; } catch (err) { cur = 0; }
      var p = clamp(cur / Math.max(0.05, entry.duration || BOSS_MUSIC_ENTRY_TIME), 0, 1);
      var vol = 1 - Math.pow(1 - p, 4);
      this.volBoss = vol;
      try { el.volume = clamp(vol * musicVolume * this.outputGain, 0, 1); } catch (err) { /* ignore */ }
      if (p >= 1) {
        this.volBoss = 1;
        this.entry = null;
      }
      return true;
    },
    // Источник трека — только локальный файл из комплекта игры.
    _audioSources: function (track) {
      var local = track && track.file ? track.file : '';
      return local ? [local] : [];
    },
    // Привязывает к Audio цепочку источников: при ошибке загрузки пробуем
    // следующий адрес (например, hosted VK → зеркало, локальный ПК → файл).
    _bindAudioSources: function (audio, track) {
      var self = this;
      audio._sources = this._audioSources(track);
      audio._sourceIndex = 0;
      audio.addEventListener('error', function () {
        if (!audio._sources || audio._sourceIndex + 1 >= audio._sources.length) return;
        audio._sourceIndex++;
        audio._retryAfter = 0;
        try {
          audio.src = audio._sources[audio._sourceIndex];
          audio.load();
          if (!self.suspended) self._tryPlay(audio);
        } catch (err) { /* ignore */ }
      });
      audio.src = audio._sources[0] || '';
    },
    _ensureAmbient: function (id) {
      var track = this._track(id);
      if (!track || !track.file) return null;
      if (this.ambientEl && this.ambientId === id) return this.ambientEl;
      if (this.ambientEl) {
        this._retire(this.ambientEl, this._gain(this.volAmbient));
        this.ambientEl._retryAfter = 0;
      }
      this.volAmbient = 0;
      this.ambientId = id;
      var a = new Audio();
      a.preload = 'auto';
      a.loop = true;
      a.volume = 0;
      this._bindAudioSources(a, track);
      this.ambientEl = a;
      return a;
    },
    _ensureBoss: function (id) {
      var track = this._bossTrack(id);
      if (!track || !track.file) return null;
      if (this.bossEl && this.bossId === id) return this.bossEl;
      if (this.bossEl) {
        this._retire(this.bossEl, this._gain(this.volBoss));
        this.bossEl._retryAfter = 0;
      }
      this.volBoss = 0;
      this.bossId = id;
      var b = new Audio();
      b.preload = 'auto';
      b.loop = true;
      b.volume = 0;
      this._bindAudioSources(b, track);
      this.bossEl = b;
      return b;
    },
    _fade: function (cur, target, dt, inDur, outDur) {
      if (cur < target) return Math.min(target, cur + dt / Math.max(0.05, inDur));
      if (cur > target) return Math.max(target, cur - dt / Math.max(0.05, outDur));
      return target;
    },
    // Equal-power кривая: при одновременном fade-in/fade-out двух треков
    // (например, фон ↔ босс) сумма их мощностей остаётся постоянной —
    // переход звучит мягче, без провала громкости в середине.
    _gain: function (p) {
      return Math.sin(clamp(p, 0, 1) * Math.PI / 2);
    },
    update: function (dt) {
      if (!dt) dt = 0.016;
      // Локальный промо-дубль: одна фоновая тема «везде», в том числе на боссе.
      var forcedAmbient = (this.forcedAmbientId && this._track(this.forcedAmbientId))
        ? this.forcedAmbientId : '';

      // Реальный босс (не предпросмотр): нужен для exitHold и автопереключений.
      var bossNow = !!game.boss && state !== 'menu' && !adPending && !forcedAmbient;
      // Боевая тема стартует не в момент выезда, а после 3.0 с тишины щита:
      // intro заканчивается, щит взрывается волной — и музыка резко входит.
      var bossFightReady = bossNow && game.boss.intro <= 0;
      if (this._bossWas && !bossNow) this.exitHold = 0.85;
      this._bossWas = bossNow;
      if (this.exitHold > 0) this.exitHold = Math.max(0, this.exitHold - dt);

      // Старые треки (кроссфейд): плавно уводим в тишину.
      for (var oi = this.oldEls.length - 1; oi >= 0; oi--) {
        var old = this.oldEls[oi];
        old.vol = Math.max(0, old.vol - dt / (old.dur || 1.6));
        try { old.el.volume = clamp(old.vol * musicVolume * this.outputGain, 0, 1); } catch (err) { /* ignore */ }
        if (old.vol <= 0.001) {
          try { old.el.pause(); } catch (err) { /* ignore */ }
          this.oldEls.splice(oi, 1);
        }
      }

      // Тема следующего босса подгружается заранее, ещё в последней волне.
      if (!forcedAmbient) this._preloadUpcomingBoss();

      // Затишье перед боссом: фон уже погашен/гаснет, босса ещё нет.
      var prelude = forcedAmbient ? null : this._bossPrelude();
      if (prelude) {
        this._updateBossPrelude(prelude);
        return;
      }

      // Бой начался (щит снят): для этого босса запускаем короткий fade-in
      // темы с нуля. Пока босс выезжает и заряжается в щите, музыка молчит.
      if (bossFightReady && musicActive() && !this.preview && !adPending && this.unlocked) {
        if (this._entryBoss !== game.boss) {
          var autoBoss = this._autoBossTrack();
          if (autoBoss) {
            this._startBossEntry(autoBoss);
            this._entryBoss = game.boss;
          }
        }
        if (this.entry) {
          if (this._updateBossEntry()) return;
        }
      } else if (!bossNow || !musicActive() || this.preview || adPending) {
        this.entry = null;
        this._entryBoss = null;
      }

      var wantAmbientId = null;
      var wantBossId = null;
      if (musicActive()) {
        if (this.preview) {
          if (this.preview.kind === 'ambient') wantAmbientId = this.preview.id;
          else if (this.preview.kind === 'boss') wantBossId = this.preview.id;
        } else if (bossNow) {
          if (bossFightReady) {
            var wantBoss = this._autoBossTrack();
            if (wantBoss) wantBossId = wantBoss.id;
          }
        } else if (this.exitHold <= 0) {
          wantAmbientId = this._sectorAmbientId();
        }
      }
      if (!this.unlocked || this.suspended || adPending) {
        wantAmbientId = null;
        wantBossId = null;
      }

      // Боевая тема (предпросмотр в меню): начинаем загрузку/запуск заранее.
      // Пока трек не готов, не гасим фоновую музыку.
      var bossStartEl = null;
      if (wantBossId) {
        bossStartEl = this._ensureBoss(wantBossId);
        if (bossStartEl) this._tryPlay(bossStartEl);
      }
      var bossReady = !!(bossStartEl && !bossStartEl.paused && bossStartEl.readyState >= 2);
      var ambientTargetId = wantAmbientId;
      if (!ambientTargetId && wantBossId && !bossReady && musicActive()) {
        ambientTargetId = this._sectorAmbientId();
      }

      // Фоновая музыка: мягкое появление 2.6 с, затухание 2.4 с.
      if (ambientTargetId) {
        var a = this._ensureAmbient(ambientTargetId);
        if (a) {
          this._tryPlay(a);
          this.volAmbient = this._fade(this.volAmbient, 1, dt, 2.6, 2.4);
          try { a.volume = clamp(this._gain(this.volAmbient) * musicVolume * this.outputGain, 0, 1); } catch (err) { /* ignore */ }
        }
      } else if (this.ambientEl) {
        this.volAmbient = this._fade(this.volAmbient, 0, dt, 2.6, 2.4);
        try { this.ambientEl.volume = clamp(this._gain(this.volAmbient) * musicVolume * this.outputGain, 0, 1); } catch (err) { /* ignore */ }
        if (this.volAmbient <= 0.001) {
          try { this.ambientEl.pause(); } catch (err) { /* ignore */ }
        }
      }

      // Боевая тема (предпросмотр и обычное состояние после входа): плавный фейд.
      if (wantBossId && bossStartEl) {
        if (bossReady) {
          this.volBoss = this._fade(this.volBoss, 1, dt, 2.4, 2.6);
          try { bossStartEl.volume = clamp(this._gain(this.volBoss) * musicVolume * this.outputGain, 0, 1); } catch (err) { /* ignore */ }
        } else {
          this.volBoss = 0;
          try { bossStartEl.volume = 0; } catch (err) { /* ignore */ }
        }
      } else if (this.bossEl) {
        this.volBoss = this._fade(this.volBoss, 0, dt, 2.4, 2.6);
        try { this.bossEl.volume = clamp(this._gain(this.volBoss) * musicVolume * this.outputGain, 0, 1); } catch (err) { /* ignore */ }
        if (this.volBoss <= 0.001) {
          try { this.bossEl.pause(); } catch (err) { /* ignore */ }
        }
      }
    },
    suspend: function () {
      this.suspended = true;
      if (this.ambientEl) { try { this.ambientEl.pause(); } catch (err) { /* ignore */ } }
      if (this.bossEl) { try { this.bossEl.pause(); } catch (err) { /* ignore */ } }
      for (var i = 0; i < this.oldEls.length; i++) {
        try { this.oldEls[i].el.pause(); } catch (err) { /* ignore */ }
      }
      this.oldEls.length = 0;
    },
    resume: function () {
      this.suspended = false;
    },
    // Клик по карточке: включить предпросмотр, а повторный клик — остановить.
    togglePreview: function (kind, id) {
      if (kind === 'ambient' && !this._track(id)) return null;
      if (kind === 'boss' && !this._bossTrack(id)) return null;
      if (this.preview && this.preview.kind === kind && this.preview.id === id) {
        this.preview = null;
        return null;
      }
      this.preview = { kind: kind, id: id };
      this.unlock();
      if (!musicEnabled) setMusicEnabled(true);
      return this.preview;
    },
    stopPreview: function () {
      this.preview = null;
    },
    info: function () {
      function elInfo(a) {
        if (!a) return null;
        return {
          src: a.src || '',
          paused: !!a.paused,
          volume: Math.round(a.volume * 1000) / 1000,
          currentTime: Math.round((a.currentTime || 0) * 100) / 100,
          readyState: a.readyState,
          error: a.error ? a.error.code : null,
          sourceIndex: a._sourceIndex || 0,
          sources: a._sources ? a._sources.slice() : []
        };
      }
      var autoBoss = this._autoBossTrack();
      var prelude = this._bossPrelude();
      var preludeInfo = null;
      if (prelude) {
        preludeInfo = {
          targetId: prelude.targetId,
          bpm: prelude.bpm,
          phase: prelude.phase,
          elapsed: Math.round(prelude.elapsed * 1000) / 1000,
          total: Math.round(prelude.lead * 1000) / 1000,
          progress: Math.round(prelude.progress * 1000) / 1000,
          remaining: Math.round(Math.max(0, prelude.lead - prelude.elapsed) * 1000) / 1000,
          boundaryTime: Math.round(prelude.boundaryTime * 100) / 100
        };
      }
      var entryInfo = null;
      if (this.entry) {
        var cur = 0;
        try { cur = this.bossEl ? (this.bossEl.currentTime || 0) : 0; } catch (err) { cur = 0; }
        var duration = this.entry.duration || BOSS_MUSIC_ENTRY_TIME;
        entryInfo = {
          targetId: this.entry.targetId,
          duration: Math.round(duration * 1000) / 1000,
          elapsed: Math.round(cur * 1000) / 1000,
          progress: Math.round(clamp(cur / duration, 0, 1) * 1000) / 1000,
          remaining: Math.round(Math.max(0, duration - cur) * 1000) / 1000
        };
      }
      return {
        unlocked: this.unlocked,
        suspended: this.suspended,
        preview: this.preview ? { kind: this.preview.kind, id: this.preview.id } : null,
        autoAmbient: this._sectorAmbientId(),
        autoBoss: autoBoss ? autoBoss.id : null,
        enabled: musicEnabled,
        active: musicActive(),
        mutedByPlatform: sdkMusicMuted,
        volume: musicVolume,
        outputGain: this.outputGain,
        forcedAmbient: this.forcedAmbientId,
        bossId: this.bossId,
        oldTracks: this.oldEls.length,
        exitHold: Math.round(this.exitHold * 100) / 100,
        prelude: preludeInfo,
        entry: entryInfo,
        ambient: elInfo(this.ambientEl),
        boss: elInfo(this.bossEl)
      };
    }
  };

  function setSoundEnabled(v) {
    soundEnabled = !!v;
    try { localStorage.setItem(SOUND_KEY, soundEnabled ? '1' : '0'); } catch (err) { /* ignore */ }
    if (Platform && typeof Platform.setSfxEnabled === 'function') Platform.setSfxEnabled(soundEnabled);
    Sound._applyGain();
    updateSoundUi();
  }

  function setSfxVolume(v) {
    sfxVolume = clamp(Number(v) || 0, 0, 1);
    try { localStorage.setItem(SFX_VOLUME_KEY, String(sfxVolume)); } catch (err) { /* ignore */ }
    Sound._applyGain();
    updateSoundUi();
  }

  function setMusicEnabled(v) {
    musicEnabled = !!v;
    if (!musicEnabled) Music.stopPreview();
    try { localStorage.setItem(MUSIC_ON_KEY, musicEnabled ? '1' : '0'); } catch (err) { /* ignore */ }
    if (Platform && typeof Platform.setMusicEnabled === 'function') Platform.setMusicEnabled(musicEnabled);
    updateSoundUi();
  }

  // Единая точка применения временных запретов платформы. Пользовательские
  // soundEnabled/musicEnabled остаются нетронутыми: после рекламы вернётся
  // именно выбор игрока, а не безусловное включение.
  function applyPlatformSoundState(state) {
    var all = !!(state && state.all);
    sdkSfxMuted = all || !!(state && state.sfx);
    sdkMusicMuted = all || !!(state && state.music);
    if (sdkSfxMuted && Sound && typeof Sound.beamOff === 'function') Sound.beamOff(0.03);
    if (Sound && typeof Sound._applyGain === 'function') Sound._applyGain();
    if (typeof uiReady !== 'undefined' && uiReady) updateSoundUi();
    if (Music && typeof Music.update === 'function') Music.update(0.016);
  }

  function setMusicVolume(v) {
    musicVolume = clamp(Number(v) || 0, 0, 1);
    try { localStorage.setItem(MUSIC_VOLUME_KEY, String(musicVolume)); } catch (err) { /* ignore */ }
    updateSoundUi();
  }

  function buildSoundTracks() {
    if (!el.soundTracks) return;
    while (el.soundTracks.firstChild) el.soundTracks.removeChild(el.soundTracks.firstChild);
    soundTrackEls = {};
    for (var s = 0; s < SECTOR_MUSIC.length; s++) {
      var track = Music._track(SECTOR_MUSIC[s]);
      if (!track) continue;
      (function (track, sectorIndex) {
        var card = document.createElement('button');
        card.type = 'button';
        card.className = 'sound-track';
        card.setAttribute('data-music', track.id);
        card.setAttribute('data-preview-kind', 'ambient');
        card.setAttribute('data-sector', String(sectorIndex + 1));
        card.setAttribute('aria-pressed', 'false');

        var slot = document.createElement('span');
        slot.className = 'sound-track-slot';
        slot.textContent = tr('music.slotSector', { n: sectorIndex + 1 });
        card.appendChild(slot);

        var head = document.createElement('span');
        head.className = 'sound-track-head';
        var title = document.createElement('b');
        title.className = 'sound-track-title';
        title.textContent = track.title;
        var mark = document.createElement('span');
        mark.className = 'sound-track-mark';
        mark.textContent = '▶';
        mark.setAttribute('aria-hidden', 'true');
        head.appendChild(title);
        head.appendChild(mark);
        card.appendChild(head);

        var sub = document.createElement('span');
        sub.className = 'sound-track-sub';
        sub.textContent = track.subtitle;
        card.appendChild(sub);

        var credit = document.createElement('span');
        credit.className = 'sound-track-credit';
        credit.textContent = track.author ? (track.author + ' · ' + track.license) : tr('music.noMusic');
        card.appendChild(credit);

        card.addEventListener('click', function () {
          toggleMusicPreview('ambient', track.id);
        });
        el.soundTracks.appendChild(card);
        soundTrackEls[track.id] = { card: card, mark: mark };
      })(track, s);
    }
  }

  function buildBossTracks() {
    if (!el.bossTracks) return;
    while (el.bossTracks.firstChild) el.bossTracks.removeChild(el.bossTracks.firstChild);
    bossTrackEls = {};
    for (var i = 0; i < BOSS_TRACKS.length; i++) {
      (function (track, index) {
        var bossDef = BOSSES[index] || null;
        var card = document.createElement('button');
        card.type = 'button';
        card.className = 'sound-track sound-track--boss';
        card.setAttribute('data-boss', track.id);
        card.setAttribute('data-preview-kind', 'boss');
        card.setAttribute('data-boss-index', String(index + 1));
        card.setAttribute('aria-pressed', 'false');

        var slot = document.createElement('span');
        slot.className = 'sound-track-slot';
        slot.textContent = tr('music.slotBoss', { n: index + 1, name: bossDef ? bossDef.name : '' });
        card.appendChild(slot);

        var head = document.createElement('span');
        head.className = 'sound-track-head';
        var title = document.createElement('b');
        title.className = 'sound-track-title';
        title.textContent = track.title;
        var mark = document.createElement('span');
        mark.className = 'sound-track-mark';
        mark.textContent = '▶';
        mark.setAttribute('aria-hidden', 'true');
        head.appendChild(title);
        head.appendChild(mark);
        card.appendChild(head);

        var sub = document.createElement('span');
        sub.className = 'sound-track-sub';
        sub.textContent = track.subtitle;
        card.appendChild(sub);

        var credit = document.createElement('span');
        credit.className = 'sound-track-credit';
        credit.textContent = track.author + ' · ' + track.license;
        card.appendChild(credit);

        card.addEventListener('click', function () {
          toggleMusicPreview('boss', track.id);
        });
        el.bossTracks.appendChild(card);
        bossTrackEls[track.id] = { card: card, mark: mark };
      })(BOSS_TRACKS[i], i);
    }
  }

  function toggleMusicPreview(kind, id) {
    Sound.unlock();
    Sound.ui();
    Music.unlock();
    Music.togglePreview(kind, id);
    updateSoundUi();
    Music.update(0.016);
  }

  function updateSoundUi() {
    if (el.btnSfxToggle) {
      el.btnSfxToggle.textContent = tr(soundEnabled ? 'sound.on' : 'sound.off');
      el.btnSfxToggle.setAttribute('aria-pressed', soundEnabled ? 'true' : 'false');
      el.btnSfxToggle.classList.toggle('is-off', !soundEnabled);
      el.btnSfxToggle.classList.toggle('is-on', soundEnabled);
    }
    if (el.btnMusicToggle) {
      el.btnMusicToggle.textContent = tr(musicEnabled ? 'sound.on' : 'sound.off');
      el.btnMusicToggle.setAttribute('aria-pressed', musicEnabled ? 'true' : 'false');
      el.btnMusicToggle.classList.toggle('is-off', !musicEnabled);
      el.btnMusicToggle.classList.toggle('is-on', musicEnabled);
    }
    if (el.musicVolume) el.musicVolume.value = String(Math.round(musicVolume * 100));
    if (el.musicVolumeLabel) el.musicVolumeLabel.textContent = Math.round(musicVolume * 100) + '%';
    if (el.sfxVolume) el.sfxVolume.value = String(Math.round(sfxVolume * 100));
    if (el.sfxVolumeLabel) el.sfxVolumeLabel.textContent = Math.round(sfxVolume * 100) + '%';
    var pv = Music.preview;
    for (var id in soundTrackEls) {
      if (!Object.prototype.hasOwnProperty.call(soundTrackEls, id)) continue;
      var entry = soundTrackEls[id];
      var active = !!(pv && pv.kind === 'ambient' && pv.id === id);
      entry.card.classList.toggle('previewing', active);
      entry.card.setAttribute('aria-pressed', active ? 'true' : 'false');
      if (entry.mark) entry.mark.textContent = active ? '♪' : '▶';
    }
    for (var bid in bossTrackEls) {
      if (!Object.prototype.hasOwnProperty.call(bossTrackEls, bid)) continue;
      var bentry = bossTrackEls[bid];
      var bactive = !!(pv && pv.kind === 'boss' && pv.id === bid);
      bentry.card.classList.toggle('previewing', bactive);
      bentry.card.setAttribute('aria-pressed', bactive ? 'true' : 'false');
      if (bentry.mark) bentry.mark.textContent = bactive ? '♪' : '▶';
    }
    if (el.soundLabel) el.soundLabel.textContent = tr('menu.sound');
    if (el.soundLabelPause) el.soundLabelPause.textContent = tr('menu.sound');
  }

  /* ----------------------------------------------------------------------
   * Рейтинг игроков: онлайн-лидерборд Яндекс Игр + локальный топ-20
   * -------------------------------------------------------------------- */

  function ratingEntries(limit) {
    var n = Math.max(1, Math.min(RATING_MAX, limit || RATING_MAX));
    if (ratingSource === 'online' && onlineRatings) {
      var out = [];
      for (var i = 0; i < onlineRatings.length && out.length < n; i++) {
        var e = onlineRatings[i];
        if (!e) continue;
        var rank = Math.floor(Number(e.rank));
        if (!Number.isFinite(rank) || rank <= 0) rank = i + 1;
        out.push({ rank: rank, name: e.name || tr('rating.player'), score: Math.floor(Number(e.score) || 0) });
      }
      return out;
    }
    var local = [];
    for (var j = 0; j < localRatings.length && local.length < n; j++) {
      local.push({ rank: j + 1, name: tr('rating.you'), score: localRatings[j].score });
    }
    return local;
  }

  function renderRatingList(listEl, entries) {
    if (!listEl) return;
    while (listEl.firstChild) listEl.removeChild(listEl.firstChild);
    if (!entries.length) {
      var empty = document.createElement('li');
      empty.className = 'rating-empty';
      if (ratingLoading) empty.textContent = tr('rating.loadingList');
      else if (ratingSource === 'online') empty.textContent = tr('rating.emptyOnline');
      else empty.textContent = tr('rating.emptyLocal');
      listEl.appendChild(empty);
      return;
    }
    for (var i = 0; i < entries.length; i++) {
      var item = entries[i];
      var li = document.createElement('li');
      li.className = 'rating-item' + (item.rank <= 3 ? ' rating-item--top' : '');
      var rank = document.createElement('span');
      rank.className = 'rating-rank';
      rank.textContent = String(item.rank);
      rank.setAttribute('aria-hidden', 'true');
      var name = document.createElement('span');
      name.className = 'rating-name';
      name.textContent = item.name;
      name.title = item.name;
      var score = document.createElement('b');
      score.className = 'rating-score';
      score.textContent = formatInt(item.score);
      li.appendChild(rank);
      li.appendChild(name);
      li.appendChild(score);
      li.setAttribute('aria-label', tr('rating.itemAria', { rank: item.rank, name: item.name, score: formatInt(item.score) }));
      listEl.appendChild(li);
    }
  }

  function renderMenuRating() {
    if (el.menuRatingSource) {
      el.menuRatingSource.textContent = ratingSource === 'online'
        ? tr('rating.online')
        : (ratingLoading ? tr('rating.loading') : tr('rating.local'));
    }
    renderRatingList(el.menuRatingList, ratingEntries(5));
  }

  function renderOverRating() {
    if (el.overRatingSource) {
      el.overRatingSource.textContent = ratingSource === 'online'
        ? tr('rating.online')
        : (ratingLoading ? tr('rating.loading') : tr('rating.local'));
    }
    renderRatingList(el.overRatingList, ratingEntries(RATING_MAX));

    if (el.overRatingCurrent) {
      var line = tr('rating.yourScore', { score: formatInt(game.score) });
      if (!runRatingFinalized) {
        line += game.score > 0
          ? tr('rating.willCount')
          : tr('rating.noResult');
      } else if (ratingSource === 'online' && game.score > 0 && ratingLastSubmit === null) {
        line += tr('rating.submitting');
      } else if (ratingSource === 'online' && ratingLastSubmit && !ratingLastSubmit.ok) {
        line += tr('rating.notSubmitted');
      } else if (game.score > 0) {
        line += tr('rating.counted');
      } else {
        line += tr('rating.noResult');
      }
      el.overRatingCurrent.textContent = line;
    }

    if (el.btnRatingAuth) {
      var needAuth = ratingSource === 'online' && ratingAuth.authAvailable &&
        !ratingAuth.authorized && !ratingAuth.busy;
      el.btnRatingAuth.classList.toggle('hidden', !needAuth);
      el.btnRatingAuth.disabled = ratingAuth.busy;
      if (needAuth || ratingAuth.busy) {
        var willSend = runRatingFinalized && ratingPendingScore > 0;
        el.btnRatingAuth.textContent = ratingAuth.busy
          ? tr('rating.signingIn')
          : tr(willSend ? 'rating.signInAndSubmit' : 'rating.signIn');
      }
    }

    if (el.overRatingNote) {
      var note = ratingSource === 'online'
        ? tr('rating.noteOnline')
        : (ratingLoading ? tr('rating.noteLoading') : tr('rating.noteLocal'));
      if (ratingSource === 'online' && ratingAuth.authAvailable && !ratingAuth.authorized) {
        note += tr('rating.noteSignIn');
      } else if (ratingSource === 'online' && ratingLastSubmit && !ratingLastSubmit.ok) {
        note += tr('rating.noteNotSubmitted');
      }
      el.overRatingNote.textContent = note;
    }
  }

  function refreshRatingAuth() {
    if (!Platform || Platform.available !== true || typeof Platform.getAuthState !== 'function') return;
    Promise.resolve()
      .then(function () { return Platform.getAuthState(); })
      .then(function (st) {
        ratingAuth.known = !!(st && st.ok);
        ratingAuth.authorized = !!(st && st.authorized);
        ratingAuth.authAvailable = !!(st && st.authAvailable);
        renderRating();
      }, function () { /* остаёмся в локальном режиме */ });
  }

  function submitRatingScore(score, extra) {
    if (!(score > 0) || !Platform || Platform.available !== true ||
        typeof Platform.submitLeaderboardScore !== 'function') {
      renderRating();
      return;
    }
    Promise.resolve()
      .then(function () { return Platform.submitLeaderboardScore(score, extra); })
      .then(function (res) {
        ratingLastSubmit = res || { ok: false, reason: 'error' };
        if (ratingLastSubmit.ok) refreshRating(true);
        renderRating();
      }, function () {
        ratingLastSubmit = { ok: false, reason: 'error' };
        renderRating();
      });
  }

  function requestRatingAuth() {
    if (ratingAuth.busy) return;
    if (!Platform || Platform.available !== true ||
        typeof Platform.requestAuth !== 'function') {
      showToast(tr('toast.loginUnavailable'), 2000);
      return;
    }
    ratingAuth.busy = true;
    renderRating();
    Promise.resolve()
      .then(function () { return Platform.requestAuth(); })
      .then(function (res) {
        ratingAuth.busy = false;
        if (res && res.authorized) {
          ratingAuth.known = true;
          ratingAuth.authorized = true;
          ratingAuth.authAvailable = true;
          var pending = runRatingFinalized && ratingPendingScore > 0 &&
            (!ratingLastSubmit || !ratingLastSubmit.ok);
          if (pending) {
            ratingLastSubmit = null;
            submitRatingScore(ratingPendingScore, ratingPendingExtra);
          } else {
            refreshRating(true);
          }
          syncCloudAfterAuth();
          renderRating();
        } else {
          ratingAuth.known = true;
          ratingAuth.authorized = false;
          showToast(tr('toast.loginFailed'), 2000);
          renderRating();
        }
      }, function () {
        ratingAuth.busy = false;
        showToast(tr('toast.loginFailed'), 2000);
        renderRating();
      });
  }

  function renderRating() {
    renderMenuRating();
    renderOverRating();
  }

  function refreshRating(force) {
    if (!Platform || Platform.available !== true) return;
    if (ratingLoading) {
      if (force) ratingForcePending = true;
      return;
    }
    var now = Date.now();
    if (!force && (ratingRemoteFailed || (now - ratingLastFetchAt) < 25000)) return;
    if (force) ratingRemoteFailed = false;
    ratingLoading = true;
    renderRating();

    Promise.resolve()
      .then(function () { return Platform.getLeaderboardTop(RATING_MAX); })
      .then(function (res) {
        ratingLoading = false;
        ratingLastFetchAt = Date.now();
        if (res && res.ok) {
          onlineRatings = Array.isArray(res.entries) ? res.entries : [];
          ratingSource = 'online';
          ratingRemoteFailed = false;
          refreshRatingAuth();
        } else {
          if (!(ratingSource === 'online' && onlineRatings && onlineRatings.length)) {
            onlineRatings = null;
            ratingSource = 'local';
          }
          ratingRemoteFailed = true;
        }
        renderRating();
        if (ratingForcePending) { ratingForcePending = false; refreshRating(true); }
      }, function () {
        ratingLoading = false;
        ratingLastFetchAt = Date.now();
        if (!(ratingSource === 'online' && onlineRatings && onlineRatings.length)) {
          onlineRatings = null;
          ratingSource = 'local';
        }
        ratingRemoteFailed = true;
        renderRating();
        if (ratingForcePending) { ratingForcePending = false; refreshRating(true); }
      });
  }

  // Забег завершён окончательно (возрождение недоступно или игрок ушёл с экрана итогов):
  // сохраняем локальный результат и отправляем его в онлайн-лидерборд, если он доступен.
  function finalizeRunRating() {
    if (runRatingFinalized) return;
    runRatingFinalized = true;
    var score = Math.max(0, Math.floor(Number(game.score) || 0));
    ratingLastSubmit = null;
    ratingPendingScore = score;
    ratingPendingExtra = JSON.stringify({
      sector: game.sector + 1,
      bosses: game.bossesDefeated
    });
    if (score > 0) {
      addLocalRating(score, game.sector, game.bossesDefeated);
      renderRating();
      if (Platform && Platform.available === true) {
        if (ratingAuth.known && !ratingAuth.authorized) {
          ratingLastSubmit = { ok: false, reason: 'unauthorized' };
          renderRating();
        } else {
          ratingLastSubmit = null;
          submitRatingScore(score, ratingPendingExtra);
        }
      }
      refreshRating(false);
    } else {
      renderRating();
    }
  }

  /* ======================================================================
   * HUD
   * ==================================================================== */

  function comboMultiplier() {
    return Math.min(CFG.maxMultiplier, 1 + Math.floor(game.combo / CFG.comboCells));
  }

  function initEffectChips() {
    if (!el.effects) return;
    for (var i = 0; i < POWERUP_ORDER.length; i++) {
      var type = POWERUP_ORDER[i];
      var def = POWERUPS[type];
      var chip = document.createElement('span');
      chip.className = 'effect-chip hidden';
      chip.setAttribute('data-effect', type);
      chip.style.setProperty('--c', def.color);
      var label = document.createElement('span');
      label.textContent = def.short;
      var time = document.createElement('b');
      time.textContent = '';
      chip.appendChild(label);
      chip.appendChild(time);
      el.effects.appendChild(chip);
      effectEls[type] = { chip: chip, time: time };
    }
  }

  function updateHud(force) {
    renderLabHud(force);
    if (force) {
      hudCache.score = null;
      hudCache.best = null;
      hudCache.bestSector = null;
      hudCache.combo = null;
      hudCache.energy = null;
      hudCache.shieldCost = null;
      hudCache.shieldReady = null;
      hudCache.wave = null;
      hudCache.sector = null;
      hudCache.bossActive = null;
      hudCache.bossName = null;
      hudCache.bossHp = null;
      for (var fi = 0; fi < POWERUP_ORDER.length; fi++) hudCache['eff_' + POWERUP_ORDER[fi]] = null;
    }


    if (hudCache.score !== game.score) {
      el.score.textContent = formatInt(game.score);
      hudCache.score = game.score;
    }

    if (hudCache.best !== best) {
      el.best.textContent = formatInt(best);
      el.menuBest.textContent = formatInt(best);
      hudCache.best = best;
    }

    if (hudCache.bestSector !== bestSector) {
      if (el.menuBestSector) el.menuBestSector.textContent = formatInt(bestSector + 1);
      hudCache.bestSector = bestSector;
    }

    // Индикатор сектора и босса в верхнем HUD
    if (hudCache.sector !== game.sector) {
      if (el.hudSector) {
        var sectorTheme = BG_THEMES[((game.sector % BG_THEMES.length) + BG_THEMES.length) % BG_THEMES.length] || BG_THEMES[0];
      el.hudSector.textContent = tr('hud.sectorLine', { n: game.sector + 1, name: sectorTheme.name });
      }
      hudCache.sector = game.sector;
    }
    // HP-бар может быть виден ещё до появления босса: он плавно появляется
    // в фазе 'bar', а затем босс выезжает уже под этим баром.
    var bossView = bossBarView();
    var bossOn = !!bossView;
    if (hudCache.bossActive !== bossOn) {
      if (el.bossBar) el.bossBar.classList.toggle('hidden', !bossOn);
      if (el.hudCenter) el.hudCenter.classList.toggle('boss-active', bossOn);
      hudCache.bossActive = bossOn;
      if (!bossOn) { hudCache.bossName = null; hudCache.bossHp = null; }
    }
    if (bossView) {
      if (el.bossName && hudCache.bossName !== bossView.name) {
        el.bossName.textContent = bossView.name;
        hudCache.bossName = bossView.name;
      }
      var bossPct = clamp(bossView.hp / Math.max(1, bossView.maxHp), 0, 1);
      if (el.bossHpFill && hudCache.bossHp !== bossPct) {
        el.bossHpFill.style.width = (bossPct * 100).toFixed(1) + '%';
        hudCache.bossHp = bossPct;
      }
    }

    var mult = comboMultiplier();
    if (hudCache.combo !== mult) {
      el.combo.textContent = '×' + mult;
      el.combo.classList.toggle('hidden', mult <= 1);
      if (mult > 1) {
        el.combo.classList.remove('pop');
        void el.combo.offsetWidth;
        el.combo.classList.add('pop');
      }
      hudCache.combo = mult;
    }

    var need = shieldNeed();
    if (hudCache.energy !== game.energy || hudCache.shieldCost !== need) {
      for (var i = 0; i < el.pips.length; i++) {
        el.pips[i].classList.toggle('hidden', i >= need);
        el.pips[i].classList.toggle('on', i < Math.min(game.energy, need));
      }
      hudCache.energy = game.energy;
      hudCache.shieldCost = need;
    }

    var ready = state === 'playing' && !adPending && game.energy >= need;
    if (hudCache.shieldReady !== ready) {
      el.btnShield.disabled = !ready;
      el.btnShield.classList.toggle('ready', ready);
      hudCache.shieldReady = ready;
    }
    if (el.btnDash) {
      var dashVisible = labIs('scout') && labLv('sc_dash') > 0;
      el.btnDash.classList.toggle('hidden', !dashVisible);
      if (dashVisible) {
        var dashReady = state === 'playing' && !adPending && game.dashCD <= 0 && game.dashTime <= 0;
        el.btnDash.disabled = !dashReady;
        el.btnDash.classList.toggle('ready', dashReady);
        if (el.dashLabel) el.dashLabel.textContent = dashReady ? (I18N.getLanguage() === 'en' ? 'Dash' : 'Рывок') : (Math.max(0, game.dashCD).toFixed(1) + ' с');
      }
    }

    // Волна и прогресс до следующей
    if (hudCache.wave !== game.wave) {
      if (el.hudWave) el.hudWave.textContent = game.wave;
      hudCache.wave = game.wave;
    }
    if (el.waveFill) {
      var waveProgress = (game.time % CFG.waveSeconds) / CFG.waveSeconds;
      el.waveFill.style.width = (clamp(waveProgress, 0, 1) * 100).toFixed(1) + '%';
    }

    // Активные временные бонусы (чипы с секундами)
    for (var t = 0; t < POWERUP_ORDER.length; t++) {
      var type = POWERUP_ORDER[t];
      var entry = effectEls[type];
      if (!entry) continue;
      var remaining = game.effects[type] > 0 ? Math.ceil(game.effects[type]) : 0;
      var cacheKey = 'eff_' + type;
      if (hudCache[cacheKey] !== remaining) {
        entry.chip.classList.toggle('hidden', remaining <= 0);
      entry.time.textContent = remaining > 0 ? tr('unit.secShort', { n: remaining }) : '';
        hudCache[cacheKey] = remaining;
      }
    }
  }

  /* ======================================================================
   * Экран «Корабли»
   * ==================================================================== */

  function drawShipPreview(canvas, def) {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var cssW = 220;
    var cssH = 140;
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    var c = canvas.getContext('2d');
    if (!c) return;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, cssW, cssH);

    var bg = c.createRadialGradient(cssW / 2, cssH / 2, 4, cssW / 2, cssH / 2, 92);
    bg.addColorStop(0, 'rgba(140, 160, 255, 0.18)');
    bg.addColorStop(1, 'rgba(0, 0, 0, 0)');
    c.fillStyle = bg;
    c.fillRect(0, 0, cssW, cssH);

    c.save();
    c.translate(cssW / 2, cssH / 2 + 8);
    drawShipModel(c, def, 1.5, 1.25);
    if (def.drone) {
      var droneCount = def.droneCount || 1;
      for (var dk = 0; dk < droneCount; dk++) {
        c.save();
        c.translate(dk === 0 ? 58 : -58, dk === 0 ? -30 : -18);
        drawDroneModel(c, 1.1, 1.25 + dk * 0.7);
        c.restore();
      }
    }
    c.restore();
  }

  // Крупная кнопка-витрина корабля в меню: текущий корабль, счётчик открытых
  // и подсказка, в каком секторе откроется следующий.
  function updateMenuShipButton() {
    var unlockedCount = 0;
    var next = null;
    for (var i = 0; i < SHIPS.length; i++) {
      if (isShipUnlocked(i)) unlockedCount += 1;
      else if (!next && SHIPS[i].unlockSector > 0) next = SHIPS[i];
    }
    if (el.menuShipName) el.menuShipName.textContent = activeShip().name;
    if (el.menuShipCount) el.menuShipCount.textContent = unlockedCount + ' / ' + SHIPS.length;
    if (el.menuShipHint) {
      el.menuShipHint.textContent = next
        ? tr('menu.nextShip', { name: next.name, sector: next.unlockSector + 1 })
        : tr('menu.allShips');
    }
    if (el.menuShipPreview) drawShipPreview(el.menuShipPreview, activeShip());
  }

  function buildShipCards() {
    if (!el.shipGrid) return;
    while (el.shipGrid.firstChild) el.shipGrid.removeChild(el.shipGrid.firstChild);
    shipCards = [];

    for (var i = 0; i < SHIPS.length; i++) {
      (function (index) {
        var def = SHIPS[index];
        var card = document.createElement('button');
        card.type = 'button';
        card.className = 'ship-card';
        card.setAttribute('data-ship', String(index));
        card.setAttribute('aria-label', def.name + ' — ' + def.perk);

        var preview = document.createElement('canvas');
        preview.className = 'ship-preview';
        card.appendChild(preview);

        var nameEl = document.createElement('span');
        nameEl.className = 'ship-name';
        nameEl.textContent = def.name;
        card.appendChild(nameEl);

        var perkEl = document.createElement('span');
        perkEl.className = 'ship-perk';
        perkEl.textContent = def.perk;
        card.appendChild(perkEl);

        var statusEl = document.createElement('span');
        statusEl.className = 'ship-status';
        card.appendChild(statusEl);

        var progress = document.createElement('span');
        progress.className = 'ship-progress';
        var fill = document.createElement('i');
        progress.appendChild(fill);
        card.appendChild(progress);

        card.addEventListener('click', function () { chooseShip(index); });
        el.shipGrid.appendChild(card);
        shipCards.push({ card: card, canvas: preview, status: statusEl, fill: fill });
        drawShipPreview(preview, def);
      })(i);
    }
  }

  function refreshShipCards() {
    if (!shipCards.length) return;
    for (var i = 0; i < shipCards.length; i++) {
      var entry = shipCards[i];
      var def = SHIPS[i];
      var unlocked = isShipUnlocked(i);
      var selected = game.shipIndex === i;

      entry.card.classList.toggle('locked', !unlocked);
      entry.card.classList.toggle('selected', selected);
      entry.card.disabled = !unlocked;
      entry.card.setAttribute('aria-pressed', selected ? 'true' : 'false');

      if (selected) {
        entry.status.textContent = tr('ship.status.selected');
        entry.fill.style.width = '100%';
      } else if (unlocked) {
        entry.status.textContent = tr('ship.status.unlocked');
        entry.fill.style.width = '100%';
      } else {
        entry.status.textContent = tr('ship.status.locked', { sector: def.unlockSector + 1 });
        var pct = clamp(bestSector / Math.max(1, def.unlockSector), 0, 1);
        entry.fill.style.width = Math.round(pct * 100) + '%';
      }
    }
    updateMenuShipButton();
  }

  function chooseShip(index) {
    if (state !== 'menu') return;
    if (!SHIPS[index] || !isShipUnlocked(index)) return;
    if (game.shipIndex === index) {
      Sound.ui();
      return;
    }
    game.shipIndex = index;
    saveSelectedShipId(SHIPS[index].id);
    Sound.ui();
    refreshShipCards();
    updateHud(true);
  }

  function isShipsScreenOpen() {
    return !!el.ships && !el.ships.classList.contains('hidden');
  }

  function openShipsScreen() {
    if (state !== 'menu' || isShipsScreenOpen()) return;
    Sound.ui();
    syncShipProgress();
    refreshShipCards();
    el.menu.classList.add('hidden');
    el.ships.classList.remove('hidden');
  }

  function closeShipsScreen() {
    if (!isShipsScreenOpen()) return;
    Sound.ui();
    el.ships.classList.add('hidden');
    el.menu.classList.remove('hidden');
    refreshShipCards();
  }

  function initShips() {
    unlockedShips = loadUnlockedShips();
    syncShipProgress();
    game.shipIndex = resolveSelectedShipIndex();
    buildShipCards();
    refreshShipCards();
  }

  /* ----------------------------------------------------------------------
   * Экран «Звук и музыка»
   * -------------------------------------------------------------------- */

  var soundReturnScreen = 'menu';

  function isSoundScreenOpen() {
    return !!el.soundScreen && !el.soundScreen.classList.contains('hidden');
  }

  function openSoundScreen() {
    if (isSoundScreenOpen()) return;
    if (state === 'menu' && !isShipsScreenOpen()) {
      soundReturnScreen = 'menu';
      el.menu.classList.add('hidden');
    } else if (state === 'paused' && !el.pause.classList.contains('hidden')) {
      soundReturnScreen = 'pause';
      el.pause.classList.add('hidden');
    } else {
      return;
    }
    Music.unlock();
    updateSoundUi();
    el.soundScreen.classList.remove('hidden');
    Sound.ui();
    Music.update(0.016);
  }

  function closeSoundScreen() {
    if (!isSoundScreenOpen()) return;
    Music.stopPreview();
    el.soundScreen.classList.add('hidden');
    if (soundReturnScreen === 'pause' && state === 'paused') {
      el.pause.classList.remove('hidden');
    } else if (state === 'menu') {
      el.menu.classList.remove('hidden');
    }
    updateSoundUi();
    Sound.ui();
    Music.update(0.016);
  }

  /* ----------------------------------------------------------------------
   * Подтверждение сброса прогресса
   * -------------------------------------------------------------------- */

  function isResetConfirmOpen() {
    return !!el.resetConfirm && !el.resetConfirm.classList.contains('hidden');
  }

  function openResetConfirm() {
    if (state !== 'menu' || isResetConfirmOpen() || isShipsScreenOpen() || isSoundScreenOpen()) return;
    Sound.ui();
    el.menu.classList.add('hidden');
    el.resetConfirm.classList.remove('hidden');
  }

  function closeResetConfirm() {
    if (!isResetConfirmOpen()) return;
    el.resetConfirm.classList.add('hidden');
    if (state === 'menu') el.menu.classList.remove('hidden');
    Sound.ui();
  }

  function confirmResetProgress() {
    if (!isResetConfirmOpen()) return;
    el.resetConfirm.classList.add('hidden');
    Sound.ui();
    resetAllProgress();
    if (state === 'menu') el.menu.classList.remove('hidden');
  }

  /* ======================================================================
   * Тост
   * ==================================================================== */

  var toastTimer = 0;
  var toastHideTimer = 0;

  function showToast(text, ms) {
    clearTimeout(toastTimer);
    clearTimeout(toastHideTimer);
    el.toast.textContent = text;
    el.toast.classList.remove('hidden');
    el.toast.classList.remove('show');
    void el.toast.offsetWidth;
    el.toast.classList.add('show');
    toastTimer = setTimeout(function () {
      el.toast.classList.remove('show');
      toastHideTimer = setTimeout(function () {
        el.toast.classList.add('hidden');
      }, 220);
    }, ms || 1600);
  }

  /* ======================================================================
   * Карточка награды: новый корабль (слева внизу, 5 секунд)
   * ==================================================================== */

  var rewardQueue = [];
  var rewardVisible = false;
  var rewardTimer = 0;
  var rewardFadeTimer = 0;

  function clearShipRewards() {
    clearTimeout(rewardTimer);
    clearTimeout(rewardFadeTimer);
    rewardQueue.length = 0;
    rewardVisible = false;
    if (el.shipReward) {
      el.shipReward.classList.remove('show');
      el.shipReward.classList.add('hidden');
    }
  }

  function displayNextShipReward() {
    if (!el.shipReward || !rewardQueue.length) { rewardVisible = false; return; }
    rewardVisible = true;
    var item = rewardQueue.shift();
    var def = item.def;
    if (el.shipRewardName) el.shipRewardName.textContent = def.name;
    if (el.shipRewardPerk) el.shipRewardPerk.textContent = def.perk;
    if (el.shipRewardContext) el.shipRewardContext.textContent = item.context || '';
    if (el.shipRewardPreview) drawShipPreview(el.shipRewardPreview, def);

    el.shipReward.classList.remove('hidden');
    el.shipReward.classList.remove('show');
    void el.shipReward.offsetWidth;
    el.shipReward.classList.add('show');

    clearTimeout(rewardTimer);
    clearTimeout(rewardFadeTimer);
    rewardTimer = setTimeout(function () {
      if (!el.shipReward) return;
      el.shipReward.classList.remove('show');
      rewardFadeTimer = setTimeout(function () {
        if (el.shipReward) el.shipReward.classList.add('hidden');
        rewardVisible = false;
        if (rewardQueue.length) displayNextShipReward();
      }, 320);
    }, 5000);
  }

  function showShipReward(def, context) {
    if (!el.shipReward) return;
    rewardQueue.push({ def: def, context: context });
    if (!rewardVisible) displayNextShipReward();
  }

  /* ======================================================================
   * Параллакс-фон и звёзды
   * ==================================================================== */

  function resize() {
    var hadLayout = H > 1;
    var oldMinY = shipMinY();
    var oldMaxY = shipMaxY();
    var oldShipY = game.ship.y;
    var oldTargetY = input.targetY;

    W = Math.max(1, window.innerWidth);
    H = Math.max(1, window.innerHeight);

    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var maxPixels = 3.2e6;
    if (W * H * dpr * dpr > maxPixels) {
      // Ограничиваем число пикселей канваса даже на очень больших экранах
      // (4K и т.п.): при необходимости рендерим с дробным DPR < 1.
      dpr = Math.max(0.5, Math.sqrt(maxPixels / (W * H)));
    }
    DPR = dpr;

    canvas.width = Math.max(1, Math.round(W * DPR));
    canvas.height = Math.max(1, Math.round(H * DPR));
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);

    var oldU = U;
    U = clamp(Math.min(W, H) / 720, 0.72, 1.35);

    // При смене ориентации/размера окна масштабируем уже созданные объекты,
    // чтобы их размеры соответствовали новому масштабу U.
    var ratio = U / oldU;
    if (ratio !== 1) {
      for (var ai = 0; ai < game.asteroids.length; ai++) {
        var ast = game.asteroids[ai];
        ast.r *= ratio;
        for (var pi = 0; pi < ast.pts.length; pi++) {
          ast.pts[pi].x *= ratio;
          ast.pts[pi].y *= ratio;
        }
        for (var ci = 0; ci < ast.craters.length; ci++) {
          ast.craters[ci].x *= ratio;
          ast.craters[ci].y *= ratio;
          ast.craters[ci].r *= ratio;
        }
      }
      for (var cj = 0; cj < game.crystals.length; cj++) game.crystals[cj].r *= ratio;
      for (var pk = 0; pk < game.particles.length; pk++) game.particles[pk].size *= ratio;
      for (var rk = 0; rk < game.rings.length; rk++) {
        game.rings[rk].r *= ratio;
        game.rings[rk].rMax *= ratio;
        game.rings[rk].width *= ratio;
      }
      for (var fk = 0; fk < game.floaters.length; fk++) game.floaters[fk].size *= ratio;
    }

    game.ship.w = 46 * U;
    game.ship.h = 54 * U;

    // Позицию по вертикали сохраняем относительно доступного диапазона,
    // а в меню и при первом запуске корабль стоит внизу.
    var minY = shipMinY();
    var maxY = shipMaxY();
    var newShipY = maxY;
    var newTargetY = maxY;
    if (hadLayout && oldMaxY > oldMinY) {
      var shipRel = clamp((oldShipY - oldMinY) / (oldMaxY - oldMinY), 0, 1);
      var targetRel = clamp((oldTargetY - oldMinY) / (oldMaxY - oldMinY), 0, 1);
      newShipY = minY + shipRel * (maxY - minY);
      newTargetY = minY + targetRel * (maxY - minY);
    }
    if (state === 'menu') {
      newShipY = maxY;
      newTargetY = maxY;
    }
    game.ship.y = clamp(newShipY, minY, maxY);
    input.targetY = clamp(newTargetY, minY, maxY);

    if (game.boss) {
      game.boss.r = game.boss.def.radius * U;
      game.boss.baseY = H * 0.2;
      if (game.boss.intro > 0) { game.boss.x = W / 2; game.boss.y = game.boss.baseY; }
    }
    if (ratio !== 1) {
      for (var bsi = 0; bsi < game.bossShots.length; bsi++) game.bossShots[bsi].r *= ratio;
    }

    var half = game.ship.w * 0.5;
    game.ship.x = clamp(game.ship.x || W / 2, half, Math.max(half, W - half));
    input.targetX = clamp(input.targetX || game.ship.x, half, Math.max(half, W - half));

    if (state === 'menu') {
      game.ship.x = W / 2;
      input.targetX = W / 2;
    }

    for (var i = 0; i < game.asteroids.length; i++) {
      var a = game.asteroids[i];
      a.x = clamp(a.x, a.r * 0.8, Math.max(a.r * 0.8, W - a.r * 0.8));
    }
    for (var j = 0; j < game.crystals.length; j++) {
      var c = game.crystals[j];
      c.x0 = clamp(c.x0, c.r + 3, Math.max(c.r + 3, W - c.r - 3));
    }

    buildBackground();
    game.bgGrad = null;
    buildBgGradient();
    buildStars();
  }

  // Тёмная виньетка поверх фона: держит контраст игровых объектов на любом фоне.
  function buildBackground() {
    var bg = document.createElement('canvas');
    bg.width = Math.max(1, Math.round(W * DPR));
    bg.height = Math.max(1, Math.round(H * DPR));
    var g = bg.getContext('2d');
    g.setTransform(DPR, 0, 0, DPR, 0, 0);

    var big = Math.max(W, H);
    var v = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.28, W / 2, H / 2, big * 0.8);
    v.addColorStop(0, 'rgba(2, 2, 10, 0)');
    v.addColorStop(0.72, 'rgba(2, 2, 10, 0.20)');
    v.addColorStop(1, 'rgba(2, 2, 10, 0.68)');
    g.fillStyle = v;
    g.fillRect(0, 0, W, H);

    game.bgOverlay = bg;
  }

  function buildBgGradient() {
    var theme = BG_THEMES[game.bgTheme] || BG_THEMES[0];
    var grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, theme.base[0]);
    grad.addColorStop(0.55, theme.base[1]);
    grad.addColorStop(1, theme.base[2]);
    game.bgGrad = grad;
  }

  function buildStars() {
    var count = clamp(Math.round((W * H) / 9000), 70, 260);
    var stars = [];
    var scale = H / 720;
    for (var i = 0; i < count; i++) {
      var layer = i % 3;
      stars.push({
        x: Math.random() * W,
        y: Math.random() * H,
        r: (0.45 + layer * 0.5 + Math.random() * 0.65) * U,
        speed: (18 + layer * 34) * scale * (0.7 + Math.random() * 0.6),
        a: 0.25 + layer * 0.22 + Math.random() * 0.25,
        tw: Math.random() * TAU,
        tws: 1 + Math.random() * 2.2,
        color: i % 7 === 0 ? '#ffd9b0' : '#cfe4ff'
      });
    }
    game.stars = stars;
  }

  function updateStars(dt) {
    var theme = BG_THEMES[game.bgTheme] || BG_THEMES[0];
    var speedFactor = theme.starSpeed || 1;
    var warpBoost = 1;
    if (game.warp) {
      var wk = clamp(game.warp.t / game.warp.duration, 0, 1);
      warpBoost += 4.5 * Math.sin(Math.PI * wk);
    }
    for (var i = 0; i < game.stars.length; i++) {
      var s = game.stars[i];
      s.y += s.speed * dt * speedFactor * warpBoost;
      if (s.y > H + 4) {
        s.y = -4;
        s.x = Math.random() * W;
      }
    }
  }

  /* ======================================================================
   * Динамический фон: спрайты, темы, гиперпрыжок
   * ==================================================================== */

  function makePlanetSprite(size, pal) {
    var c = document.createElement('canvas');
    c.width = c.height = size;
    var g = c.getContext('2d');
    var cx = size / 2;
    var cy = size / 2;
    var R = size * 0.43;

    var glow = g.createRadialGradient(cx, cy, R * 0.86, cx, cy, R * 1.28);
    glow.addColorStop(0, pal.glow);
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    g.fillStyle = glow;
    g.beginPath();
    g.arc(cx, cy, R * 1.28, 0, TAU);
    g.fill();

    g.save();
    g.beginPath();
    g.arc(cx, cy, R, 0, TAU);
    g.clip();

    var base = g.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
    base.addColorStop(0, pal.hi);
    base.addColorStop(0.45, pal.mid);
    base.addColorStop(1, pal.low);
    g.fillStyle = base;
    g.fillRect(cx - R, cy - R, R * 2, R * 2);

    for (var i = 0; i < pal.bands; i++) {
      var t = (i + 0.5) / pal.bands;
      var y = cy - R * 0.95 + t * R * 1.9;
      var h = R * (0.09 + (i % 3) * 0.04);
      g.fillStyle = pal.bandColors[i % pal.bandColors.length];
      g.beginPath();
      g.ellipse(cx, y, R * 1.25, h, 0, 0, TAU);
      g.fill();
    }

    g.fillStyle = pal.storm;
    g.beginPath();
    g.ellipse(cx + R * 0.16, cy + R * 0.18, R * 0.22, R * 0.10, -0.3, 0, TAU);
    g.fill();

    var shadow = g.createRadialGradient(cx - R * 0.38, cy - R * 0.42, R * 0.15, cx - R * 0.05, cy - R * 0.05, R * 1.65);
    shadow.addColorStop(0, 'rgba(0, 0, 0, 0)');
    shadow.addColorStop(0.52, 'rgba(0, 0, 0, 0.04)');
    shadow.addColorStop(0.8, 'rgba(2, 3, 16, 0.5)');
    shadow.addColorStop(1, 'rgba(2, 3, 16, 0.9)');
    g.fillStyle = shadow;
    g.fillRect(cx - R, cy - R, R * 2, R * 2);
    g.restore();

    g.strokeStyle = pal.rim;
    g.lineWidth = Math.max(1.5, size * 0.006);
    g.beginPath();
    g.arc(cx, cy, R - 1, Math.PI * 1.05, Math.PI * 1.65);
    g.stroke();
    return c;
  }

  function makeGalaxySprite(size) {
    var c = document.createElement('canvas');
    c.width = c.height = size;
    var g = c.getContext('2d');
    var cx = size / 2;
    var cy = size / 2;
    var R = size * 0.46;

    var halo = g.createRadialGradient(cx, cy, 0, cx, cy, R);
    halo.addColorStop(0, 'rgba(190, 210, 255, 0.55)');
    halo.addColorStop(0.12, 'rgba(150, 150, 255, 0.28)');
    halo.addColorStop(0.45, 'rgba(90, 80, 220, 0.10)');
    halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
    g.fillStyle = halo;
    g.beginPath();
    g.arc(cx, cy, R, 0, TAU);
    g.fill();

    var colors = ['#ffffff', '#bcd7ff', '#9db4ff', '#d7b9ff', '#ffd9f2', '#8fd7ff'];
    var arms = 4;
    for (var i = 0; i < 1600; i++) {
      var arm = i % arms;
      var rr = Math.pow(Math.random(), 0.62) * R * 0.95;
      var turns = 1.45;
      var ang = arm * (TAU / arms) + (rr / R) * turns * TAU + (Math.random() - 0.5) * (0.5 + rr / R * 0.9);
      var spread = (Math.random() - 0.5) * R * 0.10 * (0.4 + rr / R);
      var x = cx + Math.cos(ang) * rr + Math.cos(ang + Math.PI / 2) * spread;
      var y = cy + Math.sin(ang) * rr * 0.74 + Math.sin(ang + Math.PI / 2) * spread * 0.74;
      g.globalAlpha = (0.18 + Math.random() * 0.55) * (1 - rr / R * 0.35);
      g.fillStyle = colors[(i + arm) % colors.length];
      g.beginPath();
      g.arc(x, y, (0.6 + Math.random() * 1.6) * (size / 640), 0, TAU);
      g.fill();
    }
    g.globalAlpha = 1;

    var core = g.createRadialGradient(cx, cy, 0, cx, cy, R * 0.2);
    core.addColorStop(0, 'rgba(255, 255, 255, 1)');
    core.addColorStop(0.25, 'rgba(255, 245, 220, 0.9)');
    core.addColorStop(0.55, 'rgba(255, 200, 160, 0.45)');
    core.addColorStop(1, 'rgba(255, 160, 120, 0)');
    g.fillStyle = core;
    g.beginPath();
    g.arc(cx, cy, R * 0.2, 0, TAU);
    g.fill();

    for (var j = 0; j < 260; j++) {
      var a2 = Math.random() * TAU;
      var r2 = Math.sqrt(Math.random()) * R;
      g.globalAlpha = 0.15 + Math.random() * 0.35;
      g.fillStyle = '#dbe7ff';
      g.beginPath();
      g.arc(cx + Math.cos(a2) * r2, cy + Math.sin(a2) * r2 * 0.85, 0.5 + Math.random() * 0.9, 0, TAU);
      g.fill();
    }
    g.globalAlpha = 1;
    return c;
  }

  function makeNebulaSprite(size, rgbA, rgbB) {
    var c = document.createElement('canvas');
    c.width = c.height = size;
    var g = c.getContext('2d');
    var cx = size / 2;
    var cy = size / 2;

    for (var i = 0; i < 26; i++) {
      var a = Math.random() * TAU;
      var r = Math.random() * size * 0.22;
      var x = cx + Math.cos(a) * r;
      var y = cy + Math.sin(a) * r;
      var rad = size * (0.14 + Math.random() * 0.3);
      var rgb = i % 2 ? rgbA : rgbB;
      var gr = g.createRadialGradient(x, y, 0, x, y, rad);
      gr.addColorStop(0, 'rgba(' + rgb + ',0.10)');
      gr.addColorStop(0.5, 'rgba(' + rgb + ',0.05)');
      gr.addColorStop(1, 'rgba(' + rgb + ',0)');
      g.fillStyle = gr;
      g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }

    g.globalCompositeOperation = 'lighter';
    for (var j = 0; j < 120; j++) {
      var a2 = Math.random() * TAU;
      var r2 = Math.pow(Math.random(), 0.7) * size * 0.34;
      var rgb2 = Math.random() < 0.5 ? rgbA : rgbB;
      g.fillStyle = 'rgba(' + rgb2 + ',' + (0.05 + Math.random() * 0.16) + ')';
      g.beginPath();
      g.arc(cx + Math.cos(a2) * r2, cy + Math.sin(a2) * r2, 0.4 + Math.random() * 1.4, 0, TAU);
      g.fill();
    }
    return c;
  }

  function makeDustSprite(size) {
    var c = document.createElement('canvas');
    c.width = c.height = size;
    var g = c.getContext('2d');
    var cx = size / 2;
    var cy = size / 2;
    for (var i = 0; i < 22; i++) {
      var a = Math.random() * TAU;
      var rr = Math.random() * size * 0.24;
      var x = cx + Math.cos(a) * rr;
      var y = cy + Math.sin(a) * rr;
      var rad = size * (0.12 + Math.random() * 0.28);
      var gr = g.createRadialGradient(x, y, 0, x, y, rad);
      gr.addColorStop(0, 'rgba(1, 1, 8, 0.42)');
      gr.addColorStop(0.55, 'rgba(1, 1, 8, 0.2)');
      gr.addColorStop(1, 'rgba(1, 1, 8, 0)');
      g.fillStyle = gr;
      g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    return c;
  }

  function makeDiskSprite(size) {
    var c = document.createElement('canvas');
    c.width = c.height = size;
    var g = c.getContext('2d');
    var cx = size / 2;
    var cy = size / 2;
    var R = size / 2;

    g.globalCompositeOperation = 'lighter';
    var ring = g.createRadialGradient(cx, cy, R * 0.3, cx, cy, R * 0.97);
    ring.addColorStop(0, 'rgba(255, 245, 220, 0.9)');
    ring.addColorStop(0.25, 'rgba(255, 180, 90, 0.5)');
    ring.addColorStop(0.6, 'rgba(255, 90, 150, 0.28)');
    ring.addColorStop(1, 'rgba(60, 40, 160, 0)');
    g.fillStyle = ring;
    g.beginPath();
    g.arc(cx, cy, R * 0.97, 0, TAU);
    g.fill();

    var colors = ['#fff4d6', '#ffd27a', '#ff9f5c', '#ff6f9f', '#b18cff', '#9fd8ff', '#ffffff'];
    for (var i = 0; i < 1500; i++) {
      var t = Math.pow(Math.random(), 0.8);
      var rr = (0.32 + 0.62 * t) * R;
      var arm = Math.floor(Math.random() * 3);
      var ang = arm * (TAU / 3) + t * 3.2 * TAU + (Math.random() - 0.5) * 0.9;
      g.globalAlpha = (0.2 + 0.6 * Math.random()) * (1 - t * 0.3);
      g.fillStyle = colors[Math.floor(Math.random() * colors.length)];
      g.beginPath();
      g.arc(cx + Math.cos(ang) * rr, cy + Math.sin(ang) * rr, (0.5 + Math.random() * 2.0) * (0.5 + t), 0, TAU);
      g.fill();
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';

    g.globalCompositeOperation = 'destination-out';
    var hole = g.createRadialGradient(cx, cy, 0, cx, cy, R * 0.28);
    hole.addColorStop(0, 'rgba(0, 0, 0, 1)');
    hole.addColorStop(0.8, 'rgba(0, 0, 0, 1)');
    hole.addColorStop(1, 'rgba(0, 0, 0, 0)');
    g.fillStyle = hole;
    g.beginPath();
    g.arc(cx, cy, R * 0.28, 0, TAU);
    g.fill();
    g.globalCompositeOperation = 'source-over';
    return c;
  }

  function buildBgSprites() {
    var sprites = {};

    sprites.planetTeal = makePlanetSprite(768, {
      hi: '#c9fff8', mid: '#2e9cb8', low: '#0a3557',
      glow: 'rgba(90, 220, 255, 0.30)', rim: 'rgba(190, 250, 255, 0.55)',
      bands: 9,
      bandColors: ['rgba(190, 255, 245, 0.16)', 'rgba(10, 60, 100, 0.20)', 'rgba(120, 230, 255, 0.12)', 'rgba(40, 110, 160, 0.18)'],
      storm: 'rgba(230, 255, 255, 0.18)'
    });
    sprites.planetAmber = makePlanetSprite(512, {
      hi: '#ffe2b8', mid: '#c96a3a', low: '#3a1230',
      glow: 'rgba(255, 150, 80, 0.26)', rim: 'rgba(255, 220, 180, 0.45)',
      bands: 7,
      bandColors: ['rgba(255, 220, 170, 0.16)', 'rgba(90, 30, 50, 0.22)', 'rgba(255, 150, 90, 0.12)', 'rgba(50, 20, 60, 0.18)'],
      storm: 'rgba(255, 230, 200, 0.15)'
    });
    sprites.planetRing = makePlanetSprite(768, {
      hi: '#e6e1ff', mid: '#7a6bd6', low: '#251c62',
      glow: 'rgba(150, 130, 255, 0.28)', rim: 'rgba(225, 220, 255, 0.5)',
      bands: 8,
      bandColors: ['rgba(230, 225, 255, 0.15)', 'rgba(40, 30, 100, 0.22)', 'rgba(170, 160, 255, 0.12)', 'rgba(80, 60, 160, 0.18)'],
      storm: 'rgba(240, 235, 255, 0.16)'
    });
    sprites.planetDark = makePlanetSprite(768, {
      hi: '#2b3f6b', mid: '#0b1226', low: '#02040c',
      glow: 'rgba(70, 110, 200, 0.14)', rim: 'rgba(150, 200, 255, 0.28)',
      bands: 8,
      bandColors: ['rgba(70, 100, 160, 0.10)', 'rgba(2, 4, 12, 0.35)', 'rgba(40, 60, 110, 0.08)', 'rgba(0, 0, 0, 0.24)'],
      storm: 'rgba(28, 44, 90, 0.18)'
    });
    sprites.galaxy = makeGalaxySprite(1024);
    sprites.nebulaBlue = makeNebulaSprite(512, '60, 110, 255', '30, 190, 230');
    sprites.nebulaPurple = makeNebulaSprite(512, '140, 80, 255', '230, 90, 190');
    sprites.nebulaPink = makeNebulaSprite(512, '255, 90, 170', '255, 170, 90');
    sprites.nebulaCyan = makeNebulaSprite(512, '60, 230, 230', '80, 130, 255');
    sprites.nebulaGreen = makeNebulaSprite(512, '80, 220, 160', '60, 140, 255');
    sprites.nebulaViolet = makeNebulaSprite(512, '160, 90, 255', '255, 110, 200');
    sprites.disk = makeDiskSprite(768);
    sprites.dust = makeDustSprite(512);

    // Частицы ледяного кольца у планеты (не путать с игровыми метеорами:
    // они мелкие, холодные, полупрозрачные и движутся строго по орбите кольца).
    var rp = [];
    for (var i = 0; i < 200; i++) {
      rp.push({
        k: 1.30 + Math.random() * 0.90,
        a: Math.random() * TAU,
        speed: 0.06 + Math.random() * 0.15,
        size: 0.8 + Math.random() * 1.3,
        alpha: 0.22 + Math.random() * 0.5,
        color: Math.random() < 0.3 ? '#ffffff' : '#cfe8ff'
      });
    }
    sprites.ringParticles = rp;

    game.bgSprites = sprites;
  }

  function drawSpriteCentered(sprite, x, y, w, h, rot, alpha, comp) {
    if (!sprite) return;
    ctx.save();
    ctx.globalAlpha = alpha == null ? 1 : alpha;
    if (comp) ctx.globalCompositeOperation = comp;
    ctx.translate(x, y);
    if (rot) ctx.rotate(rot);
    ctx.drawImage(sprite, -w / 2, -h / 2, w, h);
    ctx.restore();
  }

  function drawMoon(x, y, r, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    var g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r * 1.1);
    g.addColorStop(0, 'rgba(230, 240, 255, 0.95)');
    g.addColorStop(0.6, 'rgba(150, 170, 210, 0.8)');
    g.addColorStop(1, 'rgba(30, 40, 80, 0.6)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function drawComet(period, phase, alpha) {
    var p = ((worldTime / period + phase) % 1 + 1) % 1;
    if (p > 0.2) return;
    var k = p / 0.2;
    var x0 = W * 0.12;
    var y0 = H * 0.12;
    var x1 = W * 0.88;
    var y1 = H * 0.62;
    var x = x0 + (x1 - x0) * k;
    var y = y0 + (y1 - y0) * k;
    var dx = x1 - x0;
    var dy = y1 - y0;
    var len = Math.hypot(dx, dy) || 1;
    var tail = Math.min(W, H) * 0.16;
    var tx = x - dx / len * tail;
    var ty = y - dy / len * tail;

    var grad = ctx.createLinearGradient(tx, ty, x, y);
    grad.addColorStop(0, 'rgba(180, 220, 255, 0)');
    grad.addColorStop(1, 'rgba(220, 245, 255, ' + (0.6 * alpha) + ')');
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = grad;
    ctx.lineWidth = 1.6 * U;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(x, y);
    ctx.stroke();
    ctx.fillStyle = 'rgba(240, 250, 255, ' + (0.85 * alpha) + ')';
    ctx.beginPath();
    ctx.arc(x, y, 1.6 * U, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function drawBrightStar(x, y, radius, alpha) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var g = ctx.createRadialGradient(x, y, 0, x, y, radius * 8);
    g.addColorStop(0, 'rgba(255, 255, 255, ' + (0.9 * alpha) + ')');
    g.addColorStop(0.08, 'rgba(220, 240, 255, ' + (0.65 * alpha) + ')');
    g.addColorStop(0.25, 'rgba(150, 190, 255, ' + (0.22 * alpha) + ')');
    g.addColorStop(1, 'rgba(80, 110, 255, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, radius * 8, 0, TAU);
    ctx.fill();
    for (var i = 0; i < 4; i++) {
      var a = i * Math.PI / 2 + Math.PI / 4;
      var len = radius * (i % 2 ? 5 : 8);
      var dx = Math.cos(a) * len;
      var dy = Math.sin(a) * len;
      var lg = ctx.createLinearGradient(x, y, x + dx, y + dy);
      lg.addColorStop(0, 'rgba(235, 248, 255, ' + (0.45 * alpha) + ')');
      lg.addColorStop(1, 'rgba(150, 190, 255, 0)');
      ctx.strokeStyle = lg;
      ctx.lineWidth = Math.max(1, radius * 0.09);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + dx, y + dy);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawRingHalf(cx, cy, R, tilt, squash, a0, a1, defs, particles, alphaMul) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(tilt);

    for (var i = 0; i < defs.length; i++) {
      var d = defs[i];
      var rx = R * d.k;
      var ry = rx * squash;
      ctx.strokeStyle = 'rgba(175, 220, 255, ' + (d.a * alphaMul) + ')';
      ctx.lineWidth = R * d.w;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, a0, a1);
      ctx.stroke();
    }

    ctx.globalCompositeOperation = 'lighter';
    for (var j = 0; j < particles.length; j++) {
      var p = particles[j];
      var ang = ((p.a + worldTime * p.speed) % TAU + TAU) % TAU;
      if (ang < a0 || ang >= a1) continue;
      var rr = R * p.k;
      ctx.globalAlpha = p.alpha * alphaMul;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(Math.cos(ang) * rr, Math.sin(ang) * rr * squash, p.size * U, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawTheme(idx, t) {
    var sp = game.bgSprites;
    if (!sp) return;
    var minDim = Math.min(W, H);
    var maxDim = Math.max(W, H);

    if (idx === 0) {
      // Глубокий космос: огромные туманности, тёмная планета-силуэт, кометы
      var sBlue = maxDim * 1.9;
      var sPurple = maxDim * 1.7;
      var sPink = maxDim * 1.3;
      drawSpriteCentered(sp.nebulaBlue, W * (0.22 + 0.04 * Math.sin(t * 0.03)), bgFlowY(0.18, 0.008, sBlue * 0.5), sBlue, sBlue, t * 0.004, 0.30, 'lighter');
      drawSpriteCentered(sp.nebulaPurple, W * (0.78 + 0.04 * Math.cos(t * 0.025)), bgFlowY(0.62, 0.006, sPurple * 0.5), sPurple, sPurple, -t * 0.005, 0.26, 'lighter');
      drawSpriteCentered(sp.nebulaPink, W * (0.50 + 0.05 * Math.sin(t * 0.02 + 1)), bgFlowY(0.86, 0.005, sPink * 0.5), sPink, sPink, t * 0.006, 0.14, 'lighter');
      // Гигантская тёмная планета у левого края — масштаб и чувство огромности
      var Rd = minDim * 0.58;
      drawSpriteCentered(sp.planetDark, W * (W > H ? -0.10 : -0.22), bgFlowY(0.42, 0.006, Rd * 1.15), Rd * 2.33, Rd * 2.33, 0, 0.85);
      drawComet(11, 0.1, 0.75);
      drawComet(17, 0.62, 0.55);
    } else if (idx === 1) {
      // Планеты-гиганты: планета настолько огромна, что не помещается в экран
      var r1 = minDim * 0.82;
      var px1 = W * (W > H ? 0.84 : 0.98);
      var py1 = bgFlowY(0.30, 0.011, r1 * 1.15);
      var ma = t * 0.32 + 0.4;
      var mx = px1 + Math.cos(ma) * r1 * 1.30;
      var my = py1 + Math.sin(ma) * r1 * 0.42;
      if (Math.sin(ma) < 0) drawMoon(mx, my, r1 * 0.085, 0.85);
      drawSpriteCentered(sp.planetTeal, px1, py1, r1 * 2.33, r1 * 2.33, 0, 0.92);
      if (Math.sin(ma) >= 0) drawMoon(mx, my, r1 * 0.085, 0.95);

      var r2 = minDim * 0.34;
      var px2 = W * (W > H ? 0.12 : 0.08);
      var py2 = bgFlowY(0.62, 0.007, r2 * 1.15);
      drawSpriteCentered(sp.planetAmber, px2, py2, r2 * 2.33, r2 * 2.33, 0, 0.88);
      var mb = t * 0.55 + 1.1;
      drawMoon(px2 + Math.cos(mb) * r2 * 1.8, py2 + Math.sin(mb) * r2 * 0.55, r2 * 0.14, 0.8);
      drawComet(15, 0.35, 0.45);
    } else if (idx === 2) {
      // Кольца гиганта: планета и её ледяные кольца заполняют пол-экрана
      var R = minDim * 0.52;
      var px = W * (W > H ? 0.67 : 0.72);
      var py = bgFlowY(0.30, 0.008, R * 1.35);
      var tilt = -0.24;
      var squash = 0.27;
      var defs = [
        { k: 1.34, w: 0.035, a: 0.20 },
        { k: 1.48, w: 0.075, a: 0.22 },
        { k: 1.68, w: 0.045, a: 0.24 },
        { k: 1.86, w: 0.085, a: 0.16 },
        { k: 2.06, w: 0.03, a: 0.14 },
        { k: 2.22, w: 0.018, a: 0.10 }
      ];
      drawRingHalf(px, py, R, tilt, squash, Math.PI, TAU, defs, sp.ringParticles, 0.65);
      drawSpriteCentered(sp.planetRing, px, py, R * 2.33, R * 2.33, 0, 0.95);
      drawRingHalf(px, py, R, tilt, squash, 0, Math.PI, defs, sp.ringParticles, 0.95);
      var ma2 = t * 0.30 + 0.8;
      drawMoon(px + Math.cos(ma2) * R * 2.5, py - R * 0.9 + Math.sin(ma2) * R * 0.3, R * 0.06, 0.75);
      drawComet(19, 0.75, 0.4);
    } else if (idx === 3) {
      // Чёрная дыра: исполинский аккреционный диск и гравитационная линза
      var Rbh = minDim * 0.20;
      var bx = W * (W > H ? 0.74 : 0.60) + Math.sin(t * 0.02) * W * 0.012;
      var by = bgFlowY(0.28, 0.007, Rbh * 3.4);

      var haze = ctx.createRadialGradient(bx, by, Rbh * 0.7, bx, by, Rbh * 8);
      haze.addColorStop(0, 'rgba(90, 50, 180, 0.18)');
      haze.addColorStop(0.45, 'rgba(50, 25, 110, 0.08)');
      haze.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = haze;
      ctx.fillRect(bx - Rbh * 8, by - Rbh * 8, Rbh * 16, Rbh * 16);

      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(t * 0.20);
      ctx.scale(1, 0.42);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.82;
      var ds = Rbh * 8.5;
      ctx.drawImage(sp.disk, -ds / 2, -ds / 2, ds, ds);
      ctx.restore();

      ctx.save();
      ctx.fillStyle = '#000';
      ctx.beginPath();
      ctx.arc(bx, by, Rbh, 0, TAU);
      ctx.fill();
      ctx.globalCompositeOperation = 'lighter';
      // фотонное кольцо
      ctx.strokeStyle = 'rgba(255, 214, 160, 0.85)';
      ctx.lineWidth = 3 * U;
      ctx.shadowColor = 'rgba(255, 170, 90, 0.9)';
      ctx.shadowBlur = 24 * U;
      ctx.beginPath();
      ctx.arc(bx, by, Rbh * 1.06, 0, TAU);
      ctx.stroke();
      ctx.shadowBlur = 0;
      // внешние линзированные кольца
      ctx.strokeStyle = 'rgba(150, 200, 255, 0.40)';
      ctx.lineWidth = 1.8 * U;
      ctx.beginPath();
      ctx.arc(bx, by, Rbh * 1.38, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(170, 205, 255, 0.22)';
      ctx.lineWidth = 2.2 * U;
      ctx.beginPath();
      ctx.ellipse(bx, by, Rbh * 2.5, Rbh * 1.15, 0, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 190, 130, 0.40)';
      ctx.lineWidth = 2.4 * U;
      ctx.beginPath();
      ctx.ellipse(bx, by, Rbh * 1.75, Rbh * 0.95, 0, Math.PI * 1.08, Math.PI * 1.92);
      ctx.stroke();
      ctx.restore();

      for (var i = 0; i < 24; i++) {
        var ang = i * 0.9 + t * (0.22 + (i % 5) * 0.05);
        var rr = Rbh * (1.5 + (i % 7) * 0.28);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.25 + 0.2 * Math.sin(t * 2 + i);
        ctx.fillStyle = i % 2 ? '#ffcf9a' : '#a9d8ff';
        ctx.beginPath();
        ctx.arc(bx + Math.cos(ang) * rr, by + Math.sin(ang) * rr * 0.40, (1 + (i % 3)) * 0.6 * U, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
    } else if (idx === 4) {
      // Спиральная галактика — огромная, медленно вращается и плывёт вниз
      var Rg = minDim * 0.95;
      var gx = W * (W > H ? 0.68 : 0.6) + Math.sin(t * 0.02) * W * 0.02;
      var gy = bgFlowY(0.45, 0.0045, Rg);
      ctx.save();
      ctx.translate(gx, gy);
      ctx.rotate(t * 0.02 + 0.35);
      ctx.scale(1, 0.62);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.68;
      var gs = Rg / 0.46;
      ctx.drawImage(sp.galaxy, -gs / 2, -gs / 2, gs, gs);
      ctx.restore();

      var sR = minDim * 0.22;
      ctx.save();
      ctx.translate(W * (W > H ? 0.17 : 0.2) + Math.sin(t * 0.03 + 1) * W * 0.02, bgFlowY(0.74, 0.0035, sR));
      ctx.rotate(-t * 0.03 + 0.8);
      ctx.scale(1, 0.6);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.38;
      var s2 = sR / 0.46;
      ctx.drawImage(sp.galaxy, -s2 / 2, -s2 / 2, s2, s2);
      ctx.restore();
      drawComet(21, 0.4, 0.4);
    } else if (idx === 5) {
      // Гигантские туманности, пылевые разломы, яркое звездообразование
      // Тёмная пыль — в глубине, чтобы не съедать цвет облаков.
      var d1 = maxDim * 1.6;
      drawSpriteCentered(sp.dust, W * 0.36, bgFlowY(0.35, 0.006, d1 * 0.5), d1, d1, 0.4, 0.6);
      var szPink = maxDim * 2.0;
      var szCyan = maxDim * 1.8;
      var szGreen = maxDim * 1.5;
      var szViolet = maxDim * 1.2;
      drawSpriteCentered(sp.nebulaPink, W * (0.24 + 0.05 * Math.sin(t * 0.03)), bgFlowY(0.18, 0.007, szPink * 0.5), szPink, szPink, t * 0.005, 0.38, 'lighter');
      drawSpriteCentered(sp.nebulaCyan, W * (0.78 + 0.04 * Math.cos(t * 0.03)), bgFlowY(0.55, 0.006, szCyan * 0.5), szCyan, szCyan, -t * 0.006, 0.34, 'lighter');
      drawSpriteCentered(sp.nebulaGreen, W * (0.46 + 0.06 * Math.sin(t * 0.035 + 2)), bgFlowY(0.80, 0.005, szGreen * 0.5), szGreen, szGreen, t * 0.007, 0.26, 'lighter');
      drawSpriteCentered(sp.nebulaViolet, W * (0.14 + 0.03 * Math.cos(t * 0.04)), bgFlowY(0.42, 0.006, szViolet * 0.5), szViolet, szViolet, -t * 0.004, 0.22, 'lighter');
      // один тёмный пылевой язык поверх — для глубины
      var d2 = maxDim * 1.0;
      drawSpriteCentered(sp.dust, W * 0.70, bgFlowY(0.78, 0.005, d2 * 0.5), d2, d2, -0.6, 0.28);
      var stR = minDim * 0.032;
      drawBrightStar(W * 0.64 + Math.sin(t * 0.03) * W * 0.015, bgFlowY(0.30, 0.004, minDim * 0.55), stR, 0.9);
      for (var n = 0; n < 18; n++) {
        var a3 = n * 2.399963 + t * 0.01;
        var rr3 = 0.21 + (n % 5) * 0.11;
        var sx = W * (0.5 + Math.cos(a3) * rr3);
        var sy = H * (0.5 + Math.sin(a3) * rr3 * 0.7);
        var tw = 0.45 + 0.55 * Math.abs(Math.sin(t * (0.7 + (n % 4) * 0.3) + n));
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = tw * 0.8;
        ctx.fillStyle = n % 3 === 0 ? '#ffd9f2' : (n % 3 === 1 ? '#bfe6ff' : '#ffffff');
        ctx.beginPath();
        ctx.arc(sx, sy, (1 + (n % 3) * 0.9) * U, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
      drawComet(14, 0.3, 0.55);
    } else {
      // Пульсар: гигантские вращающиеся лучи, импульсные кольца и тёмная планета-исполин
      var Rp = minDim * 0.055;
      var pxp = W * (W > H ? 0.68 : 0.6) + Math.sin(t * 0.02) * W * 0.02;
      var pyp = bgFlowY(0.34, 0.006, Rp * 4);
      var Rpl = minDim * 0.62;
      drawSpriteCentered(sp.planetDark, W * (W > H ? -0.10 : -0.24), bgFlowY(0.60, 0.004, Rpl * 1.15), Rpl * 2.33, Rpl * 2.33, 0, 0.9);

      ctx.save();
      ctx.translate(pxp, pyp);
      ctx.rotate(t * 0.75);
      ctx.globalCompositeOperation = 'lighter';
      for (var s = 0; s < 2; s++) {
        var dir = s === 0 ? 1 : -1;
        var grad = ctx.createLinearGradient(0, 0, dir * W * 1.1, 0);
        grad.addColorStop(0, 'rgba(185, 248, 255, 0.52)');
        grad.addColorStop(0.16, 'rgba(100, 190, 255, 0.22)');
        grad.addColorStop(1, 'rgba(40, 80, 255, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(0, -Rp * 0.7);
        ctx.lineTo(dir * W * 1.1, -Rp * 10);
        ctx.lineTo(dir * W * 1.1, Rp * 10);
        ctx.lineTo(0, Rp * 0.7);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      for (var j = 0; j < 2; j++) {
        var kk = (t * 0.42 + j * 0.5) % 1;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = (1 - kk) * 0.32;
        ctx.strokeStyle = 'rgba(120, 230, 255, 0.85)';
        ctx.lineWidth = 2 * U;
        ctx.beginPath();
        ctx.ellipse(pxp, pyp, Rp * 2 + kk * minDim * 0.8, (Rp * 2 + kk * minDim * 0.8) * 0.55, 0, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var pglow = ctx.createRadialGradient(pxp, pyp, 0, pxp, pyp, Rp * 16);
      pglow.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
      pglow.addColorStop(0.08, 'rgba(190, 240, 255, 0.75)');
      pglow.addColorStop(0.3, 'rgba(100, 170, 255, 0.22)');
      pglow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = pglow;
      ctx.fillRect(pxp - Rp * 16, pyp - Rp * 16, Rp * 32, Rp * 32);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(pxp, pyp, Rp * 0.75, 0, TAU);
      ctx.fill();
      ctx.restore();

      drawMoon(W * 0.22 + Math.sin(t * 0.02) * W * 0.015, bgFlowY(0.35, 0.004, minDim * 0.12), minDim * 0.06, 0.75);
      drawComet(16, 0.55, 0.4);
    }
  }

  function drawBackground() {
    if (!game.bgGrad) buildBgGradient();
    ctx.fillStyle = game.bgGrad;
    ctx.fillRect(0, 0, W, H);

    drawStars();
    drawTheme(game.bgTheme, worldTime);

    // Затемнение: чем ярче/больше фоновые объекты, тем сильнее приглушаем их,
    // чтобы игровые метеоры, бонусы и HUD читались на любом фоне.
    var theme = BG_THEMES[game.bgTheme] || BG_THEMES[0];
    ctx.fillStyle = 'rgba(3, 3, 14, ' + (theme.scrim == null ? 0.08 : theme.scrim) + ')';
    ctx.fillRect(0, 0, W, H);

    if (game.warp) drawWarpOverlay();

    if (game.bgOverlay) ctx.drawImage(game.bgOverlay, 0, 0, W, H);
  }

  // Медленный дрейф фоновых тел сверху вниз. phase — точка старта в цикле (0..1),
  // speed — доля min(W,H) в секунду, radius — половина габарита объекта.
  function bgFlowY(phase, speed, radius) {
    var range = H + radius * 2 + 160 * U;
    var moved = ((phase || 0) % 1) * range + game.bgFlow * speed * Math.min(W, H);
    return ((moved % range) + range) % range - radius - 80 * U;
  }

  function drawWarpOverlay() {
    var w = game.warp;
    if (!w) return;
    var k = clamp(w.t / w.duration, 0, 1);
    var intensity = Math.pow(Math.sin(Math.PI * k), 1.1);
    var flash = Math.pow(Math.max(0, 1 - Math.abs(k - 0.5) * 7), 2);
    var cx = W / 2;
    var minDim = Math.min(W, H);

    // 1) Вертикальные полосы скорости: летят сверху вниз — корабль уходит вверх.
    if (intensity > 0.01) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var count = 86;
      for (var i = 0; i < count; i++) {
        var x = ((((i * 0.6180339887) % 1) * (W + 120)) - 60);
        var laneSpeed = 0.55 + ((i * 37) % 100) / 100 * 0.95;
        var phase = (i * 0.137) % 1;
        var yNorm = (k * 2.25 * laneSpeed + phase) % 1;
        var len = minDim * (0.10 + 0.34 * intensity) * (0.35 + 0.65 * (((i * 53) % 100) / 100));
        var yHead = yNorm * (H + len * 2) - len;
        var yTail = yHead - len;
        var alpha = intensity * (0.2 + 0.55 * (((i * 29) % 100) / 100));
        var grad = ctx.createLinearGradient(0, yTail, 0, yHead);
        grad.addColorStop(0, 'rgba(110, 160, 255, 0)');
        grad.addColorStop(0.55, 'rgba(190, 230, 255, ' + (alpha * 0.55) + ')');
        grad.addColorStop(1, 'rgba(255, 255, 255, ' + alpha + ')');
        ctx.strokeStyle = grad;
        ctx.lineWidth = (1 + (((i * 17) % 100) / 100) * 2.4) * U;
        ctx.beginPath();
        ctx.moveTo(x, yTail);
        ctx.lineTo(x, yHead);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255, 255, 255, ' + (alpha * 0.65) + ')';
        ctx.beginPath();
        ctx.arc(x, yHead, (0.7 + (i % 3) * 0.35) * U, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }

    // 2) Световой фронт гиперпрыжка проходит сверху вниз: на середине пути
    //    (в центре экрана) он «пробивает» пространство и меняет сектор.
    if (intensity > 0.01) {
      ctx.save();
      var frontY = -0.25 * H + 1.5 * H * k;
      var trail = H * (0.16 + 0.16 * intensity);
      var trailGrad = ctx.createLinearGradient(0, frontY - trail, 0, frontY);
      trailGrad.addColorStop(0, 'rgba(70, 110, 255, 0)');
      trailGrad.addColorStop(0.55, 'rgba(120, 175, 255, ' + (0.16 * intensity) + ')');
      trailGrad.addColorStop(0.88, 'rgba(205, 238, 255, ' + (0.34 * intensity) + ')');
      trailGrad.addColorStop(1, 'rgba(245, 252, 255, ' + (0.5 * intensity) + ')');
      ctx.fillStyle = trailGrad;
      ctx.fillRect(0, frontY - trail, W, trail);
      var after = ctx.createLinearGradient(0, frontY, 0, frontY + trail * 0.55);
      after.addColorStop(0, 'rgba(205, 238, 255, ' + (0.3 * intensity) + ')');
      after.addColorStop(1, 'rgba(90, 130, 255, 0)');
      ctx.fillStyle = after;
      ctx.fillRect(0, frontY, W, trail * 0.55);
      ctx.fillStyle = 'rgba(245, 252, 255, ' + (0.38 * intensity) + ')';
      ctx.fillRect(0, frontY - 1.5 * U, W, 3 * U);
      ctx.restore();
    }

    if (flash > 0.01) {
      var fg = ctx.createRadialGradient(cx, H * 0.5, 0, cx, H * 0.5, Math.hypot(W / 2, H / 2) + 40);
      fg.addColorStop(0, 'rgba(240, 250, 255, ' + (0.72 * flash) + ')');
      fg.addColorStop(0.5, 'rgba(170, 210, 255, ' + (0.4 * flash) + ')');
      fg.addColorStop(1, 'rgba(60, 80, 200, ' + (0.16 * flash) + ')');
      ctx.fillStyle = fg;
      ctx.fillRect(0, 0, W, H);
    }
  }

  function bgThemeForSector(sector) {
    return ((sector % BG_THEMES.length) + BG_THEMES.length) % BG_THEMES.length;
  }

  function startBgWarp(target) {
    if (game.warp || target === game.bgTheme) return;
    game.warp = { t: 0, duration: CFG.bgWarpSeconds, target: target, switched: false };
    Sound.warp();
  }

  function applyBgTheme(index) {
    index = clamp(index, 0, BG_THEMES.length - 1);
    game.bgTheme = index;
    game.bgGrad = null;
    // Каждый сектор стартует со своих «канонических» позиций гигантских тел:
    // так они гарантированно проплывают через экран за время сектора.
    game.bgFlow = 0;
    announce(tr('announce.sector', { name: BG_THEMES[index].name }), true);
  }

  function updateBackground(dt) {
    var warpIntensity = 0;
    if (game.warp) {
      var w = game.warp;
      w.t += dt;
      warpIntensity = Math.pow(Math.sin(Math.PI * clamp(w.t / w.duration, 0, 1)), 1.1);
      if (!w.switched && w.t >= w.duration * 0.5) {
        w.switched = true;
        if (w.target !== game.bgTheme) applyBgTheme(w.target);
      }
      if (w.t >= w.duration) {
        game.warp = null;
        warpIntensity = 0;
      }
    }

    // Фон медленно ползёт сверху вниз; в гиперпрыжке — в несколько раз быстрее.
    game.bgFlow += dt * (1 + 6 * warpIntensity);
    if (game.warp && state === 'playing') {
      var rumble = 3.2 * warpIntensity * U;
      if (rumble > game.shake) game.shake = rumble;
    }

    if (state === 'playing' && !game.bgManual) {
      var desired = bgThemeForSector(game.sector);
      if (game.warp) {
        if (!game.warp.switched) game.warp.target = desired;
      } else if (desired !== game.bgTheme) {
        startBgWarp(desired);
      }
    }
  }

  /* ======================================================================
   * Смена состояний и экраны
   * ==================================================================== */

  /* ======================================================================
   * ЛАБОРАТОРИЯ УДЕРЖАНИЯ: данные, прогресс, экраны и правила.
   * ==================================================================== */

  var lab = loadLab();
  var labHudKey = '';
  var labAdPending = false;
  var dailyRewardReturnState = 'playing';

  function labText(pair, lang) {
    lang = lang || (I18N.getLanguage() === 'en' ? 'en' : 'ru');
    return pair ? (pair[lang] || pair.ru || pair.en || '') : '';
  }

  function labDateKey(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }

  function labDayNumber(key) {
    var p = String(key || '').split('-');
    if (p.length !== 3) return 0;
    return Math.floor(Date.UTC(Number(p[0]), Number(p[1]) - 1, Number(p[2])) / 86400000);
  }

  function labEmptyCounters() {
    return { kills: 0, crystals: 0, shields: 0, combo3: 0, combo4: 0, waveBest: 0, bosses: 0 };
  }

  function loadLab() {
    var data = { day: '', claimed: false, rewardMode: '', resetReady: false, streak: 0, lastClaimDate: '', dailyStars: 0, warpTokens: 0, lastDeathSector: 0, hasLastDeath: false, rewardPending: false, counters: labEmptyCounters(), shipBest: {} };
    try {
      var parsed = JSON.parse(localStorage.getItem(LAB_STORE_KEY) || 'null');
      if (parsed && typeof parsed === 'object') {
        data.day = typeof parsed.day === 'string' ? parsed.day : '';
        data.claimed = !!parsed.claimed;
        data.rewardMode = (parsed.rewardMode === 'tasks' || parsed.rewardMode === 'ad') ? parsed.rewardMode : '';
        data.resetReady = !!parsed.resetReady;
        data.streak = Math.max(0, Number(parsed.streak) || 0);
        data.lastClaimDate = typeof parsed.lastClaimDate === 'string' ? parsed.lastClaimDate : '';
        data.dailyStars = Math.max(0, Number(parsed.dailyStars) || 0);
        data.warpTokens = Math.max(0, Math.min(99, Math.floor(Number(parsed.warpTokens) || 0)));
        data.lastDeathSector = Math.max(0, Math.min(999, Math.floor(Number(parsed.lastDeathSector) || 0)));
        data.hasLastDeath = !!parsed.hasLastDeath;
        data.rewardPending = !!parsed.rewardPending;
        data.counters = labEmptyCounters();
        if (parsed.counters && typeof parsed.counters === 'object') {
          for (var k in data.counters) {
            if (Object.prototype.hasOwnProperty.call(data.counters, k)) {
              data.counters[k] = Math.max(0, Number(parsed.counters[k]) || 0);
            }
          }
        }
        data.shipBest = {};
        if (parsed.shipBest && typeof parsed.shipBest === 'object') {
          for (var i = 0; i < SHIPS.length; i++) {
            data.shipBest[SHIPS[i].id] = Math.max(0, Number(parsed.shipBest[SHIPS[i].id]) || 0);
          }
        }
      }
    } catch (e) { /* приватный режим или повреждённые данные — начинаем день заново */ }
    return data;
  }

  function saveLab() {
    try { localStorage.setItem(LAB_STORE_KEY, JSON.stringify(lab)); } catch (e) { /* игра остаётся играбельной без сохранения */ }
  }

  function ensureLabDay() {
    var today = labDateKey();
    if (lab.day === today) return false;
    lab.day = today;
    lab.claimed = false;
    lab.rewardMode = '';
    lab.resetReady = false;
    lab.counters = labEmptyCounters();
    if (lab.lastClaimDate && labDayNumber(today) - labDayNumber(lab.lastClaimDate) > 1) lab.streak = 0;
    saveLab();
    return true;
  }

  function labTasksToday() {
    var n = labDayNumber(lab.day);
    var i1 = ((n % 5) + 5) % 5;
    var i2 = (i1 + 2 + ((Math.abs(n) % 2) ? 1 : 0)) % 5;
    if (i2 === i1) i2 = (i1 + 1) % 5;
    return [LAB_DAILY_POOL[i1], LAB_DAILY_POOL[i2], LAB_DAILY_BOSS];
  }

  function labTaskProgress(task) { return Math.max(0, Number(lab.counters[task.key]) || 0); }
  function labTaskDone(task) { return labTaskProgress(task) >= task.target; }

  function labDoneToday() {
    if (lab.claimed) return 3;
    var tasks = labTasksToday(), count = 0;
    for (var i = 0; i < tasks.length; i++) if (labTaskDone(tasks[i])) count += 1;
    return count;
  }

  function labMasteryStars(bosses) {
    var count = 0;
    for (var i = 0; i < LAB_MASTERY_STEPS.length; i++) if ((Number(bosses) || 0) >= LAB_MASTERY_STEPS[i]) count += 1;
    return count;
  }

  function labMasteryTotal() {
    var total = 0;
    for (var i = 0; i < SHIPS.length; i++) total += labMasteryStars(lab.shipBest[SHIPS[i].id]);
    return total;
  }

  function labDailyCompleteMessage() {
    return I18N.getLanguage() === 'en'
      ? 'All daily contracts complete! Streak: ' + lab.streak + ' d.'
      : 'Все контракты дня выполнены! Серия: ' + lab.streak + ' дн.';
  }

  // Единственная точка выдачи дневной награды. Путь «задания» и путь
  // «реклама» оба приходят сюда, а claimed гарантирует ровно один заряд в день.
  function labGrantDailyReward(mode) {
    if (lab.claimed) return false;
    if (lab.lastClaimDate !== lab.day) {
      var prev = lab.lastClaimDate ? labDayNumber(lab.day) - labDayNumber(lab.lastClaimDate) : 0;
      lab.streak = prev === 1 ? lab.streak + 1 : 1;
    }
    lab.lastClaimDate = lab.day;
    lab.claimed = true;
    lab.rewardMode = mode === 'ad' ? 'ad' : 'tasks';
    lab.resetReady = false;
    lab.dailyStars += 1;
    lab.warpTokens += 1;
    lab.rewardPending = true;
    saveLab();
    try { Sound.unlockShip(); } catch (e) { /* необязательный звук */ }
    return true;
  }

  function labCheckDailyCompletion() {
    if (lab.claimed || labDoneToday() < 3) return false;
    return labGrantDailyReward('tasks');
  }

  // Событие забега → контракт дня. Для «максимума» храним лучшее значение,
  // для остальных целей — накопленный итог за календарный день.
  function labTrack(key, amount, mode) {
    ensureLabDay();
    if (lab.claimed) { refreshLabMenu(); return; }
    var old = Math.max(0, Number(lab.counters[key]) || 0);
    var next = mode === 'max' ? Math.max(old, Number(amount) || 0) : old + (Number(amount) || 0);
    if (next === old) return;
    lab.counters[key] = next;
    saveLab();
    labCheckDailyCompletion();
    refreshLabMenu();
    if (el.goalsScreen && !el.goalsScreen.classList.contains('hidden')) renderGoalsScreen();
  }

  function labRecordShipBest() {
    var id = activeShip().id;
    var bosses = Number(game.bossesDefeated) || 0;
    var old = Math.max(0, Number(lab.shipBest[id]) || 0);
    if (bosses <= old) return;
    var oldStars = labMasteryStars(old);
    lab.shipBest[id] = bosses;
    saveLab();
    if (labMasteryStars(bosses) > oldStars) {
      var name = activeShip().name;
      showToast(I18N.getLanguage() === 'en'
        ? 'Mastery star: ' + name + ' · ' + labMasteryStars(bosses) + '/3'
        : 'Звезда мастерства: ' + name + ' · ' + labMasteryStars(bosses) + '/3', 2600);
    }
    refreshLabMenu();
    if (el.goalsScreen && !el.goalsScreen.classList.contains('hidden')) renderGoalsScreen();
  }

  function activeAnomalies(sector) {
    return [sectorHazard(sector)];
  }

  function sectorHazard(sector) {
    sector = Math.max(0, Math.floor(sector == null ? game.sector : sector));
    if (!game.hazardList || !game.hazardList.length) game.hazardList = ['storm'];
    while (game.hazardList.length <= sector) {
      var prev = game.hazardList[game.hazardList.length - 1];
      var pool = LAB_HAZARDS.filter(function (h) { return h.id !== prev; });
      game.hazardList.push(pool[Math.floor(Math.random() * pool.length)].id);
    }
    var id = game.hazardList[sector] || 'storm';
    return LAB_HAZARDS.filter(function (h) { return h.id === id; })[0] || LAB_HAZARDS[0];
  }

  function anomalyMods(sector) {
    return { spawn: 1, hostileSpeed: 1, drift: 1, crystals: 1, shieldExtra: 0, playerFire: 1, score: 1 };
  }

  function relicLevel(id) { return Math.max(0, Number(game.relics && game.relics[id]) || 0); }
  function relicFireRateFactor() { return Math.max(0.35, 1 - 0.12 * relicLevel('rapid')); }
  function relicDamageFactor() { return 1 + 0.30 * relicLevel('damage'); }
  function relicRewardFactor() { return 1 + 0.30 * relicLevel('buffer'); }
  function relicHarvestFactor() { return 1 + 0.40 * relicLevel('harvest'); }

  // Единый источник состава дронов: родные + корабельные улучшения.
  function runDroneSpec() {
    var def = activeShip();
    var base = def.drone ? (def.droneCount || 1) : 0;
    var extra = def.id === 'reaper' ? relicLevel('re_extra') : (def.id === 'singularity' ? relicLevel('si_drone') : 0);
    var count = Math.min(5, base + extra);
    if (!count) return null;
    var interval = def.drone ? (def.droneInterval || 0.32) : 0.40;
    return { count: count, interval: interval, damage: def.drone ? (def.droneDamage || 1) : 1 };
  }

  function labIs(id) { return activeShip().id === id; }
  function labLv(id) { return labIs(id.split('_')[0] === 'sc' ? 'scout' : id.split('_')[0] === 'st' ? 'striker' : id.split('_')[0] === 'wa' ? 'warden' : id.split('_')[0] === 're' ? 'reaper' : id.split('_')[0] === 'om' ? 'omega' : 'singularity') ? relicLevel(id) : 0; }

  function effectiveFireInterval() {
    var fi = CFG.fireInterval * (activeShip().fireRate || 1) * relicFireRateFactor() * anomalyMods().playerFire;
    if (labIs('striker') && game.overdriveTimer > 0) fi *= labLv('st_vent') >= 2 ? 0.42 : 0.55;
    if (labIs('singularity')) {
      if (labLv('si_core') > 0) fi /= 1 + 0.06 * labLv('si_core');
      if (labLv('si_polarity') > 0) fi *= game.polarityHeavy ? 1.22 : 0.68;
    }
    return fi;
  }

  // Универсальный локальный импульс: используется щитами, миражом, дырой и
  // другими корабельными улучшениями. Не прерывает забег и уважает death-фазу.
  function areaBlast(cx, cy, radius, damage, color, clearShots, bossMult) {
    if (state !== 'playing') return;
    addRing(cx, cy, 8 * U, radius, 0.32, color || 'rgba(140,240,255,0.9)', 3 * U);
    var targets = game.asteroids.slice();
    for (var i = 0; i < targets.length; i++) {
      var a = targets[i];
      if (a.decor || game.asteroids.indexOf(a) === -1) continue;
      var dx = a.x - cx, dy = a.y - cy;
      var reach = radius + a.r * 0.55;
      if (dx * dx + dy * dy <= reach * reach) hitAsteroid(a, a.x, a.y, true, damage);
    }
    if (game.boss && state === 'playing') {
      var bx = game.boss.x - cx, by = game.boss.y - cy;
      var br = radius + game.boss.r * 0.55;
      if (bx * bx + by * by <= br * br) damageBoss(damage * (bossMult == null ? 1 : bossMult), game.boss.x, game.boss.y);
    }
    if (clearShots && game.bossShots.length) {
      for (var s = game.bossShots.length - 1; s >= 0; s--) {
        var sh = game.bossShots[s];
        var sx = sh.x - cx, sy = sh.y - cy;
        var sr = radius * 0.82 + (sh.r || 0);
        if (sx * sx + sy * sy <= sr * sr) game.bossShots.splice(s, 1);
      }
    }
  }

  function spawnMirage(x, y, level) {
    game.mirages.push({ x: x, y: y, t: 0.8, max: 0.8, lvl: level });
  }

  function triggerDash() {
    if (state !== 'playing' || adPending || !labIs('scout')) return false;
    var lvl = labLv('sc_dash');
    if (!(lvl > 0) || game.dashCD > 0 || game.dashTime > 0) return false;
    var dx = input.keyVX, dy = input.keyVY;
    if (Math.abs(dx) + Math.abs(dy) < 4) { dx = input.targetX - game.ship.x; dy = input.targetY - game.ship.y; }
    if (Math.abs(dx) + Math.abs(dy) < 4) dx = game.ship.tilt >= 0 ? 1 : -1;
    var len = Math.sqrt(dx * dx + dy * dy) || 1;
    var speed = Math.max(W, H) * 1.95;
    game.dashVX = dx / len * speed;
    game.dashVY = dy / len * speed;
    game.dashTime = 0.22;
    game.dashCD = Math.max(3.8, 5.4 - 0.5 * lvl);
    game.invuln = Math.max(game.invuln, 0.26);
    if (lvl >= 2) areaBlast(game.ship.x, game.ship.y, 98 * U, 1.3 + 0.6 * lvl, 'rgba(125,243,255,0.9)', false, 0.5);
    if (relicLevel('sc_mirage') > 0) spawnMirage(game.ship.x, game.ship.y, relicLevel('sc_mirage'));
    Sound.powerup();
    pushFloater(game.ship.x, game.ship.y - 46 * U, I18N.getLanguage() === 'en' ? 'DASH' : 'РЫВОК', '#8ff6ff', 15);
    return true;
  }

  function omegaAnyBuff() {
    for (var i = 0; i < POWERUP_ORDER.length; i++) if (game.effects[POWERUP_ORDER[i]] > 0) return true;
    return false;
  }

  function omegaExtendBuffs() {
    var lvl = labIs('omega') ? labLv('om_cascade') : 0;
    if (!lvl) return;
    var mult = activeShip().buffMult || 1;
    for (var i = 0; i < POWERUP_ORDER.length; i++) {
      var type = POWERUP_ORDER[i];
      if (game.effects[type] <= 0) continue;
      var cap = POWERUPS[type].duration * mult * 2;
      game.effects[type] = Math.min(cap, game.effects[type] + 0.04 * lvl);
    }
  }

  function omegaJackpotKill() {
    var lvl = labIs('omega') ? labLv('om_jackpot') : 0;
    if (!lvl || !omegaAnyBuff()) return;
    game.jackpotCounter += 1;
    var need = lvl >= 2 ? 8 : 12;
    if (game.jackpotCounter < need) return;
    game.jackpotCounter = 0;
    var rad = TIER_RADIUS[0] * U;
    var x = rand(rad + 12, Math.max(rad + 13, W - rad - 12));
    var a = makeAsteroid(x, -rad - 6, 0, 0, H * 0.115, rad * 1.12);
    a.gold = true; a.hp = 2; a.maxHp = 2;
    game.asteroids.push(a);
    pushFloater(x, 40 * U, 'ДЖЕКПОТ!', '#ffe08a', 20);
  }

  function omegaBuffExpired(type) {
    var lvl = labIs('omega') ? labLv('om_grandprix') : 0;
    if (!lvl) return;
    areaBlast(game.ship.x, game.ship.y, (135 + 40 * lvl) * U, 1.1 + 0.8 * lvl, 'rgba(255,184,107,0.95)', true, 0.8 + 0.3 * lvl);
  }

  function omegaCapsule(type, fromCapsule) {
    var lvl = labIs('omega') ? labLv('om_clone') : 0;
    if (!lvl || !fromCapsule) return;
    game.capsuleCounter += 1;
    var every = lvl >= 2 ? 2 : 3;
    if (game.capsuleCounter % every !== 0) return;
    var choices = POWERUP_ORDER.filter(function (t) { return t !== type; });
    var copy = choices[Math.floor(Math.random() * choices.length)];
    activatePowerup(copy, false);
    game.effects[copy] *= lvl >= 2 ? 0.75 : 0.60;
    pushFloater(game.ship.x, game.ship.y - 125 * U, 'ДУБЛЬ: ' + POWERUPS[copy].short, POWERUPS[copy].color, 16);
  }

  function updateLabFeatures(dt) {
    if (state !== 'playing') return;
    if (lab.rewardPending && !adPending) { if (openDailyReward()) return; }
    updateRaiderScheduler(dt);
    var id = activeShip().id;
    game.dashCD = Math.max(0, game.dashCD - dt);
    game.arcCooldown = Math.max(0, game.arcCooldown - dt);
    game.overdriveTimer = Math.max(0, game.overdriveTimer - dt);
    game.retaliateTimer = Math.max(0, game.retaliateTimer - dt);
    game.ramCooldown = Math.max(0, game.ramCooldown - dt);
    game.bossMarkTimer = Math.max(0, game.bossMarkTimer - dt);

    // Миражи Разведчика.
    for (var m = game.mirages.length - 1; m >= 0; m--) {
      var mir = game.mirages[m];
      mir.t -= dt;
      if (mir.t <= 0) {
        game.mirages.splice(m, 1);
        areaBlast(mir.x, mir.y, (90 + 18 * mir.lvl) * U, 1.2 + 0.8 * mir.lvl, 'rgba(185,160,255,0.9)', mir.lvl >= 2, 0.45);
      }
    }

    // Плазменный след: короткие ожоговые пятна за движущимся Разведчиком.
    var trailLvl = labIs('scout') ? labLv('sc_trail') : 0;
    if (trailLvl > 0) {
      var moved = game.lastTrailX == null ? 99 : Math.abs(game.ship.x - game.lastTrailX) + Math.abs(game.ship.y - game.lastTrailY);
      game.trailTimer -= dt;
      if (moved > 0.7 && game.trailTimer <= 0) {
        game.trailTimer = 0.105;
        game.trails.push({ x: game.ship.x, y: game.ship.y + game.ship.h * 0.22, t: 0.82, max: 0.82, lvl: trailLvl });
        game.lastTrailX = game.ship.x; game.lastTrailY = game.ship.y;
      }
    }
    for (var t = game.trails.length - 1; t >= 0; t--) {
      var trl = game.trails[t]; trl.t -= dt;
      if (trl.t <= 0) { game.trails.splice(t, 1); continue; }
      var burnRadius = (24 + 7 * trl.lvl) * U;
      var around = game.asteroids.slice();
      for (var ai = 0; ai < around.length; ai++) {
        var at = around[ai];
        if (at.decor || at.burnTrailCd > 0) continue;
        var ddx = at.x - trl.x, ddy = at.y - trl.y;
        if (ddx * ddx + ddy * ddy <= burnRadius * burnRadius + at.r * at.r) {
          at.burnTrailCd = 0.3;
          hitAsteroid(at, trl.x, trl.y, true, 0.18 * trl.lvl);
        }
      }
    }
    for (var ar = game.asteroids.length - 1; ar >= 0; ar--) {
      var ast = game.asteroids[ar];
      if (ast.burnTrailCd > 0) ast.burnTrailCd = Math.max(0, ast.burnTrailCd - dt);
      if (ast.droneMark > 0) ast.droneMark = Math.max(0, ast.droneMark - dt);
    }

    // Метка снайпера Разведчика.
    var markLvl = labIs('scout') ? labLv('sc_mark') : 0;
    if (markLvl > 0) {
      game.markTimer = Math.max(0, game.markTimer - dt);
      if (game.markTimer <= 0) {
        var candidate = null, bestScore = -1;
        if (game.boss && game.boss.intro <= 0) candidate = game.boss;
        else {
          for (var k = 0; k < game.asteroids.length; k++) {
            var ca = game.asteroids[k];
            if (ca.decor) continue;
            var sc = ca.maxHp * 100 + ca.r;
            if (sc > bestScore) { bestScore = sc; candidate = ca; }
          }
        }
        if (candidate) {
          game.markTarget = candidate; game.markTimer = 4.6;
          pushFloater(candidate.x, candidate.y - (candidate.r || 20), 'ЦЕЛЬ', '#ffd166', 16);
          Sound.ui();
        }
      }
    }

    // Горение от Раскалённого ствола.
    if (labIs('striker')) {
      for (var bi = game.asteroids.length - 1; bi >= 0; bi--) {
        var ba = game.asteroids[bi];
        if (!(ba.burnTimer > 0)) continue;
        ba.burnTimer -= dt; ba.burnTick = (ba.burnTick || 0) + dt;
        if (ba.burnTick >= 0.32) { ba.burnTick -= 0.32; hitAsteroid(ba, ba.x, ba.y, true, 0.24 * (ba.burnLvl || 1)); }
      }
      if (game.boss && game.boss.burnTimer > 0) {
        game.boss.burnTimer -= dt; game.boss.burnTick = (game.boss.burnTick || 0) + dt;
        if (game.boss.burnTick >= 0.32) { game.boss.burnTick -= 0.32; damageBoss(0.24 * (game.boss.burnLvl || 1), game.boss.x, game.boss.y); }
      }
    }

    // Боевое звено Жнеца: синхронный тяжёлый залп по приоритетной цели.
    var squadLvl = labIs('reaper') ? labLv('re_squad') : 0;
    if (squadLvl > 0 && !game.droneRest) {
      game.squadronTimer -= dt;
      if (game.squadronTimer <= 0) {
        var spec = runDroneSpec();
        var target = game.boss && game.boss.intro <= 0 ? { x: game.boss.x, y: game.boss.y } : null;
        if (!target) {
          var bestDist = Infinity;
          for (var q = 0; q < game.asteroids.length; q++) {
            var aa = game.asteroids[q]; if (aa.decor) continue;
            var distq = Math.abs(aa.y - game.ship.y) + Math.abs(aa.x - game.ship.x) * 0.3;
            if (distq < bestDist) { bestDist = distq; target = aa; }
          }
        }
        if (target && spec) {
          game.squadronTimer = squadLvl >= 2 ? 2.8 : 4.2;
          for (var dd = 0; dd < spec.count; dd++) {
            var dp = getDronePos(dd), ddx2 = target.x - dp.x, ddy2 = target.y - dp.y, dl = Math.sqrt(ddx2 * ddx2 + ddy2 * ddy2) || 1;
            var dsp = H * 1.15 + 250;
            game.bullets.push({ x: dp.x, y: dp.y, prevX: dp.x, prevY: dp.y, vx: ddx2 / dl * dsp, vy: ddy2 / dl * dsp, dead: false, drone: true, droneIndex: dd, style: 'drone', damage: (2.0 + 1.2 * squadLvl) * spec.damage, len: 46 * U, width: 6 * U, core: 5 * U, r: 8 * U, rgb: '255,150,220', hot: '255,240,250' });
          }
          Sound.comboUp();
        }
      }
    }

    // Чёрная дыра Сингулярности.
    if (game.blackhole) {
      var bh = game.blackhole; bh.t -= dt;
      var bx = bh.x, by = bh.y, pr = (260 + 35 * bh.lvl) * U;
      for (var hs = 0; hs < game.asteroids.length; hs++) {
        var ha = game.asteroids[hs]; if (ha.decor) continue;
        var hdx = bx - ha.x, hdy = by - ha.y, hd = Math.sqrt(hdx * hdx + hdy * hdy) || 1;
        if (hd < pr) { ha.x += hdx / hd * Math.min(hd, (220 + 35 * bh.lvl) * U * dt); ha.y += hdy / hd * Math.min(hd, (220 + 35 * bh.lvl) * U * dt); }
      }
      for (var hb = 0; hb < game.bossShots.length; hb++) {
        var hshot = game.bossShots[hb], hdx2 = bx - hshot.x, hdy2 = by - hshot.y, hd2 = Math.sqrt(hdx2 * hdx2 + hdy2 * hdy2) || 1;
        if (hd2 < pr) { hshot.x += hdx2 / hd2 * (170 * U * dt); hshot.y += hdy2 / hd2 * (170 * U * dt); }
      }
      if (bh.t <= 0) { game.blackhole = null; areaBlast(bx, by, (220 + 30 * bh.lvl) * U, 2.4 + 1.8 * bh.lvl, 'rgba(180,130,255,0.95)', true, 1.2 + 0.5 * bh.lvl); }
    }

    // «Эхо щитовой волны» Стража: ручной щит — это взрывная волна, поэтому
    // усиление тоже волновое: через 0.55 с после основного взрыва расходится
    // второе кольцо из той же точки. Оно добивает новых врагов, сносит успевшие
    // появиться снаряды босса и бьёт по его броне.
    for (var eh = game.echoWaves.length - 1; eh >= 0; eh--) {
      var wave = game.echoWaves[eh];
      wave.t -= dt;
      if (wave.t <= 0) {
        game.echoWaves.splice(eh, 1);
        areaBlast(wave.x, wave.y, (118 + 38 * wave.lvl) * U, 0.95 + 0.95 * wave.lvl, 'rgba(130,255,240,0.94)', true, 0.75 + 0.45 * wave.lvl);
        Sound.shield();
      }
    }

    // Полярность Сингулярности.
    var polLvl = labIs('singularity') ? labLv('si_polarity') : 0;
    if (polLvl > 0) {
      game.polarityTimer -= dt;
      if (game.polarityTimer <= 0) {
        game.polarityHeavy = !game.polarityHeavy; game.polarityTimer = polLvl >= 2 ? 5.2 : 6.5;
        pushFloater(game.ship.x, game.ship.y - 70 * U, game.polarityHeavy ? 'ТЯЖЁЛАЯ ПОЛЯРНОСТЬ' : 'БЫСТРАЯ ПОЛЯРНОСТЬ', game.polarityHeavy ? '#ffd166' : '#7df3ff', 15);
      }
    }
  }

  function renderRelicDraft() {
    if (!el.relicChoices) return;
    var lang = I18N.getLanguage() === 'en' ? 'en' : 'ru';
    var en = lang === 'en';
    if (el.relicEyebrow) el.relicEyebrow.textContent = en ? ('BOSS DEFEATED · SECTOR ' + (game.sector + 1)) : ('БОСС ПОВЕРЖЕН · СЕКТОР ' + (game.sector + 1));
    if (el.relicTitle) el.relicTitle.textContent = en ? 'CHOOSE AN UPGRADE' : 'ВЫБЕРИ УЛУЧШЕНИЕ';
    if (el.relicLead) el.relicLead.textContent = en
      ? ('Pick one upgrade for ' + activeShip().name + '. The next choice comes after the next boss.')
      : ('Выбери одно улучшение для корабля «' + activeShip().name + '». Следующий выбор — после следующего босса.');
    if (el.relicHint) el.relicHint.textContent = en
      ? 'Only upgrades of the selected ship are offered. Each one changes its tactics.'
      : 'Предлагаются только улучшения выбранного корабля. Каждое меняет его тактику.';
    el.relicChoices.innerHTML = '';
    for (var i = 0; i < game.relicChoices.length; i++) {
      var def = LAB_RELICS.filter(function (r) { return r.id === game.relicChoices[i]; })[0];
      if (!def) continue;
      var lvl = relicLevel(def.id);
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'lab-relic-card';
      btn.setAttribute('data-relic-id', def.id);
      btn.style.setProperty('--c', def.color);
      btn.innerHTML = '<span class="relic-glyph" aria-hidden="true">' + def.glyph + '</span>'
        + '<span class="relic-kicker">' + (en ? 'SHIP UPGRADE' : 'УЛУЧШЕНИЕ КОРАБЛЯ') + '</span>'
        + '<b class="relic-name">' + labText(def.title, lang) + '</b>'
        + '<span class="relic-desc">' + labText(def.desc, lang) + '</span>'
        + '<span class="relic-level">' + (en ? 'LEVEL ' : 'УРОВЕНЬ ') + lvl + ' → ' + (lvl + 1) + '</span>'
        + '<span class="relic-pips" aria-hidden="true">';
      for (var p = 0; p < def.max; p++) btn.innerHTML += '<i class="' + (p < lvl + 1 ? 'on' : '') + '"></i>';
      btn.innerHTML += '</span>';
      el.relicChoices.appendChild(btn);
    }
  }

  function announceSectorAnomaly() {
    var list = activeAnomalies();
    if (!list.length) return;
    var lang = I18N.getLanguage() === 'en' ? 'en' : 'ru';
    var names = [], texts = [];
    for (var i = 0; i < list.length; i++) { names.push(labText(list[i].title, lang)); texts.push(labText(list[i].text, lang)); }
    showToast((lang === 'en' ? 'Sector threat: ' : 'Угроза сектора: ') + names.join(' + ') + ' — ' + texts.join(' · '), 4200);
  }

  function openRelicDraft() {
    if (state !== 'playing') return false;
    var pool = [];
    var shipId = activeShip().id;
    for (var i = 0; i < LAB_RELICS.length; i++) if (LAB_RELICS[i].ship === shipId && relicLevel(LAB_RELICS[i].id) < LAB_RELICS[i].max) pool.push(LAB_RELICS[i].id);
    for (var j = pool.length - 1; j > 0; j--) {
      var k = Math.floor(Math.random() * (j + 1));
      var swap = pool[j]; pool[j] = pool[k]; pool[k] = swap;
    }
    game.relicChoices = pool.slice(0, Math.min(3, pool.length));
    if (!game.relicChoices.length) return false;
    state = 'draft';
    game.invuln = Math.max(game.invuln, 2.4);
    keys.clear();
    input.drag = null;
    input.keyVX = 0;
    input.keyVY = 0;
    pausedReasons.clear();
    Platform.gameplayStop();
    renderRelicDraft();
    hideAllScreens();
    el.relicScreen.classList.remove('hidden');
    blurActiveElement();
    return true;
  }

  function chooseRelic(id) {
    if (state !== 'draft') return false;
    if (game.relicChoices.indexOf(id) === -1) return false;
    var def = LAB_RELICS.filter(function (r) { return r.id === id; })[0];
    if (!def || relicLevel(id) >= def.max) return false;
    game.relics[id] = relicLevel(id) + 1;
    game.relicChoices = [];
    el.relicScreen.classList.add('hidden');
    state = 'playing';
    game.invuln = Math.max(game.invuln, 2.0);
    game.fireTimer = Math.min(game.fireTimer, 0.12);
    Platform.gameplayStart();
    labHudKey = '';
    updateHud(true);
    Sound.powerup();
    showToast((I18N.getLanguage() === 'en' ? 'Module installed: ' : 'Модуль установлен: ') + labText(def.title), 1800);
    announceSectorAnomaly();
    return true;
  }

  function renderGoalsScreen() {
    if (!el.goalsScreen) return;
    var en = I18N.getLanguage() === 'en';
    if (el.goalsEyebrow) el.goalsEyebrow.textContent = en ? 'PILOT LABORATORY' : 'ЛАБОРАТОРИЯ ПИЛОТА';
    if (el.goalsTitle) el.goalsTitle.textContent = en ? 'GOALS AND TRIALS' : 'ЦЕЛИ И ИСПЫТАНИЯ';
    if (el.dailyTitle) el.dailyTitle.textContent = en ? 'DAILY CONTRACTS' : 'КОНТРАКТЫ ДНЯ';
    if (el.dailyResetNote) el.dailyResetNote.textContent = en ? 'Reset every day' : 'Обновляются каждый день';
    if (el.masteryTitle) el.masteryTitle.textContent = en ? 'SHIP MASTERY' : 'МАСТЕРСТВО КОРАБЛЕЙ';
    if (el.masteryNote) el.masteryNote.textContent = en ? 'Stars mark mastery only, with no damage bonuses' : 'Звёзды — только знак мастерства, без бонусов к урону';
    if (el.btnGoalsPlay) el.btnGoalsPlay.textContent = en ? 'PLAY' : 'ИГРАТЬ';
    if (el.btnGoalsBack) el.btnGoalsBack.textContent = en ? 'BACK' : 'НАЗАД';
    if (el.dailyResetPanel) {
      var canOfferReset = lab.claimed;
      el.dailyResetPanel.classList.toggle('hidden', !canOfferReset);
      el.dailyResetPanel.classList.toggle('is-ready', canOfferReset && lab.resetReady);
      el.dailyResetPanel.classList.toggle('is-locked', canOfferReset && !lab.resetReady);
      if (canOfferReset) {
        if (el.dailyResetTitle) el.dailyResetTitle.textContent = lab.resetReady ? (en ? 'Another warp for one rewarded ad!' : 'Ещё один варп за одну рекламу!') : (en ? 'Your warp is ready' : 'Твой варп уже готов');
        if (el.dailyResetSub) el.dailyResetSub.textContent = lab.resetReady
          ? (en ? 'Warp used. Watch a rewarded ad to reset today\'s three tasks and complete them again.' : 'Варп использован. Посмотри рекламу за награду — задания дня сбросятся, и их можно выполнить заново.')
          : (en ? 'Use the warp jump in the main menu first. After that a reset-tasks-for-an-ad button will appear here.' : 'Сначала используй варп-прыжок в главном меню. После него здесь появится кнопка сброса заданий за рекламу.');
        if (el.btnDailyResetAd) {
          el.btnDailyResetAd.classList.toggle('hidden', !lab.resetReady);
          el.btnDailyResetAd.disabled = labAdPending;
          el.btnDailyResetAd.textContent = labAdPending ? (en ? 'LOADING AD…' : 'ЗАГРУЖАЕМ РЕКЛАМУ…') : (en ? 'WATCH AD · RESET TASKS' : 'СМОТРЕТЬ РЕКЛАМУ · СБРОСИТЬ ЗАДАНИЯ');
        }
        if (el.dailyResetNote) el.dailyResetNote.textContent = lab.resetReady
          ? (en ? 'After resetting, complete the three tasks again OR watch another ad to earn the next warp jump.' : 'После сброса снова выполни три задания ИЛИ посмотри рекламу, чтобы получить следующий варп-прыжок.')
          : (en ? 'One warp charge gives one reset opportunity. The reset itself does not grant a charge.' : 'Один использованный варп открывает один сброс. Сама реклама-сброс варп-заряд не начисляет.');
      }
    }
    var done = labDoneToday();
    var daysWord = en ? 'days' : 'дн.';
    if (el.goalsSummary) {
      el.goalsSummary.innerHTML = '<span class="goal-pill"><b>' + done + ' / 3</b> ' + (en ? 'today' : 'сегодня') + '</span>'
        + '<span class="goal-pill"><b>◈ ' + lab.dailyStars + '</b> ' + (en ? 'contract stars' : 'звёзд за контракты') + '</span>'
        + '<span class="goal-pill"><b>♨ ' + lab.streak + ' ' + daysWord + '</b> ' + (en ? 'streak' : 'серия') + '</span>'
        + '<span class="goal-pill"><b>★ ' + labMasteryTotal() + ' / ' + (SHIPS.length * LAB_MASTERY_STEPS.length) + '</b> ' + (en ? 'ship mastery' : 'мастерство кораблей') + '</span>';
    }
    if (el.dailyContracts) {
      el.dailyContracts.innerHTML = '';
      var tasks = labTasksToday();
      for (var i = 0; i < tasks.length; i++) {
        var task = tasks[i], value = lab.claimed ? task.target : Math.min(task.target, labTaskProgress(task)), ok = value >= task.target;
        var pct = Math.round(value / task.target * 100);
        var card = document.createElement('div');
        card.className = 'contract-card ' + (ok ? 'done' : '') + (task.id === 'boss' ? ' contract-card--feat' : '');
        card.innerHTML = '<span class="contract-tier">' + labText(task.tier, en ? 'en' : 'ru') + '</span>'
          + '<b class="contract-name">' + (ok ? '✓ ' : '') + labText(task.title, en ? 'en' : 'ru') + '</b>'
          + '<span class="contract-progress"><i style="width:' + pct + '%"></i></span>'
          + '<span class="contract-count">' + value + ' / ' + task.target + '</span>';
        el.dailyContracts.appendChild(card);
      }
    }
    if (el.masteryGrid) {
      el.masteryGrid.innerHTML = '';
      for (var s = 0; s < SHIPS.length; s++) {
        var def = SHIPS[s], unlocked = isShipUnlocked(s), bestBosses = Math.max(0, Number(lab.shipBest[def.id]) || 0), stars = labMasteryStars(bestBosses);
        var cardEl = document.createElement('div');
        cardEl.className = 'mastery-card ' + (unlocked ? '' : 'locked ') + (stars === LAB_MASTERY_STEPS.length ? 'mastered' : '');
        var marks = '';
        for (var st = 0; st < LAB_MASTERY_STEPS.length; st++) {
          marks += '<span class="mastery-star ' + (st < stars ? 'on' : '') + '">★</span>';
        }
        cardEl.innerHTML = '<div class="mastery-top"><b>' + def.name + '</b><span class="mastery-stars" aria-label="' + stars + ' / 3">' + marks + '</span></div>'
          + '<span class="mastery-progress">' + (unlocked
            ? (en ? 'Best run: ' + bestBosses + ' bosses' : 'Лучший забег: боссов ' + bestBosses)
            : (en ? 'Ship not unlocked yet' : 'Корабль ещё не открыт')) + '</span>'
          + '<span class="mastery-hint">' + (en ? '★ 1 boss · ★★ 3 · ★★★ 5 in one run' : '★ 1 босс · ★★ 3 · ★★★ 5 за один забег') + '</span>';
        el.masteryGrid.appendChild(cardEl);
      }
    }
  }

  function renderMenuDailyBanner() {
    if (!el.menuDaily) return;
    ensureLabDay();
    var en = I18N.getLanguage() === 'en';
    var claimed = lab.claimed, done = labDoneToday(), viaAd = claimed && lab.rewardMode === 'ad';
    el.menuDaily.classList.toggle('is-claimed', claimed);
    el.menuDaily.classList.toggle('is-video-reward', viaAd);
    el.menuDaily.classList.toggle('is-reset-ready', claimed && lab.resetReady);
    if (el.menuDailyKicker) el.menuDailyKicker.textContent = claimed ? (lab.resetReady ? (en ? 'WARP USED · RESET AVAILABLE' : 'ВАРП ИСПОЛЬЗОВАН · СБРОС ДОСТУПЕН') : (viaAd ? (en ? 'REWARD RECEIVED · AD' : 'НАГРАДА ПОЛУЧЕНА · РЕКЛАМА') : (en ? 'REWARD RECEIVED · TASKS' : 'НАГРАДА ПОЛУЧЕНА · ЗАДАНИЯ'))) : (en ? 'DAILY CHALLENGE' : 'ЕЖЕДНЕВНЫЙ ВЫЗОВ');
    if (el.menuDailyProgress) el.menuDailyProgress.textContent = claimed ? '✓ 3 / 3' : (done + ' / 3');
    if (el.menuDailyTitle) el.menuDailyTitle.textContent = claimed && lab.resetReady
      ? (en ? 'Another warp? Reset tasks for an ad' : 'Ещё один варп? Сбрось задания за рекламу')
      : claimed
      ? (en ? 'Today\'s warp charge is already yours' : 'Варп-заряд уже твой')
      : (en ? '3 tasks → one warp jump' : '3 задания → варп-прыжок');
    if (el.menuDailySub) el.menuDailySub.textContent = claimed && lab.resetReady
      ? (en ? 'Open Tasks — the bright reset button is there. Then finish the new tasks or watch an ad again.' : 'Открой задания — большая кнопка сброса там. Новый круг снова даёт варп.')
      : claimed
      ? (viaAd ? (en ? 'All tasks credited. No second reward today.' : 'Все задания засчитаны. Второй награды сегодня нет.') : (en ? 'Tasks complete. An ad today will not add a second charge.' : 'Задания выполнены. Реклама сегодня не даст второй заряд.'))
      : (en ? 'Return to the sector of your last death — with tasks or one ad.' : 'Возврат в сектор последней гибели — заданиями или рекламой.');
    if (el.menuDailyPips) {
      var pips = el.menuDailyPips.querySelectorAll('i');
      for (var i = 0; i < pips.length; i++) pips[i].classList.toggle('on', claimed || i < done);
    }
    if (el.menuDailyRule) el.menuDailyRule.textContent = claimed && lab.resetReady
      ? (en ? 'Reset is inside Tasks. One used warp gives one ad reset.' : 'Сброс — в разделе «Задания». Один варп = один сброс за рекламу.')
      : en
      ? 'Tasks OR one ad · one warp per day.'
      : 'Задания ИЛИ реклама · один варп в день.';
    if (el.btnMenuDailyGoals) el.btnMenuDailyGoals.textContent = claimed && lab.resetReady ? (en ? 'RESET TASKS FOR AN AD →' : 'СБРОС ЗАДАНИЙ ЗА РЕКЛАМУ →') : (claimed ? (en ? 'VIEW TASKS' : 'ПОСМОТРЕТЬ ЗАДАНИЯ') : (en ? 'TASKS' : 'К ЗАДАНИЯМ'));
    if (el.btnMenuDailyAd) {
      el.btnMenuDailyAd.classList.toggle('hidden', claimed);
      el.btnMenuDailyAd.disabled = labAdPending;
      el.btnMenuDailyAd.textContent = labAdPending ? (en ? 'LOADING…' : 'ЗАГРУЗКА…') : (en ? 'AD → WARP' : 'РЕКЛАМА → ВАРП');
    }
  }

  async function watchAdForDailyReward() {
    if (labAdPending || state !== 'menu') return false;
    ensureLabDay();
    if (lab.claimed) { renderMenuDailyBanner(); return false; }
    labAdPending = true;
    renderMenuDailyBanner();
    var result = null;
    try { result = await Platform.showRewardedAd(); } catch (err) { result = null; }
    labAdPending = false;
    if (result && result.rewarded) {
      ensureLabDay();
      if (!lab.claimed && labGrantDailyReward('ad')) {
        lab.rewardPending = false;
        saveLab();
        refreshLabMenu();
        openDailyReward(true);
        return true;
      }
    }
    refreshLabMenu();
    if (!lab.claimed) showToast(I18N.getLanguage() === 'en' ? 'Rewarded ad was not completed. No warp charge was granted.' : 'Реклама за награду не просмотрена. Варп-заряд не начислен.', 2600);
    return false;
  }

  async function watchAdToResetDailyTasks() {
    if (labAdPending || state !== 'menu' || !(lab.claimed && lab.resetReady)) return false;
    labAdPending = true;
    renderGoalsScreen();
    renderMenuDailyBanner();
    var result = null;
    try { result = await Platform.showRewardedAd(); } catch (err) { result = null; }
    labAdPending = false;
    ensureLabDay();
    if (result && result.rewarded && lab.claimed && lab.resetReady) {
      lab.claimed = false;
      lab.rewardMode = '';
      lab.resetReady = false;
      lab.rewardPending = false;
      lab.counters = labEmptyCounters();
      saveLab();
      Sound.unlockShip();
      showToast(I18N.getLanguage() === 'en' ? 'Daily tasks reset! Complete them again or watch a rewarded ad for the next warp.' : 'Задания дня сброшены! Выполни их снова или посмотри рекламу за следующий варп.', 3800);
      renderGoalsScreen();
      refreshLabMenu();
      return true;
    }
    renderGoalsScreen();
    refreshLabMenu();
    if (lab.claimed && lab.resetReady) showToast(I18N.getLanguage() === 'en' ? 'Rewarded ad was not completed. Tasks were not reset.' : 'Реклама за сброс не просмотрена. Задания не сброшены.', 2700);
    return false;
  }

  function renderWarpMenu() {
    if (!el.btnWarpMenu || !el.warpLabel) return;
    ensureLabDay();
    var hasCharge = lab.warpTokens > 0;
    var canShow = hasCharge;
    var hasTarget = lab.hasLastDeath && lab.lastDeathSector > 0;
    if (el.warpMenuFrame) el.warpMenuFrame.classList.toggle('hidden', !canShow);
    if (el.menuDailyRow) el.menuDailyRow.classList.toggle('has-warp', canShow);
    if (!canShow) return;
    if (el.warpMenuFrame) {
      el.warpMenuFrame.classList.toggle('is-waiting', !hasTarget);
      el.warpMenuFrame.classList.toggle('is-ready', hasTarget);
    }
    var en = I18N.getLanguage() === 'en';
    var caption = en ? 'Return to the sector where your flight ended' : 'Вернуться в сектор, где оборвался твой полёт';
    if (el.warpArt) {
      el.warpArt.src = en ? 'assets/warp-jump-button-en.svg' : 'assets/warp-jump-button-ru.svg';
      el.warpArt.alt = en ? 'Warp jump button — a ship entering a glowing portal' : 'Кнопка варп-прыжка — корабль входит в сияющий портал';
    }
    if (!hasTarget) {
      // Заряд уже есть, но игрок ещё не погиб в секторе дальше первого.
      // Кнопку не прячем: показываем красивую рамку и ясно объясняем, что нужно для прыжка.
      el.warpLabel.textContent = en ? ('×' + lab.warpTokens + ' · awaiting fall') : ('×' + lab.warpTokens + ' · ждёт гибели');
      var waitCaption = en ? 'Reach sector 2 and fall there — the warp will bring you back' : 'Дойди до сектора 2 и погибни там — варп вернёт тебя туда';
      if (el.warpCaption) el.warpCaption.textContent = waitCaption;
      el.btnWarpMenu.title = en ? 'Warp charge is saved. Reach sector 2 and fall there; this button will return you to that sector.' : 'Варп-заряд сохранён. Дойди до сектора 2 и погибни там — эта кнопка вернёт тебя в тот сектор.';
      el.btnWarpMenu.setAttribute('aria-label', waitCaption + (en ? '. Warp charges: ' : '. Варп-зарядов: ') + lab.warpTokens);
      return;
    }
    var sector = lab.lastDeathSector + 1;
    el.warpLabel.textContent = en
      ? ('sector ' + sector + ' · ×' + lab.warpTokens)
      : ('сектор ' + sector + ' · ×' + lab.warpTokens);
    if (el.warpCaption) el.warpCaption.textContent = caption;
    el.btnWarpMenu.title = caption + (en
      ? '. Spend one warp charge to start again in sector ' + sector
      : '. Один заряд перенесёт тебя сразу в сектор ' + sector);
    el.btnWarpMenu.setAttribute('aria-label', caption + (en ? '. Warp charges: ' : '. Варп-зарядов: ') + lab.warpTokens + (en ? ', sector ' : ', сектор ') + sector);
  }

  function renderDailyReward() {
    var en = I18N.getLanguage() === 'en';
    var viaAd = lab.rewardMode === 'ad';
    if (el.dailyRewardEyebrow) el.dailyRewardEyebrow.textContent = viaAd ? (en ? 'REWARDED AD WATCHED · TASKS ACCEPTED' : 'РЕКЛАМА ПРОСМОТРЕНА · ЗАДАНИЯ ЗАСЧИТАНЫ') : (en ? 'DAILY CONTRACTS COMPLETE' : 'ЕЖЕДНЕВНЫЕ КОНТРАКТЫ ВЫПОЛНЕНЫ');
    if (el.dailyRewardTitle) el.dailyRewardTitle.textContent = viaAd ? (en ? 'WARP READY!' : 'ВАРП ГОТОВ!') : (en ? 'DAY CLEARED!' : 'ДЕНЬ ЗАКРЫТ!');
    if (el.dailyRewardLead) el.dailyRewardLead.textContent = viaAd ? (en ? 'All three tasks are counted as complete. One warp charge is yours — the second reward for today is not available.' : 'Все три задания засчитаны. Один варп-заряд твой — второй награды за сегодня не будет.') : (en ? 'All three contracts are done. Space rewards you with a warp charge. Watching an ad today will not add a second one.' : 'Все три задания выполнены. Космос награждает тебя варп-зарядом. Реклама сегодня больше не даст второй заряд.');
    if (el.dailyRewardAmount) el.dailyRewardAmount.textContent = en ? '+1 WARP CHARGE' : '+1 ВАРП-ЗАРЯД';
    if (el.dailyRewardUse) el.dailyRewardUse.textContent = en ? 'One jump straight to the sector of your last death' : 'Один прыжок сразу к сектору последней гибели';
    if (el.dailyRewardStreak) el.dailyRewardStreak.textContent = en ? ('Streak: ' + lab.streak + ' d. · Warp charges: ' + lab.warpTokens) : ('Серия: ' + lab.streak + ' дн. · Варп-зарядов: ' + lab.warpTokens);
    if (el.btnDailyRewardClaim) el.btnDailyRewardClaim.textContent = en ? 'CLAIM REWARD' : 'ЗАБРАТЬ НАГРАДУ';
    if (el.dailyRewardFoot) el.dailyRewardFoot.textContent = en ? 'A warp button will appear in the main menu. A charge is spent only when used and persists across days. One reward per day: tasks OR ad.' : 'Кнопка варп-прыжка появится в главном меню. Заряд тратится только при использовании и сохраняется между днями. Награда одна на день: задания ИЛИ реклама.';
  }

  function openDailyReward(fromMenu) {
    var fromTask = state === 'playing' && !adPending && lab.rewardPending;
    var fromAd = !!fromMenu && state === 'menu' && lab.claimed;
    if (!fromTask && !fromAd) return false;
    dailyRewardReturnState = fromMenu ? 'menu' : 'playing';
    lab.rewardPending = false;
    saveLab();
    state = 'reward';
    keys.clear(); input.drag = null; input.keyVX = 0; input.keyVY = 0;
    pausedReasons.clear();
    Platform.gameplayStop();
    renderDailyReward();
    el.dailyRewardScreen.classList.remove('hidden');
    var panel = el.dailyRewardScreen.querySelector('.daily-reward-panel');
    if (panel) { panel.classList.remove('is-showing'); void panel.offsetWidth; panel.classList.add('is-showing'); }
    Sound.unlockShip();
    return true;
  }

  function dismissDailyReward() {
    if (state !== 'reward') return false;
    el.dailyRewardScreen.classList.add('hidden');
    state = dailyRewardReturnState === 'menu' ? 'menu' : 'playing';
    if (state === 'playing') {
      game.invuln = Math.max(game.invuln, 2.2);
      game.fireTimer = Math.min(game.fireTimer, 0.1);
      Platform.gameplayStart();
    }
    refreshLabMenu();
    updateHud(true);
    return true;
  }

  function startLabWarpRun() {
    if (state !== 'menu' || lab.warpTokens <= 0) return false;
    if (!lab.hasLastDeath || lab.lastDeathSector <= 0) {
      showToast(I18N.getLanguage() === 'en'
        ? 'Warp charge saved. Reach sector 2 and fall there — then the button will return you to that sector.'
        : 'Варп-заряд сохранён. Дойди до сектора 2 и погибни там — тогда кнопка вернёт тебя в тот сектор.', 3400);
      return false;
    }
    var target = Math.max(1, Math.min(999, lab.lastDeathSector));
    lab.warpTokens -= 1;
    if (lab.claimed) lab.resetReady = true;
    saveLab();
    Sound.unlock();
    startRun();
    game.bossesDefeated = target;
    game.time = target * CFG.sectorWaves * CFG.waveSeconds;
    game.wave = Math.floor(game.time / CFG.waveSeconds) + 1;
    game.spawnTimer = 0.8;
    game.invuln = Math.max(game.invuln, 3.0);
    game.hazardList = ['storm'];
    onSectorReached(target);
    refreshLabMenu();
    updateHud(true);
    pushFloater(game.ship.x, game.ship.y - 90 * U, (I18N.getLanguage() === 'en' ? 'WARP · SECTOR ' : 'ВАРП · СЕКТОР ') + (target + 1), '#e0c2ff', 21);
    showToast((I18N.getLanguage() === 'en' ? 'Warp jump complete! Sector ' : 'Варп-прыжок выполнен! Сектор ') + (target + 1), 2800);
    return true;
  }

  function refreshLabMenu() {
    if (!el.goalsLabel) return;
    ensureLabDay();
    var en = I18N.getLanguage() === 'en';
    var done = labDoneToday();
    el.goalsLabel.textContent = (en ? 'Goals' : 'Цели') + ': ' + done + '/3 · ◈ ' + lab.dailyStars + ' · ★ ' + labMasteryTotal();
    renderMenuDailyBanner();
    renderWarpMenu();
  }

  function refreshLabLocalization() {
    refreshLabMenu();
    if (el.goalsScreen && !el.goalsScreen.classList.contains('hidden')) renderGoalsScreen();
    if (el.dailyRewardScreen && !el.dailyRewardScreen.classList.contains('hidden')) renderDailyReward();
    if (state === 'draft') renderRelicDraft();
    labHudKey = '';
    renderLabHud(true);
  }

  function openGoalsScreen() {
    if (state !== 'menu' || !el.goalsScreen) return;
    ensureLabDay();
    renderGoalsScreen();
    el.goalsScreen.classList.remove('hidden');
    blurActiveElement();
  }

  function closeGoalsScreen() {
    if (!el.goalsScreen) return;
    el.goalsScreen.classList.add('hidden');
    refreshLabMenu();
  }

  function renderLabHud(force) {
    if (!el.hud || !el.anomalyChip || !el.relicList) return;
    var key = String(game.sector) + '|' + JSON.stringify(game.relics || {});
    if (!force && key === labHudKey) return;
    labHudKey = key;
    var an = activeAnomalies(), hazard = an[0];
    var lang = I18N.getLanguage() === 'en' ? 'en' : 'ru';
    el.anomalyChip.textContent = hazard.glyph + ' ' + labText(hazard.title, lang).toUpperCase();
    el.anomalyChip.title = labText(hazard.text, lang);
    el.anomalyChip.style.setProperty('--c', hazard.color || '#7df3ff');
    el.anomalyChip.classList.remove('hidden');
    el.relicList.innerHTML = '';
    for (var r = 0; r < LAB_RELICS.length; r++) {
      var def = LAB_RELICS[r], level = relicLevel(def.id);
      if (!level) continue;
      var chip = document.createElement('span');
      chip.className = 'relic-hud-chip';
      chip.style.setProperty('--c', def.color);
      chip.textContent = def.glyph + ' ' + level;
      chip.title = labText(def.title) + ' · ' + level + '/' + def.max;
      el.relicList.appendChild(chip);
    }
  }

  function hideAllScreens() {
    el.menu.classList.add('hidden');
    if (el.dailyRewardScreen) el.dailyRewardScreen.classList.add('hidden');
    if (el.relicScreen) el.relicScreen.classList.add('hidden');
    if (el.goalsScreen) el.goalsScreen.classList.add('hidden');
    if (el.ships) el.ships.classList.add('hidden');
    if (el.soundScreen) el.soundScreen.classList.add('hidden');
    if (el.resetConfirm) el.resetConfirm.classList.add('hidden');
    el.pause.classList.add('hidden');
    if (adCountdownActive) cancelAdResumeCountdown();
    else if (el.adCountdown) el.adCountdown.classList.add('hidden');
    el.over.classList.add('hidden');
    Music.stopPreview();
  }

  function resetRun() {
    game.time = 0;
    game.score = 0;
    game.combo = 0;
    game.comboTimer = 0;
    game.energy = 1;
    game.invuln = 0;
    game.reviveUsed = false;
    game.newRecord = false;
    runRatingFinalized = false;
    ratingLastSubmit = null;
    ratingPendingScore = 0;
    ratingPendingExtra = '';
    game.wave = 1;
    game.sector = 0;
    game.bossesDefeated = 0;
    game.relics = {};
    game.relicChoices = [];
    game.anomalyShownKey = '';
    game.hazardList = ['storm'];
    game.dashTime = 0; game.dashCD = 0; game.dashVX = 0; game.dashVY = 0;
    game.mirages.length = 0; game.trails.length = 0; game.echoWaves.length = 0; game.trailTimer = 0;
    game.lastTrailX = null; game.lastTrailY = null;
    game.markTarget = null; game.markTimer = 0; game.markScan = 1.5;
    game.arcCooldown = 0; game.overdriveTimer = 0; game.retaliateTimer = 0;
    game.ramCooldown = 0; game.squadronTimer = 3.2; game.droneRest = 0; game.droneHeat = 0;
    game.bossMarkTimer = 0; game.capsuleCounter = 0; game.jackpotCounter = 0;
    game.echoCounter = 0; game.blackhole = null; game.syncCharge = 0;
    game.polarityHeavy = true; game.polarityTimer = 6;
    game.raiderAttacks = { scout: 0, raider: 0, dread: 0 };
    game.firstRaiderPlan = buildFirstRaiderPlan();
    game.raiderRareTimer = rand(32, 78);
    labHudKey = '';
    game.boss = null;
    game.bossShots.length = 0;
    game.bgTheme = 0;
    game.bgManual = false;
    game.bgFlow = 0;
    game.warp = null;
    game.bgGrad = null;
    game.spawnTimer = 0.85;
    game.fireTimer = 0;
    game.droneTimers = [0.35, 0.55];
    game.droneShots = [0, 0];
    game.autoShieldCD = 0;
    game.salvoId = 0;
    clearEffects();
    game.spawnPaused = false;
    game.decor.length = 0;
    game.decorTimer = rand(3.5, 7.5) / DECOR_SPAWN_FREQUENCY;
    game.asteroids.length = 0;
    game.bullets.length = 0;
    game.crystals.length = 0;
    game.powerups.length = 0;
    game.particles.length = 0;
    game.rings.length = 0;
    game.floaters.length = 0;
    game.shake = 0;
    game.flash = 0;
    game.ship.tilt = 0;

    if (W > 0) {
      game.ship.x = W / 2;
      game.ship.y = shipMaxY();
      input.targetX = game.ship.x;
      input.targetY = game.ship.y;
    }
    input.drag = null;
    input.mode = 'keys';
    input.keyVX = 0;
    input.keyVY = 0;
    keys.clear();
    pausedReasons.clear();
    clearShipRewards();
  }

  function goMenu() {
    if (adPending) return;
    cancelVkTutorial();
    if (state === 'dead') finalizeRunRating();
    clearTimeout(overTimer);
    overTimer = 0;
    overVisible = false;
    state = 'menu';
    Platform.gameplayStop();
    // Выход в меню из паузы не должен терять рекорд (и лучший сектор).
    if (game.score > best) {
      best = game.score;
      saveBest(best);
    }
    resetRun();
    setOverBusy(false);
    hideAllScreens();
    el.menu.classList.remove('hidden');
    el.hud.classList.add('hidden');
    blurActiveElement();
    updateHud(true);
    if (shipCards.length) refreshShipCards();
    renderRating();
  }

  function startRun() {
    cancelVkTutorial();
    clearTimeout(overTimer);
    overTimer = 0;
    overVisible = false;
    Music.unlock();
    resetRun();
    state = 'playing';
    game.invuln = CFG.startInvuln;
    game.spawnTimer = 0.55;
    game.fireTimer = 0.15;
    hideAllScreens();
    el.hud.classList.remove('hidden');
    blurActiveElement();
    updateHud(true);
    Sound.unlock();
    Platform.gameplayStart();
    Music.update(0.016);
    pushFloater(game.ship.x, game.ship.y - 92 * U, tr('announce.go'), '#a9f8ff', 20);

    // Если окно не в фокусе (например, фокус не вернулся после рекламы) — сразу пауза,
    // чтобы забег не шёл в фоне. Продолжим при возврате фокуса или действии пользователя.
    if (!windowFocused) requestPause('blur');
  }

  /* ======================================================================
   * Обучение VK Games
   *
   * Интерактивный тренировочный полёт без метеоров:
   *   1) игрок двигает корабль — проверяем фактическое смещение;
   *   2) выдаём три кристалла энергии — игрок включает щит;
   *   3) поздравление и запуск обычного забега либо выход в меню.
   * Обучение доступно отдельной кнопкой в главном меню и не меняет рекорд:
   * startRun() сбрасывает тренировочный забег перед обычной игрой.
   * ==================================================================== */

  function cancelVkTutorial() {
    if (!vkTutorial.active) return;
    vkTutorial.active = false;
    vkTutorial.step = -1;
    if (el.tutorial) el.tutorial.classList.add('hidden');
  }

  function setVkTutorialStep(step) {
    vkTutorial.step = step;
    if (!el.tutorial) return;

    if (step === 0) {
      el.tutorialTitle.textContent = tr('tutorial.move.title');
      el.tutorialText.textContent = tr('tutorial.move.text');
    } else if (step === 1) {
      el.tutorialTitle.textContent = tr('tutorial.shield.title');
      el.tutorialText.textContent = tr('tutorial.shield.text');
      // Тренировочный запас энергии: щит можно сразу проверить на деле.
      game.energy = 3;
      updateHud(true);
    } else {
      el.tutorialTitle.textContent = tr('tutorial.done.title');
      el.tutorialText.textContent = tr('tutorial.done.text');
    }

    if (el.tutorialStep) {
      el.tutorialStep.textContent = String(Math.min(step + 1, 3)) + ' / 3';
    }
    if (el.tutorialPlay) el.tutorialPlay.classList.toggle('hidden', step !== 2);
    if (el.tutorialExit) el.tutorialExit.textContent = tr(step === 2 ? 'tutorial.menu' : 'tutorial.skip');
  }

  function startVkTutorial() {
    if (state !== 'menu' || adPending || !el.tutorial) return;
    Sound.unlock();
    Sound.ui();
    startRun();
    vkTutorial.active = true;
    vkTutorial.originX = game.ship.x;
    vkTutorial.originY = game.ship.y;
    game.spawnPaused = true;
    game.time = 0;
    game.wave = 1;
    game.energy = 0;
    game.invuln = 9999; // в тренировке нет метеоров, но исключаем случайный урон
    game.asteroids.length = 0;
    game.bullets.length = 0;
    game.crystals.length = 0;
    game.powerups.length = 0;
    game.particles.length = 0;
    game.rings.length = 0;
    game.floaters.length = 0;
    el.tutorial.classList.remove('hidden');
    setVkTutorialStep(0);
    updateHud(true);
  }

  function leaveVkTutorial(startGame) {
    cancelVkTutorial();
    if (startGame) startRun();
    else goMenu();
  }

  function updateVkTutorial(dt) {
    if (!vkTutorial.active) return;
    // Волны и таймеры шторма в тренировке не идут.
    game.time = 0;
    game.spawnPaused = true;

    if (vkTutorial.step === 0) {
      var dx = game.ship.x - vkTutorial.originX;
      var dy = game.ship.y - vkTutorial.originY;
      var need = Math.max(24, Math.min(W, H) * 0.035);
      if (dx * dx + dy * dy >= need * need) setVkTutorialStep(1);
    } else if (vkTutorial.step === 1 && game.energy < 3) {
      // Игрок нажал «Щит» (Пробел или кнопка): useShield() списал 3 энергии.
      setVkTutorialStep(2);
    }
  }

  function reviveRun() {
    hideGameOver();
    state = 'playing';
    clearEffects();
    game.asteroids.length = 0;
    game.bullets.length = 0;
    game.crystals.length = 0;
    game.powerups.length = 0;
    game.particles.length = 0;
    game.rings.length = 0;
    game.floaters.length = 0;
    game.invuln = CFG.reviveInvuln;
    game.energy = CFG.reviveEnergy;
    game.combo = 0;
    game.comboTimer = 0;
    game.shake = 0.5;
    game.flash = 0.22;
    game.flashColor = '120, 240, 255';
    game.ship.x = W / 2;
    game.ship.y = shipMaxY();
    input.targetX = game.ship.x;
    input.targetY = game.ship.y;
    input.drag = null;
    input.mode = 'keys';
    input.keyVX = 0;
    input.keyVY = 0;
    keys.clear();
    game.spawnTimer = 1.0;
    game.fireTimer = 0.15;
    game.droneTimers = [0.35, 0.55];
    game.droneShots = [0, 0];
    game.autoShieldCD = 0;
    game.bossShots.length = 0;
    if (game.boss) {
      game.boss.intro = Math.max(game.boss.intro || 0, 1.2);
      game.boss.laser = null;
      resetBossTimers(game.boss);
    }
    pausedReasons.clear();

    el.over.classList.add('hidden');
    el.pause.classList.add('hidden');
    el.menu.classList.add('hidden');
    el.hud.classList.remove('hidden');
    blurActiveElement();
    updateHud(true);
    Platform.gameplayStart();
    addRing(game.ship.x, game.ship.y, 12 * U, Math.max(W, H) * 0.5, 0.5, 'rgba(130, 245, 255, 0.9)', 4 * U);
    pushFloater(game.ship.x, game.ship.y - 88 * U, tr('announce.fight'), '#a9f8ff', 22);
    showToast(tr('toast.shipRestored'), 1300);
    Sound.resume();
    Sound.shield();

    // Та же проверка фокуса, что и в startRun(): после рекламы фокус мог не вернуться.
    if (!windowFocused) requestPause('blur');
  }

  function die() {
    if (state !== 'playing') return;
    state = 'dead';
    ensureLabDay();
    lab.lastDeathSector = Math.max(0, Number(game.sector) || 0);
    lab.hasLastDeath = true;
    saveLab();
    refreshLabMenu();
    Platform.gameplayStop();

    Sound.beamOff();
    Sound.death();
    game.shake = 24;
    game.flash = 0.65;
    game.flashColor = '255, 130, 90';
    explodeShip(game.ship.x, game.ship.y);

    game.combo = 0;
    game.comboTimer = 0;
    game.invuln = 0;

    checkShipUnlocks();

    if (game.score > best) {
      best = game.score;
      game.newRecord = true;
      saveBest(best);
    } else {
      game.newRecord = false;
    }

    updateHud(true);
    overVisible = false;
    clearTimeout(overTimer);
    overTimer = setTimeout(function () {
      overTimer = 0;
      if (state === 'dead') showGameOver();
    }, 480);
  }

  function showGameOver() {
    overVisible = true;
    if (el.overEyebrow) {
      el.overEyebrow.textContent = tr('over.eyebrowWave', { wave: game.wave });
    }
    el.overScore.textContent = formatInt(game.score);
    el.overBest.textContent = formatInt(best);
    el.overTime.textContent = formatTime(game.time);
    el.overRecord.classList.toggle('hidden', !game.newRecord);
    el.btnRevive.classList.toggle('hidden', game.reviveUsed || !CFG.reviveEnabled);
    var reviveAvailable = !game.reviveUsed && CFG.reviveEnabled;
    if (!reviveAvailable) finalizeRunRating();
    renderOverRating();
    refreshRating(false);
    setOverBusy(false);
    el.over.classList.remove('hidden');
    updateHud(true);
  }

  function hideGameOver() {
    clearTimeout(overTimer);
    overTimer = 0;
    overVisible = false;
    el.over.classList.add('hidden');
    setOverBusy(false);
  }

  function setOverBusy(busy) {
    el.overBusy.classList.toggle('hidden', !busy);
    el.btnRevive.disabled = busy;
    el.btnRestart.disabled = busy;
    el.btnToMenu.disabled = busy;
  }

  /* ----------------------------------------------------------------------
   * Пауза
   * -------------------------------------------------------------------- */

  function requestPause(reason) {
    if (state !== 'playing') return;
    pausedReasons.add(reason);
    state = 'paused';
    Platform.gameplayStop();
    Sound.suspend();
    if (reason === 'user') el.pause.classList.remove('hidden');
    updateHud(true);
  }

  function clearPause(reason) {
    if (!pausedReasons.has(reason)) return;
    pausedReasons.delete(reason);
    tryResumeFromPause();
  }

  function tryResumeFromPause() {
    if (state !== 'paused' || pausedReasons.size > 0) return;
    // Окно всё ещё не в фокусе — не возобновляем игру. Снимем причину 'blur',
    // когда придёт focus или visibilitychange увидит, что документ активен.
    if (!windowFocused) {
      pausedReasons.add('blur');
      updateHud(true);
      return;
    }
    state = 'playing';
    el.pause.classList.add('hidden');
    blurActiveElement();
    Platform.gameplayStart();
    Sound.resume();
    updateHud(true);
  }

  function resumeFromUserPause() {
    if (state !== 'paused') return;
    Sound.unlock();
    pausedReasons.delete('user');
    if (pausedReasons.size > 0 || !windowFocused) { tryResumeFromPause(); return; }
    startAdResumeCountdown('pause');
  }

  /* ======================================================================
   * Ввод
   * ==================================================================== */

  function onKeyDown(e) {
    var code = e.code;
    var t = e.target;
    var interactive = t && (t.tagName === 'BUTTON' || t.tagName === 'A' || t.tagName === 'SUMMARY' || t.tagName === 'INPUT' || t.tagName === 'TEXTAREA');

    // Пробел/Enter на кнопке и summary должны работать как обычно.
    if (interactive && (code === 'Space' || code === 'Enter')) return;

    // Настройки звука перекрывают меню и паузу: Escape/P закрывают их,
    // а Space/Enter не должны запускать игру за панелью.
    if (isSoundScreenOpen()) {
      if ((code === 'Escape' || code === 'KeyP') && !e.repeat) closeSoundScreen();
      return;
    }
    if (isResetConfirmOpen()) {
      if ((code === 'Escape' || code === 'KeyP') && !e.repeat) closeResetConfirm();
      return;
    }
    if (state === 'reward') {
      if ((code === 'Escape' || code === 'Enter' || code === 'Space' || code === 'KeyP') && !e.repeat) {
        e.preventDefault(); dismissDailyReward();
      }
      return;
    }
    if (state === 'draft') {
      if (code === 'Digit1' || code === 'Numpad1') chooseRelic(game.relicChoices[0]);
      else if (code === 'Digit2' || code === 'Numpad2') chooseRelic(game.relicChoices[1]);
      else if (code === 'Digit3' || code === 'Numpad3') chooseRelic(game.relicChoices[2]);
      return;
    }

    if (state === 'playing') {
      if (code === 'ArrowLeft' || code === 'ArrowRight' || code === 'ArrowUp' || code === 'ArrowDown' || code === 'KeyA' || code === 'KeyD' || code === 'KeyW' || code === 'KeyS') {
        e.preventDefault();
        keys.add(code);
        input.mode = 'keys';
        input.drag = null;
        Sound.unlock();
      } else if (code === 'ShiftLeft' || code === 'ShiftRight') {
        e.preventDefault();
        if (!e.repeat) triggerDash();
      } else if (code === 'Space') {
        e.preventDefault();
        if (e.repeat) return;
        Sound.unlock();
        useShield();
      } else if (code === 'KeyP' || code === 'Escape') {
        if (e.repeat) return;
        requestPause('user');
      }
    } else if (state === 'paused') {
      if ((code === 'KeyP' || code === 'Escape') && !e.repeat) {
        if (pausedReasons.has('user')) resumeFromUserPause();
      }
    } else if (state === 'menu') {
      if (el.goalsScreen && !el.goalsScreen.classList.contains('hidden')) {
        if ((code === 'Escape' || code === 'KeyP') && !e.repeat) closeGoalsScreen();
        return;
      }
      if (isShipsScreenOpen()) {
        // На экране кораблей Enter/Space на карточке обрабатываются кнопкой,
        // Escape/P — возврат в меню (и Space не должен запускать игру за экраном).
        if ((code === 'Escape' || code === 'KeyP') && !e.repeat) closeShipsScreen();
        return;
      }
      if ((code === 'Enter' || code === 'Space') && !e.repeat && !interactive) {
        e.preventDefault();
        Sound.unlock();
        Sound.ui();
        startRun();
      }
    }
  }

  function onKeyUp(e) {
    keys.delete(e.code);
  }

  function onPointerDown(e) {
    if (state !== 'playing') return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    Sound.unlock();
    input.mode = 'pointer';
    input.keyVX = 0;
    input.keyVY = 0;

    if (e.pointerType === 'mouse') {
      input.targetX = e.clientX;
      input.targetY = e.clientY;
      input.drag = null;
    } else {
      // Относительное управление: корабль не прыгает под палец.
      input.drag = {
        id: e.pointerId, startX: e.clientX, startY: e.clientY,
        startShipX: game.ship.x, startShipY: game.ship.y
      };
      input.targetX = game.ship.x;
      input.targetY = game.ship.y;
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    }
    e.preventDefault();
  }

  function onPointerMove(e) {
    if (state !== 'playing') return;
    if (e.pointerType === 'mouse') {
      // Пока игрок удерживает клавишу движения, случайное дрожание мыши
      // не должно отбирать управление. Мышь снова включится после её движения
      // с отпущенными клавишами или после явного клика по полю.
      if (keys.size > 0) return;
      input.mode = 'pointer';
      input.keyVX = 0;
      input.keyVY = 0;
      input.targetX = e.clientX;
      input.targetY = e.clientY;
    } else if (input.drag && input.drag.id === e.pointerId) {
      input.mode = 'pointer';
      input.keyVX = 0;
      input.keyVY = 0;
      input.targetX = input.drag.startShipX + (e.clientX - input.drag.startX) * 1.15;
      input.targetY = input.drag.startShipY + (e.clientY - input.drag.startY) * 1.15;
    }
  }

  function onPointerEnd(e) {
    if (input.drag && input.drag.id === e.pointerId) input.drag = null;
  }

  function bindEvents() {
    // Меню правого клика и системное меню долгого нажатия не должны
    // перекрывать игровое поле (требования Яндекс Игр 1.6.1.8 / 1.6.2.7).
    document.addEventListener('contextmenu', function (e) {
      e.preventDefault();
    });

    el.btnPlay.addEventListener('click', function () {
      if (state !== 'menu') return;
      Sound.unlock();
      Sound.ui();
      startRun();
    });
    if (el.btnTutorial) {
      el.btnTutorial.addEventListener('click', function () { startVkTutorial(); });
    }
    if (el.tutorialPlay) {
      el.tutorialPlay.addEventListener('click', function () {
        if (!vkTutorial.active) return;
        Sound.ui();
        leaveVkTutorial(true);
      });
    }
    if (el.tutorialExit) {
      el.tutorialExit.addEventListener('click', function () {
        if (!vkTutorial.active) return;
        Sound.ui();
        // На первых шагах это «Пропустить» (сразу в обычный забег),
        // на финальном экране — «В меню».
        leaveVkTutorial(vkTutorial.step !== 2);
      });
    }

    if (el.btnShipsMenu) {
      el.btnShipsMenu.addEventListener('click', function () { openShipsScreen(); });
    }
    if (el.btnShipsBack) {
      el.btnShipsBack.addEventListener('click', function () { closeShipsScreen(); });
    }
    if (el.btnShipsPlay) {
      el.btnShipsPlay.addEventListener('click', function () {
        if (state !== 'menu') return;
        Sound.unlock();
        Sound.ui();
        startRun();
      });
    }

    el.btnRestart.addEventListener('click', function () { runRestartFlow(); });
    el.btnRevive.addEventListener('click', function () { runReviveFlow(); });
    el.btnToMenu.addEventListener('click', function () {
      if (adPending) return;
      Sound.ui();
      goMenu();
    });
    if (el.btnRatingAuth) {
      el.btnRatingAuth.addEventListener('click', function () {
        Sound.ui();
        requestRatingAuth();
      });
    }

    el.btnPause.addEventListener('click', function () {
      Sound.ui();
      if (state === 'playing') requestPause('user');
    });
    el.btnResume.addEventListener('click', function () {
      Sound.ui();
      resumeFromUserPause();
    });
    el.btnPauseMenu.addEventListener('click', function () {
      if (adPending) return;
      Sound.ui();
      goMenu();
    });

    el.btnShield.addEventListener('click', function () {
      Sound.unlock();
      useShield();
    });
    if (el.btnDash) {
      el.btnDash.addEventListener('click', function () {
        Sound.unlock();
        triggerDash();
      });
    }

    if (el.btnSoundMenu) {
      el.btnSoundMenu.addEventListener('click', function () { openSoundScreen(); });
    }
    if (el.btnGoalsMenu) {
      el.btnGoalsMenu.addEventListener('click', function () { Sound.ui(); openGoalsScreen(); });
    }
    if (el.btnMenuDailyGoals) {
      el.btnMenuDailyGoals.addEventListener('click', function () { if (labAdPending) return; Sound.unlock(); Sound.ui(); openGoalsScreen(); });
    }
    if (el.btnMenuDailyAd) {
      el.btnMenuDailyAd.addEventListener('click', function () { if (labAdPending || lab.claimed) return; Sound.unlock(); Sound.ui(); watchAdForDailyReward(); });
    }
    if (el.btnDailyResetAd) {
      el.btnDailyResetAd.addEventListener('click', function () { if (labAdPending || !(lab.claimed && lab.resetReady)) return; Sound.unlock(); Sound.ui(); watchAdToResetDailyTasks(); });
    }
    if (el.btnWarpMenu) {
      el.btnWarpMenu.addEventListener('click', function () { Sound.ui(); startLabWarpRun(); });
    }
    if (el.btnDailyRewardClaim) {
      el.btnDailyRewardClaim.addEventListener('click', function () { Sound.ui(); dismissDailyReward(); });
    }
    if (el.btnGoalsBack) {
      el.btnGoalsBack.addEventListener('click', function () { Sound.ui(); closeGoalsScreen(); });
    }
    if (el.btnGoalsPlay) {
      el.btnGoalsPlay.addEventListener('click', function () {
        if (state !== 'menu') return;
        Sound.unlock();
        Sound.ui();
        closeGoalsScreen();
        startRun();
      });
    }
    if (el.relicChoices) {
      el.relicChoices.addEventListener('click', function (e) {
        var btn = e.target && e.target.closest ? e.target.closest('button[data-relic-id]') : null;
        if (btn && state === 'draft') chooseRelic(btn.getAttribute('data-relic-id'));
      });
    }
    if (el.btnSoundPause) {
      el.btnSoundPause.addEventListener('click', function () { openSoundScreen(); });
    }
    if (el.btnSoundBack) {
      el.btnSoundBack.addEventListener('click', function () { closeSoundScreen(); });
    }

    // Сброс прогресса: красная кнопка в меню и подтверждение «Вы уверены?».
    if (el.btnResetProgress) {
      el.btnResetProgress.addEventListener('click', function () {
        Sound.unlock();
        openResetConfirm();
      });
    }
    if (el.btnResetConfirmNo) {
      el.btnResetConfirmNo.addEventListener('click', function () { closeResetConfirm(); });
    }
    if (el.btnResetConfirmYes) {
      el.btnResetConfirmYes.addEventListener('click', function () { confirmResetProgress(); });
    }
    if (el.btnLangMenu) {
      el.btnLangMenu.addEventListener('click', function () {
        Sound.unlock();
        toggleLanguage();
      });
    }
    if (el.btnLangPause) {
      el.btnLangPause.addEventListener('click', function () {
        Sound.unlock();
        toggleLanguage();
      });
    }

    if (el.btnSfxToggle) {
      el.btnSfxToggle.addEventListener('click', function () {
        Sound.unlock();
        Sound.ui();
        setSoundEnabled(!soundEnabled);
      });
    }
    if (el.btnMusicToggle) {
      el.btnMusicToggle.addEventListener('click', function () {
        Sound.unlock();
        Sound.ui();
        Music.unlock();
        setMusicEnabled(!musicEnabled);
        Music.update(0.016);
      });
    }
    if (el.musicVolume) {
      el.musicVolume.addEventListener('input', function () {
        Music.unlock();
        setMusicVolume(Number(el.musicVolume.value) / 100);
      });
    }
    if (el.sfxVolume) {
      el.sfxVolume.addEventListener('input', function () {
        setSfxVolume(Number(el.sfxVolume.value) / 100);
      });
    }
    // Первый жест пользователя разблокирует фоновую музыку (политика автозапуска).
    window.addEventListener('pointerdown', function () { Music.unlock(); }, true);
    window.addEventListener('keydown', function () { Music.unlock(); }, true);

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    // Потеря фокуса окном (Alt+Tab, диалог браузера и т.п.): звук затихает,
    // активный забег ставится на паузу; при возврате фокуса — продолжение.
    window.addEventListener('blur', function () {
      // Рекламный плеер законно забирает фокус. Его blur относится к рекламе,
      // а не к уходу игрока из игры; после показа управление должно сразу
      // вернуться без дополнительного клика мышью.
      if (adPending || adCountdownActive || performance.now() < adFocusGuardUntil) return;
      windowFocused = false;
      keys.clear();
      Sound.suspend();
      requestPause('blur');
    });
    window.addEventListener('focus', function () {
      windowFocused = true;
      clearPause('blur');
      if (state === 'playing') Sound.resume();
    });

    // Если событие focus было пропущено (мобильные webview, iframe), любое действие
    // пользователя в видимой вкладке подтверждает, что окно активно: снимаем
    // возможную паузу по 'blur' (пользовательская пауза при этом сохраняется).
    function noteUserActivity(e) {
      if (document.hidden) return;
      var wasUnfocused = !windowFocused;
      if (wasUnfocused) {
        windowFocused = true;
        clearPause('blur');
        if (state === 'playing') Sound.resume();
      }
      // Если после рекламы осталась только служебная пауза (blur/platform),
      // первое же действие игрока — в том числе нажатие игровой клавиши —
      // должно вернуть игру в бой. Пользовательскую паузу не трогаем.
      if (state === 'paused' && !pausedReasons.has('user')) {
        var staleAdPause = wasUnfocused || pausedReasons.has('blur') ||
                           pausedReasons.has('platform') || pausedReasons.has('hidden');
        if (staleAdPause) {
          windowFocused = true;
          pausedReasons.delete('blur');
          pausedReasons.delete('hidden');
          pausedReasons.delete('platform');
          tryResumeFromPause();
          if (e && e.type === 'keydown' && state === 'playing') input.mode = 'keys';
        }
      }
    }
    window.addEventListener('pointerdown', noteUserActivity, true);
    window.addEventListener('keydown', noteUserActivity, true);

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerEnd);
    canvas.addEventListener('pointercancel', onPointerEnd);
    canvas.addEventListener('lostpointercapture', onPointerEnd);

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        // Звук глушим в любом состоянии, а геймплей ставим на паузу,
        // только если он активен (в меню и на экране итогов пауза не нужна).
        Sound.suspend();
        Music.suspend();
        requestPause('hidden');
      } else {
        // Вкладка снова видима: событие focus могло не прийти (мобильные webview),
        // поэтому считаем окно активным и снимаем устаревшие причины паузы.
        windowFocused = true;
        clearPause('blur');
        clearPause('hidden');
        if (adCountdownActive && (adCountdownExpired || performance.now() >= adCountdownDeadline)) {
          adCountdownExpired = false;
          finishAdResumeCountdown();
        }
        if (state === 'playing') Sound.resume();
        Music.resume();
      }
    });

    window.addEventListener('resize', function () {
      if (resizeRaf) return;
      resizeRaf = requestAnimationFrame(function () {
        resizeRaf = 0;
        resize();
      });
    });

    window.addEventListener('orientationchange', function () {
      setTimeout(resize, 180);
    });
  }

  /* ======================================================================
   * Реклама: полноэкранная перед новой попыткой и rewarded за возрождение
   * ==================================================================== */

  function reclaimWindowFocusAfterAd() {
    adFocusGuardUntil = performance.now() + AD_FOCUS_SETTLE_MS;
    if (document.hidden) return;
    // В iframe Пикабу фокус иногда не возвращается сам после закрытия
    // нативного рекламного окна. Возвращаем его явно, не дожидаясь клика.
    windowFocused = true;
    pausedReasons.delete('blur');
    try {
      if (typeof window.focus === 'function') window.focus();
    } catch (err) { /* ignore */ }
  }

  function renderAdResumeCountdown(seconds) {
    adCountdownShown = seconds;
    if (el.adCountdownValue) el.adCountdownValue.textContent = String(seconds);
    if (el.adCountdown) el.adCountdown.setAttribute('aria-label', String(seconds));
  }

  function cancelAdResumeCountdown() {
    if (adCountdownTimer) clearInterval(adCountdownTimer);
    adCountdownTimer = 0;
    adCountdownActive = false;
    adCountdownExpired = false;
    adCountdownKind = '';
    if (el.adCountdown) el.adCountdown.classList.add('hidden');
  }

  // Пока идёт отсчёт, игра заморожена. Это отдельная служебная пауза 'ad':
  // клик или клавиша её не пропускают, ручную паузу она не перетирает.
  function startAdResumeCountdown(kind) {
    if (adCountdownTimer) clearInterval(adCountdownTimer);
    adCountdownActive = true;
    adCountdownExpired = false;
    adCountdownKind = kind === 'revive' ? 'revive' : (kind === 'pause' ? 'pause' : 'restart');
    pausedReasons.clear();
    pausedReasons.add('ad');
    state = 'paused';
    Platform.gameplayStop();
    Sound.suspend();
    overVisible = false;
    if (el.over) el.over.classList.add('hidden');
    if (el.pause) el.pause.classList.add('hidden');
    if (el.adCountdown) el.adCountdown.classList.remove('hidden');
    var now = performance.now();
    adCountdownDeadline = now + AD_RESUME_COUNTDOWN_MS;
    adFocusGuardUntil = Math.max(adFocusGuardUntil, adCountdownDeadline + AD_FOCUS_SETTLE_MS);
    renderAdResumeCountdown(Math.ceil(AD_RESUME_COUNTDOWN_MS / 1000));
    adCountdownTimer = setInterval(tickAdResumeCountdown, 80);
  }

  function finishAdResumeCountdown() {
    if (!adCountdownActive) return;
    if (document.hidden) { adCountdownExpired = true; return; }
    var kind = adCountdownKind;
    if (adCountdownTimer) clearInterval(adCountdownTimer);
    adCountdownTimer = 0;
    adCountdownActive = false;
    adCountdownExpired = false;
    adCountdownKind = '';
    pausedReasons.clear();
    if (el.adCountdown) el.adCountdown.classList.add('hidden');
    windowFocused = true;
    try {
      if (typeof window.focus === 'function') window.focus();
    } catch (err) { /* ignore */ }
    if (kind === 'revive') reviveRun();
    else if (kind === 'pause') {
      state = 'playing';
      el.pause.classList.add('hidden');
      blurActiveElement();
      Platform.gameplayStart();
      Sound.resume();
      updateHud(true);
    } else startRun();
  }

  function tickAdResumeCountdown() {
    if (!adCountdownActive) return;
    var now = performance.now();
    var left = Math.max(1, Math.ceil((adCountdownDeadline - now) / 1000));
    if (left !== adCountdownShown) renderAdResumeCountdown(left);
    if (now >= adCountdownDeadline) {
      if (adCountdownTimer) clearInterval(adCountdownTimer);
      adCountdownTimer = 0;
      finishAdResumeCountdown();
    }
  }

  function runRestartFlow() {
    if (state !== 'dead' || adPending || !overVisible) return;

    finalizeRunRating();
    adPending = true;
    Sound.ui();
    updateHud();

    var now = performance.now();
    var showAd = game.time >= CFG.adMinRunSeconds &&
                 (now - lastFullscreenAt) >= CFG.adCooldownMs &&
                 (now - lastFullscreenAttemptAt) >= CFG.adAttemptCooldownMs;

    if (!showAd) {
      adPending = false;
      startRun();
      return;
    }

    lastFullscreenAttemptAt = now;
    setOverBusy(true);

    Promise.resolve()
      .then(function () { return Platform.showFullscreenAd(); })
      .catch(function (err) { console.warn('[game] fullscreen ad failed', err); return null; })
      .then(function (result) {
        reclaimWindowFocusAfterAd();
        adPending = false;
        if (state !== 'dead') {
          setOverBusy(false);
          return;
        }
        setOverBusy(false);
        // Кулдаун отсчитываем от реально показанного блока; неудачная попытка
        // (ошибка или реклама не была показана) не блокирует следующие показы.
        if (result && result.shown) {
          lastFullscreenAt = performance.now();
          startAdResumeCountdown('restart');
        } else {
          startRun();
        }
      });
  }

  function runReviveFlow() {
    if (state !== 'dead' || adPending || game.reviveUsed || !CFG.reviveEnabled) return;

    adPending = true;
    Sound.ui();
    updateHud();
    setOverBusy(true);

    Promise.resolve()
      .then(function () { return Platform.showRewardedAd(); })
      .catch(function (err) {
        console.warn('[game] rewarded ad failed', err);
        return { shown: false, rewarded: false, error: true };
      })
      .then(function (result) {
        reclaimWindowFocusAfterAd();
        adPending = false;
        if (state !== 'dead') {
          setOverBusy(false);
          return;
        }
        setOverBusy(false);

        if (result && result.rewarded) {
          game.reviveUsed = true;
          startAdResumeCountdown('revive');
        } else if (result && result.busy) {
          // другой рекламный вызов уже выполняется — ничего не делаем
        } else if (result && result.shown) {
      showToast(tr('toast.adNotFinished'), 2200);
          updateHud(true);
        } else {
      showToast(tr('toast.adError'), 2200);
          updateHud(true);
        }
      });
  }

  /* ======================================================================
   * Волны и временные бонусы
   * ==================================================================== */

  function announce(text, small) {
    game.announcements.push({ text: text, small: !!small, life: 1.7, maxLife: 1.7 });
    if (game.announcements.length > 4) game.announcements.shift();
  }

  function clearEffects() {
    for (var i = 0; i < POWERUP_ORDER.length; i++) game.effects[POWERUP_ORDER[i]] = 0;
    game.lastPowerup = null;
    game.powerupCooldown = 0;
    game.beamTickTimer = 0;
    game.announcements.length = 0;
    Sound.beamOff();
  }

  function updateEffects(dt) {
    for (var i = 0; i < POWERUP_ORDER.length; i++) {
      var type = POWERUP_ORDER[i];
      if (game.effects[type] > 0) {
        game.effects[type] = Math.max(0, game.effects[type] - dt);
        if (game.effects[type] === 0) {
          if (type === 'beam') Sound.beamOff();
          omegaBuffExpired(type);
        }
      }
    }
    if (game.powerupCooldown > 0) game.powerupCooldown = Math.max(0, game.powerupCooldown - dt);
  }

  function onWaveStart() {
    labTrack('waveBest', game.wave, 'max');
    announce(tr('announce.wave', { n: game.wave }));
    Sound.waveUp();
    game.flash = Math.max(game.flash, 0.14);
    game.flashColor = '130, 200, 255';
    // Каждая новая волна гарантированно приносит капсулу с бонусом.
    spawnPowerupCapsule();
    game.powerupCooldown = Math.max(game.powerupCooldown, 7);
  }

  function pickPowerupType() {
    var available = [];
    var i;
    var type;
    // Сначала — ещё не активные бонусы и не тот же самый, что выпал в прошлый раз.
    for (i = 0; i < POWERUP_ORDER.length; i++) {
      type = POWERUP_ORDER[i];
      if (game.effects[type] <= 0 && type !== game.lastPowerup) available.push(type);
    }
    if (!available.length) {
      for (i = 0; i < POWERUP_ORDER.length; i++) {
        type = POWERUP_ORDER[i];
        if (game.effects[type] <= 0) available.push(type);
      }
    }
    if (!available.length) available = POWERUP_ORDER.slice();
    return available[Math.floor(Math.random() * available.length)];
  }

  function spawnPowerupCapsule(x, y, forcedType) {
    var type = forcedType || pickPowerupType();
    var r = 14 * U;
    var x0 = clamp(
      x == null ? rand(r + 4, Math.max(r + 5, W - r - 4)) : x,
      r + 4,
      Math.max(r + 4, W - r - 4)
    );
    game.powerups.push({
      type: type,
      x0: x0,
      x: x0,
      y: y == null ? -r - 14 : y,
      r: r,
      vy: H * rand(0.085, 0.11),
      phase: rand(0, TAU)
    });
  }

  function activatePowerup(type, fromCapsule) {
    var def = POWERUPS[type];
    if (!def) return;

    if (type === 'beam' && game.effects.beam <= 0 && state === 'playing') {
      Sound.beamOn();
    }
    game.effects[type] = def.duration * (activeShip().buffMult || 1) * relicRewardFactor();
    game.lastPowerup = type;
    if (type === 'beam') {
      game.beamTickTimer = 0;
      game.fireTimer = 0;
    }

    Sound.powerup();
    for (var i = 0; i < 14; i++) {
      var ang = rand(0, TAU);
      var sp = rand(40, 180) * (H / 720);
      var life = rand(0.25, 0.55);
      addParticle({
        x: game.ship.x, y: game.ship.y,
        vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp,
        life: life, maxLife: life,
        size: rand(1.6, 3.2) * U,
        color: def.color, spark: Math.random() < 0.4
      });
    }
    addRing(game.ship.x, game.ship.y, game.ship.w * 0.4, game.ship.w * 2.2, 0.35, def.color, 2.5 * U);
    var totalSec = Math.round(game.effects[type] * 10) / 10;
    pushFloater(game.ship.x, game.ship.y - 100 * U, def.name, def.color, 17);
    showToast(def.name + ' · ' + tr('unit.sec', { n: totalSec }), 1400);
    if (fromCapsule) omegaCapsule(type, true);
    updateHud(true);
  }

  function updatePowerups(dt) {
    if (!game.powerups.length) return;
    var s = game.ship;
    var collectR = s.w * 0.42;
    var collector = labIs('reaper') ? labLv('re_collect') : 0;
    var magnet = game.effects.magnet > 0 || collector > 0;
    var pull = H * CFG.magnetPullSpeed * (collector > 0 ? 0.55 + 0.25 * collector : 1);

    for (var i = game.powerups.length - 1; i >= 0; i--) {
      var p = game.powerups[i];
      if (magnet) {
        var mdx = s.x - p.x;
        var mdy = s.y - p.y;
        var md = Math.sqrt(mdx * mdx + mdy * mdy) || 1;
        p.x += (mdx / md) * pull * dt;
        p.y += (mdy / md) * pull * dt;
        p.x0 = p.x;
      } else {
        p.y += p.vy * dt;
        p.x = clamp(p.x0 + Math.sin(game.time * 1.3 + p.phase) * 18 * U, p.r, W - p.r);
      }

      var dx = p.x - s.x;
      var dy = p.y - s.y;
      var rr = p.r + collectR;
      if (dx * dx + dy * dy < rr * rr) {
        game.powerups.splice(i, 1);
        activatePowerup(p.type, true);
        continue;
      }
      if (p.y - p.r > H + 16) game.powerups.splice(i, 1);
    }
  }

  function beamStrike() {
    var s = game.ship;
    var nose = s.y - s.h * 0.55;
    var halfW = 10 * U;
    var targets = game.asteroids.slice();
    var hits = 0;

    for (var i = 0; i < targets.length; i++) {
      var a = targets[i];
      if (a.decor || a.y > nose) continue;
      if (Math.abs(a.x - s.x) > halfW + a.r * 0.85) continue;

      var hy = clamp(a.y, 6, Math.max(6, nose - 4));
      hitAsteroid(a, s.x, hy, true);
      hits += 1;

      for (var k = 0; k < 3; k++) {
        var ang = rand(0, TAU);
        var sp = rand(40, 160) * (H / 720);
        var life = rand(0.12, 0.3);
        addParticle({
          x: s.x + rand(-4, 4) * U, y: hy,
          vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp,
          life: life, maxLife: life,
          size: rand(1.2, 2.4) * U,
          color: '#ffd7f4', spark: true
        });
      }
    }

    // Луч также прожигает босса, если его колонка совпадает с колонкой корабля.
    if (game.boss && game.boss.intro <= 0) {
      var b = game.boss;
      if (Math.abs(b.x - s.x) <= halfW + b.r * 0.8 && b.y < nose) {
        damageBoss(1, b.x, clamp(b.y + b.r * 0.4, 6, nose - 4));
        hits += 1;
      }
    }

    if (hits > 0) {
      Sound.beamHit();
      game.shake = Math.min(4, game.shake + 0.35);
    }
  }

  /* ======================================================================
   * Игровая логика
   * ==================================================================== */

  // Раньше корабль мог двигаться только по горизонтали. Теперь доступна
  // полноценная 2D-манёвренность: нижняя граница — привычная позиция у низа,
  // верхняя — 45% высоты экрана (не залезаем в зону босса и верхний HUD).
  function shipMinY() {
    return H * 0.45;
  }

  function shipMaxY() {
    return Math.max(shipMinY(), H - Math.max(72 * U, 64));
  }

  function updateShip(dt) {
    var s = game.ship;
    var prevX = s.x;
    var minX = s.w * 0.5;
    var maxX = Math.max(minX, W - s.w * 0.5);
    var minY = shipMinY();
    var maxY = shipMaxY();

    if (game.dashTime > 0) {
      game.dashTime = Math.max(0, game.dashTime - dt);
      s.x += game.dashVX * dt;
      s.y += game.dashVY * dt;
      s.x = clamp(s.x, minX, maxX);
      s.y = clamp(s.y, minY, maxY);
      s.tilt = lerp(s.tilt, clamp(game.dashVX / (W * 0.75), -1, 1), 1 - Math.exp(-16 * dt));
      return;
    }
    var moveMult = activeShip().moveSpeed || 1;
    if (input.mode === 'pointer') {
      var k = 1 - Math.exp(-20 * dt * moveMult);
      s.x += (clamp(input.targetX, minX, maxX) - s.x) * k;
      s.y += (clamp(input.targetY, minY, maxY) - s.y) * k;
    } else {
      var dirX = 0;
      var dirY = 0;
      if (keys.has('ArrowLeft') || keys.has('KeyA')) dirX -= 1;
      if (keys.has('ArrowRight') || keys.has('KeyD')) dirX += 1;
      if (keys.has('ArrowUp') || keys.has('KeyW')) dirY -= 1;
      if (keys.has('ArrowDown') || keys.has('KeyS')) dirY += 1;
      if (dirX !== 0 && dirY !== 0) {
        dirX *= 0.7071;
        dirY *= 0.7071;
      }
      // Плавный разгон и торможение: скорость подтягивается к целевой, а не
      // включается рывком. Так клавиатура ощущается мягче и точнее.
      var targetVX = dirX * W * CFG.keySpeedX * moveMult;
      var targetVY = dirY * H * CFG.keySpeedY * moveMult;
      var keyK = 1 - Math.exp(-CFG.keySmooth * dt);
      input.keyVX += (targetVX - input.keyVX) * keyK;
      input.keyVY += (targetVY - input.keyVY) * keyK;
      s.x += input.keyVX * dt;
      s.y += input.keyVY * dt;
    }

    s.x = clamp(s.x, minX, maxX);
    s.y = clamp(s.y, minY, maxY);
    var vx = (s.x - prevX) / Math.max(dt, 0.0001);
    s.tilt = lerp(s.tilt, clamp(vx / (W * 0.75), -1, 1), 1 - Math.exp(-12 * dt));
  }

  function makeAsteroid(x, y, tier, vx, vy, r) {
    var n = 8 + Math.floor(Math.random() * 4);
    var pts = [];
    for (var i = 0; i < n; i++) {
      var ang = (i / n) * TAU;
      var k = rand(0.82, 1.06);
      pts.push({ x: Math.cos(ang) * r * k, y: Math.sin(ang) * r * k });
    }
    var craters = [];
    var cn = tier === 0 ? 1 : (tier === 1 ? 2 : 3);
    for (var c = 0; c < cn; c++) {
      var ca = Math.random() * TAU;
      var dist = Math.random() * r * 0.42;
      craters.push({ x: Math.cos(ca) * dist, y: Math.sin(ca) * dist, r: r * rand(0.12, 0.24) });
    }
    return {
      x: x, y: y, vx: vx, vy: vy, r: r, tier: tier,
      hp: tier + 1, maxHp: tier + 1,
      rot: Math.random() * TAU,
      spin: rand(-1.1, 1.1),
      pts: pts,
      craters: craters,
      hitFlash: 0,
      decor: false
    };
  }

  function spawnAsteroid() {
    if (game.asteroids.length >= CFG.maxAsteroids) return;
    var t = game.time;
    var profile = difficultyProfile(t);
    var anomaly = anomalyMods();
    var hazard = sectorHazard().id;

    function countKind(kind) {
      var n = 0;
      for (var ci = 0; ci < game.asteroids.length; ci++) if (game.asteroids[ci].kind === kind) n += 1;
      return n;
    }
    if (hazard === 'fighters') {
      if (countKind('fighter') === 0) spawnRaiderWave();
      return;
    }
    if (hazard === 'comets') {
      if (countKind('comet') < 10 && Math.random() < 0.42) {
        var cr = rand(12, 26) * U;
        var dir = Math.random() < 0.5 ? -1 : 1;
        var cx = dir > 0 ? rand(W * 0.10, W * 0.62) : rand(W * 0.38, W * 0.90);
        var c = makeAsteroid(cx, -cr - 10, 0, dir * H * rand(0.16, 0.30), H * rand(0.34, 0.46), cr);
        c.kind = 'comet'; c.noSplit = true; c.spin = 0; c.rot = 0; c.hp = 1; c.maxHp = 1; c.phase = rand(0, TAU); c.roundComet = true;
        c.trailTimer = 0;
        game.asteroids.push(c);
      }
      return;
    }

    var pLarge = profile.largeChance;
    var pMedium = profile.mediumChance;
    var roll = Math.random();
    var tier = roll < pLarge ? 2 : (roll < pLarge + pMedium ? 1 : 0);

    if (hazard === 'debris') {
      if (Math.random() > 0.74) return;
      tier = Math.random() < 0.40 ? 2 : 1;
      var dr = TIER_RADIUS[tier] * U * 0.92;
      var dx = rand(dr, Math.max(dr + 1, W - dr));
      var debris = makeAsteroid(dx, -dr - 8, tier, rand(-0.022, 0.022) * W, H * (tier === 2 ? 0.052 : 0.069) * profile.speedFactor, dr);
      debris.kind = 'debris'; debris.variant = Math.floor(Math.random() * 4); debris.hp = (tier + 1) * 2; debris.maxHp = debris.hp;
      debris.noSplit = true; debris.spin = rand(-0.32, 0.32);
      game.asteroids.push(debris);
      return;
    }
    var r = TIER_RADIUS[tier] * U;
    var x = rand(r, Math.max(r + 1, W - r));
    var baseVy = (tier === 2 ? 0.082 : (tier === 1 ? 0.105 : 0.135)) * H;
    var vy = baseVy * profile.speedFactor * anomaly.hostileSpeed * rand(0.85, 1.15);
    var drift = profile.driftRatio * W * anomaly.drift;
    var vx = rand(-drift, drift);

    var spawned = makeAsteroid(x, -r - 8, tier, vx, vy, r);
    if (hazard === 'ice') {
      spawned.kind = 'ice';
      // Острые ледяные осколки: быстрее метеоров, тоньше и хрупче (на одну
      // единицу прочности меньше), но по-прежнему делятся и дрейфуют.
      spawned.r *= 0.86;
      spawned.vy *= 1.38; spawned.vx *= 1.12;
      spawned.hp = Math.max(1, tier); spawned.maxHp = spawned.hp;
      spawned.age = rand(0.6, 2.4); spawned.sharpIce = true;
      var sic = spawned.r;
      spawned.pts = [
        { x: rand(-0.14, 0.14) * sic, y: -1.58 * sic }, { x: 0.68 * sic, y: -0.48 * sic },
        { x: 0.36 * sic, y: 1.02 * sic }, { x: -0.07 * sic, y: 1.54 * sic },
        { x: -0.66 * sic, y: 0.38 * sic }, { x: -0.42 * sic, y: -0.82 * sic }
      ];
    }
    game.asteroids.push(spawned);
  }

  function makeRaiderBase(variant, x, y, radius, hp) {
    var f = makeAsteroid(x, y, 0, 0, 0, radius);
    f.kind = 'fighter'; f.variant = variant; f.hp = hp; f.maxHp = hp; f.noSplit = true; f.spin = 0; f.age = 0; f.shotTimer = rand(0.65, 1.25); f.bank = 0; f.throttle = 1; f.recoil = 0;
    return f;
  }

  // I. РАЗВЕДЧИК-ЗМЕЙКА: несколько малых идут по одной синусоидальной трассе
  // друг за другом, стреляют одиночными прицельными плазмоидами.
  function spawnRaiderSnake(count, t) {
    var r = 16 * U;
    var baseX = rand(W * 0.29, W * 0.71), amp = rand(W * 0.09, W * 0.16), freq = rand(2.25, 2.95), phase = rand(0, TAU);
    var vy = H * rand(0.235, 0.275);
    for (var i = 0; i < count; i++) {
      var f = makeRaiderBase('scout', baseX, -r - 10 - i * 58 * U, r, 3);
      f.baseX = baseX; f.amp = amp; f.freq = freq; f.phase = phase; f.vy = vy * rand(0.97, 1.03);
      f.shotTimer = rand(0.7, 1.15) + i * 0.27; f.age = -i * 0.13;
      game.asteroids.push(f);
    }
  }

  // II. КОРСАРЫ «КЛИН»: средние штурмовые боты летят V-клином по диагонали
  // вниз; каждый даёт веер из трёх снарядов в сторону игрока.
  function spawnRaiderWedge(single, rare) {
    var r = 24 * U;
    var baseX = single ? rand(W * 0.22, W * 0.78) : rand(W * 0.36, W * 0.64);
    var dir = baseX < W * 0.5 ? 1 : -1;
    if (Math.random() < 0.5) dir *= -1;
    var vy = H * rand(0.19, 0.215);
    var zigAmp = single ? W * 0.070 : W * 0.058, zigFreq = single ? rand(1.35, 1.65) : 1.5, zigPhase = rand(0, TAU);
    var hps = single ? 9 : 8;
    for (var i = -1; i <= 1; i++) {
      if (single && i !== 0) continue;
      var f = makeRaiderBase('raider', clamp(baseX + i * 69 * U, r + 5, W - r - 5), -r - 10 - Math.abs(i) * 48 * U, r, hps);
      f.cruiseVY = vy * rand(0.97, 1.02);
      f.vy = f.cruiseVY * (0.68 + 0.08 * Math.abs(i)); f.groupOffset = i;
      // Вся эскадрилья летит одним выраженным зигзагом; строй сохраняет
      // крылья, а нос каждого корпуса следует касательной к траектории.
      f.swayAmp = zigAmp; f.swayFreq = zigFreq; f.swayPhase = zigPhase;
      f.baseX = f.x - Math.sin(zigPhase) * zigAmp;
      f.vx = Math.cos(zigPhase) * zigAmp * zigFreq;
      f.bank = clamp(f.vx / (Math.abs(f.vy) + 120), -0.8, 0.8); f.recoil = 0; f.throttle = 1;
      f.shotTimer = rand(0.65, 1.15) + Math.abs(i) * 0.15 + (rare ? 0.25 : 0);
      game.asteroids.push(f);
    }
  }

  // III. ФЛАГМАН «ПОЛОЗ»: самый большой и живучий. Идёт широкой S-змеёй
  // через весь экран и периодически раскрывает круговой барраж.
  function spawnRaiderDread(t, rare) {
    var r = 40 * U;
    var dir = Math.random() < 0.5 ? 1 : -1;
    var f = makeRaiderBase('dread', W * 0.5 + dir * W * 0.26, -r - 14, r, rare ? 24 : 32);
    f.baseX = W * 0.5; f.amp = W * 0.27; f.freq = rand(0.75, 0.95); f.phase = dir > 0 ? 0 : Math.PI;
    f.vy = H * rand(0.105, 0.125); f.ringAngle = rand(0, TAU); f.age = -0.15; f.shotTimer = 0.85;
    game.asteroids.push(f);
  }

  function countActiveRaiders() {
    var n = 0;
    for (var i = 0; i < game.asteroids.length; i++) if (game.asteroids[i].kind === 'fighter') n += 1;
    return n;
  }

  // Случайный одиночный гость. Размер выбирается со случайными весами и не
  // зависит от сектора/времени: прогрессии количества рейдеров нет.
  function spawnSingleRaider(t) {
    var roll = Math.random();
    if (roll < 0.16) spawnRaiderDread(t, true);
    else if (roll < 0.46) spawnRaiderWedge(true, true);
    else spawnRaiderSnake(1, t);
  }

  // Первый сектор: гарантированно 1 или 2 одиночных рейдера в случайных
  // местах и в случайное время до первого босса. Это не зависит от угрозы.
  function buildFirstRaiderPlan() {
    var count = Math.random() < 0.5 ? 1 : 2;
    var plan = [{ at: rand(3.2, 6.8) }];
    if (count === 2) plan.push({ at: rand(16, 25) });
    for (var i = 0; i < plan.length; i++) {
      var r = Math.random();
      plan[i].kind = r < 0.15 ? 'dread' : (r < 0.45 ? 'raider' : 'scout');
    }
    return plan;
  }

  // Максимальная одновременная группа после первого сектора — 4 корпуса.
  // Это потолок второго сектора; позже он не растёт. Группа бывает меньше.
  function spawnRaiderWave() {
    var capacity = 4 - countActiveRaiders();
    if (capacity <= 0) return;
    var roll = Math.random();
    if (roll < 0.16) spawnRaiderDread(game.time, true);
    else if (roll < 0.48 && capacity >= 3) spawnRaiderWedge(false, false);
    else spawnRaiderSnake(Math.min(capacity, Math.random() < 0.45 ? 2 : 3), game.time);
  }

  function updateRaiderScheduler(dt) {
    if (state !== 'playing') return;
    if (game.sector === 0 && game.bossesDefeated === 0 && game.firstRaiderPlan.length) {
      while (game.firstRaiderPlan.length && game.time >= game.firstRaiderPlan[0].at) {
        var item = game.firstRaiderPlan.shift();
        if (item.kind === 'dread') spawnRaiderDread(game.time, true);
        else if (item.kind === 'raider') spawnRaiderWedge(true, true);
        else spawnRaiderSnake(1, game.time);
      }
    }
    // После первого сектора редкий гость появляется по независимому таймеру,
    // а не из-за ускорения общего спавна. Поэтому позже его не становится больше.
    if (game.sector > 0 && sectorHazard().id !== 'fighters') {
      game.raiderRareTimer -= dt;
      if (game.raiderRareTimer <= 0) {
        game.raiderRareTimer = rand(46, 105);
        if (countActiveRaiders() === 0 && Math.random() < 0.72) spawnSingleRaider(game.time);
      }
    }
  }

  function spawnInterval() {
    return difficultyProfile(game.time).spawnInterval * anomalyMods().spawn;
  }

  /* ----------------------------------------------------------------------
   * Фоновый декор: замутнённые обломки, корабли и странные предметы.
   * Летят сверху вниз, вращаются и дрейфуют, как метеоры, но живут отдельно
   * от game.asteroids и не участвуют ни в коллизиях, ни в начислении очков.
   * -------------------------------------------------------------------- */

  function pickDecorType() {
    var total = 0;
    var i;
    for (i = 0; i < DECOR_TYPES.length; i++) total += DECOR_TYPES[i].weight;
    var roll = Math.random() * total;
    for (i = 0; i < DECOR_TYPES.length; i++) {
      roll -= DECOR_TYPES[i].weight;
      if (roll < 0) return DECOR_TYPES[i];
    }
    return DECOR_TYPES[0];
  }

  function decorVariant(typeId) {
    if (typeId === 'ship') return Math.floor(Math.random() * SHIPS.length);
    if (typeId === 'bossDebris') return Math.floor(Math.random() * BOSSES.length);
    return 0;
  }

  // kind — необязательный id типа; opts — только для отладки/сценариев
  // (x, y, variant, r, vx). В обычном спавне opts не передаётся.
  function spawnDecor(kind, opts) {
    opts = opts || {};
    if (!opts.force && game.decor.length >= DECOR_MAX) return null;
    var type = null;
    if (kind) {
      for (var t = 0; t < DECOR_TYPES.length; t++) {
        if (DECOR_TYPES[t].id === kind) { type = DECOR_TYPES[t]; break; }
      }
    }
    if (!type) type = kind ? DECOR_TYPES[0] : pickDecorType();

    var r = opts.r != null ? opts.r : type.radius * U * rand(0.86, 1.06);
    var profile = difficultyProfile(game.time);
    var x = opts.x != null ? opts.x : rand(r + 8, Math.max(r + 9, W - r - 8));
    var y = opts.y != null ? opts.y : -r - 18;
    var drift = profile.driftRatio * W * 0.68;
    var vx = opts.vx != null ? opts.vx : rand(-drift, drift);
    var vy = type.baseSpeed * H * profile.speedFactor * rand(0.9, 1.1);
    var variant = opts.variant != null ? opts.variant : decorVariant(type.id);
    var d = {
      kind: type.id,
      variant: variant,
      x: x,
      y: y,
      vx: vx,
      vy: vy,
      r: r,
      rot: rand(0, TAU),
      spin: rand(-0.6, 0.6),
      alpha: rand(type.alphaMin, type.alphaMax),
      sprite: getDecorSprite(type.id, variant)
    };
    game.decor.push(d);
    return d;
  }

  function updateDecor(dt) {
    for (var i = game.decor.length - 1; i >= 0; i--) {
      var d = game.decor[i];
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.rot += d.spin * dt;
      var margin = d.r * 0.8;
      if (d.x < margin) {
        d.x = margin;
        d.vx = Math.abs(d.vx) * 0.7;
      } else if (d.x > W - margin) {
        d.x = W - margin;
        d.vx = -Math.abs(d.vx) * 0.7;
      }
      if (d.y - d.r > H + 44) game.decor.splice(i, 1);
    }
  }

  function spawnMenuAsteroid() {
    var tier = Math.random() < 0.25 ? 1 : 0;
    var r = TIER_RADIUS[tier] * U;
    var x = rand(r, Math.max(r + 1, W - r));
    var scale = H / 720;
    var a = makeAsteroid(x, -r - 10, tier, rand(-18, 18) * (W / 720), rand(34, 70) * scale, r);
    a.decor = true;
    a.spin = rand(-0.5, 0.5);
    game.asteroids.push(a);
  }

  function shipShot(def) {
    return def.shot || {
      style: 'plasma', count: 1, tripleCount: 3, damage: 1, speed: 1,
      len: 30, width: 3, core: 2.4, radius: 4,
      rgb: '120, 245, 255', hot: '235, 255, 255', spark: '#aef9ff'
    };
  }

  // У каждого корабля своё орудие. «Тройной выстрел»:
  //  • обычным кораблям даёт 3 снаряда вместо 1;
  //  • «Омеге» добавляет 3 снаряда к её базовым трём — итого 6.
  function fire() {
    if (game.raiderLab) return;
    var s = game.ship;
    var def = activeShip();
    var id = def.id;
    var shot = shipShot(def);
    var nose = s.y - s.h * 0.55;
    var speed = (1.2 * H + 300) * (shot.speed || 1);
    var count = shot.count || 1;
    if (game.effects.triple > 0) count = shot.tripleCount || 3;
    game.salvoId += 1;
    var salvo = game.salvoId;

    if (id === 'scout') count += relicLevel('sc_twin');
    if (id === 'omega') count += relicLevel('om_wide');
    if (id === 'striker') {
      var doubleLvl = labLv('st_double');
      if (doubleLvl > 0 && salvo % 2 === 0) count += count * (doubleLvl >= 2 ? 2 : 1);
    }
    if (id === 'warden' && game.retaliateTimer > 0) count += 2 * labLv('wa_retaliate');

    var lateral;
    if (count <= 1) lateral = [0];
    else if (count === 3) lateral = [-0.19, 0, 0.19];
    else if (count === 6) lateral = [-0.33, -0.198, -0.066, 0.066, 0.198, 0.33];
    else {
      lateral = [];
      for (var k = 0; k < count; k++) lateral.push((k - (count - 1) / 2) * (0.38 / Math.max(1, count - 1)));
    }
    var damage = (shot.damage || 1) * relicDamageFactor();
    var sizeMul = 1;
    if (id === 'striker') {
      var heavyLvl = labLv('st_heavy');
      damage *= 1 + 0.25 * heavyLvl;
      sizeMul = 1 + 0.16 * heavyLvl;
      speed *= Math.max(0.78, 1 - 0.08 * heavyLvl);
    }
    if (id === 'warden') {
      var coreLvl = labLv('wa_core');
      damage *= 1 + 0.20 * coreLvl;
      sizeMul = 1 + 0.18 * coreLvl;
    }
    if (id === 'singularity') {
      damage *= 1 + 0.20 * labLv('si_core');
      if (labLv('si_polarity') > 0) {
        damage *= game.polarityHeavy ? 1.6 : 0.62;
        sizeMul *= game.polarityHeavy ? 1.25 : 0.82;
      }
    }
    var pierceN = 0, pierceDecay = 0.8;
    if (id === 'warden') { pierceN = labLv('wa_shatter'); pierceDecay = 0.8; }
    if (id === 'striker') {
      var pierceLvl = labLv('st_pierce');
      if (pierceLvl > 0 && salvo % (pierceLvl >= 2 ? 3 : 4) === 0) { pierceN = pierceLvl; pierceDecay = 0.75; }
    }
    function labBullet(x, y, vx, vy, delay, dmg) {
      return {
        x: x, y: y, prevX: x, prevY: y, vx: vx, vy: vy, delay: delay || 0,
        dead: false, salvo: salvo, style: shot.style || 'plasma', damage: dmg,
        len: (shot.len || 30) * U * sizeMul, width: (shot.width || 3) * U * sizeMul,
        core: (shot.core || 2.4) * U * sizeMul, r: (shot.radius || 4) * U * sizeMul,
        rgb: shot.rgb || '120, 245, 255', hot: shot.hot || '235, 255, 255',
        pierce: pierceN, pierceDecay: pierceDecay, drone: false
      };
    }
    for (var i = 0; i < lateral.length; i++) {
      var vx = lateral[i] * speed;
      var vy = -Math.sqrt(Math.max(1, speed * speed - vx * vx));
      game.bullets.push(labBullet(s.x, nose, vx, vy, 0, damage));
      if (id === 'omega' && labLv('om_echo') > 0 && salvo % 3 === 0) {
        var echoMul = labLv('om_echo') >= 2 ? 0.60 : 0.40;
        game.bullets.push(labBullet(s.x, nose, vx, vy, 0.38, damage * echoMul));
      }
    }
    // Стрейф-залп Разведчика: пока корпус реально движется вбок, работают крылья.
    if (id === 'scout' && labLv('sc_strafe') > 0) {
      var strafeDir = 0;
      if (Math.abs(input.keyVX) > 5) strafeDir = input.keyVX > 0 ? 1 : -1;
      else if (input.mode === 'pointer' && Math.abs(input.targetX - s.x) > 5) strafeDir = input.targetX > s.x ? 1 : -1;
      if (strafeDir !== 0) {
        for (var w = 0; w < labLv('sc_strafe'); w++) {
          var wvx = strafeDir * speed * 0.34;
          game.bullets.push(labBullet(s.x + strafeDir * s.w * 0.32, nose + s.h * 0.06, wvx, -Math.sqrt(Math.max(1, speed * speed - wvx * wvx)), 0, damage * 0.6));
        }
      }
    }
    // Синхронный выстрел Сингулярности: основной залп заряжает дрона.
    if (id === 'singularity' && labLv('si_sync') > 0 && count > 0) {
      game.syncCharge += 1;
      var needSync = labLv('si_sync') >= 2 ? 6 : 9;
      if (game.syncCharge >= needSync) {
        game.syncCharge = 0;
        var dp = getDronePos(0);
        var syncSpeed = H * 2.25 + 500;
        game.bullets.push({ x: dp.x, y: dp.y, prevX: dp.x, prevY: dp.y, vx: 0, vy: -syncSpeed, dead: false, salvo: salvo, style: 'drone', drone: true, damage: 2.2 + 1.1 * labLv('si_sync'), len: 68 * U, width: 7 * U, core: 5.5 * U, r: 10 * U, rgb: '255,160,230', hot: '255,245,255', pierce: 10, pierceDecay: 0.84 });
      }
    }

    burstMuzzle(s.x, nose, shot);
    Sound.shoot();
  }

  // Позиция дрона-охотника (корабль «Жнец»): дроны вращаются вокруг корабля
  // по противоположным фазам орбиты.
  function getDronePos(index) {
    var s = game.ship;
    var spec = runDroneSpec();
    var phase = worldTime * 2.1 + (index || 0) * TAU / Math.max(1, spec ? spec.count : 2);
    return {
      x: s.x + Math.sin(phase) * 48 * U,
      y: s.y - 26 * U + Math.cos(phase) * 14 * U
    };
  }

  function updateDrone(dt) {
    if (game.raiderLab) return;
    var def = activeShip();
    var spec = runDroneSpec();
    if (!spec) return;
    var count = spec.count;
    var interval = spec.interval;
    var surgeLvl = labIs('reaper') ? labLv('re_surge') : 0;
    if (surgeLvl > 0) {
      if (game.droneRest > 0) { game.droneRest = Math.max(0, game.droneRest - dt); return; }
      interval /= 1 + 0.25 * surgeLvl;
    }

    for (var di = 0; di < count; di++) {
      if (game.droneTimers[di] == null) game.droneTimers[di] = 0.35 + di * 0.2;
      game.droneTimers[di] -= dt;
      if (game.droneTimers[di] > 0) continue;

      var p = getDronePos(di);

      // Во время боя с боссом дроны целятся в него, иначе — в ближайший метеор.
      var best = null;
      if (game.boss) {
        if (game.boss.intro <= 0) best = { x: game.boss.x, y: game.boss.y };
      } else {
        var bestD = Infinity;
        for (var i = 0; i < game.asteroids.length; i++) {
          var a = game.asteroids[i];
          if (a.decor) continue;
          var dx = a.x - p.x;
          var dy = a.y - p.y;
          var d = dx * dx + dy * dy;
          if (d < bestD) {
            bestD = d;
            best = a;
          }
        }
      }
      if (!best) continue;
      if (labIs('reaper') && labLv('re_mark') > 0) {
        if (game.boss) game.bossMarkTimer = 3.0; else best.droneMark = 3.0;
      }

      var dirX = best.x - p.x;
      var dirY = best.y - p.y;
      var len = Math.sqrt(dirX * dirX + dirY * dirY) || 1;
      var speed = 1.0 * H + 260;
      game.bullets.push({
        x: p.x, y: p.y, prevX: p.x, prevY: p.y,
        vx: (dirX / len) * speed,
        vy: (dirY / len) * speed,
        dead: false,
        drone: true,
        droneIndex: di,
        style: 'drone',
        damage: spec.damage * (1 + 0.15 * relicLevel('damage')),
        len: 34 * U,
        width: 3.4 * U,
        core: 3.4 * U,
        r: 5.0 * U,
        rgb: '205, 155, 255',
        hot: '250, 235, 255'
      });
      game.droneTimers[di] = interval;
      game.droneShots[di] = (game.droneShots[di] || 0) + 1;
      if (surgeLvl > 0) {
        game.droneHeat += 1;
        var surgeLimit = surgeLvl >= 2 ? 9 : 11;
        if (game.droneHeat >= surgeLimit) { game.droneHeat = 0; game.droneRest = surgeLvl >= 2 ? 0.9 : 1.2; }
      }
    }
  }

  function spawnCrystal(x, y) {
    var r = 9 * U;
    var x0 = clamp(x, r + 3, Math.max(r + 3, W - r - 3));
    game.crystals.push({
      x0: x0,
      x: x0,
      y: y,
      r: r,
      vy: H * rand(0.10, 0.135),
      phase: Math.random() * TAU
    });
  }

  function updateCrystals(dt) {
    if (!game.crystals.length) return;
    var s = game.ship;
    var collectR = s.w * 0.42;
    var collector = labIs('reaper') ? labLv('re_collect') : 0;
    var magnet = game.effects.magnet > 0 || collector > 0;
    var pull = H * CFG.magnetPullSpeed * (collector > 0 ? 0.55 + 0.25 * collector : 1);

    for (var i = game.crystals.length - 1; i >= 0; i--) {
      var c = game.crystals[i];
      if (magnet) {
        var mdx = s.x - c.x;
        var mdy = s.y - c.y;
        var md = Math.sqrt(mdx * mdx + mdy * mdy) || 1;
        c.x += (mdx / md) * pull * dt;
        c.y += (mdy / md) * pull * dt;
        c.x0 = c.x;
      } else {
        c.y += c.vy * dt;
        c.x = clamp(c.x0 + Math.sin(game.time * 1.5 + c.phase) * 15 * U, c.r, W - c.r);
      }

      var dx = c.x - s.x;
      var dy = c.y - s.y;
      var rr = c.r + collectR;
      if (dx * dx + dy * dy < rr * rr) {
        collectCrystal(c, i);
        continue;
      }
      if (c.y - c.r > H + 16) game.crystals.splice(i, 1);
    }
  }

  function collectCrystal(c, index) {
    game.crystals.splice(index, 1);
    Sound.pickup();

    for (var k = 0; k < 8; k++) {
      var ang = Math.random() * TAU;
      var sp = rand(30, 130) * (H / 720);
      var life = rand(0.2, 0.45);
      addParticle({
        x: c.x, y: c.y,
        vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp,
        life: life, maxLife: life,
        size: rand(1.4, 2.6) * U,
        color: '#b9fbff', spark: false
      });
    }

    var boost = (game.effects.score > 0 ? 2 : 1) * (activeShip().scoreMult || 1) * anomalyMods().score;
    var need = shieldNeed();
    labTrack('crystals', 1);
    if (labIs('singularity') && labLv('si_crystal') > 0) {
      game.autoShieldCD = Math.max(0, game.autoShieldCD - (labLv('si_crystal') >= 2 ? 2.5 : 1.5));
    }

    if (game.energy < need) {
      game.energy += 1;
      game.score += Math.round(5 * boost);
      if (game.energy >= need) {
    pushFloater(c.x, c.y - 12 * U, tr('floater.shieldReady'), '#a9f8ff', 16);
      } else {
    pushFloater(c.x, c.y - 12 * U, tr('floater.energyPlus'), '#c8fcff', 14);
      }
    } else {
      var bonus = 15 * boost;
      game.score += Math.round(bonus);
      pushFloater(c.x, c.y - 12 * U, '+' + bonus, '#ffd98a', 15);
    }
  }

  function useShield() {
    if (state !== 'playing' || adPending || game.energy < shieldNeed()) return;

    game.energy = 0;
    game.invuln = Math.max(game.invuln, CFG.shieldInvuln + 0.6 * relicLevel('phase'));
    labTrack('shields', 1);
    if (labIs('warden') && labLv('wa_reso') > 0) {
      game.autoShieldCD = Math.max(0, game.autoShieldCD - (labLv('wa_reso') >= 2 ? 6 : 4));
    }
    if (labIs('warden') && labLv('wa_echo') > 0) {
      game.echoWaves.push({ x: game.ship.x, y: game.ship.y, t: 0.55, max: 0.55, lvl: labLv('wa_echo') });
    }
    if (labIs('striker') && labLv('st_vent') > 0) {
      game.overdriveTimer = labLv('st_vent') >= 2 ? 2.6 : 1.8;
    }
    if (labIs('scout') && labLv('sc_mirage') > 0) spawnMirage(game.ship.x, game.ship.y, labLv('sc_mirage'));
    if (labIs('singularity')) {
      if (labLv('si_horizon') > 0 && game.autoShieldCD <= 0) {
        game.autoShieldCD = activeShip().autoShield || 50;
        game.blackhole = { x: game.ship.x, y: game.ship.y, t: 2.25, max: 2.25, lvl: labLv('si_horizon') };
      }
      if (labLv('si_polarity') >= 2) {
        game.polarityHeavy = !game.polarityHeavy;
        game.polarityTimer = labLv('si_polarity') >= 2 ? 5.2 : 6.5;
        pushFloater(game.ship.x, game.ship.y - 96 * U, game.polarityHeavy ? 'ТЯЖЁЛАЯ ПОЛЯРНОСТЬ' : 'БЫСТРАЯ ПОЛЯРНОСТЬ', game.polarityHeavy ? '#ffd166' : '#7df3ff', 15);
      }
    }
    game.shake = Math.max(game.shake, 11);
    game.flash = 0.4;
    game.flashColor = '120, 240, 255';
    Sound.shield();

    addRing(game.ship.x, game.ship.y, 16 * U, Math.max(W, H) * 1.05, 0.6, 'rgba(130, 245, 255, 0.9)', 5 * U);
    addRing(game.ship.x, game.ship.y, 8 * U, Math.max(W, H) * 0.6, 0.45, 'rgba(255, 255, 255, 0.7)', 2.5 * U);

    var targets = game.asteroids.slice();
    var total = 0;
    for (var i = 0; i < targets.length; i++) {
      var a = targets[i];
      if (a.decor) continue;
      if (game.asteroids.indexOf(a) !== -1) total += killAsteroid(a, true);
    }

    // Щит сносит и снаряды босса (как и метеоры).
    if (game.bossShots.length) {
      for (var bs = 0; bs < game.bossShots.length; bs++) {
        var sh = game.bossShots[bs];
        for (var sp = 0; sp < 4; sp++) {
          var sa = rand(0, TAU);
          var sv = rand(50, 180) * (H / 720);
          var sl = rand(0.2, 0.5);
          addParticle({
            x: sh.x, y: sh.y,
            vx: Math.cos(sa) * sv, vy: Math.sin(sa) * sv,
            life: sl, maxLife: sl,
            size: rand(1.5, 3.2) * U,
            color: 'rgb(' + (sh.hot || '255, 255, 255') + ')',
            spark: true
          });
        }
      }
      game.bossShots.length = 0;
    }

    if (total > 0) pushFloater(game.ship.x, game.ship.y - 84 * U, '+' + total, '#c8fcff', 18);
    pushFloater(game.ship.x, game.ship.y - 110 * U, tr('floater.shield'), '#a9f8ff', 22);
    updateHud(true);
  }

  function hitAsteroid(a, hx, hy, silentHit, damage) {
    damage = Number(damage) || 1;
    if (a === game.markTarget && game.markTimer > 0 && labIs('scout')) damage *= 1.3 + 0.125 * labLv('sc_mark');
    if (a.droneMark > 0 && labIs('reaper')) damage *= 1 + 0.175 * labLv('re_mark');
    a.hp -= damage;
    a.hitFlash = 0.1;

    if (a.hp > 0) {
      if (!silentHit) Sound.hit();
      for (var i = 0; i < 4; i++) {
        var ang = rand(0, TAU);
        var sp = rand(40, 150) * (H / 720);
        var life = rand(0.15, 0.35);
        addParticle({
          x: hx, y: hy,
          vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp,
          life: life, maxLife: life,
          size: rand(1.3, 2.6) * U,
          color: TIER_STYLE[a.tier].spark, spark: false
        });
      }
      return 0;
    }

    return killAsteroid(a, false);
  }

  // Крупная хвостатая комета при попадании раскалывается на острые ледяные
  // осколки — тот же класс угрозы, что и в ледяном секторе. Мелкие кометы
  // просто рассыпаются; осколки наследуют часть скорости родителя, поэтому
  // разлетаются веером по ходу его движения, а не падают строго вниз.
  function spawnCometIceShards(a) {
    if (a.kind !== 'comet' || a.r < 19 * U) return 0;
    var count = a.r >= 22.5 * U ? 3 : 2;
    if (game.asteroids.length + count > CFG.maxAsteroids) return 0;
    var fanBase = Math.atan2(a.vy, a.vx);
    var made = 0;
    for (var ci = 0; ci < count; ci++) {
      var ang = fanBase + (ci - (count - 1) / 2) * 0.62 + rand(-0.12, 0.12);
      var sr = clamp(a.r * rand(0.32, 0.42), 7.5 * U, 11.5 * U);
      var sx = clamp(a.x + Math.cos(ang) * a.r * 0.48, sr, Math.max(sr, W - sr));
      var sy = a.y + Math.sin(ang) * a.r * 0.48;
      var svx = a.vx * 0.52 + Math.cos(ang) * W * rand(0.038, 0.082);
      var svy = Math.max(H * 0.18, a.vy * 0.50 + Math.sin(ang) * H * 0.045);
      var shard = makeAsteroid(sx, sy, 0, svx, svy, sr);
      shard.kind = 'ice'; shard.noSplit = true; shard.sharpIce = true;
      shard.hp = 1; shard.maxHp = 1; shard.spin = rand(-1.6, 1.6); shard.rot = rand(0, TAU);
      shard.age = rand(0.5, 1.8); shard.hitFlash = 0;
      var sic = shard.r;
      shard.pts = [
        { x: rand(-0.14, 0.14) * sic, y: -1.58 * sic }, { x: 0.68 * sic, y: -0.48 * sic },
        { x: 0.36 * sic, y: 1.02 * sic }, { x: -0.07 * sic, y: 1.54 * sic },
        { x: -0.66 * sic, y: 0.38 * sic }, { x: -0.42 * sic, y: -0.82 * sic }
      ];
      game.asteroids.push(shard); made += 1;
    }
    if (made) pushFloater(a.x, a.y - 18 * U, 'ЛЕДЯНОЙ РАСКОЛ!', '#c8f6ff', 16);
    return made;
  }

  function killAsteroid(a, byShield) {
    var idx = game.asteroids.indexOf(a);
    if (idx === -1) return 0;
    game.asteroids.splice(idx, 1);

    var tier = a.tier;
    var base = TIER_SCORE[tier] * (a.gold ? 5 : 1);
    var gained = 0;
    var boost = (game.effects.score > 0 ? 2 : 1) * (activeShip().scoreMult || 1) * anomalyMods().score;   // бонусы, корабль и аномалия сектора
    labTrack('kills', 1);

    if (byShield) {
      gained = Math.round(base * 0.4 * (1 + relicLevel('salvage')) * boost);
      game.score += gained;
    } else {
      var before = comboMultiplier();
      game.combo += 1;
      game.comboTimer = CFG.comboWindow + 0.5 * relicLevel('resonance');
      var mult = comboMultiplier();
      gained = Math.round(base * mult * boost);
      game.score += gained;
      if (mult >= 4) labTrack('combo4', 1, 'max');
      if (labIs('omega')) { omegaExtendBuffs(); omegaJackpotKill(); }

      pushFloater(a.x, a.y, '+' + gained, '#f2fdff', 14);
      if (mult > before) {
    pushFloater(game.ship.x, game.ship.y - 90 * U, tr('announce.combo', { mult: mult }), '#ffb3d9', 18);
        Sound.comboUp();
      }
    }

    explodeAsteroidFx(a.x, a.y, a.r, tier);
    Sound.explode(tier);
    game.shake = Math.min(18, game.shake + (tier + 1) * 1.5);

    var crystalDrop = crystalDropProfile(currentBossCycle());
    var crystalScale = relicHarvestFactor() * anomalyMods().crystals;
    crystalDrop.normalChance = Math.min(1, crystalDrop.normalChance * crystalScale);
    crystalDrop.shieldChance = Math.min(1, crystalDrop.shieldChance * crystalScale);
    if (Math.random() < (byShield ? crystalDrop.shieldChance : crystalDrop.normalChance)) {
      spawnCrystal(a.x, a.y);
    }

    // Небольшой шанс, что с метеора выпадет капсула с временным бонусом
    // (но не чаще, чем раз в powerupCooldownSeconds).
    if (!byShield && game.powerupCooldown <= 0 && Math.random() < CFG.powerupChance) {
      spawnPowerupCapsule(a.x, a.y);
      game.powerupCooldown = CFG.powerupCooldownSeconds;
    }
    if (a.gold) {
      spawnPowerupCapsule(a.x, a.y);
      game.score += Math.round(50 * boost);
      pushFloater(a.x, a.y - 24 * U, 'ЗОЛОТО +50', '#ffe08a', 18);
    }

    // Хвостатые кометы: крупные оставляют после себя ледяные осколки.
    if (!byShield && a.kind === 'comet') spawnCometIceShards(a);

    // Делимся на части, только если в лимите есть место для обоих обломков.
    if (!byShield && !a.noSplit && tier > 0 && game.asteroids.length + 2 <= CFG.maxAsteroids) {
      var childTier = tier - 1;
      var childR = TIER_RADIUS[childTier] * U;
      var spread = rand(0.045, 0.075) * W;
      var baseVy = Math.max(a.vy, H * 0.10) * 1.02;
      for (var dir = -1; dir <= 1; dir += 2) {
        var cx = clamp(a.x + dir * childR * 0.65, childR, Math.max(childR, W - childR));
        var child = makeAsteroid(cx, a.y, childTier, a.vx + dir * spread, baseVy, childR);
        child.spin = rand(-1.8, 1.8);
        if (a.kind === 'ice') child.kind = 'ice';
        game.asteroids.push(child);
      }
    }

    updateHud();
    return gained;
  }

  // «Страж»: автоматический щит поглощает одно попадание раз в autoShield секунд.
  // Он не требует кристаллов и не мешает ручному щиту. Срабатывает при столкновении.
  function triggerAutoShield(asteroid) {
    var max = activeShip().autoShield || 0;
    if (!max) return;
    game.autoShieldCD = max;
    game.invuln = Math.max(game.invuln, 1.6);
    game.shake = Math.max(game.shake, 7);
    game.flash = Math.max(game.flash, 0.22);
    game.flashColor = '120, 255, 225';
    Sound.shield();
    addRing(game.ship.x, game.ship.y, 16 * U, Math.max(W, H) * 0.38, 0.5, 'rgba(125, 255, 232, 0.9)', 4 * U);
    addRing(game.ship.x, game.ship.y, 8 * U, Math.max(W, H) * 0.22, 0.35, 'rgba(255, 255, 255, 0.75)', 2 * U);
    if (asteroid && game.asteroids.indexOf(asteroid) !== -1) killAsteroid(asteroid, true);
    if (labIs('warden') && labLv('wa_pulse') > 0) {
      var pulseLvl = labLv('wa_pulse');
      areaBlast(game.ship.x, game.ship.y, (128 + 30 * pulseLvl) * U, 1.2 + 0.9 * pulseLvl, 'rgba(125,255,232,0.92)', true, 0.8 + 0.35 * pulseLvl);
    }
    if (labIs('warden') && labLv('wa_retaliate') > 0) {
      game.retaliateTimer = labLv('wa_retaliate') >= 2 ? 3.0 : 2.0;
    }
    pushFloater(game.ship.x, game.ship.y - 88 * U, tr('floater.autoShield'), '#a9ffe8', 18);
  }

  /* ======================================================================
   * Боссы: по одному перед каждым новым сектором
   * ==================================================================== */

  function resetBossTimers(b) {
    b.timers = {};
    if (b.id === 'golem') { b.timers.aim = 0.45; b.timers.rain = 2.4; }
    else if (b.id === 'eye') { b.timers.spiral = 0.25; b.timers.aim = 2.1; }
    else if (b.id === 'hydra') { b.timers.head = 0.5; b.timers.ring = 3.0; b.timers.homing = 2.3; }
    else if (b.id === 'sentinel') { b.timers.cross = 0.25; b.timers.laser = 2.6; }
    else { b.timers.rain = 0.45; b.timers.ring = 2.0; b.timers.aim = 1.1; }
    b.laser = null;
    b.spiralAngle = b.spiralAngle || 0;
    b.crossAngle = b.crossAngle || 0;
    b.headIndex = b.headIndex || 0;
  }

  // Переход в новый сектор: прогресс, корабли, фон (варп запустит updateBackground).
  function onSectorReached(newSector) {
    newSector = Math.max(0, Math.floor(newSector));
    if (newSector === game.sector) return;
    game.sector = newSector;
    if (game.sector > bestSector) {
      bestSector = game.sector;
      saveBestSector(bestSector);
    }
    checkShipUnlocks();
    updateHud(true);
  }

  // Взрывает все обычные метеоры (не декор) — используется волной щита
  // в начале боя и быстрым отладочным стартом босса.
  function clearMeteorsAtBoss(showFloater) {
    var targets = game.asteroids.slice();
    var total = 0;
    for (var i = 0; i < targets.length; i++) {
      var a = targets[i];
      if (a.decor) continue;
      if (game.asteroids.indexOf(a) !== -1) total += killAsteroid(a, true);
    }
    if (showFloater && total > 0) pushFloater(game.ship.x, game.ship.y - 84 * U, '+' + total, '#c8fcff', 18);
    return total;
  }

  // Щит босса снимается волной: расширяющиеся кольца, вспышка, тряска,
  // звук и взрыв всех метеоритов на арене. В этот же момент Music запускает
  // боевую тему, поэтому «музыка + волна + начало боя» совпадают.
  function bossShieldBurst(b) {
    if (!b) return;
    addRing(b.x, b.y, b.r * 0.55, Math.max(W, H) * 1.2, 0.85, 'rgba(255, 160, 210, 0.95)', 6 * U);
    addRing(b.x, b.y, b.r * 0.28, Math.max(W, H) * 0.85, 0.65, 'rgba(255, 255, 255, 0.82)', 3 * U);
    addRing(b.x, b.y, b.r * 0.9, Math.max(W, H) * 1.55, 0.55, 'rgba(255, 220, 150, 0.7)', 4 * U);
    game.flash = Math.max(game.flash, 0.32);
    game.flashColor = '255, 160, 210';
    game.shake = Math.max(game.shake, 7);
    Sound.bossEnter();
    clearMeteorsAtBoss(true);
  }

  function startBoss(index, quick) {
    if (game.boss) return false;
    var def = BOSSES[index];
    if (!def) return false;

    var radius = def.radius * U;
    var enterFromY = -(radius + 30 * U);
    var baseY = H * 0.2;
    game.bossShots.length = 0;
    // Лаборатория удержания II: базовый запас прочности боссов +80%, а каждый
    // следующий круг добавляет ещё +60% к исходному HP. Скорость атак также
    // растёт с циклом (см. updateBoss).
    var cycle = Math.max(0, Math.floor(game.bossesDefeated / BOSSES.length));
    var bossHp = Math.max(1, Math.round(def.hp * 1.8 * (1 + 0.60 * cycle)));
    var b = {
      index: index, def: def, id: def.id, name: def.name,
      x: W / 2, y: quick ? baseY : enterFromY, baseY: baseY, r: radius,
      enterFromY: enterFromY, intro: quick ? 0 : BOSS_INTRO_TIME,
      introTotal: BOSS_INTRO_TIME, enterTime: BOSS_ENTER_TIME, shieldTime: BOSS_SHIELD_TIME,
      hp: bossHp, maxHp: bossHp, baseHp: def.hp, cycle: cycle,
      t: 0, hitFlash: 0,
      timers: {}, laser: null,
      spiralAngle: 0, crossAngle: 0, headIndex: 0
    };
    resetBossTimers(b);
    game.boss = b;
    initBossDrones(b);
    // При отладочном forceBoss бой стартует сразу; в обычном бою метеоры
    // взорвёт волной щита в конце 3-секундной зарядки.
    if (quick) clearMeteorsAtBoss(true);
    announce(tr('announce.boss', { name: def.name }), false);
    updateHud(true);
    return true;
  }

  function bossAddShot(opts) {
    var hostile = anomalyMods().hostileSpeed;
    game.bossShots.push({
      x: opts.x, y: opts.y, vx: opts.vx * hostile, vy: opts.vy * hostile,
      r: (opts.r || 11) * U,
      shape: opts.shape || 'orb',
      rgb: opts.rgb || '255, 170, 90',
      hot: opts.hot || '255, 245, 220',
      spin: opts.spin == null ? rand(-1.5, 1.5) : opts.spin,
      rot: opts.rot || 0,
      age: 0, life: opts.life || 12,
      homing: opts.homing || 0,
      source: opts.source || 'boss'
    });
  }

  function bossAimFan(b, count, spread, speed, opts) {
    opts = opts || {};
    var ox = b.x + (opts.dx || 0);
    var oy = b.y + b.r * 0.35;
    var baseAng = Math.atan2(game.ship.y - oy, game.ship.x - ox);
    for (var i = 0; i < count; i++) {
      var a = baseAng + (i - (count - 1) / 2) * spread;
      bossAddShot({
        x: ox, y: oy, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
        shape: opts.shape || 'orb', r: opts.r || 11,
        rgb: b.def.rgb, hot: b.def.hot, homing: opts.homing || 0
      });
    }
  }

  function bossRadial(b, count, speed, opts, offset) {
    opts = opts || {};
    var ox = b.x + (opts.dx || 0);
    var oy = b.y + (opts.dy || 0);
    for (var i = 0; i < count; i++) {
      var a = (offset || 0) + (i / count) * TAU;
      bossAddShot({
        x: ox, y: oy, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
        shape: opts.shape || 'orb', r: opts.r || 10,
        rgb: b.def.rgb, hot: b.def.hot
      });
    }
  }

  function bossRain(b, count, speed, shape, r) {
    for (var i = 0; i < count; i++) {
      bossAddShot({
        x: rand(W * 0.08, W * 0.92), y: -20 * U - i * 18 * U,
        vx: rand(-30, 30) * U, vy: speed,
        shape: shape, r: r || 13, rgb: b.def.rgb, hot: b.def.hot
      });
    }
  }

  /* ----------------------------------------------------------------------
   * Дроны-эскорт «Владыки Тьмы»: два небольших беспилотника летают вокруг
   * босса по эллиптической орбите и изредка стреляют в игрока. Это часть
   * боя с боссом, а не фоновый декор: их снаряды наносят урон.
   * -------------------------------------------------------------------- */

  function updateBossDronePositions(b, dt) {
    if (!b || !b.drones) return;
    for (var i = 0; i < b.drones.length; i++) {
      var d = b.drones[i];
      if (dt) d.angle += d.speed * dt;
      d.x = b.x + Math.cos(d.angle) * b.r * 1.34;
      d.y = b.y + Math.sin(d.angle) * b.r * 0.62 + b.r * 0.08;
      if (d.fireFlash > 0) d.fireFlash = Math.max(0, d.fireFlash - (dt || 0));
    }
  }

  function initBossDrones(b) {
    if (!b || b.id !== 'sovereign') {
      if (b) b.drones = null;
      return;
    }
    b.drones = [
      { angle: 0.28, speed: 0.92, phase: 0.4, cooldown: 1.55, interval: 3.0, fireFlash: 0 },
      { angle: Math.PI + 0.28, speed: 0.92, phase: 2.1, cooldown: 2.65, interval: 3.0, fireFlash: 0 }
    ];
    updateBossDronePositions(b, 0);
  }

  function updateBossDrones(b, dt) {
    if (!b || !b.drones) return;
    updateBossDronePositions(b, dt);
    for (var i = 0; i < b.drones.length; i++) {
      var d = b.drones[i];
      d.cooldown -= dt;
      if (b.intro <= 0 && d.cooldown <= 0) {
        d.cooldown = d.interval;
        d.fireFlash = 0.16;
        var a = Math.atan2(game.ship.y - d.y, game.ship.x - d.x) + rand(-0.035, 0.035);
        bossAddShot({
          x: d.x, y: d.y,
          vx: Math.cos(a) * H * 0.33, vy: Math.sin(a) * H * 0.33,
          shape: 'orb', r: 7,
          rgb: '255, 143, 196', hot: '255, 240, 246',
          source: 'drone'
        });
        Sound.droneShot();
      }
    }
  }

  function updateBoss(dt) {
    var b = game.boss;
    if (!b) return;
    if (b.intro <= 0) dt *= Math.min(2.8, 1.25 + 0.14 * (b.cycle || 0));
    b.t += dt;
    if (b.hitFlash > 0) b.hitFlash = Math.max(0, b.hitFlash - dt);
    if (b.intro > 0) {
      b.intro = Math.max(0, b.intro - dt);
      var enterTime = b.enterTime || BOSS_ENTER_TIME;
      var elapsed = (b.introTotal || BOSS_INTRO_TIME) - b.intro;
      var slideP = clamp(elapsed / Math.max(0.05, enterTime), 0, 1);
      var slideEase = 1 - Math.pow(1 - slideP, 3);
      b.x = W / 2;
      b.y = b.baseY + (b.enterFromY - b.baseY) * (1 - slideEase);
      if (b.intro <= 0) {
        b.x = W / 2;
        b.y = b.baseY;
        bossShieldBurst(b);
      }
      return;
    }

    var def = b.def;
    b.baseY = H * 0.2;
    b.x = W / 2 + Math.sin(b.t * def.swaySpeed) * W * def.sway;
    b.y = b.baseY + Math.sin(b.t * 1.8) * H * 0.015;
    updateBossDrones(b, dt);

    if (b.id === 'golem') {
      b.timers.aim -= dt;
      if (b.timers.aim <= 0) {
        b.timers.aim = 1.55;
        bossAimFan(b, 5, 0.28, H * 0.38, { shape: 'rock', r: 13 });
      }
      b.timers.rain -= dt;
      if (b.timers.rain <= 0) {
        b.timers.rain = 4.2;
        bossRain(b, 3, H * 0.34, 'rock', 14);
        game.shake = Math.max(game.shake, 2);
      }
    } else if (b.id === 'eye') {
      b.spiralAngle += dt * 2.3;
      b.timers.spiral -= dt;
      while (b.timers.spiral <= 0) {
        b.timers.spiral += 0.22;
        for (var arm = 0; arm < 2; arm++) {
          var a = b.spiralAngle + arm * Math.PI;
          bossAddShot({
            x: b.x + Math.cos(a) * b.r * 0.5, y: b.y + Math.sin(a) * b.r * 0.5,
            vx: Math.cos(a) * H * 0.30, vy: Math.sin(a) * H * 0.30,
            shape: 'orb', r: 9, rgb: def.rgb, hot: def.hot
          });
        }
      }
      b.timers.aim -= dt;
      if (b.timers.aim <= 0) {
        b.timers.aim = 3.6;
        bossAimFan(b, 3, 0.2, H * 0.42, { shape: 'orb', r: 11 });
      }
    } else if (b.id === 'hydra') {
      b.timers.head -= dt;
      if (b.timers.head <= 0) {
        b.timers.head = 0.78;
        var hx = b.x + (b.headIndex - 1) * b.r * 0.62;
        var hy = b.y + b.r * 0.35;
        var ha = Math.atan2(game.ship.y - hy, game.ship.x - hx) + rand(-0.05, 0.05);
        bossAddShot({
          x: hx, y: hy, vx: Math.cos(ha) * H * 0.42, vy: Math.sin(ha) * H * 0.42,
          shape: 'shard', r: 10, rgb: def.rgb, hot: def.hot, spin: 0
        });
        b.headIndex = (b.headIndex + 1) % 3;
      }
      b.timers.ring -= dt;
      if (b.timers.ring <= 0) {
        b.timers.ring = 4.4;
        bossRadial(b, 10, H * 0.27, { shape: 'shard', r: 9 }, b.t * 0.4);
      }
      b.timers.homing -= dt;
      if (b.timers.homing <= 0) {
        b.timers.homing = 5.4;
        for (var hs = -1; hs <= 1; hs += 2) {
          var hsa = Math.atan2(game.ship.y - b.y, game.ship.x - b.x) + hs * 0.35;
          bossAddShot({
            x: b.x + hs * b.r * 0.5, y: b.y + b.r * 0.5,
            vx: Math.cos(hsa) * H * 0.17, vy: Math.sin(hsa) * H * 0.17,
            shape: 'spore', r: 12, rgb: def.rgb, hot: def.hot,
            homing: 1.5, spin: 2
          });
        }
      }
    } else if (b.id === 'sentinel') {
      b.crossAngle += dt * 1.15;
      b.timers.cross -= dt;
      while (b.timers.cross <= 0) {
        b.timers.cross += 0.32;
        for (var k = 0; k < 4; k++) {
          var ca = b.crossAngle + k * Math.PI / 2;
          bossAddShot({
            x: b.x + Math.cos(ca) * b.r * 0.3, y: b.y + Math.sin(ca) * b.r * 0.3,
            vx: Math.cos(ca) * H * 0.32, vy: Math.sin(ca) * H * 0.32,
            shape: 'shard', r: 9, rgb: def.rgb, hot: def.hot, spin: 0
          });
        }
      }
      if (b.laser) {
        b.laser.t += dt;
        if (b.laser.phase === 'charge' && b.laser.t >= b.laser.charge) {
          b.laser.phase = 'fire';
          b.laser.t = 0;
          Sound.bossBeam();
          game.shake = Math.max(game.shake, 8);
        } else if (b.laser.phase === 'fire' && b.laser.t >= b.laser.fire) {
          b.laser = null;
          b.timers.laser = 5.2;
        }
      } else {
        b.timers.laser -= dt;
        if (b.timers.laser <= 0) {
          b.laser = {
            phase: 'charge', t: 0, charge: 1.0, fire: 0.5,
            x: clamp(game.ship.x, W * 0.08, W * 0.92),
            width: 32 * U
          };
          Sound.bossCharge();
        }
      }
    } else {
      // «Владыка тьмы»: звёздный дождь, кольца и веер.
      b.timers.rain -= dt;
      if (b.timers.rain <= 0) {
        b.timers.rain = 0.62;
        bossRain(b, 1, H * 0.34, 'star', 12);
      }
      b.timers.ring -= dt;
      if (b.timers.ring <= 0) {
        b.timers.ring = 2.9;
        bossRadial(b, 14, H * 0.25, { shape: 'orb', r: 10 }, b.t * 0.6);
      }
      b.timers.aim -= dt;
      if (b.timers.aim <= 0) {
        b.timers.aim = 1.9;
        bossAimFan(b, 5, 0.19, H * 0.4, { shape: 'star', r: 11 });
      }
    }
  }

  function updateBossShots(dt) {
    var shots = game.bossShots;
    for (var i = shots.length - 1; i >= 0; i--) {
      var s = shots[i];
      s.age += dt;
      if (s.homing > 0) {
        var homingTarget = game.mirages.length ? game.mirages[0] : game.ship;
        var dx = homingTarget.x - s.x;
        var dy = homingTarget.y - s.y;
        var want = Math.atan2(dy, dx);
        var cur = Math.atan2(s.vy, s.vx);
        var diff = want - cur;
        while (diff > Math.PI) diff -= TAU;
        while (diff < -Math.PI) diff += TAU;
        var turn = clamp(diff, -s.homing * dt, s.homing * dt);
        cur += turn;
        var sp = Math.sqrt(s.vx * s.vx + s.vy * s.vy) || 1;
        s.vx = Math.cos(cur) * sp;
        s.vy = Math.sin(cur) * sp;
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.rot += s.spin * dt;
      if (s.age > s.life || s.x < -70 * U || s.x > W + 70 * U || s.y > H + 70 * U || s.y < -160 * U) {
        shots.splice(i, 1);
      }
    }
  }

  function damageBoss(amount, hx, hy) {
    var b = game.boss;
    if (!b || b.intro > 0) return;
    amount = Number(amount) || 1;
    if (game.markTarget === b && game.markTimer > 0 && labIs('scout')) amount *= 1.3 + 0.125 * labLv('sc_mark');
    if (game.bossMarkTimer > 0 && labIs('reaper')) amount *= 1 + 0.175 * labLv('re_mark');
    b.hp = Math.max(0, b.hp - amount);
    b.hitFlash = 0.12;
    Sound.bossHit();
    for (var i = 0; i < 3; i++) {
      var a = rand(0, TAU);
      var sp = rand(50, 170) * (H / 720);
      var life = rand(0.15, 0.35);
      addParticle({
        x: hx != null ? hx : b.x, y: hy != null ? hy : b.y,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: life, maxLife: life,
        size: rand(1.4, 2.8) * U,
        color: 'rgb(' + (b.def.hot || '255, 255, 255') + ')', spark: true
      });
    }
    updateHud();
    if (b.hp <= 0) onBossDefeated();
  }

  function onBossDefeated() {
    var b = game.boss;
    if (!b) return;
    Sound.bossDown();
    game.bossShots.length = 0;
    game.shake = Math.max(game.shake, 18);
    game.flash = Math.max(game.flash, 0.35);
    game.flashColor = '255, 220, 150';
    addRing(b.x, b.y, b.r * 0.5, Math.max(W, H) * 0.8, 0.7, 'rgba(255, 230, 160, 0.9)', 5 * U);
    addRing(b.x, b.y, b.r * 0.2, Math.max(W, H) * 0.55, 0.55, 'rgba(255, 255, 255, 0.8)', 3 * U);
    for (var i = 0; i < 26; i++) {
      var a = rand(0, TAU);
      var sp = rand(80, 380) * (H / 720);
      var life = rand(0.4, 0.9);
      addParticle({
        x: b.x + rand(-b.r * 0.4, b.r * 0.4), y: b.y + rand(-b.r * 0.4, b.r * 0.4),
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: life, maxLife: life,
        size: rand(2, 4.6) * U,
        color: i % 3 === 0 ? '#ffd98a' : (i % 3 === 1 ? '#ff8ec4' : '#9df3ff'),
        spark: true
      });
    }
    var bonus = Math.round(250 * (b.index + 1) * (game.effects.score > 0 ? 2 : 1) * (activeShip().scoreMult || 1) * anomalyMods().score);
    game.score += bonus;
    pushFloater(b.x, b.y, '+' + bonus, '#fff1c8', 20);
    pushFloater(game.ship.x, game.ship.y - 110 * U, tr('announce.bossDefeated'), '#ffd98a', 22);

    game.boss = null;
    game.bossesDefeated += 1;
    onSectorReached(game.sector + 1);
    labTrack('bosses', 1);
    labRecordShipBest();
    updateHud(true);
    // Выбор модуля замораживает бой. Если все модули уже максимальны,
    // просто сообщаем об аномалии нового сектора и продолжаем забег.
    if (!openRelicDraft()) announceSectorAnomaly();
  }

  function drawBossShot(s) {
    var r = s.r;
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.rot);
    ctx.globalCompositeOperation = 'lighter';
    if (s.shape === 'orb' || s.shape === 'spore') {
      var g = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 2.6);
      g.addColorStop(0, 'rgba(' + s.hot + ', 0.95)');
      g.addColorStop(0.35, 'rgba(' + s.rgb + ', 0.7)');
      g.addColorStop(1, 'rgba(' + s.rgb + ', 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, r * 2.6, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(' + s.hot + ', 0.9)';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.55, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(' + s.rgb + ', 0.65)';
      ctx.lineWidth = 1.5 * U;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.15, 0, TAU);
      ctx.stroke();
      if (s.shape === 'spore') {
        ctx.strokeStyle = 'rgba(' + s.hot + ', 0.5)';
        ctx.lineWidth = 1.2 * U;
        for (var k = 0; k < 5; k++) {
          var a = k * TAU / 5 + worldTime * 1.8;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * r * 1.2, Math.sin(a) * r * 1.2);
          ctx.lineTo(Math.cos(a + 0.35) * r * 1.9, Math.sin(a + 0.35) * r * 1.9);
          ctx.stroke();
        }
      }
    } else if (s.shape === 'shard') {
      ctx.fillStyle = 'rgba(' + s.rgb + ', 0.35)';
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.9);
      ctx.lineTo(r * 0.9, 0);
      ctx.lineTo(0, r * 1.9);
      ctx.lineTo(-r * 0.9, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(' + s.hot + ', 0.85)';
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.35);
      ctx.lineTo(r * 0.42, 0);
      ctx.lineTo(0, r * 1.35);
      ctx.lineTo(-r * 0.42, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(' + s.hot + ', 0.95)';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.35, 0, TAU);
      ctx.fill();
    } else if (s.shape === 'star') {
      var sg = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 2.8);
      sg.addColorStop(0, 'rgba(' + s.hot + ', 0.85)');
      sg.addColorStop(0.35, 'rgba(' + s.rgb + ', 0.45)');
      sg.addColorStop(1, 'rgba(' + s.rgb + ', 0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(0, 0, r * 2.8, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(' + s.hot + ', 0.95)';
      ctx.beginPath();
      for (var st = 0; st < 8; st++) {
        var sa = st * TAU / 8 - Math.PI / 2;
        var rr = (st % 2 === 0 ? r * 1.7 : r * 0.55);
        if (st === 0) ctx.moveTo(Math.cos(sa) * rr, Math.sin(sa) * rr);
        else ctx.lineTo(Math.cos(sa) * rr, Math.sin(sa) * rr);
      }
      ctx.closePath();
      ctx.fill();
    } else {
      // rock
      var rg = ctx.createRadialGradient(-r * 0.25, -r * 0.25, r * 0.1, 0, 0, r * 1.25);
      rg.addColorStop(0, 'rgba(' + s.hot + ', 0.95)');
      rg.addColorStop(0.45, 'rgba(' + s.rgb + ', 0.9)');
      rg.addColorStop(1, 'rgba(' + s.rgb + ', 0.35)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      for (var pk = 0; pk < 8; pk++) {
        var pa = pk * TAU / 8;
        var pr = r * (pk % 2 === 0 ? 1.15 : 0.82);
        if (pk === 0) ctx.moveTo(Math.cos(pa) * pr, Math.sin(pa) * pr);
        else ctx.lineTo(Math.cos(pa) * pr, Math.sin(pa) * pr);
      }
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(' + s.hot + ', 0.7)';
      ctx.lineWidth = 1.5 * U;
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 250, 235, 0.75)';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.28, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawBossShots() {
    var b = game.boss;

    // Лазер «Крестоносца»: сначала предупреждение, затем луч.
    if (b && b.laser) {
      var L = b.laser;
      var startY = b.y + b.r * 0.25;
      var endY = H + 20;
      ctx.save();
      if (L.phase === 'charge') {
        var ck = clamp(L.t / L.charge, 0, 1);
        ctx.globalAlpha = 0.35 + 0.4 * ck;
        ctx.strokeStyle = 'rgba(255, 230, 160, 0.9)';
        ctx.lineWidth = 2 * U;
        ctx.setLineDash([10 * U, 8 * U]);
        ctx.lineDashOffset = -worldTime * 60 * U;
        ctx.beginPath();
        ctx.moveTo(L.x, startY);
        ctx.lineTo(L.x, endY);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 0.10 + 0.16 * ck;
        ctx.fillStyle = 'rgba(255, 220, 150, 0.9)';
        ctx.fillRect(L.x - L.width * 0.5, startY, L.width, endY - startY);
      } else {
        ctx.globalCompositeOperation = 'lighter';
        var gw = L.width * (0.85 + 0.15 * Math.sin(worldTime * 36));
        var grad = ctx.createLinearGradient(L.x - gw, 0, L.x + gw, 0);
        grad.addColorStop(0, 'rgba(255, 150, 80, 0)');
        grad.addColorStop(0.36, 'rgba(255, 220, 150, 0.4)');
        grad.addColorStop(0.5, 'rgba(255, 255, 255, 0.95)');
        grad.addColorStop(0.64, 'rgba(255, 220, 150, 0.4)');
        grad.addColorStop(1, 'rgba(255, 150, 80, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(L.x - gw, startY, gw * 2, endY - startY);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
        ctx.fillRect(L.x - L.width * 0.1, startY, L.width * 0.2, endY - startY);
      }
      ctx.restore();
    }

    for (var i = 0; i < game.bossShots.length; i++) {
      drawBossShot(game.bossShots[i]);
    }
  }

  // Отрисовка пяти боссов: массивные боевые корабли, от тяжёлого штурмовика
  // к трёхкорпусному линкору и флагману. Механика атак при этом не меняется.
  function drawBoss() {
    var b = game.boss;
    if (!b) return;
    var def = b.def;
    var r = b.r;
    var t = b.t;
    var appear = clamp(bossSlideProgress(b), 0.05, 1);

    ctx.save();
    ctx.translate(b.x, b.y);
    var scale = 0.75 + 0.25 * appear;
    ctx.scale(scale, scale);
    ctx.globalAlpha = appear;

    // Общее свечение за кораблём
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var aura = ctx.createRadialGradient(0, 0, r * 0.25, 0, 0, r * 1.95);
    aura.addColorStop(0, 'rgba(' + def.rgb + ', 0.25)');
    aura.addColorStop(1, 'rgba(' + def.rgb + ', 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.95, 0, TAU);
    ctx.fill();
    ctx.restore();

    // ---------- Общие помощники отрисовки ----------
    function flame(x, y, w, len, rgb, hot) {
      var flick = 0.9 + 0.12 * Math.sin(t * 27 + x * 0.07);
      var l = len * flick;
      var g = ctx.createLinearGradient(0, y, 0, y - l);
      g.addColorStop(0, 'rgba(' + hot + ', 0.95)');
      g.addColorStop(0.35, 'rgba(' + rgb + ', 0.7)');
      g.addColorStop(1, 'rgba(' + rgb + ', 0)');
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(x - w, y);
      ctx.quadraticCurveTo(x - w * 0.6, y - l * 0.55, x, y - l);
      ctx.quadraticCurveTo(x + w * 0.6, y - l * 0.55, x + w, y);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    function engine(x, y, w, len, rgb, hot) {
      flame(x, y, w * 0.6, len, rgb, hot);
      ctx.fillStyle = '#0c0a14';
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.lineWidth = 1.2 * U;
      ctx.beginPath();
      ctx.ellipse(x, y, w * 0.72, w * 0.32, 0, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(' + hot + ', 0.85)';
      ctx.beginPath();
      ctx.ellipse(x, y, w * 0.42, w * 0.16, 0, 0, TAU);
      ctx.fill();
    }

    function glow(x, y, rad, rgb, hot) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var g = ctx.createRadialGradient(x, y, 0, x, y, rad);
      g.addColorStop(0, 'rgba(' + hot + ', 0.95)');
      g.addColorStop(0.32, 'rgba(' + rgb + ', 0.7)');
      g.addColorStop(1, 'rgba(' + rgb + ', 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    function plate(points, fill, stroke, lw) {
      ctx.beginPath();
      for (var i = 0; i < points.length; i++) {
        if (i === 0) ctx.moveTo(points[i][0], points[i][1]);
        else ctx.lineTo(points[i][0], points[i][1]);
      }
      ctx.closePath();
      if (fill) {
        ctx.fillStyle = fill;
        ctx.fill();
      }
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = lw || 1.5 * U;
        ctx.stroke();
      }
    }

    function line(x1, y1, x2, y2, color, lw) {
      ctx.strokeStyle = color;
      ctx.lineWidth = lw || 1.2 * U;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }

    function light(x, y, rad, color) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, TAU);
      ctx.fill();
    }

    if (b.id === 'golem') {
      // ===== «Глыба» — тяжёлый бронированный штурмовик =====
      engine(-r * 0.29, -r * 0.55, r * 0.18, r * 0.48, def.rgb, def.hot);
      engine(r * 0.29, -r * 0.55, r * 0.18, r * 0.48, def.rgb, def.hot);
      engine(0, -r * 0.62, r * 0.15, r * 0.38, def.rgb, def.hot);

      // Хвостовые стабилизаторы
      for (var gs = -1; gs <= 1; gs += 2) {
        plate([[gs * r * 0.25, -r * 0.37], [gs * r * 0.74, -r * 0.84], [gs * r * 0.58, -r * 0.3], [gs * r * 0.34, -r * 0.22]], '#261722', 'rgba(255, 170, 100, 0.38)', 1.5 * U);
        line(gs * r * 0.51, -r * 0.69, gs * r * 0.4, -r * 0.41, 'rgba(255, 190, 130, 0.25)', 1.2 * U);
      }

      // Крылья с бронёй и орудийными гондолами
      for (var gs2 = -1; gs2 <= 1; gs2 += 2) {
        var gwg = ctx.createLinearGradient(gs2 * r * 0.3, 0, gs2 * r * 1.16, 0);
        gwg.addColorStop(0, '#7d4a38');
        gwg.addColorStop(0.55, '#a15c3a');
        gwg.addColorStop(1, '#3a2026');
        plate([[gs2 * r * 0.32, r * 0.3], [gs2 * r * 1.04, r * 0.04], [gs2 * r * 1.14, -r * 0.1], [gs2 * r * 0.88, -r * 0.26], [gs2 * r * 0.4, -r * 0.34]], gwg, 'rgba(255, 185, 125, 0.5)', 2 * U);
        plate([[gs2 * r * 0.52, r * 0.04], [gs2 * r * 0.92, -r * 0.08], [gs2 * r * 0.78, -r * 0.2], [gs2 * r * 0.5, -r * 0.13]], 'rgba(38, 22, 32, 0.62)', 'rgba(255, 190, 130, 0.32)', 1.2 * U);
        // Орудийная гондола на законцовке
        plate([[gs2 * r * 0.92, -r * 0.17], [gs2 * r * 1.04, -r * 0.16], [gs2 * r * 1.02, r * 0.02], [gs2 * r * 0.9, r * 0.03]], '#1b121c', 'rgba(255, 180, 110, 0.55)', 1.3 * U);
        line(gs2 * r * 0.96, -r * 0.06, gs2 * r * 0.96, r * 0.24, 'rgba(255, 170, 100, 0.85)', r * 0.05);
        glow(gs2 * r * 0.96, r * 0.26, r * 0.1, '255, 170, 90', '255, 245, 210');
        light(gs2 * r * 1.0, -r * 0.12, r * 0.028, '#ffb066');
        // Заклёпки и лючки
        for (var gr = 0; gr < 3; gr++) {
          ctx.fillStyle = 'rgba(255, 210, 160, 0.35)';
          ctx.beginPath();
          ctx.arc(gs2 * r * (0.6 + gr * 0.1), r * 0.04 - gr * r * 0.04, r * 0.012, 0, TAU);
          ctx.fill();
        }
      }

      // Центральный корпус
      var gh = ctx.createLinearGradient(0, -r * 0.7, 0, r * 1.1);
      gh.addColorStop(0, '#281a24');
      gh.addColorStop(0.45, '#774634');
      gh.addColorStop(1, '#b36841');
      plate([[0, r * 1.1], [r * 0.25, r * 0.82], [r * 0.38, r * 0.4], [r * 0.34, -r * 0.36], [r * 0.18, -r * 0.62], [-r * 0.18, -r * 0.62], [-r * 0.34, -r * 0.36], [-r * 0.38, r * 0.4], [-r * 0.25, r * 0.82]], gh, 'rgba(255, 190, 130, 0.65)', 2.5 * U);
      plate([[0, r * 0.92], [r * 0.16, r * 0.66], [r * 0.24, r * 0.25], [r * 0.19, -r * 0.28], [0, -r * 0.52], [-r * 0.19, -r * 0.28], [-r * 0.24, r * 0.25], [-r * 0.16, r * 0.66]], 'rgba(48, 28, 30, 0.62)', 'rgba(255, 185, 130, 0.32)', 1.3 * U);
      plate([[0, r * 1.1], [r * 0.09, r * 0.8], [0, r * 0.62], [-r * 0.09, r * 0.8]], '#24131c', 'rgba(255, 210, 150, 0.45)', 1.2 * U);
      line(0, r * 0.35, 0, r * 0.8, 'rgba(255, 180, 120, 0.35)', 1.2 * U);
      line(-r * 0.3, r * 0.15, r * 0.3, r * 0.15, 'rgba(30, 18, 24, 0.65)', 2 * U);
      line(-r * 0.26, -r * 0.2, r * 0.26, -r * 0.2, 'rgba(255, 170, 100, 0.22)', 1.2 * U);

      // Главные орудия
      for (var gc = -1; gc <= 1; gc += 2) {
        plate([[gc * r * 0.2, r * 0.15], [gc * r * 0.38, r * 0.18], [gc * r * 0.38, r * 0.72], [gc * r * 0.2, r * 0.68]], '#1b121c', 'rgba(255, 180, 110, 0.55)', 1.4 * U);
        line(gc * r * 0.29, r * 0.62, gc * r * 0.29, r * 0.92, 'rgba(255, 150, 90, 0.9)', r * 0.08);
        glow(gc * r * 0.29, r * 0.93, r * 0.12, '255, 170, 90', '255, 245, 210');
        // Вспомогательная турель
        plate([[gc * r * 0.42, r * 0.04], [gc * r * 0.56, r * 0.07], [gc * r * 0.56, r * 0.38], [gc * r * 0.42, r * 0.34]], '#2a1a22', 'rgba(255, 170, 100, 0.35)', 1.1 * U);
        line(gc * r * 0.49, r * 0.32, gc * r * 0.49, r * 0.52, 'rgba(255, 160, 100, 0.8)', r * 0.045);
      }

      // Реактор
      glow(0, r * 0.02, r * 0.3, '255, 150, 80', '255, 245, 210');
      ctx.fillStyle = '#2a1620';
      ctx.beginPath();
      ctx.arc(0, r * 0.02, r * 0.17, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 190, 120, 0.7)';
      ctx.lineWidth = 1.8 * U;
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 200, 130, 0.92)';
      ctx.beginPath();
      ctx.arc(0, r * 0.02, r * 0.07, 0, TAU);
      ctx.fill();

      // Ходовая рубка
      plate([[-r * 0.15, -r * 0.34], [r * 0.15, -r * 0.34], [r * 0.11, -r * 0.56], [-r * 0.11, -r * 0.56]], '#1c111a', 'rgba(255, 190, 130, 0.45)', 1.2 * U);
      ctx.fillStyle = 'rgba(255, 214, 150, 0.9)';
      for (var gw = -1; gw <= 1; gw++) ctx.fillRect(gw * r * 0.055 - r * 0.015, -r * 0.49, r * 0.03, r * 0.045);
      line(0, -r * 0.56, 0, -r * 0.7, 'rgba(255, 180, 120, 0.5)', 1.2 * U);
      glow(0, -r * 0.7, r * 0.07, '255, 180, 110', '255, 240, 200');
    } else if (b.id === 'eye') {
      // ===== «Око Бездны» — скоростной крейсер с гигантским сенсором =====
      engine(-r * 0.42, -r * 0.5, r * 0.19, r * 0.58, '164, 116, 255', '244, 236, 255');
      engine(r * 0.42, -r * 0.5, r * 0.19, r * 0.58, '164, 116, 255', '244, 236, 255');
      engine(0, -r * 0.62, r * 0.15, r * 0.42, '125, 243, 255', '240, 255, 255');

      // Хвостовые клыки
      for (var es = -1; es <= 1; es += 2) {
        plate([[es * r * 0.22, -r * 0.34], [es * r * 0.68, -r * 0.86], [es * r * 0.52, -r * 0.34], [es * r * 0.32, -r * 0.2]], '#130c24', 'rgba(190, 150, 255, 0.42)', 1.5 * U);
        line(es * r * 0.47, -r * 0.7, es * r * 0.36, -r * 0.4, 'rgba(125, 243, 255, 0.32)', 1.2 * U);
      }

      // Крылья-полумесяцы
      for (var es2 = -1; es2 <= 1; es2 += 2) {
        var ewg = ctx.createLinearGradient(es2 * r * 0.25, 0, es2 * r * 1.16, 0);
        ewg.addColorStop(0, '#2a164f');
        ewg.addColorStop(0.55, '#4a2a8a');
        ewg.addColorStop(1, '#140b2c');
        plate([[es2 * r * 0.2, r * 0.22], [es2 * r * 1.16, -r * 0.06], [es2 * r * 1.08, -r * 0.3], [es2 * r * 0.68, -r * 0.4], [es2 * r * 0.34, -r * 0.26]], ewg, 'rgba(190, 160, 255, 0.52)', 2 * U);
        plate([[es2 * r * 0.4, r * 0.08], [es2 * r * 0.94, -r * 0.14], [es2 * r * 0.76, -r * 0.28], [es2 * r * 0.42, -r * 0.17]], 'rgba(20, 12, 42, 0.55)', 'rgba(125, 243, 255, 0.3)', 1.2 * U);
        line(es2 * r * 0.42, r * 0.18, es2 * r * 1.08, -r * 0.08, 'rgba(125, 243, 255, 0.5)', 1.4 * U);
        // Крыльевой сенсор
        glow(es2 * r * 1.0, -r * 0.15, r * 0.15, '125, 243, 255', '240, 255, 255');
        ctx.fillStyle = '#0d0820';
        ctx.beginPath();
        ctx.arc(es2 * r * 1.0, -r * 0.15, r * 0.075, 0, TAU);
        ctx.fill();
        ctx.fillStyle = 'rgba(125, 243, 255, 0.92)';
        ctx.beginPath();
        ctx.arc(es2 * r * 1.0, -r * 0.15, r * 0.032, 0, TAU);
        ctx.fill();
        // Длинные лэнсы
        plate([[es2 * r * 0.5, -r * 0.02], [es2 * r * 0.64, r * 0.04], [es2 * r * 0.66, r * 0.78], [es2 * r * 0.55, r * 0.74]], '#160e30', 'rgba(190, 160, 255, 0.45)', 1.2 * U);
        line(es2 * r * 0.6, r * 0.65, es2 * r * 0.63, r * 1.0, 'rgba(198, 140, 255, 0.95)', r * 0.055);
        glow(es2 * r * 0.63, r * 1.02, r * 0.13, '198, 140, 255', '244, 236, 255');
      }

      // Центральный фюзеляж
      var eh = ctx.createLinearGradient(0, -r * 0.78, 0, r * 1.1);
      eh.addColorStop(0, '#120a28');
      eh.addColorStop(0.5, '#3b1e72');
      eh.addColorStop(1, '#6f46c4');
      plate([[0, r * 1.1], [r * 0.14, r * 0.8], [r * 0.28, r * 0.42], [r * 0.3, -r * 0.1], [r * 0.22, -r * 0.55], [0, -r * 0.75], [-r * 0.22, -r * 0.55], [-r * 0.3, -r * 0.1], [-r * 0.28, r * 0.42], [-r * 0.14, r * 0.8]], eh, 'rgba(205, 175, 255, 0.62)', 2.4 * U);
      line(0, r * 0.45, 0, r * 0.95, 'rgba(190, 150, 255, 0.45)', 1.4 * U);
      line(-r * 0.2, r * 0.06, r * 0.2, r * 0.06, 'rgba(15, 8, 32, 0.7)', 2 * U);

      // Вращающиеся кольца сенсора
      ctx.save();
      ctx.translate(0, r * 0.1);
      ctx.strokeStyle = 'rgba(125, 243, 255, 0.55)';
      ctx.lineWidth = 2.1 * U;
      for (var er = 0; er < 3; er++) {
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.42, t * 0.7 + er * 2.1, t * 0.7 + er * 2.1 + 0.9);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(198, 140, 255, 0.45)';
      ctx.lineWidth = 1.6 * U;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.52, r * 0.4, t * -0.35, 0, TAU);
      ctx.stroke();
      for (var ed = 0; ed < 4; ed++) {
        var eda = t * 0.9 + ed * Math.PI / 2;
        light(Math.cos(eda) * r * 0.5, Math.sin(eda) * r * 0.4, r * 0.024, ed % 2 ? '#c68cff' : '#7df3ff');
      }
      ctx.restore();

      // Гигантский сенсор-«глаз»
      glow(0, r * 0.1, r * 0.5, '198, 140, 255', '244, 236, 255');
      ctx.fillStyle = '#0d0820';
      ctx.beginPath();
      ctx.arc(0, r * 0.1, r * 0.34, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(220, 200, 255, 0.62)';
      ctx.lineWidth = 2.2 * U;
      ctx.stroke();
      var eiris = ctx.createRadialGradient(-r * 0.05, r * 0.06, r * 0.02, 0, r * 0.1, r * 0.3);
      eiris.addColorStop(0, '#ffffff');
      eiris.addColorStop(0.28, '#a6f6ff');
      eiris.addColorStop(0.65, '#7a4fe0');
      eiris.addColorStop(1, '#180c38');
      ctx.fillStyle = eiris;
      ctx.beginPath();
      ctx.arc(0, r * 0.1, r * 0.255, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#05020e';
      ctx.beginPath();
      ctx.ellipse(0, r * 0.1, r * 0.05, r * 0.19, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.beginPath();
      ctx.arc(-r * 0.09, r * 0.01, r * 0.055, 0, TAU);
      ctx.fill();

      // Носовой излучатель
      plate([[-r * 0.12, r * 0.8], [r * 0.12, r * 0.8], [r * 0.07, r * 1.02], [-r * 0.07, r * 1.02]], '#180e34', 'rgba(198, 140, 255, 0.55)', 1.4 * U);
      glow(0, r * 1.02, r * 0.16, '198, 140, 255', '244, 236, 255');

      // Рубка и антенны
      plate([[-r * 0.12, -r * 0.4], [r * 0.12, -r * 0.4], [r * 0.08, -r * 0.62], [-r * 0.08, -r * 0.62]], '#110a24', 'rgba(198, 140, 255, 0.45)', 1.2 * U);
      ctx.fillStyle = 'rgba(170, 245, 255, 0.9)';
      for (var ew = -1; ew <= 1; ew++) ctx.fillRect(ew * r * 0.045 - r * 0.012, -r * 0.54, r * 0.024, r * 0.035);
      line(-r * 0.08, -r * 0.62, -r * 0.14, -r * 0.78, 'rgba(125, 243, 255, 0.55)', 1.2 * U);
      line(r * 0.08, -r * 0.62, r * 0.14, -r * 0.78, 'rgba(125, 243, 255, 0.55)', 1.2 * U);
    } else if (b.id === 'hydra') {
      // ===== «Гидра» — трёхкорпусный линкор =====
      engine(-r * 0.44, -r * 0.52, r * 0.16, r * 0.5, def.rgb, def.hot);
      engine(-r * 0.22, -r * 0.55, r * 0.14, r * 0.45, def.rgb, def.hot);
      engine(0, -r * 0.6, r * 0.15, r * 0.46, def.rgb, def.hot);
      engine(r * 0.22, -r * 0.55, r * 0.14, r * 0.45, def.rgb, def.hot);
      engine(r * 0.44, -r * 0.52, r * 0.16, r * 0.5, def.rgb, def.hot);

      // Хвостовые плавники
      for (var hs = -1; hs <= 1; hs += 2) {
        plate([[hs * r * 0.26, -r * 0.36], [hs * r * 0.78, -r * 0.8], [hs * r * 0.6, -r * 0.3], [hs * r * 0.36, -r * 0.2]], '#0c2424', 'rgba(125, 255, 176, 0.4)', 1.5 * U);
        line(hs * r * 0.5, -r * 0.66, hs * r * 0.38, -r * 0.38, 'rgba(216, 255, 122, 0.32)', 1.2 * U);
      }

      // Боковые корпуса-«головы» и броневые шеи
      for (var hs2 = -1; hs2 <= 1; hs2 += 2) {
        plate([[hs2 * r * 0.16, r * 0.02], [hs2 * r * 0.7, r * 0.2], [hs2 * r * 0.66, r * 0.4], [hs2 * r * 0.16, r * 0.3]], '#123032', 'rgba(125, 255, 176, 0.42)', 1.6 * U);
        line(hs2 * r * 0.28, r * 0.16, hs2 * r * 0.6, r * 0.32, 'rgba(216, 255, 122, 0.55)', 2.2 * U);
        var hwg = ctx.createLinearGradient(hs2 * r * 0.44, 0, hs2 * r * 0.84, 0);
        hwg.addColorStop(0, '#1c4e42');
        hwg.addColorStop(0.55, '#2a8a6a');
        hwg.addColorStop(1, '#0c2628');
        plate([[hs2 * r * 0.44, r * 0.2], [hs2 * r * 0.48, r * 0.65], [hs2 * r * 0.62, r * 1.05], [hs2 * r * 0.78, r * 0.7], [hs2 * r * 0.82, r * 0.15], [hs2 * r * 0.74, -r * 0.28], [hs2 * r * 0.55, -r * 0.45], [hs2 * r * 0.44, -r * 0.15]], hwg, 'rgba(160, 255, 200, 0.55)', 2.2 * U);
        // Бронелисты на боковом корпусе
        plate([[hs2 * r * 0.53, r * 0.12], [hs2 * r * 0.72, r * 0.08], [hs2 * r * 0.7, r * 0.58], [hs2 * r * 0.6, r * 0.8]], 'rgba(8, 32, 32, 0.58)', 'rgba(160, 255, 200, 0.3)', 1.2 * U);
        // Носовое орудие-«пасть»
        line(hs2 * r * 0.62, r * 0.62, hs2 * r * 0.62, r * 1.04, 'rgba(125, 255, 176, 0.95)', r * 0.07);
        glow(hs2 * r * 0.62, r * 1.05, r * 0.15, '125, 255, 176', '241, 255, 232');
        // Мандибулы-клыки
        plate([[hs2 * r * 0.74, r * 0.74], [hs2 * r * 0.86, r * 1.02], [hs2 * r * 0.76, r * 0.9]], '#0d2a2a', 'rgba(160, 255, 200, 0.5)', 1.1 * U);
        plate([[hs2 * r * 0.5, r * 0.76], [hs2 * r * 0.42, r * 1.0], [hs2 * r * 0.48, r * 0.88]], '#0d2a2a', 'rgba(160, 255, 200, 0.45)', 1.1 * U);
        // Сенсор-«глаз» на корпусе
        glow(hs2 * r * 0.64, r * 0.36, r * 0.09, '216, 255, 122', '255, 255, 235');
        ctx.fillStyle = '#041414';
        ctx.beginPath();
        ctx.ellipse(hs2 * r * 0.64, r * 0.36, r * 0.055, r * 0.028, 0.35 * hs2, 0, TAU);
        ctx.fill();
        // Внешний плавник
        plate([[hs2 * r * 0.78, r * 0.2], [hs2 * r * 1.06, r * 0.3], [hs2 * r * 0.92, r * 0.5], [hs2 * r * 0.76, r * 0.46]], '#0e2a2c', 'rgba(125, 255, 176, 0.4)', 1.2 * U);
        line(hs2 * r * 0.82, r * 0.28, hs2 * r * 0.98, r * 0.35, 'rgba(216, 255, 122, 0.45)', 1.2 * U);
      }

      // Центральный корпус
      var hh = ctx.createLinearGradient(0, -r * 0.82, 0, r * 1.14);
      hh.addColorStop(0, '#0b2022');
      hh.addColorStop(0.48, '#1d5b4c');
      hh.addColorStop(1, '#45b58c');
      plate([[0, r * 1.14], [r * 0.22, r * 0.84], [r * 0.36, r * 0.42], [r * 0.36, -r * 0.24], [r * 0.5, -r * 0.54], [r * 0.22, -r * 0.62], [0, -r * 0.84], [-r * 0.22, -r * 0.62], [-r * 0.5, -r * 0.54], [-r * 0.36, -r * 0.24], [-r * 0.36, r * 0.42], [-r * 0.22, r * 0.84]], hh, 'rgba(160, 255, 200, 0.6)', 2.6 * U);
      plate([[0, r * 0.95], [r * 0.16, r * 0.68], [r * 0.24, r * 0.25], [r * 0.2, -r * 0.28], [0, -r * 0.56], [-r * 0.2, -r * 0.28], [-r * 0.24, r * 0.25], [-r * 0.16, r * 0.68]], 'rgba(7, 28, 28, 0.62)', 'rgba(160, 255, 200, 0.32)', 1.3 * U);
      // Центральный носовой таран-орудие
      plate([[-r * 0.12, r * 0.78], [r * 0.12, r * 0.78], [r * 0.08, r * 1.12], [-r * 0.08, r * 1.12]], '#0c2626', 'rgba(160, 255, 200, 0.55)', 1.4 * U);
      line(0, r * 0.86, 0, r * 1.13, 'rgba(125, 255, 176, 0.95)', r * 0.07);
      glow(0, r * 1.14, r * 0.15, '125, 255, 176', '241, 255, 232');
      // Плиты и энергоканалы
      line(-r * 0.28, r * 0.14, r * 0.28, r * 0.14, 'rgba(6, 24, 24, 0.65)', 2 * U);
      line(-r * 0.22, -r * 0.22, r * 0.22, -r * 0.22, 'rgba(160, 255, 200, 0.24)', 1.2 * U);
      for (var hg = -1; hg <= 1; hg += 2) {
        line(hg * r * 0.24, -r * 0.3, hg * r * 0.34, r * 0.36, 'rgba(216, 255, 122, 0.36)', 1.5 * U);
        // Малые турели на палубе
        plate([[hg * r * 0.24, r * 0.2], [hg * r * 0.36, r * 0.22], [hg * r * 0.36, r * 0.4], [hg * r * 0.24, r * 0.38]], '#0f2e2c', 'rgba(160, 255, 200, 0.35)', 1.1 * U);
        line(hg * r * 0.3, r * 0.38, hg * r * 0.3, r * 0.54, 'rgba(125, 255, 176, 0.75)', r * 0.04);
      }
      // Реактор
      glow(0, r * 0.02, r * 0.3, '125, 255, 176', '241, 255, 232');
      ctx.fillStyle = '#072020';
      ctx.beginPath();
      ctx.arc(0, r * 0.02, r * 0.16, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(160, 255, 200, 0.65)';
      ctx.lineWidth = 1.8 * U;
      ctx.stroke();
      ctx.fillStyle = 'rgba(216, 255, 122, 0.95)';
      ctx.beginPath();
      ctx.arc(0, r * 0.02, r * 0.065, 0, TAU);
      ctx.fill();
      // Ходовая рубка и окна
      plate([[-r * 0.15, -r * 0.36], [r * 0.15, -r * 0.36], [r * 0.1, -r * 0.58], [-r * 0.1, -r * 0.58]], '#081e1e', 'rgba(160, 255, 200, 0.45)', 1.2 * U);
      ctx.fillStyle = 'rgba(216, 255, 180, 0.9)';
      for (var hw = -1; hw <= 1; hw++) ctx.fillRect(hw * r * 0.05 - r * 0.014, -r * 0.5, r * 0.028, r * 0.04);
      line(-r * 0.08, -r * 0.58, -r * 0.15, -r * 0.76, 'rgba(125, 255, 176, 0.5)', 1.2 * U);
      line(r * 0.08, -r * 0.58, r * 0.15, -r * 0.76, 'rgba(125, 255, 176, 0.5)', 1.2 * U);
    } else if (b.id === 'sentinel') {
      // ===== «Крестоносец» — тяжёлый крейсер с крестовыми крыльями =====
      engine(-r * 0.34, -r * 0.54, r * 0.16, r * 0.44, '255, 209, 102', '255, 247, 220');
      engine(-r * 0.12, -r * 0.58, r * 0.14, r * 0.4, '177, 140, 255', '240, 230, 255');
      engine(r * 0.12, -r * 0.58, r * 0.14, r * 0.4, '177, 140, 255', '240, 230, 255');
      engine(r * 0.34, -r * 0.54, r * 0.16, r * 0.44, '255, 209, 102', '255, 247, 220');

      // Хвостовые крестовые стабилизаторы
      for (var ss = -1; ss <= 1; ss += 2) {
        plate([[ss * r * 0.14, -r * 0.28], [ss * r * 0.9, -r * 0.5], [ss * r * 0.62, -r * 0.76], [ss * r * 0.24, -r * 0.52]], '#211a3c', 'rgba(255, 220, 150, 0.42)', 1.6 * U);
        line(ss * r * 0.4, -r * 0.45, ss * r * 0.65, -r * 0.57, 'rgba(255, 220, 150, 0.3)', 1.2 * U);
      }

      // Крестовые крылья
      for (var ss2 = -1; ss2 <= 1; ss2 += 2) {
        var swg = ctx.createLinearGradient(ss2 * r * 0.18, 0, ss2 * r * 1.28, 0);
        swg.addColorStop(0, '#3b315f');
        swg.addColorStop(0.45, '#b99a58');
        swg.addColorStop(0.75, '#ffe4a0');
        swg.addColorStop(1, '#4e3d6e');
        plate([[ss2 * r * 0.18, r * 0.24], [ss2 * r * 1.2, r * 0.14], [ss2 * r * 1.28, -r * 0.06], [ss2 * r * 0.86, -r * 0.3], [ss2 * r * 0.38, -r * 0.28], [ss2 * r * 0.18, -r * 0.1]], swg, 'rgba(255, 235, 180, 0.65)', 2.3 * U);
        plate([[ss2 * r * 0.38, r * 0.08], [ss2 * r * 1.02, -r * 0.01], [ss2 * r * 0.84, -r * 0.2], [ss2 * r * 0.42, -r * 0.18]], 'rgba(30, 24, 56, 0.58)', 'rgba(255, 230, 170, 0.32)', 1.2 * U);
        // Клинок на законцовке
        plate([[ss2 * r * 1.06, r * 0.05], [ss2 * r * 1.38, -r * 0.12], [ss2 * r * 1.2, r * 0.13]], '#221a3a', 'rgba(255, 230, 170, 0.55)', 1.3 * U);
        // Батареи на крыле
        for (var st = 0; st < 2; st++) {
          var stx = ss2 * r * (0.55 + st * 0.28);
          var sty = r * (0.0 - st * 0.08);
          plate([[stx - r * 0.07, sty - r * 0.06], [stx + r * 0.07, sty - r * 0.06], [stx + r * 0.07, sty + r * 0.06], [stx - r * 0.07, sty + r * 0.06]], '#191430', 'rgba(255, 220, 150, 0.4)', 1.1 * U);
          line(stx, sty + r * 0.05, stx, sty + r * 0.25, 'rgba(255, 220, 150, 0.8)', r * 0.035);
        }
        // Золотая кромка
        line(ss2 * r * 0.32, r * 0.19, ss2 * r * 1.16, r * 0.1, 'rgba(255, 240, 190, 0.55)', 1.2 * U);
        light(ss2 * r * 1.18, r * 0.03, r * 0.028, '#ffe6a8');
      }

      // Центральный корпус
      var sh = ctx.createLinearGradient(0, -r * 0.88, 0, r * 1.14);
      sh.addColorStop(0, '#1b1634');
      sh.addColorStop(0.45, '#4d3e7c');
      sh.addColorStop(0.8, '#b99a58');
      sh.addColorStop(1, '#ffe2a0');
      plate([[0, r * 1.14], [r * 0.16, r * 0.84], [r * 0.24, r * 0.36], [r * 0.22, -r * 0.2], [r * 0.18, -r * 0.6], [0, -r * 0.86], [-r * 0.18, -r * 0.6], [-r * 0.22, -r * 0.2], [-r * 0.24, r * 0.36], [-r * 0.16, r * 0.84]], sh, 'rgba(255, 235, 180, 0.68)', 2.5 * U);
      plate([[0, r * 0.96], [r * 0.11, r * 0.7], [r * 0.15, r * 0.25], [r * 0.12, -r * 0.3], [0, -r * 0.58], [-r * 0.12, -r * 0.3], [-r * 0.15, r * 0.25], [-r * 0.11, r * 0.7]], 'rgba(24, 19, 46, 0.6)', 'rgba(255, 230, 170, 0.34)', 1.3 * U);
      // Золотая перекладина-крест
      line(-r * 0.19, r * 0.08, r * 0.19, r * 0.08, 'rgba(255, 235, 180, 0.65)', r * 0.06);
      line(0, r * 0.12, 0, r * 0.6, 'rgba(255, 230, 170, 0.5)', r * 0.055);
      // Спинальный луч-орудие
      plate([[-r * 0.11, r * 0.76], [r * 0.11, r * 0.76], [r * 0.09, r * 1.12], [-r * 0.09, r * 1.12]], '#1b1430', 'rgba(255, 230, 170, 0.6)', 1.4 * U);
      line(0, r * 0.86, 0, r * 1.14, 'rgba(198, 170, 255, 0.95)', r * 0.06);
      glow(0, r * 1.14, r * 0.16, '177, 140, 255', '244, 236, 255');

      // Вращающееся кольцо с четырьмя орудийными блоками
      ctx.save();
      ctx.translate(0, r * 0.04);
      ctx.rotate(t * 0.45);
      ctx.strokeStyle = 'rgba(255, 225, 160, 0.42)';
      ctx.lineWidth = 2.2 * U;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.54, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(177, 140, 255, 0.32)';
      ctx.lineWidth = 1.4 * U;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.62, 0, TAU);
      ctx.stroke();
      for (var sp = 0; sp < 4; sp++) {
        var spa = sp * Math.PI / 2;
        ctx.save();
        ctx.rotate(spa);
        ctx.translate(0, -r * 0.58);
        plate([[-r * 0.09, -r * 0.11], [r * 0.09, -r * 0.11], [r * 0.08, r * 0.1], [-r * 0.08, r * 0.1]], '#221a3e', 'rgba(255, 230, 170, 0.55)', 1.2 * U);
        line(0, r * 0.08, 0, r * 0.35, 'rgba(255, 220, 150, 0.8)', r * 0.045);
        glow(0, r * 0.36, r * 0.09, '255, 209, 102', '255, 247, 220');
        ctx.restore();
      }
      ctx.restore();

      // Реактор
      glow(0, r * 0.04, r * 0.34, '177, 140, 255', '244, 236, 255');
      ctx.fillStyle = '#1b1434';
      ctx.beginPath();
      ctx.arc(0, r * 0.04, r * 0.18, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 230, 170, 0.7)';
      ctx.lineWidth = 1.8 * U;
      ctx.stroke();
      var scor = ctx.createRadialGradient(-r * 0.02, r * 0.02, 0, 0, r * 0.04, r * 0.11);
      scor.addColorStop(0, '#ffffff');
      scor.addColorStop(0.45, '#e6d8ff');
      scor.addColorStop(1, 'rgba(177, 140, 255, 0)');
      ctx.fillStyle = scor;
      ctx.beginPath();
      ctx.arc(0, r * 0.04, r * 0.11, 0, TAU);
      ctx.fill();
      // Рубка
      plate([[-r * 0.16, -r * 0.42], [r * 0.16, -r * 0.42], [r * 0.11, -r * 0.66], [-r * 0.11, -r * 0.66]], '#15102c', 'rgba(255, 230, 170, 0.45)', 1.2 * U);
      ctx.fillStyle = 'rgba(255, 238, 190, 0.9)';
      for (var sw = -1; sw <= 1; sw++) ctx.fillRect(sw * r * 0.06 - r * 0.016, -r * 0.57, r * 0.032, r * 0.04);
      line(-r * 0.08, -r * 0.66, -r * 0.16, -r * 0.84, 'rgba(255, 220, 150, 0.55)', 1.2 * U);
      line(r * 0.08, -r * 0.66, r * 0.16, -r * 0.84, 'rgba(255, 220, 150, 0.55)', 1.2 * U);
      glow(0, -r * 0.86, r * 0.08, '255, 209, 102', '255, 247, 220');
    } else {
      // ===== «Владыка Тьмы» — огромный флагман =====
      for (var fgi = -3; fgi <= 3; fgi++) {
        if (fgi === 0) continue;
        engine(fgi * r * 0.14, -r * 0.56 - (Math.abs(fgi) > 2 ? r * 0.04 : 0), r * 0.13, r * 0.55, '255, 143, 196', '255, 240, 246');
      }
      engine(0, -r * 0.64, r * 0.17, r * 0.46, '255, 120, 210', '255, 240, 246');

      // Корона из хвостовых клинков
      for (var fc = -2; fc <= 2; fc++) {
        var fcx = fc * r * 0.18;
        var fcy = -r * 0.58;
        var ftipY = -r * (0.92 + (2 - Math.abs(fc)) * 0.05);
        plate([[fcx - r * 0.07, fcy], [fcx, ftipY], [fcx + r * 0.07, fcy]], fc % 2 === 0 ? '#ffd166' : '#ff6fb5', 'rgba(255, 240, 200, 0.55)', 1.2 * U);
      }

      // Задние серповидные крылья
      for (var fs = -1; fs <= 1; fs += 2) {
        var fwg = ctx.createLinearGradient(fs * r * 0.2, 0, fs * r * 1.25, 0);
        fwg.addColorStop(0, '#1b0d2f');
        fwg.addColorStop(0.45, '#3a1656');
        fwg.addColorStop(0.8, '#7b1f63');
        fwg.addColorStop(1, '#ff6fb5');
        plate([[fs * r * 0.2, r * 0.22], [fs * r * 1.22, r * 0.04], [fs * r * 1.16, -r * 0.22], [fs * r * 0.72, -r * 0.4], [fs * r * 0.32, -r * 0.26]], fwg, 'rgba(255, 190, 220, 0.55)', 2.4 * U);
        // Нижние крылья-лезвия
        plate([[fs * r * 0.42, r * 0.35], [fs * r * 1.02, r * 0.34], [fs * r * 0.82, r * 0.1], [fs * r * 0.46, r * 0.1]], '#220f3a', 'rgba(255, 143, 196, 0.45)', 1.6 * U);
        // Длинные шипы-лезвия на законцовках
        plate([[fs * r * 1.02, r * 0.04], [fs * r * 1.34, r * 0.24], [fs * r * 1.18, -r * 0.04]], '#2a103e', 'rgba(255, 210, 150, 0.55)', 1.4 * U);
        // Броня на крыле
        plate([[fs * r * 0.44, r * 0.08], [fs * r * 1.02, -r * 0.02], [fs * r * 0.82, -r * 0.24], [fs * r * 0.48, -r * 0.18]], 'rgba(12, 7, 28, 0.55)', 'rgba(255, 200, 160, 0.3)', 1.2 * U);
        // Орудийные блоки
        for (var ft = 0; ft < 2; ft++) {
          var ftx = fs * r * (0.55 + ft * 0.27);
          var fty = r * (0.03 - ft * 0.06);
          plate([[ftx - r * 0.08, fty - r * 0.07], [ftx + r * 0.08, fty - r * 0.07], [ftx + r * 0.08, fty + r * 0.08], [ftx - r * 0.08, fty + r * 0.08]], '#180d30', 'rgba(255, 190, 230, 0.4)', 1.1 * U);
          line(ftx, fty + r * 0.08, ftx, fty + r * 0.3, 'rgba(255, 150, 200, 0.85)', r * 0.045);
        }
        // Малый реактор на крыле
        glow(fs * r * 0.78, r * 0.02, r * 0.12, '255, 111, 181', '255, 240, 246');
        line(fs * r * 0.3, r * 0.17, fs * r * 1.12, r * 0.02, 'rgba(255, 190, 220, 0.32)', 1.4 * U);
        light(fs * r * 1.1, -r * 0.18, r * 0.026, '#ffd166');
      }

      // Центральный корпус флагмана — многослойная броня
      var fh = ctx.createLinearGradient(0, -r * 0.95, 0, r * 1.14);
      fh.addColorStop(0, '#0b0618');
      fh.addColorStop(0.45, '#2a1240');
      fh.addColorStop(0.8, '#6d1d61');
      fh.addColorStop(1, '#ff8fc4');
      plate([[0, r * 1.14], [r * 0.2, r * 0.88], [r * 0.38, r * 0.44], [r * 0.4, -r * 0.12], [r * 0.3, -r * 0.52], [r * 0.18, -r * 0.74], [0, -r * 0.95], [-r * 0.18, -r * 0.74], [-r * 0.3, -r * 0.52], [-r * 0.4, -r * 0.12], [-r * 0.38, r * 0.44], [-r * 0.2, r * 0.88]], fh, 'rgba(255, 200, 230, 0.62)', 2.6 * U);
      plate([[0, r * 0.98], [r * 0.14, r * 0.74], [r * 0.24, r * 0.3], [r * 0.22, -r * 0.22], [r * 0.14, -r * 0.6], [0, -r * 0.78], [-r * 0.14, -r * 0.6], [-r * 0.22, -r * 0.22], [-r * 0.24, r * 0.3], [-r * 0.14, r * 0.74]], 'rgba(10, 6, 24, 0.62)', 'rgba(255, 190, 230, 0.32)', 1.4 * U);
      // Светящиеся жилы
      line(-r * 0.2, r * 0.22, r * 0.2, r * 0.22, 'rgba(255, 143, 196, 0.35)', 1.6 * U);
      line(0, r * 0.28, 0, r * 0.9, 'rgba(255, 210, 150, 0.4)', r * 0.05);
      // Носовой таран
      plate([[-r * 0.12, r * 0.82], [r * 0.12, r * 0.82], [r * 0.09, r * 1.14], [-r * 0.09, r * 1.14]], '#120820', 'rgba(255, 210, 160, 0.55)', 1.4 * U);
      line(0, r * 0.92, 0, r * 1.16, 'rgba(255, 143, 196, 0.95)', r * 0.065);
      glow(0, r * 1.16, r * 0.2, '255, 143, 196', '255, 240, 246');

      // Батареи главных орудий
      for (var fg = -1; fg <= 1; fg += 2) {
        plate([[fg * r * 0.2, r * 0.24], [fg * r * 0.4, r * 0.22], [fg * r * 0.4, r * 0.5], [fg * r * 0.2, r * 0.48]], '#1a0e2c', 'rgba(255, 180, 220, 0.45)', 1.3 * U);
        line(fg * r * 0.3, r * 0.46, fg * r * 0.32, r * 0.86, 'rgba(255, 130, 190, 0.9)', r * 0.06);
        glow(fg * r * 0.32, r * 0.88, r * 0.12, '255, 111, 181', '255, 240, 246');
        // Дополнительные турели
        plate([[fg * r * 0.44, r * 0.12], [fg * r * 0.58, r * 0.1], [fg * r * 0.58, r * 0.32], [fg * r * 0.44, r * 0.34]], '#190d2e', 'rgba(255, 190, 230, 0.35)', 1.1 * U);
        line(fg * r * 0.51, r * 0.3, fg * r * 0.51, r * 0.52, 'rgba(255, 150, 200, 0.78)', r * 0.04);
      }

      // Рубка-дворец с окнами
      plate([[-r * 0.2, -r * 0.44], [r * 0.2, -r * 0.44], [r * 0.14, -r * 0.72], [-r * 0.14, -r * 0.72]], '#100820', 'rgba(255, 195, 230, 0.45)', 1.3 * U);
      ctx.fillStyle = 'rgba(255, 220, 160, 0.92)';
      for (var fw = -2; fw <= 2; fw++) ctx.fillRect(fw * r * 0.055 - r * 0.017, -r * 0.63, r * 0.034, r * 0.035);
      ctx.fillStyle = 'rgba(255, 143, 196, 0.85)';
      for (var fw2 = -1; fw2 <= 1; fw2++) ctx.fillRect(fw2 * r * 0.07 - r * 0.014, -r * 0.53, r * 0.028, r * 0.028);
      line(-r * 0.1, -r * 0.72, -r * 0.22, -r * 0.9, 'rgba(255, 143, 196, 0.5)', 1.2 * U);
      line(r * 0.1, -r * 0.72, r * 0.22, -r * 0.9, 'rgba(255, 143, 196, 0.5)', 1.2 * U);

      // Главный реактор
      glow(0, r * 0.02, r * 0.42, '255, 143, 196', '255, 250, 235');
      ctx.fillStyle = '#1c0c2e';
      ctx.beginPath();
      ctx.arc(0, r * 0.02, r * 0.21, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 215, 170, 0.75)';
      ctx.lineWidth = 2 * U;
      ctx.stroke();
      var fcore = ctx.createRadialGradient(-r * 0.03, -r * 0.01, 0, 0, r * 0.02, r * 0.13);
      fcore.addColorStop(0, '#ffffff');
      fcore.addColorStop(0.35, '#ffe1b0');
      fcore.addColorStop(0.75, '#ff6fb5');
      fcore.addColorStop(1, 'rgba(255, 111, 181, 0)');
      ctx.fillStyle = fcore;
      ctx.beginPath();
      ctx.arc(0, r * 0.02, r * 0.13, 0, TAU);
      ctx.fill();

      // Вращающиеся клинки-эскорты
      for (var fb = 0; fb < 3; fb++) {
        var fba = t * 0.5 + fb * TAU / 3;
        var fbx = Math.cos(fba) * r * 1.18;
        var fby = Math.sin(fba) * r * 0.52;
        ctx.save();
        ctx.translate(fbx, fby);
        ctx.rotate(fba + Math.PI / 4);
        plate([[0, -r * 0.24], [r * 0.1, 0], [0, r * 0.24], [-r * 0.1, 0]], fb === 0 ? '#ffd166' : '#ff8fc4', 'rgba(255, 245, 220, 0.7)', 1.2 * U);
        ctx.restore();
        glow(fbx, fby, r * 0.14, '255, 143, 196', '255, 240, 246');
      }
      light(0, -r * 0.8, r * 0.03, '#ffd166');
    }

    // Мягкая вспышка при попадании (без жёсткого круга-«пузыря»)
    if (b.hitFlash > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var hf = clamp(b.hitFlash / 0.12, 0, 1);
      var hg = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 1.2);
      hg.addColorStop(0, 'rgba(255, 255, 255, ' + (hf * 0.3) + ')');
      hg.addColorStop(0.55, 'rgba(255, 255, 255, ' + (hf * 0.12) + ')');
      hg.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.2, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  }

  function drawBossDrones() {
    var b = game.boss;
    if (!b || !b.drones) return;
    var appear = clamp(bossSlideProgress(b), 0.05, 1);
    for (var i = 0; i < b.drones.length; i++) {
      var d = b.drones[i];
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.rotate(Math.sin(worldTime * 1.15 + d.phase) * 0.28 + Math.cos(d.angle) * 0.14);
      ctx.globalAlpha = appear;

      // Розово-золотое свечение эскорта.
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var g = ctx.createRadialGradient(0, 0, 1, 0, 0, 28 * U);
      g.addColorStop(0, 'rgba(255, 143, 196, 0.30)');
      g.addColorStop(0.5, 'rgba(255, 209, 102, 0.12)');
      g.addColorStop(1, 'rgba(255, 143, 196, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, 28 * U, 0, TAU);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.scale(1.35, 1.35);
      drawDroneModel(ctx, U, worldTime + d.phase);
      ctx.restore();

      // Золотое кольцо-ошейник — дрон принадлежит «Владыке Тьмы».
      ctx.strokeStyle = 'rgba(255, 214, 120, 0.55)';
      ctx.lineWidth = 1.3 * U;
      ctx.beginPath();
      ctx.arc(0, 0, 17 * U, 0, TAU);
      ctx.stroke();

      if (d.fireFlash > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        var f = clamp(d.fireFlash / 0.16, 0, 1);
        ctx.fillStyle = 'rgba(255, 220, 235, ' + (f * 0.75) + ')';
        ctx.beginPath();
        ctx.arc(0, -2 * U, 5 * U + f * 3 * U, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }
  }

  // Неуязвимый щит, в котором босс «набирает энергию» после выезда.
  // Виден только в фазе щита (после слайда и до старта боя).
  function drawBossShield() {
    var b = game.boss;
    if (!b || !(b.intro > 0)) return;
    var elapsed = (b.introTotal || BOSS_INTRO_TIME) - b.intro;
    var enterTime = b.enterTime || BOSS_ENTER_TIME;
    if (elapsed < enterTime) return;
    var shieldTime = b.shieldTime || BOSS_SHIELD_TIME;
    var charge = clamp(1 - b.intro / Math.max(0.01, shieldTime), 0, 1);
    var fade = clamp((elapsed - enterTime) / 0.22, 0, 1);
    var pulse = 0.5 + 0.5 * Math.sin(b.t * 5.2);
    var radius = b.r * (1.27 + 0.035 * pulse);
    var rgb = b.def.rgb || '255, 180, 220';
    var hot = b.def.hot || '255, 245, 255';
    var alpha = fade * (0.38 + 0.34 * pulse) * (0.72 + 0.28 * charge);

    ctx.save();
    ctx.translate(b.x, b.y);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var g = ctx.createRadialGradient(0, 0, radius * 0.7, 0, 0, radius * 1.1);
    g.addColorStop(0, 'rgba(' + rgb + ', 0)');
    g.addColorStop(0.7, 'rgba(' + rgb + ', ' + (0.10 + 0.14 * charge) + ')');
    g.addColorStop(1, 'rgba(' + hot + ', 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 1.1, 0, TAU);
    ctx.fill();

    ctx.strokeStyle = 'rgba(' + hot + ', ' + alpha + ')';
    ctx.lineWidth = (1.4 + 1.2 * pulse) * U;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, TAU);
    ctx.stroke();

    ctx.save();
    ctx.rotate(b.t * 0.9);
    ctx.strokeStyle = 'rgba(' + hot + ', ' + (0.24 + 0.38 * charge) + ')';
    ctx.lineWidth = 2.4 * U;
    ctx.setLineDash([radius * 0.55, radius * 0.30]);
    ctx.lineDashOffset = -b.t * 40 * U;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.93, 0, TAU);
    ctx.stroke();
    ctx.restore();

    // Кольцо-прогресс зарядки.
    ctx.strokeStyle = 'rgba(' + hot + ', ' + (0.26 + 0.5 * charge) + ')';
    ctx.lineWidth = 2.2 * U;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.82, -Math.PI / 2, -Math.PI / 2 + TAU * charge);
    ctx.stroke();

    for (var i = 0; i < 10; i++) {
      var a = b.t * 0.7 + i * TAU / 10;
      var inner = radius * (0.99 + 0.015 * pulse);
      var outer = radius * (1.04 + 0.06 * charge);
      ctx.strokeStyle = 'rgba(' + hot + ', ' + (0.18 + 0.3 * charge) + ')';
      ctx.lineWidth = 1.2 * U;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
      ctx.lineTo(Math.cos(a) * outer, Math.sin(a) * outer);
      ctx.stroke();
    }
    ctx.restore();
    ctx.restore();
  }

  function checkShipHit() {
    if (game.god || game.invuln > 0) return;
    var s = game.ship;
    var sr = s.w * 0.30;

    for (var i = 0; i < game.asteroids.length; i++) {
      var a = game.asteroids[i];
      if (a.decor) continue;
      var dx = a.x - s.x;
      var dy = a.y - s.y;
      var rr = a.r * 0.8 + sr;
      if (dx * dx + dy * dy < rr * rr) {
        if (activeShip().autoShield && game.autoShieldCD <= 0) {
          triggerAutoShield(a);
        } else {
          die();
        }
        return;
      }
    }

    // Снаряды боссов
    for (var j = game.bossShots.length - 1; j >= 0; j--) {
      var sh = game.bossShots[j];
      var sdx = sh.x - s.x;
      var sdy = sh.y - s.y;
      var srr = sh.r * 0.82 + sr;
      if (sdx * sdx + sdy * sdy < srr * srr) {
        if (activeShip().autoShield && game.autoShieldCD <= 0) {
          triggerAutoShield(null);
          game.bossShots.splice(j, 1);
        } else {
          die();
        }
        return;
      }
    }

    // Лазер «Крестоносца» (только в фазе выстрела)
    var b = game.boss;
    if (b && b.laser && b.laser.phase === 'fire') {
      var lw = b.laser.width || 28 * U;
      if (Math.abs(s.x - b.laser.x) < lw * 0.5 + sr) {
        if (activeShip().autoShield && game.autoShieldCD <= 0) {
          triggerAutoShield(null);
        } else {
          die();
        }
        return;
      }
    }
  }

  function updatePlaying(dt) {
    // Во время боя с боссом игровое время заморожено: волны не идут, метеоры не спавнятся.
    if (!game.boss) game.time += dt;
    // В режиме обучения шторм не запускается: ждём действий игрока.
    if (vkTutorial.active) game.time = 0;
    if (game.autoShieldCD > 0) game.autoShieldCD = Math.max(0, game.autoShieldCD - dt);

    // Босс перед переходом в новый сектор: после каждой пятой волны.
    // Боссы идут по кругу 1–5 и не заканчиваются — забег продолжается, пока
    // игрок не погибнет (или не выключит игру). Сложность волн растёт естественно.
    if (!game.boss) {
      var bossBoundaryWave = (game.bossesDefeated + 1) * CFG.sectorWaves;
      if (game.wave === bossBoundaryWave && game.time >= bossBoundaryWave * CFG.waveSeconds) {
        game.time = bossBoundaryWave * CFG.waveSeconds;
        startBoss(game.bossesDefeated % BOSSES.length);
        updateHud(true);
      }
    }

    if (!game.boss) {
      // Волны: каждые waveSeconds — новая волна с объявлением и капсулой бонуса.
      var waveNow = 1 + Math.floor(game.time / CFG.waveSeconds);
      while (game.wave < waveNow) {
        game.wave += 1;
        onWaveStart();
      }
    }

    updateEffects(dt);

    if (game.invuln > 0) game.invuln = Math.max(0, game.invuln - dt);

    if (game.comboTimer > 0) {
      game.comboTimer -= dt;
      if (game.comboTimer <= 0) {
        game.comboTimer = 0;
        game.combo = 0;
      }
    }

    updateShip(dt);
    updateBoss(dt);
    updateBossShots(dt);
    updateLabFeatures(dt);
    if (state !== 'playing') return;

    if (!game.spawnPaused && !game.boss) {
      game.spawnTimer -= dt;
      if (game.spawnTimer <= 0) {
        spawnAsteroid();
        game.spawnTimer = spawnInterval();
      }
      // Фоновый декор появляется независимо от метеоров, но тоже замирает
      // на паузе и во время боя с боссом (как и обычный спавн).
      game.decorTimer -= dt;
      if (game.decorTimer <= 0) {
        game.decorTimer = rand(4.0, 8.0) / DECOR_SPAWN_FREQUENCY;
        if (game.decor.length < DECOR_MAX) spawnDecor();
      }
    }

    // Уже созданные фоновые объекты продолжают дрейфовать и во время боя с боссом.
    updateDecor(dt);

    // Огонь: плазменный луч заменяет обычные выстрелы, пока активен.
    var fireInt = effectiveFireInterval();
    if (game.effects.beam > 0) {
      game.fireTimer = 0;
      game.beamTickTimer -= dt;
      while (game.beamTickTimer <= 0) {
        beamStrike();
        game.beamTickTimer += CFG.beamTickInterval;
      }
    } else {
      game.beamTickTimer = 0;
      game.fireTimer -= dt;
      if (game.fireTimer <= 0) {
        fire();
        game.fireTimer += fireInt;
        if (game.fireTimer < 0) game.fireTimer = fireInt;
      }
    }

    // Дрон-охотник (корабль «Жнец») стреляет независимо от основного орудия.
    updateDrone(dt);

    updateCrystals(dt);
    updatePowerups(dt);

    // Замедление времени действует только на метеоры.
    var timeFactor = game.effects.slow > 0 ? CFG.slowFactor : 1;

    // Метеоры
    for (var i = game.asteroids.length - 1; i >= 0; i--) {
      var a = game.asteroids[i];
      if (a.kind === 'fighter') {
        var rv = a.variant || 'scout';
        a.age += dt;
        if (a.recoil > 0) a.recoil = Math.max(0, a.recoil - dt * 7.5);
        var speedCycle = 1;
        if (rv === 'raider') {
          // Корсар летит выраженным зигзагом. Его скорость — производная
          // траектории; нос (локальная ось +Y спрайта) разворачивается ровно
          // по вектору скорости. Отрицательный знак rot компенсирует
          // экранное направление осей Canvas: вправо-вниз → rot < 0.
          var burnOff = Math.exp(-Math.max(0, a.age) * 2.1);
          a.throttle = 0.82 + 0.18 * burnOff + 0.055 * Math.sin(worldTime * 18 + a.swayPhase);
          a.vy += (a.cruiseVY * speedCycle * a.throttle - a.vy) * Math.min(1, dt * 2.8);
          a.y += a.vy * dt * speedCycle;
          var zigArgR = a.swayPhase + a.age * a.swayFreq * speedCycle;
          a.x = clamp(a.baseX + Math.sin(zigArgR) * a.swayAmp, a.r * 0.45, W - a.r * 0.45);
          a.vx = Math.cos(zigArgR) * a.swayAmp * a.swayFreq * speedCycle;
          if (a.x <= a.r * 0.45 || a.x >= W - a.r * 0.45) a.vx = 0;
          a.bank = lerp(a.bank || 0, clamp(a.vx / (Math.abs(a.vy) + 120), -0.8, 0.8), 1 - Math.exp(-12 * dt));
          a.rot = -Math.atan2(a.vx, a.vy);
        } else {
          var waveArg = a.phase + a.age * a.freq;
          a.y += a.vy * dt * speedCycle;
          a.x = clamp(a.baseX + Math.sin(waveArg) * a.amp, a.r * 0.45, W - a.r * 0.45);
          a.vx = Math.cos(waveArg) * a.amp * a.freq * speedCycle;
          if (a.x <= a.r * 0.45 || a.x >= W - a.r * 0.45) a.vx = 0;
          a.throttle = 0.86 + 0.14 * Math.sin(worldTime * 19 + a.phase) + 0.12 * Math.max(0, Math.cos(waveArg));
          a.bank = lerp(a.bank || 0, clamp(Math.cos(waveArg) * (rv === 'dread' ? 0.55 : 0.85), -1, 1), 1 - Math.exp(-8 * dt));
          if (rv === 'dread') {
            a.rot = -Math.atan2(a.vx, a.vy);
          } else {
            a.rot = -Math.atan2(a.vx, a.vy);
          }
        }
        if (a.hitFlash > 0) a.hitFlash -= dt;
        if (a.age > 0 && a.y > -a.r && a.y < H + a.r && state === 'playing') {
          a.shotTimer -= dt * speedCycle;
          if (a.shotTimer <= 0) {
            var aimX = game.ship.x - a.x, aimY = game.ship.y - a.y;
            var aimLen = Math.sqrt(aimX * aimX + aimY * aimY) || 1;
            if (rv === 'scout') {
              // Одиночный точный импульс — быстрый, но оставляет время уклониться.
              var redSpeed = H * (0.30 + 0.025 * Math.min(6, game.bossesDefeated % 6));
              bossAddShot({ x: a.x, y: a.y + a.r * 0.55, vx: aimX / aimLen * redSpeed, vy: aimY / aimLen * redSpeed, shape: 'orb', r: 6.2, rgb: '255,105,130', hot: '255,235,225', source: 'fighter' });
              game.raiderAttacks.scout += 1;
              a.recoil = 0.55;
              a.shotTimer = rand(1.18, 1.72) / speedCycle;
            } else if (rv === 'raider') {
              // Уникальная атака корсара: веер из трёх тяжёлых шрапнельных зарядов.
              var baseA = Math.atan2(aimY, aimX);
              for (var fan = -1; fan <= 1; fan++) {
                var fa = baseA + fan * 0.19;
                var fs = H * 0.225;
                bossAddShot({ x: a.x + Math.cos(fan * 1.4) * a.r * 0.55, y: a.y + a.r * 0.42, vx: Math.cos(fa) * fs, vy: Math.sin(fa) * fs, shape: 'shard', r: 7.8, rgb: '255,170,90', hot: '255,242,205', spin: 0.6, source: 'fighter' });
              }
              game.raiderAttacks.raider += 1;
              a.recoil = 1.1;
              a.shotTimer = rand(1.85, 2.35) / speedCycle;
            } else {
              // Флагман: круговой барраж со сменой фазы каждого залпа.
              var ringCount = 11 + Math.min(7, game.bossesDefeated);
              for (var ring = 0; ring < ringCount; ring++) {
                var ra = a.ringAngle + ring * TAU / ringCount;
                bossAddShot({ x: a.x + Math.cos(ra) * a.r * 0.5, y: a.y + Math.sin(ra) * a.r * 0.42, vx: Math.cos(ra) * H * 0.185, vy: Math.sin(ra) * H * 0.185, shape: 'orb', r: 8.4, rgb: '185,150,255', hot: '244,232,255', spin: 1.4, source: 'fighter' });
              }
              game.raiderAttacks.dread += 1;
              a.recoil = 1.35;
              a.ringAngle += 0.29;
              a.shotTimer = rand(2.15, 2.55) / speedCycle;
            }
          }
        }
        var gone = a.y - a.r > H + 70 || (rv === 'raider' && (a.x + a.r < -40 || a.x - a.r > W + 40));
        if (gone) game.asteroids.splice(i, 1);
        continue;
      }
      if (a.kind === 'comet') {
        a.x += a.vx * dt * timeFactor;
        a.y += a.vy * dt * timeFactor;
        a.rot = 0;
        if (a.hitFlash > 0) a.hitFlash -= dt;
        if (a.y - a.r > H + 28 || a.x + a.r < -30 || a.x - a.r > W + 30) game.asteroids.splice(i, 1);
        continue;
      }
      a.x += a.vx * dt * timeFactor;
      a.y += a.vy * dt * timeFactor;
      a.rot += a.spin * dt * timeFactor;
      if (a.hitFlash > 0) a.hitFlash -= dt;

      var margin = a.r * 0.8;
      if (a.x < margin) {
        a.x = margin;
        a.vx = Math.abs(a.vx) * 0.7;
      } else if (a.x > W - margin) {
        a.x = W - margin;
        a.vx = -Math.abs(a.vx) * 0.7;
      }

      if (a.y - a.r > H + 24) game.asteroids.splice(i, 1);
    }

    // Пули
    for (var b = 0; b < game.bullets.length; b++) {
      var bullet = game.bullets[b];
      bullet.prevX = bullet.x;
      bullet.prevY = bullet.y;
      if (bullet.delay > 0) { bullet.delay -= dt; continue; }
      bullet.x += bullet.vx * dt;
      bullet.y += bullet.vy * dt;
    }

    // Пули × метеоры: расстояние от центра метеора до отрезка [prev → текущая
    // позиция] пули. Так работает и для наклонных пуль тройного выстрела,
    // и быстрые пули не «проскакивают» сквозь мелкие метеоры.
    for (var bi = game.bullets.length - 1; bi >= 0; bi--) {
      var bl = game.bullets[bi];
      if (bl.dead || bl.delay > 0) continue;
      for (var ai = game.asteroids.length - 1; ai >= 0; ai--) {
        var ast = game.asteroids[ai];
        if (ast.decor) continue;
        if (bl.ignore === ast) continue;

        var minBx = Math.min(bl.x, bl.prevX);
        var maxBx = Math.max(bl.x, bl.prevX);
        if (ast.x < minBx - ast.r || ast.x > maxBx + ast.r) continue;

        var segX = bl.x - bl.prevX;
        var segY = bl.y - bl.prevY;
        var segLenSq = segX * segX + segY * segY || 1;
        var t = clamp(((ast.x - bl.prevX) * segX + (ast.y - bl.prevY) * segY) / segLenSq, 0, 1);
        var cxp = bl.prevX + segX * t;
        var cyp = bl.prevY + segY * t;
        var bdx = ast.x - cxp;
        var bdy = ast.y - cyp;
        var brr = ast.r * 0.92 + (bl.r || 4 * U);
        if (bdx * bdx + bdy * bdy <= brr * brr) {
          var strikerMain = labIs('striker') && !bl.drone;
          var heatLvl = labIs('striker') ? labLv('st_heat') : 0;
          var arcLvl = labIs('striker') ? labLv('st_arc') : 0;
          if (strikerMain && heatLvl > 0) { ast.burnTimer = 2.4; ast.burnLvl = heatLvl; }
          if (strikerMain && arcLvl > 0 && game.arcCooldown <= 0) {
            game.arcCooldown = 0.24;
            areaBlast(cxp, cyp, (64 + 12 * arcLvl) * U, 0.28 + 0.26 * arcLvl, 'rgba(255,150,90,0.85)', false, 0.35);
          }
          if (bl.drone && labIs('reaper') && labLv('re_mark') > 0) ast.droneMark = 3.0;
          var hitGain = hitAsteroid(ast, cxp, cyp, false, bl.damage || 1);
          if (bl.drone && hitGain > 0 && labIs('reaper') && labLv('re_shrapnel') > 0) {
            var shrapLvl = labLv('re_shrapnel');
            areaBlast(ast.x, ast.y, (62 + 18 * shrapLvl) * U, 0.55 + 0.5 * shrapLvl, 'rgba(190,150,255,0.86)', false, 0.38);
          }
          if (bl.pierce > 0) {
            bl.pierce -= 1;
            bl.ignore = ast;
            bl.damage = (bl.damage || 1) * (bl.pierceDecay || 0.8);
          } else {
            bl.dead = true;
          }
          break;
        }
      }
    }

    // Пули × босс: наносим урон, когда босс уже появился (не во время intro).
    if (game.boss && game.boss.intro <= 0) {
      var bb0 = game.boss;
      for (var bbi = game.bullets.length - 1; bbi >= 0; bbi--) {
        var bbl = game.bullets[bbi];
        if (bbl.dead || bbl.delay > 0) continue;
        var bdx0 = bbl.x - bb0.x;
        var bdy0 = bbl.y - bb0.y;
        var brr0 = bb0.r * 0.82 + (bbl.r || 4 * U);
        if (bdx0 * bdx0 + bdy0 * bdy0 <= brr0 * brr0) {
          bbl.dead = true;
          if (labIs('striker') && !bbl.drone) {
            var bHeat = labLv('st_heat'), bArc = labLv('st_arc');
            if (bHeat > 0) { bb0.burnTimer = 2.4; bb0.burnLvl = bHeat; }
            if (bArc > 0 && game.arcCooldown <= 0) { game.arcCooldown = 0.24; areaBlast(bbl.x, bbl.y, (64 + 12 * bArc) * U, 0.24 + 0.22 * bArc, 'rgba(255,150,90,0.85)', false, 0.35); }
          }
          if (bbl.drone && labIs('reaper') && labLv('re_mark') > 0) game.bossMarkTimer = 3.0;
          damageBoss(bbl.damage || 1, bbl.x, bbl.y);
          if (!game.boss) break;
        }
      }
    }

    game.bullets = game.bullets.filter(function (bb) {
      return !bb.dead && bb.y > -40 && bb.x > -60 && bb.x < W + 60;
    });

    checkShipHit();
    if (state !== 'playing') return;

    checkShipUnlocks();
    updateFx(dt);
    updateVkTutorial(dt);
    updateHud();
  }

  function updateMenu(dt) {
    game.spawnTimer -= dt;
    if (game.spawnTimer <= 0) {
      game.spawnTimer = rand(0.9, 1.7);
      if (game.asteroids.length < 8) spawnMenuAsteroid();
    }

    for (var i = game.asteroids.length - 1; i >= 0; i--) {
      var a = game.asteroids[i];
      a.x += a.vx * dt;
      a.y += a.vy * dt;
      a.rot += a.spin * dt;
      if (a.y - a.r > H + 20) game.asteroids.splice(i, 1);
    }

    updateFx(dt);
  }

  /* ======================================================================
   * Частицы, кольца, всплывающие надписи
   * ==================================================================== */

  function addParticle(p) {
    if (game.particles.length >= CFG.maxParticles) game.particles.shift();
    game.particles.push(p);
  }

  function addRing(x, y, r, rMax, life, color, width) {
    if (game.rings.length > 24) game.rings.shift();
    game.rings.push({ x: x, y: y, r: r, rMax: rMax, life: life, maxLife: life, color: color, width: width });
  }

  function pushFloater(x, y, text, color, size) {
    // Всплывающие надписи не поднимаем в зону верхнего HUD (волна и чипы бонусов).
    var minY = Math.max(96, 108 * U);
    var maxY = Math.max(minY, H - 26);
    game.floaters.push({
      x: clamp(x, 40, Math.max(40, W - 40)),
      y: clamp(y, minY, maxY),
      text: text,
      color: color,
      size: Math.max(12, size * U),
      life: 0.9,
      maxLife: 0.9
    });
    if (game.floaters.length > 24) game.floaters.shift();
  }

  function burstMuzzle(x, y, shot) {
    var life = 0.12;
    var color = (shot && shot.spark) || '#aef9ff';
    var heavy = !!(shot && (shot.damage > 1 || shot.count > 1));
    var n = heavy ? 3 : 1;
    for (var i = 0; i < n; i++) {
      addParticle({
        x: x + rand(-2.5, 2.5) * U, y: y + rand(-1, 1) * U,
        vx: rand(-28, 28) * U, vy: rand(60, 150) * U,
        life: life, maxLife: life,
        size: rand(1.2, 2.4) * U * (heavy ? 1.25 : 1),
        color: color, spark: false
      });
    }
  }

  function explodeAsteroidFx(x, y, r, tier) {
    var style = TIER_STYLE[tier];
    var scale = H / 720;

    var n = 10 + tier * 7;
    for (var i = 0; i < n; i++) {
      var ang = Math.random() * TAU;
      var sp = rand(50, 280) * (0.75 + tier * 0.3) * scale;
      var life = rand(0.28, 0.75);
      addParticle({
        x: x, y: y,
        vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp,
        life: life, maxLife: life,
        size: rand(1.6, 4.4) * U,
        color: Math.random() < 0.35 ? '#ffffff' : style.spark,
        spark: Math.random() < 0.55
      });
    }

    // тёмные обломки
    for (var j = 0; j < 2 + tier * 2; j++) {
      var ja = Math.random() * TAU;
      var jv = rand(25, 120) * (0.7 + tier * 0.25) * scale;
      var jlife = rand(0.4, 0.8);
      addParticle({
        x: x, y: y,
        vx: Math.cos(ja) * jv, vy: Math.sin(ja) * jv,
        life: jlife, maxLife: jlife,
        size: rand(2, 4.5) * U,
        color: style.body, spark: false
      });
    }

    addRing(x, y, r * 0.6, r * 3.0, 0.32, style.rim, 2.4 * U);
  }

  function explodeShip(x, y) {
    var s = game.ship;
    var scale = H / 720;
    var palette = ['#9df8ff', '#ffffff', '#ffb86b', '#8c7bff', '#ff7ab8'];

    for (var i = 0; i < 46; i++) {
      var ang = Math.random() * TAU;
      var sp = rand(60, 420) * scale;
      var life = rand(0.4, 1.05);
      addParticle({
        x: x, y: y,
        vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp,
        life: life, maxLife: life,
        size: rand(2, 4.6) * U,
        color: palette[i % palette.length],
        spark: Math.random() < 0.5
      });
    }

    for (var k = 0; k < 6; k++) {
      var ka = rand(0, TAU);
      var kv = rand(80, 240) * scale;
      var klife = rand(0.6, 1.1);
      addParticle({
        x: x, y: y,
        vx: Math.cos(ka) * kv, vy: Math.sin(ka) * kv - 60 * scale,
        life: klife, maxLife: klife,
        size: rand(3, 5) * U,
        color: '#7defff', spark: false
      });
    }

    addRing(x, y, s.w * 0.4, Math.max(W, H) * 0.55, 0.5, 'rgba(160, 240, 255, 0.9)', 4 * U);
    addRing(x, y, s.w * 0.3, s.w * 2.4, 0.35, 'rgba(255, 170, 120, 0.9)', 3 * U);
  }

  function updateFx(dt) {
    for (var i = 0; i < game.particles.length; i++) {
      var p = game.particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      var drag = Math.exp(-2.4 * dt);
      p.vx *= drag;
      p.vy *= drag;
    }
    if (game.particles.length) {
      game.particles = game.particles.filter(function (pp) {
        return pp.life > 0 && pp.y < H + 80 && pp.x > -80 && pp.x < W + 80;
      });
    }

    for (var r = 0; r < game.rings.length; r++) game.rings[r].life -= dt;
    if (game.rings.length) {
      game.rings = game.rings.filter(function (rr) { return rr.life > 0; });
    }

    for (var f = 0; f < game.floaters.length; f++) game.floaters[f].life -= dt;
    if (game.floaters.length) {
      game.floaters = game.floaters.filter(function (ff) { return ff.life > 0; });
    }

    if (game.announcements.length) {
      game.announcements[0].life -= dt;
      if (game.announcements[0].life <= 0) game.announcements.shift();
    }
  }

  /* ======================================================================
   * Отрисовка
   * ==================================================================== */

  function render() {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

    drawBackground();
    drawDecor();
    drawLabEffects();

    var sx = 0, sy = 0;
    if (state !== 'paused' && game.shake > 0.05) {
      sx = (Math.random() * 2 - 1) * game.shake;
      sy = (Math.random() * 2 - 1) * game.shake;
    }

    ctx.save();
    ctx.translate(sx, sy);

    drawCrystals();
    drawPowerups();
    drawAsteroids();
    drawBoss();
    drawBossDrones();
    drawBossShield();
    drawBossShots();
    drawRings();
    drawBullets();
    drawBeam();
    drawAuras();
    drawWarpAura();
    drawShip();
    drawDrone();
    drawParticles();
    drawFloaters();
    drawAnnouncement();

    ctx.restore();

    if (game.effects.slow > 0 && state !== 'menu' && state !== 'dead') {
      // лёгкий холодный оттенок, пока действует замедление времени
      ctx.fillStyle = 'rgba(90, 160, 255, 0.06)';
      ctx.fillRect(0, 0, W, H);
    }

    if (game.flash > 0.01) {
      ctx.fillStyle = 'rgba(' + game.flashColor + ',' + Math.min(0.55, game.flash) + ')';
      ctx.fillRect(0, 0, W, H);
    }
  }

  function drawStars() {
    for (var i = 0; i < game.stars.length; i++) {
      var s = game.stars[i];
      var tw = 0.65 + 0.35 * Math.sin(worldTime * s.tws + s.tw);
      ctx.globalAlpha = Math.max(0, s.a * tw);
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawCrystals() {
    if (!game.crystals.length) return;
    ctx.save();
    for (var i = 0; i < game.crystals.length; i++) {
      var c = game.crystals[i];
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(Math.sin(worldTime * 2.2 + c.phase) * 0.35);
      ctx.shadowColor = 'rgba(110, 245, 255, 0.9)';
      ctx.shadowBlur = 14 * U;
      ctx.fillStyle = '#7ef6ff';
      ctx.beginPath();
      ctx.moveTo(0, -c.r * 1.35);
      ctx.lineTo(c.r * 0.82, 0);
      ctx.lineTo(0, c.r * 1.35);
      ctx.lineTo(-c.r * 0.82, 0);
      ctx.closePath();
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
      ctx.beginPath();
      ctx.moveTo(0, -c.r * 1.35);
      ctx.lineTo(c.r * 0.28, -c.r * 0.28);
      ctx.lineTo(0, 0);
      ctx.lineTo(-c.r * 0.28, -c.r * 0.28);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  function drawPowerups() {
    if (!game.powerups.length) return;
    for (var i = 0; i < game.powerups.length; i++) {
      var p = game.powerups[i];
      var def = POWERUPS[p.type];
      var pulse = 0.5 + 0.5 * Math.sin(worldTime * 4 + p.phase);

      ctx.save();
      ctx.translate(p.x, p.y);

      // пульсирующий ореол
      ctx.globalAlpha = 0.22 + pulse * 0.16;
      ctx.fillStyle = def.color;
      ctx.beginPath();
      ctx.arc(0, 0, p.r * (1.75 + pulse * 0.2), 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 1;

      // тёмный диск с цветным ободком
      ctx.fillStyle = 'rgba(10, 9, 28, 0.92)';
      ctx.beginPath();
      ctx.arc(0, 0, p.r, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = def.color;
      ctx.lineWidth = 2.4 * U;
      ctx.shadowColor = def.color;
      ctx.shadowBlur = 10 * U;
      ctx.stroke();
      ctx.shadowBlur = 0;

      drawPowerupGlyph(p.type, p.r, def.color);
      ctx.restore();
    }
  }

  function drawPowerupGlyph(type, r, color) {
    ctx.save();
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1.6, r * 0.16);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (type === 'triple') {
      // три снаряда веером
      ctx.beginPath();
      for (var i = -1; i <= 1; i++) {
        var gx = i * r * 0.42;
        ctx.moveTo(gx, -r * 0.42);
        ctx.lineTo(gx + r * 0.22, r * 0.2);
        ctx.lineTo(gx - r * 0.22, r * 0.2);
        ctx.closePath();
      }
      ctx.fill();
    } else if (type === 'beam') {
      // молния
      ctx.beginPath();
      ctx.moveTo(r * 0.18, -r * 0.58);
      ctx.lineTo(-r * 0.24, r * 0.02);
      ctx.lineTo(r * 0.04, r * 0.02);
      ctx.lineTo(-r * 0.16, r * 0.6);
      ctx.lineTo(r * 0.32, -r * 0.08);
      ctx.lineTo(r * 0.02, -r * 0.08);
      ctx.closePath();
      ctx.fill();
    } else if (type === 'score') {
      ctx.font = '900 ' + Math.round(r * 1.0) + 'px "Segoe UI", system-ui, Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('×2', 0, r * 0.06);
    } else if (type === 'slow') {
      // часы
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.52, 0, TAU);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -r * 0.33);
      ctx.moveTo(0, 0);
      ctx.lineTo(r * 0.25, r * 0.1);
      ctx.stroke();
    } else if (type === 'magnet') {
      // подкова
      ctx.beginPath();
      ctx.arc(0, r * 0.06, r * 0.36, 0, Math.PI, false);
      ctx.moveTo(-r * 0.36, r * 0.06);
      ctx.lineTo(-r * 0.36, -r * 0.36);
      ctx.moveTo(r * 0.36, r * 0.06);
      ctx.lineTo(r * 0.36, -r * 0.36);
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawBeam() {
    if (game.effects.beam <= 0 || state === 'dead' || state === 'menu') return;

    var s = game.ship;
    var nose = s.y - s.h * 0.55;
    var top = -30;
    var flick = 0.82 + 0.18 * Math.sin(worldTime * 47) + 0.06 * Math.sin(worldTime * 83);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';

    // внешнее свечение
    ctx.strokeStyle = 'rgba(255, 111, 181, 0.22)';
    ctx.lineWidth = 30 * U * flick;
    ctx.beginPath();
    ctx.moveTo(s.x, nose + 4 * U);
    ctx.lineTo(s.x, top);
    ctx.stroke();

    // средний слой
    ctx.strokeStyle = 'rgba(255, 130, 220, 0.5)';
    ctx.lineWidth = 15 * U * flick;
    ctx.beginPath();
    ctx.moveTo(s.x, nose + 2 * U);
    ctx.lineTo(s.x, top);
    ctx.stroke();

    // яркое ядро
    ctx.strokeStyle = 'rgba(255, 245, 255, 0.95)';
    ctx.lineWidth = 5.5 * U;
    ctx.beginPath();
    ctx.moveTo(s.x, nose);
    ctx.lineTo(s.x, top);
    ctx.stroke();

    // бегущие вверх импульсы
    for (var i = 0; i < 5; i++) {
      var t = (worldTime * 1.8 + i * 0.2) % 1;
      var y = nose - t * (nose - top);
      ctx.globalAlpha = 0.55 * (1 - t * 0.6);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(s.x, y, 3.2 * U, 11 * U, 0, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // свечение у дула
    var g = ctx.createRadialGradient(s.x, nose, 0, s.x, nose, 34 * U);
    g.addColorStop(0, 'rgba(255, 255, 255, 0.9)');
    g.addColorStop(0.25, 'rgba(255, 150, 235, 0.65)');
    g.addColorStop(1, 'rgba(255, 111, 181, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(s.x, nose, 34 * U, 0, TAU);
    ctx.fill();

    ctx.restore();
  }

  function drawAuras() {
    if (state === 'menu' || state === 'dead') return;
    var s = game.ship;

    if (game.effects.magnet > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var i = 0; i < 2; i++) {
        var t = (worldTime * 0.6 + i * 0.5) % 1;
        var r = s.w * (0.9 + t * 2.4);
        ctx.globalAlpha = (1 - t) * 0.35;
        ctx.strokeStyle = '#b18cff';
        ctx.lineWidth = 2 * U;
        ctx.beginPath();
        ctx.arc(s.x, s.y, r, 0, TAU);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawAnnouncement() {
    var a = game.announcements[0];
    if (!a) return;
    var k = Math.max(0, a.life / a.maxLife);
    var alpha = Math.min(1, (1 - k) * 6) * Math.min(1, k * 3);
    var scale = 0.86 + 0.14 * Math.min(1, (1 - k) * 5);
    var size = a.small ? Math.max(20, Math.min(42, 36 * U)) : Math.max(26, Math.min(64, 52 * U));

    ctx.save();
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.translate(W / 2, H * 0.27);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 italic ' + size + 'px "Segoe UI", system-ui, Arial, sans-serif';

    // Длинные надписи (например, «НОВЫЙ КОРАБЛЬ: ШТУРМОВИК») уменьшаем по ширине экрана.
    var fit = Math.min(1, (W * 0.9 * scale) / Math.max(1, ctx.measureText(a.text).width));
    if (fit < 1) {
      size = Math.max(12, size * fit);
      ctx.font = '900 italic ' + size + 'px "Segoe UI", system-ui, Arial, sans-serif';
    }

    ctx.scale(scale, scale);
    ctx.lineWidth = Math.max(4, size * 0.12);
    ctx.strokeStyle = 'rgba(4, 4, 16, 0.65)';
    ctx.strokeText(a.text, 0, 0);
    var grad = ctx.createLinearGradient(-size * 2.6, 0, size * 2.6, 0);
    grad.addColorStop(0, '#e8fdff');
    grad.addColorStop(0.5, '#9ff1ff');
    grad.addColorStop(1, '#ff9fd6');
    ctx.fillStyle = grad;
    ctx.fillText(a.text, 0, 0);
    ctx.restore();
  }

  /* ----------------------------------------------------------------------
   * Фоновые замутнённые объекты
   * -------------------------------------------------------------------- */

  function decorPoly(c, pts) {
    c.beginPath();
    for (var i = 0; i < pts.length; i++) {
      if (i === 0) c.moveTo(pts[i][0], pts[i][1]);
      else c.lineTo(pts[i][0], pts[i][1]);
    }
    c.closePath();
  }

  function decorRoundRect(c, x, y, w, h, r) {
    r = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  // Разбитый корабль: берём одну из наших моделей и добавляем копоть, трещины,
  // вырванные куски и тусклые искры. Спрайт затем размывается целиком.
  function drawDecorShipArt(c, variant) {
    var def = SHIPS[variant % SHIPS.length] || SHIPS[0];
    var dir = variant % 2 === 0 ? 1 : -1;

    c.save();
    c.translate(0, -6);
    drawShipModel(c, def, 1.25, 0.65 + variant * 0.37);
    c.restore();

    // Затемнение и копоть только там, где уже нарисован корабль.
    c.save();
    c.globalCompositeOperation = 'source-atop';
    c.fillStyle = 'rgba(5, 6, 16, 0.24)';
    c.fillRect(-96, -96, 192, 192);
    var burn = [
      [dir * 17, -10, 15, 10, 0.35],
      [-dir * 20, 8, 10, 13, -0.4],
      [dir * 2, 18, 9, 7, 0.2]
    ];
    for (var i = 0; i < burn.length; i++) {
      c.save();
      c.translate(burn[i][0], burn[i][1]);
      c.rotate(burn[i][4]);
      var bg = c.createRadialGradient(0, 0, 1, 0, 0, Math.max(burn[i][2], burn[i][3]));
      bg.addColorStop(0, 'rgba(4, 4, 10, 0.85)');
      bg.addColorStop(0.65, 'rgba(10, 7, 16, 0.55)');
      bg.addColorStop(1, 'rgba(10, 7, 16, 0)');
      c.fillStyle = bg;
      c.beginPath();
      c.ellipse(0, 0, burn[i][2], burn[i][3], 0, 0, TAU);
      c.fill();
      c.restore();
    }
    c.strokeStyle = 'rgba(3, 3, 8, 0.92)';
    c.lineWidth = 2.2;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(-dir * 8, -22);
    c.lineTo(dir * 2, -8);
    c.lineTo(-dir * 5, 2);
    c.lineTo(dir * 9, 14);
    c.lineTo(dir * 4, 24);
    c.moveTo(dir * 11, -12);
    c.lineTo(dir * 20, -4);
    c.lineTo(dir * 27, -7);
    c.stroke();
    c.restore();

    // Вырванные куски корпуса (вырезаем по прозрачности).
    c.save();
    c.globalCompositeOperation = 'destination-out';
    c.beginPath();
    c.arc(dir * 38, 12, 21, 0, TAU);
    c.fill();
    c.beginPath();
    c.arc(-dir * 19, -22, 12, 0, TAU);
    c.fill();
    c.beginPath();
    c.moveTo(dir * 6, 22);
    c.lineTo(dir * 28, 40);
    c.lineTo(dir * 6, 48);
    c.closePath();
    c.fill();
    c.restore();

    // Тусклые искры у повреждённого борта.
    c.save();
    c.globalCompositeOperation = 'lighter';
    for (var s = 0; s < 4; s++) {
      c.fillStyle = 'rgba(255, 150, 70, ' + (0.2 + s * 0.05) + ')';
      c.beginPath();
      c.arc(dir * (28 + s * 4), 18 - s * 7, 2.2, 0, TAU);
      c.fill();
    }
    c.restore();
  }

  // Обломки корабля босса: рваная бронеплита, сектор кольца, реактор и мелкие
  // осколки в цветах конкретного босса.
  function drawDecorBossDebrisArt(c, variant) {
    var def = BOSSES[variant % BOSSES.length] || BOSSES[0];
    var dir = variant % 2 ? 1 : -1;

    // Рваная бронеплита.
    c.save();
    c.rotate((variant - 2) * 0.12 - 0.18);
    var g = c.createLinearGradient(-45, -35, 40, 30);
    g.addColorStop(0, def.accent);
    g.addColorStop(0.35, 'rgba(35, 30, 56, 0.98)');
    g.addColorStop(1, 'rgba(8, 8, 18, 0.98)');
    decorPoly(c, [[-46, -18], [-26, -36], [10, -32], [38, -20], [44, 4], [28, 24], [2, 34], [-24, 26], [-42, 10]]);
    c.fillStyle = g;
    c.fill();
    c.lineWidth = 2.4;
    c.strokeStyle = def.accent;
    c.stroke();
    c.strokeStyle = 'rgba(255,255,255,0.22)';
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(-35, -19);
    c.lineTo(-18, -27);
    c.lineTo(11, -24);
    c.moveTo(-28, 16);
    c.lineTo(-8, 23);
    c.stroke();
    c.fillStyle = 'rgba(255,240,210,0.55)';
    var rivets = [[-31, -12], [-20, -25], [13, -27], [32, -12], [33, 6], [-25, 18]];
    for (var r = 0; r < rivets.length; r++) {
      c.beginPath();
      c.arc(rivets[r][0], rivets[r][1], 2.1, 0, TAU);
      c.fill();
    }
    c.restore();

    // Сектор кольца / орудийной дуги.
    c.save();
    c.translate(dir * 22, -18);
    c.rotate(0.35 + variant * 0.1);
    c.lineCap = 'butt';
    c.strokeStyle = def.accent;
    c.lineWidth = 9;
    c.beginPath();
    c.arc(0, 0, 25, 0.2, 2.25);
    c.stroke();
    c.strokeStyle = 'rgba(255,255,255,0.25)';
    c.lineWidth = 2;
    c.beginPath();
    c.arc(0, 0, 25, 0.35, 2.1);
    c.stroke();
    c.restore();

    // Реактор / двигатель.
    c.save();
    c.translate(-dir * 14, 18);
    var eg = c.createRadialGradient(0, 0, 2, 0, 0, 24);
    eg.addColorStop(0, 'rgb(' + def.hot + ')');
    eg.addColorStop(0.35, def.accent);
    eg.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = eg;
    c.beginPath();
    c.arc(0, 0, 24, 0, TAU);
    c.fill();
    c.fillStyle = 'rgba(10,10,20,0.95)';
    c.beginPath();
    c.arc(0, 0, 8, 0, TAU);
    c.fill();
    c.strokeStyle = 'rgba(12,10,22,0.9)';
    c.lineWidth = 5;
    c.beginPath();
    c.arc(0, 0, 12, 0, TAU);
    c.stroke();
    c.restore();

    // Мелкий осколок.
    c.save();
    c.translate(dir * 28, 22);
    c.rotate(-0.5 * dir);
    decorPoly(c, [[-10, -12], [12, -8], [16, 4], [2, 14], [-12, 8]]);
    c.fillStyle = 'rgba(24,20,40,0.95)';
    c.fill();
    c.strokeStyle = def.accent;
    c.lineWidth = 2;
    c.stroke();
    c.restore();

    // Узнаваемые детали конкретного босса.
    if (variant === 1) {
      c.fillStyle = 'rgba(198,140,255,0.85)';
      c.beginPath();
      c.arc(-dir * 28, -16, 8, 0, TAU);
      c.fill();
    } else if (variant === 2) {
      c.strokeStyle = '#6ff3a8';
      c.lineWidth = 3;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(-dir * 30, -10);
      c.lineTo(-dir * 22, -26);
      c.moveTo(-dir * 20, -6);
      c.lineTo(-dir * 12, -22);
      c.stroke();
    } else if (variant === 3) {
      c.save();
      c.translate(-dir * 28, -8);
      c.rotate(-0.25 * dir);
      c.strokeStyle = '#ffd166';
      c.lineWidth = 6;
      c.beginPath();
      c.moveTo(-10, 0);
      c.lineTo(10, 0);
      c.moveTo(0, -10);
      c.lineTo(0, 10);
      c.stroke();
      c.restore();
    } else if (variant === 4) {
      c.strokeStyle = '#ff6fb5';
      c.lineWidth = 4;
      c.lineJoin = 'miter';
      c.beginPath();
      c.moveTo(-dir * 34, -8);
      c.lineTo(-dir * 30, -24);
      c.lineTo(-dir * 23, -12);
      c.lineTo(-dir * 17, -26);
      c.stroke();
    }
  }

  function drawDecorToiletArt(c) {
    var tank = c.createLinearGradient(-26, -62, 26, -24);
    tank.addColorStop(0, '#f7fbff');
    tank.addColorStop(0.55, '#d7e2ed');
    tank.addColorStop(1, '#9fb3c8');
    c.fillStyle = tank;
    decorRoundRect(c, -26, -60, 52, 34, 7);
    c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.7)';
    c.lineWidth = 2;
    c.stroke();

    c.fillStyle = '#f4f9ff';
    decorRoundRect(c, -29, -65, 58, 9, 4);
    c.fill();
    c.strokeStyle = 'rgba(110,140,170,0.65)';
    c.lineWidth = 1.5;
    c.stroke();

    c.fillStyle = '#c4d2df';
    c.beginPath();
    c.moveTo(-20, 30);
    c.lineTo(20, 30);
    c.lineTo(26, 52);
    c.lineTo(-26, 52);
    c.closePath();
    c.fill();
    c.strokeStyle = 'rgba(100,125,150,0.6)';
    c.lineWidth = 1.5;
    c.stroke();

    var bowl = c.createLinearGradient(-42, -12, 42, 40);
    bowl.addColorStop(0, '#f8fcff');
    bowl.addColorStop(0.6, '#d6e2ee');
    bowl.addColorStop(1, '#9eb4c8');
    c.fillStyle = bowl;
    c.beginPath();
    c.ellipse(0, 8, 43, 31, 0, 0, TAU);
    c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.8)';
    c.lineWidth = 2;
    c.stroke();

    c.fillStyle = '#aac8dc';
    c.beginPath();
    c.ellipse(0, 1, 32, 21, 0, 0, TAU);
    c.fill();
    c.fillStyle = '#5e91b9';
    c.beginPath();
    c.ellipse(0, 4, 25, 15, 0, 0, TAU);
    c.fill();
    c.fillStyle = 'rgba(210,240,255,0.35)';
    c.beginPath();
    c.ellipse(-7, -2, 10, 5, -0.2, 0, TAU);
    c.fill();

    c.strokeStyle = '#f7fbff';
    c.lineWidth = 6;
    c.beginPath();
    c.ellipse(0, 5, 37, 25, 0, 0, TAU);
    c.stroke();

    c.fillStyle = '#93a9bd';
    decorRoundRect(c, 24, -46, 10, 5, 2);
    c.fill();

    c.strokeStyle = 'rgba(255,255,255,0.55)';
    c.lineWidth = 2;
    c.beginPath();
    c.ellipse(-4, -45, 17, 8, 0, 0.2, 1.3);
    c.stroke();
  }

  function drawDecorPizzaArt(c) {
    // Открытая крышка коробки.
    c.save();
    c.rotate(-0.08);
    var lid = c.createLinearGradient(0, -55, 0, -5);
    lid.addColorStop(0, '#d99b54');
    lid.addColorStop(1, '#b77639');
    c.fillStyle = lid;
    decorPoly(c, [[-40, -10], [38, -10], [30, -54], [-29, -54]]);
    c.fill();
    c.strokeStyle = '#6b3f1c';
    c.lineWidth = 2.2;
    c.stroke();
    c.strokeStyle = 'rgba(255,225,170,0.45)';
    c.lineWidth = 1.5;
    decorPoly(c, [[-34, -14], [33, -14], [26, -48], [-25, -48]]);
    c.stroke();
    c.restore();

    var base = c.createLinearGradient(0, -10, 0, 48);
    base.addColorStop(0, '#d18d47');
    base.addColorStop(0.5, '#b97336');
    base.addColorStop(1, '#8a4f22');
    c.fillStyle = base;
    decorRoundRect(c, -42, -12, 84, 62, 7);
    c.fill();
    c.strokeStyle = '#5e3516';
    c.lineWidth = 2.2;
    c.stroke();
    c.fillStyle = 'rgba(255,215,160,0.14)';
    c.fillRect(-38, 42, 76, 4);

    // Пицца внутри коробки.
    c.save();
    c.translate(0, 17);
    c.fillStyle = '#e2ae58';
    c.beginPath();
    c.arc(0, 0, 32, 0, TAU);
    c.fill();
    c.fillStyle = '#f4cb55';
    c.beginPath();
    c.arc(0, 0, 26, 0, TAU);
    c.fill();
    c.fillStyle = '#d65a35';
    c.beginPath();
    c.arc(0, 0, 22, 0, TAU);
    c.fill();
    c.fillStyle = '#f6d36a';
    c.beginPath();
    c.arc(0, 0, 19, 0, TAU);
    c.fill();
    var pep = [[-10, -8, 5], [9, -11, 4.5], [12, 7, 5], [-4, 10, 4.5], [-14, 5, 3.8]];
    c.fillStyle = '#a52c25';
    for (var p = 0; p < pep.length; p++) {
      c.beginPath();
      c.arc(pep[p][0], pep[p][1], pep[p][2], 0, TAU);
      c.fill();
    }
    c.strokeStyle = 'rgba(120,60,20,0.35)';
    c.lineWidth = 1.2;
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(-20, -18);
    c.moveTo(0, 0);
    c.lineTo(20, -18);
    c.moveTo(0, 0);
    c.lineTo(0, 24);
    c.stroke();
    c.restore();
  }

  function drawDecorBoothArt(c) {
    c.fillStyle = '#0c2e7a';
    c.beginPath();
    c.moveTo(-31, -62);
    c.lineTo(31, -62);
    c.lineTo(26, -55);
    c.lineTo(-26, -55);
    c.closePath();
    c.fill();

    var g = c.createLinearGradient(-28, -55, 28, 56);
    g.addColorStop(0, '#2f78ff');
    g.addColorStop(0.45, '#1746c9');
    g.addColorStop(1, '#0a1e69');
    c.fillStyle = g;
    decorRoundRect(c, -28, -55, 56, 112, 5);
    c.fill();
    c.strokeStyle = 'rgba(160,210,255,0.7)';
    c.lineWidth = 2.2;
    c.stroke();

    c.fillStyle = '#eaf4ff';
    decorRoundRect(c, -24, -51, 48, 11, 2);
    c.fill();
    c.fillStyle = '#1d50c8';
    c.fillRect(-15, -47, 30, 2);

    // Окна.
    c.strokeStyle = 'rgba(9,25,80,0.75)';
    c.lineWidth = 2;
    var cols = [-20, -4, 10];
    for (var col = 0; col < cols.length; col++) {
      for (var row = 0; row < 2; row++) {
        c.fillStyle = 'rgba(170,220,255,0.78)';
        c.fillRect(cols[col] + 1, -33 + row * 19, 13, 15);
        c.strokeRect(cols[col] + 1, -33 + row * 19, 13, 15);
      }
    }

    // Дверца и нижнее стекло.
    c.strokeStyle = 'rgba(10,25,80,0.8)';
    c.lineWidth = 2;
    c.strokeRect(-19, -38, 38, 76);
    c.fillStyle = 'rgba(150,200,255,0.35)';
    c.fillRect(-14, 4, 28, 28);
    c.strokeRect(-14, 4, 28, 28);

    c.fillStyle = '#ffc35c';
    c.beginPath();
    c.arc(14, 22, 2.4, 0, TAU);
    c.fill();

    c.fillStyle = '#091a55';
    decorRoundRect(c, -30, 54, 60, 8, 3);
    c.fill();

    c.fillStyle = 'rgba(255,220,120,0.9)';
    c.beginPath();
    c.arc(0, -64, 3, 0, TAU);
    c.fill();

    c.strokeStyle = 'rgba(130,190,255,0.25)';
    c.lineWidth = 1.2;
    c.beginPath();
    c.moveTo(-26, -40);
    c.lineTo(26, -40);
    c.moveTo(-26, 44);
    c.lineTo(26, 44);
    c.stroke();
  }

  function finishDecorSprite(sharp) {
    var out = document.createElement('canvas');
    out.width = DECOR_SPRITE_SIZE;
    out.height = DECOR_SPRITE_SIZE;
    var c = out.getContext('2d');
    if (!c) return sharp;
    c.filter = 'blur(4px)';
    c.drawImage(sharp, 0, 0);
    c.filter = 'none';
    return out;
  }

  function getDecorSprite(kind, variant) {
    var key = kind + ':' + variant;
    if (decorSpriteCache[key]) return decorSpriteCache[key];
    var sharp = document.createElement('canvas');
    sharp.width = DECOR_SPRITE_SIZE;
    sharp.height = DECOR_SPRITE_SIZE;
    var c = sharp.getContext('2d');
    if (!c) return sharp;
    c.translate(DECOR_SPRITE_SIZE / 2, DECOR_SPRITE_SIZE / 2);
    if (kind === 'ship') drawDecorShipArt(c, variant);
    else if (kind === 'bossDebris') drawDecorBossDebrisArt(c, variant);
    else if (kind === 'toilet') drawDecorToiletArt(c);
    else if (kind === 'pizza') drawDecorPizzaArt(c);
    else drawDecorBoothArt(c);
    var sprite = finishDecorSprite(sharp);
    decorSpriteCache[key] = sprite;
    return sprite;
  }

  function drawDecor() {
    if (!game.decor.length) return;
    var factor = DECOR_SPRITE_SIZE / DECOR_ART_RADIUS;
    for (var i = 0; i < game.decor.length; i++) {
      var d = game.decor[i];
      if (!d.sprite) continue;
      var size = d.r * factor;
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.rotate(d.rot);
      ctx.globalAlpha = d.alpha;
      ctx.drawImage(d.sprite, -size / 2, -size / 2, size, size);
      ctx.restore();
    }
  }

  function drawLabEffects() {
    if (!game) return;
    ctx.save();
    for (var ew = 0; ew < game.echoWaves.length; ew++) {
      var ewave = game.echoWaves[ew], ea = Math.max(0, ewave.t / ewave.max);
      ctx.strokeStyle = 'rgba(130,255,240,' + (0.28 + 0.54 * (1 - ea)) + ')';
      ctx.lineWidth = (2 + 2.5 * ea) * U;
      ctx.beginPath(); ctx.arc(ewave.x, ewave.y, (118 + 38 * ewave.lvl) * U * (0.72 + 0.28 * (1 - ea)), 0, TAU); ctx.stroke();
    }
    for (var ti = 0; ti < game.trails.length; ti++) {
      var trl = game.trails[ti], ta = Math.max(0, trl.t / trl.max);
      var tg = ctx.createRadialGradient(trl.x, trl.y, 0, trl.x, trl.y, (25 + 8 * trl.lvl) * U);
      tg.addColorStop(0, 'rgba(255,220,130,' + (0.42 * ta) + ')');
      tg.addColorStop(0.45, 'rgba(255,130,80,' + (0.26 * ta) + ')');
      tg.addColorStop(1, 'rgba(255,100,60,0)');
      ctx.fillStyle = tg; ctx.beginPath(); ctx.arc(trl.x, trl.y, (25 + 8 * trl.lvl) * U, 0, TAU); ctx.fill();
    }
    for (var mi = 0; mi < game.mirages.length; mi++) {
      var mir = game.mirages[mi], ma = 0.45 + 0.3 * Math.sin(worldTime * 20 + mi);
      ctx.save(); ctx.translate(mir.x, mir.y); ctx.globalAlpha = Math.max(0.15, Math.min(0.9, ma));
      ctx.strokeStyle = '#bfa8ff'; ctx.fillStyle = 'rgba(177,140,255,0.20)'; ctx.lineWidth = 2 * U;
      ctx.beginPath(); ctx.moveTo(0, -26 * U); ctx.lineTo(20 * U, 18 * U); ctx.lineTo(0, 11 * U); ctx.lineTo(-20 * U, 18 * U); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
    if (game.blackhole) {
      var bh = game.blackhole, bhx = bh.x, bhy = bh.y, prog = 1 - bh.t / bh.max;
      var hr = (210 + 35 * bh.lvl) * U * (0.62 + 0.38 * Math.min(1, prog * 1.7));
      var hg = ctx.createRadialGradient(bhx, bhy, 2 * U, bhx, bhy, hr);
      hg.addColorStop(0, 'rgba(3,2,14,0.98)'); hg.addColorStop(0.28, 'rgba(44,20,92,0.82)');
      hg.addColorStop(0.62, 'rgba(122,82,255,0.22)'); hg.addColorStop(0.72, 'rgba(190,150,255,0.40)'); hg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(bhx, bhy, hr, 0, TAU); ctx.fill();
      ctx.save(); ctx.translate(bhx, bhy); ctx.rotate(worldTime * 3.8); ctx.strokeStyle = 'rgba(213,180,255,0.72)'; ctx.lineWidth = 3 * U;
      ctx.setLineDash([hr * 0.42, hr * 0.25]); ctx.beginPath(); ctx.arc(0, 0, hr * 0.68, 0, TAU); ctx.stroke(); ctx.restore();
    }
    if (game.markTarget && game.markTimer > 0 && game.asteroids.indexOf(game.markTarget) !== -1) {
      var mt = game.markTarget, mr = mt.r + 11 * U;
      ctx.save(); ctx.translate(mt.x, mt.y); ctx.rotate(worldTime * 1.4);
      ctx.strokeStyle = 'rgba(255,209,102,0.9)'; ctx.lineWidth = 2 * U; ctx.setLineDash([mr * 0.42, mr * 0.25]);
      ctx.beginPath(); ctx.arc(0, 0, mr, 0, TAU); ctx.stroke(); ctx.restore();
    }
    if (game.polarityHeavy !== undefined && labIs('singularity') && labLv('si_polarity') > 0) {
      ctx.fillStyle = game.polarityHeavy ? 'rgba(255,209,102,0.85)' : 'rgba(125,243,255,0.85)';
      ctx.font = '900 ' + Math.max(9, 10 * U) + 'px Segoe UI, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(game.polarityHeavy ? 'ТЯЖЁЛАЯ' : 'БЫСТРАЯ', game.ship.x, game.ship.y + game.ship.h * 1.12);
    }
    ctx.restore();
  }

  function drawAsteroids() {
    for (var i = 0; i < game.asteroids.length; i++) {
      var a = game.asteroids[i];
      var style = TIER_STYLE[a.tier];
      if (a.kind === 'fighter') {
        ctx.save();
        ctx.translate(a.x, a.y - (a.recoil || 0) * 1.9 * U);
        ctx.rotate(a.rot);
        var rvDraw = a.variant || 'scout';
        var vib = 0.5 + 0.5 * Math.sin(worldTime * 8 + a.phase);
        var q = a.r;
        var bankVal = a.bank || 0, thrVal = a.throttle || 1;
        // Корабль поворачивается носом по вектору скорости, как наш; силуэт
        // не деформируется и не «сжимается-разжимается».
        // Живой выхлоп двигателей: длина пламени следует за тягой и мерцает.
        var flick = 0.78 + 0.22 * Math.sin(worldTime * 31 + (a.phase || 0) * 6.3);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        var exhaustPorts = rvDraw === 'dread'
          ? [[-q * 0.43, -q * 0.86, q * 0.48], [0, -q * 0.9, q * 0.58], [q * 0.43, -q * 0.86, q * 0.48]]
          : (rvDraw === 'raider' ? [[-q * 0.48, -q * 0.76, q * 0.62], [0, -q * 0.82, q * 0.46], [q * 0.48, -q * 0.76, q * 0.62]] : [[0, -q * 0.83, q * 0.66]]);
        for (var ep = 0; ep < exhaustPorts.length; ep++) {
          var eport = exhaustPorts[ep], ex = eport[0], ey = eport[1], elen = eport[2] * thrVal * (0.82 + 0.42 * flick);
          var eg = ctx.createLinearGradient(0, ey, 0, ey - elen);
          if (rvDraw === 'raider') { eg.addColorStop(0, 'rgba(255,246,215,0.95)'); eg.addColorStop(0.32, 'rgba(255,181,94,0.86)'); eg.addColorStop(1, 'rgba(255,94,62,0)'); }
          else if (rvDraw === 'dread') { eg.addColorStop(0, 'rgba(250,235,255,0.95)'); eg.addColorStop(0.32, 'rgba(190,144,255,0.86)'); eg.addColorStop(1, 'rgba(102,78,255,0)'); }
          else { eg.addColorStop(0, 'rgba(255,242,228,0.94)'); eg.addColorStop(0.35, 'rgba(255,127,150,0.82)'); eg.addColorStop(1, 'rgba(255,74,100,0)'); }
          ctx.fillStyle = eg;
          ctx.beginPath(); ctx.moveTo(ex - q * 0.105, ey); ctx.quadraticCurveTo(ex, ey - elen * 1.16, ex + q * 0.105, ey);
          ctx.quadraticCurveTo(ex + q * 0.07, ey + q * 0.04, ex - q * 0.07, ey + q * 0.04); ctx.closePath(); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,' + (0.52 + 0.3 * flick) + ')';
          ctx.beginPath(); ctx.ellipse(ex, ey - elen * 0.16, q * 0.052, elen * 0.25, 0, 0, TAU); ctx.fill();
        }
        ctx.restore();
        if (rvDraw === 'scout') {
          // I. Малый разведчик: узкий розово-красный стреловидный истребитель.
          ctx.fillStyle = a.hitFlash > 0 ? '#fff1ea' : '#8f2946';
          ctx.strokeStyle = '#ffa1a1'; ctx.lineWidth = 1.6 * U;
          ctx.beginPath();
          ctx.moveTo(0, q * 1.12); ctx.lineTo(q * 0.42, q * 0.25); ctx.lineTo(q * 1.22, -q * 0.38);
          ctx.lineTo(q * 0.48, -q * 0.22); ctx.lineTo(q * 0.32, -q * 0.92); ctx.lineTo(-q * 0.32, -q * 0.92);
          ctx.lineTo(-q * 0.48, -q * 0.22); ctx.lineTo(-q * 1.22, -q * 0.38); ctx.lineTo(-q * 0.42, q * 0.25);
          ctx.closePath(); ctx.fill(); ctx.stroke();
          ctx.fillStyle = 'rgba(255,170,100,' + (0.50 + 0.35 * vib) + ')';
          ctx.beginPath(); ctx.ellipse(-q * 0.26, -q * 0.80, q * 0.14, q * 0.31, 0, 0, TAU); ctx.ellipse(q * 0.26, -q * 0.80, q * 0.14, q * 0.31, 0, 0, TAU); ctx.fill();
          ctx.fillStyle = '#ffd8cb'; ctx.beginPath(); ctx.ellipse(0, q * 0.06, q * 0.21, q * 0.38, 0, 0, TAU); ctx.fill();
          ctx.fillStyle = '#5b1025'; ctx.beginPath(); ctx.arc(0, q * 0.01, q * 0.105, 0, TAU); ctx.fill();
          // Разведчик: антенны, швы обшивки и импульсные огни на законцовках.
          ctx.strokeStyle = 'rgba(255,219,207,0.78)'; ctx.lineWidth = 1.15 * U;
          ctx.beginPath(); ctx.moveTo(-q * 0.31, -q * 0.62); ctx.lineTo(-q * 0.58, -q * 0.93); ctx.moveTo(q * 0.31, -q * 0.62); ctx.lineTo(q * 0.58, -q * 0.93);
          ctx.moveTo(-q * 0.93, -q * 0.05); ctx.lineTo(-q * 0.40, q * 0.15); ctx.lineTo(0, q * 0.57); ctx.lineTo(q * 0.40, q * 0.15); ctx.lineTo(q * 0.93, -q * 0.05); ctx.stroke();
          ctx.fillStyle = 'rgba(255,235,225,0.9)'; ctx.beginPath(); ctx.arc(-q * 0.57, -q * 0.92, q * 0.055, 0, TAU); ctx.arc(q * 0.57, -q * 0.92, q * 0.055, 0, TAU); ctx.fill();
          ctx.fillStyle = 'rgba(121,241,255,' + (0.52 + 0.36 * vib) + ')'; ctx.beginPath(); ctx.ellipse(0, q * 0.54, q * 0.085, q * 0.18, 0, 0, TAU); ctx.fill();
        } else if (rvDraw === 'raider') {
          // II. Корсар: широкий бронированный штурмовик с двумя орудиями.
          ctx.fillStyle = a.hitFlash > 0 ? '#fff4e1' : '#4b3b47';
          ctx.strokeStyle = '#ffc27a'; ctx.lineWidth = 2.2 * U;
          ctx.beginPath();
          ctx.moveTo(0, q * 1.12); ctx.lineTo(q * 0.38, q * 0.48); ctx.lineTo(q * 1.26, q * 0.18);
          ctx.lineTo(q * 1.06, -q * 0.48); ctx.lineTo(q * 0.55, -q * 0.34); ctx.lineTo(q * 0.38, -q * 0.86);
          ctx.lineTo(-q * 0.38, -q * 0.86); ctx.lineTo(-q * 0.55, -q * 0.34); ctx.lineTo(-q * 1.06, -q * 0.48);
          ctx.lineTo(-q * 1.26, q * 0.18); ctx.lineTo(-q * 0.38, q * 0.48); ctx.closePath(); ctx.fill(); ctx.stroke();
          ctx.strokeStyle = 'rgba(255,205,150,0.55)'; ctx.lineWidth = 1.25 * U;
          ctx.beginPath(); ctx.moveTo(-q * 0.55, -q * 0.27); ctx.lineTo(-q * 0.30, q * 0.40); ctx.moveTo(q * 0.55, -q * 0.27); ctx.lineTo(q * 0.30, q * 0.40); ctx.stroke();
          ctx.fillStyle = '#ffb25c';
          for (var gunSide = -1; gunSide <= 1; gunSide += 2) { ctx.beginPath(); ctx.arc(gunSide * q * 1.02, q * 0.05, q * 0.115, 0, TAU); ctx.fill(); }
          ctx.fillStyle = 'rgba(255,190,90,' + (0.72 + 0.25 * vib) + ')';
          ctx.beginPath(); ctx.ellipse(-q * 0.36, -q * 0.72, q * 0.16, q * 0.34, 0, 0, TAU); ctx.ellipse(q * 0.36, -q * 0.72, q * 0.16, q * 0.34, 0, 0, TAU); ctx.fill();
          ctx.fillStyle = '#ffe0ad'; ctx.beginPath(); ctx.ellipse(0, q * 0.16, q * 0.23, q * 0.42, 0, 0, TAU); ctx.fill();
          ctx.fillStyle = '#7a2f28'; ctx.beginPath(); ctx.arc(0, q * 0.08, q * 0.115, 0, TAU); ctx.fill();
          // Корсар: многослойные бронелисты, энергожилы и орудия, которые
          // видимо накаляются перед веерным залпом.
          ctx.fillStyle = 'rgba(34,29,47,0.72)';
          ctx.beginPath(); ctx.moveTo(-q * 1.10, q * 0.04); ctx.lineTo(-q * 0.63, q * 0.275); ctx.lineTo(-q * 0.53, q * 0.09); ctx.lineTo(-q * 0.94, -q * 0.31); ctx.closePath(); ctx.fill();
          ctx.beginPath(); ctx.moveTo(q * 1.10, q * 0.04); ctx.lineTo(q * 0.63, q * 0.275); ctx.lineTo(q * 0.53, q * 0.09); ctx.lineTo(q * 0.94, -q * 0.31); ctx.closePath(); ctx.fill();
          ctx.strokeStyle = 'rgba(255,200,132,0.58)'; ctx.lineWidth = 1.05 * U;
          ctx.beginPath(); ctx.moveTo(-q * 0.95, -q * 0.22); ctx.lineTo(-q * 0.66, q * 0.15); ctx.lineTo(-q * 0.46, q * 0.37);
          ctx.moveTo(q * 0.95, -q * 0.22); ctx.lineTo(q * 0.66, q * 0.15); ctx.lineTo(q * 0.46, q * 0.37); ctx.stroke();
          var cannonHeat = clamp(1 - (a.shotTimer == null ? 1 : a.shotTimer) / 0.58, 0, 1);
          for (var cs = -1; cs <= 1; cs += 2) {
            var cxg = cs * q * 1.02, cyg = q * 0.05;
            var cg = ctx.createRadialGradient(cxg, cyg, 1, cxg, cyg, q * (0.19 + 0.14 * cannonHeat));
            cg.addColorStop(0, 'rgba(255,250,212,' + (0.62 + 0.38 * cannonHeat) + ')'); cg.addColorStop(0.45, 'rgba(255,170,80,' + (0.36 + 0.42 * cannonHeat) + ')'); cg.addColorStop(1, 'rgba(255,110,50,0)');
            ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(cxg, cyg, q * (0.23 + 0.14 * cannonHeat), 0, TAU); ctx.fill();
            ctx.strokeStyle = 'rgba(255,220,158,0.75)'; ctx.lineWidth = 1.1 * U; ctx.beginPath(); ctx.arc(cxg, cyg, q * 0.14, 0, TAU); ctx.stroke();
            ctx.fillStyle = 'rgba(255,248,220,' + (0.62 + 0.38 * cannonHeat) + ')'; ctx.beginPath(); ctx.arc(cxg, cyg, q * 0.068, 0, TAU); ctx.fill();
          }
          ctx.fillStyle = 'rgba(255,180,104,' + (0.36 + 0.28 * vib) + ')';
          ctx.beginPath(); ctx.arc(-q * 1.19, -q * 0.31, q * 0.055, 0, TAU); ctx.fill();
          ctx.beginPath(); ctx.arc(q * 1.19, -q * 0.31, q * 0.055, 0, TAU); ctx.fill();
          ctx.strokeStyle = 'rgba(255,219,175,0.42)'; ctx.lineWidth = 1.0 * U;
          ctx.beginPath(); ctx.moveTo(-q * 0.2, q * 0.57); ctx.lineTo(0, q * 0.82); ctx.lineTo(q * 0.2, q * 0.57); ctx.stroke();
        } else {
          // III. Флагман: тяжёлый крейсер-полоз с энергоядром и орудийными палубами.
          ctx.fillStyle = a.hitFlash > 0 ? '#fff3f8' : '#342d52';
          ctx.strokeStyle = '#c4a5ff'; ctx.lineWidth = 3.1 * U;
          ctx.beginPath();
          ctx.moveTo(0, q * 1.08); ctx.lineTo(q * 0.38, q * 0.52); ctx.lineTo(q * 0.78, q * 0.38);
          ctx.lineTo(q * 1.34, q * 0.02); ctx.lineTo(q * 1.12, -q * 0.58); ctx.lineTo(q * 0.67, -q * 0.43);
          ctx.lineTo(q * 0.47, -q * 0.93); ctx.lineTo(-q * 0.47, -q * 0.93); ctx.lineTo(-q * 0.67, -q * 0.43);
          ctx.lineTo(-q * 1.12, -q * 0.58); ctx.lineTo(-q * 1.34, q * 0.02); ctx.lineTo(-q * 0.78, q * 0.38);
          ctx.lineTo(-q * 0.38, q * 0.52); ctx.closePath(); ctx.fill(); ctx.stroke();
          ctx.fillStyle = 'rgba(190,160,255,0.22)';
          ctx.beginPath(); ctx.moveTo(0, q * 0.78); ctx.lineTo(q * 0.48, q * 0.18); ctx.lineTo(q * 0.30, -q * 0.2); ctx.lineTo(-q * 0.30, -q * 0.2); ctx.lineTo(-q * 0.48, q * 0.18); ctx.closePath(); ctx.fill();
          ctx.strokeStyle = 'rgba(222,201,255,0.52)'; ctx.lineWidth = 1.3 * U;
          ctx.beginPath(); ctx.moveTo(-q * 0.86, -q * 0.28); ctx.lineTo(-q * 0.50, q * 0.05); ctx.moveTo(q * 0.86, -q * 0.28); ctx.lineTo(q * 0.50, q * 0.05); ctx.stroke();
          var coreGlow = ctx.createRadialGradient(0, q * 0.16, 1, 0, q * 0.16, q * 0.42);
          coreGlow.addColorStop(0, '#fff4ff'); coreGlow.addColorStop(0.28, '#d4a5ff'); coreGlow.addColorStop(0.62, 'rgba(143,102,255,0.74)'); coreGlow.addColorStop(1, 'rgba(80,40,180,0)');
          ctx.fillStyle = coreGlow; ctx.beginPath(); ctx.arc(0, q * 0.16, q * 0.42, 0, TAU); ctx.fill();
          ctx.fillStyle = 'rgba(210,165,255,' + (0.55 + 0.38 * vib) + ')';
          for (var eng = -1; eng <= 1; eng++) { ctx.beginPath(); ctx.ellipse(eng * q * 0.43, -q * 0.86, q * 0.13, q * 0.31, 0, 0, TAU); ctx.fill(); }
          ctx.fillStyle = '#ffcc86';
          for (var dpod = -1; dpod <= 1; dpod += 2) {
            ctx.beginPath(); ctx.roundRect(dpod * q * 0.94 - q * 0.14, -q * 0.12, q * 0.28, q * 0.46, q * 0.08); ctx.fill();
            ctx.fillStyle = '#4d275b'; ctx.beginPath(); ctx.arc(dpod * q * 0.94, q * 0.32, q * 0.10, 0, TAU); ctx.fill(); ctx.fillStyle = '#ffcc86';
          }
          // Флагман: дополнительные бронеплиты, заклёпки, ходовые огни и
          // вращающееся кольцо энергоядра — силуэт читается как тяжёлый корабль.
          ctx.fillStyle = 'rgba(23,19,41,0.54)';
          ctx.beginPath(); ctx.moveTo(-q * 1.10, -q * 0.42); ctx.lineTo(-q * 0.56, -q * 0.27); ctx.lineTo(-q * 0.42, q * 0.08); ctx.lineTo(-q * 0.77, q * 0.17); ctx.lineTo(-q * 1.20, -q * 0.11); ctx.closePath(); ctx.fill();
          ctx.beginPath(); ctx.moveTo(q * 1.10, -q * 0.42); ctx.lineTo(q * 0.56, -q * 0.27); ctx.lineTo(q * 0.42, q * 0.08); ctx.lineTo(q * 0.77, q * 0.17); ctx.lineTo(q * 1.20, -q * 0.11); ctx.closePath(); ctx.fill();
          ctx.strokeStyle = 'rgba(211,186,255,0.52)'; ctx.lineWidth = 1.15 * U;
          ctx.beginPath(); ctx.moveTo(-q * 0.98, -q * 0.38); ctx.lineTo(-q * 0.53, q * 0.10); ctx.moveTo(q * 0.98, -q * 0.38); ctx.lineTo(q * 0.53, q * 0.10); ctx.stroke();
          ctx.fillStyle = 'rgba(230,214,255,0.78)';
          for (var drivet = 0; drivet < 4; drivet++) {
            ctx.beginPath(); ctx.arc(-q * (0.92 + drivet * 0.06), -q * (0.32 + drivet * 0.018), q * 0.033, 0, TAU); ctx.fill();
            ctx.beginPath(); ctx.arc(q * (0.92 + drivet * 0.06), -q * (0.32 + drivet * 0.018), q * 0.033, 0, TAU); ctx.fill();
          }
          ctx.fillStyle = 'rgba(255,209,118,' + (0.62 + 0.32 * vib) + ')';
          ctx.beginPath(); ctx.arc(-q * 0.78, q * 0.24, q * 0.065, 0, TAU); ctx.arc(q * 0.78, q * 0.24, q * 0.065, 0, TAU); ctx.fill();
          ctx.strokeStyle = 'rgba(244,222,255,0.72)'; ctx.lineWidth = 1.35 * U;
          ctx.save(); ctx.rotate(worldTime * 0.75); ctx.setLineDash([q * 0.30, q * 0.18]); ctx.beginPath(); ctx.arc(0, q * 0.16, q * 0.33, 0, TAU); ctx.stroke(); ctx.restore();
        }
        if (rvDraw !== 'scout' && a.hp < a.maxHp) {
          var bw = q * 1.75, bh = 3.6 * U;
          ctx.fillStyle = 'rgba(3,4,16,0.75)'; ctx.fillRect(-bw / 2, -q - 13 * U, bw, bh);
          ctx.fillStyle = rvDraw === 'dread' ? '#cda4ff' : '#ffb86b'; ctx.fillRect(-bw / 2, -q - 13 * U, bw * Math.max(0, a.hp / a.maxHp), bh);
        }
        ctx.restore();
        continue;
      }
      if (a.kind === 'ice') style = { body: 'rgba(128,213,255,0.34)', rim: 'rgba(225,250,255,0.98)', halo: 'rgba(105,200,255,0.18)', spark: '#dff8ff' };
      if (a.kind === 'debris') style = { body: '#747c8b', rim: 'rgba(222,228,236,0.94)', halo: 'rgba(170,180,200,0.09)', spark: '#d4dae3' };
      if (a.kind === 'comet') style = { body: 'rgba(128,215,255,0.42)', rim: 'rgba(238,252,255,0.99)', halo: 'rgba(105,210,255,0.23)', spark: '#e5fbff' };
      if (a.gold) style = { body: '#8c691d', rim: '#fff0a4', halo: 'rgba(255,215,90,0.22)', spark: '#fff2a8' };

      ctx.save();
      ctx.globalAlpha = a.decor ? 0.55 : 1;
      ctx.translate(a.x, a.y);
      if (a.kind === 'comet') {
        var cvLen = Math.sqrt(a.vx * a.vx + a.vy * a.vy) || 1;
        var tailLen = a.r * (6.8 + 1.3 * Math.sin(worldTime * 14 + a.phase));
        var tdx = -a.vx / cvLen * tailLen, tdy = -a.vy / cvLen * tailLen;
        var tg = ctx.createLinearGradient(0, 0, tdx, tdy);
        tg.addColorStop(0, 'rgba(244,253,255,0.96)');
        tg.addColorStop(0.30, 'rgba(125,228,255,0.72)');
        tg.addColorStop(0.68, 'rgba(104,154,255,0.34)');
        tg.addColorStop(1, 'rgba(93,92,255,0)');
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = tg;
        ctx.lineCap = 'round';
        ctx.lineWidth = a.r * 1.25;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(tdx, tdy); ctx.stroke();
        ctx.lineWidth = a.r * 0.48;
        ctx.strokeStyle = 'rgba(235,252,255,0.86)';
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(tdx * 0.68, tdy * 0.68); ctx.stroke();
        ctx.restore();
      }
      ctx.rotate(a.rot);

      // ореол
      ctx.fillStyle = style.halo;
      ctx.beginPath();
      ctx.arc(0, 0, a.r * 1.38, 0, TAU);
      ctx.fill();

      if (a.kind === 'debris') {
        // Четыре разных серых обломка станции, а не одинаковые янтарные глыбы.
        var dq = a.r, dv = a.variant || 0, flash = a.hitFlash > 0;
        ctx.lineJoin = 'round';
        if (dv === 0) {
          // Оторванный лист обшивки: скошенная стальная плита с заклёпками и прогаром.
          ctx.fillStyle = flash ? '#fff7e6' : '#69727f'; ctx.strokeStyle = '#c9d1db'; ctx.lineWidth = 1.9 * U;
          ctx.beginPath(); ctx.moveTo(-dq * 0.93, -dq * 0.54); ctx.lineTo(-dq * 0.46, -dq * 0.88); ctx.lineTo(dq * 0.66, -dq * 0.74);
          ctx.lineTo(dq * 0.96, -dq * 0.16); ctx.lineTo(dq * 0.62, dq * 0.82); ctx.lineTo(-dq * 0.10, dq * 0.90);
          ctx.lineTo(-dq * 0.87, dq * 0.46); ctx.closePath(); ctx.fill(); ctx.stroke();
          ctx.fillStyle = 'rgba(32,38,51,0.44)'; ctx.beginPath(); ctx.moveTo(-dq * 0.34, -dq * 0.84); ctx.lineTo(dq * 0.64, -dq * 0.72); ctx.lineTo(dq * 0.88, -dq * 0.17); ctx.lineTo(dq * 0.08, -dq * 0.30); ctx.closePath(); ctx.fill();
          ctx.strokeStyle = 'rgba(217,225,235,0.34)'; ctx.lineWidth = 1.2 * U;
          ctx.beginPath(); ctx.moveTo(-dq * 0.68, -dq * 0.33); ctx.lineTo(dq * 0.66, -dq * 0.10); ctx.lineTo(dq * 0.42, dq * 0.64); ctx.stroke();
          ctx.fillStyle = '#b9c3d0'; for (var riv = 0; riv < 6; riv++) { ctx.beginPath(); ctx.arc((-dq * 0.72 + riv * dq * 0.28), (riv % 2 ? dq * 0.43 : -dq * 0.49), dq * 0.047, 0, TAU); ctx.fill(); }
          ctx.fillStyle = 'rgba(22,24,34,0.58)'; ctx.beginPath(); ctx.ellipse(-dq * 0.24, -dq * 0.06, dq * 0.23, dq * 0.15, -0.35, 0, TAU); ctx.fill();
        } else if (dv === 1) {
          // Ферменная балка: две продольные шины, раскосы и оборванные концы.
          ctx.fillStyle = flash ? '#fff4df' : '#3d4552'; ctx.strokeStyle = '#aeb8c6'; ctx.lineWidth = 2.4 * U;
          ctx.beginPath(); ctx.moveTo(-dq * 1.06, -dq * 0.30); ctx.lineTo(-dq * 0.90, -dq * 0.54); ctx.lineTo(dq * 0.96, -dq * 0.46);
          ctx.lineTo(dq * 1.12, -dq * 0.15); ctx.lineTo(dq * 0.91, dq * 0.49); ctx.lineTo(-dq * 0.99, dq * 0.44); ctx.closePath(); ctx.fill(); ctx.stroke();
          ctx.strokeStyle = '#d3dbe6'; ctx.lineWidth = 2.0 * U;
          ctx.beginPath(); ctx.moveTo(-dq * 0.92, -dq * 0.34); ctx.lineTo(dq * 0.95, -dq * 0.24); ctx.moveTo(-dq * 0.91, dq * 0.47); ctx.lineTo(dq * 0.90, dq * 0.35); ctx.stroke();
          ctx.strokeStyle = 'rgba(211,221,233,0.78)'; ctx.lineWidth = 1.65 * U;
          for (var truss = -3; truss <= 3; truss++) {
            var tx = truss * dq * 0.285;
            ctx.beginPath(); ctx.moveTo(tx - dq * 0.13, -dq * 0.35); ctx.lineTo(tx + dq * 0.13, dq * 0.38); ctx.moveTo(tx + dq * 0.13, -dq * 0.35); ctx.lineTo(tx - dq * 0.13, dq * 0.38); ctx.stroke();
          }
          ctx.fillStyle = '#e3e8ee'; ctx.fillRect(-dq * 0.96, -dq * 0.39, dq * 0.11, dq * 0.82); ctx.fillRect(dq * 0.86, -dq * 0.32, dq * 0.11, dq * 0.82);
          ctx.fillStyle = 'rgba(255,107,107,0.62)'; ctx.beginPath(); ctx.arc(dq * 0.90, dq * 0.07, dq * 0.055, 0, TAU); ctx.fill();
        } else if (dv === 2) {
          // Солнечная панель: тёмно-синие фотоэлементы в серой раме и сломанный шарнир.
          ctx.fillStyle = flash ? '#fff7e3' : '#222c42'; ctx.strokeStyle = '#b7c3d2'; ctx.lineWidth = 2.0 * U;
          ctx.beginPath(); ctx.moveTo(-dq * 1.04, -dq * 0.58); ctx.lineTo(dq * 0.63, -dq * 0.72); ctx.lineTo(dq * 0.93, dq * 0.36);
          ctx.lineTo(dq * 0.20, dq * 0.45); ctx.lineTo(dq * 0.12, dq * 0.72); ctx.lineTo(-dq * 0.88, dq * 0.58); ctx.closePath(); ctx.fill(); ctx.stroke();
          ctx.strokeStyle = 'rgba(137,188,247,0.72)'; ctx.lineWidth = 1.25 * U;
          for (var scol = -3; scol <= 3; scol++) { ctx.beginPath(); ctx.moveTo(scol * dq * 0.245 - dq * 0.10, -dq * 0.62); ctx.lineTo(scol * dq * 0.245 + dq * 0.02, dq * 0.58); ctx.stroke(); }
          for (var srow = -2; srow <= 2; srow++) { ctx.beginPath(); ctx.moveTo(-dq * 0.92, srow * dq * 0.25 + dq * 0.02); ctx.lineTo(dq * 0.78, srow * dq * 0.23 - dq * 0.04); ctx.stroke(); }
          ctx.fillStyle = 'rgba(160,218,255,0.19)'; ctx.beginPath(); ctx.moveTo(-dq * 0.79, -dq * 0.51); ctx.lineTo(dq * 0.02, -dq * 0.61); ctx.lineTo(dq * 0.29, dq * 0.10); ctx.lineTo(-dq * 0.58, dq * 0.17); ctx.closePath(); ctx.fill();
          ctx.strokeStyle = '#aeb9c8'; ctx.lineWidth = 3.2 * U; ctx.beginPath(); ctx.moveTo(dq * 0.47, -dq * 0.68); ctx.lineTo(dq * 0.88, -dq * 0.35); ctx.lineTo(dq * 0.79, dq * 0.12); ctx.stroke();
          ctx.fillStyle = '#c7d0dc'; ctx.beginPath(); ctx.arc(dq * 0.87, -dq * 0.36, dq * 0.085, 0, TAU); ctx.fill();
        } else {
          // Жилой/технический модуль: серая капсула с иллюминатором и обшивкой.
          ctx.fillStyle = flash ? '#fff5e5' : '#89929f'; ctx.strokeStyle = '#e0e5ec'; ctx.lineWidth = 2.0 * U;
          ctx.beginPath(); ctx.roundRect(-dq * 0.67, -dq * 0.86, dq * 1.34, dq * 1.72, dq * 0.48); ctx.fill(); ctx.stroke();
          ctx.fillStyle = 'rgba(43,51,66,0.55)'; ctx.beginPath(); ctx.roundRect(-dq * 0.67, -dq * 0.30, dq * 1.34, dq * 0.31, dq * 0.1); ctx.fill();
          ctx.strokeStyle = 'rgba(230,237,245,0.46)'; ctx.lineWidth = 1.2 * U;
          ctx.beginPath(); ctx.moveTo(-dq * 0.57, -dq * 0.44); ctx.lineTo(dq * 0.57, -dq * 0.44); ctx.moveTo(-dq * 0.57, dq * 0.49); ctx.lineTo(dq * 0.57, dq * 0.49); ctx.stroke();
          var port = ctx.createRadialGradient(-dq * 0.10, dq * 0.22, 1, 0, dq * 0.14, dq * 0.37);
          port.addColorStop(0, '#e8fcff'); port.addColorStop(0.35, '#90ccec'); port.addColorStop(0.52, '#314d6c'); port.addColorStop(1, '#141c2b');
          ctx.fillStyle = port; ctx.beginPath(); ctx.arc(0, dq * 0.14, dq * 0.35, 0, TAU); ctx.fill(); ctx.strokeStyle = '#d3dae3'; ctx.lineWidth = 2.3 * U; ctx.stroke();
          ctx.fillStyle = '#3a4250'; ctx.beginPath(); ctx.roundRect(-dq * 0.28, -dq * 1.08, dq * 0.56, dq * 0.25, dq * 0.06); ctx.fill(); ctx.strokeStyle = '#c1cad4'; ctx.lineWidth = 1.4 * U; ctx.stroke();
          ctx.fillStyle = '#ffd178'; ctx.beginPath(); ctx.arc(-dq * 0.43, -dq * 0.63, dq * 0.07, 0, TAU); ctx.arc(dq * 0.43, -dq * 0.63, dq * 0.07, 0, TAU); ctx.fill();
          ctx.fillStyle = '#9da7b4'; ctx.beginPath(); ctx.moveTo(-dq * 0.36, dq * 0.86); ctx.lineTo(-dq * 0.22, dq * 1.09); ctx.lineTo(dq * 0.22, dq * 1.09); ctx.lineTo(dq * 0.36, dq * 0.86); ctx.closePath(); ctx.fill();
        }
        ctx.restore();
        continue;
      }
      // тело
      ctx.beginPath();
      var pts = a.pts;
      for (var k = 0; k < pts.length; k++) {
        if (k === 0) ctx.moveTo(pts[k].x, pts[k].y);
        else ctx.lineTo(pts[k].x, pts[k].y);
      }
      ctx.closePath();
      ctx.fillStyle = a.hitFlash > 0 ? '#ffe8cf' : style.body;
      ctx.fill();
      ctx.lineWidth = 2.2 * U;
      ctx.strokeStyle = style.rim;
      ctx.stroke();

      if (a.kind === 'ice' || a.kind === 'comet') {
        var icedR = a.r;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        if (a.kind === 'comet') {
          // Голова хвостатой кометы — круглая ледяная линза с радиальными
          // гранями. Размер случайный, форма остаётся округлой.
          ctx.fillStyle = 'rgba(205,244,255,0.16)';
          ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -icedR * 0.88); ctx.lineTo(icedR * 0.63, -icedR * 0.62); ctx.closePath(); ctx.fill();
          ctx.fillStyle = 'rgba(125,213,255,0.14)';
          ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(icedR * 0.63, icedR * 0.62); ctx.lineTo(icedR * 0.88, 0); ctx.closePath(); ctx.fill();
          ctx.fillStyle = 'rgba(215,248,255,0.11)';
          ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-icedR * 0.88, icedR * 0.14); ctx.lineTo(-icedR * 0.42, icedR * 0.78); ctx.closePath(); ctx.fill();
          ctx.strokeStyle = 'rgba(213,246,255,0.64)'; ctx.lineWidth = 1.15 * U;
          ctx.beginPath();
          for (var cf = 0; cf < 5; cf++) { var ca = -Math.PI / 2 + cf * TAU / 5; ctx.moveTo(0, 0); ctx.lineTo(Math.cos(ca) * icedR * (cf % 2 ? 0.82 : 0.91), Math.sin(ca) * icedR * (cf % 2 ? 0.82 : 0.91)); }
          ctx.stroke();
          ctx.fillStyle = 'rgba(241,253,255,0.72)'; ctx.beginPath(); ctx.ellipse(-icedR * 0.24, -icedR * 0.34, icedR * 0.20, icedR * 0.105, -0.62, 0, TAU); ctx.fill();
          ctx.strokeStyle = 'rgba(230,251,255,0.55)'; ctx.lineWidth = 1.1 * U; ctx.beginPath(); ctx.arc(0, 0, icedR * 0.77, -2.65, -0.55); ctx.stroke();
        } else {
          // Острые ледяные осколки: вытянутые внутренние грани и блик.
          ctx.fillStyle = 'rgba(185,238,255,0.13)';
          ctx.beginPath(); ctx.moveTo(0, -icedR * 1.42); ctx.lineTo(icedR * 0.33, icedR * 0.04); ctx.lineTo(-icedR * 0.16, icedR * 0.74); ctx.closePath(); ctx.fill();
          ctx.strokeStyle = 'rgba(202,243,255,0.62)'; ctx.lineWidth = 1.15 * U;
          ctx.beginPath();
          ctx.moveTo(0, -icedR * 1.42); ctx.lineTo(icedR * 0.34, icedR * 0.06); ctx.lineTo(-icedR * 0.08, icedR * 1.42);
          ctx.moveTo(icedR * 0.34, icedR * 0.06); ctx.lineTo(icedR * 0.63, icedR * 0.30);
          ctx.moveTo(0, -icedR * 1.42); ctx.lineTo(-icedR * 0.45, -icedR * 0.68);
          ctx.stroke();
          ctx.strokeStyle = 'rgba(240,253,255,0.80)'; ctx.lineWidth = 1.35 * U;
          ctx.beginPath(); ctx.moveTo(-icedR * 0.12, -icedR * 1.05); ctx.lineTo(-icedR * 0.05, -icedR * 0.55); ctx.stroke();
        }
        ctx.restore();
      } else if (!a.decor) {
        ctx.fillStyle = 'rgba(12, 8, 28, 0.38)';
        for (var c = 0; c < a.craters.length; c++) {
          var cr = a.craters[c];
          ctx.beginPath();
          ctx.arc(cr.x, cr.y, cr.r, 0, TAU);
          ctx.fill();
        }
      }

      ctx.restore();
    }
  }

  function drawBullets() {
    if (!game.bullets.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';

    for (var i = 0; i < game.bullets.length; i++) {
      var b = game.bullets[i];
      var style = b.style || (b.drone ? 'drone' : 'plasma');
      var len = b.len || 30 * U;
      var width = b.width || 3 * U;
      var core = b.core || 2.4 * U;
      var rgb = b.rgb || (b.drone ? '205, 155, 255' : '120, 245, 255');
      var hot = b.hot || (b.drone ? '250, 235, 255' : '235, 255, 255');
      var isOrb = style === 'orb' || style === 'drone';
      var ang = Math.atan2(b.vx, -b.vy);

      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(ang);

      if (isOrb) {
        // «Страж» и дроны «Жнеца»: тяжёлый плазменный шар с коротким хвостом.
        var tail = ctx.createLinearGradient(0, 0, 0, len);
        tail.addColorStop(0, 'rgba(' + rgb + ', 0.75)');
        tail.addColorStop(1, 'rgba(' + rgb + ', 0)');
        ctx.strokeStyle = tail;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, len);
        ctx.stroke();

        var glow = ctx.createRadialGradient(0, 0, 0, 0, 0, core * 3.0);
        glow.addColorStop(0, 'rgba(' + hot + ', 0.95)');
        glow.addColorStop(0.3, 'rgba(' + rgb + ', 0.72)');
        glow.addColorStop(0.72, 'rgba(' + rgb + ', 0.20)');
        glow.addColorStop(1, 'rgba(' + rgb + ', 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(0, 0, core * 3.0, 0, TAU);
        ctx.fill();

        ctx.strokeStyle = 'rgba(' + hot + ', 0.65)';
        ctx.lineWidth = 1.4 * U;
        ctx.beginPath();
        ctx.arc(0, 0, core * 1.35, 0, TAU);
        ctx.stroke();

        ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
        ctx.beginPath();
        ctx.arc(0, 0, core * 0.62, 0, TAU);
        ctx.fill();
      } else {
        // Продольный след снаряда; форма зависит от корабля.
        var grad = ctx.createLinearGradient(0, 0, 0, len);
        grad.addColorStop(0, 'rgba(' + hot + ', 0.96)');
        grad.addColorStop(0.45, 'rgba(' + rgb + ', 0.62)');
        grad.addColorStop(1, 'rgba(' + rgb + ', 0)');
        ctx.strokeStyle = grad;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, len);
        ctx.stroke();

        if (style === 'needle') {
          // «Жнец»: две боковые иглы у хвоста.
          ctx.strokeStyle = 'rgba(' + rgb + ', 0.6)';
          ctx.lineWidth = Math.max(1, width * 0.55);
          ctx.beginPath();
          ctx.moveTo(-core * 1.7, len * 0.34);
          ctx.lineTo(0, len * 0.10);
          ctx.moveTo(core * 1.7, len * 0.34);
          ctx.lineTo(0, len * 0.10);
          ctx.stroke();
        } else if (style === 'trident') {
          // «Омега»: золотой трезубец у носа.
          ctx.strokeStyle = 'rgba(' + hot + ', 0.7)';
          ctx.lineWidth = Math.max(1, width * 0.5);
          ctx.beginPath();
          ctx.moveTo(-core * 1.6, len * 0.42);
          ctx.lineTo(-core * 0.45, 0);
          ctx.moveTo(core * 1.6, len * 0.42);
          ctx.lineTo(core * 0.45, 0);
          ctx.stroke();
        } else if (style === 'flame') {
          // «Штурмовик»: дополнительное пламя у головы.
          var fl = ctx.createRadialGradient(0, 0, 0, 0, 0, core * 2.6);
          fl.addColorStop(0, 'rgba(' + hot + ', 0.9)');
          fl.addColorStop(0.5, 'rgba(' + rgb + ', 0.45)');
          fl.addColorStop(1, 'rgba(' + rgb + ', 0)');
          ctx.fillStyle = fl;
          ctx.beginPath();
          ctx.arc(0, 0, core * 2.6, 0, TAU);
          ctx.fill();
        } else if (style === 'nova') {
          // «Сингулярность»: золотой трезубец с двойными прожекторами и ореолом.
          var ng = ctx.createRadialGradient(0, 0, 0, 0, 0, core * 3.4);
          ng.addColorStop(0, 'rgba(' + hot + ', 0.95)');
          ng.addColorStop(0.45, 'rgba(' + rgb + ', 0.5)');
          ng.addColorStop(1, 'rgba(' + rgb + ', 0)');
          ctx.fillStyle = ng;
          ctx.beginPath();
          ctx.arc(0, 0, core * 3.4, 0, TAU);
          ctx.fill();
          ctx.strokeStyle = 'rgba(' + hot + ', 0.82)';
          ctx.lineWidth = Math.max(1, width * 0.5);
          ctx.beginPath();
          ctx.moveTo(-core * 1.8, len * 0.45);
          ctx.lineTo(-core * 0.5, 0);
          ctx.moveTo(core * 1.8, len * 0.45);
          ctx.lineTo(core * 0.5, 0);
          ctx.moveTo(-core * 2.6, len * 0.3);
          ctx.lineTo(-core * 1.1, len * 0.12);
          ctx.moveTo(core * 2.6, len * 0.3);
          ctx.lineTo(core * 1.1, len * 0.12);
          ctx.stroke();
        }

        ctx.fillStyle = 'rgba(' + hot + ', 0.98)';
        ctx.beginPath();
        ctx.arc(0, 0, core, 0, TAU);
        ctx.fill();
      }

      ctx.restore();
    }
    ctx.restore();
  }

  // Отрисовка корпуса корабля в локальных координатах (нос вверх, центр в (0, 0)).
  // u — масштаб (U), t — время для анимации пламени и огней.
  function drawShipModel(c, def, u, t) {
    var col = def.colors;
    var id = def.id;
    var flick = 0.8 + 0.2 * Math.sin(t * 38) + 0.1 * Math.sin(t * 71);

    function flame(x, y, w, len) {
      var g = c.createLinearGradient(0, y, 0, y + len);
      g.addColorStop(0, col.flame[0]);
      g.addColorStop(0.42, col.flame[1]);
      g.addColorStop(1, col.flame[2]);
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(x - w, y);
      c.lineTo(x + w, y);
      c.quadraticCurveTo(x + w * 0.55, y + len * 0.62, x, y + len);
      c.quadraticCurveTo(x - w * 0.55, y + len * 0.62, x - w, y);
      c.closePath();
      c.fill();
    }

    c.save();

    // Пламя двигателей (рисуется под корпусом)
    if (id === 'singularity') {
      flame(-12 * u, 17 * u, 5 * u, (24 + flick * 14) * u);
      flame(12 * u, 17 * u, 5 * u, (24 + flick * 14) * u);
      flame(-5 * u, 21 * u, 6 * u, (26 + flick * 15) * u);
      flame(5 * u, 21 * u, 6 * u, (26 + flick * 15) * u);
      flame(0, 24 * u, 8 * u, (30 + flick * 17) * u);
    } else if (id === 'striker') {
      flame(-9 * u, 17 * u, 6 * u, (22 + flick * 14) * u);
      flame(9 * u, 17 * u, 6 * u, (22 + flick * 14) * u);
    } else if (id === 'omega') {
      flame(-10 * u, 18 * u, 5.5 * u, (22 + flick * 14) * u);
      flame(10 * u, 18 * u, 5.5 * u, (22 + flick * 14) * u);
      flame(0, 22 * u, 7 * u, (28 + flick * 16) * u);
    } else if (id === 'warden') {
      flame(0, 18 * u, 9 * u, (16 + flick * 12) * u);
      flame(-9 * u, 18 * u, 4 * u, (12 + flick * 9) * u);
      flame(9 * u, 18 * u, 4 * u, (12 + flick * 9) * u);
    } else {
      flame(0, 18 * u, 8 * u, (16 + flick * 12) * u);
    }

    // «Страж» и «Сингулярность»: энергетические дуги-щит за корпусом
    if (id === 'warden' || id === 'singularity') {
      c.save();
      c.globalCompositeOperation = 'lighter';
      c.strokeStyle = id === 'singularity' ? 'rgba(255, 225, 160, 0.5)' : 'rgba(110, 255, 220, 0.45)';
      c.lineWidth = (id === 'singularity' ? 2.6 : 2.2) * u;
      c.setLineDash([6 * u, 5 * u]);
      c.lineDashOffset = -t * 36 * u;
      c.beginPath();
      c.arc(0, 2 * u, 31 * u, -1.1, 1.1);
      c.stroke();
      c.beginPath();
      c.arc(0, 2 * u, 31 * u, Math.PI - 1.1, Math.PI + 1.1);
      c.stroke();
      if (id === 'singularity') {
        c.strokeStyle = 'rgba(180, 220, 255, 0.35)';
        c.beginPath();
        c.arc(0, 2 * u, 36 * u, -0.9, 0.9);
        c.stroke();
        c.beginPath();
        c.arc(0, 2 * u, 36 * u, Math.PI - 0.9, Math.PI + 0.9);
        c.stroke();
      }
      c.restore();
    }

    // «Омега» и «Сингулярность»: золотой ореол
    if (id === 'omega' || id === 'singularity') {
      c.save();
      c.globalCompositeOperation = 'lighter';
      c.globalAlpha = (id === 'singularity' ? 0.2 : 0.16) + 0.06 * Math.sin(t * 3);
      c.fillStyle = col.glow;
      c.beginPath();
      c.arc(0, 0, (id === 'singularity' ? 40 : 37) * u, 0, TAU);
      c.fill();
      c.restore();
    }

    // Корпус
    c.shadowColor = col.glow;
    c.shadowBlur = 16 * u;
    var hull = c.createLinearGradient(0, -32 * u, 0, 27 * u);
    hull.addColorStop(0, col.top);
    hull.addColorStop(0.32, col.mid);
    hull.addColorStop(0.68, col.low);
    hull.addColorStop(1, col.deep);
    c.fillStyle = hull;

    c.beginPath();
    if (id === 'scout') {
      c.moveTo(0, -30 * u);
      c.quadraticCurveTo(6 * u, -12 * u, 22 * u, 16 * u);
      c.lineTo(10 * u, 13 * u);
      c.lineTo(0, 23 * u);
      c.lineTo(-10 * u, 13 * u);
      c.lineTo(-22 * u, 16 * u);
      c.quadraticCurveTo(-6 * u, -12 * u, 0, -30 * u);
    } else if (id === 'striker') {
      c.moveTo(0, -31 * u);
      c.lineTo(5 * u, -10 * u);
      c.lineTo(26 * u, 8 * u);
      c.lineTo(25 * u, 20 * u);
      c.lineTo(11 * u, 16 * u);
      c.lineTo(0, 25 * u);
      c.lineTo(-11 * u, 16 * u);
      c.lineTo(-25 * u, 20 * u);
      c.lineTo(-26 * u, 8 * u);
      c.lineTo(-5 * u, -10 * u);
      c.closePath();
    } else if (id === 'warden') {
      c.moveTo(0, -27 * u);
      c.quadraticCurveTo(14 * u, -24 * u, 24 * u, 2 * u);
      c.quadraticCurveTo(27 * u, 14 * u, 20 * u, 23 * u);
      c.lineTo(8 * u, 21 * u);
      c.lineTo(0, 26 * u);
      c.lineTo(-8 * u, 21 * u);
      c.lineTo(-20 * u, 23 * u);
      c.quadraticCurveTo(-27 * u, 14 * u, -24 * u, 2 * u);
      c.quadraticCurveTo(-14 * u, -24 * u, 0, -27 * u);
      c.closePath();
    } else if (id === 'reaper') {
      c.moveTo(0, -33 * u);
      c.lineTo(6 * u, -8 * u);
      c.lineTo(27 * u, 2 * u);
      c.lineTo(24 * u, 11 * u);
      c.lineTo(8 * u, 9 * u);
      c.lineTo(17 * u, 25 * u);
      c.lineTo(5 * u, 19 * u);
      c.lineTo(0, 27 * u);
      c.lineTo(-5 * u, 19 * u);
      c.lineTo(-17 * u, 25 * u);
      c.lineTo(-8 * u, 9 * u);
      c.lineTo(-24 * u, 11 * u);
      c.lineTo(-27 * u, 2 * u);
      c.lineTo(-6 * u, -8 * u);
      c.closePath();
    } else if (id === 'omega') {
      c.moveTo(0, -34 * u);
      c.lineTo(6 * u, -15 * u);
      c.lineTo(13 * u, -12 * u);
      c.lineTo(28 * u, -2 * u);
      c.lineTo(25 * u, 10 * u);
      c.lineTo(13 * u, 11 * u);
      c.lineTo(21 * u, 25 * u);
      c.lineTo(8 * u, 19 * u);
      c.lineTo(0, 28 * u);
      c.lineTo(-8 * u, 19 * u);
      c.lineTo(-21 * u, 25 * u);
      c.lineTo(-13 * u, 11 * u);
      c.lineTo(-25 * u, 10 * u);
      c.lineTo(-28 * u, -2 * u);
      c.lineTo(-13 * u, -12 * u);
      c.lineTo(-6 * u, -15 * u);
      c.closePath();
    } else { // singularity
      c.moveTo(0, -36 * u);
      c.lineTo(5 * u, -16 * u);
      c.lineTo(11 * u, -13 * u);
      c.lineTo(31 * u, -3 * u);
      c.lineTo(29 * u, 9 * u);
      c.lineTo(14 * u, 12 * u);
      c.lineTo(23 * u, 26 * u);
      c.lineTo(8 * u, 20 * u);
      c.lineTo(0, 30 * u);
      c.lineTo(-8 * u, 20 * u);
      c.lineTo(-23 * u, 26 * u);
      c.lineTo(-14 * u, 12 * u);
      c.lineTo(-29 * u, 9 * u);
      c.lineTo(-31 * u, -3 * u);
      c.lineTo(-11 * u, -13 * u);
      c.lineTo(-5 * u, -16 * u);
      c.closePath();
    }
    c.fill();
    c.shadowBlur = 0;
    c.lineWidth = 1.5 * u;
    c.strokeStyle = col.stroke;
    c.stroke();

    // Детали корпуса
    if (id === 'scout') {
      c.fillStyle = col.cockpit;
      c.beginPath();
      c.ellipse(0, -6 * u, 6 * u, 10 * u, 0, 0, TAU);
      c.fill();
      c.fillStyle = col.glass;
      c.beginPath();
      c.ellipse(-1.2 * u, -8.5 * u, 2.3 * u, 3.4 * u, 0, 0, TAU);
      c.fill();
    } else if (id === 'striker') {
      // Пушки на крыльях
      c.strokeStyle = col.stroke;
      c.lineWidth = 2.6 * u;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(-16 * u, 2 * u);
      c.lineTo(-16 * u, -14 * u);
      c.moveTo(16 * u, 2 * u);
      c.lineTo(16 * u, -14 * u);
      c.stroke();
      // Кабина-щель
      c.fillStyle = col.cockpit;
      c.beginPath();
      c.moveTo(0, -18 * u);
      c.lineTo(4.2 * u, -2 * u);
      c.lineTo(0, 4 * u);
      c.lineTo(-4.2 * u, -2 * u);
      c.closePath();
      c.fill();
      c.fillStyle = col.glass;
      c.beginPath();
      c.ellipse(-1 * u, -8 * u, 1.3 * u, 4 * u, 0, 0, TAU);
      c.fill();
    } else if (id === 'warden') {
      // Иллюминатор
      c.fillStyle = col.cockpit;
      c.beginPath();
      c.arc(0, -6 * u, 8 * u, 0, TAU);
      c.fill();
      c.strokeStyle = col.stroke;
      c.lineWidth = 1.6 * u;
      c.stroke();
      c.fillStyle = col.glass;
      c.beginPath();
      c.arc(-2.5 * u, -9 * u, 2.5 * u, 0, TAU);
      c.fill();
      // Бронеплиты
      c.strokeStyle = 'rgba(255, 255, 255, 0.35)';
      c.lineWidth = 1.2 * u;
      c.beginPath();
      c.moveTo(-17 * u, 6 * u);
      c.lineTo(-9 * u, 14 * u);
      c.moveTo(17 * u, 6 * u);
      c.lineTo(9 * u, 14 * u);
      c.stroke();
    } else if (id === 'reaper') {
      // Кабина-ромб
      c.fillStyle = col.cockpit;
      c.beginPath();
      c.moveTo(0, -17 * u);
      c.lineTo(4.5 * u, -5 * u);
      c.lineTo(0, 3 * u);
      c.lineTo(-4.5 * u, -5 * u);
      c.closePath();
      c.fill();
      c.fillStyle = col.glass;
      c.beginPath();
      c.moveTo(0, -13 * u);
      c.lineTo(1.8 * u, -5 * u);
      c.lineTo(0, -1 * u);
      c.lineTo(-1.8 * u, -5 * u);
      c.closePath();
      c.fill();
      // Клинки
      c.strokeStyle = col.accent;
      c.lineWidth = 1.6 * u;
      c.beginPath();
      c.moveTo(-21 * u, 4 * u);
      c.lineTo(-11 * u, 2 * u);
      c.moveTo(21 * u, 4 * u);
      c.lineTo(11 * u, 2 * u);
      c.stroke();
    } else if (id === 'omega') {
      // Кабина-самоцвет
      c.fillStyle = col.cockpit;
      c.beginPath();
      c.ellipse(0, -8 * u, 6 * u, 10 * u, 0, 0, TAU);
      c.fill();
      c.strokeStyle = col.accent;
      c.lineWidth = 1.5 * u;
      c.stroke();
      c.fillStyle = col.glass;
      c.beginPath();
      c.ellipse(-1.5 * u, -12 * u, 2.2 * u, 3.4 * u, 0, 0, TAU);
      c.fill();
      // Гемы на крыльях
      c.fillStyle = col.accent;
      c.beginPath();
      c.arc(-17 * u, 4 * u, 2.2 * u, 0, TAU);
      c.arc(17 * u, 4 * u, 2.2 * u, 0, TAU);
      c.fill();
      // Золотые линии
      c.strokeStyle = 'rgba(255, 250, 220, 0.7)';
      c.lineWidth = 1.2 * u;
      c.beginPath();
      c.moveTo(0, -28 * u);
      c.lineTo(0, -16 * u);
      c.moveTo(-24 * u, 6 * u);
      c.lineTo(-12 * u, 8 * u);
      c.moveTo(24 * u, 6 * u);
      c.lineTo(12 * u, 8 * u);
      c.stroke();
      // Коронные лучи у носа
      c.strokeStyle = col.accent;
      c.lineWidth = 1.6 * u;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(0, -34 * u);
      c.lineTo(0, -40 * u);
      c.moveTo(-5 * u, -31 * u);
      c.lineTo(-8 * u, -36 * u);
      c.moveTo(5 * u, -31 * u);
      c.lineTo(8 * u, -36 * u);
      c.stroke();
    } else {
      // «Сингулярность»: сочетает детали предыдущих корпусов
      c.fillStyle = col.cockpit;
      c.beginPath();
      c.ellipse(0, -8 * u, 6.4 * u, 10.5 * u, 0, 0, TAU);
      c.fill();
      c.strokeStyle = col.accent;
      c.lineWidth = 1.7 * u;
      c.stroke();
      c.fillStyle = col.glass;
      c.beginPath();
      c.ellipse(-1.5 * u, -12 * u, 2.3 * u, 3.6 * u, 0, 0, TAU);
      c.fill();
      // Пушки на крыльях
      c.strokeStyle = col.stroke;
      c.lineWidth = 2.4 * u;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(-22 * u, 2 * u);
      c.lineTo(-22 * u, -14 * u);
      c.moveTo(22 * u, 2 * u);
      c.lineTo(22 * u, -14 * u);
      c.stroke();
      // Гемы на крыльях
      c.fillStyle = col.accent;
      c.beginPath();
      c.arc(-17 * u, 5 * u, 2.4 * u, 0, TAU);
      c.arc(17 * u, 5 * u, 2.4 * u, 0, TAU);
      c.fill();
      // Золотые линии
      c.strokeStyle = 'rgba(255, 250, 220, 0.75)';
      c.lineWidth = 1.2 * u;
      c.beginPath();
      c.moveTo(0, -29 * u);
      c.lineTo(0, -17 * u);
      c.moveTo(-26 * u, 6 * u);
      c.lineTo(-14 * u, 8 * u);
      c.moveTo(26 * u, 6 * u);
      c.lineTo(14 * u, 8 * u);
      c.stroke();
      // Коронные лучи
      c.strokeStyle = col.accent;
      c.lineWidth = 1.7 * u;
      c.beginPath();
      c.moveTo(0, -35 * u);
      c.lineTo(0, -42 * u);
      c.moveTo(-5 * u, -32 * u);
      c.lineTo(-9 * u, -38 * u);
      c.moveTo(5 * u, -32 * u);
      c.lineTo(9 * u, -38 * u);
      c.stroke();
      // Клинки у хвоста
      c.strokeStyle = 'rgba(220, 240, 255, 0.7)';
      c.lineWidth = 1.4 * u;
      c.beginPath();
      c.moveTo(-23 * u, 24 * u);
      c.lineTo(-14 * u, 16 * u);
      c.moveTo(23 * u, 24 * u);
      c.lineTo(14 * u, 16 * u);
      c.stroke();
    }

    // Огни на крыльях
    c.fillStyle = Math.floor(t * 7) % 2 === 0 ? col.accent : 'rgba(255, 255, 255, 0.35)';
    c.beginPath();
    if (id === 'scout') {
      c.arc(-17 * u, 12 * u, 1.5 * u, 0, TAU);
      c.arc(17 * u, 12 * u, 1.5 * u, 0, TAU);
    } else if (id === 'striker') {
      c.arc(-22 * u, 15 * u, 1.6 * u, 0, TAU);
      c.arc(22 * u, 15 * u, 1.6 * u, 0, TAU);
    } else if (id === 'warden') {
      c.arc(-19 * u, 19 * u, 1.6 * u, 0, TAU);
      c.arc(19 * u, 19 * u, 1.6 * u, 0, TAU);
    } else if (id === 'reaper') {
      c.arc(-21 * u, 8 * u, 1.6 * u, 0, TAU);
      c.arc(21 * u, 8 * u, 1.6 * u, 0, TAU);
    } else {
      c.arc(-19 * u, 20 * u, 1.6 * u, 0, TAU);
      c.arc(19 * u, 20 * u, 1.6 * u, 0, TAU);
    }
    c.fill();

    c.restore();
  }

  function drawDroneModel(c, u, t) {
    c.save();
    c.shadowColor = 'rgba(200, 160, 255, 0.9)';
    c.shadowBlur = 12 * u;
    c.fillStyle = '#1a1036';
    c.strokeStyle = '#d9b8ff';
    c.lineWidth = 2 * u;
    c.beginPath();
    c.arc(0, 0, 7 * u, 0, TAU);
    c.fill();
    c.stroke();
    c.shadowBlur = 0;
    c.fillStyle = '#ff7ae0';
    c.beginPath();
    c.arc(0, 0, 2.6 * u, 0, TAU);
    c.fill();
    c.strokeStyle = 'rgba(200, 160, 255, 0.85)';
    c.lineWidth = 1.6 * u;
    c.lineCap = 'round';
    for (var i = 0; i < 3; i++) {
      var a = t * 2.4 + i * TAU / 3;
      c.beginPath();
      c.moveTo(Math.cos(a) * 8.5 * u, Math.sin(a) * 8.5 * u);
      c.lineTo(Math.cos(a) * 13 * u, Math.sin(a) * 13 * u);
      c.stroke();
    }
    c.restore();
  }

  function drawDrone() {
    var def = activeShip();
    var spec = runDroneSpec();
    if (!spec || state === 'dead') return;
    var count = spec.count;
    var bob = state === 'menu' ? Math.sin(worldTime * 2.2) * 4 * U : 0;
    for (var i = 0; i < count; i++) {
      var p = getDronePos(i);
      ctx.save();
      ctx.translate(p.x, p.y + bob);
      drawDroneModel(ctx, U, worldTime + i * 1.7);
      ctx.restore();
    }
  }

  function drawWarpAura() {
    if (!game.warp || state === 'dead') return;
    var intensity = Math.pow(Math.sin(Math.PI * clamp(game.warp.t / game.warp.duration, 0, 1)), 1.1);
    if (intensity < 0.02) return;
    var s = game.ship;
    var flick = 0.78 + 0.22 * Math.sin(worldTime * 46);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // Аура вокруг корабля
    var aura = ctx.createRadialGradient(s.x, s.y, s.w * 0.2, s.x, s.y, s.w * 2.4);
    aura.addColorStop(0, 'rgba(190, 235, 255, ' + (0.42 * intensity * flick) + ')');
    aura.addColorStop(0.5, 'rgba(90, 150, 255, ' + (0.15 * intensity * flick) + ')');
    aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.w * 2.4, 0, TAU);
    ctx.fill();

    // Длинный факел двигателя вниз — корабль уходит вверх
    var flameLen = s.h * (1.2 + 3.0 * intensity) * flick;
    var y0 = s.y + s.h * 0.28;
    var fg = ctx.createLinearGradient(0, y0, 0, y0 + flameLen);
    fg.addColorStop(0, 'rgba(215, 245, 255, ' + (0.8 * intensity) + ')');
    fg.addColorStop(0.3, 'rgba(100, 180, 255, ' + (0.5 * intensity) + ')');
    fg.addColorStop(1, 'rgba(40, 70, 220, 0)');
    ctx.fillStyle = fg;
    var w = s.w * (0.32 + 0.28 * intensity) * flick;
    ctx.beginPath();
    ctx.moveTo(s.x - w, y0);
    ctx.lineTo(s.x + w, y0);
    ctx.quadraticCurveTo(s.x + w * 0.35, y0 + flameLen * 0.75, s.x, y0 + flameLen);
    ctx.quadraticCurveTo(s.x - w * 0.35, y0 + flameLen * 0.75, s.x - w, y0);
    ctx.closePath();
    ctx.fill();

    // Вертикальные лучи вверх от носа — корабль пронзает пространство
    for (var i = -1; i <= 1; i++) {
      var rx = s.x + i * s.w * 0.34;
      var len = H * (0.08 + 0.36 * intensity) * (i === 0 ? 1 : 0.55);
      var lg = ctx.createLinearGradient(0, s.y - s.h * 0.45, 0, s.y - s.h * 0.45 - len);
      lg.addColorStop(0, 'rgba(200, 240, 255, ' + (0.4 * intensity) + ')');
      lg.addColorStop(1, 'rgba(90, 140, 255, 0)');
      ctx.strokeStyle = lg;
      ctx.lineWidth = (1.2 + (i === 0 ? 0.8 : 0)) * U;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(rx, s.y - s.h * 0.45);
      ctx.lineTo(rx, s.y - s.h * 0.45 - len);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawShip() {
    if (state === 'dead') return;

    var s = game.ship;
    var isMenu = state === 'menu';
    var bob = isMenu ? Math.sin(worldTime * 2.2) * 4 * U : 0;
    var alpha = !isMenu && game.invuln > 0 ? 0.55 + 0.35 * Math.sin(worldTime * 22) : 1;
    var warpK = game.warp ? clamp(game.warp.t / game.warp.duration, 0, 1) : 0;
    var warpScale = 1 + 0.07 * Math.sin(Math.PI * warpK);

    ctx.save();
    ctx.globalAlpha = Math.max(0.15, alpha);
    ctx.translate(s.x, s.y + bob);
    ctx.rotate(s.tilt * 0.22);
    ctx.scale(warpScale, warpScale);
    drawShipModel(ctx, activeShip(), U, worldTime);
    ctx.restore();

    // кольцо неуязвимости
    if (!isMenu && game.invuln > 0) {
      ctx.save();
      ctx.globalAlpha = 0.35 + 0.25 * Math.sin(worldTime * 9);
      ctx.strokeStyle = 'rgba(130, 245, 255, 0.9)';
      ctx.lineWidth = 2 * U;
      ctx.setLineDash([7 * U, 6 * U]);
      ctx.lineDashOffset = -worldTime * 40 * U;
      ctx.beginPath();
      ctx.arc(s.x, s.y + bob, s.w * 0.95, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }

    // «Страж»: индикатор автоматического щита вокруг корабля.
    // Полное кольцо — щит готов; дуга растёт по мере перезарядки.
    var autoMax = activeShip().autoShield || 0;
    if (!isMenu && autoMax) {
      var ready = game.autoShieldCD <= 0;
      var charge = ready ? 1 : clamp(1 - game.autoShieldCD / autoMax, 0, 1);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = ready
        ? 'rgba(130, 255, 228, ' + (0.5 + 0.22 * Math.sin(worldTime * 5)) + ')'
        : 'rgba(110, 230, 210, 0.30)';
      ctx.lineWidth = 2 * U;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(s.x, s.y + bob, s.w * 1.08, -Math.PI / 2, -Math.PI / 2 + TAU * charge);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawRings() {
    if (!game.rings.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < game.rings.length; i++) {
      var r = game.rings[i];
      var lifeK = Math.max(0, r.life / r.maxLife);
      var k = 1 - lifeK;
      var ease = 1 - Math.pow(1 - k, 3);
      var radius = r.r + (r.rMax - r.r) * ease;
      ctx.globalAlpha = lifeK * 0.8;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = Math.max(0.6, r.width * (1 - k * 0.75));
      ctx.beginPath();
      ctx.arc(r.x, r.y, radius, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawParticles() {
    if (!game.particles.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';

    for (var i = 0; i < game.particles.length; i++) {
      var p = game.particles[i];
      var k = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = Math.min(1, k * 1.2);
      if (p.spark) {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(0.6, p.size * k);
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.035, p.y - p.vy * 0.035);
        ctx.stroke();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(0.4, p.size * (0.35 + 0.65 * k)), 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawFloaters() {
    if (!game.floaters.length) return;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (var i = 0; i < game.floaters.length; i++) {
      var f = game.floaters[i];
      var k = Math.max(0, f.life / f.maxLife);
      ctx.globalAlpha = Math.min(1, k * 1.7);
      ctx.font = '800 ' + f.size + 'px "Segoe UI", system-ui, Arial, sans-serif';
      ctx.lineWidth = Math.max(3, f.size * 0.2);
      ctx.strokeStyle = 'rgba(4, 4, 16, 0.65)';
      ctx.strokeText(f.text, f.x, f.y - (1 - k) * 34);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y - (1 - k) * 34);
    }
    ctx.restore();
  }

  /* ======================================================================
   * Главный цикл
   * ==================================================================== */

  function loop(ts) {
    requestAnimationFrame(loop);

    if (!loopLast) loopLast = ts;
    var dt = (ts - loopLast) / 1000;
    loopLast = ts;
    if (!(dt > 0)) dt = 0;
    if (dt > 0.05) dt = 0.05;

    if (state !== 'paused' && state !== 'draft') {
      worldTime += dt;
      updateStars(dt);
      updateBackground(dt);

      if (game.shake > 0) {
        game.shake *= Math.exp(-6.5 * dt);
        if (game.shake < 0.05) game.shake = 0;
      }
      if (game.flash > 0) {
        game.flash -= dt * 1.9;
        if (game.flash < 0) game.flash = 0;
      }
    }

    if (state === 'playing') updatePlaying(dt);
    else if (state === 'dead') updateFx(dt);
    else if (state === 'menu') updateMenu(dt);

    // Музыка: фоновый трек или боевая тема (в бою с боссом), с плавной сменой.
    Music.update(dt);

    render();
  }

  /* ======================================================================
   * Отладочный доступ (?debug=1) — для проверки рекламных сценариев
   * ==================================================================== */

  function installDebug() {
    if (!/[?&]debug=1(?:&|$)/.test(window.location.search)) return;

    window.__msDebug = {
      info: function () {
        return {
          state: state,
          language: I18N.getLanguage(),
          languageManual: languageManual,
          sdkLanguage: Platform && typeof Platform.getLanguage === 'function' ? Platform.getLanguage() : 'ru',
          overVisible: overVisible,
          adPending: adPending,
          time: game.time,
          tutorial: { active: vkTutorial.active, step: vkTutorial.step },
          score: game.score,
          best: best,
          bestSector: bestSector,
          sector: game.sector,
          bossesDefeated: game.bossesDefeated,
          relics: JSON.parse(JSON.stringify(game.relics || {})),
          relicChoices: game.relicChoices.slice(),
          anomalies: activeAnomalies().map(function (a) { return a.id; }),
          hazardList: game.hazardList.slice(),
          firstRaiderPlan: JSON.parse(JSON.stringify(game.firstRaiderPlan || [])),
          raiderRareTimer: game.raiderRareTimer,
          anomalyMods: anomalyMods(),
          shieldCost: shieldNeed(),
          droneSpec: runDroneSpec(),
          droneShots: game.droneShots.slice(),
          raiderAttacks: JSON.parse(JSON.stringify(game.raiderAttacks)),
          fireInterval: effectiveFireInterval(),
          comboWindow: CFG.comboWindow + 0.5 * relicLevel('resonance'),
          invuln: game.invuln,
          energy: game.energy,
          relicFactors: {
            fireRate: relicFireRateFactor(), damage: relicDamageFactor(), buff: relicRewardFactor(), harvest: relicHarvestFactor()
          },
          dashCD: game.dashCD, dashTime: game.dashTime, droneRest: game.droneRest, overdriveTimer: game.overdriveTimer,
          retaliateTimer: game.retaliateTimer, blackhole: !!game.blackhole, polarityHeavy: game.polarityHeavy,
          syncCharge: game.syncCharge, markTimer: game.markTimer, mirages: game.mirages.length, trails: game.trails.length,
          echoWaves: game.echoWaves.length,
          lab: {
            day: lab.day,
            claimed: lab.claimed,
            rewardMode: lab.rewardMode,
            adPending: labAdPending,
            resetReady: lab.resetReady,
            streak: lab.streak,
            dailyStars: lab.dailyStars,
            warpTokens: lab.warpTokens,
            lastDeathSector: lab.lastDeathSector,
            hasLastDeath: lab.hasLastDeath,
            rewardPending: lab.rewardPending,
            doneToday: labDoneToday(),
            tasks: labTasksToday().map(function (t) { return { id: t.id, key: t.key, target: t.target }; }),
            counters: JSON.parse(JSON.stringify(lab.counters)),
            masteryTotal: labMasteryTotal(),
            shipBest: JSON.parse(JSON.stringify(lab.shipBest))
          },
          bossActive: !!game.boss,
          bossShield: !!(game.boss && game.boss.intro > 0 &&
            ((game.boss.introTotal || BOSS_INTRO_TIME) - game.boss.intro) >= (game.boss.enterTime || BOSS_ENTER_TIME)),
          bossBarVisible: !!(el.bossBar && !el.bossBar.classList.contains('hidden')),
          bossWarning: (function () {
            var w = bossWarningInfo();
            if (!w) return null;
            return {
              phase: w.phase, target: w.def ? w.def.name : null,
              elapsed: Math.round(w.elapsed * 100) / 100,
              remaining: Math.round(Math.max(0, w.lead - w.elapsed) * 100) / 100
            };
          })(),
          bossDrones: game.boss && game.boss.drones ? game.boss.drones.length : 0,
          boss: game.boss ? {
            id: game.boss.id,
            name: game.boss.name,
            hp: game.boss.hp,
            maxHp: game.boss.maxHp,
            cycle: game.boss.cycle,
            baseHp: game.boss.baseHp,
            intro: game.boss.intro,
            x: game.boss.x,
            y: game.boss.y
          } : null,
          bossShots: game.bossShots.length,
          bossLaser: game.boss && game.boss.laser ? game.boss.laser.phase : null,
          asteroids: game.asteroids.length,
          decor: game.decor.length,
          decorSpawnFrequency: DECOR_SPAWN_FREQUENCY,
          decorTimer: game.decorTimer,
          bullets: game.bullets.length,
          crystals: game.crystals.length,
          powerups: game.powerups.length,
          wave: game.wave,
          difficulty: difficultyProfile(game.time),
          crystalDrop: crystalDropProfile(currentBossCycle()),
          effects: {
            triple: game.effects.triple,
            beam: game.effects.beam,
            score: game.effects.score,
            slow: game.effects.slow,
            magnet: game.effects.magnet
          },
          announcement: game.announcements.length ? game.announcements[0].text : null,
          announcements: game.announcements.map(function (a) { return a.text; }),
          bgTheme: game.bgTheme,
          bgName: (BG_THEMES[game.bgTheme] || BG_THEMES[0]).name,
          bgCount: BG_THEMES.length,
          bgFlow: Math.round(game.bgFlow * 100) / 100,
          warp: game.warp ? {
            t: game.warp.t,
            duration: game.warp.duration,
            target: game.warp.target,
            switched: game.warp.switched
          } : null,
          ship: activeShip().id,
          shipIndex: game.shipIndex,
          unlocked: unlockedShips.slice(),
          god: !!game.god,
          allShips: allShipsUnlocked(),
          cloud: {
            loaded: cloud.loaded,
            available: cloud.available,
            authorized: cloud.authorized,
            pending: cloud.pending,
            lastLoad: cloud.lastLoad,
            lastSave: cloud.lastSave
          },
          rewardVisible: rewardVisible,
          rewardQueue: rewardQueue.length,
          shieldNeed: shieldNeed(),
          moveSpeed: activeShip().moveSpeed || 1,
          scoreMult: activeShip().scoreMult || 1,
          buffMult: activeShip().buffMult || 1,
          fireInterval: effectiveFireInterval(),
          music: Music.info(),
          sound: {
            sfxEnabled: soundEnabled,
            musicEnabled: musicEnabled,
            sfxActive: sfxActive(),
            musicActive: musicActive(),
            sfxMutedByPlatform: sdkSfxMuted,
            musicMutedByPlatform: sdkMusicMuted,
            platform: Platform && typeof Platform.getSoundState === 'function' ? Platform.getSoundState() : null,
            musicVolume: musicVolume,
            sfxVolume: sfxVolume,
            musicOnKey: (function () { try { return localStorage.getItem(MUSIC_ON_KEY); } catch (err) { return null; } })()
          },
          shotStyle: shipShot(activeShip()).style,
          shotCount: shipShot(activeShip()).count,
          shotTripleCount: shipShot(activeShip()).tripleCount,
          shotDamage: shipShot(activeShip()).damage,
          autoShieldCD: game.autoShieldCD,
          autoShieldMax: activeShip().autoShield || 0,
          drones: activeShip().drone ? (activeShip().droneCount || 1) : 0,
          droneDamage: activeShip().droneDamage || 1,
          droneInterval: activeShip().drone ? (activeShip().droneInterval || 0.32) : 0,
          droneShots: game.droneShots.slice(),
          energy: game.energy,
          reviveUsed: game.reviveUsed,
          invuln: game.invuln,
          shipX: game.ship.x,
          shipY: game.ship.y,
          shipMinY: shipMinY(),
          shipMaxY: shipMaxY(),
          rating: {
            source: ratingSource,
            loading: ratingLoading,
            remoteFailed: ratingRemoteFailed,
            onlineAvailable: !!(Platform && Platform.available === true),
            finalized: runRatingFinalized,
            lastSubmit: ratingLastSubmit,
            auth: {
              known: ratingAuth.known,
              authorized: ratingAuth.authorized,
              authAvailable: ratingAuth.authAvailable,
              busy: ratingAuth.busy
            },
            pendingScore: ratingPendingScore,
            localCount: localRatings.length,
            top5: ratingEntries(5),
            top20: ratingEntries(RATING_MAX)
          },
          pauseReasons: Array.from(pausedReasons),
          inputMode: input.mode,
          windowFocused: windowFocused,
          pageHidden: !!document.hidden,
          pauseVisible: !el.pause.classList.contains('hidden'),
          adCountdownActive: adCountdownActive,
          adCountdownExpired: adCountdownExpired,
          adCountdownShown: adCountdownShown,
          adCountdownKind: adCountdownKind,
          adCountdownVisible: !!(el.adCountdown && !el.adCountdown.classList.contains('hidden')),
          overBusy: !el.overBusy.classList.contains('hidden')
        };
      },
      bulletsInfo: function () {
        return game.bullets.map(function (b) {
          return {
            x: b.x, y: b.y, vx: b.vx, vy: b.vy,
            drone: !!b.drone,
            droneIndex: b.droneIndex == null ? null : b.droneIndex,
            style: b.style || null,
            damage: b.damage || 1,
            salvo: b.salvo || 0,
            r: b.r || 0,
            pierce: b.pierce || 0,
            delay: b.delay || 0
          };
        });
      },
      fireOnce: function () {
        fire();
        return game.salvoId;
      },
      resetAutoShield: function () {
        game.autoShieldCD = 0;
        updateHud(true);
      },
      setScore: function (n) {
        game.score = Math.max(0, Math.floor(Number(n) || 0));
        checkShipUnlocks();
        updateHud(true);
      },
      forceWave: function (n) {
        n = clamp(Math.floor(Number(n) || 1), 1, 9999);
        game.wave = n;
        game.time = (n - 1) * CFG.waveSeconds;
        checkShipUnlocks();
        updateHud(true);
      },
      // Тестовые помощники для боссов: сразу вызвать босса и/или победить его.
      forceBoss: function (index, cycle) {
        index = clamp(Math.floor(Number(index) || 0), 0, BOSSES.length - 1);
        cycle = clamp(Math.floor(Number(cycle) || 0), 0, 999);
        if (state !== 'playing') return false;
        var total = cycle * BOSSES.length + index;
        game.boss = null;
        game.bossShots.length = 0;
        game.bossesDefeated = total;
        game.sector = total;
        game.wave = (total + 1) * CFG.sectorWaves;
        game.time = game.wave * CFG.waveSeconds;
        startBoss(index, true);
        updateHud(true);
        return true;
      },
      forceBossDefeat: function () {
        if (!game.boss) return false;
        onBossDefeated();
        return true;
      },
      forceSector: function (n) {
        n = clamp(Math.floor(Number(n) || 0), 0, 999);
        onSectorReached(n);
        return game.sector;
      },
      openRelicDraft: function () { return openRelicDraft(); },
      chooseRelic: function (id) { return chooseRelic(id); },
      setRelic: function (id, level) {
        var found = LAB_RELICS.filter(function (r) { return r.id === id; })[0];
        if (!found) return false;
        game.relics[id] = clamp(Math.floor(Number(level) || 0), 0, found.max);
        labHudKey = '';
        updateHud(true);
        return true;
      },
      anomalyAt: function (sector) {
        return activeAnomalies(sector).map(function (a) { return a.id; });
      },
      upgradeCatalog: function () {
        return LAB_RELICS.map(function (r) { return { id: r.id, ship: r.ship, max: r.max, title: r.title, desc: r.desc }; });
      },
      setHazardAt: function (sector, id) {
        if (!LAB_HAZARDS.filter(function (h) { return h.id === id; }).length) return false;
        sector = Math.max(0, Math.floor(Number(sector) || 0));
        while (game.hazardList.length <= sector) game.hazardList.push('storm');
        game.hazardList[sector] = id;
        labHudKey = '';
        updateHud(true);
        return true;
      },
      asteroidKinds: function () {
        var out = {};
        for (var i = 0; i < game.asteroids.length; i++) { var k = game.asteroids[i].kind || 'meteor'; out[k] = (out[k] || 0) + 1; }
        return out;
      },
      asteroidDetails: function () {
        return game.asteroids.map(function (a) {
          return { kind: a.kind || 'meteor', variant: a.variant == null ? null : a.variant, x: Math.round(a.x), y: Math.round(a.y), vx: Math.round(a.vx || 0), vy: Math.round(a.vy || 0), r: Math.round(a.r || 0), tier: a.tier, maxHp: a.maxHp, hp: a.hp, sharpIce: !!a.sharpIce, roundComet: !!a.roundComet, shotTimer: a.shotTimer == null ? null : Math.round(a.shotTimer * 100) / 100, rot: a.rot ? Math.round(a.rot * 100) / 100 : 0, bank: a.bank ? Math.round(a.bank * 100) / 100 : 0, throttle: a.throttle ? Math.round(a.throttle * 100) / 100 : 0, recoil: a.recoil ? Math.round(a.recoil * 100) / 100 : 0 };
        });
      },
      spawnRaiderTest: function (kind) {
        game.asteroids.length = 0;
        game.bossShots.length = 0;
        if (kind === 'raider') spawnRaiderWedge(false, false);
        else if (kind === 'dread') spawnRaiderDread(80, false);
        else spawnRaiderSnake(3, 10);
        game.raiderAttacks = { scout: 0, raider: 0, dread: 0 };
        return window.__msDebug.asteroidDetails();
      },
      runFirstRaiderPlan: function (atTime) {
        game.time = Math.max(0, Number(atTime) || 40);
        updateRaiderScheduler(0);
        return window.__msDebug.asteroidDetails();
      },
      testRaiderWaveCap: function () {
        game.asteroids.length = 0;
        for (var twi = 0; twi < 30; twi++) spawnRaiderWave();
        return window.__msDebug.asteroidDetails();
      },
      shatterCometTest: function (sizeMode) {
        game.asteroids.length = 0; game.bossShots.length = 0;
        var rr = (sizeMode === 'small' ? 14 : 24) * U;
        var cc = makeAsteroid(W * 0.5, H * 0.32, 0, W * 0.07, H * 0.36, rr);
        cc.kind = 'comet'; cc.noSplit = true; cc.spin = 0; cc.rot = 0; cc.hp = 1; cc.maxHp = 1; cc.roundComet = true; cc.trailTimer = 0;
        game.asteroids.push(cc);
        killAsteroid(cc, false);
        return window.__msDebug.asteroidDetails();
      },
      probeRareRaiders: function (tries) {
        var savedSector = game.sector, savedTime = game.time, savedTimer = game.raiderRareTimer, savedHazard = game.hazardList[0];
        game.sector = 2; game.hazardList[2] = 'storm'; game.time = 80;
        var found = null;
        tries = Math.max(1, Math.min(20000, Number(tries) || 2000));
        for (var pri = 0; pri < tries && !found; pri++) {
          game.asteroids.length = 0; game.raiderRareTimer = 0;
          updateRaiderScheduler(0.016);
          var kd = window.__msDebug.asteroidKinds();
          if (kd.fighter) found = window.__msDebug.asteroidDetails()[0];
        }
        game.asteroids.length = 0; game.sector = savedSector; game.time = savedTime; game.raiderRareTimer = savedTimer; game.hazardList[savedSector] = savedHazard; labHudKey = ''; updateHud(true);
        return found;
      },
      shipStats: function () {
        return SHIPS.map(function (s) {
          return {
            id: s.id, moveSpeed: s.moveSpeed, fireRate: s.fireRate, shieldCost: s.shieldCost,
            autoShield: s.autoShield || 0, drone: !!s.drone, droneDamage: s.droneDamage || 0,
            droneInterval: s.droneInterval || 0, shotDamage: s.shot.damage, shotCount: s.shot.count
          };
        });
      },
      startGoals: function () { openGoalsScreen(); return state; },
      dash: function () { return triggerDash(); },
      shieldNow: function () { useShield(); return game.energy === 0; },
      autoShieldNow: function () { if (!(activeShip().autoShield > 0)) return false; triggerAutoShield(null); return true; },
      capsule: function (type) { if (POWERUP_ORDER.indexOf(type) < 0) type = 'triple'; activatePowerup(type, true); return game.capsuleCounter; },
      seedHazardSamples: function (id, tries) {
        if (!LAB_HAZARDS.filter(function (h) { return h.id === id; }).length) return null;
        game.hazardList[game.sector] = id; game.asteroids.length = 0;
        tries = Math.max(1, Math.min(200, Number(tries) || 50));
        for (var hsi = 0; hsi < tries; hsi++) spawnAsteroid();
        labHudKey = '';
        updateHud(true);
        return window.__msDebug.asteroidKinds();
      },
      trackLab: function (key, amount, mode) { labTrack(key, amount, mode); return JSON.parse(JSON.stringify(lab.counters)); },
      dismissReward: function () { return dismissDailyReward(); },
      dailyCatalog: function () { return LAB_DAILY_POOL.concat([LAB_DAILY_BOSS]).map(function (t) { return { id: t.id, key: t.key, target: t.target, title: t.title }; }); },
      warpStart: function () { return startLabWarpRun(); },
      reloadLab: function () { lab = loadLab(); ensureLabDay(); refreshLabMenu(); renderGoalsScreen(); updateHud(true); return true; },
      bossInfo: function () {
        return {
          active: !!game.boss,
          sector: game.sector,
          bossesDefeated: game.bossesDefeated,
          cycle: Math.floor(game.bossesDefeated / BOSSES.length),
          boss: game.boss ? {
            id: game.boss.id, name: game.boss.name, hp: game.boss.hp, maxHp: game.boss.maxHp,
            cycle: game.boss.cycle, baseHp: game.boss.baseHp,
            intro: game.boss.intro, x: game.boss.x, y: game.boss.y
          } : null,
          laser: game.boss && game.boss.laser ? {
            phase: game.boss.laser.phase, x: game.boss.laser.x, t: game.boss.laser.t
          } : null,
          drones: game.boss && game.boss.drones ? game.boss.drones.map(function (d) {
            return { x: d.x, y: d.y, angle: d.angle, cooldown: d.cooldown, fireFlash: d.fireFlash };
          }) : [],
          shots: game.bossShots.map(function (s) {
            return { x: s.x, y: s.y, shape: s.shape, r: s.r, vx: s.vx, vy: s.vy, homing: s.homing, source: s.source || 'boss' };
          })
        };
      },
      dismissShipReward: function () { clearShipRewards(); },
      unlockAllShips: function () {
        for (var si = 0; si < SHIPS.length; si++) {
          if (unlockedShips.indexOf(SHIPS[si].id) === -1) unlockedShips.push(SHIPS[si].id);
        }
        saveUnlockedShips();
        refreshShipCards();
        updateHud(true);
      },
      selectShip: function (index) { chooseShip(Number(index)); },
      setBgTheme: function (index) {
        index = clamp(Math.floor(Number(index) || 0), 0, BG_THEMES.length - 1);
        game.bgManual = true;
        game.warp = null;
        game.bgTheme = index;
        game.bgGrad = null;
        game.bgFlow = 0;
      },
      warpTo: function (index) {
        index = clamp(Math.floor(Number(index) || 0), 0, BG_THEMES.length - 1);
        if (index === game.bgTheme) return;
        game.bgManual = true;
        game.warp = null;
        startBgWarp(index);
      },
      setBgAuto: function () { game.bgManual = false; },
      clearBullets: function () { game.bullets.length = 0; },
      clearAsteroids: function () { game.asteroids.length = 0; },
      clearDecor: function () { game.decor.length = 0; },
      // Для тестов/скриншотов: принудительно поставить фоновый объект.
      forceDecor: function (kind, x, y, variant) {
        var d = spawnDecor(kind, { force: true, x: x, y: y, variant: variant });
        if (!d) return null;
        updateHud(true);
        return { kind: d.kind, variant: d.variant, x: d.x, y: d.y, r: d.r, vy: d.vy };
      },
      decorInfo: function () {
        return game.decor.map(function (d) {
          return { kind: d.kind, variant: d.variant, x: d.x, y: d.y, vx: d.vx, vy: d.vy, r: d.r, rot: d.rot, alpha: d.alpha, hasSprite: !!d.sprite };
        });
      },
      clearPowerups: function () { game.powerups.length = 0; },
      clearAnnouncements: function () { game.announcements.length = 0; },
      clearFloaters: function () { game.floaters.length = 0; },
      // Локальный показ-съёмка: вернуть меню и сменить язык без рекламных экранов.
      showcaseGoMenu: function () {
        if (state !== 'menu') goMenu();
        return state;
      },
      showcaseSetLanguage: function (lang) {
        return setGameLanguage(lang, { manual: true, persist: true });
      },
      // Сбросить музыкальный кроссфейд между RU-боссом и новым EN-забегом,
      // чтобы английская волна началась сразу с фоновой темы, как и русская.
      showcaseResetMusic: function () {
        Music.entry = null;
        Music._entryBoss = null;
        Music._bossWas = false;
        Music.exitHold = 0;
        if (Music.bossEl) {
          try {
            Music.bossEl.pause();
            Music.bossEl.currentTime = 0;
            Music.bossEl.volume = 0;
          } catch (err) { /* ignore */ }
        }
        Music.bossId = '';
        Music.volBoss = 0;
        if (Music.ambientEl) {
          try {
            Music.ambientEl.pause();
            Music.ambientEl.currentTime = 0;
            Music.ambientEl.volume = 0;
          } catch (err) { /* ignore */ }
        }
        Music.ambientId = '';
        Music.volAmbient = 0;
        for (var mi = 0; mi < Music.oldEls.length; mi++) {
          try { Music.oldEls[mi].el.pause(); } catch (err) { /* ignore */ }
        }
        Music.oldEls.length = 0;
        return true;
      },
      // Локальный показ-съёмка: выбрать фоновую тему независимо от сектора.
      showcaseUseAmbient: function (id) {
        Music.forcedAmbientId = (id && Music._track(id)) ? id : '';
        return Music.forcedAmbientId;
      },
      // Плавное затухание всего игрового звука (музыка + SFX) на границах
      // языковых блоков. 1 — обычная громкость, 0 — тишина.
      showcaseSetAudioGain: function (value) {
        var gain = clamp(Number(value) || 0, 0, 1);
        Music.outputGain = gain;
        Sound.outputGain = gain;
        Sound._applyGain();
        return gain;
      },
      // Крупный спрайт корабля для локальной карусели (не используется в игре).
      shipArt: function (index, width) {
        index = clamp(Math.floor(Number(index) || 0), 0, SHIPS.length - 1);
        var def = SHIPS[index];
        var cssW = clamp(Math.floor(Number(width) || 640), 220, 960);
        var cssH = Math.round(cssW * 140 / 220);
        var dpr = Math.min(window.devicePixelRatio || 1, 2);
        var art = document.createElement('canvas');
        art.width = Math.round(cssW * dpr);
        art.height = Math.round(cssH * dpr);
        var c = art.getContext('2d');
        if (!c) return '';
        c.setTransform(dpr, 0, 0, dpr, 0, 0);
        c.clearRect(0, 0, cssW, cssH);
        c.save();
        c.translate(cssW / 2, cssH / 2 + 8 * cssW / 220);
        c.scale(cssW / 220, cssW / 220);
        drawShipModel(c, def, 1.5, 1.25);
        if (def.drone) {
          var droneCount = def.droneCount || 1;
          for (var dk = 0; dk < droneCount; dk++) {
            c.save();
            c.translate(dk === 0 ? 58 : -58, dk === 0 ? -30 : -18);
            drawDroneModel(c, 1.1, 1.25 + dk * 0.7);
            c.restore();
          }
        }
        c.restore();
        return art.toDataURL('image/png');
      },
      setSpawnPaused: function (v) { game.spawnPaused = !!v; },
      grantPowerup: function (type) { activatePowerup(type); },
      setEffect: function (type, seconds) {
        if (!(type in game.effects)) return;
        game.effects[type] = Math.max(0, Number(seconds) || 0);
        if (type === 'beam') {
          game.beamTickTimer = 0;
          if (game.effects.beam <= 0) Sound.beamOff();
        }
        updateHud(true);
      },
      spawnAsteroidAt: function (x, y, tier, vy) {
        tier = clamp(tier || 0, 0, 2);
        var r = TIER_RADIUS[tier] * U;
        var a = makeAsteroid(clamp(x, r, Math.max(r, W - r)), y, tier, 0, vy == null ? 0 : vy, r);
        game.asteroids.push(a);
      },
      spawnCrystalAt: function (x, y) { spawnCrystal(x, y); },
      spawnPowerupAt: function (x, y, type) { spawnPowerupCapsule(x, y, type || 'triple'); },
      resetCombo: function () { game.combo = 0; game.comboTimer = 0; updateHud(true); },
      targets: function () {
        return game.asteroids
          .filter(function (a) { return !a.decor; })
          .map(function (a) { return { x: a.x, y: a.y, r: a.r, tier: a.tier, vy: a.vy }; });
      },
      forceInvuln: function (seconds) { game.invuln = Math.max(game.invuln, seconds || 0); },
      clearInvuln: function () { game.invuln = 0; },
      setGod: function (v) { game.god = !!v; updateHud(true); },
      clearRating: function () {
        localRatings = [];
        onlineRatings = null;
        ratingSource = 'local';
        ratingRemoteFailed = true;
        saveLocalRatings();
        renderRating();
      },
      finalizeRating: function () { finalizeRunRating(); return runRatingFinalized; },
      setReviveUsed: function (v) { game.reviveUsed = !!v; },
      forceTime: function (t) { game.time = t; },
      difficultyAt: function (t) { return difficultyProfile(t); },
      crystalDropAt: function (cycle) { return crystalDropProfile(cycle); },
      forceEnergy: function (n) { game.energy = clamp(n, 0, CFG.shieldCost); updateHud(true); },
      forceDie: function () { if (state === 'playing') die(); },
      start: function () { if (state === 'menu') startRun(); },
      resetAdCooldown: function () {
        lastFullscreenAt = -1e9;
        lastFullscreenAttemptAt = -1e9;
      },
      platform: Platform
    };
  }

  /* ======================================================================
   * Запуск
   * ==================================================================== */

  function initRaiderLab() {
    document.title = 'Полигон рейдеров — Метеорный шторм';
    lab.rewardPending = false;
    saveLab();
    var labInvulnerable = true;
    function armLabRun(restart) {
      if (restart) startRun();
      game.raiderLab = true;
      game.god = labInvulnerable;
      game.spawnPaused = true;
      game.firstRaiderPlan.length = 0;
      game.raiderRareTimer = 1e9;
      game.bossShots.length = 0;
      game.bullets.length = 0;
      labHudKey = '';
      updateHud(true);
    }
    armLabRun(true);
    if (el.hud) el.hud.classList.add('raider-lab-hud');
    var bar = document.createElement('div');
    bar.id = 'raider-lab-bar';
    bar.className = 'raider-lab-bar';
    bar.innerHTML = '<div class="raider-lab-title"><span>ПОЛИГОН РЕЙДЕРОВ</span><small>Нос каждого корпуса следует по вектору скорости. Игрок не стреляет, урона нет.</small></div>'
      + '<div class="raider-lab-actions">'
      + '<button type="button" data-lab-raider="scout"><b>1 · РАЗВЕДЧИКИ</b><small>змейка · одиночный импульс</small></button>'
      + '<button type="button" data-lab-raider="raider"><b>2 · КОРСАРЫ</b><small>V-клин · зигзаг · веер ×3</small></button>'
      + '<button type="button" data-lab-raider="dread"><b>3 · ФЛАГМАН</b><small>S-зигзаг · круговой барраж</small></button>'
      + '<button type="button" data-lab-raider="clear" class="clear"><b>ОЧИСТИТЬ</b><small>убрать корабли</small></button>'
      + '</div><div class="raider-lab-toggles">'
      + '<button type="button" id="raider-lab-invuln" class="lab-invuln is-on" aria-pressed="true"><b>НЕУЯЗВИМОСТЬ: ВКЛ</b><small>клавиша I — переключить даже в бою</small></button>'
      + '<div class="lab-fleet" role="group" aria-label="Выбор корабля игрока"><span>МОЙ КОРАБЛЬ:</span>'
      + SHIPS.map(function (s, idx) { return '<button type="button" data-lab-ship="' + idx + '"' + (idx === game.shipIndex ? ' class="is-active"' : '') + '>' + s.name + '</button>'; }).join('')
      + '</div></div><div class="raider-lab-status" id="raider-lab-status">Приготовься…</div>';
    document.getElementById('app').appendChild(bar);
    var invBtn = document.getElementById('raider-lab-invuln');
    function renderLabToggles() {
      if (invBtn) {
        invBtn.classList.toggle('is-on', labInvulnerable);
        invBtn.classList.toggle('is-off', !labInvulnerable);
        invBtn.setAttribute('aria-pressed', labInvulnerable ? 'true' : 'false');
        invBtn.innerHTML = '<b>НЕУЯЗВИМОСТЬ: ' + (labInvulnerable ? 'ВКЛ' : 'ВЫКЛ') + '</b><small>' + (labInvulnerable ? 'выключить — клавиша I или нажми здесь' : 'включить и вернуться в игру — клавиша I или нажми здесь') + '</small>';
      }
      var shipBtns = bar.querySelectorAll('[data-lab-ship]');
      for (var si = 0; si < shipBtns.length; si++) shipBtns[si].classList.toggle('is-active', Number(shipBtns[si].getAttribute('data-lab-ship')) === game.shipIndex);
    }
    function toggleLabInvulnerability() {
      labInvulnerable = !labInvulnerable;
      if (labInvulnerable && state !== 'playing') armLabRun(true);
      game.god = labInvulnerable;
      renderLabToggles();
      Sound.ui();
    }
    function selectLabShip(index) {
      index = Number(index);
      if (!(index >= 0 && index < SHIPS.length)) return;
      if (state !== 'playing') armLabRun(true);
      game.shipIndex = index;
      keys.clear(); input.keyVX = 0; input.keyVY = 0;
      game.god = labInvulnerable;
      game.invuln = Math.max(game.invuln, 0.2);
      renderLabToggles();
      updateHud(true);
      Sound.ui();
    }
    function spawnLab(kind) {
      Sound.unlock();
      if (state !== 'playing') armLabRun(true);
      game.asteroids.length = 0;
      game.bossShots.length = 0;
      game.raiderAttacks = { scout: 0, raider: 0, dread: 0 };
      if (kind === 'scout') spawnRaiderSnake(3, game.time);
      else if (kind === 'raider') spawnRaiderWedge(false, false);
      else if (kind === 'dread') spawnRaiderDread(game.time, true);
      else return;
      game.invuln = Math.max(game.invuln, 1.0);
      game.god = labInvulnerable;
    }
    bar.addEventListener('click', function (e) {
      var shipBtn = e.target && e.target.closest ? e.target.closest('[data-lab-ship]') : null;
      if (shipBtn) { selectLabShip(shipBtn.getAttribute('data-lab-ship')); return; }
      if (e.target && e.target.closest && e.target.closest('#raider-lab-invuln')) { toggleLabInvulnerability(); return; }
      var btn = e.target && e.target.closest ? e.target.closest('[data-lab-raider]') : null;
      if (!btn) return;
      Sound.ui();
      spawnLab(btn.getAttribute('data-lab-raider'));
    });
    window.addEventListener('keydown', function (e) {
      if (e.code === 'KeyI' && !e.repeat) toggleLabInvulnerability();
      else if (e.code === 'Digit1' || e.code === 'Numpad1') spawnLab('scout');
      else if (e.code === 'Digit2' || e.code === 'Numpad2') spawnLab('raider');
      else if (e.code === 'Digit3' || e.code === 'Numpad3') spawnLab('dread');
      else if (e.code === 'Digit0' || e.code === 'Numpad0') spawnLab('clear');
    });
    setInterval(function () {
      var status = document.getElementById('raider-lab-status');
      if (!status) return;
      var count = countActiveRaiders(), flying = 0;
      for (var i = 0; i < game.asteroids.length; i++) {
        var a = game.asteroids[i];
        if (a.kind === 'fighter') flying += Math.round(-a.rot * 180 / Math.PI);
      }
      status.textContent = count ? ('В воздухе: ' + count + ' · разворот корпусов по курсу: ' + flying + '° (суммарно)') : 'Нажми 1, 2 или 3 — запустить соответствующий класс.';
      status.textContent += ' · Корабль: ' + activeShip().name + ' · Неуязвимость: ' + (labInvulnerable ? 'ВКЛ' : 'ВЫКЛ');
    }, 140);
    renderLabToggles();
    // Стартуем с наглядной змейкой разведчиков, чтобы полигон не был пустым.
    setTimeout(function () { spawnLab('scout'); }, 350);
  }

  function refreshLabLiveUI() {
    if (!el.labLiveTools) return;
    var on = !!game.god;
    if (el.btnLabInvulnLive) {
      el.btnLabInvulnLive.textContent = 'НЕУЯЗВИМОСТЬ: ' + (on ? 'ВКЛ' : 'ВЫКЛ');
      el.btnLabInvulnLive.classList.toggle('is-on', on);
      el.btnLabInvulnLive.classList.toggle('is-off', !on);
      el.btnLabInvulnLive.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    if (el.labLiveShips) {
      var buttons = el.labLiveShips.querySelectorAll('[data-live-ship]');
      for (var i = 0; i < buttons.length; i++) buttons[i].classList.toggle('is-active', Number(buttons[i].getAttribute('data-live-ship')) === game.shipIndex);
    }
  }

  function toggleLabInvulnLive() {
    if (state !== 'playing' && state !== 'paused') return false;
    game.god = !game.god;
    Sound.unlock();
    Sound.ui();
    refreshLabLiveUI();
    showToast(game.god ? 'ТЕСТ: неуязвимость ВКЛ' : 'ТЕСТ: неуязвимость ВЫКЛ — теперь можно погибнуть', 1700);
    return game.god;
  }

  function toggleLabLivePanel(force) {
    if (!el.labLivePanel || !el.btnLabLiveToggle) return;
    var show = force == null ? el.labLivePanel.classList.contains('hidden') : !!force;
    el.labLivePanel.classList.toggle('hidden', !show);
    el.btnLabLiveToggle.setAttribute('aria-expanded', show ? 'true' : 'false');
    el.btnLabLiveToggle.classList.toggle('is-open', show);
    if (show) refreshLabLiveUI();
  }

  function switchLabShipLive(index) {
    if (state !== 'playing' && state !== 'paused') return false;
    index = Number(index);
    if (!SHIPS[index]) return false;
    if (game.shipIndex === index) { refreshLabLiveUI(); return true; }
    game.shipIndex = index;
    game.relics = {};
    game.relicChoices = [];
    game.echoWaves.length = 0; game.mirages.length = 0; game.trails.length = 0; game.blackhole = null;
    game.dashTime = 0; game.dashCD = 0; game.overdriveTimer = 0; game.retaliateTimer = 0; game.droneRest = 0;
    game.autoShieldCD = 0;
    game.fireTimer = 0.15;
    game.invuln = Math.max(game.invuln, 1.2);
    keys.clear(); input.keyVX = 0; input.keyVY = 0; input.drag = null;
    saveSelectedShipId(SHIPS[index].id);
    labHudKey = '';
    refreshLabLiveUI();
    updateHud(true);
    Sound.unlockShip();
    showToast('ТЕСТ: выбран корабль «' + SHIPS[index].name + '». Забег продолжается.', 2100);
    return true;
  }

  function initLabLiveTools() {
    if (!el.labLiveTools) return;
    // В этой тестовой сборке все шесть кораблей доступны с самого начала.
    unlockedShips = SHIPS.map(function (s) { return s.id; });
    saveUnlockedShips();
    if (shipCards.length) refreshShipCards();
    if (el.labLiveShips) {
      el.labLiveShips.innerHTML = SHIPS.map(function (s, i) {
        return '<button type="button" data-live-ship="' + i + '" title="' + s.name + '">' + s.name + '</button>';
      }).join('');
      el.labLiveShips.addEventListener('click', function (e) {
        var btn = e.target && e.target.closest ? e.target.closest('[data-live-ship]') : null;
        if (btn) switchLabShipLive(btn.getAttribute('data-live-ship'));
      });
    }
    if (el.btnLabLiveToggle) el.btnLabLiveToggle.addEventListener('click', function () { Sound.unlock(); Sound.ui(); toggleLabLivePanel(); });
    if (el.btnLabInvulnLive) el.btnLabInvulnLive.addEventListener('click', function () { toggleLabInvulnLive(); });
    el.labLivePanel.classList.add('hidden');
    refreshLabLiveUI();
  }

  function boot() {
    if (resetProgressOnce()) {
      best = 0;
      bestSector = 0;
    }
    clearOldProgress();
    var languagePreference = readLanguagePreference();
    languageManual = languagePreference.manual;
    setGameLanguage(languagePreference.language, { persist: false, refresh: false });
    bindEvents();
    buildBgSprites();
    resize();
    resetRun();

    state = 'menu';
    hideAllScreens();
    el.menu.classList.remove('hidden');
    el.hud.classList.add('hidden');

    initShips();
    ensureLabDay();
    refreshLabMenu();
    buildSoundTracks();
    buildBossTracks();
    initEffectChips();
    updateSoundUi();
    renderRating();
    updateHud(true);
    installDebug();
    uiReady = true;

    // Платформа присылает game_api_pause/resume при показе рекламы, сворачивании
    // вкладки и т.п. Звук глушим всегда (чтобы не звучал поверх рекламы), а
    // геймплей ставим на паузу только во время игры.
    Platform.onPause(function () {
      Sound.suspend();
      Music.suspend();
      requestPause('platform');
    });
    Platform.onResume(function () {
      clearPause('platform');
      if (state === 'playing') Sound.resume();
      Music.resume();
    });
    if (typeof Platform.onSoundChange === 'function') {
      Platform.onSoundChange(applyPlatformSoundState);
    }

    // Если игрок закрывает вкладку сразу после изменения прогресса, не ждём
    // дебаунс: отправляем накопленный снимок в облако немедленно.
    window.addEventListener('pagehide', function () {
      if (!cloud.pending || !cloud.loaded || !cloud.available) return;
      if (cloud.timer) {
        clearTimeout(cloud.timer);
        cloud.timer = 0;
      }
      cloud.pending = false;
      pushCloudSnapshot(progressSnapshot());
    });

    // SDK может инициализироваться с задержкой (или позже старта игры).
    // Как только он готов: сообщаем платформе Game Ready и, если игрок уже
    // играет, повторяем GameplayAPI.start(), чтобы разметка геймплея не потерялась.
    Platform.onReady(function () {
      applySdkLanguage();
      Platform.loadingReady();
      // Передаём выбор игрока в GamePush Sounds API. Дальше платформа может
      // временно глушить музыку/SFX (реклама, системный mute), а кнопки игры —
      // менять состояние через gp.sounds.muteMusic/unmuteMusic/muteSFX/unmuteSFX.
      if (typeof Platform.setSfxEnabled === 'function') Platform.setSfxEnabled(soundEnabled);
      if (typeof Platform.setMusicEnabled === 'function') Platform.setMusicEnabled(musicEnabled);
      if (state === 'playing') Platform.gameplayStart();
      // SDK готов: запрашиваем онлайн-рейтинг. Если лидерборд не настроен
      // или игрок не авторизован, остаётся локальный топ-20.
      refreshRating(true);
      // И прогресс из аккаунта Яндекс Игр: рекорд, сектор и корабли.
      syncCloudProgress();
    });

    // Первую попытку запускаем сразу; при неудаче обёртка сама повторит её
    // (по событию загрузки скрипта или по таймеру), когда SDK станет доступен.
    Platform.init();

    requestAnimationFrame(loop);
  }

  boot();
})();
