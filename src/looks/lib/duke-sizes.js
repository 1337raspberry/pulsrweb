// What the parts of the reactor chamber agree on: how large things are and where they stand.
// The blob hangs at the origin. Two machines face each other across it, one below and one
// above, the upper the lower turned over about the z axis, and +z is towards the eye.

// How far from the blob's middle the mouth of each machine's dish is.
export const MOUTH = 3.25;
// The domes in a dish: how many stand round the one in the middle, how far out, and the radii of
// the middle one and of the rest.
export const DOMES = { round: 8, out: 0.585, middle: 0.35, rest: 0.214, floor: -0.3 };
// The arms: how many run out of each machine, evenly round it, how far behind the mouth and how
// far out their elbows are, and which of them, towards the eye, is left out, so that the blob is seen.
export const ARMS = { count: 5, down: 1.02, elbow: 6, open: 2 };
// Which way arm `i` runs: `[x, z]`, of length 1. The first two stand either side of straight
// behind the blob.
export function armWay(i) {
  const a = ((i + 0.5) / ARMS.count) * Math.PI * 2;
  return [Math.sin(a), -Math.cos(a)];
}
// The caged pins round each dish: how many, how far out their ring is and how far behind the
// mouth, where each cage's middle is, and half the length of the pin through it, which points at
// the blob.
export const CAGES = { count: 8, ring: 2.02, ringDown: 0.62, out: 1.86, down: 0.02, pin: 0.28, size: 0.175 };

// The middle of cage `i` of the lower machine (0 to 7) or the upper (8 to 15), and the end of its
// pin nearest the blob. Both are written into arrays of three.
export function cageAt(i, middle = [0, 0, 0], tip = [0, 0, 0]) {
  const up = i >= CAGES.count;
  const a = (((i % CAGES.count) + 0.5) / CAGES.count) * Math.PI * 2;
  middle[0] = Math.sin(a) * CAGES.out * (up ? -1 : 1);
  middle[1] = -(MOUTH + CAGES.down) * (up ? -1 : 1);
  middle[2] = Math.cos(a) * CAGES.out;
  const far = Math.hypot(...middle);
  for (let k = 0; k < 3; k++) tip[k] = middle[k] * (1 - CAGES.pin / far);
  return { middle, tip };
}
// The top of dome `i`: 0 to 8 are the lower dish's, the middle one first, and 9 to 17 the upper's.
export function domeAt(i, top = [0, 0, 0]) {
  const each = DOMES.round + 1;
  const up = i >= each;
  const k = i % each;
  const a = ((k - 0.5) / DOMES.round) * Math.PI * 2;
  const out = k ? DOMES.out : 0;
  top[0] = Math.sin(a) * out * (up ? -1 : 1);
  top[1] = -(MOUTH - DOMES.floor - (k ? DOMES.rest : DOMES.middle)) * (up ? -1 : 1);
  top[2] = Math.cos(a) * out;
  return top;
}
