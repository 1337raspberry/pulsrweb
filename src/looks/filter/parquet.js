// The picture seen down a tube of three mirrors: one triangle of it, reflected in all three
// sides for ever, so that it tiles the whole screen in stars. The tiling drifts and turns
// slowly while the triangle turns over the ridge the other way, faster as the music gets
// louder; a beat brings the picture closer, and a drop spins it.
import { Vector2 } from 'three/webgpu';
import { abs, floor, uniform, vec2 } from 'three/tsl';
import { folded, foldedOver, paceOf, turned } from '../lib/filter-fold.js';
import { signal } from '../lib/filter-kit.js';

// The length of a triangle's side, in units of the picture's shorter side.
const SIDE = 0.62;
// How much smaller than life the picture is in it, and how much of that a beat takes off.
const SMALLER = 1.25;
const CLOSER = 0.18;
// How far the tiling drifts to either side, in the same units, and how fast it and the triangle
// turn: radians a second at rest, and more when it is loud, on a beat and on a drop.
const DRIFT = 0.45;
const PACE = { rest: 0.05, loud: 0.22, beat: 0.7, drop: 2.4 };
// The tiling turns at this share of the triangle's pace.
const TILT = 0.3;

const ROOT3 = Math.sqrt(3);

// `p` from the middle of the nearest hexagon, for hexagons 1 across from side to side with a
// side at the left and at the right.
function inHexagon(p) {
  const apart = vec2(1, ROOT3);
  const one = p.sub(floor(p.div(apart)).add(0.5).mul(apart));
  const shifted = p.sub(apart.mul(0.5));
  const other = shifted.sub(floor(shifted.div(apart)).add(0.5).mul(apart));
  return one.dot(one).lessThan(other.dot(other)).select(one, other);
}

export default {
  name: 'parquet',
  build: (context) => {
    const beat = signal(context.signals, 'beat');
    const tilt = uniform(new Vector2(1, 0));
    const turn = uniform(new Vector2(1, 0));
    const drift = uniform(new Vector2());

    const map = (p) => {
      // Six triangles meet in a hexagon, and three folds lay them all on one.
      const across = SIDE * ROOT3;
      const point = inHexagon(turned(p, tilt).add(drift).div(across)).mul(across).toVar();
      point.x.assign(abs(point.x));
      point.assign(foldedOver(point, vec2(-0.5, ROOT3 / 2)));
      point.x.assign(abs(point.x));
      const middle = vec2(0, SIDE / ROOT3);
      const squeeze = beat.mul(-CLOSER).add(1).mul(SMALLER);
      return { from: turned(point.sub(middle), turn).mul(squeeze), squeeze };
    };

    const pace = paceOf(PACE);
    let gone = Math.random() * 100;
    return folded(context, map, (tick) => {
      gone += pace(tick);
      turn.value.set(Math.cos(gone), -Math.sin(gone));
      tilt.value.set(Math.cos(gone * TILT), Math.sin(gone * TILT));
      drift.value.set(Math.sin(gone * 0.37), Math.cos(gone * 0.29)).multiplyScalar(DRIFT);
    });
  },
};
