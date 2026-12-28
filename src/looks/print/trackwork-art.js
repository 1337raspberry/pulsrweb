// What stands still on the `trackwork` poster: its lettering, its decals and the small marks on its
// grid. Drawn once on a canvas in four inks (see `artOn` in poster.js); the first is the
// tracks' own strong colour, the second the great letter's, the third the pale one and the
// fourth the lettering's.
import { DECALS } from './decals.js';
import { beside } from './poster-routes.js';
import { FIRST, FOURTH, SECOND, THIRD } from './poster.js';

// The grid everything small stands on, in heights.
const GRID = 0.0625;

// What may stand between the grid's marks, and what may be written beside one.
const SMALL = [
  'crossgap', 'register', 'ringdot', 'trio', 'four', 'diamond', 'squareopen', 'corner', 'pluses', 'arrowtick', 'arrowhead', 'slashes', 'checker', 'quarter',
  'tick', 'arrowkink', 'tab', 'brackets', 'dots', 'crosshatch', 'matrixsmall', 'arrowlong', 'hazardplate', 'spur', 'ring', 'square', 'arrowopen', 'wingstripes', 'target', 'window', 'roundel', 'chevrons', 'halfframe', 'fuse',
];
const NOTES = ['A04', '0.2', 'L/R', '09', '31.5', 'B/2', '-6', 'IN', '16K', 'T1', 'X7', '40', 'C', 'OUT', '2:1'];

// A number from 0 to 1 that is always the same for the same place on the grid.
const dice = (i, j, k = 0) => {
  const v = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453;
  return v - Math.floor(v);
};

// The dark field's outline on the sheet, for marks that stand on it: see `fieldAt` in the shape.
export const FIELD = { left: 0.3, top: -0.045, cut: 0.17 };
const onField = (x, y) => x > FIELD.left && y < FIELD.top && x - FIELD.left - (y - FIELD.top) > FIELD.cut;

export function drawArt(pen, { e, unit, on, stands }) {
  // Everything is placed on the sheet and put down upright, whichever way the sheet lies.
  const at = (x, y) => on(x, y);
  const k = unit;
  const decal = (name, x, y, tall, inks, shape) => {
    const wide = tall * shape;
    if (!stands) return pen.decal(name, x, y, tall, inks);
    const [cx, cy] = at(x + wide / 2, y - tall / 2);
    const most = pen.aspect / 2 - (wide * k) / 2 - 0.012;
    return pen.decal(name, Math.max(-most, Math.min(most, cx)) - (wide * k) / 2, cy + (tall * k) / 2, tall * k, inks);
  };
  const words = (text, x, y, size, options) => {
    if (!stands) return pen.text(text, x, y, size, options);
    const [cx, cy] = at(x, y);
    return pen.text(text, cx, cy, size * k, options);
  };

  // Hairlines in bundles, turning together, for tracks that carry nothing: under everything.
  const dead = (points, many, gap, ink, much) => {
    pen.ink(ink, much);
    for (let i = 0; i < many; i++) pen.line(beside(points, -i * gap).map(([x, y]) => at(x, y)));
  };
  dead([[-e - 0.1, -0.24], [-0.63, -0.24], [-0.27, 0.12], [0.02, 0.12], [0.2, 0.3], [0.2, 0.6]], 9, 0.0095, THIRD, 0.42);
  dead([[e + 0.1, -0.002], [0.58, -0.002], [0.48, -0.102], [0.48, -0.6]], 4, -0.0085, FIRST, 0.8);
  // One bundle comes to an end, each line at a pad of its own.
  pen.ink(THIRD, 0.5);
  for (let i = 0; i < 12; i++) {
    const line = beside([[-0.2, -0.6], [-0.2, -0.33], [-0.08, -0.21], [0.13 + (i % 4) * 0.026, -0.21]], -i * 0.0075).map(([x, y]) => at(x, y));
    pen.line(line);
    pen.ring(...line[3], 0.0032 * k, pen.hair * 1.4);
  }
  // Plates that are only drawn round.
  pen.ink(THIRD, 0.55);
  if (!stands) {
    pen.frame(e - 0.35, 0.09, 0.32, 0.235, [0, 0.03, 0, 0.03]);
    pen.frame(-0.5, -0.4, 0.2, 0.12, [0.03, 0, 0.03, 0]);
    pen.frame(-e + 0.03, -0.17, 0.115, 0.36, [0, 0.03, 0, 0.03]);
  }

  // The places kept clear for the larger things: left, top, width and height.
  const kept = [];
  const placed = (name, x, y, tall, inks) => {
    const { w, h } = DECALS[name];
    kept.push([x, y, (tall * w) / h, tall]);
    decal(name, x, y, tall, inks, w / h);
  };

  const dark = [FOURTH, FIRST, THIRD];
  const onDark = [THIRD, SECOND, FIRST];
  // Along the top.
  placed('kestrel', -e + 0.05, 0.47, 0.075, [FOURTH, THIRD, FIRST]);
  placed('cautiontag', 0.075, 0.476, 0.03, [FIRST, FOURTH, FOURTH]);
  placed('steps', 0.2, 0.476, 0.0135, dark);
  placed('address', e - 0.325, 0.476, 0.022, dark);
  placed('ruler', e - 0.21, 0.476, 0.017, dark);
  placed('hazard', -0.33, 0.476, 0.0125, [FOURTH, FOURTH, FOURTH]);
  words('POINTS MAY MOVE WITHOUT WARNING', -0.33, 0.449, 0.0085);
  // On the great letter.
  placed('barcodetall', -e + 0.05, -0.0, 0.15, [FOURTH, THIRD, FOURTH]);
  placed('nostep', -0.71, 0.13, 0.034, [FOURTH, THIRD, FOURTH]);
  placed('roundel', -0.5375, 0.07, 0.03, [THIRD, FOURTH, THIRD]);
  // Between the great bar and the field.
  placed('pressure', e - 0.235, 0.064, 0.058, [THIRD, FIRST, FOURTH]);
  placed('jackpoint', 0.2025, 0.3125, 0.05, [THIRD, FIRST, FOURTH]);
  placed('crossgap', -0.035, 0.095, 0.03, [THIRD, THIRD, THIRD]);
  // Along the foot.
  placed('intake', -0.33, -0.44, 0.034, [FOURTH, FIRST, THIRD]);
  placed('chevronfade', -0.11, -0.45, 0.016, [FIRST, FIRST, FIRST]);
  placed('greeked', 0.06, -0.438, 0.034, dark);
  placed('matrixsmall', 0.2425, -0.44, 0.032, dark);
  // On the dark field.
  placed('table', e - 0.155, -0.07, 0.06, onDark);
  placed('levels', 0.33, -0.438, 0.038, onDark);
  placed('paragraph', 0.455, -0.438, 0.038, onDark);
  placed('pinwheel', e - 0.17, -0.2475, 0.05, onDark);
  placed('barcode', e - 0.105, -0.438, 0.038, onDark);

  // Where the middle lines start.
  words('FEED 3', 0.68, -0.172, 0.0085);
  kept.push([0.672, -0.16, 0.06, 0.05]);
  pen.ink(THIRD);
  const [bx, by] = at(0.668, -0.16);
  if (stands) pen.box(bx - 0.0755 * k, by - 0.006 * k, 0.082 * k, 0.006 * k);
  else pen.box(bx, by - 0.112, 0.0055, 0.13);

  // The grid: small marks repeated down its columns, thinly, and between them one each off
  // the decal sheet where nothing larger stands.
  const across = Math.ceil(e / GRID);
  for (let i = -across; i <= across; i++) {
    for (let j = -8; j <= 8; j++) {
      const [x, y] = [i * GRID, j * GRID];
      if (Math.abs(x) > e - 0.015 || Math.abs(y) > 0.48) continue;
      if (kept.some(([l, t, w, h]) => x > l - 0.012 && x < l + w + 0.012 && y < t + 0.012 && y > t - h - 0.012)) continue;
      const [px, py] = at(x, y);
      const deep = onField(x, y);
      const inks = deep ? [[THIRD, SECOND, FIRST], [SECOND, THIRD, THIRD], [FIRST, THIRD, SECOND]] : [[THIRD, FOURTH, FIRST], [FOURTH, THIRD, THIRD], [FIRST, FOURTH, THIRD]];
      const roll = dice(i, j, 3);
      if (i % 2 === 0 && j % 2 === 0) {
        pen.ink(deep ? THIRD : FIRST).dot(px, py, 0.0042);
        if (roll < 0.36) pen.ink(deep ? SECOND : FOURTH).text(NOTES[Math.floor(dice(i, j, 5) * NOTES.length)], px + 0.008 * k, py - 0.0035 * k, 0.0068 * k);
      } else if (i % 2 === 0 || j % 2 === 0) {
        if (i % 2 === 0) pen.ink(THIRD, 0.8).dash(px, py, 0.011 * k);
        else pen.ink(THIRD, 0.8).dash(px, py, pen.hair, 0.011 * k);
      } else if (roll < 0.75) {
        const name = SMALL[Math.floor(dice(i, j, 7) * SMALL.length)];
        const { w, h } = DECALS[name];
        const tall = Math.min(0.019, (0.045 * h) / w) * k;
        pen.decal(name, px - (tall * w) / h / 2, py + tall / 2, tall, inks[Math.floor(dice(i, 1) * 3)]);
      }
    }
  }
  pen.ink(THIRD, 0.5).line([at(FIELD.left + 0.012, -0.5), at(FIELD.left + 0.012, FIELD.top - FIELD.cut - 0.005), at(FIELD.left + FIELD.cut + 0.005, FIELD.top - 0.012), at(e, FIELD.top - 0.012)]);
}
