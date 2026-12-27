/**
 * citylife.js — City life.
 * Adds people and activity to the simulated city.
 * Beginner guide: docs/CODE_GUIDE.md. Script load order is defined in web/index.html.
 */
// Optional activities and road conditions for the current Free Roam drive.
const CityLife = (() => {
  const sites = [
    {
      id: 'precinct',
      name: 'South Precinct',
      x: -8,
      z: -44,
      info: 'Police desk & impound yard',
      color: 0x437edf,
    },
    {
      id: 'firehall',
      name: 'East Fire Station',
      x: 76,
      z: 60,
      info: 'Dispatch a fire engine',
      color: 0xe3483f,
    },
    {
      id: 'diner',
      name: 'Sunset Diner',
      x: 8,
      z: -37,
      info: 'Restaurant counter',
      color: 0xff8038,
    },
    {
      id: 'flat',
      name: 'Harbor Apartments',
      x: 8,
      z: 108,
      info: 'Visit your flat',
      color: 0x49bfa8,
    },
    {
      id: 'store',
      name: 'Corner Shop',
      x: -9,
      z: 110,
      info: 'Collect a shopping bag',
      color: 0x966de6,
    },
    {
      id: 'railstop',
      name: 'Island Rail Crossing',
      x: 98,
      z: 542,
      info: 'Passenger line · watch the gates',
      color: 0xffc445,
    },
  ];
  const near = (g, s, r) => Math.hypot(g.x - s.x, g.z - s.z) < r;
  const rooms = {
    precinct: 'Police desk',
    firehall: 'Brigade dispatch',
    diner: 'Restaurant',
    flat: 'Living room',
    store: 'Shop counter',
    hospital: 'Patient ward',
  };
  function state(g) {
    return (g.cityLife ??= {
      enabled: false,
      flat: false,
      hot: false,
      wrong: 0,
      bumps: [],
      lastImpact: g.collisionAt,
      nextHorn: 0,
      fire: 0,
      rail: 0,
      visits: 0,
      patient: 0,
      notices: [],
      window: 0,
      clock: 0,
      tickets: 0,
    });
  }
  function nearby(g) {
    const p = g.onFoot ? g.walker : g;
    return [...sites, Trips.places.find((s) => s.id === 'hospital')].find(
      (s) => rooms[s.id] && near(p, s, 10),
    );
  }
  function say(g, msg) {
    const a = state(g);
    a.notices.unshift(msg);
    a.notices.length = Math.min(4, a.notices.length);
    g.trip?.toast?.(msg);
  }
  function held(g) {
    return g.cityLife?.impound && g.cityLife.held === g.cityVehicle;
  }
  function receipt(g) {
    const s = state(g);
    if (!s.enabled) return;
    s.tickets++;
    if (s.tickets >= 3 && !g.trip?.job) {
      s.impound = true;
      s.tickets = 0;
      s.held = g.cityVehicle ??= {};
      say(g, 'Vehicle held · Pause → City services → Request release');
    }
  }
  function menu(g, save, btn) {
    const a = state(g),
      site = nearby(g),
      last = save.lastTrafficFine;
    const row = (key, title, desc) =>
      '<button class="setting-choice waypoint" data-go="city-' +
      key +
      '"><span><strong>' +
      title +
      '</strong><small>' +
      desc +
      '</small></span></button>';
    return (
      '<p>Free Roam · Current drive</p>' +
      (save.lastToll
        ? row(
            'toll',
            'Latest toll receipt',
            new Date(save.lastToll.at).toLocaleString() +
              ' · ' +
              (+save.lastToll.paid || 0) +
              ' cr',
          )
        : '') +
      row(
        'toggle',
        'Extended simulation · ' + (a.enabled ? 'On' : 'Off'),
        'Adds wrong-way and reckless driving fines, impound after three tickets, mechanical faults, traffic changes and railway gates.',
      ) +
      row(
        'beam',
        'Headlights · ' + (!g.headlights ? 'Off' : g.highBeam ? 'High' : 'Low'),
        'Switch between dipped and full beams',
      ) +
      row(
        'window',
        'Power window · ' + (g.windowOpen ? 'Open' : 'Closed'),
        'Raise or lower the driver’s window',
      ) +
      (a.enabled && a.flat
        ? row('tyre', 'Fit spare tyre', 'Stop the vehicle before changing the tyre')
        : '') +
      (a.enabled && a.hot
        ? row('cool', 'Roadside assistance', 'Stop to cool and restart the engine')
        : '') +
      (a.impound
        ? row(
            'release',
            'Request vehicle release',
            'Review the ticket at the police desk. No additional charge.',
          )
        : '') +
      (site
        ? row('enter', 'Enter ' + site.name, 'Stationary visits only')
        : '<p>Use City GPS to visit the precinct, fire station, hospital, apartments, restaurant or shop. Stop near the marker and reopen City services.</p>') +
      '<p>' +
      ((last ? last.reason + ' · ' + last.amount + ' cr · ' : '') +
        (save.fineDue || 0) +
        ' cr outstanding') +
      '</p>' +
      (a.notices.length ? '<small>' + a.notices.join('<br>') + '</small>' : '') +
      btn('resume', 'Resume driving', 'primary', 'play')
    );
  }
  function command(g, arg, save, btn) {
    const a = state(g),
      site = nearby(g);
    if (arg === 'toll' && save.lastToll) {
      const r = save.lastToll,
        plaza =
          (r.side < 0 ? 'West' : 'East') +
          ' ' +
          (r.z > 0 ? 'North' : r.z < 0 ? 'South' : 'Central');
      const vehicle =
        r.body === 'bus'
          ? 'Bus'
          : r.body === 'van'
            ? 'Van'
            : Chase.cars[Number(r.car)]?.name || 'Car';
      return {
        title: 'Toll receipt',
        html:
          '<div class="tollSlip"><strong>' +
          plaza +
          ' · Entry</strong><small>' +
          new Date(r.at).toLocaleString() +
          '</small><p>' +
          vehicle +
          '</p><hr><p>' +
          (r.paid ? 'Paid · ' + Number(r.paid) + ' cr' : 'Free pass · 0 cr') +
          '</p><small>Balance after entry · ' +
          Number(r.balance) +
          ' cr</small></div>' +
          btn('city-menu', 'City services', 'slant') +
          btn('resume', 'Resume driving'),
      };
    }
    if (arg === 'toggle') {
      if (a.impound) {
        say(g, 'Request vehicle release first');
        return;
      }
      a.enabled = !a.enabled;
      a.wrong = 0;
      a.bumps = [];
      a.rail = 0;
      if (!a.enabled) {
        a.flat = a.hot = false;
        a.fire = 0;
        a.fireUnit = null;
      }
    } else if (arg === 'window') g.windowOpen = !g.windowOpen;
    else if (arg === 'beam') {
      g.highBeam = !g.highBeam;
      g.headlights = true;
    } else if (['release', 'tyre', 'cool', 'enter', 'confirm', 'use'].includes(arg)) {
      if (!g.stopped || g.patrol.active) {
        say(g, 'Finish the stop and park first');
        return;
      }
      if (arg === 'tyre') {
        a.flat = false;
        g.wear = 0;
        say(g, 'Spare tyre fitted');
      }
      if (arg === 'cool') {
        a.hot = false;
        g.temp = 0;
        say(g, 'Cooling system serviced');
      }
      if (arg === 'confirm' && a.impound) {
        a.impound = false;
        a.held = null;
        say(g, 'Vehicle released');
      }
      if (arg === 'release' && a.impound)
        return {
          title: 'Police desk',
          html:
            '<p>Vehicle held after three tickets. Your outstanding fines remain on the account.</p>' +
            btn('city-confirm', 'Acknowledge and release') +
            btn('city-menu', 'Back', 'plain'),
        };
      if (arg === 'enter' && site) {
        const label = {
          precinct: 'Review citations',
          firehall: 'Dispatch crew',
          flat: 'Rest',
          diner: 'Order breakfast',
          store: 'Collect bag',
          hospital: 'Check treatment',
        }[site.id];
        const desc = {
          precinct: (save.fineDue || 0) + ' credits outstanding',
          firehall: a.fire
            ? 'Crew responding'
            : 'Training call · East Avenue · Enables extended simulation',
          flat: 'City apartment',
          diner: 'Today’s special · Eggs and toast',
          store: 'Shopping bag ready',
          hospital: 'Admissions this drive · ' + g.life.admissions,
        }[site.id];
        return {
          title: site.name,
          html:
            '<canvas id="cityRoom" width="560" height="210" aria-label="' +
            rooms[site.id] +
            '"></canvas><p>' +
            desc +
            '</p>' +
            btn(site.id === 'precinct' ? 'desk' : 'city-use', label) +
            btn('city-menu', 'Leave', 'plain'),
          room: site.id,
        };
      }
      if (arg === 'use' && site) {
        a.visits++;
        if (site.id === 'firehall') {
          if (!a.fire) {
            a.enabled = true;
            a.fire = 0.01;
            a.fireUnit = { x: 75.5, z: 54, yaw: Math.PI, speed: 0 };
            say(g, 'Dispatch · East Avenue fire crew responding');
          }
        } else if (site.id === 'store') {
          a.bag = true;
          say(g, 'Shopping bag collected');
        } else if (site.id === 'flat') {
          a.rested = true;
          say(g, 'Rested at home');
        } else if (site.id === 'diner') {
          a.meal = true;
          say(g, 'Breakfast served');
        } else if (site.id === 'hospital')
          say(
            g,
            g.life.admissions
              ? a.patient
                ? 'Treatment in progress'
                : 'Patient stable'
              : 'No recent admissions',
          );
        else
          say(
            g,
            save.lastTrafficFine
              ? save.lastTrafficFine.reason + ' · ' + save.lastTrafficFine.amount + ' cr'
              : 'No tickets recorded',
          );
      }
    }
  }
  function room(id) {
    const c = document.getElementById('cityRoom')?.getContext('2d');
    if (!c) return;
    const rect = (x, y, w, h, color) => {
      c.fillStyle = color;
      c.fillRect(x, y, w, h);
    };
    const g = c.createLinearGradient(0, 0, 0, 210);
    g.addColorStop(0, '#243058');
    g.addColorStop(1, '#556b90');
    rect(0, 0, 560, 210, g);
    rect(0, 144, 560, 66, '#182039');
    for (let i = 0; i < 14; i++) rect(i * 45, 144, 1, 66, '#2b3651');
    rect(32, 20, 142, 103, '#ffc28c');
    for (let i = 0; i < 8; i++) {
      let h = 24 + ((i * 31) % 50);
      rect(34 + i * 17, 123 - h, 15, h, '#725382');
      rect(37 + i * 17, 130 - h, 5, 4, '#fff5bf');
    }
    rect(101, 20, 5, 103, '#1a2542');
    rect(32, 75, 142, 5, '#1a2542');
    const color = {
      hospital: '#81e2dc',
      firehall: '#f16946',
      precinct: '#6aaffe',
      diner: '#ffb15c',
      flat: '#64dfbb',
      store: '#bc95fa',
    }[id];
    c.fillStyle = color;
    c.font = 'bold 22px system-ui';
    c.fillText(rooms[id].toUpperCase(), 207, 44);
    if (id === 'flat' || id === 'hospital') {
      rect(168, 118, 260, 55, color);
      rect(173, 109, 250, 22, '#f2e7df');
      rect(182, 91, 69, 26, '#ffffff');
      rect(253, 105, 160, 32, color);
      rect(455, 73, 7, 96, '#182039');
      rect(433, 65, 50, 32, '#ffdf84');
    } else {
      for (let j = 0; j < 3; j++) {
        rect(408, 84 + j * 23, 131, 5, '#152339');
        for (let i = 0; i < 7; i++)
          rect(412 + 17 * i, 70 + j * 23, 12, 14, i % 2 ? color : '#e0e9ee');
      }
      rect(251, 93, 64, 48, color);
      rect(265, 62, 36, 38, '#bb7752');
      rect(262, 57, 42, 15, '#19243a');
      rect(73, 141, 414, 49, '#213052');
      rect(61, 132, 438, 12, '#ffcc87');
      rect(73, 150, 414, 4, color);
      rect(146, 92, 70, 40, '#17203a');
      rect(152, 98, 58, 27, color);
    }
  }
  function toll(g, a) {
    const n = a.wait;
    if (a.paid)
      return a.open > 0.93
        ? 'Officer cleared you · Drive through'
        : 'Pass verified · Barrier opening…';
    if (!a.checking) return '';
    const stage =
      n < 5
        ? 'Officer approaching'
        : n < 10
          ? g.windowOpen
            ? 'Pass received'
            : 'Electronic pass received'
          : n < 20
            ? 'Scanning pass'
            : n < 35
              ? 'Checking registration'
              : n < 45
                ? 'Radio confirmation'
                : n < 55
                  ? 'Returning pass'
                  : 'Authorizing entry';
    return (
      stage + ' · ' + Math.max(1, Math.ceil(Highway.passSeconds - n - 1e-8)) + 's · Stay stopped'
    );
  }
  function tick(g, dt) {
    const a = state(g);
    a.window += Math.max(-dt * 1.3, Math.min(dt * 1.3, Number(!!g.windowOpen) - a.window));
    if (g.life.admissions !== (a.admissions || 0)) {
      a.admissions = g.life.admissions;
      a.patient = 18;
      say(g, 'Hospital · Patient receiving treatment');
    }
    if (a.patient > 0 && (a.patient -= dt) <= 0) say(g, 'Hospital · Patient stabilized');
    if (a.enabled) {
      if (held(g) && !g.patrol.active) {
        g.gas = false;
        g.cruise = 0;
      }
      if (a.hot) {
        g.gas = false;
        g.cruise = 0;
      }
      if (g.temp >= 0.995 && !a.hot) {
        a.hot = true;
        say(g, 'Overheated · Stop for roadside assistance');
      }
      if (g.wear >= 0.98 && !a.flat) {
        a.flat = true;
        say(g, 'Tyre failure · Stop to fit spare');
      }
      if (g.collisionAt > a.lastImpact) {
        a.lastImpact = g.collisionAt;
        a.bumps = a.bumps.filter((t) => g.t - t < 12);
        a.bumps.push(g.t);
        if (g.cosmeticDamage >= 2.5 && !a.flat && g.motion.impact > 0.65) {
          a.flat = true;
          say(g, 'Puncture · Fit spare in City services');
        }
      }
      const lane = g.x - Math.sign(g.x) * 392;
      const wrong =
        g.seated &&
        Math.abs(g.x) >= 375 &&
        Math.abs(g.z) < 290 &&
        !Highway.exit(g.z) &&
        !Highway.crossover(g.z) &&
        !g.reverse &&
        g.speed > 7 &&
        Math.cos(g.yaw) * Math.sign(lane) < -0.78;
      a.wrong = wrong ? a.wrong + dt : 0;
      if (!g.patrol.active && g.seated) {
        if (a.wrong > 2.5) {
          a.wrong = 0;
          g.patrol.beginPursuit(g, 'Wrong way');
        } else if (a.bumps.length >= 3 && g.t - a.bumps[0] < 12) {
          a.bumps = [];
          g.patrol.beginPursuit(g, 'Reckless driving');
        }
      }
    }
    if (a.fire) {
      const v = a.fireUnit;
      a.fire += dt;
      const dest = a.fire < 23 ? -40 : 54;
      const travel = Math.min(Math.abs(dest - v.z), 9 * dt);
      const z = v.z + Math.sign(dest - v.z) * travel;
      if (
        travel > 0 &&
        Math.hypot(v.x - g.x, z - g.z) > 4 &&
        !g.life.cars.some((o) => Math.hypot(o.x - v.x, o.z - z) < 4)
      )
        v.z = z;
      else if (travel > 0) a.fire -= dt;
      if (a.fire >= 23) v.yaw = 0;
      if (a.fire >= 23 && v.z >= 53.99) {
        a.fire = 0;
        a.fireUnit = null;
        say(g, 'Dispatch · Fire crew back at station');
      }
    }
    if (!a.enabled) return;
    const step = (g.t + 6) % 48;
    const inside = (o) => Math.abs(o.x - 106) < 6 && Math.abs(o.z - 546) < 14;
    if (!a.rail && step > 4 && step < 9 && !inside(g) && !g.life.cars.some(inside)) a.rail = 0.001;
    if (a.rail) {
      a.rail += dt;
      if (a.rail >= 16) a.rail = 0;
    }
    if (a.rail && Math.abs(g.z - 546) < 14 && Math.abs(g.x - 106) < 42) {
      const dir = Math.sign(106 - g.x),
        inward = dir * Math.sin(g.yaw) * (g.reverse ? -1 : 1);
      if (inward > 0.2)
        g.speed = Math.min(g.speed, Math.sqrt(13 * Math.max(0, Math.abs(g.x - 106) - 6)));
    }
    if (Math.abs(g.x) < 10 && Math.abs(g.z - 36) < 0.9 && g.speed > 2 && g.t > (a.bumpAt || 0)) {
      g.suspensionVelocity = Math.min(1.4, g.speed * 0.08);
      a.bumpAt = g.t + 0.8;
      if (g.speed > 12) g.speed *= 0.91;
    }
  }
  // A separate foot patrol keeps the ambulance approach clear.
  function secure(g, u, dt) {
    if (
      !g.cityLife?.enabled ||
      u.phase === 'transport' ||
      u.phase === 'admit' ||
      u.phase === 'unload'
    ) {
      u.sceneOfficer = null;
      return;
    }
    if (!u.sceneAssigned) {
      u.sceneAssigned = true;
      const { x, z } = u.patient;
      for (const axis of [0, 1]) {
        const across = axis ? z : x,
          line = Math.round(across / 84) * 84;
        if (Math.abs(across - line) > 11) continue;
        for (const side of [1, -1]) {
          const curb = line + Math.sign(across - line || 1) * 11.6;
          const post = axis ? { x: x + side * 3, z: curb } : { x: curb, z: z + side * 3 };
          const from = axis ? { x: x + side * 12, z: curb } : { x: curb, z: z + side * 12 };
          if (
            [from, post].some(
              (p) => g.solidAt(p.x, p.z, 0.4, u.lower) || g.life.occupied(p.x, p.z, 0.4, u.lower),
            )
          )
            continue;
          u.sceneOfficer = {
            ...from,
            lower: u.lower,
            post,
            scene: { x, z },
            tint: 6,
            yaw: 0,
            stride: 0,
            traffic: true,
            plan: 0,
            route: [],
          };
          say(g, 'Dispatch · Keep the ambulance lane clear');
          g.emit('city-radio');
          break;
        }
        if (u.sceneOfficer) break;
      }
    }
    const p = u.sceneOfficer;
    if (!p) return;
    if (!p.idle && Roadside.walk(g, p, p.post, dt)) {
      p.idle = true;
      p.yaw = Math.atan2(p.scene.x - p.x, p.scene.z - p.z);
      p.witnesses = g.life.people.filter(
        (q) => q.routine?.kind === 'observe' && near(p.scene, q, 17),
      ).length;
      say(g, 'Scene secured · ' + p.witnesses + ' witnesses nearby');
    }
    p.radio = p.idle && u.phase === 'care';
    p.directing = p.idle && !p.radio;
    g.life.crossing.push(p);
  }
  function limit(g, v) {
    const a = g.cityLife;
    if (!a?.enabled) return;
    for (const u of g.life.rescues)
      if (u.sceneOfficer && near(v, u.sceneOfficer.scene, 19)) v.target = Math.min(v.target, 4);
    if (a.rail && v.axis === 1 && Math.abs(v.z - 546) < 14 && (106 - v.x) * v.sign > 0)
      v.target = Math.min(v.target, Math.sqrt(10 * Math.max(0, Math.abs(v.x - 106) - 7)));
    if (
      v.route % 13 === 0 &&
      v.speed < 0.3 &&
      v.gap < 4 &&
      near(g, v, 18) &&
      g.t > a.nextHorn &&
      !g.patrol.active
    ) {
      a.nextHorn = g.t + 12;
      g.emit('city-horn');
    }
    if (v.route % 10 === 2 && !v.service && !v.highway) v.target = Math.min(v.target, 5);
  }
  function tip(g) {
    const a = g.cityLife;
    if (!a?.enabled) return '';
    if (held(g)) return 'Impounded · Pause → City services';
    if (a.hot || a.flat) return (a.hot ? 'Overheated' : 'Flat tyre') + ' · Pause → City services';
    if (a.wrong > 0.6) return 'Wrong way · Return to your lane';
    if (a.rail && near(g, { x: 106, z: 546 }, 40)) return 'Rail crossing · Stop for train';
    if (a.fire && near(g, a.fireUnit, 35)) return 'Fire engine · Keep clear';
    return '';
  }
  return { secure, held, sites, state, tick, toll, receipt, menu, command, room, limit, tip };
})();
