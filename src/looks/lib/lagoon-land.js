// The land that stands in the lagoon: rocks awash, sea stacks and islands with a beach round
// them, all cut in broad flat faces, as a cartoon's or a woodblock's are, with a few
// flat-topped pines on them. Plain arithmetic: the scene sets them out, a line style paints
// them in its own way (see line-ink.js), and the sea knows how far off they are from a map.
import { BufferAttribute, BufferGeometry, ClampToEdgeWrapping, DataTexture, HalfFloatType, DataUtils, LinearFilter, RedFormat } from 'three/webgpu';
import { randomFrom } from './random.js';

// What a face is made of, as the geometry's `coat` tells it.
export const COATS = { rock: 0, sand: 1, grass: 2, leaf: 3, bark: 4 };
// How far under the water the land's foot is.
const FOOT = -1.6;

// Each piece of land: what `kind` it is, where it stands (`at`, x and z), how `wide` it is
// (its radius at the water, give or take), how `high`, the `seed` its shape is made from,
// and how many `pines` stand on it.
export const LANDS = [
  // Rocks awash, close to.
  { kind: 'rock', at: [-9.4, 2.2], wide: 1.5, high: 1.25, seed: 5 },
  { kind: 'rock', at: [-6.9, 3.5], wide: 0.75, high: 0.5, seed: 9 },
  { kind: 'rock', at: [10.4, 1.2], wide: 1.05, high: 0.8, seed: 14 },
  // Stacks to the right, the taller with pines on it.
  { kind: 'stack', at: [22.5, -44], wide: 4, high: 11.5, seed: 21, pines: 3 },
  { kind: 'stack', at: [30, -50], wide: 2.9, high: 8, seed: 33, pines: 1 },
  { kind: 'rock', at: [16.6, -38], wide: 1.7, high: 1.9, seed: 8 },
  // An island with a beach to the left, and one beyond it.
  { kind: 'island', at: [-33, -72], wide: 17, high: 9.5, seed: 41, pines: 7 },
  { kind: 'stack', at: [-15.5, -62], wide: 2.3, high: 6, seed: 57 },
  { kind: 'island', at: [33, -135], wide: 24, high: 10, seed: 72, pines: 6 },
];

// The height of a kind's outline, as shares of its own height, against its width there, as
// shares of its width at the water; and what coats it above each step.
const OUTLINES = {
  rock: [[0, 1], [0.35, 0.9], [0.75, 0.6], [1, 0.22]],
  stack: [[0, 1], [0.05, 0.86], [0.24, 0.72], [0.45, 0.76], [0.6, 0.64], [0.8, 0.78], [0.9, 0.74], [0.97, 0.5], [1, 0.16]],
  island: [[0, 1], [0.05, 0.84], [0.09, 0.7], [0.3, 0.6], [0.44, 0.58], [0.6, 0.44], [0.82, 0.27], [1, 0.07]],
};
const SIDES = { rock: 9, stack: 13, island: 26 };
const coatOf = { rock: () => 0, stack: (t) => (t > 0.9 ? 2 : 0), island: (t) => (t < 0.09 ? 1 : t < 0.36 ? 0 : 2) };

// How wide `land` is towards the angle `turn`, as a share of its width: two or three bays
// and headlands.
export function reachOf({ seed, kind }, turn) {
  const a = (seed * 1.7) % 6.283;
  const b = (seed * 2.9) % 6.283;
  const deep = kind === 'island' ? 1 : 0.7;
  return 1 + deep * (0.15 * Math.sin(turn * 2 + a) + 0.1 * Math.sin(turn * 3 + b) + 0.05 * Math.sin(turn * 5 + a + b));
}

// How far the point `x`, `z` is from the nearest of `lands` along the level, in world units:
// below 0 on the land itself.
export function offLand(lands, x, z) {
  let least = Infinity;
  for (const land of lands) {
    const dx = x - land.at[0];
    const dz = z - land.at[1];
    least = Math.min(least, Math.hypot(dx, dz) - land.wide * reachOf(land, Math.atan2(dz, dx)));
  }
  return least;
}

// Gathers flat faces: each with three points, in the order they are seen from outside.
function gather() {
  const position = [];
  const coat = [];
  return {
    face(a, b, c, of) {
      position.push(...a, ...b, ...c);
      coat.push(of, of, of);
    },
    made() {
      const geometry = new BufferGeometry();
      geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
      geometry.setAttribute('coat', new BufferAttribute(new Float32Array(coat), 1));
      geometry.computeVertexNormals();
      return geometry;
    },
  };
}

// A solid of rings, `ring(j)` giving the points of ring `j` (all of as many points, turning
// from +x towards +z), from the lowest up, closed over its top.
function lathe(into, rings, ring, coat) {
  let below = ring(0);
  for (let j = 1; j < rings; j++) {
    const above = ring(j);
    const n = below.length;
    for (let i = 0; i < n; i++) {
      const k = (i + 1) % n;
      into.face(below[i], above[i], below[k], coat(j));
      into.face(above[i], above[k], below[k], coat(j));
    }
    below = above;
  }
  const middle = below.reduce((sum, p) => sum.map((v, i) => v + p[i] / below.length), [0, 0, 0]);
  below.forEach((p, i) => into.face(p, middle, below[(i + 1) % below.length], coat(rings)));
}

// A pine with its foot at `at`, `tall` units tall: a leaning trunk under a few flat clouds
// of needles.
function pine(into, random, [x, y, z], tall) {
  const lean = [(random() - 0.5) * 0.7, (random() - 0.5) * 0.4];
  const trunk = (t) => [x + lean[0] * tall * t * t, y + tall * t, z + lean[1] * tall * t * t];
  lathe(into, 4, (j) => {
    const [cx, cy, cz] = trunk((j / 3) * 0.9);
    const r = tall * 0.05 * (1 - j * 0.2);
    return Array.from({ length: 5 }, (_, i) => [cx + r * Math.cos(i * 1.2566), cy - (j ? 0 : 0.4), cz + r * Math.sin(i * 1.2566)]);
  }, () => COATS.bark);
  const clouds = [[0.7, 0.34, -0.3], [0.84, 0.4, 0.26], [1, 0.33, 0]];
  for (const [up, size, side] of clouds) {
    const [cx, cy, cz] = trunk(up);
    const r = tall * size * (0.85 + random() * 0.3);
    const turn = random() * 6;
    const levels = [[-0.16, 0.5], [-0.06, 1], [0.1, 0.86], [0.24, 0.42]];
    lathe(into, levels.length, (j) => Array.from({ length: 8 }, (_, i) => {
      const a = turn + (i * Math.PI) / 4;
      const w = r * levels[j][1] * (1 + 0.12 * Math.sin(i * 2.4 + turn));
      return [cx + side * tall * 0.5 + w * Math.cos(a), cy + levels[j][0] * r * 1.5, cz + w * Math.sin(a) * 0.8];
    }), () => COATS.leaf);
  }
}

// Everything in `lands` as one geometry of flat faces, with what each is made of as `coat`.
export function landGeometry(lands) {
  const into = gather();
  for (const land of lands) {
    const random = randomFrom(land.seed * 977);
    const outline = OUTLINES[land.kind];
    const sides = SIDES[land.kind];
    const lean = [(random() - 0.5) * 0.12 * land.high, (random() - 0.5) * 0.06 * land.high];
    // The rock is cut a little unevenly: each side of it by its own amount, all the way up,
    // and each corner by a little more.
    const cut = Array.from({ length: sides }, () => 0.88 + random() * 0.24);
    const rows = [[FOOT / land.high, 1.12], ...outline];
    const corner = rows.map(() => Array.from({ length: sides }, () => [0.94 + random() * 0.12, random() - 0.5]));
    const point = (j, i) => {
      const [t, w] = rows[j];
      const turn = (i / sides) * Math.PI * 2;
      // The waterline keeps to the outline the sea knows of.
      const free = Math.min(Math.max(t * 12, 0), 1);
      const r = land.wide * reachOf(land, turn) * w * (1 + free * (cut[i] * corner[j][i][0] - 1));
      const up = Math.max(t, 0);
      return [
        land.at[0] + r * Math.cos(turn) + lean[0] * up * up,
        land.high * (t + (t > 0.1 && t < 1 ? corner[j][i][1] * 0.05 : 0)),
        land.at[1] + r * Math.sin(turn) + lean[1] * up * up,
      ];
    };
    lathe(into, rows.length, (j) => Array.from({ length: sides }, (_, i) => point(j, i)), (j) => coatOf[land.kind](rows[Math.min(j, rows.length - 1)][0]));
    for (let n = 0; n < (land.pines ?? 0); n++) {
      const turn = random() * Math.PI * 2;
      const high = land.kind === 'stack' ? 0.96 : 0.42 + random() * 0.5;
      // Where on the outline that height is.
      let j = 1;
      while (j < outline.length - 1 && outline[j][0] < high) j++;
      const [t0, w0] = outline[j - 1];
      const [t1, w1] = outline[j];
      const w = (w0 + ((w1 - w0) * (high - t0)) / Math.max(t1 - t0, 1e-3)) * (land.kind === 'stack' ? 0.55 : 0.9);
      const r = land.wide * reachOf(land, turn) * w;
      pine(into, random, [land.at[0] + r * Math.cos(turn) + lean[0], land.high * high - 0.1, land.at[1] + r * Math.sin(turn) + lean[1]], (land.kind === 'stack' ? 0.8 : 0.24) * land.wide * (0.8 + random() * 0.4));
    }
  }
  return into.made();
}

// How far off the land is, as a picture of the sea from above: a texel for each point of a
// grid over the part of the world `from` to `to` (each x and z), `across` texels wide.
export function landMap(lands, { from, to, across }) {
  const down = Math.round((across * (to[1] - from[1])) / (to[0] - from[0]));
  const data = new Uint16Array(across * down);
  for (let j = 0; j < down; j++) {
    for (let i = 0; i < across; i++) {
      const x = from[0] + ((i + 0.5) / across) * (to[0] - from[0]);
      const z = from[1] + ((j + 0.5) / down) * (to[1] - from[1]);
      data[j * across + i] = DataUtils.toHalfFloat(offLand(lands, x, z));
    }
  }
  const map = new DataTexture(data, across, down, RedFormat, HalfFloatType);
  map.minFilter = LinearFilter;
  map.magFilter = LinearFilter;
  map.wrapS = ClampToEdgeWrapping;
  map.wrapT = ClampToEdgeWrapping;
  map.needsUpdate = true;
  return map;
}
