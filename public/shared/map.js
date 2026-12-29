// An abandoned underground base: a grid of cells with a ceiling height each (0 = solid), doorways between some cells, and box-shaped props.
// Collision, line of sight and path-finding all live here so the server and the client agree.
export const CELL = 2.8, W = 37, D = 66, MID = 10.5, MX = 12.5;     // MID and MX: the row and the column the main room is centred on
export const VENT = 1.5;               // players fit in the air ducts, monsters do not
const ceil = new Float32Array(W * D);
const H = 3;                           // corridor height

export const ROOMS = [
  { name: 'Main room', x: 10, z: 8, w: 5, d: 5, h: 3.4, wall: 'wall', floor: 'lino', roof: 'ceiling', safe: true },
  { name: 'Cosmetics shop', x: 7, z: 11, w: 3, d: 3, h: 3.2, wall: 'tiles', floor: 'lino', roof: 'ceiling', safe: true },
  { name: 'Cave', x: 15, z: 7, w: 3, d: 3, h: 4.2, wall: 'rock', floor: 'rock', roof: 'rock', safe: true },
  { name: 'Monster room', x: 7, z: 7, w: 3, d: 3, h: 3.4, wall: 'tiles', floor: 'tiles', roof: 'concrete', safe: true },
  { name: 'Barracks', x: 2, z: 1, w: 5, d: 4, h: 3.2, wall: 'wall', floor: 'lino', roof: 'ceiling' },
  { name: 'Turbine hall', x: 9, z: 1, w: 7, d: 4, h: 6.6, wall: 'concrete', floor: 'concrete', roof: 'concrete' },
  { name: 'Control room', x: 19, z: 1, w: 5, d: 4, h: 3.4, wall: 'wall', floor: 'lino', roof: 'ceiling' },
  { name: 'Cold store', x: 1, z: 8, w: 3, d: 4, h: 3.2, wall: 'tiles', floor: 'tiles', roof: 'concrete' },
  { name: 'Loading dock', x: 20, z: 8, w: 4, d: 5, h: 5, wall: 'wall', floor: 'concrete', roof: 'concrete' },
  { name: 'Deep mine', x: 2, z: 16, w: 7, d: 4, h: 4.4, wall: 'rock', floor: 'rock', roof: 'rock' },
  { name: 'Canteen', x: 10, z: 16, w: 5, d: 4, h: 3.4, wall: 'wall', floor: 'lino', roof: 'ceiling' },
  { name: 'Vault', x: 17, z: 16, w: 3, d: 3, h: 3, wall: 'iron', floor: 'concrete', roof: 'concrete' },
  { name: 'Generator room', x: 21, z: 16, w: 3, d: 4, h: 5.2, wall: 'concrete', floor: 'concrete', roof: 'concrete' },
  { name: 'Voting room', x: 10, z: 21, w: 4, d: 2, h: 3.2, wall: 'wall', floor: 'lino', roof: 'ceiling', safe: true },      // no doors: you are brought here by the red button
  { name: 'Staff room', x: 15, z: 11, w: 2, d: 2, h: 3, wall: 'wall', floor: 'lino', roof: 'ceiling', safe: true, staff: true },
  // The east wing
  { name: 'Atrium', x: 29, z: 8, w: 5, d: 5, h: 7.4, wall: 'wall', floor: 'lino', roof: 'concrete' },
  { name: 'Operating theatre', x: 26, z: 1, w: 4, d: 4, h: 3.6, wall: 'tiles', floor: 'tiles', roof: 'ceiling' },
  { name: 'Chapel', x: 32, z: 0, w: 4, d: 5, h: 5.4, wall: 'plaster', floor: 'wood', roof: 'wood' },
  { name: 'Morgue', x: 25, z: 16, w: 4, d: 4, h: 3.2, wall: 'tiles', floor: 'concrete', roof: 'concrete' },
  { name: 'Laundry', x: 30, z: 16, w: 3, d: 4, h: 3.4, wall: 'wall', floor: 'tiles', roof: 'ceiling' },
  { name: 'Nursery', x: 34, z: 16, w: 3, d: 5, h: 3.2, wall: 'wall', floor: 'lino', roof: 'ceiling' },
  // The other hunting grounds, a long way south. You only get there by starting a round on them.
  { name: 'Depot', x: 1, z: 24, w: 11, d: 11, h: 5.6, wall: 'concrete', floor: 'concrete', roof: 'concrete' },
  { name: 'Depot office', x: 2, z: 36, w: 4, d: 3, h: 3, wall: 'wall', floor: 'lino', roof: 'ceiling' },
  { name: 'Staff booth', x: 10, z: 36, w: 2, d: 2, h: 2.8, wall: 'wall', floor: 'lino', roof: 'ceiling', safe: true, staff: true },
  { name: 'Cistern', x: 15, z: 24, w: 4, d: 4, h: 4.6, wall: 'rock', floor: 'concrete', roof: 'rock' },
  { name: 'Pump room', x: 20, z: 38, w: 5, d: 5, h: 4.2, wall: 'concrete', floor: 'concrete', roof: 'concrete' },
  { name: 'Sump', x: 15, z: 38, w: 4, d: 5, h: 3.6, wall: 'rock', floor: 'concrete', roof: 'rock' },
  { name: 'Staff booth', x: 18, z: 33, w: 2, d: 2, h: 2.8, wall: 'wall', floor: 'lino', roof: 'ceiling', safe: true, staff: true },
  // The hall for the Flooded mode. The game builds what you see of it itself (Scripts/Extras.cs): it is not in the baked building
  { name: 'Flooded ward', x: 27, z: 25, w: 9, d: 7, h: 5, wall: 'tiles', floor: 'tiles', roof: 'concrete' },
  // The Backrooms, far away from everything. The game builds what you see of these too (Scripts/Backrooms.cs)
  { name: 'Backrooms', x: 1, z: 46, w: 26, d: 18, h: 2.7, wall: 'plaster', floor: 'carpet', roof: 'ceiling' },
];
const HALLS = [
  [12, 26, 1, 1, H], [12, 33, 1, 1, H], [13, 26, 1, 8, H], [3, 35, 1, 1, H], [10, 35, 1, 1, H], [6, 37, 3, 1, VENT], [8, 35, 1, 2, VENT],            // depot
  [19, 25, 6, 1, 2.8], [24, 26, 1, 12, 2.8], [21, 26, 1, 12, 2.8], [16, 28, 1, 10, 2.8], [17, 30, 7, 1, 2.8], [20, 33, 1, 1, 2.8], [19, 40, 1, 1, 2.8], [22, 35, 2, 1, VENT],     // tunnels
  [4, 6, 19, 1, H], [5, 14, 18, 1, H], [5, 7, 1, 7, H], [18, 7, 1, 7, H],        // the ring
  [12, 7, 1, 1, H], [12, 13, 1, 1, H], [6, 10, 4, 1, H], [15, 10, 3, 1, H],      // ways out of the main room
  [4, 5, 1, 1, H], [12, 5, 1, 1, H], [20, 5, 1, 1, H], [4, 9, 1, 1, H], [19, 10, 1, 1, H], [5, 15, 1, 1, H], [12, 15, 1, 1, H], [18, 15, 1, 1, H], [22, 15, 1, 1, H],
  [22, 7, 1, 1, H], [22, 13, 1, 1, H],
  [24, 10, 1, 1, H],                                                              // outside: the way home
  [23, 6, 13, 1, H], [23, 14, 13, 1, H], [27, 7, 1, 7, H], [35, 7, 1, 7, H],      // the east wing's own ring
  [31, 7, 1, 1, H], [31, 13, 1, 1, H], [28, 10, 1, 1, H], [34, 10, 1, 1, H], [28, 5, 1, 1, H], [33, 5, 1, 1, H], [26, 15, 1, 1, H], [31, 15, 1, 1, H], [35, 15, 1, 1, H],
  [30, 3, 2, 1, VENT], [29, 18, 1, 1, VENT], [33, 17, 1, 1, VENT],
  [7, 2, 2, 1, VENT], [16, 3, 3, 1, VENT], [9, 18, 1, 1, VENT], [4, 11, 1, 1, VENT],
];
const roomOf = new Int8Array(W * D).fill(-1);
function fill(x, z, w, d, h, r = -1) { for (let j = z; j < z + d; j++) for (let i = x; i < x + w; i++) { ceil[j * W + i] = h; roomOf[j * W + i] = r; } }
for (const [x, z, w, d, h] of HALLS) fill(x, z, w, d, h);
ROOMS.forEach((r, n) => fill(r.x, r.z, r.w, r.d, r.h, n));

/** Under the ground. A cell can have a second space below its floor: { y0, y1: the floor at its near and far edge along dir, c: the roof, dir }.
 *  With open set there is no floor above it, so the two are one: that is the slope down from the cave. Everything down here is safe. */
export const LOW = new Map();
const roofy = (i, j) => ((i * 7 + j * 13) % 5) * 0.32;
{ const low = (i, j, y0, y1, c, dir = 'x', open = false) => LOW.set(j * W + i, { y0, y1, c, dir, open });
  low(16, 8, 0, -2, 99, 'x', true); low(17, 8, -2, -4, 99, 'x', true); low(18, 8, -4, -5.5, -1.4); low(19, 8, -5.5, -7, -1.4);
  const out = new Set(['19,3', '19,4', '23,3', '19,12', '23,12', '21,6', '22,10', '17,15', '23,15', '17,20', '19,17', '21,18']), up = { '22,3': -5.7, '22,4': -5.7, '23,4': -5.7, '22,12': -5.9, '23,11': -5.9, '22,19': -7.7, '22,20': -7.7, '21,20': -7.7, '23,20': -6.5 };
  for (let j = 3; j <= 12; j++) for (let i = 19; i <= 23; i++) if (!out.has(i + ',' + j) && !(i === 19 && j === 8)) { const f = up[i + ',' + j] ?? -7; low(i, j, f, f, -1.3 - roofy(i, j)); }      // the great cavern
  low(21, 13, -7, -8, -3.6, 'z'); low(21, 14, -8, -9, -4.6, 'z');
  for (let j = 15; j <= 20; j++) for (let i = 17; i <= 23; i++) if (!out.has(i + ',' + j)) { const f = up[i + ',' + j] ?? -9; low(i, j, f, f, -2.8 - roofy(i, j)); }                          // the lower cavern
  low(16, 18, -9, -9, -6); low(15, 18, -9, -9, -6.2);
  for (let j = 17; j <= 19; j++) for (let i = 12; i <= 14; i++) low(i, j, -9, -9, -4.6 - roofy(i, j));
  // behind the gate in the crystal room: the red cave, for level 15 and up
  const cut = new Set(['11,11', '15,11', '11,15']), step = { '12,11': -9.4, '13,11': -9.4, '14,11': -9.4, '11,13': -10.2, '15,12': -9.9, '15,15': -10.4 };
  low(13, 16, -11, -9, -6.5, 'z');
  for (let j = 11; j <= 15; j++) for (let i = 11; i <= 15; i++) if (!cut.has(i + ',' + j)) { const f = step[i + ',' + j] ?? -11; low(i, j, f, f, -4.4 - roofy(i, j)); } }                                                                                   // the crystal room
export const UNDER = -0.9;                                             // lower than this is under the ground
const lowAt = (i, j) => (i < 0 || j < 0 || i >= W || j >= D ? undefined : LOW.get(j * W + i));
const lowY = (L, i, j, x, z) => { const t = L.dir === 'x' ? x / CELL + MX - i : z / CELL + MID - j; return L.y0 + (L.y1 - L.y0) * Math.max(0, Math.min(1, t)); };
/** Is this point in open air, above the ground or under it? slack forgives a little. */
export function openAt(x, y, z, slack = 0.05) {
  const i = toI(x), j = toJ(z), h = ceilAt(i, j), L = lowAt(i, j);
  if (h && y > -slack && y < h + slack) return true;
  return !!L && y > lowY(L, i, j, x, z) - slack && y < (L.open ? h : L.c) + slack;
}
/** The same, but a head pressed into a hollow of uneven rock still counts as being in the open. */
export const nearOpen = (x, y, z, slack) => openAt(x, y, z, slack) || openAt(x + 0.2, y, z, slack) || openAt(x - 0.2, y, z, slack) || openAt(x, y, z + 0.2, slack) || openAt(x, y, z - 0.2, slack);
export const cellX = i => (i + 0.5 - MX) * CELL;
export const cellZ = j => (j + 0.5 - MID) * CELL;
export const toI = x => Math.floor(x / CELL + MX);
export const toJ = z => Math.floor(z / CELL + MID);
export const ceilAt = (i, j) => (i < 0 || j < 0 || i >= W || j >= D ? 0 : ceil[j * W + i]);
export const roomIn = (i, j) => (ceilAt(i, j) ? ROOMS[roomOf[j * W + i]] : undefined);
/** The cave behind the gate, and the level it takes to get in. */
export const RED_LEVEL = 15;
export const inRed = (x, y, z) => { const i = toI(x), j = toJ(z); return y < -4 && i >= 11 && i <= 15 && j >= 11 && j <= 16 && LOW.has(j * W + i) && z < cellZ(16) + CELL / 2 - 0.35; };
export const RED_GATE = { x0: cellX(13) - 1.7, x1: cellX(13) + 1.7, y0: -9.4, y1: -6.2, z0: cellZ(16) + CELL / 2 - 0.06, z1: cellZ(16) + CELL / 2 + 0.06 };
export const roomAt = (x, z, y = 1) => { if (y < UNDER) return 'Cave'; const i = toI(x), j = toJ(z); return roomIn(i, j)?.name || (i === 24 && j === 10 ? 'Outside' : ceilAt(i, j) === VENT ? 'Air duct' : j > 22 && i > 14 ? 'Tunnel' : 'Corridor'); };
/** The main room is the safe zone: monsters cannot enter it or reach into it. */
export const isSafe = (x, z, y = 1) => y < UNDER || !!roomIn(toI(x), toJ(z))?.safe;

// ---------- props: { k: material, min corner x0,y0,z0, max corner x1,y1,z1 }
export const props = [];
function box(k, x, y, z, sx, sy, sz) {     // x,z centre; y is the underside
  const b = { k, x0: x - sx / 2, x1: x + sx / 2, y0: y, y1: y + sy, z0: z - sz / 2, z1: z + sz / 2 };
  props.push(b);
  return b;
}
const at = (i, j, ox = 0, oz = 0) => [cellX(i) + ox, cellZ(j) + oz];
/** A box beside a cell's centre. swap turns it a quarter turn. */
/** Models to show: { m: name, x, y, z, r: quarter turns, s: scale }. Collision comes from the boxes, looks from these. */
export const models = [];
const mdl = (m, i, j, ox, oz, y = 0, r = 0, s = 1) => { const [x, z] = at(i, j, ox, oz); models.push({ m, x, y, z, r, s }); };
function put(k, i, j, ox, oz, y, sx, sy, sz, swap) { const [x, z] = at(i, j, ox, oz); return swap ? box(k, x, y, z, sz, sy, sx) : box(k, x, y, z, sx, sy, sz); }

// ---------- doorways. A door sits on the edge between a cell and the next one along x ('x') or z ('z').
export const GAP = 0.78, LINTEL = 2.25;
const doors = new Map(), edge = (i, j, a, b) => Math.min(j * W + i, b * W + a) * 2 + (i === a ? 1 : 0);
function door(i, j, dir) {
  const [a, b] = dir === 'x' ? [i + 1, j] : [i, j + 1], h = Math.max(ceilAt(i, j), ceilAt(a, b)), side = CELL / 2 - GAP;
  const x = dir === 'x' ? cellX(i) + CELL / 2 : cellX(i), z = dir === 'z' ? cellZ(j) + CELL / 2 : cellZ(j), t = 0.18;
  for (const s of [-1, 1]) dir === 'x' ? box('wall', x, 0, z + s * (GAP + side / 2), t, h, side) : box('wall', x + s * (GAP + side / 2), 0, z, side, h, t);
  dir === 'x' ? box('wall', x, LINTEL, z, t, h - LINTEL, GAP * 2) : box('wall', x, LINTEL, z, GAP * 2, h - LINTEL, t);
  const d = { x, z, dir, i, j }; doors.set(edge(i, j, a, b), d); return d;
}
const plate = d => (d.dir === 'x' ? { k: 'metal', x0: d.x - 0.05, x1: d.x + 0.05, y0: 0, y1: LINTEL, z0: d.z - GAP, z1: d.z + GAP } : { k: 'metal', x0: d.x - GAP, x1: d.x + GAP, y0: 0, y1: LINTEL, z0: d.z - 0.05, z1: d.z + 0.05 });
/** Doorways of the safe zone. They stand open to players and are always shut to monsters. */
export const SAFE_DOORS = [door(12, 7, 'z'), door(12, 12, 'z'), door(9, 10, 'x'), door(14, 10, 'x')].map(d => ({ ...d, ...plate(d) }));
const D1 = {
  barracks: door(4, 4, 'z'), turbine: door(12, 4, 'z'), control: door(20, 4, 'z'), cold: door(3, 9, 'x'), mine: door(5, 15, 'z'), canteen: door(12, 15, 'z'), generator: door(22, 15, 'z'),
  dp1: door(11, 26, 'x'), dp2: door(11, 33, 'x'), office: door(3, 35, 'z'), pump1: door(21, 37, 'z'), pump2: door(24, 37, 'z'), sump: door(19, 40, 'x'),
  east1: door(24, 6, 'x'), east2: door(24, 14, 'x'), atriumN: door(31, 7, 'z'), atriumS: door(31, 12, 'z'), atriumW: door(28, 10, 'x'), atriumE: door(33, 10, 'x'), theatre: door(28, 4, 'z'), chapel: door(33, 4, 'z'), morgue: door(26, 15, 'z'), laundry: door(31, 15, 'z'), nursery: door(35, 15, 'z'), e1: door(31, 6, 'x'), e2: door(29, 14, 'x'),
  dockW: door(19, 10, 'x'), dockN: door(22, 7, 'z'), dockS: door(22, 12, 'z'), a: door(8, 6, 'x'), b: door(16, 6, 'x'), c: door(9, 14, 'x'), d: door(15, 14, 'x'),
};
export const DOORS = Object.values(D1);
/** The vault. It opens when somebody brings the keycard to it. */
export const VAULT = { ...door(18, 15, 'z') }; Object.assign(VAULT, plate(VAULT));
/** The shutter to the outside. It rises when all the fuses are in. */
export const EXIT = { ...door(23, 10, 'x') }; Object.assign(EXIT, plate(EXIT));
export const outside = (x, z) => toI(x) === 24 && toJ(z) === 10;

/** Only staff can open these: one off the main room, one on each of the other maps. */
export const STAFF_DOORS = [door(14, 12, 'x'), door(10, 35, 'z'), door(19, 33, 'x')].map(d => ({ ...d, ...plate(d) }));
export const MONSTER_DOOR = door(9, 8, 'x');
export const WARDROBE_DOOR = door(9, 12, 'x'), DIG_DOOR = door(14, 8, 'x');
// Rooms that sit right against a corridor need real walls: every edge out of them except the door.
const shut = new Set();
for (const q of ROOMS.filter(r => r.safe && r.name !== 'Main room')) {
  for (let j = q.z; j < q.z + q.d; j++) for (let i = q.x; i < q.x + q.w; i++) for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) {
    const e = edge(i, j, a, b); if (!ceilAt(a, b) || roomIn(a, b) === q || doors.has(e) || shut.has(e)) continue;
    shut.add(e); const h = Math.max(ceilAt(i, j), ceilAt(a, b)), x = (cellX(i) + cellX(a)) / 2, z = (cellZ(j) + cellZ(b)) / 2; box('wall', x, 0, z, i === a ? CELL : 0.18, h, i === a ? 0.18 : CELL);
  }
}
export const SHUT = shut;

// ---------- the Backrooms: rooms inside rooms, all alike. Worked out from a fixed seed, so that it is the same maze every time
export const BACK = { x: 1, z: 46, w: 26, d: 18, h: 2.7, pillars: [], lamps: [] };
{ let s = 90210; const rnd = () => ((s = (s * 48271) % 2147483647) / 2147483647), int = (a, b) => a + Math.floor(rnd() * (b - a + 1)), walls = new Map(), key = (i, j, a, b) => edge(i, j, a, b);
  const wall = (i, j, a, b) => walls.set(key(i, j, a, b), [i, j, a, b]);
  const split = (x, z, w, d) => {
    if (w * d <= int(9, 26) || (w < 4 && d < 4)) return; const across = w > d ? true : w < d ? false : rnd() < 0.5;
    if (across) { const c = int(2, w - 2), gaps = new Set([int(0, d - 1)]); for (let k = 0; k < d; k++) if (rnd() < 0.2) gaps.add(k); for (let k = 0; k < d; k++) if (!gaps.has(k)) wall(x + c - 1, z + k, x + c, z + k); split(x, z, c, d); split(x + c, z, w - c, d); }
    else { const c = int(2, d - 2), gaps = new Set([int(0, w - 1)]); for (let k = 0; k < w; k++) if (rnd() < 0.2) gaps.add(k); for (let k = 0; k < w; k++) if (!gaps.has(k)) wall(x + k, z + c - 1, x + k, z + c); split(x, z, w, c); split(x, z + c, w, d - c); }
  };
  split(BACK.x, BACK.z, BACK.w, BACK.d);
  const inside = (i, j) => i >= BACK.x && j >= BACK.z && i < BACK.x + BACK.w && j < BACK.z + BACK.d, touches = (i, j) => [[i, j, i + 1, j], [i, j + 1, i + 1, j + 1], [i, j, i, j + 1], [i + 1, j, i + 1, j + 1]].some(e => walls.has(key(...e)));      // any wall at the corner where four squares meet
  for (let j = BACK.z; j < BACK.z + BACK.d - 1; j++) for (let i = BACK.x; i < BACK.x + BACK.w - 1; i++) if (!touches(i, j)) { if (rnd() < 0.3) wall(...(rnd() < 0.5 ? [i, j, i + 1, j] : [i, j, i, j + 1])); else if (rnd() < 0.42) { const x = cellX(i) + CELL / 2, z = cellZ(j) + CELL / 2; box('back', x, 0, z, 0.56, BACK.h, 0.56); BACK.pillars.push([x, z]); } }
  { const seen = new Set(), todo = []; const go = (i, j) => { const k = j * W + i; if (inside(i, j) && !seen.has(k)) { seen.add(k); todo.push([i, j]); } }; const flood = () => { while (todo.length) { const [i, j] = todo.pop(); for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) if (!walls.has(key(i, j, a, b))) go(a, b); } };      // knock a hole into anything that was closed off
    go(BACK.x, BACK.z); flood(); for (const [k, [i, j, a, b]] of [...walls]) if (seen.has(j * W + i) !== seen.has(b * W + a)) { walls.delete(k); go(i, j); go(a, b); flood(); } }
  for (const [k, [i, j, a, b]] of walls) { shut.add(k); const x = (cellX(i) + cellX(a)) / 2, z = (cellZ(j) + cellZ(b)) / 2; box('back', x, 0, z, i === a ? CELL + 0.2 : 0.2, BACK.h, i === a ? 0.2 : CELL + 0.2); }
  BACK.walls = [...walls.values()];
  for (let j = BACK.z; j < BACK.z + BACK.d; j++) for (let i = BACK.x; i < BACK.x + BACK.w; i++) if ((i + j) % 2 === 0) { const dark = Math.hypot(i - 21, j - 50) < 2.6 || Math.hypot(i - 6, j - 59) < 2.4; if (dark || rnd() < 0.07) continue; BACK.lamps.push([i, j, rnd() < 0.12 ? 1 : 0]); }      // two places where the lights have gone
  // things on the walls: switches for the power, and ways out. x and z are on the face of the wall; r is the way they face
  const face = (i, j, side) => { const [dx, dz, r] = [[0, -1, 0], [-1, 0, 1], [0, 1, 2], [1, 0, 3]][side], out = !inside(i + dx, j + dz) || walls.has(key(i, j, i + dx, j + dz)), t = inside(i + dx, j + dz) ? 0.1 : 0; return out ? { x: cellX(i) + dx * (CELL / 2 - t), z: cellZ(j) + dz * (CELL / 2 - t), r, i, j } : null; };
  BACK.switches = []; for (let n = 0; n < 900 && BACK.switches.length < 14; n++) { const f = face(int(BACK.x, BACK.x + BACK.w - 1), int(BACK.z, BACK.z + BACK.d - 1), int(0, 3)); if (f && !BACK.switches.some(q => Math.hypot(q.x - f.x, q.z - f.z) < 11)) BACK.switches.push({ ...f, y: 1.25 }); }
  BACK.exits = [[1, 55, 1], [26, 54, 3], [13, 46, 0], [14, 63, 2]].map(([i, j, side]) => ({ ...face(i, j, side), y: 0 })); }

// ---------- furniture. Plenty of it is there to be grabbed, climbed and hidden behind. Kind 'x' is collision only.
const spotAt = (i, j, ox, y, oz, r = 0) => { const [x, z] = at(i, j, ox, oz); return { x, y, z, r }; };
export const BREAKER = spotAt(10, 11, -0.95, 1.2, 0, 1);
put('x', 10, 11, -0.95, 0, 0, 0.7, 1.75, 1.5); mdl('generator', 10, 11, -0.95, 0, 0, 1);
export const COMPUTER = spotAt(11, 8, 0.7, 0.78, -0.92, 0);
put('x', 11, 8, 0.7, -0.92, 0, 1.7, 0.76, 0.72); put('x', 11, 8, 0.7, -1.05, 0.76, 0.62, 0.55, 0.42); mdl('desk', 11, 8, 0.7, -0.92); mdl('computer', 11, 8, 0.7, -0.97, 0.77);
export const NIGHT_BOARD = spotAt(12, 12, -1.9, 1.9, 1.36, 2);
export const MONSTER_BOARD = spotAt(7, 8, -1.32, 1.35, 0, 1);
/** Press this to play as the monster. */
export const MONSTER_BUTTON = spotAt(8, 8, 0.75, 1, 0, 1); put('x', 8, 8, 0.75, 0, 0, 0.5, 0.95, 0.5); mdl('pedestal', 8, 8, 0.75, 0, 0, 1);
/** Where people choose the next round: maps on one wall, modes on the other, a way back, and a clock. */
const vx = cellX(11) + 1.4, vz = cellZ(21) + 1.4;
export const VOTE = { maps: [-4.05, -1.35, 1.35, 4.05].map(o => ({ x: vx + o, y: 1.55, z: vz - 2.78, r: 0 })), modes: [-4.6, -2.76, -0.92, 0.92, 2.76, 4.6].map(o => ({ x: vx + o, y: 1.55, z: vz + 2.78, r: 2 })), leave: { x: vx - 5.58, y: 1.3, z: vz, r: 1 }, clock: { x: vx + 5.58, y: 1.75, z: vz, r: 3 },
  spawns: [[-1.8, -0.9], [0, -0.9], [1.8, -0.9], [-1.8, 0.9], [0, 0.9], [1.8, 0.9]].map(([x, z]) => ({ x: vx + x, y: 1, z: vz + z })) };
export const NOTICE_BOARD = spotAt(10, 8, 0.4, 1.7, -1.36, 0); mdl('noticeboard', 10, 8, 0.4, -1.38, 1.7, 0);
export const MOD_SHOP = spotAt(14, 9, 0.9, 1.1, 0.9, 3); put('x', 14, 9, 0.95, 0.9, 0, 0.7, 1.9, 1.5); mdl('modmachine', 14, 9, 0.95, 0.9, 0, 3);
const gurney = (i, j, ox, oz, swap) => { put('x', i, j, ox, oz, 0.5, 1.95, 0.3, 0.72, swap); for (const s of [-1, 1]) swap ? put('x', i, j, ox, oz + s * 0.75, 0, 0.6, 0.5, 0.07) : put('x', i, j, ox + s * 0.75, oz, 0, 0.07, 0.5, 0.6); mdl('gurney', i, j, ox, oz, 0, swap ? 1 : 0); };
const bed = (i, j, ox, oz, s = 1) => { put('x', i, j, ox, oz, 0.3, 0.9, 0.3, 1.9); put('x', i, j, ox, oz - s * 0.95, 0, 0.9, 1.05, 0.06); put('x', i, j, ox, oz + s * 0.95, 0, 0.9, 0.7, 0.06); mdl('bed', i, j, ox, oz, 0, s > 0 ? 0 : 2); };
const locker = (i, j, ox, oz, n = 1, r = 0) => { put('x', i, j, ox, oz, 0, 0.6 * n, 1.95, 0.5, r % 2); for (let k = 0; k < n; k++) { const o = (k - (n - 1) / 2) * 0.6; r % 2 ? mdl('locker', i, j, ox, oz + o, 0, r) : mdl('locker', i, j, ox + o, oz, 0, r); } };
const shelf = (i, j, ox, oz, swap) => { for (const y of [0.1, 0.72, 1.34, 1.96]) put('x', i, j, ox, oz, y, 1.8, 0.05, 0.5, swap); for (const s of [-1, 1]) swap ? put('x', i, j, ox, oz + s * 0.9, 0, 0.5, 2.05, 0.05) : put('x', i, j, ox + s * 0.9, oz, 0, 0.05, 2.05, 0.5); mdl('shelf', i, j, ox, oz, 0, swap ? 1 : 0); };
const crate = (i, j, ox, oz, s = 0.9, y = 0) => { put('x', i, j, ox, oz, y, s, s, s); mdl('crate', i, j, ox, oz, y, 0, s); };
const chair = (i, j, ox, oz, r) => { put('x', i, j, ox, oz, 0.4, 0.44, 0.08, 0.44); mdl('chair', i, j, ox, oz, 0, r); };
const table = (i, j, ox, oz, swap) => { put('x', i, j, ox, oz, 0.76, 0.76, 0.12, 2, swap); put('x', i, j, ox, oz, 0, 0.4, 0.76, 0.6, swap); mdl('slab', i, j, ox, oz, 0, swap ? 1 : 0); };
const counter = (i, j, ox, oz, swap) => { put('x', i, j, ox, oz, 0, 2.4, 0.92, 0.8, swap); mdl('counter', i, j, ox, oz, 0, swap ? 1 : 0); };
const barrel = (i, j, ox, oz) => { put('x', i, j, ox, oz, 0, 0.56, 0.88, 0.56); mdl('barrel', i, j, ox, oz); };

// More hospital: things to climb over, hide behind and worry about
const bench = (i, j, ox, oz, r) => { put('x', i, j, ox, oz, 0.36, 1.86, 0.1, 0.5, r % 2); const [fx, fz] = [[0, 1], [1, 0], [0, -1], [-1, 0]][r]; put('x', i, j, ox - fx * 0.21, oz - fz * 0.21, 0.46, 1.8, 0.46, 0.08, r % 2); mdl('bench', i, j, ox, oz, 0, r); };
const wheelchair = (i, j, ox, oz, r) => { put('x', i, j, ox, oz, 0, 0.6, 0.5, 0.6); const [fx, fz] = [[0, 1], [1, 0], [0, -1], [-1, 0]][r]; put('x', i, j, ox - fx * 0.2, oz - fz * 0.2, 0.5, 0.46, 0.48, 0.08, r % 2); mdl('wheelchair', i, j, ox, oz, 0, r); };
const drip = (i, j, ox, oz, r = 0) => { put('x', i, j, ox, oz, 0, 0.1, 1.9, 0.1); mdl('dripstand', i, j, ox, oz, 0, r); };
const foldscreen = (i, j, ox, oz, r) => { put('x', i, j, ox, oz, 0, 1.76, 1.72, 0.1, r % 2); mdl('foldscreen', i, j, ox, oz, 0, r); };
const curtain = (i, j, ox, oz, r) => { put('x', i, j, ox, oz, 0.35, 1.7, 1.9, 0.06, r % 2); mdl('curtain', i, j, ox, oz, 0, r); };
const trolley = (i, j, ox, oz, r = 0) => { put('x', i, j, ox, oz, 0, 0.74, 0.9, 0.48, r % 2); mdl('trolley', i, j, ox, oz, 0, r); };
const sink = (i, j, ox, oz, r) => { const [fx, fz] = [[0, 1], [1, 0], [0, -1], [-1, 0]][r]; put('x', i, j, ox + fx * 0.23, oz + fz * 0.23, 0.72, 0.58, 0.2, 0.44, r % 2); mdl('sink', i, j, ox, oz, 0, r); };
const bin = (i, j, ox, oz) => { put('x', i, j, ox, oz, 0, 0.3, 0.55, 0.3); mdl('bin', i, j, ox, oz); };
const clock = (i, j, ox, y, oz, r) => mdl('wallclock', i, j, ox, oz, y, r), papers = (i, j, ox, oz, r = 0) => mdl('papers', i, j, ox, oz, 0, r);
// Main room
drip(10, 9, -0.2, -1.05); trolley(10, 9, -0.95, -1.5); foldscreen(10, 9, 0.28, -0.35, 1); wheelchair(10, 8, 0.75, -0.75, 0); sink(13, 12, -1.22, 1.3, 2); bin(11, 8, -0.4, -1.12); clock(12, 8, 1.62, 2.3, -1.31, 0); papers(11, 8, 0.7, -0.1, 1); papers(14, 9, -0.6, -0.9);
// Corridors
bench(16, 6, -0.4, 1.02, 2); drip(11, 6, -0.95, -1.05); wheelchair(11, 6, -0.2, -0.95, 0); papers(8, 6, 0.2, 0.3); papers(17, 6, -0.4, -0.5, 2); trolley(6, 6, 0.6, -1.05); clock(10, 6, 0, 2.15, -1.37, 0); bin(21, 6, 0.4, 1.12);
bench(10, 14, 0.4, -1.02, 0); wheelchair(16, 14, 0.2, 0.9, 2); drip(13, 14, 0.6, 1.1); papers(11, 14, 0.4, 0.4, 1); papers(20, 14, -0.3, 0.1); trolley(19, 14, 0.5, 1.05); papers(5, 9, 0.2, 0.5, 3); wheelchair(5, 11, -0.9, 0.4, 1); drip(18, 10, 1.05, -0.4); foldscreen(18, 11, 0.95, 0.2, 1); clock(7, 14, 0.5, 2.15, -1.37, 0);
// The ward: curtains between the beds
curtain(2, 1, 0.98, -0.35, 1); curtain(4, 1, -0.5, -0.35, 1); curtain(5, 1, 1.68, -0.35, 1); drip(3, 1, -0.35, -1.1); drip(6, 1, -0.15, -1.1); trolley(5, 1, -0.85, -1.05); wheelchair(3, 4, -0.5, 0.75, 2); foldscreen(6, 3, -0.2, 0.75, 0); sink(2, 3, -1.31, 0.6, 1); clock(4, 1, 0.2, 2.35, -1.37, 0); papers(4, 3, 0.3, 0.2); papers(3, 2, -0.2, 0.8, 1); bin(5, 4, -0.3, 1.1);
// Control room, cold store, canteen, loading dock
clock(21, 1, 0, 2.4, -1.37, 0); bin(23, 1, 0.9, -1.0); papers(21, 2, 0.4, 0.9); papers(22, 3, -0.5, -0.4, 2); trolley(2, 9, 0.8, 1.0, 1); sink(1, 10, -1.31, 0.4, 1); drip(3, 10, 0.95, 1.0);
clock(11, 16, 0.2, 2.3, -1.37, 0); bin(12, 19, -0.1, 1.1); bench(10, 16, -0.2, -1.0, 0); papers(12, 18, 0.2, 0.9, 1); wheelchair(21, 12, 0.95, 0.9, 2); gurney(23, 9, -0.25, -1.0); papers(22, 12, -0.2, 0);
// Staff room and the depot's office
clock(15, 11, 0, 2.4, -1.31, 0); bin(16, 12, 1.0, 1.05); clock(3, 36, 0.4, 2.3, -1.37, 0); bin(5, 38, 0.9, 1.0); papers(3, 37, 0.5, 0.2); papers(4, 38, -1.0, -0.2, 2); wheelchair(2, 38, -0.78, 0.78, 1);

// Be the Monster
chair(9, 7, 0.6, -0.95, 0); locker(9, 9, 0.2, 1.12, 2, 2); barrel(7, 9, -0.95, 0.95); crate(7, 7, -0.9, -0.9, 0.8);
// The keycard lies on one of these little crates
const KEY_CRATES = [[21, 2, 0.95, 0.2], [6, 2, 0.95, 0.3], [2, 9, -0.95, 0.4], [14, 18, 0.95, 0.4], [9, 2, -0.95, 0.4]];
// Main room
box('plaster', 0, 2.95, cellZ(9) + 0.7, CELL * 5, 0.45, 0.6);                                   // the dropped beam
for (const i of [10, 13]) put('plaster', i, 9, 1.4, 0.7, 0, 0.5, 2.96, 0.5);
shelf(13, 8, 0.6, -1.03); locker(14, 8, -0.4, -1.04, 1);
bench(13, 12, 0.5, 0.95, 2); gurney(14, 12, 0.05, 0.9); bed(10, 9, -0.8, -0.15);
/** Loot goes in here and comes out as scrap. */
export const SMELTER = spotAt(10, 12, 0.35, 1, 0.84, 2); put('x', 10, 12, 0.35, 0.84, 0, 1.2, 1.7, 0.95); mdl('smelter', 10, 12, 0.35, 0.84, 0, 2); locker(11, 12, -0.65, 1.04, 2, 2);
/** Ore from the cave and the mine is weighed here and turned into gems. */
export const EXCHANGE = spotAt(15, 9, -0.9, 1, 0.35, 1); put('x', 15, 9, -0.92, 0.35, 0, 0.75, 1.5, 1.1); mdl('exchange', 15, 9, -0.92, 0.35, 0, 1);
export const PIPES = [                                                                          // runs of pipe: from, to, radius
  [cellX(10) - 1.2, 2.55, cellZ(11), cellX(10) - 1.2, 2.55, cellZ(8) - 1.3, 0.1], [cellX(10) - 1.2, 1.7, cellZ(11), cellX(10) - 1.2, 2.55, cellZ(11), 0.1], [cellX(10) - 1.2, 2.8, cellZ(8) - 1.2, cellX(14) + 1.3, 2.8, cellZ(8) - 1.2, 0.07],
];
for (const [j, a, b] of [[6, 4, 35], [14, 5, 35]]) PIPES.push([cellX(a) - 1.3, 2.58, cellZ(j) - 1.05, cellX(b) + 1.3, 2.58, cellZ(j) - 1.05, 0.075], [cellX(a) - 1.3, 2.72, cellZ(j) + 1.12, cellX(b) + 1.3, 2.72, cellZ(j) + 1.12, 0.05]);
for (const i of [5, 18, 27, 35]) PIPES.push([cellX(i) + 1.05, 2.58, cellZ(7) - 1.3, cellX(i) + 1.05, 2.58, cellZ(13) + 1.3, 0.075]);
PIPES.push([cellX(9) - 1.3, 3.6, cellZ(1) - 1.2, cellX(15) + 1.3, 3.6, cellZ(1) - 1.2, 0.16], [cellX(9) - 1.3, 4.1, cellZ(1) - 1.25, cellX(15) + 1.3, 4.1, cellZ(1) - 1.25, 0.09], [cellX(21) - 1.3, 2.1, cellZ(19) + 1.1, cellX(23) + 1.3, 2.1, cellZ(19) + 1.1, 0.12]);
// Cosmetics shop: shelves of things to buy on three walls, a mirror, and three dummies wearing the good stuff
export const DISPLAYS = [];
{ const put1 = (slot, n, x, y, z, r) => DISPLAYS.push({ slot, n, x, y, z, r }), X0 = cellX(7) - 1.4, X1 = cellX(9) + 1.4, Z0 = cellZ(11) - 1.4, Z1 = cellZ(13) + 1.4;
  for (const y of [0.85, 1.5]) { box('wood', (X0 + X1) / 2, y - 0.05, Z0 + 0.2, 7.2, 0.05, 0.42); box('wood', X0 + 0.2, y - 0.05, (Z0 + Z1) / 2 + 0.2, 0.42, 0.05, 6.4); }
  box('wood', X0 + 2.7, 0.92, Z1 - 0.17, 3.9, 0.05, 0.34);
  for (let n = 0; n < 16; n++) put1('hat', n, X0 + 0.95 + (n % 8) * 0.82, n < 8 ? 1.5 : 0.85, Z0 + 0.2, 0);
  for (let n = 0; n < 10; n++) put1('face', n, X0 + 0.2, n < 5 ? 1.5 : 0.85, Z0 + 1.45 + (n % 5) * 0.62, 1);
  for (let n = 0; n < 6; n++) put1('lamp', n, X0 + 0.2, n < 3 ? 1.5 : 0.85, Z0 + 5.0 + (n % 3) * 0.8, 1);
  for (let n = 0; n < 4; n++) put1('skin', n, X0 + 1.3 + n * 0.95, 1.15, Z1 - 0.16, 2); }
export const MIRROR = { x: cellX(9) - 0.25, y: 1.15, z: cellZ(13) + 1.27, r: 2 };
export const DUMMIES = [-1, 0, 1].map(k => spotAt(8, 12, 0.35, 0, k * 1.35, 1)); for (const k of [-1, 0, 1]) put('plaster', 8, 12, 0.35, k * 1.35, 0, 0.7, 0.3, 0.7);
// Dig site: chip ore out of the walls for experience
const ore = (i, j, ox, y, oz, rich, n) => { const [x, z] = at(i, j, ox, oz); return { x, y, z, rich: !!rich, n: n || (rich ? 3 : 1) }; };      // n: how much ore it is worth
export const ORES = [
  ore(16, 7, 0.3, 1.0, -1.22), ore(17, 7, -0.4, 0.6, -1.22), ore(17, 9, 1.22, 0.7, -0.5), ore(16, 9, 0.5, 1.1, 1.22), ore(17, 9, -0.7, 0.6, 1.22), ore(15, 9, 0.75, 0.9, 1.22), ore(15, 7, 0.4, 0.7, -1.22),
  // the great cavern, the lower one, and the crystal room
  ore(19, 5, -1.22, -6.1, 0.2), ore(19, 6, -1.22, -5.6, -0.3), ore(19, 10, -1.22, -6.2, 0.4), ore(20, 3, 0.2, -6.0, -1.22), ore(21, 3, -0.4, -5.5, -1.22), ore(23, 6, 1.22, -6.1, 0), ore(23, 8, 1.22, -5.7, 0.5), ore(23, 9, 1.22, -6.3, -0.4), ore(20, 12, 0.3, -6.1, 1.22), ore(20, 6, 1.22, -6.0, 0.1), ore(22, 9, 0.2, -6.2, 1.22), ore(22, 3, 0, -4.8, -1.22, 1), ore(22, 12, -0.2, -5.0, 1.22, 1),
  ore(17, 17, -1.22, -8.1, 0.3, 1), ore(17, 19, -1.22, -8.0, 0, 1), ore(18, 15, 0.4, -8.2, -1.22), ore(22, 15, -0.2, -8.0, -1.22, 1), ore(23, 17, 1.22, -8.1, 0.2), ore(20, 20, 0.3, -8.2, 1.22, 1), ore(22, 20, 0, -6.8, 1.22, 1), ore(19, 16, 0, -8.2, 1.22),
  ore(12, 17, -1.22, -8.1, 0.2, 1), ore(12, 19, -1.22, -8.0, -0.3, 1), ore(12, 17, -0.1, -8.2, -1.22, 1), ore(14, 19, 0.1, -8.0, 1.22, 1),
  ore(2, 16, -1.2, 0.8, 0.3, 1), ore(2, 18, -1.2, 1.2, 0, 1), ore(3, 19, 0.2, 0.7, 1.22, 1), ore(5, 19, 0.6, 1.1, 1.22, 1), ore(7, 19, 0, 0.6, 1.22, 1), ore(8, 16, 1.2, 0.9, -0.2, 1),
  // the red cave
  ...[[12, 11, 0.3, -8.3, -1.22], [13, 11, -0.3, -8.5, -1.22], [14, 11, 0.1, -8.2, -1.22], [11, 12, -1.22, -10, 0.2], [11, 14, -1.22, -9.9, -0.2], [15, 13, 1.22, -10, 0.3], [15, 14, 1.22, -10.2, 0], [12, 15, 0, -10.1, 1.22], [14, 15, 0.3, -9.9, 1.22], [15, 12, 1.22, -9, 0]].map(q => ore(...q, 1, 6)),
];
mdl('pickrack', 14, 9, 1.28, -0.55, 1.2, 3);
const soft = b => { b.soft = 1; return b; };      // rock whose real shape is in the rock field: the box is only a stand-in
const rock = (i, j, ox, oz, s) => { soft(put('x', i, j, ox, oz, 0, s * 1.3, s * 0.95, s * 1.3)); mdl('boulder', i, j, ox, oz, 0, (i + j) % 4, s); };
rock(17, 7, 0.68, -0.66, 0.78); rock(17, 9, 0.62, 0.62, 0.95); rock(16, 9, 0.1, 0.75, 0.6); rock(15, 7, -0.8, -0.75, 0.75);
for (const [i, j, ox, oz, s] of [[15, 7, 0.9, 0.2, 1.1], [16, 9, -0.5, -0.1, 1.4], [17, 8, 0.3, -0.8, 1.2], [16, 7, 0.6, 0.6, 0.8], [17, 9, -0.2, 0.3, 0.9], [15, 9, 0.2, 0.2, 0.7]]) mdl('stalactite', i, j, ox, oz, 4.15, 0, s);
for (const [i, j, ox, oz, s] of [[16, 7, 1.35, -0.75, 1], [15, 9, 1.35, 0.95, 0.9]]) { soft(put('x', i, j, ox, oz, 0, 0.3 * s, 0.85 * s, 0.3 * s)); mdl('stalagmite', i, j, ox, oz, 0, 0, s); }
for (const [i, j, ox, oz, s, r] of [[17, 7, -0.35, -0.95, 0.9, 0], [17, 9, -0.75, -0.7, 0.7, 2], [15, 8, 1.1, 1.35 + 1.0, 0.8, 1]]) mdl('crystal', i, j, ox, oz, 0, r, s);
// Under the ground: rocks to climb, spikes, crystals for light, and what the last people left behind
const rockAt = (i, j, ox, oz, s) => { const f = LOW.get(j * W + i).y0; soft(put('x', i, j, ox, oz, f - 2, s * 1.3, s * 0.95 + 2, s * 1.3)); mdl('boulder', i, j, ox, oz, f, (i + j) % 4, s); };
for (const q of [[20, 4, -0.6, 0.4, 1.2], [21, 4, 0.7, -0.6, 0.8], [20, 7, 0.5, -0.9, 0.9], [23, 5, 0.5, 0.6, 1.1], [22, 7, 0.2, 0.3, 1.5], [21, 9, -0.7, 0.6, 1.0], [19, 11, -0.4, 0.5, 1.4], [23, 10, 0.4, 0.3, 1.2], [21, 12, 0.9, -0.2, 0.8], [18, 16, -0.4, 0.2, 1.3], [20, 17, 0.6, 0.7, 1.1], [22, 17, 0.1, -0.5, 1.4], [18, 20, 0.2, 0.4, 1.0], [23, 18, 0.4, 0.8, 1.2], [20, 19, -0.8, 0.1, 0.8], [13, 19, 0.6, 0.6, 0.9], [12, 13, -0.6, 0.5, 1.5], [14, 14, 0.8, 0.5, 1.3], [12, 14, -0.9, 0.9, 0.9], [14, 12, 0.7, -0.4, 1.1]]) rockAt(...q);
for (const [i, j, ox, oz, s] of [[20, 5, 0.6, 0.5, 1.4], [22, 5, -0.5, 0.2, 1.8], [21, 8, 0.4, -0.6, 1.6], [22, 11, 0.3, 0.4, 1.3], [20, 10, -0.2, 0.6, 1.9], [23, 7, 0, 0.5, 1.2], [19, 9, 0.5, 0.2, 1.1], [18, 17, 0.4, 0.4, 1.7], [20, 16, -0.3, 0.5, 1.4], [22, 16, 0.5, 0.3, 1.8], [20, 18, 0.2, -0.4, 1.5], [18, 19, -0.5, 0.2, 1.2], [13, 18, 0.7, -0.6, 1.0], [12, 18, 0, 0.6, 0.8], [12, 12, 0.4, 0.3, 2.2], [14, 13, 0.6, -0.5, 1.9], [11, 13, 0.2, 0.2, 1.6], [13, 14, -0.8, 0.6, 1.5], [15, 14, 0.2, 0.6, 1.8], [13, 11, 0.6, 0.4, 1.3]]) mdl('stalactite', i, j, ox, oz, LOW.get(j * W + i).c + 0.12, 0, s);
for (const [i, j, ox, oz, s] of [[20, 5, -0.9, -0.8, 1.3], [22, 8, 0.8, 0.9, 1.1], [21, 10, 1.0, 0.9, 1.5], [20, 11, 0.9, 0.1, 1.0], [19, 18, 0.7, 0.6, 1.4], [18, 18, -0.6, -0.8, 1.0], [22, 18, 0.9, 0.4, 1.2], [14, 17, 0.6, -0.5, 0.9], [11, 14, 0.4, 0.8, 1.5], [15, 13, 0.7, -0.8, 1.3], [12, 12, -0.9, -0.7, 1.7]]) { const f = LOW.get(j * W + i).y0; soft(put('x', i, j, ox, oz, f - 2, 0.3 * s, 0.85 * s + 2, 0.3 * s)); mdl('stalagmite', i, j, ox, oz, f, 0, s); }
for (const [i, j, ox, oz, s, r] of [[20, 3, -0.8, -0.8, 1.1, 0], [23, 4, 0.8, -0.8, 1.3, 1], [19, 7, -0.7, -0.6, 1.0, 2], [23, 11, 0.7, 0.8, 1.4, 3], [21, 11, -0.9, 0.9, 1.0, 1], [17, 16, -0.8, -0.7, 1.4, 0], [23, 16, 0.8, -0.8, 1.2, 1], [18, 20, 0.9, 0.9, 1.0, 2], [23, 20, 0.6, 0.6, 1.5, 3], [12, 17, 0.5, 0.2, 1.5, 0], [14, 18, 0.8, 0.3, 1.6, 1], [12, 19, 0.5, 0.7, 1.4, 2], [13, 17, 0.9, -0.8, 1.1, 3]]) mdl('crystal', i, j, ox, oz, LOW.get(j * W + i).y0, r, s);
for (const [i, j, ox, oz, s, r] of [[13, 13, 0, 0.1, 3.4, 0], [12, 11, -0.8, 0.3, 1.5, 1], [14, 11, 0.9, 0.2, 1.7, 2], [11, 12, -0.3, -0.8, 1.6, 3], [15, 14, 0.6, 0.9, 1.5, 0], [11, 14, -0.7, -0.6, 1.3, 1], [15, 15, 0.7, 0.7, 1.4, 2]]) mdl('redcrystal', i, j, ox, oz, LOW.get(j * W + i).y0, r, s);
put('x', 14, 15, 0.7, -0.4, -10.8, 1.5, 0.95, 0.95); mdl('minecart', 14, 15, 0.7, -0.4, -11);
put('x', 21, 5, 0.2, -0.2, -6.8, 1.5, 0.95, 0.95); mdl('minecart', 21, 5, 0.2, -0.2, -7); for (const [i, j, ox, oz, s] of [[20, 9, 0.7, -0.8, 0.9], [20, 9, -0.2, -0.95, 0.7], [19, 16, -0.8, -0.8, 0.9]]) { const f = LOW.get(j * W + i).y0; put('x', i, j, ox, oz, f - 2, s, s + 2, s); mdl('crate', i, j, ox, oz, f, 0, s); }
for (const [i, j, ox, oz] of [[19, 9, -0.9, 0.9], [23, 19, 0.9, -0.9]]) { const f = LOW.get(j * W + i).y0; put('x', i, j, ox, oz, f - 2, 0.56, 2.88, 0.56); mdl('barrel', i, j, ox, oz, f); }
// Corridors
crate(9, 6, 0.2, 0.9, 0.8); barrel(14, 6, 0.8, -0.95); barrel(14, 6, 0.15, -1.0); gurney(19, 6, 0.4, 0.95); chair(7, 6, 0, 1.0, 2); locker(4, 6, -1.12, 0, 3, 1); crate(22, 6, 0.85, -0.85); shelf(5, 12, 1.08, 0.2, true);
crate(5, 14, -0.95, 0.95, 0.8); barrel(8, 14, 0.3, -1.0); locker(21, 14, 0.2, 1.12, 2, 2); gurney(14, 14, -0.4, 0.95); crate(18, 8, 0.9, 0, 0.8); crate(18, 12, -0.9, 0.3, 0.9); chair(17, 14, 0, -1.0, 0);
// Barracks
for (const [i, ox] of [[2, -0.55], [3, 0.4], [5, 0], [6, 0.55]]) bed(i, 1, ox, -0.35); bed(2, 4, -0.75, 0.3, -1); bed(6, 4, 0.75, 0.3, -1); locker(2, 2, -1.12, 0.9, 2, 1); crate(5, 4, 0.8, 0.95, 0.55);
// Turbine hall: two dead machines, a gantry to climb, and something to climb it by
const turbine = (i, ox) => { put('x', i, 2, ox, 1.4, 0, 4.7, 2.3, 1.8); mdl('turbine', i, 2, ox, 1.4); };
turbine(10, 1.4); turbine(13, 1.4); put('x', 15, 2, 0.7, 1.4, 2.7, 1.3, 0.12, 6); mdl('gantry', 15, 2, 0.7, 1.4, 2.7); crate(15, 4, 0.8, 0.8, 1.1); crate(15, 4, 0.8, 0.8, 0.9, 1.1); mdl('console', 9, 1, 0.2, -0.95); put('x', 9, 1, 0.2, -0.95, 0, 1.7, 1.15, 0.7); barrel(9, 4, -0.95, 0.95);
put('x', 11, 1, 1.4, -0.75, 3.0, 2.4, 0.16, 1.2); mdl('ledge', 11, 1, 1.4, -0.75, 3.0, 0, 2.4);
// Control room
const desk = (i, j, ox, oz, r = 0) => { put('x', i, j, ox, oz, 0, 1.7, 1.15, 0.7, r % 2); mdl('console', i, j, ox, oz, 0, r); }, rack = (i, j, ox, oz, r = 0) => { put('x', i, j, ox, oz, 0, 0.62, 2.05, 0.8, r % 2); mdl('rack', i, j, ox, oz, 0, r); };
for (const [i, ox] of [[20, -0.6], [20, 1.2], [21, 0.2 + 0.0], [22, -0.8], [22, 1.0]].filter((_, k) => k !== 2)) desk(i, 1, ox, -0.95); for (const oz of [-0.7, 0, 0.7]) rack(23, 3, 0.95, oz, 3); desk(21, 3, 0, 0.98, 2); chair(20, 1, 0.3, 0.2, 2); chair(22, 1, 0.1, 0.3, 2); locker(19, 1, -1.12, 0, 2, 1);
// Cold store
put('x', 2, 11, 0, 1.08, 0, 5.4, 2, 0.6); for (let k = 0; k < 3; k++) mdl('drawers', 2, 11, (k - 1) * 1.8, 1.08, 0, 2); table(1, 9, 0.6, 1.4, true); shelf(2, 8, 0.2, -1.1); shelf(1, 8, -0.1, -1.1); crate(3, 8, 0.8, -0.85, 0.8); barrel(3, 11, 0.95, 0.2);
// Loading dock
put('x', 21, 9, 1.1, -0.1, 0.35, 5.2, 2.05, 1.95); mdl('ambulance', 21, 9, 1.1, -0.1); crate(20, 12, -0.8, 0.8, 1); crate(20, 12, 0.3, 0.9, 0.8); crate(20, 12, -0.8, 0.8, 0.75, 1); crate(23, 12, 0.8, 0.8, 1.1); barrel(23, 12, 0.9, -0.4); barrel(20, 8, -1.0, -1.0);
// Deep mine: props to hold the roof, rails to nowhere, and the best ore in the base
const frame = (i, j, o) => { for (const s of [-1, 1]) put('x', i, j, 1.4, s * 1.25 + o, 0, 0.24, 2.9, 0.24); put('x', i, j, 1.4, o, 2.9, 0.26, 0.26, 2.9); mdl('timber', i, j, 1.4, o); };
frame(3, 17, -0.09); frame(6, 17, -0.09); frame(3, 18, 0.09); frame(6, 18, 0.09); put('x', 4, 17, 1.65, 1.4, 0.2, 1.5, 0.95, 0.95); mdl('minecart', 4, 17, 1.65, 1.4); crate(8, 19, 0.8, 0.8, 1); crate(8, 19, -0.3, 0.9, 0.7); barrel(2, 19, -0.9, 0.9); barrel(2, 19, -0.25, 1); mdl('pickrack', 6, 16, 0, -1.32, 1.2, 0);
// Canteen
counter(10, 17, -0.98, 0.3, true); counter(10, 18, -0.98, 0, true); shelf(13, 19, 0.1, 1.1); shelf(11, 19, 0, 1.1); locker(14, 16, 0.95, -1.08, 1); for (const i of [11, 13]) { counter(i, 17, 1.4, 1.4); chair(i, 17, 0.7, 0.55, 0); chair(i, 18, 2.0, -0.55, 2); }
// Vault
for (const oz of [-0.8, 0, 0.8]) { rack(17, 17, -1.0, oz, 1); rack(19, 17, 1.0, oz, 3); } shelf(18, 18, 0, 1.1); crate(17, 18, -0.8, 0.8, 0.8);
// Generator room
put('x', 21, 18, 0, 0.95, 0, 1.7, 2.6, 1.5); mdl('boiler', 21, 18, 0, 0.95, 0, 2); put('x', 23, 18, 0, 0.95, 0, 1.7, 2.6, 1.5); mdl('boiler', 23, 18, 0, 0.95, 0, 2); crate(23, 16, 0.8, -0.7, 1.1); crate(23, 16, 0.8, 0.5, 0.9); barrel(21, 16, -0.95, -0.95); barrel(21, 16, -0.3, -1.0);

// The east wing. A long corridor round a tall hall, with five rooms off it
bench(25, 6, 0.2, 1.02, 2); wheelchair(26, 6, 0.9, -0.9, 0); papers(25, 6, -0.6, -0.2, 1); clock(26, 6, -0.4, 2.15, -1.37, 0); gurney(29, 6, 0.2, 0.95); drip(30, 6, -0.2, 1.1); papers(30, 6, 0.5, -0.3); trolley(33, 6, -0.7, -1.05); crate(35, 6, 0.85, -0.85, 0.8); papers(34, 6, 0.1, 0.6, 2);
bench(25, 14, -0.2, -1.02, 0); papers(26, 14, 0.4, 0.2); gurney(28, 14, 0.3, 0.95); barrel(27, 14, -0.9, 0.95); wheelchair(30, 14, 0.6, 0.9, 2); drip(33, 14, 0.4, -1.1); trolley(34, 14, -0.8, -1.05); papers(33, 14, -0.5, 0.4, 3); crate(35, 14, 0.95, 0.95, 0.8); clock(32, 14, 0.6, 2.15, -1.37, 0);
foldscreen(27, 8, -0.95, 0.4, 1); papers(27, 10, 0.2, -0.6, 1); bin(27, 12, 1.1, 0.6); wheelchair(35, 9, 0.85, 0.2, 3); papers(35, 11, -0.3, 0.7); locker(35, 12, 1.12, -0.4, 3, 3); locker(35, 8, 1.12, -0.6, 2, 3);
// Atrium: a dry fountain, benches, and a gallery to climb to
put('x', 31, 10, 0, 0, 0, 2.2, 0.7, 2.2); mdl('well', 31, 10, 0, 0); bench(30, 9, -0.3, -1.0, 0); bench(32, 11, 0.4, 0.9, 2); bench(29, 11, -1.0, 0.7, 1); bench(33, 9, 1.0, -0.9, 3); gurney(30, 12, -0.4, 0.7); wheelchair(32, 8, 0.9, 0.7, 0); papers(30, 10, 0.5, 0.8, 1); papers(32, 9, 0.2, 0.3); papers(31, 12, -0.9, -0.4, 2);
for (const i of [29, 33]) for (const j of [8, 12]) put('plaster', i, j, i === 29 ? 0.9 : -0.9, j === 8 ? 0.9 : -0.9, 0, 0.6, 7.38, 0.6);
put('x', 29, 9, -0.7, 1.4, 3.2, 1.3, 0.12, 6); mdl('gantry', 29, 9, -0.7, 1.4, 3.2, 2); put('x', 33, 9, 0.7, 1.4, 3.2, 1.3, 0.12, 6); mdl('gantry', 33, 9, 0.7, 1.4, 3.2); put('x', 31, 8, 0, -0.75, 3.2, 5.4, 0.16, 1.2); mdl('ledge', 31, 8, 0, -0.75, 3.2, 0, 5.4);
crate(29, 12, -0.8, 0.8, 1.1); crate(29, 12, -0.8, 0.8, 0.9, 1.1); crate(33, 12, 0.75, 0.75, 1.2); crate(33, 12, 0.75, 0.75, 0.9, 1.2); shelf(29, 8, 0.2, -1.1); drip(33, 11, -0.6, 0.4);
// Operating theatre
table(27, 2, 1.4, 1.2, false); mdl('oplamp', 27, 2, 1.4, 1.2, 3.58); table(29, 1, 0.4, 0.3, true); trolley(27, 3, 0.2, 0.9, 1); trolley(28, 1, -0.6, -1.05); drip(28, 3, 0.9, -0.4); drip(29, 2, 0.8, 0.6); sink(26, 2, -1.31, 0.2, 1); sink(26, 3, -1.31, -0.4, 1); shelf(26, 1, 0.3, -1.1); locker(29, 4, 1.12, 0.3, 2, 3); curtain(28, 1, 1.1, -0.2, 1); foldscreen(26, 4, 0.2, 0.2, 0); bin(26, 4, -1.05, 1.05); papers(27, 4, 0.9, -0.2, 1); clock(28, 1, 0.2, 2.4, -1.37, 0); wheelchair(29, 3, 0.8, -0.2, 3);
// Chapel: pews in two rows, facing an altar with a cross of candles
const pew = (i, j, ox, oz) => { put('x', i, j, ox, oz, 0.38, 2.6, 0.1, 0.46); put('x', i, j, ox, oz + 0.25, 0.46, 2.6, 0.5, 0.08); mdl('pew', i, j, ox, oz); };
for (const [j, oz] of [[2, -0.6], [2, 0.9], [3, 0.9], [4, -0.4]]) { pew(32, j, 0.05, oz); pew(35, j, -0.05, oz); }
put('x', 33, 0, 1.4, 0.1, 0, 2.24, 1.0, 0.84); mdl('altar', 33, 0, 1.4, 0.1); crate(32, 0, -0.8, -0.8, 0.8); locker(35, 0, 0.8, -1.08, 1); papers(34, 2, -0.3, 0.2); papers(33, 1, 0.5, 0.6, 2);
// Morgue: drawers along the end wall, and three tables that are not all empty
for (const [i, ox] of [[25, -0.4], [26, -0.9], [27, -1.3], [28, -1.6]]) { put('x', i, 19, ox, 1.08, 0, 1.8, 2, 0.6); mdl('drawers', i, 19, ox, 1.08, 0, 2); } table(25, 17, 0.9, 0.6, true); table(27, 17, 0.2, 0.6, true); table(28, 17, 0.35, -0.9, true); mdl('oplamp', 27, 17, 0.2, 0.6, 3.18); sink(25, 17, -1.31, 0.2, 1); shelf(25, 16, 0.1, -1.1); trolley(28, 16, 0.6, -0.95); drip(26, 18, 0.9, 0.2); gurney(27, 16, 0.4, -0.95); papers(26, 18, 0, 0.6, 1); bin(28, 19, 0.95, 0.9);
// Laundry: machines along one wall, sheets hung up to dry
for (const [j, oz] of [[16, -0.8], [16, 0.2], [16, 1.2], [18, 1.2], [19, -0.6]]) { put('x', 30, j, -0.98, oz, 0, 0.7, 1, 0.86); mdl('washer', 30, j, -0.98, oz, 0, 1); }
curtain(30, 18, 1.0, -0.9, 0); curtain(32, 18, -0.4, 0.3, 0); curtain(31, 19, -0.6, -0.2, 0); trolley(32, 16, 0.9, 0.4, 1); shelf(32, 19, 0, 1.1); crate(30, 19, -0.8, 0.85, 0.8); barrel(32, 16, 0.95, -0.95); papers(31, 18, 0.6, 0.6);
// Nursery: small beds, and somebody left the chairs in a circle
for (const [i, j, ox] of [[34, 18, -0.7], [34, 19, -0.7], [36, 17, 0.7], [36, 19, 0.7]]) bed(i, j, ox, i === 34 ? 0.35 : 0.2, i === 34 ? 1 : -1); curtain(34, 17, -0.45, 0.9, 0); for (const [ox, oz, r] of [[0, -0.75, 0], [0.75, 0, 3], [0, 0.75, 2], [-0.75, 0, 1]]) chair(35, 18, ox, oz, r); drip(34, 16, -0.9, -0.9); sink(36, 16, 1.31, 0.1, 3); shelf(34, 20, 0, 1.1); locker(36, 20, 0.5, 1.12, 2, 2); papers(35, 17, 0.3, 0.2, 1); papers(35, 19, -0.4, 0.4); clock(34, 16, 0.3, 2.3, -1.37, 0);
// Staff rooms: a rack for the hammer, screens to watch, somewhere to sit
export const HAMMERS = [spotAt(16, 11, 0.6, 1.25, -1.34, 0), spotAt(11, 37, 1.34, 1.25, 0, 3), spotAt(18, 33, -1.34, 1.25, 0, 1)];
for (const h of HAMMERS) models.push({ m: 'hammerrack', x: h.x, y: h.y, z: h.z, r: h.r, s: 1 });
locker(15, 12, -0.4, 1.12, 2, 2); chair(16, 12, -0.2, 0.6, 1);
/** The staff control desk: camera screens above, buttons below. */
export const PANELS = [spotAt(16, 11, 1.02, 0, 1.4, 3), spotAt(10, 37, -1.02, 0, 0, 1), spotAt(18, 34, 0.3, 0, 1.02, 2)];
for (const p of PANELS) { const s = p.r % 2; const [fx, fz] = [[0, 1], [1, 0], [0, -1], [-1, 0]][p.r]; box('x', p.x, 0, p.z, s ? 0.7 : 1.7, 0.86, s ? 1.7 : 0.7); box('x', p.x - fx * 0.24, 0, p.z - fz * 0.24, s ? 0.22 : 1.7, 1.15, s ? 1.7 : 0.22);      /* low at the front, so that hands reach the buttons */ models.push({ m: 'console', x: p.x, y: 0, z: p.z, r: p.r, s: 1 }); }
/** Security cameras: where each hangs, and the point it watches. */
const watch = (name, map, [i, j, ox, oz, y], [a, b]) => ({ name, map, x: cellX(i) + ox, y, z: cellZ(j) + oz, tx: cellX(a), ty: 0.7, tz: cellZ(b) });
export const CAMERAS = [
  watch('Main room', 'base', [10, 8, -1.2, -1.2, 3.1], [13, 11]), watch('North corridor', 'base', [4, 6, -0.6, -1.0, 2.3], [14, 6]), watch('South corridor', 'base', [22, 14, 0.6, 1.0, 2.75], [12, 14]), watch('Turbine hall', 'base', [9, 1, -1.2, -1.2, 5.4], [13, 3]),
  watch('Deep mine', 'base', [2, 16, -1.0, -1.0, 3.6], [6, 18]), watch('Vault', 'base', [17, 16, -1.2, -1.2, 2.75], [18, 18]), watch('Loading dock', 'base', [23, 12, 1.2, 1.2, 4.4], [21, 10]),  watch('Atrium', 'base', [33, 8, 1.2, -1.2, 6.2], [30, 11]), watch('Chapel', 'base', [35, 4, 1.2, 1.2, 4.4], [33, 1]), watch('Cave', 'base', [15, 7, -1.1, -1.1, 3.4], [17, 9]), { ...watch('The deep', 'base', [23, 5, 1.0, 0.9, -2.9], [20, 9]), ty: -6.5 },
  watch('Depot west', 'depot', [1, 24, -1.2, -1.2, 4.2], [5, 30]), watch('Depot east', 'depot', [11, 34, 1.2, 1.2, 4.8], [7, 28]), watch('Cistern', 'tunnels', [15, 24, -1.1, -1.1, 3.8], [18, 27]), watch('Pump room', 'tunnels', [24, 42, 1.2, 1.2, 3.7], [21, 39]),
];
for (const c of CAMERAS) models.push({ m: 'cctv', x: c.x, y: c.y, z: c.z, r: Math.round(Math.atan2(c.tx - c.x, c.tz - c.z) / (Math.PI / 2) * 2) / 2, s: 1 });
// Depot: rows of racking and containers with lanes between them
const container = (i, j, ox, oz, y = 0, c = '') => { put('x', i, j, ox, oz, y, 2.4, 2.5, 5.4); mdl('container' + c, i, j, ox, oz, y); };
container(3, 26, 1.4, 1.4); container(3, 31, 1.4, 1.4, 0, 'b'); container(7, 26, 1.4, 1.4, 0, 'b'); container(7, 26, 1.4, 1.4, 2.5); container(7, 31, 1.4, 1.4); container(10, 31, -1.4, 1.4, 0, 'b');
for (const [i, j] of [[1, 27], [1, 31], [5, 29], [9, 29]]) shelf(i, j, 0, 1.4); crate(5, 25, 0.9, -0.9, 1); crate(5, 25, 0.9, -0.9, 0.8, 1); crate(9, 24, 0, -0.85, 1.1); crate(8, 29, -0.8, 0.9, 0.9); crate(11, 27, 0.85, 0.9, 1); crate(11, 27, 0.85, 0.9, 0.75, 1); barrel(2, 34, 0, 1); barrel(2, 34, 0.6, 0.95); barrel(6, 34, -0.8, 0.9); crate(13, 29, 0.95, 0, 0.8); barrel(13, 31, -1.0, 0.4);
desk(4, 38, 0, 0.98, 2); locker(2, 36, -1.12, 0, 3, 1); chair(4, 37, 0.6, 0.9, 0); shelf(5, 36, 0.2, -1.1);
// Tunnels
put('x', 16, 25, 1.4, 1.4, 0, 2.2, 0.7, 2.2); mdl('well', 16, 25, 1.4, 1.4); frame(15, 26); frame(17, 26); barrel(18, 24, 0.9, -0.95); crate(23, 25, 0.2, -0.95, 0.8); barrel(24, 30, 1.0, 0.95); crate(16, 34, -0.95, 0, 0.8); barrel(21, 31, -1.0, 0.2); crate(24, 36, 0.95, 0.2, 0.8);
put('x', 22, 41, 0, 0.95, 0, 1.7, 2.6, 1.5); mdl('boiler', 22, 41, 0, 0.95, 0, 2); put('x', 21, 39, 1.4, 1.4, 0, 4.7, 2.3, 1.8); mdl('turbine', 21, 39, 1.4, 1.4); crate(20, 42, -0.8, 0.8, 1); rock(15, 42, -0.9, 0.9, 1.2); rock(18, 38, 0.9, -0.9, 1); rock(15, 24, -0.9, -0.9, 1.2);
for (const [i, j, ox, oz, y, k] of [[16, 39, 0.4, 0, 3.55, 1.3], [17, 41, 0, 0.5, 3.55, 1], [15, 40, 0.5, 0.4, 3.55, 0.8], [17, 24, 0, 0.3, 4.55, 1.4], [15, 27, 0.4, 0, 4.55, 1.1]]) mdl('stalactite', i, j, ox, oz, y, 0, k);
for (const [i, j, ox, oz, k, r] of [[15, 41, -1.1, 0, 1, 1], [18, 42, 1.0, 0.9, 1.1, 2]]) mdl('crystal', i, j, ox, oz, 0, r, k);
PIPES.push([cellX(21) + 1.1, 2.4, cellZ(26) - 1.3, cellX(21) + 1.1, 2.4, cellZ(37) + 1.3, 0.16], [cellX(24) + 1.1, 2.4, cellZ(26) - 1.3, cellX(24) + 1.1, 2.4, cellZ(37) + 1.3, 0.1], [cellX(16) - 1.1, 2.4, cellZ(28) - 1.3, cellX(16) - 1.1, 2.4, cellZ(37) + 1.3, 0.13], [cellX(1) - 1.1, 4.6, cellZ(24) - 1.2, cellX(11) + 1.3, 4.6, cellZ(24) - 1.2, 0.14]);

for (const [x0, y0, z0, x1, y1, z1, r] of PIPES) props.push({ k: 'x', x0: Math.min(x0, x1) - r, x1: Math.max(x0, x1) + r, y0: Math.min(y0, y1) - r, y1: Math.max(y0, y1) + r, z0: Math.min(z0, z1) - r, z1: Math.max(z0, z1) + r });
for (const [i, j, ox, oz] of KEY_CRATES) crate(i, j, ox, oz, 0.5);
const hash = new Map();
for (const b of props) {
  for (let i = toI(b.x0 - 0.5); i <= toI(b.x1 + 0.5); i++) for (let j = toJ(b.z0 - 0.5); j <= toJ(b.z1 + 0.5); j++) {
    const k = j * W + i;
    if (!hash.has(k)) hash.set(k, []);
    hash.get(k).push(b);
  }
}

// ---------- collision
const hitInfo = { hit: false, nx: 0, ny: 0, nz: 0 };
function pushBox(p, r, x0, y0, z0, x1, y1, z1) {
  const cx = p.x < x0 ? x0 : p.x > x1 ? x1 : p.x, cy = p.y < y0 ? y0 : p.y > y1 ? y1 : p.y, cz = p.z < z0 ? z0 : p.z > z1 ? z1 : p.z;
  const dx = p.x - cx, dy = p.y - cy, dz = p.z - cz, d2 = dx * dx + dy * dy + dz * dz;
  if (d2 >= r * r) return;
  hitInfo.hit = true;
  if (d2 > 1e-10) {
    const d = Math.sqrt(d2), k = (r - d) / d;
    p.x += dx * k; p.y += dy * k; p.z += dz * k;
    hitInfo.nx += dx / d; hitInfo.ny += dy / d; hitInfo.nz += dz / d;
  } else {                                  // centre is inside: leave by the nearest face
    const f = [p.x - x0, x1 - p.x, p.y - y0, y1 - p.y, p.z - z0, z1 - p.z];
    let m = 0; for (let i = 1; i < 6; i++) if (f[i] < f[m]) m = i;
    if (m === 0) { p.x = x0 - r; hitInfo.nx--; } else if (m === 1) { p.x = x1 + r; hitInfo.nx++; }
    else if (m === 2) { p.y = y0 - r; hitInfo.ny--; } else if (m === 3) { p.y = y1 + r; hitInfo.ny++; }
    else if (m === 4) { p.z = z0 - r; hitInfo.nz--; } else { p.z = z1 + r; hitInfo.nz++; }
  }
}
/** Pushes the sphere `p` (radius r) out of the mine's surfaces. `extra` is a list of moving boxes. */
export function collide(p, r, extra) {
  hitInfo.hit = false; hitInfo.nx = hitInfo.ny = hitInfo.nz = 0;
  const i = toI(p.x), j = toJ(p.z), own = lowAt(i, j);
  if (own && (own.open || !ceilAt(i, j) || p.y < own.c / 2)) {                // on the ground below, which may slope
    const s = (own.y1 - own.y0) / CELL, k = 1 / Math.sqrt(1 + s * s), d = (p.y - lowY(own, i, j, p.x, p.z)) * k;
    if (d < r) { const m = r - d; p.y += m * k; if (own.dir === 'x') { p.x -= m * s * k; hitInfo.nx -= s * k; } else { p.z -= m * s * k; hitInfo.nz -= s * k; } hitInfo.hit = true; hitInfo.ny += k; }
  } else if (p.y < r) { p.y = r; hitInfo.hit = true; hitInfo.ny++; }
  for (let b = j - 1; b <= j + 1; b++) for (let a = i - 1; a <= i + 1; a++) {
    const h = ceilAt(a, b), x0 = (a - MX) * CELL, z0 = (b - MID) * CELL, x1 = x0 + CELL, z1 = z0 + CELL, L = lowAt(a, b);
    if (!L) { pushBox(p, r, x0, h > 0 ? h : -50, z0, x1, 60, z1); if (h > 0 && p.y < r) pushBox(p, r, x0, -50, z0, x1, 0, z1); continue; }
    if (h > 0) pushBox(p, r, x0, h, z0, x1, 60, z1);
    if (!L.open) pushBox(p, r, x0, L.c, z0, x1, h > 0 ? 0 : 60, z1);
    if (a !== i || b !== j) pushBox(p, r, x0, -50, z0, x1, Math.min(L.y0, L.y1), z1);
  }
  const list = hash.get(j * W + i);
  if (list) for (const b of list) pushBox(p, r, b.x0, b.y0, b.z0, b.x1, b.y1, b.z1);
  if (extra) for (const b of extra) pushBox(p, r, b.x0, b.y0, b.z0, b.x1, b.y1, b.z1);
  return hitInfo;
}

/** Straight line through open cells and doorways? Walls and low ceilings block it; furniture does not. */
export function los(ax, ay, az, bx, by, bz) {
  if (ay < -0.6 || by < -0.6) {                                          // under the ground there are no doors, only rock
    const m = Math.ceil(Math.hypot(bx - ax, by - ay, bz - az) / 0.3) || 1; for (let s = 0; s <= m; s++) { const t = s / m; if (!openAt(ax + (bx - ax) * t, ay + (by - ay) * t, az + (bz - az) * t, 0.1)) return false; } return true;
  }
  const dx = bx - ax, dy = by - ay, dz = bz - az, n = Math.ceil(Math.hypot(dx, dz) / 0.3) || 1;
  let pi = toI(ax), pj = toJ(az);
  for (let s = 0; s <= n; s++) {
    const t = s / n, x = ax + dx * t, z = az + dz * t, i = toI(x), j = toJ(z), h = ceilAt(i, j), y = ay + dy * t;
    if (!h || y > h) return false;
    if (i !== pi || j !== pj) {
      if (i !== pi && j !== pj) { if ((!ceilAt(pi, j) || shut.has(edge(pi, pj, pi, j)) || shut.has(edge(pi, j, i, j))) && (!ceilAt(i, pj) || shut.has(edge(pi, pj, i, pj)) || shut.has(edge(i, pj, i, j)))) return false; }      // squeezing past a corner
      else {
        const e = edge(pi, pj, i, j); if (shut.has(e)) return false;
        const d = doors.get(e);
        if (d) { const q = d.dir === 'x' ? (d.x - ax) / (dx || 1e-9) : (d.z - az) / (dz || 1e-9), off = d.dir === 'x' ? az + dz * q - d.z : ax + dx * q - d.x; if (Math.abs(off) > GAP || ay + dy * q > LINTEL) return false; }
      }
      pi = i; pj = j;
    }
  }
  return true;
}
/** Can a body of half-width w walk straight from a to b? */
export function clear(ax, az, bx, bz, w = 0.4) {
  const d = Math.hypot(bx - ax, bz - az) || 1, ox = -(bz - az) / d * w, oz = (bx - ax) / d * w;
  return los(ax + ox, 1, az + oz, bx + ox, 1, bz + oz) && los(ax - ox, 1, az - oz, bx - ox, 1, bz - oz);
}

// ---------- navigation
export const blocked = new Uint8Array(W * D);
for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) {
  const x = cellX(i), z = cellZ(j);
  if (!ceilAt(i, j) || LOW.get(j * W + i)?.open) blocked[j * W + i] = 1;
  for (const b of props) if (b.y0 < 1.4 && b.y1 > 0 && x > b.x0 - 0.42 && x < b.x1 + 0.42 && z > b.z0 - 0.42 && z < b.z1 + 0.42) blocked[j * W + i] = 1;
}
export const walkable = (i, j, monster) => i >= 0 && j >= 0 && i < W && j < D && !blocked[j * W + i] && (!monster || (ceilAt(i, j) > VENT && !roomIn(i, j)?.safe && !(i === 24 && j === 10)));
export function nearestOpen(x, z, tall) {
  const ci = toI(x), cj = toJ(z);
  let best = null, bd = 1e9;
  for (let j = cj - 2; j <= cj + 2; j++) for (let i = ci - 2; i <= ci + 2; i++) {
    if (!walkable(i, j, tall)) continue;
    const d = (cellX(i) - x) ** 2 + (cellZ(j) - z) ** 2 + (los(x, 0.5, z, cellX(i), 0.5, cellZ(j)) ? 0 : 50);
    if (d < bd) { bd = d; best = [i, j]; }
  }
  return best;
}
const prev = new Int16Array(W * D), queue = new Int16Array(W * D);
/** Breadth-first path as a list of cell indexes, or null. */
export function path(x, z, tx, tz, tall) {
  const s = nearestOpen(x, z, tall), e = nearestOpen(tx, tz, tall);
  if (!s || !e) return null;
  const S = s[1] * W + s[0], E = e[1] * W + e[0];
  prev.fill(-1); prev[S] = S;
  let head = 0, tail = 0; queue[tail++] = S;
  while (head < tail && prev[E] < 0) {
    const c = queue[head++], i = c % W, j = (c / W) | 0;
    for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) {
      const n = b * W + a;
      if (walkable(a, b, tall) && prev[n] < 0 && !shut.has(edge(i, j, a, b))) { prev[n] = c; queue[tail++] = n; }
    }
  }
  if (prev[E] < 0) return null;
  const out = [];
  for (let c = E; c !== S; c = prev[c]) out.push(c);
  out.push(S);
  return out.reverse();
}

// ---------- places
const spot = (i, j, y = 0.45, ox = 0, oz = 0) => ({ x: cellX(i) + ox, y, z: cellZ(j) + oz, high: y > 2.2 });
/** Things worth carrying home. k: 0 a bar, 1 a gem. The vault holds the best of it. */
export const LOOT_SPOTS = [[2, 3], [6, 1, 0.1, 0.9], [4, 2], [10, 4], [15, 1], [11, 4], [19, 2], [23, 1, 0, 0.6], [2, 10], [1, 11, 0, -0.4], [22, 11], [20, 9, -0.6, 0], [4, 16], [2, 17], [6, 19, 0, 0.3], [8, 18, 0.2, 0], [13, 16], [11, 18, -0.4, 0], [23, 17], [21, 19, -0.9, 0.9], [18, 10], [5, 8], [25, 6, 0.6, -0.4], [29, 2, -0.6, 0.9], [33, 1], [36, 18, 0, 0.6], [27, 18, 0, 0.6], [31, 17, 0, 0.4], [30, 11, 0, 0.2], [33, 11, 0.2, -0.6], [35, 7], [27, 13, 0, -0.4]].map(([i, j, ox, oz]) => spot(i, j, 0.12, ox, oz));
export const VAULT_SPOTS = [[17, 16], [19, 16], [18, 17], [18, 18, -0.5, 0], [18, 18, 0.6, 0]].map(([i, j, ox, oz]) => spot(i, j, 0.12, ox, oz));
export const KEY_SPOTS = KEY_CRATES.map(([i, j, ox, oz]) => spot(i, j, 0.53, ox, oz));
export const SPAWNS = [[11, 11], [12, 11], [13, 11], [11, 10], [13, 10], [12, 10], [14, 10], [11, 9], [13, 9], [12, 9]].map(([i, j]) => spot(i, j, 1));
export const MONSTER_SPAWNS = [[22, 17], [4, 17], [21, 3], [3, 3], [31, 12], [33, 1], [35, 17], [27, 18]].map(([i, j]) => spot(i, j, 1.7));
export const STILL_SPAWNS = [[9, 3], [14, 17], [2, 10], [7, 17], [19, 3]].map(([i, j]) => spot(i, j, 1.6));
export const PATROL = [[4, 3], [12, 3], [10, 4], [20, 3], [23, 2], [2, 9], [3, 10], [22, 11], [4, 17], [7, 17], [12, 17], [14, 17], [22, 17], [5, 8], [18, 12], [12, 6], [12, 14], [6, 14], [20, 14], [6, 6], [20, 6], [26, 6], [32, 6], [35, 10], [32, 14], [26, 14], [27, 10], [32, 9], [31, 12], [28, 3], [33, 1], [27, 18], [31, 18], [35, 17]];

/** Places a Be the Monster round can be played. Everyone starts spread about, the monster at the far end. */
const cells = l => l.map(([i, j]) => spot(i, j, 1));
export const ARENAS = {
  base: { name: 'The base', patrol: PATROL, start: cells([[4, 3], [10, 4], [20, 3], [2, 9], [22, 11], [12, 17], [18, 12], [12, 6], [30, 11], [28, 3], [26, 14], [35, 11]]), monster: cells([[4, 17], [7, 17]]) },
  depot: { name: 'The depot', patrol: [[2, 25], [6, 25], [10, 25], [2, 29], [6, 29], [10, 29], [2, 33], [6, 33], [10, 33], [13, 28], [13, 32], [3, 37], [5, 38]], start: cells([[1, 24], [6, 24], [11, 24], [1, 29], [11, 29], [13, 30], [10, 34], [6, 29]]), monster: cells([[4, 37], [2, 37]]) },
  tunnels: { name: 'The tunnels', patrol: [[15, 25], [18, 27], [21, 28], [24, 28], [16, 30], [21, 33], [24, 33], [16, 35], [22, 40], [24, 42], [16, 40], [17, 42], [19, 30]], start: cells([[15, 25], [18, 26], [23, 25], [24, 29], [21, 29], [18, 30], [16, 31], [24, 33]]), monster: cells([[21, 41], [16, 41]]) },
  backrooms: { name: 'The Backrooms', patrol: [[2, 47], [7, 48], [12, 47], [17, 48], [22, 47], [25, 50], [3, 52], [9, 53], [14, 52], [19, 54], [24, 55], [2, 57], [7, 58], [12, 58], [17, 59], [22, 60], [4, 62], [10, 62], [15, 62], [20, 63], [25, 62]], start: cells([[2, 47], [6, 48], [10, 47], [3, 51], [8, 52], [12, 50], [2, 55], [7, 56], [12, 55], [4, 60], [9, 61], [13, 60]]), monster: cells([[24, 48], [25, 55], [23, 62]]) },
};
/** The Flooded mode: a hall of platforms over water. They sink while somebody stands on them. */
export const FLOOD = { x: cellX(31), z: cellZ(28), nx: 6, nz: 5, step: 3.5, half: 0.85, thick: 0.3, top: 2, water: 1, wet: 1.3 };
FLOOD.pads = Array.from({ length: FLOOD.nx * FLOOD.nz }, (_, n) => ({ x: FLOOD.x + (n % FLOOD.nx - (FLOOD.nx - 1) / 2) * FLOOD.step, z: FLOOD.z + (Math.floor(n / FLOOD.nx) - (FLOOD.nz - 1) / 2) * FLOOD.step }));
export const inFlood = (x, z) => roomIn(toI(x), toJ(z))?.name === 'Flooded ward';
/** Where staff stand when they jump to a map: inside its staff room. */
export const STAFF_SPOTS = { base: spot(15, 11, 1), depot: spot(10, 37, 1), tunnels: spot(18, 34, 1) };

// Lamps, baked into the walls by the client. f = 1: it flickers. s = 1: safe-room light, which never goes out.
const L = (i, j, y, r, c, f = 0, o = {}) => ({ x: cellX(i) + (o.x || 0), y, z: cellZ(j), r, c, f, s: o.s || 0, tube: o.tube ?? 1, dir: o.dir || 'x' });
const TUBE = [0.62, 0.86, 0.7], SICK = [0.5, 0.8, 0.42], RED = [1, 0.1, 0.06], WARM = [1.0, 0.93, 0.8], MOON = [0.35, 0.5, 0.85];
export const LAMPS = [
  L(11, 11, 3.35, 9, WARM, 0, { s: 1 }), L(13, 11, 3.35, 9, WARM, 0, { s: 1 }), L(11, 8, 3.35, 7, WARM, 0, { s: 1 }), L(13, 8, 3.35, 7, WARM, 0, { s: 1 }),
  L(8, 11, 3.15, 8, WARM, 0, { s: 1 }), L(8, 13, 3.15, 8, [1, 0.8, 0.72], 0, { s: 1 }), L(16, 8, 3.3, 9, [1, 0.62, 0.3], 0, { s: 1, tube: 0 }),
  ...[[18, 8, -1.75, 7], [20, 8, -2.6, 10], [22, 4, -2.9, 9], [20, 5, -2.9, 8], [22, 11, -2.9, 9], [21, 14, -4.9, 6], [18, 16, -4.4, 9], [22, 17, -4.4, 10], [20, 19, -4.6, 9], [18, 19, -4.6, 7]].map(([i, j, y, r]) => L(i, j, y, r + 2.5, [1, 0.6, 0.28], 0, { s: 1, tube: 0 })), L(13, 18, -5.9, 8, [0.35, 0.55, 1], 0, { s: 1, tube: 0 }), L(12, 14, -6.6, 9, [1, 0.3, 0.16], 0, { s: 1, tube: 0 }), L(14, 12, -6.6, 9, [1, 0.3, 0.16], 0, { s: 1, tube: 0 }),
  L(11, 21, 3.15, 8, WARM, 0, { s: 1, x: -0.4 }), L(12, 21, 3.15, 8, WARM, 0, { s: 1, x: 0.4 }), L(11, 22, 3.15, 8, WARM, 0, { s: 1, x: -0.4 }), L(12, 22, 3.15, 8, WARM, 0, { s: 1, x: 0.4 }),
  L(6, 6, 2.92, 6.5, TUBE, 1), L(12, 6, 2.92, 6, WARM), L(20, 6, 2.92, 6, SICK, 1), L(7, 14, 2.92, 6, SICK, 1), L(12, 14, 2.92, 6, RED), L(20, 14, 2.92, 6.5, TUBE, 1),
  L(5, 9, 2.92, 5.5, RED, 0, { dir: 'z' }), L(18, 11, 2.92, 5.5, TUBE, 1, { dir: 'z' }), L(18, 15, 2.7, 4, [1, 0.6, 0.15], 0, { tube: 0 }),
  L(7, 8, 3.3, 8, [1, 0.35, 0.25], 0, { s: 1, dir: 'z', x: 0.5 }), L(9, 8, 3.35, 6, [1, 0.75, 0.6], 0, { s: 1, dir: 'z' }),
  L(16, 12, 2.95, 7, WARM, 0, { s: 1 }), L(10, 36, 2.75, 5.5, WARM, 0, { s: 1 }), L(18, 33, 2.75, 5.5, WARM, 0, { s: 1 }),
  L(3, 25, 5.3, 11, [0.9, 0.95, 1]), L(9, 25, 5.3, 10, [0.9, 0.95, 1], 1), L(6, 29, 5.3, 11, [1, 0.72, 0.4]), L(2, 33, 5.3, 10, [0.9, 0.95, 1], 1), L(10, 33, 5.3, 10, [1, 0.72, 0.4]), L(13, 28, 2.92, 6, RED, 0, { dir: 'z' }), L(13, 32, 2.92, 5.5, TUBE, 1, { dir: 'z' }), L(4, 37, 2.92, 7, SICK, 1),
  L(17, 25, 4.2, 9, [0.4, 0.75, 1], 0, { tube: 0 }), L(21, 25, 2.7, 6, [1, 0.62, 0.3], 0, { tube: 0 }), L(24, 28, 2.7, 6, SICK, 1, { dir: 'z' }), L(21, 32, 2.7, 6, [1, 0.62, 0.3], 1, { tube: 0 }), L(24, 34, 2.7, 5.5, RED, 0, { dir: 'z' }), L(16, 30, 2.7, 6, [1, 0.62, 0.3], 0, { tube: 0 }), L(16, 36, 2.7, 5.5, TUBE, 1, { dir: 'z' }), L(22, 39, 4, 8, RED, 1), L(24, 41, 4, 7, [0.9, 0.95, 1]), L(17, 40, 3.2, 8, [0.3, 0.6, 1], 0, { tube: 0 }),
  L(4, 2, 3.1, 7.5, [0.8, 0.72, 0.55], 1), L(10, 2, 6.2, 12, [0.75, 0.88, 1]), L(14, 2, 6.2, 12, [0.75, 0.88, 1], 1), L(21, 2, 3.3, 7, [0.45, 0.75, 1], 0), L(23, 3, 3.3, 4.5, RED, 1),
  L(2, 9, 3.1, 7, [0.55, 0.8, 1], 1), L(22, 11, 4.7, 9, MOON), L(20, 9, 4.7, 7, [1, 0.6, 0.25], 1), L(24, 10, 2.8, 9, MOON, 0, { tube: 0 }),
  L(25, 6, 2.92, 6, TUBE, 1), L(29, 6, 2.92, 6, WARM), L(33, 6, 2.92, 6, RED), L(26, 14, 2.92, 6, SICK, 1), L(31, 14, 2.92, 6, TUBE), L(34, 14, 2.92, 6, WARM, 1), L(27, 10, 2.92, 6, RED, 0, { dir: 'z' }), L(35, 10, 2.92, 6, TUBE, 1, { dir: 'z' }),
  L(30, 9, 6.7, 12, MOON), L(32, 11, 6.7, 12, [0.75, 0.88, 1], 1), L(31, 10, 6.4, 7, [1, 0.62, 0.3], 0, { tube: 0 }), L(27, 1, 3.45, 7.5, [0.7, 0.95, 1]), L(29, 4, 3.45, 5, RED, 1), L(33, 1, 5.1, 9, [1, 0.55, 0.22], 0, { tube: 0 }), L(34, 3, 5.1, 8, MOON, 0, { tube: 0 }),
  L(26, 17, 3.1, 7, [0.6, 0.85, 1], 1), L(28, 19, 3.1, 5.5, SICK), L(31, 17, 3.3, 7, WARM, 1), L(31, 19, 3.3, 5, TUBE), L(35, 17, 3.1, 7, [1, 0.72, 0.5], 1), L(35, 20, 3.1, 5.5, RED),
  L(28, 26, 4.8, 13, [0.5, 0.9, 0.85]), L(34, 26, 4.8, 13, [0.5, 0.9, 0.85], 1), L(31, 28, 4.8, 13, [1, 0.72, 0.45]), L(28, 30, 4.8, 13, [0.5, 0.9, 0.85], 1), L(34, 30, 4.8, 13, [0.5, 0.9, 0.85]),
  ...BACK.lamps.map(([i, j, f]) => ({ ...L(i, j, 2.68, 5.8, [1.6, 1.42, 0.86], f), quiet: 1 })),
  L(4, 17, 3.4, 8, [1, 0.62, 0.3], 0, { tube: 0 }), L(7, 18, 3.4, 8, [1, 0.62, 0.3], 1, { tube: 0 }), L(11, 17, 3.3, 6.5, SICK), L(14, 17, 3.3, 5.5, TUBE, 1), L(18, 17, 2.9, 6.5, [1, 0.9, 0.7]), L(22, 17, 4.9, 9, RED, 1),
];

// Signs and scrawls: { t: text, x, y, z, n: which way it faces, w: width, k: 'sign' | 'scrawl' | 'safe' }
const over = (d, n, t, k = 'sign') => ({ t, x: d.x + (n === 'e' ? 0.1 : n === 'w' ? -0.1 : 0), y: 2.55, z: d.z + (n === 's' ? 0.1 : n === 'n' ? -0.1 : 0), n, w: 1.5, k });
export const SIGNS = [
  over(WARDROBE_DOOR, 'e', 'Cosmetics', 'safe'), over(DIG_DOOR, 'w', 'Cave', 'safe'), over(MONSTER_DOOR, 'e', 'Be the Monster', 'warn'), over(D1.barracks, 's', 'Barracks'), over(D1.turbine, 's', 'Turbine hall'), over(D1.control, 's', 'Control room'), over(D1.cold, 'e', 'Cold store'), over(D1.mine, 'n', 'Deep mine', 'warn'), over(D1.canteen, 'n', 'Canteen'), over(D1.generator, 'n', 'Generators'), over(VAULT, 'n', 'Vault: keycard', 'warn'),
  over(D1.east1, 'w', 'East wing'), over(D1.east2, 'w', 'East wing'), over(D1.east1, 'e', 'Main hall'), over(D1.east2, 'e', 'Main hall'), over(D1.atriumN, 'n', 'Atrium'), over(D1.atriumS, 's', 'Atrium'), over(D1.atriumW, 'w', 'Atrium'), over(D1.atriumE, 'e', 'Atrium'), over(D1.theatre, 's', 'Theatre'), over(D1.chapel, 's', 'Chapel'), over(D1.morgue, 'n', 'Morgue', 'warn'), over(D1.laundry, 'n', 'Laundry'), over(D1.nursery, 'n', 'Nursery'),
  over(D1.dockW, 'w', 'Loading dock'), over(D1.dockN, 'n', 'Loading dock'), over(D1.dockS, 's', 'Loading dock'),
  over(SAFE_DOORS[0], 'n', 'Safe room', 'safe'), over(SAFE_DOORS[1], 's', 'Safe room', 'safe'), over(SAFE_DOORS[2], 'w', 'Safe room', 'safe'), over(SAFE_DOORS[3], 'e', 'Safe room', 'safe'),
  over(SAFE_DOORS[0], 's', 'Not safe', 'warn'), over(SAFE_DOORS[1], 'n', 'Not safe', 'warn'), over(SAFE_DOORS[2], 'e', 'Not safe', 'warn'), over(SAFE_DOORS[3], 'w', 'Not safe', 'warn'), over(STAFF_DOORS[0], 'w', 'Staff only', 'warn'), over(STAFF_DOORS[1], 'n', 'Staff only', 'warn'), over(STAFF_DOORS[2], 'e', 'Staff only', 'warn'), over(D1.office, 'n', 'Office'), over(D1.pump1, 'n', 'Pump room'), over(D1.pump2, 'n', 'Pump room'),
  { t: 'Reception', x: cellX(11) + 0.7, y: 2.4, z: cellZ(8) - 1.3, n: 's', w: 1.5, k: 'sign' }, { t: 'Beds', x: cellX(10) - 1.3, y: 2.15, z: cellZ(9) - 0.15, n: 'e', w: 0.9, k: 'sign' },
  { t: 'it looks like one of us', x: cellX(16) - 1.38, y: 1.6, z: cellZ(33), n: 'e', w: 2.2, k: 'scrawl' },
  { t: 'do not look away', x: cellX(10), y: 1.6, z: cellZ(6) + 1.38, n: 'n', w: 2.2, k: 'scrawl' }, { t: 'it can hear you talk', x: cellX(7), y: 1.5, z: cellZ(14) - 1.28, n: 's', w: 2.4, k: 'scrawl' },
  { t: 'stay in the light', x: cellX(14), y: 1.7, z: cellZ(6) + 1.38, n: 'n', w: 2, k: 'scrawl' }, { t: 'it only moves when you blink', x: cellX(16), y: 1.6, z: cellZ(14) + 1.38, n: 'n', w: 2.4, k: 'scrawl' },
  { t: 'nobody was discharged', x: cellX(20), y: 1.6, z: cellZ(6) + 1.38, n: 'n', w: 2.5, k: 'scrawl' }, { t: 'he is still on the ward', x: cellX(9), y: 1.6, z: cellZ(14) + 1.38, n: 'n', w: 2.4, k: 'scrawl' },
  { t: 'it wears their faces', x: cellX(18) + 1.38, y: 1.6, z: cellZ(9), n: 'w', w: 2.3, k: 'scrawl' }, { t: 'do not fall asleep', x: cellX(5) + 1.38, y: 1.6, z: cellZ(8), n: 'w', w: 2.2, k: 'scrawl' },
  { t: 'The deep', x: cellX(17) + 1.28, y: -0.72, z: cellZ(8), n: 'w', w: 1.5, k: 'warn' }, { t: 'keep digging', x: cellX(19) - 1.24, y: -5.2, z: cellZ(7) + 0.2, n: 'e', w: 1.8, k: 'scrawl' }, { t: 'it sleeps under the ward', x: cellX(19) - 0.3, y: -7.4, z: cellZ(18) - 1.24, n: 's', w: 2.2, k: 'scrawl' },
  { t: 'Level 15 only', x: cellX(13), y: -6.12, z: cellZ(17) - 1.2, n: 's', w: 1.7, k: 'warn' },
  { t: 'come and play', x: cellX(36) + 1.38, y: 1.3, z: cellZ(18), n: 'w', w: 1.9, k: 'scrawl' }, { t: 'he does not answer', x: cellX(33) + 1.4, y: 2.3, z: cellZ(0) - 1.38, n: 's', w: 2.4, k: 'scrawl' }, { t: 'one of these is not dead', x: cellX(25) - 1.38, y: 1.9, z: cellZ(18), n: 'e', w: 2.2, k: 'scrawl' }, { t: 'she is in the ceiling', x: cellX(29), y: 1.6, z: cellZ(14) - 1.28, n: 's', w: 2.3, k: 'scrawl' },
  { t: 'we dug too far', x: cellX(5) - 1.38, y: 1.6, z: cellZ(12), n: 'e', w: 2, k: 'scrawl' },
];
for (const s of SIGNS) if (s.n === 'e' && (s.t === 'Be the Monster' || (s.t === 'Not safe' && s.x < 0))) s.y = 2.88;      // over the pipe, not behind it
