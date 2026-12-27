import { expect, test } from 'vitest';
import { APRON, BARS, MAP, PITCH, comesFrom, createBars, createSled, figures, heightsOf, segmentsOf, shutterAt, softened, spectral, sunkAt, turnOf } from '../src/looks/lib/deck-works.js';

test('the rows and the apron in front of them go once round the disc', () => {
  for (const rows of [10, 220, 240]) expect(turnOf(rows) * (rows - 1 + APRON)).toBeCloseTo(Math.PI * 2, 9);
  expect(Number.isFinite(turnOf(0))).toBe(true);
});

test('the grooves turn light by the law of a grating', () => {
  // Order 0 is a mirror: in at one angle, out at the same on the other side.
  expect(comesFrom(0.3, 0, 550)).toBeCloseTo(-0.3, 9);
  // d (sin a + sin b) = n lambda.
  const sine = comesFrom(0.2, 2, 500);
  expect(PITCH * (sine + 0.2)).toBeCloseTo(1000, 6);
  // No light can come in at a sine over 1.
  expect(comesFrom(-0.9, 1, 600)).toBeNull();
});

test('each wavelength has its own colour', () => {
  const most = (nm) => spectral(nm).indexOf(Math.max(...spectral(nm)));
  expect([most(630), most(540), most(455)]).toEqual([0, 1, 2]);
  for (let nm = 380; nm < 740; nm += 5) for (const c of spectral(nm)) expect(c >= 0 && c <= 1).toBe(true);
});

test('the figures show the track and the time', () => {
  expect(figures(7, 222)).toEqual([0, 7, 0, 3, 4, 2].map(segmentsOf));
  expect(figures(1, -5)).toEqual([0, 1, 0, 0, 0, 0].map(segmentsOf));
  expect(segmentsOf(8)).toBe(127);
});

test('a bar stands at its full height as soon as it is heard, and its peak is held', () => {
  const bars = createBars();
  const loud = new Float32Array(256).fill(0.8);
  bars.update(loud, 256, 1 / 60);
  expect(bars.level[0]).toBeCloseTo(0.8, 5);
  expect(bars.level[BARS.count - 1]).toBeCloseTo(0.8, 5);
  const quiet = new Float32Array(256);
  for (let i = 0; i < 20; i++) bars.update(quiet, 256, 1 / 60);
  expect(bars.level[0]).toBeLessThan(0.1);
  expect(bars.peak[0]).toBeCloseTo(0.8, 5);
  for (let i = 0; i < 180; i++) bars.update(quiet, 256, 1 / 60);
  expect(bars.peak[0]).toBe(0);
});

test('a drop sends the sled out past the rim, in to the hub and back once, and on to the next track', () => {
  const sled = createSled();
  const been = [];
  for (let i = 0; i < 100; i++) {
    sled.update({ peakAt: 0.35, drop: Math.exp(-i / 60), dt: 1 / 60 });
    been.push(sled.at);
  }
  const out = been.indexOf(Math.max(...been));
  const home = been.indexOf(Math.min(...been));
  expect(been[out]).toBeCloseTo(1.25, 2);
  expect(been[home]).toBeCloseTo(0, 2);
  expect(home).toBeGreaterThan(out);
  expect(sled.at).toBeCloseTo(0.35, 2);
  expect(sled.track).toBe(2);
});

test('a row stands at its full height as it is written and only sinks from there', () => {
  expect(sunkAt(0)).toBe(1);
  expect(sunkAt(1 / 3)).toBeLessThan(0.52);
  for (let i = 0; i < 50; i++) expect(sunkAt((i + 1) / 50)).toBeLessThan(sunkAt(i / 50));
});

test('the map of heights holds the highest thing over each place', () => {
  const quad = (y, s) => [-s, y, -s, s, y, -s, s, y, s, -s, y, -s, s, y, s, -s, y, s];
  const map = heightsOf([...quad(1, 4), ...quad(3, 1), ...quad(9, 4)], -5, 5);
  const at = (x, z) => map[Math.floor(((z - MAP.from[1]) / MAP.across) * MAP.size) * MAP.size + Math.floor(((x - MAP.from[0]) / MAP.across) * MAP.size)];
  expect([at(0, 0), at(3, 3), at(10, 10)]).toEqual([3, 1, -5]);
  const soft = softened(map, 4);
  expect(soft.reduce((a, b) => Math.max(a, b), -9)).toBeLessThanOrEqual(3.001);
  expect(soft[0]).toBeCloseTo(-5, 4);
});

test('the shutter snaps shut on a drop, and springs open again to where it was', () => {
  expect(shutterAt(0)).toBe(1);
  expect(shutterAt(0.1)).toBe(0);
  for (let t = 0; t < 2; t += 0.01) expect(shutterAt(t) >= 0 && shutterAt(t) <= 1).toBe(true);
  expect(shutterAt(1.4)).toBeGreaterThan(0.999);
});
