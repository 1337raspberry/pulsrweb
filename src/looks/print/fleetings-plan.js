// What the `fleetings` board says and where its flaps are, as plain numbers and words: no
// three.js here. In heights about the picture's middle, y up.

// The lines, bass first, and where each stretch of the spectrum may be going.
export const DESTINATIONS = [
  ['SUBFLOOR', 'TAKEN', 'FURTHED', 'FERMOL'],
  ['XYPHOID', 'SUPPLY', 'HOULK', 'LIGHTER'],
  ['EXIT', 'GILEAD', 'SHEER', 'GRIDLINE'],
  ['FURTHEST', 'SHARPE', 'MIRK', 'BOARD'],
  ['UNDER', 'SPRING', 'WESTER', 'UNDONE'],
  ['MEZZO', 'FALLEN', 'BAR PLOT', 'OUTERS'],
  ['STERNUM', 'SCRY', 'EARBALLS', 'FAR'],
];
export const NOWHERE = 'LOST';
export const NAMES = 8;

export const REMARKS = {
  loud: 'BROADEN', steady: 'THOMASSON HELD', rising: 'UNFOUND', falling: 'FOUND', quiet: 'NEAR', silent: 'ABANDON',
};
export const LONGEST = 16;

// What to say of a line: `now` its loudest over the last step and `before` over the one
// before it, 0 to 1, `mean` what it has mostly been lately, `still` for how many seconds
// nothing has come from it, and `rank` how many lines have been louder: only two at once
// board loudly.
export function remarkFor({ now, before, mean, still, rank }) {
  if (still > 5) return 'silent';
  if (still > 0.9) return 'quiet';
  if (rank < 2 && mean > 0.4) return 'loud';
  if (mean > 0.3 && Math.abs(now - before) < 0.12) return 'steady';
  return now >= before ? 'rising' : 'falling';
}

// Every character the flaps carry, in the order they are wound on; the first is a blank.
export const CHARACTERS = ' ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789:';
export const flapOf = (character) => Math.max(0, CHARACTERS.indexOf(character));

// How far over a leaf is, 0 to 1, `u` of the way through its turn: it falls faster and faster,
// lands, and bounces once. The same is written for the GPU in the shape: see `fallen` there.
export const LANDS = 0.6;
export const BOUNCE = 0.1;
export function fallAt(u) {
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  if (u < LANDS) return (u / LANDS) ** 2.2;
  const k = (u - LANDS) / (1 - LANDS);
  return 1 - BOUNCE * Math.sin(k * Math.PI) * (1 - k);
}

export const LETTER = 0;
export const PAST = 1;
export const LIVE = 2;
export const GIANT = 3;
export const REMARK = 4;

const GAP = 0.0026;

// Every flap on the board for a picture `aspect` wide for its height: { kind, x, y, w, h, line,
// column }. `line` is a line of the board, or -1 for the great row and -2 for the clock.
export function flapsFor(aspect) {
  const e = aspect / 2;
  const tall = aspect < 1.1;
  const out = [];
  const add = (kind, line, column, left, y, w, h) => out.push({ kind, line, column, x: left + w / 2, y, w: w - GAP, h: h - GAP });
  const edge = tall ? 0.022 : 0.034;

  // The clock, in the corner.
  const digit = tall ? 0.021 : 0.026;
  for (let i = 0; i < 5; i++) add(LETTER, -2, i, e - edge - (5 - i) * digit, 0.4655, digit, digit * 1.7);

  // The great row, run off the right-hand edge on a wide board.
  const great = tall ? { w: (aspect - edge * 2) / NAMES, h: 0.2 } : { w: Math.min(0.27, (aspect - edge) / 7.7), h: 0.335 };
  const middle = 0.432 - great.h / 2;
  for (let i = 0; -e + edge + i * great.w < e; i++) add(GIANT, -1, i, -e + edge + i * great.w, middle, great.w, great.h);

  const top = 0.432 - great.h - 0.012;
  const pitch = (top + 0.465) / DESTINATIONS.length;
  const letter = tall ? { w: 0.027, h: 0.05 } : { w: 0.0355, h: pitch * 0.8 };
  const small = tall ? { w: 0.0165, h: 0.027 } : { w: 0.0192, h: 0.034 };
  const past = tall ? { w: 0.029, h: 0.05 } : { w: 0.0375 * Math.max(1, aspect / 1.6), h: pitch * 0.8 };
  const live = tall ? 0.062 : 0.1;
  DESTINATIONS.forEach((_, line) => {
    const y = top - (line + 0.5) * pitch;
    const row = tall ? y + 0.013 : y;
    for (let k = 0; k < NAMES; k++) add(LETTER, line, k, -e + edge + k * letter.w, row, letter.w, letter.h);
    const from = -e + edge + NAMES * letter.w + 0.012;
    add(LIVE, line, 0, from, row, live, tall ? letter.h : pitch * 0.94);
    const right = tall ? e - edge : e - edge - LONGEST * small.w;
    const begin = from + live + 0.004;
    const many = Math.floor((right - (tall ? 0 : 0.014) - begin) / past.w);
    for (let k = 0; k < many; k++) add(PAST, line, k, begin + k * past.w, row, past.w, past.h);
    for (let k = 0; k < LONGEST; k++) add(REMARK, line, k, (tall ? -e + edge : right) + k * small.w, tall ? y - 0.029 : y, small.w, small.h);
  });
  return out;
}

// The line that is loudest of `levels`, but `held` for as long as it is within `lead` of it.
export function loudestOf(levels, held, lead = 0.12) {
  let best = 0;
  levels.forEach((level, i) => { if (level > levels[best]) best = i; });
  return held >= 0 && levels[held] > levels[best] - lead ? held : best;
}
