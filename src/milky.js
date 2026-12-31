// Milky mode: while it is on, every look is put through one or two more filters, laid over
// whatever filters it has of its own. The first always folds the picture; now and then there
// is a second, which folds it again or only changes its light and colour. They are no part of
// the look: its settings, and so its links and the slots it is kept in, are left as they are.
//
// This only says which filters to lay on. It reads names alone, and never an entry, so that
// whatever draws looks can ask it without the page's controls.

// The filters that fold a picture of any kind well on their own: lines, lettering, whole
// pages and 3D scenes alike. One of these is always on.
export const FIRST = ['doily', 'eddies', 'inkblot', 'magnets', 'parquet', 'stairwell'];
// The folds that may go over one of those. Each makes only a few large copies; two of the
// others together make so many small ones that nothing of the look can be made out.
export const AGAIN = ['inkblot', 'kaleido', 'mirror', 'parquet'];
// What may go over a fold without folding it again.
export const LIGHTER = ['bleed', 'echo', 'foil', 'fringe', 'glowup'];
// Every filter that folds or repeats the picture. A look that has one of its own is folded
// once more, and never twice.
export const FOLDS = [...new Set([...FIRST, ...AGAIN, 'vortex'])];

// How often there is a second filter, and the share of those that fold the picture again.
const SECOND = 0.4;
const FOLDED_AGAIN = 0.5;

const pick = (list, random) => list[Math.min(list.length - 1, Math.floor(random() * list.length))];

// Whether glowup would fill the picture in: lines as close together as doily's run into one
// glow, and so do an echo's trails.
const fillsIn = (first, own) => first === 'doily' || own.includes('echo');

// The filters to lay over the look `look` (its settings, of which only `filter` and `filter2`
// are read), in the order they are put on: one, or now and then two. None is one the look has
// already. `last` is what was laid over the look before, whose first is not dealt again.
// With `single` there is never a second, for a picture that shares the screen with others.
export function deal(look, { random = Math.random, last = [], single = false } = {}) {
  const own = [look.filter, look.filter2];
  const first = pick(FIRST.filter((name) => name !== last[0] && !own.includes(name)), random);
  if (single || random() >= SECOND) return [first];
  const again = random() < FOLDED_AGAIN && !own.some((name) => FOLDS.includes(name));
  const over = again
    ? AGAIN.filter((name) => name !== first)
    : LIGHTER.filter((name) => !own.includes(name) && !(name === 'glowup' && fillsIn(first, own)));
  return [first, pick(over, random)];
}
