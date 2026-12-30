// The skies of the corridor game. Each is 256 wide and goes round four times, so that about one
// of it is in view at once. Its horizon is at row `HORIZON`; what is under that is seldom seen.
import { chance, clamp, cloud, createSheet, ease, lumps, rampOf } from './idkfa-paint.js';

const WIDE = 256;
const TALL = 128;
const HORIZON = 100;

// A grid of thresholds that breaks the join between two inks into a regular pattern.
const WEAVE = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((n) => (n + 0.5) / 16 - 0.5);
const weave = (x, y) => WEAVE[(x & 3) * 4 + (y & 3)];

// Paints a sky from `stops` [row, ramp, brightness], top down, with `field` pushing the bands up
// and down by `by` rows.
function wash(s, stops, field, by) {
  const ramps = stops.map(([, name]) => rampOf(name));
  s.all((k, x, y) => {
    const at = y + (field[k] - 0.5) * by;
    let i = 0;
    while (i < stops.length - 2 && at > stops[i + 1][0]) i++;
    const [from, , v] = stops[i];
    const [to, , w] = stops[i + 1];
    const t = clamp((at - from) / (to - from));
    const far = t + weave(x, y) * 0.55 > 0.5;
    s.ramp[k] = far ? ramps[i + 1] : ramps[i];
    // Two ramps differ in how light they are, so each side is drawn towards the join in its own.
    s.tone[k] = v + (w - v) * t;
  });
}

// A line of hills: for each column the row its top is at. `rough` is the share of small detail.
function ridge(middle, by, across, seed, rough = 0.5) {
  const out = new Float32Array(WIDE);
  let share = 1;
  let whole = 0;
  for (let n = across; n <= 64; n *= 2) {
    const f = lumps(WIDE, 1, n, 1, seed + n);
    for (let x = 0; x < WIDE; x++) out[x] += (1 - Math.abs(f[x] - 0.5) * 2) * share;
    whole += share;
    share *= rough;
  }
  for (let x = 0; x < WIDE; x++) out[x] = middle - (out[x] / whole - 0.5) * 2 * by;
  return out;
}

export function dusk() {
  const s = createSheet(WIDE, TALL, 'steel', 0.4);
  const drift = cloud(WIDE, TALL, 4, 10, 901, 3);
  wash(s, [[0, 'steel', 0.3], [26, 'steel', 0.52], [50, 'grey', 0.5], [68, 'skin', 0.5], [82, 'skin', 0.68], [94, 'fire', 0.72], [128, 'fire', 0.6]], drift, 16);
  // Long streaks of cloud, lit from under by the last of the sun.
  const streak = cloud(WIDE, TALL, 3, 16, 903, 4);
  s.all((k, x, y) => {
    if (y > 92) return;
    const c = streak[k] + ease(0, 60, y) * 0.03 + weave(x, y) * 0.035;
    const under = streak[s.at(x, y + 2)];
    if (c < 0.55) return;
    const thick = clamp((c - 0.55) * 7);
    if (under < 0.545) { s.ramp[k] = rampOf(y > 46 ? 'fire' : 'skin'); s.tone[k] = y > 46 ? 0.58 : 0.5; } else { s.ramp[k] = rampOf(y > 62 ? 'pink' : y > 38 ? 'grey' : 'steel'); s.tone[k] = (y > 62 ? 0.36 : y > 38 ? 0.34 : 0.36) - thick * 0.12; }
  });
  // Three ranges of mountains, the farthest the palest, each with a lit and a shaded side.
  for (const [middle, by, across, seed, name, v, lit, cut] of [[78, 19, 8, 911, 'steel', 0.46, 0.13, 0.6], [89, 15, 8, 921, 'steel', 0.26, 0.09, 0.62], [99, 10, 16, 931, 'olive', 0.1, 0.06, 0.6]]) {
    const top = ridge(middle, by, across, seed, cut);
    const rough = cloud(WIDE, TALL, 32, 12, seed + 2, 3);
    for (let x = 0; x < WIDE; x++) {
      for (let y = Math.round(top[x]); y < TALL; y++) {
        const k = s.at(x, y);
        // The slope a little way down is the slope of the ridge line beside it.
        const lean = top[(x + 3 + ((y - top[x]) >> 1)) % WIDE] - top[(x + WIDE - 2 + ((y - top[x]) >> 1)) % WIDE];
        s.ramp[k] = rampOf(name);
        s.tone[k] = v + clamp(lean * 0.12 + (rough[k] - 0.5) * 1.6, -1, 1) * lit;
        if (y < top[x] + 1) s.tone[k] += lit;
        // Mist lies between the ranges.
        if (name === 'steel') s.tone[k] += ease(top[x] + 6, 112, y) * 0.24 + weave(x, y) * 0.04;
      }
    }
  }
  return s.done({ turns: 4 });
}

export function night() {
  const s = createSheet(WIDE, TALL, 'blue', 0.1);
  const drift = cloud(WIDE, TALL, 5, 6, 941, 4);
  wash(s, [[0, 'steel', 0], [34, 'blue', 0.08], [62, 'blue', 0.2], [82, 'purple', 0.3], [98, 'purple', 0.52], [128, 'pink', 0.4]], drift, 30);
  for (let n = 0; n < 90; n++) {
    const x = Math.floor(chance(n, 0, 943) * WIDE);
    const y = Math.floor(chance(n, 1, 943) ** 1.3 * 66);
    const c = chance(n, 2, 943);
    if (drift[s.at(x, y)] > 0.56) continue;
    s.dot(x, y, 0.35 + c * 0.55, 'steel');
    if (c > 0.93) s.dot(x + 1, y, 0.5, 'steel').dot(x - 1, y, 0.5, 'steel').dot(x, y + 1, 0.5, 'steel').dot(x, y - 1, 0.5, 'steel');
  }
  // The city, in three ranks. Low wide blocks burn with the bass, towers with the middle, and
  // the tallest with the treble, so the skyline plays the music.
  const ranks = [
    { seed: 951, foot: HORIZON + 4, low: 12, high: 42, thin: 7, wide: 15, name: 'blue', v: 0.05, share: 0.34, lamps: ['treble', 'mid'] },
    { seed: 961, foot: HORIZON + 6, low: 8, high: 31, thin: 9, wide: 20, name: 'steel', v: 0.09, share: 0.42, lamps: ['mid', 'mid', 'treble', 'bass'] },
    { seed: 971, foot: HORIZON + 10, low: 5, high: 17, thin: 14, wide: 30, name: 'steel', v: 0, share: 0.5, lamps: ['bass', 'bass', 'mid'] },
  ];
  for (const { seed, foot, low, high, thin, wide, name, v, share, lamps } of ranks) {
    let x = 0;
    for (let n = 0; x < WIDE; n++) {
      const w = Math.min(WIDE - x, Math.round(thin + chance(n, 0, seed) * (wide - thin)));
      // A few much taller than the rest, in the middle of the picture more than at its ends.
      const rise = chance(n, 1, seed) ** 1.8 * (0.55 + 0.45 * Math.sin((x / WIDE) * Math.PI * 4 + seed));
      const tall = Math.round(low + rise * (high - low) * 1.5);
      const top = foot - tall;
      const gap = chance(n, 2, seed) < 0.3 ? 2 : 0;
      s.box(x, top, w - gap, TALL - top, name, v).shade(x, top, 1, TALL - top, 0.09).shade(x, top, w - gap, 1, 0.1);
      const cap = chance(n, 3, seed);
      if (cap < 0.3) s.box(x + 2, top - 3, Math.max(2, w - gap - 4), 3, name, v);
      if (cap > 0.6 && tall > high * 0.6) s.box(x + (w >> 1), top - 8, 1, 8, name, v + 0.1).dot(x + (w >> 1), top - 9, 1, 'treble');
      const lamp = lamps[Math.floor(chance(n, 4, seed) * lamps.length)];
      // Rows of windows, whole floors of them dark or lit together.
      for (let y = top + 2; y < Math.min(foot + 6, TALL) - 1; y += 3) {
        const floor = chance(n, y, seed + 1);
        for (let i = 2; i < w - gap - 1; i += 2) {
          const c = chance(x + i, y, seed + 2);
          if (c > share * (floor < 0.3 ? 0.3 : floor > 0.85 ? 2 : 1)) continue;
          s.dot(x + i, y, 0.62 + c * 0.8, lamp);
          if (floor > 0.6) s.dot(x + i, y + 1, 0.45 + c * 0.5, lamp);
        }
      }
      x += w;
    }
  }
  return s.done({ turns: 4 });
}

export function hell() {
  const s = createSheet(WIDE, TALL, 'red', 0.2);
  // Smoke that rolls over itself: noise read at places moved about by other noise.
  const a = cloud(WIDE, TALL, 5, 5, 981, 3);
  const b = cloud(WIDE, TALL, 5, 5, 982, 3);
  const c = cloud(WIDE, TALL, 6, 7, 983, 4);
  const boil = new Float32Array(WIDE * TALL);
  s.all((k, x, y) => { boil[k] = 1 - Math.abs(c[s.at(Math.round(x + (a[k] - 0.5) * 90), Math.round(y + (b[k] - 0.5) * 60))] - 0.5) * 3.4; });
  s.all((k, x, y) => {
    const edge = boil[s.at(x - 1, y - 2)];
    const v = boil[k] * 0.42 + ease(20, 100, y) * 0.3 + (boil[k] - edge) * 1.1 + weave(x, y) * 0.05;
    if (v > 0.74) { s.ramp[k] = rampOf('fire'); s.tone[k] = 0.3 + (v - 0.74) * 1.5; } else s.tone[k] = 0.04 + v * 0.62;
  });
  // Peaks like broken teeth, the near ones black, with a burning edge.
  for (const [middle, by, across, seed, v] of [[84, 24, 16, 991, 0.1], [97, 17, 16, 995, 0]]) {
    const top = ridge(middle, by, across, seed, 0.55);
    const rough = cloud(WIDE, TALL, 32, 16, seed + 1, 2);
    for (let x = 0; x < WIDE; x++) {
      for (let y = Math.round(top[x]); y < TALL; y++) {
        const k = s.at(x, y);
        const beside = x + ((y - top[x]) >> 1);
        const lean = top[(beside + 2) % WIDE] - top[(beside + WIDE - 2) % WIDE];
        s.ramp[k] = rampOf('red');
        s.tone[k] = v + clamp(lean * 0.03 + (rough[k] - 0.5) * 0.3, -0.05, 0.1) + (y < top[x] + 1 ? 0.22 : 0);
      }
    }
  }
  return s.done({ turns: 4 });
}
