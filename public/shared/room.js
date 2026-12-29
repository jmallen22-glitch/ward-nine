// One room. Most of the time people roam the base for loot while the monsters roam for them ('roam').
// Somebody can also start a round of Be the Monster ('hunt') on one of three maps. Runs on the server; solo play in Unity has a C# copy.
import * as M from './map.js';
import { cleanLook, cleanName, okName, makeName, randomLook, MODS, MOD_IDS, MONSTERS, monster, levelOf, MODES, SOUNDS, MUSIC, REASONS } from './catalog.js';

export const RULES = {
  hunt: 180, results: 9, downTime: 6, reviveTime: 1.2, headStart: 10, callHunt: 25, punches: 3, holdLong: 15, voted: 3, huntGap: 60,
  shriekEvery: 14, oreHits: 5, oreBack: 25, oreXp: 8, maxHumans: 20, oreBag: 40, gemsPerOre: 4, winXp: 60, liveXp: 40,
  loot: 18, carryLoot: 3, roamers: 3, worth: [15, 40], lootBack: 40, vaultBack: 240, friends: 2,
  bigBag: 5, traps: 2, trapHold: 7, trapLife: 240, fuse: 1.3, flashReach: 8, flashHold: 4.5, dummies: 4,
  floodRounds: 7, floodLong: 20, floodWait: 4, sink: [0.24, 0.3, 0.37, 0.45, 0.54, 0.64, 0.76], rise: 0.45, gone: 6,
  backLong: 300, holdReach: 3.4,
};
export const TICK = 1 / 20;
const HOST_MODS = new Set(MODS.filter(m => m.host).map(m => m.id)), OWNER_MODS = new Set(MODS.filter(m => m.owner).map(m => m.id));
/** Co-owners get the owner's own mods, but only the owner can change everybody else. */
const mayUse = (p, x) => !OWNER_MODS.has(x) || p.staff >= (HOST_MODS.has(x) ? 3 : 2);
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const r2 = n => Math.round(n * 100) / 100;
const vec = (a, lim) => Array.isArray(a) && a.length === 3 && a.every(n => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) < lim);

const FLOOR = { patrol: [[31, 28]], start: M.FLOOD.pads.map(q => ({ x: q.x, y: M.FLOOD.top + 0.9, z: q.z })), monster: [] };
export class Room {
  /** send(playerId | null, message): null means everyone in the room. */
  constructor({ code = 'SOLO', modded = false, priv = false, solo = false, monster = 'player', bots = true, send, rand = Math.random }) {
    Object.assign(this, { code, modded, priv, solo, bots, send, rand });
    this.monsterMode = monster;              // 'player' or 'ai'
    this.players = new Map();
    this.nextId = 1; this.host = 0;
    this.phase = 'roam'; this.clock = 0; this.time = 0; this.time0 = 0; this.arena = 'base'; this.mode = 'classic'; this.callT = 0; this.nextHunt = 0;
    this.winner = ''; this.ores = M.ORES.map((o, id) => ({ ...o, id, hp: RULES.oreHits, back: 0 }));
    this.loot = []; this.layLoot();
    this.many = RULES.roamers; this.away = new Set();      // how many monsters roam the base, and which kinds staff have sent home
    this.traps = []; this.flashes = []; this.nextTrap = 1;
    this.roomMods = new Set(); this.cutT = 150 + rand() * 120;
  }
  /** The map being played on. The flooded hall is not one that can be voted for: it comes with its mode. */
  get ground() { return M.ARENAS[this.arena] || FLOOR; }
  get humans() { return [...this.players.values()].filter(p => !p.bot); }
  get monster() { return [...this.players.values()].find(p => p.role === 'monster' && !p.still); }
  get monsters() { return [...this.players.values()].filter(p => p.role === 'monster'); }
  /** The safe room's doors stand open, except during a round of Be the Monster, when there is nowhere to hide. */
  get doorsOpen() { return this.phase !== 'hunt'; }
  get miners() { return [...this.players.values()].filter(p => p.role === 'miner' && !p.dummy); }
  /** Practice people in the test room. */
  get dummies() { return [...this.players.values()].filter(p => p.dummy); }
  /** Who this monster can do things to. In the test room that is only the practice people. */
  preyOf(mo) { return mo.sand ? this.dummies : this.miners; }
  /** The Backrooms mode: nobody plays the monster. Switch on the power, then find the way out. */
  get back() { return this.mode === 'back' && this.phase === 'hunt'; }
  get flood() { return this.mode === 'flood' && this.phase === 'hunt'; }

  // ---------- people
  get shift() { return this.mode === 'shift'; }
  /** How long a round lasts. Infection spreads fast, so it is shorter. */
  get long() { return this.mode === 'infect' ? 120 : this.mode === 'back' ? RULES.backLong : RULES.hunt; }
  make(o) {
    const p = {
      id: this.nextId++, name: '', look: null, bot: false, role: 'miner', st: 'up', x: 0, y: 1, z: 0, yaw: 0, pitch: 0,
      l: [0, 0, 0], r: [0, 0, 0], f: 1, bag: 0, staff: 0, hidden: false, mask: null, cdShift: 0, downT: 0, revT: 0, stunT: 0, want: false,
      xp: 0, mods: new Set(), reports: new Set(), budget: 4, cdShriek: 0, cdGrab: 0, seenAt: 0, ...o,
    };
    this.players.set(p.id, p);
    return p;
  }
  join({ name, look, want, kind, xp }) {
    const p = this.make({ name: cleanName(name), look: cleanLook(look), want: !!want, xp: Math.max(0, Math.min(1e7, xp | 0)) }); p.kind = this.allowed(p, kind);
    if (!this.host) this.host = p.id;
    this.spawnAt(p, this.pick(M.SPAWNS)); if (this.phase !== 'roam') p.late = true; if (this.phase === 'hunt') { p.st = 'out'; if (this.arena === 'backrooms') this.spawnAt(p, this.pick(this.ground.start)); if (this.flood) this.spawnAt(p, { x: M.FLOOD.x, y: 4, z: M.FLOOD.z }); }           // arrived mid-round: watch until it ends
    this.send(p.id, { t: 'joined', id: p.id, code: this.code, modded: this.modded, solo: this.solo, priv: this.priv });
    this.send(p.id, { t: 'fix', p: [p.x, p.y, p.z], yaw: p.yaw }); this.showLoot(p.id); this.showTraps(p.id);
    this.roster();
    return p.id;
  }
  /** The monster someone asked for, if their mining level allows it. */
  allowed(p, kind) { const m = monster(kind); return p.staff >= 2 || m.level <= levelOf(p.xp).level ? m.id : 'hush'; }
  leave(id) {
    const p = this.players.get(id);
    if (!p) return;
    this.dropLoot(p); this.players.delete(id); if (this.traps.some(q => q.by === id)) { this.traps = this.traps.filter(q => q.by !== id); this.showTraps(); }
    if (this.host === id) this.host = this.humans[0]?.id || 0;
    if (p.staff >= 2 && !this.humans.some(h => h.staff >= 2)) { this.many = RULES.roamers; this.away.clear(); } if (p.staff && !this.humans.some(h => h.staff)) this.frozen = false;
    if (this.phase === 'hunt' && p.role === 'monster' && !this.monsters.some(q => !q.bot)) this.finish('miners');
    this.mixMods(); this.roster();
  }
  roster() {
    this.send(null, { t: 'roster', host: this.host, monsterMode: this.monsterMode, bots: this.bots, many: this.many, away: [...this.away], roomMods: [...this.roomMods],
      list: [...this.players.values()].filter(p => !p.hidden).map(p => ({ id: p.id, name: p.mask?.name ?? p.name, look: p.mask?.look ?? p.look, bot: p.bot, dummy: p.dummy || undefined, role: p.mask ? 'miner' : p.role, still: p.still || undefined, kind: p.role === 'monster' && !p.mask ? (p.still ? 'patient' : p.kind || 'hush') : undefined, lv: p.staff >= 2 && !p.mask ? 50 : levelOf(p.xp).level, staff: p.staff && !p.mask || undefined, rank: (p.mask ? p.mask.rank : p.staff) || undefined, mods: [...p.mods], sz: p.mods.has('custom') && p.sz !== 1 ? p.sz : undefined })) });
  }
  pick(a) { return a[Math.floor(this.rand() * a.length)]; }
  spawnAt(p, s) {
    p.x = s.x; p.y = s.y; p.z = s.z; p.yaw = Math.atan2(p.x, p.z); p.pitch = 0; p.budget = 6; p.path = null; p.mode = ''; p.goal = null; p.moved = 0;
    this.restHands(p);
    if (!p.bot) this.send(p.id, { t: 'fix', p: [p.x, p.y, p.z], yaw: p.yaw });
  }
  restHands(p) { p.l = [p.x - 0.3, Math.max(0.1, p.y - 0.6), p.z]; p.r = [p.x + 0.3, Math.max(0.1, p.y - 0.6), p.z]; }

  // ---------- messages from a player
  handle(id, m) {
    const p = this.players.get(id);
    if (!p || !m || typeof m !== 'object') return;
    if (m.t === 's') return this.onState(p, m);
    if (m.t === 'act') return this.onAct(p, m);
    if (m.t === 'look') { p.look = cleanLook(m.look); return this.roster(); }
    if (m.t === 'report') return this.report(p, m.id, m.why);
    if (m.t === 'want') { p.want = !!m.on; if (m.kind) p.kind = this.allowed(p, m.kind); return; }
    if (m.t === 'name') { const n = cleanName(m.name); if (n !== m.name) return this.send(p.id, { t: 'ev', e: 'say', s: 'That name is not allowed. Try another one' }); p.name = n; return this.roster(); }
    if (m.t === 'mine') return this.mine(p, m.id);
    if (m.t === 'mods') {
      if (!(this.modded || p.staff) || !Array.isArray(m.on)) return;
      const on = m.on.filter(x => MOD_IDS.has(x) && mayUse(p, x));
      p.mods = new Set(on.filter(x => !HOST_MODS.has(x))); p.sz = Number.isFinite(m.sz) ? Math.max(0.25, Math.min(3, Math.round(m.sz * 100) / 100)) : 1;
      p.roomOn = on.filter(x => HOST_MODS.has(x)); this.mixMods();
      return this.roster();
    }
    if (m.t === 'gear') return this.onGear(p, m);
    if (m.t === 'tune') return this.onTune(p, m);
    if (m.t === 'sand') return this.onSand(p, m);
    if (m.t === 'monster') return this.askMonster(p, m);
    if (m.t === 'vote') return this.onVote(p, m);
    if (m.t === 'staff' && p.staff) return this.onStaff(p, m);
    if (m.t === 'host' && id === this.host && (this.priv || this.solo)) { if (m.k === 'bots') this.bots = !!m.v; this.roster(); }
  }
  /** The big red button. It takes you to the voting room, where whoever is there picks the map and the mode. Pressing it again brings you back. */
  askMonster(p, m) {
    if (this.phase !== 'roam') return; if (p.lobby || m.off) return this.leaveVote(p); if (p.hidden) return this.send(p.id, { t: 'ev', e: 'say', s: 'Nobody can see you. Turn off Invisible first' }); if (p.sand) this.unsand(p);
    p.lobby = p.want = true; p.vote = {}; this.spawnAt(p, this.pick(M.VOTE.spawns));
    if (!this.callT) { this.callT = Math.max(RULES.callHunt, this.nextHunt - this.time0); this.ev({ e: 'soon', s: Math.ceil(this.callT), by: p.name, id: p.id }); }
  }
  // ---------- the test room: the depot, between rounds. You are a monster there, and the only people in it are made of straw
  onSand(p, m) {
    if (m.off) { if (p.sand) { this.unsand(p); this.spawnAt(p, this.pick(M.SPAWNS)); } return; }
    if (this.phase !== 'roam' || p.st !== 'up') return;
    if (p.lobby) this.leaveVote(p);
    const was = p.sand; if (!was) this.dropLoot(p);
    Object.assign(p, { sand: true, role: 'monster', kind: this.allowed(p, m.kind ?? p.kind), cdPower: 0, cdShriek: 0, cdGrab: 0, powerT: 0, stunT: 0, slowT: 0, mask: null });
    if (!was) { p.sandT = this.time0; this.spawnAt(p, this.pick(M.ARENAS.depot.start)); }
    this.keepDummies(); this.roster(); this.send(p.id, { t: 'ev', e: 'sand', on: 1, k: p.kind });
  }
  unsand(p) { if (!p.sand) return; Object.assign(p, { sand: false, hold: null, role: 'miner', powerT: 0, stunT: 0 }); this.keepDummies(); this.roster(); this.send(p.id, { t: 'ev', e: 'sand', on: 0 }); }
  keepDummies() {
    const want = this.phase === 'roam' && this.humans.some(p => p.sand) ? RULES.dummies : 0, d = this.dummies; let n = 0;
    for (let i = d.length; i < want; i++, n++) this.place(this.make({ name: makeName(this.rand), look: randomLook(this.rand), bot: true, dummy: true }), M.ARENAS.depot.start);
    if (!want) for (const q of d) { this.players.delete(q.id); n++; }
    if (n) this.roster();
  }
  tickDummy(q, dt) {
    q.stunT = Math.max(0, q.stunT - dt); q.slowT = Math.max(0, (q.slowT || 0) - dt);
    if (q.st === 'down') { if (this.heldBy(q) && this.time0 - q.deadT < 20) return; if ((q.downT -= dt) <= 0) { q.st = 'up'; q.torn = false; q.bits = 0; q.hp = RULES.punches; q.stunT = 0; this.place(q, M.ARENAS.depot.start); this.ev({ e: 'woke', id: q.id }); } return; }
    if (this.knock(q, dt) || q.stunT > 0) return; q.y = 0.85; q.f = 1; if (q.slowT > 0) dt *= 0.5;
    if (this.stuck(q, q.idle > 0 ? 0 : dt)) q.goal = q.path = null;
    if (q.idle > 0) { q.idle -= dt; q.yaw += Math.sin(this.time0 * 2 + q.id) * dt; }
    else if (!q.goal) { const [i, j] = this.pick(M.ARENAS.depot.patrol); q.goal = { x: M.cellX(i), z: M.cellZ(j) }; }
    else if (this.walk(q, q.goal.x, q.goal.z, 2.4, dt, true)) { q.goal = null; q.idle = 1 + this.rand() * 4; }
    this.restHands(q);
  }

  // ---------- gear
  onGear(p, m) {
    if (m.a === 'bag') { p.big = !!m.on; return; }
    const say = s => this.send(p.id, { t: 'ev', e: 'say', s });
    if (p.st !== 'up' || p.role !== 'miner' || p.lobby || !vec(m.p, 210) || this.time0 - (p.gearT ?? -9) < 0.6) return;
    if (this.phase !== 'roam') return say('Gear is for the main map');
    const [x, y, z] = m.p; if (Math.hypot(x - p.x, y - p.y, z - p.z) > (p.mods.size ? 6 : 2.6)) return;
    if (m.a === 'trap') {
      if (p.y < M.UNDER) return say('They do not come down here'); if (M.isSafe(x, z)) return say('Put it outside the safe room');
      if (p.y > 3 || M.ceilAt(M.toI(x), M.toJ(z)) <= M.VENT || !M.openAt(x, 0.2, z) || M.roomAt(x, z).startsWith('Staff') || !M.los(p.x, 1, p.z, x, 1, z)) return say('A trap needs clear floor');
      const s = { x, y: 0.5, z }; M.collide(s, 0.3); if (Math.hypot(s.x - x, s.z - z) > 0.6 || !M.ceilAt(M.toI(s.x), M.toJ(s.z)) || M.isSafe(s.x, s.z)) return say('A trap needs clear floor');
      if (this.traps.filter(q => q.by === p.id).length >= RULES.traps) return say(`You have ${RULES.traps} traps out already`);
      p.gearT = this.time0; this.traps.push({ id: this.nextTrap++, x: s.x, z: s.z, by: p.id, t: RULES.trapLife }); this.ev({ e: 'trap', id: p.id, p: [r2(s.x), 0, r2(s.z)] }); return this.showTraps();
    }
    if (m.a === 'flash' && vec(m.v, 40) && this.flashes.length < 30) {
      const l = Math.hypot(...m.v), k = l > 13 ? 13 / l : 1, v = m.v.map(n => r2(n * k)), at = m.p.map(r2); if (!M.nearOpen(...at, 0.2)) return;
      p.gearT = this.time0; this.flashes.push({ by: p.id, x: at[0], y: at[1], z: at[2], v, t: RULES.fuse }); this.ev({ e: 'toss', id: p.id, p: at, v });
    }
  }
  showTraps(to = null) { this.send(to, { t: 'traps', l: this.traps.map(q => [q.id, r2(q.x), r2(q.z), q.by]) }); }
  tickGear(dt) {
    let news = false;
    for (const f of this.flashes) {
      f.t -= dt; f.v[1] -= 9.8 * dt; const s = { x: f.x + f.v[0] * dt, y: f.y + f.v[1] * dt, z: f.z + f.v[2] * dt }, h = M.collide(s, 0.07); f.x = s.x; f.y = s.y; f.z = s.z;
      if (h.hit) { const l = Math.hypot(h.nx, h.ny, h.nz) || 1, n = [h.nx / l, h.ny / l, h.nz / l], d = f.v[0] * n[0] + f.v[1] * n[1] + f.v[2] * n[2]; if (d < 0) f.v = f.v.map((q, i) => (q - 1.45 * d * n[i]) * 0.8); }
      if (f.t > 0 && !(this.phase === 'roam' && this.monsters.some(mo => mo.bot && dist(mo, f) < 1.7))) continue; f.t = 0; const by = [];      // it goes off early next to a monster
      if (this.phase === 'roam') for (const mo of this.monsters) if (mo.bot && dist(mo, f) < RULES.flashReach && M.los(f.x, Math.min(1.2, Math.max(0.3, f.y)), f.z, mo.x, 1.2, mo.z)) { this.daze(mo, RULES.flashHold); by.push(mo.id); }
      this.ev({ e: 'bang', id: f.by, p: [r2(f.x), r2(f.y), r2(f.z)], by });
    }
    this.flashes = this.flashes.filter(f => f.t > 0);
    for (const q of this.traps) {
      const mo = this.phase === 'roam' && this.monsters.find(o => o.bot && !(o.stunT > 0) && flat(o, q) < 0.8);
      if (mo) { this.daze(mo, RULES.trapHold); mo.x = mo.okx = q.x; mo.z = mo.okz = q.z; q.t = 0; this.ev({ e: 'trapped', id: q.by, m: mo.id, p: [r2(q.x), 0, r2(q.z)] }); }
      if ((q.t -= dt) <= 0) news = true;
    }
    if (news) { this.traps = this.traps.filter(q => q.t > 0); this.showTraps(); }
  }
  /** Stops a monster for a while, and makes it forget who it was after. */
  daze(mo, s) { mo.stunT = Math.max(mo.stunT || 0, s); mo.mode = 'hunt'; mo.goal = mo.path = null; mo.lose = 0; mo.wait = undefined; mo.powerT = 0; }

  leaveVote(p) { if (!p.lobby) return; p.lobby = p.want = false; p.vote = null; this.spawnAt(p, this.pick(M.SPAWNS)); }
  onVote(p, m) { if (!p.lobby) return; if (Object.hasOwn(M.ARENAS, m.map)) p.vote.map = m.map; if (MODES.includes(m.mode)) p.vote.mode = m.mode; }
  /** Votes so far: [people here, votes for each map, votes for each mode]. */
  tally() { const l = this.phase === 'roam' ? this.humans.filter(p => p.lobby) : []; return l.length ? [l.length, Object.keys(M.ARENAS).map(k => l.filter(p => p.vote.map === k).length), MODES.map(k => l.filter(p => p.vote.mode === k).length)] : 0; }
  tickVote(dt) {
    const l = this.humans.filter(p => p.lobby); if (!l.length) { this.callT = 0; return; }
    if (l.every(p => p.vote.map && p.vote.mode) && this.time0 >= this.nextHunt) this.callT = Math.min(this.callT, RULES.voted);
    if ((this.callT -= dt) > 0) return; this.callT = 0;
    const win = (keys, n) => { const top = Math.max(...n); return this.pick(keys.filter((_, i) => n[i] === top)); }, [, a, b] = this.tally();       // a tie, or no votes, is decided by luck
    this.arena = win(Object.keys(M.ARENAS), a); this.mode = Math.max(...b) ? win(MODES, b) : 'classic'; this.start(this.pick(l));
  }
  /** What is on for the whole room: everything the host and staff have switched on, so two of them do not undo each other. */
  mixMods() { this.roomMods = new Set(this.frozen ? ['freeze'] : []); for (const p of this.players.values()) if (p.id === this.host || p.staff) for (const x of p.roomOn || []) if (mayUse(p, x)) this.roomMods.add(x); }
  /** Staff tools. The server decides who is staff: see server.js. Level 1 is a moderator, 2 a co-owner and 3 the owner. */
  onStaff(p, m) {
    const q = this.players.get(m.id), a = m.a;
    if (a === 'hide') { p.hidden = !!m.on; if (p.hidden) this.leaveVote(p); return this.roster(); }
    if (a === 'jump' && Object.hasOwn(M.STAFF_SPOTS, m.map)) return this.spawnAt(p, M.STAFF_SPOTS[m.map]);
    if (a === 'goto' && q) return this.spawnAt(p, { x: q.x, y: q.y, z: q.z });
    if (a === 'bring' && q && q !== p && !q.staff && M.roomAt(p.x, p.z).startsWith('Staff')) return this.send(p.id, { t: 'ev', e: 'say', s: 'Step out of the staff room first. Players cannot go in' });
    if (a === 'bring' && q && q !== p && (!q.staff || p.staff > q.staff)) return q.lobby || q.st !== 'up' || q.bot && !(M.ceilAt(M.toI(p.x), M.toJ(p.z)) > 0 && p.y > M.UNDER) ? this.send(p.id, { t: 'ev', e: 'say', s: `${q.name} cannot be moved right now` }) : this.spawnAt(q, { x: p.x, y: p.y, z: p.z });
    if (['bring', 'kick', 'ban', 'mute'].includes(a) && q && q !== p && q.staff && p.staff <= q.staff) return this.send(p.id, { t: 'ev', e: 'say', s: `${q.name} is staff too. Only somebody above them can do that` });
    if (a === 'start' && this.phase === 'roam') { this.arena = Object.hasOwn(M.ARENAS, m.map) ? m.map : 'base'; this.mode = MODES.includes(m.mode) ? m.mode : 'classic'; return this.start(q && !q.bot && !q.hidden ? q : this.pick(this.humans.filter(h => !h.hidden)) || p); }      // staff play too, so they can be picked
    if (a === 'stop' && this.phase === 'hunt') return this.finish('miners');
    if (a === 'siren') return this.ev({ e: 'siren', by: p.name });
    if (a === 'freeze') { this.frozen = !this.roomMods.has('freeze'); if (!this.frozen) for (const h of this.humans) h.roomOn = (h.roomOn || []).filter(x => x !== 'freeze'); this.mixMods(); return this.roster(); }
    if (a === 'coown' && p.staff === 3 && q && !q.bot && q !== p) return this.onModerate?.(p, q, a);
    if ((a === 'promote' || a === 'demote') && p.staff >= 2 && q && p.staff > q.staff && !q.bot && q !== p) return this.onModerate?.(p, q, a);
    if (a === 'reports') return this.onReports?.(p);
    if ((a === 'bans' || a === 'unban') && p.staff >= 2) return this.onBans?.(p, a, m.k);
    if (p.staff >= 2) {      // the owner's own menu: the monsters that roam the base, and going anywhere
      const roam = this.roamers, say = s => this.send(p.id, { t: 'ev', e: 'say', s });
      if (a === 'many') { this.many = Math.max(0, Math.min(6, m.n | 0)); if (this.phase === 'roam') this.keepCompany(); return this.roster(); }
      if (a === 'kind' && MONSTERS.some(k => k.id === m.k && k.id !== 'patient')) { if (m.on) this.away.delete(m.k); else if (MONSTERS.length - 2 > this.away.size) this.away.add(m.k); for (const r of roam) if (this.away.has(r.kind)) this.players.delete(r.id); if (this.phase === 'roam') this.keepCompany(); return this.roster(); }
      if (a === 'tp' && vec(m.p, 200) && M.openAt(...m.p, 0.1)) return this.spawnAt(p, { x: m.p[0], y: m.p[1], z: m.p[2] });
      if (['monbring', 'monsend', 'monhunt'].includes(a) && this.phase === 'roam') {
        if (!roam.length) return say('There are no monsters about');
        if (a === 'monsend') { for (const r of roam) { const far = [...M.MONSTER_SPAWNS].sort((x, y) => flat(y, p) - flat(x, p)); this.spawnAt(r, far[roam.indexOf(r) % 3]); r.okx = r.x; r.okz = r.z; } return say('They are gone, for now'); }
        if (a === 'monhunt') { if (!q || q.role === 'monster' || !this.catchable(q)) return say(`${q ? q.name : 'Nobody'} is somewhere safe`); const r = roam.sort((x, y) => flat(x, q) - flat(y, q))[0]; Object.assign(r, { mode: 'chase', prey: q.id, lose: 14, goal: { x: q.x, z: q.z }, wait: undefined }); return say(`${r.name} is going for ${q.name}`); }
        const r = roam.sort((x, y) => flat(y, p) - flat(x, p))[0], spots = []; if (p.y < M.UNDER) return say('They do not come down here');
        for (let i = 0; i < 16; i++) for (const d of [6, 5, 4]) { const x = p.x + Math.sin(i * 0.3927) * d, z = p.z + Math.cos(i * 0.3927) * d; if (M.ceilAt(M.toI(x), M.toJ(z)) > M.VENT && !M.isSafe(x, z) && !M.roomAt(x, z).startsWith('Staff') && M.clear(p.x, p.z, x, z)) { spots.push({ x, y: 1.7, z }); break; } }
        if (!spots.length) return say('Step out of the safe room first'); this.spawnAt(r, this.pick(spots)); r.okx = r.x; r.okz = r.z; r.cdGrab = 2; return say(`${r.name} is here`);
      }
      const all = this.humans.filter(h => h !== p), who = m.all ? all : q && !q.bot && q !== p ? [q] : [];
      if (a === 'launch') return this.ev({ e: 'launch', ids: who.map(h => h.id), by: p.name });
      if (a === 'sound') { if (!SOUNDS.some(s => s.id === m.k) || this.time0 - (p.rang ?? -9) < 0.5) return; p.rang = this.time0; return this.ev({ e: 'sound', id: p.id, k: m.k }); }
      if (a === 'stun') { for (const h of who) if (h.st === 'up') h.stunT = 5; return; }
      if (a === 'gift') { if (this.time0 - (p.gave ?? -9) < 1) return; p.gave = this.time0; return this.ev({ e: 'gift', ids: who.map(h => h.id), n: 50, by: p.name }); }
      if (a === 'bringall') { if (M.roomAt(p.x, p.z).startsWith('Staff')) return this.send(p.id, { t: 'ev', e: 'say', s: 'Step out of the staff room first. Players cannot go in' }); for (const h of all) if (h.st === 'up' && !h.lobby) this.spawnAt(h, { x: p.x, y: p.y, z: p.z }); return; }
    }
    if (a === 'vault') { this.vault = 2; this.vaultT = RULES.vaultBack; return this.showLoot(); }
    if (['kick', 'ban', 'mute'].includes(a) && q && !q.bot && (!q.staff || p.staff > q.staff)) { if (a === 'ban') this.ev({ e: 'banned', id: q.id, p: [r2(q.x), r2(q.y), r2(q.z)] }); this.onModerate?.(p, q, a, m.mins); }
  }
  /** Two different people, and at least half of those present, reporting someone removes them. The server decides what that means. */
  report(by, id, why) {
    const p = this.players.get(id);
    if (!p || p.bot || p === by || p.reports.has(by.id)) return;
    p.reports.add(by.id); why = REASONS.includes(why) ? why : 'No reason given'; for (const h of this.humans) if (h.staff && h !== by && h !== p) this.send(h.id, { t: 'ev', e: 'say', s: `${by.name} reported ${p.name}: ${why}` });
    const others = this.humans.filter(q => q !== p), n = others.filter(q => p.reports.has(q.id)).length;
    this.onReport?.(p, by, !p.staff && n >= 2 && n * 2 >= others.length, why);
  }
  /** One blow of the pickaxe. Five break a lump of ore, and it grows back. */
  mine(p, id) {
    const o = this.ores[id]; if (!o || o.hp <= 0 || p.st !== 'up' || this.time0 - (p.swung || -9) < 0.22) return;
    const near = h => Math.hypot(h[0] - o.x, h[1] - o.y, h[2] - o.z) < 1.9; if (!near(p.r) && !near(p.l)) return;
    p.swung = this.time0; o.hp--; if (p.role === 'miner') p.noise = Math.max(p.noise || 0, 0.8);     // out on the ward, everyone hears it
    if (o.hp <= 0) { o.back = RULES.oreBack; p.ore = Math.min(RULES.oreBag, (p.ore || 0) + o.n); }
    this.ev({ e: 'mine', id: p.id, o: id, hp: o.hp });
  }
  /** Mined ore is weighed at the exchange in the cave. It pays gems, and it is the only thing in the base that gives experience. */
  weigh(p) { if (!(p.ore > 0) || p.st !== 'up' || flat(p, M.EXCHANGE) > 1.9) return; const n = p.ore * RULES.gemsPerOre, xp = p.mods.size ? 0 : p.ore * RULES.oreXp; p.ore = 0; this.ev({ e: 'weighed', id: p.id, n: p.mods.size ? 0 : n, xp }); if (xp) { p.xp += xp; this.send(p.id, { t: 'ev', e: 'xp', n: xp, total: p.xp }); } }
  onState(p, m) {
    if (!vec(m.h, 200) || !vec(m.l, 210) || !vec(m.r, 210) || !Number.isFinite(m.y) || !Number.isFinite(m.p)) return;
    const [x, y, z] = m.h, free = p.mods.size > 0 || p.st === 'ghost' || p.st === 'out';
    if (p.sand && M.toJ(z) < 22) { if (this.time0 - p.sandT < 1.5) return; this.unsand(p); }      // out of the test room, one way or another
    if (this.flood && p.st === 'up' && !M.inFlood(x, z)) { if (this.time < 1.5) return; return this.spawnAt(p, this.dryPad(p)); }
    if (!p.staff && M.roomAt(x, z, y).startsWith('Staff')) { this.send(p.id, { t: 'ev', e: 'say', s: 'Only staff and moderators can go in there' }); return this.spawnAt(p, this.pick(this.phase === 'hunt' ? this.ground.start : M.SPAWNS)); }
    if (p.staff < 2 && M.inRed(x, y, z) && levelOf(p.xp).level < M.RED_LEVEL) { this.send(p.id, { t: 'ev', e: 'say', s: `You need to be level ${M.RED_LEVEL} to go in the red cave` }); return this.spawnAt(p, this.pick(M.SPAWNS)); }
    if (!free) {
      const d = Math.hypot(x - p.x, y - p.y, z - p.z);
      const still = p.st === 'down' || p.stunT > 0 || this.held(p);
      if (d > (still ? Math.min(p.budget, 1.2) : p.budget) || !M.nearOpen(x, y, z, 0.4) || (p.role === 'monster' && this.phase === 'hunt' && M.isSafe(x, z, y))) {
        return this.send(p.id, { t: 'fix', p: [p.x, p.y, p.z] });   // moved further than anyone can: put them back
      }
      p.budget -= d;
    }
    const reach = p.role === 'monster' ? 2.6 * monster(p.kind).reach : 1.6, big = p.mods.size || this.roomMods.size ? 3 : 1;
    const hand = h => { const dx = h[0] - x, dy = h[1] - y, dz = h[2] - z, d = Math.hypot(dx, dy, dz), k = d > reach * big ? reach * big / d : 1; return [x + dx * k, y + dy * k, z + dz * k]; };
    p.moved = Math.hypot(x - p.x, z - p.z);
    p.x = x; p.y = y; p.z = z; p.yaw = m.y; p.pitch = Math.max(-1.6, Math.min(1.6, m.p));
    p.l = hand(m.l); p.r = hand(m.r); p.f = m.f & (p.staff ? 255 : 127);      // lamp, two platforms, two closed hands, which hand has the pickaxe, and the ban hammer, which only staff can hold
    if (m.n > 0 && !p.mods.has('quiet')) p.noise = Math.min(1, +m.n || 0);
  }
  held(p) { return this.phase === 'hunt' && p.role === 'monster' && this.time < RULES.headStart; }
  /** The soundboard: a tune that goes on until it is stopped (k, or '' to stop), or one funny sound (s). */
  onTune(p, m) {
    if (p.st === 'out' && m.k !== '') return;
    if (m.s !== undefined) { if (!SOUNDS.some(s => s.id === m.s) || this.time0 - (p.rang ?? -9) < (p.staff > 1 ? 0.5 : 3)) return; p.rang = this.time0; return this.ev({ e: 'sound', id: p.id, k: m.s }); }
    if (m.k !== '' && !MUSIC.some(s => s.id === m.k) || this.time0 - (p.tuned ?? -9) < 0.6) return;
    p.tuned = this.time0; this.ev({ e: 'tune', id: p.id, k: m.k });
  }
  onAct(p, m) {
    if (p.st !== 'up' || this.phase === 'over') return;
    if (m.a === 'hold' || m.a === 'rip' || m.a === 'punch') { if (p.role === 'monster' && !p.bot && !p.mask && !this.held(p) && !p.old3 && (p.sand || this.phase === 'hunt')) this.onHold(p, m); return; }
    if (p.role === 'monster' && !this.held(p) && p.stunT <= 0) {
      if (m.a === 'shriek' && p.cdShriek <= 0) { this.unmask(p); this.shriek(p); }
      if (m.a === 'power' && !(p.cdPower > 0)) { this.unmask(p); this.power(p); }
      if (m.a === 'shift' && this.shift && p.cdShift <= 0) {
        if (p.mask) return this.unmask(p);
        const who = this.pick(this.miners.filter(q => q.st === 'up')); if (!who) return;
        p.mask = { name: who.name, look: who.look, rank: who.staff || 0 }; p.cdShift = 1; this.ev({ e: 'shift', id: p.id, on: 1 }); this.roster();
      }
    }
  }
  unmask(p) { if (!p.mask) return; p.mask = null; p.cdShift = 6; p.cdGrab = Math.max(p.cdGrab, 0.7); this.ev({ e: 'shift', id: p.id, on: 0 }); this.roster(); }
  /** Each kind of monster has one power of its own, for rounds of Be the Monster. */
  power(mo) {
    if (this.phase !== 'hunt' && !mo.sand) return;                          // powers belong to Be the Monster. What roams the base has none
    const w = monster(mo.still ? 'patient' : mo.kind).power, by = [], reach = { wail: 12, stomp: 7 }[w.id];
    if (w.id === 'blink') {
      let to = null; const fx = -Math.sin(mo.yaw), fz = -Math.cos(mo.yaw);                       // as far as there is clear floor
      for (let d = 1; d <= 8; d += 0.5) { const x = mo.x + fx * d, z = mo.z + fz * d; if (!M.ceilAt(M.toI(x), M.toJ(z)) || M.isSafe(x, z) || M.roomAt(x, z).startsWith('Staff') || !M.clear(mo.x, mo.z, x, z)) break; to = { x, y: mo.y, z }; }
      if (!to || flat(to, mo) < 1.5) return; const yaw = mo.yaw; Object.assign(mo, to, { okx: to.x, okz: to.z, path: null, budget: 5 }); this.restHands(mo); if (!mo.bot) this.send(mo.id, { t: 'fix', p: [mo.x, mo.y, mo.z] }); mo.yaw = yaw;
    }
    const say = s => { if (!mo.bot) this.send(mo.id, { t: 'ev', e: 'say', s }); }, floor = (x, z) => M.ceilAt(M.toI(x), M.toJ(z)) && !M.isSafe(x, z) && !M.roomAt(x, z).startsWith('Staff') && M.openAt(x, 1.2, z, 0.45);
    if (w.id === 'burrow') {                                                                      // up through the floor, a few steps from somebody
      const prey = this.preyOf(mo).filter(q => this.catchable(q) && flat(q, mo) > 6), q = prey.length ? this.pick(prey) : null, spots = [];
      if (q) for (let i = 0; i < 12; i++) for (const d of [6, 5, 4]) { const x = q.x + Math.sin(i * 0.5236) * d, z = q.z + Math.cos(i * 0.5236) * d; if (floor(x, z) && M.clear(q.x, q.z, x, z)) { spots.push([x, z]); break; } }
      if (!spots.length) return say('Nobody to dig to'); const [x, z] = this.pick(spots); Object.assign(mo, { x, z, okx: x, okz: z, path: null, budget: 5, cdGrab: Math.max(mo.cdGrab, 1.2), yaw: Math.atan2(-(q.x - x), -(q.z - z)) }); this.restHands(mo); if (!mo.bot) this.send(mo.id, { t: 'fix', p: [mo.x, mo.y, mo.z], yaw: mo.yaw });
    }
    if (w.id === 'call') {                                                                        // at most five metres, and never into her hands
      const q = this.preyOf(mo).filter(q => this.catchable(q) && flat(q, mo) < 14 && flat(q, mo) > 2.5 && M.los(mo.x, 1, mo.z, q.x, 1, q.z)).sort((a, b) => flat(a, mo) - flat(b, mo))[0]; if (!q) return say('Nobody in sight');
      const D = flat(q, mo), fx = (mo.x - q.x) / D, fz = (mo.z - q.z) / D; let far = 0; for (let d = 0.5; d <= Math.min(5, D - 2.2); d += 0.5) { if (!floor(q.x + fx * d, q.z + fz * d)) break; far = d; }
      q.x += fx * far; q.z += fz * far; q.path = null; q.budget = 5; this.restHands(q); if (!q.bot) this.send(q.id, { t: 'fix', p: [q.x, q.y, q.z] }); by.push(q.id);
    }
    if (w.id === 'web') {                                                                         // stuck to the floor for two and a half seconds
      const q = this.preyOf(mo).filter(q => this.catchable(q) && flat(q, mo) < 13 && M.los(mo.x, 1, mo.z, q.x, 1, q.z)).sort((a, b) => flat(a, mo) - flat(b, mo))[0]; if (!q) return say('Nobody in sight'); q.stunT = 2.5; by.push(q.id);
    }
    if (w.id === 'dark') for (const q of this.preyOf(mo)) if (this.catchable(q) && flat(q, mo) < 18) by.push(q.id);
    mo.cdPower = mo.sand ? 3 : w.every * (mo.bot ? 1.4 : 1); mo.powerT = w.lasts;
    if (reach) for (const q of this.preyOf(mo)) if (this.catchable(q) && flat(q, mo) < reach && (w.id === 'wail' || M.los(mo.x, 1, mo.z, q.x, 1, q.z))) { by.push(q.id); if (w.id === 'wail') q.slowT = 4; else q.stunT = 1.3; }
    this.ev({ e: 'power', id: mo.id, k: w.id, by });
  }
  using(p, id) { return p.powerT > 0 && p.role === 'monster' && monster(p.still ? 'patient' : p.kind).power.id === id; }
  shriek(mo) {
    mo.cdShriek = mo.bot ? RULES.shriekEvery : mo.sand ? 3 : monster(mo.kind).shriek;
    const ids = this.preyOf(mo).filter(q => q.st === 'up' && flat(q, mo) < 28).map(q => q.id);
    this.ev({ e: 'shriek', id: mo.id, ids });
  }
  ev(o) { this.send(null, { t: 'ev', ...o }); }
  pay(p, n) { if (!p.bot && !p.mods.size) this.send(p.id, { t: 'ev', e: 'pay', n }); }

  // ---------- roaming
  /** The monsters that hunt through the base between rounds. */
  get roamers() { return [...this.players.values()].filter(p => p.bot && p.role === 'monster' && !p.still); }
  /** The monsters that live in the base, and a couple of friendly bots when it is quiet. */
  keepCompany() {
    const has = f => [...this.players.values()].some(f); let n = 0;
    const roam = this.roamers; for (let i = roam.length; i < this.many; i++) {      // every one a different kind, and never next to somebody or to each other
      const free = MONSTERS.filter(m => m.id !== 'patient' && !this.away.has(m.id)), fresh = free.filter(m => !this.roamers.some(r => r.kind === m.id)), k = this.pick(fresh.length ? fresh : free);
      const near = s => Math.min(...this.humans.map(h => flat(h, s)), ...this.roamers.map(r => flat(r, s)), 99), at = [...M.MONSTER_SPAWNS].sort((a, b) => near(b) - near(a)).slice(0, 3), mo = this.make({ name: k.name, look: { ...randomLook(this.rand), skin: 'ember' }, bot: true, role: 'monster', kind: k.id, cdShriek: 10 + i * 4, cdShift: 0 }); mo.x = 1e6; this.place(mo, at); n++;
    }
    for (const r of roam.slice(this.many)) { this.players.delete(r.id); n++; }
    if (!has(p => p.still)) { this.place(this.make({ name: 'The Patient', look: randomLook(this.rand), bot: true, role: 'monster', still: true }), M.STILL_SPAWNS); n++; }
    const pals = this.miners.filter(p => p.bot), want = this.bots && this.humans.length < 4 ? RULES.friends : 0;
    if (pals.length < want) { this.place(this.make({ name: makeName(this.rand), look: randomLook(this.rand), bot: true }), M.SPAWNS); n++; }
    if (pals.length > want) { this.players.delete(pals[0].id); n++; }
    if (n) this.roster();
  }
  place(p, spots) { this.spawnAt(p, this.pick(spots)); }
  layLoot() {
    const take = a => a.splice(Math.floor(this.rand() * a.length), 1)[0], places = [...M.LOOT_SPOTS]; this.loot = []; this.vault = 0; this.vaultT = 0;
    for (let i = 0; i < RULES.loot; i++) this.lay(take(places), this.rand() < 0.25 ? 1 : 0);
    for (const s of M.VAULT_SPOTS) this.lay(s, 1, true);
    this.key = { ...this.pick(M.KEY_SPOTS) };
  }
  lay(s, k, safe = false) { this.loot.push({ id: this.loot.length, x: s.x, y: s.y, z: s.z, k, on: true, by: 0, back: 0, safe }); }
  /** What was sold turns up somewhere else later, and an emptied vault locks itself again. */
  restock(dt) {
    let news = false;
    for (const o of this.loot) if (!o.on && o.by === -1 && !o.safe && (o.back -= dt) <= 0) {
      const free = M.LOOT_SPOTS.filter(s => !this.loot.some(q => q.on && flat(q, s) < 1) && !this.humans.some(q => flat(q, s) < 8)); if (!free.length) { o.back = 5; continue; }
      const s = this.pick(free); Object.assign(o, { on: true, by: 0, x: s.x, y: s.y, z: s.z, k: this.rand() < 0.25 ? 1 : 0 }); news = true;
    }
    if (this.vault === 2 && (this.vaultT -= dt) <= 0 && !this.humans.some(q => M.roomAt(q.x, q.z, q.y) === 'Vault')) {
      this.vault = 0; this.key = { ...this.pick(M.KEY_SPOTS) }; news = true; let n = 0;
      for (const o of this.loot) if (o.safe) { const s = M.VAULT_SPOTS[n++]; if (o.by <= 0) Object.assign(o, { on: true, by: 0, x: s.x, y: s.y, z: s.z, k: 1 }); }
    }
    if (news) this.showLoot();
  }
  /** Where the loot lies. Sent when it changes, not every tick. v: 0 vault shut, 1 card found, 2 vault open. */
  showLoot(to = null) { this.send(to, { t: 'loot', l: this.loot.filter(o => o.on).map(o => [o.id, r2(o.x), r2(o.y), r2(o.z), o.k]), k: this.key ? [r2(this.key.x), r2(this.key.y), r2(this.key.z)] : 0, v: this.vault }); }
  dropLoot(p) {
    if (!p.bag) return; p.bag = 0;
    for (const o of this.loot) if (o.by === p.id) Object.assign(o, { by: 0, on: true, x: p.x + (this.rand() - 0.5) * 0.9, y: 0.12, z: p.z + (this.rand() - 0.5) * 0.9 });
    this.showLoot();
  }
  /** Picking up loot and the keycard, opening the vault, and feeding the smelter. */
  carryLoot(p) {
    const near = o => dist(p, o) < 1 || [p.l, p.r].some(h => Math.hypot(h[0] - o.x, h[1] - o.y, h[2] - o.z) < 0.5); let news = false;
    for (const o of this.loot) if (o.on && p.bag < (p.big ? RULES.bigBag : RULES.carryLoot) && near(o)) { o.on = false; o.by = p.id; p.bag++; news = true; this.ev({ e: 'loot', id: p.id, k: o.k, n: p.bag, of: p.big ? RULES.bigBag : RULES.carryLoot }); }
    if (this.key && near(this.key)) { this.key = null; this.vault = 1; news = true; this.ev({ e: 'key', id: p.id }); }
    if (this.vault === 1 && p.y > M.UNDER && flat(p, M.VAULT) < 2) { this.vault = 2; this.vaultT = RULES.vaultBack; news = true; this.ev({ e: 'vault', id: p.id }); }
    if (p.bag && flat(p, M.SMELTER) < 2) this.sell(p);
    if (news) this.showLoot();
  }
  sell(p) {
    let n = 0; for (const o of this.loot) if (o.by === p.id) { o.by = -1; o.back = RULES.lootBack * (0.7 + this.rand()); n += RULES.worth[o.k]; }
    p.bag = 0; this.pay(p, n); this.ev({ e: 'sold', id: p.id, n });
  }

  // ---------- Be the Monster
  start(mo) {
    this.traps = []; this.flashes = []; this.showTraps(); for (const p of this.humans) { p.hold = null; if (p.sand) { p.sand = false; p.role = 'miner'; this.send(p.id, { t: 'ev', e: 'sand', on: 0 }); } }
    if (this.mode === 'flood') return this.startFlood(); if (this.mode === 'back') this.arena = 'backrooms'; if (!M.ARENAS[this.arena]) this.arena = 'base';
    const A = this.ground; this.callT = 0; for (const p of this.humans) this.dropLoot(p);
    for (const p of [...this.players.values()]) if (p.bot) this.players.delete(p.id);
    const far = this.arena === 'backrooms', hs = this.humans.filter(p => !p.hidden && !(far && p.old2)); if (!mo || !hs.includes(mo)) mo = this.pick(hs); if (!mo) { this.arena = 'base'; this.mode = 'classic'; return; } const alone = this.mode === 'back';
    if (this.bots || hs.length < 2) for (let i = hs.length - (alone ? 0 : 1); i < 4; i++) this.make({ name: makeName(this.rand), look: randomLook(this.rand), bot: true });
    // One monster for up to eight people, two for up to fifteen, then three. Whoever asked goes first
    const pack = new Set(alone ? [] : [mo]), rest = hs.filter(p => p !== mo).sort(() => this.rand() - 0.5).sort((a, b) => b.want - a.want); const many = alone ? (hs.length > 5 ? 2 : 1) : Math.max(hs.length > 15 ? 3 : hs.length > 8 ? 2 : 1, this.mode === 'duo' ? 2 : 1); while (!alone && pack.size < many && rest.length > (hs.length < 4 ? rest.length : 0)) pack.add(rest.shift());
    while (pack.size < many) { const k = this.pick(MONSTERS.filter(k => k.id !== 'patient')), b = this.make({ name: k.name, look: randomLook(this.rand), bot: true }); b.kind = k.id; pack.add(b); }      // too few people: the second monster hunts by itself
    let n = Math.floor(this.rand() * A.start.length);
    for (const p of this.players.values()) {
      if (p.hidden) continue; if (far && p.old2) { p.st = 'out'; p.lobby = false; p.vote = null; this.spawnAt(p, this.pick(M.SPAWNS)); this.send(p.id, { t: 'ev', e: 'say', s: 'Update the game to go to the Backrooms' }); continue; }
      Object.assign(p, { hp: RULES.punches, bits: 0, kv: null, free: false, torn: false, hold: null, role: pack.has(p) ? 'monster' : 'miner', st: 'up', turned: false, downT: 0, revT: 0, stunT: 0, slowT: 0, powerT: 0, cdPower: 0, cdShriek: 12, cdGrab: 0, cdShift: 0, noise: 0, mask: null, want: false, lobby: false, vote: null, okx: undefined, okz: undefined });
      this.spawnAt(p, pack.has(p) ? this.pick(A.monster) : A.start[n++ % A.start.length]); p.okx = p.x; p.okz = p.z; if (p.bot && pack.has(p)) p.cdPower = 6;
    }
    if (alone) this.layBack(hs.length);
    this.phase = 'hunt'; this.time = 0; this.winner = ''; this.roster();
    this.ev({ e: 'start', monster: alone ? 0 : mo.id, pack: [...pack].map(p => p.id), map: this.arena, mode: this.mode, shift: this.shift ? 1 : 0 });
  }
  // ---------- the Backrooms mode
  layBack(n) {
    const S = M.BACK.switches, want = Math.max(3, Math.min(6, 3 + Math.floor(n / 2))), all = S.map((_, i) => i).sort(() => this.rand() - 0.5), got = [];
    for (const far of [18, 12, 0]) for (const i of all) if (got.length < want && !got.includes(i) && got.every(k => flat(S[k], S[i]) >= far)) got.push(i);
    this.sw = got.map(i => ({ i, on: false })); this.exitAt = Math.floor(this.rand() * M.BACK.exits.length); this.exitOpen = false;
  }
  tickBack() {
    const S = M.BACK.switches, E = M.BACK.exits[this.exitAt];
    for (const p of this.miners) {
      if (p.st !== 'up' || p.hidden) continue;
      for (const s of this.sw) { const q = S[s.i]; if (s.on || !(flat(p, q) < (p.bot ? 1.6 : 1.15) || [p.l, p.r].some(h => Math.hypot(h[0] - q.x, h[1] - q.y, h[2] - q.z) < 0.5))) continue; s.on = true; const left = this.sw.filter(o => !o.on).length; p.noise = 1; this.ev({ e: 'switch', id: p.id, i: s.i, left, of: this.sw.length }); if (!left) { this.exitOpen = true; this.ev({ e: 'wayout', i: this.exitAt }); } }
      if (this.exitOpen && flat(p, E) < (p.bot ? 1.7 : 1.5)) { p.st = 'out'; p.free = true; this.dropLoot(p); this.ev({ e: 'escaped', id: p.id }); }
    }
  }
  /** Whether this monster could lay hands on them from where it stands. */
  quarry(mo, q) { return !!q && (mo.sand ? q.dummy : q.role === 'miner' && !q.dummy && !q.hidden) && flat(mo, q) < RULES.holdReach * monster(mo.kind).reach; }
  /** In a round and in the test room nobody dies of a touch. A monster takes hold (m: which hands, 1 left, 2 right; g: what each has hold of, 0 left arm, 1 right arm, 2 head, 3 body), pulls bits off, or punches. */
  onHold(mo, m) {
    if (mo.stunT > 0) return this.letGo(mo); const q = this.players.get(m.a === 'rip' ? mo.hold?.q : m.q);
    if (m.a === 'punch') {
      if (!this.quarry(mo, q) || !this.catchable(q) || this.time0 - (mo.hitT ?? -9) < 0.3 || this.time0 - (q.hurtT ?? -9) < 0.6 || !M.los(mo.x, Math.min(mo.y, 1.4), mo.z, q.x, Math.min(q.y, 1.4), q.z)) return;
      const v = vec(m.v, 60) ? m.v : [0, 0, 0], l = Math.hypot(...v), k = l > 9 ? 9 / l : 1; mo.hitT = this.time0; return this.punch(mo, q, v.map(x => r2(x * k)));
    }
    if (m.a === 'hold') {
      const hands = m.m & 3, mineNow = mo.hold && mo.hold.q === q?.id;
      if (!hands || !this.quarry(mo, q) || !(q.st === 'up' ? mineNow || this.catchable(q) && !(mo.cdGrab > 0) : q.st === 'down' && q.torn) || !mineNow && this.heldBy(q)) return this.letGo(mo);
      if (!mineNow) { this.letGo(mo); this.seize(mo, q); } mo.hold.m = hands; mo.hold.g = m.g & 15; return;
    }
    const part = m.k & 3; if (!q || !(mo.sand ? q.dummy : q.role === 'miner') || q.st !== 'up' && !(q.st === 'down' && q.torn) || this.time0 - mo.hold.t < 0.2 || (q.bits || 0) >> part & 1) return; this.tear(mo, q, part, m.h ? 1 : 0);
  }
  seize(mo, q) { mo.hold = { q: q.id, m: 3, g: 4, t: this.time0 }; if (this.using(mo, 'vanish')) mo.powerT = 0; q.path = q.goal = null; q.stunT = q.slowT = 0; if (q.st === 'up') this.ev({ e: 'grabbed', id: q.id, by: mo.id }); }
  /** Whoever was held and is still in one piece is free again, on the floor in front of the monster. */
  letGo(mo) {
    const h = mo.hold; if (!h) return; mo.hold = null; const q = this.players.get(h.q); if (!q || q.st !== 'up') return; mo.cdGrab = Math.max(mo.cdGrab || 0, 0.8); this.ev({ e: 'loose', id: q.id, by: mo.id }); if (q.bot) q.stunT = 1;
  }
  punch(mo, q, v) {
    q.hurtT = this.time0; q.hp = (q.hp ?? RULES.punches) - 1; if (q.bot) { q.stunT = 1.5; q.kv = [v[0], v[2]]; q.path = q.goal = null; } this.ev({ e: 'punch', id: q.id, by: mo.id, n: Math.max(0, q.hp), v }); if (q.hp <= 0) this.kill(mo, q, 'punch');
  }
  tear(mo, q, part, hand) {
    if (!q.torn) this.kill(mo, q, 'tear'); q.bits = (q.bits || 0) | 1 << part; if (this.time0 - q.deadT < 8) q.downT = Math.max(q.downT, q.dummy ? 4 : 2.4); this.ev({ e: 'tear', id: q.id, by: mo.id, k: part, h: hand });
  }
  kill(mo, q, how) {
    q.st = 'down'; q.torn = true; q.bits = 0; q.hp = RULES.punches; q.by = mo.id; q.revT = q.stunT = q.slowT = 0; q.downT = q.dummy ? 5 : 2.5; q.deadT = this.time0; q.path = q.goal = null; if (!q.dummy) { this.dropLoot(q); q.ore = 0; this.pay(mo, 50); } this.ev({ e: 'caught', id: q.id, by: mo.id, h: how, dummy: q.dummy ? 1 : undefined });
  }
  /** A computer monster with somebody in its hands: it holds them up, pulls one bit off, then another. */
  botHold(mo) {
    const h = mo.hold, q = this.players.get(h.q); if (!q || q.st === 'out') { mo.hold = null; return; } mo.yaw = Math.atan2(mo.x - q.x, mo.z - q.z); if (this.time0 < h.next) return;
    const part = h.step === 0 ? h.g & 3 : h.g >> 2; if (h.step > 1) { this.letGo(mo); mo.hold = null; mo.cdGrab = 0.5; return; } if (!((q.bits || 0) >> part & 1)) this.tear(mo, q, part, h.step); h.step++; h.next = this.time0 + 0.5;
  }
  heldBy(q) { for (const mo of this.monsters) if (mo.hold && mo.hold.q === q.id) return mo; return null; }

  // ---------- the Flooded mode: stay out of the water. Seven short rounds, each one quicker than the last
  startFlood() {
    this.arena = 'flood'; this.callT = 0; for (const p of this.humans) this.dropLoot(p); for (const p of [...this.players.values()]) if (p.bot) this.players.delete(p.id);
    const hs = this.humans.filter(p => !p.hidden && !p.old); if (!hs.length) { this.arena = 'base'; this.mode = 'classic'; for (const p of this.humans) if (p.lobby) this.leaveVote(p); return; }
    if (this.bots || hs.length < 2) for (let i = hs.length; i < 5; i++) this.make({ name: makeName(this.rand), look: randomLook(this.rand), bot: true });
    const free = FLOOR.start.map((_, i) => i).sort(() => this.rand() - 0.5); let n = 0;
    for (const p of this.players.values()) { if (p.hidden) continue; Object.assign(p, { role: 'miner', st: 'up', turned: false, downT: 0, revT: 0, stunT: 0, slowT: 0, powerT: 0, noise: 0, mask: null, want: false, lobby: false, vote: null, hop: null, think: 0 });
      if (p.old) { p.st = 'out'; this.spawnAt(p, this.pick(M.SPAWNS)); this.send(p.id, { t: 'ev', e: 'say', s: 'Update the game to play Flooded' }); continue; }      /* their copy has no hall */
      p.pad = free[n++ % free.length]; this.spawnAt(p, FLOOR.start[p.pad]); }
    this.phase = 'hunt'; this.time = 0; this.winner = ''; this.floodN = n; this.level = 0; this.thing = { x: M.FLOOD.x, z: M.FLOOD.z, yaw: 0 }; this.pads = M.FLOOD.pads.map(q => ({ ...q, y: M.FLOOD.top, on: true, gone: 0 })); this.nextLevel();
    this.roster(); this.ev({ e: 'start', monster: 0, pack: [], map: 'flood', mode: 'flood', shift: 0 });
  }
  get floodUp() { return this.miners.filter(p => p.st === 'up' && !p.hidden); }
  nextLevel() {
    this.level++; this.levelT = RULES.floodWait + RULES.floodLong; for (const q of this.pads) { q.y = M.FLOOD.top; q.gone = 0; }
    const lose = this.level > 2 ? 3 : 0, joined = () => { const on = this.pads.map((q, i) => (q.on ? i : -1)).filter(i => i >= 0), seen = new Set([on[0]]), todo = [on[0]]; while (todo.length) for (const k of this.beside(todo.pop())) if (this.pads[k].on && !seen.has(k)) { seen.add(k); todo.push(k); } return seen.size === on.length; };
    for (let n = 0, tries = 0; n < lose && tries < 40; tries++) { const q = this.pick(this.pads); if (!q.on || this.floodUp.some(p => flat(p, q) < 1.5)) continue; q.on = false; if (joined()) n++; else q.on = true; }      // some never come back, but nobody is ever cut off
    if (this.level > 1) this.ev({ e: 'level', n: this.level });
  }
  beside(i) { const { nx, nz } = M.FLOOD, a = i % nx, b = Math.floor(i / nx), l = []; if (a > 0) l.push(i - 1); if (a < nx - 1) l.push(i + 1); if (b > 0) l.push(i - nx); if (b < nz - 1) l.push(i + nx); return l; }
  dryPad(p) { const q = this.pads.filter(q => q.on && q.y > 1.6).sort((a, b) => flat(a, p) - flat(b, p))[0] || this.pads.find(q => q.on); return { x: q.x, y: q.y + 0.9, z: q.z }; }
  tickFlood(dt) {
    const F = M.FLOOD, calm = (this.levelT -= dt) > RULES.floodLong, sink = RULES.sink[this.level - 1], up = this.floodUp;
    this.pads.forEach((q, i) => {
      if (!q.on) { q.y = Math.max(0, q.y - dt); return; } if (q.gone > 0) { q.gone -= dt; q.y = Math.max(0.2, q.y - dt * 1.5); return; }
      const held = !calm && up.some(p => !p.hop && Math.abs(p.x - q.x) < F.half + 0.25 && Math.abs(p.z - q.z) < F.half + 0.25 && p.y - q.y < 1.35);
      q.y = held ? q.y - sink * dt : Math.min(F.top, q.y + RULES.rise * dt); if (q.y < 0.7) q.gone = RULES.gone;
    });
    for (const p of up) {
      if (p.bot) this.botFlood(p, dt, calm);
      if (p.y >= F.wet) continue; if (calm && !p.bot) { this.spawnAt(p, this.dryPad(p)); continue; }
      p.st = 'out'; p.hop = null; this.ev({ e: 'splash', id: p.id, p: [r2(p.x), F.water, r2(p.z)], n: this.level });
    }
    const low = this.floodUp.sort((a, b) => a.y - b.y)[0], t = this.thing;                      // whatever lives in the water keeps under whoever is lowest
    if (low) { const dx = low.x - t.x, dz = low.z - t.z, d = Math.hypot(dx, dz), s = (1.6 + this.level * 0.5) * dt; if (d > 1.5) { t.x += dx / d * s; t.z += dz / d * s; } t.yaw = Math.atan2(-dx, -dz); }
    const left = this.floodUp.length; if (!left || (this.floodN > 1 && left === 1)) return this.finish(left ? 'miners' : 'monster');
    if (this.levelT <= 0) { if (this.level >= RULES.floodRounds) return this.finish('miners'); this.nextLevel(); }
  }
  /** Hops to a better platform when the one underfoot gets low. Now and then it leaves it too late. */
  botFlood(p, dt, calm) {
    const F = M.FLOOD;
    if (p.hop) { const h = p.hop, q = this.pads[p.pad]; h.t += dt / 0.62; const k = Math.min(1, h.t); p.x = h.x + (h.tx - h.x) * k; p.z = h.z + (h.tz - h.z) * k; p.y = h.y + (q.y + 0.85 - h.y) * k + Math.sin(k * Math.PI) * 0.9; if (k >= 1) { p.hop = null; if (h.miss || q.y < 0.8) p.y = 0.9; } return this.restHands(p); }
    const q = this.pads[p.pad]; p.y = q.y + 0.85; p.f = 1; if (calm) { p.think = 0.4 + this.rand() * 1.2; return this.restHands(p); }
    if ((p.think -= dt) > 0) return this.restHands(p); p.think = 0.25 + this.rand() * 0.35; if (q.y > 1.15 + this.rand() * 0.6) return;
    const to = this.beside(p.pad).filter(i => this.pads[i].on && !(this.pads[i].gone > 0) && this.pads[i].y > 1.2).sort((a, b) => this.pads[b].y - this.pads[a].y + (this.miners.some(o => o !== p && o.pad === b) ? -0.5 : 0) - (this.miners.some(o => o !== p && o.pad === a) ? -0.5 : 0));
    if (!to.length) return; const k = to[to.length > 1 && this.rand() < 0.3 ? 1 : 0], T = this.pads[k], miss = this.rand() < (this.level - 1) * 0.017;
    p.pad = k; p.hop = { x: p.x, y: p.y, z: p.z, tx: T.x + (this.rand() - 0.5) * 0.9, tz: T.z + (this.rand() - 0.5) * 0.9, t: 0, miss }; p.yaw = Math.atan2(-(T.x - p.x), -(T.z - p.z)); this.restHands(p);
  }
  finish(winner) {
    for (const mo of this.players.values()) mo.hold = null; this.phase = 'over'; this.clock = RULES.results; this.winner = winner; this.nextHunt = this.time0 + RULES.huntGap;
    const all = this.miners.filter(p => !p.hidden && !p.late), left = all.filter(p => (this.mode === 'back' ? p.free : p.st === 'up' || p.st === 'down')).length;
    for (const p of this.humans) { this.unmask(p); if (!p.late) this.pay(p, this.mode === 'back' ? (p.free ? 70 : 15) : this.mode === 'flood' ? (p.st === 'up' ? 60 : 15) : (p.role === 'monster') === (winner === 'monster') ? 50 : 15); this.prize(p, winner); }
    this.ev({ e: 'over', winner, left, of: all.length, mode: this.mode, names: this.mode === 'flood' ? this.floodUp.slice(0, 3).map(p => p.name) : this.mode === 'back' ? all.filter(p => p.free).slice(0, 3).map(p => p.name) : undefined, n: this.mode === 'flood' ? this.level : undefined });
  }
  /** Experience for winning: monsters who caught everybody, and people who were still standing at the end. */
  prize(p, winner) {
    const n = p.hidden || p.late || p.mods.size || this.roomMods.has('safeall') ? 0 : winner === 'monster' ? (p.role === 'monster' ? (p.turned ? RULES.winXp / 2 : RULES.winXp) : 0) : p.role === 'miner' && (this.mode === 'back' ? p.free : p.st === 'up' || p.st === 'down') ? (this.mode === 'back' ? RULES.winXp : RULES.liveXp) : 0;
    if (n) { p.xp += n; this.send(p.id, { t: 'ev', e: 'xp', n, total: p.xp, win: 1 }); }
  }
  /** Computer-run people and monsters step around each other and around you, instead of passing through. */
  spread() {
    for (const mo of this.monsters) if (mo.hold) {
      const q = this.players.get(mo.hold.q); if (!q || q.st === 'out' || q.st === 'down' && !q.torn) { mo.hold = null; continue; } if (mo.st !== 'up' || mo.stunT > 0 || q.st === 'up' && this.time0 - mo.hold.t > RULES.holdLong) { this.letGo(mo); mo.cdGrab = 2; continue; }
      if (q.bot) { const at = mo.bot ? [mo.x - Math.sin(mo.yaw) * 0.8, 0, mo.z - Math.cos(mo.yaw) * 0.8] : [(mo.l[0] + mo.r[0]) / 2, 0, (mo.l[2] + mo.r[2]) / 2], s = { x: at[0], y: 0.7, z: at[2] }; M.collide(s, 0.35); if (M.ceilAt(M.toI(s.x), M.toJ(s.z)) && !M.isSafe(s.x, s.z) && M.los(mo.x, 1, mo.z, s.x, 1, s.z)) { q.x = s.x; q.z = s.z; q.y = 0.8; } }
    }
    const all = [...this.players.values()].filter(p => p.st === 'up' && !p.hidden);
    for (const p of all) if (p.bot) for (const q of all) {
      if (p === q || Math.abs(p.y - q.y) > 1.4) continue; const hunting = p.role !== q.role, r = hunting ? 0.55 : 0.85; let dx = p.x - q.x, dz = p.z - q.z, d = Math.hypot(dx, dz); if (d >= r) continue;
      if (d < 0.01) { dx = p.id > q.id ? 0.01 : -0.01; dz = 0.004; d = Math.hypot(dx, dz); } const k = (r - d) * (q.bot ? 0.5 : 1) / d, side = 0.075 / d, s = { x: p.x + dx * k - dz * side, y: 0.7, z: p.z + dz * k + dx * side }; M.collide(s, 0.35);      // and a step to the side, or two who meet head on would push at each other for ever
      if (M.ceilAt(M.toI(s.x), M.toJ(s.z)) && !(p.role === 'monster' && M.isSafe(s.x, s.z))) { p.x = s.x; p.z = s.z; }
    }
  }
  toRoam() {
    for (const p of [...this.players.values()]) if (p.bot) this.players.delete(p.id);
    this.phase = 'roam'; this.arena = 'base'; this.mode = 'classic';
    for (const p of this.players.values()) { Object.assign(p, { hp: RULES.punches, bits: 0, kv: null, role: 'miner', st: 'up', late: false, lobby: false, vote: null, sand: false, hop: null, free: false, torn: false, hold: null, bag: 0, mask: null, stunT: 0, slowT: 0, powerT: 0 }); this.spawnAt(p, this.pick(M.SPAWNS)); }
    this.keepCompany(); this.roster();
  }

  tick(dt) {
    this.time0 += dt;
    for (const o of this.ores) if (o.hp <= 0 && (o.back -= dt) <= 0) o.hp = RULES.oreHits;
    const speed = p => (p.mods.has('speed') ? 36 : 28);      // a little over the game's own top speeds of 28 and 20 metres a second
    for (const p of this.players.values()) p.budget = Math.min(9, p.budget + speed(p) * dt);
    if (!this.humans.length) return;
    if (this.phase === 'over') { this.clock -= dt; if (this.clock <= 0) this.toRoam(); return; }
    this.time += dt;
    if (this.phase === 'roam') {
      this.keepCompany(); this.restock(dt); this.tickGear(dt); for (const q of this.dummies) this.tickDummy(q, dt);
      this.tickVote(dt); if (this.phase !== 'roam') return;
      if ((this.cutT -= dt) <= 0) { this.cutT = 260 + this.rand() * 200; this.ev({ e: 'cut', s: 14 }); }      // now and then the whole hospital goes dark
    }
    if (this.flood) return this.tickFlood(dt);
    for (const p of this.miners) if (!p.hidden) this.tickMiner(p, dt);
    for (const mo of this.monsters) this.tickMonster(mo, dt);
    this.spread();
    if (this.back) this.tickBack();
    if (this.phase === 'hunt') { const free = this.back && this.miners.some(p => p.free) ? 'miners' : 'monster'; if (!this.miners.some(p => !p.hidden && (p.st === 'up' || p.st === 'down'))) this.finish(free); else if (this.time > this.long) this.finish(this.back ? free : 'miners'); }
  }
  tickMiner(p, dt) {
    p.stunT = Math.max(0, p.stunT - dt); p.slowT = Math.max(0, (p.slowT || 0) - dt);
    if (p.st === 'down' && this.mode === 'infect' && this.phase === 'hunt') { if ((p.downT -= dt) <= 0) this.turn(p); return; }
    if (p.st === 'down') {
      const helper = this.miners.find(q => q !== p && q.st === 'up' && dist(q, p) < 2.4 && !p.torn && !this.heldBy(p));
      if (helper) {
        p.revT += dt;
        if (p.revT >= RULES.reviveTime) { p.st = 'up'; p.revT = 0; p.path = null; this.pay(helper, 25); this.ev({ e: 'revive', id: p.id, by: helper.id }); }
      } else {
        p.revT = 0; p.downT -= dt;
        if (p.downT <= 0) {                     // dead: out of the round, or awake again in the safe room
          p.revT = 0; p.mode = ''; if (this.phase === 'hunt') { p.st = 'out'; this.ev({ e: 'out', id: p.id }); } else { p.st = 'up'; this.spawnAt(p, this.pick(M.SPAWNS)); this.ev({ e: 'woke', id: p.id }); }
        }
      }
      return;
    }
    if (p.st !== 'up') return;
    if (p.hp < RULES.punches && this.time0 - p.hurtT > 25) { p.hp = RULES.punches; }
    if (p.bot && this.knock(p, dt)) return;
    if (p.bot) this.botMiner(p, dt);
    if (!p.bot) this.weigh(p);
    if (!p.bot && this.phase === 'roam') this.carryLoot(p);
  }
  /** Computer players who have been hit slide along the floor for a moment, and do nothing while they lie there or are held. */
  knock(p, dt) {
    if (p.kv) { const s = { x: p.x + p.kv[0] * dt * 0.62, y: 0.7, z: p.z + p.kv[1] * dt * 0.62 }; M.collide(s, 0.35); if (M.ceilAt(M.toI(s.x), M.toJ(s.z)) > M.VENT && Math.hypot(s.x - p.x, s.z - p.z) < 0.6) { p.x = s.x; p.z = s.z; } p.kv = p.kv.map(v => v * Math.exp(-3.2 * dt)); if (Math.hypot(...p.kv) < 0.4) p.kv = null; }
    return p.stunT > 0 && this.time0 - (p.hurtT ?? -9) < 1.5 || !!this.heldBy(p);
  }
  catchable(q) { return q.st === 'up' && !((this.phase === 'hunt' || q.dummy) && this.heldBy(q)) && !q.hidden && !q.mods.has('god') && !this.roomMods.has('safeall') && !M.isSafe(q.x, q.z, q.y); }
  grab(mo, q) {
    if (this.phase === 'hunt' && mo.bot) {      // first a blow that sends them flying, the next time it takes hold
      const quick = this.mode === 'infect'; if (!quick && (q.hp ?? RULES.punches) >= RULES.punches && this.rand() < 0.4) { const d = flat(mo, q) || 1; mo.cdGrab = 1.3; return this.punch(mo, q, [r2((q.x - mo.x) / d * 6.5), 3, r2((q.z - mo.z) / d * 6.5)]); }
      this.seize(mo, q); Object.assign(mo.hold, { g: this.pick([4, 4, 6, 9, 15]), step: 0, next: this.time0 + (quick ? 0.7 : 1.2) }); return;
    }
    if (q.dummy) { mo.cdGrab = 0.6; q.st = 'down'; q.torn = false; q.downT = 5; q.stunT = q.slowT = 0; q.path = q.goal = null; return this.ev({ e: 'caught', id: q.id, by: mo.id, dummy: 1 }); }
    mo.cdGrab = 0.9; if (this.using(mo, 'vanish')) mo.powerT = 0; q.stunT = q.slowT = 0; q.st = 'down'; q.torn = false; q.downT = this.mode === 'infect' && this.phase === 'hunt' ? 2.5 : RULES.downTime; q.by = mo.id; q.revT = 0;
    this.dropLoot(q); q.ore = 0; this.pay(mo, 35);
    this.ev({ e: 'caught', id: q.id, by: mo.id });
  }
  /** Infection: whoever is caught gets up again as one of the monsters. */
  turn(p) {
    for (const mo of this.monsters) if (mo.hold && mo.hold.q === p.id) mo.hold = null;
    const by = this.players.get(p.by); Object.assign(p, { role: 'monster', st: 'up', downT: 0, torn: false, bits: 0, turned: true, kind: p.bot ? (by && !by.still ? by.kind : 'hush') : this.allowed(p, p.kind), cdGrab: 1.5, cdShriek: 10, cdPower: 8, cdShift: 0, powerT: 0, stunT: 0, slowT: 0, mask: null, path: null, mode: '', goal: null, okx: p.x, okz: p.z });
    if (!p.bot) this.send(p.id, { t: 'fix', p: [p.x, Math.max(p.y, 1), p.z] }); p.y = Math.max(p.y, 1); this.ev({ e: 'turned', id: p.id }); this.roster();
  }
  tickMonster(mo, dt) {
    mo.cdShriek -= dt; mo.cdGrab -= dt; mo.cdShift = (mo.cdShift || 0) - dt; mo.stunT = Math.max(0, mo.stunT - dt); mo.cdPower = Math.max(0, (mo.cdPower || 0) - dt); mo.powerT = Math.max(0, (mo.powerT || 0) - dt);
    if (this.held(mo) || mo.stunT > 0 || this.roomMods.has('freeze')) return;
    if (mo.bot && mo.hold) return this.botHold(mo);
    if (mo.still) return this.botStill(mo, dt);
    if (mo.bot) return this.botMonster(mo, dt);
    if (mo.cdGrab > 0 || mo.mask || !mo.old3) return;            // from 2.1 on a monster has to take hold itself, see onHold. Older copies cannot, so for them a touch still counts
    for (const q of this.preyOf(mo)) {
      if (!this.catchable(q)) continue;
      const touch = h => Math.hypot(h[0] - q.x, h[1] - (q.y - 0.15), h[2] - q.z) < 0.6 * monster(mo.kind).reach;
      if ((touch(mo.l) || touch(mo.r) || dist(mo, q) < 1) && M.los(mo.x, Math.min(mo.y, 1.4), mo.z, q.x, Math.min(q.y, 1.4), q.z)) { this.grab(mo, q); break; }
    }
  }

  // ---------- bots
  /** Whether a bot has been trying to get somewhere for four seconds without getting anywhere. */
  stuck(p, dt) { if (p.wasX !== undefined && Math.hypot(p.x - p.wasX, p.z - p.wasZ) < 0.7) { if ((p.stay = (p.stay || 0) + dt) > 4) { p.stay = 0; return true; } } else { p.wasX = p.x; p.wasZ = p.z; p.stay = 0; } return false; }
  /** Walks toward (x, z) along the grid. Returns true on arrival. */
  walk(p, x, z, speed, dt, tall) {
    p.rePath = (p.rePath || 0) - dt;
    if (!p.path || p.rePath <= 0 || p.gx !== x || p.gz !== z) {
      const jumped = p.gx === undefined || Math.hypot(p.gx - x, p.gz - z) > 0.8;
      if (!p.path || p.rePath <= 0 || jumped) {
        p.path = M.path(p.x, p.z, x, z, tall); p.gx = x; p.gz = z; p.rePath = 0.7 + this.rand() * 0.5;
        if (p.path && p.path.length > 1) {      // skip the first cell when already past it
          const [a, b] = p.path, d = c => Math.hypot(M.cellX(c % M.W) - p.x, M.cellZ((c / M.W) | 0) - p.z);
          if (d(a) < 0.3 || (d(b) < M.CELL * 1.05 && M.clear(p.x, p.z, M.cellX(b % M.W), M.cellZ((b / M.W) | 0)))) p.path.shift();
        }
      }
    }
    if (!p.path) return true;
    let c = p.path[0], tx, tz;
    if (c === undefined) { if (!M.clear(p.x, p.z, x, z)) return true; tx = x; tz = z; } else { tx = M.cellX(c % M.W); tz = M.cellZ((c / M.W) | 0); }
    const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz), s = speed * dt;
    if (d <= s + 0.05) { p.path.shift(); if (!p.path.length) return true; }
    if (d > 0.01) {
      const k = Math.min(1, s / d); p.x += dx * k; p.z += dz * k;
      const want = Math.atan2(-dx, -dz); let a = want - p.yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); p.yaw += a * Math.min(1, dt * 8);
    }
    return false;
  }
  botMiner(p, dt) {
    if (p.stunT > 0) return; if (p.slowT > 0) dt *= 0.5;
    p.y = 0.85; p.noise = 0; p.f = 1;
    const hunt = this.phase === 'hunt', roads = this.ground.patrol;
    let mo = null, d = 99;                      // the nearest monster it can actually see
    for (const m of this.monsters) { if (m.mask || this.using(m, 'vanish')) continue; const q = flat(p, m); if (q < 14 && q < d && m.stunT <= 0 && M.los(p.x, 1, p.z, m.x, 1.2, m.z)) { mo = m; d = q; } }
    const safe = M.isSafe(p.x, p.z, p.y);
    if (mo && !safe) { p.fear = 3; p.scary = mo; } else p.fear = Math.max(0, (p.fear || 0) - dt * (safe ? 2 : 1));
    let speed = 2.9;
    if (p.fear > 0 && p.scary && !safe) {
      speed = hunt ? 4.6 : 4.2; p.f = 0; p.idle = 0; p.noise = 0.5; const s = p.scary;
      if (!p.goal || p.mode !== 'run' || flat(p, p.goal) < 1 || (p.reGoal -= dt) < 0) {
        p.mode = 'run'; p.reGoal = 2.5; let best = -1e9;
        for (const [i, j, bonus] of hunt ? roads : [...roads, [12, 10, 14]]) {        // the safe room if it can get there, otherwise just away
          const g = { x: M.cellX(i), z: M.cellZ(j) }, way = M.path(p.x, p.z, g.x, g.z, hunt);
          if (!way) continue;
          const c = way[Math.min(2, way.length - 1)], score = (bonus || 0) - way.length * 0.35 + Math.min(flat(g, s), 25) * 0.6 + 3 * Math.hypot(M.cellX(c % M.W) - s.x, M.cellZ((c / M.W) | 0) - s.z) + this.rand() * 3;
          if (score > best) { best = score; p.goal = g; }
        }
      }
    } else {
      const hurt = this.miners.find(q => q.st === 'down' && q !== p && flat(q, p) < 16 && !this.monsters.some(m => m.stunT <= 0 && flat(q, m) < 6));
      if (hurt) { p.mode = 'help'; p.goal = hurt; p.idle = 0; }
      else if (p.mode !== 'roam' || !p.goal || flat(p, p.goal) < 1.6) { p.mode = 'roam'; const left = this.back ? this.sw.filter(s => !s.on) : [], w = this.back ? (this.exitOpen ? M.BACK.exits[this.exitAt] : left.length && this.rand() < 0.22 ? M.BACK.switches[this.pick(left).i] : null) : null, [i, j] = w ? [w.i, w.j] : !hunt && this.rand() < 0.2 ? [12, 10] : this.pick(roads); p.goal = { x: M.cellX(i), z: M.cellZ(j) }; if (w) { p.goal.x += (w.x - p.goal.x) * 0.5; p.goal.z += (w.z - p.goal.z) * 0.5; } }
    }
    if (this.stuck(p, p.idle > 0 || (p.mode === 'help' && p.goal && flat(p, p.goal) < 1.6) ? 0 : dt)) { p.goal = p.path = null; p.mode = ''; }
    if (p.idle > 0) { p.idle -= dt; p.yaw += Math.sin(this.time * 2 + p.id) * dt * 1.5; }     // stop and look around
    else if (p.goal && !(p.mode === 'help' && flat(p, p.goal) < 1) && this.walk(p, p.goal.x, p.goal.z, speed, dt, hunt) && p.mode !== 'help') { p.goal = null; p.mode = ''; p.idle = 1 + this.rand() * 3; }
    this.restHands(p);
  }
  step(p, x, z, speed, dt) {
    const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
    if (d > 0.05) { const k = Math.min(1, speed * dt / d); p.x += dx * k; p.z += dz * k; p.yaw = Math.atan2(-dx, -dz); }
    return d < 0.3;
  }
  /** The Patient: moves only while nobody is looking at it. */
  botStill(mo, dt) {
    const up = this.miners.filter(q => q.st === 'up');
    const seen = up.some(q => {
      const dx = mo.x - q.x, dz = mo.z - q.z, d = Math.hypot(dx, dz) || 1;
      return d < 17 && (-Math.sin(q.yaw) * dx - Math.cos(q.yaw) * dz) / d > 0.5 && M.los(q.x, Math.min(q.y, 1.4), q.z, mo.x, 1.4, mo.z);
    });
    mo.mode = seen ? 'seen' : 'creep';
    if (seen || mo.cdGrab > 0) return;
    const prey = up.filter(q => this.catchable(q)).sort((a, b) => flat(a, mo) - flat(b, mo))[0], d = prey ? flat(prey, mo) : 99;
    if (d < 22) mo.goal = { x: prey.x, z: prey.z };
    else if (!mo.goal || flat(mo, mo.goal) < 1.4) { const [i, j] = this.pick(this.ground.patrol); mo.goal = { x: M.cellX(i), z: M.cellZ(j) }; }
    const speed = d < 22 ? 3.5 : 1.8;
    if (d < 4 && M.clear(mo.x, mo.z, prey.x, prey.z)) this.step(mo, prey.x, prey.z, speed, dt); else if (this.walk(mo, mo.goal.x, mo.goal.z, speed, dt, true)) mo.goal = null;
    this.keepOut(mo); mo.y = 1.6; this.restHands(mo);
    if (prey && d < 1.1 && Math.abs(prey.y - 1) < 1.2 && M.los(mo.x, 1, mo.z, prey.x, 1, prey.z)) this.grab(mo, prey);
  }
  /** Monsters stop dead at the safe room's doors. */
  keepOut(mo) { if (M.isSafe(mo.x, mo.z)) { mo.x = mo.okx; mo.z = mo.okz; mo.path = null; mo.goal = null; } else { mo.okx = mo.x; mo.okz = mo.z; } }
  /** Two are after this one already: a third looks for somebody else, unless they are right in front of it. */
  crowded(q, mo) { return flat(q, mo) > 5 && this.roamers.filter(r => r !== mo && r.mode === 'chase' && r.prey === q.id).length >= 2; }
  botMonster(mo, dt) {
    // The more loot people are carrying, the harder it hunts. A round is always a hard hunt.
    const wild = this.phase !== 'hunt', heat = this.phase === 'hunt' ? 0 : Math.min(1, 0.35 + 0.22 * Math.max(0, ...this.miners.map(q => q.bag || 0)));
    // Senses: sight in front (lit lamps carry further), and noise all around.
    let prey = null, pd = 1e9;
    for (const q of this.miners) {
      if (!this.catchable(q) || wild && this.crowded(q, mo)) continue;
      const d = flat(q, mo), lit = q.f & 1, dx = q.x - mo.x, dz = q.z - mo.z;
      const facing = (-Math.sin(mo.yaw) * dx - Math.cos(mo.yaw) * dz) / (d || 1);
      const range = wild ? (lit ? 21 : 9.5) : lit ? 12.5 : 7;
      const sees = d < range && (facing > 0.15 || d < 3) && M.los(mo.x, 1.4, mo.z, q.x, Math.min(q.y, 1.4), q.z);
      const hears = q.noise > 0.3 && d < (wild ? 18 : 12) * q.noise;
      if ((sees || hears) && d < pd) { pd = d; prey = q; }
      q.noise = Math.max(0, (q.noise || 0) - dt * 2);
    }
    if (prey) {
      if (mo.mode !== 'chase' && mo.cdShriek <= 0) this.shriek(mo);
      mo.mode = 'chase'; mo.prey = prey.id; mo.lose = wild ? 6.5 : 4; mo.goal = { x: prey.x, z: prey.z };
    } else if (mo.mode === 'chase') {
      mo.lose -= dt;
      const q = this.players.get(mo.prey);
      if (mo.lose > 4 && q && this.catchable(q)) mo.goal = { x: q.x, z: q.z };   // a moment of instinct
      if (q && M.isSafe(q.x, q.z, q.y) && mo.wait === undefined) mo.wait = 2 + this.rand() * 3;     // it lingers by the door for a moment
      if (q && mo.wait !== undefined && (mo.wait -= dt) > 0) { mo.yaw = Math.atan2(mo.x - q.x, mo.z - q.z); return; }
      if (mo.lose <= 0 || mo.wait !== undefined || !q || !this.catchable(q)) { mo.mode = 'hunt'; mo.wait = undefined; const far = this.ground.patrol.map(([i, j]) => ({ x: M.cellX(i), z: M.cellZ(j) })).filter(s => flat(s, mo) > 14); mo.goal = this.pick(far); }
    }
    if (this.stuck(mo, mo.cdGrab > 0 || mo.wait !== undefined ? 0 : dt)) { mo.goal = mo.path = null; mo.mode = 'hunt'; }
    if (!mo.goal || (mo.mode !== 'chase' && flat(mo, mo.goal) < 1.2)) {
      const up = this.miners.filter(q => this.catchable(q));
      const near = up.length && this.rand() < 0.35 + heat * 0.35 ? this.pick(up) : null;
      const spots = this.ground.patrol.map(([i, j]) => ({ x: M.cellX(i), z: M.cellZ(j) })).filter(s => flat(s, mo) > 4 && !(wild && this.roamers.some(r => r !== mo && r.goal && flat(r.goal, s) < 11)));      // they spread out over the base
      mo.goal = near && spots.length > 1 ? spots.sort((a, b) => flat(a, near) - flat(b, near))[Math.floor(this.rand() * 2)] : this.rand() < 0.2 && spots.length > 3 ? spots.sort((a, b) => a.x * a.x + a.z * a.z - b.x * b.x - b.z * b.z)[Math.floor(this.rand() * 4)] : this.pick(spots) || M.MONSTER_SPAWNS[0];
      mo.mode = 'hunt';
    }
    const speed = (mo.mode === 'chase' ? 4.3 + heat * 1 : 2.7 + heat * 1) * monster(mo.kind).speed * (this.using(mo, 'charge') ? 1.6 : 1);
    const q = mo.mode === 'chase' && this.players.get(mo.prey), d = q ? flat(q, mo) : 99;
    let ty = 1.9;
    if (q && !(mo.cdPower > 0) && mo.cdGrab <= 0 && this.time > 6) { const w = monster(mo.kind).power.id; if (w === 'vanish' ? d > 5 && d < 14 : w === 'charge' ? d > 4 && d < 12 : w === 'wail' ? d < 10 : w === 'stomp' ? d < 5.5 : w === 'dark' ? d < 13 : w === 'call' ? d > 5 && d < 13 : w === 'web' ? d > 3 && d < 11 : w === 'burrow' && d > 7) this.power(mo); }
    if (mo.cdGrab > 0) { /* a beat to gloat, so a catch is never two at once */ }
    else if (q && d < 4 && !M.isSafe(q.x, q.z, q.y) && M.clear(mo.x, mo.z, q.x, q.z) && M.ceilAt(M.toI(q.x), M.toJ(q.z)) > M.VENT) {
      const px = mo.x, pz = mo.z;
      this.step(mo, q.x, q.z, speed, dt);
      const s = { x: mo.x, y: 0.7, z: mo.z }; M.collide(s, 0.45); 
      mo.x = s.x; mo.z = s.z; mo.path = null;
      if (Math.hypot(mo.x - px, mo.z - pz) < speed * dt * 0.2 && d > 1.2) this.walk(mo, q.x, q.z, speed, dt, true);
      ty = Math.max(1.9, Math.min(q.y + 0.5, 7));                                // it can climb too
    } else if (this.walk(mo, mo.goal.x, mo.goal.z, speed, dt, true) && mo.mode !== 'chase') mo.goal = null;
    this.keepOut(mo);
    mo.y += (ty - mo.y) * Math.min(1, dt * 2.2);
    this.restHands(mo);
    if (mo.cdGrab <= 0) for (const v of this.miners) {
      if (this.catchable(v) && flat(v, mo) < 1.25 && Math.abs(v.y + 0.4 - mo.y) < 1.3 && M.los(mo.x, 1, mo.z, v.x, 1, v.z)) { this.grab(mo, v); break; }
    }
  }

  // ---------- what clients see
  snapshot() {
    return {
      t: 'snap', ph: this.phase, ck: Math.ceil(this.flood ? Math.min(RULES.floodLong, this.levelT) : this.phase === 'hunt' ? this.long - this.time : this.phase === 'over' ? this.clock : this.callT), tm: r2(this.time),
      n: this.miners.filter(p => !p.hidden && (p.st === 'up' || p.st === 'down')).length, or: this.ores.map(o => o.hp).join(''), dr: this.doorsOpen ? 1 : 0, mp: this.arena, sh: this.shift ? 1 : 0, vt: this.tally(), w: this.winner,
      fl: this.arena === 'flood' && this.pads ? [this.level, this.levelT > RULES.floodLong ? 1 : 0, r2(this.thing.x), r2(this.thing.z), r2(this.thing.yaw), this.pads.map(q => String.fromCharCode(48 + Math.round(Math.max(0, q.y) * 20))).join('')] : undefined,
      ps: [...this.players.values()].map(p => [p.id, p.role === 'monster' ? 1 : 0, p.st, r2(p.x), r2(p.y), r2(p.z), r2(p.yaw), r2(p.pitch),
        p.bot ? 0 : p.l.map(r2), p.bot ? 0 : p.r.map(r2), p.f, p.slowT > 0 ? 1 : 0, r2(p.powerT || 0), r2(p.st === 'down' ? p.downT : p.stunT), Math.max(0, r2(p.cdShriek)), Math.max(0, r2(p.cdPower || 0)), p.mode === 'chase' ? 1 : p.mode === 'seen' ? 2 : 0, p.bag, p.mask ? 1 : 0, Math.max(0, r2(p.cdShift || 0)), p.ore || 0, p.hold ? p.hold.q * 4 + p.hold.m : 0, p.hold ? p.hold.g : 0]),
      bk: this.arena === 'backrooms' && this.mode === 'back' && this.sw ? [this.sw.map(s => s.i), this.sw.map(s => (s.on ? 1 : 0)).join(''), this.exitOpen ? 1 : 0, this.exitAt] : undefined,
    };
  }
}
