import { expect, test } from 'vitest';
import { flamingoGeometry, flamingoParts } from '../src/looks/object/flamingos.js';

// Six times the volume a geometry's faces enclose, counted positive where they are wound
// counter-clockwise seen from outside.
function enclosed(geometry) {
  const p = geometry.attributes.position.array;
  const index = geometry.index.array;
  let sum = 0;
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [index[i] * 3, index[i + 1] * 3, index[i + 2] * 3];
    sum += p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1])
      + p[a + 1] * (p[b + 2] * p[c] - p[b] * p[c + 2])
      + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c]);
  }
  return sum;
}

test('every part of the flamingo is wound outwards, with normals that point out', () => {
  const parts = flamingoParts();
  expect(parts.length).toBeGreaterThan(5);
  for (const [n, part] of parts.entries()) {
    expect(enclosed(part), `part ${n}`).toBeGreaterThan(0);
    // Pushed out a little along its normals, a part encloses more.
    const swollen = part.clone();
    const p = swollen.attributes.position.array;
    const normal = swollen.attributes.normal.array;
    for (let i = 0; i < p.length; i++) p[i] += normal[i] * 0.01;
    expect(enclosed(swollen), `part ${n} swollen`).toBeGreaterThan(enclosed(part));
  }
});

test('the flamingo floats at y = 0, stands about two units over it and faces +z', () => {
  const geometry = flamingoGeometry();
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox;
  expect(min.y).toBeGreaterThan(-0.35);
  expect(min.y).toBeLessThan(-0.1);
  expect(max.y).toBeGreaterThan(1.85);
  expect(max.y).toBeLessThan(2.1);
  // The same on both sides.
  expect(min.x + max.x).toBeCloseTo(0, 5);
  // Its head, the highest of it, is over its front.
  const p = geometry.attributes.position.array;
  let top = 1;
  for (let i = 1; i < p.length; i += 3) if (p[i] > p[top]) top = i;
  expect(p[top + 1]).toBeGreaterThan(0.6);
});

test('each point of the flamingo says what it is painted with and how far it is from a weld', () => {
  const { attributes } = flamingoGeometry();
  const count = attributes.position.count;
  expect(attributes.normal.count).toBe(count);
  expect(attributes.paint.itemSize).toBe(4);
  expect(attributes.paint.count).toBe(count);
  expect(attributes.weld.itemSize).toBe(1);
  expect(attributes.weld.count).toBe(count);
  // Mostly clear pink, with a little print on it: the beak and the eyes.
  const paint = attributes.paint.array;
  let printed = 0;
  for (let i = 3; i < paint.length; i += 4) if (paint[i] > 0.5) printed++;
  expect(printed).toBeGreaterThan(20);
  expect(printed).toBeLessThan(count * 0.25);
});
