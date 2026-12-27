/**
 * north.js — Northern city area.
 * Defines northern Free Roam district behavior.
 * Beginner guide: docs/CODE_GUIDE.md. Script load order is defined in web/index.html.
 */
// North Beacon uses the existing coordinate system and both island approaches.
// Each scenery cell shares a cached mesh and a matching collision footprint.
globalThis.North = (() => {
  const stops = [
    {
      id: 'airport',
      name: 'Beacon Airfield',
      x: 84,
      z: 798,
      info: 'Passenger terminal · North Beacon',
    },
    { id: 'beach', name: 'Shell Beach', x: 196, z: 658, info: 'East shore promenade' },
    { id: 'pines', name: 'Pine Reserve', x: 8, z: 722, info: 'Forest trail entrance' },
    { id: 'campus', name: 'Beacon College', x: 84, z: 674, info: 'Campus entrance' },
  ];
  const objects = [
    { type: 'terminal', x: 84, z: 824, w: 34, d: 10, h: 11 },
    { type: 'tower', x: 135, z: 824, w: 5, d: 5, h: 26 },
    { type: 'campus', x: 84, z: 701, w: 26, d: 12, h: 14 },
    { type: 'campus', x: 84, z: 750, w: 26, d: 12, h: 14 },
  ];
  for (const x of [-34, -20, 25, 41, 126, 144])
    for (let z = 693; z <= 764; z += 14) {
      objects.push({
        type: 'pine',
        x: x + 3 * Math.sin(z),
        z: z + 2 * Math.cos(x),
        w: 0.4,
        d: 0.4,
        h: 9,
      });
    }
  const cells = new Map();
  for (const o of objects) {
    const id = Math.floor(o.x / 64) + ',' + Math.floor(o.z / 64);
    if (!cells.has(id)) cells.set(id, []);
    cells.get(id).push(o);
  }
  function solid(x, z, r) {
    return (
      x < -54 + r ||
      x > 222 - r ||
      z > 850 - r ||
      objects.some((o) => Math.abs(x - o.x) < o.w + r && Math.abs(z - o.z) < o.d + r)
    );
  }
  function surface(x, z) {
    return Math.min(Math.abs(x), Math.abs(x - 168), Math.abs(z - 666), Math.abs(z - 790)) < 11
      ? 'road'
      : x > 182
        ? 'pavement'
        : 'grass';
  }
  function draw(c) {
    c.fillStyle = '#57856b';
    c.fillRect(-54, 610, 276, 240);
    c.fillStyle = '#e2b989';
    c.fillRect(182, 610, 40, 240);
    c.fillStyle = '#91d9d6';
    c.fillRect(218, 610, 4, 240);
    c.fillStyle = '#282b40';
    for (const x of [0, 168]) c.fillRect(x - 11, 610, 22, 240);
    for (const z of [666, 790]) c.fillRect(-54, z - 11, 276, 22);
    c.fillStyle = '#ffd282';
    for (const x of [0, 168]) c.fillRect(x - 0.15, 610, 0.3, 240);
    for (const z of [666, 790]) c.fillRect(-54, z - 0.15, 276, 0.3);
    for (const o of objects) {
      const tree = o.type === 'pine';
      c.fillStyle = tree ? '#185752' : '#183756';
      c.fillRect(o.x - o.w + 1, o.z - o.d - 2, o.w * 2, o.d * 2);
      if (tree) {
        c.beginPath();
        c.arc(o.x, o.z, 2.7, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = '#5daf87';
        c.beginPath();
        c.arc(o.x - 0.7, o.z + 0.7, 1.6, 0, Math.PI * 2);
        c.fill();
      } else {
        c.fillStyle = o.type === 'campus' ? '#ae645e' : '#77bbc6';
        c.fillRect(o.x - o.w, o.z - o.d, o.w * 2, o.d * 2);
        c.fillStyle = '#3a4e67';
        for (let x = o.x - o.w + 3; x < o.x + o.w - 2; x += 5) c.fillRect(x, o.z - 3, 3, 6);
      }
    }
  }
  function mesh(batch, add, range) {
    for (const [id, items] of cells) {
      if (range(items[0]) > 310 ** 2) continue;
      add(
        { x: 0, z: 0, yaw: 0 },
        batch.mesh('beacon-' + id, (box) => {
          for (const { x, z, w, d, h, type } of items) {
            if (type === 'pine') {
              box(x, 0, z, 0.75, 5, 0.75, 0x754747);
              for (let i = 0; i < 3; i++)
                box(x, 2 + i * 2, z, 6 - i, 3.8, 6 - i, [0x185752, 0x206b60, 0x40a378][i], 0.14);
            } else if (type === 'tower') {
              box(x, 0, z, 6, 21, 6, 0xddd5bc, 0.7);
              box(x, 21, z, 9, 4, 9, 0x255a75, 1.2);
              box(x, 25, z, 12, 1, 12, 0xe69849);
              box(x, 26, z, 0.5, 5, 0.5, 0xe5e2d8);
              box(x, 31, z, 0.8, 0.8, 0.8, 0xff504c);
            } else {
              box(x, 0, z, w * 2, h, d * 2, type === 'campus' ? 0xb66556 : 0x318294);
              box(x, h, z, w * 2 + 2, 0.55, d * 2 + 2, 0xf3d9ae);
              for (const side of [-1, 1]) {
                for (let y = 1; y < h - 2; y += 4)
                  box(x, y, z + side * d, w * 2 - 0.5, 2.8, 0.2, 0x1c3659);
                for (let u = -w + 1; u <= w; u += 5)
                  box(x + u, 0, z + side * d, 0.38, h, 0.36, 0xded8cb);
                box(x, 4, z + side * (d + 1.5), 18, 0.5, 4, 0x57dacf);
                box(x, 0, z + side * (d + 0.2), 6, 3.8, 0.24, 0x3e999f);
              }
            }
          }
        }),
      );
    }
  }
  return { stops, solid, surface, draw, mesh };
})();
