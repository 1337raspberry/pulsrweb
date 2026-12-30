// Photographs every sprite of the corridor game and packs them into
// src/looks/print/idkfa-art.bin (what is in the file is said in idkfa-art.js beside it).
//
//   node scripts/idkfa/bake.mjs [--only soldier,imp]
//
// Each module in MODELS exports `sprites`, a list of [name, () => sprite]. With --only, just
// those modules are photographed again and the rest are kept as they are in the file.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { deflateRawSync } from 'node:zlib';
import { readArt } from '../../src/looks/print/idkfa-art.js';

const MODELS = ['soldier', 'imp', 'bull', 'shots', 'guns', 'face', 'goods', 'props'];

const FILE = new URL('../../src/looks/print/idkfa-art.bin', import.meta.url);
const at = process.argv.indexOf('--only');
const only = at < 0 ? null : process.argv[at + 1].split(',');

const kept = only && existsSync(FILE) ? await readArt(new Uint8Array(readFileSync(FILE)).buffer) : {};
const owners = {};
const art = {};
for (const name of MODELS) {
  const file = new URL(`./${name}.mjs`, import.meta.url);
  if (!existsSync(file)) continue;
  const { sprites } = await import(file);
  const again = !only || only.includes(name);
  const began = performance.now();
  for (const [sprite, make] of sprites) {
    if (owners[sprite]) throw new Error(`${sprite} is in both ${owners[sprite]} and ${name}`);
    owners[sprite] = name;
    if (again) art[sprite] = make();
    else if (kept[sprite]) art[sprite] = kept[sprite];
  }
  if (again) console.log(`${name}: ${sprites.length} sprites in ${((performance.now() - began) / 1000).toFixed(1)} s`);
}
const list = Buffer.from(JSON.stringify(Object.entries(art).map(([name, { w, h, ox, oy }]) => [name, w, h, ox, oy])));
const head = Buffer.alloc(4);
head.writeUInt32LE(list.length);
const packed = deflateRawSync(Buffer.concat(Object.values(art).map(({ data }) => Buffer.from(data))), { level: 9 });
writeFileSync(FILE, Buffer.concat([head, list, packed]));
console.log(`${Object.keys(art).length} sprites, ${((4 + list.length + packed.length) / 1024).toFixed(0)} kB`);
