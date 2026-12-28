// Lines as runs of evenly spaced points, for the drawn looks. A point may have as many numbers
// as it likes (a place, a width): all of them are carried along. Plain arithmetic.

// How many pieces each mark's length is cut into.
const PIECES = 32;

// A smooth run of `count` + 1 evenly spaced points through the points given.
export function evenly(points, count = PIECES) {
  if (points.length < 2) return Array.from({ length: count + 1 }, () => points[0]);
  const fine = [];
  const at = (i) => points[Math.max(0, Math.min(points.length - 1, i))];
  const wide = points[0].length;
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let s = 0; s < 16; s++) {
      const t = s / 16;
      const p = [];
      for (let k = 0; k < wide; k++) {
        p.push(0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t));
      }
      fine.push(p);
    }
  }
  fine.push(points[points.length - 1]);
  return spaced(fine, count);
}

// The same along straight lines from point to point, for the sides of a flat face.
export function spaced(points, count = PIECES) {
  const run = [0];
  for (let i = 1; i < points.length; i++) run.push(run[i - 1] + Math.hypot(...points[i].map((v, k) => v - points[i - 1][k])));
  const total = run[run.length - 1];
  const out = [];
  let i = 0;
  for (let n = 0; n <= count; n++) {
    const want = (total * n) / count;
    while (i < points.length - 2 && run[i + 1] < want) i++;
    const share = run[i + 1] > run[i] ? (want - run[i]) / (run[i + 1] - run[i]) : 0;
    out.push(points[i].map((v, k) => v + (points[i + 1][k] - v) * Math.min(Math.max(share, 0), 1)));
  }
  return out;
}
