// The tall poster on the wall behind the amplifier: an old sheet that has been folded, a little buckled,
// with a strip of tape over each corner. Its word and its raspberry are printed in fluorescent inks
// (lavalamp-star-print.js), which the room's ultraviolet lamp makes shine.
import { CanvasTexture, Group, LinearFilter, LinearMipmapLinearFilter, Mesh, PlaneGeometry, SRGBColorSpace } from 'three/webgpu';
import { abs, exp, length, max, normalWorld, positionWorld, smoothstep, texture, uniform, uv, vec2, vec3 } from 'three/tsl';
import { TALL, drawStarPoster } from './lavalamp-star-print.js';
import { CORNER } from './lavalamp-sizes.js';
import { VIOLET, tapesOn, ultraviolet } from './lavalamp-tape.js';

// Its middle on the back wall, its width and height, and how far it is turned, in radians.
const AT = [-4.25, 4.33];
const WIDE = 2.42;
const SIZE = [WIDE, WIDE * TALL];
const TILT = -0.122;
// How far it stands off the wall, how much it buckles and how high its folds stand, in world units.
const OFF = 0.012;
const BUCKLES = 0.014;
const FOLDS = 0.012;
// The picture's width in pixels.
const PIXELS = 1024;

const STRIPS = [
  { x: -0.475, y: 0.485, turn: 41, long: 0.62 },
  { x: 0.48, y: 0.48, turn: -52, long: 0.7 },
  { x: -0.485, y: -0.48, turn: -36, long: 0.66 },
  { x: 0.47, y: -0.487, turn: 57, long: 0.56 },
];

// How far the inks keep their own colour under the lamp's.
const KEEPS = 0.75;
// What the word's ink, the raspberry's and bare paper turn ultraviolet into, how strongly, and how much
// of the inks' light bleeds into the black round them.
const WORD_SHINES = [0.06, 0.78, 1];
const FRUIT_SHINES = [1, 0.02, 0.3];
const PAPER_SHINES = [0.3, 0.42, 1];
const SHINE = 2;
const HALO = 0.75;
// How much the plain inks answer it too, and how much of their light has gone soft with age.
const PLAIN = 0.42;
const SOFT = 0.5;
// How milky its black has gone, in linear light.
const HAZE = [0.012, 0.014, 0.021];
// How strongly the wall round it is lit by it, and how soon that dies away, in turns of e to a unit.
const SPILL = 0.05;
const SPILL_FADES = 1.7;
// How much of the glow comes and goes with the bass.
const THROBS = 0.5;

// How far the sheet stands off the wall at `x`, `y` on it, 0 beyond its edges.
function lift(x, y) {
  if (Math.max(Math.abs(x), Math.abs(y)) > 0.5) return 0;
  const fold = Math.max(0, 1 - Math.abs(x) * 9) + Math.max(0, 1 - Math.abs(y) * 13);
  return OFF + BUCKLES * (0.5 + 0.5 * Math.sin(x * 7 - y * 4 + 2) * Math.cos(y * 9 + 1)) + FOLDS * fold;
}

function sheet() {
  const made = new PlaneGeometry(1, 1, 36, 54);
  const { position } = made.attributes;
  for (let i = 0; i < position.count; i++) {
    const [x, y] = [position.getX(i), position.getY(i)];
    position.setXYZ(i, x * SIZE[0], y * SIZE[1], lift(x, y));
  }
  made.computeVertexNormals();
  return made;
}

// Its colours and its fluorescent inks, drawn once and kept.
let drawn = null;
function pictures() {
  if (!drawn) {
    drawn = [0, 1].map(() => Object.assign(document.createElement('canvas'), { width: PIXELS, height: PIXELS * TALL }));
    drawStarPoster(...drawn.map((canvas) => canvas.getContext('2d')), PIXELS);
  }
  return drawn.map((canvas, i) => {
    const made = new CanvasTexture(canvas);
    if (i === 0) made.colorSpace = SRGBColorSpace;
    made.minFilter = LinearMipmapLinearFilter;
    made.magFilter = LinearFilter;
    made.anisotropy = 8;
    return made;
  });
}

// The poster for the look being built with the context `c`, lit by `light` (lavalamp-light.js). Gives
// back its `group`, `shade` (how open the wall is about it, 0 to 1) and `wash` (its light on the wall)
// for the wall's own material, `frame`, and `dispose`.
export function createStarPoster(c, light) {
  const group = new Group();
  group.position.set(AT[0], AT[1], CORNER[1]);
  group.rotation.z = TILT;
  const p = positionWorld;
  const [colours, lit] = pictures();
  const glow = uniform(1);
  const falls = ultraviolet(light, glow);

  const paper = light.material(() => {
    const ink = texture(lit, uv()).rgb.toVar();
    // Blurred copies of the inks, tight and wide, for the light round them.
    const bleed = [[3, 0.3], [5, 0.45], [6.5, 0.25]].reduce((sum, [level, share]) => sum.add(texture(lit, uv()).level(level).rg.mul(share)), vec2(0));
    const strength = ink.rg.mul(SHINE).add(bleed.mul(HALO));
    const shines = vec3(...WORD_SHINES).mul(strength.x).add(vec3(...FRUIT_SHINES).mul(strength.y)).add(vec3(...PAPER_SHINES).mul(ink.b.mul(0.8))).add(vec3(...VIOLET).mul(0.008));
    const print = texture(colours, uv()).rgb.add(texture(colours, uv()).level(4).rgb.mul(SOFT)).add(vec3(...HAZE)).toVar();
    return { albedo: print, normal: normalWorld, shadows: [], caustic: true, gloss: 0.03, blur: 0.5, keeps: KEEPS, plus: shines.add(print.mul(PLAIN)).mul(falls) };
  });
  const hung = new Mesh(sheet(), paper);
  const tapes = tapesOn(STRIPS, { size: SIZE, lift }, light, falls);
  group.add(hung, tapes);

  // The sheet keeps light off the wall close round it, most on the side away from the lamp and below.
  const flat = p.xy.sub(vec2(AT[0] - 0.035, AT[1] - 0.035));
  const placed = vec2(flat.x.mul(Math.cos(TILT)).add(flat.y.mul(Math.sin(TILT))), flat.y.mul(Math.cos(TILT)).sub(flat.x.mul(Math.sin(TILT))));
  const out = length(max(abs(placed).sub(vec2(SIZE[0] / 2, SIZE[1] / 2)), 0));
  const shade = exp(out.mul(-13)).mul(0.55).mul(smoothstep(0.5, 0.9, normalWorld.z)).oneMinus();
  // The word lights the wall by its upper half, the raspberry by its lower.
  const lower = smoothstep(-0.5, 0.5, placed.y).oneMinus();
  const wash = vec3(...WORD_SHINES).mul(lower.oneMinus()).add(vec3(...FRUIT_SHINES).mul(lower)).mul(falls).mul(SPILL).mul(exp(length(vec2(out, p.z.sub(CORNER[1]))).mul(-SPILL_FADES)));

  return {
    group, shade, wash,
    frame() { glow.value = 1 - THROBS / 2 + THROBS * Math.min(c.signals.bass.value, 1); },
    dispose() {
      colours.dispose();
      lit.dispose();
      for (const { geometry, material } of [hung, tapes]) { geometry.dispose(); material.dispose(); }
    },
  };
}
