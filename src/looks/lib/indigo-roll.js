// The roll of the `indigo` look: a cube that goes from cell to cell over the faces of a bigger one,
// tipping over its own leading edge each time. Plain arithmetic. Lengths are in cells, turns are
// quaternions as `[x, y, z, w]`.

// A shake that has been struck dies away with a swing in it: how fast it swings, in radians a
// second, and how fast it dies, in shares of itself a second.
const SHAKE = { swings: 19, dies: 6 };
// How much of a tip goes as the square of the time spent, the rest going as the cube.
const LIFTS = 0.55;

export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const negate = (a) => [0 - a[0], 0 - a[1], 0 - a[2]];
export const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const mix = (a, b, t) => a + (b - a) * t;
export const mixAt = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
export const smooth = (from, to, x) => {
  const t = clamp01((x - from) / (to - from));
  return t * t * (3 - 2 * t);
};

export const NO_TURN = [0, 0, 0, 1];
export const turnAbout = (axis, angle) => {
  const s = Math.sin(angle / 2);
  return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(angle / 2)];
};
// `b` and then `a`.
export const turnBoth = (a, b) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];

// How far over a cube is, 0 to 1 of a quarter turn, `v` of the way through its tip: slow to lift
// and quick to fall, and at its fastest as it lands.
export const tip = (v) => {
  const t = clamp01(v);
  return t * t * (LIFTS + (1 - LIFTS) * t);
};
// The same where it goes over an edge of the big cube, in quarter turns, 0 to 2: it balances on
// the edge between the one and the other.
export const tipOver = (v) => (v < 0.5 ? tip(v * 2) : 1 + tip(v * 2 - 1));
// The angle of a step in radians, `v` of the way through it.
export const angleOf = (v, over) => ((over ? tipOver : tip)(v) * Math.PI) / 2;

// Where a cube with sides of 1 is, `angle` over from resting at `p` on a face that looks along
// `n`, going along `d`: `at` its middle, `turn` how it is turned.
export function rolled(p, n, d, angle) {
  const s = Math.sin(angle);
  const c = Math.cos(angle);
  const along = 0.5 + 0.5 * (s - c);
  const up = 0.5 * (c + s);
  return { at: [0, 1, 2].map((i) => p[i] + d[i] * along + n[i] * up), turn: turnAbout(cross(n, d), angle) };
}

// How high the underside of a cube tipped `angle` over stands above a point of the cell it is
// leaving, `behind` it being how far back from the leading edge that point is.
export const underneath = (behind, angle) => (angle >= Math.PI / 2 ? Infinity : behind * Math.tan(angle));

// A dying shake: struck, it is down at once, and swings back.
export function createShake({ swings, dies } = SHAKE) {
  let since = Infinity;
  let size = 0;
  return {
    strike(by) {
      since = 0;
      size = by;
    },
    step(dt) {
      since += dt;
      return since < 3 ? size * Math.exp(-since * dies) * Math.cos(since * swings) : 0;
    },
    get since() { return since; },
  };
}
