// The `reticle` engraving's lines, as plain numbers: how the bands of the spectrum become one
// smooth curve, and how each curve follows the one before it. No three.js here.

// A smooth curve through the levels in `bands`, at `out.length` places from the first to the
// last: it passes through every level, runs level at both ends, where the figure folds, and
// is never below 0.
export function curveOf(bands, out) {
  const last = bands.length - 1;
  const at = (i) => bands[i < 0 ? -i : i > last ? 2 * last - i : i];
  for (let j = 0; j < out.length; j++) {
    const x = (j / (out.length - 1)) * last;
    const i = Math.min(last - 1, Math.floor(x));
    const f = x - i;
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    out[j] = Math.max(0, b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a))));
  }
  return out;
}

// One cut line follows the last: most of the way at once where it stands further out, and
// slowly where it falls back, so that the lines lie in one another and do not tangle.
const RISES = 0.85;
const FALLS = 0.3;
export function follows(before, now, out) {
  for (let j = 0; j < out.length; j++) out[j] = before[j] + (now[j] - before[j]) * (now[j] > before[j] ? RISES : FALLS);
  return out;
}
