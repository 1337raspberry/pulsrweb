// The flat picture's page (`print.js`) for a drawing with a middle and four corners. It is set
// out on a page HALF wide to either side. On a narrower screen, a phone held upright, the view
// goes in on the part of the drawing that matters most, and what is pinned to a corner goes to
// the screen's own.
import { Vector2 } from 'three/webgpu';
import { abs, clamp, float, mix, uniform, vec2 } from 'three/tsl';
import { createPage } from './print.js';

// Half the width the drawings are set out on, in heights.
const HALF = 0.77;
// The shape of screen (width over height) below which the view begins to go in, and the
// narrowest, where it has gone all the way.
const [ROOMY, NARROW] = [1.45, 0.5625];

// `close` is how large the drawing is on the narrowest screen, of its size on a wide one.
// Beside what the plain page has, it gives
//   focus    a uniform: the place on the drawing that a narrow screen is centred on
//   pinned   where a point of a corner's lettering lands, given it and its corner (-1 or 1
//            across and up; 0, 0 is part of the drawing)
export function createFitted(c, { close = 0.86 } = {}) {
  const page = createPage(c);
  const narrow = clamp(float(ROOMY).sub(page.aspect).div(ROOMY - NARROW), 0, 1);
  const zoom = mix(float(1), float(close), narrow);
  const focus = uniform(new Vector2());
  const gone = focus.mul(narrow);
  const stray = vec2(page.aspect.mul(0.5), 0.5).div(zoom).sub(vec2(HALF, 0.5));
  const px = page.px.div(zoom);
  const fit = (at) => at.sub(gone).mul(zoom);
  return {
    ...page, px, focus,
    pinned: (at, corner) => at.add(corner.mul(stray)).add(abs(corner).mul(gone)),
    onPage: (at, depth) => page.onPage(fit(at), depth),
    marks: (most, { colour, move, ...options }) => page.marks(most, {
      ...options,
      move: (m) => {
        const now = { ...m, ...(move?.(m) ?? {}) };
        return { ...now, at: fit(now.at), size: now.size.mul(zoom) };
      },
      colour: (q) => colour({ ...q, from: q.from.div(zoom), size: q.size.div(zoom) }),
    }),
  };
}
