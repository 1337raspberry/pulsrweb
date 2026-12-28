import { expect, test } from 'vitest';
import { beside, piecesOf, placeAt, turnedTo } from '../src/looks/print/poster-routes.js';
import { curveOf, follows } from '../src/looks/print/reticle-curves.js';
import { CHARACTERS, DESTINATIONS, LONGEST, NAMES, NOWHERE, REMARKS, fallAt, flapsFor, loudestOf, remarkFor } from '../src/looks/print/fleetings-plan.js';
import { ATLAS, BANDS as YARN_BANDS, CASTS, KEPT, MOTIF, MOTIFS, PICTURE, SOUND, UNRAVELS, YARNS, createRows, dropAt, patternAt, swing as swingBack } from '../src/looks/print/jumper-rows.js';
import { ANGLES, BANDS as PETAL_BANDS, MOST as MOST_SHEETS, PETALS, createStack, cutInto, soften } from '../src/looks/print/search-sheets.js';
import { BANDS as TRACK_BANDS, TRACKS } from '../src/looks/print/trackwork-routes.js';

const BEND = [[0, 0], [1, 0], [2, 1]];

test('a line moved aside keeps its distance through a corner', () => {
  const [first, corner, last] = beside(BEND, 0.1);
  expect(first).toEqual([0, 0.1]);
  expect(corner[1]).toBeCloseTo(0.1);
  // From the second piece, which runs up at 45 degrees, it is just as far.
  for (const [x, y] of [corner, last]) expect((y - (x - 1)) * Math.SQRT1_2).toBeCloseTo(0.1);
});

test('sound goes on from one piece of a track to the next, and stands still in the corner', () => {
  const reach = 0.1;
  const [a, b] = piecesOf(BEND, reach);
  expect(a.end).toBeCloseTo(-Math.tan(Math.PI / 8));
  expect(b.start).toBeCloseTo(Math.tan(Math.PI / 8));
  expect(b.from).toBeCloseTo(1 - Math.tan(Math.PI / 8) * reach);
  expect(placeAt([a, b], 0.5, reach)).toMatchObject({ x: 0.5, y: 0, turn: 0 });
  expect(placeAt([a, b], 9, reach)).toBeNull();
});

test('a tall picture has the sheet turned on end', () => {
  const on = turnedTo(0.5);
  expect(on).toMatchObject({ unit: 0.5, e: 1, stands: true });
  const [x, y] = on.on(1, 0.5);
  expect([x, y]).toEqual([0.25, -0.5]);
});

test('a curve goes through every band and never below 0', () => {
  const bands = [1, 0, 0.5, 0, 0.8];
  const out = curveOf(bands, new Float32Array(33));
  bands.forEach((level, i) => expect(out[i * 8]).toBeCloseTo(level));
  expect(Math.min(...out)).toBe(0);
});

test('a line rises quickly and falls slowly', () => {
  const [up, down] = follows([0, 1], [1, 0], new Float32Array(2));
  expect(up).toBeGreaterThan(0.8);
  expect(down).toBeGreaterThan(0.6);
});

test('every band a poster asks for is one it listens to', () => {
  expect(Math.max(...TRACKS.flatMap((x) => x.bands))).toBeLessThan(TRACK_BANDS);
});

test('the board has a flap for every letter it may have to show', () => {
  for (const word of [...DESTINATIONS.flat(), NOWHERE]) expect(word.length, word).toBeLessThanOrEqual(NAMES);
  for (const word of Object.values(REMARKS)) expect(word.length, word).toBeLessThanOrEqual(LONGEST);
  for (const letter of [...DESTINATIONS.flat(), NOWHERE, ...Object.values(REMARKS)].join('')) expect(CHARACTERS).toContain(letter);
});

test('the flaps of a line do not lie over one another, on any picture', () => {
  for (const aspect of [0.56, 1.33, 1.6, 2.4]) {
    const flaps = flapsFor(aspect);
    expect(flaps.length).toBeLessThan(900);
    for (const a of flaps) {
      for (const b of flaps) if (a !== b) expect(Math.abs(a.x - b.x) * 2 < a.w + b.w - 1e-6 && Math.abs(a.y - b.y) * 2 < a.h + b.h - 1e-6).toBe(false);
    }
  }
});

test('a leaf falls, lands and bounces once', () => {
  expect([fallAt(0), fallAt(0.6), fallAt(1)]).toEqual([0, 1, 1]);
  expect(fallAt(0.7)).toBeLessThan(0.97);
  expect(fallAt(0.3)).toBeLessThan(0.3);
});

test('a line says what it is doing', () => {
  const line = { now: 0.5, before: 0.2, mean: 0.2, still: 0, rank: 4 };
  expect(remarkFor(line)).toBe('rising');
  expect(remarkFor({ ...line, before: 0.9 })).toBe('falling');
  expect(remarkFor({ ...line, rank: 0, mean: 0.8 })).toBe('loud');
  expect(remarkFor({ ...line, before: 0.5, mean: 0.5 })).toBe('steady');
  expect(remarkFor({ ...line, still: 2 })).toBe('quiet');
  expect(remarkFor({ ...line, still: 9 })).toBe('silent');
});

test('the great row stays with a line until another is clearly louder', () => {
  expect(loudestOf([0.2, 0.9, 0.5], -1)).toBe(1);
  expect(loudestOf([0.85, 0.9, 0.5], 0)).toBe(0);
  expect(loudestOf([0.5, 0.9, 0.5], 0)).toBe(1);
});

const loud = () => Array(PETAL_BANDS).fill(1);
const still = () => Array(PETAL_BANDS).fill(0);

test('the petals go all the way round and are each as tall as their band', () => {
  for (let i = 0; i < ANGLES; i++) expect(PETALS.reduce((sum, petal) => sum + petal[i], 0)).toBeGreaterThan(0.2);
  const quiet = cutInto(new Float32Array(ANGLES), still());
  PETALS.forEach((petal, b) => {
    const one = cutInto(new Float32Array(ANGLES), still().map((_, i) => (i === b ? 1 : 0)));
    const middle = petal.indexOf(Math.max(...petal));
    expect(one[middle] - quiet[middle]).toBeGreaterThan(0.18);
  });
});

test('no sheet ever hides the live hole, whatever was heard before it', () => {
  const stack = createStack();
  for (let i = 0; i < 90; i++) stack.update({ levels: still(), by: 0.1, dt: 0.016 });
  stack.update({ levels: loud(), by: 0.1, dt: 0.016 });
  const live = cutInto(new Float32Array(ANGLES), loud());
  expect(stack.edges[0]).toEqual(live);
  for (let k = 1; k <= Math.min(stack.sheets.length, MOST_SHEETS - 1); k++) {
    for (let i = 0; i < ANGLES; i++) expect(stack.edges[k][i]).toBeGreaterThanOrEqual(stack.edges[k - 1][i]);
  }
});

test('a drop sends the old sheets past and brings another stack', () => {
  const stack = createStack();
  for (let i = 0; i < 60; i++) stack.update({ levels: loud(), by: 0.1, dt: 0.016 });
  stack.update({ levels: loud(), by: 0.1, dt: 0.016, drop: true });
  expect(stack.sheets.some((sheet) => sheet.kin !== stack.kin)).toBe(true);
  for (let i = 0; i < 75; i++) stack.update({ levels: loud(), by: 0.1, dt: 0.016 });
  expect(stack.sheets.every((sheet) => sheet.kin === stack.kin)).toBe(true);
  expect(stack.sheets.length).toBeLessThan(MOST_SHEETS);
});

test('a softened edge keeps its size', () => {
  const edge = Float32Array.from({ length: ANGLES }, (_, i) => (i % 64 < 8 ? 1 : 0.2));
  const mean = (all) => all.reduce((a, b) => a + b, 0) / ANGLES;
  const soft = soften(edge, new Float32Array(ANGLES));
  expect(mean(soft)).toBeCloseTo(mean(edge), 4);
  expect(Math.max(...soft)).toBeLessThan(0.8);
});

test('every motif is one repeat wide and is knitted whole, from its foot up', () => {
  for (const line of ATLAS) expect(line).toMatch(new RegExp(`^[.#]{${MOTIF}}$`));
  const lines = Array.from({ length: 200 }, (_, n) => patternAt(n)).filter(({ kind }) => kind === PICTURE).map(({ line }) => ATLAS[line]);
  expect(lines.slice(0, MOTIFS.mech.length)).toEqual([...MOTIFS.mech].reverse());
});

test('a row of cloth holds the loudest since the last, and a motif what came before it', () => {
  const cloth = createRows();
  const level = (much) => Array(YARN_BANDS).fill(much);
  cloth.hear(level(0.8));
  cloth.hear(level(0.1));
  cloth.cut();
  expect(cloth.rows[0].levels[3]).toBeCloseTo(0.8);
  while (patternAt(cloth.made).kind === SOUND) { cloth.hear(level(0.8)); cloth.cut(); }
  while (patternAt(cloth.made).kind !== SOUND) cloth.cut();
  expect(cloth.rows[0].levels[3]).toBe(1);
  for (let i = 0; i < 100; i++) cloth.cut();
  expect(cloth.rows.length).toBe(KEPT);
  expect(new Set(cloth.rows).size).toBe(KEPT);
  expect(cloth.rows.map(({ n }) => n)).toEqual(Array.from({ length: KEPT }, (_, k) => cloth.made - 1 - k));
});

test('a drop pulls out every row, then casts on as many in other yarns', () => {
  expect(dropAt(0, 20)).toMatchObject({ gone: 0, again: false });
  expect(dropAt(UNRAVELS - 1e-6, 20).gone).toBeCloseTo(20, 3);
  expect(dropAt(UNRAVELS, 20)).toMatchObject({ gone: 0, cast: 0, again: true });
  expect(dropAt(UNRAVELS + CASTS, 20)).toMatchObject({ gone: 0, cast: KEPT });
  for (const lot of YARNS) expect([...lot].sort()).toEqual([0, 1, 2, 3]);
});

test('what is knocked comes back to rest, the same at any frame rate', () => {
  const after = (rate) => {
    const state = { at: 0, by: 3 };
    for (let i = 0; i < rate; i++) swingBack(state, 1 / rate, 1, 0.5);
    return state.at;
  };
  expect(after(30)).toBeCloseTo(after(120), 1);
  expect(Math.abs(after(60))).toBeLessThan(0.12);
});
