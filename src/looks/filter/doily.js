// The picture as lace: one triangle of it reflected over and over in the mirrors of a
// hyperbolic plane, which is drawn as a disc whose tiles shrink towards the rim without end.
// The rest of the screen is the disc's own reflection in its rim. The view flies slowly about
// inside, faster as the music gets louder; a beat gives it a shove and brings the picture
// closer, and a drop sends it rushing.
import { Vector2, Vector4 } from 'three/webgpu';
import { Break, If, Loop, abs, float, max, uniform, vec2 } from 'three/tsl';
import { mirrorsOf, onward } from '../lib/disc.js';
import { folded, foldedOver, paceOf, turned } from '../lib/filter-fold.js';
import { signal } from '../lib/filter-kit.js';

// The tiles: six-sided, six at every corner. More of either makes the pattern shrink faster.
const SIDES = 6;
const CORNERS = 6;
const MIRRORS = mirrorsOf(SIDES, CORNERS);
// The disc's radius, in units of the picture's shorter side.
const RADIUS = 0.485;
// The most times a point is folded. Those nearest the rim need more, and are too small to see.
const FOLDS = 12;
// How much of the picture's shorter side goes into the disc's radius, and the share of it that
// a beat takes off.
const SPAN = 0.95;
const CLOSER = 0.16;
// How fast the view flies, in the disc's radii a second at its middle, and how fast it turns
// its way, in radians a second.
const PACE = { rest: 0.035, loud: 0.1, beat: 0.38, drop: 0.9 };
const BEND = 0.13;
// The picture turns inside its triangle by this many radians for each radius flown.
const TURN = 0.6;

export default {
  name: 'doily',
  build: (context) => {
    const beat = signal(context.signals, 'beat');
    const view = uniform(new Vector4(1, 0, 0, 0));
    const turn = uniform(new Vector2(1, 0));

    const map = (p) => {
      const point = p.div(RADIUS).toVar();
      const squeeze = float(1 / RADIUS).toVar();
      // Beyond the rim is what is inside it, turned out.
      const out = max(point.dot(point), 1).toVar();
      point.divAssign(out);
      squeeze.divAssign(out);
      // The view: (a z + b) / (b* z + a*), with a and b in x, y and z, w.
      const over = turned(point, view.xy).add(view.zw);
      const under = turned(point, vec2(view.z, view.w.negate())).add(vec2(view.x, view.y.negate())).toVar();
      const size = under.dot(under).toVar();
      point.assign(turned(over, vec2(under.x, under.y.negate())).div(size));
      squeeze.divAssign(size);
      // Two straight mirrors through the middle and a round one, until all three show the
      // point as being on their own side.
      const facing = vec2(Math.sin(Math.PI / SIDES), -Math.cos(Math.PI / SIDES));
      const middle = vec2(MIRRORS.from, 0);
      Loop(FOLDS, () => {
        // Each pair of these brings the point's angle down by one side of the figure.
        for (let i = 0; i < Math.ceil(SIDES / 2); i++) {
          point.y.assign(abs(point.y));
          point.assign(foldedOver(point, facing));
        }
        point.y.assign(abs(point.y));
        const from = point.sub(middle).toVar();
        const far = from.dot(from).toVar();
        If(far.greaterThanEqual(MIRRORS.square), () => { Break(); });
        const by = float(MIRRORS.square).div(far).toVar();
        point.assign(middle.add(from.mul(by)));
        squeeze.mulAssign(by);
      });
      const near = beat.mul(-CLOSER).add(1).mul(SPAN);
      const heart = vec2((MIRRORS.from - Math.sqrt(MIRRORS.square)) * 0.6, 0.14);
      return { from: turned(point.sub(heart), turn).mul(near), squeeze: squeeze.mul(near) };
    };

    const pace = paceOf(PACE);
    let now = { a: [1, 0], b: [0, 0] };
    let way = Math.random() * 2 * Math.PI;
    let turning = way;
    return folded(context, map, (tick) => {
      const gone = Math.min(pace(tick), 0.2);
      way += tick.dt * BEND;
      turning += gone * TURN;
      now = onward(now, [Math.cos(way) * gone, Math.sin(way) * gone], SIDES, MIRRORS);
      view.value.set(...now.a, ...now.b);
      turn.value.set(Math.cos(turning), Math.sin(turning));
    });
  },
};
