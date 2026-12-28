// Letterforms as data, for pictures whose lettering has to be the same on every machine and
// exact at any size. A letter is a few strokes in a box one capital high. Their weight, and
// the width of the box, are settled as it is drawn, so a heavier or a wider letter is drawn
// afresh and never swollen or pulled: stems keep their thickness and corners their angle.
//
// Nothing here needs three.js, and nothing touches the document until a letter is drawn.
//
//   letter(ctx, text, options)     draws on a canvas, gives back the width
//   measure(text, options)         the width alone
//   strokesOf(text, options)       the strokes' middle lines, cap height 1, y up
//   outlinesOf(text, options)      the finished edges as closed polygons, the same way up
//
// Faces: `wide` (display capitals; its lower case letters are alternates of the same height),
// `tight` (condensed capitals for warnings, with bridges if `stencil` is set), `block` (nearly
// solid, for huge figures) and `tiny` (for text a few pixels high). The other three draw a
// lower case letter as its capital.
import { said } from '../says.js';

// ---- strokes into outlines ----

const cross = (ax, ay, bx, by) => ax * by - ay * bx;

// Where the line through p along d meets the line through q along e, or null if they are as
// good as parallel.
function meet(p, d, q, e) {
  const over = cross(d[0], d[1], e[0], e[1]);
  if (Math.abs(over) < 1e-6) return null;
  const t = cross(q[0] - p[0], q[1] - p[1], e[0], e[1]) / over;
  return [p[0] + d[0] * t, p[1] + d[1] * t];
}

// Half a stroke's thickness, for one that runs along `d`: `w` is the thickness of an upright
// and `h` of a level one, and a slanting one lies between.
const halfOf = (d, w, h) => Math.hypot((w / 2) * d[1], (h / 2) * d[0]);

// How a stroke's end may be cut, beside straight across: along a slope, trimmed back so that
// it reaches no further than the point ('/' and '\\'), along the same slope with its middle
// on the point ('//'), or level or plumb through the point ('-' and '|').
const CUTS = {
  '/': { along: [1, 1], trims: true },
  '\\': { along: [1, -1], trims: true },
  '//': { along: [1, 1], trims: false },
  '\\\\': { along: [1, -1], trims: false },
  '-': { along: [1, 0], trims: false },
  '|': { along: [0, 1], trims: false },
};

// A right-angled corner cut at 45 degrees keeps its thickness when the leg of the cut is this
// share of the thickness shorter inside than out.
const EVEN = 2 - Math.SQRT2;

// A stroke's edge as closed polygons: one for an open stroke, two (the inner one the other
// way round) for a closed one. A point is [x, y, cut], `cut` the leg of the corner's chamfer
// along its outer edge.
function edgesOf({ points, closed, ends = [] }, w, h) {
  const n = points.length;
  const sides = closed ? n : n - 1;
  const along = [];
  for (let i = 0; i < sides; i++) {
    const [a, b] = [points[i], points[(i + 1) % n]];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    along.push([(b[0] - a[0]) / l, (b[1] - a[1]) / l]);
  }
  const edge = (side) => {
    const line = (i) => {
      const d = along[i];
      const r = halfOf(d, w, h) * side;
      return [points[i][0] - d[1] * r, points[i][1] + d[0] * r];
    };
    const out = [];
    const end = (i, at, cut, outward) => {
      const p = line(i);
      const d = along[i];
      const across = [-d[1], d[0]];
      const how = CUTS[cut];
      if (!how) return meet(p, d, at, across);
      const hit = meet(p, d, at, how.along);
      if (!how.trims) return hit;
      // Both edges are drawn back by as much as the longer one overshot.
      const reach = Math.abs((hit[0] - at[0]) * d[0] + (hit[1] - at[1]) * d[1]);
      return [hit[0] - d[0] * reach * outward, hit[1] - d[1] * reach * outward];
    };
    for (let i = 0; i < n; i++) {
      if (!closed && i === 0) out.push(end(0, points[0], ends[0], -1));
      else if (!closed && i === n - 1) out.push(end(n - 2, points[n - 1], ends[1], 1));
      else {
        const before = along[(i - 1 + sides) % sides];
        const after = along[i];
        const corner = meet(line((i - 1 + sides) % sides), before, line(i), after) ?? line(i);
        const turn = cross(before[0], before[1], after[0], after[1]);
        const outer = turn * side < 0;
        const cut = points[i][2] ?? 0;
        const thick = halfOf(before, w, h) + halfOf(after, w, h);
        const leg = outer ? cut : (points[i][3] ?? Math.max(0, cut - EVEN * thick));
        if (leg > 1e-4) {
          out.push([corner[0] - before[0] * leg, corner[1] - before[1] * leg]);
          out.push([corner[0] + after[0] * leg, corner[1] + after[1] * leg]);
        } else out.push(corner);
      }
    }
    return out;
  };
  const [left, right] = [edge(1), edge(-1)];
  return closed ? [left, right.reverse()] : [[...left, ...right.reverse()]];
}

function windsRound(contours, x, y) {
  let turns = 0;
  for (const points of contours) {
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const [ax, ay] = points[j];
      const [bx, by] = points[i];
      if (ay <= y !== by <= y) {
        const side = cross(bx - ax, by - ay, x - ax, y - ay);
        if (by > ay && side > 0) turns++;
        else if (by <= ay && side < 0) turns--;
      }
    }
  }
  return turns !== 0;
}

// Many overlapping shapes as one, with `without` taken away: every edge is cut where another
// crosses it, and the pieces with ink on one side only are kept and joined up. So an outline
// shows no seams, and a fill has none to leak light through.
const NEAR = 1e-5;
const SAME = 1e-4;
const SIDE = 2e-4;
export function merge(shapes, without = []) {
  const inked = (x, y) => shapes.some((s) => windsRound(s, x, y)) && !without.some((s) => windsRound(s, x, y));
  const edges = [];
  for (const shape of [...shapes, ...without]) {
    for (const points of shape) {
      points.forEach((a, i) => {
        const b = points[(i + 1) % points.length];
        if (Math.hypot(b[0] - a[0], b[1] - a[1]) > NEAR) edges.push([a, b]);
      });
    }
  }
  // Corners reached by different sums differ in their last figures, so a corner is known by
  // the number of the first one found within SAME of it.
  const corners = [];
  const spot = ([x, y]) => {
    const i = corners.findIndex((p) => Math.abs(p[0] - x) < SAME && Math.abs(p[1] - y) < SAME);
    return i < 0 ? corners.push([x, y]) - 1 : i;
  };
  const from = new Map();
  const had = new Set();
  for (const [a, b] of edges) {
    const d = [b[0] - a[0], b[1] - a[1]];
    const l = Math.hypot(d[0], d[1]);
    const stops = [0, 1];
    for (const [p, q] of edges) {
      const e = [q[0] - p[0], q[1] - p[1]];
      const over = cross(d[0], d[1], e[0], e[1]);
      if (Math.abs(over) > 1e-9) {
        const t = cross(p[0] - a[0], p[1] - a[1], e[0], e[1]) / over;
        const u = cross(p[0] - a[0], p[1] - a[1], d[0], d[1]) / over;
        if (t > 0 && t < 1 && u > -1e-6 && u < 1 + 1e-6) stops.push(t);
      } else if (Math.abs(cross(d[0], d[1], p[0] - a[0], p[1] - a[1])) / l < NEAR) {
        for (const r of [p, q]) {
          const t = ((r[0] - a[0]) * d[0] + (r[1] - a[1]) * d[1]) / (l * l);
          if (t > 0 && t < 1) stops.push(t);
        }
      }
    }
    stops.sort((s, t) => s - t);
    for (let i = 1; i < stops.length; i++) {
      if ((stops[i] - stops[i - 1]) * l < NEAR) continue;
      const mid = (stops[i] + stops[i - 1]) / 2;
      const [x, y] = [a[0] + d[0] * mid, a[1] + d[1] * mid];
      const [nx, ny] = [(-d[1] / l) * SIDE, (d[0] / l) * SIDE];
      const left = inked(x + nx, y + ny);
      if (left === inked(x - nx, y - ny)) continue;
      const ends = [stops[i - 1], stops[i]].map((t) => [a[0] + d[0] * t, a[1] + d[1] * t]);
      if (!left) ends.reverse();
      const start = spot(ends[0]);
      const name = `${start}>${spot(ends[1])}`;
      if (start === spot(ends[1]) || had.has(name)) continue;
      had.add(name);
      if (!from.has(start)) from.set(start, []);
      from.get(start).push(ends);
    }
  }
  const out = [];
  for (const starts of from.values()) {
    while (starts.length) {
      const first = starts.pop();
      const loop = [first[0]];
      let [was, at] = first;
      while (spot(at) !== spot(loop[0])) {
        const next = from.get(spot(at));
        if (!next?.length) break;
        // Where two corners touch, the sharpest turn to the left keeps each loop its own.
        let best = 0;
        let bestTurn = -Infinity;
        next.forEach(([p, q], i) => {
          const a = [at[0] - was[0], at[1] - was[1]];
          const b = [q[0] - p[0], q[1] - p[1]];
          const turn = Math.atan2(cross(a[0], a[1], b[0], b[1]), a[0] * b[0] + a[1] * b[1]);
          if (turn > bestTurn) [best, bestTurn] = [i, turn];
        });
        const [step] = next.splice(best, 1);
        loop.push(at);
        [was, at] = step;
      }
      const plain = loop.filter((p, i) => {
        const a = loop[(i - 1 + loop.length) % loop.length];
        const b = loop[(i + 1) % loop.length];
        return Math.abs(cross(p[0] - a[0], p[1] - a[1], b[0] - p[0], b[1] - p[1])) > 1e-7;
      });
      if (plain.length > 2) out.push(plain);
    }
  }
  return out;
}

// ---- the letters ----
//
// Each is `[width, build]`: its width in cap heights at the face's own weight (or a function
// of the stroke's thickness), and what draws it, handed the box:
//   W       the box's width (its height is 1)
//   w, h    the thickness of an upright and of a level stroke
//   L, R    the middles of an upright at the left and at the right edge
//   B, T    the middles of a level stroke at the foot and at the head
//   M, X    the middle's height, and half the width
//   c, k    the leg of a large and of a small corner cut
//   g       the width of a slit
//   slant   a straight slanting stroke cut level at both ends; each end is [x, y, side], `side`
//           saying whether x is its left edge (-1), its middle (0) or its right edge (1)
// and giving back strokes, made with `s` (open) and `ring` (closed).
const s = (points, start, end) => ({ points, closed: false, ends: [start, end] });
const ring = (points) => ({ points, closed: true });
// A slanting stroke carried on straight down to the foot.
const elbow = ({ points: [top, turn] }) => s([top, turn, [turn[0], 0]], '-');
const solid = (points) => ({ points, solid: true });
const hole = (points) => ({ points, hole: true });
const box = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

const POINTS = {
  ' ': [0.4, () => []],
  '.': [({ w }) => w * 1.1, ({ W, X, w }) => [s([[X, 0], [X, W]])]],
  ',': [({ w }) => w * 1.1, ({ W, w }) => [solid([[0, W], [0, 0], [W * 0.1, -w * 0.9], [W * 0.6, -w * 0.9], [W, 0], [W, W]])]],
  ':': [({ w }) => w * 1.1, ({ W, X }) => [s([[X, 0.12], [X, 0.12 + W]]), s([[X, 0.76 - W], [X, 0.76]])]],
  ';': [({ w }) => w * 1.1, ({ W, X, w }) => [solid([[0, 0.12 + W], [0, 0.12], [W * 0.1, 0.12 - w * 0.9], [W * 0.6, 0.12 - w * 0.9], [W, 0.12], [W, 0.12 + W]]), s([[X, 0.76 - W], [X, 0.76]])]],
  '-': [0.42, ({ W, M }) => [s([[0, M], [W, M]])]],
  '_': [0.6, ({ W, B }) => [s([[0, B], [W, B]])]],
  '=': [0.5, ({ W, M, h }) => [s([[0, M + h], [W, M + h]]), s([[0, M - h], [W, M - h]])]],
  '+': [0.56, ({ W, X, M, w }) => [s([[0, M], [W, M]]), s([[X, M - W / 2], [X, M + W / 2]])]],
  '/': [0.56, ({ W, slant }) => [slant([0, 0, -1], [W, 1, 1])]],
  '\\': [0.56, ({ W, slant }) => [slant([0, 1, -1], [W, 0, 1])]],
  '(': [({ w }) => w * 1.7, ({ W, L, T, B, w }) => [s([[W, T], [L, T, w], [L, B, w], [W, B]])]],
  ')': [({ w }) => w * 1.7, ({ R, T, B, w }) => [s([[0, T], [R, T, w], [R, B, w], [0, B]])]],
  '[': [({ w }) => w * 1.9, ({ W, L, T, B }) => [s([[W, T], [L, T], [L, B], [W, B]])]],
  ']': [({ w }) => w * 1.9, ({ R, T, B }) => [s([[0, T], [R, T], [R, B], [0, B]])]],
  '<': [0.5, ({ W, M, slant }) => [slant([W, M + W * 0.8, 1], [0, M, -1]), slant([0, M, -1], [W, M - W * 0.8, 1])]],
  '>': [0.5, ({ W, M, slant }) => [slant([0, M + W * 0.8, -1], [W, M, 1]), slant([W, M, 1], [0, M - W * 0.8, -1])]],
  '%': [({ W }) => W * 1.25, ({ W, w, h, slant }) => {
    const [x, y] = [W * 0.36, 0.42];
    const [a, b] = [w * 0.36, h * 0.36];
    const o = (dx, dy) => [solid(box(dx, dy, dx + x, dy + y)), hole(box(dx + a * 1.7, dy + b * 1.7, dx + x - a * 1.7, dy + y - b * 1.7))];
    const off = 0.04;
    const clear = [hole(box(-1, 0.58 - off, x + off, 2)), hole(box(W - x - off, -1, W + 1, y + off))];
    return [{ group: [slant([W * 0.16, 0, -1], [W * 0.84, 1, 1]), ...clear] }, ...[[0, 0.58], [W - x, 0]].map(([dx, dy]) => ({ group: o(dx, dy) }))];
  }],
  '#': [({ W }) => W * 1.1, ({ W, M, w }) => [s([[0, M + 0.17], [W, M + 0.17]]), s([[0, M - 0.17], [W, M - 0.17]]), s([[W * 0.3, 0.02], [W * 0.3, 0.98]]), s([[W * 0.7, 0.02], [W * 0.7, 0.98]])]],
  '&': [({ W }) => W * 1.08, ({ W, L, R, B, T, M, w, k, slant }) => [s([[W * 0.8, T], [L, T, k], [L, M, k], [W, M]]), s([[L, M], [L, B, k], [W - w * 0.95, B, k], [W - w * 0.95, M]])]],
  '!': [({ w }) => w * 1.1, ({ W, X, w }) => [s([[X, 0], [X, W]]), s([[X, W + Math.min(0.12, w * 0.7)], [X, 1]])]],
  '?': [({ W }) => W * 0.92, ({ W, R, T, M, X, w, c, k }) => [s([[0, T], [R, T, c], [R, M, k], [X, M, k], [X, w + Math.min(0.09, w * 0.6)]]), s([[X, 0], [X, w]])]],
  "'": [({ w }) => w * 0.9, ({ X }) => [s([[X, 0.68], [X, 1]])]],
  '"': [({ w }) => w * 2.4, ({ W, w }) => [s([[w * 0.45, 0.68], [w * 0.45, 1]]), s([[W - w * 0.45, 0.68], [W - w * 0.45, 1]])]],
  '*': [0.5, ({ W, X, w, slant }) => {
    const y = 1 - W / 2;
    return [s([[X, 1 - W], [X, 1]]), slant([0, y - W * 0.3, -1], [W, y + W * 0.3, 1]), slant([0, y + W * 0.3, -1], [W, y - W * 0.3, 1])];
  }],
  '°': [({ w }) => w * 2.1, ({ W, w }) => {
    const r = w * 0.32;
    return [{ group: [solid(box(0, 1 - W, W, 1)), hole(box(r * 1.9, 1 - W + r * 1.9, W - r * 1.9, 1 - r * 1.9))] }];
  }],
};

// Plain upright capitals: the letters `tight`, `tiny` and `block` begin from.
const n = 1;
const PLAIN = {
  ...POINTS,
  A: [n, ({ L, R, T, h, c }) => [s([[L, 0], [L, T, c], [R, T, c], [R, 0]]), s([[L, 0.36], [R, 0.36]])]],
  B: [n, ({ L, R, B, T, M, c, k }) => [s([[L, 0], [L, 1]]), s([[L, T], [R, T, c], [R, M, k], [L, M]]), s([[L, M], [R, M, k], [R, B, c], [L, B]])]],
  C: [n, ({ L, R, B, T, c }) => [s([[R, 0.66], [R, T, c], [L, T, c], [L, B, c], [R, B, c], [R, 0.34]])]],
  D: [n, ({ L, R, B, T, c }) => [ring([[L, B], [L, T], [R, T, c * 1.15], [R, B, c * 1.15]])]],
  E: [n * 0.9, ({ W, L, B, T, M }) => [s([[W, T], [L, T], [L, B], [W, B]]), s([[L, M], [W * 0.88, M]])]],
  F: [n * 0.87, ({ W, L, T, M }) => [s([[W, T], [L, T], [L, 0]]), s([[L, M - 0.02], [W * 0.88, M - 0.02]])]],
  G: [n, ({ W, L, R, B, T, M, X, c, h }) => [s([[R, 0.7], [R, T, c], [L, T, c], [L, B, c], [R, B, c], [R, M - 0.04 - h / 2], [R, M - 0.04], [X, M - 0.04]])]],
  H: [n, ({ L, R, M }) => [s([[L, 0], [L, 1]]), s([[R, 0], [R, 1]]), s([[L, M], [R, M]])]],
  I: [({ w }) => w, ({ X }) => [s([[X, 0], [X, 1]])]],
  J: [n * 0.92, ({ L, R, B, c }) => [s([[R, 1], [R, B, c], [L, B, c], [L, 0.32]])]],
  K: [n * 1.06, ({ W, L, slant }) => {
    // The arm runs into the stem, and the leg begins on the arm's middle line, where its
    // square end is hidden.
    const [from, to] = slant([W, 1, 1], [L, 0.3, 0]).points;
    const at = [from[0] + (to[0] - from[0]) * 0.6, from[1] + (to[1] - from[1]) * 0.6];
    return [s([[L, 0], [L, 1]]), s([from, to], '-', '|'), s([at, slant([at[0], at[1], 0], [W, 0, 1]).points[1]], undefined, '-')];
  }],
  L: [n * 0.86, ({ W, L, B }) => [s([[L, 1], [L, B], [W, B]])]],
  M: [n * 1.3, ({ W, L, R, X, w, slant }) => [s([[L, 0], [L, 1]]), s([[R, 0], [R, 1]]), slant([0, 1, -1], [X, 0.22, 0]), slant([W, 1, 1], [X, 0.22, 0])]],
  N: [n * 1.04, ({ W, L, R, slant }) => [s([[L, 0], [L, 1]]), s([[R, 0], [R, 1]]), slant([0, 1, -1], [W, 0, 1])]],
  O: [n, ({ L, R, B, T, c }) => [ring([[L, B, c], [L, T, c], [R, T, c], [R, B, c]])]],
  P: [n, ({ L, R, T, M, c }) => [s([[L, 0], [L, T], [R, T, c], [R, M - 0.06, c], [L, M - 0.06]])]],
  Q: [n, ({ W, L, R, B, T, w, c }) => [ring([[L, B, c], [L, T, c], [R, T, c], [R, B, c]]), solid([[W - w * 0.85, 0], [W, 0], [W - w * 1.25, w * 1.25], [W - w * 2.1, w * 1.25]])]],
  R: [n, ({ W, L, R, T, M, X, c, slant }) => [s([[L, 0], [L, T], [R, T, c], [R, M - 0.03, c], [L, M - 0.03]]), slant([X * 0.86, M - 0.03, -1], [W, 0, 1])]],
  S: [n, ({ L, R, B, T, M, c }) => [s([[R, 0.7], [R, T, c], [L, T, c], [L, M, c], [R, M, c], [R, B, c], [L, B, c], [L, 0.3]])]],
  T: [n * 0.94, ({ W, X, T }) => [s([[0, T], [W, T]]), s([[X, 0], [X, T]])]],
  U: [n, ({ L, R, B, c }) => [s([[L, 1], [L, B, c], [R, B, c], [R, 1]])]],
  V: [n * 1.06, ({ W, X, w, slant }) => [slant([0, 1, -1], [X, 0, 0]), slant([W, 1, 1], [X, 0, 0])]],
  W: [n * 1.5, ({ W, X, w, slant }) => [slant([0, 1, -1], [W * 0.27, 0, 0]), slant([X, 1, 0], [W * 0.27, 0, 0]), slant([X, 1, 0], [W * 0.73, 0, 0]), slant([W, 1, 1], [W * 0.73, 0, 0])]],
  X: [n * 1.06, ({ W, slant }) => [slant([0, 1, -1], [W, 0, 1]), slant([W, 1, 1], [0, 0, -1])]],
  Y: [n * 1.06, ({ W, X, w, slant }) => [elbow(slant([0, 1, -1], [X, 0.42, 0])), elbow(slant([W, 1, 1], [X, 0.42, 0]))]],
  Z: [n * 0.96, ({ W, B, T, slant }) => [s([[0, T], [W, T]]), s([[0, B], [W, B]]), slant([W, 1, 1], [0, 0, -1])]],
  0: [n, ({ L, R, B, T, c }) => [ring([[L, B, c], [L, T, c], [R, T, c], [R, B, c]])]],
  1: [n * 0.62, ({ W, R, w, h }) => [s([[R, 0], [R, 1]]), solid([[W, 1], [W - w, 1], [0, 1 - (W - w) * 0.8], [0, 1 - (W - w) * 0.8 - h * 1.15], [W - w, 1 - h * 1.25]])]],
  2: [n, ({ W, L, R, B, T, c, slant }) => [s([[L, 0.68], [L, T, c], [R, T, c], [R, 0.58], slant([R, 0.58, 0], [0, 0, -1]).points[1]], undefined, '-'), s([[0, B], [W, B]])]],
  3: [n, ({ L, R, B, T, M, X, c, k }) => [s([[L, 0.72], [L, T, c], [R, T, c], [R, M, k], [X * 0.7, M]]), s([[X * 0.7, M], [R, M, k], [R, B, c], [L, B, c], [L, 0.28]])]],
  4: [n * 1.04, ({ W, R, w, h, slant }) => [s([[R - w * 0.55, 0], [R - w * 0.55, 1]]), s([[0, 0.2 + h / 2], [W, 0.2 + h / 2]]), slant([W - w * 0.55, 1, 1], [0, 0.2, -1])]],
  5: [n, ({ W, L, R, B, T, M, c, h }) => [s([[W * 0.96, T], [L, T], [L, M + 0.06], [R, M + 0.06, c], [R, B, c], [L, B, c], [L, 0.28]])]],
  6: [n, ({ L, R, B, T, M, c }) => [s([[R, 0.74], [R, T, c], [L, T, c], [L, 0.5]]), ring([[L, B, c], [L, M + 0.06], [R, M + 0.06, c], [R, B, c]])]],
  7: [n * 0.94, ({ W, L, T, slant }) => [s([[0, T], [W, T]]), slant([W, 1, 1], [W * 0.16, 0, -1])]],
  8: [n, ({ L, R, B, T, M, c, k }) => [ring([[L, M, k], [L, T, c], [R, T, c], [R, M, k]]), ring([[L, B, c], [L, M, k], [R, M, k], [R, B, c]])]],
  9: [n, ({ L, R, B, T, M, c }) => [s([[L, 0.26], [L, B, c], [R, B, c], [R, 0.5]]), ring([[L, M - 0.06, c], [L, T, c], [R, T, c], [R, M - 0.06]])]],
};

// The bridges of a stencil: where a letter's strokes are cut through so its counters would not
// fall out of the plate. `up` are x places (shares of the width) cut from `from` to `to` in
// height; `level` are heights cut across.
const upright = (x, from = -0.2, to = 1.2) => ({ W, bridge }) => hole(box(W * x - bridge / 2, from, W * x + bridge / 2, to));
const BRIDGES = {
  A: [upright(0.5, 0.6)],
  B: [({ w, bridge }) => hole(box(w, -0.2, w + bridge, 1.2))],
  D: [({ w, bridge }) => hole(box(w, -0.2, w + bridge, 1.2))],
  O: [upright(0.5)], Q: [upright(0.5, 0.5)], 0: [upright(0.5)],
  P: [({ w, bridge }) => hole(box(w, -0.2, w + bridge, 1.2))],
  R: [({ w, bridge }) => hole(box(w, -0.2, w + bridge, 1.2))],
  C: [upright(0.5)], G: [upright(0.44)], S: [upright(0.5, 0.75), upright(0.5, -0.2, 0.25)], U: [upright(0.5)], J: [upright(0.48, -0.2, 0.4)],
  E: [({ w, bridge }) => hole(box(w, -0.2, w + bridge, 1.2))],
  F: [({ w, bridge }) => hole(box(w, -0.2, w + bridge, 1.2))],
  H: [({ w, bridge }) => hole(box(w, -0.2, w + bridge, 1.2))],
  2: [upright(0.5, 0.7)], 3: [upright(0.5, 0.75), upright(0.5, -0.2, 0.25)],
  5: [upright(0.5, -0.2, 0.25)], 6: [upright(0.5, 0.75), upright(0.5, -0.2, 0.25)], 8: [upright(0.5, 0.75), upright(0.5, -0.2, 0.25)], 9: [upright(0.5, 0.75), upright(0.5, -0.2, 0.25)],
};

// The display face. Everything runs level, upright or at 45 degrees, and the large cuts all
// lean one way, forwards: the top left and bottom right of a bowl, the ends of the bars, and
// the slit through the middle bar where it would join the stem.
const bar = ({ L, w, h, g }, y, to, end) => {
  const x = w + h / 2;
  return [s([[L, y], [x, y]], undefined, '//'), s([[x + g * 1.4, y], [to, y]], '//', end)];
};
const WIDE = {
  ...POINTS,
  A: [1.5, (o) => [s([[o.L, 0], [o.L, o.T, o.c], [o.R, o.T, o.k], [o.R, 0]]), ...bar(o, 0.36, o.R)]],
  B: [1.5, (o) => {
    const { W, L, R, B, T, M, w, c, k } = o;
    const r = R - 0.09;
    return [s([[r, M], [r, T, k], [L, T], [L, B], [R, B, c], [R, M, k], [r - w, M]]), ...bar(o, M, r)];
  }],
  C: [1.45, ({ W, L, B, T, c, k }) => [s([[W, T], [L, T, c], [L, B, k], [W, B]], '/', '/')]],
  D: [1.5, ({ L, R, B, T, c }) => [ring([[L, B], [L, T], [R, T, c], [R, B, c]])]],
  E: [1.36, (o) => [s([[o.W, o.T], [o.L, o.T, o.c], [o.L, o.B, o.k], [o.W, o.B]], '/', '/'), ...bar(o, o.M, o.W - o.h, '/')]],
  F: [1.32, (o) => [s([[o.W, o.T], [o.L, o.T, o.c], [o.L, 0]], '/'), ...bar(o, o.M - 0.03, o.W - o.h, '/')]],
  G: [1.5, ({ W, L, R, B, T, M, X, c, k }) => [s([[W, T], [L, T, c], [L, B, k], [R, B, c], [R, M], [X, M]], '/', '/')]],
  H: [1.5, (o) => [s([[o.L, 0], [o.L, 1]]), s([[o.R, 0], [o.R, 1]]), ...bar(o, o.M, o.R)]],
  I: [({ w }) => w, ({ X }) => [s([[X, 0], [X, 1]])]],
  J: [1.3, ({ L, R, B, c, k }) => [s([[R, 1], [R, B, c], [L, B, k], [L, 0.36]])]],
  K: [1.44, ({ W, L, w, h, g, M, slant }) => {
    const hub = W - 0.59 - w * 1.32;
    return [s([[L, 0], [L, 1]]), s([[w + g * 1.2, M], [hub + w * 0.7, M]]), slant([W, 1, 1], [hub, M - h / 2, -1]), slant([hub, M + h / 2, -1], [W, 0, 1])];
  }],
  L: [1.3, ({ W, L, B, k }) => [s([[L, 1], [L, B, k], [W, B]], undefined, '/')]],
  M: [1.84, ({ L, R, X, T, h, g, c, k }) => [s([[L, 0], [L, T, c], [R, T, k], [R, 0]]), s([[X, 0], [X, 1 - h - g * 1.2]])]],
  N: [1.56, ({ L, R, B, T, X }) => [s([[L, 0], [L, T], [X - (T - B) / 2, T], [X + (T - B) / 2, B], [R, B], [R, 1]])]],
  O: [1.55, ({ L, R, B, T, c, k }) => [ring([[L, B, k], [L, T, c], [R, T, k], [R, B, c]])]],
  P: [1.46, (o) => [s([[o.L, 0], [o.L, o.T], [o.R, o.T, o.k], [o.R, 0.4, o.c], [o.w + o.h / 2 + o.g * 1.4, 0.4]], undefined, '//'), s([[o.L, 0.4], [o.w + o.h / 2, 0.4]], undefined, '//')]],
  Q: [1.55, ({ W, L, R, B, T, c, k, g }) => {
    const leg = c * 1.15;
    return [ring([[L, B, k], [L, T, c], [R, T, k], [R, B, leg + g * 1.8]]), { group: [s([[W - leg, B], [R, B], [R, leg]]), hole([[W - leg - 1, -1], [W + 1, leg + 1], [W - leg - 4, 4]])] }];
  }],
  R: [1.5, (o) => [s([[o.L, 0], [o.L, o.T], [o.R, o.T, o.k], [o.R, 0.4, o.k], [o.w + o.h / 2 + o.g * 1.4, 0.4]], undefined, '//'), s([[o.L, 0.4], [o.w + o.h / 2, 0.4]], undefined, '//'), o.slant([o.W - 0.4 - o.w * 1.4, 0.4, -1], [o.W, 0, 1])]],
  S: [1.46, ({ W, L, R, B, T, M, c, k }) => [s([[W, T], [L, T, c], [L, M, k], [R, M, k], [R, B, c], [0, B]], '/', '/')]],
  T: [1.42, ({ W, X, T, h }) => [s([[0, T], [W, T]], '/', '/'), s([[X, 0], [X, T]])]],
  U: [1.52, ({ L, R, B, c, k }) => [s([[L, 1], [L, B, k], [R, B, c], [R, 1]])]],
  V: [1.5, ({ W, X, w, slant }) => [slant([0, 1, -1], [X, 0, 0]), slant([W, 1, 1], [X, 0, 0])]],
  W: [1.84, ({ L, R, X, B, h, g, c, k }) => [s([[L, 1], [L, B, k], [R, B, c], [R, 1]]), s([[X, 1], [X, h + g * 1.2]])]],
  X: [1.4, ({ W, X, w, g, slant }) => {
    const across = (d) => [[X - 2, 0.5 - 2 + d], [X + 2, 0.5 + 2 + d]];
    const r = w * 0.7 + g * 1.4;
    const [a, b] = [across(r), across(-r)];
    return [{ group: [slant([0, 1, -1], [W, 0, 1]), hole([a[0], a[1], b[1], b[0]])] }, slant([W, 1, 1], [0, 0, -1])];
  }],
  Y: [1.4, ({ W, X, w, slant }) => [elbow(slant([0, 1, -1], [X, 0.4, 0])), elbow(slant([W, 1, 1], [X, 0.4, 0]))]],
  Z: [1.42, ({ W, B, T, slant }) => [s([[0, T], [W, T]], '/'), s([[0, B], [W, B]], undefined, '/'), slant([W, 1, 1], [0, 0, -1])]],
  0: [1.4, ({ L, R, B, T, c }) => [ring([[L, B, c], [L, T, c], [R, T, c], [R, B, c]])]],
  1: [0.62, ({ R, T }) => [s([[0, T], [R, T], [R, 0]], '/')]],
  2: [1.4, ({ W, L, R, B, T, M, c, k }) => [s([[0, T], [R, T, k], [R, M, c], [L, M, c], [L, B], [W, B]], '/', '/')]],
  3: [1.4, ({ W, L, R, B, T, M, c, k }) => [s([[0, T], [R, T, k], [R, B, c], [0, B]], '/', '/'), s([[W * 0.24, M], [R, M]], '/')]],
  4: [1.4, ({ W, L, R, w, k }) => [s([[L, 1], [L, 0.36, k], [W, 0.36]]), s([[R - w * 0.6, 0], [R - w * 0.6, 1]])]],
  5: [1.4, ({ W, L, R, B, T, M, c, k }) => [s([[W, T], [L, T], [L, M], [R, M, k], [R, B, c], [0, B]], '/', '/')]],
  6: [1.42, (o) => [s([[o.W, o.T], [o.L, o.T, o.c], [o.L, o.B, o.k], [o.R, o.B, o.c], [o.R, o.M, o.k], [o.w + o.h / 2 + o.g * 1.4, o.M]], '/', '//'), s([[o.L, o.M], [o.w + o.h / 2, o.M]], undefined, '//')]],
  7: [1.34, ({ L, R, T, M, X, c, k }) => [s([[0, T], [R, T, k], [R, 0.66], [R - 0.66, 0]], '/', '-')]],
  8: [1.46, (o) => [ring([[o.L, o.B, o.k], [o.L, o.T, o.c], [o.R, o.T, o.k], [o.R, o.B, o.c]]), ...bar(o, o.M, o.R)]],
  9: [1.42, ({ W, L, R, B, T, M, w, h, g, c, k }) => [s([[0, B], [R, B, c], [R, T, k], [L, T, c], [L, M, k], [W - w - h / 2 - g * 1.4, M]], '/', '//'), s([[W - w - h / 2, M], [R, M]], '//')]],
  // The alternates, typed as lower case.
  a: [1.46, (o) => [s([[0, o.T], [o.R, o.T, o.c], [o.R, 0]], '/'), s([[o.R, o.B], [o.L, o.B, o.k], [o.L, o.M, o.k], [o.R, o.M]])]],
  b: [1.48, (o) => [s([[o.L, 1], [o.L, o.B, o.k], [o.R, o.B, o.c], [o.R, 0.6, o.k], [o.w + o.h / 2 + o.g * 1.4, 0.6]], undefined, '//'), s([[o.L, 0.6], [o.w + o.h / 2, 0.6]], undefined, '//')]],
  d: [1.48, ({ L, R, B, W, w, h, g, c, k }) => [s([[R, 1], [R, B, c], [L, B, k], [L, 0.6, c], [W - w - h / 2 - g * 1.4, 0.6]], undefined, '//'), s([[W - w - h / 2, 0.6], [R, 0.6]], '//')]],
  e: [1.46, (o) => [s([[o.W, o.B], [o.L, o.B, o.k], [o.L, o.T, o.c], [o.R, o.T, o.k], [o.R, 0.46], [o.w + o.h / 2 + o.g * 1.4, 0.46]], '/', '//'), s([[o.L, 0.46], [o.w + o.h / 2, 0.46]], undefined, '//')]],
  h: [1.46, (o) => [s([[o.L, 0], [o.L, 1]]), s([[o.L, 0.58], [o.w + o.h / 2, 0.58]], undefined, '//'), s([[o.w + o.h / 2 + o.g * 1.4, 0.58], [o.R, 0.58, o.c], [o.R, 0]], '//')]],
  i: [({ w }) => w, ({ X, w, g }) => [s([[X, 0], [X, 1 - w * 0.85 - g * 1.2]]), s([[X, 1 - w * 0.85], [X, 1]])]],
  m: [1.84, ({ L, R, X, T, c }) => [s([[L, 0], [L, T, c], [R, T, c], [R, 0]]), s([[X, 0], [X, T]])]],
  n: [1.48, ({ L, R, T, c, k }) => [s([[L, 0], [L, T, k], [R, T, c], [R, 0]])]],
  r: [1.2, ({ W, L, T, c }) => [s([[L, 0], [L, T, c], [W, T]], undefined, '/')]],
  t: [1.24, ({ W, L, B, k, h }) => [s([[L, 1], [L, B, k], [W, B]], undefined, '/'), s([[L, 0.68], [W - h, 0.68]], undefined, '/')]],
  u: [1.48, ({ L, R, B, c, k, w, h, g }) => [s([[L, 1], [L, B, c], [R - w / 2 - g * 1.2, B]]), s([[R, 0], [R, 1]])]],
  y: [1.48, ({ L, R, B, M, c, k }) => [s([[L, 1], [L, 0.42, k], [R, 0.42]]), s([[R, 1], [R, B, c], [0, B]], undefined, '/')]],
};

// Nearly solid: a plate the size of the letter with slots cut in it. The slots are as wide as
// what the strokes leave between them. The letters with slanting strokes are cut out of the
// plate directly, since strokes this thick would only run together.
const plate = (o, cuts, { tl = o.c, tr = o.c, br = o.c, bl = o.c } = {}) => ({
  group: [solid([[bl, 0], [o.W - br, 0], [o.W, br], [o.W, 1 - tr], [o.W - tr, 1], [tl, 1], [0, 1 - tl], [0, bl]].filter((p, i, all) => Math.hypot(p[0] - all.at(i - 1)[0], p[1] - all.at(i - 1)[1]) > 1e-6)), ...cuts.map(hole)],
});
const slotOf = ({ slot }) => slot;
// Three storeys and two slots between them: where the slots lie.
const LOW = [0.265, 0.375];
const HIGH = [0.625, 0.735];
const SQUARE = { tl: 0, tr: 0, br: 0, bl: 0 };
// A notch in a letter's side, square cornered, `deep` in from x (below 0 from the right).
const dent = (x, y, deep) => [[x + deep, y], [x - deep, y + 2 * deep], [x - deep, y - 2 * deep]];
const BLOCK_PLATES = {
  C: (o) => [plate(o, [box(o.w, o.h, o.w + o.slot, 1 - o.h), box(o.w, 0.44, o.W + 1, 0.56)])],
  G: (o) => [plate(o, [box(o.w, o.h, o.w + o.slot, 1 - o.h), box(o.w, HIGH[0], o.W + 1, HIGH[1])])],
  J: (o) => [plate(o, [box(-1, 0.46, o.W - o.w, 2), box(o.W - o.w - o.slot, o.h, o.W - o.w, 1)], { tl: 0, tr: 0 })],
  Q: (o) => [plate(o, [box(o.w, o.h, o.w + o.slot, 1 - o.h), [[o.w + o.slot * 0.4, o.h + 0.02], [o.w + o.slot, o.h + 0.02 + o.slot * 0.6], [o.W + 0.2, o.h + 0.02 + o.slot * 0.6 - (o.w + 0.2)], [o.W + 0.2 - o.slot * 0.6, o.h + 0.02 - (o.w + 0.2)]]], { br: 0 })],
  S: (o) => [plate(o, [box(o.w, HIGH[0], o.W + 1, HIGH[1]), box(-1, LOW[0], o.W - o.w, LOW[1])])],
  2: (o) => [plate(o, [box(-1, HIGH[0], o.W - o.w, HIGH[1]), box(o.w, LOW[0], o.W + 1, LOW[1])], { bl: 0, br: 0 })],
  3: (o) => [plate(o, [box(-1, HIGH[0], o.W - o.w, HIGH[1]), box(-1, LOW[0], o.W - o.w, LOW[1])])],
  5: (o) => [plate(o, [box(o.w, HIGH[0], o.W + 1, HIGH[1]), box(-1, LOW[0], o.W - o.w, LOW[1])], { tl: 0, tr: 0 })],
  6: (o) => [plate(o, [box(o.w, HIGH[0], o.W + 1, HIGH[1]), box(o.w, LOW[0], o.W - o.w, LOW[1])])],
  8: (o) => [plate(o, [box(o.w, HIGH[0], o.W - o.w, HIGH[1]), box(o.w, LOW[0], o.W - o.w, LOW[1])])],
  9: (o) => [plate(o, [box(o.w, HIGH[0], o.W - o.w, HIGH[1]), box(-1, LOW[0], o.W - o.w, LOW[1])])],
  B: (o) => [plate(o, [box(o.w, HIGH[0], o.W - o.w, HIGH[1]), box(o.w, LOW[0], o.W - o.w, LOW[1]), dent(o.W, 0.5, -0.08)], { tl: 0, bl: 0 })],
  E: (o) => [plate(o, [box(o.w, HIGH[0], o.W + 1, HIGH[1]), box(o.w, LOW[0], o.W + 1, LOW[1])], SQUARE)],
  K: (o) => {
    const v = slotOf(o);
    return [plate(o, [[[o.w, 2], [o.w, 0.57], [o.w + v, 0.57 + v], [o.w + v, 2]], [[o.w, -1], [o.w, 0.43], [o.w + v, 0.43 - v], [o.w + v, -1]], dent(o.W, 0.5, -0.1)], SQUARE)];
  },
  M: (o) => {
    const v = slotOf(o) * 0.8;
    const f = (o.W - 2 * v) / 3;
    return [plate(o, [box(f, -1, f + v, 0.64), box(o.W - f - v, -1, o.W - f, 0.64), [[o.X - v * 2, 1 + v * 0.8], [o.X, 1 - v * 1.2], [o.X + v * 2, 1 + v * 0.8]]], { bl: 0, br: 0 })];
  },
  N: (o) => {
    const v = slotOf(o);
    return [plate(o, [[[o.w, -1], [o.w + v, -1], [o.w + v, 0.32 - v / 2], [o.w, 0.32 + v / 2]], [[o.w + v, 2], [o.w, 2], [o.w, 0.68 + v / 2], [o.w + v, 0.68 - v / 2]]], SQUARE)];
  },
  V: (o) => {
    const v = slotOf(o) / 2;
    return [plate(o, [[[o.X - v, 2], [o.X - v, 0.46], [o.X, 0.46 - v], [o.X + v, 0.46], [o.X + v, 2]]], { tl: 0, tr: 0, bl: o.W * 0.36, br: o.W * 0.36 })];
  },
  W: (o) => {
    const v = slotOf(o) * 0.8;
    const f = (o.W - 2 * v) / 3;
    return [plate(o, [box(f, 0.36, f + v, 2), box(o.W - f - v, 0.36, o.W - f, 2), [[o.X - v * 2, -v * 0.8], [o.X, v * 1.2], [o.X + v * 2, -v * 0.8]]], { tl: 0, tr: 0 })];
  },
  X: (o) => {
    const v = slotOf(o) / 2;
    const slot = [[o.X - v, 2], [o.X - v, 0.72], [o.X, 0.72 - v], [o.X + v, 0.72], [o.X + v, 2]];
    return [plate(o, [slot, slot.map(([x, y]) => [x, 1 - y]), dent(0, 0.5, 0.14), dent(o.W, 0.5, -0.14)], SQUARE)];
  },
  Y: (o) => {
    const v = slotOf(o);
    const e = (o.W - o.w * 1.12) / 2;
    return [plate(o, [box(o.X - v / 2, 0.62, o.X + v / 2, 1.1), [[-0.1, -0.1], [e, -0.1], [e, 0.26], [0, 0.26 + e], [-0.1, 0.26 + e]], [[o.W + 0.1, -0.1], [o.W - e, -0.1], [o.W - e, 0.26], [o.W, 0.26 + e], [o.W + 0.1, 0.26 + e]]], SQUARE)];
  },
  Z: (o) => [plate(o, [[[-0.1, 0.72], [o.W * 0.56, 0.72], [-0.1, 0.44]], [[o.W + 0.1, 0.28], [o.W * 0.44, 0.28], [o.W + 0.1, 0.56]]], SQUARE)],
  7: (o) => [plate(o, [[[-1, -1], [o.W * 0.18, -1], [o.W * 0.18, 0], [o.W * 0.53, 0.66], [-1, 0.66]], [[o.W + 1, -1], [o.W * 0.62, -1], [o.W * 0.62, 0], [o.W, 0.72], [o.W + 1, 0.72]]], { tl: 0, bl: 0, br: 0 })],
  R: (o) => [plate(o, [box(o.w, HIGH[0], o.W - o.w, HIGH[1]), box(o.w, -1, o.W - o.w, 0.35), dent(o.W, 0.44, -0.08)], { tl: 0, bl: 0, br: 0 })],
  4: (o) => [plate(o, [[[-0.1, -0.1], [o.W * 0.46, -0.1], [o.W * 0.46, 0.18], [-0.1, 0.18]], box(o.W * 0.46 - 0.1, 0.46, o.W * 0.46, 1.1), box(o.W * 0.9, -0.1, o.W + 0.1, 0.18), box(o.W * 0.9, 0.46, o.W + 0.1, 1.1)], SQUARE)],
  1: (o) => [s([[o.R, 0], [o.R, 1]]), solid([[o.W - o.w * 0.5, 1], [o.W - o.w, 1], [0, 0.82], [0, 0.56], [o.W - o.w * 0.5, 0.56]])],
};

// The faces. `weight` is an upright's thickness as a share of the cap height and `flat` a
// level stroke's as a share of that; `width` is what a letter's own width is multiplied by;
// `cut` the large and the small corner; `air` the space aimed at between two letters, `near`
// the least there may be, and `blank` a word space.
const FACES = {
  wide: { glyphs: WIDE, weight: 0.21, flat: 0.86, width: 1, cut: [0.3, 0.09], slit: 0.05, air: 0.2, near: 0.1, blank: 0.62, points: 1.2, middle: 0.5 },
  tight: { glyphs: PLAIN, weight: 0.155, flat: 0.94, width: 0.54, cut: [0.15, 0.125], slit: 0.05, air: 0.12, near: 0.06, blank: 0.3, points: 0.8, middle: 0.515, bridges: BRIDGES, bridge: 0.055 },
  block: { glyphs: PLAIN, plates: BLOCK_PLATES, weight: 0.375, flat: 0.74, width: 0.9, cut: [0.13, 0.05], slit: 0.05, air: 0.09, near: 0.045, blank: 0.4, points: 0.9, middle: 0.5 },
  tiny: { glyphs: PLAIN, weight: 0.14, flat: 1, width: 0.64, cut: [0.13, 0.12], slit: 0.05, air: 0.2, near: 0.1, blank: 0.5, points: 0.9, middle: 0.5 },
};
export const FACE_NAMES = Object.keys(FACES);

// Every character each face draws.
export const CHARACTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 .,:;-+/\\()[]<>%#&!?\'"*=_°';
export const ALTERNATES = 'abdehimnrtuy';

const faceOf = (name) => (Object.hasOwn(FACES, name) ? FACES[name] : FACES.wide);
function characterIn(glyphs, character) {
  if (Object.hasOwn(glyphs, character)) return character;
  const capital = character.toUpperCase();
  return Object.hasOwn(glyphs, capital) ? capital : ' ';
}

// The box a letter is built in, and its strokes.
function buildGlyph(face, character, { weight, stretch }) {
  // The marks between the letters stop growing before the letters do, or they clog.
  const w = Object.hasOwn(POINTS, character) ? Math.min(weight, 0.25) : weight;
  const h = w * face.flat;
  const [width, build] = face.glyphs[character];
  // A punctuation mark is as wide in each face as `points` says, a letter as `width`.
  const own = Object.hasOwn(POINTS, character) ? face.points : face.width;
  const usual = face.width * (face === FACES.wide ? 1.45 : 1);
  const W = typeof width === 'function' ? width({ w, W: usual * stretch }) : width * own * stretch + Math.max(0, w - face.weight) * 0.8;
  const [c, k] = face.cut;
  const box = { W, w, h, L: w / 2, R: W - w / 2, B: h / 2, T: 1 - h / 2, M: face.middle, X: W / 2, c, k, g: face.slit * Math.min(1.15, Math.max(0.5, w / face.weight)), bridge: face.bridge, slot: Math.max(0.05, face.width * stretch - 2 * w) };
  box.slant = (from, to) => {
    // The edge is given and the middle wanted, and how far apart they are depends on the
    // slope between the two middles: a few rounds settle it.
    let half = w / 2;
    let points;
    for (let i = 0; i < 12; i++) {
      points = [from, to].map(([x, y, side]) => [x - side * half, y]);
      const d = [points[1][0] - points[0][0], points[1][1] - points[0][1]];
      const l = Math.hypot(...d);
      half = halfOf([d[0] / l, d[1] / l], w, h) / Math.abs(d[1] / l);
    }
    return s(points, '-', '-');
  };
  return { box, W, parts: build(box) };
}

// A part's shape as it is drawn. Holes take from their own group, or, outside one, from the
// whole letter.
function shapesOf(parts, w, h) {
  const shapes = [];
  const holes = [];
  for (const part of parts) {
    if (part.group) {
      const inner = shapesOf(part.group, w, h);
      shapes.push(...(inner.holes.length ? [merge(inner.shapes, inner.holes)] : inner.shapes));
    } else if (part.hole) holes.push([part.points]);
    else if (part.solid) shapes.push([part.points]);
    else shapes.push(edgesOf(part, w, h));
  }
  return { shapes, holes };
}

// How far in from the letter's box its ink begins on either side, at so many heights, no
// deeper than DEEP: what the spacing goes by.
const HEIGHTS = 20;
const DEEP = 0.3;
function sidesOf(contours, W) {
  const left = [];
  const right = [];
  for (let i = 0; i < HEIGHTS; i++) {
    // From just inside the foot to just inside the head, where the points of the letters are.
    const y = 0.002 + (0.996 * i) / (HEIGHTS - 1);
    let [from, to] = [Infinity, -Infinity];
    for (const points of contours) {
      points.forEach((a, j) => {
        const b = points[(j + 1) % points.length];
        if (a[1] <= y === b[1] <= y) return;
        const x = a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]);
        from = Math.min(from, x);
        to = Math.max(to, x);
      });
    }
    left.push(Math.min(DEEP, from));
    right.push(Math.min(DEEP, W - to));
  }
  return { left, right };
}

// Letters are kept once made: a face at one weight and stretch is a few dozen shapes, and
// this many of them are held before the store is emptied.
const KEEPS = 4000;
const kept = new Map();
function glyphOf(name, face, character, options) {
  const { weight, stretch, stencil } = options;
  const key = `${name}|${character}|${weight.toFixed(4)}|${stretch.toFixed(4)}|${stencil ? 1 : 0}`;
  const had = kept.get(key);
  if (had) return had;
  const { box: room, W, parts } = buildGlyph(face, character, options);
  const drawn = face.plates && Object.hasOwn(face.plates, character) ? face.plates[character](room) : parts;
  const bridges = stencil && face.bridges && Object.hasOwn(face.bridges, character) ? face.bridges[character].map((cut) => cut(room)) : [];
  const { shapes, holes } = shapesOf([...drawn, ...bridges], room.w, room.h);
  const contours = merge(shapes, holes);
  const made = { W, contours, parts, ...sidesOf(contours, W) };
  if (kept.size > KEEPS) kept.clear();
  kept.set(key, made);
  return made;
}

const settle = ({ face: name = 'wide', weight, track = 0, stretch = 1, stencil = false } = {}) => {
  const face = faceOf(name);
  return { name, face, track, stretch, stencil, weight: weight ?? face.weight };
};

// Where each letter of `text` stands, cap height 1. Two letters are set so that the space
// between them is the same in area whatever their shapes, but never closer than `near`.
function layOut(given, options) {
  const text = said(given);
  const o = settle(options);
  const set = [];
  let x = 0;
  let last = null;
  for (const typed of String(text)) {
    const character = characterIn(o.face.glyphs, typed);
    if (character === ' ') {
      x += (o.face.blank + o.track) * (0.5 + 0.5 * o.stretch);
      last = null;
      continue;
    }
    const glyph = glyphOf(o.name, o.face, character, o);
    if (last) {
      let sum = 0;
      let least = Infinity;
      for (let i = 0; i < HEIGHTS; i++) {
        const between = last.right[i] + glyph.left[i];
        sum += Math.min(DEEP, between);
        least = Math.min(least, between);
      }
      x += Math.max(o.face.near - least, o.face.air - (sum / HEIGHTS) * 0.7) + o.track;
    }
    set.push({ x, glyph, character });
    x += glyph.W;
    last = glyph;
  }
  return { set, width: x, weight: o.weight };
}

// ---- what is called from outside ----
//
// Options: `size` is the cap height, in canvas pixels; `y` the baseline; `weight` a share of
// the cap height; `track` more space between letters, `lean` the slope to the right, both as
// shares of the cap height; `stretch` widens the letters and not their strokes; `align` is
// 'left', 'centre' or 'right' of `x`; `outline`, if above 0, draws only an edge that many
// pixels wide, inside the letter's own. The colour is the canvas's fill style.
export function letter(ctx, text, { x = 0, y = 0, size = 100, align = 'left', lean = 0, outline = 0, ...rest } = {}) {
  const { set, width } = layOut(text, rest);
  const from = x - (align === 'right' ? width : align === 'center' || align === 'centre' ? width / 2 : 0) * size;
  ctx.beginPath();
  for (const { x: at, glyph } of set) {
    for (const points of glyph.contours) {
      points.forEach(([px, py], i) => {
        const [cx, cy] = [from + (at + px + py * lean) * size, y - py * size];
        if (i) ctx.lineTo(cx, cy);
        else ctx.moveTo(cx, cy);
      });
      ctx.closePath();
    }
  }
  if (outline > 0) {
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = ctx.fillStyle;
    ctx.lineWidth = outline * 2;
    ctx.lineJoin = 'miter';
    ctx.miterLimit = 8;
    ctx.setLineDash([]);
    ctx.stroke();
    ctx.restore();
  } else ctx.fill();
  return width * size;
}

export const measure = (text, { size = 100, ...rest } = {}) => layOut(text, rest).width * size;

// A stroke's middle line with its corners cut, as plain points.
function middleOf({ points, closed }) {
  const out = [];
  points.forEach((p, i) => {
    const cut = p[2] ?? 0;
    const a = closed ? points.at(i - 1) : points[i - 1];
    const b = closed ? points[(i + 1) % points.length] : points[i + 1];
    if (!cut || !a || !b) return out.push([p[0], p[1]]);
    for (const q of [a, b]) {
      const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
      const leg = Math.min(l / 2, cut * 0.7);
      out.push([p[0] + ((q[0] - p[0]) / l) * leg, p[1] + ((q[1] - p[1]) / l) * leg]);
    }
  });
  return out;
}

// Only strokes: the few solid pieces (a comma, the flag of a 1) are given as closed lines.
export function strokesOf(text, { lean = 0, ...rest } = {}) {
  const { set, weight } = layOut(text, rest);
  const out = [];
  for (const { x, glyph } of set) {
    for (const part of glyph.parts.flatMap((p) => p.group ?? [p])) {
      if (part.hole) continue;
      const points = middleOf({ points: part.points, closed: part.closed || part.solid });
      out.push({ points: points.map(([px, py]) => [x + px + py * lean, py]), closed: Boolean(part.closed || part.solid), weight });
    }
  }
  return out;
}

// The letters' edges, one list of polygons a letter: `[{ x, width, character, contours }]`.
// Ink lies to the left of each polygon's way round, so a counter runs the other way.
export function outlinesOf(text, { lean = 0, ...rest } = {}) {
  return layOut(text, rest).set.map(({ x, glyph, character }) => ({
    x, width: glyph.W, character, contours: glyph.contours.map((points) => points.map(([px, py]) => [x + px + py * lean, py])),
  }));
}
