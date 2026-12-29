'use strict';
// Offline deterministic race simulations. Extract unmodified closures from the shipped bundles.
// The controller sets only the gas pedal, calls turn() on visible gap changes and activates a charged power.
const fs = require('node:fs'),
  vm = require('node:vm'),
  path = require('node:path'),
  assert = require('node:assert/strict');
const dir = process.argv[2] || 'site';
const host = fs.readFileSync(path.join(dir, 'ecd-host-pack-305ca41dd6cd-2590e0052777.js'), 'utf8');
const drive = fs.readFileSync(path.join(dir, 'drive-pack-d4c874a8b680.js'), 'utf8');
const ctx = vm.createContext({ Math, Number, Object, Array });
function run(text, from, to) {
  const a = text.indexOf(from),
    b = text.indexOf(to, a);
  assert.ok(a >= 0 && b > a);
  vm.runInContext(text.slice(a, b), ctx);
}
run(host, '// Road distances are metres.', '// Optional 2.4.0');
run(drive, 'globalThis.Transmission=', '// Reflow only');
const { Chase, Transmission } = ctx,
  dt = 1 / 60;
const stats = [];
function race(city, car, seed, steer, endless) {
  const events = {};
  const g = new Chase(city, car, endless, seed, (k) => {
    events[k] = (events[k] || 0) + 1;
  });
  Transmission.configure(
    g,
    Transmission.read(),
    () => {},
    () => {},
  );
  g.gas = true;
  let steps = 0,
    turns = 0,
    maxGear = 1,
    peakObjects = 0;
  while (!g.over && steps < (endless ? 180 : 170) * 60) {
    if (steer) {
      // A deterministic controller selects the free lane in the nearest row of obstacles.
      let row = Infinity;
      for (const o of g.objects)
        if (['gate', 'block', 'traffic'].includes(o.kind) && o.mark >= g.dist - 5 && o.mark < row)
          row = o.mark;
      if (Number.isFinite(row) && row - g.dist < 85) {
        const gap = g.objects.find(
          (o) => o.mark === row && ['coin', 'ramp', 'energy', 'repair'].includes(o.kind),
        );
        if (gap && gap.lane !== g.target) {
          g.turn(gap.lane - g.target);
          turns++;
        }
      }
    }
    if (g.speed > 1 && g.charge === 100) g.activate();
    Transmission.before(g, dt);
    g.step(dt);
    Transmission.after(g);
    maxGear = Math.max(maxGear, g.tx.gear);
    peakObjects = Math.max(peakObjects, g.objects.length);
    assert.ok(
      Number.isFinite(g.dist + g.points + g.coins + g.speed + g.heading + g.tx.rpm + g.lane),
    );
    assert.ok(g.lane >= 0 && g.lane <= 3 && g.hits === Number(events.crash || 0));
    steps++;
  }
  if (!endless) assert.ok(g.over);
  if (g.finish) {
    assert.equal(events.win, 1);
    assert.equal(g.dist, g.goal);
  }
  if (g.busted) {
    assert.equal(events.fail, 1);
    assert.equal(g.damage, 4);
  }
  if (endless) assert.equal(g.finish, false);
  stats.push({
    controller: steer ? 'guided' : 'straight',
    seed,
    route: endless ? 'Endless' : Chase.routes[city].name,
    vehicle: Chase.cars[car].name,
    outcome: g.finish ? 'win' : g.busted ? 'loss' : 'active',
    metres: +g.dist.toFixed(2),
    simSeconds: +(steps * dt).toFixed(3),
    turns,
    maxGear,
    level: g.level,
    peakObjects,
    points: g.points,
    credits: g.coins,
    damage: g.damage,
    events,
  });
}
const seeds = process.argv.slice(3).length ? process.argv.slice(3).map(Number) : [42];
for (const seed of seeds)
  for (const steer of [true, false]) {
    for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) race(i, j, seed, steer, false);
    for (let j = 0; j < 4; j++) race(0, j, seed, steer, true);
  }
const summaries = [];
for (const controller of ['guided', 'straight'])
  for (const endless of [false, true]) {
    const list = stats.filter(
      (s) => s.controller === controller && (s.route === 'Endless') === endless,
    );
    const sum = (f) => list.reduce((s, t) => s + f(t), 0);
    const n = (k) => sum((t) => t.events[k] || 0);
    summaries.push({
      controller,
      endless,
      runs: list.length,
      won: n('win'),
      lost: n('fail'),
      active: sum((t) => Number(t.outcome === 'active')),
      metres: +sum((t) => t.metres).toFixed(2),
      crashes: n('crash'),
      coins: n('coin'),
      jumps: n('jump'),
      landings: n('land'),
      boost: n('boost'),
      maxObjects: Math.max(...list.map((s) => s.peakObjects)),
    });
  }
if (seeds.length === 1 && seeds[0] === 42) {
  const reference = require('./race-results-2.4.27.json');
  assert.deepEqual(stats, reference, 'Race results diverge from the verified release');
  console.log('All', stats.length, 'race outcomes match build 2.4.27');
} else console.log(JSON.stringify(summaries, null, 2));
