/**
 * junction-recovery.js — Traffic junction recovery.
 * Handles road congestion and related recovery logic.
 * Beginner guide: docs/CODE_GUIDE.md. Script load order is defined in web/index.html.
 */
// Resolve a locked junction by giving one checked exit path priority.
// All vehicle motion, indicator changes and collision checks stay in the traffic engine.
'use strict';
class JunctionRecovery {
  static priority(q, a, b) {
    const move = q.junctionMove;
    if (!move || move.back || move.correctLane || (a !== move.car && b !== move.car)) return 0;
    const pilot = move.car,
      other = pilot === a ? b : a;
    if (!move.hold.has(other) || trDisabled(other) || other.yielding) return 0;
    const pos = relativeTo(pilot, other.x, other.z);
    if (
      !pilot.arc &&
      pilot.axis === other.axis &&
      pilot.sign === other.sign &&
      pos.front > 0 &&
      Math.abs(pos.right) < 2.55
    )
      return 0;
    return pilot === a ? 1 : -1;
  }
  static cap(v, t, speed) {
    v.policeCapUntil = t + 0.22;
    v.policeCap = speed;
  }
  static rejoin(g, p, v) {
    const center = {
      x: v.x - (v.shiftX || 0),
      z: v.z - (v.shiftZ || 0),
      bodyType: v.bodyType,
      yaw: v.yaw,
    };
    // Hold the bypass until the original lane is clear of the vehicle's rear.
    const obstacle = (b) => {
      if (v === b || !trNear(center, b, 9) || separated(v, b)) return false;
      const rel = relativeTo(center, b.x, b.z);
      return Math.abs(rel.right) < 2.65 && Math.abs(rel.front) < 6;
    };
    return !obstacle(g) && !p.life.cars.some(obstacle) && !p.life.parked.some(obstacle);
  }
  static stop(q) {
    const m = q.junctionMove;
    if (!m) return;
    if (m.car.junctionOffset === q.id) {
      m.car.junctionOffset = 0;
      m.car.policeOffset = 0;
    }
    q.junctionMove = null;
  }
  static eligible(v) {
    return (
      !v.highway &&
      !v.change &&
      !v.pull &&
      !v.policeOffset &&
      !v.junctionOffset &&
      !trDisabled(v) &&
      !trNormalStop(v) &&
      !below(v) &&
      !Highway.connector(v)
    );
  }
  static clear(g, p, car, at, near) {
    if (
      District.solid(at.x, at.z, 1.25) ||
      vehiclesOverlap(at, g) ||
      insideVehicle(at, g.x, g.z, 1.2, g.lower)
    )
      return false;
    if (g.onFoot && g.walker && insideVehicle(at, g.walker.x, g.walker.z, 0.65)) return false;
    if (
      p.occupied(at.x, at.z, 1.7, false) ||
      p.life.crossing.some((w) => insideVehicle(at, w.x, w.z, 0.65))
    )
      return false;
    for (const b of near) {
      if (b === car || Math.abs(at.x - b.x) > 9 || Math.abs(at.z - b.z) > 9) continue;
      const d = (at.x - b.x) ** 2 + (at.z - b.z) ** 2;
      if (
        (d < 13.08 || vehiclesOverlap(at, b)) &&
        (d <= (car.x - b.x) ** 2 + (car.z - b.z) ** 2 || !vehiclesOverlap(car, b))
      )
        return false;
    }
    return true;
  }
  static path(g, p, v, move, near, lateralOnly = false) {
    const base = {
      x: v.x,
      z: v.z,
      yaw: v.yaw,
      axis: v.axis,
      sign: v.sign,
      angle: v.angle,
      arc: v.arc,
      loop: v.loop,
      route: v.route,
      turns: v.turns,
      car: v.car,
      service: v.service,
      policeDiversion: v.policeDiversion,
    };
    const at = { bodyType: v.bodyType };
    const check = (offset, driving) => {
      at.x = base.x + Math.cos(base.yaw) * offset;
      at.z = base.z - Math.sin(base.yaw) * offset;
      at.yaw = base.yaw;
      if (driving) {
        for (const w of near) {
          if (v === w || w.axis !== base.axis || w.sign !== base.sign || !trNear(w, at, 7))
            continue;
          const gap = relativeTo(at, w.x, w.z);
          if (gap.front > 0 && gap.front < 5.85 && Math.abs(gap.right) < 2.55) return false;
        }
        const player = relativeTo(at, g.x, g.z);
        if (
          player.front > 0 &&
          player.front < 5.55 &&
          Math.abs(player.right) < 2.65 &&
          !separated(at, g)
        )
          return false;
      }
      return this.clear(g, p, v, at, near);
    };
    const steps = Math.ceil(Math.abs(move) / 0.45);
    for (let i = 1; i <= steps; i++) if (!check((move * i) / steps)) return false;
    if (lateralOnly) return true;
    if (!check(move, true)) return false;
    for (let i = 0; i < 22; i++) {
      advanceTraffic(base, 0.6);
      if (!check(move, true)) return false;
    }
    // The chosen lane must have room at the far end to rejoin safely.
    if (move && g.speed < 1) {
      const end = relativeTo(at, g.x, g.z);
      if (end.front > 0 && end.front < 12 && Math.abs(end.right) < 2.65 && !separated(at, g))
        return false;
    }
    return true;
  }
  static tick(p, g, q, dt) {
    const l = p.life,
      t = g.t;
    if (
      q.resolved ||
      !q.investigated ||
      l.priority.has(q.key) ||
      l.rescues.some((a) => trNear(a, q.site, 36)) ||
      !q.lead?.unit ||
      q.lead.passing.size
    ) {
      this.stop(q);
      return;
    }
    const m = q.junctionMove;
    if (m) {
      const v = m.car;
      // In a fully boxed junction, allow a single stopped NPC to reverse
      // up to 1.6 units. Check each small step against moving obstacles.
      if (m.back) {
        for (const car of m.hold) if (!trNormalStop(car)) this.cap(car, t, 0);
        this.cap(v, t, 0);
        const step = Math.min(dt * 1.05, m.back);
        const pose = {
          x: v.x,
          z: v.z,
          yaw: v.yaw,
          axis: v.axis,
          sign: v.sign,
          route: v.route,
          car: v.car,
          bodyType: v.bodyType,
        };
        advanceTraffic(pose, -step);
        if (
          t > m.deadline ||
          !l.cars.includes(v) ||
          !this.eligible(v) ||
          v.arc ||
          v.loop ||
          v.speed > 0.05 ||
          !this.clear(
            g,
            p,
            v,
            pose,
            l.cars.concat(l.parked, p.barriers, l.rescues, g.patrol?.units || []),
          )
        ) {
          this.stop(q);
          return;
        }
        advanceTraffic(v, -step);
        m.back -= step;
        v.braking = true;
        if (!m.reversing) {
          m.reversing = true;
          p.notice(g, q, 'Officer directing drivers to make room');
        }
        if (m.back < 0.001) this.stop(q);
        return;
      }
      if (m.correctLane && Math.abs(v.pull - m.offset) < 0.001) {
        // Rebase only once the lateral animation has completed. The car retains
        // its exact world position and continues on the corrected side of the road.
        v.shiftX = v.shiftZ = v.pull = 0;
        this.stop(q);
        q.nextJunction = t + 0.5;
        return;
      }
      // Try a different opening when another driver blocked the planned exit.
      if (t > m.deadline && trDistance(v, m.start) < 8) {
        q.failedJunction = { car: v, offset: m.offset, until: t + 11 };
      }
      const clear = trDistance(v, m.start) > 12.5 && (!m.offset || this.rejoin(g, p, v));
      if (t > m.deadline || trDisabled(v) || trNormalStop(v) || !l.cars.includes(v) || clear) {
        this.stop(q);
        q.nextJunction = t + 0.5;
        return;
      }
      if (t > (m.nextHold || 0)) {
        m.nextHold = t + 0.5;
        for (const car of l.cars)
          if (car !== v && car.speed < 1.5 && trNear(v, car, 21) && !trNormalStop(car))
            m.hold.add(car);
      }
      for (const car of m.hold) if (!trNormalStop(car)) this.cap(car, t, 0);
      this.cap(v, t, m.correctLane || Math.abs((v.pull || 0) - m.offset) > 0.15 ? 0 : 3.6);
      return;
    }
    if (t < (q.nextJunction || 0) || q.clearFor || !q.count) return;
    q.nextJunction = t + 1;
    if (
      (!q.node && q.cause !== 'wrongway') ||
      ['breakdown', 'accident', 'signal', 'obstruction'].includes(q.cause)
    )
      return;
    const center = q.node || q.site;
    const near = l.cars.filter((v) => trNear(v, center, 47));
    const stopped = near.filter((v) => v.speed < 0.35 && this.eligible(v));
    if (!stopped.length) return;
    const obstacles = near.concat(
      l.parked.filter((v) => trNear(v, center, 47)),
      p.barriers || [],
      l.rescues,
      g.patrol?.units || [],
    );
    // A circular route can cross the same queue twice. At a tangent,
    // guide one stopped driver onto a checked straight exit. Keep its actual
    // position, signal the change and turn the wheels toward the new lane.
    if (q.node && t - q.created > 20 && q.severity >= 3 && onLoop(center.x, center.z)) {
      for (const v of stopped) {
        if (!v.loop || v.speed > 0.1 || v.service || !trNear(v, center, 33)) continue;
        const yaw = v.axis ? (v.sign * Math.PI) / 2 : v.sign === 1 ? 0 : Math.PI;
        if (Math.cos(v.yaw - yaw) < 0.91) continue;
        const lateral = (v.axis ? center.z - v.z : v.x - center.x) * v.sign - 3.6;
        if (Math.abs(lateral) > 6.4 || Math.abs(lateral) < 0.05) continue;
        const test = { ...v, loop: null, yaw };
        if (
          !this.path(
            g,
            p,
            test,
            -lateral,
            obstacles.filter((b) => b !== v),
          )
        )
          continue;
        v.loop = null;
        v.exitYaw = yaw;
        v.policeOffset = 0;
        v.pull = lateral;
        v.shiftX = v.axis ? 0 : v.sign * lateral;
        v.shiftZ = v.axis ? -v.sign * lateral : 0;
        v.recoveredUntil = t + 8;
        v.exitIndicator = -Math.sign(lateral);
        q.diversion = {
          x: center.x + (v.axis ? 84 * v.sign : 0),
          z: center.z + (v.axis ? 0 : 84 * v.sign),
        };
        p.notice(g, q, 'Officer directing traffic off the roundabout');
        return;
      }
    }
    let car,
      offset = 0,
      correctLane = false;
    for (const v of stopped) {
      if (
        v.arc ||
        v.loop ||
        !stopped.some(
          (w) =>
            w !== v &&
            !w.arc &&
            !w.loop &&
            w.axis === v.axis &&
            w.sign !== v.sign &&
            trNear(v, w, 10) &&
            Math.abs(relativeTo(v, w.x, w.z).right) < 2,
        )
      )
        continue;
      const cross = v.axis ? v.z : v.x,
        right = (cross - Math.round(cross / 84) * 84) * v.sign * (v.axis ? -1 : 1);
      if (right < -1 && right > -6 && this.path(g, p, v, 3.6 - right, obstacles, true)) {
        car = v;
        offset = 3.6 - right;
        correctLane = true;
        break;
      }
    }
    // A locked roundabout can have its first conflicting pair just beyond
    // the stop line. Clear the outward driver first, then drain the box.
    // Only use an existing, unobstructed forward path outside the junction.
    if (!car && q.node && q.assistanceArrived && t - q.created > 75 && q.stuckBox) {
      const edge = stopped
        .filter((v) => {
          const d = trDistance(v, center);
          return d > 14 && d < 32 && relativeTo(v, center.x, center.z).front < 0 && v.yieldAt < 3;
        })
        .sort((a, b) => trDistance(b, center) - trDistance(a, center));
      for (const v of edge.slice(0, 6)) {
        if (q.failedJunction?.car === v && q.failedJunction.until > t) continue;
        if (this.path(g, p, v, 0, obstacles)) {
          car = v;
          break;
        }
      }
    }
    if (!car && q.node) {
      const box = stopped
        .filter((v) => trNear(v, center, 15))
        .sort((a, b) => trDistance(a, center) - trDistance(b, center))
        .slice(0, 8);
      if (
        !box.length ||
        (!box.some((v) => v.arc || v.loop) && !box.some((v) => box.some((w) => v.axis !== w.axis)))
      )
        return;
      // Prefer an unobstructed turn. If forecasts form a cycle, inspect a
      // bounded set of temporary offsets on the same road.
      search: for (const side of [0, 3.65, -3.65, 3, -3, 5.7, -5.7]) {
        for (const v of box) {
          if (v.service && side) continue;
          if (
            !v.loop &&
            !v.arc &&
            box.some((other) => {
              if (v === other || v.axis !== other.axis || v.sign !== other.sign) return false;
              const r = relativeTo(v, other.x, other.z);
              return r.front > 0 && r.front < 10 && Math.abs(r.right) < 2.5;
            })
          )
            continue;
          const failed = q.failedJunction;
          if (failed?.car === v && failed.offset === side && failed.until > t) continue;
          if (!this.path(g, p, v, side, obstacles)) continue;
          car = v;
          offset = side;
          break search;
        }
      }
    }
    if (!car && q.node && stopped.length >= 4) {
      const v = stopped.find(
        (v) =>
          !v.loop &&
          !v.arc &&
          !v.service &&
          v.speed < 0.01 &&
          trDistance(v, center) > 8 &&
          trDistance(v, center) < 13 &&
          !(v.policeBackoff > t) &&
          stopped.some(
            (w) =>
              w !== v &&
              w.axis === v.axis &&
              w.sign === v.sign &&
              trNear(w, v, 8) &&
              relativeTo(v, w.x, w.z).front > 0,
          ),
      );
      if (v) {
        v.policeBackoff = t + 20;
        const hold = new Set(stopped.filter((w) => w !== v && trNear(v, w, 25)));
        q.junctionMove = { car: v, hold, back: 1.6, deadline: t + 2.5 };
      }
    }
    if (!car) return;
    const hold = new Set(stopped.filter((v) => v !== car && trNear(car, v, 23)));
    q.junctionMove = {
      car,
      start: { x: car.x, z: car.z },
      hold,
      offset,
      correctLane,
      deadline: t + (offset ? 12 : 8),
    };
    if (offset) {
      car.policeOffset = offset;
      car.junctionOffset = q.id;
    }
    for (const v of hold) this.cap(v, t, 0);
    this.cap(car, t, offset ? 0 : 3.6);
    p.notice(
      g,
      q,
      correctLane
        ? 'Officer guiding driver back into lane'
        : 'Officer directing vehicles through junction',
    );
  }
}
