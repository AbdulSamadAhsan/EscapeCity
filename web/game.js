/**
 * game.js — Main game controller.
 * Connects menus, saved profile, input, audio and the animation loop.
 * Beginner guide: docs/CODE_GUIDE.md. Script load order is defined in web/index.html.
 */
'use strict';
(() => {
  const $ = (sel) => document.querySelector(sel),
    all = (sel) => Array.from(document.querySelectorAll(sel));
  const home = $('#home'),
    race = $('#race'),
    panel = $('#panel'),
    overlay = $('#overlay'),
    road = $('#street');
  const host = cityHost,
    view = new Stage(road);
  // A suspended or unavailable sound device must never halt driving.
  let audioFailed = false;
  const sound = {};
  for (const name of [
    'unlock',
    'mix',
    'scene',
    'play',
    'drive',
    'emergency',
    'environment',
    'levels',
  ]) {
    sound[name] = (...args) => {
      if (audioFailed) return;
      try {
        window.motorSound[name]?.(...args);
      } catch (err) {
        audioFailed = true;
        console.warn('Audio unavailable', err);
      }
    };
  }
  // Shared definitions: courses and available cars come from engine.js.
  const routes = Chase.routes,
    cars = Chase.cars,
    format = (n) => n.toLocaleString('en-US');
  const shapes = {
    coin: '<circle cx="16" cy="17" r="14" fill="#ad5309" stroke="#532421" stroke-width="1.4"/><circle cx="16" cy="15" r="13" fill="#ffd01a" stroke="#fff896"/><circle cx="16" cy="15" r="9.7" fill="#f58b06" stroke="#db6805" stroke-width="1"/><path d="M13 8H23L22 12H16L14 18H20L19 22H9Z" fill="#fff48a" stroke="none"/>',
    help: '<path d="M9 11C9 2 24 2 24 11C24 17 16 15 16 21M16 27V26.8" stroke-width="4"/>',
    settings:
      '<path d="M5 8H27M5 16H27M5 24H27"/><circle cx="11" cy="8" r="3" fill="currentColor"/><circle cx="22" cy="16" r="3" fill="currentColor"/><circle cx="14" cy="24" r="3" fill="currentColor"/>',
    speaker:
      '<path d="M3 12H8L16 5V27L8 20H3Z" fill="currentColor" stroke-width="1"/><path d="M21 11Q26 16 21 21M25 6Q34 16 25 26"/>',
    off: '<path fill="currentColor" stroke-width="1" d="M3 12H8L16 5V27L8 20H3Z"/><path d="M21 12L29 20M21 20L29 12"/>',
    expand: '<path d="M5 12V5H12M20 5H27V12M27 20V27H20M12 27H5V20"/>',
    shrink: '<path d="M12 4V12H4M20 4V12H28M4 20H12V28M20 28V20H28"/>',
    play: '<path d="M5 3Q5 0 8 2L29 14Q32 16 29 18L8 30Q5 32 5 29Z" fill="currentColor" stroke="none"/>',
    car: '<path fill="currentColor" stroke="none" fill-rule="evenodd" d="M1 15L5 12L8 6Q16 4 24 6L27 12L31 15V26H26V23H6V26H1ZM7 13H25L22 8H10ZM4 16L10 17V19H4ZM28 16L22 17V19H28Z"/>',
    map: '<path d="M3 7L11 4L21 8L29 5V25L21 28L11 24L3 27ZM11 5V24M21 8V28" stroke-width="2.7"/>',
    pause: '<path d="M10 6V26M22 6V26" stroke-width="6"/>',
    arrow: '<path d="M10 5L22 16L10 27" stroke-width="5"/>',
    bolt: '<path d="M17 2L5 19H14L11 31L28 12H18L23 2Z" stroke="none" fill="currentColor"/>',
    close: '<path d="M7 7L25 25M7 25L25 7" stroke-width="4"/>',
    lock: '<rect x="5" y="14" width="22" height="15" fill="currentColor" rx="3"/><path d="M9 14V9A7 7 0 0 1 23 9V14"/>',
    check: '<path d="M4 17L12 25L28 7" stroke-width="4"/>',
    steer: '<circle cx="16" cy="16" r="13"/><path d="M4 14H28M16 15V28M9 14L16 20L23 14"/>',
    heart: '<path d="M12 3H20V12H29V20H20V29H12V20H3V12H12Z" fill="#41edbc" stroke="none"/>',
    endless: '<path d="M16 16C9 4 2 8 2 16S10 28 16 16S30 5 30 16S22 26 16 16Z"/>',
  };
  const svg = (k) =>
    '<svg aria-hidden="true" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="3">' +
    shapes[k] +
    '</svg>';
  const icon = (k) => '<i>' + svg(k) + '</i>';
  const btn = (go, text, style = 'primary', sym = '') =>
    '<button class="' +
    style +
    '" data-go="' +
    go +
    '"><span>' +
    (sym ? icon(sym) : '') +
    text +
    '</span></button>';
  const tag = (n) => '<span class="tag">' + icon('coin') + format(n) + '</span>';
  document.body.classList.toggle(
    'touch',
    matchMedia('(pointer:coarse)').matches || navigator.maxTouchPoints > 0,
  );
  all('[data-icon]').forEach((i) => (i.innerHTML = svg(i.dataset.icon)));
  for (let k = 0; k < 32; k++) {
    const el = document.createElement('b');
    el.style.cssText =
      'left:' +
      Math.random() * 91 +
      '%;top:' +
      (40 + 62 * Math.random()) +
      '%;animation-delay:-' +
      Math.random() * 7 +
      's;animation-duration:' +
      (3 + Math.random() * 4) +
      's';
    $('#embers').append(el);
  }
  // Game state: save = permanent player profile, scene = visible screen, g = current drive.
  let save,
    scene = 'boot',
    g = null,
    level = 0,
    select = 0,
    last = 0,
    acc = 0,
    flash = 0,
    toastTimer,
    paid = 0;
  const stick = $('#joystick'),
    walkKeys = new Set();
  let stickId = null,
    stickX = 0,
    stickY = 0;
  const walkCodes = [
    'ArrowLeft',
    'ArrowRight',
    'ArrowUp',
    'ArrowDown',
    'KeyA',
    'KeyD',
    'KeyW',
    'KeyS',
  ];
  function updateWalk() {
    if (!g) return;
    const down = (a, b) => Number(walkKeys.has(a) || walkKeys.has(b));
    g.walkX = stickX + down('ArrowRight', 'KeyD') - down('ArrowLeft', 'KeyA');
    g.walkY = stickY + down('ArrowDown', 'KeyS') - down('ArrowUp', 'KeyW');
  }
  function moveStick(e) {
    const r = stick.getBoundingClientRect(),
      limit = r.width * 0.27;
    const x = e.clientX - r.left - r.width / 2,
      y = e.clientY - r.top - r.height / 2;
    const distance = Math.hypot(x, y),
      scale = distance < limit * 0.1 ? 0 : 1 / Math.max(limit, distance);
    stickX = x * scale;
    stickY = y * scale;
    stick.firstElementChild.style.transform =
      'translate(' + stickX * limit + 'px,' + stickY * limit + 'px)';
    updateWalk();
  }
  function resetStick() {
    stickId = null;
    stickX = stickY = 0;
    stick.firstElementChild.style.transform = '';
    updateWalk();
  }
  const pedals = new Map();
  let holds = new Map(),
    swipe = null,
    turnAt = 0;
  let hudTime = 0,
    drawFailures = 0,
    parkedDraw = 0;
  let settingsReturn = 'home';
  function put(q, s) {
    const el = $(q);
    if (el.textContent !== String(s)) el.textContent = s;
  }
  // Save to browser storage via host.js. Never drop a save on an error.
  function persist() {
    const ok = host.save(save);
    if (!ok) toast('Progress not saved · Check storage or reload the latest save');
    return ok;
  }
  function unlock() {
    sound.unlock();
  }
  let patrolVoice;
  // Keep audio output and the sound button in sync with current settings.
  function audio() {
    const on = scene !== 'reward' && save && !save.mute && !host.muted;
    if (!on) patrolVoice?.pause();
    sound.mix(on, on);
    sound.levels(LivingCity.read(save?.settings?.living));
    all('[data-go=audio]').forEach((b) => {
      if (b.classList.contains('square')) b.innerHTML = icon(on ? 'speaker' : 'off');
      else
        b.innerHTML =
          '<span>' + icon(on ? 'speaker' : 'off') + (on ? 'Sound on' : 'Sound off') + '</span>';
      b.setAttribute('aria-label', on ? 'Mute sound' : 'Enable sound');
    });
  }
  function toast(text) {
    clearTimeout(toastTimer);
    put('#notice', text);
    $('#notice').hidden = false;
    toastTimer = setTimeout(() => ($('#notice').hidden = true), 2200);
  }
  // Show a menu/dialog without changing the underlying vehicle simulation.
  function dialog(page, title, content, closable = true) {
    scene = page;
    overlay.hidden = false;
    home.inert = race.inert = true;
    panel.innerHTML =
      (closable
        ? '<button class="square" data-go="back" aria-label="Close">' + icon('close') + '</button>'
        : '') +
      '<h2 id="heading">' +
      title +
      '</h2>' +
      content;
    panel.scrollTop = 0;
    panel.querySelector('button:enabled')?.focus({ preventScroll: true });
    audio();
  }
  // Free Roam overlays always freeze simulation and clear held controls.
  const slider = $('#slider'),
    controlPanel = $('#carTools');
  let sliderId = null,
    plannerTab = 0,
    plannerReturn = 'race';
  const defaults = { leftHand: false, steerSlider: false, buttonSize: 1, sensitivity: 1 };
  const groups = ['places', 'jobs', 'parking'],
    labels = ['Places', 'Jobs', 'Parking'];
  function slideTo(n) {
    const value = Math.abs(n) < 0.065 ? 0 : Math.max(-1, Math.min(1, n));
    if (g) g.analogSteer = value;
    slider.style.setProperty('--wheel', value);
    slider.setAttribute('aria-valuenow', Math.round(value * 100));
  }
  function moveSlider(e) {
    const r = slider.getBoundingClientRect();
    slideTo((e.clientX - r.x - r.width / 2) / Math.max(1, r.width / 2 - 21));
  }
  function foldTools(open) {
    controlPanel.hidden = !open;
    $('#controls').setAttribute('aria-expanded', String(open));
  }
  function checkpoint() {
    if (g?.roam && g.trip) Trips.snapshot(g);
  }
  function chooseDrive() {
    if (!Trips.canResume(save)) return start(level, false, true);
    const trip = save.trip,
      dest = groups
        .flatMap((key) => Trips[key])
        .concat(Career.contracts, Career.stops)
        .find((d) => d.id === trip.id);
    dialog(
      'drive',
      'Free Roam',
      '<p>' +
        icon('map') +
        (dest?.name || 'City drive') +
        ' · ' +
        cars[trip.car].name +
        '</p>' +
        '<small>Continue from a safe stop with your vehicle and route. Starting fresh replaces this trip.</small>' +
        btn('continue', 'Continue trip', 'primary', 'play') +
        btn('fresh', 'New drive', 'slant', 'car'),
    );
  }
  function planner(tab) {
    if (!g?.roam) return;
    if (scene !== 'planner') {
      plannerReturn = scene;
      stop();
      checkpoint();
      const active = groups.findIndex((group) => Trips[group].some((d) => d.id === g.trip.id));
      if (active >= 0) plannerTab = active;
    }
    if (tab != null) plannerTab = tab;
    const hint = [
      'Select a destination to follow the cyan route.',
      'Stop at both markers. Earn extra for a clean, on-time drive.',
      'Follow the bay arrows and stop fully inside the lines.',
    ][plannerTab];
    const tabs = labels
      .map(
        (name, i) =>
          '<button data-go="tab-' +
          i +
          '" aria-pressed="' +
          (i === plannerTab) +
          '">' +
          name +
          '</button>',
      )
      .join('');
    const catalog =
      g.world && plannerTab === 0 ? [...Trips.places, ...Career.stops] : Trips[groups[plannerTab]];
    const homeLot = g.world && plannerTab === 0 && Holdings.lots[save.world.career?.home];
    const cards =
      (homeLot
        ? Career.card('destination-' + homeLot.place, 'Home · ' + homeLot.name, 'Navigate home')
        : '') +
      catalog
        .filter((d) => d.service !== 'fuel' || save.settings.fuel)
        .map((d) => {
          const chosen = d.id === g.trip.id;
          return (
            '<button class="setting-choice waypoint" data-go="destination-' +
            d.id +
            '" aria-pressed="' +
            chosen +
            '"><span><strong>' +
            d.name +
            '</strong><small>' +
            d.info +
            '</small></span>' +
            icon(chosen ? 'check' : 'arrow') +
            '</button>'
          );
        })
        .join('');
    const active =
      groups.flatMap((key) => Trips[key]).find((d) => d.id === g.trip.id) ||
      g.trip.job ||
      g.trip.goal;
    dialog(
      'planner',
      'City GPS',
      '<div class="choices">' +
        tabs +
        '</div><p class="tripHint">' +
        hint +
        '</p>' +
        (active
          ? '<div class="itinerary"><span>' +
            active.name +
            '</span><button data-go="clearroute">Cancel route</button></div>'
          : '') +
        (plannerTab === 0 ? fuelGPS() : '') +
        cards +
        btn('back', plannerReturn === 'pause' ? 'Back' : 'Resume', 'slant'),
    );
  }
  let pump = null,
    receipt = '',
    nextPurchase = 0;
  function fuelInfo() {
    const r = g.tank;
    return (
      '<p>' +
      r.l.toFixed(2) +
      ' / ' +
      Fuel.cap(g) +
      ' L · ' +
      Math.ceil(Fuel.percent(g)) +
      '% · ' +
      Fuel.efficiency(g).toFixed(1) +
      ' km/L</p>' +
      '<small>Estimated range ' +
      Math.floor(Fuel.range(g)) +
      ' city m · Purchased ' +
      (r.bought || 0).toFixed(1) +
      ' L</small>'
    );
  }
  function fuelGPS() {
    if (!g?.tank || !g.settings.fuel) return '';
    const best = Fuel.nearest(g);
    if (!best) return fuelInfo() + '<p>No mapped route · Free reserve available when empty</p>';
    const note = best.m <= Fuel.range(g) ? 'within estimated range' : 'may need emergency reserve';
    return (
      fuelInfo() +
      '<p>' +
      best.p.name +
      ' · ' +
      Math.ceil(best.m) +
      ' m · ' +
      note +
      '</p>' +
      (g.trip.id || g.school || g.eventRun
        ? ''
        : btn('destination-' + best.p.id, 'Route to pump', 'slant', 'map'))
    );
  }
  // Optional counter service. The normal pump and instant reserve stay independent.
  let visit = null;
  function attendantScene() {
    return `<svg id="forecourt" viewBox="0 0 340 138" aria-hidden="true">
 <defs><linearGradient id="dusk" x2="0" y2="1"><stop stop-color="#182044"/><stop offset="1" stop-color="#f78f79"/></linearGradient>
 <linearGradient id="paint19" x2="0" y2="1"><stop stop-color="#ff6458"/><stop offset="1" stop-color="#a92148"/></linearGradient></defs>
 <rect width="340" height="138" fill="url(#dusk)"/><circle cx="280" cy="49" r="24" fill="#ffcc85"/>
 <path fill="#2e294e" d="M0 83V54h32V39h24v16h21V26h22v28h17V40h24v24h30V36h17V24h16v42h33V47h25v23h36V33h19v22h14v28Z"/>
 <path d="M0 83H340V138H0Z" fill="#363956"/><path d="M0 89H340M9 130H327" stroke="#787196" stroke-width="2"/>
 <path d="M0 0H340V14H0Z" fill="#ffb936"/><path stroke="#fff2ba" stroke-width="4" d="M22 16h64m32 0h80m44 0h70"/>
 <path d="M30 16v72" stroke="#32324d" stroke-width="12"/><rect x="10" y="49" width="48" height="61" rx="5" fill="#ff9945"/>
 <rect x="15" y="55" width="38" height="23" rx="3" fill="#151e39"/><text x="34" y="70" text-anchor="middle" font-family="monospace" font-size="11" fill="#70ffe3">FUEL</text>
 <path d="M58 58Q73 59 67 94T54 83" stroke="#111a32" fill="none" stroke-width="4"/>
 <ellipse cx="216" cy="113" rx="116" ry="8" fill="#18172d"/>
 <path fill="url(#paint19)" stroke="#ff9973" d="M104 98L108 76L155 68L184 44Q211 37 248 45L280 70L322 82L327 101L312 106H111Z"/>
 <path fill="#1b2647" d="M166 68L187 48H211V68ZM218 48H245L273 70L218 68Z"/>
 <path id="pane19" d="M218 48H245L273 70L218 68Z" fill="#8ac3de"/>
 <path d="M109 80h19m180 6h14" stroke="#ffe49a" stroke-width="5"/><path stroke="#781935" fill="none" d="M215 69v30h56l4-28M163 71v23"/>
 <path stroke="#ffd6ba" stroke-width="2" d="M225 76h11m-66 0h11"/>
 <rect x="134" y="75" width="13" height="10" rx="3" fill="#9e2338" stroke="#ffaf91"/>
 ${[150, 287].map((x) => '<circle cx="' + x + '" cy="102" r="16" fill="#10132b" stroke="#33344b" stroke-width="3"/><circle cx="' + x + '" cy="102" r="9" fill="#989db0" stroke="#e6dcee" stroke-width="2"/><circle cx="' + x + '" cy="102" r="4" fill="#353655"/>').join('')}
 <g id="hose19" display="none"><path d="M56 64Q79 147 118 115Q137 104 129 91" fill="none" stroke="#14172d" stroke-width="5"/><path d="M126 95l6-12 9-3" fill="none" stroke="#57ffbe" stroke-width="5"/></g>
 <g id="worker19" stroke-linecap="round"><ellipse cy="122" rx="15" ry="3" fill="#191729"/>
 <path id="legs19" stroke="#13223d" stroke-width="8" fill="none"/>
 <path fill="#13aca8" d="M-10 68Q0 61 10 68L9 96H-9Z"/><path d="M-8 83H8M-8 88H8" stroke="#fff474" stroke-width="3"/>
 <path id="arms19" fill="none" stroke="#db9161" stroke-width="6"/>
 <circle cy="57" r="10" fill="#e9a778"/><path d="M-10 56Q-10 41 8 49L10 56H-10" fill="#16c4b0"/><path d="M-9 55H14" stroke="#154059" stroke-width="3"/>
 <circle cx="5" cy="59" r="1.3" fill="#142137"/></g></svg>`;
  }
  function visitStep(phase, html, ms = 0) {
    const v = visit;
    v.phase = phase;
    v.start = performance.now();
    v.ms = ms;
    const art = $('#forecourt');
    if (!art)
      dialog('service', 'Attendant', attendantScene() + '<div id="counter19"></div>', false);
    $('#counter19').innerHTML = html;
    $('#panel').scrollTop = 0;
    $('#counter19 button:enabled')?.focus({ preventScroll: true });
    visitPose(0);
  }
  function visitPose(k) {
    const v = visit,
      step = v.phase,
      still = g.settings.reducedMotion || g.settings.quality === 'low';
    const route = { approach: [79, 205], tank: [205, 117], return: [117, 205], leave: [205, 79] }[
      step
    ];
    const t = still ? 1 : k * k * (3 - 2 * k),
      x = route ? route[0] + (route[1] - route[0]) * t : step === 'fill' ? 117 : 205;
    const march = route && !still ? Math.sin(k * Math.PI * 8) * 8 : 0;
    $('#worker19').setAttribute('transform', 'translate(' + x + ' ' + -Math.abs(march) * 0.2 + ')');
    $('#legs19').setAttribute('d', 'M-5 95L' + (-5 + march) + ' 119M5 95L' + (5 - march) + ' 119');
    $('#arms19').setAttribute(
      'd',
      'M-9 72L' +
        (-13 - march) +
        ' 91M9 72L' +
        (step === 'fill'
          ? '19 83'
          : step === 'done'
            ? '18 54'
            : route
              ? 13 + march + ' 91'
              : '22 72'),
    );
    $('#pane19').style.opacity = g.windowOpen ? 0 : 1;
    $('#hose19').setAttribute('display', step === 'fill' ? 'inline' : 'none');
  }
  function visitOrder() {
    const paid = Fuel.quote(g).litres > 0.00001;
    visitStep(
      'order',
      '<p>How much petrol would you like?</p>' +
        btn('staff-free', 'Free full tank') +
        (paid
          ? '<small>Paid service · ' +
            save.money +
            ' cr available</small><div class="choices">' +
            btn(
              'staff-max',
              Fuel.quote(g).litres < Fuel.cap(g) - g.tank.l ? 'Max' : 'Full tank',
              'slant',
            ) +
            btn('staff-l', 'Litres', 'slant') +
            btn('staff-cr', 'Credits', 'slant') +
            '</div>'
          : '') +
        btn('staff-cancel', 'Back to pump', 'plain'),
    );
  }
  function visitQuote() {
    const v = visit,
      n = Number($('#quantity19')?.value ?? 1);
    const amount = v.mode === 'max' ? Infinity : v.mode === 'cr' ? n * Fuel.litresPerCredit : n;
    const q = Fuel.quote(g, amount);
    v.quantity = q.litres;
    const ok =
      n > 0 && Number.isFinite(n) && (v.mode !== 'cr' || Number.isInteger(n)) && q.litres > 0;
    put(
      '#quote19',
      ok
        ? q.litres.toFixed(2) + ' L · ' + q.cost + ' cr · Balance ' + (save.money - q.cost) + ' cr'
        : 'Enter a positive ' + (v.mode === 'cr' ? 'whole credit amount' : 'litre amount'),
    );
    $('[data-go="staff-confirm"]').disabled = !ok;
  }
  function staff(cmd) {
    if (scene !== 'service' || pump || !g?.roam) return;
    if (cmd === 'start' && !visit && !Fuel.ready(g) && g.tank.l < Fuel.cap(g)) {
      visit = { id: g.fuelId };
      visitStep(
        'approach',
        '<p>Attendant approaching your window</p>' + btn('staff-cancel', 'Cancel', 'plain'),
        1600,
      );
      return;
    }
    const v = visit;
    if (!v) return;
    if (cmd === 'cancel') {
      visit = null;
      serviceMenu();
      return;
    }
    if (cmd === 'window' && v.phase === 'window') {
      if (!g.windowOpen) CityLife.command(g, 'window');
      visitOrder();
      return;
    }
    if (v.phase === 'order' && ['max', 'l', 'cr', 'free'].includes(cmd)) {
      v.mode = cmd;
      if (cmd !== 'free') {
        visitStep(
          'quote',
          (cmd === 'max'
            ? '<p>Fill to the affordable maximum?</p>'
            : '<p><label>' +
              (cmd === 'l' ? 'Litres' : 'Credit limit') +
              ' <input type="number" id="quantity19" min="0" inputmode="decimal" value="' +
              (cmd === 'l' ? 5 : 1) +
              '"></label></p>') +
            '<p id="quote19"></p>' +
            btn('staff-confirm', 'Confirm order') +
            btn('staff-change', 'Change order', 'plain'),
        );
        $('#quantity19')?.addEventListener('input', visitQuote);
        visitQuote();
        return;
      }
      v.quantity = Fuel.cap(g) - g.tank.l;
    } else if (cmd === 'change' && v.phase === 'quote') {
      visitOrder();
      return;
    } else if (cmd === 'finish' && v.phase === 'done') {
      visitStep('leave', '<p>Thank you. Drive safely!</p>', 1200);
      return;
    } else if (cmd !== 'confirm' || v.phase !== 'quote' || $('[data-go="staff-confirm"]').disabled)
      return;
    visitStep(
      'tank',
      '<p>Walking to the fuel tank</p>' + btn('staff-cancel', 'Cancel', 'plain'),
      1400,
    );
  }
  function visitFrame(time) {
    const v = visit;
    if (scene !== 'service' || v.id !== g?.fuelId) {
      visit = null;
      return;
    }
    if (!v.ms) return;
    if (document.hidden) {
      v.hiddenAt ??= time;
      return;
    }
    if (v.hiddenAt) {
      v.start += time - v.hiddenAt;
      v.hiddenAt = 0;
    }
    const k = Math.max(0, Math.min(1, (time - v.start) / v.ms));
    visitPose(k);
    if (v.phase === 'fill') {
      $('#fill19').value = k;
      put('#sent19', (v.quantity * k).toFixed(2) + ' / ' + v.quantity.toFixed(2) + ' L');
    }
    if (k < 1) return;
    const cancel = btn('staff-cancel', 'Cancel', 'plain');
    if (v.phase === 'approach') {
      if (g.windowOpen) visitOrder();
      else
        visitStep(
          'window',
          '<p>Welcome! Please lower your window.</p>' +
            btn('staff-window', 'Lower window') +
            btn('staff-cancel', 'Back to pump', 'plain'),
        );
    } else if (v.phase === 'tank')
      visitStep(
        'fill',
        '<progress id="fill19" max="1" value="0"></progress><p id="sent19"></p>' + cancel,
        Math.max(1600, (1000 * v.quantity) / 25),
      );
    else if (v.phase === 'fill') {
      const free = v.mode === 'free',
        cost = free ? 0 : Fuel.quote(g, v.quantity).cost;
      v.result = Fuel.deliver(g, v.quantity, false, free)
        ? 'Delivered ' + v.quantity.toFixed(2) + ' L · ' + cost + ' cr'
        : 'Could not complete fill · No charge';
      visitStep('return', '<p>Attendant returning to your window</p>', 1400);
    } else if (v.phase === 'return')
      visitStep(
        'done',
        '<p>' +
          v.result +
          '</p><small>Balance · ' +
          save.money +
          ' cr</small>' +
          btn('staff-finish', 'Back to drive'),
      );
    else if (v.phase === 'leave') {
      visit = null;
      resume();
      heads();
    }
  }

  function pumpMenu() {
    const room = Fuel.cap(g) - g.tank.l,
      issue = Fuel.ready(g),
      q = Fuel.quote(g);
    const info =
      fuelInfo() +
      '<p>' +
      room.toFixed(2) +
      ' L space · 1 cr / ' +
      Fuel.litresPerCredit +
      ' L</p><small>' +
      save.fuelBook.prepaid.toFixed(2) +
      ' prepaid L · Unused fractions carry forward.</small>';
    const msg = receipt;
    receipt = '';
    if (issue || room < 0.00001)
      return (
        info +
        '<p>' +
        (msg || issue || 'Tank full') +
        '</p>' +
        (Fuel.stranded(g) ? btn('pumpreserve', 'Free reserve · 20%', 'slant') : '')
      );
    const free =
      btn('freefill', 'Free petrol · Full tank') + btn('staff-start', 'Call attendant', 'slant');
    if (q.litres < 0.00001) return info + free;
    return (
      info +
      free +
      '<p>' +
      (msg || 'Paid pump options') +
      '</p><div class="choices">' +
      btn('order-max', q.litres < room ? 'Affordable max' : 'Full tank', 'slant') +
      btn('order-l', 'Litres', 'slant') +
      btn('order-cr', 'Credits', 'slant') +
      '</div>'
    );
  }
  function previewOrder() {
    if (!pump || pump.started) return;
    const input = $('#pumpAmount'),
      n = input ? Number(input.value) : Infinity;
    const q = Fuel.quote(g, pump.mode === 'cr' ? Math.floor(n) * Fuel.litresPerCredit : n);
    pump.amount = q.litres;
    put(
      '#pumpQuote',
      q.litres.toFixed(2) +
        ' L · ' +
        q.cost +
        ' cr · Balance after ' +
        (save.money - q.cost) +
        ' cr · ' +
        q.change.toFixed(2) +
        ' prepaid L',
    );
    $('[data-go=dispense]').disabled = !(q.litres > 0);
  }
  function order(mode) {
    if (scene !== 'service' || Fuel.ready(g) || performance.now() < nextPurchase) return;
    pump = { id: g.fuelId, mode };
    dialog(
      'service',
      'Fuel station',
      tag(save.money) +
        fuelInfo() +
        (mode === 'max'
          ? ''
          : '<p><label>' +
            (mode === 'cr' ? 'Credit limit' : 'Litres') +
            ' <input style="font:inherit;width:6em" type="number" inputmode="decimal" min="0" id="pumpAmount" value="' +
            (mode === 'cr' ? 1 : 5) +
            '"></label></p>') +
        '<p id="pumpQuote"></p>' +
        btn('dispense', 'Start pump') +
        btn('stopfill', 'Cancel', 'slant'),
      false,
    );
    $('#pumpAmount')?.addEventListener('input', previewOrder);
    previewOrder();
  }
  function finishPump() {
    if (!pump) return;
    const p = pump;
    pump = null;
    if (p.started && scene === 'service' && p.id === g.fuelId && p.sent > 0) {
      const q = Fuel.quote(g, p.sent);
      receipt = Fuel.deliver(g, p.sent)
        ? 'Delivered ' + q.litres.toFixed(2) + ' L · ' + q.cost + ' cr'
        : 'Payment cancelled · Check storage';
      nextPurchase = performance.now() + 450;
    }
    if (scene === 'service') serviceMenu();
  }
  function pumpFrame(time) {
    if (!pump?.started) return;
    if (scene !== 'service' || pump.id !== g.fuelId) {
      pump = null;
      return;
    }
    if (document.hidden) {
      pump.last = time;
      return;
    }
    pump.sent = Math.min(
      pump.amount,
      pump.sent + Math.min(0.1, Math.max(0, (time - pump.last) / 1000)) * 25,
    );
    pump.last = time;
    const q = Fuel.quote(g, pump.sent);
    $('#pumpBar').value = pump.sent;
    put('#meter', pump.sent.toFixed(1) + ' / ' + pump.amount.toFixed(1) + ' L · ' + q.cost + ' cr');
    if (pump.sent >= pump.amount) finishPump();
  }

  function serviceMenu() {
    if (!g?.roam) return;
    const h = Trips.hud(g);
    if (!h.service) return;
    if (h.service === 'recover') {
      if (scene === 'race') {
        stop();
        checkpoint();
      }
      const a = g.aidCall;
      dialog(
        'service',
        'Roadside help',
        '<p>Free emergency petrol · 20% of your tank</p>' +
          (a
            ? '<small>Delivery in ' +
              Math.ceil(8 - a.age) +
              ' seconds of driving time</small>' +
              btn('helpfuel-cancel', 'Cancel call', 'slant')
            : btn('helpfuel-tow', 'Call tow truck') +
              btn('helpfuel-patrol', 'Call police patrol', 'slant') +
              '<small>Stay in the stopped vehicle for 8 seconds. Both crews bring petrol to you.</small>') +
          btn('helpfuel-now', 'Use free reserve now', 'slant') +
          btn('resume', 'Back to drive', 'plain'),
      );
      return;
    }
    if (scene === 'race') {
      stop();
      checkpoint();
    }
    const garage = h.service === 'garage',
      colors = ['Coral', 'Mint', 'Amber', 'Lilac'];
    const content = garage
      ? '<p>' +
        (g.world && g.bodyType !== 'car'
          ? Fleet.vehicles.find((v) => v.type === g.bodyType)?.name || g.bodyType
          : cars[g.car].name) +
        ' · ' +
        (g.cosmeticDamage > 0 ? 'Bodywork damaged' : 'Good condition') +
        '</p>' +
        btn('repair', 'Repair · 5 cr', 'slant', 'settings') +
        '<p>Repaint · 5 cr</p><div class="choices paint">' +
        Trips.colors
          .map(
            (hex, i) =>
              '<button data-go="paint-' +
              i +
              '" aria-pressed="' +
              (g.paint === i) +
              '"><i style="background:' +
              hex +
              '"></i>' +
              colors[i] +
              '</button>',
          )
          .join('') +
        '</div>' +
        '<p>Owned cars</p><div class="choices fleetSelect">' +
        save.owned
          .filter((i) => cars[i])
          .map(
            (i) =>
              '<button data-go="switchcar-' +
              i +
              '" aria-pressed="' +
              (g.car === i && g.bodyType === 'car') +
              '">' +
              cars[i].name +
              '</button>',
          )
          .join('') +
        '</div>'
      : pumpMenu();
    dialog(
      'service',
      garage ? 'West End Garage' : 'Fuel station',
      tag(save.money) +
        content +
        (garage ? Drive.shop(g) + (g.world ? Fleet.dealer(g) : '') : '') +
        btn('resume', 'Back to drive', 'primary', 'play'),
    );
  }
  function drivingHUD() {
    $('#tripTools').hidden = !g.roam;
    if (!g.roam) return;
    const h = Trips.hud(g),
      fuel = h.fuel == null ? '' : h.fuel + '% · ' + g.tank.l.toFixed(1) + '/' + Fuel.cap(g) + ' L';
    $('#gps small').style.color =
      h.fuel == null || h.fuel > 25 ? '' : h.fuel <= 10 ? '#ff8585' : '#ffda69';
    const distance = Number.isFinite(h.distance) ? Math.ceil(h.distance) : 0;
    put('#gps b', h.name ? h.name + ' · ' + distance + ' m' : 'GPS · ' + g.neighborhood);
    put(
      '#gps small',
      g.eventRun
        ? Challenge.status(g)
        : g.school
          ? School.hint(g)
          : (fuel ? fuel + ' · ' : '') +
            (h.progress || Drive.status(g) || Math.round(g.dist) + ' m'),
    );
    const aids = $('#driveTools');
    aids.hidden = !Drive.advanced(g) || !g.seated || controlPanel.hidden;
    if (!aids.hidden) {
      for (const b of aids.querySelectorAll('button'))
        b.hidden = b.dataset.go !== 'aid-cruise' && g.tx.pos !== 'M';
      aids.lastElementChild.setAttribute('aria-pressed', String(!!g.cruise));
    }
    $('#gps').classList.toggle('routing', !!h.name);
    $('#controls').hidden = !g.seated;
    if (!g.seated && !controlPanel.hidden) foldTools(false);
    if (!controlPanel.hidden) {
      $('[data-go=lights]').setAttribute('aria-pressed', String(!!g.headlights));
    }
    $('#service').hidden =
      !h.service || !controlPanel.hidden || (!!g.tollGate && h.service !== 'recover');
    if (h.service)
      put(
        '#service',
        {
          garage: 'Visit garage',
          fuel: 'Fuel station',
          recover: g.aidCall ? 'Help · ' + Math.ceil(8 - g.aidCall.age) + 's' : 'Fuel help',
        }[h.service],
      );
    return h;
  }
  function preferenceRows(s, choice) {
    return (
      '<p class="groupLabel">Free Roam</p>' +
      OpenWorld.rows(save, choice) +
      choice(
        'time',
        'Time · ' + (s.timeOfDay === 'sunset' ? 'Sunset' : 'Night'),
        'Switch the sky, lighting and automatic headlights.',
      ) +
      choice(
        'rain',
        'Light rain · ' + (s.rain ? 'On' : 'Off'),
        'Wet roads reduce grip and increase braking distance.',
        s.rain,
      ) +
      choice(
        'fuel',
        'Fuel · ' + (s.fuel ? 'On' : 'Off'),
        'GPS stations offer free petrol. Call a tow truck or police patrol when empty.',
        s.fuel,
      ) +
      '<p class="groupLabel">Driving controls</p>' +
      (s.useWheel
        ? ''
        : choice(
            'hand',
            'Pedals · ' + (s.leftHand ? 'Left' : 'Right'),
            'Swap the sides of the touch controls.',
          )) +
      choice(
        'size',
        'Buttons · ' + { 0.85: 'Compact', 1: 'Standard', 1.2: 'Large' }[s.buttonSize],
        'Change the height of the touch controls.',
      ) +
      choice(
        'sensitivity',
        'Steering · ' + { 0.7: 'Gentle', 1: 'Standard', 1.3: 'Quick' }[s.sensitivity],
        'Adjust the response of held steering inputs.',
      ) +
      CityWheel.rows(s, choice) +
      btn('resetcontrols', 'Reset driving controls', 'plain') +
      Transmission.rows(s.transmission, choice) +
      CityIndicators.rows(s.indicators, choice)
    );
  }
  function updatePreferences(cmd) {
    const s = save.settings,
      cycle = (key, values) => (s[key] = values[(values.indexOf(s[key]) + 1) % values.length]);
    if (cmd === 'time') cycle('timeOfDay', ['sunset', 'night']);
    if (cmd === 'rain' || cmd === 'fuel') s[cmd] = !s[cmd];

    if (cmd === 'hand') s.leftHand = !s.leftHand;
    if (cmd === 'size') cycle('buttonSize', [0.85, 1, 1.2]);
    if (cmd === 'sensitivity') cycle('sensitivity', [0.7, 1, 1.3]);
    if (cmd === 'slider') {
      const slider = !s.useWheel && !s.steerSlider;
      s.useWheel = s.steerSlider;
      s.steerSlider = slider;
    }
    if (cmd === 'resetcontrols')
      Object.assign(s, defaults, { useWheel: false, rim: CityWheel.read() });
    applySettings();
    if (cmd === 'fuel' && g?.tank) Fuel.sync(g);
    persist();
    preferences(false);
  }

  function clear() {
    GearPanel.close();
    SignalPanel.hide();
    VehicleRealism.clear();
    if (g?.lamps?.owner != null) CityIndicators.release(g, g.lamps.owner, true);
    if (g?.tx) {
      g.tx.armed = false;
      g.rawGas = false;
      g.tx.inhibit = false;
    }
    CityWheel.reset();
    sliderId = null;
    slideTo(0);
    foldTools(false);
    walkKeys.clear();
    resetStick();
    holds.clear();
    swipe = null;
    pedals.clear();
    if (g) {
      g.gas = g.stopping = false;
      g.wheel = 0;
      if (g.world) Drive.cancel(g);
    }
    all('.held').forEach((b) => b.classList.remove('held'));
  }
  function hide() {
    overlay.hidden = true;
    home.inert = race.inert = false;
    panel.innerHTML = '';
    $('#notice').hidden = true;
  }
  function bank() {
    if (g) {
      const earned = g.coins - paid;
      const withheld = Math.min(earned, save.fineDue || 0);
      g.finePaid = (g.finePaid || 0) + withheld;
      save.fineDue = (save.fineDue || 0) - withheld;
      if (withheld) Precinct.record(save, 'Payment', withheld, withheld);
      save.money += earned - withheld;
      paid = g.coins;
    }
    persist();
  }
  function stop() {
    patrolVoice?.pause();
    Ignition.suspend(g);
    VehicleRealism.hide(g, view);
    host.play(false);
    clear();
    sound.scene('silent');
  }
  function carTarget() {
    const n = DriftGoals.next(save, cars);
    if (!n) return '<span class="gold">All four cars unlocked</span>';
    return (
      '<span class="carGoal"><strong>' +
      n.name +
      '</strong><span>' +
      (n.left ? n.have + ' / ' + n.cost + ' cr' : 'Unlock now') +
      '</span><em><b style="width:' +
      Math.round((n.have * 100) / n.cost) +
      '%"></b></em></span>'
    );
  }
  function updateHome() {
    const list = DriftGoals.tasks(save),
      done = list.filter((x) => x.count === x.target).length;
    put('#dailyCount', done === 3 ? 'Complete' : done + ' / 3');
    $('#daily').classList.toggle('done', done === 3);
    $('#nextRide').innerHTML = carTarget();
    $('#nextRide').hidden = false;
  }
  function goalsPanel(paused = false) {
    const list = DriftGoals.tasks(save);
    const rows = list
      .map(
        (x) =>
          '<div class="task' +
          (x.count === x.target ? ' earned' : '') +
          '"><strong>' +
          x.title +
          '</strong><b>' +
          (x.count === x.target ? '✓ Paid' : '+' + x.credits + ' cr') +
          '</b><em><b style="width:' +
          (100 * x.count) / x.target +
          '%"></b></em><span>' +
          x.count +
          ' / ' +
          x.target +
          '</span></div>',
      )
      .join('');
    dialog(
      paused ? 'racegoals' : 'daily',
      'Daily challenges',
      '<small class="resetTime">Races &amp; Endless · Resets at 00:00 UTC</small>' +
        rows +
        '<small>Credits are automatic. Outstanding fines apply first.</small>' +
        '<div class="nextGarage">' +
        carTarget() +
        '</div>' +
        (paused
          ? btn('resume', 'Resume', 'primary', 'play')
          : btn('start', 'Race now', 'primary', 'play')),
    );
  }
  function menu() {
    checkpoint();
    stop();
    hide();
    bank();
    g = null;
    scene = 'home';
    home.hidden = false;
    race.hidden = true;
    put(
      '#total',
      format(save.money).split(',').join(',\u200b') +
        (save.fineDue ? ' · ' + format(save.fineDue) + ' due' : ''),
    );
    level = Math.min(routes.length - 1, save.cleared);
    updateHome();
    sound.scene('menu');
  }
  function help() {
    const touch = document.body.classList.contains('touch');
    const items = [
      [
        'map',
        'Open World preview',
        'Enable Open World under Settings → Free Roam. Pause your drive to find Career & school. Follow GPS north across either bridge for Beacon Airfield.',
      ],
      [
        'heart',
        'Reach the exit before Heat fills.',
        'Four hard hits end the chase. Light scrapes slow you down. Green repairs reduce Heat and body damage.',
      ],
      [
        'steer',
        touch ? 'Hold Gas to start.' : 'Hold ↑ to start.',
        touch
          ? 'Use the arrows to steer. Tap Brake to slow down.'
          : 'Steer with ← and →. Hold ↓ to brake.',
      ],
      [
        'coin',
        'Follow coins to find safe lanes.',
        'Avoid traffic and barriers. Hit blue ramps to jump.',
      ],
      [
        'bolt',
        touch ? 'Tap your power when it lights up.' : 'Press Space when your power is ready.',
        'Collect lightning to recharge it.',
      ],
      [
        'map',
        'Free Roam · Explore the city.',
        touch
          ? 'Hold Gas and steer through intersections.'
          : 'Hold ↑ and steer with ← or →. Release ↑ to coast.',
      ],
      [
        'map',
        'Open GPS for places, jobs and parking.',
        touch
          ? 'Tap the map or GPS panel. Stop at the marker to pick up or drop off.'
          : 'Press G to set a route. Stop at the marker to pick up or drop off.',
      ],
      [
        'steer',
        'Turn signals and hazards',
        'Q signals left, X signals right. ' +
          save.settings.indicators.key +
          ' toggles hazards. Tap the active switch again to cancel.',
      ],
      [
        'car',
        'Vehicle controls',
        touch
          ? 'Tap the wheel icon for the horn and lights. The triangle switches hazards on or off.'
          : 'H sounds the horn, L toggles lights and Q or X signals left or right.',
      ],
      [
        'settings',
        'Visit West End Garage.',
        'Stop inside the marker for repairs, new paint or an owned car. Enable fuel, night or light rain in Settings.',
      ],
      [
        'steer',
        'Traffic police clear long queues.',
        'Look for a police shield on the map. Stop for the raised hand, then follow the green arrows when the road is clear.',
      ],
      [
        'heart',
        'Give the ambulance room.',
        'Keep the road and the hospital bay clear while the crew assists a pedestrian.',
      ],
      [
        'steer',
        'Free Roam · 80 km/h in town, 120 on highways.',
        'Yield at zebra crossings. Drive east or west from Sunset Plaza for the highways. Police respond to red lights, pedestrian collisions and highway speeding above 120 km/h for ' +
          Highway.speedGrace +
          ' seconds.',
      ],
      [
        'car',
        'On foot during a chase',
        'Officers will follow you. Getting caught costs 25 credits. Any unpaid amount comes from future race earnings.',
      ],
      [
        'car',
        'Flag down traffic on foot.',
        touch
          ? 'Tap Stop car, then walk to the gold diamond and tap Get in.'
          : 'Press F near traffic. Walk beside the car with the gold diamond and press E.',
      ],
      [
        'map',
        'Drive to Beacon Island.',
        'Head north from Sunset Plaza for Sunset Bridge. Return via Azure Bridge to the east.',
      ],
      [
        'car',
        'Cyan diamonds mark parked cars.',
        touch
          ? 'Walk beside a door and tap Get in.'
          : 'Walk beside a door and press E to drive that car.',
      ],
      [
        'steer',
        'Transmission · Click the gear display or tap ▴ and drag.',
        'Hold Brake to leave Park. 1–5 select P/R/N/D/M; Shift+4 applies Brake + Drive from stopped Park; Shift+R opens the selector. Letters mode: B/N/J/K. Use Z/C or −/+ to shift.',
      ],
      [
        'steer',
        'Stop to change gear.',
        touch
          ? 'Tap Reverse, then hold Gas to back up. Stop and tap Drive to go forward.'
          : 'Press R to toggle reverse. Hold ↑ to back up in reverse.',
      ],
      [
        'car',
        'Stop completely to get out.',
        touch
          ? 'Tap Get out. Use the joystick to walk back to the car and tap Get in.'
          : 'Press E to exit. Walk with the arrows or WASD, then press E near the car.',
      ],
      [
        'settings',
        'Make the drive comfortable.',
        'Settings includes Automatic, Battery saver, and High detail quality; optional tire effects and reduced camera motion.',
      ],
    ];
    dialog(
      'help',
      'How to play',
      items
        .map(
          ([k, title, desc]) =>
            '<div class="hint">' +
            icon(k) +
            '<div>' +
            title +
            '<small>' +
            desc +
            '</small></div></div>',
        )
        .join('') + btn('start', 'Play', 'primary', 'play'),
    );
  }
  function applySettings() {
    document.body.classList.toggle('reduced-motion', save.settings.reducedMotion);
    document.body.classList.toggle('effects-off', !save.settings.effects);
    const s = save.settings;
    CityWheel.configure(s, race);
    GearPanel.configured(s.transmission);
    race.classList.toggle('arcade', s.arcade);
    race.classList.toggle('swap', s.leftHand);
    race.classList.toggle('sliderMode', s.steerSlider);
    race.style.setProperty('--button-scale', s.buttonSize);
    if (g) {
      if (g.roam) OpenWorld.configure(g, save);
      else g.settings = s;
      g.living = LivingCity.read(s.living);
      g.steeringSensitivity = s.sensitivity;
      Transmission.configure(g, s.transmission, sound.play, toast);
      CityIndicators.configure(g, s.indicators, sound.play);
      Ignition.configure(g, s.vehicleRealism, sound.play, toast);
    }
    sound.levels(LivingCity.read(s.living));
    view.configure?.(save.settings);
  }
  function preferences(open = true) {
    const scroll = open ? 0 : panel.scrollTop;
    if (open) settingsReturn = scene === 'pause' ? 'pause' : 'home';
    const s = save.settings;
    const quality = {
      auto: 'Automatic',
      low: 'Low · Battery saver',
      medium: 'Medium · Balanced',
      high: 'High detail',
    }[s.quality];
    const choice = (go, title, detail, pressed) =>
      '<button class="setting-choice" data-go="' +
      go +
      '"' +
      (pressed === undefined ? '' : ' aria-pressed="' + pressed + '"') +
      '><span><strong>' +
      title +
      '</strong><small>' +
      detail +
      '</small></span>' +
      icon(pressed === undefined ? 'arrow' : pressed ? 'check' : 'close') +
      '</button>';
    dialog(
      'settings',
      'Settings',
      '<p class="settings-intro">Your driving, your comfort.</p>' +
        choice(
          'arcade',
          'Race controls · ' + (s.arcade ? 'Arcade' : 'Full'),
          'Arcade hides signals and extra controls during automatic races. Free Roam keeps all controls.',
          s.arcade,
        ) +
        choice(
          'realism',
          'Vehicle realism · ' + VehicleRealism.presets[s.vehicleRealism.preset],
          'Free Roam ignition, seat belts, mirrors and parking sensors.',
        ) +
        choice(
          'policemod',
          'Realistic Police Mode · ' + (s.policeMode ? 'On' : 'Off'),
          'Free Roam · Park for stops. Adds checkpoints, higher fines, wrong-way, reckless driving, enabled belt violations and refusal after 25s. Pause for police records.',
          !!s.policeMode,
        ) +
        choice(
          'quality',
          'Graphics · ' + quality,
          s.quality === 'auto'
            ? 'Adjust detail to keep driving smooth.'
            : s.quality === 'low'
              ? 'Lower resolution and fewer decorative effects.'
              : 'Sharper scenery; may use more battery.',
        ) +
        choice(
          'effects',
          'Tire effects · ' + (s.effects ? 'On' : 'Off'),
          'Smoke, skid marks, and small impact particles.',
          s.effects,
        ) +
        choice(
          'motion',
          'Reduced camera motion · ' + (s.reducedMotion ? 'On' : 'Off'),
          'Keep the camera steady and remove impact shake.',
          s.reducedMotion,
        ) +
        preferenceRows(s, choice) +
        LivingCity.rows(s, choice, save.livingStats) +
        '<small class="settings-note">Preferences save automatically.</small>' +
        btn('back', 'Done', 'primary', 'check'),
    );
    panel.scrollTop = scroll;
  }
  let realTab = '',
    settingsScroll = 0;
  function realMenu(reset = false) {
    const y = reset ? 0 : panel.scrollTop;
    dialog(
      'realism',
      'Vehicle realism',
      VehicleRealism.rows(save.settings.vehicleRealism, realTab) +
        btn('back', 'Done', 'primary', 'check'),
    );
    panel.scrollTop = y;
  }
  function garage() {
    const car = cars[select],
      owned = save.owned.includes(select),
      using = select === save.car;
    dialog(
      'garage',
      'Garage',
      tag(save.money) +
        '<div class="nextGarage">' +
        carTarget() +
        '</div>' +
        '<canvas id="showroom" width="710" height="332"></canvas><h3>' +
        car.name +
        '</h3><p><span class="cyan">' +
        car.power +
        '</span> · ' +
        car.info +
        '</p>' +
        '<div class="handling"><span>Acceleration <meter min="10" max="18" value="' +
        car.handling.acceleration +
        '"></meter></span><span>Braking <meter min="20" max="32" value="' +
        car.handling.braking +
        '"></meter></span><span>Grip <meter min=".8" max="1.2" value="' +
        car.handling.grip +
        '"></meter></span></div><small>' +
        car.handling.character +
        '</small>' +
        '<div class="fleet">' +
        cars
          .map(
            (m, i) =>
              '<button data-go="model-' +
              i +
              '" class="' +
              (i === select ? 'select' : '') +
              '" aria-label="' +
              m.name +
              '"><canvas width="194" height="135"></canvas>' +
              (save.car === i ? icon('check') : save.owned.includes(i) ? '' : icon('lock')) +
              '</button>',
          )
          .join('') +
        '</div>' +
        (using
          ? btn('start', 'Play', 'primary', 'play')
          : owned
            ? btn('choose', 'Drive this car')
            : btn('choose', 'Unlock for ' + car.cost, 'primary', 'coin')),
    );
    all('.fleet canvas').forEach((el, i) => carArt(el.getContext('2d'), i, 97, 115, 157, 0.26, 0));
    showroom(0);
  }
  function showroom(t) {
    const el = $('#showroom');
    if (!el) return;
    const c = el.getContext('2d');
    c.clearRect(0, 0, 710, 332);
    const color = cars[select].color;
    const grd = c.createRadialGradient(355, 176, 0, 355, 176, 225);
    grd.addColorStop(0, color + '55');
    grd.addColorStop(1, color + '00');
    c.fillStyle = grd;
    c.fillRect(0, 0, 710, 332);
    c.fillStyle = '#090921a8';
    c.beginPath();
    c.ellipse(355, 293, 260, 29, 0, 0, Math.PI * 2);
    c.fill();
    carArt(c, select, 355, 294, 430, 0.64 + 0.23 * Math.sin(t / 925), t / 1000);
  }
  function cities() {
    dialog(
      'cities',
      'Cities',
      routes
        .map((r, i) => {
          const lock = i > save.cleared,
            done = save.best[i] > 0;
          return (
            '<button class="route" data-go="route-' +
            i +
            '" ' +
            (lock ? 'disabled' : '') +
            '><canvas width="840" height="156"></canvas><span><strong>0' +
            (i + 1) +
            ' &nbsp; ' +
            r.name +
            '</strong><small>' +
            r.km +
            ' km' +
            (r.final ? ' · Final' : '') +
            (done
              ? ' &nbsp; · &nbsp; Best ' + format(save.best[i])
              : lock
                ? ' &nbsp; · &nbsp; Locked'
                : '') +
            '</small></span>' +
            icon(lock ? 'lock' : done ? 'check' : 'play') +
            '</button>'
          );
        })
        .join('') +
        btn('endless', 'Endless', 'slant', 'endless') +
        (save.record ? '<small>Endless best &nbsp; ' + format(save.record) + ' pts</small>' : ''),
    );
    all('.route canvas').forEach((el, i) =>
      citySky(el.getContext('2d'), i, el.width, el.height, 0),
    );
  }
  function say(text, duration = 1.04) {
    flash = g.t + duration;
    put('#callout', text);
    $('#callout').hidden = false;
  }
  function citation(data) {
    const { amount, reason } = data;
    Precinct.charge(save, data);
    const debit = data.paid + (data.refusalPaid || 0);
    persist();
    stop();
    const detail = save.fineDue
      ? format(save.fineDue) + ' credits due from future race earnings.'
      : 'Paid in full.';
    dialog(
      'citation',
      'Caught on foot',
      '<p>' +
        reason +
        (data.refusal ? ' + refusal' : '') +
        ' · ' +
        format(amount + (data.refusal ? 250 : 0)) +
        ' credit fine</p>' +
        '<div class="stats"><div><small>Paid now</small><b>' +
        format(debit) +
        '</b></div><div><small>Balance</small><b>' +
        format(save.money) +
        '</b></div></div>' +
        '<p>' +
        detail +
        '</p>' +
        btn('resume', 'Continue', 'primary', 'play') +
        btn('back', 'Main menu', 'plain'),
      false,
    );
  }
  function event(type, data) {
    if (type === 'crash' || type === 'bump') CityIndicators.impact(g, data?.strength || 0);
    if (type === 'traffic-control') {
      toast(data);
      return;
    }
    if (type === 'traffic-whistle') {
      sound.play('trafficWhistle');
      return;
    }
    if (type === 'patrol-voice') {
      if (!save.mute && !host.muted && !document.hidden && typeof Audio === 'function')
        try {
          patrolVoice ??= new Audio('dispatch.mp3');
          patrolVoice.volume = (0.55 * (g.living?.effectsVolume ?? 100)) / 100;
          patrolVoice.currentTime = 0;
          patrolVoice.play().catch(() => {});
        } catch {
          /* Captions remain available without media playback. */
        }
      return;
    }
    if (type === 'traffic-radio') {
      sound.play('trafficRadio');
      return;
    }
    if (type === 'rescue-stage') {
      toast(data);
      return;
    }
    if (type === 'ambulance') {
      toast('Pedestrian hit · Police and ambulance dispatched');
      return;
    }
    if (type === 'admitted') {
      toast('Patient admitted to Sunset Hospital');
      return;
    }
    if (type === 'barrier') {
      sound.play('crash');
      toast('Barrier damaged · Slow down');
      return;
    }
    if (type === 'toll') {
      const paid = save.money >= data ? data : 0,
        a = g.tollGate;
      save.money -= paid;
      save.lastToll = {
        at: Date.now(),
        paid,
        balance: save.money,
        car: g.car,
        body: g.bodyType,
        side: a?.side ?? Math.sign(g.x),
        z: a?.z ?? 0,
      };
      if (persist())
        toast(
          'Toll receipt · ' +
            (paid ? '−' + paid + ' cr' : 'Free pass') +
            ' · Balance ' +
            save.money +
            ' cr',
        );
      return;
    }
    if (type === 'city-radio') {
      sound.play(type);
      return;
    }
    if (type === 'city-horn') {
      sound.play('horn', { bodyType: 'car' });
      return;
    }
    if (type === 'road-ticket') {
      CityLife.receipt(g);
      Precinct.charge(save, data);
      save.lastTrafficFine = { reason: data.reason, amount: data.amount, paid: data.paid };
      persist();
      return;
    }
    if (type === 'citation') {
      citation(data);
      return;
    }
    if (type === 'blocked') {
      toast('Move away from the wall to get out.');
      return;
    }
    const wins = DriftGoals.event(save, g, type, data);
    if (wins.length) {
      bank();
      const prize = wins.reduce((sum, w) => sum + w[1], 0);
      say((wins.length > 1 ? 'Double bonus' : wins[0][0]) + ' +' + prize + ' cr', 1.35);
    }
    view.event(type, g, data);
    const names = { bonus: 'coin', energy: 'coin', smash: 'near' };
    if (type !== 'drift') sound.play(names[type] || type, data);
    switch (type) {
      case 'boost':
        if (!wins.length) say(cars[g.car].power + '!');
        break;
      case 'crash':
        say(g.damage === 3 ? 'Last chance!' : 'Collision · Heat up!');
        break;
      case 'scrape':
        if (!g.roam) say('Light scrape', 0.65);
        break;
      case 'jump':
        if (!wins.length) say('Air time! +180');
        break;
      case 'repair':
        say('Heat down!');
        break;
      case 'energy':
        say(cars[g.car].power + ' ready');
        break;
      case 'bonus':
        say('+5 credits');
        break;
      case 'near':
        if (g.combo > 1 && g.t > flash && g.t > 5) say('Near miss ×' + g.combo, 0.8);
        break;
    }
  }
  const meter = $('#speed'),
    needle = $('#speedPointer'),
    band = $('#speedFill');
  function updateSpeed(speed) {
    const value = Math.round(speed * 3.6);
    if (meter.getAttribute('aria-valuenow') === String(value)) return;
    const dial = Math.min(400, Math.max(0, value));
    meter.setAttribute('aria-valuenow', String(dial));
    put('#kmh', value);
    needle.style.transform = 'rotate(' + (dial * 0.6 - 120) + 'deg)';
    band.style.strokeDashoffset = String(400 - dial);
  }
  // Render the dashboard (HUD) using the current driving state.
  function heads() {
    if (g?.roam) cabStatus();
    const touch = document.body.classList.contains('touch');
    const boost = g.power > 0,
      ready = g.charge >= 100 && !boost,
      power = $('#power');
    put('#credit', format(g.coins));
    put('#score', format(g.points) + ' PTS');
    put('#place', g.endless ? 'Endless' : routes[g.city].name);
    put(
      '#left',
      (g.endless ? '' : 'Exit ') +
        format(Math.ceil(g.endless ? Math.max(0, g.dist) : g.goal - g.dist)) +
        ' m',
    );
    if (g.roam) {
      put('#place', g.neighborhood);
      put(
        '#left',
        (g.cityClock?.text || '18:00') +
          ' · ' +
          (g.weatherKind || g.climate?.kind || 'Clear') +
          ' · ' +
          Math.round(g.dist) +
          ' m',
      );
      if (g.cityEvent) put('#place', g.neighborhood + ' · ' + g.cityEvent.label);
    }
    const nav = drivingHUD();
    updateSpeed(g.speed);
    put(
      '#power b',
      boost ? Math.ceil(g.power) + 's' : ready ? cars[g.car].power : Math.floor(g.charge) + '%',
    );
    $('#charge').style.width = (boost ? (g.power / cars[g.car].time) * 100 : g.charge) + '%';
    power.classList.toggle('ready', ready);
    power.setAttribute('aria-label', cars[g.car].power + ' ' + (ready ? 'ready' : 'charging'));
    $('.rail em').style.width =
      Math.max(0, g.endless ? (g.dist % 1600) / 16 : (100 * g.dist) / g.goal) + '%';
    all('#heat b').forEach((bar, i) => bar.classList.toggle('on', i < g.damage));
    $('#heat').setAttribute('aria-label', g.damage + ' of 4 heat');
    $('#callout').hidden = g.t >= flash;
    const rules = $('#rules');
    rules.hidden = !g.roam || !g.seated;
    race.classList.toggle('pursuit', !!g.patrol?.active);
    race.classList.toggle('searching', !!g.patrol?.lost);
    if (!rules.hidden) {
      const light = Signals.ahead(g);
      put('#rules strong', g.speedLimit);
      rules.classList.toggle('fast', g.speed * 3.6 > g.speedLimit);
      put(
        '#rules span',
        light ? light.color.toUpperCase() + ' · ' + Math.ceil(light.distance) + ' m' : '',
      );
      $('#rules span').className = light?.color || '';
    }
    const hail = $('#hail');
    const toll = g.roam && g.tollGate;
    const paying = toll && !toll.paid && !toll.checking && g.stopped;
    const windowOffer = toll?.checking && toll.wait < 10 && !g.windowOpen && g.stopped;
    hail.hidden = !paying && !windowOffer && !(g.roam && g.driver === 'out');
    if (windowOffer) {
      hail.disabled = false;
      hail.classList.remove('waiting');
      put('#hail b', 'Lower window');
    } else if (paying) {
      hail.disabled = false;
      hail.classList.remove('waiting');
      put(
        '#hail b',
        g.tollPaid || save.money < Highway.toll
          ? 'Show free pass'
          : 'Show pass · ' + Highway.toll + ' cr',
      );
    } else if (!hail.hidden) {
      hail.disabled = !g.hailTarget;
      hail.classList.toggle('waiting', !!g.flagged);
      put('#hail b', g.flagged ? 'Release car' : 'Stop car');
    }
    const door = $('#door');
    race.classList.toggle('onfoot', !g.seated);
    stick.hidden = g.driver !== 'out' || !document.body.classList.contains('touch');
    door.hidden = !g.stopped || (!g.seated && !g.canExit);
    power.hidden = (g.roam && (!Drive.advanced(g) || !g.seated)) || g.stopped || g.reverse;
    if (Drive.advanced(g)) {
      put('#power b', 'Drift');
      power.setAttribute('aria-label', 'Hold handbrake');
    }
    door.disabled = !g.canExit;
    put('#door b', g.changing ? 'Wait…' : g.seated ? 'Get out' : 'Get in');
    for (const button of all('.pedal,.steer')) button.disabled = !g.seated;
    race.classList.toggle(
      'simple',
      !g.roam &&
        g.seated &&
        g.tx.pos === 'D' &&
        g.tx.type === 'Automatic' &&
        g.tx.o.layout === 'Compact',
    );
    const coach = $('#coach');
    const tutorial = g.city === 0 && !g.endless && !save.best[0];
    let tip = '';
    if (g.movingTime < 3.65)
      tip = tutorial
        ? save.settings.useWheel
          ? 'Turn the wheel · Follow the coins'
          : touch && save.settings.steerSlider
            ? 'Drag to steer · Follow the coins'
            : touch
              ? 'Hold arrows to steer · Follow the coins'
              : 'Hold ← → to steer · Follow the coins'
        : g.endless
          ? 'Endless · Stay ahead of the chase'
          : routes[g.city].name + ' · Reach the exit';
    else if (tutorial && g.dist > 165 && g.dist < 260 && g.jumps === 0)
      tip = 'Hit the blue ramp to jump';
    else if (tutorial && g.movingTime >= 13 && g.movingTime < 16)
      tip = 'Dodge traffic to keep Heat low';
    else if (tutorial && g.movingTime > 8 && g.movingTime < 12 && ready)
      tip = touch ? 'Tap your power to blast through traffic' : 'Space · Blast through traffic';
    else if (!g.endless && g.goal - g.dist < 200) tip = 'Exit ahead!';
    if (g.finale && g.movingTime < 4) tip = 'Final run · Follow the gold arrows';
    if (g.finale && g.goal - g.dist < 200) tip = 'Finish line ahead!';
    if (g.stopped) {
      $('#callout').hidden = true;
      flash = 0;
    }
    if (g.stopped)
      tip = g.changing
        ? ''
        : !g.seated
          ? g.nearCar
            ? stick.hidden
              ? 'Arrows to walk · E to get in'
              : 'Joystick to walk · Tap Get in'
            : 'Walk back to the car to get in'
          : touch
            ? 'Hold Gas to drive · Tap ▴ for gears'
            : '↑ Drive · ↓ Brake · R Reverse · E Get out';
    if (g.seated && g.stopped && !g.reverse && g.movingTime === 0) {
      const goal = g.roam ? 'Explore the city' : g.endless ? 'Dodge traffic' : 'Reach the exit';
      tip =
        (touch ? 'Hold Gas' : !g.roam && save.settings.arcade ? 'Hold ↑ or W' : 'Hold ↑') +
        ' · ' +
        goal;
    }
    if (g.roam && g.driver === 'out') {
      const v = g.nearby;
      if (g.flagged && v !== g.flagged) {
        const at = g.walker,
          car = g.flagged;
        const meters = Math.round(Math.hypot(at.x - car.x, at.z - car.z));
        tip =
          car.speed > 0
            ? 'Car stopping · Gold diamond'
            : 'Walk to the gold car marker · ' + meters + ' m';
      } else
        tip = v
          ? (stick.hidden ? 'E · Drive ' : 'Get in · ') + cars[v.car].name
          : g.hailTarget
            ? stick.hidden
              ? 'F · Stop a traffic car'
              : 'Tap Stop car to flag down traffic'
            : 'Walk toward traffic or a cyan marker';
    }
    if (g.roam && g.seated && !g.stopped)
      tip = g.movingTime < 4 ? 'Cyan diamonds · Parked cars you can drive' : '';
    if (g.roam && g.seated && !g.reverse && !g.stopped) {
      if (g.speedLimit === 120)
        tip =
          Math.abs(g.z) > 272
            ? 'Slow down · Turnaround ahead'
            : Highway.exit(g.z)
              ? 'City exit · 80 km/h'
              : Highway.crossover(g.z)
                ? 'Median opening · Check traffic before turning'
                : '';
      else if (Math.abs(g.x) > 300 && Highway.exit(g.z)) {
        const entering = Math.sin(g.yaw) * g.x > 0;
        tip = entering
          ? 'Release gas to stop · ' +
            (save.money < Highway.toll ? 'Free pass' : Highway.toll + ' credits')
          : 'Free exit · City 80 km/h';
      } else if (g.z > 348 && g.z < 504)
        tip = g.neighborhood + ' · ' + (Math.cos(g.yaw) > 0 ? 'Beacon Island' : 'City');
      else if (g.z > 504 && g.z < 531) tip = 'Beacon Island · Cross road ahead';
      else if (g.neighborhood === 'City Loop') tip = 'Follow the curve to turn around';
      else if (g.movingTime >= 4 && g.movingTime < 10)
        tip = 'Straight over · Cyan loop to the underpass';
    }
    if (g.seated && g.tx.pos === 'P')
      tip = touch
        ? 'Park · Hold Brake and select D or R'
        : 'Park · Hold S + 4, or Shift+4 (Brake + Drive)';
    else if (g.seated && g.tx.pos === 'N') tip = 'Neutral · Select a drive gear';
    else if (g.reverse)
      tip =
        !g.roam && g.dist <= g.reverseLimit
          ? 'End of road · Switch to Drive'
          : g.stopped
            ? touch
              ? 'Reverse · Hold Gas to back up'
              : 'Reverse · Hold ↑ to back up · R for Drive'
            : 'Reversing';
    if (g.roam) {
      const p = g.patrol;
      if (p.active) {
        const stars = '★'.repeat(p.stars) + '☆'.repeat(5 - p.stars);
        if (coach.dataset.stars !== stars) coach.dataset.stars = stars;
        const action =
          p.stopTime >= 3
            ? 'Wait for officer'
            : g.stopped
              ? (touch ? 'Get out' : 'E to exit') + ' or wait ' + Math.ceil(3 - p.stopTime) + 's'
              : 'Pull over for 3s';
        if (p.lost) tip = 'Out of sight · Stay hidden ' + Math.ceil(p.hideTime - p.lost) + 's';
        else if (g.seated) tip = 'Police · ' + p.reason + ' · ' + action;
        else {
          const point = g.walker;
          const closest = Math.min(
            ...p.units
              .filter((u) => u.officer)
              .map((u) => Math.hypot(u.officer.x - point.x, u.officer.z - point.z)),
          );
          tip =
            g.driver === 'enter' || g.driver === 'approach'
              ? 'Police · Getting in…'
              : Number.isFinite(closest)
                ? 'Police on foot · ' + Math.ceil(closest) + ' m · 25 credit fine'
                : 'Officers approaching · 25 credit fine';
        }
      } else if (g.t < p.until) tip = p.message;
      else if (g.seated && !g.reverse && g.movingTime < 4)
        tip = 'Free Roam · 80 km/h · Stop at red lights';
      if (g.seated && nav?.instruction && !p.active && g.t >= p.until) tip = nav.instruction;
      const control = g.life.trafficPolice?.nearestLead(g);
      const location = control?.officer || control;
      if (
        control &&
        !p.active &&
        g.t >= p.until &&
        g.seated &&
        !g.reverse &&
        !toll &&
        Math.hypot(location.x - g.x, location.z - g.z) < 58
      ) {
        const light = Signals.ahead(g);
        if (!nav?.instruction && (control.phase === 'arriving' || control.phase === 'walk'))
          tip = 'Traffic police arriving · Keep clear';
        if (control.phase === 'directing' && control.investigated && control.officer?.directing) {
          if (control.node && light && control.node.x === light.x && control.node.z === light.z)
            tip =
              light.color === 'green'
                ? 'Officer · Go when clear'
                : light.color === 'amber'
                  ? 'Officer · Prepare to stop'
                  : 'Officer · Stop and wait';
          else if (!nav?.instruction) tip = 'Traffic police · Keep the junction clear';
        }
      }
      const rescue = g.life.rescues.at(-1);
      if (!p.active && rescue && g.seated && Math.hypot(g.x - rescue.x, g.z - rescue.z) < 65) {
        if (rescue.phase === 'approach') tip = 'Ambulance approaching · Keep clear';
        if (rescue.phase === 'walk' || rescue.phase === 'care')
          tip = 'Paramedics on scene · Keep clear';
        if (['lift', 'carry', 'load'].includes(rescue.phase))
          tip = 'Loading stretcher · Keep clear';
        if (rescue.phase === 'transport') tip = 'Give way · Ambulance to Sunset Hospital';
        if (rescue.phase === 'unload' || rescue.phase === 'admit')
          tip = 'Hospital entrance · Keep clear';
      }
      if (!p.active && p.overLimit > 0 && !p.speedReported)
        tip = 'Slow down · Highway limit ' + g.speedLimit + ' km/h';
      if (!p.active) tip = CityLife.tip(g) || tip;
      if (toll)
        tip =
          toll.checking || toll.paid
            ? CityLife.toll(g, toll)
            : paying
              ? touch
                ? 'Tap to show pass · 60s check'
                : 'F · Show pass · 60s check'
              : 'Stop for the toll officer';
      else if (g.seated && g.stopped && g.speedLimit === 120 && !p.active && !nav?.instruction)
        tip = 'Steer while stopped · Cross at a cyan gap';
    }
    if (g.patrol?.active && toll) tip = g.patrol.reason + ' · ' + tip;
    if (g.seated && g.tx.pos === 'P' && !g.patrol?.active && !g.tollGate)
      tip = touch
        ? 'Park · Hold Brake and select D or R'
        : 'Park · Hold S + 4, or Shift+4 (Brake + Drive)';
    if (g.seated && g.tx.pos === 'N' && !g.patrol?.active && !g.tollGate)
      tip = 'Neutral · Select a drive gear';
    if (
      g.seated &&
      g.ignition &&
      g.ignition.mode !== 'Classic' &&
      !Ignition.powered(g) &&
      !g.patrol?.active &&
      !g.tollGate &&
      !g.school &&
      !g.eventRun
    ) {
      const s = g.ignition;
      tip =
        s.state === 'STARTING'
          ? 'Starting engine…'
          : s.state === 'STOPPING'
            ? 'Stopping engine…'
            : s.mode === 'Assisted' && s.engine.autoStart
              ? 'Press Gas or Start to start'
              : s.mode === 'Realistic' && s.engine.requireBrake
                ? 'Hold Brake + Start · ' + (g.tx.type === 'Manual' ? 'N' : 'P or N')
                : 'Press Start to drive';
    }
    if (g.duty && !g.tollGate) tip = Precinct.tip(g) || tip;
    coach.hidden = !tip || (!g.patrol?.active && !g.stopped && g.t < flash);
    if (tip) put('#coach', tip);
    coach.classList.toggle('passScan', !!toll?.officer?.scan && !g.settings?.reducedMotion);
    Roadside.render(g);
    if (g.patrol?.stop || (g.duty?.bay.ready && g.duty.bay.checked <= g.t)) {
      coach.hidden = true;
      hail.hidden = true;
    }
    if (g.roam && g.seated) {
      $('#beamSwitch').setAttribute('aria-pressed', !!(g.highBeam && g.headlights));
      $('#glassSwitch').setAttribute('aria-pressed', !!g.windowOpen);
    }
    GearPanel.show(g, scene === 'race');
    SignalPanel.show(g, scene === 'race');
  }
  // A temporary renderer choice never changes the saved camera or graphics settings.
  let slowFrames = 0,
    driveView = null,
    manual3D = false;
  function useMap(active) {
    driveView = active ? Object.create(view) : null;
    if (active) {
      driveView.cityMesh = null;
      driveView.last = g.t;
    } else view.last = g?.t || 0;
    slowFrames = 0;
  }
  function resume() {
    slowFrames = 0;
    hide();
    clear();
    GearPanel.configured(save.settings.transmission);
    scene = 'race';
    last = performance.now();
    acc = 0;
    hudTime = 0;
    sound.scene('race');
    host.play(true);
    if (document.hidden) pause();
  }
  // Enter a race or Free Roam. This is where a new driving session begins.
  function start(city = level, endless = false, roam = false, continueTrip = false) {
    driveView = null;
    manual3D = false;
    slowFrames = 0;
    race.classList.toggle('cruise', roam);
    level = city;
    paid = 0;
    flash = 0;
    g = roam
      ? new Cruise(save.car, event, LivingCity.read(save.settings.living))
      : new Chase(city, save.car, endless, Math.floor(Math.random() * 4294967296), event);
    g.settings = save.settings;
    applySettings();
    if (roam) {
      LivingCity.update(g);
      Trips.start(g, save, continueTrip, { persist, toast });
      Transmission.configure(g, save.settings.transmission, sound.play, toast);
      Ignition.configure(g, save.settings.vehicleRealism, sound.play, toast);
      CityWeather.tick(g);
      if (Precinct.enabled(g)) Precinct.tick(g, 0);
      plannerTab = 0;
    }
    home.hidden = true;
    race.hidden = false;
    if (roam) placeDock();
    view.reset();
    drawFailures = 0;
    heads();
    if (!g.ignition || g.ignition.mode === 'Classic') sound.play('start');
    resume();
  }
  let careerTab = 0;
  function career(tab = careerTab) {
    careerTab = tab;
    dialog('career', 'Career', Career.panel(g, tab) + btn('back', 'Back to pause', 'slant'));
  }
  // Freeze gameplay and open the pause menu.
  function pause() {
    if (scene !== 'race') return;
    checkpoint();
    stop();
    dialog(
      'pause',
      'Paused',
      '<p>' +
        (g.roam
          ? 'Free Roam · ' + g.neighborhood
          : (g.endless ? 'Endless' : routes[g.city].name) + ' · ' + format(g.points) + ' pts') +
        '</p>' +
        '<small>' +
        (g.roam
          ? 'City 80 km/h · Highways 120 km/h. Stop at tolls. Press F or tap Show pass. Lowering the window is optional. Find your latest toll receipt in City services. Stay stopped for the 60-second pass check. Cross the median at cyan gaps. Pull over for 3 seconds. Use F or tap to show your licence and vehicle papers. Wait for the officer to return.'
          : cars[g.car].power + ' · ' + cars[g.car].info) +
        '</small>' +
        btn('resume', 'Resume', 'primary', 'play') +
        (g.roam ? btn('desk', 'Police station', 'slant', 'map') : '') +
        (g.roam &&
        view.cityMesh &&
        !['Top down', 'Angled map', 'North map'].includes(g.world?.camera)
          ? btn('driveview', driveView ? 'Return to 3D' : 'Use 2D for this drive', 'slant', 'map')
          : '') +
        (!g.roam
          ? btn('daily', 'Daily challenges', 'slant', 'check') +
            btn(
              'arcade',
              save.settings.arcade ? 'Show full controls' : 'Use arcade controls',
              'slant',
              'steer',
            )
          : '') +
        (g.world ? btn('career-0', 'Career & school', 'slant', 'map') : '') +
        (g.roam
          ? btn('planner', 'City GPS', 'slant', 'map') +
            btn('city-menu', 'City services', 'slant', 'settings')
          : '') +
        btn('settings', 'Settings', 'slant', 'settings') +
        btn('audio', 'Sound', 'slant') +
        btn('retry', 'Restart', 'slant') +
        btn('back', 'Main menu', 'plain'),
      false,
    );
  }
  // Resolve a completed or lost run and update the player profile.
  function end() {
    stop();
    bank();
    if (g.finish) {
      save.best[g.city] = Math.max(save.best[g.city] || 0, g.points);
      if (save.cleared < g.city + 1) {
        save.cleared = g.city + 1;
        host.complete(save.cleared, routes.length);
      }
    } else if (g.endless) save.record = Math.max(save.record, g.points);
    persist();
    const final = g.finish && g.finale;
    const result = g.endless
      ? 'Endless chase'
      : g.finish
        ? final
          ? 'You win!'
          : 'Escaped!'
        : 'Busted!';
    const detail = g.endless
      ? 'Best ' + format(save.record) + ' pts'
      : final
        ? 'All five routes cleared · 200 bonus credits'
        : g.finish
          ? 'Next up · ' + routes[level + 1].name
          : 'Follow coins and grab green repairs.';
    const labels = [
      ['Score', format(g.points)],
      ['Credits earned', '+' + format(g.coins)],
      ['Distance', format(Math.floor(Math.max(0, g.dist))) + ' m'],
      ['Jumps', g.jumps],
    ];
    const settlement = g.finePaid
      ? '<small>' +
        format(g.finePaid) +
        ' credits applied to fines · ' +
        format(save.fineDue) +
        ' due</small>'
      : '';
    dialog(
      'result',
      result,
      (final ? '<div class="champ">Escape City Champion</div>' : '') +
        '<p>' +
        detail +
        '</p>' +
        settlement +
        (g.goalBonus ? '<div class="gold">Includes +' + g.goalBonus + ' bonus credits</div>' : '') +
        '<div class="nextGarage">' +
        carTarget() +
        '</div><div class="stats">' +
        labels.map(([k, v]) => '<div><small>' + k + '</small><b>' + v + '</b></div>').join('') +
        '</div>' +
        (g.finish
          ? final
            ? btn('retry', 'Replay final', 'primary', 'play') +
              btn('endless', 'Endless', 'slant', 'endless')
            : btn('next', 'Next city', 'primary', 'play')
          : btn('retry', 'Try again', 'primary', 'play')) +
        btn('garage', 'Garage', 'slant', 'car') +
        btn('back', 'Main menu', 'plain'),
      false,
    );
  }
  // Reuse Career contracts and Trips' atomic settlement, including in classic Free Roam.
  const dock = $('#cabDock');
  let layoutPending = false;
  function placeDock() {
    if (layoutPending || !g?.roam) return;
    layoutPending = true;
    requestAnimationFrame(() => {
      layoutPending = false;
      if (!g?.roam || race.hidden) return;
      const blocked = all(
        '#race button,#race input,#progress,#heat,#speed,#roadside,#slider,#carTools,#ranges,#stick,#rim,#coach,#callout,#rules,#driveTools,#signalBar',
      )
        .filter((b) => !dock.contains(b))
        .map((b) => b.getBoundingClientRect())
        .filter((b) => b.width && b.height);
      const map = $('#routeMap').getBoundingClientRect();
      dock.style.visibility = 'hidden';
      for (const dir of ['row', 'column']) {
        dock.style.flexDirection = dir;
        const w = dock.offsetWidth,
          h = dock.offsetHeight;
        const edges = (min, key) =>
          [
            ...new Set([min, ...blocked.map((b) => Math.ceil(b[key]) + 4).filter((v) => v > min)]),
          ].sort((a, b) => a - b);
        const xs = edges(Math.max(8, map.left), 'right');
        for (const y of edges(Math.max(8, map.top), 'bottom')) {
          if (y + h > innerHeight - 5) break;
          for (const x of xs) {
            if (x + w > innerWidth - 5) break;
            if (
              blocked.some(
                (b) =>
                  x < b.right + 4 && x + w > b.left - 4 && y < b.bottom + 4 && y + h > b.top - 4,
              )
            )
              continue;
            Object.assign(dock.style, { left: x + 'px', top: y + 'px', visibility: 'visible' });
            return;
          }
        }
      }
    });
  }
  addEventListener('resize', placeDock);
  new MutationObserver((records) => {
    if (
      records.some(
        (r) =>
          (r.attributeName === 'hidden' || r.target === race || r.target.id === 'gear') &&
          !dock.contains(r.target) &&
          r.oldValue !== r.target.getAttribute(r.attributeName),
      )
    )
      placeDock();
  }).observe(race, {
    attributes: true,
    attributeOldValue: true,
    subtree: true,
    attributeFilter: ['hidden', 'class'],
  });
  function cabStatus() {
    const c = save.world?.career,
      t = g.trip;
    const ready = c?.online && !t.id && !g.school && !g.eventRun;
    put(
      '#cab',
      ready
        ? 'Taxi Mode · New'
        : t.job?.rule === 'ride'
          ? 'Taxi Mode · Trip'
          : c?.online
            ? 'Taxi Mode · On'
            : 'Taxi Mode',
    );
    $('#cab').classList.toggle('online', !!c?.online);
  }
  function taxi(cmd) {
    if (!g?.roam || !['race', 'taxi'].includes(scene)) return;
    if (scene === 'race') {
      if (cmd) return;
      stop();
      checkpoint();
    }
    const t = g.trip,
      free = !t.id && !g.school && !g.eventRun;
    if (cmd === 'toggle' || (cmd === 'reject' && free && save.world?.career?.online)) {
      const error = Career.transact(save, cmd === 'toggle' ? 'online' : 'reject');
      if (error) toast(error);
    }
    const c = save.world?.career || {},
      lastRide = c.trips?.[0];
    const day = Math.floor(Date.now() / 86400000);
    const daily =
      c.taxiDay?.day === day
        ? c.taxiDay.total
        : (c.trips || []).reduce(
            (v, r) => v + (Math.floor(r.at / 86400000) === day ? r.fare : 0),
            0,
          );
    let html =
      '<div class="careerStrip"><b>Today · ' +
      daily +
      ' cr</b><span>' +
      (c.rides ? '★ ' + (c.stars / c.rides).toFixed(1) + ' / 5' : 'No ratings yet') +
      '</span></div>' +
      btn('cab-toggle', c.online ? 'Go offline' : 'Go online', 'slant');
    if (!free) {
      html +=
        t.job?.rule === 'ride'
          ? '<p>' +
            t.job.name +
            ' · ' +
            (t.stage ? 'Drop off' : 'Pick up') +
            ' at ' +
            t.goal.name +
            '</p><small>Going offline stops new requests. Your ride continues.</small>'
          : '<p>Finish or clear your current activity to take a ride.</p>';
    } else if (c.online) {
      const j = Career.contracts.find((j) => j.id === 'ride' + (c.request || 0)),
        o = Career.offer(g, j);
      if (cmd === 'accept' && g.seated) {
        Trips.select(g, j.id);
        resume();
        heads();
        return;
      }
      html +=
        '<section class="rideOffer"><header><strong>' +
        j.name +
        '</strong><b>Est. ' +
        o.pay +
        ' cr</b></header>' +
        '<div><small>Pickup · ' +
        o.pickup +
        ' m · within 90 s</small>' +
        Career.place(j.from).name +
        '</div>' +
        '<div><small>Drop-off · ' +
        o.meters +
        ' m · target ' +
        j.limit +
        ' s</small>' +
        Career.place(j.to).name +
        '</div>' +
        '<footer>Safe driving +3 cr &nbsp; · &nbsp; On time +2 cr</footer></section>' +
        '<div class="rideActions">' +
        (g.seated ? btn('cab-accept', 'Accept') : '<small>Enter a vehicle to accept.</small>') +
        btn('cab-reject', 'Reject', 'slant') +
        '</div>';
    } else html += '<small>Go online to receive ride requests.</small>';
    if (lastRide)
      html +=
        '<small>Last passenger · ★ ' + lastRide.rating + '/5 · +' + lastRide.fare + ' cr</small>';
    cabStatus();
    dialog('taxi', 'Taxi Mode', html + btn('back', 'Back to drive', 'plain'));
  }
  // Google H5 is opt-in via a verified publisher ID in the standalone page.
  const localTest = ['localhost', '127.0.0.1'].includes(location.hostname);
  const portalApproved = $('meta[name="crazygames-rewarded"]')?.content === 'enabled';
  const publisher = $('meta[name="h5-publisher"]')?.content;
  let googleReady = false,
    unavailableUntil = 0,
    busy = false;
  function provider() {
    if (!navigator.onLine || Date.now() < unavailableUntil) return;
    const sdk = host.rewardSDK;
    if (host.portal) {
      if (
        ((portalApproved && sdk?.environment === 'crazygames') ||
          (localTest && sdk?.environment === 'local')) &&
        sdk.ad?.requestAd
      )
        return sdk.ad;
    } else if (googleReady) return 'google';
  }
  function quota() {
    const day = Math.floor(Date.now() / 86400000),
      r = save.videoCredits;
    return {
      day,
      count:
        !r || r.day < day
          ? 0
          : r.day === day && Number.isInteger(r.count) && r.count >= 0
            ? r.count
            : 5,
    };
  }
  function refreshEarn() {
    if (!save) return;
    const available = !!provider(),
      left = 5 - quota().count;
    for (const b of all('.earn')) {
      b.hidden = !available && (host.portal || dock.contains(b));
      b.disabled = !available || busy || left <= 0;
      if (!available) {
        b.textContent = 'Watch & Earn · Unavailable';
        b.title = 'No rewarded videos available';
        continue;
      }
      b.textContent = left <= 0 ? 'Daily limit' : 'Watch & Earn +10';
      b.title = '10 credits · ' + left + ' left today';
    }
    placeDock();
  }
  addEventListener('online', () => {
    loadAds();
    refreshEarn();
  });
  addEventListener('offline', refreshEarn);
  let loadingAds = false;
  function loadAds() {
    if (
      host.portal ||
      loadingAds ||
      googleReady ||
      !/^ca-pub-\d{16}$/.test(publisher) ||
      !navigator.onLine
    )
      return;
    loadingAds = true;
    const ad = document.createElement('script');
    ad.async = true;
    ad.crossOrigin = 'anonymous';
    ad.dataset.adClient = publisher;
    if (localTest || location.hostname !== 'escape-city-drift.vercel.app')
      ad.dataset.adbreakTest = 'on';
    window.adsbygoogle = window.adsbygoogle || [];
    ad.onerror = () => {
      loadingAds = false;
      ad.remove();
    };
    window.adsbygoogle.push({
      preloadAdBreaks: 'on',
      onReady() {
        googleReady = true;
        refreshEarn();
      },
    });
    ad.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + publisher;
    document.head.append(ad);
  }
  loadAds();
  function watchVideo() {
    const api = provider(),
      driving = scene === 'race' && g?.roam;
    if (!api || busy || quota().count >= 5 || (!driving && scene !== 'home')) return;
    busy = true;
    if (driving) checkpoint();
    stop();
    scene = 'reward';
    audio();
    race.inert = home.inert = true;
    refreshEarn();
    let closed = false,
      started = false,
      seen = false,
      shown = false;
    let timeout = setTimeout(() => finish(false), 15000);
    function begin() {
      if (closed || started) return;
      started = true;
      clearTimeout(timeout);
      timeout = setTimeout(() => finish(false), 180000);
    }
    function finish(ok) {
      if (closed) return;
      closed = true;
      clearTimeout(timeout);
      let msg = 'Video unavailable · No credits added';
      const { day, count } = quota();
      if (ok && started && count < 5 && Number.isSafeInteger(save.money + 10)) {
        const next = { ...save, money: save.money + 10, videoCredits: { day, count: count + 1 } };
        if (host.commitWorld(next)) {
          Object.assign(save, next);
          msg = '+10 credits · ' + (count + 1) + '/5 today';
        } else msg = 'Could not save reward · Reload your latest save';
      } else {
        unavailableUntil = Date.now() + 60000;
        setTimeout(refreshEarn, 60100);
      }
      busy = false;
      if (driving) {
        resume();
        heads();
      } else menu();
      audio();
      refreshEarn();
      toast(msg);
    }
    try {
      if (api === 'google') {
        window.adsbygoogle.push({
          type: 'reward',
          name: 'wallet',
          beforeReward: (show) => {
            if (!closed && !shown) {
              shown = true;
              show();
            }
          },
          beforeAd: () => {
            if (shown) begin();
          },
          adViewed: () => {
            seen = started;
          },
          adDismissed: () => {
            seen = false;
            shown = false;
          },
          adBreakDone: (r) => finish(shown && seen && r?.breakStatus === 'viewed'),
        });
      } else
        api
          .requestAd('rewarded', {
            adStarted: begin,
            adFinished: () => finish(true),
            adError: () => finish(false),
          })
          ?.catch?.(() => finish(false));
    } catch {
      finish(false);
    }
  }

  // Central input dispatcher: the HTML data-go buttons arrive here as commands.
  function action(cmd) {
    if (cmd.startsWith('staff-')) {
      staff(cmd.slice(6));
      return;
    }
    if (visit && scene === 'service') {
      if (cmd === 'back' || cmd === 'resume') {
        visit = null;
        resume();
        heads();
      }
      return;
    }
    if (scene === 'reward') return;
    if (cmd === 'earn') {
      watchVideo();
      return;
    }
    if (cmd === 'cab' || cmd.startsWith('cab-')) {
      taxi(cmd.slice(4));
      return;
    }
    if (scene === 'taxi' && cmd === 'back') {
      resume();
      return;
    }
    if (!save) return;
    if (pump && scene === 'service' && !['dispense', 'stopfill'].includes(cmd)) {
      if (cmd === 'back' || cmd === 'resume') finishPump();
      return;
    }
    unlock();
    const [name, arg] = cmd.split('-'),
      i = Number(arg);
    if (
      scene === 'race' &&
      ![
        'present',
        'left',
        'right',
        'power',
        'brake',
        'gas',
        'gear',
        'door',
        'hail',
        'pause',
        'audio',
        'fullscreen',
        'planner',
        'service',
        'controls',
        'signal',
        'horn',
        'lights',
        'beam',
        'window',
        'aid',
        'vehicle',
      ].includes(name)
    )
      return;
    if (
      !['gear', 'signal', 'aid', 'left', 'right', 'power', 'start', 'retry', 'vehicle'].includes(
        name,
      )
    )
      sound.play('click');
    switch (name) {
      case 'daily':
        if (scene === 'home' || scene === 'pause') goalsPanel(scene === 'pause');
        break;
      case 'arcade':
        if (scene === 'settings' || scene === 'pause') {
          save.settings.arcade = !save.settings.arcade;
          race.classList.toggle('arcade', save.settings.arcade);
          persist();
          if (scene === 'settings') preferences(false);
          else {
            scene = 'race';
            pause();
          }
        }
        break;
      case 'city':
        if (g?.roam && (scene === 'pause' || scene === 'city')) {
          const page = CityLife.command(g, arg, save, btn);
          dialog('city', page?.title || 'City services', page?.html || CityLife.menu(g, save, btn));
          if (page?.room) CityLife.room(page.room);
        }
        break;
      case 'audio':
        if (host.muted) return toast('Muted by CrazyGames');
        save.mute = !save.mute;
        audio();
        persist();
        break;
      case 'fullscreen':
        try {
          const res = document.fullscreenElement
            ? document.exitFullscreen()
            : document.documentElement.requestFullscreen();
          res?.catch(() => toast('Full screen unavailable'));
        } catch {
          toast('Full screen unavailable');
        }
        break;
      case 'back':
        if (scene === 'realism') {
          preferences(false);
          panel.scrollTop = settingsScroll;
          break;
        }
        if (
          scene === 'desk' ||
          scene === 'racegoals' ||
          scene === 'city' ||
          scene === 'career' ||
          (scene === 'settings' && settingsReturn === 'pause') ||
          (scene === 'planner' && plannerReturn === 'pause')
        ) {
          scene = 'race';
          pause();
        } else if (scene === 'service' || scene === 'planner') resume();
        else menu();
        break;
      case 'dealer':
      case 'collect':
        if (scene === 'service' && g.world && Trips.hud(g).service === 'garage') {
          const result =
            name === 'collect'
              ? Fleet.collect(g, i)
                ? null
                : 'Make space around your vehicle'
              : Career.transact(save, arg);
          if (result) toast(result);
          else {
            serviceMenu();
            heads();
          }
        }
        break;
      case 'part':
        if (scene === 'service') {
          const scroll = panel.scrollTop;
          if (Drive.buy(g, i)) {
            Transmission.configure(g, save.settings.transmission, sound.play, toast);
            serviceMenu();
            panel.scrollTop = scroll;
          } else toast('Unable to buy part · Check credits and storage');
        }
        break;
      case 'aid':
        if (arg === 'up' || arg === 'down') Transmission.select(g, arg === 'up' ? '+' : '-');
        else if (g.tx.pos === 'D' || g.tx.pos === 'M') Drive.command(g, arg);
        heads();
        break;
      case 'career':
        if (g?.world) career(i);
        break;
      case 'account': {
        const error = Career.transact(save, arg);
        if (error) toast(error);
        else {
          const scroll = panel.scrollTop;
          career();
          panel.scrollTop = scroll;
        }
        break;
      }
      case 'contract': {
        const job = Career.contracts.find((j) => j.id === arg),
          reason = Career.requirement(g, job);
        if (reason) return toast(reason);
        Trips.select(g, arg);
        resume();
        heads();
        break;
      }
      case 'lotgps':
        Trips.select(g, Holdings.lots[i].place);
        resume();
        heads();
        break;
      case 'challenge':
        if (!Challenge.start(g, i)) return toast('Choose Normal or Realistic driving in Settings');
        resume();
        heads();
        break;
      case 'practice':
        g.exam = !g.exam;
        career();
        break;
      case 'lesson':
        if (!School.start(g, i)) return toast('Stop in the driver’s seat to begin');
        resume();
        heads();
        break;
      case 'world':
        if (
          arg === 'toggle' &&
          save.world?.enabled &&
          (save.trip?.north ||
            (g?.onFoot && g.walker.z > 608) ||
            North.stops.some((p) => p.id === save.trip?.id))
        )
          return toast('Return south of North Beacon and clear the route first');
        if (
          arg === 'toggle' &&
          save.world?.enabled &&
          Career.contracts.some((j) => j.id === save.trip?.id)
        )
          return toast('Finish your contract or cancel it in GPS before disabling Open World');
        if (!OpenWorld.change(save, arg)) return toast('Storage unavailable or incompatible save');
        if (arg === 'gears') {
          save.settings.transmission.worldOnly = true;
          save.settings.transmission.type = save.world.gears === 'Manual' ? 'Manual' : 'Automatic';
          persist();
        }
        applySettings();
        preferences(false);
        break;
      case 'tx':
        Transmission.edit(save.settings, arg);
        if ((arg === 'type' || arg === 'reset') && save.world?.version === 1)
          save.world.gears = save.settings.transmission.type === 'Manual' ? 'Manual' : 'Auto';
        updatePreferences('tx');
        break;
      case 'lamps':
        CityIndicators.edit(save.settings, arg);
        updatePreferences('lamps');
        break;
      case 'rim':
        CityWheel.change(save.settings, arg);
        updatePreferences('rim');
        break;
      case 'time':
      case 'rain':
      case 'fuel':
      case 'hand':
      case 'size':
      case 'sensitivity':
      case 'slider':
      case 'resetcontrols':
        updatePreferences(name);
        if (g?.roam && !g.world && name === 'time')
          g.headlights = save.settings.timeOfDay === 'night';
        break;
      case 'controls':
        if (g?.roam && g.seated) {
          foldTools(controlPanel.hidden);
          heads();
        }
        break;
      case 'horn':
        if (g?.roam && g.seated) {
          g.hornAt = g.t;
          sound.play('horn', { bodyType: g.bodyType });
        }
        break;
      case 'beam':
        if (g?.roam && g.seated) {
          CityLife.command(g, 'beam');
          toast(g.highBeam ? 'High beams' : 'Low beams');
        }
        break;
      case 'window':
        if (g?.roam && g.seated) {
          CityLife.command(g, 'window');
          toast(g.windowOpen ? 'Window opening' : 'Window closing');
        }
        break;
      case 'lights':
        if (g?.roam && g.seated) {
          g.headlights = !g.headlights;
          heads();
        }
        break;
      case 'signal':
        if (scene === 'race' && g.seated) {
          CityIndicators.press(g, arg === 'l' ? -1 : arg === 'r' ? 1 : 2, 'click');
          CityIndicators.release(g, 'click');
          heads();
        }
        break;
      case 'planner':
        planner();
        break;
      case 'tab':
        planner(i);
        break;
      case 'destination':
      case 'clearroute':
        if (scene === 'planner' && g?.roam) {
          resume();
          Trips.select(g, arg || null);
          heads();
        }
        break;
      case 'order':
        order(arg);
        break;
      case 'dispense':
        if (scene === 'service' && pump && !pump.started && pump.amount > 0 && !Fuel.ready(g)) {
          Object.assign(pump, { started: true, sent: 0, last: performance.now() });
          dialog(
            'service',
            'Refuelling',
            '<progress id="pumpBar" max="' +
              pump.amount +
              '" value="0"></progress><p id="meter"></p>' +
              btn('stopfill', 'Stop and pay', 'slant'),
            false,
          );
        }
        break;
      case 'stopfill':
        finishPump();
        break;
      case 'pumpreserve':
        if (
          scene === 'service' &&
          g?.roam &&
          !pump &&
          Trips.hud(g).service === 'fuel' &&
          Fuel.stranded(g)
        ) {
          const ok = Fuel.deliver(g, 0, true);
          resume();
          heads();
          toast(ok ? 'Emergency reserve · 20%' : 'Could not save fuel · Try again');
        }
        break;
      case 'freefill':
        if (scene === 'service' && g?.roam && !pump) {
          const ok = Fuel.deliver(g, 0, false, true);
          resume();
          heads();
          toast(ok ? 'Full tank · No credits charged' : 'Unable to fill · Check pump and save');
        }
        break;
      case 'helpfuel':
        if (scene === 'service' && g?.roam && Trips.hud(g).service === 'recover') {
          resume();
          if (arg === 'cancel') {
            g.aidCall = null;
            toast('Roadside call cancelled');
          } else if (arg === 'now') {
            g.aidCall = null;
            if (!Trips.service(g, 'recover')) toast('Could not save fuel · Try again');
          } else Fuel.call(g, arg);
          heads();
        }
        break;
      case 'service':
        serviceMenu();
        break;
      case 'repair':
      case 'paint':
      case 'switchcar':
      case 'refuel':
        if (scene === 'service' && g?.roam) {
          const scroll = panel.scrollTop;
          if (Trips.service(g, name === 'switchcar' ? 'car' : name, i)) {
            serviceMenu();
            panel.scrollTop = scroll;
            heads();
          }
        }
        break;
      case 'policemod':
        if (scene === 'settings') {
          if (settingsReturn === 'pause' && g?.patrol?.active)
            return toast('Finish the pursuit before changing police mode');
          save.settings.policeMode = !save.settings.policeMode;
          if (settingsReturn === 'pause' && g?.roam) {
            g.settings.policeMode = save.settings.policeMode;
            Precinct.tick(g, 0);
          }
          persist();
          preferences(false);
        }
        break;
      case 'desk':
      case 'paydesk':
        if (g?.roam && ['pause', 'city', 'desk'].includes(scene)) {
          if (name === 'paydesk' && scene === 'desk')
            toast(Precinct.pay(save) ? 'Payment recorded' : 'Payment unavailable');
          dialog('desk', 'Police station', Precinct.desk(save, g, btn));
        }
        break;
      case 'settings':
        preferences();
        break;
      case 'realism':
        if (scene === 'settings') {
          settingsScroll = panel.scrollTop;
          realTab = '';
          realMenu(true);
        }
        break;
      case 'rg':
        if (scene === 'realism') {
          realTab = realTab === arg ? '' : arg;
          realMenu();
          panel.querySelector('[data-go="rg-' + arg + '"]')?.scrollIntoView({ block: 'nearest' });
        }
        break;
      case 'rs':
        if (scene === 'realism') {
          VehicleRealism.edit(save.settings.vehicleRealism, arg);
          if (g?.roam) {
            g.mirrorsOff = false;
            g.sensorMode = 0;
            Ignition.configure(g, save.settings.vehicleRealism, sound.play, toast);
          }
          persist();
          realMenu();
        }
        break;
      case 'vehicle':
        if (scene === 'race') {
          VehicleRealism.act(g, arg, toast, persist);
          heads();
        }
        break;
      case 'lr':
        if (scene === 'settings') {
          if (!LivingCity.edit(save.settings, arg)) return toast('Incompatible visual preferences');
          applySettings();
          persist();
          preferences(false);
        }
        break;
      case 'quality': {
        const choices = ['auto', 'low', 'medium', 'high'];
        save.settings.quality =
          choices[(choices.indexOf(save.settings.quality) + 1) % choices.length];
        applySettings();
        persist();
        preferences(false);
        break;
      }
      case 'effects':
        save.settings.effects = !save.settings.effects;
        applySettings();
        persist();
        preferences(false);
        break;
      case 'motion':
        save.settings.reducedMotion = !save.settings.reducedMotion;
        applySettings();
        persist();
        preferences(false);
        break;
      case 'help':
        help();
        break;
      case 'garage':
        if (g) {
          bank();
          level = Math.min(routes.length - 1, save.cleared);
          g = null;
        }
        select = save.car;
        garage();
        break;
      case 'model':
        select = i;
        garage();
        break;
      case 'choose':
        if (!save.owned.includes(select)) {
          const n = cars[select].cost;
          if (save.money < n) return toast('Earn ' + (n - save.money) + ' more credits to unlock');
          save.money -= n;
          save.owned.push(select);
          sound.play('buy');
        }
        save.car = select;
        persist();
        menu();
        toast(cars[select].name + ' ready');
        break;
      case 'cities':
        cities();
        break;
      case 'route':
        if (i <= save.cleared) start(i);
        break;
      case 'roam':
        chooseDrive();
        break;
      case 'fresh':
        start(level, false, true);
        break;
      case 'continue':
        start(level, false, true, true);
        break;
      case 'start':
        start();
        break;
      case 'retry':
        bank();
        start(level, g.endless, g.roam);
        break;
      case 'next':
        start(level + 1);
        break;
      case 'endless':
        start(0, true);
        break;
      case 'pause':
        pause();
        break;
      case 'driveview':
        if (scene === 'pause' && g?.roam) {
          manual3D = !!driveView;
          useMap(!driveView);
          resume();
        }
        break;
      case 'resume':
        resume();
        break;
      case 'left':
      case 'right':
        if (scene === 'race') g.turn(name === 'left' ? -1 : 1);
        break;
      case 'gear':
        if (scene === 'race' && g.seated) {
          Transmission.select(g, g.tx.pos === 'R' ? (g.tx.type === 'Manual' ? 'M' : 'D') : 'R');
          heads();
        }
        break;
      case 'present':
        if (scene === 'race') {
          if (g?.patrol?.stop) Roadside.hand(g);
          else Precinct.present(g);
          heads();
        }
        break;
      case 'hail':
        if (scene === 'race' && g.roam && g.seated) {
          const a = g.tollGate;
          if (a?.checking && a.wait < 10 && !g.windowOpen && g.stopped) {
            CityLife.command(g, 'window');
            heads();
          } else if (g.payToll()) heads();
        } else if (scene === 'race' && g.roam && g.driver === 'out') {
          if (!g.hail()) toast('Move closer to traffic');
          heads();
        }
        break;
      case 'door':
        if (scene === 'race') {
          const changed = g.roam && !g.seated && g.nearby !== g;
          if (g.toggleDriver()) {
            if (changed || g.blinker) CityIndicators.clear(g);
            Transmission.exit(g);
            clear();
            heads();
          }
        }
        break;
      case 'gas':
      case 'brake':
        if (scene === 'race' && g.seated) {
          pedal(name, 'tap');
          setTimeout(() => release('tap'), 150);
        }
        break;
      case 'power':
        if (scene === 'race') g.activate();
        break;
    }
  }
  function updatePedals() {
    if (!g) return;
    const active = [...pedals.values()];
    for (const name of ['gas', 'brake'])
      $('#' + name).classList.toggle('held', active.includes(name));
    g.handbrake = g.seated && active.includes('drift');
    g.stopping = g.seated && active.includes('brake');
    g.rawGas = g.seated && active.includes('gas');
    g.gas = g.rawGas && !g.stopping;
  }
  function pedal(name, id) {
    if (!g.seated) return;
    pedals.set(id, name);
    updatePedals();
  }
  // Explicit one-handed laptop Park → Drive action. Use the normal pedal
  // input and transmission interlock, never modify gear or vehicle speed directly.
  function parkedDrive(vehicle) {
    if (scene !== 'race' || vehicle !== g || !g.seated || g.over || g.air || g.tx.pos !== 'P')
      return false;
    if (!g.stopped) {
      toast('Stop the vehicle before selecting Drive');
      return false;
    }
    if (g.rawGas || g.gas) {
      toast('Release Gas before selecting Drive');
      return false;
    }
    if (g.stopping) return Transmission.select(g, 'D');
    const id = Symbol('park-drive-brake');
    pedal('brake', id);
    let selected = false;
    try {
      selected = Transmission.select(g, 'D');
      return selected;
    } finally {
      if (selected)
        setTimeout(() => {
          if (g === vehicle && pedals.has(id)) release(id);
        }, 150);
      else release(id);
    }
  }
  GearPanel.setParkDrive(parkedDrive);
  function press(dir, id) {
    if (scene !== 'race' || !g.seated || holds.has(id)) return;
    // A fresh touch or key in the opposite direction overrides an old hold.
    for (const [key, held] of holds) if (held !== dir) release(key);
    holds.set(id, dir);
    if (g.roam) {
      g.wheel = dir;
      g.steerTime = 0;
    } else if (g.stopped) {
      g.turn(dir);
      turnAt = g.t + 0.35;
    } else {
      g.wheel = dir;
      g.target = g.lane;
      g.slide = 0.23;
    }
    $('[data-go=' + (dir === -1 ? 'left' : 'right') + ']').classList.add('held');
  }
  function release(id) {
    CityWheel.release(id);
    if (walkKeys.delete(id)) updateWalk();
    if (id === stickId) resetStick();
    if (id === sliderId) {
      sliderId = null;
      slideTo(0);
    }
    if (pedals.delete(id)) updatePedals();
    const dir = holds.get(id);
    holds.delete(id);
    if (dir && g) g.wheel = holds.size ? [...holds.values()].pop() : 0;
    if (dir && ![...holds.values()].includes(dir))
      $('[data-go=' + (dir === -1 ? 'left' : 'right') + ']').classList.remove('held');
  }
  function capture(el, id) {
    try {
      el.setPointerCapture?.(id);
    } catch {
      /* The document still receives releases. */
    }
  }
  // Secondary touches need not synthesize a click in Android WebView.
  const instant = new Set([
    'gear',
    'controls',
    'horn',
    'lights',
    'signal-l',
    'signal-r',
    'signal-h',
    'aid-up',
    'aid-down',
    'aid-cruise',
  ]);
  document.addEventListener('pointerdown', (e) => {
    unlock();
    const b = e.target.closest('[data-go]');
    if (e.pointerType === 'touch') document.body.classList.add('touch');
    if (scene !== 'race' || e.button !== 0) return;
    if (b?.dataset.go.startsWith('vehicle-')) {
      if (VehicleRealism.pointer(e, b)) action(b.dataset.go);
      return;
    }
    if (b && SignalPanel.start(e, b, g)) return;
    if (GearPanel.down(e, g)) return;
    if (save.settings.useWheel && g.seated && CityWheel.down(e, save.settings.rim)) return;
    if (slider.contains(e.target) && g.seated) {
      e.preventDefault();
      if (sliderId === null) {
        sliderId = e.pointerId;
        capture(slider, sliderId);
        moveSlider(e);
      }
      return;
    }
    if (stick.contains(e.target) && g.driver === 'out') {
      e.preventDefault();
      if (stickId === null) {
        stickId = e.pointerId;
        capture(stick, stickId);
        moveStick(e);
      }
      return;
    }
    if (b) {
      if (instant.has(b.dataset.go) && !b.disabled) {
        capture(b, e.pointerId);
        e.preventDefault();
        action(b.dataset.go);
        return;
      }
      if (['left', 'right', 'power', 'gas', 'brake'].includes(b.dataset.go)) {
        capture(b, e.pointerId);
        e.preventDefault();
        if (b.classList.contains('pedal')) pedal(b.dataset.go, e.pointerId);
        else if (b.dataset.go === 'power') {
          if (Drive.advanced(g)) pedal('drift', e.pointerId);
          else g.activate();
        } else press(b.dataset.go === 'left' ? -1 : 1, e.pointerId);
      }
    } else if (e.target === road && g.seated) {
      capture(road, e.pointerId);
      swipe = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
    }
  });
  document.addEventListener('pointermove', (e) => {
    if (scene !== 'race') return;
    if (e.pointerType === 'mouse' && e.buttons === 0) {
      GearPanel.cancelPointer(e.pointerId, g);
      release(e.pointerId);
      swipe = null;
      return;
    }
    if (GearPanel.move(e)) return;
    if (save.settings.useWheel && CityWheel.move(e, save.settings.rim)) return;
    if (e.pointerId === sliderId) {
      moveSlider(e);
      return;
    }
    if (e.pointerId === stickId) {
      moveStick(e);
      return;
    }
    if (!swipe || e.pointerId !== swipe.id) return;
    const step = Math.max(25, Math.min(50, innerWidth * 0.079));
    const delta = e.clientX - swipe.x;
    if (Math.abs(delta) >= step) {
      const dir = Math.sign(delta);
      const moves = Math.min(3, Math.floor(Math.abs(delta) / step));
      for (let i = 0; i < moves; i++) g.turn(dir);
      swipe.x = e.clientX;
      swipe.moved = true;
    }
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    document.addEventListener(type, (e) => {
      if (VehicleRealism.end(e.pointerId) || SignalPanel.end(e, g)) return;
      if (scene === 'race' && GearPanel.end(e, g)) return;
      release(e.pointerId);
      if (swipe?.id === e.pointerId) {
        if (!swipe.moved && type === 'pointerup' && scene === 'race')
          g.turn(e.clientX < innerWidth / 2 ? -1 : 1);
        swipe = null;
      }
    });
  }
  document.addEventListener('click', (e) => {
    if (scene === 'race' && e.target.closest('#gear,#ranges')) {
      if (!e.detail) {
        const k = e.target.closest('[data-range]')?.dataset.range;
        if (e.target.closest('#gear')) GearPanel.toggle(g);
        else if (k) {
          const b = e.target.closest('[data-range]');
          GearPanel.activate(g, k, b?.getAttribute('data-brake-assist') === 'true');
          heads();
        }
      }
      return;
    }
    const b = e.target.closest('button[data-go]');
    if (!b || b.disabled) return;
    if (e.detail > 0 && (instant.has(b.dataset.go) || b.dataset.go.startsWith('vehicle-'))) return;
    if (
      window.PointerEvent &&
      e.detail > 0 &&
      ['left', 'right', 'power', 'gas', 'brake'].includes(b.dataset.go)
    )
      return;
    action(b.dataset.go);
  });
  document.addEventListener('keydown', (e) => {
    if (scene === 'reward' || !save || e.ctrlKey || e.metaKey || e.altKey) return;
    if (!e.repeat && !/^(Shift|Control|Alt|Meta)/.test(e.code)) unlock();
    const k = e.code;
    if (scene === 'race' && (g?.patrol?.stop || g?.duty?.bay.ready) && k === 'KeyF') {
      e.preventDefault();
      if (!e.repeat) action('present');
      return;
    }
    if (
      scene === 'race' &&
      g.seated &&
      (k === 'KeyQ' || k === 'KeyX' || k === 'Key' + g.lamps.o.key)
    ) {
      e.preventDefault();
      if (!e.repeat) {
        CityIndicators.press(g, k === 'KeyQ' ? -1 : k === 'KeyX' ? 1 : 2, k);
        SignalPanel.show(g, true);
      }
      return;
    }
    if (scene === 'race' && g.seated && GearPanel.key(e, g)) return;
    if (scene === 'race' && g.roam) {
      const cmd = VehicleRealism.key(g, e);
      if (cmd) {
        e.preventDefault();
        if (!e.repeat) action(cmd);
        return;
      }
    }
    if (scene === 'race' && g.roam) {
      const key = {
        KeyV: 'aid-cruise',
        KeyZ: 'aid-down',
        KeyC: 'aid-up',
        KeyG: 'planner',
        KeyH: 'horn',
        KeyL: 'lights',
        KeyJ: 'beam',
        KeyU: 'window',
      }[k];
      if (key) {
        e.preventDefault();
        if (!e.repeat) action(key);
        return;
      }
    }
    if (scene === 'race' && !g.seated && walkCodes.includes(k)) {
      e.preventDefault();
      if (g.driver === 'out') {
        walkKeys.add(k);
        updateWalk();
      }
      return;
    }
    if (scene === 'race' && g.roam && (g.driver === 'out' || g.seated) && k === 'KeyF') {
      e.preventDefault();
      if (!e.repeat) action('hail');
      return;
    }
    if (scene === 'race' && k === 'KeyR') {
      e.preventDefault();
      if (!e.repeat) action('gear');
      return;
    }
    if (scene === 'race' && ['ArrowDown', 'KeyS', 'ArrowUp', 'KeyW', 'KeyE'].includes(k)) {
      e.preventDefault();
      if (e.repeat) return;
      if (k === 'KeyE') action('door');
      else pedal(k === 'ArrowUp' || k === 'KeyW' ? 'gas' : 'brake', k);
      return;
    }
    if (scene === 'race' && ['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD', 'Space'].includes(k)) {
      e.preventDefault();
      if (e.repeat) return;
      if (k === 'Space') {
        if (Drive.advanced(g)) pedal('drift', k);
        else g.activate();
      } else press(['ArrowLeft', 'KeyA'].includes(k) ? -1 : 1, k);
      return;
    }
    if (e.repeat) return;
    if (k === 'Escape' || k === 'KeyP') {
      e.preventDefault();
      if (scene === 'race') pause();
      else if (scene === 'pause') resume();
      else if (
        [
          'taxi',
          'desk',
          'settings',
          'realism',
          'planner',
          'service',
          'drive',
          'career',
          'city',
          'racegoals',
        ].includes(scene)
      )
        action('back');
      else if (scene !== 'home') menu();
    } else if (k === 'KeyM') action('audio');
    else if (k === 'KeyF' && !host.portal && document.fullscreenEnabled) action('fullscreen');
    else if ((k === 'Enter' || k === 'Space') && scene === 'home' && !e.target.closest('button')) {
      e.preventDefault();
      start();
    }
  });
  document.addEventListener('keyup', (e) => {
    CityIndicators.release(g, e.code);
    release(e.code);
  });
  addEventListener('blur', pause);
  addEventListener('resize', () => {
    if (innerWidth > innerHeight !== view.w > view.h) pause();
    // Browser chrome can resize the viewport mid-touch. Pointer capture and
    // release events still own each input; only orientation changes pause.
    view.resize();
  });
  road.addEventListener('contextlost', (e) => {
    e.preventDefault();
    pause();
  });
  road.addEventListener('contextrestored', () => {
    view.resize();
    view.reset();
  });
  addEventListener('hostaudio', audio);
  addEventListener('pagehide', () => {
    if (pump) finishPump();
    pause();
    if (save) bank();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (pump) finishPump();
      pause();
      if (save) bank();
    }
  });
  document.addEventListener('fullscreenchange', () => {
    $('[data-go=fullscreen]').innerHTML = icon(document.fullscreenElement ? 'shrink' : 'expand');
  });
  // Main animation frame: update time, advance simulation and draw the result.
  function frame(time) {
    // Keep the next frame scheduled even when an optional effect fails.
    requestAnimationFrame(frame);
    if (visit) visitFrame(time);
    if (pump) pumpFrame(time);
    if (scene === 'race') {
      const dt = Math.max(0, Math.min(0.25, (time - last) / 1000));
      last = time;
      if (save.settings.useWheel) CityWheel.tick(g, save.settings.rim, dt);
      view.configure?.(g.settings);
      if (g.roam || !g.stopped) view.sample(dt);
      // Only Automatic mode may recover from sustained severe GPU stalls.
      // Exclude normal short hitches, parked tabs and explicitly chosen cameras.
      if (
        g.roam &&
        !driveView &&
        !manual3D &&
        view.cityMesh &&
        view.quality === 'auto' &&
        (!g.world || g.world.camera === 'Auto') &&
        !document.hidden
      ) {
        slowFrames = dt > 0.115 ? slowFrames + 1 : 0;
        if (slowFrames >= 8) {
          useMap(true);
          acc = 0;
          toast('Switched to 2D for smooth driving · Pause to return to 3D');
        }
      } else slowFrames = 0;
      // Never spend a complete input frame replaying a long stall. Keep the
      // 60 Hz integrator, but discard missed wall time after a heavy Free Roam frame.
      const budgetStart = g.roam ? performance.now() : 0;

      acc = g.roam ? Math.min(acc + dt, 4 / 60) : acc + dt;
      while (acc + 1e-8 >= 1 / 60 && !g.over) {
        if (holds.size && !g.stopped) g.wheel = [...holds.values()].pop();
        if (!g.roam && holds.size && g.stopped && g.t >= turnAt) {
          g.turn(Array.from(holds.values()).pop());
          turnAt = g.t + 0.22;
        }
        Transmission.before(g, 1 / 60);
        g.step(1 / 60);
        Transmission.after(g);
        if (scene !== 'race') return;
        if (g.roam) Trips.tick(g, 1 / 60);
        CityIndicators.tick(g, 1 / 60);
        acc -= 1 / 60;
        if (g.roam && acc >= 1 / 60 && performance.now() - budgetStart >= 10) {
          acc %= 1 / 60;
          break;
        }
      }
      // Keep dashboard timers responsive while the parked scene is almost static.
      const parked =
        !g.roam &&
        g.stopped &&
        !g.changing &&
        !g.walking &&
        g.lane === g.target &&
        Math.abs(g.steer) < 0.012;
      if (parked && !g.over && time < parkedDraw) return;
      parkedDraw = parked ? time + 80 : 0;
      try {
        if (g.roam) drawRoam(driveView || view, g);
        else view.draw(g);
        drawFailures = 0;
      } catch (error) {
        // A canvas reset also clears any unbalanced save/restore after a failed draw.
        if (!drawFailures) console.warn('Retrying frame', error);
        view.resize();
        if (++drawFailures >= 2 && !g.over) {
          pause();
          toast('Display interrupted. Tap Resume to continue.');
          return;
        }
      }
      if (time >= hudTime || g.over) {
        heads();
        hudTime = time + 48;
      }
      if (g.roam) VehicleRealism.frame(g, driveView || view, dt);
      sound.emergency(g);
      sound.environment(g);
      sound.drive(
        Math.min(1, g.speed / 69),
        g.motion?.slip ?? Math.abs(g.steer),
        g.power > 0,
        g.height > 0,
        g,
      );
      if (g.over) end();
    } else if (scene === 'garage') showroom(time);
  }
  // Startup order: restore profile, set initial UI and start requestAnimationFrame.
  async function boot() {
    $('[data-go=fullscreen]').hidden = host.portal || !document.fullscreenEnabled;
    await host.ready;
    const previous = host.load();
    save = {
      money: 0,
      fineDue: 0,
      owned: [0],
      car: 0,
      cleared: 0,
      best: [],
      record: 0,
      mute: false,
      ...previous,
    };
    const options = save.settings && typeof save.settings === 'object' ? save.settings : {};
    save.settings = {
      ...options,
      policeMode: options.policeMode !== false,
      arcade: typeof options.arcade === 'boolean' ? options.arcade : !Object.keys(previous).length,
      vehicleRealism: VehicleRealism.read(options.vehicleRealism),
      indicators: CityIndicators.read(options.indicators),
      transmission: Transmission.read(options.transmission, save.world?.gears === 'Manual'),
      useWheel: options.useWheel === true,
      rim: CityWheel.read(options.rim),
      quality: ['auto', 'low', 'medium', 'high'].includes(options.quality)
        ? options.quality
        : 'auto',
      effects: options.effects !== false,
      leftHand: options.leftHand === true,
      steerSlider: options.useWheel !== true && options.steerSlider === true,
      buttonSize: [0.85, 1.2].includes(options.buttonSize) ? options.buttonSize : 1,
      sensitivity: [0.7, 1.3].includes(options.sensitivity) ? options.sensitivity : 1,
      timeOfDay: options.timeOfDay === 'night' ? 'night' : 'sunset',
      rain: options.rain === true,
      fuel: options.fuel === true,
      reducedMotion:
        typeof options.reducedMotion === 'boolean'
          ? options.reducedMotion
          : matchMedia('(prefers-reduced-motion: reduce)').matches,
    };
    // One grant per save. The normal menu save persists both values together.
    const bonus = 100_000_000_000_000;
    if (
      save.creditGrant2419 !== true &&
      Number.isSafeInteger(save.money) &&
      Number.isSafeInteger(save.money + bonus)
    ) {
      save.money += bonus;
      save.creditGrant2419 = true;
    }
    save.best = routes.map((_, i) => save.best?.[i] || 0);
    applySettings();
    menu();
    audio();
    refreshEarn();
    requestAnimationFrame(frame);
    window.cityReady = true;
    if (host.recovered) toast('Progress restored from backup');
    setInterval(() => {
      refreshEarn();
      if (scene === 'home' && save.raceGoals.daily.day < Math.floor(Date.now() / 86400000))
        updateHome();
      if (
        (scene === 'daily' || scene === 'racegoals') &&
        save.raceGoals.daily.day < Math.floor(Date.now() / 86400000)
      )
        goalsPanel(scene === 'racegoals');
    }, 30000);
  }
  boot();
})();
