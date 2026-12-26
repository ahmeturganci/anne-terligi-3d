'use strict';
// Online rooms without a server of our own. The page that opens a room is its host and passes every message on.
// PeerJS's free public broker only introduces the pages to each other; after that they talk directly (WebRTC).
// shortcut: needs the public PeerJS broker and fails on networks that block WebRTC; move to a socket server if that hurts.
const Net = {
  PREFIX: 'anne-terligi-3d-', MAX: 5, LOOKS: ['kerem', 'elif', 'can', 'deniz'],
  room: null, host: false, me: null, players: [], peer: null, up: null, links: new Map(), playing: false, clock: 0,
  say: () => {}, // say(what, data): the page listens to lobby, start, end, closed

  open(code, name, host) {
    this.close();
    Object.assign(this, { room: code, host, players: [], playing: false });
    const peer = this.peer = new Peer(host ? this.PREFIX + code : undefined);
    peer.on('open', id => {
      this.me = id;
      if (host) { this.players = [{ id, name }]; this.say('lobby'); return; }
      const c = this.up = peer.connect(this.PREFIX + code, { reliable: true, serialization: 'json' });
      c.on('open', () => c.send({ t: 'hello', name }));
      c.on('data', m => this.got(m));
      c.on('close', () => this.fail('Oda kapandı.'));
    });
    peer.on('connection', c => {
      c.on('data', m => this.fromGuest(c, m));
      c.on('close', () => this.gone(c));
    });
    peer.on('error', e => this.fail(e.type === 'unavailable-id' ? 'Bu oda kodu dolu. Yeniden dene.' : e.type === 'peer-unavailable' ? 'Böyle bir oda yok. Kodu kontrol et.' : `Bağlantı kurulamadı (${e.type}).`));
  },
  close() {
    const p = this.peer;
    Object.assign(this, { peer: null, up: null, room: null, me: null, players: [], playing: false });
    this.links.clear();
    if (p) p.destroy();
  },
  fail(why) { if (!this.peer) return; this.close(); this.say('closed', why); },

  // ------------------------------------------------------------ the host's side
  fromGuest(c, m) {
    if (!m || typeof m.t !== 'string') return;
    if (m.t === 'hello') {
      const why = this.playing ? 'Oyun başladı. Bitince yeniden dene.' : this.players.length >= this.MAX ? 'Oda dolu.' : '';
      if (why) { c.send({ t: 'no', why }); return; }
      this.links.set(c.peer, c);
      this.players.push({ id: c.peer, name: String(m.name || 'Oyuncu').slice(0, 12) });
      this.lobby();
      return;
    }
    if (!this.links.has(c.peer) || ['lobby', 'start', 'no', 'left'].includes(m.t)) return; // only the host says these
    m.from = c.peer;
    for (const [id, l] of this.links) if (id !== c.peer) l.send(m);
    this.got(m);
  },
  gone(c) {
    if (!this.links.delete(c.peer)) return;
    this.players = this.players.filter(p => p.id !== c.peer);
    this.lobby();
    if (this.playing) this.send({ t: 'left', id: c.peer }, true);
  },
  lobby() { this.send({ t: 'lobby', players: this.players }, true); },
  // A random player is the mother; the others get a child each and a corner of the house to start in.
  start() {
    if (!this.host || this.players.length < 2) return;
    const mother = pick(this.players).id, spots = SPOTS.slice().sort(() => Math.random() - 0.5);
    const kids = this.players.filter(p => p.id !== mother).map((p, n) => ({ ...p, who: this.LOOKS[n], ...World.point(spots[n].cell) }));
    this.send({ t: 'start', mother, kids, slippers: Game.scatter(ONLINE.slippers) }, true);
  },

  // ------------------------------------------------------------ everybody
  send(m, self) {
    if (!this.peer) return;
    m.from = this.me;
    if (this.host) for (const l of this.links.values()) l.send(m); else if (this.up && this.up.open) this.up.send(m);
    if (self) this.got(m);
  },
  got(m) {
    if (m.t === 'no') return this.fail(m.why);
    if (m.t === 'lobby') { this.players = m.players; return this.say('lobby'); }
    if (m.t === 'start') {
      this.playing = true;
      Game.startOnline({ me: m.kids.findIndex(k => k.id === this.me), mother: m.mother, kids: m.kids, slippers: m.slippers });
      return this.say('start');
    }
    const o = Game.online, live = Game.phase === 'collect' || Game.phase === 'seek';
    if (!o || !live) return;
    const k = Game.kids.find(k => k.id === (m.t === 'left' ? m.id : m.from));
    if (m.t === 'pos' && k) Object.assign(k, { tx: m.x, tz: m.z, yaw: m.yaw + Math.PI, mv: m.mv, duck: m.duck });
    if (m.t === 'pos' && m.from === o.mother && Game.mom) {
      Object.assign(Game.mom, { tx: m.x, tz: m.z, yaw: m.yaw, pitch: m.pitch, mv: m.mv, ammo: m.ammo });
      Object.assign(Game, { time: m.time, phase: m.phase });
      m.sl.forEach((a, i) => Object.assign(Game.slippers[i], { state: a[0], x: a[1], y: a[2], z: a[3], yaw: a[4], roll: a[5] }));
    }
    if (m.t === 'hit' && m.from === o.mother) {
      const h = Game.kids[m.n];
      Object.assign(h, { hp: m.hp, mode: 'dizzy', t: 1.5, face: 'dizzy' });
      if (m.n === o.me) Game.stun = 1.5;
      Game.on('hit', h);
    }
    if (m.t === 'left' && k) { k.hp = 0; k.mode = 'good'; k.gone = true; if (Game.isMother() && Game.kids.every(q => q.hp <= 0)) Game.end(true); }
    if ((m.t === 'end' && m.from === o.mother) || (m.t === 'left' && m.id === o.mother)) {
      this.playing = false;
      Game.phase = m.won ? 'won' : 'lost';
      Game.on(Game.phase, m.t === 'left' ? 'Anne oyundan çıktı.' : '');
    }
  },

  // Twelve times a second: where I am. The mother also says where the slippers are and how much time is left.
  tick(dt) {
    const o = Game.online;
    if (!o || !this.peer || (Game.phase !== 'collect' && Game.phase !== 'seek') || (this.clock += dt) < 0.08) return;
    this.clock = 0;
    const p = Game.player, r = n => Math.round(n * 100) / 100;
    const m = { t: 'pos', x: r(p.x), z: r(p.z), yaw: r(p.yaw), pitch: r(p.pitch), mv: Game.moving ? 1 : 0, duck: Game.duck ? 1 : 0 };
    if (o.me < 0) Object.assign(m, { time: r(Game.time), ammo: Game.ammo, phase: Game.phase, sl: Game.slippers.map(s => [s.state, r(s.x), r(s.y), r(s.z), r(s.yaw), r(s.roll)]) });
    this.send(m);
  },
  // What the mother's page decides is told to the others.
  event(what, d) {
    if (!Game.online || Game.online.me >= 0) return;
    if (what === 'hit') this.send({ t: 'hit', n: d.n, hp: d.hp });
    if (what === 'won' || what === 'lost') { this.playing = false; this.send({ t: 'end', won: what === 'won' }); }
  },
};
