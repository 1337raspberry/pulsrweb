// Columns of basalt, as cooling lava cracks into them: prisms of five to seven sides that
// fit each other all but exactly, cut across by joints into drums, their edges chipped and
// their faces ribbed where the cracks advanced a little at a time. Everything here is
// geometry in plain arrays, with nothing of three.js in it, so that it can be worked out
// away from the page and checked in tests.
//
// The columns fit because they are the cells round a scatter of points (a Voronoi diagram),
// and the scatter repeats: one tile of it holds every shape there is, and tiles laid side by
// side fit as the cells inside one do. So a few shapes, each drawn many times, pave a whole
// coast. A column is made of pieces, stood on each other: a top, and as many lengths of
// shaft under it as are in sight.
//
// Lengths are in world units.

// How wide a column is, on average, from face to face, and how many columns a tile is
// across and along (an even number along, or the tiles would not fit).
export const WIDE = 1.02;
const ACROSS = 4;
const ALONG = 6;
export const TILE = [ACROSS * WIDE, ALONG * WIDE * (Math.sqrt(3) / 2)];
export const SHAPES = ACROSS * ALONG;
// How far each point of the scatter is off an even honeycomb, in widths, and how far each
// is then moved towards the middle of its own cell, which evens out the slivers.
const SCATTER = 0.36;
const EVENED = 0.45;

// The pieces: how long a top and a length of shaft are.
export const LONG = { top: 6, shaft: 8 };
// Half the crack between two columns, and how far the upright edges are worn round.
const CRACK = 0.024;
const WORN = 0.06;
// A side shorter than this is no side.
const SHORTEST = 0.14;
// The rim of a top is worn round over this much, and its middle is dished or domed by up
// to half of this.
const RIM = 0.06;
const DISH = 0.3;
// The joints: the least there is between one and the next and how much more there may be,
// how deep and how wide a joint's groove is (each from, to; no deeper than the
// edges are worn round, or it would turn them inside out), and how far the drums either
// side of one are out of line.
const DRUM = [0.6, 2];
const GROOVE = { deep: [0.022, 0.05], wide: [0.022, 0.045] };
const SLIPPED = 0.035;
// The relief on a column's faces: bands across it, each `[how many to a world unit up it,
// how deep]`, then roughness, each `[how many to a world unit, how deep]`; and how deep the
// largest chips off its edges go, and how far from a joint they reach.
const BANDS = [[5.5, 0.022], [13, 0.01]];
const ROUGH = [[0.5, 0.04], [2.6, 0.018], [7.5, 0.01]];
const CHIP = { deep: 0.13, reach: 0.17 };
// The relief is eased to nothing this far from where one piece meets the next, so that any
// piece fits any other of the same shape.
const MEETS = 0.35;
// How finely a piece is modelled: the most between two points round it, and up it, in
// world units, and how many rings of points its top has.
const FINE = { round: 0.065, up: 0.08, rings: 13 };

// A run of numbers from 0 to 1 that is always the same for the same `seed`.
export function randoms(seed) {
  let a = (seed * 0x9e3779b1) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const mixed = (a, b, t) => a + (b - a) * t;
const eased = (from, to, x) => {
  const t = Math.min(Math.max((x - from) / (to - from), 0), 1);
  return t * t * (3 - 2 * t);
};

// Smooth noise, -1 to 1: a value at each whole point, from a table of them.
const VALUES = (() => {
  const next = randoms(77);
  return Float32Array.from({ length: 4096 }, () => next() * 2 - 1);
})();
const valueAt = (x, y, z) => VALUES[(Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) & 4095];
export function noise(x, y, z) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
  let u = x - X, v = y - Y, w = z - Z;
  u *= u * (3 - 2 * u);
  v *= v * (3 - 2 * v);
  w *= w * (3 - 2 * w);
  const near = mixed(mixed(valueAt(X, Y, Z), valueAt(X + 1, Y, Z), u), mixed(valueAt(X, Y + 1, Z), valueAt(X + 1, Y + 1, Z), u), v);
  const far = mixed(mixed(valueAt(X, Y, Z + 1), valueAt(X + 1, Y, Z + 1), u), mixed(valueAt(X, Y + 1, Z + 1), valueAt(X + 1, Y + 1, Z + 1), u), v);
  return mixed(near, far, w);
}

// The part of the polygon `corners` that is nearer the point `a` than the point `b`.
function nearer(corners, a, b) {
  const nx = b[0] - a[0], nz = b[1] - a[1];
  const most = (b[0] ** 2 + b[1] ** 2 - a[0] ** 2 - a[1] ** 2) / 2;
  const kept = [];
  corners.forEach((p, i) => {
    const q = corners[(i + 1) % corners.length];
    const dp = p[0] * nx + p[1] * nz - most;
    const dq = q[0] * nx + q[1] * nz - most;
    if (dp <= 0) kept.push(p);
    if (dp < 0 !== dq < 0) {
      const t = dp / (dp - dq);
      kept.push([mixed(p[0], q[0], t), mixed(p[1], q[1], t)]);
    }
  });
  return kept;
}

// The shapes of one tile, as looked down on: each `{ at, corners }`, the place of its
// point in the tile (x, z), and its corners about that point, in order from x towards z.
let shapes = null;
export function columnShapes() {
  if (shapes) return shapes;
  const next = randoms(5);
  let points = [];
  for (let row = 0; row < ALONG; row++) {
    for (let n = 0; n < ACROSS; n++) {
      points.push([
        (n + (row % 2) / 2 + (next() - 0.5) * SCATTER * 2) * WIDE,
        (row * (Math.sqrt(3) / 2) + (next() - 0.5) * SCATTER * 2) * WIDE,
      ]);
    }
  }
  const around = (at) => {
    let corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => [at[0] + x * 3 * WIDE, at[1] + z * 3 * WIDE]);
    for (const p of points) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const b = [p[0] + i * TILE[0], p[1] + j * TILE[1]];
      if (Math.hypot(b[0] - at[0], b[1] - at[1]) > 1e-6) corners = nearer(corners, at, b);
    }
    return corners;
  };
  points = points.map((at) => {
    const corners = around(at);
    let area = 0, x = 0, z = 0;
    corners.forEach((p, i) => {
      const q = corners[(i + 1) % corners.length];
      const part = p[0] * q[1] - q[0] * p[1];
      area += part;
      x += (p[0] + q[0]) * part;
      z += (p[1] + q[1]) * part;
    });
    return [mixed(at[0], x / (3 * area), EVENED), mixed(at[1], z / (3 * area), EVENED)];
  });
  shapes = points.map((at) => ({ at, corners: around(at).map(([x, z]) => [x - at[0], z - at[1]]) }));
  return shapes;
}

// The outline of the shape `corners`, drawn in by half a crack, its corners worn round:
// points no more than `apart` from each other, or only those that hold its shape where
// `apart` is null. Each is `[x, z, nx, nz, edge]`: where it is, the way out of the column
// there, and how near a corner it is, 0 to 1.
function outlineOf(whole, apart) {
  // A side too short to be drawn in by the crack is left out, its two corners made one.
  const corners = whole.map((p) => p.slice());
  for (let i = corners.length - 1; i >= 0 && corners.length > 4; i--) {
    const p = corners[i], q = corners[(i + 1) % corners.length];
    if (Math.hypot(q[0] - p[0], q[1] - p[1]) > SHORTEST) continue;
    q[0] = (p[0] + q[0]) / 2;
    q[1] = (p[1] + q[1]) / 2;
    corners.splice(i, 1);
  }
  const count = corners.length;
  const sides = corners.map((p, i) => {
    const q = corners[(i + 1) % count];
    const long = Math.hypot(q[0] - p[0], q[1] - p[1]);
    // The corners run from x towards z, so the way out of a side is to its right.
    return { x: (q[0] - p[0]) / long, z: (q[1] - p[1]) / long, nx: (q[1] - p[1]) / long, nz: -(q[0] - p[0]) / long, long };
  });
  // Each corner drawn in along both its sides.
  const inner = corners.map((p, i) => {
    const a = sides[(i + count - 1) % count], b = sides[i];
    const turn = a.x * b.z - a.z * b.x;
    const slide = (CRACK * (1 - (a.nx * b.nx + a.nz * b.nz))) / Math.max(turn, 0.05);
    return [p[0] - a.nx * CRACK - a.x * slide, p[1] - a.nz * CRACK - a.z * slide];
  });
  const points = [];
  for (let i = 0; i < count; i++) {
    const a = sides[(i + count - 1) % count], b = sides[i];
    const p = inner[i];
    const cut = Math.min(WORN, a.long * 0.3, b.long * 0.3);
    const from = [p[0] - a.x * cut, p[1] - a.z * cut];
    const to = [p[0] + b.x * cut, p[1] + b.z * cut];
    const steps = apart ? 4 : 1;
    for (let n = 0; n <= steps; n++) {
      const t = n / steps;
      const x = mixed(mixed(from[0], p[0], t), mixed(p[0], to[0], t), t);
      const z = mixed(mixed(from[1], p[1], t), mixed(p[1], to[1], t), t);
      const nx = mixed(a.nx, b.nx, t), nz = mixed(a.nz, b.nz, t);
      const size = Math.hypot(nx, nz);
      // A plain outline is all corners, which would mark its whole faces as edges.
      points.push([x, z, nx / size, nz / size, apart ? 1 : 0]);
    }
    if (!apart) continue;
    const q = inner[(i + 1) % count];
    const next = sides[(i + 1) % count];
    const end = Math.min(WORN, b.long * 0.3, next.long * 0.3);
    const last = [q[0] - b.x * end, q[1] - b.z * end];
    const long = Math.hypot(last[0] - to[0], last[1] - to[1]);
    const pieces = Math.max(1, Math.round(long / apart));
    for (let n = 1; n < pieces; n++) {
      const t = n / pieces;
      const off = Math.min(t, 1 - t) * long;
      points.push([mixed(to[0], last[0], t), mixed(to[1], last[1], t), b.nx, b.nz, Math.exp(-off / 0.09)]);
    }
  }
  return points;
}

// The joints of a piece `long` from top to bottom, from the top down: each `{ y, deep,
// wide }`, with the drum over each out of line by `slip` (x, z). A piece ends at a joint.
function jointsOf(kind, next) {
  const long = LONG[kind];
  const joint = (y, slip) => ({ y, deep: mixed(...GROOVE.deep, next()), wide: mixed(...GROOVE.wide, next()), slip });
  const out = () => [(next() - 0.5) * 2 * SLIPPED, (next() - 0.5) * 2 * SLIPPED];
  const met = { deep: GROOVE.deep[1], wide: GROOVE.wide[1] };
  const joints = kind === 'shaft' ? [{ y: 0, slip: [0, 0], ...met }] : [];
  let y = kind === 'shaft' ? 0 : -0.2;
  for (;;) {
    y -= DRUM[0] + DRUM[1] * next() ** 1.7;
    if (y < -long + DRUM[0]) break;
    joints.push(joint(y, out()));
  }
  joints.push({ y: -long, slip: out(), ...met });
  return joints;
}

// One piece of a column as triangles: `kind` 'top' or 'shaft', of the shape `number` in
// the tile, its upper end at y 0 (a top's middle a little above or below it) and its axis
// the shape's own point. `detail` is how finely: 1 is all of it, 2 has twice as many
// points each way; 'light' keeps the prism, its worn edges and its joints, in a few
// hundred triangles; and 'far' the prism alone, with no cracks marked, as it has no points between its ends. Gives `{ position, normal, uv, index }`:
// `uv` holds how deep in a crack or a joint each point is, 0 to 1, and how far down the
// piece it is.
export function columnPiece(kind, number, detail = 1) {
  const { corners } = columnShapes()[number];
  const next = randoms(number * 2 + (kind === 'top' ? 100 : 101));
  const joints = jointsOf(kind, next);
  const dish = (next() - 0.5) * DISH;
  const long = LONG[kind];
  const rough = typeof detail === 'number';
  const outline = outlineOf(corners, rough ? FINE.round / detail : null);
  const around = outline.length;
  const seed = number * 17.3 + (kind === 'top' ? 0 : 400);

  // The rows of points down the piece's side.
  const ys = [];
  const start = kind === 'top' ? -RIM : 0;
  if (detail === 'far') ys.push(start, -long);
  else {
    if (rough) {
      const rows = Math.ceil(((long + start) / FINE.up) * detail);
      for (let n = 0; n <= rows; n++) ys.push(start - ((long + start) * n) / rows);
    } else ys.push(start);
    for (const { y, wide } of joints) for (const off of rough ? [-1.6, -0.6, 0, 0.6, 1.6] : [-1.7, 0, 1.7]) {
      const at = y + off * wide;
      if (at <= start && at >= -long) ys.push(at);
    }
    ys.sort((a, b) => b - a);
  }
  const rows = ys.filter((y, n) => n === 0 || ys[n - 1] - y > 1e-3);

  // How far in from its outline the side is at the outline's point `p` and the height `y`,
  // how far its drum is out of line there, and how deep in a joint it is.
  const side = (p, y) => {
    let over = 0;
    while (over < joints.length - 1 && y < joints[over].y) over++;
    // The joint under this point and the one over it.
    const below = joints[over];
    const above = over > 0 ? joints[over - 1] : null;
    let groove = 0, gap = Infinity;
    for (const joint of [below, above]) {
      if (!joint) continue;
      const off = Math.abs(y - joint.y);
      groove = Math.max(groove, joint.deep * Math.exp(-((off / joint.wide) ** 2)));
      gap = Math.min(gap, off);
    }
    const ends = Math.min(eased(0, MEETS, y + long), kind === 'top' ? 1 : eased(0, MEETS, -y));
    const [x, z, , , edge] = p;
    let deep = 0;
    if (rough) {
      for (const [many, far] of BANDS) deep += noise(seed, y * many, (Math.atan2(p[3], p[2]) + 4) * 0.8) * far;
      for (const [many, far] of ROUGH) deep += noise(x * many + seed, y * many, z * many) * far;
      // Chips off the edges, most where a joint crosses one.
      const chipped = eased(0.1, 0.75, noise(x * 1.9 + seed, Math.round(y * 0.7) * 5.1, z * 1.9 + 9));
      deep += chipped * CHIP.deep * Math.exp(-gap / CHIP.reach) * (0.25 + 0.75 * edge);
      deep += edge * 0.05 * eased(0, 0.8, noise(x * 3 + seed, y * 1.7, z * 3));
      deep *= ends;
    }
    // Over a joint the drum is out of line one way, under it another.
    return { deep: detail === 'far' ? 0 : deep + groove, slip: below.slip, held: ends, crack: detail === 'far' ? 0 : Math.max(groove / GROOVE.deep[1], edge * 0.35) };
  };

  const position = [];
  const uv = [];
  const put = (x, y, z, crack, down) => {
    position.push(x, y, z);
    uv.push(crack, down);
  };
  // The top: rings of points out from its middle to its rim, then down round the rim.
  let rings = 0;
  if (kind === 'top') {
    const inner = rough ? Array.from({ length: Math.round(FINE.rings * detail) }, (_, n) => ((n + 1) / Math.round(FINE.rings * detail)) ** 0.8) : [detail === 'far' ? 1 : 0.86];
    const broken = next() * 2 * Math.PI;
    const crown = (x, z, r) => {
      let y = dish * (r * r - 1) * 0.5;
      if (!rough) return y;
      y += noise(x * 1.6 + seed, 3, z * 1.6) * 0.035 + noise(x * 5 + seed, 7, z * 5) * 0.011 + noise(x * 14 + seed, 11, z * 14) * 0.004;
      // A flake gone from one side of it.
      const flaked = x * Math.cos(broken) + z * Math.sin(broken) - 0.16 + noise(x * 3, seed, z * 3) * 0.12;
      return y - 0.05 * eased(0, 0.07, flaked);
    };
    put(0, crown(0, 0, 0), 0, 0, 0);
    const edgeOf = (p) => {
      const { deep, slip, held } = side(p, -RIM);
      return [p[0] - p[2] * deep + slip[0] * held, p[1] - p[3] * deep + slip[1] * held];
    };
    const wear = (p) => (rough ? RIM * (1 + 1.1 * eased(0.05, 0.7, noise(p[0] * 2.4 + seed, 21, p[1] * 2.4))) : RIM);
    const rims = outline.map((p) => ({ at: edgeOf(p), wear: wear(p) }));
    for (const r of inner) {
      outline.forEach((p, i) => {
        const { at, wear: worn } = rims[i];
        const x = (at[0] - p[2] * worn) * r, z = (at[1] - p[3] * worn) * r;
        put(x, crown(x, z, r), z, 0, 0);
      });
      rings++;
    }
    const curve = rough ? [0.3, 0.62] : [];
    for (const t of curve) {
      outline.forEach((p, i) => {
        const { at, wear: worn } = rims[i];
        const a = (t * Math.PI) / 2;
        const x = at[0] - p[2] * worn * (1 - Math.sin(a)), z = at[1] - p[3] * worn * (1 - Math.sin(a));
        put(x, mixed(crown(x, z, 1), -RIM, 1 - Math.cos(a)), z, t * 0.2, 0);
      });
      rings++;
    }
  }
  for (const y of rows) {
    for (const p of outline) {
      const { deep, slip, held, crack } = side(p, y);
      put(p[0] - p[2] * deep + slip[0] * held, y, p[1] - p[3] * deep + slip[1] * held, crack, -y);
    }
    rings++;
  }

  // The triangles, counter-clockwise seen from outside, and each point's normal from the
  // points on either side of it round the column and up it.
  const middle = kind === 'top' ? 1 : 0;
  const at = (ring, i) => middle + ring * around + ((i + around) % around);
  const index = [];
  if (middle) for (let i = 0; i < around; i++) index.push(0, at(0, i + 1), at(0, i));
  for (let ring = 0; ring < rings - 1; ring++) {
    for (let i = 0; i < around; i++) {
      const a = at(ring, i), b = at(ring, i + 1), c = at(ring + 1, i), d = at(ring + 1, i + 1);
      index.push(a, b, c, c, b, d);
    }
  }
  const normal = new Float32Array(position.length);
  const step = (a, b) => [position[b * 3] - position[a * 3], position[b * 3 + 1] - position[a * 3 + 1], position[b * 3 + 2] - position[a * 3 + 2]];
  for (let ring = 0; ring < rings; ring++) {
    for (let i = 0; i < around; i++) {
      const v = at(ring, i);
      const over = ring > 0 ? at(ring - 1, i) : middle ? 0 : v;
      const under = ring < rings - 1 ? at(ring + 1, i) : v;
      const r = step(at(ring, i - 1), at(ring, i + 1));
      const d = step(over, under);
      const n = [r[1] * d[2] - r[2] * d[1], r[2] * d[0] - r[0] * d[2], r[0] * d[1] - r[1] * d[0]];
      const size = Math.hypot(...n) || 1;
      normal.set([n[0] / size, n[1] / size, n[2] / size], v * 3);
    }
  }
  if (middle) normal.set([0, 1, 0], 0);
  return { position: new Float32Array(position), normal, uv: new Float32Array(uv), index: new Uint32Array(index) };
}
