// One of the figures of print/plate-figures.js in a shader: `at(p)` is the signed distance to
// it, in its own heights, from its box's lower left corner; `set(n)` changes which it is.
import { Vector4 } from 'three/webgpu';
import { float, max, min, uniform } from 'three/tsl';
import { FIGURES, FIGURE_WIDE, SLOTS, slotsOf } from './plate-figures.js';

export function createFigure() {
  const cuts = uniform(new Vector4());
  const slots = Array.from({ length: SLOTS }, () => uniform(new Vector4()));
  let shown = -1;
  return {
    set(n) {
      if (shown === n) return;
      shown = n;
      cuts.value.fromArray(FIGURES[n].cuts);
      slotsOf(n).forEach((slot, i) => slots[i].value.fromArray(slot));
    },
    at(p) {
      const far = float(FIGURE_WIDE).sub(p.x);
      const top = float(1).sub(p.y);
      const corner = (a, b, cut) => cut.sub(a).sub(b).mul(Math.SQRT1_2);
      let d = min(min(p.x, far), min(p.y, top)).negate();
      d = max(d, max(corner(p.x, top, cuts.x), corner(far, top, cuts.y)));
      d = max(d, max(corner(far, p.y, cuts.z), corner(p.x, p.y, cuts.w)));
      for (const s of slots) d = max(d, min(min(p.x.sub(s.x), s.z.sub(p.x)), min(p.y.sub(s.y), s.w.sub(p.y))));
      return d;
    },
  };
}
