// What hangs in the air of the dock (see scene/launchbay.js): steam that leaks from the
// glands of the rams and blows from the machine's vents when it wakes, each puff a soft
// sheet turned to the eye and lit by the dock's lamps where it is, and the beams of the
// floodlamps.
import { AdditiveBlending, CylinderGeometry, DoubleSide, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshBasicNodeMaterial, PlaneGeometry, Quaternion, Vector3 } from 'three/webgpu';
import { Fn, abs, attribute, cameraViewMatrix, dot, exp, float, fract, max, mix, normalWorld, normalize, positionGeometry, positionWorld, sin, smoothstep, uv, varying, vec3, vec4 } from 'three/tsl';
import { FIRST, LAMPS, GIANT_Z, BAYS, RAM, bayZ } from './dock-site.js';
import { mx_noise_float } from './noise.js';

// Where steam comes from: `[x, y, z, which way it goes (x, y, z), how large it grows, from
// the machine (1) or a leak (0)]`, and how many puffs follow one another from each place.
const PUFFS = 5;
const sources = () => {
  const list = [];
  for (const side of [-1, 1]) {
    for (let n = 0; n < BAYS.rams; n++) list.push([side * (RAM.out + 0.2), RAM.y + 1.2, bayZ(n), -side * 0.5, 1.5, 0.2, 2.2, 0]);
    list.push([side * 5.1, 12.4, GIANT_Z + 6, side * 0.8, 1.0, 3.2, 6.5, 1]);
    list.push([side * 11.4, 14.7, GIANT_Z + 5.2, side * 0.3, 0.6, 3.6, 5.5, 1]);
    list.push([side * 5.6, 23.4, GIANT_Z - 7, side * 0.4, 4.4, 0.2, 7, 1]);
    list.push([side * 8.4, 9.6, GIANT_Z + 3, side * 1.4, 0.8, 1.6, 5, 1]);
  }
  return list;
};
// How long a puff lasts, in seconds, and how thick it is at its thickest: a leak's, and the
// machine's when it wakes.
const LASTS = 2.4;
const THICK = [0.2, 0.55];
// A beam's length, how wide it is at its lamp and at its end, in world units, and how
// bright, as a share of its lamp.
const BEAM = { long: 34, from: 0.5, to: 5.2, bright: 0.00016 };

export function createSteam(s, dock) {
  const group = new Group();
  const made = [];

  // ---- the steam ---------------------------------------------------------------------

  const list = sources();
  const count = list.length * PUFFS;
  const from = new Float32Array(count * 4);
  const going = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const [x, y, z, dx, dy, dz, large, whose] = list[i % list.length];
    from.set([x, y, z, Math.floor(i / list.length) / PUFFS + ((i % list.length) * 0.37) % 1], i * 4);
    going.set([dx, dy, dz, whose ? large : -large], i * 4);
  }
  const plane = new PlaneGeometry(1, 1);
  const sheets = new InstancedBufferGeometry();
  sheets.setIndex(plane.index);
  sheets.setAttribute('position', plane.getAttribute('position'));
  sheets.setAttribute('uv', plane.getAttribute('uv'));
  sheets.setAttribute('leaves', new InstancedBufferAttribute(from, 4));
  sheets.setAttribute('goes', new InstancedBufferAttribute(going, 4));
  sheets.instanceCount = count;

  const steam = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  const leaves = attribute('leaves', 'vec4');
  const goes = attribute('goes', 'vec4');
  // How far through its life a puff is, and a number of its own that changes each time.
  const life = s.time.div(LASTS).add(leaves.w);
  const t = fract(life).toVar();
  const own = life.floor().mul(0.731).add(leaves.w.mul(17)).add(leaves.x);
  const large = abs(goes.w);
  const blown = float(1).sub(exp(t.mul(-2.2)));
  const middle = leaves.xyz.add(goes.xyz.mul(blown).mul(LASTS * 0.75)).add(vec3(sin(own.mul(7)), t.mul(1.6), sin(own.mul(11))).mul(t).mul(large.mul(0.16)));
  const wide = large.mul(blown.mul(0.9).add(0.12));
  // Turned to the eye by the view's own right and up.
  const right = vec3(cameraViewMatrix[0].x, cameraViewMatrix[1].x, cameraViewMatrix[2].x);
  const up = vec3(cameraViewMatrix[0].y, cameraViewMatrix[1].y, cameraViewMatrix[2].y);
  steam.positionNode = middle.add(right.mul(positionGeometry.x).add(up.mul(positionGeometry.y)).mul(wide));
  const strength = goes.w.greaterThan(0).select(dock.heat.mul(THICK[1]), s.signals.beat.mul(0.6).add(0.4).mul(THICK[0]));
  const shown = varying(vec4(strength.mul(smoothstep(0, 0.1, t)).mul(smoothstep(0.25, 1, t).oneMinus()), own, t, 0));
  const shine = varying(dock.dim(middle, vec3(0, 0.3, 0.95), vec3(0.85), float(1)));
  steam.colorNode = Fn(() => dock.finished(shine.mul(0.9)))();
  steam.opacityNode = Fn(() => {
    const at = uv().sub(0.5).mul(2).toVar();
    const curl = mx_noise_float(vec3(at.mul(1.3), shown.y.add(shown.z.mul(0.8)))).mul(0.55).add(mx_noise_float(vec3(at.mul(3.1), shown.y.mul(1.7).sub(shown.z))).mul(0.3));
    const soft = smoothstep(0.1, 1, dot(at, at).sub(curl.mul(0.7))).oneMinus();
    return soft.mul(curl.mul(0.7).add(0.75)).mul(shown.x).mul(smoothstep(0.75, 1, max(abs(at.x), abs(at.y))).oneMinus()).clamp(0, 1).mul(mix(1, 0.5, s.light));
  })();
  const puffs = new Mesh(sheets, steam);
  puffs.frustumCulled = false;
  puffs.renderOrder = 3;
  group.add(puffs);
  made.push(plane, sheets, steam);

  // ---- the beams -----------------------------------------------------------------------

  const cone = new CylinderGeometry(BEAM.from, BEAM.to, BEAM.long, 40, 1, true);
  cone.translate(0, -BEAM.long / 2, 0);
  const down = new Vector3(0, -1, 0);
  const turn = new Quaternion();
  const way = new Vector3();
  made.push(cone);
  for (let i = 0; i < 4; i++) {
    const [x, y, z] = LAMPS[FIRST.floods + i].at;
    const beam = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide });
    beam.colorNode = Fn(() => {
      const v = normalize(s.camera.position.sub(positionWorld));
      // Thickest where the eye looks through the middle of it, and spent by its end.
      const through = abs(dot(normalize(normalWorld), v)).pow(2.4);
      const along = uv().y;
      return dock.glows.element(FIRST.floods + i).mul(BEAM.bright).mul(through).mul(along.pow(2.2)).mul(s.light.oneMinus());
    })();
    const mesh = new Mesh(cone, beam);
    way.set(-x * 0.42, 12 - y, GIANT_Z + 5 - z).normalize();
    turn.setFromUnitVectors(down, way);
    mesh.matrixAutoUpdate = false;
    mesh.matrix.compose(new Vector3(Math.sign(x) * 15, y + 0.3, z + 1.4), turn, new Vector3(1, 1, 1));
    mesh.matrixWorld.copy(mesh.matrix);
    mesh.frustumCulled = false;
    mesh.renderOrder = 2;
    group.add(mesh);
    made.push(beam);
  }

  return { object: group, dispose() { for (const thing of made) thing.dispose(); } };
}
