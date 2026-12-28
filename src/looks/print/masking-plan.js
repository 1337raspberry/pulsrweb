// How the `masking` shape is laid out: which strips of tape stand on the wall, how wide and how
// crooked each is, and what every coat of paint is like. Plain numbers, the same every time.
import { chance } from './label-chance.js';

// How many stretches of the spectrum there are, a strip each.
export const BANDS = 22;
// The widths a strip may have, as shares of an even one: tape comes in a few widths.
const WIDTHS = [0.46, 0.62, 0.95, 0.95, 1.3, 1.75];
// How crooked most strips are and how crooked every CROOKED_EVERYth is, in radians either way.
const NEAT = 0.022;
const CROOKED = 0.085;
const CROOKED_EVERY = 5;
// The bands that have a second, narrower strip laid across the first, how much lower it stands,
// and how crooked it is.
const DOUBLED = [2, 6, 11, 15, 19];
const LOWER = 0.72;
const ACROSS = 0.2;
// One of every WORD_EVERY coats, number WORD_AT of them, covers the wall right up but for a word;
// AFTER_WORD is the coat that follows it, from which the next word is furthest off.
const WORD_EVERY = 12;
const WORD_AT = 9;
export const AFTER_WORD = WORD_AT + 1;

// The strips from left to right across a wall `wide` heights across, `gap` heights apart, each
// `{ band, x, w, turn, share, torn, seed, first }`: where it stands and how wide, how far it
// leans, how much of its band's height it reaches, 1 for torn off and 0 for cut, a number of its
// own, and whether it is its band's own strip.
export function strips(wide, gap) {
  const widths = Array.from({ length: BANDS }, (_, i) => WIDTHS[Math.floor(chance(i, 1) * WIDTHS.length)]);
  const unit = (wide - gap * BANDS) / widths.reduce((a, b) => a + b);
  // On a narrow wall the strips stand closer, so they may lean less before they cross.
  const lean = Math.min(1, wide / 1.5);
  const laid = [];
  let x = -wide / 2;
  widths.forEach((share, i) => {
    const w = share * unit;
    const most = i % CROOKED_EVERY === 3 ? CROOKED : NEAT;
    const one = { band: i, x: x + gap / 2 + w / 2, w, turn: (chance(i, 2) * 2 - 1) * most * lean, share: 1, torn: chance(i, 3) > 0.45 ? 1 : 0, seed: chance(i, 4), first: true };
    laid.push(one);
    if (DOUBLED.includes(i)) laid.push({ ...one, w: Math.min(w, unit) * 0.5, turn: (i % 2 ? 1 : -1) * ACROSS * lean, share: LOWER, torn: 1, seed: chance(i, 5), first: false });
    x += w + gap;
  });
  // Laid in no order from left to right, the crooked ones last.
  return laid.sort((a, b) => (Math.abs(a.turn) > 0.05) - (Math.abs(b.turn) > 0.05) || a.seed - b.seed);
}

// The orders the three cans are taken in: the next one after every drop. 3 is the wall's own
// colour, which clears a part of it again.
const ORDERS = [[0, 1, 2], [2, 0, 1], [1, 2, 0], [0, 2, 1], [1, 0, 2], [2, 1, 0]];
// The kinds of coat in turn: how far the edge of its mist reaches, in heights, how wide the
// pass is as a share of the wall, and which can.
const PASSES = [
  { soft: 0.035, wide: 2, can: 0 },
  { soft: 0.2, wide: 0.34, can: 1 },
  { soft: 0.26, wide: 0.24, can: 2 },
  { soft: 0.045, wide: 0.42, can: 3 },
  { soft: 0.035, wide: 2, can: 2 },
  { soft: 0.22, wide: 0.3, can: 0 },
  { soft: 0.05, wide: 0.3, can: 1 },
  { soft: 0.24, wide: 0.38, can: 2 },
  { soft: 0.035, wide: 2, can: 1 },
  { soft: 0.18, wide: 0.26, can: 3 },
  { soft: 0.2, wide: 0.3, can: 0 },
];

// The coat that leaves a word, the `k`th since `drops` drops.
export const wordCoat = (k, drops) => ({ can: ORDERS[drops % ORDERS.length][k % 3], soft: PASSES[0].soft, wide: 2, at: 0, word: true });

// Coat number `n` after `drops` drops: `{ can, soft, wide, at, word }`, `at` being the middle of
// the pass, -0.5 to 0.5 across the wall, and `word` whether it leaves a word.
export function coat(n, drops) {
  const pass = PASSES[n % PASSES.length];
  const order = ORDERS[drops % ORDERS.length];
  if (n % WORD_EVERY === WORD_AT) return wordCoat(Math.floor(n / WORD_EVERY), drops);
  return { can: order[pass.can] ?? 3, soft: pass.soft, wide: pass.wide, at: chance(n, 6) - 0.5, word: false };
}

// What a wall that has heard nothing yet is sprayed from: the level of band `i` at coat `n`.
export const madeUp = (i, n) => {
  const x = i / (BANDS - 1);
  const hump = (at, wide) => Math.exp(-(((x - at) / wide) ** 2));
  return Math.min(1, 0.05 + hump(0.12 + chance(n, 7) * 0.12, 0.13) * (0.4 + chance(n, 8) * 0.55) + hump(0.4 + chance(n, 9) * 0.45, 0.11) * (0.2 + chance(n, 10) * 0.6) + chance(i, n + 11) * 0.1);
};

// How far a drip `long` heights long has run after so many seconds: fast, then ever slower.
const RUNS = 0.75;
export const ran = (long, seconds) => long * (1 - Math.exp(-seconds / RUNS));

// The height of the mist's edge at so many points across the wall: that of the strips that stand
// there, evened out, since a can does not know one strip from the next. `tops` are the strips'
// heights, `out` is filled from left to right.
export function outline(laid, tops, wide, out) {
  const last = out.length - 1;
  // How far to either side a strip counts, in heights.
  const near = (0.055 * wide) / 1.5;
  for (let k = 0; k <= last; k++) {
    const x = (k / last - 0.5) * wide;
    let [sum, weight] = [0, 1e-6];
    for (let i = 0; i < laid.length; i++) {
      if (!laid[i].first) continue;
      const off = Math.max(0, Math.abs(x - laid[i].x) - laid[i].w / 2) / near;
      const counts = Math.exp(-off * off) * laid[i].w;
      sum += tops[i] * counts;
      weight += counts;
    }
    out[k] = sum / weight;
  }
  return out;
}
