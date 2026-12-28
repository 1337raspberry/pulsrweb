// Cold haze with technical drawing laid over it, as club flyers had: hairline circles round
// the middle, one of them a dial of ticks as long as the sound under each is loud, crosses
// that register the plates, rules along the edges, and a circle let go on every beat. The
// dial goes round one notch a beat. Sparse, and drawn a hair wide whatever the screen.
// Made for the sigil shape, which hangs at its middle.
import { abs, atan, clamp, exp, float, floor, fract, length, max, min, mix, mod, smoothstep, step, vec2, vec3 } from 'three/tsl';
import { centred, dither, recentLevel } from '../lib/backdrop-kit.js';
import { mx_noise_float } from '../lib/noise.js';

// The circles' radii, as shares of the picture's height, and the dial's: where its ticks
// start, how many there are and how long the loudest is.
const RINGS = [0.245, 0.452, 0.458];
const DIAL = 0.36;
const TICKS = 180;
const TICK = 0.045;
// The crosses: every this far across and down from the middle, and half their size.
const CROSSES = [0.56, 0.36];
const ARM = 0.012;
// The rules: how far in from the picture's edge, and from one mark to the next.
const INSET = 0.035;
const MARK = 0.0125;
// How fast a beat's circle opens, in heights a second, and how soon it is gone, in seconds.
const OPENS = 0.85;
const GONE = 0.55;

export default {
  name: 'flyer',
  home: true,
  colour: ({ uv, resolution, pixelRatio, background, stops, light, time, signals, ridge }) => {
    const p = centred(uv, resolution).toVar();
    const off = length(p).toVar();
    const px = pixelRatio.div(resolution.y);
    // A line where `d` is 0, `wide` CSS pixels across.
    const line = (d, wide = 1) => smoothstep(px.mul(Math.max(wide * 0.5 - 0.5, 0)), px.mul(wide * 0.5 + 0.5), abs(d)).oneMinus();

    // The haze: thickest behind the middle, in slow banks.
    const drift = mx_noise_float(vec3(p.mul(2.1).add(vec2(time.mul(0.02), 0)), time.mul(0.03))).mul(0.6)
      .add(mx_noise_float(vec3(p.mul(5.3), time.mul(0.04).add(9))).mul(0.3));
    const thick = exp(off.mul(off).mul(-3.4)).mul(drift.mul(0.45).add(1)).toVar();
    const night = background.mul(mix(0.35, 1.1, thick)).add(mix(stops[0], stops[1], 0.3).mul(thick.mul(signals.level.mul(0.05).add(0.075))));
    const steel = mix(vec3(0.4, 0.47, 0.56), stops[1], 0.12);
    const day = mix(background, background.mul(steel), thick.mul(0.72).add(0.04));

    let marks = float(0);
    const add = (amount) => { marks = max(marks, amount); };
    for (const r of RINGS) add(line(off.sub(r)).mul(0.5));
    // The dial, the bass at its foot and the treble at its head, alike on both sides.
    const turn = atan(p.x, p.y.negate()).toVar();
    const notch = signals.beats.add(smoothstep(0, 0.12, signals.sinceBeat)).sub(1).max(0);
    const slot = turn.div(Math.PI * 2).mul(TICKS).add(notch).toVar();
    const near = fract(slot).sub(0.5).mul(off).mul((Math.PI * 2) / TICKS);
    const heard = recentLevel(ridge, abs(turn).div(Math.PI), 2);
    const longer = select5(mod(floor(slot), 5));
    const inside = smoothstep(px.negate(), px, off.sub(DIAL)).mul(smoothstep(px.negate(), px, heard.mul(TICK).add(longer).add(DIAL).sub(off)));
    add(line(near).mul(inside).mul(0.8));

    // The crosses, and a line across the middle either way, broken round the emblem.
    const cell = vec2(...CROSSES);
    const from = abs(abs(p).sub(cell.mul(floor(abs(p).div(cell).add(0.5)))));
    const crossed = max(line(from.x).mul(step(from.y, ARM)), line(from.y).mul(step(from.x, ARM)));
    add(crossed.mul(step(0.2, off)).mul(0.9));
    add(max(line(p.y).mul(step(0.66, abs(p.x))), line(p.x).mul(step(0.462, abs(p.y)))).mul(0.45));

    // The rules, down both sides: every fifth mark longer.
    const wide = resolution.x.div(resolution.y).mul(0.5);
    const fromSide = wide.sub(INSET).sub(abs(p.x));
    const row = p.y.div(MARK);
    const long = select5(mod(floor(row.add(0.5)), 5)).mul(1.4).add(0.006);
    const mark = line(fract(row.add(0.5)).sub(0.5).mul(MARK)).mul(step(0, fromSide)).mul(step(fromSide, long)).mul(step(abs(p.y), 0.3));
    add(mark.mul(0.6));

    // A beat's circle, opening.
    const pings = signals.pings;
    const ring = (since) => line(off.sub(since.mul(OPENS).add(0.16)), 1.2).mul(clamp(float(1).sub(since.div(GONE)), 0, 1));
    add(max(ring(pings.x), ring(pings.y)).mul(0.8));

    const ink = mix(mix(stops[1], stops[2], 0.5).mul(0.55), min(stops[0], vec3(0.12, 0.15, 0.2)), light);
    const strength = marks.mul(mix(0.55, 0.6, light));
    return mix(mix(night, day, light), ink, strength).add(dither());
  },
};

// How much longer a mark is than its neighbours: every fifth, given its number within five.
function select5(n) {
  return smoothstep(0.4, 0.5, abs(n.sub(2))).oneMinus().mul(0.008).add(0.004);
}
