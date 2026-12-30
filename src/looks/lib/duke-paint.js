// The reactor chamber's colours, worked out of the palette once a frame, and the film its picture
// is taken on. Everything is in linear light.
//
// By night the blob burns in the palette's highest colour, whitening as it brightens, the glow
// round it has the middle one, what the metal throws back is that colour deepened, and the fog far
// off has the lowest. By day the room is the palette's own ground whitened, and the blob and
// what it throws are in the palette's colours at full strength.
import { Color } from 'three/webgpu';
import { Fn, dot, exp, fract, max, screenCoordinate, sqrt, uniform, vec2, vec3 } from 'three/tsl';

// How far a colour that has been through a bounce is deepened: each part of it, against its
// strongest, is raised to this power.
const DEEPENED = 2.3;
// Where light starts to whiten on the film, and how fast it does.
const WHITENS = { from: 0.9, by: 0.1 };

const strongest = (c) => Math.max(c.r, c.g, c.b);
// `c` as bright as a colour of its kind can be; black stays black.
const full = (c) => { const most = strongest(c); return most < 0.004 ? c : c.multiplyScalar(1 / most); };
const deepen = (c, by) => c.setRGB(c.r ** by, c.g ** by, c.b ** by);

export function createPaint(c) {
  const day = c.light.value > 0.5;
  const [lowest, middle, highest] = c.stops;
  // The blob's own colour, the glow's, what metal throws back, what far fog shows, and the room's
  // ground.
  const paint = { core: uniform(new Color()), glow: uniform(new Color()), metal: uniform(new Color()), far: uniform(new Color()), room: uniform(new Color()), day, update };
  const other = new Color();
  function update() {
    const [low, mid, high] = [lowest.value, middle.value, highest.value];
    if (day) {
      paint.core.value.copy(mid);
      paint.glow.value.copy(mid).lerp(high, 0.35);
      paint.metal.value.copy(mid);
      paint.far.value.copy(low);
      paint.room.value.copy(c.background.value).lerp(other.setRGB(1, 1, 1), 0.45);
      return;
    }
    deepen(full(paint.core.value.copy(high)), 1.25);
    deepen(full(paint.glow.value.copy(mid)), 1.25).lerp(paint.core.value, 0.08);
    deepen(full(paint.metal.value.copy(mid)), DEEPENED);
    deepen(full(paint.far.value.copy(low)), DEEPENED * 0.8);
    paint.room.value.copy(c.background.value);
  }
  update();
  return paint;
}

// The picture is all slow falls from light to dark, which show as bands in eight bits: each pixel is
// moved by up to half a step, by a pattern too fine to see, before it is rounded.
export const grained = Fn(([light]) => {
  const at = fract(fract(dot(screenCoordinate.xy, vec2(0.06711056, 0.00583715))).mul(52.9829189)).sub(0.5);
  const seen = max(sqrt(max(light, 0)).add(at.div(200)), 0).toVar();
  return seen.mul(seen);
});

// Strong light rolls off to white part by part, so that a deep green goes through yellow on its way
// there, as an overdriven picture's does.
export const filmed = Fn(([light]) => {
  const lit = max(light, 0).toVar();
  const much = dot(lit, vec3(0.2126, 0.7152, 0.0722)).toVar();
  lit.addAssign(max(much.sub(WHITENS.from), 0).mul(WHITENS.by));
  return grained(exp(lit.negate()).oneMinus());
});
