// What the allotment's plots are filled with. Each filling is its own band's last seconds
// drawn one way, and gives how much of a pixel is printed (0 to 1) on the plot's ground.
//
// A filling is handed
//   at      where in the plot, in heights from its bottom left corner
//   size    the plot's width and height, in heights
//   band    the band's number, an int node
//   dot     one device pixel in heights
//   past(along, pitch, every)   the past laid out from 0 along `along`, a piece of it every
//           `pitch` heights and `every` rows of the ridge's: `level` the piece's level, `within`
//           how far through it the pixel is (0 its newest end), moving smoothly with the sound
import { abs, clamp, float, floor, fract, length, max, min, step, vec2 } from 'three/tsl';
import { LEVEL, SKYLINE, UPRIGHT } from './allotment-cut.js';

const SLANT = Math.SQRT1_2;

// How much of a pixel is inside, from the signed distance to an edge.
const inside = (d, dot) => clamp(float(0.5).sub(d.div(dot)), 0, 1);
// Distance to a box about the origin.
const box = (p, half) => {
  const q = abs(p).sub(half);
  return max(q.x, q.y);
};

// ---- the letters ----
//
// Each is a plate the size of its plot with slots cut in it, so it stretches with the plot
// while its corners stay at 45 degrees. PAD is the ground left round it, in heights.
const PAD = 0.016;
const stems = (size) => ({
  x: min(size.x.mul(UPRIGHT[0]), size.y.mul(UPRIGHT[1])),
  y: min(size.y.mul(LEVEL[0]), size.x.mul(LEVEL[1])),
});
const cornerOf = (size) => min(size.x, size.y).mul(0.16);

// L: its foot is the ground the band's past stands on, as a stepped skyline.
export function letterL({ at, size, dot, past }) {
  const stem = stems(size);
  const p = at.sub(size.mul(0.5));
  const cut = cornerOf(size);
  // Only the corner at the lower left is cut.
  const plate = max(box(p, size.mul(0.5).sub(PAD)), at.x.add(at.y).sub(cut.add(PAD * 2)).mul(-SLANT));
  const { level } = past(size.x.sub(PAD).sub(at.x), 0.012, 1);
  const land = stem.y.add(level.mul(size.y.sub(stem.y)).mul(SKYLINE));
  const slot = max(stem.x.add(PAD).sub(at.x), land.sub(at.y));
  return inside(max(plate, slot.negate()), dot);
}

// O: ring inside ring, the newest the outermost, each as thick as the band was loud.
export function letterO({ at, size, dot, past }) {
  const q = abs(at.sub(size.mul(0.5))).sub(size.mul(0.5).sub(PAD));
  // The corners' cuts come in more slowly than the sides, so that the inner rings keep them.
  const depth = max(max(q.x, q.y), q.x.add(q.y).add(cornerOf(size)).mul(0.62)).negate();
  const least = min(size.x, size.y).mul(0.5).sub(PAD);
  const rim = least.mul(0.3);
  // The very middle is left open, or there would be no letter.
  const heart = least.mul(0.7);
  const { level, within, pitch } = past(depth.sub(rim), 0.019, 2);
  const ring = inside(within.sub(level.mul(0.9)).mul(pitch), dot);
  return inside(depth.negate(), dot).mul(max(inside(depth.sub(rim), dot), ring.mul(inside(depth.sub(heart), dot))));
}

// U: cut through by level slits, wide where the band was quiet.
export function letterU({ at, size, dot, past }) {
  const stem = stems(size);
  const p = at.sub(size.mul(0.5));
  const cut = cornerOf(size);
  const plate = max(box(p, size.mul(0.5).sub(PAD)), abs(p.x).sub(size.x.mul(0.5).sub(PAD)).sub(at.y.sub(PAD)).add(cut).mul(SLANT));
  const slot = max(abs(p.x).sub(size.x.mul(0.5).sub(stem.x)), stem.y.sub(at.y));
  const { level, within, pitch } = past(size.y.sub(PAD).sub(at.y), 0.022, 2);
  const slats = inside(within.sub(level.mul(0.7).add(0.3)).mul(pitch), dot);
  return inside(max(plate, slot.negate()), dot).mul(slats);
}

// D: sliced across, and every slice pushed aside as far as the band was loud.
export function letterD({ at, size, dot, past }) {
  const stem = stems(size);
  const { level } = past(size.y.sub(PAD).sub(at.y), 0.026, 2);
  const push = level.mul(min(size.x.mul(0.3), 0.2));
  const q = vec2(at.x.sub(push), at.y);
  const wide = size.x.sub(min(size.x.mul(0.18), 0.12));
  const p = q.sub(vec2(wide.mul(0.5), size.y.mul(0.5)));
  const half = vec2(wide, size.y).mul(0.5).sub(PAD);
  const cut = cornerOf(size).mul(1.5);
  const right = p.x.sub(half.x).add(abs(p.y).sub(half.y)).add(cut).mul(SLANT);
  const plate = max(box(p, half), right);
  const hole = vec2(half.x.sub(stem.x.mul(0.9)), half.y.sub(stem.y));
  const counter = max(box(p, hole), p.x.sub(hole.x).add(abs(p.y).sub(hole.y)).add(cut.mul(0.6)).mul(SLANT));
  return inside(max(plate, counter.negate()), dot);
}

// ---- the rest ----

// A barcode running left, each bar as thick as the band was loud.
export function barcode({ at, size, dot, past }) {
  const { level, within, pitch } = past(size.x.sub(at.x), 0.019, 1);
  return inside(within.sub(level.mul(0.97)).mul(pitch), dot);
}

// A stepped chart, the newest step at the right.
export function chart({ at, size, dot, past }) {
  const { level } = past(size.x.sub(at.x), 0.0125, 1);
  return inside(at.y.sub(level.mul(size.y).mul(0.93)), dot);
}

// A dot screen, its dots swelling to touch.
export function dots({ at, size, dot, past }) {
  const pitch = 0.032;
  const { level, within } = past(size.x.sub(at.x), pitch, 2);
  const spot = vec2(within.sub(0.5), fract(at.y.div(pitch)).sub(0.5));
  return inside(length(spot).sub(level.mul(0.6).add(0.05)).mul(pitch), dot);
}

// Hazard tape, its stripes running down to the left.
export function tape({ at, size, dot, past }) {
  const { level, within, pitch } = past(size.x.sub(at.x).add(size.y.sub(at.y)).mul(SLANT), 0.03, 2);
  return inside(within.sub(level.mul(0.78).add(0.14)).mul(pitch), dot);
}

// Chamfered squares one inside another, the newest in the middle and the rest spreading out.
export function nest({ at, size, dot, past }) {
  const q = abs(at.sub(size.mul(0.5)));
  const out = max(max(q.x, q.y), q.x.add(q.y).mul(0.74));
  const { level, within, pitch } = past(out, 0.02, 2);
  return inside(within.sub(level.mul(0.9).add(0.06)).mul(pitch), dot);
}

// Plain ground, with the past as a low skyline along its foot.
export function rest({ at, size, dot, past }) {
  const { level } = past(size.x.sub(at.x), 0.0075, 1);
  return inside(at.y.sub(level.mul(0.055).add(0.004)), dot);
}

// A printed log: line under line, the newest at the top, each the level the band had then as a
// share of its loudest lately, in figures and as a rule. `figure(cell, n)` is the lettering.
export const logWith = (figure) => ({ at, size, dot, past }) => {
  const pitch = 0.026;
  const { level, within } = past(size.y.sub(at.y), pitch, 4);
  const down = within.mul(pitch);
  // Figures 0.013 high; three to a line, then the rule.
  const tall = 0.0135;
  const row = vec2(at.x.sub(0.012), float(0.0055).add(tall).sub(down).div(tall));
  const shown = clamp(level, 0, 0.999).mul(100);
  const wide = 0.0095;
  const tens = figure(vec2(row.x.div(wide), row.y), floor(shown.div(10)));
  const ones = figure(vec2(row.x.div(wide).sub(1), row.y), floor(shown).mod(10));
  const from = 0.042;
  const long = max(size.x.sub(from + 0.012), 0).mul(level);
  const rule = inside(max(max(float(from).sub(at.x), at.x.sub(long.add(from))), abs(down.sub(0.0055 + tall / 2)).sub(tall / 2)), dot);
  return max(max(tens, ones), rule);
};
