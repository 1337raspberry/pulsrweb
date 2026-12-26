// A clear winter's sky over ice: a small white sun low down with a ring of light round it,
// as ice in the air makes one, and a bright patch in the ring to either side, thin streaks
// of high cloud, and a range of snowy mountains along the horizon. On a dark palette it is
// the moon, and night. The palette's first colour dyes the air a little.
import { abs, clamp, exp, length, mix, smoothstep, vec2, vec3 } from 'three/tsl';
import { DOME_ZOOM, centred, createView, dither, stars } from '../lib/backdrop-kit.js';
import { byDay, over, smooth01 } from '../lib/backdrop-cut.js';

const TOP = ['#2f6fae', '#040b1c'];
const LOW = ['#d7e8f1', '#25405f'];
const WARM = ['#fff0d6', '#a9c4e6'];
const ROCK = ['#8aa6c2', '#1b3150'];
const SNOW = ['#f4f9fc', '#5f7ea3'];
const DYED = 0.08;
// The sun's place and size, and the ring's, in radians.
const SUN = { at: [-0.1, 0.085], wide: 0.0085 };
const RING = { wide: 0.125, thick: 0.009 };
// The mountains' height in radians, and how far their snow comes down them.
const HIGH = 0.05;
const DOWN = 0.35;

export default {
  name: 'coldsun',
  build: ({ uv, stops, light, resolution, time, pinned }) => {
    const view = createView();
    const p = centred(uv, resolution);
    const horizon = pinned ? view.horizon : clamp(view.horizon, 0.34, 0.6);
    const turn = p.x.div(DOME_ZOOM).toVar();
    const rise = uv.y.sub(horizon).div(DOME_ZOOM).toVar();
    const low = mix(byDay(light, LOW), stops[0], DYED * 0.5).toVar();
    let sky = mix(low, mix(byDay(light, TOP), stops[0], DYED), exp(rise.max(0).mul(-7)).oneMinus());
    if (light.value < 0.5) sky = sky.add(vec3(0.8, 0.9, 1).mul(stars(p, { cells: 26, share: 0.2, seed: 5, resolution, size: 0.9, time, twinkle: 0.25 })).mul(smoothstep(0.05, 0.16, rise)));

    // Streaks of ice cloud, combed one way by the wind.
    const wisp = smooth01(vec2(turn.mul(3).add(rise.mul(9)).add(time.mul(0.004)), rise.mul(34).sub(turn.mul(4)))).mul(smooth01(vec2(turn.mul(6), rise.mul(9).add(4))));
    sky = mix(sky, low, smoothstep(0.26, 0.6, wisp).mul(smoothstep(0.02, 0.1, rise)).mul(0.55));

    const off = vec2(turn, rise).sub(vec2(...SUN.at)).toVar();
    const away = length(off).toVar();
    const warm = byDay(light, WARM);
    const ring = exp(abs(away.sub(RING.wide)).div(RING.thick).negate()).mul(0.22);
    const dogs = exp(length(vec2(abs(off.x).sub(RING.wide), off.y.mul(1.4))).mul(-70)).mul(0.8);
    sky = mix(sky, warm, clamp(ring.add(dogs).add(exp(away.mul(-22)).mul(0.75)), 0, 1));
    sky = mix(sky, vec3(1.25), over(away.negate().add(SUN.wide)));

    // The mountains: ridges folded out of noise, lit on the side towards the sun.
    const fold = (x) => abs(smooth01(vec2(x, 3)).sub(0.5)).mul(-2).add(1);
    const height = (x) => fold(x.mul(5)).mul(0.6).add(fold(x.mul(13).add(7)).mul(0.28)).add(fold(x.mul(31).add(2)).mul(0.12)).pow(2);
    const top = height(turn).mul(HIGH).toVar();
    const inside = over(top.sub(rise));
    const face = smooth01(vec2(turn.mul(60).add(rise.mul(260)), rise.mul(90))).toVar();
    const snowy = smoothstep(DOWN - 0.1, DOWN + 0.1, rise.div(HIGH).add(face.sub(0.5).mul(0.7)));
    const peaks = mix(byDay(light, ROCK), byDay(light, SNOW), snowy.mul(smoothstep(0.35, 0.55, face).mul(0.45).add(0.55)));
    sky = mix(sky, mix(peaks, low, exp(rise.max(0).mul(-55)).mul(0.6).add(0.2)), inside);
    const colour = mix(sky, low, over(rise.negate()));

    return {
      colour: colour.add(dither()),
      frame: ({ camera }) => view.update(camera),
    };
  },
};
