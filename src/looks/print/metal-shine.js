// Polished metal in one ink, for tubes: a studio of a broad softbox with a hot heart, a hard
// dark horizon and a cold light round the rim. On the side turned from the softbox the tube
// mirrors a row of strip lamps, one to a stretch of the spectrum, so that each runs along it
// as a line, and a line is as bright at every point as its band was when that bit of sound
// passed: the sound's own picture, wrapped round the metal and running down it.
import { abs, cameraPosition, clamp, dot, exp, float, floor, fract, fwidth, length, max, mix, normalize, reflect, sin, smoothstep, vec2, vec3 } from 'three/tsl';

// Lamps in the row, and the share of its place each fills.
const LAMPS = 9;
const FILLS = 0.3;
// The way the softbox lies, on the picture.
const TOWARDS = [-0.45, 0.89];
// How soft the studio's edges are at their sharpest and at their most blurred.
const SHARP = 0.01;
const BLURRED = 0.75;

// `ramp` turns a brightness into a colour, `cold` is the colour of the light on the rim, and
// `glow` of what is lit from within, between a hose's ribs and in the seams.
export function metalOf(c, { ears, ramp, cold, glow }) {
  return ({ p, n, back, band, groove, share, shut = float(0), rough = float(0) }) => {
    const toEye = normalize(cameraPosition.sub(p)).toVar();
    const facing = dot(n, toEye).toVar();
    // A face turned just past the edge is seen edge on, never from behind.
    const m = normalize(n.add(toEye.mul(max(float(0.02).sub(facing), 0)))).toVar();
    const d = reflect(toEye.negate(), m).toVar();
    // How far the metal turns within a pixel, so that nothing is drawn finer than can be seen.
    const soft = clamp(length(fwidth(n)).mul(1.5).add(rough), SHARP, BLURRED).toVar();
    // Straight back to the eye is 1, straight on past the metal -1.
    const e = dot(d, toEye).add(p.x.mul(0.02)).add(sin(c.time.mul(0.4).add(p.y.mul(0.5))).mul(0.03)).toVar();
    const lit = smoothstep(-0.5, 0.7, dot(normalize(d.xy.add(vec2(1e-4, 0))), vec2(...TOWARDS))).toVar();
    const heard = ears.at(band.add(0.5).div(ears.bands), back).toVar();
    const edge = (at, wide = 1) => smoothstep(float(at).sub(soft.mul(wide)), float(at).add(soft.mul(wide)), e);
    // The softbox: a wash cut off hard by the horizon, a hot heart in it, a thin second line.
    const wash = exp(e.sub(0.42).mul(2.5).pow(2).negate()).mul(edge(-0.12)).mul(0.62);
    const spread = soft.mul(0.6).add(0.085).toVar();
    const heart = exp(e.sub(0.3).div(spread).pow(2).negate()).mul(float(0.085).div(spread)).mul(heard.mul(0.9).add(1.35));
    const line = smoothstep(0, soft.add(0.02), abs(e.add(0.27))).oneMinus().mul(0.55).mul(float(0.05).div(soft.add(0.05)).min(1));
    const back2 = exp(e.add(0.02).mul(5).pow(2).negate()).mul(0.16).mul(lit.oneMinus());
    // The lamps.
    const place = e.add(0.42).div(1.36).mul(LAMPS).toVar();
    const which = clamp(floor(place), 0, LAMPS - 1);
    const loud = ears.at(which.add(0.5).div(LAMPS), back).toVar();
    const wide = soft.mul(LAMPS * 0.7);
    const strip = mix(smoothstep(wide.negate(), wide, float(FILLS / 2).sub(abs(fract(place).sub(0.5)))), float(FILLS), smoothstep(0.25, 0.9, wide));
    const lamps = strip.mul(smoothstep(0, 0.4, place)).mul(smoothstep(LAMPS - 0.4, LAMPS, place).oneMinus()).mul(smoothstep(0.2, 0.95, loud).mul(0.86).add(0.14)).mul(lit.oneMinus().mul(0.92).add(0.08)).mul(1.5).mul(smoothstep(0.2, 0.5, rough).oneMinus());
    const fresnel = float(1).sub(clamp(facing, 0, 1)).pow(4).mul(0.6).add(0.75);
    const deep = smoothstep(-9, 1, p.z).oneMinus();
    const kept = shut.oneMinus().mul(mix(1, 0.4, deep)).mul(groove.mul(0.85).oneMinus()).toVar();
    // In a white room the floor is white too.
    const floorLight = smoothstep(-0.75, -0.2, e).oneMinus().mul(lit.oneMinus().mul(0.4).add(0.12)).mul(c.light);
    const bright = wash.add(heart).add(line).mul(lit).add(back2).add(floorLight).add(0.025).mul(fresnel).add(lamps).mul(kept).toVar();
    const rim = smoothstep(-0.97, float(-0.8).add(soft.mul(0.5)), e).oneMinus().mul(lit.oneMinus().mul(0.9).add(0.1)).mul(kept).mul(mix(1.15, 0.3, soft.div(BLURRED)));
    const inside = groove.mul(smoothstep(0.15, 1, heard).mul(2.2).add(0.03)).mul(mix(1, 0.4, deep));
    const seen = mix(ramp(bright).add(cold.mul(rim)), cold.mul(0.6), c.light.mul(rim).mul(0.6)).add(glow.mul(inside));
    return mix(ramp(float(0.05)), max(seen, vec3(0)), share);
  };
}
