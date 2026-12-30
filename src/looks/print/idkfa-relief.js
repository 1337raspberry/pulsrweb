// Carving for the corridor game's stone and flesh: shapes laid over one another into a relief, a
// height for every pixel, which idkfa-paint.js then lights. It wraps round at the edges as the
// pictures do.
import { chance, clamp, cloud, lightOn, rampOf, soften } from './idkfa-paint.js';

const wrap = (x, n) => x & (n - 1);

export function createRelief(w, h, ground = 0) {
  const high = new Float32Array(w * h).fill(ground);

  // Calls `shape(x, y)` for a box of pixels and keeps the higher of what it gives and what is there.
  function raise(x0, y0, x1, y1, shape, sunk) {
    for (let x = Math.floor(x0); x <= Math.ceil(x1); x++) {
      const c = wrap(x, w) * h;
      for (let y = Math.floor(y0); y <= Math.ceil(y1); y++) {
        const v = shape(x, y);
        if (v === null) continue;
        const k = c + wrap(y, h);
        if (sunk) high[k] -= v;
        else if (v > high[k]) high[k] = v;
      }
    }
  }

  const relief = {
    w, h, high,
    // A round swelling `rx` by `ry` across, `up` high, standing on the height `on`. `flat` over 1
    // makes its top flatter and its sides steeper. With `sunk` it is a hollow instead.
    dome(cx, cy, rx, ry, up, { on = 0, flat = 1, sunk = false } = {}) {
      raise(cx - rx, cy - ry, cx + rx, cy + ry, (x, y) => {
        const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
        return d >= 1 ? null : (sunk ? 0 : on) + up * (1 - d ** flat) ** 0.5;
      }, sunk);
      return relief;
    },
    // A limb through `points` [x, y, radius], round, `up` high for each unit of its radius.
    limb(points, up = 1, on = 0) {
      for (let i = 0; i < points.length - 1; i++) {
        const [ax, ay, ar] = points[i];
        const [bx, by, br] = points[i + 1];
        const ex = bx - ax;
        const ey = by - ay;
        const square = ex * ex + ey * ey || 1;
        const r = Math.max(ar, br);
        raise(Math.min(ax, bx) - r, Math.min(ay, by) - r, Math.max(ax, bx) + r, Math.max(ay, by) + r, (x, y) => {
          const t = clamp(((x - ax) * ex + (y - ay) * ey) / square);
          const own = ar + (br - ar) * t;
          const d = ((x - ax - ex * t) ** 2 + (y - ay - ey * t) ** 2) / (own * own);
          return d >= 1 ? null : on + up * own * Math.sqrt(1 - d);
        });
      }
      return relief;
    },
    // The same limb with its left turned to its right about the line x = `middle`.
    pair(points, up, on, middle = (w - 1) / 2) {
      relief.limb(points, up, on);
      return relief.limb(points.map(([x, y, r]) => [middle * 2 - x, y, r]), up, on);
    },
    // Adds a field from 0 to 1, about its middle.
    rough(field, by) {
      for (let k = 0; k < high.length; k++) high[k] += (field[k] - 0.5) * by;
      return relief;
    },
    // Lays blocks `[x, y, w, h, up]` with worn edges `soft` pixels deep. `field` breaks the edges
    // up by as much as `ragged` pixels.
    blocks(list, field, { soft = 3, ragged = 3, up = 3 } = {}) {
      for (const [x, y, bw, bh, own = 0] of list) {
        for (let i = 0; i < bw; i++) {
          const c = wrap(x + i, w) * h;
          for (let j = 0; j < bh; j++) {
            const k = c + wrap(y + j, h);
            const d = Math.min(i, j, bw - 1 - i, bh - 1 - j) + (field[k] - 0.62) * ragged;
            high[k] = d <= 0 ? 0 : (d >= soft ? 1 : Math.sqrt(1 - (1 - d / soft) ** 2)) * up + own;
          }
        }
      }
      return relief;
    },
    // Lays the relief's light and shade on a sheet: `light` from the slope, `hollow` darkens what
    // lies lower than what is round about it.
    onto(sheet, { light = 0.3, steep = 1, hollow = 0.05, reach = 3 } = {}) {
      const lit = lightOn(high, w, h, steep);
      const about = soften(high, w, h, reach);
      for (let k = 0; k < high.length; k++) {
        const low = high[k] - about[k];
        sheet.tone[k] += lit[k] * light + clamp(low * hollow, -0.3, 0.12);
      }
      return relief;
    },
  };
  return relief;
}

// Courses of dressed stone, each block with its own tone and its edges worn.
export function masonry(s, list, seed, { up = 3.4, ragged = 3.4, pits = 2.6, light = 0.26, differ = 0.13, kinds = null } = {}) {
  const { w, h } = s;
  const r = createRelief(w, h);
  r.blocks(list, cloud(w, h, w >> 3, h >> 3, seed, 2), { up, ragged });
  r.rough(cloud(w, h, w >> 3, h >> 3, seed + 1, 2), pits);
  list.forEach(([x, y, bw, bh], n) => s.shade(x, y, bw, bh, (chance(n, 3, seed) - 0.5) * differ));
  // `kinds` are the sorts of stone there are: [ramp, share of the blocks, how much lighter].
  list.forEach(([x, y, bw, bh], n) => {
    let c = chance(n, 5, seed);
    const kind = kinds?.find(([, share]) => { c -= share; return c < 0; });
    if (kind) s.each(x, y, bw, bh, (k) => { s.ramp[k] = rampOf(kind[0]); s.tone[k] += kind[2]; });
  });
  for (let k = 0; k < r.high.length; k++) if (r.high[k] < 0.9) s.tone[k] -= 0.14;
  r.onto(s, { light, hollow: 0.05 });
  return r;
}
