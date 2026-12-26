'use strict';
// Online rooms without a server of our own: every page in a room talks through one topic of a free public
// message broker (MQTT over a web socket). The page that opens the room is its host: it keeps the list of
// players and starts the game. Everything else goes from each page to all the others.
// shortcut: a public broker anybody can listen to and nobody guarantees; run our own socket server if the game grows.
const Net = {
  URL: 'wss://broker.hivemq.com:8884/mqtt', TOPIC: 'anne-terligi-3d/r/', MAX: 5, LOOKS: ['kerem', 'elif', 'can', 'deniz'],
  room: null, host: false, hostId: null, me: null, name: '', players: [], link: null, playing: false, clock: 0, knock: 0,
  say: () => {}, // say(what, data): the page listens to lobby, start, closed

  open(code, name, host) {
    this.close();
    const me = Math.random().toString(36).slice(2, 10), topic = this.TOPIC + code;
    Object.assign(this, { room: code, host, me, name, hostId: host ? me : null, players: [], playing: false });
    // If a page vanishes, the broker says goodbye for it.
    const link = this.link = mqtt.connect(this.URL, { clientId: 'at3d-' + me, keepalive: 10, connectTimeout: 8000, reconnectPeriod: 2000, will: { topic, payload: JSON.stringify({ t: 'bye', from: me }) } });
    let tries = 0;
    link.on('connect', () => link.subscribe(topic, err => {
      if (err || this.link !== link) return;
      if (host) { if (!this.players.length) this.players = [{ id: me, name }]; this.lobby(); return; }
      // Knock until the host answers with a list that has me on it.
      clearInterval(this.knock);
      const hello = () => {
        if (this.link !== link || this.players.some(p => p.id === me)) return clearInterval(this.knock);
        if (tries++ >= 4) return this.fail('Böyle bir oda yok. Kodu kontrol et; oda sahibi de sayfayı yenilemiş olsun.');
        this.send({ t: 'hello', name, v: VERSION });
      };
      this.knock = setInterval(hello, 1500);
      hello();
    }));
    link.on('message', (_, data) => {
      let m;
      try { m = JSON.parse(data); } catch { return; }
      if (this.link === link && m && typeof m.t === 'string' && m.from !== me) this.got(m);
    });
    link.on('error', () => { if (!link.connected) this.failFor(link, 'Bağlantı kurulamadı. İnternetini kontrol et.'); });
    link.on('offline', () => { if (!this.players.length) this.failFor(link, 'Bağlantı kurulamadı. İnternetini kontrol et.'); });
  },
  close() {
    const l = this.link;
    clearInterval(this.knock);
    if (l && l.connected) l.publish(this.TOPIC + this.room, JSON.stringify({ t: 'bye', from: this.me }));
    Object.assign(this, { link: null, room: null, me: null, hostId: null, players: [], playing: false });
    if (l) l.end();
  },
  fail(why) { if (!this.link) return; this.close(); this.say('closed', why); },
  failFor(link, why) { if (this.link === link) this.fail(why); },

  // ------------------------------------------------------------ the host's side
  asHost(m) {
    if (m.t === 'hello') {
      if (!this.players.some(p => p.id === m.from)) {
        // A page that was not reloaded after an update would play by other rules.
        const why = m.v !== VERSION ? (m.v > VERSION ? 'Oda sahibinin sürümü eski. Oda sahibi sayfayı yenileyip yeni oda kursun.' : 'Oyun güncellendi. Sayfayı yenileyip yeniden dene.') : this.playing ? 'Oyun başladı. Bitince yeniden dene.' : this.players.length >= this.MAX ? 'Oda dolu.' : '';
        if (why) return this.send({ t: 'no', to: m.from, why });
        this.players.push({ id: m.from, name: String(m.name || 'Oyuncu').slice(0, 12) });
      }
      this.lobby();
    }
    if (m.t === 'bye' && this.players.some(p => p.id === m.from)) { this.players = this.players.filter(p => p.id !== m.from); this.lobby(); }
  },
  lobby() { this.send({ t: 'lobby', players: this.players }, true); },
  // A random player is the mother; the others get a child each and a corner of the house to start in.
  start() {
    if (!this.host || this.players.length < 2) return;
    const mother = pick(this.players).id, spots = SPOTS.slice().sort(() => Math.random() - 0.5);
    const kids = this.players.filter(p => p.id !== mother).map((p, n) => ({ ...p, who: this.LOOKS[n], ...World.point(spots[n].cell) }));
    const kinds = ONLINE.kinds.slice().sort(() => Math.random() - 0.5);
    this.send({ t: 'start', mother, kids, slippers: Game.scatter(ONLINE.slippers).map((p, i) => ({ ...p, kind: kinds[i % kinds.length] })) }, true);
  },

  // ------------------------------------------------------------ everybody
  send(m, self) {
    if (!this.link) return;
    m.from = this.me;
    if (this.link.connected) this.link.publish(this.TOPIC + this.room, JSON.stringify(m));
    if (self) this.got(m);
  },
  got(m) {
    if (this.host) this.asHost(m);
    if (m.t === 'hello') return;
    // Only the host may say these. A guest learns who the host is from the first list it is on.
    if (['lobby', 'start', 'no'].includes(m.t)) {
      if (this.hostId ? m.from !== this.hostId : m.t !== 'lobby' && m.t !== 'no') return;
      if (m.t === 'no') return m.to === this.me ? this.fail(m.why) : undefined;
      if (m.t === 'lobby') {
        if (!this.hostId) { if (!m.players.some(p => p.id === this.me)) return; this.hostId = m.from; }
        this.players = m.players;
        return this.say('lobby');
      }
    }
    if (m.t === 'bye' && m.from === this.hostId) return this.fail('Oda sahibi çıktı, oda kapandı.');
    if (m.t === 'bye') m = { t: 'left', id: m.from, from: this.hostId };

    if (m.t === 'start') {
      this.playing = true;
      Game.startOnline({ me: m.kids.findIndex(k => k.id === this.me), mother: m.mother, kids: m.kids, slippers: m.slippers });
      return this.say('start');
    }
    const o = Game.online, live = Game.phase === 'collect' || Game.phase === 'seek';
    if (!o || !live) return;
    const k = Game.kids.find(k => k.id === (m.t === 'left' ? m.id : m.from));
    if (m.t === 'pos' && k) Object.assign(k, { tx: m.x, tz: m.z, y: m.y || 0, yaw: m.yaw + Math.PI, mv: m.mv, duck: m.duck, lid: !!m.lid });
    if (m.t === 'pos' && m.from === o.mother && Game.mom) {
      Object.assign(Game.mom, { tx: m.x, tz: m.z, y: m.y || 0, yaw: m.yaw, pitch: m.pitch, mv: m.mv, ammo: m.ammo });
      Object.assign(Game, { time: m.time, phase: m.phase });
      m.sl.forEach((a, i) => Object.assign(Game.slippers[i], { state: a[0], x: a[1], y: a[2], z: a[3], yaw: a[4], roll: a[5] }));
    }
    if (m.t === 'hit' && m.from === o.mother) {
      const h = Game.kids[m.n];
      Object.assign(h, { hp: m.hp, mode: 'dizzy', t: 1, face: 'dizzy', safe: 1 + ONLINE.safe });
      if (m.n === o.me) { Game.stun = 1; Game.shield = 0; Game.leaveNook(); } // knocked out of the hiding place, free to run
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
    if (!o || !this.link || (Game.phase !== 'collect' && Game.phase !== 'seek') || (this.clock += dt) < 0.08) return;
    this.clock = 0;
    const p = Game.player, r = n => Math.round(n * 100) / 100;
    const m = { t: 'pos', x: r(p.x), z: r(p.z), yaw: r(p.yaw), pitch: r(p.pitch), mv: Game.moving ? 1 : 0 };
    if (o.me >= 0) { const k = Game.kids[o.me]; Object.assign(m, { y: r(k.y), duck: k.duck, lid: k.lid ? 1 : 0 }); }
    if (o.me < 0) Object.assign(m, { y: r(Game.air), time: r(Game.time), ammo: Game.ammo, phase: Game.phase, sl: Game.slippers.map(s => [s.state, r(s.x), r(s.y), r(s.z), r(s.yaw), r(s.roll)]) });
    this.send(m);
  },
  // What the mother's page decides is told to the others.
  event(what, d) {
    if (!Game.online || Game.online.me >= 0) return;
    if (what === 'hit') this.send({ t: 'hit', n: d.n, hp: d.hp });
    if (what === 'won' || what === 'lost') { this.playing = false; this.send({ t: 'end', won: what === 'won' }); }
  },
};
