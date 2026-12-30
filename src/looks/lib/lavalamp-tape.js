// What the posters in the lava lamp's room are put up with and lit by: strips of clear tape, torn off
// by hand and put on in a hurry, and an ultraviolet lamp up out of the picture.
import { BufferAttribute, DoubleSide, Mesh, PlaneGeometry } from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { abs, attribute, dot, float, min, mix, normalize, normalWorld, positionWorld, smoothstep, uv, vec3 } from 'three/tsl';
import { mx_noise_float } from './noise.js';

// How wide the tape is, in world units, and the pieces a strip is cut into, along it and across, to
// follow what it is stuck to.
const TAPE = 0.2;
const CUTS = [14, 3];

// The ultraviolet lamp: where it hangs, and the violet of it that can be seen.
export const BLACKLIGHT = [2.1, 7.4, -1.6];
export const VIOLET = [0.2, 0.03, 0.75];
// What is left of what it does by day.
const BY_DAY = 0.14;
// What the tape turns it into.
const TAPE_SHINES = [0.31, 1, 0.26];

// How much ultraviolet falls on the point being drawn; `glow` is how strong the lamp is.
export function ultraviolet(light, glow) {
  const from = vec3(...BLACKLIGHT).sub(positionWorld);
  return float(1).div(dot(from, from).mul(0.055).add(0.35)).mul(glow).mul(mix(1, BY_DAY, light.day));
}

// One strip over the edge of a sheet: its middle on the sheet (0 its middle, 0.5 an edge), its turn in
// degrees and its length in world units. `size` is the sheet's width and height, `lift(x, y)` how far
// it stands off the wall there, and `rolled(x, y)`, for a strip that is `loose`, where a point of the
// sheet has gone. The attribute `reach` is how far a point is from each end.
function strip({ x, y, turn, long, loose = false }, { size: [wide, tall], lift, rolled }) {
  const [m, n] = CUTS;
  const made = new PlaneGeometry(long, TAPE, m, n);
  const { position } = made.attributes;
  const reach = new Float32Array(position.count * 2);
  const [cos, sin] = [Math.cos((turn * Math.PI) / 180), Math.sin((turn * Math.PI) / 180)];
  for (let i = 0; i < position.count; i++) {
    const [a, b] = [position.getX(i), position.getY(i)];
    reach.set([a + long / 2, long / 2 - a], i * 2);
    const [px, py] = [x * wide + a * cos - b * sin, y * tall + a * sin + b * cos];
    if (loose) {
      const [rx, ry, rz] = rolled(px / wide, py / tall);
      position.setXYZ(i, rx, ry, rz + 0.004);
      continue;
    }
    // It bridges the step down from the sheet rather than turn a sharp corner there.
    let high = 0;
    for (const [dx, dy] of [[0, 0], [0.03, 0], [-0.03, 0], [0, 0.03], [0, -0.03]]) high = Math.max(high, lift(px / wide + dx, py / tall + dy));
    position.setXYZ(i, px, py, high + 0.008);
  }
  made.setAttribute('reach', new BufferAttribute(reach, 2));
  made.computeVertexNormals();
  return made;
}

// The strips `strips` over the sheet `sheet` (see strip()), as one mesh, lit by `light` and by `falls`
// of ultraviolet.
export function tapesOn(strips, sheet, light, falls) {
  const p = positionWorld;
  // How a strip lies, in its own length and width: creased across at a slant, with patches of air under
  // it. Its place in the world makes each different.
  const ends = attribute('reach', 'vec2');
  const across = uv().y.sub(0.5).mul(2);
  const own = p.x.mul(0.8).add(p.y.mul(0.6));
  const crease = mx_noise_float(vec3(ends.x.mul(7).add(across.mul(0.5)), across.mul(0.35), own.mul(0.5)));
  const air = smoothstep(0.12, 0.3, mx_noise_float(vec3(ends.x.mul(5), across.mul(0.8), own.add(8))));
  const clear = light.material(() => ({
    albedo: vec3(0.62, 0.55, 0.36), normal: normalize(normalWorld.add(vec3(crease.mul(0.35), crease.mul(0.3), 0))), shadows: [], gloss: 0.9, blur: 0.14, keeps: 0.4,
    plus: vec3(...VIOLET).mul(0.06).add(vec3(...TAPE_SHINES).mul(0.05)).mul(falls),
  }));
  // Air under it is milky, its edges have picked up dirt, its creases show as lines, and its ends are torn.
  const torn = mx_noise_float(vec3(p.x.mul(31), p.y.mul(31), 7.3)).mul(0.045).add(0.035);
  const line = smoothstep(0.02, 0.07, abs(crease)).oneMinus();
  clear.side = DoubleSide;
  clear.transparent = true;
  clear.depthWrite = false;
  clear.opacityNode = air.mul(0.13).add(0.17).add(smoothstep(0.84, 1, abs(across)).mul(0.17)).add(line.mul(0.1)).mul(smoothstep(0, 0.012, min(ends.x, ends.y).sub(torn)));
  const tapes = new Mesh(mergeGeometries(strips.map((one) => strip(one, sheet))), clear);
  tapes.renderOrder = 1;
  return tapes;
}
