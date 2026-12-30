// When the small cube of the `indigo` look goes, and when it lands. Its landings are dead on the beat
// where the pace of the music is known (indigo-pace.js), and otherwise as soon after something is
// heard as a quick step can be. Plain arithmetic, in seconds and in beats.
import { clamp01 } from './indigo-roll.js';

// The longest a tip takes, in seconds, on a face and over an edge, and the most of a step it may
// fill: the cube rests for the remainder, so that a slow song has the same snap as a quick one.
const TIP = { flat: 0.58, over: 0.86 };
const FILLS = { flat: 0.88, over: 0.96 };
// With no pace known a step is begun by what is heard and takes as long as the pace says. How long
// the cube waits for that while there is music, in seconds, and how long the step it then takes by
// itself is.
const WAITS = 1.5;
const SLOW = 0.7;
// A landing that has been fixed may be put off or brought forward as the pace is corrected, by time
// going at least and at most this many times as fast.
const BENDS = [0.6, 1.8];
// The least time to a landing on the beat, in seconds.
const LEAST = 0.3;

// Whether the pace has a beat to go by, and is not only counting what it hears.
export const isKnown = (pace) => pace.way === 'beat';

// The seconds left until something that is to fall on a beat. set() picks the first beat no sooner
// than `least` seconds from now, or just that long from now if there is no pace.
export function createAim() {
  let to = null;
  const aim = {
    left: 0,
    takes: 0,
    set(pace, least) {
      to = isKnown(pace) ? Math.ceil(pace.pos + least / pace.period - 0.02) : null;
      aim.left = to === null ? least : (to - pace.pos) * pace.period;
      aim.takes = aim.left;
    },
    // So many seconds from now, whatever the beat.
    soon(seconds) {
      to = null;
      aim.left = seconds;
      aim.takes = seconds;
    },
    step(dt, pace) {
      const by = to !== null && isKnown(pace) ? Math.min(Math.max(aim.left - (to - pace.pos) * pace.period, dt * BENDS[0]), dt * BENDS[1]) : dt;
      aim.left -= by;
      return aim.left <= dt / 2;
    },
  };
  return aim;
}

// The steps of a cube. `v` is how far through its tip it is, 0 to 1, and stays at 0 while it rests.
export function createSteps() {
  // The beats the step under way began on and lands on, while the pace is known, and the
  // seconds left to its landing otherwise.
  let from = null;
  let to = null;
  let left = null;
  let takes = 1;
  let waited = 0;
  // The whole number last landed on with no pace known, so that one count is one step.
  let done = null;
  const steps = { v: 0, step, restart };

  // The beat a step from `at` lands on, `length` beats long: on the beat itself, or on a half.
  const landing = (at, length) => (length < 1 ? (Math.floor(at / length + 1e-6) + 1) * length : Math.floor(at + 1e-6) + length);

  function restart(pace) {
    from = isKnown(pace) ? Math.round(pace.pos * 2) / 2 : null;
    to = null;
    left = null;
    waited = 0;
    done = null;
    steps.v = 0;
  }

  // One frame on. `length` is how many beats a step should take, `over` whether this one goes over an
  // edge and `sounding` whether there is any music.
  // True on the frame the cube lands.
  function step(dt, pace, { length = 1, over = false, sounding = true }) {
    const way = over ? 'over' : 'flat';
    if (isKnown(pace)) {
      if (steps.v === 0 && sounding) {
        // Still at rest: it may yet change its mind.
        from ??= pace.pos;
        to = landing(from, length);
        while ((to - pace.pos) * pace.period < Math.min(LEAST, length * pace.period * 0.8)) to += Math.min(length, 1);
        takes = Math.min((to - Math.max(from, to - length)) * pace.period * FILLS[way], TIP[way]);
        left = (to - pace.pos) * pace.period;
      } else if (steps.v === 0) {
        from = null;
        to = null;
        left = null;
        return false;
      } else if (to !== null) {
        const by = left - (to - pace.pos) * pace.period;
        left -= Math.min(Math.max(by, dt * BENDS[0]), dt * BENDS[1]);
      } else left -= dt;
    } else if (left !== null && steps.v > 0) {
      left -= dt;
    } else {
      to = null;
      from = null;
      left = null;
      waited = sounding ? waited + dt : 0;
      // The pace waits on a whole number and sets off for the next as something is heard, so a step is
      // under way from that very frame.
      const next = Math.ceil(pace.pos - 1e-6);
      if (sounding && next - pace.pos > 1e-6 && next !== done) {
        done = next;
        left = (next - pace.pos) * pace.period;
        takes = pace.period;
      } else if (waited > WAITS) {
        takes = SLOW;
        left = SLOW - dt;
      }
      if (left === null) return false;
    }
    steps.v = Math.max(steps.v, clamp01(1 - left / takes));
    // A frame is shown for its whole length, so the landing is on whichever is nearest to it.
    if (left > dt / 2) return false;
    steps.v = 0;
    waited = 0;
    left = null;
    from = to;
    to = null;
    return true;
  }
  return steps;
}
