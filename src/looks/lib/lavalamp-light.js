// The light in the lava lamp's room, worked out by formula in each material: the lamp, the
// light it bounces round the room, and a faint cool light from a window out of the picture.
// There are no shadow maps and no extra passes: what casts a shadow is known (the lamp's own
// foot and cap, and the amplifier's boxes), so each is met by sums.
import { MeshBasicNodeMaterial, Vector3 } from 'three/webgpu';
import {
  abs, cameraPosition, clamp, dot, exp, float, length, luminance, max, min, mix, normalize, positionWorld, reflect, smoothstep, uniform, vec2, vec3,
} from 'three/tsl';
import { onFilm } from './hall.js';
import { BASE, CAP, CORNER, GLASS } from './lavalamp-sizes.js';
import { mx_noise_float } from './noise.js';

// The lamp's light, in the shader's own units: what stands a unit off is lit this much at a glow
// of 1. The instant of a drop adds FLASH times a glow of 1.
const LAMP = 12;
const FLASH = 4;
// The bottom and the top of what shines, where in it the light is taken to come from, and the
// heights shadows are worked out from (more of them, softer shadows).
const GLASS_LOW = GLASS[0][0];
const GLASS_HIGH = GLASS.at(-1)[0];
const upGlass = (share) => GLASS_LOW + (GLASS_HIGH - GLASS_LOW) * share;
const MIDDLE = upGlass(0.46);
const SHADOW_FROM = [0.15, 0.46, 0.83].map(upGlass);
// The collar the glass sits in: its rim hides the glass from what is close under the lamp.
const COLLAR = { y: BASE.at(-1)[0], r: BASE.at(-1)[1] };
// How finely the shimmer of the lamp's light is laid over the room, in patterns to a unit.
const SHIMMER = 0.7;
// Where the window's light comes from, and the panes it throws on the wall: their middle on the
// back wall, half their width and height, how many each way, and the bars' half width.
const WINDOW_FROM = new Vector3(-0.62, 0.42, 0.78).normalize();
const PANES = { at: new Vector3(-4.3, 4.75, CORNER[1]), half: [1.35, 1.75], count: [2, 3], bar: 0.07, soft: 0.13 };

// The wood as polished metal mirrors it, and 1 for an `x` between `a` and `b`, softly.
export const TEAK = vec3(0.23, 0.105, 0.055);
export const box = (x, a, b, soft) => smoothstep(a - soft, a + soft, x).mul(smoothstep(b - soft, b + soft, x).oneMinus());

const saturate = (x) => clamp(x, 0, 1);

// The room's light for the look being built with the context `c`. `lamp` is `{ glow, colour }`,
// the uniforms the lamp writes, and `solids` what throws a shadow, each `{ at, half, turn }`
// with `at` its middle in the world, `half` half its size and `turn` how far it is turned about
// the upright, in radians.
export function createLight(c, lamp, solids) {
  // The instant of a drop, 0 to 1.
  const flash = uniform(0);
  // 1 on a light palette, where the room is seen by day, and 0 by night.
  const day = c.light;
  const power = lamp.glow.add(flash.mul(FLASH)).mul(mix(1, 1.5, day));
  // The palette's own light may be black (black lines on paper), so it is never quite dark.
  const thrown = max(lamp.colour, vec3(0.03));
  const colour = max(mix(vec3(luminance(thrown)), thrown, 1.28), vec3(0.004));

  // The window's colour: the palette's background where that has a colour, and cool either way.
  const groundish = c.background.div(max(luminance(c.background), 0.004)).min(3);
  const cool = mix(vec3(0.62, 0.8, 1.15), groundish, 0.35);
  const moon = mix(cool.mul(0.075), vec3(1.0, 0.97, 0.92).mul(0.6), day);
  const sky = mix(cool.mul(0.011), mix(vec3(0.8, 0.87, 1), groundish, 0.4).mul(0.34), day);

  // How much of the lamp's light gets to a point at `p` past the solids in `which`, 0 to 1.
  function past(p, which) {
    let through = float(1);
    for (const { at, half, turn = 0 } of which) {
      const turned = (v) => vec3(v.x.mul(Math.cos(turn)).sub(v.z.mul(Math.sin(turn))), v.y, v.x.mul(Math.sin(turn)).add(v.z.mul(Math.cos(turn))));
      const from = turned(p.sub(vec3(...at))).toVar();
      let sum = float(0);
      for (const y of SHADOW_FROM) {
        const step = turned(vec3(0, y, 0).sub(vec3(...at))).sub(from);
        const over = vec3(1).div(step.add(vec3(1e-4, 1.3e-4, 0.7e-4)));
        const middle = from.negate().mul(over);
        const reach = abs(over).mul(vec3(...half));
        const enters = middle.sub(reach);
        const leaves = middle.add(reach);
        const first = max(max(enters.x, enters.y), max(enters.z, 0));
        const last = min(min(leaves.x, leaves.y), min(leaves.z, 1));
        // A ray that only clips a corner is let half through, which softens the edge.
        sum = sum.add(smoothstep(0, 0.05, last.sub(first)).oneMinus());
      }
      through = through.mul(sum.div(SHADOW_FROM.length));
    }
    return through;
  }

  // The share of the glass seen from `p` over the collar and under the cap.
  function glassSeen(p) {
    const out = max(length(p.xz), 0.05);
    const [lid, brim] = CAP[1];
    // The lowest and the highest points of the lamp's axis seen past the two rims.
    const low = p.y.add(float(COLLAR.y).sub(p.y).mul(out.div(max(out.sub(COLLAR.r), 0.02))));
    const top = p.y.sub(p.y.sub(lid).mul(out.div(max(out.sub(brim), 0.02))));
    const from = max(low, GLASS_LOW);
    const upto = min(mix(float(GLASS_HIGH), top, smoothstep(lid - 0.1, lid + 0.4, p.y)), GLASS_HIGH);
    return saturate(upto.sub(from).div(GLASS_HIGH - GLASS_LOW));
  }

  // The shimmer of light bent by the wax, drifting slowly up. It is laid through the room
  // itself rather than by the way it left the lamp, or a wall that runs away from the lamp
  // would show it drawn out into streaks.
  // Seen along a wall its lines would close up into upright streaks, so there it fades out.
  function shimmer(p, n) {
    const at = p.sub(vec3(0, MIDDLE, 0)).mul(SHIMMER).toVar();
    const drift = c.time.mul(0.07);
    const bend = mx_noise_float(vec3(at.x, at.y.sub(drift), at.z).mul(0.8)).toVar();
    const web = mx_noise_float(vec3(at.x.add(bend.mul(0.9)), at.y.sub(drift.mul(1.7)), at.z.sub(bend.mul(0.7)).add(drift.mul(0.4))).mul(1.25));
    // Where the folds of light cross they are narrow and bright, elsewhere wide and faint.
    const crossed = saturate(bend.add(0.5)).toVar();
    const fold = max(float(1).sub(abs(web).mul(mix(1.7, 5, crossed))), 0);
    const seen = smoothstep(0.08, 0.4, abs(dot(n, normalize(cameraPosition.sub(p)))));
    return fold.mul(fold).mul(mix(0.12, 0.5, crossed)).add(bend.mul(0.3)).mul(seen).add(seen.oneMinus().mul(0.1)).add(0.92);
  }

  // The window's panes as they fall at `p`, 0 to 1.
  const across = new Vector3(0, 1, 0).cross(WINDOW_FROM).normalize();
  const upward = WINDOW_FROM.clone().cross(across);
  function panes(p) {
    const off = p.sub(vec3(...PANES.at));
    const at = [dot(off, vec3(...across)), dot(off, vec3(...upward))];
    let seen = float(1);
    at.forEach((x, i) => {
      const half = PANES.half[i];
      const count = PANES.count[i];
      const cell = x.div(half * 2).add(0.5).mul(count);
      const near = abs(cell.sub(cell.round())).mul((half * 2) / count);
      const inner = smoothstep(0.4, 0.6, cell).mul(smoothstep(count - 0.6, count - 0.4, cell).oneMinus());
      const bar = smoothstep(PANES.bar - PANES.soft * 0.6, PANES.bar + PANES.soft * 0.8, near).oneMinus().mul(inner).mul(0.75);
      seen = seen.mul(smoothstep(half - PANES.soft, half + PANES.soft, abs(x)).oneMinus()).mul(bar.oneMinus());
    });
    return seen;
  }

  // What a shiny thing at `p` shows along `r`: the lamp's glass as a soft upright streak, the
  // window, and the room. `blur` is how much a unit's travel spreads it.
  function shown(p, r, blur) {
    const flat = max(dot(r.xz, r.xz), 1e-4);
    const along = max(dot(p.xz, r.xz).negate().div(flat), 0);
    const miss = length(p.xz.add(r.xz.mul(along)));
    const height = p.y.add(r.y.mul(along));
    const spread = along.mul(blur).add(0.03);
    const wide = spread.add(0.5);
    const off = miss.div(wide);
    const streak = exp(off.mul(off).mul(-1.6))
      .mul(smoothstep(spread.negate(), spread, height.sub(GLASS_LOW)))
      .mul(smoothstep(spread.negate(), spread, float(GLASS_HIGH).sub(height)))
      .mul(float(0.5).div(wide)).mul(smoothstep(0, 0.2, along));
    const toWindow = smoothstep(0.9 - blur, 1.0, dot(r, vec3(...WINDOW_FROM)));
    const wallward = saturate(r.x.mul(0.45).add(r.z.mul(-0.45)).add(0.45));
    return colour.mul(power).mul(streak.mul(1.5).add(wallward.mul(0.1)))
      .add(moon.mul(toWindow).mul(1.4)).add(sky.mul(r.y.mul(0.4).add(0.8)));
  }

  // The light on a dull surface at `p` facing `n`. `open` is how much of the room it is open to,
  // 1 for all of it.
  function fall(p, n, { shadows = solids, caustic = false, open = float(1) } = {}) {
    const to = vec3(0, MIDDLE, 0).sub(p).toVar();
    const far = dot(to, to);
    const facing = saturate(dot(n, to.div(far.sqrt())).mul(0.92).add(0.08));
    let direct = float(LAMP).mul(facing).div(far.pow(1.38).add(2)).mul(glassSeen(p));
    if (shadows.length) direct = direct.mul(past(p, shadows));
    if (caustic) direct = direct.mul(shimmer(p, n));
    // What the walls behind the lamp send back: strongest from the corner, seen from anywhere.
    const corner = vec3(1.6, 2.4, -2.6).sub(p);
    const back = float(0.3).mul(dot(n, normalize(corner)).mul(0.45).add(0.55)).div(dot(corner, corner).mul(0.06).add(1));
    const lit = colour.mul(power).mul(direct.add(back.mul(open)));
    const window = moon.mul(saturate(dot(n, vec3(...WINDOW_FROM)))).mul(mix(0.35, 0.5, day).add(panes(p).mul(mix(1.1, 1.7, day))));
    return lit.add(window.mul(open.mul(0.6).add(0.4))).add(sky.mul(n.y.mul(0.35).add(0.65)).mul(open));
  }

  // A finished material. `skin()` returns what it is like at a pixel: its `albedo` and `normal`,
  // how strongly it mirrors the room (`gloss`, or `metal` 0 to 1) and how blurred (`blur`), how
  // much of the room it is open to (`open`), the solids that shade it (`shadows`), whether the
  // lamp's shimmer falls on it (`caustic`), light of its own (`plus`), and how far it keeps its
  // own colour under a coloured light (`keeps`, 0 to 1).
  function material(skin) {
    const made = new MeshBasicNodeMaterial();
    const { albedo, normal, gloss = 0.04, metal = 0, blur = 0.3, open = 1, shadows, caustic, plus = 0, keeps = 0 } = skin();
    const n = normal.toVar();
    const p = positionWorld;
    const v = normalize(cameraPosition.sub(p)).toVar();
    const own = (light) => (keeps ? mix(light, vec3(luminance(light)), keeps) : light);
    const lit = own(fall(p, n, { shadows, caustic, open: float(open) }).toVar());
    const fresnel = float(1).sub(saturate(dot(n, v))).pow(5);
    const shine = shown(p, reflect(v.negate(), n).toVar(), blur).mul(open);
    // Metal shows its surroundings in its own colour; everything else shows them on top.
    const dull = albedo.mul(lit).mul(1 - metal * 0.8);
    const glint = metal > 0 ? albedo.mul(shine).mul(fresnel.mul(0.5).add(1)).mul(metal * 1.5) : shine.mul(fresnel.mul(0.7 * Math.min(1, gloss * 12)).add(gloss));
    made.colorNode = onFilm(dull.add(glint).add(plus));
    return made;
  }

  return { material, fall, shown, colour, power, flash, day, moon, sky };
}
