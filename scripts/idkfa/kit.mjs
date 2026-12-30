// The studio the corridor game's sprites are photographed in. A figure is modelled as solid
// shapes run together (each a function giving how far a point is from it), stood under a lamp,
// seen from one side, and brought down to a few dozen pixels in the game's own 256 colours. So
// every side and every pose of a figure is the same figure, as with a clay model on a turntable.
//
// In here x is to the figure's left as it faces us (our right), y is up and z is towards us,
// all in the game's units: one to a pixel of a sprite, a grown man about 56 tall.
import { CLEAR, ink } from '../../src/looks/print/idkfa-palette.js';

// ---- shapes: each takes its sizes and gives (x, y, z) => distance ------------------------------
//
// A shape also carries `within`, a ball [x, y, z, r] that holds all of it, where that is known.
// Whatever is further off than something already found is then passed over without being asked,
// which is most of a figure for most of its points.

const held = (shape, x, y, z, r) => {
  shape.within = [x, y, z, r];
  return shape;
};
// How near a shape can be to a point, going by the ball that holds it.
const least = (b, x, y, z) => Math.sqrt((x - b[0]) ** 2 + (y - b[1]) ** 2 + (z - b[2]) ** 2) - b[3];
// The ball that holds all of `shapes`, or undefined if one of them has none.
const holding = (shapes) => {
  if (shapes.some((s) => !s.within)) return undefined;
  const [lo, hi] = [[0, 1, 2].map((i) => Math.min(...shapes.map((s) => s.within[i] - s.within[3]))), [0, 1, 2].map((i) => Math.max(...shapes.map((s) => s.within[i] + s.within[3])))];
  const c = lo.map((v, i) => (v + hi[i]) / 2);
  return [...c, Math.max(...shapes.map(({ within: b }) => Math.hypot(b[0] - c[0], b[1] - c[1], b[2] - c[2]) + b[3]))];
};
const heldAs = (shape, ball) => (ball ? held(shape, ...ball) : shape);

export const ball = (r) => held((x, y, z) => Math.sqrt(x * x + y * y + z * z) - r, 0, 0, 0, r);
// Stretched ball; near enough a distance for marching.
export const egg = (a, b, c) => held((x, y, z) => {
  const k0 = Math.sqrt((x / a) ** 2 + (y / b) ** 2 + (z / c) ** 2);
  const k1 = Math.sqrt((x / (a * a)) ** 2 + (y / (b * b)) ** 2 + (z / (c * c)) ** 2);
  return k1 < 1e-9 ? -Math.min(a, b, c) : (k0 * (k0 - 1)) / k1;
}, 0, 0, 0, Math.max(a, b, c));
// A box with half sizes a, b, c and its edges rounded by r.
export const box = (a, b, c, r = 0) => held((x, y, z) => {
  const qx = Math.abs(x) - a + r;
  const qy = Math.abs(y) - b + r;
  const qz = Math.abs(z) - c + r;
  return Math.sqrt(Math.max(qx, 0) ** 2 + Math.max(qy, 0) ** 2 + Math.max(qz, 0) ** 2) + Math.min(Math.max(qx, qy, qz), 0) - r;
}, 0, 0, 0, Math.hypot(a, b, c));
// A tube standing along y, h its half height.
export const tube = (r, h, round = 0) => held((x, y, z) => {
  const dx = Math.sqrt(x * x + z * z) - r + round;
  const dy = Math.abs(y) - h + round;
  return Math.min(Math.max(dx, dy), 0) + Math.sqrt(Math.max(dx, 0) ** 2 + Math.max(dy, 0) ** 2) - round;
}, 0, 0, 0, Math.hypot(r, h));
export const ring = (big, small) => held((x, y, z) => Math.hypot(Math.sqrt(x * x + z * z) - big, y) - small, 0, 0, 0, big + small);
// A limb from point a to point b, ra thick at a and rb at b.
export const limb = (a, b, ra, rb = ra) => {
  const [bx, by, bz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const [ax, ay, az] = a;
  const long = bx * bx + by * by + bz * bz || 1e-9;
  return held((x, y, z) => {
    const px = x - ax;
    const py = y - ay;
    const pz = z - az;
    const t = Math.min(1, Math.max(0, (px * bx + py * by + pz * bz) / long));
    return Math.sqrt((px - bx * t) ** 2 + (py - by * t) ** 2 + (pz - bz * t) ** 2) - ra - (rb - ra) * t;
  }, ax + bx / 2, ay + by / 2, az + bz / 2, Math.sqrt(long) / 2 + Math.max(ra, rb));
};
// A cone's spike from a (ra thick) to a point at b, bowed by `bow` (a vector added at the middle).
export const horn = (a, b, ra, bow = [0, 0, 0], parts = 5) => {
  const at = (t) => [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * t + bow[i] * 4 * t * (1 - t));
  return joined(Array.from({ length: parts }, (_, i) => limb(at(i / parts), at((i + 1) / parts), ra * (1 - i / parts) + 0.05, ra * (1 - (i + 1) / parts) + 0.05)));
};
export const joined = (all) => heldAs((x, y, z) => {
  let d = Infinity;
  for (let i = 0; i < all.length; i++) {
    const { within } = all[i];
    if (within && least(within, x, y, z) > d) continue;
    d = Math.min(d, all[i](x, y, z));
  }
  return d;
}, holding(all));
// Run together over a width of k.
export const melted = (k, all) => heldAs((x, y, z) => {
  let d = all[0](x, y, z);
  for (let i = 1; i < all.length; i++) {
    const { within } = all[i];
    if (within && least(within, x, y, z) > d + k) continue;
    const e = all[i](x, y, z);
    const h = Math.max(k - Math.abs(d - e), 0) / k;
    d = Math.min(d, e) - h * h * k * 0.25;
  }
  return d;
}, swell(holding(all), k * 0.25 * Math.max(1, all.length - 1)));
const swell = (b, by) => b && [b[0], b[1], b[2], b[3] + by];
export const less = (a, b) => heldAs((x, y, z) => Math.max(a(x, y, z), -b(x, y, z)), a.within);
export const both = (a, b) => heldAs((x, y, z) => Math.max(a(x, y, z), b(x, y, z)), !a.within || a.within[3] > b.within?.[3] ? b.within : a.within);
export const swollen = (a, by) => heldAs((x, y, z) => a(x, y, z) - by, swell(a.within, Math.max(by, 0)));
// Roughened: `rough(x, y, z)` is added to the distance. With `most`, the furthest it ever moves
// the surface, the shape stays quick to pass over.
export const worn = (a, rough, most) => heldAs((x, y, z) => a(x, y, z) + rough(x, y, z), most === undefined ? undefined : swell(a.within, most));

// Moved to (tx, ty, tz) after being turned about x, then y, then z (radians).
export const put = (shape, at, turn = []) => stood(shape, at, turned(turn));

// The turn `[rx, ry, rz]` as a list of nine numbers, three to a row, and one turn inside another.
export const turned = ([rx = 0, ry = 0, rz = 0] = []) => {
  const [cx, sx, cy, sy, cz, sz] = [Math.cos(rx), Math.sin(rx), Math.cos(ry), Math.sin(ry), Math.cos(rz), Math.sin(rz)];
  return [cz * cy, cz * sy * sx - sz * cx, cz * sy * cx + sz * sx, sz * cy, sz * sy * sx + cz * cx, sz * sy * cx - cz * sx, -sy, cy * sx, cy * cx];
};
export const turnedIn = (m, n) => [0, 1, 2].flatMap((i) => [0, 1, 2].map((j) => m[i * 3] * n[j] + m[i * 3 + 1] * n[3 + j] + m[i * 3 + 2] * n[6 + j]));
// `shape` turned by the nine numbers `m` and moved to `at`.
export const stood = (shape, [tx, ty, tz], m) => {
  const [a, b, c, d, e, f, g, h, i] = m;
  const { within: w } = shape;
  return heldAs((px, py, pz) => {
    const x = px - tx;
    const y = py - ty;
    const z = pz - tz;
    return shape(a * x + d * y + g * z, b * x + e * y + h * z, c * x + f * y + i * z);
  }, w && [tx + a * w[0] + b * w[1] + c * w[2], ty + d * w[0] + e * w[1] + f * w[2], tz + g * w[0] + h * w[1] + i * w[2], w[3]]);
};

// Smooth noise, about -1 to 1, one lump to a unit.
const hash = (x, y, z) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483629);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1;
};
export const noise = (x, y, z) => {
  const [ix, iy, iz] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const e = (t) => t * t * (3 - 2 * t);
  const [fx, fy, fz] = [e(x - ix), e(y - iy), e(z - iz)];
  const mix = (a, b, t) => a + (b - a) * t;
  const c = (i, j, k) => hash(ix + i, iy + j, iz + k);
  return mix(mix(mix(c(0, 0, 0), c(1, 0, 0), fx), mix(c(0, 1, 0), c(1, 1, 0), fx), fy), mix(mix(c(0, 0, 1), c(1, 0, 1), fx), mix(c(0, 1, 1), c(1, 1, 1), fx), fy), fz);
};

// The eight pixels round a pixel.
const BESIDE = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]];
// How much nearer the next pixel must be for a crease to show, and over how much more it comes
// to its darkest, in units.
const CREASE_FROM = 1.3;
const CREASE_OVER = 2.5;

// ---- the camera ------------------------------------------------------------------------------

// Photographs `parts` and gives a sprite { w, h, ox, oy, data }, kept a column at a time and
// cropped to what is there.
//
// Each part is { shape, ramp, light = 0.55, gain = 0.5, shine = 0, glow = 0, mottle = 0, paint }:
//   ramp    the palette ramp it is made of
//   light   how light the stuff itself is, 0 to 1, and `gain` how much shading does to it
//   shine   a highlight's strength
//   glow    0 to 1: how far it ignores the lamp
//   mottle  how blotchy it is
//   paint(x, y, z)   optionally gives { ramp, light, gain, shine, glow } changed at a point
//   local(x, y, z)   optionally gives the point as the part itself counts, [x, y, z], for its
//                    paint and its blotches, so that they stay on it as it moves
//   weight  how much of a say it has in what a pixel it only part fills is made of (1); an eye
//           needs more than its share
//
// Options:
//   turn    which way the figure faces, in eighths of a turn: 0 at us, 2 to our right, 4 away
//   from    how high the camera is, in radians above level
//   frame   [left, right, bottom, top], what is photographed, in units
//   scale   pixels to a unit
//   far     how far off the camera is, in units; near gives a wide lens
//   lamp    where the light comes from
//   ink     how dark the outline is drawn, 0 to 1
//   foot    the point of the model that the sprite stands on: [x, y] in the photograph's units
//   crop    false keeps the whole frame
//   crease  how dark a line is drawn where one thing stands in front of another, 0 to 1
//   sharp   how far each pixel is pushed away from its neighbours' brightness, 0 for not at all
//   calm    true gives a lone pixel of one ramp the ramp of those round it, unless it is of a
//           part with more than its share of weight
//   steps   how many brightnesses there are in all, 0 for as many as the ramp has
export function photograph(parts, {
  turn = 0, from = 0.06, frame = [-40, 40, -4, 76], scale = 1, far = 260, lamp = [-0.45, 0.8, 0.6], ink: outline = 0.35,
  foot = [0, 0], crop = true, fine = 3, contrast = 1, grit = 0.05, middle = 28,
  crease = 0, sharp = 0, steps = 0, calm = false,
} = {}) {
  const [left, right, bottom, top] = frame;
  const w = Math.round((right - left) * scale);
  const h = Math.round((top - bottom) * scale);
  const yaw = (turn * Math.PI) / 4;
  const [cy, sy, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(from), Math.sin(from)];
  // From the camera's own directions into the model's.
  const into = (x, y, z) => {
    const [a, b, c] = [x, y * cp + z * sp, z * cp - y * sp];
    return [a * cy - c * sy, b, c * cy + a * sy];
  };
  const L = Math.hypot(...lamp);
  const [lx, ly, lz] = into(...lamp.map((v) => v / L));
  let hit = 0;
  const near = (x, y, z) => {
    let d = Infinity;
    for (let i = 0; i < parts.length; i++) {
      const { within } = parts[i].shape;
      if (within && least(within, x, y, z) > d) continue;
      const e = parts[i].shape(x, y, z);
      if (e < d) { d = e; hit = i; }
    }
    return d;
  };
  // The parts a pixel's rays could meet, and how near those are to a point.
  let ahead = parts.map((_, i) => i);
  const nearAhead = (x, y, z) => {
    let d = Infinity;
    for (let k = 0; k < ahead.length; k++) {
      const i = ahead[k];
      const { within } = parts[i].shape;
      if (within && least(within, x, y, z) > d) continue;
      const e = parts[i].shape(x, y, z);
      if (e < d) { d = e; hit = i; }
    }
    return d;
  };
  const aim = (sx, sy) => {
    const o = into(0, 0, far);
    o[1] += middle;
    const [tx, ty, tz] = into(sx, sy - middle, 0);
    const d = [tx - o[0], ty + middle - o[1], tz - o[2]];
    const n = Math.hypot(...d);
    return [o, d.map((v) => v / n)];
  };
  const spare = 1.2 / scale;
  const sort = (sx, sy) => {
    const [o, d] = aim(sx, sy);
    ahead = [];
    for (let i = 0; i < parts.length; i++) {
      const b = parts[i].shape.within;
      if (b) {
        const [x, y, z] = [b[0] - o[0], b[1] - o[1], b[2] - o[2]];
        const t = x * d[0] + y * d[1] + z * d[2];
        if (x * x + y * y + z * z - t * t > (b[3] + spare) ** 2) continue;
      }
      ahead.push(i);
    }
    return ahead.length > 0;
  };
  // One ray: its brightness, ramp and where, or null for nothing there.
  const look = (sx, sy) => {
    const [o, [dx, dy, dz]] = aim(sx, sy);
    let t = Math.max(0, far - 90);
    for (let i = 0; i < 110; i++) {
      const [x, y, z] = [o[0] + dx * t, o[1] + dy * t, o[2] + dz * t];
      const e = nearAhead(x, y, z);
      if (e < 0.03) {
        const which = parts[hit];
        const [px, py, pz] = which.local ? which.local(x, y, z) : [x, y, z];
        const own = { light: 0.55, gain: 0.5, shine: 0, glow: 0, mottle: 0, weight: 1, ...which, ...(which.paint?.(px, py, pz) ?? {}) };
        const s = 0.12;
        let nx = near(x + s, y, z) - near(x - s, y, z);
        let ny = near(x, y + s, z) - near(x, y - s, z);
        let nz = near(x, y, z + s) - near(x, y, z - s);
        const nn = Math.hypot(nx, ny, nz) || 1;
        [nx, ny, nz] = [nx / nn, ny / nn, nz / nn];
        const facing = nx * lx + ny * ly + nz * lz;
        // A soft shadow, and how shut in the point is.
        let shade = 1;
        for (let r = 1; r < 26 && facing > 0;) {
          const g = near(x + nx * 0.2 + lx * r, y + ny * 0.2 + ly * r, z + nz * 0.2 + lz * r);
          shade = Math.min(shade, (5 * g) / r);
          if (shade < 0.02) break;
          r += Math.max(0.5, g);
        }
        let open = 0;
        for (let k = 1; k <= 4; k++) open += Math.min(1, Math.max(0, near(x + nx * k * 1.2, y + ny * k * 1.2, z + nz * k * 1.2) / (k * 1.2))) / 4;
        const lit = Math.max(0, facing) * Math.max(0, shade);
        const back = Math.max(0, -(nx * lx + nz * lz)) * 0.16;
        const [hx, hy, hz] = [lx - dx, ly - dy, lz - dz];
        const hn = Math.hypot(hx, hy, hz);
        const glint = Math.max(0, (nx * hx + ny * hy + nz * hz) / hn) ** 28 * own.shine * Math.max(0.25, shade);
        const light = lit * 0.95 + (0.28 + 0.12 * ny) * open + back;
        const blotch = own.mottle * (noise(px * 0.35, py * 0.35, pz * 0.35) * 0.6 + noise(px * 0.9 + 9, py * 0.9, pz * 0.9) * 0.4);
        const lampLit = own.light + (light - 0.55) * own.gain * contrast + blotch + glint;
        return { v: lampLit * (1 - own.glow) + own.light * own.glow, ramp: own.ramp, glow: own.glow, weight: own.weight, t };
      }
      t += e * 0.9;
      if (t > far + 120) break;
    }
    return null;
  };

  const pixels = new Uint8Array(w * h).fill(CLEAR);
  const bright = new Float32Array(w * h);
  const made = new Array(w * h).fill(null);
  const deep = new Float32Array(w * h).fill(Infinity);
  const glows = new Float32Array(w * h);
  const heavy = new Uint8Array(w * h);
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) {
      // The stuff most of the pixel is made of, at that stuff's own mean brightness.
      if (!sort(left + (x + 0.5) / scale, top - (y + 0.5) / scale)) continue;
      const found = new Map();
      let clear = 0;
      for (let i = 0; i < fine * fine; i++) {
        const seen = look(left + (x + ((i % fine) + 0.5) / fine) / scale, top - (y + (Math.floor(i / fine) + 0.5) / fine) / scale);
        if (!seen) { clear += 1; continue; }
        if (seen.weight > 1) heavy[x * h + y] = 1;
        const of = found.get(seen.ramp) ?? [0, 0, 0, 0];
        found.set(seen.ramp, [of[0] + seen.weight, of[1] + seen.v * seen.weight, of[2] + seen.t * seen.weight, of[3] + seen.glow * seen.weight]);
      }
      if (clear > (fine * fine) / 2) continue;
      const [ramp, [n, sum, depth, glow]] = [...found].sort((a, b) => b[1][0] - a[1][0])[0];
      made[x * h + y] = ramp;
      bright[x * h + y] = sum / n;
      deep[x * h + y] = depth / n;
      glows[x * h + y] = glow / n;
    }
  }
  if (calm) {
    const before = made.slice();
    for (let x = 1; x < w - 1; x++) {
      for (let y = 1; y < h - 1; y++) {
        const i = x * h + y;
        if (!before[i] || heavy[i]) continue;
        const round = BESIDE.map(([a, b]) => before[i + a * h + b]);
        if (round.filter((r) => r === before[i]).length > 1) continue;
        const most = round.filter(Boolean).sort((a, b) => round.filter((r) => r === b).length - round.filter((r) => r === a).length)[0];
        if (!most) continue;
        made[i] = most;
        const same = BESIDE.map(([a, b]) => i + a * h + b).filter((j) => before[j] === most);
        bright[i] = same.reduce((sum, j) => sum + bright[j], 0) / same.length;
      }
    }
  }
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) {
      const i = x * h + y;
      if (!made[i]) continue;
      const edge = x === 0 || x === w - 1 || !made[i - h] || !made[i + h] || y === h - 1 || !made[i + 1];
      const plain = 1 - glows[i];
      let v = bright[i];
      if (sharp || crease) {
        let [n, sum, nearest] = [0, 0, Infinity];
        for (const [a, b] of BESIDE) {
          const j = i + a * h + b;
          if (x + a < 0 || x + a >= w || y + b < 0 || y + b >= h || !made[j]) continue;
          n += 1;
          sum += bright[j];
          if (!a || !b) nearest = Math.min(nearest, deep[j]);
        }
        if (n) v += (v - sum / n) * sharp * plain;
        v *= 1 - crease * plain * Math.min(1, Math.max(0, (deep[i] - nearest - CREASE_FROM) / CREASE_OVER));
      }
      v = v * (edge ? 1 - outline * (sharp || crease ? plain : 1) : 1) + hash(x, y, 7) * grit;
      if (steps) v = Math.round(Math.min(1, Math.max(0, v)) * (steps - 1)) / (steps - 1);
      pixels[i] = ink(made[i], v);
    }
  }
  const sprite = { w, h, ox: Math.round((foot[0] - left) * scale), oy: Math.round((top - foot[1]) * scale), data: pixels };
  return crop ? trimmed(sprite) : sprite;
}

// `sprite` cut down to what is drawn in it.
export function trimmed({ w, h, ox, oy, data }) {
  let [x0, x1, y0, y1] = [w, -1, h, -1];
  for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) if (data[x * h + y] !== CLEAR) [x0, x1, y0, y1] = [Math.min(x0, x), Math.max(x1, x), Math.min(y0, y), Math.max(y1, y)];
  if (x1 < 0) return { w: 1, h: 1, ox: 0, oy: 0, data: new Uint8Array([CLEAR]) };
  const [cw, ch] = [x1 - x0 + 1, y1 - y0 + 1];
  const cut = new Uint8Array(cw * ch);
  for (let x = 0; x < cw; x++) for (let y = 0; y < ch; y++) cut[x * ch + y] = data[(x + x0) * h + y + y0];
  return { w: cw, h: ch, ox: ox - x0, oy: oy - y0, data: cut };
}
