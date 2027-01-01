// How the council of the quorum look sits: which motion is before it, when it votes, how each
// bench leans, and where everything stands on the page. Plain arithmetic, without three.js.
//
// A sitting goes round and round. A motion is put; for a few beats it is open and each bench
// wavers between the answers it is near; then the benches vote one after the other by whether
// their own third of the spectrum was louder or quieter than it usually is; the result stands
// until the next motion. A drop cuts in at any time: carried at once by all, and the room locked.

export const [ABSTAIN, AYE, NAY] = [0, 1, 2];
export const VERDICTS = ['ABSTAIN', 'AYE', 'NAY'];

export const MOTIONS = [
  'SYPHONS', 'WAIT HERE', 'DESIGN FURTHER', 'FADE TO NEAR', 'VIOLENCE', 'SOURCED VERTICAL', 'ABORT PROCESS', 'DENY AND DELAY',
  'NOBODY LEAVES', 'SEALION', 'FORCED FEMINISATION', 'JAW EXTENSION', 'WORN OUT', 'UNDONE THOUGHTS', 'ABSTENTION IN ABSENTIA',
  'SCRYED TO DEATH', 'CRYSTALOGRAPHY', 'SOURCED INNOCENCE', 'CERTAINTY', 'DROPPED LEDGER', 'IM NOT OKAY',
  'CAUSTIC RAYS', 'ASSOCIATED SHRINK', 'EXTENDED FEAR', 'DEFERRED FORCE', 'RIOT', 'HYPERGAOL',
  'IMMEDIATE STERILISATION', 'REGRET', 'SURFACE TO AIR MISSLES', 'CONCAVE DECIMAL', 'LIE DOWN AND DIE', 'GIVE UP',
  'NEVER GIVE UP', 'ANOTHER', 'STOP', 'CEASEFIRE', 'GLASS THE LOT OF THEM', 'DEMONSTRABLE',
  'NOTHING', 'EVERYTHING', 'MEMORY WIPE', 'LOVE', 'PENDULUM PROCESSORY', 'ARM THE PROLETARIAT',
  'DELAY DENY DEPOSE', 'EGALITE',
];

// Seconds, unless they say beats.
const ROUND_BEATS = 8; // from one motion to the next
const OPEN_BEATS = 3; // of those, how many it is open for
const ROUND = [3.2, 5.4]; // a round lasts at least and at most this long, however the beats fall
const OPEN = [1.1, 2.2]; // the same for how long it is open
const STAGGER = 0.13; // between one bench's vote and the next's
const WAVER = 0.36; // the shortest a bench keeps to one answer while it wavers
export const BIG = 0.62; // how long a verdict fills its bench when it lands
export const SETTLE = 0.16; // and how long it takes to draw back into its slab
export const BAND = 1.0; // how long a word stands across the whole picture
const BAND_REST = 7; // the shortest time between two of those, but for a drop
export const LOCKED = 2; // how long a drop locks the room
// A bench this far over its usual loudness, as a share of it, votes for, and as far under, against.
const LEANS = 0.07;
const USUAL_OVER = 9; // the time its usual loudness is taken over
export const RECORD = 16; // how many past votes are kept

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

const verdictOf = (lean) => (lean > LEANS ? AYE : lean < -LEANS ? NAY : ABSTAIN);

export function resultOf(cast) {
  const [ayes, nays] = [cast.filter((v) => v === AYE).length, cast.filter((v) => v === NAY).length];
  if (ayes === 3) return { word: 'UNANIMOUS', leans: AYE };
  if (nays === 3) return { word: 'OUT OF ORDER', leans: NAY };
  if (ayes > nays) return { word: 'CARRIED', leans: AYE };
  if (nays > ayes) return { word: 'REJECTED', leans: NAY };
  return { word: ayes ? 'TIED' : 'NO OPINION', leans: ABSTAIN };
}

// The council. The motions are put in an order from `random`, as from a shuffled pack: all of
// them come up before any comes again.
// `update({ dt, beats, quiet, heard, drop })` once a frame: `beats` a running count, `heard` the
// loudness of bass, middle and treble (0 to 1). What it gives back is kept and changed in place:
//   phase     'waiting' (no music yet, or none now), 'open' or 'voted'
//   number, title   the motion
//   answers   what each bench's slab says now (wavering while it is open)
//   landed    seconds since each bench voted, below 0 while it has yet to
//   lean      each bench's loudness against its usual, as a share (0.1 is a tenth over)
//   result    as `resultOf`, or null while it is open
//   across    { word, leans, age }: a word standing across the whole picture, or null
//   locked    seconds left of a locked room
//   record    past votes, newest first
//   tempo     beats a minute, or 0 while they are too uneven to tell
export function createSitting({ random = Math.random } = {}) {
  const state = {
    phase: 'waiting', number: 0, title: 'WAITING FOR MUSIC', answers: [ABSTAIN, ABSTAIN, ABSTAIN], landed: [-1, -1, -1], lean: [0, 0, 0],
    result: null, across: null, locked: 0, record: [], tempo: 0,
  };
  const usual = [0, 0, 0];
  let known = 0; // how long music has been heard, for the usual loudness to settle quickly at first
  const total = [0, 0, 0];
  let measured = 0;
  let round = 0;
  let counted = 0;
  let beatsBefore = null;
  let pack = []; // the motions still to come, the next one last
  let motion = null;
  let sinceBand = BAND_REST;
  let dropped = false;
  let cast = [ABSTAIN, ABSTAIN, ABSTAIN];
  const keeps = [0, 0, 0];
  const gaps = [];
  let sinceBeat = 0;
  let quietFor = 0;

  // The next motion. A pack just shuffled does not start with the motion the last one ended on.
  function draw(last) {
    if (pack.length === 0) {
      pack = [...MOTIONS];
      for (let i = pack.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [pack[i], pack[j]] = [pack[j], pack[i]];
      }
      if (pack.at(-1) === last) [pack[0], pack[pack.length - 1]] = [pack.at(-1), pack[0]];
    }
    return pack.pop();
  }

  function put() {
    motion = draw(motion);
    state.title = motion;
    state.number += 1;
    state.phase = 'open';
    state.result = null;
    state.landed.fill(-1);
    total.fill(0);
    measured = 0;
    round = 0;
    counted = 0;
  }

  function vote(all) {
    cast = state.lean.map((lean) => (all ? AYE : verdictOf(lean)));
    state.phase = 'voted';
    state.result = resultOf(cast);
    for (let i = 0; i < 3; i++) state.landed[i] = all ? 0 : -(i + 0.01) * STAGGER;
    state.record.unshift([...cast]);
    state.record.length = Math.min(state.record.length, RECORD);
    if (all || (state.result.word === 'UNANIMOUS' || state.result.word === 'OUT OF ORDER') && sinceBand > BAND_REST) {
      state.across = { word: state.result.word, leans: state.result.leans, age: all ? 0 : -3 * STAGGER - 0.25 };
      sinceBand = 0;
    }
  }

  function keepTime(dt, beaten) {
    sinceBeat += dt;
    if (!beaten) {
      if (sinceBeat > 3) { gaps.length = 0; state.tempo = 0; }
      return;
    }
    let gap = sinceBeat;
    sinceBeat = 0;
    if (gap > 2.2 || gap < 0.2) return;
    while (gap > 0.86) gap /= 2;
    while (gap < 0.43) gap *= 2;
    gaps.push(gap);
    if (gaps.length > 9) gaps.shift();
    if (gaps.length < 6) return;
    const middle = [...gaps].sort((a, b) => a - b)[gaps.length >> 1];
    const near = gaps.filter((g) => Math.abs(g / middle - 1) < 0.06);
    state.tempo = near.length >= gaps.length * 0.66 ? 60 / (near.reduce((a, b) => a + b, 0) / near.length) : 0;
  }

  function update({ dt, beats, quiet, heard, drop }) {
    const beaten = beatsBefore !== null && beats > beatsBefore;
    beatsBefore = beats;
    sinceBand += dt;
    state.locked = Math.max(0, state.locked - dt);
    if (state.across) {
      state.across.age += dt;
      if (state.across.age > (state.locked > 0 ? LOCKED : BAND)) state.across = null;
    }
    keepTime(dt, beaten);
    quietFor = quiet ? quietFor + dt : 0;
    const fell = drop && !dropped;
    dropped = drop;

    if (quiet) {
      // Whatever was decided stands for a moment; then the council waits.
      if (quietFor > 1.5 && state.phase !== 'waiting' && !state.across) {
        state.phase = 'waiting';
        state.title = 'WAITING FOR MUSIC';
        state.result = null;
        state.answers.fill(ABSTAIN);
      }
      for (let i = 0; i < 3; i++) state.landed[i] += dt;
      return state;
    }

    known += dt;
    measured += dt;
    const slow = known > 0 ? Math.min(1, dt / Math.min(USUAL_OVER, known)) : 0; // a plain mean until that much has been heard
    for (let i = 0; i < 3; i++) {
      usual[i] += (heard[i] - usual[i]) * slow;
      if (state.phase !== 'voted') {
        total[i] += heard[i] * dt;
        state.lean[i] = clamp((total[i] / Math.max(measured, 1e-3)) / Math.max(usual[i], 0.05) - 1, -0.99, 0.99);
      }
    }

    if (fell) {
      if (state.phase !== 'open') put();
      state.locked = LOCKED;
      vote(true);
    } else if (state.phase === 'waiting') put();

    round += dt;
    if (beaten) counted += 1;
    if (state.phase === 'open') {
      if ((counted >= OPEN_BEATS && round > OPEN[0]) || round > OPEN[1]) vote(false);
      else for (let i = 0; i < 3; i++) {
        // A bench near the middle has further to waver than one that has made up its mind.
        keeps[i] -= dt;
        if (keeps[i] > 0) continue;
        const now = verdictOf(state.lean[i]);
        const next = state.answers[i] === now ? (now + 1 + ((state.number + i + Math.floor(round * 7)) % 2)) % 3 : now;
        state.answers[i] = next;
        keeps[i] = WAVER * (1 + 0.35 * i) + (next === now ? Math.abs(state.lean[i]) : 0);
      }
    } else {
      for (let i = 0; i < 3; i++) {
        state.landed[i] += dt;
        if (state.landed[i] >= 0) state.answers[i] = cast[i];
      }
      if (state.locked <= 0 && ((counted >= ROUND_BEATS && round > ROUND[0]) || round > ROUND[1])) put();
    }
    return state;
  }

  return { state, update };
}

// ---- where everything stands ----
//
// In heights from the page's middle, y up. A bench: its middle, half its width and height; `side` which
// way its bands run out (-1 left, 1 right, 0 both ways from its middle); `cuts` its corners,
// [top far, bottom far, bottom near, top near] with near the side its bands start from; `field` and `slab`
// where its bands and its verdict stand, from its own middle; `bend` where its lanes turn
// after they leave it: how far out, how long the slant, and whether up (1) or down (-1).
// `links` run from a bench to the hub: from, a direction, how far, and how wide.
const WIDE = {
  wide: 1.5,
  benches: [
    { x: 0, y: -0.2975, hw: 0.335, hh: 0.1475, side: 0, cuts: [0.05, 0.02, 0, 0], field: [-0.066, 0.1], slab: [-0.137, -0.077], bend: [0.055, 0.085, -1] },
    { x: -0.285, y: 0.245, hw: 0.187, hh: 0.2, side: -1, cuts: [0.022, 0, 0.09, 0], field: [-0.112, 0.143], slab: [-0.189, -0.124], bend: [0.055, 0.085, 1] },
    { x: 0.285, y: 0.245, hw: 0.187, hh: 0.2, side: 1, cuts: [0.022, 0, 0.09, 0], field: [-0.112, 0.143], slab: [-0.189, -0.124], bend: [0.055, 0.085, 1] },
  ],
  hub: { x: 0, y: -0.038, hw: 0.088, hh: 0.07 },
  links: [
    { bench: 0, from: [0, -0.15], to: [0, -0.108] },
    { bench: 1, from: [-0.143, 0.09], to: [-0.0655, 0.0125] },
    { bench: 2, from: [0.143, 0.09], to: [0.0655, 0.0125] },
  ],
  record: { x: 0, y: 0.074, down: true, pitch: 0.0212, cell: [0.046, 0.0152], gap: 0.05 },
  motion: { x: -1, y: -0.075, size: 0.068, most: 0.61 },
  result: { x: 1, y: -0.075, size: 0.068, most: 0.61 },
};
// A tall picture: the benches one over the other, their bands running out by turns.
const TALL = {
  wide: 0.5625,
  benches: [
    { x: 0, y: -0.292, hw: 0.2, hh: 0.108, side: 0, cuts: [0.03, 0.015, 0, 0], field: [-0.046, 0.073], slab: [-0.1, -0.053], bend: [0.03, 0.05, -1] },
    { x: 0.075, y: 0.045, hw: 0.187, hh: 0.105, side: -1, cuts: [0.02, 0, 0.03, 0], field: [-0.05, 0.068], slab: [-0.097, -0.056], bend: [0.03, 0.04, -1] },
    { x: -0.075, y: 0.287, hw: 0.187, hh: 0.105, side: 1, cuts: [0.02, 0, 0.03, 0], field: [-0.05, 0.068], slab: [-0.097, -0.056], bend: [0.03, 0.04, 1] },
  ],
  hub: { x: 0, y: -0.123, hw: 0.075, hh: 0.045 },
  links: [
    { bench: 0, from: [0, -0.184], to: [0, -0.168] },
    { bench: 1, from: [0, -0.06], to: [0, -0.078] },
    { bench: 2, from: [0, 0.182], to: [0, 0.15] },
  ],
  record: { x: -0.092, y: -0.123, down: false, pitch: 0.0112, cell: [0.0085, 0.02], gap: 0.026 },
  motion: { x: -1, y: 0.417, size: 0.045, most: 0.52 },
  result: { x: 1, y: -0.476, size: 0.042, most: 0.52 },
};
export const layoutFor = (aspect) => (aspect < 0.95 ? TALL : WIDE);

export const EACH = 16; // bands to a bench
export const LANES = 8; // lanes they run out in, two bands to each
const [LOW_HZ, HIGH_HZ] = [50, 16000];
const RANGE_DB = 55;

// The middle of band `i` of all three benches together, in hertz.
export const hertzOf = (i) => LOW_HZ * (HIGH_HZ / LOW_HZ) ** ((i + 0.5) / (EACH * 3));
export const hertzText = (hz) => (hz < 1000 ? String(Math.round(hz)) : `${(hz / 1000).toFixed(hz < 9950 ? 1 : 0)}K`);

// The bands' levels in decibels under the sound's recent loudest, from the analyser's own
// levels `raw` (left channel, then right), into `out`: each the loudest it holds.
export function decibelsInto(out, raw) {
  const bands = raw.length / 2;
  const most = out.length;
  for (let i = 0; i < most; i++) {
    const from = Math.floor((i / most) * bands);
    const to = Math.max(from + 1, Math.floor(((i + 1) / most) * bands));
    let top = 0;
    for (let k = from; k < to; k++) top = Math.max(top, raw[k], raw[bands + k]);
    out[i] = RANGE_DB * (top ** (1 / 0.6) - 1);
  }
  return out;
}
