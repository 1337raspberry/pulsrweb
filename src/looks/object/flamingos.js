// Pink flamingo pool floats, adrift in the shallows between the surf and the sand: blown-up
// PVC that the light comes through, clear seen straight on and deep pink at its edges,
// with the far side showing through the near one. They have no weight: each rides on the
// water where it is, leans with the waves under it, and settles on the sand where the
// water leaves it. Pink in any palette; the first is the big one.
import { BufferAttribute, BufferGeometry, CatmullRomCurve3, CircleGeometry, DoubleSide, Group, Mesh, MeshBasicNodeMaterial, SphereGeometry, TorusGeometry, Vector3 } from 'three/webgpu';
import { attribute, cross, float, length, modelWorldMatrix, modelWorldMatrixInverse, normalize, positionGeometry, smoothstep, varying, vec2, vec3, vec4 } from 'three/tsl';
import { adrift } from '../lib/afloat.js';
import { calmSky } from '../lib/line-metal.js';
import { APRON_CALM } from '../lib/line-sheet.js';
import { joined, painted, pvc } from '../lib/pvc.js';
import { seenHalfAt, waterlineAt } from '../scene/shore.js';

// The plastic's colours, as linear red, green and blue: the clear pink it is made of, and
// the white and black printed on it.
const PINK = [1, 0.082, 0.3];
const WHITE = [0.9, 0.85, 0.76];
const BLACK = [0.004, 0.004, 0.006];
// The sizes of the floats, the first the big one: a float stands about two of these high.
const SIZES = [0.9, 0.72, 0.8];
// The shade a float casts on the water and the sand under it: a soft oval this far across,
// as a share of the float's size, this far over from under it, away from the key light, of
// this colour (the light that comes through the plastic is pink), hiding this much of what
// it lies on at its middle.
const SHADE = { reach: 1.2, over: [0.16, 0.24], colour: [0.07, 0.008, 0.03], dark: 0.5 };
// A float rides on the water under a ring this far out from its middle, as a share of its
// size, leans this much of the way over with the water's slope, and never further than
// this slope.
const FOOT = 0.6;
const LEAN = 0.85;
const LEAN_MOST = 0.6;
// The water a float keeps clear of the ridge's sheet where it stands up, as a share of its
// size, and how far out from the waterline it stays, in world units, where the water is
// still deep enough to float it.
const ROOM = 1.05;
const OUT = 1.7;
// Where along z the picture's width is taken at, for how far across the floats may drift.
const SEEN_AT = 6;
// How quickly a float turns to face the way it is going, in radians a second, how far it
// swings about that heading, in radians, and the seconds a swing takes.
const TURN = 0.35;
const SWING = 0.28;
const SWING_ROUND = 23;
// How quickly a float grows into the scene and shrinks out of it, as a share of the way a
// second, and how quickly the others make room for one that comes or goes.
const GROWS = 2.5;
const MAKES_ROOM = 0.25;

// A tube swept along a path in the plane x = 0, `points` each a [y, z], as thick at each
// share of the way as `radii` say, evenly spaced along it. Its start is left open.
function swept(points, radii, { rings = 22, sides = 14 } = {}) {
  const curve = new CatmullRomCurve3(points.map(([y, z]) => new Vector3(0, y, z)));
  const radiusAt = (t) => {
    const at = t * (radii.length - 1);
    const i = Math.min(Math.floor(at), radii.length - 2);
    const f = at - i;
    return radii[i] + (radii[i + 1] - radii[i]) * f * f * (3 - 2 * f);
  };
  const position = new Float32Array((rings + 1) * sides * 3);
  let p = 0;
  for (let j = 0; j <= rings; j++) {
    const t = j / rings;
    const middle = curve.getPointAt(t);
    const way = curve.getTangentAt(t);
    const radius = radiusAt(t);
    for (let k = 0; k < sides; k++) {
      const round = (k / sides) * Math.PI * 2;
      // Round the path: out along x, and along the path's own upright in its plane.
      position[p++] = Math.cos(round) * radius;
      position[p++] = middle.y + Math.sin(round) * radius * way.z;
      position[p++] = middle.z - Math.sin(round) * radius * way.y;
    }
  }
  const index = [];
  for (let j = 0; j < rings; j++) {
    for (let k = 0; k < sides; k++) {
      const a = j * sides + k;
      const b = j * sides + ((k + 1) % sides);
      index.push(a, b, a + sides, b, b + sides, a + sides);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

// A ball squashed to `radii` along x, y and z, tipped about x and moved to `at`.
function ball(radii, at, { tip = 0, across = 16, down = 12 } = {}) {
  const geometry = new SphereGeometry(1, across, down);
  geometry.scale(...radii);
  geometry.rotateX(tip);
  geometry.translate(...at);
  return geometry;
}

const CLEAR = [...PINK, 0];
// The two halves of the neck, the head, the beak and the tail are welded along the middle.
const middle = (x) => x;
// Where the ring's tube is thickest, and the height of its middle over the water.
const RING = 0.1;

// The parts of a flamingo float about two units high, facing +z, its waterline at y = 0:
// the ring it floats on, its wings, its tail, its neck, its head, its beak and its eyes.
export function flamingoParts() {
  const ring = new TorusGeometry(0.56, 0.3, 20, 44);
  ring.rotateX(Math.PI / 2);
  ring.scale(1, 1, 1.1);
  ring.translate(0, RING, 0);
  // The beak: white, and black from the bend to the tip.
  const beak = swept([[1.82, 1.12], [1.78, 1.3], [1.66, 1.4], [1.5, 1.4]], [0.125, 0.105, 0.075, 0.006], { rings: 14, sides: 12 });
  return [
    painted(ring, CLEAR, (x, y) => y - RING),
    painted(ball([0.1, 0.2, 0.46], [0.6, 0.36, -0.16], { tip: 0.42 }), CLEAR),
    painted(ball([0.1, 0.2, 0.46], [-0.6, 0.36, -0.16], { tip: 0.42 }), CLEAR),
    painted(swept([[0.2, -0.62], [0.5, -0.95], [0.82, -1.12], [1.02, -1.1]], [0.26, 0.2, 0.11, 0.006], { rings: 12, sides: 12 }), CLEAR, middle),
    painted(swept([[0.2, 0.62], [0.6, 0.8], [1, 0.74], [1.35, 0.6], [1.62, 0.62], [1.78, 0.78], [1.82, 0.95]], [0.24, 0.18, 0.15, 0.13, 0.125, 0.125, 0.13], { rings: 26, sides: 14 }), CLEAR, middle),
    painted(ball([0.19, 0.18, 0.23], [0, 1.82, 0.98]), CLEAR, middle),
    painted(beak, (x, y, z) => (y < 1.7 && z > 1.3 ? [...BLACK, 1] : [...WHITE, 1]), middle),
    painted(ball([0.016, 0.038, 0.038], [0.178, 1.87, 1.03], { across: 10, down: 8 }), [...BLACK, 1]),
    painted(ball([0.016, 0.038, 0.038], [-0.178, 1.87, 1.03], { across: 10, down: 8 }), [...BLACK, 1]),
  ];
}

// The whole float as one geometry.
export const flamingoGeometry = () => joined(flamingoParts());

// Where a float's points are once it rides on the water: its mesh is placed on the still
// sea by its matrix, and its shader lifts it to the water there and leans it over with the
// water's slope. `water(xz)` is the height of the water's surface at a world point, for a
// vertex shader. Gives the point as the mesh has it, and its normal in the world.
function riding(water) {
  const origin = modelWorldMatrix.mul(vec4(0, 0, 0, 1)).xyz;
  const size = length(modelWorldMatrix.mul(vec4(1, 0, 0, 0)).xyz);
  const reach = size.mul(FOOT);
  const tap = (dx, dz) => water(origin.xz.add(vec2(dx, dz).mul(reach)));
  // The water under its middle and round its foot: eight points of the compass.
  const d = Math.SQRT1_2;
  const [e, w, s, n] = [tap(1, 0), tap(-1, 0), tap(0, 1), tap(0, -1)];
  const [se, sw, ne, nw] = [tap(d, d), tap(-d, d), tap(d, -d), tap(-d, -d)];
  const level = tap(0, 0).mul(2).add(e).add(w).add(s).add(n).add(se).add(sw).add(ne).add(nw).div(10);
  const slope = vec2(
    e.sub(w).add(se.add(ne).sub(sw).sub(nw).mul(d)),
    s.sub(n).add(se.add(sw).sub(ne).sub(nw).mul(d)),
  ).div(reach.mul(4)).mul(LEAN).clamp(-LEAN_MOST, LEAN_MOST);
  // Its own upright, square to the water, and the two ways across it.
  const up = normalize(vec3(slope.x.negate(), 1, slope.y.negate())).toVar();
  const side = normalize(vec3(1, 0, 0).sub(up.mul(up.x))).toVar();
  const fore = cross(side, up).toVar();
  const leant = (v) => side.mul(v.x).add(up.mul(v.y)).add(fore.mul(v.z));
  const from = vec3(origin.x, level, origin.z);
  const world = from.add(leant(modelWorldMatrix.mul(vec4(positionGeometry, 0)).xyz));
  return {
    position: modelWorldMatrixInverse.mul(vec4(world, 1)).xyz,
    normal: leant(normalize(modelWorldMatrix.mul(vec4(attribute('normal', 'vec3'), 0)).xyz)),
  };
}

export default {
  name: 'flamingos',
  most: SIZES.length,
  weightless: true,
  build: (o) => {
    const sky = (d) => (o.sky ? o.sky(d) : calmSky(o.shared, d));
    const water = o.water?.surface ?? (() => float(0));
    const ride = riding(water);
    const drawn = pvc(varying(ride.normal), sky);
    // Both sides are drawn, the far wall first, so that it shows through the near one.
    const material = new MeshBasicNodeMaterial({ transparent: true, side: DoubleSide });
    material.positionNode = ride.position;
    material.colorNode = drawn.colour;
    material.opacityNode = drawn.opacity;

    // Its shade: a level disc that rides on the water as the float does, darkest at its
    // middle. It lies in the water's own surface, where the sea and the ridge's sheet
    // would each hide parts of it, so it is drawn over them untested, before the float.
    const shade = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, depthTest: false });
    shade.positionNode = ride.position;
    shade.colorNode = vec3(...SHADE.colour);
    shade.opacityNode = smoothstep(0.3, 1, length(positionGeometry.xz)).oneMinus().mul(SHADE.dark);
    const disc = new CircleGeometry(1, 32);
    disc.rotateX(-Math.PI / 2);

    const geometry = flamingoGeometry();
    const object = new Group();
    // After the sea, which is drawn see-through too where it is only a film: the shade,
    // then the float.
    const placed = (mesh, order) => {
      mesh.frustumCulled = false;
      mesh.visible = false;
      mesh.renderOrder = order;
      object.add(mesh);
      return mesh;
    };
    const floats = SIZES.map((size) => {
      const mesh = placed(new Mesh(geometry, material), 2);
      const under = placed(new Mesh(disc, shade), 1);
      // It mirrors the sky alone, and is in no picture of the surroundings.
      return { mesh, under, size, shown: 0, yaw: null, unread: [o.reader(mesh, null), o.reader(under, null)] };
    });
    let count = 0;
    let crowd = 1;
    let clock = 0;

    return {
      object,
      setCount(n) {
        count = Math.min(Math.max(Math.round(n), 0), SIZES.length);
      },
      leaving: () => floats.some((bird) => bird.shown > 0),
      frame({ dt }) {
        const step = Math.max(dt, 0);
        clock += step;
        crowd += (Math.max(count, 1) - crowd) * Math.min(step * MAKES_ROOM, 1);
        // The water in front of the ridge's sheet where it lies calm, out to where it is
        // too shallow to float in.
        const calm = Math.max((o.apron ?? 0) - APRON_CALM, 0) * o.ridge.u.spacing.value;
        const half = seenHalfAt(SEEN_AT);
        floats.forEach((bird, i) => {
          const want = i < count ? 1 : 0;
          bird.shown += (want - bird.shown) * Math.min(step * GROWS, 1);
          if (Math.abs(want - bird.shown) < 1e-3) bird.shown = want;
          bird.mesh.visible = bird.shown > 0;
          bird.under.visible = bird.mesh.visible;
          if (!bird.mesh.visible) {
            bird.yaw = null;
            return;
          }
          const { x, z, yaw } = adrift(i, crowd, clock, { half, backAt: () => calm + ROOM * bird.size, frontAt: (across) => waterlineAt(across) - OUT });
          // It comes round to its heading slowly, the shorter way.
          if (bird.yaw === null) bird.yaw = yaw;
          const off = Math.atan2(Math.sin(yaw - bird.yaw), Math.cos(yaw - bird.yaw));
          bird.yaw += Math.sign(off) * Math.min(Math.abs(off), TURN * step);
          bird.mesh.position.set(x, 0, z);
          bird.mesh.rotation.set(0, bird.yaw + SWING * Math.sin((clock / SWING_ROUND) * Math.PI * 2 + i * 2.1), 0);
          // Eased, so it settles into its size.
          const size = Math.max(bird.size * bird.shown * bird.shown * (3 - 2 * bird.shown), 1e-4);
          bird.mesh.scale.setScalar(size);
          bird.under.position.set(x + SHADE.over[0] * size, 0, z + SHADE.over[1] * size);
          bird.under.scale.setScalar(size * SHADE.reach);
        });
      },
      dispose() {
        for (const bird of floats) for (const unread of bird.unread) unread();
        geometry.dispose();
        disc.dispose();
        material.dispose();
        shade.dispose();
      },
    };
  },
};
