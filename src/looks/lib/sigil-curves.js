// The curves of the `sigil` shape's emblem, and the arithmetic on them: plain numbers, so
// they can be tested without a renderer. The emblem is drawn for its right side only and
// mirrored; every thorn is a run of cubic Béziers with a width along it and a stretch of
// the spectrum that drives how far out it stands.
//
// What makes the curves of this style right: a thorn leaves whatever it grows from along
// that thing's own direction, swells just past its root and then thins all the way to a
// needle; it bends one way and then the other; and long ones run in pairs, a thin one
// keeping beside a heavy one.

// How many points each curve is kept as, evenly spaced along its length.
export const SAMPLES = 64;
// How many Bézier steps each piece of a curve is measured with.
const FINE = 80;

// A thorn's own numbers:
//   points   Bézier points, 4 for the first piece and 3 for each after it: [x, y, z]. For a
//            thorn that grows from the core they are places in the emblem; for a barb, from
//            its root on its parent, x along the parent's direction and y to its left
//   on, at   a barb's parent and how far along it (0 to 1) it grows
//   wide     half its width at the widest, and `thick` its half thickness as a share of that
//   swell    how far along it is widest, `root` its width at the root as a share of that
//   point    how it thins: 1 evenly, more for a longer needle
//   band     the stretch of the spectrum it listens to, 0 bass to 1 treble
//   rest     how much of its length stands out when that is silent
//   twist    how far it turns about its own length, in radians
//   lift     how far its tip comes forward when it is loud
//   groove   how deep the line engraved down each of its faces is
//   cuffs    how far along what stands out of it each of its machined cuffs is clamped
const thorn = (name, band, points, more = {}) => ({
  name, band, points, on: null, at: 0, wide: 0.2, thick: 0.62, swell: 0.22, root: 0.55, point: 1.15, rest: 0.42, twist: 0.4, lift: 0.7, groove: 0, cuffs: [], ...more,
});

// The ways a barb leaves its parent, `side` 1 to its left and -1 to its right, `long` long.
const barb = (shape) => (long, side) => shape.map(([x, y, z = 0]) => [x * long, y * long * side, z * long]);
// Peels away and straightens; turns over into a hook that points back; or stands off sharply.
const flick = barb([[0, 0], [0.36, 0.02], [0.72, 0.14, 0.06], [1, 0.78, 0.16]]);
const hook = barb([[0, 0], [0.45, 0.02], [0.95, 0.1, 0.06], [0.98, 0.58, 0.1], [1.0, 0.92, 0.12], [0.74, 1.16, 0.1], [0.3, 1.16, 0.04]]);
const spur = barb([[0, 0], [0.3, 0], [0.52, 0.2, 0.04], [0.42, 0.95, 0.1]]);
// Or sweeps back the way its parent came, as the heel of a blade does.
const heel = barb([[0, 0], [-0.3, 0.06], [-0.68, 0.2, 0.04], [-1, 0.72, 0.1]]);

const grown = (name, on, at, band, points, more = {}) => thorn(name, band, points, {
  on, at, wide: 0.085, thick: 0.7, swell: 0.26, root: 0.12, point: 1.1, rest: 0.6, twist: 0.25, lift: 0.1, ...more,
});

// A heavy blade: pointed at both ends, laid round the core rather than stuck into it, and
// flat enough for its edges to be sharp.
const blade = (name, band, points, more = {}) => thorn(name, band, points, {
  thick: 0.42, swell: 0.3, root: 0.04, point: 1.1, groove: 1, cuffs: [0.2], ...more,
});

export const THORNS = [
  // The great blades: the bass, and the low middle. Each begins as a point beside the seam,
  // passes round the core's flank and sweeps out from there, over one and under the next.
  blade('wing', [0, 0.09], [[0.3, -1.95, -0.1], [1.5, -1.5, 0.1], [1.75, 0.65, 0.3], [4.1, 1.2, 0.35], [6.2, 1.7, 0.4], [7.3, 0.55, 0.2], [9.1, 1.15, 0.3]], { wide: 0.62, rest: 0.46, twist: 0.45, cuffs: [0.17] }),
  blade('horn', [0.05, 0.16], [[0.28, 1.65, -0.3], [1.5, 1.5, -0.2], [1.55, -0.75, 0], [3.7, -1.15, 0], [6.3, -1.65, 0], [8.3, 0.9, -0.2], [6.5, 4.1, 0.3]], { wide: 0.54, rest: 0.46, twist: -0.45, cuffs: [0.2] }),
  blade('scythe', [0.14, 0.27], [[0.5, 0.75, -0.45], [1.5, 0.1, -0.35], [1.3, -1.6, -0.1], [2.8, -2.2, 0], [4.7, -2.95, 0.1], [4.6, -4.7, 0], [2.35, -5.45, 0.3]], { wide: 0.44, twist: 0.4, cuffs: [0.32] }),
  blade('fang', [0.1, 0.2], [[0.26, -0.3, 0.2], [0.95, -1.0, 0.25], [1.5, -2.5, 0.3], [0.8, -3.7, 0.25], [0.42, -4.4, 0.1], [0.24, -5.2, 0], [0.42, -6.3, 0]], { wide: 0.32, twist: -0.35, cuffs: [0.3] }),
  blade('antler', [0.28, 0.42], [[0.55, -0.6, -0.5], [1.35, 0.3, -0.4], [0.95, 1.75, -0.2], [2.2, 2.55, 0], [3.7, 3.4, 0.1], [4.1, 4.7, 0], [3.0, 6.0, 0.2]], { wide: 0.38, twist: 0.4, cuffs: [0.33] }),
  blade('crown', [0.42, 0.55], [[0.22, 0.1, 0.1], [0.85, 0.9, 0.2], [0.25, 2.1, 0.3], [0.85, 3.1, 0.25], [1.5, 4.1, 0.1], [1.2, 5.1, 0], [0.5, 5.9, 0.1]], { wide: 0.25, twist: -0.3, cuffs: [0.32] }),
  // Down the middle, where both sides are one.
  thorn('sword', [0, 0.06], [[0, -0.9, 0.15], [0, -2.6, 0.35], [0, -4.4, 0.2], [0, -6.6, 0]], { wide: 0.24, rest: 0.55, twist: 0, groove: 1, root: 0.3, swell: 0.18, thick: 0.5, cuffs: [0.2] }),
  thorn('spire', [0.55, 0.7], [[0, 0.9, 0.15], [0, 2.2, 0.3], [0, 3.4, 0.15], [0, 5.0, 0]], { wide: 0.14, rest: 0.45, twist: 0, root: 0.4, cuffs: [0.18] }),
  // The thin ones that keep beside the heavy.
  thorn('wing rail', [0.34, 0.46], [[1.55, 0.9, -0.3], [2.6, 2.1, -0.1], [4.6, 2.35, 0], [6.0, 2.05, -0.1], [7.2, 1.8, -0.1], [7.7, 2.1, 0], [8.5, 2.75, 0.1]], { wide: 0.13, point: 1.3, root: 0.1 }),
  thorn('horn rail', [0.22, 0.34], [[1.5, -1.05, -0.35], [2.9, -2.0, -0.2], [5.8, -2.4, -0.2], [7.5, -0.5, -0.3], [8.5, 0.75, -0.4], [8.6, 2.2, -0.4], [8.05, 3.7, -0.3]], { wide: 0.14, point: 1.3, root: 0.1 }),
  thorn('scythe rail', [0.46, 0.58], [[1.05, -1.5, -0.3], [1.6, -2.6, -0.1], [3.4, -2.9, 0], [3.45, -3.9, 0], [3.45, -4.5, 0], [2.8, -4.8, 0], [2.0, -4.6, 0.1]], { wide: 0.11, point: 1.3, root: 0.1 }),
  thorn('antler rail', [0.6, 0.72], [[1.35, 1.45, -0.4], [2.2, 2.2, -0.2], [4.1, 2.4, -0.1], [4.6, 3.7, -0.1], [4.85, 4.4, -0.1], [4.7, 5.0, 0], [4.3, 5.7, 0]], { wide: 0.1, point: 1.3, root: 0.1 }),
  thorn('brow', [0.5, 0.62], [[1.3, 0.2, -0.45], [2.4, 0.1, -0.4], [3.9, 0.3, -0.4], [5.9, -0.15, -0.3]], { wide: 0.1, point: 1.4, swell: 0.3, root: 0.1 }),
  grown('wing heel', 'wing', 0.33, [0.2, 0.32], heel(1.5, 1), { wide: 0.2 }),
  grown('horn heel', 'horn', 0.31, [0.24, 0.36], heel(1.5, -1), { wide: 0.19 }),
  grown('scythe heel', 'scythe', 0.46, [0.32, 0.44], heel(1.2, 1), { wide: 0.15 }),
  grown('antler heel', 'antler', 0.48, [0.4, 0.5], heel(1.1, 1), { wide: 0.13 }),
  // The barbs, on the outer edge of each bend: the higher they listen, the smaller they are.
  grown('wing hook', 'wing', 0.36, [0.36, 0.48], flick(2.0, 1), { wide: 0.27 }),
  grown('wing flick', 'wing', 0.52, [0.5, 0.6], flick(1.9, 1), { wide: 0.19 }),
  grown('wing spur', 'wing', 0.46, [0.6, 0.7], hook(1.3, -1), { wide: 0.17 }),
  grown('wing tine', 'wing', 0.67, [0.72, 0.82], flick(1.5, -1), { wide: 0.13 }),
  grown('wing needle', 'wing', 0.78, [0.84, 0.94], flick(1.1, 1), { wide: 0.08 }),
  grown('horn hook', 'horn', 0.34, [0.4, 0.52], hook(1.7, -1), { wide: 0.23 }),
  grown('horn flick', 'horn', 0.48, [0.54, 0.64], flick(2.1, -1), { wide: 0.2 }),
  grown('horn spur', 'horn', 0.57, [0.62, 0.74], hook(1.25, 1), { wide: 0.16 }),
  grown('horn tine', 'horn', 0.68, [0.76, 0.86], flick(1.6, -1), { wide: 0.13 }),
  grown('horn needle', 'horn', 0.8, [0.86, 0.97], flick(1.0, 1), { wide: 0.08 }),
  grown('scythe hook', 'scythe', 0.36, [0.52, 0.62], flick(1.7, 1), { wide: 0.18 }),
  grown('scythe flick', 'scythe', 0.54, [0.6, 0.72], flick(1.7, 1), { wide: 0.15 }),
  grown('scythe tine', 'scythe', 0.68, [0.74, 0.84], flick(1.2, 1), { wide: 0.1 }),
  grown('scythe needle', 'scythe', 0.6, [0.84, 0.95], hook(0.8, -1), { wide: 0.09 }),
  grown('fang flick', 'fang', 0.42, [0.66, 0.78], flick(1.4, 1), { wide: 0.12 }),
  grown('fang needle', 'fang', 0.6, [0.8, 0.92], flick(0.9, 1), { wide: 0.07 }),
  grown('antler hook', 'antler', 0.4, [0.64, 0.74], flick(1.5, -1), { wide: 0.15 }),
  grown('antler flick', 'antler', 0.55, [0.72, 0.84], flick(1.4, -1), { wide: 0.12 }),
  grown('antler needle', 'antler', 0.66, [0.84, 0.96], hook(0.75, 1), { wide: 0.08 }),
  grown('crown flick', 'crown', 0.45, [0.78, 0.88], flick(1.2, -1), { wide: 0.1 }),
  grown('crown needle', 'crown', 0.62, [0.88, 1], flick(0.8, -1), { wide: 0.06 }),
  grown('spire barb', 'spire', 0.42, [0.8, 0.95], spur(0.75, -1), { wide: 0.075 }),
  grown('sword barb', 'sword', 0.36, [0.7, 0.85], spur(1.1, 1), { wide: 0.12 }),
  grown('sword needle', 'sword', 0.52, [0.8, 0.92], spur(0.7, 1), { wide: 0.075 }),
];

export const indexOf = (name) => THORNS.findIndex((each) => each.name === name);

// A barb's root is moved out from its parent's middle to this share of the way to its edge,
// on the side it leaves by, so that a wide blade does not hide it.
const OUTWARDS = 0.62;
for (const t of THORNS) {
  if (!t.on) continue;
  const parent = THORNS[indexOf(t.on)];
  const wide = parent.wide * Math.min((1 - t.at) / (1 - parent.swell), 1) ** parent.point;
  const side = Math.sign(t.points[t.points.length - 1][1]);
  t.points = t.points.map(([x, y, z]) => [x, y + side * wide * OUTWARDS, z]);
}

const lengthOf = (v) => Math.hypot(...v);

// A curve as SAMPLES points evenly spaced along it: each its `at`, the unit direction
// `along` it there, and `bend`, how fast it turns to the left in the emblem's plane, in
// radians a unit. With `length`, the whole curve's.
export function traced(points) {
  const fine = [];
  for (let k = 0; k + 3 < points.length; k += 3) {
    const [a, b, c, d] = points.slice(k, k + 4);
    for (let i = k ? 1 : 0; i <= FINE; i++) {
      const t = i / FINE;
      const m = 1 - t;
      fine.push([0, 1, 2].map((n) => m * m * m * (a[n] ?? 0) + 3 * m * m * t * (b[n] ?? 0) + 3 * m * t * t * (c[n] ?? 0) + t * t * t * (d[n] ?? 0)));
    }
  }
  const upTo = [0];
  for (let i = 1; i < fine.length; i++) upTo.push(upTo[i - 1] + lengthOf(fine[i].map((v, n) => v - fine[i - 1][n])));
  const length = upTo[upTo.length - 1];
  const samples = [];
  let i = 0;
  for (let k = 0; k < SAMPLES; k++) {
    const want = (k / (SAMPLES - 1)) * length;
    while (i < fine.length - 2 && upTo[i + 1] < want) i++;
    const t = (want - upTo[i]) / Math.max(upTo[i + 1] - upTo[i], 1e-9);
    samples.push({ at: fine[i].map((v, n) => v + (fine[i + 1][n] - v) * t) });
  }
  samples.forEach((s, k) => {
    const from = samples[Math.max(k - 1, 0)].at;
    const to = samples[Math.min(k + 1, SAMPLES - 1)].at;
    const way = to.map((v, n) => v - from[n]);
    const far = Math.max(lengthOf(way), 1e-9);
    s.along = way.map((v) => v / far);
  });
  const gap = length / (SAMPLES - 1);
  samples.forEach((s, k) => {
    const a = samples[Math.max(k - 1, 0)];
    const b = samples[Math.min(k + 1, SAMPLES - 1)];
    const turned = Math.atan2(a.along[0] * b.along[1] - a.along[1] * b.along[0], a.along[0] * b.along[0] + a.along[1] * b.along[1]);
    s.bend = turned / (gap * (Math.min(k + 1, SAMPLES - 1) - Math.max(k - 1, 0)));
  });
  return { samples, length };
}

const CURVES = THORNS.map((each) => traced(each.points));
export const curveOf = (i) => CURVES[i];

// The curves for a texture of numbers, SAMPLES texels across and two rows to a thorn: its
// points with their bend, and its directions with its length.
export function pathTexels() {
  const out = new Float32Array(SAMPLES * THORNS.length * 2 * 4);
  CURVES.forEach(({ samples, length }, i) => samples.forEach((s, k) => {
    out.set([...s.at, s.bend], (i * 2 * SAMPLES + k) * 4);
    out.set([...s.along, length], ((i * 2 + 1) * SAMPLES + k) * 4);
  }));
  return out;
}

// The rest of a thorn's numbers, KIND_TEXELS texels to a thorn, one thorn to a row.
export const KIND_TEXELS = 4;
export function kindTexels() {
  const out = new Float32Array(KIND_TEXELS * THORNS.length * 4);
  THORNS.forEach((t, i) => {
    // What is down the middle, or grows from what is, stays put when the halves part.
    const middle = (t.on ? THORNS[indexOf(t.on)] : t).points.every(([x]) => x === 0);
    out.set([
      t.wide, t.thick, t.swell, t.root,
      t.point, t.on ? indexOf(t.on) : -1, t.at, t.twist,
      t.rest, t.lift, t.groove, 0,
      CURVES[i].length, middle ? 1 : 0, (t.band[0] + t.band[1]) / 2, 0,
    ], i * KIND_TEXELS * 4);
  });
  return out;
}

// How much of thorn `i` stands out, 0 to 1 of its length, at `heard` (0 to 1).
export const outBy = (i, heard) => THORNS[i].rest + (1 - THORNS[i].rest) * Math.min(Math.max(heard, 0), 1);

// How far along its whole curve a thorn is at `s` of what stands out of it, when `out` of it
// does: drawn in, its root stays nearly where it was and the outer part gives up the most.
export const DRAWS = 1.5;
export const drawnTo = (s, out) => s - (1 - out) * s ** DRAWS;

// Where thorn `i`'s point is while its stretch is heard at `heard` (and its parent's at
// `parentHeard`), on the emblem's right side: [x, y, z].
export function tipOf(i, heard, parentHeard = 0) {
  const at = (k, share) => {
    const x = Math.min(Math.max(share, 0), 1) * (SAMPLES - 1);
    const a = Math.min(Math.floor(x), SAMPLES - 2);
    const { samples } = CURVES[k];
    const mixed = (key) => samples[a][key].map((v, n) => v + (samples[a + 1][key][n] - v) * (x - a));
    return { at: mixed('at'), along: mixed('along') };
  };
  const t = THORNS[i];
  const own = at(i, outBy(i, heard)).at;
  const raised = t.lift * heard;
  if (!t.on) return [own[0], own[1], own[2] + raised];
  const p = indexOf(t.on);
  const share = t.at;
  const from = at(p, drawnTo(share, outBy(p, parentHeard)));
  const flat = Math.max(Math.hypot(from.along[0], from.along[1]), 1e-6);
  const [c, s] = [from.along[0] / flat, from.along[1] / flat];
  return [
    from.at[0] + own[0] * c - own[1] * s,
    from.at[1] + own[0] * s + own[1] * c,
    from.at[2] + own[2] + raised + THORNS[p].lift * parentHeard * share * share,
  ];
}

// How loud each thorn's stretch of the spectrum is in a row of the ridge's `heights`, into
// `out`: the tallest point of it. `axis` is the band each point stands for (-1 for a point
// outside the spectrum) and `bands` how many bands there are.
export function heardIn(heights, axis, bands, out) {
  out.fill(0);
  for (let j = 0; j < heights.length; j++) {
    if (axis[j] < 0) continue;
    const share = axis[j] / (bands - 1);
    for (let i = 0; i < THORNS.length; i++) {
      const [from, to] = THORNS[i].band;
      if (share >= from && share <= to && heights[j] > out[i]) out[i] = heights[j];
    }
  }
  return out;
}
