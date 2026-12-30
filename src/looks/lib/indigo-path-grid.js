// The three faces of a cube that are seen from its near corner, as one sheet of square cells
// that can be walked over, edges and all. Plain arithmetic, all of it worked out once for each size.

// Outward normals, in the order the faces are numbered here: top, left, right.
export const FACES = [[0, 1, 0], [0, 0, 1], [1, 0, 0]].map(Object.freeze);
const BACKWARDS = FACES.map((f) => Object.freeze(f.map((x) => 0 - x)));

const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
// The one array there is for a direction, so that two that are the same are the same array.
const wayOf = (a) => [...FACES, ...BACKWARDS].find((w) => dot(w, a) > 0.5);
// Twice the place, so that halves are whole numbers too.
const keyOf = (p) => p.map((x) => Math.round(x * 2)).join();

// The ways a cube can be turned or mirrored and still show the same three faces: what goes to
// x, y and z. The first is no change, the next two turn it about its near corner, the last
// three are mirrors, the first of those left for right.
const SYMMETRIES = [[0, 1, 2], [2, 0, 1], [1, 2, 0], [2, 1, 0], [0, 2, 1], [1, 0, 2]];
export const TURNS = [0, 1, 2];
export const MIRRORS = [3, 4, 5];

const made = new Map();

// `n`: cells along an edge. Headings are numbered anticlockwise as the face is seen, so one
// more is a turn to the left; `corner[h]` is the grid point on the left of the way out along
// `h`, and the one on its right is `corner[h - 1]`.
export function gridOf(n) {
  if (made.has(n)) return made.get(n);
  const half = n / 2;
  const count = 3 * n * n;
  const cells = [];
  const byKey = new Map();
  const points = new Map();
  // Grid points strictly inside the sheet; `rim` stands for all of those on its outline.
  const pointAt = FACES.map(() => []);
  FACES.forEach((normal, face) => {
    const [a, b] = FACES.filter((x) => x !== normal);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const p = add(add(normal.map((x) => x * half), a, i + 0.5 - half), b, j + 0.5 - half);
      byKey.set(keyOf(p), cells.length);
      // How the four headings lie: the first two and the way out make a right-handed set.
      const ways = [a, cross(normal, a), a.map((x) => 0 - x), cross(a, normal)].map(wayOf);
      cells.push({ p, n: normal, face, ways });
    }
    for (let i = 1; i <= n; i++) for (let j = 1; j <= n; j++) {
      const p = add(add(normal.map((x) => x * half), a, i - half), b, j - half);
      const key = keyOf(p);
      if (!points.has(key)) points.set(key, points.size);
      (pointAt[face][i] ??= [])[j] = points.get(key);
    }
  });
  const rim = points.size;
  const next = new Int16Array(count * 4).fill(-1);
  const turned = new Int8Array(count * 4);
  const over = new Uint8Array(count * 4);
  const corner = new Int16Array(count * 4);
  cells.forEach((c, i) => {
    for (let h = 0; h < 4; h++) {
      const d = c.ways[h];
      const flat = byKey.get(keyOf(add(c.p, d)));
      const past = byKey.get(keyOf(add(add(c.p, d, 0.5), c.n, -0.5)));
      const to = flat ?? past;
      if (to !== undefined) {
        next[i * 4 + h] = to;
        const on = flat === undefined ? c.n.map((x) => 0 - x) : d;
        turned[i * 4 + h] = cells[to].ways.findIndex((w) => dot(w, on) === 1);
        over[i * 4 + h] = flat === undefined ? 1 : 0;
      }
      corner[i * 4 + h] = points.get(keyOf(add(add(c.p, d, 0.5), c.ways[(h + 1) % 4], 0.5))) ?? rim;
    }
  });
  const beside = cells.map((_, i) => new Set([0, 1, 2, 3].map((h) => next[i * 4 + h]).filter((x) => x >= 0)));
  // Every cell that shares so much as a grid point with this one, the outline's points included.
  const cornersOf = (c) => [0, 1, 2, 3].map((h) => keyOf(add(add(c.p, c.ways[h], 0.5), c.ways[(h + 1) % 4], 0.5)));
  const sharing = new Map();
  cells.forEach((c, i) => { for (const k of cornersOf(c)) sharing.set(k, [...(sharing.get(k) ?? []), i]); });
  const around = cells.map((c, i) => Int16Array.from(new Set(cornersOf(c).flatMap((k) => sharing.get(k)).filter((x) => x !== i))));
  const image = SYMMETRIES.map((s) => Int16Array.from(cells, (c) => byKey.get(keyOf(s.map((k) => c.p[k])))));
  const pointImage = SYMMETRIES.map((s) => {
    const list = new Int16Array(rim + 1).fill(rim);
    for (const [key, i] of points) { const p = key.split(',').map(Number); list[i] = points.get(s.map((k) => p[k]).join()); }
    return list;
  });
  // Where each cell is on the picture, right and up, in units of the outline's own radius.
  const radius = half * Math.sqrt(8 / 3);
  const right = Float32Array.from(cells, ({ p }) => (p[0] - p[2]) / Math.SQRT2 / radius);
  const up = Float32Array.from(cells, ({ p }) => (2 * p[1] - p[0] - p[2]) / Math.sqrt(6) / radius);
  // How far a cell is from the near corner: 0 for the three about it, `n - 1` along the outline.
  const deep = Int8Array.from(cells, (c) => Math.max(...FACES.filter((x) => x !== c.n).map((x) => Math.round(half - 0.5 - dot(c.p, x)))));
  const pointDeep = new Int8Array(rim + 1).fill(n);
  for (const [key, i] of points) { const p = key.split(',').map(Number); pointDeep[i] = half - Math.min(...p) / 2; }
  const face = Int8Array.from(cells, (c) => c.face);
  // A coarse map of the sheet, each face in four parts, to tell patterns apart by.
  const part = Int8Array.from(cells, (c) => {
    const [a, b] = FACES.filter((x) => x !== c.n);
    return c.face * 4 + (dot(c.p, a) > 0 ? 2 : 0) + (dot(c.p, b) > 0 ? 1 : 0);
  });
  const grid = { n, count, cells, next, turned, over, corner, rim, pointAt, pointDeep, beside, around, image, pointImage, right, up, deep, face, part };
  made.set(n, grid);
  return grid;
}
