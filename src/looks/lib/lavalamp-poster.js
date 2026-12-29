// The poster on the wall behind the lava lamp: a buckled sheet hung crooked, held by strips of clear
// tape put on in a hurry, with one corner come loose and curled over. Its paler ink is fluorescent,
// and an ultraviolet lamp up out of the picture makes it shine by itself, so it stays lit when the
// room is dark.
import { BufferAttribute, CanvasTexture, DoubleSide, Group, LinearFilter, LinearMipmapLinearFilter, Mesh, PlaneGeometry } from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { abs, attribute, dot, exp, float, frontFacing, length, max, min, mix, normalize, normalWorld, positionWorld, select, smoothstep, texture, uniform, uv, vec2, vec3 } from 'three/tsl';
import { drawPoster } from './lavalamp-lettering.js';
import { CORNER } from './lavalamp-sizes.js';
import { mx_noise_float } from './noise.js';

// Its middle on the back wall, the length of its sides, and how far it is turned, in radians.
const AT = [1.34, 3.42];
const SIDE = 2.3;
const TILT = 0.3;
// How far it stands off the wall and how much it buckles between the tapes, in world units.
const OFF = 0.012;
const BUCKLES = 0.018;
// The lower right corner has come loose and rolled up. Where the roll begins, as how far right of and
// below the middle a point is, taken together (1 is the very corner), and the roll's radius.
const ROLLS_FROM = 0.69;
const ROLL = 0.175;
// The picture's width in pixels, and how the lettering lies on it: a little small and up to the left, to
// be clear of the roll.
const PIXELS = 1024;
const LETTERS = [0.905, 0.028, 0.012];

// The tape: how wide it is, and each strip's middle on the sheet (0 its middle, 0.5 an edge), its turn
// in degrees and its length in world units. None is straight, and one corner took two goes.
const TAPE = 0.2;
const STRIPS = [
  { x: -0.485, y: 0.47, turn: 52, long: 0.74 },
  { x: 0.03, y: 0.5, turn: 83, long: 0.5 },
  { x: 0.465, y: 0.485, turn: -38, long: 0.66 },
  { x: 0.495, y: 0.4, turn: 9, long: 0.52 },
  { x: -0.5, y: -0.07, turn: -7, long: 0.6 },
  { x: -0.46, y: -0.485, turn: -58, long: 0.82 },
  { x: 0.5, y: 0.05, turn: 17, long: 0.46 },
  // This one has let go of the wall and gone with the corner.
  { x: 0.475, y: -0.475, turn: -42, long: 0.42, loose: true },
];
// Pieces a strip is cut into, along it and across, to follow what it is stuck to.
const CUTS = [14, 3];

// The inks and the bare paper under them, in linear light. How far they keep their own colour under
// the lamp's.
const PURPLE = [0.62, 0.075, 0.7];
const GREY = [0.42, 0.46, 0.33];
const PAPER = [0.5, 0.48, 0.42];
const BLACK = 0.011;
const KEEPS = 0.75;

// The ultraviolet lamp: where it hangs, what the fluorescent ink and the paper turn its light into, the
// violet of it that can be seen, and how strong each is.
const BLACKLIGHT = [2.1, 7.4, -1.6];
const SHINES = [0.31, 1, 0.26];
const PAPER_SHINES = [0.3, 0.42, 1];
const VIOLET = [0.2, 0.03, 0.75];
const SHINE = 2.5;
const HALO = 0.55;
// How strongly the wall round the poster is lit by it, and how soon that dies away, in turns of e to
// a unit.
const SPILL = 0.085;
const SPILL_FADES = 1.5;
const WASH = 0.05;
// How the wash dies away along the wall from under the lamp, by the square of the units.
const WASH_FADES = 0.055;
// What is left of its glow by day, and how much of the glow comes and goes with the bass.
const BY_DAY = 0.14;
const THROBS = 0.5;

// How far the sheet stands off the wall at `x`, `y` on it: buckled between its tapes. Beyond the sheet
// it is the wall.
function lift(x, y) {
  if (Math.max(Math.abs(x), Math.abs(y)) > 0.5) return 0;
  return OFF + BUCKLES * (0.5 + 0.5 * Math.sin(x * 9 + y * 3) * Math.cos(y * 8 - 1));
}

// Where a point of the sheet is, in world units from its middle, once the loose corner has rolled up.
function rolled(x, y) {
  const past = ((x - y - ROLLS_FROM) / Math.SQRT2) * SIDE;
  const high = lift(Math.min(Math.max(x, -0.5), 0.5), Math.min(Math.max(y, -0.5), 0.5));
  if (past <= 0) return [x * SIDE, y * SIDE, high];
  const back = (past - ROLL * Math.sin(past / ROLL)) / Math.SQRT2;
  return [x * SIDE - back, y * SIDE + back, high + ROLL * (1 - Math.cos(past / ROLL))];
}

function sheet() {
  const made = new PlaneGeometry(1, 1, 64, 64);
  const { position } = made.attributes;
  for (let i = 0; i < position.count; i++) position.setXYZ(i, ...rolled(position.getX(i), position.getY(i)));
  made.computeVertexNormals();
  return made;
}

// One strip, laid over the edge of the sheet. Its attribute `reach` is how far a point is from each end.
function strip({ x, y, turn, long, loose = false }) {
  const [m, n] = CUTS;
  const made = new PlaneGeometry(long, TAPE, m, n);
  const { position } = made.attributes;
  const reach = new Float32Array(position.count * 2);
  const [cos, sin] = [Math.cos((turn * Math.PI) / 180), Math.sin((turn * Math.PI) / 180)];
  for (let i = 0; i < position.count; i++) {
    const [a, b] = [position.getX(i), position.getY(i)];
    reach.set([a + long / 2, long / 2 - a], i * 2);
    const [px, py] = [x * SIDE + a * cos - b * sin, y * SIDE + a * sin + b * cos];
    if (loose) {
      const [rx, ry, rz] = rolled(px / SIDE, py / SIDE);
      position.setXYZ(i, rx, ry, rz + 0.004);
      continue;
    }
    // It bridges the step down from the sheet rather than turn a sharp corner there.
    let high = 0;
    for (const [dx, dy] of [[0, 0], [0.03, 0], [-0.03, 0], [0, 0.03], [0, -0.03]]) high = Math.max(high, lift(px / SIDE + dx, py / SIDE + dy));
    position.setXYZ(i, px, py, high + 0.008);
  }
  made.setAttribute('reach', new BufferAttribute(reach, 2));
  made.computeVertexNormals();
  return made;
}

// The picture is drawn once and kept: red where it is purple, green where it is pale, blue where the
// paper is bare.
let drawn = null;
function picture() {
  if (!drawn) {
    drawn = document.createElement('canvas');
    drawn.width = drawn.height = PIXELS;
    drawPoster(drawn.getContext('2d'), PIXELS, { purple: '#f00', grey: '#0f0', black: '#000', paper: '#00f', letters: LETTERS, worn: true });
  }
  const made = new CanvasTexture(drawn);
  made.minFilter = LinearMipmapLinearFilter;
  made.magFilter = LinearFilter;
  made.anisotropy = 8;
  return made;
}

// The poster for the look being built with the context `c`, lit by `light` (lavalamp-light.js). Gives
// back its `group`, `shade` (how open the wall is about it, 0 to 1) and `wash` (the light on the wall from the ultraviolet lamp and from the poster) for
// the wall's own material, `frame`, and `dispose`.
export function createPoster(c, light) {
  const group = new Group();
  group.position.set(AT[0], AT[1], CORNER[1]);
  group.rotation.z = TILT;
  const p = positionWorld;
  const map = picture();
  const glow = uniform(1);
  // How much ultraviolet falls on a point.
  const from = vec3(...BLACKLIGHT).sub(p);
  const falls = float(1).div(dot(from, from).mul(0.055).add(0.35)).mul(glow).mul(mix(1, BY_DAY, light.day));

  const paper = light.material(() => {
    // Its back, seen where the corner has rolled over, is bare paper.
    const ink = select(frontFacing, texture(map, uv()).rgb, vec3(0, 0, 0.8)).toVar();
    // The glow bleeds into the black round the letters: blurred copies of them, tight and wide.
    const bleed = [[3, 0.3], [5, 0.45], [6.5, 0.25]].reduce((sum, [level, share]) => sum.add(texture(map, uv()).level(level).g.mul(share)), float(0));
    const near = select(frontFacing, bleed, 0.15);
    const albedo = vec3(BLACK).add(vec3(...PURPLE).mul(ink.r)).add(vec3(...GREY).mul(ink.g)).add(vec3(...PAPER).mul(ink.b));
    const shines = vec3(...SHINES).mul(ink.g.mul(SHINE).add(near.mul(HALO))).add(vec3(...PAPER_SHINES).mul(ink.b.mul(0.42))).add(vec3(...VIOLET).mul(0.008)).add(vec3(...PURPLE).mul(ink.r).mul(0.16));
    return { albedo, normal: normalWorld, shadows: [], caustic: true, gloss: 0.03, blur: 0.5, keeps: KEEPS, plus: shines.mul(falls) };
  });
  paper.side = DoubleSide;
  const hung = new Mesh(sheet(), paper);

  // How a strip lies, in its own length and width: creased across at a slant, with patches of air under
  // it. Its place in the world makes each different.
  const ends = attribute('reach', 'vec2');
  const across = uv().y.sub(0.5).mul(2);
  const own = p.x.mul(0.8).add(p.y.mul(0.6));
  const crease = mx_noise_float(vec3(ends.x.mul(7).add(across.mul(0.5)), across.mul(0.35), own.mul(0.5)));
  const air = smoothstep(0.12, 0.3, mx_noise_float(vec3(ends.x.mul(5), across.mul(0.8), own.add(8))));
  const clear = light.material(() => ({
    albedo: vec3(0.62, 0.55, 0.36), normal: normalize(normalWorld.add(vec3(crease.mul(0.35), crease.mul(0.3), 0))), shadows: [], gloss: 0.9, blur: 0.14, keeps: 0.4,
    plus: vec3(...VIOLET).mul(0.06).add(vec3(...SHINES).mul(0.05)).mul(falls),
  }));
  // Air under it is milky, its edges have picked up dirt, its creases show as lines, and its ends are torn.
  const torn = mx_noise_float(vec3(p.x.mul(31), p.y.mul(31), 7.3)).mul(0.045).add(0.035);
  const line = smoothstep(0.02, 0.07, abs(crease)).oneMinus();
  clear.side = DoubleSide;
  clear.transparent = true;
  clear.depthWrite = false;
  clear.opacityNode = air.mul(0.13).add(0.17).add(smoothstep(0.84, 1, abs(across)).mul(0.17)).add(line.mul(0.1)).mul(smoothstep(0, 0.012, min(ends.x, ends.y).sub(torn)));
  const tapes = new Mesh(mergeGeometries(STRIPS.map(strip)), clear);
  tapes.renderOrder = 1;
  group.add(hung, tapes);

  // The sheet keeps light off the wall close round it, most on the side away from the lamp and below.
  const flat = p.xy.sub(vec2(AT[0] + 0.035, AT[1] - 0.035));
  const placed = vec2(flat.x.mul(Math.cos(TILT)).add(flat.y.mul(Math.sin(TILT))), flat.y.mul(Math.cos(TILT)).sub(flat.x.mul(Math.sin(TILT))));
  const out = length(max(abs(placed).sub(SIDE / 2), 0));
  // Under the loose corner it opens up again.
  const under = smoothstep(ROLLS_FROM * SIDE, SIDE * 0.98, placed.x.sub(placed.y)).oneMinus();
  const shade = exp(out.mul(-13)).mul(0.55).mul(under).mul(smoothstep(0.5, 0.9, normalWorld.z)).oneMinus();
  const wash = vec3(...VIOLET).mul(falls).mul(WASH).mul(exp(dot(from, from).mul(-WASH_FADES)).mul(2.2))
    .add(vec3(...SHINES).mul(falls).mul(SPILL).mul(exp(length(vec2(out, p.z.sub(CORNER[1]))).mul(-SPILL_FADES))))
    // Neither gets through the side wall to the back wall beyond it.
    .mul(smoothstep(CORNER[0] + 0.01, CORNER[0] + 0.05, p.x).oneMinus());

  return {
    group, shade, wash,
    frame() { glow.value = 1 - THROBS / 2 + THROBS * Math.min(c.signals.bass.value, 1); },
    dispose() {
      map.dispose();
      for (const { geometry, material } of [hung, tapes]) { geometry.dispose(); material.dispose(); }
    },
  };
}
