// How the pipes of the `duke` look stand from frame to frame: what each rank plays, how high that
// lifts each pipe and how its flame burns. Plain arithmetic, in world units and seconds.
import { PIPES, POOL, RANKS, TUNED, pipesAt } from './duke-sizes.js';

// How long a rank plays after the one within it, in seconds, and the share it has left of what that
// one played.
const LATER = 0.085;
const KEEPS = 0.94;
// How much of the past is kept, in steps of this many seconds.
const STEP = 1 / 60;
const PAST = 48;
// The pipes stir a little with nothing to hear: how far, as a share of a rank's rise.
const STIRS = 0.1;
// How far a pipe goes up for the middle of its own loudness: above 1 the quiet ones stay down.
const SHARPNESS = 1.6;
// How far all of them sink while a drop seems near, and how far the shock of one throws those it is
// passing, as shares of a rank's rise; and how wide the shock is, in units.
const SINKS = 0.3;
const THROWS = 1.15;
const WIDE = 2.2;
// Those between the eye and the orb sink out of its way: the height, above the water, of the line
// they keep under at the orb, and how far under it, and the ranks beyond the first go down altogether.
const UNDER = 0.5;
const CLEAR = 0.35;
const SUNK = POOL - 0.7;
// How fast one sinks or comes back as the eye goes round, as a time constant.
const MAKES_WAY = 0.25;

const clamp = (x) => Math.min(Math.max(x, 0), 1);
const smooth = (from, to, x) => { const t = clamp((x - from) / (to - from)); return t * t * (3 - 2 * t); };

export function createRanks() {
  const pipes = pipesAt();
  // The height of each mouth, and how high its flame burns, 0 to 1 and over on a drop.
  const tops = new Float32Array(PIPES).fill(SUNK);
  const burns = new Float32Array(PIPES);
  const ways = new Float32Array(PIPES).fill(-1);
  const past = Array.from({ length: PAST }, () => new Float32Array(TUNED));
  let head = 0;
  let left = 0;
  let age = 0;

  // What stretch `tuned` was `ago` seconds back. The newest row is what is heard now, and the one
  // before it was kept `left` seconds ago.
  const played = (tuned, ago) => {
    const back = Math.min(ago < left ? ago / left : (ago - left) / STEP + 1, PAST - 2);
    const [i, k] = [Math.floor(back), Math.min(Math.floor(tuned), TUNED - 2)];
    const [f, g] = [back - i, tuned - k];
    const at = (n) => { const row = past[(head - n + PAST) % PAST]; return row[k] * (1 - g) + row[k + 1] * g; };
    return at(i) * (1 - f) + at(i + 1) * f;
  };

  // Moves them on by `dt`: `bands` are the TUNED stretches as they are heard, `strength` how much is
  // made of them, `tight` how near a drop seems, `shock` how far out the last one's has got and
  // `shocked` how strong it still is, and `eye` where they are seen from.
  function frame(dt, { bands, strength, tight, shock, shocked }, eye) {
    age += dt;
    left += dt;
    // The newest row is put right every frame, whatever the frame rate, and kept once a step.
    past[head].set(bands);
    for (let steps = Math.min(Math.floor(left / STEP), PAST); steps > 0; steps--) {
      head = (head + 1) % PAST;
      past[head].set(bands);
    }
    left %= STEP;
    const far = Math.max(Math.hypot(eye.x, eye.z), 0.1);
    const [ex, ez] = [eye.x / far, eye.z / far];
    const aim = POOL + UNDER;
    pipes.forEach(({ rank, x, z, tuned }, i) => {
      const { out, low, rise } = RANKS[rank];
      const level = clamp(played(tuned, rank * LATER) * KEEPS ** rank);
      const stir = STIRS * (0.5 + 0.5 * Math.sin(age * 0.9 + tuned * 0.8 - rank * 0.9));
      const over = (out - shock) / WIDE;
      const thrown = shocked * Math.exp(-over * over) * THROWS;
      const up = Math.min(Math.max(level ** SHARPNESS, stir) * Math.min(strength, 1.5), 1.3) * (1 - SINKS * tight) + thrown;
      let top = low + rise * up;
      // How far it stands towards the eye from the orb, and how far to the side.
      const near = x * ex + z * ez;
      const aside = Math.abs(x * ez - z * ex);
      const line = aim + (eye.y - aim) * (near / far) - CLEAR + aside * aside * 0.03;
      const held = rank ? SUNK : Math.min(top, Math.max(line, POOL + 0.12));
      const way = smooth(-0.5, 1.6, near - (rank ? aside * 0.25 : 0));
      ways[i] = ways[i] < 0 ? way : ways[i] + (way - ways[i]) * (1 - Math.exp(-dt / MAKES_WAY));
      top += (held - top) * ways[i];
      tops[i] = top;
      burns[i] = (0.12 + 0.95 * level * Math.min(strength, 1.5) * (1 - 0.5 * tight) + thrown * 1.2) * (rank ? 1 - ways[i] : 1);
    });
  }
  return { pipes, tops, burns, frame };
}
