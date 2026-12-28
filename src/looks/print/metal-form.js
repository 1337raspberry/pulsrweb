// Solid things for the flat pictures that are not tubes: a surface laid out by a formula in the
// vertex shader, so that the sound can move it, with its normal worked out from the same
// formula; or one turned on a lathe, laid out once in ordinary code.
import { BufferGeometry, DoubleSide, Float32BufferAttribute, Mesh, MeshBasicNodeMaterial } from 'three/webgpu';
import { Fn, attribute, cameraPosition, cross, dot, modelWorldMatrix, normalize, select, varyingProperty, vec3, vec4 } from 'three/tsl';
import { taking } from '../lib/ridge-rays.js';

// A net of `across` by `along` squares, `copies` times over: each point has its place in the
// net, 0 to 1 both ways, and the number of its copy.
export function netOf(across, along, copies = 1) {
  const at = [];
  const index = [];
  for (let k = 0; k < copies; k++) {
    const first = at.length / 3;
    for (let j = 0; j <= along; j++) for (let i = 0; i <= across; i++) at.push(i / across, j / along, k);
    for (let j = 0; j < along; j++) for (let i = 0; i < across; i++) {
      const a = first + j * (across + 1) + i;
      const b = a + across + 1;
      index.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(at, 3));
  geometry.setIndex(index);
  return geometry;
}

// Surfaces turned round the z axis in one mesh, with `round` sides, each from an outline of
// `points`, [radius, z]. A corner is a point given twice. Each point carries `[turn, way,
// part]`: how far round it is, 0 to 1, how far along the outline in units, counted from `from`
// or else on from the end of the outline before, and its outline's number.
export function turnedOf(outlines, round) {
  const [at, out, info, index] = [[], [], [], []];
  let way = 0;
  outlines.forEach(({ points, from = way }, part) => {
    const first = at.length / 3;
    way = from;
    points.forEach(([r, z], j) => {
      const step = (a, b) => (b ? [b[0] - a[0], b[1] - a[1]] : [0, 0]);
      let [before, after] = [j ? step(points[j - 1], points[j]) : [0, 0], step(points[j], points[j + 1])];
      const long = Math.hypot(...before);
      way += long;
      if (long < 1e-6) before = after;
      if (Math.hypot(...after) < 1e-6) after = before;
      const unit = ([x, y]) => [x / (Math.hypot(x, y) || 1), y / (Math.hypot(x, y) || 1)];
      const [a, b] = [unit(before), unit(after)];
      const [dr, dz] = unit([a[0] + b[0], a[1] + b[1]]);
      for (let k = 0; k <= round; k++) {
        const t = (k / round) * Math.PI * 2;
        at.push(Math.cos(t) * r, Math.sin(t) * r, z);
        out.push(-Math.cos(t) * dz, -Math.sin(t) * dz, dr);
        info.push(k / round, way, part);
      }
    });
    for (let j = 0; j < points.length - 1; j++) for (let k = 0; k < round; k++) {
      const a = first + j * (round + 1) + k;
      const b = a + round + 1;
      index.push(a, a + 1, b, b, a + 1, b + 1);
    }
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(at, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(out, 3));
  geometry.setAttribute('info', new Float32BufferAttribute(info, 3));
  geometry.setIndex(index);
  return geometry;
}

// A mesh of either. `place(u, v, k)` is the formula of a net's; a turned one has none. `near` is
// how far apart the points are from which its normal is worked out, across and along. `colour`
// is given where a point is (`p`, in the world), the way its surface faces (`n`, towards the
// eye), the way to the eye, its place (`at`: u, v and k, or turn, way and part) and whether it is seen
// from the side its normal is on (`outer`, 1 or 0).
export function formOf(geometry, { place = null, near = [0.004, 0.004], colour, transparent = false }) {
  const vAt = varyingProperty('vec3', 'vFormAt');
  const vPlace = varyingProperty('vec3', 'vFormPlace');
  const vOut = varyingProperty('vec3', 'vFormOut');
  const placed = place && Fn(([u, v, k]) => place(u, v, k)).setLayout(taking('formPlace', 'vec3', { u: 'float', v: 'float', k: 'float' }));
  const material = new MeshBasicNodeMaterial({ side: DoubleSide, fog: false, transparent });
  material.positionNode = Fn(() => {
    const at = attribute('position', 'vec3');
    const p = at.toVar();
    const n = vec3(0, 0, 1).toVar();
    if (place) {
      p.assign(placed(at.x, at.y, at.z));
      const along = placed(at.x, at.y.add(near[1]), at.z).sub(placed(at.x, at.y.sub(near[1]), at.z));
      const across = placed(at.x.add(near[0]), at.y, at.z).sub(placed(at.x.sub(near[0]), at.y, at.z));
      n.assign(cross(across, along));
      vPlace.assign(at);
    } else {
      n.assign(attribute('normal', 'vec3'));
      vPlace.assign(attribute('info', 'vec3'));
    }
    vOut.assign(modelWorldMatrix.mul(vec4(n, 0)).xyz);
    vAt.assign(modelWorldMatrix.mul(vec4(p, 1)).xyz);
    return p;
  })();
  const shown = Fn(() => {
    const toEye = normalize(cameraPosition.sub(vAt)).toVar();
    const n = normalize(vOut).toVar();
    const outer = select(dot(n, toEye).greaterThan(0), 1, 0).toVar();
    n.mulAssign(outer.mul(2).sub(1));
    return vec4(colour({ p: vAt, n, toEye, at: vPlace, outer }));
  })();
  material.colorNode = shown;
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  return mesh;
}
