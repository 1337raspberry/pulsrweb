// The body of the `porpoisus` cover's dolphin, as plain numbers: a round body swept along a
// straight line, nose at the front of x, with its fins, all to be bent into a leap as it is
// drawn. Lengths are in units, of which the picture is ten tall.
export const LONG = 6;
// Where along it, as a share from the nose, the bend is centred: the thick of the body.
export const MIDDLE = 0.42;

// Half its height, half its width and how far its middle is lifted, all in shares of its
// length, at so many shares of the way from the nose to the tail.
const SECTIONS = [
  [0, 0.004, 0.005, -0.014], [0.012, 0.012, 0.014, -0.014], [0.05, 0.0165, 0.02, -0.013], [0.095, 0.022, 0.026, -0.011], [0.118, 0.034, 0.034, -0.004],
  [0.14, 0.052, 0.046, 0.004], [0.18, 0.07, 0.06, 0.005], [0.25, 0.087, 0.077, 0.002], [0.34, 0.098, 0.087, 0], [0.43, 0.099, 0.086, 0],
  [0.53, 0.088, 0.074, 0.002], [0.64, 0.066, 0.051, 0.005], [0.75, 0.043, 0.029, 0.007], [0.86, 0.025, 0.014, 0.008], [0.94, 0.017, 0.009, 0.008], [1, 0.008, 0.006, 0.008],
];

// The section at a share of the way, on a smooth curve through those above.
export function sectionAt(x) {
  let i = 0;
  while (i < SECTIONS.length - 2 && SECTIONS[i + 1][0] < x) i++;
  const [a, b] = [SECTIONS[i], SECTIONS[i + 1]];
  const before = SECTIONS[i - 1] ?? a;
  const after = SECTIONS[i + 2] ?? b;
  const wide = b[0] - a[0];
  const t = Math.min(1, Math.max(0, (x - a[0]) / wide));
  return [1, 2, 3].map((k) => {
    const from = ((b[k] - before[k]) / (b[0] - before[0])) * wide;
    const to = ((after[k] - a[k]) / (after[0] - a[0])) * wide;
    const value = (2 * t ** 3 - 3 * t ** 2 + 1) * a[k] + (t ** 3 - 2 * t ** 2 + t) * from + (3 * t ** 2 - 2 * t ** 3) * b[k] + (t ** 3 - t ** 2) * to;
    return k < 3 ? Math.max(0.002, value) : value;
  });
}

// The fins: where each is rooted, which way it reaches and how far, how long it is from front to
// back at its root, how far back its tip is swept, and which way it is thin; in shares again,
// x running back from the nose.
const FINS = [
  { root: [0.415, 0.082, 0], reach: [0.02, 1, 0], far: 0.112, chord: 0.135, sweep: 0.11, thin: [0, 0, 1] },
  { root: [0.235, -0.052, 0.052], reach: [0.25, -0.72, 0.65], far: 0.15, chord: 0.078, sweep: 0.075, thin: [0, 0.67, 0.74] },
  { root: [0.235, -0.052, -0.052], reach: [0.25, -0.72, -0.65], far: 0.15, chord: 0.078, sweep: 0.075, thin: [0, 0.67, -0.74] },
  { root: [0.955, 0.008, 0], reach: [0.12, 0, 1], far: 0.155, chord: 0.088, sweep: 0.075, thin: [0, 1, 0] },
  { root: [0.955, 0.008, 0], reach: [0.12, 0, -1], far: 0.155, chord: 0.088, sweep: 0.075, thin: [0, 1, 0] },
];

// How finely the body and a fin are cut, along and around.
const BODY = [110, 56];
const FIN = [22, 26];

// Lays a sheet of points over a surface and closes it round: `at(u, v)` is a point, `v` going
// once round, and `core(u)` the line it goes round, which says which side is out.
function sheet(out, [along, around], at, core) {
  const first = out.positions.length / 3;
  const point = (i, j) => at(i / along, (j / around) * Math.PI * 2);
  for (let i = 0; i <= along; i++) {
    for (let j = 0; j < around; j++) {
      const p = point(i, j);
      const u = [0, 1, 2].map((k) => point(Math.min(i + 1, along), j)[k] - point(Math.max(i - 1, 0), j)[k]);
      const v = [0, 1, 2].map((k) => point(i, j + 1)[k] - point(i, j - 1)[k]);
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const middle = core(i / along);
      const outward = n[0] * (p[0] - middle[0]) + n[1] * (p[1] - middle[1]) + n[2] * (p[2] - middle[2]) < 0 ? -1 : 1;
      const size = (Math.hypot(...n) || 1) * outward;
      out.positions.push(...p);
      out.normals.push(...n.map((k) => k / size));
    }
  }
  for (let i = 0; i < along; i++) {
    for (let j = 0; j < around; j++) {
      const [a, b] = [first + i * around + j, first + i * around + ((j + 1) % around)];
      out.index.push(a, b, a + around, b, b + around, a + around);
    }
  }
}

export function bodyOf() {
  const out = { positions: [], normals: [], index: [] };
  const place = (x, y, z) => [(MIDDLE - x) * LONG, y * LONG, z * LONG];
  sheet(out, BODY, (u, v) => {
    // Closer together at the nose, where the shape turns fastest.
    const x = u ** 1.35;
    const [tall, wide, lift] = sectionAt(x);
    return place(x, lift + Math.sin(v) * tall, Math.cos(v) * wide);
  }, (u) => place(u ** 1.35, sectionAt(u ** 1.35)[2], 0));
  for (const { root, reach, far, chord, sweep, thin } of FINS) {
    const spine = (t) => root.map((r, k) => r + reach[k] * far * t + (k ? 0 : sweep * t ** 1.7));
    sheet(out, FIN, (t, v) => {
      const deep = chord * Math.sqrt(Math.max(1 - t ** 2.2, 0.0004)) * (1 - 0.45 * t);
      // Blunt in front and fine behind.
      const thick = deep * 0.13 * Math.sin(v) * (1 - Math.cos(v) * 0.55);
      const p = spine(t);
      return place(p[0] + Math.cos(v) * deep * 0.5, p[1] + thin[1] * thick, p[2] + thin[2] * thick);
    }, (t) => place(...spine(t)));
  }
  return out;
}
