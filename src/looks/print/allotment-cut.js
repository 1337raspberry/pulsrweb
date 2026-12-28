// How the allotment shares its page out: which band has which plot, how much ground each asks
// for, and the ways the page is cut. Plain arithmetic, with nothing of three.js in it.

export const BANDS = 14;

// Where the spectrum begins and ends, in Hz, and so where each band does.
const LOWEST = 50;
const HIGHEST = 16000;
export const edgeOf = (band) => LOWEST * (HIGHEST / LOWEST) ** (band / BANDS);
const said = (hz) => (hz < 1000 ? String(Math.round(hz / 5) * 5) : `${(hz / 1000).toFixed(1).replace('.0', '')}K`);
export const nameOf = (band) => `${said(edgeOf(band))}-${said(edgeOf(band + 1))} HZ`;

// The ground a plot asks for when its band is at its loudest, against the others: a page of
// equal plots would have nothing big in it when everything is loud at once.
const ROOM = [1.8, 0.85, 0.6, 0.5, 1.4, 0.4, 0.8, 1.3, 0.45, 0.8, 1.4, 0.55, 0.45, 0.5];
// What a silent plot still asks for, as a share of its room.
const REST = 0.085;
// How much more a loud band asks for than a middling one: the power its level is raised to.
const GREED = 2.3;

// The ground `band` asks for at `level` (0 to 1); `reach` is how much of it is for loudness.
export const asked = (band, level, reach = 1) => ROOM[band] * (REST + reach * Math.max(level, 0) ** GREED);

// The ways the page is cut: a list is [direction, ...parts], 'x' setting its parts side by
// side from the left and 'y' one under another from the top, and a number is a band's plot.
// In each of them the four lettered plots (0, 4, 7 and 10) come in reading order.
export const CUTS = [
  ['x', ['y', 1, 0, 2], ['y', 4, 3, 5], ['y', 6, ['x', 8, 9], 7], ['y', 11, 10, ['x', 12, 13]]],
  ['y', ['x', 0, 1, 2], ['x', 3, 4, 5, 6], ['x', 8, 7, 9], ['x', 11, 12, 10, 13]],
  ['x', ['y', 0, ['x', 2, 1]], ['y', ['x', ['y', 3, 5], 4], ['x', 6, 7, ['y', 8, 9]]], ['y', 10, ['x', 12, 11], 13]],
];

// The same for a page taller than it is wide.
export const TALL_CUTS = [
  ['y', ['x', 0, 1], ['x', ['y', 2, 3], 4], ['x', 6, 5], ['x', 7, ['y', 8, 9]], ['x', ['y', 11, 12], 10], 13],
  ['x', ['y', 0, 2, 7, ['x', 8, 9], 13], ['y', 1, 4, 3, 10, ['x', 5, 11], 6, 12]],
];

const weightOf = (part, weights) => (Array.isArray(part) ? part.slice(1).reduce((sum, each) => sum + weightOf(each, weights), 0) : weights[part]);

// Shares the box out by `weights`, writing each plot's [left, top, right, bottom] into `out`.
// The boxes meet with nothing between them; whoever draws them leaves the gutters.
export function shareOut(cut, weights, [left, top, right, bottom], out = []) {
  if (!Array.isArray(cut)) {
    out[cut] = [left, top, right, bottom];
    return out;
  }
  const [way, ...parts] = cut;
  const all = weightOf(cut, weights);
  let done = 0;
  for (const part of parts) {
    const from = done / all;
    done += weightOf(part, weights);
    const to = done / all;
    shareOut(part, weights, way === 'x'
      ? [left + (right - left) * from, top, left + (right - left) * to, bottom]
      : [left, top + (bottom - top) * from, right, top + (bottom - top) * to], out);
  }
  return out;
}

// The letters' uprights and level strokes, for a plot `w` by `h`: shares of its own side, but
// never so much of the other that the letter closes up. print/allotment-fillings.js draws them.
export const UPRIGHT = [0.33, 0.46];
export const LEVEL = [0.27, 0.46];
// How far up the L's open side its foot's skyline can reach, as a share.
export const SKYLINE = 0.6;

// How much of a plot's left and foot its print may cover, in heights, for a filling that
// marks are set on top of.
export function roomIn(filling, w, h) {
  if (filling !== 'letterL') return [0.02, 0.066];
  const foot = Math.min(h * LEVEL[0], w * LEVEL[1]);
  return [Math.min(w * UPRIGHT[0], h * UPRIGHT[1]) + 0.02, foot + (h - foot) * SKYLINE];
}

// A level a plot can be sized by: it jumps up with the sound at once, falls after it in
// FALL seconds, and takes no notice of a wobble smaller than PLAY, so that a steady sound
// holds its plot still.
const PLAY = 0.09;
const FALL = 0.16;
export function follow(shown, level, dt) {
  if (level > shown + PLAY || level >= 0.995) return level > shown ? level : shown;
  const under = level + PLAY;
  return shown > under ? under + (shown - under) * Math.exp(-dt / FALL) : shown;
}

// ---- the wall, moved on once a frame ----

// Beats from one way of cutting the page to the next.
const BEATS_A_CUT = 16;
// How much more ground than all the rest together a drop's letter asks for.
const TAKES = 30;
// The letters in the order drops take them.
const LETTERS = [0, 4, 7, 10];

// How much is going on is how fast the plots' levels climb, falls left out: in whole levels a
// second for the average band, evened out over LATELY seconds. Up to SPARSE the wall answers
// every sound at once, and from BUSY on it is as steady as it gets, because there every band
// comes and goes several times a second and the page would never stand still.
const LATELY = 2.5;
const SPARSE = 0.35;
const BUSY = 0.85;
export const busyAt = (climbing) => {
  const x = Math.min(Math.max((climbing - SPARSE) / (BUSY - SPARSE), 0), 1);
  return x * x * (3 - 2 * x);
};
// The wall at its steadiest: a level has to be this far from the one a plot is laid out by
// before the plot moves at all, and then it closes in on it in so many seconds, up or down.
const LEAST_MOVE = 0.2;
const GROWS = 0.1;
const SHRINKS = 0.6;
// And no two ways of cutting the page come closer together than this many seconds.
const CUT_HOLD = 14;

// The level a plot is laid out by, moved towards the one that is heard. At `busy` 0 it is the
// level heard, at once.
export function settle(laid, heard, dt, busy) {
  const away = heard - laid;
  const past = Math.sign(away) * Math.max(Math.abs(away) - LEAST_MOVE * busy, 0);
  const tau = busy * (away > 0 ? GROWS : SHRINKS);
  return laid + (tau > 0 ? past * (1 - Math.exp(-dt / tau)) : past);
}

// `update` lays the page out for this frame: `levels` are the bands' (0 to 1), `beats` how
// many so far, `drop` the drop's signal, `reach` as `asked` takes it, `tall` whether the page
// is taller than wide, and `box` the page. Only the layout is steadied: what is drawn in a
// plot reads the sound for itself.
//   boxes   each plot's [left, top, right, bottom]
//   shown   the levels as heard, and `laid` those the plots are laid out by
//   busy    0 in sparse music to 1 in busy
//   way     how many times the page has been cut afresh
export function createWall() {
  const shown = new Float32Array(BANDS);
  const laid = new Float32Array(BANDS);
  const weights = new Float32Array(BANDS);
  const boxes = [];
  let climbing = 0;
  let busy = 0;
  let way = 0;
  let turn = null;
  let stood = 0;
  let taken = -1;
  let dropped = 0;
  return {
    boxes, shown, laid,
    get busy() { return busy; },
    get way() { return way; },
    update({ levels, dt, beats, drop, reach, tall, box }) {
      let climbed = 0;
      for (let i = 0; i < BANDS; i++) {
        const before = shown[i];
        shown[i] = follow(before, Math.min(levels[i], 1), dt);
        climbed += Math.max(shown[i] - before, 0) / BANDS;
      }
      if (dt > 0) climbing += (1 - Math.exp(-dt / LATELY)) * (climbed / dt - climbing);
      busy = busyAt(climbing);

      const due = Math.floor(beats / BEATS_A_CUT);
      stood += dt;
      if (turn === null) {
        turn = due;
        way = due;
      } else if (due !== turn && stood >= CUT_HOLD * busy) {
        turn = due;
        way += 1;
        stood = 0;
      }

      if (drop > 0.9 && dropped <= 0.9) taken = LETTERS[(LETTERS.indexOf(taken) + 1) % LETTERS.length];
      dropped = drop;
      let all = 0;
      for (let i = 0; i < BANDS; i++) {
        laid[i] = settle(laid[i], shown[i], dt, busy);
        weights[i] = asked(i, laid[i], reach);
        all += weights[i];
      }
      // A drop is never held back.
      if (taken >= 0) weights[taken] += all * TAKES * dropped ** 3;
      const cuts = tall ? TALL_CUTS : CUTS;
      shareOut(cuts[way % cuts.length], weights, box, boxes);
      return boxes;
    },
  };
}
