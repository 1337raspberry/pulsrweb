// Polished chrome in a studio that is worked out rather than drawn: a pale sky over a hard
// black horizon, a softbox overhead, and under the horizon a row of upright lamps, one to a
// band of the sound, as tall as it is loud. They are never seen themselves, only as light
// running along the metal. For the `sigil` shape, whose metal stands facing the eye.
import { Fn, abs, clamp, dot, exp, float, floor, fract, fwidth, int, ivec2, length, max, min, mix, normalize, reflect, sin, smoothstep, textureLoad, vec2, vec3 } from 'three/tsl';

// The row of lamps, the bass in the middle and the treble out to both sides: how many to a
// side, the share of its place each fills, how far down their feet are and how far up the
// loudest reaches (as the upward part of a direction).
export const LAMPS = 11;
const LAMP_FILLS = 0.5;
const FOOT = -0.86;
const TOP = -0.1;
// How bright the lamps, the softbox and the horizon are, 1 being white.
const LAMP = 2.4;
const BOX = 2.1;
const HORIZON = 1.25;
// How strongly the lamps take the palette's colours, from the bass to the treble.
const COLOURED = 0.6;
// Into how many strips to a side the softbox is parted, each as bright as its own band is
// loud, and the least that a strip shines.
const STRIPS = 5;
const STRIP = 0.3;
// The brightest that light comes to: over KNEE it is held back more and more, towards MOST, so
// that a bar and the gap beside it stay two things when all of it is loud.
const KNEE = 0.75;
const MOST = 1.7;
// How far the lamps are taken to be: a point this many units along the emblem sees them
// moved by one unit of direction, so that they slide along a blade.
const NEARNESS = 0.045;
// How fast it sways across and up, in radians a second, and how far.
const WALK = [0.31, 0.23];
const WALKED = 0.11;
// The softest and the hardest the studio's edges are drawn.
const SHARP = 0.012;
const BLURRED = 0.6;

// `lamps` is a texture whose first row is how loud each of the lamps' bands is.
export function chromeOf(c, { lamps, open }) {
  const { stops, light } = c;
  const tint = mix(stops[1], stops[2], 0.5);
  // A palette's colour thinned out to a tinge.
  const tinged = (amount) => mix(vec3(1), tint.div(max(max(tint.x, max(tint.y, tint.z)), 0.05)), amount);

  // A lamp's colour by where it is in the row, 0 bass to 1 treble: the palette's, whitened.
  const graded = (at) => {
    const own = mix(stops[1], stops[2], at).toVar();
    return mix(vec3(1), own.div(max(max(own.x, max(own.y, own.z)), 0.05)), COLOURED);
  };
  // The one colour that is not the palette's: what glows inside the core is red hot.
  const ember = vec3(1, 0.16, 0.03);

  // What the studio shows along the direction `d`, softened over `soft`.
  const studio = Fn(([d, soft]) => {
    const y = d.y.add(d.x.mul(0.05)).toVar();
    const edge = (at, wide = 1) => smoothstep(float(at).sub(soft.mul(wide)), float(at).add(soft.mul(wide)), y);
    const over = edge(0).toVar();
    // The sky: white on the horizon, gone to a deep colour a little way up.
    const rise = clamp(y, 0, 1);
    const pale = exp(rise.mul(-6.5)).mul(HORIZON).add(0.035);
    const skyDark = mix(tinged(0.95).mul(pale), vec3(pale), exp(rise.mul(-9)));
    // Beneath: black, with a little light come back off the floor.
    const floorDark = tinged(0.8).mul(smoothstep(0.25, 1, y.negate()).mul(0.1).add(0.006));

    // In daylight the sky is white and the floor silver, with a black line where they meet.
    const skyDay = mix(vec3(1.12), tinged(0.35).mul(0.14), smoothstep(0.08, 0.72, rise));
    const floorDay = mix(vec3(0.015), vec3(0.72), smoothstep(0.12, 0.95, y.negate()));

    // The softbox, a square of light straight overhead and a little in front.
    const on = vec2(d.x, d.z.sub(0.5)).div(max(y, 0.1)).toVar();
    const half = soft.mul(1.6).add(0.02);
    const inside = (v, reach) => smoothstep(half.negate(), half, float(reach).sub(abs(v)));
    const strip = abs(on.x).div(0.62).mul(STRIPS).toVar();
    const band = clamp(floor(strip), 0, STRIPS - 1).mul((LAMPS - 1) / (STRIPS - 1));
    const played = textureLoad(lamps, ivec2(int(band.add(0.5)), 0)).x;
    const blurs = soft.mul(STRIPS * 1.6);
    const parts = mix(smoothstep(blurs.negate(), blurs, float(0.36).sub(abs(fract(strip).sub(0.5)))), float(0.72), smoothstep(0.35, 1, blurs));
    const box = inside(on.x, 0.62).mul(inside(on.y, 0.3)).mul(smoothstep(0.3, 0.5, y)).mul(parts).mul(played.mul(1 - STRIP).add(STRIP));

    // The lamps.
    const place = abs(d.x).mul(LAMPS).toVar();
    const which = clamp(floor(place), 0, LAMPS - 1);
    const loud = textureLoad(lamps, ivec2(int(which), 0)).x.toVar();
    const wide = soft.mul(LAMPS);
    const beside = smoothstep(wide.negate(), wide, float(LAMP_FILLS * 0.5).sub(abs(fract(place).sub(0.5))));
    // Seen too small to be told apart, they run together into an even light.
    const apart = mix(beside, float(LAMP_FILLS), smoothstep(0.35, 1.1, wide));
    const reach = float(FOOT).add(loud.mul(TOP - FOOT));
    const lit = apart.mul(edge(FOOT)).mul(smoothstep(soft.negate(), soft, reach.sub(y))).mul(smoothstep(-0.35, -0.05, d.z)).mul(smoothstep(0.01, 0.08, loud)).toVar();

    const dark = mix(floorDark, skyDark, over).add(vec3(box.mul(BOX))).add(graded(which.div(LAMPS - 1)).mul(lit).mul(LAMP));
    // On paper the lamps are black cards, which is how polished metal is given its edges.
    const day = mix(mix(floorDay, skyDay, over).add(vec3(box.mul(0.3))), tinged(0.4).mul(0.02), lit.mul(0.92));
    return mix(dark, day, light);
  });

  // The metal at the world point `p` facing `n`, as the eye sees it. `shut` is how closed in
  // it is, 0 to 1; `rough` softens what it mirrors; `film` is how much of a thin film of
  // colour lies on it; and `shade` darkens or tints it. `even` is a normal that turns as fast
  // as `n` does but has no break in it, where `n` has one: how fast it turns across a pixel is
  // how much of the studio the pixel takes in.
  const metal = ({ p, n, even = n, shut = float(0), rough = float(0), film = float(0.35), shade = vec3(1) }) => {
    const toEye = normalize(c.camera.position.sub(p));
    const facing = dot(n, toEye);
    // A face turned just past the edge is seen edge on, never from behind.
    const m = normalize(n.add(toEye.mul(max(float(0.02).sub(facing), 0))));
    const bounce = reflect(toEye.negate(), m).toVar();
    const soft = clamp(length(fwidth(even)).mul(2.2).add(rough), SHARP, BLURRED).toVar();
    // The studio is walked slowly round, so that the light on still metal is never quite still.
    const walked = vec3(sin(c.time.mul(WALK[0])), sin(c.time.mul(WALK[1])).mul(0.5), 0).mul(WALKED);
    const d = normalize(bounce.add(vec3(p.x, p.y, 0).mul(NEARNESS)).add(walked)).toVar();
    const ndv = clamp(facing, 0, 1).toVar();
    const seen = studio(d, soft).toVar();
    // The film: the colours of a coat a few hundred nanometres thick, faintest head on.
    const thick = float(5.2).add(ndv.mul(4.5)).add(sin(p.x.mul(0.9).add(p.y.mul(1.3))).mul(0.7));
    const oily = sin(vec3(0, 2.1, 4.2).add(thick)).mul(0.5).add(0.5);
    const coat = mix(vec3(1), mix(oily, tinged(0.9), 0.6), film.mul(float(1).sub(ndv).pow(1.5)));
    const answer = mix(vec3(0.86, 0.89, 0.93), vec3(1), float(1).sub(ndv).pow(5));
    // The light inside the core, on whatever is turned to it.
    const inwards = vec3(0, 0, 0.35).sub(p).toVar();
    const near = float(1).div(dot(inwards, inwards).mul(0.55).add(0.6));
    const caught = max(dot(bounce, normalize(inwards)), 0).pow(5).mul(near).mul(open).mul(3.2);
    const spill = ember.mul(caught).mul(mix(1, 0.5, light));
    const kept = mix(1, 0.1, clamp(shut, 0, 1));
    const all = seen.mul(answer).mul(coat).mul(shade).mul(kept).add(spill.mul(mix(1, 0.5, clamp(shut, 0, 1)))).toVar();
    // Held back by its brightest part, so that it keeps its colour.
    const top = max(all.x, max(all.y, all.z)).max(1e-4).toVar();
    const over = max(top.sub(KNEE), 0);
    return all.mul(min(top, KNEE).add(over.div(over.div(MOST - KNEE).add(1))).div(top));
  };

  return { metal, tinged, ember };
}
