// The strip along the foot of the corridor game: how the player is doing, the player's face, and
// a scope on which the sound itself is drawn; and the line at the top that says what was just
// picked up. All of it but the face is painted here, a pixel at a time.
//
// The metal is painted once for each width of picture. What stands on it is painted again only
// when it changes, and the scope and the meters every frame.
import { CLEAR, RAMP, ink, turnedGreys } from './idkfa-palette.js';

// Every word the game shows.
export const WORDS = {
  ammo: 'AMMO', health: 'HEALTH', arms: 'ARMS', armour: 'ARMOUR',
  medkit: 'Picked up a medkit.', stim: 'Picked up a stim.', flask: 'Picked up a flask.', helmet: 'Picked up a mask.',
  vest: 'Picked up a plated apron.', shells: 'Picked up some shells.', shellbox: 'Picked up a box of shells.', chaingun: 'Picked up a chaingun.',
};

// How tall the strip is, in pixels.
export const BAR = 32;

// The parts from left to right and how wide each is, in pixels. On a narrow picture those in
// `GO` are left out, the first first, and then the scope closes up, down to `LEAST`.
const PARTS = [['health', 57], ['armour', 57], ['arms', 29], ['face', 34], ['ammo', 45], ['keys', 17], ['scope', 81]];
const GO = ['keys', 'arms'];
const LEAST = 46;
// The least plain metal at each side that has room for a meter, in pixels.
const ROOM = 26;
// The guns there are places for.
const ARMS = [2, 3, 4, 5, 6, 7];
// How far down the bar the numbers stand, in pixels.
const NUMBERS_AT = 6;
// The well the face looks out of: how far down the bar it starts and how tall it is, in pixels, its
// frame of one included, and how light it is inside, 0 to 1. Whatever of him is taller is cut off.
const FACE_WELL = { top: 3, h: BAR - 5, light: 0.14 };
// The colours of the three keys.
const KEYS = ['blue', 'gold', 'red'];

// The scope: how long its light takes to fade, in seconds; how tall a loud sound stands, as a
// share of the glass; and how much a sudden sound throws it further.
const FADE = 0.045;
const REACH = 0.62;
const THROW = 1.5;
// How quickly the scope and the meters take the sound up and let it go, in seconds.
const RISE = 0.012;
const FALL = 0.13;
// How long the scope remembers what is usual, to know what is sudden, in seconds.
const USUAL = 0.5;

// ---- lettering -------------------------------------------------------------------------------

// The large numerals, eight pixels by thirteen: straight strokes with their corners cut.
const NUMERALS = {
  0: '.######. ######## ###..### ###..### ###..### ###..### ###..### ###..### ###..### ###..### ###..### ######## .######.',
  1: '...###.. ..####.. .#####.. .#####.. ...###.. ...###.. ...###.. ...###.. ...###.. ...###.. ...###.. .####### .#######',
  2: '#######. ######## .....### .....### .....### .####### ######## ###..... ###..... ###..... ###..... ######## ########',
  3: '#######. ######## .....### .....### .....### ..#####. ..#####. .....### .....### .....### .....### ######## #######.',
  4: '###..### ###..### ###..### ###..### ###..### ######## ######## .####### .....### .....### .....### .....### .....###',
  5: '######## ######## ###..... ###..... ###..... #######. ######## .....### .....### .....### .....### ######## #######.',
  6: '.####### ######## ###..... ###..... ###..... #######. ######## ###..### ###..### ###..### ###..### ######## .######.',
  7: '######## ######## .....### .....### ....###. ....###. ...###.. ...###.. ..###... ..###... ..###... ..###... ..###...',
  8: '.######. ######## ###..### ###..### ###..### .######. ######## ###..### ###..### ###..### ###..### ######## .######.',
  9: '.######. ######## ###..### ###..### ###..### ###..### ######## .####### .....### .....### .....### ######## #######.',
  '%': '##....## ##....## .....##. .....##. ....##.. ....##.. ...##... ..##.... ..##.... .##..... .##..... ##....## ##....##',
};
// Small capitals, five rows tall, for the labels.
const CAPITALS = {
  A: '.##. #..# #### #..# #..#', E: '### #.. ##. #.. ###', H: '#..# #..# #### #..# #..#', L: '#.. #.. #.. #.. ###', M: '#...# ##.## #.#.# #...# #...#',
  O: '.##. #..# #..# #..# .##.', R: '###. #..# ###. #.#. #..#', S: '.### #... .##. ...# ###.', T: '### .#. .#. .#. .#.', U: '#..# #..# #..# #..# .##.',
};
// Small figures, six rows tall.
const FIGURES = { 2: '###. ...# .##. #... #... ####', 3: '###. ...# .##. ...# ...# ###.', 4: '#..# #..# #..# #### ...# ...#', 5: '#### #... ###. ...# ...# ###.', 6: '.##. #... ###. #..# #..# .##.', 7: '#### ...# ..#. ..#. .#.. .#..' };
// The letters of the line at the top: capitals and tall letters stand seven rows, and the last
// two rows are for tails.
const LETTERS = {
  a: '. . .##. ...# .### #..# .###', b: '#... #... ###. #..# #..# #..# ###.', c: '. . .## #.. #.. #.. .##', d: '...# ...# .### #..# #..# #..# .###', e: '. . .##. #..# #### #... .###',
  f: '.## #.. ### #.. #.. #.. #..', g: '. . .### #..# #..# #..# .### ...# .##.', h: '#... #... ###. #..# #..# #..# #..#', i: '# . # # # # #', j: '.# .. .# .# .# .# .# .# #.', k: '#... #... #..# #.#. ##.. #.#. #..#',
  l: '# # # # # # #', m: '. . ####. #.#.# #.#.# #.#.# #.#.#', n: '. . ###. #..# #..# #..# #..#', o: '. . .##. #..# #..# #..# .##.', p: '. . ###. #..# #..# #..# ###. #... #...', q: '. . .### #..# #..# #..# .### ...# ...#',
  r: '. . #.# ##. #.. #.. #..', s: '. . .### #... .##. ...# ###.', t: '#.. #.. ### #.. #.. #.. .##', u: '. . #..# #..# #..# #..# .###', v: '. . #.# #.# #.# #.# .#.', w: '. . #.#.# #.#.# #.#.# #.#.# .#.#.',
  x: '. . #..# #..# .##. #..# #..#', y: '. . #..# #..# #..# #..# .### ...# .##.', z: '. . #### ...# .##. #... ####',
  A: '.###. #...# #...# ##### #...# #...# #...#', B: '####. #...# #...# ####. #...# #...# ####.', C: '.#### #.... #.... #.... #.... #.... .####', D: '####. #...# #...# #...# #...# #...# ####.', E: '#### #... #... ###. #... #... ####',
  F: '#### #... #... ###. #... #... #...', G: '.#### #.... #.... #..## #...# #...# .####', H: '#...# #...# #...# ##### #...# #...# #...#', I: '### .#. .#. .#. .#. .#. ###', J: '..## ...# ...# ...# ...# #..# .##.', K: '#...# #..#. #.#.. ##... #.#.. #..#. #...#',
  L: '#... #... #... #... #... #... ####', M: '#...# ##.## #.#.# #.#.# #...# #...# #...#', N: '#...# ##..# #.#.# #.#.# #..## #...# #...#', O: '.###. #...# #...# #...# #...# #...# .###.', P: '####. #...# #...# ####. #.... #.... #....', Q: '.###. #...# #...# #...# #.#.# #..#. .##.#',
  R: '####. #...# #...# ####. #.#.. #..#. #...#', S: '.#### #.... #.... .###. ....# ....# ####.', T: '##### ..#.. ..#.. ..#.. ..#.. ..#.. ..#..', U: '#...# #...# #...# #...# #...# #...# .###.', V: '#...# #...# #...# #...# #...# .#.#. ..#..', W: '#...# #...# #...# #.#.# #.#.# ##.## #...#',
  X: '#...# #...# .#.#. ..#.. .#.#. #...# #...#', Y: '#...# #...# .#.#. ..#.. ..#.. ..#.. ..#..', Z: '##### ....# ...#. ..#.. .#... #.... #####',
  '.': '. . . . . . #', ',': '. . . . . .# .# #.', "'": '# #', '!': '# # # # # . #', '-': '. . . ###',
};
const rowsOf = (glyphs) => Object.fromEntries(Object.entries(glyphs).map(([letter, rows]) => {
  const all = rows.split(' ');
  return [letter, { wide: Math.max(...all.map((row) => row.length)), on: (x, y) => all[y]?.[x] === '#', tall: all.length }];
}));

// The numerals as sprites: flat enamel, amber in the upper half and darker below, with one row of
// light along the top and a hard shadow to the right and below.
const NUMERAL = { w: 9, h: 14 };
function numerals() {
  const made = {};
  for (const [name, { on, tall }] of Object.entries(rowsOf(NUMERALS))) {
    const { w, h } = NUMERAL;
    const data = new Uint8Array(w * h).fill(CLEAR);
    for (let x = 0; x < w; x++) {
      for (let y = 0; y < h; y++) {
        if (on(x, y)) data[x * h + y] = ink('fire', y === 0 ? 0.74 : y < tall / 2 ? 0.58 : 0.46);
        else if (on(x - 1, y - 1) || on(x - 1, y) || on(x, y - 1)) data[x * h + y] = ink('grey', 0);
      }
    }
    made[name] = { w, h, data };
  }
  return made;
}

// A rough number, 0 to 1, always the same for the same place.
const rough = (x, y) => {
  let h = Math.imul(x + 311, 374761393) ^ Math.imul(y + 97, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
// The same smoothed over cells `cell` pixels wide.
const blotch = (x, y, cell) => {
  const [cx, cy] = [Math.floor(x / cell), Math.floor(y / cell)];
  const [fx, fy] = [x / cell - cx, y / cell - cy];
  const top = rough(cx, cy) * (1 - fx) + rough(cx + 1, cy) * fx;
  const foot = rough(cx, cy + 1) * (1 - fx) + rough(cx + 1, cy + 1) * fx;
  return top * (1 - fy) + foot * fy;
};

// ---- the bar ---------------------------------------------------------------------------------

// `art` has the faces and `draw` the picture (idkfa-draw.js). Gives `paint({ game, ears,
// seconds, negative })`: `game` says what to show (health, armour, ammo, face, message, keys, arms),
// `ears.now` is how loud each band is, 0 to 1, the lowest first, `seconds` is
// the time, and `negative` whether it is to be shown on a light ground.
export function createBar({ art, draw }) {
  const large = numerals();
  const turned = turnedGreys();
  const capitals = rowsOf(CAPITALS);
  const figures = rowsOf(FIGURES);
  const letters = rowsOf(LETTERS);

  let wide = 0;
  // The bare metal, the same with everything that seldom changes on it, and where each part is.
  let metal = new Uint8Array(0);
  let still = metal;
  let places = {};
  let meters = [];
  let shown = null;

  // The scope's glass, how brightly each of its pixels still glows, and the sound it goes by.
  let glass = null;
  let glow = new Float32Array(0);
  let trace = new Float32Array(0);
  const heard = new Float32Array(32);
  let usual = 0;
  let loud = [0, 0, 0];
  let last = null;

  const set = (to, x, y, colour) => {
    if (x >= 0 && y >= 0 && x < wide && y < BAR) to[y * wide + x] = colour;
  };
  // A bevelled edge just inside a box: `up` for a raised one, otherwise sunk.
  function edge(to, left, top, w, h, up, ramp = 'steel', deep = 1) {
    for (let i = 0; i < deep; i++) {
      const [light, dark] = up ? [0.78 - i * 0.2, 0.06 + i * 0.1] : [0.02 + i * 0.08, 0.72 - i * 0.24];
      for (let x = i; x < w - i; x++) { set(to, left + x, top + i, ink(ramp, light)); set(to, left + x, top + h - 1 - i, ink(ramp, dark)); }
      for (let y = i + 1; y < h - i; y++) { set(to, left + i, top + y, ink(ramp, light - 0.06)); set(to, left + w - 1 - i, top + y, ink(ramp, dark + (up ? 0.04 : -0.06))); }
    }
  }
  function rivet(to, x, y) {
    set(to, x, y, ink('grey', 0.85)); set(to, x + 1, y, ink('grey', 0.5)); set(to, x, y + 1, ink('grey', 0.45)); set(to, x + 1, y + 1, ink('grey', 0.12));
    set(to, x + 2, y + 1, ink('steel', 0.05)); set(to, x + 1, y + 2, ink('steel', 0.05)); set(to, x + 2, y + 2, ink('steel', 0.05));
  }
  // Painted steel, chipped back to bare metal and rusting where it is chipped.
  function plate(to, left, w, dull) {
    for (let x = left; x < left + w; x++) {
      for (let y = 0; y < BAR; y++) {
        // The labels' own row is kept clean, or they could not be read.
        const wear = blotch(x, y * 1.4, 9) * 0.6 + blotch(x + 50, y, 3) * 0.4 - (!dull && y > 21 ? 0.12 : 0);
        const brushed = (rough(x >> 3, y + 400) - 0.5) * 0.07 + (rough(x, y) - 0.5) * 0.08;
        const lit = (dull ? 0.24 : 0.36) + brushed + (blotch(x + 90, y, 14) - 0.5) * 0.16 - y * 0.002;
        let colour = ink('steel', lit);
        if (wear > 0.73) colour = ink('rust', 0.16 + lit * 0.5);
        else if (wear > 0.7) colour = ink('grey', lit + 0.2);
        set(to, x, y, colour);
      }
    }
    // Scratches, each a bright line with a dark one under it.
    for (let i = 0; i < w / 7; i++) {
      const [x, y, long, lean] = [left + Math.floor(rough(i, left + 7) * w), Math.floor(rough(i, left + 8) * (dull ? BAR : 22)), 3 + rough(i, 9) * 9, (rough(i, 10) - 0.5) * 1.2];
      for (let t = 0; t < long; t++) {
        const [sx, sy] = [x + t, Math.round(y + t * lean)];
        if (sx < left + w) { set(to, sx, sy, ink('grey', dull ? 0.4 : 0.58)); set(to, sx, sy + 1, ink('steel', 0.1)); }
      }
    }
  }
  // A sunk panel, darker, with its corners cut.
  function well(to, left, top, w, h, ramp = 'grey', light = 0.1) {
    for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) set(to, left + x, top + y, ink(ramp, light + (rough(left + x, top + y) - 0.5) * 0.05 + (y / h) * 0.05));
    edge(to, left, top, w, h, false, 'steel');
    for (const [x, y, light2] of [[1, 1, 0.12], [w - 2, 1, 0.3], [1, h - 2, 0.3], [w - 2, h - 2, 0.6]]) set(to, left + x, top + y, ink('steel', light2));
  }
  function letter({ wide: w, tall, on }, to, left, top, colour) {
    for (let x = 0; x < w; x++) for (let y = 0; y < tall; y++) if (on(x, y)) set(to, left + x, top + y, colour);
    return w + 1;
  }
  // A label cut into the metal, about the middle `x`.
  function label(to, x, y, word) {
    const long = [...word].reduce((sum, one) => sum + capitals[one].wide + 1, -1);
    for (const [dy, colour] of [[1, ink('steel', 0)], [0, ink('grey', 0.8)]]) {
      let at = Math.round(x - long / 2);
      for (const one of word) at += letter(capitals[one], to, at, y + dy, colour);
    }
  }
  // Lays a sprite down, no more than its first `rows` rows.
  function lay({ w, h, data }, to, left, top, rows = h) {
    for (let x = 0; x < w; x++) for (let y = 0; y < Math.min(h, rows); y++) if (data[x * h + y] !== CLEAR) set(to, left + x, top + y, data[x * h + y]);
  }
  // The same with its greys turned about, for a light ground.
  function layTurned({ w, h, data }, to, left, top, rows = h) {
    const { at, size } = RAMP.grey;
    for (let x = 0; x < w; x++) {
      for (let y = 0; y < Math.min(h, rows); y++) {
        const colour = data[x * h + y];
        if (colour !== CLEAR) set(to, left + x, top + y, colour >= at && colour < at + size ? turned[colour - at] : colour);
      }
    }
  }
  // A number in the well of the part `name`. It ends where three figures about the middle would,
  // so that it keeps its place as it grows and shrinks.
  function number(to, value, name, percent) {
    const { left, w } = places[name];
    const all = `${Math.max(0, Math.min(999, Math.round(value)))}${percent ? '%' : ''}`;
    const most = percent ? 4 : 3;
    let at = left + Math.ceil((w + most * NUMERAL.w) / 2);
    for (let i = all.length - 1; i >= 0; i--) { at -= NUMERAL.w; lay(large[all[i]], to, at, NUMBERS_AT); }
  }

  // Lays the parts out for this width and paints the metal under them.
  function build() {
    wide = draw.wide;
    metal = new Uint8Array(wide * BAR);
    const parts = PARTS.map(([name, w]) => ({ name, w }));
    const long = () => parts.reduce((sum, { w }) => sum + w, 0);
    for (const name of GO) if (long() > wide) parts.splice(parts.findIndex((one) => one.name === name), 1);
    const scope = parts.at(-1);
    if (long() > wide) scope.w = Math.max(LEAST, scope.w - (long() - wide));
    if (long() > wide) parts.pop();
    const start = Math.floor((wide - long()) / 2);
    const end = start + long();
    plate(metal, 0, start, true);
    plate(metal, end, wide - end, true);
    plate(metal, start, end - start, false);
    for (let x = 0; x < wide; x++) {
      const dull = x < start || x >= end ? 0.22 : 0;
      set(metal, x, 0, ink('steel', 0.86 - dull)); set(metal, x, 1, ink('steel', 0.55 - dull)); set(metal, x, BAR - 1, ink('steel', 0.02));
    }
    // The metal that runs on: plates 32 wide, riveted, and a meter in the nearest if there is room.
    meters = [];
    for (const [near, way] of [[start, -1], [end, 1]]) {
      const room = way < 0 ? start : wide - end;
      for (let from = 0; from < room; from += 32) {
        const left = way < 0 ? near - from - 32 : near + from;
        edge(metal, left, 1, 32, BAR - 1, true, 'steel');
        if (from + 32 <= room || from === 0) for (const y of [4, BAR - 6]) { rivet(metal, left + 3, y); rivet(metal, left + 26, y); }
      }
      if (room >= ROOM) {
        const left = way < 0 ? near - 21 : near + 11;
        well(metal, left, 3, 11, 26, 'grey', 0.04);
        meters.push({ left: left + 2, top: 5, way });
      }
    }
    places = {};
    let at = start;
    for (const { name, w } of parts) {
      places[name] = { left: at, w };
      edge(metal, at, 1, w, BAR - 1, true, 'steel');
      const middle = at + w / 2;
      if (name === 'health' || name === 'armour' || name === 'ammo') {
        well(metal, at + 2, 3, w - 4, 19);
        label(metal, middle, 24, WORDS[name]);
        rivet(metal, at + 3, 25); rivet(metal, at + w - 6, 25);
      } else if (name === 'arms') {
        well(metal, at + 2, 3, w - 4, 19);
        label(metal, middle, 24, WORDS.arms);
      } else if (name === 'face') {
        well(metal, at + 2, FACE_WELL.top, w - 4, FACE_WELL.h, 'grey', FACE_WELL.light);
      } else if (name === 'keys') {
        for (let i = 0; i < 3; i++) well(metal, at + 3, 3 + i * 9, w - 6, 8, 'grey', 0.06);
      }
      at += w;
    }
    glass = null;
    if (places.scope) {
      const { left, w } = places.scope;
      well(metal, left + 3, 2, w - 6, BAR - 4, 'grey', 0.02);
      glass = { left: left + 4, top: 3, w: w - 8, h: BAR - 6 };
      const middle = Math.floor(glass.h / 2);
      for (let x = 0; x < glass.w; x++) {
        for (let y = 0; y < glass.h; y++) {
          const [across, down] = [(x - Math.floor(glass.w / 2)) % 9 === 0, (y - middle) % 6 === 0];
          const own = y === middle || x === Math.floor(glass.w / 2);
          // Dark glass with a faint grid, dotted but for its two middle lines, and a shine in the corner.
          const shine = x + y * 1.6 < 15 && x + y * 1.6 > 9 ? 0.1 : 0;
          set(metal, glass.left + x, glass.top + y, ink('steel', (across || down ? (own ? 0.2 : (x + y) % 2 ? 0.05 : 0.15) : 0.03) + shine));
        }
      }
      glow = new Float32Array(glass.w * glass.h);
      trace = new Float32Array(glass.w);
    }
    still = metal.slice();
    shown = null;
  }

  // Paints what stands on the metal, if any of it is not as it was.
  // On a light palette the picture is printed as a negative, so the face is turned about first, or
  // nobody would know him.
  function fill(game, negative) {
    let arms = 0;
    for (const one of game.arms) arms |= 1 << one;
    const keys = (game.keys[0] ? 1 : 0) | (game.keys[1] ? 2 : 0) | (game.keys[2] ? 4 : 0);
    const [health, armour, ammo] = [Math.round(game.health), Math.round(game.armour), Math.round(game.ammo)];
    // The sprites may come after the game has begun.
    const face = art[game.face];
    if (shown && shown.drawn === face && shown.health === health && shown.armour === armour && shown.ammo === ammo && shown.face === game.face && shown.arms === arms && shown.keys === keys && shown.negative === negative) return;
    shown = { health, armour, ammo, face: game.face, drawn: face, arms, keys, negative };
    still.set(metal);
    number(still, health, 'health', true);
    number(still, armour, 'armour', true);
    number(still, ammo, 'ammo', false);
    if (places.arms) {
      ARMS.forEach((one, i) => {
        const [x, y] = [places.arms.left + 5 + (i % 3) * 7, 5 + Math.floor(i / 3) * 8];
        const own = arms & (1 << one);
        letter(figures[one], still, x + 1, y + 1, ink('grey', 0));
        letter(figures[one], still, x, y, own ? ink('gold', 0.8) : ink('grey', 0.34));
      });
    }
    if (places.keys) {
      KEYS.forEach((ramp, i) => {
        if (!(keys & (1 << i))) return;
        const [x, y] = [places.keys.left + 5, 5 + i * 9];
        // A swipe card, with a stripe and a corner cut off.
        for (let a = 0; a < 7; a++) for (let b = 0; b < 4; b++) if (a + b) set(still, x + a, y + b, b === 2 ? ink('grey', 0.1) : ink(ramp, 0.75 - b * 0.12 - a * 0.03));
      });
    }
    if (face) (negative ? layTurned : lay)(face, still, places.face.left + Math.floor((places.face.w - face.w) / 2), FACE_WELL.top + 1, FACE_WELL.h - 2);
  }

  // Takes in the sound, `dt` seconds on.
  function listen(now, dt) {
    const [rise, fall] = [1 - Math.exp(-dt / RISE), 1 - Math.exp(-dt / FALL)];
    const sums = [0, 0, 0];
    for (let i = 0; i < 32; i++) {
      const level = now ? now[Math.min(now.length - 1, Math.floor((i * now.length) / 32))] || 0 : 0;
      heard[i] += (level - heard[i]) * (level > heard[i] ? rise : fall);
      sums[i < 7 ? 0 : i < 19 ? 1 : 2] += heard[i];
    }
    loud = [sums[0] / 7, sums[1] / 12, sums[2] / 13];
    usual += (loud[0] - usual) * (1 - Math.exp(-dt / USUAL));
  }

  // The trace: every band is a wave of its own, the low ones long and tall and the high ones
  // short, all sliding past at their own speeds, so that together they never repeat.
  function scope(to, base, seconds, dt) {
    const { left, top, w, h } = glass;
    const half = (h - 1) / 2;
    const thrown = 1 + THROW * Math.max(0, loud[0] - usual);
    trace.fill(0);
    for (let i = 0; i < 32; i++) {
      const size = heard[i] ** 1.4 * (i < 7 ? 0.36 : i < 19 ? 0.22 : 0.24) * thrown;
      if (size < 0.004) continue;
      const step = ((0.9 + i * 0.62) * Math.PI * 2) / 73;
      const from = i * 2.4 + seconds * (1.1 + ((i * 7) % 11) * 0.45) * (i % 2 ? -1 : 1);
      for (let x = 0; x < w; x++) trace[x] += Math.sin(from + (x - w / 2) * step) * size;
    }
    const keep = Math.exp(-dt / FADE);
    for (let i = 0; i < glow.length; i++) glow[i] *= keep;
    let before = null;
    for (let x = 0; x < w; x++) {
      // Soft at the top and foot, so that a loud sound bends over rather than being cut off.
      const y = Math.round(half - Math.tanh(trace[x] * REACH * 1.6) * half);
      const [from, till] = before === null ? [y, y] : [Math.min(y, before + Math.sign(y - before)), Math.max(y, before + Math.sign(y - before))];
      for (let a = from; a <= till; a++) {
        const at = a * w + x;
        glow[at] = Math.max(glow[at], a === y ? 1 : 0.8);
        if (a > 0) glow[at - w] = Math.max(glow[at - w], 0.3);
        if (a < h - 1) glow[at + w] = Math.max(glow[at + w], 0.3);
      }
      before = y;
    }
    for (let y = 0; y < h; y++) {
      // Far from the middle, where only a loud sound reaches, it takes the bass's own colour.
      const ramp = RAMP[Math.abs(y - half) > half * 0.52 ? 'bass' : 'mid'];
      const row = base + (top + y) * wide + left;
      for (let x = 0; x < w; x++) {
        const lit = glow[y * w + x];
        if (lit > 0.14) to[row + x] = ramp.at + Math.round((1 - lit) * (ramp.size - 1));
      }
    }
  }

  // The meters: a stack of cells each side of the middle, lit as high as the sound is loud.
  function meter(to, base, { left, top, way }) {
    for (let i = 0; i < 2; i++) {
      const which = way < 0 ? [0, 1][i] : [1, 2][i];
      const lit = Math.round(Math.min(1, loud[which] * 1.15) * 7.4);
      const ramp = ['bass', 'mid', 'treble'][which];
      for (let cell = 0; cell < 7; cell++) {
        const colour = cell < lit ? ink(ramp, 0.62 + cell * 0.06) : ink('grey', 0.13);
        const y = top + (6 - cell) * 3 + 1;
        for (let a = 0; a < 3; a++) for (let b = 0; b < 2; b++) to[base + (y + b) * wide + left + i * 4 + a] = colour;
      }
    }
  }

  // The line at the top left of the view, each letter with a dark line round it.
  function say(word) {
    const { picture, high } = draw;
    let at = 3;
    for (const one of word) {
      const glyph = letters[one];
      if (!glyph) { at += 4; continue; }
      if (at + glyph.wide >= wide) break;
      const tall = Math.min(glyph.tall, high - 5);
      for (let y = -1; y <= tall; y++) {
        for (let x = -1; x <= glyph.wide; x++) {
          const to = (y + 4) * wide + at + x;
          if (glyph.on(x, y)) picture[to] = ink('red', 0.78 - y * 0.05);
          else if (glyph.on(x - 1, y) || glyph.on(x + 1, y) || glyph.on(x, y - 1) || glyph.on(x, y + 1) || glyph.on(x - 1, y - 1)) picture[to] = ink('red', 0);
        }
      }
      at += glyph.wide + 1;
    }
  }

  return {
    paint({ game, ears, seconds, negative = false }) {
      if (draw.wide !== wide) build();
      const dt = last === null ? 0 : Math.max(0, Math.min(0.1, seconds - last));
      last = seconds;
      fill(game, negative);
      listen(ears?.now, dt);
      const { picture } = draw;
      const base = (draw.high - BAR) * wide;
      picture.set(still, base);
      if (glass) scope(picture, base, seconds, dt);
      for (const each of meters) meter(picture, base, each);
      if (game.message && WORDS[game.message]) say(WORDS[game.message]);
    },
  };
}
