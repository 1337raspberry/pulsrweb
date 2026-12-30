// Looking down a well of pictures: the picture and its mirror image stand round the middle in a
// ring of six, inside that is a smaller ring of six, mirrored again, and so on down for ever,
// falling slowly inwards and faster as the music gets louder. Every beat sends a wrench down it
// that twists each ring as it passes, and a drop is a fall.
import { atan, exp, length, log, max, uniform } from 'three/tsl';
import { folded, laidRound, paceOf } from '../lib/filter-fold.js';

// How often the picture's width goes into half a turn: half the number of pictures in a ring.
const TIMES = 3;
// The part of the picture that is laid: shares of its width and height.
const WIDTH = 0.72;
const REACH = 0.64;
// A beat's wrench: how far it turns a ring, in radians; the logarithm of how far from the middle
// it starts, how fast that falls a second and how wide it is; and how long it lasts, in seconds.
const WRENCH = 0.3;
const STARTS = -0.45;
const FALLS = 3.2;
const WIDE = 0.4;
const LASTS = 0.5;
// How fast it all falls, in the picture's heights a second, and turns, in radians for each.
const PACE = { rest: 0.05, loud: 0.2, beat: 0.6, drop: 2.2 };
const TURN = 0.45;

export default {
  name: 'stairwell',
  build: (context) => {
    const { signals } = context;
    const fallen = uniform(0);
    const turn = uniform(0);
    // The last two beats are still under way.
    const since = signals?.pings ? [signals.pings.x, signals.pings.y] : [];

    const map = (p, units) => {
      const { scale, deep, at } = laidRound(units, { times: TIMES, width: WIDTH, reach: REACH });
      const far = max(length(p), 1e-4).toVar();
      const out = log(far).toVar();
      let round = atan(p.y, p.x).add(turn);
      for (const ago of since) {
        const off = out.sub(STARTS).add(ago.mul(FALLS)).div(WIDE);
        round = round.add(exp(off.mul(off).negate().sub(ago.div(LASTS))).mul(WRENCH));
      }
      return { at: at(round, out.div(deep).sub(fallen).oneMinus()), squeeze: scale.div(far) };
    };

    const pace = paceOf(PACE);
    return folded(context, map, (tick) => {
      const gone = pace(tick);
      fallen.value = (fallen.value + gone) % 2;
      turn.value = (turn.value + gone * TURN) % (2 * Math.PI);
    });
  },
};
