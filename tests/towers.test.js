import { describe, expect, test } from 'vitest';
import { AHEAD, COLS, LIVE_ROW, ROWS, cellOf, createField, pointsUnder, silentAt, spreadLight } from '../src/looks/lib/towers-field.js';
import { ORBS, TRAIL, createOrbs, orbAt } from '../src/looks/lib/towers-orbs.js';

const POINTS = 160;
const CAPACITY = 240;
const WIDTH = 25.6;
const RISE = 6;

// A ridge of `cuts` rows, each flat at the level `levelOf(serial)`, with `live` heard now.
function ridge(cuts, levelOf, live = 0) {
  const data = new Float32Array(POINTS * (CAPACITY + 1));
  data.fill(live, 0, POINTS);
  for (let serial = Math.max(0, cuts - CAPACITY); serial < cuts; serial++) {
    const slot = serial % CAPACITY;
    data.fill(levelOf(serial), (1 + slot) * POINTS, (2 + slot) * POINTS);
  }
  return {
    data, points: POINTS, capacity: CAPACITY, newest: (((cuts - 1) % CAPACITY) + CAPACITY) % CAPACITY, cuts, phase: 0.5,
    spacing: 0.18, width: WIDTH, rise: RISE, rows: 230, colourOf: (heat, out) => out.fill(1),
  };
}
const heightAt = (field, row, col = COLS / 2) => field.now.towers[(row * COLS + col) * 4 + 3];

describe('the field of towers', () => {
  test('a cell is a whole number of rows, never far from the width it is meant to be', () => {
    expect(cellOf(0.18)).toEqual({ rows: 4, size: 0.72 });
    expect(cellOf(0.37).rows).toBe(2);
    expect(cellOf(2)).toEqual({ rows: 1, size: 2 });
  });

  test('the live towers stand at the level heard, at once', () => {
    const field = createField();
    field.update(ridge(100, () => 0, 0));
    expect(heightAt(field, LIVE_ROW)).toBeLessThan(1.5);
    field.update(ridge(100, () => 0, 1));
    expect(heightAt(field, LIVE_ROW)).toBeCloseTo(RISE);
    field.update(ridge(100, () => 0, 0));
    expect(heightAt(field, LIVE_ROW)).toBeLessThan(1.5);
  });

  test('a tower is the loudest of its rows, and stays so as it is carried back', () => {
    // One loud row, the 42nd, in the cell of rows 40 to 43.
    const levels = (serial) => (serial === 42 ? 0.9 : 0.3);
    const field = createField();
    const seen = [];
    for (let cuts = 1; cuts <= 120; cuts++) {
      field.update(ridge(cuts, levels));
      if (cuts >= 44) seen.push(heightAt(field, 10));
    }
    for (const h of seen) expect(h).toBeCloseTo(0.9 * RISE, 4);
    expect(heightAt(field, 9)).toBeCloseTo(0.3 * RISE, 4);
    // Laid out afresh from the rows alone it comes out the same.
    const again = createField();
    again.update(ridge(120, levels));
    expect(heightAt(again, 10)).toBeCloseTo(0.9 * RISE, 4);
  });

  test('the grid goes back evenly with the rows', () => {
    const field = createField();
    let last = null;
    for (let i = 0; i < 40; i++) {
      const at = 100 + i * 0.25;
      field.update({ ...ridge(Math.floor(at), () => 0.5), phase: at % 1 });
      const { whole, part } = field.now;
      if (last !== null) expect(whole + part - last).toBeCloseTo(0.0625);
      last = whole + part;
      expect(part).toBeGreaterThanOrEqual(0);
      expect(part).toBeLessThan(1);
    }
  });

  test('every point of the row is under a tower, and none outside it', () => {
    const under = Array.from({ length: COLS }, (_, c) => pointsUnder(c, 0.72, WIDTH, POINTS)).filter(Boolean);
    expect(under[0][0]).toBe(0);
    expect(under.at(-1)[1]).toBe(POINTS - 1);
    under.slice(1).forEach(([from], i) => expect(from).toBeLessThanOrEqual(under[i][1] + 1));
  });

  test('nothing in it is ever not a number, whatever it is given', () => {
    const field = createField();
    for (const change of [{}, { cuts: 0, newest: CAPACITY - 1, phase: 0 }, { spacing: 2 }, { spacing: 0.05 }, { width: 3 }, { rows: 1 }]) {
      field.update({ ...ridge(30, () => 1.3, 1.3), ...change, lamps: [{ x: 99, z: 0, colour: [1, 1, 1], power: 3 }, { x: 2, z: -4, colour: [1, 1, 1], power: 3 }] });
      expect(field.now.towers.every(Number.isFinite)).toBe(true);
      expect(field.now.light.every(Number.isFinite)).toBe(true);
    }
  });

  test('the silent towers are low by the ridge and tall far from it', () => {
    const most = (out) => Math.max(...Array.from({ length: ROWS }, (_, row) => silentAt(5, row, out)));
    expect(most(-2)).toBeLessThan(1.2);
    expect(most(20)).toBeGreaterThan(6);
    expect(silentAt(5, 3, 20)).toBe(silentAt(5, 3 + ROWS, 20));
  });

  test('light spreads evenly both ways, wraps front to back, and none is lost', () => {
    const list = new Float32Array(COLS * ROWS * 4);
    list[(COLS / 2) * 4] = 1;
    spreadLight(list);
    const at = (row, col) => list[(((row + ROWS) % ROWS) * COLS + col) * 4];
    expect(at(1, COLS / 2)).toBeCloseTo(at(-1, COLS / 2), 4);
    expect(at(0, COLS / 2 + 2)).toBeCloseTo(at(0, COLS / 2 - 2), 5);
    let sum = 0;
    for (let i = 0; i < list.length; i += 4) sum += list[i];
    expect(sum).toBeCloseTo(1, 2);
    expect(AHEAD).toBeLessThan(ROWS);
  });
});

describe('the orbs', () => {
  test('a beat throws them on', () => {
    const quiet = createOrbs();
    const beaten = createOrbs();
    for (let i = 0; i < 30; i++) {
      quiet.update({ dt: 1 / 60, level: 0, beat: 0 });
      beaten.update({ dt: 1 / 60, level: 0, beat: i < 4 ? 1 : 0 });
    }
    expect(beaten.now.swing).toBeGreaterThan(quiet.now.swing * 2);
  });

  test('a trail starts at its orb and follows where it has been', () => {
    const ring = createOrbs();
    for (let i = 0; i < 200; i++) ring.update({ dt: 1 / 60, level: 0.5, beat: 0 });
    for (let i = 0; i < ORBS; i++) {
      const row = i * TRAIL * 4;
      expect([...ring.now.trails.slice(row, row + 3)]).toEqual([...orbAt(i, ring.now.swing, new Float32Array(3))]);
      for (let k = 1; k < TRAIL; k++) expect(ring.now.trails[row + k * 4 + 3]).toBeGreaterThanOrEqual(ring.now.trails[row + (k - 1) * 4 + 3]);
      expect(ring.now.trails[row + (TRAIL - 1) * 4 + 3]).toBeGreaterThan(0.95);
    }
  });
});
