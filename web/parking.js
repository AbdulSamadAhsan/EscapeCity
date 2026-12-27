/**
 * parking.js — Parking.
 * Handles parking places and parking interactions.
 * Beginner guide: docs/CODE_GUIDE.md. Script load order is defined in web/index.html.
 */
// Passive bumper probes for the metric Free Roam world. No collision or AI callbacks.
globalThis.ParkAssist = (() => {
  'use strict';
  const sectors = new Float64Array(8).fill(Infinity),
    zones = new Uint8Array(8);
  const result = {
    active: false,
    front: false,
    rear: false,
    distance: Infinity,
    zone: 0,
    segments: sectors,
    zones,
    index: -1,
  };
  const empty = [],
    pool = [],
    buildings = new Map();
  let used = 0,
    clock = 0,
    target = null,
    mask = 0,
    buzz = 0;
  const key = (x, z) => Math.floor(x / 16) * 128 + Math.floor(z / 16);
  // Static footprints are indexed once. Eight metres covers a bus half length + max probe.
  function indexScenery() {
    for (const list of [District.blocks, District.trees])
      for (const b of list) {
        const w = b.w || 0.32,
          d = b.d || 0.32;
        for (let i = Math.floor((b.x - w - 8) / 16); i <= Math.floor((b.x + w + 8) / 16); i++)
          for (let j = Math.floor((b.z - d - 8) / 16); j <= Math.floor((b.z + d + 8) / 16); j++) {
            const k = i * 128 + j;
            if (!buildings.has(k)) buildings.set(k, []);
            buildings.get(k).push(b);
          }
      }
  }
  function obstacle(x, z, w, d, yaw = 0) {
    const a = (pool[used] ??= {});
    used++;
    a.x = x;
    a.z = z;
    a.w = w;
    a.d = d;
    a.cos = Math.cos(yaw);
    a.sin = Math.sin(yaw);
  }
  // Same half-extents as insideVehicle in roam.js. A negative depth means a circle.
  function width(v) {
    return v.ambulance || v.bodyType === 'bus' ? 1.15 : v.bodyType === 'van' ? 1.05 : 1;
  }
  function length(v) {
    return v.ambulance ? 2.92 : v.bodyType === 'bus' ? 3.7 : v.bodyType === 'van' ? 2.6 : 2.05;
  }
  function nearby(g, v) {
    return (
      v &&
      v !== g &&
      v.visible !== false &&
      !v.hidden &&
      Math.abs(v.x - g.x) < 12 &&
      Math.abs(v.z - g.z) < 12 &&
      !separated(g, v)
    );
  }
  function vehicle(g, v) {
    if (nearby(g, v)) obstacle(v.x, v.z, width(v), length(v), v.yaw);
  }
  function person(g, v, r = 0.33) {
    if (nearby(g, v)) obstacle(v.x, v.z, r, -1);
  }
  function collect(g) {
    used = 0;
    const l = g.life;
    if (!buildings.size) indexScenery();
    for (const b of buildings.get(key(g.x, g.z)) || empty)
      obstacle(b.x, b.z, b.w || 0.32, b.d || 0.32);
    const f = CityDetails.fountain;
    if (nearby(g, f)) obstacle(f.x, f.z, f.r, -1);
    // The traffic grid's near() method mutates a shared AI query buffer. Read cells directly.
    if (l.grid?.cells.size) {
      const k = l.grid.key(g.x, g.z);
      for (let i = -128; i <= 128; i += 128)
        for (let j = -1; j <= 1; j++)
          for (const v of l.grid.cells.get(k + i + j) || empty) vehicle(g, v);
    } else for (const v of l.cars) vehicle(g, v);
    for (const v of l.parked) vehicle(g, v);
    vehicle(g, g.parkedPlayer);
    for (const v of g.patrol?.units || empty) {
      vehicle(g, v);
      person(g, v.officer);
    }
    const police = l.trafficPolice?.unit;
    vehicle(g, police);
    person(g, police?.officer, 0.4);
    for (const v of l.rescues) {
      vehicle(g, v);
      person(g, v.medic);
      person(g, v.partner);
      person(g, v.handoff);
      person(g, v.cot, 1.1);
    }
    for (const p of l.people) person(g, p);
    for (const a of l.gates) {
      if (Math.abs(g.x - a.x) > 8 || Math.abs(g.z - a.z) > 20) continue;
      const s = a.side * a.lane;
      obstacle(a.x, a.z - s * 10.12, 0.37, 0.325);
      if (!a.broken && a.open <= 0.93) obstacle(a.x, a.z - s * 5.5, 0.09, 5.5);
    }
  }
  // Project a unit ray into the obstacle's frame and clip it against the two slabs.
  function hit(a, x, z, u, v) {
    x -= a.x;
    z -= a.z;
    if (a.d < 0) {
      const b = x * u + z * v,
        c = x * x + z * z - a.w * a.w;
      if (c <= 0) return 0;
      return b >= 0 || b * b < c ? Infinity : -b - Math.sqrt(b * b - c);
    }
    const px = x * a.cos - z * a.sin,
      pz = x * a.sin + z * a.cos,
      dx = u * a.cos - v * a.sin,
      dz = u * a.sin + v * a.cos;
    let lo = 0,
      hi = Infinity;
    if (Math.abs(dx) < 1e-8) {
      if (Math.abs(px) > a.w) return Infinity;
    } else {
      const t = -px / dx,
        r = Math.abs(a.w / dx);
      lo = Math.max(lo, t - r);
      hi = t + r;
      if (hi < lo) return Infinity;
    }
    if (Math.abs(dz) < 1e-8) {
      if (Math.abs(pz) > a.d) return Infinity;
    } else {
      const t = -pz / dz,
        r = Math.abs(a.d / dz);
      lo = Math.max(lo, t - r);
      hi = Math.min(hi, t + r);
    }
    return lo > hi ? Infinity : lo;
  }
  function blocked(g, x, z) {
    return g.world && z > 610 ? North.solid(x, z, 0) : !Harbor.contains(x, z, 0, g.lower);
  }
  function cast(g, x, z, u, v, limit, boundary) {
    let d = Infinity;
    for (let i = 0; i < used && d > 0; i++) d = Math.min(d, hit(pool[i], x, z, u, v));
    // Clip against the existing curved highway/bridge boundaries and North Beacon geometry.
    // Step below the narrowest rail thickness, then refine the first crossing to <1 cm.
    if (boundary && d > 0) {
      const max = Math.min(limit, d);
      for (let t = 0; ; t = Math.min(max, t + 0.2)) {
        if (blocked(g, x + t * u, z + t * v)) {
          let a = Math.max(0, t - 0.2),
            b = t;
          for (let i = 0; i < 5; i++) {
            const m = (a + b) * 0.5;
            if (blocked(g, x + m * u, z + m * v)) b = m;
            else a = m;
          }
          d = b;
          break;
        }
        if (t >= max) break;
      }
    }
    return d <= limit + 1e-7 ? d : Infinity;
  }
  const cuts = [Infinity, 1.5, 1, 0.6, 0.3];
  function zone(d, old) {
    if (!Number.isFinite(d)) return 0;
    let z = 1;
    // Immediate escalation. Release each band with a 4 cm hysteresis margin.
    while (z < 5 && d <= cuts[z] + (old > z ? 0.04 : 1e-7)) z++;
    return z;
  }
  function sample(g, bits, o) {
    collect(g);
    const w = width(g),
      l = length(g),
      s = Math.sin(g.yaw),
      c = Math.cos(g.yaw);
    const boundary =
      Math.abs(g.x) > 339 ||
      Math.abs(g.z) > 339 ||
      (Math.abs(g.x) < 21 && Math.abs(Math.abs(g.z) - 168) < 73) ||
      (Math.abs(g.z) < 21 && Math.abs(Math.abs(g.x) - 168) < 73);
    let min = Infinity,
      index = -1;
    for (let i = 0; i < 8; i++) {
      const half = i < 4 ? 1 : -1,
        j = i % 4;
      let d = Infinity;
      if (bits & (half > 0 ? 1 : 2)) {
        const limit = Math.min(
          4,
          Math.max(0.5, half > 0 ? (o.frontRange ?? 1.5) : (o.rearRange ?? 2)),
        );
        const x = g.x + half * l * s,
          z = g.z + half * l * c;
        // A row of points covers the bumper face. The two outer sensors fan out by 32°.
        for (let k = 0; k < 5; k++) {
          const off = w * ((j * 5 + k + 0.5) / 10 - 1);
          d = Math.min(d, cast(g, x + c * off, z - s * off, s * half, c * half, limit, boundary));
        }
        if (j === 0 || j === 3) {
          const dir = j === 0 ? -1 : 1;
          for (let k = 0; k <= 4; k++) {
            const a = g.yaw + half * dir * k * 0.14;
            d = Math.min(
              d,
              cast(
                g,
                x + c * w * dir,
                z - s * w * dir,
                Math.sin(a) * half,
                Math.cos(a) * half,
                limit,
                boundary,
              ),
            );
          }
        }
      }
      const old = sectors[i];
      if (d < min) {
        min = d;
        index = i;
      }
      // Never smooth a closing gap, hide stale obstacles, or defer urgent alerts.
      sectors[i] = d > old && d - old < 0.08 ? (d + old) * 0.5 : d;
      zones[i] = zone(d, zones[i]);
    }
    result.distance = min;
    result.index = index;
    result.zone = index < 0 ? 0 : zones[index];
    result.front = index >= 0 && index < 4;
    result.rear = index >= 4;
  }
  function hide() {
    if (result.active) {
      result.active = result.front = result.rear = false;
      result.distance = Infinity;
      result.zone = 0;
      result.index = -1;
      sectors.fill(Infinity);
      zones.fill(0);
      target = null;
      mask = clock = buzz = 0;
      if (panel) panel.hidden = true;
      signature = '';
      reflow = 0;
    }
    return result;
  }
  function update(g, dt, o, manual = false) {
    if (!o?.enabled || !g?.roam || !g.seated || !g.life || g.over) return hide();
    if (g !== target) {
      hide();
      target = g;
    }
    const kmh = Math.abs(g.speed) * 3.6,
      start = o.speed ?? 12;
    if (kmh >= (result.active ? start + 6 : start)) return hide();
    const pos = g.tx?.pos ?? (g.reverse ? 'R' : 'D');
    const bits = manual
      ? 3
      : pos === 'R' && o.rear !== false
        ? 2
        : (pos === 'D' || pos === 'M') && o.front !== false
          ? 1
          : 0;
    if (!bits) return hide();
    clock -= dt;
    buzz -= dt;
    if (clock <= 0 || mask !== bits) {
      if (mask !== bits) {
        clock = 0;
        zones.fill(0);
        sectors.fill(Infinity);
      }
      mask = bits;
      clock = Math.max(0, clock + 1 / 18);
      const prev = result.zone;
      result.active = true;
      sample(g, bits, o);
      if ((o.haptic || o.haptics) && result.zone === 5 && prev !== 5 && buzz <= 0) {
        try {
          globalThis.navigator?.vibrate?.(24);
        } catch {}
        buzz = 1.5;
      }
      if (typeof document !== 'undefined') render(g, o);
    } else if (reflow === 0 && typeof document !== 'undefined') render(g, o);
    return result;
  }
  let panel,
    arcs,
    readout,
    vehicleBody,
    status,
    signature = '',
    reflow = 0,
    prevType;
  const colors = ['#39465d', '#43dfb4', '#b4ee78', '#ffd555', '#ff933f', '#ff4968'];
  function create() {
    panel = document.createElement('div');
    panel.id = 'parkRadar';
    panel.hidden = true;
    panel.setAttribute('role', 'img');
    let beams = '';
    for (let i = 0; i < 8; i++) {
      const j = (i % 4) - 2;
      let paths = '';
      for (let k = 0; k < 3; k++) {
        const w = 11 + 4 * k,
          y = 29 - 8 * k,
          a = j * w + 1.5,
          b = (j + 1) * w - 1.5;
        paths +=
          '<path d="M' +
          a +
          ' ' +
          (y + a * a * 0.006) +
          ' Q' +
          (a + b) / 2 +
          ' ' +
          (y + a * b * 0.006) +
          ' ' +
          b +
          ' ' +
          (y + b * b * 0.006) +
          '"/>';
      }
      beams +=
        '<g transform="translate(48 ' +
        (i < 4 ? 0 : 136) +
        ') scale(1 ' +
        (i < 4 ? 1 : -1) +
        ')">' +
        paths +
        '</g>';
    }
    panel.innerHTML =
      '<small></small><svg viewBox="0 0 96 136" aria-hidden="true">' +
      '<g fill="none" stroke-width="5" stroke-linecap="round">' +
      beams +
      '</g>' +
      '<g transform="translate(48 68)"><path fill="#b3cbdc" stroke="#f7faff" stroke-width="1.6" d="M-14-22Q-14-30 0-30T14-22L15 20Q15 29 10 29H-10Q-15 29-15 20Z"/>' +
      '<path fill="#162336" d="M-12-17Q0-21 12-17L9-7H-9ZM-10 14H10L12 21Q0 24-12 21ZM-13-12L-10-5V10L-13 16ZM13-12L10-5V10L13 16Z"/>' +
      '<path fill="#e0edf6" d="M-8-5H8V12H-8Z"/><path stroke="#ff5c7c" stroke-width="3" d="M-11 26h6m10 0h6"/>' +
      '<path stroke="#fff" stroke-width="3" d="M-11-24h6m10 0h6"/><path fill="#293f5c" d="M-5 6 0-1 5 6Z"/></g></svg><b></b>';
    document.getElementById('race').append(panel);
    arcs = panel.querySelector('svg').firstElementChild.children;
    vehicleBody = panel.querySelector('svg').lastElementChild;
    status = panel.firstElementChild;
    readout = panel.lastElementChild;
  }
  function layout(position, expanded) {
    if (!panel) return;
    const race = document.getElementById('race');
    const bounds = race.getBoundingClientRect();
    const obstacles = Array.from(
      race.querySelectorAll(
        '#dash button,#speed,#slider,#rim,#coach,#callout,#gps,#progress,#heat,#rules,#signalBar,#ranges,#carTools,#driveTools,#realStatus,#realDock,#realDock button,.scores',
      ),
    )
      .map((el) => el.getBoundingClientRect())
      .filter((r) => r.width && r.height);
    // Keep the car and the central sight line clear, even if an expanded display has to shrink.
    obstacles.push({
      left: bounds.width * 0.4,
      right: bounds.width * 0.6,
      top: bounds.height * 0.39,
      bottom: bounds.height * 0.81,
    });
    if (
      race.classList.contains('pursuit') ||
      document.getElementById('gear').classList.contains('reverse')
    )
      obstacles.push({
        left: bounds.width * 0.34,
        right: bounds.width * 0.66,
        top: 0,
        bottom: bounds.height * 0.18,
      });
    const pad = race.querySelector('.pad').getBoundingClientRect(),
      top = Math.max(8, race.querySelector('.right').getBoundingClientRect().top),
      edge = Math.max(8, Math.min(pad.left, bounds.width - pad.right)),
      bottom = Math.min(bounds.height - edge, pad.bottom || bounds.height - edge);
    const pref =
      { Left: 0.08, Right: 0.92, Center: 0.5 }[position] ??
      (race.classList.contains('swap') ? 0.12 : 0.88);
    let best = Infinity;
    for (const [w, h] of [
      [118, 170],
      [84, 118],
      [66, 91],
      [52, 74],
    ]) {
      if (!expanded && w > 84) continue;
      const xs = [edge, bounds.width * pref - w / 2, bounds.width - edge - w],
        ys = [top, bottom - h, bounds.height * 0.53 - h / 2];
      for (const b of obstacles) {
        xs.push(b.left - w - 5, b.right + 5);
        ys.push(b.top - h - 5, b.bottom + 5);
      }
      for (const y of ys) {
        if (y < top || y + h > bottom) continue;
        for (const x of xs) {
          if (x < edge || x + w > bounds.width - edge) continue;
          const cost =
            Math.abs(x + w / 2 - bounds.width * pref) +
            Math.abs(y + h / 2 - bounds.height * 0.53) * 0.73 +
            (y < bounds.height * 0.34 ? 65 : 0);
          if (
            cost >= best ||
            obstacles.some(
              (b) => x < b.right + 3 && x + w > b.left - 3 && y < b.bottom + 3 && y + h > b.top - 3,
            )
          )
            continue;
          best = cost;
          panel.style.left = x + 'px';
          panel.style.top = y + 'px';
          panel.style.width = w + 'px';
          panel.style.height = h + 'px';
          panel.dataset.size = w;
        }
      }
      if (best !== Infinity) break;
    }
    panel.hidden = best === Infinity;
  }
  function render(g, o) {
    if (!panel) create();
    // Cache layout between HUD changes. New panels and gear strips have priority.
    if (--reflow <= 0) {
      reflow = 4;
      const sig = [
        innerWidth,
        innerHeight,
        o.display,
        o.position,
        document.getElementById('race').className,
      ];
      for (const id of [
        'realDock',
        'realStatus',
        'signalBar',
        'slider',
        'ranges',
        'carTools',
        'coach',
        'callout',
        'service',
        'power',
        'driveTools',
        'door',
        'rim',
      ]) {
        const el = document.getElementById(id);
        if (el) sig.push(el.hidden ? '' : el.style.cssText + el.className);
      }
      const next = sig.join('|');
      if (next !== signature) {
        signature = next;
        layout(o.position, o.display === 'Expanded');
      }
    }
    if (panel.hidden) return;
    if (prevType !== g.bodyType) {
      prevType = g.bodyType;
      vehicleBody.setAttribute(
        'transform',
        'translate(48 68) scale(' +
          (prevType === 'bus' ? 0.72 : prevType === 'van' ? 0.86 : 1) +
          ' 1)',
      );
    }
    const opacity = String(o.opacity > 1 ? o.opacity / 100 : (o.opacity ?? 1));
    if (panel.style.opacity !== opacity) panel.style.opacity = opacity;
    for (let i = 0; i < 8; i++) {
      const el = arcs[i],
        z = zones[i],
        v = String(mask & (i < 4 ? 1 : 2) ? z : -1);
      if (el.dataset.zone === v) continue;
      el.dataset.zone = v;
      el.setAttribute('stroke', colors[z]);
    }
    const side = result.rear
      ? 'REAR'
      : result.front
        ? 'FRONT'
        : mask === 3
          ? 'PARK'
          : mask === 2
            ? 'REAR'
            : 'FRONT';
    const label = (result.zone === 5 ? 'STOP' : side) + (o.soundEnabled === false ? ' ×' : '');
    const value = !result.zone
      ? 'CLEAR'
      : o.distance === false
        ? ['', 'FAR', 'NEAR', 'CLOSE', 'SLOW', side][result.zone]
        : result.distance.toFixed(2) + ' m';
    if (readout.textContent !== value || status.textContent !== label) {
      status.textContent = label;
      readout.textContent = value;
      panel.setAttribute(
        'aria-label',
        side + ' parking sensors, ' + value + (o.soundEnabled === false ? ', muted' : ''),
      );
    }
    const z = String(result.zone);
    if (panel.dataset.zone !== z) {
      panel.dataset.zone = z;
      panel.style.setProperty('--zone', colors[result.zone] || colors[1]);
    }
  }
  if (typeof document !== 'undefined' && document.getElementById('race')) create();
  return {
    update,
    hide,
    layout: () => {
      signature = '';
      reflow = 0;
    },
  };
})();
