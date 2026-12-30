// The sides of what the music pushes up and down in the corridor game, one for each sort of place.
// They hang from the edge that moves, so a head comes first and the shaft under it, and all have
// bold marks across them, or the movement would not be seen.
import { cloud, createSheet, rampOf } from './idkfa-paint.js';
import { createRelief, masonry } from './idkfa-relief.js';

// A steel head with a warning band round it, on a greased shaft with rings at every 16 rows.
export function pistonsteel() {
  const s = createSheet(64, 128, 'grey', 0.5);
  s.box(0, 24, 64, 104, 'steel', 0.3);
  s.each(6, 24, 52, 104, (k, i) => {
    const t = (i + 0.5) / 52;
    s.ramp[k] = rampOf('grey');
    s.tone[k] = 0.24 + 0.5 * Math.exp(-(((t - 0.28) / 0.17) ** 2)) + 0.13 * Math.exp(-(((t - 0.86) / 0.07) ** 2));
  });
  s.shade(0, 24, 64, 4, -0.2);
  for (let y = 36; y < 128; y += 16) s.shade(6, y, 52, 4, -0.2).shade(6, y + 4, 52, 1, 0.24);
  // Wedges painted on the shaft, pointing up.
  s.each(6, 24, 52, 104, (k, i, j) => {
    const at = (j + Math.abs(i - 25.5) * -0.8 + 64) % 32;
    if (at >= 0 && at < 8 && Math.abs(i - 25.5) < 21) { s.ramp[k] = rampOf('gold'); s.tone[k] += 0.12; }
  });
  s.box(0, 0, 64, 24, 'gold', 0.6);
  s.each(0, 6, 64, 12, (k, i, j) => { if (((i + j) & 15) < 8) { s.ramp[k] = rampOf('grey'); s.tone[k] = 0.1; } });
  s.box(0, 0, 64, 6, 'grey', 0.62).bevel(0, 0, 64, 6, 2, 0.2).box(0, 18, 64, 6, 'grey', 0.44).bevel(0, 18, 64, 6, 2, 0.2);
  for (const x of [4, 29, 57]) s.bolt(x, 20, 2);
  s.vary(cloud(64, 128, 3, 6, 771, 3), 0.07);
  s.run(14, 30, 44, 4, 'brown', 0.12, 1).run(44, 60, 50, 3, 'brown', 0.12, 2).run(30, 90, 36, 3, 'rust', 0.1, 3);
  return s.grit(0.03, 773, 0.012).done();
}

// Baulks of timber laid across one another, strapped with iron.
export function pistonwood() {
  const s = createSheet(64, 128, 'brown', 0.5);
  const grain = cloud(64, 128, 2, 32, 781, 2);
  s.vary(grain, 0.16);
  for (let y = 0; y < 128; y += 32) {
    s.shade(0, y, 64, 32, (y & 32 ? -1 : 1) * 0.05).bevel(0, y, 64, 32, 3, 0.24).shade(0, y + 31, 64, 1, -0.3);
    s.box(0, y + 11, 64, 9, 'grey', 0.26).bevel(0, y + 11, 64, 9, 2, 0.22).shade(0, y + 20, 64, 2, -0.2);
    for (const x of [6, 29, 53]) s.bolt(x, y + 14, 3, 0.24);
    s.run(20 + (y >> 3), y + 20, 12, 3, 'rust', 0.1, y);
  }
  s.crack(3, 4, 26, 3, 0.24, true).crack(30, 90, 30, 5, 0.24, true);
  return s.grit(0.035, 783, 0.015).done();
}

// A column of drums of stone with a carved band round each.
export function pistonstone() {
  const s = createSheet(64, 128, 'olive', 0.58);
  masonry(s, [0, 32, 64, 96].map((y) => [0, y, 64, 32]), 791, { up: 4, differ: 0.12, pits: 1.6 });
  const r = createRelief(64, 128);
  for (let y = 0; y < 128; y += 32) {
    s.shade(0, y + 9, 64, 14, -0.24);
    // A row of teeth, points down.
    for (let x = 8; x < 64; x += 16) r.limb([[x - 0.5, y + 11, 6], [x - 0.5, y + 20, 1.4]], 0.9);
  }
  s.all((k) => { if (r.high[k] > 0.5) s.tone[k] += 0.26; });
  r.onto(s, { light: 0.3, hollow: 0.05 });
  for (let y = 0; y < 128; y += 32) s.shade(0, y, 64, 3, 0.14).shade(0, y + 30, 64, 2, -0.24);
  s.patch(cloud(64, 128, 6, 3, 793, 3), 0.56, 0.78, -0.1);
  return s.grit(0.035, 795, 0.02).done();
}

// A backbone: a knuckle of bone at every 32 rows and ribs that close round from it.
export function pistonbone() {
  const s = createSheet(64, 128, 'red', 0.16);
  s.vary(cloud(64, 128, 4, 8, 801, 3), 0.1);
  const r = createRelief(64, 128);
  for (let y = 0; y < 128; y += 32) {
    r.pair([[36, y + 10, 5], [50, y + 6, 5.4], [66, y + 14, 4.4]], 1.2, 3, 31.5);
    r.dome(31.5, y + 12, 13, 11, 12, { on: 4, flat: 1.6 }).dome(31.5, y + 27, 7, 7, 7, { on: 3 });
    r.pair([[40, y + 24, 2.6], [50, y + 27, 1.8], [56, y + 31, 0.8]], 1.2, 3, 31.5);
  }
  s.all((k, x, y) => {
    if (r.high[k] > 3) { s.ramp[k] = rampOf('brown'); s.tone[k] = 0.68; } else if (r.high[s.at(x - 2, y - 3)] > 3) s.tone[k] -= 0.1;
  });
  r.rough(cloud(64, 128, 12, 24, 803, 2), 1.4).onto(s, { light: 0.32, steep: 0.6, hollow: 0.04, reach: 3 });
  s.patch(cloud(64, 128, 7, 3, 804, 3), 0.62, 0.8, -0.08, 'red', 2);
  return s.grit(0.03, 805, 0.012).done();
}
