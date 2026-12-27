// A ruined gothic nave at night, its floor under water. The rose window at the far end is the
// sound: each petal a band, its glass lit from the eye out to the band's level. That window
// is nearly all the light there is, thrown down the nave through dusty air in its own
// colours over the water, the piers and the ridge, which rises from the flood as dark glass
// and glows where the light goes through it (see lib/nave.js). By day it is the same nave in
// pale stone with the sun behind the window.
//
// What a scene takes is listed by slot, as in sea.js.
import { AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, CircleGeometry, Color, DoubleSide, Group, InstancedBufferAttribute, InstancedMesh, Mesh, MeshBasicNodeMaterial, PlaneGeometry, SphereGeometry, Vector3 } from 'three/webgpu';
import {
  Fn, Loop, abs, attribute, cameraProjectionMatrix, cameraViewMatrix, clamp, cos, dot, exp, float, floor, fract, fwidth, int, instancedBufferAttribute, length, max, min, mix, mod, normalWorld, normalize,
  positionGeometry, positionWorld, reflect, refract, screenCoordinate, select, sin, smoothstep, step, texture, uv, varying, vec2, vec3, vec4,
} from 'three/tsl';
import { dither, hash21, hash22 } from '../lib/backdrop-kit.js';
import { naveOf } from '../lib/nave.js';
import { onGlass } from '../lib/nave-glass.js';
import { BAY_COUNT, NAVE, READ, ROSE } from '../lib/nave-plan.js';
import { UNJOINTED, naveGlass, naveStone } from '../lib/nave-stone.js';
import { mx_noise_float } from '../lib/noise.js';
import { randomFrom } from '../lib/random.js';
import { swellAt } from '../lib/swell.js';

// Rows in front of the live row that its peaks round off into, and the rows at the far end
// that sink into the flood.
const APRON = 6;
const EBB = 10;
const WATER = 0;
const SEEN = 140;
// How far things may drift from the ridge before the piers stop them.
const BESIDE = 1.2;
const SIDES = 11.6;
// The light the glass of the rose gives off, over what it throws.
const GLASS = 2.1;
// How deep the flood stands over the flags, in world units, and how big a flag is.
const DEEP = 0.16;
const FLAG = [1.9, 1.3];
// How far the flood leans as it stirs, and how much more with the bass; and the fine shiver a
// kick puts on it.
const STIR = 0.0021;
const SHIVER = 0.004;
// The glass of the ridge: how much it bends light, how many looks are taken along the way in,
// and how far, in world units; and how soon it takes light away, a unit.
const BENDS = 1 / 1.4;
const IN_LOOKS = 5;
const IN_REACH = 7;
const TAKES = 0.34;
// Between these heights, in world units, the flood turns into the ridge's glass.
const STANDS = [0.04, 0.55];
// How much of the light inside it a unit of the glass sends our way, by night and by day.
const SENDS = [0.015, 0.014];
// How strong the light of a band's own petal is in the glass that stands for it, by night and by
// day; how much of it shows in the crests; how quickly a crest stops being thin, a unit; how
// strongly the window's picture lies on its faces; and how brightly the lit floor behind shows
// through. `REACHES` is how far left the thrown picture is drawn out in the glass: less is more.
const LENDS = [2.6, 5];
const CRESTS = [0.42, 0.3];
const THINS = 0.9;
const REACHES = 0.42;
// The share of lightning its faces take: with all of it they would be white, and glass no more.
const FLASHES = 0.16;
const CARRIES = [0.115, 0.07];
const FLOORED = [0.07, 0.12];
// The least and the most a pixel's rays are taken to spread, a unit on.
const SPREAD = [0.0009, 0.5];
// Rain through the fallen vault: how many drops, the box they fall in, how fast, and how
// long a streak each leaves.
const DROPS = 900;
const RAIN = { x: [-4, 12.5], z: [-31, 2], top: 26, speed: 19, long: 0.85, wide: 0.007 };
// Motes adrift in the light, and the box they drift in.
const MOTES = 420;
const DRIFT = { x: 12, y: [0.5, 17], z: [-46, 12] };

// How many scenes there are: a look made ready ahead has one of its own beside the one shown.
let built = 0;

export default {
  name: 'nave',
  shapes: ['flat'],
  lines: ['obsidian'],
  objects: ['balls', 'ducks'],
  flows: ['away'],
  rules: {
    gravity: 26,
    liquid: true,
    ground: WATER,
    bounds: ({ left, right }) => ({ minX: Math.max(left - BESIDE, -SIDES), maxX: Math.min(right + BESIDE, SIDES), minZ: NAVE.west + 6, maxZ: 7 }),
  },
  // Seen from just over the water, looking up the nave, the rose over the ridge's crests.
  layout: { sleeve: false, azimuth: 5, tilt: 0, framing: 26, target: [0.2, 6.6, -8], reach: SEEN, orbit: { azimuth: [-17, 17], polar: [66, 100] } },
  build: (s) => {
    const { ripples, world } = s.more;
    const nave = naveOf(s);
    const { rays, rose } = nave;
    built += 1;
    const { signals, time, light: day } = s;
    const eye = s.camera.position;
    const p = positionWorld;
    rays.follow({ apron: APRON });

    const jitter = fract(fract(dot(screenCoordinate.xy, vec2(0.06711056, 0.00583715))).mul(52.9829189));
    const finished = (light, at = p) => nave.onFilm(nave.throughAir(light, eye, at, jitter)).add(dither());
    const footprint = length(fwidth(positionWorld)).mul(0.5).max(0.002);
    const spreadOf = (d) => clamp(length(fwidth(d)).mul(0.6), SPREAD[0], SPREAD[1]);

    const group = new Group();
    const made = [];
    const put = (geometry, material, object = null) => {
      const mesh = object ?? new Mesh(geometry, material);
      mesh.frustumCulled = false;
      group.add(mesh);
      made.push(geometry, material);
      return mesh;
    };
    const painted = (colour, more = {}) => {
      const material = new MeshBasicNodeMaterial(more);
      material.colorNode = colour;
      return material;
    };

    // ---- the stone -----------------------------------------------------------------------

    const cut = naveStone();
    const stones = new BufferGeometry();
    stones.setAttribute('position', new BufferAttribute(cut.position, 3));
    stones.setAttribute('course', new BufferAttribute(cut.course, 2));
    stones.setAttribute('facing', new BufferAttribute(cut.facing, 4, true));
    stones.setIndex(new BufferAttribute(cut.index, 1));
    put(stones, painted(Fn(() => {
      const w = footprint.toVar();
      const toEye = normalize(eye.sub(p)).toVar();
      const facet = attribute('facing', 'vec4').toVar();
      const flat = normalize(facet.xyz).toVar();
      const course = attribute('course', 'vec2');
      const wide = fwidth(course).max(1e-4).toVar();
      const open = facet.w.toVar();
      // The blocks: each its own shade, its rows laid in bond, the joints sunk and dark.
      const row = floor(course.y).toVar();
      const jointed = step(UNJOINTED, course.x).toVar();
      const along = course.x.add(mod(row, 2).mul(0.5)).add(hash21(vec2(row, 7)).mul(0.3)).toVar();
      const block = vec2(floor(along).mul(jointed), row).toVar();
      const tone = hash21(block.add(vec2(floor(p.z.div(NAVE.bay)).mul(3), select(p.x.lessThan(0), float(0), float(9))))).toVar();
      const gap = (x, size) => {
        const d = fract(x.add(0.5)).sub(0.5).abs();
        return smoothstep(float(0.012).add(size), float(0.022).add(size.mul(1.6)), d).oneMinus().mul(clamp(float(0.05).div(size), 0, 1));
      };
      const joint = max(gap(course.y, wide.y), gap(along, wide.x).mul(jointed)).toVar();
      // Pits, worn faces and long stains, none of them finer than a pixel can show.
      const near = smoothstep(0.007, 0.024, w).oneMinus().toVar();
      const rough = mx_noise_float(p.mul(2.1)).toVar();
      // Drawn out downwards, as water has run: rain and seepage wear a wall in streaks.
      const RUN = vec3(6.5, 0.8, 6.5);
      const pits = mx_noise_float(p.mul(RUN)).mul(near).toVar();
      const stain = mx_noise_float(vec3(p.x.mul(1.5), p.y.mul(0.11), p.z.mul(1.5))).toVar();
      const e = 0.07;
      const bump = vec3(mx_noise_float(p.add(vec3(e, 0, 0)).mul(RUN)), mx_noise_float(p.add(vec3(0, e, 0)).mul(RUN)), mx_noise_float(p.add(vec3(0, 0, e)).mul(RUN))).mul(near).sub(pits);
      const n = normalize(flat.sub(bump.sub(flat.mul(dot(bump, flat))).mul(0.07)).add(vec3(hash21(block.add(3)).sub(0.5), 0, hash21(block.add(5)).sub(0.5)).mul(0.05))).toVar();
      // Wet at the foot, where the flood has stood higher, with a tide line of slime.
      const height = p.y.add(rough.mul(0.35)).toVar();
      const wet = smoothstep(0.3, 1.9, height).oneMinus().toVar();
      const slime = smoothstep(0.02, 0.5, height).oneMinus();
      const damp = clamp(stain.mul(1.4).add(0.35), 0, 1).toVar();
      const grain = tone.mul(0.34).add(0.8).add(rough.mul(0.16)).add(pits.mul(0.3)).mul(mix(1, 0.6, damp.mul(mix(float(1), float(0.45), day)))).mul(joint.mul(-0.42).add(1));
      const colour = nave.pale.mul(grain).mul(mix(vec3(1), vec3(0.44, 0.48, 0.46), wet)).mul(mix(vec3(1), vec3(0.6, 0.78, 0.55), slime)).toVar();
      // Under water it sinks into the dark.
      colour.mulAssign(exp(min(p.y, 0).mul(5)));
      const light = nave.lightOn(p, n, open, w).toVar();
      // Wet and worn stone takes a sheen of the window at a slant.
      const facing = max(dot(n, toEye), 0.02).toVar();
      const bounce = reflect(toEye.negate(), n);
      const gloss = nave.fresnel(0.035, facing).mul(mix(damp.mul(0.35).add(0.18), float(0.95), wet)).mul(open.mul(open)).mul(joint.oneMinus());
      const shine = nave.sheen(p, bounce, mix(float(0.24), float(0.07), wet)).mul(gloss);
      return finished(colour.mul(light).div(Math.PI).add(shine));
    })()));

    // ---- the glass -----------------------------------------------------------------------

    // The rose, just behind its bars.
    const disc = new CircleGeometry(ROSE.radius * 0.955, 96);
    const window = put(disc, painted(Fn(() => {
      const q = p.xy.sub(vec2(ROSE.x, ROSE.y)).div(ROSE.radius).toVar();
      const seen = texture(rose.drawn.texture, onGlass(q)).toVar();
      const light = seen.rgb.mul(seen.rgb).mul(rose.behind(q)).add(rose.strike(seen)).toVar();
      // Where the glass is lit it glows into the panes round it, and its leads with it.
      const soft = nave.windowAt(q, float(0.4)).mul(0.22);
      return finished(light.add(soft).mul(GLASS));
    })()));
    window.position.set(ROSE.x, ROSE.y, NAVE.west + 0.03);

    // The lancets: small diamond panes in lead with a bright border, some of them broken out.
    const panes = naveGlass();
    const lights = new BufferGeometry();
    lights.setAttribute('position', new BufferAttribute(panes.position, 3));
    lights.setAttribute('pane', new BufferAttribute(panes.pane, 2));
    lights.setAttribute('bay', new BufferAttribute(panes.bay, 1));
    put(lights, painted(Fn(() => {
      const pane = attribute('pane', 'vec2').toVar();
      const bay = attribute('bay', 'float').toVar();
      const lamp = nave.lancets.element(int(clamp(bay.add(0.5), 0, BAY_COUNT * 2 - 1))).toVar();
      const at = vec2(pane.x.mul(0.95), pane.y).toVar();
      const w = length(fwidth(at)).mul(0.6).max(1e-3);
      const turned = vec2(at.x.mul(1.5).add(at.y), at.x.mul(1.5).sub(at.y)).div(0.62);
      const broken = step(hash21(floor(turned).add(bay.mul(17))), 0.07).mul(step(abs(at.x), 0.7));
      return finished(mix(nave.lancetGlass(lamp, at, bay, w), nave.sky(vec3(0.5, 0.5, -0.7)), broken));
    })(), { side: DoubleSide }));

    // The sky beyond what has fallen.
    const dome = new SphereGeometry(118, 24, 16);
    const above = put(dome, painted(Fn(() => nave.onFilm(nave.sky(normalize(p.sub(eye)))).add(dither()))(), { side: BackSide, depthWrite: false }));
    above.renderOrder = -1;

    // ---- the flood -----------------------------------------------------------------------

    const ring = (x, z) => ripples.node(x, z);
    // Where drops land: rings that open and are gone, one to a cell at a time of its own.
    const rainRings = (at) => {
      const lean = vec2(0).toVar();
      for (const [size, shift] of [[1.5, 0], [2.3, 41]]) {
        const cell = floor(at.div(size)).toVar();
        const clock = time.mul(0.85).add(hash21(cell.add(shift)).mul(7)).toVar();
        const spot = hash22(cell.add(floor(clock).mul(13.7)).add(shift)).mul(0.5).add(0.25);
        const off = at.div(size).sub(cell).sub(spot).mul(size).toVar();
        const far = length(off).toVar();
        const age = fract(clock).toVar();
        const front = far.sub(age.mul(0.75)).toVar();
        const wave = sin(front.mul(34)).mul(exp(front.mul(front).mul(-160))).mul(age.oneMinus().pow(2));
        lean.addAssign(off.div(far.max(0.02)).mul(wave));
      }
      return lean;
    };

    // Where the rain comes in, 0 to 1.
    const rained = (at) => smoothstep(RAIN.z[0] - 1, RAIN.z[0] + 5, at.z).mul(smoothstep(RAIN.z[1] - 4, RAIN.z[1] + 2, at.z).oneMinus()).mul(smoothstep(RAIN.x[0] - 3, RAIN.x[0] + 3, at.x)).mul(day.oneMinus());
    // How the flood leans at `at`: nearly still, with a slow swell, the shiver of the bass,
    // and rings where rain and things land.
    const stirred = (at, far) => {
      const stir = swellAt(at.xz, time).mul(STIR);
      const shiver = swellAt(at.xz.mul(6.1), time.mul(7)).mul(signals.bass.mul(signals.bass).mul(SHIVER)).mul(exp(far.mul(-0.025)));
      return stir.add(shiver).add(rainRings(at.xz).mul(0.085).mul(rained(at)).mul(exp(far.mul(-0.03))));
    };
    // The flags under it, seen along `inwards` through a hand's depth of dark water, in the
    // light that falls on them there; `w` is how wide a pixel is.
    const flagged = (at, inwards, w) => {
      const bed = at.xz.add(inwards.xz.div(inwards.y.negate().max(0.2)).mul(max(at.y, 0).add(DEEP))).toVar();
      const rows = bed.y.div(FLAG[1]).toVar();
      const cells = vec2(bed.x.div(FLAG[0]).add(mod(floor(rows), 2).mul(0.5)), rows).toVar();
      const id = floor(cells).toVar();
      const grid = vec2(w.div(FLAG[0]), w.div(FLAG[1]).mul(1.5)).toVar();
      const seam = (x, size) => smoothstep(float(0.011).add(size), float(0.02).add(size.mul(1.6)), fract(x.add(0.5)).sub(0.5).abs()).oneMinus().mul(clamp(float(0.04).div(size), 0, 1));
      const joint = max(seam(cells.x, grid.x), seam(cells.y, grid.y));
      const worn = mx_noise_float(vec3(bed.mul(1.7), 3)).mul(0.22).add(mx_noise_float(vec3(bed.mul(7), 1)).mul(0.16).mul(smoothstep(0.03, 0.12, w).oneMinus()));
      const flag = nave.pale.mul(hash21(id).mul(0.4).add(0.62).add(worn)).mul(joint.mul(-0.75).add(1)).mul(0.92);
      const under = vec3(bed.x, WATER, bed.y).toVar();
      const thrown = nave.thrown(under, w).mul(nave.toLight.y).mul(1.9).mul(mix(float(0.3), float(1), rays.sunPast(under))).mul(rays.underBalls(under, vec3(0, 1, 0)));
      const light = nave.glowOn(under, vec3(0, 1, 0)).add(thrown).add(nave.moonOn(under).mul(nave.moonlight).mul(nave.toMoon.y));
      return flag.mul(light).div(Math.PI);
    };

    const level = new PlaneGeometry(NAVE.aisle * 2, NAVE.near - NAVE.west);
    level.rotateX(-Math.PI / 2);
    // The ridge's sheet lies at the same height where it is calm, and wins there.
    const flood = put(level, painted(Fn(() => {
      const w = footprint.toVar();
      const toEye = normalize(eye.sub(p)).toVar();
      const h = ring(p.x, p.z).toVar();
      const landed = vec2(h.sub(ring(p.x.add(0.06), p.z)), h.sub(ring(p.x, p.z.add(0.06)))).div(0.06);
      const lean = stirred(p, length(eye.sub(p))).add(landed).toVar();
      const n = normalize(vec3(lean.x, 1, lean.y)).toVar();
      const bounce = normalize(reflect(toEye.negate(), n)).toVar();
      const answer = nave.fresnel(0.022, max(dot(n, toEye), 0.02)).toVar();
      const up = normalize(vec3(bounce.x, max(bounce.y, 0.004), bounce.z)).toVar();
      const mirrored = nave.glimpse(p.add(vec3(0, 0.02, 0)), up, spreadOf(up));
      return finished(flagged(p, refract(toEye.negate(), n, 1 / 1.33), w).mul(answer.oneMinus()).add(mirrored.mul(answer)));
    })(), { polygonOffset: true, polygonOffsetFactor: 4, polygonOffsetUnits: 4 }));
    flood.position.set(0, WATER, (NAVE.near + NAVE.west) / 2);

    // ---- the ridge -----------------------------------------------------------------------

    // Dark glass, standing in the light: it mirrors the nave at a slant, and shows inside it
    // the light the window throws through it, gathered along the way the look goes in. Where
    // the sheet lies level it is the flood itself, so that the glass rises out of the water
    // with no edge to it.
    const dress = ({ normal, world: at, height }) => Fn(() => {
      const w = length(fwidth(at)).mul(0.5).max(0.002).toVar();
      const toEye = normalize(eye.sub(at)).toVar();
      const stands = smoothstep(STANDS[0], STANDS[1], at.y).toVar();
      const lean = stirred(at, length(eye.sub(at))).toVar();
      const leaning = normalize(normalize(normal).add(vec3(lean.x, 0, lean.y))).toVar();
      const n = normalize(leaning.add(toEye.mul(max(float(0.02).sub(dot(leaning, toEye)), 0)))).toVar();
      const bounce = normalize(reflect(toEye.negate(), n)).toVar();
      const up = normalize(vec3(bounce.x, mix(max(bounce.y, 0.004), bounce.y, stands), bounce.z)).toVar();
      const answer = nave.fresnel(mix(0.022, 0.085, stands), dot(n, toEye)).toVar();
      const seen = nave.glimpse(at.add(n.mul(0.03)), up, spreadOf(up).add(rays.bentAt(at).mul(0.02).min(0.06)));
      const inwards = normalize(refract(toEye.negate(), n, BENDS)).toVar();
      const tint = nave.tintAt(height).toVar();
      const takes = mix(vec3(TAKES), tint.oneMinus().mul(TAKES).add(0.03), 0.75).toVar();
      const start = at.sub(n.mul(0.02)).toVar();
      const deepest = select(inwards.y.lessThan(0), start.y.add(DEEP).div(inwards.y.negate()), float(IN_REACH)).min(IN_REACH).max(0.05).toVar();
      // The light falls to the right, and would miss the bass at the ridge's left end: inside the
      // glass the picture is drawn out that way, so that all of the ridge stands in it.
      const caught = (q) => vec3(q.x.max(0).add(q.x.min(0).mul(REACHES)), q.yz);
      // The light of the window's petal for the band that stands here: what gathers in the glass.
      const band = at.x.div(s.ridge.wide.mul(s.ridge.WIDTH)).div(s.ridge.u.span.min(1).mul(READ)).add(0.5);
      const petal = nave.petalOf(band).mul(nave.either(LENDS)).toVar();
      // However loud its band, it stays a colour and does not go white.
      petal.divAssign(max(petal.r, max(petal.g, petal.b)).mul(0.3).add(1));
      const held = vec3(0).toVar();
      const thick = float(0).toVar();
      const was = float(0).toVar();
      Loop({ start: int(1), end: int(IN_LOOKS + 1), type: 'int', condition: '<', name: 'inside' }, ({ inside }) => {
        const far = float(inside).div(IN_LOOKS).pow(1.5).mul(deepest).toVar();
        const q = start.add(inwards.mul(mix(was, far, 0.5))).toVar();
        const over = max(rays.heightAt(q), 0).sub(q.y).toVar();
        const within = smoothstep(-0.06, 0.1, over).mul(far.sub(was)).toVar();
        thick.addAssign(within);
        const light = nave.thrownIn(caught(q), float(0.12)).add(petal);
        held.addAssign(light.mul(exp(takes.mul(thick).negate())).mul(within));
        was.assign(far);
      });
      // The window stands behind it, so its light comes through: most where the glass is thin.
      const thin = exp(thick.mul(-THINS)).toVar();
      const crest = smoothstep(0.05, 0.6, height).mul(thin.mul(0.8).add(0.2)).toVar();
      const carried = nave.thrown(caught(at), w, FLASHES).mul(nave.either(CARRIES)).mul(thin.mul(0.75).add(0.25));
      // It gathers along the edges, as light does that is held inside clear glass, and leaves the
      // middle of a peak dark to see through.
      const rim = float(1).sub(clamp(dot(n, toEye), 0, 1)).pow(2.2);
      const glow = petal.mul(crest).mul(rim.mul(1.3).add(0.09)).mul(nave.either(CRESTS));
      // Clear glass: the window, and the colours on the floor behind, are seen bent through it.
      const down = at.add(inwards.mul(at.y.max(0).div(inwards.y.negate().max(0.03)).min(30))).toVar();
      const behind = nave.sheen(at, inwards, float(0.0025)).add(nave.thrownIn(down, w).mul(nave.either(FLOORED)).mul(step(inwards.y, 0)));
      const body = held.mul(nave.either(SENDS)).add(carried).add(glow).add(behind.mul(exp(takes.mul(thick).mul(-1.5))));
      // The flags show through its foot, where it is thin.
      const bed = flagged(at, refract(toEye.negate(), vec3(0, 1, 0), 1 / 1.33), w).mul(mix(float(1), exp(thick.mul(-3)).mul(0.5).mul(smoothstep(0.3, 1.6, at.y).oneMinus()), stands));
      return finished(seen.mul(answer).add(body.mul(stands).add(bed).mul(answer.oneMinus())), at);
    })();

    // ---- rain and dust --------------------------------------------------------------------

    const next = randomFrom(23);
    const scatter = (count) => new InstancedBufferAttribute(Float32Array.from({ length: count * 4 }, () => next()), 4);
    const span = ([from, to], share) => share.mul(to - from).add(from);
    let rain = null;
    let dust = null;
    const drop = new PlaneGeometry(1, 1);
    const drops = scatter(DROPS);
    {
      const seed = instancedBufferAttribute(drops);
      const fallen = fract(seed.y.sub(time.mul(seed.w.mul(0.25).add(0.85)).mul(RAIN.speed / RAIN.top)));
      const at = vec3(span(RAIN.x, seed.x), fallen.mul(RAIN.top), span(RAIN.z, seed.z));
      const foot = cameraViewMatrix.mul(vec4(at, 1)).xyz;
      const head = cameraViewMatrix.mul(vec4(at.add(vec3(0.03, RAIN.long, 0.02)), 1)).xyz;
      const middle = mix(foot, head, positionGeometry.y.add(0.5));
      // No thinner than a pixel or so, and fainter in its place.
      const wide = max(float(RAIN.wide), middle.z.negate().mul(0.0009));
      const material = painted(varying(nave.thrownIn(at, float(0.4)).mul(0.5).min(2.5).add(nave.moonOn(at).mul(vec3(0.2, 0.26, 0.37))).add(0.008).mul(day.oneMinus()).mul(float(RAIN.wide).div(wide))).mul(positionGeometry.y.abs().mul(2).oneMinus()), { transparent: true, blending: AdditiveBlending, depthWrite: false });
      material.vertexNode = cameraProjectionMatrix.mul(vec4(middle.x.add(positionGeometry.x.mul(wide)), middle.yz, 1));
      rain = new InstancedMesh(drop, material, DROPS);
      put(drop, material, rain);
    }
    const speck = new PlaneGeometry(1, 1);
    const specks = scatter(MOTES);
    {
      const seed = instancedBufferAttribute(specks);
      const sway = sin(time.mul(seed.w.mul(0.3).add(0.12)).add(seed.x.mul(40)));
      const at = vec3(seed.x.sub(0.5).mul(2 * DRIFT.x).add(sway.mul(0.7)), span(DRIFT.y, fract(seed.y.add(time.mul(0.004).mul(seed.w.add(0.3))))), span(DRIFT.z, seed.z).add(cos(time.mul(0.2).add(seed.w.mul(30))).mul(0.6)));
      const seen = cameraViewMatrix.mul(vec4(at, 1)).xyz;
      const wide = max(seed.w.mul(0.022).add(0.014), seen.z.negate().mul(0.0013));
      const round = smoothstep(0.1, 0.5, length(uv().sub(0.5))).oneMinus();
      const material = painted(varying(nave.thrownIn(at, float(0.5)).mul(0.3).mul(smoothstep(3, 9, seen.z.negate()))).mul(round), { transparent: true, blending: AdditiveBlending, depthWrite: false });
      material.vertexNode = cameraProjectionMatrix.mul(vec4(seen.xy.add(positionGeometry.xy.mul(wide)), seen.z, 1));
      dust = new InstancedMesh(speck, material, MOTES);
      put(speck, material, dust);
    }

    // ---- the things in it ------------------------------------------------------------------

    const coat = ({ colour, gloss = 0 }) => {
      const material = painted(Fn(() => {
        const toEye = normalize(eye.sub(p)).toVar();
        const n = normalize(normalWorld).toVar();
        const bounce = normalize(reflect(toEye.negate(), n)).toVar();
        const answer = mix(vec3(nave.fresnel(0.045, dot(n, toEye))), colour, gloss).toVar();
        const seen = nave.glimpse(p.add(n.mul(0.02)), bounce, spreadOf(bounce));
        // What light goes in comes out all round it a little, so that its near side is not lost.
        const matt = colour.mul(nave.lightOn(p, n).add(nave.thrownIn(p, float(1)).mul(0.22))).mul(rays.openAt(p)).div(Math.PI).mul(1 - gloss);
        return finished(matt.add(seen.mul(answer)));
      })());
      return { material, plain: material };
    };
    const CHROME = [0.85, 0.85, 0.85];
    const spot = new Vector3();
    const list = () => {
      const out = [];
      for (const body of world.bodies) {
        if (!body.live || body.sunk) continue;
        if (!body.seen) {
          out.push({ x: body.x, y: body.y, z: body.z, radius: body.radius * (body.shown ?? 1), colour: CHROME, metal: true });
          continue;
        }
        for (const [x, y, z, radius, colour] of body.seen.parts) {
          spot.set(x, y, z).applyQuaternion(body.seen.turn);
          out.push({ x: body.x + spot.x, y: body.y + spot.y, z: body.z + spot.z, radius, colour, metal: false });
        }
      }
      return out;
    };

    const across = (along) => along.sub(0.5).mul(s.ridge.WIDTH).mul(s.ridge.wide);
    return {
      object: group,
      ridge: {
        apron: APRON,
        ebb: EBB,
        coat,
        dress,
        survey: (sheet) => rays.survey({ ...sheet, dent: (along, row) => ring(across(along), row.z) }),
        dent: (along, row) => ring(across(along), row.z),
        light: { direction: new Vector3(0, 0.6, -0.8), colour: new Color(1, 1, 1) },
      },
      frame(tick) {
        rays.follow({ apron: APRON });
        rays.listBalls(list());
        nave.lightUp(tick);
      },
      dispose() {
        for (const thing of made) thing.dispose();
        for (const many of [rain, dust]) many.dispose();
        built -= 1;
        if (built === 0) rose.rest();
      },
    };
  },
};
