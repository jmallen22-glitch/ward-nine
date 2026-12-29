// Everything players can wear and every mod, used by the client and the server.
export const COSMETICS = {
  hat: [
    { id: 'none', name: 'Just the lamp', price: 0 },
    { id: 'cone', name: 'Road cone', price: 60 },
    { id: 'party', name: 'Party hat', price: 80 },
    { id: 'bucket', name: 'Bucket', price: 90 },
    { id: 'antlers', name: 'Antlers', price: 140 },
    { id: 'tophat', name: 'Top hat', price: 160 },
    { id: 'candles', name: 'Candle ring', price: 120, gems: true },
    { id: 'crown', name: 'Crown', price: 240, gems: true },
    { id: 'nurse', name: 'Nurse cap', price: 100 },
    { id: 'chef', name: 'Chef hat', price: 90 },
    { id: 'propeller', name: 'Propeller cap', price: 110 },
    { id: 'headphones', name: 'Headphones', price: 130 },
    { id: 'wizard', name: 'Wizard hat', price: 180 },
    { id: 'pirate', name: 'Pirate hat', price: 200 },
    { id: 'horns', name: 'Horns', price: 160, gems: true },
    { id: 'halo', name: 'Halo', price: 300, gems: true },
  ],
  face: [
    { id: 'none', name: 'Plain', price: 0 },
    { id: 'goggles', name: 'Goggles', price: 50 },
    { id: 'tache', name: 'Moustache', price: 70 },
    { id: 'shades', name: 'Shades', price: 110 },
    { id: 'respirator', name: 'Respirator', price: 150 },
    { id: 'beard', name: 'Beard', price: 180 },
    { id: 'nose', name: 'Clown nose', price: 45 },
    { id: 'patch', name: 'Eyepatch', price: 60 },
    { id: 'bandage', name: 'Bandages', price: 80 },
    { id: 'plague', name: 'Plague mask', price: 220 },
  ],
  suit: [
    { id: 'clay', name: 'Rust', price: 0, color: 0x9a4f30 },
    { id: 'slate', name: 'Slate', price: 0, color: 0x566270 },
    { id: 'moss', name: 'Moss', price: 40, color: 0x6f8a3c },
    { id: 'plum', name: 'Plum', price: 40, color: 0x834a78 },
    { id: 'mustard', name: 'Mustard', price: 40, color: 0xd9a02e },
    { id: 'chalk', name: 'Chalk', price: 90, color: 0xdcd6c8 },
    { id: 'soot', name: 'Silverback', price: 90, color: 0x34343a },
    { id: 'pink', name: 'Hot pink', price: 120, color: 0xf0549a },
  ],
  lamp: [
    { id: 'warm', name: 'Tungsten', price: 0, color: 0xffd9a0 },
    { id: 'white', name: 'Halogen', price: 30, color: 0xf4f7ff },
    { id: 'green', name: 'Toxic', price: 70, color: 0x9dff8a },
    { id: 'blue', name: 'Ice', price: 70, color: 0x86c8ff },
    { id: 'violet', name: 'Blacklight', price: 60, gems: true, color: 0xb98aff },
    { id: 'red', name: 'Darkroom', price: 60, gems: true, color: 0xff6a5c },
  ],
  skin: [
    { id: 'ember', name: 'Ember', price: 0, color: 0x3a3230, glow: 0xff7a1f },
    { id: 'bone', name: 'Bone', price: 80, gems: true, color: 0xcfc4ad, glow: 0xff2d1a },
    { id: 'rime', name: 'Rime', price: 120, gems: true, color: 0x7d9bab, glow: 0x7fe9ff },
    { id: 'gilt', name: 'Gilt', price: 200, gems: true, color: 0xc7962f, glow: 0xfff0a0 },
  ],
};
export const SLOT_NAMES = { hat: 'Hats', face: 'Face', suit: 'Fur', lamp: 'Lamp', skin: 'Monster skin' };
export const DEFAULT_LOOK = { hat: 'none', face: 'none', suit: 'slate', lamp: 'warm', skin: 'ember' };

export function item(slot, id) {
  return COSMETICS[slot].find(i => i.id === id) || COSMETICS[slot][0];
}
export function cleanLook(look) {
  const out = {};
  for (const slot in COSMETICS) out[slot] = item(slot, look && look[slot]).id;
  out.col = look && /^[0-9]{3}$/.test(look.col) ? look.col : '643';       // fur colour: red, green, blue, 0 to 9 each
  return out;
}
export function randomLook(rand = Math.random) {
  const out = {};
  for (const slot in COSMETICS) out[slot] = COSMETICS[slot][Math.floor(rand() * COSMETICS[slot].length)].id;
  out.col = Array.from({ length: 3 }, () => Math.floor(rand() * 10)).join('');
  return out;
}

// Three mod menus, each bought once with real money. `sku` is the matching add-on in Meta's Developer Dashboard,
// which is also where the price is set.
export const PACKS = [
  { id: 'basic', name: 'Basic menu', sku: 'mod_menu_basic', line: 'Silly stuff and easy movement' },
  { id: 'plus', name: 'Plus menu', sku: 'mod_menu_plus', line: 'Fly, platforms, see through walls' },
  { id: 'max', name: 'Max menu', sku: 'mod_menu_max', line: 'Bend the whole base' },
];
// `host: true` mods change the whole room, so only the room's host may use them.
export const MODS = [
  { id: 'speed', pack: 'basic', name: 'Speed boost', tip: 'Launch twice as hard' },
  { id: 'lowgrav', pack: 'basic', name: 'Low gravity', tip: 'Moon base' },
  { id: 'bighead', pack: 'basic', name: 'Big head', tip: 'Very big' },
  { id: 'rainbow', pack: 'basic', name: 'Rainbow fur', tip: 'Cycles colours' },
  { id: 'tiny', pack: 'basic', name: 'Tiny', tip: 'Half size' },
  { id: 'bright', pack: 'basic', name: 'Full bright', tip: 'Where is the fun' },
  { id: 'fly', pack: 'plus', name: 'Fly', tip: 'Hold A (VR) or F' },
  { id: 'arms', pack: 'plus', name: 'Long arms', tip: 'Double reach' },
  { id: 'plats', pack: 'plus', name: 'Platforms', tip: 'Grip, or hold E' },
  { id: 'esp', pack: 'plus', name: 'See through walls', tip: 'A box around everyone' },
  { id: 'giant', pack: 'plus', name: 'Giant', tip: 'Fills a corridor' },
  { id: 'quiet', pack: 'plus', name: 'Silent', tip: 'Monsters cannot hear you' },
  { id: 'noclip', pack: 'max', name: 'Noclip', tip: 'Walk through walls' },
  { id: 'god', pack: 'max', name: 'Untouchable', tip: 'Cannot be caught' },
  { id: 'freeze', pack: 'max', name: 'Freeze monsters', tip: 'Host only', host: true },
  { id: 'disco', pack: 'max', name: 'Disco base', tip: 'Host only', host: true },
  // Only the owner and co-owners have these. The second half changes everybody in the room
  { id: 'superspeed', pack: 'owner', name: 'Super speed', tip: 'Much faster than Speed', owner: true },
  { id: 'superjump', pack: 'owner', name: 'Super jump', tip: 'Every push throws you up', owner: true },
  { id: 'colossal', pack: 'owner', name: 'Colossal', tip: 'Bigger than Giant', owner: true },
  { id: 'mini', pack: 'owner', name: 'Mini', tip: 'Smaller than Tiny', owner: true },
  { id: 'gold', pack: 'owner', name: 'Golden fur', tip: 'Everyone sees you shine', owner: true },
  { id: 'headspin', pack: 'owner', name: 'Spinning head', tip: 'Round and round', owner: true },
  { id: 'halo', pack: 'owner', name: 'Glowing', tip: 'A light all around you', owner: true },
  { id: 'loud', pack: 'owner', name: 'Loud voice', tip: 'The whole room hears you', owner: true },
  { id: 'tele', pack: 'owner', name: 'Teleport', tip: 'Point and pull the trigger', owner: true },
  { id: 'rocket', pack: 'owner', name: 'Rocket hands', tip: 'Hold grip: fly that way', owner: true },
  { id: 'spider', pack: 'owner', name: 'Spider hands', tip: 'Grip holds on to any wall', owner: true },
  { id: 'bounce', pack: 'owner', name: 'Bouncy', tip: 'You bounce off everything', owner: true },
  { id: 'feather', pack: 'owner', name: 'Feather', tip: 'Fall very slowly', owner: true },
  { id: 'trail', pack: 'owner', name: 'Rainbow trail', tip: 'Colours follow you', owner: true },
  { id: 'fire', pack: 'owner', name: 'Fire trail', tip: 'Sparks behind you', owner: true },
  { id: 'lasers', pack: 'owner', name: 'Laser eyes', tip: 'Red beams where you look', owner: true },
  { id: 'paws', pack: 'owner', name: 'Giant hands', tip: 'Very big hands', owner: true },
  { id: 'neck', pack: 'owner', name: 'Long neck', tip: 'Like a giraffe', owner: true },
  { id: 'fliphead', pack: 'owner', name: 'Upside down head', tip: 'Chin up', owner: true },
  { id: 'noodle', pack: 'owner', name: 'Noodle arms', tip: 'They will not stay still', owner: true },
  { id: 'deep', pack: 'owner', name: 'Deep voice', tip: 'Like a giant', owner: true },
  { id: 'squeak', pack: 'owner', name: 'Squeaky voice', tip: 'Like a mouse', owner: true },
  { id: 'robot', pack: 'owner', name: 'Robot voice', tip: 'Beep boop', owner: true },
  { id: 'echo', pack: 'owner', name: 'Echo voice', tip: 'Like in a cave', owner: true },
  { id: 'custom', pack: 'boss', name: 'My numbers', tip: 'The sliders in the owner menu', owner: true },
  { id: 'moon', pack: 'room', name: 'Moon gravity', tip: 'Everybody floats', host: true, owner: true },
  { id: 'tinyall', pack: 'room', name: 'Everyone tiny', tip: 'Half size', host: true, owner: true },
  { id: 'giantall', pack: 'room', name: 'Everyone giant', tip: 'Mind your head', host: true, owner: true },
  { id: 'headsall', pack: 'room', name: 'Big heads', tip: 'On everybody', host: true, owner: true },
  { id: 'fastall', pack: 'room', name: 'Everyone fast', tip: 'Speed for all', host: true, owner: true },
  { id: 'rainbowall', pack: 'room', name: 'Rainbow party', tip: 'Everybody cycles colours', host: true, owner: true },
  { id: 'blackout', pack: 'room', name: 'Lights out', tip: 'Only torches work', host: true, owner: true },
  { id: 'safeall', pack: 'room', name: 'Nobody dies', tip: 'Monsters cannot catch anyone', host: true, owner: true },
  { id: 'squeakall', pack: 'room', name: 'Squeaky voices', tip: 'Everybody sounds like a mouse', host: true, owner: true },
  { id: 'bounceall', pack: 'room', name: 'Bouncy floor', tip: 'Everybody bounces', host: true, owner: true },
  { id: 'icefloor', pack: 'room', name: 'Ice floor', tip: 'Everybody slides', host: true, owner: true },
  { id: 'neckall', pack: 'room', name: 'Long necks', tip: 'On everybody', host: true, owner: true },
  { id: 'redall', pack: 'room', name: 'Red lights', tip: 'The whole hospital turns red', host: true, owner: true },
];
export const MOD_IDS = new Set(MODS.map(m => m.id));

// Generated names only: nothing to type in a headset and nothing to moderate.
const A = ['Dusty', 'Quiet', 'Lucky', 'Rusty', 'Brisk', 'Grim', 'Sooty', 'Wobbly', 'Nervous', 'Bold', 'Sleepy', 'Crooked', 'Gritty', 'Hasty', 'Mild', 'Salty'];
const B = ['Mole', 'Pick', 'Lantern', 'Canary', 'Boot', 'Shovel', 'Badger', 'Pebble', 'Kettle', 'Cricket', 'Bolt', 'Ferret', 'Anvil', 'Newt', 'Bucket', 'Cinder'];
export function makeName(rand = Math.random) {
  return A[Math.floor(rand() * A.length)] + B[Math.floor(rand() * B.length)] + Math.floor(10 + rand() * 90);
}
/** A name somebody typed: 3 to 12 capitals and numbers, nothing nasty, and nothing that pretends to be staff. The server checks this, so it cannot be got round. */
const NASTY = 'FUCK FUK FCK SHIT CUNT BITCH NIGG NIGA NGGR FAG DYKE TRANNY RETARD RAPE RAPIST PEDO PAEDO NAZI HITLER KKK PORN SEX DICK COCK PENIS PUSSY VAGINA WHORE SLUT CUM BOOB TITS WANK TWAT BASTARD ANAL ANUS CHINK SPIC KIKE COON PAKI JIZZ DILDO HORNY MOLEST SUICIDE KILLURSELF KYS ISIS'.split(' '), TITLES = /^(THE|REAL)?(OWNER|STAFF|ADMIN|MODERATOR|MOD)[0-9]*$/;
export function okName(n) {
  if (typeof n !== 'string' || !/^[A-Z0-9]{3,12}$/.test(n)) return false;
  n = n.replace('SSEX', 'S');      // Essex and Sussex are fine
  const plain = n.replace(/[013457894]/g, c => ({ 0: 'O', 1: 'I', 3: 'E', 4: 'A', 5: 'S', 7: 'T', 8: 'B', 9: 'G' })[c]), once = plain.replace(/(.)\1+/g, '$1'), hit = l => l.some(w => n.includes(w) || plain.includes(w) || once.includes(w.replace(/(.)\1+/g, '$1')) && w.length > 3);
  return !hit(NASTY) && !TITLES.test(n) && !TITLES.test(plain);
}
const MADE = new RegExp(`^(${A.join('|')})(${B.join('|')})[1-9][0-9]$`);
export const cleanName = n => (typeof n === 'string' && (MADE.test(n) || okName(n)) ? n : makeName());

/** Private codes: three to eight letters or digits, chosen by the players. */
export const cleanCode = c => { const s = String(c ?? '').toUpperCase().replace(/[^A-Z0-9]/g, ''); return s.length >= 3 && s.length <= 8 ? s : null; };

// Monsters you unlock by mining. `level` is what you need to play as one.
export const MONSTERS = [
  { id: 'hush', name: 'The Hush', level: 1, line: 'Hears you run. Can vanish', speed: 1, reach: 1, shriek: 14, power: { id: 'vanish', name: 'Vanish', tip: 'Nobody can see you for 5 seconds', every: 22, lasts: 5 } },
  { id: 'patient', name: 'The Patient', level: 4, line: 'Makes no sound. Can blink', speed: 1.12, reach: 1, shriek: 20, power: { id: 'blink', name: 'Blink', tip: 'Jump 8 metres in the way you are facing', every: 12, lasts: 0.3 } },
  { id: 'warden', name: 'The Warden', level: 8, line: 'Very long reach. Can charge', speed: 0.94, reach: 1.35, shriek: 16, power: { id: 'charge', name: 'Charge', tip: 'Double speed for 3 seconds', every: 16, lasts: 3 } },
  { id: 'choir', name: 'The Choir', level: 12, line: 'Shrieks twice as often. Can wail', speed: 0.98, reach: 1.05, shriek: 7, power: { id: 'wail', name: 'Wail', tip: 'Slows everybody near you for 4 seconds', every: 20, lasts: 1 } },
  { id: 'stag', name: 'The Stag', level: 16, line: 'The fastest thing in the base. Can stomp', speed: 1.18, reach: 1.15, shriek: 18, power: { id: 'stomp', name: 'Stomp', tip: 'Freezes everybody close to you for a moment', every: 20, lasts: 0.6 } },
  { id: 'surgeon', name: 'The Surgeon', level: 20, line: 'Blades for fingers. Can put your light out', speed: 1.04, reach: 1.25, shriek: 15, power: { id: 'dark', name: 'Lights out', tip: 'Every torch near you dies for 6 seconds', every: 20, lasts: 1 } },
  { id: 'matron', name: 'The Matron', level: 25, line: 'You go when she calls', speed: 1.06, reach: 1.1, shriek: 12, power: { id: 'call', name: 'Come here', tip: 'Drags the closest person you can see towards you', every: 18, lasts: 0.6 } },
  { id: 'shard', name: 'The Shard', level: 30, line: 'Comes up through the floor', speed: 0.92, reach: 1.3, shriek: 18, power: { id: 'burrow', name: 'Burrow', tip: 'Dig down, and come up close to somebody', every: 24, lasts: 0.8 } },
  { id: 'widow', name: 'The Widow', level: 35, line: 'Four legs too many. Can spin a web', speed: 1.1, reach: 1.2, shriek: 15, power: { id: 'web', name: 'Web', tip: 'Sticks the closest person you can see to the floor', every: 18, lasts: 0.6 } },
];
/** Ways to play Be the Monster. */
export const MODES = ['classic', 'shift', 'duo', 'infect', 'flood', 'back'];
/** Things from the gear shop, for the main map. The bag and the map last for ever; the others are used up. */
export const GEAR = [{ id: 'map', name: 'Map', price: 120 }, { id: 'bag', name: 'Big bag', price: 150 }, { id: 'trap', name: 'Trap', price: 25, most: 5 }, { id: 'flash', name: 'Flash bomb', price: 20, most: 5 }, { id: 'tunes', name: 'Soundboard', price: 300 }];
/** Why somebody can be reported on the board. */
export const REASONS = ['Cheating', 'Being mean', 'Bad name'];
/** The soundboard, bought in the gear shop. The music is by Kevin MacLeod, see public/sound-credits.txt. */
export const MUSIC = [{ id: 'monkeys', name: 'Spinning Monkeys' }, { id: 'snitch', name: 'Sneaky Snitch' }, { id: 'duck', name: 'Fluffing a Duck' }, { id: 'polka', name: 'Spazzmatica Polka' }, { id: 'hyper', name: 'Hyperfun' }, { id: 'hustle', name: 'Hustle' }, { id: 'weasel', name: 'Scheming Weasel' }, { id: 'club', name: 'Club Seamus' }, { id: 'cloud', name: 'Cloud Dancer' }, { id: 'grand', name: 'Le Grand Chase' }, { id: 'farting', name: 'Farting Around' }, { id: 'swing', name: 'Hillbilly Swing' }, { id: 'brazil', name: 'Brazilian Phonk' }, { id: 'slay', name: 'SLAY' }, { id: 'meta', name: 'Metaphonk' }, { id: 'execution', name: 'Phonk Execution' }, { id: 'fury', name: 'Fury' }, { id: 'badly', name: 'Badly' }];
export const SOUNDS = [{ id: 'airhorn', name: 'Air horn' }, { id: 'boom', name: 'Boom' }, { id: 'boing', name: 'Boing' }, { id: 'drums', name: 'Ba dum tss' }, { id: 'trombone', name: 'Sad trombone' }, { id: 'quack', name: 'Quack' }, { id: 'whoopee', name: 'Whoopee' }, { id: 'laugh', name: 'Evil laugh' }, { id: 'scratch', name: 'Record scratch' }, { id: 'laser', name: 'Laser' }, { id: 'ghost', name: 'Ghost' }, { id: 'wetfart', name: 'Echo fart' }, { id: 'triplefart', name: 'Triple fart' }, { id: 'fartlaugh', name: 'Fart and laugh' }, { id: 'synthfart', name: 'Robot fart' }, { id: 'goat', name: 'Goat' }, { id: 'donkey', name: 'Donkey scream' }, { id: 'kitty', name: 'Begging cat' }, { id: 'monkey', name: 'Monkey laugh' }, { id: 'nasal', name: 'Nose laugh' }, { id: 'fallman', name: 'Falling man' }, { id: 'nonono', name: 'No no no' }, { id: 'lips', name: 'Lip smacking' }, { id: 'kiss', name: 'Kiss kiss' }, { id: 'clown', name: 'Clown horn' }, { id: 'balloon', name: 'Balloon' }, { id: 'gibber', name: 'Gibberish' }];
export const monster = id => MONSTERS.find(m => m.id === id) || MONSTERS[0];
/** Experience needed to go from one level to the next grows a little each time. */
export const levelOf = xp => { let l = 1, need = 60; xp = Math.max(0, xp | 0); while (xp >= need && l < 50) { xp -= need; l++; need = Math.round(need * 1.25); } return { level: l, into: xp, need }; };
