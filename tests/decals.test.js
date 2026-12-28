import { describe, expect, it } from 'vitest';
import { DECALS, packDecals } from '../src/looks/print/decals.js';

const KINDS = ['warning', 'hatch', 'arrow', 'point', 'panel', 'data', 'emblem', 'word'];

// A canvas that draws nothing and keeps the box of all that would have been drawn, clips
// taken into account by their own box, and the inks used.
function measuringCanvas() {
  const box = [Infinity, Infinity, -Infinity, -Infinity];
  const inks = new Set();
  let state = { by: [1, 0, 0, 1, 0, 0], clip: [-Infinity, -Infinity, Infinity, Infinity] };
  const held = [];
  let path = [];
  const at = ([x, y]) => {
    const [a, b, c, d, e, f] = state.by;
    return [a * x + c * y + e, b * x + d * y + f];
  };
  const turn = ([a, b, c, d, e, f]) => {
    const [a0, b0, c0, d0, e0, f0] = state.by;
    state = { ...state, by: [a0 * a + c0 * b, b0 * a + d0 * b, a0 * c + c0 * d, b0 * c + d0 * d, a0 * e + c0 * f + e0, b0 * e + d0 * f + f0] };
  };
  const put = (points, grow = 0) => {
    for (const [px, py] of points) {
      for (const d of [-grow, grow]) {
        const [ax, ay] = at([px + d, py + d]);
        const x = Math.max(state.clip[0], Math.min(state.clip[2], ax));
        const y = Math.max(state.clip[1], Math.min(state.clip[3], ay));
        box[0] = Math.min(box[0], x);
        box[1] = Math.min(box[1], y);
        box[2] = Math.max(box[2], x);
        box[3] = Math.max(box[3], y);
      }
    }
    if (points.some((p) => !p.every(Number.isFinite))) throw new Error('a point that is not a number');
  };
  const round = (x, y, r, from, to) => Array.from({ length: 33 }, (_, i) => from + ((to - from) * i) / 32).map((a) => [x + Math.cos(a) * r, y + Math.sin(a) * r]);
  const ctx = {
    fillStyle: '', strokeStyle: '', lineWidth: 1,
    save: () => held.push({ ...state }),
    restore: () => { state = held.pop(); },
    scale: (x, y) => turn([x, 0, 0, y, 0, 0]),
    translate: (x, y) => turn([1, 0, 0, 1, x, y]),
    rotate: (a) => turn([Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0]),
    beginPath: () => { path = []; },
    closePath() {},
    setLineDash() {},
    moveTo: (x, y) => path.push([x, y]),
    lineTo: (x, y) => path.push([x, y]),
    rect: (x, y, w, h) => path.push([x, y], [x + w, y], [x + w, y + h], [x, y + h]),
    arc: (x, y, r, from, to) => path.push(...round(x, y, r, from, to)),
    fillRect(x, y, w, h) {
      inks.add(ctx.fillStyle);
      put([[x, y], [x + w, y], [x + w, y + h], [x, y + h]]);
    },
    fill() {
      inks.add(ctx.fillStyle);
      put(path);
    },
    stroke() {
      inks.add(ctx.strokeStyle);
      // A level or an upright line ends flush, so only a corner is grown both ways.
      put(path, path.length > 2 ? ctx.lineWidth / 2 : 0);
    },
    clip() {
      const xs = path.map((p) => at(p)[0]);
      const ys = path.map((p) => at(p)[1]);
      state = { ...state, clip: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] };
    },
  };
  return { ctx, box, inks };
}

const drawn = (decal, w = decal.w, h = decal.h) => {
  const { ctx, box, inks } = measuringCanvas();
  decal.draw(ctx, w, h, ['first', 'second', 'third']);
  return { box, inks };
};

describe('decals', () => {
  it('has marks of every kind, each with a plain name and a size', () => {
    expect(Object.keys(DECALS).length).toBeGreaterThanOrEqual(90);
    for (const [name, { kind, w, h }] of Object.entries(DECALS)) {
      expect(name).toMatch(/^[a-z0-9]+$/);
      expect(KINDS, name).toContain(kind);
      expect(w, name).toBeGreaterThan(0);
      expect(h, name).toBeGreaterThan(0);
    }
    for (const kind of KINDS) expect(Object.values(DECALS).filter((d) => d.kind === kind).length, kind).toBeGreaterThan(5);
  });

  it('keeps every mark inside its box, and close to filling it', () => {
    const out = [];
    for (const [name, decal] of Object.entries(DECALS)) {
      const { box } = drawn(decal);
      const slack = 0.02 * Math.max(decal.w, decal.h) + 0.5;
      const over = [-box[0], -box[1], box[2] - decal.w, box[3] - decal.h];
      if (over.some((o) => o > slack) || over.some((o) => o < -0.12 * Math.max(decal.w, decal.h))) out.push(`${name}: ${over.map((o) => o.toFixed(1))}`);
    }
    expect(out).toEqual([]);
  });

  it('draws at whatever size it is given', () => {
    for (const [name, decal] of Object.entries(DECALS)) {
      const { box } = drawn(decal);
      const { box: larger } = drawn(decal, decal.w * 3, decal.h * 3);
      larger.forEach((v, i) => expect(v / 3, name).toBeCloseTo(box[i], 6));
    }
  });

  it('uses each of the three inks on a good share of the marks', () => {
    const used = Object.values(DECALS).map((d) => drawn(d).inks);
    for (const [ink, least] of [['first', 70], ['second', 60], ['third', 20]]) expect(used.filter((inks) => inks.has(ink)).length, ink).toBeGreaterThanOrEqual(least);
    for (const inks of used) for (const ink of inks) expect(['first', 'second', 'third']).toContain(ink);
  });

  it('packs all of them, or a few, on one sheet with none over another', () => {
    for (const names of [Object.keys(DECALS), ['caution', 'barcode', 'ring'], ['hazard']]) {
      const placed = [...packDecals(names, 2048)];
      expect(placed.map(([name]) => name).sort()).toEqual([...names].sort());
      placed.forEach(([name, [x, y, w, h]], i) => {
        expect(x, name).toBeGreaterThanOrEqual(8);
        expect(y, name).toBeGreaterThanOrEqual(8);
        expect(x + w, name).toBeLessThanOrEqual(2040);
        expect(y + h, name).toBeLessThanOrEqual(2040);
        expect(w / h / (DECALS[name].w / DECALS[name].h), name).toBeGreaterThan(0.9);
        for (const [, [x2, y2, w2, h2]] of placed.slice(i + 1)) expect(x + w <= x2 || x2 + w2 <= x || y + h <= y2 || y2 + h2 <= y).toBe(true);
      });
    }
  });
});
