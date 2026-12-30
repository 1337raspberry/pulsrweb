// Painting tools for the corridor game's walls and floors. A picture is painted on a sheet: for
// every pixel a brightness (0 to 1) and which of the palette's ramps it is mixed from. Panels,
// seams and bolts are drawn first and wear is laid over them, and only at the end is each pixel
// turned into the one ink it is nearest to. Everything wraps round at the edges, so that a
// picture repeats without a seam.
//
// Carved and grown things (stone, rock, flesh) are worked out as a relief first, a height for
// every pixel, and lit from above and to the left as everything else here is.
import { RAMP } from './idkfa-palette.js';

const NAMES = Object.keys(RAMP);
const NUMBER = Object.fromEntries(NAMES.map((name, i) => [name, i]));
// What a sheet's `ramp` holds for the ramp `name`.
export const rampOf = (name) => NUMBER[name];
// Ramps from here on are lamps, which dirt and grit leave alone.
const FIRST_LAMP = NUMBER.bass;
// How much darker a stain of each ramp lies than what it is on, over and above the rest: bright
// rust reads as paint.
const SINKS = { rust: 0.13, green: 0.12, red: 0.2 };

// A number from 0 to 1 that is always the same for the same three.
export function chance(x, y, seed = 0) {
  let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 1274126177);
  n = Math.imul(n ^ (n >>> 13), 1103515245);
  n = Math.imul(n ^ (n >>> 16), 1540483477);
  return ((n ^ (n >>> 15)) >>> 0) / 4294967296;
}

export const clamp = (x, low = 0, high = 1) => (x < low ? low : x > high ? high : x);
export const mix = (a, b, t) => a + (b - a) * t;
export const ease = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
// A place round the edge of a sheet, whose sizes are powers of two.
const wrap = (x, n) => x & (n - 1);

// Smooth noise from 0 to 1 over `w` by `h` pixels, `across` by `down` lumps in it.
export function lumps(w, h, across, down, seed = 0) {
  const out = new Float32Array(w * h);
  const rows = new Float32Array(h);
  const row = new Int32Array(h);
  for (let y = 0; y < h; y++) {
    const v = (y * down) / h;
    row[y] = v | 0;
    const f = v - row[y];
    rows[y] = f * f * (3 - 2 * f);
  }
  const left = new Float32Array(down + 1);
  const right = new Float32Array(down + 1);
  let was = -1;
  for (let x = 0; x < w; x++) {
    const u = (x * across) / w;
    const i = u | 0;
    const f = u - i;
    const fx = f * f * (3 - 2 * f);
    if (i !== was) {
      was = i;
      for (let j = 0; j <= down; j++) {
        left[j] = chance(i, j % down, seed);
        right[j] = chance((i + 1) % across, j % down, seed);
      }
    }
    for (let y = 0; y < h; y++) {
      const j = row[y];
      const a = left[j] + (right[j] - left[j]) * fx;
      const b = left[j + 1] + (right[j + 1] - left[j + 1]) * fx;
      out[x * h + y] = a + (b - a) * rows[y];
    }
  }
  return out;
}

// The noise worked out so far, by its size and lumps, until `forgetNoise` lets it go.
const kept = new Map();
export const forgetNoise = () => kept.clear();

// Noise of several sizes laid over one another, 0 to 1 about a middle of a half. Working it out is
// most of the cost of painting, so each sort is worked out once, and another `seed` is the same
// noise begun from another place.
export function cloud(w, h, across, down, seed = 0, layers = 3) {
  const key = `${w} ${h} ${across} ${down} ${layers}`;
  let whole = kept.get(key);
  if (!whole) {
    whole = lumps(w, h, across, down, across * 31 + down);
    let share = 1;
    let sum = 1;
    for (let n = 1; n < layers; n++) {
      share *= 0.5;
      sum += share;
      const finer = lumps(w, h, across << n, down << n, across * 31 + down + n * 17);
      for (let i = 0; i < whole.length; i++) whole[i] += finer[i] * share;
    }
    for (let i = 0; i < whole.length; i++) whole[i] /= sum;
    kept.set(key, whole);
  }
  const out = new Float32Array(w * h);
  const dx = Math.floor(chance(seed, 1, 5) * w);
  const dy = Math.floor(chance(seed, 2, 5) * h);
  for (let x = 0; x < w; x++) {
    const from = ((x + dx) % w) * h;
    const to = x * h - dy;
    for (let y = dy; y < h; y++) out[to + y] = whole[from + y];
    for (let y = 0; y < dy; y++) out[to + h + y] = whole[from + y];
  }
  return out;
}

// Splits the sheet into cells about scattered points, `across` by `down` of them. Gives for each
// pixel how far it is from its cell's point (`near`), how far it is from the edge between two
// cells (`edge`), both in pixels, the cell's own number from 0 to 1 (`own`), and a height that
// makes each cell a flat face leaning its own way (`lean`). `bend`, a field from 0 to 1, pushes the
// edges about by up to `by` pixels.
export function cells(w, h, across, down, seed = 0, { bend = null, by = 0, loose = 0.8 } = {}) {
  const near = new Float32Array(w * h);
  const edge = new Float32Array(w * h);
  const own = new Float32Array(w * h);
  const lean = new Float32Array(w * h);
  const cw = w / across;
  const ch = h / down;
  // The points, with two more rows of them all round that are those from the far side, so that
  // the search below never has to ask whether it has gone over an edge.
  const long = down + 4;
  const count = (across + 4) * long;
  const px = new Float32Array(count);
  const py = new Float32Array(count);
  const numbers = new Float32Array(count);
  const tiltX = new Float32Array(count);
  const tiltY = new Float32Array(count);
  for (let i = -2; i < across + 2; i++) {
    for (let j = -2; j < down + 2; j++) {
      const pi = (i + across) % across;
      const pj = (j + down) % down;
      const n = (i + 2) * long + j + 2;
      const which = pi * down + pj;
      px[n] = (i + 0.5 + (chance(pi, pj, seed) - 0.5) * loose) * cw;
      py[n] = (j + 0.5 + (chance(pi, pj, seed + 1) - 0.5) * loose) * ch;
      numbers[n] = chance(which, 7, seed);
      tiltX[n] = chance(which, 8, seed) * 2 - 1;
      tiltY[n] = chance(which, 9, seed) * 2 - 1;
    }
  }
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) {
      const k = x * h + y;
      const push = bend ? (bend[k] - 0.5) * 2 * by : 0;
      const sx = x + push;
      const sy = y - push;
      const corner = (Math.floor(sx / cw) + 1) * long + Math.floor(sy / ch) + 1;
      let first = Infinity;
      let second = Infinity;
      let which = 0;
      for (let c = 0; c < 3; c++) {
        const from = corner + c * long;
        for (let n = from; n < from + 3; n++) {
          const dx = px[n] - sx;
          const dy = py[n] - sy;
          const d = dx * dx + dy * dy;
          if (d < first) { second = first; first = d; which = n; } else if (d < second) second = d;
        }
      }
      near[k] = Math.sqrt(first);
      edge[k] = (Math.sqrt(second) - near[k]) * 0.5;
      own[k] = numbers[which];
      lean[k] = (px[which] - sx) * tiltX[which] + (py[which] - sy) * tiltY[which];
    }
  }
  return { near, edge, own, lean };
}

// How a relief `high` (heights in pixels) is lit from above and to the left: -1 facing away to
// 1 facing the light, 0 flat. `strength` over 1 makes it steeper than it is.
export function lightOn(high, w, h, strength = 1) {
  const out = new Float32Array(w * h);
  for (let x = 0; x < w; x++) {
    const l = (x === 0 ? w - 1 : x - 1) * h;
    const r = (x === w - 1 ? 0 : x + 1) * h;
    const c = x * h;
    for (let y = 0; y < h; y++) {
      const up = y === 0 ? h - 1 : y - 1;
      const down = y === h - 1 ? 0 : y + 1;
      const s = ((high[r + y] - high[l + y]) * 0.42 + (high[c + down] - high[c + up]) * 0.58) * strength;
      out[c + y] = s / Math.sqrt(1 + s * s);
    }
  }
  return out;
}

// `field` with every pixel evened out with those up to `reach` away on each side.
export function soften(field, w, h, reach) {
  const across = new Float32Array(w * h);
  const out = new Float32Array(w * h);
  const share = 1 / (reach * 2 + 1);
  for (let y = 0; y < h; y++) {
    let sum = 0;
    for (let i = -reach; i <= reach; i++) sum += field[wrap(i, w) * h + y];
    for (let x = 0; x < w; x++) {
      across[x * h + y] = sum * share;
      sum += field[wrap(x + reach + 1, w) * h + y] - field[wrap(x - reach, w) * h + y];
    }
  }
  for (let x = 0; x < w; x++) {
    const c = x * h;
    let sum = 0;
    for (let i = -reach; i <= reach; i++) sum += across[c + wrap(i, h)];
    for (let y = 0; y < h; y++) {
      out[c + y] = sum * share;
      sum += across[c + wrap(y + reach + 1, h)] - across[c + wrap(y - reach, h)];
    }
  }
  return out;
}

// A sheet of `w` by `h` pixels to paint on, all of ramp `ground` at brightness `v`.
export function createSheet(w, h, ground, v = 0.5) {
  const tone = new Float32Array(w * h).fill(v);
  const ramp = new Uint8Array(w * h).fill(NUMBER[ground]);
  const at = (x, y) => wrap(x, w) * h + wrap(y, h);

  const sheet = {
    w, h, tone, ramp, at,

    // Every pixel of a box: `paint(k, x, y)`, x and y from the box's own corner.
    each(x, y, bw, bh, paint) {
      for (let i = 0; i < bw; i++) {
        const c = wrap(x + i, w) * h;
        for (let j = 0; j < bh; j++) paint(c + wrap(y + j, h), i, j);
      }
      return sheet;
    },
    // A box of one ink.
    box(x, y, bw, bh, name, value) {
      const n = NUMBER[name];
      for (let i = 0; i < bw; i++) {
        const c = wrap(x + i, w) * h;
        for (let j = 0; j < bh; j++) {
          const k = c + wrap(y + j, h);
          tone[k] = value;
          ramp[k] = n;
        }
      }
      return sheet;
    },
    // One pixel. Without a `name` it keeps the ramp it had.
    dot(x, y, value, name) {
      const k = at(x, y);
      tone[k] = value;
      if (name) ramp[k] = NUMBER[name];
      return sheet;
    },
    // Lightens (or darkens, below 0) a box.
    shade(x, y, bw, bh, by) {
      for (let i = 0; i < bw; i++) {
        const c = wrap(x + i, w) * h;
        for (let j = 0; j < bh; j++) tone[c + wrap(y + j, h)] += by;
      }
      return sheet;
    },
    // The edges of a box standing `deep` pixels proud of the wall, or sunk into it with `up`
    // below 0: lit along the top and left, dark along the foot and right.
    bevel(x, y, bw, bh, deep = 1, up = 0.18) {
      for (let d = 0; d < deep; d++) {
        const by = up * (1 - (d / deep) * 0.45);
        sheet.shade(x + d, y + d, bw - d * 2 - 1, 1, by);
        sheet.shade(x + d, y + d + 1, 1, bh - d * 2 - 2, by * 0.75);
        sheet.shade(x + d, y + bh - 1 - d, bw - d * 2, 1, -by * 1.1);
        sheet.shade(x + bw - 1 - d, y + d, 1, bh - d * 2 - 1, -by * 0.85);
      }
      return sheet;
    },
    // A seam between two plates: dark, with the far plate's edge catching the light.
    seam(x, y, long, upright = false, dark = 0.22) {
      if (upright) return sheet.shade(x, y, 1, long, -dark).shade(x + 1, y, 1, long, dark * 0.45);
      return sheet.shade(x, y, long, 1, -dark).shade(x, y + 1, long, 1, dark * 0.45);
    },
    // A bolt's head, 2 to 4 pixels across, with its own shadow.
    bolt(x, y, size = 2, up = 0.2) {
      sheet.shade(x + 1, y + 1, size, size, -up * 0.9);
      const v0 = tone[at(x - 1, y - 1)];
      sheet.each(x, y, size, size, (k, i, j) => {
        const c = i + j - (size - 1);
        if (size > 3 && Math.abs(i - 1.5) + Math.abs(j - 1.5) > 2.5) return;
        tone[k] = v0 + up * (c < 0 ? 1.1 : c === 0 ? 0.45 : -0.35);
      });
      return sheet;
    },
    // A stain running down from (x, y), `wide` at its head, thinning out over `long` pixels. It
    // is laid on in broken pixels of ramp `name`, and darkens what is under it by `by`.
    run(x, y, long, wide = 2, name = 'rust', by = 0.1, seed = 0) {
      const n = NUMBER[name];
      const sink = SINKS[name] ?? 0;
      for (let j = 0; j < long; j++) {
        const left = 1 - j / long;
        const lean = Math.round((chance(x, (y + j) >> 3, seed) - 0.5) * 1.2);
        const across = Math.max(1, Math.round(wide * (0.35 + left * 0.75)));
        for (let i = 0; i < across; i++) {
          const k = at(x + i + lean - (across >> 1), y + j);
          if (ramp[k] >= FIRST_LAMP) continue;
          const c = chance(x + i, (y + j) >> 1, seed + 3);
          if (c > left * 1.25) continue;
          tone[k] -= by * (0.45 + left * 0.75);
          if (c < left * 0.95 && ramp[k] !== n) { ramp[k] = n; tone[k] -= sink; }
        }
      }
      return sheet;
    },
    // Lays `by` over the whole sheet where `field` (0 to 1) is over `from`, all of it at `to`.
    // With a `name` the pixels are changed to that ramp too, broken up at the patch's edge.
    patch(field, from, to, by, name = null, seed = 0) {
      const n = name ? NUMBER[name] : 0;
      const sink = SINKS[name] ?? 0;
      for (let k = 0; k < tone.length; k++) {
        const t = (field[k] - from) / (to - from);
        if (t <= 0 || ramp[k] >= FIRST_LAMP) continue;
        const s = t > 1 ? 1 : t;
        tone[k] += by * s;
        if (name && ramp[k] !== n && chance(k, 3, seed) < s * 1.3) { ramp[k] = n; tone[k] -= sink; }
      }
      return sheet;
    },
    // Adds a field about its middle: `by` lighter at 1 and darker at 0.
    vary(field, by) {
      for (let k = 0; k < tone.length; k++) tone[k] += (field[k] - 0.5) * 2 * by;
      return sheet;
    },
    // The grit of a hand-made surface: single pixels and short dashes a little off in tone,
    // and now and then a nick.
    grit(by = 0.03, seed = 0, nicks = 0.012) {
      for (let x = 0; x < w; x++) {
        for (let y = 0; y < h; y++) {
          const c = chance(x, y, seed);
          let d = (chance(x >> 1, y, seed + 5) - 0.5) * by * 1.5 + (c - 0.5) * by;
          if (c < nicks) d -= by * 3.2;
          else if (c > 1 - nicks * 0.6) d += by * 2.6;
          const k = x * h + y;
          if (ramp[k] < FIRST_LAMP) tone[k] += d;
        }
      }
      return sheet;
    },
    // Dirt that gathers towards the foot over the last `tall` rows, with a ragged upper edge.
    // It is only for walls that stand on their floor, since it does not repeat downwards.
    grime(tall, by, field, name = null, seed = 0) {
      const n = name ? NUMBER[name] : 0;
      for (let x = 0; x < w; x++) {
        for (let y = h - tall; y < h; y++) {
          const k = x * h + y;
          const t = (y - (h - tall)) / tall + (field[k] - 0.5) * 1.3 - 0.12;
          if (t <= 0 || ramp[k] >= FIRST_LAMP) continue;
          const s = Math.min(1, t);
          tone[k] -= by * s;
          // It lies in flecks a few pixels long rather than evenly.
          if (name && chance(x >> 1, y, seed) * 0.65 + chance(x, y >> 1, seed + 1) * 0.35 < s * 0.62) ramp[k] = n;
        }
      }
      return sheet;
    },
    // A crack wandering from (x, y) for `long` pixels, mostly downwards or, with `aside`, along.
    crack(x, y, long, seed = 0, dark = 0.25, aside = false) {
      let [cx, cy] = [x, y];
      let lean = chance(x, y, seed) < 0.5 ? -1 : 1;
      for (let i = 0; i < long; i++) {
        const k = at(cx, cy);
        tone[k] -= dark * (1 - (i / long) * 0.5);
        tone[aside ? at(cx, cy + 1) : at(cx + 1, cy)] += dark * 0.3;
        const c = chance(i, x + y, seed + 9);
        if (c < 0.18) lean = -lean;
        if (aside) { cx += 1; if (c > 0.45) cy += lean; } else { cy += 1; if (c > 0.45) cx += lean; }
      }
      return sheet;
    },
    // Paints a whole sheet from a function of the pixel: `paint(k, x, y)`.
    all(paint) {
      for (let x = 0, k = 0; x < w; x++) for (let y = 0; y < h; y++, k++) paint(k, x, y);
      return sheet;
    },
    // Changes the ramp of every pixel for which `pick(k, x, y)` gives a name.
    dye(pick) {
      return sheet.all((k, x, y) => {
        const name = pick(k, x, y);
        if (name) ramp[k] = NUMBER[name];
      });
    },
    // The finished picture, each pixel the nearest ink. `turns` is a sky's.
    done(more = {}) {
      const data = new Uint8Array(w * h);
      const from = NAMES.map((name) => RAMP[name].at);
      const last = NAMES.map((name) => RAMP[name].size - 1);
      for (let k = 0; k < data.length; k++) {
        const r = ramp[k];
        const v = tone[k];
        data[k] = from[r] + Math.round((1 - (v < 0 ? 0 : v > 1 ? 1 : v)) * last[r]);
      }
      return { w, h, data, ...more };
    },
  };
  return sheet;
}
