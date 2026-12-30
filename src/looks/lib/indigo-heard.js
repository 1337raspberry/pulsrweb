// What the `indigo` look hears: how loud each stretch of the live row stands, the nine columns of a
// tile as it is laid, and the small hits between the beats. Plain arithmetic.
import { clamp01 } from './indigo-roll.js';

// Stretches the live row is taken in, and how each is measured: against its own loudest of
// late, which is forgotten in so many seconds and never counts as less than this; a rise is there on
// the frame it is heard, and only a fall is eased, with this time constant.
const STRETCHES = 90;
const LEVEL = { loudestFor: 6, loudestLeast: 0.22, falls: 0.15 };
// The least a column of a tile stands at, as a share of the tallest of its nine.
const LEAST = 0.12;
// How far the `hit` signal has to jump for a new one, and how much more the high end than the middle
// of the spectrum has to have risen with it for a hat.
const HIT = 0.22;
const HAT = 1.15;
// Where the analyser's 64 bands are parted into low, middle and high.
const PARTS = [16, 42, 64];

export function createHeard() {
  const at = new Float32Array(STRETCHES);
  const loudest = new Float32Array(STRETCHES).fill(LEVEL.loudestLeast);
  const before = new Float32Array(PARTS[2]);
  let [lastHit, lastBeats] = [0, null];
  const heard = { at, struck: false, hat: 0, clap: 0, listen, level, mean, tile };

  // `ridge` is the page's ridge, `signals` the sound's signals as plain numbers.
  function listen({ fine: row, axis, raw }, signals, dt) {
    let first = 0;
    while (first < row.length - 1 && axis[first] < 0) first++;
    let last = row.length - 1;
    while (last > first && axis[last] < 0) last--;
    for (let i = 0; i < STRETCHES; i++) {
      const to = first + ((i + 1) / STRETCHES) * (last - first);
      let level = 0;
      for (let j = Math.floor(first + (i / STRETCHES) * (last - first)); j <= to; j++) if (row[j] > level) level = row[j];
      loudest[i] = Math.max(level, loudest[i] * Math.exp(-dt / LEVEL.loudestFor), LEVEL.loudestLeast);
      at[i] = Math.max(level / loudest[i], at[i] * Math.exp(-dt / LEVEL.falls));
    }
    const rose = [0, 0, 0];
    for (let k = 0, part = 0; k < before.length; k++) {
      if (k >= PARTS[part]) part++;
      rose[part] += Math.max(raw[k] - before[k], 0) / (PARTS[part] - (PARTS[part - 1] ?? 0));
      before[k] += (raw[k] - before[k]) * (1 - Math.exp(-dt / 0.03));
    }
    heard.struck = lastBeats !== null && signals.beats !== lastBeats;
    lastBeats = signals.beats;
    const hit = signals.hit > lastHit + HIT && !heard.struck ? signals.hit : 0;
    lastHit = signals.hit;
    const hat = rose[2] > rose[1] * HAT;
    heard.hat = hat ? hit : 0;
    heard.clap = hat ? 0 : hit;
  }

  // The loudest of the row between two places along it, 0 to 1, against its own loudest of late.
  function level(from, to) {
    const end = Math.max(Math.min(Math.ceil(to * STRETCHES), STRETCHES), 1);
    let most = 0;
    for (let i = Math.min(Math.max(Math.floor(from * STRETCHES), 0), end - 1); i < end; i++) if (at[i] > most) most = at[i];
    return most;
  }

  // How loud the row is over a stretch of it, taken all together.
  function mean(from, to) {
    const [first, end] = [Math.round(from * STRETCHES), Math.round(to * STRETCHES)];
    let sum = 0;
    for (let i = first; i < end; i++) sum += at[i];
    return sum / Math.max(end - first, 1);
  }

  // The whole of what is heard now as nine heights, the loudest of them 1.
  function tile() {
    const nine = Float32Array.from({ length: 9 }, (_, i) => level(i / 9, (i + 1) / 9));
    const most = Math.max(...nine, 0.15);
    return nine.map((x) => LEAST + (1 - LEAST) * clamp01(x / most));
  }
  return heard;
}
