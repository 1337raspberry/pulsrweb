// What the corridor game's creatures share: a way of hanging parts on parts that turn, limbs
// that bend to reach where they are sent, a four-step walk, and the mess they leave.
//
// Sizes are in the game's units, one to a pixel of a sprite, and turns in radians. The figure
// faces +z, its own left is +x, up is +y.
import { ball, box, egg, joined, limb, melted, noise, photograph, put, stood, turned, turnedIn, worn } from './kit.mjs';

// How every creature is photographed, unless a frame asks for something else.
const STUDIO = { from: 0.1, far: 170, crease: 0.5, sharp: 0.55, steps: 9, calm: true, grit: 0, ink: 0.42, contrast: 1.15, frame: [-50, 50, -8, 78] };

export const shot = (parts, options) => photograph(parts, { ...STUDIO, ...options });

// A place that has been moved and turned: things are put in it, and other places hung from it.
export function place(at = [0, 0, 0], turn = [], m = turned(turn)) {
  const [a, b, c, d, e, f, g, h, i] = m;
  const to = ([x, y, z]) => [at[0] + a * x + b * y + c * z, at[1] + d * x + e * y + f * z, at[2] + g * x + h * y + i * z];
  return {
    to,
    // A point of the world as this place counts it.
    local: (px, py, pz) => {
      const [x, y, z] = [px - at[0], py - at[1], pz - at[2]];
      return [a * x + d * y + g * z, b * x + e * y + h * z, c * x + f * y + i * z];
    },
    put: (shape, spot = [0, 0, 0], tilt = []) => stood(shape, to(spot), turnedIn(m, turned(tilt))),
    hang: (spot, tilt = []) => place(to(spot), [], turnedIn(m, turned(tilt))),
  };
}

export const apart = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const long = (a) => Math.hypot(...a) || 1e-9;
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

// A place at `at` whose +z runs along `dir`, for a gun, a foot or a claw.
export function along(at, dir, up = [0, 1, 0]) {
  const z = dir.map((v) => v / long(dir));
  let x = cross(up, z);
  x = x.map((v) => v / long(x));
  const y = cross(z, x);
  return place(at, [], [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]]);
}

// Where the middle joint of a limb goes that runs from `a` towards `b` in two lengths, bending
// towards `way`, and where its end gets to if `b` is out of reach.
export function bend(a, b, first, second, way) {
  let d = apart(b, a);
  let far = long(d);
  const reach = (first + second) * 0.995;
  if (far > reach) {
    d = d.map((v) => (v / far) * reach);
    far = reach;
  }
  const end = d.map((v, i) => a[i] + v);
  const u = d.map((v) => v / far);
  const s = (first * first - second * second + far * far) / (2 * far);
  const out = Math.sqrt(Math.max(0, first * first - s * s));
  const t = way[0] * u[0] + way[1] * u[1] + way[2] * u[2];
  let w = way.map((v, i) => v - u[i] * t);
  w = w.map((v) => v / long(w));
  return { joint: u.map((v, i) => a[i] + v * s + w[i] * out), end };
}

// The four steps of a walk: for step `n`, the left foot and the right one as [z, y, tilt], how
// far the body has dropped, and `swing`, -1 to 1, which side is forward.
//   0 left foot forward, 1 the right one passing it, 2 right foot forward, 3 the left one passing
export function stride(n, { step = 10, lift = 6 } = {}) {
  const ahead = [step, 0.5, -0.25];
  const behind = [-step, 2.6, 0.6];
  const under = [-0.5, 0, 0];
  const passing = [step * 0.25, lift, 0.35];
  return [
    { left: ahead, right: behind, drop: 1.6, swing: 1, sway: 0 },
    { left: under, right: passing, drop: 0, swing: 0.2, sway: 1 },
    { left: behind, right: ahead, drop: 1.6, swing: -1, sway: 0 },
    { left: passing, right: under, drop: 0, swing: -0.2, sway: -1 },
  ][n];
}

// Blotches of `ramp` on a part, over what `under` paints: `much` 0 for none to 1 for all of it.
export const stained = (much, ramp, looks, under, seed = 0, size = 0.3) => (x, y, z) => {
  const base = under?.(x, y, z);
  return noise(x * size + seed, y * size + seed * 1.7, z * size) * 0.5 + 0.5 < much ? { ...base, ramp, ...looks } : base;
};

export const GORE = { light: 0.4, gain: 0.62, shine: 0.45, mottle: 0.14 };

// A pool of blood lying on the ground, `wide` by `deep`.
export const pool = (wide, deep, seed = 0, tall = 1.1) => ({
  shape: worn(put(egg(wide, tall, deep), [0, 0, 0]), (x, y, z) => noise(x * 0.22 + seed, 0, z * 0.22) * 0.6 + 0.2, 0.9),
  ramp: 'red', light: 0.27, gain: 0.45, shine: 0.45, mottle: 0.1,
});

// A chance from 0 to 1 that is always the same for the same two numbers.
export const chance = (i, seed) => {
  const s = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453;
  return s - Math.floor(s);
};

// Drops and strings of blood thrown out from `from`, `t` seconds on: `n` of them at `speed`
// units a second, falling, and stopped by the ground.
const FALL = 190; // units a second, a second
export function spray(from, n, speed, t, seed, { size = 1.5, up = 0.6, ahead = 0.4 } = {}) {
  const drops = [];
  for (let i = 0; i < n; i++) {
    const round = chance(i, seed) * Math.PI * 2;
    const fast = speed * (0.35 + 0.65 * chance(i, seed + 1));
    const go = [Math.cos(round) * fast, (Math.sin(round) * 0.7 + up) * fast, (chance(i, seed + 2) - 0.5 + ahead) * fast * 0.6];
    const where = (s) => [from[0] + go[0] * s, Math.max(0.6, from[1] + go[1] * s - (FALL / 2) * s * s), from[2] + go[2] * s];
    const r = size * (0.5 + chance(i, seed + 3));
    drops.push(limb(where(t), where(Math.max(0, t - 0.035)), r, r * 0.45));
  }
  return { shape: joined(drops), ramp: 'red', light: 0.46, gain: 0.55, shine: 0.6, weight: 1.3 };
}

// Pieces thrown from [0, 24, 0], `t` seconds on, tumbling, and lying where they came down.
// Each is [parts(place), [across, up, ahead] units a second, how tall it lies, how it lies].
// `wide` is how far they go to the sides, 1 as they say.
export function thrown(pieces, t, wide = 1) {
  return pieces.flatMap(([make, [across, rise, ahead], rest, lie], i) => {
    const go = [across * wide, rise, ahead * wide];
    const from = [go[0] * 0.04, 26 + go[1] * 0.02, 0];
    const up = from[1] + go[1] * t - (FALL / 2) * t * t;
    // When it lands: from there on it stays.
    const lands = (go[1] + Math.sqrt(go[1] ** 2 + 2 * FALL * (from[1] - rest))) / FALL;
    const s = Math.min(t, lands);
    const down = t >= lands;
    const spin = (chance(i, 5) * 2 + 1.5) * (lands - s) * (chance(i, 6) < 0.5 ? -4 : 4);
    return make(place([from[0] + go[0] * s, down ? rest : up, go[2] * s], [lie[0] + spin * 0.6, lie[1], lie[2] + spin]));
  });
}

// Pieces any creature has inside it.
export const rib = (n = 3) => (p) => [{
  shape: joined(Array.from({ length: n }, (_, i) => p.put(joined([limb([-5, 0, 0], [-3, 3.4, 0], 0.9), limb([-3, 3.4, 0], [2, 4, 0], 0.9), limb([2, 4, 0], [5, 1, 0], 0.9, 0.5)]), [0, 0, (i - 1) * 2.8]))),
  ramp: 'skin', light: 0.72, gain: 0.7, mottle: 0.1, local: p.local, paint: stained(0.4, 'red', { light: 0.45 }, null, 3, 0.4),
}, { shape: p.put(egg(5, 1.8, 4), [0, 0.4, 0]), ramp: 'red', ...GORE, light: 0.42 }];
export const bone = (length = 9) => (p) => [
  { shape: p.put(joined([limb([-length / 2, 0, 0], [length / 2, 0, 0], 1.1), put(ball(1.9), [length / 2, 0.7, 0]), put(ball(1.7), [length / 2, -0.8, 0.5])])), ramp: 'skin', light: 0.78, gain: 0.7 },
  { shape: p.put(egg(3, 2.3, 2.3), [-length / 2, 0, 0]), ramp: 'red', ...GORE },
];
export const lump = (size = 3.4, seed = 0) => (p) => [{
  shape: worn(p.put(melted(2, [egg(size, size * 0.75, size * 0.9), put(ball(size * 0.6), [size * 0.7, size * 0.3, 0])])), (x, y, z) => noise(x * 0.6 + seed, y * 0.6, z * 0.6) * 0.7, 0.8),
  ramp: 'red', ...GORE, mottle: 0.2,
}];
export const plank = (a, b, c, looks) => (p) => [{ shape: p.put(box(a, b, c, 0.8)), local: p.local, ...looks }];

// Parts sunk towards the ground: everything `share` as tall as it was, for what lies in a heap.
export const sunk = (parts, share) => parts.map((part) => {
  const { shape, local } = part;
  const flat = (x, y, z) => shape(x, y / share, z) * share;
  const b = shape.within;
  if (b) flat.within = [b[0], b[1] * share, b[2], b[3]];
  return { ...part, shape: flat, local: local && ((x, y, z) => local(x, y / share, z)) };
});
