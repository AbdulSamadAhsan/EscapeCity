/**
 * world.js — Open world helpers.
 * Contains shared simulation helpers for the world.
 * Beginner guide: docs/CODE_GUIDE.md. Script load order is defined in web/index.html.
 */
// Optional Free Roam extensions. The v1 trip and settings remain independently readable.
globalThis.OpenWorld = (() => {
  const choices = {
    camera: ['Auto', 'Top down', 'High chase', 'Cockpit', 'Cinematic', 'Angled map', 'North map'],
    zoom: [100, 115, 85],
    handling: ['Arcade', 'Normal', 'Realistic'],
    gears: ['Auto', 'Manual'],
    wear: ['Off', 'On'],
    clock: ['Manual', 'Cycle', 'Day', 'Night'],
    minutes: [12, 24, 6],
    sky: [
      'Manual',
      'Clear',
      'Light rain',
      'Heavy rain',
      'Fog',
      'Storm',
      'Changing',
      'Sunny',
      'Cloudy',
      'Post-rain',
    ],
    interval: [3, 5, 1],
    driver: ['Classic', 'Jade', 'Indigo', 'Coral'],
    pace: ['Walk', 'Run'],
  };
  const labels = {
    driver: 'Driver suit',
    pace: 'On foot',
    gears: 'Transmission',
    wear: 'Heat and tire wear',
    camera: 'Camera',
    zoom: 'Zoom %',
    handling: 'Driving',
    clock: 'Time',
    minutes: 'Day length (min)',
    sky: 'Weather',
    interval: 'Weather interval (min)',
  };
  function options(save) {
    const w = save.world;
    if (w?.version !== 1 || w.enabled !== true) return null;
    return Object.fromEntries(
      Object.entries(choices).map(([k, list]) => [k, list.includes(w[k]) ? w[k] : list[0]]),
    );
  }
  function rows(save, choice) {
    const o = options(save);
    let html = choice(
      'world-toggle',
      'Open World · ' + (o ? 'On' : 'Off'),
      '2.0 preview · Pause in Free Roam to open Career & school. Original settings remain available.',
      !!o,
    );
    if (o)
      for (const [k, list] of Object.entries(choices)) {
        if ((k === 'gears' || k === 'wear') && o.handling === 'Arcade') continue;
        if ((k === 'minutes' && o.clock !== 'Cycle') || (k === 'interval' && o.sky !== 'Changing'))
          continue;
        html += choice(
          'world-' + k,
          labels[k] + ' · ' + o[k],
          k === 'handling'
            ? 'Normal and Realistic add handbrake (Space), cruise (V), manual gears (Z/C) and garage parts.'
            : 'Tap to cycle through ' + list.join(' / '),
        );
      }
    return html;
  }
  function change(save, key) {
    if (save.world !== undefined && save.world?.version !== 1) return false;
    const w = { version: 1, ...save.world };
    if (key === 'toggle') w.enabled = !w.enabled;
    else if (choices[key]) {
      const list = choices[key];
      w[key] = list[(list.indexOf(options(save)[key]) + 1) % list.length];
    } else return false;
    if (!cityHost.commitWorld({ ...save, world: w })) return false;
    save.world = w;
    return true;
  }
  function configure(g, save) {
    const was = g.world;
    g.world = options(save);
    g.settings = g.world ? { ...save.settings } : save.settings;
    g.manual = save.settings;
    g.darkness = undefined;
    g.weatherKind = null;
    g.climate = null;
    g.living = LivingCity.read(save.settings.living);
    if (was && !g.world) {
      g.school = null;
      g.eventRun = null;
      g.headlights = g.settings.timeOfDay === 'night';
    }
    if (g.world) update(g, true);
  }
  function update(g, reset = false) {
    const o = g.world,
      s = g.settings;
    const clock = LivingCity.clock(g.t, o.clock, o.minutes, g.manual.timeOfDay);
    const climate = LivingCity.climate(g.t, o.sky, o.interval, g.manual.rain);
    const dark = clock.dark,
      kind = climate.kind,
      night = dark >= 0.5;
    g.cityClock = clock;
    g.climate = climate;
    g.darkness = dark;
    g.weatherKind = kind;
    s.timeOfDay = night ? 'night' : 'sunset';
    s.rain = climate.rain > 0.04;
    const auto = night || climate.fog > 0.25 || climate.rain > 0.65;
    if (reset || g.autoLights !== auto) g.headlights = auto;
    g.autoLights = auto;
  }
  function grip(g) {
    const preset = g.world?.handling;
    if (!preset || preset === 'Arcade') return 1;
    const surface = g.surface === 'grass' ? 0.55 : 1;
    return surface * (preset === 'Normal' ? 0.95 : 0.88);
  }
  function turn(g, yaw, grip) {
    if (!g.world || g.world.handling === 'Arcade' || g.speed < 1) return yaw;
    const limit = ((g.world.handling === 'Normal' ? 13 : 9.81) * g.handling.grip * grip) / g.speed;
    return Math.max(-limit, Math.min(limit, yaw));
  }
  function atmosphere(view, g) {
    const { c, w, h } = view;
    if (g.environment === 'tunnel' || g.living?.weatherFX === false) return;
    c.save();
    if ((g.climate?.fog || 0) > 0.01) {
      const haze = c.createLinearGradient(0, 0, 0, h);
      haze.addColorStop(0, '#bbc9da99');
      haze.addColorStop(0.38, '#b2c5d8bb');
      haze.addColorStop(0.88, '#b6cdde21');
      c.globalAlpha = Math.min(1, g.climate.fog / 0.75);
      c.fillStyle = haze;
      c.fillRect(0, 0, w, h);
    } else if (g.weatherKind === 'Storm') {
      const glow =
        g.settings.reducedMotion || !g.settings.effects || !g.living?.lightning
          ? 0
          : Math.max(0, Math.sin(g.t * 0.87) - 0.94) * 3;
      c.fillStyle = '#16214455';
      c.fillRect(0, 0, w, h);
      c.globalAlpha = glow;
      c.fillStyle = '#c4ddff';
      c.fillRect(0, 0, w, h);
    }
    c.restore();
  }
  function suit(g) {
    return { Jade: '#36f7ae', Indigo: '#a19aff', Coral: '#ff785b' }[g.world?.driver];
  }
  return { suit, options, rows, change, configure, update, grip, turn, atmosphere };
})();
