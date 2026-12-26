// The sound a wallpaper is given, made into levels like those of pulsr's own analyser. A
// wallpaper cannot hear the computer itself: the program showing it hands over a finished
// spectrum about 30 times a second, 64 bands for the left ear and then 64 for the right,
// from 0 for silence to about 1.
//
// What the values mean depends on the program. On a Mac each is a level in decibels squeezed
// into 0 to 1. On Windows each is a plain loudness, twice as much for a sound twice as
// strong, with the treble raised, and it goes up and down with the computer's volume. Either
// can be turned into decibels and put through the same mapping as pulsr's own levels, and
// each has a tuning of its own.

import { BANDS, CHANNELS, FREQ_HIGH_HZ, FREQ_LOW_HZ } from '../../public/audio/filter-bank.js';
import { LevelMapper } from '../../public/audio/level-mapper.js';
import { STALE_SEC } from '../audio/frame-ring.js';

export { BANDS, CHANNELS };
export const WIDTH = BANDS * CHANNELS;
// How many spectra arrive a second.
export const SOUND_RATE = 30;

// On a Mac the given bands are sums over the steps of a spectrum STEP_HZ apart: one step each for
// the first EVEN of them, and then more by an even ratio, up to step TOP.
const STEP_HZ = 48000 / 2048;
const EVEN = 16;
const TOP = 640;
// On Windows the given bands lie at these, by number and in Hz, and evenly between: found by
// playing it a rising tone. The first thirty are a step apart.
const PLAIN_AT = [
  [0, STEP_HZ], [29, 30 * STEP_HZ], [32, 1010], [36, 1620], [40, 2410], [44, 3450], [48, 4900], [52, 6500], [56, 8900], [60, 11700], [63, 14600],
];
// What silence is in decibels, under anything the mapping can see.
const SILENT_DB = -100;
// For plain loudness, all in decibels: under the first of these a value is silence. The
// loudest level of late is brought to LOUD, so that the computer's volume does not matter,
// as if it were never under FAINT; it is forgotten by FORGETS a second, slowly enough that
// what comes between two beats stays quiet. Where the sound has been more than DROPPED below
// it for DROPPED_SEC, the volume has been turned down, and it is forgotten by CATCHES a
// second. A spectrum further than UNDER below it is a silence.
const NOTHING_DB = -105;
const LOUD_DB = -12;
const FAINT_DB = -85;
const FORGETS_DB = 0.5;
const DROPPED_DB = 9;
const DROPPED_SEC = 1.5;
const CATCHES_DB = 12;
const UNDER_DB = 65;
// The most a given value is taken for: some come a little above 1.
const MOST = 1.5;

// How many of pulsr's lowest bands are given more bass.
const BASS_BANDS = 4;

// How the levels given on a Mac are fitted to pulsr's own, tuned by running the same music and test
// sounds through both and comparing the ridges they draw.
export const TUNING = {
  // The decibels from 0 to 1 in a given value.
  range: 48,
  // Added to every level, in decibels.
  lift: 0,
  // How far a level is corrected for the given band being wider or narrower than pulsr's
  // own: 0 not at all, as is right for a pure tone, 1 in full, as is right for noise.
  width: 0.9,
  // Added to the lowest band, in decibels, and less to each of the next few: the given
  // spectrum has too little under 60 Hz to read them from.
  bass: 3,
  // How far each band is slowed as pulsr's own filter for it is, a low note's being slow to
  // sound and to die away: 0 not at all, 1 by that filter's own time.
  ring: 0.8,
  // What every band is slowed by beside that, in seconds.
  ease: 0.01,
  // How far behind the newest spectrum the picture reads a level that is falling, in
  // seconds, so that it glides from one to the next. One that has risen is shown at once.
  behind: 0.02,
};

// The same for the levels given on Windows, from a recording of what the same sounds come
// to there.
export const TUNING_PLAIN = {
  plain: true,
  // How much the program raises each part of the spectrum, in Hz and decibels, which is taken
  // off again.
  raised: [[50, 1.9], [200, 2.6], [500, 5.6], [1000, 6.7], [2000, 14.5], [4000, 16], [8000, 17], [15000, 19.7]],
  lift: -6.75,
  width: 0.7,
  bass: 0.75,
  ring: 0.99,
  ease: 0.006,
  behind: 0.0125,
};

// The tuning for the program a page is shown by, going by its browser's `agent` string.
export const tuningFor = (agent) => (/Windows/.test(agent) ? TUNING_PLAIN : TUNING);

// The first step of each given band, and one past the last band's.
export const EDGES = (() => {
  const edges = [1];
  const ratio = (TOP / (EVEN + 1)) ** (1 / (BANDS - EVEN));
  for (let i = 0; i < BANDS; i++) {
    const upper = i < EVEN ? i + 2 : Math.round(TOP * ratio ** (i - (BANDS - 1)));
    edges.push(Math.max(upper, edges[i] + 1));
  }
  return edges;
})();

// The middle of the given band `i`, in Hz.
export const givenHz = (i) => ((EDGES[i] + EDGES[i + 1] - 1) / 2) * STEP_HZ;

// What lies at `x` on the line through `points`, each `[x, y]`, level past either end.
function along(points, x) {
  if (x <= points[0][0]) return points[0][1];
  for (let n = 1; n < points.length; n++) {
    const [[a, from], [b, to]] = [points[n - 1], points[n]];
    if (x <= b) return from + ((to - from) * (x - a)) / (b - a);
  }
  return points.at(-1)[1];
}

// The middle of the given band `i` in Hz, and how wide it is, for plain loudness.
export const plainHz = (i) => along(PLAIN_AT, i);
const plainWide = (i) => plainHz(Math.min(i + 1, BANDS - 1)) - plainHz(Math.min(i, BANDS - 2));

// Octaves from one of pulsr's bands to the next, which is also how wide each is.
const BAND_OCTAVES = Math.log2(FREQ_HIGH_HZ / FREQ_LOW_HZ) / (BANDS - 1);

// For each of pulsr's bands: the given band below its middle, how far on to the next that
// is, and the decibels to add to a level read there.
// `pace` is how much of the way to a new level the band goes in one spectrum's time.
function placesFor({ lift, width, bass, ring, ease, plain, raised }) {
  const middle = plain ? plainHz : givenHz;
  const wide = plain ? plainWide : (at) => (EDGES[at + 1] - EDGES[at]) * STEP_HZ;
  const over = raised?.map(([hz, db]) => [Math.log2(hz), db]);
  return Array.from({ length: BANDS }, (_, k) => {
    const hz = FREQ_LOW_HZ * 2 ** (k * BAND_OCTAVES);
    let i = 0;
    while (i < BANDS - 2 && middle(i + 1) < hz) i += 1;
    const mix = Math.min(Math.max((hz - middle(i)) / (middle(i + 1) - middle(i)), 0), 1);
    const own = hz * (2 ** (BAND_OCTAVES / 2) - 2 ** (-BAND_OCTAVES / 2));
    const given = wide(i) + (wide(i + 1) - wide(i)) * mix;
    const low = bass * Math.max(1 - k / BASS_BANDS, 0);
    const slow = ring / (2 * Math.PI * own) + ease;
    return {
      i, mix,
      add: lift + low - (over ? along(over, Math.log2(hz)) : 0) + width * 10 * Math.log10(own / given),
      pace: slow > 0 ? 1 - Math.exp(-1 / (SOUND_RATE * slow)) : 1,
    };
  });
}

// Gives back `take(given, out)`, which fills `out` with pulsr's levels (0 to 1, left bands
// and then right) for one given spectrum, and says whether there was any sound in it.
export function createSound(tuning = TUNING) {
  const { range, plain } = tuning;
  const places = placesFor(tuning);
  const mapper = new LevelMapper(SOUND_RATE, BANDS);
  const heard = new Float64Array(BANDS);
  const db = new Float64Array(WIDTH);
  // The power each band has eased to.
  const power = new Float64Array(WIDTH);

  // For plain loudness: the loudest level of late, in decibels, once there has been any.
  let loudest = null;
  // How many spectra in a row have been far below it.
  let low = 0;

  // One given value in decibels. One that is not a number counts as silence.
  const squeezed = (value) => (value > 0 ? (Math.min(value, MOST) - 1) * range : SILENT_DB);
  const loudness = (value) => (value > 0 && value < Infinity ? 20 * Math.log10(value) : -Infinity);

  // How much is to be added to the plain loudness in `given`, in decibels, or null where it
  // is a silence.
  function gainFor(given) {
    let most = -Infinity;
    for (let n = 0; n < WIDTH; n++) most = Math.max(most, loudness(given[n]));
    if (most < NOTHING_DB || (loudest !== null && most < loudest - UNDER_DB)) return null;
    low = loudest !== null && most < loudest - DROPPED_DB ? low + 1 : 0;
    const forgets = low > DROPPED_SEC * SOUND_RATE ? CATCHES_DB : FORGETS_DB;
    loudest = Math.max(most, loudest === null ? FAINT_DB : loudest - forgets / SOUND_RATE, FAINT_DB);
    return LOUD_DB - loudest;
  }

  return function take(given, out) {
    let sound = false;
    const gain = plain ? gainFor(given) : 0;
    for (let channel = 0; channel < CHANNELS; channel++) {
      const from = channel * BANDS;
      for (let i = 0; i < BANDS; i++) {
        if (plain) heard[i] = gain === null ? SILENT_DB : Math.max(loudness(given[from + i]) + gain, SILENT_DB);
        else heard[i] = squeezed(given[from + i]);
        if (heard[i] > SILENT_DB) sound = true;
      }
      for (let k = 0; k < BANDS; k++) {
        const { i, mix, add, pace } = places[k];
        const level = heard[i] + (heard[i + 1] - heard[i]) * mix;
        const own = level <= SILENT_DB ? 0 : 10 ** ((level + add) / 10);
        power[from + k] += (own - power[from + k]) * pace;
        db[from + k] = Math.max(10 * Math.log10(power[from + k]), SILENT_DB);
      }
    }
    mapper.map(db, out);
    return sound;
  };
}

// Takes the given spectra into `ring` and is read as the ring is. `hear(given, at)` takes one
// that came at `at`, in seconds, and says whether there was any sound in it.
export function createFeed(ring, tuning = TUNING) {
  const take = createSound(tuning);
  const newest = new Float32Array(WIDTH);
  let came = -Infinity;
  ring.hold = tuning.behind;

  function hear(given, at) {
    const sound = take(given, newest);
    ring.push(at, newest, 0, at);
    came = at;
    return sound;
  }

  function read(t, out) {
    if (!ring.read(t, out)) return false;
    if (t >= came && t - came <= STALE_SEC) {
      for (let n = 0; n < WIDTH; n++) out[n] = Math.max(out[n], newest[n]);
    }
    return true;
  }

  return { hear, read };
}

// A source that reads the sound from `source` while there is any, and pulsr's made-up signal
// `demo` once it has been quiet for `after` seconds, passing from one to the other over
// `over` seconds. `heard(seconds)` tells it of sound; it is read as the ring is. With
// `setStill(true)` a silence is left silent; `quietFrom` is then when it last gave either.
export function createIdling({ source, demo, width = WIDTH, after = 4, over = 1.5 }) {
  const made = new Float32Array(width);
  let last = -Infinity;
  // The time it has moved on to, and how much of the made-up signal there is then, 0 to 1.
  let now = null;
  let share = 1;
  let still = false;
  let quietFrom = -Infinity;

  function moveOn(t) {
    if (now === null && still) share = 0;
    const step = now === null ? 0 : Math.max(t - now, 0) / over;
    now = now === null ? t : Math.max(now, t);
    share = !still && t - last > after ? Math.min(share + step, 1) : Math.max(share - step, 0);
    if (share > 0) quietFrom = now;
  }

  function read(t, out) {
    moveOn(t);
    if (!source.read(t, out)) out.fill(0);
    if (share > 0) {
      demo.read(t, made);
      for (let n = 0; n < width; n++) out[n] += (made[n] - out[n]) * share;
    }
    return true;
  }

  return {
    read,
    heard: (seconds) => { last = seconds; },
    setStill: (given) => { still = given; },
    get quietFrom() { return Math.max(quietFrom, last); },
    get share() { return share; },
  };
}

// How fast a look's time goes, 1 as ever and 0 stopped, `quiet` seconds into a silence it is
// to be still in: as ever for the `settles` seconds its ridge takes to run flat, and then
// slowing to a stop over `slows`, so that a sky that drifts is not caught mid-move.
export const paceAt = (quiet, settles, slows = 2) => Math.min(Math.max(1 - (quiet - settles) / slows, 0), 1);
