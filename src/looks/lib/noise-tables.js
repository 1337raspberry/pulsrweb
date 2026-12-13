// Tables of MaterialX's noise (the mx_ noise three.js builds into its shaders) that repeat
// after a whole number of cells, for a shader to read in place of working the noise out. A
// Perlin noise works out a hash and a gradient at the eight corners of its cell, hundreds
// of operations a call; a read from a table is one, filtered by the graphics card.
//
// Each table is the same function as MaterialX's, with the same hash, gradients, fade and
// scale, except that the lattice it hashes wraps round after `period` cells: inside the
// first period it is MaterialX's own noise, and it repeats from there. It holds `texels`
// values a cell, between which the card's linear filtering reads: at 8 a cell the noise
// read is within about 1% of the real one on average and 4% at most, of its range of -1
// to 1. Plain JavaScript, so that it can be worked out away from the page (a worker) and
// checked in tests; values are kept as half floats, the format the tables are read in.

// The tables' shapes: cells before the noise repeats, and values a cell.
export const NOISE3 = { period: 32, texels: 6 };
export const NOISE2 = { period: 128, texels: 8 };
export const WORLEY2 = { period: 64, texels: 16 };

const rotl = (x, k) => ((x << k) | (x >>> (32 - k))) >>> 0;

// MaterialX's (Bob Jenkins') final mix of three words into one.
function bjfinal(a, b, c) {
  c = (c ^ b) >>> 0; c = (c - rotl(b, 14)) >>> 0;
  a = (a ^ c) >>> 0; a = (a - rotl(c, 11)) >>> 0;
  b = (b ^ a) >>> 0; b = (b - rotl(a, 25)) >>> 0;
  c = (c ^ b) >>> 0; c = (c - rotl(b, 16)) >>> 0;
  a = (a ^ c) >>> 0; a = (a - rotl(c, 4)) >>> 0;
  b = (b ^ a) >>> 0; b = (b - rotl(a, 14)) >>> 0;
  c = (c ^ b) >>> 0; c = (c - rotl(b, 24)) >>> 0;
  return c;
}

// MaterialX's hash of two or three integers.
const SEED2 = (0xdeadbeef + (2 << 2) + 13) >>> 0;
const SEED3 = (0xdeadbeef + (3 << 2) + 13) >>> 0;
export const hash2 = (x, y) => bjfinal((SEED2 + x) >>> 0, (SEED2 + y) >>> 0, SEED2);
export const hash3 = (x, y, z) => bjfinal((SEED3 + x) >>> 0, (SEED3 + y) >>> 0, (SEED3 + z) >>> 0);

// MaterialX's gradients: the corner's hash picks one, dotted with the way to the point.
function gradient2(h, x, y) {
  h &= 7;
  const u = h < 4 ? x : y;
  const v = 2 * (h < 4 ? y : x);
  return ((h & 1) ? -u : u) + ((h & 2) ? -v : v);
}
function gradient3(h, x, y, z) {
  h &= 15;
  const u = h < 8 ? x : y;
  const v = h < 4 ? y : h === 12 || h === 14 ? x : z;
  return ((h & 1) ? -u : u) + ((h & 2) ? -v : v);
}
const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const wrap = (i, n) => ((i % n) + n) % n;

// The noise exactly, at any point, wrapping after `period` cells: what the tables hold at
// their texels, and what tests check them against.
export function perlin3(x, y, z, period = NOISE3.period) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
  const fx = x - X, fy = y - Y, fz = z - Z;
  const g = (i, j, k, a, b, c) => gradient3(hash3(wrap(X + i, period), wrap(Y + j, period), wrap(Z + k, period)), a, b, c);
  const u = fade(fx), v = fade(fy), w = fade(fz);
  const lerp = (a, b, t) => a + t * (b - a);
  const near = lerp(lerp(g(0, 0, 0, fx, fy, fz), g(1, 0, 0, fx - 1, fy, fz), u), lerp(g(0, 1, 0, fx, fy - 1, fz), g(1, 1, 0, fx - 1, fy - 1, fz), u), v);
  const far = lerp(lerp(g(0, 0, 1, fx, fy, fz - 1), g(1, 0, 1, fx - 1, fy, fz - 1), u), lerp(g(0, 1, 1, fx, fy - 1, fz - 1), g(1, 1, 1, fx - 1, fy - 1, fz - 1), u), v);
  return 0.982 * lerp(near, far, w);
}
export function perlin2(x, y, period = NOISE2.period) {
  const X = Math.floor(x), Y = Math.floor(y);
  const fx = x - X, fy = y - Y;
  const g = (i, j, a, b) => gradient2(hash2(wrap(X + i, period), wrap(Y + j, period)), a, b);
  const u = fade(fx), v = fade(fy);
  const lerp = (a, b, t) => a + t * (b - a);
  return 0.6616 * lerp(lerp(g(0, 0, fx, fy), g(1, 0, fx - 1, fy), u), lerp(g(0, 1, fx, fy - 1), g(1, 1, fx - 1, fy - 1), u), v);
}

// Where in its cell a jittered Worley point lies, as MaterialX places it: the cell's hash
// of (x, y, 0) and (x, y, 1), each 0 to 1.
const toUnit = (bits) => bits / 0xffffffff;
export function worleyPoint(x, y, period = WORLEY2.period) {
  const i = wrap(x, period), j = wrap(y, period);
  return [toUnit(hash3(i, j, 0)), toUnit(hash3(i, j, 1))];
}
// The squared distances to the nearest and second nearest points, as MaterialX's
// mx_worley_noise_vec2 gives them.
export function worley2(x, y, period = WORLEY2.period) {
  const X = Math.floor(x), Y = Math.floor(y);
  let first = 1e6, second = 1e6;
  for (let i = -1; i <= 1; i++) {
    for (let j = -1; j <= 1; j++) {
      const [ox, oy] = worleyPoint(X + i, Y + j, period);
      const dx = X + i + ox - x, dy = Y + j + oy - y;
      const d = dx * dx + dy * dy;
      if (d < first) { second = first; first = d; } else if (d < second) second = d;
    }
  }
  return [first, second];
}

// A float as a half float's bits (round to nearest; no infinities or NaN arise here).
const f32 = new Float32Array(1);
const u32 = new Uint32Array(f32.buffer);
export function toHalf(value) {
  f32[0] = value;
  const x = u32[0];
  const sign = (x >>> 16) & 0x8000;
  const exponent = ((x >>> 23) & 0xff) - 127 + 15;
  const mantissa = x & 0x7fffff;
  if (exponent <= 0) {
    if (exponent < -10) return sign;
    const m = (mantissa | 0x800000) >>> (1 - exponent);
    return sign | ((m + 0x1000) >>> 13);
  }
  if (exponent >= 31) return sign | 0x7bff;
  return (sign | (exponent << 10) | (mantissa >>> 13)) + ((mantissa >>> 12) & 1);
}

// The 3D table: size³ half floats, x fastest, or only its layers `from` to `to` (z), so that
// the work can be shared out. The corners' gradients are worked out once a cell and the fade
// once a texel, so each texel costs only its eight dot products.
export function bakeNoise3({ period, texels } = NOISE3, from = 0, to = period * texels) {
  const n = period * texels;
  const out = new Uint16Array(n * n * (to - from));
  const hashes = new Uint8Array(period * period * period);
  for (let z = 0; z < period; z++) for (let y = 0; y < period; y++) for (let x = 0; x < period; x++) hashes[x + period * (y + period * z)] = hash3(x, y, z) & 15;
  const h = (x, y, z) => hashes[x + period * (y + period * z)];
  const f = new Float64Array(texels);
  const w = new Float64Array(texels);
  for (let t = 0; t < texels; t++) { f[t] = t / texels; w[t] = fade(f[t]); }
  let at = 0;
  for (let k = from; k < to; k++) {
    const Z = (k / texels) | 0, Z1 = (Z + 1) % period, fz = f[k % texels], wz = w[k % texels];
    for (let j = 0; j < n; j++) {
      const Y = (j / texels) | 0, Y1 = (Y + 1) % period, fy = f[j % texels], wy = w[j % texels];
      for (let i = 0; i < n; i++) {
        const X = (i / texels) | 0, X1 = (X + 1) % period, fx = f[i % texels], wx = w[i % texels];
        const a0 = gradient3(h(X, Y, Z), fx, fy, fz), a1 = gradient3(h(X1, Y, Z), fx - 1, fy, fz);
        const b0 = gradient3(h(X, Y1, Z), fx, fy - 1, fz), b1 = gradient3(h(X1, Y1, Z), fx - 1, fy - 1, fz);
        const c0 = gradient3(h(X, Y, Z1), fx, fy, fz - 1), c1 = gradient3(h(X1, Y, Z1), fx - 1, fy, fz - 1);
        const d0 = gradient3(h(X, Y1, Z1), fx, fy - 1, fz - 1), d1 = gradient3(h(X1, Y1, Z1), fx - 1, fy - 1, fz - 1);
        const a = a0 + wx * (a1 - a0), b = b0 + wx * (b1 - b0), c = c0 + wx * (c1 - c0), d = d0 + wx * (d1 - d0);
        const near = a + wy * (b - a), far = c + wy * (d - c);
        out[at++] = toHalf(0.982 * (near + wz * (far - near)));
      }
    }
  }
  return out;
}

// The 2D table: size² half floats, x fastest.
export function bakeNoise2({ period, texels } = NOISE2) {
  const n = period * texels;
  const out = new Uint16Array(n * n);
  const hashes = new Uint8Array(period * period);
  for (let y = 0; y < period; y++) for (let x = 0; x < period; x++) hashes[x + period * y] = hash2(x, y) & 7;
  const h = (x, y) => hashes[x + period * y];
  let at = 0;
  for (let j = 0; j < n; j++) {
    const Y = (j / texels) | 0, Y1 = (Y + 1) % period, fy = (j % texels) / texels, wy = fade(fy);
    for (let i = 0; i < n; i++) {
      const X = (i / texels) | 0, X1 = (X + 1) % period, fx = (i % texels) / texels, wx = fade(fx);
      const a0 = gradient2(h(X, Y), fx, fy), a1 = gradient2(h(X1, Y), fx - 1, fy);
      const b0 = gradient2(h(X, Y1), fx, fy - 1), b1 = gradient2(h(X1, Y1), fx - 1, fy - 1);
      const a = a0 + wx * (a1 - a0), b = b0 + wx * (b1 - b0);
      out[at++] = toHalf(0.6616 * (a + wy * (b - a)));
    }
  }
  return out;
}

// The Worley table: size² pairs of half floats (nearest, second nearest, squared), x fastest.
export function bakeWorley2({ period, texels } = WORLEY2) {
  const n = period * texels;
  const out = new Uint16Array(n * n * 2);
  const points = new Float64Array(period * period * 2);
  for (let y = 0; y < period; y++) for (let x = 0; x < period; x++) {
    const [ox, oy] = worleyPoint(x, y, period);
    points[2 * (x + period * y)] = ox;
    points[2 * (x + period * y) + 1] = oy;
  }
  let at = 0;
  for (let j = 0; j < n; j++) {
    const y = j / texels, Y = Math.floor(y);
    for (let i = 0; i < n; i++) {
      const x = i / texels, X = Math.floor(x);
      let first = 1e6, second = 1e6;
      for (let dy = -1; dy <= 1; dy++) {
        const cy = wrap(Y + dy, period);
        for (let dx = -1; dx <= 1; dx++) {
          const p = 2 * (wrap(X + dx, period) + period * cy);
          const ex = X + dx + points[p] - x, ey = Y + dy + points[p + 1] - y;
          const d = ex * ex + ey * ey;
          if (d < first) { second = first; first = d; } else if (d < second) second = d;
        }
      }
      out[at++] = toHalf(first);
      out[at++] = toHalf(second);
    }
  }
  return out;
}
