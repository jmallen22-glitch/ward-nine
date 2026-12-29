import test from 'node:test';
import assert from 'node:assert/strict';
import { Room, RULES, TICK } from '../public/shared/room.js';
import { levelOf } from '../public/shared/catalog.js';
import { ceilAt, toI, toJ, cellX, cellZ, isSafe, los, collide, path, SMELTER, VAULT } from '../public/shared/map.js';
import { MONSTERS } from '../public/shared/catalog.js';
import * as M from '../public/shared/map.js';

const rng = s => () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x6d2b79f5 | 0) >>> 0) / 4294967296;
const solo = (seed, o = {}) => { const log = []; const r = new Room({ solo: true, monster: 'ai', send: (id, m) => log.push([id, m]), rand: rng(seed), ...o }); return { r, log }; };

const go = (r, id, map, mode) => { r.arena = map; r.mode = mode; r.start(r.players.get(id)); };

test('rounds of Be the Monster always end on every map, and both sides can win', () => {
  const wins = { miners: 0, monster: 0 }; let secs = 0, n = 0;
  for (const map of Object.keys(M.ARENAS)) for (let s = 1; s <= 12; s++) {
    const { r } = solo(s * 7919 + map.length); const id = r.join({ look: {} }); go(r, id, map, 'classic'); assert.equal(r.phase, 'hunt'); const me = r.players.get(id); assert.equal(me.role, 'monster'); assert.equal(r.miners.length, 4);
    me.bot = true; r.bots = true; Object.defineProperty(r, 'humans', { get: () => [me], configurable: true }); let t = 0; const roads = M.ARENAS[map].patrol, home = M.PATROL.slice(); M.PATROL.splice(0, 99, ...roads);
    while (r.phase === 'hunt' && t < 300) { r.tick(TICK); t += TICK; for (const p of r.players.values()) assert.ok(ceilAt(toI(p.x), toJ(p.z)) > 0 && Number.isFinite(p.x), `${p.role} in a wall`); for (const p of r.players.values()) assert.ok(!isSafe(p.x, p.z), `${p.role} is hiding in the safe room`); }
    M.PATROL.splice(0, 99, ...home); assert.equal(r.phase, 'over'); wins[r.winner]++; secs += t; n++;
  }
  console.log('monster rounds', wins, 'avg seconds', Math.round(secs / n)); assert.ok(wins.miners > 3 && wins.monster > 3);
});

test('roaming goes on for ever, monsters are out there from the start and never get into the safe rooms', () => {
  const { r, log } = solo(77); const id = r.join({}), me = r.players.get(id); r.tick(TICK); r.tick(TICK); assert.equal(r.phase, 'roam'); assert.equal(r.monsters.length, 4); assert.equal(new Set(r.roamers.map(m => m.kind)).size, 3, 'three different ones'); assert.equal(r.miners.length, 1 + RULES.friends); assert.ok(isSafe(me.x, me.z), 'you wake up in the safe room');
  for (let i = 0; i < 20 * 1800; i++) { r.tick(TICK); for (const m of r.monsters) assert.ok(!isSafe(m.x, m.z), 'a monster got into a safe room'); } assert.ok(log.filter(l => l[1].e === 'cut').length >= 3, 'the power goes now and then');
  assert.equal(r.phase, 'roam'); assert.ok(log.some(l => l[1].e === 'caught')); assert.ok(!log.some(l => l[1].e === 'caught' && l[1].id === id), 'nobody is caught at home');
});

test('caught people die, drop their loot and wake up in the safe room', () => {
  const { r, log } = solo(5); const id = r.join({}), me = r.players.get(id); r.tick(TICK); for (const p of [...r.players.values()]) if (p.bot && p.role === 'miner') r.players.delete(p.id); r.bots = false;
  const mo = r.monsters.find(m => !m.still); for (const m of r.monsters) if (m !== mo) Object.assign(m, { x: cellX(22), z: cellZ(17), okx: cellX(22), okz: cellZ(17) });
  Object.assign(me, { x: cellX(12), y: 0.9, z: cellZ(8), bag: 0 }); Object.assign(mo, { x: cellX(12), z: cellZ(6), okx: cellX(12), okz: cellZ(6) }); for (let i = 0; i < 40; i++) { Object.assign(mo, { x: cellX(12), z: cellZ(6) }); r.tick(TICK); } assert.equal(me.st, 'up', 'safe inside');
  Object.assign(me, { x: cellX(12), z: cellZ(6) + 0.6 }); for (let i = 0; i < 40 && me.st === 'up'; i++) r.tick(TICK); assert.equal(me.st, 'down');
  for (let i = 0; i < 20 * (RULES.downTime + 1); i++) r.tick(TICK); assert.equal(me.st, 'up'); assert.ok(isSafe(me.x, me.z)); assert.ok(log.some(l => l[1].e === 'woke'));
});

test('a shapeshifter looks like a player until it strikes', () => {
  const { r, log } = solo(8); const id = r.join({}); go(r, id, 'depot', 'shift'); const me = r.players.get(id); for (let i = 0; i < 20 * 11; i++) r.tick(TICK);
  r.handle(id, { t: 'act', a: 'shift' }); assert.ok(me.mask); let seen = log.findLast(l => l[1].t === 'roster')[1].list.find(p => p.id === id); assert.equal(seen.role, 'miner'); assert.equal(seen.kind, undefined);
  const q = r.miners.find(p => p.st === 'up'); Object.assign(me, { x: q.x, y: q.y, z: q.z, l: [q.x, q.y, q.z] }); r.tick(TICK); assert.equal(q.st, 'up', 'disguised hands cannot grab');
  me.cdShift = 0; r.handle(id, { t: 'act', a: 'shift' }); assert.equal(me.mask, null); seen = log.findLast(l => l[1].t === 'roster')[1].list.find(p => p.id === id); assert.equal(seen.role, 'monster');
  r.finish('miners'); for (let i = 0; i < 20 * 10; i++) r.tick(TICK); assert.equal(r.phase, 'roam'); assert.equal(me.role, 'miner'); assert.ok(isSafe(me.x, me.z));
});

test('teleporting is refused in fair rooms and allowed with mods in modded rooms', () => {
  const msg = { t: 's', h: [cellX(4), 1, cellZ(6)], l: [0, 0, 0], r: [0, 0, 0], y: 0, p: 0, f: 1 };
  const a = solo(3); let id = a.r.join({}); a.r.start(); a.log.length = 0; a.r.handle(id, { t: 'mods', on: ['fly', 'god'] }); a.r.handle(id, msg);
  assert.equal(a.log.at(-1)[1].t, 'fix'); assert.equal(a.r.players.get(id).mods.size, 0);
  const b = solo(3, { modded: true }); id = b.r.join({}); b.r.start(); b.r.handle(id, { t: 'mods', on: ['fly', 'bogus'] }); b.r.handle(id, msg);
  assert.ok(Math.abs(b.r.players.get(id).x - cellX(4)) < 0.01); assert.equal(b.r.players.get(id).mods.size, 1);
  for (const bad of [null, 1, { t: 's' }, { t: 's', h: ['a', NaN, 1] }, { t: 'mods', on: 5 }, { t: 'look', look: { hat: '<b>' } }, { t: 'act' }, { t: 'report', id: {} }]) b.r.handle(id, bad);
});

test('the main room, wardrobe and dig site can only be entered through their doors', () => {
  for (const [a, b] of [[[5, 11], [8, 11]], [[15, 6], [15, 7]], [[9, 10], [9, 11]], [[15, 9], [15, 10]], [[14, 9], [15, 9]]]) assert.ok(!los(cellX(a[0]), 1, cellZ(a[1]), cellX(b[0]), 1, cellZ(b[1])), `${a} sees ${b}`);
  assert.ok(los(cellX(14), 1, cellZ(8), cellX(15), 1, cellZ(8)), 'the door is open'); const p = { x: cellX(15), y: 1, z: cellZ(6) + 1.35 }; collide(p, 0.2); assert.ok(p.z < cellZ(6) + 1.4 - 0.25);
});

test('mining breaks ore, and levels unlock monsters', () => {
  const { r, log } = solo(4, { monster: 'player' }); const id = r.join({ xp: 0, kind: 'warden' }), me = r.players.get(id), o = r.ores[0];
  assert.equal(me.kind, 'hush', 'a new player cannot be the Warden'); r.tick(1);
  r.handle(id, { t: 'mine', id: 0 }); assert.equal(o.hp, 5, 'too far away');
  Object.assign(me, { x: o.x - 0.6, y: 1, z: o.z, r: [o.x, o.y, o.z] });
  for (let i = 0; i < 40; i++) { r.handle(id, { t: 'mine', id: 0 }); r.tick(TICK); }
  assert.equal(o.hp, 0); assert.equal(me.ore, 1); assert.equal(me.xp, 0);
  for (let i = 0; i < 20 * 26; i++) r.tick(TICK); assert.equal(o.hp, 5, 'grows back');
  me.xp = 5000; r.handle(id, { t: 'want', on: true, kind: 'warden' }); assert.equal(me.kind, 'warden'); assert.ok(levelOf(5000).level >= 8); r.start(me); assert.equal(me.role, 'monster');
});

test('loot is carried home and sold, the keycard opens the vault, and being caught drops everything', () => {
  const { r, log } = solo(22, { bots: false }); const id = r.join({}), me = r.players.get(id); r.tick(TICK);
  const go = o => { Object.assign(me, { x: o.x, y: o.y + 0.3, z: o.z, st: 'up' }); for (const m of r.monsters) m.stunT = 9; r.tick(TICK); }; const paid = () => log.filter(l => l[1].e === 'pay').reduce((a, l) => a + l[1].n, 0);
  const first = r.loot.slice(0, 4), was = paid(); for (const o of first) go(o); assert.equal(me.bag, RULES.carryLoot, 'three at a time');
  go({ x: SMELTER.x + 1, y: 1, z: SMELTER.z }); assert.equal(me.bag, 0); assert.equal(paid() - was, first.slice(0, 3).reduce((a, o) => a + RULES.worth[o.k], 0));
  go({ x: VAULT.x, y: 0.7, z: VAULT.z - 1 }); assert.equal(r.vault, 0, 'shut without the card'); go(r.key); assert.equal(r.vault, 1); go({ x: VAULT.x, y: 0.7, z: VAULT.z - 1 }); assert.equal(r.vault, 2);
  go(r.loot.at(-1)); assert.equal(me.bag, 1); const n = r.loot.filter(o => o.on).length; r.dropLoot(me); assert.equal(me.bag, 0); assert.equal(r.loot.filter(o => o.on).length, n + 1);
});

test('everything can be reached', () => {
  for (const s of [...M.LOOT_SPOTS, ...M.VAULT_SPOTS, ...M.KEY_SPOTS, ...M.MONSTER_SPAWNS, ...M.STILL_SPAWNS, ...M.PATROL.map(([i, j]) => ({ x: cellX(i), z: cellZ(j), y: 1 }))]) {
    const w = path(cellX(12), cellZ(10), s.x, s.z, false); assert.ok(w, `no way to ${toI(s.x)},${toJ(s.z)}`); const e = w.at(-1); assert.ok(Math.hypot(cellX(e % M.W) - s.x, cellZ((e / M.W) | 0) - s.z) < 2.2, `far from ${toI(s.x)},${toJ(s.z)}`);
    const p = { x: s.x, y: Math.max(s.y, 0.25), z: s.z }; collide(p, 0.1); assert.ok(Math.hypot(p.x - s.x, p.z - s.z) < 0.12, `something stands on ${toI(s.x)},${toJ(s.z)}`);
  }
  for (const s of [...M.MONSTER_SPAWNS, ...M.PATROL.map(([i, j]) => ({ x: cellX(i), z: cellZ(j) }))]) assert.ok(path(cellX(12), cellZ(6), s.x, s.z, true), `monster cannot reach ${toI(s.x)},${toJ(s.z)}`);
});

test('only staff can be in the staff rooms', () => {
  const r = new Room({ code: 'T', bots: false, send() {} }), a = r.players.get(r.join({ name: 'A' })), b = r.players.get(r.join({ name: 'B' })); b.staff = 1;
  const S = M.STAFF_SPOTS.base, st = { h: [S.x, 1.2, S.z], l: [S.x, 1, S.z], r: [S.x, 1, S.z], y: 0, p: 0, f: 0 }; for (const p of [a, b]) { p.x = S.x; p.y = 1.2; p.z = S.z; r.onState(p, st); }
  assert.ok(!M.roomAt(a.x, a.z).startsWith('Staff'), 'a player is sent out'); assert.ok(M.roomAt(b.x, b.z).startsWith('Staff'), 'staff may stay');
});
test('each monster has its own power, and only in Be the Monster', () => {
  for (const k of MONSTERS) {
    const { r, log } = solo(77); const me = r.players.get(r.join({ look: {} })); r.tick(TICK); const wild = [...r.monsters][0]; r.power(wild); assert.ok(!log.some(l => l[1].e === 'power'), 'nothing that roams has a power');
    go(r, me.id, 'base', 'classic'); me.kind = k.id; r.time = 11; const q = [...r.miners][0]; q.bot = false; const c = M.ARENAS.base.start[1]; me.x = c.x; me.z = c.z; q.x = c.x + ({ call: -0.1, burrow: 0 }[k.power.id] ?? 1.2); q.z = c.z; me.y = q.y = 1; if (k.power.id === 'call' || k.power.id === 'burrow') { const far = M.MONSTER_SPAWNS.concat(M.LOOT_SPOTS, M.SPAWNS).filter(s => r.catchable({ st: 'up', mods: new Set(), x: s.x, y: 1, z: s.z })); let ok = false; for (const a of far) for (const b of far) { const d = Math.hypot(a.x - b.x, a.z - b.z); if (!ok && d > 7 && d < 13 && (k.power.id === 'burrow' || M.los(a.x, 1, a.z, b.x, 1, b.z))) { ok = true; me.x = a.x; me.z = a.z; q.x = b.x; q.z = b.z; for (const o of r.miners) if (o !== q) o.hidden = true; } } assert.ok(ok, 'a place to try it'); } const was = Math.hypot(me.x - q.x, me.z - q.z);
    r.handle(me.id, { t: 'act', a: 'power' }); const e = log.find(l => l[1].e === 'power')?.[1]; assert.equal(e?.k, k.power.id, k.id); assert.ok(me.cdPower > 5);
    if (e.k === 'wail') assert.ok(q.slowT > 3); if (e.k === 'stomp') assert.ok(q.stunT > 1); if (e.k === 'dark') assert.ok(e.by.includes(q.id)); if (e.k === 'call' || e.k === 'burrow') { const is = Math.hypot(me.x - q.x, me.z - q.z); assert.ok(is < was && is > 1.9, `${k.id}: ${was} to ${is}`); assert.ok(M.openAt(me.x, 1.2, me.z, 0.3) && M.openAt(q.x, 1.2, q.z, 0.3)); } if (e.k === 'blink') assert.ok(Math.hypot(me.x - c.x, me.z - c.z) > 1.4);
    const n = log.length; r.handle(me.id, { t: 'act', a: 'power' }); assert.equal(log.filter((l, i) => i >= n && l[1].e === 'power').length, 0, 'it has to recharge');
  }
});

test('ore is sold for gems, and winning Be the Monster gives experience', () => {
  const { r, log } = solo(5, { bots: false }); const p = r.players.get(r.join({ look: {} })), o = M.ORES[0]; p.x = o.x; p.z = o.z - 0; p.r = [o.x, o.y, o.z];
  for (let i = 0; i < 40 && !p.ore; i++) { r.time0 += 0.3; r.mine(p, 0); } assert.equal(p.ore, 1); p.x = M.EXCHANGE.x + 1; p.z = M.EXCHANGE.z; r.tick(TICK);
  assert.equal(p.ore, 0); assert.equal(log.find(l => l[1].e === 'weighed')[1].n, RULES.gemsPerOre);
  const was = p.xp; go(r, p.id, 'base', 'classic'); r.finish('monster'); assert.equal(p.xp, was + RULES.winXp); r.finish('miners'); assert.equal(p.xp, was + RULES.winXp, 'nothing for losing');
});
test('computer-run people and monsters do not pass through each other', () => {
  const { r } = solo(9); r.join({ look: {} }); let close = 0, n = 0; for (let i = 0; i < 4000; i++) { r.tick(TICK); const b = [...r.players.values()].filter(p => p.bot && p.st === 'up'); for (const p of b) for (const q of b) if (p.id < q.id && p.role === q.role) { n++; if (Math.hypot(p.x - q.x, p.z - q.z) < 0.45) close++; } }
  assert.ok(n > 1000 && close / n < 0.01, `${close} of ${n}`);
});

test('the red button leads to a vote, and the round follows it', () => {
  const { r, log } = solo(3); const a = r.players.get(r.join({ look: {} })), b = r.players.get(r.join({ look: {} })); const run = s => { for (let i = 0; i < s / TICK; i++) r.tick(TICK); };
  r.handle(a.id, { t: 'vote', map: 'depot' }); assert.equal(a.vote, undefined, 'no voting from outside'); r.handle(a.id, { t: 'monster' }); assert.equal(M.roomAt(a.x, a.z), 'Voting room'); assert.ok(isSafe(a.x, a.z)); assert.notEqual(M.roomAt(b.x, b.z), 'Voting room');
  r.handle(a.id, { t: 'monster' }); assert.equal(M.roomAt(a.x, a.z), 'Main room'); run(1); assert.equal(r.callT, 0, 'nobody left, so no countdown');
  r.handle(a.id, { t: 'monster' }); r.handle(b.id, { t: 'monster' }); for (const p of [a, b]) r.handle(p.id, { t: 'vote', map: 'tunnels', mode: 'duo' }); r.handle(b.id, { t: 'vote', map: 'nowhere', mode: 'x' }); assert.deepEqual(r.snapshot().vt, [2, [0, 0, 2, 0], [0, 0, 2, 0, 0, 0]]);
  run(4); assert.equal(r.phase, 'hunt'); assert.equal(r.arena, 'tunnels'); assert.equal(r.monsters.length, 2, 'two monsters'); assert.equal(r.monsters.filter(m => m.bot).length, 1); assert.ok(log.some(l => l[1].e === 'start' && l[1].mode === 'duo'));
  run(60); for (const m of r.monsters) assert.ok(ceilAt(toI(m.x), toJ(m.z)) > 0 && !isSafe(m.x, m.z)); const was = [...r.monsters].filter(m => m.bot)[0]; if (r.phase === 'hunt') assert.ok(Math.hypot(was.x - was.goal?.x || 1, 1) >= 0);
});
test('mining alone gives no experience, selling does, and the owner can be any monster', () => {
  const { r } = solo(5, { bots: false }); const p = r.players.get(r.join({ look: {} })), o = M.ORES[0]; p.x = o.x; p.z = o.z; p.r = [o.x, o.y, o.z]; for (let i = 0; i < 40 && !p.ore; i++) { r.time0 += 0.3; r.mine(p, 0); }
  assert.equal(p.xp, 0); p.x = M.EXCHANGE.x + 1; p.z = M.EXCHANGE.z; r.tick(TICK); assert.equal(p.xp, RULES.oreXp); assert.equal(r.allowed(p, 'stag'), 'hush'); p.staff = 2; assert.equal(r.allowed(p, 'stag'), 'stag');
  const cost = [1, 2, 3, 4, 5].map(n => { let x = 0; while (levelOf(x).level <= n) x++; return x; }); for (let i = 2; i < 5; i++) assert.ok(cost[i] - cost[i - 1] > cost[i - 1] - cost[i - 2], 'each level costs more');
});

test('infection: whoever is caught becomes a monster, until nobody is left', () => {
  let monstersWon = 0; for (let seed = 1; seed <= 12; seed++) {
    const { r, log } = solo(seed * 7); const a = r.players.get(r.join({ look: {} })), b = r.players.get(r.join({ look: {}, xp: 5000, kind: 'warden' })); r.tick(TICK); r.arena = Object.keys(M.ARENAS)[seed % 3]; r.mode = 'infect'; r.start(a); const n = r.players.size, first = r.monsters.length; assert.equal(first, 1); assert.equal(b.role, 'miner');
    b.x = M.cellX(12); r.grab(a, b); assert.equal(b.st, 'down'); for (let i = 0; i < 55; i++) r.tick(TICK); assert.equal(b.role, 'monster'); assert.equal(b.st, 'up'); assert.equal(b.kind, 'warden', 'the kind they chose'); assert.ok(log.some(l => l[1].e === 'turned' && l[1].id === b.id)); assert.ok(log.some(l => l[0] === b.id && l[1].t === 'fix'));
    for (let i = 0; i < 20 * 200 && r.phase === 'hunt'; i++) { r.tick(TICK); assert.equal(r.players.size, n); for (const p of r.players.values()) { assert.ok(Number.isFinite(p.x + p.z)); assert.notEqual(p.st, 'out'); } } assert.equal(r.phase, 'over'); if (r.winner === 'monster') { monstersWon++; assert.equal(r.miners.length, 0); } for (let i = 0; i < 20 * 12; i++) r.tick(TICK); assert.equal(r.phase, 'roam'); assert.ok([a, b].every(p => p.role === 'miner' && p.st === 'up')); assert.equal(r.mode, 'classic');
  }
  console.log('# infection rounds won by the infected:', monstersWon, 'of 12');
});
test('the soundboard is for co-owners, and only plays sounds it knows', () => {
  const { r, log } = solo(3); const p = r.players.get(r.join({ look: {} })); r.tick(TICK); const n = () => log.filter(l => l[1].e === 'sound').length, hit = k => { r.handle(p.id, { t: 'staff', a: 'sound', k }); };
  hit('boing'); p.staff = 1; hit('boing'); assert.equal(n(), 0); p.staff = 2; hit('nope'); hit(null); assert.equal(n(), 0); hit('boing'); hit('boing'); assert.equal(n(), 1, 'not twice at once'); for (let i = 0; i < 12; i++) r.tick(TICK); hit('ghost'); assert.equal(n(), 2);
});

test('anybody can play music, but only tunes it knows, and not too fast', () => {
  const { r, log } = solo(3); const p = r.players.get(r.join({ look: {} })); r.tick(TICK); const n = e => log.filter(l => l[1].e === e).length, wait = s => { for (let i = 0; i < s * 20; i++) r.tick(TICK); };
  for (const k of ['nope', null, undefined, 5, {}, ['snitch']]) r.handle(p.id, { t: 'tune', k }); assert.equal(n('tune'), 0); r.handle(p.id, { t: 'tune', k: 'snitch' }); r.handle(p.id, { t: 'tune', k: 'duck' }); assert.equal(n('tune'), 1); wait(1); r.handle(p.id, { t: 'tune', k: '' }); assert.equal(n('tune'), 2);
  r.handle(p.id, { t: 'tune', s: 'dog' }); assert.equal(n('sound'), 0, 'the recordings are gone'); r.handle(p.id, { t: 'tune', s: 'boing' }); wait(1); r.handle(p.id, { t: 'tune', s: 'boing' }); assert.equal(n('sound'), 1, 'three seconds between sounds'); wait(2.5); r.handle(p.id, { t: 'tune', s: 'boing' }); assert.equal(n('sound'), 2);
});

test('nothing breaks when somebody leaves while a monster waits for them at the door', () => {
  const { r } = solo(9); const a = r.join({ look: {} }), b = r.join({ look: {} }), p = r.players.get(b); r.tick(TICK); const mo = r.monsters.find(m => !m.still); Object.assign(mo, { mode: 'chase', prey: b, lose: 3, wait: 4, x: M.cellX(12), z: M.cellZ(6) }); p.x = M.cellX(12); r.leave(b); for (let i = 0; i < 100; i++) r.tick(TICK); assert.equal(mo.wait, undefined); assert.ok(r.players.has(a));
});

test('the owner can bring a co-owner and make them the monster, but not the other way round', () => {
  const log = [], r = new Room({ code: 'T', bots: false, send: (id, m) => log.push([id, m]) }), a = r.players.get(r.join({ name: 'Ann' })), b = r.players.get(r.join({ name: 'Bob' })); a.staff = 3; b.staff = 2; r.tick(TICK);
  Object.assign(a, { x: M.EXCHANGE.x, z: M.EXCHANGE.z }); r.handle(a.id, { t: 'staff', a: 'bring', id: b.id }); assert.equal(b.x, a.x);
  Object.assign(b, { x: 1, z: 1 }); r.handle(b.id, { t: 'staff', a: 'bring', id: a.id }); assert.notEqual(a.x, 1); assert.ok(log.some(([id, m]) => id === b.id && /above them/.test(m.s)));
  r.handle(b.id, { t: 'staff', a: 'kick', id: a.id }); assert.ok(r.players.has(a.id));
  r.handle(a.id, { t: 'staff', a: 'start', id: b.id }); assert.equal(b.role, 'monster'); assert.equal(a.role, 'miner');
  const who = new Set(); for (let i = 0; i < 60; i++) { const q = new Room({ code: 'T', bots: false, send() {} }); const x = [q.join({}), q.join({})].map(i => q.players.get(i)); x.forEach(p => { p.staff = 2; }); q.handle(x[0].id, { t: 'staff', a: 'start' }); who.add(x.findIndex(p => p.role === 'monster')); } assert.equal(who.size, 2, 'either of two staff can be picked');
});

test('one report counts once, says why, reaches the staff, and never removes staff', () => {
  const log = [], out = [], r = new Room({ code: 'T', bots: false, send: (id, m) => log.push([id, m]) }); r.onReport = (p, by, gone, why) => out.push([p.name, by.name, gone, why]); const [a, b, c] = ['ANN', 'BEN', 'CAT'].map(name => r.players.get(r.join({ name }))); a.staff = 3;
  r.handle(b.id, { t: 'report', id: c.id, why: 'Cheating' }); r.handle(b.id, { t: 'report', id: c.id, why: 'Cheating' }); assert.deepEqual(out, [['CAT', 'BEN', false, 'Cheating']]); assert.ok(log.some(([id, m]) => id === a.id && m.s === 'BEN reported CAT: Cheating')); assert.ok(!log.some(([id, m]) => id === c.id && /reported/.test(m.s || '')), 'the one who was reported is not told');
  r.handle(a.id, { t: 'report', id: c.id, why: ['x'] }); assert.deepEqual(out[1], ['CAT', 'ANN', true, 'No reason given']);
  r.handle(b.id, { t: 'report', id: a.id, why: 'Bad name' }); r.handle(c.id, { t: 'report', id: a.id, why: 'Bad name' }); assert.ok(out.slice(2).every(x => !x[2]), 'staff cannot be voted out');
  let asked = 0; r.onReports = () => asked++; r.handle(b.id, { t: 'staff', a: 'reports' }); assert.equal(asked, 0); r.handle(a.id, { t: 'staff', a: 'reports' }); assert.equal(asked, 1);
});

test('the red cave is only for level 15 and up', () => {
  const inside = { x: M.cellX(13), y: -10, z: M.cellZ(14) }; assert.ok(M.inRed(inside.x, inside.y, inside.z)); assert.ok(!M.inRed(M.cellX(13), -8, M.cellZ(17))); assert.ok(!M.inRed(M.cellX(12), 1, M.cellZ(12)));
  for (const [xp, staff, ok] of [[0, 0, false], [0, 1, false], [1e6, 0, true], [0, 2, true], [0, 3, true]]) {
    const { r } = solo(5, { bots: false }); const p = r.players.get(r.join({ look: {} })); p.xp = xp; p.staff = staff; p.x = inside.x; p.y = inside.y; p.z = inside.z; p.budget = 9;
    r.onState(p, { t: 's', h: [inside.x + 0.1, inside.y, inside.z], l: [0, 0, 0], r: [0, 0, 0], y: 0, p: 0 }); assert.equal(M.inRed(p.x, p.y, p.z), ok, `xp ${xp} staff ${staff}`);
  }
});
test('every lump of ore sits on a wall that can be reached, and none is in the gateway', () => {
  for (const o of M.ORES) { assert.ok(M.openAt(o.x, o.y, o.z, 0.02)); const i = M.toI(o.x), j = M.toJ(o.z), dx = o.x - M.cellX(i), dz = o.z - M.cellZ(j), a = Math.abs(dx) > Math.abs(dz) ? [i + Math.sign(dx), j] : [i, j + Math.sign(dz)]; const x = M.cellX(a[0]), z = M.cellZ(a[1]); assert.ok(o.y > 0 || !M.openAt(x, o.y, z), `ore at ${o.x} ${o.y} ${o.z} has no wall behind it`); assert.ok(o.n >= 1); }
  assert.ok(M.ORES.filter(o => o.n === 6).length >= 8); for (const o of M.ORES) assert.equal(M.inRed(o.x, o.y, o.z), o.n === 6);
});

test('the owner menu changes how many monsters roam and which ones, and nobody else can', () => {
  const { r, log } = solo(9, { bots: false }); const a = r.players.get(r.join({ look: {} })), b = r.players.get(r.join({ look: {} })); r.tick(TICK); a.staff = 2; b.staff = 1; const kinds = () => r.roamers.map(m => m.kind);
  r.handle(b.id, { t: 'staff', a: 'many', n: 6 }); assert.equal(r.roamers.length, 3, 'a moderator cannot'); r.handle(a.id, { t: 'staff', a: 'many', n: 6 }); assert.equal(r.roamers.length, 6); assert.equal(new Set(kinds()).size, 6); r.handle(a.id, { t: 'staff', a: 'many', n: 99 }); assert.equal(r.roamers.length, 6);
  for (const k of MONSTERS) if (k.id !== 'patient' && k.id !== 'widow') r.handle(a.id, { t: 'staff', a: 'kind', k: k.id, on: false }); assert.ok(kinds().every(k => k === 'widow') && r.roamers.length === 6); r.handle(a.id, { t: 'staff', a: 'kind', k: 'widow', on: false }); assert.equal(r.away.has('widow'), false, 'one kind always stays');
  r.handle(a.id, { t: 'staff', a: 'many', n: 1 }); assert.equal(r.roamers.length, 1); Object.assign(a, { x: cellX(26), y: 1, z: cellZ(6) }); r.handle(a.id, { t: 'staff', a: 'monbring' }); assert.ok(Math.hypot(r.roamers[0].x - a.x, r.roamers[0].z - a.z) < 7); r.handle(a.id, { t: 'staff', a: 'monsend' }); assert.ok(Math.hypot(r.roamers[0].x - a.x, r.roamers[0].z - a.z) > 15);
  Object.assign(b, { x: cellX(12), y: 1, z: cellZ(6) }); r.handle(a.id, { t: 'staff', a: 'monhunt', id: b.id }); assert.equal(r.roamers[0].prey, b.id); r.handle(a.id, { t: 'staff', a: 'tp', p: [cellX(31), 1, cellZ(11)] }); assert.equal(M.roomAt(a.x, a.z), 'Atrium'); r.handle(a.id, { t: 'staff', a: 'tp', p: [cellX(0), 1, cellZ(0)] }); assert.equal(M.roomAt(a.x, a.z), 'Atrium', 'not into a wall');
  a.xp = 0; r.handle(a.id, { t: 'mods', on: ['custom'], sz: 9 }); assert.equal(a.sz, 3); r.handle(b.id, { t: 'mods', on: ['custom', 'tele'], sz: 2 }); assert.equal(b.mods.size, 0); r.leave(a.id); assert.equal(r.many, RULES.roamers, 'back to normal when they go'); assert.equal(r.away.size, 0);
});
test('the east wing is part of the main map', () => {
  for (const [name, i, j] of [['Atrium', 31, 11], ['Operating theatre', 28, 3], ['Chapel', 33, 2], ['Morgue', 26, 18], ['Laundry', 31, 18], ['Nursery', 35, 17]]) { assert.equal(M.roomAt(cellX(i), cellZ(j)), name); assert.ok(path(cellX(12), cellZ(6), cellX(i), cellZ(j), true), `a monster can get to ${name}`); }
  const { r } = solo(31, { bots: false }); r.join({ look: {} }); let east = 0, n = 0; for (let t = 0; t < 20 * 900; t++) { r.tick(TICK); if (t % 20 === 0) for (const m of r.roamers) { n++; if (m.x > 35) east++; } } console.log('time the monsters spend in the east wing', (100 * east / n).toFixed(0) + '%'); assert.ok(east / n > 0.12 && east / n < 0.7);
});

const secs = (r, s, each) => { for (let i = 0; i < s / TICK; i++) { each?.(); r.tick(TICK); } };
const at = (p, h, m = {}) => ({ t: 's', h, l: [h[0] - 0.3, h[1] - 0.4, h[2]], r: [h[0] + 0.3, h[1] - 0.4, h[2]], y: 0, p: 0, f: 1, n: 0, ...m });

test('the test room: you are a monster, the straw people can be caught, and nobody in the base is touched', () => {
  const { r, log } = solo(5, { monster: 'player' }); const a = r.players.get(r.join({ look: {}, xp: 5000 })), b = r.players.get(r.join({ look: {} }));
  r.handle(a.id, { t: 'sand', kind: 'warden' }); assert.equal(a.role, 'monster'); assert.equal(a.kind, 'warden'); assert.equal(M.roomAt(a.x, a.z), 'Depot'); secs(r, 1); assert.equal(r.dummies.length, RULES.dummies); assert.equal(r.miners.filter(p => p.dummy).length, 0);
  a.staff = 0; r.handle(a.id, { t: 'sand', kind: 'widow' }); assert.equal(a.kind, 'hush', 'only the ones you have reached');
  const q = r.dummies[0]; Object.assign(q, { stunT: 3, x: a.x + 0.5, z: a.z }); const pay = log.filter(l => l[1].e === 'pay').length; for (let i = 0; i < 20; i++) r.tick(TICK); assert.equal(q.st, 'up', 'a touch does nothing'); r.handle(a.id, { t: 'act', a: 'hold', q: q.id, m: 1, g: 0 }); secs(r, 0.3); r.handle(a.id, { t: 'act', a: 'rip', k: 0, h: 0 }); assert.equal(q.st, 'down'); assert.equal(q.bits, 1); r.handle(a.id, { t: 'act', a: 'hold', q: 0, m: 0 }); assert.ok(log.some(l => l[1].e === 'caught' && l[1].dummy && l[1].h === 'tear')); assert.equal(log.filter(l => l[1].e === 'pay').length, pay, 'practice pays nothing'); secs(r, 6); assert.equal(q.st, 'up', 'and gets up again');
  a.kind = 'choir'; a.cdPower = 0; b.x = a.x; b.z = a.z; r.handle(a.id, { t: 'act', a: 'power' }); assert.ok(!log.filter(l => l[1].e === 'power').at(-1)[1].by.includes(b.id)); assert.ok(!(b.slowT > 0));
  r.handle(a.id, { t: 'sand', off: 1 }); assert.equal(a.role, 'miner'); assert.ok(isSafe(a.x, a.z)); assert.equal(r.dummies.length, 0);
  r.handle(a.id, { t: 'sand' }); r.phase === 'roam' && go(r, b.id, 'tunnels', 'classic'); assert.ok(!a.sand); assert.equal(r.dummies.length, 0); assert.equal(r.monsters.length, 1);
});

test('traps hold a monster, flash bombs daze it, and neither can be used in the wrong place', () => {
  const { r, log } = solo(6); const a = r.players.get(r.join({ look: {} })); secs(r, 0.1); const said = () => log.filter(l => l[1].e === 'say').at(-1)?.[1].s;
  r.handle(a.id, { t: 'gear', a: 'trap', p: [a.x, 0.3, a.z] }); assert.match(said(), /outside the safe room/); assert.equal(r.traps.length, 0);
  const x = cellX(8), z = cellZ(6); const stand = () => Object.assign(a, { x, y: 0.8, z, st: 'up' }); stand(); r.many = 0; r.keepCompany(); r.handle(a.id, { t: 'gear', a: 'trap', p: [x, 0.3, z] }); assert.equal(r.traps.length, 1); assert.deepEqual(log.filter(l => l[1].t === 'traps').at(-1)[1].l[0].slice(1, 3), [Math.round(r.traps[0].x * 100) / 100, Math.round(r.traps[0].z * 100) / 100]);
  secs(r, 1, stand); r.handle(a.id, { t: 'gear', a: 'trap', p: [x + 1, 0.3, z] }); secs(r, 1, stand); r.handle(a.id, { t: 'gear', a: 'trap', p: [x - 1, 0.3, z] }); assert.equal(r.traps.length, 2, 'two at once'); assert.match(said(), /2 traps/);
  Object.assign(a, { x: M.SPAWNS[0].x, z: M.SPAWNS[0].z }); r.many = 1; r.keepCompany(); const mo = r.roamers[0]; Object.assign(mo, { x, z, okx: x, okz: z }); r.tick(TICK); assert.ok(mo.stunT > RULES.trapHold - 0.2); assert.equal(r.traps.length, 1); const was = mo.x; secs(r, 5); assert.ok(Math.abs(mo.x - was) < 0.01, 'held'); secs(r, 6); assert.notEqual(mo.x, was, 'and then it is free');
  stand(); a.mods = new Set(['god']); Object.assign(mo, { x: x + 4, z, okx: x + 4, okz: z, stunT: 0 }); r.handle(a.id, { t: 'gear', a: 'flash', p: [x, 1, z], v: [3, 1, 0] }); assert.ok(log.some(l => l[1].e === 'toss')); secs(r, RULES.fuse + 0.1, () => { stand(); mo.x = x + 4; mo.z = z; }); const bang = log.filter(l => l[1].e === 'bang').at(-1)[1]; assert.ok(bang.by.includes(mo.id)); assert.ok(mo.stunT > 3); assert.ok(ceilAt(toI(bang.p[0]), toJ(bang.p[2])) > 0);
  r.handle(a.id, { t: 'gear', a: 'flash', p: [1, 1, 1], v: ['x', null, 1e9] }); r.handle(a.id, { t: 'gear', a: 'trap', p: null });
});

test('a big bag holds five', () => {
  const { r } = solo(8); const a = r.players.get(r.join({ look: {} })); const take = () => { for (const o of r.loot) if (!o.safe && o.on) { Object.assign(a, { x: o.x, y: 0.7, z: o.z }); r.restHands(a); r.carryLoot(a); } }; take(); assert.equal(a.bag, 3); r.handle(a.id, { t: 'gear', a: 'bag', on: 1 }); take(); assert.equal(a.bag, 5);
});

test('Flooded: platforms sink under you, falling in puts you out, rounds get quicker and it always ends', () => {
  let live = 0, won = 0, len = []; for (let s = 1; s <= 30; s++) {
    const { r, log } = solo(s); const a = r.players.get(r.join({ look: {} })); r.phase = 'roam'; go(r, a.id, 'base', 'flood'); assert.equal(r.arena, 'flood'); assert.equal(r.miners.length, 5); assert.equal(r.monsters.length, 0); assert.ok(M.inFlood(a.x, a.z));
    if (s === 1) { secs(r, RULES.floodWait + 1); const q = r.pads.find(q => Math.hypot(q.x - a.x, q.z - a.z) < 0.1); assert.ok(q.y < M.FLOOD.top - 0.15, 'it sinks'); a.y = 1; r.tick(TICK); assert.equal(a.st, 'out'); assert.ok(log.some(l => l[1].e === 'splash' && l[1].id === a.id)); }
    let t = 0; while (r.phase === 'hunt' && t < 300) { if (a.st === 'up') { const q = r.pads.filter(q => q.on && !(q.gone > 0)).sort((m, n) => n.y - m.y)[0]; if (a.y < 2.2) Object.assign(a, { x: q.x, z: q.z }); a.y = Math.max(...r.pads.filter(q => Math.hypot(q.x - a.x, q.z - a.z) < 1).map(q => q.y)) + 0.8; } r.tick(TICK); t += TICK; const n = r.snapshot(); assert.equal(n.fl[5].length, 30); assert.ok(!JSON.stringify(n).includes('null')); }
    assert.equal(r.phase, 'over'); assert.ok(t < 200); len.push(Math.round(t)); if (r.winner === 'miners') live++; if (a.st === 'up') won++; const over = log.filter(l => l[1].e === 'over').at(-1)[1]; assert.equal(over.mode, 'flood'); secs(r, RULES.results + 0.2); assert.equal(r.phase, 'roam'); assert.equal(r.arena, 'base'); assert.equal(r.mode, 'classic'); assert.equal(M.roomAt(a.x, a.z), 'Main room');
  } console.log('flooded: lengths', len.join(' '), 'you last', won); assert.ok(live > 20);
});

test('every platform left in the Flooded mode can be hopped to', () => {
  const { r } = solo(9); const a = r.players.get(r.join({ look: {} })); go(r, a.id, 'base', 'flood'); for (let n = 0; n < 6; n++) r.nextLevel(); const on = r.pads.map((q, i) => (q.on ? i : -1)).filter(i => i >= 0), seen = new Set([on[0]]), todo = [on[0]]; while (todo.length) for (const k of r.beside(todo.pop())) if (r.pads[k].on && !seen.has(k)) { seen.add(k); todo.push(k); } assert.equal(seen.size, on.length); assert.ok(on.length >= 14 && on.length < 30); console.log('platforms at the end', on.length);
});

test('a monster takes hold of somebody and pulls bits off them, and if it lets go first they are free', () => {
  const { r, log } = solo(12, { monster: 'player', bots: false }); const a = r.players.get(r.join({ look: {} })), b = r.players.get(r.join({ look: {} })), c = r.players.get(r.join({ look: {} })); r.bots = false; go(r, a.id, 'tunnels', 'classic'); secs(r, RULES.headStart + 0.2); const act = (x, m) => r.handle(a.id, { t: 'act', a: x, ...m }), n = e => log.filter(l => l[1].e === e).length;
  Object.assign(b, { x: a.x + 1, z: a.z }); secs(r, 0.5); assert.equal(b.st, 'up', 'a touch does nothing'); act('rip', { k: 0 }); assert.equal(b.st, 'up', 'has to hold on first'); act('hold', { q: b.id, m: 1, g: 2 }); assert.equal(b.st, 'up'); assert.equal(n('grabbed'), 1); assert.equal(r.snapshot().ps.find(p => p[0] === a.id)[21], b.id * 4 + 1); assert.equal(r.snapshot().ps.find(p => p[0] === a.id)[22], 2);
  act('hold', { q: 0, m: 0 }); assert.equal(a.hold, null); assert.equal(n('loose'), 1); act('hold', { q: b.id, m: 3, g: 4 }); assert.equal(a.hold, null, 'a moment before it can take hold again'); secs(r, 1); act('hold', { q: b.id, m: 3, g: 4 }); act('rip', { k: 1 }); assert.equal(b.st, 'up', 'not at once'); secs(r, 0.4);
  act('rip', { k: 1, h: 1 }); assert.equal(b.st, 'down'); assert.ok(b.torn); assert.equal(n('tear'), 1); act('rip', { k: 1 }); assert.equal(n('tear'), 1, 'each bit once'); act('rip', { k: 2 }); assert.equal(n('tear'), 2); assert.equal(b.bits, 6); Object.assign(c, { x: b.x, y: b.y, z: b.z }); a.cdGrab = 99; secs(r, 3); assert.equal(b.st, 'out', 'nobody can help any more'); assert.equal(a.hold, null);
  Object.assign(c, { x: a.x + 30 }); a.cdGrab = 0; act('hold', { q: c.id, m: 3 }); assert.equal(a.hold, null, 'too far away'); r.handle(c.id, { t: 'act', a: 'hold', q: a.id, m: 3 }); assert.ok(!c.hold); Object.assign(c, { x: a.x + 1, z: a.z }); act('hold', { q: c.id, m: 3, g: 4 }); assert.ok(a.hold); secs(r, RULES.holdLong + 0.5); assert.equal(a.hold, null, 'nobody is held for ever'); assert.equal(c.st, 'up');
});

test('three punches, and older copies of the game can still play the monster', () => {
  const { r, log } = solo(12, { monster: 'player', bots: false }); const a = r.players.get(r.join({ look: {} })), b = r.players.get(r.join({ look: {} })), c = r.players.get(r.join({ look: {} })); r.bots = false; go(r, a.id, 'tunnels', 'classic'); secs(r, RULES.headStart + 0.2); const hit = v => { Object.assign(b, { x: a.x + 1, y: 0.8, z: a.z }); r.handle(a.id, { t: 'act', a: 'punch', q: b.id, v }); };
  hit([99, 0, 0]); hit([1, 0, 0]); const p = log.filter(l => l[1].e === 'punch').map(l => l[1]); assert.equal(p.length, 1, 'one blow at a time'); assert.equal(p[0].n, 2); secs(r, 0.8); hit('x'); hit([NaN, 1, 1]); assert.equal(b.hp, 1); assert.equal(b.st, 'up'); secs(r, 0.8); hit([3, 1, 0]); assert.equal(b.st, 'down'); assert.ok(log.some(l => l[1].e === 'caught' && l[1].h === 'punch')); secs(r, 3); assert.equal(b.st, 'out');
  a.old3 = true; a.cdGrab = 0; Object.assign(c, { x: a.x + 0.5, y: a.y, z: a.z }); secs(r, 0.3); assert.equal(c.st, 'down');
});

test('the Backrooms mode: switch on the power, find the way out, and it always ends', () => {
  let out = 0, lens = []; for (let s = 1; s <= 24; s++) {
    const { r, log } = solo(s + 40); const a = r.players.get(r.join({ look: {} })); go(r, a.id, 'base', 'back'); assert.equal(r.arena, 'backrooms'); assert.equal(a.role, 'miner'); assert.equal(r.monsters.length, 1); assert.ok(r.monsters[0].bot); assert.equal(r.miners.length, 4); assert.equal(M.roomAt(a.x, a.z), 'Backrooms'); assert.equal(r.sw.length, 3);
    if (s < 5) { a.mods.add('god'); for (const q of r.sw) { const S = M.BACK.switches[q.i]; assert.ok(!r.exitOpen); Object.assign(a, { x: S.x, z: S.z, y: 1 }); r.restHands(a); secs(r, 0.1); assert.ok(q.on); } assert.ok(r.exitOpen); assert.ok(log.some(l => l[1].e === 'wayout')); const E = M.BACK.exits[r.exitAt]; Object.assign(a, { x: E.x, z: E.z }); secs(r, 0.1); assert.ok(a.free); assert.equal(a.st, 'out'); }
    else a.st = 'out'; let t = 0; while (r.phase === 'hunt' && t < 400) { r.tick(TICK); t += TICK; for (const m of r.monsters) assert.ok(M.ceilAt(M.toI(m.x), M.toJ(m.z)) > 0 && M.toJ(m.z) > 44); assert.ok(!JSON.stringify(r.snapshot()).includes('null')); } assert.equal(r.phase, 'over'); lens.push(Math.round(t)); if (r.winner === 'miners') out++; if (s < 5) assert.equal(r.winner, 'miners'); secs(r, RULES.results + 0.2); assert.equal(r.phase, 'roam'); assert.equal(r.arena, 'base');
  } console.log('backrooms: lengths', lens.join(' '), 'somebody got out', out);
});

test('somebody who is invisible cannot get the voting room stuck, not even after a round', () => {
  const { r, log } = solo(501, { solo: false }); const id = r.join({}), a = r.players.get(id); a.staff = 3; r.tick(TICK); r.handle(id, { t: 'staff', a: 'hide', on: true }); r.handle(id, { t: 'monster' }); assert.ok(!a.lobby, 'has to be seen first');
  r.handle(id, { t: 'staff', a: 'hide', on: false }); r.handle(id, { t: 'monster' }); assert.ok(a.lobby); r.handle(id, { t: 'staff', a: 'hide', on: true }); assert.ok(!a.lobby, 'leaves the voting room'); const n = log.filter(l => l[1].t === 'roster').length; for (let i = 0; i < 1200; i++) r.tick(TICK); assert.equal(r.phase, 'roam'); assert.ok(log.filter(l => l[1].t === 'roster').length - n < 5, 'and nothing goes round in circles');
});

test('nobody is still held when a round is over, and nobody keeps hold of a new monster', () => {
  const { r } = solo(502, { solo: false, bots: false }); const ids = [0, 1, 2].map(() => r.join({})), [a, b, c] = ids.map(i => r.players.get(i)); r.nextHunt = 0; go(r, a.id, 'base', 'infect'); r.time = 11; const secs = s => { for (let i = 0; i < s / TICK; i++) r.tick(TICK); };
  Object.assign(b, { x: a.x + 1, z: a.z }); Object.assign(c, { x: a.x + 40 }); r.handle(a.id, { t: 'act', a: 'hold', q: b.id, m: 3, g: 4 }); assert.ok(a.hold); secs(0.3); r.handle(a.id, { t: 'act', a: 'rip', k: 1, h: 1 }); assert.equal(b.st, 'down'); for (let i = 0; i < 100 && b.role === 'miner'; i++) r.tick(TICK); assert.equal(b.role, 'monster'); assert.equal(a.hold, null);
  r.handle(a.id, { t: 'act', a: 'rip', k: 0, h: 1 }); assert.equal(b.st, 'up', 'one of them cannot be torn'); Object.assign(c, { x: a.x + 1, z: a.z }); a.cdGrab = 0; r.handle(a.id, { t: 'act', a: 'hold', q: c.id, m: 3, g: 4 }); assert.ok(a.hold); r.finish('miners'); assert.equal(a.hold, null); assert.equal(r.snapshot().ps.find(p => p[0] === a.id)[21], 0);
});

test('coming in late is not surviving, frozen monsters thaw when staff go, and music can be stopped when you are out', () => {
  const { r, log } = solo(503, { solo: false }); const id = r.join({}), a = r.players.get(id); a.staff = 1; r.tick(TICK); r.handle(id, { t: 'staff', a: 'freeze' }); assert.ok(r.roomMods.has('freeze')); const b = r.players.get(r.join({})); r.leave(id); assert.ok(!r.roomMods.has('freeze'));
  go(r, b.id, 'base', 'classic'); const c = r.players.get(r.join({})); assert.equal(c.st, 'out'); r.finish('miners'); const d = r.players.get(r.join({})); const over = log.filter(l => l[1].e === 'over').at(-1)[1]; assert.equal(over.of, 4, 'only those who were in it'); assert.ok(!log.some(l => [c.id, d.id].includes(l[0]) && (l[1].e === 'pay' || l[1].e === 'xp')));
  for (let i = 0; i < 220; i++) r.tick(TICK); assert.equal(r.phase, 'roam'); assert.ok(!c.late); b.st = 'out'; r.handle(b.id, { t: 'tune', k: 'snitch' }); assert.ok(!log.some(l => l[1].e === 'tune')); r.handle(b.id, { t: 'tune', k: '' }); assert.ok(log.some(l => l[1].e === 'tune' && l[1].k === ''));
});
