'use strict';
// The house: rooms, doors, furniture, what blocks what, and where children can hide.
// Metres. x runs west to east, z north to south, y up. Everything is made of unit cubes, cylinders and
// spheres that are drawn in six instanced calls (three shapes and their black outlines).

const INK = 0x1b1720;
const WALL_H = 2.7;
const DOOR_W = 1.6;

const ROOMS = [
  { id: 'salon', name: 'Salon', x0: -11, x1: -2, z0: -7.3, z1: -1.3, wall: 0xffd98a, floor: '#c98a52', line: '#a96d3b', tiles: false },
  { id: 'mutfak', name: 'Mutfak', x0: -2, x1: 4, z0: -7.3, z1: -1.3, wall: 0x9fe3d9, floor: '#fff4dc', line: '#ef9a5b', tiles: true },
  { id: 'banyo', name: 'Banyo', x0: 4, x1: 11, z0: -7.3, z1: -1.3, wall: 0xc9ecfa, floor: '#e9f8fd', line: '#8fc7dc', tiles: true },
  { id: 'hol', name: 'Hol', x0: -11, x1: 11, z0: -1.3, z1: 1.3, wall: 0xf6c6a4, floor: '#b9774a', line: '#99592f', tiles: false },
  { id: 'yatak', name: 'Yatak odası', x0: -11, x1: -4, z0: 1.3, z1: 7.3, wall: 0xd9b8f0, floor: '#c08a5e', line: '#a06b42', tiles: false },
  { id: 'cocuk', name: 'Çocuk odası', x0: -4, x1: 4, z0: 1.3, z1: 7.3, wall: 0xa9c9ff, floor: '#e8b06f', line: '#c98a4b', tiles: false },
  { id: 'kiler', name: 'Kiler', x0: 4, x1: 11, z0: 1.3, z1: 7.3, wall: 0xe6d3a8, floor: '#a9a39c', line: '#8c867f', tiles: true },
];

// line: the wall the door is in ('z' = wall along x at that z). at: middle of the opening.
const DOORS = [
  { line: 'z', pos: -1.3, at: -5 }, { line: 'z', pos: -1.3, at: 1 }, { line: 'z', pos: -1.3, at: 7.5 },
  { line: 'z', pos: 1.3, at: -7.5 }, { line: 'z', pos: 1.3, at: 0 }, { line: 'z', pos: 1.3, at: 7.5 },
  { line: 'x', pos: -2, at: -3.4 }, { line: 'x', pos: -4, at: 3 }, { line: 'x', pos: 4, at: 3.4 },
];

// Hiding places. crouch: 0 stands, 1 crouches. The child looks towards `yaw`.
const SPOTS = [
  { id: 'koltuk arkası', x: -8.0, z: -2.25, crouch: 1, yaw: Math.PI },
  { id: 'perde', x: -10.72, z: -3.4, crouch: 0, yaw: Math.PI / 2 },
  { id: 'berjer', x: -10.45, z: -6.75, crouch: 1, yaw: Math.PI / 4 },
  { id: 'yemek masası', x: -3.7, z: -5.7, crouch: 1, yaw: 0 },
  { id: 'mutfak masası', x: 1.1, z: -4.2, crouch: 1, yaw: 0 },
  { id: 'mutfak kolisi', x: 3.35, z: -2.0, crouch: 1, yaw: -Math.PI / 2 },
  { id: 'küvet', x: 9.6, z: -6.72, crouch: 1, yaw: 0, y: 0.15 },
  { id: 'çamaşır sepeti', x: 10.55, z: -1.8, crouch: 1, yaw: -Math.PI / 2 },
  { id: 'gardırop', x: -10.5, z: 3.65, crouch: 0, yaw: Math.PI / 2 },
  { id: 'yatak yanı', x: -9.55, z: 6.7, crouch: 1, yaw: Math.PI / 2 },
  { id: 'ranza altı', x: -3.35, z: 5.9, crouch: 1, yaw: Math.PI / 2 },
  { id: 'çadır', x: 2.5, z: 6.2, crouch: 1, yaw: Math.PI },
  { id: 'kiler rafı', x: 5.0, z: 6.6, crouch: 0, yaw: Math.PI / 2 },
  { id: 'kiler kolisi', x: 10.2, z: 5.6, crouch: 1, yaw: -Math.PI / 2 },
  { id: 'raf arası', x: 7.4, z: 6.6, crouch: 1, yaw: Math.PI },
];

const World = {
  colliders: [], // {x0,x1,y0,y1,z0,z1}
  shapes: { cube: [], cyl: [], ball: [] },

  // One solid. solid=false: only drawn.
  put(shape, color, x, y, z, w, h, d, o = {}) {
    this.shapes[shape].push({ color, x, y, z, w, h, d, rx: o.rx || 0, ry: o.ry || 0, rz: o.rz || 0, line: o.line === undefined ? 0.022 : o.line });
    if (o.solid !== false) this.colliders.push({ x0: x - w / 2, x1: x + w / 2, y0: y - h / 2, y1: y + h / 2, z0: z - d / 2, z1: z + d / 2 });
  },
  // Box and cylinder standing on height y0.
  box(color, x, z, w, h, d, y0 = 0, o) { this.put('cube', color, x, y0 + h / 2, z, w, h, d, o); },
  cyl(color, x, z, r, h, y0 = 0, o) { this.put('cyl', color, x, y0 + h / 2, z, r * 2, h, r * 2, o); },
  ball(color, x, y, z, r, o) { this.put('ball', color, x, y, z, r * 2, r * 2, r * 2, { solid: false, ...o }); },
  deco(color, x, z, w, h, d, y0, o) { this.box(color, x, z, w, h, d, y0, { solid: false, ...o }); },

  build() {
    this.walls();
    this.furniture();
    this.grid();
  },

  walls() {
    const T = 0.1;
    for (const r of ROOMS) {
      for (const side of ['n', 's', 'w', 'e']) {
        const alongX = side === 'n' || side === 's';
        const pos = { n: r.z0, s: r.z1, w: r.x0, e: r.x1 }[side];
        const inward = side === 'n' || side === 'w' ? T / 2 : -T / 2;
        const from = alongX ? r.x0 : r.z0, to = alongX ? r.x1 : r.z1;
        const gaps = DOORS.filter(d => d.line === (alongX ? 'z' : 'x') && Math.abs(d.pos - pos) < 0.01 && d.at > from && d.at < to).sort((a, b) => a.at - b.at);
        const piece = (a, b, y0, h, color, thick, solid) => {
          if (b - a < 0.02) return;
          const mid = (a + b) / 2, p = pos + inward * (thick / T);
          if (alongX) this.box(color, mid, p, b - a, h, thick, y0, { line: 0, solid });
          else this.box(color, p, mid, thick, h, b - a, y0, { line: 0, solid });
        };
        let a = from;
        for (const g of [...gaps, null]) {
          const b = g ? g.at - DOOR_W / 2 : to;
          piece(a, b, 0, WALL_H, r.wall, T, true);
          piece(a, b, 0, 0.14, 0xffffff, T + 0.04, false);
          piece(a, b, 0.14, 0.025, INK, T + 0.045, false);
          if (g) {
            piece(b, g.at + DOOR_W / 2, 2.15, WALL_H - 2.15, r.wall, T, true);
            a = g.at + DOOR_W / 2;
          }
        }
      }
    }
    // Door frames.
    for (const d of DOORS) {
      for (const s of [-1, 1]) {
        const c = d.at + s * (DOOR_W / 2 - 0.03);
        if (d.line === 'z') this.deco(0xffffff, c, d.pos, 0.09, 2.15, 0.3, 0);
        else this.deco(0xffffff, d.pos, c, 0.3, 2.15, 0.09, 0);
      }
      if (d.line === 'z') this.deco(0xffffff, d.at, d.pos, DOOR_W + 0.1, 0.1, 0.3, 2.13);
      else this.deco(0xffffff, d.pos, d.at, 0.3, 0.1, DOOR_W + 0.1, 2.13);
    }
  },

  // A window on an outer wall. n = direction into the room.
  window(x, z, nx, nz, w = 1.7, curtain = 0xff7a45) {
    const along = nz !== 0;
    const bar = (off, y0, len, h, depth, color, o) => along
      ? this.deco(color, x + off, z + nz * depth, len, h, 0.06, y0, o)
      : this.deco(color, x + nx * depth, z + off, 0.06, h, len, y0, o);
    bar(0, 0.95, w, 1.25, 0.12, 0xffffff);
    bar(0, 1.03, w - 0.16, 1.09, 0.145, World.night ? 0x1d2a63 : 0x8fe3ff, { line: 0, sky: true });
    bar(0, 0.95, 0.07, 1.25, 0.17, 0xffffff, { line: 0 });
    bar(0, 1.55, w, 0.07, 0.17, 0xffffff, { line: 0 });
    if (curtain) for (const s of [-1, 1]) bar(s * (w / 2 + 0.05), 0.75, 0.42, 1.6, 0.22, curtain);
    if (curtain) bar(0, 2.35, w + 1, 0.06, 0.22, INK, { line: 0 });
  },

  picture(x, z, nx, nz, color, y = 1.45) {
    const along = nz !== 0;
    const w = 0.7, h = 0.55;
    this.deco(0xffc928, x + nx * 0.13, z + nz * 0.13, along ? w : 0.05, h, along ? 0.05 : w, y);
    this.deco(color, x + nx * 0.15, z + nz * 0.15, along ? w - 0.16 : 0.05, h - 0.16, along ? 0.05 : w - 0.16, y + 0.08, { line: 0 });
  },

  plant(x, z, s = 1) {
    this.cyl(0xe0762e, x, z, 0.2 * s, 0.38 * s);
    for (let i = 0; i < 6; i++) {
      const a = i * 1.05;
      this.put('ball', 0x2fa84f, x + Math.cos(a) * 0.17 * s, (0.72 + (i % 2) * 0.22) * s, z + Math.sin(a) * 0.17 * s, 0.17 * s, 0.75 * s, 0.17 * s, { rz: -Math.cos(a) * 0.55, rx: Math.sin(a) * 0.55, solid: false });
    }
  },

  // Table with four legs; children fit underneath.
  table(color, x, z, w, d, h = 0.78) {
    this.box(color, x, z, w, 0.08, d, h - 0.08);
    for (const a of [-1, 1]) for (const b of [-1, 1]) this.box(color, x + a * (w / 2 - 0.07), z + b * (d / 2 - 0.07), 0.08, h - 0.08, 0.08);
  },

  chair(color, x, z, dx, dz) {
    this.box(color, x, z, 0.42, 0.08, 0.42, 0.42);
    this.deco(color, x, z, 0.3, 0.42, 0.3, 0);
    this.box(color, x + dx * 0.19, z + dz * 0.19, dx ? 0.06 : 0.42, 0.5, dz ? 0.06 : 0.42, 0.5);
  },

  // Open cardboard box.
  carton(x, z, s = 0.9, h = 0.72) {
    const c = 0xd6a563;
    for (const k of [-1, 1]) {
      this.box(c, x + k * s / 2, z, 0.05, h, s);
      this.box(c, x, z + k * s / 2, s, h, 0.05);
      this.deco(0xe9c088, x + k * (s / 2 + 0.13), z, 0.3, 0.04, s, h - 0.06, { rz: -k * 0.5 });
    }
  },

  furniture() {
    // ---------------- salon
    this.window(-11, -3.4, 1, 0, 1.7, null);
    this.deco(INK, -10.6, -3.4, 0.05, 0.05, 2.8, 2.36, { line: 0 });
    for (let i = 0; i < 9; i++) if (i < 4 || i > 5) this.deco(i % 2 ? 0xff7a45 : 0xe8602c, -10.5 + (i % 2) * 0.05, -4.6 + i * 0.3, 0.1, 2.14, 0.3, 0.2);
    this.window(-8.6, -7.3, 0, 1);
    this.box(0xe0572e, -7.3, -3.5, 2.5, 0.42, 0.9);
    this.box(0xe0572e, -7.3, -3.15, 2.5, 0.92, 0.26);
    for (const s of [-1, 1]) this.box(0xc9471f, -7.3 + s * 1.27, -3.5, 0.26, 0.64, 0.95);
    this.deco(0xffc928, -8.1, -3.45, 0.46, 0.42, 0.18, 0.44, { rx: 0.35 });
    this.deco(0x1fb6b0, -6.5, -3.45, 0.46, 0.42, 0.18, 0.44, { rx: 0.35 });
    this.box(0xb8723a, -6.0, -6.98, 1.9, 0.5, 0.45);
    this.box(0x3d3d49, -6.0, -7.02, 1.35, 0.8, 0.12, 0.56);
    this.deco(0x7fd8e8, -6.0, -6.95, 1.2, 0.66, 0.03, 0.63, { line: 0 });
    this.box(0x1fb6b0, -9.75, -6.0, 0.85, 0.42, 0.85);
    this.box(0x1fb6b0, -9.98, -6.32, 0.95, 1.0, 0.24);
    this.table(0xb8723a, -3.7, -5.7, 1.5, 1.1);
    this.chair(0xd18c4e, -4.85, -5.7, -1, 0);
    this.chair(0xd18c4e, -3.7, -4.7, 0, 1);
    this.ball(0x22a45a, -3.6, 0.9, -5.8, 0.12);
    this.ball(0xe8362f, -3.85, 0.88, -5.65, 0.1);
    this.deco(0xd42f3c, -6.9, -5.3, 3.0, 0.02, 1.7, 0, { line: 0 });
    this.deco(0xffc928, -6.9, -5.3, 2.6, 0.025, 1.3, 0, { line: 0 });
    this.deco(0x1f62b8, -6.9, -5.3, 1.7, 0.03, 0.7, 0, { line: 0 });
    this.plant(-2.6, -1.85, 1.1);
    this.picture(-8.8, -1.3, 0, -1, 0x59b8f5);

    // ---------------- mutfak
    this.box(0xf4f4f4, 0.1, -6.95, 2.3, 0.86, 0.6);
    this.deco(0x8a5a33, 0.1, -6.93, 2.36, 0.06, 0.66, 0.86);
    for (let i = 0; i < 4; i++) this.deco(0x1fb6b0, -0.77 + i * 0.58, -6.63, 0.5, 0.62, 0.03, 0.12);
    this.deco(0xaab6c2, -0.4, -6.95, 0.55, 0.03, 0.4, 0.91);
    this.cyl(0xaab6c2, -0.4, -7.12, 0.025, 0.3, 0.92, { solid: false });
    this.box(0xe0572e, -0.3, -7.08, 1.5, 0.6, 0.32, 1.55);
    this.box(0xf4f4f4, 1.75, -6.95, 0.8, 0.9, 0.62);
    this.deco(0x4a4a55, 1.75, -6.63, 0.58, 0.42, 0.03, 0.2);
    for (let i = 0; i < 4; i++) this.deco(0x3d3d49, 1.55 + (i % 2) * 0.4, -7.1 + (i >> 1) * 0.3, 0.26, 0.02, 0.24, 0.9);
    this.cyl(0xe8362f, 1.55, -6.8, 0.13, 0.2, 0.92, { solid: false });
    this.box(0xdfe9ef, 3.3, -6.88, 0.95, 1.95, 0.75);
    this.deco(INK, 3.3, -6.5, 0.95, 0.03, 0.02, 1.25, { line: 0 });
    this.deco(INK, 2.95, -6.48, 0.05, 0.35, 0.05, 1.35, { line: 0 });
    this.deco(0xffc928, 3.5, -6.5, 0.2, 0.2, 0.02, 1.5);
    this.table(0xf08c3e, 1.1, -4.2, 1.6, 1.1);
    this.chair(0x1f8fe0, 1.1, -5.15, 0, -1);
    this.chair(0x1f8fe0, 2.3, -4.2, 1, 0);
    this.cyl(0xd8401f, 0.8, -4.1, 0.045, 0.11, 0.78, { solid: false });
    this.cyl(0xfff4dc, 1.4, -4.3, 0.17, 0.03, 0.78, { solid: false });
    this.cyl(0x8d99a6, -1.5, -6.8, 0.23, 0.62);
    this.carton(3.35, -2.0);
    this.window(-1.5, -7.3, 0, 1, 0.01, null);
    this.picture(-2, -5.6, 1, 0, 0xe8362f);

    // ---------------- banyo
    this.box(0xff9ac4, 9.6, -6.3, 2.2, 0.62, 0.1);
    this.box(0xff9ac4, 9.6, -7.1, 2.2, 0.62, 0.1);
    this.box(0xff9ac4, 8.5, -6.7, 0.1, 0.62, 0.9);
    this.box(0xff9ac4, 10.7, -6.7, 0.1, 0.62, 0.9);
    this.deco(0xffffff, 9.6, -6.7, 2.1, 0.12, 0.75, 0.02, { line: 0 });
    for (let i = 0; i < 7; i++) this.ball(0xffffff, 8.75 + i * 0.29, 0.6 + (i % 3) * 0.05, -6.5 - (i % 2) * 0.35, 0.15 + (i % 3) * 0.03);
    this.deco(INK, 9.6, -6.22, 2.4, 0.04, 0.04, 2.05, { line: 0 });
    for (let i = 0; i < 4; i++) this.deco(i % 2 ? 0x59b8f5 : 0xffffff, 8.55 + i * 0.2, -6.22 + (i % 2) * 0.04, 0.2, 1.55, 0.05, 0.5);
    this.box(0xffffff, 6.9, -7.0, 0.42, 0.75, 0.22, 0.05);
    this.cyl(0xffffff, 6.9, -6.68, 0.21, 0.4);
    this.box(0xffffff, 4.95, -7.0, 0.75, 0.2, 0.5, 0.65);
    this.cyl(0xe8eef2, 4.95, -7.0, 0.1, 0.65);
    this.deco(0xb5ecf7, 4.95, -7.18, 0.7, 0.8, 0.03, 1.15);
    this.box(0xf4f4f4, 4.45, -4.6, 0.68, 0.88, 0.68);
    this.put('cyl', 0x59b8f5, 4.8, 0.45, -4.6, 0.44, 0.04, 0.44, { rz: Math.PI / 2, solid: false });
    this.cyl(0xe6c07a, 9.85, -1.8, 0.33, 0.74);
    this.ball(0x59b8f5, 9.8, 0.76, -1.75, 0.22);
    this.ball(0xff5fa2, 9.95, 0.76, -1.9, 0.18);
    this.deco(0x2fc585, 7.5, -4.4, 1.7, 0.03, 1.1, 0, { line: 0 });
    this.window(11, -4, -1, 0, 1.2, null);

    // ---------------- hol
    this.box(0x8a5cc9, -10.75, 0, 0.36, 0.95, 1.5);
    for (let i = 0; i < 6; i++) this.deco([0xe8362f, 0xffffff, 0xffc928, 0x22a45a, 0x59b8f5, 0xff5fa2][i], -10.55, -0.5 + (i % 3) * 0.5, 0.05, 0.16, 0.3, 0.2 + (i > 2) * 0.38);
    this.deco(0xd42f3c, -1.5, 0, 14, 0.02, 1.1, 0, { line: 0 });
    this.deco(0xffc928, -1.5, 0, 13.7, 0.025, 0.8, 0, { line: 0 });
    this.deco(0xd42f3c, -1.5, 0, 13.4, 0.03, 0.55, 0, { line: 0 });
    this.plant(10.55, 0.85, 1.2);
    this.picture(-2.4, -1.3, 0, 1, 0x22a45a);
    this.picture(4.2, 1.3, 0, -1, 0xff5fa2);
    this.picture(-3.8, 1.3, 0, -1, 0x59b8f5);

    // ---------------- yatak odası
    this.box(0x9a5a2a, -7.4, 6.2, 2.0, 0.3, 2.0);
    this.box(0xffffff, -7.4, 6.2, 1.96, 0.22, 1.96, 0.3);
    this.box(0x9a5a2a, -7.4, 7.15, 2.1, 1.1, 0.1);
    this.deco(0x7b2fb5, -7.4, 5.85, 2.04, 0.1, 1.35, 0.5);
    for (const s of [-1, 1]) this.deco(0xffe08a, -7.4 + s * 0.48, 6.8, 0.7, 0.16, 0.42, 0.52);
    this.box(0xb8723a, -10.5, 3.05, 0.9, 2.1, 0.08);
    this.box(0xb8723a, -10.5, 4.95, 0.9, 2.1, 0.08);
    this.box(0xb8723a, -10.5, 4.0, 0.9, 0.08, 1.95, 2.06);
    this.box(0xd18c4e, -10.06, 4.48, 0.06, 2.0, 0.9, 0.05);
    this.deco(0xffd52e, -10.0, 4.12, 0.06, 0.12, 0.06, 1.0);
    for (let i = 0; i < 4; i++) this.deco([0xe8362f, 0x1f8fe0, 0xffc928, 0x22a45a][i], -10.6, 4.1 + i * 0.2, 0.42, 1.0, 0.12, 0.85);
    this.box(0xd18c4e, -4.55, 6.6, 0.8, 0.8, 0.95);
    this.deco(0xb5ecf7, -4.2, 6.6, 0.03, 0.8, 0.7, 1.0);
    this.plant(-4.6, 1.85, 0.9);
    this.window(-10.0, 7.3, 0, -1, 1.1);
    this.deco(0xff5fa2, -7.4, 3.6, 2.2, 0.03, 1.4, 0, { line: 0 });

    // ---------------- çocuk odası
    for (const x of [-3.8, -2.85]) for (const z of [4.95, 7.1]) this.box(0xe8362f, x, z, 0.09, 1.7, 0.09);
    this.box(0xe8362f, -3.32, 6.02, 1.0, 0.1, 2.2, 1.0);
    this.box(0xffffff, -3.32, 6.02, 0.92, 0.16, 2.1, 1.1);
    this.deco(0x2f8fe8, -3.32, 5.75, 0.96, 0.08, 1.5, 1.24);
    this.deco(0xffc928, -3.32, 6.85, 0.6, 0.14, 0.34, 1.26);
    this.put('cube', 0xffc928, 2.08, 0.62, 6.2, 0.06, 1.55, 1.5, { rz: -0.5, solid: false });
    this.put('cube', 0xff7a45, 2.92, 0.62, 6.2, 0.06, 1.55, 1.5, { rz: 0.5, solid: false });
    this.box(0xffc928, -0.3, 6.85, 1.1, 0.5, 0.55);
    this.ball(0xe8362f, -0.55, 0.6, 6.85, 0.2);
    this.ball(0xc98a45, -0.1, 0.62, 6.85, 0.19);
    this.ball(0xc98a45, -0.22, 0.8, 6.85, 0.07);
    this.ball(0xc98a45, 0.02, 0.8, 6.85, 0.07);
    this.ball(0x1f8fe0, 1.0, 0.16, 5.0, 0.16);
    this.table(0x22a45a, 3.45, 2.0, 0.9, 0.7, 0.66);
    for (let i = 0; i < 5; i++) this.deco([0xe8362f, 0xffc928, 0x22a45a, 0x1f8fe0, 0xff5fa2][i], -1.9 + (i % 3) * 0.24, 6.95 - (i > 2) * 0.03, 0.22, 0.22, 0.22, (i > 2) * 0.23);
    this.deco(0x35bb6d, 0, 4.4, 3.0, 0.02, 1.8, 0, { line: 0 });
    this.deco(0x7f8a96, 0, 4.4, 3.0, 0.025, 0.35, 0, { line: 0 });
    this.window(0.6, 7.3, 0, -1, 1.7, 0xff5fa2);
    this.picture(-2.4, 1.3, 0, 1, 0xffd52e);

    // ---------------- kiler
    for (const x of [6.0, 8.5]) {
      for (const z of [4.75, 6.95]) this.box(0x8d99a6, x, z, 0.5, 1.9, 0.07);
      for (let k = 0; k < 4; k++) this.box(0x8d99a6, x, 5.85, 0.5, 0.05, 2.2, 0.12 + k * 0.58);
      for (let i = 0; i < 9; i++) {
        const y = 0.17 + (i % 3) * 0.58, z = 5.05 + Math.floor(i / 3) * 0.75, c = [0xe8362f, 0xffc928, 0x22a45a, 0x1f8fe0, 0xd6a563][(i + x * 2) % 5 | 0];
        if (i % 2) this.cyl(c, x, z, 0.15, 0.34, y, { solid: false });
        else this.deco(c, x, z, 0.36, 0.36, 0.42, y);
      }
    }
    this.carton(10.2, 5.6, 0.95, 0.75);
    this.box(0xd6a563, 10.45, 2.0, 0.8, 0.6, 0.8);
    this.box(0xe9c088, 10.5, 2.05, 0.55, 0.45, 0.55, 0.6, { ry: 0.2 });
    this.box(0xd6a563, 4.5, 1.9, 0.65, 0.5, 0.65);
    this.cyl(0x8a5a33, 10.6, 3.3, 0.28, 0.75);
  },

  // ------------------------------------------------------------ free floor, for walking children
  CELL: 0.25, GX: 88, GZ: 59,
  cellX(x) { return Math.max(0, Math.min(this.GX - 1, Math.floor((x + 11) / this.CELL))); },
  cellZ(z) { return Math.max(0, Math.min(this.GZ - 1, Math.floor((z + 7.3) / this.CELL))); },
  point(i) { return { x: -11 + (i % this.GX + 0.5) * this.CELL, z: -7.3 + (Math.floor(i / this.GX) + 0.5) * this.CELL }; },
  grid() {
    this.free = new Uint8Array(this.GX * this.GZ).fill(1);
    const pad = 0.2;
    const tall = this.colliders.filter(c => c.y0 < 1.0 && c.y1 > 0.06);
    for (let i = 0; i < this.free.length; i++) {
      const p = this.point(i);
      if (tall.some(c => p.x > c.x0 - pad && p.x < c.x1 + pad && p.z > c.z0 - pad && p.z < c.z1 + pad)) this.free[i] = 0;
    }
    // Keep only the part that can be reached from the hall.
    const start = this.cellZ(0) * this.GX + this.cellX(0);
    const from = this.flood(start);
    for (let i = 0; i < this.free.length; i++) if (from[i] < 0) this.free[i] = 0;
    for (const s of SPOTS) s.cell = this.nearestFree(s.x, s.z);
  },
  // Breadth-first search; from[i] is the previous cell, -1 = never reached.
  flood(start, goal = -1) {
    const from = new Int32Array(this.free.length).fill(-1), queue = [start], GX = this.GX;
    from[start] = start;
    for (let q = 0; q < queue.length; q++) {
      const i = queue[q];
      if (i === goal) break;
      const cx = i % GX, cz = Math.floor(i / GX);
      const ok = (a, b) => a >= 0 && a < GX && b >= 0 && b < this.GZ && this.free[b * GX + a];
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        if (!ok(cx + dx, cz + dz) || (dx && dz && (!ok(cx + dx, cz) || !ok(cx, cz + dz)))) continue;
        const n = (cz + dz) * GX + cx + dx;
        if (from[n] < 0) { from[n] = i; queue.push(n); }
      }
    }
    return from;
  },
  nearestFree(x, z) {
    let best = 0, gap = 1e9;
    for (let i = 0; i < this.free.length; i++) {
      if (!this.free[i]) continue;
      const p = this.point(i), d = (p.x - x) ** 2 + (p.z - z) ** 2;
      if (d < gap) { gap = d; best = i; }
    }
    return best;
  },
  clearLine(a, b) {
    const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.1);
    for (let k = 0; k <= n; k++) {
      const x = a.x + (b.x - a.x) * k / n, z = a.z + (b.z - a.z) * k / n;
      if (!this.free[this.cellZ(z) * this.GX + this.cellX(x)]) return false;
    }
    return true;
  },
  // Walking route between two cells as a list of corner points.
  route(a, b) {
    const from = this.flood(a, b);
    if (from[b] < 0) return [this.point(b)];
    const all = [];
    for (let i = b; i !== a; i = from[i]) all.push(this.point(i));
    all.push(this.point(a));
    all.reverse();
    const out = [all[0]];
    for (let i = 0; i < all.length - 1;) {
      let j = i + 1;
      while (j + 1 < all.length && j - i < 40 && this.clearLine(all[i], all[j + 1])) j++;
      out.push(all[j]);
      i = j;
    }
    return out;
  },

  // Pushes a standing circle out of everything lower than head height.
  slide(p, r) {
    for (let pass = 0; pass < 2; pass++) for (const c of this.colliders) {
      if (c.y0 > 1.2 || c.y1 < 0.06) continue;
      const nx = Math.max(c.x0, Math.min(p.x, c.x1)), nz = Math.max(c.z0, Math.min(p.z, c.z1));
      const dx = p.x - nx, dz = p.z - nz, d = Math.hypot(dx, dz);
      if (d >= r) continue;
      if (d > 1e-5) { p.x = nx + dx / d * r; p.z = nz + dz / d * r; } else {
        const w = [p.x - c.x0, c.x1 - p.x, p.z - c.z0, c.z1 - p.z], m = w.indexOf(Math.min(...w));
        if (m === 0) p.x = c.x0 - r; else if (m === 1) p.x = c.x1 + r; else if (m === 2) p.z = c.z0 - r; else p.z = c.z1 + r;
      }
    }
  },
  // Can a straight line from a to b pass?
  sees(a, b) {
    for (const c of this.colliders) {
      let t0 = 0, t1 = 1;
      for (const [k, lo, hi] of [['x', c.x0, c.x1], ['y', c.y0, c.y1], ['z', c.z0, c.z1]]) {
        const d = b[k] - a[k];
        if (Math.abs(d) < 1e-9) { if (a[k] < lo || a[k] > hi) { t0 = 2; break; } continue; }
        const u = (lo - a[k]) / d, v = (hi - a[k]) / d;
        t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v));
      }
      if (t0 < t1) return false;
    }
    return true;
  },
  roomAt(x, z) { return ROOMS.find(r => x >= r.x0 && x < r.x1 && z >= r.z0 && z < r.z1) || ROOMS[3]; },
};
