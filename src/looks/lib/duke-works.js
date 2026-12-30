// The machinery of the reactor chamber: two emitters that face each other across the blob, each a
// dish of hammered domes in a stack of collars, with arms run out of it to elbows, hoses bent
// round the arms, and banded pillars between the elbows below and above. All of it is one mesh
// under one material. The lower machine is modelled, with its dish's mouth at y = 0 and facing
// up, and the upper is the same turned over.
import { BoxGeometry, BufferAttribute, BufferGeometry, Float32BufferAttribute, Group, InstancedMesh, Matrix4, Mesh, MeshBasicNodeMaterial, Quaternion, SphereGeometry, TorusGeometry, Vector3 } from 'three/webgpu';
import { Fn, attribute, normalLocal, positionLocal, positionWorld, smoothstep, uniformArray, varying, vec2, vec4 } from 'three/tsl';
import { ARMS, CAGES, DOMES, MOUTH, armWay, cageAt } from './duke-sizes.js';

// What each surface is like: how much it blurs what it mirrors, how far it is hammered, how pale it
// is by day (and how much of a dull light it keeps by night), and how open to the light.
const STEEL = [0.16, 0, 0.8, 1];
const DARK = [0.24, 0, 0.42, 1];
const BEATEN = [0.17, 1, 0.85, 1];
const ROUGH = [0.26, 0.55, 0.6, 1];
const HOSE = [0.1, 0, 0.03, 1];
// The channels that light things: a dome's is its number in its dish, 0 the middle one's, and
// after those come the four quarters of the spectrum that climb the pillars.
export const PILLAR_FROM = DOMES.round + 1;
export const CHANNELS = PILLAR_FROM + 4;
// How far a dome is driven out of its dish by its stretch at its loudest.
const DRIVEN = 0.1;
// The angle, in radians, past which two faces of a turned part meet in an edge, and how far each
// such edge is rounded, in world units.
const EDGE = 0.5;
const ROUNDED = 0.022;

// ---- shapes -----------------------------------------------------------------------------------

// A turned part: `line` is its outline, `[radius, height]` from the bottom up on its outside, spun
// about the y axis. Its hard edges are rounded a little, so that they catch the light.
function turned(line, sides = 48) {
  const bent = [];
  line.forEach((p, i) => {
    const [a, b] = [line[i - 1], line[i + 1]];
    if (!a || !b) return bent.push(p);
    const [ux, uy, vx, vy] = [p[0] - a[0], p[1] - a[1], b[0] - p[0], b[1] - p[1]];
    const [u, v] = [Math.hypot(ux, uy), Math.hypot(vx, vy)];
    const turn = Math.acos(Math.min(Math.max((ux * vx + uy * vy) / (u * v), -1), 1));
    if (turn < EDGE) return bent.push(p);
    const cut = Math.min(ROUNDED, u * 0.4, v * 0.4);
    const from = [p[0] - (ux / u) * cut, p[1] - (uy / u) * cut];
    const to = [p[0] + (vx / v) * cut, p[1] + (vy / v) * cut];
    return bent.push(from, [(from[0] + to[0] + p[0] * 2) / 4, (from[1] + to[1] + p[1] * 2) / 4], to);
  });
  const at = [];
  const facing = [];
  const index = [];
  // Each face's own way out, and at a corner that is not an edge the mean of the two beside it.
  const outs = bent.slice(1).map((p, i) => { const [x, y] = [p[0] - bent[i][0], p[1] - bent[i][1]]; const l = Math.hypot(x, y) || 1; return [y / l, -x / l]; });
  const at_ = (i, k) => {
    const [own, other] = [outs[i], outs[k]];
    if (!other || own[0] * other[0] + own[1] * other[1] < Math.cos(0.9)) return own;
    const l = Math.hypot(own[0] + other[0], own[1] + other[1]);
    return [(own[0] + other[0]) / l, (own[1] + other[1]) / l];
  };
  outs.forEach((_, i) => {
    const first = at.length / 3;
    const ends = [[bent[i], at_(i, i - 1)], [bent[i + 1], at_(i, i + 1)]];
    for (let j = 0; j <= sides; j++) {
      const [s, co] = [Math.sin((j / sides) * Math.PI * 2), Math.cos((j / sides) * Math.PI * 2)];
      for (const [[r, y], [nr, ny]] of ends) {
        at.push(s * r, y, co * r);
        facing.push(s * nr, ny, co * nr);
      }
    }
    for (let j = 0; j < sides; j++) {
      const a = first + j * 2;
      index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(at, 3));
  g.setAttribute('normal', new Float32BufferAttribute(facing, 3));
  g.setIndex(index);
  return g;
}
const block = (x, y, z) => new BoxGeometry(x, y, z);

// Gathers parts into one mesh. `skin` is one of those above, or a function of the height in the
// part that gives one; `part` is which channel lights it, how
// far along the climbing light it is (or 0), and how far it is driven up by its channel.
function createGathering() {
  const lists = { position: [], normal: [], skin: [], part: [] };
  const index = [];
  const v = new Vector3();
  const three = (list, { x, y, z }) => { list.push(x, y, z); };
  function put(g, at, skin, part = [-1, 0, 0]) {
    const first = lists.position.length / 3;
    const p = g.getAttribute('position');
    const n = g.getAttribute('normal');
    for (let i = 0; i < p.count; i++) {
      three(lists.position, v.fromBufferAttribute(p, i).applyMatrix4(at));
      three(lists.normal, v.fromBufferAttribute(n, i).transformDirection(at));
      const s = typeof skin === 'function' ? skin(p.getY(i)) : skin;
      lists.skin.push(s[0], s[1], s[2], s[3]);
      const q = typeof part === 'function' ? part(p.getY(i)) : part;
      lists.part.push(q[0], q[1], q[2]);
    }
    for (const i of g.index.array) index.push(first + i);
  }
  // Puts everything so far in again, turned over about the z axis.
  function turnOver() {
    const first = lists.position.length / 3;
    for (const list of [lists.position, lists.normal]) for (let i = 0; i < first * 3; i += 3) list.push(-list[i], -list[i + 1], list[i + 2]);
    for (const [list, size] of [[lists.skin, 4], [lists.part, 3]]) for (let i = 0; i < first * size; i++) list.push(list[i]);
    for (let i = 0, end = index.length; i < end; i++) index.push(first + index[i]);
  }
  function done() {
    const g = new BufferGeometry();
    for (const [name, size] of [['position', 3], ['normal', 3], ['skin', 4], ['part', 3]]) g.setAttribute(name, new Float32BufferAttribute(lists[name], size));
    g.setIndex(index);
    return g;
  }
  return { put, turnOver, done };
}

const UP = new Vector3(0, 1, 0);
const place = (x, y, z) => new Matrix4().makeTranslation(x, y, z);
// Stands something modelled along y at `at`, running along `way`.
const along = (at, way, roll = 0) => new Matrix4().compose(new Vector3(...at), new Quaternion().setFromUnitVectors(UP, new Vector3(...way).normalize()).multiply(new Quaternion().setFromAxisAngle(UP, roll)), new Vector3(1, 1, 1));

// ---- the machine -----------------------------------------------------------------------------

// The dish: the lip and the beaten wall inside it, over the drum it sits in.
const BOWL = [[0, DOMES.floor], [0.8, DOMES.floor]];
const WALL = [[0.8, DOMES.floor], [0.84, -0.2], [0.95, -0.03]];
const LIP = [[1.14, -0.13], [1.14, -0.04], [1.1, 0], [0.98, 0], [0.95, -0.03]];
const DRUM = [[1.34, -1.05], [1.34, -0.8], [1.22, -0.8], [1.22, -0.56], [1.1, -0.56], [1.1, -0.47], [1.19, -0.47], [1.19, -0.23], [1.07, -0.23], [1.07, -0.13], [1.14, -0.13]];
// The collars behind it: a beaten plate that widens away from the blob, between two fat rings.
const PLATE = [[2.44, -1.16], [2.38, -1.0], [2.12, -0.82], [1.34, -0.96]];
const HOUSING = [[1.5, -2.55], [1.86, -2.5], [1.9, -2.2], [2.12, -2.16], [2.12, -1.95], [1.98, -1.9], [1.98, -1.35], [2.3, -1.3], [2.44, -1.16]];
const TRUNK = [[1.02, -9.5], [1.02, -5.2], [1.2, -5.1], [1.2, -4.8], [1.02, -4.7], [1.02, -3.7], [1.2, -3.6], [1.2, -3.3], [1.05, -3.2], [1.05, -2.8], [1.5, -2.55]];
// An arm, along its own length from the collar out: `[radius, how far out]`.
const ARM = [[0.5, 2.3], [0.5, 2.44], [0.72, 2.44], [0.72, 2.6], [0.64, 2.62], [0.64, 3.96], [0.76, 3.98], [0.76, 4.12], [0.7, 4.14], [0.84, 4.3], [0.84, 5.4], [0.92, 5.42], [0.92, 5.58], [0.8, 5.62], [0.74, 5.95]];
// What stands where the arm on the open side would: a capped port.
const PORT = [[0.5, 2.0], [0.5, 2.3], [0.6, 2.32], [0.6, 2.5], [0.44, 2.54], [0.4, 2.62], [0, 2.62]];
// The elbow's cup, from which a pillar rises, over the elbow's own ball.
const CUP = [[0.68, 0.26], [0.8, 0.36], [0.8, 0.5], [0.66, 0.6], [0.46, 0.78], [0.36, 0.98], [0.3, 1.0], [0.27, 1.12], [0.16, 1.12]];
// Hoses bent round an arm: how far out along it each is, how wide it is bent and how fat it is.
const HOSES = [[2.84, 1.04, 0.15], [3.3, 1.08, 0.155], [3.8, 1.12, 0.155]];
// The pillars, from the blob's own level up to the elbow: half of the outline, which is the same
// the other way up. The bands are between the slits, and the light climbs from the middle.
const HALF_PILLAR = [
  [0.375, 0], [0.375, 0.3], [0.31, 0.3], [0.31, 0.345], [0.37, 0.345], [0.36, 0.86], [0.29, 0.86], [0.29, 0.905], [0.35, 0.905], [0.27, 1.62], [0.235, 1.66], [0.2, 1.7],
  [0.19, 2.25], [0.15, 2.27], [0.15, 2.31], [0.185, 2.33], [0.18, 3.24],
];
const SLITS = [[0.3, 0.345], [0.86, 0.905]];

function gatherMachine(gathering, over) {
  const put = (g, at, skin, part) => gathering.put(g, over.clone().multiply(at), skin, part);
  const still = new Matrix4();
  put(turned(BOWL.toReversed()), still, [...DARK.slice(0, 3), 0.05]);
  // What is deep in the dish is shut in by the domes, and so are the feet of the domes.
  put(turned(WALL.toReversed()), still, [0.2, 0.6, 0.8, 0.75]);
  put(turned(LIP), still, STEEL);
  put(turned(DRUM), still, DARK);
  put(turned(PLATE), still, BEATEN);
  put(turned(HOUSING), still, DARK);
  put(turned(TRUNK), still, DARK);
  for (const [r, y, fat, skin] of [[CAGES.ring, -CAGES.ringDown, 0.13, STEEL], [1.62, -0.92, 0.09, STEEL], [2.48, -1.14, 0.16, HOSE]]) {
    put(new TorusGeometry(r, fat, 18, 110).rotateX(Math.PI / 2), place(0, y, 0), skin);
  }
  // Struts between the drum and the ring the cages stand on.
  for (let i = 0; i < CAGES.count; i++) {
    const a = (i / CAGES.count) * Math.PI * 2;
    put(block(0.1, 0.84, 0.11), along([Math.sin(a) * 1.6, -0.66, Math.cos(a) * 1.6], [Math.sin(a), 0.12, Math.cos(a)], a), DARK);
  }

  // ---- the domes
  for (let k = 0; k <= DOMES.round; k++) {
    const a = ((k - 0.5) / DOMES.round) * Math.PI * 2;
    const r = k ? DOMES.rest : DOMES.middle;
    const out = k ? DOMES.out : 0;
    put(new SphereGeometry(r, 30, 14, 0, Math.PI * 2, 0, Math.PI * 0.62), place(Math.sin(a) * out, DOMES.floor, Math.cos(a) * out), (y) => [0.13, 0.85, 0.85, Math.min(Math.max((y / r - 0.12) / 0.62, 0.02), 1)], [k, 0, DRIVEN]);
  }

  // ---- the clamps of the cages, with the arms that hold them out
  for (let i = 0; i < CAGES.count; i++) {
    const { middle } = cageAt(i);
    middle[1] += MOUTH;
    const a = ((i + 0.5) / CAGES.count) * Math.PI * 2;
    const [s, co] = [Math.sin(a), Math.cos(a)];
    const foot = [s * CAGES.ring, -CAGES.ringDown, co * CAGES.ring];
    put(block(0.27, 0.27, 0.3), along(foot, [0, 1, 0], a), DARK);
    put(block(0.31, 0.06, 0.34), along([foot[0], foot[1] + 0.08, foot[2]], [0, 1, 0], a), STEEL);
    const up = [0, 1, 2].map((q) => middle[q] - foot[q]);
    const far = Math.hypot(...up);
    const stem = far - CAGES.size;
    put(block(0.075, stem, 0.05), along([0, 1, 2].map((q) => foot[q] + (up[q] / far) * (stem / 2)), up, a), DARK);
    // The pin through the cage points at the blob.
    const to = [-middle[0], MOUTH - middle[1], -middle[2]];
    put(block(0.062, CAGES.pin * 2, 0.062), along(middle, to, 0.6), STEEL);
    put(new SphereGeometry(0.052, 12, 8), place(...middle), STEEL);
  }

  // ---- the arms
  for (let i = 0; i < ARMS.count; i++) {
    const [x, z] = armWay(i);
    const way = [x, 0, z];
    const out = (far) => [x * far, -ARMS.down, z * far];
    const lies = along([0, -ARMS.down, 0], way);
    if (i === ARMS.open) {
      put(turned(PORT, 44), lies, DARK);
      continue;
    }
    put(turned(ARM, 44), lies, DARK);
    HOSES.forEach(([far, r, fat], k) => {
      // Not quite a whole turn: both ends go into the block on the arm's far side.
      const g = new TorusGeometry(r, fat, 18, 64, Math.PI * 1.62).rotateZ(-Math.PI * 0.31).rotateX(Math.PI / 2);
      const lean = [x + 0.05 * (k % 2 ? 1 : -1), 0.1 * (k % 2 ? 1 : -1), z];
      const middle = out(far);
      middle[1] += 0.2;
      // The gap in the turn is on the side away from the blob.
      put(g, facedAway(middle, lean), HOSE);
      put(block(1.3, 0.34, 0.34), facedAway([middle[0], middle[1] - r * 0.86, middle[2]], way), DARK);
    });
    const elbow = out(ARMS.elbow);
    put(new SphereGeometry(0.76, 36, 22), place(...elbow), ROUGH);
    put(turned(CUP, 40), place(...elbow), ROUGH);
    // A thinner strut goes on from the elbow into the dark.
    put(turned([[0.24, 0.5], [0.24, 2.1], [0.36, 2.14], [0.36, 2.5], [0.24, 2.54], [0.2, 7.5]], 24), along(elbow, [x * 0.3, -1, z * 0.3]), DARK);
    put(turned([[0.44, 0.58], [0.44, 0.84], [0.24, 0.9]], 28), along(elbow, [x * 0.3, -1, z * 0.3]), DARK);
  }
}
// Turns a hose's ring to stand square to `way`, with its gap downwards.
function facedAway(at, way) {
  const y = new Vector3(...way).normalize();
  const x = new Vector3().crossVectors(y, UP).normalize();
  const z = new Vector3().crossVectors(x, y);
  return new Matrix4().makeBasis(x, y, z).setPosition(...at);
}

// Every part that does not move by itself, as one geometry.
export function gatherWorks() {
  const gathering = createGathering();
  gatherMachine(gathering, place(0, -MOUTH, 0));
  gathering.turnOver();
  let quarter = 0;
  const line = [...HALF_PILLAR.map(([r, y]) => [r, -y]).toReversed(), ...HALF_PILLAR.slice(1)];
  for (let i = 0; i < ARMS.count; i++) {
    if (i === ARMS.open) continue;
    const [x, z] = armWay(i);
    const channel = PILLAR_FROM + quarter++;
    // The slits glow; so that they do, what lies in one is told how far up the pillar it is.
    const part = (y) => {
      const k = SLITS.findIndex(([a, b]) => Math.abs(y) > a - 0.001 && Math.abs(y) < b + 0.001);
      return k < 0 ? [-1, 0, 0] : [channel, 0.25 + k * 0.4, 0];
    };
    gathering.put(turned(line, 36), place(x * ARMS.elbow, 0, z * ARMS.elbow), STEEL, part);
  }
  return gathering.done();
}

// The same, gathered once and kept, as a look is built afresh each time it is put on. Each look has a
// copy that shares its lists.
let kept = null;
function works() {
  kept ??= gatherWorks();
  const g = new BufferGeometry();
  for (const [name, list] of Object.entries(kept.attributes)) g.setAttribute(name, new BufferAttribute(list.array, list.itemSize));
  return g.setIndex(new BufferAttribute(kept.index.array, 1));
}

// The machinery for the look being built, lit by `light` (duke-light.js).
export function createWorks(light) {
  const group = new Group();
  // How loud each channel stands, 0 to 1.
  const levels = new Array(CHANNELS).fill(0);
  const heard = uniformArray(levels, 'float');

  const material = new MeshBasicNodeMaterial();
  const part = attribute('part', 'vec3');
  const loud = heard.element(part.x.max(0).toInt()).mul(part.x.greaterThanEqual(0).toFloat());
  material.positionNode = Fn(() => {
    // Domes are driven towards the blob, which is up below it and down above it.
    const p = positionLocal.toVar();
    p.y.addAssign(p.y.sign().negate().mul(loud).mul(part.z));
    return p;
  })();
  const skin = varying(attribute('skin', 'vec4'));
  // A dome shines more on its own stretch, and a slit glows once its quarter has climbed to it.
  const lit = varying(vec2(loud.mul(part.z.greaterThan(0).toFloat()), smoothstep(part.y.sub(0.12), part.y.add(0.16), loud).mul(part.y.greaterThan(0).toFloat())));
  material.colorNode = light.finish(light.surface(positionWorld, varying(normalLocal), skin, lit));
  const mesh = new Mesh(works(), material);
  mesh.frustumCulled = false;
  group.add(mesh);

  // The rings of the cages, two to each, which turn within one another.
  const count = CAGES.count * 2;
  const rings = new InstancedMesh(new TorusGeometry(CAGES.size, 0.019, 8, 40), new MeshBasicNodeMaterial(), count * 3);
  rings.material.colorNode = light.finish(light.surface(positionWorld, varying(normalLocal), vec4(0.14, 0, 0.8, 1), vec2(0)));
  rings.frustumCulled = false;
  group.add(rings);
  const cages = Array.from({ length: count }, (_, i) => cageAt(i));
  const spin = { at: 0 };
  const turn = new Quaternion();
  const tilt = new Quaternion();
  const one = new Vector3(1, 1, 1);
  const at = new Vector3();
  const axis = new Vector3();
  const matrix = new Matrix4();

  // `bands` are the eight stretches round the dishes, `bass` what drives the middle domes,
  // `quarters` the pillars', and `turns` how fast the cages turn, in radians a second.
  function frame(dt, { bands, bass, quarters, turns }) {
    levels[0] = bass;
    for (let i = 0; i < DOMES.round; i++) levels[i + 1] = bands[i];
    for (let i = 0; i < 4; i++) levels[PILLAR_FROM + i] = quarters[i];
    spin.at = (spin.at + dt * turns) % (Math.PI * 200);
    cages.forEach(({ middle }, i) => {
      at.set(...middle);
      for (let k = 0; k < 3; k++) {
        turn.setFromAxisAngle(axis.set(k === 0 ? 1 : 0.2, k === 1 ? 1 : 0.1, k === 2 ? 1 : 0.15).normalize(), spin.at * (k === 1 ? 1 : -0.7) * (i % 2 ? 1 : -1) + i * 1.3 + k * 1.05);
        tilt.setFromAxisAngle(UP, i + k * 1.57);
        rings.setMatrixAt(i * 3 + k, matrix.compose(at, turn.multiply(tilt), one));
      }
    });
    rings.instanceMatrix.needsUpdate = true;
  }
  return { group, frame };
}
