// Ward Nine server: serves the game files and runs every online match. Voice is passed on, never stored.
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { dirname, extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash, randomInt, timingSafeEqual } from 'node:crypto';
import { createReadStream, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { WebSocketServer } from 'ws';
import { Room, RULES, TICK } from '../public/shared/room.js';
import { cleanCode } from '../public/shared/catalog.js';

const PORT = +process.env.PORT || 8080;
const MAX_CLIENTS = +process.env.MAX_CLIENTS || 400;
const MAX_PER_IP = +process.env.MAX_PER_IP || 24;
const ORIGINS = (process.env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);   // empty: any
const PUBLIC = fileURLToPath(new URL('../public', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.css': 'text/css' };

// The website's download button. INVITE_URL is Meta's own invite link. DOWNLOAD_URL is where the app file is kept, or put WardNine.apk in public/
const link = v => { try { const u = new URL(v); return u.protocol === 'https:' ? u.href : ''; } catch { return ''; } }, INVITE = link(process.env.INVITE_URL), DOWNLOAD = link(process.env.DOWNLOAD_URL), APK = join(PUBLIC, 'WardNine.apk');
const apkSize = () => stat(APK).then(s => s.size, () => 0);
async function download(req, res) {
  if (DOWNLOAD) { res.writeHead(302, { location: DOWNLOAD, 'cache-control': 'no-store' }); return res.end(); }
  const size = await apkSize(); if (!size) { res.writeHead(404, { 'content-type': 'text/plain' }); return res.end('The download is not ready yet'); }
  const m = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || ''), from = m ? +m[1] : 0, to = m && m[2] ? Math.min(+m[2], size - 1) : size - 1;       // so a dropped download can carry on
  if (from > to) { res.writeHead(416, { 'content-range': `bytes */${size}` }); return res.end(); }
  res.writeHead(m ? 206 : 200, { 'content-type': 'application/vnd.android.package-archive', 'content-disposition': 'attachment; filename="WardNine.apk"', 'content-length': to - from + 1, 'accept-ranges': 'bytes', 'cache-control': 'no-cache', ...(m && { 'content-range': `bytes ${from}-${to}/${size}` }) });
  if (req.method === 'HEAD') return res.end(); createReadStream(APK, { start: from, end: to }).on('error', () => res.destroy()).pipe(res).on('close', () => {});
}

const rooms = new Map();            // code -> { room, clients: Map(playerId -> ws), empty: seconds }
const perIp = new Map();
const banned = new Map();           // address -> { k, name, by, until }. Kept in memory only
let banNo = 0; const isBanned = ip => (banned.get(ip)?.until || 0) > Date.now(), ban = (ws, name, by, ms) => { banned.delete(ws.ip); banned.set(ws.ip, { k: ++banNo, name, by, until: Date.now() + ms }); };
const BAN_MS = (+process.env.BAN_MINUTES || 60) * 60000;
// Who runs the place. OWNER_KEY is yours: with it you can make anyone in your room a moderator, or take it away again.
// Keys live only on the server and are checked here, so nothing in the game can make someone staff. STAFF_KEYS="mia:secret,sam:secret" adds staff by hand.
const hash = s => createHash('sha256').update(String(s).toUpperCase()).digest(), goodKey = k => /^[A-Z0-9]{12,24}$/i.test(k || '');
const STAFF = (process.env.STAFF_KEYS || '').split(',').map(s => s.trim()).filter(Boolean).map(s => { const i = s.indexOf(':'); return { name: s.slice(0, i), key: s.slice(i + 1), level: 1 }; });
if (process.env.OWNER_KEY) STAFF.unshift({ name: process.env.OWNER_NAME || 'Owner', key: process.env.OWNER_KEY.trim(), level: 2 });
for (const k of STAFF) { k.bad = !k.name || !goodKey(k.key); if (k.bad) console.warn('A staff key was ignored. Keys need 12 to 24 letters and numbers'); k.h = hash(k.key); delete k.key; }
const KEYS = STAFF.filter(k => !k.bad), MODS_FILE = process.env.MODS_FILE || fileURLToPath(new URL('../data/moderators.json', import.meta.url));
let mods = []; try { mods = JSON.parse(readFileSync(MODS_FILE, 'utf8')).map(m => ({ ...m, h: Buffer.from(m.h, 'hex'), level: 1 })); } catch { /* nobody promoted yet */ }
function saveMods() { try { mkdirSync(dirname(MODS_FILE), { recursive: true }); writeFileSync(MODS_FILE, JSON.stringify(mods.map(({ name, h, at }) => ({ name, h: h.toString('hex'), at })), null, 1)); } catch (e) { console.warn('Could not save the moderator list', e.message); } }
const tries = new Map();            // address -> [failed staff logins, time they are forgotten]
const VOICE_RANGE = 26;             // metres
const letters = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

function openRoom(o, wanted) {
  let code = wanted; while (!code || rooms.has(code)) code = Array.from({ length: 5 }, () => letters[Math.floor(Math.random() * letters.length)]).join('');
  const e = { clients: new Map(), empty: 0 };
  e.room = new Room({ ...o, code, send: (id, m) => {
    const s = JSON.stringify(m);
    if (id === null) for (const ws of e.clients.values()) push(ws, s); else push(e.clients.get(id) || e.joining, s);
  } });
  // A report always reaches the log (and REPORT_WEBHOOK, if set). When enough of the room agrees, the person is removed.
  e.room.onReport = (p, by, remove) => {
    const note = { at: new Date().toISOString(), room: code, reported: p.name, by: by.name, removed: remove };
    console.warn('report', JSON.stringify(note));
    if (process.env.REPORT_WEBHOOK) fetch(process.env.REPORT_WEBHOOK, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ content: `Report in ${code}: ${p.name} by ${by.name}${remove ? ' (removed)' : ''}`, ...note }) }).catch(() => {});
    const ws = e.clients.get(p.id);
    if (remove && ws) { ban(ws, p.name, 'Reports', BAN_MS); err(ws, 'You were removed after reports from other players'); setTimeout(() => ws.close(1008, 'Removed'), 100); }
  };
  // The owner can see who is banned, in every room, and let anyone back in. Addresses are never sent
  e.room.onBans = (by, a, k) => {
    const me = e.clients.get(by.id); if (!me || me.level !== 2) return;
    if (a === 'unban') for (const [ip, b] of banned) if (b.k === k) { banned.delete(ip); console.warn('staff', JSON.stringify({ at: new Date().toISOString(), staff: me.staff, action: 'unban', player: b.name })); push(me, JSON.stringify({ t: 'ev', e: 'say', s: `${b.name} can play again` })); }
    push(me, JSON.stringify({ t: 'bans', list: [...banned.values()].filter(b => b.until > Date.now()).slice(-60).reverse().map(b => ({ k: b.k, name: b.name, by: b.by, mins: Math.ceil((b.until - Date.now()) / 60000) })) }));
  };
  // The ban hammer and the staff menu
  e.room.onModerate = (by, p, what, mins) => {
    const ws = e.clients.get(p.id), who = e.clients.get(by.id)?.staff; if (!ws || !who) return; const tell = s => push(e.clients.get(by.id), JSON.stringify({ t: 'ev', e: 'say', s }));
    if (what === 'promote') {
      if (p.staff) return tell(`${p.name} is already staff`); const key = Array.from({ length: 20 }, () => letters[randomInt(letters.length)]).join(''), m = { name: p.name, h: hash(key), at: new Date().toISOString(), level: 1 };
      mods.push(m); saveMods(); ws.staff = m.name; ws.mod = m; p.staff = 1; push(ws, JSON.stringify({ t: 'staff', on: true, name: m.name, level: 1, key })); e.room.roster(); console.warn('staff', JSON.stringify({ at: m.at, staff: who, action: 'promote', player: p.name })); return tell(`${p.name} is now a moderator`);
    }
    if (what === 'demote') {
      if (!ws.mod) return tell(`${p.name} was not made a moderator in the game`); mods = mods.filter(m => m !== ws.mod); saveMods(); for (const w of wss.clients) if (w.mod === ws.mod && w !== ws) dropStaff(w); dropStaff(ws); console.warn('staff', JSON.stringify({ at: new Date().toISOString(), staff: who, action: 'demote', player: p.name })); return tell(`${p.name} is no longer a moderator`);
    } const m = Math.max(5, Math.min(60 * 24 * 30, +mins || 60));
    console.warn('staff', JSON.stringify({ at: new Date().toISOString(), room: code, staff: who, action: what, player: p.name, minutes: what === 'ban' ? m : undefined }));
    if (what === 'mute') { ws.gag = !ws.gag; return push(e.clients.get(by.id), JSON.stringify({ t: 'ev', e: 'say', s: `${p.name} is ${ws.gag ? 'muted for everyone' : 'no longer muted'}` })); }
    if (what === 'ban') ban(ws, p.name, by.name, m * 60000);
    err(ws, what === 'ban' ? `You were banned by staff for ${m < 120 ? m + ' minutes' : m < 2880 ? Math.round(m / 60) + ' hours' : Math.round(m / 1440) + ' days'}` : 'You were removed by staff'); setTimeout(() => ws.close(1008, 'Removed'), what === 'ban' ? 1500 : 100);
  };
  rooms.set(code, e);
  return e;
}
function push(ws, s) { if (ws && ws.readyState === 1 && ws.bufferedAmount < 256 * 1024) ws.send(s); }
const err = (ws, msg) => push(ws, JSON.stringify({ t: 'err', msg }));

function leave(ws) {
  const e = ws.entry; if (!e) return;
  e.clients.delete(ws.pid); e.room.leave(ws.pid); ws.entry = null;
}
function enter(ws, m) {
  leave(ws);
  if (rooms.size > 500) return err(ws, 'The server is full. Try again soon');
  let e;
  const full = e => e.clients.size >= RULES.maxHumans;
  if (m.how === 'code') {
    // A private code is whatever a group agrees on: the first person in opens the room, the rest join it.
    const code = cleanCode(m.code);
    if (!code) return err(ws, 'Codes are 3 to 8 letters or numbers');
    e = rooms.get(code) || openRoom({ priv: true, modded: !!m.modded }, code);
    if (full(e)) return err(ws, 'That room is full');
  } else if (m.how === 'create') {
    e = openRoom({ priv: true, modded: !!m.modded });
  } else {
    // Quick match: the fullest public room of the same kind. Modded and fair players never mix.
    e = [...rooms.values()].filter(e => !e.room.priv && e.room.modded === !!m.modded && !full(e)).sort((a, b) => b.clients.size - a.clients.size)[0]
      || openRoom({ priv: false, modded: !!m.modded });
  }
  ws.muted.clear();
  e.joining = ws;                         // join() speaks to the player before it returns their id
  const id = e.room.join({ name: m.name, look: m.look, want: m.want, kind: m.kind, xp: m.xp });
  e.joining = null; e.clients.set(id, ws); e.empty = 0;
  ws.pid = id; ws.entry = e; if (ws.staff) e.room.players.get(id).staff = ws.level;
  e.room.roster();
}

function dropStaff(ws) { ws.staff = ws.mod = null; ws.level = 0; const p = ws.entry?.room.players.get(ws.pid); if (p) { p.staff = 0; p.hidden = false; p.mods.clear(); ws.entry.room.roster(); } push(ws, JSON.stringify({ t: 'staff', on: false })); }
function staffLogin(ws, key) {
  const t = tries.get(ws.ip); if (t && t[1] < Date.now()) tries.delete(ws.ip); if ((tries.get(ws.ip)?.[0] || 0) >= 5) return err(ws, 'Too many tries. Wait ten minutes');
  const h = hash(String(key || '').slice(0, 64)), hit = [...KEYS, ...mods].find(k => timingSafeEqual(k.h, h));
  if (!hit) { tries.set(ws.ip, [(tries.get(ws.ip)?.[0] || 0) + 1, Date.now() + 600000]); return err(ws, 'That staff key is not right'); }
  ws.staff = hit.name; ws.level = hit.level; ws.mod = mods.includes(hit) ? hit : null; const p = ws.entry?.room.players.get(ws.pid); if (p) { p.staff = hit.level; ws.entry.room.roster(); } push(ws, JSON.stringify({ t: 'staff', on: true, name: hit.name, level: hit.level })); console.warn('staff', JSON.stringify({ at: new Date().toISOString(), staff: hit.name, action: 'login' }));
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/healthz' || url.pathname === '/status') {
    res.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'cache-control': 'no-store' });
    return res.end(JSON.stringify({ ok: true, players: wss.clients.size, rooms: rooms.size }));
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
  if (url.pathname === '/download' || url.pathname === '/WardNine.apk') return download(req, res);
  if (url.pathname === '/site.json') { const size = DOWNLOAD ? 0 : await apkSize(); res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }); return res.end(JSON.stringify({ invite: INVITE, download: !!(DOWNLOAD || size), mb: Math.round(size / 1048576), players: wss.clients.size })); }
  try {
    let file = normalize(join(PUBLIC, decodeURIComponent(url.pathname)));
    if (file !== PUBLIC && !file.startsWith(PUBLIC + sep)) throw 0;
    if ((await stat(file)).isDirectory()) file = join(file, 'index.html');
    const body = await readFile(file), vendor = file.includes(`${sep}vendor${sep}`);
    res.writeHead(200, {
      'content-type': TYPES[extname(file)] || 'application/octet-stream', 'x-content-type-options': 'nosniff',
      'cache-control': vendor ? 'public, max-age=604800' : 'no-cache', 'permissions-policy': 'xr-spatial-tracking=(self), microphone=(self)',
    });
    res.end(req.method === 'HEAD' ? undefined : body);
  } catch { res.writeHead(404, { 'content-type': 'text/plain' }); res.end('Not found'); }
});

const wss = new WebSocketServer({ noServer: true, maxPayload: 4096 });
server.on('upgrade', (req, sock, head) => {
  const ip = (process.env.TRUST_PROXY && req.headers['x-forwarded-for']?.split(',')[0].trim()) || req.socket.remoteAddress;
  const bad = new URL(req.url, 'http://x').pathname !== '/ws' || (ORIGINS.length && !ORIGINS.includes(req.headers.origin))
    || wss.clients.size >= MAX_CLIENTS || (perIp.get(ip) || 0) >= MAX_PER_IP || isBanned(ip);
  if (bad) { sock.write('HTTP/1.1 403 Forbidden\r\n\r\n'); return sock.destroy(); }
  wss.handleUpgrade(req, sock, head, ws => { ws.ip = ip; wss.emit('connection', ws); });
});
wss.on('connection', ws => {
  perIp.set(ws.ip, (perIp.get(ws.ip) || 0) + 1);
  ws.alive = true; ws.tokens = 60; ws.voice = 40; ws.muted = new Set();
  ws.on('pong', () => { ws.alive = true; });
  ws.on('message', (data, binary) => {
    if (binary) return voice(ws, data);
    if (--ws.tokens < 0) { if (ws.tokens < -200) ws.close(1008, 'Too many messages'); return; }
    let m; try { m = JSON.parse(data); } catch { return; }
    if (!m || typeof m !== 'object') return;
    try {
      if (m.t === 'enter') { if (ws.tokens > 8) { ws.tokens -= 8; enter(ws, m); } }
      else if (m.t === 'leave') leave(ws);
      else if (m.t === 'mute') { if (ws.muted.size < 64 && Number.isInteger(m.id)) m.on ? ws.muted.add(m.id) : ws.muted.delete(m.id); }
      else if (m.t === 'staff' && m.a === 'login') staffLogin(ws, m.key);
      else if (m.t === 'ping') push(ws, JSON.stringify({ t: 'pong', c: m.c }));
      else ws.entry?.room.handle(ws.pid, m);
    } catch (e) { console.error('message failed', e); }
  });
  ws.on('error', () => {});
  ws.on('close', () => {
    leave(ws);
    const n = (perIp.get(ws.ip) || 1) - 1; n ? perIp.set(ws.ip, n) : perIp.delete(ws.ip);
  });
});

/** Passes one packet of speech to the people close enough to hear it, minus anyone who muted the speaker. */
function voice(ws, data) {
  const e = ws.entry, me = e?.room.players.get(ws.pid);
  if (!me || ws.gag || data.length < 2 || data.length > 600 || --ws.voice < 0) return;
  const out = Buffer.allocUnsafe(data.length + 2); out.writeUInt16LE(ws.pid, 0); data.copy(out, 2);
  for (const [id, to] of e.clients) {
    if (id === ws.pid || to.muted.has(ws.pid) || to.readyState !== 1 || to.bufferedAmount > 64 * 1024) continue;
    const p = e.room.players.get(id);
    if (p && Math.hypot(p.x - me.x, p.z - me.z) < VOICE_RANGE) to.send(out, { binary: true });
  }
}

let last = performance.now();
const loop = setInterval(() => {
  const now = performance.now(), dt = Math.min(0.25, (now - last) / 1000); last = now;
  for (const ws of wss.clients) { ws.tokens = Math.min(60, ws.tokens + 45 * dt); ws.voice = Math.min(40, ws.voice + 30 * dt); }
  for (const [code, e] of rooms) {
    if (!e.clients.size) { e.empty += dt; if (e.empty > 20) rooms.delete(code); continue; }
    try { e.room.tick(dt); const s = JSON.stringify(e.room.snapshot()); for (const ws of e.clients.values()) push(ws, s); }
    catch (x) { console.error('room', code, x); }
  }
}, TICK * 1000);
const beat = setInterval(() => { for (const [ip, b] of banned) if (b.until < Date.now()) banned.delete(ip); for (const ws of wss.clients) { if (!ws.alive) { ws.terminate(); continue; } ws.alive = false; ws.ping(); } }, 15000);

server.listen(PORT, () => console.log(`Ward Nine is running on http://localhost:${server.address().port}`));
function stop() { clearInterval(loop); clearInterval(beat); for (const ws of wss.clients) ws.close(1012, 'Server restarting'); server.close(() => process.exit(0)); setTimeout(() => process.exit(0), 3000).unref(); }
process.on('SIGTERM', stop); process.on('SIGINT', stop);
