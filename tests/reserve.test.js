import { expect, test } from 'vitest';
import { POINTS, TANK, WAVES, createWaves } from '../src/looks/print/reserve-waves.js';

const base = { dt: 1 / 60, quiet: false, drop: false, across: 1.6 };
const run = (waves, seconds, heard, more = {}) => { for (let t = 0; t < seconds; t += 1 / 60) waves.update({ ...base, heard, ...more }); return waves.state; };

test('full music brings the waves into step and thin music lets them go', () => {
  const waves = createWaves();
  run(waves, 8, new Array(WAVES).fill(0.95));
  expect(waves.state.step).toBeGreaterThan(0.95);
  let least = 1;
  for (let t = 0; t < 12; t += 0.5) least = Math.min(least, run(waves, 0.5, new Array(WAVES).fill(0.15)).step);
  expect(least).toBeLessThan(0.5);
});

test('a wave stands at its full height at the edge on the frame it is loud', () => {
  const waves = createWaves();
  run(waves, 1, new Array(WAVES).fill(0));
  waves.update({ ...base, heard: new Array(WAVES).fill(1) });
  expect(waves.state.high.every((h) => h > 0.99)).toBe(true);
});

test('a sudden loud moment makes a swell, never a cliff', () => {
  const waves = createWaves();
  run(waves, 2, new Array(WAVES).fill(0));
  run(waves, 0.6, new Array(WAVES).fill(1));
  const { points } = waves.state;
  let steepest = 0;
  for (let n = 0; n < POINTS - 1; n++) steepest = Math.max(steepest, Math.abs(points[n + 1] - points[n]));
  expect(steepest).toBeLessThan(0.08);
});

test('the clock stands still in silence, runs with music and is filled by a drop', () => {
  const waves = createWaves();
  run(waves, 3, new Array(WAVES).fill(0), { quiet: true });
  expect(waves.state.left).toBe(TANK);
  run(waves, 3, new Array(WAVES).fill(0.5));
  expect(waves.state.left).toBeLessThan(TANK - 2);
  waves.update({ ...base, heard: new Array(WAVES).fill(1), drop: true });
  run(waves, 1, new Array(WAVES).fill(0), { quiet: true });
  expect(waves.state.left).toBeGreaterThan(TANK - 0.5);
});
