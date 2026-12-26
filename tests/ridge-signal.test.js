import { expect, test } from 'vitest';
import { PerspectiveCamera, Matrix4 } from 'three';
import { FIGURES, LIMIT, POINTS, RATE, createFigure, createPlayer, rowsOf } from '../src/looks/lib/ridge-signal.js';
import { LIGHT, SEGMENT, STEPS, createSpot } from '../src/looks/lib/spot.js';

const WIDTH = 16;
const ASPECT = 1.6;
const SET = { rows: 20, peak: 0.6, spacing: 0.7, depthScale: 0.6, fadeCurve: 0.5, alpha: 1, trench: 0, flow: 0, rising: false, HEIGHT: 10, LEAD: 6.4, EMERGE: 0.1, LIVE_FULL: 0.7 };

// The camera's matrix, looking down on the rows from in front, `aside` to the right.
function seenFrom(aside = 0) {
  const camera = new PerspectiveCamera(30, ASPECT, 1, 1000);
  camera.position.set(aside, 9, 22);
  camera.lookAt(0, 1.5, -6);
  camera.updateMatrixWorld();
  camera.updateProjectionMatrix();
  return new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).elements;
}
const view = (extra = {}) => ({ matrix: seenFrom(), width: WIDTH, aspect: ASPECT, ...extra });

// A ridge as rowsOf() reads one: every row a peak, each in a place of its own.
function ridgeOf(points = 505) {
  const row = (k) => Float32Array.from({ length: points }, (_, i) => Math.exp(-(((i / (points - 1) - 0.3 - 0.05 * (k % 8)) / 0.05) ** 2)));
  return { fineCount: points, phase: 0.4, grained: row(0), historyRow: (k) => row(k + 1) };
}
const flatRow = (z, height, strength = 1) => ({ z, strength, count: 505, heightAt: () => height });

test('the figures fit the rate', () => {
  expect(POINTS).toBe(RATE / FIGURES);
  expect(Number.isInteger(POINTS)).toBe(true);
});

test('the signal stays within what it can carry, wherever the camera is', () => {
  for (const aside of [0, 15, -30]) {
    for (const turning of [true, false]) {
      const figure = createFigure();
      const drawn = figure.draw(rowsOf(ridgeOf(), { ...SET, peak: 1.5 }), view({ matrix: seenFrom(aside), turning }));
      expect(drawn).toBeGreaterThan(10);
      for (const side of [figure.left, figure.right]) {
        expect(side.every((v) => Number.isFinite(v) && Math.abs(v) <= LIMIT + 1e-5), `${aside}`).toBe(true);
      }
    }
  }
});

test('what a nearer row hides is skipped, and nothing else is', () => {
  const alone = createFigure();
  const behind = flatRow(-6, 0.2);
  expect(alone.draw([behind], view())).toBe(1);
  // A wall over the middle third of the row in front of it.
  const wall = { z: 0, strength: 1, count: 505, heightAt: (i) => (i > 168 && i < 336 ? 6 : 0) };
  const figure = createFigure();
  expect(figure.draw([wall, behind], view())).toBe(3);
  // The same row stands clear once it is the nearer one.
  expect(createFigure().draw([{ ...wall, z: -6 }, { ...behind, z: 0 }], view())).toBe(2);
  // Where the row behind lies on the screen, points gather either side of the wall and not in it.
  const level = alone.right[POINTS >> 1];
  let inside = 0;
  let outside = 0;
  for (let i = 0; i < POINTS; i++) {
    if (Math.abs(figure.right[i] - level) > 0.004) continue;
    if (Math.abs(figure.left[i]) < 0.2) inside += 1;
    else outside += 1;
  }
  expect(outside).toBeGreaterThan(200);
  expect(inside).toBe(0);
});

test('every row is given its share of the points, a faint one fewer', () => {
  const figure = createFigure();
  figure.draw([flatRow(0, 0), flatRow(-8, 0, 0.3)], view());
  const nearLevel = figure.right[100];
  const near = figure.right.filter((y) => Math.abs(y - nearLevel) < 0.01).length;
  expect(near).toBeGreaterThan(POINTS * 0.6);
  expect(near).toBeLessThan(POINTS * 0.95);
});

test('every other row runs back, so that the spot has less far to leap', () => {
  const rows = Array.from({ length: 12 }, (_, k) => flatRow(-k, 0));
  const furthest = (turning) => {
    const figure = createFigure();
    figure.draw(rows, view({ turning }));
    let far = 0;
    for (let i = 1; i < POINTS; i++) far = Math.max(far, Math.abs(figure.left[i] - figure.left[i - 1]));
    return far;
  };
  expect(furthest(true)).toBeLessThan(0.1);
  expect(furthest(false)).toBeGreaterThan(0.8);
});

test('with nothing in view the signal is silence, and it copes with the most rows there are', () => {
  const figure = createFigure();
  expect(figure.draw([], view())).toBe(0);
  expect(figure.left.every((v) => v === 0)).toBe(true);
  figure.draw(rowsOf(ridgeOf(), { ...SET, rows: 240, spacing: 0.05 }), view());
  expect(figure.left.every((v) => Number.isFinite(v))).toBe(true);
});

test('rows are laid out as the ridge is: receding, or coming in at their live height', () => {
  const away = rowsOf(ridgeOf(), SET);
  expect(away[0].z).toBeCloseTo(0);
  expect(away[1].z).toBeCloseTo(-0.4 * 0.7);
  expect(away[0].heightAt(151)).toBeGreaterThan(5);
  // The row just cut stays hidden until it has moved off the live one.
  expect(rowsOf({ ...ridgeOf(), phase: 0.05 }, SET).length).toBe(away.length - 1);
  const towards = rowsOf(ridgeOf(), { ...SET, flow: 1 });
  expect(towards[1].z).toBeLessThan(towards.at(-1).z);
});

// Everything the spot draws of the ridge in `seconds`, drawn in frames of `chunk` samples.
function trace(seconds, chunk) {
  const figure = createFigure();
  const rows = rowsOf(ridgeOf(), SET);
  const read = createPlayer(figure, () => figure.draw(rows, view()));
  const spot = createSpot(chunk);
  const [left, right] = [new Float32Array(chunk), new Float32Array(chunk)];
  const segments = [];
  const lights = [];
  for (let gone = 0; gone < seconds * RATE; gone += chunk) {
    const count = Math.min(chunk, seconds * RATE - gone);
    read(count, left, right);
    const n = spot.run(left, right, count, RATE);
    for (let i = 0; i < n * SEGMENT; i++) segments.push(spot.segments[i]);
    for (let i = 0; i < n * LIGHT; i++) lights.push(spot.lights[i]);
  }
  return { segments, lights };
}

test('the spot never jumps, from frame to frame or from figure to figure', () => {
  const { segments } = trace(0.1, 3200);
  let longest = 0;
  for (let i = 0; i < segments.length; i += SEGMENT) {
    if (i > 0 && (segments[i] !== segments[i - 2] || segments[i + 1] !== segments[i - 1])) throw new Error(`segment ${i / SEGMENT} does not start where the last ended`);
    longest = Math.max(longest, Math.hypot(segments[i + 2] - segments[i], segments[i + 3] - segments[i + 1]));
  }
  // Even the longest leap is a line of several segments.
  expect(longest).toBeLessThan(0.8);
});

test('the light given is the time that has gone by', () => {
  const { lights } = trace(0.1, 3200);
  let sum = 0;
  for (let i = 0; i < lights.length; i += LIGHT) sum += lights[i];
  expect(sum).toBeCloseTo(0.1, 5);
  // Each segment's age runs back from the end of its own frame.
  expect(lights[1]).toBeCloseTo(3200 / RATE, 4);
  expect(lights[3200 * STEPS * LIGHT - 1]).toBe(0);
});

test('the picture is the same however it is cut into frames', () => {
  expect(trace(0.05, 3200).segments).toEqual(trace(0.05, 1333).segments);
});

test('a leap runs a little past where it is going, then settles there', () => {
  const spot = createSpot(200);
  const signal = new Float32Array(200).fill(0.5);
  const n = spot.run(signal, signal, 200, RATE);
  const xs = Array.from({ length: n }, (_, i) => spot.segments[i * SEGMENT + 2]);
  expect(Math.max(...xs)).toBeGreaterThan(0.51);
  expect(Math.max(...xs)).toBeLessThan(0.58);
  expect(xs.at(-1)).toBeCloseTo(0.5, 4);
});
