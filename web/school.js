/**
 * school.js — Driving school.
 * Provides training and related challenges.
 * Beginner guide: docs/CODE_GUIDE.md. Script load order is defined in web/index.html.
 */
globalThis.School = (() => {
  const lessons = [
    ['Acceleration', 'Reach 30 km/h from rest', (g) => !g.reverse && g.speed >= 30 / 3.6],
    [
      'Braking',
      'Reach 30 km/h then brake to rest',
      (g, s) => s.peak >= 30 / 3.6 && g.stopped && g.stopping,
    ],
    ['Steering', 'Turn 60° while moving', (g, s) => s.turn >= Math.PI / 3],
    ['Reverse', 'Back up 8 m', (g, s) => s.reverse >= 8],
    ['Parallel parking', 'Follow GPS and park inside the lines', null, 'parallel'],
    ['Reverse parking', 'Back into the marked bay', null, 'reverse'],
    [
      'Highway merge',
      'Join a waterfront highway and reach 50 km/h',
      (g, s) => s.city && Math.abs(g.x) > 375 && g.speed >= 50 / 3.6,
    ],
    [
      'Signals',
      'Stop within 6 m of a red light',
      (g) => {
        const a = Signals.ahead(g);
        return g.stopped && a?.color === 'red' && a.distance <= 6;
      },
    ],
    ['Roundabout', 'Drive 60 m on a city loop', (g, s) => s.loop >= 60],
    [
      'Lane change',
      'Signal and move across 4 m on a straight highway',
      (g, s) =>
        Math.abs(g.x) > 375 && Math.abs(g.z) < 300 && g.blinker && Math.abs(g.x - s.lane) >= 4,
    ],
    [
      'Crossings',
      'Stop near a pedestrian crossing',
      (g) => g.stopped && g.life.crossing.some((p) => Math.hypot(p.x - g.x, p.z - g.z) < 12),
    ],
    [
      'Emergency braking',
      'Brake from 50 km/h within 22 m',
      (g, s) => g.stopped && s.brake != null && g.dist - s.brake <= 22,
    ],
    ['Rain', 'Drive 100 m in rain', (g, s) => s.wet >= 100],
    ['Night', 'Drive 100 m at night with lights on', (g, s) => s.night >= 100],
  ];
  function panel(g) {
    return (
      Career.card(
        'practice',
        g.exam ? 'Driving test' : 'Practice',
        'Switch modes · Tests allow 180 s per lesson. Start stopped. New lessons replace your GPS route.',
      ) +
      lessons
        .map(([name, hint], i) =>
          Career.card(
            'lesson-' + i,
            (g.trip.save.world.passed?.includes(i) ? '✓ ' : '') + name,
            hint,
          ),
        )
        .join('')
    );
  }
  function start(g, i) {
    if (!g.stopped || !g.seated) return false;
    Trips.select(g, lessons[i][3] || null);
    g.eventRun = null;
    g.school = {
      i,
      started: g.t,
      peak: 0,
      turn: 0,
      reverse: 0,
      loop: 0,
      wet: 0,
      night: 0,
      lane: g.x,
      dist: g.dist,
      yaw: g.yaw,
      city: Math.abs(g.x) < 348,
    };
    return true;
  }
  function tick(g, parked) {
    const s = g.school;
    if (!s) return;
    const d = Math.max(0, g.dist - s.dist);
    s.dist = g.dist;
    s.city ||= Math.abs(g.x) < 348;
    s.peak = Math.max(s.peak, g.speed);
    if (d) s.turn += Math.abs(g.yaw - s.yaw);
    s.yaw = g.yaw;
    if (g.reverse) s.reverse += d;
    if (onLoop(g.x, g.z)) s.loop += d;
    if (!g.blinker || Math.abs(g.x) < 375) s.lane = g.x;
    if (g.stopping && g.speed >= 13.5) s.brake ??= g.dist;
    if (!g.stopping) s.brake = null;
    if (g.settings.rain && g.environment !== 'tunnel') s.wet += d;
    if (g.settings.timeOfDay === 'night' && g.headlights) s.night += d;
    const [name, , check, bay] = lessons[s.i];
    if (g.exam && g.t - s.started > 180) {
      g.school = null;
      g.trip.toast('Time up · Retry in School');
      return;
    }
    if (!g.seated || !(bay ? parked === bay : check(g, s))) return;
    g.school = null;
    if (g.exam) {
      const passed = (g.trip.save.world.passed ??= []);
      if (!passed.includes(s.i)) passed.push(s.i);
      Trips.snapshot(g);
    }
    g.trip.toast(name + (g.exam ? ' · Passed' : ' · Practice complete'));
  }
  return { panel, start, tick, hint: (g) => lessons[g.school.i][1] };
})();
