// The lie of the causeway: an inlet of the sea between two shores of basalt columns, how
// high every column stands, and maps of the whole for shaders to read. On the left the
// columns step up from the water to a cliff; on the right they lie as a pavement in low
// terraces that runs down under the sea; and stacks stand off beyond the inlet's mouth.
// Plain arithmetic, so that it can be worked out away from the page and checked in tests.
//
// Lengths are in world units: x across the inlet, z along it, less going out to sea, and
// the still sea's surface at y 0.
import { LONG, SHAPES, TILE, columnShapes, noise, randoms } from './basalt.js';
import { toHalf } from './noise-tables.js';

// The way to the sun: low, beyond the inlet's mouth and to the right, so that it rakes
// along the cliff.
export const SUN = (() => {
  const sun = [0.272, 0.103, -0.957];
  const size = Math.hypot(...sun);
  return sun.map((part) => part / size);
})();

// Where columns are looked for.
const FROM = [-52, -205];
const TO = [58, 34];
// The sea's bed, where a column's foot is lost to sight.
const BED = -1.7;
// A column that would stand lower than this is left out.
const LEAST = -0.55;
// The edges of the inlet at the ridge's middle: how far each is from x 0.
const HALF = { left: 12.2, right: 12.8 };
// The stacks: where each stands, how wide and how high it is.
const STACKS = [
  { at: [-15, -128], wide: 7.5, high: 27 },
  { at: [-25, -150], wide: 9, high: 34 },
  { at: [2.5, -168], wide: 5.2, high: 21 },
  { at: [31, -118], wide: 6, high: 17 },
  { at: [22.5, -98], wide: 3, high: 7.5 },
  { at: [18, -182], wide: 6.5, high: 15 },
];
// The columns whose feet are in the inlet, as many world units back from its edge as this
// and between these places along it, are played by the music.
const PLAYED = { deep: 3.4, from: 9, to: -66 };

const ease = (from, to, x) => {
  const t = Math.min(Math.max((x - from) / (to - from), 0), 1);
  return t * t * (3 - 2 * t);
};

// The inlet's two edges at the world z.
export const leftAt = (z) => -HALF.left - 1.5 * Math.sin(z * 0.075 + 0.6) - 0.8 * Math.sin(z * 0.19 + 2) + 5 * ease(-70, -112, z);
export const rightAt = (z) => HALF.right + 1.6 * Math.sin(z * 0.06 + 2.2) + 0.9 * Math.sin(z * 0.17) + 7 * ease(-52, -90, z);

// How high the columns stand about the world x, z before each goes its own way, or null
// where there are none.
export function risesTo(x, z) {
  const rough = noise(x * 0.17, 3, z * 0.17);
  const broad = noise(x * 0.055 + 9, 5, z * 0.055);
  // The cliff, behind a ledge of broken steps, falling away towards the open sea.
  const inland = leftAt(z) - x + rough * 1.6;
  if (inland > -0.5 && x < 0) {
    const last = ease(-122, -100, z);
    const ledge = 0.35 + 2.1 * ease(0, 4.5, inland);
    const wall = ease(4.2, 7.4, inland + broad * 1.5) * (17.5 + broad * 5 + 5 * ease(-10, -80, z) + 2.4 * ease(9, 20, inland));
    const high = (ledge + wall) * last - 2.2 * (1 - last);
    if (high > LEAST) return high;
  }
  // The pavement, in terraces, a low cliff behind it, going under the sea at its far end.
  const over = x - rightAt(z) + rough * 1.8;
  if (over > -0.5 && x > 0) {
    const last = ease(-96, -44, z);
    const high = 0.25 + 3.4 * (1 - Math.exp(-over / 12)) + broad * 1.6 * ease(1, 8, over) + 4 * ease(24, 31, over + broad * 4);
    const sunk = high * last - 2.4 * (1 - last);
    if (sunk > LEAST) return sunk;
  }
  for (const { at, wide, high } of STACKS) {
    const out = Math.hypot(x - at[0], z - at[1]) / wide + rough * 0.14;
    if (out < 1.35) return high * (1 - ease(0.72, 1.05, out)) * (1 + broad * 0.15) + 1.8 * (1 - ease(1, 1.35, out)) - 0.5;
  }
  return null;
}

// How far the point x, z of the even paving is carried, so that the columns' sizes and
// the ways they are turned vary from place to place: smooth, so neighbours still fit.
const carried = (x, z) => [
  0.62 * Math.sin(0.29 * x + 0.16 * z + 0.5) + 0.34 * Math.sin(-0.24 * x + 0.47 * z + 2),
  0.62 * Math.sin(0.18 * x - 0.31 * z + 1.7) + 0.34 * Math.sin(0.5 * x + 0.21 * z + 4),
];
const STEP = 0.01;
// Neighbours stand in groups whose heights are this far apart.
const STEPS = 0.5;

// Every column: `{ x, z, high, shape, turn, lean, by, played, side }`, where it stands
// and the height of its top; which of the tile's shapes it is; the four numbers of the
// map from the shape as drawn to its place, x then z; how far it leans to x and to z for
// each unit up; a number of its own from 0 to 1; where along the inlet it is played by the
// music, from 0 near to 1 far, or null; and how many lengths of shaft are in sight under it.
export function columns() {
  const work = settingOut();
  let step = work.next();
  while (!step.done) step = work.next();
  return step.value;
}

// The same worked out a little at a time: it stops every so often, for whatever drives it
// to go on when there is time, and gives the columns at its end.
export function* settingOut() {
  const shapes = columnShapes();
  const all = [];
  const bins = new Map();
  const key = (x, z) => Math.floor(x / 2) * 4096 + Math.floor(z / 2);
  for (let i = Math.floor(FROM[0] / TILE[0]); i * TILE[0] < TO[0]; i++) {
    for (let j = Math.floor(FROM[1] / TILE[1]); j * TILE[1] < TO[1]; j++) {
      for (let shape = 0; shape < SHAPES; shape++) {
        const px = i * TILE[0] + shapes[shape].at[0];
        const pz = j * TILE[1] + shapes[shape].at[1];
        const [mx, mz] = carried(px, pz);
        const x = px + mx, z = pz + mz;
        const rise = risesTo(x, z);
        if (rise === null) continue;
        const next = randoms(((i + 500) * 1000 + j + 500) * 32 + shape);
        const by = next();
        // Neighbours stand in groups at one height, a few of them out of step, more so
        // where the coast is broken up near the water.
        const group = Math.round((rise + noise(px * 0.42, 1, pz * 0.42) * (x > 0 && z > -90 ? 0.6 : 1.15)) / STEPS) * STEPS;
        const out = (next() - 0.5) * 0.2 + (next() < 0.13 ? (next() - 0.62) * 1.4 : 0);
        const high = group + out;
        if (high < LEAST) continue;
        const [ax, az] = carried(px + STEP, pz), [bx, bz] = carried(px, pz + STEP);
        const column = {
          x, z, high, shape, by, played: null, side: Math.sign(x), lengths: 0,
          turn: [1 + (ax - mx) / STEP, (az - mz) / STEP, (bx - mx) / STEP, 1 + (bz - mz) / STEP],
          lean: [0.05 * Math.sin(z * 0.045 + 1) + 0.02 * Math.sin(x * 0.3 + z * 0.11), 0.045 * Math.sin(z * 0.06 + x * 0.05)],
        };
        const back = x < 0 ? leftAt(z) - x : x - rightAt(z);
        if (back < PLAYED.deep && z < PLAYED.from && z > PLAYED.to && high < 4) column.played = (PLAYED.from - z) / (PLAYED.from - PLAYED.to);
        all.push(column);
        const bin = key(x, z);
        if (!bins.has(bin)) bins.set(bin, []);
        bins.get(bin).push(column);
      }
    }
    yield;
  }
  // How far down each is in sight: to the lowest of those round it, or to the sea's bed
  // where it stands at an edge.
  const round = new Array(6);
  let count = 0;
  for (const column of all) {
    if (++count % 500 === 0) yield;
    round.fill(null);
    let lowest = Infinity;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      for (const other of bins.get(key(column.x + i * 2, column.z + j * 2)) ?? []) {
        if (other === column) continue;
        const dx = other.x - column.x, dz = other.z - column.z;
        if (dx * dx + dz * dz > 1.5 ** 2) continue;
        // It hides the side towards it, a sixth of the way round, down to its own top.
        const way = Math.floor((Math.atan2(dz, dx) / (2 * Math.PI)) * 6 + 6.5) % 6;
        lowest = Math.min(lowest, other.high);
        round[way] = other.high;
      }
    }
    // With no neighbour on two sides of it or more, it stands at an edge.
    const foot = round.filter((side) => side === null).length > 1 ? BED : lowest;
    const seen = column.high - foot - LONG.top + 0.3;
    column.lengths = Math.max(0, Math.ceil(seen / LONG.shaft));
  }
  return all;
}

// The matrix that puts a piece of `column` in its place, sixteen numbers, column by
// column, into `out` from `at`: its upper end `down` under the column's top, and the whole
// raised by `lift`.
export function placed(column, down, lift, out, at) {
  const { x, z, high, turn, lean } = column;
  out[at] = turn[0]; out[at + 1] = 0; out[at + 2] = turn[1]; out[at + 3] = 0;
  out[at + 4] = lean[0]; out[at + 5] = 1; out[at + 6] = lean[1]; out[at + 7] = 0;
  out[at + 8] = turn[2]; out[at + 9] = 0; out[at + 10] = turn[3]; out[at + 11] = 0;
  // A column leans about the sea's level, so that the inlet's edge stays where it is.
  const y = high - down + lift;
  out[at + 12] = x + lean[0] * y; out[at + 13] = y; out[at + 14] = z + lean[1] * y; out[at + 15] = 1;
}

// The maps: a picture of the coast from over it, `across` by `along` points `CELL` apart,
// from the corner `MAP_FROM`. Each point holds, as half floats: the height under which the
// sun is kept off there by what stands towards it; the height of the column there, or the
// sea's bed; how much of the ground just round it is column, 0 to 1; and the height of the
// coast for some way round.
export const CELL = 0.2;
export const MAP_FROM = [-52, -200];
export const MAP_SIZE = [550, 1160];
// How far round the last two look, in world units.
const NEAR = 0.9;
const WIDE_ROUND = 3.2;

// Softens `from` (`across` by `along`) over `far` points each way, three times over, which
// comes close to a bell curve.
function soften(from, across, along, far) {
  let a = Float32Array.from(from);
  let b = new Float32Array(a.length);
  const pass = (count, step, lines, line) => {
    for (let n = 0; n < lines; n++) {
      let sum = 0;
      const at = (i) => n * line + Math.min(Math.max(i, 0), count - 1) * step;
      for (let i = -far; i <= far; i++) sum += a[at(i)];
      for (let i = 0; i < count; i++) {
        b[at(i)] = sum / (far * 2 + 1);
        sum += a[at(i + far + 1)] - a[at(i - far)];
      }
    }
    [a, b] = [b, a];
  };
  for (let n = 0; n < 3; n++) {
    pass(across, 1, along, across);
    pass(along, across, across, 1);
  }
  return a;
}

export function siteMaps(all = columns()) {
  const [across, along] = MAP_SIZE;
  const high = new Float32Array(across * along).fill(BED);
  const near = new Float32Array(across * along).fill(0.95 ** 2);
  // Each point goes to the nearest column.
  for (const column of all) {
    const ci = (column.x - MAP_FROM[0]) / CELL, cj = (column.z - MAP_FROM[1]) / CELL;
    const reach = 6;
    for (let j = Math.max(0, Math.ceil(cj - reach)); j <= Math.min(along - 1, cj + reach); j++) {
      for (let i = Math.max(0, Math.ceil(ci - reach)); i <= Math.min(across - 1, ci + reach); i++) {
        const off = ((i - ci) ** 2 + (j - cj) ** 2) * CELL * CELL;
        const at = j * across + i;
        if (off < near[at]) {
          near[at] = off;
          high[at] = column.high;
        }
      }
    }
  }
  // The shadow's top at each point follows from the row of points towards the sun: what
  // stands there, or the shadow that lies there, less what the sun drops over the step.
  const shadow = new Float32Array(across * along).fill(BED);
  const drift = SUN[0] / Math.abs(SUN[2]);
  const drop = (CELL * SUN[1]) / Math.abs(SUN[2]);
  for (let j = 1; j < along; j++) {
    for (let i = 0; i < across; i++) {
      const from = Math.min(i + drift, across - 1);
      const a = Math.floor(from), t = from - a;
      const p = (j - 1) * across + a, q = Math.min(a + 1, across - 1) + (j - 1) * across;
      const over = Math.max(high[p], shadow[p]) * (1 - t) + Math.max(high[q], shadow[q]) * t;
      shadow[j * across + i] = Math.max(BED, over - drop);
    }
  }
  const solid = soften(high.map((y) => (y > BED ? 1 : 0)), across, along, Math.round(NEAR / CELL / 1.7));
  const round = soften(high, across, along, Math.round(WIDE_ROUND / CELL / 1.7));
  const out = new Uint16Array(across * along * 4);
  for (let n = 0; n < across * along; n++) {
    out[n * 4] = toHalf(shadow[n]);
    out[n * 4 + 1] = toHalf(high[n]);
    out[n * 4 + 2] = toHalf(solid[n]);
    out[n * 4 + 3] = toHalf(round[n]);
  }
  return out;
}

// The crests of the waves: each stands higher by up to this share of its height, here and
// there along it, so that a loud band is a sea running and not a level table. Nothing is
// ever lowered. The rises are waves of their own, each how many radians it turns to a
// world unit across the inlet and along it, and to a second, and its share of the whole.
export const CREST = 0.36;
export const CRESTS = [
  [2.05, 0.31, 0.9, 0.36],
  [-1.27, 0.52, 0.63, 0.26],
  [3.7, -0.64, -1.15, 0.2],
  [6.1, 1.3, 1.9, 0.11],
  [-9.3, 1.9, 2.7, 0.07],
];
// How much higher the water stands at the world point `x`, `z`, `seconds` in, as a share of
// what the music alone makes it, 1 or more.
export const crestedAt = (x, z, seconds) => {
  let sum = 0;
  for (const [across, back, fast, share] of CRESTS) sum += Math.sin(x * across + z * back + seconds * fast) * share;
  return 1 + CREST * (0.5 + sum / 2);
};
