// The ground the hazard rings are painted on, as a small picture of heights: across it the
// spectrum from bass to treble, up it the rows of the past, in a ring that is written over as
// new ones are cut. The live row stands ahead of the newest. Kept as a texture that is smooth
// across, because the rings look for where a line of sight meets the ground a dozen times for
// every pixel.
import { ClampToEdgeWrapping, DataTexture, DataUtils, HalfFloatType, LinearFilter, RedFormat, RepeatWrapping } from 'three/webgpu';
import { clamp, step, texture, uniform, vec2 } from 'three/tsl';

const COLUMNS = 112;
const KEPT = 128;

// `ears` is print/print.js's, `update` its own `update` done.
//
//   at(band, row)    the height of a whole row at `band` (0 to 1): 0 is the newest cut, 1 the
//                    one before it, and -1 the live one
//   update()         once a frame, after the ears'
export function createRelief(ears) {
  const data = new Uint16Array(COLUMNS * KEPT);
  const made = new DataTexture(data, COLUMNS, KEPT, RedFormat, HalfFloatType);
  made.magFilter = LinearFilter;
  made.minFilter = LinearFilter;
  made.generateMipmaps = false;
  made.wrapS = ClampToEdgeWrapping;
  made.wrapT = RepeatWrapping;
  made.needsUpdate = true;
  const newest = uniform(0);
  let head = 0;
  let seen = null;

  // Which two bands each column lies between, and how far from the one to the other: level
  // over a band's middle, so that a band has a top.
  const lies = Array.from({ length: COLUMNS }, (_, i) => {
    const x = Math.min(Math.max((i / (COLUMNS - 1)) * ears.bands - 0.5, 0), ears.bands - 1);
    const from = Math.min(Math.floor(x), ears.bands - 2);
    const t = x - from;
    return [from, t * t * (3 - 2 * t)];
  });
  const levels = new Float32Array(ears.bands);
  const write = (line, read) => {
    for (let i = 0; i < ears.bands; i++) levels[i] = Math.min(read(i), 1);
    lies.forEach(([from, t], i) => {
      data[line * COLUMNS + i] = DataUtils.toHalfFloat(levels[from] + (levels[from + 1] - levels[from]) * t);
    });
  };

  return {
    at: (band, row) => texture(made, vec2(clamp(band, 0, 1).mul(COLUMNS - 1).add(0.5).div(COLUMNS), newest.sub(row).add(0.5).div(KEPT))).r
      .mul(step(row, KEPT - 3)),
    update() {
      const cuts = ears.cuts.value;
      const phase = ears.phase.value;
      const fresh = seen === null ? KEPT - 2 : Math.min((cuts - seen + 1048576) % 1048576, KEPT - 2);
      for (let k = fresh - 1; k >= 0; k--) {
        head = (head + 1) % KEPT;
        write(head, (band) => ears.was(band, phase + k));
      }
      write((head + 1) % KEPT, (band) => ears.now[band]);
      seen = cuts;
      newest.value = head;
      made.needsUpdate = true;
    },
    dispose: () => made.dispose(),
  };
}
