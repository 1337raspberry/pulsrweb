// What makes one path better to look at than another, as arithmetic.
import { gridOf } from './indigo-path-grid.js';

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
// 1 at `best`, falling to 0 at `off` to either side.
const about = (x, best, off) => clamp01(1 - Math.abs(x - best) / off);
// 0 up to `a`, 1 from `b` on (or the other way about, with `a` above `b`).
const ramp = (x, a, b) => clamp01((x - a) / (b - a));

const CORNERS = [0, 1, 2, 3, 4, 5].map((k) => { const a = Math.PI / 6 + k * Math.PI / 3; return [Math.cos(a), Math.sin(a)]; });

// The straight runs of a strand, in cells, a bend counted into both; a run ends at an edge of the
// big cube too, since it is seen to bend there. And where along it the turns are.
function runsIn(grid, list, closed) {
  const { next, over } = grid;
  const L = list.length;
  const steps = closed ? L : L - 1;
  const heads = [];
  for (let k = 0; k < steps; k++) { const c = list[k]; const to = list[(k + 1) % L]; let h = 0; while (next[c * 4 + h] !== to) h++; heads.push(h); }
  const runs = [];
  const turns = [];
  let crossings = 0;
  let run = 1;
  for (let k = 0; k < steps; k++) {
    const c = list[k];
    const tips = over[c * 4 + heads[k]];
    if (k > 0 || closed) {
      const b = (k + steps - 1) % steps;
      const came = grid.turned[list[b] * 4 + heads[b]];
      if (came !== heads[k]) { turns.push(k); runs.push(run); run = 1; }
    }
    if (tips) { crossings++; runs.push(run); run = 1; } else run++;
  }
  runs.push(run);
  return { runs, turns, crossings };
}

// The middle of what a pattern covers, and half of how far it reaches.
function boundsOf(grid, list) {
  const x = list.map((c) => grid.right[c]);
  const y = list.map((c) => grid.up[c]);
  const [l, r, b, t] = [Math.min(...x), Math.max(...x), Math.min(...y), Math.max(...y)];
  return { x: (l + r) / 2, y: (b + t) / 2, size: Math.max(r - l, t - b) / 2 };
}

// How far round a point a line gets, in whole turns, at the most: above 0 is anticlockwise. What
// is right by the point is left out, since the way round means nothing there. `steady`: how much
// of the line that takes, less for every time it goes back on itself on the way.
function goesRound(grid, list, { x = 0, y = 0, size = 0.8 } = {}) {
  const sums = [0];
  const paces = [0];
  const places = [0];
  let last = null;
  list.forEach((c, k) => {
    const [u, v] = [grid.right[c] - x, grid.up[c] - y];
    if (Math.hypot(u, v) < 0.25 * size) return;
    const a = Math.atan2(v, u);
    if (last === null) places[0] = k;
    else {
      let d = a - last;
      if (d > Math.PI) d -= 2 * Math.PI;
      if (d < -Math.PI) d += 2 * Math.PI;
      sums.push(sums.at(-1) + d);
      paces.push(paces.at(-1) + Math.abs(d));
      places.push(k);
    }
    last = a;
  });
  const [i, j] = [sums.indexOf(Math.min(...sums)), sums.indexOf(Math.max(...sums))];
  const way = sums[j] - sums[i];
  const paced = Math.abs(paces[j] - paces[i]) || 1;
  return { round: (j > i ? way : -way) / (2 * Math.PI), steady: (Math.abs(places[j] - places[i]) + 1) / list.length * (way / paced) };
}

export const roundOf = (grid, list) => goesRound(grid, list).round;

// Everything the marks are given on. `strands`: `{ list, closed }`, one or two.
export function measure(grid, strands) {
  const { n, right, up, face, image, count, next, turned } = grid;
  const all = strands.flatMap((s) => s.list);
  const L = all.length;
  const on = new Uint8Array(count);
  const shares = [0, 0, 0];
  const parts = new Array(12).fill(0);
  const reach = new Array(6).fill(0);
  let x = 0;
  let y = 0;
  for (const c of all) {
    on[c] = 1;
    shares[face[c]]++;
    parts[grid.part[c]]++;
    x += right[c];
    y += up[c];
    for (let k = 0; k < 6; k++) reach[k] = Math.max(reach[k], right[c] * CORNERS[k][0] + up[c] * CORNERS[k][1]);
  }
  const fullest = Math.max(...shares) / (n * n);
  for (let f = 0; f < 3; f++) shares[f] /= L;
  // How much of it falls on itself when the cube is turned or mirrored: 1 is a true symmetry.
  const alike = image.map((m) => { let k = 0; for (const c of all) k += on[m[c]]; return k / L; });
  const runs = [];
  let turns = 0;
  let crossings = 0;
  let tight = 1;
  for (const s of strands) {
    const r = runsIn(grid, s.list, s.closed);
    runs.push(...r.runs);
    turns += r.turns.length;
    crossings += r.crossings;
    // The shortest stretch that holds half of the turns, as a share of the whole.
    const half = Math.ceil(r.turns.length / 2);
    if (half > 1) for (let i = 0; i < r.turns.length; i++) {
      const j = i + half - 1;
      if (j >= r.turns.length && !s.closed) break;
      const span = r.turns[j % r.turns.length] - r.turns[i] + (j >= r.turns.length ? s.list.length : 0);
      tight = Math.min(tight, (span + 1) / s.list.length);
    }
  }
  runs.sort((a, b) => b - a);
  // How much of two strands runs side by side, one empty cell between them.
  let close = null;
  if (strands.length > 1) {
    close = 0;
    const [one, two] = strands.map((s) => new Set(s.list));
    for (const c of one) {
      let by = false;
      for (let h = 0; h < 4 && !by; h++) { const a = next[c * 4 + h]; if (a >= 0) by = two.has(next[a * 4 + turned[c * 4 + h]]); }
      if (by) close += 1 / one.size;
    }
  }
  return { L, n, shares, fullest, parts, reach, alike, runs, turns, crossings, tight, close, round: strands.map((s) => (s.closed ? 0 : roundOf(grid, s.list))), off: Math.hypot(x, y) / L };
}

// Turns a symmetrical pattern should have, from too few to plenty: each is seen three times over
// in a ring that is alike on all three faces, so that one needs the most not to be plain.
const PLENTY = { thrice: [4, 15], twice: [5, 12], open: [3, 9] };

// 0 to 1. `manner`: what the pattern is meant to be, 'even' for a symmetrical one, or
// 'own' for one that goes its own way.
export function marks(m, manner) {
  // The cube is read from its outline and its three faces: most of the six corners of the outline
  // have to be pointed at, and the path has to be seen to bend over the edges.
  const pointed = m.reach.map((r) => ramp(r, 0.3, 0.68)).sort((a, b) => b - a);
  const cube = 0.25 * (pointed[3] + pointed[2] * 0.5 + pointed[4] * 0.5) * (Math.min(...m.shares) > 0.05 ? 1 : 0.4) + 0.5 * ramp(m.crossings, 0, 3);
  // Two strands are a pair only where they keep one another company.
  const company = m.close === null ? 1 : 0.55 + 0.45 * ramp(m.close, 0.05, 0.4);
  // A line, not a patch: no face more than half taken.
  const airy = 1 - ramp(m.fullest, 0.5, 0.68);
  const stubs = m.runs.filter((r) => r <= 2).length / m.runs.length;
  if (manner === 'even') return cube * airy * (0.4 + 0.6 * ramp(m.turns, ...PLENTY[m.alike[1] > 0.95 ? 'thrice' : m.round[0] ? 'open' : 'twice'])) * (1 - 0.4 * stubs);
  // One clear gesture: a run most of a face long, plainly longer than what is usual in it.
  const middle = m.runs[m.runs.length >> 1];
  const stroke = 0.6 * ramp(m.runs[0] / m.n, 0.45, 0.85) + 0.4 * ramp(m.runs[0] / middle, 1, 1.8);
  // Against it a knot of turns: half of all of them within a third of the way or less.
  const knot = 1 - ramp(m.tight, 0.28, 0.5);
  // The weight is off the middle, so that it is seen to lean, but not so far that it falls over.
  const lean = about(m.off, 0.17, 0.33);
  // All but symmetrical is the worst of all: it looks like a mistake.
  const own = 1 - ramp(Math.max(...m.alike.slice(1)), 0.55, 0.8);
  // A few strokes on a wide cube are lost on it.
  const enough = ramp(m.L / m.n, 1.8, 3.2);
  return cube * airy * company * (0.34 * stroke + 0.26 * knot + 0.4 * lean) * (0.25 + 0.75 * own) * (0.6 + 0.4 * enough);
}

// ---- a letter ----

// One shape is never to be drawn: a path round the outline that stops short of closing and turns
// in at its end, which reads as a letter. This is it on the smallest cube that holds it.
const letters = (() => {
  // Along the outline of a cube three cells wide, then one cell in.
  const g = gridOf(3);
  const places = [
    [0, 1.5, -1], [-1, 1.5, -1], [-1, 1.5, 0], [-1, 1.5, 1],
    [-1, 1, 1.5], [-1, 0, 1.5], [-1, -1, 1.5], [0, -1, 1.5], [1, -1, 1.5],
    [1.5, -1, 1], [1.5, -1, 0], [1.5, -1, -1], [1.5, 0, -1], [1.5, 1, -1], [1.5, 1, 0],
  ];
  const line = places.map((p) => { const c = g.cells.findIndex((x) => x.p.every((v, k) => v === p[k])); return [g.right[c], g.up[c]]; });
  // Turned by sixths, and mirrored: it can still be read.
  return [0, 1, 2, 3, 4, 5].flatMap((k) => [1, -1].map((side) => {
    const [c, s] = [Math.cos(k * Math.PI / 3), Math.sin(k * Math.PI / 3)];
    return sized(line.map(([x, y]) => [side * x * c - y * s, side * x * s + y * c]));
  }));
})();

// Brought to one place and one size, so that it is the shape that is compared.
function sized(line) {
  const [x, y] = [0, 1].map((k) => { const v = line.map((p) => p[k]); return (Math.min(...v) + Math.max(...v)) / 2; });
  const r = Math.sqrt(line.reduce((s, p) => s + (p[0] - x) ** 2 + (p[1] - y) ** 2, 0) / line.length);
  return line.map((p) => [(p[0] - x) / r, (p[1] - y) / r]);
}

// How far a pattern is from the letter, 0 being the letter itself: how far on average from a
// point of either to the nearest of the other, in units of the size of the pattern.
export function fromLetter(grid, list) {
  const own = sized(list.map((c) => [grid.right[c], grid.up[c]]));
  let least = 9;
  for (const letter of letters) {
    let sum = 0;
    for (const [x, y] of letter) { let d = 9; for (const [a, b] of own) d = Math.min(d, (a - x) ** 2 + (b - y) ** 2); sum += Math.sqrt(d) / letter.length; }
    for (const [a, b] of own) { let d = 9; for (const [x, y] of letter) d = Math.min(d, (a - x) ** 2 + (b - y) ** 2); sum += Math.sqrt(d) / own.length; }
    least = Math.min(least, sum / 2);
  }
  return least;
}

// A line that goes most of the way round the middle and stops, wherever it stops, is on its way to
// being the letter however wide its turns are, and one that goes on round and round still has the
// letter as its outer end.
const ROUND_FROM = 0.58;
const STEADY = 0.64;
// How near the letter's own shape a pattern may come.
export const TOO_NEAR = 0.2;

export function likeLetter(grid, strands, m) {
  // One line that is its own mirror image has both its ends alike, which the letter never has.
  // Nor has it another line in among its turns.
  const mirrored = Math.max(m.alike[3], m.alike[4], m.alike[5]) > 0.95;
  for (const { list, closed } of strands) {
    if (closed || mirrored || strands.length > 1) continue;
    // About the middle of the cube, and about its own: it may be drawn small and to one side.
    for (const by of [undefined, boundsOf(grid, list)]) {
      const { round: r, steady } = goesRound(grid, list, by);
      if (steady < STEADY) continue;
      if (Math.abs(r) > ROUND_FROM) return true;
    }
  }
  return fromLetter(grid, strands.flatMap((s) => s.list)) < TOO_NEAR;
}
