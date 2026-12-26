// What skies cut out of flat colour share: colours by day and by night, hard edges, the
// line of far hills, and puffs of cloud heaped along the horizon. The cloud bank and the
// lone peak follow the sky of "stylized water" in dxu's wobble-fx (MIT,
// stylized-water/docs/sky.mjs in https://github.com/dxu/wobble-fx).
import { Color, DataTexture, DataUtils, HalfFloatType, LinearFilter, RGFormat, RepeatWrapping } from 'three/webgpu';
import { float, fwidth, max, mix, smoothstep, texture, vec2, vec3 } from 'three/tsl';
import { mx_noise_float } from './noise.js';
import { randomFrom } from './random.js';

const linear = (hex) => {
  const c = new Color(hex);
  return vec3(c.r, c.g, c.b);
};
// A colour for a light background and one for a dark one, as `light` (the shared uniform) has it.
export const byDay = (light, [day, night]) => mix(linear(night), linear(day), light);

// 1 where `d` is over 0, over a hard edge about a pixel wide.
export const over = (d) => {
  const v = float(d).toVar();
  const soft = max(fwidth(v).mul(0.75), 1e-5);
  return smoothstep(soft.negate(), soft, v);
};

// Noise from 0 to 1.
export const smooth01 = (p) => mx_noise_float(p).mul(0.5).add(0.5);

// Hills along the horizon at the heading `turn`, in radians: how high they stand, 0 to 1.
export const hillsAt = (turn, seed) => smoothstep(0.25, 0.8, smooth01(vec2(turn.mul(2.6), seed))).mul(0.7)
  .add(smooth01(vec2(turn.mul(7.3), seed + 9)).mul(0.24)).add(smooth01(vec2(turn.mul(23), seed + 21)).mul(0.06));

// The clouds are worked out once and kept: how far each point of the sky is inside a cloud,
// in a picture that goes all the way round, `WIDE` texels by `HIGH`, up to `TOP` radians. A
// distance is even enough to be read between texels and still give a sharp edge. Further
// outside a cloud than `CLEAR` radians it is not worked out.
const WIDE = 1024;
const HIGH = 56;
const TOP = 0.24;
const CLEAR = 0.03;

// A bank of clouds along the horizon, all the way round: `heaps` heaps of discs, `big` the
// range of their sizes, `seed` the number they are made from, and `toward` which way, in
// radians, their lit side lies. The picture holds how far inside a cloud a point is, and how
// far inside its lit side.
function drawBank({ heaps, seed, big, toward = [-0.012, 0.015] }) {
  const random = randomFrom(seed);
  const every = (Math.PI * 2) / heaps;
  const inside = new Float32Array(WIDE * HIGH * 2).fill(-CLEAR);
  const across = WIDE / (Math.PI * 2);
  const up = HIGH / TOP;
  const disc = (x, y, r, channel) => {
    const reach = r + CLEAR;
    for (let j = Math.max(Math.floor((y - reach) * up), 0); j <= Math.min(Math.ceil((y + reach) * up), HIGH - 1); j++) {
      for (let i = Math.floor((x - reach) * across); i <= Math.ceil((x + reach) * across); i++) {
        const at = (j * WIDE + (((i % WIDE) + WIDE) % WIDE)) * 2 + channel;
        inside[at] = Math.max(inside[at], r - Math.hypot((i + 0.5) / across - x, (j + 0.5) / up - y));
      }
    }
  };
  for (let heap = 0; heap < heaps; heap++) {
    const share = big[0] + (big[1] - big[0]) * random() ** 2;
    const middle = (heap + 0.3 + random() * 0.4) * every;
    for (let j = 0; j < 7; j++) {
      const along = (j - 3) / 3;
      const x = middle + along * 0.15 * share + (random() - 0.5) * 0.03;
      const y = (random() * 0.15 * (1 - along * along) + 0.012) * share;
      const r = (random() * 0.05 * (1 - 0.5 * along * along) + 0.034) * share;
      disc(x, y, r, 0);
      disc(x + toward[0] * (0.2 + share * 1.3), y + toward[1] * (0.2 + share * 1.3), r, 1);
    }
  }
  const map = new DataTexture(Uint16Array.from(inside, (v) => DataUtils.toHalfFloat(v)), WIDE, HIGH, RGFormat, HalfFloatType);
  map.minFilter = LinearFilter;
  map.magFilter = LinearFilter;
  map.wrapS = RepeatWrapping;
  map.needsUpdate = true;
  return map;
}
const banks = new Map();

// Such a bank at the heading `turn` and the height `rise`, both in radians: how much of the
// point is cloud, and how much of it is lit.
export function cloudBank(turn, rise, bank) {
  const key = JSON.stringify(bank);
  if (!banks.has(key)) banks.set(key, drawBank(bank));
  const found = texture(banks.get(key), vec2(turn.div(Math.PI * 2), rise.div(TOP).clamp(0, 1))).level(0);
  return { cover: over(found.r), lit: over(found.g) };
}
