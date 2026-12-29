'use strict';
// Called only by the release QA runner. Each scenario uses a staged local profile.
module.exports = function suite() {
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
  const trip = (g) => {
    const save = {
      money: 40,
      car: 0,
      owned: [0, 1],
      settings: { fuel: true },
      world: { enabled: true, version: 1, handling: 'Normal' },
    };
    OpenWorld.configure(g, save);
    g.living = LivingCity.read({});
    g.saves = true;
    g.messages = [];
    Trips.start(g, save, false, { persist: () => g.saves, toast: (m) => g.messages.push(m) });
    return save;
  };
  const stepTrip = (g, n) => {
    for (let i = 0; i < n; i++) {
      g.t += 1 / 60;
      Trips.tick(g, 1 / 60);
    }
  };
  const place = (g, point) =>
    Object.assign(g, {
      x: point.x,
      z: point.z,
      yaw: point.yaw || 0,
      lower: !!point.lower,
      speed: 0,
    });
  const g = car(0, -15),
    save = trip(g);
  for (const p of [...Trips.places, ...Career.stops]) {
    check('GPS ' + p.id, () => {
      place(g, { x: 0, z: -15 });
      g.roundFlyover = false;
      ok(Trips.select(g, p.id), 'selection');
      const path = g.trip.path,
        len = path.length;
      ok(
        len > 1 && path.every((a) => Number.isFinite(a.x) && Number.isFinite(a.z)),
        'invalid path',
      );
      for (let i = 1; i < path.length; i++) {
        const a = path[i - 1],
          b = path[i],
          n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z));
        for (let k = 0; k <= n; k++) {
          const x = a.x + ((b.x - a.x) * k) / n,
            z = a.z + ((b.z - a.z) * k) / n;
          ok(!g.solidAt(x, z, 1.65, !!(a.lower || b.lower)), 'blocked centreline', x, z);
        }
      }
      place(g, p);
      if (p.id === 'skyloop') {
        stepTrip(g, 30);
        ok(g.trip.id === p.id, 'premature street arrival');
        g.roundFlyover = true;
        g.x = 144;
        g.z = -262.5;
      }
      if (p.id === 'westline' || p.id === 'underpass') {
        g.lower = !p.lower;
        stepTrip(g, 30);
        ok(g.trip.id === p.id, 'wrong deck');
        g.lower = !!p.lower;
      }
      if (p.railAccess) {
        ok(StationEntry.near(g)?.id === p.id, 'station access');
        g.speed = 3;
        ok(!StationEntry.near(g), 'moving access');
        g.speed = 0;
      }
      stepTrip(g, 40);
      ok(!g.trip.id, 'arrival', g.trip.hint);
      return len;
    });
  }
  for (const a of RailNetwork.stations) {
    check('Train dwell ' + a.id, () => {
      const line = RailNetwork.trainPaths.find((q) => q.id === a.line),
        eta = StationEntry.doorTime({ line, s: a }, 0);
      const p = RailNetwork.trainPosition(line, eta);
      ok(p.stopped && Math.hypot(p.x - a.x, p.z - a.z) < 1, 'no train');
      return eta;
    });
    for (const b of RailNetwork.stations)
      if (a !== b) {
        check('Train route ' + a.id + ' → ' + b.id, () => {
          const legs = StationEntry.itinerary(a, b);
          ok(legs.length && legs[0].from === a && legs.at(-1).to === b, 'itinerary');
          for (const leg of legs) {
            const u = StationEntry.pose(leg, 0),
              v = StationEntry.pose(leg, leg.seconds);
            ok(
              Math.hypot(u.x - leg.from.x, u.z - leg.from.z) < 0.001 &&
                Math.hypot(v.x - leg.to.x, v.z - leg.to.z) < 0.001,
              'endpoint',
            );
            for (let t = 0; t < leg.seconds; t += 0.2)
              ok(
                Object.values(StationEntry.pose(leg, t)).every(Number.isFinite),
                'nonfinite motion',
              );
          }
          return legs.length;
        });
      }
  }
  for (let i = 0; i < 6; i++)
    check('Challenge ' + i, () => {
      const g = car(),
        save = trip(g);
      ok(Challenge.start(g, i), 'start');
      const name = g.eventRun.name;
      for (let j = 0; j < 7 && g.eventRun; j++) {
        if (i === 4) g.driftPts = 120;
        else {
          if (i === 2 && j === 1) {
            g.x = 400;
            g.z = 123;
            g.dist += 200;
            stepTrip(g, 1);
          }
          place(g, g.trip.goal);
          g.reverse = g.trip.id === 'reverse';
          g.dist += 1;
        }
        stepTrip(g, 120);
      }
      ok(!g.eventRun && save.world.records?.[i], 'completion', g.messages.at(-1));
      return name;
    });
  for (let i = 0; i < 14; i++)
    check('School ' + i, () => {
      const g = car(),
        save = trip(g);
      g.exam = true;
      ok(School.start(g, i), 'start');
      const hint = School.hint(g);
      switch (i) {
        case 0:
          g.speed = 9;
          break;
        case 1:
          g.speed = 9;
          stepTrip(g, 1);
          g.stopping = true;
          g.speed = 0;
          break;
        case 2:
          g.yaw = 1.1;
          g.dist += 3;
          break;
        case 3:
          g.reverse = true;
          g.dist += 8;
          break;
        case 4:
        case 5:
          place(g, g.trip.goal);
          g.reverse = i === 5;
          g.dist += 1;
          break;
        case 6:
          g.x = 400;
          g.speed = 14;
          break;
        case 7:
          g.x = 3;
          g.z = 66;
          g.t = 6;
          break;
        case 8:
          g.z = 84;
          g.x = 0;
          g.dist += 60;
          break;
        case 9:
          g.x = 395;
          stepTrip(g, 1);
          g.blinker = 1;
          g.x = 400;
          break;
        case 10:
          g.life.crossing = [{ x: 3, z: 16 }];
          break;
        case 11:
          g.stopping = true;
          g.speed = 14;
          stepTrip(g, 1);
          g.dist += 17;
          g.speed = 0;
          break;
        case 12:
          g.settings.rain = true;
          g.dist += 100;
          break;
        case 13:
          g.settings.timeOfDay = 'night';
          g.headlights = true;
          g.dist += 100;
          break;
      }
      stepTrip(g, 100);
      ok(!g.school && save.world.passed?.includes(i), 'exam incomplete', hint, g.messages.at(-1));
      return hint;
    });
  check('Garage', () => {
    const g = car(-75.5, 54),
      save = trip(g);
    g.cosmeticDamage = 2;
    ok(Trips.service(g, 'repair') && save.money === 35 && !g.cosmeticDamage, 'repair');
    ok(Trips.service(g, 'paint', 2) && save.money === 30 && g.paint === 2, 'paint');
    ok(!Trips.service(g, 'car', 3) && Trips.service(g, 'car', 1) && g.car === 1, 'car selection');
    ok(Trips.service(g, 'car', 0) && g.paint === 2 && save.money === 30, 'return');
  });
  for (const side of [-1, 1])
    for (const z of [-252, 0, 252]) {
      check('Toll ' + side + ' ' + z, () => {
        const g = car(side * 352, z - side * 4, (side * Math.PI) / 2),
          a = g.life.gates.find((t) => t.side === side && t.z === z && t.entry);
        const frames = (n) => {
          for (let i = 0; i < n; i++) a.update(g, [], 1 / 60);
        };
        frames(3);
        ok(g.payToll() && !g.payToll(), 'duplicate');
        frames(120);
        g.speed = 1;
        frames(1);
        ok(!a.checking && !a.wait, 'did not reset');
        g.speed = 0;
        ok(g.payToll(), 'retry');
        frames(1799);
        ok(a.checking && !a.paid && !a.open, 'early');
        frames(1);
        ok(a.paid && !a.checking && a.open < 0.1, 'approval');
        frames(45);
        ok(a.open === 1 && a.lamp === 'green', 'opening');
        ok(g.events.filter(([k, v]) => k === 'toll' && v === 5).length === 1, 'charged');
        g.x = 365 * side;
        frames(50);
        ok(!a.open && !a.paid, 'closing');
        const npc = { x: 352 * side, z: z - side * 4, speed: 0, axis: 1, sign: side };
        for (let i = 0; i < 120; i++) a.update(g, [npc], 1 / 60);
        ok(a.owner === npc && a.open === 1, 'npc');
        const exit = new TollArm(side, z, false);
        g.x = 361 * side;
        g.z = z + side * 4;
        for (let i = 0; i < 60; i++) exit.update(g, [], 1 / 60);
        ok(exit.paid && exit.open === 1, 'exit');
      });
    }
  return { failed, passed };
};
