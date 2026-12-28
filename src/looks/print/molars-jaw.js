// The jaw of the `molars` look in plain numbers: where the gums are, how far the teeth come
// together, and how the tongue moves. The shader works the gums and the
// teeth out by the same rules, so the two must agree.
//
// The mouth has a measure of its own: 1 is the picture's height before the crop, the origin
// the middle of the mouth and y up.
export const TEETH = 13;
// Half the open mouth's height, and how square its corners are.
export const HIGH = 0.4;
export const SQUARE = 4.4;
export const ROUND = 0.4;
// How far a tooth stands out of the gum at rest, and how the upper and the lower share the gap
// at the loudest: together they close it.
export const REST = 0.095;
export const UPPER = 1.06;
export const LOWER = 0.94;
// How much more a loud band stands out than a quiet one.
export const GREED = 1.2;
// How much wider a drop opens the mouth.
export const YAWN = 0.22;

// How far the gum is from the middle line at `x`, -1 to 1 across the mouth.
export const rimAt = (x, open = 1) => Math.max(1 - Math.abs(x) ** SQUARE, 0) ** ROUND * HIGH * open;
export const middleOf = (n) => ((n + 0.5) * 2) / TEETH - 1;
// How long tooth `n` is, for a level of 0 to 1.
export function reachOf(n, level, upper, open = 1) {
  const gap = rimAt(middleOf(n), open);
  const least = Math.min(REST, gap * 0.5);
  return least + (gap * (upper ? UPPER : LOWER) - least) * Math.min(level, 1) ** GREED;
}

// The tongue, `t` seconds after a drop: how far it is out (1 is all the way), and how far its
// tip is thrown to the side. It unrolls with a bounce, wags, and is drawn in again.
const STAYS = 1.15;
const GONE = 1.5;
export function tongueAt(t) {
  if (t <= 0 || t >= GONE) return { out: 0, wag: 0 };
  const out = 1 - Math.exp(-8 * t) * Math.cos(13 * t);
  const back = Math.min(Math.max((t - STAYS) / (GONE - STAYS), 0), 1);
  return { out: out * (1 - back * back), wag: Math.sin(t * 15) * Math.min(t * 4, 1) * Math.exp(-1.1 * t) };
}
