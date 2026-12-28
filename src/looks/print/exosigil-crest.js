// The barbs of the `exosigil` shape's crest, as plain numbers: where each lies, how much of it is
// out at a level, and the points it is measured by. No three.js here.
//
// Only the right half is given; the left is its mirror. The barbs are in order round the crest
// from its foot to its crown, one to a stretch of the spectrum, bass first. `from`, `bend` and
// `to` are in heights of the picture from the crest's middle: where one leaves it, which way it
// bends, and where it ends at its loudest. One that is `on` another grows out of that one, so far
// along it, and its `bend` and `to` are from there. `thick` is half its width at its widest, and
// `least` how much of it there is in silence.
export const BARBS = [
  { from: [0, -0.03], bend: [0.075, -0.25], to: [0, -0.49], thick: 0.036, least: 0.56 },
  { from: [0.01, -0.06], bend: [0.21, -0.12], to: [0.15, -0.41], thick: 0.034, least: 0.5 },
  { on: 1, at: 0.42, bend: [0.09, -0.03], to: [0.13, -0.16], thick: 0.015, least: 0.45 },
  { from: [0.01, -0.03], bend: [0.29, -0.06], to: [0.44, -0.33], thick: 0.034, least: 0.46 },
  { on: 3, at: 0.5, bend: [0.11, 0.0], to: [0.21, -0.1], thick: 0.016, least: 0.4 },
  { from: [0.01, 0.0], bend: [0.38, 0.0], to: [0.64, -0.14], thick: 0.034, least: 0.46 },
  { on: 7, at: 0.62, bend: [0.1, -0.05], to: [0.22, -0.03], thick: 0.015, least: 0.35 },
  { from: [0, 0.045], bend: [0.4, -0.02], to: [0.7, 0.3], thick: 0.046, least: 0.48 },
  { on: 7, at: 0.42, bend: [0.03, 0.08], to: [0.14, 0.15], thick: 0.017, least: 0.4 },
  { from: [0.01, 0.09], bend: [0.31, 0.08], to: [0.36, 0.42], thick: 0.035, least: 0.46 },
  { on: 9, at: 0.4, bend: [-0.03, 0.08], to: [0.04, 0.16], thick: 0.014, least: 0.4 },
  { from: [0.005, 0.13], bend: [0.22, 0.2], to: [0.08, 0.47], thick: 0.03, least: 0.5 },
  { from: [0, 0.15], bend: [0.035, 0.27], to: [0, 0.4], thick: 0.02, least: 0.55 },
];
// How many points a barb is measured by.
export const POINTS = 11;

const along = (from, bend, to, s) => from.map((v, k) => v * (1 - s) ** 2 + bend[k] * 2 * s * (1 - s) + to[k] * s * s);

// How thick a barb is `t` of the way along what is out of it: fattest a little way from its
// root, hollow towards its point, as a thorn is.
export const thickAt = (t) => (1 - t) * (0.45 + 0.55 * (1 - t)) * (0.75 + 0.35 * Math.min(1, t * 3.5)) * 1.12;

// Lays the points of every barb into `out`, four numbers to a point (x, y, half the width, its
// barb's level), for `levels` from 0 to 1 or a little more, and `peak` times as far out.
export function layOut(levels, out, peak = 1) {
  const curves = [];
  // The ones that others grow on are first.
  for (const grown of [false, true]) BARBS.forEach((barb, i) => {
    if (Boolean(barb.on) !== grown) return;
    const root = grown ? along(...curves[barb.on].ways, barb.at * curves[barb.on].out) : barb.from;
    const place = (v) => (grown ? [root[0] + v[0], root[1] + v[1]] : v);
    const share = barb.least + (1 - barb.least) * Math.min(levels[i], 1.1) * peak;
    curves[i] = { ways: [root, place(barb.bend), place(barb.to)], out: share };
    for (let k = 0; k < POINTS; k++) {
      const t = k / (POINTS - 1);
      const [x, y] = along(...curves[i].ways, t * share);
      out.set([x, y, barb.thick * thickAt(t), levels[i]], (i * POINTS + k) * 4);
    }
  });
  return out;
}
