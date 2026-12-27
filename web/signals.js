/**
 * signals.js — Traffic signals.
 * Controls traffic light logic.
 * Beginner guide: docs/CODE_GUIDE.md. Script load order is defined in web/index.html.
 */
// The existing blinker value is directional intent for driving lessons.
// Indicator is the illuminated side for this frame. 2 lights both banks.
globalThis.CityIndicators = (() => {
  'use strict';
  const options = {
    enabled: [
      'Indicator controls',
      [true, false],
      'Q for left, X for right. Press again to cancel.',
    ],
    cancel: ['Automatic cancellation', [true, false], 'Finish the turn and straighten the wheel.'],
    angle: [
      'Turn threshold · °',
      [25, 35, 45, 15],
      'Equivalent wheel angle for arrows and slider.',
    ],
    center: ['Center tolerance · °', [8, 10, 5], 'Steering must settle inside this range.'],
    minimum: ['Minimum signal · s', [1, 1.5, 2], 'Applies to automatic cancellation.'],
    delay: ['Center delay · s', [0.4, 0.6, 0.8, 0.2], 'Keep the wheel straight for this long.'],
    taps: [
      'One-touch flashes',
      [0, 3, 5],
      'Off for regular toggle. Hold for continuous signaling.',
    ],
    rate: [
      'Flashes per minute',
      [90, 105, 120, 60, 75],
      'Shared clock for the car, dashboard and relay.',
    ],
    sound: ['Turn signal sound', [true, false], 'Synchronized tick and tock.'],
    volume: ['Relay volume · %', [60, 80, 100, 20, 40], 'Respects the game sound switch.'],
    hazard: ['Hazard sound', [true, false], 'Relay sound when both sides are active.'],
    dash: ['Dashboard arrows', [true, false], 'Show active signals in the speedometer.'],
    pin: [
      'Always visible',
      [true, false],
      'When off, open Vehicle controls in Free Roam. Race controls stay available.',
    ],
    side: [
      'Position',
      ['Auto', 'Left', 'Right', 'Center'],
      'Auto follows your steering side. Fits around other controls.',
    ],
    size: ['Button size', ['Standard', 'Large', 'Small'], 'Scales down on smaller screens.'],
    alpha: ['Opacity · %', [75, 90, 100, 60], 'Active lamps stay bright.'],
    key: ['Hazard shortcut', ['Y', 'U', 'I'], 'Press once for hazards and again to stop.'],
    buzz: ['Haptic feedback', [false, true], 'Short vibration on supported devices.'],
    emergency: [
      'Emergency hazards',
      [false, true],
      'After a severe impact or when the fuel runs out.',
    ],
    gps: ['GPS signal reminders', [false, true], 'Suggest a signal near a mapped turn.'],
  };
  function read(raw) {
    const o = {};
    for (const [k, [, list]] of Object.entries(options))
      o[k] = list.includes(raw?.[k]) ? raw[k] : list[0];
    return o;
  }
  function rows(o, choice) {
    let html = '<p class="groupLabel">Indicators and hazard lights</p>';
    for (const [k, [title, , hint]] of Object.entries(options)) {
      if (
        (!o.enabled && k !== 'enabled') ||
        (!o.cancel && ['angle', 'center', 'minimum', 'delay'].includes(k))
      )
        continue;
      const v = o[k],
        flag = typeof v === 'boolean';
      html += choice(
        'lamps-' + k,
        title + ' · ' + (flag ? (v ? 'On' : 'Off') : v || 'Off'),
        hint,
        flag ? v : undefined,
      );
    }
    return (
      html +
      choice(
        'lamps-reset',
        'Reset indicator settings',
        'Keep driving preferences and saved progress.',
      )
    );
  }
  function edit(s, k) {
    if (k === 'reset') {
      s.indicators = read();
      return;
    }
    const o = s.indicators,
      list = options[k][1];
    o[k] = list[(list.indexOf(o[k]) + 1) % list.length];
  }
  function configure(g, o, play) {
    const s = (g.lamps ??= { mode: 0, owner: null, empty: false });
    s.o = o;
    s.play = play;
    if (s.car === undefined) {
      s.car = g.car;
      s.body = g.bodyType;
    }
    if (!o.enabled || !s.mode) set(g, 0);
  }
  function lamp(g, on) {
    const s = g.lamps;
    g.indicator = on ? s.mode : 0;
    if (s.mode && (s.mode === 2 ? s.o.hazard : s.o.sound))
      s.play(on ? 'relayOn' : 'relayOff', s.o.volume);
  }
  function set(g, mode) {
    const s = g.lamps;
    s.mode = mode;
    s.age = s.phase = s.flashes = s.limit = s.travel = s.centered = 0;
    s.owner = null;
    s.yaw = g.yaw;
    s.lane = g.lane;
    s.armed = false;
    g.blinker = mode === 2 ? 0 : mode;
    lamp(g, !!mode);
  }
  function press(g, k, id) {
    const s = g.lamps;
    if (!s?.o.enabled || !g.seated || g.over) return;
    set(g, s.mode === k ? 0 : k);
    if (g.blinker && s.o.taps) s.owner = id;
    if (s.o.buzz && globalThis.navigator?.vibrate)
      try {
        navigator.vibrate(10);
      } catch {}
  }
  function release(g, id, canceled = false) {
    const s = g?.lamps;
    if (!s || s.owner === null || s.owner !== id) return;
    s.owner = null;
    if (canceled) set(g, 0);
    else if (s.age < 0.42) s.limit = s.o.taps;
  }
  function impact(g, strength) {
    const s = g?.lamps;
    if (s?.o.enabled && s.o.emergency && g.seated && strength >= 0.65 && s.mode !== 2) set(g, 2);
  }
  function tick(g, dt) {
    const s = g.lamps,
      o = s.o;
    const empty = !!g.trip?.empty;
    if (empty && !s.empty) impact(g, 1);
    s.empty = empty;
    if (s.car !== g.car || s.body !== g.bodyType) {
      if (s.car !== undefined) set(g, 0);
      s.car = g.car;
      s.body = g.bodyType;
    }
    if (!s.mode) return;
    s.age += dt;
    s.phase += (dt * o.rate) / 30;
    while (s.phase >= 1 - 1e-9) {
      s.phase -= 1;
      if (g.indicator) {
        lamp(g, false);
        s.flashes++;
      } else if (s.limit && s.flashes >= s.limit) {
        set(g, 0);
        return;
      } else lamp(g, true);
    }
    if (!g.blinker || !o.cancel || s.limit || s.owner !== null) return;
    const delta = g.yaw - s.yaw;
    s.yaw = g.yaw;
    if (
      !g.seated ||
      g.reverse ||
      g.speed < 1.5 ||
      g.handbrake ||
      g.trip?.bay ||
      g.tx?.pos === 'P'
    ) {
      s.travel = s.centered = 0;
      s.armed = false;
      s.lane = g.lane;
      return;
    }
    const steering = g.steer || 0,
      deg = steering * (g.settings?.useWheel ? g.settings.rim.lock : 180);
    if (g.roam) {
      if (deg * s.mode >= o.angle) s.armed = true;
      if (s.armed) s.travel += s.mode * Math.atan2(Math.sin(delta), Math.cos(delta));
      if (s.travel < 0.55 || Math.abs(deg) > o.center || Math.abs(g.yawRate || 0) > 0.16)
        s.centered = 0;
      else s.centered += dt;
    } else if ((g.lane - s.lane) * s.mode >= 0.8 && Math.abs(deg) <= o.center) s.centered += dt;
    else s.centered = 0;
    if (s.age >= o.minimum && s.centered >= o.delay) set(g, 0);
  }
  return { read, rows, edit, configure, press, release, tick, impact, clear: (g) => set(g, 0) };
})();

if (typeof document !== 'undefined')
  globalThis.SignalPanel = (() => {
    const bar = document.getElementById('signalBar'),
      buttons = [...bar.children],
      dial = document.getElementById('turnDial');
    const race = document.getElementById('race'),
      tools = document.getElementById('carTools'),
      ranges = document.getElementById('ranges');
    const obstacles = [
      ...race.querySelectorAll(
        '#dash button,#speed,#rim,#slider,#coach,#callout,#progress,#heat,#routeMap,#rules,.scores,#gps,#driveTools,#ranges,#carTools',
      ),
    ].filter((b) => !bar.contains(b) && (b === ranges || !ranges.contains(b)));
    const down = new Map();
    const watched = [
      'power',
      'service',
      'hail',
      'coach',
      'callout',
      'door',
      'driveTools',
      'slider',
      'rim',
    ].map((id) => document.getElementById(id));
    let signature = '',
      shown = '',
      reminder = '';
    function place(o) {
      const pad = race.querySelector('.pad').getBoundingClientRect();
      const safeTop = race.querySelector('.right').getBoundingClientRect().top;
      const edge = Math.max(8, Math.min(pad.left, innerWidth - pad.right)),
        bottom = Math.min(innerHeight - edge, pad.bottom || innerHeight - edge);
      const blocks = obstacles
        .map((b) => b.getBoundingClientRect())
        .filter((b) => b.width && b.height);
      const pref =
        o.side === 'Auto'
          ? race.classList.contains('swap')
            ? 0.84
            : 0.16
          : { Left: 0.14, Right: 0.86, Center: 0.5 }[o.side];
      const target = innerWidth * pref,
        base = { Large: 52, Standard: 44, Small: 38 }[o.size];
      let best = Infinity,
        slot;
      for (const size of [base, 38, 32, 28]) {
        if (size > base) continue;
        for (const vertical of [false, true]) {
          const w = (vertical ? 1 : 3) * size + 8,
            h = (vertical ? 3 : 1) * size + 8;
          if (w + edge * 2 > innerWidth) continue;
          const xs = [target - w / 2, edge, innerWidth - edge - w],
            ys = [bottom - h, Math.max(safeTop, 8)];
          for (const b of blocks) {
            xs.push(b.left - w - 5, b.right + 5);
            ys.push(b.top - h - 5, b.bottom + 5);
          }
          for (const y of ys) {
            if (y < Math.max(safeTop, 8) || y + h > bottom + 0.1) continue;
            for (const a of xs) {
              const x = Math.min(innerWidth - edge - w, Math.max(edge, a)),
                cx = x + w / 2;
              const cost =
                Math.abs(cx - target) +
                Math.abs(y + h / 2 - innerHeight * 0.63) * 0.62 +
                (vertical ? 52 : 0) +
                (Math.abs(cx - innerWidth / 2) < innerWidth * 0.16 &&
                y + h > innerHeight * 0.4 &&
                y < innerHeight * 0.8
                  ? 180
                  : 0);
              if (
                cost >= best ||
                blocks.some(
                  (b) =>
                    x < b.right + 3 && x + w > b.left - 3 && y < b.bottom + 3 && y + h > b.top - 3,
                )
              )
                continue;
              best = cost;
              slot = { x, y, size, vertical };
            }
          }
        }
        if (slot) break;
      }
      if (!slot) {
        bar.hidden = true;
        return;
      }
      bar.style.left = slot.x + 'px';
      bar.style.top = slot.y + 'px';
      bar.style.setProperty('--lampSize', slot.size + 'px');
      bar.classList.toggle('vertical', slot.vertical);
      bar.hidden = false;
    }
    function hide() {
      signature = shown = reminder = '';
      bar.dataset.suggest = '';
      bar.hidden = true;
      dial.style.display = 'none';
      down.clear();
    }
    function show(g, playing) {
      const s = g.lamps,
        o = s.o;
      if (!playing || !o.enabled || g.over || !g.seated) {
        if (shown || signature) hide();
        return;
      }
      const val = 1 + (s.mode + 1) * 4 + g.indicator;
      if (shown !== val) {
        shown = val;
        dial.style.display = o.dash ? '' : 'none';
        dial.dataset.side = g.indicator;
        buttons.forEach((b, i) => {
          const mode = [-1, 2, 1][i];
          b.setAttribute('aria-pressed', String(mode === s.mode));
          b.classList.toggle('lit', mode === g.indicator);
        });
      }
      if (!o.pin && g.roam && tools.hidden) {
        bar.hidden = true;
        signature = '';
        return;
      }
      const gps = (o.gps && !s.mode && g.trip?.turn) || '';
      if (gps !== reminder) {
        reminder = gps;
        const match = /^Turn (right|left) (?:ahead|in (\d+) m)/.exec(gps);
        bar.dataset.suggest = match && +(match[2] || 0) <= 65 ? match[1] : '';
      }
      let hidden = 0;
      for (let i = 0; i < watched.length; i++) if (watched[i].hidden) hidden |= 1 << i;
      const sig = [
        innerWidth,
        innerHeight,
        race.className,
        tools.hidden,
        ranges.hidden,
        ranges.style.left,
        ranges.style.top,
        ranges.style.getPropertyValue('--cell'),
        g.tx.pos,
        g.stopped,
        hidden,
        watched[3].textContent.length,
      ].join('|');
      if (signature !== sig && !down.size) {
        signature = sig;
        bar.style.setProperty('--rest', o.alpha / 100);
        buttons[1].setAttribute('aria-keyshortcuts', o.key);
        place(o);
      }
    }
    function start(e, b, g) {
      if (!bar.contains(b)) return false;
      e.preventDefault();
      if (!down.has(e.pointerId) && ![...down.values()].includes(b)) {
        down.set(e.pointerId, b);
        try {
          b.setPointerCapture(e.pointerId);
        } catch {}
        CityIndicators.press(g, Number(b.dataset.side), e.pointerId);
        show(g, true);
      }
      return true;
    }
    function end(e, g) {
      if (!down.delete(e.pointerId)) return false;
      CityIndicators.release(g, e.pointerId, e.type !== 'pointerup');
      return true;
    }
    return { show, hide, start, end };
  })();
