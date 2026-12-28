// The past of a set of ears (print/print.js) evened out over a few rows and read along a smooth
// curve, for metal: a reflection shows every corner in a surface, and levels joined up row by
// row with straight lines are all corners. The live row is left as it is heard.
import { DataTexture, FloatType, NearestFilter, RedFormat } from 'three/webgpu';
import { Fn, clamp, float, floor, fract, int, ivec2, max, mix, smoothstep, textureLoad } from 'three/tsl';
import { taking } from '../lib/ridge-rays.js';

// How many rows to either side are weighed in, and how fast their weight falls off, in rows.
const TAPS = 4;
const SOFTENS = 1.5;

//   update()          once a frame, after the ears' own
//   at(band, back)    the level `back` rows ago (a float), `band` 0 to 1 across, in a shader
export function createSoftPast(ears) {
  const { bands, keeps } = ears;
  const data = new Float32Array(bands * keeps);
  const held = new DataTexture(data, bands, keeps, RedFormat, FloatType);
  held.minFilter = held.magFilter = NearestFilter;
  const weights = Array.from({ length: TAPS * 2 + 1 }, (_, k) => Math.exp(-0.5 * ((k - TAPS) / SOFTENS) ** 2));
  const sum = weights.reduce((a, b) => a + b);
  const read = (i, m) => textureLoad(held, ivec2(i, m)).x;
  // Written once in a shader and called, because metal reads it many times over.
  const at = Fn(([band, back]) => {
    const x = clamp(band.mul(bands).sub(0.5), 0, bands - 1).toVar();
    const i = floor(x).toVar();
    const b = max(back, 0).toVar();
    return mix(along(int(i), b), along(int(i.add(1).min(bands - 1)), b), smoothstep(0, 1, fract(x)));
  }).setLayout(taking('softPast', 'float', { band: 'float', back: 'float' }));
  const along = (i, back) => {
    const m = floor(back.add(0.5)).toVar();
    const t = back.sub(m).toVar();
    const row = (k) => read(i, int(clamp(m.add(k), 0, keeps - 1)));
    const [before, after] = [float(0.5).sub(t), t.add(0.5)];
    return before.mul(before).mul(0.5).mul(row(-1)).add(float(0.75).sub(t.mul(t)).mul(row(0))).add(after.mul(after).mul(0.5).mul(row(1)));
  };
  return {
    update() {
      const row = new Float32Array(keeps + TAPS);
      for (let b = 0; b < bands; b++) {
        for (let m = 0; m < row.length; m++) row[m] = ears.was(b, Math.min(m, keeps - 2));
        for (let m = 0; m < keeps; m++) {
          let level = 0;
          for (let k = -TAPS; k <= TAPS; k++) level += weights[k + TAPS] * row[Math.max(0, m + k)];
          const eased = Math.min(1, m / TAPS);
          data[m * bands + b] = row[m] * (1 - eased) + (level / sum) * eased;
        }
      }
      held.needsUpdate = true;
    },
    at: (band, back) => at(float(band), float(back)),
    dispose: () => held.dispose(),
  };
}
