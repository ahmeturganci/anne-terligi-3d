'use strict';
// Rules and state. Game.step(dt) moves everything and never touches the page, so it can be run without drawing.

// speed in m/s, r = extra hit radius in metres, bounce = how much speed is kept when it hits something.
const WEAPONS = {
  ev: { name: 'Ev terliği', tip: 'Annelerin klasiği', speed: 12, r: 0.14, bounce: 0.35 },
  parmak: { name: 'Parmak arası', tip: 'Hafif, çok hızlı uçar', speed: 18, r: 0.1, bounce: 0.35 },
  ponpon: { name: 'Ponponlu terlik', tip: 'Çarpınca yakındaki çocuğa seker', speed: 12, r: 0.14, bounce: 0.35, hop: true },
  banyo: { name: 'Banyo terliği', tip: 'Lastik: duvardan duvara seker', speed: 13, r: 0.14, bounce: 0.85 },
  takunya: { name: 'Takunya', tip: 'Ağır ama geniş vurur', speed: 10, r: 0.42, bounce: 0.2 },
  kirbac: { name: 'Kırbaç', tip: 'Kısa menzilli: yanına kadar sokul', whip: true, range: 3.1, wait: 0.8 },
};
const LEVELS = [
  { title: 'Isınma turu', weapon: 'ev', slippers: 3, kids: ['kerem'], hp: 2, speed: 3.3, collect: 90, seek: 120 },
  { title: 'İki kardeş', weapon: 'parmak', slippers: 3, kids: ['kerem', 'elif'], hp: 2, speed: 3.5, collect: 90, seek: 150 },
  { title: 'Ponpon günü', weapon: 'ponpon', slippers: 4, kids: ['elif', 'can', 'deniz'], hp: 2, speed: 3.6, collect: 100, seek: 180 },
  { title: 'Banyo saati', weapon: 'banyo', slippers: 4, kids: ['deniz', 'kerem', 'can'], hp: 2, speed: 3.8, collect: 100, seek: 180, lid: true },
  { title: 'Takunya sesi', weapon: 'takunya', slippers: 5, kids: ['kerem', 'elif', 'can', 'deniz'], hp: 2, speed: 4.0, collect: 110, seek: 210, lid: true },
  { title: 'Elektrikler kesildi', weapon: 'kirbac', slippers: 1, kids: ['kerem', 'elif', 'can', 'deniz'], hp: 2, speed: 3.9, collect: 90, seek: 240, night: true },
];
// Online: every child is a person, so there are no levels.
// One slipper of every kind lies around. A child's pot lid stops slippers for `shield` seconds, then rests until `rest` seconds have passed.
const ONLINE = { title: 'Online', weapon: 'ev', kinds: ['ev', 'parmak', 'ponpon', 'banyo', 'takunya'], slippers: 5, hp: 2, collect: 60, seek: 180, shield: 4, rest: 12, safe: 4 };
const TAUNTS = ['Yakalayamaz ki!', 'Ben yapmadım!', 'O başlattı!', 'Lalala!', 'Tutamazsın!', 'Beş dakika daha!'];
const FOUND = ['Eyvah!', 'Kaçın!', 'Beni gördü!', 'Aaaa, anne!'];
const SORRY = ['Söz anne!', 'Odamı toplarım!', 'Bir daha yapmam!', 'Ödevimi yaparım!'];
const pick = a => a[Math.floor(Math.random() * a.length)];
const EYE = 1.5, KID_R = 0.2;

const Game = {
  // menu, collect (slippers are still lying around), seek (all picked up once), won, lost.
  // The children hide from the start and a slipper can be thrown as soon as one is in the hand.
  phase: 'menu',
  paused: false,
  on: () => {}, // on(event, data): sounds, words and models listen here
  player: { x: 0, z: 0, yaw: 0, pitch: 0 },
  input: { x: 0, z: 0, run: false },
  kids: [], slippers: [],

  start(i) {
    const L = LEVELS[i];
    Object.assign(this, { level: i, L, weapon: WEAPONS[L.weapon], phase: 'collect', paused: false, time: L.collect + L.seek, ammo: 0, wait: 0, lash: null, ended: 0, walked: 0, online: null, stun: 0, duck: false, mom: null, nook: null, shield: 0, shieldWait: 0, air: 0, rise: 0 });
    this.player = { x: 9.5, z: 0, yaw: Math.PI / 2, pitch: 0 };
    this.input = { x: 0, z: 0, run: false };
    this.kids = L.kids.map((who, n) => {
      const spot = SPOTS[(n * 4 + Math.floor(Math.random() * SPOTS.length)) % SPOTS.length], p = World.point(spot.cell);
      return { who, x: p.x, y: 0, z: p.z, yaw: 0, hp: L.hp, speed: L.speed, mode: 'hide', t: 0, path: [], spot: null, crouch: 0, stride: 0, seen: 0, giggle: 2 + Math.random() * 4, peek: 0, face: 'laugh', lid: false, lidT: 2, n };
    });
    this.slippers = this.scatter(L.slippers).map(p => ({ ...p, y: 0.03, vx: 0, vy: 0, vz: 0, yaw: Math.random() * 6, roll: 0, state: 'lost' }));
    this.hideAll();
    this.on('start');
  },

  // Online game. o = { me: my place in kids or -1 for the mother, kids: [{ id, name, who, x, z }], slippers: [{ x, z }] }.
  // The mother's page decides the slippers, the hits and the clock; the other pages are told (js/net.js).
  startOnline(o) {
    const L = ONLINE, mine = o.kids[o.me];
    Object.assign(this, { level: -1, L, weapon: WEAPONS[L.weapon], phase: 'collect', paused: false, time: L.collect + L.seek, ammo: 0, wait: 0, lash: null, ended: 0, walked: 0, online: o, stun: 0, duck: false, nook: null, shield: 0, shieldWait: 0, air: 0, rise: 0 });
    this.player = mine ? { x: mine.x, z: mine.z, yaw: 0, pitch: 0 } : { x: 9.5, z: 0, yaw: Math.PI / 2, pitch: 0 };
    this.mom = mine ? { x: 9.5, z: 0, y: 0, tx: 9.5, tz: 0, yaw: Math.PI / 2, mv: 0, ammo: 0 } : null;
    this.input = { x: 0, z: 0, run: false };
    this.kids = o.kids.map((k, n) => ({ ...k, tx: k.x, tz: k.z, y: 0, yaw: 0, hp: L.hp, mode: 'run', t: 0, path: [], spot: null, crouch: 0, duck: 0, mv: 0, safe: 0, stride: 0, giggle: 10 + n * 3, peek: 0, face: 'laugh', lid: false, n }));
    this.slippers = o.slippers.map(p => ({ ...p, y: 0.03, vx: 0, vy: 0, vz: 0, yaw: 0, roll: 0, state: 'lost' }));
    this.on('start');
  },
  isKid() { return !!this.online && this.online.me >= 0; },
  isMother() { return !this.online || this.online.me < 0; },

  // Free floor spots in different rooms, away from the start.
  scatter(n) {
    const rooms = ROOMS.filter(r => r.id !== 'hol').sort(() => Math.random() - 0.5), out = [];
    for (let k = 0; k < n; k++) {
      const r = rooms[k % rooms.length];
      for (let tries = 0; tries < 500; tries++) {
        const p = World.point(Math.floor(Math.random() * World.free.length));
        const free = World.free[World.cellZ(p.z) * World.GX + World.cellX(p.x)];
        const q = { x: p.x, z: p.z };
        World.slide(q, 0.28); // the mother must be able to stand there
        if (free && Math.hypot(q.x - p.x, q.z - p.z) < 0.02 && p.x > r.x0 + 0.4 && p.x < r.x1 - 0.4 && p.z > r.z0 + 0.4 && p.z < r.z1 - 0.4 && Math.hypot(p.x - (r.x0 + r.x1) / 2, p.z - (r.z0 + r.z1) / 2) > 1.2) { out.push(p); break; }
      }
    }
    return out;
  },

  forward() {
    const { yaw, pitch } = this.player, c = Math.cos(pitch);
    return { x: -Math.sin(yaw) * c, y: Math.sin(pitch), z: -Math.cos(yaw) * c };
  },
  eyeY() { const k = this.isKid() && this.kids[this.online.me]; return k ? k.y + 1.05 - 0.36 * k.crouch : EYE + this.air; },
  // Online every slipper is of its own kind; in a level they are all the level's weapon.
  kind(s) { return s && s.kind ? WEAPONS[s.kind] : this.weapon; },
  inHand() { return this.slippers.find(o => o.state === 'hand'); },
  eye() { return { x: this.player.x, y: this.eyeY(), z: this.player.z }; },
  kidTop(k) { return k.y + (1.2 - 0.38 * k.crouch); },

  step(dt) {
    if (this.paused || this.phase === 'menu') return;
    dt = Math.min(dt, 0.05);
    this.wait = Math.max(0, this.wait - dt);
    if (this.phase === 'collect' || this.phase === 'seek') {
      const before = Math.ceil(this.time);
      this.time -= dt;
      if (Math.ceil(this.time) < before && this.time < 6 && this.time > 0) this.on('tick');
      if (this.time <= 0) { this.time = 0; if (this.isMother()) this.end(false); }
    }
    this.stun = Math.max(0, this.stun - dt);
    this.shield = Math.max(0, this.shield - dt);
    this.shieldWait = Math.max(0, this.shieldWait - dt);
    // A jump: straight up, about half a metre. A slipper aimed low goes under a jumping child.
    if (this.air > 0 || this.rise > 0) { this.rise -= 13 * dt; this.air = Math.max(0, this.air + this.rise * dt); if (!this.air) this.rise = 0; }
    this.move(dt);
    if (this.isMother()) for (const s of this.slippers) this.slipper(s, dt);
    if (this.lash) this.whip(dt);
    for (const k of this.kids) if (this.online) this.person(k, dt); else this.kid(k, dt);
    const m = this.mom;
    if (m) { m.x += (m.tx - m.x) * Math.min(1, dt * 14); m.z += (m.tz - m.z) * Math.min(1, dt * 14); }
  },

  end(won) {
    if (this.phase === 'won' || this.phase === 'lost') return;
    this.phase = won ? 'won' : 'lost';
    const left = this.time / (this.L.collect + this.L.seek);
    this.stars = won ? (left > 0.5 ? 3 : left > 0.25 ? 2 : 1) : 0;
    this.on(this.phase);
  },

  move(dt) {
    const i = this.input, p = this.player, len = Math.hypot(i.x, i.z);
    this.moving = len >= 0.05 && this.stun <= 0 && !this.nook;
    if (!this.moving || this.phase === 'won' || this.phase === 'lost') return;
    // A child is a little slower than a running mother, and slow while ducking.
    // Right after a hit it gets a few fast seconds to get away.
    const v = (this.isKid() ? (this.kids[this.online.me].safe > 0 ? 5.6 : this.duck ? 1.8 : i.run ? 4.6 : 3.4) : i.run ? 5 : 3.7) * Math.min(1, len) * dt / len, s = Math.sin(p.yaw), c = Math.cos(p.yaw), ox = p.x, oz = p.z;
    p.x += (i.x * c + i.z * s) * v;
    p.z += (-i.x * s + i.z * c) * v;
    World.slide(p, 0.28);
    this.walked += Math.hypot(p.x - ox, p.z - oz);
  },

  // ------------------------------------------------------------ slippers
  slipper(s, dt) {
    if (s.state === 'hand') return;
    if (s.state === 'fly') {
      s.roll += dt * 16;
      const n = Math.max(1, Math.ceil(Math.hypot(s.vx, s.vy, s.vz) * dt / 0.08));
      for (let k = 0; k < n && s.state === 'fly'; k++) this.fly(s, dt / n);
      return;
    }
    if (Math.hypot(s.x - this.player.x, s.z - this.player.z) < 0.95 && (this.phase === 'collect' || this.phase === 'seek')) {
      s.state = 'hand';
      this.ammo++;
      this.on('pickup', s);
      if (this.phase === 'collect' && this.slippers.every(o => o.state !== 'lost')) { this.phase = 'seek'; this.on('seek'); }
    }
  },

  fly(s, dt) {
    s.vy -= 6.5 * dt;
    const w = this.kind(s);
    const ox = s.x, oy = s.y, oz = s.z;
    s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
    for (const k of this.kids) {
      if (k.mode === 'good' || k.mode === 'dizzy' || k.safe > 0 || s.hit === k) continue;
      const y = Math.max(k.y + 0.15, Math.min(s.y, this.kidTop(k) - 0.15));
      if (Math.hypot(s.x - k.x, s.y - y, s.z - k.z) > KID_R + 0.06 + w.r) continue;
      // A person's lid covers every side: they are usually running away.
      if (k.lid && (this.online || (s.vx * Math.sin(k.yaw) + s.vz * Math.cos(k.yaw)) < 0)) {
        this.on('blocked', k);
        s.vx *= -0.4; s.vz *= -0.4; s.vy = 1.5; s.hit = k;
        return;
      }
      this.hit(k);
      s.hit = k;
      let next = null;
      if (w.hop && !s.hopped) for (const o of this.kids) if (o !== k && o.mode !== 'good' && o.mode !== 'dizzy' && !(o.safe > 0) && Math.hypot(o.x - k.x, o.z - k.z) < 5 && World.sees({ x: k.x, y: 1, z: k.z }, { x: o.x, y: this.kidTop(o) - 0.2, z: o.z })) next = o;
      if (next) {
        s.hopped = true;
        const T = 0.4;
        s.vx = (next.x - s.x) / T; s.vz = (next.z - s.z) / T; s.vy = (this.kidTop(next) - 0.3 - s.y) / T + 6.5 * T / 2;
        this.on('hop', s);
      } else { s.vx *= -0.2; s.vz *= -0.2; s.vy = 1.6; }
      return;
    }
    const b = w.bounce;
    for (const c of World.colliders) {
      if (s.x < c.x0 || s.x > c.x1 || s.y < c.y0 || s.y > c.y1 || s.z < c.z0 || s.z > c.z1) continue;
      const w = [s.x - c.x0, c.x1 - s.x, s.y - c.y0, c.y1 - s.y, s.z - c.z0, c.z1 - s.z], m = w.indexOf(Math.min(...w)), hard = Math.hypot(s.vx, s.vy, s.vz) > 3;
      // Step back to where it was free: pushing it out of one wall can put it inside the wall behind.
      s.x = ox; s.y = oy; s.z = oz;
      if (m < 2) s.vx = (m ? 1 : -1) * Math.abs(s.vx) * b;
      else if (m < 4) { s.vy = (m === 3 ? 1 : -1) * Math.abs(s.vy) * b * 0.6; s.vx *= 0.75; s.vz *= 0.75; if (m === 3) s.y = c.y1 + 0.001; }
      else s.vz = (m === 5 ? 1 : -1) * Math.abs(s.vz) * b;
      if (hard) this.on('thud', s);
      if (m === 3 && Math.hypot(s.vx, s.vy, s.vz) < 1.2) this.rest(s);
      return;
    }
    if (Math.abs(s.x) > 10.85) { s.x = Math.sign(s.x) * 10.85; s.vx *= -b; }
    if (Math.abs(s.z) > 7.15) { s.z = Math.sign(s.z) * 7.15; s.vz *= -b; }
    if (s.y > WALL_H - 0.05) { s.y = WALL_H - 0.05; s.vy = -Math.abs(s.vy) * 0.3; }
    if (s.y < 0.03) {
      s.y = 0.03;
      if (Math.abs(s.vy) > 2) this.on('thud', s);
      s.vy = Math.abs(s.vy) * b * 0.6; s.vx *= 0.6; s.vz *= 0.6;
      if (Math.hypot(s.vx, s.vy, s.vz) < 1.2) this.rest(s);
    }
  },

  // A slipper that ends up out of reach (on a shelf, in a box) drops to the nearest free floor.
  rest(s) {
    const q = { x: s.x, z: s.z };
    World.slide(q, 0.28);
    if (Math.hypot(q.x - s.x, q.z - s.z) > 0.6 || s.y > 1.3) {
      const p = World.point(World.nearestFree(q.x, q.z));
      s.x = p.x; s.z = p.z; s.y = 0.03;
    }
    Object.assign(s, { state: 'floor', vx: 0, vy: 0, vz: 0, roll: 0, hit: null, hopped: false });
  },

  hideAll() {
    for (const k of this.kids) {
      k.spot = null;
      k.spot = this.freeSpot(k, 3);
      Object.assign(k, { x: k.spot.x, y: k.spot.y || 0, z: k.spot.z, yaw: k.spot.yaw, crouch: k.spot.crouch, mode: 'hide', path: [], seen: 0, giggle: 2 + k.n * 2 + Math.random() * 3, peek: 0, lid: false });
    }
  },

  attack() {
    if ((this.phase !== 'seek' && this.phase !== 'collect') || this.paused) return false;
    if (this.isKid()) {
      if (this.shieldWait > 0 || this.kids[this.online.me].hp <= 0) return false;
      this.shield = this.L.shield; this.shieldWait = this.L.rest;
      this.on('shield');
      return true;
    }
    if (this.wait > 0 || this.ammo < 1) return false;
    const f = this.forward();
    if (this.weapon.whip) {
      this.wait = this.weapon.wait;
      this.lash = { t: 0, done: false };
      this.on('lash');
      return true;
    }
    const s = this.inHand(), e = this.eye(), v = this.kind(s).speed;
    this.ammo--;
    this.wait = 0.35;
    // The hand is right of the eye; aim at a point ahead so that the slipper meets the cross.
    const side = { x: Math.cos(this.player.yaw) * 0.16, z: -Math.sin(this.player.yaw) * 0.16 };
    Object.assign(s, { state: 'fly', x: e.x + side.x + f.x * 0.25, y: e.y - 0.14, z: e.z + side.z + f.z * 0.25, yaw: this.player.yaw, roll: 0, hit: null, hopped: false });
    const aim = { x: e.x + f.x * 5 - s.x, y: e.y + f.y * 5 - s.y, z: e.z + f.z * 5 - s.z }, len = Math.hypot(aim.x, aim.y, aim.z);
    s.vx = aim.x / len * v; s.vz = aim.z / len * v; s.vy = aim.y / len * v + 6.5 * (5 / v) / 2;
    this.on('throw', s);
    return true;
  },

  whip(dt) {
    const l = this.lash;
    l.t += dt;
    if (!l.done && l.t >= 0.18) {
      l.done = true;
      const e = this.eye(), f = this.forward();
      let any = false;
      for (const k of this.kids) {
        if (k.mode === 'good' || k.mode === 'dizzy') continue;
        const y = Math.max(k.y + 0.2, Math.min(e.y, this.kidTop(k) - 0.2)), d = { x: k.x - e.x, y: y - e.y, z: k.z - e.z }, len = Math.hypot(d.x, d.y, d.z);
        if (len > this.weapon.range || (d.x * f.x + d.y * f.y + d.z * f.z) / len < Math.cos(0.3)) continue;
        if (!World.sees(e, { x: k.x, y: this.kidTop(k) - 0.15, z: k.z })) continue;
        this.hit(k);
        any = true;
      }
      if (!any) this.on('crack');
    }
    if (l.t > 0.42) this.lash = null;
  },

  hit(k) {
    k.hp--;
    if (this.online) k.safe = 1 + this.L.safe;
    Object.assign(k, { mode: 'dizzy', t: this.online ? 1 : 1.5, face: 'dizzy', lid: false, peek: 0, path: [] });
    this.on('hit', k);
    if (this.kids.every(o => o.hp <= 0)) this.end(true);
  },

  // ------------------------------------------------------------ children
  jump() {
    if (this.air > 0 || this.nook || this.stun > 0 || this.paused || (this.phase !== 'seek' && this.phase !== 'collect')) return false;
    this.rise = 3.8; this.air = 0.001; this.duck = false;
    this.on('jump');
    return true;
  },
  // A child ducks where it stands, or climbs into a hiding place within reach; again to come out.
  tuck() {
    if (!this.isKid() || this.stun > 0 || (this.phase !== 'seek' && this.phase !== 'collect')) return;
    const p = this.player;
    if (this.nook) return this.leaveNook();
    const s = this.nearNook();
    if (s && !this.duck) { this.nook = s; p.x = s.x; p.z = s.z; this.on('nook', s); } else this.duck = !this.duck;
  },
  nearNook() {
    const p = this.player, d = s => Math.hypot(s.x - p.x, s.z - p.z);
    return SPOTS.filter(s => d(s) < 1.4).sort((a, b) => d(a) - d(b))[0];
  },
  leaveNook() {
    if (!this.nook) return;
    Object.assign(this.player, World.point(this.nook.cell));
    this.nook = null; this.duck = false;
  },

  // A child played by a person: free ('run'), just hit ('dizzy') or caught ('good').
  person(k, dt) {
    k.safe = Math.max(0, k.safe - dt);
    if (this.online.me === k.n) {
      const p = this.player, s = this.nook;
      Object.assign(k, { x: p.x, z: p.z, y: s ? s.y || 0 : this.air, yaw: p.yaw + Math.PI, mv: this.moving ? 1 : 0, duck: s ? s.crouch : this.duck ? 1 : 0, lid: this.shield > 0 });
    } else { k.x += (k.tx - k.x) * Math.min(1, dt * 14); k.z += (k.tz - k.z) * Math.min(1, dt * 14); }
    k.crouch += (k.duck - k.crouch) * Math.min(1, dt * 9);
    if (k.mv) k.stride += dt * 24;
    if (k.mode === 'dizzy' && (k.t -= dt) <= 0) {
      k.mode = k.hp > 0 ? 'run' : 'good'; k.face = k.hp > 0 ? 'laugh' : 'good';
      if (k.hp <= 0) this.on('say', { k, text: pick(SORRY) });
    }
    // Hidden children giggle now and then, so the mother has something to go on.
    if (this.isMother() && k.mode === 'run' && (k.giggle -= dt) <= 0) { k.giggle = 10 + Math.random() * 6; this.on('giggle', k); }
  },
  freeSpot(k, minGap = 6) {
    const taken = this.kids.filter(o => o !== k).map(o => o.spot);
    const open = SPOTS.filter(s => !taken.includes(s) && s !== k.last);
    const far = open.filter(s => Math.hypot(s.x - this.player.x, s.z - this.player.z) > minGap);
    return pick(far.length ? far : open);
  },

  go(k, spot, hide) {
    const here = World.nearestFree(k.x, k.z);
    k.last = k.spot;
    k.spot = spot;
    k.path = World.route(here, spot.cell);
    if (hide) k.path.push({ x: spot.x, z: spot.z, y: spot.y || 0, hop: true });
    Object.assign(k, { mode: 'run', hide, face: 'laugh', crouch: 0, lid: false });
  },

  kid(k, dt) {
    if (k.mode === 'run') {
      const goal = k.path[0];
      if (!goal) {
        k.y = k.hide ? (k.spot.y || 0) : 0;
        if (k.hide) Object.assign(k, { mode: 'hide', crouch: k.spot.crouch, yaw: k.spot.yaw, seen: 0, giggle: 3 + Math.random() * 4 });
        else Object.assign(k, { mode: 'taunt', t: 1 + Math.random() * 1.5 });
        return;
      }
      const dx = goal.x - k.x, dz = goal.z - k.z, d = Math.hypot(dx, dz), v = k.speed * dt;
      k.stride += v * 7;
      if (d > 0.02) {
        const want = Math.atan2(dx, dz);
        k.yaw += Math.atan2(Math.sin(want - k.yaw), Math.cos(want - k.yaw)) * Math.min(1, dt * 12);
      }
      if (goal.hop) k.y = Math.max(goal.y, Math.min(0.75, d) * 0.8); else k.y = Math.max(0, k.y - dt * 3);
      if (d <= v) { k.x = goal.x; k.z = goal.z; k.path.shift(); } else { k.x += dx / d * v; k.z += dz / d * v; }
      if (this.L.lid) this.guard(k, dt);
    } else if (k.mode === 'taunt') {
      k.face = 'tongue';
      k.t -= dt;
      const want = Math.atan2(this.player.x - k.x, this.player.z - k.z);
      k.yaw += Math.atan2(Math.sin(want - k.yaw), Math.cos(want - k.yaw)) * Math.min(1, dt * 8);
      if (k.t <= 0) {
        if (Math.random() < 0.5) this.on('say', { k, text: pick(TAUNTS) });
        if (this.phase === 'lost') k.t = 2; else this.go(k, this.freeSpot(k, 0), false);
      }
    } else if (k.mode === 'hide') this.hide(k, dt);
    else if (k.mode === 'dizzy') {
      k.t -= dt;
      k.y = Math.max(0, k.y - dt * 2);
      k.crouch = 0;
      if (k.t <= 0) {
        if (k.hp > 0) { k.speed *= 1.05; this.go(k, this.freeSpot(k), true); } else {
          k.mode = 'good'; k.face = 'good'; k.spot = null;
          k.path = World.route(World.nearestFree(k.x, k.z), World.nearestFree(10.2 - k.n * 0.75, -0.8));
          this.on('say', { k, text: pick(SORRY) });
        }
      }
    } else if (k.mode === 'good') {
      const goal = k.path[0];
      if (!goal) { k.yaw = Math.PI * 0; return; }
      const dx = goal.x - k.x, dz = goal.z - k.z, d = Math.hypot(dx, dz), v = 2.4 * dt;
      k.stride += v * 7;
      k.yaw = Math.atan2(dx, dz);
      k.y = Math.max(0, k.y - dt * 2);
      if (d <= v) { k.x = goal.x; k.z = goal.z; k.path.shift(); } else { k.x += dx / d * v; k.z += dz / d * v; }
    }
  },

  // From level 4 on they carry a pot lid, held towards the mother for a moment.
  guard(k, dt) {
    k.lidT -= dt;
    if (k.lidT <= 0) { k.lid = !k.lid; k.lidT = k.lid ? 1 : 2.5 + Math.random() * 2; }
  },

  hide(k, dt) {
    k.giggle -= dt;
    if (k.giggle <= 0) {
      k.giggle = 6 + Math.random() * 5;
      k.peek = 1.1;
      this.on('giggle', k);
    }
    k.peek = Math.max(0, k.peek - dt);
    const goal = k.peek > 0 && k.peek < 1 ? 0 : k.spot.crouch;
    k.crouch += (goal - k.crouch) * Math.min(1, dt * 9);
    k.face = k.peek > 0 ? 'tongue' : 'laugh';
    const d = Math.hypot(k.x - this.player.x, k.z - this.player.z);
    if (d < 3 && World.sees(this.eye(), { x: k.x, y: this.kidTop(k) - 0.15, z: k.z })) k.seen += dt; else k.seen = Math.max(0, k.seen - dt * 0.5);
    if (k.seen > 1.3) {
      this.on('say', { k, text: pick(FOUND) });
      this.go(k, this.freeSpot(k), true);
    }
  },
};
