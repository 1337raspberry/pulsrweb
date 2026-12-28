// The sky of a Japanese woodblock print: a band of blue wiped away down the block into warm
// paper, a red sun, bars of mist, and one far mountain with snow on it. On a dark palette it
// is a night print: indigo wiped into grey, with a pale moon. The palette's last colour dyes
// the sun a little.
import { abs, clamp, exp, float, fwidth, length, max, min, mix, pow, sin, smoothstep, vec2 } from 'three/tsl';
import { DOME_ZOOM, centred, createView, dither } from '../lib/backdrop-kit.js';
import { byDay, over, smooth01 } from '../lib/backdrop-cut.js';

const TOP = ['#2f6a92', '#0a1530'];
const MIDDLE = ['#a9c3bd', '#22375c'];
const PALE = ['#f3e2bd', '#5c6f8c'];
const MIST = ['#f8edd4', '#7d8ca3'];
const ROCK = ['#4b6c86', '#16284a'];
const FOOT = ['#93a9a6', '#33496d'];
const SNOW = ['#fbf4e2', '#c3cedb'];
const INK = ['#1a2a44', '#050b1a'];
const SUN = { high: ['#d8432b', '#f1ecd8'], low: ['#e87a4c', '#d5dbe0'] };
// The sun's place and size, and the mountain's place, height and half-width, in radians.
const SUN_AT = { at: [-0.12, 0.083], wide: 0.034 };
const PEAK = { at: 0.085, high: 0.115, half: 0.27 };
// How far the palette dyes the sun.
const DYED = 0.12;
// The bars of mist: height, middle, half-length and half-thickness, in radians.
const BARS = [[0.043, 0.2, 0.09, 0.006], [0.031, 0.05, 0.08, 0.005], [0.064, -0.2, 0.08, 0.006], [0.053, -0.13, 0.06, 0.0045], [0.02, -0.27, 0.12, 0.006], [0.12, 0.3, 0.08, 0.005], [0.109, 0.35, 0.07, 0.0045]];

export default {
  name: 'fujiyama',
  home: true,
  build: ({ uv, stops, light, resolution, time, pinned }) => {
    const view = createView();
    const p = centred(uv, resolution);
    const horizon = pinned ? view.horizon : clamp(view.horizon, 0.34, 0.6);
    const turn = p.x.div(DOME_ZOOM).toVar();
    const rise = uv.y.sub(horizon).div(DOME_ZOOM).toVar();
    const ink = byDay(light, INK);

    // The wipe: the block's grain shows where the ink was wiped thin.
    const grain = smooth01(vec2(turn.mul(9), rise.mul(420))).sub(0.5).mul(0.02);
    const up = rise.add(grain).toVar();
    let sky = mix(byDay(light, PALE), byDay(light, MIDDLE), smoothstep(0.05, 0.12, up).mul(0.75));
    sky = mix(sky, byDay(light, TOP), smoothstep(0.1, 0.18, up));

    const off = vec2(turn, rise).sub(vec2(...SUN_AT.at)).toVar();
    const face = mix(mix(byDay(light, SUN.low), byDay(light, SUN.high), smoothstep(-0.03, 0.03, off.y)), stops[2], DYED);
    sky = mix(sky, face, over(float(SUN_AT.wide).sub(length(off))));

    // The mountain: a cone whose sides sweep out, its snow running down it in tongues.
    const side = abs(turn.sub(PEAK.at)).div(PEAK.half).toVar();
    const slope = pow(max(side.oneMinus(), 0), 1.9);
    const top = min(slope.mul(1.12), 0.955).mul(PEAK.high).add(smooth01(vec2(turn.mul(60), 3)).mul(0.0022).mul(slope)).toVar();
    const inside = over(top.sub(rise));
    const share = rise.div(PEAK.high).toVar();
    const tongues = smooth01(vec2(turn.sub(PEAK.at).mul(52).div(share.oneMinus().mul(1.5).add(0.35)), 7)).mul(0.36).add(smooth01(vec2(turn.mul(120), 2)).mul(0.1));
    const rock = mix(byDay(light, FOOT), byDay(light, ROCK), smoothstep(0.02, 0.6, share.add(grain.mul(4))));
    const peak = mix(rock, byDay(light, SNOW), over(share.sub(0.42).sub(tongues)));
    sky = mix(sky, peak, inside);
    // Its outline, as the key block prints it.
    const line = fwidth(rise).mul(1.1).max(0.0007);
    sky = mix(sky, ink, smoothstep(line, line.mul(1.8), abs(top.sub(rise))).oneMinus().mul(smoothstep(0.03, 0.12, slope)).mul(0.85));

    // The bars of mist, round at their ends, drifting.
    BARS.forEach(([high, middle, half, thick], i) => {
      const x = turn.sub(middle).sub(sin(time.mul(0.02 + i * 0.004).add(i)).mul(0.03));
      const d = length(vec2(max(abs(x).sub(half), 0), rise.sub(high)));
      sky = mix(sky, byDay(light, MIST), over(float(thick).sub(d)));
    });
    // Low over the water the paper is bare.
    sky = mix(sky, byDay(light, PALE), exp(rise.max(0).mul(-70)).mul(0.7));
    const colour = mix(sky, byDay(light, PALE), over(rise.negate()));

    return {
      colour: colour.add(dither()),
      frame: ({ camera }) => view.update(camera),
    };
  },
};
