// The picture folded like a sheet with wet ink in it: once down the middle, and each half again
// along two slanting creases, with the sheet pulled out of true between the folds, so that both
// sides make one figure. The pull and the creases never settle, and move faster as the music
// gets louder; the bass pulls harder, a beat snaps the creases, and a drop swings them round.
import { Vector2 } from 'three/webgpu';
import { abs, float, sin, uniform, vec2 } from 'three/tsl';
import { folded, foldedOver, paceOf } from '../lib/filter-fold.js';
import { signal } from '../lib/filter-kit.js';

// How much smaller than life the picture is drawn, and by how much more the pull may squeeze it.
const SMALLER = 1.2;
const PULLED = 1.2;
// The two creases: a point each goes through, in units of the picture's shorter side from the
// middle, the angle its open side faces, how far that swings, and how far a beat turns it.
const CREASES = [
  { on: [0.34, 0], faces: 2.5, swing: 0.38, snap: 0.13 },
  { on: [0.1, -0.12], faces: 1, swing: 0.45, snap: -0.17 },
];
// How fast it all moves.
const PACE = { rest: 0.12, loud: 0.4, beat: 0.6, drop: 3.5 };

export default {
  name: 'inkblot',
  build: (context) => {
    const bass = signal(context.signals, 'bass');
    // Where in its round each of four waves of the pull is, and which way the creases face.
    const waves = [0, 1, 2, 3].map(() => uniform(0));
    const facing = CREASES.map(() => uniform(new Vector2(1, 0)));

    const map = (p) => {
      const pull = bass.mul(0.5).add(0.75);
      const point = vec2(abs(p.x), p.y).toVar();
      point.addAssign(vec2(sin(point.y.mul(4.1).add(waves[0])).mul(0.07), sin(point.x.mul(5.3).sub(waves[1])).mul(0.06)).mul(pull));
      point.assign(foldedOver(point, facing[0], vec2(...CREASES[0].on)));
      point.addAssign(vec2(sin(point.y.mul(6.7).sub(waves[2])).mul(0.045), sin(point.x.mul(7.9).add(waves[3])).mul(0.04)).mul(pull));
      point.x.assign(abs(point.x));
      point.assign(foldedOver(point, facing[1], vec2(...CREASES[1].on)));
      return { from: point.mul(SMALLER), squeeze: float(SMALLER * PULLED) };
    };

    const pace = paceOf(PACE);
    let gone = Math.random() * 100;
    return folded(context, map, (tick) => {
      gone += pace(tick);
      const beat = tick.shared.signals.beat?.value ?? 0;
      [1, 0.8, 1.3, 1.1].forEach((speed, i) => { waves[i].value = (gone * speed) % (2 * Math.PI); });
      CREASES.forEach(({ faces, swing, snap }, i) => {
        const angle = faces + swing * Math.sin(gone * (0.4 - 0.1 * i) + i) + snap * beat;
        facing[i].value.set(Math.cos(angle), Math.sin(angle));
      });
    });
  },
};
