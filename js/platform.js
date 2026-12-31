/* ==========================================================================
 * «Метеорный шторм» — сборка для прямой публикации в Pikabu Games Studio.
 *
 * Публичный объект window.YG сохранён: это внутренний контракт game.js.
 *   • SDK: официальный PkbSDK (https://games.pikabu.ru/sdk/sdk.js);
 *     инициализация и облачное хранилище работают и для гостя, и для
 *     авторизованного игрока Пикабу;
 *   • авторизация: sdk.player / sdk.auth.openAuthDialog() по запросу;
 *   • реклама: sdk.ads.fullscreen и sdk.ads.rewarded; награда за revive
 *     выдаётся только при result.reward === true;
 *   • облачные сохранения: JSON-строка в sdk.storage под ключом `progress`,
 *     затем sdk.storage.flush() с проверкой результата;
 *   • звук и пауза: игра сама глушит звук и ставит забег на паузу при
 *     сворачивании/потере фокуса и на время рекламного показа;
 *   • язык: русский по умолчанию, ручной выбор игрока сохраняется локально.
 *
 * В локальной имитации (http://localhost, file://) сеть не используется,
 * реклама — демо-экран, облако — отдельный localStorage. Флаг ?pkbReal=1
 * отключает имитацию (например, для теста с заранее внедрённым PkbSDK).
 * Старые ветки GamePush оставлены ниже только как совместимый fallback:
 * в этой сборке index.html загружает PkbSDK, а не GamePush.
 * ========================================================================== */
(function (global) {
  'use strict';

  var PROJECT_ID = 36023;
  var PUBLIC_TOKEN = 'maBCBbq2SFl8Gk6im9ZzvV0Uz5WttTiI';
  var PROGRESS_FIELD = 'progress';
  // Меню и геймплей не блокируются ожиданием SDK. Холодный CDN площадки может
  // отвечать дольше 20 секунд — даём ему 40 секунд, чтобы не потерять облако.
  var SDK_TIMEOUT_MS = 40000;
  var READY_TIMEOUT_MS = 20000;
  var CLOUD_TIMEOUT_MS = 10000;
  var AD_TIMEOUT_MS = 180000;
  var DEMO_FULLSCREEN_MS = 1400;
  var DEMO_REWARDED_MS = 2200;
  var LOCAL_CLOUD_KEY = 'meteor-storm-pikabu.dev-cloud.v1';
  var MAX_PROGRESS_CHARS = 4096;

  function withTimeout(promise, ms, label) {
    return new Promise(function (resolve, reject) {
      var done = false;
      var timer = setTimeout(function () {
        if (done) return;
        done = true;
        reject(new Error((label || 'GamePush') + ': таймаут ' + ms + ' мс'));
      }, ms);
      Promise.resolve(promise).then(function (value) {
        if (done) return;
        done = true;
        clearTimeout(timer);
        resolve(value);
      }, function (err) {
        if (done) return;
        done = true;
        clearTimeout(timer);
        reject(err);
      });
    });
  }

  function readLocalProgress() {
    try {
      var raw = global.localStorage.getItem(LOCAL_CLOUD_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (err) {
      return null;
    }
  }

  function writeLocalProgress(progress) {
    try {
      global.localStorage.setItem(LOCAL_CLOUD_KEY, JSON.stringify(progress));
      return true;
    } catch (err) {
      return false;
    }
  }

  function readBrowserLanguage() {
    try {
      if (global.navigator) {
        if (global.navigator.language) return String(global.navigator.language);
        if (global.navigator.languages && global.navigator.languages.length) {
          return String(global.navigator.languages[0]);
        }
      }
    } catch (err) { /* ignore */ }
    return 'ru';
  }

  var bridge = {
    projectId: PROJECT_ID,
    implementation: 'pkb',
    available: false,
    mock: false,
    pkb: null,
    gp: null,
    language: readBrowserLanguage(),

    _initPromise: null,
    _resolveInit: null,
    _fallbackTimer: 0,
    _readyTimer: 0,
    _readyFired: false,
    _readyHandlers: [],
    _pauseHandlers: [],
    _resumeHandlers: [],
    _soundHandlers: [],
    _soundSdkBound: false,
    _soundKnown: false,
    _soundState: { all: false, sfx: false, music: false },
    _adBusy: false,
    _adsShown: { interstitial: 0, reward: 0 },
    _pkbBound: false,
    _sdkBound: false,
    _visibilityBound: false,

    /* --------------------------------------------------------------------
     * Инициализация
     * ------------------------------------------------------------------ */

    _isLocal: function () {
      try {
        var loc = global.location;
        if (!loc) return false;
        if (loc.protocol === 'file:') return true;
        var h = String(loc.hostname || '').toLowerCase();
        if (!h || h === 'localhost' || h === '127.0.0.1' || h === '::1' || h === '[::1]') return true;
        if (h.slice(-6) === '.local') return true;
        return false;
      } catch (err) {
        return false;
      }
    },

    _shouldUseMock: function () {
      var forceReal = false;
      try {
        var search = String((global.location && global.location.search) || '');
        forceReal = /[?&](?:pkbReal|gpReal)=1(?:&|$)/.test(search);
      } catch (err) { /* ignore */ }
      if (forceReal) return false;
      if (this._isLocal()) return true;
      // PkbSDK общается с родительским окном площадки через postMessage.
      // Если страница открыта напрямую (например, GitHub Pages), window.parent
      // совпадает с window: SDK принял бы собственное сообщение pkbsdk:ready
      // за ответ площадки и зациклил бы postMessage, съедая главный поток.
      // В автономном окне платформа недоступна — работаем как гостевой запуск.
      try {
        return !global.parent || global.parent === global;
      } catch (err) {
        return true;
      }
    },

    init: function () {
      if (this._initPromise) return this._initPromise;
      // PkbSDK мог инициализироваться раньше, чем game.js вызвал init().
      if (this._readyFired) return Promise.resolve(this.available);
      var self = this;
      this._initPromise = new Promise(function (resolve) { self._resolveInit = resolve; });
      this.mock = this._shouldUseMock();

      if (this.mock) {
        // Без сети: контракт тот же, но реклама — демо-экран, а облако — localStorage.
        setTimeout(function () { self._finishMock(); }, 0);
      } else if (this.pkb) {
        this._finishReal(true);
      } else if (this.gp) {
        this._waitForPlayer();
      } else {
        this._fallbackTimer = setTimeout(function () {
          if (self._readyFired) return;
          console.warn('[Pikabu SDK] SDK не ответил за ' + SDK_TIMEOUT_MS + ' мс — запуск с локальными сохранениями');
          self._finishReal(false);
        }, SDK_TIMEOUT_MS);
      }
      return this._initPromise;
    },

    // Вызывается загрузчиком PkbSDK из index.html после PkbSDK.init().
    _onPkb: function (sdk) {
      if (!sdk) return;
      if (this.mock && this._shouldUseMock()) return;
      if (this.pkb === sdk) return;
      this.pkb = sdk;
      this.implementation = 'pkb';
      // Русский — язык площадки и язык интерфейса по умолчанию.
      this.language = 'ru';
      this._bindPkb(sdk);
      if (!this._readyFired) this._finishReal(true);
    },

    _onPkbFail: function (err) {
      if (this.mock) return;
      console.warn('[Pikabu SDK] SDK недоступен — игра запускается с локальными сохранениями', err || '');
      if (!this._readyFired && !this.gp && !this.pkb) this._finishReal(false);
    },

    _bindPkb: function (sdk) {
      if (!sdk || this._pkbBound) return;
      this._pkbBound = true;
      var self = this;
      try {
        if (typeof sdk.on === 'function') {
          // PkbSDK сам переносит гостевые данные и при необходимости
          // перезагружает игру. Здесь достаточно отразить событие в логе.
          sdk.on('userAuthorized', function (player) {
            console.log('[Pikabu SDK] Игрок авторизован', player && player.name ? player.name : '');
          });
          sdk.on('storageSaveError', function (reason) {
            console.warn('[Pikabu SDK] Ошибка облачного сохранения', reason || 'UNKNOWN');
          });
        }
      } catch (err) {
        console.warn('[Pikabu SDK] Не удалось подписаться на события', err);
      }
    },

    // Вызывается официальным загрузчиком SDK (см. index.html / window.onGPInit).
    _onGP: function (gp) {
      if (!gp || this.gp === gp) return;
      // В локальной имитации настоящий SDK не используется даже если он успел загрузиться.
      if (this.mock && this._shouldUseMock()) return;
      this.gp = gp;
      this.implementation = 'gamepush';
      this._bindSDK(gp);
      if (!this._readyFired) this._waitForPlayer();
    },

    _bindSDK: function (gp) {
      if (!gp || this._sdkBound) return;
      this._sdkBound = true;
      var self = this;
      try {
        if (typeof gp.on === 'function') {
          gp.on('pause', function () { self._emit(self._pauseHandlers); });
          gp.on('resume', function () { self._emit(self._resumeHandlers); });
          gp.on('change:language', function (lang) {
            if (lang) self.language = String(lang);
          });
        }
      } catch (err) {
        console.warn('[GamePush] Не удалось подписаться на pause/resume', err);
      }
      this._bindSoundSdk(gp);
    },

    /* --------------------------------------------------------------------
     * Звук через GamePush Sounds API.
     * Локальный выбор игрока (кнопки музыки/SFX) остаётся в game.js.
     * SDK присылает отдельные mute/unmute для музыки и эффектов: реклама,
     * пауза площадки, системный mute. Эти события — временный оверлей поверх
     * выбора игрока, поэтому выключение рекламы не включает звук обратно,
     * если игрок сам его отключил.
     * ------------------------------------------------------------------ */

    _bindSoundSdk: function (gp) {
      if (this._soundSdkBound || !gp || !gp.sounds) return;
      var self = this;
      var sounds = gp.sounds;
      if (typeof sounds.on === 'function') {
        var events = ['mute', 'mute:sfx', 'mute:music', 'unmute', 'unmute:sfx', 'unmute:music'];
        for (var i = 0; i < events.length; i++) {
          (function (evt) {
            try {
              sounds.on(evt, function () { self._onSdkSoundEvent(evt); });
            } catch (err) {
              console.warn('[GamePush] sounds.on(' + evt + ') недоступен', err);
            }
          })(events[i]);
        }
      }
      this._soundSdkBound = true;
      this._readSoundState();
      this._soundKnown = true;
      // Обработчик game.js мог зарегистрироваться раньше или позже bind.
      // В обоих случаях отдаём актуальное состояние после текущего call stack.
      var selfReady = this;
      setTimeout(function () { selfReady._emitSoundState(); }, 0);
    },

    _readSoundState: function () {
      var s = this.gp && this.gp.sounds;
      var st = this._soundState;
      if (s) {
        try {
          if (typeof s.isMuted === 'boolean') st.all = s.isMuted;
          else if (typeof s.isPlatformMuted === 'boolean') st.all = s.isPlatformMuted;
        } catch (err) { /* ignore */ }
        try { if (typeof s.isSFXMuted === 'boolean') st.sfx = s.isSFXMuted; } catch (err) { /* ignore */ }
        try { if (typeof s.isMusicMuted === 'boolean') st.music = s.isMusicMuted; } catch (err) { /* ignore */ }
      }
      return this.getSoundState();
    },

    _onSdkSoundEvent: function (evt) {
      // События SDK — источник истины для конкретного канала. Синхронно
      // обновляем снимок, не дожидаясь чтения свойств (порядок событий при
      // рекламе: mute, mute:sfx, mute:music → ... → unmute:sfx, unmute:music, unmute).
      var st = this._soundState;
      if (evt === 'mute') st.all = true;
      else if (evt === 'unmute') st.all = false;
      else if (evt === 'mute:sfx') st.sfx = true;
      else if (evt === 'unmute:sfx') st.sfx = false;
      else if (evt === 'mute:music') st.music = true;
      else if (evt === 'unmute:music') st.music = false;
      this._soundKnown = true;
      this._emitSoundState();
    },

    getSoundState: function () {
      var st = this._soundState;
      return {
        available: this._soundSdkBound,
        all: !!st.all,
        sfx: !!st.sfx,
        music: !!st.music
      };
    },

    onSoundChange: function (handler) {
      if (typeof handler !== 'function') return;
      this._soundHandlers.push(handler);
      if (this._soundKnown) {
        var state = this.getSoundState();
        setTimeout(function () { try { handler(state); } catch (err) { /* ignore */ } }, 0);
      }
    },

    _emitSoundState: function () {
      var state = this.getSoundState();
      var handlers = this._soundHandlers.slice();
      for (var i = 0; i < handlers.length; i++) {
        try { handlers[i](state); }
        catch (err) { console.warn('[GamePush] Ошибка обработчика gp.sounds', err); }
      }
    },

    // Вызывается из кнопок игры. В mock/без SDK это безопасный no-op:
    // локальное состояние и WebAudio уже переключил game.js.
    setSfxEnabled: function (enabled) {
      var st = this._soundState;
      var sounds = this.gp && this.gp.sounds;
      if (!this._soundSdkBound || !sounds) return;
      if (enabled && st.sfx) this._callSoundMethod(sounds, 'unmuteSFX');
      else if (!enabled && !st.sfx) this._callSoundMethod(sounds, 'muteSFX');
    },

    setMusicEnabled: function (enabled) {
      var st = this._soundState;
      var sounds = this.gp && this.gp.sounds;
      if (!this._soundSdkBound || !sounds) return;
      if (enabled && st.music) this._callSoundMethod(sounds, 'unmuteMusic');
      else if (!enabled && !st.music) this._callSoundMethod(sounds, 'muteMusic');
    },

    _callSoundMethod: function (sounds, method) {
      if (typeof sounds[method] !== 'function') return;
      try {
        var result = sounds[method]();
        if (result && typeof result.catch === 'function') {
          result.catch(function (err) { console.warn('[GamePush] sounds.' + method + ': ошибка', err); });
        }
      } catch (err) {
        console.warn('[GamePush] sounds.' + method + ': ошибка', err);
      }
    },

    _waitForPlayer: function () {
      var self = this;
      if (this._readyTimer) return;
      var ready = this.gp && this.gp.player ? this.gp.player.ready : null;
      if (!ready) {
        this._finishReal(false);
        return;
      }
      withTimeout(ready, READY_TIMEOUT_MS, 'player.ready').then(function () {
        self._finishReal(true);
      }, function (err) {
        console.warn('[GamePush] Игрок не синхронизировался', err);
        self._finishReal(false);
      });
    },

    _finishMock: function () {
      if (this._readyFired) return;
      this.available = true;
      this.mock = true;
      this.language = readBrowserLanguage();
      var self = this;
      if (!this._visibilityBound) {
        this._visibilityBound = true;
        try {
          global.document.addEventListener('visibilitychange', function () {
            if (global.document.hidden) self._emit(self._pauseHandlers);
            else self._emit(self._resumeHandlers);
          });
        } catch (err) { /* ignore */ }
      }
      this._finishReady(true);
    },

    _finishReal: function (ok) {
      if (this._readyFired) return;
      clearTimeout(this._fallbackTimer);
      this._fallbackTimer = 0;
      this.mock = false;
      this.available = !!ok && !!(this.pkb || this.gp);
      if (this.pkb) {
        this.language = 'ru';
      } else if (this.gp) {
        try { this.language = String(this.gp.language || this.language || 'ru'); } catch (err) { /* ignore */ }
      }
      this._finishReady(this.available);
    },

    _finishReady: function (ok) {
      if (this._readyFired) return;
      this._readyFired = true;
      if (this._resolveInit) this._resolveInit(!!ok);
      this._emit(this._readyHandlers);
    },

    /* --------------------------------------------------------------------
     * Язык и разметка загрузки/геймплея
     * ------------------------------------------------------------------ */

    getLanguage: function () {
      if (this.gp) {
        try { if (this.gp.language) this.language = String(this.gp.language); } catch (err) { /* ignore */ }
      }
      return this.language || readBrowserLanguage() || 'ru';
    },

    loadingReady: function () {
      this._loadingReadySent = true;
      if (this.pkb && this.available && !this.mock) {
        try {
          var out = typeof this.pkb.gameStarted === 'function' ? this.pkb.gameStarted() : null;
          if (out && typeof out.catch === 'function') {
            out.catch(function (err) { console.warn('[Pikabu SDK] gameStarted: ошибка', err); });
          }
          return;
        } catch (err) {
          console.warn('[Pikabu SDK] gameStarted: ошибка', err);
          return;
        }
      }
      this._callSafe('gameStart');
    },

    gameplayStart: function () { this._callSafe('gameplayStart'); },
    gameplayStop: function () { this._callSafe('gameplayStop'); },

    _callSafe: function (method) {
      if (!this.available || this.mock || !this.gp || typeof this.gp[method] !== 'function') return;
      try {
        var out = this.gp[method]();
        if (out && typeof out.catch === 'function') {
          out.catch(function (err) { console.warn('[GamePush] ' + method + ': ошибка', err); });
        }
      } catch (err) {
        console.warn('[GamePush] ' + method + ': ошибка', err);
      }
    },

    /* --------------------------------------------------------------------
     * События
     * ------------------------------------------------------------------ */

    onPause: function (handler) {
      if (typeof handler === 'function') this._pauseHandlers.push(handler);
    },
    onResume: function (handler) {
      if (typeof handler === 'function') this._resumeHandlers.push(handler);
    },
    onReady: function (handler) {
      if (typeof handler !== 'function') return;
      this._readyHandlers.push(handler);
      if (this._readyFired) setTimeout(handler, 0);
    },
    _emit: function (handlers) {
      for (var i = 0; i < handlers.length; i++) {
        try { handlers[i](); } catch (err) { console.warn('[GamePush] Ошибка в обработчике события', err); }
      }
    },

    /* --------------------------------------------------------------------
     * Реклама GamePush. SDK сам ставит игру на паузу событиями pause/resume.
     * ------------------------------------------------------------------ */

    showFullscreenAd: async function () {
      if (this._adBusy) return { shown: false, rewarded: false, busy: true };
      this._adBusy = true;
      try {
        await this.init();
        if (this.mock) {
          this._emit(this._pauseHandlers);
          try { return await this._showDemoAd('fullscreen'); }
          finally { this._emit(this._resumeHandlers); }
        }
        if (this.pkb) return await this._showPkbAd('fullscreen');
        if (!this.available || !this.gp || !this.gp.ads) return { shown: false, rewarded: false, unavailable: true };
        try {
          if (!this.gp.ads.isFullscreenAvailable) return { shown: false, rewarded: false, unavailable: true };
          var result = await withTimeout(this.gp.ads.showFullscreen(), AD_TIMEOUT_MS, 'ads.showFullscreen');
          var shown = result === true;
          if (shown) this._adsShown.interstitial += 1;
          return { shown: shown, rewarded: false };
        } catch (err) {
          console.warn('[GamePush] Полноэкранная реклама не показана', err);
          return { shown: false, rewarded: false, error: true };
        }
      } catch (err) {
        console.warn('[GamePush] Полноэкранная реклама: ошибка', err);
        return { shown: false, rewarded: false, error: true };
      } finally {
        this._adBusy = false;
      }
    },

    showRewardedAd: async function () {
      if (this._adBusy) return { shown: false, rewarded: false, busy: true };
      this._adBusy = true;
      try {
        await this.init();
        if (this.mock) {
          this._emit(this._pauseHandlers);
          try { return await this._showDemoAd('rewarded'); }
          finally { this._emit(this._resumeHandlers); }
        }
        if (this.pkb) return await this._showPkbAd('rewarded');
        if (!this.available || !this.gp || !this.gp.ads) return { shown: false, rewarded: false, unavailable: true };
        try {
          if (!this.gp.ads.isRewardedAvailable) return { shown: false, rewarded: false, unavailable: true };
          var result = await withTimeout(this.gp.ads.showRewardedVideo(), AD_TIMEOUT_MS, 'ads.showRewardedVideo');
          var rewarded = result === true;
          if (rewarded) this._adsShown.reward += 1;
          return { shown: rewarded, rewarded: rewarded };
        } catch (err) {
          console.warn('[GamePush] Rewarded-реклама не показана', err);
          return { shown: false, rewarded: false, error: true };
        }
      } catch (err) {
        console.warn('[GamePush] Rewarded-реклама: ошибка', err);
        return { shown: false, rewarded: false, error: true };
      } finally {
        this._adBusy = false;
      }
    },

    // PkbSDK: canShow() -> пауза/звук -> show() -> возобновление.
    // Награда выдаётся только при result.reward === true; при ошибке,
    // блокировщике или закрытии ролика раньше времени — не выдаётся.
    _showPkbAd: async function (mode) {
      var adKey = mode === 'rewarded' ? 'rewarded' : 'fullscreen';
      try {
        var ads = this.pkb && this.pkb.ads;
        var ad = ads && ads[adKey];
        if (!ad || ad.isSupported === false) {
          return { shown: false, rewarded: false, unavailable: true };
        }
        var can = await withTimeout(Promise.resolve(ad.canShow()), AD_TIMEOUT_MS, 'ads.' + adKey + '.canShow');
        if (!can) return { shown: false, rewarded: false, unavailable: true };
        this._emit(this._pauseHandlers);
        try {
          var result = await withTimeout(Promise.resolve(ad.show()), AD_TIMEOUT_MS, 'ads.' + adKey + '.show');
          var shown = !!(result && result.rendered);
          var rewarded = shown && mode === 'rewarded' && result.reward === true;
          if (shown) {
            if (mode === 'rewarded') this._adsShown.reward += 1;
            else this._adsShown.interstitial += 1;
          }
          var out = { shown: shown, rewarded: rewarded };
          if (result && result.reason) out.reason = String(result.reason);
          if (shown && !rewarded && mode === 'rewarded') out.reward = false;
          return out;
        } finally {
          this._emit(this._resumeHandlers);
        }
      } catch (err) {
        console.warn('[Pikabu SDK] Реклама ' + adKey + ' не показана', err);
        return { shown: false, rewarded: false, error: true };
      }
    },

    /* --------------------------------------------------------------------
     * Игрок и облачный прогресс: sdk.storage, ключ `progress` (JSON-строка).
     * Гостям облачное хранилище Pikabu тоже доступно.
     * ------------------------------------------------------------------ */

    cloudProgressField: PROGRESS_FIELD,
    onlineLeaderboard: false,

    getAuthState: async function () {
      try {
        await this.init();
        if (!this.available) return { ok: false, authorized: false, authAvailable: false };
        if (this.pkb) {
          var pkbPlayer = this.pkb.player || {};
          return {
            ok: true,
            authorized: !!pkbPlayer.isAuthorized,
            authAvailable: !!(this.pkb.auth && typeof this.pkb.auth.openAuthDialog === 'function')
          };
        }
        var authorized = this.mock || !!(this.gp && this.gp.player && (this.gp.player.isLoggedIn || this.gp.player.hasAnyCredentials));
        return { ok: true, authorized: authorized, authAvailable: false };
      } catch (err) {
        return { ok: false, authorized: false, authAvailable: false };
      }
    },

    // Pikabu авторизует игрока автоматически; отдельного окна входа нет.
    requestAuth: async function () {
      await this.init();
      if (!this.available) return { ok: false, authorized: false, reason: 'unavailable' };
      if (this.pkb) {
        try {
          if (!this.pkb.player || !this.pkb.player.isAuthorized) {
            if (this.pkb.auth && typeof this.pkb.auth.openAuthDialog === 'function') {
              await withTimeout(Promise.resolve(this.pkb.auth.openAuthDialog()), AD_TIMEOUT_MS, 'auth.openAuthDialog');
            }
          }
        } catch (err) {
          console.warn('[Pikabu SDK] Окно авторизации не открыто', err);
        }
        var pkbAuthorized = !!(this.pkb.player && this.pkb.player.isAuthorized);
        return { ok: pkbAuthorized, authorized: pkbAuthorized };
      }
      var authorized = this.mock || !!(this.gp && this.gp.player && (this.gp.player.isLoggedIn || this.gp.player.hasAnyCredentials));
      return { ok: authorized, authorized: authorized };
    },

    getCloudProgress: async function () {
      try {
        await this.init();
        if (this.mock) return { ok: true, authorized: true, progress: readLocalProgress() };
        if (this.pkb) {
          var pkbAuthorized = !!(this.pkb.player && this.pkb.player.isAuthorized);
          if (!this.pkb.storage || typeof this.pkb.storage.get !== 'function') {
            return { ok: false, authorized: pkbAuthorized, reason: 'unavailable' };
          }
          var pkbRaw = this.pkb.storage.get(PROGRESS_FIELD);
          var pkbProgress = null;
          if (pkbRaw !== '' && pkbRaw !== null && pkbRaw !== undefined) {
            if (typeof pkbRaw === 'string') {
              try { pkbProgress = JSON.parse(pkbRaw); }
              catch (errPkbParse) { return { ok: false, authorized: pkbAuthorized, reason: 'invalid' }; }
            } else if (typeof pkbRaw === 'object') {
              pkbProgress = pkbRaw;
            } else {
              return { ok: false, authorized: pkbAuthorized, reason: 'invalid' };
            }
          }
          return { ok: true, authorized: pkbAuthorized, progress: pkbProgress };
        }
        if (!this.available || !this.gp || !this.gp.player) {
          return { ok: false, authorized: false, reason: 'unavailable' };
        }
        await withTimeout(this.gp.player.ready, CLOUD_TIMEOUT_MS, 'player.ready');
        var raw = this.gp.player.get(PROGRESS_FIELD);
        var authorized = !!(this.gp.player.isLoggedIn || this.gp.player.hasAnyCredentials);
        var progress = null;
        if (raw !== '' && raw !== null && raw !== undefined) {
          try { progress = JSON.parse(String(raw)); }
          catch (errParse) { return { ok: false, authorized: authorized, reason: 'invalid' }; }
        }
        return { ok: true, authorized: authorized, progress: progress };
      } catch (err) {
        console.warn('[Pikabu SDK] Не удалось прочитать облачное сохранение', err);
        return { ok: false, authorized: false, reason: 'error' };
      }
    },

    saveCloudProgress: async function (progress) {
      try {
        await this.init();
        if (this.mock) {
          return writeLocalProgress(progress)
            ? { ok: true, authorized: true }
            : { ok: false, authorized: true, reason: 'error' };
        }
        if (this.pkb) {
          var pkbAuthorized = !!(this.pkb.player && this.pkb.player.isAuthorized);
          if (!this.pkb.storage || typeof this.pkb.storage.set !== 'function') {
            return { ok: false, authorized: pkbAuthorized, reason: 'unavailable' };
          }
          var pkbRaw = JSON.stringify(progress);
          if (!pkbRaw || pkbRaw.length > MAX_PROGRESS_CHARS) {
            return { ok: false, authorized: pkbAuthorized, reason: 'tooLarge' };
          }
          try {
            this.pkb.storage.set(PROGRESS_FIELD, pkbRaw);
            var pkbSaved = await withTimeout(Promise.resolve(this.pkb.storage.flush()), CLOUD_TIMEOUT_MS, 'storage.flush');
            if (!pkbSaved || pkbSaved.success !== true) {
              return { ok: false, authorized: pkbAuthorized, reason: (pkbSaved && pkbSaved.reason) ? String(pkbSaved.reason) : 'error' };
            }
            if (String(this.pkb.storage.get(PROGRESS_FIELD)) !== pkbRaw) {
              return { ok: false, authorized: pkbAuthorized, reason: 'notApplied' };
            }
            return { ok: true, authorized: pkbAuthorized };
          } catch (errPkbSave) {
            console.warn('[Pikabu SDK] Не удалось сохранить облачный прогресс', errPkbSave);
            return { ok: false, authorized: pkbAuthorized, reason: 'error' };
          }
        }
        if (!this.available || !this.gp || !this.gp.player) {
          return { ok: false, authorized: false, reason: 'unavailable' };
        }
        var raw = JSON.stringify(progress);
        // Снимок игры — несколько сотен символов. Защита не даёт записать
        // заведомо повреждённые или чрезмерные данные в строковое поле.
        if (!raw || raw.length > MAX_PROGRESS_CHARS) {
          return { ok: false, authorized: true, reason: 'tooLarge' };
        }
        await withTimeout(this.gp.player.ready, CLOUD_TIMEOUT_MS, 'player.ready');
        this.gp.player.set(PROGRESS_FIELD, raw);
        // Снимок уже объединён с облачным в syncCloudProgress(), поэтому при
        // сохранении именно он является актуальным. Явно выбираем облачное
        // хранилище GamePush (на Pikabu это облако площадки + GamePush).
        await withTimeout(Promise.resolve(this.gp.player.sync({ storage: 'cloud', override: true })), CLOUD_TIMEOUT_MS, 'player.sync');
        if (String(this.gp.player.get(PROGRESS_FIELD)) !== raw) {
          return { ok: false, authorized: true, reason: 'notApplied' };
        }
        return { ok: true, authorized: true };
      } catch (err) {
        console.warn('[Pikabu SDK] Не удалось сохранить облачный прогресс', err);
        return { ok: false, authorized: true, reason: 'error' };
      }
    },

    // Глобальный рейтинг Pikabu в этой версии не подключён: игра ведёт
    // локальный топ-20, а облако хранит только рекорд, сектор и корабли.
    leaderboardName: '',
    getLeaderboardTop: async function () {
      return { ok: false, reason: 'unavailable' };
    },
    submitLeaderboardScore: async function () {
      return { ok: false, reason: 'unavailable' };
    },

    // Профиль игрока доступен для диагностики; персональные данные в игре
    // не показываются и не отправляются.
    getUserInfo: async function () {
      try {
        await this.init();
        if (this.mock) return { id: 0, name: 'Локальный игрок', avatar: '' };
        if (this.pkb && this.available && this.pkb.player) {
          return {
            id: this.pkb.player.id || '',
            name: this.pkb.player.name || '',
            avatar: this.pkb.player.avatar || ''
          };
        }
        if (!this.available || !this.gp || !this.gp.player) return null;
        await withTimeout(this.gp.player.ready, CLOUD_TIMEOUT_MS, 'player.ready');
        return {
          id: this.gp.player.id || 0,
          name: this.gp.player.name || '',
          avatar: this.gp.player.avatar || ''
        };
      } catch (err) {
        return null;
      }
    },

    /* --------------------------------------------------------------------
     * Демо-реклама локального теста. В настоящем Pikabu не вызывается.
     * ------------------------------------------------------------------ */

    _showDemoAd: function (mode) {
      return new Promise(function (resolve) {
        var screen = document.getElementById('screen-ad');
        var title = document.getElementById('ad-title');
        var sub = document.getElementById('ad-sub');
        var reward = document.getElementById('ad-reward');
        var fill = document.getElementById('ad-progress-fill');

        if (!screen || !title || !fill) {
          resolve({ shown: false, rewarded: false, demo: true, error: true });
          return;
        }

        var duration = mode === 'rewarded' ? DEMO_REWARDED_MS : DEMO_FULLSCREEN_MS;
        var start = performance.now();
        var raf = 0;
        var fallback = 0;
        var done = false;

        var i18n = global.MSI18N;
        title.textContent = i18n
          ? i18n.t(mode === 'rewarded' ? 'ad.titleRewarded' : 'ad.titleFullscreen')
          : (mode === 'rewarded' ? 'ВИДЕО ЗА НАГРАДУ' : 'ПОЛНОЭКРАННАЯ РЕКЛАМА');
        sub.textContent = i18n
          ? i18n.t('ad.subReal')
          : 'Локальный предпросмотр: в Пикабу Играх реклама показывается через Pikabu SDK';
        if (reward) reward.classList.toggle('hidden', mode !== 'rewarded');
        fill.style.width = '0%';
        screen.classList.remove('hidden');

        function finish() {
          if (done) return;
          done = true;
          cancelAnimationFrame(raf);
          clearTimeout(fallback);
          screen.classList.add('hidden');
          resolve({ shown: true, rewarded: mode === 'rewarded', demo: true });
        }

        fallback = setTimeout(finish, duration + 500);

        function tick(now) {
          if (done) return;
          var p = Math.min(1, Math.max(0, (now - start) / duration));
          fill.style.width = (p * 100).toFixed(1) + '%';
          if (p >= 1) {
            fill.style.width = '100%';
            setTimeout(finish, 140);
            return;
          }
          raf = requestAnimationFrame(tick);
        }

        raf = requestAnimationFrame(tick);
      });
    }
  };

  global.YG = bridge;
  // Алиас для диагностики и автотестов Pikabu-сборки.
  global.MSGP = bridge;
  // Официальный загрузчик GamePush вызывает window.onGPInit(gp).
  global.onGPInit = function (gp) { bridge._onGP(gp); };
})(window);
