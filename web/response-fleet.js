/**
 * response-fleet.js — Emergency response vehicles.
 * Controls response and assistance vehicle helpers.
 * Beginner guide: docs/CODE_GUIDE.md. Script load order is defined in web/index.html.
 */
/* Escape City Drift 2.4.5 • Roadside response units.
 * Vehicles follow the outer edge of an existing street, with a
 * separate stopping bay. Only enter or retire beyond the camera envelope.
 */
'use strict';
class FleetCrew extends IncidentCrew {
  static horizon(g) {
    const w = globalThis.innerWidth || 1280,
      h = globalThis.innerHeight || 720;
    const scale = 100 / (g.world?.zoom || 100);
    return Math.max(180, (Math.hypot(w, h) / Math.max(1, Math.min(w, h))) * 49 * scale + 23);
  }
  static dispatch(manager, g, q, role, free) {
    if (
      manager.crews.filter((c) => c.unit?.vehicle !== false).length >=
      manager.config.maxVehicleCrews
    )
      return null;
    const far = trDistance(q.site, g) > 225;
    const foot = free.length
      ? trDistance(free[0].officer, q.cause === 'signal' ? q.site : q.blocker || q.head || q.site)
      : Infinity;
    // Keep short assignments on foot. Reserve trucks for crashes, longer
    // queues and off-screen highway work. The operator still walks to inspect.
    if ((role === 'lead' && foot < 75) || (role === 'support' && foot < 51 && q.severity < 3))
      return null;
    if (g.t < (q.fleetRetry?.[role] || 0)) return null;
    const type =
      role === 'recovery'
        ? q.cause === 'signal' || q.cause === 'obstruction'
          ? 'maintenance'
          : q.cause === 'accident' || q.count >= 5 || far
            ? 'tow'
            : 'roadside'
        : role === 'support' || (q.severity < 3 && !far)
          ? 'motorcycle'
          : 'patrol';
    const c = new FleetCrew(manager, q, role);
    if (!c.plan(g, type)) return null;
    c.notice(
      g,
      {
        motorcycle: 'Traffic motorcycle dispatched',
        patrol: 'Traffic police car dispatched',
        tow: 'Tow truck dispatched',
        maintenance: 'Maintenance van dispatched',
        roadside: 'Roadside assistance dispatched',
      }[type],
    );
    c.state = TRS.TRAVELLING_TO_INCIDENT;
    return c;
  }
  target() {
    const q = this.incident;
    return q.cause === 'signal' && q.node ? q.node : q.blocker || q.head || q.site;
  }
  // Use the full oriented footprint, including long van ends, when checking
  // moving vehicles, signal approaches, crossing pedestrians and buildings.
  open(g, x, z, yaw) {
    const u = this.unit,
      l = this.life,
      v = { x, z, yaw, lower: false, bodyType: u.bodyType };
    if (District.solid(x, z, 1.25) || vehiclesOverlap(v, g)) return false;
    const hit = (b) => Math.abs(b.x - x) < 8 && Math.abs(b.z - z) < 8 && vehiclesOverlap(v, b);
    if (
      l.parked.some(hit) ||
      l.cars.some(hit) ||
      l.rescues.some(hit) ||
      (g.patrol?.units || []).some(hit)
    )
      return false;
    const foot = (p) => insideVehicle(v, p.x, p.z, 0.58);
    if ((g.onFoot && g.walker && foot(g.walker)) || l.people.some((p) => !p.hidden && foot(p)))
      return false;
    if (this.manager.barriers.some(hit)) return false;
    return !this.manager.units.some(
      (b) => b !== u && ((b.vehicle !== false && hit(b)) || (b.officer && foot(b.officer))),
    );
  }
  // Signed street coordinates avoid corner-cutting across buildings. Try both
  // approaches and a perpendicular access road at junctions if necessary.
  point(s, r) {
    const { road, dir, mid } = this.unit;
    return road ? { x: dir * s, z: mid - dir * r } : { x: mid + dir * r, z: dir * s };
  }
  plan(g, type) {
    const q = this.incident,
      t = this.target(),
      horizon = FleetCrew.horizon(g);
    const service = this.role === 'recovery',
      highway = q.highway;
    this.unit = {
      ...q,
      role: this.role,
      vehicle: true,
      visible: true,
      investigated: false,
      fleetType: type,
      bodyType: service ? 'van' : 'car',
      towTruck: type === 'tow',
      car: service ? 8 : 4,
      lower: false,
      speed: 0,
      flash: 0,
      pulse: false,
      phase: 'arriving',
      officer: null,
      greenAxis: null,
      age: 0,
      elapsed: 0,
      clearFor: 0,
      blockedFor: 0,
    };
    const u = this.unit;
    for (const road of q.node ? [q.axis, 1 - q.axis] : [q.axis]) {
      if (road !== q.axis && trDistance(t, q.node) > 38) continue;
      const mid = road === q.axis ? (highway ? highway.mid : q.line) : road ? q.node.z : q.node.x;
      const along = road ? t.x : t.z,
        opposite = !!q.alternateApproach;
      // The normal shoulder has clearance to the moving lane at 3.6 m
      // and the parked lane at 9 m. Stay outside the central divider.
      const narrow = !road && t.z > 346 && t.z < 505;
      const track = highway ? 15.72 : 6.38,
        bay = highway ? 15.72 : narrow ? 7.65 : 8.85;
      for (const sign of highway ? [q.sign] : opposite ? [-q.sign, q.sign] : [q.sign, -q.sign]) {
        const yaw = road ? (sign * Math.PI) / 2 : sign > 0 ? 0 : Math.PI;
        Object.assign(u, { road, dir: sign, mid, yaw, track, bay });
        const at = along * sign;
        // Never park within a junction, across a crossing or inside the queue.
        for (const lead of [7, 12, 18, 23, -7, -13, -20, 31]) {
          const stop = at - lead,
            p = this.point(stop, bay);
          const gap = Math.abs(stop - Math.round(stop / 84) * 84);
          if ((!highway && gap < 19) || (highway && Math.abs(stop) > 307) || trDistance(t, p) > 37)
            continue;
          if (
            !this.open(g, p.x, p.z, yaw) ||
            this.manager.units.some((v) => v.vehicle !== false && trNear(p, v.stop || v, 8))
          )
            continue;
          const startAt = stop - 26;
          let origin = null;
          for (let s = startAt; s > stop - 450; s -= 6) {
            const a = this.point(s, track);
            if (District.solid(a.x, a.z, 1.25) || (highway && Math.abs(s) > 306)) break;
            if (trDistance(a, g) < horizon || Math.abs(s - Math.round(s / 84) * 84) < 18) continue;
            if (this.open(g, a.x, a.z, yaw)) {
              origin = { ...a, s };
              break;
            }
          }
          if (!origin) continue;
          Object.assign(u, origin, {
            r: track,
            end: stop,
            stop: p,
            heading: yaw,
            origin: origin.s,
          });
          return true;
        }
      }
    }
    this.unit = null;
    return false;
  }
  leave(g, retry = false) {
    const u = this.unit,
      q = this.incident;
    this.phase('leaving');
    this.light = null;
    u.doorOpen = 0;
    u.officer = null;
    u.greenAxis = null;
    u.reverse = false;
    u.blockedFor = 0;
    u.avoidTo = 0;
    u.passEnd = null;
    // Back out on the arrival shoulder if the road terminates in camera.
    const destination = this.point(u.s + FleetCrew.horizon(g) + trDistance(g, u) + 12, u.track);
    if (District.solid(destination.x, destination.z, 1.25)) u.reverse = true;
    if (retry && !q.resolved) {
      q.alternateApproach = !q.alternateApproach;
      (q.fleetRetry ??= {})[this.role] = g.t + 25;
      if (this.role === 'lead' && q.lead === this) {
        q.lead = null;
        q.nextRetry = g.t + 0.5;
      }
      q.assist = q.assist.filter((c) => c !== this);
    }
  }
  finish(g) {
    const u = this.unit;
    if (!u || u.phase === 'return' || u.phase === 'leaving') return;
    this.light = null;
    u.greenAxis = null;
    for (const v of this.passing.keys()) v.policeOffset = 0;
    this.passing.clear();
    if (!u.officer) {
      this.leave(g);
      return;
    }
    u.guideSide = 0;
    u.winchTarget = null;
    u.bestLeft = null;
    Object.assign(u.officer, {
      radio: false,
      directing: false,
      go: false,
      kneel: 0,
      route: [],
      plan: 0,
      idle: false,
      repairing: false,
      inspecting: false,
      guideSide: 0,
    });
    this.phase('return');
  }
  deployOfficer(g, u) {
    if (!super.deployOfficer(g, u)) return false;
    u.bestLeft = null;
    u.officer.idle = false;
    // Choose a safe door facing the work area before the officer first
    // appears. A second truck can otherwise trap them between parked units.
    const other = localPoint(u, -u.doorSide * 1.48, 0.65);
    if (
      this.footClear(g, u, other.x, other.z) &&
      this.footPath(g, u, other, u.post) &&
      (!this.footPath(g, u, u.door, u.post) ||
        trDistance(u.post, other) < trDistance(u.post, u.door))
    ) {
      Object.assign(u.officer, other);
      u.door = other;
      u.doorOpen = u.doorSide = -u.doorSide;
    }
    return true;
  }
  // Scan ahead only a few times a second. Use a parallel paved strip
  // when a parked object blocks the shoulder. Recheck each actual step.
  bypass(g, direction) {
    const u = this.unit;
    if (u.highway) return;
    if (u.passEnd != null) {
      if ((u.passEnd - u.s) * direction > 0) return;
      u.passEnd = null;
    }
    if (g.t < (u.probeAt || 0)) return;
    u.probeAt = g.t + 0.32;
    const ahead = (b) => {
      const d = ((u.road ? b.x : b.z) * u.dir - u.s) * direction;
      if (d < 6 || d > 26) return false;
      const across = (u.road ? u.mid - b.z : b.x - u.mid) * u.dir;
      return Math.abs(across - u.track) < 2.5;
    };
    const b =
      (!g.speed && ahead(g) ? g : null) ||
      this.life.parked.find(ahead) ||
      this.manager.barriers.find(ahead);
    if (!b) return;
    const s = (u.road ? b.x : b.z) * u.dir;
    for (const r of [9.45, 3.55]) {
      let safe = true;
      for (let k = -6; k <= 6; k += 3) {
        const a = this.point(s + k, r);
        if (!this.open(g, a.x, a.z, u.heading)) {
          safe = false;
          break;
        }
      }
      if (safe) {
        u.siding = r;
        u.passEnd = s + direction * 6.25;
        u.detours = (u.detours || 0) + 1;
        return;
      }
    }
  }
  drive(g, dt) {
    const u = this.unit,
      arriving = u.phase === 'arriving',
      direction = u.reverse ? -1 : 1;
    if (!arriving && trDistance(g, u) > FleetCrew.horizon(g) && u.elapsed > 0.5) {
      this.unit = null;
      return;
    }
    const remaining = arriving ? u.end - u.s : Infinity;
    if (arriving && remaining < 0.01) {
      u.speed = 0;
      if (this.deployOfficer(g, u)) return;
      if ((u.blockedFor += dt) > 4) this.leave(g, true);
      return;
    }
    // Yield before the stop line. A driver already inside the junction
    // continues to its clear side using the per-step collision checks.
    const signal =
      !u.highway && Signals.approach(u.x, u.z, u.road, u.dir * direction, g.t, this.life);
    const stop = signal && signal.color !== 'green' ? Math.max(0, signal.distance - 1) : Infinity;
    const aim = Math.min(remaining, stop);
    const limit = Math.min(u.reverse ? 7 : 14.35, Math.sqrt(11 * aim));
    const delta = Math.min(aim, dt * Math.min(limit, u.speed + dt * 4));
    if (delta < 0.00001 && stop < 0.01) {
      u.speed = 0;
      u.signalWait = (u.signalWait || 0) + dt;
      if (u.signalWait > 21) {
        u.signalWait = 0;
        if (!arriving) {
          u.reverse = !u.reverse;
          u.passEnd = null;
        } else if (remaining > 20 || !this.deployOfficer(g, u)) this.leave(g, true);
      }
      return;
    }
    u.signalWait = 0;
    this.bypass(g, direction);
    const s = u.s + delta * direction;
    const rGoal =
      arriving && remaining < 11
        ? u.bay
        : u.passEnd != null || u.avoidTo > g.t
          ? u.siding
          : u.track;
    const r = u.r + Math.max(-delta * 0.3, Math.min(delta * 0.3, rGoal - u.r));
    const a = this.point(s, r),
      yaw = turnToward(
        u.yaw,
        u.heading + Math.atan2(r - u.r, Math.max(0.0001, delta)) * direction,
        dt * 1.4,
      );
    if (this.open(g, a.x, a.z, yaw)) {
      u.x = a.x;
      u.z = a.z;
      u.s = s;
      u.r = r;
      u.yaw = yaw;
      u.speed = delta / dt;
      u.blockedFor = 0;
    } else {
      u.speed = 0;
      u.blockedFor += dt;
      if (
        u.blockedFor > 2 &&
        arriving &&
        remaining < 22 &&
        Math.abs(u.s - Math.round(u.s / 84) * 84) > 18 &&
        this.deployOfficer(g, u)
      )
        return;
      if (u.blockedFor > 4 && g.t >= (u.nextCheck || 0)) {
        u.nextCheck = g.t + 2;
        if (arriving && u.blockedFor > 8) {
          this.leave(g, true);
          return;
        }
        if (!arriving && u.blockedFor > 7) {
          u.reverse = !u.reverse;
          u.passEnd = null;
          u.blockedFor = 0;
          return;
        }
        // A changing shoulder can become occupied between dispatch and arrival.
        // Slide across only via checked incremental movement.
        const next = this.point(u.s + direction * 3, u.bay);
        if (this.open(g, next.x, next.z, u.heading)) {
          u.siding = u.bay;
          u.avoidTo = g.t + 3;
        }
      }
    }
  }
  tick(g, dt) {
    const u = this.unit;
    if (!u) return;
    const q = this.incident;
    if (q.resolved) this.finish(g);
    if (u.phase === 'directing') {
      super.tick(g, dt);
      return;
    }
    u.age += dt;
    u.elapsed += dt;
    beacons(u, u.age);
    if (u.phase === 'arriving' || u.phase === 'leaving') {
      this.drive(g, dt);
      return;
    }
    const back = u.phase === 'return',
      o = u.officer,
      goal = back ? u.door : u.post;
    if (u.elapsed > 0.65) u.doorOpen = 0;
    o.radio = !back && this.role === 'lead' && g.t < (q.radioUntil || 0);
    o.idle = false;
    o.directing = false;
    o.repairing = false;
    o.inspecting = false;
    o.kneel = 0;
    u.winchTarget = null;
    const left = trDistance(o, goal);
    if (u.bestLeft == null || left < u.bestLeft - 0.5) {
      u.bestLeft = left;
      u.progressAt = g.t;
    }
    if (this.walkOfficer(g, u, goal, dt)) {
      if (back) {
        this.leave(g, u.retryDispatch);
        return;
      }
      this.phase('directing');
      u.nextPass = 0;
      u.bestLeft = null;
      return;
    }
    if (g.t - u.progressAt > this.manager.config.stalledFor) {
      o.route = [];
      o.plan = 0;
      u.bestLeft = null;
      if (back) {
        if (trDistance(o, u) < 3.6) {
          const side = relativeTo(u, o.x, o.z).right < 0 ? -1 : 1;
          const door = localPoint(u, side * 1.55, 0);
          if (this.footClear(g, u, door.x, door.z) && this.footPath(g, u, o, door)) {
            u.door = door;
            return;
          }
        }
        for (const side of [u.doorSide, -u.doorSide]) {
          const door = localPoint(u, side * 1.48, 0.65);
          if (this.footClear(g, u, door.x, door.z)) {
            u.door = door;
            break;
          }
        }
      } else if ((u.retries = (u.retries || 0) + 1) <= 2) {
        u.failedPost = goal;
        this.setPost(g);
      } else {
        u.retryDispatch = true;
        this.finish(g);
      }
    }
  }
}
