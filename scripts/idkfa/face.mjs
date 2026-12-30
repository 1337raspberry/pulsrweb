// The face in the status bar: a man with a very big jaw. He has his chin up and looks off past
// us, with a short dark beard, his hair combed back, and a neck as broad as his head. Everything
// else is modelled and photographed; he is drawn a pixel at a time, since at this size a single
// pixel says where someone is looking, and whether he is pleased. He is in black and white, as in
// an old photograph, so that a cut or a black eye is the only colour on him.
import { ink } from '../../src/looks/print/idkfa-palette.js';
import { blank, dot, draw } from './bits.mjs';

const WIDE = 28;
const TALL = 30;

// The plain wall behind him, lightest beside his face: without it dark hair would be lost in the
// bar's dark frame.
const WALL = { ramp: 'grey', light: 0.42, falls: 0.013, x: 19, y: 12 };

// The colours, by letter: hair and beard from dark to light, skin from light to dark, then the
// teeth, the lip, the eyes and what he gets in a fight.
const KEY = {
  k: ['grey', 0], h: ['grey', 0.07], H: ['grey', 0.19], L: ['grey', 0.33], M: ['grey', 0.5],
  b: ['grey', 0], B: ['grey', 0.06], D: ['grey', 0.13], E: ['grey', 0.2], F: ['grey', 0.28], G: ['grey', 0.37],
  1: ['grey', 0.98], 2: ['grey', 0.82], 3: ['grey', 0.68], 4: ['grey', 0.54], 5: ['grey', 0.4], 6: ['grey', 0.26], 7: ['grey', 0.14],
  W: ['grey', 0.98], w: ['grey', 0.7], K: ['grey', 0], p: ['grey', 0.3],
  r: ['red', 0.52], R: ['red', 0.32], v: ['purple', 0.35], V: ['purple', 0.12], t: ['grey', 0.95], T: ['grey', 0.74],
};

// All of him but the brows, the eyes and the mouth. The light comes hard from the far side: it
// catches the edge of the far cheek and leaves the eyes and the hollows in shadow. A crease runs
// down from the nose and parts the beard on the cheek from the beard on the chin, which hangs out
// square below the rest and is as wide as the face.
const HEAD = [
  '............................',
  '..........HLLLLHHHh.........',
  '.......HLMMLLLMMLLLHHh......',
  '......LMMLLMMLLLLLLLHHHh....',
  '.....HMLLMLLHHHLLHHHHHHHh...',
  '.....LMLLHHHh443333444hhh...',
  '.....LLHHHh54322222233445h..',
  '.....HLHHh543222222223345h..',
  '.....HHHHh5432222223322345..',
  '.....hHHh54333333343333445..',
  '.....hHh5444333333343333445.',
  '....54hh5435666665526666621.',
  '...435hh4334466665325566621.',
  '...546hB3322223345322344521.',
  '...5454D4222223542222344621.',
  '....54bDE422224653222356621.',
  '.....4bDED43225bb666bbb5621.',
  '.....3bDEED426bBBBBBBBBb562.',
  '.....3bDEFED5bBBBBBBBBBBb52.',
  '.....3bDEFFEDbBBBBBBBBBb5b..',
  '.....33bDEFFEbDBBBBBBBBDDb..',
  '.....333bDEEEbDEBBBBBBDEEDb.',
  '.....3333bBDEbDEFFFGFFFEEDb.',
  '.....33334bbBbDEFFGGGFFEEDb.',
  '....33334466bbDEFFGGGFFEEDb.',
  '....333344566bBDEEFFFFEEDDb.',
  '...33333445667kbBDDDDDDDDBb.',
  '..3333333445667kkbbbbbbbbb..',
  '.2333333334455667713........',
  '22333333333445566711344445..',
];

// The brows and the eyes under them, heavy and straight, and little to be seen under them but
// where they look. Each is laid over the head at a place of its own: across, down, the rows.
const BROWS = ['hhHHHhh...hHHhh', '.kkkkkkk..kkkkk'];
const EYES = {
  ahead: [11, 9, [...BROWS, '.k6WKk6...kWKk']],
  left: [11, 9, [...BROWS, '.k6WKk6...kWKk']],
  right: [11, 9, [...BROWS, '.k66WK6...k6WK']],
  grin: [11, 9, [...BROWS, '.k6KKKk...kKKk', '..55555....555']],
  ouch: [11, 8, ['.hHHHh.....hHh.', 'hkkkkkh...hkkkk', '...............', '..WWKW....WKW..', '..5WW5....5W5..']],
  rage: [11, 9, ['hHh...........h', 'kkkkHh...hHkkkk', '.k6kKKkk.kkKKk.']],
  dead: [11, 9, ['hhHHHhh...hHHhh', '.kkkkkk....kkkk', '..4kkkk....kkk.']],
};
// The mouth, a little higher at the near corner.
const MOUTHS = {
  ahead: [13, 17, ['bWWWWWWWWWBb', 'bbWWWWWWWb..', '.bbppppppb..']],
  grin: [13, 17, ['bWWWWWWWWWWb', 'bWWWWWWWWWWb', '.bwWWWWWWwb.', '..bppppppb..']],
  ouch: [15, 18, ['.bbbbb.', 'bWWWWWb', 'bKKKKKb', 'bKKKKKb', '.bpppb.']],
  rage: [13, 18, ['bWWwWWwWWwb', 'bKKKKKKKKKb', 'bWwWWwWWwWb', '.bbbbbbbbb.']],
};

// What each step of wear adds to him: a graze on the cheek; a nose that has bled and a plaster on
// the brow; a black eye, and a tooth gone; and at the last a cut on the forehead with his hair
// come down over it. He goes on smiling.
const BRUISE = [11, 11, ['vV......', 'VvVVVVv.', '.vvvvv..']];
const WEAR = [
  [],
  [[9, 13, ['..r', '.rR', 'rR.']]],
  [[19, 15, ['.R', '.r', 'r.', 'r.']], [12, 6, ['tTtT', 'TtTt']]],
  [[17, 17, ['K']]],
  [[21, 5, ['.rR', '.r.', 'rR.', 'r..']], [15, 5, ['hHh', '.hh', '..h', '..h']]],
];

function face(wear, look) {
  const sprite = blank(WIDE, TALL);
  for (let x = 0; x < WIDE; x++) {
    for (let y = 0; y < TALL; y++) dot(sprite, x, y, ink(WALL.ramp, WALL.light - Math.hypot(x - WALL.x, y - WALL.y) * WALL.falls));
  }
  const lay = ([x, y, rows]) => draw(sprite, x, y, rows, KEY);
  draw(sprite, 0, 0, HEAD, KEY);
  if (wear >= 3) lay(BRUISE);
  lay(EYES[look]);
  lay(MOUTHS[look] ?? MOUTHS.ahead);
  for (let i = 1; i <= wear; i++) WEAR[i].forEach(lay);
  if (look !== 'left') return sprite;
  // He turns right round to look the other way.
  const turned = blank(WIDE, TALL);
  for (let x = 0; x < WIDE; x++) turned.data.set(sprite.data.subarray(x * TALL, (x + 1) * TALL), (WIDE - 1 - x) * TALL);
  return turned;
}

const LOOKS = ['left', 'ahead', 'right', 'ouch', 'grin', 'rage'];
export const sprites = [
  ...[0, 1, 2, 3, 4].flatMap((wear) => LOOKS.map((look) => [`face-${wear}-${look}`, () => face(wear, look)])),
  ['face-dead', () => face(4, 'dead')],
];
