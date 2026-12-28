// Makes your owner key the first time you start the server on your own computer. It is kept in data/owner-key.txt.
import { randomInt } from 'node:crypto'; import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const f = new URL('./data/owner-key.txt', import.meta.url), L = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
if (!existsSync(f)) { mkdirSync(new URL('./data/', import.meta.url), { recursive: true }); writeFileSync(f, Array.from({ length: 16 }, () => L[randomInt(L.length)]).join('')); }
console.log(readFileSync(f, 'utf8').trim());
