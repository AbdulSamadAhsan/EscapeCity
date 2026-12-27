/**
 * precinct.js — Police precinct.
 * Handles precinct-related Free Roam content.
 * Beginner guide: docs/CODE_GUIDE.md. Script load order is defined in web/index.html.
 */
// Optional Free Roam patrol duty. Only the ledger and preference are persisted.
const Precinct = (() => {
  const rates = {
    'Red light': 50,
    'Highway speeding': 75,
    'Pedestrian collision': 200,
    'Seat belt': 25,
    'Wrong way': 100,
    'Reckless driving': 150,
    'Refusing to stop': 250,
  };
  const enabled = (g) => g?.roam && g.settings?.policeMode === true;
  const points = (reason) =>
    rates[reason] >= 200 ? 4 : rates[reason] >= 100 ? 3 : rates[reason] >= 50 ? 2 : 1;
  const num = (n) => (Number.isSafeInteger(n) && n > 0 ? n : 0);
  function record(save, reason, amount, paid, extra = 0) {
    if (!num(amount)) return;
    const l = save.precinct || {},
      payment = reason === 'Payment',
      score = payment ? 0 : points(reason) + extra;
    const id = num(l.id) + 1;
    const entry = { id, reason, amount, paid, score, due: num(save.fineDue), at: Date.now() };
    save.precinct = {
      id,
      points: num(l.points) + score,
      entries: [entry, ...(Array.isArray(l.entries) ? l.entries.slice(0, 29) : [])],
    };
    return id;
  }
  function charge(save, data) {
    if (data.number) return;
    function issue(reason, amount) {
      const paid = Math.min(save.money, amount);
      save.money -= paid;
      save.fineDue = (save.fineDue || 0) + amount - paid;
      return [record(save, reason, amount, paid), paid];
    }
    [data.number, data.paid] = issue(data.reason, data.amount);
    data.due = data.amount - data.paid;
    if (data.refusal) data.refusalPaid = issue('Refusing to stop', 250)[1];
    data.balance = save.fineDue;
  }
  function pay(save) {
    const sum = Math.min(num(save.money), num(save.fineDue));
    if (!sum) return false;
    const next = { ...save, money: save.money - sum, fineDue: save.fineDue - sum };
    record(next, 'Payment', sum, sum);
    if (!cityHost.commitWorld(next)) return false;
    Object.assign(save, next);
    return true;
  }
  function desk(save, g, btn) {
    const l = save.precinct || {},
      pts = num(l.points),
      due = num(save.fineDue),
      cash = num(save.money);
    const rows = (Array.isArray(l.entries) ? l.entries : [])
      .map((e) => {
        const reason =
          Object.hasOwn(rates, e?.reason) || e?.reason === 'Payment' ? e.reason : 'Citation';
        return (
          '<div class="slip"><b>#' +
          num(e?.id) +
          ' · ' +
          reason +
          '</b> · ' +
          num(e?.amount) +
          ' cr<small>' +
          new Date(num(e?.at)).toLocaleString() +
          ' · Paid ' +
          num(e?.paid) +
          ' · Due then ' +
          num(e?.due) +
          (e?.score ? ' · +' + num(e.score) + ' pts' : '') +
          '</small></div>'
        );
      })
      .join('');
    const s = g.duty;
    return (
      '<div class="badgeCard"><small>SOUTH PRECINCT &nbsp; / &nbsp; CITY DRIVER</small><strong>Licence · ' +
      (pts >= 12 ? 'Review advised' : pts >= 6 ? 'Warning' : 'Valid') +
      '</strong>' +
      pts +
      ' penalty points · ' +
      due +
      ' cr due · ' +
      cash +
      ' cr available</div>' +
      (due && cash
        ? btn('paydesk', 'Pay ' + Math.min(due, cash) + ' cr', 'primary', 'check')
        : '') +
      (s
        ? '<p>' +
          s.shift +
          ' shift · ' +
          s.bay.name +
          ' inspection bay<br>Northbound · x ' +
          s.bay.x +
          ' / z ' +
          (s.bay.z - 6) +
          ' · Pull right, brake, P, then F or tap.</p>'
        : '') +
      '<p>Latest receipts · points are advisory</p>' +
      (rows || '<small>No receipts since the update.</small>') +
      btn('back', 'Back to pause', 'plain')
    );
  }
  function squad(v) {
    return Object.assign(Object.create(v), { car: 4, paint: undefined, flash: 0, pulse: false });
  }
  function init(g) {
    const choices = [
      [-84, 60, 'West'],
      [84, 60, 'East'],
      [84, -24, 'Southeast'],
      [-84, -24, 'Southwest'],
    ];
    const [x, z, name] = choices[Math.floor(Math.random() * choices.length)];
    const bay = {
      x: x + 8.6,
      z,
      yaw: 0,
      name,
      open: 0,
      checked: 0,
      officer: {
        x: x + 11.8,
        z: z - 5,
        yaw: -1.8,
        tint: 6,
        traffic: true,
        idle: true,
        stride: 0,
        go: false,
      },
    };
    return (g.duty = {
      bay,
      shift: '',
      units: new Map(),
      posts: [],
      impacts: [],
      last: g.collisionAt,
      belt: 0,
      wrong: 0,
      elapsed: 0,
      notice: '',
      until: 0,
      next: 0,
    });
  }
  function roster(g, s, shift) {
    s.shift = shift;
    s.units.clear();
    s.posts = [];
    // Reuse moving traffic so patrols inherit signals, avoidance and lane changes.
    const seen = new Set();
    for (const v of g.life.cars) {
      if (
        v.service ||
        v.flagged ||
        v.bodyType !== 'car' ||
        v.arc ||
        v.loop ||
        v.highway ||
        v.trafficFault
      )
        continue;
      const zone = Math.round((v.axis ? v.z : v.x) / 84);
      if (Math.abs(zone) > 3 || seen.has(zone) || v.sign !== (shift === 'Night' ? -1 : 1)) continue;
      seen.add(zone);
      s.units.set(v, squad(v));
    }
    for (const v of g.life.parked) {
      if (
        Math.abs(v.x) > 300 ||
        Math.abs(v.z) > 300 ||
        v.routine ||
        Math.abs(v.x) < 12 ||
        Math.abs(v.yaw) > 3.2
      )
        continue;
      if (s.posts.some((p) => Math.hypot(v.x - p.x, v.z - p.z) < 135)) continue;
      const x = v.x + Math.cos(v.yaw) * 2.65,
        z = v.z - Math.sin(v.yaw) * 2.65;
      if (Math.hypot(x - s.bay.x, z - s.bay.z) < 24) continue;
      if (g.solidAt(x, z, 0.4) || g.life.occupied(x, z, 0.36)) continue;
      s.units.set(v, squad(v));
      s.posts.push({ v, x, z, yaw: v.yaw - 1.6, tint: 6, traffic: true, idle: true, stride: 0 });
      if (s.posts.length >= 6) break;
    }
  }
  function notify(g, s, msg, seconds = 3) {
    s.notice = msg;
    s.until = g.t + seconds;
    g.emit('city-radio');
  }
  function begin(g) {
    const s = g.duty || init(g);
    s.elapsed = 0;
    s.evasion = 0;
    s.refusal = false;
    s.backup = false;
    s.depart = null;
    notify(g, s, 'Please pull over when it’s safe. Stop and select Park.', 5);
    g.emit('patrol-voice');
  }
  function backup(g, s) {
    const p = g.patrol,
      first = p.units[0];
    if (!first || first.officer || p.lost || p.units.length >= 2) return;
    const d = first.d - 22;
    if (d < p.path[0].d) return;
    const q = p.at(d, g);
    if (
      g.solidAt(q.x, q.z, 1.6, q.lower) ||
      g.life.occupied(q.x, q.z, 2, q.lower) ||
      Math.hypot(q.x - g.x, q.z - g.z) < 12
    )
      return;
    p.units.push({ ...q, d, car: 4, visible: true, speed: first.speed, flash: 0 });
    s.backup = true;
    notify(g, s, 'Dispatch · Second unit joining pursuit');
  }
  function depart(g, v) {
    if (!enabled(g) || !v) return;
    const s = g.duty;
    s.depart = {
      x: v.x,
      z: v.z,
      d: v.d,
      yaw: v.yaw,
      lower: v.lower,
      car: 4,
      flash: 0,
      speed: 0,
      until: g.t + 16,
    };
    s.belt = s.wrong = 0;
    s.impacts = [];
    s.cool = g.t + 6;
    notify(g, s, 'Documents returned · You may go');
  }
  function tick(g, dt) {
    if (!enabled(g)) {
      if (g.duty) delete g.duty;
      return;
    }
    const s = g.duty || init(g),
      p = g.patrol,
      b = s.bay,
      t = g.t;
    if (t >= s.next) {
      const shift =
        (g.darkness ?? g.cityClock?.dark ?? +(g.settings.timeOfDay === 'night')) > 0.45
          ? 'Night'
          : 'Day';
      if (s.shift !== shift) roster(g, s, shift);
      s.next = t + 0.4;
      for (let i = 0; i < s.posts.length; i++) {
        const o = s.posts[i];
        o.hidden = (Math.floor(t / 18) + i) % 3 === 0 || !g.life.parked.includes(o.v);
        o.radio = (t + i * 4) % 15 < 2;
      }
    }
    if (s.depart) {
      const u = s.depart;
      if (p.active || !p.path.length) s.depart = null;
      else if (g.reverse || t > u.until || u.d < p.path[0].d) {
        u.speed = 0;
        if (Math.hypot(g.x - u.x, g.z - u.z) > 85) s.depart = null;
      } else if (g.dist - u.d > 10) {
        const d = u.d + Math.min(8, u.speed + dt * 3) * dt,
          q = p.at(d, g);
        if (!g.life.occupied(q.x, q.z, 2, q.lower) && Math.hypot(q.x - g.x, q.z - g.z) > 6) {
          u.speed = Math.min(8, u.speed + dt * 3);
          Object.assign(u, q, { d });
        }
      }
    }
    const dz = b.z - g.z,
      aligned =
        g.seated &&
        !p.active &&
        !g.tollGate &&
        Math.abs(g.x - b.x) < 1.65 &&
        Math.cos(g.yaw) > 0.87 &&
        !g.reverse;
    b.near = aligned && dz > 0 && dz < 24;
    b.ready = b.near && dz <= 10 && g.stopped && g.tx?.pos === 'P';
    if (!b.ready) {
      b.checking = 0;
      b.vehicle = null;
    }
    if (b.checking) {
      b.checking += dt;
      if (b.checking >= 3) {
        const valid =
          b.car === g.car && b.body === g.bodyType && g.seated && b.vehicle === g.cityVehicle;
        b.checking = 0;
        if (valid) {
          b.checked = t + 14;
          notify(g, s, 'Registration verified · Proceed when clear');
        }
      }
    }
    if (b.checked && t > b.checked && Math.abs(dz) < 4 && Math.abs(g.x - b.x) < 2)
      b.checked = t + 1;
    b.open = Math.max(0, Math.min(1, b.open + (b.checked > t ? 1 : -1) * dt * 1.6));
    b.officer.inspecting = !!b.checking;
    b.officer.radio = b.checking > 2;
    b.officer.go = b.open > 0.8;
    b.officer.wave = 0.5 + 0.5 * Math.sin(t * 4);
    if (p.active) {
      s.elapsed += dt;
      if (!p.stop && !p.lost && g.seated && g.speed > 5) {
        s.evasion += dt;
        if (s.evasion > 15 && !s.backup && t >= (s.retry || 0)) {
          s.retry = t + 0.5;
          backup(g, s);
        }
        if (s.evasion > 20 && s.evasion < 20 + dt)
          notify(g, s, 'Officer · Pull over now to avoid a refusal fine');
        if (s.evasion > 25 && !s.refusal) {
          s.refusal = true;
          notify(g, s, 'Refusal to stop · 250 cr added');
        }
      }
      return;
    }
    if (!g.seated || g.tollGate || t < s.cool || g.school) {
      s.wrong = s.belt = 0;
      return;
    }
    const ig = g.ignition;
    s.belt = ig?.seatBelt?.enabled && !ig.belt && g.speed > 5 ? s.belt + dt : 0;
    const lane = g.x - Math.sign(g.x) * 392;
    const highway =
      Highway.contains(g.x, g.z, 0) &&
      Math.abs(g.z) < 290 &&
      !Highway.exit(g.z) &&
      !Highway.crossover(g.z) &&
      Math.abs(lane) > 1.4 &&
      Math.cos(g.yaw) * Math.sign(lane) < -0.82;
    const x = g.x - Math.round(g.x / 84) * 84,
      z = g.z - Math.round(g.z / 84) * 84;
    const city =
      Math.max(Math.abs(g.x), Math.abs(g.z)) < 329 &&
      Math.max(Math.abs(g.x), Math.abs(g.z)) > 40 &&
      !g.lower &&
      ((Math.abs(x) > 1.6 &&
        Math.abs(x) < 6 &&
        Math.abs(z) > 18 &&
        Math.cos(g.yaw) * Math.sign(x) < -0.93) ||
        (Math.abs(z) > 1.6 &&
          Math.abs(z) < 6 &&
          Math.abs(x) > 18 &&
          Math.sin(g.yaw) * Math.sign(z) > 0.93));
    s.wrong = !g.reverse && g.speed > 7 && (city || highway) ? s.wrong + dt : 0;
    if (g.collisionAt > s.last) {
      s.last = g.collisionAt;
      s.impacts = s.impacts.filter((a) => t - a < 12);
      if (g.collisionAt >= t - 0.2) s.impacts.push(t);
    }
    const reason =
      s.impacts.length >= 3
        ? 'Reckless driving'
        : s.wrong > 2.5
          ? 'Wrong way'
          : s.belt > 6
            ? 'Seat belt'
            : '';
    if (reason) {
      s.impacts = [];
      s.belt = s.wrong = 0;
      p.beginPursuit(g, reason);
    }
  }
  function tip(g) {
    const s = g.duty;
    if (!s) return '';
    const b = s.bay;
    if (g.patrol.active && g.seated && g.stopped && g.tx?.pos !== 'P')
      return 'Officer · Hold brake and select P (1)';
    if (b.near && b.checked <= g.t)
      return b.checking
        ? 'Officer · Checking registration…'
        : b.ready
          ? 'Inspection bay · Present papers'
          : g.stopped
            ? 'Inspection bay · Brake + P (1)'
            : 'Inspection bay · Stop beside officer';
    return g.t < s.until && !g.patrol.lost
      ? s.notice
      : s.belt > 2
        ? 'Fasten your seat belt'
        : s.wrong > 0.5
          ? 'Wrong way · Return to your lane'
          : '';
  }
  function present(g) {
    const b = g.duty?.bay;
    if (!b?.ready || b.checking || b.checked > g.t || g.patrol.active) return false;
    b.car = g.car;
    b.body = g.bodyType;
    b.vehicle = g.cityVehicle;
    b.checking = 0.001;
    g.emit('city-radio');
    return true;
  }
  return { enabled, rates, record, charge, pay, desk, begin, depart, tick, tip, present };
})();
