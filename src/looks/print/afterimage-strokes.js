// The great strokes of the `afterimage` look, and how each is laid out to be drawn. A stroke
// is given from its head, where the brush is, back to where it was set down: x, y and half its
// width, in heights. Plain arithmetic.
import { evenly } from './runs.js';

const ring = (x, y, r, from, to, wide, thin) => Array.from({ length: 13 }, (_, i) => {
  const a = from + ((to - from) * i) / 12;
  return [x + Math.cos(a) * r, y + Math.sin(a) * r, wide + (thin - wide) * (i / 12)];
});
export const STROKES = [
  { name: 'HOOK', title: [-0.735, -0.4], path: [[0.3, -0.19, 0.225], [0.1, -0.16, 0.23], [-0.14, -0.125, 0.21], [-0.38, -0.07, 0.17], [-0.565, 0.065, 0.13], [-0.52, 0.25, 0.112], [-0.27, 0.36, 0.1], [0.1, 0.385, 0.09], [0.5, 0.35, 0.078], [0.95, 0.27, 0.06]] },
  { name: 'SLASH', title: [0.735, -0.4], path: [[0.2, 0.12, 0.2], [-0.05, 0.0, 0.235], [-0.36, -0.14, 0.22], [-0.68, -0.29, 0.17], [-1.1, -0.5, 0.11]] },
  { name: 'CIRCLE', title: [-0.735, -0.4], path: ring(0.18, -0.01, 0.285, -2.55, 2.45, 0.155, 0.07) },
  { name: 'DOUBLE BACK', title: [-0.735, -0.4], path: [[0.31, -0.24, 0.165], [0.09, -0.265, 0.175], [-0.15, -0.22, 0.155], [-0.3, -0.1, 0.125], [-0.2, 0.03, 0.12], [0.08, 0.07, 0.13], [0.4, 0.11, 0.12], [0.52, 0.24, 0.1], [0.38, 0.36, 0.095], [0.05, 0.4, 0.09], [-0.3, 0.38, 0.08], [-0.95, 0.3, 0.06]] },
  { name: 'STRIKE', title: [-0.735, -0.4], path: [[0.3, -0.2, 0.165], [0.12, -0.13, 0.17], [-0.1, -0.05, 0.155], [-0.33, 0.03, 0.115], [-0.42, 0.1, 0.095], [-0.33, 0.16, 0.095], [-0.05, 0.17, 0.115], [0.24, 0.19, 0.105], [0.33, 0.26, 0.085], [0.22, 0.32, 0.085], [-0.1, 0.38, 0.1], [-0.45, 0.46, 0.1], [-0.95, 0.6, 0.085]] },
  { name: 'SWEEP', title: [0.735, -0.4], path: [[0.16, 0.03, 0.31], [-0.1, 0.06, 0.32], [-0.4, 0.045, 0.29], [-0.75, -0.03, 0.23], [-1.15, -0.16, 0.16]] },
];

// How many pieces a stroke is cut into, and how far past its true edge it is laid, so that
// hairs can stand out from it.
export const PIECES = 220;
// And how many pieces more it has past its head, where the hairs fly.
export const AHEAD = 14;
const BEYOND = 1.12;
// How much wider the hairs are splayed at the end of their flight.
const SPLAYED = 1.45;
// How many times each point of the line is averaged with its neighbours.
const ROUNDED = 40;

// Lays a stroke out. `flies` is how far past its head the ribbon goes on. Gives the ribbon
// (`spots`: x, y, 0 for each corner; `lies`: across, how far back along it in heights, the
// same as a share of its length, half its width) and the frame its head stands in.
export function layStroke({ path }, flies) {
  let line = evenly(path, PIECES);
  // Rounds off what corners the placed points leave, or a tight bend shows its pieces.
  for (let i = 0; i < ROUNDED; i++) line = line.map((p, k) => (k && k < PIECES ? p.map((v, j) => (line[k - 1][j] + v * 2 + line[k + 1][j]) / 4) : p));
  const spots = new Float32Array((PIECES + 1 + AHEAD) * 2 * 3);
  const lies = new Float32Array((PIECES + 1 + AHEAD) * 2 * 4);
  const ways = line.map((_, i) => {
    const [a, b] = [line[Math.max(0, i - 2)], line[Math.min(PIECES, i + 2)]];
    const l = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1;
    return [(a[0] - b[0]) / l, (a[1] - b[1]) / l];
  });
  // How far to either side a bend leaves room for: a brush wider than the bend it goes round
  // turns on its inner edge and does not fold over it.
  const room = line.map((_, i) => {
    const [a, b] = [Math.max(0, i - 4), Math.min(PIECES, i + 4)];
    const turn = Math.asin(Math.max(-1, Math.min(1, ways[b][0] * ways[a][1] - ways[b][1] * ways[a][0])));
    const run = Math.hypot(line[a][0] - line[b][0], line[a][1] - line[b][1]);
    const radius = (run / Math.max(Math.abs(turn), 1e-4)) * 0.86;
    return turn > 0 ? [1e3, radius] : [radius, 1e3];
  });
  const long = line.reduce((sum, p, i) => sum + (i ? Math.hypot(p[0] - line[i - 1][0], p[1] - line[i - 1][1]) : 0), 0);
  let n = 0;
  const lay = (p, way, sides, back) => {
    const over = [-way[1], way[0]];
    [-1, 1].forEach((side, k) => {
      const far = Math.min(p[2] * BEYOND, sides[k]) * side;
      spots.set([p[0] + over[0] * far, p[1] + over[1] * far, 0], n * 3);
      // A corner that is drawn in stands on the hair it cuts at, so the rest keep their places.
      lies.set([far / p[2], back, back / long, p[2]], n * 4);
      n++;
    });
  };
  const [head, way] = [line[0], ways[0]];
  for (let i = AHEAD; i > 0; i--) {
    const far = (i / AHEAD) * flies;
    lay([head[0] + way[0] * far, head[1] + way[1] * far, head[2] * (1 + (SPLAYED - 1) * (i / AHEAD) ** 2)], way, [1e3, 1e3], -far);
  }
  // The least room near by is what counts, so that the edge does not jump about in a bend.
  const smooth = room.map((_, i) => [0, 1].map((k) => Math.min(...room.slice(Math.max(0, i - 3), i + 4).map((each) => each[k]))));
  let gone = 0;
  line.forEach((p, i) => {
    if (i) gone += Math.hypot(p[0] - line[i - 1][0], p[1] - line[i - 1][1]);
    lay(p, ways[i], smooth[i], gone);
  });
  const over = [-way[1], way[0]];
  return {
    spots, lies, long, line, ways, wide: head[2], turn: Math.atan2(way[1], way[0]),
    // The middle of what a narrow screen shows: the head, a little way back along it.
    focus: [head[0] - way[0] * 0.1, head[1] * 0.4],
    // A place at the head: `u` on past it, `w` across, bass side first.
    onHead: ([u, w]) => [head[0] + way[0] * u + over[0] * w, head[1] + way[1] * u + over[1] * w],
  };
}
