// What stands about in the level. Everything that gives light is made in the lamp colours, so
// that it burns with the music: torches with the bass, tall lamps with the middle, candles with
// the top. They stand on the ground with their foot at (0, 0).
import { ball, box, egg, horn, joined, less, limb, melted, noise, photograph, put, ring, trimmed, tube, worn } from './kit.mjs';
import { blank, dot, rough, tidy } from './bits.mjs';
import { CLEAR, ink } from '../../src/looks/print/idkfa-palette.js';

const stand = (parts, { half = 24, tall = 60, from = 0.1, ...more } = {}) => tidy(photograph(parts, { from, turn: 0.2, frame: [-half, half, -8, tall], middle: tall * 0.4, far: 260, ink: 0.42, ...more }));

const IRON = { ramp: 'grey', light: 0.16, gain: 0.5, shine: 0.4, mottle: 0.06 };
const STEEL = { ramp: 'steel', light: 0.34, gain: 0.75, shine: 0.6, mottle: 0.06 };
const STONE = { ramp: 'grey', light: 0.34, gain: 0.72, mottle: 0.14 };
const BONE = { ramp: 'brown', light: 0.66, gain: 0.8, mottle: 0.08 };
const MEAT = { ramp: 'red', light: 0.22, gain: 0.55, shine: 0.4, mottle: 0.14 };
const WAX = { ramp: 'skin', light: 0.62, gain: 0.5 };
// How far light is let sink into stone's chips and bark's cracks.
const chipped = (shape, much, fine = 0.4) => worn(shape, (x, y, z) => noise(x * fine, y * fine, z * fine) * much);

// ---- the barrel, and it going up ---------------------------------------------------------------

// A drum of something that should not be in a drum: `full` moves the slop about in its open top.
const barrel = (full) => () => stand([
  {
    shape: less(joined([put(tube(9.4, 14.6, 1), [0, 14.6, 0]), ...[1, 10, 19.4, 28.4].map((y) => put(tube(10.1, 0.75, 0.4), [0, y, 0]))]), put(tube(8.4, 4), [0, 31, 0])),
    ramp: 'steel', light: 0.26, gain: 0.72, shine: 0.6, mottle: 0.14,
    // A band of hazard stripes, scuffed.
    paint: (x, y, z) => (y > 11.4 && y < 18 && noise(x * 0.5, y * 0.5, z * 0.5) < 0.5 ? (((Math.atan2(x, z) * 9 + y + 60) % 5.6) < 2.8 ? { ramp: 'gold', light: 0.34 } : { ramp: 'grey', light: 0.06 }) : null),
  },
  { shape: worn(put(tube(8.5, 1), [0, 27.2, 0]), (x, y, z) => noise(x * 0.4 + full * 3, full * 2, z * 0.4) * 0.8), ramp: 'bass', light: 0.42, gain: 0.4, mottle: 0.45 },
  { shape: joined([limb([4, 28.6, 9], [4.3, 21 - full * 1.6, 10], 0.9, 0.7), limb([-5.4, 28.6, 8], [-5.6, 25 + full, 8.8], 0.8, 0.6)]), ramp: 'bass', light: 0.5, gain: 0.4 },
], { from: 0.34 });

// A ball of fire and black smoke, drawn as rings of noise: `t` 0 to 1 is how far it has gone.
function blast(t) {
  const [w, h] = [70, 66];
  const sprite = blank(w, h, w / 2, h - 2);
  const big = 15 + 19 * Math.sqrt(t);
  const y0 = h - 20 - t * 9;
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h - 1; y++) {
      const [dx, dy] = [(x + 0.5 - w / 2) / big, (y + 0.5 - y0) / big];
      const lumps = noise(x * 0.13 + t * 2, y * 0.13 + t * 5, 4) * 0.34 + noise(x * 0.34, y * 0.34 + t * 6, 8) * 0.22;
      const depth = 1 - Math.hypot(dx, dy) + lumps;
      if (depth < 0.12 || (t > 0.5 && depth < 0.08 + (t - 0.5) * 0.7 && rough(x, y) < 0.72)) continue;
      const heat = depth * (1.35 - t * 0.55) - t * 0.98 + 0.24 + noise(x * 0.22, y * 0.22 + 9, t * 4) * 0.3;
      dot(sprite, x, y, heat > 0.14 ? ink('fire', Math.min(1, heat + 0.12)) : ink('grey', 0.1 + Math.max(0, depth) * 0.22 - dy * 0.06));
    }
  }
  // Staves of the drum thrown clear.
  for (let i = 0; i < 12; i++) {
    const [angle, far] = [rough(i, 3) * Math.PI * 2, (0.5 + 0.7 * rough(i, 4)) * (12 + t * 30)];
    const [x, y] = [Math.round(w / 2 + Math.cos(angle) * far), Math.round(y0 + Math.sin(angle) * far * 0.8 + t * t * 12)];
    for (let a = 0; a < 3; a++) for (let b = 0; b < 2; b++) if (y + b < h - 1) dot(sprite, x + a, y + b, a + b === 0 ? ink('steel', 0.6) : ink('grey', 0.08));
  }
  return trimmed(sprite);
}

// ---- lamps -------------------------------------------------------------------------------------

const techlamp = () => stand([
  { shape: joined([put(tube(6.4, 1.4, 0.6), [0, 1.4, 0]), put(tube(4, 1.6, 0.8), [0, 4, 0])]), ...IRON },
  { shape: joined([-1.9, 1.9].map((x) => put(tube(0.95, 18), [x, 22, 0]))), ...STEEL },
  { shape: joined([12, 24, 36].map((y) => put(box(3.4, 0.9, 1.7, 0.3), [0, y, 0]))), ...IRON },
  { shape: put(tube(4.3, 9, 1.6), [0, 51, 0]), ramp: 'mid', light: 0.72, gain: 0.42, paint: (x) => (Math.abs(x) < 1.7 ? { light: 1, gain: 0.1 } : null) },
  { shape: joined([put(tube(5.4, 1.5, 0.6), [0, 41.4, 0]), put(tube(5.4, 1.3, 0.6), [0, 60.6, 0]), put(tube(2.6, 1.4, 0.6), [0, 62.6, 0]), ...[0, 1, 2].map((i) => put(tube(0.6, 10), [Math.sin(i * 2.09 + 0.6) * 4.9, 51, Math.cos(i * 2.09 + 0.6) * 4.9]))]), ...IRON, light: 0.22 },
], { half: 14, tall: 68, from: 0.06 });

const floorlamp = () => stand([
  { shape: joined([put(tube(5, 1.1, 0.5), [0, 1.1, 0]), put(tube(1.1, 12), [0, 13, 0])]), ...IRON },
  { shape: put(egg(5.6, 5.2, 5.6), [0, 28, 0]), ramp: 'treble', light: 0.75, gain: 0.5 },
  { shape: joined([put(ring(5.7, 0.6), [0, 28, 0]), put(ring(5.7, 0.6), [0, 28, 0], [Math.PI / 2, 0, 0]), put(tube(3.4, 1.2, 0.5), [0, 23.4, 0]), put(tube(2.2, 0.9, 0.4), [0, 33.4, 0])]), ...IRON, light: 0.24 },
], { half: 12, tall: 40 });

// A candle's flame, standing at (x, y).
const flame = (x, y, z = 0, size = 1) => [
  { shape: melted(0.6, [put(egg(1.35 * size, 1.9 * size, 1.35 * size), [x, y + 1.6 * size, z]), limb([x, y + 2 * size, z], [x + 0.3, y + 5 * size, z], 0.9 * size, 0.2)]), ramp: 'treble', light: 0.95, gain: 0.15 },
];
const candle = () => stand([
  { shape: melted(0.8, [put(tube(1.9, 3.6, 0.4), [0, 4, 0]), limb([1.6, 6.6, 0.8], [2, 2, 1], 0.6, 0.8), put(egg(3.4, 0.9, 3.4), [0, 0.7, 0])]), ...WAX },
  ...flame(0, 7.6),
], { half: 6, tall: 18 });

const ARMS = [[-9.6, 31], [-5, 34.5], [0, 37], [5, 34.5], [9.6, 31]];
const candelabra = () => stand([
  { shape: joined([put(tube(5.6, 0.9, 0.4), [0, 0.9, 0]), put(ball(2.4), [0, 3.4, 0]), put(tube(1, 14), [0, 18, 0]), put(ball(1.9), [0, 17, 0]), ...ARMS.map(([x, y]) => horn([x, y, 0], [0, 20, 0], 0.95, [x * 0.32, -4.5, 0], 6)), ...ARMS.map(([x, y]) => put(tube(1.9, 0.6, 0.3), [x, y, 0]))]), ramp: 'gold', light: 0.2, gain: 0.6, shine: 0.6 },
  { shape: joined(ARMS.map(([x, y]) => put(tube(1.05, 2.2), [x, y + 2.4, 0]))), ...WAX },
  ...ARMS.flatMap(([x, y]) => flame(x, y + 4.4, 0, 0.85)),
], { half: 15, tall: 52 });

// ---- torches ------------------------------------------------------------------------------------

// Fire standing in a bowl `wide` across: tongues that lick up as `n` goes round its four pictures.
function fire(sprite, middle, foot, wide, tall, n) {
  const turn = (n / 4) * Math.PI * 2;
  for (let x = 0; x < sprite.w; x++) {
    for (let up = -2; up < tall + 6; up++) {
      const t = up / tall;
      const sway = Math.sin(turn + t * 4.6) * wide * 0.2 * t + Math.sin(turn * 2 + t * 9) * wide * 0.09 * t;
      const half = wide * (0.55 * Math.sqrt(Math.max(0, 1 - t)) + 0.24 * Math.sin(Math.min(1, Math.max(0, t * 1.5)) * Math.PI));
      const off = Math.abs(x + 0.5 - middle - sway) / Math.max(0.6, half);
      const lick = noise(x * 0.42 + Math.cos(turn) * 0.7, up * 0.16 - Math.sin(turn) * 0.9 - n * 0.6, 5) * 0.62 + noise(x * 0.8, up * 0.34 - n * 1.9, 2) * 0.24;
      const heat = 1 - off + lick - Math.max(0, t - 0.6) * 1.1;
      if (heat < 0.08) continue;
      const y = foot - up;
      if (up < 0 && sprite.data[Math.max(0, x * sprite.h + y)] !== CLEAR) continue;
      dot(sprite, x, y, ink('bass', Math.min(1, 0.2 + heat * 1.05 - t * 0.1)));
    }
  }
  return sprite;
}

// A stone post with an iron basket on it, `tall` to the basket's rim.
const torch = (tall, n) => () => {
  const post = photograph([
    { shape: chipped(joined([put(box(5, 1.8, 5, 0.6), [0, 1.8, 0]), put(tube(3, tall / 2 - 4, 0.3), [0, tall / 2 - 1, 0]), put(tube(3.9, 1, 0.4), [0, tall * 0.5, 0])]), 0.5), ...STONE, light: 0.28 },
    { shape: less(put(egg(6.6, 6, 6.6), [0, tall, 0]), put(box(9, 5, 9), [0, tall + 5, 0])), ...IRON },
    { shape: joined([...[-1, -0.33, 0.33, 1].map((i) => limb([i * 4.6, tall - 4, 4.2 - Math.abs(i) * 3.6], [i * 6.6, tall + 3, 5 - Math.abs(i) * 4], 0.7, 0.5)), put(ring(6.4, 0.7), [0, tall, 0])]), ...IRON, light: 0.24 },
  ], { frame: [-15, 15, -2, tall + 32], from: 0.05, crop: false, middle: tall * 0.5, ink: 0.42 });
  return tidy(fire(post, 15, post.oy - tall - 1, 10, 24, n));
};

// ---- the rest -------------------------------------------------------------------------------------

const pillar = () => stand([
  { shape: chipped(joined([put(box(9, 2.4, 9, 0.6), [0, 2.4, 0]), put(tube(7.8, 1.6, 0.8), [0, 6, 0]), put(tube(6, 20, 0.3), [0, 27, 0]), put(tube(7.4, 1.4, 0.7), [0, 48, 0]), put(box(9, 2.2, 9, 0.6), [0, 51.4, 0])]), 0.35), ...STONE, light: 0.36, paint: (x, y, z) => (y > 8 && y < 46 && Math.cos(Math.atan2(x, z) * 8) < -0.4 ? { light: 0.12 } : null) },
], { half: 14, tall: 58 });

const bark = { ramp: 'brown', light: 0.24, gain: 0.7, mottle: 0.2 };
const stump = () => stand([
  { shape: chipped(melted(2, [put(tube(6, 6, 0.3), [0, 6, 0]), limb([3, 3, 3], [10, 0.4, 5], 2.6, 1), limb([-3, 3, 2], [-10, 0.4, 3], 2.6, 1), limb([0, 3, 4], [-3, 0.2, 10], 2.4, 1), limb([-3.4, 11, -2], [-3.8, 16, -2.4], 1.6, 0.5)]), 0.6, 0.5), ...bark },
  { shape: put(tube(5.6, 0.7), [0, 12.1, 0]), ramp: 'brown', light: 0.5, gain: 0.4, paint: (x, y, z) => (Math.hypot(x, z) % 2.2 < 0.8 ? { light: 0.3 } : null) },
], { half: 14, tall: 22, from: 0.5 });

const deadtree = () => stand([
  {
    shape: chipped(joined([melted(2, [
      limb([0, 0, 0], [-1.6, 20, 0], 4.2, 3), limb([-1.6, 20, 0], [1.6, 38, 0], 3, 2.2), limb([1, 4, 1], [7, 0, 3], 2, 0.8), limb([-1, 4, 1], [-7.4, 0, 2], 2, 0.8),
    ]), horn([1.6, 37, 0], [-6, 62, 0], 2.1, [3, 2, 0], 6), horn([1, 34, 0], [18, 54, 2], 1.8, [-1, -3, 0], 6), horn([-1, 24, 0], [-18, 42, 3], 1.9, [-2, -4, 0], 6), horn([10.4, 41, 1], [20, 42, 4], 1, [0, 1.6, 0], 3), horn([-10, 30, 2], [-19, 29, 3], 1, [0, 2, 0], 3), horn([-3.4, 50, 0], [4, 60, 1], 0.9, [1, 0, 0], 3)]), 0.8, 0.5), ...bark,
  },
], { half: 24, tall: 66 });

const skull = (at, turn = [0, 0, 0], size = 1) => {
  const whole = less(melted(0.8, [put(egg(4 * size, 4 * size, 4.4 * size), [0, 0, 0]), put(box(2.5 * size, 2 * size, 2.4 * size, 0.7), [0, -3.6 * size, 1.5 * size])]), joined([put(ball(1.25 * size), [1.6 * size, -0.4, 3.9 * size]), put(ball(1.25 * size), [-1.6 * size, -0.4, 3.9 * size]), put(ball(0.7 * size), [0, -2.1 * size, 4.2 * size])]));
  return { shape: put(whole, at, turn), ...BONE, paint: (x, y, z) => (noise(x * 0.5, y * 0.5, z * 0.5) > 0.45 ? { light: 0.42 } : null) };
};
// A cairn of skulls with a candle burnt down on top.
const skulls = () => stand([
  ...[[-8.4, 5, 0, 0.3], [0, 5, 3, -0.1], [8.4, 5, 0, -0.4], [-4.2, 11.4, 0, 0.2], [4.4, 11.4, 0.6, -0.3], [0, 17.8, 0, 0.1]].map(([x, y, z, ry]) => skull([x, y, z], [0.05, ry, 0])),
  { shape: put(tube(1.3, 1.3, 0.3), [0, 22.4, 0]), ...WAX }, ...flame(0, 23.6, 0, 0.8),
], { half: 16, tall: 34, from: 0.14 });

// Chains with hooks, hung from the ceiling: its foot is the floor under it.
const hanging = () => {
  const links = (x, top, n) => Array.from({ length: n }, (_, i) => put(ring(1.25, 0.5), [x, top - i * 2.5, 0], [Math.PI / 2, i % 2 ? 1.2 : 0.2, 0]));
  return stand([
    { shape: joined([...links(-7, 88, 13), ...links(1, 88, 19), ...links(8, 88, 10)]), ...IRON, light: 0.32, gain: 0.7 },
    { shape: joined([[-7, 55], [1, 40], [8, 62.6]].map(([x, y]) => joined([limb([x, y, 0], [x, y - 3, 0], 0.6), horn([x, y - 3, 0], [x + 3.4, y - 3.6, 0], 0.8, [-1.2, -3.2, 0], 5)]))), ...STEEL },
    { shape: chipped(put(egg(2.8, 5.4, 2.4), [2.2, 31.6, 0]), 0.9, 0.5), ...MEAT },
  ], { half: 16, tall: 90, from: 0 });
};

const remains = () => stand([
  { shape: chipped(put(egg(14, 1, 8), [0, 0, 0]), 0.5, 0.3), ramp: 'red', light: 0.14, gain: 0.4, shine: 0.5 },
  { shape: chipped(melted(1.4, [put(egg(5.4, 2.6, 3.6), [-2, 2, 0]), put(ball(2), [4, 1.4, 3]), limb([-5, 2, 1], [-10, 1, 3], 1.7, 1)]), 0.8, 0.6), ...MEAT },
  { shape: joined([0, 1, 2, 3].map((i) => horn([-4 + i * 2, 1.4, -1.6], [-3.4 + i * 2, 5.4, 2], 0.7, [0, 2, -1], 4))), ...BONE },
  { ...skull([7.6, 3, 0], [-0.2, -0.5, 0.5], 0.8) },
], { half: 18, tall: 16, from: 0.4 });

export const sprites = [
  ['barrel-0', barrel(0)], ['barrel-1', barrel(1)],
  ...[0.02, 0.2, 0.42, 0.68, 1].map((t, i) => [`barrel-burst-${i}`, () => blast(t)]),
  ['techlamp', techlamp], ['floorlamp', floorlamp], ['candle', candle], ['candelabra', candelabra],
  ...[0, 1, 2, 3].map((n) => [`torch-${n}`, torch(42, n)]),
  ...[0, 1, 2, 3].map((n) => [`torchlow-${n}`, torch(20, n)]),
  ['pillar', pillar], ['stump', stump], ['deadtree', deadtree], ['skulls', skulls], ['hanging', hanging], ['remains', remains],
];
