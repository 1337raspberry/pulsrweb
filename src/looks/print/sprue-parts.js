// The parts of the kit in `sprue`: a walking machine that does not exist, seen from the front
// and taken to pieces. A part is drawn twice about its own middle, y down, in units of which
// the finished machine is a thousand high: as a height map, lighter standing higher, which the
// shader lights as moulded plastic (print/sprue-cast.js), and as what it wears once painted.
//
// A tone is a height, 0 to 1. What is cut with `hole` goes right through. A `handed` part is
// not the same mirrored, and a `laid` one lies on its side on the runner.
import { DECALS } from './decals.js';
import { letter } from './lettering.js';

const TAU = Math.PI * 2;
const mirrored = (points) => points.map(([x, y]) => [-x, y]);
// A box from its middle, its corners cut.
export const cham = (x, y, w, h, a = 0) => [[x - w / 2 + a, y - h / 2], [x + w / 2 - a, y - h / 2], [x + w / 2, y - h / 2 + a], [x + w / 2, y + h / 2 - a], [x + w / 2 - a, y + h / 2], [x - w / 2 + a, y + h / 2], [x - w / 2, y + h / 2 - a], [x - w / 2, y - h / 2 + a]];

// The same outline drawn in by `d` all round.
export function inset(points, d) {
  const n = points.length;
  const around = points.reduce((sum, [x, y], i) => sum + x * points[(i + 1) % n][1] - points[(i + 1) % n][0] * y, 0);
  const edges = points.map(([x, y], i) => {
    const [u, v] = points[(i + 1) % n];
    const long = Math.hypot(u - x, v - y) || 1;
    const [nx, ny] = [((y - v) / long) * Math.sign(around), ((u - x) / long) * Math.sign(around)];
    return [nx, ny, nx * x + ny * y + d];
  });
  return points.map((point, i) => {
    const [a, b, c] = edges[(i - 1 + n) % n];
    const [e, f, g] = edges[i];
    const cross = a * f - b * e;
    if (Math.abs(cross) < 1e-3) return [point[0] + a * d, point[1] + b * d];
    return [(c * f - b * g) / cross, (a * g - c * e) / cross];
  });
}

export function penOn(ctx) {
  const grey = (t) => `rgb(${Math.round(t * 255)},${Math.round(t * 255)},${Math.round(t * 255)})`;
  const toned = (tone) => (typeof tone === 'number' ? grey(tone) : tone);
  const trace = (points) => {
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  };
  // The greys across something round, low at the edges.
  const rounded = (gradient, top, low, from) => {
    for (let i = 0; i <= 12; i++) {
      const t = from + ((1 - from) * i) / 12;
      gradient.addColorStop(i / 12, grey(low + (top - low) * Math.sqrt(Math.max(0, 1 - t * t))));
    }
    return gradient;
  };
  const pen = {
    ctx,
    poly(points, tone) {
      ctx.fillStyle = toned(tone);
      trace(points);
      ctx.fill();
    },
    // A plate standing `high` with a bevel running down to `low` at its rim.
    plate(points, low, high, bevel = 4) {
      const steps = Math.max(2, Math.round(bevel));
      for (let i = 0; i <= steps; i++) pen.poly(i ? inset(points, (bevel * i) / steps) : points, low + ((high - low) * i) / steps);
    },
    box: (x, y, w, h, tone, cut = 0) => pen.poly(cham(x, y, w, h, cut), tone),
    disc(x, y, r, tone) {
      ctx.fillStyle = toned(tone);
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
    },
    line(points, width, tone) {
      ctx.strokeStyle = toned(tone);
      ctx.lineWidth = width;
      ctx.lineJoin = 'miter';
      trace(points);
      ctx.stroke();
    },
    // A round bar about a middle, lying along x or, `up`, standing along y.
    rod(x, y, w, h, top = 0.95, low = 0.25, up = false) {
      ctx.fillStyle = rounded(up ? ctx.createLinearGradient(x - w / 2, 0, x + w / 2, 0) : ctx.createLinearGradient(0, y - h / 2, 0, y + h / 2), top, low, -1);
      ctx.fillRect(x - w / 2, y - h / 2, w, h);
    },
    dome: (x, y, r, top, low) => pen.disc(x, y, r, rounded(ctx.createRadialGradient(x, y, 0, x, y, r), top, low, 0)),
    // Rings from the outside in: [radius, tone] each.
    rings: (x, y, list) => list.forEach(([r, tone]) => pen.disc(x, y, r, tone)),
    // Slats lying in a sunk box.
    slats(x, y, w, h, n, { up = false, deep = 0.2, high = 0.8, cut = 3 } = {}) {
      pen.box(x, y, w, h, deep, cut);
      for (let i = 0; i < n; i++) {
        const at = (i + 0.5) / n - 0.5;
        if (up) pen.box(x + at * (w - 4), y, ((w - 4) / n) * 0.55, h - 6, high);
        else pen.box(x, y + at * (h - 4), w - 6, ((h - 4) / n) * 0.55, high);
      }
    },
    // What `draw(tone)` covers in the tone it is handed is a lamp: the height stays as it was, and
    // the blue of it is taken away, which is how the shader knows.
    lamp(draw) {
      ctx.save();
      ctx.globalCompositeOperation = 'multiply';
      draw('#ff0');
      ctx.restore();
    },
    hole(draw) {
      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      draw();
      ctx.restore();
    },
    bolts(points, r = 3.4) {
      for (const [x, y] of points) {
        pen.disc(x, y, r * 1.5, 0.36);
        pen.disc(x, y, r, 0.86);
      }
    },
  };
  return pen;
}

// Outlines used by both of a part's drawings.
const CHEST = [[-85, -66], [-62, -100], [62, -100], [85, -66], [70, 30], [44, 100], [-44, 100], [-70, 30]];
const PEC = [[-73, -62], [-55, -90], [-7, -90], [-7, -34], [-62, -14]];
const SHOULDER = [[-85, -18], [-60, -72], [34, -80], [74, -58], [85, 20], [62, 50], [-30, 80], [-78, 50]];
const SHOULDER_TOP = [[-73, -14], [-52, -61], [31, -68], [62, -51], [66, -6], [-16, 2]];
const SHIN = [[-36, -120], [40, -120], [58, -84], [70, 30], [60, 98], [40, 120], [-44, 120], [-64, 96], [-70, 20], [-54, -74]];
const SHIN_FACE = [[-24, -108], [28, -108], [40, -46], [32, 92], [-26, 92], [-36, -46]];
const SHIELD = [[-58, -250], [58, -250], [100, -196], [100, 70], [42, 250], [-42, 250], [-100, 70], [-100, -196]];
const SHIELD_TOP = [[-50, -232], [50, -232], [84, -188], [84, -96], [-84, -96], [-84, -188]];
const SHIELD_FOOT = [[-84, 74], [84, 74], [36, 228], [-36, 228]];
const THIGH = [[-40, -85], [44, -85], [52, -30], [44, 68], [30, 85], [-34, 85], [-46, 60], [-52, -20]];
const KNEE = [[-30, -55], [30, -55], [48, -22], [36, 28], [0, 55], [-36, 28], [-48, -22]];
const FOOT = [[-56, -50], [56, -50], [85, 12], [85, 42], [62, 50], [-62, 50], [-85, 42], [-85, 12]];
const FOREARM = [[-30, -85], [34, -85], [52, -50], [48, 40], [30, 85], [-34, 85], [-52, 50], [-50, -56]];
const SKIRT = [[-38, -65], [44, -65], [46, 24], [28, 65], [-32, 65], [-46, 34]];

// `paint` is what the finished part has in its second colour, and `decals` what it wears: [the
// decal's name, x, y, width], y and x from its top left corner.
export const PARTS = {
  chest: {
    w: 170, h: 200, mould(p) {
      p.plate(CHEST, 0.25, 0.5, 6);
      for (const way of [PEC, mirrored(PEC)]) p.plate(way, 0.5, 0.86, 6);
      p.poly([[-40, -20], [40, -20], [48, 12], [32, 62], [-32, 62], [-48, 12]], 0.2);
      for (let i = 0; i < 3; i++) p.box(0, 72 + i * 9, 56 - i * 5, 4.5, 0.82);
      p.lamp((lit) => { for (let i = 0; i < 3; i++) p.box(0, 72 + i * 9, 56 - i * 5, 4.5, lit); });
      for (const s of [-1, 1]) {
        p.plate(cham(s * 58, 14, 18, 40, 4), 0.4, 0.72, 3);
        p.box(s * 46, -74, 18, 4, 0.5);
        p.bolts([[s * 63, -56], [s * 14, -82], [s * 14, -46]]);
      }
    },
    paint: [PEC], decals: [['kestrel', 14, -80, 36], ['cautionbar', 13, -40, 42], ['ringdot', -22, -84, 9], ['nostep', -26, -50, 18]],
  },
  flank: {
    w: 92, h: 150, handed: true, mould(p) {
      const shape = [[-46, -56], [-18, -75], [46, -62], [46, 58], [12, 75], [-34, 42]];
      p.plate(shape, 0.25, 0.62, 6);
      p.slats(4, -14, 62, 62, 5, { cut: 6 });
      p.lamp((lit) => p.box(4, -14, 56, 56, lit));
      p.plate([[-22, 32], [36, 32], [36, 52], [10, 64], [-16, 46]], 0.5, 0.84, 4);
      p.bolts([[-32, -50], [36, -52]]);
    },
    paint: [cham(4, -14, 56, 7), cham(4, -2.5, 56, 7), cham(4, 9, 56, 7)], decals: [['hotvent', -16, 35, 30]],
  },
  hatch: {
    w: 72, h: 66, clear: true, mould(p) {
      p.plate([[-28, -33], [28, -33], [36, -8], [24, 33], [-24, 33], [-36, -8]], 0.3, 0.8, 9);
      p.line([[-36, -8], [36, -8]], 2, 0.45);
      p.line([[0, -33], [0, 33]], 2, 0.45);
    },
    paint: [], decals: [],
  },
  collar: {
    w: 130, h: 44, mould(p) {
      p.plate([[-65, -2], [-48, -22], [48, -22], [65, -2], [40, 22], [-40, 22]], 0.3, 0.74, 5);
      p.box(0, -6, 60, 20, 0.25, 6);
      for (const s of [-1, 1]) p.bolts([[s * 46, -4]]);
    },
    paint: [], decals: [['hazard', -34, 9, 68]],
  },
  head: {
    w: 104, h: 96, mould(p) {
      p.plate([[-38, -32], [-20, -48], [20, -48], [38, -32], [52, 0], [44, 34], [22, 48], [-22, 48], [-44, 34], [-52, 0]], 0.25, 0.55, 5);
      p.plate([[-22, -44], [22, -44], [38, -14], [-38, -14]], 0.6, 0.9, 5);
      p.poly([[-40, -11], [40, -11], [33, 14], [-33, 14]], 0.12);
      p.plate([[-18, 15], [18, 15], [14, 44], [-14, 44]], 0.6, 0.96, 4);
      for (let i = 0; i < 3; i++) p.box((i - 1) * 8, 30, 3, 17, 0.4);
      for (const s of [-1, 1]) p.plate([[s * 47, 0], [s * 35, 18], [s * 24, 20], [s * 26, 42], [s * 42, 31]], 0.5, 0.78, 3);
    },
    paint: [[[-18, 15], [18, 15], [14, 44], [-14, 44]]], decals: [['trio', 14, -30, 14], ['tick', -28, -22, 14]],
  },
  visor: {
    w: 72, h: 24, clear: true, mould(p) {
      p.plate([[-36, -12], [36, -12], [29, 12], [7, 12], [0, 5], [-7, 12], [-29, 12]], 0.35, 0.9, 5);
    },
    paint: [], decals: [],
  },
  crest: {
    w: 24, h: 70, mould(p) {
      p.plate([[-4, -35], [4, -35], [12, 20], [7, 35], [-7, 35], [-12, 20]], 0.3, 0.95, 5);
      p.box(0, 14, 7, 14, 0.4, 2);
    },
    paint: [], decals: [],
  },
  ear: {
    w: 18, h: 120, mould(p) {
      p.rod(0, -18, 4, 84, 0.8, 0.3, true);
      p.plate(cham(0, 38, 18, 44, 5), 0.3, 0.85, 4);
    },
    paint: [cham(0, -56, 5, 8)], decals: [],
  },
  shoulder: {
    w: 170, h: 160, handed: true, mould(p) {
      p.plate(SHOULDER, 0.2, 0.52, 7);
      p.plate(SHOULDER_TOP, 0.52, 0.9, 7);
      p.plate([[-72, 0], [-18, 13], [68, 6], [52, 40], [-27, 66], [-66, 42]], 0.52, 0.74, 5);
      p.rings(-40, 30, [[16, 0.3], [12, 0.9], [8, 0.25]]);
      for (let i = 0; i < 4; i++) p.poly([[-6 + i * 13, 22], [1 + i * 13, 21], [-3 + i * 13, 46], [-10 + i * 13, 48]], 0.28);
      p.line([[-8, -64], [-12, 0]], 2, 0.62);
      p.bolts([[-48, -48], [50, -47], [56, -14]]);
    },
    paint: [[[-8, -65], [31, -68], [62, -51], [66, -6], [-12, 2]]], decals: [['kestrel', 6, -54, 34], ['highbass', -60, -36, 44], ['register', -30, -57, 11]],
  },
  arm: {
    w: 72, h: 116, handed: true, mould(p) {
      p.plate(cham(0, 0, 72, 116, 12), 0.2, 0.6, 5);
      p.box(0, -26, 56, 40, 0.8, 7);
      for (let i = 0; i < 4; i++) p.rod(0, 10 + i * 12, 60, 9, 0.8, 0.3);
    },
    paint: [], decals: [['jackpoint', -9, -36, 18]],
  },
  elbow: {
    w: 66, h: 66, mould(p) {
      p.rings(0, 0, [[33, 0.3], [30, 0.6], [22, 0.35]]);
      p.dome(0, 0, 18, 0.95, 0.5);
      p.box(0, 0, 16, 5, 0.4);
      for (let i = 0; i < 8; i++) p.disc(Math.cos((i * TAU) / 8) * 26, Math.sin((i * TAU) / 8) * 26, 2, 0.9);
    },
    paint: [], decals: [],
  },
  forearm: {
    w: 104, h: 170, handed: true, mould(p) {
      p.plate(FOREARM, 0.2, 0.52, 6);
      p.plate([[-22, -76], [26, -76], [38, -46], [34, 22], [-36, 22], [-38, -50]], 0.52, 0.88, 6);
      p.line([[-38, -18], [36, -18]], 2, 0.6);
      p.slats(-1, 50, 58, 40, 4, { cut: 5 });
      p.lamp((lit) => p.box(-1, 50, 52, 34, lit));
      p.bolts([[-24, -56], [24, -56]]);
    },
    paint: [[[-22, -76], [26, -76], [38, -46], [36, -20], [-37, -20], [-38, -50]]], decals: [['highbass', -28, -10, 56], ['arrowhead', -5, -70, 9]],
  },
  palm: {
    w: 74, h: 56, mould(p) {
      p.plate(cham(0, 0, 74, 56, 12), 0.25, 0.65, 5);
      p.plate(cham(0, -4, 44, 28, 6), 0.65, 0.92, 4);
      p.bolts([[-28, -14], [28, -14]], 2.6);
    },
    paint: [cham(0, -4, 40, 24, 5)], decals: [],
  },
  finger: {
    w: 20, h: 52, mould(p) {
      for (let i = 0; i < 3; i++) p.plate(cham(0, -17 + i * 17, 20 - i * 2, 15, 4), 0.35, 0.85, 4);
      p.box(0, 0, 9, 40, 0.75);
    },
    paint: [], decals: [],
  },
  waist: {
    w: 124, h: 84, mould(p) {
      p.plate([[-50, -42], [50, -42], [62, 10], [44, 42], [-44, 42], [-62, 10]], 0.2, 0.45, 5);
      for (let i = 0; i < 4; i++) p.rod(0, -28 + i * 17, 62, 14, 0.9, 0.3);
      for (const s of [-1, 1]) p.rod(s * 42, -2, 13, 66, 0.9, 0.3, true);
    },
    paint: [], decals: [],
  },
  crotch: {
    w: 58, h: 132, mould(p) {
      p.plate([[-29, -66], [29, -66], [29, -18], [14, 52], [0, 66], [-14, 52], [-29, -18]], 0.25, 0.7, 6);
      p.plate([[0, -44], [16, -26], [0, 14], [-16, -26]], 0.7, 0.98, 5);
      p.line([[-18, 26], [18, 26]], 2, 0.45);
    },
    paint: [[[0, -44], [16, -26], [0, 14], [-16, -26]]], decals: [],
  },
  skirt: {
    w: 92, h: 130, handed: true, mould(p) {
      p.plate(SKIRT, 0.2, 0.6, 6);
      p.plate([[-28, -54], [34, -54], [35, 0], [-34, 8]], 0.6, 0.88, 5);
      for (let i = 0; i < 3; i++) p.box(0, 22 + i * 11, 40 - i * 4, 5, 0.32);
      p.bolts([[-20, -44], [26, -44]]);
    },
    paint: [[[-34, -12], [35, -20], [35, 0], [-34, 8]]], decals: [['intake', -20, -36, 42], ['nostepmark', 25, 14, 9]],
  },
  sideskirt: {
    w: 74, h: 164, handed: true, mould(p) {
      p.plate([[-28, -82], [22, -82], [37, -56], [37, 44], [14, 82], [-26, 82], [-37, 58], [-37, -60]], 0.2, 0.62, 6);
      p.plate(cham(0, -32, 48, 66, 8), 0.62, 0.9, 5);
      p.slats(0, 38, 42, 44, 4, { cut: 5 });
      p.lamp((lit) => p.box(0, 38, 36, 38, lit));
    },
    paint: [cham(0, -56, 44, 14, 3)], decals: [['fuse', -17, -40, 34]],
  },
  thigh: {
    w: 104, h: 170, handed: true, mould(p) {
      p.plate(THIGH, 0.2, 0.56, 6);
      p.plate([[-30, -74], [34, -74], [40, -28], [36, 14], [-38, 14], [-41, -20]], 0.56, 0.86, 6);
      p.line([[-40, -30], [6, -30], [18, -42], [38, -42]], 2, 0.6);
      p.rod(-14, 48, 22, 46, 0.85, 0.35, true);
      p.rod(16, 48, 22, 46, 0.85, 0.35, true);
      p.bolts([[-26, -62], [26, -62]]);
    },
    paint: [], decals: [['caution', -28, -22, 46], ['quarter', -24, -54, 14], ['steps', 2, -56, 26]],
  },
  knee: {
    w: 96, h: 110, mould(p) {
      p.plate(KNEE, 0.25, 0.7, 7);
      p.plate([[0, -40], [22, -14], [0, 34], [-22, -14]], 0.7, 0.98, 6);
      p.bolts([[-32, -20], [32, -20]]);
    },
    paint: [KNEE.map(([x, y]) => [x * 0.86, y * 0.86])], decals: [['arrowhead', -6, -20, 12]],
  },
  shin: {
    w: 140, h: 240, handed: true, mould(p) {
      p.plate(SHIN, 0.18, 0.5, 7);
      p.plate(SHIN_FACE, 0.5, 0.92, 7);
      for (const s of [-1, 1]) {
        p.plate([[s * 44, -72], [s * 53, -62], [s * 62, 26], [s * 54, 88], [s * 42, 92], [s * 46, -30]], 0.5, 0.72, 3);
        for (let i = 0; i < 5; i++) p.box(s * 52, 26 + i * 11, 12, 5, 0.25);
      }
      p.line([[-34, -14], [34, -14]], 2.4, 0.62);
      p.slats(2, 68, 38, 34, 4, { cut: 5 });
      p.lamp((lit) => p.box(2, 68, 32, 28, lit));
      p.rings(2, -78, [[13, 0.5], [10, 0.95], [6, 0.35]]);
      p.bolts([[-20, 38], [24, 38]]);
    },
    paint: [[[-35.5, -48], [39.5, -48], [37, -16], [-34, -16]]], decals: [['shock', -24, -10, 22], ['paragraph', 0, 0, 30], ['cautionbar', -27, 22, 56], ['numberplate', -12, -42, 26]],
  },
  ankle: {
    w: 76, h: 54, mould(p) {
      for (const s of [-1, 1]) p.rod(s * 24, 0, 18, 54, 0.85, 0.3, true);
      p.rod(0, 0, 76, 24, 0.95, 0.3);
      p.rings(0, 0, [[15, 0.45], [11, 0.9], [5, 0.35]]);
    },
    paint: [], decals: [],
  },
  foot: {
    w: 170, h: 100, handed: true, mould(p) {
      p.poly([[-85, 34], [85, 34], [85, 42], [66, 50], [-66, 50], [-85, 42]], 0.3);
      p.plate(FOOT.map(([x, y]) => [x, Math.min(y, 36)]), 0.25, 0.6, 6);
      p.plate([[-46, -42], [46, -42], [60, -4], [-60, -4]], 0.6, 0.9, 5);
      for (const s of [-1, 1]) p.slats(s * 58, 17, 26, 24, 3, { cut: 3 });
      for (let i = 0; i < 9; i++) p.box(-72 + i * 18, 44, 9, 10, 0.7);
      p.bolts([[-36, -32], [36, -32]]);
    },
    paint: [], decals: [['nostep', -21, -36, 42]],
  },
  toe: {
    w: 78, h: 50, mould(p) {
      p.plate([[-28, -25], [28, -25], [39, 6], [33, 25], [-33, 25], [-39, 6]], 0.35, 0.85, 7);
      p.line([[-34, 6], [34, 6]], 2, 0.5);
    },
    paint: [], decals: [['hazard', -26, 10, 52]],
  },
  pod: {
    w: 156, h: 124, mould(p) {
      p.plate(cham(0, 0, 156, 124, 18), 0.2, 0.7, 7);
      for (let i = 0; i < 12; i++) p.rings(-51 + (i % 4) * 34, -34 + Math.floor(i / 4) * 34, [[15.5, 0.9], [13, 0.08]]);
    },
    paint: [], decals: [['hazard', -62, 48, 124]],
  },
  tip: {
    w: 24, h: 24, mould(p) {
      p.disc(0, 0, 12, 0.3);
      p.dome(0, 0, 11, 1, 0.3);
      p.disc(0, 0, 2.6, 0.55);
    },
    paint: [], decals: [],
  },
  cannon: {
    w: 128, h: 128, mould(p) {
      p.plate(cham(0, 0, 128, 128, 37), 0.2, 0.6, 7);
      p.rings(0, 0, [[50, 0.4], [46, 0.95], [38, 0.7], [34, 0.35], [30, 0.2], [24, 0.08], [16, 0.03]]);
      for (let i = 0; i < 8; i++) {
        const [c, s] = [Math.cos(((i + 0.5) * TAU) / 8), Math.sin(((i + 0.5) * TAU) / 8)];
        p.line([[c * 36, s * 36], [c * 47, s * 47]], 5, 0.4);
        p.disc(c * 56, s * 56, 3, 0.92);
      }
    },
    paint: [], decals: [['hazardring', -63, -63, 126]],
  },
  mount: {
    w: 70, h: 96, mould(p) {
      p.plate(cham(0, 0, 70, 96, 12), 0.2, 0.6, 6);
      p.rings(0, -14, [[24, 0.35], [20, 0.88], [8, 0.4]]);
      for (let i = 0; i < 3; i++) p.box(0, 22 + i * 8, 44, 4, 0.3);
    },
    paint: [], decals: [],
  },
  shield: {
    w: 200, h: 500, mould(p) {
      p.plate(SHIELD, 0.15, 0.45, 8);
      p.plate(SHIELD_TOP, 0.45, 0.82, 8);
      p.plate(SHIELD_FOOT, 0.45, 0.82, 8);
      p.plate([[-84, -84], [-14, -84], [-14, 62], [-84, 62]], 0.45, 0.72, 6);
      p.plate([[84, -84], [14, -84], [14, 62], [84, 62]], 0.45, 0.72, 6);
      p.rings(0, -8, [[38, 0.3], [34, 0.92], [24, 0.4]]);
      p.dome(0, -8, 20, 1, 0.5);
      for (let i = 0; i < 6; i++) p.box(-52, 10 + i * 9, 46, 4.5, 0.5);
      // A ladder of lamps up both its edges.
      const rungs = (tone) => { for (const s of [-1, 1]) for (let i = 0; i < 17; i++) p.box(s * 92, -188 + i * 15, 9, 9, tone, 2); };
      rungs(0.6);
      p.lamp((lit) => {
        rungs(lit);
        for (let i = 0; i < 6; i++) p.box(-52, 10 + i * 9, 46, 4.5, lit);
        p.disc(0, -8, 20, lit);
      });
      p.line([[-30, -232], [-46, -96]], 2.4, 0.55);
      p.line([[-56, 150], [56, 150]], 2.4, 0.55);
      p.bolts([[-68, -180], [68, -180], [-68, -112], [68, -112], [-72, -72], [72, -72], [72, 50], [-60, 92], [60, 92], [-24, 212], [24, 212]], 4.2);
    },
    paint: [[[-28, -232], [50, -232], [84, -188], [84, -96], [-44, -96]], [[-84, 74], [84, 74], [58, 148], [-58, 148]]],
    decals: [['talon', 2, -212, 56], ['nostep', -80, -142, 34], ['caution', 22, -70, 54], ['barcode', 24, 36, 40], ['kestrel', -26, 92, 52], ['pressure', -78, -62, 50], ['sidewarning', 90, -60, 6], ['hazardplate', -32, 164, 64], ['register', -8, 196, 16], ['paragraph', 24, -36, 46]],
  },
  rifle: {
    w: 460, h: 88, mould(p) {
      p.rod(150, -14, 150, 14, 0.9, 0.25);
      p.plate(cham(212, -14, 36, 28, 5), 0.3, 0.9, 4);
      for (let i = 0; i < 3; i++) p.box(202 + i * 9, -14, 4.5, 18, 0.15);
      p.plate([[-20, -34], [96, -34], [112, -20], [112, 8], [90, 20], [-6, 20], [-28, 4], [-28, -22]], 0.2, 0.55, 5);
      p.plate([[-10, -26], [84, -26], [100, -14], [100, -2], [-10, -2]], 0.55, 0.85, 4);
      for (let i = 0; i < 6; i++) p.box(24 + i * 11, 9, 6, 9, 0.2);
      p.rod(20, -39, 74, 10, 0.9, 0.4);
      p.plate([[8, 18], [30, 18], [20, 44], [-2, 44]], 0.25, 0.6, 4);
      p.plate([[46, 18], [78, 18], [74, 44], [48, 44]], 0.25, 0.75, 4);
      p.plate([[-26, -22], [-120, -20], [-196, -14], [-230, 2], [-230, 34], [-206, 36], [-150, 8], [-26, 6]], 0.2, 0.55, 5);
      p.plate([[-44, -14], [-120, -11], [-190, -4], [-212, 6], [-212, 20], [-152, -2], [-44, -2]], 0.55, 0.8, 3);
      p.bolts([[-18, 10], [104, -8]]);
    },
    paint: [[[-10, -26], [84, -26], [100, -14], [100, -2], [-10, -2]]], decals: [['numberplate', -5, -23, 28], ['hazard', 32, -11, 56], ['cautionbar', -120, -10, 60]],
  },
  blade: {
    w: 560, h: 60, clear: true, mould(p) {
      p.plate([[-150, -18], [230, -18], [280, 12], [232, 22], [-150, 22]], 0.25, 0.8, 8);
      p.line([[-140, 6], [222, 6]], 5, 0.4);
      p.plate(cham(-162, 0, 24, 60, 7), 0.3, 0.95, 5);
      p.rod(-226, 2, 108, 24, 0.9, 0.3);
      for (let i = 0; i < 8; i++) p.box(-270 + i * 12, 2, 4, 26, 0.3);
    },
    paint: [], decals: [],
  },
  fin: {
    w: 80, h: 180, handed: true, mould(p) {
      p.plate([[-14, -90], [16, -78], [40, 90], [-30, 90], [-40, 40]], 0.2, 0.62, 5);
      p.plate([[-8, -76], [8, -68], [20, 14], [-28, 30]], 0.62, 0.86, 4);
      p.line([[-34, 52], [32, 46]], 2, 0.4);
      p.bolts([[-18, 72], [24, 72]]);
    },
    paint: [[[-8, -76], [8, -68], [13, -34], [-18, -22]]], decals: [['quarter', -12, -12, 20]],
  },
  pipe: {
    w: 34, h: 130, mould(p) {
      p.rod(0, 0, 22, 130, 0.8, 0.25, true);
      for (let i = 0; i < 9; i++) p.rod(0, -48 + i * 12, 27, 7, 0.95, 0.4, false);
      p.plate(cham(0, -56, 34, 18, 4), 0.35, 0.9, 3);
      p.plate(cham(0, 56, 34, 18, 4), 0.35, 0.9, 3);
    },
    paint: [], decals: [],
  },
  vernier: {
    w: 32, h: 32, mould(p) {
      p.rings(0, 0, [[16, 0.4], [14, 0.95], [10.5, 0.45], [8, 0.2], [3.4, 0.65]]);
    },
    paint: [], decals: [],
  },
  bolt: {
    w: 18, h: 18, mould(p) {
      p.plate(Array.from({ length: 6 }, (_, i) => [Math.cos((i * TAU) / 6) * 9, Math.sin((i * TAU) / 6) * 9]), 0.35, 0.9, 2);
      p.disc(0, 0, 3.6, 0.35);
    },
    paint: [], decals: [],
  },
  lens: {
    w: 30, h: 30, clear: true, mould(p) {
      p.disc(0, 0, 15, 0.35);
      p.dome(0, 0, 13, 1, 0.35);
    },
    paint: [], decals: [],
  },
  handle: {
    w: 48, h: 16, mould(p) {
      p.rod(0, -4, 48, 7, 0.95, 0.4);
      for (const s of [-1, 1]) p.box(s * 20, 1, 8, 14, 0.7, 2);
    },
    paint: [], decals: [],
  },
  vent: {
    w: 46, h: 30, mould(p) {
      p.plate(cham(0, 0, 46, 30, 6), 0.35, 0.75, 3);
      p.slats(0, 0, 34, 20, 3, { cut: 2 });
      p.lamp((lit) => p.box(0, 0, 32, 18, lit));
    },
    paint: [], decals: [],
  },
  hook: {
    w: 26, h: 34, mould(p) {
      p.plate(cham(0, 9, 26, 16, 4), 0.35, 0.85, 3);
      p.rings(0, -6, [[10, 0.7]]);
      p.hole(() => p.disc(0, -7, 5, 1));
    },
    paint: [], decals: [],
  },
  // The one who has to drive it, headphones on.
  pilot: {
    w: 40, h: 104, mould(p) {
      p.plate([[-10, 4], [-2, 4], [-3, 50], [-14, 50]], 0.3, 0.75, 3);
      p.plate([[2, 4], [10, 4], [14, 50], [3, 50]], 0.3, 0.75, 3);
      p.plate([[-13, -28], [13, -28], [10, 6], [-10, 6]], 0.35, 0.85, 4);
      p.line([[-14, -25], [-18, -6], [-12, 8]], 6, 0.65);
      p.line([[14, -25], [18, -6], [12, 8]], 6, 0.65);
      p.dome(0, -39, 9, 0.95, 0.5);
      p.line([[-9, -40], [-7, -48], [0, -51], [7, -48], [9, -40]], 2.6, 0.95);
      for (const s of [-1, 1]) p.box(s * 9.5, -38, 5, 10, 1, 1);
    },
    paint: [[[-9, -40], [-7, -49], [0, -52], [7, -49], [9, -40], [6, -46], [0, -48], [-6, -46]], cham(-9.5, -38, 5, 10, 1), cham(9.5, -38, 5, 10, 1), cham(0, 2, 20, 4)], decals: [],
  },
};

// A finished part's coat, in inks: red its second colour, green the lettering, blue what is
// bright on a decal. With `side` below 0 it is the mirrored part's, whose lettering still reads.
export function dress(ctx, { paint, decals }, side = 1) {
  ctx.fillStyle = '#f00';
  for (const outline of paint) {
    const points = side < 0 ? mirrored(outline) : outline;
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.fill();
  }
  for (const [name, x, y, w] of decals) {
    const d = DECALS[name];
    ctx.save();
    ctx.translate(side < 0 ? -x - w : x, y);
    d.draw(ctx, w, (w * d.h) / d.w, ['#0f0', '#00f', '#0f0']);
    ctx.restore();
  }
}

// The little plates that stand beside the gates with each part's number raised on them.
export const TAG = { w: 34, h: 26 };
export function tag(p, text) {
  p.plate(cham(0, 0, TAG.w, TAG.h, 5), 0.3, 0.6, 3);
  p.ctx.fillStyle = '#fff';
  letter(p.ctx, text, { x: 0, y: 7.5, size: 15, face: 'tight', align: 'centre', track: 0.04 });
}
