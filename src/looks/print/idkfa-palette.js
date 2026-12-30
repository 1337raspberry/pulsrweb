// The 256 colours the corridor game is drawn in, and the tables that light it. The picture is
// kept as one byte a pixel, an index into these colours, so light is a table that says which
// colour a colour becomes when it is darker, and the nearest one there is has to do. That is
// what gives the game its bands of murk.
//
// The colours are set out in ramps, each running from its lightest to its darkest. Three of
// them are lamps (`bass`, `mid` and `treble`): they are never darkened, they are drawn from the
// look's own palette, and how bright they burn is set each frame by the music.

// Each ramp: its name, how many colours it has, and the colours it runs through (sRGB hex).
const RAMPS = [
  ['grey', 31, ['#f4f2ec', '#a9a7a2', '#5b5a59', '#0f0f11']],
  ['skin', 16, ['#ffe3c4', '#d99a6c', '#8d5232', '#3a1c10']],
  ['brown', 24, ['#c9a77c', '#8a6440', '#523620', '#1c110a']],
  ['rust', 12, ['#d98a4a', '#9a4c1e', '#3b1a0b']],
  ['red', 20, ['#ffb0a0', '#f0372a', '#9c0f0d', '#2a0404']],
  ['fire', 16, ['#fffbe0', '#ffd84a', '#ff8a14', '#c63606', '#5a1002']],
  ['gold', 8, ['#fff0a0', '#d9a520', '#6a4408']],
  ['green', 16, ['#c4f09a', '#5fa83c', '#2c6120', '#0c1f0a']],
  ['acid', 8, ['#e4ff8a', '#8ee01c', '#2f6a08']],
  ['olive', 12, ['#b9b083', '#77704a', '#393620', '#15140b']],
  ['blue', 16, ['#c4d8ff', '#4a70ea', '#1c2f9c', '#070b30']],
  ['steel', 12, ['#c3d0d8', '#75848f', '#3a4650', '#12181d']],
  ['pink', 16, ['#ffd3cc', '#e08a86', '#97474c', '#33141a']],
  ['purple', 6, ['#d9a4f0', '#7c3a9c', '#1f0a2c']],
];
// How many colours each of the three lamps has.
const LAMP = 12;
export const LAMPS = ['bass', 'mid', 'treble'];

// Nothing is drawn where a picture has this index.
export const CLEAR = 255;
// How many steps of light there are, 0 the full colour.
export const LEVELS = 32;
// How many colours the light can have: 0 is plain, and 1 to 3 are the palette's stops.
export const TINTS = 4;
// How far the coloured lights pull a surface to their own colour.
const TINTED = 0.72;
// A light palette's picture is turned over: how far its ink is taken towards black, and how the
// brightness of a colour becomes how much ink there is of it.
const NEGATIVE_BLACK = 0.55;
const NEGATIVE_CURVE = 0.8;
const NEGATIVE_GAIN = 1.65;

// Where each ramp starts and how many colours it has, by name: `RAMP.red.at` is its lightest.
export const RAMP = {};
let next = 1;
for (const [name, size] of RAMPS) {
  RAMP[name] = { at: next, size };
  next += size;
}
export const FIRST_LAMP = next;
for (const name of LAMPS) {
  RAMP[name] = { at: next, size: LAMP };
  next += LAMP;
}

export const BLACK = 0;

const isRed = (i) => ['red', 'fire'].some((name) => i >= RAMP[name].at && i < RAMP[name].at + RAMP[name].size);

// The index of ramp `name` at brightness `v`, 0 its darkest to 1 its lightest.
export function ink(name, v) {
  const { at, size } = RAMP[name];
  const i = Math.round((1 - v) * (size - 1));
  return at + (i < 0 ? 0 : i >= size ? size - 1 : i);
}

const parse = (hex) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
const between = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);

// The colour `t` (0 to 1) of the way through the list of colours `through`.
function along(through, t) {
  const at = t * (through.length - 1);
  const i = Math.min(Math.floor(at), through.length - 2);
  return between(through[i], through[i + 1], at - i);
}

// The fixed colours, as [r, g, b] by index, 0 to 255 each. The lamps are left black.
export const COLOURS = Array.from({ length: 256 }, () => [0, 0, 0]);
for (const [name, size, through] of RAMPS) {
  const marks = through.map(parse);
  for (let i = 0; i < size; i++) COLOURS[RAMP[name].at + i] = along(marks, i / (size - 1));
}

// The fixed colour nearest to [r, g, b], weighed roughly as the eye does.
export function nearest(r, g, b) {
  let best = 0;
  let least = Infinity;
  for (let i = 0; i < FIRST_LAMP; i++) {
    const c = COLOURS[i];
    const dr = c[0] - r;
    const dg = c[1] - g;
    const db = c[2] - b;
    const far = dr * dr * 0.35 + dg * dg * 0.5 + db * db * 0.15;
    if (far < least) { least = far; best = i; }
  }
  return best;
}

// The lighting tables for the three `stops` ([r, g, b], 0 to 255): one byte for each tint, each
// level of light and each colour, in that order, so a lit pixel is
// `maps[(tint * LEVELS + level) * 256 + colour]`.
export function lightMaps(stops) {
  const maps = new Uint8Array(TINTS * LEVELS * 256);
  for (let tint = 0; tint < TINTS; tint++) {
    const stop = tint === 0 ? [255, 255, 255] : stops[tint - 1];
    const most = Math.max(...stop, 1);
    const pull = stop.map((x) => (tint === 0 ? 1 : 1 - TINTED + (TINTED * x) / most));
    for (let level = 0; level < LEVELS; level++) {
      const lit = 1 - level / LEVELS;
      const from = (tint * LEVELS + level) * 256;
      for (let i = 0; i < 256; i++) {
        if (i >= FIRST_LAMP) { maps[from + i] = i; continue; }
        if (tint === 0 && level === 0) { maps[from + i] = i; continue; }
        const [r, g, b] = COLOURS[i];
        // Coloured light falls on what a surface has of every colour, not only its own.
        const grey = tint === 0 ? 0 : (r * 0.3 + g * 0.59 + b * 0.11) * 0.45;
        const own = tint === 0 ? 1 : 0.7;
        maps[from + i] = nearest((r * own + grey) * pull[0] * lit, (g * own + grey) * pull[1] * lit, (b * own + grey) * pull[2] * lit);
      }
    }
  }
  return maps;
}

// How much ink a colour `grey` bright (0 to 1) is printed with on a light ground.
const printed = (grey, red = false) => Math.min(1, grey ** NEGATIVE_CURVE * NEGATIVE_GAIN * (red ? 1.5 : 1));

// For each step of the grey ramp, the grey that comes out on a light ground as that step looks on
// a dark one, so that a picture made of greys can be kept the right way about.
export function turnedGreys() {
  const { at, size } = RAMP.grey;
  const bright = Array.from({ length: size }, (_, i) => { const [r, g, b] = COLOURS[at + i]; return (r * 0.3 + g * 0.59 + b * 0.11) / 255; });
  return bright.map((own) => {
    const off = bright.map((other) => Math.abs(printed(other) - (1 - own)));
    return at + off.indexOf(Math.min(...off));
  });
}

// How bright a lamp burns with no sound at all, as a share of its brightest: enough that a meter
// still shows how high it stands between one beat and the next.
const LAMP_RESTS = 0.32;

// Writes the colours as they are to be shown into `out` (256 colours of 4 bytes).
//   stops      the palette's three colours, for the lamps
//   lamps      how bright each lamp burns, 0 to 1
//   flash      { colour: [r, g, b], share }, laid over everything: a hit, a pickup
//   negative   null, or { ground, ink }: the whole picture turned over onto a light ground
export function showColours(out, { stops, lamps, flash = null, negative = null }) {
  for (let i = 0; i < 256; i++) {
    let c = COLOURS[i];
    if (i >= FIRST_LAMP && i < FIRST_LAMP + LAMP * 3) {
      const which = Math.floor((i - FIRST_LAMP) / LAMP);
      const step = (i - FIRST_LAMP) % LAMP;
      const burn = lamps[which];
      // A lamp's own light and dark, then how bright it is burning: hot at the top, never out.
      const own = (1 - step / LAMP) ** 1.3;
      const lit = own * (LAMP_RESTS + (1 - LAMP_RESTS) * burn);
      const white = Math.max(0, own - 0.72) * 2.2 * burn;
      c = stops[which].map((x) => Math.min(255, (x + (255 - x) * white) * lit));
      if (negative) {
        c = between(negative.ground, between(stops[which], negative.ink, 0.25), Math.min(1, lit * 1.15));
      }
    } else if (negative) {
      const grey = (c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11) / 255;
      // Blood and fire are printed in the palette's first colour, everything else in its ink.
      const dark = between(isRed(i) ? stops[0] : negative.ink, [0, 0, 0], isRed(i) ? 0.1 : NEGATIVE_BLACK);
      c = between(negative.ground, dark, printed(grey, isRed(i)));
    }
    if (flash && flash.share > 0) c = between(c, flash.colour, flash.share);
    out[i * 4] = c[0];
    out[i * 4 + 1] = c[1];
    out[i * 4 + 2] = c[2];
    out[i * 4 + 3] = 255;
  }
}
