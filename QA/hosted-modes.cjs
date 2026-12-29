'use strict';
// Node 22+ fixtures for the production asset layout. No network, player storage or browser.
const fs = require('node:fs'),
  vm = require('node:vm'),
  zlib = require('node:zlib');
const assert = require('node:assert/strict'),
  path = require('node:path');
const root = process.argv[2] || 'site';
const isRepo = fs.existsSync(path.join(root, 'web/host.js'));
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const results = {};
let failed = 0;
function test(name, check) {
  try {
    const output = check() || 'ok';
    results[name] = { pass: true, output };
  } catch (e) {
    failed++;
    results[name] = {
      pass: false,
      reason: e.message.slice(0, 350),
      line: e.stack
        .split('\n')
        .find((x) => x.includes('hosted-modes.cjs'))
        ?.trim(),
    };
  }
}
function storage() {
  const items = new Map();
  return { getItem: (k) => items.get(k) ?? null, setItem: (k, v) => items.set(k, String(v)) };
}
function harness(db = storage()) {
  const nodes = {},
    events = {};
  const node = (key) =>
    (nodes[key] ??= {
      listeners: {},
      dataset: {},
      classList: { remove() {}, add() {} },
      children: [],
      hidden: false,
      hasAttribute() {
        return false;
      },
      addEventListener(type, cb) {
        this.listeners[type] = cb;
      },
      appendChild(x) {
        nodes['#' + x.id] = x;
        this.children.push(x);
      },
      focus() {},
      querySelector: node,
      querySelectorAll() {
        return [];
      },
      getBoundingClientRect: () => ({ width: 0, height: 0 }),
      getContext: () => ({}),
      setAttribute() {},
      after(x) {
        nodes['#' + x.id] = x;
      },
      click() {
        this.listeners.click?.({ stopPropagation() {} });
      },
    });
  let n = 0;
  const ctx = {
    document: {
      body: node('body'),
      head: node('head'),
      querySelector: (key) => (key.startsWith('meta') ? null : node(key)),
      createElement: () => node('new' + ++n),
      getElementById: (id) => node('#' + id),
      addEventListener() {},
    },
    location: new URL('https://example.org/'),
    localStorage: db,
    performance,
    URL,
    URLSearchParams,
    devicePixelRatio: 1,
    setTimeout() {},
    clearTimeout() {},
    setInterval() {},
    cancelAnimationFrame() {},
    requestAnimationFrame() {
      return 1;
    },
    addEventListener(name, fun) {
      events[name] = fun;
    },
    MutationObserver: class {
      observe() {}
    },
  };
  ctx.window = ctx.parent = ctx;
  vm.createContext(ctx);
  return { run: (s, f) => vm.runInContext(s, ctx, { filename: f }), node, ctx, events, db };
}
const hosts = isRepo
  ? ['web/host.js', 'web/city-life/cl-host.js']
  : ['ecd-host-pack-305ca41dd6cd-2590e0052777.js', 'city-life/cl-host.js'];
for (const filename of hosts) {
  const source = read(filename).split('// Escape City · motor')[0];
  const key = filename.includes('cl-host') ? 'escape-city.life.drive.1' : 'escape-city.save.1';
  const mirror = key + '.recovery.1';
  const legacy = {
    money: 73,
    car: 2,
    owned: [0, 2],
    cleared: 3,
    best: [45, 56],
    adventureV1: { stars: 13 },
  };
  const current = { ...legacy, fuelBook: { version: 1, prepaid: 0.5, tanks: {} } };
  function load(primary, backup) {
    const h = harness();
    if (primary != null) h.db.setItem(key, primary);
    if (backup != null) h.db.setItem(mirror, backup);
    h.run(source, filename);
    return { host: h.ctx.cityHost, db: h.db, goals: h.ctx.DriftGoals };
  }
  test(key + ' / missing primary', () => {
    const { host, db } = load(null, JSON.stringify(current));
    const p = host.load();
    host.save({ ...p, mute: true });
    assert.equal(
      JSON.parse(db.getItem(mirror)).money,
      73,
      'a missing primary must not overwrite the only remaining backup',
    );
    assert.equal(p.car, 2);
    assert.equal(p.adventureV1.stars, 13);
    assert.ok(host.recovered);
  });
  test(key + ' / malformed primary with fuel', () => {
    const { host, db } = load('{', JSON.stringify(current));
    const p = host.load();
    assert.equal(p.money, 73);
    p.money++;
    assert.equal(host.save(p), true, 'recovered fuel profile must be writable');
    assert.equal(JSON.parse(db.getItem(key)).money, 74);
    assert.equal(db.getItem(mirror), db.getItem(key));
    assert.equal(host.load().money, 74);
  });
  test(key + ' / conflict + bad copies + empty', () => {
    for (const raw of [null, '{', JSON.stringify(current)]) {
      const { host, db } = load(raw, JSON.stringify(current));
      const p = host.load();
      db.setItem(key, '{"money":500}');
      assert.equal(host.save(p), false);
      assert.equal(host.commitWorld(p), false);
      assert.equal(db.getItem(key), '{"money":500}');
    }
    for (const raw of [null, '{']) {
      const { host, db } = load(raw, '{}bad');
      host.load();
      assert.equal(host.save(legacy), false, 'damaged backup must remain untouched');
      assert.equal(db.getItem(mirror), '{}bad');
    }
    const { host, db } = load();
    host.load();
    assert.equal(host.recovered, false);
    assert.ok(host.save(legacy));
    assert.equal(JSON.parse(db.getItem(key)).money, 73);
  });
  test(key + ' / migration backup', () => {
    const prior = JSON.stringify(legacy);
    const { host, db } = load('{', prior);
    host.load();
    assert.ok(host.save(current));
    assert.equal(db.getItem(key + '.before-fuel.1'), prior);
    const world = load('{', prior);
    world.host.load();
    assert.ok(world.host.commitWorld(current));
    assert.equal(world.db.getItem(key + '.before-world.1'), prior);
  });
  if (!isRepo)
    test(key + ' / 16 days of race goals', () => {
      const { goals } = load();
      const profile = {},
        run = { damage: 1, coins: 0 },
        seen = new Set();
      for (let day = 20800; day < 20816; day++) {
        const tasks = goals.tasks(profile, day);
        assert.equal(new Set(tasks.map((t) => t.key)).size, 3);
        const old = run.coins;
        for (const key of ['coin', 'jump', 'near', 'boost', 'win', 'smash'])
          for (let i = 0; i < 18; i++) goals.event(profile, run, key, { kind: 'skycoin' }, day);
        for (const t of goals.tasks(profile, day)) {
          assert.equal(t.count, t.target);
          seen.add(t.key);
        }
        assert.equal(
          run.coins - old,
          tasks.reduce((s, t) => s + t.credits, 0) + (day === 20800 ? 7 : 0),
        );
      }
      assert.equal(seen.size, 8);
      return [...seen];
    });
}
if (!isRepo) {
  const modeKey = 'ecd.optionalModes.v1',
    optional = 'ecd-optional-modes-39844b9c5423.js';
  function modes(db) {
    const h = harness(db);
    h.run(read(optional), optional);
    const api = h.ctx.ECDOptionalModes;
    api.open();
    const input = (code, down = true) =>
      h.events[down ? 'keydown' : 'keyup']({
        code,
        stopImmediatePropagation() {},
        preventDefault() {},
      });
    const tick = (n, dt = 1 / 60) => {
      for (let i = 0; i < n; i++) api.testing.advance(dt);
    };
    return { ...h, api, tick, input, move: api.testing.player };
  }
  test('optional / reverse reading', () => {
    for (const id of ['stunt', 'race', 'career']) {
      const { api, tick, input, node } = modes();
      api.start(id);
      input('KeyS');
      tick(30);
      assert.equal(node('#ecd-speed').textContent, 'R 17 km/h');
      input('KeyS', false);
      api.pause(true);
      tick(10);
      assert.ok(api.status().paused);
    }
  });
  test('optional / stale tab', () => {
    const db = storage(),
      a = modes(db),
      b = modes(db);
    a.api.start('race');
    b.api.start('stunt');
    assert.equal(JSON.parse(db.getItem(modeKey)).race.wins, 0);
    assert.equal(
      JSON.parse(db.getItem(modeKey)).race.attempts,
      1,
      'second tab silently replaced the first race record',
    );
  });
  test('optional / unreadable or newer record', () => {
    for (const v of ['{', '{"version":2,"progress":9}']) {
      const db = storage();
      db.setItem(modeKey, v);
      const { api } = modes(db);
      api.start('race');
      assert.equal(db.getItem(modeKey), v);
    }
  });
  test('optional / three assignments and licence failure', () => {
    const { api, tick, move, node, db } = modes();
    const jobs = {
      taxi: [
        [610, 275],
        [1080, 700],
      ],
      courier: [
        [850, 275],
        [1180, 700],
      ],
      licence: [
        [610, 275],
        [730, 700],
        [1170, 480],
      ],
    };
    for (const [job, stops] of Object.entries(jobs)) {
      api.start('career', job);
      for (const [x, y] of stops) {
        move({ x, y, v: 0 });
        tick(1);
      }
      assert.ok(api.status().finished);
      assert.equal(api.status().progress.career.jobs[job], 1);
      tick(100);
    }
    api.start('career', 'licence');
    move({ x: 480, y: 485, v: 0 });
    tick(150);
    for (const [x, y] of jobs.licence) {
      move({ x, y, v: 0 });
      tick(1);
    }
    assert.ok(node('#ecd-banner').textContent.startsWith('LICENCE FAILED'));
    const c = modes(db).api.status().progress.career;
    assert.equal(c.completed, 3);
    assert.equal(c.credits, 640);
    assert.equal(c.xp, 225);
    return c;
  });
  test('optional / five ramp landings and timeout', () => {
    const { api, tick, move } = modes();
    api.start('stunt');
    for (const { x, y } of api.testing.ramps) {
      const old = api.status().score;
      move({ x, y, v: 225, a: 0 });
      tick(180);
      assert.ok(api.status().score > old);
    }
    tick(6001);
    assert.ok(api.status().finished);
    return api.status().progress.stunt;
  });
  test('optional / race checkpoints and AI', () => {
    const { api, tick, move } = modes();
    api.start('race');
    const track = api.testing.track;
    move(track[4]);
    tick(1);
    assert.equal(api.status().laps, 0);
    for (let i = 1; i <= 16; i++) {
      move(track[i % 8]);
      tick(1);
    }
    assert.equal(api.status().progress.race.wins, 1);
    api.start('race');
    tick(18001);
    assert.equal(api.status().rivalLaps, 2);
    assert.equal(api.status().progress.race.wins, 1);
  });
  const encoded = [1, 2, 3, 4].map((i) => read('adventure-payload-' + i + '.txt')).join('');
  const adventure = read('adventure-loader.js').includes('DecompressionStream')
    ? JSON.parse(zlib.gunzipSync(Buffer.from(encoded, 'base64'))).js
    : read('adventure-loader.js');
  const world = read('ecd-roam-93e9e35ed2a0.js');
  const regions =
    world.slice(0, world.indexOf('// Local coordinates measured')) +
    world.slice(world.indexOf('function roadSpan('), world.indexOf('const rise='));
  function adventureFixture() {
    const h = harness();
    h.run(
      regions + '\nclass Cruise{step(dt){this.t+=dt}};const Trips={};',
      'Adventure zone helpers',
    );
    h.run(adventure, 'Adventure');
    h.node('#adventureStart').click();
    const g = h.run('new Cruise()'),
      api = h.ctx.EscapeAdventure;
    Object.assign(g, {
      seated: true,
      stopped: true,
      t: 0,
      x: 0,
      z: -15,
      dist: 0,
      yaw: 0,
      lower: false,
      collisionAt: -1,
      trip: { save: {}, persist: () => true },
    });
    const tick = () => g.step(0.4);
    const visit = (id, lower = id === 'underpass') => {
      Object.assign(g, { x: api.sites[id].x, z: api.sites[id].z, lower });
      tick();
    };
    const action = (cmd) => {
      h.node('#adventureOpen').click();
      h.node('#adventureHub').listeners.click({
        target: { closest: () => ({ dataset: { adventure: cmd } }) },
      });
    };
    tick();
    assert.ok(api.active);
    return { api, g, tick, visit, action };
  }
  test('Adventure / Continue', () => {
    const { api, g, action, visit } = adventureFixture();
    action('quest:welcome');
    visit('plaza');
    assert.equal(api.progress.active.step, 1);
    visit('market');
    action('quest:welcome');
    assert.equal(api.progress.active.step, 1);
    visit('hospital');
    assert.equal(api.progress.stars, 3);
    action('quest:smooth');
    g.dist = 200;
    visit('market');
    action('quest:smooth');
    g.dist = 301;
    visit('garage');
    assert.equal(api.progress.stars, 8);
  });
  test('Adventure / wrong road at Market', () => {
    const { api, action, visit } = adventureFixture();
    action('quest:tunnel');
    visit('underpass', false);
    action('collect:tunnel');
    assert.equal(api.progress.active.step, 0);
    assert.equal(api.progress.collected.length, 0);
    visit('underpass', true);
    assert.equal(api.progress.active.step, 1);
    action('collect:tunnel');
    assert.equal(api.progress.collected.length, 1);
  });
  test('Adventure / wrong road at Westline', () => {
    const { api, action, visit } = adventureFixture();
    action('quest:scenic');
    visit('underpass');
    visit('market');
    visit('westline', true);
    action('collect:bridge');
    assert.equal(api.progress.active?.step, 2);
    assert.equal(api.progress.collected.length, 0);
    visit('westline', false);
    action('collect:bridge');
    assert.equal(api.progress.challenges.length, 1);
    assert.equal(api.progress.collected.length, 1);
  });
  test('Adventure / missions, challenges, collectibles and NPCs', () => {
    const { api, g, tick, visit, action } = adventureFixture();
    for (const task of [...api.missions, ...api.challenges]) {
      action('quest:' + task.id);
      if (task.steps)
        for (const step of task.steps) {
          g.stopped = false;
          visit(step);
          assert.ok(api.progress.active);
          g.stopped = true;
          tick();
        }
      else {
        g.dist = 299;
        tick();
        g.collisionAt = g.t;
        tick();
        g.dist += 299;
        tick();
        assert.ok(api.progress.active);
        g.dist++;
        tick();
      }
      assert.equal(api.progress.active, null);
      action('quest:' + task.id);
      assert.equal(api.progress.active, null);
    }
    for (const item of api.collectibles) {
      visit(item.site);
      action('collect:' + item.id);
      action('collect:' + item.id);
    }
    for (const [id, site] of [
      ['ari', 'plaza'],
      ['mina', 'market'],
      ['noor', 'garage'],
    ]) {
      visit(site);
      action('npc:' + id);
      action('npc:' + id);
    }
    action('decal:bolt');
    action('theme:forest');
    const p = api.progress;
    assert.equal(p.complete.length, 6);
    assert.equal(p.challenges.length, 3);
    assert.equal(p.collected.length, 8);
    assert.equal(p.met.length, 3);
    assert.equal(p.stars, 61);
    return p;
  });
}
for (const [name, result] of Object.entries(results)) {
  if (!result.pass) console.error('FAIL', name, result.reason, result.line || '');
}
console.log(
  root,
  'modes and storage:',
  Object.keys(results).length - failed,
  'passed,',
  failed,
  'failed',
);
process.exitCode = failed ? 1 : 0;
