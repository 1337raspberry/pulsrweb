import { expect, test } from 'vitest';
import { BANDS, COLUMNS, LOST, RANKS, apart, columnOf, createField, rankOf } from '../src/looks/print/hexes-field.js';

const base = { dt: 1 / 60, each: 6, rows: 15, columns: 13, drop: false };
const quiet = new Float32Array(BANDS);
const run = (field, seconds, at, from = 0) => {
  let changes = 0;
  let before = field.plates.map((p) => p.on);
  for (let i = 0; i < seconds * 60; i++) {
    field.update({ ...base, cuts: from + i, heard: quiet, ...at(i / 60) });
    const now = field.plates.map((p) => p.on);
    if (now.some((on, n) => on !== before[n])) changes += 1;
    before = now;
  }
  return changes;
};

test('the live column stands at full level on the frame it is heard', () => {
  const field = createField();
  run(field, 1, () => ({}));
  const heard = new Float32Array(BANDS);
  heard[0] = 1;
  field.update({ ...base, cuts: 60, heard });
  expect(field.levels[0]).toBe(1);
  expect(field.levels[5 * COLUMNS]).toBe(0);
});

test('a sound steps outwards a column at a time at its own height and keeps its level', () => {
  const field = createField();
  const heard = new Float32Array(BANDS).fill(0);
  heard.fill(1, 20, 23);
  run(field, 2, (t) => (t < 0.1 ? { heard } : {}));
  const loudest = (c) => Array.from({ length: base.rows }, (_, r) => field.levels[c + r * COLUMNS]);
  const at = Array.from({ length: COLUMNS }, (_, c) => c).filter((c) => Math.max(...loudest(c)) === 1);
  expect(at.length).toBeGreaterThan(0);
  expect(at[0]).toBeGreaterThan(15);
});

test('every band is in some tile of a column, odd or even', () => {
  for (const odd of [0, 1]) for (let i = 0; i < BANDS; i++) {
    const heard = new Float32Array(BANDS);
    heard[i] = 1;
    if (odd && i < 2) continue; // an odd column starts half a tile up
    expect(Math.max(...columnOf(heard, base.rows, odd)), `${odd} ${i}`).toBe(1);
  }
});

test('a kick on its own posts no plate, a held note does, and plates change less than three times a second', () => {
  const kick = createField();
  run(kick, 12, (t) => ({ heard: new Float32Array(BANDS).map((_, i) => (i < 10 ? Math.exp(-(t % 0.5) * 9) : 0)) }));
  expect(kick.plates.some((p) => p.on)).toBe(false);
  const held = createField();
  const changes = run(held, 12, () => ({ heard: new Float32Array(BANDS).map((_, i) => (i < 14 ? 0.8 : 0)) }));
  expect(held.plates.some((p) => p.on)).toBe(true);
  expect(changes / 12).toBeLessThan(3);
});

test('a drop loses the whole map and gives it back', () => {
  const field = createField();
  run(field, LOST.over + 0.2, () => ({ drop: true }));
  expect(field.share).toBe(1);
  run(field, 3, () => ({}), 200);
  expect(field.share).toBe(0);
});

test('distances on the lattice, and ranks', () => {
  expect(apart([2, 3], [2, 5])).toBe(2);
  for (const near of [[2, 4], [2, 2], [3, 3], [3, 2], [1, 3], [1, 2]]) expect(apart([2, 3], near)).toBe(1);
  for (const near of [[3, 4], [3, 2], [4, 3], [4, 4], [2, 3], [2, 4]]) expect(apart([3, 3], near), String(near)).toBe(1);
  expect(rankOf(0)).toBe(0);
  expect(rankOf(1)).toBe(RANKS.length);
});
