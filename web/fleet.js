/**
 * fleet.js — Car fleet.
 * Controls selection, ownership and car-related helpers.
 * Beginner guide: docs/CODE_GUIDE.md. Script load order is defined in web/index.html.
 */
// Branches share the player's shift clock. No background timers or offline payouts.
globalThis.Fleet = (() => {
  const types = [
    'Taxi company',
    'Ride-hailing',
    'Bus transport',
    'Trucking',
    'Logistics',
    'Car rental',
    'Dealership',
    'Petrol station',
    'Workshop',
    'Parking',
    'Delivery',
  ];
  const staff = ['Rae', 'Omar', 'Ana', 'Jun', 'Mina', 'Jay', 'Luca', 'Sam', 'Noa', 'Ada', 'Ari'];
  const routes = ['Downtown', 'Harbor', 'Airfield'];
  const vehicles = [
    { type: 'van', name: 'Relay 26', price: 65, limit: 31, capacity: '2 seats · 850 kg' },
    { type: 'bus', name: 'Metro 40', price: 90, limit: 25, capacity: '32 seats · 300 kg' },
  ];
  function trade(c, cmd) {
    const [, op, id] = /^(branch|shift|route|hire|service|purchase|sellcar)(\d+)$/.exec(cmd) || [];
    const i = Number(id);
    if (op === 'branch' && types[i] && c.fleet.length < 11) {
      c.fleet.push({ name: types[i], driver: staff[i], route: 0, shifts: 0, profit: 0, wear: 0 });
      return ['Opened ' + types[i], -100];
    }
    const v = vehicles[i];
    if (v && op === 'purchase' && !c.owned?.includes(i)) {
      (c.owned ??= []).push(i);
      return ['Bought ' + v.name, -v.price];
    }
    if (v && op === 'sellcar' && c.owned?.includes(i)) {
      c.owned = c.owned.filter((n) => n !== i);
      return ['Sold ' + v.name, Math.floor(v.price * 0.65)];
    }
    const unit = c.fleet[i];
    if (!unit) return;
    if (op === 'shift') {
      unit.off = !unit.off;
      return ['', 0];
    }
    if (op === 'route') {
      unit.route = ((unit.route || 0) + 1) % routes.length;
      return ['', 0];
    }
    if (op === 'hire' && !unit.driver) {
      unit.driver = staff[i];
      return ['Hired ' + unit.driver, -10];
    }
    if (op === 'service' && unit.wear) {
      unit.wear = 0;
      unit.profit -= 5;
      return ['Fleet service', -5];
    }
  }
  function work(unit, elapsed, rating) {
    const route = unit.route || 0;
    if (unit.off || !unit.driver || unit.wear >= 10 || elapsed < 30 + route * 30) return 0;
    const gross =
      11 + 3 * route + Math.min(4, Math.floor(unit.shifts / 3)) + (rating === 5 ? 1 : 0);
    const salary = 5,
      fuel = 2 + route,
      maintenance = 1;
    const profit = gross - salary - fuel - maintenance;
    unit.shifts++;
    unit.wear = (unit.wear || 0) + 1;
    unit.profit = (unit.profit || 0) + profit;
    return profit;
  }
  function panel(c) {
    const card = Career.card;
    let html =
      '<small>Each active branch runs one shift per completed contract meeting its route time. Salary costs 5 cr, fuel 2–4 and maintenance 1. Service after 10 shifts. Higher ratings and experience raise earnings.</small>';
    for (const [i, u] of c.fleet.entries()) {
      const route = u.route || 0;
      html +=
        '<p>' +
        u.name.replaceAll('<', '&lt;') +
        ' · ' +
        (u.driver || 'Vacant').replaceAll('<', '&lt;') +
        '</p><small>' +
        u.shifts +
        ' shifts · ' +
        (u.profit || 0) +
        ' cr lifetime operating profit · ' +
        (10 - (u.wear || 0)) +
        ' shifts until service</small>' +
        '<div class="careerTabs"><button data-go="account-shift' +
        i +
        '">' +
        (u.off ? 'Start' : 'Pause') +
        '</button>' +
        '<button data-go="account-route' +
        i +
        '">' +
        routes[route] +
        ' · ' +
        (30 + route * 30) +
        ' s</button>' +
        (u.wear ? '<button data-go="account-service' + i + '">Service 5 cr</button>' : '') +
        '</div>';
    }
    if (c.fleet.length < 11) {
      html += '<p>Register a branch</p>';
      types.forEach(
        (name, i) =>
          (html += card(
            'account-branch' + i,
            name + ' · 100 cr',
            'Includes one vehicle and driver · ' + staff[i],
          )),
      );
    }
    return html;
  }
  function dealer(g) {
    const c = g.trip.save.world.career;
    let html =
      '<p>Commercial vehicles</p><small>Buy and collect at West End Garage. Switch to another vehicle before selling.</small>';
    for (const [i, v] of vehicles.entries()) {
      const owns = c?.owned?.includes(i),
        driving = g.bodyType === v.type;
      html += Career.card(
        owns ? 'collect-' + i : 'dealer-purchase' + i,
        v.name + ' · ' + v.type + ' · ' + (owns ? 'Drive' : v.price + ' cr'),
        Math.round(v.limit * 3.6) + ' km/h · ' + v.capacity,
      );
      if (owns && !driving)
        html += Career.card(
          'dealer-sellcar' + i,
          'Sell ' + v.name + ' · ' + Math.floor(v.price * 0.65) + ' cr',
          'Remove from storage',
        );
    }
    return html;
  }
  function collect(g, i) {
    if (Trips.hud(g).service !== 'garage' || !g.trip.save.world.career?.owned?.includes(i))
      return false;
    const v = vehicles[i],
      pose = { x: g.x, z: g.z, yaw: g.yaw, bodyType: v.type };
    if ([...g.life.cars, ...g.life.parked].some((o) => vehiclesOverlap(o, pose))) return false;
    if (g.bodyType === 'car') g.trip.garage[g.car] = g.cosmeticDamage;
    g.bodyType = v.type;
    g.car = i;
    g.paint = undefined;
    g.manualGear = 1;
    Fuel.collect(g, 'fleet:' + i);
    Trips.snapshot(g);
    return true;
  }
  return { trade, work, panel, dealer, collect };
})();
