/**
 * wheel.js — Touch steering wheel.
 * Interprets on-screen steering wheel input.
 * Beginner guide: docs/CODE_GUIDE.md. Script load order is defined in web/index.html.
 */
// One input source. No physics, timers or independent render loop.
globalThis.CityWheel = (() => {
  const el = document.querySelector('#rim'),
    rotor = el.firstElementChild;
  const choices = {
    gain: ['Sensitivity', [100, 115, 130, 150, 60, 75, 90], '%', 'Output at a given angle.'],
    diameter: [
      'Wheel size',
      [100, 110, 125, 75, 90],
      '%',
      'Capped to leave room for the dashboard.',
    ],
    alpha: ['Opacity', [75, 85, 100, 35, 50, 65], '%', 'See the road through the rim.'],
    rise: ['Position', ['Bottom', 'Raised'], '', 'Raise the rim above the screen edge.'],
    lock: ['Rotation', [180, 270, 360, 450, 90], '°', 'From center in each direction.'],
    rate: ['Auto-center', [540, 720, 1080, 240, 360], '°/s', 'Return speed after release.'],
    dead: ['Dead zone', [5, 8, 12, 0, 2], '%', 'Ignore small changes around center.'],
    assist: ['Assistance', ['Off', 'On'], '', 'Make small corrections gentler near center.'],
  };
  function read(raw = {}) {
    const result = {};
    for (const [k, [, list]] of Object.entries(choices))
      result[k] = list.includes(raw?.[k]) ? raw[k] : list[0];
    return result;
  }
  function rows(s, choice) {
    const type = s.useWheel ? 'Steering wheel' : s.steerSlider ? 'Steering slider' : 'Touch arrows';
    let html = choice(
      'slider',
      'Control type · ' + type,
      'Tap to switch between arrows, slider and wheel.',
    );
    if (!s.useWheel) return html;
    html +=
      '<p class="groupLabel">Steering wheel</p>' +
      choice(
        'hand',
        s.leftHand ? 'Left-handed · Wheel right' : 'Right-handed · Wheel left',
        'Swap the wheel and pedals.',
      );
    for (const [k, [name, , unit, hint]] of Object.entries(choices)) {
      html += choice('rim-' + k, name + ' · ' + s.rim[k] + unit, hint);
    }
    return (
      html + choice('rim-reset', 'Reset steering wheel', 'Restore the wheel and layout defaults.')
    );
  }
  function change(s, k) {
    if (k === 'reset') {
      s.rim = read();
      s.leftHand = false;
      return;
    }
    const values = choices[k][1];
    s.rim[k] = values[(values.indexOf(s.rim[k]) + 1) % values.length];
  }
  let owner = null,
    x,
    y,
    r,
    previous = null,
    angle = 0,
    output = 0,
    latch = 0,
    last = 0;
  const clamp = (v, m) => Math.max(-m, Math.min(m, v));
  function paint() {
    const degrees = Math.round(angle * 10) / 10;
    if (degrees === last) return;
    last = degrees;
    rotor.style.transform = 'rotate(' + degrees + 'deg)';
  }
  function release(id) {
    if (id !== owner || owner === null) return;
    owner = null;
    previous = null;
    el.classList.remove('grip');
    if (el.hasPointerCapture(id)) el.releasePointerCapture(id);
  }
  function reset() {
    release(owner);
    angle = output = latch = 0;
    paint();
    el.hidden = true;
  }
  function configure(s, race) {
    reset();
    race.classList.toggle('wheelMode', s.useWheel);
    race.style.setProperty('--rimScale', s.rim.diameter / 100);
    race.style.setProperty('--lift', s.rim.rise === 'Raised' ? '5vmin' : '0px');
    el.style.opacity = s.rim.alpha / 100;
  }
  function move(e, s) {
    if (e.pointerId !== owner) return false;
    const dx = e.clientX - x,
      dy = e.clientY - y;
    // Re-anchor after a crossing through the hub, where angle is undefined.
    if (dx * dx + dy * dy < r * r * 0.045) {
      previous = null;
      return true;
    }
    const next = Math.atan2(dy, dx);
    if (previous !== null) {
      const delta = next - previous;
      angle = clamp(angle + (Math.atan2(Math.sin(delta), Math.cos(delta)) * 180) / Math.PI, s.lock);
    }
    previous = next;
    return true;
  }
  function down(e, s) {
    if (!el.contains(e.target) || el.hidden) return false;
    e.preventDefault();
    if (owner === null) {
      const b = el.getBoundingClientRect();
      r = b.width / 2;
      x = b.left + r;
      y = b.top + r;
      owner = e.pointerId;
      el.classList.add('grip');
      try {
        el.setPointerCapture(owner);
      } catch {}
      move(e, s);
    }
    return true;
  }
  function tick(g, s, dt) {
    if (!g.seated || g.over) {
      if (!el.hidden) reset();
      g.analogSteer = 0;
      return;
    }
    if (el.hidden) el.hidden = false;
    if (owner === null) angle = Math.sign(angle) * Math.max(0, Math.abs(angle) - s.rate * dt);
    paint();
    const f = Math.abs(angle) / s.lock,
      d = s.dead / 100;
    let target = Math.sign(angle) * Math.max(0, (f - d) / (1 - d));
    if (s.assist === 'On') target *= 0.55 + 0.45 * Math.abs(target);
    target = clamp((target * s.gain) / 100, 1);
    // Slightly higher resistance at full lock. The existing steering response still applies.
    output += (target - output) * (1 - Math.exp(-dt * (34 - 8 * f)));
    if (Math.abs(output - target) < 0.001) output = target || 0;
    if (Math.abs(output) < 0.19) latch = 0;
    if (!g.roam && g.stopped) {
      if (Math.abs(output) >= 0.53 && Math.sign(output) !== latch && owner !== null) {
        latch = Math.sign(output);
        g.turn(latch);
      }
      g.analogSteer = 0;
    } else g.analogSteer = output;
  }
  return { read, rows, change, configure, reset, down, move, release, tick };
})();
