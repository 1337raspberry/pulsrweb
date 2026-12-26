// A sun low over the horizon, behind the ridge, for a scene of polished tiles (see
// scene/vapor.js): the ridge, the balls and the busts throw long soft shadows towards the
// eye, the hollows between the peaks keep their own shade, light comes back up off the
// floor, and the hills mirror one another and what stands on them, all worked out by
// following rays through the ridge as it stands this frame (see ridge-rays.js).
import { MeshBasicNodeMaterial, Vector4 } from 'three/webgpu';
import { Fn, If, Loop, cameraPosition, clamp, dFdx, dFdy, dot, float, int, length, max, min, mix, normalWorld, normalize, positionWorld, reflect, smoothstep, uniform, uniformArray, vec2, vec3 } from 'three/tsl';
import { NOWHERE, createRidgeRays, taking } from './ridge-rays.js';
import { checks, polished, tileColours } from './tiles.js';
import { PLACES } from '../object/busts.js';

// The way to the sun, and how far it reaches to either side of its middle, as a slope: the
// shadows are this soft, a unit on.
const SUN = [-0.05, 0.22, -1];
const SUN_WIDE = 0.035;
// How bright the sun is, and how warm; the sky's light on what lies in shade; what comes
// back up off the lit floor; and the least there is.
const SUN_LIGHT = 7.5;
const SUN_WARM = [1.1, 0.96, 0.86];
const SUN_WHITE = 0.35;
const SKY_LIGHT = 0.6;
// The sky is read this many sizes down its smaller copies for its light: its colour that
// way, without what is in it.
const SKY_BLUR = 6;
const OFF_FLOOR = 0.26;
const LEAST = 0.03;
// Strong light is held under this much, softly.
const MOST_LIGHT = 2.6;
// A thing's gloss, head on and at a glance, and how tight and bright the sun's spark is on it.
const GLOSS = [0.05, 0.6];
const SPARK_POWER = 90;
const SPARK = 0.8;
// Chrome's own colour, for the balls as rays meet them.
const CHROME = [0.85, 0.85, 0.85];
// A pixel's rays are taken to part no faster than this for each unit they go, and a ball
// parts them this many times faster.
const MOST_SPREAD = 0.3;
const BALL_PARTS = 8;
// A bust on its plinth as it stands against the sun, all as shares of its size: the
// plinth's half width, and the shoulders and the head, each `[half width, height, half height]`.
const PLINTH = 0.12;
const PLINTH_TOP = 0.5;
const SHOULDERS = [0.17, 0.57, 0.09];
const HEAD = [0.115, 0.82, 0.16];


function createLowSun(shared) {
  const key = normalize(vec3(...SUN));
  const level = Math.hypot(SUN[0], SUN[2]);
  const rises = SUN[1] / level;
  const rays = createRidgeRays(shared.ridge, { sun: { way: [SUN[0] / level, SUN[2] / level], rises, wide: SUN_WIDE } });
  // The busts there are: each its x, its z and its size.
  const posts = uniformArray(PLACES.map(() => new Vector4()), 'vec4');
  const standing = uniform(0, 'int');

  // How much of the sun the busts leave the point `p`.
  const pastPosts = Fn(([p]) => {
    const left = float(1).toVar();
    const way = vec2(SUN[0] / level, SUN[2] / level);
    Loop({ start: int(0), end: standing, type: 'int', condition: '<', name: 'post' }, ({ post }) => {
      const at = posts.element(post);
      const to = at.xy.sub(p.xz).toVar();
      const along = dot(to, way).toVar();
      If(along.greaterThan(0), () => {
        const off = length(to.sub(way.mul(along))).div(at.z).toVar();
        const high = p.y.add(along.mul(rises)).div(at.z).toVar();
        const soft = along.mul(SUN_WIDE).div(at.z).add(0.004).toVar();
        const under = (half, x) => smoothstep(float(half).sub(soft), float(half).add(soft), x).oneMinus();
        const round = ([half, middle, tall]) => under(1, length(vec2(off.div(half), high.sub(middle).div(tall))));
        const plinth = under(PLINTH, off).mul(under(PLINTH_TOP, high));
        left.mulAssign(max(plinth, max(round(SHOULDERS), round(HEAD))).oneMinus());
      });
    });
    return left;
  });

  // How much of the sun reaches the point `p`, 0 to 1.
  const sunOn = Fn(([p]) => {
    return rays.sunPast(p).mul(rays.pastBalls(p, key, float(SUN_WIDE))).mul(pastPosts(p));
  });

  const held = (light) => light.div(light.div(MOST_LIGHT).add(1)).mul(1 + 1 / MOST_LIGHT);
  // The sun's light under `sky(d, blur)`, as bright as `sun` (from `daylight` in flock.js)
  // and of the colour of the sky about it; and what the whole of the sky a surface facing
  // `n` looks at throws on it.
  const sunOf = (sky, sun) => {
    const about = sky(key, SKY_BLUR);
    const pure = about.div(max(about.r, max(about.g, about.b)).max(1e-3));
    return max(sun.r, max(sun.g, sun.b)).mul(mix(pure, vec3(1), SUN_WHITE)).mul(vec3(...SUN_WARM));
  };
  const skyOn = (sky, n) => sky(normalize(vec3(n.x, n.y.max(0).add(0.25), n.z)), SKY_BLUR);

  // The light on a point `world` facing `n`, lit by the sun as `warm` and by the sky as `above`.
  const litBy = Fn(([n, world, above, warm]) => {
    const open = rays.openAt(world).mul(rays.underBalls(world, n)).toVar();
    const faces = max(dot(n, key), 0).toVar();
    const straight = vec3(0).toVar();
    If(faces.greaterThan(0), () => { straight.assign(warm.mul(faces).mul(sunOn(world.add(n.mul(0.06)))).mul(SUN_LIGHT)); });
    const up = n.y.mul(0.5).add(0.5).toVar();
    const light = straight.add(above.mul(SKY_LIGHT).mul(mix(0.5, 1, up)).mul(open)).add(warm.mul(OFF_FLOOR).mul(up.oneMinus()).mul(open)).add(LEAST);
    return held(light);
  });
  const lit = (sky) => ({ n, world, sun }) => litBy(n, world, skyOn(sky, n), sunOf(sky, sun));
  // What `polished` in tiles.js is told of the light, under the scene's `sky(d, blur)`.
  // `plain`, for the pictures taken for mirrors and for what is seen through glass, leaves
  // out the shade.
  const daytime = (sky, plain = false) => ({ key, lit: plain ? ({ n, sun }) => plainly(n, skyOn(sky, n), sunOf(sky, sun)) : lit(sky) });
  const plainly = (n, above, warm) => {
    const light = warm.mul(max(dot(n, key), 0)).mul(SUN_LIGHT).add(above.mul(SKY_LIGHT)).add(LEAST);
    return held(light);
  };

  // Makes `(d, from, needed)`, what is seen from the point `from` along `d`: a hill, a ball,
  // or `beyond(d, from, spread)`, the floor and the sky, for rays that part by `spread`;
  // `sky(d, blur)` is the sky's own light. A hill shows the sky in its polish, and a ball
  // the hills and all the rest.
  // `needed` is how much of it will be used, 0 to 1: with none, nothing is followed.
  const seenBy = (beyond, sky) => Fn(([d, from, needed]) => {
    const { pale, dark } = tileColours(shared);
    const o = vec3(from).toVar();
    const way = vec3(d).toVar();
    // How far this pixel's rays part for each unit they go, taken before any branch.
    const spread = max(length(dFdx(d)), length(dFdy(d))).min(MOST_SPREAD).toVar();
    const left = vec3(1).toVar();
    const colour = vec3(0).toVar();
    const met = needed.lessThan(1e-3).select(1, 0).toVar();
    // Off a ball once, and then to whatever is there.
    Loop({ start: int(0), end: int(2), type: 'int', condition: '<', name: 'leg' }, ({ leg }) => {
      If(met.lessThan(0.5), () => {
        const ball = rays.meetBalls(o, way).toVar();
        const ridge = rays.march(o, way, min(ball.x, 400)).toVar();
        If(ridge.lessThan(NOWHERE), () => {
          const p = o.add(way.mul(ridge)).toVar();
          const s = rays.surfaceAt(p).toVar();
          const n = normalize(vec3(s.y.negate(), 1, s.z.negate())).toVar();
          const risen = smoothstep(0.06, 0.55, s.w);
          const t = clamp(s.w.div(0.6), 0, 1).mul(2);
          const tint = mix(mix(shared.stops[0], shared.stops[1], clamp(t, 0, 1)), shared.stops[2], clamp(t.sub(1), 0, 1));
          const tile = mix(mix(dark, tint.mul(0.4), risen), mix(pale, tint, risen.mul(0.7)), checks(p, ridge.mul(spread)));
          colour.assign(left.mul(polished({ colour: tile, world: p, normal: n, eye: way.negate(), show: ({ bounce }) => sky(bounce), sky, ...daytime(sky) })));
          met.assign(1);
        }).ElseIf(ball.x.lessThan(NOWHERE).and(leg.lessThan(1)), () => {
          const p = o.add(way.mul(ball.x)).toVar();
          const n = normalize(p.sub(rays.places.element(int(ball.y)).xyz)).toVar();
          spread.mulAssign(BALL_PARTS);
          left.mulAssign(vec3(...CHROME));
          way.assign(normalize(reflect(way, n)));
          o.assign(p.add(n.mul(0.02)));
        }).Else(() => {
          If(way.y.lessThan(0), () => { colour.assign(left.mul(beyond(way, o, spread))); }).Else(() => { colour.assign(left.mul(sky(way))); });
          met.assign(1);
        });
      });
    });
    return colour;
  }).setLayout(taking('seenUnderSun', 'vec3', { d: 'vec3', start: 'vec3', needed: 'float' }));

  // The finish of a thing in the scene (see `shiny` in object-kit.js): chrome, or something
  // matt under a gloss. `look(d, from)` is what the scene shows, `open(d, from)` the same
  // without the hills, for the pictures taken for mirrors, and `air` its haze.
  const coat = ({ look, open, sky, light, air }) => ({ colour, gloss = 0, afar = false }) => {
    const drawn = (shows) => Fn(() => {
      const eye = normalize(cameraPosition.sub(positionWorld)).toVar();
      const n = normalize(normalWorld).toVar();
      const bounce = normalize(reflect(eye.negate(), n)).toVar();
      const glance = float(1).sub(clamp(dot(n, eye), 0, 1)).toVar();
      const { sun } = light();
      const room = afar ? sky(bounce) : shows(bounce, positionWorld.add(n.mul(0.02)));
      const shone = sunOn(positionWorld.add(n.mul(0.1)));
      const spark = sunOf(sky, sun).mul(max(dot(bounce, key), 0).pow(SPARK_POWER)).mul(SPARK).mul(shone);
      const chrome = room.mul(mix(colour, vec3(1), glance.pow(5)));
      const matt = colour.mul(lit(sky)({ n, world: positionWorld, sun })).add(room.mul(mix(GLOSS[0], GLOSS[1], glance.pow(5))));
      const finish = (gloss >= 1 ? chrome : gloss <= 0 ? matt : mix(matt, chrome, gloss)).add(spark);
      return afar ? air(finish) : finish;
    })();
    const material = new MeshBasicNodeMaterial();
    material.colorNode = drawn(look);
    if (afar) return { material, plain: material };
    const plain = new MeshBasicNodeMaterial();
    plain.colorNode = drawn(open);
    return { material, plain };
  };

  // Brings the rays to this frame: the ridge as it is set out, the balls in the `world`, and
  // the first so many `busts` that stand in it.
  function follow({ apron, world, busts }) {
    rays.follow({ apron });
    rays.listBalls(world.bodies.filter((b) => b.live && !b.sunk).map((b) => ({ x: b.x, y: b.y, z: b.z, radius: b.radius * (b.shown ?? 1), colour: CHROME, metal: true })));
    standing.value = Math.min(busts, PLACES.length);
    for (let i = 0; i < standing.value; i++) posts.array[i].set(PLACES[i].at[0], PLACES[i].at[2], PLACES[i].size, 0);
  }

  return { rays, daytime, seenBy, coat, follow };
}

// Kept for as long as the page is open, as things in a scene outlive a change of look.
let sun = null;
export const lowSunOf = (s) => {
  sun ??= createLowSun(s);
  return sun;
};
