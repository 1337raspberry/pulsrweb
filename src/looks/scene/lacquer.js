// A sea of black lacquer at dusk with the ridge's own lines laid on it as raised metal: every
// few rows a line stands on the sheet, the newest still glowing from the sound that made it
// and cooling as it is carried off. Everything mirrors everything, the peaks one another, the
// lines and the balls, and the balls the peaks; the peaks throw the low sun's shadow across
// the valleys. It is all worked out by following rays through the ridge as it stands this
// frame (see lib/ridge-rays.js), so nothing in it trails the sound.
import { BackSide, Color, Group, Mesh, MeshBasicNodeMaterial, PlaneGeometry, SphereGeometry, Vector3 } from 'three/webgpu';
import { Break, Fn, If, Loop, abs, clamp, dot, exp, float, floor, fract, fwidth, int, length, max, min, mix, normalWorld, normalize, positionWorld, reflect, select, smoothstep, sqrt, uniform, vec2, vec3 } from 'three/tsl';
import { dither, follow } from '../lib/backdrop-kit.js';
import { onFilm } from '../lib/hall.js';
import { landRules } from '../lib/land-kit.js';
import { mx_noise_float } from '../lib/noise.js';
import { NOWHERE, createRidgeRays, taking } from '../lib/ridge-rays.js';

const GROUND = 0;
// Rows of level sheet in front of the live row, and rows at the far end that sink to level.
const APRON = 6;
const EBB = 8;
// How many times a ray goes on after it leaves what the eye sees: 1 shows the first thing
// mirrored, 2 what is mirrored in that as well.
export const BOUNCES = 2;
// How far the floor reaches, how far the camera sees, and how quickly the air hides things,
// as a share lost to each world unit.
const REACH = 1500;
// A ray whose share of the picture is less than this is taken to end in the sky.
const FAINT = 0.004;
const SEEN = 3000;
const HAZE = 0.0014;

// Every so many rows carry a line. Half a line's width, in world units, along the surface;
// and how far a line's side leans, as a slope: it is a bead, round across.
const EVERY = 4;
const LINE = 0.085;
const BEAD = 0.75;
// A ray off the sheet starts this far over it, in world units, so as to clear the sheet
// round about, which the rays know a little less finely than it is drawn.
const CLEAR = 0.06;
// A line comes up on the sheet as it is carried this far off the live row's own, in world
// units, so that the two are never seen as one line drawn twice.
const LEAVES = [0.12, 0.5];
// How far either side of a point its slope along z is taken over, in world units.
const STEEP = 0.09;
// A line narrower than this many pixels is drawn flat, as its roundness would only glitter.
const ROUND_FROM = [5, 11];

// The way to the sun; how far it reaches either side of its middle, as a slope, which is how
// soft its shadows are; and how bright it is.
const SUN = new Vector3(-0.34, 0.115, -0.94).normalize();
const SUN_WIDE = 0.03;

const SUN_LIGHT = 4.2;
// The sun's own disc: the cosine of the angle it reaches from its middle, and how bright.
const DISC = 0.99978;
const DISC_LIGHT = 12;
// The sky's light on what is not turned to the sun, and how much of it is left in a hollow.
const SKY_LIGHT = 0.5;
// How much of the metal's light it scatters rather than mirrors: a satin finish.
const SATIN = 0.55;
// The lacquer's own colour, before the palette's lowest is mixed into it by this much; and
// what it is on a light palette.
const BLACK = [0.0035, 0.0035, 0.005];
const BLACK_TINTED = 0.012;
const WHITE = [0.62, 0.6, 0.57];
// What lacquer and gloss mirror head on.
const GLOSS = 0.055;
// How bright the bank of light behind the eye is.
const BANK = 1.05;
// The newest line's glow, at its loudest, and how far it is carried before it has cooled to
// about a third, in world units. Quiet parts, under the first of these heights, never glow.
const GLOW = 5.5;
const COOLS = 5;
const GLOWS_FROM = [0.12, 0.75];

// How much of the usual dither is laid on, as more of it shows as grain in the black.
const DITHER = 0.3;

// The rays are kept for as long as the page is open: what is in the scene outlives a look.
let rays = null;

export default {
  name: 'lacquer',
  shapes: ['flat'],
  lines: ['lacquer'],
  objects: ['orbs', 'torus', 'tubecube'],
  flows: ['away'],
  rules: landRules(GROUND),
  // From low over the lacquer in front, a little to one side, the horizon in the upper third.
  layout: { sleeve: false, azimuth: 9, tilt: 9, framing: 17, target: [0.4, 2.9, -5], reach: SEEN, orbit: { azimuth: [-65, 65], polar: [55, 88] } },
  build: (s) => {
    const flat = Math.hypot(SUN.x, SUN.z);
    rays ??= createRidgeRays(s.ridge, { fine: true, sun: { way: [SUN.x / flat, SUN.z / flat], rises: SUN.y / flat, wide: SUN_WIDE } });
    const { world } = s.more;
    const { stops, background, light: day, time } = s;
    const eye = s.camera.position;
    const { u } = s.ridge;
    const key = vec3(SUN.x, SUN.y, SUN.z);
    // How loud it is, followed, which the sun and the air about it swell with.
    const loud = uniform(0.4);
    rays.follow({ apron: APRON });

    // ---- the sky -----------------------------------------------------------------------

    const pure = (c) => c.div(max(c.r, max(c.g, c.b)).max(1e-3));
    const warm = mix(pure(mix(stops[1], stops[2], 0.6)), vec3(1, 0.7, 0.42), 0.2);
    const sunlight = mix(warm, vec3(1, 0.8, 0.55), 0.3);
    // The sky along `d`: dark overhead in the palette's lowest colour, warm along the
    // horizon, warmest about the sun, with long thin cloud lit from under.
    const sky = Fn(([d]) => {
      const up = max(d.y, 0).toVar();
      const about = max(dot(d, key), 0).toVar();
      // Away from the sun the horizon is as cool as the sky over it.
      const sunward = smoothstep(-0.35, 0.95, dot(normalize(d.xz.add(vec2(1e-4, 0))), normalize(key.xz)));
      const cool = mix(stops[0], stops[2], 0.12).mul(0.2);
      const low = mix(mix(cool, warm.mul(0.4), sunward), mix(background, mix(stops[0], warm, sunward), 0.3), day);
      const middle = mix(mix(stops[0], stops[2], 0.35).mul(0.2), mix(background, stops[1], 0.22), day);
      const high = mix(mix(background, stops[0], 0.42).mul(0.2), mix(background, stops[0], 0.4), day);
      const air = mix(mix(low, middle, exp(up.mul(-11)).oneMinus()), high, smoothstep(0.08, 0.5, up)).toVar();
      const spread = d.xz.div(up.add(0.09)).toVar();
      const cloud = mx_noise_float(vec3(spread.x.mul(0.55).add(time.mul(0.012)), spread.y.mul(1.5), 0.5))
        .add(mx_noise_float(vec3(spread.x.mul(1.3).sub(time.mul(0.01)), spread.y.mul(4), 7.5)).mul(0.5));
      const lit = smoothstep(0.12, 0.8, cloud).mul(smoothstep(0.02, 0.12, up)).mul(smoothstep(0.35, 0.75, up).oneMinus());
      air.addAssign(warm.mul(lit).mul(about.pow(6).mul(0.7).add(0.05)));
      const glow = about.pow(10).mul(0.22).add(about.pow(90).mul(0.7)).add(about.pow(1100).mul(5));
      // The last of the light behind the eye, a wide soft bank of it over the horizon there:
      // it is what the fronts of the peaks have to mirror.
      const bank = smoothstep(0, 0.9, d.z).mul(smoothstep(0.0, 0.3, up)).mul(smoothstep(0.35, 0.95, up).oneMinus());
      air.addAssign(mix(pure(mix(stops[0], stops[2], 0.45)), vec3(1), 0.15).mul(bank).mul(mix(BANK, BANK * 0.3, day)).mul(loud.mul(0.6).add(0.7)));
      return air.add(sunlight.mul(glow).mul(loud.mul(0.8).add(0.6)));
    }).setLayout(taking('duskAlong', 'vec3', { d: 'vec3' }));
    // The light the sky throws on a surface that faces `n`.
    const skyOn = (n) => mix(warm.mul(0.3), mix(stops[0], vec3(1), 0.2).mul(0.3), n.y.mul(0.5).add(0.5)).mul(mix(1, 2.4, day));

    // ---- the lacquer and its lines -----------------------------------------------------

    const span = float(EVERY).mul(u.spacing);
    // How much of a pixel at `p` a line covers, and where across the line it is, -1 to 1.
    // `steep` is the surface's slope along z, `wide` how much of z the pixel covers. A pixel
    // takes its own share of every line it covers, so far off the lines run together into
    // their average instead of breaking up.
    const lineAt = Fn(([p, steep, wide]) => {
      const half = float(LINE).div(sqrt(steep.mul(steep).add(1))).toVar();
      const covered = (from) => {
        const reach = wide.mul(0.5).add(1e-4);
        return clamp(min(from.add(reach), half).sub(max(from.sub(reach), half.negate())).div(reach.mul(2)), 0, 1);
      };
      // The rows are numbered as they are cut, and keep their number as they are carried off.
      const row = s.ridge.cuts.sub(1).add(s.ridge.phase).add(p.z.div(u.spacing)).div(EVERY).toVar();
      const off = fract(row.add(0.5)).sub(0.5).mul(span).toVar();
      const duty = half.mul(2).div(span);
      const one = mix(covered(off), duty, smoothstep(0.35, 1, wide.div(span)));
      const past = one.mul(smoothstep(LEAVES[0], LEAVES[1], p.z.negate()));
      // The live row always has its line.
      const live = covered(p.z);
      const ends = smoothstep(rays.half.sub(wide), rays.half.add(wide), abs(p.x)).oneMinus();
      const kept = smoothstep(rays.far, rays.far.add(span.mul(4)), p.z);
      return vec2(max(past, live).mul(ends).mul(kept), clamp(select(live.greaterThan(past), p.z, off).div(half), -1, 1));
    }).setLayout(taking('lineOnLacquer', 'vec2', { p: 'vec3', steep: 'float', wide: 'float' }));

    // The ridge's slope along z just at `p`, closer than the tables' own slopes have it, for
    // a line's width on a steep front.
    const steepAt = (p) => rays.heightAt(p.add(vec3(0, 0, STEEP))).sub(rays.heightAt(p.sub(vec3(0, 0, STEEP)))).div(STEEP * 2);
    // How much of the sun reaches `p`.
    const sunOn = Fn(([p]) => rays.sunPast(p).mul(rays.pastBalls(p, key, float(SUN_WIDE)))).setLayout(taking('sunOnLacquer', 'float', { p: 'vec3' }));
    const lacquer = mix(mix(vec3(...BLACK), stops[0], BLACK_TINTED), vec3(...WHITE), day);
    const metalOf = (level) => mix(pure(mix(stops[1], stops[2], smoothstep(0.02, 0.7, level))), vec3(1), 0.08).mul(0.92);

    // The surface at `p`, facing `n`, its level `level`, `line` of it line: `own`, what it
    // sends of itself, and `mirrors`, what share of what it mirrors.
    const surface = ({ p, n, level, line, way }) => {
      const metal = metalOf(level).toVar();
      const faces = max(dot(n, key), 0).toVar();
      const sunny = float(0).toVar();
      If(faces.greaterThan(0), () => { sunny.assign(sunOn(p.add(n.mul(0.05))).mul(faces)); });
      const open = rays.openAt(p).mul(rays.underBalls(p, n)).toVar();
      const lit = sunlight.mul(sunny).mul(SUN_LIGHT).add(skyOn(n).mul(open).mul(SKY_LIGHT)).toVar();
      const hot = exp(p.z.div(COOLS)).min(1).mul(smoothstep(GLOWS_FROM[0], GLOWS_FROM[1], level)).toVar();
      const glow = mix(pure(stops[2]), pure(stops[1]), hot.mul(hot)).mul(hot).mul(hot).mul(GLOW).mul(mix(1, 0.35, day));
      const own = mix(lacquer.mul(lit), metal.mul(lit).mul(SATIN).add(glow), line);
      const glance = float(1).sub(clamp(dot(n, way.negate()), 0, 1)).pow(5).toVar();
      const mirrors = mix(vec3(mix(GLOSS, 1, glance)), mix(metal, vec3(1), glance).mul(1 - SATIN * 0.6), line);
      return { own, mirrors };
    };
    const hazed = (colour, d, far) => mix(sky(normalize(vec3(d.x, 0.015, d.z))), colour, exp(far.mul(-HAZE)));

    // What is seen from `from` along `way`, for a pixel whose rays part by `parts` for each
    // unit they go. `counts` is how much of it will show, 0 to 1, and a ray that counts for
    // next to nothing is not followed on.
    const look = Fn(([from, way, parts, counts]) => {
      const o = vec3(from).toVar();
      const d = vec3(way).toVar();
      const spread = float(parts).toVar();
      const left = vec3(1).toVar();
      const seen = vec3(0).toVar();
      const gone = float(0).toVar();
      Loop({ start: int(0), end: int(BOUNCES), type: 'int', condition: '<', name: 'bounce' }, () => {
        const ball = rays.meetBalls(o, d).toVar();
        const level = select(d.y.lessThan(-1e-4), o.y.sub(GROUND).max(0).div(d.y.negate().max(1e-4)), float(NOWHERE)).toVar();
        const ridge = rays.march(o, d, min(ball.x, level.add(0.2))).toVar();
        const near = min(min(ball.x, level), ridge).toVar();
        If(near.greaterThanEqual(NOWHERE * 0.5), () => {
          seen.addAssign(left.mul(sky(d)));
          left.assign(vec3(0));
          Break();
        });
        const p = o.add(d.mul(near)).toVar();
        gone.addAssign(near);
        const n = vec3(0, 1, 0).toVar();
        const own = vec3(0).toVar();
        const mirrors = vec3(0).toVar();
        If(ball.x.lessThanEqual(near), () => {
          const paint = rays.paints.element(int(ball.y)).toVar();
          n.assign(normalize(p.sub(rays.places.element(int(ball.y)).xyz)));
          const edge = float(1).sub(clamp(dot(n, d.negate()), 0, 1)).pow(5).toVar();
          mirrors.assign(mix(mix(vec3(GLOSS), paint.rgb, paint.w), vec3(1), edge));
          own.assign(paint.rgb.mul(paint.w.oneMinus()).mul(sunlight.mul(max(dot(n, key), 0)).mul(SUN_LIGHT).add(skyOn(n).mul(SKY_LIGHT))));
          spread.mulAssign(6);
        }).Else(() => {
          const at = rays.surfaceAt(p).toVar();
          n.assign(normalize(vec3(at.y.negate(), 1, at.z.negate())));
          // Seen at a slant a pixel covers more of the surface.
          const wide = gone.mul(spread).div(max(dot(n, d.negate()), 0.12)).toVar();
          const found = surface({ p, n, level: at.w, line: lineAt(p, steepAt(p), wide).x, way: d });
          own.assign(hazed(found.own, d, gone));
          mirrors.assign(found.mirrors.mul(exp(gone.mul(-HAZE))));
        });
        seen.addAssign(left.mul(own));
        left.mulAssign(mirrors);
        d.assign(normalize(reflect(d, n)));
        o.assign(p.add(n.mul(0.02)));
        If(max(left.x, max(left.y, left.z)).mul(counts).lessThan(FAINT), () => { Break(); });
      });
      // What the last thing met mirrors in its turn is taken to be sky.
      seen.addAssign(left.mul(sky(vec3(d.x, abs(d.y), d.z))));
      return seen;
    }).setLayout(taking('seenInLacquer', 'vec3', { start: 'vec3', way: 'vec3', parts: 'float', counts: 'float' }));

    const most = (c) => max(c.x, max(c.y, c.z));
    const partsOf = (d) => clamp(length(fwidth(d)).mul(0.6), 0.0005, 0.25);
    const finished = (colour) => onFilm(colour).add(dither().mul(DITHER));

    // The sheet, or the floor about it, as the eye sees it.
    const seenAt = ({ p, normal, level, steep }) => {
      const way = normalize(p.sub(eye)).toVar();
      const far = length(p.sub(eye)).toVar();
      const wide = fwidth(p.z).max(1e-4).toVar();
      const found = lineAt(p, steep, wide).toVar();
      const across = float(LINE).div(sqrt(steep.mul(steep).add(1))).mul(2).div(wide);
      const round = found.y.mul(BEAD).mul(found.x).mul(smoothstep(ROUND_FROM[0], ROUND_FROM[1], across));
      const leaning = normalize(normalize(normal).add(vec3(0, 0, round))).toVar();
      // A slope turned from the eye is seen edge on, never from behind.
      const n = normalize(leaning.sub(way.mul(max(dot(leaning, way).add(0.02), 0)))).toVar();
      const bounce = normalize(reflect(way, n)).toVar();
      const { own, mirrors } = surface({ p, n, level, line: found.x, way });
      return finished(hazed(own.add(look(p.add(normalize(normal).mul(CLEAR)), bounce, partsOf(bounce), most(mirrors)).mul(mirrors)), way, far));
    };

    // ---- what is drawn -----------------------------------------------------------------

    const group = new Group();
    const made = [];
    const put = (geometry, material, colour) => {
      material.colorNode = colour;
      const mesh = new Mesh(geometry, material);
      mesh.frustumCulled = false;
      group.add(mesh);
      made.push(geometry, material);
      return mesh;
    };
    // The ridge's sheet lies level at the floor's height where it is calm, and wins there.
    put(
      new PlaneGeometry(REACH * 2, REACH * 2).rotateX(-Math.PI / 2).translate(0, GROUND, 0),
      new MeshBasicNodeMaterial({ polygonOffset: true, polygonOffsetFactor: 4, polygonOffsetUnits: 4 }),
      Fn(() => seenAt({ p: positionWorld, normal: vec3(0, 1, 0), level: float(0), steep: float(0) }))(),
    );
    put(
      new SphereGeometry(REACH * 0.98, 48, 24),
      new MeshBasicNodeMaterial({ side: BackSide }),
      Fn(() => {
        const d = normalize(positionWorld.sub(eye)).toVar();
        const edge = fwidth(dot(d, key)).max(1e-5);
        return finished(sky(d).add(sunlight.mul(smoothstep(float(DISC).sub(edge), float(DISC).add(edge), dot(d, key))).mul(DISC_LIGHT)));
      })(),
    );

    // The finish of the things in it, each of its own `paint`: a colour, with 1 beside it for
    // metal and 0 for gloss.
    const coat = ({ colour = vec3(0.9), gloss = 1, paint = null }) => {
      const material = new MeshBasicNodeMaterial();
      material.colorNode = Fn(() => {
        const p = positionWorld;
        const base = (paint ? paint.rgb : colour).toVar();
        const metal = paint ? paint.w : float(gloss);
        const way = normalize(p.sub(eye)).toVar();
        const n = normalize(normalWorld).toVar();
        const bounce = normalize(reflect(way, n)).toVar();
        const faces = max(dot(n, key), 0).toVar();
        const sunny = float(0).toVar();
        If(faces.greaterThan(0).and(metal.lessThan(1)), () => { sunny.assign(sunOn(p.add(n.mul(0.05))).mul(faces)); });
        const own = base.mul(metal.oneMinus()).mul(sunlight.mul(sunny).mul(SUN_LIGHT).add(skyOn(n).mul(SKY_LIGHT).mul(rays.openAt(p))));
        const mirrors = mix(mix(vec3(GLOSS), base, metal), vec3(1), float(1).add(dot(n, way)).clamp(0, 1).pow(5));
        return finished(hazed(own.add(look(p.add(n.mul(0.02)), bounce, partsOf(bounce), most(mirrors)).mul(mirrors)), way, length(p.sub(eye))));
      })();
      return { material, plain: material };
    };

    return {
      object: group,
      ridge: {
        apron: APRON,
        ebb: EBB,
        coat,
        // The sheet's colour, from what `sheetSkin` hands its finish.
        dress: ({ normal, world: p, height }) => Fn(() => {
          const n = normalize(normal).toVar();
          return seenAt({ p, normal: n, level: height, steep: n.z.div(n.y.max(0.02)) });
        })(),
        survey: rays.survey,
        light: { direction: SUN, colour: new Color(1, 1, 1) },
      },
      frame({ dt, values, shared }) {
        rays.follow({ apron: APRON });
        rays.listBalls(world.bodies.filter((b) => b.live && !b.sunk).map((b) => ({
          x: b.x, y: b.y, z: b.z, radius: b.radius * (b.shown ?? 1), colour: b.paint ?? [0.9, 0.9, 0.9], metal: (b.paint?.[3] ?? 1) > 0.5,
        })));
        loud.value = follow(loud.value, (shared ?? s).signals.energy?.value ?? 0.4, dt, 0.25);
      },
      dispose() {
        for (const thing of made) thing.dispose();
      },
    };
  },
};
