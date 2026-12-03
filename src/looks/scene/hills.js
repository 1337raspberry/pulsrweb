// Green downs under an open sky, as a model landscape has them: the ridge's sheet is a lawn
// of flock that the music raises into hills, and round it the land rolls away to the
// horizon. The ground is solid, so what is dropped on it bounces and rolls down into the
// hollows, and is thrown out again as they rise.
//
// What a scene takes is listed by slot, as in sea.js.
import { BufferAttribute, BufferGeometry, Color, Mesh, MeshBasicNodeMaterial, Vector3 } from 'three/webgpu';
import { cameraPosition, length, max, mix, mx_fractal_noise_float, mx_noise_float, normalWorld, normalize, positionView, positionWorld, screenUV, smoothstep, vec2, vec3 } from 'three/tsl';
import { dither, signal } from '../lib/backdrop-kit.js';
import { GRASS, KEY, flock, flockColour } from '../lib/flock.js';
import { calmSky } from '../lib/line-metal.js';
import { airOver, horizonOf, paintedSky } from '../lib/scene-kit.js';

// How far past what it looks at the camera sees, in world units, and how far the land
// reaches from its middle: past the camera's far clip from any of the views it is seen from.
const SEEN = 3000;
const REACH = 5000;
// Rows in front of the live row: four that always lie level and two the live row's peaks
// ramp down over. Then the rows at the far end that sink into the lawn.
const APRON = 6;
const EBB = 6;
const GROUND = 0;
// The land fades into the sky towards the horizon, between these shares of the way to the
// camera's far clip, so its far edge is never seen.
const FADE_FROM = 0.55;
const FADE_TO = 0.97;
// The air over the land: clear nearer than `from`, in world units from the camera, then
// paling with distance, to all but `left` of what it will ever be in `reach` further.
const HAZE = { from: 400, reach: 2800, left: 1 / Math.E };
// The air's colour is the sky's along the same line, read this many sizes down the sky's
// smaller copies, so that what is in the sky does not show through the land.
const HAZE_BLUR = 5;
// The sky's pale band at the horizon, for a sky the scene paints itself: how high it
// reaches on the screen, in screens, and how strongly it lifts the background.
const BAND = 0.25;
const BAND_LIFT = 0.08;
// Where the surroundings are captured from, over the middle of the ridge.
const CENTRE = [0, 2.5, -5];
// The walls that keep things in: this far out past the ridge's two ends, on the lawn beside
// it, and in front of and behind where the ridge can reach at its deepest. As the sea's.
const BESIDE = 1.5;
const NEAR_WALL = 8;
const FAR_WALL = -150;
// What lies on the lawn is drawn gently back in among the hills, towards the middle of the
// ridge this share of the way from its near end to its far, where its peaks are fresh and
// tall: this hard, in world units a second squared, easing to nothing within this many
// world units of the place. Without it things roll off the hills, come to rest on the
// level lawn beside or behind them, and lie there.
const PULL_AT = 0.2;
const PULL = 7;
const PULL_EASES = 6;
// Things are dropped over the front of the ridge, among its freshest hills: from this
// share of its depth back from its near end, over this share more.
const DROP = { from: 0.05, depth: 0.15 };

// The lawn: the level ground the ridge stands on and things roll about on, in world x and
// z. The land begins to rise `RISE[0]` beyond it and has all its height `RISE[1]` beyond.
const LAWN = { left: -24, right: 24, near: 16, far: -158 };
const RISE = [26, 190];
// The downs, set out for the scene's own view: each a long rounded hill, `high` at `at`
// (world x, z), falling away over `size` along and across it, turned `turn` radians.
const DOWNS = [
  { at: [-210, -330], size: [170, 80], turn: 0.25, high: 30 },
  { at: [150, -420], size: [190, 90], turn: -0.2, high: 22 },
  { at: [-40, -700], size: [300, 120], turn: 0.05, high: 30 },
  { at: [-520, -560], size: [220, 130], turn: 0.5, high: 60 },
  { at: [480, -700], size: [260, 140], turn: -0.4, high: 62 },
  { at: [-230, 40], size: [90, 150], turn: 0.1, high: 24 },
  { at: [250, 10], size: [100, 160], turn: -0.15, high: 26 },
  { at: [20, 360], size: [260, 110], turn: 0, high: 40 },
];
// Past the downs the land rolls on in long waves: each `[x, z, phase]`, the world x and z
// of one wave's length and where in it the wave starts. `ROLL` is how high they stand,
// from none `ROLL_FROM[0]` beyond the lawn to all of it `ROLL_FROM[1]` beyond.
const WAVES = [[410, 130, 0.4], [-170, 520, 2.1], [260, -330, 4.4], [700, 60, 1.3]];
const ROLL = 16;
const ROLL_FROM = [150, 600];
// The land's mesh: rings round its middle, each further out than the last by this share
// more, so that it is fine near the lawn and coarse at the horizon, and how many points
// are on a ring.
const MIDDLE = [0, -70];
const FIRST_RING = 12;
const RINGS = 150;
const ROUND = 192;
// How a slope is read from the land's heights, in world units: a step this long.
const SLOPE_STEP = 0.5;
// Cloud shadows drifting over the land: how many lie along a world unit, how fast they
// drift, in world units a second each way, how much of the cloud's own picture is shadow
// (between these values of it), and how much of the key light the deepest takes.
const CLOUDS = 0.006;
const DRIFT = [3.2, 1.1];
const CLOUDED = [0.02, 0.4];
const CLOUD_SHADE = 0.55;
// How fast the cloud's own shapes change as it drifts, in its picture's units a second.
const CLOUD_CHANGE = 0.01;
// The wind's gusts: how many lie along a world unit, across the wind and along it, how
// fast they cross the land, in world units a second each way, and how much of a gust is
// left with no treble in the music.
const GUSTS = [0.045, 0.11];
const WIND = [9, 4];
const CALM = 0.25;
// How fast a gust's own shape changes as it crosses, in its picture's units a second.
const GUST_CHANGE = 0.25;
// What mirrors the land shows it in place of the sky from the horizon down, eased in over
// this much of a direction's downward part, in the light of the sky overhead, read this
// many sizes down the sky's smaller copies.
const LAND_BY = 0.05;
const LAND_LIGHT_BLUR = 7;

const ease = (from, to, x) => {
  const t = Math.min(Math.max((x - from) / (to - from), 0), 1);
  return t * t * (3 - 2 * t);
};

// The land's height at the world x, z: level on the lawn, the downs and the rolling waves
// beyond it.
export function landAt(x, z) {
  const beyond = Math.hypot(Math.max(LAWN.left - x, 0, x - LAWN.right), Math.max(LAWN.far - z, 0, z - LAWN.near));
  const rise = ease(RISE[0], RISE[1], beyond);
  if (rise <= 0) return GROUND;
  let high = 0;
  for (const down of DOWNS) {
    const dx = x - down.at[0];
    const dz = z - down.at[1];
    const along = (dx * Math.cos(down.turn) + dz * Math.sin(down.turn)) / down.size[0];
    const across = (dz * Math.cos(down.turn) - dx * Math.sin(down.turn)) / down.size[1];
    high += down.high * Math.exp(-(along * along + across * across));
  }
  let roll = 0;
  for (const [wx, wz, phase] of WAVES) roll += Math.sin(((x * wx + z * wz) / (wx * wx + wz * wz)) * 2 * Math.PI + phase);
  high += ROLL * (roll / WAVES.length * 0.5 + 0.5) * ease(ROLL_FROM[0], ROLL_FROM[1], beyond);
  return GROUND + high * rise;
}

// The land as one mesh, its heights and slopes worked out once.
function landGeometry() {
  const grow = Math.log(REACH / FIRST_RING + 1) / RINGS;
  const points = (RINGS + 1) * (ROUND + 1);
  const position = new Float32Array(points * 3);
  const normal = new Float32Array(points * 3);
  for (let ring = 0; ring <= RINGS; ring++) {
    const radius = FIRST_RING * (Math.exp(ring * grow) - 1);
    for (let step = 0; step <= ROUND; step++) {
      const angle = (step / ROUND) * 2 * Math.PI;
      const x = MIDDLE[0] + Math.cos(angle) * radius;
      const z = MIDDLE[1] + Math.sin(angle) * radius;
      const i = (ring * (ROUND + 1) + step) * 3;
      position.set([x, landAt(x, z), z], i);
      const sx = (landAt(x + SLOPE_STEP, z) - landAt(x - SLOPE_STEP, z)) / (2 * SLOPE_STEP);
      const sz = (landAt(x, z + SLOPE_STEP) - landAt(x, z - SLOPE_STEP)) / (2 * SLOPE_STEP);
      const size = Math.hypot(sx, 1, sz);
      normal.set([-sx / size, 1 / size, -sz / size], i);
    }
  }
  const index = new Uint32Array(RINGS * ROUND * 6);
  let n = 0;
  for (let ring = 0; ring < RINGS; ring++) {
    for (let step = 0; step < ROUND; step++) {
      const a = ring * (ROUND + 1) + step;
      const b = a + ROUND + 1;
      index.set([a, a + 1, b, b, a + 1, b + 1], n);
      n += 6;
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setAttribute('normal', new BufferAttribute(normal, 3));
  geometry.setIndex(new BufferAttribute(index, 1));
  return geometry;
}

export default {
  name: 'hills',
  shapes: ['flat'],
  lines: ['turf'],
  objects: ['balls', 'cubes', 'trees', 'torus', 'tubecube'],
  backdrops: ['summer', 'daydream', 'plain', 'dusk', 'retrosun', 'smokies', 'gasgiant', 'eclipse', 'aurora', 'stargazer', 'nebula', 'glyphfall', 'cinders'],
  rules: {
    gravity: 26,
    liquid: false,
    ground: GROUND,
    bounds: ({ left, right }) => ({ minX: left - BESIDE, maxX: right + BESIDE, minZ: FAR_WALL, maxZ: NEAR_WALL }),
    drop: DROP,
    pull: ({ left, right, near, far }) => ({ x: (left + right) / 2, z: near + (far - near) * PULL_AT, by: PULL, within: PULL_EASES }),
  },
  // Seen from low over the lawn and a little to one side, close enough that the ridge fills
  // about half the picture, with the horizon in the upper part of it and the downs along it.
  layout: { sleeve: false, azimuth: 9.1, tilt: 5, framing: 19.05, target: [-0.4, 4.4, -4.24], reach: SEEN, orbit: { azimuth: [-70, 70], polar: [55, 88] } },
  build: (s) => {
    const { surroundings, world } = s.more;

    // The sky over the land is the backdrop's, a dome, where it has a picture.
    const dome = s.sky?.dome ?? null;
    const place = () => surroundings.place({ centre: CENTRE, level: GROUND, dome });
    place();

    // Under no dome, the scene paints a sky of its own: the palette's background, lifting to
    // a pale band along the horizon.
    const skyAt = paintedSky(s, horizonOf(s), { band: BAND, lift: BAND_LIFT });
    const behind = dome ? s.sky.ground : skyAt(vec2(screenUV.x, screenUV.y.oneMinus()));

    // The sky over the direction `d`, from anywhere, a direction below the horizon taken as
    // far above it: the air's colour that way, and what lights the land.
    const skyOver = (d, blur = null) => surroundings.skyOr(surroundings.sky(vec3(d.x, d.y.abs(), d.z), blur), calmSky(s, d));
    // What is seen along the direction `d`, from anywhere, for whatever mirrors it: the
    // sky, or below the horizon the land, in the light the sky gives it.
    const turf = mix(vec3(...GRASS.thick), vec3(...GRASS.thin), 0.5);
    const skyAlong = (d, blur = null) => mix(skyOver(d, blur), turf.mul(skyOver(vec3(0, 1, 0), LAND_LIGHT_BLUR)), smoothstep(0, LAND_BY, d.y.negate()));

    // The air between: far off, whatever is on the land pales to the sky's colour along the
    // line it is seen by, as any camera sees it.
    const air = (colour) => {
      const away = positionWorld.sub(cameraPosition);
      return mix(colour, skyOver(normalize(away), HAZE_BLUR), airOver(length(away), HAZE));
    };

    // What keeps the key light off a point: things standing over it, and cloud drifting by.
    const cloud = (at) => smoothstep(CLOUDED[0], CLOUDED[1], mx_fractal_noise_float(vec3(at.x.add(s.time.mul(DRIFT[0])).mul(CLOUDS), s.time.mul(CLOUD_CHANGE), at.z.add(s.time.mul(DRIFT[1])).mul(CLOUDS)), 2, 2, 0.5)).mul(CLOUD_SHADE);
    const shade = (at) => max(world.shade(at), cloud(at));
    // The wind: gusts crossing the land in long bands, brushing the flock over as they go,
    // harder the more treble there is.
    const gusty = signal(s.signals, 'treble').mul(1 - CALM).add(CALM);
    const stir = (at) => mx_noise_float(vec3(at.x.sub(s.time.mul(WIND[0])).mul(GUSTS[0]), s.time.mul(GUST_CHANGE), at.z.sub(s.time.mul(WIND[1])).mul(GUSTS[1]))).mul(gusty);

    // The land: flock, as the ridge's sheet is where it lies level, paling with distance and
    // fading into the sky well before the camera's far clip. Its plain twin, drawn while
    // the surroundings are captured, fades into the sky along the line it is seen by, as
    // the sky behind a pixel of the screen means nothing there.
    const distant = smoothstep(s.camera.far.mul(FADE_FROM), s.camera.far.mul(FADE_TO), positionView.z.negate());
    const lit = air(flock({ world: positionWorld, normal: normalWorld, colour: flockColour(GRASS, positionWorld), sky: skyOver, shadow: shade(positionWorld), stir: stir(positionWorld) }));
    const material = new MeshBasicNodeMaterial();
    material.colorNode = mix(lit, behind, distant);
    const plain = new MeshBasicNodeMaterial();
    plain.colorNode = mix(lit, skyOver(normalize(positionWorld.sub(cameraPosition))), distant);
    // The ridge's sheet lies level at the same height on the lawn, and wins there.
    for (const m of [material, plain]) {
      m.polygonOffset = true;
      m.polygonOffsetFactor = 4;
      m.polygonOffsetUnits = 4;
    }
    const geometry = landGeometry();
    const object = new Mesh(geometry, material);
    object.frustumCulled = false;
    const unread = surroundings.reader(object, plain);

    return {
      ...(!dome && { colour: skyAt(s.uv).add(dither()) }),
      object,
      ridge: {
        apron: APRON,
        ebb: EBB,
        haze: air,
        air,
        sky: skyAlong,
        shade,
        stir,
        reflect: surroundings.reflect,
        reader: surroundings.reader,
        // The key light things are lit by, as the flock has it.
        light: { direction: new Vector3(...KEY).normalize(), colour: new Color(1, 1, 1) },
      },
      // Kept where this scene wants it, should another made meanwhile have moved it.
      frame: place,
      dispose() {
        unread();
        surroundings.unplace(dome);
        geometry.dispose();
        material.dispose();
        plain.dispose();
      },
    };
  },
};
