#!/usr/bin/env node
// What the rolls kept by hand (rolls/saved.jsonl) are made of: for each slot and setting,
// how often each value comes up, so that a list meant to be a fair spread of looks can be
// seen not to lean on one filter, one scene or one kind of picture.
//
//   node scripts/rolls-stats.mjs            the ten commonest of each, and the repeats
//   node scripts/rolls-stats.mjs --all      every value seen
//   node scripts/rolls-stats.mjs --json     the counts as JSON
//   node scripts/rolls-stats.mjs <file>     another file of saved rolls
//
// A value is marked * where it is more than LEANS times as common as an even spread over
// the values its setting could hold would make it, and seen at least LEANS_AT times.

import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SAVED_ROLLS_FILE, rollStats } from '../src/saved-rolls.js';

const LEANS = 2;
const LEANS_AT = 3;
// How many values of each setting are listed without --all.
const SHOWN = 10;

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const file = args.find((arg) => !arg.startsWith('--')) ?? join(root, SAVED_ROLLS_FILE);
if (!existsSync(file)) {
  console.log(`no saved rolls yet: ${file} is not there`);
  process.exit(0);
}
const stats = rollStats(readFileSync(file, 'utf8'));
if (args.includes('--json')) {
  console.log(JSON.stringify(stats, null, 2));
  process.exit(0);
}

const all = args.includes('--all');
const percent = (share) => `${(share * 100).toFixed(0).padStart(3)}%`;
const pad = (rows) => Math.max(0, ...rows.map(([value]) => String(value).length));

function list(title, rows, listed = 0, note = '') {
  const seen = listed ? `, ${rows.length} of ${listed} seen` : '';
  console.log(`\n${title}${seen}${note}`);
  const width = pad(rows);
  const even = listed ? 1 / listed : 0;
  if (!rows.length) console.log('  none');
  for (const [value, count, share] of all ? rows : rows.slice(0, SHOWN)) {
    const leans = even && share > LEANS * even && count >= LEANS_AT ? ' *' : '';
    console.log(`  ${String(value).padEnd(width)}  ${String(count).padStart(4)}  ${percent(share)}${leans}`);
  }
  if (!all && rows.length > SHOWN) console.log(`  … ${rows.length - SHOWN} more (--all)`);
}

console.log(`${stats.rolls} rolls kept, ${percent(stats.wild).trim()} wild, ${percent(stats.flat).trim()} with no 3D worlds`);
list('kind of picture', stats.depth);
for (const [name, rows] of Object.entries(stats.choices)) list(name, rows, rows.listed, name === 'filter' || name === 'filter2' ? ' (this slot only)' : '');
list('filters, either slot (share of all rolls)', stats.filters, stats.choices.filter?.listed - 1);
list('objects (share of all rolls)', stats.objects);
console.log('\nsliders (least, middle, most)');
for (const [name, { least, middle, most }] of Object.entries(stats.sliders)) console.log(`  ${name}: ${least}, ${middle}, ${most}`);
if (stats.alike.length) list('alike: the same scene / shape / line / tint / backdrop / filters', stats.alike);
else console.log('\nno two rolls have the same scene, shape, line, tint, backdrop and filters');
