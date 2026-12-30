// How far the music throws the needles, plungers and lit tubes on the corridor game's walls.
//
// Loud music stays near the top of its range from one end of a song to the other, so a mark set
// by loudness alone would only hover there. Each stretch of the sound is measured against the
// quietest and the loudest it has been of late instead, so that what moves in the music moves the
// mark the whole way, loud or soft.
import { ease } from './idkfa-paint.js';

// How many stretches the sound is taken in, the bass first.
export const PARTS = 8;
// How long the quietest and the loudest are remembered, in seconds, and the least there is taken
// to be between them, so that a held note does not shiver.
const REMEMBERS = 4;
const LEAST = 0.22;
// Under the first of these a stretch counts as silent, and from the second as sounding in full.
const SILENT = 0.02;
const SOUNDS = 0.14;
// How long it takes to settle which stretch moves the most, in seconds.
const SETTLES = 1.2;
// How fast a mark falls, in seconds. It rises at once.
const FALLS = 0.12;
// The share of the whole mark that plain loudness holds up, and what a beat and a drop add over
// the top of it.
const HOLDS = 0.16;
const BEAT = 0.14;
const DROP = 0.3;

// Gives `hear(heard)`, to be called once a frame, and what it works out:
//   parts    how high each stretch stands, 0 to 1
//   bounce   the same for the whole sound, led by whichever stretches move the most: 0 to 1, and
//       up to MOST on a beat or a drop
export const MOST = 1 + BEAT + DROP;
export function createBounce() {
  const parts = new Float32Array(PARTS);
  const low = new Float32Array(PARTS);
  const high = new Float32Array(PARTS);
  const before = new Float32Array(PARTS);
  const moves = new Float32Array(PARTS);
  let was = null;
  const made = {
    parts, bounce: 0,
    hear({ bands, level, beat = 0, drop = 0, seconds }) {
      const first = was === null;
      const dt = first ? 1 / 60 : Math.min(0.1, Math.max(0.001, seconds - was));
      was = seconds;
      const forgets = 1 - Math.exp(-dt / REMEMBERS);
      const settles = 1 - Math.exp(-dt / SETTLES);
      const falling = Math.exp(-dt / FALLS);
      const each = bands.length / PARTS;
      let [sum, weight] = [0, 1e-6];
      for (let i = 0; i < PARTS; i++) {
        let loud = 0;
        for (let b = Math.floor(i * each); b < Math.floor((i + 1) * each); b++) loud += bands[b];
        loud /= Math.max(1, Math.floor((i + 1) * each) - Math.floor(i * each));
        if (first) before[i] = loud;
        high[i] = Math.max(loud, high[i] + (loud - high[i]) * forgets);
        low[i] = Math.min(loud, low[i] + (loud - low[i]) * forgets);
        moves[i] += (Math.abs(loud - before[i]) / dt - moves[i]) * settles;
        before[i] = loud;
        const stands = Math.min(1, (loud - low[i]) / Math.max(LEAST, high[i] - low[i])) * ease(SILENT, SOUNDS, high[i]);
        parts[i] = Math.max(stands, parts[i] * falling);
        const counts = moves[i] * moves[i];
        sum += stands * counts;
        weight += counts;
      }
      const loud = Math.min(1, level);
      const to = HOLDS * loud + (1 - HOLDS) * (sum / weight) + (BEAT * beat + DROP * drop) * loud;
      made.bounce = Math.max(to, made.bounce * falling);
    },
  };
  return made;
}
