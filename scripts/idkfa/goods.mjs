// What lies about to be picked up. Small, bold and brightly made, so that each is known at a
// glance from across a room. They stand on the ground with their foot at (0, 0).
import { box, egg, joined, less, limb, melted, photograph, put, ring, tube } from './kit.mjs';

const lay = (parts, { from = 0.32, turn = 0.35, ...more } = {}) => photograph(parts, { from, turn, frame: [-22, 22, -6, 40], middle: 8, far: 220, ink: 0.45, grit: 0.04, ...more });

const WHITE = { ramp: 'grey', light: 0.72, gain: 0.55, mottle: 0.05 };
const METAL = { ramp: 'grey', light: 0.3, gain: 0.7, shine: 0.6 };
const BRASS = { ramp: 'gold', light: 0.4, gain: 0.7, shine: 0.5 };
const SHELL = { ramp: 'red', light: 0.38, gain: 0.7, shine: 0.3 };

// Whether a point of a flat face `tall` high and `wide` across is on the line of a heartbeat.
const BEAT = [[-9, 0], [-4.6, 0], [-3, 1.4], [-1.4, -3], [0.8, 4], [2.6, -1.6], [4, 0], [9, 0]];
const onBeat = (x, y, size, thick) => BEAT.slice(1).some(([bx, by], i) => limb([BEAT[i][0] * size, BEAT[i][1] * size, 0], [bx * size, by * size, 0], thick)(x, y, 0) < 0);

const medkit = () => lay([
  { shape: put(box(12, 7, 4.6, 1.3), [0, 7, 0]), ...WHITE, paint: (x, y, z) => (z > 4 && onBeat(x, y - 7.2, 1.12, 0.95) ? { ramp: 'red', light: 0.5, gain: 0.3 } : Math.abs(y - 11.6) < 0.35 ? { light: 0.35 } : null) },
  { shape: joined([limb([-3.6, 14, 0], [-3.6, 16.6, 0], 0.8), limb([3.6, 14, 0], [3.6, 16.6, 0], 0.8), limb([-3.6, 16.6, 0], [3.6, 16.6, 0], 0.9)]), ...METAL },
  { shape: joined([put(box(1.3, 1.3, 0.6, 0.2), [-7.6, 11.6, 4.7]), put(box(1.3, 1.3, 0.6, 0.2), [7.6, 11.6, 4.7])]), ...METAL },
], { turn: 0.25 });

const stim = () => lay([
  { shape: put(box(6.6, 4.6, 3.2, 1), [0, 4.6, 0]), ...WHITE, paint: (x, y, z) => (z > 2.6 && onBeat(x, y - 4.6, 0.7, 0.72) ? { ramp: 'red', light: 0.5, gain: 0.3 } : null) },
  { shape: put(box(6.8, 0.7, 3.4, 0.4), [0, 9.2, 0]), ramp: 'red', light: 0.42, gain: 0.6 },
], { turn: 0.25 });

// A dented steel flask with a cup for a lid and a window that shows how full it is.
const flask = () => lay([
  { shape: put(tube(3.9, 5.6, 0.9), [0, 5.6, 0]), ramp: 'steel', light: 0.4, gain: 0.8, shine: 0.9, paint: (x, y) => (Math.abs(y - 2) < 0.6 || Math.abs(y - 9.6) < 0.6 ? { light: 0.12 } : null) },
  { shape: put(box(1.3, 2.6, 0.8, 0.4), [0, 5.8, 3.6]), ramp: 'mid', light: 0.7, gain: 0.3 },
  { shape: put(tube(2.9, 1.9, 0.6), [0, 13, 0]), ramp: 'rust', light: 0.48, gain: 0.8, shine: 0.3 },
  { shape: put(ring(2.3, 0.55), [4.6, 6.4, 0], [Math.PI / 2, 0, 0]), ...METAL },
], { turn: 0.15, from: 0.2, scale: 1.25 });

// A welder's mask standing on its chin: a bowed plate with a slot of dark glass that glows.
const helmet = () => lay([
  {
    shape: less(melted(2, [put(egg(8.4, 10, 7), [0, 10, 0]), put(box(6, 5, 5, 2), [0, 5, 0.6])]), put(box(20, 20, 8), [0, 10, -8.6])), ramp: 'steel', light: 0.34, gain: 0.75, shine: 0.6, mottle: 0.12,
    paint: (x, y) => (Math.abs(x) < 0.5 && y < 8 ? { light: 0.12 } : y > 17 ? { ramp: 'rust', light: 0.35 } : null),
  },
  { shape: put(box(5.8, 2.9, 1.3, 0.5), [0, 11.8, 6.5]), ramp: 'grey', light: 0.12, gain: 0.4, shine: 0.4 },
  { shape: put(box(4.5, 1.6, 1.5, 0.2), [0, 11.8, 6.7]), ramp: 'mid', light: 0.75, gain: 0.3 },
  { shape: joined([put(tube(1.7, 0.8, 0.3), [8, 11.5, -0.4], [0, 0, Math.PI / 2]), put(tube(1.7, 0.8, 0.3), [-8, 11.5, -0.4], [0, 0, Math.PI / 2])]), ...BRASS },
], { from: 0.12 });

// A leather apron with plates of steel riveted across it, one of them lit by a small lamp.
const vest = () => lay([
  {
    shape: melted(1.6, [put(box(5.6, 5, 2.4, 1.4), [0, 16, 0]), put(box(9, 7.4, 3, 1.6), [0, 7.4, 0])]), ramp: 'rust', light: 0.34, gain: 0.7, mottle: 0.12,
    paint: (x, y) => (Math.abs(Math.abs(x) - 8) < 0.45 && y < 13 && (y * 1.1) % 2 < 1 ? { ramp: 'gold', light: 0.4 } : null),
  },
  ...[[15.4, 4.4], [9.6, 7], [4, 7]].map(([y, half], i) => ({
    shape: put(box(half, 2.3, 0.9, 0.5), [0, y, 3.1 - i * -0.15], [-0.12, 0, 0]), ramp: 'steel', light: 0.42, gain: 0.8, shine: 0.7, mottle: 0.1,
    paint: (x, py) => (Math.abs(Math.abs(x) - half + 1.3) < 0.55 && Math.abs(py - y) < 0.55 ? { light: 0.12 } : null),
  })),
  { shape: put(box(1.5, 1, 0.8, 0.3), [0, 15.6, 4]), ramp: 'bass', light: 0.8, gain: 0.2 },
  { shape: joined([limb([4.4, 19.6, 0], [2.6, 24.4, -1.4], 0.9), limb([-4.4, 19.6, 0], [-2.6, 24.4, -1.4], 0.9), limb([2.6, 24.4, -1.4], [-2.6, 24.4, -1.4], 0.9)]), ramp: 'brown', light: 0.4, gain: 0.7 },
], { from: 0.08, turn: 0.2 });

// One shell, its brass end down, at (x, y, z).
const shell = (at, turn) => [
  { shape: put(tube(2.1, 3.6, 0.5), at, turn), ...SHELL, light: 0.42 },
  { shape: put(joined([put(tube(2.2, 1.3, 0.2), [0, -3.8, 0]), put(tube(2.6, 0.35, 0.1), [0, -5.1, 0])]), at, turn), ...BRASS },
];
// Four standing together and one lying in front.
const shells = () => lay([
  ...[-7.2, -2.4, 2.4, 7.2].flatMap((x, i) => shell([x, 5.6, -3 + (i % 2) * 0.8], [0, 0, (i - 1.5) * 0.03])), ...shell([4, 2.5, 5.4], [0, 0.3, 1.62]),
], { turn: 0.15, from: 0.2, scale: 1.15 });

const shellbox = () => lay([
  {
    shape: less(put(box(11, 5.6, 6, 0.5), [0, 5.6, 0]), put(box(10, 5, 5), [0, 10.6, 0])), ramp: 'olive', light: 0.42, gain: 0.72, mottle: 0.12,
    paint: (x, y, z) => (y < 7.6 && y > 3 && z > 5.4 ? { ramp: 'red', light: Math.abs(((x + 30) % 5) - 2.5) < 1.5 && y > 4 && y < 6.8 ? 0.75 : 0.32, gain: 0.4 } : null),
  },
  ...Array.from({ length: 8 }, (_, i) => ({ shape: put(tube(2, 1.6, 0.4), [-7.4 + (i % 4) * 4.9, 9.6 + (i % 3) * 0.3, i < 4 ? -2.4 : 2.4]), ...BRASS })),
  { shape: put(box(11, 0.6, 5.8, 0.3), [0, 14, -9.4], [-1.15, 0, 0]), ramp: 'olive', light: 0.34, gain: 0.7, mottle: 0.1 },
], { from: 0.42 });

export const sprites = [
  ['medkit', medkit], ['stim', stim], ['flask', flask], ['helmet', helmet], ['vest', vest], ['shells', shells], ['shellbox', shellbox],
];
