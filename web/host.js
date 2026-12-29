/**
 * host.js — Save and platform adapter.
 * Loads and saves the profile; integrates CrazyGames only where enabled.
 * Beginner guide: docs/CODE_GUIDE.md. Script load order is defined in web/index.html.
 */
// Enable the existing SDK adapter on CrazyGames, the explicit portal entry, or an SDK local test.
// Standalone browsers and offline Android WebViews do not need to fetch the SDK.
(() => {
  'use strict';
  const key = 'escape-city.save.1',
    backupKey = key + '.recovery.1',
    memory = {};
  let recovered = false;
  function decode(raw) {
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw Error('Unreadable profile');
    return data;
  }
  let readFailed = false,
    lastRaw,
    validRaw;
  let sdk,
    store,
    playing = false,
    reported = false,
    lastStop = -Infinity,
    restart,
    muted = false,
    started = false;
  function report(name, ...args) {
    try {
      sdk?.game?.[name]?.(...args)?.catch?.(() => {});
    } catch {}
  }
  function settings(data) {
    muted = !!data?.muteAudio;
    window.dispatchEvent(new Event('hostaudio'));
  }
  function sync() {
    clearTimeout(restart);
    if (!sdk || reported === playing) return;
    if (!playing) {
      reported = false;
      lastStop = Date.now();
      report('gameplayStop');
      return;
    }
    const delay = 1010 - (Date.now() - lastStop);
    if (delay > 0) {
      restart = setTimeout(sync, delay);
      return;
    }
    reported = true;
    report('gameplayStart');
  }
  function isCrazyGames(url) {
    try {
      const name = new URL(url).hostname.toLowerCase();
      return (
        name === 'crazygames.com' ||
        name.endsWith('.crazygames.com') ||
        name === 'crazygamesfiles.com' ||
        name.endsWith('.crazygamesfiles.com')
      );
    } catch {
      return false;
    }
  }
  const portal =
    !!document.querySelector('meta[name="crazygames"]') ||
    isCrazyGames(location.href) ||
    isCrazyGames(document.referrer) ||
    new URLSearchParams(location.search).get('useLocalSdk') === 'true';
  function connect() {
    if (!portal) return Promise.resolve();
    return new Promise((resolve) => {
      // Standalone previews have no parent SDK handshake. Do not delay them.
      // Pin storage once the menu loads, even if a late SDK enables reporting.
      let local = false;
      const hosted =
        isCrazyGames(location.href) || isCrazyGames(document.referrer) || window.parent !== window;
      const timer = setTimeout(
        () => {
          local = true;
          resolve();
        },
        hosted ? 4000 : 1200,
      );
      const done = () => {
        clearTimeout(timer);
        resolve();
      };
      async function init() {
        try {
          const cg = window.CrazyGames.SDK;
          await cg.init();
          if (!['crazygames', 'local'].includes(cg.environment)) return;
          sdk = cg;
          if (!local)
            try {
              const db = sdk.data;
              db.getItem(key); // A disabled data module throws even when present.
              store = db;
            } catch {}
          try {
            settings(sdk.game.settings);
          } catch {}
          report('addSettingsChangeListener', settings);
          if (!started && document.readyState !== 'complete') {
            report('loadingStart');
            addEventListener('load', () => report('loadingStop'), { once: true });
          }
          sync();
        } catch {
        } finally {
          done();
        }
      }
      if (window.CrazyGames?.SDK) {
        init();
        return;
      }
      const s = document.createElement('script');
      s.src = 'https://sdk.crazygames.com/crazygames-sdk-v3.js';
      s.onload = init;
      s.onerror = done;
      document.head.appendChild(s);
    });
  }
  window.cityHost = {
    ready: connect(),
    get muted() {
      return muted;
    },
    get recovered() {
      return recovered;
    },
    get portal() {
      return portal;
    },
    get rewardSDK() {
      return sdk;
    },
    load() {
      try {
        lastRaw = (store || localStorage).getItem(key) ?? null;
        // Compare against the actual primary, but migrate only a decoded profile.
        recovered = false;
        validRaw = lastRaw;
        let data;
        try {
          data = decode(lastRaw);
        } catch {
          validRaw = (store || localStorage).getItem(backupKey) ?? null;
          data = lastRaw === null && validRaw === null ? {} : decode(validRaw);
          recovered = validRaw !== null;
        }
        readFailed = false;
        return data;
      } catch {
        readFailed = true;
        return memory.save || {};
      }
    },
    commitWorld(data) {
      try {
        const db = store || localStorage,
          backup = key + '.before-world.1',
          raw = db.getItem(key);
        if (readFailed || (raw ?? null) !== lastRaw) return false;
        if (validRaw != null && db.getItem(backup) == null) {
          db.setItem(backup, validRaw);
          if (db.getItem(backup) !== validRaw) return false;
        }
        const json = JSON.stringify(data);
        db.setItem(key, json);
        lastRaw = validRaw = json;
        memory.save = data;
        try {
          db.setItem(backupKey, json);
        } catch {}
        return true;
      } catch {
        return false;
      }
    },
    save(data) {
      memory.save = data;
      if (readFailed) return false;
      try {
        const db = store || localStorage;
        if ((db.getItem(key) ?? null) !== lastRaw) return false;
        if (
          data.fuelBook &&
          validRaw &&
          !db.getItem(key + '.before-fuel.1') &&
          !JSON.parse(validRaw).fuelBook
        ) {
          db.setItem(key + '.before-fuel.1', validRaw);
        }
        const json = JSON.stringify(data);
        if (json === lastRaw) return true;
        db.setItem(key, json);
        lastRaw = validRaw = json;
        try {
          db.setItem(backupKey, json);
        } catch {}
        return true;
      } catch {
        return false;
      }
    },
    play(value) {
      playing = value;
      if (value) started = true;
      sync();
    },
    complete(n, total) {
      report('reportGameCompletedPercentage', Math.min(100, Math.round((n * 100) / total)));
      if (n === total) report('happytime');
    },
  };
})();
