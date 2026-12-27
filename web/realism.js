/**
 * realism.js — Realistic driving settings.
 * Provides realistic vehicle systems and preferences.
 * Beginner guide: docs/CODE_GUIDE.md. Script load order is defined in web/index.html.
 */
// Opt-in controls for the continuous city simulation. Never migrate the profile.
globalThis.VehicleRealism = (() => {
  'use strict';
  const yes = [true, false],
    no = [false, true],
    volume = [75, 100, 25, 50],
    sizes = [100, 115, 85],
    opacity = [100, 75, 50, 90];
  const keys = ['T', 'O', '6', '7', '8', '9', '0'],
    groups = ['engine', 'seatBelt', 'mirrors', 'parkingSensors', 'controls'];
  const titles = ['Ignition', 'Seat belt', 'Mirrors', 'Parking sensors', 'Controls & keys'];
  const schema = {
    engine: {
      mode: [
        'Ignition',
        ['Classic', 'Assisted', 'Realistic'],
        'Classic keeps existing starts. Assisted can start on entry. Realistic starts with the engine off.',
      ],
      autoStart: [
        'Automatic start',
        yes,
        'Starts on entry or on Gas. Release Gas after ignition before driving.',
      ],
      requireBrake: [
        'Require brake',
        yes,
        'Hold Brake in P or N to start. Use N for a manual. Without the brake, cycle the accessories and ignition.',
      ],
      autoStopOnExit: ['Stop on exit', no, 'Shut down when leaving a parked vehicle.'],
      soundEnabled: ['Engine sound', yes],
      startupSound: ['Starter sound', yes],
      shutdownSound: ['Shutdown sound', yes],
      idleSound: ['Idle sound', yes],
      volume: ['Engine volume %', volume],
      pin: ['Pin ignition', yes, 'Keep the start button in view when the panel is closed.'],
    },
    seatBelt: {
      enabled: ['Seat belt', no, 'Fines only in Realistic Police Mode. Handling stays the same.'],
      autoFasten: ['Fasten on entry', no],
      autoRelease: ['Release on exit', yes, 'Manual exits always require unfastening first.'],
      reminderEnabled: ['Driving reminder', yes],
      warningSpeed: ['Reminder speed · km/h', [15, 20, 25, 5, 10]],
      soundEnabled: ['Reminder sound', yes],
      volume: ['Belt volume %', volume],
      dash: ['Dashboard symbol', yes],
      pin: ['Pin buckle', no],
    },
    mirrors: {
      enabled: [
        'Live mirrors',
        no,
        'Requires 3D Free Roam. Canvas and overhead cameras keep the original view.',
      ],
      mode: [
        'Views',
        ['all', 'rear', 'sides', 'left', 'right'],
        'Enclosed vans and buses use exterior views.',
      ],
      when: ['Show', ['always', 'cockpit', 'parking']],
      quality: [
        'Detail',
        ['adaptive', 'low', 'medium', 'high', 'ultra'],
        'Higher detail uses more GPU time. Battery saver limits quality.',
      ],
      refreshRate: ['Refresh limit · FPS', [15, 24, 30, 10]],
      distance: ['View distance · m', [100, 140, 60, 40]],
      fov: ['Field of view · °', [84, 96, 110, 68]],
      brightness: ['Brightness %', [100, 115, 130, 70, 85]],
      size: ['Size %', sizes],
      opacity: ['Opacity %', opacity],
      position: ['Placement', ['auto', 'upper', 'lower']],
      frame: ['Frame', ['metal', 'plain']],
      pin: ['Pin mirror switch', no],
    },
    parkingSensors: {
      enabled: [
        'Parking sensors',
        no,
        'Warnings only. The driver controls steering, acceleration and braking.',
      ],
      front: ['Automatic front scan', yes],
      rear: ['Automatic reverse scan', yes],
      frontRange: ['Front range · m', [1.5, 2, 2.5, 1]],
      rearRange: ['Rear range · m', [2, 2.5, 3, 1.5]],
      speed: ['Low speed limit · km/h', [12, 15, 18, 6, 9]],
      soundEnabled: ['Warning beeps', yes],
      volume: ['Warning volume %', volume],
      distance: ['Distance readout', yes],
      display: ['Display', ['Compact', 'Expanded']],
      position: ['Panel position', ['Auto', 'Left', 'Right', 'Center']],
      opacity: ['Panel opacity', [1, 0.85, 0.7, 0.55]],
      haptic: ['Vibration', no, 'On supported devices.'],
      pin: ['Pin parking controls', no],
    },
    controls: {
      position: [
        'Button position',
        ['Auto', 'Left', 'Center', 'Right'],
        'Uses nearby open space around your existing controls.',
      ],
      size: ['Button size %', sizes],
      opacity: ['Button opacity %', opacity],
      haptic: ['Button vibration', no],
      start: ['Ignition key', keys],
      belt: ['Buckle key', keys],
      mirror: ['Mirror key', keys],
      sensor: ['Sensor key', keys],
      mute: ['Parking sound key', keys],
    },
  };
  const presets = { classic: 'Classic', casual: 'Casual', full: 'Full', custom: 'Custom' };
  const desc = {
    classic: 'Original driving controls and automatic starts.',
    casual: 'Assisted starts, automatic buckling and low-speed parking alerts.',
    full: 'Manual ignition, manual buckling, live mirrors and parking alerts.',
    custom: 'Choose each feature separately below.',
  };
  const paths = [
    '<path d="M12 3v9M7 6a9 9 0 1 0 10 0"/>',
    '<circle cx="9" cy="4" r="2.3"/><path d="m4 19 4-10h5l4 6v5M4 16l14 4M4 18 20 4"/>',
    '<path d="M5 6h14c2 0 3 3 3 7s-3 5-10 4C5 18 2 17 2 13s1-7 3-7Zm7 0V3m-6 9 3-3m0 5 5-5"/>',
    '<path d="M4 18V6h4a4 4 0 0 1 0 8H4m11-6q3 4 0 8m4-11q5 7 0 14"/>',
    '<path d="M3 9h4l5-4v14l-5-4H3ZM16 9q3 3 0 6m3-9q6 6 0 12"/>',
    '<path d="M2 6h20M2 12h20M2 18h20M8 4v4m8 2v4M6 16v4"/>',
  ];
  const svg = (i) =>
    '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
    paths[i] +
    '</svg>';
  const actions = ['start', 'belt', 'mirror', 'sensor', 'mute'];
  const obj = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? x : {});
  function read(input) {
    const raw = obj(input),
      o = {
        ...raw,
        version: 1,
        preset: Object.hasOwn(presets, raw.preset) ? raw.preset : 'classic',
      };
    for (const group of groups) {
      const vals = (o[group] = { ...obj(raw[group]) });
      for (const [name, [, values]] of Object.entries(schema[group]))
        if (!values.includes(vals[name])) vals[name] = values[0];
    }
    const used = new Set();
    for (const [i, k] of actions.entries()) {
      const key = o.controls[k];
      if (!raw.controls?.[k] || used.has(key))
        o.controls[k] = [keys[i], ...keys].find((n) => !used.has(n));
      used.add(o.controls[k]);
    }
    return o;
  }
  function edit(o, arg) {
    if (Object.hasOwn(presets, arg) || arg === 'reset') {
      if (arg !== 'custom') {
        const defaults = read();
        for (const g of groups) Object.assign(o[g], defaults[g]);
        if (arg === 'full' || arg === 'casual') {
          o.engine.mode = arg === 'full' ? 'Realistic' : 'Assisted';
          o.seatBelt.enabled = o.parkingSensors.enabled = true;
          o.seatBelt.autoFasten = arg === 'casual';
          o.mirrors.enabled = arg === 'full';
          o.seatBelt.pin = arg === 'full';
        }
      }
      o.preset = arg === 'reset' ? 'classic' : arg;
      return;
    }
    const [group, name] = arg.split('.');
    const values = schema[group]?.[name]?.[1];
    if (!values) return;
    const bag = o[group];
    let next = values.indexOf(bag[name]);
    do {
      next = (next + 1) % values.length;
    } while (values === keys && actions.some((k) => bag[k] === values[next]));
    bag[name] = values[next];
    o.preset = 'custom';
  }
  const cap = (v) => (typeof v === 'string' ? v[0].toUpperCase() + v.slice(1) : String(v));
  function rows(o, tab) {
    let s =
      '<div class="realSetup"><small>FREE ROAM &amp; OPEN WORLD</small><div class="realModes">';
    for (const [k, label] of Object.entries(presets))
      s +=
        '<button data-go="rs-' +
        k +
        '" aria-pressed="' +
        (k === o.preset) +
        '">' +
        label +
        '</button>';
    s += '</div><p>' + desc[o.preset] + '</p>';
    groups.forEach((g, i) => {
      const a = o[g],
        open = tab === g;
      const label = i === 0 ? a.mode : i === 4 ? '' : a.enabled ? 'On' : 'Off';
      s +=
        '<button class="realGroup" data-go="rg-' +
        g +
        '" aria-expanded="' +
        open +
        '">' +
        svg(i === 4 ? 5 : i) +
        '<b>' +
        titles[i] +
        '</b><small>' +
        label +
        '</small><span>' +
        (open ? '−' : '+') +
        '</span></button>';
      if (!open) return;
      s += '<div class="realOptions">';
      for (const [k, [name, , hint]] of Object.entries(schema[g])) {
        if (
          g === 'engine' &&
          ((a.mode === 'Classic' && k !== 'mode') ||
            (k === 'autoStart' && a.mode !== 'Assisted') ||
            (k === 'requireBrake' && a.mode !== 'Realistic'))
        )
          continue;
        if (i > 0 && i < 4 && k !== 'enabled' && !a.enabled) continue;
        const v = a[k],
          flag = typeof v === 'boolean',
          display = flag ? (v ? 'On' : 'Off') : cap(v);
        s +=
          '<button data-go="rs-' +
          g +
          '.' +
          k +
          '"' +
          (flag ? ' aria-pressed="' + v + '"' : '') +
          '><span>' +
          name +
          (hint ? '<small>' + hint + '</small>' : '') +
          '</span><b>' +
          display +
          '</b></button>';
      }
      s += '</div>';
    });
    return (
      s +
      '<p>Use the steering icon in Free Roam to open vehicle controls. Tap the parking switch to cycle through manual scan, off and automatic.</p><button class="plain" data-go="rs-reset">Reset vehicle realism only</button></div>'
    );
  }
  const by = (id) => document.getElementById(id),
    race = by('race'),
    tools = by('carTools');
  const dock = document.createElement('div'),
    status = document.createElement('div');
  dock.id = 'realDock';
  status.id = 'realStatus';
  status.setAttribute('role', 'status');
  dock.hidden = status.hidden = true;
  race.append(dock, status);
  const names = ['Engine', 'Seat belt', 'Mirrors', 'Parking scan', 'Parking sound'];
  const buttons = actions.map((k, i) => {
    const b = document.createElement('button');
    b.dataset.go = 'vehicle-' + k;
    b.type = 'button';
    b.innerHTML = svg(i) + '<span></span>';
    dock.append(b);
    return b;
  });
  status.innerHTML = '<b></b><i>' + svg(1) + '</i><em></em>';
  const [state, buckle, radar] = status.children;
  const blockers = [
    ...race.querySelectorAll(
      '#dash button,#speed,#rim,#slider,#coach,#callout,#progress,#heat,#rules,.scores,#signalBar,#ranges,#carTools,#driveTools',
    ),
  ];
  const watched = [
    'power',
    'door',
    'service',
    'hail',
    'coach',
    'callout',
    'rim',
    'slider',
    'driveTools',
    'gear',
    'ranges',
    'signalBar',
    'gps',
  ].map(by);
  const down = new Map();
  let signature = '',
    lastState = '',
    visible = false,
    failed = false;
  // Base driving widgets and signals have priority. Other overlays fit around us.
  function arrange(o, count, showStatus) {
    const W = innerWidth,
      H = innerHeight,
      corner = race.querySelector('.right').getBoundingClientRect();
    const edge = Math.max(7, W - corner.right),
      top = Math.max(6, corner.top),
      bottom = H - Math.max(8, H - race.querySelector('.pad').getBoundingClientRect().bottom);
    const blocks = blockers
      .map((b) => b.getBoundingClientRect())
      .filter((b) => b.width && b.height);
    if (race.classList.contains('pursuit') || by('gear').classList.contains('reverse'))
      blocks.push({ left: W * 0.34, right: W * 0.66, top: 0, bottom: H * 0.18 });
    function fit(w, h, xGoal, yGoal) {
      const maxX = W - edge - w,
        maxY = bottom - h;
      if (maxX < edge || maxY < top) return;
      const xs = [edge, maxX, xGoal - w / 2],
        ys = [top, maxY, yGoal - h / 2];
      for (const b of blocks) {
        xs.push(b.left - 4 - w, b.right + 4);
        ys.push(b.top - 4 - h, b.bottom + 4);
      }
      let best = Infinity,
        result;
      for (let y of ys) {
        if (y < top || y > maxY) continue;
        for (let x of xs) {
          if (x < edge || x > maxX) continue;
          const cost =
            Math.abs(x + w / 2 - xGoal) +
            Math.abs(y + h / 2 - yGoal) +
            (x < W * 0.56 && x + w > W * 0.44 && y < H * 0.69 && y + h > H * 0.4 ? W * 0.35 : 0);
          if (
            cost >= best ||
            blocks.some(
              (b) => x < b.right + 2 && x + w > b.left - 2 && y < b.bottom + 2 && y + h > b.top - 2,
            )
          )
            continue;
          best = cost;
          result = { x, y, cost };
        }
      }
      return result;
    }
    if (count) {
      const side =
        o.position === 'Auto'
          ? race.classList.contains('swap')
            ? 0.18
            : 0.82
          : { Left: 0.14, Center: 0.5, Right: 0.86 }[o.position];
      const base = Math.round(((W < 680 || H < 380 ? 44 : 50) * o.size) / 100);
      let rect;
      for (const size of [base, 42, 38, 34, 30]) {
        if (size > base) continue;
        for (const cols of new Set([count, Math.ceil(count / 2), 1])) {
          const rows = Math.ceil(count / cols),
            w = cols * (size + 4) + 4,
            h = rows * (size + 4) + 4;
          const r = fit(w, h, W * side, H * 0.58);
          if (r && (!rect || r.cost < rect.cost)) rect = { ...r, w, h, size, cols };
        }
        if (rect) break;
      }
      if (!rect) {
        // Sparse layouts can leave individual gaps with no room for a full row.
        // Place each button separately, starting with ignition.
        dock.className = 'apart';
        for (const b of buttons) {
          if (b.hidden) continue;
          const size = 34,
            slot = fit(size, size, W * side, H * 0.58);
          if (!slot) {
            b.hidden = true;
            continue;
          }
          b.style.left = slot.x + 'px';
          b.style.top = slot.y + 'px';
          blocks.push({ left: slot.x, right: slot.x + size, top: slot.y, bottom: slot.y + size });
        }
        dock.style.setProperty('--cell', '34px');
      } else {
        dock.className = rect.size < 38 ? 'tiny' : '';
        dock.style.left = rect.x + 'px';
        dock.style.top = rect.y + 'px';
        dock.style.setProperty('--cell', rect.size + 'px');
        dock.style.gridTemplateColumns = 'repeat(' + rect.cols + ',var(--cell))';
        blocks.push({ left: rect.x, right: rect.x + rect.w, top: rect.y, bottom: rect.y + rect.h });
      }
      dock.style.setProperty('--alpha', o.opacity / 100);
    }
    dock.hidden = !count;
    if (showStatus) {
      const meter = by('speed').getBoundingClientRect();
      const w = (state.hidden ? 0 : 55) + (buckle.hidden ? 0 : 20) + (radar.hidden ? 0 : 28) + 12;
      const slot = fit(w, 24, meter.x + meter.width / 2, meter.top - 17);
      if (slot) {
        status.style.left = slot.x + 'px';
        status.style.top = slot.y + 'px';
        status.style.width = w + 'px';
      }
      status.hidden = !slot;
    } else status.hidden = true;
  }
  function hide(g, view) {
    if (visible) {
      dock.hidden = status.hidden = true;
      visible = false;
      signature = lastState = '';
    }
    down.clear();
    ParkAssist.hide();
    RealMirrors.sync(g, view, false);
    if (g) g.proximity = null;
  }
  function frame(g, view, dt) {
    const o = g.settings.vehicleRealism;
    if (!g.seated || g.over || failed) {
      if (visible) hide(g, view);
      return;
    }
    const e = o.engine,
      b = o.seatBelt,
      m = o.mirrors,
      p = o.parkingSensors,
      c = o.controls;
    const start = e.mode !== 'Classic';
    if (!start && !b.enabled && !m.enabled && !p.enabled) {
      if (visible) hide(g, view);
      return;
    }
    try {
      visible = true;
      const s = g.ignition,
        open = !tools.hidden;
      let mask =
        (start && (e.pin || open) ? 1 : 0) |
        (b.enabled && (b.pin || open) ? 2 : 0) |
        (m.enabled && (m.pin || open) ? 4 : 0) |
        (p.enabled && (p.pin || open) ? 24 : 0);
      const ps = g.sensorMode || 0;
      const code =
        s.state +
        '|' +
        s.belt +
        '|' +
        s.warning +
        '|' +
        g.mirrorsOff +
        '|' +
        ps +
        '|' +
        p.soundEnabled +
        '|' +
        !!g.proximity?.active;
      if (lastState !== code) {
        lastState = code;
        const run = s.state === 'RUNNING',
          short =
            {
              ACCESSORY: 'ACC',
              'IGNITION ON': 'IGN ON',
              RUNNING: 'ON',
              STARTING: 'START',
              STOPPING: 'STOP',
            }[s.state] || 'OFF';
        const labels = [
          run
            ? 'STOP'
            : s.state === 'STARTING'
              ? 'WAIT'
              : s.state === 'STOPPING'
                ? 'WAIT'
                : 'START',
          s.belt ? 'ON' : 'BELT',
          g.mirrorsOff ? 'OFF' : 'VIEW',
          ['AUTO', 'SCAN', 'OFF'][ps],
          p.soundEnabled ? 'TONE' : 'MUTE',
        ];
        const pressed = [run, s.belt, !g.mirrorsOff, ps !== 2, p.soundEnabled];
        buttons.forEach((el, i) => {
          el.lastChild.textContent = labels[i];
          el.setAttribute('aria-label', names[i] + ' · ' + labels[i]);
          el.setAttribute('aria-pressed', String(pressed[i]));
          el.title = names[i] + ' (' + c[actions[i]] + ')';
          el.setAttribute('aria-keyshortcuts', c[actions[i]]);
        });
        const phase = {
          RUNNING: 'run',
          STARTING: 'start',
          STOPPING: 'stop',
          OFF: 'off',
          ACCESSORY: 'acc',
          'IGNITION ON': 'on',
        }[s.state];
        buttons[0].dataset.phase = state.dataset.phase = phase;
        state.textContent = short;
        state.hidden = !start;
        buckle.hidden = !b.enabled || !b.dash;
        buckle.className = s.belt ? 'latched' : s.warning ? 'alert' : '';
        radar.hidden = !p.enabled;
        radar.textContent = ps === 2 ? 'P×' : p.soundEnabled ? 'P))' : 'P·';
        radar.className = g.proximity?.active ? 'active' : '';
        status.setAttribute(
          'aria-label',
          [
            start ? s.state : '',
            b.enabled ? (s.belt ? 'Belt fastened' : 'Belt open') : '',
            p.enabled ? 'Parking ' + labels[3] + ' ' + labels[4] : '',
          ].join(' '),
        );
      }
      let hidden = 0;
      for (let i = 0; i < watched.length; i++) if (watched[i].hidden) hidden |= 1 << i;
      const sig =
        innerWidth +
        ':' +
        innerHeight +
        race.className +
        mask +
        ':' +
        hidden +
        ':' +
        open +
        ':' +
        g.tx.pos +
        ':' +
        by('coach').textContent.length +
        ':' +
        by('signalBar').style.left +
        ':' +
        by('ranges').style.top;
      if (signature !== sig && !down.size) {
        signature = sig;
        let count = 0;
        for (let i = 0; i < 5; i++) {
          buttons[i].hidden = !(mask & (1 << i));
          if (!buttons[i].hidden) count++;
        }
        arrange(c, count, start || (b.enabled && b.dash) || p.enabled);
        ParkAssist.layout();
      }
      g.proximity =
        p.enabled && ps !== 2 ? ParkAssist.update(g, dt, p, ps === 1) : ParkAssist.hide();
      RealMirrors.sync(g, view, m.enabled && !g.mirrorsOff);
    } catch (err) {
      failed = true;
      console.warn('Realism unavailable', err);
      hide(g, view);
    }
  }
  function act(g, cmd, toast, persist) {
    if (!g?.roam || !g.seated || g.over) return;
    const o = g.settings.vehicleRealism,
      p = o.parkingSensors;
    if (cmd === 'start') {
      if (!Ignition.press(g)) return;
    } else if (cmd === 'belt' && o.seatBelt.enabled) {
      if (!Ignition.buckle(g)) return;
      toast(g.ignition.belt ? 'Belt fastened' : 'Belt released');
    } else if (cmd === 'mirror' && o.mirrors.enabled) {
      g.mirrorsOff = !g.mirrorsOff;
      toast(g.mirrorsOff ? 'Mirrors hidden' : 'Mirrors enabled');
    } else if (cmd === 'sensor' && p.enabled) {
      g.sensorMode = ((g.sensorMode || 0) + 1) % 3;
      toast(
        ['Parking sensors · Auto', 'All sensors · Low speed', 'Parking sensors off'][g.sensorMode],
      );
    } else if (cmd === 'mute' && p.enabled) {
      p.soundEnabled = !p.soundEnabled;
      if (persist()) toast(p.soundEnabled ? 'Parking tones on' : 'Parking tones muted');
    } else return;
    if (o.controls.haptic)
      try {
        navigator.vibrate?.(14);
      } catch {}
  }
  function key(g, e) {
    if (
      !g.roam ||
      !g.seated ||
      e.shiftKey ||
      e.target?.closest?.('input,select,textarea,[contenteditable]')
    )
      return;
    const o = g.settings.vehicleRealism,
      cmd = actions.find((a) => o.controls[a] === e.code.replace(/^(Key|Digit)/, ''));
    if (!cmd || !/^(Key[A-Z]|Digit[0-9])$/.test(e.code)) return;
    if (
      !(cmd === 'start'
        ? o.engine.mode !== 'Classic'
        : cmd === 'belt'
          ? o.seatBelt.enabled
          : cmd === 'mirror'
            ? o.mirrors.enabled
            : o.parkingSensors.enabled)
    )
      return;
    return 'vehicle-' + cmd;
  }
  function pointer(e, b) {
    if (!dock.contains(b)) return false;
    e.preventDefault();
    if (!down.has(e.pointerId) && ![...down.values()].includes(b)) {
      down.set(e.pointerId, b);
      try {
        b.setPointerCapture(e.pointerId);
      } catch {}
      return true;
    }
    return false;
  }
  return {
    read,
    edit,
    rows,
    act,
    frame,
    hide,
    key,
    pointer,
    end: (id) => down.delete(id),
    clear: () => down.clear(),
    presets,
  };
})();
