// Beach balls: blown-up PVC in six panels, white between three colours, that the light
// comes through. Dropped on the beat, they bounce on the waves, on the shallows and on the
// sand, light enough that none goes under, and one that lands in the water dents it. The
// same colours in any palette; the first is the big one.
import { BufferAttribute, BufferGeometry, DoubleSide, Group, Mesh, MeshBasicNodeMaterial } from 'three/webgpu';
import { attribute, float, modelWorldMatrix, modelWorldMatrixInverse, normalize, positionGeometry, varying, vec3, vec4 } from 'three/tsl';
import { calmSky } from '../lib/line-metal.js';
import { dropper } from '../lib/object-kit.js';
import { joined, painted, pvc } from '../lib/pvc.js';

// Each ball's radius, in world units, in the order they are shown.
const SIZES = [0.6, 0.48, 0.54];
// How much of its speed a ball keeps when it bounces.
const BOUNCE = 0.72;
// The plastic's colours, as linear red, green and blue, and how much of each is print: the
// colours are clear, the white is milky.
const WHITE = [0.9, 0.88, 0.82, 0.45];
const COLOURS = [[0.85, 0.03, 0.05, 0], [0.02, 0.2, 0.8, 0], [1, 0.72, 0.02, 0]];
// The panels round the ball, and the angle from each pole that its cap reaches to, in radians.
const PANELS = 6;
const CAP = 0.2;
// The points across a panel and down it, round a cap and out from its middle.
const PANEL_POINTS = [10, 22];
const CAP_POINTS = [36, 3];

// A patch of the ball of radius 1 about the origin, its poles on y: from the angle `east`
// round it to `west`, and from `top` down from the pole to `foot`, with `across` by `down`
// faces. `weld(round, fall)` is how far a point at those two angles is from a seam.
function patch([east, west], [top, foot], [across, down], weld) {
  const count = (across + 1) * (down + 1);
  const position = new Float32Array(count * 3);
  const welds = new Float32Array(count);
  for (let j = 0, p = 0; j <= down; j++) {
    const fall = top + ((foot - top) * j) / down;
    for (let i = 0; i <= across; i++, p++) {
      const round = east + ((west - east) * i) / across;
      position.set([Math.sin(fall) * Math.cos(round), Math.cos(fall), Math.sin(fall) * Math.sin(round)], p * 3);
      welds[p] = weld(round, fall);
    }
  }
  const index = [];
  for (let j = 0; j < down; j++) {
    for (let i = 0; i < across; i++) {
      const a = j * (across + 1) + i;
      const below = a + across + 1;
      index.push(a, a + 1, below, a + 1, below + 1, below);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  // On a ball about the origin a point's normal is the point.
  geometry.setAttribute('normal', new BufferAttribute(position.slice(), 3));
  geometry.setIndex(index);
  return { geometry, welds };
}

// A beach ball of radius 1: its panels and its two caps as one geometry.
export function beachballGeometry() {
  const parts = [];
  const add = ({ geometry, welds }, paint) => {
    let n = 0;
    parts.push(painted(geometry, paint, () => welds[n++]));
  };
  const wide = (Math.PI * 2) / PANELS;
  for (let n = 0; n < PANELS; n++) {
    const [east, west] = [n * wide, (n + 1) * wide];
    // To the nearer of the panel's two sides, along the ball, and of the caps' rims.
    const weld = (round, fall) => Math.min(Math.sin(fall) * (round - east), Math.sin(fall) * (west - round), fall - CAP, Math.PI - CAP - fall);
    add(patch([east, west], [CAP, Math.PI - CAP], PANEL_POINTS, weld), n % 2 ? WHITE : COLOURS[(n / 2) % COLOURS.length]);
  }
  add(patch([0, Math.PI * 2], [0, CAP], CAP_POINTS, (_, fall) => CAP - fall), WHITE);
  add(patch([0, Math.PI * 2], [Math.PI - CAP, Math.PI], CAP_POINTS, (_, fall) => fall - (Math.PI - CAP)), WHITE);
  return joined(parts);
}

export default {
  name: 'beachballs',
  most: SIZES.length,
  needs: 'surface',
  build: (o) => {
    const sky = (d) => (o.sky ? o.sky(d) : calmSky(o.shared, d));
    // The physics knows the water as level and still: what is drawn rides up and down
    // with the water under its middle as well.
    const lift = o.water?.lift ?? (() => float(0));
    const middle = modelWorldMatrix.mul(vec4(0, 0, 0, 1)).xyz;
    const world = modelWorldMatrix.mul(vec4(positionGeometry, 1)).xyz.add(vec3(0, lift(middle.xz), 0));
    const drawn = pvc(varying(normalize(modelWorldMatrix.mul(vec4(attribute('normal', 'vec3'), 0)).xyz)), sky);
    // Both sides are drawn, the far wall first, so that it shows through the near one.
    const material = new MeshBasicNodeMaterial({ transparent: true, side: DoubleSide });
    material.positionNode = modelWorldMatrixInverse.mul(vec4(world, 1)).xyz;
    material.colorNode = drawn.colour;
    material.opacityNode = drawn.opacity;

    const geometry = beachballGeometry();
    const object = new Group();
    const items = SIZES.map((size) => {
      const mesh = new Mesh(geometry, material);
      mesh.frustumCulled = false;
      mesh.visible = false;
      // After the sea, which is drawn see-through too where it is only a film.
      mesh.renderOrder = 2;
      object.add(mesh);
      const body = o.world.add({ radius: size, mass: size ** 3, bounce: BOUNCE });
      body.live = false;
      // It mirrors the sky alone, and is in no picture of the surroundings.
      return { body, size, mesh, unread: o.reader(mesh, null) };
    });
    const drop = dropper(o, items);

    return {
      object,
      // Shows the first `n`; the bodies of the rest leave the world until shown again.
      setCount(n) {
        const count = Math.min(Math.max(Math.round(n), 0), SIZES.length);
        items.forEach((item, i) => { item.body.live = i < count; });
      },
      frame(tick) {
        drop(tick);
        for (const { body, size, mesh, shown } of items) {
          mesh.visible = shown > 0;
          if (!mesh.visible) continue;
          mesh.position.set(body.x, body.y, body.z);
          mesh.quaternion.fromArray(body.q);
          mesh.scale.setScalar(Math.max(size * shown, 1e-4));
          if (body.landed) o.water?.splash?.(body.x, body.z, Math.hypot(body.vx, body.vy, body.vz));
        }
      },
      dispose() {
        for (const item of items) {
          o.world.remove(item.body);
          item.unread();
        }
        geometry.dispose();
        material.dispose();
      },
    };
  },
};
