// What the reactor chamber keeps time and light by: how long ago the last drop was, how near the
// next seems, how far the camera is knocked and the picture flooded, and how brightly the blob
// burns. Plain arithmetic, one step a frame, in seconds.

// Seconds since the last drop where there has been none, and the most it counts to.
export const LONG_AGO = 99;
// The flood of light on a drop: it is whole on the drop's own frame, stands for the first of these
// seconds and then eases off with the second as its time constant.
export const FLOOD = { stands: 0.12, eases: 0.95 };
// The shock runs out from the blob this fast, in world units a second, and is spent by so many
// seconds.
export const SHOCK = { speed: 13, lasts: 1.7 };
// The camera is thrown back with this time constant, and is let go of between these two seconds.
const THROWN = 0.03;
const RETURNS = [0.25, 2.6];
// Nothing draws in again until the last drop has settled: between these seconds after it.
const SETTLES = [2.5, 5];
// The blob draws in with these time constants: towards a drop that seems near, and back out when
// none comes or once one has.
const DRAWS_IN = 0.35;
const LETS_GO = 0.12;
// The light: what it is at rest, and what the loudness, the bass and a beat each add to it, with
// 1 about as bright as a loud passage stands. It rises at once and falls away with this time
// constant.
const LIGHT = { rest: 0.2, level: 0.38, bass: 0.22, beat: 0.75, falls: 0.11 };

const smooth = (from, to, x) => {
  const t = Math.min(Math.max((x - from) / (to - from), 0), 1);
  return t * t * (3 - 2 * t);
};

// How much of the flood is left `since` seconds after a drop, 0 to 1.
export const floodAt = (since) => (since < FLOOD.stands ? 1 : Math.exp(-(since - FLOOD.stands) / FLOOD.eases));
// How far back the camera is knocked `since` seconds after a drop, 0 to 1, where it was `already`
// that far back as it landed.
export const knockedAt = (since, already = 0) => (1 - (1 - already) * Math.exp(-since / THROWN)) * (1 - smooth(RETURNS[0], RETURNS[1], since));

// Everything given back is read; step() moves it on to `seconds`, the page's time, by the
// `signals` of the sound (see signals.js), each a number here.
export function createClock() {
  const clock = { since: LONG_AGO, tight: 0, knocked: 0, flood: 0, glow: LIGHT.rest, step };
  let last = null;
  let already = 0;
  function step(seconds, { drop, nearing, level, bass, beat }) {
    // The time that has truly gone by: a look put back on after a while off carries on from where
    // it would have been.
    const gone = last === null ? 0 : Math.max(seconds - last, 0);
    last = seconds;
    if (drop >= 1) {
      // The signal is at its full 1 only on the frame of a drop.
      already = clock.knocked;
      clock.since = 0;
    } else {
      clock.since = Math.min(clock.since + gone, LONG_AGO);
    }
    clock.knocked = clock.since < RETURNS[1] ? knockedAt(clock.since, already) : 0;
    clock.flood = clock.since < LONG_AGO ? floodAt(clock.since) : 0;
    if (clock.flood < 0.002) clock.flood = 0;
    const near = clock.since === 0 ? 0 : nearing * smooth(SETTLES[0], SETTLES[1], clock.since);
    clock.tight += (near - clock.tight) * (1 - Math.exp(-gone / (near > clock.tight ? DRAWS_IN : LETS_GO)));
    if (clock.since === 0) clock.tight = 0;
    const asked = LIGHT.rest + LIGHT.level * level + LIGHT.bass * bass + LIGHT.beat * beat;
    clock.glow = Math.max(asked, asked + (clock.glow - asked) * Math.exp(-gone / LIGHT.falls));
  }
  return clock;
}

// How loud each of `count` even stretches of the live row stands, 0 to 1 of its own loudest of
// late. A rise is there on the frame it is heard; a fall eases off.
const BAND = { loudestFor: 6, loudestLeast: 0.3, falls: 0.13 };
export function createBands(count) {
  const at = new Float32Array(count);
  const loudest = new Float32Array(count).fill(BAND.loudestLeast);
  function listen({ fine: row, axis }, dt) {
    // The spectrum fills only as much of the row as the span setting gives it.
    const first = Math.max(axis.findIndex((a) => a >= 0), 0);
    let last = row.length - 1;
    while (last > first && axis[last] < 0) last--;
    for (let i = 0; i < count; i++) {
      let level = 0;
      const to = first + ((i + 1) / count) * (last - first);
      for (let j = Math.floor(first + (i / count) * (last - first)); j <= to; j++) if (row[j] > level) level = row[j];
      loudest[i] = Math.max(level, loudest[i] * Math.exp(-dt / BAND.loudestFor), BAND.loudestLeast);
      at[i] = Math.max(level / loudest[i], at[i] * Math.exp(-dt / BAND.falls));
    }
  }
  return { at, listen };
}
