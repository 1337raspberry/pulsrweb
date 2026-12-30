// The picture laid along the field of four magnets' poles, two of each kind: its rows ring each
// pole and stretch from one to the next, as iron filings do. The poles circle slowly, faster as
// the music gets louder, and each is thrown outwards by a part of the sound of its own: the
// bass, the middle, the treble and the beat. A drop whirls them round.
import { Vector2 } from 'three/webgpu';
import { atan, length, log, max, uniform } from 'three/tsl';
import { folded, laidRound, paceOf } from '../lib/filter-fold.js';

// The poles round the ring: which kind each is, and which signal throws it out.
const POLES = [[1, 'bass'], [-1, 'mid'], [1, 'beat'], [-1, 'treble']];
// How far out they stand in silence, and how much further their signal throws them, in units of
// the picture's shorter side. On a longer screen the ring is stretched this share of the way.
const OUT = 0.25;
const THROWN = 0.09;
const STRETCH = 0.75;
// How fast they circle, in radians a second, and how fast the picture runs out along the field,
// in its own heights for each radian.
const PACE = { rest: 0.05, loud: 0.2, beat: 0.6, drop: 3 };
const RUN = 0.35;
// The part of the picture that is laid: shares of its width and height.
const WIDTH = 0.94;
const REACH = 0.64;

export default {
  name: 'magnets',
  build: (context) => {
    const { resolution } = context;
    const poles = POLES.map(() => uniform(new Vector2()));
    const run = uniform(0);
    const times = uniform(1);

    const map = (p, units) => {
      const { scale, deep, at } = laidRound(units, { times, width: WIDTH, reach: REACH });
      // The logarithm of the product of (z - pole), or of one over it for a pole of the other
      // kind, and how steeply that changes.
      let out = null;
      let round = null;
      let steep = null;
      POLES.forEach(([kind], i) => {
        const from = p.sub(poles[i]).toVar();
        const far = max(from.dot(from), 1e-8).toVar();
        const add = (sum, next) => (sum ? sum.add(next.mul(kind)) : next.mul(kind));
        out = add(out, log(far).mul(0.5));
        round = add(round, atan(from.y, from.x));
        steep = add(steep, from.div(far));
      });
      return { at: at(round, out.div(deep).add(run)), squeeze: length(steep).mul(scale) };
    };

    const pace = paceOf(PACE);
    let turn = Math.random() * 100;
    return folded(context, map, (tick) => {
      const { signals } = tick.shared;
      const { x, y } = resolution.value;
      const gone = pace(tick);
      turn += gone;
      run.value = (run.value + gone * RUN) % 2;
      times.value = x < y ? 2 : 1;
      const side = Math.min(x, y);
      POLES.forEach(([, heard], i) => {
        const angle = (i / POLES.length) * 2 * Math.PI + turn;
        const far = OUT + 0.04 * Math.sin(turn * 0.7 + i * 2.1) + THROWN * (signals[heard]?.value ?? 0);
        poles[i].value.set(Math.cos(angle) * far * (1 + (x / side - 1) * STRETCH), Math.sin(angle) * far * (1 + (y / side - 1) * STRETCH));
      });
    });
  },
};
