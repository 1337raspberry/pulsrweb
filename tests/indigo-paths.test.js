// The paths a small cube rolls along over the three seen faces of a big one.
import { describe, expect, test } from 'vitest';
import { gridOf } from '../src/looks/lib/indigo-path-grid.js';
import { likeLetter, measure } from '../src/looks/lib/indigo-path-judge.js';
import { KINDS, makePath, runsOf, seekPath, unlike } from '../src/looks/lib/indigo-paths.js';

const add = (a, b, k = 1) => a.map((x, i) => x + b[i] * k);
const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const far = (a, b) => Math.hypot(...add(a, b, -1));
const keyOf = (c) => c.p.join();

function randomFrom(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// What a viewer would be given: many in a row, each told of the few before it.
const MANY = 2000;
const made = [];
{
  const random = randomFrom(7);
  for (let i = 0; i < MANY; i++) made.push(makePath(random, made.slice(-5).map((p) => p.mark)));
}
// And as many again of each kind by itself, for what seldom happens.
const EACH = 90;
const STRANDS = 500;
const single = Object.keys(KINDS).flatMap((kind) => { const random = randomFrom(3); return Array.from({ length: kind === 'strands' ? STRANDS : EACH }, () => makePath(random, [], kind)); });
const every = [...made, ...single];
const pairs = every.filter((p) => p.second);
const pathsOf = (p) => [p.cells, p.second].filter(Boolean);
const shapeOf = (p, turn = [0, 1, 2]) => p.n + pathsOf(p).flat().map((c) => turn.map((k) => c.p[k]).join()).sort().join('|');

// The first thing wrong with a path, or null. Worked out from the places alone, not from the
// sheet of cells the paths are grown on.
function wrongIn(p) {
  const { n, closed } = p;
  for (const cells of pathsOf(p)) {
    for (const [k, c] of cells.entries()) {
      if (c.n.filter((x) => x === 1).length !== 1 || c.n.filter((x) => x === 0).length !== 2) return 'not on a face that is seen';
      if (dot(c.p, c.n) !== n / 2) return 'not on the face';
      for (let i = 0; i < 3; i++) if (!c.n[i] && (Math.abs(c.p[i]) > n / 2 - 0.5 || !Number.isInteger(c.p[i] + n / 2 - 0.5))) return 'not in a cell';
      const last = k === cells.length - 1;
      if (last && !closed) { if (c.d !== null || c.over) return 'goes on past its end'; continue; }
      const to = cells[(k + 1) % cells.length];
      if (!c.d || dot(c.d, c.n) || dot(c.d, c.d) !== 1) return 'goes nowhere';
      if (c.over !== (to.n.join() !== c.n.join())) return 'over is wrong';
      const at = c.over ? add(add(c.p, c.d, 0.5), c.n, -0.5) : add(c.p, c.d);
      if (far(at, to.p) > 1e-9) return 'steps to a cell that is not next to it';
    }
  }
  return null;
}

// The corners of a cell, twice over so that they are whole.
const cornersOf = (c) => {
  const [a, b] = [0, 1, 2].filter((i) => !c.n[i]);
  return [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([u, v]) => { const q = c.p.map((x) => x * 2); q[a] += u; q[b] += v; return q.join(); });
};

describe('a path', () => {
  test('goes from cell to cell over the faces that are seen', () => {
    expect(every.map(wrongIn).filter(Boolean)).toEqual([]);
  });

  test('never touches itself, nor the other cube\'s, but where one line is laid by two', () => {
    let touching = 0;
    for (const p of every) for (const [i, { cells, closed }] of p.form.entries()) {
      const at = new Map();
      cells.forEach((c, k) => { for (const q of cornersOf(c)) at.set(q, [...(at.get(q) ?? []), k]); });
      for (const list of at.values()) for (const a of list) for (const b of list) {
        const apart = Math.abs(a - b);
        if ((closed ? Math.min(apart, cells.length - apart) : apart) > 2) touching++;
      }
      // The three cells about the near corner lie side by side, so no path has them all.
      if (cells.filter((c) => c.p.every((x) => x >= p.n / 2 - 0.5)).length > 2) touching++;
      for (const other of p.form.slice(i + 1)) for (const c of other.cells) for (const q of cornersOf(c)) if (at.has(q)) touching++;
    }
    expect(touching).toBe(0);
  });

  test('has no cell twice, in the one path or in both', () => {
    for (const p of every) {
      const all = pathsOf(p).flat().map(keyOf);
      expect(new Set(all).size).toBe(all.length);
      // What is left at the end is what the cubes have laid.
      expect(p.form.flatMap((f) => f.cells).map(keyOf).sort()).toEqual(all.sort());
    }
  });

  test('is mostly 14 to 32 steps, now and then shorter or longer, on cubes of 4 to 7 cells', () => {
    const lengths = made.map((p) => p.cells.length);
    expect(Math.min(...lengths)).toBeGreaterThanOrEqual(9);
    expect(Math.max(...lengths)).toBeLessThanOrEqual(41);
    expect(lengths.filter((x) => x >= 14 && x <= 32).length / MANY).toBeGreaterThan(0.6);
    expect(new Set(made.map((p) => p.n))).toEqual(new Set([4, 5, 6, 7]));
  });

  test('is seen to go over more than one face', () => {
    for (const p of made) expect(new Set(pathsOf(p).flat().map((c) => c.n.join())).size).toBeGreaterThan(1);
  });
});

// Whether two cubes run into one another: apart if there is any way of looking at them from which
// there is a gap. Each is `{ at, axes }`, one across.
function meet(a, b) {
  const between = add(b.at, a.at, -1);
  const ways = [...a.axes, ...b.axes, ...a.axes.flatMap((u) => b.axes.map((v) => cross(u, v)))].filter((w) => dot(w, w) > 1e-6);
  return ways.every((w) => {
    const reach = [...a.axes, ...b.axes].reduce((s, u) => s + Math.abs(dot(u, w)) / 2, 0);
    return Math.abs(dot(between, w)) < reach - 1e-6 * Math.hypot(...w);
  });
}

// A cube `share` of the way through step `k` of its path.
function cubeAt(cells, k, share) {
  const c = cells[k];
  if (!c.d) return { at: add(c.p, c.n, 0.5), axes: [c.n, [c.n[1], c.n[2], c.n[0]], [c.n[2], c.n[0], c.n[1]]] };
  const angle = share * (c.over ? Math.PI : Math.PI / 2);
  const [s, o] = [Math.sin(angle), Math.cos(angle)];
  const along = 0.5 + 0.5 * (s - o);
  const up = 0.5 * (o + s);
  return {
    at: add(add(c.p, c.d, along), c.n, up),
    axes: [cross(c.n, c.d), add(c.d.map((x) => x * o), c.n, -s), add(c.n.map((x) => x * o), c.d, s)],
  };
}

describe('two cubes', () => {
  test('take as many steps as one another', () => {
    expect(pairs.length).toBeGreaterThan(MANY * 0.1);
    for (const p of pairs) { expect(p.second.length).toBe(p.cells.length); expect(p.closed).toBe(false); }
  });

  test('never run into one another on the way', () => {
    let hits = 0;
    for (const p of pairs.filter((_, i) => i % 6 === 0)) for (let k = 0; k < p.cells.length; k++) for (const share of [0, 0.2, 0.4, 0.5, 0.6, 0.8]) {
      const [a, b] = [cubeAt(p.cells, k, share), cubeAt(p.second, k, share)];
      if (far(a.at, b.at) < 2 && meet(a, b)) hits++;
    }
    expect(hits).toBe(0);
  });

  test('set off side by side or meet, where they lay one line', () => {
    const near = (a, b) => far(a.p, b.p) < 1.01;
    for (const p of pairs) {
      const [first, last] = [near(p.cells[0], p.second[0]), near(p.cells.at(-1), p.second.at(-1))];
      if (p.kind === 'both') expect(first).toBe(true);
      if (p.kind === 'meeting') expect(last).toBe(true);
      if (p.kind === 'strands') expect(first || last).toBe(false);
    }
  });
});

describe('all of them together', () => {
  test('the same random numbers give the same path', () => {
    for (let i = 0; i < 40; i++) expect(makePath(randomFrom(i))).toEqual(makePath(randomFrom(i)));
  });

  test('a slice at a time comes to the same', () => {
    for (let i = 0; i < 20; i++) {
      const seek = seekPath(randomFrom(i));
      let step = seek.next();
      while (!step.done) step = seek.next();
      expect(step.value).toEqual(makePath(randomFrom(i)));
    }
  });

  test('there is a path even when the random numbers are stuck', () => {
    for (const v of [0, 0.3, 0.5, 0.999999]) expect(wrongIn(makePath(() => v))).toBe(null);
  });

  test('every kind has its share', () => {
    const whole = Object.values(KINDS).reduce((s, k) => s + k.share, 0);
    for (const [kind, { share }] of Object.entries(KINDS)) {
      const got = made.filter((p) => p.kind === kind).length / MANY;
      expect(got, kind).toBeGreaterThan(0.6 * share / whole);
      expect(got, kind).toBeLessThan(1.6 * share / whole);
    }
  });

  test('about half are symmetrical', () => {
    const even = made.filter((p) => [[2, 0, 1], [2, 1, 0], [0, 2, 1], [1, 0, 2]].some((turn) => shapeOf(p, turn) === shapeOf(p))).length / MANY;
    expect(even).toBeGreaterThan(0.36);
    expect(even).toBeLessThan(0.6);
  });

  test('hardly one of 2,000 comes back', () => {
    expect(new Set(made.slice(0, 2000).map((p) => shapeOf(p))).size).toBeGreaterThan(1650);
  });

  test('keeps away from the last few', () => {
    let like = 0;
    for (let i = 1; i < MANY; i++) {
      expect(made[i].kind).not.toBe(made[i - 1].kind);
      if (made.slice(Math.max(0, i - 5), i).some((p) => unlike(p.mark, made[i].mark) < 0.3)) like++;
    }
    expect(like / MANY).toBeLessThan(0.02);
    // Without being told of them it does not.
    let alike = 0;
    for (let i = 0; i < 300; i++) { const a = makePath(randomFrom(i)); if (unlike(a.mark, makePath(randomFrom(i + 9000)).mark) < 0.3) alike++; }
    expect(alike).toBeGreaterThan(0);
  });
});

describe('the letter', () => {
  // The turns and mirrors of the sheet itself; the shape is tried as each.
  const TURNS = [[0, 1, 2], [2, 0, 1], [1, 2, 0], [2, 1, 0], [0, 2, 1], [1, 0, 2]];

  // Round the outline of a cube of `n`, `inset` cells in from it, from `gap` cells short of where
  // it would close, and at the end `hook` cells in.
  function letter(n, inset, gap, hook, turn) {
    const grid = gridOf(n);
    const h = n / 2;
    const out = h - 0.5 - inset;
    const places = [];
    for (let x = out - gap; x >= -out; x--) places.push([x, h, -out]);
    for (let z = -out + 1; z < h; z++) places.push([-out, h, z]);
    for (let y = h - 0.5; y >= -out; y--) places.push([-out, y, h]);
    for (let x = -out + 1; x < h; x++) places.push([x, -out, h]);
    for (let z = h - 0.5; z >= -out; z--) places.push([h, -out, z]);
    for (let y = -out + 1; y <= out; y++) places.push([h, y, -out]);
    for (let z = -out + 1; z <= -out + hook; z++) places.push([h, out, z]);
    const list = places.map((p) => { const q = turn.map((k) => p[k]); return grid.cells.findIndex((c) => far(c.p, q) < 1e-6); });
    expect(list).not.toContain(-1);
    return { grid, list };
  }

  test('is known at any size, turned or mirrored, drawn from either end', () => {
    for (const n of [3, 4, 5, 6, 7]) for (const inset of n > 5 ? [0, 1] : [0]) for (const turn of TURNS) {
      for (const hook of [1, 2, 3].filter((x) => x < n - 1)) for (const gap of [1, 2, 3].filter((x) => x < n - 1)) {
        const { grid, list } = letter(n, inset, gap, hook, turn);
        for (const way of [list, [...list].reverse()]) {
          const strands = [{ list: way, closed: false }];
          expect(likeLetter(grid, strands, measure(grid, strands)), `${n} ${inset} ${gap} ${hook} ${turn}`).toBe(true);
        }
      }
    }
  });

  test('is never drawn', () => {
    for (const p of every) {
      const grid = gridOf(p.n);
      const numbers = new Map(grid.cells.map((c, i) => [keyOf(c), i]));
      const strands = p.form.map((f) => ({ list: f.cells.map((c) => numbers.get(keyOf(c))), closed: f.closed }));
      expect(likeLetter(grid, strands, measure(grid, strands))).toBe(false);
    }
  });
});

describe('the straight runs', () => {
  test('cover the path and nothing else, and meet where it turns', () => {
    for (const p of made.slice(0, 600)) for (const { cells, closed } of [...p.form, ...pathsOf(p).map((c) => ({ cells: c, closed: p.closed }))]) {
      const runs = runsOf(cells, closed);
      const covered = new Map();
      for (const run of runs) {
        expect(run.n).toBeTruthy();
        const long = Math.round(far(run.from, run.to));
        for (let i = 0; i <= long; i++) { const k = add(run.from, run.d, i).join(); covered.set(k, (covered.get(k) ?? 0) + 1); }
        expect(add(run.from, run.d, long)).toEqual(run.to);
      }
      expect([...covered.keys()].sort()).toEqual(cells.map(keyOf).sort());
      const turns = cells.filter((c, k) => {
        const before = cells[(k + cells.length - 1) % cells.length];
        return (k > 0 || closed) && c.d && !before.over && dot(before.d, c.d) === 0;
      }).length;
      expect([...covered.values()].filter((x) => x === 2).length).toBe(turns);
      expect(runs.filter((r) => r.over).length).toBe(cells.filter((c) => c.over).length);
      expect(runs.filter((r) => r.inEdge).length).toBe(cells.filter((c) => c.over).length);
    }
  });
});
