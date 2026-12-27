/**
 * career.js — Career activities.
 * Contains career tasks and progression in Free Roam.
 * Beginner guide: docs/CODE_GUIDE.md. Script load order is defined in web/index.html.
 */
// All distances are metres, all fares and ledger entries whole fictional credits.
globalThis.Career = (() => {
  const stops = [
    ...North.stops,
    ...[
      ['heights', 'Heights School', -176, 208],
      ['harbor', 'Harbor Freight', 328, -208],
      ['terminal', 'East Terminal', 244, 124],
      ['depot', 'West Depot', -244, -124],
      ['cafe', 'Plaza Café', 8, -38],
      ['office', 'North Offices', 92, 210],
      ['works', 'South Works', 176, -294],
      ['hotel', 'Beacon Hotel', 130, 554],
      ['station', 'Central Station', -92, 126],
      ['park', 'West Park', -176, -208],
    ].map(([id, name, x, z]) => ({ id, name, x, z, info: 'Stop at the marked curb' })),
  ];
  // Rules differ by service. Fleet roles use the existing van and bus bodies.
  const contracts = [
    ['cab', 'Taxi driver', 'station', 'hotel', 38, 160, 'passenger'],
    ['bus', 'Bus driver', 'terminal', 'station', 45, 185, 'bus'],
    ['truck', 'Truck driver', 'harbor', 'depot', 52, 205, 'van'],
    ['food', 'Food delivery', 'cafe', 'office', 22, 85, 'express'],
    ['packages', 'Parcel delivery', 'depot', 'market', 25, 105, 'freight'],
    ['courier', 'Courier', 'office', 'station', 24, 90, 'express'],
    ['medic', 'Ambulance driver', 'park', 'hospital', 40, 130, 'response'],
    ['patrol', 'Police officer', 'station', 'harbor', 35, 150, 'patrol'],
    ['traffic', 'Traffic officer', 'plaza', 'terminal', 25, 120, 'patrol'],
    ['fire', 'Fire crew transport', 'depot', 'works', 48, 155, 'response'],
    ['tow', 'Tow operator', 'fuel', 'garage', 44, 175, 'van'],
    ['coach', 'Driving instructor', 'heights', 'plaza', 30, 160, 'lesson'],
    ['mechanic', 'Mobile mechanic', 'garage', 'depot', 25, 130, 'repair'],
    ['chauffeur', 'Personal chauffeur', 'hotel', 'office', 46, 170, 'comfort'],
    ['school', 'School bus driver', 'park', 'heights', 52, 210, 'bus'],
    ['tanker', 'Fuel tanker route', 'harbor', 'westfuel', 56, 230, 'van'],
    ['build', 'Construction supply', 'works', 'harbor', 34, 150, 'repair'],
    ['shuttle', 'Airport shuttle transfer', 'hotel', 'airport', 42, 175, 'passenger'],
    ['logistics', 'Logistics', 'depot', 'terminal', 45, 180, 'freight'],
    ['ride0', 'Mira', 'hospital', 'hotel', 0, 155, 'ride'],
    ['ride1', 'Leo', 'station', 'office', 0, 120, 'ride'],
    ['ride2', 'Noor', 'market', 'terminal', 0, 145, 'ride'],
  ].map(([id, name, from, to, pay, limit, rule]) => ({
    id,
    name,
    from,
    to,
    pay,
    limit,
    rule,
    passenger: ['passenger', 'comfort', 'bus', 'ride', 'lesson'].includes(rule),
    needed: ['comfort', 'van', 'response'].includes(rule) ? 50 : 0,
  }));
  const details = {
    bus: 'Bus required · Dwell 6 s at each stop',
    van: 'Van required · Keep cargo below 72 km/h',
    express: 'Meet the deadline',
    freight: 'Reverse to unload',
    repair: 'Hold for 8 s at the work site',
    patrol: 'Stop for 5 s at both checkpoints',
    response: 'Reach the scene and finish before timeout',
    lesson: 'Stay below 50 km/h',
    comfort: 'Avoid hard braking for a better rating',
    passenger: 'Stop for boarding and drop-off',
    ride: 'Collect within 90 s · Stop to board and start',
  };
  const rates = { base: 8, perKm: 34, perMinute: 3, waiting: 1, commission: 0.12 };
  function fare(m, seconds, wait, demand) {
    const gross =
      rates.base +
      (m * rates.perKm) / 1000 +
      (Math.min(seconds, 150) * rates.perMinute) / 60 +
      (Math.min(wait, 30) * rates.waiting) / 10;
    return Math.round(gross * demand * (1 - rates.commission));
  }
  function distance(a, b) {
    const path = Trips.route(a, b);
    return Math.round(
      path.reduce(
        (n, p, i) => (i ? n + Math.hypot(p.x - path[i - 1].x, p.z - path[i - 1].z) : 0),
        0,
      ),
    );
  }
  const place = (id) => Trips.places.find((p) => p.id === id) || stops.find((p) => p.id === id);
  function offer(g, j) {
    const a = place(j.from),
      b = place(j.to),
      meters = distance(a, b),
      pickup = distance(g, a);
    const eta = Math.ceil(meters / 10 + 12),
      demand = g.settings.rain ? 1.25 : 1;
    return {
      ...j,
      meters,
      eta,
      demand,
      pickup,
      pay: j.rule === 'ride' ? fare(meters, eta, 0, demand) : j.pay,
    };
  }
  const empty = () => ({
    version: 1,
    xp: 0,
    bank: 0,
    count: 0,
    stars: 0,
    rides: 0,
    online: false,
    request: 0,
    history: [],
    badges: [],
    fleet: [],
  });
  const state = (save) => save.world?.career ?? empty();
  const rank = (x) =>
    x >= 500 ? 'Director' : x >= 200 ? 'Specialist' : x >= 50 ? 'Professional' : 'Rookie';
  function log(c, label, amount) {
    c.history.unshift({ at: Date.now(), label, amount });
    c.history.length = Math.min(c.history.length, 150);
  }
  function transact(save, cmd) {
    const c = structuredClone(state(save));
    let amount = 0,
      label = '';
    if (cmd === 'deposit' || cmd === 'withdraw') {
      amount = cmd === 'deposit' ? -10 : 10;
      if (c.bank < amount || save.money + amount < 0) return 'Insufficient credits';
      c.bank -= amount;
      label = cmd === 'deposit' ? 'Deposit' : 'Withdrawal';
    } else if (cmd === 'online') c.online = !c.online;
    else if (cmd === 'reject') c.request = (c.request + 1) % 3;
    else if (cmd === 'fine') {
      const due = save.fineDue || 0;
      if (!due || save.money < due) return 'Insufficient credits';
      label = 'Outstanding fine';
      amount = -due;
    } else {
      const trade = Holdings.trade(c, cmd) || Fleet.trade(c, cmd);
      if (!trade) return 'Transaction unavailable';
      [label, amount] = trade;
    }
    if (!Number.isSafeInteger(save.money + amount) || save.money + amount < 0)
      return 'Insufficient credits';
    if (label) log(c, label, amount);
    const next = {
      ...save,
      fineDue: cmd === 'fine' ? 0 : save.fineDue,
      money: save.money + amount,
      world: { version: 1, ...save.world, career: c },
    };
    if (/^sellcar[01]$/.test(cmd) && save.fuelBook) {
      next.fuelBook = { ...save.fuelBook, tanks: { ...save.fuelBook.tanks } };
      delete next.fuelBook.tanks['fleet:' + cmd.slice(-1)];
    }
    if (cmd === 'fine') Precinct.record(next, 'Payment', -amount, -amount);
    if (!cityHost.commitWorld(next)) return 'Could not save transaction';
    Object.assign(save, next);
  }
  function complete(t, credits) {
    const c = (t.save.world.career ??= empty()),
      j = t.job;
    const rating = Math.max(
      1,
      5 - (t.clean ? 0 : 2) - (t.elapsed > j.limit ? 1 : 0) - (t.rough ? 1 : 0),
    );
    if (j.rule === 'ride') {
      credits =
        fare(j.meters, t.elapsed - t.boarded, t.boarded, j.demand) +
        (t.clean && !t.rough ? 3 : 0) +
        (t.elapsed <= j.limit ? 2 : 0);
      const day = Math.floor(Date.now() / 86400000);
      c.taxiDay = { day, total: (c.taxiDay?.day === day ? c.taxiDay.total : 0) + credits };
      c.trips ??= [];
      c.trips.unshift({
        at: Date.now(),
        id: j.id,
        fare: credits,
        rating,
        seconds: Math.round(t.elapsed - t.boarded),
      });
      c.trips.length = Math.min(150, c.trips.length);
      c.rides++;
      c.stars += rating;
      c.request = (c.request + 1) % 3;
    }
    c.count++;
    c.xp += rating * 5;
    if (!c.badges.includes(j.id)) c.badges.push(j.id);
    log(c, j.name + ' · ' + rating + '/5', credits);
    // One staffed vehicle works alongside the player per full shift, never while offline.
    for (const unit of c.fleet) {
      const profit = Fleet.work(unit, t.elapsed, rating);
      if (profit) {
        credits += profit;
        log(c, unit.name + ' net', profit);
      }
    }
    if (t.elapsed >= 30) {
      const rent = Object.values(c.lots || {}).reduce(
        (sum, d) => sum + (d.rented ? d.level : 0),
        0,
      );
      if (rent) {
        log(c, 'Rent', rent);
        credits += rent;
      }
    }
    return { credits, rating };
  }
  function failure(g, t) {
    const rule = t.job.rule;
    if (rule === 'ride' && !t.stage && t.elapsed > 90) return 'Passenger left';
    if (['express', 'response'].includes(rule) && t.elapsed > t.job.limit) return 'Deadline missed';
    if (t.stage && ((rule === 'van' && g.speed > 20) || (rule === 'lesson' && g.speed > 50 / 3.6)))
      return 'Speed target exceeded';
    if (rule === 'comfort' && t.stage && g.stopping && g.speed > 12) t.rough = true;
    return '';
  }
  function requirement(g, j) {
    if (state(g.trip.save).xp < j.needed) return 'Requires ' + j.needed + ' XP';
    if (['bus', 'van'].includes(j.rule) && g.bodyType !== j.rule)
      return 'Enter a ' + j.rule + ' or buy one at West End Garage';
    return '';
  }
  const card = (action, title, body) =>
    '<button class="setting-choice" data-go="' +
    action +
    '"><span><strong>' +
    title +
    '</strong><small>' +
    body +
    '</small></span>›</button>';
  function panel(g, tab) {
    const save = g.trip.save,
      c = state(save);
    let html =
      '<div class="careerStrip"><b>' +
      rank(c.xp) +
      ' · ' +
      c.xp +
      ' XP</b><span>' +
      save.money +
      ' cr</span></div>' +
      '<div class="careerTabs">' +
      ['Jobs', 'Rides', 'Bank', 'Fleet', 'School', 'Property', 'Challenges']
        .map(
          (v, i) =>
            '<button aria-pressed="' +
            (i === tab) +
            '" data-go="career-' +
            i +
            '">' +
            v +
            '</button>',
        )
        .join('') +
      '</div>';
    if (tab === 0)
      html +=
        '<small>Stop at both markers. Earn up to 10 extra credits for clean, on-time work. Retry any contract here. Choosing a job replaces your GPS route.</small>';
    if (tab === 1)
      html += card(
        'account-online',
        c.online ? 'Go offline' : 'Go online',
        c.rides +
          ' rides · ' +
          (c.rides ? (c.stars / c.rides).toFixed(1) + '/5' : 'No ratings yet'),
      );
    if (tab === 1 && g.trip.job?.rule === 'ride') {
      html +=
        '<p>' +
        g.trip.job.name +
        ' · ' +
        (g.trip.stage ? 'On board' : 'Waiting') +
        '</p><small>Resume to continue your ride. To cancel, clear your GPS route.</small>';
    } else if (tab === 0 || (tab === 1 && c.online)) {
      for (const j of contracts) {
        if (tab === 0 ? j.rule === 'ride' : j.id !== 'ride' + c.request) continue;
        const o = offer(g, j),
          locked = requirement(g, j),
          difficulty = j.needed
            ? 'Advanced'
            : j.rule === 'express' || j.rule === 'bus'
              ? 'Intermediate'
              : 'Starter';
        html += card(
          'contract-' + j.id,
          (c.badges.includes(j.id) ? '✓ ' : '') +
            (tab ? 'Accept · ' : '') +
            j.name +
            ' · ' +
            o.pay +
            ' cr',
          place(j.from).name +
            ' → ' +
            place(j.to).name +
            '<br>' +
            o.pickup +
            ' m to pickup · ' +
            o.meters +
            ' m · ~' +
            o.eta +
            ' s · target ' +
            j.limit +
            ' s<br>' +
            difficulty +
            ' · ' +
            (locked || details[j.rule]) +
            (tab ? '<br>Estimated net fare · ' + o.demand + '× demand · 12% commission' : ''),
        );
      }
      if (tab) html += card('account-reject', 'Reject', 'See the next passenger');
    }
    if (tab === 1) {
      const trips = c.trips || [];
      for (const days of [1, 7]) {
        const income = trips
          .filter((e) => Date.now() - e.at < days * 86400000)
          .reduce((sum, e) => sum + e.fare, 0);
        html += '<small>' + days + ' d · ' + income + ' cr net fares</small>';
      }
      for (const trip of trips) {
        const j = contracts.find((job) => job.id === trip.id);
        if (!j) continue;
        const feedback =
          trip.rating === 5
            ? 'Excellent service'
            : trip.rating >= 4
              ? 'Good ride'
              : 'Please take more care';
        html +=
          '<p>' +
          j.name +
          ' · ' +
          trip.rating +
          '/5 · ' +
          trip.fare +
          ' cr</p><small>' +
          place(j.from).name +
          ' → ' +
          place(j.to).name +
          ' · ' +
          trip.seconds +
          ' s · ' +
          feedback +
          '</small>';
      }
    }
    if (tab === 2) {
      if (save.fineDue)
        html += card(
          'account-fine',
          'Pay outstanding fines · ' + save.fineDue + ' cr',
          'Clear the remaining City Life balance',
        );
      html +=
        '<p>Savings · ' +
        c.bank +
        ' cr</p>' +
        card('account-deposit', 'Deposit 10 cr', 'Move wallet credits to savings') +
        card('account-withdraw', 'Withdraw 10 cr', 'Return savings to your wallet');
      for (const days of [1, 7, 30]) {
        const net = c.history
          .filter(
            (e) =>
              Date.now() - e.at < days * 86400000 && !['Deposit', 'Withdrawal'].includes(e.label),
          )
          .reduce((sum, e) => sum + e.amount, 0);
        html += '<small>' + days + ' d · ' + net + ' cr net</small>';
      }
      html +=
        '<p>Career ledger</p><small>Latest 150 entries · excludes City Life transactions</small>';
      for (const e of c.history)
        html +=
          '<div class="careerStrip"><span>' +
          new Date(e.at).toLocaleDateString() +
          ' · ' +
          e.label.replaceAll('<', '&lt;') +
          '</span><b>' +
          e.amount +
          ' cr</b></div>';
    }
    if (tab === 3) html += Fleet.panel(c);
    if (tab === 4) html += School.panel(g);
    if (tab === 5) html += Holdings.panel(c);
    if (tab === 6) html += Challenge.panel(g);
    return html;
  }
  return { contracts, stops, place, offer, complete, transact, requirement, failure, panel, card };
})();
