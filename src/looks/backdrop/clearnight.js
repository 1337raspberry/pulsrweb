// A clear night far from any town: blue-black overhead, a little paler low over the
// horizon, with few stars, small and sharp, and none under the horizon. On a light palette
// it is a pale overcast sky with the stars pricked in it in ink. The palette's first colour
// dyes the air a little.
import { clamp, exp, float, mix, smoothstep, vec3 } from 'three/tsl';
import { DOME_ZOOM, centred, createView, dither, stars } from '../lib/backdrop-kit.js';
import { byDay } from '../lib/backdrop-cut.js';

const TOP = ['#a9bcc6', '#01030c'];
const LOW = ['#dfe6e6', '#071737'];
const INK = ['#31506a', '#000000'];
const DYED = 0.05;
// The stars: large and few, then small and more, as `stars` in backdrop-kit.js takes them,
// each lot with its strength and its colour.
const LOTS = [
  { cells: 13, share: 0.3, seed: 4, size: 1.05, strength: 1.5, tint: [0.8, 0.9, 1] },
  { cells: 29, share: 0.2, seed: 9, size: 0.8, strength: 0.9, tint: [1, 0.93, 0.82] },
  { cells: 55, share: 0.13, seed: 6, size: 0.65, strength: 0.6, tint: [0.8, 0.88, 1] },
];
const TWINKLE = 0.25;
// Between these heights over the horizon, in radians, the stars come out of the haze.
const CLEARS = [0.012, 0.09];

export default {
  name: 'clearnight',
  home: true,
  build: ({ uv, stops, light, resolution, time, pinned }) => {
    const view = createView();
    const p = centred(uv, resolution);
    const horizon = pinned ? view.horizon : clamp(view.horizon, 0.34, 0.6);
    const rise = uv.y.sub(horizon).div(DOME_ZOOM).toVar();
    const air = mix(mix(byDay(light, LOW), byDay(light, TOP), exp(rise.max(0).mul(-15)).oneMinus()), stops[0], float(DYED).mul(light.mul(0.85).add(0.15)));
    let sum = vec3(0);
    for (const { strength, tint, ...lot } of LOTS) {
      sum = sum.add(vec3(...tint).mul(stars(p, { ...lot, resolution, time, twinkle: TWINKLE }).mul(strength)));
    }
    const seen = sum.mul(smoothstep(CLEARS[0], CLEARS[1], rise)).toVar();
    const colour = mix(air.add(seen), mix(air, byDay(light, INK), seen.g.clamp(0, 0.8)), light);
    return {
      colour: colour.add(dither()),
      frame: ({ camera }) => view.update(camera),
    };
  },
};
