// Small tools shared by the models of the corridor game's guns, face, goods and props: moving a
// whole group of parts at once, gloved hands, and drawing single pixels onto a finished sprite.
import { CLEAR, ink } from '../../src/looks/print/idkfa-palette.js';
import { joined, limb, melted, noise, put, trimmed, worn } from './kit.mjs';

// The same turn and move as `put` gives a shape, for a single point: where it ends up.
export function moved([x, y, z], [tx, ty, tz], [rx = 0, ry = 0, rz = 0] = []) {
  const [cx, sx, cy, sy, cz, sz] = [Math.cos(rx), Math.sin(rx), Math.cos(ry), Math.sin(ry), Math.cos(rz), Math.sin(rz)];
  [y, z] = [y * cx - z * sx, y * sx + z * cx];
  [x, z] = [x * cy + z * sy, z * cy - x * sy];
  [x, y] = [x * cz - y * sz, x * sz + y * cz];
  return [x + tx, y + ty, z + tz];
}

// And back again: a point of the world as the moved group's own.
export function unmoved([x, y, z], [tx, ty, tz], [rx = 0, ry = 0, rz = 0] = []) {
  const [cx, sx, cy, sy, cz, sz] = [Math.cos(rx), Math.sin(rx), Math.cos(ry), Math.sin(ry), Math.cos(rz), Math.sin(rz)];
  [x, y, z] = [x - tx, y - ty, z - tz];
  [x, y] = [x * cz + y * sz, y * cz - x * sz];
  [x, z] = [x * cy - z * sy, z * cy + x * sy];
  [y, z] = [y * cx + z * sx, z * cx - y * sx];
  return [x, y, z];
}

// A list of parts moved and turned as one.
export const group = (parts, at, turn = []) => parts.map((part) => ({
  ...part,
  shape: put(part.shape, at, turn),
  ...(part.paint && { paint: (x, y, z) => part.paint(...unmoved([x, y, z], at, turn)) }),
}));

// A point on a round bar that lies along z: `angle` in degrees, 0 to our right and 90 up.
const round = (angle, r, z) => [Math.cos((angle * Math.PI) / 180) * r, Math.sin((angle * Math.PI) / 180) * r, z];

// A hand in a work glove, khaki cloth with its fingers dipped in dark rubber, closed round a bar
// of radius `r` that lies along z, with the hand's middle at z 0. Angles are in degrees round the
// bar, 0 to our right and 90 up.
//   palm      where the palm lies
//   fingers   [from, to], where the fingers start and how far round they reach
//   thumb     [from, to, slant], the same for the thumb, `slant` how far along it leans
//   arm       where the elbow is, a point of the group's own
export function hand({ r, palm, fingers, thumb, arm, size = 1 }) {
  const thick = 1.05 * size;
  const wide = 2.12 * size;
  const cloth = [];
  const rubber = [];
  for (let i = 0; i < 4; i++) {
    const z = (i - 1.5) * wide;
    // The little finger and the first are shorter than the two between.
    const reach = (fingers[1] - fingers[0]) * (i === 0 ? 0.82 : i === 3 ? 0.9 : 1);
    const at = (t, up = 0) => round(fingers[0] + reach * t, r + thick * 0.85 + up, z);
    cloth.push(limb(at(0, 0.3), at(0.34, 0.5), thick * 1.1, thick * 1.12));
    rubber.push(limb(at(0.38, 0.5), at(0.7, 0.15), thick * 1.12, thick * 1.02));
    rubber.push(limb(at(0.7, 0.15), at(1, -0.15), thick * 1.02, thick * 0.86));
  }
  const heel = round(palm, r + thick * 1.5, 0);
  const down = (t) => [0, 1, 2].map((i) => heel[i] + (arm[i] - heel[i]) * t);
  // The back of the hand: a bone from the wrist to each knuckle, spreading as they go.
  const wrist = down(0.1);
  const back = [0, 1, 2, 3].map((i) => {
    const z = (i - 1.5) * wide;
    return limb([wrist[0], wrist[1], wrist[2] + z * 0.42], round(fingers[0] - 6, r + thick * 1.2, z), thick * 1.35, thick * 1.28);
  });
  // The thumb: its mound, running up out of the wrist, and two joints lying along the bar.
  const tilt = thumb[2] ?? 0;
  const bent = thumb[0] + (thumb[1] - thumb[0]) * 0.5;
  const root = round(thumb[0], r + thick * 1.15, tilt * 0.3);
  const joint = round(bent, r + thick * 1.2, tilt * 0.68);
  const mound = melted(0.9, [limb(down(0.05), root, thick * 1.7, thick * 1.45), limb(root, joint, thick * 1.36, thick * 1.1)]);
  rubber.push(limb(joint, round(thumb[1], r + thick * 0.85, tilt), thick * 1.16, thick * 0.92));
  return [
    { shape: melted(0.35, [melted(0.8, [limb(wrist, down(0.26), 2.2 * size, 2.3 * size), ...back]), mound, joined(cloth)]), ramp: 'olive', light: 0.12, gain: 0.52, mottle: 0.08 },
    { shape: joined(rubber), ramp: 'grey', light: 0.05, gain: 0.26, shine: 0.22 },
    // A strap round the wrist, then the sleeve, rucked where it meets it.
    { shape: limb(down(0.22), down(0.33), 2.7 * size, 2.9 * size), ramp: 'brown', light: 0.1, gain: 0.36, mottle: 0.06 },
    {
      shape: worn(limb(down(0.36), arm, 3.5 * size, 4.6 * size), (x, y, z) => noise(x * 0.5, y * 0.8, z * 0.5) * 0.35),
      ramp: 'grey', light: 0.06, gain: 0.26, mottle: 0.05,
    },
  ];
}

// A blank sprite, clear all over.
export const blank = (w, h, ox = 0, oy = 0) => ({ w, h, ox, oy, data: new Uint8Array(w * h).fill(CLEAR) });

// Sets one pixel, if it is inside.
export function dot(sprite, x, y, colour) {
  if (x >= 0 && y >= 0 && x < sprite.w && y < sprite.h) sprite.data[Math.floor(x) * sprite.h + Math.floor(y)] = colour;
}
export const dotAt = (sprite, x, y) => (x >= 0 && y >= 0 && x < sprite.w && y < sprite.h ? sprite.data[x * sprite.h + y] : CLEAR);

// Draws rows of letters onto a sprite with their first at (left, top), each letter a colour by
// `key`, { letter: [ramp, brightness] }. A letter that is not in the key is left as it was.
export function draw(sprite, left, top, rows, key) {
  rows.forEach((row, y) => [...row].forEach((letter, x) => {
    if (key[letter]) dot(sprite, left + x, top + y, key[letter] === CLEAR ? CLEAR : ink(...key[letter]));
  }));
  return sprite;
}

// The same rough number, 0 to 1, for the same three whole numbers.
export function rough(a, b = 0, c = 0) {
  let h = Math.imul(a + 101, 374761393) ^ Math.imul(b + 57, 668265263) ^ Math.imul(c + 13, 1103515245);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// Takes off single pixels that hang in the air with nothing beside them.
export function tidy(sprite) {
  const { w, h, data } = sprite;
  const was = data.slice();
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) {
      let beside = 0;
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) if ((dx || dy) && x + dx >= 0 && y + dy >= 0 && x + dx < w && y + dy < h && was[(x + dx) * h + y + dy] !== CLEAR) beside += 1;
      if (beside < 2) data[x * h + y] = CLEAR;
    }
  }
  return trimmed(sprite);
}
