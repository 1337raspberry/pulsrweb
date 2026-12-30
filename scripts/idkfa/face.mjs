// The face in the status bar: a welder with a shaven head, a nose broken long ago, a ginger beard
// and goggles pushed up out of the way. The head is modelled and photographed like everything
// else; the eyes and the mouth are then drawn on a pixel at a time, since at this size a single
// pixel says where someone is looking.
import { ball, egg, joined, limb, melted, noise, photograph, put, ring, tube, worn } from './kit.mjs';
import { dot, dotAt, draw, rough } from './bits.mjs';
import { RAMP, ink } from '../../src/looks/print/idkfa-palette.js';

const WIDE = 24;
const TALL = 29;
// How far the head turns to look aside, in eighths of a turn.
const ASIDE = 0.62;
// How far the goggles have slipped at each state of wear, in radians and units.
const SLIPPED = [0, -0.05, 0.13, 0.2, 0.3];

const SKIN = { ramp: 'skin', light: 0.44, gain: 0.72, mottle: 0.05 };
const BEARD = { ramp: 'rust', light: 0.46, gain: 0.8, mottle: 0.3 };

// `brows` is [how far in the inner ends come down, how far the whole brow lifts], `jaw` how far
// the mouth is open, both in units.
function head({ wear, brows: [frown, lift], jaw = 0, dead = false }) {
  const brow = (side) => limb([side * 1.4, 18.6 - frown + lift, 8.4], [side * 6.6, 18.9 + frown * 0.55 + lift, 6.5], 1.35, 1.05);
  const slip = dead ? 0.12 : SLIPPED[wear];
  const lower = dead ? 7.4 : wear * 0.22;
  const goggles = (parts) => parts.map((part) => ({ ...part, shape: put(part.shape, [0, 23.2 - lower, 0], [0, 0, slip]) }));
  // Cuts and bruises, more of them with wear: skin that has gone red or purple at a point.
  const hurt = (x, y, z) => {
    const run = noise(x * 0.9 + 4, y * 0.22, 3);
    if (wear >= 1 && Math.abs(x - 5.4 - (y - 19) * 0.3) < 0.7 && y > 16.5 && y < 21.5) return { ramp: 'red', light: 0.4, gain: 0.4, mottle: 0.12 };
    if (wear >= 2 && x < -4.5 && y < 13.6 && y > 9.5) return { ramp: 'pink', light: 0.3 };
    if (wear >= 3 && x > 1.8 && y < 22 && run > 0.12) return { ramp: 'red', light: 0.36, gain: 0.4, mottle: 0.12 };
    if (wear >= 4 && ((run > 0.1 && y < 24) || noise(x * 0.5, y * 0.4, 9) > 0.22)) return { ramp: 'red', light: 0.32, gain: 0.4, mottle: 0.12 };
    return null;
  };
  return [
    // The skull, cheeks and brow; then the ears.
    { shape: melted(1.6, [put(egg(8.4, 9.6, 9), [0, 18.4, -0.5]), put(egg(7.6, 6.5, 7), [0, 11.6, 0.6]), put(ball(2.6), [5, 13, 4.6]), put(ball(2.6), [-5, 13, 4.6]), brow(1), brow(-1)]), ...SKIN, paint: hurt },
    { shape: joined([put(egg(1.5, 2.6, 1.8), [9.2, 15, -1]), put(egg(1.5, 2.6, 1.8), [-9.2, 15, -1])]), ...SKIN, light: 0.36 },
    // The nose, bent to one side half way down.
    { shape: melted(0.8, [limb([0.2, 17.4, 8], [1.1, 14.6, 10.2], 1.05, 1.25), limb([1.1, 14.6, 10.2], [-0.1, 12.6, 10.8], 1.25, 1.7), put(ball(1.1), [1.5, 12.3, 9.4]), put(ball(1.1), [-1.6, 12.3, 9.4])]), ...SKIN, light: 0.52, paint: (x, y) => (wear >= 2 && y < 11.9 && x > -0.4 && x < 2.4 ? { ramp: 'red', light: 0.4, gain: 0.4, mottle: 0.12 } : wear >= 1 && y > 14.2 && y < 15.6 ? { ramp: 'pink', light: 0.45 } : null) },
    // Eyebrows the colour of the beard.
    { shape: joined([1, -1].map((side) => limb([side * 1.8, 18.7 - frown + lift, 9.7], [side * 6.2, 19.1 + frown * 0.6 + lift, 7.7], 0.75, 0.5))), ...BEARD, light: 0.36 },
    // The beard and moustache, which the jaw carries down as it opens.
    {
      shape: worn(melted(1.2, [
        put(egg(7.4, 5.2, 5.6), [0, 6.2 - jaw * 0.7, 3.4]), limb([6.9, 14, 1], [6, 7.5, 3], 1.5, 2.6), limb([-6.9, 14, 1], [-6, 7.5, 3], 1.5, 2.6),
        limb([0.6, 11, 9], [4.4, 9.4, 7], 1.25, 1.2), limb([-0.6, 11, 9], [-4.4, 9.4, 7], 1.25, 1.2),
      ]), (x, y, z) => noise(x * 1.1, y * 0.6, z) * 0.45),
      ...BEARD,
      paint: (x, y) => ((wear >= 3 || (wear === 2 && y > 8.6)) && Math.abs(x - 0.4 - rough(Math.floor(y)) * 1.2) < 1.1 ? { ramp: 'red', light: 0.3, gain: 0.4, mottle: 0.12 } : null),
    },
    // The swollen eye.
    ...(wear >= 3 && !dead ? [{ shape: put(egg(3.1, 2.3 + (wear - 3) * 0.3, 2.2), [-4.1, 15.4, 6.8]), ramp: 'pink', light: 0.2, gain: 0.5, paint: (x, y) => (y > 15.4 ? { ramp: 'purple', light: 0.12, gain: 0.35 } : null) }] : []),
    // The goggles on their strap.
    ...goggles([
      { shape: put(ring(9.2, 1), [0, 0, -0.4], [0.14, 0, 0]), ramp: 'grey', light: 0.12, gain: 0.4 },
      { shape: joined([1, -1].map((side) => put(tube(3.3, 1.5, 0.5), [side * 3.7, 0.4, 7.4], [Math.PI / 2 - 0.18, side * 0.32, 0]))), ramp: 'gold', light: 0.2, gain: 0.7, shine: 0.6 },
      { shape: joined([1, -1].map((side) => put(tube(2.3, 1.75, 0.3), [side * 3.7, 0.4, 7.4], [Math.PI / 2 - 0.18, side * 0.32, 0]))), ramp: 'steel', light: 0.12, gain: 0.4, shine: 1.1 },
    ]),
    // The collar of the boiler suit.
    { shape: joined([limb([-11, 0, 0], [-2.5, -1.4, 6], 3, 2), limb([11, 0, 0], [2.5, -1.4, 6], 3, 2)]), ramp: 'blue', light: 0.14, gain: 0.4 },
  ];
}

const KEY = {
  w: ['grey', 0.97], v: ['grey', 0.74], k: ['grey', 0], r: ['red', 0.3], R: ['red', 0.55], b: ['red', 0.1], s: ['skin', 0.22], d: ['rust', 0.05], t: ['grey', 0.9], T: ['grey', 0.6], p: ['purple', 0], g: ['steel', 0.35],
};

// Both eyes as rows of letters, our left one first, and where they go. `shut` is the swollen one.
const EYES = {
  ahead: ['ssss', 'wkkw', 'vkkv'],
  left: ['ssss', 'kkww', 'kkvv'],
  right: ['ssss', 'wwkk', 'vvkk'],
  ouch: ['wwww', 'wkkw', 'wwww'],
  grin: ['ssss', 'wkkw', 'ssss'],
  rage: ['ssss', 'wkkw', 'RvvR'],
  shut: ['pppp', 'kkkk'],
  dead: ['k..k', '.kk.', 'k..k'],
};
const MOUTHS = {
  plain: ['dkkkkkd'],
  grin: ['k.......k', 'kttTttTtk', '.dttTttd.'],
  gap: ['k.......k', 'kttkktTtk', '.dttkttd.'],
  ouch: ['.dkkkd.', 'dkbbbkd', 'dkbrbkd', 'dkrrrkd', '.dkkkd.'],
  rage: ['dtTtTtTd', 'kkkkkkkk', 'dTtTtTtd'],
  dead: ['.kkkkk.', '..RR...'],
};

// The colours the goggles' glass comes out in.
const GLASS = new Set(Array.from({ length: RAMP.steel.size }, (_, i) => RAMP.steel.at + i));

function face(wear, look) {
  const turn = { left: -ASIDE, right: ASIDE }[look] ?? 0;
  const brows = { ouch: [-1.1, 1.3], rage: [1.7, -0.5], grin: [0.5, 0.5], dead: [-0.4, 0] }[look] ?? [0.35, 0];
  const dead = look === 'dead';
  const sprite = photograph(head({ wear, brows, jaw: { ouch: 2.6, rage: 0.8, grin: 0.4 }[look] ?? 0, dead }), {
    turn, from: dead ? -0.12 : 0.02, frame: [-WIDE / 2, WIDE / 2, 0, TALL], middle: 14, far: 110, crop: false, grit: 0.05, ink: 0.4, lamp: [-0.5, 0.75, 0.7],
  });
  // The features go round with the head, those further out less far.
  const aside = Math.round(turn * 4.6);
  const lift = look === 'ouch' ? 0 : 1;
  if (!dead) {
    const eye = EYES[look] ?? EYES.ahead;
    if (wear >= 3) draw(sprite, 6 + aside, 13, EYES.shut, KEY);
    else draw(sprite, 6 + aside, 11 + lift, eye, KEY);
    draw(sprite, 14 + aside, 11 + lift, eye, KEY);
  }
  const mouth = MOUTHS[look === 'grin' && wear >= 3 ? 'gap' : look] ?? MOUTHS.plain;
  draw(sprite, Math.round(12 + aside * 1.15 - mouth[0].length / 2), { grin: 19, rage: 19, ouch: 19 }[look] ?? 20, mouth, KEY);
  // A glint low in each glass of the goggles, which burns with the music's top end.
  for (let x = 1; x < WIDE - 1; x++) {
    for (let y = TALL - 2; y > 0; y--) {
      if (!GLASS.has(dotAt(sprite, x, y)) || y > 15) continue;
      const [right, below, left, above] = [[1, 0], [0, 1], [-1, 0], [0, -1]].map(([dx, dy]) => GLASS.has(dotAt(sprite, x + dx, y + dy)));
      if (left && above && !right && !below) dot(sprite, x, y, ink('treble', 0.8));
    }
  }
  return sprite;
}

const LOOKS = ['left', 'ahead', 'right', 'ouch', 'grin', 'rage'];
export const sprites = [
  ...[0, 1, 2, 3, 4].flatMap((wear) => LOOKS.map((look) => [`face-${wear}-${look}`, () => face(wear, look)])),
  ['face-dead', () => face(4, 'dead')],
];
