// The walls of the corridor game's pit: flesh, bone, dark brick, cut signs and rock with fire in it.
import { cells, chance, clamp, cloud, createSheet, rampOf } from './idkfa-paint.js';
import { createRelief, masonry } from './idkfa-relief.js';

// Coils of flesh packed against one another, pinched along their length, with swellings between
// them. Gives the relief too.
function fleshGround(seed, v) {
  const s = createSheet(128, 128, 'pink', v);
  const bend = cloud(128, 128, 2, 3, seed, 3);
  const pinch = cloud(128, 128, 3, 3, seed + 1, 2);
  const lump = cells(128, 128, 5, 5, seed + 2, { bend: cloud(128, 128, 5, 5, seed + 3, 2), by: 8 });
  const r = createRelief(128, 128);
  s.all((k, x, y) => {
    // How far across its coil a pixel is, and how far along.
    const t = (y + bend[k] * 58 + Math.sin((x / 128) * Math.PI * 2) * 5) / 16;
    const across = (t - Math.floor(t)) * 2 - 1;
    const along = (x + pinch[k] * 60) / 8;
    const knot = Math.abs(Math.sin(along * Math.PI * 0.5));
    const coil = Math.sqrt(1 - across * across) * (6.4 - (1 - knot) ** 3 * 1.6);
    // Where a swelling comes through, it pushes the coils aside.
    const swell = lump.own[k] > 0.62 ? Math.sqrt(clamp(1 - (lump.near[k] / 12) ** 2)) * 11 : 0;
    r.high[k] = Math.max(coil, swell);
    const deep = r.high[k] < 2.6;
    if (deep) s.ramp[k] = rampOf('red');
    s.tone[k] += (chance(((Math.floor(t) % 8) + 8) % 8, 1, seed) - 0.5) * 0.1 + (swell > coil ? 0.05 : 0) - (deep ? 0.26 : 0) - (1 - knot) ** 4 * 0.06;
  });
  return { s, r, lump, coils: r.high.slice() };
}

// A vein wandering down from (x, y), standing a little proud and throwing off branches.
const PINK = rampOf('pink');
function vein(s, x, y, long, wide, seed) {
  let cx = x;
  let lean = chance(x, y, seed) - 0.5;
  for (let i = 0; i < long; i++) {
    const w = wide * (1 - i / long) + 0.6;
    for (let d = 0; d < w; d++) {
      const k = s.at(Math.round(cx) + d, y + i);
      if (s.ramp[k] !== PINK) continue;
      if (d < 1) s.tone[k] += 0.07;
      else { s.ramp[k] = rampOf('purple'); s.tone[k] = 0.3; }
    }
    s.tone[s.at(Math.round(cx) + Math.ceil(w), y + i)] -= 0.1;
    if (i % 5 === 0) lean = clamp(lean + (chance(i, x, seed + 1) - 0.5) * 1.3, -1, 1);
    cx += lean;
    if (i > 5 && long > 16 && chance(i, x, seed + 2) < 0.07) vein(s, Math.round(cx), y + i, Math.round((long - i) * 0.6), wide * 0.6, seed + i);
  }
}

export function flesh() {
  const { s, r, lump } = fleshGround(461, 0.36);
  r.onto(s, { light: 0.3, steep: 1.1, hollow: 0.03, reach: 4 });
  for (const [x, y, long, wide] of [[20, 4, 54, 2], [74, 40, 60, 2.4], [110, 88, 50, 2], [48, 100, 40, 1.6]]) vein(s, x, y, long, wide, x);
  // Some of the swellings have opened into sores.
  const { near, own } = lump;
  s.all((k) => {
    if (own[k] < 0.8 || near[k] > 6) return;
    s.ramp[k] = rampOf('red');
    s.tone[k] = near[k] < 3 ? 0.06 : near[k] < 4.4 ? 0.26 : 0.4;
  });
  s.patch(cloud(128, 128, 14, 2, 466, 3), 0.64, 0.82, -0.06, 'red', 4);
  return s.grit(0.03, 467, 0.012).done();
}

// The bare coils, for something to be set in: a sheet, and a relief still to be lit.
export const fleshwall = () => fleshGround(751, 0.36);

export function fleshribs() {
  const { s, r } = fleshGround(481, 0.33);
  const bone = createRelief(128, 128);
  // Ribs that bow down from a backbone and run on round into the next.
  for (let n = 0; n < 4; n++) {
    const y = n * 32 + 4;
    const rib = [];
    for (let i = 0; i <= 12; i++) {
      const t = i / 12;
      rib.push([64 + t * 64, y + Math.sin(t * Math.PI) * 9 + t * 5, 5.2 - Math.abs(t - 0.45) * 3]);
    }
    bone.pair(rib, 1.25, 4, 64);
    bone.dome(64, y, 9, 8, 9, { on: 5, flat: 1.5 }).dome(64, y + 16, 5.6, 7, 6, { on: 4 });
    bone.pair([[70, y + 1, 3.4], [80, y - 6, 2], [84, y - 9, 0.8]], 1.2, 6, 64);
  }
  // Skin has grown over the bones in places.
  const skin = cloud(128, 128, 6, 6, 485, 3);
  s.all((k) => {
    const over = bone.high[k] - Math.max(0, skin[k] - 0.52) * 60;
    if (bone.high[k] < 4.4) return;
    r.high[k] = Math.max(r.high[k], 9) + bone.high[k] * 0.8;
    if (over > 4.6) { s.ramp[k] = rampOf('brown'); s.tone[k] = 0.66; } else { s.ramp[k] = rampOf('pink'); s.tone[k] = 0.46; }
  });
  s.all((k, x, y) => { if (bone.high[k] < 4.4 && bone.high[s.at(x - 2, y - 3)] > 4.4) s.tone[k] -= 0.16; });
  r.onto(s, { light: 0.3, steep: 0.7, hollow: 0.04, reach: 4 });
  vein(s, 34, 0, 120, 1.6, 7);
  vein(s, 98, 20, 90, 1.8, 9);
  s.patch(cloud(128, 128, 14, 2, 486, 3), 0.64, 0.82, -0.06, 'red', 4);
  return s.grit(0.03, 487, 0.012).done();
}

export function lavarock() {
  const s = createSheet(128, 128, 'grey', 0.24);
  const bend = cloud(128, 128, 8, 8, 501, 3);
  const big = cells(128, 128, 4, 4, 502, { bend, by: 8 });
  const small = cells(128, 128, 10, 12, 503, { bend, by: 4 });
  const r = createRelief(128, 128);
  for (let k = 0; k < r.high.length; k++) r.high[k] = big.lean[k] * 0.5 + Math.min(big.edge[k], 5) * 1.5 + small.lean[k] * 0.45 + Math.min(small.edge[k], 1.5) * 0.8;
  s.dye((k) => (big.own[k] < 0.5 ? 'brown' : null));
  r.rough(bend, 5).onto(s, { light: 0.22, steep: 0.9, hollow: 0.03, reach: 4 });
  // Fire in the deep cracks, but only along some of them.
  const heat = cloud(128, 128, 3, 3, 505, 2);
  s.all((k) => {
    const hot = clamp((heat[k] - 0.46) * 5);
    const e = big.edge[k] / (0.3 + hot * 0.75);
    if (hot <= 0) { if (big.edge[k] < 1) s.tone[k] -= 0.14; return; }
    if (e < 0.95) { s.ramp[k] = rampOf('bass'); s.tone[k] = 1 - e * 0.35; } else if (e < 1.9) { s.ramp[k] = rampOf('fire'); s.tone[k] = 0.36 - (e - 0.95) * 0.2; } else if (e < 5.5) {
      if (e < 3.6) s.ramp[k] = rampOf('red');
      s.tone[k] += 0.07 * (1 - (e - 1.9) / 3.6);
    }
  });
  return s.grit(0.03, 506, 0.012).done();
}

export function hellbrick() {
  const s = createSheet(128, 128, 'red', 0.19);
  const list = [];
  for (let row = 0; row < 8; row++) {
    const wide = row % 3 === 2 ? 64 : 32;
    for (let x = 0; x < 128; x += wide) list.push([x + (row & 1 ? 16 : 0), row * 16, wide, 16]);
  }
  masonry(s, list, 511, { up: 3, ragged: 3, differ: 0.1, light: 0.2, kinds: [['brown', 0.4, 0.1], ['grey', 0.1, 0.05], ['rust', 0.14, 0.04]] });
  // On a few of the long ones a mark has been cut.
  for (const [cx, cy] of [[48, 40], [112, 40], [32, 88]]) {
    for (const [ax, ay, bx, by] of [[-14, 0, -4, -4], [-4, -4, 0, 3], [0, 3, 4, -4], [4, -4, 14, 0]]) {
      for (let t = 0; t <= 14; t++) s.dot(Math.round(cx + ax + ((bx - ax) * t) / 14), Math.round(cy + ay + ((by - ay) * t) / 14), 0.04);
      for (let t = 0; t <= 14; t++) { const k = s.at(Math.round(cx + ax + ((bx - ax) * t) / 14), Math.round(cy + ay + ((by - ay) * t) / 14) + 1); if (s.tone[k] > 0.05) s.tone[k] += 0.14; }
    }
  }
  s.vary(cloud(128, 128, 3, 3, 514, 3), 0.08).patch(cloud(128, 128, 12, 2, 515, 3), 0.55, 0.8, -0.13);
  s.crack(58, 2, 44, 3, 0.2).crack(100, 60, 50, 5, 0.2);
  s.grime(30, 0.12, cloud(128, 128, 9, 3, 516, 2));
  return s.grit(0.035, 517, 0.02).done();
}

// The parts a cut sign is put together from, on a field 13 wide and 19 tall: each says how far a
// point is from it. A sign is one of the first three with one from each of the other lists, so
// they read as a script without being anyone's letters.
const about = (x, y, r) => (px, py) => Math.abs(Math.hypot(px - x, py - y) - r);
const bar = (x0, x1, y) => (px, py) => Math.hypot(px - Math.max(x0, Math.min(x1, px)), py - y);
const stem = (x, y0, y1) => (px, py) => Math.hypot(px - x, py - Math.max(y0, Math.min(y1, py)));
const bowl = (y, r, up) => (px, py) => ((py - y) * up > 0 ? 9 : Math.abs(Math.hypot(px - 6, py - y) - r));
const SIGNS = [
  [[about(6, 5, 4), stem(6, 9, 18)], [about(6, 13, 4.4), stem(6, 0, 8.6)], [about(6, 9, 5), stem(6, 5, 13)]],
  [[bowl(18, 5.4, 1)], [bar(1, 11, 18)], [bowl(0, 5.4, -1)], [bar(1, 11, 0)]],
  [[bar(0, 1, 9), bar(11, 12, 9)], [bar(0, 1, 15), bar(11, 12, 15)], [bar(0, 1, 2), bar(11, 12, 2)], []],
];

// Signs cut in stone, which glow from inside, or with `burning` false are only cut.
export function runes(burning = true) {
  const s = createSheet(128, 128, 'grey', 0.36);
  masonry(s, [[0, 0, 64, 12], [64, 0, 64, 12], [0, 12, 64, 104], [64, 12, 64, 104], [0, 116, 128, 12]], 521, { up: 4, light: 0.24, differ: 0.07 });
  const lit = new Float32Array(128 * 128);
  for (let c = 0; c < 4; c++) {
    for (let n = 0; n < 4; n++) {
      const x = c * 32 + (c & 1 ? 7 : 12);
      const y = 18 + n * 25;
      const parts = SIGNS.flatMap((list, i) => list[Math.floor(chance(c * 4 + n, i, 525) * list.length)]);
      s.each(x, y, 13, 19, (k, i, j) => { if (parts.some((far) => far(i, j) < 1.05)) lit[k] = 1; });
    }
  }
  // Each is cut into the stone and glows from inside, a little of it falling on the edges. How far
  // every pixel is from the nearest stroke, up to 4:
  const off = new Float32Array(lit.length).fill(9);
  s.all((k, x, y) => {
    if (!lit[k]) return;
    for (let i = -3; i <= 3; i++) {
      for (let j = -3; j <= 3; j++) {
        const n = s.at(x + i, y + j);
        const d = Math.sqrt(i * i + j * j);
        if (d < off[n]) off[n] = d;
      }
    }
  });
  s.all((k, x, y) => {
    if (lit[k]) {
      if (!burning) { s.tone[k] = 0.05; return; }
      s.ramp[k] = rampOf('bass');
      s.tone[k] = lit[s.at(x, y - 1)] && lit[s.at(x - 1, y)] ? 0.95 : 0.7;
      return;
    }
    const near = off[k];
    if (near < 1.5 && (lit[s.at(x + 1, y)] || lit[s.at(x, y + 1)])) s.tone[k] = 0.04;
    else if (near < 4.3 && burning) {
      if (chance(x, y, 528) < 1.15 - near * 0.24) s.ramp[k] = rampOf('red');
      s.tone[k] -= s.ramp[k] === rampOf('red') ? 0.14 : 0.04;
    }
  });
  s.crack(30, 14, 56, 3, 0.2).crack(92, 50, 60, 5, 0.2);
  s.grime(30, 0.1, cloud(128, 128, 9, 3, 526, 2));
  return s.grit(0.03, 527, 0.015).done();
}

export function doorhell() {
  const s = createSheet(128, 128, 'red', 0.24);
  s.vary(cloud(128, 128, 5, 5, 541, 3), 0.07);
  const r = createRelief(128, 128);
  // Two leaves of black iron, and ribs of bone that close across them like fingers.
  s.each(4, 4, 120, 120, (k) => { s.ramp[k] = rampOf('grey'); s.tone[k] -= 0.04; });
  for (const [x, y] of [[4, 4], [64, 4], [4, 64], [64, 64]]) s.bevel(x, y, 60, 60, 2, 0.12);
  const wall = 63.5;
  for (let n = 0; n < 5; n++) {
    const y = 16 + n * 21;
    const rib = [[126, y + 6, 5.4], [108, y - 3, 6], [86, y - 1, 5], [70, y + 7, 3.4], [65.5, y + 13, 1.2]];
    r.pair(rib, 1.2, 3, wall);
    r.pair([[104, y - 5, 2.4], [100, y - 11, 0.8]], 1.2, 7, wall);
  }
  r.pair([[122, 2, 6], [122, 126, 6]], 1.1, 4, wall);
  s.all((k, x, y) => {
    if (r.high[k] > 3) { s.ramp[k] = rampOf('brown'); s.tone[k] = 0.6; } else if (r.high[s.at(x - 2, y - 3)] > 3) s.tone[k] -= 0.12;
  });
  r.rough(cloud(128, 128, 16, 16, 543, 2), 1.4).onto(s, { light: 0.32, steep: 0.6, hollow: 0.04, reach: 3 });
  // A burning slit where the leaves meet, seen between the bones.
  for (let y = 0; y < 128; y++) {
    const wide = 1 + Math.round(chance(0, y >> 2, 545) * 1.6);
    for (let d = -5; d <= 6; d++) {
      const k = s.at(63 + d, y);
      if (r.high[k] > 3) continue;
      const off = d < 0 ? -d : d - 1;
      if (off < wide) { s.ramp[k] = rampOf('bass'); s.tone[k] = off === 0 ? 1 : 0.72; } else { s.ramp[k] = rampOf('red'); s.tone[k] = 0.42 - (off - wide) * 0.06; }
    }
  }
  for (const [x, y] of [[14, 30], [110, 30], [14, 72], [110, 72], [14, 114], [110, 114]]) s.run(x, y, 20, 3, 'red', 0.06, y);
  s.grime(20, 0.12, cloud(128, 128, 9, 3, 546, 2));
  return s.grit(0.03, 547, 0.015).done();
}
