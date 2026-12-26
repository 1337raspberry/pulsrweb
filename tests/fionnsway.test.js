// The causeway's columns and their site, and their cutting into meshlets: arithmetic only.
import { describe, expect, test } from 'vitest';
import { LONG, SHAPES, TILE, columnPiece, columnShapes } from '../src/looks/lib/basalt.js';
import { MAP_SIZE, SUN, columns, crestedAt, leftAt, placed, rightAt, siteMaps } from '../src/looks/lib/fionnsway-site.js';
import { meshletLevels, ready } from '../src/looks/lib/meshlet-levels.js';

// How wide the ridge is, in world units.
const WIDTH = 16;

test('the shapes pave a tile exactly, and have five to seven sides', () => {
  const shapes = columnShapes();
  expect(shapes).toHaveLength(SHAPES);
  let area = 0;
  for (const { corners } of shapes) {
    expect(corners.length).toBeGreaterThanOrEqual(5);
    expect(corners.length).toBeLessThanOrEqual(7);
    corners.forEach((p, i) => {
      const q = corners[(i + 1) % corners.length];
      area += (p[0] * q[1] - q[0] * p[1]) / 2;
    });
  }
  expect(area).toBeCloseTo(TILE[0] * TILE[1], 6);
});

describe.each([['top', 1], ['shaft', 1], ['top', 'light'], ['shaft', 'light'], ['top', 'far'], ['shaft', 'far']])('a %s piece, %s', (kind, detail) => {
  const { position, normal, uv, index } = columnPiece(kind, 3, detail);
  test('is whole', () => {
    expect(normal.length).toBe(position.length);
    expect(uv.length / 2).toBe(position.length / 3);
    expect(Math.max(...index)).toBeLessThan(position.length / 3);
    expect(position.every(Number.isFinite) && normal.every(Number.isFinite)).toBe(true);
    let lowest = 0;
    for (let i = 1; i < position.length; i += 3) lowest = Math.min(lowest, position[i]);
    expect(lowest).toBeCloseTo(-LONG[kind], 5);
  });
  test('is wound counter-clockwise from outside', () => {
    let wrong = 0;
    const at = (v) => [position[v * 3], position[v * 3 + 1], position[v * 3 + 2]];
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = [at(index[i]), at(index[i + 1]), at(index[i + 2])];
      const u = b.map((x, n) => x - a[n]), w = c.map((x, n) => x - a[n]);
      const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      const v = index[i] * 3;
      if (n[0] * normal[v] + n[1] * normal[v + 1] + n[2] * normal[v + 2] < 0) wrong++;
    }
    expect(wrong / (index.length / 3)).toBeLessThan(0.03);
  });
});

test('a light piece has under a tenth of the full one’s triangles', () => {
  for (const kind of ['top', 'shaft']) expect(columnPiece(kind, 0, 'light').index.length).toBeLessThan(columnPiece(kind, 0).index.length / 10);
});

test('the crests only ever raise the water', () => {
  let least = Infinity, most = 0;
  for (let x = -8; x <= 8; x += 0.13) for (let z = -70; z <= 5; z += 0.7) for (const t of [0, 3.7, 611]) {
    const share = crestedAt(x, z, t);
    least = Math.min(least, share);
    most = Math.max(most, share);
  }
  expect(least).toBeGreaterThanOrEqual(1);
  expect(most).toBeLessThan(1.4);
  expect(most - least).toBeGreaterThan(0.2);
});

describe('the site', () => {
  const all = columns();
  test('is the same every time, and keeps clear of the ridge', () => {
    expect(columns()).toEqual(all);
    for (let z = 20; z > -75; z -= 1) {
      expect(leftAt(z)).toBeLessThan(-WIDTH / 2);
      expect(rightAt(z)).toBeGreaterThan(WIDTH / 2);
    }
    const near = all.filter(({ x, z }) => z > -75 && Math.abs(x) < WIDTH / 2 + 0.6);
    expect(near).toEqual([]);
  });
  test('no column is mirrored, as the meshlets cannot be', () => {
    const matrix = new Float32Array(16);
    for (const column of all) {
      placed(column, 0, 0, matrix, 0);
      expect(matrix[0] * matrix[10] - matrix[2] * matrix[8]).toBeGreaterThan(0.2);
    }
  });
  test('some of them are played by the music, on both sides', () => {
    const played = all.filter((column) => column.played !== null);
    expect(played.some(({ side }) => side < 0) && played.some(({ side }) => side > 0)).toBe(true);
    for (const { played: along } of played) expect(along >= 0 && along <= 1).toBe(true);
  });
  test('its maps hold four numbers a point, and the sun is up', () => {
    expect(siteMaps(all)).toHaveLength(MAP_SIZE[0] * MAP_SIZE[1] * 4);
    expect(SUN[1]).toBeGreaterThan(0);
  });
});

test('a piece is cut into clusters of 64, each level coarser and straying further', async () => {
  await ready;
  const piece = columnPiece('top', 2, 0.35);
  const { vertexArray, indexArray, chunkArray, lods, triangles } = meshletLevels(piece);
  expect(triangles).toBe(piece.index.length / 3);
  expect(vertexArray.length).toBe((piece.position.length / 3) * 8);
  expect(chunkArray.length / 20).toBe(indexArray.length / (64 * 3));
  expect(lods.length).toBeGreaterThan(2);
  lods.forEach(([, count, , stray], n) => {
    expect(count % 64).toBe(0);
    if (n === 0) return;
    expect(count).toBeLessThan(lods[n - 1][1]);
    expect(stray).toBeGreaterThan(lods[n - 1][3]);
  });
});
