// Where things with no weight drift about on a strip of water: each round and round a
// long, flat course of its own, side by side along the strip, so that none meets another.
// Plain arithmetic, the same at any frame rate.

// How much of the strip's half-width the courses take up.
export const SPAN = 0.8;
// The seconds each thing takes to go round its course, where each starts on it, as an
// angle, and which way round it goes.
const ROUNDS = [120, 97, 133];
const STARTS = [0.4, 2.9, 4.6];
const WAYS = [1, -1, 1];
// The clear water kept between one course and the next, in world units.
const BETWEEN = 2.2;
// How much of the strip's depth a course takes up.
const REACH = 0.9;
// Where the strip is shallower than this from back to front, in world units, a thing
// still turns about as if its course were this deep, so it never spins on the spot.
const TURNING = 0.6;
// The seconds either side of a moment its heading is measured over.
const GLANCE = 0.5;

// Where thing `i` of `count` is on the strip `clock` seconds in, without its heading.
// `count` need not be whole: between one number and the next the courses slide over.
function placed(i, count, clock, { half, backAt, frontAt }) {
  const reach = half * SPAN;
  const crowd = Math.max(count, 1);
  const wide = Math.max((2 * reach - (crowd - 1) * BETWEEN) / crowd, 0);
  const middle = -reach + wide / 2 + i * (wide + BETWEEN);
  const n = i % ROUNDS.length;
  const angle = WAYS[n] * (clock / ROUNDS[n]) * Math.PI * 2 + STARTS[n];
  const x = middle + (wide / 2) * Math.sin(angle);
  const back = backAt(x);
  const front = frontAt(x);
  const berth = 0.5 + 0.5 * REACH * Math.cos(angle);
  const z = front > back ? back + (front - back) * berth : (back + front) / 2;
  // How fast it would be going along z round a course deep enough to turn about on,
  // beyond what it does on the strip as it is.
  const short = Math.max(TURNING - Math.max(front - back, 0), 0);
  const turning = -0.5 * REACH * short * Math.sin(angle) * WAYS[n] * ((Math.PI * 2) / ROUNDS[n]);
  return { x, z, turning };
}

// Where thing `i` of `count` is `clock` seconds in, on a strip that reaches `half` world
// units to each side of x = 0 and lies between `backAt(x)` and `frontAt(x)` along z: its
// `x` and `z`, and its `yaw`, the angle about the upright that something facing +z is
// turned by to face the way it is going.
export function adrift(i, count, clock, strip) {
  const { x, z } = placed(i, count, clock, strip);
  const before = placed(i, count, clock - GLANCE, strip);
  const after = placed(i, count, clock + GLANCE, strip);
  const along = (after.x - before.x) / (2 * GLANCE);
  const away = (after.z - before.z) / (2 * GLANCE) + (before.turning + after.turning) / 2;
  return { x, z, yaw: Math.atan2(along, away) };
}
