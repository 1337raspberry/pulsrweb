// How the armour of the `nostep` shape is dressed: the plates round its shutters and the decals
// on all of it, at three sizes: a few to be read across the room, some at arm's length, and a
// great many that are only there to be found. They are set as a careful modeller would, square
// to the plates' edges and in line with one another.
import { chance } from './label-chance.js';
import { BANDS, LETTERED, UP, VENT } from './nostep-plan.js';

// The lettering, as `createWords` takes it.
export const WORDS = {
  no: ['NO', 'wide', { weight: 0.2 }],
  step: ['STEP', 'wide', { weight: 0.2 }],
  hot: ['HOT SIDE', 'wide', { tall: 110 }],
  care: ['CAUTION - LOW END UNDER THIS PANEL', 'tight', { track: 0.08, tall: 70 }],
  note: ['OPENS WITHOUT WARNING.', 'tiny', { tall: 46 }],
  clear: ['KEEP HANDS AND HEADPHONES CLEAR.', 'tiny', { tall: 46 }],
  vents: ['EXHAUST. LAST HEARD FIRST.', 'tiny', { tall: 46 }],
  lift: ['LIFTS WHEN LOUD', 'tight', { track: 0.08, tall: 70 }],
  unit: ['SPECTRUM ACCESS / 22 PLACES', 'tight', { track: 0.06, tall: 70 }],
  torque: ['DO NOT TIGHTEN TO THE BEAT', 'tiny', { tall: 46 }],
  line: ['HEAT LINE - DO NOT PAINT OVER', 'tiny', { tall: 46 }],
  side: ['PORT SIDE', 'wide', { tall: 110 }],
  other: ['OTHER SIDE', 'wide', { tall: 110 }],
  grpA: ['A / FLOOR', 'tiny', { tall: 46 }],
  grpB: ['B / BODY', 'tiny', { tall: 46 }],
  grpC: ['C / VOICE', 'tiny', { tall: 46 }],
  grpD: ['D / EDGE', 'tiny', { tall: 46 }],
  grpE: ['E / AIR', 'tiny', { tall: 46 }],
  grpF: ['END STOP', 'tiny', { tall: 46 }],
  ...Object.fromEntries(Array.from({ length: BANDS }, (_, i) => [`n${i}`, [String(i + 1).padStart(2, '0'), 'tight', { tall: 60 }]])),
  ...Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`d${i}`, [String(i), 'block']])),
};

const INKS = { grey: 0, red: 1, pale: 2, ink: 3, paint: 4 };
// What goes on a shutter, by whether there is room across it.
const BROAD = ['danger', 'highbass', 'stencilstack', 'caution', 'handsoff', 'pressure', 'fuse', 'hotvent'];
const NARROW = ['loudtri', 'shock', 'nostepmark', 'lifthere', 'ground', 'jackpoint', 'arrowplate', 'cautionround', 'turn'];
const SMALL = ['target', 'quarter', 'ringdot', 'register', 'arrowstack', 'arrowhead', 'arrowopen', 'diamond', 'four', 'azimuth'];
const STRIPS = ['hazard', 'blocks', 'chevronfade', 'pinstripe', 'hazardboxed', 'slashes'];
// The middling ones, for rows of notes on a plate.
const NOTES = ['caution', 'danger', 'notice', 'handsoff', 'hotvent', 'keepclear', 'pull', 'cautiontag', 'nostep', 'pressure', 'fuse', 'intake', 'cautionlean', 'table', 'greeked', 'address', 'matrixsmall', 'numberplate', 'arrowlabel', 'arrowkink', 'arrowpair', 'jackpoint', 'loudtri', 'ground', 'turn', 'lifthere'];
const DOTS = ['cross', 'crossgap', 'register', 'ring', 'ringdot', 'squareopen', 'four', 'pluses', 'diamond', 'square'];

// `plan` is what print/nostep-plan.js laid out. Gives back where the panel's big number goes.
export function dress({ across, tall, left, right, shutters, ribs, seams }, { plates, sets, decals, words }) {
  const wide = across / 2;
  const high = tall / 2;
  const counts = { plate: 0, still: 0, riding: 0 };
  // A plate between two corners.
  const plate = (x0, y0, x1, y1, { cut = 0.02, bolts = 1, coat = 0, tone = 0.98, proud = 1, block = 0 } = {}) => {
    if (x1 - x0 < 0.012 || y1 - y0 < 0.012) return;
    plates.set(counts.plate++, {
      x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0, a: [Math.min(cut, (x1 - x0) / 3, (y1 - y0) / 3), bolts, coat, tone], b: [proud, counts.plate * 0.73, block, 0],
    });
  };
  const place = (from, name, x, y, h, w, { colour = 'grey', turn = 0, at = 'middle', band = -1, side = 0, plain = false }) => {
    // By its middle, or by the middle of its left or right end, as it is turned.
    const shift = at === 'left' ? w / 2 : at === 'right' ? -w / 2 : 0;
    const set = band < 0 ? 'still' : 'riding';
    sets[set].set(counts[set]++, {
      x: x + Math.cos(turn) * shift, y: y + Math.sin(turn) * shift, w, h, turn, a: from.rect(name), b: [INKS[colour] + (from === words ? LETTERED : 0), Math.max(band, 0), side, plain ? 1 : 0],
    });
    return w;
  };
  // A decal `h` high, or less if it would be wider than `most`.
  const put = (name, x, y, h, { most = Infinity, ...rest } = {}) => {
    const aspect = decals.aspect(name);
    const size = Math.min(h, most / aspect);
    return place(decals, name, x, y, size, size * aspect, rest);
  };
  const write = (name, x, y, h, options = {}) => place(words, name, x, y, h, h * words.aspect(name), options);
  // Decals in rows on one grid, to fill a box; one in so many places is left empty.
  const rows = (x0, y0, x1, y1, step, lead, h, seed, { bare = 0.1, from = NOTES, colour = null } = {}) => {
    if (x1 - x0 < step * 0.6 || y1 - y0 < h * 0.8) return;
    const columns = Math.max(1, Math.floor((x1 - x0) / step + 0.001));
    const lines = Math.max(1, Math.floor((y1 - y0) / lead + 0.001));
    const each = (x1 - x0) / columns;
    const drop = (y1 - y0) / lines;
    let last = '';
    for (let j = 0; j < lines; j++) {
      for (let i = 0; i < columns; i++) {
        const n = seed * 131 + j * 17 + i;
        if (chance(n, 1) < bare) continue;
        let name = from[Math.floor(chance(n, 2) * from.length)];
        if (name === last) name = from[(from.indexOf(name) + 5) % from.length];
        last = name;
        const ink = colour ?? (chance(n, 3) < 0.3 ? 'red' : chance(n, 4) < 0.35 ? 'pale' : 'grey');
        put(name, x0 + (i + 0.06) * each, y1 - (j + 0.5) * drop, h, { most: each * 0.84, colour: ink, at: 'left', plain: colour === 'paint' });
      }
    }
  };
  const out = (i) => seams[i].points[2][0];

  // ---- the plates --------------------------------------------------------------------------

  const top = { x0: out(UP - 1) + 0.034, x1: wide - 0.028, y0: 0.186, y1: 0.392 };
  const foot = { x0: -wide + 0.028, x1: out(UP) - 0.034, y0: -0.412, y1: -0.19 };
  // Long thin lines that divide the whole panel, under everything else.
  plate(-wide - 0.05, 0.171, wide + 0.05, 0.1735, { cut: 0, bolts: 0, tone: 0.8, proud: 0 });
  plate(-wide - 0.05, -0.176, wide + 0.05, -0.1735, { cut: 0, bolts: 0, tone: 0.8, proud: 0 });
  plate(top.x0, top.y0, top.x1, top.y1, { cut: 0.042, block: 1 });
  plate(foot.x0, foot.y0, foot.x1, foot.y1, { cut: 0.042 });
  // The upper left and the lower right, the second in the hot colour.
  const nook = { x0: -wide + 0.028, x1: out(0) - 0.034, y0: 0.336, y1: 0.476 };
  const keel = { x0: out(BANDS - 1) + 0.034, x1: wide - 0.028, y0: -0.476, y1: -0.336 };
  plate(nook.x0, nook.y0, nook.x1, nook.y1, { cut: 0.028, coat: 2 });
  plate(keel.x0, keel.y0, keel.x1, keel.y1, { cut: 0.028, coat: 1 });
  plate(nook.x0, 0.19, seams[0].points[1][0] - 0.028, 0.322, { cut: 0.018 });
  plate(seams[BANDS - 1].points[1][0] + 0.028, -0.322, keel.x1, -0.19, { cut: 0.018 });
  // A hatch let into the upper plate, and one into the lower.
  const hatch = { x0: top.x1 - 0.215, x1: top.x1 - 0.022, y0: top.y0 + 0.02, y1: top.y0 + 0.108 };
  plate(hatch.x0, hatch.y0, hatch.x1, hatch.y1, { cut: 0.015, tone: 0.9 });
  // Bridges over the two bundles, where they run together.
  const [upA, upB] = [out(0) - 0.022, out(UP - 1) + 0.022];
  plate(upA, 0.3735, upB, 0.3875, { cut: 0.004, bolts: 0, coat: 3 });
  const [downA, downB] = [out(UP) - 0.022, out(BANDS - 1) + 0.022];
  plate(downA, -0.3875, downB, -0.3735, { cut: 0.004, bolts: 0, coat: 3 });
  // The ribs between the groups of shutters.
  ribs.forEach(({ x, w }, i) => {
    plate(x - w / 2 + 0.0015, -0.126, x + w / 2 - 0.0015, 0.126, { cut: 0.005, bolts: 0, coat: i === 0 || i === ribs.length - 1 ? 2 : 3 });
    const colour = i === 0 || i === ribs.length - 1 ? 'paint' : 'ink';
    write(`grp${'ABCDEF'[i]}`, x, 0.045, Math.min(0.0075, w * 0.36), { turn: Math.PI / 2, colour });
    put('ringdot', x, 0.114, 0.0085, { colour, plain: true });
    put('ringdot', x, -0.114, 0.0085, { colour, plain: true });
    put('rulertall', x, -0.05, 0.075, { colour, plain: true, most: w * 0.5 });
  });

  // ---- the biggest ---------------------------------------------------------------------------

  const edge = foot.x0 + 0.042;
  const room = foot.x1 - 0.036 - edge;
  const letters = Math.min(0.083, room / words.aspect('step'));
  const low = foot.y0 + 0.018;
  write('step', edge, low + letters / 2, letters, { colour: 'red', at: 'left' });
  const no = write('no', edge, low + letters * 1.68, letters, { colour: 'red', at: 'left' });
  const figures = Math.min(0.142, (hatch.x0 - top.x0) * 0.36);
  const number = { x: top.x0 + 0.046, y: top.y1 - 0.016 - figures, h: figures };

  // ---- the lower plate -----------------------------------------------------------------------

  const beside = edge + no + 0.026;
  const crown = low + letters * 2.18;
  write('care', beside, crown - 0.0058, 0.0116, { colour: 'ink', at: 'left' });
  write('note', beside, crown - 0.0235, 0.0076, { at: 'left' });
  write('clear', beside, crown - 0.0355, 0.0076, { at: 'left' });
  rows(beside, low + letters * 1.12, foot.x1 - 0.026, crown - 0.043, 0.058, 0.026, 0.0235, 1, { bare: 0 });
  put('hazardcorner', foot.x1 - 0.021, foot.y0 + 0.021, 0.016, { colour: 'red', turn: Math.PI });
  if (room > 0.5) {
    const after = edge + letters * words.aspect('step') + 0.02;
    if (foot.x1 - after > 0.05) rows(after, low - 0.004, foot.x1 - 0.026, low + letters + 0.002, 0.05, 0.029, 0.0255, 9, { bare: 0 });
  }
  write('torque', edge, foot.y0 + 0.0085, 0.0058, { at: 'left', colour: 'pale' });

  // ---- the upper plate -----------------------------------------------------------------------

  const [one, two] = ['d0', 'd8'].map((name) => words.aspect(name) * figures);
  const past = number.x + one + two + figures * 0.07 + 0.03;
  write('hot', number.x, number.y - 0.022, 0.0205, { colour: 'red', at: 'left' });
  put('cautionbar', past, number.y - 0.022, 0.012, { at: 'left', most: hatch.x0 - past - 0.02 });
  write('unit', past, top.y1 - 0.024, 0.0116, { colour: 'ink', at: 'left' });
  put('kestrel', past + 0.036, number.y + 0.052, 0.056, { colour: 'grey', most: 0.072 });
  rows(past + 0.084, hatch.y1 + 0.006, top.x1 - 0.03, top.y1 - 0.036, 0.052, 0.027, 0.0225, 2, { bare: 0 });
  rows(past + 0.084, top.y0 + 0.022, hatch.x0 - 0.012, hatch.y1, 0.05, 0.029, 0.0235, 3, { bare: 0 });
  write('lift', hatch.x0 + 0.032, hatch.y1 - 0.0165, 0.0102, { colour: 'red', at: 'left' });
  rows(hatch.x0 + 0.032, hatch.y0 + 0.01, hatch.x1 - 0.028, hatch.y1 - 0.027, 0.043, 0.026, 0.0225, 4, { bare: 0 });

  // ---- the corners ---------------------------------------------------------------------------

  const inner = (box, by) => [box.x0 + by, box.y0 + by * 0.8, box.x1 - by, box.y1 - by * 0.8];
  if (nook.x1 - nook.x0 > 0.1) {
    put('talon', nook.x0 + 0.05, (nook.y0 + nook.y1) / 2, 0.074, { colour: 'paint', most: 0.07 });
    const [x0, y0, x1, y1] = inner(nook, 0.022);
    if (x1 - x0 > 0.13) rows(x0 + 0.072, y0 - 0.006, x1 + 0.006, y1 + 0.006, 0.052, 0.029, 0.026, 5, { bare: 0, colour: 'paint' });
  }
  if (keel.x1 - keel.x0 > 0.1) {
    const [x0, y0, x1, y1] = inner(keel, 0.022);
    rows(x0 - 0.004, y0 - 0.006, x1 + 0.006, y1 + 0.006, 0.058, 0.029, 0.026, 6, { bare: 0, colour: 'paint' });
  }
  const strap = seams[0].points[1][0] - 0.028;
  if (strap - nook.x0 > 0.045) rows(nook.x0 + 0.012, 0.217, strap - 0.008, 0.296, 0.046, 0.0265, 0.0235, 7, { bare: 0 });
  const stern = seams[BANDS - 1].points[1][0] + 0.028;
  if (keel.x1 - stern > 0.045) rows(stern + 0.012, -0.296, keel.x1 - 0.008, -0.217, 0.046, 0.0265, 0.0235, 8, { bare: 0 });

  // Bands of stripes along the plates' edges, and marks in their corners.
  put('hazard', (foot.x0 + foot.x1) / 2, foot.y1 - 0.0085, 0.0085, { colour: 'red', most: (foot.x1 - foot.x0) * 0.4 });
  put('cautionbar', foot.x1 - 0.05, foot.y1 - 0.0085, 0.008, { colour: 'grey', at: 'right' });
  put('hazardboxed', top.x1 - 0.05, top.y0 + 0.0095, 0.01, { colour: 'red', at: 'right' });
  put('chevronfade', number.x, top.y0 + 0.0095, 0.0085, { colour: 'grey', at: 'left' });
  for (const box of [top, foot]) {
    for (const [x, y, turn] of [[box.x0 + 0.036, box.y1 - 0.036, 0], [box.x1 - 0.036, box.y0 + 0.036, Math.PI]]) put('corner', x - 0.018 * (turn ? -1 : 1), y + 0.018 * (turn ? -1 : 1), 0.0085, { turn, colour: 'red' });
  }

  // ---- along the seams -----------------------------------------------------------------------

  seams.forEach(({ points, louvre }, i) => {
    const side = i < UP ? 1 : -1;
    // Every louvre is numbered after its band.
    if (louvre.way[1]) write(`n${i}`, louvre.x, side * (VENT - 0.0105), 0.0072, { colour: 'grey' });
    // Between two seams, small marks: at the same height the length of the bundle.
    const next = seams[i + 1];
    if (!next || i === UP - 1) return;
    const gap = Math.abs(next.points[2][0] - points[2][0]);
    if (gap > 0.022) put(DOTS[i % DOTS.length], (points[2][0] + next.points[2][0]) / 2, side * 0.359, 0.0085, { colour: i % 3 ? 'grey' : 'red', most: gap * 0.4 });
    const [a, b] = [points[1], next.points[1]];
    if (b[0] - a[0] > 0.034 && i % 2 === 0) put(DOTS[(i + 4) % DOTS.length], (a[0] + b[0]) / 2, side * 0.1815, 0.0085, { colour: 'pale' });
  });
  // Where two seams stand further apart, a note between them, set along the slope.
  for (let i = 0; i < BANDS - 1; i++) {
    if (i === UP - 1) continue;
    const [a, b] = [seams[i].points, seams[i + 1].points];
    const gap = Math.abs(b[1][0] - a[1][0]);
    if (gap < 0.05) continue;
    const side = i < UP ? 1 : -1;
    const turn = Math.atan2(a[2][1] - a[1][1], a[2][0] - a[1][0]);
    const x = (a[1][0] + a[2][0] + b[1][0] + b[2][0]) / 4;
    const y = (a[1][1] + a[2][1] + b[1][1] + b[2][1]) / 4;
    put(['arrowlong', 'arrowlabel', 'cautionlean', 'pull', 'intake', 'keepclear'][i % 6], x, y, gap * 0.3, { turn: side > 0 ? turn : turn + Math.PI, most: 0.062, colour: i % 2 ? 'grey' : 'red' });
  }
  // Along the slope of the outermost seam of each bundle.
  const slope = (i, away, name, colour) => {
    const [a, b] = [seams[i].points[1], seams[i].points[2]];
    const turn = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const flip = Math.abs(turn) > Math.PI / 2 ? turn + Math.PI : turn;
    const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    write(name, mid[0] + away * Math.SQRT1_2, mid[1] - away * Math.SQRT1_2, 0.0068, { turn: flip, colour });
  };
  slope(0, -0.017, 'line', 'red');
  slope(BANDS - 1, 0.017, 'line', 'red');
  write('vents', seams[0].louvre.x - 0.022, 0.4875, 0.0066, { at: 'left' });
  write('vents', seams[BANDS - 1].louvre.x + 0.022, -0.4875, 0.0066, { at: 'right' });

  // ---- what rides on the shutters ------------------------------------------------------------

  const seen = {};
  const pick = (list, key) => list[(seen[key] = (seen[key] ?? -1) + 1) % list.length];
  shutters.forEach((one, i) => {
    if (one.bare) return;
    const { x, w, up, down, slant, coat } = one;
    const most = w * 0.76;
    const on = coat ? { colour: 'paint', plain: true } : {};
    const red = coat ? on : { colour: 'red' };
    const broad = w > 0.066;
    const tilt = Math.atan(slant);
    // The upper half, from the outside in: its number, a warning, a strip along the edge.
    const size = broad ? 0.021 : 0.0145;
    write(`n${i}`, x, up - 0.012 - size / 2, size, { ...on, band: i, side: 1 });
    const middle = (up - 0.02 - size + (slant ? 0.03 : 0.022)) / 2;
    put(pick(broad ? BROAD : NARROW, broad ? 'broad' : 'narrow'), x, middle, broad ? 0.046 : 0.034, { ...on, most, band: i, side: 1 });
    put(pick(STRIPS, 'strip'), x, 0.0145, 0.0085, { ...red, most: w * 0.8, turn: tilt, band: i, side: 1 });
    // The lower one: a small mark, another warning, another mark.
    put(pick(SMALL, 'small'), x, slant ? -0.032 : -0.021, 0.0145, { ...red, most, band: i, side: -1, turn: tilt });
    put(pick(broad ? BROAD : NARROW, broad ? 'broad' : 'narrow'), x, -(down * 0.5 + (slant ? 0.012 : 0.004)), broad ? 0.042 : 0.032, { ...on, most, band: i, side: -1 });
    put(pick(SMALL, 'small'), x, -down + 0.0175, 0.0135, { ...on, most, band: i, side: -1 });
  });

  // ---- beside the row, and above and below where there is room -------------------------------

  for (const [side, from, to] of [[-1, -wide + 0.028, left - 0.02], [1, right + 0.02, wide - 0.028]]) {
    if (to - from < 0.05) continue;
    const middle = (from + to) / 2;
    plate(from, -0.158, to, 0.158, { cut: 0.03, coat: side < 0 ? 0 : 0, block: 1 });
    if (to - from < 0.14) {
      write(side < 0 ? 'side' : 'other', middle, 0, Math.min(0.026, (to - from) * 0.4), { turn: Math.PI / 2, colour: 'red' });
      continue;
    }
    write(side < 0 ? 'side' : 'other', from + 0.034, 0.108, Math.min(0.03, (to - from - 0.07) / words.aspect('other')), { colour: 'red', at: 'left' });
    put(side < 0 ? 'anvil' : 'pinwheel', middle, 0.022, 0.1, { colour: 'grey', most: to - from - 0.09 });
    rows(from + 0.03, -0.142, to - 0.03, -0.045, 0.066, 0.034, 0.026, side < 0 ? 10 : 11, { bare: 0 });
  }
  // A tall picture has more armour above and below, in plates two to a row.
  let n = 0;
  for (let y = 0.5; y < high - 0.03; y += 0.3) {
    const y1 = Math.min(y + 0.29, high - 0.02);
    for (const side of [1, -1]) {
      const [a, b] = side > 0 ? [y, y1] : [-y1, -y];
      const split = -wide + across * (n % 2 ? 0.36 : 0.62);
      const boxes = [[-wide + 0.028, split - 0.01], [split + 0.01, wide - 0.028]];
      boxes.forEach(([x0, x1], k) => {
        const major = k === n % 2;
        plate(x0, a + 0.008, x1, b, { cut: 0.034, coat: !major && n % 3 === 0 ? 2 : 0, block: major ? 1 : 0 });
        const paint = !major && n % 3 === 0 ? 'paint' : null;
        if (b - a < 0.12) return;
        if (major) put(['prow', 'twofold', 'orbit', 'mast'][n % 4], x0 + 0.14, (a + b) / 2, Math.min(0.16, (b - a) * 0.7), { colour: n % 2 ? 'red' : 'grey', most: 0.2 });
        rows(x0 + (major ? 0.27 : 0.03), a + 0.035, x1 - 0.03, b - 0.03, 0.074, 0.042, 0.03, 20 + n * 2 + k, { colour: paint });
      });
      n++;
    }
  }

  plates.count(counts.plate);
  for (const name of ['still', 'riding']) sets[name].count(counts[name]);
  return number;
}
