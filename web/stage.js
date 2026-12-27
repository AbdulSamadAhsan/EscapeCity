/**
 * stage.js — Canvas renderer.
 * Draws the arcade track and car visuals on the canvas.
 * Beginner guide: docs/CODE_GUIDE.md. Script load order is defined in web/index.html.
 */
'use strict';
// Project the track at the player's moving camera. All drawing units are CSS pixels.
class Stage {
  constructor(canvas) {
    this.el = canvas;
    this.c = canvas.getContext('2d', { alpha: false });
    this.cache = new Map();
    this.vehicles = new Map();
    this.detail = 1;
    this.resize();
    this.reset();
  }
  resize() {
    this.w = Math.max(1, innerWidth);
    this.h = Math.max(1, innerHeight);
    this.inset = parseFloat(getComputedStyle(this.el).paddingTop) || 0;
    // Keep the DOM controls at full resolution. Only the racing surface adapts.
    this.dpr =
      this.detail * Math.min(1.65, devicePixelRatio || 1, Math.sqrt(1050000 / (this.w * this.h)));
    this.el.width = Math.round(this.w * this.dpr);
    this.el.height = Math.round(this.h * this.dpr);
    this.c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }
  reset() {
    this.spark = [];
    this.bump = 0;
    this.dust = [];
    this.skids = [];
    this.lastSkid = -1;
    this.lastDust = -1;
    this.last = 0;
    this.frameCount = 0;
    this.frameTime = 0;
    this.cameraSpeed = 0;
    this.cameraFollow = null;
  }
  configure(settings = {}) {
    const quality = ['auto', 'low', 'medium', 'high'].includes(settings.quality)
      ? settings.quality
      : 'auto';
    this.effects = settings.effects !== false;
    this.reducedMotion = !!settings.reducedMotion;
    if (this.quality === quality) return;
    this.quality = quality;
    this.detail =
      quality === 'low' ? 0.62 : quality === 'medium' ? 0.85 : quality === 'high' ? 1.08 : 1;
    this.frameTime = this.frameCount = 0;
    this.resize();
  }
  sample(seconds) {
    if (seconds <= 0 || this.detail < 0.55 || this.quality === 'low') return;
    this.frameTime += Math.min(seconds, 0.12);
    this.frameCount++;
    if (this.frameCount < 15) return;
    if (this.frameTime / this.frameCount > 0.026) {
      this.detail = Math.max(0.52, this.detail * 0.8);
      this.resize();
    }
    this.frameTime = 0;
    this.frameCount = 0;
  }
  poly(fill, ...pts) {
    const c = this.c;
    c.fillStyle = fill;
    c.beginPath();
    c.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
    c.closePath();
    c.fill();
  }
  grad(y, end, ...colors) {
    const a = this.c.createLinearGradient(0, y, 0, end);
    colors.forEach((v, i) => a.addColorStop(i / (colors.length - 1), v));
    return a;
  }
  dot(x, y, r, color, sy = r) {
    const c = this.c;
    c.fillStyle = color;
    c.beginPath();
    c.ellipse(x, y, r, sy, 0, 0, Math.PI * 2);
    c.fill();
  }
  halo(x, y, r, color) {
    const glow = this.c.createRadialGradient(x, y, 0, x, y, r);
    glow.addColorStop(0, color);
    glow.addColorStop(1, color.slice(0, 7) + '00');
    this.dot(x, y, r, glow);
  }
  text(str, x, y, size, color = '#fff') {
    const c = this.c;
    c.font = 'italic 800 ' + size + 'px Barlow, sans-serif';
    c.fillStyle = color;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(str, x, y);
  }
  at(z) {
    const s = this.f / (this.f + z),
      t = 1 - s;
    return {
      s,
      y: this.hor + (this.ground - this.hor) * s,
      x: this.w / 2 + this.arc * t * t + this.bend * t * t * t - this.follow * s,
      unit: this.lane * s,
    };
  }
  road(g) {
    const w = this.w,
      h = this.h,
      c = this.c,
      i = this.city;
    const gravel = ['#5d3762', '#44755f', '#ad4f36', '#272447'][i],
      edge = ['#ff6b88', '#0fc5ce', '#ff802b', '#7cfdfa'][i];
    c.fillStyle = this.grad(this.hor, h, gravel, ['#382348', '#263f43', '#68333b', '#100b23'][i]);
    c.fillRect(0, this.hor, w, h);
    const col = [
      ['#97648d', '#574566', '#2c2c49', '#201e37'],
      ['#b1b4b8', '#566384', '#353c56', '#2e364f'],
      ['#d3876a', '#835463', '#453346', '#272337'],
      ['#7448a2', '#342954', '#1a1b36', '#10112c'],
    ][i];
    const asphalt = this.grad(this.hor, h, ...col);
    // Project the curved edges once. Group the lane markings into paths instead
    // of filling overlapping rectangles for every 4 metres up to the horizon.
    const rows = [];
    const start = Math.floor((g.dist - 19) / 4) * 4;
    for (let j = 0; j <= (this.detail < 0.85 ? 36 : 64); j++) {
      const d = start + 4 * j;
      const p = this.at(d - g.dist);
      p.id = d / 4;
      if (p.y <= h + 1 || !rows.length) rows.push(p);
      else rows[0] = p;
    }
    if (this.detail < 0.85) for (const z of [150, 180, 220, 250]) rows.push(this.at(z));
    for (const z of [285, 400, 600, 950, 1800]) rows.push(this.at(z));
    const stripe = (a, b, color) => {
      c.beginPath();
      for (let j = 0; j < rows.length; j++) {
        const p = rows[j];
        c.lineTo(p.x + p.unit * a, p.y);
      }
      for (let j = rows.length - 1; j >= 0; j--) {
        const p = rows[j];
        c.lineTo(p.x + p.unit * b, p.y);
      }
      c.closePath();
      c.fillStyle = color;
      c.fill();
    };
    const dash = (a, b, color, period) => {
      c.beginPath();
      for (let j = 0; j < rows.length - 1; j++) {
        const p = rows[j],
          q = rows[j + 1];
        if (p.id % period !== 0) continue;
        c.moveTo(p.x + p.unit * a, p.y);
        c.lineTo(p.x + p.unit * b, p.y);
        c.lineTo(q.x + q.unit * b, q.y);
        c.lineTo(q.x + q.unit * a, q.y);
        c.closePath();
      }
      c.fillStyle = color;
      c.fill();
    };
    stripe(-2.38, 2.38, asphalt);
    dash(-2.35, 2.35, '#17092a0c', 2);
    for (let x = -1; x <= 1; x++) dash(x - 0.024, x + 0.024, '#f9eeffde', 3);
    for (const side of [-1, 1]) {
      dash(2.35 * side, 3.93 * side, '#17132921', 2);
      stripe(3.76 * side, 3.83 * side, '#2113336b');
      stripe(2.36 * side, 2.6 * side, '#25143776');
      stripe(2.01 * side, 2.07 * side, '#fff8cd');
      stripe(2.07 * side, 2.24 * side, '#f6daff');
      dash(2.07 * side, 2.24 * side, edge, 2);
      stripe(1.92 * side, 1.96 * side, '#ffdf6c');
      stripe(2.27 * side, 2.38 * side, '#22182f');
      stripe(2.32 * side, 2.35 * side, edge);
    }
    // Reflected light along the road surface.
    c.save();
    c.globalCompositeOperation = 'lighter';
    const shine = c.createLinearGradient(0, 0, w, 0);
    const a = ['#ff5a4520', '#b4ebff16', '#f4783624', '#3d18df13'][i];
    shine.addColorStop(0, '#40001f00');
    shine.addColorStop(0.55, a);
    shine.addColorStop(0.76, '#ffffff00');
    shine.addColorStop(1, '#a0038b15');
    c.fillStyle = shine;
    c.fillRect(0, this.hor, w, h - this.hor);
    c.restore();
    for (let j = 0; j < (this.detail < 0.85 ? 12 : 46); j++) {
      const n = (g.dist * 1.14 + j * 37 + 50) % 50;
      const z = 43 - n,
        p = this.at(z),
        px = p.x + (((j * 17.48) % 4) - 2) * p.unit;
      c.fillStyle = j % 3 ? '#ffffff10' : '#17083033';
      c.fillRect(px, p.y, p.unit * 0.007, p.unit * 0.11);
    }
    this.surfaceDetails(g);
  }
  surfaceDetails(g) {
    const c = this.c,
      base = Math.floor(g.dist / 31),
      count = this.detail < 0.8 ? 7 : 12;
    // Fixed world positions avoid texture shimmer and reverse correctly with the car.
    for (let j = count; j >= 0; j--) {
      const id = base + j,
        z = id * 31 - g.dist;
      if (z < -8) continue;
      const p = this.at(z),
        q = this.at(z + 2.8),
        lane = ((((id * 7) % 11) + 11) % 11) / 3 - 1.67;
      if (id % 3 === 0) {
        const a = lane - 0.19,
          b = lane + 0.24;
        this.poly(
          '#282c4166',
          p.x + a * p.unit,
          p.y,
          p.x + b * p.unit,
          p.y,
          q.x + b * q.unit,
          q.y,
          q.x + a * q.unit,
          q.y,
        );
        c.strokeStyle = '#10132355';
        c.lineWidth = Math.max(0.45, p.unit * 0.006);
        c.beginPath();
        c.moveTo(p.x + a * p.unit, p.y);
        c.lineTo(q.x + a * q.unit, q.y);
        c.lineTo(q.x + b * q.unit, q.y);
        c.stroke();
      }
      if (id % 4 === 1) {
        const side = id % 2 ? 1 : -1,
          px = p.x + side * 1.82 * p.unit;
        this.dot(px, p.y, 0.09 * p.unit, '#171b2d', 0.025 * p.unit);
        c.strokeStyle = '#9b9ba13d';
        c.lineWidth = Math.max(0.5, 0.007 * p.unit);
        for (let k = -2; k <= 2; k++) {
          c.beginPath();
          c.moveTo(px + k * p.unit * 0.025, p.y - p.unit * 0.015);
          c.lineTo(px + k * p.unit * 0.025, p.y + p.unit * 0.015);
          c.stroke();
        }
      }
      // A handful of worn directional arrows reinforce the road's actual direction.
      if (id % 7 === 3) {
        for (const side of [-0.5, 0.5]) {
          const px = p.x + side * p.unit;
          this.poly(
            '#e8e5cf65',
            px - 0.03 * p.unit,
            p.y,
            px + 0.03 * p.unit,
            p.y,
            px + 0.03 * p.unit,
            p.y - 0.09 * p.unit,
            px + 0.11 * p.unit,
            p.y - 0.08 * p.unit,
            px,
            p.y - 0.18 * p.unit,
            px - 0.11 * p.unit,
            p.y - 0.08 * p.unit,
            px - 0.03 * p.unit,
            p.y - 0.09 * p.unit,
          );
        }
      }
    }
  }
  tracks(g) {
    if (!this.effects) {
      this.skids.length = 0;
      return;
    }
    const slipping = (g.motion?.slip || 0) > 0.17 || ((g.motion?.brake || 0) > 0.7 && g.speed > 19);
    if (slipping && !g.air && g.seated && g.speed > 4 && g.t - this.lastSkid > 0.045) {
      this.lastSkid = g.t;
      this.skids.push({ dist: g.dist, lane: g.lane, t: g.t, heading: g.heading || 0 });
      if (this.skids.length > 110) this.skids.splice(0, this.skids.length - 110);
    }
    this.skids = this.skids.filter((mark) => g.t - mark.t < 5 && Math.abs(mark.dist - g.dist) < 85);
    const c = this.c;
    for (const mark of this.skids) {
      const z = mark.dist - g.dist - 0.3;
      if (z < -10 || z > 80) continue;
      const p = this.at(z),
        q = this.at(z + 1.1);
      c.strokeStyle = 'rgba(12,13,24,' + Math.max(0, 1 - (g.t - mark.t) / 5) * 0.42 + ')';
      c.lineWidth = Math.max(0.4, p.unit * 0.046);
      c.lineCap = 'round';
      for (const side of [-0.28, 0.28]) {
        c.beginPath();
        c.moveTo(p.x + (mark.lane - 1.5 + side) * p.unit, p.y);
        c.lineTo(q.x + (mark.lane - 1.5 + side + Math.sin(mark.heading) * 0.14) * q.unit, q.y);
        c.stroke();
      }
    }
  }
  prop(kind, side, variant) {
    const id = [kind, side, variant, this.city].join('/');
    if (this.cache.has(id)) return this.cache.get(id);
    const b = document.createElement('canvas');
    b.width = 310;
    b.height = 420;
    const old = this.c,
      c = (this.c = b.getContext('2d'));
    c.translate(155, 418);
    c.scale(side, 1);
    const i = this.city,
      light = ['#ff963a', '#fff6a2', '#ffd869', '#0ef6ff'][i];
    if (kind === 'palms') {
      this.poly('#211133', -10, 0, 3, -98, -9, -160, -20, -195, -9, -195, 6, -147, 16, -105, 11, 0);
      c.translate(-14, -192);
      for (let j = 0; j < 10; j++) {
        c.save();
        if (j % 2) c.scale(-1, 1);
        c.rotate(Math.floor(j / 2) * 0.57 - 1.36);
        c.scale(0.67 + ((j * 3) % 7) * 0.046, 1);
        c.fillStyle = j % 3 === 0 ? '#371746' : '#211334';
        c.beginPath();
        c.moveTo(0, 0);
        c.quadraticCurveTo(80, -64, 125, 40);
        for (let k = 0; k < 6; k++) {
          const x = 114 - k * 15,
            y = ((x - 64) / 10) ** 2 - 5;
          c.lineTo(x, y);
          c.lineTo(x - 1, y - 12);
          c.lineTo(x - 6, y - 2);
        }
        c.fill();
        c.restore();
      }
    } else if (kind === 'tower') {
      const ht = 205 + variant * 57;
      c.fillStyle = i === 1 ? '#457893' : i === 2 ? '#7b4052' : '#24194e';
      c.fillRect(-72, -ht, 184, ht);
      this.poly(i === 1 ? '#22506d' : '#160f32', -72, -ht, -115, -ht + 35, -115, 0, -72, 0);
      c.fillStyle = light;
      c.fillRect(-75, -ht, 187, 4);
      for (let k = 0; k < 9; k++)
        for (let j = 0; j < ht / 26 - 1; j++) {
          c.fillStyle =
            (k * 17 + j * 11 + variant) % 9 < 3
              ? ['#f9967a', '#99e6ff', '#ffa25d', '#54b1ff'][i]
              : '#1c214599';
          c.fillRect(k * 20 - 63, j * 26 - ht + 16, 13, 12);
        }
      c.fillStyle = i === 3 ? '#e6258d' : '#ff5848';
      c.fillRect(-102, -ht + 50, 12, 122);
      c.fillStyle = '#fffb93';
      c.fillRect(-99, -ht + 52, 3, 119);
    } else if (kind === 'shop') {
      const paint = ['#c57a69', '#8aa8b7', '#b57b57', '#726b99'][i];
      c.fillStyle = '#14182b';
      c.fillRect(-114, -163, 228, 163);
      c.fillStyle = paint;
      c.fillRect(-108, -155, 216, 150);
      c.fillStyle = '#263b55';
      c.fillRect(-91, -103, 65, 91);
      c.fillRect(26, -103, 65, 91);
      c.fillStyle = '#121e32';
      c.fillRect(-18, -106, 36, 106);
      c.fillStyle = '#a1d7d0';
      c.fillRect(-11, -96, 22, 65);
      c.fillStyle = light;
      c.fillRect(-113, -153, 226, 34);
      for (let k = 0; k < 9; k++) {
        c.fillStyle = k % 2 ? '#f6e6c6' : light;
        c.fillRect(-111 + k * 25, -117, 25, 16);
      }
      c.fillStyle = '#f3d5a26b';
      c.fillRect(-85, -95, 53, 76);
      c.fillRect(32, -95, 53, 76);
      c.fillStyle = '#899dbb';
      c.fillRect(-22, -109, 3, 109);
      c.fillRect(19, -109, 3, 109);
      c.save();
      c.scale(side, 1);
      this.text(
        ['BAY COFFEE', 'HEIGHTS MARKET', 'CANYON GARAGE', 'NIGHT MARKET'][i],
        0,
        -136,
        16,
        '#17223b',
      );
      c.restore();
      c.fillStyle = '#14152d';
      c.fillRect(-116, -8, 232, 8);
    } else if (kind === 'busstop') {
      c.fillStyle = '#212841';
      c.fillRect(-96, -144, 192, 10);
      c.fillStyle = '#81c6d54a';
      c.fillRect(-86, -134, 172, 115);
      c.fillStyle = '#cad5dc';
      c.fillRect(-92, -135, 6, 135);
      c.fillRect(86, -135, 6, 135);
      c.fillStyle = '#26314c';
      c.fillRect(-63, -41, 126, 10);
      c.fillRect(-58, -31, 7, 31);
      c.fillRect(51, -31, 7, 31);
      c.fillStyle = '#3f777e';
      c.fillRect(-90, -143, 180, 5);
      c.fillStyle = '#202b46';
      c.fillRect(101, -180, 4, 180);
      c.fillStyle = '#9ff2ee';
      c.fillRect(83, -182, 40, 42);
      c.save();
      c.scale(side, 1);
      this.text('BUS', 103 * side, -161, 14, '#153449');
      c.restore();
      c.fillStyle = '#ffeabc';
      c.fillRect(56, -105, 23, 50);
      c.fillStyle = '#4b697f';
      for (let k = 0; k < 5; k++) c.fillRect(60, -99 + k * 7, 15, 2);
    } else if (kind === 'wayfinding') {
      c.fillStyle = '#26344d';
      c.fillRect(-90, -173, 5, 173);
      c.fillRect(84, -173, 5, 173);
      c.fillStyle = '#063c4c';
      c.fillRect(-106, -196, 212, 72);
      c.strokeStyle = '#b9e5d7';
      c.lineWidth = 3;
      c.strokeRect(-103, -193, 206, 66);
      c.save();
      c.scale(side, 1);
      this.text('CITY EXIT', -10, -172, 23, '#edf8e0');
      this.text('↑', 80, -161, 34, '#edf8e0');
      this.text('KEEP A CLEAR LANE', -10, -143, 11, '#b9dfce');
      c.restore();
    } else if (kind === 'parking') {
      c.fillStyle = '#292840';
      c.fillRect(-105, -6, 210, 6);
      c.fillStyle = '#bbb9b3';
      c.fillRect(-108, -12, 216, 6);
      c.fillStyle = '#bfc2c9';
      c.fillRect(84, -144, 4, 134);
      c.fillStyle = '#244a7f';
      c.fillRect(68, -163, 38, 42);
      c.save();
      c.scale(side, 1);
      this.text('P', 87 * side, -142, 29, '#fff5df');
      c.restore();
      for (let k = -1; k <= 1; k++) {
        c.fillStyle = '#7c9e8a';
        c.fillRect(k * 71 - 10, -37, 20, 27);
        this.dot(k * 71, -48, 21, '#447e62', 25);
      }
    } else if (kind === 'lamp') {
      this.poly(
        '#181635',
        -4,
        0,
        1,
        -129,
        -8,
        -148,
        -62,
        -148,
        -62,
        -141,
        -12,
        -141,
        -6,
        -127,
        -11,
        0,
      );
      c.fillStyle = '#ffc5ea';
      c.fillRect(-59, -143, 41, 5);
      this.halo(-42, -140, 31, light + '86');
    } else if (kind === 'sign') {
      c.fillStyle = '#100c27';
      c.fillRect(-4, -45, 9, 45);
      c.fillRect(-33, -96, 69, 54);
      c.fillStyle = light;
      c.fillRect(-31, -94, 65, 50);
      c.fillStyle = '#1c1539';
      c.fillRect(-28, -91, 59, 44);
      for (const k of [-9, 14])
        this.poly(light, k, -88, k + 14, -88, k - 1, -69, k + 14, -50, k, -50, k - 15, -69);
    } else if (kind === 'rock') {
      this.poly('#8a3c35', -72, 0, -66, -60, -33, -110, 25, -102, 52, -45, 78, 0);
      this.poly('#e37a43', -66, -60, -33, -110, 25, -102, -20, -86, -38, -23, -72, 0);
      this.poly('#562941', -28, 0, -18, -60, 25, -102, 52, -45, 78, 0);
      c.fillStyle = '#342842';
      c.fillRect(-14, -154, 14, 154);
      c.fillRect(-42, -93, 39, 12);
      c.fillRect(-42, -123, 10, 40);
      c.fillRect(-4, -68, 28, 10);
      c.fillRect(15, -99, 9, 34);
    } else {
      c.fillStyle = '#19324a';
      c.fillRect(-5, -90, 11, 90);
      for (const y of [-40, -90, -140])
        this.poly(y === -90 ? '#195769' : '#1e7376', -50, y + 12, 0, y - 78, 50, y + 12, 0, y - 4);
    }
    this.c = old;
    this.cache.set(id, b);
    return b;
  }
  scenery(g) {
    const { w, h, c } = this;
    const base = Math.floor(g.dist / 13);
    for (let j = this.detail < 0.85 ? 13 : 22; j >= -1; j--) {
      const n = j + base,
        z = n * 13 - g.dist;
      if (z < -9) continue;
      const p = this.at(z);
      for (const side of [-1, 1]) {
        const idx = n + (side === 1 ? 1 : 0);
        let kind =
          idx % 3 === 0
            ? 'lamp'
            : idx % 6 === 1
              ? 'sign'
              : ['palms', 'pine', 'rock', 'tower'][this.city];
        if (idx % 8 === 2) kind = 'tower';
        if (kind === 'tower' && idx % 2) kind = 'lamp';
        if (idx % 17 === 5) kind = 'shop';
        if (idx % 23 === 7) kind = 'busstop';
        if (idx % 29 === 11) kind = 'parking';
        if (idx % 31 === 15) kind = 'wayfinding';
        const x =
          p.x +
          (kind === 'tower' ? 4.2 : kind === 'shop' ? 3.65 : kind === 'lamp' ? 2.54 : 3.05) *
            p.unit *
            side;
        const scale = p.unit * 0.0081;
        if (x < -155 * scale || x > w + 155 * scale) continue;
        const image = this.prop(kind, side, kind === 'tower' ? Math.abs(n % 4) : 0);
        c.globalAlpha = Math.min(1, this.detail < 0.85 ? (182 - z) / 95 : (310 - z) / 165);
        if (kind !== 'tower') this.dot(x, p.y, scale * 52, '#08062065', scale * 5);
        else this.dot(x, p.y, scale * 126, '#130c264a', scale * 16);
        c.drawImage(image, x - 155 * scale, p.y - 418 * scale, 310 * scale, 420 * scale);
        if (kind === 'parking' && z < 130) {
          // Parked cars stay beyond the drivable shoulder and remain purely scenery.
          const px = p.x + side * 2.92 * p.unit;
          this.vehicle(idx % 2 ? 7 : 5, px, p.y, p.unit * 0.51, g.t);
        }
      }
    }
    c.globalAlpha = 1;
    c.fillStyle = this.grad(
      this.hor - 0.055 * h,
      this.hor,
      '#7b398000',
      ['#ff8292ab', '#bbeaffb0', '#ffa452af', '#9349cba1'][this.city],
    );
    c.fillRect(0, this.hor - 0.055 * h, w, 0.055 * h);
    c.fillStyle = this.grad(
      this.hor,
      this.hor + 0.085 * h,
      ['#ff8292ab', '#bbeaffb0', '#ffa452af', '#9349cba1'][this.city],
      '#86539800',
    );
    c.fillRect(0, this.hor, w, 0.085 * h);
  }
  barrier(x, y, size, t) {
    const c = this.c;
    c.save();
    c.translate(x, y);
    c.scale(size / 100, size / 100);
    c.fillStyle = '#171327';
    c.fillRect(-44, -35, 8, 35);
    c.fillRect(36, -35, 8, 35);
    c.fillRect(-50, -6, 20, 6);
    c.fillRect(30, -6, 20, 6);
    c.fillRect(-50, -38, 100, 29);
    c.fillStyle = '#fff8df';
    c.fillRect(-48, -36, 96, 23);
    for (let k = -48; k < 42; k += 24)
      this.poly('#ff4911', k, -13, k + 12, -13, k + 24, -36, k + 12, -36);
    for (const i of [-41, 41]) {
      this.dot(i, -41, 6, '#932717');
      this.dot(i, -42, 4, '#fff187');
      this.halo(i, -42, 15 + Math.sin(t * 17) * 5, '#ff9b20cd');
    }
    c.restore();
  }
  ramp(x, y, u) {
    const c = this.c;
    c.save();
    c.translate(x, y);
    c.scale(u / 100, u / 100);
    this.poly('#091b31', -49, 0, -43, -40, 43, -40, 49, 0);
    this.poly('#0092b9', -45, -2, -40, -38, 40, -38, 45, -2);
    for (let n = -30; n <= -4; n += 11)
      this.poly('#6bffff', -39, n, 0, n - 7, 39, n, 39, n + 5, 0, n - 2, -39, n + 5);
    c.fillStyle = 'white';
    c.fillRect(-41, -40, 84, 3);
    c.restore();
  }
  item(o, x, y, u, t) {
    const c = this.c,
      coin = o.kind.includes('coin'),
      fix = o.kind === 'repair';
    const tint = coin ? '#ffce17' : fix ? '#4cff87' : '#26eeff';
    let r = u * (coin ? 0.157 : 0.191);
    y -= u * ((o.kind === 'skycoin' ? 0.69 : 0.25) + 0.025 * Math.sin(t * 5 + o.mark));
    this.halo(x, y, r * 1.9, tint + 'a8');
    c.save();
    c.translate(x, y);
    c.scale(r / 20, r / 20);
    if (coin) {
      c.scale(0.78 + 0.22 * Math.sin(t * 5 + o.mark * 0.03), 1);
      this.dot(0, 1, 20, '#9e3e19');
      this.dot(0, -1, 19, '#fff475');
      this.dot(0, -1, 16, '#ffbf00');
      this.dot(0, -1, 13.5, '#f68800');
      this.poly('#fff58d', -4, -10, 10, -10, 8, -5, -2, -5, -5, 4, 6, 4, 4, 9, -12, 9, -7, -8);
    } else {
      this.dot(0, 0, 20, tint);
      this.dot(0, 0, 17, fix ? '#009873' : '#2055c2');
      if (fix) {
        c.fillStyle = 'white';
        c.fillRect(-4, -12, 8, 24);
        c.fillRect(-12, -4, 24, 8);
      } else this.poly('#e8ffff', 1, -14, 10, -14, 3, -3, 12, -3, -6, 15, -2, 3, -11, 3);
    }
    c.restore();
  }
  // The same traffic and patrol cars appear many times. Keep a small set
  // of pre-drawn cars, including both phases of the flashing light bar.
  vehicle(model, x, y, width, time) {
    const phase = model === 4 && Math.sin(time * 19) > 0 ? 1 : 0;
    const id = model * 2 + phase;
    let sprite = this.vehicles.get(id);
    if (!sprite) {
      sprite = document.createElement('canvas');
      sprite.width = 288;
      sprite.height = 264;
      carArt(sprite.getContext('2d'), model, 144, 252, 240, 0, phase ? 0.08 : 0.25);
      this.vehicles.set(id, sprite);
    }
    this.c.drawImage(sprite, x - width * 0.6, y - width * 1.05, width * 1.2, width * 1.1);
  }
  entities(g) {
    const { c, w, h } = this;
    if (!g.endless && g.goal - g.dist < 340) {
      const p = this.at(g.goal - g.dist);
      for (let j = 0; j < 24; j++)
        for (let k = 0; k < 2; k++) {
          c.fillStyle = (j + k) % 2 ? '#fff' : '#111126';
          c.fillRect(
            p.x + p.unit * (j / 6 - 2),
            p.y + p.unit * k * 0.091,
            p.unit * 0.17,
            p.unit * 0.1,
          );
        }
      c.fillStyle = '#18152c';
      c.fillRect(p.x - p.unit * 2.19, p.y - p.unit * 1.57, p.unit * 4.38, 0.37 * p.unit);
      c.fillRect(p.x - p.unit * 2.19, p.y - p.unit * 1.57, 0.07 * p.unit, p.unit * 1.57);
      c.fillRect(p.x + p.unit * 2.12, p.y - p.unit * 1.57, 0.07 * p.unit, p.unit * 1.57);
      this.text(
        g.finale ? 'FINISH' : 'CITY EXIT',
        p.x,
        p.y - p.unit * 1.382,
        p.unit * 0.31,
        '#fff52d',
      );
    }
    for (const o of g.objects
      .filter((o) => o.z > -10 && o.z < 305 && !o.ghost)
      .sort((a, b) => b.z - a.z)) {
      const p = this.at(o.z),
        x = p.x + (o.lane - 1.5) * p.unit,
        u = p.unit;
      if (x < -u || x > w + u) continue;
      c.globalAlpha = Math.min(1, (306 - o.z) / 120);
      this.dot(x, p.y, u * 0.38, '#120d2380', u * 0.045);
      if (o.kind === 'gate') {
        c.save();
        c.translate(x, p.y);
        c.scale((u * o.model) / 100, u / 100);
        c.fillStyle = '#160e25';
        c.fillRect(-50, -55, 100, 55);
        c.fillStyle = '#bc273c';
        c.fillRect(-48, -52, 96, 45);
        c.fillStyle = '#ffdf61';
        c.fillRect(-49, -56, 98, 5);
        for (const k of [-36, -9, 18])
          this.poly('#fff4ba', k, -47, k + 12, -47, k + 28, -30, k + 12, -13, k, -13, k + 16, -30);
        c.restore();
      } else if (o.kind === 'traffic') {
        this.vehicle(o.model, x, p.y, u * 0.72, g.t);
      } else if (o.kind === 'block') this.barrier(x, p.y, u * 0.94, g.t);
      else if (o.kind === 'ramp') this.ramp(x, p.y, u);
      else this.item(o, x, p.y, u, g.t);
    }
    c.globalAlpha = 1;
  }
  event(type, g, data) {
    if (!['crash', 'land', 'bump', 'curb', 'scrape'].includes(type)) return;
    const strength = Math.max(
      0.12,
      Math.min(
        1,
        data?.strength ??
          (type === 'land' ? 0.32 : type === 'scrape' ? 0.2 : g?.motion?.impact || 0.7),
      ),
    );
    this.bump = Math.max(this.bump, strength);
    if (g?.settings?.effects === false) return;
    const count = type === 'curb' ? 3 : type === 'land' ? 8 : Math.ceil(6 + strength * 13);
    for (let j = 0; j < count; j++)
      this.spark.push({
        x: this.px || this.w * 0.5,
        y: this.ground || this.h * 0.8,
        vx: (Math.random() - 0.5) * (1 + strength * 2),
        vy: -Math.random() * (0.6 + strength),
        t: 0.45 + strength * 0.5,
      });
    if (this.spark.length > 56) this.spark.splice(0, this.spark.length - 56);
  }
  // Rear view in car-width units. Reverse the same pose sequence for entry.
  occupant(g, x, y, u) {
    const c = this.c,
      p = g.door;
    const ease = (a, b) => {
      const t = Math.min(1, Math.max(0, (p - a) / (b - a)));
      return t * t * (3 - 2 * t);
    };
    const open = ease(0, 0.28) * (1 - ease(0.72, 1)),
      rise = ease(0.21, 0.59),
      walk = ease(0.32, 0.88);
    let suit = ['#ff4c32', '#28daf9', '#ffbd25', '#b681ff'][g.car];
    c.save();
    c.translate(x, y);
    c.scale((g.side * u) / 100, u / 100);
    c.lineJoin = 'round';
    c.lineCap = 'round';
    const ink = '#100f28',
      ice = '#dffaff';
    const line = (color, w, ...v) => {
      c.beginPath();
      c.moveTo(v[0], v[1]);
      for (let i = 2; i < v.length; i += 2) c.lineTo(v[i], v[i + 1]);
      c.strokeStyle = color;
      c.lineWidth = w;
      c.stroke();
    };
    if (open > 0.005) {
      c.save();
      c.translate(39, -15);
      c.scale(open, 1);
      this.poly(ink, 0, 0, 47, 6, 47, -23, 38, -41, 0, -43);
      this.poly('#226582', 3, -39, 35, -37, 42, -22, 3, -24);
      this.poly('#80e6ff', 4, -39, 26, -38, 10, -25, 4, -25);
      this.poly(suit, 2, -21, 44, -19, 44, 2, 2, -3);
      line(ice, 1.5, 3, -20, 42, -18);
      line(ink, 2, 31, -13, 39, -13);
      c.restore();
    }
    if (p > 0.18) {
      if (g.world) suit = OpenWorld.suit(g) || suit;
      const stride = g.onFoot ? (g.walking ? Math.sin(g.stride) : 0) : Math.sin(walk * Math.PI * 2),
        reach = open * rise;
      if (g.onFoot) {
        const scale = 1 / (1 - g.footY * 0.15);
        c.translate(
          100 * g.side * g.footX * scale,
          (100 * (this.ground - this.hor) * (scale - 1)) / u - 1,
        );
        c.scale(scale * g.side * g.facing, scale);
      } else c.translate(18 + 42 * rise + 25 * walk, -5 - 11 * rise + 15 * walk);
      this.dot(0, 0, 17 * rise, '#06072088', 4);
      const bob = 2 * Math.abs(stride) + 0.6 * Math.sin(g.t * 3) * walk;
      // Bent knees straighten as the driver stands up.
      const hip = -11 - 32 * rise - bob,
        shoulder = hip - 22 + 6 * (1 - rise);
      for (const d of [-1, 1]) {
        const foot = d * (7 + 8 * stride),
          fy = -Math.max(0, d * stride) * 7;
        const leg = [d * 5, hip, d * 7 + 7 * (1 - rise), hip * 0.5, foot, fy - 4];
        line(ink, 11, ...leg);
        line('#373858', 6, ...leg);
        line(ink, 7, foot, fy - 3, foot + 4, fy - 3);
        line(ice, 2, foot - 2, fy, foot + 7, fy);
      }
      this.poly(ink, -12, shoulder, 0, shoulder - 5, 12, shoulder, 10, hip + 3, -10, hip + 3);
      this.poly(suit, -9, shoulder, 9, shoulder, 7, hip - 4, -7, hip - 4);
      line(ice, 3, -8, shoulder + 5, 0, shoulder + 10, 8, shoulder + 5);
      for (const d of [-1, 1]) {
        const hx = d * 14 - 6 * reach - d * stride * 5,
          hy = hip - (d < 0 ? 13 * reach : 0) - Math.abs(stride) * 3;
        const arm = [d * 10, shoulder + 2, d * 15, shoulder + 12, hx, hy];
        line(ink, 9, ...arm);
        line(suit, 5, ...arm);
        this.dot(hx, hy, 4, ink);
      }
      c.translate(3 * (1 - rise), shoulder - 10);
      this.dot(0, 0, 12, ink, 12.5);
      this.dot(0, -1, 10, ice);
      this.poly(suit, -6, -9, -1, -11, 5, 8, -1, 8);
      if (g.onFoot && g.back) {
        line(ink, 3, -8, 4, 8, 4);
        c.restore();
        return;
      }
      this.poly(ink, -11, -4, 9, -6, 11, -1, 6, 5, -10, 3);
      line('#60f1ff', 2, -8, -2, 5, -4);
    }
    c.restore();
  }
  player(g, dt, frame) {
    const { c, w, h } = this;
    const motion = g.motion || {},
      effects = g.settings?.effects !== false,
      reduced = !!g.settings?.reducedMotion;
    const x = (this.px = (frame?.x ?? w / 2) - this.follow + (g.lane - 1.5) * this.lane);
    const u =
      frame?.width ??
      this.lane * 0.715 * (g.bodyType === 'bus' ? 1.14 : g.bodyType === 'van' ? 1.06 : 1);
    const ground = frame?.ground ?? this.ground;
    const lift = g.height;
    const y = ground - lift * Math.min(u * 0.48, h * 0.15);
    const nitro = g.power > 0 && g.car === 0;
    const slipping = (motion.slip || 0) > 0.19 || ((motion.brake || 0) > 0.7 && g.speed > 19);
    if (effects && g.air === 0 && g.speed > 4 && slipping && g.t - this.lastDust > 0.045) {
      this.lastDust = g.t;
      for (let side of [-1, 1])
        this.dust.push({ x: x + side * u * 0.394, y: ground, r: 0.035, age: 0 });
    } else if (effects && g.cosmeticDamage >= 2.2 && g.seated && g.t - this.lastDust > 0.15) {
      this.lastDust = g.t;
      this.dust.push({ x: x + u * 0.12, y: y - u * 0.58, r: 0.023, age: 0, engine: true });
    }
    for (const p of this.dust) {
      p.age += dt;
      p.y += dt * u * (p.engine ? -0.19 : 1.25);
      p.r += dt * (p.engine ? 0.14 : 0.34);
      if (effects)
        this.dot(
          p.x,
          p.y,
          p.r * u,
          'rgba(' +
            (p.engine ? '100,102,119,' : '231,224,255,') +
            Math.max(0, 0.25 - p.age * 0.62) +
            ')',
        );
    }
    this.dust = this.dust.filter((p) => p.age < 0.42).slice(-40);
    this.dot(
      x,
      ground - u * 0.035,
      u * (0.54 - 0.13 * lift),
      lift > 0.2 ? '#06051a55' : '#06051a88',
      u * 0.114,
    );
    if (!g.air) this.dot(x, ground, u * 0.44, '#0805198a', u * 0.064);
    if (g.power > 0 && effects) this.halo(x, y - u * 0.06, u * 0.67, '#20e9ffab');
    if (g.guard > 0 && g.brake <= 0)
      c.globalAlpha = reduced ? 0.78 : 0.64 + 0.29 * Math.cos(g.t * 27);
    if (g.car === 1 && g.power > 0) c.globalAlpha = 0.65;
    const foreground = g.onFoot && g.footY > 0;
    if (g.door > 0 && !foreground) this.occupant(g, x, y, u);
    if (g.onFoot && !foreground && Math.abs(g.footX) < 0.86) c.globalAlpha = 0.42;
    const bodyMotion = reduced ? 0.4 : 1,
      pitch = Math.max(-0.06, Math.min(0.06, motion.pitch || 0));
    const bounce = Math.max(-0.06, Math.min(0.06, motion.bounce || 0));
    const braking = g.stopping || (motion.brake || 0) > 0.12 || g.brake > 0.1;
    const damage = Math.max(0, Math.min(3, g.cosmeticDamage || 0));
    const damageState = damage >= 2.2 ? 3 : damage >= 1.2 ? 2 : damage >= 0.2 ? 1 : 0;
    const paint = globalThis.Trips?.colors?.[g.paint];
    const driverKey = [g.car, g.bodyType || 'car', damageState, paint, g.headlights].join(':');
    c.save();
    c.translate(x, y + u * (bounce - pitch * 0.24) * bodyMotion);
    c.rotate(
      Math.max(-0.07, Math.min(0.07, motion.roll || 0)) * bodyMotion +
        (g.air ? g.steer * 0.035 * lift : 0),
    );
    c.scale(1 + 0.035 * lift, 1 + 0.07 * lift + pitch * bodyMotion);
    if (!g.air && !nitro && !braking && Math.abs(g.steer) < 0.012) {
      // Cache both phases of a blink. Reuse the lit canvas when changing sides.
      if (this.driverModel !== driverKey) {
        this.driverModel = driverKey;
        this.litSide = 0;
        this.driver = null;
      }
      if (g.indicator ? !this.litDriver || this.litSide !== g.indicator : !this.driver) {
        const sprite = (g.indicator && this.litDriver) || document.createElement('canvas');
        sprite.width = 640;
        sprite.height = 560;
        carArt(
          sprite.getContext('2d'),
          g.car,
          320,
          480,
          480,
          0,
          0,
          false,
          false,
          damageState,
          g.bodyType,
          paint,
          g.indicator,
          g.headlights,
        );
        if (g.indicator) {
          this.litDriver = sprite;
          this.litSide = g.indicator;
        } else this.driver = sprite;
      }
      c.drawImage(
        g.indicator ? this.litDriver : this.driver,
        (-u * 2) / 3,
        -u,
        (4 * u) / 3,
        (7 * u) / 6,
      );
    } else
      carArt(
        c,
        g.car,
        0,
        0,
        u,
        g.steer * 0.94,
        g.t,
        nitro,
        !g.air && braking,
        damage,
        g.bodyType,
        paint,
        g.indicator,
        g.headlights,
      );
    if (
      g.indicator &&
      g.settings?.quality !== 'low' &&
      g.settings?.effects !== false &&
      (g.settings?.rain || g.settings?.timeOfDay === 'night' || g.darkness > 0.5)
    ) {
      c.fillStyle = '#ff981138';
      for (let side = -1; side <= 1; side += 2)
        if (g.indicator === 2 || g.indicator === side) {
          c.beginPath();
          c.ellipse(side * u * 0.41, u * 0.032, u * 0.105, u * 0.022, 0, 0, Math.PI * 2);
          c.fill();
        }
    }
    if (g.tx?.pos === 'R') {
      c.fillStyle = '#efffff';
      for (const side of [-1, 1])
        c.fillRect(u * (side * 0.31 - 0.045), -u * 0.239, u * 0.09, u * 0.035);
    }
    c.restore();
    c.globalAlpha = 1;
    if (foreground) this.occupant(g, x, y, u);
    for (const p of this.spark) {
      p.x += p.vx * dt * u;
      p.y += p.vy * dt * u;
      p.vy += dt * 4;
      p.t -= dt * 1.85;
      if (effects) {
        c.fillStyle = p.t > 0.5 ? '#fff276' : '#ff7600';
        c.fillRect(p.x, p.y, u * 0.022, Math.max(0, p.t) * 3);
      }
    }
    this.spark = this.spark.filter((p) => p.t > 0);
  }
  mirror(g) {
    const c = this.c,
      sm = this.w < 640,
      size = Math.min(this.w * (sm ? 0.39 : 0.245), this.h * 0.53, 385),
      h = size * 0.28;
    const top = Math.max(10, this.h * 0.022) + this.inset,
      x = this.w * 0.5;
    c.save();
    c.translate(x - size / 2, top);
    c.beginPath();
    if (typeof c.roundRect === 'function') c.roundRect(0, 0, size, h, h * 0.17);
    else c.rect(0, 0, size, h);
    c.fillStyle = '#100f24';
    c.fill();
    c.lineWidth = 2;
    c.strokeStyle = '#b4bde87a';
    c.stroke();
    c.clip();
    c.translate(0, h * 0.06);
    c.scale(size / 280, size / 280);
    c.fillStyle = this.grad(0, 76, '#7c5ab4', '#ff8e78', '#2d233b');
    c.fillRect(3, 0, 274, 68);
    this.poly('#2e2544', 3, 24, 277, 24, 277, 69, 3, 69);
    this.poly('#696783', 128, 24, 150, 24, 277, 56, 277, 69, 3, 69, 3, 57);
    for (let k = 0; k < 3; k++) {
      const v = (g.dist / 13 + k) % 3;
      this.poly(
        '#f8cddd',
        133 - v * 19,
        23 + v * 15,
        135 - v * 19,
        23 + v * 15,
        126 - v * 19,
        30 + v * 15,
        119 - v * 19,
        30 + v * 15,
      );
    }
    if (g.reverse && (!g.tx || (g.tx.pos === 'R' && g.tx.o.camera))) {
      // The mirror shows the lane behind the bumper and the next 45 metres.
      c.fillStyle = '#16152a';
      c.fillRect(0, 0, 280, 76);
      const project = (d) => 1 / (1 + d / 16);
      for (let i = 0; i <= 4; i++) {
        const base = (i - 0.5 - g.lane) * 65;
        this.poly(
          i === 0 || i === 4 ? '#ffd46a' : '#8a93af',
          139 + base,
          76,
          141 + base,
          76,
          141 + base * 0.26,
          12,
          139 + base * 0.26,
          12,
        );
      }
      for (const o of g.objects
        .filter(
          (o) => !o.ghost && o.z <= 0 && o.z > -45 && ['gate', 'block', 'traffic'].includes(o.kind),
        )
        .sort((a, b) => a.z - b.z)) {
        const s = project(-o.z),
          px = 140 + (o.lane - g.lane) * 65 * s,
          py = 86 * s - 10;
        if (o.kind === 'traffic') this.vehicle(o.model, px, py, 46 * s, g.t);
        else this.barrier(px, py, 57 * s, g.t);
      }
      this.text('R', 18, 23, 19, '#ffdb49');
      c.restore();
      return;
    }
    let nearest = Infinity;
    // Continuous simulation state drives size, lane and separation in the mirror.
    for (const unit of (g.pursuers || []).slice().sort((a, b) => b.distance - a.distance)) {
      if (!Number.isFinite(unit.distance) || unit.distance > 150) continue;
      const distance = Math.max(4, unit.distance),
        s = 1 / (1 + distance / 27);
      nearest = Math.min(nearest, distance);
      const px = 140 + (g.lane - unit.lane) * 76 * s;
      this.vehicle(4, px, 25 + 48 * s, 17 + 86 * s, g.settings?.reducedMotion ? 0.25 : g.t);
    }
    if (nearest < 32 && g.settings?.effects !== false) {
      const left = g.settings?.reducedMotion || Math.cos(g.t * 12) > 0;
      this.halo(left ? 15 : 265, 41, 78, left ? '#ff153437' : '#31abff37');
    }
    c.restore();
  }
  draw(g) {
    this.configure(g.settings);
    const { c, w, h } = this,
      dt = Math.max(0, Math.min(0.07, g.t - this.last));
    this.last = g.t;
    const city = g.endless ? Math.max(0, Math.floor(g.dist / 1600)) % 4 : g.finale ? 3 : g.city;
    if (city !== this.city) {
      this.cache.clear();
      this.city = city;
    }
    const narrow = w / h < 1;
    this.cameraSpeed += (g.speed - this.cameraSpeed) * (1 - Math.exp(-dt * 3.2));
    const speedView = this.reducedMotion ? 0 : Math.min(1, this.cameraSpeed / 62);
    this.hor = Math.floor(h * (narrow ? 0.34 : 0.365));
    this.ground = h * (narrow ? 0.765 : 0.81);
    // The skyline uses a bitmap cache keyed by horizon height: keep it stable.
    this.ground -= h * speedView * 0.012;
    this.f = (narrow ? 32 : 24) * (1 + speedView * 0.085);
    this.lane = Math.min(h * 0.51, w * (narrow ? 0.293 : 0.216)) * (1 - speedView * 0.075);
    const follow = (g.lane - 1.5) * this.lane * (narrow ? 0.48 : 0.36);
    if (this.cameraFollow === null || this.reducedMotion) this.cameraFollow = follow;
    else this.cameraFollow += (follow - this.cameraFollow) * (1 - Math.exp(-dt * 7));
    this.follow = this.cameraFollow;
    if (g.door > 0) {
      const blend = g.door * g.door * (3 - 2 * g.door);
      this.ground += (h * 0.645 - this.ground) * blend;
      this.lane += (Math.min(w * 0.202, h * 0.37) - this.lane) * blend;
      const offset = g.onFoot ? g.footX / (1 - g.footY * 0.15) : 0.85 * g.side;
      const centre = (g.lane - 1.5) * this.lane + 0.5 * offset * this.lane * 0.715;
      this.follow += (centre - this.follow) * blend;
    }
    this.arc = w * (0.15 * Math.sin(g.dist * 0.008) - 0.13 * g.steer);
    this.bend = w * 0.074 * Math.sin(g.dist * 0.018);
    c.save();
    this.bump = Math.max(0, this.bump - dt * 3.3);
    if (this.bump > 0 && !this.reducedMotion) c.translate(0, Math.sin(g.t * 69) * 3.5 * this.bump);
    citySky(
      c,
      g.finale ? 4 : this.city,
      w,
      this.hor + 1,
      this.arc * 0.44 + this.bend * 0.41 - this.follow * 0.15,
    );
    this.road(g);
    this.tracks(g);
    this.scenery(g);
    this.entities(g);
    this.player(g, dt);
    if (g.power > 0 && this.effects && !this.reducedMotion) {
      for (let j = 0; j < (this.detail < 0.8 ? 16 : 30); j++) {
        const t = (g.t * 2.2 + j * 0.781) % 1,
          dx = Math.sin(j * 22.52) * w * 0.77,
          dy = Math.cos(j * 22.52) * h * 0.72;
        c.strokeStyle = '#b0ffff73';
        c.lineWidth = t * 2;
        c.beginPath();
        c.moveTo(w * 0.5 + dx * (0.52 + t * 0.5), h * 0.52 + dy * (0.52 + t * 0.5));
        c.lineTo(
          w * 0.5 + dx * (0.52 + t * 0.5 + 0.23 * t),
          h * 0.52 + dy * (0.52 + t * 0.5 + 0.23 * t),
        );
        c.stroke();
      }
    }
    c.restore();
    if (g.brake > 0.45 && !this.reducedMotion) {
      c.fillStyle = 'rgba(255,30,64,' + (g.brake - 0.45) * 0.38 + ')';
      c.fillRect(0, 0, w, h);
    }
    c.fillStyle = this.grad(h * 0.79, h, '#08061900', '#0806199c');
    c.fillRect(0, h * 0.79, w, h * 0.21);
    this.mirror(g);
  }
}
