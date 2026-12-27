/**
 * fuel.js — Fuel system.
 * Calculates fuel, stops, purchases and refueling.
 * Beginner guide: docs/CODE_GUIDE.md. Script load order is defined in web/index.html.
 */
// Free Roam only. Store litres per vehicle, project a percentage for legacy HUD/ignition.
globalThis.Fuel = (() => {
  'use strict';
  const models = [
      [65, 8],
      [50, 14],
      [72, 7],
      [80, 5],
    ],
    types = {
      van: [75, 10],
      bus: [250, 4],
      ambulance: [90, 7],
      police: [70, 10],
      fire: [200, 3],
      tow: [120, 5],
    };
  const scale = 100,
    litresPerCredit = 10,
    maxSlots = 768;
  const spec = (v) =>
    types[
      v.towTruck
        ? 'tow'
        : v.ambulance
          ? 'ambulance'
          : v.police
            ? 'police'
            : v.fireEngine
              ? 'fire'
              : v.bodyType
    ] ||
    models[v.car] ||
    models[0];
  const cap = (g) => g.tankSpec[0],
    percent = (g) => (100 * g.tank.l) / cap(g);
  const valid = (id) =>
    typeof id === 'string' && /^(own:[0-3]|fleet:[01]|[pn]:[0-9:.\-]{1,48}|legacy:[0-3])$/.test(id);
  const owner = (g) => 'own:' + g.car;
  const book = (g) => g.trip.save.fuelBook;
  function record(g, id, v, initial) {
    const b = book(g),
      c = spec(v)[0];
    let r = b.tanks[id];
    if (!r || !Number.isFinite(r.l) || r.l < 0 || r.l > c) {
      let lo = 90,
        hi = 100;
      if (id.startsWith('p:')) [lo, hi] = [10, 90];
      if (id.startsWith('n:'))
        [lo, hi] = v.bodyType === 'bus' ? [30, 95] : v.bodyType === 'van' ? [30, 95] : [15, 95];
      if (v.police || v.towTruck) [lo, hi] = [60, 100];
      if (v.ambulance || v.fireEngine) [lo, hi] = [70, 100];
      const pct = Number.isFinite(initial)
        ? Math.max(0, Math.min(100, initial))
        : lo + Math.random() * (hi - lo);
      r = b.tanks[id] = { l: (c * pct) / 100 };
    }
    return r;
  }
  function sync(g) {
    g.trip.fuel = percent(g);
    g.trip.empty = !!g.settings?.fuel && g.tank.l <= 0;
  }
  function attach(g, id) {
    g.fuelId = id;
    g.tankSpec = spec(g);
    g.tank = record(g, id, g);
    g.trip.lastDist = g.dist;
    sync(g);
  }
  function init(g, resume) {
    const save = g.trip.save,
      s = save.trip,
      old = save.fuelBook;
    const tanks = Object.create(null);
    if (old?.version === 1 && old.tanks) {
      for (const [id, r] of Object.entries(old.tanks)) {
        if (!valid(id) || !Number.isFinite(r?.l)) continue;
        tanks[id] = { l: r.l };
        if (Number.isFinite(r.bought) && r.bought > 0) tanks[id].bought = r.bought;
      }
    }
    save.fuelBook = {
      version: 1,
      tanks,
      prepaid:
        Number.isFinite(old?.prepaid) && old.prepaid >= 0 && old.prepaid < litresPerCredit
          ? old.prepaid
          : 0,
    };
    let id = valid(s?.fuelId) ? s.fuelId : null;
    if (!id && s && Number.isInteger(s.car) && s.car >= 0 && s.car < 4) {
      id =
        (!s.bodyType || s.bodyType === 'car') && save.owned?.includes(s.car)
          ? 'own:' + s.car
          : 'legacy:' + s.car;
    }
    if (id && !tanks[id] && Number.isFinite(s.fuel)) record(g, id, s, s.fuel);
    attach(g, resume && id ? id : owner(g));
    // Stable spawn slots, independent of draw order. Exclude the resumed car from its old slot.
    for (const v of g.life?.parked || []) v.fuelId = 'p:' + v.x + ':' + v.z + ':' + v.car;
    for (const v of g.life?.cars || []) v.fuelId = 'n:' + v.route + ':' + v.car;
    for (const group of [g.life?.parked, g.life?.cars]) {
      if (!group) continue;
      for (const v of group) if (v.fuelId === g.fuelId) v.fuelId += ':1';
    }
    if (g.settings?.fuel) for (const v of g.life?.parked || []) record(g, v.fuelId, v);
    trim(g);
  }
  function trim(g) {
    const tanks = book(g).tanks,
      ids = Object.keys(tanks);
    if (ids.length <= maxSlots) return;
    const active = new Set([
      g.fuelId,
      ...(g.life?.cars || []).map((v) => v.fuelId),
      ...(g.life?.parked || []).map((v) => v.fuelId),
    ]);
    let n = ids.length;
    for (const id of ids)
      if (n > maxSlots && /^[np]:/.test(id) && !active.has(id)) {
        delete tanks[id];
        n--;
      }
  }
  function swap(g, old, next) {
    old.fuelId = g.fuelId;
    attach(g, next.fuelId);
  }
  function collect(g, id) {
    // An owned vehicle brought to the garage cannot also stay parked on the street.
    const parked = g.life?.parked || [],
      i = parked.findIndex((v) => v.fuelId === id);
    if (i >= 0) parked.splice(i, 1);
    attach(g, id);
  }
  function upgraded(g) {
    return g.fuelId === owner(g) && Drive.advanced(g) && Drive.installed(g, 5);
  }
  function efficiency(g) {
    return g.tankSpec[1] / (upgraded(g) ? 0.85 : 1);
  }
  function range(g) {
    return (g.tank.l * efficiency(g) * 1000) / scale;
  }
  function nearest(g) {
    let best;
    for (const p of Trips.places) {
      if (p.service !== 'fuel') continue;
      const path = Trips.route(g, p);
      if (!path.length) continue;
      let m = 0;
      for (let i = 1; i < path.length; i++)
        m += Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z);
      if (!best || m < best.m) best = { p, m };
    }
    return best;
  }
  // Mission vehicles use temporary tanks. A relief supply keeps dispatched units in service.
  function duty(v, type, dt) {
    if (!v || v.vehicle === false) return;
    const [capacity, e] = types[type];
    if (!Number.isFinite(v.dutyLitres)) v.dutyLitres = capacity * (0.72 + Math.random() * 0.28);
    v.dutyLitres -= dt * ((Math.abs(v.speed || 0) * scale) / 1000 / e + 0.0003);
    if (v.dutyLitres < capacity * 0.1) v.dutyLitres = capacity * 0.85;
  }
  // One temporary roadside visit per vehicle. Never join the pursuit or traffic AI.
  function stranded(g) {
    return g.settings.fuel && g.seated && g.stopped && g.tank.l === 0;
  }
  function call(g, kind) {
    if (!stranded(g) || g.aidCall || !['tow', 'patrol'].includes(kind)) return false;
    g.aidCall = { kind, id: g.fuelId, age: 0, unit: null };
    g.trip.toast((kind === 'tow' ? 'Tow truck' : 'Police patrol') + ' dispatched · Stay stopped');
    return true;
  }
  function clearSpot(g, v) {
    for (const d of [-1.55, 0, 1.55]) {
      const { x, z } = localPoint(v, 0, d);
      if (
        g.solidAt(x, z, 1.48, g.lower) ||
        g.life.occupied(x, z, 1.48, g.lower) ||
        g.patrol.units.some((u) => u.visible && insideVehicle(u, x, z, 1.48, g.lower)) ||
        g.life.people.some((p) => !p.hidden && Math.hypot(x - p.x, z - p.z) < 1.7)
      )
        return false;
    }
    return true;
  }
  function assist(g, dt) {
    const a = g.aidCall;
    if (!stranded(g) || g.fuelId !== a.id) {
      g.aidCall = null;
      g.trip.toast('Roadside call cancelled');
      return;
    }
    a.age += dt;
    if (a.age >= 8) {
      g.aidCall = null;
      g.trip.toast(
        deliver(g, 0, true)
          ? 'Roadside fuel delivered · 20% free'
          : 'Could not save fuel · Try again',
      );
      return;
    }
    if (a.age < 3) return;
    if (!a.arrived) {
      a.arrived = true;
      const tow = a.kind === 'tow';
      for (const offset of [
        [4, 5],
        [-4, 5],
        [0, 9],
        [4, -5],
        [-4, -5],
        [0, -9],
      ]) {
        const u = {
          ...localPoint(g, ...offset),
          yaw: g.yaw,
          lower: g.lower,
          car: tow ? 8 : 4,
          bodyType: tow ? 'van' : 'car',
          towTruck: tow,
          police: !tow,
          speed: 0,
          flash: 0,
        };
        if (clearSpot(g, u)) {
          a.unit = u;
          break;
        }
      }
      g.trip.toast((tow ? 'Tow crew' : 'Patrol') + ' arrived · Adding fuel');
    }
    if (a.unit) {
      a.unit.flash = g.settings.reducedMotion ? 0 : Math.floor(a.age * 4) % 2;
      if ((a.check = (a.check || 0) - dt) <= 0) {
        a.check = 0.2;
        if (!clearSpot(g, a.unit)) a.unit = null;
      }
    }
  }
  function tick(g, metres, dt) {
    if (g.aidCall) assist(g, dt);
    const t = g.trip,
      r = g.tank;
    if (!g.settings?.fuel) {
      t.empty = false;
      return;
    }
    if (g.life) {
      for (const v of g.life.rescues) duty(v, 'ambulance', dt);
      for (const v of g.patrol.units) duty(v, 'police', dt);
      duty(g.cityLife?.fireUnit, 'fire', dt);
      for (const crew of g.life.trafficPolice?.crews || [])
        duty(crew.unit, crew.unit?.towTruck ? 'tow' : 'police', dt);
    }
    if (
      !r.l ||
      (g.ignition && g.ignition.state !== 'RUNNING') ||
      (!g.seated && g.ignition?.mode === 'Classic')
    ) {
      sync(g);
      return;
    }
    const prev = percent(g),
      rpm = Math.min(1, (g.tx?.rpm || 850) / 7500);
    const load = t.job && t.stage === 1 ? 1.08 : 1;
    const throttle = g.gas || g.throttle;
    const wear = g.world?.wear === 'On' ? Math.min(1, g.wear || 0) : 0;
    const factor =
      (throttle ? 0.83 : 0.35) +
      0.25 * rpm * rpm +
      0.21 * (g.speed / 35) ** 2 +
      0.12 * Math.min(2, Math.max(0, g.motion?.accel || 0)) +
      0.35 * Math.abs(g.motion?.slip || 0) +
      0.12 * wear +
      (g.settings.rain ? 0.035 : 0);
    const idle = ((0.7 + 3 * rpm * rpm) * Math.min(0.1, dt)) / 3600;
    r.l = Math.max(
      0,
      r.l -
        ((((metres * scale) / 1000) * factor * load) / efficiency(g) +
          idle * (upgraded(g) ? 0.85 : 1)),
    );
    sync(g);
    const now = t.fuel;
    if (!now) t.toast('Tank empty · Stop for roadside help');
    else if (now <= 5 && prev > 5) t.toast('Critical fuel · Open GPS for stations');
    else if (now <= 10 && prev > 10) t.toast('10% fuel remaining · Check GPS');
    else if (now <= 20 && prev > 20) t.toast('Low fuel · Find a station');
  }
  // Use the existing traffic controller and its breakdown response. No new pathfinding per frame.
  // Reverse breadth-first search on legal grid approaches. No U-turns. Build once,
  // reuse for the lane preview, indicators and real movement.
  let pumpTurns;
  function turnAt(x, z, axis, sign) {
    const key = (x, z, a, s) => ((x / 84 + 3) * 7 + z / 84 + 3) * 4 + a * 2 + (s > 0 ? 1 : 0);
    if (!pumpTurns) {
      pumpTurns = new Map();
      const queue = [];
      function visit(x, z, a, s, dir) {
        const k = key(x, z, a, s);
        if (pumpTurns.has(k)) return;
        pumpTurns.set(k, dir);
        queue.push([x, z, a, s]);
      }
      function arrivals(x, z, a, s) {
        visit(x, z, a, s, 0);
        for (const from of [-1, 1]) visit(x, z, 1 - a, from, (a ? 1 : -1) * from * s);
      }
      arrivals(252, 0, 0, 1);
      arrivals(-252, 84, 0, -1);
      for (let i = 0; i < queue.length; i++) {
        const [cx, cz, a, s] = queue[i],
          px = cx - (a ? 84 * s : 0),
          pz = cz - (a ? 0 : 84 * s);
        if (Signals.valid(px, pz)) arrivals(px, pz, a, s);
      }
    }
    return pumpTurns.get(key(x, z, axis, sign));
  }
  function traffic(g, v, dt) {
    if (!v.fuelId || !g.tank) return;
    if (!g.settings?.fuel) {
      if (v.trafficFault === 'fuel') delete v.trafficFault;
      if (v.fuelWait != null) {
        delete v.fuelWait;
        v.activitySignal = 0;
      }
      v.seekPump = false;
      v.fuelSide = 0;
      v.fuelLimit = Infinity;
      return;
    }
    const r = (v.fuelTank ??= record(g, v.fuelId, v)),
      [c, e] = (v.fuelSpec ??= spec(v));
    if (v.fuelWait != null) {
      if (v.trafficFault && v.trafficFault !== 'fuel') return;
      if (v.trafficFault === 'fuel' && (v.fuelWait -= dt) > 0) return;
      if (v.trafficFault === 'fuel') delete v.trafficFault;
      delete v.fuelWait;
      r.l = c * 0.2;
      v.activitySignal = 0;
    }
    r.l = Math.max(0, r.l - dt * ((v.speed * scale) / 1000 / e + 0.0002));
    if (!v.service && !v.flagged && r.l < c * 0.16) v.seekPump = true;
    if (r.l > c * 0.6 || v.flagged) v.seekPump = false;
    if (v.fuelSide || r.l < c * 0.16) {
      // Keep signed transit lines intact. Approach the pump on the correct side of the road.
      const z = (52 - v.z) * v.sign;
      const lane =
        !v.axis &&
        !v.arc &&
        !v.loop &&
        !v.highway &&
        !v.flagged &&
        !v.service &&
        !v.policeOffset &&
        !v.yielding &&
        Math.abs(v.x - 260.5 * v.sign) < 7;
      if (lane && z >= -2 && z < 22 && r.l < c * 0.88 && (v.pumpTime || 0) < 14) {
        v.pumpTime = (v.pumpTime || 0) + dt;
        v.fuelSide = 4.9;
        v.fuelLimit = Math.sqrt(Math.max(0, z - 0.4) * 6);
        if (v.speed < 0.3 && Math.abs(z) < 2 && v.pull > 3) r.l = Math.min(c, r.l + dt * 25);
      } else {
        v.fuelSide = 0;
        v.fuelLimit = Infinity;
        if (!lane || z < -2) v.pumpTime = 0;
      }
    }
    if (!r.l && !v.trafficFault && !v.flagged) {
      v.trafficFault = 'fuel';
      v.fuelWait = 45;
      v.activitySignal = 2;
    }
  }
  function ready(g) {
    if (!g.settings.fuel || !g.seated || !g.stopped || Trips.hud(g).service !== 'fuel')
      return 'Stop at a fuel pump';
    if (g.ignition?.mode === 'Realistic') {
      if (!['P', 'N'].includes(g.tx.pos)) return 'Select Park or Neutral';
      if (g.ignition.state !== 'OFF') return 'Switch off the engine';
    }
    return '';
  }
  // Whole credits are required by the career ledger. Preserve unused fractions as prepaid litres.
  function quote(g, amount = Infinity) {
    const b = book(g),
      credit = b.prepaid || 0,
      price = litresPerCredit;
    const litres = Math.max(
      0,
      Math.min(amount, cap(g) - g.tank.l, g.trip.save.money * price + credit),
    );
    const cost = Math.max(0, Math.ceil((litres - credit) / price - 1e-10));
    return { litres, cost, change: Math.max(0, credit + cost * price - litres) };
  }
  function deliver(g, amount, reserve = false, free = false) {
    const s = g.trip.save,
      b = book(g),
      r = g.tank;
    if (reserve ? !stranded(g) : !!ready(g)) return false;
    const q =
      reserve || free
        ? { litres: reserve ? cap(g) * 0.2 : cap(g) - r.l, cost: 0, change: b.prepaid || 0 }
        : quote(g, amount);
    if (!Number.isFinite(q.litres) || q.litres <= 0 || q.cost > s.money) return false;
    const prev = [s.money, r.l, r.bought, b.prepaid, s.trip];
    s.money -= q.cost;
    b.prepaid = q.change;
    r.l = Math.min(cap(g), r.l + q.litres);
    if (!reserve && !free) r.bought = (r.bought || 0) + q.litres;
    sync(g);
    if (Trips.snapshot(g) === false) {
      [s.money, r.l, r.bought, b.prepaid, s.trip] = prev;
      sync(g);
      return false;
    }
    return true;
  }
  return {
    stranded,
    call,
    turnAt,
    init,
    swap,
    collect,
    traffic,
    tick,
    cap,
    percent,
    range,
    efficiency,
    nearest,
    quote,
    ready,
    deliver,
    sync,
    litresPerCredit,
  };
})();
