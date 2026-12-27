/**
 * missions.js — Daily challenges.
 * Defines race objectives and daily rewards.
 * Beginner guide: docs/CODE_GUIDE.md. Script load order is defined in web/index.html.
 */
// Daily races use the same cars and courses as campaign runs. No new currency.
globalThis.DriftGoals = (() => {
  'use strict';
  const catalogue = [
    ['coin', 'Collect 8 coins', 8, 6],
    ['jump', 'Take 2 ramps', 2, 9],
    ['near', 'Make 5 near misses', 5, 10],
    ['boost', 'Use your power twice', 2, 6],
    ['win', 'Reach an exit', 1, 12],
    ['sky', 'Catch 3 airborne coins', 3, 9],
    ['clean', 'Finish with at most 1 heat', 1, 14],
    ['smash', 'Break through 3 obstacles', 3, 9],
  ];
  const starter = { coin: ['First coin', 2], jump: ['First jump', 5] };
  const day = () => Math.floor(Date.now() / 86400000);
  function today(profile, now = day()) {
    const state = (profile.raceGoals ??= {});
    const saved = state.daily;
    if (
      !saved ||
      !Number.isInteger(saved.day) ||
      saved.day < now ||
      !Array.isArray(saved.ids) ||
      saved.ids.length !== 3 ||
      !saved.ids.every((id) => Number.isInteger(id) && catalogue[id]) ||
      !saved.progress ||
      typeof saved.progress !== 'object'
    ) {
      const ids = [now % 4, 4 + (Math.floor(now / 2) % 4), (now + 3) % 4];
      state.daily = { day: now, ids, progress: {} };
    }
    return state.daily;
  }
  function tasks(profile, now) {
    const d = today(profile, now);
    return d.ids.map((i) => {
      const [key, title, target, credits] = catalogue[i];
      return { key, title, target, credits, count: d.progress[key] || 0 };
    });
  }
  function event(profile, run, key, data, now) {
    if (run.roam || !['coin', 'jump', 'near', 'boost', 'win', 'smash'].includes(key)) return [];
    const d = today(profile, now),
      state = profile.raceGoals,
      rewards = [];
    if (starter[key] && !state[key]) {
      state[key] = true;
      rewards.push(starter[key]);
    }
    for (const id of d.ids) {
      const [kind, title, target, credits] = catalogue[id];
      if (
        kind !== key &&
        !(kind === 'sky' && key === 'coin' && data?.kind === 'skycoin') &&
        !(kind === 'clean' && key === 'win' && run.damage <= 1)
      )
        continue;
      const n = Number.isInteger(d.progress[kind]) ? d.progress[kind] : 0;
      if (n >= target) continue;
      d.progress[kind] = n + 1;
      if (n + 1 === target) rewards.push([title, credits]);
    }
    // Keep bonuses in the normal bank so a fine, retry or tab switch settles once.
    for (const [, value] of rewards) {
      run.coins += value;
      run.goalBonus = (run.goalBonus || 0) + value;
    }
    return rewards;
  }
  function next(profile, cars) {
    const car = cars.find((c, i) => !profile.owned.includes(i));
    if (!car) return null;
    return {
      name: car.name,
      cost: car.cost,
      have: Math.min(car.cost, profile.money),
      left: Math.max(0, car.cost - profile.money),
    };
  }
  return { today, tasks, event, next };
})();
