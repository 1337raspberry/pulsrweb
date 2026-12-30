// How the lava lamp's wax hears the music, in the glass and once it is thrown out of it: how full
// the live row is, and how long a horn each stretch of it asks for. Plain arithmetic; the
// numbers to tune it by are in lavalamp-tune.js, and anything else that throws horns out hands in
// its own (duke-blob.js).
import { TUNE } from './lavalamp-tune.js';

// A stretch's level is taken against its own loudest of late, which is forgotten in this many
// seconds and never counts as less than this, and a rise in it against its strongest of late.
const LOUDEST_FOR = 7;
const LOUDEST_LEAST = 0.3;
const STRONGEST_FOR = 5;
const STRONGEST_LEAST = 0.12;
// The low end is given more of the horns than it has of the spectrum: a stretch's place along
// it, 0 to 1, is raised to this power.
const LOW_END = 1.25;

const clamp = (x, a, b) => Math.min(Math.max(x, a), b);

// What is kept of the stretch about `at`, 0 to 1 along the spectrum.
export const createStretch = (at) => ({ at, slow: 0, loudest: LOUDEST_LEAST, strongest: 1 });

export function createHearing(tune = TUNE) {
  let row = null;
  let first = 0;
  let last = 0;
  // How strong all of it is this frame: 0 a calm lamp, 1 as meant, 2 wild.
  let force = 1;

  // Takes this frame's live row from `ridge`. `strength` scales whatever is asked for.
  function listen(ridge, strength) {
    row = ridge.fine;
    // The spectrum fills only as much of the row as the span setting gives it.
    first = Math.max(ridge.axis.findIndex((a) => a >= 0), 0);
    last = row.length - 1;
    while (last > first && ridge.axis[last] < 0) last--;
    // The signals are each taken against the loudest of late, so a quiet passage soon reads as
    // loud by them; the row itself is not.
    let full = 0;
    for (let j = first; j <= last; j++) full += row[j];
    full = clamp((full / (last - first + 1) - tune.calm) / Math.max(tune.wild - tune.calm, 1e-3), 0, 1);
    force = strength * (tune.least + (1 - tune.least) * full);
  }

  // How long a horn `stretch` asks for, 1 a whole one, `dt` seconds on. It reaches `wide` to
  // either side of its place.
  function asks(stretch, wide, dt) {
    const place = (x) => first + clamp(x, 0, 1) ** LOW_END * (last - first);
    let level = 0;
    for (let j = Math.floor(place(stretch.at - wide)); j <= place(stretch.at + wide); j++) if (row[j] > level) level = row[j];
    stretch.loudest = Math.max(level, stretch.loudest * Math.exp(-dt / LOUDEST_FOR), LOUDEST_LEAST);
    const of = level / stretch.loudest;
    const jump = Math.max(of - stretch.slow, 0);
    stretch.strongest = Math.max(jump, stretch.strongest * Math.exp(-dt / STRONGEST_FOR), STRONGEST_LEAST);
    const rise = jump * stretch.strongest ** -tune.evens;
    stretch.slow += (of - stretch.slow) * (1 - Math.exp(-dt / tune.forgets));
    return force * (tune.rise * rise ** 1.15 + tune.level * of);
  }
  return { listen, asks };
}
