import { expect, test } from 'vitest';
import { beachballGeometry } from '../src/looks/object/beachballs.js';

const geometry = beachballGeometry();
const position = geometry.attributes.position.array;
const index = geometry.index.array;
const at = (i) => [position[i * 3], position[i * 3 + 1], position[i * 3 + 2]];

test('a beach ball is a whole ball of radius 1, wound outwards', () => {
  for (let i = 0; i < position.length / 3; i++) expect(Math.hypot(...at(i))).toBeCloseTo(1, 5);
  // The volume its triangles enclose, counted with their winding, is a ball's.
  let volume = 0;
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [at(index[t]), at(index[t + 1]), at(index[t + 2])];
    volume += (a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
  }
  expect(volume).toBeGreaterThan((4 / 3) * Math.PI * 0.97);
  expect(volume).toBeLessThan((4 / 3) * Math.PI);
  // Its normals point out.
  const normal = geometry.attributes.normal.array;
  for (let i = 0; i < position.length / 3; i++) expect(normal[i * 3] * position[i * 3] + normal[i * 3 + 1] * position[i * 3 + 1] + normal[i * 3 + 2] * position[i * 3 + 2]).toBeGreaterThan(0.99);
});

test('it is six panels and two caps, white between three colours, welded where they meet', () => {
  const paint = geometry.attributes.paint;
  const weld = geometry.attributes.weld;
  expect(paint.itemSize).toBe(4);
  expect(weld.itemSize).toBe(1);
  // The panel each point is in, by its colour and where round the ball it is.
  const colours = new Set();
  const panels = new Map();
  for (let i = 0; i < paint.count; i++) {
    const colour = [paint.getX(i), paint.getY(i), paint.getZ(i)].map((v) => v.toFixed(3)).join(' ');
    colours.add(colour);
    const [x, y, z] = at(i);
    if (Math.abs(y) > 0.97) continue;
    const sixth = Math.floor(((Math.atan2(z, x) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 3) + 1e-6) % 6;
    if (Math.abs(weld.getX(i)) > 0.05) panels.set(sixth, (panels.get(sixth) ?? new Set()).add(colour));
  }
  expect(colours.size).toBe(4);
  expect(panels.size).toBe(6);
  // One colour to a panel, and no panel the colour of the next.
  for (let n = 0; n < 6; n++) {
    expect(panels.get(n).size, `panel ${n}`).toBe(1);
    expect([...panels.get(n)][0]).not.toBe([...panels.get((n + 1) % 6)][0]);
  }
  // A weld's distance is none on a seam and grows into the panel.
  const welds = Array.from({ length: weld.count }, (_, i) => weld.getX(i));
  expect(Math.min(...welds)).toBeCloseTo(0, 6);
  expect(Math.max(...welds)).toBeGreaterThan(0.3);
});
