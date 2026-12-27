// A field of square glass towers standing in mist, drawn by following light through them.
//
// The field is an even grid of upright blocks (see towers-field.js), so a ray is walked
// through it a cell at a time and meets each block exactly: no picture of the screen is read
// back, and nothing needs sorting. The blocks are drawn solid, and what is seen in one is
// worked out where it is drawn: the light it mirrors, what comes through it bent by its
// faces, and the light it holds. Inside a block whose sides are square to one another light
// that comes in by a face cannot leave by the faces beside it: it is thrown back and forth
// between them until it reaches the far side. So the way through is found by folding a
// straight line up between the sides, with no steps at all.
import { DataTexture, DataUtils, FloatType, HalfFloatType, LinearFilter, NearestFilter, RGBAFormat, RepeatWrapping, Vector3, Vector4 } from 'three/webgpu';
import { Break, Fn, If, Loop, abs, clamp, dot, exp, float, floor, fract, int, ivec2, length, max, min, mix, normalize, reflect, refract, select, smoothstep, sqrt, texture, textureLoad, uniform, uniformArray, vec2, vec3, vec4 } from 'three/tsl';
import { follow } from './backdrop-kit.js';
import { mx_noise_float } from './noise.js';
import { taking } from './ridge-rays.js';
import { AHEAD, COLS, HEIGHT, LIVE_ROW, ROWS, STAGGER, createField } from './towers-field.js';
import { ORBS, TRAIL, createOrbs } from './towers-orbs.js';

// The space left between a tower and the edge of its cell, as a share of the cell.
const GAP = 0.07;
// How far down a tower's foot is, under the mist, in world units.
export const FOOT = -5;
// How much glass bends light going in.
const BENDS = 1 / 1.5;
// How much it mirrors head on.
const GLOSS = 0.07;
// How wide the ground-off edge of a block is, in world units.
export const BEVEL = 0.03;
// The light in a tower rises from its foot like a liquid, to this share of its height at its
// dimmest and at its brightest, and ends there in a bright skin.
const FILLS = [0.1, 0.94];
// How strongly the liquid shines a unit through, everywhere and at the foot; how far up from
// the foot that has fallen to about a third, in world units; and how bright the skin is.
const LIQUID = 0.1;
const AT_FOOT = 0.95;
const FOOT_FADES = 1.5;
const SKIN = 1.15;
// How far from an edge of the glass the light that gathers there is still seen.
const GATHERS = 0.075;
// The most a thin slice of a tower is lit over what its glass alone would hold.
const SLICE_MOST = 5;
// The mist: how thick it is at the towers' feet, how high it stands (to a third) and how
// thick the air is over it, in shares lost to a world unit.
const THICK = 0.95;
const STANDS = 1.05;
const THIN = 0.021;
// The height its top is taken to be at, where it billows.
const MIST_TOP = 0.9;
// How many cells a ray is walked through behind a tower, and off its face.
const THROUGH = 10;
const OFF = 5;
// An orb's own size, in world units.
const ORB = 0.07;
// How long the mist stays red after a drop, in seconds, and how soon it clears. The first beat
// after a silence counts as a drop too, but is only the music starting.
const ALARM_HOLDS = 0.55;
const ALARM_CLEARS = 0.35;
const SETTLED = 4;

const pure = (c) => c.div(max(c.r, max(c.g, c.b)).max(1e-3));

function list(width, height, type, filter) {
  const Kind = type === FloatType ? Float32Array : Uint16Array;
  const made = new DataTexture(new Kind(width * height * 4), width, height, RGBAFormat, type);
  made.minFilter = filter;
  made.magFilter = filter;
  made.generateMipmaps = false;
  made.needsUpdate = true;
  return made;
}

function createTowers(s) {
  const field = createField();
  const ring = createOrbs();
  const towers = list(COLS, HEIGHT, FloatType, NearestFilter);
  towers.image.data = field.now.towers;
  const lights = list(COLS, ROWS, HalfFloatType, LinearFilter);
  lights.wrapT = RepeatWrapping;
  const trails = list(TRAIL, ORBS, FloatType, NearestFilter);
  trails.image.data = ring.now.trails;

  const { light: day, stops, background } = s;
  const size = uniform(1);
  // Where the grid is: which cell is coming out from behind the live towers, and how far.
  const whole = uniform(0);
  const part = uniform(0);
  // Each orb's place, and how bright it is.
  const orbs = uniformArray(Array.from({ length: ORBS }, () => new Vector4()), 'vec4');
  const alarm = uniform(0);

  // ---- colour --------------------------------------------------------------------------

  const red = vec3(1, 0.012, 0.02);
  const blue = pure(mix(stops[0], stops[1], 0.3)).pow(vec3(1.7));
  // The mist's own colour, and that of the orbs: nearly white, with a breath of the palette.
  const violet = pure(stops[2]).pow(vec3(1.6));
  const night = blue.mul(0.003).add(violet.mul(0.0062)).add(background.mul(0.012));
  const dawn = mix(background, vec3(1), 0.3);
  const mist = mix(mix(night, dawn, day), red.mul(mix(0.022, 0.7, day)), alarm.mul(0.96));
  const orbLight = mix(mix(vec3(1), pure(stops[1]), 0.35), red, alarm.mul(0.55));
  // What a unit of glass takes from the light that crosses it.
  const takes = mix(vec3(1).sub(blue).mul(vec3(3, 1.5, 2)).add(vec3(0.5, 0.36, 0.42)), vec3(1).sub(blue).mul(0.25).add(0.08), day);

  // ---- the grid ------------------------------------------------------------------------

  // The cell at `z`: `lo` and `hi`, the stretch of z it takes up, `near` and `far`, the
  // block's own faces, `row`, its row in the lists, and `aside`, how far the row stands to one
  // side, in cells. The live towers stand in a gap one
  // cell deep, from 0 to `size`, and the cells either side are cut off where it begins.
  const cellAt = (z) => {
    const live = z.greaterThanEqual(0).and(z.lessThan(size));
    const r = floor(z.div(size).add(part)).toVar();
    return cellOfRow(r, live, z.greaterThanEqual(size));
  };
  const cellOfRow = (r, live, ahead) => {
    const from = select(live, float(0), r.sub(part).mul(size)).toVar();
    const to = from.add(size).toVar();
    const gap = size.mul(GAP);
    const behind = live.or(ahead).not();
    return {
      lo: select(ahead, max(from, size), from),
      hi: select(behind, min(to, 0), to),
      far: select(ahead, max(from.add(gap), size), from.add(gap)),
      near: select(behind, min(to.sub(gap), 0), to.sub(gap)),
      row: select(live, float(LIVE_ROW), whole.add(r).add(ROWS).mod(ROWS)),
      aside: select(live, float(0), whole.add(r).add(ROWS).mod(2).mul(2).sub(1).mul(STAGGER)),
    };
  };
  const towerAt = (col, row) => textureLoad(towers, ivec2(int(col), int(row)));
  // The light that reaches the place (x, z) from the lit towers and the orbs about it.
  const lightAt = (x, z) => texture(lights, vec2(x.div(size).add(COLS / 2).div(COLS), whole.add(part).add(z.div(size)).div(ROWS))).level(0).rgb;

  // ---- air -----------------------------------------------------------------------------

  const thickAt = (y) => exp(max(y, -1.5).div(-STANDS)).mul(THICK).add(THIN);
  // What is behind everything along `d`: mist, thinning into the dark overhead.
  const skyAlong = (d) => {
    const up = max(d.y, 0);
    return mist.mul(mix(exp(up.mul(-10)).mul(2.2).add(exp(up.mul(-3)).mul(0.22)).add(0.004), exp(up.mul(-3)).mul(0.35).add(0.75), day));
  };

  // ---- glass ---------------------------------------------------------------------------

  // How near `q`, on a block's face, is to an edge of it: the middle one of its distances to
  // the block's sides, the least being to the face it is on.
  const toEdge = (q, x0, x1, z0, z1, h) => {
    const a = min(q.x.sub(x0), x1.sub(q.x));
    const b = h.sub(q.y);
    const c = min(q.z.sub(z0), z1.sub(q.z));
    return max(min(a, b), min(max(a, b), c));
  };
  // An edge `off` away as a bright line, for a pixel `wide` across: never thinner than that,
  // only fainter.
  const lineOf = (off, wide) => {
    const w = max(float(BEVEL), wide.mul(1.2));
    return smoothstep(w.mul(0.35), w, off).oneMinus().mul(float(BEVEL).div(w));
  };
  // How high the light stands in a tower `h` tall that is lit by `own`; how brightly it shines
  // at the height `y`, where it stands to `fill`; and how much of what gathers in the edges is
  // lit there, which is all of it under the skin and only a little over it.
  const fillOf = (own, h) => h.mul(mix(FILLS[0], FILLS[1], sqrt(clamp(max(own.x, max(own.y, own.z)), 0, 1))));
  const shines = (y, fill) => exp(max(y, 0).div(-FOOT_FADES)).mul(AT_FOOT).add(LIQUID).mul(smoothstep(-0.05, 0.05, y.sub(fill)).oneMinus());
  const wetEdge = (y, fill) => smoothstep(-0.05, 0.12, y.sub(fill)).oneMinus().mul(0.93).add(0.07);
  // How bright the skin is where a ray going by `rise` for each unit meets it, `off` from the
  // glass, where it climbs a little and is brighter.
  const skinAt = (rise, off) => float(SKIN).mul(exp(max(off, 0).div(-0.06)).mul(1.6).add(0.5)).mul(min(float(0.3).div(max(abs(rise), 0.12)), 1.6));

  // What is seen from `from` along `way`, through as many as `steps` cells: every block on
  // the way adds the light it holds and the glint of its edges, and takes some of what is
  // behind it. `wide` is how wide the ray is where it starts and `parts` how much wider it
  // gets for each unit it goes.
  const walk = (name, steps, glare) => Fn(([from, way, wide, parts]) => {
    const o = vec3(from).toVar();
    const small = 1e-4;
    const d = select(abs(way).lessThan(small), vec3(small), way).toVar();
    const back = vec3(1).div(d).toVar();
    const t = float(0).toVar();
    const left = vec3(1).toVar();
    const seen = vec3(0).toVar();
    // Where along the ray it passes each orb, and how bright that is.
    const passes = [];
    for (let i = 0; i < ORBS; i++) {
      const orb = orbs.element(i);
      const to = orb.xyz.sub(o);
      const along = dot(to, d);
      const off = dot(to, to).sub(along.mul(along)).max(0);
      const blur = along.max(0).mul(parts).add(wide).add(ORB);
      passes.push({ along: along.toVar(), bright: orb.w.mul(glare).div(off.add(blur.mul(blur).mul(0.4))).toVar() });
    }
    Loop({ start: int(0), end: int(steps), type: 'int', condition: '<', name: `${name}Step` }, () => {
      const z = o.z.add(d.z.mul(t.add(1e-3)));
      const x = o.x.add(d.x.mul(t.add(1e-3)));
      const cell = cellAt(z.toVar());
      const aside = cell.aside.toVar();
      const col = floor(x.div(size).sub(aside)).toVar();
      const lo = cell.lo.toVar();
      const hi = cell.hi.toVar();
      const x0 = col.add(aside).mul(size).toVar();
      const endX = select(d.x.greaterThan(0), x0.add(size), x0).sub(o.x).mul(back.x);
      const endZ = select(d.z.greaterThan(0), hi, lo).sub(o.z).mul(back.z);
      const end = max(min(endX, endZ), t.add(1e-3)).toVar();
      const long = end.sub(t).toVar();
      const y = o.y.add(d.y.mul(t.add(end)).mul(0.5)).toVar();
      const about = lightAt(o.x.add(d.x.mul(t.add(end)).mul(0.5)), o.z.add(d.z.mul(t.add(end)).mul(0.5))).toVar();
      // The mist in it.
      const stays = exp(thickAt(y).mul(long).negate()).toVar();
      seen.addAssign(left.mul(stays.oneMinus()).mul(mist.add(about.mul(0.5))));
      left.mulAssign(stays);
      for (const { along, bright } of passes) seen.addAssign(left.mul(orbLight).mul(select(along.greaterThan(t).and(along.lessThanEqual(end)), bright, float(0))));
      // The block in it.
      const inside = col.add(COLS / 2);
      If(inside.greaterThanEqual(0).and(inside.lessThan(COLS)), () => {
        const tower = towerAt(inside, cell.row).toVar();
        const h = tower.w;
        const gap = size.mul(GAP);
        const bx = vec2(x0.add(gap), x0.add(size).sub(gap)).toVar();
        const bz = vec2(cell.far, cell.near).toVar();
        const tx = bx.sub(o.x).mul(back.x);
        const tz = bz.sub(o.z).mul(back.z);
        const ty = h.sub(o.y).mul(back.y);
        const comes = max(max(min(tx.x, tx.y), min(tz.x, tz.y)), max(select(d.y.lessThan(0), ty, float(-1e4)), t)).toVar();
        const goes = min(min(max(tx.x, tx.y), max(tz.x, tz.y)), select(d.y.lessThan(0), float(1e4), ty)).toVar();
        If(goes.greaterThan(comes.add(1e-3)), () => {
          const a = o.add(d.mul(comes)).toVar();
          const b = o.add(d.mul(goes)).toVar();
          const thick = goes.sub(comes).toVar();
          const w = comes.mul(parts).add(wide);
          const fill = fillOf(tower.rgb, h).toVar();
          const pale = about.mul(0.55).add(mist.mul(mix(1.2, 0.85, day))).toVar();
          const edgeOf = (q) => {
            const from = toEdge(q, bx.x, bx.y, bz.x, bz.y, h).toVar();
            const gathered = tower.rgb.mul(wetEdge(q.y, fill));
            return lineOf(from, w).mul(pale.add(gathered.mul(1.3))).add(gathered.mul(exp(from.div(-GATHERS)).mul(0.35)));
          };
          seen.addAssign(left.mul(edgeOf(a)));
          left.mulAssign(exp(takes.mul(thick).negate()).mul(0.93));
          seen.addAssign(left.mul(tower.rgb).mul(shines(a.y.add(b.y).mul(0.5), fill)).mul(thick).mul(0.8));
          const meets = fill.sub(o.y).mul(back.y).toVar();
          const sharp = abs(d.y).max(1e-3).div(w.max(1e-4));
          const met = clamp(meets.sub(comes).mul(sharp).add(0.5), 0, 1).mul(clamp(goes.sub(meets).mul(sharp).add(0.5), 0, 1)).toVar();
          If(met.greaterThan(0), () => {
            const q = o.add(d.mul(clamp(meets, comes, goes))).toVar();
            const from = min(min(q.x.sub(bx.x), bx.y.sub(q.x)), min(q.z.sub(bz.x), bz.y.sub(q.z)));
            seen.addAssign(left.mul(tower.rgb).mul(skinAt(d.y, from)).mul(met));
          });
          seen.addAssign(left.mul(edgeOf(b)));
        });
      });
      t.assign(end);
      If(max(left.x, max(left.y, left.z)).lessThan(0.035).or(y.lessThan(-1.5)), () => { Break(); });
    });
    return seen.add(left.mul(skyAlong(d)));
  }).setLayout(taking(name, 'vec3', { start: 'vec3', way: 'vec3', wide: 'float', parts: 'float' }));

  const through = walk('throughGlass', THROUGH, 0.03);
  const off = walk('offGlass', OFF, 0.25);

  // `at` folded back and forth between `lo` and `hi`, and which way it goes there: 1 or -1.
  const folded = (at, lo, hi) => {
    const wide = max(hi.sub(lo), 1e-3);
    const turn = at.sub(lo).div(wide.mul(2));
    const saw = fract(turn).mul(2);
    return { at: lo.add(saw.sub(1).abs().oneMinus().mul(wide)), way: select(saw.lessThan(1), float(1), float(-1)) };
  };

  // What comes to the eye through the face at `p`: `flat` is the way the face looks and `n`
  // the way the glass leans there, `d` the way of the eye's ray. `box` is the block's
  // (x0, z0, z1, height), `own` the light in it and `slice` how many times over it is to be lit.
  const LOOKS = 4;
  const into = Fn(([p, flat, n, d, box, own, slice, wide, parts]) => {
    const r = refract(d, n, BENDS).toVar();
    const x0 = box.x;
    const x1 = box.x.add(size.mul(1 - 2 * GAP)).toVar();
    const top = box.w;
    const onTop = flat.y.greaterThan(0.5);
    const onSide = abs(flat.x).greaterThan(0.5);
    // How far to the face across from this one; down from the top it is the mist that ends it.
    const deepest = p.y.add(1.2).max(0.05).div(max(r.y.negate(), 0.12));
    const across = select(onSide, x1.sub(x0).div(max(abs(r.x), 0.05)), box.z.sub(box.y).max(1e-3).div(max(abs(r.z), 0.05)));
    const long = select(onTop, deepest, across).toVar();
    const foldAt = (t) => {
      const q = p.add(r.mul(t)).toVar();
      const x = folded(q.x, x0, x1);
      const z = folded(q.z, box.y, box.z);
      const under = q.y.greaterThan(top);
      return { q: vec3(x.at, select(under, top.mul(2).sub(q.y), q.y), z.at), way: vec3(x.way, select(under, float(-1), float(1)), z.way) };
    };
    const seen = vec3(0).toVar();
    const left = vec3(1).toVar();
    const reach = min(long, float(7)).toVar();
    const step = reach.div(LOOKS).toVar();
    const fades = exp(takes.mul(step).negate()).toVar();
    const middle = vec2(x0.add(x1), box.y.add(box.z)).mul(0.5).toVar();
    const about = lightAt(middle.x, middle.y).toVar();
    const fill = fillOf(own, top).toVar();
    const lit = own.mul(slice).toVar();
    const milky = mist.mul(0.4).add(about.mul(0.025)).toVar();
    // The skin of the light, where the way through crosses it: level, so met once at most on
    // the way down to it or up.
    const meets = fill.sub(p.y).div(select(abs(r.y).lessThan(1e-3), float(1e-3), r.y)).toVar();
    // Its outline is softened over a pixel, as nothing else would do it inside the glass.
    const sharp = abs(r.y).max(1e-3).div(wide.max(1e-4)).toVar();
    const met = clamp(meets.mul(sharp).add(0.5), 0, 1).mul(clamp(long.sub(meets).mul(sharp).add(0.5), 0, 1)).toVar();
    If(met.greaterThan(0), () => {
      const { q } = foldAt(clamp(meets, 0, long));
      const from = min(min(q.x.sub(x0), x1.sub(q.x)), min(q.z.sub(box.y), box.z.sub(q.z)));
      seen.addAssign(own.mul(skinAt(r.y, from)).mul(met).mul(exp(takes.mul(clamp(meets, 0, long)).negate())));
    });
    for (let i = 0; i < LOOKS; i++) {
      const { q } = foldAt(step.mul(i + 0.5));
      // The light is thrown back along the walls, and gathers there more than in the middle.
      const wall = min(min(q.x.sub(x0), x1.sub(q.x)), min(q.z.sub(box.y), box.z.sub(q.z))).div(size);
      const held = lit.mul(shines(q.y, fill)).mul(exp(wall.max(0).mul(-11)).mul(1.9).add(0.2));
      const damp = exp(thickAt(q.y).sub(THIN).mul(step).negate());
      seen.addAssign(left.mul(held.add(milky)).mul(step));
      seen.addAssign(left.mul(damp.oneMinus()).mul(mist.add(about.mul(0.3))));
      left.mulAssign(fades.mul(damp));
    }
    If(onTop.not(), () => {
      const out = foldAt(long.mul(0.999));
      const e = out.q.toVar();
      // It leaves as it came, turned about for every side it was thrown off.
      const way = normalize(vec3(
        select(onSide, d.x, d.x.mul(out.way.x)), d.y.mul(out.way.y), select(onSide, d.z.mul(out.way.z), d.z),
      ));
      // The far edges and inner corners, where the light in the glass comes together.
      const from = toEdge(e, x0, x1, box.y, box.z, top).toVar();
      const gathered = own.mul(wetEdge(e.y, fill)).toVar();
      seen.addAssign(left.mul(lineOf(from, wide.add(long.mul(parts)))).mul(about.mul(0.6).add(gathered.mul(2.2)).add(mist.mul(mix(1.2, 0.85, day)))));
      seen.addAssign(left.mul(gathered).mul(exp(from.div(-GATHERS))).mul(1.1));
      seen.addAssign(left.mul(0.95).mul(through(e.add(way.mul(0.002)), way, wide.add(long.mul(parts)), parts)));
    });
    return seen;
  }).setLayout(taking('intoGlass', 'vec3', { p: 'vec3', facing: 'vec3', n: 'vec3', d: 'vec3', box: 'vec4', own: 'vec3', slice: 'float', wide: 'float', parts: 'float' }));

  // The mist between the eye and `p`, over the light `colour` that comes from there: what
  // the towers and the orbs light up in it as well.
  const LAYERS = 5;
  const throughMist = Fn(([colour, eye, p]) => {
    const way = p.sub(eye).toVar();
    const far = length(way).toVar();
    const d = way.div(far).toVar();
    const lean = select(abs(d.y).lessThan(0.002), float(0.002), d.y);
    const deepAt = (y) => exp(max(y, -1.5).div(-STANDS));
    // Billows: the mist stands thicker in some places than others, and drifts. Where the eye's
    // ray meets its top says which, as it is there that most of it is seen.
    const meets = min(eye.y.sub(MIST_TOP).max(0).div(max(d.y.negate(), 1e-3)), far).toVar();
    const top = eye.add(d.mul(meets)).toVar();
    const drift = vec2(top.x, top.z.add(part.add(whole).mul(size)));
    const rolls = clamp(
      mx_noise_float(vec3(drift.mul(0.13), s.time.mul(0.06))).add(mx_noise_float(vec3(drift.x.mul(0.37).add(s.time.mul(0.05)), drift.y.mul(0.3), s.time.mul(0.09))).mul(0.55)).mul(1.5),
      -0.95, 2,
    ).mul(smoothstep(20, 70, meets).oneMinus()).toVar();
    const thick = max(deepAt(p.y).sub(deepAt(eye.y)).div(lean.negate()), 0).mul(THICK * STANDS).mul(rolls.mul(0.8).add(1).max(0.15)).mul(mix(1, 0.32, day)).toVar();
    const left = exp(thick.add(far.mul(THIN).mul(mix(1, 0.6, day))).negate()).toVar();
    // The light of the field in it: looked for along the way, from where it dips into it.
    const lit = vec3(0).toVar();
    const enters = clamp(eye.y.sub(5).div(max(d.y.negate(), 1e-3)), 0, far.sub(0.5)).toVar();
    const step = far.min(enters.add(34)).sub(enters).div(LAYERS).toVar();
    for (let i = 0; i < LAYERS; i++) {
      const q = eye.add(d.mul(enters.add(step.mul(i + 0.5)))).toVar();
      const past = exp(max(deepAt(q.y).sub(deepAt(eye.y)).div(lean.negate()), 0).mul(-THICK * STANDS));
      lit.addAssign(lightAt(q.x, q.z).mul(exp(max(q.y, 0).div(-2.4)).mul(0.07).add(0.004)).mul(step).mul(past));
    }
    // Each orb's own halo, over the whole of the way.
    const halo = float(0).toVar();
    for (let i = 0; i < ORBS; i++) {
      const orb = orbs.element(i);
      const to = orb.xyz.sub(eye).toVar();
      const along = dot(to, d).toVar();
      const near = dot(to, to).sub(along.mul(along)).max(0).add(0.018).toVar();
      const upTo = (x) => x.div(sqrt(x.mul(x).add(near)));
      halo.addAssign(orb.w.mul(upTo(far.sub(along)).add(upTo(along))).div(near.add(near.mul(near).mul(0.12))));
    }
    const air = mist.mul(mix(mix(1, 1.9, exp(abs(d.y).mul(-9))).mul(rolls.mul(1.05).add(1.2).max(0.15)), 1, day));
    return colour.mul(left).add(air.mul(left.oneMinus())).add(lit.mul(rolls.mul(0.8).add(1))).add(orbLight.mul(halo).mul(mix(0.0055, 0.002, day)));
  }).setLayout(taking('throughMist', 'vec3', { colour: 'vec3', eye: 'vec3', p: 'vec3' }));

  // The light the orbs throw on a face at `p` looking along `n`.
  const orbsOn = Fn(([p, n]) => {
    const sum = float(0).toVar();
    for (let i = 0; i < ORBS; i++) {
      const orb = orbs.element(i);
      const to = orb.xyz.sub(p).toVar();
      const near = dot(to, to).add(0.12).toVar();
      sum.addAssign(orb.w.mul(max(dot(to, n), 0)).div(near.mul(sqrt(near))));
    }
    return orbLight.mul(sum);
  }).setLayout(taking('orbsOnGlass', 'vec3', { p: 'vec3', n: 'vec3' }));

  // An orb mirrored in a pane that is not quite clean: a streak of light, drawn out up and
  // down, that slides across the glass as the orb goes by. `bounce` is the way the eye's ray
  // leaves the pane at `p`.
  const streaks = Fn(([p, bounce]) => {
    const sum = float(0).toVar();
    for (let i = 0; i < ORBS; i++) {
      const orb = orbs.element(i);
      const to = orb.xyz.sub(p).toVar();
      const far = length(to).toVar();
      const off = to.div(far).sub(bounce).toVar();
      const across = dot(off.xz, off.xz);
      sum.addAssign(orb.w.mul(exp(across.mul(-90).sub(off.y.mul(off.y).mul(3.5))).mul(0.5).add(exp(across.mul(-900).sub(off.y.mul(off.y).mul(12))).mul(2))).div(far.mul(far).mul(0.03).add(1)));
    }
    return orbLight.mul(sum);
  }).setLayout(taking('streaksOnGlass', 'vec3', { p: 'vec3', bounce: 'vec3' }));

  const alight = (h, most) => most.mul(2.2).mul(smoothstep(0.1, 0.8, h));
  const glance = (c) => mix(float(GLOSS), float(1), clamp(c, 0, 1).oneMinus().pow(5));

  // A block of the field as the eye sees it at `p`, on the face that looks along `flat`.
  const glassAt = Fn(([at, flat, box, own, eye, wide, pick]) => {
    const x1 = box.x.add(size.mul(1 - 2 * GAP)).toVar();
    // A pixel half over the block's edge is given a point just past it, which is held to it.
    const p = vec3(clamp(at.x, box.x, x1), min(at.y, box.w), clamp(at.z, box.y, box.z)).toVar();
    const d = normalize(p.sub(eye)).toVar();
    // The ground-off edges are only drawn as bright lines, and do not bend what is seen in them:
    // they are a few pixels wide, so each pixel would look off somewhere quite different from
    // the next and the edge would be a row of dots.
    // No pane is quite true: each leans its own hair, and is a little wavy.
    const wave = vec2(mx_noise_float(p.xy.mul(1.7).add(p.z).add(pick.mul(40))), mx_noise_float(p.zy.mul(1.9).add(p.x).add(pick.mul(70))));
    const n = normalize(flat.add(vec3(wave.x, wave.y, wave.x.negate()).mul(0.006))).toVar();
    const face = select(dot(n, d).greaterThan(-0.02), flat, n).toVar();
    // A side seen so nearly edge on that it is a pixel across or less is caught by some pixels
    // and missed by the next, and as a mirror at its brightest it would be a row of dots: it
    // is given its shine and its edges only as it widens.
    const breadth = select(abs(flat.x).greaterThan(0.5), box.z.sub(box.y), x1.sub(box.x)).mul(abs(dot(flat, d))).div(wide.max(1e-5));
    const broad = select(flat.y.greaterThan(0.5), float(1), smoothstep(1, 5, breadth)).toVar();
    const seenBy = glance(dot(face, d).negate()).mul(broad).toVar();
    const edge = lineOf(toEdge(p, box.x, x1, box.y, box.z, box.w), wide).mul(broad).toVar();
    const parts = wide.div(max(length(p.sub(eye)), 0.5)).toVar();
    const bounce = normalize(reflect(d, face)).toVar();
    // One still coming out from behind the live towers is a thin slice of itself, and would be
    // an empty frame if it held no more light than that much glass does.
    const slice = min(size.mul(1 - 2 * GAP).div(box.z.sub(box.y).max(0.01)), SLICE_MOST);
    const inside = into(p, flat, face, d, box, own, slice, wide, parts).toVar();
    const mirrored = off(p.add(flat.mul(0.01)), bounce, wide, parts.mul(1.5)).toVar();
    const about = lightAt(p.x.add(flat.x.mul(0.4)), p.z.add(flat.z.mul(0.4))).toVar();
    const lamps = orbsOn(p, flat).toVar();
    // Dust and hairline scratches, which only show where light falls on them.
    const dust = smoothstep(0.1, 0.9, mx_noise_float(p.mul(5.3)).mul(0.5).add(mx_noise_float(p.mul(23)).mul(0.5)).add(0.3)).mul(0.012).add(0.014);
    const on = select(abs(flat.x).greaterThan(0.5), p.zy, select(flat.y.greaterThan(0.5), p.xz, p.xy)).add(pick.mul(17)).toVar();
    const hair = smoothstep(0.62, 0.8, mx_noise_float(vec2(on.x.mul(31).add(on.y.mul(9)), on.y.mul(1.1)))).mul(smoothstep(0.004, 0.012, wide).oneMinus()).mul(0.03);
    const film = lamps.mul(4).add(about.mul(0.12)).mul(dust.add(hair)).add(streaks(p, reflect(d, flat)).mul(dust.mul(4).add(seenBy.mul(0.9))));
    // The level edges face the light overhead and shine more than the upright ones.
    const level = smoothstep(BEVEL, BEVEL * 2, box.w.sub(p.y)).oneMinus().mul(0.65).add(0.35);
    const rim = edge.mul(level).mul(about.mul(0.45).add(own.mul(wetEdge(p.y, fillOf(own, box.w))).mul(1.6)).add(lamps.mul(1.6)).add(mist.mul(0.8)));
    const dark = inside.mul(seenBy.oneMinus()).add(mirrored.mul(seenBy)).add(film).add(rim).toVar();
    // By day the blocks are frosted acrylic: white, a little of what is behind them coming
    // through, and stained by the light they hold rather than glowing with it.
    If(day.greaterThan(0.5), () => {
      const faced = select(flat.y.greaterThan(0.5), float(1), select(abs(flat.x).greaterThan(0.5), float(0.55), float(0.75)));
      const most = max(own.x, max(own.y, own.z)).toVar();
      const mid = p.xz.sub(vec2(box.x.add(x1), box.y.add(box.z)).mul(0.5)).div(size);
      const across = select(flat.y.greaterThan(0.5), length(mid), select(abs(flat.x).greaterThan(0.5), mid.y, mid.x));
      const held = exp(across.mul(across).mul(-7)).mul(0.6).add(0.4).mul(smoothstep(-0.1, 0.1, p.y.sub(fillOf(own, box.w))).oneMinus().mul(0.75).add(0.25)).mul(clamp(alight(box.w, most), 0, 1)).toVar();
      const stain = mix(stops[0], stops[2], clamp(most.sub(0.2), 0, 1));
      const nested = smoothstep(-0.4, 2.8, p.y).mul(0.5).add(0.5);
      // The skin of the light is a darker band across the stain.
      const over = p.y.sub(fillOf(own, box.w)).div(0.05).toVar();
      const skin = exp(over.mul(over).negate()).mul(clamp(alight(box.w, most), 0, 1)).mul(select(flat.y.greaterThan(0.5), float(0), float(0.6)));
      const body = mix(vec3(0.93, 0.95, 1), stain, max(held, skin).mul(0.95)).mul(faced).mul(nested);
      dark.assign(mix(body, min(inside, 1), held.oneMinus().mul(0.18)).add(min(mirrored, 1.5).mul(seenBy).mul(0.25).mul(held.mul(0.7).oneMinus())).add(edge.mul(level).mul(0.12)));
    });
    return dark;
  }).setLayout(taking('glassTower', 'vec3', { at: 'vec3', facing: 'vec3', box: 'vec4', own: 'vec3', eye: 'vec3', wide: 'float', pick: 'float' }));

  // ---- each frame ----------------------------------------------------------------------

  let last = null;
  let playing = 0;
  let held = 0;
  let dropped = 0;
  // Each orb lights what is under it, and its trail does so more faintly, from a few places.
  const TRAIL_LAMPS = [0, 6, 13, 21, 30];
  const lamps = Array.from({ length: ORBS * TRAIL_LAMPS.length }, () => ({ x: 0, z: 0, colour: [1, 1, 1], power: 0 }));
  const cold = new Vector3();
  const hot = new Vector3();
  const strong = (stop, power, into) => {
    const { r, g, b } = stop.value;
    const most = Math.max(r, g, b, 1e-3);
    return into.set((r / most) ** power, (g / most) ** power, (b / most) ** power);
  };

  // Brings the field up to this frame. Asked twice for the same moment it does nothing the
  // second time: a scene is built again at every change of look, and once more ahead of it.
  function advance({ seconds, dt, shared = s }) {
    if (last === seconds) return;
    last = seconds;
    const { ridge, signals } = shared;
    const u = ridge.u;
    strong(stops[2], 1.35, hot).lerp(cold.set(stops[1].value.r, stops[1].value.g, stops[1].value.b), 0.45);
    strong(stops[0], 1.9, cold);
    // By day the blocks are stained in the palette's own colours, which may be as dark as ink,
    // so there the light only says how much.
    if (day.value > 0.5) {
      hot.set(1, 1, 1);
      cold.set(0.7, 0.7, 0.7);
    }
    const colourOf = (heat, out) => {
      const m = heat * heat;
      const by = 0.75 + 0.45 * m;
      out[0] = (cold.x + (hot.x - cold.x) * m) * by;
      out[1] = (cold.y + (hot.y - cold.y) * m) * by;
      out[2] = (cold.z + (hot.z - cold.z) * m) * by;
    };
    ring.update({ dt, level: signals.level.value, beat: signals.beat.value });
    const flash = 0.75 + 1.5 * ring.now.thrown;
    for (let i = 0; i < ORBS; i++) {
      const at = i * TRAIL * 4;
      const [x, y, z] = [ring.now.trails[at], ring.now.trails[at + 1], ring.now.trails[at + 2]];
      orbs.array[i].set(x, y, z, flash);
      TRAIL_LAMPS.forEach((k, j) => {
        const lamp = lamps[i * TRAIL_LAMPS.length + j];
        const from = at + k * 4;
        lamp.x = ring.now.trails[from];
        lamp.z = ring.now.trails[from + 2];
        lamp.power = (flash * (j ? 5 : 14) * (1 - ring.now.trails[from + 3])) / (4 + ring.now.trails[from + 1] ** 2 * 0.35);
      });
    }
    const { whole: w, part: f, size: across } = field.update({
      data: ridge.texture.image.data, points: ridge.points, capacity: ridge.capacity, newest: ridge.newest.value,
      cuts: ridge.cuts.value, phase: ridge.phase.value, spacing: u.spacing.value, width: ridge.WIDTH * ridge.wide.value,
      rise: u.peak.value * ridge.HEIGHT, rows: u.rows.value, colourOf, lamps,
    });
    size.value = across;
    whole.value = ((w % ROWS) + ROWS) % ROWS;
    part.value = f;
    const from = field.now.light;
    const to = lights.image.data;
    for (let i = 0; i < from.length; i++) to[i] = DataUtils.toHalfFloat(from[i]);
    towers.needsUpdate = true;
    lights.needsUpdate = true;
    trails.needsUpdate = true;

    playing = signals.silence.value > 0.5 ? 0 : playing + dt;
    const drop = signals.drop.value;
    if (drop > dropped + 0.3 && playing > SETTLED) held = ALARM_HOLDS;
    dropped = drop;
    held = Math.max(0, held - dt);
    alarm.value = held > 0 ? follow(alarm.value, 1, dt, 0.05) : follow(alarm.value, 0, dt, ALARM_CLEARS);
  }

  return {
    advance, cellOfRow, towerAt, glassAt, throughMist, skyAlong, orbLight, towers, trails, orbs, size, whole, part, mist, day, pure,
    // The lists a block's row and column are read by, and its width inside its cell.
    GAP, AHEAD, ROWS, COLS, LIVE_ROW,
  };
}

// The field is kept for as long as the page is open, one to a ridge: a scene is built again
// at every change of look, and its towers must not start again with it.
const kept = new WeakMap();
export function towersOf(s) {
  if (!kept.has(s.ridge)) kept.set(s.ridge, createTowers(s));
  return kept.get(s.ridge);
}
