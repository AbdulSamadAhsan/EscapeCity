/**
 * cityscene.js — City scenery.
 * Draws visual details surrounding roads and buildings.
 * Beginner guide: docs/CODE_GUIDE.md. Script load order is defined in web/index.html.
 */
// Free Roam street furniture and local actors. No changes to map coordinates.
const CityScene = (() => {
  const near = (g, x, z, r) => Math.hypot(g.x - x, g.z - z) < r;
  const ink = 0x18243a,
    white = 0xf2f6ec,
    glass = 0x24506d,
    red = 0xf14543,
    yellow = 0xffce44;
  const trainZ = (t) => 505 + 6.5 * (t - 2);
  function draw(b, g, add, range) {
    const a = g.cityLife;
    for (const p of CityLife.sites) {
      if (range(p) > 10000 || p.id === 'railstop') continue;
      const side = p.x > 40 ? -1 : Math.sign(p.x);
      const x = p.x + side * 5.8;
      add(
        { x, z: p.z, yaw: (-side * Math.PI) / 2 },
        b.mesh('site' + p.id, (box) => {
          box(0, 0, -0.55, 5.2, 3.45, 2.2, ink);
          box(0, 3.3, -0.1, 5.55, 0.38, 3.5, p.color);
          box(0, 0.1, 0.59, 4.8, 2.82, 0.13, glass);
          for (const s of [-1, 1]) {
            box(s * 0.81, 0, 0.74, 0.09, 2.8, 0.08, white);
            box(s * 1.58, 0.9, 0.71, 1.37, 1.4, 0.1, 0xffce98);
          }
          box(0, 2.75, 0.9, 4.9, 0.45, 0.35, p.color);
          if (p.id === 'precinct' || p.id === 'firehall') {
            box(0, 3.55, 0.85, 0.95, 0.87, 0.12, p.color, 0.65);
            box(0, 3.88, 0.93, 0.59, 0.13, 0.05, white);
            box(0, 3.73, 0.94, 0.13, 0.43, 0.05, white);
          }
        }),
      );
    }
    if (!a?.enabled) return;
    if (near(g, 0, 36, 80))
      add(
        { x: 0, z: 36, yaw: 0 },
        b.mesh('school-bump', (box) => {
          for (let j = -9; j < 10; j++)
            box(j, 0.025, 0, 0.99, 0.09, 1.04, j % 2 ? yellow : ink, 0.87);
        }),
      );
    if (near(g, 0, -48, 100)) {
      add(
        { x: 0, z: -48, yaw: 0 },
        b.mesh('walkway', (box) => {
          box(0, 5.65, 0, 29, 0.36, 2.25, 0x6e819d);
          for (const s of [-1, 1]) {
            box(14 * s, 0, 0, 0.49, 5.7, 1.83, ink);
            box(0, 6.88, s * 1.03, 29, 0.12, 0.12, yellow);
            for (let i = -14; i <= 14; i += 2) box(i, 6, s * 1.03, 0.08, 0.94, 0.09, ink);
            for (let i = 0; i < 30; i++)
              box(13.45 * s, 0, s * (1.25 + i * 0.31), 1.88, 6 - i * 0.2, 0.32, 0x748ba4);
          }
        }),
      );
      for (let i = 0; i < 3; i++) {
        const n = (g.t * 1.5 + i * 23) % 92,
          q = n < 46 ? n : 92 - n,
          x = Math.max(-13.45, Math.min(13.45, q - 23));
        const z = -48 + Math.sign(x) * Math.max(0, Math.abs(q - 23) - 13.45);
        const p = {
          x,
          z,
          lift: Math.max(0.05, 6 - Math.max(0, Math.abs(q - 23) - 13.45) * 0.627),
          yaw: (Math.abs(x) < 13.45 ? Math.PI / 2 : 0) + (n >= 46 ? Math.PI : 0),
          tint: i,
          stride: n * 4,
        };
        add(p, b.human(p, false));
      }
    }
    if (near(g, 106, 546, 120)) {
      const closed = a.rail > 0;
      add(
        { x: 106, z: 546, yaw: 0 },
        b.mesh('rails' + closed, (box) => {
          for (let i = -35; i < 40; i += 2) box(0, 0.022, i, 3, 0.03, 0.28, 0x80564a);
          for (const s of [-1, 1]) {
            box(s * 0.82, 0.054, 1, 0.105, 0.046, 77, 0xa1aabc);
            box(s * 5.5, 0, s * 10, 0.54, 2.2, 0.54, ink);
            box(s * 5.5, 2.21, s * 10, 0.56, 0.44, 0.56, closed ? red : 0x42eb85);
            for (let i = 0; i < 10; i++)
              box(
                s * 5.5,
                closed ? 1.1 : 1.1 + i * 0.57,
                s * (closed ? 9.5 - i : 10),
                0.18,
                closed ? 0.22 : 0.58,
                closed ? 1 : 0.2,
                i % 2 ? white : red,
              );
          }
        }),
      );
      if (a.rail > 2 && a.rail < 15)
        for (let n = 0; n < 2; n++) {
          const z = trainZ(a.rail) - n * 12.5;
          if (z < 506 || z > 585) continue;
          add(
            { x: 106, z, yaw: 0 },
            b.mesh('commuter', (box) => {
              box(0, 0.28, 0, 2.65, 2.9, 12, white);
              box(0, 1.48, 0, 2.7, 0.25, 12.06, red);
              box(0, 1.85, 6.03, 2.37, 1, 0.1, glass);
              for (const s of [-1, 1])
                for (let i = -5; i <= 5; i += 2) {
                  box(1.33 * s, 1.83, i, 0.12, 1, 1.61, glass);
                  box(0.85 * s, 0.08, i, 0.26, 0.5, 0.69, ink);
                }
            }),
          );
        }
    }
    if (a.fire && a.fireUnit) {
      const v = a.fireUnit;
      if (range(v) < 16000)
        add(
          v,
          b.mesh('firetruck' + (Math.floor(g.t * 4) % 2), (box) => {
            box(0, 0.44, 0, 2.32, 1.93, 5.6, red);
            box(0, 0.85, 0, 2.38, 0.19, 5.62, white);
            box(0, 1.57, 2.79, 2.18, 0.7, 0.09, glass);
            for (const s of [-1, 1]) {
              box(s * 0.56, 2.37, 1.88, 0.85, 0.23, 0.4, Math.sin(g.t * 12) * s > 0 ? white : red);
              box(s * 0.68, 2.53, -0.6, 0.11, 0.14, 4.55, white);
              for (const j of [-1.76, 1.76]) box(1.03 * s, 0.08, j, 0.45, 0.78, 0.86, ink);
            }
            for (let j = -2.65; j < 1.6; j += 0.4) box(0, 2.55, j, 1.38, 0.09, 0.075, white);
          }),
        );
      if (a.fire < 23 && near(g, 71, -42, 105)) {
        const t = Math.floor(g.t * 5) % 4;
        add(
          { x: 71, z: -42, yaw: 0 },
          b.mesh('call' + t, (box) => {
            box(0, 0, 0, 1.35, 0.93, 1.2, ink);
            for (let i = 0; i < 5; i++)
              box(
                i * 0.28 - 0.55,
                0.85,
                0.13 * (i % 2),
                0.54,
                1.1 + ((t + i) % 4) * 0.57,
                0.47,
                i % 2 ? yellow : 0xff5d24,
                0.16,
              );
          }),
        );
        if (a.fire > 11.2) {
          const p = {
            x: 73.7,
            z: -41,
            yaw: -2,
            tint: 6,
            stride: 0,
            idle: true,
            traffic: true,
            repairing: true,
          };
          add(p, b.human(p));
          add(
            p,
            b.mesh('hose' + t, (box) => {
              for (let j = 0; j < 15; j++)
                box(0, 1 + 0.47 * Math.sin(j * 0.18), 0.5 + 0.16 * j, 0.08, 0.085, 0.16, 0xb0faff);
            }),
          );
        }
      }
    }
    if (near(g, 20, -17, 65)) {
      const n = g.t * 0.4;
      add(
        { x: 22 + Math.cos(n) * 5, z: -17 + Math.sin(n) * 5, yaw: -n },
        b.mesh('park-dog' + (Math.floor(g.t * 6) % 2), (box) => {
          box(0, 0.29, 0, 0.29, 0.31, 0.7, 0xc88042);
          box(0, 0.48, 0.35, 0.32, 0.33, 0.31, 0xecbb83);
          for (const s of [-1, 1]) {
            box(0.13 * s, 0.67, 0.35, 0.09, 0.24, 0.13, 0x623a2c);
            for (const k of [-1, 1])
              box(
                0.105 * s,
                0,
                k * 0.23 + s * Math.sign(Math.sin(g.t * 6)) * 0.06,
                0.085,
                0.31,
                0.09,
                0xa3623c,
              );
          }
        }),
      );
    }
    if (!g.settings?.reducedMotion && g.settings?.quality !== 'low')
      for (let j = 0; j < 4; j++) {
        const t = g.t * 0.23 + j * 0.16;
        add(
          { x: 34 * Math.cos(t), z: 32 * Math.sin(t), lift: 12 + j * 0.45, yaw: -t },
          b.mesh('pigeon' + (Math.floor(t * 24) % 2), (box) => {
            box(0, 0, 0, 0.16, 0.16, 0.4, ink);
            for (const s of [-1, 1])
              box(s * 0.24, Math.sin(t * 24) > 0 ? 0.1 : 0, 0, 0.38, 0.056, 0.16, ink);
          }),
        );
      }
  }
  function vehicle(b, g, v) {
    if (
      !g.cityLife?.enabled ||
      v.service ||
      v.flagged ||
      v.bodyType !== 'car' ||
      v.highway ||
      v.loop
    )
      return;
    const type = v.route % 20;
    if (type === 0) return b.auto({ ...v, car: 4, flash: 0, pulse: false }, false);
    if (type > 4) return;
    return b.mesh('city-vehicle' + type, (box) => {
      const wheel = (x, z, r) => {
        for (let i = 0; i < 12; i++)
          box(
            x,
            r + 0.02 + Math.cos((i * Math.PI) / 6) * r,
            z + r * Math.sin((i * Math.PI) / 6),
            0.11,
            0.14,
            0.14,
            ink,
          );
      };
      if (type === 4) {
        box(0, 0.4, 1.13, 1.94, 1.9, 1.6, 0x358caa);
        box(0, 1.52, 1.92, 1.73, 0.6, 0.08, glass);
        box(0, 0.42, -0.82, 1.98, 2.09, 2.35, 0xd6dabf);
        for (const s of [-1, 1]) for (const k of [-1, 1]) wheel(s * 0.93, k * 1.31, 0.35);
        return;
      }
      for (const s of [-1, 1]) wheel(0, 0.8 * s, type === 2 ? 0.34 : 0.28);
      box(0, 0.5, 0, 0.13, 0.1, 1.61, ink);
      box(0, 0.45, 0.7, 0.07, 0.69, 0.11, ink);
      box(0, 1.09, 0.7, 0.64, 0.06, 0.06, ink);
      box(0, 0.74, -0.2, 0.28, 0.08, 0.47, ink);
      if (type !== 2) box(0, 0.32, 0.11, 0.47, 0.49, 0.9, type === 3 ? yellow : 0xe95239);
      box(0, 0.85, -0.12, 0.4, 0.65, 0.37, 0x34518d);
      box(0, 1.5, -0.05, 0.28, 0.28, 0.29, type === 1 ? red : 0xcd884e);
      for (const s of [-1, 1]) {
        box(s * 0.22, 1.16, 0.31, 0.11, 0.13, 0.74, 0x34518d);
        box(s * 0.16, 0.35, 0.13, 0.13, 0.55, 0.24, ink);
        if (type === 3) {
          wheel(s * 0.58, -0.78, 0.31);
          box(0.65 * s, 0.52, -0.43, 0.08, 1.32, 1.3, 0x19a575);
        }
      }
      if (type === 3) {
        box(0, 1.83, -0.06, 1.44, 0.16, 1.94, yellow);
        box(0, 0.34, -1.07, 1.37, 1.48, 0.16, 0x16836d);
      }
    });
  }
  function map(c, g, visible) {
    const a = g.cityLife;
    if (!a?.enabled) return;
    c.save();
    c.fillStyle = '#ffcb57';
    if (visible(0, 36)) c.fillRect(-10, 35.6, 20, 0.8);
    if (visible(106, 546)) {
      c.fillStyle = '#738691';
      c.fillRect(105, 508, 2, 74);
      if (a.rail) {
        c.fillStyle = '#ff4d4d';
        c.fillRect(100, 535, 1, 22);
        c.fillRect(111, 535, 1, 22);
        if (a.rail > 2) c.fillRect(104.5, trainZ(a.rail) - 18, 3, 24);
      }
    }
    if (a.fireUnit) {
      c.fillStyle = '#ff4f41';
      c.fillRect(a.fireUnit.x - 1, a.fireUnit.z - 2.5, 2, 5);
    }
    c.restore();
  }
  function effects(view, g) {
    const a = g.cityLife;
    if (!a) return;
    const { c, w, h } = view;
    if (view.cockpit && a.window < 1) {
      c.save();
      c.fillStyle = '#89daf323';
      for (const s of [0, 0.95])
        c.fillRect(w * s, h * (0.12 + 0.6 * a.window), w * 0.05, h * 0.6 * (1 - a.window));
      c.restore();
    }
    if (
      !view.cityMesh ||
      view.cockpit ||
      !g.seated ||
      g.settings?.reducedMotion ||
      !g.settings?.rain ||
      g.speed < 7 ||
      g.living?.weatherFX === false
    )
      return;
    c.save();
    c.fillStyle = '#cff5ff77';
    const u = view.playerFrame?.width || view.lane * 0.715,
      y = view.playerFrame?.ground || view.ground;
    for (const s of [-1, 1])
      for (let i = 0; i < 13; i++) {
        const f = (g.t * 2.9 + i * 0.314) % 1;
        c.fillRect(
          w * 0.5 + s * u * (0.42 + 0.22 * f),
          y - u * 0.1 * Math.sin(f * Math.PI),
          1 + 3 * f,
          2 + 2 * f,
        );
      }
    c.restore();
  }
  return { draw, vehicle, map, effects };
})();
