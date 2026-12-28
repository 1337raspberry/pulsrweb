// The front of an old picture tube with nothing on it: dark bulging glass with soft corners in
// a slim moulded surround, a faint light of the room on it. On a light background it is a
// sheet of paper with the same soft corners. Made for the `beam` shape, whose picture is on
// the glass (the layout is in lib/tube-face.js).
import { clamp, exp, float, floor, length, max, mix, smoothstep, vec2, vec3 } from 'three/tsl';
import { dither, hash21 } from '../lib/backdrop-kit.js';
import { onTube } from '../lib/tube-face.js';

// The unlit coating behind the glass, as shares of the palette's middle colour and of white.
const COATING = 0.004;
const GREY = 0.0028;
// The glass dims towards its edge by this much, over this much of the screen's shorter side.
const EDGE_DIM = 0.6;
const EDGE_WIDE = 0.16;
// The room's light on the glass: its strength, and its middle and size on the glass (which
// is 2 across and 2 up).
const GLARE = 0.007;
const GLARE_AT = [-0.45, 0.62];
const GLARE_SIZE = [0.6, 0.4];
// The surround, as shares of the screen's shorter side: the lip sloping down to the glass,
// and its grey and the rest's.
const LIP = 0.012;
const LIP_GREY = 0.011;
const PLASTIC = 0.0055;
// The room round a sheet of paper, against the paper.
const ROOM = 0.86;

export default {
  name: 'faceplate',
  home: true,
  build: ({ uv, background, stops, light, resolution, pixelRatio }) => {
    const { at, off } = onTube(uv, resolution);
    // A CSS pixel, as `off` is measured.
    const css = pixelRatio.div(resolution.x.min(resolution.y));
    const outside = smoothstep(css.negate(), css, off);

    if (light.value > 0.5) {
      const shade = exp(max(off, 0).mul(-60)).mul(0.1);
      return { colour: mix(background, background.mul(float(ROOM).sub(shade)), outside).add(dither()) };
    }

    const dim = mix(float(1 - EDGE_DIM), float(1), smoothstep(0, 1, clamp(off.negate().div(EDGE_WIDE), 0, 1)));
    const from = at.sub(vec2(...GLARE_AT)).div(vec2(...GLARE_SIZE));
    const glare = exp(from.dot(from).negate()).mul(GLARE);
    const glass = background.add(stops[1].mul(COATING)).add(GREY).mul(dim).add(glare);

    // Lit from above: the lip under the glass catches the light, the one over it is in shadow.
    const facing = clamp(at.y.negate().mul(0.5).add(0.5), 0, 1);
    const lip = smoothstep(LIP * 0.5, LIP, off).oneMinus();
    const grain = hash21(floor(uv.mul(resolution).div(pixelRatio))).sub(0.5).mul(0.0014);
    const plastic = vec3(PLASTIC).mul(uv.y.mul(0.6).add(0.7)).add(vec3(LIP_GREY).mul(lip).mul(facing)).add(grain);
    // A dark line where the glass meets the surround.
    const seam = exp(length(off.sub(css.mul(1.5))).div(css).mul(-0.9)).mul(0.8).oneMinus();
    return { colour: max(mix(glass, plastic.mul(seam), outside), 0).add(dither()) };
  },
};
