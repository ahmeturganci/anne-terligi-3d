'use strict';
// Page: drawing, sound, controls, menus.
{
const $ = id => document.getElementById(id);
const canvas = $('view');
const store = { get: (k, d) => { try { return JSON.parse(localStorage.getItem('terlik3d.' + k)) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem('terlik3d.' + k, JSON.stringify(v)); } catch { /* private window: nothing is remembered */ } } };
let stars = store.get('stars', []);
let soundOn = store.get('sound', true);
const touch = matchMedia('(pointer: coarse)').matches;
document.body.classList.toggle('touch', touch);
if (touch) $('keys').textContent = 'Solda parmağını sürükle: yürü. Sağda sürükle: etrafa bak.';

// ------------------------------------------------------------------ scene
let renderer, scene, camera, sun, sky, torch, hand;
let kidModels = [], slipperModels = [], held = null, whipLine = null, mom = null;

function setScene() {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x8fe3ff);
  camera = new THREE.PerspectiveCamera(72, 1, 0.03, 40);
  camera.rotation.order = 'YXZ';
  scene.add(camera);
  sky = new THREE.HemisphereLight(0xffffff, 0xd8b894, 1.9);
  sun = new THREE.DirectionalLight(0xffffff, 1.3);
  sun.position.set(3, 8, 5);
  torch = new THREE.SpotLight(0xfff0c0, 0, 14, 0.52, 0.35, 0.7);
  torch.position.set(0.1, -0.1, 0);
  torch.target.position.set(0, 0, -5);
  camera.add(torch, torch.target);
  scene.add(sky, sun);
  World.build();
  buildHouse(scene);
  hand = makeHand();
  hand.root.position.set(0.17, -0.17, -0.38);
  camera.add(hand.root);
  // The whip in the air: beads along a curve.
  whipLine = new THREE.Group();
  for (let i = 0; i < 36; i++) part(whipLine, 'ball', 0xc98a45, 0, 0, 0, 0.055 - i * 0.0008, 0.055 - i * 0.0008, 0.055 - i * 0.0008, 0.01);
  whipLine.visible = false;
  scene.add(whipLine);
  addEventListener('resize', resize);
  resize();
}
function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.fov = camera.aspect < 1 ? 85 : 68;
  camera.updateProjectionMatrix();
}

function setLevel() {
  for (const m of kidModels) scene.remove(m.root);
  for (const m of slipperModels) scene.remove(m);
  if (mom) scene.remove(mom.root);
  mom = null;
  if (Game.mom) { mom = makeMother(); mom.slipper = makeWeapon(Game.L.weapon); mom.hold.add(mom.slipper); scene.add(mom.root); }
  if (held) hand.hold.remove(held);
  kidModels = Game.kids.map(k => { const m = makeKid(k.who); scene.add(m.root); return m; });
  slipperModels = Game.slippers.map(s => {
    const g = new THREE.Group(), w = makeWeapon(s.kind || Game.L.weapon);
    const glow = new THREE.Mesh(new THREE.RingGeometry(0.24, 0.31, 28), new THREE.MeshBasicMaterial({ color: 0xffd52e, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
    glow.rotation.x = -Math.PI / 2;
    g.add(w, glow);
    g.userData = { w, glow };
    scene.add(g);
    return g;
  });
  held = null;
  const night = !!Game.L.night;
  sky.intensity = night ? 0.42 : 1.9;
  sky.color.set(night ? 0x8fa0ff : 0xffffff);
  sun.intensity = night ? 0.12 : 1.3;
  torch.intensity = night ? 16 : 0;
}

let clock = 0, swing = 0, shake = 0;
function draw(dt) {
  clock += dt;
  const p = Game.player;
  shake = Math.max(0, shake - dt * 3);
  if (Game.phase === 'menu') {
    camera.position.set(-6.2 + Math.sin(clock * 0.15) * 2.2, 1.7, -2.1);
    camera.rotation.set(-0.12, Math.sin(clock * 0.15) * 0.35 + 0.15, 0);
  } else {
    const bob = Math.sin(Game.walked * 4.2) * 0.028;
    camera.position.set(p.x, Game.eyeY() + bob, p.z);
    camera.rotation.set(p.pitch + (Math.random() - 0.5) * shake * 0.03, p.yaw + (Math.random() - 0.5) * shake * 0.03, 0);
    hand.root.position.x = 0.17 + Math.cos(Game.walked * 2.1) * 0.006;
  }
  hand.root.visible = (Game.phase === 'collect' || Game.phase === 'seek') && Game.isMother();
  // The hand shows the slipper that will be thrown next.
  const next = Game.inHand(), id = next ? next.kind || Game.L.weapon : null;
  if (id && (!held || held.userData.id !== id)) {
    if (held) hand.hold.remove(held);
    held = makeWeapon(id); held.userData.id = id; held.scale.setScalar(0.6);
    hand.hold.add(held);
  }
  if (held) held.visible = Game.ammo > 0 && !(Game.lash && Game.weapon.whip);
  swing = Math.max(0, swing - dt * 4);
  const a = Math.sin(swing * Math.PI);
  hand.root.rotation.set(-a * 0.7, a * 0.35, 0);
  hand.root.position.z = -0.38 - a * 0.1;

  Game.slippers.forEach((s, i) => {
    const g = slipperModels[i];
    if (!g) return;
    g.visible = s.state !== 'hand';
    const lies = s.state !== 'fly';
    g.position.set(s.x, s.y + (s.state === 'lost' ? 0.14 + Math.sin(clock * 3 + i) * 0.05 : 0.02), s.z);
    g.userData.w.rotation.set(lies ? 0 : -s.roll, s.yaw + (s.state === 'lost' ? clock * 1.5 : 0), 0, 'YXZ');
    g.userData.w.scale.setScalar(Game.weapon.whip ? 1.5 : lies ? 1.35 : 1.2);
    g.userData.glow.visible = lies;
    g.userData.glow.position.y = s.state === 'lost' ? -0.13 - Math.sin(clock * 3 + i) * 0.05 : 0.01;
    g.userData.glow.scale.setScalar(1 + Math.sin(clock * 5) * 0.12);
  });
  Game.kids.forEach((k, i) => { if (kidModels[i]) poseKid(k, kidModels[i]); });
  if (mom) {
    const m = Game.mom, sw = m.mv ? Math.sin(clock * 11) * 0.7 : 0;
    mom.root.position.set(m.x, m.y, m.z);
    mom.root.rotation.y = m.yaw + Math.PI;
    mom.legs[0].rotation.x = sw; mom.legs[1].rotation.x = -sw;
    mom.arms[1].rotation.x = -sw;
    mom.arms[0].rotation.x = m.ammo ? -2.5 : sw; // a slipper in the hand is held up high
    mom.slipper.visible = m.ammo > 0;
  }

  const l = Game.lash;
  whipLine.visible = !!l;
  if (l) {
    const e = Game.eye(), f = Game.forward(), c = Math.cos(p.yaw), s = Math.sin(p.yaw);
    const out = l.t < 0.18 ? l.t / 0.18 : 1 - (l.t - 0.18) / 0.24, len = Game.weapon.range * Math.max(0.05, out);
    whipLine.children.forEach((b, i) => {
      const t = i / 35, wave = Math.sin(t * 11 - l.t * 40) * 0.2 * (1 - out) * t + Math.sin(t * Math.PI) * 0.22 * out;
      const side = 0.2 * (1 - t);
      b.position.set(e.x + c * side + f.x * len * t, e.y - 0.17 * (1 - t) + f.y * len * t + wave, e.z - s * side + f.z * len * t);
    });
  }
  renderer.render(scene, camera);
}

function poseKid(k, m) {
  m.root.visible = !k.gone && !(Game.online && Game.online.me === k.n) && !(k.safe > 0 && k.mode !== 'dizzy' && Math.sin(clock * 30) > 0.2); // blinks while it cannot be hit // my own child is not drawn: I look out of its eyes
  m.root.position.set(k.x, 0, k.z);
  m.root.rotation.y = k.yaw;
  m.rig.position.y = k.y;
  m.rig.scale.set(1 + k.crouch * 0.1, 1 - k.crouch * 0.32, 1 + k.crouch * 0.1);
  m.face.material = Art.face[k.face];
  const run = Game.online ? k.mv && k.mode !== 'dizzy' : k.mode === 'run' || (k.mode === 'good' && k.path.length), sw = run ? Math.sin(k.stride) * 0.95 : 0;
  m.legs[0].rotation.x = sw; m.legs[1].rotation.x = -sw;
  m.arms[0].rotation.set(-sw, 0, -0.25); m.arms[1].rotation.set(sw, 0, 0.25);
  if (run) m.rig.position.y += Math.abs(Math.cos(k.stride)) * 0.05;
  if (k.mode === 'taunt') { m.arms[0].rotation.set(0, 0, -2.5 + Math.sin(clock * 14) * 0.35); m.arms[1].rotation.set(0, 0, 2.5 - Math.sin(clock * 14) * 0.35); }
  if (k.lid) m.arms[1].rotation.set(-1.4, 0, 0);
  const dizzy = k.mode === 'dizzy';
  m.rig.rotation.z = dizzy ? Math.sin(clock * 9) * 0.16 : k.mode === 'taunt' ? Math.sin(clock * 9) * 0.08 : 0;
  m.rig.rotation.x = run ? 0.12 : 0;
  m.rig.rotation.y = dizzy && Game.weapon.whip ? clock * 14 : 0;
  m.stars.visible = dizzy; m.stars.rotation.y = clock * 5;
  for (const r of m.ropes) r.visible = dizzy && !!Game.weapon.whip;
  m.halo.visible = k.mode === 'good'; m.halo.position.y = 1.36 + Math.sin(clock * 3) * 0.02;
  m.lid.visible = k.lid;
}

// ------------------------------------------------------------------ sound
let ac = null, music = null;
const clips = {};
async function startSound() {
  if (ac) { ac.resume(); return; }
  try {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    ac.resume();
    await Promise.all(['boing', 'click', 'found', 'giggle', 'lose', 'music', 'ow', 'slap', 'thud', 'tick', 'tink', 'whip', 'whoosh', 'win'].map(async id => {
      clips[id] = await ac.decodeAudioData(await (await fetch(`audio/${id}.wav`)).arrayBuffer());
    }));
    music = ac.createBufferSource();
    music.buffer = clips.music; music.loop = true;
    music.gain = ac.createGain(); music.gain.gain.value = soundOn ? 0.16 : 0;
    music.connect(music.gain).connect(ac.destination);
    music.start();
  } catch (e) { console.warn('no sound', e); }
}
// at: a place in the house; it is quieter far away and comes from its side.
function play(id, at, pitch = 1) {
  if (!soundOn || !clips[id]) return;
  const s = ac.createBufferSource(), g = ac.createGain();
  s.buffer = clips[id];
  s.playbackRate.value = pitch * (0.95 + Math.random() * 0.1);
  let out = s.connect(g);
  if (at) {
    const p = Game.player, dx = at.x - p.x, dz = at.z - p.z, d = Math.hypot(dx, dz) || 1;
    g.gain.value = Math.max(0.12, 1 / (1 + d * 0.22));
    if (ac.createStereoPanner) { const pan = ac.createStereoPanner(); pan.pan.value = (dx * Math.cos(p.yaw) - dz * Math.sin(p.yaw)) / d * 0.85; out = out.connect(pan); }
  }
  out.connect(ac.destination);
  s.start();
}
function setSound(on) {
  soundOn = on;
  store.set('sound', on);
  if (music) music.gain.gain.value = on ? 0.16 : 0;
  for (const b of document.querySelectorAll('.sound')) b.textContent = on ? 'Ses açık' : 'Ses kapalı';
}

// ------------------------------------------------------------------ words over the picture
const v3 = new THREE.Vector3();
const pops = [];
function pop(cls, text, at, secs, follow) {
  const el = document.createElement('div');
  el.className = cls;
  el.textContent = text;
  $('words').append(el);
  pops.push({ el, at, follow, until: performance.now() + secs * 1000 });
}
function placePops() {
  const now = performance.now();
  for (let i = pops.length - 1; i >= 0; i--) {
    const o = pops[i];
    if (now > o.until) { o.el.remove(); pops.splice(i, 1); continue; }
    const k = o.follow;
    v3.set(k ? k.x : o.at.x, k ? Game.kidTop(k) + 0.35 : o.at.y, k ? k.z : o.at.z).project(camera);
    let x = v3.x, y = v3.y;
    const behind = v3.z > 1;
    if (behind) { x = -x; y = -0.2; }
    const off = behind || Math.abs(x) > 0.86 || Math.abs(y) > 0.8;
    if (behind) x = x < 0 ? -0.86 : 0.86;
    // Giggles from outside the view stick to the edge they come from; other words are only shown in view.
    o.el.hidden = off && !o.el.classList.contains('hint');
    x = Math.max(-0.86, Math.min(0.86, x)); y = Math.max(-0.7, Math.min(0.62, y));
    o.el.style.transform = `translate(-50%,-50%) translate(${(x * 0.5 + 0.5) * innerWidth}px,${(0.5 - y * 0.5) * innerHeight}px)`;
  }
}

// ------------------------------------------------------------------ what happens in the game
const pings = [];
let taught = false; // the throw hint is shown at the first pickup
const kidAt = k => ({ x: k.x, y: Game.kidTop(k), z: k.z });
Game.on = (what, d) => {
  Net.event(what, d);
  if (what === 'start') setLevel();
  if (what === 'pickup') {
    play('found', null, 1.1); pop('burst small', 'ALDIM!', { x: d.x, y: 0.7, z: d.z }, 0.7);
    if (!taught) { taught = true; note(touch ? 'Terlik elinde! Çocuğu görünce FIRLAT düğmesine bas.' : 'Terlik elinde! Çocuğu görünce tıkla ya da F tuşuna bas.', 6); }
  }
  if (what === 'throw') { play('whoosh'); swing = 1; }
  if (what === 'lash') { play('whip'); swing = 1; }
  if (what === 'crack') pop('burst small', 'ŞAK!', aimPoint(2.6), 0.4);
  if (what === 'thud') play('thud', d);
  if (what === 'hop') play('boing', d);
  if (what === 'blocked') { play('tink', d); pop('burst blue', 'TINN!', kidAt(d), 0.7); }
  if (what === 'hit') {
    play('slap', d); play('ow', d, d.who === 'elif' ? 1.2 : 1);
    pop('burst', Game.weapon.whip ? 'ŞAAAK!' : pick(['ŞLAP!', 'PAT!', 'KÜT!', 'ŞAK!']), kidAt(d), 0.8);
    shake = 1;
    navigator.vibrate?.(60);
  }
  if (what === 'say') { pop('bubble', d.text, null, 1.4, d.k); if (Game.phase !== 'collect') play('giggle', d.k); }
  if (what === 'giggle') { play('giggle', d, 0.9 + d.n * 0.12); pop('bubble hint', 'Hihihi!', null, 1.5, d); pings.push({ x: d.x, z: d.z, t: 1.6 }); }
  if (what === 'tick') play('tick');
  if (what === 'shield') play('tink');
  if (what === 'jump') play('whoosh', null, 1.5);
  if (what === 'nook') { play('boing'); note(`Saklandın: ${d.id}. Çıkmak için ${touch ? 'ÇIK düğmesine' : 'C tuşuna'} bas.`, 4); }
  if (what === 'seek') { play('found'); note(Game.weapon.whip ? 'Kırbaç sende! Kıkırdamaları dinle, çocuklara yaklaş.' : 'Terlikler tamam! Kıkırdamaları dinle, çocukları bul.', 5); }
  // Online the children hear the other tune: the mother's win is their loss.
  if (what === 'won') { play(Game.isKid() ? 'lose' : 'win'); setTimeout(() => result(true, d), 2200); }
  if (what === 'lost') { play(Game.isKid() ? 'win' : 'lose'); setTimeout(() => result(false, d), 1300); }
};
function aimPoint(d) { const e = Game.eye(), f = Game.forward(); return { x: e.x + f.x * d, y: e.y + f.y * d, z: e.z + f.z * d }; }

let noteT = 0;
function note(text, secs = 3.5) { $('note').textContent = text; $('note').hidden = false; noteT = secs; }
// Throwing with an empty hand says why nothing happens.
function attack() {
  const playing = (Game.phase === 'collect' || Game.phase === 'seek') && !Game.paused;
  if (playing && !Game.ammo && Game.isMother()) note(Game.phase === 'collect' ? 'Elin boş. Önce parlayan bir terlik bul!' : 'Elinde terlik yok. Yerdeki terliği al!');
  return Game.attack();
}

// ------------------------------------------------------------------ head-up display
const map = $('map').getContext('2d');
let nearWas = null; // the hiding place the child was last told about
function hud(dt) {
  $('hud').hidden = Game.phase === 'menu';
  $('throw').hidden = locked() || (Game.phase !== 'seek' && Game.phase !== 'collect') || (Game.isMother() ? !Game.ammo : Game.kids[Game.online.me].hp <= 0);
  const kid = Game.isKid(), live = Game.phase === 'seek' || Game.phase === 'collect', near = kid && !Game.nook && !Game.duck && Game.nearNook();
  $('throw').textContent = kid ? 'KALKAN' : 'FIRLAT';
  $('throw').disabled = kid && Game.shieldWait > 0;
  $('tuck').hidden = !kid || !live || locked();
  $('jump').hidden = !live || locked();
  // A caught child watches the rest in grey.
  canvas.style.filter = kid && Game.kids[Game.online.me].hp <= 0 && Game.phase !== 'menu' ? 'grayscale(1) brightness(0.85)' : '';
  $('tuck').textContent = Game.nook ? 'ÇIK' : Game.duck ? 'KALK' : near ? 'SAKLAN' : 'ÇÖMEL';
  if (near && near !== nearWas) note(`Saklanma yeri: ${near.id}. ${touch ? 'SAKLAN düğmesine' : 'C tuşuna'} bas.`, 3);
  nearWas = near || (Game.nook ? nearWas : null);
  $('cross').hidden = Game.isKid();
  if (Game.phase === 'menu') return;
  noteT -= dt;
  if (noteT <= 0) $('note').hidden = true;
  $('time').textContent = `${Math.floor(Math.ceil(Game.time) / 60)}:${String(Math.ceil(Game.time) % 60).padStart(2, '0')}`;
  $('time').classList.toggle('late', Game.time < 15);
  const total = Game.slippers.length;
  if (Game.isKid()) {
    const me = Game.kids[Game.online.me];
    $('goal').textContent = me.hp > 0 ? `Saklan! Canın: ${me.hp}` : 'Yakalandın! Artık izliyorsun.';
    $('heat').hidden = me.hp <= 0;
    $('heat').className = 'tag ' + (Game.shield > 0 ? 'warm' : Game.shieldWait > 0 ? 'cold' : 'ammo');
    $('heat').textContent = Game.shield > 0 ? `Kalkan açık: ${Math.ceil(Game.shield)}` : Game.shieldWait > 0 ? `Kalkan ${Math.ceil(Game.shieldWait)} sn sonra` : touch ? 'Kalkan hazır' : 'Kalkan hazır: E';
  } else if (Game.phase === 'collect') {
    $('goal').textContent = Game.weapon.whip ? 'Kırbacı bul' : `Terlikleri topla: ${Game.slippers.filter(s => s.state !== 'lost').length} / ${total}`;
    let near = 99;
    for (const s of Game.slippers) if (s.state === 'lost') near = Math.min(near, Math.hypot(s.x - Game.player.x, s.z - Game.player.z));
    const w = near < 3 ? ['Sıcak!', 'hot'] : near < 7 ? ['Ilık', 'warm'] : ['Soğuk', 'cold'];
    $('heat').textContent = w[0]; $('heat').className = 'tag ' + w[1]; $('heat').hidden = false;
  } else {
    const left = Game.kids.filter(k => k.hp > 0).length;
    $('goal').textContent = left ? `Çocukları bul: ${left} kaldı` : 'Hepsi yakalandı!';
    $('heat').hidden = !!Game.weapon.whip || Game.phase !== 'seek';
    $('heat').className = 'tag ' + (Game.ammo ? 'ammo' : 'hot');
    $('heat').textContent = Game.ammo ? `${Game.online ? Game.kind(Game.inHand()).name : 'Terlik'}: ${Game.ammo}` : 'Terliği yerden al!';
  }
  // Plan of the house: rooms, the mother, dropped slippers, and a ring where someone giggled.
  const S = 7, X = x => (x + 11.4) * S, Z = z => (z + 7.7) * S;
  map.clearRect(0, 0, 160, 108);
  for (const r of ROOMS) {
    map.fillStyle = '#' + r.wall.toString(16).padStart(6, '0'); map.strokeStyle = '#1b1720'; map.lineWidth = 2;
    map.fillRect(X(r.x0), Z(r.z0), (r.x1 - r.x0) * S, (r.z1 - r.z0) * S); map.strokeRect(X(r.x0), Z(r.z0), (r.x1 - r.x0) * S, (r.z1 - r.z0) * S);
  }
  map.fillStyle = '#fff';
  for (const d of DOORS) d.line === 'z' ? map.fillRect(X(d.at) - 5, Z(d.pos) - 1.5, 10, 3) : map.fillRect(X(d.pos) - 1.5, Z(d.at) - 5, 3, 10);
  map.fillStyle = '#e8362f';
  for (const s of Game.slippers) if (s.state === 'floor') { map.beginPath(); map.arc(X(s.x), Z(s.z), 3.2, 0, 7); map.fill(); map.stroke(); }
  for (let i = pings.length - 1; i >= 0; i--) {
    const o = pings[i];
    if ((o.t -= dt) <= 0) { pings.splice(i, 1); continue; }
    map.strokeStyle = '#7b2fb5'; map.lineWidth = 3; map.beginPath(); map.arc(X(o.x), Z(o.z), 4 + (1.6 - o.t) * 8, 0, 7); map.stroke();
  }
  const p = Game.player;
  map.save(); map.translate(X(p.x), Z(p.z)); map.rotate(-p.yaw);
  map.fillStyle = '#7b2fb5'; map.strokeStyle = '#1b1720'; map.lineWidth = 1.5;
  map.beginPath(); map.moveTo(0, -7); map.lineTo(5, 5); map.lineTo(-5, 5); map.closePath(); map.fill(); map.stroke();
  map.restore();
}

// ------------------------------------------------------------------ menus
const LAYERS = ['menu', 'levels', 'pause', 'result', 'online', 'lobby'];
let layer = null;
function show(id) { layer = id; for (const l of LAYERS) $(l).hidden = l !== id; if (id) document.exitPointerLock?.(); }
function openLevels() {
  Game.phase = 'menu'; Game.paused = false;
  $('cards').replaceChildren(...LEVELS.map((L, i) => {
    const b = document.createElement('button'), open = i === 0 || stars[i - 1] > 0;
    b.className = 'card'; b.disabled = !open; b.id = 'level-' + (i + 1);
    const pic = document.createElement('img'); pic.src = `art/w_${L.weapon}.svg`; pic.alt = '';
    const h = document.createElement('b'); h.textContent = `${i + 1}. ${L.title}`;
    const st = document.createElement('span'); st.className = 'stars'; st.textContent = open ? '★'.repeat(stars[i] || 0) + '☆'.repeat(3 - (stars[i] || 0)) : 'Kilitli';
    b.append(pic, h, st);
    b.onclick = () => begin(i);
    return b;
  }));
  show('levels');
}
function begin(i) {
  startSound(); play('click');
  while (pops.length) pops.pop().el.remove();
  taught = false;
  Game.start(i);
  show(null);
  lock();
  note(i === 0 ? (touch ? 'Solda yürü, sağda etrafa bak. Parlayan terliklerin üstüne git.' : 'WASD ile yürü, fareyle bak. Parlayan terliklerin üstüne git.') : `${Game.weapon.name}: ${Game.weapon.tip}`);
}
function pause() { if (['collect', 'seek'].includes(Game.phase) && !Game.paused && layer !== 'pause') { Game.paused = !Game.online; $('to-levels').textContent = Game.online ? 'Odadan çık' : 'Seviyeler'; show('pause'); } } // an online game goes on behind the panel
function resume() { Game.paused = false; show(null); lock(); }
function result(won, why) {
  if (Game.phase !== 'won' && Game.phase !== 'lost') return;
  $('again').hidden = !!Game.online;
  $('to-levels-2').textContent = Game.online ? 'Odaya dön' : 'Seviyeler';
  if (Game.online) {
    const kid = Game.isKid();
    $('result-title').textContent = why ? 'Oyun bitti' : won ? (kid ? 'Yakalandınız!' : 'Anne kazandı!') : kid ? 'Kazandınız!' : 'Çocuklar kazandı!';
    $('result-text').textContent = why || (won ? 'Bütün çocuklar yakalandı.' : 'Süre bitti, anne hepsini bulamadı.');
    $('result-stars').textContent = '';
    $('result-pic').src = won ? 'art/mother_happy.svg' : 'art/mother.svg';
    $('next').hidden = true;
    show('result');
    return;
  }
  if (won) { stars[Game.level] = Math.max(stars[Game.level] || 0, Game.stars); store.set('stars', stars); }
  const last = Game.level === LEVELS.length - 1;
  $('result-title').textContent = won ? (last ? 'Ev derli toplu!' : 'Anne kazandı!') : 'Çocuklar kazandı!';
  $('result-text').textContent = won ? (last ? 'Anne nihayet çayını sıcak içebilecek.' : `Kalan süre: ${Math.ceil(Game.time)} saniye`) : 'Süre bitti. Bir daha dene!';
  $('result-stars').textContent = won ? '★'.repeat(Game.stars) + '☆'.repeat(3 - Game.stars) : '';
  $('result-pic').src = won ? 'art/mother_happy.svg' : 'art/mother.svg';
  $('next').hidden = !won || last;
  show('result');
}

// ------------------------------------------------------------------ controls
const keys = {};
let dragLook = false; // set when the browser refuses to capture the mouse
const locked = () => document.pointerLockElement === canvas;
function lock() {
  canvas.focus();
  if (touch || dragLook) return;
  try { const p = canvas.requestPointerLock(); p?.catch?.(() => { dragLook = true; }); } catch { dragLook = true; }
}
document.addEventListener('pointerlockerror', () => { dragLook = true; if (Game.phase === 'collect') note('WASD ile yürü. Fareyi basılı tutup sürükle: bak. Tıkla: fırlat.'); });
document.addEventListener('pointerlockchange', () => { if (!locked() && !dragLook && !touch) pause(); });
function look(dx, dy, k) {
  const p = Game.player;
  if (Game.paused || Game.phase === 'menu') return;
  p.yaw -= dx * k;
  p.pitch = Math.max(-1.2, Math.min(1.1, p.pitch - dy * k));
}
addEventListener('keydown', e => {
  if (e.code === 'Escape' || e.code === 'KeyP') { if (Game.paused) resume(); else pause(); return; }
  if ($('hud').hidden || Game.paused) return;
  // Space jumps. Mother: click, F or Enter throws. Child: C ducks or hides, E (or a click) raises the lid.
  const kid = Game.isKid(), does = e.code === 'Space' ? () => Game.jump() : kid && e.code === 'KeyC' ? () => Game.tuck() : e.code === 'KeyF' || e.code === 'Enter' || (kid && e.code === 'KeyE') ? attack : null;
  if (does) { if (!e.repeat) does(); e.preventDefault(); }
  if (e.code.startsWith('Arrow')) e.preventDefault();
  keys[e.code] = true;
});
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
document.addEventListener('visibilitychange', () => { if (document.hidden && !Game.online) pause(); });
addEventListener('mousemove', e => { if (locked()) look(e.movementX, e.movementY, 0.0023); });

const stick = { id: null, x: 0, y: 0 };
const looks = new Map();
canvas.addEventListener('pointerdown', e => {
  if (locked()) { if (e.button === 0) attack(); return; }
  if (e.pointerType === 'mouse' && !touch && !dragLook && !Game.paused && Game.phase !== 'menu') { lock(); return; } // the first click only captures the mouse
  if (e.pointerType !== 'mouse' && e.clientX < innerWidth * 0.42 && stick.id === null) {
    Object.assign(stick, { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: 0, y: 0 });
    $('stick').hidden = false; $('stick').style.left = e.clientX + 'px'; $('stick').style.top = e.clientY + 'px';
    $('knob').style.transform = '';
  } else looks.set(e.pointerId, { x: e.clientX, y: e.clientY, far: 0, t: performance.now() });
  try { canvas.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
});
canvas.addEventListener('pointermove', e => {
  if (e.pointerId === stick.id) {
    const dx = e.clientX - stick.x0, dy = e.clientY - stick.y0, d = Math.hypot(dx, dy) || 1, k = Math.min(1, d / 50) / d;
    stick.x = dx * k; stick.y = dy * k;
    $('knob').style.transform = `translate(${stick.x * 42}px,${stick.y * 42}px)`;
  }
  const l = looks.get(e.pointerId);
  if (l) { const dx = e.clientX - l.x, dy = e.clientY - l.y; l.far += Math.hypot(dx, dy); look(dx, dy, e.pointerType === 'mouse' ? 0.0045 : 0.0062); l.x = e.clientX; l.y = e.clientY; }
});
const lift = e => {
  if (e.pointerId === stick.id) { stick.id = null; stick.x = stick.y = 0; $('stick').hidden = true; }
  const l = looks.get(e.pointerId);
  if (l && e.type === 'pointerup' && e.pointerType === 'mouse' && l.far < 12 && performance.now() - l.t < 500) attack();
  looks.delete(e.pointerId);
};
canvas.addEventListener('pointerup', lift);
canvas.addEventListener('pointercancel', lift);
canvas.addEventListener('contextmenu', e => e.preventDefault());

function readInput(dt) {
  const i = Game.input, on = (...c) => c.some(k => keys[k]) ? 1 : 0;
  i.x = on('KeyD') - on('KeyA') + stick.x;
  i.z = on('KeyS', 'ArrowDown') - on('KeyW', 'ArrowUp') + stick.y;
  i.run = !!on('ShiftLeft', 'ShiftRight') || Math.hypot(stick.x, stick.y) > 0.95;
  look(on('ArrowRight') - on('ArrowLeft'), 0, dt * 2.4);
}

$('play').onclick = () => { startSound(); play('click'); openLevels(); };
$('back').onclick = () => { play('click'); show('menu'); };
$('pause-button').onclick = pause;
$('resume').onclick = resume;
$('to-levels').onclick = () => { if (Game.online) leave(); else openLevels(); };
$('to-levels-2').onclick = () => { if (Game.online) toLobby(); else openLevels(); };
$('again').onclick = () => begin(Game.level);
$('next').onclick = () => begin(Game.level + 1);
$('throw').addEventListener('pointerdown', e => { e.preventDefault(); attack(); });
$('tuck').addEventListener('pointerdown', e => { e.preventDefault(); Game.tuck(); });
$('jump').addEventListener('pointerdown', e => { e.preventDefault(); Game.jump(); });
for (const b of document.querySelectorAll('.sound')) b.onclick = () => { setSound(!soundOn); play('click'); };

// ------------------------------------------------------------------ online rooms
const LETTERS = 'ABCDEFGHJKLMNPRSTUVYZ';
function enter(host) {
  startSound(); play('click');
  const name = $('name').value.trim().slice(0, 12) || 'Oyuncu', code = host ? Array.from({ length: 4 }, () => pick(LETTERS)).join('') : $('code').value.trim().toUpperCase();
  if (!window.mqtt) { $('net-msg').textContent = 'Online oyun için gereken dosya yüklenemedi.'; return; }
  if (!host && code.length !== 4) { $('net-msg').textContent = 'Oda kodu 4 harftir.'; return; }
  store.set('name', name);
  $('net-msg').textContent = 'Bağlanıyor…';
  Net.open(code, name, host);
}
function leave() { Net.close(); Game.phase = 'menu'; Game.online = null; Game.paused = false; $('net-msg').textContent = ''; show('menu'); }
function toLobby() { Game.phase = 'menu'; Game.paused = false; lobby(); show('lobby'); }
function lobby() {
  $('room').textContent = Net.room;
  $('people').replaceChildren(...Net.players.map((p, i) => { const li = document.createElement('li'); li.textContent = p.name + (p.id === Net.me ? ' (sen)' : '') + (i === 0 ? ' · oda sahibi' : ''); return li; }));
  $('go').hidden = !Net.host;
  $('go').disabled = Net.players.length < 2;
  $('lobby-msg').textContent = !Net.host ? 'Oda sahibi başlatınca oyun açılır.' : Net.players.length < 2 ? 'En az 2 kişi gerekli. Kodu bir arkadaşına gönder.' : 'Herkes geldiyse başlat!';
}
Net.say = (what, d) => {
  if (what === 'lobby') { lobby(); if (layer === 'online') show('lobby'); }
  if (what === 'closed') { Game.phase = 'menu'; Game.online = null; Game.paused = false; $('net-msg').textContent = d; show('online'); }
  if (what === 'start') {
    while (pops.length) pops.pop().el.remove();
    taught = false;
    show(null);
    canvas.focus();
    nearWas = null;
    note(Game.isKid() ? (touch ? 'Çocuksun: saklan! Sağdaki düğmeler: çömel, kalkan, zıpla.' : 'Çocuksun: saklan! C: çömel ya da saklan. E: kalkan. Boşluk: zıpla.') : 'Annesin! Terlikleri topla, çocukları bul.', 8);
  }
};
$('online-button').onclick = () => { startSound(); play('click'); show('online'); };
$('online-back').onclick = () => { play('click'); leave(); };
$('make').onclick = () => enter(true);
$('join').onclick = () => enter(false);
$('leave').onclick = leave;
$('go').onclick = () => { play('click'); Net.start(); };
$('copy').onclick = async () => {
  const link = `${location.origin}${location.pathname}?oda=${Net.room}`;
  try { await navigator.clipboard.writeText(link); $('lobby-msg').textContent = 'Bağlantı kopyalandı.'; } catch { $('lobby-msg').textContent = link; }
};
addEventListener('pagehide', () => Net.close()); // tell the room at once instead of leaving it to the broker
for (const el of document.querySelectorAll('.version')) el.textContent = 'sürüm ' + VERSION;
$('name').value = store.get('name', '');
const invited = (new URLSearchParams(location.search).get('oda') || '').toUpperCase().slice(0, 4);
$('code').value = invited;

// ------------------------------------------------------------------ start
let last = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000 || 0);
  last = now;
  readInput(dt);
  Game.step(dt);
  Net.tick(dt);
  draw(Game.paused ? 0 : dt);
  hud(dt);
  placePops();
}
(async () => {
  try {
    if (!window.THREE) throw new Error('Three.js yüklenemedi');
    await loadFaces();
    setScene();
    setSound(soundOn);
    $('wait').remove();
    show(invited ? 'online' : 'menu');
    requestAnimationFrame(frame);
  } catch (e) { $('wait-text').textContent = 'Oyun açılamadı: ' + e.message; console.error(e); }
})();
window.debugDraw = () => { draw(0.016); hud(0.016); placePops(); };
}
