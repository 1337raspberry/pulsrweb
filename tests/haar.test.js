// The bridge in the fog: its members, the pieces they are drawn from, its lamps and its side
// view: arithmetic only.
import { describe, expect, test } from 'vitest';
import { BANDS, METRES, NEAR_ARM, RUN_AT, SIDE, TOWERS, faceAt, fittings, latticePiece, members, pieces, piers, runAt, runs, sideView, tubeLamps, tubePiece, worldAt } from '../src/looks/lib/cantilever.js';
import { untapered } from '../src/looks/lib/haar-light.js';
import { defaults } from '../src/settings.js';

const EYE = [0, 6, 16];
const all = members();

test('its towers stand as far apart and as high as the real ones', () => {
  // Two clear spans of 521 metres between towers 44 and 79 metres long.
  for (const n of [1, 2]) expect((TOWERS[n] - TOWERS[n - 1]) * METRES).toBeCloseTo(521.3 + 22.1 + 39.6, 0);
  const highest = Math.max(...all.flatMap(({ from, to }) => [from[1], to[1]]));
  expect(highest * METRES).toBeCloseTo(110, 5);
});

test('every member has a length and joins finite places', () => {
  for (const { from, to } of all) {
    expect([...from, ...to].every(Number.isFinite)).toBe(true);
    expect(Math.hypot(...from.map((x, i) => x - to[i]))).toBeGreaterThan(0.1);
  }
});

test('the pieces are laid end to end, unmirrored, near ones in detail and far ones plain', () => {
  const made = pieces(all, { eye: EYE, near: 175 });
  for (const list of Object.values(made)) {
    expect(list.length).toBeGreaterThan(0);
    for (const { matrix: k, size } of list) {
      expect(k.every(Number.isFinite)).toBe(true);
      const turned = k[0] * (k[5] * k[10] - k[6] * k[9]) - k[4] * (k[1] * k[10] - k[2] * k[9]) + k[8] * (k[1] * k[6] - k[2] * k[5]);
      expect(turned).toBeGreaterThan(0);
      expect(Math.hypot(k[4], k[5], k[6])).toBeCloseTo(size[1], 6);
    }
  }
  const off = ({ middle }) => Math.hypot(...middle.map((x, i) => x - EYE[i]));
  expect(Math.max(...made.tube.map(off))).toBeLessThan(180);
});

describe.each([['lattice', latticePiece()], ['tube', tubePiece(24)], ['plain tube', tubePiece(12, true)]])('a %s piece', (_, { position, normal, index }) => {
  test('is wound counter-clockwise from outside', () => {
    const at = (list, v) => [list[v * 3], list[v * 3 + 1], list[v * 3 + 2]];
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map((n) => at(position, index[i + n]));
      const u = b.map((x, n) => x - a[n]), w = c.map((x, n) => x - a[n]);
      const n = at(normal, index[i]);
      expect((u[1] * w[2] - u[2] * w[1]) * n[0] + (u[2] * w[0] - u[0] * w[2]) * n[1] + (u[0] * w[1] - u[1] * w[0]) * n[2]).toBeGreaterThan(-1e-9);
    }
  });
});

test('a run of lamps for every band goes up the face, and a shader finds it from its place', () => {
  const hung = runs(EYE);
  expect(hung).toHaveLength(BANDS);
  hung.forEach(({ way, long }, n) => {
    expect(way[1]).toBeGreaterThan(0.9);
    expect(long).toBeGreaterThan(3);
    expect(Math.log((runAt(n) - RUN_AT.first) * RUN_AT.grows + 1) / RUN_AT.rate).toBeCloseTo(n, 6);
  });
  expect(fittings(hung).every(({ matrix }) => matrix.every(Number.isFinite))).toBe(true);
});

test('the lamps along the tube run out from the near pier without a gap', () => {
  const lamps = tubeLamps();
  expect(lamps[0].s).toBeGreaterThan(NEAR_ARM[0]);
  for (let i = 1; i < lamps.length; i++) expect(Math.hypot(...lamps[i].at.map((x, n) => x - lamps[i - 1].at[n]))).toBeLessThan(8);
});

test('the side view is solid at a tower’s leg and clear over the bridge', () => {
  const view = sideView(all);
  const at = (s, y) => view[Math.floor((y / SIDE.high) * SIDE.up) * SIDE.across + Math.floor(((s - SIDE.from) / (SIDE.to - SIDE.from)) * SIDE.across)];
  expect(at(NEAR_ARM[0], 30)).toBeGreaterThan(200);
  expect(at(NEAR_ARM[1], faceAt(NEAR_ARM[1]).top[0] + 12)).toBe(0);
});

test('the nearest pier stands clear of the middle of the ridge', () => {
  for (const [x, , z] of piers()) if (z > -74 && z < 6) expect(Math.abs(x)).toBeGreaterThan(14);
  expect(worldAt([0, 3, 0])[1]).toBe(3);
});

test('the easing at the ends of a row is undone for the lamps, within reason', () => {
  expect(untapered(0.5, { edgeTaper: 0.26, span: 1.7 })).toBe(1);
  expect(untapered(0.13, { edgeTaper: 0.26, span: 1.7 })).toBeCloseTo(2, 6);
  expect(untapered(0, { edgeTaper: 0.26, span: 1.7 })).toBeLessThanOrEqual(5);
  expect(untapered(0.02, { edgeTaper: 0, span: 1 })).toBe(1);
});

test('the preset is the bridge with its sea, and carries no grain', () => {
  expect(defaults('haar')).toMatchObject({ scene: 'haar', line: 'surf', grain: 0, flow: 'away' });
});

test('the longest a run of lamps can be still ends inside the picture', () => {
  const { fov } = defaults('haar');
  for (const { from, way, long } of runs(EYE)) {
    const top = from.map((x, i) => x + way[i] * long);
    const up = (top[1] - EYE[1]) / (EYE[2] - top[2]);
    expect(up).toBeLessThan(Math.tan((fov * Math.PI) / 360) * 0.9);
  }
});
