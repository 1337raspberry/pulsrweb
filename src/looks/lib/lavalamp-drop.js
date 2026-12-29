// The lava lamp's clock of drops: how long ago the last one was, how near the next seems, and
// how far the camera is knocked back, with how fast the baked goo is played after one. Plain
// arithmetic, one step a frame.
import { DROP } from './lavalamp-sizes.js';

// Seconds since the last drop where there has been none, and the most it counts to.
export const LONG_AGO = 99;
// The camera is thrown back with this time constant, in seconds, is held there until the first
// of RETURNS and is home by the second. It is all but there by the frame after the drop's own,
// under the white of it, because the goo stands high over the lamp by then.
const THROWN = 0.006;
const RETURNS = [1.2, 2.2];
// The goo's paths are baked at the burst's own speed, and are played at it until the first of these
// seconds after the drop, while it flies. From there they gather speed until the second, by which
// most of it lies on the table, and go on this many times as fast.
const GATHERS = [1.1, 1.45];
const FASTER = 2.5;

const smooth = (from, to, x) => {
  const t = Math.min(Math.max((x - from) / (to - from), 0), 1);
  return t * t * (3 - 2 * t);
};

// How far the camera is knocked back `since` seconds after a drop, 0 to 1, where it was
// `already` that far back as the drop landed.
export const knockedAt = (since, already = 0) => (1 - (1 - already) * Math.exp(-since / THROWN)) * (1 - smooth(RETURNS[0], RETURNS[1], since));

// How far into the goo's baked paths, in seconds, it is `since` seconds after a drop. The speed is
// never seen to jump.
export function bakedAt(since) {
  const [from, to] = GATHERS;
  if (since <= from) return since;
  const gathering = Math.min(since, to) - from;
  return since + (FASTER - 1) * ((gathering * gathering) / (2 * (to - from)) + Math.max(since - to, 0));
}

// `since`, `near` and `knocked` are read; step() moves them on to `seconds`, the page's time.
// `drop` and `nearing` are the signals of those names.
export function createDropClock() {
  const clock = { since: LONG_AGO, near: 0, knocked: 0, step };
  let last = null;
  let already = 0;
  function step(seconds, { drop, nearing }) {
    // The time that has truly gone by: a look put back on after a while off carries on from
    // where it would have been.
    const gone = last === null ? 0 : Math.max(seconds - last, 0);
    last = seconds;
    if (drop >= 1) {
      // The signal is at its full 1 only on the frame of a drop. One that lands on another
      // starts everything again, but for the camera, which goes on from where it is.
      already = clock.knocked;
      clock.since = 0;
    } else {
      clock.since = Math.min(clock.since + gone, LONG_AGO);
    }
    clock.knocked = clock.since < RETURNS[1] ? knockedAt(clock.since, already) : 0;
    // Nothing builds up again until the lamp has filled.
    clock.near = nearing * smooth(DROP.clear, DROP.fill[1], clock.since);
  }
  return clock;
}
