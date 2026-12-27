/**
 * mirrors.js — Vehicle mirrors.
 * Supports mirror views and mirror settings.
 * Beginner guide: docs/CODE_GUIDE.md. Script load order is defined in web/index.html.
 */
// Mirrors reuse the city pass's buffers, weather, actors and depth-tested lights.
// The main WebGL canvas is offscreen. Use a small scissored part of it BEFORE
// the forward pass, then composite only that area into each glass. This avoids
// third-party contexts, GPU readbacks, retained framebuffer attachments and any
// second update of the driving simulation.
globalThis.RealMirrors = (() => {
  'use strict';
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, hi));
  const limited = (v, d, lo, hi) => (Number.isFinite(v) ? clamp(v, lo, hi) : d);
  const overhead = (g) => g.world?.camera === 'Top down' || g.world?.camera === 'Angled map';
  const widths = [128, 256, 384, 512],
    rates = [10, 15, 24, 30];
  const cameras = [],
    anchor = { x: 0, z: 0, lower: false };
  let owner,
    notice,
    dirty = true,
    active = false,
    lastMask = 0,
    frame = 0,
    skip = false;
  let tier = 1,
    avg = 0,
    samples = 0,
    rotation = 0,
    lastView = null;
  const obstacles =
    '#dash button,#speed,#rim,#slider,#coach,#rules,#callout,#signalBar,#progress,#heat,.scores,#ranges,#carTools,#driveTools,#realDock button,#realStatus,#parkRadar';
  function mount() {
    const race = document.getElementById('race'),
      dash = document.getElementById('dash');
    for (const side of [0, -1, 1]) {
      const name = side < 0 ? 'left' : side > 0 ? 'right' : 'rear';
      const el = document.createElement('canvas');
      el.id = name + 'Mirror';
      el.className = 'real-mirror';
      el.setAttribute('role', 'img');
      el.setAttribute('aria-label', name + ' mirror');
      el.style.cssText =
        'position:fixed;pointer-events:none;box-sizing:border-box;background:#171c2b;visibility:hidden;border-radius:' +
        (side < 0 ? '30% 12% 18% 35%' : side > 0 ? '12% 30% 35% 18%' : '13px') +
        ';box-shadow:0 3px 6px #070d2199';
      el.width = el.height = 0;
      el.hidden = true;
      race.insertBefore(el, dash);
      cameras.push({ el, side, ctx: el.getContext('2d', { alpha: false }), due: 0, on: false });
    }
    notice = document.createElement('span');
    notice.id = 'mirrorState';
    notice.hidden = true;
    notice.style.cssText =
      'pointer-events:none;position:fixed;white-space:nowrap;color:#eff9ff;background:#10182ae6;border-radius:9px;text-align:center;font:700 11px/24px Chakra,system-ui';
    race.insertBefore(notice, dash);
    // Watch only dimensions, visibility and anchor changes, never changing
    // speed/RPM values, countdown text or wheel transforms.
    const mo = new MutationObserver((records) => {
      if (!dirty && records.some((r) => r.oldValue !== r.target.getAttribute(r.attributeName)))
        dirty = true;
    });
    const config = {
      attributes: true,
      attributeOldValue: true,
      attributeFilter: ['hidden', 'style', 'class'],
    };
    mo.observe(race, config);
    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            dirty = true;
          })
        : null;
    for (const el of race.querySelectorAll(obstacles + ',#realDock,#tripTools')) {
      mo.observe(el, config);
      ro?.observe(el);
    }
  }
  function hide(m) {
    m.el.hidden = true;
    m.el.style.visibility = 'hidden';
    m.on = false;
    m.due = 0;
    if (m.el.width) m.el.width = m.el.height = 0;
  }
  function clear() {
    if (!active) return;
    for (const m of cameras) hide(m);
    if (lastView) lastView.mirrorFrustum = null;
    notice.hidden = true;
    active = false;
    owner = null;
    lastView = null;
    frame = 0;
    dirty = true;
    skip = false;
  }
  // Reserve occupied HUD rectangles first. Fit glass in the remaining skyline
  // with a preference for its actual side and a clear central driving corridor.
  function layout(g, view, o, mask, warning) {
    const W = innerWidth,
      H = innerHeight;
    const blocks = [];
    for (const el of document.querySelectorAll(obstacles)) {
      const r = el.getBoundingClientRect();
      if (r.width && r.height) blocks.push(r);
    }
    const edge = Math.max(
      6,
      Math.min(W * 0.07, W - document.querySelector('#dash .right').getBoundingClientRect().right),
    );
    const inset = Math.max(6, view.inset || 0);
    function reserve(x, y, w, h) {
      blocks.push({ left: x, top: y, right: x + w, bottom: y + h });
    }
    if (view.rescue) {
      const r = view.rescue;
      reserve(r.left, r.top, r.width, r.height);
    }
    if (mask & 8) reserve(0.345 * W, 0.03 * H, 0.31 * W, 0.14 * H);
    const upper = o.position === 'upper',
      lower = o.position === 'lower';
    const scale = limited(o.size, 100, 60, 150) / 100;
    function fit(side, width, aspect) {
      const targetY = H * (lower ? (side ? 0.36 : 0.22) : upper ? 0.03 : side ? 0.18 : 0.05);
      let best = Infinity,
        chosen;
      for (const k of [1, 0.84, 0.68, 0.54]) {
        const w = Math.round(width * k),
          h = Math.round(w / aspect);
        if (w < (side ? 45 : 65) || h < 22) break;
        const idealX = side < 0 ? edge : side > 0 ? W - edge - w : (W - w) * 0.5;
        const floor = Math.max(inset, targetY);
        const xs = [idealX],
          ys = [floor, inset];
        for (const r of blocks) {
          xs.push(r.left - w - 5, r.right + 5);
          ys.push(r.top - h - 5, r.bottom + 5);
        }
        for (const y of ys) {
          if (y < inset || y + h > (side ? 0.51 : 0.35) * H) continue;
          for (const x of xs) {
            if (x < edge || x + w > W - edge + 0.1) continue;
            if (
              (side < 0 && x + w > W * 0.45) ||
              (side > 0 && x < W * 0.55) ||
              (!side && Math.abs(x - idealX) > W * 0.18)
            )
              continue;
            if (y + h > H * 0.31 && x < W * 0.62 && x + w > W * 0.38) continue;
            const score = Math.abs(x - idealX) + Math.abs(y - floor) + (1 - k) * width * 1.25;
            if (
              score >= best ||
              blocks.some(
                (r) =>
                  x < r.right + 3 && x + w > r.left - 3 && y < r.bottom + 3 && y + h > r.top - 3,
              )
            )
              continue;
            best = score;
            chosen = { x, y, w, h };
          }
        }
      }
      if (chosen) reserve(chosen.x, chosen.y, chosen.w, chosen.h);
      return chosen;
    }
    const place = (el, s) => {
      Object.assign(el.style, {
        left: s.x + 'px',
        top: s.y + 'px',
        width: s.w + 'px',
        height: s.h + 'px',
      });
      el.hidden = false;
    };
    let count = 0;
    for (let i = 0; i < cameras.length; i++) {
      const m = cameras[i],
        el = m.el;
      const desired = m.side ? Math.min(185, W * 0.22, H * 0.3) : Math.min(277, W * 0.34, H * 0.45);
      const aspect = m.side ? 1.9 : 3.05;
      const slot =
        mask & (1 << i) && fit(m.side, Math.max(m.side ? 65 : 94, desired) * scale, aspect);
      if (!slot) {
        if (m.on) hide(m);
        continue;
      }
      if (!m.on) {
        m.due = 0;
        m.on = true;
      }
      m.aspect = slot.w / slot.h;
      count++;
      el.style.border = o.frame === 'plain' ? '1px solid #deedff66' : '3px ridge #76859a';
      el.style.opacity = limited(o.opacity, 100, 35, 100) / 100;
      const brightness = limited(o.brightness, 100, 50, 150);
      el.style.filter = brightness === 100 ? 'none' : 'brightness(' + brightness + '%)';
      place(el, slot);
    }
    if (warning && !count) {
      const slot = fit(0, 145, 6);
      notice.hidden = !slot;
      if (slot) {
        notice.textContent = warning;
        place(notice, slot);
      }
    } else notice.hidden = true;
  }
  function sync(g, view, playing) {
    const o = g?.settings?.vehicleRealism?.mirrors;
    if (
      !playing ||
      !g?.roam ||
      g.mirrorsOff ||
      !g.seated ||
      g.over ||
      !o?.enabled ||
      (o.when === 'cockpit' && !view.cockpit) ||
      (o.when === 'parking' && !g.reverse && Math.abs(g.speed) > 3.34)
    ) {
      clear();
      return;
    }
    if (!notice) mount();
    const covered = !!(
      (g.reverse && (!g.tx || (g.tx.pos === 'R' && g.tx.o.camera))) ||
      g.patrol?.active
    );
    const blocked =
      g.bodyType === 'bus' || g.bodyType === 'van' || g.bodyType === 'truck' || g.ambulance;
    let mask = { all: 7, rear: 1, sides: 6, left: 2, right: 4 }[o.mode] ?? 7;
    if (covered || blocked) mask &= 6;
    const unavail = overhead(g) || !view.cityMesh || view.cityMesh.mirrorFailed;
    if (unavail) mask = 16;
    if (covered) mask |= 8;
    if (view.rescue) mask |= 32;
    if (blocked) mask |= 64;
    if (lastMask !== mask || owner !== g || lastView !== view.cityMesh) {
      dirty = true;
      owner = g;
      lastMask = mask;
      lastView = view.cityMesh;
      for (const m of cameras) m.due = 0;
    }
    active = true;
    if (dirty) {
      dirty = false;
      layout(
        g,
        view,
        o,
        mask,
        unavail ? 'Mirrors require 3D' : blocked && !covered ? 'Use side mirrors' : '',
      );
    }
  }
  // The shared VBO is ordered by feature. Group contiguous triangles into
  // conservative XZ bounding circles. Never duplicate vertices or actor meshes.
  const span = 120;
  function bounds(data, out) {
    const needed = 3 * Math.ceil(data.length / (7 * span));
    if (!out || out.length < needed) out = new Float32Array(needed);
    let n = 0;
    for (let i = 0; i < data.length; ) {
      let x0 = Infinity,
        z0 = Infinity,
        x1 = -Infinity,
        z1 = -Infinity;
      const end = Math.min(i + 7 * span, data.length);
      for (; i < end; i += 7) {
        const x = data[i],
          z = data[i + 2];
        x0 = Math.min(x0, x);
        z0 = Math.min(z0, z);
        x1 = Math.max(x1, x);
        z1 = Math.max(z1, z);
      }
      out[n++] = (x0 + x1) / 2;
      out[n++] = (z0 + z1) / 2;
      out[n++] = 0.5 * Math.hypot(x1 - x0, z1 - z0) + 0.3; // also covers wind sway
    }
    return out;
  }
  class Frustum {
    constructor(mesh) {
      this.gl = mesh.gl;
      this.fixed = mesh.mirrorBounds;
      this.multi = mesh.gl.getExtension('WEBGL_multi_draw');
    }
    prepare(actors) {
      this.dynamic = bounds(actors, this.dynamic);
      const n = Math.max(this.dynamic.length, this.fixed.length) / 3;
      if (this.multi && (!this.starts || this.starts.length < n)) {
        this.starts = new Int32Array(n);
        this.counts = new Int32Array(n);
      }
    }
    aim(angle, f, far, x = anchor.x, z = anchor.z) {
      this.x = x;
      this.z = z;
      this.sn = Math.sin(angle);
      this.cs = Math.cos(angle);
      this.f = f;
      this.far = far;
      this.edge = Math.sqrt(1 + f * f);
    }
    draw(count, fixed) {
      const a = fixed ? this.fixed : this.dynamic,
        gl = this.gl;
      let start = -1,
        runs = 0;
      for (let i = 0, k = 0; i < count; i += span, k += 3) {
        const x = a[k] - this.x,
          z = a[k + 1] - this.z,
          r = a[k + 2],
          depth = x * this.sn + z * this.cs;
        const visible =
          depth + r > 0 &&
          depth - r < this.far &&
          Math.abs(x * this.cs - z * this.sn) * this.f < depth + r * this.edge;
        if (visible && start === -1) start = i;
        if (start >= 0 && (!visible || i + span >= count)) {
          const len = (visible ? count : i) - start;
          if (this.multi) {
            this.starts[runs] = start;
            this.counts[runs] = len;
            runs++;
          } else gl.drawArrays(gl.TRIANGLES, start, len);
          start = -1;
        }
      }
      if (runs) this.multi.multiDrawArraysWEBGL(gl.TRIANGLES, this.starts, 0, this.counts, 0, runs);
    }
  }
  function render(mesh, view, g, actors, draw) {
    if (!active || g.mirrorsOff || owner !== g || mesh !== lastView || mesh.mirrorFailed) return;
    const o = g.settings.vehicleRealism.mirrors,
      now = performance.now();
    const elapsed = now - frame;
    frame = now;
    if (elapsed > 0 && elapsed < 1600) {
      avg = avg * 0.92 + elapsed * 0.08;
      if (++samples === 45) {
        if (avg > 29) tier = Math.max(0, tier - 1);
        if (avg < 19) tier = Math.min(2, tier + 1);
        samples = 0;
      }
    }
    const q =
      g.settings.quality === 'low' || g.settings.batterySaver
        ? 0
        : ({ low: 0, medium: 1, high: 2, ultra: 3 }[o.quality] ?? tier);
    // At sustained low frame rates, alternate a glass update with a normal
    // frame. Rotate fairly and never defer an empty view or a large turn.
    const turning = Math.abs(g.yawRate || 0) > 0.48;
    const throttle = avg > 42 && (q === 0 || o.quality === 'adaptive') && !turning;
    if (throttle && skip && cameras.every((m) => !m.on || m.due)) {
      skip = false;
      return;
    }
    skip = throttle;
    const hz = Math.min(rates[q], limited(o.refreshRate, 15, 5, 30));
    let available = q >= 2 && hz > 20 ? 2 : 1;
    const { gl, canvas } = mesh;
    let frustum;
    for (let step = 0; step < 3 && available; step++) {
      const m = cameras[rotation];
      rotation = (rotation + 1) % 3;
      if (!m.on || m.due > now) continue;
      available--;
      if (!frustum) {
        frustum = mesh.mirrorFrustum ??= new Frustum(mesh);
        frustum.prepare(actors);
      }
      const w = Math.floor(Math.min(widths[q], canvas.width, canvas.height * m.aspect));
      const h = Math.round(w / m.aspect),
        el = m.el;
      if (!w || !h) continue;
      if (el.width !== w || el.height !== h) {
        el.width = w;
        el.height = h;
      }
      const van = g.bodyType === 'van',
        bus = g.bodyType === 'bus';
      const height = bus ? 2.25 : van ? 1.78 : 1.38;
      const dx = m.side * (bus ? 1.31 : van ? 1.19 : 1.11),
        dz = bus ? 2.53 : van ? 1.43 : 0.61;
      const sn = Math.sin(g.yaw),
        cs = Math.cos(g.yaw);
      anchor.x = g.x + cs * dx + sn * dz;
      anchor.z = g.z - sn * dx + cs * dz;
      anchor.lower = g.lower;
      const angle = g.yaw + Math.PI - m.side * 0.53;
      // Negative horizontal focal length cancels the backwards camera's X
      // inversion. Objects on the driver's left remain on the left of the glass.
      const f = 1 / Math.tan((limited(o.fov, 84, 55, 110) * Math.PI) / 360);
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(0, 0, w, h);
      gl.viewport(0, 0, w, h);
      const dark = g.darkness ?? +(g.settings.timeOfDay === 'night');
      gl.clearColor(0.76 - dark * 0.68, 0.47 - dark * 0.35, 0.56 - dark * 0.3, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      mesh.clipBias ??= gl.getUniformLocation(mesh.program, 'clipBias');
      const far = limited(o.distance, 100, 20, 240);
      gl.uniform1f(mesh.clipBias, 0.46 / far - 0.001);
      frustum.aim(angle, f, far);
      draw(w, h, angle, height, -f, f * m.aspect, m.side ? 0.43 : 0.29, anchor, frustum);
      m.ctx.drawImage(canvas, 0, canvas.height - h, w, h, 0, 0, w, h);
      if (!m.due) el.style.visibility = 'visible';
      m.due = now + 1000 / hz - 0.5;
    }
  }
  function cityClip(mesh) {
    const clip = new Frustum(mesh);
    clip.prepare(new Float32Array(0));
    return clip;
  }
  return {
    render,
    sync,
    bounds,
    cityClip,
    failed(mesh) {
      mesh.mirrorFailed = true;
      dirty = true;
    },
  };
})();
