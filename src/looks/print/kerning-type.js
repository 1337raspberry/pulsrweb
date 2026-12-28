// The letters of the `kerning` shape and how they are set: plain data and arithmetic, with no
// three.js, so that it can be tested.
//
// A letter is a path drawn with a broad nib: the shape is every place a box, `hx` by `hy` to
// either side, covers as its middle is moved along the path. So a letter is stretched by
// moving its strokes apart, and its weight and its cut corners stay what they are.
//
// A point of a path is [across, corners, up, corners]: 0 to 1 across and up the letter, each
// with how many cut corners it stands off from there. So [1, -1, 1, 0] is on the top edge, one
// corner in from the right.

const LEFT = 0;
const RIGHT = 1;
const HALF = 0.5;
const at = (u, du, v, dv) => [u, du, v, dv];
const foot = (u) => at(u, 0, 0, 0);
const head = (u) => at(u, 0, 1, 0);
const stem = (u) => [foot(u), head(u)];
const across = (v) => [at(LEFT, 0, v, 0), at(RIGHT, 0, v, 0)];
// The rounds: down the right side from the top left, and the lower half's own.
const BOWL = [head(LEFT), at(RIGHT, -1, 1, 0), at(RIGHT, 0, 1, -1), at(RIGHT, 0, HALF, 1), at(RIGHT, -1, HALF, 0), at(LEFT, 0, HALF, 0)];
const BELLY = [at(RIGHT, -1.6, HALF, 0), at(RIGHT, 0, HALF, -1.6), at(RIGHT, 0, 0, 1), at(RIGHT, -1, 0, 0), foot(LEFT)];
const HOOK = [head(RIGHT), at(LEFT, 1, 1, 0), at(LEFT, 0, 1, -1), at(LEFT, 0, 0, 1), at(LEFT, 1, 0, 0), foot(RIGHT)];
const ARCH = [foot(LEFT), at(LEFT, 0, 1, -1), at(LEFT, 1, 1, 0), at(RIGHT, -1, 1, 0), at(RIGHT, 0, 1, -1), foot(RIGHT)];
const CUP = [head(LEFT), at(LEFT, 0, 0, 1), at(LEFT, 1, 0, 0), at(RIGHT, -1, 0, 0), at(RIGHT, 0, 0, 1), head(RIGHT)];
// The lozenge of an O, standing on the line or above it.
const ring = (v) => [at(LEFT, 0, 1, -1), at(LEFT, 1, 1, 0), at(RIGHT, -1, 1, 0), at(RIGHT, 0, 1, -1), at(RIGHT, 0, v, 1), at(RIGHT, -1, v, 0), at(LEFT, 1, v, 0), at(LEFT, 0, v, 1), at(LEFT, 0, 1, -1)];
const LEG = [at(RIGHT, -2, HALF, 0), at(RIGHT, 0, HALF, -2), foot(RIGHT)];
// How far up the letter some of them have a part of their own: the G's bar, the tip of the J's
// hook, the underside of the Q's ring over its tail, and where the Y's arms meet.
const G_BAR = 0.44;
const J_TIP = 0.3;
const Q_RING = 0.2;
const Y_FORK = 0.4;

export const LETTERS = {
  A: [ARCH, across(HALF)],
  B: [stem(LEFT), BOWL, BELLY],
  C: [HOOK],
  D: [stem(LEFT), [head(LEFT), at(RIGHT, -1, 1, 0), at(RIGHT, 0, 1, -1), at(RIGHT, 0, 0, 1), at(RIGHT, -1, 0, 0), foot(LEFT)]],
  E: [HOOK, across(HALF)],
  F: [[foot(LEFT), at(LEFT, 0, 1, -1), at(LEFT, 1, 1, 0), head(RIGHT)], across(HALF)],
  // Its bar stops a corner short of the middle, so that in a squeezed one it does not reach the back.
  G: [[...HOOK.slice(0, 5), at(RIGHT, -1, 0, 0), at(RIGHT, 0, 0, 1), at(RIGHT, 0, G_BAR, 0), at(HALF, 1, G_BAR, 0)]],
  H: [stem(LEFT), stem(RIGHT), across(HALF)],
  I: [stem(HALF)],
  J: [[head(RIGHT), at(RIGHT, 0, 0, 1), at(RIGHT, -1, 0, 0), at(LEFT, 1, 0, 0), at(LEFT, 0, 0, 1), at(LEFT, 0, J_TIP, 0)]],
  K: [stem(LEFT), [at(LEFT, 0, HALF, 0), at(RIGHT, -1.4, HALF, 0), at(RIGHT, 0, HALF, 1.4), head(RIGHT)], LEG],
  L: [[head(LEFT), at(LEFT, 0, 0, 1), at(LEFT, 1, 0, 0), foot(RIGHT)]],
  M: [ARCH, stem(HALF)],
  N: [ARCH],
  O: [ring(0)],
  P: [stem(LEFT), BOWL],
  // The tail lies under the ring and not across it, where it would fill a squeezed one's counter.
  Q: [ring(Q_RING), [foot(HALF), foot(RIGHT)]],
  R: [stem(LEFT), BOWL, LEG],
  S: [[
    head(RIGHT), at(LEFT, 1, 1, 0), at(LEFT, 0, 1, -1), at(LEFT, 0, HALF, 1), at(LEFT, 1, HALF, 0),
    at(RIGHT, -1, HALF, 0), at(RIGHT, 0, HALF, -1), at(RIGHT, 0, 0, 1), at(RIGHT, -1, 0, 0), foot(LEFT),
  ]],
  T: [stem(HALF), across(1)],
  U: [CUP],
  V: [[head(LEFT), foot(HALF), head(RIGHT)]],
  W: [CUP, stem(HALF)],
  X: [[head(LEFT), foot(RIGHT)], [foot(LEFT), head(RIGHT)]],
  Y: [[head(LEFT), at(HALF, 0, Y_FORK, 0), head(RIGHT)], [at(HALF, 0, Y_FORK, 0), foot(HALF)]],
  Z: [[head(LEFT), head(RIGHT), foot(LEFT), foot(RIGHT)]],
};
export const ALPHABET = Object.keys(LETTERS);
// The most strokes a letter has.
export const STROKES = Math.max(...Object.values(LETTERS).map((paths) => paths.reduce((n, path) => n + path.length - 1, 0)));

// The words, one after another. Six letters to nine: a letter is a band.
export const WORDS = ['PRESSURE', 'LOUDEST', 'DEMONS', 'FORGOTTEN', 'ABANDON', 'AMPLIFY', 'SUBSONIC', 'MELTED', 'INFRAPOP', 'HYPERGAOL', 'CLOAKED', 'HXRDCORE'];
export const LONGEST = Math.max(...WORDS.map((word) => word.length));

// In shares of a row's height. Half a stroke's width: the level ones, and the upright ones
// from the quietest letter to the loudest; the cut corner; the gap between two letters; the
// least room between a letter's strokes.
export const LEVEL_STROKE = 0.09;
const UPRIGHT = [0.024, 0.165];
const CUT = 0.125;
export const GAP = 0.05;
const INSIDE = 0.1;
// How much of the room left over goes round evenly, beside the loudest letter's share.
const EVENLY = 0.045;
// An I is one solid block as wide as it is set, and takes this much of the room another would.
const SLIM = 0.4;

// Sets `word` in a line `wide` across and `high` up, its letters as wide and as heavy as
// `levels` (0 to 1 each) are loud, so that it is always full. `favour` is how strongly loud
// letters are preferred, `weight` how heavy the uprights are, 1 being usual. Fills `out` with
// `{ x, w, hx, cut }` a letter, `x` its left edge from the line's, and gives back the number of
// the loudest, or -1 if none stands out.
export function setLine(word, levels, wide, high, out, { favour = 1.7, weight = 1 } = {}) {
  const n = word.length;
  const gap = GAP * high;
  let total = 0;
  let least = gap * (n - 1);
  let loudest = 0;
  for (let i = 0; i < n; i++) {
    const loud = Math.min(Math.max(levels[i], 0), 1) ** favour;
    if (levels[i] > levels[loudest]) loudest = i;
    const each = out[i];
    const slim = word[i] === 'I' ? SLIM : 1;
    each.hx = (UPRIGHT[0] + (UPRIGHT[1] - UPRIGHT[0]) * loud) * weight * high;
    // Three uprights need the room of three.
    const stems = word[i] === 'I' ? 2 : 'MW'.includes(word[i]) ? 6 : 4;
    each.w = each.hx * stems + (word[i] === 'I' ? 0 : INSIDE * high);
    each.share = (EVENLY + loud) * slim;
    least += each.w;
    total += each.share;
  }
  const spare = Math.max(wide - least, 0);
  const tight = Math.min(1, wide / least);
  let x = 0;
  for (let i = 0; i < n; i++) {
    const each = out[i];
    each.w = each.w * tight + (spare * each.share) / total;
    each.hx = word[i] === 'I' ? each.w / 2 : each.hx * tight;
    each.cut = Math.min(CUT * high, (each.w - each.hx * 2) * 0.32);
    each.x = x;
    x += each.w + gap * tight;
  }
  return levels[loudest] > 0.2 ? loudest : -1;
}

// How far up the past a row's top is, 0 at the live row to 1 at the head of the sheet, when
// `heaped` rows' worth lie from there down to the live one. `shrinks` is how much lower each is than the last.
export const heapedTo = (heaped, shrinks) => 1 - shrinks ** heaped;
