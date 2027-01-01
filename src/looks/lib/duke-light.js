// The light in the `duke` look, worked out by formula in each material: the orb is the one lamp, a
// glowing ball in the middle, and everything else is dark steel and water that shows it, seen
// through a thin fog that it lights. There are no shadow maps and no extra passes. By day it is a
// white hall lit from overhead, with the orb's colour thrown over whatever is near it.
import { Vector3, Vector4 } from 'three/webgpu';
import {
  Fn, atan, clamp, dot, exp, float, length, max, mix, normalize, reflect, smoothstep, sqrt, uniform, vec2, vec3,
} from 'three/tsl';
import { filmed, grained } from './duke-paint.js';
import { taking } from './ridge-rays.js';

// How much light falls away with the square of the distance from the orb.
const FALLS = 0.045;
// The light on a dull surface and in a mirror, and the light the room's fog sends into every
// corner, all against a glow of 1.
const DULL = 2;
const MIRROR = 17;
const FILL = 0.02;
// By night the room answers the square of the glow with the first of these and the glow itself with
// the second, so that it lies in the dark at an ordinary loudness and opens up on a loud passage. The
// third is always there, or the room would be gone altogether with nothing to hear.
const OPENS = [0.7, 0.35, 0.1];
// The glow round the orb: its strength, how fast it fades with the distance a line of sight keeps
// from the orb, at an ordinary loudness and at a loud one, and what is left of that fading in a
// flood of light.
const HALO = { strength: 0.62, tight: 1.7, fades: 1.05, flooded: 0.08 };
// How much of what is far off is lost in the fog, to a unit.
const FOG = 0.028;
// The same by day, past what stands about the orb.
const HAZE = 0.02;
// Where the hall's own light comes from, by day.
const OVERHEAD = new Vector3(0.35, 0.86, 0.38).normalize();

export function createLight(c, paint) {
  const light = {
    // How brightly the orb burns, 1 for a loud passage, how much of a drop's flood is left, its
    // radius and where it is.
    glow: uniform(0.5), flood: uniform(0), radius: uniform(0.6), middle: uniform(new Vector3()),
    // How far out a drop's shock has got, and how strong it still is.
    shock: uniform(0), shocked: uniform(0),
    // Where the last arc of lightning left the metal, and how bright it still is.
    spark: uniform(new Vector4(0, 0, 0, 0)),
  };
  const { day } = paint;
  const { glow, flood, radius, middle, shock, shocked, spark } = light;
  const { metal, far, room } = paint;
  const power = (day ? glow : glow.mul(glow.mul(OPENS[0]).add(OPENS[1])).add(OPENS[2])).add(flood.mul(3.4));
  // The halo keeps more of its strength in a quiet passage than the room does, and draws in close.
  const halo = day ? power : mix(glow, power, 0.4);
  const fading = day ? float(HALO.fades) : mix(HALO.tight, HALO.fades, smoothstep(0.55, 1.5, glow));

  // The fog's own light along a ray from `eye` along `way`, as far as `reach`: how much of it there
  // is, summed exactly for a lamp in an even fog, and how near the orb it is, 1 beside it. It is
  // thickest close about the orb, and nothing of what lies behind the orb is counted for a thing
  // that stands before it.
  const airlight = Fn(([eye, way, reach]) => {
    const to = middle.sub(eye).toVar();
    const along = dot(to, way).toVar();
    const off = length(to.sub(way.mul(along))).toVar();
    const w = sqrt(off.mul(off).add(0.34)).toVar();
    const sum = atan(reach.sub(along).div(w)).add(atan(along.div(w))).div(w);
    const fades = exp(off.sub(radius.mul(0.7)).max(0).mul(mix(fading, HALO.flooded, flood)).negate());
    // A drop's shock lights the shell of fog it is passing through, which is seen edge on at its rim.
    const shell = off.sub(shock).mul(1.9).toVar();
    const ring = exp(shell.mul(shell).negate()).mul(shocked).mul(smoothstep(-1, 1.5, reach.sub(along)));
    return vec2(max(sum, 0).mul(fades).mul(HALO.strength).mul(halo).add(ring.mul(0.42)), fades);
  }).setLayout(taking('dukeAir', 'vec2', { eye: 'vec3', way: 'vec3', reach: 'float' }));

  // That light in its colours: the glow's own beside the orb, deepening away from it.
  const hazed = (air) => mix(metal, paint.glow, air.y.mul(air.y)).mul(air.x);

  // By day it is a stain in the air instead, 0 to 1.
  const inkOf = (air) => exp(air.x.mul(-0.36)).oneMinus().mul(0.92);

  // What `eye` sees of a surface at `p` facing `n`. `skin` is how much it blurs what it mirrors, how
  // pale it is and how much of the light it is open to, and `lit` is light of its own, each 0 to 1.
  const surface = Fn(([eye, p, facing, skin, lit]) => {
    const n = normalize(facing);
    const out = p.sub(eye).toVar();
    const reach = length(out).toVar();
    const way = out.div(reach).toVar();
    const to = middle.sub(p).toVar();
    const square = dot(to, to).toVar();
    const facingIt = dot(n, to.div(sqrt(square))).toVar();
    const seen = clamp(dot(n, way).negate(), 0, 1).toVar();
    const past = skin.z;
    const near = float(1).div(square.mul(FALLS).add(1)).toVar();

    // The orb in the metal: how near the mirrored ray passes it, against how wide the metal's
    // grain has spread by then. A narrow light in a broad one, as oiled steel has.
    const r = reflect(way, n).toVar();
    const along = dot(to, r).toVar();
    const miss = length(to.sub(r.mul(along))).toVar();
    const lobe = (blur) => {
      const wide = max(along, 0).mul(blur).add(radius.mul(0.85)).toVar();
      const s = miss.div(wide).toVar();
      return exp(s.mul(s).mul(-1.5)).mul(radius.div(wide)).mul(smoothstep(0, 0.6, along));
    };
    const mirrored = lobe(skin.x).add(lobe(skin.x.mul(2.6).add(0.12)).mul(0.42)).mul(past).toVar();
    const grazing = float(1).sub(seen).pow(4).toVar();
    // What an arc throws on the metal it leaves.
    const flash = spark.xyz.sub(p).toVar();
    const struck = spark.w.mul(clamp(dot(n, normalize(flash)).mul(0.7).add(0.3), 0, 1)).div(dot(flash, flash).mul(5).add(0.25)).toVar();
    // A drop's shock as it passes over.
    const passing = sqrt(square).sub(shock).mul(1.3).toVar();
    const hit = exp(passing.mul(passing).negate()).mul(shocked).toVar();

    if (day) {
      // White enamel, bright steel and black rubber under a soft light from overhead: each mirrors a
      // white ceiling over a grey floor, with the dark line of the horizon between, and goes darker
      // where it turns from the eye. The orb's colour lies over all that faces it.
      const tint = mix(vec3(0.022, 0.024, 0.03), vec3(0.8, 0.825, 0.85), skin.y);
      const above = dot(n, vec3(...OVERHEAD)).mul(0.5).add(0.5).toVar();
      const ceiling = smoothstep(-0.12, 0.42, r.y).toVar();
      const horizon = exp(r.y.add(0.08).mul(4.2).pow2().negate());
      const about = mix(0.2, 1.12, ceiling).sub(horizon.mul(0.2));
      const soft = mix(0.2, 1, above.mul(above)).mul(mix(0.3, 1, smoothstep(0, 0.6, seen))).mul(mix(0.35, 1, skin.z)).toVar();
      const body = tint.mul(soft.mul(0.62).add(about.mul(0.4).mul(skin.z))).toVar();
      const thrown = clamp(facingIt.mul(0.85).add(0.15), 0, 1).mul(near).mul(past).mul(power).mul(1.5);
      body.assign(mix(body, metal.mul(soft.mul(0.7).add(0.2)), clamp(thrown.mul(mix(0.3, 0.85, skin.y)).add(hit.mul(0.6)), 0, 0.9)));
      body.addAssign(ceiling.mul(grazing.mul(0.3).add(clamp(dot(r, vec3(...OVERHEAD)), 0, 1).pow(22).mul(0.5))));
      body.assign(mix(body, metal, clamp(mirrored.mul(power).mul(1.5).add(lit.mul(0.9)).add(struck.mul(0.5)), 0, 0.95)));
      body.assign(mix(body, room, float(1).sub(exp(reach.sub(6).max(0).mul(-HAZE)))));
      return mix(body, paint.glow, inkOf(airlight(eye, way, reach)));
    }
    const dull = clamp(facingIt.mul(0.93).add(0.07), 0, 1).mul(near).mul(past).mul(skin.y.mul(0.13).add(0.035)).mul(DULL);
    const shown = metal.mul(power).mul(dull.add(mirrored.mul(near.mul(0.6).add(0.4)).mul(MIRROR).mul(skin.y.mul(0.35).add(0.65)).mul(grazing.mul(0.8).add(0.55)))).toVar();
    // The lit fog comes back out of every surface a little, more off its edges.
    shown.addAssign(far.mul(power.mul(0.95).add(0.05)).mul(FILL).mul(grazing.mul(1.6).add(0.35)).mul(r.y.mul(0.2).add(0.8)).mul(skin.z).mul(skin.y.mul(0.9).add(0.12)));
    shown.addAssign(mix(metal, paint.glow, 0.5).mul(lit.mul(0.8).add(struck.mul(0.9)).add(hit.mul(0.22))));
    shown.mulAssign(exp(reach.mul(-FOG)));
    // What is close to the eye has hardly any lit fog before it.
    shown.addAssign(hazed(airlight(eye, way, reach)).mul(smoothstep(1.5, 6, reach)));
    return shown;
  }).setLayout(taking('dukeSurface', 'vec3', { eye: 'vec3', p: 'vec3', facing: 'vec3', skin: 'vec3', lit: 'float' }));

  // The finished colour of a surface, as a material takes it.
  const finish = (colour) => (day ? grained(colour) : filmed(colour));
  return { ...light, power, airlight, hazed, inkOf, surface, finish };
}
