// The orbs that circle over the glass towers, as numbers: where each is, and where it was a
// moment ago, which is the trail of light it leaves. Plain arithmetic with no three.js in it.
//
// They all run on one clock of their own, `swing`, in radians round their ring. It creeps
// while the music is quiet and is thrown on by each beat, so that they swing past on kicks.
export const ORBS = 5;
// How many places a trail is drawn through, and how long it is, in seconds.
export const TRAIL = 72;
export const TRAIL_LASTS = 1.2;
const TICK = TRAIL_LASTS / (TRAIL - 1);
// How fast they go round, in radians a second: at rest, for the loudness, and for a beat.
const CREEPS = 0.22;
const DRIVEN = 0.5;
const THROWN = 3.4;
// How soon a beat's throw takes hold and dies away, in seconds.
const CATCHES = 0.035;
const COASTS = 0.3;
// The ring's middle, in world units, and how far it reaches across and back.
const MIDDLE = [0, 4.6, -5.5];
const ACROSS = 11;
const BACK = 10;

const follow = (now, to, dt, tau) => now + (to - now) * (1 - Math.exp(-dt / tau));

// Where orb `i` is when the ring has swung round to `swing`: each on a ring of its own,
// tilted its own way, all of them turning the same way. Writes x, y and z into `out` at `at`.
export function orbAt(i, swing, out, at = 0) {
  const share = i / ORBS;
  const turn = swing * (1 + 0.06 * Math.sin(i * 2.4)) + share * Math.PI * 2;
  const wide = 1 + 0.2 * Math.sin(i * 1.9 + 0.6);
  out[at] = MIDDLE[0] + Math.sin(turn) * ACROSS * wide;
  out[at + 1] = MIDDLE[1] + Math.sin(turn + i * 2.1) * 1.9 + Math.sin(turn * 2.3 + i) * 0.7;
  out[at + 2] = MIDDLE[2] + Math.cos(turn) * BACK * (1.12 - 0.2 * Math.cos(i * 2.7));
  return out;
}

export function createOrbs() {
  // Four numbers to a place: x, y, z, and how old it is, 0 now to 1 at the trail's end. One
  // row to an orb, its newest place first.
  const trails = new Float32Array(ORBS * TRAIL * 4);
  // The clock as it was, every TICK seconds, newest first.
  const was = new Float64Array(TRAIL + 1);
  const now = { trails, swing: 0, thrown: 0 };
  let since = 0;

  // Moves them on by `dt` seconds. `level` and `beat` are the sound's, 0 to 1.
  function update({ dt, level, beat }) {
    now.thrown = beat > now.thrown ? follow(now.thrown, beat, dt, CATCHES) : follow(now.thrown, beat, dt, COASTS);
    now.swing += dt * (CREEPS + DRIVEN * level + THROWN * now.thrown);
    since += dt;
    while (since >= TICK) {
      since -= TICK;
      was.copyWithin(1, 0);
      was[0] = now.swing;
    }
    for (let i = 0; i < ORBS; i++) {
      for (let k = 0; k < TRAIL; k++) {
        const at = (i * TRAIL + k) * 4;
        orbAt(i, k === 0 ? now.swing : was[k - 1], trails, at);
        trails[at + 3] = k === 0 ? 0 : Math.min(1, ((k - 1) * TICK + since) / TRAIL_LASTS);
      }
    }
    return now;
  }

  return { update, now };
}
