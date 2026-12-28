// Where the `trackwork` poster's tracks run, as plain numbers: no three.js here.
//
// The poster is laid out in heights about its middle, x along its long side and y up, on a
// sheet whose short side is 1 high. `e` is half its length, so what is set by `e` keeps to
// the ends. A sheet that stands upright is the same one turned (see `turnedTo`).

const BEYOND = 0.35;

// Every track: `bands` the two stretches of the spectrum its two edges stand on, the left one
// first; `reach` how far an edge stands off the middle line at its loudest; `by` how far to
// the left of its route it runs; `ink` and `style` as the shape has them; and its two
// routes, which share their first piece, so that the points can be thrown between them.
// Later ones pass over earlier ones.
const SUB = [-0.24, -0.15];
const low = [
  () => [[-0.565, 0.5], [-0.565, 0.3], [0.045, -0.31]],
  () => [[-0.565, 0.5], [-0.565, 0.33], [-0.475, 0.24], [0.04, 0.24], [0.16, 0.36]],
];
const middle = [
  (e) => [[0.665, -0.185], [0.43, -0.185], [0, 0.245], [-e - BEYOND, 0.245]],
  () => [[0.665, -0.185], [0.5, -0.185], [0.36, -0.045], [0.36, 0.5 + BEYOND]],
];
const top = [
  (e) => [[-0.4, -0.5], [-0.4, 0.03], [-0.02, 0.41], [e + BEYOND, 0.41]],
  (e) => [[-0.4, -0.5], [-0.4, -0.43], [-0.32, -0.35], [e + BEYOND, -0.35]],
];
const outOn = (route) => (e) => { const all = route(e); return [...all, [e + BEYOND, all.at(-1)[1]]]; };

export const SOLID = 0;
export const MARKED = 1;
export const COMB = 2;
export const HOLLOW = 3;

export const TRACKS = [
  { bands: [0, 1], reach: 0.118, by: 0, ink: 'bass', style: MARKED, routes: [(e) => [SUB, [0.02, -0.15], [0.37, 0.2], [e + BEYOND, 0.2]], () => [SUB, [0.1, -0.15], [0.8, -0.85]]] },
  { bands: [1, 0], reach: 0.118, by: 0, ink: 'bass', style: MARKED, routes: [() => [SUB, [-0.45, -0.15], [-1.15, -0.85]], (e) => [SUB, [-0.45, -0.15], [-0.45 - 0.42, 0.27], [-e - BEYOND - 0.42, 0.27]]] },
  { bands: [2, 3], reach: 0.05, by: 0, ink: 'low', style: SOLID, routes: low.map(outOn) },
  { bands: [4, 5], reach: 0.026, by: 0.083, ink: 'low', style: SOLID, routes: low.map(outOn) },
  { bands: [6, 7], reach: 0.021, by: 0, ink: 'middle', style: SOLID, routes: middle },
  { bands: [8, 9], reach: 0.015, by: 0.042, ink: 'middle', style: SOLID, routes: middle },
  { bands: [10, 11], reach: 0.011, by: 0.072, ink: 'middle', style: HOLLOW, routes: middle },
  { bands: [12, 13], reach: 0.012, by: 0, ink: 'ink', style: COMB, routes: top },
  { bands: [14, 15], reach: 0.01, by: -0.026, ink: 'ink', style: COMB, routes: top },
  { bands: [16, 17], reach: 0.008, by: -0.048, ink: 'ink', style: COMB, routes: top },
  { bands: [18, 19], reach: 0.007, by: -0.067, ink: 'ink', style: COMB, routes: top },
];
export const BANDS = 20;
