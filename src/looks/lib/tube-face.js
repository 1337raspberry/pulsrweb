// The face of an old picture tube, shared by the `faceplate` backdrop, which draws it, and
// the `beam` shape, whose picture is on it: a rectangle with soft corners, its glass bulging a
// little, so that straight lines on it bow outwards. It fills the screen but for a slim
// surround, whatever the screen's shape.
import { abs, length, max, min, vec2 } from 'three/tsl';

// The surround's width all round, and the radius of the glass's corners, as shares of the
// screen's height or, on a tall one, its width.
const SURROUND = 0.03;
export const CORNER = 0.075;
// How far the glass bulges, across and up: how much further out a corner of the picture lies
// than the middle of an edge.
const BULGE = [0.028, 0.038];

// Where the screen point `uv` (0 to 1 from the bottom left) lies on the tube, on a picture of
// `resolution` pixels: `at`, -1 to 1 across the glass and up it, and `off`, how far outside
// the glass it is (less than 0 on it), as a share of the screen's shorter side.
export const onTube = (uv, resolution) => {
  const short = min(resolution.x, resolution.y);
  const half = resolution.div(short).mul(0.5).sub(SURROUND);
  const flat = uv.sub(0.5).mul(resolution).div(short).div(half);
  const at = flat.mul(flat.yx.mul(flat.yx).mul(vec2(...BULGE)).add(1));
  const q = abs(at.mul(half)).sub(half).add(CORNER);
  const off = length(max(q, 0)).add(min(max(q.x, q.y), 0)).sub(CORNER);
  return { at, off, half };
};
