/**
 * drive.js — Vehicle upgrades and driving helpers.
 * Supports installed car upgrades and advanced driving effects.
 * Beginner guide: docs/CODE_GUIDE.md. Script load order is defined in web/index.html.
 */
// Optional aids are local to the current drive. Pausing cancels any held throttle.
globalThis.Drive = (() => {
  const parts = [
    ['Engine', 'Acceleration +12%', 35],
    ['Turbo', 'Top speed +8%', 45],
    ['Brakes', 'Braking force +15%', 25],
    ['Tires', 'Cornering grip +10%', 25],
    ['Cooling', 'Heat buildup −30%', 20],
    ['Fuel system', 'Consumption −15%', 20],
    ['Suspension', 'Steering response +10%', 24],
    ['Transmission', 'Acceleration +6%', 18],
  ];
  const limits = [0, 11, 19, 27, 35, 48];
  const advanced = (g) => !!g.world && g.world.handling !== 'Arcade';
  function installed(g, i) {
    if (i === 5 && g.fuelId && g.fuelId !== 'own:' + g.car) return false;
    return g.bodyType === 'car' && g.trip?.save.world?.parts?.[g.car]?.includes(i);
  }
  function shop(g) {
    if (!g.world || g.bodyType !== 'car' || !g.trip.save.owned.includes(g.car)) return '';
    return (
      '<p>Performance parts</p><small>Active in Normal and Realistic. Cooling requires wear. Fuel upgrades require fuel enabled.</small>' +
      parts
        .map(([name, effect, cost], i) =>
          i === 5 && g.fuelId && g.fuelId !== 'own:' + g.car
            ? ''
            : installed(g, i)
              ? '<small>✓ ' + name + ' · ' + effect + '</small>'
              : Career.card('part-' + i, name + ' · ' + cost + ' cr', effect),
        )
        .join('')
    );
  }
  function buy(g, i) {
    const save = g.trip.save;
    if (
      !g.world ||
      g.bodyType !== 'car' ||
      !save.owned.includes(g.car) ||
      !parts[i] ||
      installed(g, i) ||
      Trips.hud(g).service !== 'garage'
    )
      return false;
    if (i === 5 && g.fuelId && g.fuelId !== 'own:' + g.car) return false;
    const price = parts[i][2];
    if (save.money < price) return false;
    const world = structuredClone(save.world);
    world.parts ??= {};
    (world.parts[g.car] ??= []).push(i);
    const next = { ...save, money: save.money - price, world };
    if (!cityHost.commitWorld(next)) return false;
    Object.assign(save, next);
    return true;
  }
  function cancel(g) {
    g.cruise = 0;
    g.handbrake = false;
  }
  function command(g, cmd) {
    if (!advanced(g) || !g.seated || g.reverse) return;
    if (cmd === 'cruise') g.cruise = g.cruise || g.speed < 3 ? 0 : g.speed;
    if (cmd === 'drift') g.handbrake = true;
    if (cmd === 'up') g.manualGear = Math.min(5, (g.manualGear || 1) + 1);
    if (cmd === 'down') g.manualGear = Math.max(1, (g.manualGear || 1) - 1);
  }
  function prepare(g, dt, limit) {
    if (g.reverse || g.stopping || g.handbrake || g.trip?.empty || g.speed < 1) g.cruise = 0;
    const manual = g.tx ? g.tx.pos === 'M' : g.world.gears === 'Manual' && !g.reverse;
    const gear = manual ? g.manualGear || 1 : limits.findIndex((v, i) => i && v > g.speed);
    const throttle = !g.stopping && !g.handbrake && (g.gas || g.cruise > g.speed);
    const wear = g.world.wear === 'On';
    const temp = Math.max(
      0,
      Math.min(
        1,
        (g.temp || 0) +
          dt * (throttle && g.speed > 18 ? (installed(g, 4) ? 0.0056 : 0.008) : -0.018),
      ),
    );
    if (wear) {
      g.temp = temp;
      g.wear = Math.min(1, (g.wear || 0) + dt * g.speed * (g.handbrake ? 0.00055 : 0.000018));
    }
    const power = wear
      ? 1 - Math.min(0.55, g.cosmeticDamage * 0.085 + Math.max(0, temp - 0.75))
      : 1;
    const tuned = limit * (installed(g, 1) && !g.reverse ? 1.08 : 1);
    g.gearNumber = gear > 0 ? gear : 5;
    g.throttle = throttle;
    g.pull = power * (installed(g, 0) ? 1.12 : 1) * (installed(g, 7) ? 1.06 : 1);
    g.brakeFactor = (installed(g, 2) ? 1.15 : 1) * (g.world.handling === 'Realistic' ? 0.48 : 0.74);
    g.traction = (installed(g, 3) ? 1.1 : 1) * (wear ? 1 - (g.wear || 0) * 0.24 : 1);
    return manual ? Math.min(tuned, g.tx?.limit ?? limits[gear]) : tuned;
  }
  function score(g, dt) {
    if (g.collisionAt === g.t) {
      g.chainTime = 0;
      g.driftPts = 0;
    }
    if (g.handbrake && g.speed > 6 && Math.abs(g.steer) > 0.25 && !g.reverse) {
      g.chainTime = (g.chainTime || 0) + dt;
      g.multiplier = Math.min(5, 1 + Math.floor(g.chainTime));
      g.driftPts = (g.driftPts || 0) + g.speed * dt * g.multiplier;
      g.lastDrift = g.t;
      g.motion.slip = Math.max(0.65, g.motion.slip);
    } else if (g.t - g.lastDrift > 1.5) {
      g.chainTime = 0;
      g.driftPts = 0;
    }
  }
  function status(g) {
    if (!advanced(g)) return '';
    if (g.driftPts) return 'Drift ' + Math.floor(g.driftPts) + ' ×' + g.multiplier;
    return (
      (g.tx
        ? g.tx.pos + ('DM'.includes(g.tx.pos) ? g.tx.gear : '')
        : g.reverse
          ? 'R'
          : 'G' + (g.gearNumber || 1)) +
      (g.cruise ? ' · Cruise' : '') +
      (g.world.wear === 'On'
        ? ' · ' +
          Math.round(75 + (g.temp || 0) * 50) +
          '°C · Tires ' +
          Math.round(100 - 100 * (g.wear || 0)) +
          '%'
        : '')
    );
  }
  return { shop, buy, prepare, command, advanced, score, cancel, status, installed };
})();
