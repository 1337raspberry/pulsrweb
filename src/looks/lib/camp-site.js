// The lie of a camp on a very small round world: how the ridge's flat ground is wrapped round
// it, how the land rises and falls, and where everything stands. Plain arithmetic, so that it
// can be tested without a renderer.
//
// A place on it is told in two ways. Flat, as the ridge is laid out: `x` to the side and `z`
// towards the eye, both along the ground from its crown, and `y` up from the ground. And in
// the world, the ground's crown at 0, 0, 0. Down is towards the world's middle, everywhere.

// The ball's radius, in world units, and its middle.
export const RADIUS = 16;
export const CENTRE = [0, -RADIUS, 0];

// The way up at the flat place `x`, `z`.
export function upAt(x, z) {
  const [a, b] = [x / RADIUS, z / RADIUS];
  return [Math.sin(a), Math.cos(a) * Math.cos(b), Math.cos(a) * Math.sin(b)];
}

// The flat point `x`, `y`, `z` in the world, and back.
export function onWorld(x, y, z) {
  const up = upAt(x, z);
  return up.map((n, i) => n * (RADIUS + y) + CENTRE[i]);
}
export function offWorld([x, y, z]) {
  const far = Math.hypot(x, y + RADIUS, z);
  return [Math.asin(Math.min(Math.max(x / far, -1), 1)) * RADIUS, far - RADIUS, Math.atan2(z, y + RADIUS) * RADIUS];
}

// The ground's own directions at a flat place: `side` and `near` along it, `up` off it, and
// where in the world it is, `turn` radians turned about the way up and leaning `lean` more
// away from the crown than it would.
export function standAt(x, z, { turn = 0, lift = 0, lean = 0 } = {}) {
  const [a, b] = [x / RADIUS, z / RADIUS];
  let up = upAt(x, z);
  const at = onWorld(x, lift, z);
  if (lean) {
    const level = Math.hypot(up[0], up[2]) || 1;
    up = [up[0] + (lean * up[0]) / level, up[1], up[2] + (lean * up[2]) / level];
    const size = Math.hypot(...up);
    up = up.map((n) => n / size);
  }
  // To the side along the ground, square to up.
  let side = [Math.cos(a), -Math.sin(a) * Math.cos(b), -Math.sin(a) * Math.sin(b)];
  const off = side[0] * up[0] + side[1] * up[1] + side[2] * up[2];
  side = side.map((n, i) => n - up[i] * off);
  const size = Math.hypot(...side);
  side = side.map((n) => n / size);
  const near = [side[1] * up[2] - side[2] * up[1], side[2] * up[0] - side[0] * up[2], side[0] * up[1] - side[1] * up[0]];
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  return { at, up, side: side.map((n, i) => n * c - near[i] * s), near: near.map((n, i) => n * c + side[i] * s) };
}

const ease = (from, to, x) => {
  const t = Math.min(Math.max((x - from) / (to - from), 0), 1);
  return t * t * (3 - 2 * t);
};

// Where the fire is, flat, and how high over the ground its light comes from.
export const FIRE = { x: -0.7, z: 6.5, up: 0.58 };
// The land the ridge may rise from lies level, a little under the ridge's own sheet, and so
// does the ground the camp is pitched on; past them it swells and dips this much.
export const RIDGE_HALF = 11.5;
const UNDER = 0.05;
const SWELLS = 0.55;

// How high the ground stands at the flat place `x`, `z`.
export function groundAt(x, z) {
  const camp = 1 - ease(5.5, 8.5, Math.hypot(x - FIRE.x, (z - FIRE.z) * 1.15));
  const ridge = (1 - ease(RIDGE_HALF - 0.5, RIDGE_HALF + 2.5, Math.abs(x))) * (1 - ease(0.8, 2.4, z)) * ease(-46, -38, z);
  const level = Math.max(camp, ridge);
  const swell = Math.sin(x * 0.42 + 1.3) * Math.sin(z * 0.37 + 0.4) * 0.55 + Math.sin(x * 0.93 + z * 0.61) * 0.28 + Math.sin(z * 1.27 - x * 0.7 + 2) * 0.17;
  return (1 - level) * (swell * SWELLS + 0.12) - ridge * UNDER;
}

// ---- where things stand, all flat --------------------------------------------------------

// The pines: where, how tall, and which of the few grown.
export const PINES = [
  [-8.3, 2.0, 7.4], [-9.6, 0.2, 9.0], [-7.7, 0.1, 5.4], [-9.8, 3.6, 6.2], [-11.4, 1.4, 8.2], [-10.9, -2.0, 7.0], [-13.2, -0.6, 7.6], [-11.9, 4.6, 5.0], [-13.8, 3.0, 6.4],
  [8.5, 1.0, 5.6], [9.8, -0.4, 8.0], [10.6, 2.4, 6.2], [9.4, 3.6, 4.2], [12.0, 0.4, 7.2], [12.0, -3.0, 6.6], [14.2, -1.4, 7.4],
].map(([x, z, tall], n) => ({ x, z, tall, kind: n % 4, turn: n * 2.4 }));

export const TENT = { x: -4.9, z: 5.0, turn: 0.95 };
export const LOG = { x: 1.75, z: 7.25, turn: -0.62 };
export const SPYGLASS = { x: 3.7, z: 5.3, turn: -0.5 };

// The lanterns, on a cord slung from pole to pole round the back of the camp, bass at the left
// and treble at the right, one for each band. The poles stand where the cord is highest.
export const LANTERNS = 24;
const SPANS = 5;
const CORD = { x: 0.1, z: 5.6, wide: 7.1, deep: 3.5, from: Math.PI * 1.02, to: -Math.PI * 0.02, high: 2.35, sags: 0.62 };

// The cord, `along` it from 0 to 1: flat `x`, `z` and its height.
export function cordAt(along) {
  const turn = CORD.from + (CORD.to - CORD.from) * along;
  const span = along * SPANS;
  const part = span - Math.floor(span);
  return { x: CORD.x + Math.cos(turn) * CORD.wide, z: CORD.z - Math.sin(turn) * CORD.deep, y: CORD.high - CORD.sags * 4 * part * (1 - part) };
}
export const POLES = Array.from({ length: SPANS + 1 }, (_, n) => ({ ...cordAt(Math.min(n / SPANS, 1)), y: CORD.high }));
// Each lantern hangs this far under the cord.
export const HANGS = 0.3;
export const lanternAt = (n) => {
  const at = cordAt((n + 0.5) / LANTERNS);
  return { ...at, y: at.y - HANGS };
};
