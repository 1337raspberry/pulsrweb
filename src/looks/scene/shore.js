// A beach, seen from the sand: the ridge is the sea itself, its rows not lines but the
// water's own surface, lifted into waves that fill the view and run back into the haze.
// What the waves shed runs in over a sloping bed as real shallow water (lib/shallows.js),
// which breaks, runs up the sand and drains back, leaving it wet.
//
// The ridge's rows are laid out as a fan, as wide at every distance as the view is there,
// so the spectrum spans the picture from the live row to the horizon.
//
// Seen from behind (the `rear view` flow, which only this scene offers) the rows are laid
// out mirrored front to back: the live row is out at sea with the rows behind it, a band of
// ridge coming in towards the beach and sinking into the sea at its near edge, and what it
// pushes runs in from there as the water's own waves. Everything that
// reads the ridge's place (the water it pushes, the sea it covers, the physics) goes
// through `mirrored`, which takes a row's z as the ridge lays it to the world's and back.
import { BufferAttribute, BufferGeometry, Color, Group, Mesh, MeshBasicNodeMaterial } from 'three/webgpu';
import {
  cameraPosition, clamp, dot, float, floor, fract, int, ivec2, max, min, mix, normalWorld, normalize, positionGeometry, positionView, positionWorld, pow, reflect, screenUV,
  select, smoothstep, textureLoad, uniform, varying, vec2, vec3,
} from 'three/tsl';
import { dither } from '../lib/backdrop-kit.js';
import { flock, flockColour } from '../lib/flock.js';
import { calmSky } from '../lib/line-metal.js';
import { airOver, horizonOf, paintedSky } from '../lib/scene-kit.js';
import { seawater } from '../lib/seawater.js';
import { createShallows } from '../lib/shallows.js';

// How far past what it looks at the camera sees, in world units, and how far the sea and
// the sand reach from the middle of the beach: past the camera's far clip.
const SEEN = 3000;
// The front view: how much of the scene's height shows at the point it looks at, that
// point, and how far it looks down, in degrees.
const FRAMING = 17;
const TARGET = [0, 1.6, -6];
const TILT = 6.5;
// Rows in front of the live row, which the live row's waves round off into, and the rows at
// the far end that sink into the sea.
const APRON = 8;
const EBB = 10;
// The ridge's rows are this many times as wide as the front view is at their distance, so
// their ends are out of the picture; and never narrower than the view is this far off.
const FAN_MARGIN = 1.12;
const FAN_NEAREST = 8;
// The still sea's level, its greatest depth, and where it meets the sand: this far towards
// the camera from the live row.
const SEA = 0;
const DEEPEST = 2.2;
const SHORE = 8;
// The water that is worked out: cells across the beach and from the open sea to the top of
// the sand, and a cell's size in world units. Its middle is under the live row's.
const ACROSS = 256;
const DEEP = 192;
const CELL = 0.25;
// The grid the sand and the sea are drawn on has a point a cell over that water. Beyond
// it, each way, the points stand ever further apart: this many more, each gap this many
// times the last.
const BEYOND = { sides: 40, sea: 44, land: 30, grow: 1.2 };
// A full band of the ridge lifts the sea's bed under it by this share of the water's depth
// there, which is what pushes the water; and it comes down to nothing over this many world
// units in front of the live row.
const BED_LIFT = 0.38;
const BED_FRONT = 3;
// The sheet's rows slide back through the water under them, so the water the sheet rides
// on is softened along their way, over this many rows' depth (see `swellAt` in shallows.js).
const SOFTEN = 1;
// Metres of swell at the open sea's rim when the sound is at its busiest.
const SWELL = 0.3;
// Seen from behind, the live row lies this far out to sea from where it lies in the front
// view, in world units: near where the worked-out water begins (DEEP * CELL / 2 out), so
// the band of rows pushes the water there and the waves it sheds run in to the beach.
const REAR_FAR = 22;
// The sea is the ridge's own sheet wherever the sheet lies: the scene's is drawn this far
// in under the sheet's edges, in world units, so no gap shows between the two.
const UNDER_SHEET = 0.4;
// The sea and the sand fade into the sky towards the horizon, between these shares of the
// way to the camera's far clip, so their far edge is never seen.
const FADE_FROM = 0.55;
const FADE_TO = 0.97;
// The haze over the sea: none nearer than this, in world units from the camera, then
// thickening with distance, to all but this share of what it will ever be in this much further.
const HAZE = { from: 50, reach: 300, left: 1 / Math.E };
// The sky's pale band at the horizon, under no dome: how high it reaches on the screen, in
// screens, and how strongly it lifts the background.
const BAND = 0.25;
const BAND_LIFT = 0.08;
// Where the surroundings are captured from.
const CENTRE = [0, 2.5, -5];
// Beach sand, where it lies thick and thin (see lib/flock.js), and how dark it is wet.
const rgb = (hex) => {
  const c = new Color(hex);
  return [c.r, c.g, c.b];
};
const BEACH = { thick: rgb('#c09a62'), thin: rgb('#ead7ab') };
const WET = 0.5;
// Wet sand mirrors the sky: this much seen straight down, and this much more at a glance.
const SHEEN = [0.03, 0.55];
// What the sand and the sea keep of their light right under a thing that is over them.
const SHADED = 0.5;
// How things fall here, in world units a second squared: slowly, as what is blown up does.
const GRAVITY = 16;
// The walls that keep things in are out of the picture, so nothing is seen to bounce off
// them: this far past its sides where things are drawn back to, out at sea, and up the dry
// sand, past where the picture's lower edge meets it.
const BESIDE = 1.5;
const FAR_WALL = -45;
const NEAR_WALL = 17;
// Things are dropped on the first of the rows, from this share of the ridge's depth from
// its near end and over this much more of it; and one that has got further back than
// `back` of that depth, or further to the side than `side` of the rows' own half-width,
// for `after` seconds is taken away to be dropped again.
const DROP = { from: 0.035, depth: 0.06 };
const STRAYS = { back: 0.15, side: 1.5, after: 2 };
// Things are drawn back to the first of the waves, where the music throws them about: to
// this far behind the live row, this hard, in world units a second squared, easing to
// nothing within this many world units of the place. Without it they bounce off the backs
// of the waves and away out to sea, or come to rest in the calm water in front.
const DRAWN = { z: -2, by: 5, within: 6 };
// A thing that lands in the water dents it over this radius, in world units, by this much
// of its speed, in metres for each world unit a second, and by no more than this.
const SPLASH = { radius: 0.9, by: 0.03, most: 0.35 };

// Where along z the still sea meets the sand at the world `x`: it wanders a little along
// the beach, so the swash is not ruled straight.
export const waterlineAt = (x) => SHORE + 1.3 * Math.sin(x * 0.19) + 0.8 * Math.sin(x * 0.083 + 1.3);

// The bed's height at the world point `x`, `z`: under the sea, and up the beach.
export function shoreAt(x, z) {
  const wander = waterlineAt(x) - SHORE;
  const out = SHORE + wander - z;
  // Under water it falls away gently, steeper at the beach's face; the dry sand rises
  // from the face and eases into a level berm.
  let bed = out > 0 ? SEA - DEEPEST * Math.min(out / 22, 1) ** 0.85 : SEA + 1.3 * (1 - Math.exp(out / 9));
  // A bar off the beach with gaps in it: waves break on it, and the water runs back out
  // through the gaps.
  const gaps = 0.55 + 0.45 * Math.sin(x * 0.27 + 0.6);
  bed += 0.42 * gaps * Math.exp(-(((z + 5 - 0.4 * wander) / 3.2) ** 2));
  return bed;
}

// Where the grid's lines stand along one way: `count` of them a cell apart about the
// middle, with `before` more below them and `after` above, ever further apart.
function lines(count, before, after) {
  const at = [];
  for (let i = 0; i < count; i++) at.push((i + 0.5 - count / 2) * CELL);
  for (const [most, sign] of [[before, -1], [after, 1]]) {
    let edge = sign < 0 ? at[0] : at[at.length - 1];
    let stride = CELL;
    for (let n = 0; n < most; n++) {
      stride *= BEYOND.grow;
      edge += sign * stride;
      if (sign < 0) at.unshift(edge);
      else at.push(edge);
    }
  }
  return at;
}

// The grid the sand is drawn on, and the sea over it: each point at the bed's height.
function ground() {
  const xs = lines(ACROSS, BEYOND.sides, BEYOND.sides);
  const zs = lines(DEEP, BEYOND.sea, BEYOND.land);
  const position = new Float32Array(xs.length * zs.length * 3);
  let p = 0;
  for (const z of zs) {
    for (const x of xs) {
      position[p++] = x;
      position[p++] = shoreAt(x, z);
      position[p++] = z;
    }
  }
  const index = new Uint32Array((xs.length - 1) * (zs.length - 1) * 6);
  let q = 0;
  for (let j = 0; j < zs.length - 1; j++) {
    for (let i = 0; i < xs.length - 1; i++) {
      const a = j * xs.length + i;
      const c = a + xs.length;
      index.set([a, c, a + 1, a + 1, c, c + 1], q);
      q += 6;
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setIndex(new BufferAttribute(index, 1));
  geometry.computeVertexNormals();
  return geometry;
}

// The fan the ridge's rows are laid out as: a row at `z` reaches `spread` times its
// distance from `apex` to each side. Kept up with the lens and the picture's shape.
const fan = { apex: uniform(32), spread: uniform(0.55) };
const halfAt = (z) => max(fan.apex.sub(z), FAN_NEAREST).mul(fan.spread);
// The same in ordinary code, for the physics, which stands things on the rows as laid.
const halfOf = (z) => Math.max(fan.apex.value - z, FAN_NEAREST) * fan.spread.value;
// How far to each side the front view sees at the world `z`, at the sea's level: for what
// is set out in ordinary code to stay in the picture.
export const seenHalfAt = (z) => halfOf(z) / FAN_MARGIN;

// Where the rows of `r` (the ridge as the scene is handed it) are laid along z: the world's
// `z` for a row the ridge lays at `z`, and the other way, for mirroring is its own undoing.
// Seen from behind they are mirrored so that the live row lies REAR_FAR out to sea.
const mirrored = (r, z) => select(r.u.rear.greaterThan(0.5), float(-REAR_FAR).sub(z), z);
// The same in ordinary code, for the physics: `rear` whether the rows are seen from behind.
const mirroredOf = (z, { rear }) => (rear ? -REAR_FAR - z : z);

// The ridge's level, 0 to 1, over the world point `xz`, as its sheet lies on the sea:
// smooth between its points and between its rows, and nothing beyond its edges. `r` is the
// ridge as the scene is handed it.
const levelOver = (r, xz) => {
  const along = xz.x.div(halfAt(xz.y).mul(2)).add(0.5);
  // Where the ridge lays the row there.
  const z = mirrored(r, xz.y).toVar();
  // Rows back from the live row: the newest cut row is a part of a step behind it, and
  // the older ones a step apart behind that.
  const back = z.negate().div(r.u.spacing).toVar();
  const row = select(back.lessThan(r.phase), back.div(max(r.phase, 1e-3)), back.sub(r.phase).add(1)).toVar();
  const last = max(r.u.rows.sub(1), 1);
  const k = clamp(row, 0, last).toVar();
  const point = clamp(along, 0, 1).mul(r.points - 1).toVar();
  const rowOf = (n) => select(n.equal(0), int(0), r.newest.sub(n.sub(1)).add(int(r.capacity)).mod(int(r.capacity)).add(1));
  const tap = (i, n) => textureLoad(r.texture, ivec2(i, rowOf(n))).x;
  const i0 = int(floor(point));
  const i1 = min(i0.add(1), r.points - 1);
  const k0 = int(floor(k));
  const k1 = min(k0.add(1), int(last));
  const level = mix(mix(tap(i0, k0), tap(i1, k0), fract(point)), mix(tap(i0, k1), tap(i1, k1), fract(point)), fract(k));
  const ahead = smoothstep(-BED_FRONT, 0, z.negate());
  // As the sheet's ebb, never reaching the live row (see `ebbOf` in line-sheet.js).
  const tail = smoothstep(0, min(float(EBB), max(last.sub(1), 1)), last.sub(row));
  const sides = smoothstep(0, 0.04, along).mul(smoothstep(0, 0.04, along.oneMinus()));
  // Flowing towards the camera the rows are laid out another way, and push nothing.
  return select(r.u.flow.lessThan(0.5), level.mul(ahead).mul(tail).mul(sides), 0);
};

// The water and the grid outlive the scene's builds: a scene is built again at every
// change of look, and for a look made ahead, and the sea must not fall still each time.
// `at` is the time the water was last moved on to.
let kept = null;
function keep(ridge) {
  if (kept?.ridge === ridge) return kept;
  kept?.water.dispose();
  kept?.geometry.dispose();
  const water = createShallows({ across: ACROSS, deep: DEEP, cell: CELL, bedAt: shoreAt, sea: SEA, deepest: DEEPEST, under: (xz) => levelOver(ridge, xz) });
  water.u.lift.value = BED_LIFT;
  kept = { ridge, water, geometry: ground(), at: null };
  return kept;
}

export default {
  name: 'shore',
  shapes: ['flat'],
  lines: ['surf'],
  // Laid out only for rows flowing away: from the beach, or from behind, coming in to it.
  flows: ['away', 'rear view'],
  objects: ['flamingos', 'beachballs'],
  // Things bounce on the water as they do on the sand, and none goes under: what is at
  // home here is blown up. The physics knows the sea as level and still; what is drawn
  // adds the water's own rise and fall under a thing (`water.lift`).
  rules: {
    gravity: GRAVITY,
    liquid: false,
    ground: SEA,
    land: shoreAt,
    rim: (ridge) => ({
      lay: (x, z) => {
        const at = mirroredOf(z, ridge);
        return [(x / (ridge.width / 2)) * halfOf(at), at];
      },
      from: (x, z) => [(x / halfOf(z)) * (ridge.width / 2), mirroredOf(z, ridge)],
    }),
    bounds: () => {
      const half = seenHalfAt(DRAWN.z) + BESIDE;
      return { minX: -half, maxX: half, minZ: FAR_WALL, maxZ: NEAR_WALL };
    },
    drop: DROP,
    strays: STRAYS,
    pull: () => ({ x: 0, z: DRAWN.z, by: DRAWN.by, within: DRAWN.within, aloft: true }),
  },
  backdrops: ['daydream', 'dusk', 'plain', 'summer', 'retrosun', 'smokies', 'gasgiant', 'eclipse', 'aurora', 'stargazer', 'nebula', 'glyphfall', 'cinders', 'moons'],
  // Seen from the sand, low and square on to the sea: the beach along the bottom of the
  // picture, the surf above it, the waves beyond, and the horizon in the upper part.
  layout: { sleeve: false, azimuth: 0, tilt: TILT, framing: FRAMING, target: TARGET, reach: SEEN, orbit: { azimuth: [-40, 40], polar: [60, 88] } },
  build: (s) => {
    const { surroundings, world } = s.more;
    const { water, geometry } = keep(s.ridge);
    const r = s.ridge;

    // The sky over the beach is the backdrop's, a dome, where it has a picture.
    const dome = s.sky?.dome ?? null;
    const place = () => surroundings.place({ centre: CENTRE, level: SEA, dome });
    place();

    // Under no dome, the scene paints a sky of its own: the palette's background, lifting
    // to a pale band along the horizon.
    const skyAt = paintedSky(s, horizonOf(s), { band: BAND, lift: BAND_LIFT });
    const behind = dome ? s.sky.ground : skyAt(vec2(screenUV.x, screenUV.y.oneMinus()));
    // The sky along the direction `d`, from anywhere, a direction below the horizon taken
    // as far above it: what the water and the wet sand mirror, and what lights the beach.
    const skyOver = (d, blur = null) => surroundings.skyOr(surroundings.sky(vec3(d.x, d.y.abs(), d.z), blur), calmSky(s, d));

    // The air between: far off, the sea goes over to what is behind it, so it meets the
    // sky in a haze, not a line; and it fades out well before the camera's far clip.
    const depth = positionView.z.negate();
    const hazed = (colour) => mix(colour, behind, airOver(depth, HAZE));
    const far = (colour) => mix(hazed(colour), behind, smoothstep(s.camera.far.mul(FADE_FROM), s.camera.far.mul(FADE_TO), depth));
    // Darker under whatever is over it.
    const shaded = (colour) => colour.mul(mix(1, SHADED, world.shade(positionWorld)));

    // The sand at a world point whose normal is `normal`, `damp` how wet it is, 0 to 1:
    // darker wet than dry, in the light the sky gives.
    const sandAt = (world, normal, damp) => {
      const grains = flockColour(BEACH, vec3(world.x, 0, world.z));
      return flock({ world, normal, colour: grains.mul(mix(1, WET, damp)), sky: skyOver });
    };

    // The sand: wet where water has run over it, and there it mirrors the sky at a glance.
    const sand = new MeshBasicNodeMaterial();
    {
      const round = water.at(positionWorld.xz, positionWorld.y);
      const damp = max(round.damp, smoothstep(SEA - 0.02, SEA + 0.1, positionWorld.y).oneMinus());
      const n = normalize(normalWorld);
      const eye = normalize(cameraPosition.sub(positionWorld));
      const sheen = damp.mul(pow(max(dot(n, eye), 0).oneMinus(), 4).mul(SHEEN[1]).add(SHEEN[0]));
      sand.colorNode = far(shaded(mix(sandAt(positionWorld, n, damp), skyOver(reflect(eye.negate(), n)), sheen)));
    }

    // The sea: the same grid, each point lifted from the bed to the water's surface, so it
    // never dips under the sand. Where the water is only a film it lets the sand show.
    const sea = new MeshBasicNodeMaterial({ transparent: true });
    const lifted = water.at(positionGeometry.xz, positionGeometry.y, { vertex: true });
    sea.positionNode = vec3(positionGeometry.x, lifted.surface, positionGeometry.z);
    {
      const bed = varying(positionGeometry.y);
      const round = water.at(positionWorld.xz, bed);
      const drawn = seawater(s, {
        world: positionWorld,
        normal: vec3(round.slope.x.negate(), 1, round.slope.y.negate()),
        depth: round.depth,
        foam: round.foam,
        bottom: sandAt(vec3(positionWorld.x, bed, positionWorld.z), vec3(0, 1, 0), float(1)),
        sky: skyOver,
      });
      // Under the ridge's sheet the sea is the sheet's to draw.
      const z = mirrored(r, positionWorld.z);
      const sheet = r.u.flow.lessThan(0.5)
        .and(z.lessThan(r.u.spacing.mul(APRON).sub(UNDER_SHEET)))
        .and(z.greaterThan(r.u.rows.sub(2).mul(r.u.spacing).negate().add(UNDER_SHEET)))
        .and(positionWorld.x.abs().lessThan(halfAt(positionWorld.z).sub(UNDER_SHEET)));
      sea.colorNode = far(shaded(drawn.colour));
      sea.opacityNode = select(sheet, 0, drawn.opacity);
      sea.alphaTest = 0.002;
    }
    // Drawn while a picture of the surroundings is taken: the sea as the sky it mirrors.
    const plain = new MeshBasicNodeMaterial();
    plain.positionNode = sea.positionNode;
    plain.colorNode = skyOver(normalize(positionWorld.sub(cameraPosition)));
    // The ridge's sheet lies at the same height where it is calm, and wins there.
    for (const m of [sea, plain]) {
      m.polygonOffset = true;
      m.polygonOffsetFactor = 4;
      m.polygonOffsetUnits = 4;
    }

    const object = new Group();
    const beach = new Mesh(geometry, sand);
    const surf = new Mesh(geometry, sea);
    for (const mesh of [beach, surf]) {
      mesh.frustumCulled = false;
      object.add(mesh);
    }
    const unread = surroundings.reader(surf, plain);

    // The sea round a point of the ridge's sheet, which stands over deep water.
    const seaRound = (world) => {
      const round = water.at(world.xz, float(SEA - DEEPEST));
      return {
        // The level the sheet rides on, so that calm water does not count as standing.
        level: water.swellAt(world.xz).add(SEA),
        depth: round.depth,
        foam: round.foam,
        bottom: sandAt(vec3(world.x, SEA - DEEPEST, world.z), vec3(0, 1, 0), float(1)),
      };
    };

    // The water under a world point `xz`, for a vertex shader, over the deep sea's bed.
    const under = (xz) => water.at(xz, float(SEA - DEEPEST), { vertex: true });

    const tilt = (TILT * Math.PI) / 180;
    return {
      ...(!dome && { colour: skyAt(s.uv).add(dither()) }),
      object,
      ridge: {
        apron: APRON,
        ebb: EBB,
        // Each row is laid out as wide as the fan is at its distance, mirrored when seen
        // from behind.
        lay: (point) => {
          const z = mirrored(r, point.z);
          return vec3(point.x.div(r.wide.mul(r.WIDTH / 2)).mul(halfAt(z)), point.y, z);
        },
        // Mirrored, the sheet's faces are turned the other way round.
        mirrored: r.u.rear.greaterThan(0.5),
        // The sheet rides on the sea's own surface, as the waves under it lift it.
        dent: (along, row) => {
          const z = mirrored(r, row.z);
          return water.swellAt(vec2(along.sub(0.5).mul(2).mul(halfAt(z)), z));
        },
        sky: skyOver,
        sea: seaRound,
        haze: hazed,
        shade: world.shade,
        // The water, for what is on it. `surface(xz)` is the height of its surface at a
        // world point, the sand's where it is dry, and `lift(xz)` how far it has risen
        // there over the still sea, or over the sand it has run up: each for a vertex
        // shader. `splash(x, z, speed)` dents it where something has landed that fast.
        water: {
          surface: (xz) => under(xz).surface,
          lift: (xz) => {
            const round = under(xz);
            return min(round.depth, round.surface.sub(SEA));
          },
          splash: (x, z, speed) => water.poke(x, z, SPLASH.radius, -Math.min(speed * SPLASH.by, SPLASH.most)),
        },
        // Still water when the scene is come to afresh.
        entered: () => water.restart(),
      },
      frame: (tick) => {
        place();
        // The fan, for the front view through the lens that is on.
        const half = Math.tan((tick.camera.fov * Math.PI) / 360);
        const away = FRAMING / (2 * half);
        fan.apex.value = TARGET[2] + away * Math.cos(tilt) + (TARGET[1] + away * Math.sin(tilt)) * Math.tan(tilt);
        fan.spread.value = Math.cos(tilt) * tick.camera.aspect * half * FAN_MARGIN;
        // The water moves on once for each moment, whoever asks.
        if (kept.at === tick.seconds) return;
        kept.at = tick.seconds;
        water.u.swell.value = SWELL * (tick.shared.signals.energy?.value ?? 0);
        water.u.soft.value = SOFTEN * r.u.spacing.value;
        water.step(tick.renderer, tick.dt);
      },
      dispose() {
        unread();
        surroundings.unplace(dome);
        sand.dispose();
        sea.dispose();
        plain.dispose();
      },
    };
  },
};
