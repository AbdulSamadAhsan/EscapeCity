/**
 * sound.js — Game audio.
 * Produces sound effects and audio state.
 * Beginner guide: docs/CODE_GUIDE.md. Script load order is defined in web/index.html.
 */
// Escape City · motor and effects synthesized entirely in Web Audio.
(() => {
  'use strict';
  let ac, master, bus, fx, motor, hiss, pickup, keys;
  let scene = 'silent',
    fxOn = true,
    away = false;
  let levels = { engineVolume: 100, environmentVolume: 100, effectsVolume: 100 };
  let engine,
    shiftAt = -2,
    gear = 0,
    rpm = 0;
  const clamp = (x) => Math.min(1, Math.max(0, x || 0));
  const transient = new Set();

  const node = (n, dest) => {
    n.connect(dest);
    return n;
  };
  function gain(dest, value) {
    const n = node(ac.createGain(), dest);
    n.gain.value = value;
    return n;
  }
  function filter(dest, type, freq, q = 0.7) {
    const n = node(ac.createBiquadFilter(), dest);
    n.type = type;
    n.frequency.value = freq;
    n.Q.value = q;
    return n;
  }
  function wave(harmonics) {
    const b = Float32Array.from([0, ...harmonics]);
    return ac.createPeriodicWave(new Float32Array(b.length), b);
  }
  function osc(dest, shape, pitch) {
    const n = node(ac.createOscillator(), dest);
    if (typeof shape === 'string') n.type = shape;
    else n.setPeriodicWave(shape);
    n.frequency.value = pitch;
    return n;
  }
  function noise(dest) {
    const n = node(ac.createBufferSource(), dest);
    n.buffer = hiss;
    n.loop = true;
    return n;
  }
  function gate(dest, t, amp, duration, attack = 0.004, sustain = 0.05) {
    const env = gain(dest, 0);
    const p = env.gain;
    p.setValueAtTime(0, t);
    p.linearRampToValueAtTime(amp, t + attack);
    p.linearRampToValueAtTime(0.84 * amp, t + attack + duration * sustain);
    p.exponentialRampToValueAtTime(0.00003, t + duration);
    p.linearRampToValueAtTime(0, t + duration + 0.006);
    return env;
  }
  function tone(
    dest,
    t,
    freq,
    duration,
    amp,
    shape = 'sine',
    end = 0,
    attack = 0.005,
    sustain = 0.09,
  ) {
    if (transient.size >= 48) return;
    const envelope = gate(dest, t, amp, duration, attack, sustain);
    const voice = osc(envelope, shape, freq);
    transient.add(voice);
    if (end) {
      voice.frequency.setValueAtTime(freq, t);
      voice.frequency.exponentialRampToValueAtTime(end, t + duration * 0.83);
    }
    voice.onended = () => {
      transient.delete(voice);
      voice.disconnect();
      envelope.disconnect();
    };
    voice.start(t);
    voice.stop(t + duration + 0.008);
    return voice;
  }
  function burst(dest, t, duration, amp, freq, q, end = 0, attack = 0.003, offset) {
    if (transient.size >= 48) return;
    const envelope = gate(dest, t, amp, duration, attack);
    const color = filter(envelope, 'bandpass', freq, q);
    if (end) {
      color.frequency.setValueAtTime(freq, t);
      color.frequency.exponentialRampToValueAtTime(end, t + duration);
    }
    const voice = noise(color);
    transient.add(voice);
    voice.onended = () => {
      transient.delete(voice);
      voice.disconnect();
      color.disconnect();
      envelope.disconnect();
    };
    voice.start(t, offset ?? Math.random());
    voice.stop(t + duration + 0.008);
    return voice;
  }
  function create() {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return;
    ac = new Context({ latencyHint: 'balanced' });
    master = gain(ac.destination, 0);
    master.channelCountMode = 'explicit';
    master.channelCount = 2;
    const limiter = node(ac.createDynamicsCompressor(), master);
    limiter.threshold.value = -12;
    limiter.ratio.value = 4;
    limiter.knee.value = 8;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.11;
    bus = filter(limiter, 'highpass', 29);
    fx = gain(bus, 0);
    motor = gain(bus, 0);
    hiss = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    const samples = hiss.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;

    pickup = wave([1, 0.42, 0.24, 0.19, 0.12, 0.09, 0.08, 0.06, 0.03, 0.02]);
    keys = wave([1, 0.3, 0.14, 0.08, 0.04, 0.07, 0.018]);
    sync();
  }

  function fade(param, value, tau = 0.024) {
    param.setTargetAtTime(value, ac.currentTime, tau);
  }
  // A native looping control signal sweeps each horn on the audio clock.
  // Frames update the listener position only. No note timers or downloads.
  const sirenShapes = [];
  function sirenShape(ems) {
    const rate = 8000,
      period = ems ? 4.8 : 5.6;
    const curve = ac.createBuffer(1, Math.round(rate * period), rate);
    const data = curve.getChannelData(0);
    const smooth = (x) => x * x * (3 - 2 * x);
    for (let i = 0; i < data.length; i++) {
      const t = i / rate;
      if (ems) {
        // Two-tone horn with a brief glide between low and high notes.
        const u = t % 1.2;
        data[i] =
          u < 0.055
            ? smooth(u / 0.055)
            : u < 0.56
              ? 1
              : u < 0.64
                ? 1 - smooth((u - 0.56) / 0.08)
                : 0;
        data[i] += 0.006 * Math.sin(2 * Math.PI * 5 * t);
      } else {
        // Long, asymmetric wail followed by a burst of four short yelps.
        const u = t < 3.84 ? (t % 1.92) / 1.92 : ((t - 3.84) % 0.44) / 0.44;
        const rise = u < 0.43 ? u / 0.43 : (1 - u) / 0.57;
        data[i] = smooth(rise) * (t < 3.84 ? 1 : 0.91);
      }
    }
    const shape = wave(
      ems ? [1, 0.56, 0.21, 0.09, 0.067, 0.036, 0.018] : [1, 0.19, 0.38, 0.09, 0.12, 0.055, 0.045],
    );
    return { curve, shape };
  }
  function startSiren(ems) {
    const { curve, shape } = (sirenShapes[+ems] ||= sirenShape(ems));
    const output = gain(motor, 0);
    const pan = ac.createStereoPanner ? node(ac.createStereoPanner(), output) : null;
    const air = filter(pan || output, 'lowpass', 3600);
    const horn = osc(air, shape, ems ? 675 : 535);
    const modulator = gain(horn.frequency, ems ? 265 : 885);
    const control = node(ac.createBufferSource(), modulator);
    control.buffer = curve;
    control.loop = true;
    // A quieter, darker reflection gives the horn a little space.
    const echoGain = gain(air, 0.16),
      echoFilter = filter(echoGain, 'lowpass', 1750);
    const echo = node(ac.createDelay(0.15), echoFilter);
    echo.delayTime.value = ems ? 0.073 : 0.097;
    horn.connect(echo);
    const t = ac.currentTime;
    horn.start(t);
    control.start(t);
    return {
      control,
      horn,
      output,
      pan,
      air,
      last: t,
      nodes: [control, modulator, horn, output, pan, air, echo, echoGain, echoFilter].filter(
        Boolean,
      ),
    };
  }
  function stopSiren(v) {
    if (!v) return;
    const t = ac.currentTime;
    v.output.gain.cancelScheduledValues(t);
    v.output.gain.setTargetAtTime(0, t, 0.025);
    v.control.stop(t + 0.16);
    v.horn.stop(t + 0.16);
    v.horn.onended = () => {
      for (const n of v.nodes) n.disconnect();
    };
  }
  // Mix only the closest active source of each kind, even in a large chase.
  function updateSiren(g, listener, ems, t, dt) {
    const key = ems ? 'ambulance' : 'police';
    let source,
      range = 120,
      right = 0;
    if (g.roam) {
      const service = g.life?.trafficPolice?.unit;
      const units = ems
        ? g.life.rescues
        : service?.phase === 'arriving' && !g.patrol.units.length
          ? [service]
          : g.patrol.units;
      for (const unit of units) {
        if (
          ems
            ? unit.phase !== 'approach' && unit.phase !== 'transport'
            : !unit.visible || unit.officer
        )
          continue;
        const dx = unit.x - listener.x,
          dz = unit.z - listener.z,
          d = Math.hypot(dx, dz);
        if (d >= range) continue;
        source = unit;
        range = d;
        right = (dx * Math.cos(g.cam) - dz * Math.sin(g.cam)) / Math.max(4, d);
      }
    } else if (!ems) {
      for (const unit of g.pursuers || []) {
        if (unit.distance < range) {
          source = unit;
          range = Math.max(4, unit.distance);
          right = Math.max(-1, Math.min(1, (unit.lane - g.lane) * 0.4));
        }
      }
    }
    let v = engine[key];
    if (!source) {
      if (v && t - v.last > 0.45) {
        stopSiren(v);
        engine[key] = null;
      } else if (v && !v.quiet) {
        v.output.gain.cancelScheduledValues(t);
        fade(v.output.gain, 0, 0.072);
        v.quiet = true;
      }
      return;
    }
    if (!v) v = engine[key] = startSiren(ems);
    const approach = v.source === source && dt < 0.24 ? (v.range - range) / dt : 0;
    v.source = source;
    v.range = range;
    v.last = t;
    v.quiet = false;
    const level =
      ((ems ? 0.094 : 0.076) * Math.min(1, (120 - range) / 30)) / (1 + (range / 27) ** 1.55);
    const volume = v.output.gain;
    volume.cancelScheduledValues(t);
    volume.setTargetAtTime(level, t, 0.075);
    // A stalled renderer must not leave a continuous siren behind.
    volume.setTargetAtTime(0, t + 0.33, 0.075);
    fade(v.horn.detune, Math.max(-155, Math.min(155, approach * 5)), 0.125);
    fade(v.air.frequency, 1350 + 4500 / (1 + range / 19), 0.11);
    if (v.pan) fade(v.pan.pan, 0.76 * right, 0.08);
  }
  function emergency(g) {
    if (!engine || ac.state !== 'running') return;
    const t = ac.currentTime,
      dt = t - engine.lastListen;
    if (dt < 0.04) return;
    engine.lastListen = t;
    const listener = g.roam && g.onFoot ? g.walker : g;
    updateSiren(g, listener, false, t, dt);
    updateSiren(g, listener, true, t, dt);
  }
  // Render 16 four-stroke cycles once. Slight differences in firing
  // time and cylinder pressure keep the exhaust from sounding like a note.
  let exhaust;
  const targets = new WeakMap();
  function exhaustLoop() {
    const b = ac.createBuffer(1, 48000, 48000),
      data = b.getChannelData(0);
    for (let i = 0; i < 64; i++) {
      const at = i * 750 + Math.floor(Math.random() * 24);
      const pressure = [1, 0.82, 0.94, 0.76][i % 4] * (0.88 + 0.22 * Math.random());
      for (let j = 0; j < 1250; j++) {
        const a = (j * 2 * Math.PI) / 750;
        const pulse = Math.sin(a) + 0.52 * Math.sin(2.34 * a) + 0.24 * Math.sin(5.1 * a);
        data[(at + j) % 48000] +=
          pressure *
          (1 - Math.exp(-j / 12)) *
          Math.exp(-j / 310) *
          (0.79 * pulse + 0.32 * (Math.random() - 0.5));
      }
    }
    return b;
  }
  // Keep at most one warning oscillator, regardless of how many sensors fire.
  // The same clock that drives the mixer gates the pulses. A stalled frame
  // silences even the closest zone without relying on a JavaScript timer.
  const periods = [0, 0.96, 0.63, 0.38, 0.19, 0];
  function stopProximity(e, t) {
    const a = e.parking;
    if (!a) return;
    e.parking = null;
    a.out.gain.cancelScheduledValues(t);
    a.out.gain.setTargetAtTime(0, t, 0.005);
    a.osc.stop(t + 0.03);
  }
  function proximity(e, g, t) {
    const p = g?.proximity,
      o = g?.settings?.vehicleRealism?.parkingSensors;
    const volume = clamp((o?.volume ?? 75) / 100);
    if (
      !p?.active ||
      !g.seated ||
      g.over ||
      !o?.enabled ||
      !o.soundEnabled ||
      !volume ||
      !(p.zone >= 1 && p.zone <= 5)
    ) {
      stopProximity(e, t);
      return;
    }
    let a = e.parking;
    const hz = p.rear ? 645 : 975;
    if (!a) {
      const out = gain(e.output, 0);
      const pan = ac.createStereoPanner ? node(ac.createStereoPanner(), out) : null;
      const voice = osc(pan || out, 'sine', hz);
      voice.onended = () => {
        voice.disconnect();
        pan?.disconnect();
        out.disconnect();
      };
      voice.start(t);
      a = e.parking = { osc: voice, out, pan, zone: 0, next: 0, rear: p.rear };
    }
    if (a.rear !== p.rear) {
      fade(a.osc.frequency, hz, 0.008);
      a.rear = p.rear;
    }
    if (a.pan && p.index >= 0 && a.nearest !== p.index) {
      a.nearest = p.index;
      fade(a.pan.pan, ((p.index % 4) - 1.5) * 0.27, 0.035);
    }
    if (p.zone === a.zone && a.volume === volume && t < a.next) return;
    const period = periods[p.zone];
    a.zone = p.zone;
    a.volume = volume;
    a.next = t + (period || 0.12);
    a.out.gain.cancelScheduledValues(t);
    a.out.gain.setTargetAtTime(volume * 0.075, t, 0.006);
    a.out.gain.setTargetAtTime(0, t + (period ? 0.09 : 0.34), 0.011);
  }
  function silence(voice) {
    if (voice && transient.has(voice)) voice.stop(ac.currentTime);
  }
  // Render short mechanical events once per transition. The crank slows
  // on compression, and firing pulses excite exhaust and block resonances.
  function mechanical(e, name, t, pitch, duration, volume) {
    const crank = name === 'starter',
      stop = name === 'shutdown';
    const rate = 24000,
      n = Math.ceil(rate * duration),
      tau = 2 * Math.PI;
    const buffer = ac.createBuffer(1, n, rate),
      out = buffer.getChannelData(0);
    let cycle = 0.96,
      gear = 0,
      age = 1,
      seed = 57,
      air = 0,
      pressure = 0;
    for (let i = 0; i < n; i++) {
      const time = i / rate,
        u = time / duration;
      const load = 0.5 + 0.5 * Math.cos(tau * cycle);
      const hz = crank
        ? (4 + 4 * (1 - Math.exp(-time * 12))) * (1 - 0.33 * load)
        : stop
          ? 27 * (1 - u) ** 1.45
          : 28 + 19 * Math.sin(Math.PI * u) * (1 - u);
      cycle += (pitch * hz) / rate;
      if (cycle >= 1) {
        cycle -= 1;
        age = 0;
        pressure = 0.85 + 0.15 * Math.sin(83 * time);
      }
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      const noise = seed / 2147483648 - 1;
      air += 0.25 * (noise - air);
      gear += (tau * hz * pitch * 27) / rate;
      const a = tau * age * pitch;
      const thump =
        pressure *
        Math.exp(-age * (crank ? 56 : 71)) *
        (Math.sin(88 * a) + 0.52 * Math.sin(157 * a) + 0.24 * Math.sin(319 * a) + 0.64 * air);
      const mesh =
        (0.34 + 0.66 * load) *
        (0.26 * Math.sin(gear) +
          0.12 * Math.sin(gear * 2) +
          0.065 * Math.sin(gear * 5) +
          0.36 * air);
      const env = Math.min(1, time * 240, (duration - time) * 40);
      out[i] = env * (crank ? 0.52 * thump + mesh : thump * (stop ? 1 - u : 1 - u * 0.9));
      age += 1 / rate;
    }
    const envelope = gain(e.output, volume * (crank ? 0.14 : 0.21));
    const voice = node(ac.createBufferSource(), envelope);
    voice.buffer = buffer;
    transient.add(voice);
    voice.onended = () => {
      transient.delete(voice);
      voice.disconnect();
      envelope.disconnect();
    };
    voice.start(t);
    return { voice, envelope };
  }
  function releaseMotor(e) {
    if (!e.starter) return;
    const { voice, envelope } = e.starter;
    e.starter = null;
    if (!transient.has(voice)) return;
    envelope.gain.setTargetAtTime(0, ac.currentTime, 0.004);
    voice.stop(ac.currentTime + 0.022);
  }
  function cabinCue(name, data, t) {
    const e = engine;
    if (!e || ac.state !== 'running') return;
    const motorCue = ['starter', 'engineStarted', 'shutdown', 'ignitionClick'].includes(name);
    const v = clamp(data?.volume ?? 0.75) * (motorCue ? levels.engineVolume / 100 : 1);
    if (!v) return;
    const pitch =
      data?.bodyType === 'bus'
        ? 0.61
        : data?.bodyType === 'van'
          ? 0.76
          : data?.car === 1
            ? 1.24
            : data?.car === 3
              ? 1.13
              : data?.car === 2
                ? 0.77
                : 1.06;
    // Use fixed offsets in the shared noise bed so cab controls don't draw
    // random numbers from the game's simulation.
    switch (name) {
      case 'ignitionClick':
        burst(e.output, t, 0.046, 0.073 * v, 1040, 1.2, 370, 0.003, 0.35);
        break;
      case 'starter': {
        if (e.starter) return;
        const duration = Math.min(3, Math.max(0.15, data?.duration || 0.9));
        burst(e.output, t, 0.072, 0.09 * v, 1480, 0.8, 370, 0.003, 0.1);
        e.starter = mechanical(e, name, t + 0.018, pitch, duration - 0.018, v);
        break;
      }
      case 'engineStarted':
        releaseMotor(e);
        e.catchAt = t;
        mechanical(e, name, t, pitch, 0.28, v);
        break;
      case 'shutdown':
        releaseMotor(e);
        e.catchAt = null;
        mechanical(e, name, t, pitch, 0.5, v);
        burst(e.output, t + 0.36, 0.105, 0.044 * v, 850, 0.8, 210, 0.004, 0.25);
        break;
      case 'buckle':
      case 'unbuckle': {
        silence(e.warning);
        const fasten = name === 'buckle';
        burst(e.output, t, 0.052, 0.118 * v, fasten ? 2700 : 1700, 1, 1100, 0.003, 0.73);
        tone(
          e.output,
          t + 0.016,
          fasten ? 735 : 375,
          0.066,
          0.048 * v,
          'triangle',
          fasten ? 195 : 930,
        );
        break;
      }
      case 'beltWarning':
        if (!e.parking && !transient.has(e.warning))
          e.warning = tone(e.output, t, 1210, 0.24, 0.066 * v, 'sine', 0, 0.012, 0.46);
        break;
    }
  }
  // Each engine owns its output so a rapid restart cannot reopen an old loop.
  function setEngine(on) {
    if (!on && engine) {
      const old = engine,
        t = ac.currentTime;
      engine = null;
      stopProximity(old, t);
      releaseMotor(old);
      silence(old.warning);
      stopSiren(old.police);
      stopSiren(old.ambulance);
      old.output.gain.cancelScheduledValues(t);
      old.output.gain.setTargetAtTime(0, t, 0.009);
      for (const source of old.sources) source.stop(t + 0.065);
      old.sources[0].onended = () => {
        for (const n of old.nodes) n.disconnect();
      };
    }
    if (!on || engine) return;
    const output = gain(motor, 0),
      sources = [],
      nodes = [output];
    const own = (n) => (nodes.push(n), n);
    function loop(buffer, dest) {
      const s = node(ac.createBufferSource(), dest);
      s.buffer = buffer;
      s.loop = true;
      sources.push(s);
      nodes.push(s);
      s.start();
      return s;
    }
    const intake = own(filter(output, 'lowpass', 620));
    const rev = own(gain(intake, 0));
    const bass = loop((exhaust ||= exhaustLoop()), rev);
    const air = own(gain(output, 0)),
      tire = own(gain(output, 0));
    loop(hiss, own(filter(air, 'bandpass', 690, 0.8)));
    const slip = own(filter(tire, 'bandpass', 1150, 4));
    loop(hiss, slip);
    // Shared low-level beds avoid one audio graph per city object.
    const ambient = own(gain(output, 0)),
      ambientColor = own(filter(ambient, 'bandpass', 480, 0.65));
    const airBed = loop(hiss, ambientColor);
    // The rain filter shares the same noise source and engine lifetime.
    const rain = own(gain(output, 0)),
      rainColor = own(filter(rain, 'bandpass', 2600, 0.58));
    airBed.connect(rainColor);
    const traffic = own(gain(output, 0));
    const trafficPan = ac.createStereoPanner ? own(node(ac.createStereoPanner(), traffic)) : null;
    const trafficColor = own(filter(trafficPan || traffic, 'lowpass', 520));
    const trafficMotor = loop(exhaust, trafficColor);
    trafficMotor.playbackRate.value = 0.63;
    const echoGain = own(gain(output, 0)),
      echoColor = own(filter(echoGain, 'lowpass', 1450));
    const echo = own(node(ac.createDelay(0.25), echoColor));
    echo.delayTime.value = 0.14;
    rev.connect(echo);
    gear = 0;
    rpm = 0;
    shiftAt = -2;
    engine = {
      sources,
      nodes,
      output,
      intake,
      rev,
      bass,
      air,
      tire,
      slip,
      ambient,
      ambientColor,
      rain,
      rainColor,
      traffic,
      trafficPan,
      trafficMotor,
      echoGain,
      lastUpdate: -1,
      lastListen: -1,
      lastEnvironment: -1,
      nextAmbient: 0,
      load: 0,
    };
  }
  function drive(speed, drift, boosting, airborne, game) {
    if (!engine || ac.state !== 'running') return;
    const e = engine,
      t = ac.currentTime,
      v = clamp(speed);
    const dt = t - e.lastUpdate;
    if (dt < 0.032) return;
    const ignition = game?.ignition,
      settings = ignition?.mode === 'Classic' ? null : ignition?.engine;
    if (game?.proximity || e.parking) proximity(e, game, t);
    if (e.starter && ignition?.state !== 'STARTING') releaseMotor(e);
    if (e.warning && (!ignition?.warning || e.parking || !game.seated)) {
      silence(e.warning);
      e.warning = null;
    }
    // Schedule the release on the audio clock, even if drawing stops entirely.
    const volume = e.output.gain;
    volume.cancelScheduledValues(t);
    if (dt >= 0.32) volume.setTargetAtTime(1, t, 0.038);
    volume.setTargetAtTime(0, t + 0.32, 0.064);
    if (dt >= 0.32) {
      rpm = 0;
      e.load = 0;
    }
    const accelerating = dt >= 0.32 ? 0 : clamp(((v - e.speed) / dt) * 2.8);
    const demand = game
      ? game.gas && !game.stopping
        ? 0.28 + accelerating * 0.72
        : accelerating * 0.15
      : accelerating;
    e.load += (demand - e.load) * (1 - Math.exp(-dt / 0.11));
    const load = e.load;
    e.speed = v;
    e.lastUpdate = t;
    const nextGear = game?.tx
      ? game.tx.gear
      : game?.reverse
        ? 0
        : Math.min(5, Math.floor(v * 5.6 + (v * 5.6 < gear ? 0.09 : 0)));
    if (!rpm) gear = nextGear;
    if (nextGear !== gear && t - shiftAt > 0.29 && !airborne) {
      if (nextGear > gear && !game?.tx) {
        shiftAt = t;
        burst(e.output, t, 0.135, 0.065, 230, 0.65, 105);
      }
      gear = nextGear;
    }
    const shift = Math.max(0, 1 - (t - shiftAt) * 6);
    const profile =
      game?.bodyType === 'bus'
        ? [0.61, 1.15, 0.72]
        : game?.bodyType === 'van'
          ? [0.76, 1.06, 0.83]
          : [
              [1.06, 1, 1.1],
              [1.24, 0.8, 1.29],
              [0.77, 1.21, 0.76],
              [1.13, 0.9, 1.2],
            ][game?.car ?? 0] || [1, 1, 1];
    const idle =
      game && !game.seated ? 0.5 / (1 + Math.hypot(game.footX || 0, game.footY || 0) / 5) : 1;
    rpm =
      game?.tx?.rpm ??
      920 +
        v * 2650 +
        clamp(v * 5.6 - gear) * 1830 +
        load * 340 +
        (boosting ? 520 : 0) +
        (airborne ? 680 : 0);
    const flare = e.catchAt == null ? 0 : 0.48 * Math.exp(-Math.max(0, t - e.catchAt) / 0.19);
    const pitch = (((1 + flare) * rpm) / 1920) * profile[0] * (1 - 0.13 * shift);
    const skid = airborne ? 0 : game ? clamp(game.motion?.slip || 0) : clamp(drift) * v;
    // Steady cruising needs no repeated parameter events.
    function target(param, value, epsilon, tau) {
      const prev = targets.get(param);
      if (prev !== undefined && Math.abs(prev - value) < epsilon && value !== 0) return;
      if (prev === value) return;
      targets.set(param, value);
      param.setTargetAtTime(value, t, tau);
    }
    let level = 1;
    if (settings) {
      const atIdle = rpm <= (game.tx?.idle ?? 850) + 65 && !boosting;
      if (
        settings.soundEnabled === false ||
        ignition.state !== 'RUNNING' ||
        (atIdle && settings.idleSound === false)
      )
        level = 0;
      else level = clamp((settings.volume ?? 75) / 100) / 0.75;
    }
    if (!settings || pitch > 0) target(e.bass.playbackRate, pitch, 0.003, 0.105);
    target(
      e.rev.gain,
      ((0.055 + 0.039 * flare + 0.045 * v + 0.066 * load + (boosting ? 0.032 : 0)) *
        profile[1] *
        idle *
        (1 - 0.42 * shift) *
        level *
        levels.engineVolume) /
        100,
      0.002,
      level ? 0.085 : 0.018,
    );
    target(
      e.intake.frequency,
      (320 + v * 380 + load * 650 + (boosting ? 420 : 0)) * profile[2],
      12,
      0.09,
    );
    target(
      e.air.gain,
      ((v * v * (0.105 + 0.085 * (game?.cityLife?.window || 0)) + (boosting ? 0.05 : 0)) *
        idle *
        levels.engineVolume) /
        100,
      0.002,
      0.095,
    );
    target(e.tire.gain, (skid * 0.29 * levels.engineVolume) / 100, 0.002, 0.065);
    if (skid > 0.01) target(e.slip.frequency, 1350 - skid * 410, 15, 0.055);
  }

  function environment(g) {
    if (!engine || !ac || ac.state !== 'running') return;
    const e = engine,
      t = ac.currentTime;
    if (t - e.lastEnvironment < 0.12) return;
    e.lastEnvironment = t;
    const place =
      g.environment ||
      (g.roam
        ? 'city'
        : g.city === 0
          ? 'waterfront'
          : g.city === 1
            ? 'park'
            : g.city === 2
              ? 'highway'
              : 'city');
    const palette = {
      city: [0.011, 530],
      market: [0.018, 920],
      waterfront: [0.027, 330],
      tunnel: [0.012, 205],
      highway: [0.022, 470],
      park: [0.014, 1250],
    };
    const [level, color] = palette[place] || palette.city;
    const motion = 0.82 + 0.18 * Math.sin(t * (place === 'waterfront' ? 0.64 : 0.23));
    const env = levels.environmentVolume / 100;
    fade(e.ambient.gain, level * motion * env, 0.32);
    fade(e.ambientColor.frequency, color, 0.5);
    fade(e.echoGain.gain, place === 'tunnel' ? 0.19 : 0, 0.22);
    const raining = g.roam && g.settings?.rain,
      underCover = place === 'tunnel';
    const spray = g.onFoot ? 0 : clamp(g.speed / 36);
    fade(
      e.rain.gain,
      raining ? (underCover ? 0.005 : 0.034 + 0.012 * spray + 0.003 * Math.sin(t * 2.2)) * env : 0,
      0.24,
    );
    fade(e.rainColor.frequency, underCover ? 520 : 2350 + 950 * spray, 0.22);
    let nearby = clamp(g.nearTraffic),
      pan = 0,
      range = 42,
      nearest;
    if (g.roam && g.life) {
      const listener = g.onFoot ? g.walker : g;
      for (const car of g.life.cars) {
        const dx = car.x - listener.x,
          dz = car.z - listener.z,
          d = Math.hypot(dx, dz);
        if (d < range) {
          range = d;
          nearest = car;
          pan = (dx * Math.cos(g.cam) - dz * Math.sin(g.cam)) / Math.max(3, d);
        }
      }
      if (nearest) nearby = Math.max(nearby, Math.max(0, 1 - range / 42));
    } else if (g.objects) {
      for (const car of g.objects) {
        if (car.kind !== 'traffic' || car.ghost || Math.abs(car.z) > range) continue;
        range = Math.abs(car.z);
        nearby = Math.max(nearby, 1 - range / 42);
        pan = Math.max(-1, Math.min(1, (car.lane - g.lane) * 0.45));
      }
    }
    fade(e.traffic.gain, nearby * nearby * 0.034 * env, 0.14);
    if (e.trafficPan) fade(e.trafficPan.pan, Math.max(-0.8, Math.min(0.8, pan * 0.8)), 0.15);
    fade(
      e.trafficMotor.playbackRate,
      0.5 + (nearest ? Math.min(1, nearest.speed / 35) : g.speed / 90) * 0.55,
      0.18,
    );
    if (!e.nextAmbient) e.nextAmbient = t + 5;
    if (t < e.nextAmbient) return;
    e.nextAmbient = t + 9 + Math.random() * 9;
    if (env <= 0) return;
    if (g.weatherKind === 'Storm') {
      burst(e.output, t + 0.02, 1.8, 0.09 * env, 65, 0.5, 38, 0.14);
      return;
    }
    if (place === 'park' && !(g.darkness > 0.5)) {
      tone(e.output, t + 0.01, 1750, 0.12, 0.015 * env, 'sine', 2650, 0.01);
      tone(e.output, t + 0.19, 2450, 0.14, 0.01 * env, 'sine', 1850, 0.01);
    } else if (place === 'waterfront') {
      tone(e.output, t + 0.01, 780, 0.45, 0.012 * env, 'sine', 1180, 0.08);
    } else if (nearby > 0.35 && (place === 'city' || place === 'market')) {
      const strength = 0.012 * nearby * env;
      tone(e.output, t + 0.01, 349, 0.18, strength, 'triangle', 0, 0.025, 0.3);
      tone(e.output, t + 0.01, 440, 0.18, strength * 0.7, 'triangle', 0, 0.025, 0.3);
    }
  }

  function sync() {
    if (!ac) return;
    const visible = !document.hidden && !away;
    const race = scene === 'race';

    fade(master.gain, visible ? 0.84 : 0, 0.011);
    fade(fx.gain, fxOn ? (0.86 * levels.effectsVolume) / 100 : 0, 0.012);
    fade(motor.gain, fxOn && race ? 0.87 : 0, 0.014);
    setEngine(visible && fxOn && race);

    if (!visible || !fxOn) {
      for (const source of transient)
        try {
          source.stop(ac.currentTime + 0.012);
        } catch {}
    }

    if (!visible && ac.state === 'running') ac.suspend().catch(() => {});
    if (visible && ac.state === 'suspended') ac.resume().catch(() => {});
  }
  const recent = new Map();
  function play(name, data) {
    if (!ac || !fxOn || away || document.hidden) return;
    const t = ac.currentTime + 0.012;
    // Coalesce duplicate effects arriving in the same catch-up frame.
    if (t - (recent.get(name) ?? -1) < (name === 'horn' ? 0.28 : 0.055)) return;
    recent.set(name, t);
    const strength = Math.max(0.12, clamp(data?.strength ?? 0.7));
    switch (name) {
      case 'ignitionClick':
      case 'starter':
      case 'engineStarted':
      case 'shutdown':
      case 'buckle':
      case 'unbuckle':
      case 'beltWarning':
        cabinCue(name, data, t);
        break;
      case 'horn': {
        const note = data?.bodyType === 'bus' ? 220 : data?.bodyType === 'van' ? 303 : 396;
        tone(fx, t, note, 0.36, 0.105, keys, note * 0.99, 0.012, 0.66);
        tone(fx, t + 0.009, note * 1.21, 0.34, 0.086, keys, note * 1.2, 0.009, 0.68);
        break;
      }
      case 'click':
        tone(fx, t, 650, 0.069, 0.105, 'triangle', 850);
        burst(fx, t, 0.039, 0.063, 2400, 0.64);
        break;
      case 'start':
        burst(fx, t, 0.38, 0.19, 115, 0.9, 285, 0.02);
        burst(fx, t, 0.62, 0.22, 250, 0.6, 1300, 0.18);
        break;
      case 'trafficWhistle':
        tone(fx, t, 2370, 0.12, 0.045, 'sine', 2650);
        tone(fx, t + 0.16, 2580, 0.13, 0.035, 'sine', 2270);
        break;
      case 'trafficRadio':
        burst(fx, t, 0.14, 0.035, 1650, 0.6);
        tone(fx, t + 0.16, 780, 0.08, 0.027, 'triangle', 630);
        break;
      case 'beep':
        tone(fx, t, 554, 0.17, 0.135, keys);
        break;
      case 'go':
        burst(fx, t, 0.23, 0.16, 320, 0.75, 1100);
        break;
      case 'city-radio':
        tone(fx, t, 1080, 0.06, 0.027, 'sine', 1080);
        burst(fx, t + 0.06, 0.15, 0.035, 1800, 1, 1100);
        break;
      case 'reverseTone':
        tone(fx, t, 790, 0.16, 0.048, 'sine', 790);
        break;
      case 'upshift':
      case 'downshift':
        tone(
          fx,
          t,
          name === 'upshift' ? 175 : 105,
          0.08,
          0.028,
          'triangle',
          name === 'upshift' ? 95 : 205,
        );
        break;
      case 'selectP':
      case 'selectR':
      case 'selectN':
      case 'selectD':
      case 'selectM':
        tone(
          fx,
          t,
          { selectP: 108, selectR: 268, selectN: 195, selectD: 155, selectM: 180 }[name],
          0.09,
          0.04,
          'triangle',
          94,
        );
        burst(fx, t, 0.045, 0.026, 350, 0.55, 155);
        break;
      case 'relayOn':
      case 'relayOff': {
        const on = name === 'relayOn',
          gain = data / 100;
        tone(fx, t, on ? 1150 : 795, 0.033, 0.064 * gain, 'triangle', on ? 540 : 360);
        burst(fx, t, 0.021, 0.045 * gain, on ? 3100 : 1900, 0.55);
        break;
      }
      case 'gear':
        tone(fx, t, 145, 0.06, 0.035, 'triangle', 90);
        burst(fx, t, 0.055, 0.035, 380, 0.65, 180);
        break;
      case 'door':
        burst(fx, t, 0.075, 0.075, 1650, 0.8, 520);
        tone(fx, t + 0.035, 104, 0.19, 0.12, 'sine', 45);
        burst(fx, t + 0.045, 0.15, 0.08, 390, 0.7, 190);
        break;
      case 'scrape':
        burst(fx, t, 0.22 + strength * 0.18, 0.055 + strength * 0.12, 1950, 0.75, 750, 0.013);
        tone(fx, t, 155, 0.13, 0.022 + strength * 0.025, 'triangle', 92);
        break;
      case 'curb':
        tone(fx, t, 86, 0.15, 0.07 + strength * 0.08, 'sine', 37);
        burst(fx, t, 0.12, 0.045 + strength * 0.09, 430, 0.6, 180);
        break;
      case 'bump':
        tone(fx, t, 111, 0.22, 0.09 + strength * 0.13, 'triangle', 40);
        burst(fx, t, 0.23, 0.12 + strength * 0.2, 620, 0.55, 150);
        break;
      case 'coin':
        burst(fx, t, 0.085, 0.15, 3900, 3, 2900);
        break;
      case 'repair':
        burst(fx, t, 0.18, 0.16, 730, 0.8, 1800);
        break;
      case 'buy':
        burst(fx, t, 0.12, 0.19, 2400, 2, 810);
        break;
      case 'near':
        burst(fx, t, 0.28, 0.19, 2300, 0.45, 350, 0.042);
        tone(fx, t, 413, 0.21, 0.044, 'sine', 191);
        break;
      case 'jump':
        burst(fx, t, 0.51, 0.19, 535, 0.7, 1900, 0.034);
        tone(fx, t, 148, 0.37, 0.062, 'triangle', 623);
        break;
      case 'land':
        tone(fx, t, 97, 0.24, 0.205, 'sine', 38);
        burst(fx, t, 0.18, 0.234, 520, 0.51, 150);
        break;
      case 'boost':
        burst(fx, t, 0.75, 0.33, 364, 0.69, 3950, 0.044);
        tone(fx, t, 84, 0.69, 0.093, pickup, 420, 0.031, 0.17);
        tone(fx, t, 87, 0.44, 0.146, 'sine', 32);
        break;
      case 'crash':
        tone(fx, t, 141, 0.24 + strength * 0.1, 0.11 + strength * 0.18, 'triangle', 35);
        burst(fx, t, 0.3 + strength * 0.15, 0.16 + strength * 0.35, 670, 0.42, 120);
        burst(fx, t + 0.034, 0.24, 0.06 + strength * 0.18, 3700, 0.56, 1800);
        for (let i = 0; i < Math.ceil(2 + strength * 3); i++)
          tone(
            fx,
            t + i * 0.045,
            803 + i * 857,
            0.14,
            0.012 + strength * 0.019,
            'sine',
            590 + i * 908,
          );
        break;
      case 'win':
        burst(fx, t, 0.44, 0.21, 490, 0.62, 2400, 0.04);
        break;
      case 'fail':
        burst(fx, t, 0.38, 0.24, 510, 0.7, 95);
        break;
    }
  }
  window.motorSound = Object.freeze({
    unlock() {
      try {
        if (!ac) create();
        if (ac && ac.state !== 'running' && !document.hidden) ac.resume().catch(() => {});
      } catch {
        /* Audio is optional in restricted players. */
      }
    },
    mix(_unused, fxBool) {
      if (fxOn === !!fxBool) return;
      fxOn = !!fxBool;
      sync();
    },
    scene(name) {
      if (scene === name) return;
      scene = name;
      sync();
    },
    levels(o) {
      levels = o;
      sync();
    },
    drive,
    emergency,
    environment,
    play,
  });
  document.addEventListener('visibilitychange', sync);
  window.addEventListener('pagehide', () => {
    away = true;
    sync();
  });
  window.addEventListener('pageshow', () => {
    away = false;
    sync();
  });
})();
