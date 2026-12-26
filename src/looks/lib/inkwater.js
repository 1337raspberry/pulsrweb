// Drawn water: one shader for many ways of drawing a sea, each a list of settings (see the
// line styles that use it: celsea, woodcut, glowtide, clearwater and packice). What it can draw:
//
// - cells: a field of cells whose edges creep about, brightest where two meet. On the bed
//   of shallow water they are the sun's light, focused by the waves; lifted to the surface
//   and cut to a hard edge they are the foam a cartoon draws on its sea. Drawn again a
//   little deeper, along the line of sight, they give flat water a depth.
// - stripes: lines at even steps over a wave, thick here and thin there, as a woodblock
//   printer cuts them, each with a pale lip on one side.
// - foam: along the crests, in rings round whatever stands in the water, and in lines that
//   run in to its shores.
// - glow: light where the water has only just moved, broken into sparks.
// - ice: the cells' edges as cracks with walls that go down into it, each plate leaning its
//   own way, and snow lying on it in patches.
// - a bed, a mirror of the sky, and glints of the key light, for water nearer the real thing.
//
// The looks, and how the cells, the stripes, the sparks and the lines along the shore are
// worked out, follow "stylized water" in dxu's wobble-fx (MIT, stylized-water/docs/pond.mjs
// and surface.mjs in https://github.com/dxu/wobble-fx), rewritten for a sea that the music
// raises, on this project's own noise.
import { Color, DataTexture, DataUtils, HalfFloatType, NearestFilter, RGFormat, RepeatWrapping } from 'three/webgpu';
import {
  Fn, Loop, abs, cameraPosition, clamp, cos, dFdx, dFdy, dot, exp, float, floor, fract, fwidth, length, max, min, mix, normalize, pow, reflect, refract, select, sin, smoothstep, step, texture, vec2, vec3,
} from 'three/tsl';
import { hash22 } from './backdrop-kit.js';
import { NOISE2 } from './noise-tables.js';
import { mx_noise_float } from './noise.js';
import { randomFrom } from './random.js';

// World units to a unit of the patterns' own ground, in which every size below is given.
const GROUND = 1 / 7;
// Where the light comes from: high over the camera's left shoulder, so that the faces of
// the waves that are seen are parted into lit and shaded.
export const SUN = [-0.62, 0.68, 0.4];

// How quickly the foam on a wave's crest sinks back into it, for each row it has gone back.
const SETTLES = 0.006;
// The claws of a lip of foam: how many of the broad ones, and of the fine ones on them, lie
// in a world unit, how thick the lip still is once its row is old, in world units, and how
// high a wave stands, in world units, before it has any and when it has all of it.
const CLAW = 1.15;
const TALON = 3.1;
const LAST = 0.07;
const LIPPED = [1.3, 3];
// The plates of ice repeat after this many cells each way.
const PLATES = 16;

const linear = (hex) => {
  const c = new Color(hex);
  return vec3(c.r, c.g, c.b);
};
// A colour of a style: `[by day, by night]`, the first on a light background and the second
// on a dark one, each a hex colour.
export const inkOf = (c, [day, night]) => mix(linear(night), linear(day), c.light);

// Noise from 0 to 1.
const noise = (p) => mx_noise_float(p).mul(0.5).add(0.5);
// The same, read from the noise's table through a cubic spline: a hard edge that follows
// noise read straight from the table shows the table's own corners.
const smoothNoise = Fn(([p]) => {
  const at = p.mul(NOISE2.texels).toVar();
  const f = fract(at).toVar();
  const from = floor(at).toVar();
  const g = f.oneMinus().toVar();
  const w1 = f.mul(f).mul(f.mul(3).sub(6)).add(4).div(6).toVar();
  const w3 = f.mul(f).mul(f).div(6).toVar();
  const low = g.mul(g).mul(g).div(6).add(w1).toVar();
  const h0 = from.sub(1).add(w1.div(low)).div(NOISE2.texels).toVar();
  const h1 = from.add(1).add(w3.div(low.oneMinus())).div(NOISE2.texels).toVar();
  const tap = (x, y) => mx_noise_float(vec2(x, y));
  return mix(mix(tap(h1.x, h1.y), tap(h0.x, h1.y), low.x), mix(tap(h1.x, h0.y), tap(h0.x, h0.y), low.x), low.y).mul(0.5).add(0.5);
});
// A hard edge where `value` passes `at`, a pixel or so wide.
export const cut = (value, at = 0.5) => {
  const v = float(value).toVar();
  const soft = max(fwidth(v).mul(0.8), 0.002);
  return smoothstep(float(at).sub(soft), float(at).add(soft), v);
};

// How far a point of the cells' ground `p` is from the line round its cell: 0 on the line.
// `jitter` is how unevenly the cells lie (0 is a grid), and they creep round as `clock` runs.
const edgeOf = Fn(([p, jitter, clock]) => {
  const g = floor(p).toVar();
  const w = fract(p).toVar();
  const nearest = float(8).toVar();
  const next = float(8).toVar();
  Loop(3, 3, ({ i, j }) => {
    const cell = vec2(float(i).sub(1), float(j).sub(1)).toVar();
    const pick = hash22(g.add(cell)).toVar();
    const d = cell.add(0.5).add(sin(pick.mul(6.283).add(clock.mul(0.63))).mul(jitter)).sub(w).toVar();
    const far = dot(d, d).toVar();
    next.assign(min(next, max(nearest, far)));
    nearest.assign(min(nearest, far));
  });
  return next.sqrt().sub(nearest.sqrt());
});

// The ground the cells lie on, bent, so that their edges curve; `warp` is by how much.
const meander = (q, t, warp) => {
  const wide = vec2(smoothNoise(q.mul(3.7).sub(t.mul(0.2))), smoothNoise(q.mul(4.1).add(t.mul(0.11)).add(17))).sub(0.5);
  return q.add(wide.mul(0.12).add(sin(q.yx.mul(8).add(vec2(0.7, -0.54).mul(t))).mul(0.037)).mul(warp));
};

// The lines between the cells at the ground's point `q`, brightest along their middles.
// They run to the horizon, so they are kept wider than a pixel however far off they are,
// and where the cells themselves are too small to draw, they give way to their average.
const linesAt = (c, q, t, { scale, jitter, sharp, base, patches, strength, warp, average = 0.05, halo = 0 }) => {
  const p = meander(q, t, warp).mul(scale).add(vec2(0.052, -0.067).mul(t)).toVar();
  const h = edgeOf(p, float(jitter), t).toVar();
  const fine = min(float(sharp), float(0.85).div(max(fwidth(h), 1e-4)));
  const glow = halo ? exp(h.mul(-6)).mul(halo) : float(0);
  const line = exp(fine.mul(h).negate()).add(glow).mul(smoothstep(0.36, 0.44, noise(q.mul(2).add(t.mul(0.19)))).mul(patches).add(base)).mul(strength);
  const lost = smoothstep(0.022, 0.085, max(length(dFdx(p)), length(dFdy(p))).mul(c.pixelRatio));
  return { line, lost, average };
};
const cutLines = ({ line, lost, average }) => mix(cut(line), average, lost);

// Stripes at even steps over the water. `level` is what they step over. Gives back how much
// of the point is stripe, and how much is the lip on the stripe's lit side.
const stripesAt = (q, level) => {
  const l = level.toVar();
  const width = fwidth(l).toVar();
  const thick = smoothNoise(q.mul(vec2(1.1, 2.9)).add(3)).mul(1.15).sub(0.2).toVar();
  const side = fract(l).sub(0.5).mul(2).toVar();
  const line = smoothstep(thick, thick.add(width.mul(1.6)), abs(side)).oneMinus().toVar();
  const lip = thick.sub(smoothstep(0.05, 0.5, thick).mul(0.3));
  const lit = line.mul(smoothstep(lip.sub(width.mul(0.8)), lip.add(width.mul(0.8)), side));
  // Too close together to draw they go over to their average.
  return mix(vec2(line, lit), vec2(0.42, 0.1), smoothstep(0.4, 1, width));
};

// Points of light that blink on their own, at the ground's point `q`; too small to see,
// they average out.
export const sparksAt = (q, t) => {
  let sum = float(0);
  [15, 34, 71].forEach((dense, n) => {
    const p = q.mul(dense).add(n * 7).toVar();
    const cell = floor(p);
    const pick = hash22(cell).toVar();
    const d = length(fract(p).sub(0.5).sub(pick.sub(0.5).mul(0.64)));
    const blink = pow(sin(t.mul(pick.x.mul(3).add(1.5)).add(pick.y.mul(40))).mul(0.5).add(0.5), 2).mul(0.65).add(0.35);
    const size = max(length(fwidth(p)).mul(0.9), 0.13).toVar();
    const dotted = exp(d.mul(d).div(size.mul(size).mul(0.4)).negate()).mul(3.4);
    sum = sum.add(blink.mul(step(0.45, pick.y)).mul(mix(dotted, 0.42, smoothstep(0.5, 1.4, size))));
  });
  return sum;
};

// The colour of the sea at a point of its surface, as the camera that is drawing sees it, in
// the style `style`. `c` is the context of whatever draws it. For the fragment stage.
//
// `at`: the point's `world` place, and `on`, where the patterns take it to be, if that is
// somewhere else; its `normal` (which need not be of length 1); how far it
// has `stood` up over the calm sea, in world units; `moved`, how the water there is moving
// (see `lively` in line-sheet.js), or null where it is calm; the `tint` that dyes it, or
// null; `land`, how far off the nearest land is along the level, or null; and `sky(d)`,
// what the sky shows along a direction, or null.
export const inkwater = (c, style, at) => Fn(() => drawn(c, style, at))();

// The plates of ice keep still, so what tells one from the next is worked out once and kept:
// two numbers from 0 to 1 for each cell.
let picks = null;
function picksOf() {
  if (picks) return picks;
  const random = randomFrom(83);
  picks = new DataTexture(Uint16Array.from({ length: PLATES * PLATES * 2 }, () => DataUtils.toHalfFloat(random())), PLATES, PLATES, RGFormat, HalfFloatType);
  picks.minFilter = NearestFilter;
  picks.magFilter = NearestFilter;
  picks.wrapS = RepeatWrapping;
  picks.wrapT = RepeatWrapping;
  picks.needsUpdate = true;
  return picks;
}

// Ice at the ground's point `q`, seen along `ray`: `{ cracks, walls, plate }`, how much of
// the point is a crack at the surface, how much of a crack's wall is seen through the ice,
// and the numbers of the plate it is in.
const iceAt = (c, q, ray, { scale, jitter, sharp, warp, deep }) => {
  const down = ray.xz.div(max(ray.y.negate(), 0.22)).toVar();
  const p = meander(q, float(0), warp).mul(scale).toVar();
  const g = floor(p).toVar();
  const w = fract(p).toVar();
  // The numbers of a cell, and the way to its middle.
  const pickOf = (cell) => texture(picksOf(), g.add(cell).add(0.5).div(PLATES)).level(0).rg;
  const toMiddle = (cell, pick) => cell.add(0.5).add(sin(pick.mul(Math.PI * 2)).mul(jitter)).sub(w);
  // The plate the point is in: the cell whose middle is nearest.
  const nearest = float(8).toVar();
  const home = vec2(0).toVar();
  const middle = vec2(0).toVar();
  const own = vec2(0).toVar();
  Loop(3, 3, ({ i, j }) => {
    const cell = vec2(float(i).sub(1), float(j).sub(1)).toVar();
    const pick = pickOf(cell).toVar();
    const d = toMiddle(cell, pick).toVar();
    const nearer = dot(d, d).lessThan(nearest).toVar();
    home.assign(select(nearer, cell, home));
    middle.assign(select(nearer, d, middle));
    own.assign(select(nearer, pick, own));
    nearest.assign(min(nearest, dot(d, d)));
  });
  // It ends half way to each of its neighbours' middles, in straight sides. So how far the
  // nearest side is, and how far down the line of sight goes before it passes out through
  // one, which is where it meets a crack's wall, are both worked out exactly.
  const side = float(8).toVar();
  const met = float(1).toVar();
  const heading = down.mul(deep * scale).toVar();
  Loop(5, 5, ({ i, j }) => {
    const cell = home.add(vec2(float(i).sub(2), float(j).sub(2))).toVar();
    const apart = toMiddle(cell, pickOf(cell)).sub(middle).toVar();
    const long = length(apart).toVar();
    const off = dot(middle.add(apart.mul(0.5)), apart).div(max(long, 1e-4)).toVar();
    const nearing = dot(heading, apart).div(max(long, 1e-4)).toVar();
    const other = long.greaterThan(1e-3).toVar();
    side.assign(select(other, min(side, off), side));
    met.assign(select(other.and(nearing.greaterThan(1e-5)), min(met, off.div(max(nearing, 1e-5))), met));
  });
  const top = vec3(side.mul(2), own).toVar();
  const far = max(length(dFdx(p)), length(dFdy(p))).mul(c.pixelRatio).toVar();
  const lost = smoothstep(0.05, 0.2, far).toVar();
  const wide = max(far.mul(0.9), 1 / sharp).toVar();
  const cracks = smoothstep(0, wide, top.x).oneMinus();
  const walls = met.clamp(0, 1).oneMinus().pow(1.3);
  return { cracks: mix(cracks, 0.1, lost), walls: mix(walls, 0.22, lost), plate: mix(top.yz, vec2(0.5), lost) };
};

function drawn(c, style, { world, on = world, normal, stood = float(0), moved = null, tint = null, land = null, sky = null }) {
  // Ice keeps still.
  const t = style.ice ? float(0) : c.time;
  const ray = normalize(world.sub(cameraPosition)).toVar();
  const up = normalize(normal).toVar();
  const n = select(up.y.lessThan(0), up.negate(), up).toVar();
  const lean = n.xz.negate().div(max(n.y, 0.12)).toVar();
  const slope = lean.mul(float(1).div(length(lean).mul(0.5).add(1))).toVar();
  const x = on.xz.mul(GROUND).toVar();
  // The patterns ride the slopes a little.
  const q = x.add(slope.mul(0.03)).toVar();
  const sun = normalize(vec3(...SUN));
  const facing = dot(n, sun).toVar();
  const high = max(stood, 0).toVar();
  const crest = moved ? moved.x.toVar() : float(0);
  const wobble = smoothNoise(x.mul(5).add(t.mul(0.35))).sub(0.5).toVar();

  // The water's own colour.
  let colour = inkOf(c, style.body).toVar();
  const lay = (over, share) => { colour.assign(mix(colour, over, share)); };

  if (style.bed) {
    // Seen into: the bed under it, where the bent line of sight meets it, with the sun's
    // light on it, and what the water takes out of both on the way.
    const { depth, sand, shaded, absorbs, haze, light } = style.bed;
    const ripple = vec2(noise(x.mul(vec2(9, 17)).add(t.mul(0.5))), noise(x.mul(vec2(14, 8)).sub(t.mul(0.43)).add(9))).sub(0.5);
    const small = n.add(vec3(ripple.x, 0, ripple.y).mul(0.12)).normalize();
    const down = refract(ray, small, float(0.752)).toVar();
    const deep = high.mul(0.55).add(depth).toVar();
    const near = land ? deep.mul(smoothstep(0, 5, land.add(0.4))).toVar() : deep;
    const long = near.div(max(down.y.negate(), 0.3)).toVar();
    const bed = world.xz.add(down.xz.mul(long)).mul(GROUND).toVar();
    const drift = noise(bed.mul(1.1)).mul(0.6).add(noise(bed.mul(6.3)).mul(0.25)).add(noise(bed.mul(31)).mul(0.15));
    const focus = linesAt(c, bed, t, style.cells);
    const lit = mix(focus.line, focus.average, focus.lost).mul(smoothstep(0, 1.2, near));
    const floorOf = mix(inkOf(c, shaded), inkOf(c, sand), smoothstep(0.3, 0.72, drift)).mul(lit.mul(light).add(0.82));
    const kept = exp(vec3(...absorbs).mul(long.negate()));
    colour.assign(floorOf.mul(kept).add(inkOf(c, haze).mul(kept.oneMinus())));
  }

  // Waves parted into flat tones: the side turned from the light, and the thin water near a
  // crest, which the light comes through. The tint dyes what stands up.
  if (style.tones) {
    const { shade, raised, dye = 0, hem = [0.8, 2.6] } = style.tones;
    const thin = high.add(wobble.mul(0.9)).add(smoothNoise(x.mul(2.3).add(31)).sub(0.5).mul(1.3)).toVar();
    let over = inkOf(c, raised);
    if (tint && dye) over = mix(over, tint, dye);
    lay(mix(colour, over, 0.55), cut(thin, hem[0]).mul(smoothstep(0, 0.06, facing.sub(0.3))));
    lay(over, cut(thin, hem[1]).mul(smoothstep(0, 0.02, facing.sub(0.3))));
    const turned = facing.add(wobble.mul(0.12)).toVar();
    // A little softer than a pixel: the sheet's own points show in a harder edge.
    const soft = max(fwidth(turned).mul(0.8), 0.012);
    lay(inkOf(c, shade), smoothstep(float(0.34).sub(soft), float(0.34).add(soft), turned).oneMinus().mul(cut(high, 0.35)));
  }

  // Ice: plates with cracks between them, whose walls are seen going down through it.
  if (style.ice) {
    const { walls, cracks, thin, dye = 0 } = style.ice;
    const { cracks: open, walls: wall, plate } = iceAt(c, q, ray, style.ice);
    // Each plate leans its own way, and takes the light as it does.
    const leaning = normalize(n.add(vec3(plate.x.sub(0.5), 0, plate.y.sub(0.5)).mul(0.9))).toVar();
    const light = dot(leaning, sun).max(0).toVar();
    const cloudy = smoothNoise(x.mul(2.3)).mul(0.6).add(noise(x.mul(9)).mul(0.4)).toVar();
    // Where it is heaved up it is thin, and the light comes through.
    const through = tint && dye ? mix(inkOf(c, thin), tint, dye) : inkOf(c, thin);
    lay(through, clamp(high.mul(0.17).add(cloudy.mul(0.5)).sub(0.12).add(plate.x.sub(0.5).mul(0.25)), 0, 0.85));
    colour.mulAssign(light.mul(0.75).add(0.45));
    lay(inkOf(c, walls), wall.mul(0.7));
    lay(inkOf(c, cracks), open);
  }

  if (style.under) {
    // The same lines again, drawn as far below the surface as the line of sight has gone.
    const below = q.add(ray.xz.div(max(ray.y.negate(), 0.3)).mul(style.under.depth));
    lay(inkOf(c, style.under.tint), cutLines(linesAt(c, below, t, style.cells)).mul(style.under.strength ?? 1));
  }

  // Stripes up the waves, and in the calm between them.
  let striped = null;
  if (style.stripes) {
    const { tint: line, lip, step: rise, along, over, wander } = style.stripes;
    // Low down the lines leave the wave's foot alone, and run on as they do on calm water:
    // following it they would turn the square corners of the rows it is made of.
    const level = high.mul(high).div(high.add(1.3)).mul(GROUND * over).add(x.y.mul(along[1])).add(x.x.mul(along[0]))
      .add(smoothNoise(x.mul(vec2(0.75, 1.5)).add(vec2(0.05, -0.08).mul(t))).mul(wander)).add(smoothNoise(x.mul(vec2(2.7, 5.1)).sub(t.mul(0.11))).mul(wander * 0.22))
      .add(smoothNoise(x.mul(2.3).add(31)).sub(0.5).mul(exp(high.mul(-0.7))).mul(smoothstep(0, 0.3, high).mul(0.36).add(0.08))).div(rise);
    striped = stripesAt(q, level).toVar();
    lay(tint && style.stripes.dye ? mix(inkOf(c, line), tint, style.stripes.dye) : inkOf(c, line), striped.x);
    lay(inkOf(c, lip), striped.y);
  }

  // The mirror of the sky, strongest at a glance.
  if (style.mirror && sky) {
    const { least, most, ripples, blur = null } = style.mirror;
    const far = length(world.sub(cameraPosition));
    const fine = vec2(noise(x.mul(vec2(11, 23)).add(t.mul(0.7))), noise(x.mul(vec2(19, 31)).sub(t.mul(0.6)))).sub(0.5).mul(ripples).div(far.mul(0.02).add(1));
    const m = normalize(n.sub(vec3(fine.x, 0, fine.y))).toVar();
    const glance = pow(clamp(dot(ray, m).negate(), 0, 1).oneMinus(), 5);
    const bounce = reflect(ray, m).toVar();
    const leaving = normalize(vec3(bounce.x, max(bounce.y, 0.012), bounce.z));
    // Rough water mirrors the sky smeared, the more the lower it is looked at.
    colour.assign(mix(colour, blur === null ? sky(leaving) : sky(leaving, glance.mul(1.5).add(blur)), glance.mul(most).add(least)));
    if (style.glint) {
      const bright = pow(max(dot(leaving, normalize(vec3(...style.glint.from))), 0), style.glint.tight);
      colour.addAssign(inkOf(c, style.glint.tint).mul(bright.mul(style.glint.strength)).mul(sparksAt(x.mul(1.3), t.mul(2)).add(0.06)));
    }
  }

  // Lines of foam between the cells, lying on the water.
  const foam = float(0).toVar();
  if (style.cells && !style.bed && !style.glow) foam.assign(cutLines(linesAt(c, q, t, style.cells)));

  if (style.foam) {
    const { ring = 0, laps = 0, cap = null, lip = null, outline = null, lace = 0 } = style.foam;
    // A shape of foam where `value` is over 1, and the ink line round it, just outside,
    // which is `outline.width` pixels wide.
    const inked = float(0).toVar();
    const folds = float(0).toVar();
    // What runs in to the land lies on the calm: a wave that rises there lifts none of it.
    const calm = smoothstep(0.12, 0.7, high).oneMinus().toVar();
    const shape = (value) => {
      const v = value.toVar();
      foam.assign(max(foam, cut(v, 1)));
      if (outline) {
        // Seen so nearly edge on that a pixel spans much of the shape, it has no line round it.
        const wide = max(fwidth(v), 1e-4).toVar();
        const line = smoothstep(outline.width - 0.7, outline.width + 0.7, float(1).sub(v).div(wide)).oneMinus();
        inked.assign(max(inked, line.mul(smoothstep(0.08, 0.22, wide).oneMinus())));
      }
    };
    if (cap && moved) {
      // Along the crests: more of a wave the sharper and the taller it is.
      const [from, reach] = cap;
      const wide = smoothNoise(x.mul(3.1).sub(t.mul(0.12))).sub(0.5).toVar();
      const edge = crest.sub(from).div(high.mul(0.12).add(reach)).add(wobble.mul(0.35)).add(wide.mul(0.3)).add(0.5).sub(moved.z.mul(SETTLES));
      if (lace) {
        // Froth: torn into a lace of bubbles, thinner towards its edge.
        const holes = noise(x.mul(19).add(t.mul(0.2))).mul(0.55).add(noise(x.mul(47).sub(t.mul(0.3))).mul(0.45));
        foam.assign(smoothstep(holes, holes.add(0.35), edge.sub(0.35).mul(lace)).mul(smoothstep(0.35, 0.9, high)));
      } else shape(min(edge, high.sub(0.45).mul(2).add(1)));
    }
    if (lip && moved) {
      // A lip of foam that hangs from the crest of its own wave: it reaches down from the
      // crest by a length in world units, whatever the wave's slope, in claws round at their
      // tips with sharp notches between them, and smaller ones along each. Which claw a point
      // is in goes by how far along the crest it is, not by how far down: along x on the
      // face of the rows, and from row to row on their sides.
      const { share, most, life } = lip;
      const below = moved.w.toVar();
      const tall = high.add(below).toVar();
      const lobe = (p) => abs(smoothNoise(p).sub(0.5)).mul(4).min(1.3);
      const face = smoothstep(0.3, 0.7, n.z.mul(n.z).div(dot(n.xz, n.xz).add(1e-4))).toVar();
      const clawed = (size, seed) => mix(lobe(vec2(on.z.mul(size), t.mul(0.15).add(seed))), lobe(vec2(on.x.sub(below.mul(0.3)).mul(size), t.mul(0.15).add(seed + 40))), face);
      const broad = clawed(CLAW, 0.5).toVar();
      const fine = clawed(TALON, 9.5).toVar();
      const long = min(tall.mul(share), most).mul(smoothstep(...LIPPED, tall)).mul(exp(moved.z.div(life).negate())).toVar();
      const reach = long.mul(broad.mul(0.85).add(fine.mul(0.25)).add(0.12)).add(smoothstep(...LIPPED, tall).mul(LAST).mul(exp(moved.z.div(-40)))).toVar();
      shape(min(reach.sub(below).sub(0.03), high.sub(0.7)).add(1));
      // The folds in it, drawn a little way in from its edge.
      const fold = abs(reach.mul(0.62).sub(below).add(fine.sub(0.4).mul(0.12))).toVar();
      const stroke = long.mul(0.05).mul(broad).toVar();
      folds.assign(smoothstep(stroke, stroke.add(max(fwidth(below), 0.004)), fold).oneMinus().mul(smoothstep(0.35, 0.7, long)).mul(step(below, reach)));
    }
    if (land) {
      // A ring round whatever stands in the water, and lines that come in from the deep,
      // growing thinner and breaking up as they near it.
      const near = land.toVar();
      if (ring) {
        const round = min(float(2).sub(near.div(ring).add(wobble.mul(0.9))), calm.add(0.6)).toVar();
        if (lace) foam.assign(max(foam, cut(round, 1).mul(smoothstep(0.35, 0.6, noise(x.mul(19).add(t.mul(0.2)))))));
        else shape(round);
      }
      if (laps) {
        const out = near.add(noise(x.mul(2.3).add(t.mul(0.1))).sub(0.5).mul(1.3)).div(laps).toVar();
        const close = smoothstep(0.8, 1.7, near.div(laps)).oneMinus().toVar();
        const broad = close.mul(close).mul(0.17).mul(smoothstep(0.32, 0.46, noise(x.mul(3.1).sub(t.mul(0.07))).add(close.mul(0.25)))).mul(calm).toVar();
        const soft = fwidth(out).mul(0.7).add(0.004);
        foam.assign(max(foam, smoothstep(broad.sub(soft), broad.add(soft), abs(fract(out.add(t.mul(0.16))).sub(0.5))).oneMinus().mul(step(0.035, broad))));
      }
    }
    if (outline) lay(inkOf(c, outline.tint), inked);
    lay(inkOf(c, style.foam.tint), foam);
    if (lip) lay(inkOf(c, lip.fold), folds);
  }

  if (style.ice) {
    // Snow, blown into drifts that lie on what is level, lit softly.
    const { snow } = style.ice;
    const p = vec2(x.x.mul(0.88).add(x.y.mul(0.48)), x.y.mul(0.88).sub(x.x.mul(0.48))).mul(vec2(1.5, 3.1)).toVar();
    const drift = (at) => smoothNoise(at).mul(0.62).add(noise(at.mul(2.7).add(5)).mul(0.26)).add(noise(at.mul(7.1).add(9)).mul(0.12));
    const body = drift(p).toVar();
    const lies = body.add(n.y.sub(1).mul(0.3)).add(crest.clamp(0, 1.2).mul(0.16)).add(noise(x.mul(41)).sub(0.5).mul(0.05)).toVar();
    const deep = smoothstep(snow.from, snow.from + 0.05, lies).toVar();
    const rise = vec2(drift(p.add(vec2(0.12, 0))), drift(p.add(vec2(0, 0.12)))).sub(body).mul(7).toVar();
    const lit = dot(normalize(n.sub(vec3(rise.x, 0, rise.y))), sun).max(0);
    const grain = noise(x.mul(160)).sub(0.5).mul(smoothstep(0.2, 0.6, length(fwidth(x.mul(160)))).oneMinus()).mul(0.1);
    // Too far off to draw, the drifts are their average.
    const lost = smoothstep(0.12, 0.45, max(length(dFdx(p)), length(dFdy(p))).mul(c.pixelRatio)).toVar();
    lay(mix(inkOf(c, snow.shaded), inkOf(c, snow.tint), mix(clamp(lit.mul(1.35).sub(0.08).add(grain), 0, 1), 0.7, lost)), mix(deep, 0.35, lost));
  }

  if (style.glow) {
    // Light only where the water has just risen, fading as its row goes back.
    const { tint: own, dye, from, life, still } = style.glow;
    const lamp = (tint && dye ? mix(inkOf(c, own), tint, dye) : inkOf(c, own)).toVar();
    const grains = sparksAt(x, t).toVar();
    const swirl = noise(x.mul(vec2(3.4, 5.2)).add(t.mul(0.22))).toVar();
    let lit = float(0);
    if (moved) {
      const fresh = exp(moved.z.div(life).negate());
      const risen = smoothstep(from[0], from[1], moved.y).mul(fresh);
      // It gathers along the crests and in threads down their sides, the body under them dark.
      const thread = linesAt(c, q, t, style.cells);
      const comb = smoothstep(-0.2, 1.5, crest).toVar();
      lit = risen.mul(comb.mul(comb).mul(1.1).add(smoothstep(0.3, 0.8, swirl).mul(0.22)).add(0.05).add(mix(min(thread.line, 1.4), thread.average, thread.lost).mul(0.75)));
    }
    let edge = float(0);
    if (land) edge = smoothstep(0.1, 2.2, land.add(wobble.mul(1.4))).oneMinus().mul(smoothstep(0.35, 0.7, swirl)).mul(0.55);
    const shine = lit.add(edge).toVar();
    const light = mix(lamp.mul(lamp).mul(1.1), lamp.mul(1.35), smoothstep(0, 0.9, shine)).mul(shine).add(mix(lamp, vec3(1), 0.45).mul(grains.mul(shine.mul(1.1).add(smoothstep(0.62, 0.86, swirl).mul(still).mul(smoothstep(0.006, 0.022, length(fwidth(x)).mul(c.pixelRatio)).oneMinus())))));
    // On a light background the light is ink, which stains.
    colour.assign(mix(colour.add(light), colour.mul(mix(vec3(1), lamp, clamp(shine.mul(1.1).add(grains.mul(shine).mul(0.6)), 0, 1))), c.light));
  }
  return colour;
}
