/**
 * ignition.js — Engine ignition.
 * Controls realistic vehicle starting and stopping.
 * Beginner guide: docs/CODE_GUIDE.md. Script load order is defined in web/index.html.
 */
// Ignition and restraint state belongs to the current vehicle, never to the save.
globalThis.Ignition = (() => {
  'use strict';
  const available = (g) => !!(g?.roam && g.tx && !g.over);
  const powered = (g) => !g?.ignition || g.ignition.state === 'RUNNING';
  const empty = (g) => !!g.settings?.fuel && g.trip?.fuel <= 0;
  const startup = (g) =>
    g.bodyType === 'bus'
      ? 1.9
      : g.bodyType === 'van'
        ? 1.26
        : ([0.8, 0.69, 1.08, 0.57][g.car] ?? 1);
  const volume = (o) =>
    Number.isFinite(o.volume) ? Math.min(1, Math.max(0, o.volume / 100)) : 0.75;
  function sound(g, name, seconds = 0, belt = false) {
    const s = g.ignition,
      o = belt ? s.seatBelt : s.engine;
    if (o.soundEnabled === false || !volume(o)) return;
    if (!belt && (name === 'shutdown' ? o.shutdownSound : o.startupSound) === false) return;
    s.play(name, { bodyType: g.bodyType, car: g.car, duration: seconds, volume: volume(o) });
  }
  function hint(g, text) {
    const s = g.ignition;
    if (!text || g.t < s.nextHint) return;
    s.notify(text);
    s.nextHint = g.t + 2;
  }
  function clearWarning(s) {
    s.warning = false;
    s.unbelted = 0;
    s.nextChime = 5;
  }
  function setBelt(g, belt, click = true) {
    const s = g.ignition;
    if (s.belt === belt) return;
    s.belt = belt;
    clearWarning(s);
    if (click) sound(g, belt ? 'buckle' : 'unbuckle', 0, true);
  }
  function buckle(g) {
    const s = g?.ignition;
    if (!s?.seatBelt.enabled || !g.seated || g.over || g.t < s.beltAt) return false;
    s.beltAt = g.t + 0.25;
    setBelt(g, !s.belt);
    return true;
  }
  function reminder(g, dt) {
    const s = g.ignition,
      b = s.seatBelt;
    if (!b.enabled || !b.reminderEnabled || s.belt || !powered(g) || !g.seated) {
      clearWarning(s);
      return;
    }
    const speed = g.speed * 3.6,
      limit = b.warningSpeed || 15;
    if (speed < limit - 2) {
      clearWarning(s);
      return;
    }
    if (speed < limit && !s.unbelted) return;
    s.unbelted += dt;
    s.warning = s.unbelted >= 5 && s.unbelted < 35;
    if (s.warning && s.unbelted >= s.nextChime) {
      sound(g, 'beltWarning', 0, true);
      s.nextChime += 3;
    }
  }
  function off(g) {
    const s = g.ignition;
    s.state = 'OFF';
    s.elapsed = 0;
    g.tx.rpm = 0;
    g.tx.armed = false;
    clearWarning(s);
  }
  function resetVehicle(g) {
    const s = g.ignition,
      t = g.tx;
    s.car = g.car;
    s.body = g.bodyType;
    s.changed = false;
    s.wasSeated = g.seated;
    s.autoEntry = g.seated;
    s.startAt = s.beltAt = s.nextHint = 0;
    if (s.mode === 'Classic' || !g.stopped) {
      s.state = 'RUNNING';
      t.rpm = t.rpm || t.idle;
    } else off(g);
    if (g.seated && s.mode === 'Realistic' && s.state === 'OFF') {
      // New, stationary vehicles start in a safe range. Never reverse motion here.
      if (!g.reverse) {
        t.pos = t.type === 'Manual' ? 'N' : 'P';
        t.armed = false;
      }
    }
    setBelt(g, !!(s.seatBelt.enabled && s.seatBelt.autoFasten && g.seated), false);
  }
  function configure(g, options, play, notify) {
    if (!available(g)) return;
    const e = options?.engine || {},
      b = options?.seatBelt || {};
    const mode = ['Realistic', 'Assisted'].includes(e.mode) ? e.mode : 'Classic';
    const s = (g.ignition ??= {
      state: 'RUNNING',
      belt: false,
      unbelted: 0,
      warning: false,
      nextChime: 5,
    });
    const first = !s.mode;
    s.engine = e;
    s.seatBelt = b;
    s.mode = mode;
    s.play = play;
    s.notify = notify;
    if (first || s.car !== g.car || s.body !== g.bodyType) resetVehicle(g);
    if (mode === 'Classic') {
      s.state = 'RUNNING';
      g.tx.rpm = g.tx.rpm || g.tx.idle;
    }
    if (s.state === 'OFF' || s.state === 'ACCESSORY' || s.state === 'IGNITION ON') g.tx.rpm = 0;
    if (!b.enabled) setBelt(g, false, false);
    else if (b.autoFasten && !s.autoFasten && g.seated) setBelt(g, true, false);
    s.autoFasten = b.enabled && b.autoFasten;
    if (!b.enabled || !b.reminderEnabled) clearWarning(s);
  }
  function begin(g) {
    const s = g.ignition,
      t = g.tx;
    if (!g.stopped || empty(g)) return false;
    s.state = 'STARTING';
    s.elapsed = 0;
    s.duration = startup(g);
    t.rpm = 0;
    t.armed = false;
    g.cruise = 0;
    sound(g, 'starter', s.duration);
    return true;
  }
  function shutdown(g) {
    const s = g.ignition;
    s.state = 'STOPPING';
    s.elapsed = 0;
    s.initialRPM = g.tx.rpm;
    // An old held pedal must not restart a deliberately stopped vehicle.
    s.awaitRelease = true;
    g.tx.armed = false;
    g.cruise = 0;
    clearWarning(s);
    sound(g, 'shutdown', 0.5);
  }
  function press(g) {
    const s = g?.ignition,
      t = g?.tx;
    if (!available(g) || !g.seated || !s || s.mode === 'Classic' || g.t < s.startAt) return false;
    if (s.state === 'STARTING' || s.state === 'STOPPING') return false;
    if (!g.stopped) {
      hint(g, 'Stop the vehicle before using the ignition');
      return false;
    }
    s.startAt = g.t + 0.28;
    if (powered(g)) {
      shutdown(g);
      return true;
    }
    if (s.mode === 'Realistic') {
      if (s.engine.requireBrake !== false && !g.stopping) {
        s.state = s.state === 'OFF' ? 'ACCESSORY' : s.state === 'ACCESSORY' ? 'IGNITION ON' : 'OFF';
        sound(g, 'ignitionClick');
        hint(g, 'Hold Brake and press Start to run the engine');
        return true;
      }
      const manual = t.type === 'Manual';
      if (t.pos !== 'N' && (manual || t.pos !== 'P')) {
        hint(g, manual ? 'Select Neutral to start' : 'Select Parking or Neutral to start');
        return false;
      }
    }
    if (empty(g)) {
      hint(g, 'Empty tank · Use the free reserve');
      return false;
    }
    return begin(g);
  }
  function suspend(g) {
    const s = g?.ignition;
    if (!s) return;
    if (s.state === 'STARTING' || s.state === 'STOPPING') off(g);
    s.warning = false;
  }
  function door(g, changed) {
    const s = g.ignition;
    if (g.driver === 'exit') {
      if (s.belt && !s.seatBelt.autoRelease) hint(g, 'Seat belt released for exit');
      setBelt(g, false);
      clearWarning(s);
      if (s.mode !== 'Classic' && (s.engine.autoStopOnExit || !powered(g))) {
        if (powered(g)) sound(g, 'shutdown', 0.5);
        off(g);
      }
      s.wasSeated = false;
    } else if (changed) s.changed = true;
  }
  // Called before the existing transmission step. Returning false leaves
  // steering, brake, coasting, collisions and the driver's raw pedal intact.
  function tick(g, dt) {
    const s = g.ignition,
      t = g.tx;
    if (!g.seated) return false;
    const entry = s.changed || !s.wasSeated || s.car !== g.car || s.body !== g.bodyType;
    if (s.changed || s.car !== g.car || s.body !== g.bodyType) resetVehicle(g);
    else if (entry) {
      s.wasSeated = true;
      if (s.seatBelt.enabled && s.seatBelt.autoFasten) setBelt(g, true);
    }
    if (s.seatBelt.enabled) reminder(g, dt);
    if (s.mode === 'Classic') {
      s.autoEntry = false;
      if (empty(g)) {
        s.state = 'OFF';
        t.rpm = 0;
        g.gas = false;
        g.cruise = 0;
        return false;
      }
      s.state = 'RUNNING';
      return true;
    }
    if (!g.gas && !g.rawGas) s.awaitRelease = false;
    if (powered(g)) {
      if (!empty(g)) return true;
      shutdown(g);
    }
    if (s.state === 'STARTING') {
      if (empty(g) || !g.stopped) off(g);
      else {
        s.elapsed += dt;
        const progress = Math.min(1, s.elapsed / s.duration);
        // Starter coupling turns the crank slowly until ignition catches.
        t.rpm =
          t.idle *
          (0.28 * Math.min(1, progress * 6) + 0.72 * Math.max(0, (progress - 0.72) / 0.28));
        if (progress >= 1) {
          s.state = 'RUNNING';
          t.rpm = t.idle;
          s.startAt = g.t + 0.4;
          t.inhibit = !!(g.gas || g.rawGas);
          sound(g, 'engineStarted');
          if (t.inhibit) hint(g, 'Engine started · Release gas before driving');
        }
      }
    } else if (s.state === 'STOPPING') {
      s.elapsed += dt;
      t.rpm = s.initialRPM * Math.max(0, 1 - s.elapsed / 0.5);
      if (s.elapsed >= 0.5) off(g);
    } else if ((g.gas && !s.awaitRelease) || s.autoEntry || entry) {
      if (s.mode === 'Assisted' && s.engine.autoStart !== false && g.stopped && !empty(g)) begin(g);
      else if (g.gas)
        hint(g, empty(g) ? 'Empty tank · Use the free reserve' : 'Start the engine to accelerate');
    }
    s.autoEntry = false;
    t.armed = false;
    g.gas = false;
    g.cruise = 0;
    return false;
  }
  return { available, powered, configure, press, buckle, tick, door, suspend };
})();
