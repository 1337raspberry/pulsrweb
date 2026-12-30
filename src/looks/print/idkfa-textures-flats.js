// The corridor game's floors and ceilings, all 64 square, and the fronts of its steps.
import { cells, chance, cloud, createSheet, lumps, rampOf } from './idkfa-paint.js';
import { createRelief } from './idkfa-relief.js';

const SIZE = 64;
const sheet = (ramp, v) => createSheet(SIZE, SIZE, ramp, v);
const field = (across, seed, layers = 3) => cloud(SIZE, SIZE, across, across, seed, layers);
// Floors are seen from far off and slantwise, where grit turns to noise, so they have little.
const GRIT = 0.02;

export function floorplate() {
  const s = sheet('grey', 0.38);
  s.vary(field(3, 601), 0.08);
  // Raised lozenges, leaning one way and the other by turns, for boots to grip.
  for (let i = 0; i < 8; i++) {
    for (let j = 0; j < 8; j++) {
      const lean = (i + j) & 1;
      for (let d = 0; d < 5; d++) {
        const x = i * 8 + 1 + d;
        const y = j * 8 + (lean ? 1 + d : 5 - d);
        s.dot(x, y, s.tone[s.at(x, y)] + 0.1).shade(x, y + 1, 1, 1, -0.07);
      }
    }
  }
  s.shade(0, 0, 64, 1, -0.24).shade(0, 1, 64, 1, 0.14).shade(0, 0, 1, 64, -0.24).shade(1, 0, 1, 64, 0.12);
  for (const x of [4, 58]) for (const y of [4, 58]) s.box(x - 1, y - 1, 5, 5, 'grey', 0.36).bolt(x, y, 3, 0.18);
  s.patch(field(4, 602, 4), 0.52, 0.8, -0.13).patch(field(6, 604), 0.7, 0.82, -0.05, 'brown', 2);
  return s.grit(GRIT, 603).done();
}

export function floortile() {
  const s = sheet('grey', 0.4);
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) {
      const c = chance(i, j, 611);
      s.box(i * 16, j * 16, 16, 16, (i + j) & 1 ? 'grey' : 'steel', ((i + j) & 1 ? 0.36 : 0.5) + (c - 0.5) * 0.1);
      s.bevel(i * 16, j * 16, 16, 16, 1, 0.12).shade(i * 16, j * 16 + 15, 16, 1, -0.12).shade(i * 16 + 15, j * 16, 1, 16, -0.12);
      if (c > 0.86) s.crack(i * 16 + 6, j * 16 + 1, 13, i, 0.2);
    }
  }
  s.vary(field(3, 612), 0.07).patch(field(4, 613, 4), 0.52, 0.8, -0.14).patch(field(9, 615), 0.7, 0.8, -0.05, 'brown', 2);
  return s.grit(GRIT, 614).done();
}

export function floorgrate() {
  const s = sheet('grey', 0.08);
  // Something glints a long way down between the bars.
  s.vary(field(4, 621), 0.05);
  for (let x = 0; x < 64; x += 8) s.shade(x + 2, 0, 1, 64, 0.32).shade(x, 0, 2, 64, 0.4).shade(x + 3, 0, 1, 64, 0.12);
  for (let y = 0; y < 64; y += 16) s.box(0, y, 64, 2, 'grey', 0.46).shade(0, y, 64, 1, 0.14).shade(0, y + 2, 64, 1, -0.05);
  for (const k of [0, 32]) s.box(k, 0, 4, 64, 'grey', 0.42).bevel(k, 0, 4, 64, 1, 0.17).box(0, k, 64, 4, 'grey', 0.42).bevel(0, k, 64, 4, 1, 0.17);
  for (const x of [1, 33]) for (const y of [1, 33]) s.bolt(x, y, 2, 0.22);
  s.patch(field(9, 622), 0.68, 0.8, -0.02, 'rust', 2);
  return s.grit(GRIT, 623).done();
}

export function floorcarpet() {
  const s = sheet('steel', 0.24);
  // A woven pattern of rings and diamonds, worn grey along the way everyone walks.
  s.all((k, x, y) => {
    const a = (x & 31) - 15.5;
    const b = (y & 31) - 15.5;
    const d = Math.abs(a) + Math.abs(b);
    if (d > 13 && d < 16) { s.ramp[k] = rampOf('gold'); s.tone[k] = 0.1; } else if (d < 5) { s.ramp[k] = rampOf('grey'); s.tone[k] = 0.3; } else if (d <= 13) { s.ramp[k] = rampOf('blue'); s.tone[k] = 0.13; }
    s.tone[k] += (x + y) & 1 ? 0.025 : -0.025;
  });
  s.vary(field(3, 631), 0.07).patch(field(8, 632), 0.5, 0.95, -0.02, 'grey', 2).patch(field(6, 633), 0.6, 0.74, -0.08);
  return s.grit(0.025, 634).done();
}

export function ceiltech() {
  const s = sheet('grey', 0.3);
  s.vary(field(3, 641), 0.05);
  // Trays between girders: one with a duct in it, one with slots, two plain.
  for (const [x, y] of [[0, 0], [32, 0], [0, 32], [32, 32]]) {
    s.shade(x, y, 32, 32, 0.08).bevel(x, y, 32, 32, 1, 0.14).shade(x + 5, y + 5, 22, 22, -0.13).bevel(x + 5, y + 5, 22, 22, 2, -0.13);
    s.bolt(x + 2, y + 2, 2, 0.16).bolt(x + 28, y + 28, 2, 0.16);
  }
  s.each(41, 5, 14, 22, (k, i) => { s.tone[k] = [0.24, 0.36, 0.48, 0.52, 0.46, 0.38, 0.33, 0.28, 0.25, 0.22, 0.19, 0.17, 0.15, 0.13][i]; });
  for (const y of [9, 20]) s.shade(41, y, 14, 2, 0.12).shade(41, y + 2, 14, 1, -0.1);
  for (let y = 40; y < 57; y += 4) s.shade(9, y, 14, 2, -0.15).shade(9, y + 2, 14, 1, 0.12);
  s.patch(field(4, 642, 4), 0.54, 0.8, -0.1).patch(field(9, 644), 0.7, 0.8, -0.03, 'brown', 2);
  return s.grit(GRIT, 643).done();
}

export function ceillight() {
  const s = sheet('grey', 0.36);
  s.vary(field(3, 651), 0.05).bevel(0, 0, 64, 64, 2, 0.15);
  s.box(9, 6, 46, 52, 'grey', 0.46).bevel(9, 6, 46, 52, 3, -0.2).box(13, 10, 38, 44, 'grey', 0.2);
  // Two lamps behind a guard, their light on the tray round them.
  const lamp = [0.5, 0.8, 0.95, 1, 1, 1, 0.95, 0.88, 0.72, 0.46];
  for (const x of [17, 37]) {
    s.shade(x - 3, 11, 16, 42, 0.16);
    lamp.forEach((v, i) => s.box(x + i, 13, 1, 38, 'mid', v));
    s.box(x, 13, 10, 2, 'mid', 0.5).box(x, 49, 10, 2, 'mid', 0.45);
  }
  for (const y of [23, 39]) s.box(13, y, 38, 2, 'grey', 0.4).shade(13, y, 38, 1, 0.22);
  for (const x of [4, 58]) for (const y of [4, 58]) s.bolt(x, y, 2);
  s.patch(field(4, 652, 4), 0.54, 0.8, -0.1);
  return s.grit(GRIT, 653).done();
}

export function ceilpanel() {
  const s = sheet('brown', 0.36);
  for (const [x, y, w, h] of [[0, 0, 32, 32], [32, 0, 32, 32], [0, 32, 64, 16], [0, 48, 32, 16], [32, 48, 32, 16]]) {
    s.shade(x, y, w, h, (chance(x, y, 661) - 0.5) * 0.1).bevel(x, y, w, h, 2, 0.13);
    for (const bx of [x + 4, x + w - 6]) s.bolt(bx, y + 4, 2, 0.14).bolt(bx, y + h - 6, 2, 0.14);
  }
  s.vary(field(3, 662), 0.08).patch(field(4, 663, 4), 0.52, 0.8, -0.13).patch(field(9, 664), 0.7, 0.8, -0.02, 'olive', 3);
  return s.grit(GRIT, 665).done();
}

// Ground with a relief of its own: `hold` lumps and a finer roughness.
function ground(s, seed, across, by, { light = 0.2, fine = 3 } = {}) {
  const r = createRelief(SIZE, SIZE);
  r.rough(field(across, seed, 3), by).rough(lumps(SIZE, SIZE, 21, 21, seed + 1), fine);
  r.onto(s, { light, hollow: 0.05 });
  return r;
}

export function mud() {
  const s = sheet('brown', 0.32);
  const r = ground(s, 671, 5, 20, { light: 0.16, fine: 2.4 });
  // Water stands in the lowest of it.
  s.all((k) => { if (r.high[k] < -3.6) { s.ramp[k] = rampOf('steel'); s.tone[k] = 0.26 + (r.high[k] + 3.6) * -0.03; } else if (r.high[k] < -2.9) s.tone[k] -= 0.12; });
  s.patch(field(4, 673), 0.55, 0.7, -0.04, 'olive', 2);
  return s.grit(0.03, 674, 0.02).done();
}

export function grass() {
  const s = sheet('olive', 0.36);
  ground(s, 681, 4, 12, { light: 0.1, fine: 0 });
  // Blades: short upright strokes, light at the tip and dark at the root.
  for (let n = 0; n < 900; n++) {
    const x = Math.floor(chance(n, 0, 682) * 64);
    const y = Math.floor(chance(n, 1, 682) * 64);
    const long = 2 + Math.floor(chance(n, 2, 682) * 3);
    const name = chance(n, 3, 682) < 0.45 ? 'green' : 'olive';
    const v = s.tone[s.at(x, y)] + (chance(n, 4, 682) - 0.42) * 0.2 - (name === 'green' ? 0.1 : 0);
    for (let j = 0; j < long; j++) s.dot(x + (j === 0 && n & 1 ? 1 : 0), y + j, v - j * 0.05, name);
  }
  s.patch(field(4, 683, 3), 0.6, 0.72, -0.02, 'brown', 2);
  return s.grit(0.02, 684).done();
}

export function gravel() {
  const s = sheet('grey', 0.36);
  const c = cells(SIZE, SIZE, 13, 13, 691);
  const r = createRelief(SIZE, SIZE);
  for (let k = 0; k < r.high.length; k++) {
    r.high[k] = Math.sqrt(Math.min(1, c.edge[k] / 2.2)) * 3 + c.lean[k] * 0.25;
    s.tone[k] += (c.own[k] - 0.5) * 0.13 - (c.edge[k] < 0.5 ? 0.09 : 0);
  }
  s.dye((k) => (c.own[k] < 0.18 ? 'brown' : c.own[k] > 0.88 ? 'olive' : null));
  r.onto(s, { light: 0.11, hollow: 0.02 });
  s.vary(field(3, 692), 0.08);
  return s.grit(GRIT, 693).done();
}

export function concretefloor() {
  const s = sheet('grey', 0.42);
  s.vary(field(3, 701, 4), 0.1).shade(0, 0, 64, 1, -0.2).shade(0, 1, 64, 1, 0.1).shade(0, 0, 1, 64, -0.2).shade(1, 0, 1, 64, 0.1);
  s.patch(field(3, 702, 4), 0.55, 0.66, -0.07).patch(field(9, 703), 0.68, 0.8, -0.05, 'olive', 2);
  s.crack(18, 2, 58, 3, 0.2).crack(20, 30, 40, 5, 0.18, true);
  return s.grit(0.028, 704, 0.02).done();
}

export function woodfloor() {
  const s = sheet('brown', 0.4);
  const line = lumps(SIZE, SIZE, 4, 32, 711);
  const fine = lumps(SIZE, SIZE, 6, 64, 712);
  for (let p = 0; p < 4; p++) {
    s.shade(0, p * 16, 64, 16, (chance(p, 0, 713) - 0.5) * 0.12).shade(0, p * 16, 64, 1, 0.1).shade(0, p * 16 + 15, 64, 1, -0.24);
    const x = Math.floor(chance(p, 1, 713) * 56);
    s.shade(x, p * 16, 1, 15, -0.24).shade(x + 1, p * 16, 1, 15, 0.12);
    for (const y of [3, 11]) for (const dx of [-4, 4]) s.box(x + dx, p * 16 + y, 2, 2, 'grey', 0.1);
  }
  for (let k = 0; k < s.tone.length; k++) s.tone[k] += (line[k] - 0.5) * 0.13 + (fine[k] > 0.72 ? -0.08 : 0);
  s.patch(field(4, 714, 4), 0.58, 0.74, -0.1);
  return s.grit(GRIT, 715, 0.015).done();
}

// Slabs of stone laid close, from a list of [x, y, w, h].
function slabs(s, list, seed, { up = 3, light = 0.2, differ = 0.14, pits = 2.4 } = {}) {
  const r = createRelief(SIZE, SIZE);
  r.blocks(list, field(9, seed, 2), { up, ragged: 3 }).rough(field(8, seed + 1, 2), pits);
  list.forEach(([x, y, w, h], n) => s.shade(x, y, w, h, (chance(n, 3, seed) - 0.5) * differ));
  for (let k = 0; k < r.high.length; k++) if (r.high[k] < 0.8) s.tone[k] -= 0.12;
  r.onto(s, { light, hollow: 0.05 });
  return r;
}

const FLAGS = [[0, 0, 28, 24], [28, 0, 36, 18], [28, 18, 20, 28], [48, 18, 28, 22], [12, 24, 16, 22], [48, 40, 28, 24], [12, 46, 36, 18]];

export function flagstone() {
  const s = sheet('olive', 0.46);
  slabs(s, FLAGS, 721);
  s.patch(field(4, 724, 4), 0.54, 0.8, -0.12).patch(field(9, 723), 0.68, 0.8, -0.03, 'brown', 3);
  s.crack(34, 20, 24, 3, 0.2);
  return s.grit(GRIT, 725, 0.012).done();
}

export function marblefloor() {
  const s = sheet('grey', 0.5);
  const warp = field(3, 731, 4);
  const other = field(3, 732, 4);
  s.all((k, x, y) => {
    const dark = ((x >> 5) + (y >> 5)) & 1;
    if (dark) { s.ramp[k] = rampOf('olive'); s.tone[k] = 0.3; }
    s.tone[k] += (warp[k] - 0.5) * 0.24;
    if (Math.abs(other[k] - 0.5) < 0.014) s.tone[k] += dark ? 0.24 : -0.2;
  });
  for (const x of [0, 32]) for (const y of [0, 32]) s.bevel(x, y, 32, 32, 1, 0.12).shade(x, y + 31, 32, 1, -0.1).shade(x + 31, y, 1, 32, -0.1);
  s.patch(field(4, 733, 4), 0.58, 0.76, -0.12);
  return s.grit(GRIT, 734).done();
}

export function ceilstone() {
  const s = sheet('olive', 0.34);
  slabs(s, [[0, 0, 32, 32], [32, 0, 32, 32], [16, 32, 32, 32], [48, 32, 32, 32]], 741, { up: 4, light: 0.17 });
  s.patch(field(4, 744, 4), 0.54, 0.76, -0.12);
  return s.grit(GRIT, 745).done();
}

export function hellfloor() {
  const s = sheet('brown', 0.26);
  const bend = field(6, 751);
  const c = cells(SIZE, SIZE, 4, 4, 752, { bend, by: 5 });
  const small = cells(SIZE, SIZE, 9, 9, 753, { bend, by: 3 });
  const r = createRelief(SIZE, SIZE);
  for (let k = 0; k < r.high.length; k++) {
    r.high[k] = Math.min(c.edge[k], 3) * 1.4 + c.lean[k] * 0.25 + Math.min(small.edge[k], 1.4) * 0.8;
    s.tone[k] += (c.own[k] - 0.5) * 0.08;
    if (c.edge[k] < 1.1) { s.ramp[k] = rampOf('red'); s.tone[k] = 0.27 - c.edge[k] * 0.12; } else if (c.own[k] > 0.72) s.ramp[k] = rampOf('red');
  }
  s.all((k) => { if (c.own[k] > 0.72 && c.edge[k] >= 1.1) s.tone[k] -= 0.16; });
  r.onto(s, { light: 0.17, hollow: 0.03 });
  return s.grit(0.025, 754, 0.015).done();
}

export function fleshfloor() {
  const s = sheet('pink', 0.3);
  const c = cells(SIZE, SIZE, 5, 5, 761, { bend: field(5, 762), by: 6 });
  const r = createRelief(SIZE, SIZE);
  for (let k = 0; k < r.high.length; k++) {
    r.high[k] = Math.sqrt(Math.min(1, c.edge[k] / 5)) * (4 + c.own[k] * 3);
    s.tone[k] += (c.own[k] - 0.5) * 0.1;
    if (c.edge[k] < 1) { s.ramp[k] = rampOf('red'); s.tone[k] = 0.12; }
    if (c.own[k] > 0.8 && c.near[k] < 3) { s.ramp[k] = rampOf('red'); s.tone[k] = c.near[k] < 1.6 ? 0.04 : 0.3; }
  }
  r.onto(s, { light: 0.2, hollow: 0.03 });
  s.patch(field(4, 764, 4), 0.54, 0.8, -0.1);
  return s.grit(GRIT, 765).done();
}

// Lights a ring or a stroke on a floor and lets it glow on the stone beside it.
function glow(s, lamp, tint, far) {
  s.all((k, x, y) => {
    const d = far(x, y);
    if (d < 1) { s.ramp[k] = rampOf(lamp); s.tone[k] = 1 - d * 0.3; } else if (d < 2) s.tone[k] = 0.1;
    else if (d < 5) { s.tone[k] += 0.12 * (1 - (d - 2) / 3); if (d < 3.4) s.ramp[k] = rampOf(tint); }
  });
}

export function rune() {
  const s = sheet('grey', 0.28);
  slabs(s, [[0, 0, 64, 64]], 771, { up: 4, light: 0.2 });
  // A ring with a three-cornered sign in it, its points run out past the ring.
  const spokes = [0, 1, 2].map((i) => (i / 3) * Math.PI * 2 - Math.PI / 2);
  const corners = spokes.map((a) => [31.5 + Math.cos(a) * 25, 32.5 + Math.sin(a) * 25]);
  const lineTo = (x, y, [ax, ay], [bx, by]) => {
    const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)));
    return Math.hypot(x - ax - (bx - ax) * t, y - ay - (by - ay) * t);
  };
  glow(s, 'bass', 'red', (x, y) => {
    const ring = Math.abs(Math.hypot(x - 31.5, y - 32.5) - 19);
    const sides = Math.min(...corners.map((c, i) => lineTo(x, y, c, corners[(i + 1) % 3])));
    const heart = Math.abs(Math.hypot(x - 31.5, y - 32.5) - 5);
    return Math.min(ring, sides, heart);
  });
  s.crack(8, 6, 50, 3, 0.14);
  return s.grit(GRIT, 773).done();
}

export function teleport() {
  const s = sheet('steel', 0.4);
  s.vary(field(3, 781), 0.05).bevel(0, 0, 64, 64, 2, 0.17);
  s.all((k, x, y) => { const d = Math.hypot(x - 31.5, y - 31.5); if (d < 28) s.tone[k] -= 0.1; if (d >= 27 && d < 29) s.tone[k] += (x + y < 63 ? -0.14 : 0.16); });
  // Two rings, the inner one broken into arcs, and a boss in the middle.
  glow(s, 'treble', 'steel', (x, y) => {
    const d = Math.hypot(x - 31.5, y - 31.5);
    const a = ((Math.atan2(y - 31.5, x - 31.5) / Math.PI + 1) * 4) % 1;
    return Math.min(Math.abs(d - 23), a > 0.16 && a < 0.84 ? Math.abs(d - 14.5) * 0.7 : 9, Math.max(0, d - 4));
  });
  for (const x of [4, 57]) for (const y of [4, 57]) s.bolt(x, y, 3, 0.2);
  return s.grit(GRIT, 782).done();
}

export function hazardfloor() {
  const s = sheet('gold', 0.34);
  // A plain plate with stripes round its edge.
  s.all((k, x, y) => { if (((x + y) & 15) > 7) { s.ramp[k] = rampOf('grey'); s.tone[k] = 0.13; } });
  s.box(8, 8, 48, 48, 'grey', 0.38).bevel(8, 8, 48, 48, 2, 0.17).bevel(0, 0, 64, 64, 1, 0.14);
  for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) s.shade(14 + i * 8, 15 + j * 8, 5, 1, 0.15).shade(14 + i * 8, 16 + j * 8, 5, 1, -0.12);
  for (const x of [11, 51]) for (const y of [11, 51]) s.bolt(x, y, 2);
  s.patch(field(8, 791, 4), 0.6, 0.66, -0.06, 'grey', 2).patch(field(4, 792, 4), 0.54, 0.8, -0.12);
  return s.grit(0.025, 793).done();
}

// The front of a step, 64 wide and 32 tall, hung from its edge: a worn lip, then what is under
// it, laid out so that a step of 8, 16 or 24 shows a whole piece of it.
function step(ramp, v, seed) {
  const s = createSheet(64, 32, ramp, v);
  s.vary(cloud(64, 32, 4, 2, seed, 3), 0.07);
  return s;
}
const lip = (s) => s.shade(0, 0, 64, 1, 0.3).shade(0, 1, 64, 2, 0.16).shade(0, 3, 64, 1, -0.08).shade(0, 4, 64, 2, -0.24);

export function stepgrey() {
  const s = step('grey', 0.44, 801);
  for (const y of [6, 16, 24]) for (const x of [0, 32]) s.bevel(x, y, 32, y === 6 ? 10 : 8, 1, 0.15).bolt(x + 3, y + 3, 2).bolt(x + 27, y + 3, 2);
  lip(s).run(5, 5, 14, 2, 'rust', 0.08, 1).run(44, 5, 20, 2, 'rust', 0.08, 2);
  return s.grit(0.028, 802).done();
}
export function stepbrown() {
  const s = step('brown', 0.46, 811);
  const line = lumps(64, 32, 5, 32, 812);
  s.vary(line, 0.07);
  for (const y of [15, 23, 31]) s.shade(0, y, 64, 1, -0.2);
  for (const y of [16, 24]) s.shade(0, y, 64, 1, 0.12);
  s.shade(37, 6, 1, 9, -0.2).shade(14, 16, 1, 7, -0.2);
  for (const x of [33, 41]) s.box(x, 9, 2, 2, 'grey', 0.12);
  return lip(s).grit(0.03, 813, 0.02).done();
}
export function stepstone() {
  const s = step('olive', 0.52, 821);
  const r = createRelief(64, 32, 3);
  r.blocks([[0, 0, 40, 16], [40, 0, 24, 16], [20, 16, 32, 16], [52, 16, 32, 16]], cloud(64, 32, 8, 4, 822, 2), { up: 3 }).rough(cloud(64, 32, 8, 4, 823, 2), 3).onto(s, { light: 0.22 });
  s.shade(0, 0, 64, 2, 0.16).shade(0, 3, 64, 2, -0.14).crack(26, 2, 12, 3, 0.2);
  return s.grit(0.035, 824, 0.02).done();
}
export function stephell() {
  const s = step('red', 0.13, 831);
  const r = createRelief(64, 32, 3);
  r.blocks([[0, 0, 32, 16], [32, 0, 32, 16], [16, 16, 32, 16], [48, 16, 32, 16]], cloud(64, 32, 8, 4, 832, 2), { up: 3 }).rough(cloud(64, 32, 8, 4, 833, 2), 3).onto(s, { light: 0.2 });
  s.dye((k, x, y) => (chance((x + (y & 16)) >> 5, y >> 4, 834) < 0.5 ? 'brown' : null));
  s.shade(0, 0, 64, 2, 0.16).shade(0, 3, 64, 2, -0.12);
  return s.grit(0.03, 835, 0.02).done();
}
