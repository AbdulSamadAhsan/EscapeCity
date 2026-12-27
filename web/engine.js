/**
 * engine.js — Arcade race rules and vehicle physics.
 * Contains route and vehicle definitions and the racing simulation.
 * Beginner guide: docs/CODE_GUIDE.md. Script load order is defined in web/index.html.
 */
// Road distances are metres. Horizontal positions are lane centres 0 to 3.
((root) => {
  'use strict';
  // These five routes are the progression through the arcade campaign.
  const routes = [
    { name: 'Sunset Bay', km: 1.6, speed: 43, space: 93, bonus: 45 },
    { name: 'Azure Heights', km: 2.1, speed: 48, space: 84, bonus: 60 },
    { name: 'Ember Canyon', km: 2.5, speed: 52, space: 78, bonus: 75 },
    { name: 'Neon Core', km: 3.1, speed: 56, space: 74, bonus: 100 },
    { name: 'Solar Run', km: 3.6, speed: 60, space: 68, bonus: 200, final: true },
  ];
  // Vehicle statistics and special powers shown in the garage.
  const cars = [
    {
      name: 'Vortex GT',
      power: 'Nitro',
      info: 'Blast through traffic for 3 seconds.',
      cost: 0,
      time: 3,
      color: '#ff3754',
    },
    {
      name: 'Ion RS',
      power: 'Phase',
      info: 'Slip through obstacles for 5 seconds.',
      cost: 80,
      time: 5,
      color: '#23ecff',
    },
    {
      name: 'Outlaw V8',
      power: 'Magnet',
      info: 'Pull in every coin with a 4-second shield.',
      cost: 155,
      time: 4,
      color: '#ffca33',
    },
    {
      name: 'Nova X',
      power: 'Warp',
      info: 'Slow traffic and change lanes twice as fast for 6 seconds.',
      cost: 240,
      time: 6,
      color: '#ce82ff',
    },
  ];
  // A light arcade vehicle model: shared units, distinct character, predictable controls.
  const handling = [
    { acceleration: 14.2, braking: 27.5, grip: 1, weight: 1, character: 'Balanced sports coupe' },
    { acceleration: 15, braking: 29, grip: 1.12, weight: 0.88, character: 'Light and responsive' },
    { acceleration: 13.4, braking: 25.5, grip: 0.94, weight: 1.22, character: 'Heavy V8 muscle' },
    { acceleration: 15.6, braking: 28, grip: 1.06, weight: 0.94, character: 'Fast grand tourer' },
  ];
  cars.forEach((car, i) => (car.handling = handling[i]));
  const flight = 0.9;
  class Chase {
    constructor(city = 0, car = 0, endless = false, seed = 45, emit = () => {}) {
      Object.assign(this, {
        city,
        car,
        seed,
        emit,
        endless,
        lane: 1,
        target: 1,
        steer: 0,
        slide: 0,
        t: 0,
        dist: 0,
        speed: 0,
        pace: 0,
        gas: false,
        reverse: false,
        wheel: 0,
        heading: 0,
        furthest: 0,
        driver: 'in',
        door: 0,
        side: 1,
        footX: 0,
        footY: 0,
        walkX: 0,
        walkY: 0,
        stride: 0,
        walking: false,
        facing: 1,
        back: false,
        movingTime: 0,
        score: 0,
        coins: 0,
        damage: 0,
        hits: 0,
        air: 0,
        jumps: 0,
        passes: 0,
        charge: 100,
        power: 0,
        guard: 0,
        stopping: false,
        brake: 0,
        finish: false,
        busted: false,
        objects: [],
        combo: 0,
        chain: 0,
        row: 0,
        gapLane: 1,
        next: 160,
        goal: endless ? Infinity : Math.round(routes[city].km * 1000),
      });
      this.motion = { accel: 0, slip: 0, pitch: 0, roll: 0, bounce: 0, brake: 0, impact: 0 };
      this.cosmeticDamage = 0;
      this.suspensionVelocity = 0;
      this.scrapeAt = -2;
      this.pursuers = [
        { lane: 0.35, distance: 53, speed: 0 },
        { lane: 2.7, distance: 62, speed: 0 },
        { lane: 1, distance: 36, speed: 0 },
      ];
      // The opening shows a row of coins leading you into the first safe lane.
      for (const d of [55, 75, 95]) this.add(1, d, 'coin');
      this.build();
    }
    random() {
      let x = (this.seed = (this.seed * 1664525 + 1013904223) >>> 0);
      return x / 4294967296;
    }
    get finale() {
      return !this.endless && !!routes[this.city].final;
    }
    get handling() {
      return handling[this.car] || handling[0];
    }
    updateMotion(dt, previousSpeed) {
      const m = this.motion,
        blend = 1 - Math.exp(-dt * 8);
      const acceleration = Math.max(
        -55,
        Math.min(65, (this.speed - previousSpeed) / Math.max(dt, 0.001)),
      );
      m.accel += (acceleration - m.accel) * blend;
      m.brake +=
        ((this.stopping && this.seated ? 1 : this.brake > 0.1 ? 0.7 : 0) - m.brake) *
        (1 - Math.exp(-dt * 15));
      const grip = this.handling.grip;
      const slip = this.air
        ? 0
        : Math.min(1, Math.max(0, (Math.abs(this.steer) * this.speed) / (43 * grip) - 0.26));
      m.slip += (slip - m.slip) * (1 - Math.exp(-dt * (slip > m.slip ? 6 : 3.4)));
      m.pitch += (Math.max(-1, Math.min(1, m.accel / 22)) * 0.034 - m.pitch) * blend;
      m.roll +=
        (-this.steer * Math.min(1, this.speed / 32) * 0.038 * this.handling.weight - m.roll) *
        blend;
      this.suspensionVelocity += (-m.bounce * 94 - this.suspensionVelocity * 12) * dt;
      m.bounce += this.suspensionVelocity * dt;
      m.impact = Math.max(0, m.impact - dt * 2.4);
    }
    updatePursuit(dt) {
      // Pursuit is a continuous relative state, shared by the mirror and siren mix.
      // Heat increases pressure; a clean acceleration or power burst opens a gap.
      for (let i = 0; i < this.pursuers.length; i++) {
        const p = this.pursuers[i],
          offset = i === 2 ? 0 : i === 0 ? -1.1 : 1.1;
        const desiredGap = 39 + i * 7 - this.damage * 7 + (this.power > 0 ? 24 : 0);
        const wanted = this.speed + (p.distance - desiredGap) * 0.46;
        p.speed += Math.max(-26 * dt, Math.min(12 * dt, wanted - p.speed));
        p.speed = Math.max(0, Math.min(75, p.speed));
        p.distance = Math.max(7 + i * 2, Math.min(145, p.distance + (this.speed - p.speed) * dt));
        const lane = Math.max(0.05, Math.min(2.95, this.lane + offset));
        p.lane += (lane - p.lane) * (1 - Math.exp(-dt * (0.8 + i * 0.17)));
      }
    }
    get reverseLimit() {
      return this.endless ? Math.max(-30, this.furthest - 350) : -30;
    }
    shift() {
      if (!this.stopped || !this.seated || this.over) return false;
      this.reverse = !this.reverse;
      this.pace = this.wheel = this.heading = 0;
      this.target = this.lane;
      return true;
    }
    get stopped() {
      return this.speed === 0 && !this.air;
    }
    get seated() {
      return this.driver === 'in';
    }
    get onFoot() {
      return this.driver === 'out' || this.driver === 'approach';
    }
    get nearCar() {
      return Math.hypot(Math.max(0, Math.abs(this.footX) - 0.55), this.footY + 0.18) < 0.83;
    }
    get changing() {
      return this.driver === 'approach' || this.driver === 'enter' || this.driver === 'exit';
    }
    get canExit() {
      return (
        (this.seated || this.nearCar) &&
        this.stopped &&
        !this.over &&
        !this.changing &&
        this.lane === this.target &&
        Math.abs(this.steer) < 0.05
      );
    }
    toggleDriver() {
      if (!this.canExit) return false;
      if (this.seated) {
        this.side = this.lane < 1.5 ? 1 : -1;
        this.footX = 0.85 * this.side;
        this.footY = 0;
        this.facing = this.side;
        this.back = false;
        this.driver = 'exit';
      } else {
        this.side = Math.sign(this.footX) || this.side;
        this.driver = 'approach';
      }
      this.walkX = this.walkY = 0;
      this.walking = false;
      this.gas = this.stopping = this.reverse = false;
      this.heading = this.wheel = 0;
      this.pace = this.power = this.slide = this.brake = 0;
      this.emit('door', { entering: this.driver === 'approach' });
      return true;
    }
    // Coordinates are relative to the rear bumper, in car widths.
    walk(dt) {
      const returning = this.driver === 'approach';
      let dx = this.walkX,
        dy = this.walkY;
      if (returning) {
        dx = this.side * 0.85 - this.footX;
        // Clear the bumper before turning towards the door.
        dy = Math.abs(this.footX) < 0.68 ? 0 : -this.footY;
        if (Math.hypot(dx, dy) < 0.001) {
          this.driver = 'enter';
          this.walking = false;
          return;
        }
      }
      const length = Math.hypot(dx, dy);
      const step = returning ? Math.min(length, dt * 2.8) : Math.min(1, length) * dt * 1.65;
      const factor = length ? step / length : 0;
      const x = this.footX,
        y = this.footY;
      const blocked = (a, b) => Math.abs(a) < 0.64 && b > -0.96 && b < 0.16;
      const nx = Math.max(-3.15, Math.min(3.15, x + dx * factor));
      const ny = Math.max(-3.3, Math.min(1.55, y + dy * factor));
      if (!blocked(nx, y)) this.footX = nx;
      if (!blocked(this.footX, ny)) this.footY = ny;
      const moved = Math.hypot(x - this.footX, y - this.footY);
      this.walking = moved > 0.00001;
      if (this.walking) {
        this.stride += moved * 9;
        if (Math.abs(dx) > 0.08) this.facing = Math.sign(dx);
        this.back = dy < 0 && Math.abs(dy) > Math.abs(dx);
      }
    }
    get level() {
      return this.endless ? Math.min(5, Math.floor(this.furthest / 950)) : this.city;
    }
    get over() {
      return this.finish || this.busted;
    }
    get height() {
      const fraction = this.air / flight;
      return 4 * fraction * (1 - fraction);
    }
    get invulnerable() {
      return this.guard > 0 || this.height > 0.22 || (this.power > 0 && this.car !== 3);
    }
    get points() {
      return Math.floor(this.furthest / 2) + this.score;
    }
    add(lane, mark, kind, model = 0) {
      const rate = kind === 'traffic' ? 0.68 : 1;
      this.objects.push({
        lane,
        mark,
        kind,
        model,
        rate,
        z: (mark - this.dist) * rate,
        done: false,
      });
    }
    build() {
      while (this.next < this.dist + 620 && this.next < this.goal - 62) {
        const n = this.row++,
          l = this.level;
        const gap = this.gapLane;
        // Each row has a reachable clear lane. Alternate the first pair of actions.
        const move = this.random() < 0.5 ? -1 : 1;
        let safe = n === 0 ? 2 : n === 1 ? 2 : n === 2 ? 1 : gap + move;
        if (safe > 3 || safe < 0) safe = gap - move;
        if (!this.finale && n > 3 && this.random() < 0.23) safe = gap;
        this.gapLane = safe;
        // Linked gates lead through adjacent lanes, with more turns near the finish.
        if (this.finale && n >= 3 && n % 4 === 3) {
          const firstGap = safe;
          const length = this.next > 2400 ? 3 : 2;
          for (let k = 0; k < length && this.next < this.goal - 62; k++) {
            if (k) {
              safe = k === 1 ? gap : firstGap;
            }
            for (let lane = 0; lane < 4; lane++)
              if (lane !== safe) this.add(lane, this.next, 'gate', Math.sign(safe - lane));
            this.add(safe, this.next - 11, 'coin');
            this.add(safe, this.next, 'coin');
            this.gapLane = safe;
            this.next += k === length - 1 ? 76 : 42;
          }
          continue;
        }
        const ramp = n === 1 || (n > 3 && n % 5 === 1);
        const traffic = n > 1 && (n % 3 === 2 || this.random() < 0.27);
        const count =
          this.finale && n > 1
            ? 3
            : n === 0
              ? 1
              : n === 1
                ? 2
                : n < 5 && l === 0
                  ? 1
                  : l === 0
                    ? 2
                    : l === 1
                      ? this.random() < 0.23
                        ? 3
                        : 2
                      : this.random() < 0.44 + 0.09 * (l - 2)
                        ? 3
                        : 2;
        const slots = [0, 1, 2, 3].filter((i) => i !== safe);
        // Start with the old lane, then choose unique neighbours.
        if (gap !== safe) (slots.splice(slots.indexOf(gap), 1), slots.unshift(gap));
        if (this.random() < 0.5) [slots[1], slots[2]] = [slots[2], slots[1]];
        for (let j = 0; j < count; j++) {
          const model = 5 + Math.floor(this.random() * 4);
          this.add(slots[j], this.next, traffic ? 'traffic' : 'block', model);
        }
        if (ramp) {
          this.add(safe, this.next, 'ramp');
          for (let j = 1; j <= 3; j++) this.add(safe, this.next + 10 * j, 'skycoin');
        } else if (this.finale ? n % 12 === 8 : n % 8 === 5) {
          this.add(safe, this.next, 'repair');
        } else {
          this.add(safe, this.next, n % 5 === 4 ? 'energy' : 'coin');
          if (n % 5 !== 4) this.add(safe, this.next - 14, 'coin');
        }
        this.next += Math.round(
          (this.endless ? Math.max(65, 93 - 7 * l) : routes[l].space) *
            (0.93 + 0.16 * this.random()) +
            (n < 2 && l === 0 ? 20 : 0),
        );
      }
    }
    turn(dir) {
      if (this.over || !this.seated || this.tx?.pos === 'P') return;
      // Reverse from the car's current position if several moves are queued.
      const sign = Math.sign(dir);
      const origin =
        (this.target - this.lane) * sign < 0
          ? sign < 0
            ? Math.ceil(this.lane)
            : Math.floor(this.lane)
          : this.target;
      const next = Math.max(
        0,
        Math.min(3, sign < 0 ? Math.ceil(origin - 0.001) - 1 : Math.floor(origin + 0.001) + 1),
      );
      if (next === this.target) return;
      this.target = next;
      if (!this.stopped) {
        this.slide = 0.43;
        this.emit('drift', dir);
      }
    }
    activate() {
      if (
        this.tx?.pos === 'P' ||
        this.tx?.pos === 'N' ||
        this.over ||
        !this.seated ||
        this.reverse ||
        this.stopped ||
        this.stopping ||
        this.charge < 100 ||
        this.power > 0
      )
        return false;
      this.power = cars[this.car].time;
      this.charge = 0;
      this.brake = 0;
      this.emit('boost');
      return true;
    }
    award(pts) {
      this.score += pts;
    }
    pickup(o) {
      switch (o.kind) {
        case 'coin':
        case 'skycoin':
          if (o.kind === 'skycoin' && this.height <= 0.1 && !(this.car === 2 && this.power > 0))
            return;
          this.coins += 2;
          this.award(40);
          this.charge = Math.min(100, this.charge + 4);
          this.emit('coin', o);
          break;
        case 'energy':
          this.charge = 100;
          this.award(75);
          this.emit('energy', o);
          break;
        case 'repair':
          this.cosmeticDamage = Math.max(0, this.cosmeticDamage - 1);
          if (this.damage > 0) {
            this.damage--;
            this.emit('repair', o);
          } else {
            this.coins += 5;
            this.emit('bonus', o);
          }
          this.award(100);
          break;
        case 'ramp':
          this.air = flight;
          this.jumps++;
          this.award(180);
          this.emit('jump', o);
          break;
      }
    }
    hit(o) {
      const speed = this.speed,
        overlap = Math.abs(this.lane - o.lane);
      const glancing = overlap > (o.kind === 'traffic' ? 0.38 : 0.46);
      const strength = Math.min(1, Math.max(0.18, speed / (o.kind === 'traffic' ? 52 : 42)));
      if (glancing && speed < 38) {
        this.guard = 0.8;
        this.speed *= 0.82;
        this.pace = Math.min(this.pace, this.speed + 4);
        this.cosmeticDamage = Math.min(3, this.cosmeticDamage + 0.28);
        this.motion.impact = 0.22;
        this.suspensionVelocity = -0.08;
        this.emit('scrape', { strength: 0.28, speed });
        return;
      }
      this.damage++;
      this.hits++;
      this.combo = 0;
      this.brake = 0.82;
      this.guard = 1.65;
      this.cosmeticDamage = Math.min(3, this.cosmeticDamage + 0.55 + strength * 0.35);
      this.motion.impact = strength;
      this.suspensionVelocity = -0.24 * strength;
      this.speed *= 0.65 - strength * 0.22;
      this.pace = Math.min(this.pace, this.speed + 6);
      this.emit('crash', { ...o, strength, speed });
      if (this.damage >= 4) {
        this.air = 0;
        this.busted = true;
        this.emit('fail');
      }
    }
    step(dt) {
      if (this.over) return;
      dt = Math.max(0, Math.min(0.05, Number.isFinite(dt) ? dt : 0));
      if (!dt) return;
      const previousSpeed = this.speed;
      const slow = this.power > 0 && this.car === 3,
        warp = this.power > 0 && this.car === 0;
      this.t += dt;
      if (!this.seated) {
        if (this.onFoot) {
          this.walk(dt);
          this.updateMotion(dt, previousSpeed);
          return;
        }
        if (this.changing) {
          this.door = Math.max(
            0,
            Math.min(1, this.door + ((this.driver === 'exit' ? 1 : -1) * dt) / 1.45),
          );
          if (this.door === 1) this.driver = 'out';
          if (this.door === 0) this.driver = 'in';
        }
        this.updateMotion(dt, previousSpeed);
        return;
      }
      if (!this.stopped) this.movingTime += dt;
      if (this.air > 0) {
        this.air = Math.max(0, this.air - dt);
        if (this.air < 1e-8 || this.dist + this.speed * dt >= this.goal) {
          this.air = 0;
          this.suspensionVelocity = -0.4;
          this.motion.impact = 0.32;
          this.emit('land');
        }
      }
      for (const k of ['slide', 'brake', 'power', 'guard', 'chain'])
        this[k] = Math.max(0, this[k] - dt);
      if (!this.chain) this.combo = 0;
      if (!this.reverse && !this.power && !this.stopping && !this.stopped)
        this.charge = Math.min(100, this.charge + dt * 5.3);
      const cruise = this.endless ? Math.min(66, 43 + this.dist * 0.0037) : routes[this.city].speed;
      // Pedals set the cruising speed. Braking always takes priority.
      if (!this.air) {
        if (this.tx?.pos === 'N' && !this.stopping) {
          const drag = this.reverse ? 7 : 2.4 + this.speed * this.speed * 0.0015;
          this.speed = Math.max(0, this.speed - drag * dt);
          this.pace = this.reverse ? 0 : this.speed;
        } else if (this.reverse) {
          this.speed = this.stopping
            ? Math.max(0, this.speed - this.handling.braking * dt)
            : this.gas
              ? Math.min(10, this.speed + 6 * dt * (this.tx?.torque ?? 1))
              : Math.max(0, this.speed - 7 * dt);
          this.pace = 0;
        } else if (this.stopping) {
          this.power = 0;
          this.speed = Math.max(0, this.speed - this.handling.braking * dt);
          this.pace = Math.min(cruise, this.speed);
        } else {
          if (this.gas)
            this.pace = Math.min(
              cruise,
              this.tx?.limit ?? Infinity,
              this.pace +
                this.handling.acceleration *
                  (1 - (0.2 * this.speed) / cruise) *
                  dt *
                  (this.tx?.torque ?? 1),
            );
          else
            this.pace = Math.max(
              0,
              Math.min(this.pace, this.speed) - (2.4 + this.speed * this.speed * 0.0015) * dt,
            );
          const desired = slow
            ? this.pace * 0.55
            : warp
              ? cruise * 1.52
              : this.brake > 0
                ? this.pace * 0.62
                : this.pace;
          const rate = warp
            ? 36
            : slow
              ? 37
              : desired < this.speed
                ? this.handling.braking
                : this.handling.acceleration;
          this.speed +=
            Math.sign(desired - this.speed) * Math.min(Math.abs(desired - this.speed), rate * dt);
        }
      }
      if (this.speed < 0.045 && !this.gas) {
        this.speed = 0;
        this.pace = 0;
      }
      const delta = this.target - this.lane;
      const direction = this.reverse ? -1 : 1;
      if (this.stopped) {
        this.heading = 0;
        const dx =
          Math.sign(delta) * Math.min(Math.abs(delta), dt * 4.2, Math.abs(delta) * dt * 22);
        this.lane += dx;
        if (Math.abs(this.target - this.lane) < 0.006) this.lane = this.target;
        this.steer +=
          (Math.max(-1, Math.min(1, (dx / dt) * 0.28)) - this.steer) * Math.min(1, dt * 13);
        this.updateMotion(dt, previousSpeed);
        this.updatePursuit(dt);
        return;
      }
      // Integrate a curved path in road coordinates. Lanes are 3.5 metres wide.
      const steering = this.analogSteer || this.wheel;
      const manual = steering !== 0;
      const maxYaw = Math.asin(
        Math.min(0.78, (slow ? 29 : 15.6 * this.handling.grip) / this.speed),
      );
      const wanted = manual
        ? steering * (this.steeringSensitivity || 1) * maxYaw
        : direction * Math.max(-1, Math.min(1, delta * 3.8)) * maxYaw;
      this.heading +=
        (wanted - this.heading) *
        (1 - Math.exp((-dt * (manual ? 8.2 : 14)) / this.handling.weight));
      const lateral = (direction * Math.sin(this.heading) * this.speed * dt) / 3.5;
      this.lane = Math.max(0, Math.min(3, this.lane + lateral));
      if (manual || delta === 0) this.target = this.lane;
      else if (
        delta * (this.target - this.lane) <= 0 ||
        Math.abs(this.target - this.lane) < 0.004
      ) {
        this.lane = this.target;
        this.heading = 0;
      }
      if ((this.lane === 0 && lateral < 0) || (this.lane === 3 && lateral > 0)) this.heading = 0;
      this.steer += (this.heading / maxYaw - this.steer) * (1 - Math.exp(-dt * 17));
      this.dist = Math.min(
        this.goal,
        Math.max(
          this.reverseLimit,
          this.dist + direction * Math.cos(this.heading) * this.speed * dt,
        ),
      );
      if (this.reverse && this.dist <= this.reverseLimit) {
        this.speed = 0;
        this.heading = 0;
      }
      this.furthest = Math.max(this.dist, this.furthest);
      this.updateMotion(dt, previousSpeed);
      this.updatePursuit(dt);
      for (const o of this.objects) {
        o.z = (o.mark - this.dist) * o.rate;
        if (o.ghost) continue;
        const obstacle = o.kind === 'traffic' || o.kind === 'block' || o.kind === 'gate';
        if (this.reverse) {
          if (!obstacle) continue;
          if (o.z > 4) o.done = false;
          if (
            o.z >= -2.3 &&
            o.z <= 4 &&
            Math.abs(this.lane - o.lane) < (o.kind === 'traffic' ? 0.54 : 0.6)
          ) {
            o.done = o.ghost = true;
            if (!this.invulnerable) {
              this.hit(o);
              this.speed = 0;
            }
            if (this.busted) return;
          }
          continue;
        }
        if (o.done || o.z > 4) continue;
        const gap = Math.abs(this.lane - o.lane);
        if (obstacle) {
          if (gap < (o.kind === 'traffic' ? 0.54 : 0.6) && o.z > -2.3) {
            o.done = true;
            o.ghost = true;
            if (this.invulnerable) {
              if (this.power > 0 || this.air > 0) {
                this.award(95);
                this.emit('smash', o);
              }
            } else this.hit(o);
          } else if (o.z <= -2.3) {
            o.done = true;
            if (!o.rewarded && gap <= 1.07 && this.guard <= 0 && this.chain < 2) {
              o.rewarded = true;
              this.combo = Math.min(5, this.combo + 1);
              this.chain = 3.6;
              this.passes++;
              this.charge = Math.min(100, this.charge + 5);
              this.award(25 * this.combo);
              this.emit('near', o);
            }
          }
        } else if (o.z < -2) {
          o.done = true;
        } else if (gap < 0.65 || (this.power > 0 && this.car === 2 && o.kind.includes('coin'))) {
          o.done = true;
          this.pickup(o);
        }
        if (this.busted) return;
      }
      // Keep cleared obstacles available for backing up, without duplicating pickups.
      this.objects = this.objects.filter(
        (o) =>
          !o.ghost &&
          o.mark >= this.reverseLimit - 12 &&
          (!o.done || o.kind === 'traffic' || o.kind === 'block' || o.kind === 'gate'),
      );
      this.build();
      if (this.dist >= this.goal) {
        if (this.air > 0) {
          this.air = 0;
          this.emit('land');
        }
        this.speed = 0;
        this.finish = true;
        this.coins += routes[this.city].bonus;
        this.award(500 + 150 * (4 - this.damage));
        this.emit('win');
      }
    }
  }
  Chase.routes = routes;
  Chase.cars = cars;
  if (typeof module !== 'undefined') module.exports = Chase;
  else root.Chase = Chase;
})(globalThis);
