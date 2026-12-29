/**
 * trips.js — Taxi trips.
 * Contains taxi requests, pickup and drop-off rules.
 * Beginner guide: docs/CODE_GUIDE.md. Script load order is defined in web/index.html.
 */
// Free Roam journeys use the same metre coordinates and deck identity as the city.
'use strict';
globalThis.Trips = (() => {
  const PI = Math.PI,
    colors = ['#f06348', '#49dbce', '#f5c34d', '#bf8cfa'];
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const clamp = (n, a, b, d = a) => (Number.isFinite(n) ? Math.max(a, Math.min(b, n)) : d);
  const model = (n) => Number.isInteger(n) && n >= 0 && n < 4;
  const places = [
    { id: 'plaza', name: 'Sunset Plaza', info: 'Fountain square', x: -17, z: -9 },
    {
      id: 'hospital',
      name: 'Sunset Hospital',
      info: 'Visitor curb · keep the bay clear',
      x: 8.2,
      z: 58,
    },
    { id: 'market', name: 'South Market', info: 'Parcel counter', x: -92.5, z: -194 },
    { id: 'island', name: 'Beacon Island', info: 'Across Sunset or Azure Bridge', x: 84, z: 554 },
    {
      id: 'garage',
      name: 'West End Garage',
      info: 'Repair, repaint or change cars',
      x: -75.5,
      z: 54,
      service: 'garage',
      yaw: PI,
    },
    {
      id: 'fuel',
      name: 'East Point Fuel',
      info: 'East fuel station',
      x: 260.5,
      z: 52,
      service: 'fuel',
      yaw: PI,
    },
    {
      id: 'westfuel',
      name: 'West End Fuel',
      info: 'West fuel station',
      x: -260.5,
      z: 52,
      service: 'fuel',
    },
  ];
  places.push(...CityLife.sites);
  for (const side of [1, -1])
    for (const z of [0, 252, -252]) {
      const dir = side === 1 ? 'East' : 'West',
        region = z === 0 ? '' : z > 0 ? 'North' : 'South';
      places.push({
        id: dir.toLowerCase() + region.toLowerCase() + 'toll',
        name: dir + ' ' + (region ? region + ' ' : '') + 'Toll',
        info: 'Highway entrance · 5 credits',
        x: side * 352,
        z: z - side * 3.6,
        toll: true,
      });
    }
  const byId = (id) => places.find((p) => p.id === id) || Career.stops.find((p) => p.id === id);
  const jobs = [
    {
      id: 'supply',
      name: 'Hospital supplies',
      from: 'market',
      to: 'hospital',
      pay: 20,
      limit: 130,
    },
    { id: 'parcel', name: 'Island parcel', from: 'plaza', to: 'island', pay: 30, limit: 160 },
    { id: 'parts', name: 'Spare parts', from: 'fuel', to: 'garage', pay: 20, limit: 120 },
    {
      id: 'taxi',
      name: 'Waterfront taxi',
      from: 'hospital',
      to: 'island',
      pay: 35,
      limit: 155,
      passenger: true,
    },
  ];
  for (const j of jobs)
    j.info = byId(j.from).name + ' → ' + byId(j.to).name + ' · ' + j.pay + ' cr + bonuses';
  const parking = [
    {
      id: 'forward',
      name: 'Forward parking',
      info: 'Sunset Plaza · Drive into the bay facing north',
      x: -23,
      z: 19,
      yaw: 0,
      w: 4.6,
      l: 7.8,
    },
    {
      id: 'reverse',
      name: 'Reverse parking',
      info: 'West End · Back in, facing south',
      x: -75.5,
      z: 28,
      yaw: PI,
      w: 4.5,
      l: 8,
    },
    {
      id: 'parallel',
      name: 'Parallel parking',
      info: 'South Market · Align with the curb facing south',
      x: -92.5,
      z: -222,
      yaw: PI,
      w: 3.85,
      l: 7.9,
    },
  ];
  const all = [...places, ...jobs, ...parking, ...Career.contracts, ...Career.stops],
    station = places.filter((p) => p.service);
  const choice = (id) => all.find((p) => p.id === id);
  // A fixed road graph is built once. Two independent vertices at each grade
  // separation keep turns off the bridge rails. Short ring segments join the
  // ramps at their four real connections. Highway lanes are directed.
  const vertices = [],
    edges = [],
    keys = new Map();
  function vertex(x, z, axis) {
    const b = roadSpan(x, z),
      cross = b && Math.abs((b.axis ? x : z) - b.mid) < 0.01;
    const lower = !!(cross && axis !== b.axis);
    const k = x.toFixed(3) + ',' + z.toFixed(3) + ',' + lower;
    if (!keys.has(k)) {
      const node = { x, z, lower, index: vertices.length, next: [] };
      keys.set(k, node);
      vertices.push(node);
    }
    return keys.get(k);
  }
  function road(a, b, oneWay = false, kind = 'street', lower = false) {
    const n = dist(a, b);
    if (n < 0.001) return;
    edges.push({ a, b, n, oneWay, kind, lower });
    a.next.push([b, n]);
    if (!oneWay) b.next.push([a, n]);
  }
  for (let p = -336; p <= 336; p += 84)
    for (let q = -336; q < 336; q += 84) {
      for (const axis of [0, 1]) {
        const point = (t) => (axis ? vertex(t, p, 1) : vertex(p, t, 0));
        const lower = Math.abs(p) === 168 && (q === -84 || q === 0);
        road(point(q), point(q + 84), false, 'street', lower);
      }
    }
  for (const b of spans) {
    let prev;
    for (let k = 0; k <= 16; k++) {
      const a = (k * PI) / 8;
      const x = (b.axis ? b.mid : 0) + 84 * Math.cos(a),
        z = (b.axis ? 0 : b.mid) + 84 * Math.sin(a);
      const next = vertex(Math.round(x * 1000) / 1000, Math.round(z * 1000) / 1000);
      if (prev) road(prev, next, false, 'ring');
      prev = next;
    }
  }
  for (const x of [0, 168]) road(vertex(x, 336), vertex(x, 546), false, 'harbor');
  for (const [x, y] of [
    [-42, 0],
    [0, 168],
    [168, 210],
  ])
    road(vertex(x, 546), vertex(y, 546));
  for (const x of [0, 168]) {
    road(vertex(x, 546), vertex(x, 666), false, 'north');
    road(vertex(x, 666), vertex(x, 790), false, 'north');
    road(vertex(x, 790), vertex(x, 840), false, 'north');
  }
  for (const z of [666, 790])
    for (const [a, b] of [
      [-42, 0],
      [0, 168],
      [168, 210],
    ])
      road(vertex(a, z), vertex(b, z), false, 'north');
  for (const side of [-1, 1]) {
    const mid = 392 * side;
    const zs = [-312, -252, -126, 0, 126, 252, 312];
    for (const direction of [-1, 1]) {
      const x = mid + direction * 7;
      for (let k = 1; k < zs.length; k++) {
        const low = vertex(x, zs[k - 1]),
          high = vertex(x, zs[k]);
        road(direction > 0 ? low : high, direction > 0 ? high : low, true, 'highway');
      }
    }
    for (const z of zs) {
      const inner = vertex(mid - side * 7, z),
        outer = vertex(mid + side * 7, z);
      if (Math.abs(z) === 312) {
        let prev = vertex(mid + 7 * Math.sign(z), z);
        for (let k = 1; k <= 8; k++) {
          const a = (k * PI) / 8,
            dir = Math.sign(z);
          const next = vertex(mid + dir * 7 * Math.cos(a), z + dir * 7 * Math.sin(a));
          road(prev, next, true, 'bend');
          prev = next;
        }
      } else road(inner, outer, false, 'crossover');
      if (Math.abs(z) % 252 === 0) {
        const city = vertex(side * 336, z);
        for (const direction of [-1, 1]) {
          const off = z - side * direction * 3.6;
          const points = [
            city,
            vertex(side * 345, off),
            vertex(side * 352, off),
            vertex(side * 372, off),
            inner,
          ];
          if (direction < 0) points.reverse();
          for (let n = 1; n < points.length; n++) road(points[n - 1], points[n], true, 'toll');
        }
      }
    }
  }
  // Shortest distances between junctions are lazy and reused by all players.
  const paths = new Map();
  function pathsFrom(origin, avoid) {
    const cache = avoid?.paths || paths;
    if (cache.has(origin)) return cache.get(origin);
    const prev = [],
      cost = new Float64Array(vertices.length).fill(Infinity),
      done = new Uint8Array(vertices.length);
    cost[origin.index] = 0;
    for (let i = 0; i < vertices.length; i++) {
      let best = Infinity,
        q;
      for (let j = 0; j < cost.length; j++)
        if (!done[j] && cost[j] < best) {
          q = vertices[j];
          best = cost[j];
        }
      if (!q) break;
      done[q.index] = 1;
      for (const [v, d] of q.next)
        if (best + d < cost[v.index] && (!avoid || !avoid.blocked(q, v))) {
          cost[v.index] = best + d;
          prev[v.index] = q;
        }
    }
    const result = { cost, prev };
    cache.set(origin, result);
    return result;
  }
  function project(p, north) {
    let best = Infinity,
      hit;
    const span = roadSpan(p.x, p.z);
    const overlap = span && Math.abs((span.axis ? p.x : p.z) - span.mid) < 16;
    for (const e of edges) {
      if (e.kind === 'north' && !north) continue;
      const { a, b, n } = e;
      if (overlap && !!p.lower !== e.lower) continue;
      const dx = b.x - a.x,
        dz = b.z - a.z;
      const u = clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / (n * n), 0, 1);
      const x = a.x + dx * u,
        z = a.z + dz * u;
      let score = (p.x - x) ** 2 + (p.z - z) ** 2;
      // Never snap to the opposite deck when a road passes underneath a ramp.
      if (span && !overlap && e.lower) score += 1e4;
      if (score < best) {
        best = score;
        hit = { x, z, u, e, lower: e.lower && !!roadSpan(x, z) };
      }
    }
    return hit;
  }
  function route(p, target, avoid) {
    if (!p.lower && !target.lower && dist(p, target) < (target.toll ? 4 : 16)) {
      return [p, target].map((q) => ({ x: q.x, z: q.z, lower: false }));
    }
    const north = p.z > 610 || target.z > 610;
    const src = project(p, north),
      end = project(target, north);
    if (!src || !end) return [];
    let best = Infinity,
      via = [];
    if (src.e === end.e && (!src.e.oneWay || src.u <= end.u) && !avoid?.blocked(src, end))
      best = dist(src, end);
    const from = src.e.oneWay ? [src.e.b] : [src.e.a, src.e.b];
    const to = end.e.oneWay ? [end.e.a] : [end.e.a, end.e.b];
    if (src.u < 0.001) from.push(src.e.a);
    if (end.u > 0.999) to.push(end.e.b);
    for (const a of from) {
      if (avoid?.blocked(src, a)) continue;
      const { prev, cost } = pathsFrom(a, avoid);
      for (const b of to) {
        const d = dist(src, a) + cost[b.index] + dist(b, end);
        if (d >= best || avoid?.blocked(b, end)) continue;
        best = d;
        via = [];
        for (let v = b; v; v = prev[v.index]) {
          via.unshift(v);
          if (v === a) break;
        }
      }
    }
    if (!Number.isFinite(best)) return [];
    const path = [];
    for (const v of [p, src, ...via, end, target]) {
      if (path.length && dist(path.at(-1), v) < 0.05) continue;
      path.push({ x: v.x, z: v.z, lower: !!v.lower });
    }
    return path;
  }
  // Keep the saved mission path intact. A dashed amber alternative is only
  // drawn if a second legal path to the same goal avoids the reported sites.
  function alternative(g, p, t) {
    const police = g.life?.trafficPolice;
    if (g.onFoot || !police?.incidents?.size || !t.goal) {
      t.detourCache = null;
      return null;
    }
    const sites = [],
      ids = [];
    for (const q of police.incidents.values()) {
      if (q.resolved || q.clearSince != null || !q.investigated || !q.site) continue;
      const a = q.blocker && !q.blocker.speed && dist(q.blocker, q.site) < 50 ? q.blocker : q.site;
      if (dist(a, p) < 15 || dist(a, t.goal) < 16) continue;
      sites.push({ x: a.x, z: a.z, lower: !!a.lower });
      ids.push([q.id, Math.round(a.x / 5), Math.round(a.z / 5)].join(','));
    }
    if (!ids.length) {
      t.detourCache = null;
      return null;
    }
    const id = ids.join('/');
    if (t.detourCache?.id !== id) {
      t.detourCache = {
        id,
        paths: new Map(),
        blocked(a, b) {
          const dx = b.x - a.x,
            dz = b.z - a.z,
            d2 = dx * dx + dz * dz;
          if (d2 < 0.01) return false;
          return sites.some((s) => {
            if (a.lower === b.lower && !!a.lower !== s.lower) return false;
            const f = clamp(((s.x - a.x) * dx + (s.z - a.z) * dz) / d2, 0, 1);
            return (s.x - a.x - f * dx) ** 2 + (s.z - a.z - f * dz) ** 2 < 11 * 11;
          });
        },
      };
    }
    const cache = t.detourCache;
    if (!t.path.some((b, i) => i && cache.blocked(t.path[i - 1], b))) return null;
    if (cache.paths.size > 8) cache.paths.clear();
    const alt = route(p, t.goal, cache);
    if (alt.length < 2 || alt.some((b, i) => i && cache.blocked(alt[i - 1], b))) return null;
    // Avoid suggesting an unreasonable detour for a brief wait.
    const length = alt.reduce((n, b, i) => (i ? n + dist(alt[i - 1], b) : n), 0);
    return length < t.distance + 350 ? alt : null;
  }
  function follow(g) {
    const t = g.trip,
      p = g.onFoot ? g.walker : g;
    t.distance = 0;
    t.turn = '';
    t.path = [];
    t.arrows = [];
    t.alternative = null;
    if (!t.goal) return;
    const path = (t.path = route(p, t.goal));
    let last,
      walked = 0,
      next = 9;
    for (let k = 1; k < path.length; k++) {
      const v = path[k],
        u = path[k - 1],
        len = dist(v, u);
      const yaw = Math.atan2(v.x - u.x, v.z - u.z);
      // The short line to the lane centre is a snap, not a turning instruction.
      if ((len > 1 && k > 1) || len > 13) {
        const turn = yaw - (last ?? g.yaw),
          a = Math.atan2(Math.sin(turn), Math.cos(turn));
        if (!t.turn && Math.abs(a) > 0.82 && k !== path.length - 1) {
          const dir = Math.abs(a) > 2.38 ? 'Turn around' : a > 0 ? 'Turn right' : 'Turn left';
          t.turn = dir + (walked > 13 ? ' in ' + Math.round(walked) + ' m' : ' ahead');
        }
        last = yaw;
      }
      for (; next < walked + len && next < 100; next += 10) {
        const q = (next - walked) / len,
          x = u.x + q * (v.x - u.x),
          z = u.z + q * (v.z - u.z);
        if (Math.abs(x) > 344 && Math.abs(x) < 375) continue;
        t.arrows.push({ x, z, yaw, lower: !!((u.lower || v.lower) && roadSpan(x, z)) });
      }
      walked += len;
    }
    t.distance = Math.round(walked);
    t.alternative = alternative(g, p, t);
    t.turn = t.turn || 'Continue ahead';
    t.nextPath = g.t + 0.48;
    t.from = { x: p.x, z: p.z };
  }
  // A resume point is always stationary, outside the toll queue and away from
  // ambulance bays, parked vehicles and the bridge deck boundaries.
  const bays = [];
  for (let x = -252; x <= 252; x += 84)
    for (let z = -336; z < 336; z += 84)
      for (const s of [1, -1]) {
        const p = { x: x + s * 8.8, z: z + 29, yaw: s > 0 ? 0 : PI };
        if (!roadSpan(p.x, p.z) && !onLoop(p.x, p.z, 4) && !District.solid(p.x, p.z, 2))
          bays.push(p);
      }
  bays.push(
    { x: 0, z: -15, yaw: 0 },
    { x: 84, z: 554, yaw: PI / 2 },
    { x: 21, z: 538, yaw: PI / 2 },
    { x: 150, z: 554, yaw: -PI / 2 },
  );
  const clear = (g, p) => {
    if (Math.abs(p.x) > 344 || p.z < -340 || p.z > 605 || roadSpan(p.x, p.z) || onLoop(p.x, p.z, 3))
      return false;
    for (const d of [0, -2.5, 2.5]) {
      const x = p.x + d * Math.sin(p.yaw),
        z = p.z + d * Math.cos(p.yaw);
      if (
        District.solid(x, z, 1.9) ||
        g.life.occupied(x, z, 1.5) ||
        g.life.people.some((o) => Math.abs(o.x - x) < 1.6 && Math.abs(o.z - z) < 1.6)
      )
        return false;
    }
    return true;
  };
  function safe(g, p) {
    if (
      clear(g, p) &&
      ((Math.abs(p.x) < 33 && Math.abs(p.z) < 33) ||
        p.z > 515 ||
        (Math.abs(p.x - Math.round(p.x / 84) * 84) > 7 &&
          Math.abs(p.x - Math.round(p.x / 84) * 84) < 11 &&
          Math.abs(p.z - Math.round(p.z / 84) * 84) > 21))
    )
      return p;
    return (
      [...bays].sort((a, b) => dist(p, a) - dist(p, b)).find((b) => clear(g, b)) || {
        x: 0,
        z: -15,
        yaw: 0,
      }
    );
  }
  const canResume = (save) =>
    save?.trip?.version === 1 &&
    Number.isFinite(save.trip.x) &&
    Number.isFinite(save.trip.z) &&
    Math.abs(save.trip.x) <= 410 &&
    save.trip.z >= -350 &&
    save.trip.z <= 610 &&
    model(save.trip.car);
  function snapshot(g) {
    const t = g?.trip;
    if (!t) return;
    const p = safe(g, g);
    t.save.trip = {
      version: 1,
      x: p.x,
      z: p.z,
      yaw: p.yaw,
      car: g.car,
      bodyType: g.bodyType,
      paint: g.paint,
      condition: g.cosmeticDamage,
      garage: t.garage.slice(),
      id: t.id,
      stage: t.stage,
      elapsed: t.elapsed,
      clean: t.clean,
      fuel: t.fuel,
      fuelId: g.fuelId,
    };
    // Legacy readers resume at the island safe point and ignore the northern pose.
    if (g.world && g.z > 610) t.save.trip.north = { x: g.x, z: g.z, yaw: g.yaw };
    if (g.wear || g.temp) Object.assign(t.save.trip, { wear: g.wear, temp: g.temp });
    if (t.job?.rule)
      Object.assign(t.save.trip, { demand: t.job.demand, boarded: t.boarded, rough: t.rough });
    t.nextSave = g.t + 8;
    t.lastSaved = g.dist;
    return t.persist();
  }
  function start(g, save, resume = false, callbacks = {}) {
    const s = resume && canResume(save) ? save.trip : null;
    const t = (g.trip = {
      save,
      persist: callbacks.persist || (() => {}),
      toast: callbacks.toast || (() => {}),
      fuel: 100,
      empty: false,
      id: null,
      stage: 0,
      elapsed: 0,
      clean: true,
      goal: null,
      path: [],
      arrows: [],
      distance: 0,
      turn: '',
      hold: 0,
      lastImpact: g.collisionAt,
      lastOffense: g.patrol.lastOffense,
      lastDist: g.dist,
      nextPath: 0,
      reverseMeters: 0,
      forwardMeters: 0,
      garage: colors.map((_, i) => clamp(s?.garage?.[i], 0, 3)),
    });
    if (s) {
      const p = safe(g, {
        x: clamp(s.x, -410, 410),
        z: clamp(s.z, -350, 610),
        yaw: clamp(s.yaw, -1e4, 1e4, 0),
      });
      g.x = p.x;
      g.z = p.z;
      g.cam = g.yaw = p.yaw;
      g.lower = false;
      g.car = s.car;
      g.bodyType = ['bus', 'van'].includes(s.bodyType) ? s.bodyType : 'car';
      g.cosmeticDamage = clamp(s.condition, 0, 3);
      g.paint = model(s.paint) ? s.paint : undefined;
      const n = s.north;
      if (
        g.world &&
        n &&
        Number.isFinite(n.x) &&
        Number.isFinite(n.z) &&
        Number.isFinite(n.yaw) &&
        n.z > 610 &&
        !North.solid(n.x, n.z, 1.65)
      ) {
        g.x = n.x;
        g.z = n.z;
        g.cam = g.yaw = n.yaw;
      }
      g.patrol.path.length = 0;
      g.patrol.record(g);
      g.wear = clamp(s.wear, 0, 1);
      g.temp = clamp(s.temp, 0, 1);
      t.fuel = clamp(s.fuel, 0, 100, 100);
      if (choice(s.id)) {
        t.id = s.id;
        t.stage = s.stage === 1 && (jobs.some((j) => j.id === s.id) || choice(s.id).rule) ? 1 : 0;
        t.boarded = clamp(s.boarded, 0, 1e6);
        t.rough = !!s.rough;
        t.demand = s.demand === 1.25 ? 1.25 : 1;
        t.elapsed = clamp(s.elapsed, 0, 1e6);
        t.clean = s.clean === true;
      }
    } else if (model(save?.paints?.[g.car])) g.paint = save.paints[g.car];
    t.empty = !!g.settings?.fuel && t.fuel <= 0;
    Fuel.init(g, s);
    setup(g);
    snapshot(g);
  }
  function setup(g) {
    const t = g.trip,
      opt = choice(t.id);
    t.job = opt?.rule ? Career.offer(g, opt) : jobs.includes(opt) ? opt : null;
    if (opt?.rule) t.job.demand = t.demand ?? t.job.demand;
    t.bay = parking.includes(opt) ? opt : null;
    t.goal = t.job ? byId(t.stage ? t.job.to : t.job.from) : opt;
    t.hold = 0;
    t.reverseMeters = t.forwardMeters = 0;
    t.rider = null;
    t.hint = '';
    follow(g);
  }
  function select(g, id) {
    const t = g?.trip;
    if (!t || (id != null && !choice(id))) return false;
    if (id && t.id === id) {
      follow(g);
      return true;
    }
    g.school = null;
    g.eventRun = null;
    Object.assign(t, {
      retryAt: 0,
      boarded: 0,
      demand: undefined,
      rough: false,
      id: id || null,
      stage: 0,
      elapsed: 0,
      clean: true,
    });
    setup(g);
    snapshot(g);
    t.toast(
      id ? (t.job ? 'Collect at ' + t.goal.name : 'Route to ' + t.goal.name) : 'Route cleared',
    );
    return true;
  }
  function nearby(g) {
    if (!g.seated || !g.stopped) return null;
    if (
      g.settings?.fuel &&
      g.trip.fuel <= 0 &&
      !station.some((p) => p.service === 'fuel' && dist(g, p) < 5.5)
    )
      return 'recover';
    return (
      station.find((p) => (p.service === 'garage' || g.settings?.fuel) && dist(g, p) < 5.5)
        ?.service || null
    );
  }
  function service(g, action, index) {
    const t = g?.trip;
    if (!t) return false;
    const save = t.save,
      loc = nearby(g);
    if (action === 'recover' && loc === 'recover') {
      if (!Fuel.deliver(g, 0, true)) return false;
      t.toast('Emergency reserve · 20%');
      return true;
    }
    if (action === 'refuel') return Fuel.deliver(g, Infinity);
    if (loc !== 'garage') return false;
    if (!['paint', 'repair', 'car', 'refuel'].includes(action)) return false;
    if (action === 'paint' && (!model(index) || g.paint === index)) {
      t.toast('Choose another colour');
      return false;
    }
    if (action === 'repair' && g.cosmeticDamage <= 0 && !(g.world && (g.wear || g.temp))) {
      t.toast('Bodywork already restored');
      return false;
    }
    if (action === 'car' && (!model(index) || !save.owned?.includes(index))) return false;
    if (action !== 'car' && !(save.money >= 5)) {
      t.toast('You need 5 credits');
      return false;
    }
    // These profile and simulation fields must either all commit or all roll back.
    const before = [];
    function remember(target, ...keys) {
      for (const key of keys)
        before.push([target, key, target[key], Object.prototype.hasOwnProperty.call(target, key)]);
    }
    remember(save, 'money', 'car', 'trip', 'paints');
    remember(
      g,
      'car',
      'bodyType',
      'paint',
      'cosmeticDamage',
      'wear',
      'temp',
      'fuelId',
      'tankSpec',
      'tank',
    );
    remember(t, 'garage', 'fuel', 'empty', 'lastDist', 'lastSaved', 'nextSave');
    let message, restoreParked;
    if (action !== 'car') save.money -= 5;
    if (action === 'repair') {
      g.cosmeticDamage = 0;
      message = 'Bodywork restored · −5 cr';
    }
    if (action === 'repair' && g.world) g.wear = g.temp = 0;
    if (action === 'paint') {
      g.paint = index;
      save.paints = Array.isArray(save.paints) ? save.paints.slice() : [];
      if (save.owned?.includes(g.car) && g.bodyType === 'car') save.paints[g.car] = index;
      message = 'Paint applied · −5 cr';
    }
    if (action === 'car') {
      // Fuel.collect can create a tank and remove the owned car from the street.
      const id = 'own:' + index,
        parked = g.life?.parked || [],
        slot = parked.findIndex((v) => v.fuelId === id);
      if (slot >= 0) {
        const vehicle = parked[slot];
        restoreParked = () => parked.splice(slot, 0, vehicle);
      }
      remember(save.fuelBook.tanks, id);
      t.garage = t.garage.slice();
      if (g.bodyType === 'car') t.garage[g.car] = g.cosmeticDamage;
      g.cosmeticDamage = t.garage[index];
      g.car = save.car = index;
      g.bodyType = 'car';
      Fuel.collect(g, id);
      g.paint = model(save.paints?.[index]) ? save.paints[index] : undefined;
      message = 'Garage car selected';
    }
    let saved = false;
    try {
      saved = snapshot(g) !== false;
    } catch (error) {
      console.warn('Garage save failed', error);
    }
    if (!saved) {
      for (const [target, key, value, owned] of before) {
        if (owned) target[key] = value;
        else delete target[key];
      }
      restoreParked?.();
      t.toast('Garage unchanged · Check storage or reload the latest save');
      return false;
    }
    t.toast(message);
    return true;
  }
  // The rider waits at the kerb. Approach the nearer rear door and walk
  // away from that same door at the destination, only while stationary.
  function rider(g, held) {
    const t = g.trip,
      p = t.goal;
    const curb = t.job.rule
      ? { x: p.x + (p.x < 0 ? -3 : 3), z: p.z }
      : t.stage
        ? { x: p.x, z: 558.6 }
        : { x: 12.4, z: p.z };
    const local = relativeTo(g, curb.x, curb.z);
    const side = local.right < 0 ? -1 : 1;
    const door = localPoint(g, side * 1.35, -0.75);
    // Keep the path clear of the body even if the driver stopped nose-in.
    const sidewalk = Math.abs(local.right) < 1.8 ? localPoint(g, side * 1.8, local.front) : curb;
    const from = t.stage ? door : sidewalk,
      to = t.stage ? sidewalk : door;
    const duration = Math.max(2.6, dist(from, to) / 1.55 + 0.5),
      progress = held / duration;
    const q = clamp((progress - 0.08) / 0.83, 0, 1),
      walking = q > 0 && q < 1;
    const yaw = Math.atan2(to.x - from.x, to.z - from.z);
    t.rider =
      !t.stage && q === 1
        ? null
        : {
            x: from.x + (to.x - from.x) * q,
            z: from.z + (to.z - from.z) * q,
            yaw,
            tint: 2,
            node: !walking,
            stride: walking && !g.settings?.reducedMotion ? q * dist(from, to) * 4.6 : 0,
          };
    return duration;
  }
  function checkBay(g, t, meters) {
    const p = t.bay,
      local = relativeTo(p, g.x, g.z),
      d = dist(g, p);
    if (d > 10) t.reverseMeters = t.forwardMeters = 0;
    else if (g.seated) {
      if (g.reverse) t.reverseMeters += meters;
      else t.forwardMeters += meters;
    }
    if (d > 16) return '';
    if (g.bodyType === 'bus') return 'Choose a smaller vehicle';
    if (!g.seated) return 'Return to the driver’s seat';
    if (Math.cos(g.yaw - p.yaw) < Math.cos(0.23))
      return p.yaw ? 'Align facing south' : 'Align facing north';
    const sn = Math.abs(Math.sin(g.yaw - p.yaw)),
      cs = Math.cos(g.yaw - p.yaw);
    const l = g.bodyType === 'van' ? 2.6 : 2.06,
      w = g.bodyType === 'van' ? 1.05 : 1;
    if (Math.abs(local.right) + cs * w + sn * l > p.w / 2) return 'Centre between the lines';
    if (Math.abs(local.front) + sn * w + cs * l > p.l / 2) return 'Move fully inside the bay';
    if (p.id === 'reverse' && t.reverseMeters < 0.5) return 'Back into the bay';
    if (p.id === 'forward' && t.forwardMeters < 0.5) return 'Drive forward into the bay';
    if (g.stopped && g.tx?.o.mode === 'Realistic' && !(g.tx.pos === 'P' && g.tx.braked))
      return g.stopping ? 'Select P to park' : 'Hold Brake and select P';
    return g.stopped ? 'hold' : 'Brake to a full stop';
  }
  function finish(g) {
    const t = g.trip,
      save = t.save;
    let message = 'Arrived · ' + t.goal.name,
      credits = 0;
    if (t.job && !t.stage) {
      t.boarded = t.elapsed;
      t.demand = t.job.demand;
      t.stage = 1;
      setup(g);
      snapshot(g);
      t.toast((t.job.passenger ? 'Passenger aboard' : 'Cargo loaded') + ' · ' + t.goal.name);
      return;
    }
    const previousParking = save.parkingComplete;
    if (t.job) {
      const clean = t.clean,
        onTime = t.elapsed <= t.job.limit;
      credits = t.job.pay + (clean ? 5 : 0) + (onTime ? 5 : 0);
      message =
        (t.job.passenger ? 'Ride complete' : 'Delivered') +
        ' · +' +
        credits +
        ' cr' +
        (clean ? ' · Clean' : '') +
        (onTime ? ' · On time' : '');
    } else if (t.bay) {
      save.parkingComplete = Array.isArray(previousParking) ? previousParking.slice() : [];
      if (!save.parkingComplete.includes(t.id)) {
        save.parkingComplete.push(t.id);
        credits = 10;
      }
      message = 'Parked safely' + (credits ? ' · +10 cr' : '');
    }
    const parked = t.bay?.id,
      arrived = t.id;
    // Commit the cleared objective, wallet and work history in one profile write.
    // On failure retain the loaded contract, with no in-memory payout.
    const before = t.job || t.bay
      ? {
          money: save.money,
          career: save.world?.career,
          trip: save.trip,
          id: t.id,
          stage: t.stage,
          reverseMeters: t.reverseMeters,
          forwardMeters: t.forwardMeters,
        }
      : null;
    if (t.job?.rule && save.world.career) save.world.career = structuredClone(save.world.career);
    if (t.job?.rule) {
      const result = Career.complete(t, credits);
      credits = result.credits;
      message =
        'Shift complete · +' +
        credits +
        ' cr · ' +
        result.rating +
        '/5 · +' +
        result.rating * 5 +
        ' XP';
    }
    const previousStats = save.livingStats;
    if (t.job) save.livingStats = LivingCity.nextStats(previousStats, t.clean, t.elapsed);
    if (credits) save.money = Math.max(0, Math.floor(Number(save.money) || 0)) + credits;
    t.id = null;
    t.stage = 0;
    setup(g);
    const persisted = snapshot(g);
    if (persisted === false) {
      if (previousStats === undefined) delete save.livingStats;
      else save.livingStats = previousStats;
    }
    if (persisted === false && before) {
      save.money = before.money;
      if (save.world && save.world.career !== before.career) save.world.career = before.career;
      if (parked) {
        if (previousParking === undefined) delete save.parkingComplete;
        else save.parkingComplete = previousParking;
      }
      save.trip = before.trip;
      t.id = before.id;
      t.stage = before.stage;
      setup(g);
      t.reverseMeters = before.reverseMeters;
      t.forwardMeters = before.forwardMeters;
      t.retryAt = g.t + 5;
      t.toast('Reward pending · Check storage and stop here again');
      return;
    }
    t.toast(message);
    if (parked && g.school) School.tick(g, parked);
    if (g.eventRun) Challenge.tick(g, 0, arrived);
  }
  function tick(g, dt) {
    const t = g?.trip;
    if (!t) return;
    if (g.school) School.tick(g);
    if (g.eventRun) Challenge.tick(g, dt);
    const metres = Math.max(0, g.dist - t.lastDist);
    t.lastDist = g.dist;
    Fuel.tick(g, metres, dt);
    if (t.job) {
      t.elapsed += dt;
      if (t.job.rule) {
        const reason = Career.failure(g, t);
        if (reason) {
          const retry = t.job.rule === 'ride' ? 'Taxi Mode' : 'Career';
          select(g, null);
          t.toast(reason + ' · Retry in ' + retry);
          return;
        }
      }
      if (g.collisionAt !== t.lastImpact || g.patrol.lastOffense !== t.lastOffense) t.clean = false;
    }
    t.lastImpact = g.collisionAt;
    t.lastOffense = g.patrol.lastOffense;
    if (
      g.t >= t.nextSave &&
      (g.dist !== t.lastSaved || (g.settings?.fuel && g.t >= t.nextSave + 22))
    )
      snapshot(g);
    const p = t.goal;
    if (!p || t.retryAt > g.t) return;
    const user = g.onFoot ? g.walker : g;
    if (g.t >= t.nextPath || dist(t.from, user) > 4) follow(g);
    const d = dist(p, g),
      taxi = t.job?.passenger;
    const bay = t.bay && checkBay(g, t, metres);
    const close = p.toll
      ? d < 4.1 && Math.abs(g.x) <= 354 && Math.sign(g.x) * (p.z + Math.sign(g.x) * 3.6 - g.z) >= 0
      : d < 5;
    const ready = t.bay ? bay === 'hold' : close && g.seated && g.stopped;
    t.hint = bay || '';
    if (!ready) {
      t.hold = 0;
      if (!t.bay && d < 16)
        t.hint = !g.seated
          ? 'Return to the driver’s seat'
          : p.toll
            ? 'Stop at the toll line'
            : close
              ? 'Brake to a full stop'
              : 'Pull into the marked bay';
      if (taxi && !t.stage) rider(g, 0);
      else t.rider = null;
      return;
    }
    if (t.job?.rule) {
      const required = Career.requirement(g, t.job);
      if (required || (t.job.rule === 'freight' && t.stage && (!g.reverse || g.tx?.pos === 'N'))) {
        t.hold = 0;
        t.hint = required || 'Shift to reverse to unload';
        return;
      }
    }
    t.hold += dt;
    const dwell = { bus: 6, patrol: 5, repair: t.stage ? 8 : 2 }[t.job?.rule] || 0;
    const wait = Math.max(dwell, taxi ? rider(g, t.hold) : t.job ? 1.4 : t.bay ? 1.2 : 0.4);
    t.hint = taxi
      ? t.stage
        ? 'Passenger exiting'
        : 'Passenger boarding'
      : t.job
        ? t.stage
          ? 'Unloading cargo'
          : 'Loading cargo'
        : t.bay
          ? 'Hold still'
          : 'Arriving';
    if (t.hold >= wait) finish(g);
  }
  function hud(g) {
    const t = g?.trip;
    if (!t)
      return { name: '', instruction: '', distance: 0, fuel: null, service: null, progress: '' };
    const fuel = g.settings?.fuel ? Math.ceil(t.fuel) : null,
      loc = nearby(g);
    let instruction = t.hint || t.turn || '';
    if (t.empty)
      instruction = g.aidCall
        ? (g.aidCall.kind === 'tow' ? 'Tow truck' : 'Patrol') +
          ' · ' +
          Math.ceil(8 - g.aidCall.age) +
          's · Stay stopped'
        : loc === 'fuel'
          ? 'Free fill available'
          : g.stopped
            ? 'Open roadside help'
            : 'Coast to a stop';
    let progress = '';
    if (t.job) progress = (t.stage ? 'Drop off' : 'Pick up') + ' · ' + t.job.pay + ' cr';
    if (t.job?.rule) progress += ' · ' + Math.ceil(t.elapsed) + ' s';
    else if (t.bay) progress = t.bay.yaw ? 'Face south' : 'Face north';
    return {
      name: t.goal?.name || '',
      instruction,
      distance: t.distance,
      fuel,
      service: loc,
      progress,
    };
  }
  // Keep meshes local to each StreetBatch. Route shapes and service buildings
  // are shared across frames. Animating a pin changes only its transform.
  function mesh(batch, g, add, range) {
    const t = g.trip;
    if (!t) return;
    const teal = 0x4feaf0,
      gold = 0xffc756,
      white = 0xf5f8e5,
      ink = 0x20354b;
    if (g.world && g.z > 350) North.mesh(batch, add, range);
    if (g.world)
      for (const p of Career.stops) {
        if (range(p) > 100 ** 2) continue;
        const side = Math.sign(p.x - Math.round(p.x / 84) * 84);
        add(
          { x: p.x + side * 4.6, z: p.z, yaw: 0 },
          batch.mesh('district-stop', (box) => {
            box(0, 0, 0, 0.13, 3.5, 0.13, ink);
            box(0, 2.5, 0, 2.15, 1.2, 0.18, ink);
            box(0, 2.5, 0, 2.2, 0.09, 0.2, teal);
            for (const x of [-0.48, 0, 0.48]) box(x, 2.95, 0, 0.21, 0.32, 0.22, white);
          }),
        );
      }
    for (const p of station) {
      const fuel = p.service === 'fuel';
      if (range(p) > 180 ** 2 || (fuel && !g.settings?.fuel && p !== t.goal)) continue;
      if (fuel && g.settings.fuel && range(p) < 35 ** 2) {
        const x = p.x + (p.x > 0 ? 2.48 : -2.48),
          z = p.z;
        if (!insideVehicle(g, x, z, 0.4) && !g.life.occupied(x, z, 0.4)) {
          const worker = {
            x,
            z,
            yaw: Math.atan2(g.x - x, g.z - z),
            tint: 2,
            traffic: true,
            idle: true,
            stride: 0,
          };
          add(worker, batch.human(worker, true, range(p) < 15 ** 2 && !g.stopped));
        }
      }
      add(
        { yaw: 0, ...p },
        batch.mesh('service-' + p.service, (box) => {
          const accent = fuel ? 0xff7650 : teal;
          for (const end of [-1, 1]) {
            box(-3.44, 0, end * 3.4, 0.46, 4.4, 0.46, ink);
            box(-3.44, 0.54, end * 3.4, 0.49, 0.32, 0.49, accent);
            box(0, 0.045, end * 4.15, 4.6, 0.018, 0.15, accent);
            box(end * 2.3, 0.045, 0, 0.14, 0.018, 8.4, accent);
          }
          box(-0.55, 4.38, 0, 6.45, 0.29, 9.5, ink);
          box(-0.55, 4.67, 0, 6.5, 0.32, 9.6, accent);
          box(-0.55, 4.99, 0, 6.54, 0.1, 9.64, white);
          box(-3.48, 0, 0, 1.3, 0.2, 7.6, 0xb5ac9b);
          if (fuel) {
            for (const sign of [-1, 1]) {
              const z = sign * 1.6;
              box(-3.42, 0.2, z, 0.77, 1.15, 1.08, accent);
              box(-3.42, 1.35, z, 0.8, 0.78, 1.12, white);
              box(-3, 1.55, z, 0.08, 0.4, 0.85, ink);
              box(-2.95, 1.8, z, 0.06, 0.055, 0.62, teal);
              box(-3.22, 0.65, z + sign * 0.73, 0.12, 1.35, 0.12, ink);
              box(-3.17, 1.94, z + sign * 0.62, 0.18, 0.15, 0.34, ink);
            }
          } else {
            box(-3.4, 0.2, 0, 0.92, 1.4, 2.96, 0xaf3c35);
            for (let j = 0; j < 4; j++) box(-2.9, 0.46 + j * 0.27, 0, 0.12, 0.1, 2.54, white);
            // Tool board and contrasting sockets on the garage wall.
            box(-3.5, 1.6, 0, 0.17, 1.54, 3.12, ink);
            for (let k = -2; k <= 2; k++) {
              box(-3.37, 1.91, k * 0.58, 0.13, 0.81, 0.106, white);
              box(-3.37, 2.69, k * 0.58, 0.16, 0.25, 0.29, teal);
            }
          }
          for (const end of [-1, 1]) {
            box(0.4, 4.15, end * 4.81, 2.8, 0.75, 0.14, ink);
            box(0.4, 4.23, end * 4.91, 1.54, 0.24, 0.06, white);
            if (fuel) box(0.4, 4.47, end * 4.91, 0.62, 0.25, 0.06, white);
            else
              for (const side of [-1, 1])
                box(0.4 + side * 0.54, 4.16, end * 4.91, 0.26, 0.24, 0.08, teal);
          }
        }),
      );
    }
    const p = t.goal;
    if (!p) return;
    for (const a of t.arrows) {
      if (range(a) > 90 ** 2 || dist(a, p) < 5) continue;
      add(
        a,
        batch.mesh('nav-chevron', (_, face) => {
          for (const s of [-1, 1]) {
            const point = (x, z) => [s * x, 0.105, z];
            face(point(0, 0.99), point(0.98, -0.14), point(0.98, -0.78), point(0, 0.32), teal);
          }
        }),
      );
    }
    if (range(p) > 220 ** 2) return;
    if (t.rider && range(t.rider) < 80 ** 2) add(t.rider, batch.human(t.rider));
    const bay = t.bay,
      spot = { x: p.x, z: p.z, yaw: p.yaw || 0 };
    const w = p.w || 5,
      l = p.l || (p.toll ? 3.8 : 8.7);
    const held = t.hold > 0;
    const color = held ? 0x5ceb8d : gold;
    add(
      spot,
      batch.mesh('target-' + p.id + '-' + held, (box, face) => {
        for (const s of [-1, 1]) {
          box((s * w) / 2, 0.07, 0, 0.16, 0.022, l, color);
          box(0, 0.07, (s * l) / 2, w, 0.022, 0.16, color);
          if (bay) {
            face(
              [0, 0.088, 1.92],
              [s * 0.84, 0.088, 0.74],
              [s * 0.84, 0.088, 0.28],
              [0, 0.088, 1.36],
              white,
            );
            box(0, 0.077, -0.15, 0.24, 0.02, 3.2, white);
          }
        }
      }),
    );
    if (!p.toll) {
      const bob = g.settings?.reducedMotion ? 0 : Math.sin(g.t * 2.3) * 0.16;
      add(
        { ...spot, lift: (p.service ? 6 : 3.25) + bob, yaw: g.cam },
        batch.mesh('nav-pin-' + held, (box, face) => {
          face([0, 0, 0], [-0.84, 1.2, 0], [0, 2.4, 0], [0.84, 1.2, 0], color);
          face([0, 0.76, -0.03], [-0.34, 1.21, -0.03], [0, 1.66, -0.03], [0.34, 1.21, -0.03], ink);
        }),
      );
    }
  }
  function map(c, g, zoom) {
    const t = g.trip;
    if (!t) return;
    c.save();
    c.lineCap = 'round';
    c.lineJoin = 'round';
    if (t.alternative?.length > 1) {
      c.save();
      c.setLineDash([4 / zoom, 3 / zoom]);
      c.beginPath();
      t.alternative.forEach((a, i) => (i ? c.lineTo(a.x, a.z) : c.moveTo(a.x, a.z)));
      c.strokeStyle = '#ffc24f';
      c.lineWidth = 2.6 / zoom;
      c.stroke();
      c.restore();
    }
    if (t.path.length) {
      c.beginPath();
      c.moveTo(t.path[0].x, t.path[0].z);
      for (let i = 1; i < t.path.length; i++) c.lineTo(t.path[i].x, t.path[i].z);
      c.lineWidth = 4.6 / zoom;
      c.strokeStyle = '#103042';
      c.stroke();
      c.strokeStyle = '#55f6ed';
      c.lineWidth = 2.45 / zoom;
      c.stroke();
    }
    for (const p of station) {
      if ((p.service === 'fuel' && !g.settings?.fuel) || p === t.goal) continue;
      c.fillStyle = p.service === 'garage' ? '#55f6ed' : '#ff805d';
      c.strokeStyle = '#182f3f';
      c.lineWidth = 1.2 / zoom;
      c.fillRect(p.x - 3 / zoom, p.z - 3 / zoom, 6 / zoom, 6 / zoom);
      c.strokeRect(p.x - 3 / zoom, p.z - 3 / zoom, 6 / zoom, 6 / zoom);
    }
    if (t.goal) {
      c.beginPath();
      c.arc(t.goal.x, t.goal.z, 4.75 / zoom, 0, PI * 2);
      c.strokeStyle = '#142746';
      c.lineWidth = 1.6 / zoom;
      c.fillStyle = '#ffcc55';
      c.fill();
      c.stroke();
    }
    c.restore();
  }
  function overhead(c, g, visible, scale) {
    const t = g.trip;
    if (!t) return;
    function tag(p, text, fill, offset) {
      c.save();
      c.translate(p.x, p.z);
      c.rotate(-g.cam);
      c.scale(1 / scale, -1 / scale);
      c.fillStyle = '#142439';
      c.font = 'bold 12px sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      const w = c.measureText(text).width + 14;
      c.fillRect(-w / 2, offset - 10, w, 20);
      c.fillStyle = fill;
      c.fillText(text, 0, offset + 0.5);
      c.restore();
    }
    c.save();
    c.lineJoin = 'round';
    for (const s of station) {
      const fuel = s.service === 'fuel';
      if (!visible(s.x, s.z) || (fuel && !g.settings?.fuel && s !== t.goal)) continue;
      const color = fuel ? '#ff8c5e' : '#54e9e3';
      c.save();
      c.translate(s.x, s.z);
      c.rotate(-(s.yaw || 0));
      c.translate(-s.x, -s.z);
      c.fillStyle = '#20394e';
      c.fillRect(s.x - 4.4, s.z - 4.5, 1.72, 9);
      c.strokeStyle = color;
      c.lineWidth = 0.16;
      c.strokeRect(s.x - 2.32, s.z - 4.2, 4.64, 8.4);
      c.fillStyle = color;
      for (const n of [-1, 1]) c.fillRect(s.x - 4.1, s.z + n * 2.5 - 0.52, 1.15, 1.04);
      c.restore();
      if (t.goal !== s) tag(s, fuel ? 'FUEL' : 'GARAGE', color, -30);
      if (fuel && g.settings.fuel && dist(s, g) < 15 && !g.stopped)
        tag(s, 'STOP · PUMP', '#ffe386', 26);
    }
    const p = t.goal;
    if (p) {
      for (const v of t.arrows) {
        if (!visible(v.x, v.z) || dist(v, p) < 5 || (v.lower && !g.lower)) continue;
        c.save();
        c.translate(v.x, v.z);
        c.rotate(-v.yaw);
        c.strokeStyle = '#60f6f1';
        c.lineWidth = 0.4;
        c.beginPath();
        c.moveTo(-0.99, -0.6);
        c.lineTo(0, 0.79);
        c.lineTo(0.99, -0.6);
        c.stroke();
        c.restore();
      }
      if (visible(p.x, p.z)) {
        c.save();
        c.translate(p.x, p.z);
        c.rotate(-(p.yaw || 0));
        const w = p.w || 5,
          l = p.l || (p.toll ? 3.8 : 8.7),
          color = t.hold ? '#74ffc0' : '#ffcb51';
        c.fillStyle = color + '29';
        c.strokeStyle = color;
        c.lineWidth = 0.19;
        c.fillRect(-w / 2, -l / 2, w, l);
        c.strokeRect(-w / 2, -l / 2, w, l);
        if (t.bay) {
          c.lineWidth = 0.24;
          c.beginPath();
          c.moveTo(-0.9, 0.38);
          c.lineTo(0, 1.56);
          c.lineTo(0.9, 0.38);
          c.moveTo(0, 1.56);
          c.lineTo(0, -1.6);
          c.stroke();
        }
        c.restore();
        tag(
          p,
          t.bay ? (p.yaw ? 'FACE SOUTH' : 'FACE NORTH') : p.name.toUpperCase(),
          color,
          -Math.max(37, scale * 5.2),
        );
        if (t.rider) {
          const r = t.rider;
          c.fillStyle = '#f2ae26';
          c.beginPath();
          c.arc(r.x, r.z, 0.49, 0, PI * 2);
          c.fill();
          c.fillStyle = '#52352a';
          c.beginPath();
          c.arc(r.x, r.z, 0.23, 0, PI * 2);
          c.fill();
        }
      }
    }
    c.restore();
  }
  return {
    places,
    jobs,
    parking,
    colors,
    start,
    canResume,
    snapshot,
    select,
    tick,
    service,
    hud,
    mesh,
    map,
    overhead,
    route,
  };
})();
