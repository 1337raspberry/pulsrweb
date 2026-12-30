// The walls of the corridor game's works and yard: rusty sheets, crates, brick, concrete, rock
// and boards.
import { cells, chance, cloud, createSheet, ease, lumps, rampOf } from './idkfa-paint.js';
import { createRelief } from './idkfa-relief.js';

// A sheet of riveted brown iron in three courses, for the two walls made of it.
function brownGround(seed) {
  const s = createSheet(128, 128, 'brown', 0.5);
  s.vary(cloud(128, 128, 3, 3, seed, 3), 0.08);
  const list = [[0, 0, 64, 40], [64, 0, 64, 40], [0, 48, 32, 56], [32, 48, 64, 56], [96, 48, 32, 56], [0, 104, 128, 24]];
  list.forEach(([x, y, w, h], n) => s.shade(x, y, w, h, (chance(n, 2, seed) - 0.5) * 0.14).bevel(x, y, w, h, 2, 0.2));
  return s;
}

function brownFinish(s, seed) {
  // Wet has run down it in long tongues, and the rust has come up in a few places.
  s.patch(cloud(128, 128, 14, 2, seed + 3, 3), 0.55, 0.8, -0.14);
  s.patch(cloud(128, 128, 12, 3, seed + 7, 3), 0.66, 0.78, -0.05, 'olive', seed);
  s.patch(cloud(128, 128, 9, 6, seed + 4, 3), 0.68, 0.78, -0.03, 'rust', seed + 1);
  s.grime(44, 0.15, cloud(128, 128, 9, 3, seed + 5, 2));
  return s.grit(0.035, seed + 6, 0.018).done();
}

export function brown() {
  const s = brownGround(201);
  // The flange the upper sheets hang from, with a bolt every 16.
  s.shade(0, 40, 128, 8, 0.06).bevel(0, 40, 128, 8, 2, 0.2).shade(0, 48, 128, 3, -0.14);
  for (let x = 7; x < 128; x += 16) s.bolt(x, 42, 3, 0.2);
  // Shallow ribs pressed into the middle sheets.
  for (const x of [40, 54, 68, 82]) s.shade(x, 56, 1, 40, 0.16).shade(x + 1, 56, 3, 40, 0.05).shade(x + 4, 56, 2, 40, -0.15);
  for (const x of [5, 25, 101, 121]) for (const y of [54, 96]) s.bolt(x, y, 2, 0.18);
  for (const x of [5, 57, 69, 121]) for (const y of [5, 32]) s.bolt(x, y, 2, 0.18);
  for (let x = 12; x < 128; x += 26) s.bolt(x, 108, 2, 0.16);
  [[8, 45, 44, 3], [24, 45, 28, 2], [40, 45, 52, 4], [72, 45, 34, 3], [104, 45, 60, 4], [120, 45, 24, 2]].forEach(([x, y, long, wide], n) => s.run(x, y, long, wide, n & 1 ? 'olive' : 'rust', 0.1, n));
  s.run(20, 0, 34, 5, 'brown', 0.09, 9).run(90, 0, 38, 6, 'brown', 0.09, 10);
  return brownFinish(s, 210);
}

// A pipe lying along the wall from `x`, lit from above.
function level(s, x, y, long, thick, v, name) {
  s.shade(x, y + thick, long, 3, -0.15);
  s.each(x, y, long, thick, (k, i, j) => {
    const t = (j + 0.5) / thick;
    s.ramp[k] = rampOf(name);
    s.tone[k] = v * (0.42 + 0.95 * Math.exp(-(((t - 0.28) / 0.27) ** 2)) + (t > 0.9 ? 0.1 : 0));
  });
}

export function brownpipe() {
  const s = brownGround(221);
  level(s, 0, 14, 128, 18, 0.52, 'brown');
  level(s, 0, 39, 128, 6, 0.5, 'grey');
  level(s, 0, 47, 128, 6, 0.42, 'rust');
  // Collars on the big one.
  for (const x of [20, 84]) {
    level(s, x, 12, 9, 22, 0.58, 'brown');
    s.shade(x, 12, 1, 22, 0.14).shade(x + 8, 12, 1, 22, -0.2).shade(x + 9, 14, 2, 18, -0.14);
    for (let y = 14; y < 32; y += 6) s.bolt(x + 3, y, 2, 0.16);
  }
  for (const x of [44, 108]) s.box(x, 36, 5, 20, 'grey', 0.36).bevel(x, 36, 5, 20, 1, 0.2).bolt(x + 1, 37, 2).bolt(x + 1, 52, 2);
  // A box the thin pipes run into, with a pipe down out of it.
  s.shade(59, 38, 26, 32, -0.14).box(57, 34, 26, 32, 'olive', 0.56).bevel(57, 34, 26, 32, 2, 0.2);
  s.shade(62, 40, 16, 12, -0.12).bevel(62, 40, 16, 12, 1, -0.18);
  for (const y of [55, 58, 61]) s.shade(63, y, 14, 1, -0.2);
  s.each(66, 66, 8, 62, (k, i) => { s.ramp[k] = rampOf('brown'); s.tone[k] = [0.4, 0.68, 0.62, 0.5, 0.4, 0.3, 0.2, 0.26][i]; }).shade(74, 66, 2, 62, -0.12);
  s.box(64, 94, 12, 5, 'brown', 0.5).bevel(64, 94, 12, 5, 1, 0.2);
  [[24, 34, 60, 4], [88, 34, 50, 5], [46, 56, 40, 3], [110, 56, 56, 3], [6, 32, 40, 3]].forEach(([x, y, long, wide], n) => s.run(x, y, long, wide, n & 1 ? 'olive' : 'rust', 0.1, n + 20));
  return brownFinish(s, 230);
}

// The face of one crate, `size` square: boards in a frame, with a brace from corner to corner.
function crateFace(s, x, y, size, rim, planks, seed, fall, brace = true) {
  const inner = size - rim * 2;
  const wide = inner / planks;
  for (let p = 0; p < planks; p++) {
    const px = x + rim + Math.round(p * wide);
    const w = Math.round((p + 1) * wide) - Math.round(p * wide);
    s.shade(px, y + rim, w, inner, (chance(p, 1, seed) - 0.5) * 0.12 - 0.06).seam(px + w - 1, y + rim, inner, true, 0.2);
  }
  s.shade(x + rim, y + rim, inner, 3, -0.14).shade(x + rim, y + rim, 2, inner, -0.1);
  // The brace, with its shadow under it.
  const half = rim * 0.62;
  if (brace) s.each(x + rim, y + rim, inner, inner, (k, i, j) => {
    const d = (fall ? i - j : inner - 1 - i - j) * 0.707;
    if (Math.abs(d) < half) s.tone[k] = 0.6 + (Math.abs(d) > half - 1.2 ? (d < 0 === !fall ? 0.13 : -0.2) : (chance(i + (fall ? -j : j), 0, seed) - 0.5) * 0.09);
    else if ((fall ? -d : -d) > 0 && Math.abs(d) < half + 2.5) s.tone[k] -= 0.16;
  });
  // The frame: long boards at the sides, short ones between them.
  for (const [bx, by, bw, bh] of [[0, 0, size, rim], [0, size - rim, size, rim], [0, rim, rim, inner], [size - rim, rim, rim, inner]]) {
    s.each(x + bx, y + by, bw, bh, (k, i, j) => { s.tone[k] = 0.58 + (chance(bw > bh ? j : i, bx + by, seed) - 0.5) * 0.09; });
    s.bevel(x + bx, y + by, bw, bh, 1, 0.17);
  }
  const at = (rim >> 1) - 1;
  for (const cx of [at, size - at - 2]) for (const cy of [at, size - at - 2]) s.bolt(x + cx, y + cy, 2, 0.22);
}

function grain(s, seed) {
  const fine = lumps(s.w, s.h, 32, 6, seed);
  const long = lumps(s.w, s.h, 48, 10, seed + 1);
  for (let k = 0; k < s.tone.length; k++) s.tone[k] += (fine[k] - 0.5) * 0.1 + (long[k] > 0.8 ? -0.1 : 0);
}

export function crate() {
  const s = createSheet(64, 128, 'brown', 0.55);
  crateFace(s, 0, 0, 64, 8, 4, 241, true);
  crateFace(s, 0, 64, 64, 8, 5, 246, false, false);
  grain(s, 243);
  s.patch(cloud(64, 128, 8, 3, 244, 3), 0.58, 0.75, -0.13);
  // A stencilled mark on the lower one: two arrows for which way up.
  for (const cx of [21, 41]) {
    for (let j = 0; j < 7; j++) s.each(cx - j, 84 + j, j * 2 + 1, 1, (k) => { if (chance(k, 1, 5) > 0.18) { s.ramp[k] = rampOf('grey'); s.tone[k] = 0.14; } });
    s.each(cx - 2, 91, 5, 10, (k) => { if (chance(k, 1, 6) > 0.18) { s.ramp[k] = rampOf('grey'); s.tone[k] = 0.14; } });
  }
  s.grime(20, 0.12, cloud(64, 128, 6, 3, 245, 2));
  return s.grit(0.035, 247, 0.02).done();
}

export function cratebig() {
  const s = createSheet(128, 128, 'brown', 0.52);
  crateFace(s, 0, 0, 128, 12, 6, 251, false);
  grain(s, 252);
  // Iron over the corners, and a band across the middle.
  for (const [x, y] of [[0, 0], [104, 0], [0, 104], [104, 104]]) {
    s.box(x, y, 24, 24, 'grey', 0.36).bevel(x, y, 24, 24, 2, 0.17);
    for (const [bx, by] of [[4, 4], [17, 4], [4, 17], [17, 17]]) s.bolt(x + bx, y + by, 3, 0.18);
  }
  s.shade(0, 70, 128, 3, -0.16).box(0, 58, 128, 12, 'grey', 0.34).bevel(0, 58, 128, 12, 2, 0.18);
  for (let x = 6; x < 128; x += 19) s.bolt(x, 62, 3, 0.18);
  // A plate with a painted sign on it.
  s.shade(48, 51, 36, 30, -0.16).box(46, 48, 36, 30, 'gold', 0.36).bevel(46, 48, 36, 30, 2, 0.18);
  for (let j = 0; j < 17; j++) s.box(63.5 - j * 0.6 | 0, 54 + j, Math.round(j * 1.2) + 1, 1, 'grey', 0.12);
  s.box(63, 59, 2, 6, 'gold', 0.42).box(63, 67, 2, 2, 'gold', 0.42);
  s.run(6, 70, 34, 3, 'rust', 0.1, 1).run(102, 70, 40, 3, 'rust', 0.1, 2).run(10, 24, 30, 3, 'rust', 0.1, 3).run(118, 24, 26, 3, 'rust', 0.1, 4).run(60, 78, 28, 4, 'rust', 0.08, 5);
  s.grime(26, 0.13, cloud(128, 128, 8, 3, 255, 2));
  return s.grit(0.035, 257, 0.02).done();
}

// Lays courses of brick, each brick with its own tone, its edges lit and its corners knocked off.
function bricks(s, y0, y1, long, tall, seed, pick) {
  const rows = Math.round((y1 - y0) / tall);
  for (let r = 0; r < rows; r++) {
    for (let b = 0; b < s.w / long; b++) {
      const x = b * long + (r & 1 ? long >> 1 : 0);
      const y = y0 + r * tall;
      const c = chance(b, r, seed);
      const [name, v] = pick(c, b, r);
      s.box(x, y, long - 1, tall - 1, name, v + (chance(b, r, seed + 1) - 0.5) * 0.13);
      s.bevel(x, y, long - 1, tall - 1, 1, 0.13);
      for (let n = 0; n < 4; n++) {
        if (chance(b * 4 + n, r, seed + 2) > 0.3) continue;
        const cx = x + (n & 1 ? long - 2 : 0);
        const cy = y + (n & 2 ? tall - 2 : 0);
        s.dot(cx, cy, 0.1).dot(cx + (n & 1 ? -1 : 1), cy, 0.24);
      }
    }
  }
}

export function brick() {
  const s = createSheet(128, 128, 'brown', 0.13);
  bricks(s, 0, 128, 16, 8, 261, (c) => (c < 0.14 ? ['brown', 0.3] : c < 0.5 ? ['brown', 0.45] : c > 0.95 ? ['grey', 0.34] : ['rust', c < 0.75 ? 0.36 : 0.3]));
  // A few have fallen out, and one stretch has been mended with others.
  for (const [x, y] of [[40, 24], [56, 24], [48, 32], [96, 88], [8, 96]]) s.box(x, y, 15, 7, 'brown', 0.05).shade(x, y + 6, 15, 1, 0.16).shade(x + 14, y, 1, 7, 0.1);
  s.vary(cloud(128, 128, 3, 3, 263, 4), 0.13);
  s.patch(cloud(128, 128, 10, 3, 264, 4), 0.6, 0.76, -0.12, 'olive', 3);
  s.crack(84, 6, 60, 3, 0.26).crack(20, 58, 40, 4, 0.2);
  s.run(52, 40, 40, 6, 'brown', 0.09, 5).run(110, 0, 50, 5, 'brown', 0.1, 6);
  s.grime(34, 0.15, cloud(128, 128, 9, 3, 265, 2), 'brown', 3);
  return s.grit(0.05, 266, 0.03).done();
}

export function bricklow() {
  const s = createSheet(128, 128, 'grey', 0.14);
  bricks(s, 0, 80, 16, 8, 271, (c) => (c < 0.2 ? ['olive', 0.5] : c < 0.4 ? ['brown', 0.42] : c > 0.92 ? ['grey', 0.28] : ['grey', 0.42]));
  s.vary(cloud(128, 128, 3, 3, 273, 3), 0.09);
  // A sill, and under it big stones for the wall to stand on.
  s.box(0, 80, 128, 9, 'grey', 0.56).bevel(0, 80, 128, 9, 2, 0.17).shade(0, 89, 128, 3, -0.18);
  for (const x of [30, 78, 126]) s.seam(x, 80, 9, true, 0.25);
  const rough = cloud(128, 128, 16, 16, 274, 2);
  const stones = createRelief(128, 128, 3);
  stones.blocks([[0, 89, 40, 39], [40, 89, 48, 39], [88, 89, 40, 39]], rough, { up: 3 }).rough(cloud(128, 128, 12, 12, 275, 3), 4);
  s.box(0, 92, 128, 36, 'grey', 0.42);
  stones.onto(s, { light: 0.2, hollow: 0.06 });
  s.patch(cloud(128, 128, 12, 3, 276, 4), 0.58, 0.72, -0.12, 'olive', 3);
  s.run(24, 88, 34, 5, 'olive', 0.08, 1).run(100, 88, 36, 6, 'olive', 0.08, 2).run(66, 0, 50, 5, 'brown', 0.09, 3);
  s.crack(108, 2, 50, 4, 0.22);
  s.grime(26, 0.15, cloud(128, 128, 9, 3, 277, 2), 'olive', 3);
  return s.grit(0.04, 278, 0.02).done();
}

export function concrete() {
  const s = createSheet(128, 128, 'grey', 0.5);
  s.vary(cloud(128, 128, 3, 3, 281, 4), 0.12);
  // The marks of the boards it was cast between.
  for (let y = 0; y < 128; y += 8) s.shade(0, y, 128, 8, (chance(y, 0, 282) - 0.5) * 0.07).shade(0, y, 128, 1, chance(y, 1, 282) < 0.5 ? -0.07 : 0.05);
  for (const [x, y] of [[0, 0], [64, 0], [0, 64], [64, 64]]) {
    s.shade(x, y, 64, 64, (chance(x, y, 283) - 0.5) * 0.09).bevel(x, y, 64, 64, 1, 0.14).shade(x, y, 64, 1, -0.24).shade(x, y, 1, 64, -0.2);
    // The holes left by the ties that held them.
    for (const [hx, hy] of [[14, 16], [47, 16], [14, 46], [47, 46]]) {
      s.each(x + hx, y + hy, 5, 5, (k, i, j) => { if (Math.hypot(i - 2, j - 2) < 2.4) s.tone[k] = i + j < 4 ? 0.1 : 0.22; });
      s.shade(x + hx + 1, y + hy + 5, 4, 1, 0.13);
      if (chance(x + hx, y + hy, 284) < 0.6) s.run(x + hx + 2, y + hy + 5, 34, 3, 'brown', 0.09, x + hy);
    }
  }
  // A corner has broken away down to the iron in it.
  const bite = cells(128, 128, 5, 5, 285, { bend: cloud(128, 128, 14, 14, 286, 2), by: 4 });
  const hole = createRelief(128, 128);
  s.all((k, x, y) => {
    const d = Math.hypot((x - 92) / 1.3, y - 84) + (bite.edge[k] < 1 ? 3 : 0) + (bite.own[k] - 0.5) * 6;
    hole.high[k] = 4 * ease(9, 14, d) + (d < 14 ? bite.own[k] * 2.5 : 0);
    if (d < 13) s.tone[k] = 0.3;
  });
  hole.onto(s, { light: 0.24, hollow: 0.04 });
  for (const x of [86, 97]) s.each(x, 74, 2, 20, (k, i) => { if (hole.high[k] < 2.6) { s.ramp[k] = rampOf('rust'); s.tone[k] = i ? 0.2 : 0.38; } });
  s.run(90, 96, 30, 6, 'rust', 0.09, 3).crack(76, 60, 24, 7, 0.24, true).crack(100, 98, 28, 3, 0.26).crack(30, 4, 52, 5, 0.24);
  s.patch(cloud(128, 128, 13, 2, 287, 4), 0.56, 0.74, -0.12, 'olive', 4);
  s.grime(36, 0.14, cloud(128, 128, 9, 3, 288, 2), 'brown', 3);
  return s.grit(0.032, 289, 0.02).done();
}

// Broken rock in slabs: every cell a flat face leaning its own way, with cracks between.
function rockGround(seed, name, v) {
  const s = createSheet(128, 128, name, v);
  const bend = cloud(128, 128, 8, 8, seed, 3);
  const big = cells(128, 128, 4, 5, seed + 1, { bend, by: 7 });
  const small = cells(128, 128, 9, 13, seed + 2, { bend, by: 4 });
  const r = createRelief(128, 128);
  for (let k = 0; k < r.high.length; k++) {
    r.high[k] = big.lean[k] * 0.62 + Math.min(big.edge[k], 4) * 1.3 + small.lean[k] * 0.42 + Math.min(small.edge[k], 1.6) * 0.8 + big.own[k] * 4;
  }
  r.rough(bend, 5).onto(s, { light: 0.27, steep: 0.9, hollow: 0.045, reach: 4 });
  s.all((k) => {
    s.tone[k] += (big.own[k] - 0.5) * 0.1 + (small.own[k] - 0.5) * 0.06;
    if (big.edge[k] < 1) s.tone[k] -= 0.2;
  });
  return { s, r, big, small };
}

export function rock() {
  const { s, big } = rockGround(301, 'brown', 0.4);
  s.all((k) => { if (big.own[k] > 0.8) { s.ramp[k] = rampOf('grey'); s.tone[k] -= 0.13; } });
  s.patch(cloud(128, 128, 5, 4, 304, 3), 0.55, 0.75, -0.08, 'olive', 3);
  s.grime(30, 0.1, cloud(128, 128, 9, 3, 305, 2));
  return s.grit(0.035, 306, 0.015).done();
}

export function rockmoss() {
  const { s, r } = rockGround(321, 'grey', 0.38);
  // Moss lies on what faces up, and hangs down a little from there.
  const soft = cloud(128, 128, 5, 4, 325, 3);
  const tuft = cloud(128, 128, 32, 32, 326, 1);
  s.dye((k) => (soft[k] < 0.4 ? 'brown' : null));
  const { high } = r;
  s.all((k, x, y) => {
    let up = 0;
    for (let d = 0; d < 6; d++) up = Math.max(up, (high[s.at(x, y - d + 1)] - high[s.at(x, y - d - 1)]) * (1 - d * 0.13));
    if (up * 0.35 + soft[k] * 1.3 + tuft[k] * 0.3 < 1.2) return;
    const fresh = tuft[k] > 0.7;
    s.ramp[k] = rampOf(fresh ? 'green' : 'olive');
    s.tone[k] = s.tone[k] * 0.7 + (tuft[k] - 0.4) * 0.3 - (fresh ? 0.1 : 0);
  });
  s.grime(30, 0.1, soft);
  return s.grit(0.035, 327, 0.015).done();
}

export function woodwall() {
  const s = createSheet(128, 128, 'brown', 0.42);
  const warp = lumps(128, 128, 8, 4, 331);
  const line = lumps(128, 128, 64, 4, 332);
  const edges = [0, 18, 34, 48, 66, 80, 98, 112, 128];
  for (let p = 0; p < 8; p++) {
    const x = edges[p];
    const w = edges[p + 1] - x;
    const own = (chance(p, 0, 333) - 0.5) * 0.16;
    const knot = [x + w * (0.3 + chance(p, 1, 333) * 0.4), 20 + chance(p, 2, 333) * 90];
    s.each(x, 0, w, 128, (k, i, y) => {
      // The grain runs down the board and parts round a knot.
      const dx = x + i - knot[0];
      const dy = (y - knot[1]) * 0.38;
      const near = Math.hypot(dx, dy);
      const g = i * 0.55 + warp[k] * 5 + 7 / (near + 1.6) * Math.sign(dx || 1);
      s.tone[k] += own + Math.sin(g * 2.4) * 0.05 + (line[k] - 0.5) * 0.12 - (near < 2.2 ? 0.24 : near < 3.4 ? 0.1 : 0);
    });
    s.shade(x, 0, 1, 128, 0.12).shade(x + w - 1, 0, 1, 128, -0.28).shade(x + w - 2, 0, 1, 128, -0.1);
    // Boards end at different heights, with another nailed on below.
    const y = 30 + Math.floor(chance(p, 5, 333) * 70);
    s.shade(x, y, w, 1, -0.3).shade(x, y + 1, w, 1, 0.14);
    for (const ny of [y - 5, y + 5]) s.box(x + 4, ny, 2, 2, 'grey', 0.14).box(x + w - 6, ny, 2, 2, 'grey', 0.14).dot(x + 4, ny, 0.5).dot(x + w - 6, ny, 0.5);
  }
  s.dye((k, x) => (chance(x >> 4, 1, 334) < 0.25 ? 'olive' : null));
  s.run(26, 40, 30, 3, 'olive', 0.08, 1).run(88, 0, 60, 4, 'olive', 0.08, 2);
  s.grime(34, 0.16, cloud(128, 128, 12, 3, 335, 2));
  return s.grit(0.04, 336, 0.02).done();
}

export function doorwood() {
  const s = createSheet(128, 128, 'brown', 0.46);
  const line = lumps(128, 128, 64, 5, 341);
  const warp = lumps(128, 128, 10, 4, 342);
  for (let p = 0; p < 8; p++) {
    s.each(p * 16, 0, 16, 128, (k, i) => { s.tone[k] += (chance(p, 0, 343) - 0.5) * 0.12 + (line[k] - 0.5) * 0.16 + Math.sin(i * 1.1 + warp[k] * 9) * 0.04; });
    s.shade(p * 16, 0, 2, 128, 0.11).shade(p * 16 + 14, 0, 1, 128, -0.12).shade(p * 16 + 15, 0, 1, 128, -0.3);
  }
  // Iron: an edge all round, three straps with pointed ends, and a ring to pull.
  for (const y of [14, 58, 102]) {
    s.shade(0, y + 12, 128, 3, -0.18).box(0, y, 128, 12, 'grey', 0.32).bevel(0, y, 128, 12, 2, 0.18);
    for (let x = 8; x < 128; x += 16) s.bolt(x - 1, y + 4, 4, 0.2);
  }
  s.box(0, 0, 128, 5, 'grey', 0.28).bevel(0, 0, 128, 5, 1, 0.18).box(0, 123, 128, 5, 'grey', 0.28).bevel(0, 123, 128, 5, 1, 0.18);
  s.box(0, 0, 5, 128, 'grey', 0.3).bevel(0, 0, 5, 128, 1, 0.18).box(123, 0, 5, 128, 'grey', 0.28).bevel(123, 0, 5, 128, 1, 0.18);
  s.box(62, 5, 2, 118, 'grey', 0.03).shade(64, 5, 1, 118, 0.2);
  for (const cx of [50, 77]) {
    s.box(cx - 4, 60, 9, 9, 'grey', 0.4).bevel(cx - 4, 60, 9, 9, 2, 0.2);
    s.each(cx - 9, 62, 19, 20, (k, i, j) => {
      const d = Math.hypot(i - 9, j - 9);
      if (d > 6.2 && d < 9) { s.ramp[k] = rampOf('gold'); s.tone[k] = 0.42 - ((i - 9) + (j - 9)) * (d > 7.6 ? 0.03 : -0.03); } else if (d >= 9 && d < 10.4 && j > 9) s.tone[k] -= 0.14;
    });
  }
  [[8, 26, 30, 3], [40, 26, 26, 2], [104, 26, 34, 3], [24, 70, 30, 3], [88, 70, 26, 3], [56, 114, 10, 2], [120, 70, 32, 2]].forEach(([x, y, long, wide], n) => s.run(x, y, long, wide, 'rust', 0.1, n + 60));
  s.grime(26, 0.13, cloud(128, 128, 12, 3, 345, 2));
  return s.grit(0.035, 346, 0.018).done();
}
