// The third kit in `sprue`: a slim machine that never touches the ground, four wings and two
// boosters on its back, pointed feet, and one upright slot for a face. Its parts are drawn as
// those in print/sprue-parts.js are.
import { cham } from './sprue-parts.js';

const TAU = Math.PI * 2;
const around = (n, r, turn = 0) => Array.from({ length: n }, (_, i) => [Math.cos(((i + turn) * TAU) / n) * r, Math.sin(((i + turn) * TAU) / n) * r]);

// The wings point up; how they lie on the machine is set there.
const WING = [[-6, -220], [10, -214], [50, -40], [58, 150], [34, 220], [-24, 220], [-44, 120], [-58, 20], [-30, -70]];
const WING_FACE = [[0, -196], [36, -36], [42, 60], [-36, 82], [-44, 22], [-20, -66]];
const WINGLET = [[-4, -150], [8, -144], [40, 20], [36, 120], [18, 150], [-20, 150], [-38, 90], [-34, -10]];
const BOOSTER = [[-22, -120], [22, -120], [44, -78], [44, 88], [30, 120], [-30, 120], [-44, 88], [-44, -78]];
const BODICE = [[-46, -85], [46, -85], [78, -52], [52, 30], [24, 85], [-24, 85], [-52, 30], [-78, -52]];
const RIB = [[-68, -48], [-44, -74], [-10, -74], [-14, -22], [-50, 6]];
const PAULDRON = [[-62, -36], [-30, -66], [34, -50], [60, -10], [44, 34], [10, 66], [-40, 40]];
const CUFF = [[-22, -95], [24, -95], [36, -56], [30, 60], [14, 95], [-16, 95], [-34, 50], [-36, -60]];
const THIGH = [[-26, -105], [28, -105], [39, -60], [30, 70], [16, 105], [-20, 105], [-34, 56], [-39, -52]];
const GREAVE = [[-22, -125], [22, -125], [44, -62], [48, 10], [24, 125], [-24, 125], [-48, 10], [-44, -62]];
const GREAVE_FACE = [[-14, -112], [14, -112], [28, -58], [22, 64], [0, 104], [-22, 64], [-28, -58]];
const flipped = (points) => points.map(([x, y]) => [-x, y]);

export const FLYER_PARTS = {
  wing: {
    w: 120, h: 444, handed: true, mould(p) {
      p.plate(WING, 0.18, 0.56, 7);
      p.plate(WING_FACE, 0.56, 0.86, 6);
      p.line([[-40, 94], [54, 66]], 2.6, 0.36);
      p.line([[-34, 150], [56, 124]], 2.6, 0.36);
      p.line([[4, -180], [14, 62]], 2, 0.62);
      for (let i = 0; i < 9; i++) p.box(28 + i * 1.6, -86 + i * 16, 9, 9, 0.6, 2);
      p.lamp((lit) => {
        for (let i = 0; i < 9; i++) p.box(28 + i * 1.6, -86 + i * 16, 9, 9, lit, 2);
      });
      p.rings(4, 184, [[20, 0.35], [16, 0.9], [7, 0.3]]);
      p.bolts([[-26, 104], [42, 84], [-22, 134], [44, 112]]);
    },
    paint: [[[0, -196], [16, -124], [-10, -94], [-18, -72]], [[-41, 98], [54, 70], [55, 118], [-36, 145]]],
    decals: [['keel', -24, -20, 28], ['wingstripes', -26, 40, 44], ['nostepmark', -22, 8, 11], ['numberplate', -14, 98, 42], ['register', 24, -142, 9]],
  },
  winglet: {
    w: 82, h: 304, handed: true, mould(p) {
      p.plate(WINGLET, 0.2, 0.62, 6);
      p.plate([[2, -124], [28, 14], [24, 60], [-24, 66], [-24, -6]], 0.62, 0.9, 5);
      p.line([[-34, 80], [36, 74]], 2.2, 0.4);
      p.rings(0, 116, [[15, 0.35], [12, 0.88], [5, 0.3]]);
    },
    paint: [[[2, -124], [14, -60], [-13, -52]]], decals: [['nostep', -14, 20, 30], ['pinstripe', -22, 44, 42]],
  },
  booster: {
    w: 92, h: 244, handed: true, mould(p) {
      p.plate(BOOSTER, 0.2, 0.58, 7);
      p.plate([[-14, -106], [14, -106], [30, -70], [30, -10], [-30, -10], [-30, -70]], 0.58, 0.9, 6);
      p.slats(0, 40, 58, 78, 7, { high: 0.62, cut: 5 });
      p.lamp((lit) => p.box(0, 40, 52, 72, lit));
      p.bolts([[-16, -82], [16, -82], [-28, 98], [28, 98]]);
    },
    paint: [[[-30, -42], [30, -42], [30, -10], [-30, -10]]], decals: [['hotvent', -14, -74, 28]],
  },
  nozzle: {
    w: 76, h: 66, mould(p) {
      p.plate([[-24, -33], [24, -33], [38, 33], [-38, 33]], 0.25, 0.7, 4);
      for (let i = 0; i < 4; i++) p.box(0, -20 + i * 13, 52 + i * 7, 5, 0.92 - i * 0.08);
      p.box(0, 28, 66, 7, 0.15);
    },
    paint: [], decals: [],
  },
  // What comes out of a booster, cast in clear plastic.
  plume: {
    w: 66, h: 190, clear: true, laid: true, mould(p) {
      p.plate([[-24, -95], [24, -95], [33, -50], [20, 20], [0, 95], [-20, 20], [-33, -50]], 0.2, 0.6, 9);
      p.plate([[-10, -88], [10, -88], [15, -46], [8, 4], [0, 44], [-8, 4], [-15, -46]], 0.6, 1, 7);
    },
    paint: [], decals: [],
  },
  bodice: {
    w: 160, h: 174, mould(p) {
      p.plate(BODICE, 0.2, 0.5, 7);
      for (const side of [RIB, flipped(RIB)]) p.plate(side, 0.5, 0.9, 6);
      p.plate([[-22, 34], [22, 34], [14, 72], [-14, 72]], 0.5, 0.8, 4);
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) p.line([[s * 46, 2 + i * 11], [s * 28, 12 + i * 11]], 4, 0.62);
      p.lamp((lit) => {
        for (const s of [-1, 1]) for (let i = 0; i < 3; i++) p.line([[s * 46, 2 + i * 11], [s * 28, 12 + i * 11]], 4, lit);
      });
      p.poly(around(6, 29, 0.5).map(([x, y]) => [x, y + 6]), 0.16);
      p.bolts([[-42, -62], [42, -62], [-18, -34], [18, -34]], 2.8);
    },
    paint: [RIB.map(([x, y]) => [x, y])], decals: [['orbit', 24, -58, 25], ['cautionbar', -12, 50, 24]],
  },
  core: {
    w: 52, h: 58, clear: true, mould(p) {
      p.plate(around(6, 27, 0.5), 0.35, 0.8, 7);
      p.dome(0, 0, 14, 1, 0.7);
    },
    paint: [], decals: [],
  },
  gorget: {
    w: 96, h: 44, mould(p) {
      p.plate([[-48, 0], [-26, -22], [26, -22], [48, 0], [22, 22], [-22, 22]], 0.3, 0.8, 5);
      p.box(0, -4, 34, 22, 0.25, 6);
    },
    paint: [], decals: [],
  },
  // A hood that comes down to a point, open along its middle.
  beak: {
    w: 72, h: 128, mould(p) {
      p.plate([[-14, -64], [14, -64], [36, -18], [28, 26], [0, 64], [-28, 26], [-36, -18]], 0.25, 0.6, 6);
      for (const s of [-1, 1]) p.plate([[s * 10, -54], [s * 14, -54], [s * 30, -16], [s * 23, 20], [s * 10, 40]], 0.6, 0.95, 4);
      p.box(0, -4, 15, 84, 0.1, 5);
    },
    paint: [], decals: [],
  },
  slot: {
    w: 14, h: 80, clear: true, mould(p) {
      p.plate(cham(0, 0, 14, 80, 5), 0.4, 0.95, 4);
    },
    paint: [], decals: [],
  },
  sail: {
    w: 54, h: 176, handed: true, mould(p) {
      p.plate([[8, -88], [18, -70], [27, 88], [-27, 88], [-20, 20]], 0.25, 0.85, 6);
      p.line([[-16, 30], [23, 24]], 2, 0.45);
      p.line([[-20, 56], [25, 52]], 2, 0.45);
    },
    paint: [], decals: [['quarter', -4, 62, 13]],
  },
  pauldron: {
    w: 124, h: 134, handed: true, mould(p) {
      p.plate(PAULDRON, 0.2, 0.56, 7);
      p.plate([[-48, -32], [-26, -52], [28, -39], [46, -8], [-20, 10]], 0.56, 0.9, 6);
      p.plate([[-34, 20], [38, 4], [32, 26], [8, 48], [-24, 34]], 0.56, 0.76, 4);
      p.bolts([[-26, -36], [26, -26]]);
    },
    paint: [[[-48, -32], [-26, -52], [-8, -48], [-18, 9.5], [-20, 10]]], decals: [['keel', 4, -34, 18]],
  },
  slimarm: {
    w: 48, h: 130, mould(p) {
      p.rod(0, 0, 32, 130, 0.8, 0.25, true);
      p.rings(0, -44, [[21, 0.4], [18, 0.88], [7, 0.35]]);
      p.rings(0, 46, [[23, 0.4], [20, 0.88], [8, 0.35]]);
      for (let i = 0; i < 4; i++) p.box(0, -14 + i * 10, 40, 5, 0.7, 1);
    },
    paint: [], decals: [],
  },
  cuff: {
    w: 74, h: 194, handed: true, mould(p) {
      p.plate(CUFF, 0.2, 0.56, 6);
      p.plate([[-14, -84], [18, -84], [26, -52], [22, 10], [-26, 10], [-26, -56]], 0.56, 0.9, 5);
      p.slats(-1, 44, 38, 50, 5, { high: 0.62, cut: 4 });
      p.lamp((lit) => p.box(-1, 44, 32, 44, lit));
    },
    paint: [[[-26, -20], [24, -20], [22, 10], [-26, 10]]], decals: [['fuse', -17, -62, 32]],
  },
  cutter: {
    w: 36, h: 250, handed: true, mould(p) {
      p.plate([[8, -125], [18, 40], [14, 96], [4, 125], [-10, 96], [-18, 20]], 0.25, 0.92, 7);
      p.line([[5, -100], [2, 74]], 3, 0.55);
      p.bolts([[1, 92]], 3);
    },
    paint: [], decals: [],
  },
  fist: {
    w: 56, h: 66, mould(p) {
      p.plate(cham(0, -14, 48, 38, 9), 0.3, 0.72, 4);
      for (let i = 0; i < 4; i++) p.plate(cham(-18 + i * 12, 16 - Math.abs(i - 1.5) * 2, 11, 32, 4), 0.35, 0.9, 3);
      p.box(0, -16, 26, 16, 0.92, 4);
    },
    paint: [], decals: [],
  },
  waistlet: {
    w: 76, h: 116, mould(p) {
      p.plate([[-34, -58], [34, -58], [24, 0], [38, 58], [-38, 58], [-24, 0]], 0.2, 0.42, 5);
      for (let i = 0; i < 6; i++) p.rod(0, -42 + i * 17, 42 - Math.sin((i / 5) * Math.PI) * 8, 13, 0.9, 0.3);
    },
    paint: [], decals: [],
  },
  hips: {
    w: 140, h: 90, mould(p) {
      p.plate([[-62, -40], [62, -40], [70, -10], [26, 45], [-26, 45], [-70, -10]], 0.2, 0.6, 7);
      p.plate([[-14, -32], [14, -32], [20, 6], [0, 38], [-20, 6]], 0.6, 0.98, 5);
      p.bolts([[-46, -22], [46, -22]]);
    },
    paint: [[[-14, -32], [14, -32], [20, 6], [0, 38], [-20, 6]]], decals: [],
  },
  tasset: {
    w: 60, h: 156, handed: true, mould(p) {
      p.plate([[-22, -78], [20, -78], [30, -40], [22, 44], [0, 78], [-24, 40], [-30, -44]], 0.25, 0.66, 6);
      p.plate([[-14, -66], [14, -66], [20, -38], [16, 6], [-20, 6], [-20, -40]], 0.66, 0.92, 4);
      p.line([[-22, 26], [22, 26]], 2, 0.45);
    },
    paint: [[[-22, 28], [22, 28], [20, 42], [0, 72], [-21, 38]]], decals: [['arrowhead', -6, -48, 11], ['intake', -16, -16, 32]],
  },
  longthigh: {
    w: 82, h: 214, handed: true, mould(p) {
      p.plate(THIGH, 0.2, 0.6, 7);
      p.plate([[-18, -92], [20, -92], [28, -56], [23, 20], [-27, 20], [-28, -50]], 0.6, 0.9, 6);
      p.line([[-28, -30], [0, -30], [12, -42], [27, -42]], 2, 0.62);
      p.rod(0, 62, 26, 60, 0.85, 0.35, true);
    },
    paint: [], decals: [['caution', -18, -20, 36], ['tick', -20, -58, 14]],
  },
  kneeblade: {
    w: 58, h: 140, mould(p) {
      p.plate([[0, -70], [20, -26], [29, 10], [14, 52], [0, 70], [-14, 52], [-29, 10], [-20, -26]], 0.3, 0.76, 6);
      p.plate([[0, -50], [13, -14], [0, 36], [-13, -14]], 0.76, 1, 5);
    },
    paint: [], decals: [],
  },
  greave: {
    w: 100, h: 254, handed: true, mould(p) {
      p.plate(GREAVE, 0.18, 0.52, 7);
      p.plate(GREAVE_FACE, 0.52, 0.94, 6);
      for (const s of [-1, 1]) {
        for (let i = 0; i < 6; i++) p.box(s * 34, -34 + i * 10, 9, 5, 0.6);
        p.lamp((lit) => p.box(s * 34, -9, 11, 60, lit));
      }
      p.line([[-24, 34], [24, 34]], 2.2, 0.6);
      p.bolts([[0, -84], [-16, -40], [16, -40]], 3);
    },
    paint: [[[-23, 36], [23, 36], [22, 64], [0, 104], [-22, 64]]], decals: [['highbass', -21, -24, 42], ['paragraph', -18, 2, 36]],
  },
  stiletto: {
    w: 68, h: 150, handed: true, mould(p) {
      p.plate([[-28, -75], [28, -75], [34, -40], [18, 20], [0, 75], [-18, 20], [-34, -40]], 0.25, 0.62, 6);
      p.plate([[-16, -62], [16, -62], [20, -36], [0, 40], [-20, -36]], 0.62, 0.95, 5);
      p.line([[-24, -8], [24, -8]], 2, 0.4);
    },
    paint: [[[-14, -6], [14, -6], [0, 62]]], decals: [['nostepmark', -6, -52, 12]],
  },
  calfjet: {
    w: 40, h: 136, mould(p) {
      p.rod(0, -10, 34, 112, 0.85, 0.25, true);
      p.dome(0, -58, 16, 0.9, 0.4);
      p.plate([[-14, 40], [14, 40], [20, 68], [-20, 68]], 0.3, 0.8, 4);
      p.box(0, 0, 38, 8, 0.95, 2);
    },
    paint: [], decals: [],
  },
  // As long as the machine is tall: it hangs over two rows.
  lance: {
    w: 90, h: 500, handed: true, mould(p) {
      p.plate([[-10, -250], [2, -250], [14, -214], [14, -40], [-16, -40], [-16, -214]], 0.25, 0.85, 5);
      p.box(0, -140, 5, 190, 0.45);
      p.plate([[-30, -60], [26, -60], [38, -30], [38, 110], [20, 140], [-24, 140], [-40, 96], [-40, -30]], 0.2, 0.6, 7);
      p.plate([[-22, -48], [18, -48], [27, -24], [27, 40], [-28, 40], [-28, -24]], 0.6, 0.9, 5);
      for (let i = 0; i < 7; i++) p.box(-1, 58 + i * 10, 44, 5, 0.62);
      p.lamp((lit) => p.box(-1, 88, 50, 68, lit));
      p.rod(0, 190, 20, 104, 0.85, 0.3, true);
      p.plate([[-22, 206], [16, 206], [26, 250], [-14, 250]], 0.25, 0.75, 4);
      p.bolts([[-18, -34], [16, -34]]);
    },
    paint: [[[-28, 4], [27, 4], [27, 40], [-28, 40]]], decals: [['numberplate', -20, 10, 40], ['stencilstack', -18, -28, 36]],
  },
};

const both = true;
const [MAIN, ACCENT, DARK, CLEAR] = [0, 1, 2, 3];
export const FLYER = {
  machine: [
    ['wing', MAIN, -232, -352, -50, both], ['winglet', MAIN, -216, -176, -106, both], ['plume', CLEAR, -126, 34, 6, both], ['nozzle', DARK, -114, -74, 6, both], ['booster', MAIN, -100, -216, 6, both],
    ['sail', ACCENT, 0, -442, 0], ['calfjet', DARK, -128, 338, 6, both], ['slimarm', DARK, -140, -214, 10, both], ['waistlet', DARK, 0, -104, 0],
    ['elbow', DARK, -72, 212, 0, both], ['longthigh', MAIN, -62, 102, 5, both], ['stiletto', MAIN, -100, 464, 4, both], ['greave', MAIN, -86, 330, 4, both], ['kneeblade', ACCENT, -74, 212, 4, both],
    ['hips', MAIN, 0, -26, 0], ['tasset', MAIN, -72, 20, 14, both],
    ['bodice', MAIN, 0, -236, 0], ['core', CLEAR, 0, -230, 0], ['gorget', DARK, 0, -322, 0], ['beak', MAIN, 0, -384, 0], ['slot', CLEAR, 0, -388, 0],
    ['cutter', ACCENT, -204, -50, 8, both], ['fist', DARK, -176, 54, 6, both], ['lance', DARK, 212, 40, 10], ['cuff', MAIN, -166, -68, 7, both],
    ['pauldron', MAIN, -138, -300, -6, both],
    ['vernier', DARK, -116, 270, 0, both], ['vernier', DARK, -42, 270, 0, both], ['bolt', DARK, -100, 414, 0, both], ['bolt', DARK, -62, 170, 0, both], ['vernier', DARK, -152, -254, 0, both],
    ['bolt', DARK, -176, -142, 0, both], ['hook', DARK, -108, -348, 0, both], ['handle', DARK, -62, 10, 0, both], ['vent', DARK, -168, -10, 0, both], ['bolt', DARK, -28, -322, 0, both],
    ['tip', ACCENT, -78, -276, 0, both], ['bolt', DARK, -40, -40, 0, both], ['pilot', ACCENT, 0, 430, 0],
  ],
  grand: ['wing1', 'lance1'],
  rows: [
    ['greave1', 'booster1', 'bodice1', 'longthigh1', 'cuff1', 'pauldron1', 'stiletto1', 'kneeblade1', ['fist1', 'gorget1'], 'sail1', ['pilot1', 'nozzle1']],
    ['greave2', 'booster2', 'longthigh2', 'pauldron2', 'cuff2', 'stiletto2', 'kneeblade2', ['elbow1', 'fist2'], 'tasset1', 'slimarm1'],
    ['cutter1', 'cutter2', ['hips1', 'beak1'], 'waistlet1', 'tasset2', 'calfjet1', 'slimarm2'],
  ],
  strip: ['plume1', 'plume2'],
  clears: [['core1'], ['slot1']],
  y: 0, unit: 0.00092, broad: 900, leaves: { x: 0, y: 0.9, z: 0.55, sway: 0 },
};
