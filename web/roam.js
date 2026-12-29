/**
 * roam.js — Free Roam city simulation.
 * Contains city roads and the open-world driving simulation.
 * Beginner guide: docs/CODE_GUIDE.md. Script load order is defined in web/index.html.
 */
'use strict';
// North is +z. Metres, seconds and clockwise radians throughout.
// Radial roads climb over the cross streets. The ring roads join all four approaches.
const spans = [
  { axis: 0, mid: 168, name: 'Heights Bridge', color: 0xff7246 },
  { axis: 0, mid: -168, name: 'Market Bridge', color: 0xffc044 },
  { axis: 1, mid: 168, name: 'East Bridge', color: 0x34e3da },
  { axis: 1, mid: -168, name: 'West Bridge', color: 0xcb90ff },
];
function roadSpan(x, z) {
  if (Math.abs(x) > 12 && Math.abs(z) > 12) return;
  return spans.find(
    (b) => Math.abs((b.axis ? x : z) - b.mid) <= 64 && Math.abs(b.axis ? z : x) < 11.45,
  );
}
const rise = (t) => 8.6 * Math.cos((Math.max(0, Math.abs(t) - 16) * Math.PI) / 96) ** 2;
// A road user keeps the same level through the overlap, even when reversing or turning.
function lowerAt(x, z, from) {
  const b = spans.find(
    (v) => Math.abs((v.axis ? x : z) - v.mid) <= 16 && Math.abs(v.axis ? z : x) < 14,
  );
  if (!b) return false;
  return !!from.lower || Math.abs(b.axis ? from.z : from.x) >= 11.45;
}
function below(v) {
  if (v.lower != null) return v.lower;
  return (
    v.axis != null &&
    Math.abs(v.axis ? v.x : v.z) < 14 &&
    Math.abs(Math.abs(v.axis ? v.z : v.x) - 168) < 16
  );
}
function separated(v, w) {
  return (
    Math.abs(v.x - w.x) < 12 &&
    Math.abs(v.z - w.z) < 12 &&
    below(v) !== below(w) &&
    !!(roadSpan(v.x, v.z) && roadSpan(w.x, w.z))
  );
}
function onLoop(x, z, r = 0) {
  const a = Math.max(Math.abs(x), Math.abs(z)),
    b = Math.min(Math.abs(x), Math.abs(z));
  return Math.abs(Math.hypot(a - 168, b) - 84) < 8 + r;
}
// The two waterfront highways have three lanes each way and rounded ends.
const Highway = {
  exits: [-252, 0, 252],
  toll: 5,
  passSeconds: 60,
  speedGrace: 1.5,
  connector(v) {
    return (
      v.axis === 1 &&
      Math.abs(v.x) > 300 &&
      Math.abs(v.z - Math.round(v.z / 252) * 252) < 6 &&
      Math.abs(v.z) < 270
    );
  },
  exit(z) {
    return Math.abs(z - Math.round(z / 252) * 252) <= 11 && Math.abs(z) < 300;
  },
  crossover(z, r = 0) {
    return Math.abs(Math.abs(z) - 126) <= 12 - r;
  },
  distance(x, z) {
    return Math.hypot(Math.abs(x) - 392, Math.max(0, Math.abs(z) - 312));
  },
  contains(x, z, r) {
    const u = Math.abs(x),
      gate = this.exit(z) && Math.abs(z - Math.round(z / 252) * 252) <= 11 - r;
    if (gate && u <= 392) return true;
    const d = this.distance(x, z);
    return d <= 17 - r && (gate || this.crossover(z, r) || d >= 1 + r);
  },
  pose(v) {
    const { mid, r } = v.highway,
      arc = Math.PI * r,
      len = 624 + arc;
    const s = v.travel % (2 * len),
      dir = s < len ? 1 : -1,
      t = s % len;
    const angle = Math.max(0, t - 624) / r;
    v.x = mid + dir * r * Math.cos(angle);
    v.z = dir * (Math.min(312, t - 312) + r * Math.sin(angle));
    v.yaw = (dir === 1 ? 0 : Math.PI) - angle;
    v.sign = dir;
    if (v.change) {
      const { from, to, z } = v.change;
      const t = Math.min(1, Math.max(0, (dir * (v.z - z)) / 36));
      v.x += dir * (to - from) * t * t * (3 - 2 * t);
      v.yaw += Math.atan(((to - from) * t * (1 - t)) / 6);
      if (t >= 1) {
        v.highway = { mid, r: to };
        v.travel = (dir < 0 ? 624 + Math.PI * to : 0) + 312 + dir * v.z;
        v.change = null;
      }
    }
  },
  plan(v, cars, player, parked) {
    if (v.change || v.flagged || v.policeOffset || v.pull || Math.abs(v.z) > 268 || v.speed < 5)
      return;
    const { mid, r } = v.highway;
    const exiting = v.off != null && v.sign * mid < 0 && (v.off - v.z) * v.sign > 0;
    if (exiting && r > 13) return;
    const ahead = (o) => (o.z - v.z) * v.sign;
    const lead = cars.find(
      (o) =>
        o !== v &&
        Math.abs(o.x - v.x) < 2.3 &&
        ahead(o) > 0 &&
        ahead(o) < 52 &&
        o.speed < v.limit - 2,
    );
    const passing = !exiting && lead && r > 4;
    const to = passing ? r - 5 : r + 5;
    if (to > 14 || (!passing && !exiting && (lead || r >= v.home))) return;
    const x = mid + v.sign * to;
    const unsafe = (o) => {
      if (o === v) return false;
      const dz = ahead(o);
      if (dz > 48 || dz < -45) return false;
      if (
        Math.abs(o.x - x) > 2.8 &&
        !(o.change && Math.abs(o.highway.mid + o.sign * o.change.to - x) < 2.8)
      )
        return false;
      const closing = ((o.speed || 0) - v.speed) * 2;
      return dz < Math.max(17, 14 - closing) && dz > -Math.max(14, 12 + closing);
    };
    if (unsafe(player) || cars.some(unsafe) || parked.some(unsafe)) return;
    v.change = { from: r, to, z: v.z };
  },
};
const Harbor = {
  lanes: [0, 168],
  start: 348,
  end: 504,
  elevation(x, z) {
    const b = roadSpan(x, z);
    if (b) return rise((b.axis ? x : z) - b.mid);
    if (z < 348 || z > 504 || Math.min(Math.abs(x), Math.abs(x - 168)) > 10) return 0;
    return 0.045 + 7 * Math.sin((Math.PI * (z - 348)) / 156) ** 2;
  },
  contains(x, z, r, lower = false) {
    if (Math.abs(x) > 348 - r) return Highway.contains(x, z, r);
    for (const b of spans) {
      const t = Math.abs((b.axis ? x : z) - b.mid),
        u = Math.abs(b.axis ? z : x);
      if (lower && t <= 16 && u <= 11.71 + r) {
        if (t + r >= 16) return false;
        continue;
      }
      if (t < 64 + r && Math.abs(u - 11.45) < 0.26 + r) return false;
    }
    if (z <= 348 - r) return Math.abs(x) <= 348 - r && z >= -348 + r;
    if (z >= 504 + r) return x >= -54 + r && x <= 222 - r && z <= 610 - r;
    return Math.min(Math.abs(x), Math.abs(x - 168)) <= 9.55 - r;
  },
};

// Small, fixed city details are shared by the 3D and overhead renderers.
const CityDetails = {
  fountain: { x: 22, z: 22, r: 3.4 },
  stops: [
    { x: 13.5, z: 46, axis: 0 },
    { x: -13.5, z: -114, axis: 0 },
    { x: 114, z: -13.5, axis: 1 },
    { x: -114, z: 13.5, axis: 1 },
    { x: 13.5, z: -210, axis: 0 },
    { x: -13.5, z: 210, axis: 0 },
    { x: -210, z: -13.5, axis: 1 },
    { x: 210, z: 13.5, axis: 1 },
  ],
  signs: [
    { x: 13.2, z: 30, text: 'HOSPITAL', toward: 0 },
    { x: -13.2, z: -28, text: 'MARKET', toward: 2 },
    { x: 300, z: 13.2, text: 'HARBOR', toward: 1 },
    { x: 13.2, z: 302, text: 'ISLAND', toward: 0 },
  ],
  surface(x, z) {
    if (
      Math.max(Math.abs(x), Math.abs(z)) < 39 ||
      roadSpan(x, z) ||
      onLoop(x, z) ||
      Math.abs(x) > 348
    )
      return 'road';
    if (z > 348)
      return z < 504 || Math.min(Math.abs(x), Math.abs(x - 168), Math.abs(z - 546)) < 11
        ? 'road'
        : 'grass';
    const dist = (v) => Math.abs(v - Math.round(v / 84) * 84),
      edge = Math.min(dist(x), dist(z));
    return edge < 11 ? 'road' : edge < 14 ? 'pavement' : 'grass';
  },
};
const District = (() => {
  const blocks = [],
    trees = [],
    span = 84,
    edge = 350;
  let seed = 189;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const colors = [0x463a74, 0x335483, 0x296587, 0x864e76, 0x5a447f, 0x3d4474];
  for (let i = -4; i < 4; i++)
    for (let j = -4; j < 4; j++) {
      const x = (i + 0.5) * span,
        z = (j + 0.5) * span;
      const plaza = Math.abs(x) < 50 && Math.abs(z) < 50;
      const park = !plaza && (i * 7 + j * 3 + 80) % 9 === 0;
      for (const a of [-1, 1])
        for (const b of [-1, 1]) {
          if (plaza && Math.abs(x + 14 * a) < 50 && Math.abs(z + 14 * b) < 50) continue;
          const X = x + 14 * a,
            Z = z + 14 * b;
          if (park) {
            for (let k = 0; k < 4; k++)
              trees.push({ x: X + rand() * 18 - 9, z: Z + rand() * 18 - 9, h: 3 + rand() * 4 });
          } else {
            blocks.push({
              x: X,
              z: Z,
              w: 9 + rand() * 4,
              d: 9 + rand() * 4,
              h: plaza ? 7 + rand() * 13 : 9 + rand() ** 2 * 62,
              color: colors[Math.floor(rand() * colors.length)],
              light: [0x5dfaff, 0xff5398, 0xffc556, 0x9b85ff][Math.floor(rand() * 4)],
            });
          }
        }
    }
  for (const x of [-33, 36, 83, 130, 201]) {
    blocks.push({ x, z: 581, w: 13, d: 12, h: 15 + rand() * 34, color: 0x38668b, light: 0x86eaff });
    for (const z of [514, 526]) trees.push({ x, z, h: 5 });
  }
  for (const items of [blocks, trees])
    for (let i = items.length - 1; i >= 0; i--) {
      const b = items[i];
      if (onLoop(b.x, b.z, b.w ? Math.hypot(b.w, b.d) : 2)) items.splice(i, 1);
    }
  const solid = (x, z, r, lower = false) =>
    !Harbor.contains(x, z, r, lower) ||
    (x - CityDetails.fountain.x) ** 2 + (z - CityDetails.fountain.z) ** 2 <
      (CityDetails.fountain.r + r) ** 2 ||
    blocks.some((b) => Math.abs(x - b.x) < b.w + r && Math.abs(z - b.z) < b.d + r) ||
    trees.some((b) => Math.abs(x - b.x) < 0.32 + r && Math.abs(z - b.z) < 0.32 + r);
  return { blocks, trees, span, edge, solid };
})();

// Local coordinates use the car's right and forward axes.
function relativeTo(v, x, z) {
  const c = Math.cos(v.yaw),
    s = Math.sin(v.yaw),
    dx = x - v.x,
    dz = z - v.z;
  return { right: dx * c - dz * s, front: dx * s + dz * c };
}
function insideVehicle(v, x, z, r, lower = false) {
  const halfLength = v.ambulance
    ? 2.92
    : v.bodyType === 'bus'
      ? 3.7
      : v.bodyType === 'van'
        ? 2.6
        : 2.05;
  const halfWidth = v.ambulance || v.bodyType === 'bus' ? 1.15 : v.bodyType === 'van' ? 1.05 : 1;
  const reach = halfLength + 1 + r;
  if (Math.abs(x - v.x) > reach || Math.abs(z - v.z) > reach) return false;
  if (separated(v, { x, z, lower })) return false;
  const p = relativeTo(v, x, z);
  return Math.abs(p.right) < halfWidth + r && Math.abs(p.front) < halfLength + r;
}
// Nearby long vehicles use their actual oriented footprint at turns and junctions.
function vehiclePenetration(a, b) {
  if (separated(a, b)) return -Infinity;
  const width = (v) =>
    v.bodyType === 'bus' || v.ambulance ? 1.15 : v.bodyType === 'van' ? 1.05 : 1;
  const length = (v) =>
    v.bodyType === 'bus' ? 3.7 : v.ambulance ? 2.92 : v.bodyType === 'van' ? 2.6 : 2.05;
  const aw = width(a),
    bw = width(b),
    al = length(a),
    bl = length(b);
  const dx = b.x - a.x,
    dz = b.z - a.z;
  if (Math.abs(dx) > al + bl + 1 || Math.abs(dz) > al + bl + 1) return -Infinity;
  const ac = Math.cos(a.yaw),
    as = Math.sin(a.yaw),
    bc = Math.cos(b.yaw),
    bs = Math.sin(b.yaw);
  const axes = [
    [ac, -as],
    [as, ac],
    [bc, -bs],
    [bs, bc],
  ];
  let depth = Infinity;
  for (const [x, z] of axes) {
    const reachA = aw * Math.abs(x * ac - z * as) + al * Math.abs(x * as + z * ac);
    const reachB = bw * Math.abs(x * bc - z * bs) + bl * Math.abs(x * bs + z * bc);
    depth = Math.min(depth, reachA + reachB + 0.12 - Math.abs(dx * x + dz * z));
  }
  return depth;
}
function vehiclesOverlap(a, b) {
  if (separated(a, b)) return false;
  const width = (v) =>
    v.bodyType === 'bus' || v.ambulance ? 1.15 : v.bodyType === 'van' ? 1.05 : 1;
  const length = (v) =>
    v.bodyType === 'bus' ? 3.7 : v.ambulance ? 2.92 : v.bodyType === 'van' ? 2.6 : 2.05;
  const aw = width(a),
    bw = width(b),
    al = length(a),
    bl = length(b);
  const dx = b.x - a.x,
    dz = b.z - a.z;
  if (Math.abs(dx) > al + bl + 1 || Math.abs(dz) > al + bl + 1) return false;
  const ac = Math.cos(a.yaw),
    as = Math.sin(a.yaw),
    bc = Math.cos(b.yaw),
    bs = Math.sin(b.yaw);
  const axes = [
    [ac, -as],
    [as, ac],
    [bc, -bs],
    [bs, bc],
  ];
  for (const [x, z] of axes) {
    const reachA = aw * Math.abs(x * ac - z * as) + al * Math.abs(x * as + z * ac);
    const reachB = bw * Math.abs(x * bc - z * bs) + bl * Math.abs(x * bs + z * bc);
    if (Math.abs(dx * x + dz * z) > reachA + reachB + 0.12) return false;
  }
  return true;
}
// Player movement uses the same oriented vehicle footprint as traffic/parking.
// An existing contact may unwind, but cannot deepen or admit a new overlap.
function playerVehicleBlocked(previous, next, vehicles) {
  return vehicles.some((v) => {
    if (
      v === previous ||
      !Number.isFinite(v.yaw) ||
      Math.abs(v.x - next.x) > 9 ||
      Math.abs(v.z - next.z) > 9
    )
      return false;
    const depth = vehiclePenetration(next, v);
    return depth >= 0 && depth >= vehiclePenetration(previous, v) - 0.00001;
  });
}
// One clock drives the lights, civilian traffic and red-light checks.
// Axis 0 is north/south. Axis 1 is east/west.
const Signals = {
  nodes: [],
  age(t, axis, x, z) {
    const offset = Math.round(x / 84) * 3 + Math.round(z / 84) * 5;
    return (t + 60 + offset + 10 * axis) % 20;
  },
  key(x, z) {
    return x * 1024 + z;
  },
  phase(t, axis, x, z, life) {
    const p = life?.priority?.get(this.key(x, z));
    if (p) {
      if (t < p.greenAt) return axis !== p.axis && t < p.amberUntil ? 'amber' : 'red';
      if (axis !== p.axis) return 'red';
      return t < p.release ? 'green' : t < p.release + 1.5 ? 'amber' : 'red';
    }
    if (life?.trafficPolice?.controls(x, z)) return life.trafficPolice.color(axis, t, x, z);
    if (life?.trafficPolice?.signalFaults?.has(this.key(x, z))) return 'red';
    const age = this.age(t, axis, x, z);
    return age < 7 ? 'green' : age < 9 ? 'amber' : 'red';
  },
  // One controller per junction in this city. Clear crossing traffic before
  // granting green, keep the entry direction through turns, then hand back
  // to the normal cycle after amber and an all-red interval.
  prioritize(life, t) {
    const lights = life.priority,
      units = life.rescues;
    if (!units.length && !lights.size) return;
    for (const a of units) a.signalLimit = Infinity;
    for (const node of this.nodes) {
      const { x, z } = node,
        key = this.key(x, z);
      let p = lights.get(key),
        owner,
        axis,
        nearest = Infinity;
      for (const a of units) {
        if (a.phase !== 'approach' && a.phase !== 'transport') continue;
        const dx = x - a.x,
          dz = z - a.z;
        if (Math.abs(dx) > 67 || Math.abs(dz) > 67) continue;
        if (p?.owner === a && Math.max(Math.abs(dx), Math.abs(dz)) < 20) {
          owner = a;
          axis = p.axis;
          break;
        }
        const sn = Math.sin(a.yaw),
          cs = Math.cos(a.yaw),
          dir = Number(Math.abs(sn) > Math.abs(cs));
        const d = dir ? dx * Math.sign(sn) : dz * Math.sign(cs);
        if (
          d < 0 ||
          Math.abs(dir ? dz : dx) > 14.5 ||
          (a.phase === 'approach' && d > a.remaining + 19.8)
        )
          continue;
        if (d < nearest) {
          nearest = d;
          owner = a;
          axis = dir;
        }
      }
      if (!owner) {
        if (!p) continue;
        if (!Number.isFinite(p.release)) p.release = Math.max(t + 0.55, p.greenAt + 0.5);
        if (t >= p.release + 2.2 && this.age(t, 0, x, z) % 10 < 7) lights.delete(key);
        continue;
      }
      // The nearest ambulance keeps the reservation until its rear clears.
      if (!p || p.axis !== axis || t >= p.release) {
        const prior = this.phase(t, axis, x, z, life),
          other = this.phase(t, 1 - axis, x, z, life);
        const amberUntil = t + (other === 'green' ? 1.5 : other === 'amber' ? 0.7 : 0);
        const greenAt = prior === 'green' ? t : amberUntil + 0.65;
        p = { axis, owner, amberUntil, greenAt, release: Infinity };
        lights.set(key, p);
      }
      p.owner = owner;
      p.release = Infinity;
      // A pedestrian already on the zebra crossing gets to finish first.
      if (life.people.some((w) => w.node === node && w.crossing && !w.fall && w.axis === axis))
        p.greenAt = Math.max(p.greenAt, t + 0.3);
      for (const a of units) {
        if (a.phase !== 'approach' && a.phase !== 'transport') continue;
        const sn = Math.sin(a.yaw),
          cs = Math.cos(a.yaw),
          dir = Number(Math.abs(sn) > Math.abs(cs));
        const d = dir ? (x - a.x) * Math.sign(sn) : (z - a.z) * Math.sign(cs);
        if (d < 19.7 || d > 67 || Math.abs(dir ? z - a.z : x - a.x) > 14.5) continue;
        if (dir !== p.axis || t < p.greenAt)
          a.signalLimit = Math.min(a.signalLimit, Math.max(0, d - 19.8));
      }
    }
  },
  approach(x, z, axis, sign, t, life) {
    const along = axis ? x : z,
      across = axis ? z : x;
    const line = Math.round(across / 84) * 84;
    if (Math.abs(across - line) > 11.2) return null;
    const cross = Math.round((along + sign * 16.8) / 84) * 84;
    const cx = axis ? cross : line,
      cz = axis ? line : cross;
    if (!this.valid(cx, cz)) return null;
    const distance = (cross - along) * sign - 16.8;
    if (distance < -0.001 || distance > 42) return null;
    return { distance, color: this.phase(t, axis, cx, cz, life), axis, x: cx, z: cz };
  },
  valid(x, z) {
    return (
      Math.abs(x) <= 252 &&
      Math.abs(z) <= 252 &&
      (x !== 0 || z !== 0) &&
      !(Math.abs(x) + Math.abs(z) === 168 && x * z === 0)
    );
  },
  ahead(g) {
    if (g.reverse || !g.seated) return null;
    const x = Math.sin(g.yaw),
      z = Math.cos(g.yaw);
    const axis = Number(Math.abs(x) > Math.abs(z));
    return this.approach(g.x, g.z, axis, Math.sign(axis ? x : z), g.t, g.life);
  },
};
for (let x = -252; x <= 252; x += 84)
  for (let z = -252; z <= 252; z += 84) {
    if (Signals.valid(x, z)) Signals.nodes.push({ x, z });
  }

// Double pulse on alternating sides. Only the light changes, never the
// dimensions of the light bar. Parked crews keep their warning lights.
const gentleLights =
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
function beacons(v, t) {
  const beat = t / (gentleLights ? 1.2 : v.ambulance ? 0.49 : 0.415);
  v.flash = Math.floor(beat) % 2;
  const u = beat % 1;
  v.pulse = gentleLights ? false : u < 0.26 || (u > 0.43 && u < 0.72);
}

// Patrol cars retrace the driven route, including bends and bridge crossings.
// Foot pursuit uses world coordinates, including on the bridge decks.
const FOOT_FINE = 25;
function officerRoute(g, p, target, extra = [], traffic = false) {
  const obstacles = [g, ...g.life.parked, ...g.patrol.units, ...g.life.rescues, ...extra].filter(
    (o) => Math.abs(o.x - p.x) < 55 && Math.abs(o.z - p.z) < 55,
  );
  const walls = District.blocks.filter((b) => Math.abs(b.x - p.x) < 65 && Math.abs(b.z - p.z) < 65);
  const trees = District.trees.filter((o) => Math.abs(o.x - p.x) < 55 && Math.abs(o.z - p.z) < 55);
  // The traffic officer's search must leave at least the same clearance as
  // the actual footstep. Enforcement keeps its original route and dimensions.
  const radius = traffic ? 0.36 : 0.27,
    body = traffic ? 0.37 : 0.24;
  const open = (x, z) =>
    Harbor.contains(x, z, radius, lowerAt(x, z, p)) &&
    (!traffic || (x - 22) ** 2 + (z - 22) ** 2 > (CityDetails.fountain.r + radius) ** 2) &&
    !walls.some((b) => Math.abs(x - b.x) < b.w + radius && Math.abs(z - b.z) < b.d + radius) &&
    !trees.some(
      (b) =>
        Math.abs(x - b.x) < (traffic ? 0.68 : 0.59) && Math.abs(z - b.z) < (traffic ? 0.68 : 0.59),
    ) &&
    !obstacles.some((v) =>
      v.footObstacle ? Math.hypot(x - v.x, z - v.z) < 0.7 : insideVehicle(v, x, z, body),
    );
  const clear = (a, b) => {
    const n = Math.ceil(Math.hypot(a.x - b.x, a.z - b.z) / 0.32);
    for (let i = 1; i <= n; i++)
      if (!open(a.x + ((b.x - a.x) * i) / n, a.z + ((b.z - a.z) * i) / n)) return false;
    return true;
  };
  if (clear(p, target)) return [{ x: target.x, z: target.z }];
  // Search a local grid when the shortest line would cut through a wall or vehicle.
  const queue = [],
    seen = new Set();
  function push(x, z, parent, cost) {
    const id = (x + 128) * 256 + z;
    if (seen.has(id)) return;
    seen.add(id);
    const a = { x: p.x + x * 0.65, z: p.z + z * 0.65, i: x, j: z, parent, cost };
    if (parent && !open(a.x, a.z)) return;
    a.left = Math.hypot(a.x - target.x, a.z - target.z);
    a.rank = cost + a.left * 1.18;
    let lo = 0,
      hi = queue.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (queue[mid].rank > a.rank) lo = mid + 1;
      else hi = mid;
    }
    queue.splice(lo, 0, a);
  }
  push(0, 0, null, 0);
  let best = queue[0];
  for (let n = 0; n < 1300 && queue.length; n++) {
    const a = queue.pop();
    if (a.left < best.left) best = a;
    if (a.left < 0.75 && clear(a, target)) {
      best = a;
      break;
    }
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) {
        if (!i && !j) continue;
        if (i && j && (!open(a.x + i * 0.65, a.z) || !open(a.x, a.z + j * 0.65))) continue;
        push(a.i + i, a.j + j, a, a.cost + (i && j ? 0.92 : 0.65));
      }
  }
  const path = [];
  while (best.parent) {
    path.push({ x: best.x, z: best.z });
    best = best.parent;
  }
  return path.reverse();
}
function leavePatrolCar(g, v, i) {
  const c = Math.cos(v.yaw),
    s = Math.sin(v.yaw);
  for (const side of [i % 2 ? 1 : -1, i % 2 ? -1 : 1]) {
    const x = v.x + c * side * 1.65,
      z = v.z - s * side * 1.65;
    if (
      District.solid(x, z, 0.3, v.lower) ||
      g.life.occupied(x, z, 0.3, v.lower) ||
      insideVehicle(g, x, z, 0.3, v.lower)
    )
      continue;
    v.officer = {
      lower: v.lower,
      x: v.x,
      z: v.z,
      yaw: v.yaw,
      side,
      doorX: x,
      doorZ: z,
      age: 0,
      stride: 0,
      tint: 6,
      route: [],
      plan: 0,
    };
    v.speed = 0;
    return;
  }
}
function chaseOnFoot(g, v, dt) {
  const p = v.officer;
  p.age += dt;
  const exiting = p.age < 0.92;
  if (exiting) {
    const blend = Math.max(0, Math.min(1, (p.age - 0.13) / 0.58));
    p.x = v.x + (p.doorX - v.x) * blend;
    p.z = v.z + (p.doorZ - v.z) * blend;
    p.stride = blend * Math.PI * 2;
    v.doorOpen = Math.sin((Math.PI * p.age) / 0.92) > 0.25 ? p.side : 0;
    return false;
  }
  v.doorOpen = 0;
  const returning = g.seated || g.driver === 'enter';
  const target = returning
    ? { x: p.doorX, z: p.doorZ }
    : g.patrol.lost
      ? g.patrol.lastSeen
      : g.walker;
  if (p.returning !== returning) {
    p.plan = 0;
    p.returning = returning;
  }
  const d = Math.hypot(target.x - p.x, target.z - p.z);
  if (returning && d < 0.42) {
    v.officer = null;
    return false;
  }
  if (!returning && !g.patrol.lost && g.driver === 'out' && d < 1.05 && patrolSight(p, target, 2))
    return true;
  if (g.t >= p.plan) {
    p.route = officerRoute(g, p, target);
    p.plan = g.t + 0.24;
  }
  const step = p.route[0];
  if (step) {
    const dx = step.x - p.x,
      dz = step.z - p.z,
      len = Math.hypot(dx, dz);
    const travel = Math.min(len, dt * 4.85);
    if (len > 0.001) {
      p.lower = lowerAt(p.x + (dx * travel) / len, p.z + (dz * travel) / len, p);
      p.x += (dx * travel) / len;
      p.z += (dz * travel) / len;
      p.yaw = Math.atan2(dx, dz);
      p.stride += travel * 4.6;
    }
    if (len <= travel + 0.002) p.route.shift();
  }
  return false;
}

// Clip the sight line against building footprints, including narrow corners.
function patrolSight(from, to, radius) {
  const dx = to.x - from.x,
    dz = to.z - from.z;
  if (dx * dx + dz * dz > radius * radius || separated(from, to)) return false;
  for (const b of District.blocks) {
    const x = b.x - from.x,
      z = b.z - from.z;
    if (Math.abs(x) > b.w + Math.abs(dx) || Math.abs(z) > b.d + Math.abs(dz)) continue;
    const x0 = dx ? (x - b.w) / dx : 0,
      x1 = dx ? (x + b.w) / dx : 1;
    const z0 = dz ? (z - b.d) / dz : 0,
      z1 = dz ? (z + b.d) / dz : 1;
    const enter = Math.max(0, Math.min(x0, x1), Math.min(z0, z1));
    const exit = Math.min(1, Math.max(x0, x1), Math.max(z0, z1));
    if (enter <= exit) return false;
  }
  return true;
}
class Patrol {
  constructor() {
    // Free Roam has on-demand pursuit cars, separate from the incident crews.
    // Stage reserves along recently travelled road, in order of route distance.
    this.reserves = [26, 39, 55].map((offset) => ({ offset, car: 4, visible: false, flash: 0 }));
    this.units = [];
    this.path = [];
    this.stopTime = 0;
    this.lost = 0;
    this.reason = '';
    this.message = '';
    this.until = 0;
    this.lastOffense = -10;
    this.stars = 0;
    this.lastSeen = null;
    this.overLimit = 0;
    this.speedReported = false;
  }
  get hideTime() {
    return 4 + this.stars;
  }
  get active() {
    return this.units.length > 0;
  }
  record(g) {
    const last = this.path[this.path.length - 1];
    if (!last || g.dist - last.d >= 0.7)
      this.path.push({ lower: g.lower, x: g.x, z: g.z, d: g.dist, yaw: g.yaw });
    while (this.path.length > 2 && this.path[1].d < g.dist - 250) this.path.shift();
  }
  at(d, g) {
    const pts = this.path;
    for (let i = pts.length - 1; i >= 0; i--) {
      const a = pts[i];
      if (a.d > d) continue;
      const b = pts[i + 1] || { x: g.x, z: g.z, d: g.dist };
      const f = (d - a.d) / Math.max(0.001, b.d - a.d);
      return {
        lower: a.lower,
        x: a.x + (b.x - a.x) * f,
        z: a.z + (b.z - a.z) * f,
        yaw: b.d > a.d ? Math.atan2(b.x - a.x, b.z - a.z) : a.yaw,
      };
    }
    return pts[0];
  }
  nearest(g) {
    for (const car of this.reserves) {
      const d = g.dist - car.offset;
      if (d < this.path[0].d) continue;
      const p = this.at(d, g);
      if (
        g.solidAt(p.x, p.z, 1.5, p.lower) ||
        g.life.occupied(p.x, p.z, 2, p.lower) ||
        Math.hypot(p.x - g.x, p.z - g.z) < 9 ||
        !patrolSight(p, g, 105)
      )
        continue;
      return Object.assign(car, p, { d, speed: Math.min(32, g.speed), visible: true, doorOpen: 0 });
    }
  }
  offense(g, signal) {
    // Toll lamps and speed warnings are not intersection signals.
    if (
      !g.seated ||
      signal?.color !== 'red' ||
      !Signals.valid(signal.x, signal.z) ||
      Math.hypot(g.x - signal.x, g.z - signal.z) > 21
    )
      return;
    if (this.active && g.t - this.lastSignal < 1) return;
    this.lastSignal = g.t;
    this.beginPursuit(g, 'Red light');
  }
  beginPursuit(g, reason) {
    if (this.stop) {
      if (this.stop.printed) this.end(g, 'Traffic stop complete');
      else Roadside.cancel(g, this.stop);
    }
    // Collision callbacks can run before the first patrol tick.
    if (!this.path.length) this.record(g);
    if (!this.active && Precinct.enabled(g)) Precinct.begin(g);
    const reserve = this.active ? null : this.nearest(g);
    this.lastOffense = g.t;
    this.reason = reason;
    this.stopTime = this.lost = 0;
    this.stars = Math.min(5, this.stars + 1);
    this.lastSeen = { x: g.x, z: g.z, d: g.dist };
    if (this.units.length < 2) {
      const lead = this.units[0];
      if (reserve) {
        this.units.push(reserve);
        return;
      }
      let d = lead ? lead.d - 13 : g.dist - 26;
      // A driver can start beside a red light with very little road history.
      const first = this.path[0];
      if (d < first.d) {
        for (let n = 1; n <= Math.ceil(first.d - d); n++) {
          const x = first.x - n * Math.sin(first.yaw),
            z = first.z - n * Math.cos(first.yaw);
          if (District.solid(x, z, 1.5)) break;
          this.path.unshift({ x, z, lower: first.lower, yaw: first.yaw, d: first.d - n });
        }
        d = Math.min(lead ? lead.d - 8 : g.dist - 7, Math.max(d, this.path[0].d));
      }
      const p = this.at(d, g);
      this.units.push({
        car: 4,
        x: p.x,
        z: p.z,
        lower: p.lower,
        yaw: p.yaw,
        d,
        speed: 14,
        flash: 0,
        visible: false,
      });
    }
  }
  end(g, text) {
    if (this.stop?.printed) Precinct.depart(g, this.stop.unit);
    this.stop = null;
    this.retryStop = 0;
    for (const v of this.units) {
      v.visible = false;
      delete v.officer;
    }
    this.units.length = 0;
    this.lost = this.stopTime = 0;
    this.stars = 0;
    this.lastSeen = null;
    this.message = text;
    this.until = g.t + 3;
  }
  tick(g, dt, crossedSignal = null) {
    this.record(g);
    if (g.duty || g.settings?.policeMode) Precinct.tick(g, dt);
    if (crossedSignal) this.offense(g, crossedSignal);
    // Only the actual highway carries speed enforcement. A continuous
    // violation produces one pursuit even if the car escapes at speed.
    if (
      !g.seated ||
      g.speedLimit !== 120 ||
      g.speed <= g.speedLimit / 3.6 ||
      !Highway.contains(g.x, g.z, 0)
    ) {
      this.overLimit = 0;
      this.speedReported = false;
    } else if (!this.speedReported) {
      this.overLimit += dt;
      if (this.overLimit + 1e-8 >= Highway.speedGrace) {
        this.speedReported = true;
        if (!this.active) this.beginPursuit(g, 'Highway speeding');
      }
    }
    if (!this.active) return;
    if (this.stop) {
      Roadside.tick(g, dt);
      if (this.stop || !this.active) return;
    }
    let last = this.lost ? Math.min(g.dist, this.lastSeen.d + 7) : g.dist;
    for (const [i, v] of this.units.entries()) {
      beacons(v, g.t + i * 0.31);
      if (v.officer) {
        if (chaseOnFoot(g, v, dt)) {
          const reason = this.reason;
          this.end(g, 'Fine issued');
          g.releaseTraffic();
          g.emit('citation', {
            reason,
            refusal: !!g.duty?.refusal,
            amount: g.duty ? Precinct.rates[reason] || FOOT_FINE : FOOT_FINE,
          });
          return;
        }
        last = v.d;
        continue;
      }
      const gap = last - v.d;
      // Follow the actual route through turns. Brake as the time gap closes.
      const pace = i ? this.units[i - 1].speed : this.lost ? 0 : g.speed;
      let desired = Math.min(
        44,
        Math.max(0, pace + (gap - 7 - pace * (g.duty ? 0.72 : 0.48)) * 0.78),
      );
      if (g.duty && v.visible) {
        for (const other of g.life.cars) {
          const dx = other.x - v.x,
            dz = other.z - v.z;
          if (Math.abs(dx) > 30 || Math.abs(dz) > 30 || separated(v, other)) continue;
          const rel = relativeTo(v, other.x, other.z);
          if (rel.front > 0 && Math.abs(rel.right) < 2.15)
            desired = Math.min(desired, Math.max(0, (rel.front - 6) * 1.5));
        }
      }
      v.speed += Math.max(-11 * dt, Math.min(5.8 * dt, desired - v.speed));
      v.d = Math.min(last - 7, v.d + v.speed * dt);
      let p = this.at(v.d, g);
      if (
        g.duty &&
        v.visible &&
        g.life.cars.some(
          (o) =>
            Math.abs(o.x - p.x) < 6 &&
            Math.abs(o.z - p.z) < 6 &&
            insideVehicle(o, p.x, p.z, 2.25, p.lower),
        )
      ) {
        v.d = last - gap;
        p = v;
        v.speed = 0;
      }
      v.visible = v.d >= this.path[0].d;
      // A short road history at a dead end may leave the car outside the route.
      if (!v.visible && !g.seated && gap < 12) {
        for (const a of [0, Math.PI / 2, -Math.PI / 2, Math.PI]) {
          const yaw = g.yaw + a,
            x = g.x - 8 * Math.sin(yaw),
            z = g.z - 8 * Math.cos(yaw);
          if (District.solid(x, z, 1.65) || g.life.occupied(x, z, 1)) continue;
          Object.assign(v, { x, z, yaw, visible: true });
          leavePatrolCar(g, v, i);
          if (v.officer) break;
        }
        last = v.d;
        continue;
      }
      if (v.visible) {
        v.lower = p.lower;
        v.x = p.x;
        v.z = p.z;
        v.yaw = p.yaw;
        if (!g.seated && g.driver !== 'enter' && gap < 12 && v.speed < 10) leavePatrolCar(g, v, i);
      }
      last = v.d;
    }
    const point = g.seated ? g : g.walker;
    const seen = this.units.some((v) =>
      v.officer ? patrolSight(v.officer, point, 28) : v.visible && patrolSight(v, point, 105),
    );
    if (seen) {
      this.lastSeen = { x: point.x, z: point.z, d: g.dist };
      this.lost = 0;
    } else {
      this.lost += dt;
      if (this.lost + 1e-8 >= this.hideTime) {
        this.end(g, 'Escaped · Wanted level cleared');
        return;
      }
    }
    this.stopTime = seen && g.seated && g.stopped ? this.stopTime + dt : 0;
    if (this.stopTime >= 3 && (!g.duty || !g.tx || g.tx.pos === 'P')) Roadside.start(g);
  }
}

// A quarter circle connects the incoming and outgoing right-hand lanes.
// Its radius is smaller on a right turn than on a left turn.
function trafficTurn(v, step) {
  if (v.service) return null; // Signed bus and delivery routes stay on their established axis.
  const along = v.axis ? v.x : v.z,
    across = v.axis ? v.z : v.x;
  const island = v.z > 504;
  const cross = island
    ? v.axis
      ? v.sign > 0
        ? 168
        : 0
      : 546
    : Math.round((along + 12 * v.sign) / 84) * 84;
  const left = (cross - along) * v.sign - 12;
  if (left < -1e-6 || left > step) return null;
  const line = Math.round(across / 84) * 84;
  const x = v.axis ? cross : line,
    z = v.axis ? line : cross;
  let dir;
  if (island) {
    if (!v.axis && v.sign < 0) return null;
    dir = v.axis ? v.sign : line === 0 ? 1 : -1;
  } else {
    if (!Signals.valid(x, z)) return null;
    // Vary decisions by vehicle and junction, without rerolling while stopped.
    const diversion = v.policeDiversion;
    if (diversion && diversion.x === x && diversion.z === z) {
      if (!diversion.dir) return null;
      dir = diversion.dir;
    } else if (v.seekPump) {
      dir = Fuel.turnAt(x, z, v.axis, v.sign);
      if (!dir) return null;
    } else {
      const pick =
        ((v.route || 0) * 17 +
          v.car * 7 +
          (x / 84) * 3 +
          (z / 84) * 7 +
          (v.turns || 0) * 11 +
          1000) %
        10;
      if (pick >= 5) return null;
      dir = pick < 3 ? 1 : -1;
    }
  }
  const radius = 12 - dir * 3.6;
  const yaw = v.yaw;
  return {
    dir,
    radius,
    yaw,
    left,
    x: v.x + Math.sin(yaw) * left + dir * radius * Math.cos(yaw),
    z: v.z + Math.cos(yaw) * left - dir * radius * Math.sin(yaw),
  };
}
function loopPose(v) {
  const { x, z, dir } = v.loop,
    r = 84 - dir * 3.6;
  v.x = x + r * Math.sin(v.angle);
  v.z = z + r * Math.cos(v.angle);
  v.yaw = v.angle + (dir * Math.PI) / 2;
  v.axis = Number(Math.abs(Math.sin(v.yaw)) > Math.SQRT1_2);
  v.sign = Math.sign(v.axis ? Math.sin(v.yaw) : Math.cos(v.yaw));
}
// Compare the space each car will use, including the curved part of its route.
// Give the nearer car priority before either driver enters the conflict.
function trafficPriority(cars, police, t) {
  for (const v of cars) {
    v.yieldAt = 100;
    v.officerHold = !!police?.light && police.held(v, t);
    const path = v.preview || (v.preview = new Float64Array(46));
    v.horizon = v.loop || onLoop(v.x, v.z, 19) ? 46 : 24;
    const p = v.previewCar || (v.previewCar = {});
    p.x = v.x - (v.shiftX || 0);
    p.z = v.z - (v.shiftZ || 0);
    p.axis = v.axis;
    p.sign = v.sign;
    p.yaw = v.yaw;
    p.angle = v.angle;
    p.arc = v.arc;
    p.loop = v.loop;
    p.service = v.service;
    p.route = v.route;
    p.turns = v.turns;
    p.car = v.car;
    p.policeDiversion = v.policeDiversion;
    p.seekPump = v.seekPump;
    p.highway = v.highway;
    p.travel = v.travel;
    p.change = v.change;
    p.off = v.off;
    for (let i = 0; i < v.horizon; i += 2) {
      path[i] = p.x + (v.shiftX || 0);
      path[i + 1] = p.z + (v.shiftZ || 0);
      advanceTraffic(p, 2);
    }
  }
  for (let i = 0; i < cars.length; i++) {
    const a = cars[i];
    for (let j = 0; j < i; j++) {
      const b = cars[j];
      if ((a.officerHold || b.officerHold) && a.axis !== b.axis) continue;
      const merge = (a.loop || b.loop) && a.sign !== b.sign && a.axis === b.axis;
      const reach = merge ? 62 : 36;
      if (Math.abs(a.x - b.x) > reach || Math.abs(a.z - b.z) > reach || separated(a, b)) continue;
      if (
        a.axis !== b.axis &&
        Math.abs(a.axis ? a.x : a.z) < 30 &&
        Math.abs(Math.abs(a.axis ? a.z : a.x) - 168) < 16
      )
        continue;
      if (
        a.axis !== b.axis &&
        Math.abs(b.axis ? b.x : b.z) < 30 &&
        Math.abs(Math.abs(b.axis ? b.z : b.x) - 168) < 16
      )
        continue;
      const p = a.preview,
        q = b.preview;
      let ai = 100,
        bi = 100;
      const n = merge ? a.horizon : 24,
        m = merge ? b.horizon : 24;
      for (let k = 0; k < n; k += 2)
        for (let l = 0; l < m; l += 2) {
          const dx = p[k] - q[l],
            dz = p[k + 1] - q[l + 1];
          if (dx * dx + dz * dz < 23) {
            ai = Math.min(ai, k);
            bi = Math.min(bi, l);
          }
        }
      if (ai === 100) continue;
      const choice = police?.priority(a, b) || 0;
      if (choice < 0 || (!choice && ai > bi)) a.yieldAt = Math.min(a.yieldAt, ai - 3);
      else b.yieldAt = Math.min(b.yieldAt, bi - 3);
    }
  }
}
function advanceTraffic(v, step) {
  if (v.highway) {
    const left = (v.off - v.z) * v.sign - 12;
    if (
      v.off != null &&
      v.sign * v.highway.mid < 0 &&
      v.highway.r === 13.6 &&
      !v.change &&
      left >= -1e-6 &&
      left <= step
    ) {
      const side = Math.sign(v.highway.mid);
      v.arc = { dir: 1, radius: 8.4, yaw: v.yaw, x: side * 370, z: v.off + side * 12 };
      v.angle = 0;
      v.highway = null;
      v.off = null;
      v.limit = 11;
      step -= left;
    } else {
      v.travel += step;
      Highway.pose(v);
      return;
    }
  }
  if (v.loop) {
    v.angle += (v.loop.dir * step) / (84 - v.loop.dir * 3.6);
    loopPose(v);
    return;
  }
  const entry = !v.service && Highway.connector(v) && !v.arc ? 370 - v.sign * v.x : Infinity;
  const arc =
    v.arc ||
    (entry >= -1e-6 && entry <= step
      ? {
          dir: 1,
          radius: 8.4,
          yaw: v.yaw,
          left: entry,
          join: v.sign,
          x: v.sign * 370,
          z: Math.round(v.z / 252) * 252 - v.sign * 12,
        }
      : trafficTurn(v, step));
  if (arc) {
    const angle = (v.arc ? v.angle : 0) + (step - (v.arc ? 0 : arc.left)) / arc.radius;
    v.angle = Math.min(Math.PI / 2, angle);
    v.yaw = arc.yaw + arc.dir * v.angle;
    v.x = arc.x - arc.dir * arc.radius * Math.cos(v.yaw);
    v.z = arc.z + arc.dir * arc.radius * Math.sin(v.yaw);
    v.arc = arc;
    if (angle < Math.PI / 2) return;
    v.arc = null;
    v.turns = (v.turns || 0) + 1;
    v.axis = 1 - v.axis;
    v.sign = Math.sign(v.axis ? Math.sin(v.yaw) : Math.cos(v.yaw));
    step = (angle - Math.PI / 2) * arc.radius;
    if (arc.join) {
      const r = 13.6;
      v.home = r;
      v.highway = { mid: 392 * arc.join, r };
      v.travel = (v.sign < 0 ? 624 + Math.PI * r : 0) + 312 + v.sign * v.z + step;
      v.limit = 23 + (v.route % 5) * 2;
      const next = Math.round(v.z / 252) + v.sign;
      v.off = Math.abs(next) > 1 ? -252 * v.sign : 252 * next;
      Highway.pose(v);
      return;
    }
  }
  const key = v.axis ? 'x' : 'z';
  v[key] += v.sign * step;
  // Swing around the two parked cars at the plaza, then rejoin the eastbound lane.
  if (v.axis && v.sign > 0 && Math.abs(v.z + 3.6) < 8 && Math.abs(v.x) < 37) {
    const blend = Math.min(1, Math.max(0, (35 - Math.abs(v.x)) / 21));
    v.z = -3.6 - 7 * blend * blend * (3 - 2 * blend);
    v.yaw = Math.PI / 2 - Math.atan(2 * Math.sign(v.x) * blend * (1 - blend));
  }
  const limit = !v.axis && Harbor.lanes.some((x) => Math.abs(x - v.x) < 6) ? 604 : 346;
  if ((v.service || !Highway.connector(v)) && (v[key] > limit || v[key] < -346)) {
    if (v.flagged) {
      v[key] -= v.sign * step;
      v.speed = 0;
    } else v[key] = v.sign > 0 ? -345.95 : limit - 0.05;
  }
}
// The two independent arms face opposite directions. Each vehicle owns
// its opening until its rear bumper clears the arm.
class TollArm {
  constructor(side, z, entry) {
    this.side = side;
    this.entry = entry;
    this.x = 356 * side;
    this.z = z;
    this.yaw = (side * Math.PI) / 2;
    this.lane = entry ? 1 : -1;
    this.open = 0;
    this.broken = 0;
    this.owner = null;
    this.wait = 0;
    this.paid = false;
    this.checking = false;
    if (entry)
      this.officer = {
        x: this.x - 0.65 * side,
        z: z - 9.15 * side,
        yaw: -side * 1.12,
        tint: 6,
        traffic: true,
        idle: true,
        stride: 0,
        go: false,
        inspecting: false,
      };
  }
  // Display only. Gate ownership, payment and collision rules stay independent.
  get lamp() {
    return this.broken
      ? 'amber'
      : this.paid && this.open > 0.93
        ? 'green'
        : this.checking || this.paid
          ? 'amber'
          : 'red';
  }
  get segments() {
    return this.paid
      ? 6
      : this.checking
        ? Math.min(5, Math.floor((6 * this.wait) / Highway.passSeconds))
        : 0;
  }
  aligned(v) {
    const across = (this.z - v.z) * this.side * this.lane;
    return across >= 0 && across <= 11;
  }
  distance(v) {
    return (this.x - v.x) * this.side * this.lane;
  }
  release() {
    this.owner = null;
    this.wait = 0;
    this.paid = false;
    this.checking = false;
  }
  // Keep the officer beside the booth-facing window and outside the car.
  walk(g, dt) {
    const p = this.officer,
      homeX = this.x - 0.65 * this.side,
      homeZ = this.z - 9.15 * this.side;
    const visiting = this.owner === g && this.checking && this.wait < 55;
    let x = homeX,
      z = homeZ;
    if (visiting) {
      const bus = g.bodyType === 'bus',
        van = g.bodyType === 'van';
      const at = localPoint(g, bus ? 1.88 : 1.72, bus ? 2.5 : van ? 1.36 : 0.55);
      if (Math.sin(g.yaw) * this.side > 0.65 && (this.z - at.z) * this.side < 10.3) {
        x = at.x;
        z = at.z;
      }
    }
    const dx = x - p.x,
      dz = z - p.z,
      d = Math.hypot(dx, dz);
    const step = Math.min(d, dt * 2.05);
    p.idle = true;
    if (d > 0.025) {
      const nx = p.x + (dx * step) / d,
        nz = p.z + (dz * step) / d;
      if (!insideVehicle(g, nx, nz, 0.34, g.lower) && !g.life.occupied(nx, nz, 0.34, g.lower)) {
        p.x = nx;
        p.z = nz;
        p.idle = false;
        if (!g.settings?.reducedMotion) p.stride += step * 4.6;
        p.yaw = turnToward(p.yaw, Math.atan2(dx, dz), dt * 5);
      }
    }
    p.scan = visiting && this.wait >= 10 && this.wait < 20;
    p.readFrame =
      p.scan && !g.settings?.reducedMotion ? Math.round(4 + 4 * Math.sin(this.wait * 5)) : 4;
  }
  showPass(g) {
    if (
      !this.entry ||
      this.owner !== g ||
      !g.seated ||
      !g.stopped ||
      this.checking ||
      this.paid ||
      this.broken ||
      this.distance(g) > 8 ||
      this.distance(g) < 2 ||
      !this.aligned(g)
    )
      return false;
    this.checking = true;
    this.wait = 0;
    return true;
  }
  update(g, cars, dt) {
    const v = this.owner;
    if (v) {
      const d = this.distance(v);
      if (
        d < -(v.bodyType === 'bus' ? 4.45 : 3.5) ||
        d > 15 ||
        !this.aligned(v) ||
        (v !== g && !cars.includes(v))
      )
        this.release();
      else if (this.entry && !this.paid) {
        if (v === g) {
          if (!g.seated || d > 8 || d < 2 || !g.stopped) {
            this.checking = false;
            this.wait = 0;
          }
          if (this.checking && (this.wait += dt) >= Highway.passSeconds - 1e-8) {
            this.paid = true;
            this.checking = false;
            if (!g.tollPaid) {
              g.tollPaid = true;
              g.emit('toll', Highway.toll);
            }
          }
        } else {
          this.checking = d < 4.4 && v.speed === 0 && !v.flagged;
          this.wait = this.checking ? this.wait + dt : 0;
          if (this.wait >= 0.95) {
            this.paid = true;
            this.checking = false;
          }
        }
      }
    }
    if (this.officer) {
      const o = this.officer,
        driver = this.owner;
      if (
        driver === g ||
        !o.idle ||
        o.scan ||
        Math.abs(o.x - this.x + 0.65 * this.side) > 0.025 ||
        Math.abs(o.z - this.z + 9.15 * this.side) > 0.025
      )
        this.walk(g, dt);
      const target = driver ? Math.atan2(driver.x - o.x, driver.z - o.z) : -this.side * 1.12;
      if (o.idle) o.yaw = g.settings?.reducedMotion ? target : turnToward(o.yaw, target, 2.1 * dt);
      this.officer.radio = this.owner === g && this.checking && this.wait >= 35 && this.wait < 45;
      this.officer.inspecting = this.checking;
      this.officer.go = this.paid && this.open > 0.93;
      this.officer.wave = this.officer.go ? 0.5 + 0.5 * Math.sin(g.t * 6) : 0;
    }
    if (this.broken > 0) {
      this.broken = Math.max(0, this.broken - dt);
      if (
        !this.broken &&
        ((Math.abs(g.x - this.x) < 4 && this.aligned(g)) ||
          cars.some((o) => Math.abs(o.x - this.x) < 4 && this.aligned(o)))
      )
        this.broken = 1;
      return;
    }
    // Let the previous arm cycle finish before admitting the next queued car.
    if (!this.owner && (!this.entry || !this.open)) {
      let best = this.entry ? 8 : 13;
      const consider = (o) => {
        const d = this.distance(o);
        if (d < 2 || d > best || !this.aligned(o)) return;
        if (o !== g && (o.axis !== 1 || o.sign !== this.side * this.lane)) return;
        this.owner = o;
        best = d;
      };
      if (g.seated) consider(g);
      for (const car of cars) if (Math.abs(car.x - this.x) < 14) consider(car);
      if (this.owner && !this.entry) this.paid = true;
    }
    this.open = Math.max(0, Math.min(1, this.open + dt * (this.paid ? 1.65 : -1.35)));
  }
}
const hospital = { x: 28, z: 46.75, bay: { x: 32.6, z: 39 } };
const ease = (t) => {
  t = Math.min(1, Math.max(0, t));
  return t * t * (3 - 2 * t);
};
function turnToward(a, b, limit) {
  const delta = Math.atan2(Math.sin(b - a), Math.cos(b - a));
  return a + Math.max(-limit, Math.min(limit, delta));
}
function localPoint(v, right, front) {
  const s = Math.sin(v.yaw),
    c = Math.cos(v.yaw);
  return { x: v.x + c * right + s * front, z: v.z - s * right + c * front };
}
// Plan through connected 84 m city streets. A crossing on a different
// deck is not a turn. Keep close to the middle to leave yielding lanes clear.
function hospitalRoute(unit, g, obstruction) {
  const queue = [],
    costs = new Map();
  // A 3 m grid would put the outer service lane inside the buildings beside
  // the flyovers. Follow the real shoulder until it meets the cross street.
  const offset = (n, along) =>
    Math.abs(n) === 15 && Math.abs(Math.abs(along) - 168) < 70 ? Math.sign(n) * 13.72 : n;
  const avoid = [g, ...g.life.parked, ...g.life.rescues.filter((v) => v !== unit)];
  if (obstruction) avoid.push(obstruction);
  // Reserve a straight final approach. Use the outer drop-off lane when a
  // driver is stopped outside the entrance or another crew is unloading.
  const bayZ = [hospital.bay.z, 33, 27].find(
    (z) => !avoid.some((o) => Math.abs(o.z - z) < 4.25 && o.x > 19 && o.x < 38),
  );
  if (bayZ == null) return [];
  const goal = { x: 24, z: bayZ };
  const blocked = (x, z) =>
    avoid.some(
      (o) =>
        Math.abs(o.x - x) < 6 &&
        Math.abs(o.z - z) < 6 &&
        (o.x - x) ** 2 + (o.z - z) ** 2 < (o === obstruction ? 32 : 17),
    );
  const start = {
    x: 3 * Math.round(unit.x / 3),
    z: 3 * Math.round(unit.z / 3),
    cost: 0,
    prev: null,
    axis: Math.abs(Math.sin(unit.yaw)) > 0.7 ? 1 : 0,
  };
  queue.push(start);
  for (let i = 0; queue.length && i < 16000; i++) {
    const a = queue.pop();
    if (a.cost > costs.get(a.id)) continue;
    if (a.x === goal.x && a.z === goal.z) {
      unit.bay = { x: hospital.bay.x, z: bayZ };
      const path = [unit.bay];
      for (let b = a; b.prev; b = b.prev) path.push({ x: offset(b.x, b.z), z: offset(b.z, b.x) });
      return path.reverse();
    }
    for (let dx = -3; dx <= 3; dx += 3)
      for (let dz = -3; dz <= 3; dz += 3) {
        if (!dx && !dz) continue;
        const x = a.x + dx,
          z = a.z + dz,
          id = (x + 360) * 800 + z;
        const axis = dx ? 1 : 0;
        const lane = Math.min(
          Math.abs(x - Math.round(x / 84) * 84),
          Math.abs(z - Math.round(z / 84) * 84),
        );
        const plaza = Math.abs(x) <= 39 && Math.abs(z) <= 39;
        if (Math.abs(x) > 342 || Math.abs(z) > 342 || (!plaza && lane > 9 && a.cost > 90)) continue;
        const cost =
          a.cost +
          (dx && dz ? 4.243 : 3) +
          lane * (plaza ? 0.01 : 0.15) +
          (axis !== a.axis ? 0.9 : 0);
        if (cost >= (costs.get(id) ?? Infinity)) continue;
        const X = offset(x, z),
          Z = offset(z, x);
        // The first short step also has to clear a car stopped nose-to-nose
        // with the ambulance, otherwise every detour repeats the blocked step.
        if (blocked(X, Z)) continue;
        const cross = spans.find(
          (v) => Math.abs((v.axis ? x : z) - v.mid) < 16 && Math.abs(v.axis ? z : x) < 16,
        );
        if (cross && Math.abs(cross.axis ? z : x) < 14 && ((dx && dz) || axis !== a.axis)) continue;
        const lower = !!cross && cross.axis !== axis;
        if (
          District.solid(X, Z, 1.25, lower) ||
          District.solid((X + offset(a.x, a.z)) * 0.5, (Z + offset(a.z, a.x)) * 0.5, 1.25, lower)
        )
          continue;
        if (!plaza && lane > 9 && Math.abs(x - unit.x) > 16 && Math.abs(z - unit.z) > 16) continue;
        const rank = cost + 1.14 * Math.hypot(goal.x - x, goal.z - z);
        let lo = 0,
          hi = queue.length;
        while (lo < hi) {
          const j = (lo + hi) >> 1;
          if (queue[j].rank > rank) lo = j + 1;
          else hi = j;
        }
        costs.set(id, cost);
        queue.splice(lo, 0, { x, z, cost, axis, id, prev: a, rank });
      }
  }
  return [];
}

// Dispatch on a clear stretch of road beside the incident. The crew keeps
// its own clock so a traffic stop or a change of car cannot cancel care.
class Ambulance {
  constructor(g, p) {
    this.ambulance = true;
    this.patient = p;
    this.age = 0;
    this.phase = 'approach';
    this.timer = 0;
    this.report = g.emit;
    this.lower = !!g.lower;
    this.speed = 13;
    let best = -Infinity;
    for (const axis of [0, 1]) {
      const across = axis ? p.z : p.x,
        along = axis ? p.x : p.z;
      const line = Math.round(across / 84) * 84;
      if (Math.abs(line - across) > 15) continue;
      for (const sign of [1, -1])
        for (const offset of [6.5, -6.5, 0, 3.5, -3.5, 13.78, -13.78]) {
          const lane = line + offset;
          if (Math.abs(across - lane) > 11) continue;
          const at = (d) => along - sign * (6.5 + d);
          const yaw = axis ? (sign * Math.PI) / 2 : sign > 0 ? 0 : Math.PI;
          let distance = -1;
          for (let d = 0; d <= 36; d += 2) {
            const x = axis ? at(d) : lane,
              z = axis ? lane : at(d);
            if (
              District.solid(x, z, 1.23, this.lower) ||
              insideVehicle(g, x, z, 2.7, this.lower) ||
              g.life.occupied(x, z, 2.2, this.lower) ||
              g.patrol.units.some((o) => insideVehicle(o, x, z, 2.25, this.lower))
            )
              break;
            distance = d;
          }
          if (distance < 0) continue;
          const facing = -(axis ? Math.sin(g.yaw) : Math.cos(g.yaw)) * sign;
          // A pedestrian on a bridge sidewalk needs the crew on the same side
          // of the guardrail, even if the inner traffic lane offers a longer run.
          const rail = spans.some(
            (b) =>
              b.axis === axis &&
              Math.abs(along - b.mid) < 68 &&
              Math.abs(across) > 11.45 &&
              Math.abs(across) < 16,
          );
          const acrossRail = rail && Math.sign(across) * lane < 11.45;
          const score =
            Math.min(distance, 29) -
            Math.abs(across - lane) * 0.9 +
            facing * 6 -
            (Math.abs(offset) > 11 ? 8 : 0) -
            (Math.abs(offset) === 3.5 ? 4 : 0) -
            (acrossRail ? 60 : 0);
          if (score > best) {
            best = score;
            this.x = axis ? at(distance) : lane;
            this.z = axis ? lane : at(distance);
            this.yaw = yaw;
            this.remaining = distance;
            this.run = 0;
          }
        }
    }
    this.flash = 0;
  }
  set(phase) {
    this.phase = phase;
    this.timer = 0;
    const text = {
      walk: 'Responders approaching',
      care: 'Assessing the patient',
      lift: 'Moving the patient onto the stretcher',
      carry: 'Taking the stretcher to the ambulance',
      load: 'Loading the ambulance',
      transport: 'Ambulance heading to hospital',
      unload: 'Hospital team receiving the patient',
      admit: 'Patient handoff at Sunset Hospital',
    }[phase];
    if (text) this.report?.('rescue-stage', text);
  }
  deploy(g) {
    const s = Math.sin(this.yaw),
      c = Math.cos(this.yaw),
      p = this.patient;
    const target = p.fall;
    const side = relativeTo(this, target.x, target.z).right > 0 ? 1 : -1;
    for (const k of [side, -side, 0]) {
      const along = k ? 1.24 : -3.4;
      const x = this.x + s * along + c * k * 1.65,
        z = this.z + c * along - s * k * 1.65;
      if (District.solid(x, z, 0.28, this.lower) || insideVehicle(g, x, z, 0.3)) continue;
      this.door = { x, z };
      this.doorOpen = k;
      this.medic = {
        x,
        z,
        lower: this.lower,
        yaw: this.yaw,
        stride: 0,
        tint: 7,
        plan: 0,
        route: [],
        kneel: 0,
      };
      this.partner = { ...this.medic, ...localPoint(this, 0, -3.55) };
      this.set('walk');
      return;
    }
  }
  walk(g, dt, target, range) {
    const m = this.medic;
    if (Math.hypot(m.x - target.x, m.z - target.z) < range) return true;
    if (g.t >= m.plan) {
      m.route = officerRoute(g, m, target);
      m.plan = g.t + 0.38;
    }
    const step = m.route[0];
    if (!step) return false;
    const dx = step.x - m.x,
      dz = step.z - m.z,
      len = Math.hypot(dx, dz),
      travel = Math.min(dt * 3.6, len);
    if (len > 0.001) {
      m.yaw = Math.atan2(dx, dz);
      m.x += (travel * dx) / len;
      m.z += (travel * dz) / len;
      m.stride += travel * 4.6;
    }
    if (len <= travel + 0.002) m.route.shift();
    return false;
  }
  // The cot is the shared reference for the patient, handles and both crew members.
  placeCrew(dt, amount = 1) {
    const cot = this.cot;
    for (const [m, end] of [
      [this.medic, 1],
      [this.partner, -1],
    ]) {
      const to = localPoint(cot, 0, 1.33 * end),
        dx = to.x - m.x,
        dz = to.z - m.z;
      m.x += dx * amount;
      m.z += dz * amount;
      m.stride += Math.hypot(dx, dz) * amount * 4.4;
      m.yaw = turnToward(m.yaw, cot.yaw + (end > 0 ? Math.PI : 0), dt * 6);
      m.carry = true;
      m.kneel = Math.max(0, 1 - cot.height / 0.79);
    }
  }
  beginLift(g) {
    const p = this.patient;
    const i = g.life.people.indexOf(p);
    if (i >= 0) g.life.people.splice(i, 1);
    p.onCot = true;
    this.cot = {
      ...localPoint({ ...p, yaw: p.fall.yaw }, 0, -1.08),
      yaw: p.fall.yaw + Math.PI,
      height: 0.06,
      lower: this.lower,
      route: [],
      plan: 0,
    };
    this.rear = localPoint(this, 0, -4.7);
    this.set('lift');
  }
  moveCot(g, dt, target = this.rear, heading = this.yaw) {
    const c = this.cot;
    // Stick to the chosen side of the van. Replanning mid-step can alternate
    // between two equally short ways around a narrow bridge shoulder.
    if (!c.route.length && g.t >= c.plan) {
      c.route = officerRoute(g, c, target);
      c.plan = g.t + 0.55;
    }
    const d = Math.hypot(c.x - target.x, c.z - target.z);
    const dest = d < 0.85 ? target : c.route[0];
    if (!dest) return false;
    const dx = dest.x - c.x,
      dz = dest.z - c.z,
      len = Math.hypot(dx, dz);
    const yaw = d < 1.5 ? heading : Math.atan2(dx, dz);
    c.yaw = turnToward(c.yaw, yaw, dt * 3.8);
    const travel = Math.min(2.05 * dt, len);
    if (len > 0.001) {
      c.x += (travel * dx) / len;
      c.z += (travel * dz) / len;
    }
    if (len <= travel + 0.001) c.route.shift();
    this.placeCrew(dt);
    return d < 0.08 && Math.cos(c.yaw - heading) > 0.998;
  }
  loadCot(t) {
    const c = this.cot;
    Object.assign(c, localPoint(this, 0, -4.7 + 3.24 * t));
    c.height = 0.79 - 0.06 * t;
    c.yaw = this.yaw;
    c.fold = ease((t - 0.04) * 6);
    const m = this.medic,
      b = this.partner;
    Object.assign(m, localPoint(this, -0.63 * ease(t * 4), -3.37 + 3.56 * t));
    m.yaw = this.yaw + Math.PI;
    m.stride = 15 * t;
    m.lift = 0.69 * ease((t - 0.09) * 4);
    Object.assign(b, localPoint(this, 0, -6.03 + 3.33 * t));
    b.yaw = this.yaw;
    b.stride = 14 * t;
    b.lift = 0.69 * ease((t - 0.8) * 5);
  }
  transport(g, dt) {
    if (!this.route.length) {
      if (this.bay && Math.hypot(this.x - this.bay.x, this.z - this.bay.z) < 0.2) {
        this.speed = 0;
        this.set('unload');
        this.handoff = {
          x: hospital.x + 1.5,
          z: hospital.z - 1.4,
          yaw: Math.PI,
          tint: 7,
          stride: 0,
          idle: true,
        };
        this.cot = { yaw: this.yaw, height: 0.73, route: [], plan: 0 };
        this.medic = { tint: 7, stride: 0, kneel: 0, carry: true };
        this.partner = { ...this.medic };
        this.loadCot(1);
        return;
      }
      if (g.t < (this.retry || 0)) return;
      this.route = hospitalRoute(this, g);
      this.retry = g.t + 1;
      if (!this.route.length) return;
    }
    const point = this.route[0],
      dx = point.x - this.x,
      dz = point.z - this.z,
      len = Math.hypot(dx, dz);
    if (len < 0.05) {
      this.route.shift();
      return;
    }
    const yaw = Math.atan2(dx, dz),
      nearBay = this.route.length === 1;
    const facing = Math.cos(yaw - this.yaw);
    this.yaw = turnToward(this.yaw, yaw, dt * (this.speed > 9 ? 2.9 : 2.1));
    let cap = nearBay ? Math.min(7, Math.sqrt(13 * len)) : 18;
    if (facing < 0.97) cap = Math.min(cap, facing < 0.3 ? 0 : 6);
    const next = this.route[1];
    if (next && (next.x - point.x) * dz !== (next.z - point.z) * dx) cap = Math.min(cap, 7 + len);
    this.speed += Math.max(-18 * dt, Math.min(5 * dt, cap - this.speed));
    const stop = this.signalLimit ?? Infinity;
    this.speed = Math.min(this.speed, Math.sqrt(18 * stop));
    const travel = Math.min(len, this.speed * dt, stop);
    if (stop < 0.001) return;
    const x = this.x + (dx / len) * travel,
      z = this.z + (dz / len) * travel;
    const lower = lowerAt(x, z, this);
    const danger = (o) =>
      !separated({ x, z, lower }, o) &&
      Math.abs(o.x - x) < 5.6 &&
      Math.abs(o.z - z) < 5.6 &&
      (o.x - x) * dx + (o.z - z) * dz > 0 &&
      insideVehicle({ x, z, yaw: this.yaw, lower, ambulance: true }, o.x, o.z, 1.85, below(o));
    const blocker = danger(g)
      ? g
      : g.life.cars.find(danger) || g.life.rescues.find((o) => o !== this && danger(o));
    const walker = g.onFoot && g.walker;
    if (
      blocker ||
      (walker && danger(walker)) ||
      g.life.crossing.some((o) => Math.hypot(o.x - x, o.z - z) < 3.65)
    ) {
      this.speed = 0;
      this.wait = (this.wait || 0) + dt;
      if (this.wait > 1.25) {
        const detour = hospitalRoute(this, g, blocker || walker);
        if (detour.length) this.route = detour;
        this.wait = 0;
      }
      return;
    }
    this.wait = 0;
    this.x = x;
    this.z = z;
    this.lower = lower;
    if (travel >= len - 0.001) this.route.shift();
  }
  update(g, dt) {
    this.age += dt;
    this.timer += dt;
    beacons(this, this.age);
    const p = this.patient,
      m = this.medic;
    if (this.phase === 'approach') {
      const stop = Math.min(this.remaining, this.signalLimit ?? Infinity);
      this.speed = Math.min(13, Math.sqrt(18 * stop));
      const travel = Math.min(stop, this.speed * dt);
      if (stop < this.remaining) this.timer -= dt;
      const x = this.x + Math.sin(this.yaw) * travel,
        z = this.z + Math.cos(this.yaw) * travel;
      const blocked =
        insideVehicle(g, x, z, 2.3, this.lower) ||
        g.life.cars.some((o) => insideVehicle(o, x, z, 2.35, this.lower));
      if (!blocked) {
        this.x = x;
        this.z = z;
        this.remaining -= travel;
      }
      if (this.remaining < 0.01 || this.timer > 4.8) {
        this.speed = 0;
        this.deploy(g);
      }
      if (!this.medic && this.timer > 7) {
        p.fall.retry = g.t + 0.5;
        return false;
      }
    } else if (this.phase === 'walk') {
      if (this.timer > 0.58) this.doorOpen = 0;
      const arrived = this.walk(g, dt, p.fall, 0.85);
      const b = this.partner;
      const dx = m.x - b.x,
        dz = m.z - b.z,
        len = Math.hypot(dx, dz);
      if (len > 1.15) {
        const step = Math.min(len - 1.15, dt * 3.7);
        b.x += (step * dx) / len;
        b.z += (step * dz) / len;
        b.yaw = Math.atan2(dx, dz);
        b.stride += step * 4.5;
      }
      if (arrived) {
        this.set('care');
        m.yaw = Math.atan2(p.fall.x - m.x, p.fall.z - m.z);
        b.yaw = Math.atan2(p.x - b.x, p.z - b.z);
      } else if (this.timer > 12) {
        p.fall.retry = g.t + 0.5;
        return false;
      }
    } else if (this.phase === 'care') {
      m.kneel = this.partner.kneel = Math.min(1, this.timer * 2.6);
      if (this.timer > 2.6) this.beginLift(g);
    } else if (this.phase === 'lift') {
      this.cot.height = 0.06 + 0.73 * ease((this.timer - 0.35) / 0.95);
      this.placeCrew(dt, Math.min(1, dt / Math.max(0.01, 0.65 - this.timer)));
      if (this.timer > 1.35) this.set('carry');
    } else if (this.phase === 'carry') {
      if (this.moveCot(g, dt)) this.set('load');
    } else if (this.phase === 'load') {
      this.rearOpen = true;
      this.loadCot(ease((this.timer - 0.2) / 1.6));
      if (this.timer > 1.95) {
        this.cot = this.medic = this.partner = null;
        this.rearOpen = false;
        this.route = hospitalRoute(this, g);
        this.speed = 0;
        this.set('transport');
      }
    } else if (this.phase === 'transport') {
      this.transport(g, dt);
    } else if (this.phase === 'unload') {
      this.rearOpen = true;
      this.loadCot(1 - ease(this.timer / 1.65));
      if (this.timer > 1.7) {
        this.rearOpen = false;
        this.entrance = { x: hospital.x, z: hospital.z - 0.9 };
        this.set('admit');
      }
    } else if (this.phase === 'admit') {
      if (!this.inside) {
        if (this.moveCot(g, dt, this.entrance, 0)) this.inside = true;
      } else {
        this.cot.z += dt * 1.85;
        this.placeCrew(dt);
      }
      if (this.cot.z > hospital.z + 1.6) {
        p.fall = null;
        p.onCot = false;
        g.life.recovering.push({ p, ready: g.t + 45 });
        g.life.admissions++;
        g.emit('admitted');
        return false;
      }
    }
    return true;
  }
}

// Preserve the lane or turn path while temporarily pulling onto the shoulder.
function giveWay(car, units) {
  car.yielding = false;
  car.shoulder = 0;
  car.emergencyCap = Infinity;
  for (const a of units) {
    if (a.phase !== 'approach' && a.phase !== 'transport') continue;
    if (Math.abs(car.x - a.x) > 50 || Math.abs(car.z - a.z) > 50 || separated(a, car)) continue;
    const { right, front } = relativeTo(a, car.x, car.z);
    if (front < -7 || front > 48 || Math.abs(right) > 17) continue;
    const alignment = Math.cos(car.yaw - a.yaw);
    if (Math.abs(alignment) > 0.74) {
      if (Math.abs(right) > 10 || car.flagged || car.highway) continue;
      car.yielding = true;
      if (!car.arc && !car.loop && Math.abs(car.x) < 330 && Math.abs(car.z) < 330) {
        const lateral = right * Math.sign(alignment) - (car.pull || 0);
        car.shoulder = lateral >= -0.2 ? 3.05 : -2.6;
      }
      car.emergencyCap = Math.min(car.emergencyCap, front < 22 ? 0 : 5);
    } else {
      const toward = relativeTo(car, a.x, a.z).front;
      // Let vehicles already crossing clear the junction first.
      if (front > 0 && toward > 5 && front < 42) {
        car.yielding = true;
        car.emergencyCap = Math.min(car.emergencyCap, Math.max(0, (toward - 8) * 1.2));
      }
    }
  }
}
function yieldOffset(v, dt, t) {
  // Let a stopped bus move clear of the following car before rejoining.
  if (v.exitYaw != null) {
    v.yaw = turnToward(v.yaw, v.exitYaw, dt * 1.25);
    if (Math.abs(v.pull || 0) < dt * 2.7 + 0.001) v.yaw = v.exitYaw;
  }
  const departing = v.service && v.pull && v.speed < 2 && !v.controlledMerge ? v.pull : 0;
  const goal =
    (v.arc && !v.junctionOffset) || (v.loop && !v.junctionOffset && !v.policeOffset)
      ? 0
      : v.shoulder || v.serviceShoulder || v.fuelSide || v.policeOffset || departing;
  const delta =
    !goal && v.holdOffsetUntil > t
      ? 0
      : Math.max(-dt * 2.7, Math.min(dt * 2.7, goal - (v.pull || 0)));
  v.pull = (v.pull || 0) + delta;
  v.shiftX = Math.cos(v.yaw) * v.pull;
  v.shiftZ = -Math.sin(v.yaw) * v.pull;
  v.x += v.shiftX;
  v.z += v.shiftZ;
}
// Traffic assistance is a city service, independent of the player's wanted level.
// Sample lanes twice a second. A red light by itself is not a traffic incident.
class TrafficPoliceCrew {
  constructor(life) {
    this.life = life;
    this.unit = null;
    this.light = null;
    this.nextScan = 0;
    this.waiting = new Map();
    this.cooldown = new Map();
    this.passing = new Map();
    this.passRetry = new Map();
  }
  controls(x, z) {
    const p = this.light;
    return p && p.node.x === x && p.node.z === z;
  }
  color(axis, t) {
    const p = this.light;
    if (t < p.amberEnd) return axis === p.previous ? 'amber' : 'red';
    return t >= p.greenAt && axis === p.axis ? 'green' : 'red';
  }
  // Only override a forecast against a vehicle actually held behind a stop line.
  // All following distances, contact checks and crossing checks still apply.
  held(v, t) {
    const p = this.light;
    if (!p || v.arc || v.highway || v.loop || this.life.priority.has(p.key) || v.axis === p.axis)
      return false;
    const d = (v.axis ? p.node.x - v.x : p.node.z - v.z) * v.sign;
    return (
      d >= 16.8 &&
      d < 44 &&
      Math.abs(v.axis ? v.z - p.node.z : v.x - p.node.x) < 11 &&
      this.color(v.axis, t) === 'red' &&
      v.speed < 0.4
    );
  }
  scan(g) {
    const t = g.t,
      life = this.life,
      lanes = new Map(),
      groups = new Map();
    for (const [key, until] of this.cooldown) if (until <= t) this.cooldown.delete(key);
    for (const v of life.cars) {
      if (
        v.speed > 1.25 ||
        v.flagged ||
        v.departing ||
        v.arc ||
        v.loop ||
        v.change ||
        v.yielding ||
        v.service?.state === 'stop' ||
        v.serviceShoulder ||
        below(v) ||
        Highway.connector(v)
      )
        continue;
      const highway = v.highway,
        along = v.axis ? v.x : v.z,
        across = v.axis ? v.z : v.x;
      if (highway && Math.abs(v.z) > 278) continue;
      const line = highway ? v.highway.mid + v.sign * highway.r : Math.round(across / 84) * 84;
      if (Math.abs(line - across) > 8.7 || (!highway && Math.abs(v.x) > 345)) continue;
      const key = [v.axis, v.sign, line].join('/');
      if (!lanes.has(key)) lanes.set(key, []);
      lanes.get(key).push({ v, line, s: along * v.sign });
    }
    for (const [lane, arr] of lanes) {
      if (arr.length < 2) continue;
      arr.sort((a, b) => b.s - a.s);
      for (let i = 0, j; i < arr.length; i = j) {
        j = i + 1;
        while (j < arr.length && arr[j - 1].s - arr[j].s < 14) j++;
        if (j - i < 2) continue;
        const { v: head, line, s } = arr[i],
          { axis, sign, highway } = head;
        const pos = relativeTo(head, g.x, g.z);
        const blocked =
          g.speed < 0.6 &&
          !separated(head, g) &&
          pos.front > 0 &&
          pos.front < 10 &&
          Math.abs(pos.right) < 2.6;
        const cross = Math.round((s + 22) / 84) * 84 * sign;
        const x = axis ? cross : line,
          z = axis ? line : cross;
        const node =
          !highway && Math.abs(cross * sign - s) < 53 && Signals.valid(x, z)
            ? Signals.nodes.find((n) => n.x === x && n.z === z)
            : null;
        const site = node || { x: head.x, z: head.z };
        const key = node ? Signals.key(x, z) : lane + '/' + Math.round(s / 45);
        if (
          life.priority.has(key) ||
          life.rescues.some((a) => Math.hypot(a.x - site.x, a.z - site.z) < 38)
        )
          continue;
        const n = j - i + Number(blocked);
        const group = groups.get(key) || { count: 0, largest: 0 };
        group.count += n;
        if (n > group.largest)
          Object.assign(group, { key, node, site, axis, sign, largest: n, head, blocked, line });
        groups.set(key, group);
      }
    }
    let best = null,
      score = -Infinity;
    const pending = new Map();
    for (const [key, q] of groups) {
      if (this.cooldown.has(key)) continue;
      const prev = this.waiting.get(key);
      const age = prev && prev.head === q.head ? prev.age + 0.5 : 0;
      const green = !q.node || Signals.phase(t, q.axis, q.site.x, q.site.z, life) === 'green';
      const stalled = green && prev?.head === q.head ? prev.stalled + 0.5 : 0;
      pending.set(key, { head: q.head, age, stalled });
      // A pair needs to remain stuck for most of a signal cycle.
      const minimum = q.largest < 3 && q.count < 4 ? 16 : 5.5;
      if (this.unit || age < minimum || (stalled < 1.5 && age < 14)) continue;
      const distance = Math.hypot(q.head.x - g.x, q.head.z - g.z);
      // A single duty crew should respond to relevant nearby incidents first;
      // don't monopolize it with an unseen jam on the other side of the city.
      if (distance > 150) continue;
      const rank = age + q.count * 2 - distance * 0.18 + (distance < 65 ? 24 : 0);
      if (rank > score) {
        score = rank;
        best = q;
      }
    }
    this.waiting = pending;
    if (best) this.dispatch(g, best);
    if (this.unit?.phase === 'directing' && this.light?.axis !== null) {
      // Once a cleared junction enters its planned amber/all-red handoff, the
      // temporary red signal must not be counted as a fresh blocked queue.
      const u = this.unit,
        now = groups.get(u.key);
      const stopped =
        now?.count >= 2 ||
        life.cars.some((v) => {
          if (v.speed > 1.25 || Math.abs(v.x - u.site.x) > 61 || Math.abs(v.z - u.site.z) > 61)
            return false;
          if (v.arc && Math.abs(v.x - u.site.x) < 10 && Math.abs(v.z - u.site.z) < 10) return true;
          if (v.axis !== u.axis || v.sign !== u.sign || v.flagged || v.serviceShoulder)
            return false;
          const ahead = relativeTo(v, g.x, g.z);
          return (
            g.speed < 0.6 && ahead.front > 0 && ahead.front < 10 && Math.abs(ahead.right) < 2.55
          );
        });
      u.clearFor = stopped || this.passing.size ? 0 : u.clearFor + 0.5;
    }
  }
  // Park on the approach to the waiting queue whenever possible. The previous
  // opposite-arm-first dispatch could be 60–100 m away from the actual queue,
  // leaving only its minimap marker visible to the driver. Try nearby, checked
  // shoulder segments first and use the opposite arm only as a fallback.
  dispatch(g, q) {
    const { axis, sign, node, head, site } = q,
      highway = head.highway;
    let path;
    search: for (const side of highway ? [sign] : [sign, -sign]) {
      const yaw = axis ? (side * Math.PI) / 2 : side > 0 ? 0 : Math.PI;
      for (const dist of node ? [19.6, 25.6, 31.6] : highway ? [5, 10, 15] : [2.5, 8.5, 14.5]) {
        for (const offset of highway ? [15.55] : [site.z > 348 ? 7.65 : 8.7, 10.25]) {
          const across = highway
            ? highway.mid + side * offset
            : q.line + (axis ? -side : side) * offset;
          const point = (d) =>
            axis ? { x: site.x - side * d, z: across } : { x: across, z: site.z - side * d };
          const stop = point(dist);
          if (!highway && Math.abs(stop.x) > 343) continue;
          let length = -1;
          for (let k = 0; k <= 24; k++) {
            const a = point(dist + k);
            if (District.solid(a.x, a.z, 1.25) || this.obstacle(g, a.x, a.z, yaw)) break;
            length = k;
          }
          if (length < 7) continue;
          path = { ...point(dist + length), stop, length, yaw, side };
          break search;
        }
      }
    }
    if (!path) {
      this.cooldown.set(q.key, g.t + 2);
      return;
    }
    this.unit = {
      ...q,
      ...path,
      highway: !!highway,
      car: 4,
      bodyType: 'car',
      visible: true,
      speed: 7.5,
      flash: 0,
      pulse: false,
      lower: false,
      phase: 'arriving',
      officer: null,
      greenAxis: null,
      age: 0,
      elapsed: 0,
      clearFor: 0,
      blockedFor: 0,
    };
    this.notice(g, 'Traffic jam · Police on the way');
  }
  // Check the real step of the officer, not a teleport to the intersection.
  // Static collision geometry and occupied vehicle footprints remain in force.
  footClear(g, u, x, z) {
    const l = this.life;
    if (District.solid(x, z, 0.28, u.lower)) return false;
    const hit = (v) => insideVehicle(v, x, z, 0.29, u.lower);
    return (
      !hit(u) &&
      !hit(g) &&
      !l.cars.some(hit) &&
      !l.parked.some(hit) &&
      !l.rescues.some(hit) &&
      !(g.patrol?.units || []).some(hit)
    );
  }
  footPath(g, u, from, to) {
    const n = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) / 0.28));
    for (let i = 1; i <= n; i++)
      if (
        !this.footClear(
          g,
          u,
          from.x + ((to.x - from.x) * i) / n,
          from.z + ((to.z - from.z) * i) / n,
        )
      )
        return false;
    return true;
  }
  postFor(g, u, side) {
    const front = relativeTo(u, u.site.x, u.site.z).front - (u.node ? 11.8 : -2.3);
    // Stay beside the affected carriageway, not in the active travel lane.
    for (const advance of [0, -2.8, 2.8, -5.6])
      for (const lateral of [1.85, 2.55, 1.45]) {
        const p = localPoint(u, side * lateral, Math.max(2.8, front + advance));
        if (this.footClear(g, u, p.x, p.z)) return p;
      }
    return null;
  }
  deployOfficer(g, u) {
    for (const side of u.highway ? [-1, 1] : [1, -1]) {
      const door = localPoint(u, side * 1.48, 0.65);
      if (!this.footClear(g, u, door.x, door.z)) continue;
      const post = this.postFor(g, u, side);
      if (!post) continue;
      u.officer = {
        ...door,
        lower: u.lower,
        tint: 6,
        traffic: true,
        yaw: u.yaw,
        stride: 0,
        go: false,
        wave: 0,
        route: [],
        plan: 0,
      };
      u.door = door;
      u.doorSide = side;
      u.post = post;
      u.doorOpen = side;
      u.speed = 0;
      this.phase('walk');
      this.notice(g, 'Traffic police arrived · Officer approaching');
      return true;
    }
    return false;
  }
  walkOfficer(g, u, goal, dt) {
    const o = u.officer;
    if (!goal) return false;
    if (Math.hypot(goal.x - o.x, goal.z - o.z) < 0.12) return true;
    if (g.t >= o.plan) {
      o.plan = g.t + 0.65;
      if (this.footPath(g, u, o, goal)) o.route = [goal];
      else {
        const near = this.life.cars.filter(
          (v) => Math.abs(v.x - o.x) < 32 && Math.abs(v.z - o.z) < 32,
        );
        o.route = officerRoute(g, o, goal, [u, ...near]);
        const last = o.route[o.route.length - 1] || o;
        if (this.footPath(g, u, last, goal)) o.route.push(goal);
      }
    }
    const next = o.route[0];
    if (!next) return false;
    const dx = next.x - o.x,
      dz = next.z - o.z,
      len = Math.hypot(dx, dz),
      step = Math.min(len, dt * 2.5);
    if (len < 0.001) {
      o.route.shift();
      return false;
    }
    const x = o.x + (dx * step) / len,
      z = o.z + (dz * step) / len;
    if (!this.footClear(g, u, x, z)) {
      o.route = [];
      return false;
    }
    o.yaw = Math.atan2(dx, dz);
    o.x = x;
    o.z = z;
    o.stride += step * 4.7;
    if (len <= step + 0.002) o.route.shift();
    return Math.hypot(goal.x - o.x, goal.z - o.z) < 0.12;
  }
  obstacle(g, x, z, yaw) {
    const l = this.life,
      car = { x, z, yaw, lower: false };
    const hit = (v) => vehiclesOverlap(v, car);
    return (
      hit(g) ||
      l.cars.some(hit) ||
      l.parked.some(hit) ||
      l.rescues.some(hit) ||
      (g.onFoot && insideVehicle(car, g.walker.x, g.walker.z, 0.45)) ||
      l.people.some((p) => !p.hidden && insideVehicle(car, p.x, p.z, 0.45))
    );
  }
  notice(g, text) {
    if (
      !g.patrol?.active &&
      Math.min(
        Math.hypot(g.x - this.unit.x, g.z - this.unit.z),
        Math.hypot(g.x - this.unit.site.x, g.z - this.unit.site.z),
      ) < 110
    )
      g.emit('traffic-control', text);
  }
  phase(next) {
    this.unit.phase = next;
    this.unit.elapsed = 0;
  }
  switchTo(g, axis) {
    const u = this.unit,
      n = u.node,
      t = g.t;
    const colors = [0, 1].map((d) => Signals.phase(t, d, n.x, n.z, this.life));
    const previous = colors.indexOf('green'),
      stay = axis != null && previous === axis;
    const amberEnd = t + (stay ? 0 : previous >= 0 ? 1.55 : colors.includes('amber') ? 0.9 : 0);
    const greenAt = stay ? t : amberEnd + 0.9;
    this.light = {
      node: n,
      key: u.key,
      axis,
      previous: previous >= 0 ? previous : colors.indexOf('amber'),
      amberEnd,
      greenAt,
    };
  }
  direct(g, dt) {
    const u = this.unit,
      l = this.life,
      t = g.t,
      n = u.node,
      o = u.officer;
    const emergency =
      l.priority.has(u.key) ||
      l.rescues.some((a) => Math.hypot(a.x - u.site.x, a.z - u.site.z) < 36);
    u.greenAxis = null;
    if (emergency) {
      this.light = null;
      u.clearFor = 0;
    } else if (n) {
      if (!this.light) this.switchTo(g, u.axis);
      const p = this.light;
      if (p.axis !== null) {
        // Finish the crossing before waving vehicles forward. Wait for the box
        // to clear even when an ambulance has just relinquished the junction.
        if (t <= p.greenAt + 0.05 && l.people.some((w) => w.node === n && w.crossing && !w.fall))
          p.greenAt = Math.max(p.greenAt, t + 0.25);
        if ((u.clearFor >= 4 || u.elapsed > 90) && t >= p.greenAt + 3) this.switchTo(g, null);
        else if (t >= p.greenAt + (p.axis === u.axis ? 10 : 6)) this.switchTo(g, 1 - p.axis);
      } else if (t >= p.greenAt && Signals.age(t, 0, n.x, n.z) % 10 < 6.5) {
        this.light = null;
        this.finish(g);
        return;
      }
      if (this.light.axis != null && t >= this.light.greenAt) u.greenAxis = this.light.axis;
    } else {
      u.greenAxis = u.axis;
      if (u.clearFor >= 4 || u.elapsed > 90) {
        this.finish(g);
        return;
      }
    }
    if (!emergency && u.greenAxis != null && u.nextPass <= t) {
      this.guidePast(g);
      u.nextPass = t + 0.35;
    }
    o.go = u.greenAxis != null;
    const axis = u.greenAxis ?? u.axis;
    const face = axis ? (u.sign > 0 ? -Math.PI / 2 : Math.PI / 2) : u.sign > 0 ? Math.PI : 0;
    o.yaw = turnToward(o.yaw, face, dt * 4);
    o.wave = o.go ? (g.settings?.reducedMotion ? 0.7 : 0.5 + 0.5 * Math.sin(u.elapsed * 4.8)) : 0;
  }
  // A stationary player or parked car can obstruct a green lane. Guide one
  // driver at a time into a free gap, using the ordinary shoulder movement.
  guidePast(g) {
    const u = this.unit,
      l = this.life;
    if (this.passing.size) return;
    for (const [v, until] of this.passRetry)
      if (until <= g.t || !l.cars.includes(v)) this.passRetry.delete(v);
    for (const v of l.cars) {
      if (this.passRetry.has(v)) continue;
      if (
        v.speed > 1.25 ||
        v.axis !== u.greenAxis ||
        v.flagged ||
        v.arc ||
        v.loop ||
        v.change ||
        v.serviceShoulder ||
        v.yielding ||
        v.pull ||
        Math.abs(v.x - u.site.x) > 62 ||
        Math.abs(v.z - u.site.z) > 62 ||
        below(v)
      )
        continue;
      const ahead = (b) => {
        const p = relativeTo(v, b.x, b.z);
        return p.front > 0 && p.front < 10 && Math.abs(p.right) < 2.55 && !separated(v, b);
      };
      const blocker = g.speed < 0.6 && ahead(g) ? g : l.parked.find(ahead);
      if (!blocker || Highway.connector(v)) continue;
      const rel = relativeTo(v, blocker.x, blocker.z);
      const options = v.highway ? [5, -5] : [-3.35, 3.35];
      for (const move of options) {
        if (
          Math.abs(rel.right - move) < 2.8 ||
          (v.highway && (v.highway.r + move < 3 || v.highway.r + move > 14))
        )
          continue;
        let safe = true;
        for (let d = 0; d <= rel.front + 6; d += 2) {
          const a = localPoint(v, move, d);
          if (
            District.solid(a.x, a.z, 1.4) ||
            insideVehicle(u, a.x, a.z, 2.4) ||
            l.cars.some((b) => v !== b && insideVehicle(b, a.x, a.z, 1.58)) ||
            l.parked.some((b) => insideVehicle(b, a.x, a.z, 1.55)) ||
            l.crossing.some((b) => Math.hypot(b.x - a.x, b.z - a.z) < 2)
          ) {
            safe = false;
            break;
          }
        }
        if (!safe) continue;
        v.policeOffset = move;
        this.passing.set(v, { x: blocker.x, z: blocker.z, until: g.t + 10, front: rel.front });
        return;
      }
    }
  }
  finish(g) {
    this.notice(
      g,
      this.unit.clearFor >= 4
        ? 'Traffic moving · Police clearing the road'
        : 'Traffic police · Returning to patrol',
    );
    if (this.unit.clearFor < 4) this.unit.retryDispatch = true;
    this.phase('return');
    this.unit.greenAxis = null;
    this.unit.officer.route = [];
    this.unit.officer.plan = 0;
    this.unit.officer.go = false;
    this.unit.officer.wave = 0;
  }
  tick(g, dt) {
    if (g.t >= this.nextScan) {
      this.nextScan = g.t + 0.5;
      this.scan(g);
    }
    for (const [v, p] of this.passing) {
      const front = relativeTo(v, p.x, p.z).front;
      // A blocked bypass must not reserve the only passing slot forever.
      if (front < p.front - 0.7) {
        p.front = front;
        p.until = g.t + 10;
      }
      if (
        !this.life.cars.includes(v) ||
        v.flagged ||
        v.arc ||
        v.yielding ||
        front < -5.6 ||
        p.until < g.t
      ) {
        v.policeOffset = 0;
        this.passing.delete(v);
        if (p.until < g.t) this.passRetry.set(v, g.t + 3);
      }
    }
    const u = this.unit;
    if (!u) return;
    u.age += dt;
    u.elapsed += dt;
    beacons(u, u.age);
    if (u.phase === 'arriving' || u.phase === 'leaving') {
      const arriving = u.phase === 'arriving';
      const run = arriving ? Math.max(0, u.length) : Math.max(0, 24 - u.distance);
      const step = Math.min(
        run,
        dt * (arriving ? Math.min(8, Math.sqrt(13 * run)) : Math.min(8, 2 + 3 * u.elapsed)),
      );
      // Back out through the same checked shoulder, never through the junction.
      const a = localPoint(u, 0, arriving ? step : -step);
      if (!this.obstacle(g, a.x, a.z, u.yaw) && !District.solid(a.x, a.z, 1.25)) {
        u.x = a.x;
        u.z = a.z;
        u.speed = step / dt;
        u.blockedFor = 0;
        if (arriving) u.length = Math.max(0, u.length - step);
        else u.distance += step;
      } else {
        u.speed = 0;
        u.blockedFor += dt;
      }
      if (arriving) {
        if ((u.length < 0.05 || u.blockedFor >= 2.5) && this.deployOfficer(g, u)) return;
        // If both doors are obstructed, don't spawn an officer inside a car or
        // pretend the queue is being directed. Leave the blocked approach and retry.
        if (u.elapsed > 16) {
          u.speed = 0;
          u.doorOpen = 0;
          this.phase('leaving');
          u.distance = 0;
          u.retryDispatch = true;
        }
      } else if (u.distance >= 23.99 || u.elapsed > 12) {
        this.cooldown.set(u.key, g.t + (u.retryDispatch ? 5 : 20));
        this.unit = null;
        this.light = null;
      }
    } else if (u.phase === 'walk' || u.phase === 'return') {
      const o = u.officer,
        walking = u.phase === 'walk';
      if (u.elapsed > 0.65) u.doorOpen = 0;
      if (this.walkOfficer(g, u, walking ? u.post : u.door, dt)) {
        if (walking) {
          this.phase('directing');
          u.nextPass = 0;
          this.notice(g, 'Traffic police · Follow the officer');
        } else {
          this.phase('leaving');
          u.officer = null;
          u.distance = 0;
          u.doorOpen = 0;
        }
      } else if (walking && u.elapsed > 15) {
        // A dynamic obstruction can invalidate a previously free sidewalk.
        // Try a fresh post or return and redispatch, rather than staying stuck.
        const post = this.postFor(g, u, u.doorSide);
        if (
          post &&
          Math.hypot(post.x - u.post.x, post.z - u.post.z) > 0.4 &&
          (u.postRetries || 0) < 2
        ) {
          u.postRetries = (u.postRetries || 0) + 1;
          u.post = post;
          o.route = [];
          o.plan = 0;
          u.elapsed = 0;
        } else {
          this.phase('return');
          u.retryDispatch = true;
          o.route = [];
          o.plan = 0;
        }
      } else if (!walking && u.elapsed > 10 && g.t >= (u.nextDoorCheck || 0)) {
        u.nextDoorCheck = g.t + 2;
        for (const side of [u.doorSide, -u.doorSide]) {
          const door = localPoint(u, side * 1.48, 0.65);
          if (this.footClear(g, u, door.x, door.z)) {
            u.door = door;
            o.route = [];
            o.plan = 0;
            break;
          }
        }
      }
    } else this.direct(g, dt);
  }
}

// Reuse existing citizens and vehicles for bounded, everyday city routines.
class CityActivity {
  constructor(life) {
    this.life = life;
    this.nextShop = 4;
    this.nextPull = 22;
    this.pullouts = 0;
    this.stats = life.cityActivity = {
      busStops: 0,
      boarded: 0,
      alighted: 0,
      deliveries: 0,
      shopVisits: 0,
      pullouts: 0,
    };
    const chosen = new Set();
    for (const [line, axis, sign] of [
      [1, 0, 1],
      [2, 0, -1],
      [3, 1, 1],
      [4, 1, -1],
    ]) {
      const v = life.cars.find(
        (v) =>
          !chosen.has(v) &&
          !v.highway &&
          !v.loop &&
          v.axis === axis &&
          v.sign === sign &&
          Math.abs(axis ? v.z : v.x) < 5,
      );
      if (!v) continue;
      chosen.add(v);
      v.bodyType = 'bus';
      v.acceleration = 1.8;
      v.limit = 10;
      v.service = {
        kind: 'bus',
        line,
        stops: CityDetails.stops.filter(
          (s) => s.axis === axis && Math.sign(axis ? -s.z : s.x) === sign,
        ),
        riders: [],
        state: 'drive',
        cooldown: 0,
      };
    }
    let n = 0;
    for (const v of life.cars) {
      if (n >= 3) break;
      if (
        v.service ||
        v.highway ||
        v.loop ||
        v.axis !== 0 ||
        Math.abs(v.x) < 70 ||
        Math.abs(v.x) > 180
      )
        continue;
      v.bodyType = 'van';
      v.acceleration = 2.6;
      const across = Math.round(v.x / 84) * 84 + v.sign * 13.5;
      v.service = {
        kind: 'delivery',
        line: ++n,
        stops: [{ x: across, z: -117, axis: 0 }],
        riders: [],
        state: 'drive',
        cooldown: 0,
      };
    }
    for (const stop of CityDetails.stops) {
      const axis = stop.axis,
        waiting = life.people
          .filter(
            (p) =>
              !p.node &&
              !p.routine &&
              Math.abs((axis ? p.z : p.x) - (axis ? stop.z : stop.x)) < 3 &&
              Math.hypot(p.x - stop.x, p.z - stop.z) < 40,
          )
          .slice(0, 2);
      waiting.forEach(
        (p, i) =>
          (p.routine = {
            kind: 'waitbus',
            stop,
            target: { x: stop.x + (axis ? i * 1.3 : 0), z: stop.z + (axis ? 0 : i * 1.3) },
            age: 0,
          }),
      );
    }
  }
  announce(g, type, v) {
    this.life.onActivity?.({ type, vehicle: v, location: { x: v.x, z: v.z } });
  }
  resume(p) {
    p.hidden = false;
    p.parcel = false;
    p.carry = false;
    p.idle = false;
    const cx = (Math.floor(p.x / 84) + 0.5) * 84,
      cz = (Math.floor(p.z / 84) + 0.5) * 84;
    let best = Infinity,
      dist = 0;
    for (let edge = 0; edge < 4; edge++) {
      const v = Math.max(-28, Math.min(28, edge % 2 ? p.z - cz : p.x - cx));
      const d = edge * 56 + 28 + (edge >= 2 ? -v : v),
        q = { cx, cz };
      this.life.place(q, d % 224);
      const gap = Math.hypot(q.x - p.x, q.z - p.z);
      if (gap < best) {
        best = gap;
        dist = d % 224;
      }
    }
    p.cx = cx;
    p.cz = cz;
    p.dist = dist;
    const q = { cx, cz };
    this.life.place(q, dist);
    p.routine = { kind: 'return', target: { x: q.x, z: q.z }, age: 0 };
  }
  walk(p, target, dt, g, ignore) {
    const dx = target.x - p.x,
      dz = target.z - p.z,
      d = Math.hypot(dx, dz);
    p.idle = d < 0.18;
    if (d < 0.18) return true;
    const step = Math.min(d, dt * 1.8),
      x = p.x + (dx / d) * step,
      z = p.z + (dz / d) * step;
    if (
      District.solid(x, z, 0.26) ||
      insideVehicle(g, x, z, 0.28) ||
      this.life.cars.some(
        (v) =>
          v !== ignore &&
          Math.abs(v.x - x) < 5 &&
          Math.abs(v.z - z) < 5 &&
          insideVehicle(v, x, z, 0.3),
      )
    )
      return false;
    p.x = x;
    p.z = z;
    p.yaw = Math.atan2(dx, dz);
    p.stride += step * 4.5;
    return false;
  }
  shop(p) {
    let target = null,
      best = 38;
    for (const b of District.blocks) {
      if (b.z > -45 || b.h > 35) continue;
      const sx = Math.sign(b.x - Math.round(b.x / 84) * 84),
        sz = Math.sign(b.z - Math.round(b.z / 84) * 84);
      for (const q of [
        { x: b.x, z: b.z - sz * (b.d + 0.75) },
        { x: b.x - sx * (b.w + 0.75), z: b.z },
      ]) {
        const d = Math.hypot(q.x - p.x, q.z - p.z);
        if (d < best) {
          best = d;
          target = q;
        }
      }
    }
    return target;
  }
  board(g, v) {
    const s = v.service,
      stop = s.stop;
    if (s.kind === 'bus') {
      const rider = s.riders.shift();
      if (rider) {
        Object.assign(rider, localPoint(v, 1.7, 0.55));
        rider.hidden = false;
        rider.routine = { kind: 'leavebus', target: { x: stop.x, z: stop.z + 1.5 }, age: 0 };
        this.stats.alighted++;
      }
      const p = this.life.people.find(
        (p) => p.routine?.kind === 'waitbus' && p.routine.stop === stop && !p.fall,
      );
      if (p)
        p.routine = { kind: 'board', vehicle: v, stop, target: localPoint(v, 1.6, 0.55), age: 0 };
      this.stats.busStops++;
      this.announce(g, 'bus-stop', v);
    } else {
      const p = this.life.people.find(
        (p) =>
          !p.node &&
          !p.fall &&
          !p.hidden &&
          !p.routine &&
          Math.hypot(p.x - stop.x, p.z - stop.z) < 22,
      );
      if (p)
        p.routine = {
          kind: 'parcel',
          vehicle: v,
          stop,
          target: localPoint(v, 1.6, -1.1),
          age: 0,
          phase: 'collect',
        };
      this.announce(g, 'delivery-stop', v);
    }
  }
  safeMerge(v, g) {
    const side = v.sign,
      axis = v.axis,
      across = Math.round((axis ? v.z : v.x) / 84) * 84 + (axis ? -side : side) * 3.6;
    const q = { x: axis ? v.x : across, z: axis ? across : v.z, yaw: v.yaw };
    const clear = (o) =>
      Math.abs((axis ? o.z : o.x) - (axis ? q.z : q.x)) > 3.2 ||
      Math.abs((axis ? o.x : o.z) - (axis ? q.x : q.z)) > 32;
    return (
      clear(g) &&
      this.life.cars.every((o) => o === v || clear(o)) &&
      !g.patrol.active &&
      !this.life.rescues.length
    );
  }
  tick(g, dt) {
    for (const v of this.life.cars) {
      v.activityCap = Infinity;
      v.activitySignal = 0;
      if (v.departing) {
        const ready = g.t > v.departing && this.safeMerge(v, g);
        v.serviceShoulder = ready ? 0 : 5.4;
        v.activityCap = ready ? 5 : 0;
        v.activitySignal = -1;
        if (ready && Math.abs(v.pull || 0) < 0.1) {
          v.departing = 0;
          v.activitySignal = 0;
        }
      }
      const s = v.service;
      if (!s || v.flagged) continue;
      const key = v.axis ? 'x' : 'z';
      if (s.state === 'stop') {
        s.dwell -= dt;
        v.activityCap = 0;
        v.serviceDoor = 1;
        v.activitySignal = 1;
        v.serviceShoulder = 3.05;
        if (s.dwell <= 0) {
          s.state = 'drive';
          s.cooldown = g.t + 10;
          s.stop = null;
          v.serviceDoor = 0;
          v.serviceShoulder = 0;
          v.activitySignal = -1;
        }
        continue;
      }
      if (g.t < s.cooldown) {
        v.activitySignal = s.cooldown - g.t > 8 ? -1 : 0;
        continue;
      }
      if (!s.stop) {
        let best = Infinity;
        for (const stop of s.stops) {
          const d = (stop[key] - v[key]) * v.sign;
          if (d > 1 && d < best) {
            best = d;
            s.stop = stop;
          }
        }
      }
      if (!s.stop) continue;
      const distance = (s.stop[key] - v[key]) * v.sign;
      if (distance < -3) {
        s.stop = null;
        continue;
      }
      if (distance < 27) {
        v.serviceShoulder = 3.05;
        v.activitySignal = 1;
        v.activityCap = Math.sqrt(Math.max(0, distance) * 6);
        if (distance < 0.5 && v.speed < 0.4) {
          v.speed = 0;
          s.state = 'stop';
          s.dwell = s.kind === 'bus' ? 8 : 9;
          v.serviceDoor = 1;
          this.board(g, v);
        }
      }
    }
    for (const p of this.life.people) {
      const r = p.routine;
      if (!r || p.fall) continue;
      r.age += dt;
      if (r.kind === 'riding') {
        p.hidden = true;
        continue;
      }
      if (r.kind === 'observe') {
        p.idle = true;
        p.yaw = Math.atan2(r.target.x - p.x, r.target.z - p.z);
        if (r.age > 5) this.resume(p);
        continue;
      }
      if (r.kind === 'inside') {
        p.hidden = true;
        if (r.age > r.wait) {
          p.hidden = false;
          this.resume(p);
        }
        continue;
      }
      if (r.kind === 'waitbus') {
        this.walk(p, r.target, dt, g);
        continue;
      }
      if (r.kind === 'board') {
        if (!this.life.cars.includes(r.vehicle) || r.vehicle.service?.state !== 'stop') {
          this.resume(p);
          continue;
        }
        r.target = localPoint(r.vehicle, 1.6, 0.55);
        if (this.walk(p, r.target, dt, g, r.vehicle)) {
          p.hidden = true;
          r.vehicle.service.riders.push(p);
          p.routine = { kind: 'riding', vehicle: r.vehicle, age: 0 };
          this.stats.boarded++;
        }
      } else if (r.kind === 'parcel') {
        if (r.phase === 'collect') {
          if (this.walk(p, r.target, dt, g, r.vehicle)) {
            const target = this.shop(p);
            if (!target) {
              this.resume(p);
              continue;
            }
            p.parcel = true;
            r.phase = 'deliver';
            r.target = target;
          }
        } else if (this.walk(p, r.target, dt, g)) {
          p.parcel = false;
          this.stats.deliveries++;
          p.routine = { kind: 'inside', wait: 3, age: 0 };
          p.hidden = true;
        }
      } else if (this.walk(p, r.target, dt, g)) {
        if (r.kind === 'shop') {
          this.stats.shopVisits++;
          p.routine = { kind: 'inside', wait: 5 + r.wait, age: 0 };
          p.hidden = true;
        } else if (r.kind === 'return') {
          p.routine = null;
          p.idle = false;
        } else this.resume(p);
      }
      if (p.routine === r && r.age > 24 && r.kind !== 'waitbus') this.resume(p);
    }
    // Release passengers safely if the player takes over their bus.
    for (const p of this.life.people)
      if (p.routine?.kind === 'riding' && !this.life.cars.includes(p.routine.vehicle)) {
        const v = p.routine.vehicle;
        Object.assign(p, localPoint(v, 2.3, 0.55));
        this.resume(p);
      }
    if (g.t >= this.nextShop) {
      this.nextShop = g.t + (g.world?.clock === 'Cycle' && g.cityClock?.dark > 0.6 ? 20 : 9);
      const p = this.life.people.find(
        (p) => !p.node && !p.routine && !p.fall && !p.hidden && this.shop(p),
      );
      if (p) p.routine = { kind: 'shop', target: this.shop(p), wait: p.tint, age: 0 };
    }
    if (g.t >= this.nextPull && this.pullouts < 4) {
      this.nextPull = g.t + 28;
      const v = this.life.parked.find(
        (v) =>
          (!g.settings?.fuel || !v.fuelId || !/^(own|fleet):/.test(v.fuelId)) &&
          Math.hypot(v.x - g.x, v.z - g.z) > 20 &&
          Math.hypot(v.x - g.x, v.z - g.z) < 95 &&
          Math.abs(Math.abs(v.x - Math.round(v.x / 84) * 84) - 9) < 0.2 &&
          Math.abs(v.z) < 300 &&
          !onLoop(v.x, v.z, 12),
      );
      if (v) {
        const sign = Math.cos(v.yaw) > 0 ? 1 : -1;
        Object.assign(v, {
          axis: 0,
          sign,
          limit: 11,
          acceleration: 2.8,
          reaction: 0.2,
          restart: 0,
          target: 0,
          speed: 0,
          route: 300 + this.pullouts,
          bodyType: v.bodyType || 'car',
        });
        if (this.safeMerge(v, g)) {
          this.life.parked.splice(this.life.parked.indexOf(v), 1);
          this.life.cars.push(v);
          v.parked = false;
          v.pull = 5.4;
          v.shiftX = Math.cos(v.yaw) * 5.4;
          v.shiftZ = -Math.sin(v.yaw) * 5.4;
          v.serviceShoulder = 5.4;
          v.departing = g.t + 1.5;
          v.activitySignal = -1;
          this.pullouts++;
          this.stats.pullouts++;
        }
      }
    }
  }
  witness(g, unit) {
    const p = unit.patient;
    let count = 0;
    for (const other of this.life.people) {
      if (count >= 2) break;
      if (
        other === p ||
        other.node ||
        other.hidden ||
        other.fall ||
        other.routine ||
        CityDetails.surface(other.x, other.z) === 'road' ||
        Math.hypot(other.x - p.x, other.z - p.z) > 16
      )
        continue;
      other.routine = { kind: 'observe', target: { x: p.x, z: p.z }, age: 0 };
      count++;
    }
  }
}

// Rebuild before movement. New positions join the index immediately, so later
// vehicles see every earlier move, including rollbacks and highway transitions.
class TrafficGrid {
  constructor() {
    this.cells = new Map();
    this.pool = [];
    this.matches = [];
  }
  key(x, z) {
    return Math.floor(x / 16) * 128 + Math.floor(z / 16);
  }
  insert(v) {
    const key = this.key(v.x, v.z);
    let cell = this.cells.get(key);
    if (!cell) {
      cell = this.pool.pop() || [];
      this.cells.set(key, cell);
    }
    cell.push(v);
    v.gridKey = key;
  }
  move(v) {
    if (v.gridKey === this.key(v.x, v.z)) return;
    const cell = this.cells.get(v.gridKey);
    cell.splice(cell.indexOf(v), 1);
    this.insert(v);
  }
  build(cars) {
    for (const cell of this.cells.values()) {
      cell.length = 0;
      this.pool.push(cell);
    }
    this.cells.clear();
    for (const v of cars) this.insert(v);
  }
  near(v, radius = 1) {
    const key = this.key(v.x, v.z),
      out = this.matches;
    out.length = 0;
    for (let i = -128 * radius; i <= 128 * radius; i += 128)
      for (let j = -radius; j <= radius; j++) {
        const cell = this.cells.get(key + i + j);
        if (cell) for (const o of cell) out.push(o);
      }
    return out;
  }
}
const profiles = [
  { name: 'Calm', pace: 0.89, gap: 1.6 },
  { name: 'Normal', pace: 1, gap: 1.25 },
  { name: 'Slow', pace: 0.74, gap: 1.7 },
  { name: 'Impatient', pace: 1.08, gap: 1 },
  { name: 'Learner', pace: 0.82, gap: 1.95 },
];
class StreetLife {
  constructor(model) {
    this.parked = [];
    this.cars = [];
    this.people = [];
    this.phase = 0;
    this.gates = [];
    this.nearGates = [];
    for (const side of [-1, 1])
      for (const z of Highway.exits)
        for (const entry of [true, false]) this.gates.push(new TollArm(side, z, entry));
    const park = (x, z, yaw, car) => this.parked.push({ x, z, yaw, car, parked: true });
    // The first three cars are within walking distance of Sunset Plaza.
    park(7, -4, 0, (model + 1) % 4);
    park(-8, -3, 0, (model + 2) % 4);
    park(10, 14, Math.PI, (model + 3) % 4);
    park(59, 555, Math.PI / 2, 2);
    park(111, 537, -Math.PI / 2, 1);
    let id = 0;
    for (let i = -4; i <= 4; i++) {
      for (let j = -4; j < 4; j++) {
        if (i === 0 && Math.abs(j + 0.5) < 1) continue;
        const side = (i + j) % 2 ? 1 : -1;
        if (Math.abs(i) < 4) {
          const z = (j + 0.5) * 84;
          // Leave the signed bus bays free while keeping the same parked fleet.
          park(
            i * 84 + side * 9,
            i === 0 && Math.abs(z) === 210 ? z + side * 11 : z,
            side > 0 ? 0 : Math.PI,
            id++ % 4,
          );
        }
        if ((i + j) % 2 === 0) park((j + 0.5) * 84, i * 84 - 9, Math.PI / 2, id++ % 4);
      }
      if (Math.abs(i) === 4) continue;
      for (const axis of [0, 1])
        for (const sign of [-1, 1]) {
          for (let k = 0; k < 5; k++) {
            const distance = -345 + ((k * 138 + id * 13 + 7000) % 690);
            const fixed = i * 84 + (axis ? -sign : sign) * 3.6;
            const v = {
              axis,
              sign,
              x: axis ? distance : fixed,
              z: axis ? fixed : distance,
              yaw: axis ? (sign * Math.PI) / 2 : sign === 1 ? 0 : Math.PI,
              car: id++ % 4,
              speed: 0,
              limit: 9 + (id % 5),
              target: 0,
            };
            if (Math.abs(v.x) < 15 && Math.abs(v.z + 15) < 18) continue;
            this.cars.push(v);
          }
        }
    }
    for (const mid of Harbor.lanes)
      for (const sign of [-1, 1]) {
        this.cars.push({
          axis: 0,
          sign,
          x: mid + sign * 3.6,
          z: sign === 1 ? 363 : 490,
          yaw: sign === 1 ? 0 : Math.PI,
          car: sign === 1 ? 1 : 2,
          speed: 9,
          limit: 12,
          target: 12,
        });
      }
    this.parked = this.parked.filter((v) => !onLoop(v.x, v.z, 2));
    for (const { axis, mid } of spans)
      for (let k = 0; k < 4; k++) {
        const dir = k % 2 ? 1 : -1;
        const v = {
          loop: { x: axis ? mid : 0, z: axis ? 0 : mid, dir },
          angle: ((k + 0.5) * Math.PI) / 2,
          speed: 8,
          limit: 10 + (k % 3),
          target: 10,
          car: k,
        };
        loopPose(v);
        this.cars.push(v);
      }
    for (const mid of [-392, 392])
      for (const r of [3.6, 8.6, 13.6])
        for (let k = 0; k < 6; k++) {
          const v = {
            highway: { mid, r },
            home: r,
            travel: ((k + 0.23) * (624 + Math.PI * r)) / 3 + r * 8,
            axis: 0,
            speed: 18,
            limit: Math.min(33, 31 - (r - 3.6) * 0.55 + ((k % 3) - 1) * 5),
            target: 18,
            car: (k + Math.floor(r)) % 4,
          };
          if (r === 13.6 && k % 2 === 0) v.off = Highway.exits[k / 2];
          Highway.pose(v);
          this.cars.push(v);
        }
    for (const side of [-1, 1])
      for (const z of Highway.exits) {
        const v = {
          x: side * 329,
          z: z - side * 3.6,
          axis: 1,
          sign: side,
          yaw: (side * Math.PI) / 2,
          car: this.cars.length % 4,
          speed: 10,
          target: 10,
          limit: 12,
        };
        if (!this.cars.some((o) => Math.hypot(v.x - o.x, v.z - o.z) < 9)) this.cars.push(v);
      }
    this.cars.forEach((v, i) => {
      v.route = i;
      v.bodyType = i % 23 === 7 ? 'bus' : i % 9 === 3 ? 'van' : 'car';
      v.acceleration =
        v.bodyType === 'bus' ? 1.8 : v.bodyType === 'van' ? 2.6 : 3.1 + (i % 5) * 0.22;
      v.reaction = 0.12 + (i % 5) * 0.055;
      v.restart = 0;
      v.braking = false;
      if (v.bodyType === 'bus') v.limit *= 0.83;
      else if (v.bodyType === 'van') v.limit *= 0.93;
    });
    for (let i = -4; i < 4; i++)
      for (let j = -4; j < 4; j++)
        for (let k = 0; k < 4; k++) {
          const p = {
            cx: (i + 0.5) * 84,
            cz: (j + 0.5) * 84,
            dist: k * 56 + ((id * 17) % 50),
            stride: 0,
            tint: id++ % 6,
            pace: 1.1 + (id % 5) * 0.16,
            sign: id % 3 ? 1 : -1,
          };
          this.place(p, p.dist);
          this.people.push(p);
        }
    for (const node of Signals.nodes) {
      const side = id % 2 ? 1 : -1;
      this.people.push({
        node,
        x: node.x + side * 13.3,
        z: node.z + 13.3,
        axis: 0,
        tint: id++ % 6,
        stride: 0,
        yaw: (-side * Math.PI) / 2,
        crossing: false,
      });
    }
    this.crossing = [];
    this.rescues = [];
    this.priority = new Map();
    this.recovering = [];
    this.admissions = 0;
    this.activity = new CityActivity(this);
    this.trafficPolice = new TrafficPolice(this);
  }
  // Keep the route and the foot position intact while a pedestrian is down.
  dispatch(g, p) {
    const unit = new Ambulance(g, p);
    if (unit.remaining != null) {
      this.rescues.push(unit);
      this.activity?.witness(g, unit);
      p.fall.retry = 0;
    } else if (p.fall.attempts < 6) {
      p.fall.attempts++;
      p.fall.retry = g.t + 0.65;
    } else {
      p.fall.retry = 0;
      p.fall.waiting = false;
    }
  }
  pedestrianContact(car, x, z, yaw) {
    const bumper = { x, z, yaw, lower: car.lower, bodyType: car.bodyType };
    for (const p of this.people) {
      if (p.hidden) continue;
      // Leave enough room for the walker to resume past the stopped bumper.
      if (Math.abs(p.x - x) > 4 || Math.abs(p.z - z) > 4 || !insideVehicle(bumper, p.x, p.z, 0.64))
        continue;
      const old = (p.x - car.x) ** 2 + (p.z - car.z) ** 2;
      if ((p.x - x) ** 2 + (p.z - z) ** 2 >= old) continue;
      if (!p.fall && car.speed > 1.1 && car.t >= (p.recoverUntil || 0)) {
        const motion = yaw + (car.reverse ? Math.PI : 0);
        const side = relativeTo(bumper, p.x, p.z).right * (car.reverse ? -1 : 1) < 0 ? -1 : 1;
        let angle = motion;
        for (const turn of [0.82, -0.82, 0, 1.45, -1.45]) {
          const a = motion + side * turn;
          const tx = p.x + 1.95 * Math.sin(a),
            tz = p.z + 1.95 * Math.cos(a);
          if (District.solid(tx, tz, 0.28, car.lower) || this.occupied(tx, tz, 0.4)) continue;
          angle = a;
          break;
        }
        p.routine = null;
        p.parcel = false;
        p.idle = false;
        p.fall = {
          age: 0,
          duration: Math.max(0.35, 0.67 - car.speed * 0.013),
          yaw: angle + Math.PI,
          waiting: true,
          attempts: 0,
          x: p.x + 1.24 * Math.sin(angle),
          z: p.z + 1.24 * Math.cos(angle),
        };
        car.patrol.beginPursuit(car, 'Pedestrian collision');
        this.dispatch(car, p);
        car.emit('ambulance');
      }
      return true;
    }
    return false;
  }
  crosswalks(g, dt) {
    this.crossing.length = 0;
    // Refill the sidewalk population out of view after a hospital stay.
    for (let i = this.recovering.length - 1; i >= 0; i--) {
      const { p, ready } = this.recovering[i];
      if (g.t < ready || Math.hypot(g.x - p.x, g.z - p.z) < 85) continue;
      if (p.node) {
        p[p.axis ? 'z' : 'x'] = p.node[p.axis ? 'z' : 'x'] + 13.3 * (p.sign || 1);
        p.crossing = false;
      }
      if (this.occupied(p.x, p.z, 0.5)) continue;
      p.stride = 0;
      this.people.push(p);
      this.recovering.splice(i, 1);
    }
    for (const p of this.people) {
      if (p.fall) {
        if (p.fall.retry && g.t >= p.fall.retry) this.dispatch(g, p);
        p.fall.age += dt;
        if (p.fall.waiting) p.fall.age = Math.min(p.fall.age, p.fall.duration + 0.9);
        if (p.fall.age < p.fall.duration + 2.1) {
          this.crossing.push(p, p.fall);
          continue;
        }
        p.fall = null;
        p.recoverUntil = g.t + 1.5;
        p.stride = 0;
      }
      if (!p.node) continue;
      const { node, axis } = p,
        key = axis ? 'z' : 'x',
        fixed = axis ? 'x' : 'z';
      if (!p.crossing) {
        if (this.priority.has(Signals.key(node.x, node.z))) continue;
        const controlled = this.trafficPolice?.controls(node.x, node.z);
        if (controlled && !this.trafficPolice.crossingWindow(node.x, node.z, g.t)) continue;
        // An officer's designated all-red window is an alternative to the regular cycle.
        const age = Signals.age(g.t, axis, node.x, node.z);
        if (!controlled && (age < 9 || age >= 10)) continue;
        const inWay = (v) => Math.abs(v[fixed] - p[fixed]) < 3 && Math.abs(v[key] - node[key]) < 14;
        if (
          inWay(g) ||
          this.grid.near(node, 2).some(inWay) ||
          this.parkGrid.near(node, 2).some(inWay)
        )
          continue;
        p.sign = Math.sign(node[key] - p[key]);
        p.crossing = true;
        p.yaw = axis ? (p.sign > 0 ? 0 : Math.PI) : (p.sign * Math.PI) / 2;
      }
      const end = node[key] + 13.3 * p.sign;
      const step = Math.min(Math.abs(end - p[key]), 2.72 * dt);
      const old = p[key];
      p[key] += step * p.sign;
      const close = (v) =>
        Math.abs(v.x - p.x) < 4 && Math.abs(v.z - p.z) < 4 && insideVehicle(v, p.x, p.z, 0.58);
      if (close(g) || this.grid.near(p).some(close) || this.parkGrid.near(p).some(close)) {
        p[key] = old;
        p.waitSince ??= g.t;
        // A car can stop across the zebra crossing and yield indefinitely to
        // the very pedestrian it blocks. Retrace a checked step to the curb.
        if (!p.retreat && g.t - p.waitSince >= 1.25) {
          p[key] = old - step * p.sign;
          if (
            !close(g) &&
            !this.parkGrid.near(p).some(close) &&
            !this.grid.near(p).some(close) &&
            !this.rescues.some(close) &&
            !this.trafficPolice?.occupied(p.x, p.z, 0.5, false)
          ) {
            p.sign = -p.sign;
            p.yaw = axis ? (p.sign > 0 ? 0 : Math.PI) : (p.sign * Math.PI) / 2;
            p.retreat = true;
            p.waitSince = null;
          }
          p[key] = old;
        }
      } else {
        p.waitSince = null;
        p.stride += step * 4.7;
      }
      if (Math.abs(end - p[key]) < 0.001) {
        p.axis = 1 - axis;
        p.crossing = false;
        p.stride = 0;
        p.retreat = false;
        p.waitSince = null;
      } else this.crossing.push(p);
    }
  }
  place(p, d) {
    const edge = Math.floor(d / 56),
      s = (d % 56) - 28;
    p.x = p.cx + [s, 28, -s, -28][edge];
    p.z = p.cz + [-28, s, 28, -s][edge];
    p.yaw = ((1 - edge) * Math.PI) / 2 + (p.sign < 0 ? Math.PI : 0);
  }
  occupied(x, z, r, lower = false) {
    if (this.trafficPolice?.occupied(x, z, r, lower)) return true;
    return (
      this.parked.some((v) => insideVehicle(v, x, z, r, lower)) ||
      this.cars.some((v) => insideVehicle(v, x, z, r, lower)) ||
      this.rescues.some(
        (v) =>
          insideVehicle(v, x, z, r, lower) ||
          (v.medic && Math.hypot(v.medic.x - x, v.medic.z - z) < r + 0.33) ||
          (v.partner && Math.hypot(v.partner.x - x, v.partner.z - z) < r + 0.33) ||
          (v.cot && Math.hypot(v.cot.x - x, v.cot.z - z) < r + 1.1),
      )
    );
  }
  update(g, dt) {
    const walker = g.onFoot ? g.walker : null;
    this.activity?.tick(g, dt);
    this.nearGates.length = 0;
    for (const v of this.cars) if (Math.abs(Math.abs(v.x) - 356) < 14) this.nearGates.push(v);
    for (const gate of this.gates) gate.update(g, this.nearGates, dt);
    Signals.prioritize(this, g.t);
    this.trafficPolice?.tick(g, dt);
    const controls = this.trafficPolice?.units || [];
    // One moving and one stationary index. Rebuild after pull-outs and police
    // moves, then move each car in the index as soon as its step is accepted.
    const grid = (this.grid ??= new TrafficGrid()),
      parkGrid = (this.parkGrid ??= new TrafficGrid());
    grid.build(this.cars);
    parkGrid.build(this.parked);
    this.crosswalks(g, dt);
    for (const p of this.people)
      if (p.routine && !p.hidden && !p.fall && CityDetails.surface(p.x, p.z) === 'road')
        this.crossing.push(p);
    for (let i = this.rescues.length - 1; i >= 0; i--) {
      const v = this.rescues[i];
      if (!v.update(g, dt)) {
        this.rescues.splice(i, 1);
        continue;
      }
      CityLife.secure(g, v, dt);
      if (v.medic) this.crossing.push(v.medic);
      if (v.partner) this.crossing.push(v.partner);
      if (v.cot) this.crossing.push(v.cot);
    }
    if (this.phase++ % 5 === 0) {
      for (const v of this.cars) if (v.highway) Highway.plan(v, this.cars, g, this.parked);
      trafficPriority(this.cars, this.trafficPolice, g.t);
      // Opposing traffic shares a green phase. Allow time for the junction to clear.
      for (const v of this.cars) {
        if (this.rescues.length || v.yielding) giveWay(v, this.rescues);
        const signal =
          !v.arc &&
          !v.highway &&
          Signals.approach(v.x - (v.shiftX || 0), v.z - (v.shiftZ || 0), v.axis, v.sign, g.t, this);
        const sn = Math.sin(v.yaw),
          cs = Math.cos(v.yaw);
        let gap = Math.min(
          v.yieldAt,
          signal && signal.color !== 'green'
            ? signal.distance - (v.bodyType === 'bus' ? 2.5 : 1)
            : 100,
        );
        const check = (o, width, length) => {
          const dx = o.x - v.x,
            dz = o.z - v.z;
          if (Math.abs(dx) > 22 || Math.abs(dz) > 22 || separated(v, o)) return;
          const ahead = dx * sn + dz * cs;
          if (ahead > 0 && ahead < gap + length && Math.abs(dx * cs - dz * sn) < width)
            gap = ahead - length;
        };
        check(g, 2.55, 5.3);
        for (const b of this.trafficPolice.barriers) check(b, 2.8, 4.35);
        if (signal && this.trafficPolice.incidents.size)
          gap = Math.min(gap, this.trafficPolice.entryGap(g, v, signal));
        for (const control of controls) {
          if (control.vehicle !== false) check(control, 2.5, 5.5);
          if (control.officer && control.phase !== 'patrol') check(control.officer, 1.85, 4);
        }
        for (const v2 of this.rescues) check(v2, 2.65, 6.3);
        for (const unit of g.patrol?.units || [])
          if (unit.officer) {
            check(unit, 2.55, 5.3);
            check(unit.officer, 1.7, 4);
          }
        if (walker) check(walker, 1.7, 4);
        for (const p of this.crossing) {
          if (Math.abs(p.x - v.x) > 26 || Math.abs(p.z - v.z) > 26) continue;
          // Look along the actual turning arc so a green turn still yields.
          for (let i = 0; i < 24; i += 2) {
            const dx = v.preview[i] - p.x,
              dz = v.preview[i + 1] - p.z;
            const forecast =
              p.crossing && !p.fall ? p.sign * Math.min(5, (2.72 * i) / Math.max(5, v.speed)) : 0;
            if (Math.abs(p.axis ? dx : dz) < 2.3 && Math.abs((p.axis ? dz : dx) - forecast) < 3.2) {
              gap = Math.min(gap, i - 5);
              break;
            }
          }
        }
        for (const other of grid.near(v, 2))
          if (v !== other && v.axis === other.axis && v.sign === other.sign)
            check(
              other,
              2.45,
              5.7 +
                (v.bodyType === 'bus' ? 1.65 : 0) +
                (other.bodyType === 'bus' ? 1.65 : other.bodyType === 'van' ? 0.55 : 0),
            );
        for (const other of parkGrid.near(v, 2)) check(other, 2.6, 5.4);
        const impatient =
          g.cityLife?.enabled &&
          v.highway &&
          !v.change &&
          !v.service &&
          v.route % 7 === 2 &&
          (g.t + v.route) % 75 < 10 &&
          gap >= 95 &&
          Math.abs(v.z) < 190;
        let cap = v.highway
          ? Math.min(impatient ? 35 : v.limit, 9 + Math.max(0, 307 - Math.abs(v.z)) * 0.5)
          : v.limit;
        if (v.highway && v.off != null && v.highway.mid * v.sign < 0) {
          const toExit = (v.off - v.z) * v.sign;
          if (toExit > 0) cap = Math.min(cap, 7 + Math.max(0, toExit - 12) * 0.36);
        }
        if (!v.highway && Highway.connector(v))
          cap = Math.min(cap, 4 + Math.abs(Math.abs(v.x) - 361) * 0.3);
        v.gap = Math.max(0, gap);
        // Comfortable braking toward a queue, with a firm geometric safety cap below.
        v.target = Math.min(
          v.policeOffset ? 4.5 : Infinity,
          v.emergencyCap ?? Infinity,
          v.arc ? (v.bodyType === 'bus' ? 5.5 : 7.5) : cap,
          Math.sqrt((impatient ? 13 : 8.5) * v.gap),
          v.gap * 1.3,
          v.activityCap ?? Infinity,
        );
        if (g.world) {
          const profile = profiles[v.route % profiles.length],
            wet = g.climate ? g.climate.wet > 0.15 : g.settings.rain;
          const hour = g.cityClock?.hour ?? 12,
            rush =
              g.world.clock === 'Cycle' && ((hour >= 7 && hour < 9) || (hour >= 16 && hour < 19));
          const limit =
            Math.min(impatient ? 35 : v.highway ? 33 : 22, cap * profile.pace) *
            (wet ? 0.84 : 1) *
            (rush ? 0.86 : 1);
          v.target = Math.min(v.target, limit, v.gap / (profile.gap + (wet ? 0.35 : 0)));
        }
        CityLife.limit(g, v);
        const event = LivingCity.localEvent(g, v.x, v.z);
        if (event?.label === 'Busy district' || event?.label === 'Road works')
          v.target = Math.min(v.target, 7);
        const horn =
          g.hornAt != null && g.t - g.hornAt < 1.3 && Math.hypot(v.x - g.x, v.z - g.z) < 16;
        if (horn && v.gap < 9) v.target = Math.min(v.target, Math.max(0, v.gap * 0.8));
        const planned = !v.arc && !v.highway ? trafficTurn(v, 16) : null;
        v.turnSignal =
          v.exitYaw != null
            ? v.exitIndicator
            : v.policeOffset
              ? Math.sign(v.policeOffset)
              : v.activitySignal || v.shoulder
                ? Math.sign(v.activitySignal || v.shoulder)
                : v.change
                  ? Math.sign(v.change.to - v.change.from)
                  : v.arc?.dir || planned?.dir || 0;
      }
    }

    for (const v of this.cars) {
      if (g.tank) {
        const urgent =
          v.fuelWait != null || v.fuelSide || v.seekPump || v.fuelTank?.l < v.fuelSpec?.[0] * 0.16;
        if (urgent || (g.settings.fuel && (this.phase + v.route) % 6 === 0))
          Fuel.traffic(g, v, urgent ? dt : dt * 6);
      }
      v.target = Math.min(
        v.target,
        v.fuelLimit ?? Infinity,
        v.activityCap ?? Infinity,
        v.trafficFault ? 0 : Infinity,
        v.policeCapUntil > g.t ? v.policeCap : Infinity,
      );
      const previous = v.speed;
      if (v.target < 0.1) {
        v.restart = v.reaction || 0.2;
      } else if (previous < 0.1 && v.restart > 0) v.restart = Math.max(0, v.restart - dt);
      if (v.flagged) v.speed = Math.max(0, Math.min(v.target, v.speed - v.decel * dt));
      else if (v.restart > 0 && previous < 0.1) v.speed = 0;
      else
        v.speed += Math.max(-7.5 * dt, Math.min((v.acceleration || 3.7) * dt, v.target - v.speed));
      // Stop before the reserved gap even when the lead vehicle suddenly halts.
      if (Number.isFinite(v.gap)) v.speed = Math.min(v.speed, Math.sqrt(14 * v.gap));
      if (v.speed < 0.025) v.speed = 0;
      v.braking = v.speed < previous - 0.025 || v.speed < 0.1;
      v.indicator =
        Math.floor(g.t * 3) % 2 ? (v.trafficFault === 'fuel' ? 2 : v.turnSignal || 0) : 0;
      if (v.axis === 1 && Math.abs(Math.abs(v.x) - 356) < 14) {
        for (const gate of this.gates) {
          if (gate.broken || v.sign !== gate.side * gate.lane || !gate.aligned(v)) continue;
          const d = gate.distance(v);
          if (d < 2 || d > 14 || (gate.owner === v && gate.paid && gate.open > 0.93)) continue;
          let space = d - 3.9;
          if (gate.entry) {
            const gapTo = (lead) => {
              if (lead === v || !gate.aligned(lead) || Math.abs(lead.z - v.z) > 3.4) return;
              const ahead = (lead.x - v.x) * v.sign;
              if (ahead > 0 && ahead < 15) {
                const half = (u) =>
                  u.bodyType === 'bus' ? 3.7 : u.bodyType === 'van' ? 2.6 : 2.05;
                space = Math.min(space, ahead - half(lead) - half(v) - 1.65);
              }
            };
            gapTo(g);
            for (const lead of this.nearGates) gapTo(lead);
          }
          v.speed = Math.min(v.speed, Math.sqrt(12 * Math.max(0, space)));
          if (space < 1) v.braking = true;
        }
      }
      const shifting =
        (v.shoulder || v.serviceShoulder || v.fuelSide || v.policeOffset || v.pull) && !v.flagged;
      if (!v.speed && !shifting) continue;
      const {
        x,
        z,
        yaw,
        axis,
        sign,
        angle,
        arc,
        turns,
        travel,
        highway,
        change,
        off,
        limit,
        home,
      } = v;
      const { shiftX, shiftZ, pull } = v;
      if (shifting) {
        v.x -= shiftX || 0;
        v.z -= shiftZ || 0;
      }
      if (v.speed) advanceTraffic(v, v.speed * dt);
      if (shifting) yieldOffset(v, dt, g.t);
      const sn = Math.sin(v.yaw),
        cs = Math.cos(v.yaw);
      const candidates = grid.near(v);
      const blocked =
        (this.trafficPolice.barriers.length &&
          this.trafficPolice.barriers.some((b) => insideVehicle(v, b.x, b.z, 0.95))) ||
        (shifting &&
          (District.solid(v.x, v.z, 1.3, below(v)) ||
            this.parked.some((o) => insideVehicle(o, v.x, v.z, 1.5)) ||
            candidates.some(
              (o) =>
                o !== v &&
                Math.abs(o.x - v.x) < 4.5 &&
                Math.abs(o.z - v.z) < 4.5 &&
                insideVehicle(o, v.x, v.z, 1.3, below(v)),
            ))) ||
        controls.some(
          (control) =>
            (control.vehicle !== false &&
              Math.abs(control.x - v.x) < 8 &&
              Math.abs(control.z - v.z) < 8 &&
              vehiclesOverlap(control, v)) ||
            (control.officer &&
              Math.abs(control.officer.x - v.x) < 5 &&
              Math.abs(control.officer.z - v.z) < 5 &&
              insideVehicle(v, control.officer.x, control.officer.z, 0.5)),
        ) ||
        insideVehicle(v, g.x, g.z, 1.12, g.lower) ||
        (walker && insideVehicle(v, walker.x, walker.z, 0.48, walker.lower)) ||
        this.rescues.some((unit) => insideVehicle(unit, v.x, v.z, 1.75, below(v))) ||
        (!v.highway &&
          this.crossing.some(
            (p) =>
              Math.abs(v.x - p.x) < 4 && Math.abs(v.z - p.z) < 4 && insideVehicle(v, p.x, p.z, 0.7),
          )) ||
        candidates.some((o) => {
          if (o === v || Math.abs(o.x - v.x) > 8 || Math.abs(o.z - v.z) > 8) return false;
          const dx = o.x - v.x,
            dz = o.z - v.z;
          if (
            v.bodyType === 'bus' ||
            v.bodyType === 'van' ||
            o.bodyType === 'bus' ||
            o.bodyType === 'van'
          ) {
            if (!vehiclesOverlap(v, o)) return false;
            const previous = { x, z, yaw, lower: below(v), bodyType: v.bodyType };
            return (
              !vehiclesOverlap(previous, o) ||
              dx * dx + dz * dz < (o.x - x) ** 2 + (o.z - z) ** 2 + 0.00001
            );
          }
          return (
            Math.abs(dx) < 4.3 &&
            Math.abs(dz) < 4.3 &&
            dx * dx + dz * dz < 13 &&
            dx * sn + dz * cs >= 0 &&
            !separated(v, o)
          );
        });
      // A bus alongside can reject a simultaneous forward and sideways step.
      // Keep the current lateral position briefly and retry forward travel
      // through the same collision checks before attempting the merge again.
      if (
        blocked &&
        v.policeOffset === 0 &&
        pull &&
        v.speed > 0 &&
        v.gap > 1 &&
        !v.arc &&
        !v.loop &&
        Math.abs(v.pull) < Math.abs(pull) &&
        !v.shoulder &&
        !v.serviceShoulder
      )
        v.holdOffsetUntil = g.t + 0.85;
      if (blocked) {
        Object.assign(v, {
          x,
          z,
          yaw,
          axis,
          sign,
          angle,
          arc,
          turns,
          travel,
          highway,
          change,
          off,
          limit,
          home,
          shiftX,
          shiftZ,
          pull,
        });
        v.speed = 0;
        v.braking = true;
      }
      if (!blocked && v.exitYaw != null && !v.pull) {
        delete v.exitYaw;
        delete v.exitIndicator;
      }
      grid.move(v);
    }
    for (const p of this.people) {
      if (p.node || p.fall || p.routine || p.hidden) continue;
      let step = dt;
      if (g.world) {
        if (Math.abs(p.x - g.x) > 150 || Math.abs(p.z - g.z) > 150) {
          p.pending = (p.pending || 0) + dt;
          if (p.pending < 0.1) continue;
        }
        step = Math.max(dt, p.pending || 0) * (g.settings.rain ? 1.18 : 1);
        p.pending = 0;
      }
      const n = (p.dist + p.pace * step * p.sign + 224) % 224;
      this.place(p, n);
      if (
        insideVehicle(g, p.x, p.z, 0.44) ||
        this.parked.some((v) => insideVehicle(v, p.x, p.z, 0.44))
      ) {
        this.place(p, p.dist);
        p.sign *= -1;
      } else {
        p.dist = n;
        p.stride += step * p.pace * 4.7;
      }
    }
  }
}

class Cruise extends Chase {
  constructor(car, emit, visual) {
    super(0, car, false, 45, emit);
    Object.assign(this, {
      roam: true,
      x: 0,
      z: -15,
      yaw: 0,
      cam: 0,
      steerTime: 0,
      collisionAt: -1,
      goal: Infinity,
      objects: [],
      bodyType: 'car',
      yawRate: 0,
      tyreMarks: [],
      markAt: 0,
      surface: 'road',
      environment: 'city',
      nearTraffic: 0,
      ambientAt: 0,
    });
    this.life = new StreetLife(car);
    if (visual) LivingCity.density(this.life, visual);
    this.patrol = new Patrol();
    this.patrol.record(this);
  }
  solidAt(x, z, r, lower) {
    if (this.world && z > 610 - r) return North.solid(x, z, r);
    return District.solid(x, z, r, lower);
  }
  get walker() {
    const s = Math.sin(this.yaw),
      c = Math.cos(this.yaw);
    return {
      lower: this.walkLower ?? this.lower,
      x: this.x + 2 * (this.footX * c - this.footY * s),
      z: this.z - 2 * (this.footX * s + this.footY * c),
    };
  }
  get hailTarget() {
    if (this.driver !== 'out') return null;
    if (this.flagged) return this.flagged;
    const p = this.walker;
    let best = null,
      score = Infinity;
    for (const v of this.life.cars) {
      if (this.duty?.units.has(v)) continue;
      if (
        this.cityLife?.enabled &&
        !v.service &&
        v.bodyType === 'car' &&
        !v.highway &&
        !v.loop &&
        v.route % 20 <= 4
      )
        continue;
      const dx = v.x - p.x,
        dz = v.z - p.z,
        d = Math.hypot(dx, dz);
      if (d > 35 || separated(v, p)) continue;
      const ahead = dx * Math.sin(this.cam) + dz * Math.cos(this.cam);
      const lane = relativeTo(v, p.x, p.z);
      // Prefer approaching vehicles on the visible stretch of road.
      const cost = d + (ahead < -3 ? 12 : 0) + (lane.front < 0 ? 6 : 0) + (v.speed < 0.5 ? 4 : 0);
      if (cost < score) {
        let clear = true;
        for (let t = 1; t < d; t += 1.5) {
          if (District.solid(p.x + (dx * t) / d, p.z + (dz * t) / d, 0.1)) {
            clear = false;
            break;
          }
        }
        if (clear) {
          score = cost;
          best = v;
        }
      }
    }
    return best;
  }
  releaseTraffic() {
    if (this.flagged) this.flagged.flagged = false;
    this.flagged = null;
  }
  hail() {
    if (this.driver !== 'out') return false;
    if (this.flagged) {
      this.releaseTraffic();
      return true;
    }
    const car = this.hailTarget;
    if (!car) return false;
    this.flagged = car;
    car.flagged = true;
    this.holdUntil = this.t + 30;
    const p = this.walker,
      q = relativeTo(car, p.x, p.z);
    car.decel = Math.max(7, car.speed ** 2 / (2 * Math.max(1, Math.min(9, q.front - 1))));
    return true;
  }

  get nearby() {
    if (this.driver !== 'out') return null;
    const { x, z } = this.walker;
    let best = null,
      score = Infinity;
    const test = (v) => {
      if (Math.abs(v.x - x) > 3 || Math.abs(v.z - z) > 3 || separated(v, this.walker)) return;
      const q = relativeTo(v, x, z);
      const d = Math.hypot(q.right, q.front);
      if (Math.abs(q.front) < 1.82 && Math.abs(q.right) >= 1.15 && d < 2.95 && d < score) {
        best = v;
        score = d;
      }
    };
    if (this.flagged?.speed === 0) {
      test(this.flagged);
      if (best) return best;
    }
    test(this);
    for (const car of this.life.parked) test(car);
    return best;
  }
  get nearCar() {
    return !!this.nearby;
  }
  get canExit() {
    return this.stopped && !this.changing && (this.seated || this.nearCar);
  }

  get speedLimit() {
    return Math.abs(this.x) >= 375 ? 120 : 80;
  }
  get tollGate() {
    if (!this.seated || Math.abs(Math.abs(this.x) - 356) > 14) return null;
    return this.life.gates.find(
      (a) => a.entry && a.owner === this && !a.broken && a.distance(this) >= 2,
    );
  }
  payToll() {
    return this.tollGate?.showPass(this) ?? false;
  }
  tollClear(x, z) {
    if (Math.abs(Math.abs(this.x) - 356) > 5) return true;
    const gate = this.life.gates.find((a) => Math.abs(a.x - x) < 6 && a.aligned({ z }));
    if (!gate || gate.broken || (gate.open > 0.93 && gate.owner === this && gate.paid)) return true;
    const before = Math.abs(this.x - gate.x),
      after = Math.abs(x - gate.x);
    if (after >= before || after > 2.6 || before < 0.5) return true;
    if (this.speed < 9 || this.stopping || gate.paid || gate.open > 0.93) return false;
    gate.broken = 12;
    gate.release();
    gate.open = 0;
    this.speed *= 0.68;
    this.patrol.lastOffense = this.t; // Trip scoring only.
    this.emit('barrier');
    return true;
  }
  get neighborhood() {
    if (Math.hypot(this.x - hospital.x, this.z - hospital.z) < 18) return 'Sunset Hospital';
    if (Math.abs(this.x) > 348 && Math.abs(this.x) < 375) return 'Toll Plaza';
    if (Math.abs(this.x) > 348) return this.x > 0 ? 'East Highway' : 'West Highway';
    const b = roadSpan(this.x, this.z);
    if (b) return this.lower ? 'Under ' + b.name : b.name;
    if (onLoop(this.x, this.z)) return 'City Loop';
    if (this.world && this.z > 610)
      return this.z > 782
        ? 'Beacon Airfield'
        : this.x > 180
          ? 'Shell Beach'
          : this.x < 55
            ? 'Pine Reserve'
            : 'North Beacon';
    if (this.z >= 504) return 'Beacon Island';
    if (this.z > 348) return this.x > 84 ? 'Azure Bridge' : 'Sunset Bridge';
    if (Math.max(Math.abs(this.x), Math.abs(this.z)) > 305) return 'Harbor Drive';
    if (Math.max(Math.abs(this.x), Math.abs(this.z)) < 44) return 'Sunset Plaza';
    return Math.abs(this.z) > Math.abs(this.x)
      ? this.z > 0
        ? 'North Heights'
        : 'South Market'
      : this.x > 0
        ? 'East Point'
        : 'West End';
  }
  turn(dir) {
    if (this.seated) {
      this.steerTime = 0.32;
      this.tap = Math.sign(dir);
    }
  }
  activate() {
    return false;
  }
  shift() {
    if (!super.shift()) return false;
    this.steerTime = 0;
    return true;
  }
  toggleDriver() {
    if (this.seated && this.ignition?.belt) {
      const now = performance.now();
      if (now >= (this.ignition.exitWarningUntil ?? 0)) {
        this.ignition.exitWarningUntil = now + 2200;
        this.ignition.notify('⚠️ Unfasten your seat belt before exiting the vehicle.');
      }
      return false;
    }
    if (!this.canExit) return false;
    let side = 1,
      changed = false;
    if (this.seated) {
      const s = Math.sin(this.yaw),
        c = Math.cos(this.yaw);
      const clear = (d) => {
        const x = this.x + d * 1.7 * c,
          z = this.z - d * 1.7 * s;
        return !this.solidAt(x, z, 0.3, this.lower) && !this.life.occupied(x, z, 0.35, this.lower);
      };
      if (!clear(1)) {
        if (!clear(-1)) {
          this.emit('blocked');
          return false;
        }
        side = -1;
      }
    } else {
      const next = this.nearby;
      if (!next) return false;
      if (next !== this) {
        changed = true;
        const at = this.walker,
          local = relativeTo(next, at.x, at.z);
        const old = {
          cityVehicle: this.cityVehicle,
          lower: this.lower,
          x: this.x,
          z: this.z,
          yaw: this.yaw,
          car: this.car,
          bodyType: this.bodyType,
          cosmeticDamage: this.cosmeticDamage,
          paint: this.paint,
          parked: true,
        };
        if (next === this.flagged) {
          const i = this.life.cars.indexOf(next);
          if (i < 0 || next.speed !== 0) return false;
          this.life.cars.splice(i, 1);
          this.life.parked.push(old);
        } else this.life.parked[this.life.parked.indexOf(next)] = old;
        if (this.cityLife) {
          const a = this.cityLife;
          old.cityVehicle = this.cityVehicle ?? {};
          Object.assign(old.cityVehicle, { flat: a.flat, hot: a.hot, windowOpen: this.windowOpen });
          this.cityVehicle = next.cityVehicle ?? {};
          a.flat = !!this.cityVehicle.flat;
          a.hot = !!this.cityVehicle.hot;
          this.windowOpen = !!this.cityVehicle.windowOpen;
        }
        this.lower = below(next);
        this.x = next.x;
        this.z = next.z;
        this.yaw = next.yaw;
        this.car = next.car;
        this.bodyType = next.bodyType || 'car';
        this.cosmeticDamage = next.cosmeticDamage || 0;
        this.paint = next.paint;
        this.yawRate = 0;
        if (this.tank) Fuel.swap(this, old, next);
        this.footX = local.right / 2;
        this.footY = -local.front / 2;
      }
    }
    this.releaseTraffic();
    if (!super.toggleDriver()) return false;
    if (this.ignition) Ignition.door(this, changed);
    if (changed && this.tank) Trips.snapshot(this);
    this.steerTime = this.steer = 0;
    this.cam = this.yaw;
    if (this.driver === 'exit') {
      this.walkLower = this.lower;
      this.side = side;
      this.footX = 0.85 * side;
      this.facing = side;
    }
    return true;
  }
  walk(dt) {
    if (this.driver === 'approach') {
      // Approach the selected door rather than walking through the bumper.
      const dx = 0.85 * this.side - this.footX,
        dy = -this.footY,
        d = Math.hypot(dx, dy);
      if (d < 0.01) {
        this.driver = 'enter';
        this.walking = false;
        return;
      }
      const k = Math.min(1, (dt * 2.6) / d);
      this.footX += dx * k;
      this.footY += dy * k;
      this.stride += d * k * 9;
      this.walking = true;
      return;
    }
    const x = this.footX,
      y = this.footY;
    const step =
      (dt * (this.world?.pace === 'Run' ? 3.15 : 1.85)) /
      Math.max(1, Math.hypot(this.walkX, this.walkY));
    let prev = this.walker;
    const blocked = () => {
      const p = this.walker;
      const lower = lowerAt(p.x, p.z, prev);
      if (
        this.solidAt(p.x, p.z, 0.32, lower) ||
        insideVehicle(this, p.x, p.z, 0.29, lower) ||
        this.life.occupied(p.x, p.z, 0.29, lower) ||
        this.patrol.units.some((v) => v.visible && insideVehicle(v, p.x, p.z, 0.29, lower))
      )
        return true;
      this.walkLower = lower;
      prev = this.walker;
      return false;
    };
    this.footX += step * this.walkX;
    if (blocked()) this.footX = x;
    this.footY += step * this.walkY;
    if (blocked()) this.footY = y;
    const moved = Math.hypot(this.footX - x, this.footY - y);
    this.walking = moved > 0.00001;
    if (this.walking) {
      this.stride += moved * 9;
      if (Math.abs(this.walkX) > 0.08) this.facing = Math.sign(this.walkX);
      this.back = this.walkY < 0 && Math.abs(this.walkY) > Math.abs(this.walkX);
    }
  }

  step(dt) {
    dt = Math.max(0, Math.min(0.05, Number.isFinite(dt) ? dt : 0));
    if (!dt) return;
    if (this.flagged && this.t >= this.holdUntil) this.releaseTraffic();
    if (this.world) OpenWorld.update(this);
    LivingCity.update(this);
    CityLife.tick(this, dt);
    this.life.update(this, dt);
    if (!this.seated) {
      super.step(dt);
      this.patrol.tick(this, dt);
      this.environmentState();
      return;
    }
    const signal = Signals.ahead(this),
      previousSpeed = this.speed;
    this.t += dt;
    globalThis.CityWeather?.tick(this);
    const wetGrip =
      (globalThis.CityWeather?.grip(this) ?? 1) * (this.world ? OpenWorld.grip(this) : 1);
    this.steerTime = Math.max(0, this.steerTime - dt);
    const advanced = Drive.advanced(this);
    const input = Math.max(
        -1,
        Math.min(
          1,
          (this.analogSteer || this.wheel || (this.steerTime ? this.tap : 0)) *
            (this.steeringSensitivity || 1),
        ),
      ),
      weight =
        this.bodyType === 'bus' ? 1.65 : this.bodyType === 'van' ? 1.3 : this.handling.weight;
    this.steer +=
      (input - this.steer) *
      (1 - Math.exp((-dt * (advanced && Drive.installed(this, 6) ? 9.9 : 9)) / weight));
    let limit = this.reverse
      ? 8
      : this.bodyType === 'bus'
        ? 25
        : this.bodyType === 'van'
          ? 31
          : [39, 36, 34, 42][this.car];
    if (advanced) {
      limit = Drive.prepare(this, dt, limit);
      if (this.stopping || this.handbrake)
        this.speed = Math.max(
          0,
          this.speed -
            (this.stopping
              ? (this.handling.braking * this.brakeFactor * wetGrip) / Math.sqrt(weight)
              : 5.3 * wetGrip) *
              dt,
        );
      else if (this.throttle && !this.trip?.empty && this.speed < limit) {
        const cap = this.cruise && !this.gas ? Math.min(this.cruise, limit) : limit;
        this.speed = Math.min(
          cap,
          this.speed +
            (this.reverse ? 5 : (this.handling.acceleration * 0.8 * this.pull) / weight) *
              (1 - (0.27 * this.speed) / limit) *
              dt *
              (this.tx?.torque ?? 1),
        );
      } else
        this.speed = Math.max(
          0,
          this.speed - (this.reverse ? 7 : 1.6 + this.speed * this.speed * 0.0021) * dt,
        );
    } else if (this.stopping)
      this.speed = Math.max(
        0,
        this.speed - ((this.handling.braking * wetGrip) / Math.sqrt(weight)) * dt,
      );
    else if (this.gas && !this.trip?.empty)
      this.speed = Math.min(
        limit,
        this.tx?.limit ?? Infinity,
        this.speed +
          (this.reverse ? 5 : (this.handling.acceleration * 0.8) / weight) *
            (1 - (0.27 * this.speed) / limit) *
            dt *
            (this.tx?.torque ?? 1),
      );
    else
      this.speed = Math.max(
        0,
        this.speed - (this.reverse ? 7 : 1.6 + this.speed * this.speed * 0.0021) * dt,
      );
    if (this.cityLife.enabled) {
      if (this.cityLife.flat && this.speed > 8) this.speed = Math.max(8, this.speed - 12 * dt);
      if (this.cityLife.hot || (CityLife.held(this) && !this.patrol.active))
        this.speed = Math.max(0, this.speed - 4 * dt);
      if (
        this.cityLife.rail &&
        Math.abs(this.z - 546) < 14 &&
        (106 - this.x) * Math.sin(this.yaw) * (this.reverse ? -1 : 1) > 0
      )
        this.speed = Math.min(this.speed, Math.sqrt(13 * Math.max(0, Math.abs(this.x - 106) - 6)));
    }
    if (this.speed < 0.045 && !this.gas) this.speed = 0;
    // Coasting into the toll lane brings the car to the payment line.
    if (
      !this.gas &&
      Math.abs(this.x) > 321 &&
      Math.abs(this.x) < 354 &&
      Highway.exit(this.z) &&
      Math.sin(this.yaw) * Math.sign(this.x) * (this.reverse ? -1 : 1) > 0.65
    ) {
      const gate = this.life.gates.find(
        (a) => a.entry && a.side === Math.sign(this.x) && a.aligned(this),
      );
      if (gate && !gate.broken && !gate.paid)
        this.speed = Math.min(this.speed, Math.sqrt(22 * Math.max(0, 352 - Math.abs(this.x))));
    }
    const bay = this.duty?.bay;
    if (bay?.near && bay.open < 0.9 && !this.reverse && !this.patrol.active) {
      const gap = bay.z - this.z - (this.bodyType === 'bus' ? 5 : 3.5);
      this.speed = gap <= 0.05 ? 0 : Math.min(this.speed, Math.sqrt(18 * gap));
    }
    const velocity = this.reverse ? -this.speed : this.speed;
    const lock = 0.57 / (1 + 0.0028 * this.speed * this.speed),
      wheelbase = this.bodyType === 'bus' ? 4.5 : this.bodyType === 'van' ? 3.15 : 2.65;
    const steeringYaw =
      velocity === 0 ? input * 1.55 : (velocity * Math.tan(this.steer * lock)) / wheelbase;
    const desiredYaw = this.world
      ? OpenWorld.turn(this, steeringYaw, wetGrip * (advanced ? this.traction : 1)) *
        (advanced && this.handbrake ? 1.55 : 1)
      : steeringYaw;
    this.yawRate +=
      (desiredYaw - this.yawRate) * (1 - Math.exp((-dt * (velocity === 0 ? 16 : 7.8)) / weight));
    if (
      this.tx?.pos === 'P' ||
      (velocity === 0 && (this.tx?.pos === 'N' || (this.ignition && !Ignition.powered(this))))
    )
      this.yawRate = 0;
    const change = this.yawRate * dt;
    // A small recoverable slip angle gives high-speed steering momentum.
    const slip = Math.min(
      0.095,
      (Math.max(0, this.speed - 15) * Math.abs(this.steer) * 0.003) /
        (this.handling.grip * wetGrip),
    );
    if (advanced)
      this.skid =
        (this.skid || 0) +
        ((this.handbrake && !this.reverse ? Math.min(0.42, this.speed * 0.025) * this.steer : 0) -
          (this.skid || 0)) *
          (1 - Math.exp(-dt * 5));
    const heading =
      this.yaw +
      change * 0.5 -
      (advanced ? this.skid : 0) -
      Math.sign(this.steer) * slip * (this.reverse ? -1 : 1);
    const dx = Math.sin(heading) * velocity * dt,
      dz = Math.cos(heading) * velocity * dt;
    const x = this.x + dx,
      z = this.z + dz,
      lower = lowerAt(x, z, this);
    const nose = this.bodyType === 'bus' ? 2.55 : this.bodyType === 'van' ? 1.48 : 0;
    const noseX = Math.sin(this.yaw + change) * nose,
      noseZ = Math.cos(this.yaw + change) * nose;
    const wall = (a, b) =>
      this.solidAt(a, b, 1.65, lower) ||
      (nose &&
        (this.solidAt(a + noseX, b + noseZ, 1.12, lower) ||
          this.solidAt(a - noseX, b - noseZ, 1.12, lower)));
    // A stationary turn still sweeps the vehicle footprint.
    const nearbyVehicles =
      velocity === 0 && !change
        ? []
        : [
            ...this.life.parked,
            ...this.life.cars,
            ...this.life.rescues,
            ...this.patrol.units.filter((v) => v.visible),
            ...(this.life.trafficPolice?.units || []).filter((v) => v.vehicle !== false),
          ];
    const traffic = (a, b) =>
      this.life.occupied(a, b, 1.04, lower) ||
      (nose &&
        (this.life.occupied(a + noseX, b + noseZ, 1.12, lower) ||
          this.life.occupied(a - noseX, b - noseZ, 1.12, lower))) ||
      playerVehicleBlocked(
        this,
        { x: a, z: b, yaw: this.yaw + change, bodyType: this.bodyType, lower },
        nearbyVehicles,
      );
    const solid = wall(x, z),
      occupied = traffic(x, z);
    const pedestrian =
      velocity !== 0 &&
      !solid &&
      !occupied &&
      this.life.pedestrianContact(this, x, z, this.yaw + change);
    const free = velocity !== 0 && !solid && !occupied && !pedestrian && this.tollClear(x, z);
    const crossed =
      free && signal && signal.color === 'red' && Math.abs(signal.axis ? dx : dz) > signal.distance;
    if (free) {
      if (Math.abs(x) < 348) this.tollPaid = false;
      this.lower = lower;
      this.x = x;
      this.z = z;
      this.yaw += change;
      this.dist += Math.hypot(dx, dz);
      const surface = this.world && z > 610 ? North.surface(x, z) : CityDetails.surface(x, z);
      if (surface !== this.surface && this.t > this.collisionAt + 0.45 && previousSpeed > 2) {
        this.suspensionVelocity = -0.16;
        this.motion.impact = 0.16;
        if (surface !== 'road') {
          this.speed *= 0.91;
          this.emit('curb', { strength: 0.22, speed: previousSpeed });
        }
      }
      this.surface = surface;
      if (surface === 'grass') this.speed = Math.max(0, this.speed - 3.5 * dt);
    } else {
      if (velocity === 0 && !solid && !occupied) this.yaw += change;
      let glancing = false,
        impact = previousSpeed;
      // Permit a shallow scrape to slide along a wall, without entering it.
      if (solid && !occupied && !pedestrian && Math.abs(velocity) > 1) {
        const safe = (a, b) =>
          !wall(a, b) &&
          !traffic(a, b) &&
          !this.life.people.some((p) => Math.abs(p.x - a) < 1.9 && Math.abs(p.z - b) < 2.4);
        if (Math.abs(dx) > Math.abs(dz) * 1.7 && safe(x, this.z)) {
          this.x = x;
          this.dist += Math.abs(dx);
          impact = Math.abs(dz) / dt;
          glancing = true;
        } else if (Math.abs(dz) > Math.abs(dx) * 1.7 && safe(this.x, z)) {
          this.z = z;
          this.dist += Math.abs(dz);
          impact = Math.abs(dx) / dt;
          glancing = true;
        }
      }
      this.speed = glancing ? this.speed * 0.94 : 0;
      this.yawRate *= glancing ? 0.8 : 0.3;
      if (impact > 2 && this.t > this.collisionAt + 0.7) {
        const strength = Math.min(1, Math.max(0.12, impact / 27));
        this.cosmeticDamage = Math.min(
          3,
          this.cosmeticDamage + (glancing ? 0.12 : 0.25) + strength * 0.55,
        );
        this.motion.impact = strength;
        this.suspensionVelocity = -0.3 * strength;
        this.emit(glancing ? 'scrape' : 'bump', { strength, speed: impact });
        this.collisionAt = this.t;
      }
    }
    this.updateMotion(dt, previousSpeed);
    this.motion.slip = Math.max(this.motion.slip, slip * 5);
    if (advanced) Drive.score(this, dt);
    this.braking = this.motion.brake > 0.15 || this.motion.accel < -2;
    this.patrol.tick(this, dt, crossed ? signal : null);
    if (this.speed > 0) this.movingTime += dt;
    this.cam +=
      (this.yaw - this.cam) * (1 - Math.exp(-dt * (this.settings?.reducedMotion ? 12 : 6)));
    if (Math.abs(this.cam - this.yaw) < 0.0001) this.cam = this.yaw;
    if (
      this.settings?.effects !== false &&
      this.speed > 6 &&
      (this.motion.slip > 0.25 || this.stopping) &&
      this.t > this.markAt + 0.075
    ) {
      this.markAt = this.t;
      this.tyreMarks.push({ x: this.x, z: this.z, yaw: this.yaw, lower: this.lower, age: this.t });
    }
    const cap = this.settings?.quality === 'low' ? 36 : 88;
    while (
      this.tyreMarks.length &&
      (this.tyreMarks.length > cap || this.tyreMarks[0].age < this.t - 8)
    )
      this.tyreMarks.shift();
    this.environmentState();
  }
  environmentState() {
    if (this.t < this.ambientAt) return;
    this.ambientAt = this.t + 0.22;
    const name = this.neighborhood;
    this.environment =
      this.lower && roadSpan(this.x, this.z)
        ? 'tunnel'
        : name.includes('Highway')
          ? 'highway'
          : name.includes('Harbor') || name.includes('Island') || name.includes('Bridge')
            ? 'waterfront'
            : name.includes('Market')
              ? 'market'
              : CityDetails.surface(this.x, this.z) === 'grass'
                ? 'park'
                : 'city';
    let nearest = 70;
    const p = this.onFoot ? this.walker : this;
    for (const v of this.life.cars) {
      if (Math.abs(v.x - p.x) > nearest || Math.abs(v.z - p.z) > nearest) continue;
      nearest = Math.min(nearest, Math.hypot(v.x - p.x, v.z - p.z));
    }
    this.nearTraffic = Math.max(0, 1 - nearest / 45);
  }
}

// Both views place the release arrows between the crosswalk and the centre
// of the junction. No arrows show during a changeover or emergency priority.
function policeArrows(unit, draw) {
  const axis = unit.greenAxis;
  if (unit.phase !== 'directing' || (axis !== 0 && axis !== 1) || !unit.node) return;
  for (const s of [-1, 1]) {
    const x = unit.node.x + s * (axis ? -9 : 3.6),
      z = unit.node.z + s * (axis ? -3.6 : -9);
    draw(x, z, axis ? (s * Math.PI) / 2 : s > 0 ? 0 : Math.PI);
  }
}
// A crew can be at its post observing or working without giving instructions.
// Both renderers use the live officer, including while walking away from a car.
function trafficDirecting(u) {
  const p = u.officer;
  return !!(
    p?.directing &&
    u.phase === 'directing' &&
    u.investigated &&
    u.role !== 'recovery' &&
    !p.radio &&
    !p.kneel &&
    !p.repairing
  );
}
const trafficFleetNames = {
  tow: 'TOW TRUCK',
  maintenance: 'MAINTENANCE',
  roadside: 'ROADSIDE ASSIST',
  motorcycle: 'MOTOR OFFICER',
  patrol: 'TRAFFIC PATROL',
};
function trafficService(v) {
  return v.towTruck || v.fleetType === 'roadside' || v.fleetType === 'maintenance';
}
function trafficCaption(u) {
  const p = u.officer;
  if (u.phase === 'return' || u.phase === 'leaving') return 'RETURNING';
  if (p?.radio) return 'TRAFFIC · RADIO';
  if (u.winchTarget) return 'WINCHING';
  if (p?.kneel || p?.repairing) return u.fleetType === 'maintenance' ? 'MAINTENANCE' : 'REPAIRING';
  if (u.phase === 'directing' && !u.investigated) return 'INVESTIGATING';
  if (trafficDirecting(u) && p.go && p.guideSide)
    return p.guideSide < 0 ? 'KEEP LEFT' : 'KEEP RIGHT';
  if (trafficFleetNames[u.fleetType] && (!p || u.phase === 'walk' || u.role === 'recovery'))
    return trafficFleetNames[u.fleetType];
  if (u.role === 'recovery' || u.towTruck) return 'ROAD RECOVERY';
  return u.phase === 'directing' ? 'TRAFFIC POLICE' : 'TRAFFIC RESPONSE';
}
function trafficTag(c, u) {
  const p = u.officer,
    ink = p?.radio
      ? '#81e8ff'
      : trafficService(u) || p?.kneel || p?.repairing
        ? '#ffca65'
        : '#efff82';
  const text = trafficCaption(u);
  c.font = 'bold 11px Barlow, sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const r = Math.min(56, Math.ceil(c.measureText(text).width / 2) + 6);
  c.fillStyle = '#0d2035ed';
  c.fillRect(-r, -9, 2 * r, 18);
  const directing = trafficDirecting(u);
  c.fillStyle = directing ? (p.go ? '#24fa90' : '#ff5669') : ink;
  c.fillRect(-r, 8, 2 * r, 2);
  c.beginPath();
  c.moveTo(-4, 10);
  c.lineTo(0, 14);
  c.lineTo(4, 10);
  c.fill();
  if (directing) {
    // A stop bar or release arrow remains legible when the paddle is edge-on.
    c.beginPath();
    c.arc(-r + 1, 0, 6.5, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = '#102341';
    c.lineWidth = 1.9;
    c.beginPath();
    if (p.go) {
      c.moveTo(-r + 1, 4);
      c.lineTo(-r + 1, -3);
      c.moveTo(-r - 2, 0);
      c.lineTo(-r + 1, -3);
      c.lineTo(-r + 4, 0);
    } else {
      c.moveTo(-r - 3, 0);
      c.lineTo(-r + 5, 0);
    }
    c.stroke();
  }
  c.fillStyle = ink;
  c.fillText(text, 0, 0, 100);
}
// Keep captions readable when a second officer joins the same road. The
// offsets are in screen pixels, independent of camera yaw and road slope.
function trafficTagShift(tags, x, y, scale) {
  for (let row = 0; row < 4; row++) {
    const py = y - 24 * scale * row;
    if (!tags.some((t) => Math.abs(t.x - x) < 115 * scale && Math.abs(t.y - py) < 23 * scale)) {
      tags.push({ x, y: py });
      return row * 24;
    }
  }
  return -1;
}
// The illustrated player body is nominally 200 art units wide. In chase
// views its horizontal scale must use the same perspective as StreetBatch.auto,
// including the rear bumper being closer to the camera than the vehicle centre.
function playerChaseFrame(g, view, focal, baseDistance) {
  const width = g.bodyType === 'bus' ? 2.3 : g.bodyType === 'van' ? 2.1 : 1.96;
  const length = g.bodyType === 'bus' ? 7.4 : g.bodyType === 'van' ? 5.2 : 4.15;
  const angle = g.yaw - g.cam,
    s = Math.sin(angle),
    c = Math.cos(angle);
  const blend = g.door * g.door * (3 - 2 * g.door);
  const normalHeight = (baseDistance * (view.ground - view.hor)) / focal;
  // Extra rear overhang on a commercial vehicle must not push its body through
  // the camera; walking and door transitions return to their original framing.
  const dist = baseDistance + (length - 4.15) * 0.5 * (1 - blend);
  const corners = [];
  for (const side of [-1, 1])
    for (const end of [-1, 1]) {
      const x = side * width * 0.5,
        z = end * length * 0.5;
      corners.push({ x: x * c + z * s, depth: dist - x * s + z * c });
    }
  const closest = Math.max(0.25, Math.min(...corners.map((p) => p.depth)));
  const eye = normalHeight * blend + ((closest * (view.ground - view.hor)) / focal) * (1 - blend);
  const xs = corners.map((p) => view.w * 0.5 + (focal * p.x) / Math.max(0.25, p.depth));
  const rearDepth = Math.max(0.25, dist - length * 0.5 * c);
  const rearGround = view.hor + (focal * eye) / rearDepth;
  const projectedWidth = Math.max(...xs) - Math.min(...xs);
  const oldWidth =
    view.lane * 0.715 * (g.bodyType === 'bus' ? 1.14 : g.bodyType === 'van' ? 1.06 : 1);
  return {
    dist,
    eye,
    width: projectedWidth * (1 - blend) + oldWidth * blend,
    x: (Math.max(...xs) + Math.min(...xs)) * 0.5 * (1 - blend) + view.w * 0.5 * blend,
    ground: rearGround * (1 - blend) + view.ground * blend,
  };
}
// Project above the live responder using the same perspective as CityMesh.
function trafficPerspective(view, g, focal, dist, cameraHeight) {
  const units = g.life?.trafficPolice?.units;
  if (!units?.length) return;
  const { c, w, h, ground, hor, cockpit } = view,
    tags = [];
  const angle = cockpit ? g.yaw : g.cam,
    s = Math.sin(angle),
    r = Math.cos(angle);
  const lens = cockpit ? (focal * g.world.zoom) / 100 : focal;
  const eye =
    (cockpit ? (g.bodyType === 'bus' ? 2.25 : 1.38) : cameraHeight) +
    (g.lower ? 0 : Harbor.elevation(g.x, g.z));
  for (const u of units) {
    if (u.phase === 'patrol') continue;
    const p = u.officer || u,
      dx = p.x - g.x,
      dz = p.z - g.z,
      forward = dx * s + dz * r;
    if (p.hidden || forward < -3 || dx * dx + dz * dz > 42 * 42) continue;
    const depth = forward + (cockpit ? -0.45 : dist);
    if (depth < 1) continue;
    const k = lens / depth,
      x = w * 0.5 + k * (dx * r - dz * s);
    const y =
      hor + k * (eye - (p.lower ? 0 : Harbor.elevation(p.x, p.z)) - (u.officer ? 2.26 : 2.9)) - 15;
    if (x < 55 || x > w - 55 || y < h * 0.2 || y > h * 0.79) continue;
    // Avoid painting over walls, rescue views or dashboard controls.
    const inset = view.rescue;
    if (
      inset &&
      x + 58 > inset.left &&
      x - 58 < inset.left + inset.width &&
      y < inset.top + inset.height + 14
    )
      continue;
    let blocked = false;
    for (let t = 0.16; t < 0.99; t += 0.14)
      if (District.solid(g.x + dx * t, g.z + dz * t, 0.05, g.lower)) {
        blocked = true;
        break;
      }
    if (blocked) continue;
    const shift = trafficTagShift(tags, x, y, 1);
    if (shift < 0 || y - shift < h * 0.2) continue;
    c.save();
    c.translate(x, y - shift);
    trafficTag(c, u);
    c.restore();
  }
}
function trafficCable(u) {
  const a = localPoint(u, 0, -1.7),
    b = u.winchTarget;
  if (!Number.isFinite(b?.x) || !Number.isFinite(b?.z)) return null;
  const dx = b.x - a.x,
    dz = b.z - a.z,
    len = Math.hypot(dx, dz);
  if (len < 0.1 || len > 34) return null;
  return { ...a, yaw: Math.atan2(dx, dz), len, lower: u.lower };
}
// Compile a small collection of local-space meshes, then transform only nearby
// actors into a shared streaming buffer. Both cameras reuse the same batch.
class StreetBatch {
  constructor() {
    this.data = new Float32Array(7 * 65536);
    this.cache = new Map();
    this.bulbs = new Float32Array(7 * 32);
    this.spill = new Float32Array(8);
  }
  // Render small depth-tested halos at the lamps. Only the closest light
  // of each service casts a pool of light on nearby surfaces.
  lights(v, d) {
    const ems = !!v.ambulance,
      side = v.flash ? -1 : 1;
    const base = below(v) ? 0 : Harbor.elevation(v.x, v.z);
    const k = ems ? 4 : 0;
    if (d < this.lightRange[k / 4]) {
      this.lightRange[k / 4] = d;
      const p = localPoint(v, side * 0.85, 0);
      this.spill[k] = p.x;
      this.spill[k + 1] = base + (ems ? 2 : 1.4);
      this.spill[k + 2] = p.z;
      this.spill[k + 3] = (v.pulse ? 1 : 0.24) * side;
    }
    if (!v.pulse) return;
    const lamp = (x, y, z, size) => {
      if (this.nBulbs >= this.bulbs.length / 7) return;
      const p = localPoint(v, x, z),
        i = this.nBulbs++ * 7,
        a = this.bulbs;
      a[i] = p.x;
      a[i + 1] = y + base;
      a[i + 2] = p.z;
      a[i + 3] = !ems && side < 0 ? 1 : 0.055;
      a[i + 4] = side > 0 ? 0.33 : ems ? 0.82 : 0.055;
      a[i + 5] = !ems && side < 0 ? 0.15 : 1;
      a[i + 6] = 8 + size;
    };
    if (ems) {
      lamp(side * 0.48, 2.55, 1.73, 2.25);
      lamp(side * 0.8, 2.58, -3.01, 2.22);
      lamp(side * 1.14, 2.83, -2.2, 1.85);
      lamp(side * 1.14, 2.83, 0.39, 1.85);
      lamp(side * 0.8, 0.61, 2.98, 1.28);
    } else {
      lamp(side * 0.49, 1.81, 0.29, 2.35);
      lamp(side * 0.49, 1.81, -0.29, 2.35);
      lamp(side * 0.64, 0.75, 2.19, 1.36);
      lamp(side * 0.48, 0.92, -1.71, 1.4);
    }
  }
  mesh(id, build) {
    if (this.cache.has(id)) return this.cache.get(id);
    const a = [];
    function face(u, v, w, t, col, f = 1) {
      const red = ((col >> 16) * f) / 255,
        green = (((col >> 8) & 255) * f) / 255,
        blue = ((col & 255) * f) / 255;
      for (const p of [u, v, w, u, w, t]) a.push(...p, red, green, blue, 3);
    }
    function box(x, y, z, w, h, d, col, shrink = 1, swing = 0) {
      const b = y + h,
        l = w * 0.5,
        r = d * 0.5;
      const A = [x - l, y, z - r],
        B = [x + l, y, z - r],
        C = [x + l, y, z + r],
        D = [x - l, y, z + r];
      const E = [x - l * shrink, b, z - r * shrink + swing],
        F = [x + l * shrink, b, z - r * shrink + swing],
        G = [x + l * shrink, b, z + r * shrink + swing],
        H = [x - l * shrink, b, z + r * shrink + swing];
      face(A, B, F, E, col, 0.86);
      face(C, D, H, G, col);
      face(A, D, H, E, col, 0.65);
      face(B, C, G, F, col, 0.78);
      face(E, F, G, H, col, 1.15);
    }
    build(box, face);
    const mesh = new Float32Array(a);
    // Cache only quantized poses; cap the pool on memory-constrained phones.
    if (this.cache.size >= 640) this.cache.delete(this.cache.keys().next().value);
    this.cache.set(id, mesh);
    return mesh;
  }
  barrier(gate) {
    const frame = gate.broken ? -1 : Math.round(gate.open * 20);
    const lamp = gate.lamp;
    return this.mesh('arm' + gate.lane + ':' + frame + lamp, (box, face) => {
      const side = gate.lane,
        pivot = side * 10.12;
      box(pivot, 0, 0, 0.65, 1.44, 0.74, 0xff9d24);
      box(
        pivot,
        1.44,
        0,
        0.58,
        0.32,
        0.62,
        lamp === 'green' ? 0x24ff92 : lamp === 'amber' ? 0xffb21a : 0xff2348,
      );
      const a = (Math.max(0, frame) * Math.PI) / 41;
      const point = (d, h, z) => [pivot - side * d * Math.cos(a), 1.15 + d * Math.sin(a) + h, z];
      for (let i = 0; i < (frame < 0 ? 2 : 16); i++) {
        const u = i * 0.63,
          v = u + 0.63,
          col = i % 2 ? 0xfff9e8 : 0xff2438;
        for (const z of [-0.09, 0.09])
          face(point(u, 0, z), point(v, 0, z), point(v, 0.26, z), point(u, 0.26, z), col);
        face(
          point(u, 0.26, -0.09),
          point(v, 0.26, -0.09),
          point(v, 0.26, 0.09),
          point(u, 0.26, 0.09),
          col,
        );
        if (frame < 0) box(side * (4 + i * 2), 0.03, i - 0.3, 2.1, 0.14, 0.22, col);
      }
    });
  }
  signal(color) {
    return this.mesh('signal-' + color, (box, face) => {
      box(11.35, 0, 0, 0.22, 6.6, 0.22, 0x29233f);
      box(8, 6.32, 0, 6.92, 0.2, 0.23, 0x30314d);
      box(11.35, 0, 0, 0.54, 0.52, 0.54, 0xffbf34);
      for (const x of [4.8, 10.85]) {
        box(x, 3.62, 0, 1.03, 2.76, 0.48, 0xffbd37);
        box(x, 3.72, -0.075, 0.9, 2.56, 0.46, 0x101428);
        for (const [i, name] of ['red', 'amber', 'green'].entries()) {
          const y = 5.86 - i * 0.84,
            bright = name === color;
          const col = bright
            ? [0xff293e, 0xffca18, 0x15ff8d][i]
            : [0x511c28, 0x534125, 0x174038][i];
          box(x, y + 0.355, -0.42, 0.83, 0.07, 0.31, 0x201d31);
          const point = (k) => [
            x + 0.342 * Math.cos((k * Math.PI) / 6),
            y + 0.342 * Math.sin((k * Math.PI) / 6),
            -0.322,
          ];
          for (let k = 0; k < 12; k += 2)
            face([x, y, -0.322], point(k), point(k + 1), point(k + 2), col);
        }
      }
      box(5.5, 0.018, 0, 10.6, 0.018, 0.42, 0xfff2e2);
    });
  }

  roadWorks(barrier) {
    const level = Math.floor(Math.min(1, Math.max(0, barrier.progress || 0)) * 4);
    return this.mesh('work-barrier:' + level, (box, face) => {
      for (const side of [-1, 1]) {
        box(side * 1.16, 0.035, 0, 0.37, 0.12, 0.8, 0x1e273b);
        box(side * 1.16, 0.15, 0, 0.14, 1.02, 0.14, 0xe3e9ef);
        box(side * 1.16, 1.17, 0, 0.19, 0.19, 0.19, 0xffae12);
      }
      box(0, 0.5, 0, 3.1, 0.54, 0.16, 0xff6625);
      for (let i = 0; i < 5; i++)
        for (const z of [-0.084, 0.084]) {
          const x = -1.49 + i * 0.6;
          face([x, 0.5, z], [x + 0.26, 0.5, z], [x + 0.53, 1.04, z], [x + 0.27, 1.04, z], 0xfff8e9);
        }
      if (level) box(-1.5 + level * 0.375, 1.05, 0, 0.75 * level, 0.045, 0.17, 0x46efc2);
    });
  }
  motorOfficer(v) {
    const mounted = !v.officer;
    return this.mesh('response-bike:' + mounted + ':' + !!v.flash, (box, face) => {
      const navy = 0x17253b,
        white = 0xeff5fa;
      box(0, 0.02, 0, 0.76, 0.012, 2.43, 0x1e2333);
      for (const z of [-0.84, 0.84]) {
        for (const r of [0.34, 0.2]) {
          const half = r === 0.34 ? 0.102 : 0.108,
            col = r === 0.34 ? 0x10151e : 0x8d9eab;
          const p = (x, i) => [
            x,
            0.38 + r * Math.cos((i * Math.PI) / 5),
            z + r * Math.sin((i * Math.PI) / 5),
          ];
          for (let i = 0; i < 10; i++) {
            if (r === 0.34) face(p(-half, i), p(half, i), p(half, i + 1), p(-half, i + 1), col);
            if (i % 2 === 0)
              for (const x of [-half, half])
                face([x, 0.38, z], p(x, i), p(x, i + 1), p(x, i + 2), col);
          }
        }
      }
      box(0, 0.36, 0, 0.42, 0.37, 1.53, navy);
      box(0, 0.7, -0.22, 0.44, 0.12, 1.04, 0x2a3548);
      box(0, 0.63, 0.49, 0.56, 0.41, 0.66, white, 0.72);
      box(0, 1.04, 0.73, 0.45, 0.26, 0.1, 0x4683a5, 0.67, -0.1);
      box(0, 0.85, 0.84, 0.34, 0.15, 0.08, 0xffefc1);
      box(0, 1.01, 0.45, 1.07, 0.066, 0.078, navy);
      for (const s of [-1, 1]) {
        box(s * 0.3, 0.54, -0.69, 0.3, 0.38, 0.57, white);
        box(s * 0.3, 0.68, -0.69, 0.315, 0.085, 0.58, 0x19549b);
        box(
          s * 0.28,
          0.93,
          -0.82,
          0.2,
          0.145,
          0.24,
          s < 0 ? (v.flash ? 0xff2849 : 0x8b152d) : v.flash ? 0x133574 : 0x289eff,
        );
        if (mounted) {
          box(s * 0.25, 0.32, -0.12, 0.17, 0.6, 0.3, navy);
          box(s * 0.31, 0.99, 0.22, 0.16, 0.17, 0.54, navy);
        }
      }
      if (mounted) {
        box(0, 0.8, -0.08, 0.47, 0.56, 0.33, 0xcded36, 1, 0.12);
        box(0, 1.06, -0.02, 0.49, 0.066, 0.36, white);
        box(0, 1.37, 0.05, 0.36, 0.35, 0.36, white, 0.8);
        box(0, 1.45, 0.22, 0.32, 0.12, 0.05, navy);
      }
    });
  }
  auto(v, mark) {
    if (v.fleetType === 'motorcycle') return this.motorOfficer(v);
    const blink = v.indicator || 0,
      braking = !!v.braking || v.speed < 0.5;
    const damage = Math.min(3, Math.floor(v.cosmeticDamage || 0)),
      type = v.bodyType || 'car';
    if (v.towTruck)
      return this.mesh('recovery-truck:' + !!v.flash + ':' + (v.doorOpen || 0), (box) => {
        box(0, 0.15, 0, 2.12, 0.48, 5.5, 0x242e38);
        box(0, 0.7, 1.45, 2.03, 1.46, 2.25, 0xe7ae39);
        box(0, 1.55, 2.57, 1.63, 0.45, 0.06, 0x24394d);
        box(0, 0.74, -0.64, 2.2, 0.19, 3.35, 0x6d7e86);
        box(0, 1.15, 0.25, 1.6, 0.68, 0.42, 0x3b454e);
        box(0, 2.22, 1.39, 1.1, 0.18, 0.37, v.flash ? 0xffdb5c : 0xb16a13);
        for (const side of [-1, 1]) {
          for (const z of [-1.72, 1.7]) box(side * 1.01, 0.16, z, 0.36, 0.72, 0.78, 0x19202b);
          box(side * 0.92, 0.91, -0.94, 0.14, 0.15, 3.16, 0xeab23f);
          box(side * 0.78, 0.45, -2.77, 0.46, 0.15, 0.06, 0xe32b42);
          box(side * 0.78, 0.96, 2.6, 0.38, 0.2, 0.06, 0xffedbd);
          box(side * 1.02, 1.51, 1.6, 0.042, 0.44, 1.23, 0x24394d);
        }
        box(0, 0.94, -1.61, 0.81, 0.31, 0.5, 0x27333a);
        if (v.doorOpen) box(v.doorOpen * 1.48, 0.65, 0.76, 1, 1.06, 0.14, 0xe7ae39);
      });
    const door = v.serviceDoor
      ? 3
      : v.car !== 4 && v.driver && v.driver !== 'in'
        ? Math.round((v.door || 0) * 3) * (v.side || 1)
        : 0;
    return this.mesh(
      'car' +
        v.car +
        mark +
        ':' +
        braking +
        ':' +
        (v.flash || 0) +
        ':' +
        !!v.pulse +
        ':' +
        (v.doorOpen || 0) +
        ':' +
        blink +
        ':' +
        type +
        ':' +
        damage +
        ':' +
        door +
        ':' +
        (v.paint ?? 'stock') +
        (v.fleetType || ''),
      (box, face) => {
        if (type === 'van' || type === 'bus') {
          const bus = type === 'bus',
            length = bus ? 7.4 : 5.2,
            width = bus ? 2.3 : 2.1,
            height = bus ? 2.72 : 2.1;
          const custom = globalThis.Trips?.colors?.[v.paint];
          const paint = custom ? parseInt(custom.slice(1), 16) : bus ? 0x35b9b0 : 0xe3e7ef,
            glass = 0x203d55,
            back = -length / 2,
            front = length / 2;
          box(0, 0.018, 0, width + 0.2, 0.02, length + 0.2, 0x21182e);
          box(0, 0.22, 0, width - 0.08, 0.38, length, 0x172237);
          box(0, 0.52, 0, width, 0.9, length, paint, 0.99);
          box(0, 1.42, -0.12, width - 0.08, height - 1.42, length - 0.38, paint, 0.96);
          box(0, height, -0.16, width - 0.18, 0.08, length - 0.55, 0xdde5e4);
          box(0, 1.3, front - 0.04, width - 0.3, height - 1.48, 0.09, glass);
          box(0, 1.5, back - 0.04, width - 0.3, 0.58, 0.08, glass);
          box(0, 0.62, back - 0.06, 0.55, 0.22, 0.06, 0xf3e4be);
          if (trafficService(v)) {
            const maintenance = v.fleetType === 'maintenance',
              stripe = maintenance ? 0xf47a24 : 0x087e91;
            box(0, height + 0.08, 1.05, 1.68, 0.12, 0.38, 0x273551);
            for (const side of [-1, 1]) {
              box(
                side * 0.43,
                height + 0.2,
                1.05,
                0.78,
                0.16,
                0.34,
                side < 0 === !!v.flash ? 0xffc02e : 0xaf5812,
              );
              box(side * 1.08, 0.78, 0, 0.045, 0.46, 4.85, stripe);
              box(side * 0.53, 0.92, back - 0.07, 0.97, 0.22, 0.04, stripe);
              if (maintenance) box(side * 0.36, height + 0.1, -0.84, 0.088, 0.1, 2.65, 0x7e929b);
            }
            if (maintenance)
              for (let z = -2; z < 0.5; z += 0.39)
                box(0, height + 0.12, z, 0.74, 0.07, 0.09, 0x8c9ba6);
            else box(0, height + 0.1, -0.89, 1.23, 0.17, 1.56, stripe);
            if (v.doorOpen) box(v.doorOpen * 1.46, 0.54, 0.75, 0.95, 1.32, 0.12, 0xe3e7ef);
          }
          if (bus) {
            box(0, height + 0.08, -0.3, 1.2, 0.17, 1.8, 0x7d9699);
            box(0, 2.3, front + 0.015, 1.72, 0.22, 0.025, 0x17384b);
            box(0, 2.37, front + 0.03, 1.26, 0.04, 0.03, 0xffd667);
          }
          for (const side of [-1, 1]) {
            const x = side * (width / 2 + 0.025);
            for (let i = 0; i < (bus ? 4 : 2); i++)
              box(
                x,
                1.48,
                back + 0.7 + i * (bus ? 1.35 : 1.4),
                0.045,
                0.78,
                bus ? 1.03 : 1.1,
                glass,
              );
            box(x, 0.84, 0, 0.05, 0.25, length - 0.45, bus ? 0xffd26c : 0x259ca4);
            for (const z of [back + 1.1, front - 1.05]) {
              box(x * 0.92, 0.035, z, 0.3, 0.74, 0.8, 0x111421);
              box(x * 1.01, 0.18, z, 0.045, 0.4, 0.46, 0xa0b2bd);
            }
            box(
              side * (width / 2 - 0.3),
              0.75,
              back - 0.08,
              0.29,
              0.23,
              0.04,
              braking ? 0xff7265 : 0xd32642,
            );
            box(side * (width / 2 - 0.3), 0.77, front + 0.045, 0.32, 0.2, 0.05, 0xffedbd);
            if (blink === side || blink === 2) {
              box(side * (width / 2 - 0.1), 0.78, front + 0.08, 0.15, 0.2, 0.06, 0xffb000);
              box(side * (width / 2 - 0.1), 0.75, back - 0.1, 0.15, 0.23, 0.06, 0xffb000);
              box(x, 0.95, front - 0.25, 0.08, 0.18, 0.3, 0xffbb20);
              box(x, 0.95, back + 0.15, 0.08, 0.18, 0.3, 0xffbb20);
            }
            if (damage) box(x, 0.72, back + 1.7, 0.06, 0.04, 1.1, 0x839597);
          }
          if (door) box(Math.sign(door) * (width / 2 + 0.4), 0.5, 0.55, 1.0, 1.4, 0.1, paint);
          if (mark) {
            box(0, height + 0.4, 0, 0.25, 0.25, 0.25, mark === 2 ? 0xffd23e : 0x4fffee);
          }
          return;
        }
        const custom = globalThis.Trips?.colors?.[v.paint];
        const paint = custom
            ? parseInt(custom.slice(1), 16)
            : [0xff4329, 0x28cfff, 0xffbc26, 0xb66bff, 0xf2f5ff][v.car],
          glass = 0x193250;
        const top = [1.28, 1.48, 1.39, 1.24, 1.46][v.car];
        box(0, 0.018, 0, 2.12, 0.01, 4.36, 0x21182e);
        box(0, 0.19, 0, 1.9, 0.27, 4.18, 0x18172b);
        box(0, 0.38, 0, 1.96, 0.46, 4.15, paint, 0.94);
        box(0, 0.84, -0.23, 1.83, top - 0.84, 2.7, glass, 0.66, -0.09);
        box(0, top, -0.32, 1.31, 0.072, 1.85, paint, 0.92);
        box(0, 0.4, -2.09, 0.47, 0.16, 0.02, 0xfbf1db);
        box(0, 0.63, -2.05, 1.76, 0.13, 0.055, 0x350f2c);
        box(0, 0.42, 2.072, 0.91, 0.16, 0.04, 0x141326);
        for (const sign of [-1, 1]) {
          if (sign === blink || blink === 2) {
            box(sign * 1.01, 0.86, 0.79, 0.16, 0.065, 0.045, 0xffb000);
            box(sign * 0.825, 0.65, -2.13, 0.29, 0.19, 0.05, 0xffb000);
            box(sign * 0.825, 0.6, 2.11, 0.27, 0.17, 0.06, 0xffb000);
          }
          box(sign * 0.65, 0.62, -2.09, 0.46, 0.115, 0.04, braking ? 0xff8b75 : 0xf62344);
          box(sign * 0.64, 0.6, 2.036, 0.5, 0.12, 0.06, 0xfff5ad);
          box(sign * 0.98, 0.84, 0.67, 0.21, 0.095, 0.21, paint);
          for (const z of [-1.34, 1.32]) {
            box(sign * 0.9, 0.035, z, 0.25, 0.61, 0.65, 0x100e1a);
            box(sign * 1.034, 0.16, z, 0.032, 0.34, 0.36, 0xb1bcd6);
          }
        }
        if (damage) {
          box(-0.56, 0.79, 1.65, 0.42, 0.025, 0.04, 0x706776);
          box(0.98, 0.53, -0.64, 0.025, 0.035, 0.7, 0x8c8b9a);
          if (damage > 1) {
            box(-0.95, 0.6, 0.82, 0.025, 0.08, 0.44, 0x312e3f);
            box(0.67, 0.62, -2.125, 0.2, 0.1, 0.03, 0x302335);
          }
          if (damage > 2) box(0, 0.89, 1.25, 0.07, 0.025, 0.62, 0x292b3c);
        }
        if (door) {
          const side = Math.sign(door),
            open = Math.abs(door) / 3;
          box(side * (0.98 + 0.42 * open), 0.37, 0.55, 0.92 * open, 0.48, 0.13, paint);
          box(side * (0.98 + 0.42 * open), 0.85, 0.55, 0.82 * open, 0.3, 0.08, glass);
        }
        if (v.car === 0 || v.car === 3) box(0, 0.96, -1.85, 1.98, 0.08, 0.24, 0x1c1731);
        if (v.car === 4) {
          if (v.doorOpen) {
            const dir = v.doorOpen;
            box(dir * 1.55, 0.33, 0.86, 1.23, 0.61, 0.12, 0xf4f6ff);
            box(dir * 1.55, 0.94, 0.86, 1.18, 0.43, 0.09, 0x224769, 0.85);
            box(dir * 1.55, 0.53, 0.86, 1.24, 0.21, 0.14, 0x161e3b);
            box(dir * 1.56, 0.54, 0.86, 0.23, 0.2, 0.15, 0xffcd4d);
          }
          box(0, 0.845, 1.32, 1.78, 0.035, 1.32, 0x10182d);
          box(0, 0.89, 1.37, 0.27, 0.025, 1.13, 0xf8f9ff);
          box(0, top + 0.08, 0, 1.85, 0.12, 0.46, 0x121427);
          for (const side of [-1, 1]) {
            const lit = side < 0 ? v.flash : !v.flash,
              hot = lit && v.pulse;
            const lens =
              side < 0
                ? hot
                  ? 0xff1741
                  : lit
                    ? 0xca1739
                    : 0x59132a
                : hot
                  ? 0x168cff
                  : lit
                    ? 0x165bb5
                    : 0x152e65;
            box(side * 0.46, top + 0.19, 0, 0.88, 0.245, 0.45, lens);
            for (let j = 0; j < 3; j++) {
              box(
                side * (0.17 + j * 0.286),
                top + 0.25,
                0,
                0.21,
                0.125,
                0.465,
                hot ? 0xfffcfc : lens,
              );
            }
            box(side * 0.96, 0.45, 0, 0.07, 0.36, 1.9, 0x111b39);
            box(side * 1.01, 0.49, 0, 0.045, 0.26, 0.34, 0xffd750);
            box(side * 0.64, 0.63, 2.095, 0.54, 0.22, 0.06, lens);
            box(side * 0.34, 0.44, 2.11, 0.19, 0.09, 0.046, hot ? 0xe8ffff : lens);
            box(side * 0.48, 0.87, -1.64, 0.35, 0.1, 0.07, lens);
            box(side * 0.99, 0.88, 0.69, 0.23, 0.055, 0.23, lens);
          }
        }
        if (mark) {
          const y = top + 0.96;
          const diamond = mark === 2 ? 0xffd23e : 0x4fffee;
          for (const s of [-1, 1])
            face(
              [0, y, 0],
              [s * 0.32, y + 0.32, 0],
              [0, y + 0.64, 0],
              [0, y + 0.32, s * 0.28],
              diamond,
            );
          face([0, y, 0], [0, y + 0.32, -0.3], [0, y + 0.64, 0], [0, y + 0.32, 0.3], diamond);
        }
      },
    );
  }
  ambulance(v) {
    return this.mesh(
      'ems:' + v.flash + ':' + !!v.pulse + ':' + (v.doorOpen || 0) + ':' + !!v.rearOpen,
      (box) => {
        const white = 0xeaf3f4,
          teal = 0x007c91,
          ink = 0x192940,
          lime = 0xe2f853,
          glass = 0x254361;
        box(0, 0.017, 0, 2.32, 0.016, 5.87, 0x21182e);
        box(0, 0.2, 0, 2.14, 0.52, 5.76, ink);
        if (v.rearOpen) {
          box(0, 0.7, -0.98, 2.23, 0.03, 3.82, 0x6398ab);
          box(0, 2.41, -0.98, 2.23, 0.32, 3.82, white);
          box(0, 0.73, 0.68, 2.16, 1.68, 0.47, glass);
          box(0, 2.36, -1, 0.5, 0.06, 2.8, 0xd8ffff);
          for (const s of [-1, 1]) {
            box(s * 1.04, 0.43, -0.98, 0.15, 2.1, 3.82, white);
            box(s * 0.895, 0.73, -1, 0.14, 0.45, 3, teal);
            box(s * 1.08, 0.63, -3.42, 0.11, 1.78, 1.06, white);
            box(s * 1.08, 1.5, -3.42, 0.12, 0.68, 0.84, glass);
            box(s * 1.08, 0.9, -3.42, 0.13, 0.32, 1.05, teal);
          }
        } else box(0, 0.43, -0.98, 2.23, 2.3, 3.82, white);
        box(0, 0.43, 1.78, 2.08, 0.73, 2.14, white, 0.98);
        box(0, 1.14, 1.49, 2.02, 1.01, 1.86, glass, 0.91, -0.32);
        box(0, 2.13, 1.26, 1.94, 0.18, 1.53, white);
        box(0, 0.45, 2.89, 1.05, 0.48, 0.08, ink);
        box(0, 0.981, 2.86, 1.96, 0.147, 0.025, teal);
        box(0, 1.01, 2.879, 0.54, 0.092, 0.019, lime);
        box(0, 2.13, 1.965, 1.18, 0.275, 0.19, teal);
        const word = [
          '111 10001 111',
          '100 11011 100',
          '111 10101 111',
          '100 10001 001',
          '111 10001 111',
        ];
        word.forEach((row, i) => {
          for (let j = 0; j < row.length; j++)
            if (row[j] === '1')
              box((6 - j) * 0.072, 2.335 - i * 0.049, 2.067, 0.073, 0.05, 0.015, white);
        });
        for (let i = 0; i < 3; i++) box(0, 0.51 + i * 0.14, 2.94, 0.93, 0.04, 0.02, 0x829caa);
        box(0, 1.165, 2.55, 0.94, 0.035, 0.2, teal);
        box(0, 1.166, 2.55, 0.22, 0.035, 0.58, teal);
        box(0, 2.33, 1.51, 1.74, 0.1, 0.33, ink);
        for (const s of [-1, 1]) {
          const light = s < 0 === !!v.flash,
            hot = light && v.pulse;
          const lens = hot ? (s < 0 ? 0x38daff : 0x2179ff) : light ? 0x157ed9 : 0x163568;
          box(s * 0.43, 2.43, 1.51, 0.8, 0.2, 0.33, lens);
          box(s * 0.77, 2.73, -0.88, 0.58, 0.16, 3.5, lens);
          for (const z of [-2.3, -1.85, 0.1, 0.56]) {
            box(s * 0.79, 2.765, z, 0.61, 0.082, 0.29, hot ? 0xe4ffff : lens);
          }
          box(s * 0.43, 2.48, 1.51, 0.57, 0.1, 0.35, hot ? white : lens);
          box(s * 0.79, 0.79, 2.87, 0.45, 0.23, 0.07, 0xfff5ba);
          box(s * 0.8, 0.55, 2.88, 0.38, 0.12, 0.08, hot ? 0xb5f9ff : lens);
          box(s * 0.98, 1.11, 1.08, 0.075, 1.06, 0.16, white, 0.85, -0.17);
          box(s * 1.12, 1.25, 2.02, 0.23, 0.32, 0.18, ink);
          box(s * 1.12, 1.02, -0.98, 0.03, 0.45, 3.8, teal);
          box(s * 1.13, 0.88, -0.98, 0.04, 0.12, 3.8, lime);
          box(s * 1.13, 1.88, -1, 0.04, 0.26, 1.07, teal);
          box(s * 1.13, 1.5, -1, 0.04, 1.02, 0.26, teal);
          box(s * 1.12, 2.59, -1, 0.04, 0.1, 3.75, lens);
          for (let j = 0; j < 8; j++)
            if (j % 2) box(s * 1.14, 1.04, j * 0.47 - 2.65, 0.03, 0.4, 0.45, lime);
          if (!v.rearOpen) {
            box(s * 0.52, 1.49, -2.9, 0.89, 0.72, 0.05, glass);
            box(s * 0.52, 0.61, -2.91, 0.89, 0.64, 0.05, teal);
            box(0, 0.73, -2.91, 0.025, 1.69, 0.04, ink);
            box(s * 0.14, 1.34, -2.94, 0.17, 0.05, 0.05, ink);
          }
          box(s * 0.98, 0.64, -2.95, 0.16, 0.49, 0.045, 0xff2941);
          box(s * 0.8, 2.48, -2.92, 0.46, 0.2, 0.04, lens);
          box(s * 0.8, 2.54, -2.95, 0.31, 0.09, 0.025, hot ? white : lens);
          for (const z of [-1.88, 1.96]) {
            box(s * 1.01, 0.04, z, 0.28, 0.78, 0.8, ink);
            box(s * 1.16, 0.21, z, 0.035, 0.42, 0.45, 0xaec3cb);
            box(s * 1.19, 0.31, z, 0.025, 0.22, 0.23, 0x394b5b);
          }
        }
        if (v.doorOpen) {
          box(v.doorOpen * 1.56, 0.46, 2, 1.1, 0.71, 0.12, white);
          box(v.doorOpen * 1.56, 1.17, 2, 1.08, 0.85, 0.1, glass, 0.85);
        }
      },
    );
  }
  stretcher(cot) {
    const level = Math.round(cot.height * 24),
      fold = Math.round((cot.fold || 0) * 10);
    return this.mesh('cot:' + level + ':' + fold, (box) => {
      const h = level / 24,
        base = Math.max(0, ((h - 0.16) * fold) / 10);
      const gold = 0xffb92b,
        steel = 0xccdfed,
        rubber = 0x162b44;
      box(0, h - 0.105, 0, 0.72, 0.11, 2.14, 0x008796);
      box(0, h - 0.028, 0, 0.66, 0.04, 2.11, 0xe5f7f9);
      box(0, h + 0.01, 0.77, 0.52, 0.077, 0.4, 0xd1e9ed, 0.88);
      for (const s of [-1, 1]) {
        box(s * 0.302, h - 0.09, 0, 0.06, 0.07, 2.34, gold);
        box(s * 0.36, h + 0.17, 0, 0.042, 0.052, 1.28, gold);
        for (const e of [-1, 1]) {
          box(s * 0.36, h - 0.07, e * 0.6, 0.042, 0.25, 0.042, steel);
          box(s * 0.302, h - 0.09, e * 1.11, 0.073, 0.071, 0.21, rubber);
          const post = h - base - 0.22;
          if (post > 0.02) {
            box(s * 0.26, base + 0.11, e * 0.65, 0.045, post, 0.055, gold, 1, -e * 1.17);
            box(s * 0.26, base + 0.085, e * 0.65, 0.05, 0.09, 0.05, steel);
            box(s * 0.26, base + 0.012, e * 0.65, 0.072, 0.112, 0.128, rubber);
          }
        }
        if (h - base > 0.24) box(s * 0.26, base + 0.15, 0, 0.05, 0.04, 1.49, steel);
      }
    });
  }
  // Local joint positions are in metres. Civilian, medic and officer share the
  // same proportions and gait. Extra facial and clothing details are for close views.
  human(p, near = true, directing = false) {
    const f = p.fall,
      kneel = Math.round((p.kneel || 0) * 9),
      tint = p.tint;
    const traffic = !!p.traffic,
      radio = traffic && !!p.radio,
      signal = traffic && directing && !radio;
    const inspect = traffic && !!p.inspecting && !radio && !signal;
    const service = traffic && (!!p.repairing || kneel > 0) && !radio && !signal;
    const guide = signal && p.go ? Math.sign(p.guideSide || 0) : 0;
    const wave = signal && p.go ? Math.round(10 * Math.max(0, Math.min(1, p.wave || 0))) : -1;
    const count = near ? 20 : 10;
    const frame = f
      ? f.age < f.duration
        ? Math.round((16 * f.age) / f.duration)
        : 16 + Math.round(24 * Math.min(1, Math.max(0, (f.age - f.duration - 0.9) / 1.2)))
      : signal || p.hidden || p.idle || (p.node && !p.crossing) || kneel
        ? -1
        : Math.floor((p.stride * count) / (Math.PI * 2)) % count;
    const id = [
      'body',
      near,
      tint,
      !!f,
      frame,
      kneel,
      !!p.carry,
      !!p.onCot,
      !!p.parcel,
      traffic,
      signal,
      radio,
      wave,
      guide,
      inspect,
      service,
    ].join(':');
    return this.mesh(id, (box, face) => {
      const police = tint === 6,
        medic = tint === 7,
        uniform = police || medic;
      const skin = [0xe3a370, 0x98563a, 0xc38356, 0xf0b88d, 0x744433, 0xb97750, 0xd89562, 0xb67652][
        tint
      ];
      const shirt = [
        0xc64642, 0x1d9386, 0xf3a923, 0x875fba, 0x6286c0, 0xd66c8e, 0x223253, 0x05777b,
      ][tint];
      const pants = [
        0x2a394e, 0x252034, 0x3e5370, 0x283450, 0x354156, 0x26324b, 0x18223a, 0x16324a,
      ][tint];
      const hair = [0x422626, 0x201822, 0x271819, 0x914930, 0x231b27, 0x493025, 0x33262a, 0x261c21][
        tint
      ];
      const accent = medic ? 0xd9fa58 : police ? 0xa3c4e8 : 0xe7e2d9;
      const sides = near ? 8 : 4;
      const lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
      const plus = (a, x, y, z) => [a[0] + x, a[1] + y, a[2] + z];
      // Tapered elliptical sections follow the bone, with directional shading.
      function segment(a, b, w, d, col, taper = 1, n = sides) {
        const dx = b[0] - a[0],
          dy = b[1] - a[1],
          dz = b[2] - a[2];
        const length = Math.hypot(dx, dy, dz),
          yz = Math.hypot(dy, dz);
        if (length < 0.0001) return;
        const sy = yz ? dy / yz : 1,
          sz = yz ? dz / yz : 0;
        const ring = (i, c, r) => {
          const phi = ((i + 0.5) * 2 * Math.PI) / n,
            u = Math.cos(phi) * w * r,
            v = Math.sin(phi) * d * r;
          return plus(
            c,
            (u * yz) / length,
            ((-u * dx) / length) * sy - v * sz,
            ((-u * dx) / length) * sz + v * sy,
          );
        };
        let l = ring(0, a, 1),
          h = ring(0, b, taper);
        for (let i = 1; i <= n; i++) {
          const m = ring(i, a, 1),
            k = ring(i, b, taper);
          const shade = 0.84 + 0.17 * Math.sin((2 * Math.PI * i) / n + 0.85);
          face(l, m, k, h, col, shade);
          if (i % 2 === 0) {
            face(a, ring(i - 2, a, 1), l, m, col, 0.77);
            face(b, ring(i - 2, b, taper), h, k, col, 1.04);
          }
          l = m;
          h = k;
        }
      }
      const smooth = (t) => t * t * (3 - 2 * t);
      const down = f ? Math.min(1, frame / 16) : 0,
        up = f ? Math.max(0, (frame - 16) / 24) : 0;
      const sit = smooth(Math.min(1, up * 2)),
        stand = smooth(Math.max(0, up * 2 - 1));
      const lean = down * down * (1 - sit),
        bend = sit - stand,
        k = kneel / 9;
      const phase = (frame * 2 * Math.PI) / count;
      const walk = !f && frame >= 0 ? 1 : 0,
        swing = Math.sin(phase) * walk;
      const stride = uniform ? 0.36 : 0.3;
      const foot = [0, 0.1 + 0.065 * lean, -0.22 * (lean + bend)];
      const lift = (a, l, t) => plus(a, 0, l * Math.cos(t), -l * Math.sin(t));
      const knee = lift(foot, 0.395, 1.16 * lean - 0.54 * bend);
      const hip = f
        ? lift(knee, 0.4, 1.88 * lean + 1.6 * bend)
        : [0.017 * swing, 0.9 - 0.049 * swing * swing - 0.39 * k, -0.04 * k];
      const tilt =
        1.54 * lean - 0.53 * bend + 0.18 * Math.sin(down * Math.PI) - 0.55 * k - 0.052 * walk;
      const body = (x, y, z = 0) =>
        plus(
          hip,
          x,
          y * Math.cos(tilt) + z * Math.sin(tilt),
          z * Math.cos(tilt) - y * Math.sin(tilt),
        );
      if (p.parcel) box(0, 0.87, 0.34, 0.48, 0.38, 0.4, 0xc49b62);
      const shoulder = body(0, 0.5),
        neck = body(0, 0.592);
      const head = (x, y, z = 0) => body(x, 0.62 + y, z + 0.018);
      const slim = tint === 1 || tint === 3 || tint === 5;
      const breadth = slim ? 0.176 : 0.208;
      if (!p.onCot)
        segment(
          [0, 0.009, -0.87 * lean],
          [0, 0.015, -0.87 * lean],
          0.31 + 0.11 * lean,
          0.23 + 0.78 * lean,
          0x362e42,
        );
      segment(body(0, -0.055), body(0, 0.11), 0.163, 0.123, pants);
      segment(body(0, 0.07), body(0, 0.22), 0.18, 0.136, shirt, 0.92);
      segment(body(0, 0.21), shoulder, 0.166, 0.125, shirt, breadth / 0.16);
      segment(shoulder, body(0, 0.56), breadth, 0.136, shirt, 0.65);
      segment(body(0, 0.54), head(0, 0.047), 0.066, 0.069, skin);
      segment(head(0, -0.003, 0.022), head(0, 0.096), 0.072, 0.074, skin, 1.4);
      segment(head(0, 0.094), head(0, 0.179, -0.005), 0.102, 0.11, skin, 0.98);
      segment(head(0, 0.165, -0.006), head(0, 0.25, -0.016), 0.114, 0.127, hair, 0.72);
      if (near) {
        segment(head(0, 0.07, -0.075), head(0, 0.196, -0.064), 0.092, 0.057, hair, 1.03);
        for (const s of [-1, 1]) {
          segment(head(s * 0.097, 0.073), head(s * 0.099, 0.131), 0.016, 0.022, skin);
          segment(
            head(s * 0.042, 0.109, 0.092),
            head(s * 0.042, 0.124, 0.092),
            0.018,
            0.01,
            0x30222a,
          );
          segment(head(s * 0.043, 0.135, 0.094), head(s * 0.043, 0.143, 0.094), 0.024, 0.009, hair);
        }
        segment(head(0, 0.075, 0.106), head(0, 0.12, 0.098), 0.017, 0.021, skin, 0.58);
        segment(head(0, 0.041, 0.102), head(0, 0.049, 0.102), 0.025, 0.009, 0x804137);
        if (slim) segment(head(0, -0.07, -0.108), head(0, 0.18, -0.087), 0.094, 0.061, hair, 1.14);
        if (slim)
          for (const s of [-1, 1])
            segment(
              head(s * 0.093, 0.015, -0.03),
              head(s * 0.081, 0.183, -0.014),
              0.037,
              0.071,
              hair,
            );
        if (tint === 0 || tint === 2)
          segment(head(-0.055, 0.17, 0.076), head(0.014, 0.25, 0.047), 0.06, 0.053, hair, 1.32);
        if (tint === 0)
          segment(head(0, -0.014, 0.032), head(0, 0.028, 0.026), 0.074, 0.069, hair, 1.16);
        if (tint === 3 || medic)
          segment(head(0, 0.18, -0.121), head(0, 0.29, -0.133), 0.064, 0.064, hair, 0.84);
        if (tint === 4) segment(head(0, 0.167), head(0, 0.239), 0.112, 0.121, hair, 0.9);
        segment(body(0, 0.52), body(0, 0.568), 0.109, 0.114, uniform ? pants : accent, 0.82);
        if (tint === 0 || tint === 4) {
          segment(body(0, 0.105, 0.126), body(0, 0.5, 0.142), 0.015, 0.015, pants);
          segment(body(-0.079, 0.36, 0.12), body(-0.079, 0.455, 0.134), 0.049, 0.022, shirt, 0.97);
        }
        if (tint === 2 || tint === 3)
          segment(body(0, 0.355), body(0, 0.395), breadth, 0.16, accent);
        if (uniform) {
          segment(body(0, 0.04), body(0, 0.102), 0.185, 0.135, 0x151f2c);
          segment(body(0, 0.335), body(0, 0.389), breadth, 0.16, accent);
          if (police) {
            segment(head(0, 0.17), head(0, 0.256), 0.124, 0.132, pants, 0.92);
            segment(head(0, 0.16, 0.078), head(0, 0.18, 0.078), 0.116, 0.107, 0x14203c);
            segment(head(0, 0.19, 0.117), head(0, 0.238, 0.117), 0.022, 0.014, 0xffc856);
            if (!traffic) box(0, 2.04, 0, 0.14, 0.15, 0.14, 0xff3853);
          }
        }
      }
      if (traffic) {
        // A reflective vest and cap stripe distinguish traffic duty from pursuit.
        segment(body(0, 0.11), body(0, 0.51), 0.194, 0.154, service ? 0xff9422 : 0xd3f637, 1.16);
        for (const y of [0.17, 0.33])
          segment(body(0, y), body(0, y + 0.045), 0.231, 0.181, 0xeaffff);
        for (const s of [-1, 1])
          for (const sign of [-1, 1])
            segment(
              body(s * 0.09, 0.36, sign * 0.161),
              body(s * 0.134, 0.516, sign * 0.13),
              0.024,
              0.021,
              0xeaffff,
            );
        segment(head(0, 0.19), head(0, 0.218), 0.128, 0.137, 0xe3f53f);
        if (near && police) {
          segment(body(-0.12, 0.39, 0.165), body(-0.12, 0.455, 0.165), 0.036, 0.019, 0x204e85);
          segment(body(0.1, 0.403, 0.17), body(0.1, 0.454, 0.17), 0.047, 0.015, 0xffce51);
        }
        if (service) {
          box(0.47, 0.04, 0.23, 0.38, 0.21, 0.29, 0xd96a19);
          box(0.47, 0.2, 0.23, 0.39, 0.05, 0.3, 0xffce48);
          box(0.47, 0.25, 0.23, 0.16, 0.055, 0.033, 0x293a52);
        }
      }
      for (const s of [-1, 1]) {
        const a = walk * Math.max(0, s * Math.cos(phase)),
          x = s * (signal ? 0.158 : 0.098);
        const ankle = f
          ? plus(foot, x * (1 + 0.8 * lean), 0, 0)
          : [x, 0.097 + 0.13 * a, stride * s * swing];
        const joint = plus(hip, x, 0, 0);
        const leg = Math.hypot(joint[1] - ankle[1], joint[2] - ankle[2]);
        const flex = Math.sqrt(Math.max(0.001, 0.407 ** 2 - (leg * 0.5) ** 2));
        let mid = plus(
          lerp(joint, ankle, 0.5),
          0,
          ((joint[2] - ankle[2]) * flex) / leg,
          ((ankle[1] - joint[1]) * -flex) / leg,
        );
        if (f) mid = plus(knee, x * (1 + 0.46 * lean), 0, 0);
        if (k) {
          mid = lerp(mid, [s * 0.15, s < 0 ? 0.098 : 0.5, s < 0 ? 0.04 : 0.35], k);
          ankle[2] = s < 0 ? -0.35 * k : 0.33 * k;
        }
        segment(joint, mid, 0.099, 0.113, pants, 0.73);
        segment(mid, ankle, 0.077, 0.082, pants, 0.73);
        if (medic) segment(lerp(mid, ankle, 0.56), lerp(mid, ankle, 0.69), 0.079, 0.08, accent);
        const shoe = uniform || tint % 2 === 0 ? 0x182131 : accent;
        segment(
          plus(ankle, 0, -0.064, 0.061),
          plus(ankle, 0, 0.038, 0.061),
          0.073,
          0.149,
          shoe,
          0.8,
        );
        if (near)
          segment(
            plus(ankle, 0, -0.086, 0.061),
            plus(ankle, 0, -0.062, 0.061),
            0.075,
            0.15,
            uniform ? 0x151a26 : 0xd3c9c1,
          );
        const arm = body(s * breadth, 0.484, -0.04 * s * swing);
        const spread = p.onCot ? 0.015 : 0.27 * Math.sin(Math.PI * down) + 0.148 * lean;
        const angle = tilt + 0.47 * Math.sin(Math.PI * down) + 0.24 * lean + 0.34 * bend;
        const elbow = plus(
          lift(arm, -0.29, angle),
          s * (0.034 + spread),
          0.05 * Math.abs(swing),
          -0.045 - s * swing * stride * 0.45,
        );
        const wrist = plus(
          lift(elbow, -0.25, angle + 0.17 + 0.46 * bend),
          s * (spread * 0.34 - 0.023),
          0.037 * Math.abs(swing),
          0.07 - s * swing * stride * 0.4,
        );
        if (signal) {
          // Keep the paddle upright in one hand. The free arm sweeps vehicles
          // through the opening, or raises a palm to stop them.
          const a = wave >= 0 ? 0.19 + wave * 0.113 : 1.48;
          if (s === (guide || -1)) {
            elbow.splice(0, 3, s * 0.461, 1.475, 0.077);
            wrist.splice(0, 3, s * 0.569, 1.679, 0.178);
          } else if (guide) {
            elbow.splice(0, 3, s * 0.465, 1.41, 0.09);
            wrist.splice(
              0,
              3,
              s * (0.707 - 0.07 * Math.sin(a)),
              1.41 + 0.08 * Math.sin(a),
              0.13 + 0.105 * Math.cos(a),
            );
          } else {
            elbow.splice(0, 3, 0.46, 1.348, 0.093);
            wrist.splice(0, 3, 0.46 + 0.244 * Math.cos(a), 1.348 + 0.244 * Math.sin(a), 0.17);
          }
        } else if (radio && s > 0) {
          elbow.splice(0, 3, 0.34, 1.3, 0.16);
          wrist.splice(0, 3, 0.16, 1.67, 0.17);
          box(0.16, 1.74, 0.18, 0.095, 0.18, 0.07, 0x1b2539);
          box(0.16, 1.85, 0.18, 0.012, 0.13, 0.012, 0x19202a);
        } else if (inspect) {
          elbow.splice(0, 3, s * 0.25, 1.16, 0.16);
          wrist.splice(0, 3, s * 0.12, 1.32, 0.33);
          if (s < 0) {
            box(0, 1.23, 0.36, 0.25, 0.27, 0.037, 0x27334b);
            box(0, 1.25, 0.34, 0.2, 0.21, 0.016, 0x9ededd);
            box(0, 1.26, 0.385, 0.2, 0.19, 0.015, 0x184c66);
            for (let j = 0; j < 3; j++)
              box(-0.02, 1.29 + j * 0.05, 0.397, 0.13, 0.018, 0.01, 0x63ffd0);
          }
        } else if (service) {
          elbow.splice(0, 3, s * 0.26, 1.13 - 0.36 * k, 0.22 + 0.15 * k);
          wrist.splice(0, 3, s * 0.18, 1.06 - 0.56 * k, 0.46 + 0.12 * k);
          if (s > 0) box(wrist[0], wrist[1] - 0.03, wrist[2], 0.056, 0.055, 0.29, 0xcddce3);
        } else if (p.carry) {
          elbow.splice(0, 3, s * 0.306, 0.998 - k * 0.52, 0.067 + k * 0.22);
          wrist.splice(0, 3, s * 0.3, 0.808 - k * 0.66, 0.226);
        } else if (k) {
          const reach = lerp(wrist, [s * 0.14, 0.29, 0.69], k);
          for (let j = 0; j < 3; j++) wrist[j] = reach[j];
        }
        segment(arm, elbow, 0.076, 0.084, slim ? skin : shirt, 0.72);
        segment(arm, lerp(arm, elbow, slim ? 0.46 : 0.76), 0.09, 0.098, shirt, 0.85);
        segment(elbow, wrist, 0.056, 0.061, uniform || tint === 4 ? shirt : skin, 0.71);
        if (medic) segment(lerp(arm, elbow, 0.49), lerp(arm, elbow, 0.66), 0.088, 0.093, accent);
        if (signal) {
          segment(lerp(elbow, wrist, 0.51), wrist, 0.063, 0.067, 0xeafafb, 0.82);
          const hand = lerp(elbow, wrist, 1.52);
          segment(wrist, hand, 0.056, 0.061, 0xffffff, 0.95);
          if (s === (guide || -1)) {
            const x = hand[0],
              y = hand[1] + 0.255,
              z = hand[2];
            segment(plus(hand, 0, -0.17, 0), plus(hand, 0, 0.23, 0), 0.022, 0.022, 0x141f38);
            segment([x, y, z - 0.033], [x, y, z + 0.033], 0.202, 0.202, 0xffffff);
            segment([x, y, z - 0.04], [x, y, z + 0.04], 0.174, 0.174, p.go ? 0x17d995 : 0xff293e);
            if (p.go) {
              box(x, y - 0.112, z, 0.048, 0.188, 0.087, 0xffffff);
              for (const sign of [-1, 1])
                segment(
                  [x, y + 0.107, z],
                  [x + sign * 0.086, y + 0.015, z],
                  0.027,
                  0.052,
                  0xffffff,
                );
            } else box(x, y - 0.028, z, 0.25, 0.056, 0.087, 0xffffff);
          }
        } else
          segment(
            wrist,
            plus(wrist, 0, -0.115, 0.018),
            0.047,
            0.056,
            medic ? 0x61d9ef : skin,
            0.75,
          );
      }
    });
  }
  build(g) {
    let i = 0;
    this.nBulbs = 0;
    this.spill.fill(0);
    this.lightRange = [3600, 3600];
    const add = (obj, mesh) => {
      const yaw = obj.fall?.yaw ?? obj.yaw,
        c = Math.cos(yaw),
        s = Math.sin(yaw);
      if (i + mesh.length > this.data.length) {
        const larger = new Float32Array(this.data.length * 2);
        larger.set(this.data);
        this.data = larger;
      }
      const out = this.data,
        altitude = (below(obj) ? 0 : Harbor.elevation(obj.x, obj.z)) + (obj.lift || 0);
      const pitch = obj.motion?.pitch || 0,
        roll = obj.motion?.roll || 0,
        bounce = obj.motion?.bounce || 0;
      const b = roadSpan(obj.x, obj.z);
      const t = b ? (b.axis ? obj.x : obj.z) - b.mid : 0;
      const slope = b ? (rise(t + 0.1) - rise(t - 0.1)) * 5 : 0;
      for (let k = 0; k < mesh.length; k += 7) {
        const dx = mesh[k] * c + mesh[k + 2] * s,
          dz = mesh[k + 2] * c - mesh[k] * s;
        out[i++] = obj.x + dx;
        out[i++] =
          Math.max(0.018, mesh[k + 1] + bounce + mesh[k + 2] * pitch - mesh[k] * roll) +
          altitude +
          slope * (b?.axis ? dx : dz);
        out[i++] = obj.z + dz;
        out[i++] = mesh[k + 3];
        out[i++] = mesh[k + 4];
        out[i++] = mesh[k + 5];
        out[i++] = 3;
      }
    };
    const range = (v) => (v.x - g.x) ** 2 + (v.z - g.z) ** 2;
    if (g.duty) {
      const { posts, bay: b, depart } = g.duty;
      if (depart && range(depart) < 6400) add(depart, this.auto(depart, false));
      for (const p of posts) if (!p.hidden && range(p) < 3600) add(p, this.human(p, true));
      if (range(b) < 8100) {
        add(b.officer, this.human(b.officer, true, !b.checking));
        const step = Math.round(b.open * 8);
        add(
          b,
          this.mesh('bay-gate' + step, (box) => {
            box(2, 0.02, 0, 0.42, 1.28, 0.5, 0x1c3352);
            box(2, 1.31, 0, 0.33, 0.21, 0.34, step >= 7 ? 0x45ffc6 : 0xff553f);
            for (let j = 0; j < 14; j++) {
              const angle = (step * Math.PI) / 16;
              box(
                2 - (j + 0.5) * 0.28 * Math.cos(angle),
                1 + (j + 0.5) * 0.28 * Math.sin(angle),
                0,
                0.3,
                0.29,
                0.16,
                j % 2 ? 0xffffff : 0xe42a49,
              );
            }
            for (const z of [-3, -8, -13]) box(-2, 0.02, z, 0.22, 0.56, 0.24, 0xff9b2e);
            box(0, 0.035, -3.5, 3.7, 0.03, 0.2, 0xffe673);
          }),
        );
      }
    }
    for (const node of Signals.nodes) {
      if (range(node) > 115 * 115) continue;
      for (const axis of [0, 1])
        for (const sign of [-1, 1]) {
          const arm = {
            x: node.x - (axis ? 15 * sign : 0),
            z: node.z - (axis ? 0 : 15 * sign),
            yaw: axis ? (sign * Math.PI) / 2 : sign === 1 ? 0 : Math.PI,
          };
          add(arm, this.signal(Signals.phase(g.t || 0, axis, node.x, node.z, g.life)));
        }
    }
    for (const v of g.patrol?.units || []) {
      if (v.visible && range(v) < 22500) {
        add(v, this.auto(v, false));
        this.lights(v, range(v));
      }
      if (v.officer && range(v.officer) < 8100) add(v.officer, this.human(v.officer));
    }
    if (g.life) {
      globalThis.Trips?.mesh(this, g, add, range);
      CityScene.draw(this, g, add, range);
      if (g.aidCall?.unit) add(g.aidCall.unit, this.auto(g.aidCall.unit, false));
      for (const control of g.life.trafficPolice?.units || []) {
        if (control.vehicle !== false && control.visible !== false && range(control) < 22500) {
          add(control, this.auto(control, false));
          if (!trafficService(control) && control.fleetType !== 'motorcycle')
            this.lights(control, range(control));
          if (control.winchTarget) {
            const cable = trafficCable(control);
            if (cable) {
              const span = Math.round(cable.len * 2) * 0.5;
              add(
                cable,
                this.mesh('winch:' + span, (box) =>
                  box(0, 0.93, span / 2, 0.064, 0.064, span, 0xf9bd45),
                ),
              );
            }
          }
        }
        if (control.officer && range(control.officer) < 8100)
          add(
            control.officer,
            this.human(control.officer, range(control.officer) < 3600, trafficDirecting(control)),
          );
        if (control.node && range(control.node) < 8100)
          policeArrows(control, (x, z, yaw) => {
            add(
              { x, z, yaw },
              this.mesh('traffic-go', (_, face) => {
                for (const shift of [0, 1.9])
                  for (const s of [-1, 1]) {
                    const point = (u, v) => [s * u, 0.073, v + shift];
                    face(
                      point(0, 0.78),
                      point(1.2, -0.24),
                      point(1.2, -0.81),
                      point(0, 0.21),
                      0x58f99b,
                    );
                  }
              }),
            );
          });
      }
      for (const b of g.life.trafficPolice?.barriers || [])
        if (range(b) < 22500) add(b, this.roadWorks(b));
      for (const unit of g.life.rescues || []) {
        if (range(unit) < 22500) {
          add(unit, this.ambulance(unit));
          this.lights(unit, range(unit));
        }
        if (unit.sceneOfficer && range(unit.sceneOfficer) < 9000) {
          const officer = unit.sceneOfficer;
          add(officer, this.human(officer));
          if (officer.idle)
            add(
              officer,
              this.mesh('incident-cones', (box) => {
                for (const s of [-1, 1]) {
                  box(1.15 * s, 0.01, 0.48, 0.44, 0.08, 0.44, 0x292733);
                  for (let k = 0; k < 5; k++)
                    box(
                      1.15 * s,
                      0.09 + k * 0.13,
                      0.48,
                      0.34 - k * 0.052,
                      0.13,
                      0.34 - k * 0.052,
                      k === 2 ? 0xffffff : 0xff6428,
                    );
                }
              }),
            );
        }
        if (unit.medic && range(unit.medic) < 9000) add(unit.medic, this.human(unit.medic));
        if (unit.partner && range(unit.partner) < 9000) add(unit.partner, this.human(unit.partner));
        if (unit.handoff && range(unit.handoff) < 9000) add(unit.handoff, this.human(unit.handoff));
        if (unit.phase === 'care' && unit.medic && range(unit.medic) < 3600) {
          const kit = {
            ...localPoint(unit.medic, 0.65, 0.1),
            yaw: unit.medic.yaw,
            lower: unit.lower,
          };
          add(
            kit,
            this.mesh('medical-kit', (box) => {
              box(0, 0.05, 0, 0.4, 0.25, 0.32, 0x166f78);
              box(0, 0.3, 0, 0.23, 0.025, 0.07, 0xd7eff0);
              box(0, 0.307, 0, 0.07, 0.025, 0.21, 0xd7eff0);
            }),
          );
        }
        const cot = unit.cot;
        if (cot && range(cot) < 9000) {
          add(cot, this.stretcher(cot));
          const patient = {
            ...localPoint(cot, 0, -1.08),
            yaw: cot.yaw + Math.PI,
            lower: unit.lower,
            lift: cot.height - 0.045,
          };
          add(patient, this.human(unit.patient));
          add(
            { ...cot, lift: cot.height + 0.14 },
            this.mesh('patient-blanket', (box) => {
              box(0, 0, -0.13, 0.59, 0.1, 1.3, 0x52bdc9, 0.92);
            }),
          );
        }
      }
      for (const gate of g.life.gates || [])
        if (range(gate) < 14400) {
          add(gate, this.barrier(gate));
          if (gate.entry) {
            const lamp = gate.lamp,
              n = gate.segments;
            add(
              gate,
              this.mesh('pass-panel-' + lamp + n, (box) => {
                // Mount the lane indicator on the booth side of the arm.
                box(10.12, 1.75, 0, 0.14, 1.93, 0.14, 0x293442);
                box(10.12, 2.15, 0, 0.67, 1.64, 0.42, 0x10172a);
                for (const [i, color] of ['red', 'amber', 'green'].entries()) {
                  const y = 3.3 - i * 0.48;
                  box(
                    10.12,
                    y,
                    -0.25,
                    0.37,
                    0.34,
                    0.11,
                    lamp === color ? [0xff2842, 0xffb21a, 0x22ff92][i] : 0x34415a,
                  );
                  box(10.12, y + 0.36, -0.32, 0.54, 0.055, 0.31, 0x1f2a3c);
                }
                const light = lamp === 'green' ? 0x32ff99 : lamp === 'amber' ? 0xffc02a : 0xff3959;
                if (lamp === 'red') box(5.4, 4.86, 1.24, 1.04, 0.23, 0.08, light);
                else {
                  for (let i = 0; i < 4; i++)
                    for (const side of [-1, 1])
                      box(5.4 + side * i * 0.14, 4.63 + i * 0.14, 1.24, 0.2, 0.19, 0.08, light);
                  box(5.4, 4.7, 1.24, 0.17, 0.8, 0.08, light);
                }
                box(5.4, 3.94, 1.4, 2.2, 0.44, 0.3, 0x152438);
                for (let i = 0; i < 6; i++)
                  box(4.54 + i * 0.34, 4.03, 1.21, 0.27, 0.25, 0.06, i < n ? 0x62ffce : 0x3a4d5d);
              }),
            );
          }
          const p = gate.officer;
          if (p && range(p) < 6400) {
            add(p, this.human(p, true, p.idle && !p.inspecting && !gate.broken));
            if (p.scan)
              add(
                p,
                this.mesh('pass-reader-' + p.readFrame, (box) => {
                  box(0.09, 1.07, 0.43, 0.31, 0.23, 0.08, 0x10263a);
                  box(0.09, 1.1, 0.48, 0.24, 0.16, 0.02, 0x69e0ce);
                  box(0.09, 1.1 + p.readFrame * 0.018, 0.495, 0.25, 0.025, 0.015, 0xff4054);
                }),
              );
            const lit = g.settings?.timeOfDay === 'night' || g.darkness > 0.42;
            add(
              gate,
              this.mesh('toll-rate-' + lit, (box) => {
                // Fixed fare in the existing gantry frame. Reuse the mesh at every plaza.
                box(5.4, 5.72, 1.22, 3.22, 1.39, 0.18, 0x0a1e31);
                const digits = [
                  '111 111 110',
                  '100 100 101',
                  '111 100 110',
                  '001 100 101',
                  '111 111 101',
                ];
                for (let y = 0; y < 5; y++)
                  for (let x = 0; x < 11; x++)
                    if (digits[y][x] === '1')
                      box(
                        4.15 + x * 0.25,
                        6.83 - y * 0.235,
                        1.09,
                        0.205,
                        0.2,
                        0.1,
                        x < 3 ? 0xffcf53 : 0x96fff1,
                      );
                if (lit)
                  for (const k of [-1, 1]) {
                    box(k * 10.45, 1.59, 2.4, 1.16, 1.13, 0.1, 0xffdf91);
                    box(k * 10.45, 2.96, 2.32, 1.45, 0.12, 0.48, 0xfff5c9);
                    box(k * 9.79, 1.58, 5, 0.055, 1.18, 3.46, 0xffe3a4);
                    box(k * 9.65, 5.52, 5, 0.48, 0.16, 5.4, 0xffeab2);
                  }
              }),
            );
          }
        }
      for (const v of g.life.cars)
        if (range(v) < 12544) {
          const signal =
            v.turnSignal ||
            (v.shoulder && Math.sign(v.shoulder)) ||
            (v.change && Math.sign(v.change.to - v.change.from)) ||
            v.arc?.dir ||
            0;
          v.indicator = Math.floor(g.t * 3) % 2 ? (v.trafficFault === 'fuel' ? 2 : signal) : 0;
          add(
            v,
            CityScene.vehicle(this, g, v) ||
              this.auto(g.duty?.units.get(v) || v, v.flagged ? 2 : false),
          );
        }
      for (const v of g.life.parked)
        if (range(v) < 10000) add(v, this.auto(g.duty?.units.get(v) || v, range(v) < 1800));
      for (const p of g.life.people) {
        const d = range(p);
        if (!p.hidden && d < 4900) {
          add(p, this.human(p, d < 576));
          if (g.cityLife?.enabled && p.routine?.kind === 'return' && !p.fall && d < 900)
            add(
              p,
              this.mesh('market-bag', (box) => {
                box(0.32, 0.5, 0, 0.24, 0.33, 0.2, 0xf0aa45);
                box(0.32, 0.83, 0, 0.12, 0.08, 0.045, 0x85542e);
              }),
            );
          if (
            !p.fall &&
            d < 576 &&
            g.settings?.rain &&
            g.living?.weatherFX !== false &&
            p.tint % 3 !== 0
          ) {
            add(
              p,
              this.mesh('umbrella-' + (p.tint % 3), (box) => {
                box(0, 1.79, 0, 0.08, 0.48, 0.08, 0x425362);
                box(0, 2.22, 0, 0.86, 0.1, 0.86, [0x435e72, 0xb7985f, 0x657d74][p.tint % 3]);
                box(0, 2.32, 0, 0.5, 0.095, 0.5, 0x7a8d94);
              }),
            );
          }
        }
      }
      if (g.parkedPlayer && range(g.parkedPlayer) < 14400)
        add(g.parkedPlayer, this.auto(g.parkedPlayer, true));
    }
    if (g.settings?.effects !== false)
      for (const mark of g.tyreMarks || []) {
        if (range(mark) > 6400 || g.t - mark.age > 8) continue;
        const shade = g.t - mark.age > 5 ? 0x272738 : 0x1b202b;
        add(
          mark,
          this.mesh('tyremark' + shade, (box) => {
            for (const side of [-1, 1]) box(side * 0.76, 0.023, -1.32, 0.16, 0.01, 0.85, shade);
          }),
        );
      }
    return this.data.subarray(0, i);
  }
}

// The city and nearby actors each use one draw call per camera.
// A stopped driver can see the actual crew in close-up. The rear-view
// mirror, police, toll controls and reduced-motion setting take priority.
function rescueInset(g, w, h) {
  if (
    !g.seated ||
    !g.stopped ||
    g.reverse ||
    g.patrol?.active ||
    g.tollGate ||
    g.settings?.reducedMotion ||
    g.settings?.quality === 'low' ||
    !g.life?.rescues?.length
  )
    return null;
  const phone = w < 660 || w < h;
  if (phone && h < 620) return null;
  let focus = null,
    nearest = 42;
  for (const unit of g.life.rescues) {
    if (
      !unit.medic ||
      !['walk', 'care', 'lift', 'carry', 'load', 'unload', 'admit'].includes(unit.phase)
    )
      continue;
    const subject = unit.cot || (unit.phase === 'care' ? unit.patient : unit.medic);
    const range = Math.hypot(g.x - subject.x, g.z - subject.z);
    if (range >= nearest) continue;
    const width = phone ? Math.min(w * 0.58, h * 0.26) : Math.min(h * 0.36, w * 0.27);
    const height = width * 0.54;
    const angle =
      unit.phase === 'load' || unit.phase === 'unload'
        ? unit.yaw + 0.55
        : Math.atan2(subject.x - g.x, subject.z - g.z);
    focus = {
      x: subject.x,
      z: subject.z,
      lower: unit.lower,
      angle,
      width,
      height,
      left: (w - width) / 2,
      top: phone ? h * 0.307 : h * 0.03,
    };
    nearest = range;
  }
  return focus;
}
class CityMesh {
  constructor(canvas = document.createElement('canvas')) {
    this.canvas = canvas;
    const gl = (this.gl = canvas.getContext('webgl', {
      alpha: true,
      antialias: true,
      premultipliedAlpha: true,
    }));
    if (!gl) throw Error('WebGL unavailable');
    const program = (this.program = gl.createProgram());
    function shader(type, src) {
      if (type === gl.FRAGMENT_SHADER && globalThis.CityWeather)
        src = globalThis.CityWeather.shader(src);
      const obj = gl.createShader(type);
      gl.shaderSource(obj, src);
      gl.compileShader(obj);
      if (!gl.getShaderParameter(obj, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(obj));
      gl.attachShader(program, obj);
    }
    shader(
      gl.VERTEX_SHADER,
      `
   attribute vec3 pos,paint;
   attribute float material;
   uniform vec4 camera, lens;
   uniform float pointScale,windTime,clipBias;
   varying highp vec3 world;
   varying mediump vec3 tint;
   varying mediump float kind;
   void main(){
    vec2 offset=pos.xz-camera.xy;
    if(windTime>0.&&material==7.){
     offset.x+=.028*pos.y*sin(windTime*1.45+pos.z*.08);
    }
    float z=dot(offset,camera.zw);
    float x=dot(offset,vec2(camera.w,-camera.z));
    gl_Position=vec4(x*lens.x,(pos.y-lens.z)*lens.y+lens.w*z,(1.001+clipBias)*z-.46,z);
    gl_PointSize=clamp((material-8.)*pointScale/max(.1,z),1.,160.);
    world=pos;tint=paint;kind=material==7.?0.:material;
   }`,
    );
    shader(
      gl.FRAGMENT_SHADER,
      `
   precision highp float;
   varying vec3 world;
   varying mediump vec3 tint;
   varying mediump float kind;
   uniform vec4 camera;
   uniform vec2 car;
   uniform vec4 patrolLight,medicLight;
   uniform float clock; uniform float north;
   vec3 reflected(vec4 lamp,vec3 hue){
    vec3 d=world-lamp.xyz;
    float falloff=max(0.,1.-dot(d,d)/39.);
    return hue*(.23*abs(lamp.w)*falloff*falloff);
   }
   void main(){
    if(kind==6.&&north>0.)discard;
    if(kind>8.){
     vec2 p=gl_PointCoord*2.-1.;
     float q=dot(p,p);
     float glow=max(0.,1.-q);
     gl_FragColor=vec4(tint*glow*glow/(1.+q*11.)+vec3(.86*max(0.,1.-q*41.)),0.);
     return;
    }
    vec2 p=world.xz;
    float dist=length(p-camera.xy);
    vec3 color=tint;
    if(kind<-.5){
     vec2 a=abs(mod(p+42.,84.)-42.);
     float lane=min(a.x,a.y),along=max(a.x,a.y);
     bool center=max(abs(p.x),abs(p.y))<39.;
     color=vec3(.125,.125,.208)+.028*cos(lane*.72);
     float grain=fract(sin(dot(floor(p*9.),vec2(12.9898,78.233)))*43758.5453);
     color+=vec3((grain-.5)*.027);
     vec2 patch=abs(mod(p+vec2(5.,11.),vec2(43.,37.))-vec2(21.5,18.5));
     if(lane<10.&&patch.x<.72&&patch.y<1.4)color*=.73;
     if(lane>11.&&!center){
      color=vec3(.39,.34,.45);
      if(lane<11.3)color=vec3(.96,.73,.59);
      if(min(mod(p.x,3.),mod(p.y,3.))<.055)color*=.77;
     }else if(center){
      float radius=length(p);
      if(abs(radius-19.)<.16||abs(radius-20.)<.1)color=vec3(.99,.69,.31);
      if(abs(radius-29.)<.15&&mod(atan(p.y,p.x)*16.,3.14159)<1.65)color=vec3(.75,.75,.87);
     }else if(along>12.){
      if(abs(lane-.21)<.085)color=vec3(1.,.69,.21);
      if(abs(lane-5.2)<.09&&mod(along,8.)<4.)color=vec3(.88,.83,.89);
      if(abs(lane-10.4)<.12)color=vec3(.93,.78,.68);
      if(along<15.&&mod(lane,1.8)<.92)color=vec3(.82,.78,.85);
     }
     vec2 radial=vec2(max(abs(p.x),abs(p.y))-168.,min(abs(p.x),abs(p.y)));
     float ring=abs(length(radial)-84.);
     if(ring<8.&&lane>11.){
      color=vec3(.13,.14,.23);
      if(ring<.18)color=vec3(1.,.7,.26);
      if(abs(ring-7.45)<.16)color=vec3(.45,.96,.95);
     }
     if(ring<.23&&lane<=11.&&mod(radial.y+abs(radial.x)*.31,4.)<2.4)color=vec3(.39,.91,.95);
     if(abs(radial.x)<16.&&radial.y<11.45){
      color=vec3(.085,.09,.17);
      if(abs(abs(radial.x)-.2)<.09)color=vec3(1.,.7,.25);
      if(abs(abs(radial.x)-10.5)<.16)color=vec3(.42,.9,1.);
     }
     if(north>0.&&p.y>610.&&p.y<=850.&&p.x>=-54.&&p.x<=222.){
      float road=min(min(abs(p.y-666.),abs(p.y-790.)),min(abs(p.x),abs(p.x-168.)));
      color=p.x>182.?vec3(.91,.73,.49):vec3(.24,.47,.35);
      if(p.x>218.+sin(p.y*.52+clock*.8))color=vec3(.56,.87,.82);
      if(road<13.8)color=vec3(.55,.54,.58);
      if(road<11.)color=vec3(.15,.16,.24)+grain*.026;
      if(road<.15)color=vec3(1.,.76,.22);
      if(abs(road-10.4)<.14||abs(road-5.4)<.1&&mod(p.x+p.y,6.)<3.)color=vec3(.87,.88,.89);
     }else if(p.y>=504.&&p.y<=610.&&p.x>=-54.&&p.x<=222.){
      float road=min(abs(p.y-546.),min(abs(p.x),abs(p.x-168.)));
      color=road<11.?vec3(.16,.15,.24):vec3(.27,.56,.47);
      if(road<.18)color=vec3(1.,.73,.17);
      if(abs(road-10.4)<.14)color=vec3(.84,.85,.9);
     }else if(max(abs(p.x),abs(p.y))>348.)color=vec3(.07,.38,.56)+.06*sin(p.x*.34+p.y*1.7)+.02*sin(p.y*4.);
     if(abs(max(abs(p.x),abs(p.y))-347.8)<.33&&(p.y<347.||min(abs(p.x),abs(p.x-168.))>10.))color=vec3(1.,.65,.17);
     if(abs(p.x)>347.){
      float lateral=abs(p.x)-392.;
      float radius=length(vec2(lateral,max(0.,abs(p.y)-312.)));
      float exitDist=abs(mod(p.y+126.,252.)-126.);
      bool gate=exitDist<11.&&abs(p.y)<300.;
      if(gate&&lateral< -16.){
       color=vec3(.14,.15,.23);
       if(exitDist<.18)color=vec3(1.,.72,.2);
       if(exitDist>10.35)color=vec3(.4,.93,.94);
      }
      if(radius<=17.){
       color=vec3(.105,.125,.19)+.018*cos(radius*1.3);
       bool crossRoad=abs(abs(p.y)-126.)<12.;
       if(radius<1.&&!gate&&!crossRoad)color=vec3(.23,.31,.36);
       if(abs(radius-1.23)<.14&&!gate&&!crossRoad)color=vec3(1.,.72,.19);
       if(crossRoad&&radius<2.&&mod(p.y,4.)<2.)color=vec3(.35,.94,.98);
       if(radius>16.25&&(!gate||lateral>0.))color=vec3(.35,.94,.98);
       if(min(abs(radius-6.1),abs(radius-11.1))<.12&&
          (abs(p.y)>312.||mod(p.y,10.)<5.))color=vec3(.94,.94,.95);
      }
     }
    }else{
     if(kind<3.5&&dot(p-car,camera.zw)<(kind>2.5?-3.5:-1.4)&&length(p-car)<14.)discard;
     if(kind>.5&&kind<2.5){
      float u=kind<1.5?p.x:p.y;
      vec2 cell=vec2(u/2.35,world.y/3.1);
      vec2 grid=fract(cell);
      float light=fract(sin(dot(floor(cell),vec2(11.13,37.92)))*731.47);
      if(grid.x>.16&&grid.y>.23&&grid.y<.85){
       color=light>.78?mix(vec3(.94,.41,.28),vec3(1.,.91,.51),light):mix(tint*.34,vec3(.21,.56,.76),.24+.33*light);
       if(world.y<3.)color=mix(color,vec3(.4,.93,1.),.46);
      }
      if(grid.y<.035)color*=.58;
      color*=.76+.24*smoothstep(0.,20.,world.y);
     }
    }
    if(kind>4.5&&kind<5.5)color=mix(tint,vec3(.53,.89,.93),.18+.16*sin(length(p-vec2(22.,22.))*7.-clock*2.2));
    if(patrolLight.w!=0.)color+=reflected(patrolLight,patrolLight.w<0.?vec3(1.,.045,.12):vec3(.04,.32,1.));
    if(medicLight.w!=0.)color+=reflected(medicLight,medicLight.w<0.?vec3(.035,.72,1.):vec3(.045,.26,1.));
    float haze=smoothstep(25.,320.,dist);
    gl_FragColor=vec4(mix(color,vec3(.99,.54,.52),haze*.94),1.);
   }`,
    );
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS))
      throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const data = [];
    function quad(a, b, c, d, color, kind = 0, shade = 1) {
      const rgb = [color >> 16, (color >> 8) & 255, color & 255].map((n) => (n * shade) / 255);
      for (const v of [a, b, c, a, c, d]) data.push(...v, ...rgb, kind);
    }
    function box(x, z, w, d, y, h, color, glass = false, kind = 0) {
      const a = x - w,
        b = x + w,
        l = z - d,
        r = z + d,
        t = y + h;
      for (const v of [l, r])
        quad(
          [a, y, v],
          [b, y, v],
          [b, t, v],
          [a, t, v],
          color,
          glass ? 1 : kind,
          v === l ? 1 : 0.82,
        );
      for (const u of [a, b])
        quad(
          [u, y, l],
          [u, y, r],
          [u, t, r],
          [u, t, l],
          color,
          glass ? 2 : kind,
          u === a ? 0.67 : 0.91,
        );
      quad([a, t, l], [a, t, r], [b, t, r], [b, t, l], color, kind, 1.18);
    }
    quad([-900, 0, -900], [900, 0, -900], [900, 0, 900], [-900, 0, 900], 0, -1);
    for (const { x, z, w, d, h, color, light } of District.blocks) {
      box(x, z, w, d, 0, h, color, true);
      box(x, z, w + 0.09, d + 0.09, h - 0.48, 0.42, light);
      box(x, z, w + 0.17, d + 0.17, 3.1, 0.27, light);
      if (h > 32) {
        box(x, z, w * 0.68, d * 0.68, h, h * 0.19, color, true);
        box(x, z, 0.21, 0.21, h * 1.19, 6, light);
      }
      if (h < 24) box(x, z, w * 0.54, d * 0.54, h, 2.3, 0x504466);
    }
    // Sunset Hospital occupies an existing plaza lot. The projecting canopy
    // leaves the original road and the ambulance bay unobstructed.
    {
      const { x, z } = hospital,
        navy = 0x112d4c,
        aqua = 0x32f3e0,
        white = 0xedf6fa;
      box(x, z - 0.17, 10.54, 0.25, 0, 7.76, white);
      box(x, z - 0.53, 10.56, 0.13, 7.42, 0.42, 0x008599);
      box(x, z - 0.48, 2.08, 0.07, 0, 3.78, 0x101731);
      for (const side of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
          const X = x + side * (3.57 + i * 2.68);
          box(X, z - 0.48, 1.18, 0.08, 0.38, 3.32, 0x205173);
          box(X, z - 0.59, 1.18, 0.045, 1.33, 0.13, aqua);
          box(X, z - 0.59, 0.046, 0.045, 0.38, 3.31, white);
        }
        box(x + side * 1.81, z - 0.65, 0.43, 0.11, 0, 3.45, 0x368ca2);
        box(x + side * 1.81, z - 0.78, 0.43, 0.025, 1.35, 0.15, white);
        box(x + side * 1.39, z - 0.78, 0.04, 0.035, 0, 3.45, aqua);
        box(x + side * 9.95, z - 0.5, 0.34, 0.18, 0, 7.45, 0xc1d6dd);
      }
      box(x, 42.6, 9, 4.03, 3.95, 0.36, navy);
      box(x, 42.6, 9.06, 4.08, 4.29, 0.13, aqua);
      box(x, 38.68, 9, 0.11, 4.42, 2.37, navy);
      box(x, 38.68, 9.06, 0.16, 6.79, 0.1, white);
      for (let i = -2; i <= 2; i++) box(x + i * 3.32, 41.77, 0.93, 0.14, 3.91, 0.08, 0xffedc6);
      const sign = (u, v, w, h, color) => {
        const l = x + u,
          r = l + w,
          b = v,
          t = v + h,
          d = 38.54;
        quad([l, b, d], [r, b, d], [r, t, d], [l, t, d], color);
      };
      box(x - 7.52, 38.53, 0.91, 0.035, 4.7, 1.82, 0x009da9);
      const letters = [
        '10001 01110 01111 11110 111 11111 01110 10000',
        '10001 10001 10000 10001 010 00100 10001 10000',
        '11111 10001 01110 11110 010 00100 11111 10000',
        '10001 10001 00001 10000 010 00100 10001 10000',
        '10001 01110 11110 10000 111 00100 10001 11111',
      ];
      for (let i = 0; i < 5; i++)
        for (let j = 0; j < letters[i].length; j++)
          if (letters[i][j] === '1') sign(-5.63 + j * 0.301, 6.07 - i * 0.3, 0.304, 0.303, white);
      for (const s of [-1, 1]) {
        box(x - 7.52 + s * 0.39, 38.48, 0.13, 0.015, 5.02, 1.19, white);
        box(x + s * 1.81, 43.62, 0.06, 2.9, 0.025, 0.014, aqua);
        box(x + s * 5.8, 36.84, 3.25, 0.06, 0.025, 0.014, 0xffc550);
      }
      box(x - 7.52, 38.48, 0.39, 0.015, 5.49, 0.26, white);
      for (let i = -3; i <= 3; i++) box(x + i * 0.43, 41.16, 0.12, 0.55, 0.026, 0.015, white);
    }
    for (const { x, z, h } of District.trees) {
      box(x, z, 0.24, 0.24, 0, h, 0x59374a);
      box(x, z, 1.9, 1.9, h * 0.6, 2.6, 0x12615f, false, 7);
      box(x, z, 1.28, 1.28, h * 0.6 + 2.5, 1.5, 0x389578, false, 7);
    }
    for (let i = -4; i <= 4; i++)
      for (let j = -4; j <= 4; j++)
        for (const side of [-1, 1]) {
          const x = i * 84 + side * 12,
            z = j * 84 + side * 16;
          if (
            Math.max(Math.abs(x), Math.abs(z)) < 40 ||
            Math.abs(z) > 349 ||
            onLoop(x, z, 1) ||
            (Math.abs(i) + Math.abs(j) === 2 && i * j === 0)
          )
            continue;
          box(x, z, 0.105, 0.105, 0, 6.8, 0x32274a);
          box(x - side, z, 1.18, 0.22, 6.72, 0.22, 0xffdd92);
          box(x, z, 0.14, 1.45, 4.4, 0.67, 0x149394);
        }
    for (let n = -345; n <= 345; n += 10)
      for (const sign of [-1, 1]) {
        if (sign < 0 || Math.min(Math.abs(n), Math.abs(n - 168)) > 14)
          box(n, sign * 349, 4.8, 0.25, 0, 0.82, 0x4f4564);
        if (!Highway.exits.some((z) => Math.abs(z - n) < 16))
          box(sign * 349, n, 0.25, 4.8, 0, 0.82, 0x4f4564);
      }
    for (const side of [-1, 1]) {
      const mid = 392 * side;
      // Electronic toll gantry. Keep both lanes open for two-way traffic.
      for (const z of Highway.exits) {
        const x = 361 * side;
        box(x, z, 3.5, 11.6, 5.7, 0.54, 0x193454);
        box(x, z, 3.56, 11.65, 6.2, 0.15, 0x35ecdc);
        for (const lane of [-1, 1]) {
          const u = z + lane * 10.45;
          box(x, u, 2.5, 0.54, 0, 5.7, 0x263957);
          box(x, u, 1.8, 0.58, 0.25, 1.12, 0xffad28);
          box(x, u, 1.8, 0.61, 1.37, 1.56, 0x459cba);
          box(x, u, 2.02, 0.7, 2.93, 0.22, 0xffdb86);
          for (const face of [-1, 1]) {
            const a = x + face * 3.6;
            box(a, z + lane * 5.4, 0.12, 1.16, 4.38, 1.3, 0x121934);
            const entry = lane === face;
            if (entry && face === -side) continue; // Live entry sign is attached to the gate.
            for (let n = 0; n < 4; n++)
              for (const sign of [-1, 1])
                box(
                  a + face * 0.14,
                  z + lane * 5.4 + sign * n * 0.14,
                  0.04,
                  0.105,
                  entry ? 4.63 + n * 0.14 : 4.92 + sign * n * 0.14,
                  0.19,
                  entry ? 0x32ff99 : 0xff3959,
                );
            if (entry) box(a + face * 0.14, z + lane * 5.4, 0.04, 0.085, 4.7, 0.8, 0x32ff99);
            else
              for (let n = -3; n <= 3; n++)
                box(
                  a + face * 0.14,
                  z + lane * 5.4 + n * 0.14,
                  0.04,
                  0.105,
                  4.92 - n * 0.14,
                  0.19,
                  0xff3959,
                );
          }
        }
        for (const face of [-1, 1]) {
          const a = x + face * 3.65;
          box(a, z, 0.13, 3.4, 4.15, 2.24, 0x103351);
          const letters =
            face === -side
              ? [
                  '111 111 100 100',
                  '010 101 100 100',
                  '010 101 100 100',
                  '010 101 100 100',
                  '010 111 111 111',
                ]
              : [
                  '111 101 111 111',
                  '100 101 010 010',
                  '110 010 010 010',
                  '100 101 010 010',
                  '111 101 111 010',
                ];
          letters.forEach((line, j) => {
            for (let i = 0; i < line.length; i++)
              if (line[i] === '1') {
                const u = a + face * 0.18,
                  v = z + face * (i - 7) * 0.36,
                  h = 5.84 - j * 0.34;
                quad(
                  [u, h, v - 0.18],
                  [u, h, v + 0.18],
                  [u, h + 0.34, v + 0.18],
                  [u, h + 0.34, v - 0.18],
                  0xffedab,
                );
              }
          });
        }
      }
      for (const z of Highway.exits)
        for (const s of [-1, 1]) {
          box(side * 361.5, z + s * 11, 13.5, 0.22, 0, 0.82, 0x475576);
          box(side * 361.5, z + s * 11, 13.5, 0.23, 0.82, 0.12, 0x64efff);
        }
      for (const r of [-17, 0, 17]) {
        const x = mid + side * r,
          w = r === 0 ? 0.94 : 0.22;
        for (let z = -312; z < 312; z += 4) {
          if ((r <= 0 && Highway.exit(z + 2)) || (r === 0 && Highway.crossover(z + 2))) continue;
          const h = r === 0 ? 0.68 : 1.04;
          for (const edge of [x - w, x + w])
            quad([edge, 0, z], [edge, 0, z + 4], [edge, h, z + 4], [edge, h, z], 0x495675, 4);
          quad(
            [x - w, h, z],
            [x + w, h, z],
            [x + w, h, z + 4],
            [x - w, h, z + 4],
            r ? 0x45dbef : 0xffbf44,
            4,
          );
          if (r === 0 && z % 40 === 0) {
            box(x, z, 0.15, 0.15, 0, 8, 0x394762);
            box(x, z, 4, 0.18, 8, 0.18, 0xffedac);
          }
        }
      }
      for (const end of [-1, 1])
        for (let k = 0; k < 24; k++) {
          const edge = (i, h) => [
            mid + 17 * Math.cos((i * Math.PI) / 24),
            h,
            end * (312 + 17 * Math.sin((i * Math.PI) / 24)),
          ];
          quad(edge(k, 0), edge(k + 1, 0), edge(k + 1, 1), edge(k, 1), k % 2 ? 0xffb632 : 0x39436b);
        }
    }
    for (const { mid, axis, color } of spans) {
      const pt = (u, t, y) => (axis ? [mid + t, y, u] : [u, y, mid + t]);
      const arch = (t) => rise(t) + 0.94 + 12 * Math.max(0, 1 - (t / 40) ** 2);
      for (const side of [-1, 1]) {
        const [x, , z] = pt(0, side * 16.35, 0);
        box(x, z, axis ? 0.35 : 11.45, axis ? 11.45 : 0.35, 0, 8.6, 0x454569);
        box(x, z, axis ? 0.42 : 11.45, axis ? 11.45 : 0.42, 1.1, 0.21, color);
        box(x, z, axis ? 0.44 : 11.45, axis ? 11.45 : 0.44, 5.8, 0.15, 0x86eeff);
      }
      for (const u of [-10, 0, 10]) {
        const [x, , z] = pt(u, 0, 0);
        box(x, z, axis ? 15.98 : 0.25, axis ? 0.25 : 15.98, 8.08, 0.22, 0xffedbd);
      }
      for (let t = -64; t < 64; t += 2) {
        const y = rise(t) + 0.025,
          h = rise(t + 2) + 0.025;
        const stripe = (u, w, lift, col) =>
          quad(
            pt(u - w, t, y + lift),
            pt(u + w, t, y + lift),
            pt(u + w, t + 2, h + lift),
            pt(u - w, t + 2, h + lift),
            col,
            4,
          );
        stripe(0, 11.45, 0, 0x25273e);
        if (t >= -16 && t < 16) stripe(0, 11.45, -0.38, 0x373958);
        for (const side of [-1, 1]) {
          const u = side * 11.45;
          stripe(side * 0.21, 0.085, 0.02, 0xffbf40);
          if (t % 8 === 0 || Math.abs(t % 8) === 2) stripe(side * 5.2, 0.09, 0.02, 0xfaf5ff);
          stripe(side * 10.5, 0.115, 0.02, 0xffecbc);
          const opening = t >= -16 && t < 16;
          quad(
            pt(u, t, opening ? y - 0.38 : 0),
            pt(u, t + 2, opening ? h - 0.38 : 0),
            pt(u, t + 2, h + 0.88),
            pt(u, t, y + 0.88),
            0x484969,
          );
          stripe(u, 0.24, 0.9, color);
          if (t < -40 || t >= 40) continue;
          const a = arch(t),
            b = arch(t + 2);
          quad(pt(u, t, a), pt(u, t + 2, b), pt(u, t + 2, b + 0.68), pt(u, t, a + 0.68), color);
          quad(
            pt(u - 0.25, t, a + 0.68),
            pt(u + 0.25, t, a + 0.68),
            pt(u + 0.25, t + 2, b + 0.68),
            pt(u - 0.25, t + 2, b + 0.68),
            color,
          );
          if (t % 4 === 0) {
            const [x, , z] = pt(u, t, y);
            box(x, z, 0.1, 0.1, y + 0.85, a - y - 0.85, 0xffebbf);
          }
        }
        if (Math.abs(t) <= 24 && t % 12 === 0) {
          const [x, , z] = pt(0, t, y);
          box(x, z, axis ? 0.35 : 11.52, axis ? 11.52 : 0.35, arch(t), 0.52, color);
          box(x, z, axis ? 0.2 : 3, axis ? 3 : 0.2, arch(t) - 0.09, 0.1, 0xfff5b4);
        }
      }
    }
    // Suspension towers, side rails and deck markings share the physics profile.
    for (const mid of Harbor.lanes) {
      const color = mid ? 0x2cdbeb : 0xff733c;
      const deck = (z) => Harbor.elevation(mid, z);
      const strip = (x, w, a, b, offset, col) => {
        const y = deck(a) + offset,
          t = deck(b) + offset;
        quad([x - w, y, a], [x + w, y, a], [x + w, t, b], [x - w, t, b], col, 4);
      };
      for (let z = 348; z < 504; z += 2) {
        strip(mid, 10, z, z + 2, 0, 0x262841);
        for (const sign of [-1, 1]) {
          strip(mid + sign * 0.18, 0.072, z, z + 2, 0.018, 0xffc955);
          if (z % 8 < 4) strip(mid + sign * 4.6, 0.085, z, z + 2, 0.018, 0xf2ebde);
          strip(mid + sign * 9, 0.13, z, z + 2, 0.025, 0xe1edf1);
          const x = mid + sign * 9.8;
          const y = deck(z),
            t = deck(z + 2);
          quad(
            [x, y - 0.4, z],
            [x, t - 0.4, z + 2],
            [x, t + 0.92, z + 2],
            [x, y + 0.92, z],
            0x494e71,
          );
          strip(x, 0.23, z, z + 2, 0.92, color);
          if (z % 8 === 0) box(x, z, 0.14, 0.14, y + 0.93, 0.28, 0xffffc0);
        }
      }
      for (const z of [380, 472]) {
        for (const sign of [-1, 1]) {
          const x = mid + sign * 10.5;
          box(x, z, 1.05, 1.55, 0, 34, color);
          box(x, z, 0.55, 1.61, 1, 32, 0x382d58);
          box(x, z, 0.67, 0.78, 34, 0.7, 0xfff8a7);
        }
        for (const y of [22, 30]) box(mid, z, 10.7, 1.05, y, 1.65, color);
      }
      for (const sign of [-1, 1]) {
        const x = mid + sign * 9.82;
        const cable = (z) =>
          z < 380
            ? 1.8 + (z - 348) * 0.975
            : z > 472
              ? 1.8 + (504 - z) * 0.975
              : 11 + 22 * ((z - 426) / 46) ** 2;
        for (let z = 348; z < 504; z += 2) {
          const a = cable(z),
            b = cable(z + 2);
          quad([x, a, z], [x, b, z + 2], [x, b + 0.39, z + 2], [x, a + 0.39, z], color);
          if (z % 4 === 0) box(x, z, 0.065, 0.065, deck(z), a - deck(z), 0xffeac8);
        }
      }
    }
    for (let i = -50; i < 222; i += 8) {
      if (Math.min(Math.abs(i), Math.abs(i - 168)) > 14) box(i, 504, 4, 0.35, 0, 0.8, 0x545077);
      box(i, 610, 4, 0.35, 0, 0.8, 0x545077, false, 6);
    }
    for (const x of [-54, 222]) box(x, 557, 0.35, 53, 0, 0.8, 0x545077);

    // Buildings retain their lots and collisions; these details sit on existing facades/roofs.
    const glyphs = {
      A: ['010', '101', '111', '101', '101'],
      B: ['110', '101', '110', '101', '110'],
      C: ['011', '100', '100', '100', '011'],
      D: ['110', '101', '101', '101', '110'],
      E: ['111', '100', '110', '100', '111'],
      F: ['111', '100', '110', '100', '100'],
      G: ['011', '100', '101', '101', '011'],
      H: ['101', '101', '111', '101', '101'],
      I: ['111', '010', '010', '010', '111'],
      J: ['001', '001', '001', '101', '010'],
      K: ['101', '101', '110', '101', '101'],
      L: ['100', '100', '100', '100', '111'],
      M: ['101', '111', '111', '101', '101'],
      N: ['101', '111', '111', '111', '101'],
      O: ['010', '101', '101', '101', '010'],
      P: ['110', '101', '110', '100', '100'],
      Q: ['010', '101', '101', '111', '011'],
      R: ['110', '101', '110', '101', '101'],
      S: ['011', '100', '010', '001', '110'],
      T: ['111', '010', '010', '010', '010'],
      U: ['101', '101', '101', '101', '111'],
      V: ['101', '101', '101', '101', '010'],
      W: ['101', '101', '111', '111', '101'],
      X: ['101', '101', '010', '101', '101'],
      Y: ['101', '101', '010', '010', '010'],
      Z: ['111', '001', '010', '100', '111'],
    };
    const letters = (x, y, z, text, pixel, color) => {
      const start = x - ((text.length * 4 - 1) * pixel) / 2;
      for (let n = 0; n < text.length; n++) {
        const glyph = glyphs[text[n]];
        if (!glyph) continue;
        for (let row = 0; row < 5; row++)
          for (let col = 0; col < 3; col++)
            if (glyph[row][col] === '1') {
              const a = start + (n * 4 + col) * pixel,
                b = y + (4 - row) * pixel;
              quad(
                [a, b, z],
                [a + pixel * 0.94, b, z],
                [a + pixel * 0.94, b + pixel * 0.94, z],
                [a, b + pixel * 0.94, z],
                color,
              );
            }
      }
    };
    // Five fictional signs baked into the existing static city mesh.
    // Faces look toward the plaza or the next cross street. No colliders.
    for (const [x, z, name, ink, accent] of [
      [-28, 56, 'ZYNRO', 0x102458, 0x44faff],
      [28, 56, 'KIVORA', 0x541240, 0xffab43],
      [-28, -56, 'MINTLO', 0x073837, 0x78ffbb],
      [28, -56, 'RUXEL', 0x55152b, 0xff6159],
      [28, 112, 'VOLTZI', 0x301b68, 0xd6ff38],
    ]) {
      const lot = District.blocks.find((b) => b.x === x && b.z === z);
      if (!lot) continue;
      const dir = Math.sign(z),
        front = z - dir * (lot.d + 0.48);
      const panel = (u, y, w, h, color, layer = 0, lean = 0) => {
        const a = x + dir * u,
          b = a + dir * w,
          d = front - dir * layer;
        quad([a, y, d], [b, y, d], [b + dir * lean, y + h, d], [a + dir * lean, y + h, d], color);
      };
      panel(-8, 5, 16, 4.9, 0x0c1021);
      panel(-7.8, 5.2, 15.6, 4.5, ink, 0.04);
      panel(-7.8, 5.2, 15.6, 0.21, accent, 0.08);
      for (let n = 0; n < 3; n++) panel(-7.25 + n * 0.82, 6.25, 0.55, 2.6, accent, 0.08, 1);
      // Reverse the column order on south-facing approaches.
      const px = 0.48,
        start = 1.85 - ((name.length * 4 - 1) * px) / 2;
      for (let n = 0; n < name.length; n++)
        glyphs[name[n]].forEach((row, j) => {
          for (const m of row.matchAll(/1+/g))
            panel(
              start + (4 * n + m.index) * px,
              6.35 + (4 - j) * px,
              m[0].length * px,
              px,
              0xfffaff,
              0.1,
            );
        });
    }
    District.blocks.forEach((b, i) => {
      if (i % 4 === 0) {
        box(b.x + 3, b.z - 2, 1.32, 1.32, b.h + 0.05, 1.55, 0x778792);
        box(b.x + 3, b.z - 2, 1.4, 1.4, b.h + 1.59, 0.16, 0xb2c0c6);
        box(b.x + 3, b.z - 2, 0.26, 0.26, b.h + 1.75, 0.16, 0x48616c);
      }
      if (i % 3 === 0) {
        box(b.x - 2, b.z + 1.5, 1.9, 1.15, b.h + 0.05, 0.68, 0x89929b);
        for (let n = 0; n < 5; n++)
          box(b.x - 3.5 + n * 0.6, b.z + 1.5, 0.09, 0.99, b.h + 0.74, 0.025, 0x424955);
      }
      if (b.z < -45 && b.h < 35 && i % 2 === 0) {
        const side = Math.sign(b.z - Math.round(b.z / 84) * 84),
          z = b.z - side * (b.d + 0.36);
        const hue = [0xe89650, 0x49bcb4, 0xe5b65c][i % 3];
        box(b.x, z, Math.min(6, b.w - 0.7), 0.12, 3.65, 1.55, 0x203448);
        letters(b.x, 3.89, z - side * 0.15, ['MARKET', 'BAKERY', 'CAFE'][i % 3], 0.205, 0xffedbd);
        box(b.x, z - side * 0.8, Math.min(6.2, b.w - 0.5), 1.0, 2.88, 0.12, hue);
        for (let n = -4; n <= 4; n += 2)
          box(b.x + n, z - side * 0.8, 0.45, 1.02, 3, 0.04, 0xffeed5);
      }
      if (b.x < -90 && b.h < 26) {
        const z = b.z - b.d - 0.15;
        box(b.x, z, 1.25, 0.1, 0, 2.8, 0x573f3c);
        box(b.x, z - 0.45, 1.8, 0.5, 0.025, 0.14, 0xb4aaa0);
      }
    });
    // Landmark fountain at the empty north-east corner of Sunset Plaza.
    {
      const { x, z, r } = CityDetails.fountain;
      for (let k = 0; k < 28; k++) {
        const a = (k * Math.PI) / 14,
          b = ((k + 1) * Math.PI) / 14;
        const pt = (angle, radius, y) => [
          x + Math.cos(angle) * radius,
          y,
          z + Math.sin(angle) * radius,
        ];
        quad(pt(a, r, 0), pt(b, r, 0), pt(b, r, 0.65), pt(a, r, 0.65), 0xa8aaa3);
        quad(
          pt(a, r, 0.65),
          pt(b, r, 0.65),
          pt(b, r - 0.48, 0.65),
          pt(a, r - 0.48, 0.65),
          0xe0cfb1,
        );
        quad([x, 0.44, z], pt(a, r - 0.5, 0.44), pt(b, r - 0.5, 0.44), [x, 0.44, z], 0x3699b5, 5);
      }
      box(x, z, 0.32, 0.32, 0.44, 1.55, 0xb6c7bb);
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI) / 4;
        box(x + Math.cos(a) * 0.42, z + Math.sin(a) * 0.42, 0.045, 0.045, 1.7, 0.45, 0xa0e5e5);
      }
      for (const side of [-1, 1]) {
        box(x + side * 5.3, z, 0.42, 1.8, 0.45, 0.14, 0x89604a);
        box(x + side * 5.65, z, 0.09, 1.8, 0.59, 0.64, 0xaa7c54);
        for (const d of [-1.3, 1.3]) box(x + side * 5.3, z + d, 0.1, 0.12, 0, 0.45, 0x293443);
      }
    }
    for (const stop of CityDetails.stops) {
      const x = stop.x + (stop.x > 0 ? 2 : -2),
        z = stop.z;
      box(x, z, 1.2, 2.9, 2.65, 0.15, 0x1d6c79);
      for (const side of [-1, 1]) box(x + 0.8, z + side * 2.65, 0.08, 0.08, 0, 2.65, 0x9dadb3);
      box(x + 0.8, z, 0.07, 2.6, 0.45, 1.75, 0x396678);
      box(x + 0.2, z, 0.44, 1.95, 0.49, 0.13, 0xa97a4b);
      box(x - 1.3, z - 3.5, 0.055, 0.055, 0, 3.5, 0x394456);
      box(x - 1.3, z - 3.5, 0.48, 0.08, 2.6, 0.8, 0x15959b);
      box(x - 1.3, z - 3.59, 0.25, 0.015, 2.78, 0.35, 0xe5eade);
    }
    for (const sign of CityDetails.signs) {
      box(sign.x, sign.z, 0.09, 0.09, 0, 4.6, 0x3b4556);
      box(sign.x, sign.z, 4.3, 0.12, 3.45, 1.15, 0x1d526b);
      letters(sign.x, 3.64, sign.z - 0.14, sign.text, 0.145, 0xf4e7c5);
    }
    // Distant boats identify the waterfront without simulating additional actors.
    for (const [x, z] of [
      [-220, 389],
      [-156, 425],
      [255, 432],
    ]) {
      box(x, z, 3.3, 7.2, 0.06, 0.65, 0xe1e4de);
      box(x, z, 2.3, 3.7, 0.72, 2.0, 0x476d87);
      box(x, z, 0.075, 0.075, 2.7, 7, 0xa7bcbf);
      quad([x, 9.4, z], [x, 3.1, z + 5.6], [x, 3.1, z], [x, 9.4, z], 0xf3dec0);
    }

    this.count = data.length / 7;
    this.batch = new StreetBatch();
    this.dynamic = gl.createBuffer();
    this.fixed = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.fixed);
    const fixedData = new Float32Array(data);
    gl.bufferData(gl.ARRAY_BUFFER, fixedData, gl.STATIC_DRAW);
    this.mirrorBounds = globalThis.RealMirrors?.bounds(fixedData);
    this.attributes = [];
    for (const [name, size, offset] of [
      ['pos', 3, 0],
      ['paint', 3, 12],
      ['material', 1, 24],
    ]) {
      const i = gl.getAttribLocation(program, name);
      gl.enableVertexAttribArray(i);
      this.attributes.push([i, size, offset]);
    }
    this.camera = gl.getUniformLocation(program, 'camera');
    this.lens = gl.getUniformLocation(program, 'lens');
    this.car = gl.getUniformLocation(program, 'car');
    this.lamps = gl.createBuffer();
    this.pointScale = gl.getUniformLocation(program, 'pointScale');
    this.patrolLight = gl.getUniformLocation(program, 'patrolLight');
    this.medicLight = gl.getUniformLocation(program, 'medicLight');
    this.clock = gl.getUniformLocation(program, 'clock');
    gl.enable(gl.DEPTH_TEST);
  }
  render(g, view) {
    const { gl, canvas } = this,
      { c, w, h, ground, hor } = view;
    if (gl.isContextLost()) throw Error('Graphics context lost');
    if (canvas.width !== view.el.width || canvas.height !== view.el.height) {
      canvas.width = view.el.width;
      canvas.height = view.el.height;
    }
    gl.viewport(0, 0, canvas.width, canvas.height);
    const focal = Math.min(w * 0.91, h * 0.86),
      baseDistance = (focal * 2) / (view.lane * 0.715);
    // Walking/cockpit keep their original camera; chase art shares its world lens.
    const frame =
      !view.cockpit && g.driver !== 'out' ? playerChaseFrame(g, view, focal, baseDistance) : null;
    const dist = frame?.dist ?? baseDistance,
      eye = frame?.eye ?? (dist * (ground - hor)) / focal;
    view.playerFrame = frame;
    this.north ??= gl.getUniformLocation(this.program, 'north');
    gl.uniform1f(this.north, g.world ? 1 : 0);
    this.wind ??= gl.getUniformLocation(this.program, 'windTime');
    gl.uniform1f(this.wind, g.world && !g.settings.reducedMotion ? g.t : 0);
    gl.uniform2f(this.car, g.x, g.z);
    gl.uniform1f(this.clock, g.settings?.reducedMotion ? 0 : g.t);
    globalThis.CityWeather?.uniforms(this, g);
    const actors = this.batch.build(g);
    gl.uniform4fv(this.patrolLight, this.batch.spill.subarray(0, 4));
    gl.uniform4fv(this.medicLight, this.batch.spill.subarray(4));
    if (this.batch.nBulbs) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.lamps);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        this.batch.bulbs.subarray(0, this.batch.nBulbs * 7),
        gl.DYNAMIC_DRAW,
      );
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.dynamic);
    gl.bufferData(gl.ARRAY_BUFFER, actors, gl.DYNAMIC_DRAW);
    // Reuse conservative mesh bounds for the main view, including reverse
    // cameras. Do not submit offscreen city blocks to the vertex shader.
    let mirrorClip = null,
      cityClip = null;
    if (this.mirrorBounds && globalThis.RealMirrors?.cityClip) {
      this.primaryClip ??= RealMirrors.cityClip(this);
    }
    const draw = (buffer, count, mode = gl.TRIANGLES) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      for (const [i, n, offset] of this.attributes)
        gl.vertexAttribPointer(i, n, gl.FLOAT, false, 28, offset);
      if (mirrorClip && mode === gl.TRIANGLES) mirrorClip.draw(count, buffer === this.fixed);
      else if (cityClip && buffer === this.fixed) cityClip.draw(count, true);
      else gl.drawArrays(mode, 0, count);
    };
    let viewportWidth = canvas.width;
    const camera = (angle, d, height, fx, fy, horizon, anchor = g) => {
      const sn = Math.sin(angle),
        cs = Math.cos(angle);
      cityClip = !mirrorClip && this.primaryClip;
      if (cityClip) cityClip.aim(angle, Math.abs(fx), 465, anchor.x - sn * d, anchor.z - cs * d);
      gl.uniform2f(this.car, anchor.x, anchor.z);
      gl.uniform4f(this.camera, anchor.x - sn * d, anchor.z - cs * d, sn, cs);
      gl.uniform4f(
        this.lens,
        fx,
        fy,
        height + (anchor.lower ? 0 : Harbor.elevation(anchor.x, anchor.z)),
        horizon,
      );
      draw(this.fixed, this.count);
      if (actors.length) draw(this.dynamic, actors.length / 7);
      if (this.batch.nBulbs) {
        gl.uniform1f(this.pointScale, Math.abs(fx) * viewportWidth * 0.5);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE);
        gl.depthMask(false);
        draw(this.lamps, this.batch.nBulbs, gl.POINTS);
        gl.depthMask(true);
        gl.disable(gl.BLEND);
      }
    };
    // Optional mirror passes share the uploaded world. The regular camera
    // always starts with its own full-size viewport and clean depth buffer.
    if (
      g.settings?.vehicleRealism?.mirrors?.enabled &&
      !g.mirrorsOff &&
      g.seated &&
      globalThis.RealMirrors
    ) {
      try {
        RealMirrors.render(
          this,
          view,
          g,
          actors,
          (w, h, angle, height, fx, fy, horizon, anchor, clip) => {
            mirrorClip = clip;
            viewportWidth = w;
            camera(angle, 0, height, fx, fy, horizon, anchor);
          },
        );
      } catch (error) {
        // Never let a secondary view take down the primary renderer.
        console.warn('Mirror unavailable', error);
        mirrorClip = true;
        RealMirrors.failed(this);
      } finally {
        if (mirrorClip) {
          viewportWidth = canvas.width;
          mirrorClip = null;
          if (this.clipBias) gl.uniform1f(this.clipBias, 0);
          gl.disable(gl.SCISSOR_TEST);
          gl.viewport(0, 0, canvas.width, canvas.height);
          gl.clearColor(0, 0, 0, 0);
          gl.depthMask(true);
          gl.disable(gl.BLEND);
        }
      }
    }
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (view.cockpit) {
      const f = (focal * g.world.zoom) / 100;
      camera(
        g.yaw,
        -0.45,
        g.bodyType === 'bus' ? 2.25 : 1.38,
        (2 * f) / w,
        (2 * f) / h,
        1 - (2 * hor) / h,
      );
    } else camera(g.cam, dist, eye, (2 * focal) / w, (2 * focal) / h, 1 - (2 * hor) / h);
    const rescue = view.rescue;
    const mirror =
      (g.reverse && (!g.tx || (g.tx.pos === 'R' && g.tx.o.camera))) || g.patrol?.active;
    let focus = null,
      nearest = 90;
    if (g.patrol?.active && (!g.seated || g.patrol.stop)) {
      for (const { officer } of g.patrol.units) {
        if (!officer) continue;
        const range = Math.hypot(officer.x - g.x, officer.z - g.z);
        if (range < nearest) {
          focus = officer;
          nearest = range;
        }
      }
    }
    const mw = focus ? Math.min(0.42, (0.46 * h) / w) : 0.31,
      mh = focus ? Math.min(0.18, (0.65 * mw * w) / h) : 0.14;
    if (rescue) {
      const sx = canvas.width / w,
        sy = canvas.height / h;
      const width = Math.round(rescue.width * sx),
        height = Math.round(rescue.height * sy);
      const x = Math.round(rescue.left * sx),
        y = canvas.height - height - Math.round(rescue.top * sy);
      viewportWidth = width;
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(x, y, width, height);
      gl.viewport(x, y, width, height);
      gl.clearColor(0.14, 0.21, 0.31, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.clearColor(0, 0, 0, 0);
      camera(rescue.angle, 4.4, 2.12, (3.0 * height) / width, 3.0, 0.91, rescue);
      gl.disable(gl.SCISSOR_TEST);
    } else if (mirror) {
      const width = Math.floor(canvas.width * mw),
        height = Math.floor(canvas.height * mh),
        x = Math.floor((canvas.width - width) / 2),
        y = Math.floor(canvas.height * 0.97) - height;
      viewportWidth = width;
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(x, y, width, height);
      gl.viewport(x, y, width, height);
      if (g.settings?.timeOfDay === 'night') gl.clearColor(0.08, 0.12, 0.25, 1);
      else gl.clearColor(0.82, 0.41, 0.54, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.clearColor(0, 0, 0, 0);
      if (focus) {
        const zoom = Math.min(1, Math.max(0, ((focus.age ?? 2.2) - 0.9) / 1.3));
        camera(
          Math.atan2(focus.x - g.x, focus.z - g.z),
          6.4 - 2.2 * zoom,
          1.3,
          (2.6 * height) / width,
          2.6,
          0.22,
          focus,
        );
      } else camera(g.yaw + Math.PI, g.onFoot ? 0.45 : -1, 1.5, -1, width / height, 0.56);
      gl.disable(gl.SCISSOR_TEST);
    }
    c.drawImage(canvas, 0, 0, w, h);
    trafficPerspective(view, g, focal, dist, eye);
    if (mirror) {
      c.strokeStyle = g.patrol?.active
        ? g.patrol.units[0]?.flash
          ? '#ff455b'
          : '#55baff'
        : '#ffe097';
      c.lineWidth = 2;
      c.strokeRect((w * (1 - mw)) / 2, h * 0.03, w * mw, h * mh);
    }
  }
}

function cityMap(c, g, x, y, size, large = false) {
  c.save();
  c.translate(x, y);
  c.beginPath();
  c.rect(-size / 2, -size / 2, size, size);
  c.clip();
  const zoom = size / (large ? 100 : 320);
  c.fillStyle = '#142746';
  c.fillRect(-size / 2, -size / 2, size, size);
  c.save();
  c.scale(zoom, -zoom);
  if (large) c.rotate(g.cam);
  c.translate(-g.x, -g.z);
  c.fillStyle = '#4c4564';
  c.fillRect(-350, -350, 700, 700);
  for (const side of [-1, 1]) {
    c.save();
    c.scale(side, 1);
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(392, -312);
    c.lineTo(392, 312);
    c.lineWidth = 34;
    c.strokeStyle = '#45e7ee';
    c.stroke();
    c.lineWidth = 29;
    c.strokeStyle = '#1c253b';
    c.stroke();
    c.lineWidth = 2;
    c.strokeStyle = '#ffbe43';
    c.stroke();
    for (const z of [-126, 126]) {
      c.fillStyle = '#4ee7ef';
      c.fillRect(387, z - 12, 10, 24);
      c.fillStyle = '#1c253b';
      c.fillRect(387, z - 8, 10, 16);
    }
    for (const z of Highway.exits) {
      c.fillStyle = '#45e7ee';
      c.fillRect(336, z - 11, 56, 22);
      c.fillStyle = '#1c253b';
      c.fillRect(336, z - 8, 56, 16);
      c.fillStyle = '#ffd068';
      c.fillRect(358, z - 11, 6, 22);
    }
    c.restore();
  }
  c.fillStyle = '#24243d';
  for (let n = -336; n <= 336; n += 84) {
    c.fillRect(n - 11, -350, 22, 700);
    c.fillRect(-350, n - 11, 700, 22);
  }
  c.fillRect(-39, -39, 78, 78);
  for (const { axis, mid, color } of spans) {
    c.save();
    if (axis) c.rotate(-Math.PI / 2);
    c.strokeStyle = '#24243d';
    c.lineWidth = 16;
    c.beginPath();
    c.arc(0, mid, 84, 0, Math.PI * 2);
    c.stroke();
    c.strokeStyle = '#66dfde';
    c.lineWidth = 2;
    c.stroke();
    c.fillStyle = '#' + color.toString(16);
    c.fillRect(-12, mid - 64, 24, 128);
    c.fillStyle = '#24243d';
    c.fillRect(-8, mid - 64, 16, 128);
    c.restore();
  }
  if (g.world && g.z > 430) North.draw(c);
  c.fillStyle = '#41756a';
  c.fillRect(-54, 504, 276, 106);
  c.fillStyle = '#24243d';
  c.fillRect(-54, 535, 276, 22);
  for (const mid of Harbor.lanes) {
    c.fillStyle = mid ? '#48dcea' : '#ff8843';
    c.fillRect(mid - 10, 348, 20, 156);
    c.fillStyle = '#24243d';
    c.fillRect(mid - 7, 348, 14, 262);
  }
  c.strokeStyle = '#eb9944';
  c.lineWidth = 0.55;
  c.beginPath();
  c.arc(0, 0, 19, 0, Math.PI * 2);
  c.stroke();
  for (const b of District.blocks) {
    c.fillStyle = large ? '#997cad' : '#9082ac';
    c.fillRect(b.x - b.w, b.z - b.d, b.w * 2, b.d * 2);
    if (large) {
      c.fillStyle = '#605180';
      c.fillRect(b.x - b.w + 1, b.z - b.d + 1, b.w * 2 - 2, b.d * 2 - 2);
    }
  }
  c.fillStyle = '#2dd5ae';
  for (const t of District.trees) c.fillRect(t.x - 2, t.z - 2, 4, 4);
  c.save();
  c.translate(hospital.x, hospital.z + 4);
  if (large) c.rotate(-g.cam);
  const icon = (large ? 1.6 : 1) / zoom;
  c.scale(icon, -icon);
  c.fillStyle = '#0d344a';
  c.fillRect(-7, -7, 14, 14);
  c.fillStyle = '#42ffe2';
  c.fillRect(-6, -6, 12, 12);
  c.fillStyle = '#102e46';
  c.fillRect(-4, -4, 2, 8);
  c.fillRect(2, -4, 2, 8);
  c.fillRect(-2, -1, 4, 2);
  c.restore();
  // Vehicles and traffic incidents share this marker. Fixed road points have no yaw.
  const mapped = (v) => Number.isFinite(v?.x) && Number.isFinite(v.z);
  const mark = (v, c1, w, d) => {
    if (!mapped(v)) return;
    c.save();
    c.translate(v.x, v.z);
    if (Number.isFinite(v.yaw)) c.rotate(-v.yaw);
    c.fillStyle = c1;
    c.fillRect(-w / 2, -d / 2, w, d);
    c.restore();
  };
  if (g.life) {
    if (g.duty) mark(g.duty.bay, '#64dfff', large ? 2 : 10, large ? 5 : 12);
    for (const v of g.life.parked) mark(v, '#41fff1', large ? 2 : 7, large ? 4 : 7);
    for (const unit of g.life.rescues || []) {
      mark(unit, '#153654', large ? 3 : 22, large ? 6 : 22);
      const beacon = unit.pulse ? '#f4ffff' : unit.flash ? '#6cffe3' : '#4ba7ff';
      mark(unit, beacon, large ? 2.6 : 16, large ? 0.9 : 5);
      mark(unit, beacon, large ? 0.9 : 5, large ? 2.6 : 16);
    }
    for (const v of g.patrol?.units || [])
      if (v.visible) mark(v, v.flash ? '#ff294c' : '#43acff', large ? 2 : 12, large ? 4 : 12);
    for (const v of g.patrol?.units || [])
      if (v.officer) mark(v.officer, '#ff234d', large ? 1 : 8, large ? 1 : 8);
    if (g.flagged) mark(g.flagged, '#ffe354', large ? 3 : 11, large ? 5 : 11);
    if (g.parkedPlayer) mark(g.parkedPlayer, '#41fff1', large ? 2 : 7, large ? 4 : 7);
    if (large) {
      for (const v of g.life.cars) if (!v.flagged) mark(v, '#ff8268', 2, 4);
      for (const p of g.life.people) mark(p, '#ffdea6', 0.85, 0.85);
    }
  }
  globalThis.Trips?.map(c, g, zoom);
  // Tiny maps can put the severity number, the responder and player within
  // one pixel. Keep each pin connected to its actual position with a leader.
  const pins = [{ x: g.x, z: g.z, r: large ? 2.56 : (size * 0.088) / zoom }];
  if (mapped(g.trip?.goal)) pins.push({ x: g.trip.goal.x, z: g.trip.goal.z, r: 5 / zoom });
  const pinAt = (p, r) => {
    const dx = p.x - g.x,
      dz = p.z - g.z,
      distance = Math.hypot(dx, dz);
    const free = (x, z) => !pins.some((a) => (x - a.x) ** 2 + (z - a.z) ** 2 < (r + a.r) ** 2);
    let x = p.x,
      z = p.z;
    if (!free(x, z) && distance < (0.73 * size) / zoom) {
      const a = distance ? Math.atan2(dx, dz) : 0;
      const sn = large ? Math.sin(g.cam) : 0,
        cs = large ? Math.cos(g.cam) : 1;
      const gap = Math.max(2 * r, pins[0].r + r - distance) + 2 / zoom,
        limit = (size * 0.5) / zoom - r;
      for (const offset of [0, 1.57, -1.57, 3.14, 0.785, -0.785, 2.36, -2.36]) {
        const mx = p.x + Math.sin(a + offset) * gap,
          mz = p.z + Math.cos(a + offset) * gap;
        if (
          Math.abs((mx - g.x) * cs - (mz - g.z) * sn) > limit ||
          Math.abs((mx - g.x) * sn + (mz - g.z) * cs) > limit
        )
          continue;
        if (free(mx, mz)) {
          x = mx;
          z = mz;
          break;
        }
      }
      c.strokeStyle = '#d9f5ff';
      c.lineWidth = 1 / zoom;
      c.beginPath();
      c.moveTo(p.x, p.z);
      c.lineTo(x, z);
      c.stroke();
    }
    pins.push({ x, z, r });
    c.translate(x, z);
  };
  for (const b of g.life?.trafficPolice?.barriers || []) {
    if (!mapped(b)) continue;
    pins.push({ x: b.x, z: b.z, r: 6 / zoom });
    c.save();
    c.translate(b.x, b.z);
    c.rotate(-(b.yaw || 0));
    c.scale(1 / zoom, 1 / zoom);
    c.fillStyle = '#261e31';
    c.fillRect(-6, -3, 12, 6);
    c.fillStyle = '#ff9438';
    c.fillRect(-5, -2, 10, 4);
    c.fillStyle = '#fff';
    c.fillRect(-3, -2, 2, 4);
    c.fillRect(1, -2, 2, 4);
    c.restore();
  }
  for (const q of g.life?.trafficPolice?.incidents?.values() || []) {
    if (q?.resolved || !mapped(q?.site)) continue;
    const k = (large ? 1.15 : Math.max(0.65, Math.min(1, size / 150))) / zoom;
    if (mapped(q.blocker) && !q.blocker.roadBarrier && q.cause !== 'overflow') {
      pins.push({ x: q.blocker.x, z: q.blocker.z, r: large ? 1 : 5 });
      mark(q.blocker, '#ff9438', large ? 1.6 : 7, large ? 1.6 : 7);
    }
    if (mapped(q.diversion)) {
      if (mapped(q.node) && (q.axis === 0 || q.axis === 1) && q.sign) {
        const turn = q.node,
          dx = q.axis ? q.sign * 84 : 0,
          dz = q.axis ? 0 : q.sign * 84;
        c.save();
        c.strokeStyle = '#65e5ee';
        c.lineWidth = 2 / zoom;
        c.setLineDash([3 / zoom, 3 / zoom]);
        c.beginPath();
        c.moveTo(turn.x - dx, turn.z - dz);
        c.lineTo(q.diversion.x, q.diversion.z);
        c.stroke();
        c.restore();
      }
      mark(q.diversion, '#65e5ee', large ? 2 : 9, large ? 2 : 9);
    }
    c.save();
    pinAt(q.site, k * (7 + q.severity * 2));
    c.rotate(large ? -g.cam : 0);
    c.scale(k, -k);
    c.beginPath();
    c.arc(0, 0, 6 + q.severity * 2, 0, Math.PI * 2);
    c.fillStyle = ['', '#e9bb32aa', '#f19d2dcc', '#f05a3cdd', '#ed2941ee'][q.severity];
    c.fill();
    c.strokeStyle = '#321622';
    c.lineWidth = 1.3;
    c.stroke();
    c.fillStyle = '#fff';
    c.font = 'bold 11px Barlow,sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(String(q.severity), 0, 0);
    c.restore();
  }
  for (const q of g.life?.trafficPolice?.cleared || [])
    mark(q, '#54d79a', large ? 2 : 7, large ? 2 : 7);
  for (const control of g.life?.trafficPolice?.units || []) {
    if (!control || control.phase === 'patrol') continue;
    // Two-tone shield follows the responding unit, then anchors on the officer.
    const pin = mapped(control.officer) ? control.officer : control;
    const service = trafficService(control);
    if (control.vehicle !== false && control.visible !== false) {
      if (service) mark(control, '#ffc24f', large ? 3 : 12, large ? 4 : 14);
      else if (control.fleetType) mark(control, '#54c2ff', large ? 2 : 10, large ? 4 : 12);
    }
    if (!mapped(pin)) continue;
    const k = (large ? 1.25 : Math.max(0.65, Math.min(1, size / 150))) / zoom;
    c.save();
    pinAt(pin, 8 * k);
    if (large) c.rotate(-g.cam);
    c.scale(k, -k);
    c.beginPath();
    c.moveTo(0, -8);
    c.lineTo(7, -5);
    c.lineTo(6, 3);
    c.lineTo(0, 8);
    c.lineTo(-6, 3);
    c.lineTo(-7, -5);
    c.closePath();
    c.strokeStyle = '#112147';
    c.lineWidth = 3;
    c.stroke();
    c.fillStyle = service ? '#805215' : '#2264c5';
    c.fill();
    c.strokeStyle = '#dbf4ff';
    c.lineWidth = 1.2;
    c.stroke();
    c.fillStyle = service ? '#ffc24f' : '#ecff5e';
    if (service) {
      c.rotate(0.68);
      c.fillRect(-1, -1, 2, 6);
      c.fillRect(-3, -2, 6, 2);
      c.fillRect(-3, -4, 2, 3);
      c.fillRect(1, -4, 2, 3);
    } else {
      c.fillRect(-4, -3, 8, 2);
      c.fillRect(-1, -1, 2, 5);
    }
    c.restore();
  }
  c.restore();
  c.rotate(large ? g.yaw - g.cam : g.yaw);
  const a = large ? zoom * 1.6 : size * 0.055;
  c.fillStyle = '#ffcf36';
  c.strokeStyle = '#161428';
  c.lineWidth = 1.4;
  c.beginPath();
  c.moveTo(0, -a * 1.6);
  c.lineTo(a, a);
  c.lineTo(0, a * 0.55);
  c.lineTo(-a, a);
  c.closePath();
  c.fill();
  c.stroke();
  if (large && g.onFoot) {
    c.fillStyle = '#fff';
    c.beginPath();
    c.arc(g.footX * zoom * 2, g.footY * zoom * 2, zoom * 0.55, 0, Math.PI * 2);
    c.fill();
  }
  c.restore();
}
// Toll plazas use the same positions and live arm states as the 3D city.
// The gantry is outlined from above so cars, payment lines and barriers stay visible.
function overheadTolls(c, g, visible, scale) {
  const line = (x, z, a, b, color, width) => {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.beginPath();
    c.moveTo(x, z);
    c.lineTo(a, b);
    c.stroke();
  };
  const text = (x, z, value, size, color = '#f5ecd4', back = false) => {
    c.save();
    c.translate(x, z);
    c.rotate(-g.cam);
    c.scale(1, -1);
    c.font = '700 ' + size + 'px sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    if (back) {
      c.fillStyle = '#173c50';
      const w = value.length * size * 0.65;
      c.fillRect(-w / 2 - 0.5, -size * 0.7, w + 1, size * 1.4);
    }
    c.fillStyle = color;
    c.fillText(value, 0, 0);
    c.restore();
  };
  const arrow = (x, z, direction, color) => {
    line(x - direction * 1.2, z, x + direction * 1.1, z, color, 0.22);
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(x + direction * 1.65, z);
    c.lineTo(x + direction * 0.55, z + 0.68);
    c.lineTo(x + direction * 0.55, z - 0.68);
    c.closePath();
    c.fill();
  };
  const size = Math.max(1.45, 11 / Math.max(1, scale));
  for (const side of [-1, 1])
    for (const z of Highway.exits) {
      const x = 361 * side;
      if (!visible(x, z, 20)) continue;
      // Concrete islands and glazed booths sit at the edges of the two lanes.
      for (const edge of [-1, 1]) {
        const boothZ = z + edge * 10.45;
        c.fillStyle = '#b1b4a3';
        c.fillRect(x - 3.2, boothZ - 0.92, 6.4, 1.84);
        c.fillStyle = '#193649';
        c.fillRect(x - 1.82, boothZ - 0.62, 3.64, 1.24);
        c.fillStyle = '#5bafbc';
        c.fillRect(x - 1.42, boothZ - 0.48, 2.84, 0.96);
        c.fillStyle = '#e4c185';
        c.fillRect(x - 1.88, boothZ - 0.12, 3.76, 0.24);
      }
      c.strokeStyle = '#77b5bd';
      c.lineWidth = 0.2;
      c.strokeRect(x - 3.5, z - 11.65, 7, 23.3);
      line(x - 3.5, z - 11.65, x + 3.5, z - 11.65, '#c0d8cc', 0.4);
      line(x - 3.5, z + 11.65, x + 3.5, z + 11.65, '#c0d8cc', 0.4);
      // Entry queues stop four metres before their arm; the opposing lane is a free exit.
      const entryZ = z - side * 5.4,
        exitZ = z + side * 5.4;
      line(side * 352, z - side * 0.65, side * 352, z - side * 10, '#eee6cc', 0.3);
      line(side * 360, z + side * 0.65, side * 360, z + side * 10, '#d3e3d4', 0.24);
      arrow(side * 348, entryZ, side, '#f1d38c');
      arrow(side * 367, exitZ, -side, '#96d5b9');
      text(side * 345, entryZ, 'PAY', Math.max(1.15, 9 / Math.max(1, scale)), '#f4d290');
      text(side * 370, exitZ, 'EXIT', Math.max(1.15, 9 / Math.max(1, scale)), '#b9e1ce');
      text(x, z + 16.2, 'TOLL · ' + Highway.toll + ' CR', size, '#fff0c6', true);
      if (g.settings?.timeOfDay === 'night' || g.darkness > 0.42) {
        c.fillStyle = '#ffe294';
        for (const k of [-1, 1]) c.fillRect(x - 1.45, z + k * 10.45 - 0.24, 2.9, 0.48);
      }
      for (const gate of g.life?.gates || []) {
        if (gate.side !== side || gate.z !== z) continue;
        const direction = side * gate.lane,
          pivotZ = z - direction * 10.12;
        const open = Math.max(0, Math.min(1, gate.open || 0)),
          broken = gate.broken > 0;
        const length = broken ? 1.26 : 10.08 * Math.cos((open * Math.PI) / 2);
        c.fillStyle = '#343e4b';
        c.fillRect(gate.x - 0.44, pivotZ - 0.44, 0.88, 0.88);
        c.fillStyle =
          gate.lamp === 'amber' ? '#ffbf55' : gate.lamp === 'green' ? '#7bdfad' : '#f47565';
        c.beginPath();
        c.arc(gate.x, pivotZ, 0.22, 0, Math.PI * 2);
        c.fill();
        if (gate.officer?.scan) {
          const p = gate.officer;
          c.fillStyle = '#55ffe1';
          c.fillRect(p.x - 0.45, p.z + direction * 0.6, 0.9, 0.48);
          c.fillStyle = '#ff3050';
          c.fillRect(p.x - 0.4 + p.readFrame * 0.09, p.z + direction * 0.6, 0.12, 0.48);
        }
        if (gate.entry && gate.checking) {
          const x = gate.x - side * 1.6;
          for (let i = 0; i < 6; i++)
            line(
              x,
              pivotZ + direction * i * 0.62,
              x,
              pivotZ + direction * (i * 0.62 + 0.5),
              i < gate.segments ? '#62ffce' : '#34415a',
              0.42,
            );
        }
        // White/red stripes shorten in plan as the real arm rises vertically.
        for (let d = 0; d < length; d += 0.63) {
          const next = Math.min(length, d + 0.63),
            a = pivotZ + direction * d,
            b = pivotZ + direction * next;
          line(gate.x, a, gate.x, b, Math.floor(d / 0.63) % 2 ? '#fff0d7' : '#eb624f', 0.34);
        }
        if (broken) {
          line(
            gate.x + side * 0.75,
            pivotZ + direction * 3.0,
            gate.x + side * 1.45,
            pivotZ + direction * 4.2,
            '#eb624f',
            0.26,
          );
          line(
            gate.x - side * 0.55,
            pivotZ + direction * 5.0,
            gate.x - side * 0.3,
            pivotZ + direction * 6.05,
            '#fff0d7',
            0.26,
          );
        }
      }
    }
}

// An illustrated overhead renderer keeps the entire city playable without WebGL.
// It uses the same actor positions, traffic signals, collision map and vehicle identity.
function overheadResponder(c, v, g) {
  const bike = v.fleetType === 'motorcycle',
    service = trafficService(v);
  if (v.winchTarget) {
    const cable = trafficCable(v);
    if (cable) {
      c.save();
      c.translate(cable.x, cable.z);
      c.rotate(-cable.yaw);
      c.fillStyle = '#f4c14f';
      c.fillRect(-0.078, 0, 0.156, cable.len);
      c.restore();
    }
  }
  if (!bike) overheadVehicle(c, v, g.t, false, g.living);
  c.save();
  c.translate(v.x, v.z);
  c.rotate(-v.yaw);
  if (bike) {
    c.fillStyle = '#121c31';
    c.fillRect(-0.18, -1.2, 0.36, 2.4);
    c.fillRect(-0.62, 0.49, 1.24, 0.14);
    c.fillStyle = '#edf8ff';
    c.fillRect(-0.38, -0.69, 0.76, 1.56);
    c.fillRect(-0.56, -0.88, 1.12, 0.49);
    c.fillStyle = '#194985';
    c.fillRect(-0.34, 0.36, 0.68, 0.25);
    c.fillStyle = '#13243e';
    c.fillRect(-0.25, -0.6, 0.5, 0.87);
    if (!v.officer) {
      c.fillStyle = '#dbfb3b';
      c.fillRect(-0.44, -0.28, 0.88, 0.43);
      c.fillStyle = '#fff';
      c.beginPath();
      c.arc(0, 0.1, 0.255, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#212e57';
      c.fillRect(-0.21, 0.18, 0.42, 0.11);
    }
    c.translate(0, -0.73);
    c.scale(0.59, 0.62);
  } else if (v.towTruck) {
    c.fillStyle = '#edab37';
    c.fillRect(-1, -2.42, 2, 4.72);
    c.fillStyle = '#293b50';
    c.fillRect(-0.91, -2.33, 1.82, 2.86);
    c.fillRect(-0.87, 1.72, 1.74, 0.42);
    c.fillStyle = '#85949a';
    c.fillRect(-0.31, -1.87, 0.62, 2.24);
    c.fillRect(-0.69, -1.96, 1.38, 0.39);
    c.translate(0, 1.17);
  } else if (service) {
    const maintenance = v.fleetType === 'maintenance';
    c.fillStyle = maintenance ? '#f57524' : '#077384';
    c.fillRect(-0.99, -2.22, 1.98, 3.34);
    if (maintenance) {
      c.fillStyle = '#d1d6dc';
      c.fillRect(-0.44, -2.08, 0.12, 2.7);
      c.fillRect(0.32, -2.08, 0.12, 2.7);
      for (let i = 0; i < 6; i++) c.fillRect(-0.37, -1.91 + i * 0.4, 0.74, 0.11);
    } else {
      c.save();
      c.translate(0, -0.75);
      c.rotate(-0.61);
      c.fillStyle = '#eeffff';
      c.fillRect(-0.11, -0.75, 0.22, 1.11);
      c.fillRect(-0.36, 0.23, 0.72, 0.22);
      c.fillRect(-0.36, 0.35, 0.18, 0.32);
      c.fillRect(0.18, 0.35, 0.18, 0.32);
      c.restore();
    }
    c.translate(0, 0.96);
  }
  c.fillStyle = '#132953';
  c.fillRect(-0.92, -0.39, 1.84, 0.78);
  for (const side of [-1, 1]) {
    const lit = side < 0 === !!v.flash;
    c.fillStyle = service ? '#ffb635' : side < 0 ? '#ff3552' : '#248fff';
    c.fillRect(side * 0.44 - 0.42, -0.29, 0.84, 0.58);
    if (lit && !g.settings?.reducedMotion && g.settings?.effects !== false) {
      c.save();
      c.globalAlpha = v.pulse ? 0.4 : 0.16;
      c.beginPath();
      c.arc(side * 0.69, 0, v.pulse ? 2.2 : 1.25, 0, Math.PI * 2);
      c.fill();
      c.restore();
      if (v.pulse) {
        c.fillStyle = '#ffffff';
        c.fillRect(side * 0.44 - 0.25, -0.16, 0.5, 0.32);
      }
    }
  }
  c.restore();
}
function overheadTrafficOfficer(c, p, scale) {
  c.save();
  c.translate(p.x, p.z);
  c.rotate(-p.yaw);
  const k = Math.max(1, Math.min(1.9, 10 / scale));
  c.scale(k, k);
  const work = p.kneel > 0 || p.repairing,
    check = p.inspecting;
  const stride = p.idle ? 0 : 0.32 * Math.sin(p.stride || 0);
  c.fillStyle = '#101b36';
  c.fillRect(-0.23, -0.17 + stride, 0.18, 0.32);
  c.fillRect(0.05, -0.17 - stride, 0.18, 0.32);
  c.fillStyle = work ? '#ffbd4a' : '#d9f43f';
  c.fillRect(-0.35, -0.28, 0.7, 0.55);
  c.fillStyle = '#fff';
  c.fillRect(-0.34, -0.21, 0.68, 0.095);
  c.lineCap = 'round';
  c.strokeStyle = '#1c325d';
  c.lineWidth = 0.19;
  for (const side of [-1, 1]) {
    const x = side * (work || check ? 0.2 : 0.43),
      z = work ? 0.69 : check ? 0.54 : p.radio && side === 1 ? 0.28 : 0.12 - side * stride;
    c.beginPath();
    c.moveTo(side * 0.31, 0);
    c.lineTo(side * 0.46, z * 0.35);
    c.lineTo(x, z);
    c.stroke();
    c.fillStyle = '#fbfcf8';
    c.fillRect(x - 0.095, z - 0.09, 0.19, 0.18);
  }
  c.fillStyle = '#1c325d';
  c.beginPath();
  c.arc(0, work ? 0.18 : 0, 0.21, 0, Math.PI * 2);
  c.fill();
  c.fillRect(-0.18, work ? 0.32 : 0.14, 0.36, 0.13);
  if (p.radio) {
    c.fillStyle = '#11263c';
    c.fillRect(0.21, 0.18, 0.23, 0.35);
    c.fillRect(0.33, 0.46, 0.07, 0.28);
    c.fillStyle = '#74eeff';
    c.fillRect(0.25, 0.33, 0.15, 0.12);
  } else if (check) {
    c.fillStyle = '#133554';
    c.fillRect(-0.19, 0.34, 0.38, 0.47);
    c.fillStyle = '#b2f3ff';
    c.fillRect(-0.14, 0.43, 0.28, 0.29);
  } else if (work) {
    c.fillStyle = '#fa8a2d';
    c.fillRect(0.4, 0.04, 0.42, 0.38);
    c.fillStyle = '#182b41';
    c.fillRect(0.47, 0.18, 0.28, 0.11);
    c.fillStyle = '#e1e7e9';
    c.fillRect(0.16, 0.64, 0.082, 0.32);
    c.fillRect(0.08, 0.91, 0.24, 0.08);
  }
  c.restore();
}
function overheadVehicle(c, v, time, marked = false, settings) {
  const bus = v.bodyType === 'bus',
    van = v.bodyType === 'van',
    ambulance = !!v.ambulance;
  const width = bus ? 2.3 : van ? 2.1 : ambulance ? 2.26 : 1.96,
    length = bus ? 7.4 : van ? 5.2 : ambulance ? 5.85 : 4.15;
  const paint =
    globalThis.Trips?.colors?.[v.paint] ||
    (ambulance
      ? '#e3f0ef'
      : bus
        ? '#35b9b0'
        : van
          ? '#e3e7ef'
          : ['#f46e42', '#45c9e4', '#eab84a', '#a982d7', '#e8edf2'][v.car] || '#e6e3ce');
  c.save();
  c.translate(v.x, v.z);
  c.rotate(-v.yaw);
  c.fillStyle = '#07101b55';
  c.fillRect(-width / 2 + 0.32, -length / 2 - 0.3, width, length);
  const wheelZ = bus ? 2.55 : van ? 1.64 : 1.3;
  for (const side of [-1, 1])
    for (const z of [-wheelZ, wheelZ]) {
      c.save();
      c.translate(side * (width / 2 - 0.03), z);
      if (z > 0) c.rotate(-(v.steer || 0) * 0.34);
      c.fillStyle = '#111823';
      c.fillRect(-0.17, -0.36, 0.34, 0.72);
      c.fillStyle = '#82929f';
      c.fillRect(side > 0 ? 0.1 : -0.15, -0.22, 0.05, 0.44);
      c.restore();
    }
  c.fillStyle = paint;
  c.strokeStyle = '#142437';
  c.lineWidth = 0.1;
  c.beginPath();
  c.moveTo(-width * 0.42, length / 2);
  c.lineTo(width * 0.42, length / 2);
  c.lineTo(width / 2, length * 0.34);
  c.lineTo(width / 2, -length * 0.38);
  c.lineTo(width * 0.4, -length / 2);
  c.lineTo(-width * 0.4, -length / 2);
  c.lineTo(-width / 2, -length * 0.38);
  c.lineTo(-width / 2, length * 0.34);
  c.closePath();
  c.fill();
  c.stroke();
  const roofLength = bus ? 4.4 : van ? 2.8 : 1.55;
  c.fillStyle = '#192f46';
  c.fillRect(-width * 0.39, roofLength * 0.43, width * 0.78, bus ? 0.65 : 0.58);
  c.fillStyle = '#79acc2';
  c.fillRect(-width * 0.34, roofLength * 0.43 + 0.1, width * 0.68, 0.12);
  c.fillStyle = '#28495d';
  c.fillRect(-width * 0.36, -roofLength * 0.5 - 0.26, width * 0.72, 0.4);
  c.fillStyle = bus ? '#cbdad7' : paint;
  c.fillRect(-width * 0.34, -roofLength * 0.5, width * 0.68, roofLength);
  c.strokeStyle = '#f3eee64d';
  c.lineWidth = 0.08;
  c.strokeRect(-width * 0.34, -roofLength * 0.5, width * 0.68, roofLength);
  if (bus || van) {
    c.fillStyle = '#84999f';
    c.fillRect(-0.4, -0.6, 0.8, 1.3);
    c.strokeStyle = '#465d6a';
    c.lineWidth = 0.07;
    for (let n = 0; n < 4; n++) {
      c.beginPath();
      c.moveTo(-0.35, -0.47 + n * 0.25);
      c.lineTo(0.35, -0.47 + n * 0.25);
      c.stroke();
    }
  } else if (v.car === 0 || v.car === 3) {
    c.fillStyle = '#242b3b';
    c.fillRect(-width * 0.52, -length * 0.4, width * 1.04, 0.16);
  }
  for (const side of [-1, 1]) {
    c.fillStyle = v.headlights === false ? '#6a7985' : '#fff4c6';
    c.fillRect(side * width * 0.34 - 0.17, length / 2 - 0.19, 0.34, 0.13);
    c.fillStyle =
      v.tx?.pos === 'R'
        ? '#f1fcff'
        : v.braking || v.motion?.brake > 0.15 || v.speed < 0.1
          ? '#ff8f70'
          : '#d52e49';
    c.fillRect(side * width * 0.34 - 0.18, -length / 2 + 0.05, 0.36, 0.13);
    if (v.indicator === side || v.indicator === 2) {
      c.fillStyle = '#ffb214';
      c.fillRect(side * width * 0.5 - 0.09, length * 0.17, 0.18, 0.21);
      c.fillRect(side * width * 0.46 - 0.08, length * 0.39, 0.16, 0.26);
      c.fillRect(side * width * 0.46 - 0.08, -length * 0.4, 0.16, 0.26);
    }
  }
  if (v.car === 4 || ambulance) {
    c.fillStyle = v.flash ? '#ff4668' : '#64b6ff';
    c.fillRect(-width * 0.38, -0.16, width * 0.38, 0.25);
    c.fillStyle = v.flash ? '#64b6ff' : '#ff4668';
    c.fillRect(0, -0.16, width * 0.38, 0.25);
    if (ambulance) {
      c.fillStyle = '#258a91';
      c.fillRect(-0.5, -1, 0.99, 0.25);
      c.fillRect(-0.13, -1.35, 0.25, 0.95);
    }
  }
  const damage = Math.floor(v.cosmeticDamage || 0);
  if (damage) {
    c.strokeStyle = '#425466';
    c.lineWidth = 0.09;
    c.beginPath();
    c.moveTo(-0.45, 1.28);
    c.lineTo(0.12, 1.16);
    c.lineTo(0.38, 1.34);
    c.stroke();
    if (damage > 1) {
      c.fillStyle = '#334255';
      c.fillRect(-width * 0.46, -0.7, 0.2, 0.5);
    }
    if (damage > 2) {
      c.strokeStyle = '#a7c5d2';
      c.beginPath();
      c.moveTo(-0.32, 0.63);
      c.lineTo(0.09, 0.82);
      c.lineTo(0.28, 0.62);
      c.stroke();
    }
  }
  if (ambulance && v.rearOpen) {
    c.fillStyle = '#122d40';
    c.fillRect(-0.84, -length / 2 + 0.04, 1.68, 1.15);
    c.strokeStyle = '#d8edeb';
    c.lineWidth = 0.17;
    for (const side of [-1, 1]) {
      c.beginPath();
      c.moveTo(side * 0.93, -length / 2);
      c.lineTo(side * 1.55, -length / 2 - 0.7);
      c.stroke();
    }
  }
  if (
    v.serviceDoor ||
    (v.driver && v.driver !== 'in' && v.door > 0) ||
    (v.fleetType && v.doorOpen)
  ) {
    const side = v.doorOpen || v.side || 1,
      open = Math.min(1, v.doorOpen ? 1 : v.serviceDoor || v.door);
    c.save();
    c.translate(side * width * 0.49, 0.55);
    c.rotate(-side * open * 1.1);
    c.fillStyle = paint;
    c.fillRect(side > 0 ? 0 : -0.08, -0.8, 0.08, 1.1);
    c.restore();
  }
  LivingCity.vehicle(c, v, time, width, length, settings);
  if (marked) {
    c.strokeStyle = v.flagged ? '#ffd76f' : '#6fddd3';
    c.lineWidth = 0.09;
    c.setLineDash([0.33, 0.2]);
    c.strokeRect(-width / 2 - 0.25, -length / 2 - 0.25, width + 0.5, length + 0.5);
    c.setLineDash([]);
  }
  c.restore();
}
function overheadCity(view, g, dt) {
  const { c, w, h } = view,
    walk = g.driver === 'out',
    reduce = g.settings?.reducedMotion;
  if (g.world?.camera === 'North map') g = Object.assign(Object.create(g), { cam: 0 });
  const zoom = view.detailTarget
    ? h / 5.6
    : (Math.min(w, h) * (g.world?.zoom ?? 100)) /
      100 /
      (walk ? 51 : 76 + (reduce ? 0 : Math.min(35, g.speed) * 0.55));
  const look = walk || reduce ? 0 : Math.min(11, g.speed * 0.27);
  const targetX = view.detailTarget?.x ?? g.x + Math.sin(g.cam) * look,
    targetZ = view.detailTarget?.z ?? g.z + Math.cos(g.cam) * look;
  if (!view.overheadCamera || g.t < 0.06) view.overheadCamera = { x: targetX, z: targetZ, zoom };
  const camera = view.overheadCamera,
    k = reduce ? 1 : 1 - Math.exp(-Math.max(0.001, dt) * 7);
  camera.x += (targetX - camera.x) * k;
  camera.z += (targetZ - camera.z) * k;
  camera.zoom += (zoom - camera.zoom) * k;
  const scale = camera.zoom,
    radius = (Math.hypot(w, h) / scale) * (g.world?.camera === 'Angled map' ? 0.96 : 0.65) + 20;
  const visible = (x, z, r = 8) =>
    Math.abs(x - camera.x) < radius + r && Math.abs(z - camera.z) < radius + r;
  c.fillStyle = '#327486';
  c.fillRect(0, 0, w, h);
  c.save();
  c.translate(w * 0.5, h * (walk ? 0.53 : 0.62));
  c.scale(scale, -scale * (g.world?.camera === 'Angled map' ? 0.72 : 1));
  c.rotate(g.cam);
  c.translate(-camera.x, -camera.z);
  c.fillStyle = '#748572';
  c.fillRect(-350, -350, 700, 700);
  const line = (x, z, a, b, color, width) => {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.beginPath();
    c.moveTo(x, z);
    c.lineTo(a, b);
    c.stroke();
  };
  const road = (x, z, a, b) => {
    line(x, z, a, b, '#c1b5a3', 28);
    line(x, z, a, b, '#292f3b', 22);
  };
  for (let n = -336; n <= 336; n += 84) {
    if (Math.abs(n - camera.x) < radius) road(n, -350, n, 350);
    if (Math.abs(n - camera.z) < radius) road(-350, n, 350, n);
  }
  c.fillStyle = '#303744';
  c.fillRect(-39, -39, 78, 78);
  for (let n = -336; n <= 336; n += 84)
    for (let p = -342; p <= 342; p += 8) {
      if (Math.abs(p - Math.round(p / 84) * 84) < 16) continue;
      if (visible(n, p, 0)) {
        line(n - 0.18, p, n - 0.18, p + 5, '#d4ad64', 0.13);
        line(n + 0.18, p, n + 0.18, p + 5, '#d4ad64', 0.13);
        for (const side of [-1, 1]) line(n + side * 5.2, p, n + side * 5.2, p + 3, '#d3d9d5', 0.13);
      }
      if (visible(p, n, 0)) {
        line(p, n - 0.18, p + 5, n - 0.18, '#d4ad64', 0.13);
        line(p, n + 0.18, p + 5, n + 0.18, '#d4ad64', 0.13);
        for (const side of [-1, 1]) line(p, n + side * 5.2, p + 3, n + side * 5.2, '#d3d9d5', 0.13);
      }
    }
  LivingCity.roads(c, g, visible);
  // A few fixed patches and drain covers give asphalt scale without noisy textures.
  for (let n = -336; n <= 336; n += 84)
    for (let p = -310; p < 330; p += 41) {
      if (!visible(n, p, 0)) continue;
      c.fillStyle = '#222a36';
      c.fillRect(n + 7, p, 1.35, 2.4);
      c.fillStyle = '#48515b';
      c.fillRect(n - 9.8, p + 11, 0.6, 1.0);
    }
  for (const node of Signals.nodes) {
    if (!visible(node.x, node.z, 15)) continue;
    const x = node.x,
      z = node.z;
    c.fillStyle = '#d9d8c8';
    for (let k = -8; k <= 8; k += 2)
      for (const sign of [-1, 1]) {
        c.fillRect(x + k, z + sign * 13 - 0.7, 1, 1.4);
        c.fillRect(x + sign * 13 - 0.7, z + k, 1.4, 1);
      }
    for (const axis of [0, 1])
      for (const sign of [-1, 1]) {
        const sx = x + (axis ? sign * 14 : sign * 11.5),
          sz = z + (axis ? sign * 11.5 : sign * 14);
        c.fillStyle = '#192333';
        c.fillRect(sx - 0.4, sz - 0.6, 0.8, 1.2);
        c.fillStyle = { red: '#ff7164', amber: '#ffd36a', green: '#73d3aa' }[
          Signals.phase(g.t, axis, x, z, g.life)
        ];
        c.beginPath();
        c.arc(sx, sz, 0.24, 0, Math.PI * 2);
        c.fill();
      }
  }
  for (const { axis, mid, color } of spans) {
    c.save();
    if (axis) c.rotate(-Math.PI / 2);
    c.lineWidth = 17;
    c.strokeStyle = '#b7c4ba';
    c.beginPath();
    c.arc(0, mid, 84, 0, Math.PI * 2);
    c.stroke();
    c.lineWidth = 14;
    c.strokeStyle = '#293440';
    c.stroke();
    c.lineWidth = 0.18;
    c.strokeStyle = '#d5b46b';
    c.stroke();
    c.fillStyle = '#121f2e44';
    c.fillRect(-11, mid - 62, 25, 128);
    c.fillStyle = '#4c5965';
    c.fillRect(-11.45, mid - 64, 22.9, 128);
    c.strokeStyle = '#' + color.toString(16);
    c.lineWidth = 0.4;
    c.strokeRect(-11.45, mid - 64, 22.9, 128);
    line(-0.15, mid - 64, -0.15, mid + 64, '#edc47a', 0.14);
    line(0.15, mid - 64, 0.15, mid + 64, '#edc47a', 0.14);
    c.restore();
  }
  if (g.world && g.z + radius > 610) North.draw(c);
  c.fillStyle = '#6b947d';
  c.fillRect(-54, 504, 276, 106);
  road(-54, 546, 222, 546);
  for (const mid of Harbor.lanes) {
    road(mid, 348, mid, 610);
    line(mid - 10, 348, mid - 10, 504, '#b1c7c2', 0.6);
    line(mid + 10, 348, mid + 10, 504, '#b1c7c2', 0.6);
  }
  for (const side of [-1, 1]) {
    c.lineCap = 'round';
    line(side * 392, -312, side * 392, 312, '#9caeab', 34);
    line(side * 392, -312, side * 392, 312, '#26333f', 31);
    c.lineCap = 'butt';
    for (const z of Highway.exits) road(side * 336, z, side * 392, z);
    line(side * 392, -312, side * 392, 312, '#c8ac70', 1.1);
    c.setLineDash([5, 5]);
    for (const offset of [-11, -6, 6, 11])
      line(side * 392 + offset, -312, side * 392 + offset, 312, '#d3dcd7', 0.16);
    c.setLineDash([]);
  }
  overheadTolls(c, g, visible, scale);
  const label = (x, z, text, size = 1.7, color = '#edf0e4') => {
    if (!visible(x, z, 0)) return;
    c.save();
    c.translate(x, z);
    c.rotate(-g.cam);
    c.scale(1, -1);
    c.font = '600 ' + size + 'px sans-serif';
    c.fillStyle = color;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(text, 0, 0);
    c.restore();
  };
  for (const b of District.blocks) {
    if (!visible(b.x, b.z, Math.max(b.w, b.d))) continue;
    if (LivingCity.detail(g)) {
      LivingCity.building(c, b, g, label, scale);
      continue;
    }
    const shift = g.world ? Math.min(7, b.h * 0.14) * (1 - (g.darkness || 0) * 0.76) : 1.8;
    c.fillStyle = '#17223355';
    c.fillRect(b.x - b.w + shift, b.z - b.d - shift, b.w * 2, b.d * 2);
    c.fillStyle = '#5c6878';
    c.fillRect(b.x - b.w, b.z - b.d, b.w * 2, b.d * 2);
    c.fillStyle = '#' + b.color.toString(16).padStart(6, '0');
    c.fillRect(b.x - b.w + 0.65, b.z - b.d + 0.65, b.w * 2 - 1.3, b.d * 2 - 1.3);
    c.strokeStyle = '#b4bab455';
    c.lineWidth = 0.2;
    c.strokeRect(b.x - b.w + 0.9, b.z - b.d + 0.9, b.w * 2 - 1.8, b.d * 2 - 1.8);
    c.fillStyle = '#8893a0';
    c.fillRect(b.x - 3, b.z - 1, 4.1, 2.6);
    c.fillStyle = '#465463';
    c.fillRect(b.x - 2.55, b.z - 0.6, 3.2, 1.8);
    for (let k = -b.w + 2; k < b.w - 1; k += 3) {
      c.fillStyle = '#e3c588';
      c.fillRect(b.x + k, b.z - b.d + 0.13, 1.3, 0.25);
    }
    const side = Math.sign(b.z - Math.round(b.z / 84) * 84),
      front = b.z - side * b.d;
    c.fillStyle = '#a9c9c9';
    c.fillRect(b.x - 1, front - 0.22, 2, 0.44);
    if (b.z < -45 && b.h < 35) {
      for (let k = -4; k <= 4; k += 1) {
        c.fillStyle = k % 2 ? '#e6c8a0' : '#b97850';
        c.fillRect(b.x + k, front - side * 1.5, 0.95, 1.4);
      }
      label(b.x, b.z, 'MARKET', 1.25, '#f0dec0');
    }
  }
  for (const t of District.trees) {
    if (!visible(t.x, t.z, 4)) continue;
    c.fillStyle = '#162e3155';
    c.beginPath();
    c.ellipse(t.x + 1, t.z - 1, 2.5, 2, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#3b795f';
    c.beginPath();
    c.arc(t.x, t.z, 2.3, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#65a17e';
    c.beginPath();
    c.arc(
      t.x - 0.5 + (g.world && !reduce ? 0.22 * Math.sin(g.t * 1.45 + t.z * 0.08) : 0),
      t.z + 0.5,
      1.5,
      0,
      Math.PI * 2,
    );
    c.fill();
  }
  if (g.world) for (const p of Career.stops) label(p.x, p.z, p.name, 1.45, '#9affee');
  const fountain = CityDetails.fountain;
  for (const [radius, color] of [
    [fountain.r + 0.2, '#17293855'],
    [fountain.r, '#d4c9b5'],
    [fountain.r - 0.45, '#448fa5'],
  ]) {
    c.fillStyle = color;
    c.beginPath();
    c.arc(fountain.x, fountain.z, radius, 0, Math.PI * 2);
    c.fill();
  }
  c.strokeStyle = '#a4e0dc';
  c.lineWidth = 0.14;
  for (let i = 0; i < 3; i++) {
    c.beginPath();
    c.arc(fountain.x, fountain.z, 0.6 + (i + ((reduce ? 0 : g.t * 0.5) % 1)) * 0.7, 0, Math.PI * 2);
    c.stroke();
  }
  c.fillStyle = '#d8d6bd';
  c.fillRect(fountain.x - 0.25, fountain.z - 0.25, 0.5, 0.5);
  for (const stop of CityDetails.stops) {
    if (!visible(stop.x, stop.z, 5)) continue;
    c.fillStyle = '#25475b';
    c.fillRect(stop.x + 0.8, stop.z - 3, 2.7, 6);
    c.fillStyle = '#68a8a9';
    c.fillRect(stop.x + 1, stop.z - 2.8, 2.3, 5.6);
    label(stop.x + 2, stop.z, 'BUS', 0.95);
  }
  c.fillStyle = '#f3eee0';
  c.fillRect(hospital.x - 6, hospital.z - 1, 12, 6);
  c.fillStyle = '#2c9a9f';
  c.fillRect(hospital.x - 1, hospital.z - 0.5, 2, 5);
  c.fillRect(hospital.x - 2.5, hospital.z + 1, 5, 2);
  label(hospital.x, hospital.z + 8, 'HOSPITAL', 1.5);
  label(-23, 25, 'SUNSET PLAZA', 1.6, '#d4d1b8');
  label(-100, -125, 'SOUTH MARKET', 1.7);
  label(-130, 160, 'WEST HOMES', 1.7);
  label(75, 568, 'BEACON ISLAND', 2);
  LivingCity.eventDecor(c, g, visible, label);
  globalThis.CityWeather?.overhead(c, g, visible, scale);
  globalThis.Trips?.overhead(c, g, visible, scale);
  const controls = g.life.trafficPolice?.units || [];
  for (const b of g.life.trafficPolice?.barriers || []) {
    if (!visible(b.x, b.z, 3)) continue;
    c.save();
    c.translate(b.x, b.z);
    c.rotate(-b.yaw);
    c.fillStyle = '#192438';
    c.fillRect(-1.6, -0.44, 3.2, 0.88);
    c.fillStyle = '#ff7528';
    c.fillRect(-1.55, -0.36, 3.1, 0.72);
    c.fillStyle = '#fff';
    for (let i = 0; i < 5; i++) {
      const x = -1.5 + i * 0.6;
      c.beginPath();
      c.moveTo(x, -0.36);
      c.lineTo(x + 0.28, -0.36);
      c.lineTo(x + 0.55, 0.36);
      c.lineTo(x + 0.27, 0.36);
      c.fill();
    }
    if (b.progress > 0) {
      c.fillStyle = '#46efc2';
      c.fillRect(-1.55, 0.43, 3.1 * b.progress, 0.17);
    }
    c.restore();
  }
  for (const control of controls)
    policeArrows(control, (x, z, yaw) => {
      if (!visible(x, z, 4)) return;
      c.save();
      c.translate(x, z);
      c.rotate(-yaw);
      c.strokeStyle = '#62f69c';
      c.lineWidth = 0.45;
      for (const offset of [0, 1.9]) {
        c.beginPath();
        c.moveTo(-1.2, offset - 0.52);
        c.lineTo(0, offset + 0.49);
        c.lineTo(1.2, offset - 0.52);
        c.stroke();
      }
      c.restore();
    });
  if (g.settings?.effects !== false)
    for (const mark of g.tyreMarks || []) {
      if (!visible(mark.x, mark.z, 2)) continue;
      c.save();
      c.translate(mark.x, mark.z);
      c.rotate(-mark.yaw);
      c.globalAlpha = Math.max(0, 0.5 - (g.t - mark.age) * 0.055);
      c.fillStyle = '#101c25';
      for (const side of [-1, 1]) c.fillRect(side * 0.76 - 0.08, -1.7, 0.16, 0.85);
      c.restore();
    }
  const show = (v) => visible(v.x, v.z, 5);
  CityScene.map(c, g, visible);
  for (const v of g.life.parked)
    if (show(v))
      overheadVehicle(
        c,
        g.duty?.units.get(v) || v,
        g.t,
        Math.hypot(v.x - g.x, v.z - g.z) < 20,
        g.living,
      );
  for (const v of g.life.cars)
    if (show(v)) overheadVehicle(c, g.duty?.units.get(v) || v, g.t, v.flagged, g.living);
  for (const v of g.life.rescues || []) if (show(v)) overheadVehicle(c, v, g.t, false, g.living);
  for (const v of g.patrol.units)
    if (v.visible && show(v)) overheadVehicle(c, v, g.t, false, g.living);
  if (g.aidCall?.unit && show(g.aidCall.unit)) overheadResponder(c, g.aidCall.unit, g);
  for (const control of controls)
    if (control.vehicle !== false && control.visible !== false && show(control))
      overheadResponder(c, control, g);
  if (g.parkedPlayer && show(g.parkedPlayer))
    overheadVehicle(c, g.parkedPlayer, g.t, true, g.living);
  const person = (p, color) => {
    if (p.hidden || !show(p)) return;
    c.save();
    c.translate(p.x, p.z);
    c.rotate(-(p.fall?.yaw ?? p.yaw ?? 0));
    c.fillStyle = '#14233155';
    c.beginPath();
    c.ellipse(0.2, -0.2, 0.4, 0.6, 0, 0, Math.PI * 2);
    c.fill();
    const down = !!p.fall,
      kneel = p.kneel > 0.25;
    c.fillStyle = color;
    c.beginPath();
    c.ellipse(
      0,
      down ? -0.34 : 0,
      down ? 0.28 : kneel ? 0.4 : 0.33,
      down ? 0.65 : kneel ? 0.34 : 0.46,
      0,
      0,
      Math.PI * 2,
    );
    c.fill();
    c.strokeStyle = color;
    c.lineWidth = 0.15;
    c.beginPath();
    c.moveTo(-0.27, 0);
    c.lineTo(-0.35, kneel ? 0.6 : 0.21);
    c.moveTo(0.27, 0);
    c.lineTo(0.35, kneel ? 0.6 : 0.21);
    c.stroke();
    if (p.tint === 7) {
      c.fillStyle = '#d7ed73';
      c.fillRect(-0.31, -0.08, 0.62, 0.12);
    }
    c.fillStyle = '#dfb18c';
    c.beginPath();
    c.arc(0, down ? 0.35 : kneel ? 0.23 : 0, 0.2, 0, Math.PI * 2);
    c.fill();
    LivingCity.pedestrian(c, p, g);
    if (p.parcel) {
      c.fillStyle = '#c99b62';
      c.fillRect(-0.26, 0.25, 0.52, 0.42);
      c.strokeStyle = '#e2c397';
      c.lineWidth = 0.07;
      c.strokeRect(-0.26, 0.25, 0.52, 0.42);
    }
    c.restore();
  };
  for (const p of g.life.people)
    person(p, ['#cd8f67', '#71b7b5', '#c8bc83', '#b58aac', '#748fb8', '#c4a98d'][p.tint % 6]);
  for (const v of g.patrol.units) if (v.officer) person(v.officer, '#44719a');
  if (g.duty) {
    const { posts, bay: b, depart } = g.duty;
    if (depart && show(depart)) overheadVehicle(c, depart, g.t, false, g.living);
    for (const p of posts) if (!p.hidden && show(p)) overheadTrafficOfficer(c, p, scale);
    if (show(b)) {
      line(
        b.x + 2,
        b.z,
        b.x + 2 - 4 * Math.cos((b.open * Math.PI) / 2),
        b.z,
        b.open > 0.8 ? '#44ffc0' : '#ff443f',
        0.48,
      );
      line(b.x - 1.8, b.z - 3.5, b.x + 1.8, b.z - 3.5, '#ffde64', 0.26);
      overheadTrafficOfficer(c, b.officer, scale);
      label(b.x, b.z + 3, 'CHECK', 1.45, '#94eaff');
    }
  }
  for (const gate of g.life.gates)
    if (gate.officer && show(gate.officer)) overheadTrafficOfficer(c, gate.officer, scale);
  const trafficTags = [];
  for (const control of controls) {
    const p = control.officer,
      directing = trafficDirecting(control);
    if (p && !directing) {
      if (control.phase === 'patrol') person(p, '#dbfb3b');
      else if (!p.hidden && show(p)) overheadTrafficOfficer(c, p, scale);
    }
    if (directing && show(p)) {
      c.save();
      c.translate(p.x, p.z);
      c.rotate(-p.yaw);
      const k = Math.max(1, Math.min(1.9, 10 / scale));
      c.scale(k, k);
      const wave = p.go ? Math.max(0, Math.min(1, p.wave || 0)) : 1;
      const guiding = p.go && p.guideSide;
      // Facing the driver, the officer's left is the driver's right.
      if (guiding > 0) c.scale(-1, 1);
      const arm = guiding ? 0.89 - 0.08 * wave : 0.81 - 0.42 * wave;
      c.lineCap = 'round';
      c.strokeStyle = '#1c325d';
      c.lineWidth = 0.18;
      c.beginPath();
      c.moveTo(-0.65, 0.19);
      c.lineTo(0.2, 0);
      c.lineTo(arm, 0.14 + 0.41 * wave);
      c.stroke();
      c.fillStyle = '#fff';
      c.fillRect(arm - 0.093, 0.05 + 0.41 * wave, 0.18, 0.18);
      c.fillStyle = '#dbfb3b';
      c.fillRect(-0.32, -0.26, 0.64, 0.5);
      c.fillStyle = '#183459';
      c.beginPath();
      c.arc(0, 0, 0.205, 0, Math.PI * 2);
      c.fill();
      c.fillRect(-0.17, 0.14, 0.34, 0.13);
      c.fillStyle = p.go ? '#24fa90' : '#f63557';
      c.strokeStyle = '#fff';
      c.lineWidth = 0.06;
      c.beginPath();
      c.arc(-0.67, 0.2, 0.23, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      if (!p.go) {
        c.fillStyle = '#fff';
        c.fillRect(-0.82, 0.16, 0.3, 0.08);
      } else {
        c.strokeStyle = '#12354a';
        c.lineWidth = 0.055;
        c.beginPath();
        c.moveTo(-0.77, 0.22);
        c.lineTo(-0.67, 0.12);
        c.lineTo(-0.57, 0.22);
        c.stroke();
        if (guiding) {
          c.strokeStyle = '#65ffdc';
          c.lineWidth = 0.092;
          c.beginPath();
          c.moveTo(1.02, 0.52);
          c.lineTo(1.25, 0.3);
          c.lineTo(1.02, 0.08);
          c.stroke();
        }
      }
      c.restore();
    }
    const anchor = p || control;
    if (control.phase !== 'patrol' && !anchor.hidden && !view.detailTarget && show(anchor)) {
      const aspect = g.world?.camera === 'Angled map' ? 0.72 : 1;
      const k = Math.max(1.08, 10 / scale),
        s = Math.sin(g.cam),
        co = Math.cos(g.cam);
      const shift = trafficTagShift(
        trafficTags,
        (anchor.x * co - anchor.z * s) * scale,
        -(anchor.x * s + anchor.z * co) * scale * aspect,
        (scale * k) / 10,
      );
      if (shift < 0) continue;
      const gap = ((2.6 + shift * 0.1) * k) / aspect;
      c.save();
      c.translate(anchor.x + gap * Math.sin(g.cam), anchor.z + gap * Math.cos(g.cam));
      c.rotate(-g.cam);
      c.scale(k / 10, -k / (10 * aspect));
      trafficTag(c, control);
      c.restore();
    }
  }
  for (const unit of g.life.rescues || []) {
    if (unit.cot && show(unit.cot)) {
      const cot = unit.cot;
      c.save();
      c.translate(cot.x, cot.z);
      c.rotate(-cot.yaw);
      c.fillStyle = '#183b4855';
      c.fillRect(-0.5, -1.2, 1, 2.4);
      c.fillStyle = '#dae9e7';
      c.fillRect(-0.37, -1.08, 0.74, 2.16);
      c.strokeStyle = '#f2ba52';
      c.lineWidth = 0.09;
      c.strokeRect(-0.39, -1.18, 0.78, 2.36);
      c.fillStyle = '#52bdc9';
      c.fillRect(-0.31, -0.93, 0.62, 1.55);
      c.fillStyle = '#deb28d';
      c.beginPath();
      c.arc(0, 0.8, 0.21, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#143244';
      for (const side of [-1, 1])
        for (const z of [-0.7, 0.7]) c.fillRect(side * 0.43 - 0.08, z - 0.1, 0.16, 0.2);
      c.restore();
    }
    if (unit.medic) person(unit.medic, '#13858b');
    if (unit.partner) person(unit.partner, '#13858b');
    if (unit.handoff) person(unit.handoff, '#13858b');
    if (unit.phase === 'care' && unit.medic) {
      const kit = localPoint(unit.medic, 0.65, 0.1);
      c.fillStyle = '#166f78';
      c.fillRect(kit.x - 0.2, kit.z - 0.16, 0.4, 0.32);
      c.fillStyle = '#d7eff0';
      c.fillRect(kit.x - 0.12, kit.z - 0.03, 0.24, 0.06);
      c.fillRect(kit.x - 0.03, kit.z - 0.12, 0.06, 0.24);
    }
    const caption = {
      walk: 'RESPONDERS',
      care: 'ASSESSING',
      lift: 'STRETCHER',
      carry: 'TO AMBULANCE',
      load: 'LOADING',
      transport: 'TO HOSPITAL',
      unload: 'HOSPITAL TEAM',
      admit: 'PATIENT HANDOFF',
    }[unit.phase];
    if (!view.detailTarget && caption && show(unit))
      label(unit.x, unit.z + 5.2, caption, Math.max(1.15, 10 / scale), '#b8f3ed');
  }
  for (const v of g.life.cars)
    if (v.service?.kind === 'bus' && show(v) && v.service.state === 'stop')
      label(
        v.x,
        v.z + 5,
        'BUS ' + v.service.line + ' · BOARDING',
        Math.max(1.1, 9 / scale),
        '#ccf4e5',
      );
  if (!walk) overheadVehicle(c, g, g.t, false, g.living);
  const suit = OpenWorld.suit(g) || '#f5c25e';
  if (walk) person(g, suit);
  else if (g.onFoot || g.changing) {
    const p = g.walker;
    person(p, suit);
  }
  c.restore();
}

function drawRoam(view, g) {
  const walking = g.driver === 'out';
  if (walking) {
    const player = g,
      point = g.walker;
    g = Object.assign(Object.create(player), {
      x: point.x,
      z: point.z,
      lower: point.lower,
      footX: 0,
      footY: 0,
      parkedPlayer: player,
    });
  }
  const { w, h, c } = view,
    dt = Math.min(0.08, g.t - view.last);
  view.last = g.t;
  const rescue = (view.rescue = rescueInset(g, w, h));
  const blend = g.door * g.door * (3 - 2 * g.door);
  const look = g.settings?.reducedMotion ? 0 : Math.min(1, g.speed / 42);
  view.cockpit = g.world?.camera === 'Cockpit' && g.seated;
  view.ground = h * (0.79 - 0.14 * blend - 0.018 * look);
  view.hor = h * 0.37;
  view.lane = Math.min(w * 0.32, h * 0.42) * (1 - 0.39 * blend) * (1 - 0.08 * look);
  if (g.world) {
    view.lane *= g.world.zoom / 100;
    if (g.world.camera === 'High chase') {
      view.hor = h * 0.25;
      view.lane *= 0.76;
    }
    if (view.cockpit) view.hor = h * 0.46;
    if (g.world.camera === 'Cinematic' && !g.settings.reducedMotion) {
      view.lane *= 0.8 + 0.12 * Math.cos(g.t * 0.36);
      view.hor = h * (0.34 + 0.055 * Math.sin(g.t * 0.36));
    }
    if (['Top down', 'Angled map', 'North map'].includes(g.world.camera)) {
      const base = view;
      view = Object.create(base);
      view.cityMesh = null;
      view.overheadCamera = base.topCamera;
      view.base = base;
    }
  }
  view.follow = 0;
  const offset = g.onFoot ? g.footX / (1 - g.footY * 0.15) : 0.85 * g.side;
  view.follow = blend * 0.5 * offset * view.lane * 0.715;
  if (view.cityMesh === undefined) {
    try {
      // Keep the offscreen context reachable while Canvas handles lost frames.
      // Rebuild only GPU resources on the same canvas after a restore event.
      const mesh = (view.cityMesh = new CityMesh(view.cityGL?.canvas));
      if (!view.cityGL) {
        view.cityGL = mesh.gl;
        mesh.canvas.addEventListener('webglcontextlost', (event) => {
          event.preventDefault();
          view.cityMesh = null;
        });
        mesh.canvas.addEventListener('webglcontextrestored', () => {
          if (view.cityMesh === null) view.cityMesh = undefined;
        });
      }
    } catch (e) {
      console.warn(e);
      view.cityMesh = null;
    }
  }
  if (view.cityMesh) {
    if (g.world && g.world.clock !== 'Manual') {
      citySky(c, 1, w, Math.ceil(view.hor + 1), Math.sin(g.cam) * w * 0.22);
      c.save();
      c.globalAlpha = g.cityClock?.dawn ?? 1 - Math.abs(g.darkness * 2 - 1);
      citySky(c, 0, w, Math.ceil(view.hor + 1), Math.sin(g.cam) * w * 0.22);
      c.globalAlpha = g.darkness;
      citySky(c, 3, w, Math.ceil(view.hor + 1), Math.sin(g.cam) * w * 0.22);
      c.restore();
    } else
      citySky(
        c,
        g.settings?.timeOfDay === 'night' ? 3 : 0,
        w,
        Math.ceil(view.hor + 1),
        Math.sin(g.cam) * w * 0.22,
      );
    c.fillStyle = '#574363';
    c.fillRect(0, view.hor, w, h);
    try {
      view.cityMesh.render(g, view);
    } catch {
      view.cityMesh = null;
    }
  }
  if (!view.cityMesh) overheadCity(view, g, dt);
  else if (!view.cockpit) {
    const pose = Object.create(g);
    pose.lane = 1.5;
    pose.steer = Math.max(-1, Math.min(1, (g.yaw - g.cam) * 3));
    if (walking) view.occupant(pose, w / 2, view.ground, view.lane * 0.715);
    else view.player(pose, dt, view.playerFrame);
  }
  if (rescue) {
    const { width, height, left, top } = rescue;
    c.save();
    c.translate(left, top);
    if (!view.cityMesh) {
      c.save();
      c.beginPath();
      c.rect(0, 0, width, height);
      c.clip();
      overheadCity({ c, w: width, h: height, detailTarget: rescue }, g, dt);
      c.restore();
    }
    c.lineWidth = 2;
    c.strokeStyle = '#71ead9';
    c.strokeRect(0, 0, width, height);
    c.fillStyle = '#113546';
    c.fillRect(0, 0, 19, 19);
    c.fillStyle = '#78ffe4';
    c.fillRect(8, 4, 3, 11);
    c.fillRect(4, 8, 11, 3);
    c.restore();
  }
  if (view.base) view.base.topCamera = view.overheadCamera;
  globalThis.CityWeather?.finish(view, g);
  if (g.world) OpenWorld.atmosphere(view, g);
  if (view.cockpit && view.cityMesh) Cockpit.draw(view, g);
  CityScene.effects(view, g);
  const side = Math.min(w * 0.23, h * 0.22, 165),
    x = side * 0.5 + Math.max(12, w * 0.024),
    y = side * 0.5 + Math.max(12, h * 0.03);
  cityMap(c, g, x, y, side);
  c.lineWidth = 2;
  c.strokeStyle = '#9eeeff';
  c.strokeRect(x - side / 2, y - side / 2, side, side);
  c.fillStyle = '#fff';
  c.font = 'bold 12px sans-serif';
  c.textAlign = 'center';
  c.fillText('N', x, y - side * 0.5 + 14);
}
