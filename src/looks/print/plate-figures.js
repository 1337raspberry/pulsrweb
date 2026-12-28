// The ten figures as plates with slots cut in them, for a count as large as the picture: a
// shader draws them exactly at any size, solid or in outline (print/plate-figure-shader.js).
//
// A figure is a box FIGURE_WIDE by 1 with its corners cut, less some slots. `cuts` is how much
// comes off the corners: upper left, upper right, lower right, lower left. A slot is
// [left, foot, right, head]; one that runs past the box is open on that side.
export const FIGURE_WIDE = 0.8;
export const SLOTS = 3;
const OUT = 2;
const [L, R] = [0.27, 0.53];
const [UPPER, LOWER] = [[0.6, 0.81], [0.19, 0.4]];
const C = 0.15;
const holed = ([foot, head]) => [L, foot, R, head];
const openLeft = ([foot, head]) => [-OUT, foot, R, head];
const openRight = ([foot, head]) => [L, foot, OUT, head];
export const FIGURES = [
  { cuts: [C, C, C, C], slots: [holed([0.19, 0.81])] },
  { cuts: [C, 0, 0, 0], slots: [[-OUT, -OUT, 0.29, 0.78], [0.58, -OUT, OUT, OUT]] },
  { cuts: [C, C, 0, C], slots: [openLeft(UPPER), openRight(LOWER)] },
  { cuts: [C, C, C, C], slots: [openLeft(UPPER), openLeft(LOWER), [-OUT, 0.19, 0.16, 0.81]] },
  { cuts: [0, 0, 0, C], slots: [[L, 0.48, 0.49, OUT], [-OUT, -OUT, 0.49, 0.27]] },
  { cuts: [0, 0, C, C], slots: [openRight(UPPER), openLeft(LOWER)] },
  { cuts: [C, C, C, C], slots: [openRight(UPPER), holed(LOWER)] },
  { cuts: [C, C, 0, 0], slots: [[-OUT, -OUT, 0.49, 0.77]] },
  { cuts: [C, C, C, C], slots: [holed(UPPER), holed(LOWER)] },
  { cuts: [C, C, C, C], slots: [holed(UPPER), openLeft(LOWER)] },
];
// A slot that cuts nothing, for the figures with fewer than SLOTS.
const NO_SLOT = [9, 9, 9.1, 9.1];
export const slotsOf = (n) => Array.from({ length: SLOTS }, (_, i) => FIGURES[n].slots[i] ?? NO_SLOT);
