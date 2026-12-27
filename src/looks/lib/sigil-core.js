// The machine in the middle of the `sigil` emblem that its thorns come out from behind: two
// shields of polished plate that meet in a toothed seam and part on the beat, the ring they
// ride in, and the lamp behind them. One mesh of merged pieces, each vertex marked with what
// it is made of and which half it moves with.
import { BoxGeometry, CylinderGeometry, ExtrudeGeometry, Float32BufferAttribute, LatheGeometry, Matrix4, Path, Quaternion, Shape, TorusGeometry, Vector2, Vector3 } from 'three/webgpu';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

// What a piece is made of: polished plate, brushed metal, black rubber, or the lamp.
export const PLATE = 0;
export const BRUSHED = 1;
export const RUBBER = 2;
export const LAMP = 3;

// How much larger than drawn here the whole of it is made, across and up.
const SCALE = 1.18;
const FORWARD = new Vector3(0, 0, 1);

// One half's shield, on the right: its outline, hooked at the top and drawn to a point below.
function shieldShape(inset = 0) {
  const s = new Shape();
  const k = 1 - inset;
  s.moveTo(0.045, 1.02 * k);
  s.bezierCurveTo(0.12 * k, 0.86 * k, 0.34 * k, 0.8 * k, 0.62 * k, 0.98 * k);
  s.bezierCurveTo(0.56 * k, 0.7 * k, 0.7 * k, 0.52 * k, 1.12 * k, 0.44 * k);
  s.bezierCurveTo(0.9 * k, 0.26 * k, 0.86 * k, 0.06 * k, 1.06 * k, -0.2 * k);
  s.bezierCurveTo(0.74 * k, -0.18 * k, 0.62 * k, -0.42 * k, 0.66 * k, -0.78 * k);
  s.bezierCurveTo(0.44 * k, -0.66 * k, 0.22 * k, -0.96 * k, 0.045, -1.62 * k);
  s.lineTo(0.045, 1.02 * k);
  return s;
}

// Turns every flat face that looks straight ahead or straight back to face just that way: its
// corners are shared with the rounded edge, and would lean the whole face with them.
function level(geometry) {
  const { position: p, normal: n } = geometry.attributes;
  for (let i = 0; i < p.count; i += 3) {
    const z = p.getZ(i);
    if (Math.abs(p.getZ(i + 1) - z) + Math.abs(p.getZ(i + 2) - z) > 1e-5) continue;
    for (let k = 0; k < 3; k++) n.setXYZ(i + k, 0, 0, Math.sign(n.getZ(i + k)));
  }
}

// A slot with round ends, cut through a plate from (x0, y0) to (x1, y1), `r` half its width.
function slot(x0, y0, x1, y1, r) {
  const a = Math.atan2(y1 - y0, x1 - x0);
  const p = new Path();
  p.absarc(x1, y1, r, a - Math.PI / 2, a + Math.PI / 2, false);
  p.absarc(x0, y0, r, a + Math.PI / 2, a + (3 * Math.PI) / 2, false);
  p.closePath();
  return p;
}

// The core's geometry. Each vertex carries `made`: what it is made of, and which half it
// goes with (-1 left, 1 right, 0 neither).
export function coreGeometry() {
  const pieces = [];
  const matrix = new Matrix4();
  const turn = new Quaternion();
  const one = new Vector3(1, 1, 1);
  // `mirrored` pieces are put in on both sides: the left's triangles are turned round, or
  // they would face inwards.
  const put = (made, geometry, side = 0) => {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    if (g !== geometry) geometry.dispose();
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    const count = g.attributes.position.count;
    const both = side ? [1, -1] : [0];
    for (const half of both) {
      const copy = half === -1 ? g.clone() : g;
      if (half === -1) {
        for (const name of ['position', 'normal']) {
          const a = copy.attributes[name];
          for (let i = 0; i < count; i += 3) {
            const [p, q, r] = [0, 1, 2].map((k) => [-a.getX(i + k), a.getY(i + k), a.getZ(i + k)]);
            a.setXYZ(i, ...p);
            a.setXYZ(i + 1, ...r);
            a.setXYZ(i + 2, ...q);
          }
        }
      }
      const marks = new Float32Array(count * 2);
      for (let i = 0; i < count; i++) marks.set([made, half], i * 2);
      copy.setAttribute('made', new Float32BufferAttribute(marks, 2));
      pieces.push(copy);
    }
  };
  const at = (geometry, x, y, z, about = null, angle = 0) => {
    turn.identity();
    if (about) turn.setFromAxisAngle(about, angle);
    return geometry.applyMatrix4(matrix.compose(new Vector3(x, y, z), turn, one));
  };
  const plateOf = (shape, deep, bevel) => {
    const g = new ExtrudeGeometry(shape, { depth: deep, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 4, curveSegments: 18 });
    const smooth = toCreasedNormals(g, 0.5);
    if (smooth !== g) g.dispose();
    level(smooth);
    return smooth;
  };
  const turned = (profile, segments = 96) => {
    const g = new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y)), segments).toNonIndexed();
    const creased = toCreasedNormals(g, 0.5);
    if (creased !== g) g.dispose();
    return creased;
  };

  // The shields, slotted, and a smaller one standing on each.
  const lower = shieldShape();
  lower.holes.push(slot(0.34, 0.5, 0.6, 0.62, 0.032), slot(0.34, 0.38, 0.7, 0.5, 0.032), slot(0.34, 0.26, 0.64, 0.36, 0.032));
  put(PLATE, at(plateOf(lower, 0.12, 0.055), 0, 0, 0.5), 1);
  const upper = new Shape();
  upper.moveTo(0.045, 0.2);
  upper.bezierCurveTo(0.2, 0.16, 0.42, 0.14, 0.72, 0.08);
  upper.bezierCurveTo(0.48, -0.08, 0.44, -0.26, 0.46, -0.52);
  upper.bezierCurveTo(0.3, -0.42, 0.16, -0.7, 0.045, -1.16);
  upper.lineTo(0.045, 0.2);
  put(PLATE, at(plateOf(upper, 0.1, 0.045), 0, 0, 0.67), 1);

  // The seam's teeth: on one side and then the other, so that they mesh when it is shut.
  for (let i = 0; i < 11; i++) {
    const y = 0.72 - i * 0.155;
    const side = i % 2 ? 1 : -1;
    const tooth = at(new BoxGeometry(0.17, 0.075, 0.12), side * 0.045, y, 0.74);
    const g = tooth.toNonIndexed();
    tooth.dispose();
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    const marks = new Float32Array(g.attributes.position.count * 2);
    for (let k = 0; k < marks.length; k += 2) marks.set([BRUSHED, side], k);
    g.setAttribute('made', new Float32BufferAttribute(marks, 2));
    pieces.push(g);
  }

  // Bolts, six-sided, each in a round seat.
  for (const [x, y, z, r] of [[0.2, 0.84, 0.5, 0.045], [0.9, 0.38, 0.5, 0.04], [0.8, 0.0, 0.5, 0.036], [0.54, -0.58, 0.5, 0.036], [0.14, 0.07, 0.65, 0.034], [0.5, 0.035, 0.65, 0.028], [0.36, -0.36, 0.65, 0.028], [0.12, -0.72, 0.65, 0.028]]) {
    put(RUBBER, at(new CylinderGeometry(r * 1.45, r * 1.45, 0.02, 20), x, y, z + 0.17, new Vector3(1, 0, 0), Math.PI / 2), 1);
    put(BRUSHED, at(new CylinderGeometry(r * 0.92, r, 0.05, 6), x, y, z + 0.19, new Vector3(1, 0, 0), Math.PI / 2), 1);
  }

  // The ring they ride in: a stepped rim, a ribbed band inside it and a rubber seal.
  const upright = (g) => at(g, 0, 0, 0, new Vector3(1, 0, 0), Math.PI / 2);
  put(PLATE, upright(turned([[0.86, -0.2], [1.1, -0.2], [1.16, -0.13], [1.16, -0.05], [1.11, 0], [1.11, 0.06], [1.07, 0.1], [0.99, 0.1], [0.96, 0.06], [0.86, 0.06]], 128)));
  put(RUBBER, upright(new TorusGeometry(0.84, 0.045, 10, 96).rotateX(Math.PI / 2)));
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2;
    const long = i % 6 === 0 ? 0.17 : 0.1;
    put(BRUSHED, at(new BoxGeometry(long, 0.035, 0.07), Math.cos(a) * (1.16 + long / 2 - 0.03), Math.sin(a) * (1.16 + long / 2 - 0.03), 0.06, FORWARD, a));
  }

  // The lamp behind the seam: a disc, with a fan of fins in front of it.
  put(LAMP, at(new CylinderGeometry(0.6, 0.6, 0.02, 64), 0, 0, 0.34, new Vector3(1, 0, 0), Math.PI / 2));
  for (let i = 0; i < 24; i++) {
    const a = ((i + 0.5) / 24) * Math.PI * 2;
    put(BRUSHED, at(new BoxGeometry(0.4, 0.024, 0.1), Math.cos(a) * 0.38, Math.sin(a) * 0.38, 0.42, FORWARD, a + 0.35));
  }

  const merged = mergeGeometries(pieces);
  for (const piece of pieces) piece.dispose();
  return merged.scale(SCALE, SCALE, 1);
}
