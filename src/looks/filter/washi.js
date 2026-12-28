// A sheet from a Japanese print: an ink line cut round everything that stands in front of
// something else, and the picture taken on washi, soft paper with long fibres in it, through
// which the grain of the woodblock shows where the ink lies thin. The ridge's own lines
// stand on nothing, so without a scene there is only the paper. On a dark palette it is a
// night print, and the paper shows less.
import { abs, clamp, float, max, min, mix, smoothstep, vec2, vec3, vec4 } from 'three/tsl';
import { toDisplay, toLinear } from '../lib/filter-kit.js';
import { mx_noise_float } from '../lib/noise.js';

// The ink, as display values, how wide its line is, in CSS pixels, and how strong.
const INK = [0.07, 0.11, 0.2];
const WIDTH = 1.1;
const STRENGTH = 0.85;
// How sharp a fold in the depth has to be for a line, as a share of the depth itself, and to
// have the whole of one.
const FOLD = [0.035, 0.12];
// The paper, as display values, and how much of it shows through: everywhere, along the
// block's grain, and where a fibre lies.
const PAPER = [0.96, 0.9, 0.77];
const SHOWS = { all: 0.045, wood: 0.13, fibre: 0.16 };

export default {
  name: 'washi',
  needs: 'scene',
  build: ({ colour, uv, depth, resolution, pixelRatio, light }) => {
    // Only the first filter is shown the scene itself, whose depth lines up with the picture.
    const first = !colour.isRTTNode && !!depth;
    let print = toDisplay(clamp(colour.rgb, 0, 1));
    if (first) {
      const reach = vec2(pixelRatio.mul(WIDTH)).div(resolution).toVar();
      const at = (x, y) => depth.sample(uv.add(reach.mul(vec2(x, y)))).r;
      const here = depth.sample(uv).r.toVar();
      // Along any flat face, however it lies, the depth kept is even from pixel to pixel: it
      // bends only at a fold or an edge, on whose near side the line is drawn.
      const across = min(at(1, 0).add(at(-1, 0)).sub(here.mul(2)), 0);
      const along = min(at(0, 1).add(at(0, -1)).sub(here.mul(2)), 0);
      const far = max(float(1).sub(here), 1e-5);
      const nearer = max(at(1, 0).add(at(-1, 0)).sub(here.mul(2)), 0).add(max(at(0, 1).add(at(0, -1)).sub(here.mul(2)), 0));
      const bent = mix(abs(across).add(abs(along)), nearer, 0.75);
      print = mix(print, vec3(...INK).mul(mix(0.5, 1, light)), smoothstep(...FOLD, bent.div(far)).mul(STRENGTH).mul(smoothstep(0.0002, 0.0012, far)));
    }
    // Sizes in CSS pixels, so that the paper is the same on any screen.
    const sheet = uv.mul(resolution).div(pixelRatio).toVar();
    const noise = (p) => mx_noise_float(p).mul(0.5).add(0.5);
    const wood = noise(vec2(sheet.x.mul(0.004).add(noise(sheet.mul(vec2(0.003, 0.012))).mul(2)), sheet.y.mul(0.19))).mul(0.6)
      .add(noise(vec2(sheet.x.mul(0.009), sheet.y.mul(0.52))).mul(0.4));
    const fibre = noise(vec2(sheet.x.mul(0.11).add(sheet.y.mul(0.05)), sheet.y.mul(0.3).sub(sheet.x.mul(0.12)))).mul(0.5).add(noise(sheet.mul(0.63)).mul(0.5));
    const shows = smoothstep(0.52, 0.8, wood).mul(SHOWS.wood).add(smoothstep(0.6, 0.86, fibre).mul(SHOWS.fibre)).add(SHOWS.all).mul(mix(0.45, 1, light));
    const taken = mix(print, vec3(...PAPER), shows).mul(noise(sheet.mul(0.41)).mul(0.07).oneMinus());
    return vec4(toLinear(taken), 1);
  },
};
