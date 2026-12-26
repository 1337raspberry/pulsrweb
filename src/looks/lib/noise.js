// MaterialX's noise, read from tables instead of worked out (see noise-tables.js): drop-in
// stand-ins for three's mx_noise_float, mx_fractal_noise_float and mx_worley_noise_vec2,
// taking the same arguments and giving the same range. Each call is one filtered read of a
// texture (a fractal noise, one an octave) where three's works out a hash and a gradient at
// every corner of the cell round the point: the noise most looks lay over their pictures,
// skies and land costs a small part of what it did, and its shaders are much shorter.
//
// The tables repeat (after 32 cells in 3D, 128 in 2D and 64 for Worley), long enough that
// their spread matches the endless noise's to a few hundredths, and hold the noise to within
// about one hundredth. They are worked out away from the page, in workers, and the textures
// are filled when they arrive: `noiseReady` settles then, and the page waits for it
// before it builds its first look.
import { Data3DTexture, DataTexture, HalfFloatType, LinearFilter, RGFormat, RedFormat, RepeatWrapping } from 'three/webgpu';
import { Fn, float, texture, texture3D, vec2, vec3 } from 'three/tsl';
import { NOISE2, NOISE3, WORLEY2, bakeNoise2, bakeNoise3, bakeWorley2 } from './noise-tables.js';

const SIZE3 = NOISE3.period * NOISE3.texels;
const SIZE2 = NOISE2.period * NOISE2.texels;
const SIZE_WORLEY = WORLEY2.period * WORLEY2.texels;

// A table's texture: half floats, read with linear filtering, wrapping round.
function table(made) {
  made.type = HalfFloatType;
  made.magFilter = LinearFilter;
  made.minFilter = LinearFilter;
  made.generateMipmaps = false;
  made.wrapS = RepeatWrapping;
  made.wrapT = RepeatWrapping;
  made.wrapR = RepeatWrapping;
  made.unpackAlignment = 2;
  made.needsUpdate = true;
  return made;
}
const noise3Table = table(new Data3DTexture(new Uint16Array(SIZE3 ** 3), SIZE3, SIZE3, SIZE3));
noise3Table.format = RedFormat;
const noise2Table = table(new DataTexture(new Uint16Array(SIZE2 ** 2), SIZE2, SIZE2, RedFormat, HalfFloatType));
const worleyTable = table(new DataTexture(new Uint16Array(SIZE_WORLEY ** 2 * 2), SIZE_WORLEY, SIZE_WORLEY, RGFormat, HalfFloatType));

// Fills the textures with tables worked out here and now.
function bakeHere() {
  noise3Table.image.data = bakeNoise3();
  noise2Table.image.data = bakeNoise2();
  worleyTable.image.data = bakeWorley2();
  for (const t of [noise3Table, noise2Table, worleyTable]) t.needsUpdate = true;
}

// How many workers share the 3D table out, a slab of its layers each, while one of them
// also works out the 2D tables.
const WORKERS = Math.max(1, Math.min(4, (globalThis.navigator?.hardwareConcurrency ?? 2) - 1));

// The tables worked out by workers, so that the page goes on meanwhile: settles once every
// part is in its texture.
function bakeAway() {
  return new Promise((settle, fail) => {
    const workers = [];
    const jobs = [{ part: 'flat' }];
    const slab = Math.ceil(SIZE3 / WORKERS);
    for (let from = 0; from < SIZE3; from += slab) jobs.push({ part: 'layers', from, to: Math.min(SIZE3, from + slab) });
    let left = jobs.length;
    const done = () => {
      for (const w of workers) w.terminate();
      for (const t of [noise3Table, noise2Table, worleyTable]) t.needsUpdate = true;
      settle();
    };
    jobs.forEach((job, i) => {
      let worker = workers[i % WORKERS];
      if (!worker) {
        worker = new Worker(new URL('./noise-worker.js', import.meta.url), { type: 'module' });
        worker.onerror = (event) => {
          for (const w of workers) w.terminate();
          fail(event);
        };
        worker.onmessage = ({ data }) => {
          if (data.part === 'layers') noise3Table.image.data.set(data.layers, data.from * SIZE3 * SIZE3);
          else {
            noise2Table.image.data = data.noise2;
            worleyTable.image.data = data.worley;
          }
          if (--left === 0) done();
        };
        workers.push(worker);
      }
      worker.postMessage(job);
    });
  });
}

// Settles once the tables are in their textures. In a page they are worked out by workers;
// where there are none (tests), or they fail to start, here and now.
export const noiseReady = typeof Worker === 'undefined'
  ? Promise.resolve(bakeHere())
  : bakeAway().catch(() => bakeHere());

// Where a point of noise space falls in a table `size` texels a side holding `texels` a
// cell: texel i holds the noise at i / texels, at the middle of the texel.
const inTable = (p, { texels }, size) => p.mul(texels).add(0.5).div(size);

// The tables are read at their finest level, which is all they have: an explicit level also
// lets a noise be read anywhere in a shader, in a branch or a vertex shader alike.
// Reading between texels draws a straight line from one to the next, which cuts the tops off
// the noise's hills and the bottoms off its hollows: its spread comes out narrower, by this
// much at the tables' spacing (the exact noise's spread over the filtered table's, measured
// over many points). Each read is widened back by it, and then held to the -1 to 1 the noise
// is promised to keep to: widened, its deepest hollows come to a hundredth or two under -1,
// where the power of `noise * 0.5 + 0.5` is not a number on most graphics cards, and is
// drawn as a black line or patch.
const FLATTENED3 = 1.048;
const FLATTENED2 = 1.022;
const read3 = (p) => texture3D(noise3Table, inTable(p, NOISE3, SIZE3)).level(0).r.mul(FLATTENED3).clamp(-1, 1);
const read2 = (p) => texture(noise2Table, inTable(p, NOISE2, SIZE2)).level(0).r.mul(FLATTENED2).clamp(-1, 1);

// Perlin noise at `p`, a vec2 or vec3, about -1 to 1: as mx_noise_float.
const perlin = Fn(([p], builder) => {
  const type = p.getNodeType(builder);
  if (type === 'vec2') return read2(p);
  if (type === 'float') return read2(vec2(p, 0));
  return read3(vec3(p));
});

export const mx_noise_float = (p, amplitude = 1, pivot = 0) => perlin(p).mul(amplitude).add(pivot);

// Octaves of Perlin noise at `p` (made 3D), each `lacunarity` times finer than the last and
// `diminish` times as strong: as mx_fractal_noise_float. `octaves` is a number.
export function mx_fractal_noise_float(p, octaves = 3, lacunarity = 2, diminish = 0.5, amplitude = 1) {
  const at = vec3(p).toVar();
  const finer = float(lacunarity);
  const weaker = float(diminish);
  let sum = read3(at);
  let strength = float(1);
  let here = at;
  for (let i = 1; i < octaves; i++) {
    strength = strength.mul(weaker);
    here = here.mul(finer);
    sum = sum.add(read3(here).mul(strength));
  }
  return sum.mul(amplitude);
}

// The squared distances from `p` (a vec2) to the nearest and second nearest of a field of
// jittered points, one to a cell: as mx_worley_noise_vec2, with a jitter of 1.
export const mx_worley_noise_vec2 = (p) => texture(worleyTable, inTable(vec2(p), WORLEY2, SIZE_WORLEY)).level(0).rg;
