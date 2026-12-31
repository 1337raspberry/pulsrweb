import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { expect, test } from 'vitest';
import * as server from '../desktop/rolls.js';
import { keepRoll } from '../desktop/rolls.js';
import { MOST_LINE, SAVED_ROLLS_FILE, SAVE_ROLL_PATH, depthOf, lookOf, makeup, readSavedRoll, rollStats, savedRoll } from '../src/saved-rolls.js';
import { defaults, encode } from '../src/settings.js';

const line = (values, how) => JSON.stringify(savedRoll(values, encode(values, null), how));
const look = (preset, change = {}) => ({ ...defaults(preset), ...change });

test('the writer and the page agree on where rolls go', () => {
  expect(server.SAVE_ROLL_PATH).toBe(SAVE_ROLL_PATH);
  expect(server.SAVED_ROLLS_FILE).toBe(SAVED_ROLLS_FILE);
  expect(server.MOST_LINE).toBe(MOST_LINE);
});

test('a saved roll keeps its look as link text and puts the same look back', () => {
  const values = look('division', { filter: 'echo', palette: 'dracula', colours: defaults('division', 'dracula').colours });
  const kept = readSavedRoll(line(values, { wild: true, locked: ['scene'], version: '9.9.9' }));
  expect(kept.wild).toBe(true);
  expect(kept.locked).toEqual(['scene']);
  expect(kept.version).toBe('9.9.9');
  expect(kept.settings.filter).toBe('echo');
  expect(Number.isNaN(Date.parse(kept.saved))).toBe(false);
  const back = lookOf(kept);
  for (const name of ['preset', 'scene', 'shape', 'line', 'tint', 'backdrop', 'filter', 'filter2', 'palette', 'colours']) expect(back[name], name).toBe(values[name]);
});

test('a roll saved in milky mode says what was laid over it, and its look is without it', () => {
  const values = look('division');
  const kept = readSavedRoll(line(values, { over: ['doily', 'foil'] }));
  expect(kept.over).toEqual(['doily', 'foil']);
  expect(lookOf(kept)).toMatchObject({ filter: 'none', filter2: 'none' });
  expect(readSavedRoll(line(values, {}))).not.toHaveProperty('over');
});

test('a line that is not a saved roll is passed over', () => {
  expect(readSavedRoll('')).toBe(null);
  expect(readSavedRoll('not json')).toBe(null);
  expect(readSavedRoll('{"saved":"x"}')).toBe(null);
  expect(readSavedRoll('[1,2]')).toBe(null);
});

test('the stats count each value and each kind of picture', () => {
  const echo = look('division', { filter: 'echo' });
  const echoSecond = look('division', { filter2: 'echo', filter: 'none' });
  const world = look('dunes');
  const text = [line(echo), line(echoSecond), line(world), 'junk', ''].join('\n');
  const stats = rollStats(text);
  expect(stats.rolls).toBe(3);
  expect(Object.fromEntries(stats.depth.map(([kind, count]) => [kind, count]))).toEqual({ '2D': 2, '3D world': 1 });
  // A filter is counted once a roll, in whichever slot it is.
  const echoes = stats.filters.find(([name]) => name === 'echo');
  expect(echoes[1]).toBe(2);
  expect(echoes[2]).toBeCloseTo(2 / 3);
  // Every slot is counted, not only the filters.
  for (const name of ['preset', 'scene', 'shape', 'line', 'tint', 'backdrop', 'palette', 'colours', 'flow']) expect(stats.choices[name], name).toBeDefined();
  expect(stats.choices.scene.listed).toBeGreaterThan(1);
  expect(stats.sliders.rows.least).toBeLessThanOrEqual(stats.sliders.rows.most);
});

test('rolls with the same entries in every slot are counted as alike', () => {
  const one = look('division', { filter: 'echo', filter2: 'bleed', peak: 0.4 });
  const other = look('division', { filter: 'bleed', filter2: 'echo', peak: 0.9 });
  expect(makeup(one)).toBe(makeup(other));
  const stats = rollStats([line(one), line(other), line(look('dunes'))].join('\n'));
  expect(stats.alike).toHaveLength(1);
  expect(stats.alike[0][1]).toBe(2);
});

test('a flat scene is told apart from a 3D world', () => {
  expect(depthOf({ scene: 'none' })).toBe('2D');
  expect(depthOf({ scene: 'highway' })).toBe('flat scene');
  expect(depthOf({ scene: 'dunes' })).toBe('3D world');
});

test('the writer adds a roll once, as one line, and turns away anything that is not one', () => {
  const file = path.join(mkdtempSync(path.join(tmpdir(), 'pulsr-rolls-')), 'rolls', 'saved.jsonl');
  expect(keepRoll(file, 'not json')).toEqual({ ok: false, why: 'not a saved roll' });
  expect(keepRoll(file, '{"look":""}').ok).toBe(false);
  expect(existsSync(file)).toBe(false);
  // Spread over lines as it comes, kept as one.
  expect(keepRoll(file, '{\n "look": "preset=moon"\n}')).toEqual({ ok: true, count: 1, already: false });
  expect(keepRoll(file, '{"look":"preset=moon","wild":true}')).toEqual({ ok: true, count: 1, already: true });
  expect(keepRoll(file, '{"look":"preset=sea"}')).toEqual({ ok: true, count: 2, already: false });
  expect(readFileSync(file, 'utf8')).toBe('{"look":"preset=moon"}\n{"look":"preset=sea"}\n');
});
