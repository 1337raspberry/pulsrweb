// The small screens on the wheel of the `demodisc` menu: what each shows, worked out for one of
// its few dots at a time, and what it is called. Every one is the sound in a crude way of its
// own: now at its full size, and what was heard going off into the picture.
import { abs, clamp, float, floor, fract, length, max, min, mix, mod, select, sin, smoothstep, step, vec2, vec3 } from 'three/tsl';

// How many dots a screen is across and down, inside its frame.
export const DOTS = [44, 33];

// The name of each and what the disc lets you do with it, in the order of the pictures below.
export const TITLES = [
  ['SUB BASEMENT', 'PLAYABLE'],
  ['HISS PATROL', 'PLAYABLE'],
  ['KICK 2', 'KICK 1 NOT REQUIRED'],
  ['RADIO WEATHER', 'ROLLING DEMO'],
  ['SUBCLEAR RALLY', 'PLAYABLE'],
  ['CLIPPING', 'DEMOSCENE'],
  ['BALL GAME', 'IN DEVELOPMENT'],
];

// `g` is the dot, 0 to 1 from the bottom left; `past` stretches how long ago things were.
export function createShows({ ears, time, signals, past, roles }) {
  const { cool, hot, gold, night, glare } = roles;
  const dotOf = vec2(1 / DOTS[0], 1 / DOTS[1]);
  const ago = (d) => d.mul(past);
  const on = (yes) => select(yes, float(1), float(0));
  return [
    // Rooms under rooms: a stair of cellars going down, each lit as high as its band.
    (g) => {
      const n = floor(g.x.mul(11)).toVar();
      const f = fract(g.x.mul(11));
      // The lowest step is always lit, so that the cellar is never quite dark.
      const level = ears.heard(n.add(0.5).div(11)).max(0.09).toVar();
      const rung = fract(g.y.mul(DOTS[1] / 3));
      const lit = on(floor(g.y.mul(DOTS[1] / 3)).add(0.5).mul(3 / DOTS[1]).lessThan(level)).mul(on(f.lessThan(0.78))).mul(on(rung.lessThan(0.7)));
      const was = ears.at(n.add(0.5).div(11), ago(g.y.mul(26)));
      return mix(mix(night, cool.mul(0.55), was.mul(on(f.lessThan(0.78))).mul(0.8)), mix(hot, gold, g.y.mul(1.2).clamp(0, 1)), lit);
    },
    // Hills going away under an evening sky, the nearest now.
    (g) => {
      const rgb = mix(gold, hot, smoothstep(0.35, 1, g.y)).mul(1.1).toVar();
      const sun = length(g.sub(vec2(0.7, 0.74)).mul(vec2(1.33, 1)));
      rgb.assign(mix(rgb, glare, on(sun.lessThan(0.13)).mul(on(fract(g.y.mul(DOTS[1] / 4)).greaterThan(0.26)))));
      for (let k = 5; k >= 0; k--) {
        const back = k / 5;
        const line = float(0.06 + back * 0.4).add(ears.at(abs(g.x.sub(0.5)).mul(2), ago(float(k * 5))).mul(0.5 * (1 - back * 0.55))).toVar();
        const rim = on(line.sub(g.y).lessThan(dotOf.y.mul(1.2)));
        rgb.assign(mix(rgb, mix(mix(night, cool, back * 0.85), glare, rim.mul(0.4 + 0.6 * (1 - back))), on(g.y.lessThan(line))));
      }
      return rgb;
    },
    // A door seen down a passage, thrown open by the kick: squares running away.
    (g) => {
      const q = abs(g.sub(0.5).mul(vec2(1.33, 1))).toVar();
      const r = max(q.x.mul(0.75), q.y).toVar();
      const deep = float(0.09).div(r.max(0.02)).toVar();
      const was = ears.at(float(0.07), ago(deep.mul(-22).add(24).max(0))).toVar();
      const seam = on(fract(deep.mul(3).add(time.mul(1.2))).lessThan(0.34));
      const wall = mix(night, cool, was.mul(0.9)).add(hot.mul(seam.mul(was.pow(2))));
      return mix(wall, mix(gold, glare, signals.beat), on(r.lessThan(ears.heard(0.07).mul(0.2).add(0.045))));
    },
    // Rain on a map: the last few seconds, falling, with the coast in white.
    (g) => {
      const was = ears.at(g.x, ago(g.y.oneMinus().mul(46))).toVar();
      const shades = [vec3(0, 0.03, 0.12), vec3(0.02, 0.32, 0.16), vec3(0.75, 0.72, 0.05), vec3(0.85, 0.05, 0.02)];
      const rgb = mix(shades[0], shades[1], step(0.18, was)).toVar();
      rgb.assign(mix(rgb, shades[2], step(0.45, was)));
      rgb.assign(mix(rgb, shades[3], step(0.72, was)));
      const coast = sin(g.x.mul(9).add(1)).mul(0.11).add(sin(g.x.mul(23)).mul(0.05)).add(0.42);
      rgb.assign(mix(rgb, vec3(0.9), on(abs(g.y.sub(coast)).lessThan(dotOf.y.mul(0.8)))));
      const head = ears.heard(g.x).mul(0.3);
      return mix(rgb, vec3(1), on(g.y.oneMinus().lessThan(head)).mul(on(mod(floor(g.x.mul(DOTS[0])), 2).lessThan(0.5))));
    },
    // A road at night: the town ahead is what is heard, and the kerbs carry the bass past.
    (g) => {
      const sway = sin(time.mul(0.7)).mul(0.12).toVar();
      const down = float(0.52).sub(g.y).max(0.008).toVar();
      const far = float(0.15).div(down).toVar();
      const x = g.x.sub(0.5).sub(sway.mul(far.mul(0.32).min(1))).div(down).toVar();
      const kerb = ears.at(float(0.08), ago(far.mul(11))).toVar();
      const tarmac = mix(vec3(0.05, 0.05, 0.09), vec3(0.9), on(abs(x).lessThan(0.05)).mul(on(fract(far.add(time.mul(2))).lessThan(0.5))));
      const verge = mix(mix(night, cool, 0.3), mix(glare, hot, on(fract(far.mul(1.5).add(time.mul(3))).lessThan(0.5))), on(abs(x).lessThan(1.32)).mul(kerb.mul(0.85).add(0.15)));
      const road = mix(verge, tarmac, on(abs(x).lessThan(1)));
      const sky = mix(gold, mix(hot, cool.mul(0.4), smoothstep(0.55, 0.85, g.y)), smoothstep(0.5, 0.62, g.y));
      const block = floor(g.x.mul(15)).toVar();
      const town = ears.heard(abs(block.add(0.5).div(15).sub(0.5)).mul(2)).mul(0.42).add(0.54);
      const window = on(mod(floor(g.x.mul(DOTS[0])).add(floor(g.y.mul(DOTS[1]))), 3).lessThan(0.5)).mul(on(sin(block.mul(37).add(floor(g.y.mul(DOTS[1])).mul(11))).greaterThan(0.2)));
      const light = max(on(abs(abs(x).sub(0.62)).lessThan(0.09)).mul(on(abs(far.sub(0.86)).lessThan(0.12))), float(0));
      return mix(select(g.y.lessThan(0.52), road, mix(sky, mix(night, gold, window.mul(0.8)), on(g.y.lessThan(town)))), vec3(1, 0.05, 0.02), light);
    },
    // A trace on a green tube, too loud for it, its peaks cut off flat.
    (g) => {
      const net = max(on(fract(g.x.mul(8)).lessThan(0.17)), on(fract(g.y.mul(6)).lessThan(0.16)));
      const rgb = vec3(0, 0.05, 0.02).add(net.mul(vec3(0.01, 0.12, 0.05))).toVar();
      for (const k of [2, 1, 0]) {
        const level = ears.at(abs(g.x.sub(0.5)).mul(2), ago(float(k * 4)));
        const wave = clamp(sin(g.x.mul(34).add(time.mul(9)).sub(k * 0.7)).mul(level).mul(0.8), -0.38, 0.38).add(0.5);
        const near = abs(g.y.sub(wave)).toVar();
        const fill = on(g.y.sub(0.5).mul(wave.sub(0.5)).greaterThan(0)).mul(on(abs(g.y.sub(0.5)).lessThan(abs(wave.sub(0.5))))).mul(0.3);
        rgb.assign(mix(rgb, vec3(0.35, 1, 0.45).mul([1, 0.45, 0.2][k]), max(on(near.lessThan(dotOf.y.mul(1.1))), k ? float(0) : fill)));
      }
      return mix(rgb, vec3(1, 0.1, 0.05), on(abs(abs(g.y.sub(0.5)).sub(0.42)).lessThan(dotOf.y.mul(0.6))).mul(on(mod(floor(g.x.mul(DOTS[0])), 4).lessThan(1.5))));
    },
    // A chrome ball over a chequered floor, thrown up by the bass, the floor rippling with the rest.
    (g) => {
      const horizon = 0.42;
      const down = float(horizon).sub(g.y).max(0.01).toVar();
      const far = float(0.6).div(down).toVar();
      const across = g.x.sub(0.5).div(down).mul(1.6).toVar();
      const check = mod(floor(across).add(floor(far.add(time.mul(1.5)))), 2);
      const wash = ears.at(abs(g.x.sub(0.5)).mul(2), ago(far.mul(3)));
      const floorTone = mix(glare.mul(0.85), hot, check).mul(wash.mul(0.75).add(0.35));
      const rgb = select(g.y.lessThan(horizon), floorTone, mix(glare, cool, smoothstep(horizon, 0.9, g.y))).toVar();
      const high = ears.heard(0.05).mul(0.38).add(0.38).toVar();
      const shade = length(g.sub(vec2(0.5, 0.17)).mul(vec2(1.33, 3.4)));
      rgb.mulAssign(on(shade.lessThan(high.mul(-0.2).add(0.36))).mul(-0.6).add(1));
      const b = g.sub(vec2(0.5, high)).mul(vec2(1.33, 1)).div(0.22).toVar();
      const y = b.y.add(b.x.mul(0.3)).toVar();
      const chrome = mix(mix(night, gold, smoothstep(-0.9, -0.1, y)), mix(glare, cool, smoothstep(0.1, 0.9, y)), step(0, y));
      const glint = on(length(b.sub(vec2(-0.35, 0.45))).lessThan(0.2));
      return mix(rgb, mix(chrome, vec3(1), glint), on(length(b).lessThan(1)));
    },
  ];
}
