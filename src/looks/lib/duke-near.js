// The great black hoses that loom out of focus at the foot of the picture, between the eye and the
// machinery of the reactor chamber. They swing part of the way round with the eye, so that they
// frame the view as it sways, and one that would come before the blob is taken away altogether.
import { Euler, Group, Mesh, MeshBasicNodeMaterial, TorusGeometry, Vector3 } from 'three/webgpu';
import { cameraPosition, clamp, dot, float, length, modelWorldMatrix, normalLocal, normalize, positionLocal, positionWorld, smoothstep, step, uniform, varying, vec2, vec4 } from 'three/tsl';

// Where each hangs, seen from the look's own view: how far to the right of the line of sight, above
// it and out from the blob along it, how wide and how fat it is, and how far it is turned about the
// upright, in radians.
export const NEAR_HOSES = [
  { at: [1.7, -3.1, 6.8], round: 1.95, fat: 0.3, turn: 0.35 },
  { at: [2.9, -3.2, 7.1], round: 2.2, fat: 0.36, turn: 0.55 },
  { at: [-2.0, -3.26, 6.7], round: 1.95, fat: 0.3, turn: -0.4 },
  { at: [-3.2, -3.28, 7], round: 2.15, fat: 0.34, turn: -0.6 },
];
// The way the look's own view is from, in degrees round and up, and how far off, the share of the
// eye's own turn that the hoses make, and the most they turn by, in degrees. They also move out and
// in with the eye by no more than these, so that they do not rise up the picture when it is knocked
// back.
const HOME = { round: -9, up: 3, far: 10 };
const FOLLOWS = { round: 0.8, up: 0.95 };
const TURNS = { round: 22, up: 15 };
const MOVES = [-0.8, 2.2];
// How far from the blob's middle a line of sight past a hose has to keep: one that is shown is taken
// away inside the first of these, and one that is not is put back past the second. And the nearest
// one may be to the eye. In world units.
const CLEAR = [2.6, 2.85];
const NEAREST = 1.4;
// Nor are they there for an eye further off than this, which sees the machinery whole and would only
// have them in the way.
const FURTHEST = 13;
// How long one takes to come or go, in seconds.
const FADES = 0.18;
// How much their edges are softened at a unit from the eye, as those of things too close to be in
// focus are.
const SOFTENED = 1.7;
// How much a hose blurs what it mirrors, how far it is hammered, how pale it is by day, and how
// open to the light (see duke-light.js).
const RUBBER = [0.06, 0, 0.02, 1];
// The points along a hose at which it is looked past.
const POINTS = 48;

const rad = (degrees) => (degrees * Math.PI) / 180;
const held = (x, most) => Math.min(Math.max(x, -most), most);

// How far round and up the hoses are turned, in radians, and how far out they are moved, for an eye
// at `eye`.
export function followed({ x, y, z }) {
  const [round, up] = [(Math.atan2(x, z) * 180) / Math.PI, (Math.atan2(y, Math.hypot(x, z)) * 180) / Math.PI];
  const off = ((round - HOME.round + 540) % 360) - 180;
  return { round: rad(HOME.round + held(off * FOLLOWS.round, TURNS.round)), up: rad(HOME.up + held((up - HOME.up) * FOLLOWS.up, TURNS.up)), out: Math.min(Math.max(Math.hypot(x, y, z) - HOME.far, MOVES[0]), MOVES[1]) };
}

const line = new Vector3();
const p = new Vector3();
// How near the blob's middle an eye at `eye` sees a hose pass that is `fat` about `points`, and how
// near the eye itself it comes.
export function passing(points, fat, eye) {
  const far = eye.length();
  let [beside, near] = [99, 99];
  for (const at of points) {
    line.copy(at).sub(eye);
    const off = line.length();
    near = Math.min(near, off - fat);
    // Only what is before the blob can cover it.
    const along = -line.dot(eye) / Math.max(off, 1e-3);
    if (along <= 0 || off > far) continue;
    beside = Math.min(beside, Math.sqrt(Math.max(far * far - along * along, 0)) - (fat * far) / Math.max(off, 0.1));
  }
  return { beside, near };
}

// The points along the middle of a hose, moved out by `further` and turned by `by` (an Euler),
// written into `out`.
export function alongHose({ at, round, turn }, by, further, out) {
  out.forEach((v, i) => {
    const a = (i / out.length) * Math.PI * 2;
    v.set(Math.cos(a) * round * Math.cos(turn) + at[0], Math.sin(a) * round + at[1], -Math.cos(a) * round * Math.sin(turn) + at[2] + further);
    v.applyEuler(by);
  });
  return out;
}

export function createNearHoses(light) {
  const group = new Group();
  const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  // How much of a hose is there, 0 to 1. Once it is gone it is drawn in to a point, and costs nothing.
  const shown = uniform(1).onObjectUpdate(({ object }) => object.userData.shown);
  material.positionNode = positionLocal.mul(step(0.004, shown));
  const facing = varying(modelWorldMatrix.mul(vec4(normalLocal, 0)).xyz);
  const off = cameraPosition.sub(positionWorld);
  material.colorNode = light.finish(light.surface(positionWorld, facing, vec4(...RUBBER), vec2(0)));
  material.opacityNode = shown.mul(smoothstep(0, clamp(float(SOFTENED).div(length(off)), 0.02, 0.5), dot(normalize(facing), normalize(off))));
  const hoses = NEAR_HOSES.map((hose) => {
    const mesh = new Mesh(new TorusGeometry(hose.round, hose.fat, 20, 80).rotateY(hose.turn), material);
    mesh.position.set(...hose.at);
    mesh.frustumCulled = false;
    // After the blob, and the arcs.
    mesh.renderOrder = 4;
    mesh.userData.shown = 1;
    group.add(mesh);
    return { ...hose, mesh, points: Array.from({ length: POINTS }, () => new Vector3()), there: null };
  });
  const by = new Euler(0, 0, 0, 'YXZ');

  // Swings them round for an eye at `eye`, and takes away or puts back what it should, `dt` seconds
  // on. `back` is the share of its own distance that a drop has knocked it back by.
  const eye = new Vector3();
  function frame(dt, from, back = 0) {
    eye.copy(from).multiplyScalar(1 + back);
    const { round, up, out } = followed(eye);
    by.set(-up, round, 0);
    group.rotation.copy(by);
    for (const hose of hoses) {
      const { beside, near } = passing(alongHose(hose, by, out, hose.points), hose.fat, eye);
      hose.mesh.position.z = hose.at[2] + out;
      const first = hose.there === null;
      hose.there = near > NEAREST && from.length() < FURTHEST && beside > CLEAR[hose.there ? 0 : 1];
      const { userData } = hose.mesh;
      const step = first ? 1 : dt / FADES;
      userData.shown = Math.min(Math.max(userData.shown + (hose.there ? step : -step), 0), 1);
    }
  }
  return { group, frame };
}
