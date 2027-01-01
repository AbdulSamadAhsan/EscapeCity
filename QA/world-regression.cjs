'use strict';
// Deterministic world fixtures with an isolated in-memory profile.
// From the repository root: node QA/world-regression.cjs [optional web root ...]
const vm = require('node:vm'),
  fs = require('node:fs'),
  path = require('node:path');
function testWorld(base, routes = false) {
  const manifest = fs.existsSync(path.join(base, 'career.html')) ? 'career.html' : 'index.html';
  const read = (f) => fs.readFileSync(path.join(base, f), 'utf8');
  const node = {
    insertAdjacentHTML() {},
    querySelector: (s) => (s.startsWith('meta[') ? null : node),
    querySelectorAll: () => [],
    createElement: () => ({ ...node, dataset: {}, style: {} }),
    getElementById: () => node,
    body: { dataset: {} },
    children: [],
    appendChild() {},
    append() {},
    setAttribute() {},
    addEventListener() {},
    style: {},
    classList: { add() {}, remove() {}, toggle() {} },
  };
  node.firstElementChild = node.lastElementChild = node.head = node;
  node.textContent = node.body.dataset.release;
  const db = new Map();
  const ctx = vm.createContext({
    structuredClone,
    localStorage: {
      getItem: (k) => db.get(k) || null,
      setItem: (k, v) => db.set(k, v),
      removeItem: (k) => db.delete(k),
    },
    console,
    document: node,
    performance,
    matchMedia: () => ({ matches: false }),
    navigator: {},
    innerHeight: 450,
    innerWidth: 800,
    addEventListener() {},
    dispatchEvent() {},
    setTimeout,
    clearTimeout,
    URL,
    URLSearchParams,
    location: { href: 'https://example.com/', search: '' },
    Event,
  });
  ctx.window = ctx;
  ctx.parent = ctx;
  const run = (src, filename = '<qa>') => vm.runInContext(src, ctx, { filename });
  run(
    'let qaSeed=73; Math.random=()=>((qaSeed=Math.imul(1664525,qaSeed)+1013904223)>>>0)/4294967296;',
  );
  for (const [, src] of read(manifest).matchAll(/<script src="([^"]+)"/g)) {
    const file = path.basename(src.split('?')[0]);
    if (/^(?:host|game|sound|launcher|crazygames-ready)\.js$/.test(file)) continue;
    if (!fs.existsSync(path.join(base, 'roam.js')) || read(manifest).includes('ecd-roam-')) {
      if (
        !/^(?:cl-(?:world|host|trips|rail)|station|rail-network|ecd-(?:host|roam|station|rail|trips)|stage|weather-pack|traffic-police-pack|holdings-|railway-|drive-pack|highway-|fuel-experience)/.test(
          file,
        )
      )
        continue;
    }
    // The hosted page references two Blob scripts. Their audited copies also ship with City Life.
    const localCopy = src.startsWith('https://') && ['holdings-pack-pump-2426.js', 'fuel-experience.js'].includes(file);
    let source = read(localCopy ? 'city-life/' + file : src.split('?')[0]);
    // Allow the route fixtures to inspect station itineraries only inside this VM.
    if (routes && (file === 'station.js' || file.startsWith('ecd-station-'))) {
      source = source.replace('return {near,clock,mesh', 'return {itinerary,pose,doorTime,near,clock,mesh');
    }
    run(source, file);
  }
  run(`function car(x=3,z=10,yaw=0,index=0,traffic=false){
 const events=[],g=new Cruise(index,(k,v)=>events.push([k,v]));
 Object.assign(g,{x,z,yaw,cam:yaw,events,settings:{},speed:0});
 if(!traffic){g.life.cars=[];g.life.people=[];g.life.parked=[];g.patrol.path=[]}
 return g
}
const steps=(g,n)=>{for(let i=0;i<n;i++)g.step(1/60)}`);

  const suite = routes ? require('./hosted-routes.cjs') : scenarios;
  const results = run('(' + suite.toString() + ')()');
  if (routes && results.passed.length + results.failed.length !== 139) throw new Error('Incomplete route coverage');
  console.log(
    base + ': ' + results.passed.length + ' passed, ' + results.failed.length + ' failed',
  );
  for (const [name, message] of results.failed) console.error('FAIL', name, message);
  if (results.failed.length) process.exitCode = 1;
}
function scenarios() {
  const failed = [],
    passed = [];
  const check = (name, fn) => {
    try {
      passed.push([name, fn()]);
    } catch (e) {
      failed.push([name, e.message]);
    }
  };
  const ok = (test, ...message) => {
    if (!test) throw Error(message.join(' '));
  };
  const stepTrip = (g, n) => {
    for (let i = 0; i < n; i++) {
      g.t += 1 / 60;
      Trips.tick(g, 1 / 60);
    }
  };
  const trip = (g, world = false) => {
    const save = { money: 40, car: 0, owned: [0, 1], settings: { fuel: false } };
    if (world) {
      save.world = { enabled: true, version: 1, handling: 'Normal' };
      OpenWorld.configure(g, save);
    }
    g.living = LivingCity.read({});
    g.saves = true;
    g.messages = [];
    Trips.start(g, save, false, { persist: () => g.saves, toast: (m) => g.messages.push(m) });
    return save;
  };
  const place = (g, point) =>
    Object.assign(g, {
      x: point.x,
      z: point.z,
      yaw: point.yaw || 0,
      lower: !!point.lower,
      speed: 0,
    });
  for (const bodyType of ['car', 'van', 'bus'])
    for (const side of [1, -1]) {
      check('Stationary turn and reverse ' + bodyType + ' ' + side, () => {
        const g = car(),
          p = { x: 3 + side * (bodyType === 'car' ? 2.5 : 2.85), z: 10, yaw: 0, car: 1 };
        g.life.parked = [p];
        g.analogSteer = side;
        g.bodyType = bodyType;
        steps(g, 120);
        const depth = vehiclePenetration(g, p),
          yaw = g.yaw;
        ok(!vehiclesOverlap(g, p) && yaw * side > 0.01, 'yaw', yaw, 'penetration', depth);
        g.analogSteer = 0;
        g.reverse = true;
        g.gas = true;
        steps(g, 90);
        ok(!vehiclesOverlap(g, p) && g.z < 9, 'reverse blocked', g.z);
        return { yaw, depth, reverseZ: g.z };
      });
    }
  check('Unobstructed steering, exit and walking', () => {
    const g = car();
    g.analogSteer = 1;
    steps(g, 60);
    ok(g.yaw > 0.45 && g.z === 10, 'steering changed', g.yaw);
    g.analogSteer = 0;
    g.toggleDriver();
    steps(g, 90);
    const p = g.walker;
    g.walkX = 1;
    g.walkY = 0;
    steps(g, 60);
    ok(g.onFoot && Math.hypot(g.walker.x - p.x, g.walker.z - p.z) > 3, 'walk blocked');
  });
  for (const id of ['supply', 'parallel', 'reverse', 'forward', 'cab']) {
    check('Storage rollback and single retry ' + id, () => {
      const g = car(),
        save = trip(g, id === 'cab');
      Trips.select(g, id);
      place(g, g.trip.goal);
      if (g.trip.job) {
        stepTrip(g, 600);
        ok(g.trip.stage === 1, 'no pickup');
        place(g, g.trip.goal);
      }
      if (g.trip.bay) {
        g.reverse = id === 'reverse';
        g.dist += 1;
      }
      const before = JSON.stringify(save);
      g.saves = false;
      stepTrip(g, 260);
      ok(
        g.trip.id === id &&
          save.money === 40 &&
          JSON.stringify(save) === before &&
          g.messages.at(-1).includes('pending'),
        'rollback',
        save.money,
        g.trip.id,
        g.messages.at(-1),
      );
      g.saves = true;
      stepTrip(g, 650);
      const expected = id === 'cab' ? 88 : id === 'supply' ? 70 : 50;
      ok(!g.trip.id && save.money === expected, 'retry', g.trip.id, save.money);
      stepTrip(g, 180);
      ok(save.money === expected, 'double reward');
      if (expected === 50) ok(save.parkingComplete.join(',') === id, 'completion flag');
      return { money: save.money };
    });
  }
  if (typeof RailwayExperience !== 'undefined')
    for (const kind of ['taxi', 'emergency']) {
      check('Rail passenger ' + kind, () => {
        const g = car(122, 542),
          s = RailwayExperience.state(g),
          coins = g.coins;
        RailwayExperience.command(g, kind, { money: 0 }, () => '');
        const j = s.job;
        ok(j, 'missing start');
        g.driver = 'out';
        g.footX = (j.to.x - g.x) / 2;
        g.footY = (g.z - j.to.z) / 2;
        g.t = 100;
        RailwayExperience.tick(g, 1 / 60);
        ok(s.job === j && g.coins === coins, 'walk credited', g.coins - coins);
        g.driver = 'in';
        place(g, j.to);
        g.speed = 3;
        RailwayExperience.tick(g, 1 / 60);
        ok(s.job === j, 'rolling credit');
        g.speed = 0;
        RailwayExperience.tick(g, 1 / 60);
        RailwayExperience.tick(g, 1 / 60);
        ok(!s.job && g.coins === coins + j.reward, 'vehicle credit', g.coins, g.driver, g.seated);
        return j.reward;
      });
    }
  for (const world of [false, true])
    for (const action of ['repair', 'paint', 'car']) {
      check('Garage save and retry ' + action + ' world=' + world, () => {
        const g = car(-75.5, 54),
          save = trip(g, world),
          t = g.trip;
        g.settings.fuel = true;
        g.cosmeticDamage = 2;
        if (world) {
          g.wear = 0.4;
          g.temp = 0.7;
          save.paints = [1, 3];
          g.paint = 1;
          save.fuelBook.tanks['own:1'] = { l: 12 };
        }
        Trips.select(g, 'supply');
        const parked = g.life.parked,
          vehicle = { fuelId: 'own:1', x: 16, z: 4, yaw: 0 };
        parked.push({ fuelId: 'p:1', x: 16, z: 18, yaw: 0 }, vehicle, {
          fuelId: 'p:2',
          x: 16,
          z: 26,
          yaw: 0,
        });
        const read = () =>
          JSON.stringify([
            save,
            g.car,
            g.bodyType,
            g.paint,
            g.cosmeticDamage,
            g.wear,
            g.temp,
            g.fuelId,
            g.tank,
            g.tankSpec,
            t.garage,
            t.fuel,
            t.empty,
            t.lastDist,
            t.nextSave,
            t.lastSaved,
            parked,
          ]);
        const before = read(),
          previous = { snapshot: save.trip, tank: g.tank, garage: t.garage, paints: save.paints };
        let writes = 0,
          saved;
        t.persist = () => {
          writes++;
          if (!g.saves) return false;
          saved = structuredClone(save);
          return true;
        };
        g.t += 2;
        g.saves = false;
        const request = () => Trips.service(g, action, action === 'car' ? 1 : 2);
        const count = g.messages.length;
        ok(!request() && writes === 1, 'rejected storage accepted');
        ok(
          read() === before &&
            g.tank === previous.tank &&
            save.trip === previous.snapshot &&
            save.paints === previous.paints &&
            t.garage === previous.garage,
          'side effects',
        );
        ok(
          parked === g.life.parked &&
            parked[1] === vehicle &&
            g.messages.length === count + 1 &&
            g.messages.at(-1).includes('Garage unchanged'),
          'parking or toast',
        );
        g.saves = true;
        ok(
          request() &&
            writes === 2 &&
            saved.trip.id === 'supply' &&
            saved.money === (action === 'car' ? 40 : 35),
          'retry not saved',
        );
        ok(parked.includes(vehicle) === (action !== 'car'), 'owned car duplication');
        if (action === 'repair')
          ok(saved.trip.condition === 0 && (!world || (!g.temp && !g.wear)), 'repair');
        if (action === 'paint') ok(saved.trip.paint === 2 && saved.paints[0] === 2, 'paint');
        if (action === 'car')
          ok(
            saved.trip.car === 1 &&
              g.tank === save.fuelBook.tanks['own:1'] &&
              (!world || g.tank.l === 12),
            'tank',
          );
        const resumed = car();
        if (world) OpenWorld.configure(resumed, saved);
        Trips.start(resumed, saved, true);
        ok(
          resumed.trip.id === 'supply' &&
            resumed.car === g.car &&
            resumed.paint === g.paint &&
            resumed.cosmeticDamage === g.cosmeticDamage &&
            resumed.tank.l === g.tank.l,
          'resume',
        );
      });
    }
  for (const job of [...Trips.jobs, ...Career.contracts])
    check('Delivery ' + job.id, () => {
      const g = car(),
        save = trip(g, true);
      if (['van', 'bus'].includes(job.rule)) g.bodyType = job.rule;
      if (job.needed) {
        save.world.career = {
          version: 1,
          xp: 50,
          bank: 0,
          count: 0,
          stars: 0,
          rides: 0,
          online: false,
          request: 0,
          history: [],
          badges: [],
          fleet: [],
        };
      }
      ok(Trips.select(g, job.id), 'select failed');
      place(g, g.trip.goal);
      stepTrip(g, 600);
      ok(g.trip.stage === 1 && save.money === 40, 'pickup', g.trip.hint);
      place(g, g.trip.goal);
      if (job.rule === 'freight') g.reverse = true;
      stepTrip(g, 600);
      ok(!g.trip.id && save.money > 40, 'drop', g.trip.hint, save.money);
      return save.money - 40;
    });
  for (const mode of ['Classic', 'Normal', 'Realistic'])
    for (const carID of [0, 1, 2, 3])
      check('Gear ' + mode + ' ' + carID, () => {
        const g = car(3, 10, 0, carID),
          change = (k) => {
            g.t += 0.3;
            return Transmission.select(g, k);
          };
        Transmission.configure(
          g,
          Transmission.read({ mode }),
          () => {},
          () => {},
        );
        g.speed = 14;
        ok(!change('R') && !change('P'), 'engaged in motion');
        g.speed = 0;
        if (mode === 'Realistic') ok(!change('P'), 'park interlock');
        g.stopping = true;
        ok(change('P'), 'park');
        g.stopping = false;
        ok(!change('D'), 'brake missing');
        g.stopping = true;
        ok(change('R') && g.reverse, 'reverse');
        g.speed = 2;
        ok(change('N') && g.reverse && !change('D'), 'neutral roll');
        g.speed = 0;
        ok(change('M') && !g.reverse, 'forward selection');
        ok(!change('-'), 'lower bound');
        for (let i = 2; i <= 5; i++) ok(change('+') && g.tx.gear === i, 'shift', i);
        ok(!change('+'), 'upper bound');
        g.speed = 36;
        ok(!change('-'), 'overspeed downshift');
      });
  return { failed, passed };
}
if (process.argv[2] === '--routes') {
  testWorld(process.argv[3] || 'site', true);
} else {
  for (const base of process.argv.length > 2 ? process.argv.slice(2) : ['web', 'web/city-life'])
    testWorld(base);
}
