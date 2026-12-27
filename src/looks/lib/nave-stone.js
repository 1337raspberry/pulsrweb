// The stonework of the ruined nave, modelled: piers of clustered shafts with their bases and
// leafy capitals, moulded arches, the blind gallery and the tall windows over them, what is
// left of the ribbed vault, the end wall with the bars of its rose cut to a real depth, and
// what has fallen lying in the water. It all comes out as one mesh in plain arrays, with
// nothing of three.js in it.
//
// Besides its place and the way it faces, each point carries `course`, where it lies among
// the blocks its wall is built of (a whole number at each joint, the first number under
// `UNJOINTED` where there are no upright joints), and `open`, how open the stone is to the
// light there: low down in the hollows of a moulding.
import { COURSE, CROWN, EYE, INNER, LANCETS, NAVE, OUTER, RIM, RING, ROSE, archAt, pierAt, standsTo, vaultAt, webAt } from './nave-plan.js';
import { randomFrom } from './random.js';

export const UNJOINTED = -50;
// A crease in a moulding sharper than this, as a cosine, stays sharp.
const CREASE = 0.72;
// The piers from this one on are far enough off to be turned more plainly.
const FAR = 4;
// How long a block of a wall is.
const BLOCK = 1.15;

const TURN = Math.PI * 2;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// A run of numbers that grows as it is added to, one, two, three or six at a time.
class Run {
  constructor(Type) {
    this.data = new Type(4096);
    this.length = 0;
  }
  room(more) {
    if (this.length + more <= this.data.length) return;
    const grown = new this.data.constructor(Math.max(this.data.length * 2, this.length + more));
    grown.set(this.data);
    this.data = grown;
  }
  push(a, b, c, d, e, f) {
    this.room(6);
    const { data } = this;
    let n = this.length;
    data[n++] = a;
    if (b !== undefined) data[n++] = b;
    if (c !== undefined) data[n++] = c;
    if (d !== undefined) {
      data[n++] = d;
      data[n++] = e;
      data[n++] = f;
    }
    this.length = n;
  }
  done() {
    return this.data.slice(0, this.length);
  }
}
function heap() {
  return { position: new Run(Float32Array), normal: new Run(Float32Array), course: new Run(Float32Array), open: new Run(Float32Array), index: new Run(Uint32Array) };
}
function point(m, p, n, c, o) {
  m.position.push(p[0], p[1], p[2]);
  m.normal.push(n[0], n[1], n[2]);
  m.course.push(c[0], c[1]);
  m.open.push(o);
  return m.open.length - 1;
}
// A flat piece with four corners, in order round it as seen from the side it faces.
function quad(m, a, b, c, d, courses, opens = [1, 1, 1, 1]) {
  const n = unit(cross(sub(b, a), sub(d, a)));
  const at = [a, b, c, d].map((p, i) => point(m, p, n, courses[i], opens[i]));
  m.index.push(at[0], at[1], at[2], at[0], at[2], at[3]);
}

// Copies the mesh `from` into `m`, turned half round about the upright if `turned` and moved
// by (x, y, z).
function lay(m, from, x, y, z, turned = false) {
  const first = m.open.length;
  const s = turned ? -1 : 1;
  const start = first * 3;
  for (const name of ['position', 'normal', 'course', 'open', 'index']) m[name].room(from[name].length);
  const [p, n, i] = [m.position.data, m.normal.data, m.index.data];
  const [fp, fn, fi] = [from.position.data, from.normal.data, from.index.data];
  for (let k = 0; k < from.position.length; k += 3) {
    p[start + k] = fp[k] * s + x;
    p[start + k + 1] = fp[k + 1] + y;
    p[start + k + 2] = fp[k + 2] * s + z;
    n[start + k] = fn[k] * s;
    n[start + k + 1] = fn[k + 1];
    n[start + k + 2] = fn[k + 2] * s;
  }
  m.course.data.set(from.course.data.subarray(0, from.course.length), first * 2);
  m.open.data.set(from.open.data.subarray(0, from.open.length), first);
  for (let k = 0, at = m.index.length; k < from.index.length; k++) i[at + k] = fi[k] + first;
  for (const name of ['position', 'normal', 'course', 'open', 'index']) m[name].length += from[name].length;
}

// The normals of an outline (a list of [a, b], the stone on its left), two to each length of
// it, one for each end: shared with the next length where the outline is smooth.
function facing(outline) {
  const own = [];
  for (let i = 0; i + 1 < outline.length; i++) {
    const a = outline[i + 1][0] - outline[i][0];
    const b = outline[i + 1][1] - outline[i][1];
    const l = Math.hypot(a, b) || 1;
    own.push([b / l, -a / l]);
  }
  const joined = (n, m) => {
    if (!m || n[0] * m[0] + n[1] * m[1] < CREASE) return n;
    const l = Math.hypot(n[0] + m[0], n[1] + m[1]);
    return [(n[0] + m[0]) / l, (n[1] + m[1]) / l];
  };
  return own.map((n, i) => [joined(n, own[i - 1]), joined(n, own[i + 1])]);
}
// How open each point of an outline is: less where it bends in on itself.
function openness(outline, flip = false) {
  return outline.map((p, i) => {
    let least = 1;
    for (let k = 1; k <= 3; k++) {
      const a = outline[i - k];
      const b = outline[i + k];
      if (!a || !b) continue;
      const u = [a[0] - p[0], a[1] - p[1]];
      const v = [b[0] - p[0], b[1] - p[1]];
      const turn = (u[0] * v[1] - u[1] * v[0]) / ((Math.hypot(...u) * Math.hypot(...v)) || 1);
      least = Math.min(least, 1 - 0.55 * Math.max(flip ? -turn : turn, 0));
    }
    return least;
  });
}
// Part of a circle, for an outline.
const roll = (a, b, r, from, to, n = 6) => Array.from({ length: n + 1 }, (_, i) => {
  const t = from + ((to - from) * i) / n;
  return [a + Math.cos(t) * r, b + Math.sin(t) * r];
});

// An outline of [radius, height] turned about the upright through (x, z), from the angle
// `from` to `to` in `n` steps. `leaf(angle, height, radius)` moves the radius out or in.
function turned(m, x, z, outline, n, { from = 0, to = TURN, leaf = null, dark = 1 } = {}) {
  const normals = facing(outline);
  const open = openness(outline);
  for (let i = 0; i + 1 < outline.length; i++) {
    const first = m.open.length;
    for (let j = 0; j <= n; j++) {
      const a = from + ((to - from) * j) / n;
      const c = Math.cos(a);
      const s = Math.sin(a);
      for (const end of [0, 1]) {
        const [r, y] = outline[i + end];
        const [nr, ny] = normals[i][end];
        const rr = leaf ? leaf(a, y, r) : r;
        const slope = leaf ? (leaf(a + 0.03, y, r) - leaf(a - 0.03, y, r)) / (0.06 * Math.max(r, 0.05)) : 0;
        point(m, [x + c * rr, y, z + s * rr], unit([nr * c + slope * s, ny, nr * s - slope * c]), [UNJOINTED - 1, y / 1.7], open[i + end] * dark);
      }
    }
    for (let j = 0; j < n; j++) {
      const k = first + j * 2;
      m.index.push(k, k + 1, k + 3, k, k + 3, k + 2);
    }
  }
}

// An outline of [out, across] carried along a path. `at(t)`, `t` from 0 to 1, gives the
// path's point, the way `out` runs there and the way `across` does. `long` is how many
// blocks the path is built of.
function carried(m, at, steps, outline, long = 1, { flip = false, open: shade = null } = {}) {
  const normals = facing(outline);
  const open = shade ?? openness(outline, flip);
  const frames = Array.from({ length: steps + 1 }, (_, i) => at(i / steps));
  for (let i = 0; i + 1 < outline.length; i++) {
    const first = m.open.length;
    const way = flip ? -1 : 1;
    for (let j = 0; j <= steps; j++) {
      const { p, out, across } = frames[j];
      for (let end = 0; end < 2; end++) {
        const [a, b] = outline[i + end];
        const [na, nb] = [normals[i][end][0] * way, normals[i][end][1] * way];
        m.position.push(p[0] + out[0] * a + across[0] * b, p[1] + out[1] * a + across[1] * b, p[2] + out[2] * a + across[2] * b);
        m.normal.push(out[0] * na + across[0] * nb, out[1] * na + across[1] * nb, out[2] * na + across[2] * nb);
        m.course.push((j / steps) * long, 0.5);
        m.open.push(open[i + end]);
      }
    }
    for (let j = 0; j < steps; j++) {
      const k = first + j * 2;
      if (flip) m.index.push(k, k + 3, k + 1, k, k + 2, k + 3);
      else m.index.push(k, k + 1, k + 3, k, k + 3, k + 2);
    }
  }
}

// ---- piers --------------------------------------------------------------------------------

// A shaft with its base and its capital: `r` its radius, from the water to `top`.
const shaftOutline = (r, foot, top, tall) => [
  [r + 0.24, -0.6], [r + 0.24, foot - 0.36], [r + 0.2, foot - 0.32],
  ...roll(r + 0.1, foot - 0.23, 0.09, -Math.PI / 2, Math.PI / 2, 5),
  ...roll(r + 0.13, foot - 0.07, 0.07, -Math.PI / 2, -Math.PI * 1.5, 4),
  ...roll(r + 0.035, foot + 0.05, 0.05, -Math.PI / 2, Math.PI / 2, 4),
  [r, foot + 0.11], [r * 0.985, (foot + top) / 2], [r, top - tall - 0.06],
  ...roll(r + 0.02, top - tall, 0.055, -Math.PI / 2, Math.PI / 2, 4),
  [r + 0.01, top - tall + 0.08], [r + 0.04, top - tall * 0.6], [r + 0.13, top - tall * 0.34], [r + 0.27, top - 0.17],
  [r + 0.2, top - 0.16], [r + 0.29, top - 0.13], [r + 0.29, top - 0.05], [r + 0.24, top], [0, top],
];
// The leaves of a capital: two rows that curl out as they rise, over the bell between the
// necking and the slab.
const leaves = (count, top, tall) => (a, y, r) => {
  const up = (y - (top - tall)) / (tall - 0.17);
  if (up < 0.1 || up > 1.02) return r;
  const low = Math.max(Math.cos(a * count), 0) ** 0.7 * Math.sin(Math.min(up / 0.62, 1) * Math.PI * 0.62);
  const high = Math.max(Math.cos(a * count + Math.PI), 0) ** 0.7 * up * up;
  return r + (up < 0.64 ? low * 0.1 : high * 0.17);
};

// `fine` is how finely it is turned: 1 near the camera, less further off.
function pier(fine) {
  const m = heap();
  const top = NAVE.arch;
  const tall = 1.05;
  // The core, and the drum it stands on.
  turned(m, 0, 0, [[1.62, -0.6], [1.62, 0.34], [1.52, 0.44], [1.3, 0.46], [1.12, 0.5], [1.02, 1], [1.0, top - tall], [1.05, top - 0.5], [1.34, top - 0.14], [1.4, top - 0.1], [1.4, top], [0, top]], Math.round(28 * fine), { dark: 0.5 });
  const around = (count, off, far, r, foot, n) => {
    for (let i = 0; i < count; i++) {
      const a = ((i + off) / count) * TURN;
      const outline = shaftOutline(r, foot, top - 0.02, tall);
      // The bell's middle is cut finer, for the leaves to curl over.
      const bell = outline.findIndex(([, y]) => y > top - tall * 0.61 && y < top - tall * 0.59);
      outline.splice(bell + 1, 0, [r + 0.075, top - tall * 0.48], [r + 0.1, top - tall * 0.41]);
      turned(m, Math.cos(a) * far, Math.sin(a) * far, outline, Math.round(n * fine), { leaf: leaves(r > 0.25 ? 5 : 3, top - 0.02, tall) });
    }
  };
  around(4, 0, 1.18, 0.34, 0.86, 14);
  around(4, 0.5, 1.12, 0.25, 0.86, 11);
  around(8, 0.5, 1.16, 0.125, 0.86, 7);
  return m;
}

// The three shafts that climb the wall from a pier to the vault, on the wall of the left
// side: x is out into the nave.
function riser() {
  const m = heap();
  const from = NAVE.arch - 0.05;
  const top = NAVE.spring + 0.3;
  for (const [x, z, r] of [[0.34, 0, 0.27], [0.12, -0.42, 0.17], [0.12, 0.42, 0.17]]) {
    const outline = shaftOutline(r, from + 0.8, top, 0.85).slice(2);
    outline[0] = [r + 0.2, from];
    turned(m, x, z, outline, 14, { from: -Math.PI / 2 - 0.5, to: Math.PI / 2 + 0.5, leaf: leaves(4, top, 0.85) });
  }
  // Bands that tie them to the wall where the string courses pass.
  for (const y of [14.7, 18.8]) {
    if (y > top) continue;
    turned(m, 0.2, 0, [[0.55, y - 0.14], ...roll(0.66, y, 0.14, -Math.PI / 2, Math.PI / 2, 5), [0.4, y + 0.14]], 16, { from: -Math.PI / 2, to: Math.PI / 2 });
  }
  return m;
}

// ---- walls and arches --------------------------------------------------------------------

// A pointed arch as a path, `half` wide, its foot at height `foot`, laid out by `set(u, y)`,
// which gives a point of the wall, with `across` the way out of the wall's face. The path
// runs from the left foot over the point to the right one; `out` is away from the opening.
function overArch(set, across, half, foot, sharp) {
  const radius = half * (1 + sharp);
  const most = Math.acos(sharp / (1 + sharp));
  const origin = set(0, 0);
  const along = sub(set(1, 0), origin);
  return (t) => {
    const left = t < 0.5;
    const a = left ? t * 2 * most : (1 - t) * 2 * most;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const side = left ? -1 : 1;
    const u = side * (c * radius - half * sharp);
    const p = set(u, foot + s * radius);
    return { p, out: [along[0] * side * c, s, along[2] * side * c], across };
  };
}

// The mouldings of an arch, from the hood over the face of the wall, in by steps and rolls to
// its underside `deep` behind. [away from the opening, out of the wall].
const archOutline = (size, deep) => [
  [0.62 * size, 0], [0.62 * size, 0.1 * size], ...roll(0.52 * size, 0.1 * size, 0.1 * size, 0, Math.PI, 6), [0.4 * size, 0],
  [0.34 * size, -0.03], ...roll(0.27 * size, -0.1 * size, 0.1 * size, 0.6, Math.PI + 0.5, 7), [0.2 * size, -0.3 * size],
  [0.12 * size, -0.36 * size], ...roll(0.06 * size, -0.45 * size, 0.09 * size, 0.7, Math.PI + 0.4, 7), [0.01 * size, -0.62 * size],
  [-0.03 * size, -0.7 * size], [-0.03 * size, -deep],
];

// A stretch of flat wall from `u0` to `u1`, between the heights `low` and `high(u)`, with
// pointed openings `{ at, half, sill, foot, sharp }` cut through it. `set(u, y)` is a point
// of the wall. `fine` is how many cuts it is made in.
function wall(m, set, u0, u1, low, high, openings, fine, broken = null) {
  const cuts = new Set();
  for (let i = 0; i <= fine; i++) cuts.add(u0 + ((u1 - u0) * i) / fine);
  for (const { at, half } of openings) for (let i = 0; i <= 14; i++) cuts.add(at - half * Math.cos((Math.PI * i) / 14));
  const list = [...cuts].filter((u) => u >= u0 && u <= u1).sort((a, b) => a - b);
  const course = (u, y) => [u / BLOCK, y / COURSE];
  for (let i = 0; i + 1 < list.length; i++) {
    const a = list[i];
    const b = list[i + 1];
    if (b - a < 1e-5) continue;
    const mid = (a + b) / 2;
    const cap = broken ? broken(mid) : Infinity;
    const tops = [Math.min(high(a), cap), Math.min(high(b), cap)];
    const piece = (la, lb, ha, hb, dim) => {
      if (Math.max(ha - la, hb - lb) < 1e-4) return;
      quad(m, set(a, la), set(b, lb), set(b, Math.max(hb, lb)), set(a, Math.max(ha, la)), [course(a, la), course(b, lb), course(b, hb), course(a, ha)], dim);
    };
    const hole = openings.find(({ at, half }) => Math.abs(mid - at) < half);
    if (!hole) piece(low, low, tops[0], tops[1], [0.75, 0.75, 1, 1]);
    else {
      const over = (u) => hole.foot + archAt(u - hole.at, hole.half, hole.sharp);
      if (hole.sill > low) piece(low, low, Math.min(hole.sill, tops[0]), Math.min(hole.sill, tops[1]), [0.75, 0.75, 1, 1]);
      if (Math.min(...tops) > hole.foot) piece(Math.min(over(a), tops[0]), Math.min(over(b), tops[1]), tops[0], tops[1], [0.9, 0.9, 1, 1]);
    }
  }
}

// A pointed opening's dressings: its arch, its jambs and its sill.
function dressed(m, set, across, { at, half, sill, foot, sharp }, size, deep, steps = 20) {
  const here = (u, y) => set(at + u, y);
  const outline = archOutline(size, deep);
  carried(m, overArch(here, across, half, foot, sharp), steps, outline, Math.max(Math.round(half * 3), 3) * 2 - 1);
  if (sill === null) return;
  const along = sub(set(1, 0), set(0, 0));
  for (const side of [-1, 1]) {
    const out = [along[0] * side, 0, along[2] * side];
    carried(m, (t) => ({ p: here(side * half, side < 0 ? sill + (foot - sill) * t : foot - (foot - sill) * t), out, across }), 2, outline, (foot - sill) / COURSE / 1.4);
  }
  const back = across.map((x) => -x * deep);
  const [a, b] = [here(-half - 0.1, sill), here(half + 0.1, sill)];
  const lift = [0, 0.35 * deep, 0];
  const move = (p) => [p[0] + back[0] + lift[0], p[1] + lift[1], p[2] + back[2]];
  quad(m, a, b, move(b), move(a), [[0.5, 0.5], [0.5, 0.5], [0.5, 0.5], [0.5, 0.5]], [1, 1, 0.5, 0.5]);
}

// A string course: a moulding along the wall at the height `y`.
const STRING = [[-0.16, 0], [-0.1, 0.07], ...roll(0, 0.1, 0.13, -Math.PI * 0.7, Math.PI / 2 + 0.3, 7), [0.2, 0]];
function string(m, set, across, u0, u1, y) {
  carried(m, (t) => ({ p: set(u0 + (u1 - u0) * t, y), out: [0, 1, 0], across }), 1, STRING, 1, { flip: true });
}

// What a bay's wall has in it, for `u` along the bay from its middle: the great arch, the
// four small ones of the blind gallery, and the two tall lights over them. The glass of the
// aisle's own windows is as the tall lights' here, lower down.
export const GREAT = { at: 0, half: NAVE.clear, sill: -1, foot: NAVE.arch, sharp: 1 };
export const GALLERY = { low: 14.7, high: 18.8 };
export const TALL = [-1.55, 1.55].map((at) => ({ at, half: 0.98, sill: 20.4, foot: 28.4, sharp: 1.25 }));
export const LOW = Array.from({ length: LANCETS }, (_, i) => ({ at: ((i + 0.5) / LANCETS - 0.5) * NAVE.bay, half: 0.88, sill: 2.6, foot: 8.3, sharp: 1.25 }));

// Whether the right wall is broken in the bay whose middle is at `z`.
const brokenBy = (z) => Array.from({ length: 35 }, (_, i) => standsTo(1, z + (i / 34 - 0.5) * NAVE.bay)).some((y) => y < CROWN);

// One bay of the wall on the side `side`, its middle at `z`.
function bay(m, side, z) {
  const x = side * NAVE.half;
  // As seen from the nave, `u` runs to the right along either wall.
  const set = (u, y) => [x, y, z + (side < 0 ? -u : u)];
  const across = [-side, 0, 0];
  const half = NAVE.bay / 2;
  const broken = (u) => standsTo(side, z + (side < 0 ? -u : u));
  const lowest = Math.min(...Array.from({ length: 9 }, (_, i) => broken((i / 8 - 0.5) * NAVE.bay)));
  wall(m, set, -half, half, NAVE.arch, () => GALLERY.low, [GREAT], 6);
  dressed(m, set, across, { ...GREAT, sill: null }, 1.25, NAVE.thick, 32);
  string(m, set, across, -half, half, GALLERY.low);
  // The gallery: small arches on shafts, with a wall close behind.
  const arches = [-3, -1, 1, 3].map((i) => ({ at: i * 0.83, half: 0.66, sill: 15.25, foot: 17.05, sharp: 1 }));
  wall(m, set, -half, half, GALLERY.low, () => GALLERY.high, arches, 6);
  for (const arch of arches) dressed(m, set, across, arch, 0.42, 0.7, 12);
  const behind = (u, y) => { const p = set(u, y); return [p[0] + side * 0.7, p[1], p[2]]; };
  quad(m, behind(-half, 15), behind(half, 15), behind(half, 18.6), behind(-half, 18.6), [[0, 27], [7.4, 27], [7.4, 33], [0, 33]], [0.3, 0.3, 0.12, 0.12]);
  for (const at of [-4, -2, 0, 2, 4]) {
    const p = set(at * 0.83, 0);
    turned(m, p[0] - side * 0.06, p[2], shaftOutline(0.085, 15.6, 17.1, 0.4).slice(6), 10);
  }
  if (lowest > GALLERY.high) string(m, set, across, -half, half, GALLERY.high);
  // The wall over it, up to the vault, with two tall lights.
  const over = (u) => NAVE.spring + (archAt(u, half) / (half * Math.sqrt(3))) * (CROWN - NAVE.spring);
  wall(m, set, -half, half, GALLERY.high, (u) => Math.max(over(u), GALLERY.high), TALL, 34, broken);
  for (const light of TALL) if (lowest > light.foot + 2.4) dressed(m, set, across, light, 0.7, 1.1, 16);
  // The broken top, as thick as the wall, and the jambs of the lights that lost their heads.
  if (lowest < CROWN) {
    const n = 34;
    for (let i = 0; i < n; i++) {
      const a = -half + (NAVE.bay * i) / n;
      const b = -half + (NAVE.bay * (i + 1)) / n;
      const mid = (a + b) / 2;
      const y = Math.min(broken(mid), over(mid));
      const hole = TALL.find(({ at, half: wide }) => Math.abs(mid - at) < wide);
      if (y >= over(mid) || (hole && y > hole.sill && y < hole.foot + 1)) continue;
      const back = (p) => [p[0] + side * NAVE.thick, p[1], p[2]];
      quad(m, set(a, y), set(b, y), back(set(b, y)), back(set(a, y)), [[0.5, 0.5], [0.5, 0.5], [0.5, 0.5], [0.5, 0.5]]);
      const next = Math.min(broken(mid + NAVE.bay / n), over(b));
      if (Math.abs(next - y) > 0.1) {
        const corners = [set(b, Math.min(y, next)), back(set(b, Math.min(y, next))), back(set(b, Math.max(y, next))), set(b, Math.max(y, next))];
        const c = [[0.2, 0], [1.8, 0], [1.8, 1], [0.2, 1]];
        if (next > y) quad(m, ...corners, c); else quad(m, corners[1], corners[0], corners[3], corners[2], c);
      }
    }
    for (const { at, half: wide, sill } of TALL) {
      for (const s of [-1, 1]) {
        const y = broken(at + s * (wide + 0.1));
        if (y < sill + 0.2 || lowest > TALL[0].foot + 2.4) continue;
        const [a, b] = [set(at + s * wide, sill), set(at + s * wide, Math.min(y, TALL[0].foot))];
        const back = (p) => [p[0] + side * NAVE.thick, p[1], p[2]];
        const c = [[0.2, a[1] / COURSE], [1.8, a[1] / COURSE], [1.8, b[1] / COURSE], [0.2, b[1] / COURSE]];
        if (s > 0) quad(m, a, back(a), back(b), b, c); else quad(m, back(a), a, b, back(b), c);
      }
    }
  }
  // The aisle's outer wall, with its row of lancets low in it.
  const far = (u, y) => [side * NAVE.aisle, y, z + (side < 0 ? -u : u)];
  wall(m, far, -half, half, -0.6, () => 14, LOW, 4);
  for (const light of LOW) dressed(m, far, across, light, 0.6, 0.8, 14);
}

// ---- the vault ---------------------------------------------------------------------------

const RIB = [
  [0.02, -0.34], [-0.16, -0.34], [-0.2, -0.26], ...roll(-0.27, -0.2, 0.09, 1.2, Math.PI + 0.9, 5), [-0.36, -0.1],
  ...roll(-0.5, 0, 0.14, Math.PI * 0.62 - Math.PI, Math.PI * 1.38 - Math.PI, 8).map(([a, b]) => [-1 - a, b]),
  [-0.36, 0.1], ...roll(-0.27, 0.2, 0.09, -Math.PI - 0.9, -1.2, 5), [-0.2, 0.26], [-0.16, 0.34], [0.02, 0.34],
];
// A rib under the vault along the way from `a` to `b` (each [x, z]), from the share `from`
// of the way to `to`.
function rib(m, a, b, from, to, steps, size = 1) {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  // By an even step round the curve, not along the ground: it is steep at its feet.
  const spot = (t) => {
    const s = (1 - Math.cos((from + (to - from) * t) * Math.PI)) / 2;
    const x = a[0] + (b[0] - a[0]) * s;
    const z = a[1] + (b[1] - a[1]) * s;
    const y = NAVE.spring + archAt(Math.min(Math.abs(s - 0.5) * 2, 1) * NAVE.half, NAVE.half);
    return [x, y, z];
  };
  carried(m, (t) => {
    const e = 0.004;
    const p = spot(t);
    const ahead = unit(sub(spot(Math.min(t + e, 1)), spot(Math.max(t - e, 0))));
    const across = [-d[1], 0, d[0]];
    return { p, out: unit(cross(ahead, across)).map((x) => -x * size), across: across.map((x) => x * size) };
  }, steps, RIB, steps * 0.8, { flip: true });
}

function vault(m) {
  const { half, bay: long } = NAVE;
  // The web, in small flat stones, with those that have fallen left out.
  const step = [0.67, 0.53];
  const nx = Math.round((half * 2) / step[0]);
  for (let k = 0; k <= NAVE.piers - 1; k++) {
    const z0 = pierAt(k);
    const nz = 16;
    for (let j = 0; j < nz; j++) {
      const za = z0 - (long * j) / nz;
      const zb = z0 - (long * (j + 1)) / nz;
      for (let i = 0; i < nx; i++) {
        const xa = -half + (2 * half * i) / nx;
        const xb = -half + (2 * half * (i + 1)) / nx;
        if (!webAt((xa + xb) / 2, (za + zb) / 2)) continue;
        const up = (x, z) => [x, vaultAt(x, z - 1e-4 * Math.sign(z - (za + zb) / 2) * -1) + 0.02, z];
        const c = [[xa / 1.4, j / 2], [xb / 1.4, j / 2], [xb / 1.4, (j + 1) / 2], [xa / 1.4, (j + 1) / 2]];
        quad(m, up(xa, zb), up(xb, zb), up(xb, za), up(xa, za), [c[3], c[2], c[1], c[0]], [0.7, 0.7, 0.7, 0.7]);
      }
    }
  }
  // The ribs: whole under what still hangs, one arch left standing by itself across the gap,
  // and stumps where the rest broke off.
  const REACH = { 2: [0.33, 0], 3: [0.43, 0.13], 4: [1, 1], 5: [0.36, 0.09] };
  for (let k = 0; k < NAVE.piers; k++) {
    const z = pierAt(k);
    const [left, right] = REACH[k] ?? [1, 1];
    if (left >= 1) rib(m, [-half, z], [half, z], 0.02, 0.98, 48, 1.25);
    else {
      rib(m, [-half, z], [half, z], 0.02, left, 22, 1.25);
      if (right > 0.02) rib(m, [-half, z], [half, z], 1 - right, 0.98, 10, 1.25);
    }
    const next = z - long;
    const whole = webAt(9, z - long / 2) && webAt(2, z - long / 2);
    rib(m, [-half, z], [half, next], 0.02, whole ? 0.98 : 0.3, whole ? 40 : 16, 0.9);
    rib(m, [-half, next], [half, z], 0.02, whole ? 0.98 : 0.26, whole ? 40 : 16, 0.9);
  }
}

// ---- the end wall and its rose -----------------------------------------------------------

// The bars of the rose: each a path in its plane, `at(t)` giving [x, y] and the way out from
// it, in shares of the radius, with its half width and how many steps it is drawn in.
export function roseBars() {
  const list = [];
  const arc = (cx, cy, r, from, to, bar, steps, cut = 1) => list.push({ cx, cy, r, from, to, bar, steps, cut });
  const place = (a, r) => [Math.sin(a) * r, Math.cos(a) * r];
  arc(0, 0, EYE.radius, 0, TURN, EYE.bar, 40);
  // The eye is an eight-leaved flower.
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * TURN;
    const [x, y] = place(a, 0.068);
    arc(x, y, 0.031, a - 1.75, a + 1.75, 0.0042, 10, 0.55);
  }
  arc(0, 0, 0.034, 0, TURN, 0.0042, 20, 0.55);
  arc(0, 0, RING.at, 0, TURN, RING.bar, 128);
  arc(0, 0, RIM.at, 0, TURN, RIM.bar, 128);
  for (const [petals, off] of [[INNER, 0], [OUTER, 0.5]]) {
    for (let i = 0; i < petals.count; i++) {
      const a = ((i + off) / petals.count) * TURN;
      const [x, y] = place(a, petals.head);
      arc(x, y, petals.round, a - 1.72, a + 1.72, petals.bar, 18);
      // Three leaves cut in the head.
      for (const turn of [-1.62, 0, 1.62]) {
        const [lx, ly] = [x + Math.sin(a + turn) * petals.round * 0.5, y + Math.cos(a + turn) * petals.round * 0.5];
        arc(lx, ly, petals.round * 0.47, a + turn - 1.45, a + turn + 1.45, petals.bar * 0.62, 9, 0.6);
      }
      // The light between this head and the next.
      const b = a + (0.5 / petals.count) * TURN;
      const [bx, by] = place(b, petals.between.at);
      arc(bx, by, petals.between.radius, 0, TURN, petals.bar * 0.85, 20);
      if (petals === OUTER) {
        for (let q = 0; q < 4; q++) {
          const c = b + (q / 4) * TURN;
          arc(bx + Math.sin(c) * 0.0175, by + Math.cos(c) * 0.0175, 0.0165, c - 1.5, c + 1.5, 0.0034, 7, 0.5);
        }
      }
      // The shaft at its side, a small column of its own.
      list.push({ shaft: b, from: petals.foot, to: petals.head - 0.012, bar: petals.bar });
    }
  }
  return list;
}

// How far the bars stand out from the glass, and how far the end wall's face is from it.
const BAR_DEEP = 0.62;
const SET_IN = 1.5;

function rose(m) {
  const { x: X, y: Y, radius: R } = ROSE;
  const z = NAVE.west;
  const across = [0, 0, 1];
  for (const bar of roseBars()) {
    const w = bar.bar * R;
    if (bar.shaft !== undefined) {
      const s = Math.sin(bar.shaft);
      const c = Math.cos(bar.shaft);
      const long = (bar.to - bar.from) * R;
      const outline = [[w * 2.2, 0], [w * 2.2, 0.1], [w * 1.7, 0.16], [w * 1.9, 0.22], [w * 1.05, 0.3], [w, 0.4], [w, long - 0.5], [w * 1.5, long - 0.42], [w * 1.1, long - 0.36], [w * 1.3, long - 0.2], [w * 2.3, long - 0.06], [w * 2.3, long]];
      const normals = facing(outline);
      for (let i = 0; i + 1 < outline.length; i++) {
        const first = m.open.length;
        for (let j = 0; j <= 8; j++) {
          const a = (j / 8) * Math.PI;
          const [side, front] = [Math.cos(a), Math.sin(a)];
          for (const end of [0, 1]) {
            const [r, up] = outline[i + end];
            const [nr, nu] = normals[i][end];
            const far = bar.from * R + up;
            // A shaft is deeper than it is wide, so that it shades the glass seen from aside.
            point(m, [X + s * far + c * side * r, Y + c * far - s * side * r, z + 0.16 + front * r * 2.4], unit([s * nu + c * side * nr, c * nu - s * side * nr, front * nr]), [UNJOINTED - 1, 0.5], 0.95);
          }
        }
        for (let j = 0; j < 8; j++) {
          const k = first + j * 2;
          m.index.push(k, k + 3, k + 1, k, k + 2, k + 3);
        }
      }
      continue;
    }
    const deep = BAR_DEEP * bar.cut * Math.min(bar.bar / 0.0075, 1.5);
    const outline = [[w, 0], [w, deep * 0.45], [w * 0.62, deep * 0.62], ...roll(0, deep - w * 0.5, w * 0.5, 0, Math.PI, 5), [-w * 0.62, deep * 0.62], [-w, deep * 0.45], [-w, 0]];
    carried(m, (t) => {
      const a = bar.from + (bar.to - bar.from) * t;
      const [s, c] = [Math.sin(a), Math.cos(a)];
      return { p: [X + (bar.cx + s * bar.r) * R, Y + (bar.cy + c * bar.r) * R, z], out: [s, c, 0], across };
    }, bar.steps, outline, 1);
  }
  // Its frame: a deep splay of mouldings from the glass out to the face of the wall.
  const r = (RIM.at + RIM.bar) * R;
  const splay = [
    [12.75 - r, SET_IN], [12.75 - r, SET_IN + 0.16], ...roll(12.6 - r, SET_IN + 0.16, 0.15, 0, Math.PI, 7), [12.42 - r, SET_IN],
    [12.3 - r, SET_IN - 0.05], ...roll(12.14 - r, SET_IN - 0.2, 0.17, 0.7, Math.PI + 0.6, 8), [11.94 - r, SET_IN - 0.42],
    [11.55 - r, SET_IN - 0.62], [11.5 - r, SET_IN - 0.68], ...roll(11.36 - r, SET_IN - 0.76, 0.15, 0.7, Math.PI + 0.6, 7), [11.18 - r, SET_IN - 0.95],
    ...roll(10.98 - r, SET_IN - 1.05, 0.12, 0.7, Math.PI + 0.6, 6), [10.8 - r, 0.25], [0, 0.1], [0, 0],
  ];
  carried(m, (t) => {
    const a = t * TURN;
    return { p: [X + Math.sin(a) * r, Y + Math.cos(a) * r, z], out: [Math.sin(a), Math.cos(a), 0], across };
  }, 160, splay, 72);
  // Square leaves set all round in the hollow of the splay.
  const studs = 88;
  for (let i = 0; i < studs; i++) {
    const a = ((i + 0.5) / studs) * TURN;
    const [s, c] = [Math.sin(a), Math.cos(a)];
    const at = (u, v, d) => [X + s * (11.74 + v) + c * u, Y + c * (11.74 + v) - s * u, z + SET_IN - 0.55 + v * 0.45 + d];
    const tip = at(0, 0, 0.26);
    const w = 0.21;
    const corners = [at(-w, -w, 0), at(0, -w * 0.45, 0.05), at(w, -w, 0), at(w * 0.45, 0, 0.05), at(w, w, 0), at(0, w * 0.45, 0.05), at(-w, w, 0), at(-w * 0.45, 0, 0.05)];
    corners.forEach((p, j) => {
      const q = corners[(j + 1) % 8];
      const n = unit(cross(sub(q, p), sub(tip, p)));
      const f = n[2] < 0 ? -1 : 1;
      const [p0, p1, p2] = [point(m, p, n.map((x) => x * f), [UNJOINTED - 1, 0.5], 0.6), point(m, q, n.map((x) => x * f), [UNJOINTED - 1, 0.5], 0.6), point(m, tip, n.map((x) => x * f), [UNJOINTED - 1, 0.5], 1)];
      if (f > 0) m.index.push(p0, p1, p2); else m.index.push(p0, p2, p1);
    });
  }
}

function endWall(m) {
  const { y: Y } = ROSE;
  const face = NAVE.west + SET_IN;
  const set = (u, y) => [u, y, face];
  const across = [0, 0, 1];
  const half = NAVE.half + 0.4;
  // The wall round the rose, from its frame out to the sides, the gable and the ledge.
  const LEDGE = 8.7;
  const n = 192;
  const r = 12.72;
  for (let i = 0; i < n; i++) {
    const ring = [i, i + 1].map((k) => {
      const a = (k / n) * TURN;
      const [s, c] = [Math.sin(a), Math.cos(a)];
      const reach = Math.min(half / Math.max(Math.abs(s), 1e-6), (c > 0 ? CROWN + 3 - Y : Y - LEDGE) / Math.max(Math.abs(c), 1e-6));
      return { in: [s * r, Y + c * r], out: [s * Math.max(reach, r), Y + c * Math.max(reach, r)] };
    });
    const c = (p) => [p[0] / BLOCK + 40, p[1] / COURSE];
    const [a, b] = ring;
    quad(m, set(...a.in), set(...b.in), set(...b.out), set(...a.out), [a.in, b.in, b.out, a.out].map(c), [0.8, 0.8, 1, 1]);
  }
  string(m, set, across, -half, half, LEDGE);
  // The aisles end against the same wall, and are roofed over.
  const ROOF = 13.9;
  for (const side of [-1, 1]) {
    const [a, b] = [side * (NAVE.half - 0.2), side * (NAVE.aisle + 0.7)].sort((x, y) => x - y);
    quad(m, set(a, -0.6), set(b, -0.6), set(b, ROOF), set(a, ROOF), [[a / BLOCK, -1], [b / BLOCK, -1], [b / BLOCK, ROOF / COURSE], [a / BLOCK, ROOF / COURSE]], [0.6, 0.6, 0.3, 0.3]);
    const [c, d] = [side * (NAVE.half + 0.4), side * (NAVE.aisle + 0.7)].sort((x, y) => x - y);
    const along = (x, z) => [x / 1.4, z / 1.4];
    quad(m, [c, ROOF, NAVE.near], [c, ROOF, NAVE.west], [d, ROOF, NAVE.west], [d, ROOF, NAVE.near], [along(c, NAVE.near), along(c, NAVE.west), along(d, NAVE.west), along(d, NAVE.near)], [0.4, 0.4, 0.4, 0.4]);
  }
  // Under it a row of niches, with the great door in the middle.
  const door = { at: 0, half: 2.3, sill: -1, foot: 3.6, sharp: 0.9 };
  const niches = [-4, -3, -2, 2, 3, 4].map((i) => ({ at: i * 2.75 + (i > 0 ? -0.6 : 0.6), half: 0.92, sill: 1.9, foot: 5.4, sharp: 1.1 }));
  wall(m, set, -half, half, -0.6, () => LEDGE, [door, ...niches], 8);
  dressed(m, set, across, { ...door, sill: -0.6 }, 1.3, 1.3, 26);
  for (const niche of niches) dressed(m, set, across, niche, 0.55, 0.8, 14);
  const behind = (deep) => (u, y) => [u, y, face - deep];
  quad(m, behind(0.8)(-half, 1.5), behind(0.8)(half, 1.5), behind(0.8)(half, 8.4), behind(0.8)(-half, 8.4), [[0, 2], [24, 2], [24, 14], [0, 14]], [0.4, 0.4, 0.2, 0.2]);
  quad(m, behind(1.3)(-2.6, -0.6), behind(1.3)(2.6, -0.6), behind(1.3)(2.6, 8), behind(1.3)(-2.6, 8), [[UNJOINTED - 1, 0.5], [UNJOINTED - 1, 0.5], [UNJOINTED - 1, 0.5], [UNJOINTED - 1, 0.5]], [0.12, 0.12, 0.05, 0.05]);
}

// ---- what has fallen ---------------------------------------------------------------------

// A block knocked about: a rounded box of the half size `size` whose faces and corners are
// chipped, turned at random by `next`.
function stone(m, at, size, next) {
  const n = 5;
  const turn = [next() * TURN, (next() - 0.5) * 0.9, (next() - 0.5) * 0.9];
  const [c, s] = [Math.cos(turn[0]), Math.sin(turn[0])];
  const seed = [next() * 9, next() * 9, next() * 9];
  const lump = (p) => Math.sin(p[0] * 3.1 + seed[0]) * Math.sin(p[1] * 2.7 + seed[1]) * Math.sin(p[2] * 3.4 + seed[2]);
  const moved = (p) => {
    // Its corners are worn round, and a bite is out of some of them.
    const l = Math.hypot(...p);
    const round = 1 - 0.13 * Math.max(l - 1.1, 0) / 0.63;
    const k = round * (1 + 0.07 * lump(p) - 0.2 * Math.max(lump([p[0] * 0.6 + 2, p[1] * 0.6, p[2] * 0.6]) - 0.25, 0));
    let [x, y, z] = [p[0] * size[0] * k, p[1] * size[1] * k, p[2] * size[2] * k];
    [x, y] = [x * Math.cos(turn[1]) - y * Math.sin(turn[1]), x * Math.sin(turn[1]) + y * Math.cos(turn[1])];
    [y, z] = [y * Math.cos(turn[2]) - z * Math.sin(turn[2]), y * Math.sin(turn[2]) + z * Math.cos(turn[2])];
    return [at[0] + x * c - z * s, at[1] + y, at[2] + x * s + z * c];
  };
  for (const [u, v, w] of [[0, 1, 2], [1, 2, 0], [2, 0, 1]]) for (const side of [-1, 1]) {
    const spot = (i, j) => {
      const p = [0, 0, 0];
      p[u] = (i / n) * 2 - 1;
      p[v] = ((side > 0 ? j : n - j) / n) * 2 - 1;
      p[w] = side;
      return moved(p);
    };
    const first = m.open.length;
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
      const normal = unit(cross(sub(spot(i + 0.5, j), spot(i - 0.5, j)), sub(spot(i, j + 0.5), spot(i, j - 0.5))));
      const p = spot(i, j);
      point(m, p, normal, [UNJOINTED - 1, 0.5], 0.55 + 0.45 * Math.min(Math.max((p[1] - at[1]) / size[1] + 0.6, 0), 1));
    }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const k = first + j * (n + 1) + i;
      m.index.push(k, k + 1, k + n + 2, k, k + n + 2, k + n + 1);
    }
  }
}

function fallen(m) {
  const next = randomFrom(11);
  // Heaps along the foot of the broken wall, a scatter down the other side, and more before
  // the end wall. None comes further in than the ridge's sides.
  const heaps = [
    { x: 13, z: -16, wide: [1.5, 6.5], count: 46, tall: 1.5 }, { x: 13.3, z: -27, wide: [1.4, 3], count: 18, tall: 0.9 },
    { x: -13, z: -24, wide: [1.1, 14], count: 20, tall: 0.3 }, { x: 12.8, z: -1, wide: [0.9, 4], count: 10, tall: 0.4 },
    { x: 17.5, z: -14, wide: [2.6, 9], count: 34, tall: 1 }, { x: -7, z: -49.8, wide: [6, 1.6], count: 18, tall: 0.5 }, { x: 8, z: -49.8, wide: [5, 1.6], count: 18, tall: 0.6 },
  ];
  for (const { x, z, wide, count, tall } of heaps) {
    for (let i = 0; i < count; i++) {
      const [a, r] = [next() * TURN, next() ** 0.7];
      const big = 0.2 + 0.52 * next() ** 2.2;
      const size = [big * (1 + next() * 0.7), big * (0.6 + next() * 0.35), big * (0.7 + next() * 0.4)];
      const px = x + Math.cos(a) * r * wide[0];
      if (Math.abs(px) < 11.7 && z > -47) continue;
      stone(m, [px, (1 - r) ** 1.4 * tall * (0.4 + next()) - 0.1 + size[1] * 0.4, z + Math.sin(a) * r * wide[1]], size, next);
    }
  }
}

// ---- all of it ---------------------------------------------------------------------------

// Winds every triangle counter-clockwise as seen from the side its normals face, whichever
// way round the piece it belongs to was drawn.
function outwards(m) {
  const [p, n, index] = [m.position.data, m.normal.data, m.index.data];
  for (let i = 0; i < m.index.length; i += 3) {
    const [a, b, c] = [index[i] * 3, index[i + 1] * 3, index[i + 2] * 3];
    const [ux, uy, uz] = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]];
    const [vx, vy, vz] = [p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]];
    const way = (uy * vz - uz * vy) * (n[a] + n[b] + n[c]) + (uz * vx - ux * vz) * (n[a + 1] + n[b + 1] + n[c + 1]) + (ux * vy - uy * vx) * (n[a + 2] + n[b + 2] + n[c + 2]);
    if (way < 0) {
      const was = index[i + 1];
      index[i + 1] = index[i + 2];
      index[i + 2] = was;
    }
  }
}

// The way each point faces and how open it is, four signed bytes: as fine as rough stone shows.
function faced(m) {
  const [n, open] = [m.normal.data, m.open.data];
  const bytes = new Int8Array(m.open.length * 4);
  for (let i = 0; i < m.open.length; i++) {
    const long = Math.hypot(n[i * 3], n[i * 3 + 1], n[i * 3 + 2]) || 1;
    for (let k = 0; k < 3; k++) bytes[i * 4 + k] = Math.round((n[i * 3 + k] / long) * 127);
    bytes[i * 4 + 3] = Math.round(open[i] * 127);
  }
  return bytes;
}

// The whole nave: `{ position, facing, course, index }`, typed arrays ready to draw.
// Worked out once and kept.
let made = null;
export function naveStone() {
  if (made) return made;
  const m = heap();
  const near = pier(1);
  const far = pier(0.65);
  const up = riser();
  const whole = heap();
  bay(whole, -1, 0);
  for (let k = 0; k <= NAVE.piers; k++) {
    const z = k === NAVE.piers ? NAVE.west + 0.9 : pierAt(k);
    for (const side of [-1, 1]) {
      lay(m, k < FAR ? near : far, side * (NAVE.half + NAVE.thick / 2 - 0.05), 0, z, side > 0);
      if (side < 0 || standsTo(1, z) > NAVE.spring + 0.5) lay(m, up, side * NAVE.half, 0, z, side > 0);
    }
    if (k < NAVE.piers) for (const side of [-1, 1]) {
      const middle = z - NAVE.bay / 2;
      if (side < 0 || !brokenBy(middle)) lay(m, whole, 0, 0, middle, side > 0);
      else bay(m, side, middle);
    }
  }
  vault(m);
  endWall(m);
  rose(m);
  fallen(m);
  outwards(m);
  made = {
    position: m.position.done(), facing: faced(m), course: m.course.done(), index: m.index.done(),
  };
  return made;
}

// The glass of the lancets, as flat panes behind their openings: `{ position, pane, bay }`,
// `pane` where a point is in its light (-1 to 1 across, and world units up from the sill) and
// `bay` whose light it shows. The left wall's tall lights kept theirs; the right's are open.
export function naveGlass() {
  const position = [];
  const pane = [];
  const bays = [];
  for (let k = 0; k < NAVE.piers; k++) {
    for (const side of [-1, 1]) {
      const z = pierAt(k) - NAVE.bay / 2;
      const put = (x, light) => {
        const top = light.foot + archAt(0, light.half, light.sharp);
        const w = light.half * 1.05;
        const at = (u, y) => [x, y, z + (side < 0 ? -(light.at + u) : light.at + u)];
        const corners = [[-w, light.sill], [w, light.sill], [w, top], [-w, top]];
        for (const i of [0, 1, 2, 0, 2, 3]) {
          const [u, y] = corners[i];
          position.push(...at(u, y));
          pane.push(u / light.half, y - light.sill);
          bays.push(k + (side < 0 ? 0 : NAVE.piers));
        }
      };
      for (const light of LOW) put(side * (NAVE.aisle + 0.6), light);
      if (side < 0) for (const light of TALL) put(side * (NAVE.half + 0.85), light);
    }
  }
  return { position: Float32Array.from(position), pane: Float32Array.from(pane), bay: Float32Array.from(bays) };
}
