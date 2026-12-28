// A cartoon's summer sky: deep flat blue paling to the horizon, heaps of white cloud cut out
// with scissors, and two lines of low green hills along the sea. On a dark palette it is
// night over the same hills, with stars and a moon. The palette's first colour dyes the air.
import { clamp, exp, length, mix, smoothstep, vec2, vec3 } from 'three/tsl';
import { DOME_ZOOM, centred, createView, dither, stars } from '../lib/backdrop-kit.js';
import { byDay, cloudBank, hillsAt, over } from '../lib/backdrop-cut.js';

const TOP = ['#1c80ea', '#070f2a'];
const PALE = ['#b4e8ff', '#23406e'];
const CLOUD = { lit: ['#ffffff', '#5f7aa8'], shaded: ['#cfe9fb', '#31486f'] };
const HILLS = [['#8fd0c0', '#1c3358'], ['#5fbd86', '#13233f']];
// How far the palette's first colour dyes the air.
const DYED = 0.12;
// The hills' heights, in radians, the further line first, and how far each is lost in the air.
const HIGH = [0.045, 0.028];
const LOST = [0.35, 0.12];
// The clouds: how fast they drift, in radians a second, and the two banks of them.
const DRIFT = 0.0022;
const BANKS = {
  far: { heaps: 26, seed: 61, big: [0.2, 0.55] },
  near: { heaps: 17, seed: 17, big: [0.3, 0.95] },
};
// The moon: its heading and height, and its size, in radians.
const MOON = { at: [-0.1, 0.09], wide: 0.02 };

export default {
  name: 'cutout',
  home: true,
  build: ({ uv, stops, light, resolution, time, pinned }) => {
    const view = createView();
    const p = centred(uv, resolution);
    const horizon = pinned ? view.horizon : clamp(view.horizon, 0.34, 0.6);
    const turn = p.x.div(DOME_ZOOM).toVar();
    const rise = uv.y.sub(horizon).div(DOME_ZOOM).toVar();

    const top = mix(byDay(light, TOP), stops[0], DYED);
    const pale = mix(byDay(light, PALE), stops[0], DYED * 0.6);
    let sky = mix(pale, top, exp(rise.max(0).mul(-10)).oneMinus());

    // By night, stars and a moon. A look is built again when the light changes, so by day they
    // are left out altogether.
    if (light.value < 0.5) {
      const sprinkled = stars(p, { cells: 22, share: 0.22, seed: 3, resolution, size: 1.5, time, twinkle: 0.3 }).add(stars(p, { cells: 46, share: 0.2, seed: 8, resolution, size: 1.1 }).mul(0.6));
      sky = sky.add(vec3(0.75, 0.87, 1).mul(sprinkled).mul(smoothstep(0.01, 0.12, rise)));
      const off = length(vec2(turn, rise).sub(vec2(...MOON.at)));
      sky = mix(sky, vec3(0.93, 0.95, 0.86), over(off.negate().add(MOON.wide)));
      sky = sky.add(vec3(0.2, 0.3, 0.5).mul(exp(off.mul(-12))).mul(0.35));
    }

    // Two banks of cloud, the further one paler and lower.
    const back = cloudBank(turn.add(time.mul(DRIFT * 0.6)).add(4), rise.add(0.004), BANKS.far);
    sky = mix(sky, mix(mix(byDay(light, CLOUD.shaded), byDay(light, CLOUD.lit), back.lit), pale, 0.45), back.cover);
    const front = cloudBank(turn.add(time.mul(DRIFT)), rise, BANKS.near);
    sky = mix(sky, mix(byDay(light, CLOUD.shaded), byDay(light, CLOUD.lit), front.lit), front.cover);

    // The hills.
    HILLS.forEach((colour, i) => {
      const high = hillsAt(turn.add(i * 3.1), 4 + i * 7).mul(HIGH[i]);
      sky = mix(sky, mix(byDay(light, colour), pale, LOST[i]), over(high.sub(rise)));
    });
    // Under the horizon the air is as it is along it.
    const colour = mix(sky, pale, over(rise.negate()));

    return {
      colour: colour.add(dither()),
      frame: ({ camera }) => view.update(camera),
    };
  },
};
