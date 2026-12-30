import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { readArt } from '../src/looks/print/idkfa-art.js';
import { BLACK, CLEAR, COLOURS, FIRST_LAMP, LEVELS, RAMP, TINTS, ink, lightMaps, showColours, turnedGreys } from '../src/looks/print/idkfa-palette.js';
import { chance, createShow, sizeFor } from '../src/looks/print/idkfa-show.js';

// What a test that plays the whole game may take, in ms: a second alone, more on a busy machine.
const PATIENCE = 30000;

const STOPS = [[255, 58, 28], [55, 224, 90], [53, 180, 255]];
const file = readFileSync(new URL('../src/looks/print/idkfa-art.bin', import.meta.url));
const art = await readArt(new Uint8Array(file).buffer);

// A sound for the game: a kick twice a second with a little of everything else over it.
function song() {
  const now = new Float32Array(32);
  const heard = { bands: now, was: (i) => now[i], beat: 0, beats: 0, sinceBeat: 99, period: 0.5, level: 0, bass: 0, mid: 0, treble: 0, hit: 0, energy: 0.8, flux: 0.5, drop: 0, nearing: 0, silence: 0 };
  let t = 0;
  return {
    heard,
    ears: { now, was: heard.was, bands: 32, keeps: 128 },
    step(dt) {
      const before = Math.floor(t * 2);
      t += dt;
      const kick = Math.exp(-((t * 2) % 1) * 5);
      now.forEach((_, i) => { now[i] = i < 6 ? kick : 0.3 + 0.2 * Math.sin(t * 3 + i); });
      heard.sinceBeat += dt;
      heard.beat *= Math.exp(-dt / 0.15);
      if (Math.floor(t * 2) !== before) Object.assign(heard, { beats: heard.beats + 1, sinceBeat: 0, beat: 1 });
      Object.assign(heard, { level: kick, bass: kick, mid: 0.4, treble: 0.3 });
    },
  };
}

test('the colours are 256 at most, each ramp runs from light to dark, and a lamp is never darkened', () => {
  const last = RAMP.treble.at + RAMP.treble.size;
  expect(last).toBeLessThanOrEqual(CLEAR);
  const bright = ([r, g, b]) => r * 0.3 + g * 0.59 + b * 0.11;
  for (const [name, { at, size }] of Object.entries(RAMP)) {
    if (at >= FIRST_LAMP) continue;
    for (let i = at + 1; i < at + size; i++) expect(bright(COLOURS[i]), name).toBeLessThan(bright(COLOURS[i - 1]));
    expect([ink(name, 1), ink(name, 0), ink(name, 5), ink(name, -5)]).toEqual([at, at + size - 1, at, at + size - 1]);
  }
  const maps = lightMaps(STOPS);
  expect(maps).toHaveLength(TINTS * LEVELS * 256);
  for (let from = 0; from < maps.length; from += 256) for (let i = FIRST_LAMP; i < last; i++) expect(maps[from + i]).toBe(i);
  // In full light every colour is itself, and in the least it is nearly black.
  for (let i = 0; i < FIRST_LAMP; i++) {
    expect(maps[i]).toBe(i);
    expect(bright(COLOURS[maps[(LEVELS - 1) * 256 + i]])).toBeLessThan(20);
  }
});

test('the lamps burn with the music, and a light palette turns the picture over', () => {
  const [low, high, turned] = [0, 1, 1].map((burn, i) => {
    const out = new Uint8Array(1024);
    showColours(out, { stops: STOPS, lamps: [burn, burn, burn], negative: i === 2 ? { ground: [240, 240, 240], ink: [20, 20, 40] } : null });
    return out;
  });
  const at = RAMP.bass.at * 4;
  expect(high[at]).toBeGreaterThan(low[at] * 3);
  expect(low[at]).toBeGreaterThan(0);
  expect([...high.subarray(BLACK, 3)]).toEqual([0, 0, 0]);
  expect([...turned.subarray(BLACK, 3)]).toEqual([240, 240, 240]);
});

test('greys turned about for a light ground still run from light to dark', () => {
  const out = new Uint8Array(1024);
  showColours(out, { stops: STOPS, lamps: [1, 1, 1], negative: { ground: [240, 240, 240], ink: [20, 20, 40] } });
  const shown = turnedGreys().map((colour) => out[colour * 4]);
  for (let i = 1; i < shown.length; i++) expect(shown[i]).toBeLessThanOrEqual(shown[i - 1]);
  expect(shown[0] - shown.at(-1)).toBeGreaterThan(150);
});

test('the picture is 200 rows on a wide screen, and a tall one has more rows instead of fewer columns', () => {
  expect(sizeFor(4 / 3)).toEqual({ wide: 320, high: 200 });
  expect(sizeFor(16 / 9)).toEqual({ wide: 426, high: 200 });
  const upright = sizeFor(9 / 16);
  expect(upright.wide).toBe(240);
  expect(upright.high).toBeGreaterThan(340);
});

test('chance is the same every time for the same seed', () => {
  const [a, b, c] = [chance(7), chance(7), chance(8)];
  const first = Array.from({ length: 20 }, a);
  expect(Array.from({ length: 20 }, b)).toEqual(first);
  expect(Array.from({ length: 20 }, c)).not.toEqual(first);
  for (const x of first) expect(x >= 0 && x < 1).toBe(true);
});

test('a minute of the whole game draws every frame, on wide and on tall screens, with and without its sprites', () => {
  for (const [aspect, sprites] of [[1.6, art], [0.5625, art], [1.6, {}]]) {
    const show = createShow({ art: sprites, seed: 5 });
    const { step, heard, ears } = song();
    for (let i = 0; i < 60 * 30; i++) {
      step(1 / 30);
      show.step(1 / 30, heard, ears, 60);
      const { x, y, z, angle } = show.game.eye;
      expect([x, y, z, angle].every(Number.isFinite)).toBe(true);
      if (i % 30) continue;
      // Every column of the view is drawn to its last pixel.
      const picture = show.draw.picture;
      picture.fill(CLEAR);
      expect(show.paint({ aspect, stops: STOPS, ears })).toHaveLength(show.wide * show.high);
      expect(show.draw.picture.includes(CLEAR), `frame ${i}`).toBe(false);
    }
  }
}, PATIENCE);
