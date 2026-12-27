/**
 * challenge.js — Driving challenges.
 * Handles optional in-game driving challenges.
 * Beginner guide: docs/CODE_GUIDE.md. Script load order is defined in web/index.html.
 */
globalThis.Challenge = (() => {
  const modes = [
    ['Time trial', 120, ['plaza', 'station', 'office', 'hospital'], 'Stop at four checkpoints'],
    [
      'City circuit',
      220,
      ['plaza', 'market', 'works', 'terminal', 'plaza'],
      'Return to the plaza via three districts',
    ],
    ['Highway run', 180, ['easttoll', 'eastnorthtoll'], 'Drive 180 m on the highway between tolls'],
    [
      'Parking challenge',
      240,
      ['forward', 'reverse', 'parallel'],
      'Complete all three parking maneuvers',
    ],
    ['Drift challenge', 90, [], 'Score 120 drift points in one combo · Normal or Realistic'],
    [
      'Exploration',
      0,
      ['cafe', 'heights', 'park', 'hotel'],
      'Visit four landmarks at your own pace',
    ],
  ];
  function panel(g) {
    return (
      '<small>Starting a challenge replaces the active route. The timer runs only while driving. Earn a personal best and a completion badge. Challenges end on restart.</small>' +
      modes
        .map(([name, limit, , detail], i) => {
          const best = g.trip.save.world.records?.[i];
          return Career.card(
            'challenge-' + i,
            name + (limit ? ' · ' + limit + ' s' : ''),
            detail + (best ? ' · ✓ Best ' + best + ' s' : ''),
          );
        })
        .join('')
    );
  }
  function start(g, i) {
    if (i === 4 && !Drive.advanced(g)) return false;
    const [name, limit, route] = modes[i];
    Trips.select(g, route[0] || null);
    g.school = null;
    g.driftPts = g.chainTime = 0;
    g.eventRun = { name, limit, route, i, step: 0, elapsed: 0, highway: 0, last: g.dist };
    return true;
  }
  function tick(g, dt, arrived) {
    const run = g.eventRun;
    if (!run) return;
    run.elapsed += dt;
    if (run.limit && run.elapsed > run.limit) {
      g.eventRun = null;
      g.trip.toast('Time up · Retry in Challenges');
      return;
    }
    if (run.step && Math.abs(g.x) > 375) run.highway += Math.max(0, g.dist - run.last);
    run.last = g.dist;
    if (run.i === 4) {
      if (!(g.driftPts >= 120)) return;
    } else {
      if (!arrived) return;
      if (arrived !== run.route[run.step]) {
        g.eventRun = null;
        return;
      }
      if (run.i === 2 && run.step && run.highway < 180) {
        g.eventRun = null;
        g.trip.toast('Use the highway for at least 180 m');
        return;
      }
      if (++run.step < run.route.length) {
        Trips.select(g, run.route[run.step]);
        g.eventRun = run;
        return;
      }
    }
    const records = (g.trip.save.world.records ??= {}),
      time = Math.max(0.1, Math.round(run.elapsed * 10) / 10);
    records[run.i] = Math.min(records[run.i] || Infinity, time);
    g.eventRun = null;
    Trips.snapshot(g);
    g.trip.toast(run.name + ' complete · ' + time + ' s');
  }
  function status(g) {
    const r = g.eventRun;
    return (
      (r.limit ? Math.ceil(r.limit - r.elapsed) + ' s' : 'Explore') +
      ' · ' +
      (r.i === 4 ? Math.floor(g.driftPts || 0) + '/120' : r.step + 1 + '/' + r.route.length)
    );
  }
  return { panel, start, tick, status };
})();
