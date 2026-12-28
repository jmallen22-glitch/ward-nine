import net from 'node:net';
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import WebSocket from 'ws';

const PORT = 18911, proc = spawn('node', ['server/server.js'], { env: { ...process.env, PORT, MAX_PER_IP: 40, TRUST_PROXY: '1', LATEST: '1.4', OWNER_KEY: 'CORRECTHORSE99', MODS_FILE: `/tmp/mods-${process.pid}.json` }, stdio: 'pipe' });
await new Promise(r => proc.stdout.once('data', r));
test.after(() => proc.kill());
const wait = ms => new Promise(r => setTimeout(r, ms));
async function client(ip = '10.0.0.1') {
  const ws = new WebSocket(`ws://localhost:${PORT}/ws`, { headers: { 'x-forwarded-for': ip } }), c = { ws, log: [], send: m => ws.send(JSON.stringify(m)), last: t => c.log.findLast(m => m.t === t) };
  c.voice = []; ws.on('message', (d, bin) => (bin ? c.voice.push(d) : c.log.push(JSON.parse(d))));
  await new Promise((r, j) => { ws.on('open', r); ws.on('error', j); });
  c.until = async f => { for (let i = 0; i < 150; i++) { const v = f(); if (v) return v; await wait(20); } throw new Error('timed out'); };
  return c;
}

test('files are served and nothing outside public/ is', async () => {
  const s = p => fetch(`http://localhost:${PORT}${p}`).then(r => r.status);
  assert.equal(await s('/healthz'), 200); assert.equal(await s('/'), 200); assert.equal(await s('/download'), 404, 'nothing to download yet'); assert.equal((await fetch(`http://localhost:${PORT}/site.json`).then(r => r.json())).download, false); assert.equal(await s('/privacy.html'), 200);
  assert.equal(await s('/..%2fserver%2fserver.js'), 404); assert.equal(await s('/%2e%2e/package.json'), 404);
});
test('nonsense addresses do not stop the server', async () => {
  const raw = (path, more = '') => new Promise(r => { const c = net.connect(PORT, '127.0.0.1', () => c.write(`GET ${path} HTTP/1.1\r\nHost: a\r\n${more}\r\n`)); c.on('data', d => { r(+String(d).split(' ')[1]); c.destroy(); }); c.on('error', () => r(0)); });
  assert.equal(await raw('//'), 400); assert.equal(await raw('//', 'Connection: Upgrade\r\nUpgrade: websocket\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n'), 403); assert.equal((await fetch(`http://localhost:${PORT}/healthz`)).status, 200);
});
test('twenty players share a private room, see each other move, and play a round', async () => {
  const host = await client(); host.send({ t: 'enter', how: 'create' });
  const { code, id: hostId } = await host.until(() => host.last('joined'));
  const others = await Promise.all(Array.from({ length: 19 }, () => client()));
  others.forEach(o => o.send({ t: 'enter', how: 'code', code }));
  await host.until(() => host.last('roster')?.list.filter(p => !p.bot).length === 20);
  const extra = await client(); extra.send({ t: 'enter', how: 'code', code }); await extra.until(() => /full/.test(extra.last('err')?.msg));
  others[0].send({ t: 'monster' }); await host.until(() => host.last('snap').vt?.[0] === 1); others[0].send({ t: 'vote', map: 'tunnels', mode: 'classic' }); await wait(150); assert.equal(host.last('snap').ph, 'roam', 'there is a countdown first');
  await host.until(() => host.last('snap').ph === 'hunt');
  const snap = host.last('snap'); assert.equal(snap.ps.length, 20); assert.equal(snap.ps.filter(p => p[1]).length, 3);
  assert.equal(snap.mp, 'tunnels'); const me = snap.ps.find(p => !p[1] && p[0] !== hostId), oc = others.find(o => o.last('joined').id === me[0]);
  oc.send({ t: 's', h: [me[3] + 0.4, 0.9, me[5]], l: [me[3], 0.1, me[5]], r: [me[3], 0.1, me[5]], y: 1, p: 0, f: 1 });
  await host.until(() => Math.abs(host.last('snap').ps.find(p => p[0] === me[0])[3] - me[3] - 0.4) < 0.02);
  host.ws.close();
  await others[1].until(() => others[1].last('roster').host !== hostId);   // the room outlives its host
  const bytes = JSON.stringify(others[1].last('snap')).length; console.log('snapshot bytes', bytes, 'about', Math.round(bytes * 20 / 1024), 'KB/s per player');
  [...others, extra].forEach(o => o.ws.close());
});
test('quick match groups people, keeps modded rooms apart, and survives junk', async () => {
  const [a, b, m] = await Promise.all([client(), client(), client()]);
  a.send({ t: 'enter', how: 'quick' }); const ja = await a.until(() => a.last('joined'));
  b.send({ t: 'enter', how: 'quick' }); m.send({ t: 'enter', how: 'quick', modded: true });
  assert.equal((await b.until(() => b.last('joined'))).code, ja.code);
  assert.notEqual((await m.until(() => m.last('joined'))).code, ja.code);
  for (const junk of ['{', '[]', 'null', '{"t":"s","h":[1e99,0,0]}', '{"t":"enter","how":"code","code":{"a":1}}', 'x'.repeat(3000)]) b.ws.send(junk);
  m.send({ t: 'mods', on: ['fly'] }); await m.until(() => m.last('roster').list.find(p => !p.bot).mods.includes('fly'));
  await wait(100); assert.equal((await fetch(`http://localhost:${PORT}/healthz`)).status, 200);
  [a, b, m].forEach(o => o.ws.close());
});

test('a private code opens a room once and joins it after that', async () => {
  const [a, b, c] = await Promise.all([client(), client(), client()]);
  a.send({ t: 'enter', how: 'code', code: 'spooky' }); await a.until(() => a.last('joined')); assert.equal(a.last('joined').code, 'SPOOKY'); assert.equal(a.last('joined').priv, true);
  b.send({ t: 'enter', how: 'code', code: 'Spooky' }); await a.until(() => a.last('roster').list.filter(p => !p.bot).length === 2);
  c.send({ t: 'enter', how: 'code', code: '!' }); await c.until(() => /3 to 8/.test(c.last('err')?.msg));
  c.send({ t: 'enter', how: 'quick' }); await c.until(() => c.last('joined')); assert.notEqual(c.last('joined').code, 'SPOOKY', 'quick match never lands in a private room');
  [a, b, c].forEach(o => o.ws.close());
});
test('voice reaches people in the room, respects mute, and reports remove someone', async () => {
  const [a, b, c, other] = await Promise.all([client(), client(), client(), client()]);
  for (const o of [a, b, c]) o.send({ t: 'enter', how: 'code', code: 'VOICE1' }); other.send({ t: 'enter', how: 'code', code: 'VOICE2' });
  await a.until(() => a.last('roster')?.list.filter(p => !p.bot).length === 3); await other.until(() => other.last('joined')); const id = a.last('joined').id;
  a.ws.send(Buffer.from([1, 2, 3, 4])); await b.until(() => b.voice.length === 1); assert.deepEqual([...b.voice[0]], [id & 255, id >> 8, 1, 2, 3, 4]);
  await wait(60); assert.equal(c.voice.length, 1); assert.equal(other.voice.length, 0); assert.equal(a.voice.length, 0);
  b.send({ t: 'mute', id, on: true }); await wait(80); a.ws.send(Buffer.from([9, 9])); await c.until(() => c.voice.length === 2); assert.equal(b.voice.length, 1);
  for (let i = 0; i < 300; i++) a.ws.send(Buffer.alloc(50)); await wait(200); assert.ok(c.voice.length < 60, 'flooding is cut off');
  b.send({ t: 'report', id }); await wait(100); assert.equal(a.ws.readyState, 1, 'one report is not enough');
  c.send({ t: 'report', id }); await a.until(() => a.ws.readyState === 3);
  [b, c, other].forEach(o => o.ws.close());
});

test('only the right key makes staff, and the ban hammer bans', async () => {
  const [boss, bad, pal] = await Promise.all([client('10.0.0.2'), client('10.0.0.3'), client('10.0.0.4')]); for (const o of [boss, bad, pal]) o.send({ t: 'enter', how: 'code', code: 'STAFFED' }); await boss.until(() => boss.last('roster')?.list.filter(p => !p.bot).length === 3); const id = bad.last('joined').id;
  pal.send({ t: 'staff', a: 'ban', id }); await wait(150); assert.equal(bad.ws.readyState, 1, 'players cannot ban');
  pal.send({ t: 'staff', a: 'login', key: 'WRONGWRONGWRONG' }); await pal.until(() => /not right/.test(pal.last('err')?.msg)); pal.send({ t: 'staff', a: 'kick', id }); await wait(100); assert.equal(bad.ws.readyState, 1);
  boss.send({ t: 'staff', a: 'login', key: 'correcthorse99' }); await boss.until(() => boss.last('staff')?.on); await boss.until(() => boss.last('roster').list.some(p => p.staff));
  const pid = pal.last('joined').id; boss.send({ t: 'staff', a: 'promote', id: pid }); const st = await pal.until(() => pal.last('staff')?.on && pal.last('staff')); assert.equal(st.level, 1); assert.equal(st.key.length, 22); pal.send({ t: 'staff', a: 'promote', id }); await wait(100); assert.ok(!bad.last('staff'), 'moderators cannot make moderators');
  const again = await client('10.0.0.5'); again.send({ t: 'enter', how: 'code', code: 'STAFFED' }); await again.until(() => again.last('joined')); again.send({ t: 'staff', a: 'login', key: st.key }); await again.until(() => again.last('staff')?.on);
  boss.send({ t: 'staff', a: 'demote', id: pid }); await pal.until(() => pal.last('staff').on === false); await again.until(() => again.last('staff').on === false); again.ws.close(); pal.send({ t: 'staff', a: 'kick', id }); await wait(100); assert.equal(bad.ws.readyState, 1, 'a demoted moderator has no powers');
  boss.send({ t: 'staff', a: 'bring', id }); boss.send({ t: 'staff', a: 'ban', id, mins: 60 }); await pal.until(() => pal.log.some(m => m.e === 'banned')); await bad.until(() => bad.ws.readyState === 3); assert.match(bad.last('err').msg, /banned by staff for 60 minutes/);
  await assert.rejects(client('10.0.0.3'), undefined, 'a banned address cannot come back');
  pal.send({ t: 'staff', a: 'bans' }); boss.send({ t: 'staff', a: 'bans' }); await boss.until(() => boss.last('bans')); const b = boss.last('bans').list[0]; assert.ok(b.mins > 58 && !JSON.stringify(b).includes('10.0.0')); assert.equal(pal.last('bans'), undefined, 'only the owner sees the list');
  boss.send({ t: 'staff', a: 'unban', k: b.k }); await boss.until(() => !boss.last('bans').list.some(x => x.k === b.k)); const back = await client('10.0.0.3'); back.ws.close(); [boss, pal].forEach(o => o.ws.close());
});

test('a co-owner has the owner\'s mods, and passes survive a restart', async () => {
  const [boss, hen, kid] = await Promise.all([client('10.0.1.1'), client('10.0.1.2'), client('10.0.1.3')]); for (const o of [boss, hen, kid]) o.send({ t: 'enter', how: 'code', code: 'COOWN' }); await boss.until(() => boss.last('roster')?.list.filter(p => !p.bot).length === 3);
  const hid = hen.last('joined').id, kidId = kid.last('joined').id, bossId = boss.last('joined').id, of = (c, id) => c.last('roster').list.find(p => p.id === id);
  boss.send({ t: 'staff', a: 'login', key: 'CORRECTHORSE99' }); await boss.until(() => boss.last('staff')?.level === 3);
  boss.send({ t: 'staff', a: 'promote', id: hid }); await hen.until(() => hen.last('staff')?.level === 1); hen.send({ t: 'mods', on: ['gold', 'fly', 'moon'] }); await hen.until(() => of(hen, hid).mods.includes('fly')); assert.deepEqual(of(hen, hid).mods, ['fly'], 'moderators do not get owner mods'); assert.deepEqual(hen.last('roster').roomMods, []);
  boss.send({ t: 'staff', a: 'coown', id: hid }); await hen.until(() => hen.last('staff')?.level === 2); const key = hen.last('staff').key; await hen.until(() => of(hen, hid).rank === 2); assert.equal(of(hen, bossId).rank, 3);
  hen.send({ t: 'mods', on: ['gold', 'moon', 'disco'] }); await hen.until(() => of(hen, hid).mods.includes('gold') && hen.last('roster').roomMods.includes('disco')); assert.deepEqual(hen.last('roster').roomMods, ['disco'], 'only the owner changes everybody');
  boss.send({ t: 'mods', on: ['blackout'] }); await boss.until(() => boss.last('roster').roomMods.length === 2); boss.send({ t: 'mods', on: [] }); await boss.until(() => boss.last('roster').roomMods.length === 1);
  kid.send({ t: 'mods', on: ['gold', 'moon'] }); kid.send({ t: 'staff', a: 'launch', all: true }); await wait(120); assert.deepEqual(of(kid, kidId).mods, []); assert.ok(!kid.log.some(m => m.e === 'launch'));
  hen.send({ t: 'staff', a: 'launch', all: true }); await kid.until(() => kid.log.some(m => m.e === 'launch' && m.ids.includes(kidId) && !m.ids.includes(hid)));
  hen.send({ t: 'staff', a: 'kick', id: bossId }); hen.send({ t: 'staff', a: 'demote', id: bossId }); hen.send({ t: 'staff', a: 'coown', id: kidId }); await wait(150); assert.equal(boss.ws.readyState, 1); assert.ok(!kid.last('staff'), 'only the owner makes co-owners');
  boss.send({ t: 'staff', a: 'mute', id: kidId });
  const P2 = PORT + 1, two = spawn('node', ['server/server.js'], { env: { ...process.env, PORT: P2, OWNER_KEY: 'CORRECTHORSE99', MODS_FILE: '/tmp/none/none.json' }, stdio: 'pipe' }); await new Promise(r => two.stdout.once('data', r));      // a fresh server that remembers nothing
  try {
    const login = async k => { const ws = new WebSocket(`ws://localhost:${P2}/ws`), log = []; ws.on('message', d => log.push(JSON.parse(d))); await new Promise(r => ws.on('open', r)); ws.send(JSON.stringify({ t: 'enter', how: 'create' })); await wait(80); ws.send(JSON.stringify({ t: 'staff', a: 'login', key: k })); await wait(120); ws.close(); return log.findLast(m => m.t === 'staff'); };
    assert.equal((await login(key)).level, 2); for (const bad of ['C' + key.slice(1, 21) + (key[21] === 'A' ? 'B' : 'A'), 'C' + 'A'.repeat(21), 'M' + key.slice(1)]) for (let i = 0; i < 3; i++) assert.equal((await login(bad)).on, false); const own = await login('CORRECTHORSE99'); assert.equal(own.level, 3, 'old passes never lock the owner out'); assert.match(own.key, /^O.{21}$/); const again = await login(own.key); assert.equal(again.level, 3, 'the owner\'s game keeps a pass, not the key'); assert.equal(again.key, undefined);
  } finally { two.kill(); }
  boss.send({ t: 'staff', a: 'demote', id: hid }); await hen.until(() => hen.last('staff').on === false); hen.send({ t: 'staff', a: 'login', key }); await wait(120); assert.equal(hen.last('staff').on, false, 'a cancelled pass is dead'); assert.deepEqual(hen.last('roster').roomMods, []); [boss, hen, kid].forEach(o => o.ws.close());
});

test('a game that lost its connection comes back to its room, without leaving a ghost', async () => {
  const pal = await client('10.0.2.1'); pal.send({ t: 'enter', how: 'quick', ver: '1.4', sid: 'pal-session-1' }); const { code } = await pal.until(() => pal.last('joined'));
  const a = await client('10.0.2.2'); a.send({ t: 'enter', how: 'code', code, ver: '1.4', sid: 'a-session-01' }); await pal.until(() => pal.last('roster').list.filter(p => !p.bot).length === 2);
  const b = await client('10.0.2.2'); b.send({ t: 'enter', how: 'code', code, pub: true, ver: '1.4', sid: 'a-session-01' }); await b.until(() => b.last('joined')); assert.equal(b.last('joined').code, code); await a.until(() => a.ws.readyState === 3); await wait(80); assert.equal(pal.last('roster').list.filter(p => !p.bot).length, 2, 'the old one is gone');
  const c = await client('10.0.2.3'); c.send({ t: 'enter', how: 'code', code: 'LONGGONE', pub: true }); await c.until(() => c.last('joined')); assert.equal(c.last('joined').priv, false, 'an open room stays open'); await wait(100);
  for (let i = 0; i < 9; i++) a.ws.readyState === 1 || b.send({ t: 'ping', c: i, f: 70 + i, hz: 72, ms: 40, e: 1, d: 'Quest 2; <x>' }); b.send({ t: 'oops', s: 'Test\u0007Problem' }); b.send({ t: 'ping', c: 9, f: 'x' }); await b.until(() => b.last('pong')?.c === 9); [pal, b, c].forEach(o => o.ws.close());
});
