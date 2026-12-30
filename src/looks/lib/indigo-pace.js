// Where the beat is, and when the next one will come, for things that have to set off before the
// beat they land on. A beat is heard only as it happens, so the next is worked out from the ones
// before it. Plain arithmetic, so that it can be tested without a picture.
//
// Three parts, one after the other:
//   1. What is heard: a hundred times a second, how much the low end, the middle and the high end
//      of the spectrum have risen.
//   2. The search: every pace from SHORT to LONG, at every place in its beat, is a guess, about
//      2300 in all. A guess is marked up as rises fall on its beats and down as they fall between
//      them, so how well it fits is how well it has told the last ten or so strong beats. To that
//      is added how well the sound repeats itself a beat, two and four beats later. A guess costs
//      a sum and a copy a tick, so all of them are kept up at once.
//   3. The clock: it runs at the pace of the guess it has taken and is set right a little by each
//      beat, early or late. It leaves its guess only for one that has fitted better for a while.
//      With nothing to go by it runs on, which is what carries it through a breakdown.
// What is handed out follows the clock, and never goes back or leaps. While no guess fits it goes
// by single steps instead, each begun as something is heard. In silence it comes to rest.

const BANDS = 64;
// Where a channel's bands are parted: the low end under about 205 Hz, the high end from 2 kHz.
const LOW_TO = 16;
const MIDDLE_TO = 42;

// The time between two looks at the sound, in seconds: the same whatever the frame rate.
const TICK = 0.01;
// The least and the most a beat may last, in ticks. They are a little over twice as far apart, so
// that every pace has itself, its half or its double between them.
const SHORT = 36;
const LONG = 76;

// The analyser's levels, turned back to decibels under its peak: the decibels they span and the
// power they were raised to (see public/audio/level-mapper.js). Nothing under QUIET_DB counts.
const RANGE_DB = 55;
const EXPAND = 1 / 0.6;
const QUIET_DB = -40;
// A rise is taken over this many ticks.
const RISES_OVER = 2;
// The low end's rise counts in full once this share of its bands have risen by LIFT_DB: a kick
// lifts most of them together, a bass note one or two.
const TOGETHER = 0.6;
const LIFT_DB = 2;
// Rises are taken against the strongest of late, which is forgotten in this many seconds and never
// counts as less than this many decibels a band, for each range.
const STRONG_FOR = 2;
const STRONG_LEAST = [2.5, 1.5, 1.5];

// How much a rise in each range says about where the beat is, against one in the low end.
const SAYS = [1, 0.7, 0.25];
// How strongly each range is expected to rise at each place in a beat, 0 being on it. Hats fall as
// readily between beats as on them, so they tell the pace but not which of the two is the beat:
// that is for the low end and the middle to say.
const EXPECTS = [
  { 0: 1, 0.25: 0.1, 0.5: 0.4, 0.75: 0.15 },
  { 0: 1, 0.25: 0.1, 0.5: 0.2, 0.75: 0.1 },
  { 0: 1, 0.25: 0.4, 0.5: 0.8, 0.75: 0.4 },
];
// How near one of those places a rise has to be to count for it, as a share of a beat.
const NEAR = 0.055;
const PHASES = 64;

// How well the sound repeats itself after so many beats, over about this many seconds, what each
// counts for, and how much they add to how well a guess fits. It tells a pace from two thirds of
// it and from four thirds, whose beats fall on nearly as many rises.
const REPEATS_OVER = 7;
const REPEAT_BEATS = [1, 2, 4];
const REPEAT_SAYS = [0.5, 0.3, 0.2];
const REPEATS_SAY = 0.25;
// They are worked out for every pace once in this many ticks, to spread the work.
const REPEATS_EVERY = 4;

// How many strong beats' worth of rises the search goes by.
const GOES_BY = 10;
// What a guess loses by changing its pace a hundredth from one beat to the next, and the most
// ticks it may change by.
const BEND_COST = 0.02;
const BENDS = 2;
// How much of a change of pace goes into the mean beat that a guess has kept to.
const KEEPS_NEW = 0.15;

// A guess is taken once it fits this well (1 would be every rise on a beat);
const TAKEN_AT = 0.37;
// or only this well, if it has been the best for TAKEN_FOR seconds: the first figure while little
// has been heard, when no guess can have fitted well yet, and the second later on.
const TAKEN_LOW = [0.16, 0.3];
const TAKEN_FOR = 1;
// It is given up, for none, once it has fitted no better than this for this many seconds.
const LEFT_AT = 0.22;
const LEFT_FOR = 2;
// or once nothing has said where the beat is for this many seconds: longer than most breakdowns.
// A rise says so from this much of a strong kick's.
const UNSAID_FOR = 30;
const SAID = 0.05;
// Another is taken in its place once that has fitted better by more than BETTER for long enough:
// the more it is better by the sooner, until the two multiplied come to BETTER_FOR (in seconds).
// On a drop it is taken at once.
const BETTER = 0.02;
const BETTER_FOR = 0.2;
// A guess this near the clock's own place in the beat, as a share of it, is the clock's own.
const SAME = 0.05;
// A pace that keeps changing is none. A change by more than OTHER_PACE, as a share of it, counts
// for one, and one of only the place in the beat for SHIFTED. They are forgotten in RESTLESS_FOR
// seconds. At RESTLESS_AT the pace is given up, and until they are under half of that only a guess
// that fits well is taken.
const OTHER_PACE = 0.05;
const SHIFTED = 0.3;
const RESTLESS_FOR = 15;
const RESTLESS_AT = 2.2;
// The clock is on trial by what falls on its own beats, over this many strong ones' worth. Once
// that is under this share of the best it has been (which is forgotten in PROVED_FOR seconds) the
// music has changed: everything past is forgotten, and another guess taken, HURRIES times as fast.
const PROVES_BY = 4;
const FAILS_AT = 0.4;
const PROVED_FOR = 40;
const HURRIES = 2;

// The clock is set right by what is heard this near a beat, as a share of it.
const HEARD_NEAR = 0.1;
// How far off one beat may be heard, and how far the beat and the pace may stray from one beat to
// the next, in seconds.
const OFF_BY = 0.016;
const STRAYS = 0.004;
const PACE_STRAYS = 0.002;
// How far off the two may be when a guess is first taken, in seconds.
const TAKEN_OFF = 0.02;
const TAKEN_PACE_OFF = 0.006;
// A drop lands on a beat. It is known of only some moments after its kick, which is looked for
// over this many ticks, and the clock is set to it if it was no further off than this.
const DROP_LOOKS = 16;
const DROP_NEAR = 0.3;
// How long after the levels are half way up, when a beat is seen, the middle of its rise is found
// here, in seconds: half of what a rise is taken over, less what the levels go on rising after.
const BEHIND = (RISES_OVER / 2) * TICK - 0.006;

// How fast what is handed out closes on the clock, how many times the pace it may run at the
// most, and the most it may move in one frame, in beats.
const CLOSES = 3;
const FASTEST = 1.8;
const LEAP = 0.25;
const CHASE_STEP = 1 / 240;

// With no pace: how long a step lasts from the moment something is heard, and the least time
// between the starts of two, in seconds.
const STEP = 0.24;
const STEP_APART = 0.4;
// How big a jump in the `hit` signal is something heard.
const HIT_JUMP = 0.3;

// It is silent once `silence` says so, or once the level has been under FAINT for this many
// seconds, as with a line that hums. After RESTED s of it what comes next is most likely another
// song, and what was heard before counts for only this much.
const FAINT = 0.04;
const FAINT_FOR = 3;
const RESTED = 1.5;
const RECALLS = 0.3;
// A frame longer than HITCH does not say when in it anything came, so nothing in it is a rise. The
// clock and the guesses are carried over one longer than GAP in one go, and what was heard before
// it is forgotten in GAP_FORGETS seconds of such a gap.
const HITCH = 0.12;
const GAP = 0.3;
const GAP_FORGETS = 12;

const clamp = (x, a, b) => Math.min(Math.max(x, a), b);
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
// The part of a number after its point, and how far it is from the nearest whole one.
const part = (x) => x - Math.floor(x);
const offWhole = (x) => x - Math.round(x);

// What a rise says for a guess that is so far through its beat, for each range: more than 0 where
// a rise is expected, under 0 where not, and 0 over the whole beat.
const TABLES = EXPECTS.map((expected) => {
  const row = Float64Array.from({ length: PHASES }, (_, i) => {
    let sum = 0;
    for (const at in expected) sum += expected[at] * Math.exp(-((offWhole(i / PHASES - at) / NEAR) ** 2));
    return sum;
  });
  const mean = row.reduce((a, b) => a + b, 0) / PHASES;
  return row.map((v) => v - mean);
});

// The guesses are kept in one row, pace after pace, each with a place for every tick of its beat:
// where each pace starts, and how far through its beat each place is.
const PACES = LONG - SHORT + 1;
const START = new Int32Array(PACES + 1);
for (let i = 0; i < PACES; i++) START[i + 1] = START[i] + SHORT + i;
const GUESSES = START[PACES];
const PHASE_OF = new Uint8Array(GUESSES);
for (let i = 0; i < PACES; i++) {
  for (let x = 0; x < SHORT + i; x++) PHASE_OF[START[i] + x] = Math.round((x / (SHORT + i)) * PHASES) % PHASES;
}
// The longest that is looked back to see whether the sound repeats itself, in ticks.
const RING = LONG * REPEAT_BEATS.at(-1) + 2;

export function createPace() {
  // ---- what is heard -----------------------------------------------------------------------
  // The decibels of the frame before and of this one, and those of the last few ticks.
  let before = new Float64Array(BANDS);
  let now = new Float64Array(BANDS);
  const past = Array.from({ length: RISES_OVER + 1 }, () => new Float64Array(BANDS));
  let pastAt = 0;
  let begun = false;
  const strong = Float64Array.from(STRONG_LEAST);
  // Each range's rise this tick, 0 to 1, by how much it says; and all of them together.
  const heard = new Float64Array(3);
  let all = 0;

  // ---- the guesses -------------------------------------------------------------------------
  const fit = new Float64Array(GUESSES);
  // The mean beat each has kept to on its way here, finer than a tick, in ticks.
  const kept = new Float64Array(GUESSES);
  for (let i = 0; i < PACES; i++) kept.fill(SHORT + i, START[i], START[i + 1]);
  const marks = new Float64Array(PHASES);
  const ends = new Float64Array(PACES);
  const endsKept = new Float64Array(PACES);
  // The rises lately, a ring, less their mean; how alike they are to those so many ticks before;
  // and what that adds to each pace.
  const rises = new Float64Array(RING);
  let ringAt = 0;
  let mean = 0;
  const alike = new Float64Array(RING);
  const repeats = new Float64Array(PACES);
  let untilRepeats = 0;
  // The best guess: how well it fits, where it is in the row, and for how long it has been it.
  let bestFit = 0;
  let best = 0;
  let bestPace = 0;
  let bestPhase = 0;
  let bestFor = 0;
  // How much of what the search goes by has been heard yet, 0 to 1.
  let known = 0;

  // ---- the clock ---------------------------------------------------------------------------
  // Whether it has a guess, the beats it has counted, and how long one is, in seconds.
  let going = false;
  let at = 0;
  let beat = 0.5;
  let fits = 0;
  let better = 0;
  let poor = 0;
  let unsaid = 0;
  let changes = 0;
  let proof = 0;
  let proved = 0;
  let hurry = 1;
  // What is heard about the beat it is at: how much, and how much times how late, in beats.
  let weight = 0;
  let moment = 0;
  let near = false;
  // How far off the beat and the pace may be, squared, and how the two go together.
  let offBeat = 0;
  let offBoth = 0;
  let offPace = 0;

  // ---- what is handed out ------------------------------------------------------------------
  // Time not yet made into ticks, in seconds.
  let left = 0;
  let faint = 0;
  let quiet = 0;
  let sinceStep = STEP_APART;
  let lastHit = 0;
  let lastBeats = null;
  let lastDrop = 0;
  const out = { pos: 0, period: STEP, sure: 0, way: 'rest' };

  // A frame's levels as decibels, both channels together.
  function take(row) {
    [before, now] = [now, before];
    for (let k = 0; k < BANDS; k++) {
      const level = (row[k] + row[BANDS + k]) / 2;
      now[k] = level > 0 ? Math.max(RANGE_DB * (level ** EXPAND - 1), QUIET_DB) : QUIET_DB;
    }
    if (begun) return;
    begun = true;
    before.set(now);
    for (const levels of past) levels.set(now);
  }

  // How much each range has risen by the tick that is `share` of the way through this frame.
  function hear(share, blind) {
    const levels = past[pastAt];
    for (let k = 0; k < BANDS; k++) levels[k] = before[k] + (now[k] - before[k]) * share;
    pastAt = (pastAt + 1) % past.length;
    const then = past[pastAt];
    let low = 0;
    let middle = 0;
    let high = 0;
    let lifted = 0;
    for (let k = 0; k < BANDS; k++) {
      // Only past its neighbours too, so that a note sliding from band to band is not a rise.
      const rise = levels[k] - Math.max(then[k], then[k > 0 ? k - 1 : 0], then[k < BANDS - 1 ? k + 1 : k]);
      if (rise <= 0) continue;
      if (k < LOW_TO) {
        low += rise;
        if (rise > LIFT_DB) lifted++;
      } else if (k < MIDDLE_TO) middle += rise;
      else high += rise;
    }
    heard[0] = (low / LOW_TO) * (0.3 + 0.7 * Math.min(lifted / LOW_TO / TOGETHER, 1));
    heard[1] = middle / (MIDDLE_TO - LOW_TO);
    heard[2] = high / (BANDS - MIDDLE_TO);
    all = 0;
    for (let r = 0; r < 3; r++) {
      if (blind) heard[r] = 0;
      strong[r] = Math.max(heard[r], strong[r] * (1 - TICK / STRONG_FOR), STRONG_LEAST[r]);
      // Squared, because small rises are mostly what a held note does by itself; and shared among
      // the ticks that a sudden rise is seen in.
      heard[r] = ((heard[r] / strong[r]) ** 2 * SAYS[r]) / (RISES_OVER + 1);
      all += heard[r];
    }
  }

  // How well what is heard repeats itself at each pace.
  function compare() {
    const keep = 1 - TICK / REPEATS_OVER;
    mean += (all - mean) * (1 - keep);
    const rise = all - mean;
    ringAt = (ringAt + 1) % RING;
    rises[ringAt] = rise;
    for (let lag = 0; lag <= ringAt; lag++) alike[lag] = alike[lag] * keep + rise * rises[ringAt - lag];
    for (let lag = ringAt + 1; lag < RING; lag++) alike[lag] = alike[lag] * keep + rise * rises[ringAt - lag + RING];
    if (--untilRepeats > 0) return;
    untilRepeats = REPEATS_EVERY;
    for (let i = 0; i < PACES; i++) {
      let sum = 0;
      for (let b = 0; b < REPEAT_BEATS.length; b++) {
        const lag = (SHORT + i) * REPEAT_BEATS[b];
        sum += REPEAT_SAYS[b] * Math.max(alike[lag - 1], alike[lag], alike[lag + 1]);
      }
      repeats[i] = (REPEATS_SAY * sum) / (alike[0] + 1e-6);
    }
  }

  // Every guess a tick on.
  function search() {
    const goesBy = GOES_BY / hurry;
    const keep = 1 - Math.min(all / goesBy, 0.5);
    known += (1 - keep) * (1 - known);
    for (let i = 0; i < PHASES; i++) marks[i] = (heard[0] * TABLES[0][i] + heard[1] * TABLES[1][i] + heard[2] * TABLES[2][i]) / goesBy;
    for (let i = 0; i < PACES; i++) {
      ends[i] = fit[START[i + 1] - 1];
      endsKept[i] = kept[START[i + 1] - 1];
    }
    fit.copyWithin(1, 0);
    kept.copyWithin(1, 0);
    bestFit = -Infinity;
    for (let i = 0; i < PACES; i++) {
      // The end of a beat is the start of the next, at the same pace or one near it.
      let top = -Infinity;
      let whose = i;
      for (let j = Math.max(i - BENDS, 0); j <= Math.min(i + BENDS, PACES - 1); j++) {
        const value = ends[j] - (BEND_COST * 100 * Math.abs(i - j)) / (SHORT + i);
        if (value > top) {
          top = value;
          whose = j;
        }
      }
      const from = START[i];
      fit[from] = top;
      kept[from] = endsKept[whose] + KEEPS_NEW * (SHORT + i - endsKept[whose]);
      let own = from;
      for (let s = from; s < START[i + 1]; s++) {
        fit[s] = fit[s] * keep + marks[PHASE_OF[s]];
        if (fit[s] > fit[own]) own = s;
      }
      if (fit[own] + repeats[i] > bestFit) {
        bestFit = fit[own] + repeats[i];
        best = own;
      }
    }
    // Whether the best is the same one as a tick ago.
    const was = bestPace;
    const due = bestPhase + 1 / (SHORT + was);
    bestPace = 0;
    while (START[bestPace + 1] <= best) bestPace++;
    bestPhase = (best - START[bestPace]) / (SHORT + bestPace);
    const same = Math.abs(bestPace - was) <= BENDS && Math.abs(offWhole(bestPhase - due)) < 2 * SAME;
    bestFor = same ? bestFor + TICK : 0;
  }

  // How well the clock's own guess fits: the best of those that are as good as where it is.
  function fitHere() {
    const phase = part(at);
    const pace = Math.round(beat / TICK) - SHORT;
    let top = -Infinity;
    for (let i = Math.max(pace - BENDS, 0); i <= Math.min(pace + BENDS, PACES - 1); i++) {
      const long = SHORT + i;
      const reach = Math.round(long * SAME);
      const x = Math.round(phase * long) + long;
      for (let d = -reach; d <= reach; d++) top = Math.max(top, fit[START[i] + ((x + d) % long)] + repeats[i]);
    }
    return top;
  }

  // The clock takes the best guess for its own.
  function takeBest() {
    beat = clamp(kept[best], SHORT, LONG) * TICK;
    at += offWhole(bestPhase - at);
    going = true;
    better = 0;
    poor = 0;
    unsaid = 0;
    weight = 0;
    moment = 0;
    fits = bestFit;
    proof = bestFit;
    proved = 0;
    offBeat = TAKEN_OFF ** 2;
    offBoth = 0;
    offPace = TAKEN_PACE_OFF ** 2;
  }

  // Sets the clock right by what was heard about the beat just gone, weighing how far off it may
  // be itself against how far off one beat may be heard.
  function setRight() {
    offBeat += 2 * offBoth + offPace + STRAYS ** 2;
    offBoth += offPace;
    offPace += PACE_STRAYS ** 2;
    if (weight > 0.05) {
      const late = (moment / weight) * beat;
      const spread = offBeat + OFF_BY ** 2 / Math.min(weight, 1);
      const a = offBeat / spread;
      const b = offBoth / spread;
      at -= (a * late) / beat;
      beat = clamp(beat + b * late, SHORT * TICK, LONG * TICK);
      offPace -= b * offBoth;
      offBoth *= 1 - a;
      offBeat *= 1 - a;
    }
    weight = 0;
    moment = 0;
  }

  // The clock a tick on.
  function keepTime(dropping) {
    at += TICK / beat;
    unsaid = all > SAID ? 0 : unsaid + TICK;
    changes *= 1 - TICK / RESTLESS_FOR;
    if (!going) {
      // What fitted once is not taken up again by itself, only with something heard.
      if (unsaid < TAKEN_FOR && (bestFit > TAKEN_AT || (changes < RESTLESS_AT / 2 && bestFor > TAKEN_FOR && bestFit > TAKEN_LOW[0] + (TAKEN_LOW[1] - TAKEN_LOW[0]) * known ** 2))) takeBest();
      return;
    }
    const i = Math.round(part(at) * PHASES) % PHASES;
    proof += (heard[0] * TABLES[0][i] + heard[1] * TABLES[1][i] + heard[2] * TABLES[2][i] - proof * all) / PROVES_BY;
    proved = Math.max(proof, proved * (1 - TICK / PROVED_FOR));
    hurry = proof < FAILS_AT * proved ? HURRIES : 1;

    const off = offWhole(at);
    if (Math.abs(off) < HEARD_NEAR) {
      weight += all;
      moment += all * off;
      near = true;
    } else if (near) {
      near = false;
      setRight();
    }
    fits = fitHere();
    const by = bestFit - fits - BETTER;
    better = Math.max(better + by * TICK * hurry, 0);
    poor = fits < LEFT_AT ? poor + TICK : 0;
    if (better > BETTER_FOR || (dropping && by > 0)) {
      changes += Math.abs((kept[best] * TICK) / beat - 1) > OTHER_PACE ? 1 : SHIFTED;
      takeBest();
    }
    if (poor > LEFT_FOR || unsaid > UNSAID_FOR || (changes > RESTLESS_AT && fits < TAKEN_AT)) {
      going = false;
      hurry = 1;
    }
  }

  // Sets the clock to the kick that a drop came in on, if that was near one of its beats.
  function landDrop() {
    let ago = 0;
    for (let i = 1; i < DROP_LOOKS; i++) if (rises[(ringAt - i + RING) % RING] > rises[(ringAt - ago + RING) % RING]) ago = i;
    const off = offWhole(at - (ago * TICK) / beat);
    if (Math.abs(off) < DROP_NEAR) at -= off;
  }

  // Carries everything over `ticks` in which nothing was heard, in one go.
  function skip(ticks) {
    const keep = Math.exp((-ticks * TICK) / GAP_FORGETS);
    for (let i = 0; i < PACES; i++) {
      const long = SHORT + i;
      for (const row of [fit, kept]) {
        const turned = row.slice(START[i], START[i + 1]);
        for (let x = 0; x < long; x++) row[START[i] + ((x + ticks) % long)] = turned[x];
      }
    }
    recall(keep);
    for (let i = 0; i < Math.min(ticks, RING); i++) {
      ringAt = (ringAt + 1) % RING;
      rises[ringAt] = 0;
    }
    const beats = (ticks * TICK) / beat;
    at += beats;
    offBeat += 2 * beats * offBoth + beats ** 2 * offPace;
    offBoth += beats * offPace;
    weight = 0;
    moment = 0;
  }

  // What was heard so far counts for only this share of itself.
  function recall(share) {
    for (let s = 0; s < GUESSES; s++) fit[s] *= share;
    known *= share;
    bestFor = 0;
  }

  // Everything a frame on, a tick at a time.
  function listen(time, dropping) {
    left += time;
    let ticks = Math.floor(left / TICK + 1e-9);
    left -= ticks * TICK;
    if (time > GAP) {
      skip(ticks - 1);
      ticks = 1;
    }
    for (let i = ticks - 1; i >= 0; i--) {
      hear(clamp(1 - (left + i * TICK) / Math.max(time, 1e-6), 0, 1), time > HITCH || quiet > 0);
      if (quiet === 0) compare();
      search();
      keepTime(dropping);
    }
  }

  // Follows a beat that is `phase` of the way through and lasts `period` seconds.
  function follow(time, phase, period) {
    const from = out.pos;
    const steps = Math.ceil(time / CHASE_STEP);
    for (let i = steps - 1; i >= 0; i--) {
      const behind = offWhole(phase - (i * time) / steps / period - out.pos);
      out.pos += (time / steps / period) * clamp(1 + CLOSES * behind, 0, FASTEST);
      if (out.pos > from + LEAP) {
        out.pos = from + LEAP;
        break;
      }
    }
    out.period = period;
    out.way = 'beat';
  }

  // Goes on to the next whole beat and stops there, or starts for the one after.
  function stepOn(time, start) {
    const next = Math.ceil(out.pos - 1e-6);
    const moving = next > out.pos + 1e-6;
    if (moving || start) out.pos = Math.min(out.pos + Math.min(time / STEP, LEAP), moving ? next : next + 1);
    if (start && !moving) sinceStep = 0;
    out.period = STEP;
  }

  // Once a frame. `dt` is the seconds since the last call: the true ones after a stall, or the
  // clock comes back out of step. `row` is the live row's levels as the analyser gives them, the
  // left channel's bands and then the right's (the ridge's `raw`). `signals` holds the plain
  // numbers of signals.js: `beats`, `hit`, `level`, `silence` and `drop` are used. `cadence` is a
  // tapped tempo, `{ period, next }` in seconds, or null; it always wins.
  //
  // Returns the same object each time:
  //   pos     the beats counted, whole on a beat as it is seen. It never goes back.
  //   period  the seconds from one whole number to the next, so `(1 - pos % 1) * period` is how
  //           long there is until the next landing.
  //   sure    0 to 1, how well the pace fits what is heard; 1 for a tapped one.
  //   way     'beat' while it keeps to a pace and the next beat is foretold. 'onset' while there is
  //           none: pos stands on a whole number until something is heard and then goes to the next
  //           in `period` seconds, which are few, so a step has to begin at once. 'rest' in silence.
  function step(dt, { row, signals, cadence = null }) {
    const time = Math.max(dt, 0) || 0;
    take(row);
    faint = signals.level < FAINT ? faint + time : 0;
    const silent = signals.silence > 0.5 || faint > FAINT_FOR;
    if (!silent && quiet > RESTED) {
      recall(RECALLS);
      alike.fill(0);
      strong.set(STRONG_LEAST);
    }
    quiet = silent ? quiet + Math.max(time, 1e-6) : 0;
    const dropping = signals.drop > 0.99 && lastDrop <= 0.99;
    lastDrop = signals.drop;
    listen(time, dropping);
    if (dropping && going) landDrop();

    const struck = (lastBeats !== null && signals.beats !== lastBeats) || signals.hit > lastHit + HIT_JUMP;
    lastBeats = signals.beats;
    lastHit = signals.hit;
    sinceStep = Math.min(sinceStep + time, STEP_APART);
    if (cadence) follow(time, 1 - cadence.next / cadence.period, cadence.period);
    else if (going && !silent) follow(time, at + (left + BEHIND) / beat, beat);
    else {
      stepOn(time, struck && !silent && sinceStep >= STEP_APART);
      out.way = silent ? 'rest' : 'onset';
    }
    out.sure = cadence ? 1 : going && !silent ? smooth(LEFT_AT, 0.55, fits) : 0;
    return out;
  }

  return { step };
}
