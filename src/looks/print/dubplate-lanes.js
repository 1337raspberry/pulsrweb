// The lanes the `dubplate` shape's bars run in, and the tempo it prints: plain arithmetic,
// with no three.js, so that it can be tested.

// How many lanes there are, a band of the sound each, bass lowest.
export const LANES = 44;
// How thick a bar is against the others: a few blocks, some of a middling weight and many
// hairlines, and the gap that every one is set in, in the same measure.
const BLOCK = 7;
const MIDDLING = [1.3, 2.8];
const HAIRLINE = [0.14, 0.4];
const GAP = 0.62;
// Which lanes hold the blocks, and the share of the rest that are middling.
const BLOCKS = [3, 11, 24, 37];
const MIDDLING_SHARE = 0.3;
// The share of lanes whose bars come in from the right.
const FROM_RIGHT = 0.36;

// The same run of numbers, 0 to 1, for the same seed.
function numbers(seed) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The lanes, lowest first, filling 0 to 1: `from` and `to` its edges, `middle` and `half` its
// bar's middle and half its thickness, `side` 1 for a bar from the left and -1 from the
// right, `ink` 0 or 1, `block` whether it is one of the thick ones.
export function layLanes(seed = 7) {
  const next = numbers(seed);
  const between = ([least, most]) => least + (most - least) * next();
  const lanes = Array.from({ length: LANES }, (_, i) => {
    const block = BLOCKS.includes(i);
    const thick = block ? BLOCK * (0.75 + 0.5 * next()) : between(next() < MIDDLING_SHARE ? MIDDLING : HAIRLINE);
    const right = next() < FROM_RIGHT;
    // The blocks take turns, so that both sides have their share.
    return { block, thick, side: (block ? BLOCKS.indexOf(i) % 2 : right) ? -1 : 1, ink: next() < 0.56 ? 1 : 0 };
  });
  const all = lanes.reduce((sum, lane) => sum + lane.thick + GAP, 0);
  let at = 0;
  return lanes.map(({ thick, ...rest }) => {
    const from = at;
    at += (thick + GAP) / all;
    return { ...rest, from, to: at, middle: (from + at) / 2, half: thick / all / 2 };
  });
}

// The tempo is looked for between these, in beats a minute, a little over an octave of it, by
// how well the beats heard over the last LISTENS seconds fall in step with each.
const TEMPOS = [88, 178];
const STEP = 0.5;
const LISTENS = 9;
const FEWEST = 7;
const SURE = 0.45;

// Told of each beat as it is heard, gives the tempo in beats a minute, or null while there is none to be sure of.
export function createTempo() {
  let heard = [];
  let found = null;
  return {
    beat(seconds) {
      if (heard.length > 0 && (seconds <= heard.at(-1) || seconds - heard.at(-1) > LISTENS / 3)) heard = [];
      heard.push(seconds);
      heard = heard.filter((at) => seconds - at <= LISTENS);
      if (heard.length < FEWEST) return found;
      let best = 0;
      let bestTempo = null;
      for (let tempo = TEMPOS[0]; tempo <= TEMPOS[1]; tempo += STEP) {
        let score = 0;
        let pairs = 0;
        for (let i = 0; i < heard.length; i++) {
          for (let j = i + 1; j < Math.min(i + 7, heard.length); j++) {
            // Whole beats apart count in full, and half beats a little.
            const turn = ((heard[j] - heard[i]) * tempo * Math.PI) / 30;
            score += 0.7 * Math.cos(turn) + 0.3 * Math.cos(turn * 2);
            pairs += 1;
          }
        }
        if (score / pairs > best) [best, bestTempo] = [score / pairs, tempo];
      }
      if (best >= SURE) found = bestTempo;
      return found;
    },
  };
}
