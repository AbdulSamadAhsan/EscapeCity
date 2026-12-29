'use strict';
// Node 22+ fixtures for the two driving profiles. No network, player storage or browser.
const fs = require('node:fs'),
  vm = require('node:vm');
const assert = require('node:assert/strict'),
  path = require('node:path');
const root = '.';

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
        .find((x) => x.includes('checks.cjs'))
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
const hosts = ['web/host.js', 'web/city-life/cl-host.js'];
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
}
console.log(JSON.stringify({ failed, total: Object.keys(results).length, results }, null, 2));
process.exitCode = failed ? 1 : 0;
