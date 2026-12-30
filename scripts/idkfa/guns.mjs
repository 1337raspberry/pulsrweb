// The guns in hand, as seen over them by whoever is holding them.
//
// They are modelled where they are held: the eye is at (0, 0, EYE) looking down the z axis away
// from us, so that what is near the eye is drawn as large as the game's own view would draw it.
// A sprite's (ox, oy) is the point that goes at the bottom middle of the view.
import { box, joined, less, limb, photograph, put, trimmed, tube } from './kit.mjs';
import { ink } from '../../src/looks/print/idkfa-palette.js';
import { blank, dot, group, hand, moved, rough } from './bits.mjs';

// How far the eye is from the picture's plane, in units, and pixels to a unit there. Together
// they are the game's own lens: 160 pixels to a unit one unit off.
const EYE = 40;
const SCALE = 4;
// Rows from the middle of the view to its foot, and how far a gun is drawn on below that, since
// the bob lifts it.
const HALF = 84;
const BELOW = 20;

// A point `deep` units in front of the eye.
const ahead = (x, y, deep) => [x, y, EYE - deep];
// Where such a point is drawn, in pixels from the sprite's (ox, oy), y down.
const seenAt = ([x, y, z]) => {
  const deep = EYE - z;
  return [(x * EYE * SCALE) / deep, (-y * EYE * SCALE) / deep - HALF];
};

const LAMP = [-0.55, 0.9, 0.42];
const shoot = (parts, { wide = 70, tall = 70, fine = Number(process.env.FINE ?? 3) } = {}) => photograph(parts, {
  far: EYE, from: 0, middle: 0, scale: SCALE, lamp: LAMP, fine, grit: 0.04, ink: 0.45,
  frame: [-wide / SCALE, wide / SCALE, (-HALF - BELOW) / SCALE, (tall - HALF) / SCALE],
  foot: [0, -HALF / SCALE],
});

// A bar along z from `from` to `to`, both how far ahead of the gun's own middle.
const along = (r, from, to, x = 0, y = 0, bevel = 0.15) => put(tube(r, (to - from) / 2, bevel), [x, y, -(from + to) / 2], [Math.PI / 2, 0, 0]);
const block = (a, b, from, to, x = 0, y = 0, bevel = 0.3) => put(box(a, b, (to - from) / 2, bevel), [x, y, -(from + to) / 2]);

// ---- the shotgun -----------------------------------------------------------------------------

// Its own middle is the front of the breech, with the barrel running away from there.
const MUZZLE = 33;
const STEEL = { ramp: 'steel', light: 0.17, gain: 0.52, shine: 1.1, mottle: 0.04 };
const DARK = { ramp: 'grey', light: 0.1, gain: 0.3, shine: 0.75, mottle: 0.05 };
const BRIGHT = { ramp: 'grey', light: 0.42, gain: 0.7, shine: 0.7 };
const WOOD = { ramp: 'rust', light: 0.34, gain: 0.75, shine: 0.3, mottle: 0.12 };
const BRASS = { ramp: 'gold', light: 0.32, gain: 0.6, shine: 0.4 };

// `back` is how far the fore-end has been drawn towards us, in units, `left` and `right` where
// the elbows are, as points of the gun's own, and `open` whether the breech stands open.
function shotgun({ back = 0, left, right, open = false }) {
  const [from, to] = [5 - back, 16 - back];
  const parts = [
    // The barrel, with a flat rib down its top, and the bead at its end.
    { shape: less(along(1.9, -1, MUZZLE), along(1.3, MUZZLE - 2, MUZZLE + 1)), ...STEEL },
    { shape: block(0.5, 0.3, 0, MUZZLE - 0.6, 0, 2, 0.1), ...DARK },
    { shape: put(box(0.42, 0.5, 0.4, 0.2), [0, 2.7, -MUZZLE + 1.2]), ...BRASS },
    // The tube the shells wait in, and the band that ties it to the barrel.
    { shape: along(1.4, -1, MUZZLE - 4, 0, -3.1), ...DARK },
    { shape: joined([along(2.4, MUZZLE - 6.6, MUZZLE - 4.8), along(1.9, MUZZLE - 6.6, MUZZLE - 4.8, 0, -3.1)]), ...DARK, light: 0.24, gain: 0.6 },
    // The fore-end, ribbed for the grip.
    {
      shape: along(3.5, from, to, 0, -2.4, 0.9), ...WOOD,
      paint: (x, y, z) => (Math.abs(((z + 100 - back) % 1.9) - 0.95) < 0.26 ? { light: 0.08 } : null),
    },
    // The breech, stepped down at its sides, with the way the shells go out on its right.
    {
      shape: joined([block(2.7, 2.7, -14, 0.6, 0, -1.6, 0.9), block(1.7, 0.8, -13, 0, 0, 1.3, 0.6)]), ...DARK, light: 0.13, gain: 0.32,
      // Cut lines across its top, worn bright along the edges of the step.
      paint: (x, y, z) => {
        if (y > 1.6 && Math.abs(x) < 1 && z > 3 && z < 10 && ((z * 2) % 2) < 0.9) return { light: 0 };
        return Math.abs(Math.abs(x) - 1.55) < 0.17 && y > 1.5 ? { light: 0.36 } : null;
      },
    },
    { shape: block(0.5, 0.9, -6.6, -1.4, 2.5, 0, 0.2), ...(open ? { ramp: 'grey', light: 0.02, gain: 0.1 } : BRIGHT) },
    { shape: joined([-1.2, -11.6].map((z) => put(box(1.8, 0.3, 0.3, 0.1), [0, 2.05, -z]))), ...BRIGHT, light: 0.3 },
    // Spare shells in loops down the left side.
    { shape: block(0.35, 1.2, -11.4, -0.6, -2.9, -1.2, 0.2), ramp: 'brown', light: 0.2, gain: 0.6 },
    ...[0, 1, 2, 3].flatMap((i) => [
      { shape: put(tube(0.82, 1.6, 0.2), [-3.7, -1.6, 2 + i * 2.5]), ramp: 'red', light: 0.36, gain: 0.7, shine: 0.3 },
      { shape: put(tube(0.9, 0.35, 0.15), [-3.7, 0.2, 2 + i * 2.5]), ...BRASS },
    ]),
    // The grip the right hand is on.
    { shape: limb([0, -2, 13], [0, -8, 19], 2, 2.3), ...WOOD },
  ];
  const middle = -(from + to) / 2;
  parts.push(...group(hand({
    r: 3.3, palm: 215, fingers: [265, 402], thumb: [186, 118, -3.4], arm: [left[0], left[1] + 2.4, left[2] - middle], size: 1.2,
  }), [0, -2.4, middle]));
  if (right) {
    parts.push(...group(hand({
      r: 2.2, palm: 330, fingers: [270, 170], thumb: [20, 105, -3], arm: right, size: 1.1,
    }), [0, -5, 15], [-0.7, 0, 0]));
  }
  return parts;
}

// Where the gun is held, and how it is turned, in each picture. The first is held ready; in the
// rest it is swung up to the left so that its side shows, while the left hand works the fore-end.
const HOLDS = [
  { at: ahead(0, -9.2, 21), turn: [0.02, 0, 0], left: [-14, -11, 7], right: [9, -8, 14] },
  { at: ahead(4, -9.6, 25), turn: [0.34, 0.42, 0.1], left: [-13, -16, 12], right: [11, -9, 12] },
  { at: ahead(8, -9.4, 27), turn: [0.42, 0.72, 0.16], left: [-10, -18, 14], right: [11, -9, 12], back: 5.5, open: true },
  { at: ahead(6, -9.6, 26), turn: [0.38, 0.58, 0.12], left: [-12, -17, 12], right: [11, -9, 12], back: 1.5 },
];
const shotgunHeld = (n) => () => shoot(group(shotgun(HOLDS[n]), HOLDS[n].at, HOLDS[n].turn), n ? { wide: 150, tall: 125 } : {});

const shotgunMuzzle = seenAt(moved([0, 0, -MUZZLE], HOLDS[0].at, HOLDS[0].turn));

// ---- fire at the muzzle ----------------------------------------------------------------------

// A ragged star of fire at (x, y), in pixels from the gun's (ox, oy): `arms` long tongues and a
// hot middle, `r` pixels across to the tips, `seed` for its shape.
function burst([x, y], { r, arms, seed, core = 0.36, squash = 1 }) {
  const wide = Math.ceil(r) + 2;
  const sprite = blank(wide * 2, wide * 2, wide - Math.round(x), wide - Math.round(y));
  const tongues = Array.from({ length: arms }, (_, i) => ({
    angle: ((i + (rough(i, seed) - 0.5) * 0.7) / arms) * Math.PI * 2,
    long: 0.55 + 0.45 * rough(i, seed, 1), thick: 0.13 + 0.1 * rough(i, seed, 2),
  }));
  for (let px = 0; px < sprite.w; px++) {
    for (let py = 0; py < sprite.h; py++) {
      const [dx, dy] = [(px + 0.5 - wide) / r, (py + 0.5 - wide) / r / squash];
      const far = Math.hypot(dx, dy);
      // How deep in the fire it is: in the round middle, or in one of the tongues.
      let heat = 1 - far / core;
      for (const { angle, long, thick } of tongues) {
        const [out, side] = [dx * Math.cos(angle) + dy * Math.sin(angle), Math.abs(dy * Math.cos(angle) - dx * Math.sin(angle))];
        if (out > 0 && out < long) heat = Math.max(heat, (1 - out / long) ** 0.7 * (1 - side / (thick * (1 - out / long) + 0.012)));
      }
      heat += (rough(px, py, seed) - 0.5) * 0.16;
      if (heat > 0.04) dot(sprite, px, py, ink('fire', Math.min(1, 0.26 + heat * 1.25)));
    }
  }
  // Sparks thrown clear of it.
  for (let i = 0; i < 16; i++) {
    const [angle, far] = [rough(i, seed, 5) * Math.PI * 2, (0.6 + 0.4 * rough(i, seed, 6)) * r];
    dot(sprite, wide + Math.cos(angle) * far, wide + Math.sin(angle) * far * squash, ink('fire', 0.85 - rough(i, seed, 7) * 0.5));
  }
  return trimmed(sprite);
}

// ---- the chaingun ----------------------------------------------------------------------------

const BARRELS = 6;
const SPOUT = 25;
// How far each barrel's middle is from the bundle's, and how thick it is, in units.
const SPREAD = 2.75;
const BORE = 1.18;
const CHAIN_AT = ahead(0, -9.4, 18);

// `spun` is how far round the barrels have turned, as a share of the way to the next one.
function chaingun(spun) {
  const barrels = Array.from({ length: BARRELS }, (_, i) => {
    const angle = ((i + spun) / BARRELS) * Math.PI * 2;
    return along(BORE, -4, SPOUT, Math.cos(angle) * SPREAD, Math.sin(angle) * SPREAD, 0.3);
  });
  const collar = (at, long, r) => along(r, at, at + long, 0, 0, 0.3);
  const notches = (x, y) => Math.floor(((Math.atan2(y, x) / Math.PI) * 8) + 16 + spun * 2) % 2;
  return [
    { shape: joined(barrels), ...STEEL, light: 0.2, gain: 0.5 },
    { shape: along(1.6, -4, SPOUT - 2), ramp: 'grey', light: 0.02, gain: 0.1 },
    { shape: joined([collar(SPOUT - 4, 1.7, 4.15), collar(8, 1.5, 4.15)]), ...DARK, light: 0.24, gain: 0.5, paint: (x, y) => (notches(x, y) ? { light: 0.12 } : null) },
    // The drum the barrels turn in, a band of worn paint round it, and the body behind, lower.
    {
      shape: collar(-6, 5, 4.5), ...DARK, light: 0.17, gain: 0.42,
      paint: (x, y, z) => (z > 1.8 && z < 3.8 ? { ramp: 'gold', light: ((Math.atan2(y, x) * 4 + z * 0.8 + 40) % 2) < 1 ? 0.3 : -0.2, gain: 0.5 } : null),
    },
    {
      shape: joined([block(3.1, 2.6, -14, -5, 0, -0.9, 0.7), block(1.1, 0.8, -14, -5, 0, 2, 0.4)]), ...DARK, light: 0.12, gain: 0.34,
      paint: (x, y, z) => (Math.abs(x) > 1.4 && y > 1.4 && Math.abs(((z + 20) % 2) - 1) < 0.32 ? { light: -0.05 } : null),
    },
    { shape: joined([-1, 1].flatMap((side) => [6.2, 9.8].map((z) => put(tube(0.42, 0.3, 0.1), [side * 2.4, 1.8, z])))), ...BRIGHT, light: 0.35 },
    // The belt coming up from the left into the body.
    ...Array.from({ length: 6 }, (_, i) => {
      const [x, y, z] = [-3.8 - i * 1.15, 0.7 - i * i * 0.2 - i * 0.1, 5.6 - i * 0.25];
      return [
        { shape: put(tube(0.52, 1.7, 0.2), [x, y, z], [Math.PI / 2, 0, 0]), ...BRASS },
        { shape: put(tube(0.42, 0.7, 0.3), [x, y, z - 2.1], [Math.PI / 2, 0, 0]), ramp: 'rust', light: 0.4, gain: 0.6 },
      ];
    }).flat(),
    ...group(hand({ r: 3, palm: 330, fingers: [285, 190], thumb: [5, 68, -3], arm: [11, -10, 9], size: 1.15 }), [1.4, -1.4, 5.5]),
    ...group(hand({ r: 4, palm: 215, fingers: [262, 372], thumb: [184, 124, -3], arm: [-13, -13, 10], size: 1.15 }), [0, -0.5, -4]),
  ];
}
// The fire is round the upper barrels, at the very end.
const SPOUT_AT = seenAt(moved([0, 1, -SPOUT], CHAIN_AT, [0.02, 0, 0]));

export const sprites = [
  ['shotgun-0', shotgunHeld(0)],
  ['shotgun-1', shotgunHeld(1)],
  ['shotgun-2', shotgunHeld(2)],
  ['shotgun-3', shotgunHeld(3)],
  ['shotgun-flash-0', () => burst(shotgunMuzzle, { r: 42, arms: 12, seed: 5, core: 0.46, squash: 0.9 })],
  ['shotgun-flash-1', () => burst(shotgunMuzzle, { r: 31, arms: 9, seed: 8, core: 0.48, squash: 0.9 })],
  ['chaingun-0', () => shoot(group(chaingun(0), CHAIN_AT, [0.02, 0, 0]))],
  ['chaingun-1', () => shoot(group(chaingun(0.5), CHAIN_AT, [0.02, 0, 0]))],
  ['chaingun-flash-0', () => burst(SPOUT_AT, { r: 33, arms: 9, seed: 21, core: 0.46 })],
  ['chaingun-flash-1', () => burst(SPOUT_AT, { r: 28, arms: 8, seed: 34, core: 0.5 })],
];
