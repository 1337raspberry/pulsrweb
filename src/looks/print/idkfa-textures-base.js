// The walls of the corridor game's base: steel plate, panels, pipes, machines and lamps.
import { chance, cloud, createSheet, rampOf } from './idkfa-paint.js';

// Sets out plates `[x, y, w, h, tone, look]` on a sheet, each a little off its neighbours in tone,
// with a raised edge and a bolt in every corner. `look`: 0 plain, 1 with its middle sunk.
function plates(s, list, { edge = 0.2, bolts = 0.2, seed = 0, inset = 4 } = {}) {
  list.forEach(([x, y, w, h, by = 0, look = 0], n) => {
    s.shade(x, y, w, h, by + (chance(n, 1, seed) - 0.5) * 0.09);
    s.bevel(x, y, w, h, 2, edge);
    if (look === 1) {
      s.shade(x + 7, y + 7, w - 14, h - 14, -0.06);
      s.bevel(x + 7, y + 7, w - 14, h - 14, 1, -edge);
    }
    if (bolts > 0) {
      for (const bx of [x + inset, x + w - inset - 2]) {
        for (const by2 of [y + inset, y + h - inset - 2]) s.bolt(bx, by2, 2, bolts);
      }
    }
  });
}

// Rust running from the bolts of plates set out as above, from some of them only.
function weep(s, list, seed, { long = 26, by = 0.07, often = 0.45, inset = 4 } = {}) {
  list.forEach(([x, y, w, h], n) => {
    [x + inset + 1, x + w - inset - 1].forEach((bx, i) => {
      const c = chance(n, i, seed);
      if (c < often) s.run(bx, y + inset + 2, Math.round(long * (0.4 + c / often)), 2, 'rust', by, seed + n);
    });
    if (chance(n, 5, seed) < often) s.run(x + w * chance(n, 6, seed), y + h, Math.round(long * 0.9), 3, 'brown', by * 0.8, seed + n);
  });
}

const PLATE = [
  [0, 14, 48, 66, 0.02], [48, 14, 80, 34, -0.02], [48, 48, 32, 32, -0.05, 1], [80, 48, 48, 32, 0.03],
  [0, 88, 64, 32, -0.03], [64, 88, 64, 32, 0.01],
];

function plateGround(seed) {
  const s = createSheet(128, 128, 'grey', 0.47);
  s.vary(cloud(128, 128, 4, 3, seed, 3), 0.07);
  // A channel along the top with a cable in it, and a rib with bolts across the middle.
  s.shade(0, 0, 128, 14, -0.17).bevel(0, 0, 128, 14, 1, -0.16);
  s.shade(0, 5, 128, 1, 0.2).shade(0, 6, 128, 2, 0.1).shade(0, 8, 128, 1, -0.08);
  for (const x of [20, 84]) s.box(x, 3, 5, 8, 'grey', 0.42).bevel(x, 3, 5, 8, 1, 0.16);
  s.shade(0, 80, 128, 8, 0.05).bevel(0, 80, 128, 8, 2, 0.16);
  for (let x = 6; x < 128; x += 16) s.bolt(x, 83, 2, 0.2);
  // The kick plate at the foot.
  s.shade(0, 120, 128, 8, -0.15).bevel(0, 120, 128, 8, 1, 0.12);
  return s;
}

export function plate() {
  const s = plateGround(3);
  plates(s, PLATE, { seed: 4 });
  // A small hatch with a handle on the tall plate.
  s.shade(12, 34, 24, 26, 0.03).bevel(12, 34, 24, 26, 1, 0.15).seam(11, 60, 26);
  s.box(29, 44, 3, 8, 'grey', 0.2).shade(29, 44, 1, 8, 0.35);
  weep(s, PLATE, 11);
  s.patch(cloud(128, 128, 14, 2, 7, 3), 0.56, 0.8, -0.13);
  s.grime(40, 0.13, cloud(128, 128, 9, 3, 8, 2), 'brown', 2);
  return s.grit(0.028, 6).done();
}

export function plateworn() {
  const s = plateGround(23);
  const list = [[0, 14, 64, 34, 0], [0, 48, 64, 32, -0.03], [64, 14, 64, 66, 0.02], [0, 88, 40, 32, 0.02], [40, 88, 48, 32, -0.05, 1], [88, 88, 40, 32, 0]];
  plates(s, list, { seed: 9 });
  // One plate is torn off, and the pipes behind it show.
  s.box(74, 24, 44, 46, 'grey', 0.1);
  for (const [x, wide] of [[78, 7], [88, 4], [95, 10], [108, 5]]) {
    s.each(x, 24, wide, 46, (k, i) => { s.tone[k] = 0.16 + 0.3 * Math.sin(((i + 1.2) / (wide + 1)) * 2.6); });
    s.shade(x, 24, wide, 5, -0.14);
  }
  s.box(76, 44, 40, 4, 'rust', 0.3).bevel(76, 44, 40, 4, 1, 0.2);
  const torn = (i, seed) => Math.round(chance(i >> 2, 1, seed) * 4 + chance(i, 2, seed) * 1.5);
  for (let i = 0; i < 44; i++) {
    for (let d = 0; d < torn(i, 3); d++) s.dot(74 + i, 24 + d, 0.5 - d * 0.03, 'grey');
    for (let d = 0; d < torn(i, 4); d++) s.dot(74 + i, 69 - d, 0.62 - d * 0.08, 'grey');
  }
  for (let i = 0; i < 46; i++) {
    for (let d = 0; d < torn(i, 5); d++) s.dot(74 + d, 24 + i, 0.45, 'grey');
    for (let d = 0; d < torn(i, 6); d++) s.dot(117 - d, 24 + i, 0.6 - d * 0.05, 'grey');
  }
  const rot = cloud(128, 128, 5, 4, 31, 4);
  s.patch(rot, 0.6, 0.76, -0.1, 'rust', 5).patch(cloud(128, 128, 14, 2, 33, 3), 0.55, 0.8, -0.13);
  weep(s, list, 14, { long: 40, by: 0.09, often: 0.7 });
  s.grime(48, 0.15, cloud(128, 128, 9, 3, 18, 2), 'brown', 4);
  // Scrapes where something was dragged along.
  for (let n = 0; n < 7; n++) {
    const x = 6 + n * 5;
    s.shade(x, 58 + (n % 3) * 3, 9 + n, 1, 0.12).shade(x + 1, 59 + (n % 3) * 3, 9 + n, 1, -0.1);
  }
  return s.grit(0.035, 16, 0.02).done();
}

function panelGround(stripe) {
  const s = createSheet(128, 128, 'grey', 0.55);
  s.vary(cloud(128, 128, 3, 4, 41, 3), 0.05);
  // Tall panels, a wide one between two narrow, each with a sunk field.
  const tall = [[0, 0, 64, 96], [64, 0, 32, 96], [96, 0, 32, 96]];
  tall.forEach(([x, y, w, h], n) => {
    s.shade(x, y, w, h, [0, -0.05, 0.02][n]).bevel(x, y, w, h, 1, 0.16);
    s.shade(x + 4, y + 5, w - 8, h - 10, -0.05).bevel(x + 4, y + 5, w - 8, h - 10, 2, -0.13);
  });
  // The sunk fields are painted drab.
  for (const [x, y, w, h] of tall) s.each(x + 6, y + 7, w - 12, h - 14, (k) => { s.ramp[k] = rampOf('olive'); s.tone[k] += 0.1; });
  // On the wide one a raised plate with cut corners.
  s.shade(12, 13, 40, 34, 0.08).bevel(12, 13, 40, 34, 2, 0.15);
  for (let i = 0; i < 5; i++) {
    s.shade(12, 13 + i, 5 - i, 1, -0.2).shade(51 - 4 + i, 13 + i, 5 - i, 1, -0.2);
  }
  // Slots to breathe through.
  for (let y = 56; y < 84; y += 5) s.shade(14, y, 36, 2, -0.24).shade(14, y + 2, 36, 1, 0.13);
  for (const x of [73, 105]) {
    s.shade(x, 14, 14, 8, -0.2).bevel(x, 14, 14, 8, 1, -0.16);
    s.shade(x, 62, 14, 1, -0.2).shade(x, 63, 14, 1, 0.1);
    s.bolt(x + 1, 74, 2).bolt(x + 11, 74, 2);
  }
  // A strong skirting with a rail over it.
  s.shade(0, 96, 128, 32, -0.12);
  s.shade(0, 96, 128, 5, 0.14).bevel(0, 96, 128, 5, 1, 0.16);
  for (const x of [0, 32, 64, 96]) s.bevel(x, 101, 32, 27, 2, 0.13);
  for (let x = 14; x < 128; x += 32) s.bolt(x, 108, 3, 0.16);
  if (stripe) {
    const worn = cloud(128, 128, 8, 8, 47, 4);
    s.dye((k, x, y) => (y >= 26 && y < 40 && y !== 35 && y !== 36 && worn[k] <= 0.6 ? 'blue' : null));
    s.all((k) => { if (s.ramp[k] === rampOf('blue')) s.tone[k] = s.tone[k] * 0.6 + 0.02; });
  }
  s.run(20, 50, 40, 2, 'brown', 0.06, 2).run(47, 50, 30, 3, 'brown', 0.05, 5).run(75, 77, 24, 2, 'rust', 0.08, 3).run(117, 77, 20, 2, 'rust', 0.08, 4);
  s.run(90, 24, 50, 3, 'brown', 0.05, 7).run(37, 101, 25, 3, 'brown', 0.07, 8);
  s.grime(38, 0.13, cloud(128, 128, 10, 3, 44, 2), 'brown', 6);
  return s.grit(0.022, 26, 0.008).done();
}
export const panel = () => panelGround(false);
export const panelstripe = () => panelGround(true);

// Upright pipes `[x, w, tone, ramp]`, round, lit from the left.
function upright(s, list, y = 0, h = s.h) {
  for (const [x, w, v, name] of list) {
    s.shade(x + w, y, 2, h, -0.12);
    s.each(x, y, w, h, (k, i) => {
      const t = (i + 0.5) / w;
      s.ramp[k] = rampOf(name);
      s.tone[k] = v * (0.42 + 0.95 * Math.exp(-(((t - 0.3) / 0.27) ** 2)) + (t > 0.9 ? 0.12 : 0));
    });
  }
}

export function pipes() {
  const s = createSheet(64, 128, 'grey', 0.16);
  s.vary(cloud(64, 128, 4, 8, 51, 2), 0.05);
  upright(s, [[1, 14, 0.5, 'grey'], [18, 7, 0.32, 'rust'], [27, 7, 0.32, 'rust'], [37, 16, 0.5, 'olive'], [56, 6, 0.45, 'steel']]);
  // Collars, at a different height on each pipe.
  for (const [x, w, y, name] of [[0, 16, 20, 'grey'], [0, 16, 92, 'grey'], [17, 9, 50, 'rust'], [26, 9, 58, 'rust'], [36, 18, 34, 'olive'], [36, 18, 106, 'olive'], [55, 8, 76, 'steel']]) {
    for (let i = 0; i < w; i++) {
      const v = (name === 'rust' ? 0.2 : 0.3) + 0.36 * Math.exp(-((((i + 0.5) / w - 0.3) / 0.3) ** 2));
      for (let j = 0; j < 7; j++) s.dot(x + i, y + j, v + (j === 0 ? 0.16 : j === 6 ? -0.2 : 0), name);
      s.shade(x + i, y + 7, 1, 2, -0.14);
    }
    s.bolt(x + 2, y + 2, 2).bolt(x + w - 4, y + 2, 2, 0.14);
  }
  // Brackets that hold them all to the wall.
  for (const y of [4, 68]) {
    s.box(0, y, 64, 5, 'grey', 0.36).bevel(0, y, 64, 5, 1, 0.2).shade(0, y + 5, 64, 2, -0.13);
    for (let x = 15; x < 64; x += 20) s.bolt(x, y + 1, 2);
  }
  s.run(8, 28, 34, 3, 'rust', 0.1, 1).run(4, 100, 26, 3, 'rust', 0.12, 2).run(44, 42, 25, 4, 'brown', 0.1, 3).run(47, 114, 14, 5, 'brown', 0.1, 4).run(59, 84, 30, 2, 'rust', 0.1, 6);
  return s.grit(0.03, 52, 0.012).done();
}

export function vent() {
  const s = createSheet(64, 128, 'grey', 0.42);
  s.vary(cloud(64, 128, 3, 6, 61, 3), 0.06).bevel(0, 0, 64, 128, 2, 0.15);
  for (const [y, h] of [[8, 76], [92, 28]]) {
    s.shade(6, y - 1, 52, h + 2, 0.05).bevel(6, y - 1, 52, h + 2, 1, 0.14);
    s.box(10, y + 3, 44, h - 6, 'grey', 0.05);
    // Slats lean outwards: each catches the light on its lip and is lost in shadow under it.
    for (let j = 0; j < h - 8; j += 6) {
      s.box(10, y + 3 + j, 44, 1, 'grey', 0.6).box(10, y + 4 + j, 44, 1, 'grey', 0.44).box(10, y + 5 + j, 44, 1, 'grey', 0.33).box(10, y + 6 + j, 44, 1, 'grey', 0.2);
    }
    s.shade(10, y + 3, 3, h - 6, -0.16).shade(31, y + 3, 1, h - 6, 0.16).shade(32, y + 3, 1, h - 6, -0.15);
    for (const x of [7, 55]) for (const by of [y, y + h - 3]) s.bolt(x, by, 2);
  }
  s.patch(cloud(64, 128, 6, 5, 63, 4), 0.64, 0.78, -0.07, 'rust', 7).patch(cloud(64, 128, 7, 2, 65, 3), 0.55, 0.8, -0.13);
  s.run(12, 84, 24, 3, 'rust', 0.1, 1).run(50, 85, 30, 2, 'rust', 0.1, 2).run(30, 84, 12, 4, 'brown', 0.08, 3);
  s.grime(30, 0.1, cloud(64, 128, 6, 3, 64, 2), 'brown', 6);
  return s.grit(0.028, 62).done();
}

// A tube up the wall behind a cage, as two pictures of the same wall: `dark` with the tube out, and
// `lit` with all of it burning and its light on the plates either side.
export function lightstrip() {
  const s = createSheet(64, 128, 'grey', 0.36);
  s.vary(cloud(64, 128, 3, 5, 71, 3), 0.05);
  for (const y of [0, 64]) s.bevel(0, y, 15, 64, 2, 0.14).bevel(49, y, 15, 64, 2, 0.14);
  s.box(15, 0, 34, 128, 'grey', 0.2).bevel(15, 0, 34, 128, 2, 0.16);
  s.box(19, 3, 26, 122, 'grey', 0.05);
  for (const y of [4, 68]) for (const x of [4, 57]) s.bolt(x, y, 2);
  s.run(5, 71, 30, 2, 'rust', 0.08, 1).run(58, 7, 36, 2, 'rust', 0.08, 2);
  s.grime(34, 0.12, cloud(64, 128, 6, 3, 74, 2), 'brown', 6).grit(0.025, 72);
  // The tube's glass, dark but for the shine down one side of it.
  const glass = [0.04, 0.08, 0.14, 0.32, 0.34, 0.16, 0.1, 0.08, 0.06, 0.06, 0.06, 0.06, 0.06, 0.06, 0.08, 0.12, 0.16, 0.1, 0.06, 0.02];
  glass.forEach((v, i) => s.box(22 + i, 5, 1, 118, 'steel', v));
  // The cage's hoops, which the light goes by as it climbs.
  const hoops = () => {
    for (let y = 14; y < 120; y += 20) s.box(18, y, 28, 3, 'grey', 0.4).shade(18, y, 28, 1, 0.24).shade(18, y + 2, 28, 1, -0.2);
  };
  hoops();
  const dark = s.done();
  for (let i = 0; i < 20; i++) s.box(22 + i, 5, 1, 118, 'mid', 0.3 + 0.48 * Math.exp(-(((i - 8) / 6.5) ** 2)));
  s.all((k, x) => { const d = Math.abs(x - 31.5); if (d > 12) s.tone[k] += 0.2 * Math.exp(-(d - 12) / 7); });
  hoops();
  return { dark, lit: s.done() };
}

export function doortech() {
  const s = createSheet(128, 128, 'steel', 0.6);
  s.vary(cloud(128, 128, 3, 4, 81, 3), 0.04);
  s.bevel(0, 0, 128, 128, 3, 0.14);
  // Two leaves that meet along a stepped seam.
  const seam = (y) => (y < 40 ? 64 : y < 52 ? 64 - (y - 40) : y < 82 ? 52 : y < 94 ? 52 + (y - 82) : 64);
  for (const [x, w] of [[8, 38], [82, 38]]) {
    s.shade(x, 10, w, 24, -0.06).bevel(x, 10, w, 24, 2, -0.15);
    s.shade(x, 98, w, 20, -0.06).bevel(x, 98, w, 20, 2, -0.15);
    for (let i = 0; i < 4; i++) s.shade(x + 5, 102 + i * 4, w - 10, 1, -0.2).shade(x + 5, 103 + i * 4, w - 10, 1, 0.14);
  }
  // Ribs across the middle, broken by the lock.
  for (const y of [42, 60, 78]) s.shade(4, y, 120, 9, 0.07).bevel(4, y, 120, 9, 2, 0.16).shade(4, y + 9, 120, 2, -0.12);
  s.box(74, 46, 30, 36, 'grey', 0.36).bevel(74, 46, 30, 36, 2, 0.18).box(79, 51, 20, 26, 'grey', 0.14).bevel(79, 51, 20, 26, 1, -0.2);
  for (let i = 0; i < 3; i++) s.box(82, 54 + i * 8, 14, 4, 'treble', 0.92).box(82, 57 + i * 8, 14, 1, 'treble', 0.55);
  for (let y = 0; y < 128; y++) {
    const x = seam(y);
    s.dot(x, y, 0.06).dot(x + 1, y, 0.02).dot(x - 1, y, s.tone[s.at(x - 1, y)] - 0.14).dot(x + 2, y, s.tone[s.at(x + 2, y)] + 0.16);
  }
  for (const x of [5, 121]) for (const y of [5, 36, 91, 121]) s.bolt(x, y, 3, 0.16);
  // Paint in slanting stripes along the foot of the ribs, mostly worn away.
  const worn = cloud(128, 128, 12, 12, 83, 3);
  s.dye((k, x, y) => (y > 61 && y < 68 && x < 48 && x > 5 && worn[k] < 0.6 ? 'gold' : null));
  s.each(6, 62, 42, 6, (k, i, j) => { if (((i + j) & 15) > 8) s.tone[k] = 0.12; else s.tone[k] += 0.06; });
  s.run(6, 40, 40, 2, 'rust', 0.09, 1).run(122, 40, 50, 2, 'rust', 0.09, 2).run(30, 87, 28, 3, 'brown', 0.07, 3).run(110, 87, 34, 3, 'brown', 0.07, 4).run(84, 84, 20, 3, 'brown', 0.06, 8);
  s.grime(26, 0.1, cloud(128, 128, 10, 3, 84, 2), 'brown', 6);
  return s.grit(0.025, 82, 0.01).done();
}

export function doorframe() {
  const s = createSheet(64, 128, 'grey', 0.34);
  // Four of them side by side, since the side of a doorway is seldom more than 16 deep.
  for (let x = 0; x < 64; x += 16) {
    s.bevel(x, 0, 16, 128, 1, 0.16);
    s.box(x + 5, 0, 6, 128, 'grey', 0.1).shade(x + 11, 0, 1, 128, 0.16);
    for (let y = 2; y < 128; y += 8) s.box(x + 6, y, 4, 4, 'grey', 0.36).bevel(x + 6, y, 4, 4, 1, 0.18);
    for (let y = 8; y < 128; y += 32) s.bolt(x + 2, y, 2).bolt(x + 13, y + 16, 2);
    s.run(x + 3, 12, 40, 2, 'rust', 0.1, x).run(x + 13, 60, 50, 2, 'rust', 0.1, x + 1);
  }
  s.vary(cloud(64, 128, 4, 6, 91, 3), 0.05).grime(30, 0.12, cloud(64, 128, 6, 3, 92, 2), 'brown', 3);
  return s.grit(0.03, 93).done();
}

export function support() {
  const s = createSheet(64, 128, 'grey', 0.55);
  // Two girders, each a web between two flanges, with round holes cut in it.
  for (const x of [0, 32]) {
    s.shade(x, 0, 8, 128, 0.05).bevel(x, 0, 8, 128, 2, 0.17);
    s.shade(x + 24, 0, 8, 128, -0.02).bevel(x + 24, 0, 8, 128, 2, 0.15);
    s.shade(x + 8, 0, 16, 128, -0.18).shade(x + 8, 0, 3, 128, -0.12);
    for (let y = 16; y < 128; y += 32) {
      s.each(x + 10, y - 6, 12, 12, (k, i, j) => {
        const d = Math.hypot(i - 5.5, j - 5.5);
        if (d < 4.6) s.tone[k] = 0.05 + (j > 7 ? 0.05 : 0);
        else if (d < 6) s.tone[k] += (i + j - 11) * 0.03;
      });
      s.shade(x + 8, y + 15, 16, 2, 0.16).shade(x + 8, y + 17, 16, 1, -0.14);
    }
    for (let y = 6; y < 128; y += 16) s.bolt(x + 3, y, 2).bolt(x + 27, y, 2);
    s.run(x + 4, 8, 34, 2, 'rust', 0.1, x + 2).run(x + 28, 56, 40, 2, 'rust', 0.1, x + 3).run(x + 16, 86, 30, 4, 'rust', 0.08, x + 4);
  }
  s.vary(cloud(64, 128, 4, 6, 95, 3), 0.06).grime(40, 0.16, cloud(64, 128, 6, 3, 96, 2), 'brown', 3);
  return s.grit(0.028, 97).done();
}

export function hazard() {
  const s = createSheet(64, 128, 'gold', 0.52);
  s.all((k, x, y) => {
    const at = (x + y) & 31;
    if (at >= 16) { s.tone[k] = 0.16; s.ramp[k] = rampOf('grey'); }
  });
  const worn = cloud(64, 128, 6, 12, 101, 4);
  s.patch(worn, 0.56, 0.6, 0, 'grey', 3);
  s.all((k) => { if (worn[k] > 0.585) s.tone[k] = 0.36 + (worn[k] - 0.58) * 0.5; });
  s.vary(cloud(64, 128, 3, 6, 102, 3), 0.09).bevel(0, 0, 64, 64, 2, 0.16).bevel(0, 64, 64, 64, 2, 0.16);
  for (const y of [4, 57, 68, 121]) for (const x of [4, 58]) s.bolt(x, y, 2);
  s.run(5, 8, 34, 2, 'rust', 0.12, 1).run(59, 71, 40, 2, 'rust', 0.12, 2).run(30, 64, 30, 3, 'brown', 0.1, 3);
  s.grime(36, 0.18, cloud(64, 128, 6, 3, 103, 2), 'brown', 3);
  return s.grit(0.035, 104, 0.02).done();
}

// A box on the wall with a lever in it, and a small lamp over that.
export function switchbox() {
  const s = createSheet(64, 128, 'grey', 0.46);
  s.vary(cloud(64, 128, 3, 6, 111, 3), 0.06);
  plates(s, [[0, 0, 64, 44], [0, 44, 64, 52, -0.03], [0, 96, 64, 32, -0.06]], { seed: 5 });
  s.shade(18, 54, 28, 34, -0.1).box(17, 52, 28, 34, 'steel', 0.6).bevel(17, 52, 28, 34, 2, 0.2);
  s.box(24, 64, 14, 18, 'grey', 0.12).bevel(24, 64, 14, 18, 1, -0.22);
  s.box(29, 66, 4, 14, 'grey', 0.04);
  s.box(26, 68, 10, 5, 'red', 0.55).bevel(26, 68, 10, 5, 1, 0.25).shade(27, 73, 10, 2, -0.12);
  s.box(26, 57, 10, 4, 'treble', 0.95).box(26, 60, 10, 1, 'treble', 0.6);
  // The pipe its cables run down in.
  s.each(28, 86, 6, 42, (k, i) => { s.tone[k] = [0.42, 0.6, 0.52, 0.4, 0.3, 0.2][i]; });
  s.box(26, 104, 10, 4, 'grey', 0.42).bevel(26, 104, 10, 4, 1, 0.2);
  s.run(20, 86, 22, 2, 'rust', 0.1, 1).run(42, 86, 32, 2, 'rust', 0.1, 2);
  s.grime(34, 0.12, cloud(64, 128, 6, 3, 112, 2), 'brown', 3);
  return s.grit(0.028, 113).done();
}
