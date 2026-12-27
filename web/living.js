/**
 * living.js — Living city.
 * Provides city ambient behavior and simulation state.
 * Beginner guide: docs/CODE_GUIDE.md. Script load order is defined in web/index.html.
 */
// Optional 2.4.0 visual enhancements. No map, input, vehicle or ownership mutations.
globalThis.LivingCity = (() => {
  'use strict';
  const defaults = {
    version: 1,
    buildings: true,
    shadows: true,
    reflections: true,
    weatherFX: true,
    wetPhysics: true,
    lightning: false,
    events: false,
    engineVolume: 100,
    environmentVolume: 100,
    effectsVolume: 100,
    trafficDensity: 100,
    pedestrianDensity: 100,
  };
  const toggles = [
    'buildings',
    'shadows',
    'reflections',
    'weatherFX',
    'wetPhysics',
    'lightning',
    'events',
  ];
  const volumes = ['engineVolume', 'environmentVolume', 'effectsVolume'];
  const densities = ['trafficDensity', 'pedestrianDensity'];
  const clamp = (n, a = 0, b = 1) => Math.max(a, Math.min(b, n));
  const smooth = (a, b, x) => {
    const u = clamp((x - a) / (b - a));
    return u * u * (3 - 2 * u);
  };
  const read = (o) => {
    if (o && o.version !== 1)
      return { ...defaults, buildings: false, shadows: false, reflections: false, events: false };
    const out = { ...defaults };
    for (const k of toggles) if (typeof o?.[k] === 'boolean') out[k] = o[k];
    for (const k of volumes) if ([0, 25, 50, 75, 100].includes(o?.[k])) out[k] = o[k];
    for (const k of densities) if ([60, 80, 100].includes(o?.[k])) out[k] = o[k];
    return out;
  };
  const config = (g) => read(g?.settings?.living);
  function edit(s, key) {
    if (s.living && s.living.version !== 1) return false;
    const o = read(s.living);
    if (toggles.includes(key)) o[key] = !o[key];
    else if (volumes.includes(key)) o[key] = (o[key] + 25) % 125;
    else if (densities.includes(key)) o[key] = o[key] === 100 ? 60 : o[key] + 20;
    else return false;
    s.living = o;
    return true;
  }
  const labels = {
    buildings: '2.5D city details',
    shadows: 'Building shadows',
    reflections: 'Wet-road reflections',
    weatherFX: 'Weather particles and fog',
    wetPhysics: 'Wet-road handling',
    lightning: 'Lightning flashes',
    events: 'Living city events',
    engineVolume: 'Engine volume',
    environmentVolume: 'Environment volume',
    effectsVolume: 'Effects volume',
    trafficDensity: 'Traffic density',
    pedestrianDensity: 'Pedestrian density',
  };
  const help = {
    buildings: 'Detailed rooftops, facades and road surfaces. Original map geometry is unchanged.',
    shadows: 'Directional shadows move with simulated time.',
    reflections: 'Lightweight wet-road reflections and puddles.',
    weatherFX: 'Rain, fog and storm visuals. Weather selection is in Open World.',
    wetPhysics: 'Wet surfaces affect braking and tyre grip; dry handling is unchanged.',
    lightning: 'Optional subtle flashes. Reduced motion always suppresses flashes.',
    events:
      'Occasional festival, market, road works or power-outage notices in Free Roam only; routes stay open.',
    engineVolume: 'Engine, exhaust and tyre friction.',
    environmentVolume: 'Rain, city ambience and nearby traffic.',
    effectsVolume: 'Horn, impacts and interface effects.',
    trafficDensity:
      'Applied when starting or continuing a drive. Buses, emergency and service routes remain.',
    pedestrianDensity:
      'Applied to ordinary sidewalk walkers on the next drive. Crossings and activity participants remain.',
  };
  function rows(s, choice, stats) {
    const o = read(s.living);
    let html = '<p class="groupLabel">Visual realism · 2.4</p>';
    for (const k of [...toggles, ...densities, ...volumes]) {
      const t = toggles.includes(k);
      html += choice(
        'lr-' + k,
        labels[k] + ' · ' + (t ? (o[k] ? 'On' : 'Off') : o[k] + '%'),
        help[k],
        t ? o[k] : undefined,
      );
    }
    if (stats?.version === 1 && Number.isFinite(stats.jobs))
      html +=
        '<p class="groupLabel">Driving records</p><small>Jobs ' +
        Math.min(1e9, Math.max(0, stats.jobs)) +
        ' · Clean streak ' +
        Math.min(1e9, Math.max(0, stats.streak || 0)) +
        ' · Best ' +
        Math.min(1e9, Math.max(0, stats.best || 0)) +
        '</small>';
    return html;
  }
  function clock(t, mode, minutes, manual) {
    const hour =
      mode === 'Cycle'
        ? (((6 + (t / (60 * minutes)) * 24) % 24) + 24) % 24
        : mode === 'Day'
          ? 12
          : mode === 'Night'
            ? 0
            : manual === 'night'
              ? 22
              : 18;
    const solar = Math.sin(((hour - 6) * Math.PI) / 12),
      dark = 1 - smooth(-0.2, 0.32, solar);
    const dawn = 1 - smooth(0.08, 0.43, Math.abs(solar)),
      angle = ((hour - 6) * Math.PI) / 12;
    const phase =
      hour < 4
        ? 'Midnight'
        : hour < 6
          ? 'Early morning'
          : hour < 8
            ? 'Sunrise'
            : hour < 12
              ? 'Morning'
              : hour < 16
                ? 'Afternoon'
                : hour < 18
                  ? 'Evening'
                  : hour < 20
                    ? 'Sunset'
                    : 'Night';
    const time = Math.floor(hour * 60 + 1e-6) % 1440;
    return {
      hour,
      dark: mode === 'Manual' ? +(manual === 'night') : dark,
      dawn,
      angle,
      phase,
      text:
        String(Math.floor(time / 60)).padStart(2, '0') + ':' + String(time % 60).padStart(2, '0'),
    };
  }
  const climates = {
    Clear: [0, 0, 0],
    Sunny: [0, 0, 0],
    Cloudy: [0, 0, 0.7],
    'Light rain': [0.48, 0, 0.5],
    'Heavy rain': [0.82, 0.12, 0.8],
    Fog: [0, 0.75, 0.35],
    Storm: [1, 0.2, 0.9],
    'Post-rain': [0.3, 0.06, 0.3],
  };
  const sequence = [
    'Sunny',
    'Cloudy',
    'Light rain',
    'Heavy rain',
    'Storm',
    'Post-rain',
    'Fog',
    'Clear',
  ];
  function climate(t, mode, interval, manual) {
    if (mode === 'Manual')
      return {
        kind: manual ? 'Light rain' : 'Clear',
        wet: manual ? 0.48 : 0,
        fog: 0,
        cloud: manual ? 0.5 : 0,
        rain: manual ? 0.48 : 0,
      };
    let kind = mode,
      from = mode,
      mix = 1;
    if (mode === 'Changing') {
      const span = 60 * interval,
        index = Math.floor(t / span);
      kind = sequence[index % sequence.length];
      from = index ? sequence[(index - 1) % sequence.length] : kind;
      mix = smooth(0, Math.min(12, span * 0.2), t % span);
    }
    const a = climates[from] || climates.Clear,
      b = climates[kind] || climates.Clear;
    const lerp = (i) => a[i] + (b[i] - a[i]) * mix;
    const precipitation = (k) => (k === 'Post-rain' ? 0 : climates[k]?.[0] || 0);
    return {
      kind: mix < 0.5 ? from : kind,
      wet: lerp(0),
      fog: lerp(1),
      cloud: lerp(2),
      rain: precipitation(from) + (precipitation(kind) - precipitation(from)) * mix,
    };
  }
  function update(g) {
    if (!g.roam) return;
    const o = g.living || (g.living = config(g)),
      w = g.world;
    if (!w) g.cityClock = clock(g.t, 'Manual', 12, g.settings?.timeOfDay);
    if (!w) g.climate = climate(g.t, 'Manual', 3, g.settings?.rain);
    if (!o.events) {
      g.cityEvent = null;
      return;
    }
    const index = Math.floor(g.t / 120);
    if (g.t % 120 < 75) {
      g.cityEvent = null;
      return;
    }
    // Nonblocking ambience only. Activity uses existing roads and never changes route data.
    const events = ['Festival', 'Market day', 'Road works', 'Power outage', 'Busy district'];
    const centers = [
      [-126, -126],
      [-126, 126],
      [126, -126],
      [126, 126],
      [210, 42],
    ];
    const [x, z] = centers[index % centers.length];
    if (!g.cityEvent || g.cityEvent.index !== index)
      g.cityEvent = { index, label: events[index % events.length], x, z };
  }
  function density(life, o) {
    const keep = (i, percent) => (i * 37 + 19) % 100 < percent;
    if (o.trafficDensity < 100)
      life.cars = life.cars.filter(
        (v, i) => v.service || v.highway || v.loop || keep(i, o.trafficDensity),
      );
    if (o.pedestrianDensity < 100)
      life.people = life.people.filter(
        (p, i) => p.node || p.routine || keep(i, o.pedestrianDensity),
      );
  }
  function detail(g) {
    return (g.living || config(g)).buildings;
  }
  function localEvent(g, x, z) {
    const e = g.cityEvent;
    return e && Math.hypot(e.x - x, e.z - z) < 58 ? e : null;
  }
  const quality = (g) =>
    g.settings?.quality === 'low' ? 'low' : g.settings?.quality === 'high' ? 'high' : 'medium';
  function building(c, b, g, label, scale) {
    const o = g.living || config(g),
      q = quality(g),
      night = g.darkness ?? +(g.settings?.timeOfDay === 'night');
    const { x, z, w, d, h } = b,
      hash = Math.abs(Math.round(x * 17 + z * 31)),
      id = hash % 11;
    const daylight = g.cityClock || clock(g.t, 'Manual', 12, g.settings?.timeOfDay);
    const shift = Math.min(6, h * 0.12) * (1 - night * 0.72);
    if (o.shadows) {
      const sx = Math.cos(daylight.angle) * shift,
        sz = -Math.sin(daylight.angle) * shift;
      c.fillStyle = '#18252f55';
      c.fillRect(x - w + sx, z - d + sz, w * 2, d * 2);
    }
    // Extrusion is drawn inward: roofs and walls never cross the existing collision footprint.
    const inset = Math.min(3.3, 1.0 + h * 0.047),
      a = x - w,
      bx = x + w,
      l = z - d,
      r = z + d;
    const wall = ['#7e7367', '#687f89', '#8a8076', '#857462', '#6e7d86', '#8e8d81'][id % 6];
    c.fillStyle = wall;
    c.fillRect(a, l, w * 2, d * 2);
    c.fillStyle = '#394753';
    c.fillRect(a, l, inset, d * 2);
    c.fillRect(a, l, w * 2, inset);
    const rx = a + inset,
      rz = l + inset,
      rw = w * 2 - inset - 0.55,
      rd = d * 2 - inset - 0.55;
    c.fillStyle = ['#a8a79d', '#9caaa9', '#bdad92', '#a9a18f', '#84959b', '#b6b5a9'][id % 6];
    c.fillRect(rx, rz, rw, rd);
    c.strokeStyle = '#e2ded080';
    c.lineWidth = 0.18;
    c.strokeRect(rx + 0.22, rz + 0.22, rw - 0.44, rd - 0.44);
    c.fillStyle = '#58636a';
    c.fillRect(rx + 0.6, rz + 0.6, rw - 1.2, 0.35);
    c.fillRect(rx + 0.6, rz + 0.6, 0.35, rd - 1.2);
    const outage = localEvent(g, x, z)?.label === 'Power outage';
    for (let u = a + 1.2; u < bx - 1; u += q === 'low' ? 4.4 : 2.45) {
      c.fillStyle =
        night > 0.35 && !outage && Math.round(u * 11 + hash) % 4 !== 0 ? '#fbd794' : '#7798a6';
      c.fillRect(u, l + 0.33, 1.22, Math.max(0.28, inset * 0.42));
      if (q !== 'low' && h > 28) {
        c.fillStyle = '#c1beb0';
        c.fillRect(u - 0.1, l + inset * 0.72, 1.42, 0.19);
      }
    }
    c.fillStyle = '#263746';
    c.fillRect(x - 0.85, l + 0.09, 1.7, Math.min(inset, 1.2));
    if (q !== 'low') {
      c.fillStyle = '#616d74';
      c.fillRect(x - 3, z - 1, 3.1, 2.6);
      c.fillStyle = '#c4cdce';
      c.fillRect(x - 2.7, z - 0.75, 2.55, 2.05);
      c.strokeStyle = '#69777c';
      c.lineWidth = 0.12;
      for (let i = 0; i < 5; i++) {
        c.beginPath();
        c.moveTo(x - 2.5 + i * 0.49, z - 0.57);
        c.lineTo(x - 2.5 + i * 0.49, z + 1.1);
        c.stroke();
      }
      if (hash % 3 === 0) {
        c.fillStyle = '#455662';
        c.beginPath();
        c.arc(x + 3, z + 2.3, 1.38, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = '#b2c0c0';
        c.beginPath();
        c.arc(x + 2.83, z + 2.5, 1.1, 0, Math.PI * 2);
        c.fill();
      }
      if (q === 'high' && h > 32) {
        c.strokeStyle = '#596c78';
        c.strokeRect(x - 3, z - 3, 6, 6);
      }
    }
    const names = [
      'HOMES',
      'APARTMENTS',
      'OFFICES',
      'MARKET',
      'HOTEL',
      'CAFE',
      'WAREHOUSE',
      'GARAGE',
      'MALL',
      'PARKING',
      'WORKSHOP',
    ];
    if (q !== 'low' && scale >= 4.5 && hash % 3 === 0)
      label(x, z + 4, names[id], 1.25, night > 0.35 ? '#ffe6af' : '#293e44');
  }
  function roads(c, g, visible) {
    if (!detail(g)) return;
    const o = g.living || config(g),
      q = quality(g);
    if (q === 'low') return;
    // Deterministic details, limited to visible grid lanes; no objects or collision changes.
    for (let n = -336; n <= 336; n += 84)
      for (let p = -320; p <= 320; p += 23) {
        if (Math.abs(p - Math.round(p / 84) * 84) < 18) continue;
        for (const axis of [0, 1]) {
          const x = axis ? p : n,
            z = axis ? n : p;
          if (!visible(x, z, 11)) continue;
          c.save();
          c.translate(x, z);
          if (axis) c.rotate(Math.PI / 2);
          const h = (n + 336) * 37 + (p + 320) * 13,
            u = (h % 15) - 7;
          c.fillStyle = '#303843';
          c.fillRect(u - 1, -1.15, 2.1, 2.3);
          c.strokeStyle = '#151d285f';
          c.lineWidth = 0.065;
          c.beginPath();
          c.moveTo(u - 2, -2.5);
          c.lineTo(u - 0.5, -1);
          c.lineTo(u + 0.1, -0.1);
          c.lineTo(u + 1.4, 0.4);
          c.stroke();
          c.fillStyle = '#232b32';
          c.beginPath();
          c.arc(-8, 3, 0.5, 0, Math.PI * 2);
          c.fill();
          c.strokeStyle = '#7a8281';
          c.lineWidth = 0.07;
          c.beginPath();
          c.arc(-8, 3, 0.37, 0, Math.PI * 2);
          c.stroke();
          if (o.reflections && (g.climate?.wet || 0) > 0.1) {
            c.fillStyle = '#9ab6c52b';
            c.beginPath();
            c.ellipse(8, -2, 0.62, 2.2, 0, 0, Math.PI * 2);
            c.fill();
          }
          if (h % 3 === 0) {
            c.strokeStyle = '#e1e3d7b0';
            c.lineWidth = 0.18;
            c.beginPath();
            c.moveTo(3.6, -2);
            c.lineTo(3.6, 1);
            c.lineTo(2.9, 0.2);
            c.moveTo(3.6, 1);
            c.lineTo(4.3, 0.2);
            c.stroke();
          }
          c.restore();
        }
      }
  }
  function eventDecor(c, g, visible, label) {
    const e = g.cityEvent;
    if (!e || !visible(e.x, e.z, 22)) return;
    if (e.label === 'Festival' || e.label === 'Market day') {
      for (let n = -3; n <= 3; n++) {
        c.fillStyle = ['#d69c4a', '#58a8ac', '#cf7a87'][(n + 3) % 3];
        c.fillRect(e.x + n * 2, e.z, 1.5, 0.5);
      }
    } else if (e.label === 'Road works') {
      // Signs sit inside the block, not on the drivable road.
      c.fillStyle = '#e2a74b';
      c.fillRect(e.x - 2, e.z - 1, 4, 2);
    }
    label(e.x, e.z + 6, e.label.toUpperCase(), 1.35, '#fff4ca');
  }
  function pedestrian(c, p, g) {
    if (p.fall || p.kneel > 0.25) return;
    const o = g.living || config(g),
      step = p.idle || g.settings?.reducedMotion ? 0 : Math.sin((p.stride || 0) * 1.6) * 0.17;
    c.strokeStyle = '#2c3742';
    c.lineWidth = 0.14;
    c.beginPath();
    c.moveTo(-0.11, -0.24);
    c.lineTo(-0.13, -0.44 + step);
    c.moveTo(0.11, -0.24);
    c.lineTo(0.13, -0.44 - step);
    c.stroke();
    if (o.weatherFX && g.settings?.rain && Number.isFinite(p.tint) && p.tint % 3 !== 0) {
      c.fillStyle = ['#335c72', '#c09a60', '#5e7170'][p.tint % 3];
      c.beginPath();
      c.arc(0.04, 0.1, 0.53, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = '#c0cbd280';
      c.lineWidth = 0.07;
      c.beginPath();
      c.moveTo(-0.32, -0.25);
      c.lineTo(0.04, 0.1);
      c.lineTo(0.37, 0.37);
      c.stroke();
    }
  }
  function vehicle(c, v, time, width, length, settings) {
    if (!settings?.buildings) return;
    for (const side of [-1, 1]) {
      c.fillStyle = '#303d49';
      c.fillRect(side * width * 0.5 - 0.12, length * 0.16, 0.24, 0.27);
      c.fillStyle = '#8dabb8';
      c.fillRect(side * width * 0.5 - 0.07, length * 0.16 + 0.03, 0.14, 0.07);
    }
    const shine = c.createLinearGradient(-width * 0.5, 0, width * 0.5, 0);
    shine.addColorStop(0, '#ffffff00');
    shine.addColorStop(0.28, '#ffffff27');
    shine.addColorStop(0.65, '#ffffff00');
    shine.addColorStop(1, '#15233039');
    c.fillStyle = shine;
    c.fillRect(-width * 0.43, -length * 0.35, width * 0.86, length * 0.7);
  }
  function nextStats(old, clean, elapsed) {
    if (old && old.version !== 1) return old;
    const n = (k) => (Number.isFinite(old?.[k]) ? clamp(Math.floor(old[k]), 0, 1e9) : 0);
    const streak = clean ? n('streak') + 1 : 0;
    return {
      version: 1,
      jobs: n('jobs') + 1,
      streak,
      best: Math.max(n('best'), streak),
      bestSeconds: Math.min(n('bestSeconds') || Infinity, Math.max(1, Math.round(elapsed))),
    };
  }
  return {
    read,
    edit,
    rows,
    config,
    density,
    clock,
    climate,
    update,
    detail,
    localEvent,
    building,
    roads,
    eventDecor,
    pedestrian,
    vehicle,
    nextStats,
    quality,
  };
})();
