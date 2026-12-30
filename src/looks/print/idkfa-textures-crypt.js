// The walls of the corridor game's crypt: dressed stone, marble, carvings and skulls.
import { chance, cloud, createSheet, rampOf, soften } from './idkfa-paint.js';
import { createRelief, masonry } from './idkfa-relief.js';

const STONES = [
  [0, 0, 44, 30], [44, 0, 52, 30], [96, 0, 32, 30],
  [14, 30, 34, 22], [48, 30, 34, 22], [82, 30, 60, 22],
  [0, 52, 62, 34], [62, 52, 40, 34], [102, 52, 26, 34],
  [18, 86, 46, 20], [64, 86, 36, 20], [100, 86, 46, 20],
  [0, 106, 36, 22], [36, 106, 56, 22], [92, 106, 36, 22],
];

export function stone() {
  const s = createSheet(128, 128, 'olive', 0.55);
  masonry(s, STONES, 401, { kinds: [['grey', 0.13, -0.17], ['brown', 0.2, -0.14]] });
  s.vary(cloud(128, 128, 3, 3, 403, 3), 0.08);
  s.patch(cloud(128, 128, 12, 2, 405, 3), 0.55, 0.8, -0.13);
  s.crack(56, 54, 30, 3, 0.26).crack(110, 32, 20, 5, 0.24).crack(24, 2, 26, 6, 0.22);
  s.grime(34, 0.13, cloud(128, 128, 9, 3, 406, 2), 'olive', 3);
  return s.grit(0.04, 407, 0.02).done();
}

// A band of carving between two mouldings, over a fluted foot.
export function stonecarved() {
  const s = createSheet(64, 128, 'olive', 0.55);
  masonry(s, [[0, 0, 64, 20], [0, 20, 64, 60], [0, 80, 64, 12], [0, 92, 64, 36]], 411, { pits: 1.6 });
  const carve = createRelief(64, 128);
  // A coil that runs on into the next one, with a boss at its heart.
  for (const [cx, turn] of [[16, 1], [48, -1]]) {
    const coil = [];
    for (let i = 0; i <= 26; i++) {
      const a = (i / 26) * Math.PI * 3.4;
      const out = 14 - i * 0.42;
      coil.push([cx + Math.cos(a) * out * turn, 50 + Math.sin(a) * out * 1.25, 2.6 - i * 0.035]);
    }
    carve.limb(coil, 1.1).dome(cx, 50, 4, 5, 4);
    for (const y of [27, 73]) carve.dome(cx, y, 3.4, 3.4, 3).dome(cx + 16, y, 2.2, 2.2, 2);
  }
  // Flutes with round tops.
  for (let x = 0; x < 64; x += 16) carve.limb([[x + 7.5, 102, 5], [x + 7.5, 124, 5]], 0.75);
  s.each(0, 23, 64, 54, (k) => { s.tone[k] -= carve.high[k] > 0 ? -0.05 : 0.12; });
  carve.onto(s, { light: 0.32, hollow: 0.06 });
  for (const y of [18, 78, 90]) s.shade(0, y, 64, 2, 0.13).shade(0, y + 2, 64, 2, -0.2);
  s.patch(cloud(64, 128, 6, 3, 413, 3), 0.55, 0.78, -0.12);
  s.crack(38, 0, 22, 3, 0.24).crack(8, 94, 30, 4, 0.22);
  s.grime(26, 0.12, cloud(64, 128, 6, 3, 414, 2), 'olive', 3);
  return s.grit(0.035, 415, 0.02).done();
}

// Pale marble with dark veins that wander and fork, in slabs with a polished edge.
function marbleGround(w, seed, slabs) {
  const s = createSheet(w, 128, 'grey', 0.6);
  const n = w >> 5;
  const warp = cloud(w, 128, n, 4, seed, 4);
  const other = cloud(w, 128, n, 4, seed + 1, 4);
  const thin = cloud(w, 128, n * 2, 6, seed + 2, 3);
  s.vary(warp, 0.12);
  s.all((k) => {
    const a = Math.abs(other[k] - 0.5);
    const b = Math.abs(thin[k] - 0.5);
    if (a < 0.012) { s.tone[k] -= 0.27; s.ramp[k] = rampOf('olive'); } else if (a < 0.035) s.tone[k] -= 0.11;
    if (b < 0.009 && warp[k] > 0.45) s.tone[k] -= 0.16;
    if (warp[k] > 0.62) s.tone[k] += 0.05;
  });
  slabs.forEach(([x, y, bw, bh], i) => {
    s.shade(x, y, bw, bh, (chance(i, 1, seed) - 0.5) * 0.12).bevel(x, y, bw, bh, 2, 0.17).shade(x, y + bh - 1, bw, 1, -0.2).shade(x + bw - 1, y, 1, bh, -0.16);
  });
  return s;
}

function marbleFinish(s, seed, foot = 30) {
  const wet = cloud(s.w, 128, s.w >> 3, 2, seed, 3);
  s.patch(wet, 0.55, 0.8, -0.16).patch(wet, 0.66, 0.85, 0, 'olive', seed);
  s.grime(foot, 0.16, cloud(s.w, 128, s.w >> 4, 3, seed + 1, 2), 'olive', 3);
  return s.grit(0.025, seed + 2, 0.01).done();
}

export function marble() {
  const s = marbleGround(128, 421, [[0, 12, 64, 50], [64, 12, 64, 50], [32, 62, 64, 42], [96, 62, 64, 42]]);
  // A cornice at the top and a plinth at the foot.
  s.shade(0, 0, 128, 12, -0.05).bevel(0, 0, 128, 5, 1, 0.2).bevel(0, 5, 128, 7, 2, 0.17).shade(0, 12, 128, 3, -0.2);
  s.shade(0, 104, 128, 24, -0.08).bevel(0, 104, 128, 5, 2, 0.2).shade(0, 109, 128, 2, -0.18).bevel(0, 109, 128, 19, 1, 0.12);
  s.crack(90, 14, 44, 3, 0.26).crack(40, 64, 36, 6, 0.24);
  return marbleFinish(s, 425);
}

// Shapes a skull, about 26 wide and 34 tall at `size` 1, looking out, `tip` leaning it to a side.
function skull(r, cx, cy, size = 1, on = 0, tip = 0) {
  const at = (x, y, rad) => [cx + (x - y * tip) * size, cy + (y + x * tip) * size, rad * size];
  const dome = (x, y, rx, ry, up, more) => { const [px, py] = at(x, y, 0); r.dome(px, py, rx * size, ry * size, up * size, more); };
  dome(0, -6, 12.5, 12, 9, { on, flat: 1.5 });
  dome(0, 8, 7.4, 8, 5, { on: on + 1.5, flat: 1.8 });
  for (const side of [-1, 1]) {
    r.limb([at(side * 10.5, 0, 2.6), at(side * 8.6, 4.5, 3), at(side * 6, 8, 2.4)], 1.3, on + 3.4);
    r.limb([at(side * 1.5, -3.6, 1.5), at(side * 6, -5.4, 1.9), at(side * 10.6, -3, 1.6)], 1, on + 7.6);
    dome(side * 5.2, 0, 3.9, 3.6, 16, { sunk: true, flat: 2 });
  }
  dome(0, 5.4, 1.8, 2.6, 12, { sunk: true, flat: 2 });
  for (let i = -3; i <= 3; i++) r.limb([at(i * 1.9, 10, 0.9), at(i * 1.9, 12, 0.8)], 1.8, on + 5.4);
  dome(0, 13.4, 5.6, 1, 6, { sunk: true, flat: 3 });
}

export function marbleskull() {
  const s = marbleGround(64, 431, [[0, 0, 64, 14], [0, 114, 64, 14]]);
  // A niche packed with skulls, three deep.
  s.shade(2, 14, 60, 100, -0.32).bevel(1, 14, 62, 100, 2, -0.2);
  const r = createRelief(64, 128);
  // The nearer ones first in each row, and between the rows others half hidden behind them.
  const heads = [[31.5, 30, 0.8, 0.1], [31.5, 63, 0.8, -0.12], [31.5, 96, 0.8, 0.06], [16, 33, 1, -0.05], [47, 34, 1, 0.1], [16, 66, 1, 0.14], [47, 67, 1, -0.04], [16, 99, 1, -0.1], [47, 99, 1, 0.05]];
  for (const [cx, cy, size, tip] of heads) skull(r, cx, cy, size, size === 1 ? 5 : 0, tip);
  s.each(3, 16, 58, 97, (k) => { if (r.high[k] > 0.5) { s.tone[k] = 0.52 + r.high[k] * 0.013; s.ramp[k] = rampOf('olive'); } else if (r.high[k] < -0.5) s.tone[k] = 0.04; });
  r.onto(s, { light: 0.27, steep: 0.5, hollow: 0.05, reach: 3 });
  s.each(3, 16, 58, 97, (k) => { if (s.tone[k] > 0.97) s.ramp[k] = rampOf('grey'); });
  return marbleFinish(s, 435, 22);
}

// A horned beast's head carved in marble: a broad bull's skull with a boar's tusks, four eyes and
// a fringe of quills, breaking out of a round shield.
export function marblerelief() {
  const s = marbleGround(128, 441, [[0, 0, 128, 128]]);
  const r = createRelief(128, 128);
  const rough = cloud(128, 128, 16, 16, 443, 2);
  const mid = 63.5;
  r.dome(mid, 64, 59, 59, 5, { flat: 8 });
  // The shield's rim, and studs along it.
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const b = ((i + 1) / 48) * Math.PI * 2;
    r.limb([[mid + Math.cos(a) * 56, 64 + Math.sin(a) * 56, 3], [mid + Math.cos(b) * 56, 64 + Math.sin(b) * 56, 3]], 1.1, 4);
  }
  // Quills behind the head.
  for (let i = 0; i < 9; i++) {
    const a = Math.PI * (0.02 + i * 0.062);
    r.pair([[mid + Math.cos(a) * 20, 58 + Math.sin(a) * 26, 4.4], [mid + Math.cos(a) * 49, 60 + Math.sin(a) * 47, 0.9]], 1.1, 4.5);
  }
  // Horns: out, down and up again at the tips, ringed all along.
  const horn = [[80, 40, 8], [92, 29, 8.4], [105, 29, 7.4], [114, 40, 6], [113, 54, 4.4], [105, 60, 2.8], [100, 55, 1.2]];
  r.pair(horn, 1.15, 8);
  for (let i = 0; i < horn.length - 2; i++) {
    for (const t of [0.2, 0.7]) {
      const [ax, ay, ar] = horn[i];
      const [bx, by, br] = horn[i + 1];
      const long = Math.hypot(bx - ax, by - ay);
      const [nx, ny] = [-(by - ay) / long, (bx - ax) / long];
      const [x, y, wide] = [ax + (bx - ax) * t, ay + (by - ay) * t, (ar + (br - ar) * t) * 0.8];
      r.pair([[x + nx * wide, y + ny * wide, 1.3], [x - nx * wide, y - ny * wide, 1.3]], 1, 9 + wide * 0.95);
    }
  }
  // The skull, its brow and cheeks.
  r.dome(mid, 50, 25, 25, 16, { on: 6, flat: 1.3 });
  r.limb([[mid, 30, 3], [mid, 52, 4]], 1.2, 19);
  r.pair([[66, 55, 4.4], [76, 48, 5], [88, 45, 3.4]], 1.1, 17);
  r.pair([[72, 39, 3], [82, 36, 2.6]], 1.1, 17);
  r.pair([[88, 54, 5], [84, 68, 6.4], [75, 80, 5]], 1.1, 11);
  // The muzzle.
  r.limb([[mid, 54, 7], [mid, 68, 11], [mid, 78, 13]], 0.9, 13);
  r.pair([[65, 77, 5], [73, 80, 5.4], [78, 86, 4]], 1, 17);
  // Eyes: a large pair under the brow and a small pair over it.
  for (const side of [-1, 1]) {
    r.dome(mid + side * 13, 58, 6, 4.6, 12, { sunk: true, flat: 1.6 });
    r.dome(mid + side * 11, 43.5, 3, 2.2, 8, { sunk: true });
    r.dome(mid + side * 5.5, 76, 3, 3.6, 12, { sunk: true });
  }
  // The open mouth, its teeth and tusks, and the jaw hung with spikes.
  r.pair([[66, 110, 5], [76, 106, 5.6], [83, 95, 5]], 1.1, 12);
  for (let i = -3; i <= 3; i++) r.limb([[mid + i * 7, 111 - Math.abs(i) * 2.4, 3], [mid + i * 8, 123 - Math.abs(i) * 4, 0.8]], 1.1, 8);
  const mouth = [];
  s.each(44, 84, 40, 24, (k, i, j) => {
    const d = ((i - 19.5) / 17.5) ** 2 + ((j - 9.5) / 11) ** 2;
    if (d < 1) { r.high[k] = 2; mouth.push(k); }
  });
  for (let i = -2; i <= 2; i++) r.limb([[mid + i * 5.4, 87 + Math.abs(i) * 0.6, 2.4], [mid + i * 5.4, 93 - Math.abs(i) * 0.4, 0.8]], 1.4, 9);
  for (let i = -2; i < 2; i++) r.limb([[mid + (i + 0.5) * 6, 104, 2.4], [mid + (i + 0.5) * 6, 98, 0.8]], 1.4, 9);
  r.pair([[83, 100, 4], [87, 90, 3.4], [86, 80, 1]], 1.3, 14);
  r.rough(rough, 1.4);
  for (const k of mouth) s.tone[k] -= 0.2;
  s.all((k, x, y) => { if (Math.hypot(x - mid, y - 64) < 53 && r.high[k] < 7.5) s.tone[k] -= 0.2; else s.tone[k] -= 0.05; });
  r.onto(s, { light: 0.34, steep: 0.5, hollow: 0.03, reach: 4 });
  // Green has settled in the hollows, and nowhere else, or the face is lost.
  const about = soften(r.high, 128, 128, 5);
  s.all((k, x, y) => {
    if (r.high[k] - about[k] < -1.6 && chance(x >> 1, y, 446) < 0.75) s.ramp[k] = rampOf('olive');
  });
  // Small lights deep in the larger eyes.
  for (const side of [-1, 1]) {
    const x = Math.round(mid + side * 13 - 0.5);
    s.box(x - 1, 58, 4, 2, 'bass', 0.75).box(x, 58, 2, 2, 'bass', 1);
  }
  s.crack(18, 78, 44, 3, 0.24).crack(98, 66, 40, 8, 0.2);
  s.grime(16, 0.16, cloud(128, 128, 9, 3, 447, 2), 'olive', 3);
  return s.grit(0.022, 448, 0.008).done();
}
