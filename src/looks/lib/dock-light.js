// How the dock of scene/launchbay.js looks: its lamps, which are the music's, what they do
// to every surface, the paint those are finished in, the air between them and the eye, and
// what the coolant and the chrome mirror.
//
// How much of each lamp every place in the dock sees is worked out once, away from the page
// (see dock-site.js), and kept in three small tables of three dimensions: each frame the
// light on a point is a sum over the lamps, so a lamp the music changes changes everything it
// lights, shadows and all, in the same frame.
//
// What is mirrored is read from pictures of the dock taken square on each frame, one of each
// wall and one each of the far end and the machine: a ray is followed to the wall it meets
// and the picture of that is read there.
import { CanvasTexture, Color, Data3DTexture, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, OrthographicCamera, RGBAFormat, RenderTarget, Vector3, Vector4 } from 'three/webgpu';
import {
  Fn, If, abs, dFdx, dFdy, attribute, clamp, dot, exp, float, floor, fract, fwidth, int, length, log2, max, min, mix, normalWorld, normalize, positionWorld, pow, reflect, select, sign, smoothstep, sqrt,
  texture, texture3D, uniform, uniformArray, vec2, vec3, vec4,
} from 'three/tsl';
import { dither, follow, hash11, hash21 } from './backdrop-kit.js';
import { PAINT } from './dock-giant.js';
import { BAYS, DOCK, FIN, FIRST, GIANT_Z, LAMPS, SEGMENT, SIGHT, SHARES, WALLMETER } from './dock-site.js';
import { onFilm } from './hall.js';
import { mx_noise_float } from './noise.js';
import { taking } from './ridge-rays.js';

export const FINS = BAYS.to + 1;
// How quickly a lamp of the meters falls once its band has, in seconds; it comes on at once.
const FALLS = 0.085;
// A meter's highest lamp is held this long, in seconds, and then falls this much of the
// meter's height a second.
const HOLDS = 0.55;
const SINKS = 0.75;
// How bright a lamp in a meter is, and the least light an unlit one gives back.
const LAMP_GLOW = 5.2;
// What the lamps throw, for a full meter: the far wall's, for each sixth of it, and
// the walls', for each of their two a side. The floodlamps with nothing going on, with the
// music at its fullest, and what a drop adds; and the machine's chest.
const FAR_THROWS = 300;
const SIDE_THROWS = 85;
const FLOOD = { rest: 130, energy: 110, drop: 1100 };
// By day they are the lamps of a studio, and keep still.
const DAYLIGHT = 760;
// What reaches the machine from the floodlamps behind it, from the meters beside it and
// from the coolant under it, as shares of what those throw.
const RIM_LIGHT = 0.024;
const SIDE_LIGHT = 0.009;
const UNDER_LIGHT = 0.42;
// How much of the lamps' glow in the air lies over the machine, which stands clear of the
// worst of it, and the most of that there may be.
const VEIL = 0.4;
// How long the shadows take to come up once they are worked out, in seconds.
const COMES_UP = 0.6;
const CHEST = { rest: 1.5, awake: 60 };
// How soft a lamp's light is close to, in world units squared.
const TOUCHING = 7;
// The air: how much of a lamp's light a unit of it throws our way, and how much of what is
// behind it it takes.
const THROWN = 0.00095;
const TAKEN = 0.0042;
// The floodlamps are shaded, and the air shows them this much less.
const FLOOD_MIST = 0.22;
// How many windows there are in the doors behind the camera, for the coolant to mirror.
const DOORS = 3;
// How much is taken off the darkest of the picture, which film leaves a little grey.
const CRUSHED = 0.0042;
// The guide lamps along the quays: how fast a beat runs down them, in world units a second,
// how long the lit stretch is, and how soon it dies, in seconds.
const RUN = { fast: 88, long: 5.5, dies: 0.55 };
// The pictures that are mirrored, in texels, and how far from the middle of the dock and
// down it what they show is taken to stand.
const VIEW = { wall: [608, 284], end: [320, 320] };
const STANDS = { wall: 16.4, end: DOCK.far + 0.4, giant: GIANT_Z + 3.4 };
const LOWEST = -1;
// How long the machine stays awake after a drop, in seconds, before its lamps die away, and
// how long that takes.
const AWAKE = { holds: 3.2, dies: 2.2 };

const rgb = (r, g, b) => new Vector3(r, g, b);

// Lettering for the paintwork: a sheet of small stencils, four across and four down, and the
// large figures under them, white on nothing.
let lettering = null;
const SMALL = ['NO STEP', 'COOLANT', 'LIFT HERE', 'DO NOT OPEN', 'VENT', 'MIND HEAD', '37 kPa', 'THIS WAY UP', 'EARTH', 'HOT', 'BLEED 2', 'NOT A DOOR', 'OIL', 'LOCK', 'PULL', 'TEST'];
function stencils() {
  if (lettering) return lettering;
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 768;
  const c = canvas.getContext('2d');
  c.fillStyle = '#000';
  c.fillRect(0, 0, 1024, 768);
  c.fillStyle = '#fff';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const put = (text, x, y, wide, tall) => {
    c.save();
    c.font = `700 ${tall}px "Arial Narrow", "Helvetica Neue", Arial, sans-serif`;
    c.translate(x, y);
    c.scale(Math.min(wide / c.measureText(text).width, 1), 1);
    c.fillText(text, 0, 0);
    c.restore();
  };
  SMALL.forEach((text, i) => {
    const [x, y] = [(i % 4) * 256 + 128, Math.floor(i / 4) * 96 + 48];
    put(text, x, y - 6, 210, 44);
    c.fillRect(x - 105, y + 26, 210, 4);
  });
  // The figures, with the bridges a stencil needs to hold together.
  for (let i = 0; i < 10; i++) {
    const [x, y] = [(i % 5) * 204 + 102, 384 + Math.floor(i / 5) * 192 + 96];
    put(String(i), x, y + 8, 150, 200);
    c.fillStyle = '#000';
    c.fillRect(x - 6, y - 96, 12, 192);
    c.fillStyle = '#fff';
  }
  lettering = new CanvasTexture(canvas);
  lettering.colorSpace = NoColorSpace;
  lettering.generateMipmaps = true;
  lettering.minFilter = LinearMipmapLinearFilter;
  lettering.anisotropy = 4;
  return lettering;
}

function createDock(shared) {
  const { signals, light: day, stops } = shared;
  const eye = shared.camera.position;

  // ---- what the lamps are doing --------------------------------------------------------

  // Each meter's level and its held lamp, 0 to 1: the left fins, the right, and the far wall's.
  const fins = uniformArray(Array.from({ length: FINS * 2 }, () => new Vector4()), 'vec4');
  const columns = uniformArray(Array.from({ length: WALLMETER.count }, () => new Vector4()), 'vec4');
  const glows = uniformArray(LAMPS.map(() => new Vector3()), 'vec3');
  // How awake the machine is, 0 to 1 and over for the first moment of it; how hot its vents.
  const awake = uniform(0);
  const heat = uniform(0);
  // How far what sees what has come up since it was worked out, 0 to 1.
  const settled = uniform(0);
  let told = false;
  const state = { armed: 0, awake: 0, since: 99, long: 0, seconds: null, dropped: 0, flood: 0 };
  const rams = new Float32Array(BAYS.rams * 2);

  // The loudest of the live row between two shares of its length.
  function loudest(from, to) {
    const { ridge } = shared;
    const data = ridge.texture.image.data;
    const last = ridge.points - 1;
    let most = 0;
    for (let j = Math.max(Math.floor(from * last), 0); j <= Math.min(Math.ceil(to * last), last); j++) most = Math.max(most, data[j]);
    return most;
  }
  const held = new Float32Array(FINS * 2 + WALLMETER.count);
  function meter(bar, i, now, dt) {
    const level = Math.max(now, bar.x * Math.exp(-dt / FALLS));
    bar.x = level;
    if (level >= bar.y) {
      bar.y = level;
      held[i] = 0;
    } else {
      held[i] += dt;
      if (held[i] > HOLDS) bar.y = Math.max(level, bar.y - SINKS * dt);
    }
    return level;
  }

  // Moves everything on by a frame. Asked twice for the same moment it does nothing the
  // second time.
  function drive({ seconds, dt }) {
    if (state.seconds === seconds) return;
    state.seconds = seconds;
    const step = Math.max(dt, 0);
    // The music fills the middle of a row, where its ends are eased down to nothing.
    const along = (t) => 0.06 + t * 0.88;
    for (const lamp of glows.array) lamp.set(0, 0, 0);
    const amber = colourOf(stops[1].value);
    const red = colourOf(stops[2].value);
    const throws = (lamp, level, most) => {
      const t = level * 0.75;
      const bright = level ** 1.35 * most * (day.value > 0.5 ? 0.12 : 1);
      glows.array[lamp].add(rgb((amber.x + (red.x - amber.x) * t) * bright, (amber.y + (red.y - amber.y) * t) * bright, (amber.z + (red.z - amber.z) * t) * bright));
    };
    for (let i = 0; i < WALLMETER.count; i++) {
      const now = Math.min(loudest(along(i / WALLMETER.count), along((i + 1) / WALLMETER.count)) * 1.05, 1);
      const level = meter(columns.array[i], FINS * 2 + i, now, step);
      throws(FIRST.far + Math.min(Math.floor((i * 3) / WALLMETER.count), 2), level, FAR_THROWS / 4);
    }
    // Down the walls, bass nearest: the left wall takes the lower half of each band's
    // stretch and the right the upper, so the two are never quite alike.
    for (let i = 0; i < FINS * 2; i++) {
      const n = i % FINS;
      const from = (n + (i < FINS ? 0 : 0.5)) / FINS;
      const level = meter(fins.array[i], i, Math.min(loudest(along(from), along(from + 0.6 / FINS)) * 1.05, 1), step);
      throws((i < FINS ? FIRST.left : FIRST.right) + (n < 4 ? 0 : 1), level, SIDE_THROWS / 4);
    }
    for (let i = 0; i < rams.length; i++) {
      const n = i % BAYS.rams;
      const from = (n + (i < BAYS.rams ? 0 : 0.5)) / BAYS.rams;
      rams[i] = Math.max(Math.min(loudest(along(from), along(from + 0.6 / BAYS.rams)) * 1.1, 1), rams[i] * Math.exp(-step / 0.11));
    }

    // The machine: armed by what is going on, woken by a drop, or by a long full stretch.
    const energy = signals.energy.value;
    state.armed = follow(state.armed, Math.min(Math.max((energy - 0.4) / 0.52, 0), 1), step, energy > state.armed ? 1.6 : 0.9);
    const drop = signals.drop.value;
    state.long = state.armed > 0.93 ? state.long + step : 0;
    if ((drop > 0.9 && state.dropped <= 0.9) || (state.long > 14 && signals.beat.value > 0.6)) {
      state.since = 0;
      state.long = -10;
    }
    state.dropped = drop;
    state.since += step;
    const { since } = state;
    state.awake = since < AWAKE.holds ? 1 + 1.6 * Math.exp(-since / 0.16) : Math.exp(-(since - AWAKE.holds) / AWAKE.dies);
    awake.value = state.awake + 0.002 * state.armed;
    heat.value = follow(heat.value, Math.min(state.awake, 1) * 0.9 + 0.3 * state.armed * signals.bass.value, step, state.awake > heat.value ? 0.05 : 0.7);

    // The floodlamps are the pale of the palette's lamps, all but white.
    const slam = since < 6 ? Math.exp(-since / 0.7) : 0;
    const noon = day.value;
    const flood = noon > 0.5 ? DAYLIGHT : FLOOD.rest + FLOOD.energy * energy + FLOOD.drop * slam;
    for (let i = 0; i < 4; i++) glows.array[FIRST.floods + i].copy(noon > 0.5 ? rgb(1, 0.985, 0.96) : rgb(0.8, 0.93, 1)).multiplyScalar(flood * ([0.3, 0.7, 0.5, 2.1][i]));
    state.flood = flood;
    glows.array[FIRST.chest].copy(amber).lerp(rgb(1, 1, 1), 0.3).multiplyScalar(CHEST.rest + CHEST.awake * Math.min(state.awake, 1.6));
    if (told) settled.value = Math.min(settled.value + step / COMES_UP, 1);
    mixPaints();
  }
  // A palette's colour as a lamp's: its own, as bright as a lamp of that colour is.
  const lampColour = new Vector3();
  function colourOf(c) {
    const most = Math.max(c.r, c.g, c.b, 1e-3);
    return lampColour.clone().set((c.r / most) ** 1.25, (c.g / most) ** 1.25, (c.b / most) ** 1.25);
  }

  // ---- the paint -----------------------------------------------------------------------

  // Each paint's colour and how rough it is, and how much of a metal it is, how easily it
  // chips and how clean it is kept. In the dark: near-black steel leaning to the coolant's
  // colour, and armour in the palette's lowest. In the light the whole is a model as it
  // comes from the box: white and grey plastic, with ink run into its panel lines.
  const tones = uniformArray(Array.from({ length: 16 }, () => new Vector4()), 'vec4');
  const finishes = uniformArray(Array.from({ length: 16 }, () => new Vector4()), 'vec4');
  let mixed = null;
  function mixPaints() {
    const key = [day.value, ...stops.flatMap(({ value: v }) => [v.r, v.g, v.b])].join();
    if (key === mixed) return;
    mixed = key;
    const [low, mid, high] = stops.map(({ value: v }) => rgb(v.r, v.g, v.b));
    const noon = day.value > 0.5;
    const grey = (x) => rgb(x, x, x * 1.01);
    const put = (paint, colour, rough, metal = 0, chips = 0) => {
      tones.array[paint].set(colour.x, colour.y, colour.z, rough);
      finishes.array[paint].set(metal, chips, 0, 0);
    };
    const tinted = (base, tint, by) => base.clone().lerp(tint, by);
    if (noon) {
      put(PAINT.steel, tinted(grey(0.5), low, 0.06), 0.55);
      put(PAINT.slab, tinted(grey(0.66), low, 0.04), 0.7);
      put(PAINT.armour, tinted(grey(0.8), low, 0.12), 0.42);
      put(PAINT.trim, tinted(grey(0.3), low, 0.12), 0.45);
      put(PAINT.frame, grey(0.2), 0.5);
      put(PAINT.caution, tinted(grey(0.62), mid, 0.45), 0.5);
      put(PAINT.chrome, grey(0.6), 0.16, 1);
      put(PAINT.rubber, grey(0.13), 0.7);
      put(PAINT.bone, grey(0.84), 0.45);
      put(PAINT.cloth, tinted(grey(0.4), low, 0.4), 0.8);
      put(PAINT.helmet, tinted(grey(0.75), mid, 0.6), 0.6);
    } else {
      put(PAINT.steel, tinted(rgb(0.075, 0.1, 0.105), low, 0.05), 0.42, 0.25, 0.7);
      put(PAINT.slab, tinted(rgb(0.1, 0.125, 0.125), low, 0.06), 0.6, 0, 0.4);
      put(PAINT.armour, tinted(rgb(0.16, 0.17, 0.17), low, 0.55), 0.36, 0, 1);
      put(PAINT.trim, rgb(0.05, 0.056, 0.062), 0.34, 0.3, 0.8);
      put(PAINT.frame, rgb(0.085, 0.082, 0.078), 0.36, 0.7, 0.3);
      // Safety yellow is its own colour whatever the palette, leaning a little to its amber.
      put(PAINT.caution, tinted(rgb(0.62, 0.36, 0.03), mid, 0.35), 0.5, 0, 1);
      put(PAINT.chrome, rgb(0.72, 0.75, 0.77), 0.13, 1);
      put(PAINT.rubber, rgb(0.018, 0.019, 0.02), 0.55);
      put(PAINT.bone, rgb(0.44, 0.43, 0.395), 0.4, 0, 1);
      put(PAINT.cloth, rgb(0.03, 0.036, 0.05), 0.85);
      put(PAINT.helmet, rgb(0.3, 0.095, 0.03), 0.7);
    }
    for (const paint of [PAINT.meter, PAINT.eye, PAINT.lens, PAINT.vent, PAINT.bulb]) put(paint, noon ? grey(paint === PAINT.meter ? 0.78 : 0.3) : rgb(0.012, 0.014, 0.016), 0.2);
  }

  // ---- what sees what ------------------------------------------------------------------

  const count = SIGHT.from.map((x, i) => Math.max(Math.ceil((SIGHT.to[i] - x) / SIGHT.cell), 1));
  const tables = Array.from({ length: SHARES / 4 }, () => {
    const table = new Data3DTexture(new Uint8Array(count[0] * count[1] * count[2] * 4), ...count);
    table.format = RGBAFormat;
    table.magFilter = LinearFilter;
    table.minFilter = LinearFilter;
    table.needsUpdate = true;
    return table;
  });
  // Until they are here every place sees a middling share of every lamp, and every point of a
  // part as much of the air as if it stood alone. `parts` is what a scene has built, each
  // `[part, attribute]`, the attribute holding the part's `make`.
  const UNTOLD = 150 / 255;
  let asked = false;
  const waiting = new Map();
  function ask(parts) {
    if (!asked) for (const [part] of parts) waiting.set(part.key, { part, attributes: [] });
    for (const [part, attribute] of parts) waiting.get(part.key)?.attributes.push(attribute);
    if (asked) return;
    asked = true;
    const worker = new Worker(new URL('./dock-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => {
      for (const [key, opens] of data.opens ?? []) {
        const { part, attributes } = waiting.get(key);
        opens.forEach((open, i) => { part.arrays.make[i * 4 + 3] = open; });
        for (const attribute of attributes) attribute.needsUpdate = true;
      }
      if (data.opens) waiting.clear();
      if (!data.tables) return;
      told = true;
      data.tables.forEach((table, i) => {
        tables[i].image.data = table;
        tables[i].needsUpdate = true;
      });
      worker.terminate();
    };
    worker.onerror = () => {
      worker.terminate();
      waiting.clear();
    };
    worker.postMessage([...waiting.keys()]);
  }
  const inTable = (p) => p.sub(vec3(...SIGHT.from)).div(vec3(...count.map((n) => n * SIGHT.cell)));

  // The light a surface at `p` facing `n` throws back towards `v`: matt in the colour
  // `matt`, and glossy as `head` says it answers head on, `rough` from 0 to 1. `open` is how
  // much of the air about it it sees.
  const lit = Fn(([p, n, v, matt, head, rough, open]) => {
    const at = inTable(p.add(n.mul(SIGHT.cell * 0.9))).toVar();
    const sees = tables.map((table) => mix(vec4(UNTOLD), texture3D(table, at, 0), settled).toVar());
    const air = sees[2].w.mul(open).toVar();
    const sum = vec3(0).toVar();
    const shine = vec3(0).toVar();
    const a = rough.mul(rough).max(0.02).toVar();
    const aa = a.mul(a).toVar();
    const all = vec3(0).toVar();
    LAMPS.forEach(({ at: [x, y, z], tall, long = 0 }, i) => {
      const glow = glows.element(i);
      const to = vec3(x, tall > 1 ? clamp(p.y.add(2), y, y + tall * 0.8) : y, long ? clamp(p.z, z - long / 2, z + long / 2) : z).sub(p).toVar();
      const square = dot(to, to).toVar();
      const l = to.mul(square.max(1e-3).inverseSqrt()).toVar();
      const seen = i === FIRST.chest ? float(1) : sees[i >> 2]['xyzw'[i & 3]];
      const throws = glow.mul(seen).div(square.add(TOUCHING)).toVar();
      all.addAssign(glow.div(square.add(260)).mul(seen.mul(0.7).add(0.3)));
      const facing = dot(n, l).toVar();
      sum.addAssign(throws.mul(clamp(facing.mul(0.92).add(0.08), 0, 1)));
      const h = normalize(l.add(v));
      const nh = clamp(dot(n, h), 0, 1);
      const d = nh.mul(nh).mul(aa.sub(1)).add(1);
      shine.addAssign(throws.mul(clamp(facing.mul(4), 0, 1)).mul(aa.div(d.mul(d).mul(3.1416)).min(24)));
    });
    // What comes back off everything else, as light from all about.
    const up = n.y.mul(0.28).add(0.72);
    const around = all.mul(mix(0.2, 0.1, day)).add(mix(vec3(0.02, 0.028, 0.03), vec3(0.42, 0.43, 0.45), day)).mul(up).mul(mix(air, air.mul(air), day));
    const edge = float(1).sub(clamp(dot(n, v), 0, 1)).pow(5).mul(rough.oneMinus());
    const answer = head.add(vec3(1).sub(head).mul(edge));
    return matt.mul(sum.mul(open.mul(0.6).add(0.4)).div(3.1416).add(around)).add(answer.mul(shine.mul(0.25).mul(open).add(around.mul(0.6))));
  }).setLayout(taking('litInDock', 'vec3', { p: 'vec3', n: 'vec3', v: 'vec3', matt: 'vec3', head: 'vec3', rough: 'float', open: 'float' }));

  // The lamps drawn together into five, for what is dark, small or seen only in a mirror: the
  // far wall, the two side walls, and the floodlamps in their pairs. `[x, y, z, how tall, how
  // long, which lamps]`.
  const FEW = [
    [0, 8, DOCK.far + 0.8, 30, 0, [0, 1, 2]],
    [-15.4, 5, -22, 26, 50, [3, 4]],
    [15.4, 5, -22, 26, 50, [5, 6]],
    [0, 29.5, -6, 0, 0, [7, 8]],
    [0, 29.5, -27, 0, 0, [9, 10]],
  ];
  const together = (which) => which.map((i) => glows.element(i)).reduce((sum, glow) => sum.add(glow));
  // The same light as `lit`, matt alone and from those five.
  const dim = Fn(([p, n, matt, open]) => {
    const at = inTable(p.add(n.mul(SIGHT.cell * 0.9))).toVar();
    const sees = tables.map((table) => mix(vec4(UNTOLD), texture3D(table, at, 0), settled).toVar());
    const air = sees[2].w.mul(open).toVar();
    const sum = vec3(0).toVar();
    const all = vec3(0).toVar();
    for (const [x, y, z, tall, long, which] of FEW) {
      const glow = together(which).toVar();
      const to = vec3(tall && !long ? clamp(p.x, -12, 12) : x, tall ? clamp(p.y.add(2), y, y + tall * 0.8) : y, long ? clamp(p.z, z - long / 2, z + long / 2) : z).sub(p).toVar();
      const square = dot(to, to).toVar();
      const seen = which.map((i) => sees[i >> 2]['xyzw'[i & 3]]).reduce((whole, part) => whole.add(part)).div(which.length).toVar();
      const facing = dot(n, to).mul(square.max(1e-3).inverseSqrt());
      sum.addAssign(glow.mul(seen).div(square.add(TOUCHING)).mul(clamp(facing.mul(0.92).add(0.08), 0, 1)));
      all.addAssign(glow.div(square.add(260)).mul(seen.mul(0.7).add(0.3)));
    }
    const up = n.y.mul(0.28).add(0.72);
    const around = all.mul(mix(0.2, 0.1, day)).add(mix(vec3(0.02, 0.028, 0.03), vec3(0.42, 0.43, 0.45), day)).mul(up).mul(air);
    return matt.mul(sum.mul(open.mul(0.6).add(0.4)).div(3.1416).add(around));
  }).setLayout(taking('dimInDock', 'vec3', { p: 'vec3', n: 'vec3', matt: 'vec3', open: 'float' }));

  // The dock's air between `start` and `p`: what is seen through it, and the lamps' glow in it,
  // from `lamps`, each `[x, y, z, how tall, its light]`. The light gathered along the way is an
  // arctangent at each end of it, taken here from a curve that keeps close to one and costs
  // far less.
  const swept = (x) => x.mul(1.5708).mul(x.mul(x).add(2.4674).inverseSqrt());
  const airOf = (name, lamps, least) => Fn(([colour, from, p, veil]) => {
    const to = p.sub(from).toVar();
    const reach = to.length().max(1e-3).toVar();
    const d = to.div(reach).toVar();
    const glow = vec3(0).toVar();
    for (const [x, y, z, tall, light] of lamps) {
      const height = tall > 1 ? clamp(from.y.add(d.y.mul(float(z).sub(from.z).abs())), y, y + tall * 0.7) : float(y);
      const off = vec3(x, height, z).sub(from).toVar();
      const nearest = dot(off, d).toVar();
      const across = dot(off, off).sub(nearest.mul(nearest)).max(least * least).inverseSqrt().toVar();
      glow.addAssign(light().mul(swept(reach.sub(nearest).mul(across)).add(swept(nearest.mul(across)))).mul(across));
    }
    const left = exp(reach.mul(-TAKEN));
    const haze = mix(vec3(0), vec3(0.86, 0.87, 0.88), day);
    // Under a veil the glow is thinner, and what there is of it levels off.
    const shown = glow.mul(THROWN).mul(mix(1, 0.05, day)).mul(veil).toVar();
    const levelled = shown.div(max(max(shown.r, shown.g), shown.b).mul(select(veil.lessThan(0.99), float(9), float(0))).add(1));
    return mix(haze, colour, mix(left, exp(reach.sub(18).max(0).mul(-0.0042)), day)).add(levelled);
  }).setLayout(taking(name, 'vec3', { colour: 'vec3', start: 'vec3', p: 'vec3', veil: 'float' }));
  const throughAir = airOf('throughDockAir', LAMPS.slice(0, FIRST.chest).map(({ at, tall }, i) => [...at, tall, () => (i >= FIRST.floods ? glows.element(i).mul(FLOOD_MIST) : glows.element(i))]), 2.2);
  const throughMirrored = airOf('throughMirroredAir', FEW.map(([x, y, z, tall, , which], i) => [x, y, z, tall, () => (i > 2 ? together(which).mul(FLOOD_MIST) : together(which))]), 6);

  // In the light the picture is a photograph of a white model: a plain curve that keeps white
  // white, where film would let it down to grey.
  const finished = (colour, p = positionWorld, veil = float(1)) => {
    const seen = throughAir(colour, eye, p, veil).toVar();
    return mix(onFilm(seen).sub(CRUSHED).max(0), exp(seen.max(0).pow(1.15).mul(-2.3)).oneMinus(), day).add(dither());
  };

  // ---- the lamps as they are seen ------------------------------------------------------

  const [, midStop, highStop] = stops;
  const asLamp = (c) => {
    const most = max(max(c.r, c.g), max(c.b, 1e-3));
    return pow(vec3(c.r, c.g, c.b).div(most), vec3(1.25));
  };
  // A lamp's colour by how far up its meter it is.
  const meterTone = (t) => mix(asLamp(midStop), asLamp(highStop), smoothstep(0.28, 0.85, t));
  // A strip of lamps: `u` across it from its middle, `wide` across, `y` up from its foot,
  // `high` in all, showing `bar`. `w` is how wide a pixel is there. Its light, or in the
  // model of the light palette the paint its cells are filled in with, with how much of the
  // pixel that covers beside it.
  const strip = (u, wide, y, high, bar, w) => {
    const lamps = Math.floor(high / SEGMENT);
    const n = floor(y.div(SEGMENT)).toVar();
    const v = y.sub(n.add(0.5).mul(SEGMENT));
    const soft = w.max(0.012);
    const box = (x, half) => clamp(float(half).add(soft).sub(abs(x)).div(soft.mul(2)), 0, 1);
    const shape = box(v, SEGMENT * 0.36).mul(box(u, wide * 0.44)).mul(select(n.greaterThanEqual(0).and(n.lessThan(lamps)), float(1), float(0)));
    const on = select(n.add(0.5).lessThan(bar.x.mul(lamps)), float(1), float(0));
    const top = select(abs(n.sub(floor(bar.y.mul(lamps - 0.01)))).lessThan(0.5).and(bar.y.greaterThan(0.03)), float(1), float(0));
    const share = n.div(lamps).toVar();
    // Brightest at the middle of each, as a lamp behind a lens is.
    const lens = exp(u.div(wide).mul(2.2).pow(2).negate()).mul(0.65).add(0.5);
    const lamp = meterTone(share).mul(shape).mul(max(on.mul(LAMP_GLOW), top.mul(LAMP_GLOW * 1.15)).mul(lens).add(0.004)).add(vec3(0.0015));
    const inked = mix(midStop, highStop, smoothstep(0.28, 0.85, share));
    return vec4(mix(lamp, inked, day), shape.mul(max(on, top).mul(0.94).add(0.06)));
  };
  const finAt = (p) => {
    const n = clamp(floor(float(DOCK.first + DOCK.bay / 2).sub(p.z).div(DOCK.bay)), 0, FINS - 1);
    return fins.element(int(n).add(select(p.x.lessThan(0), int(0), int(FINS))));
  };
  // The guide lamps: how lit the stretch of the quays about `z` is.
  const guide = (z) => {
    let sum = float(0);
    for (const part of ['x', 'y']) {
      const since = signals.pings[part];
      const off = z.sub(float(12).sub(since.mul(RUN.fast))).div(RUN.long);
      sum = sum.add(exp(off.mul(off).negate()).mul(exp(since.div(-RUN.dies))));
    }
    return sum;
  };

  // ---- a painted surface ---------------------------------------------------------------

  // The panels a face is cut into, at `at` on it: `x` how much of the pixel lies in a joint,
  // `y` a number for the panel, `z` and `w` where in the panel it is, from -1 to 1. They lie
  // on one square grid over the whole face, as plating does, never in courses as brick does:
  // some are cut again across or down, and some have the joint to the next left out.
  const panels = Fn(([at, large, own, w]) => {
    const size = vec2(large, large.mul(0.82)).toVar();
    const shift = vec2(hash11(own.mul(91)), hash11(own.mul(53).add(3))).toVar();
    const g = at.div(size).add(shift).toVar();
    const cell = floor(g).toVar();
    const q = g.sub(cell).toVar();
    const which = hash21(cell.add(own.mul(vec2(17, 29)))).toVar();
    const soft = w.max(0.006);
    const line = (x, half) => clamp(float(half).add(soft).sub(x).div(soft.mul(2)), 0, 1).mul(min(float(half * 2).div(soft), 1));
    // The joints to the four beside it, each there or not for both panels it lies between.
    const share = (c, k) => select(hash21(c.mul(vec2(3.1, 1.7)).add(own.mul(43).add(k))).greaterThan(0.34), float(1), float(0));
    const sides = max(
      max(line(q.x.mul(size.x), 0.017).mul(share(cell, 5)), line(q.x.oneMinus().mul(size.x), 0.017).mul(share(cell.add(vec2(1, 0)), 5))),
      max(line(q.y.mul(size.y), 0.017).mul(share(cell, 9)), line(q.y.oneMinus().mul(size.y), 0.017).mul(share(cell.add(vec2(0, 1)), 9))),
    );
    const joint = sides.toVar();
    If(which.greaterThan(0.84), () => {
      // Cut again: a strip off one side of it.
      const cut = which.sub(0.84).mul(3).add(0.28);
      joint.assign(max(joint, line(abs(q.y.sub(cut)).mul(size.y), 0.012)));
    }).ElseIf(which.greaterThan(0.7), () => {
      joint.assign(max(joint, line(abs(q.x.sub(which.sub(0.7).mul(3).add(0.25))).mul(size.x), 0.012)));
    });
    const off = min(q, q.oneMinus()).mul(size).toVar();
    If(which.lessThan(0.17), () => {
      // A hatch let into it, held by a bolt at each corner.
      const inside = min(off.x.sub(size.x.mul(0.2)), off.y.sub(size.y.mul(0.2))).toVar();
      joint.assign(max(joint, line(abs(inside), 0.016)));
      const bolt = length(off.sub(size.mul(0.2)).sub(0.09));
      joint.assign(max(joint, clamp(float(0.03).add(soft).sub(bolt).div(soft.mul(2)), 0, 1).mul(min(float(0.03).div(soft), 1)).mul(0.8)));
      // Half of those are grilles.
      If(which.lessThan(0.07).and(inside.greaterThan(0.1)), () => {
        const slat = abs(fract(at.y.div(0.13)).sub(0.5)).mul(2);
        joint.assign(max(joint, mix(smoothstep(0.35, 0.65, slat), float(0.5), clamp(soft.div(0.05), 0, 1)).mul(0.9)));
      });
    });
    return vec4(joint, which, q.mul(2).sub(1));
  }).setLayout(taking('dockPanels', 'vec4', { at: 'vec2', large: 'float', own: 'float', w: 'float' }));

  // The finish of a plate of armour, at `at` on it, `d` world units in from its nearest edge,
  // where `s` runs along that edge. A plate is `large` from its middle to its furthest corner
  // and `own` is a number of its own, by which its few lines are drawn: a groove that follows
  // its outline, one that cuts it in two inside that, a hatch, and a row of rivets between the
  // groove and the edge. Gives `x` how much of the pixel lies in a groove, `y` the dark wash
  // that has run into and about them, `z` the light their lower lips catch, and `w` a decal.
  const plating = Fn(([at, d, s, large, own, w]) => {
    const soft = w.max(0.006);
    const line = (x, half) => clamp(float(half).add(soft).sub(x).div(soft.mul(2)), 0, 1).mul(min(float(half * 2).div(soft), 1));
    const picks = [3.1, 17.3, 29.7, 41.9, 53.3].map((by) => hash11(own.mul(by).add(by)).toVar());
    const groove = float(0).toVar();
    const wash = float(0).toVar();
    const lip = float(0).toVar();
    const decal = float(0).toVar();
    // `off` is how far the pixel is from a groove's middle, with a sign.
    const cut = (off, half, there) => {
      groove.assign(max(groove, line(abs(off), half).mul(there)));
      wash.assign(max(wash, exp(abs(off).div(-0.075)).mul(there)));
      lip.assign(max(lip, line(abs(off.sub(half + 0.02)), 0.014).mul(there)));
    };
    const outlined = select(large.greaterThan(1.3).and(picks[0].lessThan(0.55)), float(1), float(0)).toVar();
    cut(d.sub(0.34), 0.012, outlined);
    If(large.greaterThan(1.9), () => {
      // Across the plate or down it, never both.
      const inside = smoothstep(0.33, 0.35, d);
      const x = select(picks[1].lessThan(0.6), at.x.sub(picks[2].sub(0.5).mul(large).mul(0.7)), at.y.sub(picks[2].sub(0.5).mul(large).mul(0.45)));
      cut(x, 0.011, inside.mul(outlined));
      // The hatch, with a fastener at each corner.
      If(picks[3].greaterThan(0.45), () => {
        const q = at.sub(vec2(picks[2].sub(0.5).mul(large).mul(-0.7), picks[4].sub(0.5).mul(large).mul(0.4))).toVar();
        const far = abs(q).sub(vec2(0.42, 0.27)).toVar();
        const off = length(max(far, vec2(0))).add(min(max(far.x, far.y), 0)).sub(0.05).toVar();
        const clear = smoothstep(0.66, 0.69, d);
        cut(off, 0.011, clear);
        const bolt = length(abs(q).sub(vec2(0.34, 0.19)));
        groove.assign(max(groove, line(bolt, 0.022).mul(clear).mul(0.8)));
      });
      // A line of small lettering.
      If(picks[4].greaterThan(0.5), () => {
        const q = at.sub(vec2(picks[1].sub(0.5).mul(large).mul(0.25), picks[0].sub(0.62).mul(large).mul(0.45))).div(vec2(0.52, 0.17)).toVar();
        If(abs(q.x).lessThan(1).and(abs(q.y).lessThan(1)), () => {
          const pick = floor(picks[3].mul(15.99)).toVar();
          const spot = vec2(pick.mod(4).add(q.x.mul(0.5).add(0.5)).div(4), float(1).sub(floor(pick.div(4)).add(q.y.mul(-0.5).add(0.5)).mul(96 / 768)));
          decal.assign(texture(stencils(), spot, clamp(log2(w.mul(240)), 0, 5)).r.mul(smoothstep(0.36, 0.4, d)));
        });
      });
    });
    If(large.greaterThan(1.3).and(picks[3].lessThan(0.3)), () => {
      const along = fract(s.div(0.36)).sub(0.5).mul(0.36);
      const rivet = length(vec2(along, d.sub(0.17)));
      groove.assign(max(groove, line(abs(rivet.sub(0.026)), 0.007).mul(0.75)));
      lip.assign(max(lip, line(rivet, 0.02).mul(0.6)));
    });
    return vec4(groove, wash, lip, decal);
  }).setLayout(taking('armourPlating', 'vec4', { at: 'vec2', d: 'float', s: 'float', large: 'float', own: 'float', w: 'float' }));

  // What falls on the machine besides the dock's own lamps: a cool light from behind it on
  // either side, thrown by the floodlamps, that cuts it out of what it stands against; the
  // walls' meters, warm from the sides; and from under it what comes up off the coolant.
  const onMachine = Fn(([p, n, v, matt, head, rough, open]) => {
    const sum = vec3(0).toVar();
    const graze = float(1).sub(clamp(dot(n, v), 0, 1)).toVar();
    const sharp = graze.mul(graze).mul(rough.oneMinus()).toVar();
    const cold = glows.element(FIRST.floods).mul(RIM_LIGHT).toVar();
    for (const side of [-1, 1]) {
      const behind = clamp(dot(n, vec3(side * 0.78, 0.26, -0.57)).mul(1.1), 0, 1);
      // The rest of the machine is in the way of it on the sides of its limbs that face in.
      sum.addAssign(cold.mul(behind).mul(smoothstep(-3.5, 1, p.x.mul(side)).mul(0.85).add(0.15)).mul(matt.mul(1.1).add(sharp.mul(0.55))));
      const beside = clamp(dot(n, vec3(side * 0.9, -0.12, 0.42)), 0, 1);
      sum.addAssign(glows.element((side < 0 ? FIRST.left : FIRST.right) + 1).mul(SIDE_LIGHT).mul(beside.mul(beside)).mul(matt.add(sharp.mul(0.2))));
    }
    const below = clamp(n.y.mul(-0.8).add(n.z.mul(0.2)), 0, 1).mul(exp(p.y.max(0).div(-9)));
    sum.addAssign(mix(asLamp(midStop), asLamp(highStop), 0.6).mul(signals.bass.mul(0.8).add(0.12)).mul(below).mul(matt.add(head.mul(0.5))).mul(UNDER_LIGHT));
    return sum.mul(open.mul(open).mul(0.8).add(0.2)).mul(day.oneMinus());
  }).setLayout(taking('lightOnMachine', 'vec3', { p: 'vec3', n: 'vec3', v: 'vec3', matt: 'vec3', head: 'vec3', rough: 'float', open: 'float' }));

  // The colour of a surface of the dock, by what its mesh says of it. `plain` leaves out what
  // is too small to be seen in a reflection, and reads no picture of the dock.
  function surface({ plain = false } = {}) {
    return Fn(() => {
      const p = positionWorld;
      const n = normalize(normalWorld).toVar();
      const v = normalize(eye.sub(p)).toVar();
      const skin = attribute('skin', 'vec4');
      const make = attribute('make', 'vec4');
      const at = skin.xy.toVar();
      const w = length(fwidth(at)).mul(0.6).toVar();
      const edge = clamp(skin.z, 0, 1).toVar();
      const own = skin.w.toVar();
      const paint = int(floor(make.x.add(0.5))).toVar();
      // A plate of the machine's tells how large it is, and how far in from its edge a point is.
      const plated = make.y.lessThan(-0.01).toVar();
      const large = make.y.negate().toVar();
      const deep = float(1).sub(skin.z).mul(0.16).toVar();
      // Which way that grows, over the plate.
      const [ax, ay] = plain ? [vec2(1, 0), vec2(0, 1)] : [dFdx(at).toVar(), dFdy(at).toVar()];
      const [ex, ey] = plain ? [float(0), float(0)] : [dFdx(deep).toVar(), dFdy(deep).toVar()];
      const turn = ax.x.mul(ay.y).sub(ax.y.mul(ay.x)).toVar();
      const slope = vec2(ex.mul(ay.y).sub(ey.mul(ax.y)), ey.mul(ax.x).sub(ex.mul(ay.x))).div(select(abs(turn).lessThan(1e-9), float(1e-9), turn)).toVar();
      const open = mix(1, clamp(make.w, 0, 1), settled).toVar();
      const tone = tones.element(paint).toVar();
      const finish = finishes.element(paint).toVar();
      const matt = tone.rgb.toVar();
      const rough = tone.w.toVar();
      const metal = finish.x.toVar();
      const glow = vec3(0).toVar();
      const way = normalize(reflect(v.negate(), n)).toVar();
      const opens = length(fwidth(way)).add(0.04).toVar();
      const bent = plain ? float(0) : length(fwidth(n)).mul(0.55).toVar();
      const is = (which) => paint.equal(int(which));

      // The lamps, and what glows. In the light nothing does: what would be lit is painted.
      const filled = float(0).toVar();
      If(paint.greaterThanEqual(int(PAINT.meter)), () => {
        If(is(PAINT.meter), () => {
          const shown = vec4(0).toVar();
          If(p.z.lessThan(DOCK.far + 0.2), () => {
            const { count: columnsOf, step: apart, wide, low, high } = WALLMETER;
            const i = clamp(floor(p.x.div(apart).add(columnsOf / 2)), 0, columnsOf - 1).toVar();
            shown.assign(strip(p.x.sub(i.add(0.5 - columnsOf / 2).mul(apart)), wide, p.y.sub(low), high - low, columns.element(int(i)), w));
          }).Else(() => {
            shown.assign(strip(abs(p.x).sub((FIN.from + FIN.to) / 2), FIN.to - FIN.from, p.y.sub(FIN.low), FIN.high - FIN.low, finAt(p), w));
          });
          glow.assign(shown.rgb);
          filled.assign(shown.w);
        }).ElseIf(is(PAINT.eye), () => {
          glow.assign(mix(mix(asLamp(midStop), vec3(1), 0.22).mul(awake.mul(16)), highStop, day));
          filled.assign(awake);
        }).ElseIf(is(PAINT.lens), () => {
          const ring = smoothstep(0.3, 0.75, length(at)).oneMinus().mul(0.7).add(0.3);
          glow.assign(mix(mix(asLamp(midStop), vec3(1), 0.12).mul(max(awake.mul(7), select(make.z.greaterThan(2.5), float(1.1), float(0)))).mul(ring), midStop, day));
          filled.assign(awake);
        }).ElseIf(is(PAINT.vent), () => {
          glow.assign(mix(asLamp(highStop).mul(heat.mul(heat)).mul(4), highStop, day));
          filled.assign(heat);
        }).ElseIf(is(PAINT.bulb), () => {
          const warm = vec3(1, 0.86, 0.62);
          const lamp = select(make.z.greaterThan(1.5), warm.mul(guide(p.z).mul(16).add(0.07)), select(make.z.greaterThan(0.5), glows.element(FIRST.floods).mul(0.03), warm.mul(1.6)));
          glow.assign(mix(lamp, midStop, day));
          filled.assign(select(make.z.greaterThan(1.5), guide(p.z), float(0)));
        });
        matt.assign(mix(matt, glow, clamp(filled, 0, 1).mul(day)));
        glow.mulAssign(day.oneMinus());
      });

      // Stripes of warning, on what is broad enough to carry them.
      If(is(PAINT.caution).and(make.z.greaterThan(0.5)), () => {
        const soft = w.mul(1.6).add(0.01);
        const stripe = abs(fract(at.x.add(at.y).mul(1.35)).sub(0.5)).mul(2);
        const dark = smoothstep(float(0.5).sub(soft), float(0.5).add(soft), stripe);
        matt.assign(mix(matt, mix(vec3(0.02), vec3(0.32), day), dark.mul(mix(0.94, 0.75, day)).mul(smoothstep(0.08, 0.35, w).oneMinus().max(0.4))));
      });
      const joint = float(0).toVar();
      if (!plain) {
        If(make.y.greaterThan(0.05), () => {
          const cut = panels(at, make.y, own, w).toVar();
          joint.assign(cut.x.mul(smoothstep(0.3, 0.9, edge).oneMinus()));
          matt.mulAssign(cut.y.sub(0.5).mul(mix(0.34, 0.1, day)).add(1));
          rough.addAssign(cut.y.sub(0.5).mul(0.14));
          // A stencil here and there.
          If(cut.y.greaterThan(0.5).and(cut.y.lessThan(0.6)), () => {
            const pick = floor(cut.y.sub(0.5).mul(160)).toVar();
            const q = cut.zw.mul(vec2(0.72, 1.0)).div(vec2(0.62, 0.42)).toVar();
            If(abs(q.x).lessThan(1).and(abs(q.y).lessThan(1)), () => {
              const spot = vec2(pick.mod(4).add(q.x.mul(0.5).add(0.5)).div(4), float(1).sub(floor(pick.div(4)).add(q.y.mul(-0.5).add(0.5)).mul(96 / 768)));
              const ink = texture(stencils(), spot, clamp(log2(w.mul(190)), 0, 6)).r;
              matt.assign(mix(matt, mix(vec3(0.62, 0.6, 0.55), vec3(0.2), day), ink.mul(0.75)));
            });
          });
        });
        // A plate of the machine's: its lines, and paint laid on as a model's is, lighter at
        // the top of each plate and at its middle than at its foot and rim.
        If(plated, () => {
          const cut = plating(at, deep, dot(at, vec2(slope.y.negate(), slope.x)), large, own, w).toVar();
          // Its coats are deeper than those of the ironwork round it.
          matt.mulAssign(mix(select(is(PAINT.armour), vec3(0.5, 0.62, 0.68), vec3(0.8)), vec3(1), day));
          const upper = clamp(at.y.div(large), -1, 1).mul(0.3);
          const heart = smoothstep(0, 0.65, deep).mul(0.24).sub(0.16);
          matt.mulAssign(upper.add(heart).add(1).mul(hash11(own.mul(71)).sub(0.5).mul(0.12).add(1)));
          matt.assign(mix(matt, matt.mul(vec3(0.3, 0.32, 0.36)), cut.y.mul(0.55)));
          matt.assign(mix(matt, mix(vec3(0.55, 0.54, 0.5), vec3(0.2), day), cut.w.mul(0.7)));
          matt.mulAssign(cut.z.mul(0.45).add(1));
          joint.assign(cut.x);
          rough.addAssign(cut.y.mul(0.2));
          // The rubbed line along its very edge.
          const rubbed = smoothstep(0.012, w.mul(1.2).max(0.05), deep).oneMinus();
          matt.assign(mix(matt, matt.mul(1.55).add(0.035), rubbed.mul(mix(0.5, 0.2, day))));
        });
        // The large figures: on the machine's shoulders its own number.
        If(is(PAINT.bone).and(make.z.greaterThan(0.5)), () => {
          const digit = select(at.x.lessThan(0), float(8), float(1)).toVar();
          const q = vec2(abs(at.x).sub(0.56).mul(sign(at.x)).div(0.46), at.y.div(0.52)).toVar();
          If(abs(q.x).lessThan(1).and(abs(q.y).lessThan(1)), () => {
            const spot = vec2(digit.mod(5).add(q.x.mul(0.5).add(0.5)).mul(204 / 1024), float(1).sub(floor(digit.div(5)).add(q.y.mul(-0.5).add(0.5)).mul(192 / 768).add(0.5)));
            matt.assign(mix(matt, vec3(0.03), texture(stencils(), spot, clamp(log2(w.mul(190)), 0, 6)).r.mul(0.9)));
          });
        });
        // Wear: paint chipped along the edges down to bright metal, streaks run down from
        // above, and grime where the coolant has stood.
        const place = vec3(at.mul(1.0), own.mul(61)).toVar();
        const coarse = mx_noise_float(place.mul(0.9)).toVar();
        const fine = mx_noise_float(place.mul(vec3(5.3, 5.3, 1))).toVar();
        const dark = day.oneMinus();
        const chip = smoothstep(0.62, 0.74, edge.mul(0.62).add(coarse.mul(0.28)).add(fine.mul(0.34))).mul(finish.y).mul(dark).mul(smoothstep(0.03, 0.11, w).mul(0.8).oneMinus()).mul(select(plated, smoothstep(0.02, 0.07, deep).oneMinus().mul(smoothstep(0.1, 0.35, coarse)).mul(0.8), float(1))).toVar();
        const upright = smoothstep(0.35, 0.75, abs(n.y)).oneMinus();
        const run = mx_noise_float(vec2(at.x.mul(2.3).add(own.mul(83)), at.y.mul(0.16))).mul(0.6).add(mx_noise_float(vec2(at.x.mul(7.1), at.y.mul(0.3).add(own.mul(37)))).mul(0.4));
        const streak = smoothstep(0.02, 0.5, run).mul(upright).mul(dark).mul(select(plated, float(0.4), float(1))).toVar();
        matt.mulAssign(streak.mul(-0.5).add(1).mul(coarse.mul(mix(0.24, 0.03, day)).add(1)));
        rough.addAssign(streak.mul(0.12).add(fine.mul(0.05).mul(dark)));
        matt.assign(mix(matt, vec3(0.3, 0.3, 0.29), chip));
        metal.assign(mix(metal, 0.85, chip));
        rough.assign(mix(rough, 0.3, chip));
        // A lighter line where an edge has been rubbed.
        matt.mulAssign(edge.mul(edge).mul(mix(0.3, 0.12, day)).add(1));
      }
      // Wet up to where the coolant has splashed.
      const wet = smoothstep(0.1, 2.1, p.y.add(mx_noise_float(vec2(p.x.add(p.z).mul(0.8), 3.1)).mul(0.6))).oneMinus().mul(select(p.z.lessThan(26), float(1), float(0))).toVar();
      matt.mulAssign(wet.mul(mix(-0.55, -0.2, day)).add(1));
      rough.assign(mix(clamp(rough, 0.08, 1), 0.16, wet.mul(0.8)));
      matt.assign(mix(matt, matt.mul(mix(select(plated, float(0.24), float(0.1)), 0.32, day)), joint));
      open.mulAssign(joint.mul(-0.6).add(1));

      // Where the surface turns within a pixel, as on a far edge, its glint is spread out.
      rough.assign(max(rough, bent).min(1));
      const head = mix(vec3(0.045), matt, metal).toVar();
      const light = plain ? dim(p, n, matt.mul(metal.mul(-0.6).add(1)), open) : lit(p, n, v, matt.mul(metal.oneMinus()), head, clamp(rough, 0.08, 1), open);
      const answer = light.mul(select(is(PAINT.meter), mix(0.12, 1, day), float(1))).toVar();
      // The lamps nearest: the strip on the fin beside, and the guide lamps along the quay.
      const near = finAt(p.add(vec3(0, 0, 0.6))).toVar();
      const fin = float(DOCK.first + DOCK.bay / 2).sub(floor(float(DOCK.first + DOCK.bay / 2 + 0.6).sub(p.z.add(1.2)).div(DOCK.bay)).mul(DOCK.bay)).sub(0.3);
      const top = near.x.mul(FIN.high - FIN.low).add(FIN.low).toVar();
      const toStrip = vec3(float(16.7).sub(abs(p.x)).mul(select(p.x.lessThan(0), float(-1), float(1))), clamp(p.y, FIN.low, top).sub(p.y), fin.sub(p.z)).toVar();
      const beside = dot(toStrip, toStrip).toVar();
      const falls = clamp(dot(n, toStrip.div(sqrt(beside.max(1e-3)))).mul(0.7).add(0.3), 0, 1).div(beside.add(0.5)).mul(smoothstep(0.02, 0.12, near.x)).mul(select(p.z.lessThan(DOCK.far + 1), float(0), float(1)));
      answer.addAssign(matt.add(head.mul(0.4)).mul(meterTone(clamp(p.y.sub(FIN.low).div(FIN.high - FIN.low), 0, 1))).mul(falls).mul(select(is(PAINT.meter), float(0), float(1.7))).mul(open.mul(0.7).add(0.3)));
      const inwards = float(DOCK.basin - 0.4).sub(abs(p.x));
      const toGuide = inwards.mul(inwards).add(p.y.sub(1.35).pow(2)).toVar();
      answer.addAssign(matt.add(0.02).mul(vec3(1, 0.95, 0.85)).mul(guide(p.z)).mul(day.oneMinus()).mul(float(2.4).div(toGuide.add(0.35))).mul(open));
      if (!plain) {
        // What polished metal shows of the dock.
        If(is(PAINT.chrome), () => {
          answer.addAssign(dockAlong(p.add(n.mul(0.05)), way, opens).mul(head).mul(open.mul(0.5).add(0.5)));
        });
      }
      If(plated, () => { answer.addAssign(onMachine(p, n, v, matt.mul(metal.mul(-0.7).add(1)), head, clamp(rough, 0.08, 1), open)); });
      answer.addAssign(glow);
      // In a picture taken to be mirrored the air is added by whatever mirrors it.
      return plain ? vec4(min(answer, vec3(60)), 1) : vec4(finished(answer, p, select(plated, float(VEIL), float(1))), 1);
    })();
  }

  // ---- what is mirrored ----------------------------------------------------------------

  const target = ([width, height]) => new RenderTarget(width, height, { type: HalfFloatType, magFilter: LinearFilter, minFilter: LinearMipmapLinearFilter, generateMipmaps: true });
  const views = { left: target(VIEW.wall), right: target(VIEW.wall), end: target(VIEW.end), giant: target(VIEW.end) };
  const long = DOCK.near - DOCK.far;
  const tall = DOCK.roof - LOWEST;
  const square = (width, x, y, z, wayX, wayZ, reach) => {
    const camera = new OrthographicCamera(-width / 2, width / 2, tall / 2, -tall / 2, 0.1, reach);
    camera.position.set(x, y, z);
    camera.lookAt(x + wayX, y, z + wayZ);
    camera.updateMatrixWorld();
    return camera;
  };
  const halfway = LOWEST + tall / 2;
  const cameras = {
    left: square(long, 0, halfway, (DOCK.near + DOCK.far) / 2, -1, 0, 24),
    right: square(long, 0, halfway, (DOCK.near + DOCK.far) / 2, 1, 0, 24),
    end: square(DOCK.wall * 2, 0, halfway, -55, 0, -1, 14),
    giant: square(DOCK.wall * 2, 0, halfway, -30, 0, -1, 26),
  };

  // What is seen of the dock from inside it at `o` along `along`, to a ray `spread` wide a
  // unit on.
  const dockAlong = Fn(([o, along, spread]) => {
    const d = select(abs(along).lessThan(vec3(1e-4)), vec3(1e-4), along).toVar();
    const side = select(d.x.greaterThan(0), float(STANDS.wall), float(-STANDS.wall)).sub(o.x).div(d.x).max(0).toVar();
    const end = select(d.z.lessThan(0), float(STANDS.end), float(DOCK.near)).sub(o.z).div(d.z).max(0).toVar();
    const roof = select(d.y.greaterThan(0), float(37).sub(o.y).div(d.y), float(1e4)).max(0).toVar();
    const t = min(min(side, end), roof).toVar();
    const p = o.add(d.mul(t)).toVar();
    const high = clamp(float(DOCK.roof).sub(p.y).div(tall), 0.004, 0.996);
    const wide = spread.mul(t);
    const finer = clamp(log2(wide.mul(VIEW.wall[0] / long).max(1)), 0, 6).toVar();
    const seen = vec3(0).toVar();
    If(side.lessThanEqual(t), () => {
      If(d.x.lessThan(0), () => {
        seen.assign(texture(views.left.texture, vec2(float(DOCK.near).sub(p.z).div(long), high), finer).rgb);
      }).Else(() => {
        seen.assign(texture(views.right.texture, vec2(p.z.sub(DOCK.far).div(long), high), finer).rgb);
      });
    }).ElseIf(roof.lessThanEqual(t), () => {
      // The roof is dark but for the floodlamps under it, and ribbed by its trusses.
      const rib = smoothstep(0.32, 0.4, abs(fract(p.z.div(DOCK.bay)).sub(0.5)));
      const off = min(length(vec2(abs(p.x).sub(14), p.z.add(6))), length(vec2(abs(p.x).sub(14), p.z.add(27))));
      seen.assign(glows.element(FIRST.floods).mul(rib.mul(0.0006).add(0.0002)).add(glows.element(FIRST.floods).mul(exp(off.mul(-0.55)).mul(0.012))).add(vec3(0.75).mul(day)));
    }).ElseIf(d.z.lessThan(0), () => {
      seen.assign(texture(views.end.texture, vec2(p.x.div(DOCK.wall * 2).add(0.5), high), finer).rgb);
    }).Else(() => {
      // Behind the eye: the dock's doors, with a row of tall windows in them, pale with
      // whatever the floodlamps are doing and lit up from the foot by a band each.
      const i = clamp(floor(p.x.div(DOCK.wall * 2).add(0.5).mul(DOORS)), 0, DOORS - 1).toVar();
      const u = p.x.div(DOCK.wall * 2).add(0.5).mul(DOORS).sub(i).sub(0.5).toVar();
      const bar = columns.element(int(i.add(0.5).mul(WALLMETER.count / DOORS))).toVar();
      const soft = wide.mul(DOORS / (DOCK.wall * 2)).mul(0.5).add(0.13).toVar();
      const above = (y) => smoothstep(wide.add(1.4).negate(), wide.add(1.4), p.y.sub(y));
      const shape = smoothstep(float(0.2).sub(soft), float(0.2).add(soft), abs(u)).oneMinus().mul(above(3)).mul(above(33).oneMinus());
      const full = above(bar.x.mul(30).add(3)).oneMinus().mul(smoothstep(0.02, 0.1, bar.x));
      const pale = glows.element(FIRST.floods).mul(0.002).add(stops[0].mul(0.12));
      seen.assign(mix(pale, meterTone(p.y.sub(3).div(30)).mul(LAMP_GLOW * 0.4), full).mul(shape).add(mix(vec3(0.004, 0.006, 0.007), vec3(0.42), day)));
    });
    // The machine stands in front of the far end, where the ray passes its place.
    const before = float(STANDS.giant).sub(o.z).div(d.z).toVar();
    If(d.z.lessThan(0).and(before.greaterThan(0)).and(before.lessThan(t)), () => {
      const q = o.add(d.mul(before)).toVar();
      const body = texture(views.giant.texture, vec2(q.x.div(DOCK.wall * 2).add(0.5), clamp(float(DOCK.roof).sub(q.y).div(tall), 0.004, 0.996)), finer).toVar();
      seen.assign(seen.mul(body.w.oneMinus()).add(body.rgb));
    });
    return throughMirrored(seen, o, p, float(1));
  }).setLayout(taking('dockAlong', 'vec3', { o: 'vec3', along: 'vec3', spread: 'float' }));

  // Takes the pictures: `twins` holds what is drawn in each, by the view's name.
  const clearing = new Color();
  function picture(renderer, twins) {
    const was = renderer.getRenderTarget();
    const mrt = renderer.getMRT();
    const alpha = renderer.getClearAlpha();
    renderer.getClearColor(clearing);
    renderer.setMRT(null);
    renderer.setClearColor(0x000000, 0);
    for (const name of Object.keys(views)) {
      renderer.setRenderTarget(views[name]);
      renderer.render(twins[name], cameras[name]);
    }
    renderer.setRenderTarget(was);
    renderer.setMRT(mrt);
    renderer.setClearColor(clearing, alpha);
  }

  return { state, rams, drive, ask, lit, dim, throughAir, finished, surface, dockAlong, picture, meterTone, asLamp, columns, fins, glows, guide, awake, heat, tones, views };
}

// The dock is kept for as long as the page is open, as the pool hall is: things in the scene
// outlive a change of look. `s` is any part of a look's shared context.
let dock = null;
export const dockOf = (s) => {
  dock ??= createDock(s);
  return dock;
};
