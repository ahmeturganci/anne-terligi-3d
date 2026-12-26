'use strict';
// Everything that is drawn: toon materials, the house meshes, children, weapons and the mother's hand.

const GEO = {
  cube: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 18),
  cone: new THREE.CylinderGeometry(0.32, 0.5, 1, 16),
  ball: new THREE.SphereGeometry(0.5, 18, 14),
  half: new THREE.SphereGeometry(0.5, 18, 9, 0, Math.PI * 2, 0, Math.PI / 2),
};
const STEPS = (() => {
  const t = new THREE.DataTexture(new Uint8Array([150, 150, 150, 255, 215, 215, 215, 255, 255, 255, 255, 255]), 3, 1);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
})();
const HULL = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
const toonCache = {};
const toon = c => toonCache[c] || (toonCache[c] = new THREE.MeshToonMaterial({ color: c, gradientMap: STEPS }));

// A coloured shape with a black outline of even width.
function part(parent, geo, color, x, y, z, w, h, d, line = 0.018) {
  const m = new THREE.Mesh(GEO[geo], toon(color));
  m.position.set(x, y, z);
  m.scale.set(w, h, d);
  if (line) {
    const o = new THREE.Mesh(GEO[geo], HULL);
    o.scale.set(1 + 2 * line / w, 1 + 2 * line / h, 1 + 2 * line / d);
    m.add(o);
  }
  parent.add(m);
  return m;
}

// Pictures are fetched as text and turned into canvases: a sandboxed page may not use its own files as textures directly.
const Art = { face: {} };
async function loadFaces() {
  await Promise.all(['laugh', 'tongue', 'dizzy', 'good'].map(async id => {
    const svg = await (await fetch(`art/face_${id}.svg`)).text();
    const img = new Image();
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    await img.decode();
    const c = document.createElement('canvas');
    c.width = 256; c.height = 256;
    c.getContext('2d').drawImage(img, img.width * 0.15, img.height * 0.29, img.width * 0.7, img.height * 0.6, 0, 0, 256, 256);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    Art.face[id] = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  }));
}

function buildHouse(scene) {
  const g = new THREE.Group();
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3(), col = new THREE.Color();
  for (const kind of ['cube', 'cyl', 'ball']) {
    const list = World.shapes[kind], lined = list.filter(o => o.line);
    const body = new THREE.InstancedMesh(GEO[kind], new THREE.MeshToonMaterial({ gradientMap: STEPS }), list.length);
    const hull = new THREE.InstancedMesh(GEO[kind], HULL, lined.length);
    const place = (o, extra) => m.compose(v.set(o.x, o.y, o.z), q.setFromEuler(e.set(o.rx, o.ry, o.rz)), s.set(o.w + extra, o.h + extra, o.d + extra));
    list.forEach((o, i) => { body.setMatrixAt(i, place(o, 0)); body.setColorAt(i, col.set(o.color)); });
    lined.forEach((o, i) => hull.setMatrixAt(i, place(o, o.line * 2)));
    body.frustumCulled = hull.frustumCulled = false;
    g.add(body, hull);
  }
  for (const r of ROOMS) {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const x = c.getContext('2d');
    x.fillStyle = r.floor; x.fillRect(0, 0, 256, 256);
    if (r.tiles) { x.fillStyle = r.line; x.fillRect(0, 0, 128, 128); x.fillRect(128, 128, 128, 128); } else {
      x.strokeStyle = r.line; x.lineWidth = 5;
      for (let i = 0; i < 4; i++) { x.strokeRect(-10, i * 64, 276, 64); const k = (i * 90 + 40) % 256; x.beginPath(); x.moveTo(k, i * 64); x.lineTo(k, i * 64 + 64); x.stroke(); }
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    const w = r.x1 - r.x0, d = r.z1 - r.z0;
    t.repeat.set(w / 1.6, d / 1.6);
    const f = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshToonMaterial({ map: t, gradientMap: STEPS }));
    f.rotation.x = -Math.PI / 2;
    f.position.set((r.x0 + r.x1) / 2, 0, (r.z0 + r.z1) / 2);
    g.add(f);
    const top = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshToonMaterial({ color: 0xfff6e6, gradientMap: STEPS }));
    top.rotation.x = Math.PI / 2;
    top.position.set(f.position.x, WALL_H, f.position.z);
    g.add(top);
    const lamp = part(g, 'ball', 0xfff3c4, f.position.x, WALL_H - 0.2, f.position.z, 0.45, 0.3, 0.45, 0.02);
    lamp.material = new THREE.MeshBasicMaterial({ color: 0xfff3c4 });
  }
  scene.add(g);
}

// ------------------------------------------------------------------ children
const LOOKS = {
  kerem: { name: 'Kerem', skin: 0xf7c08f, shirt: 0xe8362f, trim: 0xffffff, pants: 0x2f62c9, shoe: 0xffd52e },
  elif: { name: 'Elif', skin: 0xf9cda4, shirt: 0xffc928, trim: 0xff5fa2, pants: 0xf9cda4, shoe: 0xff5fa2 },
  can: { name: 'Can', skin: 0xe09c68, shirt: 0x22a45a, trim: 0xffd52e, pants: 0x7a4b2a, shoe: 0xe8362f },
  deniz: { name: 'Deniz', skin: 0xfbd3b0, shirt: 0x7c4dd6, trim: 0xffd52e, pants: 0x1d8fb8, shoe: 0x22a45a },
};
// The face lies on a patch of a sphere just in front of the head. Children look along +z.
const FACE_GEO = new THREE.SphereGeometry(0.505, 20, 16, Math.PI * 0.5 - 1.05, 2.1, Math.PI * 0.5 - 0.62, 1.42);

function limb(parent, x, y, build) {
  const g = new THREE.Group();
  g.position.set(x, y, 0);
  parent.add(g);
  build(g);
  return g;
}

function makeKid(who) {
  const L = LOOKS[who], root = new THREE.Group(), rig = new THREE.Group();
  root.add(rig);
  const legs = [-1, 1].map(s => limb(rig, s * 0.085, 0.36, g => {
    part(g, 'cyl', L.pants, 0, -0.14, 0, 0.12, 0.3, 0.12);
    part(g, 'ball', L.shoe, 0, -0.31, 0.04, 0.14, 0.1, 0.24);
  }));
  if (who === 'elif') part(rig, 'cone', L.shirt, 0, 0.5, 0, 0.46, 0.44, 0.4);
  else {
    part(rig, 'cone', L.shirt, 0, 0.55, 0, 0.38, 0.36, 0.3);
    part(rig, 'cyl', L.pants, 0, 0.38, 0, 0.34, 0.1, 0.27);
  }
  if (who === 'kerem') for (const y of [0.5, 0.6]) part(rig, 'cyl', L.trim, 0, y, 0, 0.375 - (y - 0.45) * 0.36, 0.04, 0.297 - (y - 0.45) * 0.28, 0);
  else part(rig, 'ball', L.trim, 0, 0.55, 0.125, 0.11, 0.11, 0.05, who === 'elif' ? 0 : 0.012);
  const arms = [-1, 1].map(s => limb(rig, s * 0.17, 0.68, g => {
    part(g, 'cyl', L.shirt, 0, -0.06, 0, 0.11, 0.16, 0.11);
    part(g, 'cyl', L.skin, 0, -0.18, 0, 0.075, 0.16, 0.075);
    part(g, 'ball', L.skin, 0, -0.28, 0, 0.11, 0.11, 0.11);
  }));
  const head = new THREE.Group();
  head.position.y = 0.96;
  rig.add(head);
  part(head, 'ball', L.skin, 0, 0, 0, 0.46, 0.5, 0.44, 0.022);
  for (const s of [-1, 1]) part(head, 'ball', L.skin, s * 0.235, -0.02, 0, 0.09, 0.12, 0.07);
  const face = new THREE.Mesh(FACE_GEO, Art.face.laugh);
  face.scale.set(0.47, 0.51, 0.45);
  face.renderOrder = 2;
  head.add(face);
  if (who === 'kerem') {
    for (let i = 0; i < 9; i++) { const a = i * 0.7; part(head, 'ball', 0x2c211f, Math.cos(a) * 0.15, 0.2 - (i % 3) * 0.02, Math.sin(a) * 0.13 - 0.05, 0.2, 0.17, 0.2); }
    part(head, 'ball', 0x2c211f, 0, 0.06, -0.09, 0.46, 0.42, 0.34);
  } else if (who === 'elif') {
    part(head, 'ball', 0x8a4a22, 0, 0.08, -0.05, 0.49, 0.44, 0.42);
    for (const s of [-1, 1]) {
      part(head, 'ball', 0xff5fa2, s * 0.24, 0.12, -0.03, 0.09, 0.09, 0.09);
      const t = part(head, 'ball', 0x8a4a22, s * 0.31, -0.02, -0.03, 0.14, 0.3, 0.14);
      t.rotation.z = s * 0.35;
    }
  } else if (who === 'can') {
    const cap = part(head, 'half', 0x22a45a, 0, 0.08, 0, 0.51, 0.42, 0.5);
    cap.rotation.x = -0.1;
    part(head, 'cyl', 0x167a40, 0, 0.1, 0.2, 0.36, 0.035, 0.34);
    part(head, 'ball', 0x167a40, 0, 0.29, -0.01, 0.06, 0.05, 0.06);
  } else {
    for (let i = 0; i < 13; i++) {
      const a = i * 2.4, r = 0.21 * Math.sqrt((i + 0.6) / 13);
      part(head, 'ball', 0xe8642a, Math.cos(a) * r * 1.05, 0.28 - r * r * 3.6, Math.sin(a) * r - 0.05, 0.17, 0.17, 0.17);
    }
    part(head, 'ball', 0xe8642a, 0, 0.03, -0.1, 0.5, 0.42, 0.33);
  }
  const ring = (y, r, color, tube) => { const m = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 8, 24), toon(color)); m.rotation.x = Math.PI / 2; m.position.y = y; m.visible = false; rig.add(m); return m; };
  const halo = ring(1.36, 0.17, 0xffd52e, 0.025);
  halo.material = new THREE.MeshBasicMaterial({ color: 0xffd52e });
  const ropes = [0.45, 0.54, 0.63].map(y => ring(y, 0.23, 0xc98a45, 0.026));
  const stars = new THREE.Group();
  for (let i = 0; i < 4; i++) { const s = part(stars, 'ball', 0xffd52e, Math.cos(i * 1.57) * 0.3, 0, Math.sin(i * 1.57) * 0.3, 0.09, 0.09, 0.09); s.material = new THREE.MeshBasicMaterial({ color: 0xffd52e }); }
  stars.position.y = 1.32;
  stars.visible = false;
  rig.add(stars);
  const lid = new THREE.Group();
  part(lid, 'cyl', 0xb9c4d0, 0, 0, 0, 0.5, 0.05, 0.5);
  part(lid, 'cyl', 0xe8362f, 0, 0.05, 0, 0.1, 0.06, 0.1);
  lid.rotation.x = Math.PI / 2;
  lid.position.set(0, 0.72, 0.33);
  lid.visible = false;
  rig.add(lid);
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.27, 20), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.25, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.035;
  root.add(shadow);
  return { root, rig, legs, arms, head, face, halo, ropes, stars, lid };
}

// The mother as the children see her online. She looks along +z like the children.
function makeMother() {
  const root = new THREE.Group(), rig = new THREE.Group(), skin = 0xf7c08f, dress = 0x7b2fb5;
  root.add(rig);
  const legs = [-1, 1].map(s => limb(rig, s * 0.11, 0.5, g => {
    part(g, 'cyl', skin, 0, -0.2, 0, 0.12, 0.42, 0.12);
    part(g, 'ball', 0xe8362f, 0, -0.44, 0.05, 0.17, 0.12, 0.3);
  }));
  part(rig, 'cone', dress, 0, 0.82, 0, 0.62, 0.78, 0.5);
  part(rig, 'cube', 0xffffff, 0, 0.72, 0.21, 0.3, 0.42, 0.04);
  const arms = [-1, 1].map(s => limb(rig, s * 0.27, 1.13, g => {
    part(g, 'cyl', dress, 0, -0.1, 0, 0.14, 0.24, 0.14);
    part(g, 'cyl', skin, 0, -0.3, 0, 0.09, 0.24, 0.09);
    part(g, 'ball', skin, 0, -0.44, 0, 0.13, 0.13, 0.13);
  }));
  const hold = new THREE.Group();
  hold.position.set(0, -0.52, 0.03);
  arms[0].add(hold);
  const head = new THREE.Group();
  head.position.y = 1.42;
  rig.add(head);
  part(head, 'ball', skin, 0, 0, 0, 0.42, 0.46, 0.4, 0.022);
  part(head, 'ball', 0x6b3a1e, 0, 0.07, -0.06, 0.46, 0.42, 0.38);
  for (const i of [-1, 0, 1]) part(head, 'cyl', i ? 0xff5fa2 : 0x22a45a, i * 0.13, 0.25, 0.02, 0.1, 0.12, 0.1).rotation.z = Math.PI / 2;
  for (const s of [-1, 1]) {
    part(head, 'ball', 0xffffff, s * 0.08, 0.02, 0.185, 0.09, 0.09, 0.04, 0.008);
    part(head, 'ball', INK, s * 0.075, 0.015, 0.205, 0.035, 0.04, 0.02, 0);
    part(head, 'cube', INK, s * 0.085, 0.09, 0.2, 0.1, 0.025, 0.02, 0).rotation.z = s * 0.45; // angry brows
  }
  part(head, 'ball', 0xc0262b, 0, -0.1, 0.19, 0.12, 0.05, 0.03, 0.006);
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.34, 20), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.25, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.035;
  root.add(shadow);
  return { root, rig, legs, arms, hold };
}

// ------------------------------------------------------------------ slippers: toe towards -z, lying flat
const SOLE_GEO = (() => {
  const s = new THREE.Shape();
  s.moveTo(0, 0.17);
  s.bezierCurveTo(0.075, 0.17, 0.095, 0.1, 0.085, 0.04);
  s.bezierCurveTo(0.078, 0, 0.07, -0.02, 0.075, -0.06);
  s.bezierCurveTo(0.08, -0.13, 0.05, -0.15, 0, -0.15);
  s.bezierCurveTo(-0.05, -0.15, -0.08, -0.13, -0.075, -0.06);
  s.bezierCurveTo(-0.07, -0.02, -0.078, 0, -0.085, 0.04);
  s.bezierCurveTo(-0.095, 0.1, -0.075, 0.17, 0, 0.17);
  const g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false, curveSegments: 10 });
  g.rotateX(-Math.PI / 2);
  return g;
})();

function makeWeapon(id) {
  const g = new THREE.Group();
  const sole = (color, y, h, k, line) => {
    const m = new THREE.Mesh(SOLE_GEO, toon(color));
    m.position.y = y; m.scale.set(k, h, k); g.add(m);
    if (line) { const o = new THREE.Mesh(SOLE_GEO, HULL); o.position.y = y - 0.008; o.scale.set(k + 0.13, h + 0.016, k + 0.08); g.add(o); }
  };
  const strap = color => part(g, 'half', color, 0, 0.02, -0.075, 0.185, 0.15, 0.185, 0.008);
  if (id === 'ev') { sole(0x8a5a33, 0, 0.022, 1, true); sole(0xf3d9a8, 0.02, 0.006, 0.86); strap(0xb3202c); for (const x of [-0.045, 0, 0.045]) part(g, 'half', 0xffb13d, x, 0.021, -0.075, 0.012, 0.156 - Math.abs(x) * 0.5, 0.187, 0); }
  if (id === 'parmak') {
    sole(0x1f8fe0, 0, 0.022, 1, true); sole(0x59b8f5, 0.02, 0.006, 0.86);
    for (const s of [-1, 1]) { const b = part(g, 'cyl', 0xffd52e, s * 0.038, 0.055, -0.045, 0.022, 0.14, 0.022, 0.006); b.rotation.set(1.05, 0, -s * 0.75, 'YXZ'); }
    part(g, 'ball', 0xffd52e, 0, 0.05, -0.105, 0.035, 0.05, 0.035, 0.006);
  }
  if (id === 'ponpon') { sole(0xa31566, 0, 0.03, 1, true); sole(0xffb3d8, 0.028, 0.006, 0.86); strap(0xff4fa0); for (let i = 0; i < 7; i++) part(g, 'ball', 0xffffff, Math.cos(i) * 0.03, 0.1 + (i % 2) * 0.02, -0.08 + Math.sin(i) * 0.03, 0.06, 0.06, 0.06, i < 6 ? 0.006 : 0); }
  if (id === 'banyo') { sole(0x138a5a, 0, 0.026, 1, true); sole(0x2fc585, 0.024, 0.006, 0.86); strap(0x25b374); for (const [x, z] of [[-0.05, -0.07], [0, -0.05], [0.05, -0.07], [-0.03, -0.12], [0.03, -0.12]]) part(g, 'ball', 0x0c5f3d, x, 0.083 - Math.abs(x) * 0.35 - Math.abs(z + 0.075) * 0.3, z, 0.022, 0.014, 0.022, 0); }
  if (id === 'takunya') { sole(0xa8662e, 0.03, 0.03, 1.05, true); part(g, 'cube', 0x7d4719, 0, 0.012, -0.08, 0.14, 0.04, 0.04, 0.007); part(g, 'cube', 0x7d4719, 0, 0.012, 0.09, 0.12, 0.04, 0.04, 0.007); const b = part(g, 'half', 0x5a2d14, 0, 0.05, -0.06, 0.2, 0.13, 0.09, 0.008); b.scale.z = 0.1; for (const x of [-0.05, 0, 0.05]) part(g, 'ball', 0xffd52e, x, 0.11 - Math.abs(x) * 0.5, -0.05, 0.016, 0.016, 0.016, 0); }
  if (id === 'kirbac') {
    const h = part(g, 'cyl', 0x6b3415, 0, 0.03, 0.08, 0.045, 0.26, 0.045, 0.008); h.rotation.x = Math.PI / 2;
    for (const z of [0, 0.08, 0.16]) { const b = part(g, 'cyl', 0xffd52e, 0, 0.03, z, 0.05, 0.02, 0.05, 0); b.rotation.x = Math.PI / 2; }
    for (const [r, y] of [[0.1, 0.02], [0.075, 0.035], [0.05, 0.05]]) for (const [tube, mat] of [[0.013, toon(0xc98a45)], [0.02, HULL]]) { const t = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 8, 24), mat); t.rotation.x = Math.PI / 2; t.position.set(0, y, -0.13); g.add(t); }
  }
  return g;
}

// The mother's right arm, hung on the camera.
function makeHand() {
  const g = new THREE.Group();
  const arm = part(g, 'cyl', 0xf7c08f, 0.045, -0.075, 0.13, 0.062, 0.24, 0.062, 0.006);
  arm.rotation.set(1.05, 0, 0.3);
  const sleeve = part(g, 'cone', 0x7b2fb5, 0.085, -0.155, 0.26, 0.15, 0.2, 0.15, 0.007);
  sleeve.rotation.set(-2.05, 0, 0.3);
  for (const k of [0.1, 0.13]) { const b = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.006, 8, 20), toon(0xffc928)); b.position.set(0.015 + k * 0.28, -0.02 - k * 0.45, k + 0.01); b.rotation.set(-0.5, 0.3, 0); g.add(b); }
  part(g, 'ball', 0xf7c08f, 0, -0.005, 0.01, 0.092, 0.075, 0.1, 0.006);
  for (let i = 0; i < 4; i++) {
    part(g, 'ball', 0xf7c08f, -0.034, 0.022, -0.028 + i * 0.023, 0.052, 0.03, 0.025, 0.005);
    part(g, 'ball', 0xe8362f, -0.052, 0.012, -0.028 + i * 0.023, 0.02, 0.018, 0.016, 0.003);
  }
  const hold = new THREE.Group();
  hold.position.set(0, 0.012, -0.085);
  hold.rotation.set(0.35, 0.12, 0);
  g.add(hold);
  return { root: g, hold };
}
