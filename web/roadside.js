/**
 * roadside.js — Roadside activities.
 * Handles roadside and assistance interactions.
 * Beginner guide: docs/CODE_GUIDE.md. Script load order is defined in web/index.html.
 */
// One active stop per player. All timings use simulation seconds.
const Roadside = (() => {
  const fines = {
    'Red light': 25,
    'Highway speeding': 15,
    'Pedestrian collision': 40,
    'Wrong way': 20,
    'Reckless driving': 30,
  };
  const panel = document.getElementById('roadside');
  const labels = {
    approach: 'Officer approaching',
    window: 'Please lower your window',
    licence: 'Driving licence, please',
    verify: 'Checking driving licence',
    papers: 'Registration and insurance, please',
    registry: 'Checking vehicle documents',
    write: 'Writing citation',
    ticket: 'Documents returned',
    return: 'Officer returning to patrol car',
    enter: 'Officer getting in',
  };
  const buttons = {
    window: 'Lower window',
    licence: 'Show licence',
    papers: 'Show documents',
    ticket: 'Take ticket',
  };
  function phase(s, name) {
    s.phase = name;
    s.elapsed = 0;
    const p = s.unit.officer;
    p.inspecting = ['verify', 'registry', 'write'].includes(name);
    p.radio = name === 'registry' || (name === 'verify' && s.reason === 'Pedestrian collision');
    p.idle = !['approach', 'return'].includes(name);
    p.route = [];
    p.plan = 0;
  }
  function windowPoint(g, side) {
    const at = localPoint(
      g,
      side * (g.bodyType === 'bus' ? 1.86 : 1.68),
      g.bodyType === 'bus' ? 2.6 : g.bodyType === 'van' ? 1.47 : 0.54,
    );
    return { ...at, lower: g.lower };
  }
  function clear(g, t) {
    return !g.solidAt(t.x, t.z, 0.33, t.lower) && !g.life.occupied(t.x, t.z, 0.33, t.lower);
  }
  function start(g) {
    const patrol = g.patrol,
      v = patrol.units[0];
    // When queued behind traffic, let the officer walk the remaining distance.
    const queued = g.duty && patrol.stopTime >= 5 && v?.speed < 0.5 && patrolSight(v, g, 24);
    if (
      !v?.visible ||
      v.officer ||
      v.speed > 4 ||
      Math.hypot(g.x - v.x, g.z - v.z) > (queued ? 24 : 16) ||
      g.t < (patrol.retryStop || 0)
    )
      return;
    const side = [g.side || 1, -(g.side || 1)].find((k) => clear(g, windowPoint(g, k)));
    if (!side) {
      patrol.retryStop = g.t + 1;
      return;
    }
    leavePatrolCar(g, v, 0);
    if (!v.officer) {
      patrol.retryStop = g.t + 1;
      return;
    }
    v.officer.traffic = true;
    const s = (patrol.stop = {
      unit: v,
      side,
      queued,
      reason: patrol.reason,
      amount:
        (Precinct.enabled(g) ? Precinct.rates[patrol.reason] : 0) || fines[patrol.reason] || 25,
      refusal: !!g.duty?.refusal,
      car: g.car,
      body: g.bodyType,
      started: g.t,
      printed: false,
    });
    phase(s, 'approach');
  }
  function hand(g) {
    const s = g?.patrol?.stop;
    if (
      !s ||
      !g.seated ||
      !g.stopped ||
      !buttons[s.phase] ||
      s.elapsed < 0.18 ||
      (s.phase === 'licence' && g.cityLife?.window < 0.95)
    )
      return;
    if (s.phase === 'window') {
      g.windowOpen = true;
      phase(s, 'licence');
    } else if (s.phase === 'licence') {
      s.licence = { driver: 'City driver', category: g.bodyType };
      phase(s, 'verify');
    } else if (s.phase === 'papers') {
      s.documents = { car: g.car, body: g.bodyType, cover: true };
      phase(s, 'registry');
      g.emit('city-radio');
    } else if (s.phase === 'ticket') phase(s, 'return');
  }
  function walk(g, p, t, dt) {
    if (Math.hypot(p.x - t.x, p.z - t.z) < 0.15) return true;
    if (g.t >= p.plan) {
      p.route = officerRoute(g, p, t, g.life.cars, true);
      p.plan = g.t + 0.5;
    }
    const q = p.route[0];
    if (!q) return false;
    const dx = q.x - p.x,
      dz = q.z - p.z,
      d = Math.hypot(dx, dz),
      step = Math.min(d, dt * 1.95);
    if (d > 0.0001) {
      const x = p.x + (dx * step) / d,
        z = p.z + (dz * step) / d;
      if (g.life.cars.some((v) => insideVehicle(v, x, z, 0.29, p.lower))) {
        p.plan = g.t + 0.15;
        return false;
      }
      p.lower = lowerAt(x, z, p);
      p.x = x;
      p.z = z;
      const turn = Math.atan2(dx, dz) - p.yaw;
      p.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 12);
      p.stride += step * 4.6;
    }
    if (d <= step + 0.001) p.route.shift();
    return false;
  }
  function cancel(g, s) {
    const p = s.unit.officer;
    if (p) {
      p.inspecting = p.radio = p.traffic = p.idle = false;
      p.plan = 0;
      p.route = [];
      p.returning = null;
    }
    s.unit.doorOpen = 0;
    g.patrol.stop = null;
    g.patrol.stopTime = 0;
  }
  function tick(g, dt) {
    const a = g.patrol,
      s = a.stop,
      v = s.unit,
      p = v.officer;
    if (!p) {
      a.stop = null;
      a.stopTime = 0;
      return;
    }
    if (
      !s.printed &&
      ((Precinct.enabled(g) && g.tx && g.tx.pos !== 'P') ||
        !g.seated ||
        !g.stopped ||
        s.reason !== a.reason ||
        g.car !== s.car ||
        g.bodyType !== s.body)
    ) {
      cancel(g, s);
      return;
    }
    for (const u of a.units) {
      u.speed = 0;
      beacons(u, g.t);
    }
    p.age += dt;
    s.elapsed += dt;
    if (s.printed && s.phase === 'ticket' && (!g.stopped || !g.seated)) phase(s, 'return');
    if (s.phase === 'return') {
      if (walk(g, p, { x: p.doorX, z: p.doorZ }, dt)) phase(s, 'enter');
      else if (s.elapsed > 18) a.end(g, 'Traffic stop complete');
      return;
    }
    if (s.phase === 'enter') {
      const k = ease(s.elapsed / 0.95);
      v.doorOpen = k > 0.02 && k < 0.98 ? p.side : 0;
      p.x = p.doorX + (v.x - p.doorX) * k;
      p.z = p.doorZ + (v.z - p.doorZ) * k;
      if (k >= 1) {
        v.doorOpen = 0;
        a.end(g, 'Traffic stop complete');
      }
      return;
    }
    if (s.phase === 'approach') {
      if (p.age < 0.92) {
        const k = ease((p.age - 0.13) / 0.58);
        v.doorOpen = Math.sin((Math.PI * p.age) / 0.92) > 0.25 ? p.side : 0;
        p.x = v.x + (p.doorX - v.x) * k;
        p.z = v.z + (p.doorZ - v.z) * k;
        p.stride = k * Math.PI * 2;
        return;
      }
      v.doorOpen = 0;
      if (s.elapsed > (s.queued ? 16 : 11) && !s.switched) {
        s.side *= -1;
        s.switched = true;
        p.plan = 0;
      }
      if (s.elapsed > 24) {
        cancel(g, s);
        a.retryStop = g.t + 4;
        return;
      }
      if (walk(g, p, windowPoint(g, s.side), dt)) phase(s, g.windowOpen ? 'licence' : 'window');
      return;
    }
    p.yaw = Math.atan2(g.x - p.x, g.z - p.z);
    if (!s.printed) {
      const target = windowPoint(g, s.side);
      if (Math.hypot(p.x - target.x, p.z - target.z) > 0.65) {
        phase(s, 'approach');
        return;
      }
      if (!g.windowOpen && s.phase !== 'window') {
        phase(s, 'window');
        return;
      }
    }
    if (s.phase === 'verify' && s.elapsed >= 1.8) {
      s.verified = !!s.licence?.driver && s.licence.category === s.body;
      phase(s, s.verified ? 'papers' : 'licence');
    } else if (s.phase === 'registry' && s.elapsed >= 2.4) {
      const d = s.documents;
      phase(s, s.verified && d?.cover && d.car === s.car && d.body === s.body ? 'write' : 'papers');
    } else if (s.phase === 'write' && s.elapsed >= 1.4 && !s.printed) {
      s.printed = true;
      phase(s, 'ticket');
      g.emit('road-ticket', s);
    }
  }
  function render(g) {
    const a = g?.patrol,
      s = a?.stop;
    if (!s) {
      const b = g?.duty?.bay;
      if (!b?.ready || b.checked > g.t || a?.active) {
        panel.hidden = true;
        return;
      }
      panel.hidden = false;
      panel.querySelector('small').textContent = 'TRAFFIC POLICE  /  ' + b.name.toUpperCase();
      panel.querySelector('strong').textContent = b.checking
        ? 'Verifying registration…'
        : 'Your registration, please';
      panel.querySelector('span').textContent = b.checking
        ? 'Remain in Park · ' + Math.ceil(3 - b.checking) + 's'
        : 'Inspection bay · No fee';
      const button = panel.querySelector('button');
      button.hidden = !!b.checking;
      button.disabled = false;
      button.textContent = 'Show papers · F';
      return;
    }
    const label = buttons[s.phase],
      button = panel.querySelector('button');
    const info = s.printed
      ? '#' +
        (s.number || '—') +
        ' · ' +
        (s.amount + (s.refusal ? 250 : 0)) +
        ' cr' +
        (s.refusal ? ' incl. refusal' : '') +
        ' · ' +
        (s.balance ? s.balance + ' cr outstanding' : 'Paid in full')
      : s.phase === 'registry' || s.phase === 'papers'
        ? 'Licence verified · ' + (s.body === 'car' ? Chase.cars[s.car].name : s.body)
        : s.phase === 'write'
          ? 'Documents verified · ' + (s.amount + (s.refusal ? 250 : 0)) + ' cr'
          : s.phase === 'verify' && s.reason === 'Pedestrian collision'
            ? 'Checking incident report with dispatch'
            : s.phase === 'verify'
              ? 'City licence · ' + s.body + ' · Checking class'
              : s.phase === 'licence'
                ? 'City driver · ' + s.body + ' licence'
                : s.phase === 'approach'
                  ? 'Stay stopped · Wait for the officer'
                  : 'Stay stopped · Use the button below';
    panel.hidden = false;
    for (const [el, value] of [
      [panel.querySelector('small'), 'TRAFFIC POLICE  /  ' + s.reason.toUpperCase()],
      [panel.querySelector('strong'), labels[s.phase]],
      [panel.querySelector('span'), info],
      [button, label ? label + '  ·  F' : ''],
    ])
      if (el.textContent !== value) el.textContent = value;
    button.hidden = !label;
    button.disabled = s.elapsed < 0.18 || (s.phase === 'licence' && g.cityLife?.window < 0.95);
  }
  return { walk, start, tick, render, hand, cancel };
})();
