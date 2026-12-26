// An inlet of the sea between shores of basalt columns at sundown: a cliff of them on the
// left, a pavement stepping down into the water on the right, and stacks standing off beyond
// the mouth, each column a modelled thing with its joints, chips and dished top. The ridge
// is the sea coming up the inlet. The columns along the water's edge rise and fall with
// the music, bass nearest and treble furthest, and on each beat light runs out through the
// cracks between them.
//
// There are some ten thousand columns and, at their full detail, a couple of hundred
// million triangles, so they are drawn as meshlets where that can be done (see
// scene/meshlets.js) and as a light version of themselves where it cannot.
import {
  BufferAttribute, BufferGeometry, ClampToEdgeWrapping, Color, DataTexture, DynamicDrawUsage, Group, HalfFloatType, InstancedBufferAttribute, InstancedMesh, LinearFilter, Mesh,
  MeshBasicNodeMaterial, PlaneGeometry, RGBAFormat, Vector3,
} from 'three/webgpu';
import {
  Fn, If, Loop, Break, cameraPosition, clamp, cos, dFdx, dFdy, dot, exp, float, floor, length, max, min, mix, normalWorld,
  normalize, positionView, positionWorld, pow, reflect, sin, smoothstep, texture, uniform, uniformArray, uv, vec2, vec3,
} from 'three/tsl';
import { dither } from '../lib/backdrop-kit.js';
import { LONG, SHAPES, columnPiece } from '../lib/basalt.js';
import { CELL, CREST, CRESTS, MAP_FROM, MAP_SIZE, SUN, crestedAt, placed, settingOut, siteMaps } from '../lib/fionnsway-site.js';
import { mx_fractal_noise_float, mx_noise_float } from '../lib/noise.js';
import { airOver } from '../lib/scene-kit.js';
import { seawater } from '../lib/seawater.js';

// How far past what it looks at the camera sees, in world units, and how far the sea
// reaches from the middle of the inlet: past the camera's far clip.
const SEEN = 3000;
const REACH = 5000;
const SEA = 0;
// Rows in front of the live row, which its peaks round off into, and the rows at the far
// end that sink into the sea.
const APRON = 6;
const EBB = 14;
// The sea fades into the sky towards the horizon, between these shares of the way to the
// camera's far clip, so its far edge is never seen.
const FADE_FROM = 0.55;
const FADE_TO = 0.97;
// The haze: none nearer than this, in world units from the camera, then thickening with
// distance, to all but `left` of what it will ever be in `reach` further.
const HAZE = { from: 30, reach: 210, left: 1 / Math.E };
const HAZE_BLUR = 4;
// Where the surroundings are captured from.
const CENTRE = [0, 2.5, -5];
// How things move here: the pull on them, in world units a second squared, and the walls
// that keep them in, short of the columns to either side.
const GRAVITY = 26;
const BESIDE = 1.2;
const NEAR_WALL = 8;
const FAR_WALL = -70;
// Columns further back than this along the inlet are drawn plainer in the light version.
const PLAINER = -34;
// How many workers share out the cutting of the columns into meshlets, at most.
const WORKERS = 4;
// How much of the page's spare time is left alone when laying the columns out ahead, in
// milliseconds.
const SPARE = 4;

// The stone, dry and unlit: its darkest and lightest, the lichen on what faces up, the
// weed near the water, and the rust that seeps from the joints.
const rgb = (hex) => {
  const c = new Color(hex);
  return [c.r, c.g, c.b];
};
const STONE = { dark: rgb('#3d3e44'), light: rgb('#8b8785') };
const LICHEN = [rgb('#b9b48c'), rgb('#c08a35')];
const WEED = rgb('#2c3019');
const RUST = rgb('#7a4a2c');
// The stone is wet up to this far over the sea, and splashed up to this far.
const WET = [0.9, 3.4];
// How much darker wet stone is, and how strongly it mirrors the sky at a glance.
const WET_DARK = 0.42;
const WET_SHEEN = 0.95;

// The music along the water's edge: how high a column is raised by a full band, how fast
// it rises and falls, in seconds, and into how many bands the inlet's length is divided.
const RAISED = 2.1;
const RISE = 0.035;
const FALL = 0.32;
const BANDS = 32;
// The light in the cracks: how fast a beat's runs up the inlet, in world units a second,
// how long the band of it is and how soon it dies, in seconds.
const RUN = { fast: 62, long: 9, dies: 1.1 };

// How far the crests have run, in seconds.
const rolled = uniform(0);
// The wind's small waves: which way each runs (x, up, z), its length in world units, how
// fast it runs, in radians a second, and how far it leans the water. They run through the
// water's bulk, so a steep face is as rough as a level one.
const CHOP = [
  [0.9, -0.35, 0.25, 3.9, 1.3, 0.085],
  [0.75, 0.5, 0.5, 2.3, 1.9, 0.075],
  [-0.5, 0.6, 0.7, 1.45, 2.4, 0.075],
  [0.3, -0.75, 0.75, 0.88, 3.1, 0.07],
  [-0.85, -0.6, 0.2, 0.55, 3.9, 0.065],
  [0.55, 0.8, -0.45, 0.33, 5.1, 0.06],
  [-0.2, 0.7, 0.8, 0.21, 6.3, 0.05],
];
// A small wave is let go where a pixel covers this much of its turn, in radians (from, to).
const CHOP_LOST = [0.7, 2.2];
// The foam of the crests: the height it starts at and is full at, in world units, and how
// far behind the live row it has all but gone.
const BREAKS = [1.3, 3.8];
const TRAIL = 19;
// How far apart the places are at which a shadow's edge on the water is looked for, in
// world units.
const SHADOW_SPREAD = 0.55;

// What is worked out once and kept for as long as the page is: the columns, their light
// pieces, where each piece goes, the maps, and the clusters once they are asked for.
let kept = null;
// How far the maps have come in, 0 until they are here.
const arrived = uniform(0);
// The bands' levels as the columns follow them, 0 to about 1, and when they last moved.
const levels = new Float32Array(BANDS);
const shown = uniformArray(Array.from(levels), 'float');
let movedAt = null;

const NAMES = ['top', 'shaft'];

function lightPiece(kind, shape, detail) {
  const { position, normal, uv: at, index } = columnPiece(kind, shape, detail);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setAttribute('normal', new BufferAttribute(normal, 3));
  geometry.setAttribute('uv', new BufferAttribute(at, 2));
  geometry.setIndex(new BufferAttribute(new Uint16Array(index), 1));
  return geometry;
}

// The laying out of all that is kept, as far as it has come: begun when there is time to
// spare, once this file is here, and gone on with at once when the scene is first built.
let laying = null;

function keep() {
  laying ??= layOut();
  while (!kept) laying.next();
  if (!kept.map) kept.map = mapOf(kept.all);
  return kept;
}

// Lays the columns out while the page has nothing else to do, a few milliseconds at a time,
// so that the scene's first frame need not wait for it.
function layAhead(time) {
  laying ??= layOut();
  while (!kept && time.timeRemaining() > SPARE) laying.next();
  if (!kept) requestIdleCallback(layAhead);
}

function* layOut() {
  const all = yield* settingOut();
  // The pieces that share a geometry are drawn together: by kind and shape, and by whether
  // they are near, far, or played.
  const sets = new Map();
  const add = (kind, column, down) => {
    const where = column.played !== null && kind === 'top' ? 'played' : column.z < PLAINER ? 'far' : 'near';
    const name = `${kind} ${column.shape} ${where}`;
    if (!sets.has(name)) sets.set(name, { kind, shape: column.shape, where, pieces: [] });
    sets.get(name).pieces.push([column, down]);
  };
  for (const column of all) {
    add('top', column, 0);
    for (let n = 0; n < column.lengths; n++) add('shaft', column, LONG.top + n * LONG.shaft);
  }
  const light = {};
  for (const kind of NAMES) {
    for (let shape = 0; shape < SHAPES; shape++) {
      light[`${kind} ${shape} near`] = lightPiece(kind, shape, 'light');
      light[`${kind} ${shape} far`] = lightPiece(kind, shape, 'far');
      if (shape % 4 === 3) yield;
    }
  }
  for (const set of sets.values()) {
    set.geometry = light[`${set.kind} ${set.shape} ${set.where === 'far' ? 'far' : 'near'}`];
    set.matrices = new Float32Array(set.pieces.length * 16);
    set.pieces.forEach(([column, down], n) => placed(column, down, 0, set.matrices, n * 16));
    yield;
  }
  kept = { all, sets: [...sets.values()], light, map: null, mapped: false, cut: null, report: { columns: all.length, pieces: [...sets.values()].reduce((sum, { pieces }) => sum + pieces.length, 0) } };
}

// The maps of the site as a texture, filled when a worker has worked them out.
function mapOf(all) {
  const map = new DataTexture(new Uint16Array(MAP_SIZE[0] * MAP_SIZE[1] * 4), MAP_SIZE[0], MAP_SIZE[1], RGBAFormat, HalfFloatType);
  map.magFilter = LinearFilter;
  map.minFilter = LinearFilter;
  map.wrapS = ClampToEdgeWrapping;
  map.wrapT = ClampToEdgeWrapping;
  map.needsUpdate = true;
  const hang = (maps) => {
    map.image.data = maps;
    map.needsUpdate = true;
    kept.mapped = true;
  };
  if (typeof Worker === 'undefined') hang(siteMaps(all));
  else {
    const worker = newWorker();
    worker.onmessage = ({ data }) => {
      hang(data.maps);
      worker.terminate();
    };
    worker.onerror = () => {
      worker.terminate();
      hang(siteMaps(all));
    };
    worker.postMessage({ part: 'maps' });
  }
  return map;
}

const newWorker = () => new Worker(new URL('../lib/basalt-worker.js', import.meta.url), { type: 'module' });

if (typeof requestIdleCallback === 'function') requestIdleCallback(layAhead);

// Has every piece cut into meshlets by workers, once, and hands them to `meshlets`: the
// first alone as soon as it is there, which has the shaders compiled in a frame of its own,
// and the rest at one go once all are, because each time more come the pipeline forgets
// what was hidden and draws a frame with nothing left out. `detail` is how finely the
// columns are modelled (see basalt.js).
function cut(meshlets, detail = 1) {
  if (!meshlets?.supported || kept.cut) return;
  const began = performance.now();
  const jobs = NAMES.flatMap((kind) => Array.from({ length: SHAPES }, (_, shape) => ({ kind, shape })));
  const count = Math.max(1, Math.min(WORKERS, (navigator.hardwareConcurrency ?? 2) - 1));
  const workers = [];
  const listed = (made) => made.flatMap(({ kind, shape, made: arrays }) => ['near', 'far'].map((where) => [kept.light[`${kind} ${shape} ${where}`], arrays]));
  const pieces = new Promise((settle, fail) => {
    const made = [];
    let working = 0;
    for (let n = 0; n < count; n++) {
      const worker = newWorker();
      workers.push(worker);
      worker.onerror = fail;
      worker.onmessage = ({ data }) => {
        made.push(data);
        if (made.length === 1) meshlets.ask().then((usable) => { if (usable) meshlets.give(listed([data])); }, fail);
        working += data.took;
        if (made.length === jobs.length) settle({ made, working });
      };
      worker.postMessage({ part: 'pieces', detail, pieces: jobs.filter((_, i) => i % count === n) });
    }
  });
  kept.cut = Promise.all([pieces, meshlets.ask()]).then(([{ made, working }, usable]) => {
    if (!usable) return;
    const cutMs = performance.now() - began;
    meshlets.give(listed(made));
    const triangles = Object.fromEntries(made.map(({ kind, shape, made: arrays }) => [`${kind} ${shape}`, arrays.triangles]));
    Object.assign(kept.report, {
      triangles: kept.sets.reduce((sum, { kind, shape, pieces: all }) => sum + all.length * triangles[`${kind} ${shape}`], 0),
      modelled: Object.values(triangles).reduce((a, b) => a + b, 0),
      bytes: made.reduce((sum, { made: m }) => sum + m.vertexArray.byteLength + m.indexArray.byteLength + m.chunkArray.byteLength, 0),
      cutMs,
      workMs: working,
    });
    meshlets.report = kept.report;
  }).catch(() => {
    // The light version stays; the next scene built tries again.
    kept.cut = null;
  }).finally(() => {
    for (const worker of workers) worker.terminate();
  });
}

// Moves the bands on to the frame `tick`, once for each moment whoever asks: each follows
// the loudest of its share of the live row, quick to rise and slower to fall.
function follow(tick, ridge) {
  if (movedAt === tick.seconds) return;
  movedAt = tick.seconds;
  const { data } = ridge.texture.image;
  for (let n = 0; n < BANDS; n++) {
    const from = Math.floor((n / BANDS) * ridge.points);
    const to = Math.max(from + 1, Math.floor(((n + 1) / BANDS) * ridge.points));
    let loudest = 0;
    for (let i = from; i < to; i++) loudest = Math.max(loudest, data[i]);
    levels[n] += (loudest - levels[n]) * (1 - Math.exp(-tick.dt / (loudest > levels[n] ? RISE : FALL)));
    shown.array[n] = levels[n];
  }
  arrived.value = kept.mapped ? Math.min(1, arrived.value + tick.dt / 0.5) : 0;
}

// The level at `played`, 0 near to 1 far, between the bands either side of it.
const levelAt = (played) => {
  const at = Math.min(Math.max(played * BANDS - 0.5, 0), BANDS - 1);
  const n = Math.floor(at);
  return levels[n] + (levels[Math.min(n + 1, BANDS - 1)] - levels[n]) * (at - n);
};

// How much higher than the music alone would have it the water stands at the world point
// `x`, `z`, as a share of its height, 1 or more: for the ridge as it is drawn, in nodes, and
// as `crestedAt` has it for things that meet it. The two must agree.
const crested = (x, z) => {
  let sum = float(0);
  for (const [across, back, fast, share] of CRESTS) sum = sum.add(sin(x.mul(across).add(z.mul(back)).add(rolled.mul(fast))).mul(share));
  return sum.div(2).add(0.5).mul(CREST).add(1);
};

// `work(at)`, a node made from the node `at`, made once for each `at` it is asked for, so
// that what several parts of a finish want at one point is worked out once in the shader.
const once = (work) => {
  const made = new WeakMap();
  return (at) => {
    if (!made.has(at)) made.set(at, work(at).toVar());
    return made.get(at);
  };
};

export default {
  name: 'fionnsway',
  shapes: ['flat'],
  lines: ['surf'],
  objects: ['ducks', 'balls', 'cubes', 'torus', 'tubecube', 'cones'],
  backdrops: ['plain', 'dusk', 'daydream', 'summer', 'smokies', 'aurora', 'stargazer', 'moons', 'nebula', 'eclipse', 'cinders', 'retrosun', 'gasgiant'],
  rules: {
    gravity: GRAVITY,
    liquid: true,
    ground: SEA,
    rim: ({ width }) => ({ keep: (a, z) => crestedAt((a - 0.5) * width, z, rolled.value) }),
    bounds: ({ left, right }) => ({ minX: left - BESIDE, maxX: right + BESIDE, minZ: FAR_WALL, maxZ: NEAR_WALL }),
  },
  // Seen from low over the water, looking up the inlet and out to sea.
  layout: { sleeve: false, azimuth: 4, tilt: 6, framing: 18, target: [0.8, 4.9, -5], reach: SEEN, orbit: { azimuth: [-32, 32], polar: [68, 89] } },
  build: (s) => {
    const { surroundings, world, meshlets = null } = s.more;
    const { sets, map } = keep();
    cut(meshlets, meshlets?.detail);
    const letGo = meshlets?.hold();

    const dome = s.sky?.dome ?? null;
    const place = () => surroundings.place({ centre: CENTRE, level: SEA, dome });
    place();

    const sunward = vec3(...SUN);
    const dark = s.light.oneMinus();
    // The sun's own colour: the palette's last, warmed, and on a light palette near white.
    const ember = mix(mix(s.stops[2], vec3(1, 0.42, 0.14), 0.45), vec3(1, 0.9, 0.76), s.light.mul(0.75));

    // The scene's own sky, for no dome, along the direction `d`: the palette's background
    // overhead, going down through its colours to a band of light along the horizon, all of
    // it warmest towards the sun.
    const airAlong = (d) => {
      const up = max(d.y, 0);
      const toSun = max(dot(d, sunward), 0);
      const high = s.background.mul(mix(0.6, 1, s.light));
      const middle = mix(mix(s.stops[0], s.stops[1], 0.35).mul(0.24), mix(s.background, s.stops[0], 0.2), s.light);
      const low = mix(mix(s.stops[0].mul(0.3), mix(s.stops[1], ember, toSun.pow(3)).mul(0.72), toSun.pow(1.6)), mix(s.background, ember, 0.3).mul(1.02), s.light);
      const lifted = mix(high, middle, exp(up.mul(-5.5)));
      const banded = mix(lifted, low, exp(up.mul(-17)));
      return banded.add(ember.mul(toSun.pow(34).mul(0.34).add(toSun.pow(110).mul(0.8))).mul(mix(1, 0.4, s.light)));
    };
    const ownSky = (d) => airAlong(d).add(mix(ember, vec3(1, 0.86, 0.62), 0.6).mul(smoothstep(0.99945, 0.9997, dot(d, sunward))).mul(6));
    // Bars of cloud lie over it, lit from under near the sun.
    const cloudedSky = (d) => {
      const flat = d.xz.div(d.y.add(0.09));
      const drift = s.time.mul(0.012);
      const bars = mx_fractal_noise_float(vec3(flat.x.mul(0.55).add(drift), flat.y.mul(1.25), drift.mul(0.4)), 4, 2.1, 0.55);
      const cover = smoothstep(-0.02, 0.5, bars.add(0.05)).mul(smoothstep(0.015, 0.11, d.y)).mul(smoothstep(0.75, 0.3, d.y).mul(0.75).add(0.25));
      const toSun = max(dot(d, sunward), 0);
      const lit = mix(mix(s.background.mul(0.55).add(s.stops[1].mul(0.1)), s.background.mul(0.93), s.light), ember.mul(mix(1.05, 1, s.light)), toSun.pow(3).mul(smoothstep(0.55, 0.05, bars)).mul(0.9));
      return mix(ownSky(d), lit, cover.mul(0.82));
    };
    const skyOver = (d, blur = null) => {
      const level = vec3(d.x, d.y.abs(), d.z);
      return dome ? surroundings.sky(level, blur) : airAlong(level);
    };
    const behind = dome ? s.sky.ground : null;

    // The key light, the light of the sky overhead, and that from low down round about.
    const overhead = dome ? surroundings.sky(vec3(0, 1, 0), 7) : airAlong(vec3(0, 1, 0));
    const brightness = max(overhead.r, max(overhead.g, overhead.b));
    const sun = dome
      ? mix(overhead.div(brightness.max(1e-3)), vec3(1, 0.78, 0.55), 0.7).mul(mix(0.9, 2.4, smoothstep(0.03, 0.4, brightness)))
      : ember.mul(mix(7, 4, s.light));

    // The maps at the world point `xz`: the shadow's top, the columns' tops, how much of
    // the ground round about is column, and how high the coast stands.
    const mapAt = (xz) => texture(map, xz.sub(vec2(...MAP_FROM)).div(CELL).add(0.5).div(vec2(...MAP_SIZE))).level(0);

    // The air between: whatever is far off goes over to the sky's colour low down that way.
    const air = (colour) => {
      const away = positionWorld.sub(cameraPosition);
      const far = length(away);
      const way = away.div(far);
      return mix(colour, skyOver(normalize(vec3(way.x, max(way.y, 0.03), way.z)), HAZE_BLUR), airOver(far, HAZE));
    };

    // The light running in the cracks at the world point `at`: a band of it for each of
    // the last four beats, going out from the near end of the inlet and dying as it goes,
    // and along the water's edge a glow as the music raises the columns there.
    const running = (at, edge) => {
      const out = length(at.xz.sub(vec2(0, 6)));
      let run = float(0);
      for (const since of ['x', 'y', 'z', 'w']) {
        const ago = s.signals.pings[since];
        run = run.add(exp(out.sub(ago.mul(RUN.fast)).div(RUN.long).pow(2).negate()).mul(exp(ago.div(-RUN.dies))));
      }
      const along = clamp(at.z.sub(9).div(-75), 0, 1);
      const level = shown.element(floor(along.mul(BANDS - 1)).toInt());
      return { run: min(run, 1.5), level: level.mul(edge), along };
    };

    // The columns.
    const stone = new MeshBasicNodeMaterial();
    stone.colorNode = Fn(() => {
      const at = positionWorld;
      const n = normalize(normalWorld).toVar();
      const crack = uv().x;
      const eye = normalize(cameraPosition.sub(at)).toVar();

      // What stands about: read a little way out from the face, in the gap it looks into.
      const out = at.xz.add(n.xz.mul(0.34));
      const here = mapAt(out).toVar();
      const wide = mapAt(at.xz.add(n.xz.mul(2.2))).toVar();
      const shadow = mix(1, smoothstep(-0.12, 0.3, at.y.sub(here.x)), arrived);
      // Shut in between columns, and at the foot of higher ones.
      const shut = smoothstep(-0.1, 0.9, here.y.sub(at.y)).mul(arrived);
      const open = mix(1, exp(max(wide.w.sub(at.y), 0).mul(-0.16)), arrived).mul(shut.mul(0.93).oneMinus()).mul(crack.mul(0.75).oneMinus()).toVar();

      // The stone: mottled, paler where it is worn, rust running down from its joints.
      const broad = mx_noise_float(at.mul(0.9)).toVar();
      const mottle = broad.mul(0.5).add(mx_noise_float(at.mul(vec3(5.3, 2.1, 5.3))).mul(0.3)).add(mx_noise_float(at.mul(vec3(4, 19, 4))).mul(0.3)).add(0.5);
      const paint = mix(vec3(...STONE.dark), vec3(...STONE.light), clamp(mottle, 0, 1)).toVar();
      const seep = smoothstep(0.1, 0.6, mx_noise_float(at.mul(vec3(1.7, 0.22, 1.7)).add(31)));
      paint.assign(mix(paint, vec3(...RUST), seep.mul(0.35)));
      const damp = smoothstep(WET[0], WET[1], at.y.add(broad.mul(1.1))).oneMinus().toVar();
      const grown = smoothstep(0.05, 0.4, mx_noise_float(at.mul(2.1).add(7)).add(mottle.sub(0.5).mul(0.6))).mul(smoothstep(0.35, 0.8, n.y).mul(0.75).add(0.12)).mul(damp.oneMinus());
      paint.assign(mix(paint, mix(vec3(...LICHEN[0]), vec3(...LICHEN[1]), smoothstep(-0.1, 0.35, broad)), grown.mul(0.7)));
      const weed = smoothstep(1.5, 0.25, at.y.add(broad.mul(0.6)));
      paint.assign(mix(paint, vec3(...WEED), weed.mul(0.75)));
      paint.mulAssign(mix(1, WET_DARK, damp));
      // Water lies in the hollows of the tops, level, near the sea.
      const pool = smoothstep(0.02, 0.2, mx_noise_float(vec3(at.x.mul(0.9), 3, at.z.mul(0.9)))).mul(smoothstep(0.86, 0.96, n.y)).mul(damp).toVar();
      n.assign(normalize(mix(n, vec3(0, 1, 0), pool)));

      // The light: the sun raking in, the sky from above and from low down, and a little
      // thrown back up off the water.
      const facing = max(dot(n, sunward), 0);
      const fill = mix(airOr(n), overhead, clamp(n.y, 0, 1));
      const light = sun.mul(facing.mul(shadow).add(dot(n, sunward).mul(0.5).add(0.5).pow(3).mul(0.055).mul(open))).add(fill.mul(open).mul(0.95)).add(sun.mul(max(n.y.negate().add(0.35), 0)).mul(exp(at.y.mul(-0.3))).mul(0.06).mul(open));
      const lit = paint.mul(light).toVar();

      // Wet, it mirrors the sky at a glance, and the sun along its edges.
      const bounce = reflect(eye.negate(), n);
      const glance = pow(max(dot(n, eye), 0).oneMinus(), 3).mul(WET_SHEEN).add(0.035).mul(damp.mul(0.9).add(0.1));
      lit.addAssign(skyOver(normalize(vec3(bounce.x, max(bounce.y, 0.04), bounce.z)), 2).mul(glance).mul(open));
      const half = normalize(eye.add(sunward));
      lit.addAssign(sun.mul(pow(max(dot(n, half), 0), mix(14, 70, damp)).mul(facing.min(0.25).mul(4)).mul(shadow).mul(mix(0.03, 0.55, damp))));

      // The light in the cracks.
      const { run, level, along } = running(at, smoothstep(0.98, 0.7, here.z).mul(smoothstep(5, 2.5, at.y)));
      const colour = mix(mix(s.stops[0], s.stops[1], smoothstep(0, 0.5, along)), s.stops[2], smoothstep(0.45, 1, along));
      const inside = max(smoothstep(0.12, 0.7, crack), shut.mul(0.3).mul(smoothstep(4, 0, here.y.sub(at.y))));
      const patchy = smoothstep(-0.25, 0.3, mx_noise_float(at.mul(vec3(0.32, 0.5, 0.32)).add(vec3(0, s.time.mul(0.15), 0))));
      const glow = mix(colour, vec3(1), inside.pow(3).mul(0.12)).mul(inside).mul(run.mul(patchy).mul(3.6).add(level.mul(3.2)));
      lit.addAssign(glow.mul(mix(1, 0.8, s.light)));
      return shoulder(air(lit));
    })();
    // The sky low down on the side a face looks to.
    function airOr(n) {
      return skyOver(normalize(vec3(n.x, 0.22, n.z)), 6);
    }
    // Eases what is over the screen's brightest back under it, keeping its colour.
    function shoulder(colour) {
      const most = max(colour.r, max(colour.g, colour.b));
      return colour.mul(most.lessThan(0.6).select(1, most.sub(0.6).div(0.75).negate().exp().oneMinus().mul(0.62).add(0.6).div(most.max(1e-3))));
    }

    // What the water mirrors along the direction `d` from the pixel's own place: the
    // coast, looked for along the ray over the maps, or the sky.
    const mirrored = (d) => Fn(() => {
      const from = positionWorld;
      const seen = (dome ? skyOver(d) : ownSky(d)).toVar();
      const gone = float(0.7).toVar();
      // How much of the ray has met something. A ray that only grazes the coast meets part of
      // it, by how near it goes for how far it has come, and one met at the very end of the
      // way counts for little, so that the coast in the water has no hard edge.
      const met = float(0).toVar();
      const face = vec3(0).toVar();
      Loop({ start: 0, end: 15, type: 'int', condition: '<' }, ({ i }) => {
        const at = from.add(d.mul(gone));
        const here = mapAt(at.xz);
        const soft = gone.mul(0.16).add(0.3);
        // The further off, the more the coast's broad shape and the less its single columns.
        const high = mix(here.y, here.w, clamp(gone.mul(0.22), 0, 1));
        const part = smoothstep(soft.negate(), soft, high.sub(at.y)).mul(smoothstep(8, 15, float(i)).oneMinus()).mul(met.oneMinus()).toVar();
        If(part.greaterThan(0.004), () => {
          const lit = smoothstep(-0.3, 0.8, at.y.sub(here.x)).mul(arrived);
          const flute = mx_noise_float(vec3(at.x.mul(1.1), at.y.mul(0.12), at.z.mul(1.1))).mul(0.5).add(0.6);
          const stood = vec3(...STONE.dark).mul(flute).mul(sun.mul(lit.mul(0.3)).add(overhead.mul(0.5)));
          const far = length(at.sub(cameraPosition));
          face.addAssign(mix(stood, airOr(d), airOver(far, HAZE)).mul(part));
          met.addAssign(part);
        });
        If(met.greaterThan(0.98), () => { Break(); });
        gone.assign(gone.mul(1.3).add(0.35));
      });
      return seen.mul(met.oneMinus()).add(face);
    })();
    const waterSky = (d, blur = null) => (blur === null ? mirrored(d) : skyOver(d, blur));

    // The wind on the water: the normal `normal` at the world point `world`, leant by the
    // small waves there, each let go where it would be finer than the picture. They bend as
    // they go, so that they never line up into a weave.
    const chop = ({ world: at, normal }) => {
      const up = normalize(normal);
      const pixel = max(length(dFdx(at)), length(dFdy(at)));
      const bend = mx_noise_float(at.mul(0.33).add(vec3(0, s.time.mul(0.1), 0))).mul(5).add(mx_noise_float(at.mul(0.95).add(11)).mul(2.2));
      const other = mx_noise_float(at.mul(0.41).add(vec3(23, s.time.mul(-0.12), 5))).mul(5).add(mx_noise_float(at.mul(1.3).add(47)).mul(1.8));
      // Gusts: rough water here and smoother there.
      const gust = mx_noise_float(vec3(at.x.mul(0.16), s.time.mul(0.12), at.z.mul(0.16))).mul(0.7).add(0.85);
      let lean = vec3(0);
      CHOP.forEach(([x, y, z, long, fast, high], n) => {
        const size = Math.hypot(x, y, z);
        const way = [x / size, y / size, z / size];
        const turn = (Math.PI * 2) / long;
        const phase = dot(at, vec3(...way)).mul(turn).add(s.time.mul(fast)).add((n % 2 ? bend : other).mul(0.8 + n * 0.75));
        // Sharper at the top than in the trough, as water is.
        const wave = cos(phase).mul(sin(phase).mul(0.45).add(1));
        lean = lean.add(vec3(...way).mul(wave.mul(high).mul(smoothstep(...CHOP_LOST, pixel.mul(turn)).oneMinus())));
      });
      const along = lean.sub(up.mul(dot(lean, up)));
      return normalize(up.sub(along.mul(gust)));
    };

    // The foam the waves carry. It breaks out over the tops of those that stand high, and as
    // they run on it slides down their sides, thins to a lace and is gone. It goes with the
    // water: `went` is how far back that has run since the start.
    const froth = ({ world: at, normal, stood }) => {
      const { cuts, phase, u } = s.ridge;
      const went = at.z.add(cuts.add(phase).mul(u.spacing));
      const old = clamp(at.z.div(-TRAIL), 0, 1);
      const steep = normalize(normal).y.abs();
      const on = vec3(at.x, at.y.mul(0.38), went);
      const warp = vec3(mx_noise_float(on.mul(1.1)), mx_noise_float(on.mul(1.1).add(9)), mx_noise_float(on.mul(1.1).add(21))).mul(0.55);
      const web = mx_noise_float(on.mul(2.1).add(warp)).abs().mul(2.6).oneMinus();
      const fine = mx_noise_float(on.mul(5.7).add(warp.mul(2.4))).abs().mul(2.2).oneMinus();
      const bubbles = mx_noise_float(vec3(on.x.mul(14), on.y.mul(9), on.z.mul(14)));
      const lace = web.mul(0.5).add(fine.mul(0.38)).add(bubbles.mul(0.22));
      const slid = smoothstep(0, 0.45, old);
      const crest = smoothstep(mix(0.12, -0.25, slid), mix(0.85, 0.5, slid), steep).mul(smoothstep(BREAKS[0], BREAKS[1], stood.add(slid.mul(1.2))));
      const patchy = mx_noise_float(on.mul(vec3(0.6, 0.5, 0.35)).add(40)).mul(0.7).add(0.8);
      const amount = crest.mul(patchy).mul(mix(0.98, 0.84, slid)).mul(smoothstep(0.6, 1, old).oneMinus());
      return smoothstep(-0.05, 0.42, lace.sub(amount.oneMinus())).mul(smoothstep(0, 0.2, amount)).mul(0.88).max(wash(at).mul(smoothstep(0.3, 1.2, stood).oneMinus()));
    };

    // The foam where the water meets the columns: a white edge right against the stone, and
    // lines of lace that each wash leaves behind it, going out and thinning.
    const wash = (at) => {
      const near = crowd(at);
      const on = vec3(at.x, s.time.mul(0.16), at.z);
      const push = mx_noise_float(on.mul(0.4)).mul(0.22).add(mx_noise_float(on.mul(1.6)).mul(0.1));
      const inshore = near.add(push);
      const web = mx_noise_float(on.mul(vec3(2.3, 1.4, 2.3))).abs().mul(2.6).oneMinus().mul(0.55).add(mx_noise_float(on.mul(vec3(6.1, 2, 6.1))).abs().mul(2.2).oneMinus().mul(0.45));
      const lines = sin(inshore.mul(26).add(s.time.mul(0.9))).mul(0.5).add(0.5);
      const amount = max(smoothstep(0.22, 0.6, inshore).mul(0.78), smoothstep(0.03, 0.2, inshore).mul(lines.mul(0.5).add(0.12)));
      return smoothstep(0, 0.4, web.sub(amount.oneMinus())).mul(smoothstep(0, 0.1, amount)).mul(0.9);
    };

    // The low sun on the ridge's water: its glint, broken up by the small waves, and its
    // light through the thin tops of waves that stand between it and the eye.
    const gleam = ({ world: at, normal, smooth = normal, stood, tint, froth: foamed = null }) => {
      const up = normalize(normal);
      const eye = normalize(cameraPosition.sub(at));
      const n = up;
      const half = normalize(eye.add(sunward));
      const glint = pow(max(dot(n, half), 0), 520).mul(1.3).add(pow(max(dot(n, half), 0), 60).mul(0.035));
      const against = pow(max(dot(eye.negate(), sunward), 0), 2);
      // A small wave lets more light through on the side that leans up to the sun, and less on
      // the side that leans away.
      const caught = clamp(dot(n.sub(normalize(smooth)), vec3(0.4, 0.85, -0.35)).mul(4.5).add(1), 0.15, 2.4);
      const thin = smoothstep(1.5, 8.5, stood).pow(2).mul(pow(max(dot(up, eye), 0).oneMinus(), 2).mul(0.8).add(0.2)).mul(caught).mul(mx_noise_float(at.mul(vec3(1.3, 0.45, 0.9)).add(vec3(0, s.time.mul(-0.5), 0))).mul(0.45).add(0.95));
      const through = mix(vec3(0.01, 0.56, 0.42), tint, smoothstep(2.5, 8, stood).mul(mix(0.45, 0.12, s.light))).mul(thin).mul(against.mul(0.75).add(0.25));
      // What the small waves catch on a steep face, where the water mirrors little: the sky
      // low down on the side they lean to, more the further they turn from the eye.
      const rough = pow(max(dot(n, eye), 0).oneMinus(), 2).mul(0.34).add(caught.sub(0.5).max(0).mul(0.05)).mul(smoothstep(0.1, 1.2, stood));
      // Foam does not let the light through: it catches the sun itself, dimmer in the shade.
      const clear = foamed ? foamed.oneMinus() : float(1);
      const white = foamed ? sun.mul(foamed).mul(mix(0.02, 0.085, shaded(at).oneMinus())).mul(mix(1, 0.5, s.light)) : vec3(0);
      return white.add(sun.mul(glint).mul(clear).mul(shaded(at).oneMinus())).add(through.mul(clear).mul(mix(1.25, 0.6, s.light))).add(airOr(n).mul(rough).mul(clear).mul(mix(1, 0.6, s.light)));
    };

    // The sea at a world point: shallow over the columns' feet, foam along them that comes
    // and goes, stone under it.
    const seaAt = (at) => {
      const near = crowd(at);
      const lap = mx_noise_float(vec3(at.x.mul(0.35), s.time.mul(0.35), at.z.mul(0.35))).mul(0.16);
      const lace = mx_noise_float(vec3(at.x.mul(1.7), s.time.mul(0.22), at.z.mul(1.7))).mul(0.5).add(0.5);
      const foam = smoothstep(0.16, 0.5, near.add(lap)).mul(smoothstep(0.35, 0.75, lace).mul(0.6).add(0.05));
      return { level: float(SEA), depth: mix(5, 0.8, smoothstep(0.02, 0.6, near)), foam, bottom: vec3(...STONE.dark).mul(0.35).mul(overhead.add(sun.mul(0.1))) };
    };
    // How much of the sun the coast keeps off the water. The sun is not a point, and water is
    // never flat, so the shadow's edge is looked for at places strung out across the light,
    // which its waves push about.
    const shaded = once((at) => {
      const push = mx_noise_float(vec3(at.x.mul(0.42), at.y.mul(0.4).add(s.time.mul(0.25)), at.z.mul(0.42))).mul(1.7)
        .add(mx_noise_float(vec3(at.x.mul(1.5), at.y.add(s.time.mul(0.4)), at.z.mul(1.5))).mul(0.5));
      let sum = float(0);
      for (const n of [-2, -1, 0, 1, 2]) {
        const top = mapAt(at.xz.add(vec2(-SUN[2], SUN[0]).mul(push.add(n * SHADOW_SPREAD)))).x;
        sum = sum.add(smoothstep(-0.3, 0.5, top.sub(at.y)));
      }
      return sum.div(5).mul(arrived);
    });
    // How much of the ground round about is column.
    const crowd = once((at) => mapAt(at.xz).z.mul(arrived));

    // The sea round the ridge: long low swells that break up what it mirrors.
    const depth = positionView.z.negate();
    const distant = smoothstep(s.camera.far.mul(FADE_FROM), s.camera.far.mul(FADE_TO), depth);
    const straight = normalize(positionWorld.sub(cameraPosition));
    const seaColour = (sky, far) => {
      const at = positionWorld;
      const swell = (x, z, seed) => mx_noise_float(vec3(at.x.mul(x).add(seed), s.time.mul(0.22), at.z.mul(z).add(s.time.mul(0.3))));
      const calm = exp(length(at.sub(cameraPosition)).mul(-0.006));
      const lean = vec2(swell(0.55, 0.9, 0), swell(0.6, 0.8, 40)).mul(0.055).add(vec2(swell(0.17, 0.3, 9), swell(0.2, 0.26, 70)).mul(0.04)).mul(calm);
      const round = seaAt(at);
      const n = chop({ world: at, normal: vec3(lean.x, 1, lean.y) });
      const foamed = wash(at);
      const { colour } = seawater(s, { world: at, normal: n, froth: foamed, depth: round.depth, foam: round.foam, bottom: round.bottom, sky, rippled: true });
      const lit = gleam({ world: at, normal: n, stood: float(0), tint: s.stops[1], froth: foamed });
      const dimmed = colour.add(lit).mul(mix(1, 0.62, shaded(at))).mul(mix(1, 0.5, world.shade(at)));
      return shoulder(mix(air(dimmed), far, distant));
    };
    const sea = new MeshBasicNodeMaterial();
    sea.colorNode = seaColour(waterSky, behind ?? cloudedSky(vec3(straight.x, max(straight.y, 0.001), straight.z)));
    const plain = new MeshBasicNodeMaterial();
    plain.colorNode = skyOver(straight);
    // The ridge's sheet lies at the same height where it is calm, and wins there.
    for (const m of [sea, plain]) {
      m.polygonOffset = true;
      m.polygonOffsetFactor = 4;
      m.polygonOffsetUnits = 4;
    }
    const plane = new PlaneGeometry(REACH * 2, REACH * 2);
    plane.rotateX(-Math.PI / 2);
    const water = new Mesh(plane, sea);
    water.frustumCulled = false;
    const unread = surroundings.reader(water, plain);

    // The columns' pieces. Those the music plays have matrices of their own, moved each
    // frame; the rest stand still.
    const coast = new Group();
    const played = [];
    for (const set of sets) {
      const mesh = new InstancedMesh(set.geometry, stone, 0);
      const moves = set.where === 'played';
      mesh.instanceMatrix = new InstancedBufferAttribute(moves ? set.matrices.slice() : set.matrices, 16);
      mesh.count = set.pieces.length;
      if (moves) {
        mesh.instanceMatrix.setUsage(DynamicDrawUsage);
        mesh.frustumCulled = false;
        played.push({ mesh, pieces: set.pieces });
      }
      coast.add(mesh);
    }
    // In the all-round picture of the surroundings, drawn six times over, there are none.
    const unlisted = surroundings.leaveOut(coast);

    const object = new Group();
    object.add(water, coast);

    return {
      ...(!dome && { colour: shoulder(cloudedSky(s.ray)).add(dither()) }),
      object,
      ridge: {
        apron: APRON,
        ebb: EBB,
        sky: waterSky,
        sea: seaAt,
        gleam,
        chop,
        froth,
        keep: (along, r) => crested(along.sub(0.5).mul(s.ridge.WIDTH), r.z),
        haze: (colour) => shoulder(air(colour)),
        air,
        shade: (at) => max(world.shade(at), shaded(at).mul(0.7)),
        reflect: surroundings.reflect,
        reader: surroundings.reader,
        light: { direction: new Vector3(...SUN), colour: new Color(1, 0.86, 0.7) },
      },
      frame: (tick) => {
        place();
        follow(tick, s.ridge);
        rolled.value = tick.seconds;
        for (const { mesh, pieces } of played) {
          const { array } = mesh.instanceMatrix;
          pieces.forEach(([column], n) => placed(column, 0, levelAt(column.played) * RAISED * (0.55 + 0.45 * column.by), array, n * 16));
          mesh.instanceMatrix.needsUpdate = true;
        }
      },
      dispose() {
        letGo?.();
        unread();
        unlisted();
        surroundings.unplace(dome);
        for (const mesh of coast.children) mesh.dispose();
        stone.dispose();
        sea.dispose();
        plain.dispose();
        plane.dispose();
      },
    };
  },
};
