// A little sailing boat, out on the lagoon by itself: a fat clinker hull with a goose's neck
// and head for a prow, one square sail, and a rubber duck in a cap at the tiller. The device
// on its sail is the ridge itself, its newest rows drawn as lines one behind another, so it
// flies the sound it is sailing over. It is painted in flat tones, as the land round it is.
//
// It has no body to be thrown by: it is too heavy to toss, and goes round a course of its
// own, riding up and down what it meets, bow and stern, and leaning as it goes. What is
// afloat in its way is pushed aside.
import { BoxGeometry, BufferAttribute, BufferGeometry, CatmullRomCurve3, ConeGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicNodeMaterial, Quaternion, SphereGeometry, Vector3 } from 'three/webgpu';
import { Fn, Loop, abs, attribute, clamp, cos, dot, float, fract, fwidth, int, max, mix, normalWorld, normalize, positionGeometry, select, sin, smoothstep, uniform, vec3 } from 'three/tsl';
import { mx_noise_float } from '../lib/noise.js';
import { heightAt } from '../lib/object-kit.js';
import { duckGeometry } from './ducks.js';

// Its paint by day.
const HULL = '#d3315f';
const RIM = '#fff0d2';
const WOOD = '#b87a45';
const PLANK = '#e0ae72';
const NECK = '#fffaf0';
const BILL = '#ff9d1e';
const NAVY = '#1c2f63';
const EYE = '#14142a';
const CLOTH = '#fff3d6';
// The foam round it, by day and by night.
const FOAM = ['#f6fcff', '#cfe6ff'];
// What night leaves of a colour by day, red, green and blue; and what the half lit and the
// shaded side of a thing keep of it.
const NIGHT = [0.17, 0.24, 0.5];
const HALF_LIT = [0.66, 0.55, 0.66];
const SHADED = [0.36, 0.29, 0.46];

// The boat's size, in world units to each of its own: its hull is 4.4 of those long, from
// -2.2 at the stern to 2.2 at the stem, and floats with the water at 0.
const SIZE = 0.7;
const LONG = 2.2;
const BEAM = 0.92;
const KEEL = -0.5;
const SIDE = 0.56;
// How thick its sides are, as a share of its beam, and the height of the boards in it.
const THICK = 0.13;
const BOARDS = 0.12;
// How many planks there are to a side.
const STRAKES = 4;
// The hull's steps along and round.
const FINE = [26, 18];
// The mast: where it stands and how high it is; the sail's half width at its head and foot,
// and the heights of those; how deep it bellies, and how far it is let swing either way.
const MAST = { at: 0.2, high: 4.3 };
const SAIL = { head: 1.25, foot: 1.6, top: 3.95, bottom: 1.25, belly: 0.62, swings: 0.95 };
// The rows drawn on the sail: how many, how many rows of the ridge apart, how high a level of
// 1 stands, and half a line's width, both as shares of the sail's height.
const LINES = 7;
const EVERY = 3;
const TALL = 0.3;
const INK = 0.011;
// How many points of a row its line on the sail is drawn through.
const POINTS = 44;

// The course: the middle of it and how far it goes either way, in world units, and the
// seconds a round takes. It keeps clear of the rocks and the stacks.
const COURSE = { x: 0, z: -13.5, wide: 10.5, deep: 8.5, round: 64 };
// How quickly it follows the water up and down and leans with it, a second, how far it leans
// with the slope, and how far under the water its middle may ever be.
const RISES = 5.5;
const LEANS = 4;
const LEAN = 0.75;
const DROWNS = 0.35;
// How far it rocks by itself, in radians, and the seconds a rock takes.
const ROCK = 0.05;
const ROCKS_IN = 3.1;
// How far from its middle, as a share of its length, what is afloat is pushed away, and how hard.
const CLEARS = 0.75;
const PUSHES = 26;
// How quickly the sail swings over and fills, and the boat grows into the scene, a second.
const TRIMS = 1.6;
const GROWS = 2.5;

const linear = (hex) => [1, 3, 5].map((i) => {
  const v = parseInt(hex.slice(i, i + 2), 16) / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
});

// ---- its shape ---------------------------------------------------------------------------

// A part as loose triangles with a colour, unless it has colours already, and `plank`, how
// many planks up from the keel each point is, or -1 where there are none.
function dressed(geometry, hex, plank = null) {
  const part = geometry.index ? geometry.toNonIndexed() : geometry;
  if (part !== geometry) geometry.dispose();
  const n = part.attributes.position.count;
  if (!part.attributes.color) {
    const colour = linear(hex);
    part.setAttribute('color', new BufferAttribute(Float32Array.from({ length: n * 3 }, (_, i) => colour[i % 3]), 3));
  }
  part.setAttribute('plank', new BufferAttribute(plank ?? new Float32Array(n).fill(-1), 1));
  return part;
}

// The parts as one geometry.
function joined(parts) {
  const whole = new BufferGeometry();
  for (const [name, size] of [['position', 3], ['normal', 3], ['color', 3], ['plank', 1]]) {
    const all = new Float32Array(parts.reduce((n, part) => n + part.attributes[name].array.length, 0));
    let from = 0;
    for (const part of parts) {
      all.set(part.attributes[name].array, from);
      from += part.attributes[name].array.length;
    }
    whole.setAttribute(name, new BufferAttribute(all, size));
  }
  for (const part of parts) part.dispose();
  return whole;
}

// A skin over a grid of points, `at(i, j)` with each from 0 to 1, in `across` steps by
// `down`. `flip` turns its faces to look the other way.
function skin(across, down, at, { flip = false, plankAt = null } = {}) {
  const position = [];
  const index = [];
  const planks = [];
  for (let i = 0; i <= across; i++) {
    for (let j = 0; j <= down; j++) {
      position.push(...at(i / across, j / down));
      planks.push(plankAt ? plankAt(j / down) : -1);
    }
  }
  const n = down + 1;
  for (let i = 0; i < across; i++) {
    for (let j = 0; j < down; j++) {
      const [a, b, c, d] = [i * n + j, (i + 1) * n + j, (i + 1) * n + j + 1, i * n + j + 1];
      index.push(...(flip ? [a, c, b, a, d, c] : [a, b, c, a, c, d]));
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return { geometry, plank: Float32Array.from(index, (i) => planks[i]) };
}

// The hull `t` of the way from stern to stem: its half width, and the heights of its rim and
// its keel.
export function hullAt(t) {
  const share = t < 0.42 ? 0.7 + 0.3 * Math.sin((t / 0.42) * (Math.PI / 2)) : Math.max(Math.cos(((t - 0.42) / 0.58) * (Math.PI / 2)), 0) ** 0.75;
  return {
    wide: BEAM * Math.max(share, 0.03),
    rim: SIDE + 1.87 * Math.max(t - 0.45, 0) ** 2 + 1.8 * Math.max(0.35 - t, 0) ** 2,
    keel: KEEL + 2.25 * Math.max(t - 0.55, 0) ** 2 + 1.5 * Math.max(0.3 - t, 0) ** 2,
  };
}
const alongAt = (t) => (t - 0.5) * 2 * LONG;

// A point of the hull `t` along and `g` of the way round it, from one rim under the keel to
// the other; `within` for its inside, a side's thickness in and no lower than the boards.
function hullPoint(t, g, within = false) {
  const { wide, rim, keel } = hullAt(t);
  const turn = g * Math.PI;
  const out = Math.sign(Math.cos(turn)) * Math.abs(Math.cos(turn)) ** 0.62;
  const low = rim - (rim - keel) * Math.max(Math.sin(turn), 0) ** 0.9;
  if (!within) return [out * wide, low, alongAt(t)];
  return [out * Math.max(wide - BEAM * THICK, 0.01), Math.max(low, BOARDS), alongAt(t) - (t - 0.5) * 0.16];
}

// A tube along `points`, all in the plane x = 0, as thick at each step as `radii` say.
function stem(points, radii, hex) {
  const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)));
  const at = new Vector3();
  const way = new Vector3();
  const { geometry } = skin(20, 14, (t, g) => {
    curve.getPoint(t, at);
    curve.getTangent(t, way);
    const place = t * (radii.length - 1);
    const i = Math.min(Math.floor(place), radii.length - 2);
    const r = radii[i] + (radii[i + 1] - radii[i]) * (place - i);
    const turn = g * Math.PI * 2;
    return [Math.cos(turn) * r, at.y + Math.sin(turn) * r * way.z, at.z - Math.sin(turn) * r * way.y];
  }, { flip: true });
  return dressed(geometry, hex);
}

const ball = (at, scale, hex) => dressed(new SphereGeometry(1, 20, 14).scale(...scale).translate(...at), hex);
const pole = (radius, long, hex) => dressed(new CylinderGeometry(radius * 0.8, radius, long, 10), hex);
const plankOf = (size, at, hex, tip = 0) => dressed(new BoxGeometry(...size).rotateX(tip).translate(...at), hex);

function boatGeometry() {
  const outer = skin(...FINE, (t, g) => hullPoint(t, g), { plankAt: (g) => (1 - Math.abs(g - 0.5) * 2) * STRAKES });
  const inner = skin(...FINE, (t, g) => hullPoint(t, g, true), { flip: true });
  // The rim: a band laid over the edge of both, a little proud of them.
  const rims = [0, 1].map((side) => skin(FINE[0], 4, (t, g) => {
    const [x, y, z] = hullPoint(t, side);
    const [u, , w] = hullPoint(t, side, true);
    const s = side ? -1 : 1;
    return [
      [x + 0.05 * s, y - 0.1, z], [x + 0.05 * s, y + 0.06, z], [(x + u) / 2, y + 0.08, (z + w) / 2],
      [u - 0.02 * s, y + 0.06, w], [u - 0.02 * s, y - 0.1, w],
    ][Math.round(g * 4)];
  }, { flip: side === 0 }).geometry);
  // The flat stern, closing the hull.
  const stern = skin(1, FINE[1], (t, g) => {
    const p = hullPoint(0, g);
    return t ? [0, hullAt(0).rim, p[2]] : p;
  }, { flip: true }).geometry;
  const bow = hullAt(1).rim;
  // The duck that sails it, and the cap it wears.
  const mate = (geometry) => geometry.scale(0.34, 0.34, 0.34).translate(0, BOARDS + 0.42, -1.28);
  return joined([
    dressed(outer.geometry, HULL, outer.plank),
    dressed(inner.geometry, PLANK),
    ...rims.map((rim) => dressed(rim, RIM)),
    dressed(stern, HULL),
    // The goose: its neck rising out of the stem, a collar, its head, bill and eyes.
    stem([[0, bow - 0.75, LONG - 0.35], [0, bow - 0.1, LONG + 0.02], [0, bow + 0.65, LONG + 0.1], [0, bow + 1.15, LONG + 0.16], [0, bow + 1.42, LONG + 0.42]], [0.2, 0.25, 0.17, 0.15, 0.17], NECK),
    ball([0, bow + 0.12, LONG + 0.05], [0.29, 0.09, 0.29], NAVY),
    ball([0, bow + 1.45, LONG + 0.48], [0.24, 0.23, 0.31], NECK),
    dressed(new ConeGeometry(0.15, 0.55, 14).rotateX(Math.PI / 2 + 0.14).translate(0, bow + 1.38, LONG + 0.98), BILL),
    ball([0.2, bow + 1.54, LONG + 0.62], [0.045, 0.055, 0.045], EYE),
    ball([-0.2, bow + 1.54, LONG + 0.62], [0.045, 0.055, 0.045], EYE),
    // Its tail, curling up over the stern.
    stem([[0, SIDE - 0.1, 0.12 - LONG], [0, SIDE + 0.35, -LONG - 0.12], [0, SIDE + 0.72, -LONG - 0.08], [0, SIDE + 0.95, -LONG - 0.32]], [0.2, 0.2, 0.14, 0.01], NECK),
    // The mast, the bench it is stepped in and another, and the tiller.
    pole(0.085, MAST.high, WOOD).translate(0, MAST.high / 2, MAST.at),
    ball([0, MAST.high, MAST.at], [0.12, 0.12, 0.12], BILL),
    plankOf([BEAM * 1.75, 0.07, 0.3], [0, SIDE * 0.72, MAST.at], WOOD),
    plankOf([BEAM, 0.07, 0.3], [0, SIDE * 0.72, 1.05], WOOD),
    plankOf([0.06, 0.06, 0.7], [0.32, SIDE + 0.2, -1.95], WOOD, 0.2),
    dressed(mate(duckGeometry()), null),
    dressed(mate(new CylinderGeometry(0.44, 0.38, 0.24, 16).rotateX(-0.12).translate(0, 1.62, 0.56)), NAVY),
    dressed(mate(new CylinderGeometry(0.36, 0.36, 0.05, 16).scale(1, 1, 0.8).translate(0, 1.5, 0.95)), EYE),
  ]);
}

// The sail as a flat sheet, 1 across and 1 high, which its shader hangs and fills, and the
// two yards it is stretched between.
const clothGeometry = () => skin(24, 16, (u, v) => [u, v, 0]).geometry;
const yardGeometry = () => joined([
  pole(0.06, SAIL.head * 2 + 0.3, WOOD).rotateZ(Math.PI / 2).translate(0, SAIL.top, 0.1),
  pole(0.05, SAIL.foot * 2 + 0.2, WOOD).rotateZ(Math.PI / 2).translate(0, SAIL.bottom, 0.1),
]);

// The foam it sits in: a band round the hull at the water, heaped at the stem and trailing
// off astern. `band` is how far out across it a point is, and how far about it, 0 to 1.
const BAND = [72, 5];
function foamGeometry() {
  const { geometry } = skin(...BAND, (t, out) => {
    const turn = t * Math.PI * 2;
    const along = Math.cos(turn);
    const side = Math.sin(turn);
    const at = (along + 1) / 2;
    const reach = 0.3 + 0.3 * at ** 3 + 0.75 * (1 - at) ** 2;
    const hull = Math.min(hullAt(at).wide * 0.95, Math.abs(side) * BEAM * 1.6);
    return [
      Math.sign(side) * hull + side * reach * out,
      0.26 * (1 - out) ** 0.7 * (0.6 + 0.7 * at ** 4) - 0.1 * out,
      alongAt(at) * 0.98 + along * reach * out * (along < 0 ? 1.7 : 0.7),
    ];
  });
  const band = [];
  for (let i = 0; i <= BAND[0]; i++) for (let j = 0; j <= BAND[1]; j++) band.push(j / BAND[1], i / BAND[0]);
  geometry.setAttribute('band', new BufferAttribute(new Float32Array(band), 2));
  return geometry;
}

// ---- its course --------------------------------------------------------------------------

// Where the boat is `clock` seconds in, and `yaw`, the angle about the upright that turns
// something facing +z to face the way it goes: round a long loop that wanders a little.
export function courseAt(clock) {
  const at = (when) => {
    const turn = (when / COURSE.round) * Math.PI * 2;
    return [
      COURSE.x + COURSE.wide * (Math.sin(turn) + 0.12 * Math.sin(turn * 3 + 1)),
      COURSE.z + COURSE.deep * (Math.cos(turn) + 0.12 * Math.sin(turn * 2)),
    ];
  };
  const [x, z] = at(clock);
  const [nextX, nextZ] = at(clock + 0.2);
  return { x, z, yaw: Math.atan2(nextX - x, nextZ - z) };
}

// How the sail is set for a boat heading `yaw` in a wind that blows away from the camera: how
// far it is `swung` from square across, and whether it `fills` forward (1) or aback (-1).
export function trimAt(yaw) {
  const wind = Math.atan2(Math.sin(Math.PI - yaw), Math.cos(Math.PI - yaw));
  const fills = Math.abs(wind) <= Math.PI / 2 ? 1 : -1;
  const swung = fills > 0 ? wind : wind - Math.sign(wind) * Math.PI;
  return { swung: Math.min(Math.max(swung, -SAIL.swings), SAIL.swings), fills };
}

// A hard edge where `value` passes `at`, a pixel or so wide.
const cut = (value, at) => {
  const soft = max(fwidth(value), 0.002);
  return smoothstep(float(at).sub(soft), float(at).add(soft), value);
};

export default {
  name: 'boat',
  most: 1,
  needs: 'surface',
  chance: 0.35,
  build: (o) => {
    const { world, time, ridge } = o;
    const day = o.shared.light;
    const sun = o.light.direction;
    const toSun = normalize(vec3(sun.x, sun.y, sun.z));
    // A colour in three flat tones, by day or by night, through the scene's air.
    const toned = (colour, n) => {
      const facing = dot(n, toSun).toVar();
      const tone = mix(mix(vec3(...SHADED), vec3(...HALF_LIT), cut(facing, -0.12)), vec3(1), cut(facing, 0.36));
      const lit = colour.mul(tone).mul(mix(vec3(...NIGHT), vec3(1), day));
      return o.air ? o.air(lit) : lit;
    };

    const wood = new MeshBasicNodeMaterial();
    wood.colorNode = Fn(() => {
      // The edge of each plank over the one below.
      const plank = attribute('plank', 'float');
      const seam = cut(abs(fract(plank).sub(0.5)).toVar(), 0.455).mul(select(plank.greaterThan(0.6).and(plank.lessThan(STRAKES - 0.4)), 1, 0));
      return toned(attribute('color', 'vec3').mul(mix(1, 0.55, seam)), normalize(normalWorld));
    })();
    const hull = new Mesh(boatGeometry(), wood);
    const yards = new Mesh(yardGeometry(), wood);

    // The sail: narrower at its head, bellied by the wind. `filled` is `fills`, eased.
    const filled = uniform(1);
    const cloth = new MeshBasicNodeMaterial({ side: DoubleSide });
    const on = positionGeometry.xy;
    const bellied = sin(on.x.mul(Math.PI)).mul(sin(on.y.mul(Math.PI)));
    const flutter = sin(on.x.mul(7).add(on.y.mul(5)).add(time.mul(6.5))).mul(0.12).add(1);
    const half = mix(float(SAIL.foot), float(SAIL.head), on.y);
    cloth.positionNode = vec3(on.x.sub(0.5).mul(2).mul(half), mix(float(SAIL.bottom), float(SAIL.top), on.y), bellied.mul(flutter).mul(SAIL.belly).mul(filled).add(0.1));
    // A row's level at `a` across the sail, from the nearest three of a few points along it,
    // blended so that its line has no corners.
    const levelOn = (a, row) => {
      const place = a.mul(POINTS).toVar();
      const nearest = place.add(0.5).floor().toVar();
      const off = place.sub(nearest).toVar();
      const at = (step) => ridge.levelAt(nearest.add(step).div(POINTS), row);
      const before = float(0.5).sub(off).pow(2).mul(0.5);
      const after = float(0.5).add(off).pow(2).mul(0.5);
      return at(-1).mul(before).add(at(0).mul(float(0.75).sub(off.mul(off)))).add(at(1).mul(after));
    };
    cloth.colorNode = Fn(() => {
      const u = on.x.toVar();
      const v = on.y.toVar();
      const inside = clamp(u.sub(0.13).div(0.74), 0, 1).toVar();
      const calm = smoothstep(0, 0.12, inside).mul(smoothstep(0, 0.12, inside.oneMinus())).toVar();
      const ink = float(0).toVar();
      // From the furthest row to the live one, each hiding those behind it.
      Loop({ start: int(0), end: int(LINES), type: 'int', condition: '<' }, ({ i }) => {
        const row = int(LINES - 1).sub(i).mul(EVERY).toVar();
        const level = levelOn(inside, row).toVar();
        const lean = levelOn(inside.add(0.01).min(1), row).sub(level).mul(TALL / 0.01).toVar();
        const foot = float(0.7).sub(float(i).mul(0.5 / (LINES - 1)));
        // How far over the line the point is, measured square to it.
        const over = v.sub(foot).sub(level.mul(calm).mul(TALL)).div(lean.mul(lean).mul(0.6).add(1).sqrt()).toVar();
        ink.mulAssign(smoothstep(-0.004, 0.004, over));
        ink.assign(max(ink, smoothstep(INK - 0.004, INK + 0.004, abs(over)).oneMinus()));
      });
      ink.mulAssign(smoothstep(0, 0.012, inside).mul(smoothstep(0, 0.012, inside.oneMinus())));
      // A hem all round, and the seams of its cloths.
      const hem = max(cut(abs(u.sub(0.5)), 0.465), cut(abs(v.sub(0.5)), 0.465)).toVar();
      const seam = cut(abs(fract(u.mul(4)).sub(0.5)), 0.488).mul(0.12).mul(hem.oneMinus());
      const base = mix(mix(vec3(...linear(CLOTH)), vec3(...linear(HULL)), hem), vec3(...linear(WOOD)), seam);
      // Thin cloth is lit through, so it is never quite dark: most of it takes the light.
      const taken = abs(u.sub(0.5)).mul(1.1).add(v.oneMinus().mul(0.35)).oneMinus().clamp(0, 1).mul(0.55);
      return toned(mix(base, vec3(...linear(NAVY)), ink), normalize(mix(normalize(normalWorld), toSun, taken)));
    })();
    const sail = new Mesh(clothGeometry(), cloth);

    // The foam, in lumps that come and go.
    const surf = new MeshBasicNodeMaterial({ side: DoubleSide });
    const band = attribute('band', 'vec2');
    const about = band.y.mul(Math.PI * 2);
    const lumps = mx_noise_float(vec3(cos(about).mul(2.6), sin(about).mul(2.6), time.mul(0.9))).mul(0.5).add(0.5);
    surf.colorNode = Fn(() => {
      const white = mix(vec3(...linear(FOAM[1])), vec3(...linear(FOAM[0])), day);
      const shown = white.mul(mix(vec3(0.72, 0.83, 0.97), vec3(1), cut(lumps.mul(0.9).sub(band.x), 0.02)));
      return o.air ? o.air(shown) : shown;
    })();
    surf.opacityNode = cut(lumps.mul(1.15).sub(band.x), -0.12);
    surf.alphaTest = 0.5;
    const foam = new Mesh(foamGeometry(), surf);

    const rig = new Group();
    rig.position.z = MAST.at;
    rig.add(sail, yards);
    const object = new Group();
    object.add(hull, rig, foam);
    object.traverse((part) => { part.frustumCulled = false; });

    const shade = world.shadow();
    const upright = new Vector3(0, 1, 0);
    const tip = new Vector3(0, 1, 0);
    const slope = new Vector3(0, 1, 0);
    const heading = new Quaternion();
    let count = 0;
    let shown = 0;
    let clock = 0;
    let height = null;
    let { swung, fills } = trimAt(courseAt(0).yaw);

    // Pushes what floats out of the way of the boat at `x`, `z`.
    function clear({ x, z }, dt) {
      const reach = LONG * 2 * SIZE * CLEARS;
      for (const body of world.bodies) {
        if (!body.live || body.sunk || !body.buoyant) continue;
        const dx = body.x - x;
        const dz = body.z - z;
        const far = Math.max(Math.hypot(dx, dz), 0.1);
        const room = reach + body.radius;
        if (far >= room) continue;
        const push = (PUSHES * (1 - far / room) * dt) / far;
        body.vx += dx * push;
        body.vz += dz * push;
      }
    }

    function frame({ dt }) {
      if (!(dt > 0)) return;
      clock += dt;
      shown += (count - shown) * Math.min(dt * GROWS, 1);
      if (Math.abs(count - shown) < 1e-3) shown = count;
      object.visible = shown > 0;
      if (!object.visible) {
        height = null;
        shade.radius = 0;
        return;
      }
      const place = courseAt(clock);
      const { x, z, yaw } = place;
      const [sinYaw, cosYaw] = [Math.sin(yaw), Math.cos(yaw)];
      // The water's height so far ahead of the boat's middle, and to its left.
      const water = (ahead, left) => heightAt(o, x + sinYaw * ahead + cosYaw * left, z + cosYaw * ahead - sinYaw * left);
      const long = LONG * SIZE * 0.8;
      const wide = BEAM * SIZE;
      const middle = water(0, 0);
      const [bow, stern, left, right] = [water(long, 0), water(-long, 0), water(0, wide), water(0, -wide)];
      const want = (middle * 2 + bow + stern + left + right) / 6;
      height = height === null ? want : height + (want - height) * (1 - Math.exp(-RISES * dt));
      height = Math.max(height, middle - DROWNS * SIZE);
      // It leans as the water under it does, but never over on its side.
      const reined = (lean) => Math.tanh(lean * 1.6) / 1.6;
      const pitch = reined(((stern - bow) / (2 * long)) * LEAN + ROCK * 0.6 * Math.sin((clock / ROCKS_IN) * Math.PI * 2));
      const roll = reined(((right - left) / (2 * wide)) * LEAN * 0.6 + ROCK * Math.sin((clock / (ROCKS_IN * 1.3)) * Math.PI * 2));
      tip.set(sinYaw * pitch + cosYaw * roll, 1, cosYaw * pitch - sinYaw * roll).normalize();
      slope.lerp(tip, 1 - Math.exp(-LEANS * dt)).normalize();
      object.position.set(x, height, z);
      object.quaternion.setFromUnitVectors(upright, slope).multiply(heading.setFromAxisAngle(upright, yaw));
      // Eased, so it settles into its size.
      const grown = shown * shown * (3 - 2 * shown);
      object.scale.setScalar(Math.max(SIZE * grown, 1e-4));
      const trim = trimAt(yaw);
      const swings = 1 - Math.exp(-TRIMS * dt);
      swung += (trim.swung - swung) * swings;
      fills += (trim.fills - fills) * swings;
      rig.rotation.y = swung;
      filled.value = fills;
      Object.assign(shade, { x, y: height + SIZE, z, radius: LONG * SIZE * 0.62 * grown });
      clear(place, dt);
    }

    return {
      object,
      setCount(n) { count = n > 0 ? 1 : 0; },
      leaving: () => shown > 0,
      frame,
      dispose() {
        world.unshadow(shade);
        for (const mesh of [hull, yards, sail, foam]) mesh.geometry.dispose();
        for (const material of [wood, cloth, surf]) material.dispose();
      },
    };
  },
};
