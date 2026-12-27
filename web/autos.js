/**
 * autos.js — Vehicle artwork and colors.
 * Defines the 2D car body drawing data and paint choices.
 * Beginner guide: docs/CODE_GUIDE.md. Script load order is defined in web/index.html.
 */
// Escape City — original projected bodywork. Dimensions are in units of 1/200 car width.
// Each vertex is [across, up, longitudinal parallax] relative to the rear bumper.
(() => {
  'use strict';
  const paints = [
    // sunlit, main, shaded, deep, rim, roof height, roof half-width
    ['#ff9160', '#ff3922', '#c01029', '#690b2d', '#ffc794', 115, 50],
    ['#90faff', '#00ccf7', '#0070b8', '#113484', '#c8ffff', 129, 56],
    ['#fff477', '#ffba12', '#d3670c', '#753115', '#fffbc0', 123, 57],
    ['#efabff', '#aa48ff', '#6920ca', '#330472', '#f6cfff', 113, 49],
    ['#55678d', '#213054', '#10152d', '#090c20', '#bbd4f6', 130, 55],
    ['#8dceff', '#3682e7', '#2147ad', '#112263', '#bde4ff', 135, 53],
    ['#fff37c', '#ffb309', '#cd5b0b', '#833914', '#fff7ce', 130, 55],
    ['#ffffff', '#e5e6fb', '#9fafd5', '#64698c', '#fff', 186, 77],
    ['#6df0df', '#09b9a6', '#027780', '#064464', '#acfff2', 145, 59],
    ['#d2fcf5', '#47bcb2', '#287e89', '#1b4059', '#ebfff1', 186, 77],
  ];
  const ink = '#08091e',
    tire = '#090918',
    black = '#111328',
    grey = '#373855',
    chrome = '#9ba5c6';
  const sides = [-1, 1];
  const finishes = new Map();
  function respray(color) {
    if (finishes.has(color)) return finishes.get(color);
    const rgb = color
      .slice(1)
      .match(/../g)
      .map((x) => parseInt(x, 16));
    const tint = (amount, r, g, b) =>
      '#' +
      [r, g, b]
        .map((channel, i) =>
          Math.round(rgb[i] + (channel - rgb[i]) * amount)
            .toString(16)
            .padStart(2, '0'),
        )
        .join('');
    const palette = [
      tint(0.39, 255, 249, 227),
      color,
      tint(0.39, 15, 18, 67),
      tint(0.72, 6, 6, 34),
      tint(0.72, 255, 255, 245),
    ];
    finishes.set(color, palette);
    return palette;
  }
  window.carArt = function carArt(
    c,
    model,
    x,
    y,
    width,
    yaw = 0,
    time = 0,
    boost = false,
    brake = false,
    damage = 0,
    bodyType = 'car',
    paint,
    indicator = 0,
    headlights = false,
  ) {
    if (!(width > 0)) return;
    const n = bodyType === 'bus' ? 9 : bodyType === 'van' ? 7 : paints[model] ? Number(model) : 0;
    const custom = typeof paint === 'string' && /^#[0-9a-f]{6}$/i.test(paint);
    const [hi, main, shade, deep, rim] = custom ? respray(paint) : paints[n];
    const H = paints[n][5],
      R = paints[n][6];
    const cop = n === 4,
      truck = n === 8,
      bus = n === 9,
      van = n === 7 || bus,
      sport = n < 4,
      fast = n === 0 || n === 3,
      detail = width > 73;
    const spin = Math.max(-1, Math.min(1, yaw)),
      turn = Math.abs(spin);
    const lift = fast ? 66 : truck ? 81 : 76;
    const scale = width / 200;
    c.save();
    c.translate(x, y);
    c.scale(scale / (1 + 0.21 * turn), -scale);
    c.lineJoin = 'round';
    c.lineCap = 'round';
    // Drawing the near side and the far side from one set of body panels.
    let m = 1;
    function pts(v) {
      const a = v[0] * m,
        depth = v[2] || 0;
      return [a + (depth - 17) * spin, v[1] + (v[1] > 2 ? a * spin * 0.041 : 0)];
    }
    function path(poly) {
      c.beginPath();
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i][0] * m,
          depth = poly[i][2] || 0,
          h = poly[i][1];
        const xx = a + (depth - 17) * spin,
          yy = h + (h > 2 ? a * spin * 0.041 : 0);
        if (!i) c.moveTo(xx, yy);
        else c.lineTo(xx, yy);
      }
    }
    function p(fill, poly, stroke, line = 1.45) {
      path(poly);
      c.closePath();
      c.fillStyle = fill;
      c.fill();
      if (stroke) {
        c.strokeStyle = stroke;
        c.lineWidth = line;
        c.stroke();
      }
    }
    function l(col, line, ...poly) {
      path(poly);
      c.lineWidth = line;
      c.strokeStyle = col;
      c.stroke();
    }
    function rect(col, x1, y1, x2, y2, z = 0) {
      p(col, [
        [x1, y1, z],
        [x1, y2, z],
        [x2, y2, z],
        [x2, y1, z],
      ]);
    }
    function disc(col, u, v, rx, ry, z = 0) {
      const a = pts([u, v, z]);
      c.beginPath();
      c.ellipse(a[0], a[1], rx, ry, 0, 0, 6.284);
      c.fillStyle = col;
      c.fill();
    }
    function bloom(col, u, v, r, stretch = 1, z = 0) {
      const a = pts([u, v, z]);
      c.save();
      c.translate(...a);
      c.scale(1, stretch);
      const g = c.createRadialGradient(0, 0, 0.1, 0, 0, r);
      g.addColorStop(0, col + 'e0');
      g.addColorStop(0.3, col + '78');
      g.addColorStop(1, col + '00');
      c.fillStyle = g;
      c.fillRect(-r, -r, 2 * r, 2 * r);
      c.restore();
    }
    function grad(y1, y2, ...colors) {
      const g = c.createLinearGradient(0, y1, 0, y2);
      colors.forEach((col, i) => g.addColorStop(i / (colors.length - 1), col));
      return g;
    }
    const enamel = grad(18, lift, deep, shade, main, main, hi);
    const glass = grad(lift, H - 5, '#0a0d24', '#121529', '#201c49', '#595284');
    const top = grad(lift, H, shade, main, hi);
    const lamp = brake ? '#fff' : '#ffdfaf';
    const light = (col, w, ...nodes) => {
      l('#4a001b', w + 4, ...nodes);
      l('#ff002c', w + 2, ...nodes);
      l(col, w, ...nodes);
    };
    function each(fn) {
      for (m of sides) fn();
      m = 1;
    }
    function rearLights() {
      if (!indicator && !headlights) return;
      each(() => {
        const u = van ? 84 : truck ? 86 : 80,
          v = van ? 60 : truck ? 48 : fast ? 54 : 58;
        if (headlights && !brake) bloom('#ff1835', u, v, van ? 19 : 25, van ? 0.94 : 0.39);
        if (indicator !== 2 && m !== indicator) return;
        bloom('#ffac13', u, v, 36, 0.72);
        rect('#ff9708', u - (van ? 5 : 10), v - 4, u + (van ? 5 : 10), v + 4);
        rect('#fff5a7', u - (van ? 4 : 9), v - 2, u + (van ? 4 : 9), v + 2);
      });
    }
    function scuffs() {
      const amount = Math.max(0, Math.min(3, Number(damage) || 0));
      if (amount < 0.2) return;
      // Three inexpensive, stable damage states move with the bodywork.
      m = 1;
      l('#38223cd9', 3.1, [-81, 35], [-60, 30], [-38, 32]);
      l('#c2b4b09e', 1.1, [-80, 36], [-61, 32], [-42, 34]);
      l('#4b3447', 2, [-77, 41], [-63, 37], [-51, 38]);
      if (amount >= 1.2) {
        p('#1c182a', [
          [-93, 20],
          [-87, 31],
          [-75, 26],
          [-64, 25],
          [-71, 18],
        ]);
        l('#b5a6a8', 1, [-88, 31], [-79, 27], [-64, 25]);
        l('#162035', 1.8, [20, H - 23, 31], [30, H - 30, 28], [24, H - 40, 24], [42, H - 45, 23]);
      }
      if (amount >= 2.2) {
        p('#3d243d', [
          [-92, lift - 7],
          [-84, lift - 5],
          [-74, lift - 9],
          [-83, lift - 17],
          [-91, lift - 15],
        ]);
        l('#b4a5b0', 1.2, [-84, lift - 5], [-83, lift - 13], [-74, lift - 9]);
        l('#34223e', 2.7, [36, 42], [48, 35], [70, 37], [85, 28]);
      }
    }
    function flame(u, v, size = 1) {
      if (!boost) return;
      const f = Math.sin(36 * time + u * m) * 6,
        t = v - (34 + f) * size;
      bloom('#2b80ff', u, v - 6, 19 * size, 1.1);
      p('#463cffae', [
        [u - 10, v],
        [u, t - 9],
        [u + 10, v],
      ]);
      p('#07cfff', [
        [u - 7, v],
        [u, t],
        [u + 7, v],
      ]);
      p('#efffff', [
        [u - 4, v],
        [u, t + 11],
        [u + 4, v],
      ]);
    }
    function pipe(u, v, size = 1) {
      disc(ink, u, v, 10 * size, 8 * size);
      disc(chrome, u, v, 9 * size, 7 * size);
      disc('#303654', u, v - 0.6, 8 * size, 6.3 * size);
      disc('#030314', u, v, 6.6 * size, 5.2 * size);
      disc('#ff6746', u, v, 4.5 * size, 3.6 * size);
      disc('#481336', u, v + 0.6, 4 * size, 3.1 * size);
      flame(u, v, size);
    }
    function plate(u, v, w = 14) {
      rect(ink, u - w - 2, v - 6, u + w + 2, v + 7);
      rect('#cbc8e0', u - w, v - 4, u + w, v + 5);
      if (detail) {
        rect('#525b85', u - w, v + 2, u + w, v + 5);
        for (let i = -w + 4; i < w - 3; i += 3) rect('#353151', u + i, v - 3, u + i + 1.6, v + 1);
      }
    }
    // Running gear. The far axle is visible as the vehicle turns.
    each(() => {
      if (turn > 0.08) {
        disc(tire, 77, 35, 7 + 11 * turn, 23, 50);
        disc('#343653', 80, 35, 2 + 6 * turn, 18, 50);
        disc(ink, 81, 35, 1 + 4 * turn, 14, 50);
        if (detail) l(chrome, 1.2, [82, 49, 50], [83, 35, 51], [82, 22, 50]);
      }
      const w = sport ? 23 : 19;
      p(
        tire,
        [
          [90 - w, 0],
          [93, 0],
          [95, 4],
          [95, 34],
          [89, 49],
          [94 - w, 49],
          [87 - w, 32],
          [87 - w, 5],
        ],
        ink,
        1.5,
      );
      if (detail) {
        rect('#1d1b30', 91 - w, 1, 94 - w, 34);
        rect('#202039', 87, 1, 89, 26);
        for (let i = 4; i < 27; i += 6) l('#24223a', 1.1, [92 - w, i], [101 - w, i + 2], [87, i]);
      }
      if (m * spin > 0.29) {
        disc('#0b0b1c', 93, 23, 8 * turn, 22, 7);
        disc('#404360', 94, 23, 6 * turn, 17, 8);
        disc('#161931', 94, 23, 4 * turn, 14, 9);
      }
    });
    // Projected quarter panels, door cut lines and glass.
    each(() => {
      p(
        grad(10, lift, deep, shade, main, hi),
        [
          [73, 12, 10],
          [78, 9, 44],
          [83, 15, 46],
          [84, 44, 46],
          [88, 55, 53],
          [84, lift - 4, 55],
          [70, lift + 5, 49],
          [54, H - 12, 39],
          [41, H - 2, 33],
          [67, lift, 8],
          [83, 15, 6],
        ],
        ink,
      );
      if (!van) {
        p(
          glass,
          [
            [57, H - 8, 33],
            [65, H - 21, 49],
            [75, lift + 4, 52],
            [61, lift + 3, 20],
            [50, H - 5, 29],
          ],
          ink,
        );
        l(hi, 1.6, [80, lift, 54], [73, lift - 4, 36], [84, lift - 7, 15]);
        p('#121222', [
          [79, 17, 38],
          [78, 22, 17],
          [84, 26, 18],
          [83, 32, 22],
          [82, 18, 42],
        ]);
      }
      if (m * spin > 0.18) {
        p(deep, [
          [88, 41, 12],
          [81, 49, 40],
          [82, 35, 41],
          [89, 24, 13],
        ]);
        p('#15102c', [
          [85, 40, 18],
          [82, 46, 35],
          [83, 40, 35],
          [88, 30, 15],
        ]);
        l(main, 2, [85, 27, 16], [78, 21, 42]);
        if (cop)
          p('#e2f2ff', [
            [83, 64, 42],
            [86, 58, 15],
            [86, 31, 15],
            [84, 35, 42],
          ]);
      }
      if (!van) {
        const b = lift + 6;
        p(
          black,
          [
            [62, b - 7, 41],
            [78, b - 1, 44],
            [83, b + 5, 44],
            [96, b + 4, 44],
            [94, b - 3, 44],
            [81, b - 4, 44],
            [72, b - 9, 41],
          ],
          ink,
          1.5,
        );
        p(cop ? '#d8edff' : main, [
          [80, b + 1, 44],
          [84, b + 6, 44],
          [95, b + 5, 44],
          [94, b, 44],
        ]);
        l(rim, 1, [83, b + 5, 44], [94, b + 4, 44]);
      }
    });
    if (van) {
      p(
        custom
          ? grad(20, 184, deep, shade, main, hi)
          : grad(20, 184, '#7581a9', '#c0c7e4', '#e9f3ff', '#fff'),
        [
          [-92, 19],
          [-92, 145],
          [-87, 179],
          [-79, 186],
          [79, 186],
          [87, 179],
          [92, 145],
          [92, 19],
        ],
        ink,
        2,
      );
      each(() => {
        rect('#5b647d', 86, 55, 97, 104);
        rect(ink, 89, 92, 102, 111);
        p('#99a4bb', [
          [76, 25],
          [88, 52],
          [85, 168],
          [80, 179],
          [74, 162],
        ]);
        l('#5d648c', 2, [0, 28], [0, 175], [70, 175], [74, 168], [74, 29], [3, 29]);
        p(
          glass,
          [
            [7, 93],
            [7, 164],
            [65, 164],
            [69, 160],
            [69, 93],
          ],
          ink,
        );
        p('#394467', [
          [12, 146],
          [12, 160],
          [60, 160],
          [66, 154],
          [66, 121],
        ]);
        rect('#484e75', 8, 75, 21, 81);
        rect(ink, 78, 34, 90, 88);
        rect('#ff313a', 80, 36, 88, 85);
        rect('#fff1b9', 80, 56, 88, 64);
        l('#f9fcff', 2, [3, 92], [70, 92]);
      });
      rect('#222442', -94, 14, 94, 31);
      rect(ink, -92, 12, 92, 19);
      plate(-36, 47);
      rect(brake ? '#fff1c0' : '#e81c3e', -16, 175, 16, 182);
      if (bus) {
        rect(main, -90, 83, 90, 91);
        rect(deep, -88, 88, 88, 145);
        rect('#162f44', -83, 93, 83, 150);
        rect('#50868f', -76, 100, 76, 143);
        rect('#162736', -73, 158, 73, 176);
        for (let k = -57; k < 60; k += 7) rect('#ffe896', k, 164, k + 4, 170);
        rect('#e6f4db', -20, 41, 20, 55);
        rect('#174a54', -88, 60, 88, 77);
        for (let k = -66; k <= 66; k += 13) l('#102f43', 3, [k, 64], [k, 73]);
        each(() => {
          rect(brake ? '#fff2bb' : '#ff3a4e', 80, 38, 89, 76);
          if (brake) bloom('#ff1c39', 84, 57, 30, 0.7);
        });
      } else if (brake) each(() => bloom('#ff1c39', 84, 59, 24, 0.8));
      scuffs();
      rearLights();
      c.restore();
      return;
    }
    const Z = truck ? 45 : 31;
    const roof = [
      [-84, lift - 2, 8],
      [-R - 7, H - 8, Z],
      [-R, H - 2, Z],
      [-R + 13, H, Z + 7],
      [R - 13, H, Z + 7],
      [R, H - 2, Z],
      [R + 7, H - 8, Z],
      [84, lift - 2, 8],
    ];
    p(top, roof, ink, 2);
    p(rim, [
      [-R - 4, H - 6, Z],
      [-R, H - 2, Z],
      [-R + 11, H - 1, Z + 6],
      [R - 15, H - 1, Z + 6],
      [R, H - 3, Z],
      [0, H - 4, Z + 6],
    ]);
    if (n === 2) each(() => rect(black, 2, H - 13, 16, H - 1, Z));
    const glassH = H - (fast ? 15 : 11),
      B = truck ? lift + 10 : lift + 4;
    p(
      glass,
      [
        [-R + 1, glassH, Z],
        [-R + 8, glassH + 3, Z],
        [R - 8, glassH + 3, Z],
        [R - 1, glassH, Z],
        [68, B, 14],
        [-68, B, 14],
      ],
      ink,
      2,
    );
    p('#514b7a', [
      [-R + 2, glassH, Z],
      [-R + 10, glassH + 2, Z],
      [R - 8, glassH + 2, Z],
      [R - 2, glassH, Z],
      [56, B + 8, 17],
      [1, B + 12, 22],
    ]);
    p('#847ba3', [
      [-R + 2, glassH, Z],
      [-R + 20, glassH + 1, Z],
      [R - 7, glassH + 1, Z],
      [R - 7, glassH - 2, Z],
      [-R + 26, glassH - 2, Z],
    ]);
    p('#ffacbd50', [
      [-R, glassH - 3, Z],
      [-R + 15, glassH - 5, Z],
      [-42, B + 2, 14],
      [-64, B + 2, 14],
    ]);
    each(() => {
      p('#0a1024', [
        [24, B + 1, 14],
        [26, B + 12, 19],
        [39, B + 14, 20],
        [44, B + 2, 14],
      ]);
      p(hi, [
        [R + 3, H - 6, Z],
        [R + 8, H - 10, Z],
        [84, lift, 8],
        [74, lift + 3, 11],
      ]);
      l(rim, 1.8, [R + 7, H - 11, Z], [79, lift + 4, 10]);
    });
    if (fast) {
      for (let j = 0; j < 4; j++) {
        const lft = 54 - j * 5,
          z = 13 + j * 3,
          h = B + j * 5;
        rect(ink, -lft, h, lft, h + 4, z);
        l('#56576f', 1, [-lft, h + 4, z], [lft, h + 4, z]);
      }
    } else if (!cop) rect('#ff3335', -14, B + 2, 14, B + 5, 15);
    if (n === 6 || cop) {
      const w = cop ? 44 : 24,
        z = 34,
        h = H - 2;
      p(ink, [
        [-w - 2, h, z],
        [-w, h + 13, z],
        [w, h + 13, z],
        [w + 2, h, z],
      ]);
      if (cop) {
        each(() => {
          const col = m < 0 ? '#ff203d' : '#2e9aff',
            hot = m * Math.sin(time * 19) > 0;
          rect(col, 3, h + 3, w - 1, h + 11, z);
          if (hot) {
            bloom(col, 22, h + 7, 47, 0.7, z);
            bloom(col, 27, H - 19, 37, 1, z);
            rect('#fff', 8, h + 5, 39, h + 10, z);
            l(col, 1.5, [0, h + 6, z], [68, h + 6, z]);
          }
        });
      } else {
        rect('#ffd629', -w + 2, h + 3, w - 2, h + 11, z);
        for (let i = -18; i < 18; i += 6) rect(ink, i, h + 4, i + 4, h + 9, z);
      }
    }
    if (truck) {
      p(ink, [
        [-85, 72],
        [-71, 96, 30],
        [71, 96, 30],
        [85, 72],
      ]);
      p('#252c44', [
        [-82, 70],
        [-70, 90, 27],
        [70, 90, 27],
        [82, 70],
      ]);
      for (let i = -64; i < 72; i += 14) l(ink, 4, [i, 72], [i * 0.85, 88, 25]);
      each(() =>
        p(hi, [
          [82, 70],
          [94, 76],
          [79, 97, 28],
          [70, 97, 28],
        ]),
      );
    }
    const d = lift;
    p(
      enamel,
      [
        [-93, 15],
        [-97, 23],
        [-98, d - 9],
        [-91, d + 2, 5],
        [-77, d + 7, 12],
        [-56, d + 4, 15],
        [56, d + 4, 15],
        [77, d + 7, 12],
        [91, d + 2, 5],
        [98, d - 9],
        [97, 23],
        [93, 15],
      ],
      ink,
      2.2,
    );
    each(() => {
      p(hi, [
        [60, d + 2, 10],
        [75, d + 7, 12],
        [91, d + 2, 5],
        [96, d - 6],
        [84, d - 1],
        [63, d - 2],
      ]);
      p('#fff0d9', [
        [73, d + 6, 12],
        [83, d + 4, 9],
        [94, d - 2, 2],
        [83, d + 2, 5],
      ]);
      p(shade, [
        [91, 18],
        [97, 24],
        [97, d - 8],
        [93, d - 3],
        [89, d - 12],
      ]);
      p(deep, [
        [83, 20],
        [90, 27],
        [94, 43],
        [95, 19],
      ]);
    });
    p(
      black,
      [
        [-94, 15],
        [-94, 20],
        [-51, 24],
        [-37, 33],
        [37, 33],
        [51, 24],
        [94, 20],
        [94, 15],
        [82, 11],
        [34, 9],
        [-34, 9],
        [-82, 11],
      ],
      ink,
    );
    rect(ink, -85, 9, 85, 13);
    if (n === 0) {
      // Vector — floating rear wing, slotted deck, split arrow LEDs.
      p('#0a0b1b', [
        [-95, 61],
        [-76, 63],
        [-43, 56],
        [43, 56],
        [76, 63],
        [95, 61],
        [87, 42],
        [42, 37],
        [-42, 37],
        [-87, 42],
      ]);
      p(deep, [
        [-61, 65, 5],
        [61, 65, 5],
        [46, 56],
        [-46, 56],
      ]);
      p(black, [
        [-43, 62, 4],
        [43, 62, 4],
        [34, 56],
        [-34, 56],
      ]);
      each(() => {
        p('#303047', [
          [13, 53],
          [54, 53],
          [80, 52],
          [78, 44],
          [39, 41],
          [16, 42],
        ]);
        if (detail) for (let i = 0; i < 10; i++) l(ink, 2, [22 + i * 5, 43], [27 + i * 5, 53]);
        p('#ff002a', [
          [12, 51],
          [43, 55],
          [77, 61],
          [94, 60],
          [88, 52],
          [78, 51],
          [81, 55],
          [43, 50],
        ]);
        light(lamp, 2.4, [16, 52], [44, 53], [77, 59], [91, 59], [86, 54]);
        l('#ff4141', 2.2, [42, 47], [72, 50]);
        bloom('#ff1645', 71, 56, brake ? 47 : 25, brake ? 0.5 : 0.27);
        if (brake) l('#fffcb3', 3.5, [17, 52], [44, 53], [77, 59], [90, 59]);
        p('#08091d', [
          [91, 45],
          [85, 36],
          [65, 31],
          [52, 31],
          [45, 21],
          [89, 21],
          [94, 27],
        ]);
        p('#3f4057', [
          [80, 35],
          [90, 40],
          [88, 27],
          [69, 27],
        ]);
        l('#121126', 2, [73, 30], [89, 34]);
        p(main, [
          [42, 34],
          [68, 35],
          [91, 43],
          [80, 36],
          [57, 31],
          [45, 19],
          [36, 16],
        ]);
        l(hi, 1.8, [44, 34], [73, 36], [87, 41]);
        l('#fd2e32', 2, [47, 16], [91, 17], [96, 20]);
        l('#595771', 2, [18, 25], [17, 13], [15, 10]);
        l('#414462', 2, [8, 25], [7, 11]);
        pipe(32, 22);
        p(ink, [
          [51, 63],
          [58, 63],
          [60, 79],
          [54, 79],
        ]);
        p(grey, [
          [54, 73],
          [57, 74],
          [56, 67],
        ]);
      });
      p(
        black,
        [
          [-90, 82, 5],
          [-76, 85, 5],
          [-44, 81, 5],
          [44, 81, 5],
          [76, 85, 5],
          [90, 82, 5],
          [87, 77, 3],
          [41, 75, 3],
          [-41, 75, 3],
          [-87, 77, 3],
        ],
        ink,
        1.4,
      );
      l(hi, 2, [-88, 82, 5], [-76, 84, 5], [-44, 80, 5], [44, 80, 5], [76, 84, 5], [88, 82, 5]);
      each(() =>
        p(
          main,
          [
            [82, 75, 3],
            [90, 74, 3],
            [91, 86, 5],
            [86, 86, 5],
          ],
          ink,
        ),
      );
      p(rim, [
        [-6, 48],
        [6, 48],
        [0, 42],
      ]);
      rect('#a4a6be', -11, 27, 11, 32);
    } else if (n === 1) {
      p(ink, [
        [-96, 68],
        [-47, 70],
        [-36, 62],
        [36, 62],
        [47, 70],
        [96, 68],
        [90, 43],
        [43, 43],
        [34, 50],
        [-34, 50],
        [-43, 43],
        [-90, 43],
      ]);
      rect('#363551', -32, 52, 32, 59);
      l(hi, 2, [-91, 71], [-53, 73], [53, 73], [91, 71]);
      plate(0, 40, 17);
      each(() => {
        for (const i of [54, 78]) {
          disc('#621733', i, 56, 11, 11);
          disc('#ff023c', i, 56, 9.8, 9.8);
          disc(lamp, i, 56, 8.3, 8.3);
          disc('#ff0c42', i, 56, 6.2, 6.2);
          disc(brake ? '#ffd2a2' : '#771337', i, 56, 4, 4);
          bloom('#ff2140', i, 56, brake ? 27 : 14, 0.82);
        }
        p(ink, [
          [94, 41],
          [79, 37],
          [71, 27],
          [90, 24],
        ]);
        l('#e4faff', 1.5, [89, 39], [56, 36], [35, 33]);
        p(black, [
          [38, 22],
          [57, 34],
          [74, 34],
          [65, 19],
        ]);
        l('#15e2fd', 2, [72, 15], [89, 15], [95, 20]);
        pipe(55, 21, 1.11);
        p(ink, [
          [50, 73],
          [61, 72],
          [63, 99],
          [56, 99],
        ]);
        p(chrome, [
          [55, 75],
          [57, 78],
          [60, 95],
        ]);
      });
      p(ink, [
        [-88, 93, 6],
        [-92, 106, 7],
        [-81, 107, 7],
        [-80, 103, 6],
        [80, 103, 6],
        [81, 107, 7],
        [92, 106, 7],
        [88, 93, 6],
        [80, 92, 6],
        [79, 96, 6],
        [-79, 96, 6],
        [-80, 92, 6],
      ]);
      rect(main, -86, 99, 86, 103, 6);
      rect(rim, -82, 102, 82, 103, 6);
    } else if (n === 2) {
      each(() =>
        p(black, [
          [2, 27],
          [16, 27],
          [16, 80, 15],
          [2, 80, 15],
        ]),
      );
      rect(ink, -88, 73, 88, 80, 5);
      p(ink, [
        [-94, 69],
        [94, 69],
        [91, 40],
        [40, 40],
        [31, 44],
        [-31, 44],
        [-40, 40],
        [-91, 40],
      ]);
      rect('#25253e', -40, 49, 40, 62);
      each(() => {
        for (let i = 0; i < 3; i++) {
          const u = 48 + 14 * i;
          p('#ff0737', [
            [u, 44],
            [u + 7, 44],
            [u + 12, 65],
            [u + 3, 65],
          ]);
          l(lamp, 3, [u + 4, 48], [u + 7, 62]);
          if (brake) bloom('#ff2418', u, 54, 19, 0.8);
        }
        p(deep, [
          [38, 33],
          [91, 37],
          [88, 28],
          [78, 25],
          [46, 25],
        ]);
        rect('#f5a214', 55, 31, 85, 34);
        pipe(60, 20, 0.84);
        pipe(76, 20, 0.84);
        l(hi, 2, [28, 37], [88, 38]);
      });
      plate(0, 31, 14);
    } else if (n === 3) {
      p(ink, [
        [-97, 62],
        [-73, 67],
        [-35, 61],
        [35, 61],
        [73, 67],
        [97, 62],
        [90, 39],
        [65, 28],
        [31, 31],
        [17, 44],
        [-17, 44],
        [-31, 31],
        [-65, 28],
        [-90, 39],
      ]);
      each(() => {
        p('#37304f', [
          [14, 55],
          [66, 56],
          [76, 50],
          [64, 42],
          [31, 42],
        ]);
        p('#0c0e24', [
          [19, 54],
          [65, 49],
          [50, 44],
          [33, 45],
        ]);
        light(brake ? '#ffffd2' : '#ffbcff', 2.8, [0, 55], [37, 56], [78, 62], [92, 59], [77, 48]);
        l('#fc31b1', 3, [31, 38], [56, 35], [80, 42]);
        l('#5cfaff', 2.4, [35, 16], [67, 18], [93, 38]);
        p(main, [
          [97, 51],
          [88, 47],
          [72, 30],
          [31, 33],
          [39, 24],
          [77, 25],
          [93, 36],
        ]);
        p(rim, [
          [71, 30],
          [96, 50],
          [91, 42],
        ]);
        bloom('#ff14a1', 73, 59, brake ? 43 : 24, 0.4);
        pipe(12, 24, 0.91);
      });
      p(ink, [
        [-13, 43],
        [13, 43],
        [6, 34],
        [-6, 34],
      ]);
      rect('#05edff', -8, 37, 8, 40);
    } else if (cop) {
      p('#dfe6fc', [
        [-92, 74],
        [92, 74],
        [98, 67],
        [97, 30],
        [81, 23],
        [-81, 23],
        [-97, 30],
        [-98, 67],
      ]);
      p(black, [
        [-76, 78, 13],
        [76, 78, 13],
        [50, 64],
        [-50, 64],
      ]);
      p('#51526e', [
        [-66, 78, 13],
        [66, 78, 13],
        [47, 73],
        [12, 73],
      ]);
      p(ink, [
        [-93, 64],
        [93, 64],
        [88, 44],
        [52, 42],
        [41, 32],
        [-41, 32],
        [-52, 42],
        [-88, 44],
      ]);
      rect('#28273e', -41, 36, 41, 59);
      for (let i = 0; i < 4; i++) rect(ink, -41, 37 + i * 6, 41, 40 + i * 6);
      each(() => {
        p('#a3c7dd', [
          [48, 59],
          [89, 60],
          [85, 48],
          [57, 48],
        ]);
        l('#fff', 5, [53, 56], [85, 57], [82, 52]);
        bloom('#cbfcff', 70, 54, 25, 0.48);
        rect(black, 59, 25, 92, 38);
        rect('#fffed8', 66, 30, 81, 34);
        const col = m * Math.sin(time * 19) > 0 ? '#e0f3ff' : m < 0 ? '#f71434' : '#028aff';
        rect(col, 14, 46, 34, 54);
        l('#555870', 7, [41, 17], [39, 61]);
        l(ink, 5, [43, 17], [41, 61]);
      });
      rect(ink, -54, 23, 54, 29);
    } else {
      if (truck) {
        rect(shade, -77, 29, 77, 78);
        rect(enamel, -75, 31, 75, 76);
        rect(ink, -16, 64, 16, 71);
        each(() => {
          rect(ink, 78, 31, 95, 73);
          rect('#e22c40', 80, 33, 93, 71);
          rect('#ffdec6', 81, 45, 92, 49);
        });
        rect(chrome, -93, 18, 93, 29);
        plate(0, 22, 15);
      } else {
        each(() => {
          p(
            '#960d2b',
            [
              [37, 62],
              [87, 69],
              [96, 66],
              [93, 47],
              [69, 47],
              [45, 52],
            ],
            ink,
          );
          l('#ff3448', 5, [42, 60], [87, 66], [92, 64], [89, 54]);
          l('#ffcfad', 2, [42, 60], [88, 65]);
          l('#deebff', 3, [50, 56], [70, 54]);
          p(shade, [
            [36, 40],
            [85, 43],
            [94, 38],
            [45, 31],
          ]);
          rect('#fb3140', 68, 27, 89, 32);
          if (n === 6)
            for (let i = 0; i < 5; i++)
              rect(ink, 39 + i * 10, 35 + (i % 2) * 5, 44 + i * 10, 40 + (i % 2) * 5);
        });
        rect(deep, -27, 35, 27, 55);
        plate(0, 45, 16);
        l(chrome, 3, [-26, 61], [26, 61]);
      }
    }
    scuffs();
    rearLights();
    c.restore();
  };
})();
