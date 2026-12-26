// A wide bay on a summer's day, or on whatever day or night its water is drawn in: the ridge
// is the sea's own surface, the music lifting it into waves that run away between rocks and
// sea stacks towards islands on the horizon.
//
// The scene only sets the bay out. The water, that of the ridge and that of the sea round
// it, and the land are drawn by the line style that is on, in one manner (see
// lib/line-ink.js), so that a cartoon's sea has a cartoon's islands in it.
import { Color, PlaneGeometry, Vector3 } from 'three/webgpu';
import { cameraPosition, clamp, float, length, mix, normalize, positionView, positionWorld, screenUV, smoothstep, texture, vec2, vec3 } from 'three/tsl';
import { dither } from '../lib/backdrop-kit.js';
import { SUN } from '../lib/inkwater.js';
import { LANDS, landGeometry, landMap } from '../lib/lagoon-land.js';
import { calmSky } from '../lib/line-metal.js';
import { airOver, horizonOf, paintedSky } from '../lib/scene-kit.js';

// How far past what it looks at the camera sees, in world units, and how far the sea reaches
// from the middle each way: past the camera's far clip.
const SEEN = 3000;
const REACH = 5000;
// Rows in front of the live row, which its peaks round off into, and the rows at the far
// end that sink into the sea.
const APRON = 8;
const EBB = 26;
const GROUND = 0;
// The ridge's rows are laid out wider the further back they lie: to this far either side at
// the live row, and by this much more for each world unit behind it.
const HALF = 18;
const WIDENS = 0.24;
// The sea fades into the sky towards the horizon, between these shares of the way to the
// camera's far clip, so its far edge is never seen.
const FADE_FROM = 0.5;
const FADE_TO = 0.95;
// The haze over the sea: none nearer than this, in world units from the camera, then
// thickening with distance, to all but this share of what it will ever be in this much further.
const HAZE = { from: 90, reach: 900, left: 1 / Math.E };
const HAZE_BLUR = 5;
// The sky's pale band at the horizon, under no dome (see paintedSky).
const BAND = 0.25;
const BAND_LIFT = 0.08;
const CENTRE = [0, 2.5, -5];
// The part of the sea the map of how far off the land is covers, x and z, and how many
// texels wide it is.
const MAP = { from: [-80, -160], to: [80, 12], across: 384 };
// The walls that keep things in: this far short of the rows' ends, and from in front of the
// ridge to where the stacks begin.
const SHORT = 4;
const NEAR_WALL = 7;
const FAR_WALL = -40;

// The rocks close to, as what is afloat meets them: rounded, as high as they stand.
const ROCKS = LANDS.filter((land) => land.kind === 'rock');
export function rockAt(x, z) {
  let high = GROUND - 1;
  for (const rock of ROCKS) {
    const share = Math.hypot(x - rock.at[0], z - rock.at[1]) / rock.wide;
    if (share < 1) high = Math.max(high, rock.high * Math.sqrt(1 - share * share));
  }
  return high;
}

const halfOf = (z) => HALF + WIDENS * Math.max(-z, 0);
const halfAt = (z) => z.negate().max(0).mul(WIDENS).add(HALF);

export default {
  name: 'lagoon',
  shapes: ['flat'],
  lines: ['celsea', 'woodcut', 'glowtide', 'clearwater', 'packice'],
  flows: ['away'],
  objects: ['ducks', 'balls', 'cubes', 'torus'],
  backdrops: ['cutout', 'bokashi', 'clearnight', 'coldsun', 'stargazer', 'plain', 'dusk', 'daydream', 'summer', 'retrosun', 'smokies', 'gasgiant', 'eclipse', 'aurora', 'nebula', 'cinders', 'moons'],
  rules: {
    gravity: 22,
    liquid: true,
    ground: GROUND,
    land: rockAt,
    rim: (ridge) => ({
      lay: (x, z) => [(x / (ridge.width / 2)) * halfOf(z), z],
      from: (x, z) => [(x / halfOf(z)) * (ridge.width / 2), z],
    }),
    bounds: () => ({ minX: SHORT - HALF, maxX: HALF - SHORT, minZ: FAR_WALL, maxZ: NEAR_WALL }),
  },
  // Seen from over the water, high enough to look into it, with the horizon in the upper
  // part of the picture.
  layout: { sleeve: false, azimuth: 0, tilt: 7.5, framing: 18.5, target: [0, 4.2, -7], reach: SEEN, orbit: { azimuth: [-60, 60], polar: [50, 88] } },
  build: (s) => {
    const { surroundings, world, ripples } = s.more;
    const dome = s.sky?.dome ?? null;
    const place = () => surroundings.place({ centre: CENTRE, level: GROUND, dome });
    place();

    // Under no dome, the scene paints a sky of its own in the palette's colours.
    const skyAt = paintedSky(s, horizonOf(s), { band: BAND, lift: BAND_LIFT });
    const behind = dome ? s.sky.ground : skyAt(vec2(screenUV.x, screenUV.y.oneMinus()));
    const skyAlong = (d, blur = null) => surroundings.skyOr(surroundings.sky(vec3(d.x, d.y.abs(), d.z), blur), calmSky(s, d));

    // The air between: far off, the sea goes over to the sky behind it.
    const depth = positionView.z.negate();
    const thick = airOver(depth, HAZE).mul(0.8).max(smoothstep(s.camera.far.mul(FADE_FROM), s.camera.far.mul(FADE_TO), depth));
    const hazed = (colour) => mix(colour, behind, thick);
    const air = (colour) => {
      const away = positionWorld.sub(cameraPosition);
      return mix(colour, skyAlong(normalize(away), HAZE_BLUR), airOver(length(away), HAZE));
    };

    const sea = new PlaneGeometry(REACH * 2, REACH * 2);
    sea.rotateX(-Math.PI / 2);
    const land = landGeometry(LANDS);
    const map = landMap(LANDS, MAP);
    const offLand = (at) => {
      const from = vec2(...MAP.from);
      const size = vec2(...MAP.to).sub(from);
      const on = at.xz.sub(from).div(size).toVar();
      // Off the map the land is further off by as much again.
      return texture(map, clamp(on, 0, 1)).level(0).r.add(length(on.sub(clamp(on, 0, 1)).mul(size)));
    };

    return {
      ...(!dome && { colour: skyAt(s.uv).add(dither()) }),
      ridge: {
        apron: APRON,
        ebb: EBB,
        lay: (point) => vec3(point.x.div(s.ridge.wide.mul(s.ridge.WIDTH / 2)).mul(halfAt(point.z)), point.y, point.z),
        layAt: (x, z) => [(x / ((s.ridge.wide.value * s.ridge.WIDTH) / 2)) * halfOf(z), z],
        // Rings where things land.
        dent: (along, row) => ripples.node(along.sub(0.5).mul(2).mul(halfAt(row.z)), row.z),
        lagoon: { sea, land, offLand },
        haze: hazed,
        air,
        sky: skyAlong,
        reflect: surroundings.reflect,
        reader: surroundings.reader,
        shade: world.shade,
        light: { direction: new Vector3(...SUN).normalize(), colour: new Color(1.2, 1.2, 1.2) },
      },
      frame: place,
      dispose() {
        surroundings.unplace(dome);
        sea.dispose();
        land.dispose();
        map.dispose();
      },
    };
  },
};
