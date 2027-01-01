// What the parts of the `duke` look agree on: how large things are and where they stand. The orb
// hangs at the origin over a dark pool, and the pipes stand in the pool in rings about it, rank
// behind rank. +z is towards the eye.

// The height of the water.
export const POOL = -2.9;
// The ranks, from the innermost out: how far out each stands, how many pipes it has and how fat they
// are, how high their mouths are with nothing to hear, and how far the music lifts them. The
// innermost plays what is heard now, and each of the others what the one before it played a moment ago.
export const RANKS = [
  { out: 4.25, count: 60, fat: 0.135, low: -2.35, rise: 1.75 },
  { out: 5.5, count: 68, fat: 0.165, low: -1.75, rise: 2 },
  { out: 7, count: 76, fat: 0.2, low: -0.85, rise: 2.3 },
  { out: 8.8, count: 80, fat: 0.25, low: 0.4, rise: 2.6 },
  { out: 11, count: 84, fat: 0.31, low: 2.1, rise: 3 },
  { out: 13.6, count: 88, fat: 0.39, low: 4.4, rise: 3.4 },
];
export const PIPES = RANKS.reduce((sum, { count }) => sum + count, 0);
// How many stretches of the spectrum the pipes are tuned to. The lowest stand straight behind the
// orb and straight before it, and the highest to its left and right.
export const TUNED = 16;
// How far a pipe goes down from its mouth, and how deep its mouth is.
export const LONG = 12;
export const MOUTH = 0.5;

// Where every pipe stands: its rank, `x` and `z`, and `tuned`, which stretch it plays, from 0 to
// TUNED - 1 and between two of them for most.
export function pipesAt() {
  return RANKS.flatMap(({ out, count }, rank) => Array.from({ length: count }, (_, i) => {
    // Every other rank stands in the gaps of the one before it.
    const a = ((i + (rank % 2 ? 0.5 : 0)) / count) * Math.PI * 2;
    const [x, z] = [Math.sin(a) * out, -Math.cos(a) * out];
    const round = Math.abs(((a / Math.PI + 0.5) % 1) - 0.5) * 2;
    return { rank, x, z, tuned: round * (TUNED - 1) };
  }));
}
