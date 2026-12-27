// The label on the minidisc's lid, written on by hand in ballpoint: a real hand's letters,
// traced from paper as the way the pen went, and drawn as a ballpoint lays its ink, thin and
// dark, a little heavier in the bends, with the line starved here and there where the ball
// skips, most of all as it sets off.
import { randomFrom } from './random.js';

// The letters, each a list of strokes, each stroke the points the pen passed (x, then y down),
// in the units of the page they were traced from, where a small letter stands about 80 high.
// `foot` is the height its writing line is at.
const HAND = {
  // A word as it was written, its letters running into one another and climbing the page.
  absolute: { foot: 296, strokes: [
    [150, 234, 125, 231, 99, 262, 84, 299, 96, 312, 122, 290, 144, 250, 140, 284, 152, 305, 178, 310],
    [218, 108, 212, 160, 214, 215, 222, 265, 240, 298, 268, 298, 290, 268, 288, 232, 265, 218, 240, 235, 226, 262],
    [408, 152, 375, 170, 350, 198, 364, 214, 394, 222, 408, 246, 395, 278, 364, 291],
    [452, 188, 420, 215, 415, 255, 440, 282, 485, 275, 521, 240, 515, 200, 480, 182, 445, 190, 425, 208],
    [528, 72, 532, 130, 540, 185, 556, 219, 580, 232, 603, 220],
    [632, 175, 630, 215, 638, 250, 655, 262, 680, 235, 698, 196],
    [705, 85, 696, 130, 698, 190, 712, 250, 735, 300, 752, 322],
    [700, 238, 735, 216, 765, 214, 796, 195, 798, 173, 780, 175, 762, 205, 768, 240, 785, 258, 805, 252],
  ] },
  // Another, in capitals, and the three lines ruled under it for good measure.
  bangers: { foot: 352, strokes: [
    [958, 152, 962, 220, 955, 290, 965, 340, 1000, 364, 1050, 362, 1090, 335, 1100, 290, 1075, 268, 1030, 286],
    [962, 202, 990, 165, 1030, 148, 1058, 165, 1060, 215, 1044, 256, 1030, 288],
    [1100, 392, 1110, 340, 1130, 250, 1150, 195, 1168, 182, 1185, 215, 1191, 290, 1182, 350],
    [1152, 365, 1151, 312, 1185, 279, 1240, 266],
    [1246, 412, 1250, 340, 1255, 245, 1285, 300, 1330, 372, 1345, 300, 1366, 216],
    [1442, 220, 1400, 229, 1370, 290, 1365, 350, 1388, 400, 1411, 372, 1417, 343, 1450, 334, 1520, 325, 1615, 285],
    [1635, 176, 1590, 172, 1530, 200, 1500, 250, 1505, 320, 1520, 370, 1545, 396, 1570, 387, 1603, 368],
    [1640, 322, 1665, 260, 1702, 194],
    [1688, 222, 1735, 214, 1766, 240, 1748, 288, 1737, 320, 1760, 350, 1800, 360],
    [1862, 165, 1825, 180, 1815, 215, 1850, 270, 1895, 330, 1912, 375, 1890, 415, 1828, 430],
    [1028, 456, 1250, 462, 1500, 450, 1765, 436],
    [1118, 494, 1250, 496, 1400, 482, 1605, 456],
    [1175, 532, 1320, 538, 1480, 524, 1650, 496, 1838, 468],
  ] },
  d: { foot: 128, strokes: [[70, 58, 40, 56, 12, 82, 8, 114, 28, 129, 56, 108, 76, 62], [88, -42, 80, 20, 80, 92, 92, 126, 114, 122]] },
  o: { foot: 808, strokes: [[208, 722, 181, 745, 177, 785, 199, 808, 228, 796, 243, 760, 232, 728, 206, 722, 191, 732]] },
  n: { foot: 836, strokes: [[272, 746, 276, 790, 280, 822, 300, 772, 324, 740, 337, 762, 341, 802, 351, 842]] },
  t: { foot: 308, strokes: [[705, 85, 696, 130, 698, 190, 706, 250, 724, 296, 748, 308], [662, 190, 700, 184, 752, 172]] },
  // The one that starts `tape`, its bar run on over the next letter.
  T: { foot: 826, strokes: [[622, 612, 602, 680, 594, 760, 598, 812, 618, 842, 646, 836], [532, 718, 600, 728, 676, 720, 712, 708]] },
  A: { foot: 826, strokes: [[752, 710, 715, 706, 686, 735, 673, 785, 686, 818, 712, 811, 745, 772, 762, 720, 760, 770, 772, 810, 795, 828]] },
  p: { foot: 800, strokes: [[838, 742, 831, 800, 828, 860, 831, 912], [828, 778, 850, 731, 885, 712, 905, 731, 900, 764, 870, 785, 836, 782]] },
  e: { foot: 786, strokes: [[935, 722, 965, 710, 988, 681, 981, 655, 960, 659, 948, 690, 955, 740, 980, 778, 1018, 789]] },
  O: { foot: 860, strokes: [[1215, 772, 1185, 785, 1172, 820, 1190, 852, 1230, 862, 1258, 835, 1262, 795, 1240, 772, 1205, 771]] },
  v: { foot: 878, strokes: [[1310, 780, 1322, 835, 1342, 880, 1365, 840, 1390, 790, 1412, 752]] },
  E: { foot: 848, strokes: [[1408, 794, 1445, 775, 1465, 745, 1455, 720, 1430, 728, 1412, 765, 1415, 815, 1440, 848, 1485, 836]] },
  r: { foot: 832, strokes: [[1512, 772, 1522, 806, 1526, 834, 1540, 800, 1560, 778, 1590, 767, 1638, 774]] },
};
// What is written, a list of pieces of HAND to a word: where each line starts and its writing
// line is, as shares of the label's width and height, the height of a small letter as a share of
// the label's, and how far the line climbs, in radians.
const LINES = [
  { words: [['absolute'], ['bangers']], x: 0.07, y: 0.45, size: 0.11, lean: -0.016 },
  { words: [['d', 'o'], ['n', 'o', 't'], ['T', 'A', 'p', 'e'], ['O', 'v', 'E', 'r']], x: 0.075, y: 0.86, size: 0.096, lean: -0.01 },
];
const SMALL = 80;
// The gaps between letters and between words, in the letters' own units: `T`'s bar reaches over
// the letter after it by `OVER`.
const APART = 13;
const SPACE = 78;
const OVER = 62;
// How far a letter written again strays from the first, in the same units.
const STRAYS = 4;
// The pen: how wide its line is, in the same units, and the colour of its ink.
const NIB = 10.5;
const INK = [27, 26, 74];

// The points of a stroke joined by a smooth curve, about `step` apart.
function along(points, step) {
  const at = (i) => points[Math.min(Math.max(i, 0), points.length - 1)];
  const out = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const steps = Math.max(Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / step), 1);
    for (let k = 0; k < steps; k++) {
      const t = k / steps;
      out.push([0, 1].map((n) => 0.5 * (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t * t * t)));
    }
  }
  out.push(points.at(-1));
  return out;
}

// Writes the label on the 2D canvas `g`, `w` by `h` pixels.
export function writeLabel(g, w, h) {
  const random = randomFrom(74);
  // A slow wander between 0 and 1, for the pressure of the hand and the flow of the ink.
  const wander = (every) => {
    let [from, to, spent] = [random(), random(), 0];
    return (moved) => {
      spent += moved / every;
      while (spent >= 1) { from = to; to = random(); spent -= 1; }
      return from + (to - from) * spent * spent * (3 - 2 * spent);
    };
  };

  const draw = (points, scale) => {
    const step = 0.9;
    const path = along(points, step);
    const [press, flow] = [wander(45 * scale), wander(30 * scale)];
    const long = path.length * step;
    path.forEach(([x, y], i) => {
      const [before, after] = [path[Math.max(i - 3, 0)], path[Math.min(i + 3, path.length - 1)]];
      const way = Math.atan2(after[1] - before[1], after[0] - before[0]);
      const gone = i * step;
      // The pen lands and leaves lighter than it goes.
      const landed = Math.min(gone / (14 * scale), 1) * 0.3 + 0.7;
      const leaving = Math.min((long - gone) / (22 * scale), 1) * 0.45 + 0.55;
      const wide = NIB * scale * (0.82 + 0.36 * press(step)) * landed * leaving;
      const inked = flow(step);
      const lay = (off, across, alpha) => {
        g.fillStyle = `rgba(${INK.join()},${alpha})`;
        g.beginPath();
        g.ellipse(x - Math.sin(way) * off, y + Math.cos(way) * off, step * 1.3, across / 2, way, 0, Math.PI * 2);
        g.fill();
      };
      // The ball rolls the ink out to its two sides, so that where it runs short the middle of
      // the line pales: soonest where the stroke began, before the ball is wetted.
      const starved = Math.min(Math.max(1 - gone / (30 * scale), 0) * 0.6 + Math.max(0.3 - inked, 0) * 2.2, 0.8);
      lay(0, wide, (0.42 + 0.2 * inked) * (1 - starved));
      lay(-wide * 0.34, wide * 0.34, 0.42);
      lay(wide * 0.34, wide * 0.34, 0.42);
    });
  };

  for (const { words, x, y, size, lean } of LINES) {
    const scale = (size * h) / SMALL;
    const [c, s] = [Math.cos(lean), Math.sin(lean)];
    let pen = 0;
    const seen = new Set();
    for (const word of words) {
      for (const name of word) {
        const { foot, strokes } = HAND[name];
        const xs = strokes.flatMap((stroke) => stroke.filter((_, i) => i % 2 === 0));
        const [least, most] = [Math.min(...xs), Math.max(...xs)];
        const strays = seen.has(name) ? STRAYS : 0;
        seen.add(name);
        const stray = () => (random() - 0.5) * 2 * strays;
        const [tall, dropped] = [1 + stray() * 0.025, stray() * 1.2];
        for (const stroke of strokes) {
          const points = [];
          for (let i = 0; i < stroke.length; i += 2) {
            const u = (pen + stroke[i] - least + stray() * 0.6) * scale;
            const v = ((stroke[i + 1] - foot) * tall + dropped + stray() * 0.6) * scale;
            points.push([x * w + u * c - v * s, y * h + u * s + v * c]);
          }
          draw(points, scale);
        }
        pen += most - least + (name === 'T' ? -OVER : APART);
      }
      pen += SPACE - APART;
    }
  }
}
