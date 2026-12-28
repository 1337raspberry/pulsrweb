// The second kit in `sprue`: a squat gun platform on four legs, seen from the front, with no
// face but a cluster of lenses set to one side. Its parts are drawn as those in
// print/sprue-parts.js are.
import { cham } from './sprue-parts.js';

const TAU = Math.PI * 2;
const around = (n, r, turn = 0) => Array.from({ length: n }, (_, i) => [Math.cos(((i + turn) * TAU) / n) * r, Math.sin(((i + turn) * TAU) / n) * r]);

const HULL = [[-150, -112], [150, -112], [200, -40], [200, 34], [128, 112], [-128, 112], [-200, 34], [-200, -40]];
const BROW = [[-138, -98], [138, -98], [178, -38], [-178, -38]];
const NOSE = [[-178, 30], [178, 30], [116, 98], [-116, 98]];
const HOUSING = [[-70, -115], [70, -115], [105, -76], [105, 70], [76, 115], [-76, 115], [-105, 70], [-105, -76]];
const HOOD = [[-66, -36], [54, -36], [95, 18], [95, 36], [-95, 36], [-95, 6]];
const LOWLEG = [[-40, -110], [40, -110], [62, -70], [70, 60], [56, 110], [-56, 110], [-70, 60], [-62, -70]];
const LOWLEG_FACE = [[-26, -96], [26, -96], [42, -58], [44, 24], [-44, 24], [-42, -58]];
const CHEEK = [[-30, -95], [24, -95], [45, -60], [45, 50], [10, 95], [-30, 82], [-45, 40], [-45, -66]];
const PLOUGH = [[-165, -34], [-120, -45], [120, -45], [165, -34], [150, 30], [120, 45], [-120, 45], [-150, 30]];
const DISH = [[-65, -26], [-44, -40], [44, -40], [65, -26], [65, 26], [44, 40], [-44, 40], [-65, 26]];

export const WALKER_PARTS = {
  hull: {
    w: 400, h: 224, laid: true, mould(p) {
      p.plate(HULL, 0.15, 0.42, 8);
      p.plate(BROW, 0.42, 0.84, 7);
      p.plate(NOSE, 0.42, 0.78, 7);
      p.poly([[-186, -32], [186, -32], [186, 24], [-186, 24]], 0.24);
      for (const s of [-1, 1]) {
        p.slats(s * 142, -4, 70, 44, 5, { up: true, deep: 0.16, high: 0.6, cut: 4 });
        p.lamp((lit) => p.box(s * 142, -4, 66, 36, lit));
        p.line([[s * 60, 31], [s * 42, 97]], 2.4, 0.5);
        p.line([[s * 84, -97], [s * 104, -39]], 2.4, 0.55);
      }
      p.box(0, 72, 66, 26, 0.36, 5);
      for (let i = 0; i < 4; i++) p.box(-22.5 + i * 15, 72, 8, 18, 0.7);
      p.lamp((lit) => p.box(0, 72, 60, 20, lit));
      p.bolts([[-126, -86], [126, -86], [-158, -48], [158, -48], [-150, 42], [150, 42], [-108, 86], [108, 86], [-52, -86], [52, -86]], 4);
    },
    paint: [[[-79, -98], [-138, -98], [-178, -38], [-100, -38]], [[50, 98], [116, 98], [178, 30], [68, 30]]],
    decals: [['anvil', -132, -84, 42], ['hazard', -34, -56, 118], ['nostep', 14, -88, 36], ['caution', -108, 38, 52], ['shock', 128, 40, 16], ['register', 20, 40, 13]],
  },
  cheek: {
    w: 90, h: 190, handed: true, mould(p) {
      p.plate(CHEEK, 0.2, 0.56, 7);
      p.plate([[-22, -84], [18, -84], [34, -56], [34, -4], [-34, -4], [-34, -62]], 0.56, 0.88, 6);
      p.slats(0, 34, 58, 52, 5, { cut: 5, high: 0.62 });
      p.lamp((lit) => p.box(0, 34, 52, 46, lit));
      p.bolts([[-20, -70], [18, -70], [-28, 72], [6, 80]]);
    },
    paint: [[[-34, -30], [34, -30], [34, -4], [-34, -4]]], decals: [['numberplate', -20, -62, 38], ['cautionbar', -28, -22, 56]],
  },
  howitzer: {
    w: 210, h: 230, handed: true, mould(p) {
      p.plate(HOUSING, 0.16, 0.5, 8);
      p.plate(cham(0, 6, 172, 172, 48), 0.5, 0.78, 6);
      p.rings(0, 6, [[74, 0.3], [70, 0.2]]);
      for (const [x, y] of around(4, 1, 0.5)) p.plate(cham(x * 114, 6 + y * 114, 26, 26, 8), 0.4, 0.92, 4);
      for (const s of [-1, 1]) p.rod(s * 40, -103, 44, 14, 0.9, 0.4);
      for (let i = 0; i < 5; i++) p.box(-30 + i * 15, 104, 9, 9, 0.24);
      p.lamp((lit) => p.box(0, 104, 74, 12, lit));
    },
    paint: [[[-70, -110], [-100, -76], [-100, -34], [-84, -44], [-36, -80], [-36, -110]]], decals: [['danger', 48, 72, 34], ['register', -98, 58, 13]],
  },
  muzzle: {
    w: 150, h: 150, mould(p) {
      p.plate(around(12, 74), 0.3, 0.85, 6);
      p.rings(0, 0, [[60, 0.5], [56, 0.95], [47, 0.6], [44, 0.32], [38, 0.72], [33, 0.3], [30, 0.12], [22, 0.06], [12, 0.02]]);
      p.lamp((lit) => {
        p.disc(0, 0, 38, lit);
      });
      for (const [x, y] of around(12, 24)) p.line([[x, y], [x * 1.3, y * 1.3]], 3, 0.36);
      for (const [x, y] of around(6, 65, 0.5)) p.disc(x, y, 4, 0.3);
    },
    paint: [], decals: [['hazardring', -74, -74, 148]],
  },
  hood: {
    w: 190, h: 72, handed: true, mould(p) {
      p.plate(HOOD, 0.3, 0.9, 7);
      p.line([[-92, 14], [92, 24]], 2.4, 0.6);
      p.line([[8, -30], [22, 34]], 2.4, 0.6);
      p.bolts([[-72, -4], [44, -20], [78, 12]]);
    },
    paint: [[[10, -30], [52, -30], [88, 18], [21, 18]]], decals: [['highbass', -66, -22, 62], ['arrowhead', 38, -12, 13]],
  },
  yoke: {
    w: 620, h: 70, mould(p) {
      p.plate(cham(0, 0, 620, 70, 16), 0.2, 0.55, 6);
      p.rod(0, 0, 560, 30, 0.95, 0.35);
      for (let i = 0; i < 13; i++) p.box(-270 + i * 45, 0, 10, 46, 0.7, 2);
    },
    paint: [], decals: [],
  },
  drum: {
    w: 120, h: 120, mould(p) {
      p.rings(0, 0, [[60, 0.3], [56, 0.7], [44, 0.35], [41, 0.8], [14, 0.4], [10, 0.95]]);
      for (const [x, y] of around(10, 27)) p.disc(x, y, 7, 0.25);
    },
    paint: [], decals: [],
  },
  rack: {
    w: 190, h: 132, mould(p) {
      p.plate(cham(0, 0, 190, 132, 16), 0.2, 0.74, 7);
      for (let i = 0; i < 6; i++) {
        const [x, y] = [-56 + (i % 3) * 56, -28 + Math.floor(i / 3) * 56];
        p.poly(around(6, 27).map(([a, b]) => [x + a, y + b]), 0.95);
        p.poly(around(6, 22).map(([a, b]) => [x + a, y + b]), 0.08);
      }
    },
    paint: [cham(0, 0, 182, 9)], decals: [['hazard', -56, -63, 112]],
  },
  warhead: {
    w: 40, h: 40, mould(p) {
      p.disc(0, 0, 19, 0.3);
      p.dome(0, 0, 18, 1, 0.3);
      for (const [x, y] of around(4, 1, 0.5)) p.line([[x * 7, y * 7], [x * 16, y * 16]], 2, 0.45);
      p.disc(0, 0, 4, 0.55);
    },
    paint: [], decals: [],
  },
  mast: {
    w: 40, h: 150, mould(p) {
      p.rod(0, -8, 13, 134, 0.9, 0.3, true);
      for (let i = 0; i < 4; i++) p.box(0, -50 + i * 26, 24, 7, 0.75, 2);
      p.plate(cham(0, 60, 40, 30, 7), 0.3, 0.8, 4);
    },
    paint: [], decals: [],
  },
  dish: {
    w: 130, h: 80, handed: true, mould(p) {
      p.plate(DISH, 0.3, 0.7, 5);
      p.poly(DISH.map(([x, y]) => [x * 0.86, y * 0.8]), 0.34);
      for (let i = 0; i < 9; i++) p.box(-48 + i * 12, 0, 5, 58, 0.62);
      for (const y of [-18, 0, 18]) p.box(0, y, 108, 3.4, 0.85);
      p.lamp((lit) => p.poly(DISH.map(([x, y]) => [x * 0.86, y * 0.8]), lit));
    },
    paint: [], decals: [],
  },
  cluster: {
    w: 136, h: 112, mould(p) {
      p.plate([[-68, -30], [-40, -56], [46, -56], [68, -36], [68, 40], [50, 56], [-34, 56], [-68, 26]], 0.3, 0.72, 6);
      p.rings(-22, -4, [[38, 0.95], [32, 0.4], [29, 0.15]]);
      for (const y of [-25, 20]) p.rings(40, y, [[21, 0.92], [16.5, 0.2]]);
      p.bolts([[-52, 24], [6, 44], [56, -46]]);
    },
    paint: [], decals: [],
  },
  eye: {
    w: 56, h: 56, clear: true, mould(p) {
      p.disc(0, 0, 28, 0.35);
      p.dome(0, 0, 25, 1, 0.3);
      p.line(around(24, 15), 2, 0.6);
    },
    paint: [], decals: [],
  },
  beacon: {
    w: 72, h: 72, clear: true, mould(p) {
      p.poly(around(8, 36, 0.5), 0.4);
      p.dome(0, 0, 32, 0.95, 0.4);
      for (let i = 0; i < 5; i++) p.box(-24 + i * 12, 0, 3, 50, 0.45);
    },
    paint: [], decals: [],
  },
  lightbar: {
    w: 330, h: 34, clear: true, mould(p) {
      p.plate(cham(0, 0, 330, 34, 8), 0.3, 0.6, 4);
      for (let i = 0; i < 9; i++) p.dome(-140 + i * 35, 0, 13, 1, 0.45);
    },
    paint: [], decals: [],
  },
  cupola: {
    w: 150, h: 62, mould(p) {
      p.plate([[-50, -31], [50, -31], [75, 10], [75, 31], [-75, 31], [-75, 10]], 0.3, 0.8, 6);
      for (let i = 0; i < 5; i++) p.box(-44 + i * 22, -8, 14, 10, 0.2, 2);
      p.lamp((lit) => p.box(0, -8, 108, 10, lit));
      p.box(0, 18, 130, 3, 0.5);
    },
    paint: [], decals: [['keepclear', -30, 8, 60]],
  },
  belly: {
    w: 250, h: 112, mould(p) {
      p.plate([[-125, -56], [125, -56], [112, 20], [78, 56], [-78, 56], [-112, 20]], 0.18, 0.52, 7);
      p.rings(70, 0, [[43, 0.9], [38, 0.2]]);
      p.rings(-66, 0, [[48, 0.8], [44, 0.2]]);
      p.slats(0, 0, 30, 76, 6, { high: 0.62 });
    },
    paint: [], decals: [],
  },
  gatling: {
    w: 86, h: 86, mould(p) {
      p.rings(0, 0, [[43, 0.35], [40, 0.6], [32, 0.4]]);
      for (const [x, y] of around(6, 23)) p.rings(x, y, [[11, 0.92], [7, 0.3], [5.5, 0.04]]);
      p.dome(0, 0, 9, 1, 0.5);
    },
    paint: [], decals: [],
  },
  plough: {
    w: 330, h: 92, mould(p) {
      p.plate(PLOUGH, 0.3, 0.8, 8);
      p.box(0, 28, 270, 6, 0.96);
      for (let i = 0; i < 9; i++) p.box(-120 + i * 30, 40, 14, 10, 0.55);
      for (const s of [-1, 1]) p.plate(cham(s * 74, -16, 40, 26, 5), 0.8, 1, 3);
    },
    paint: [], decals: [['hazard', -122, 6, 244], ['lowend', -34, -26, 68]],
  },
  hip: {
    w: 100, h: 100, mould(p) {
      p.rings(0, 0, [[50, 0.3], [46, 0.72], [35, 0.35], [31, 0.85], [13, 0.4]]);
      for (const [x, y] of around(8, 40)) p.disc(x, y, 3.6, 0.3);
      p.poly(around(6, 11), 0.95);
    },
    paint: [], decals: [],
  },
  upleg: {
    w: 104, h: 204, handed: true, mould(p) {
      p.plate([[-34, -102], [34, -102], [52, -66], [44, 70], [28, 102], [-28, 102], [-44, 70], [-52, -66]], 0.2, 0.58, 7);
      p.plate([[-24, -88], [24, -88], [38, -58], [32, 24], [-32, 24], [-38, -58]], 0.58, 0.88, 6);
      for (const s of [-1, 1]) p.rod(s * 14, 62, 20, 60, 0.85, 0.35, true);
      p.bolts([[-20, -72], [20, -72]]);
    },
    paint: [[[-37, -46], [37, -46], [35.5, -20], [-35.5, -20]]], decals: [['quarter', -7, -10, 14]],
  },
  piston: {
    w: 30, h: 160, mould(p) {
      p.rod(0, 34, 26, 84, 0.85, 0.25, true);
      p.rod(0, -36, 13, 80, 1, 0.5, true);
      p.rings(0, -68, [[12, 0.8], [5, 0.2]]);
      p.box(0, -6, 28, 8, 0.9, 2);
    },
    paint: [], decals: [],
  },
  kneecap: {
    w: 116, h: 104, mould(p) {
      p.plate([[-38, -52], [38, -52], [58, -12], [34, 52], [-34, 52], [-58, -12]], 0.3, 0.72, 7);
      p.plate([[-24, -34], [24, -34], [36, -8], [20, 30], [-20, 30], [-36, -8]], 0.72, 0.98, 6);
      p.bolts([[-40, -14], [40, -14], [0, 42]]);
    },
    paint: [], decals: [['prow', -19, -18, 38]],
  },
  lowleg: {
    w: 144, h: 224, handed: true, mould(p) {
      p.plate(LOWLEG, 0.18, 0.52, 8);
      p.plate(LOWLEG_FACE, 0.52, 0.92, 7);
      p.slats(0, 64, 80, 58, 5, { cut: 6, high: 0.62 });
      p.lamp((lit) => p.box(0, 64, 74, 52, lit));
      for (const s of [-1, 1]) p.rod(s * 56, -6, 12, 90, 0.8, 0.35, true);
      p.bolts([[-20, -80], [20, -80], [-34, 12], [34, 12]]);
    },
    paint: [[[-26, -96], [26, -96], [38, -66], [-38, -66]]], decals: [['caution', -33, -54, 62], ['paragraph', -30, -14, 44], ['tick', 14, 12, 14]],
  },
  pad: {
    w: 230, h: 84, handed: true, mould(p) {
      p.poly([[-115, 22], [115, 22], [115, 34], [92, 42], [-92, 42], [-115, 34]], 0.3);
      p.plate([[-62, -42], [62, -42], [115, 10], [115, 26], [-115, 26], [-115, 10]], 0.3, 0.68, 7);
      p.plate([[-48, -32], [48, -32], [76, 2], [-76, 2]], 0.68, 0.94, 5);
      for (let i = 0; i < 11; i++) p.box(-100 + i * 20, 36, 10, 10, 0.7);
      p.bolts([[-90, 10], [90, 10]]);
    },
    paint: [], decals: [['nostep', -26, -28, 52]],
  },
  claw: {
    w: 48, h: 60, mould(p) {
      p.plate([[-18, -30], [18, -30], [24, 6], [12, 30], [-12, 30], [-24, 6]], 0.3, 0.86, 6);
      p.line([[-22, 0], [22, 0]], 2, 0.45);
    },
    paint: [], decals: [],
  },
  rearleg: {
    w: 100, h: 236, handed: true, mould(p) {
      p.plate([[-28, -118], [28, -118], [50, -40], [38, 118], [-34, 118], [-50, -30]], 0.2, 0.55, 7);
      p.slats(0, -20, 56, 80, 6, { high: 0.7 });
      p.rod(0, 74, 34, 74, 0.85, 0.3, true);
    },
    paint: [], decals: [],
  },
};

const both = true;
const [MAIN, ACCENT, DARK, CLEAR] = [0, 1, 2, 3];
export const WALKER = {
  // From back to front, as in print/sprue-kits.js.
  machine: [
    ['rearleg', DARK, -178, 210, 8, both], ['mast', DARK, 128, -262, 0], ['dish', MAIN, 128, -345, -8],
    ['rack', MAIN, -118, -236, 0], ...Array.from({ length: 6 }, (_, i) => ['warhead', ACCENT, -174 + (i % 3) * 56, -264 + Math.floor(i / 3) * 56, 0]),
    ['drum', DARK, -286, -14, 0, both], ['yoke', DARK, 0, -118, 0], ['piston', DARK, -214, 196, -30, both],
    ['howitzer', MAIN, -388, -112, 0, both], ['muzzle', DARK, -388, -106, 0, both], ['hood', MAIN, -388, -236, 0, both],
    ['belly', DARK, 0, 122, 0], ['gatling', DARK, -66, 122, 0], ['beacon', CLEAR, 70, 122, 0],
    ['hip', DARK, -196, 84, 0, both], ['upleg', MAIN, -262, 146, 42, both], ['pad', MAIN, -352, 386, 0, both], ['lowleg', MAIN, -346, 282, 0, both], ['kneecap', ACCENT, -346, 176, 0, both],
    ['claw', DARK, -426, 398, 0, both], ['claw', DARK, -352, 402, 0, both], ['claw', DARK, -278, 398, 0, both],
    ['plough', ACCENT, 0, 218, 0], ['pilot', ACCENT, 34, -164, 0], ['cupola', MAIN, 34, -138, 0],
    ['hull', MAIN, 0, -10, 0], ['cheek', MAIN, -206, 0, 0, both], ['lightbar', CLEAR, 0, -128, 0],
    ['cluster', DARK, 74, -8, 0], ['eye', CLEAR, 52, -12, 0], ['lens', CLEAR, 114, -33, 0], ['lens', CLEAR, 114, 12, 0],
    ['vent', DARK, -70, -2, 0], ['handle', DARK, -110, -30, 0], ['handle', DARK, -110, 26, 0], ['hook', DARK, -96, 100, 0, both], ['hook', DARK, -308, -266, 0, both],
    ['vernier', DARK, -196, 84, 0, both], ['vernier', DARK, -178, 250, 0, both],
    ['bolt', DARK, -400, 236, 0, both], ['bolt', DARK, -292, 236, 0, both], ['bolt', DARK, -262, 146, 0, both], ['bolt', DARK, -214, 246, 0, both],
    ['handle', DARK, -118, -304, 0], ['handle', DARK, -396, -281, 0, both], ['bolt', DARK, -148, 206, 0, both],
  ],
  // The seats of its large parts, row by row, as in print/sprue-plan.js.
  grand: ['hull1'],
  rows: [
    ['howitzer1', 'lowleg1', 'cheek1', ['kneecap1', 'hip1'], ['rack1', 'cupola1'], 'muzzle1', ['gatling1', 'drum1'], ['pilot1', 'claw1'], ['claw2', 'claw3', 'claw4']],
    ['howitzer2', 'lowleg2', 'upleg1', ['kneecap2', 'cluster1'], 'cheek2', ['hip2', 'drum2'], ['mast1'], ['claw5', 'claw6']],
    [['pad1', 'pad2'], ['plough1', 'belly1'], ['hood1', 'hood2', 'dish1'], 'muzzle2', 'upleg2'],
  ],
  strip: ['lightbar1'],
  clears: [['beacon1'], ['eye1'], ['lens1', 'lens2']],
  // Its height above the page's middle, heights to a unit, how many units it is wide, and
  // where it goes when it leaves.
  y: 14, unit: 0.00104, broad: 1010, leaves: { x: 0, y: -0.5, z: 0.42, sway: 0.035 },
};
