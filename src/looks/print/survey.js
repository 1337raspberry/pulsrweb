// The lie of the land in `contour`: a word too large for the page, and for every point of the
// page how far it is from the letters and at which band of theirs. Plain arithmetic, without
// three.js.
import { outlinesOf } from './lettering.js';

// The letters' weight and the room between them, in cap heights: rings have to fit in there.
const WEIGHT = 0.27;
const TRACK = 0.38;
// Rows of the field to a page's height, and how far it goes past the page on every side, in
// heights, for shadows that are read from off it.
export const GRID = 220;
export const PAST = 0.06;

// Lays `word` out with capitals `tall` heights high, so that the point `at` of its length (0 to
// 1) is in the page's middle. Gives its letters: { character, x, y (their middle), contours }.
export function layWord(word, tall, at) {
  const set = outlinesOf(word, { face: 'wide', weight: WEIGHT, track: TRACK });
  const all = set.flatMap(({ contours }) => contours.flat()).map(([x]) => x);
  const [from, to] = [Math.min(...all), Math.max(...all)];
  const middle = from + (to - from) * at;
  return set.map(({ character, contours }) => {
    const placed = contours.map((points) => points.map(([x, y]) => [(x - middle) * tall, (y - 0.5) * tall]));
    const xs = placed.flat().map(([x]) => x);
    return { character, x: (Math.min(...xs) + Math.max(...xs)) / 2, y: 0, contours: placed };
  });
}

// A field for a page `aspect` wide: four numbers a point, for the letters at even places and
// those at odd ones by themselves: how far off the nearest of them is, in heights (below 0
// inside it), and the band there, 0 at the letter's foot and up both its sides to 1 at its
// crown. Neighbours are kept apart so that each has rings of its own.
//
//   work(rows)   works out so many more rows of it; true once it is all there
//   at(x, y, k)  number `k` of the four at a point of the page, smooth between
export function createField(letters, aspect) {
  const [wide, high] = [aspect + PAST * 2, 1 + PAST * 2];
  const h = Math.round(GRID * high);
  const w = Math.round(GRID * wide);
  const data = new Float32Array(w * h * 4);
  const halves = [0, 1].map((odd) => letters.filter((_, i) => i % 2 === odd).map((each) => ({
    ...each,
    edges: Float64Array.from(each.contours.flatMap((points) => points.flatMap(([x, y], i) => [x, y, ...points[(i + 1) % points.length]]))),
  })));
  let done = 0;

  function point(px, py, half, o) {
    let best = Infinity;
    let whose = null;
    let inside = false;
    for (const each of half) {
      const { edges } = each;
      let within = false;
      let near = Infinity;
      for (let i = 0; i < edges.length; i += 4) {
        const [ax, ay, bx, by] = [edges[i], edges[i + 1], edges[i + 2], edges[i + 3]];
        const dx = bx - ax;
        const dy = by - ay;
        const t = Math.min(1, Math.max(0, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
        const ex = ax + dx * t - px;
        const ey = ay + dy * t - py;
        const far = ex * ex + ey * ey;
        if (far < near) near = far;
        if (ay > py !== by > py && px < ax + ((py - ay) / dy) * dx) within = !within;
      }
      if (near < best) [best, whose, inside] = [near, each, within];
    }
    // No letter here at all: far off, and as quiet as the band there.
    data[o] = whose ? Math.sqrt(best) * (inside ? -1 : 1) : 9;
    data[o + 1] = whose ? Math.atan2(Math.abs(px - whose.x), whose.y - py) / Math.PI : 0;
  }

  return {
    w, h, wide, high, data,
    work(rows = h) {
      for (const end = Math.min(h, done + rows); done < end; done++) {
        for (let i = 0; i < w; i++) {
          const [px, py] = [((i + 0.5) / w - 0.5) * wide, ((done + 0.5) / h - 0.5) * high];
          const o = (done * w + i) * 4;
          point(px, py, halves[0], o);
          point(px, py, halves[1], o + 2);
        }
      }
      return done >= h;
    },
    at(x, y, k) {
      const u = Math.min(w - 1.001, Math.max(0, (x / wide + 0.5) * w - 0.5));
      const v = Math.min(h - 1.001, Math.max(0, (y / high + 0.5) * h - 0.5));
      const [i, j] = [Math.floor(u), Math.floor(v)];
      const read = (a, b) => data[((j + b) * w + i + a) * 4 + k];
      const [s, t] = [u - i, v - j];
      return (read(0, 0) * (1 - s) + read(1, 0) * s) * (1 - t) + (read(0, 1) * (1 - s) + read(1, 1) * s) * t;
    },
  };
}

// Where the ground `off` heights from letter number `n` is, going out from its middle at `band`
// on its right side (1) or its left (-1): [x, y], or null if that is nowhere near the page.
export function placeOf(field, letters, n, band, side, off) {
  const { x, y } = letters[n];
  const [dx, dy] = [Math.sin(band * Math.PI) * side, -Math.cos(band * Math.PI)];
  const STEP = 0.02;
  // From outside inwards, so that a letter's own counters are not met first; and from no further
  // than half way to the next letter that shares its numbers.
  const others = letters.filter((_, i) => i !== n && i % 2 === n % 2).map((each) => Math.abs(each.x - x) / 2);
  let outer = null;
  for (let t = Math.min(1.3, ...others); t > 0; t -= STEP) {
    const here = field.at(x + dx * t, y + dy * t, (n % 2) * 2);
    if (here <= off) {
      if (outer === null) return null;
      const share = (off - here) / Math.max(outer - here, 1e-4);
      const at = [x + dx * (t + STEP * share), y + dy * (t + STEP * share)];
      return Math.abs(at[0]) < field.wide / 2 - PAST && Math.abs(at[1]) < field.high / 2 - PAST ? at : null;
    }
    outer = here;
  }
  return null;
}
