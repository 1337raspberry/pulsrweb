// The dock of the launchbay scene: its parts, and what each place in it sees of its lamps.
import { expect, test, vi } from 'vitest';
import { GRIPS, giantPart } from '../src/looks/lib/dock-giant.js';
import { BAYS, FIRST, LAMPS, SHARES, dockPart, sightLines, standing } from '../src/looks/lib/dock-site.js';

const parts = [
  ...['torso', 'head', 'clamp'].map((name) => [name, giantPart(name)]),
  ...['end', 'bridge', 'roof', 'crane', 'waits', 'looks', 'walks', 'points', 'ram', 'a', 'b', 'c', 'plain'].map((name) => [name, dockPart(name, false)]),
];

// What each place sees of each lamp is worked out twice over, and on a busy machine that can
// take longer than the default limit of 5 s.
vi.setConfig({ testTimeout: 30_000 });

test('every part is whole: numbers throughout, normals of length one, corners that exist', () => {
  for (const [name, { arrays }] of parts) {
    const { position, normal, skin, make, index } = arrays;
    const corners = position.length / 3;
    expect(corners, name).toBeGreaterThan(0);
    expect([normal.length / 3, skin.length / 4, make.length / 4], name).toEqual([corners, corners, corners]);
    for (const list of [position, normal, skin, make]) expect(list.every(Number.isFinite), name).toBe(true);
    expect(index.every((i) => i < corners), name).toBe(true);
    let worst = 0;
    for (let i = 0; i < normal.length; i += 3) worst = Math.max(worst, Math.abs(Math.hypot(normal[i], normal[i + 1], normal[i + 2]) - 1));
    expect(worst, name).toBeLessThan(1e-3);
  }
});

test('the lamps fit the tables, the chest lamp giving up its place to the openness', () => {
  expect(LAMPS.length).toBe(SHARES);
  expect(FIRST.chest).toBe(SHARES - 1);
  expect(GRIPS.length).toBeGreaterThan(1);
  expect(BAYS.rams).toBeGreaterThan(1);
});

test('what stands between a place and a lamp hides it', () => {
  // A slab across the dock at z -20: from in front of it the far lamps are out of sight.
  const box = (x, y, z) => ({
    planes: [[1, 0, 0, x[1]], [-1, 0, 0, -x[0]], [0, 1, 0, y[1]], [0, -1, 0, -y[0]], [0, 0, 1, z[1]], [0, 0, -1, -z[0]]],
    corners: x.flatMap((a) => y.flatMap((b) => z.map((c) => [a, b, c]))),
  });
  const mean = (tables, lamp) => tables[lamp >> 2].reduce((sum, seen, i) => sum + (i % 4 === (lamp & 3) ? seen : 0), 0);
  const open = sightLines([]).tables;
  const shut = sightLines([box([-19, 19], [-2, 42], [-22, -18])]).tables;
  expect(mean(shut, FIRST.far)).toBeLessThan(mean(open, FIRST.far) * 0.75);
  expect(standing().length).toBeGreaterThan(100);
});
