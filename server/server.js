// Ward Nine server: serves the game files and runs every online match. Voice is passed on, never stored.
import { deflateRawSync } from 'node:zlib';
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { dirname, extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { createReadStream, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { pipeline } from 'node:stream';
import { WebSocketServer } from 'ws';
import { Room, RULES, TICK } from '../public/shared/room.js';
import { cleanCode } from '../public/shared/catalog.js';

const LATEST = process.env.LATEST || '2.5';      // the version on the website. Older games are told about it
const newer = (a, b) => { const [x, y] = [a, b].map(v => v.split('.').map(Number)); return x[0] > y[0] || (x[0] === y[0] && x[1] > y[1]); };
const PORT = +process.env.PORT || 8080;
const MAX_CLIENTS = +process.env.MAX_CLIENTS || 400;
const MAX_PER_IP = +process.env.MAX_PER_IP || 24;
const ORIGINS = (process.env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);   // empty: any
const PUBLIC = fileURLToPath(new URL('../public', import.meta.url));
const TYPES = { '.mp4': 'video/mp4', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.css': 'text/css', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml; charset=utf-8' };

// The website's download button. INVITE_URL is Meta's own invite link. DOWNLOAD_URL is where the app file is kept, or put WardNine.apk in public/
const link = v => { try { const u = new URL(v); return u.protocol === 'https:' ? u.href : ''; } catch { return ''; } }, INVITE = link(process.env.INVITE_URL), DOWNLOAD = link(process.env.DOWNLOAD_URL), APK = join(PUBLIC, 'WardNine.apk');
const apkSize = () => stat(APK).then(s => s.size, () => 0);
async function download(req, res) {
  if (DOWNLOAD) { res.writeHead(302, { location: DOWNLOAD, 'cache-control': 'no-store' }); return res.end(); }
  const size = await apkSize(); if (!size) { res.writeHead(404, { 'content-type': 'text/plain' }); return res.end('The download is not ready yet'); }
  const m = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || ''), from = m ? +m[1] : 0, to = m && m[2] ? Math.min(+m[2], size - 1) : size - 1;       // so a dropped download can carry on
  if (from > to) { res.writeHead(416, { 'content-range': `bytes */${size}` }); return res.end(); }
  res.writeHead(m ? 206 : 200, { 'content-type': 'application/vnd.android.package-archive', 'content-disposition': 'attachment; filename="WardNine.apk"', 'content-length': to - from + 1, 'accept-ranges': 'bytes', 'cache-control': 'no-cache', ...(m && { 'content-range': `bytes ${from}-${to}/${size}` }) });
  if (req.method === 'HEAD') return res.end(); pipeline(createReadStream(APK, { start: from, end: to }), res, () => {});      // closes the file too when somebody stops halfway
}

const rooms = new Map();            // code -> { room, clients: Map(playerId -> ws), empty: seconds }
const perIp = new Map();
const banned = new Map();           // address -> { k, name, by, until }. Kept in memory only
let banNo = 0; const isBanned = ip => (banned.get(ip)?.until || 0) > Date.now(), ban = (ws, name, by, ms) => { banned.delete(ws.ip); banned.set(ws.ip, { k: ++banNo, name, by, until: Date.now() + ms }); };
const BAN_MS = (+process.env.BAN_MINUTES || 60) * 60000;
// Who runs the place. OWNER_KEY is yours: with it you can make anyone in your room a moderator, or take it away again.
// Keys live only on the server and are checked here, so nothing in the game can make someone staff. STAFF_KEYS="mia:secret,sam:secret" adds staff by hand.
const letters = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const hash = s => createHash('sha256').update(String(s).toUpperCase()).digest(), goodKey = k => /^[A-Z0-9]{12,24}$/i.test(k || '');
const STAFF = (process.env.STAFF_KEYS || '').split(',').map(s => s.trim()).filter(Boolean).map(s => { const i = s.indexOf(':'); return { name: s.slice(0, i), key: s.slice(i + 1), level: 1 }; });
if (process.env.OWNER_KEY) STAFF.unshift({ name: process.env.OWNER_NAME || 'Owner', key: process.env.OWNER_KEY.trim(), level: 3 });
for (const k of STAFF) { k.bad = !k.name || !goodKey(k.key); if (k.bad) console.warn('A staff key was ignored. Keys need 12 to 24 letters and numbers'); k.h = hash(k.key); delete k.key; }
const KEYS = STAFF.filter(k => !k.bad), MODS_FILE = process.env.MODS_FILE || fileURLToPath(new URL('../data/moderators.json', import.meta.url));
// Moderators (M, level 1) and co-owners (C, level 2) get a pass that their game keeps. It is signed with OWNER_KEY, so it still works after the server restarts
// and forgets everything, and nobody can make one up. Changing OWNER_KEY cancels every pass. Without an OWNER_KEY, passes last until the restart.
const SIGN = goodKey(process.env.OWNER_KEY?.trim()) ? process.env.OWNER_KEY.trim().toUpperCase() : randomBytes(32), PASS = /^[MCO][A-HJKMNP-Z2-9]{21}$/;
const sign = s => { const d = createHmac('sha256', SIGN).update('ward-nine-pass:' + s).digest(); let o = ''; for (let i = 0; i < 14; i++) o += letters[d[i] % letters.length]; return o; };
const newPass = level => { const s = ' MCO'[level] + Array.from({ length: 7 }, () => letters[randomInt(letters.length)]).join(''); return s + sign(s); };
const checkPass = k => { if (!PASS.test(k)) return null; const s = k.slice(0, 8); return !gone.has(s) && timingSafeEqual(Buffer.from(sign(s)), Buffer.from(k.slice(8))) ? { pass: s, level: 'MCO'.indexOf(s[0]) + 1 } : null; };
let gone = new Set(); try { const l = JSON.parse(readFileSync(MODS_FILE, 'utf8')); if (Array.isArray(l.gone)) gone = new Set(l.gone); } catch { /* no pass has been taken back yet */ }
function saveGone() { try { mkdirSync(dirname(MODS_FILE), { recursive: true }); writeFileSync(MODS_FILE, JSON.stringify({ gone: [...gone] })); } catch (e) { console.warn('Could not save the list of cancelled passes', e.message); } }
const reports = [];                 // the last 40, newest first. Kept in memory only, like bans
const tries = new Map();            // address -> [failed staff logins, time they are forgotten]
const VOICE_RANGE = 26;             // metres

function openRoom(o, wanted) {
  let code = wanted; while (!code || rooms.has(code)) code = Array.from({ length: 5 }, () => letters[Math.floor(Math.random() * letters.length)]).join('');
  const e = { clients: new Map(), empty: 0 };
  e.room = new Room({ ...o, code, send: (id, m) => {
    const s = JSON.stringify(m);
    if (id === null) for (const ws of e.clients.values()) push(ws, s); else push(e.clients.get(id) || e.joining, s);
  } });
  // A report always reaches the log (and REPORT_WEBHOOK, if set). When enough of the room agrees, the person is removed.
  e.room.onReport = (p, by, remove, why) => {
    reports.unshift({ name: p.name, by: by.name, why, room: code, at: Date.now(), out: remove }); reports.length = Math.min(reports.length, 40);
    const note = { at: new Date().toISOString(), room: code, reported: p.name, by: by.name, why, removed: remove };
    console.warn('report', JSON.stringify(note));
    if (process.env.REPORT_WEBHOOK) fetch(process.env.REPORT_WEBHOOK, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ content: `Report in ${code}: ${p.name} by ${by.name}, ${why}${remove ? ' (removed)' : ''}`, ...note }) }).catch(() => {});
    const ws = e.clients.get(p.id);
    if (remove && ws) { ban(ws, p.name, 'Reports', BAN_MS); err(ws, 'You were removed after reports from other players'); setTimeout(() => ws.close(1008, 'Removed'), 100); }
  };
  // Staff can read the latest reports from every room
  e.room.onReports = by => { const me = e.clients.get(by.id); if (me?.level) push(me, JSON.stringify({ t: 'reports', list: reports.map(r => ({ ...r, at: undefined, mins: Math.floor((Date.now() - r.at) / 60000) })) })); };
  // The owner can see who is banned, in every room, and let anyone back in. Addresses are never sent
  e.room.onBans = (by, a, k) => {
    const me = e.clients.get(by.id); if (!me || !(me.level >= 2)) return;
    if (a === 'unban') for (const [ip, b] of banned) if (b.k === k) { banned.delete(ip); console.warn('staff', JSON.stringify({ at: new Date().toISOString(), staff: me.staff, action: 'unban', player: b.name })); push(me, JSON.stringify({ t: 'ev', e: 'say', s: `${b.name} can play again` })); }
    push(me, JSON.stringify({ t: 'bans', list: [...banned.values()].filter(b => b.until > Date.now()).slice(-60).reverse().map(b => ({ k: b.k, name: b.name, by: b.by, mins: Math.ceil((b.until - Date.now()) / 60000) })) }));
  };
  // The ban hammer and the staff menu
  e.room.onModerate = (by, p, what, mins) => {
    const ws = e.clients.get(p.id), who = e.clients.get(by.id)?.staff; if (!ws || !who) return; const tell = s => push(e.clients.get(by.id), JSON.stringify({ t: 'ev', e: 'say', s }));
    const note = action => console.warn('staff', JSON.stringify({ at: new Date().toISOString(), staff: who, action, player: p.name }));
    if (what === 'promote' || what === 'coown') {
      const level = what === 'coown' ? 2 : 1; if (p.staff >= level) return tell(`${p.name} is already ${p.staff > 1 ? 'a co-owner' : 'a moderator'}`);
      const key = newPass(level); if (ws.pass) { gone.add(ws.pass); saveGone(); } ws.staff = p.name; ws.pass = key.slice(0, 8); ws.level = p.staff = level;
      push(ws, JSON.stringify({ t: 'staff', on: true, name: p.name, level, key })); e.room.mixMods(); e.room.roster(); note(what); return tell(`${p.name} is now ${level > 1 ? 'a co-owner' : 'a moderator'}`);
    }
    if (what === 'demote') {
      const pass = ws.pass; if (!pass) return tell(`${p.name} was not made staff in the game`); gone.add(pass); saveGone();
      for (const w of wss.clients) if (w.pass === pass) dropStaff(w); note(what); return tell(`${p.name} is no longer staff`);
    } const m = Math.max(5, Math.min(60 * 24 * 30, +mins || 60));
    console.warn('staff', JSON.stringify({ at: new Date().toISOString(), room: code, staff: who, action: what, player: p.name, minutes: what === 'ban' ? m : undefined }));
    if (what === 'mute') { ws.gag = !ws.gag; if (ws.gag) e.room.ev({ e: 'tune', id: p.id, k: '' }); return push(e.clients.get(by.id), JSON.stringify({ t: 'ev', e: 'say', s: `${p.name} is ${ws.gag ? 'muted for everyone' : 'no longer muted'}` })); }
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
  leave(ws); ws.ver = typeof m.ver === 'string' && /^\d+\.\d+$/.test(m.ver) ? m.ver : ''; ws.sid = typeof m.sid === 'string' && m.sid.length > 7 ? m.sid.slice(0, 40) : '';
  if (ws.sid) for (const o of wss.clients) if (o !== ws && o.sid === ws.sid) { leave(o); o.terminate(); }      // the same game coming back after its connection broke
  if (rooms.size > 500) return err(ws, 'The server is full. Try again soon');
  let e;
  const full = e => e.clients.size >= RULES.maxHumans;
  if (m.how === 'code') {
    // A private code is whatever a group agrees on: the first person in opens the room, the rest join it.
    const code = cleanCode(m.code);
    if (!code) return err(ws, 'Codes are 3 to 8 letters or numbers');
    e = rooms.get(code) || (m.pub ? openRoom({ priv: false, modded: !!m.modded }) : openRoom({ priv: true, modded: !!m.modded }, code));      // pub: coming back to an open room that has gone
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
  ws.pid = id; ws.entry = e; ws.flight = []; ws.got = 0; ws.squeeze = m.z === 1; if (ws.staff) e.room.players.get(id).staff = ws.level; if (newer('1.9', ws.ver || '1.3')) e.room.players.get(id).old = true; if (newer('2.0', ws.ver || '1.3')) e.room.players.get(id).old2 = true; if (newer('2.0', ws.ver || '1.3')) e.room.players.get(id).old3 = true;      // 2.1 went out calling itself 2.0, so anything that says 2.0 gets the new way of taking hold

  e.room.roster();
  if (newer(LATEST, ws.ver || '1.3')) setTimeout(() => push(ws, JSON.stringify({ t: 'ev', e: 'say', s: `Version ${LATEST} is out. Get it at ward-nine.onrender.com` })), 7000);
}

function dropStaff(ws) { ws.staff = ws.pass = null; ws.level = 0; const p = ws.entry?.room.players.get(ws.pid); if (p) { p.staff = 0; p.hidden = false; p.mods.clear(); p.roomOn = []; ws.entry.room.mixMods(); ws.entry.room.roster(); } push(ws, JSON.stringify({ t: 'staff', on: false })); }
function staffLogin(ws, key) {
  const t = tries.get(ws.ip); if (t && t[1] < Date.now()) tries.delete(ws.ip); if ((tries.get(ws.ip)?.[0] || 0) >= 5) return err(ws, 'Too many tries. Wait ten minutes');
  const k = String(key || '').slice(0, 64).toUpperCase(), h = hash(k), hit = checkPass(k) || KEYS.find(k => timingSafeEqual(k.h, h)), p = ws.entry?.room.players.get(ws.pid);
  if (!hit) {
    // an old or cancelled pass is not a guess, so it does not count towards the limit that a whole house shares. Either way the game is told to forget it
    if (!PASS.test(k) && k.length !== 20) tries.set(ws.ip, [(tries.get(ws.ip)?.[0] || 0) + 1, Date.now() + 600000]); push(ws, JSON.stringify({ t: 'staff', on: false }));
    return PASS.test(k) ? undefined : err(ws, 'That staff key is not right');
  }
  ws.staff = hit.name || p?.name || 'Staff'; ws.level = hit.level; ws.pass = hit.pass || null; if (p) { p.staff = hit.level; ws.entry.room.roster(); }
  // The owner types the real key once. After that the game keeps a pass instead, so the key itself is never stored on a headset
  push(ws, JSON.stringify({ t: 'staff', on: true, name: ws.staff, level: hit.level, key: hit.level === 3 && !hit.pass ? newPass(3) : undefined })); console.warn('staff', JSON.stringify({ at: new Date().toISOString(), staff: ws.staff, action: 'login', level: hit.level }));
}

/** The address that was asked for, or null. Robots ask for all sorts of nonsense, such as "//", and it must never stop the server. */
const address = req => { try { return new URL(req.url, 'http://x'); } catch { return null; } };
const server = http.createServer(async (req, res) => {
  const url = address(req); if (!url) { res.writeHead(400); return res.end(); }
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
    // A video is asked for in pieces. Without this it cannot be played on some headsets and phones
    const part = extname(file) === '.mp4' && /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');
    if (part) {
      const from = +part[1], to = Math.min(part[2] ? +part[2] : body.length - 1, body.length - 1); if (from > to) { res.writeHead(416, { 'content-range': `bytes */${body.length}` }); return res.end(); }
      res.writeHead(206, { 'content-type': 'video/mp4', 'accept-ranges': 'bytes', 'content-range': `bytes ${from}-${to}/${body.length}`, 'content-length': to - from + 1, 'cache-control': 'public, max-age=86400' }); return res.end(req.method === 'HEAD' ? undefined : body.subarray(from, to + 1));
    }
    res.writeHead(200, {
      'content-type': TYPES[extname(file)] || 'application/octet-stream', 'x-content-type-options': 'nosniff',
      'cache-control': vendor ? 'public, max-age=604800' : 'no-cache', 'permissions-policy': 'xr-spatial-tracking=(self), microphone=(self)',
    });
    res.end(req.method === 'HEAD' ? undefined : body);
  } catch { res.writeHead(404, { 'content-type': 'text/plain' }); res.end('Not found'); }
});

const wss = new WebSocketServer({ noServer: true, maxPayload: 4096 });
server.on('upgrade', (req, sock, head) => {
  const ip = ((process.env.TRUST_PROXY || process.env.RENDER) && req.headers['x-forwarded-for']?.split(',')[0].trim()) || req.socket.remoteAddress;
  const bad = address(req)?.pathname !== '/ws' || (ORIGINS.length && !ORIGINS.includes(req.headers.origin))
    || wss.clients.size >= MAX_CLIENTS || (perIp.get(ip) || 0) >= MAX_PER_IP || isBanned(ip);
  sock.on('error', () => {});
  if (bad) { sock.write('HTTP/1.1 403 Forbidden\r\n\r\n'); return sock.destroy(); }
  wss.handleUpgrade(req, sock, head, ws => { ws.ip = ip; wss.emit('connection', ws); });
});
wss.on('connection', ws => {
  perIp.set(ws.ip, (perIp.get(ws.ip) || 0) + 1);
  ws.alive = true; ws.seen = Date.now(); ws.tokens = 60; ws.voice = 40; ws.muted = new Set(); ws.flight = []; ws.got = ws.q = ws.told2 = 0; ws.squeeze = false;
  ws.on('pong', () => { ws.alive = true; });
  ws.on('message', (data, binary) => {
    if (binary) return voice(ws, data);
    if (--ws.tokens < 0) { if (ws.tokens < -200) ws.close(1008, 'Too many messages'); return; }
    let m; try { m = JSON.parse(data); } catch { return; }
    if (!m || typeof m !== 'object') return;
    try {
      if (m.t === 's') { ws.seen = Date.now(); if (Number.isInteger(m.q)) ws.q = m.q; if (Number.isInteger(m.k) && m.k > ws.got) { ws.got = m.k; while (ws.flight.length && ws.flight[0].k <= m.k) ws.flight.shift(); } }
      if (m.t === 'enter') { if (ws.tokens > 8) { ws.tokens -= 8; enter(ws, m); } }
      else if (m.t === 'leave') leave(ws);
      else if (m.t === 'mute') { if (!m.on) ws.muted.delete(m.id); else if (ws.muted.size < 64 && Number.isInteger(m.id)) ws.muted.add(m.id); }
      else if (m.t === 'tune' && ws.gag && m.k !== '') push(ws, JSON.stringify({ t: 'ev', e: 'say', s: 'Staff have muted you' }));
      else if (m.t === 'staff' && m.a === 'login') staffLogin(ws, m.key);
      else if (m.t === 'ping') { push(ws, JSON.stringify({ t: 'pong', c: m.c })); speed(ws, m); }
      else if (m.t === 'oops') { if ((ws.oops = (ws.oops || 0) + 1) <= 4) console.warn('game problem', JSON.stringify({ ver: ws.ver, what: String(m.s || '').replace(/[^\x20-\x7e]/g, ' ').slice(0, 500) })); }
      else ws.entry?.room.handle(ws.pid, m);
    } catch (e) { console.error('message failed', e); }
  });
  ws.on('error', () => {});
  ws.on('close', () => {
    leave(ws);
    const n = (perIp.get(ws.ip) || 1) - 1; n ? perIp.set(ws.ip, n) : perIp.delete(ws.ip);
  });
});

/** How long ago, in ms, the oldest snapshot left that this player has not said they have seen. Old copies of the game never say. */
const age = ws => (ws.got > 0 && ws.flight.length ? Date.now() - ws.flight[0].t : 0);
/** Tells everybody in a room how things stand. Somebody whose connection is slow is told less often, or they would fall further and further behind: what is in the pipe cannot be taken back. */
function tell(e) {
  const k = e.n = (e.n || 0) + 1, now = Date.now(), s = JSON.stringify(e.room.snapshot()); let small = null;
  for (const ws of e.clients.values()) {
    if (ws.readyState !== 1 || ws.bufferedAmount > 16 * 1024) continue; if ((ws.flight.length >= 14 && ws.got > 0 || age(ws) > 700) && now - ws.told2 < 500) continue;
    ws.told2 = now; ws.flight.push({ k, t: now }); if (ws.flight.length > 400) ws.flight.shift();
    if (!ws.squeeze) { ws.send(`{"k":${k},"a":${ws.q},${s.slice(1)}`); continue; }
    small ??= deflateRawSync(s, { level: 3, windowBits: 12, memLevel: 6 }); const b = Buffer.allocUnsafe(10 + small.length); b.writeUInt16LE(0, 0); b.writeInt32LE(k, 2); b.writeInt32LE(ws.q | 0, 6); small.copy(b, 10); ws.send(b, { binary: true });      // speech starts with who is speaking, and nobody is number 0
  }
}

/** Passes one packet of speech to the people close enough to hear it, minus anyone who muted the speaker. */
function voice(ws, data) {
  const e = ws.entry, me = e?.room.players.get(ws.pid);
  if (!me || ws.gag || data.length < 2 || data.length > 600 || --ws.voice < 0) return;
  const out = Buffer.allocUnsafe(data.length + 2); out.writeUInt16LE(ws.pid, 0); data.copy(out, 2);
  for (const [id, to] of e.clients) {
    if (id === ws.pid || to.muted.has(ws.pid) || to.readyState !== 1 || to.bufferedAmount > 16 * 1024 || age(to) > 900) continue;      /* speech that would come too late is not sent at all */
    const p = e.room.players.get(id);
    if (p && (me.mods.has('loud') || Math.hypot(p.x - me.x, p.z - me.z) < VOICE_RANGE)) to.send(out, { binary: true });
  }
}

/** Once a minute, how smoothly a headset is running, so that lag can be found and fixed. No names and no addresses. */
function speed(ws, m) {
  const n = v => (Number.isFinite(v) ? Math.round(v * 10) / 10 : undefined); if (!Number.isFinite(m.f)) return; const w = ws.slow ??= { f: [], ms: [] }; w.f.push(m.f); if (m.ms > 0) w.ms.push(m.ms); if (Date.now() - (ws.told || 0) < 60000 || w.f.length < 5) return; ws.told = Date.now();
  const mid = a => a.sort((x, y) => x - y)[a.length >> 1]; console.warn('speed', JSON.stringify({ ver: ws.ver, fps: n(mid(w.f)), worst: n(w.f[0]), of: n(m.hz), ms: n(mid(w.ms)), behind: n(m.b), send: n(m.x), breaks: n(m.v), wifi: String(m.w || '').slice(0, 3) || undefined, eyes: n(m.e * 100), here: ws.entry?.clients.size, headset: String(m.d || '').replace(/[^\w ]/g, '').slice(0, 24) })); ws.slow = null;
}

let last = performance.now();
const loop = setInterval(() => {
  const now = performance.now(), dt = Math.min(0.25, (now - last) / 1000); last = now;
  const quiet = Date.now(); for (const ws of wss.clients) if (quiet - ws.seen > 120000) { ws.seen = quiet; ws.close(4000, 'Asleep'); }      // a headset that was put down. It comes back by itself when it wakes
  for (const ws of wss.clients) { ws.tokens = Math.min(60, ws.tokens + 45 * dt); ws.voice = Math.min(40, ws.voice + 30 * dt); }
  for (const [code, e] of rooms) {
    if (!e.clients.size) { e.empty += dt; if (e.empty > 20) rooms.delete(code); continue; }
    try { e.room.tick(dt); tell(e); }
    catch (x) { console.error('room', code, x); }
  }
}, TICK * 1000);
const beat = setInterval(() => { for (const [ip, b] of banned) if (b.until < Date.now()) banned.delete(ip); for (const ws of wss.clients) { if (!ws.alive) { ws.terminate(); continue; } ws.alive = false; ws.ping(); } }, 15000);

server.listen(PORT, () => console.log(`Ward Nine is running on http://localhost:${server.address().port}`));
function stop() { clearInterval(loop); clearInterval(beat); for (const ws of wss.clients) ws.close(1012, 'Server restarting'); server.close(() => process.exit(0)); setTimeout(() => process.exit(0), 3000).unref(); }
// One mistake must not throw everybody out. It is written down, and the game goes on
process.on('uncaughtException', e => { console.error('server problem', e); if (!server.listening) process.exit(1); }); process.on('unhandledRejection', e => console.error('server problem', e));
process.on('SIGTERM', stop); process.on('SIGINT', stop);
