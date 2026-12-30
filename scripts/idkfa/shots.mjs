// What flies and bursts in the corridor game: the thrower's fire, a bullet's puff on a wall,
// blood, and the swirl of light something arrives in. These have no solid shape, so they are
// painted flat, a pixel at a time, out of noise.
//
// The middle of each is the point it is at.
import { CLEAR, ink } from '../../src/looks/print/idkfa-palette.js';
import { noise, trimmed } from './kit.mjs';
import { chance } from './body.mjs';

// A picture `half` pixels out from its middle each way; `at(x, y)` gives [ramp, brightness] or
// nothing, with y up.
function painted(half, at) {
  const size = half * 2 + 1;
  const data = new Uint8Array(size * size).fill(CLEAR);
  for (let x = 0; x < size; x++) {
    for (let y = 0; y < size; y++) {
      const got = at(x - half, half - y);
      if (got) data[x * size + y] = ink(got[0], Math.round(Math.min(1, Math.max(0, got[1])) * 9) / 9);
    }
  }
  return trimmed({ w: size, h: size, ox: half, oy: half, data });
}

// The fire in flight, coming at us: a white heart, tongues licking round and up from it.
const BALL = 7.5; // pixels from its middle to its edge, without the tongues
const fireball = (n) => painted(18, (x, y) => {
  const r = Math.hypot(x, y);
  const a = Math.atan2(y, x);
  const lick = noise(Math.cos(a) * 2.6 + n * 7, Math.sin(a) * 2.6 - r * 0.09, n * 3 + 1);
  const edge = BALL + 1.8 + lick * 4.6 + Math.max(0, y / (r + 1)) * 3;
  if (r > edge) return null;
  const heat = 1 - r / edge;
  return ['fire', 0.22 + heat * 1.35 + noise(x * 0.4, y * 0.4 + n * 5, 2) * 0.13];
});

// The fire bursting: a flash, then a ring that tears, then cinders and smoke.
const burst = (n) => painted(26, (x, y) => {
  const r = Math.hypot(x, y);
  const out = [13, 19, 22][n];
  const hollow = [0, 7, 15][n];
  const tear = noise(x * 0.2 + n * 9, y * 0.2, 4) * 0.7 + noise(x * 0.5, y * 0.5 + n * 9, 8) * 0.3;
  const edge = out * (0.86 + tear * 0.42);
  if (r > edge || r < hollow * (0.9 + tear * 0.8)) return null;
  if (n === 2 && tear < 0) return tear < -0.22 ? null : ['grey', 0.24 + tear * 0.4];
  const heat = 1 - (r - hollow) / (edge - hollow + 0.01);
  return ['fire', [0.55, 0.26, 0.12][n] + heat * [0.7, 0.62, 0.4][n] + tear * 0.3];
});

// A bullet on a wall: a spark, then dust that rises and thins.
const puff = (n) => painted(12, (x, y) => {
  if (n === 0) {
    const r = Math.hypot(x, y);
    const ray = Math.abs(x) < 0.5 || Math.abs(y) < 0.5 || Math.abs(Math.abs(x) - Math.abs(y)) < 0.5;
    return r < 2.3 || (ray && r < 5.5) ? ['fire', 1.05 - r * 0.13] : null;
  }
  const up = y - n * 1.8;
  const r = Math.hypot(x, up);
  const lumpy = noise(x * 0.42 + n, up * 0.42, n * 4);
  if (r > 2.6 + n * 1.1 + lumpy * 2.2 || (n === 3 && lumpy > 0.1)) return null;
  if (n === 1 && r < 1.5) return ['fire', 0.7];
  return ['grey', 0.62 - n * 0.09 + (up - x) * 0.035 + lumpy * 0.16];
});

// Blood thrown off a hit: a knot of it, then drops flung out, then the last of them falling.
const splash = (n) => {
  const drops = Array.from({ length: 13 }, (_, i) => {
    const a = chance(i, 3) * Math.PI * 2;
    const far = (0.3 + 0.7 * chance(i, 4)) * [4, 8.5, 11][n];
    return [Math.cos(a) * far, Math.sin(a) * far * 0.8 + [1, 1, -5][n], (0.8 + chance(i, 5) * 1.5) * [1.35, 1, 0.75][n]];
  });
  return painted(16, (x, y) => {
    let deep = n === 0 ? 1 - Math.hypot(x, y) / 4 : 0;
    for (const [dx, dy, r] of drops) deep = Math.max(deep, 1 - Math.hypot(x - dx, (y - dy) * 0.75) / r);
    return deep > 0 ? ['red', 0.28 + deep * 0.3 + (y - x) * 0.012] : null;
  });
};

// Something arriving: three arms of light winding out of a point, spinning as they open, then
// a hole in the middle of them, then rags of it. Lamp colours in the arms, grey smoke between.
const FOG = [
  // how far out it reaches in pixels, how thick its arms are, how big the hole is
  [8, 0.95, 0], [15, 0.85, 0], [22, 0.75, 0], [27, 0.6, 0], [29, 0.42, 5], [30, 0.24, 11], [30, 0.04, 17], [29, -0.2, 21],
];
const TURN = 0.95; // radians it spins from one frame to the next
const fog = (n) => painted(36, (x, y) => {
  const [reach, thick, hole] = FOG[n];
  const r = Math.hypot(x * 1.18, y);
  const ragged = noise(x * 0.16 + n * 0.6, y * 0.16, n * 0.5) * 0.65 + noise(x * 0.4, y * 0.4, n) * 0.35;
  if (r > reach * (0.9 + ragged * 0.3) || r < hole * (1 + ragged * 0.5)) return null;
  const arm = Math.cos(3 * (Math.atan2(y, x) - n * TURN) + Math.log(r + 3) * 4.4) + ragged * 0.7;
  const fade = 1 - r / reach;
  if (arm > 1 - thick) return [r < reach * 0.42 && n < 5 ? 'mid' : 'treble', 0.46 + (arm - 1 + thick) * 0.42 + fade * 0.4];
  if (arm > 0.35 - thick) return ['grey', 0.2 + fade * 0.34 + (arm + thick) * 0.13];
  return null;
});

const each = (name, many, make) => Array.from({ length: many }, (_, n) => [`${name}-${n}`, () => make(n)]);
export const sprites = [
  ...each('ball', 2, fireball),
  ...each('ball-burst', 3, burst),
  ...each('puff', 4, puff),
  ...each('blood', 3, splash),
  ...each('fog', 8, fog),
];
