import { describe, expect, it } from 'vitest';
import { iso, reachOf } from '../src/looks/print/isometric.js';
import { MACHINES } from '../src/looks/print/manual-machines.js';
import { PAGES, layOut } from '../src/looks/print/manual-page.js';

describe('the pages of the manual', () => {
  it('has a page for every machine', () => expect(PAGES).toHaveLength(MACHINES.length));
  it('keeps its boxes on the page and apart, whatever its shape', () => {
    for (const aspect of [0.5, 1, 1.54, 1.78, 2.4]) {
      const { list, steps, main, scale } = layOut(aspect);
      for (const [x, y, w, h] of [list, main, ...steps]) {
        expect(w).toBeGreaterThan(0);
        expect(h).toBeGreaterThan(0);
        expect(Math.abs(x)).toBeLessThan(aspect / 2);
        expect(x + w).toBeLessThan(aspect / 2);
        expect(y).toBeGreaterThan(-0.5);
        expect(y + h).toBeLessThan(0.5);
      }
      expect(scale).toBeGreaterThan(0.2);
    }
  });
});

describe.each(MACHINES.map((make) => [make.name, make()]))('the machine %s', (_, machine) => {
  const { bands, pieces, pose, shown, leads, ghosts } = machine;
  const none = () => 0;
  const posed = (level, back = none) => {
    const out = new Float32Array(pieces.length * 2);
    pose(new Float32Array(bands).fill(level), out, back);
    return out;
  };
  it('has pieces for every band, and one in the list for each', () => {
    expect(new Set(pieces.map(({ band }) => band)).size).toBe(bands);
    expect(shown).toHaveLength(bands);
    shown.forEach((k, i) => expect(pieces[k].band).toBe(i));
    for (const k of [...ghosts, ...leads.map(({ piece }) => piece)]) expect(pieces[k]).toBeDefined();
  });
  it('is together in silence and comes apart when it is loud', () => {
    expect(Math.max(...posed(0).map(Math.abs))).toBeLessThan(0.01);
    expect(Math.max(...posed(1, () => 1).map(Math.abs))).toBeGreaterThan(0.15);
  });
  it('goes no higher than it is let', () => {
    const out = new Float32Array(pieces.length * 2);
    const still = new Float32Array(pieces.length * 2);
    pose(new Float32Array(bands).fill(1), out, () => 1, 0.5);
    pose(new Float32Array(bands).fill(1), still, () => 1, 0);
    pieces.forEach((piece, k) => expect(out[k * 2 + 1] - still[k * 2 + 1]).toBeCloseTo(machine.rises(piece) * 0.5, 5));
  });
  it('draws every piece somewhere', () => {
    for (const { draw } of pieces) {
      const [x0, y0, x1, y1] = reachOf(draw);
      expect(x1 - x0).toBeGreaterThan(0.004);
      expect(y1 - y0).toBeGreaterThan(0.004);
    }
  });
});

it('runs x down to the right, y down to the left and z up', () => {
  expect(iso([1, 0, 0])[0]).toBeGreaterThan(0);
  expect(iso([0, 1, 0])[0]).toBeLessThan(0);
  expect(iso([0, 0, 1])[1]).toBe(-1);
});
