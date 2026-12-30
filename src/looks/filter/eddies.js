// The picture wound into two spirals, out of one and into the other, both going down for ever.
// Across the picture is once round a middle and its height is one turn of the arm, so the two
// ends meet and there is no seam. The picture runs along the arms, faster as the music gets
// louder; a beat pulls it along and drives the middles apart, and a drop sends it racing.
import { Vector2 } from 'three/webgpu';
import { atan, length, log, max, uniform, vec2 } from 'three/tsl';
import { folded, laidRound, paceOf } from '../lib/filter-fold.js';

// How far each middle is from the middle of the screen, in units of its shorter side, with a
// share more on a screen that is longer; and how much further the bass and a beat drive it.
const APART = 0.3;
const LONGER = 0.22;
const DRIVEN = { bass: 0.05, beat: 0.05 };
// How far the pair sways round, in radians, and how fast it goes to and fro.
const SWAY = 0.5;
const SWAYING = 0.35;
// How fast the picture runs along the arms: its heights a second.
const PACE = { rest: 0.05, loud: 0.22, beat: 0.8, drop: 1.8 };
// The part of the picture that is wound: shares of its width and height.
const WIDTH = 0.94;
const REACH = 0.64;

export default {
  name: 'eddies',
  build: (context) => {
    const { resolution } = context;
    const middle = uniform(new Vector2(0.4, 0));
    const run = uniform(0);
    // How often the picture's width goes into half a turn: twice for an upright picture.
    const times = uniform(1);

    const map = (p, units) => {
      const { scale, deep, at } = laidRound(units, { times, width: WIDTH, reach: REACH });
      const one = p.sub(middle).toVar();
      const other = p.add(middle).toVar();
      const near = max(one.dot(one), 1e-8).toVar();
      const far = max(other.dot(other), 1e-8).toVar();
      // The logarithm of (z - m) / (z + m): how much nearer one middle is than the other, and
      // the angle the two are seen apart.
      const out = log(near.div(far)).mul(0.5);
      const round = atan(one.y, one.x).sub(atan(other.y, other.x));
      // Wound so that once round a middle comes out two heights of the picture, there and back,
      // further along.
      const wound = deep.div(Math.PI);
      const along = out.add(round.mul(wound));
      const across = round.sub(out.mul(wound));
      const steep = length(middle).mul(2).div(near.mul(far).sqrt());
      return { at: at(across, along.div(deep).add(run)), squeeze: steep.mul(length(vec2(1, wound))).mul(scale) };
    };

    const pace = paceOf(PACE);
    let swung = Math.random() * 100;
    return folded(context, map, (tick) => {
      const { signals } = tick.shared;
      const { x, y } = resolution.value;
      const gone = pace(tick);
      run.value = (run.value + gone) % 2;
      swung += tick.dt * SWAYING * 0.5 + gone * 0.5;
      times.value = x < y ? 2 : 1;
      const longer = Math.min(Math.max(x, y) / Math.min(x, y) - 1, 1);
      const far = APART + LONGER * longer + DRIVEN.bass * (signals.bass?.value ?? 0) + DRIVEN.beat * (signals.beat?.value ?? 0);
      const way = Math.sin(swung) * SWAY + (x < y ? Math.PI / 2 : 0);
      middle.value.set(Math.cos(way) * far, Math.sin(way) * far);
    });
  },
};
