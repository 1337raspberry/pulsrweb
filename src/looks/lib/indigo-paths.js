// The paths a small cube rolls along over the three seen faces of a big one, made afresh each
// time: loops and walks of many kinds, about half of them symmetrical and half on purpose not.
// Plain arithmetic, and the same random numbers always give the same path.
import { MIRRORS, TURNS, gridOf } from './indigo-path-grid.js';
import { createGround, growLoop, lift, walk } from './indigo-path-grow.js';
import { likeLetter, marks, measure } from './indigo-path-judge.js';

const between = (random, a, b) => a + Math.floor(random() * (b - a + 1));
const pick = (random, list) => list[Math.floor(random() * list.length)];
const side = (random) => (random() < 0.5 ? 1 : -1);

// Steps a path may have.
const FEWEST = 9;
const MOST = 41;
// The fewest for each of two cubes, that lay two tiles at a time.
const FEWEST_EACH = 10;
// How unlike each of the last few a new one has to be, 0 to 1 (see `unlike`).
const UNLIKE = 0.3;
// A path is taken as soon as it is this good, once `FEW` have been looked at. What is good enough
// comes down as the tries go by, to `POOR` at the last: one worse than that is not shown, and
// another kind takes its turn.
const GOOD = 0.64;
const POOR = 0.5;
const FEW = 3;
// Of the patterns for two cubes, how many are symmetrical: a line that is cut in half, and two
// strands, which look better winding about one another than side by side.
const EVEN_HALVES = 0.65;
const EVEN_STRANDS = 0.3;

// ---- loops ----

// Shares of the three faces, in a random order.
const shared = (random, list) => {
  const out = [...list];
  for (let i = 2; i > 0; i--) { const j = between(random, 0, i); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
};

// How long a loop on a cube of `n` should be: now and then a short one or a long one.
function lengthFor(random, n) {
  const r = random();
  const usual = 4.4 * n;
  return Math.round(r < 0.1 ? usual * 0.7 : r > 0.88 ? usual * 1.35 : usual * (0.88 + 0.3 * random()));
}

function ring(random) {
  const grid = gridOf(pick(random, [4, 5, 5, 6, 6, 6, 6, 7, 7, 7, 7, 7]));
  const length = lengthFor(random, grid.n) + 2;
  const list = growLoop(grid, random, { length, shares: [1 / 3, 1 / 3, 1 / 3], turns: pick(random, [15, 15, 21, 21, 27]), run: between(random, 2, grid.n - 1) }, TURNS, 120);
  return list && { grid, strands: [{ list, closed: true }], manner: 'even' };
}

const mirrorOf = (random) => (random() < 0.6 ? MIRRORS[0] : pick(random, MIRRORS));
// Which face a mirror leaves in its place.
const facing = (mirror) => ({ 3: 0, 4: 2, 5: 1 })[mirror];

function mirrored(random) {
  const grid = gridOf(pick(random, [4, 5, 5, 6, 6, 7]));
  const mirror = mirrorOf(random);
  const own = pick(random, [0.1, 0.2, 0.33, 0.45, 0.55]);
  const shares = [0, 1, 2].map((f) => (f === facing(mirror) ? own : (1 - own) / 2));
  const list = growLoop(grid, random, { length: lengthFor(random, grid.n), shares, turns: between(random, 8, 16), run: between(random, 3, grid.n) }, [0, mirror], 170);
  return list && { grid, strands: [{ list, closed: true }], manner: 'even' };
}

function lopsided(random) {
  const grid = gridOf(pick(random, [4, 5, 5, 6, 6, 7]));
  const crowded = 0.46 + 0.14 * random();
  const bare = 0.12 + 0.1 * random();
  const list = growLoop(grid, random, { length: lengthFor(random, grid.n) + 2, shares: shared(random, [crowded, bare, 1 - crowded - bare]), turns: between(random, 8, 14), run: grid.n });
  return list && { grid, strands: [{ list, closed: true }] };
}

function saddle(random) {
  const grid = gridOf(pick(random, [4, 5, 5, 6, 6, 7]));
  const clip = 0.09 + 0.05 * random();
  const more = 0.5 + 0.08 * random();
  const list = growLoop(grid, random, { length: lengthFor(random, grid.n), shares: shared(random, [more, clip, 1 - more - clip]), turns: between(random, 8, 13), run: grid.n });
  return list && { grid, strands: [{ list, closed: true }] };
}

// ---- walks ----

// Somewhere to set off from, `deep` cells or more from the near corner.
function placed(random, grid, deep) {
  const cells = [];
  for (let c = 0; c < grid.count; c++) if (grid.deep[c] >= deep) cells.push(c);
  return pick(random, cells);
}

// One walk alone on the sheet, several tries at it. `back`: how often it is gone the other way.
function alone(random, grid, tries, make, { back = 0 } = {}) {
  const ground = createGround(grid);
  for (let t = 0; t < tries; t++) {
    const list = walk(grid, ground, { start: placed(random, grid, grid.n - 2), h: between(random, 0, 3), most: MOST, ...make() });
    if (list && list.length >= FEWEST) return { grid, strands: [{ list: random() < back ? list.reverse() : list, closed: false }], manner: 'own' };
    if (list) lift(grid, ground, list);
  }
  return null;
}

// Long strokes, then a tight turn back at the end.
function hook(random) {
  const grid = gridOf(pick(random, [4, 5, 5, 6, 7]));
  const { n } = grid;
  return alone(random, grid, 60, () => {
    const s = side(random);
    const plan = [{ turn: 0, run: between(random, n - 1, 2 * n - 2) }];
    if (random() < 0.6) plan.push({ turn: side(random), run: between(random, 3, n + 1) });
    if (random() < 0.4) plan.push({ turn: side(random), run: between(random, 2, n) });
    plan.push({ turn: s, run: between(random, 2, 4) }, { turn: s, run: between(random, 2, 3) });
    if (random() < 0.5) plan.push({ turn: random() < 0.7 ? s : -s, run: 2 });
    return { plan };
  });
}

// Down in steps, all of one tread and one rise, with a landing at one end or both.
function stair(random) {
  const grid = gridOf(pick(random, [5, 5, 6, 7]));
  const { n } = grid;
  return alone(random, grid, 60, () => {
    const s = side(random);
    const [tread, rise] = pick(random, [[1, 1], [2, 1], [1, 2], [2, 2], [3, 1], [3, 2]]);
    const plan = [{ turn: 0, run: between(random, 2, n) }];
    const steps = between(random, 3, 5);
    for (let i = 0; i < steps; i++) plan.push({ turn: s, run: rise }, { turn: -s, run: tread });
    plan.at(-1).run = between(random, tread, n + 1);
    if (random() < 0.7) plan.push({ turn: side(random), run: between(random, 3, n + 1) });
    if (random() < 0.5) plan.push({ turn: side(random), run: between(random, 2, 5) });
    return { plan };
  }, { back: 0.4 });
}

// To and fro over one face, then away over the others.
function meander(random) {
  const grid = gridOf(pick(random, [5, 5, 6, 6, 7]));
  const { n } = grid;
  return alone(random, grid, 80, () => {
    let s = side(random);
    const pass = between(random, 2, n - 2);
    const plan = [{ turn: 0, run: pass }];
    const folds = between(random, 1, 3);
    for (let i = 0; i < folds; i++) { plan.push({ turn: s, run: 2 }, { turn: s, run: pass }); s = -s; }
    plan.at(-1).run += between(random, 1, n);
    plan.push({ turn: side(random), run: between(random, 3, n + 2) });
    if (random() < 0.7) plan.push({ turn: side(random), run: between(random, 2, n) });
    return { plan };
  }, { back: 0.4 });
}

// ---- two cubes ----

// Two cubes step on the same beats, and each takes as many steps as the other. No cell is in both
// of their paths, and that is enough to keep them from ever running into one another: a cube
// tipping over its edge stays above the two cells it goes between (or outside the edge of the
// big cube between those two), and those of the one are never those of the other.

// Two that set off side by side and go opposite ways, or that come from far apart and meet: one
// line in the end, open or closed, cut in half. On a loop they do both, from where it is best begun.
function halves(random, whole, meeting) {
  const { list, closed } = whole;
  const L = list.length;
  const half = L >> 1;
  const one = list.slice(half);
  const two = list.slice(0, half).reverse();
  if (meeting || closed) { one.reverse(); two.reverse(); }
  return [one, two];
}

// Whether half of an upright symmetrical line ends in towards the middle, below the top it came
// over: with its image it makes two eyes over a mouth.
function eyed(grid, list) {
  const top = list.findIndex((c) => grid.face[c] === 0);
  const end = list.at(-1);
  return top > 0 && grid.face[end] !== 0 && Math.abs(grid.right[end]) < Math.abs(grid.right[list[top - 1]]);
}

function pair(random, even, meeting) {
  if (even) {
    // The mirror image of a walk is laid with it, from side by side on either side of the mirror.
    const grid = gridOf(pick(random, [5, 6, 6, 7]));
    const mirror = mirrorOf(random);
    const { n } = grid;
    const starts = [];
    for (let c = 0; c < grid.count; c++) if (grid.beside[c].has(grid.image[mirror][c])) starts.push(c);
    const ground = createGround(grid);
    for (let t = 0; t < 60; t++) {
      const start = pick(random, starts);
      const away = [0, 1, 2, 3].find((h) => grid.next[start * 4 + h] === grid.image[mirror][start]);
      const plan = [{ turn: 0, run: between(random, 1, n - 1) }];
      const runs = between(random, 3, 6);
      let s = side(random);
      for (let i = 0; i < runs; i++) { plan.push({ turn: s, run: between(random, 2, n + 1) }); if (random() < 0.55) s = -s; }
      const list = walk(grid, ground, { start, h: (away + 2) & 3, plan, most: 21, mirror });
      if (list && list.length >= FEWEST_EACH && !(mirror === MIRRORS[0] && eyed(grid, list))) {
        const other = list.map((c) => grid.image[mirror][c]);
        const form = [...[...other].reverse(), ...list];
        const two = meeting ? [[...list].reverse(), [...other].reverse()] : [list, other];
        return { grid, strands: [{ list: form, closed: false }], two, manner: 'even' };
      }
      if (list) lift(grid, ground, list, mirror);
    }
    return null;
  }
  const from = random() < 0.2 ? lopsided(random) : pick(random, [hook, stair, meander])(random);
  if (!from) return null;
  const [whole] = from.strands;
  if (whole.list.length < 2 * FEWEST_EACH) return null;
  if (whole.closed) turnedTo(random, from.grid, whole);
  if (whole.list.length % 2) { if (whole.closed) return null; whole.list.pop(); }
  return { ...from, two: halves(random, whole, meeting) };
}

const both = (random, even) => pair(random, even, false);
const meeting = (random, even) => pair(random, even, true);

// Two that never touch and wind about one another.
function strands(random, even) {
  const grid = gridOf(pick(random, [6, 7, 7]));
  const { n } = grid;
  const mirror = even ? mirrorOf(random) : 0;
  const ground = createGround(grid);
  for (let t = 0; t < 60; t++) {
    const s = side(random);
    const winds = random() < (even ? 0.2 : 0.6);
    const make = (turn) => {
      if (winds) return Array.from({ length: 7 }, (_, i) => ({ turn: i ? turn : 0, run: Infinity }));
      const plan = [{ turn: 0, run: between(random, 3, n) }];
      let w = turn;
      for (let i = between(random, 3, 5); i > 0; i--) { plan.push({ turn: w, run: between(random, 2, n + 1) }); if (random() < 0.5) w = -w; }
      return plan;
    };
    const most = between(random, 13, 23);
    const start = placed(random, grid, n - 2);
    if (mirror && grid.beside[start].has(grid.image[mirror][start])) continue;
    const one = walk(grid, ground, { start, h: between(random, 0, 3), plan: make(s), most, mirror });
    if (!one) continue;
    if (one.length < FEWEST_EACH) { lift(grid, ground, one, mirror); continue; }
    if (mirror) return finish(one, one.map((c) => grid.image[mirror][c]));
    for (let u = 0; u < 12; u++) {
      const two = walk(grid, ground, { start: placed(random, grid, n - 2), h: between(random, 0, 3), plan: make(s), most: one.length, base: 5000 });
      if (two && two.length === one.length) return finish(one, two);
      if (two) lift(grid, ground, two);
    }
    lift(grid, ground, one);
  }
  return null;
  function finish(one, two) { return { grid, strands: [{ list: one, closed: false }, { list: two, closed: false }], two: [one, two], manner: even ? 'even' : 'own' }; }
}

// ---- where to begin ----

// Turns a loop round so that it begins where the eye is: far out, high up, at a turn, with a
// long run ahead of it.
function turnedTo(random, grid, strand) {
  let { list } = strand;
  const L = list.length;
  let best = -9;
  let from = null;
  for (const way of [1, -1]) {
    const line = way > 0 ? list : [...list].reverse();
    for (let k = 0; k < L; k++) {
      const a = line[(k + L - 1) % L];
      const b = line[k];
      const c = line[(k + 1) % L];
      const bend = grid.around[a].includes(c);
      if (!bend) continue;
      let run = 1;
      let h = [0, 1, 2, 3].find((x) => grid.next[b * 4 + x] === c);
      let at = b;
      while (run < L && grid.next[at * 4 + h] === line[(k + run) % L]) { const to = grid.next[at * 4 + h]; h = grid.turned[at * 4 + h]; at = to; run++; }
      const v = 0.6 * grid.up[b] + 0.9 * Math.hypot(grid.right[b], grid.up[b]) + 0.5 * Math.min(1, run / grid.n) + 0.45 * random();
      if (v > best) { best = v; from = { line, k }; }
    }
  }
  if (from) strand.list = [...from.line.slice(from.k), ...from.line.slice(0, from.k)];
}

// ---- the kinds ----

// `share`: how often each comes, against the others. The first two are symmetrical, and most of
// the lines for two cubes. `tries`: how many to look at before giving up; a walk is soon laid.
export const KINDS = {
  ring: { make: ring, share: 14, tries: 30 },
  mirror: { make: mirrored, share: 26, tries: 30 },
  lopsided: { make: lopsided, share: 17, tries: 30 },
  saddle: { make: saddle, share: 7, tries: 30 },
  hook: { make: hook, share: 8, tries: 150 },
  stair: { make: stair, share: 7, tries: 100 },
  meander: { make: meander, share: 7, tries: 100 },
  both: { make: both, share: 5, tries: 60 },
  meeting: { make: meeting, share: 5, tries: 60 },
  strands: { make: strands, share: 8, tries: 60 },
};

// A pattern in a few letters: its kind, the size of its cube, and how full each of the twelve
// parts of the sheet is, 0 to 9.
const markOf = (kind, m) => `${kind}:${m.n}:${m.parts.map((x) => Math.min(9, Math.round(x / (m.n * m.n / 4) * 12))).join('')}`;

// How unlike two marks are, 0 to 1.
export function unlike(a, b) {
  const [ka, na, pa] = String(a).split(':');
  const [kb, nb, pb] = String(b).split(':');
  if (!pa || !pb) return 1;
  let d = 0;
  for (let i = 0; i < 12; i++) d += Math.abs(pa[i] - pb[i]);
  return Math.min(1, d / 40 + (na === nb ? 0 : 0.12) + (ka === kb ? 0 : 0.12));
}

// `not`: the kinds that have been tried and gave nothing good enough.
function kindFor(random, recent, not) {
  const last = recent.map((m) => String(m).split(':')[0]);
  const names = Object.keys(KINDS);
  // Never the same kind twice running, and seldom again soon after.
  const weights = names.map((k) => { const i = last.lastIndexOf(k); const ago = i < 0 ? 9 : last.length - i; return not.includes(k) ? 0 : KINDS[k].share * [1, 0, 0.25, 0.5][ago < 4 ? ago : 0]; });
  let r = random() * weights.reduce((a, b) => a + b);
  return names.find((_, i) => (r -= weights[i]) < 0) ?? names[0];
}

// Numbers to go on with when those given lead nowhere (a source stuck at one value, say), so that
// there is always a path in the end.
function ownNumbers(seed) {
  let a = seed;
  return () => { a = (Math.imul(a, 1664525) + 1013904223) >>> 0; return a / 4294967296; };
}
const LOST = 4;

// The same as `makePath`, a slice at a time, for a caller that would spread the work over some
// frames: each `next()` looks at one more candidate, and the last gives the path. `only` holds
// it to one kind.
export function* seekPath(random, recent = [], only = null, not = []) {
  const kind = only ?? kindFor(random, recent, not);
  // For the kinds that may be either: whether this one is to be symmetrical.
  const even = random() < (kind === 'strands' ? EVEN_STRANDS : EVEN_HALVES);
  let best = null;
  let seen = 0;
  const { tries } = KINDS[kind];
  for (let t = 0; t < tries; t++) {
    const made = KINDS[kind].make(random, even);
    if (made) {
      const { grid, strands } = made;
      const steps = made.two ? made.two[0].length : strands[0].list.length;
      const m = measure(grid, strands);
      if (steps >= FEWEST && steps <= MOST && m.turns >= (strands[0].closed ? 7 : 3)) {
        const mark = markOf(kind, m);
        let score = marks(m, made.manner ?? 'own');
        for (const r of recent) if (unlike(mark, r) < UNLIKE) score *= 0.3;
        if ((!best || score > best.score) && !likeLetter(grid, strands, m)) best = { ...made, score, mark };
        seen++;
      }
    }
    if (best && seen >= FEW && best.score > GOOD - (GOOD - POOR) * t / tries) break;
    yield null;
  }
  return best && best.score >= POOR ? { ...dressed(random, best), kind, mark: best.mark, score: best.score } : yield* seekPath(not.length < LOST ? random : ownNumbers(not.length), recent, null, not.length < LOST ? [...not, kind] : [kind]);
}

// A path of its own. `random` gives numbers from 0 to 1, `recent` holds the `mark`s of the last
// few, to keep away from. Gives:
//   n        cells along an edge of the big cube, each 1 across; it is centred on the origin
//   cells    `{ p, n, d, over }` in order: the cell's middle on the face, the way the face looks,
//            the way to the next cell, and whether that goes over an edge onto another face; `d`
//            is null at the end of an open path
//   closed   whether the last leads back to the first
//   second   null, or as many cells again for a second cube that sets off at the same time
//   form     what is there when all is done, one or two lines of `{ cells, closed }`: where two
//            cubes lay one line between them it is whole here, for `runsOf`
//   kind     its name in `KINDS`
//   mark     what to hand back in `recent`
//   score    how good it was found, 0 to 1
export function makePath(random, recent = [], only = null) {
  const seek = seekPath(random, recent, only);
  for (;;) { const { done, value } = seek.next(); if (done) return value; }
}

function dressed(random, { grid, strands, two }) {
  const cellsOf = (list, closed) => list.map((c, k) => {
    const to = k < list.length - 1 ? list[k + 1] : closed ? list[0] : -1;
    const h = to < 0 ? -1 : [0, 1, 2, 3].find((x) => grid.next[c * 4 + x] === to);
    const { p, n, ways } = grid.cells[c];
    return { p: [...p], n, d: h < 0 ? null : ways[h], over: h >= 0 && grid.over[c * 4 + h] === 1 };
  });
  if (!two) { const [s] = strands; if (s.closed) turnedTo(random, grid, s); }
  const form = strands.map((s) => ({ cells: cellsOf(s.list, s.closed), closed: s.closed }));
  return {
    n: grid.n,
    cells: two ? cellsOf(two[0], false) : form[0].cells,
    closed: two ? false : form[0].closed,
    second: two ? cellsOf(two[1], false) : null,
    form,
  };
}

const same = (a, b) => a === b || (!!a && !!b && a[0] === b[0] && a[1] === b[1] && a[2] === b[2]);

// The straight runs of a path, for the solid form: each one bar from the middle of its first cell
// to the middle of its last, and a turn belongs to both of the runs that meet in it. `over`: it
// goes on over an edge at its end, `inEdge`: it came over one at its beginning. `k`: how far
// along the path it begins, 0 to 1.
export function runsOf(cells, closed) {
  const L = cells.length;
  // An open path's last cell lies along the way it was come to by.
  const wayOf = (i) => cells[i].d ?? (cells[i - 1].over ? cells[i - 1].n.map((x) => 0 - x) : cells[i - 1].d);
  // Begin where a loop turns, so that no run is cut in two.
  let s = 0;
  if (closed) while (s < L && same(cells[s].d, cells[(s + L - 1) % L].d)) s++;
  if (s === L) s = 0;
  const runs = [];
  let run = null;
  for (let i = 0; i < L; i++) {
    const at = (s + i) % L;
    const c = cells[at];
    const d = wayOf(at);
    if (run && !run.over) { run.to = c.p; if (same(c.d ?? d, run.d)) { run.over = c.over; continue; } }
    const before = i || closed ? cells[(at + L - 1) % L] : null;
    run = { k: at / L, from: c.p, to: c.p, n: c.n, d, over: c.over, inEdge: !!before && before.over };
    runs.push(run);
  }
  // Closed, the last run ends in the cell the first began in.
  if (closed && !run.over) run.to = cells[s].p;
  return runs;
}
