// Sea water, as a beach's sea and the `surf` line's sheet are made of: a surface that
// mirrors the sky at a glance and is seen into head on, where it shows the bed through
// shallow water and its own blue-green through deep; lighter and greener where it stands up
// in a wave, as the light comes through it; and white where foam lies on it.
import { Color } from 'three/webgpu';
import { cameraPosition, cos, dot, exp, float, length, max, mix, normalize, pow, reflect, select, smoothstep, vec2, vec3 } from 'three/tsl';
import { KEY, daylight } from './flock.js';
import { calmSky } from './line-metal.js';
import { mx_noise_float } from './noise.js';

const rgb = (hex) => {
  const c = new Color(hex);
  return [c.r, c.g, c.b];
};

// The water's own colour, seen into where it is deep, and where it stands up in a wave.
const DEEP = rgb('#0a4d5c');
const RAISED = rgb('#299e94');
// How far water that stands up goes over to that colour, and the height, in world units, at
// which it has gone all the way.
const RAISED_MOST = 0.6;
const RAISED_FULL = 3;
// How far the colour of a row dyes the water that stands up in it.
const DYED = 0.35;
// How quickly water takes each of red, green and blue out of what is seen through it, to a
// world unit of depth.
const ABSORBED = [1.49, 0.31, 0.2];
// How much of the sky the water mirrors seen straight down, and how much more at a glance.
// A sea is never a flat mirror: at a glancing angle its small waves face the eye.
const MIRROR_LEAST = 0.02;
const MIRROR_MOST = 0.5;
// A mirrored ray is never taken to leave lower than this, as the upward part of its direction.
const BOUNCE_LEAST = 0.06;
// How much of the key light and of the sky's own light the water's colour is lit by, and
// the least light there is.
const KEY_LIT = 0.75;
const SKY_LIT = 0.5;
const LEAST = 0.035;
// The small ripples no wave holds, each a direction (x, z), how many radians it turns to a
// world unit and to a second, and how far it leans the surface.
const RIPPLES = [
  [0.8, 0.6, 2.9, 2.2, 0.035],
  [-0.5, 0.86, 4.7, -3.1, 0.03],
  [0.26, -0.96, 7.9, 4.3, 0.022],
  [-0.92, -0.38, 12.3, 5.6, 0.016],
];
// The ripples fade with distance before they turn to glitter: to half at this many world units.
const RIPPLES_FADE = 83;
// Water thinner than the first of these, in world units, is not seen at all, and at the
// second it is seen whole.
const FILM = [0.002, 0.03];
// Foam: how white it is, and the sizes of its patches, as how many lie along a world unit.
const FOAM = 0.95;
const FOAM_PATCHES = [2.6, 9];

// How far the small ripples lean the water at the world point `world`, along x and along
// z, seen from `away` world units off.
const ripplesAt = (c, world, away) => {
  let lean = vec2(0);
  for (const [dx, dz, tight, fast, high] of RIPPLES) {
    const phase = world.x.mul(dx).add(world.z.mul(dz)).mul(tight).add(c.time.mul(fast));
    lean = lean.add(vec2(dx, dz).mul(cos(phase).mul(high)));
  }
  return lean.div(away.div(RIPPLES_FADE).add(1));
};

// Sea water at the world point `world` of a surface whose normal is `normal` (which need
// not be of length 1), as the camera that is drawing sees it. `c` is the context of
// whatever draws it, for the time. For the fragment stage.
// - `depth` is the water's depth there, in world units, and `stood` how far the surface
//   stands over the sea round it, as a wave does.
// - `bottom`, if given, is the colour of the bed under it.
// - `foam`, if given, is how much foam lies there, 0 to 1.
// - `tint`, if given, is a colour that dyes the water where it stands up.
// - `sky(d, blur)`, if there is one, is the scene's sky along a direction, which it mirrors
//   and is lit by; with none it mirrors a calm sky in the palette's colours.
// - `rippled`, if true, says that the normal has the small ripples in it already, so none
//   are laid over it.
// - `froth`, if given, is how much of the point foam covers, 0 to 1, in patches of the
//   caller's own, besides what `foam` lays there.
// Gives back its `colour`, and `opacity`: how much of it is seen, which is less than all of
// it only where it is a film over the bed.
export function seawater(c, { world, normal, depth, stood = float(0), bottom = null, foam = null, tint = null, sky = null, rippled = false, froth = null }) {
  const toEye = cameraPosition.sub(world);
  const eye = normalize(toEye);
  const through = depth.add(stood);
  const up = normalize(normal);
  const level = select(up.y.lessThan(0), up.negate(), up);
  let n = level;
  if (!rippled) {
    const fine = ripplesAt(c, world, length(toEye)).mul(smoothstep(0.02, 0.3, through));
    n = normalize(level.sub(vec3(fine.x, 0, fine.y)));
  }

  // What it mirrors.
  const facing = max(dot(n, eye), 0);
  const mirrored = pow(facing.oneMinus(), 5).mul(MIRROR_MOST).add(MIRROR_LEAST);
  const bounce = reflect(eye.negate(), n);
  const leaving = normalize(vec3(bounce.x, max(bounce.y, BOUNCE_LEAST), bounce.z));
  const seen = sky ? sky(leaving) : calmSky(c, leaving);

  // What is seen into it: its own colour, in the light the sky gives, and the bed through it.
  const { above, sun } = daylight(sky);
  const light = sun.mul(KEY_LIT).add(above.mul(SKY_LIT)).add(LEAST);
  const raised = smoothstep(0, RAISED_FULL, stood).mul(RAISED_MOST);
  const lifted = tint ? mix(vec3(...RAISED), tint, DYED) : vec3(...RAISED);
  const own = mix(vec3(...DEEP), lifted, raised).mul(light);
  const body = bottom ? mix(own, bottom, exp(vec3(...ABSORBED).mul(through.negate()))) : own;
  const water = mix(body, seen, mirrored);
  const film = smoothstep(...FILM, through);
  if (!foam) return { colour: water, opacity: film };

  // Foam lies in patches, which close up as more of it gathers.
  const [broad, small] = FOAM_PATCHES;
  const patches = mx_noise_float(vec2(world.x, world.z).mul(broad).add(vec2(c.time.mul(0.15), 0))).mul(0.5)
    .add(mx_noise_float(vec2(world.x, world.z).mul(small)).mul(0.25)).add(0.5);
  const lying = smoothstep(patches.mul(0.8), patches.mul(0.8).add(0.3), foam.mul(1.15));
  const cover = froth ? max(lying, froth) : lying;
  const white = sun.mul(max(dot(n, normalize(vec3(...KEY))), 0).mul(0.6).add(0.4)).add(above.mul(SKY_LIT)).mul(FOAM);
  return { colour: mix(water, white, cover), opacity: max(film, cover.mul(smoothstep(0, FILM[0] * 2, through))) };
}
