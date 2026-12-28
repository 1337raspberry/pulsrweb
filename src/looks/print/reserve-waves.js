// The long waves of the reserve look, and its clock, as plain numbers without three.js.
//
// Each wave is a slow oscillator listening to its own stretch of the spectrum. What it does now
// is born at the right edge and carried away to the left, so a wave on the page is the last second
// or so of one oscillator: its height there is how loud its stretch was. The oscillators pull on
// one another, harder the fuller the music is; in thin music each keeps its own pace and they
// drift apart, in full music they fall into step and lie together as one thick wave. What leaves
// the page at the left goes on across a second sheet and then a third.

export const WAVES = 7;
export const POINTS = 256; // points a wave is drawn through, from the right edge to the left
export const SHEETS = 3; // the page the waves cross now, and the ones they crossed before it

const TAU = Math.PI * 2;
const KEEPS = 1536; // moments kept
const EVERY = 1 / 60; // seconds between two of them
const PACE = 0.78; // turns a second, all in step
const PACES = [0, 0.13, -0.17, 0.29, -0.31, 0.42, -0.46]; // how much each is off that by itself, as a share
const PULL = 6; // how hard they pull on one another at the fullest, in turns of phase a second or so
const FALLS = 0.42; // seconds for a wave's height to fall by about two thirds after a loud moment
const REST = 0.05; // the height of a wave that hears nothing
const EVEN = 0.13; // seconds either way a height is evened over once it has left the edge
const PAD = 128; // points beyond the right edge that a wave's height is evened over as well
const SWELLS = 0.24; // seconds of the page by the edge that rise with the sound there at once
const GATHERS = 0.6; // how much nearer to their mean the heights are drawn when all are in step
const [FROM, TO] = [0.4, 0.78]; // the mean height from which music is at all full, and at which it is as full as can be
const FULLS = 0.7; // seconds the fullness is followed over
const RUSHES = 0.16; // the same while a drop fills it

export const TANK = 120; // seconds of music a full tank lasts
const REFILLS = 0.7; // seconds a refill takes

const clamp01 = (x) => Math.min(1, Math.max(0, x));

// Evens `row` out in place, each point over its neighbours up to `reach` either side; past either
// end it goes on as it ended.
const sums = new Float64Array(PAD + POINTS + 1);
function even(row, reach) {
  const last = row.length - 1;
  for (let n = 0; n <= last; n++) sums[n + 1] = sums[n] + row[n];
  const [first, final] = [row[0], row[last]];
  const plain = Float32Array.from(row);
  // The sum of `plain` up to a place between two of its points.
  const upTo = (x) => {
    if (x <= 0) return first * x;
    if (x >= last + 1) return sums[last + 1] + final * (x - last - 1);
    const k = Math.floor(x);
    return sums[k] + plain[k] * (x - k);
  };
  for (let n = 0; n <= last; n++) row[n] = (upTo(n + reach + 1) - upTo(n - reach)) / (2 * reach + 1);
}

export function createWaves() {
  const phase = Float64Array.from({ length: WAVES }, (_, i) => i * 0.9);
  const high = new Float32Array(WAVES).fill(REST);
  const past = Array.from({ length: KEEPS }, () => new Float32Array(WAVES * 2)); // each wave's height, then its turn
  const points = new Float32Array(SHEETS * WAVES * POINTS); // sheet by sheet, wave by wave
  const state = { points, high, full: 0, step: 0, left: TANK, tanks: 1 };
  const row = new Float32Array(PAD + POINTS);
  const heights = new Float32Array(WAVES * POINTS);
  let head = 0;
  let owed = 0;
  let filling = 0;
  for (let k = KEEPS - 1; k >= 0; k--) {
    const moment = past[(head - k + KEEPS) % KEEPS];
    for (let i = 0; i < WAVES; i++) { moment[i] = REST; moment[WAVES + i] = phase[i] - k * EVERY * TAU * PACE * (1 + PACES[i]); }
  }

  function keep(dt) {
    const pull = PULL * state.full ** 2;
    for (let i = 0; i < WAVES; i++) {
      let others = 0;
      for (let j = 0; j < WAVES; j++) others += Math.sin(phase[j] - phase[i]);
      phase[i] += dt * (TAU * PACE * (1 + PACES[i]) + (pull * others) / WAVES * 2);
    }
    head = (head + 1) % KEEPS;
    for (let i = 0; i < WAVES; i++) { past[head][i] = high[i]; past[head][WAVES + i] = phase[i]; }
  }

  // `heard` is each wave's loudness, 0 to 1; `across` how many seconds of the past the page shows.
  function update({ dt, heard, quiet, drop, across }) {
    let mean = 0;
    for (let i = 0; i < WAVES; i++) {
      const level = quiet ? 0 : clamp01(heard[i]);
      high[i] = Math.max(REST + (1 - REST) * level, high[i] - (high[i] - REST) * (1 - Math.exp(-dt / FALLS)));
      mean += high[i] / WAVES;
    }
    if (drop) { filling = REFILLS; state.tanks += 1; }
    const [aim, over] = filling > 0 ? [1, RUSHES] : [clamp01((mean - FROM) / (TO - FROM)), FULLS];
    state.full += (aim - state.full) * (1 - Math.exp(-dt / over));

    owed = Math.min(owed + dt, 0.25);
    while (owed >= EVERY) { keep(EVERY); owed -= EVERY; }
    // How nearly in step they are: 1 when all their phases are one.
    let [x, y] = [0, 0];
    for (let i = 0; i < WAVES; i++) { x += Math.cos(phase[i]) / WAVES; y += Math.sin(phase[i]) / WAVES; }
    state.step = Math.hypot(x, y);

    const each = across / (POINTS - 1); // seconds between two points
    // Never the very newest moment, which the next has to be ready for: a line drawn towards one
    // not there yet would bend at the edge.
    const back = (n, sheet) => (n * each + sheet * across - owed) / EVERY + 1;
    for (let sheet = 0; sheet < SHEETS; sheet++) {
      // Each wave's heights along the page, evened twice over so that a sudden loud moment makes a
      // swell and not a cliff. At the edge a wave is as high as its stretch is loud now, and the
      // page near it is drawn up along with it.
      for (let i = 0; i < WAVES; i++) {
        for (let n = 0; n < PAD + POINTS; n++) row[n] = n < PAD && !sheet ? high[i] : at(back(n - PAD, sheet), i);
        for (let pass = 0; pass < 2; pass++) even(row, Math.min(EVEN / each, PAD / 2));
        for (let n = 0; n < POINTS; n++) {
          const near = sheet ? 0 : Math.exp(-(((n * each) / SWELLS) ** 2));
          heights[i * POINTS + n] = row[PAD + n] + (high[i] - row[PAD + n]) * near;
        }
      }
      for (let n = 0; n < POINTS; n++) {
        let [x1, y1, middle] = [0, 0, 0];
        for (let i = 0; i < WAVES; i++) {
          const turn = at(back(n, sheet), WAVES + i);
          x1 += Math.cos(turn) / WAVES;
          y1 += Math.sin(turn) / WAVES;
          middle += heights[i * POINTS + n] / WAVES;
        }
        const near = sheet ? 0 : Math.exp(-(((n * each) / SWELLS) ** 2));
        const drawn = GATHERS * Math.hypot(x1, y1) ** 3 * (1 - near);
        for (let i = 0; i < WAVES; i++) {
          const own = heights[i * POINTS + n];
          points[(sheet * WAVES + i) * POINTS + n] = (own + (middle - own) * drawn) * Math.sin(at(back(n, sheet), WAVES + i));
        }
      }
    }

    if (filling > 0) { filling -= dt; state.left += (TANK - state.left) * (1 - Math.exp(-dt / 0.14)); } else if (!quiet) state.left -= dt * (0.6 + mean);
    if (state.left <= 0) { state.left = TANK; state.tanks += 1; }
    return state;
  }

  // One number of the kept moments, `back` of them ago, between two of them.
  function at(back, which) {
    const from = Math.min(Math.max(back, 0), KEEPS - 2);
    const k = Math.floor(from);
    const a = past[(head - k + KEEPS) % KEEPS][which];
    return a + (past[(head - k - 1 + KEEPS) % KEEPS][which] - a) * (from - k);
  }

  return { state, update };
}
