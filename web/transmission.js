/**
 * transmission.js — Gearbox.
 * Handles automatic and manual gear selection.
 * Beginner guide: docs/CODE_GUIDE.md. Script load order is defined in web/index.html.
 */
// Pure drivetrain state. Road speed is always a magnitude. reverse carries
// the direction of motion even while a reversing car rolls in Neutral.
globalThis.Transmission = (() => {
  'use strict';
  const options = {
    mode: [
      'Realism',
      ['Classic', 'Normal', 'Realistic'],
      'Classic keeps the original pedal response and quick reverse.',
    ],
    type: [
      'Transmission',
      ['Automatic', 'Manual'],
      'Default forward range. D shifts automatically. M uses − and +.',
    ],
    creep: [
      'Creep',
      [false, true],
      'Realistic only. Release the brake after engaging D or R to move slowly.',
    ],
    lock: [
      'Brake interlock',
      [true, false],
      'Require the brake to leave P. Always active in Realistic.',
    ],
    park: ['Auto Park on exit', [false, true], 'Engage P when leaving a stopped vehicle.'],
    drag: ['Engine braking', [true, false], 'Extra drag in gear when coasting outside Classic.'],
    threshold: [
      'Stop tolerance · km/h',
      [0, 0.2, 0.5],
      'Allow a braked shift at walking crawl. Motion must stop before engagement.',
    ],
    rpm: [
      'RPM display',
      [true, false],
      'Red marks the rev limit. The arrow suggests a manual shift.',
    ],
    sound: ['Shift sounds', [true, false], 'Mechanical selector and gear changes.'],
    beep: ['Reverse warning', [false, true], 'Periodic reversing tone.'],
    camera: ['Rear camera', [true, false], 'Use the rear view in races and 3D Free Roam.'],
    buzz: ['Shift vibration', [false, true], 'On devices with browser vibration support.'],
    layout: [
      'Selector',
      ['Compact', 'Expanded'],
      'Tap the chevron for all gears. Slide across the strip and release to shift.',
    ],
    side: [
      'Strip position',
      ['Auto', 'Left', 'Right', 'Center'],
      'Uses the nearest available space clear of driving controls.',
    ],
    size: ['Button size', ['Standard', 'Large', 'Small'], 'Automatically fits smaller screens.'],
    opacity: ['Opacity · %', [95, 100, 70, 85], 'Adjust selector visibility.'],
    keys: [
      'Keyboard',
      ['Letters', 'Numbers'],
      '1–5 (or numpad 1–5) select P R N D M. Letters mode also supports B/N/J/K. R toggles reverse; Shift+R opens the selector. Shift+4 applies brake and selects Drive from stopped Park. Z/C or −/+ shift.',
    ],
  };
  function read(raw, legacy = false) {
    const result = {};
    for (const [k, [, list]] of Object.entries(options))
      result[k] = list.includes(raw?.[k]) ? raw[k] : list[0];
    if (!raw?.type && legacy) result.type = 'Manual';
    // Earlier Manual applied only to advanced Free Roam.
    if (raw?.worldOnly || (!raw?.type && legacy)) result.worldOnly = true;
    return result;
  }
  function rows(o, choice) {
    let html = '<p class="groupLabel">Transmission</p>';
    for (const [key, [name, list, hint]] of Object.entries(options)) {
      if ((key === 'creep' && o.mode !== 'Realistic') || (key === 'drag' && o.mode === 'Classic'))
        continue;
      const value = key === 'lock' && o.mode === 'Realistic' ? true : o[key];
      if (key === 'lock' && o.mode === 'Realistic') {
        html += '<small>Brake interlock is required in Realistic.</small>';
        continue;
      }
      const flag = typeof value === 'boolean';
      html += choice(
        'tx-' + key,
        name + ' · ' + (flag ? (value ? 'On' : 'Off') : value),
        hint,
        flag ? value : undefined,
      );
    }
    return html + choice('tx-reset', 'Reset transmission', 'Keep wheel settings and progress.');
  }
  function edit(s, k) {
    if (k === 'reset') {
      s.transmission = read();
      return;
    }
    const a = options[k][1],
      t = s.transmission;
    if (k === 'type') delete t.worldOnly;
    t[k] = a[(a.indexOf(t[k]) + 1) % a.length];
  }
  // Redline road speeds represent effective wheel circumference and total gear reduction.
  // The original advanced manual limits are retained for Classic.
  const classic = [0, 11, 19, 27, 35, 48],
    ratios = [0, 0.27, 0.46, 0.65, 0.84, 1.09];
  const cap = (t, n) => (t.legacy ? classic[n] : t.top * ratios[n]);
  function profile(g, t) {
    const bus = g.bodyType === 'bus',
      van = g.bodyType === 'van';
    t.car = g.car;
    t.body = g.bodyType;
    t.top = g.roam
      ? (bus ? 25 : van ? 31 : [39, 36, 34, 42][g.car] || 36) *
        (g.world && Drive.advanced(g) && Drive.installed(g, 1) ? 1.08 : 1)
      : g.endless
        ? 66
        : Chase.routes[g.city].speed;
    t.red = bus ? 2900 : van ? 4400 : [7200, 7800, 6100, 8000][g.car] || 6500;
    t.idle = bus ? 580 : van ? 720 : 850;
    t.legacy = t.o.mode === 'Classic' && !!g.world && Drive.advanced(g);
  }
  function match(g, t) {
    let n = 1;
    while (n < 5 && g.speed > cap(t, n) * 0.88) n++;
    return n;
  }
  function configure(g, o, sound, notify) {
    const old = g.tx,
      type = o.worldOnly && !(g.world && Drive.advanced(g)) ? 'Automatic' : o.type;
    const t = (g.tx = old || {
      pos: type === 'Manual' ? 'M' : 'D',
      gear: 1,
      last: -10,
      auto: -10,
      beep: -10,
      inhibit: false,
      armed: false,
      cut: 0,
      rpm: 0,
      warn: -10,
      braked: false,
      limit: Infinity,
      torque: 1,
    });
    const change = old && t.type !== type;
    t.type = type;
    t.o = o;
    t.sound = sound;
    t.notify = notify;
    profile(g, t);
    if (change && (t.pos === 'D' || t.pos === 'M')) {
      t.pos = type === 'Manual' ? 'M' : 'D';
      t.gear = match(g, t);
    }
    if (!t.rpm && (!g.ignition || Ignition.powered(g))) t.rpm = t.idle;
    g.manualGear = t.gear;
  }
  function warn(g, msg) {
    const t = g.tx;
    if (t.message !== msg || g.t - t.warn > 1.7) {
      t.notify(msg);
      t.message = msg;
      t.warn = g.t;
    }
    return false;
  }
  function refusal(g, k) {
    const t = g.tx,
      o = t.o,
      stop = g.stopped || (!g.air && g.stopping && g.speed * 3.6 <= o.threshold);
    if (!g.seated || g.over || g.air) return 'Gear unavailable right now';
    if (g.ignition?.state === 'STARTING' || g.ignition?.state === 'STOPPING')
      return 'Wait for ignition';
    if (k === '+' || k === '-') {
      if (t.pos !== 'M') return 'Select M to shift manually';
      const n = t.gear + (k === '+' ? 1 : -1);
      if (n < 1 || n > 5 || g.speed > cap(t, n)) return 'Gear unavailable at this speed';
      return '';
    }
    if (!['P', 'R', 'N', 'D', 'M'].includes(k)) return 'Unknown gear';
    if (t.pos === k) return '';
    if (k === 'P' && !stop) return 'Stop the vehicle before selecting Parking';
    if (k === 'R' && !stop) return 'Stop before selecting Reverse';
    if (g.reverse && !stop && (k === 'D' || k === 'M')) return 'Stop before changing direction';
    if (!g.stopped && !stop && t.pos === 'P') return 'Stop the vehicle first';

    if (
      !g.stopping &&
      ((t.pos === 'P' && (o.lock || o.mode === 'Realistic')) ||
        (k === 'P' && o.mode === 'Realistic'))
    )
      return 'Press the brake to change gear';
    return '';
  }
  function shift(g, n) {
    const t = g.tx,
      up = n > t.gear;
    t.gear = g.manualGear = n;
    t.auto = g.t;
    if (t.o.mode !== 'Classic') t.cut = 0.14;
    if (t.o.sound) t.sound(up ? 'upshift' : 'downshift');
  }
  function select(g, k) {
    const t = g.tx;
    if (!t || !g.seated) return false;
    const err = refusal(g, k);
    if (err) return warn(g, err);
    if (t.pos === k) return true;
    if (g.t - t.last < 0.21) return warn(g, 'Wait briefly before changing gear');
    t.last = g.t;
    if (k === '+' || k === '-') shift(g, t.gear + (k === '+' ? 1 : -1));
    else {
      const was = t.pos,
        forward = k === 'D' || k === 'M';
      if ((k === 'R' || k === 'P' || (forward && g.reverse)) && !g.stopped) {
        g.speed = g.pace = 0;
      }
      if (k !== 'N' && g.reverse !== (k === 'R')) g.shift();
      if (!forward || was === 'N' || was === 'P' || was === 'R') {
        g.cruise = 0;
        if (!forward) g.power = 0;
        t.inhibit = forward || k === 'R' ? !!(g.gas || g.rawGas) : false;
        t.armed = !!g.stopping;
        if (!g.roam) g.pace = Math.min(g.pace, g.speed);
      }
      t.cut = 0;
      t.pos = k;
      t.braked = k === 'P' && g.stopping;
      if (k === 'P') {
        g.yawRate = 0;
        g.pace = 0;
        g.target = g.lane;
      }
      if (forward) {
        t.gear = g.manualGear = match(g, t);
        t.auto = g.t;
      }
      if (t.o.sound) t.sound('select' + k);
    }
    if (t.o.buzz && globalThis.navigator?.vibrate)
      try {
        navigator.vibrate(12);
      } catch {}
    return true;
  }
  function exit(g) {
    const t = g.tx;
    t.pos = t.o.park || t.pos === 'P' ? 'P' : t.type === 'Manual' ? 'M' : 'D';
    t.gear = g.manualGear = 1;
    t.armed = t.inhibit = t.braked = false;
    t.cut = 0;
    g.cruise = 0;
  }
  function before(g, dt) {
    const t = g.tx,
      o = t.o;
    t.gas = g.gas;
    t.torque = 1;
    t.limit = Infinity;
    if (!g.seated) return;
    if (t.car !== g.car || t.body !== g.bodyType) {
      profile(g, t);
      t.gear = g.manualGear = match(g, t);
      t.armed = false;
    }
    if (t.pos === 'N' && g.stopped) g.reverse = false;
    if (g.ignition && !Ignition.tick(g, dt)) return;
    const free = t.pos === 'P' || t.pos === 'N',
      manual = t.pos === 'M';
    if (!g.gas && !g.rawGas) t.inhibit = false;
    if (g.stopping) t.armed = true;
    if (free) {
      if (g.gas) warn(g, t.pos === 'N' ? 'Vehicle is in Neutral' : 'Shift to Drive to accelerate');
      g.gas = false;
      g.cruise = 0;
    } else if (t.inhibit) g.gas = false;
    const load = g.gas || g.cruise > g.speed;
    if (t.pos === 'D' && g.t - t.auto > 0.34 && !g.air) {
      const n = t.gear;
      if (n < 5 && g.speed >= cap(t, n) * (load ? 0.91 : 0.76)) shift(g, n + 1);
      else if (n > 1 && g.speed < cap(t, n - 1) * (load ? 0.73 : 0.52)) shift(g, n - 1);
    }
    if (t.pos === 'R' && o.beep && g.t - t.beep >= 1.1) {
      t.sound('reverseTone');
      t.beep = g.t;
    }
    if (
      !free &&
      !t.inhibit &&
      o.mode === 'Realistic' &&
      o.creep &&
      t.armed &&
      !manual &&
      !g.stopping &&
      !g.handbrake &&
      !g.gas &&
      !g.cruise &&
      g.speed < 1.22 &&
      !g.air &&
      !g.trip?.empty
    ) {
      g.gas = true;
      t.torque = 0.12;
    }
    if (manual) {
      t.limit = cap(t, t.gear);
      if (g.speed >= t.limit) {
        g.gas = false;
        g.cruise = 0;
      }
      if (!t.legacy) t.torque *= Math.min(1, 0.32 + (g.speed / t.limit) * 2.2 + 1 / t.gear);
    }
    if (t.cut > 0) {
      t.cut = Math.max(0, t.cut - dt);
      t.torque *= 1 - 0.62 * Math.sin((Math.PI * t.cut) / 0.14);
    }
    if (
      !free &&
      o.mode !== 'Classic' &&
      o.drag &&
      !load &&
      !g.stopping &&
      !g.handbrake &&
      !g.gas &&
      !g.air &&
      !g.power
    ) {
      g.speed = Math.max(0, g.speed - (dt * (0.18 + g.speed * 0.028)) / Math.sqrt(t.gear));
    }
    const rail = t.pos === 'R' ? (g.roam ? 8 : 10) : cap(t, t.gear);
    const rpm = free
      ? t.idle + (g.stopping || !t.gas ? 0 : (t.red - t.idle) * (t.pos === 'P' ? 0.48 : 0.94))
      : Math.max(t.idle + (g.gas ? 480 : 0), (g.speed * t.red) / rail);
    t.rpm += (Math.min(t.red, rpm) - t.rpm) * (1 - Math.exp(-dt * (free ? 6 : 14)));
  }
  function after(g) {
    const t = g.tx;
    g.gas = t.gas && g.seated;
    if (g.seated) g.gearNumber = t.gear;
  }
  return { read, edit, rows, configure, select, refusal, exit, before, after };
})();

// Reflow only when the HUD changes, never while dragging the lever.
if (typeof document !== 'undefined')
  globalThis.GearPanel = (() => {
    const root = document.querySelector('#race'),
      gear = document.querySelector('#gear'),
      panel = document.querySelector('#ranges');
    const label = gear.querySelector('b'),
      detail = gear.querySelector('small'),
      meter = gear.querySelector('em');
    const names = {
      P: 'Park',
      R: 'Reverse',
      N: 'Neutral',
      D: 'Drive',
      M: 'Manual',
      '-': 'Shift down',
      '+': 'Shift up',
    };
    const keys = ['P', 'R', 'N', 'D', 'M', '-', '+'];
    const buttons = keys.map((k) => {
      const b = document.createElement('button');
      b.dataset.range = k;
      b.setAttribute('aria-label', names[k]);
      b.textContent = k === '-' ? '−' : k;
      panel.appendChild(b);
      return b;
    });
    const blockers = Array.from(
      root.querySelectorAll(
        '#dash button,#speed,#rim,#slider,#coach,#callout,#progress,#heat,#routeMap,#rules,.scores,#gps,#driveTools',
      ),
    ).filter((b) => !panel.contains(b) && !b.closest('#signalBar'));
    let open = false,
      layout = '',
      owner = null,
      current = '',
      base = false,
      startX,
      startY,
      drag = false,
      parkDrive = null;
    function setParkDrive(fn) {
      parkDrive = fn;
    }
    function parkOffer(g) {
      return (
        !!parkDrive &&
        g.tx.pos === 'P' &&
        (g.tx.o.lock || g.tx.o.mode === 'Realistic') &&
        g.stopped &&
        !g.stopping &&
        typeof matchMedia === 'function' &&
        matchMedia('(pointer: fine)').matches
      );
    }
    function attr(el, key, value) {
      if (el.getAttribute(key) !== value) el.setAttribute(key, value);
    }
    function place(o) {
      const bounds = root.getBoundingClientRect(),
        edge = parseFloat(getComputedStyle(gear).getPropertyValue('paddingLeft')) || 0;
      const pad = root.querySelector('.pad').getBoundingClientRect();
      const margin = Math.max(8, Math.min(pad.left, bounds.width - pad.right, 30), edge);
      const bottom = Math.min(bounds.bottom, pad.bottom || bounds.bottom);
      const blocks = blockers
        .map((b) => b.getBoundingClientRect())
        .filter((b) => b.width && b.height);
      const preferred =
        o.side === 'Auto'
          ? root.classList.contains('swap')
            ? 0.25
            : 0.75
          : { Left: 0.17, Right: 0.83, Center: 0.5 }[o.side];
      const n = buttons[5].hidden ? 5 : 7;
      const fit = { Standard: 44, Large: 52, Small: 38 }[o.size];
      let best = Infinity,
        found;
      for (const size of [fit, 38, 32, 28]) {
        if (size > fit) continue;
        const h = size + 10,
          w = n * size + 10;
        if (w + margin * 2 > bounds.width) continue;
        const xs = [bounds.width * preferred - w / 2, margin, bounds.width - margin - w];
        const ys = [bottom - h - 6];
        for (const b of blocks) {
          xs.push(b.right + 6, b.left - w - 6);
          ys.push(b.top - h - 7);
        }
        for (const y of ys) {
          if (y < bounds.top + margin || y + h > bottom) continue;
          for (const x0 of xs) {
            const x = Math.max(margin, Math.min(bounds.width - w - margin, x0));
            const cost =
              Math.abs(x + w / 2 - bounds.width * preferred) * 0.55 +
              bottom -
              y -
              h +
              (fit - size) * 6;
            if (
              cost >= best ||
              blocks.some(
                (b) =>
                  x < b.right + 4 && x + w > b.left - 4 && y < b.bottom + 4 && y + h > b.top - 4,
              )
            )
              continue;
            found = { x, y, size };
            best = cost;
          }
        }
        if (found) break;
      }
      if (!found) {
        panel.hidden = true;
        return false;
      }
      panel.style.left = found.x + 'px';
      panel.style.top = found.y + 'px';
      panel.style.setProperty('--cell', found.size + 'px');
      return true;
    }
    function choose(k) {
      current = k;
      for (const b of buttons) b.classList.toggle('aim', b.dataset.range === k);
    }
    function cancel() {
      owner = null;
      choose('');
      base = false;
      drag = false;
    }
    function close() {
      cancel();
      panel.hidden = true;
      open = false;
      layout = '';
      attr(gear, 'aria-expanded', 'false');
    }
    function configured(o) {
      close();
      open = o.layout === 'Expanded';
      panel.style.opacity = gear.style.opacity = o.opacity / 100;
    }
    function show(g, playing = true) {
      const t = g.tx,
        o = t.o,
        k = t.pos,
        manual = k === 'M';
      if (!playing || !g.seated || g.over) {
        if (!gear.hidden || open) {
          gear.hidden = true;
          close();
        }
        return;
      }
      if (gear.hidden && o.layout === 'Expanded') open = true;
      if (gear.hidden) gear.hidden = false;
      if (gear.disabled) gear.disabled = false;
      const name = k + ('DM'.includes(k) ? t.gear : '');
      const suggest =
        manual && t.gear < 5 && t.rpm > t.red * 0.84
          ? ' ↑'
          : manual && t.gear > 1 && t.rpm < t.red * 0.32
            ? ' ↓'
            : '';
      if (meter.parentElement.hidden === o.rpm) meter.parentElement.hidden = !o.rpm;
      const text = g.handbrake
        ? 'H · BRAKE'
        : o.rpm
          ? Math.round(t.rpm / 50) * 50 + ' RPM'
          : names[k];
      if (label.textContent !== name + suggest) label.textContent = name + suggest;
      if (detail.textContent !== text) detail.textContent = text;
      const scale = Math.min(1, t.rpm / t.red).toFixed(2);
      if (meter.dataset.level !== scale) {
        meter.dataset.level = scale;
        meter.style.transform = 'scaleX(' + scale + ')';
      }
      if (gear.dataset.range !== k) {
        gear.dataset.range = k;
        gear.classList.toggle('reverse', k === 'R');
      }
      attr(gear, 'aria-label', names[k] + ' ' + text + '. Open gear selector');
      attr(
        gear,
        'title',
        names[k] +
          ' · redline ' +
          t.red +
          ' RPM · Click to select P R N D M · Shift+R opens selector · 1–5 select gears',
      );
      if (!open) {
        if (!panel.hidden) panel.hidden = true;
        attr(gear, 'aria-expanded', 'false');
        return;
      }
      for (const b of buttons) {
        const v = b.dataset.range;
        if (v === 'D') {
          const assist = parkOffer(g);
          attr(b, 'data-brake-assist', String(assist));
          attr(b, 'aria-label', assist ? 'Apply brake and select Drive' : 'Drive');
          const text = assist ? 'Brake + D' : 'D';
          if (b.textContent !== text) b.textContent = text;
        }
        if (v === '-' || v === '+') {
          if (b.hidden === manual) b.hidden = !manual;
        }
        attr(b, 'aria-pressed', String(v === k));
        const refusal = Transmission.refusal(g, v);
        const offered =
          v === 'D' &&
          parkOffer(g) &&
          !g.rawGas &&
          !g.gas &&
          refusal === 'Press the brake to change gear';
        attr(
          b,
          'aria-disabled',
          String(!!((refusal && !offered) || (v === 'D' && parkOffer(g) && (g.rawGas || g.gas)))),
        );
      }
      const signature = [
        innerWidth,
        innerHeight,
        k,
        g.stopped,
        g.patrol?.active,
        root.className,
        root.querySelector('#carTools').hidden,
        root.querySelector('#hail').hidden,
        root.querySelector('#coach').textContent.length,
        root.querySelector('#power').hidden,
        root.querySelector('#service').hidden,
        root.querySelector('#callout').hidden,
      ].join('|');
      if (layout !== signature && owner === null) {
        panel.hidden = false;
        layout = signature;
        if (!place(o)) {
          open = false;
          layout = '';
          t.notify('Close vehicle tools to make room for gears');
        }
      }
      attr(gear, 'aria-expanded', String(!panel.hidden));
    }
    function toggle(g) {
      if (open) close();
      else {
        open = true;
        layout = '';
        show(g);
      }
    }
    function down(e, g) {
      if (!gear.contains(e.target) && !panel.contains(e.target)) return false;
      e.preventDefault();
      if (owner !== null || !g.seated) return true;
      base = gear.contains(e.target);
      const origin = base ? gear : panel;
      startX = e.clientX;
      startY = e.clientY;
      const quick =
        e.pointerType !== 'mouse' &&
        base &&
        g.tx.o.mode === 'Classic' &&
        g.stopped &&
        !e.target.closest('.expandGear') &&
        'DR'.includes(g.tx.pos) &&
        !open;
      if (quick) {
        Transmission.select(g, g.tx.pos === 'R' ? (g.tx.type === 'Manual' ? 'M' : 'D') : 'R');
        show(g);
        return true;
      }
      if (base && !open) {
        toggle(g);
        if (!open) return true;
      } else if (base) {
        toggle(g);
        return true;
      }
      owner = e.pointerId;
      try {
        origin.setPointerCapture(owner);
      } catch {}
      if (!base) choose(e.target.closest('[data-range]')?.dataset.range || '');
      return true;
    }
    function move(e) {
      if (e.pointerId !== owner) return false;
      if (Math.hypot(e.clientX - startX, e.clientY - startY) > 5) drag = true;
      const b = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-range]');
      choose(b && panel.contains(b) ? b.dataset.range : '');
      return true;
    }
    function end(e, g) {
      if (owner !== e.pointerId) return false;
      // Captured pointerup targets the strip, not the actual gear button.
      // Resolve the final physical mouse position, including nested button content.
      const hit =
        e.pointerType === 'mouse' && e.type === 'pointerup'
          ? document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-range]')
          : null;
      const k =
        e.pointerType === 'mouse' ? (hit && panel.contains(hit) ? hit.dataset.range : '') : current;
      const doShift = e.type === 'pointerup' && k && (!base || drag);
      cancel();
      if (doShift) activate(g, k, k === 'D' && parkOffer(g));
      else show(g);
      return true;
    }
    function activate(g, k, assist = false) {
      const selected =
        assist && k === 'D' && parkDrive && g.tx.pos === 'P'
          ? parkDrive(g)
          : Transmission.select(g, k);
      if (selected && g.tx.o.layout === 'Compact' && k !== 'M' && k !== '+' && k !== '-') close();
      show(g);
    }
    function cancelPointer(id, g) {
      if (owner !== id) return false;
      cancel();
      show(g);
      return true;
    }
    function key(e, g) {
      const k = e.code;
      if (k === 'KeyR' && e.shiftKey) {
        e.preventDefault();
        if (!e.repeat) toggle(g);
        return true;
      }
      if ((k === 'Digit4' || k === 'Numpad4') && e.shiftKey && g.tx.pos === 'P' && parkDrive) {
        e.preventDefault();
        if (!e.repeat) activate(g, 'D', true);
        return true;
      }
      const nums = {
        Digit1: 'P',
        Digit2: 'R',
        Digit3: 'N',
        Digit4: 'D',
        Digit5: 'M',
        Numpad1: 'P',
        Numpad2: 'R',
        Numpad3: 'N',
        Numpad4: 'D',
        Numpad5: 'M',
      };
      // Reserve 1–5 in both keyboard modes; retain Letters preference for B/N/J/K.
      const cmd =
        { Equal: '+', Minus: '-', NumpadAdd: '+', NumpadSubtract: '-', KeyZ: '-', KeyC: '+' }[k] ||
        nums[k] ||
        (g.tx.o.keys === 'Letters' ? { KeyB: 'P', KeyN: 'N', KeyJ: 'D', KeyK: 'M' }[k] : undefined);
      if (!cmd) return false;
      e.preventDefault();
      if (!e.repeat) {
        Transmission.select(g, cmd);
        show(g);
      }
      return true;
    }
    return {
      show,
      configured,
      close,
      toggle,
      down,
      move,
      end,
      key,
      activate,
      cancelPointer,
      setParkDrive,
    };
  })();
