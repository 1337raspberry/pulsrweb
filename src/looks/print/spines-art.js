// What is printed on the shelf of `spines`: records, boxed sets, disc cases and tapes that do
// not exist. Each spine is drawn standing on end in three inks, to be coloured by the look.
import { letter, measure } from './lettering.js';

// What a thing on the shelf can be, and how tall and wide each kind is, a record's height
// being 1. A wide range of widths, so that the eye has somewhere to rest.
const KINDS = {
  set: { tall: 1.02, wide: [0.17, 0.215, 0.15] },
  record: { tall: 1, wide: [0.056, 0.075, 0.048, 0.098] },
  disc: { tall: 0.64, wide: [0.074, 0.074, 0.12] },
  tape: { tall: 0.52, wide: [0.105] },
  card: { tall: 1.07, wide: [0.016] },
};

// Every one of them: its kind, how it is laid out, and what it says.
const PRINTED = [
  ['set', 'vast', 'WHALES, BUT FASTER'],
  ['record', 'plain', 'SILENCE (EXTENDED)'],
  ['record', 'full', 'DIFFICULT SECOND ALBUM'],
  ['record', 'plain', 'SONGS TO FILE BY'],
  ['disc', 'case', 'DOORS, VOLUME 2'],
  ['set', 'cropped', 'LOUD'],
  ['record', 'halves', 'LEFT CHANNEL ONLY'],
  ['tape', 'ruled', 'MIX FOR DAD (NOT YET)'],
  ['record', 'plain', 'RAIN, MONO'],
  ['record', 'full', 'LIVE AT THE BUS STOP'],
  ['set', 'stacked', 'BASS'],
  ['disc', 'case', 'FOUR HOURS OF FRIDGE'],
  ['record', 'striped', 'HUMMING'],
  ['record', 'plain', 'UNTITLED, AGAIN'],
  ['set', 'vast', 'WRONG SPEED'],
  ['record', 'full', 'DRUMS (NO DRUMS)'],
  ['tape', 'ruled', 'DO NOT TAPE OVER THIS'],
  ['record', 'plain', 'COUGHS FROM THE BALCONY'],
  ['disc', 'bold', 'ONE NOTE'],
  ['record', 'halves', 'MY SISTER’S BAND'.replace('’', "'")],
  ['set', 'cropped', 'MORE'],
  ['record', 'plain', 'GREATEST MISS'],
  ['record', 'striped', 'CLAPPING, HARD'],
  ['disc', 'case', 'DOORS, VOLUME 1'],
  ['record', 'full', 'SIDE C'],
  ['set', 'stacked', 'TOOT'],
  ['record', 'plain', 'MUSIC FOR LIFTS GOING DOWN'],
  ['tape', 'ruled', 'GREAT TUNE HALFWAY'],
  ['record', 'full', 'THE NEIGHBOURS LIVE'],
  ['disc', 'bold', 'DEMO DEMO'],
  ['record', 'plain', 'A HUNDRED HORNS, QUIETLY'],
  ['set', 'vast', 'NOT YOURS'],
];

const chance = (i, k) => {
  const s = Math.sin(i * 91.7 + k * 217.3 + 11.1) * 43758.5453;
  return s - Math.floor(s);
};

export const SPINES = PRINTED.map(([kind, design, title], i) => {
  const { tall, wide } = KINDS[kind];
  return { kind, design, title, h: tall * (0.985 + 0.015 * chance(i, 3)), w: wide[Math.floor(chance(i, 1) * wide.length)] };
});

// Canvas pixels to the height of a record, and the canvas they are all laid out on.
export const DETAIL = 1480;
export const SHEET = [4096, 3040];
const APART = 14;

// Where each spine lies on the canvas, as [left, top, width, height] in its pixels: the tall
// ones fill rows, and the short ones the row after them.
export function layOutSpines() {
  const places = [];
  let [x, y, high] = [APART, APART, 0];
  const order = SPINES.map((_, i) => i).sort((a, b) => SPINES[b].h - SPINES[a].h);
  for (const i of order) {
    const [w, h] = [Math.round(SPINES[i].w * DETAIL), Math.round(SPINES[i].h * DETAIL * 0.97)];
    if (x + w + APART > SHEET[0]) [x, y, high] = [APART, y + high + APART, 0];
    places[i] = [x, y, w, h];
    high = Math.max(high, h);
    x += w + APART;
  }
  return places;
}

const INKS = ['#f00', '#0f0', '#00f'];
const TINY = ['STEREO', 'MONO', 'BOTH EARS', '33 OR 45', 'PLAY LOUD', 'PLAY QUIETLY'];

export function drawSpine(ctx, i, w, h) {
  const { design, title } = SPINES[i];
  const ink = (n) => { ctx.fillStyle = INKS[n]; };
  const box = (x, y, a, b, n) => { ink(n); ctx.fillRect(x, y, a, b); };
  // Lettering running down the spine: `at` is where it starts, `across` how much of the width
  // its capitals take, `room` the length it may have.
  const down = (text, at, across, room, n, { mid = 0.5, ...rest } = {}) => {
    const size = Math.min(w * across, room / measure(text, { size: 1, ...rest }));
    ink(n);
    ctx.save();
    ctx.translate(w * mid - size / 2, at);
    ctx.rotate(Math.PI / 2);
    letter(ctx, text, { x: 0, y: 0, size, ...rest });
    ctx.restore();
  };
  // Lettering straight across it.
  const flat = (text, y, across, n, options = {}) => {
    const size = (w * across) / measure(text, { size: 1, ...options });
    ink(n);
    letter(ctx, text, { x: (w * (1 - across)) / 2, y: y + size, size, ...options });
    return size;
  };
  const code = `${['LP', 'CT', 'DR', 'NS', 'HZ'][i % 5]} ${Math.floor(chance(i, 4) * 900) + 100}`;
  const small = TINY[i % TINY.length];

  switch (design) {
    case 'vast': // The title as large as it will go.
      down(title, h * 0.045, 0.74, h * 0.8, 0, { face: 'tight', weight: 0.21 });
      box(w * 0.13, h * 0.875, w * 0.74, w * 0.05, 0);
      flat(code, h * 0.9, 0.74, 0, { face: 'wide', weight: 0.2 });
      break;
    case 'cropped': // Letters so large that the spine cuts them off.
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, w, h);
      ctx.clip();
      down(title, -w * 0.05, 1.5, h * 1.05, 0, { face: 'block', mid: 0.4, stretch: 1.3 });
      ctx.restore();
      box(0, h * 0.93, w, h * 0.07, 1);
      down(small, h * 0.94, 0.12, h * 0.05, 2, { face: 'tight', mid: 0.8 });
      break;
    case 'stacked': { // One letter above another.
      let y = h * 0.03;
      const each = (h * 0.88) / title.length;
      for (const one of title) {
        const set = { face: 'block' };
        const wide = measure(one, { size: 1, ...set });
        ink(0);
        ctx.save();
        ctx.translate(w * 0.1, y + each * 0.94);
        ctx.scale((w * 0.8) / wide, each * 0.9);
        letter(ctx, one, { x: 0, y: 0, size: 1, ...set });
        ctx.restore();
        y += each;
      }
      box(0, h * 0.935, w, h * 0.065, 1);
      break;
    }
    case 'full': // A bold title in the upper part, and a colour at the foot.
      down(title, h * 0.05, 0.6, h * 0.62, 0, { face: 'wide', weight: 0.22 });
      box(0, h * 0.84, w, h * 0.16, 1);
      down(code, h * 0.86, 0.36, h * 0.12, 2, { face: 'tight' });
      break;
    case 'halves': // Two colours that meet at a slant.
      ink(1);
      ctx.beginPath();
      ctx.moveTo(0, h * 0.5);
      ctx.lineTo(w, h * 0.5 - w);
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.fill();
      down(title, h * 0.04, 0.5, h * 0.4, 0, { face: 'tight', weight: 0.17 });
      down(small, h * 0.8, 0.36, h * 0.16, 2, { face: 'wide' });
      break;
    case 'striped': // Bands thinning out downwards.
      for (let k = 0; k < 11; k++) box(0, h * (0.02 + k * 0.034), w, h * 0.034 * (0.9 - k * 0.078), 1);
      down(title, h * 0.44, 0.6, h * 0.46, 0, { face: 'wide' });
      break;
    case 'case': // A disc case: clear ends, and a paper between them.
      box(0, h * 0.045, w, h * 0.91, 1);
      down(title, h * 0.08, 0.5, h * 0.68, 0, { face: 'tight', weight: 0.16 });
      down(code, h * 0.8, 0.26, h * 0.13, 0, { face: 'tight' });
      break;
    case 'bold':
      box(0, 0, w, h * 0.12, 1);
      box(0, h * 0.88, w, h * 0.12, 1);
      down(title, h * 0.16, 0.72, h * 0.68, 0, { face: 'block', track: 0.02 });
      break;
    case 'ruled': // A tape's card, written up by hand.
      box(w * 0.08, h * 0.04, w * 0.84, h * 0.92, 1);
      for (const x of [0.36, 0.64]) box(w * x, h * 0.06, w * 0.016, h * 0.88, 2);
      down(title, h * 0.08, 0.2, h * 0.84, 0, { face: 'tight', mid: 0.79, lean: 0.12 });
      down('90 MIN', h * 0.08, 0.15, h * 0.4, 0, { face: 'tight', mid: 0.5, lean: 0.12 });
      down('A OR B', h * 0.6, 0.15, h * 0.3, 2, { face: 'tight', mid: 0.22 });
      break;
    default: // Plain, with a small title: most of a shelf is this.
      down(title, h * 0.05, 0.46, h * 0.6, 0, { face: 'tight', weight: 0.15, track: 0.06 });
      box(w * 0.28, h * 0.9, w * 0.44, h * 0.012, 1);
      down(code, h * 0.92, 0.3, h * 0.07, 0, { face: 'tight' });
  }
}

// The colours of its paper and its three inks, out of six: 0 the background, 1 black, 2 to 4
// the palette's own three, 5 white. Plain ones are the quiet colours more often than not.
const LOUD = [[2, 1, 5, 1], [3, 1, 2, 5], [4, 5, 1, 5], [5, 2, 1, 5], [1, 3, 4, 5], [3, 4, 1, 5], [2, 3, 1, 3], [1, 5, 2, 5], [5, 4, 3, 1], [4, 3, 2, 5]];
const QUIET = [[1, 5, 2, 5], [5, 1, 2, 1], [1, 3, 3, 5], [2, 5, 5, 5], [5, 2, 2, 1], [1, 2, 4, 5], [4, 5, 3, 5], [5, 1, 4, 1], [3, 1, 1, 1], [1, 4, 2, 5]];
export const dressOf = (i, turn) => {
  const from = ['plain', 'halves', 'striped'].includes(SPINES[i].design) ? QUIET : LOUD;
  const it = from[(i * 3 + turn * 7) % from.length];
  // A tape's card and a disc's paper are light more often than not.
  if (SPINES[i].kind === 'tape') return [1, 1, 5, 2 + ((i + turn) % 3)];
  return it;
};
