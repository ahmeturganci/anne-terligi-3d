// Rules test without drawing: node test.js
// Checks that every hiding place and door can be reached, then lets a simple player finish every level.
const fs = require('fs'), vm = require('vm');
const ctx = vm.createContext({ console, Math, Uint8Array, Int32Array, performance });
vm.runInContext(['world', 'game'].map(f => fs.readFileSync(`${__dirname}/js/${f}.js`, 'utf8').replace("'use strict';", '')).join('\n') + '\n;globalThis.T={World,SPOTS,DOORS,Game,LEVELS,ROOMS};World.walls();World.furniture();World.grid();', ctx);
const { World, SPOTS, DOORS, Game, LEVELS } = ctx.T;
let bad = 0;
const fail = m => { bad++; console.log('FAIL', m); };
for (const s of SPOTS) {
  const p = World.point(s.cell), d = Math.hypot(p.x - s.x, p.z - s.z);
  if (d > 1.3) fail(`${s.id}: nearest free floor is ${d.toFixed(2)} m away`);
}
for (const d of DOORS) { const x = d.line === 'z' ? d.at : d.pos, z = d.line === 'z' ? d.pos : d.at, p = World.point(World.nearestFree(x, z)); if (Math.hypot(p.x - x, p.z - z) > 0.3) fail(`door ${x},${z} is blocked`); }

// miss: how far the aim is off, in radians.
function play(i, miss) {
  Game.start(i);
  const dt = 1 / 30;
  let path = [], redo = 0, looked = 0, spotGoal = 0, stats = { collect: 0, throws: 0 }, aimT = 0;
  for (let t = 0; t < 600; t += dt) {
    const p = Game.player;
    if (Game.phase === 'won' || Game.phase === 'lost') return { won: Game.phase === 'won', left: Game.time, ...stats, hp: Game.kids.map(k => k.hp).join('') };
    let goal = null;
    const lost = Game.slippers.filter(s => s.state === 'lost' || s.state === 'floor').sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
    if (Game.phase === 'collect') { goal = Game.slippers.filter(s => s.state === 'lost').sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0]; stats.collect = t; }
    if (Game.phase === 'seek' || (Game.phase === 'collect' && Game.ammo)) {
      const e = Game.eye();
      const seen = Game.kids.filter(k => k.mode !== 'good' && k.mode !== 'dizzy' && Math.hypot(k.x - p.x, k.z - p.z) < 7 && World.sees(e, { x: k.x, y: Game.kidTop(k) - 0.15, z: k.z })).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
      if (seen && Game.ammo) {
        const d = Math.hypot(seen.x - p.x, seen.z - p.z);
        aimT += dt;
        if (Game.weapon.whip && d > 2.6) goal = seen;
        if (aimT > 0.7 && (!Game.weapon.whip || d < 2.8)) {
          p.yaw = Math.atan2(p.x - seen.x, p.z - seen.z) + (Math.random() - 0.5) * 2 * miss;
          p.pitch = Math.atan2(Game.kidTop(seen) - 0.35 - e.y, d) + (Math.random() - 0.5) * miss;
          if (Game.attack()) { stats.throws++; aimT = 0; }
        }
      } else if (Game.phase === 'seek') { aimT = 0; goal = !Game.ammo ? lost : SPOTS[spotGoal]; if (goal === SPOTS[spotGoal] && Math.hypot(goal.x - p.x, goal.z - p.z) < 2.2) spotGoal = (spotGoal + 1) % SPOTS.length; }
    }
    redo -= dt;
    if (goal && redo <= 0) { redo = 0.5; path = World.route(World.nearestFree(p.x, p.z), World.nearestFree(goal.x, goal.z)).slice(1); path.push(goal); }
    if (goal && path.length) {
      const n = path[0], dx = n.x - p.x, dz = n.z - p.z, d = Math.hypot(dx, dz);
      if (d < 0.15) path.shift();
      p.yaw = 0; Game.input = { x: dx / (d || 1), z: dz / (d || 1), run: false };
    } else Game.input = { x: 0, z: 0, run: false };
    Game.step(dt);
  }
  return { won: false, stuck: true, phase: Game.phase, x: Game.player.x, z: Game.player.z };
}
for (let i = 0; i < LEVELS.length; i++) for (const miss of [0.03, 0.12]) {
  const n = 12, r = Array.from({ length: n }, () => play(i, miss)), won = r.filter(o => o.won);
  if (r.some(o => o.stuck)) fail(`level ${i + 1} got stuck ` + JSON.stringify(r.find(o => o.stuck)));
  if (miss < 0.1 && won.length < n / 2) fail(`level ${i + 1} is too hard`);
  const avg = (a, f) => (a.reduce((s, o) => s + f(o), 0) / (a.length || 1)).toFixed(0);
  console.log(`${i + 1} miss ${miss}: ${won.length}/${n} won, collect ${avg(r, o => o.collect)} s, ${avg(won, o => o.left)} s of ${LEVELS[i].seek + LEVELS[i].collect} left, ${avg(r, o => o.throws)} throws`);
}
// Online rules on the mother's page: a thrown slipper hits a child played by a person; the last hit wins.
{
  const said = [];
  Game.on = (w, d) => said.push(w);
  Game.startOnline({ me: -1, mother: 'm', kids: [{ id: 'k', name: 'K', who: 'kerem', x: 6, z: 0 }], slippers: [{ x: 9.5, z: 0 }] });
  const k = Game.kids[0];
  for (let n = 0; n < 2; n++) {
    for (let i = 0; i < 300 && (k.mode === 'dizzy' || k.safe > 0); i++) Game.step(1 / 30);
    Game.slippers[0].state = 'hand'; Game.ammo = 1; Game.wait = 0;
    Object.assign(Game.player, { x: 9.5, z: 0, yaw: Math.PI / 2, pitch: -0.12 });
    Game.attack();
    for (let i = 0; i < 60 && k.hp === 2 - n; i++) Game.step(1 / 30);
    if (k.hp !== 1 - n) fail(`online: throw ${n + 1} did not hit (hp ${k.hp})`);
  }
  if (Game.phase !== 'won' || !said.includes('hit')) fail('online: catching the last child did not end the game');
  Game.startOnline({ me: 0, mother: 'm', kids: [{ id: 'k', name: 'K', who: 'kerem', x: 6, z: 0 }], slippers: [{ x: 9.5, z: 0 }] });
  Game.tuck();
  for (let i = 0; i < 30; i++) Game.step(1 / 30);
  if (!Game.duck || Game.eyeY() > 0.75 || Game.kids[0].crouch < 0.9) fail('online: a child cannot duck');
  // A jump goes up about half a metre and comes down again.
  Game.tuck(); // stand up
  let top = 0;
  if (!Game.jump() || Game.jump()) fail('online: cannot jump once');
  for (let i = 0; i < 40; i++) { Game.step(1 / 60); top = Math.max(top, Game.kids[0].y); }
  if (top < 0.4 || top > 0.7 || Game.air !== 0 || Game.kids[0].y !== 0) fail(`online: bad jump (top ${top.toFixed(2)}, ends at ${Game.air})`);
  // Hiding places, the lid, and the safe seconds after a hit.
  const spot = SPOTS.find(s => s.id === 'küvet');
  Object.assign(Game.player, World.point(spot.cell));
  Game.duck = false; Game.tuck(); Game.step(1 / 30);
  if (Game.nook !== spot || Game.kids[0].y !== spot.y || Game.kids[0].x !== spot.x) fail('online: a child cannot get into the bathtub');
  Game.tuck(); Game.step(1 / 30);
  if (Game.nook || !World.free[World.nearestFree(Game.player.x, Game.player.z)]) fail('online: a child cannot get out of the bathtub');
  if (!Game.attack() || Game.attack() || !Game.kids[0].lid && (Game.step(1 / 30), !Game.kids[0].lid)) fail('online: the lid does not come up once');
  const throwAt = (lid, safe) => {
    Game.startOnline({ me: -1, mother: 'm', kids: [{ id: 'k', name: 'K', who: 'kerem', x: 6, z: 0 }], slippers: [{ x: 9.5, z: 0, kind: 'takunya' }] });
    Object.assign(Game.kids[0], { lid, safe });
    Game.slippers[0].state = 'hand'; Game.ammo = 1;
    Object.assign(Game.player, { x: 9.5, z: 0, yaw: Math.PI / 2, pitch: -0.12 });
    Game.attack();
    for (let i = 0; i < 40; i++) { Game.kids[0].lid = lid; Game.step(1 / 30); }
    return Game.kids[0].hp;
  };
  if (throwAt(false, 0) !== 1) fail('online: a takunya does not hit');
  if (throwAt(true, 0) !== 2) fail('online: the lid does not stop a slipper');
  if (throwAt(false, 3) !== 2) fail('online: a child can be hit again right after a hit');
  Game.on = () => {};
}
console.log(bad ? 'FAILED' : 'OK');
process.exit(bad ? 1 : 0);
