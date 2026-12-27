// A row of the spectrum's levels laid round one side of a disk, from the bass at the front to
// the treble at the back, with every peak brought to a crest.
//
// The levels come with level tops. A level is cut off at full, and two neighbouring bands
// that are as loud as each other are joined by a level line; the disk lays its bass out so wide
// that either shows as a peak with its top sliced off, and on the loudest beats at that. So
// each row is weighed by a softened copy of itself, which over a level run is highest in the
// middle and falls away to both ends, and is then stood up again to the height it had.

// Places round one side of the disk that a row is laid out to.
export const PLACES = 512;
// The lowest of the spectrum that is shown, as a share of the row, and how strongly its low
// end is spread out at the front.
const DEEPEST = 0.03;
const CROWDED = 2.6;
// How many places to either side a level is first run into its neighbours, which takes the corners
// off a top one band wide.
const ROUNDED = 6;
// How far the softened copies reach to either side, as shares of the way from front to back:
// the narrow one rounds a single peak, the wide one a whole stretch cut off at full.
const REACHES = [0.06, 0.1, 0.25];
// How much of a level is weighed by them, 0 to 1.
const WEIGHED = 0.8;
// How sharply a crest falls away.
const SHARP = 1.6;

// Where on the row, 0 to 1, the disk reads at `round`, 0 at the front to 1 at the back.
export const alongAt = (round) => ((round * (1 + CROWDED)) / (round * CROWDED + 1)) * (1 - DEEPEST) + DEEPEST;

// Gives `lay(from, start, to, end)`: reads the row of `width` levels at `start` in `from` and
// writes it, crested, as PLACES levels at `end` in `to`.
export function createCrests(width) {
  const at = Float32Array.from({ length: PLACES }, (_, i) => alongAt(i / (PLACES - 1)) * (width - 1));
  const level = new Float32Array(PLACES);
  const soft = new Float32Array(PLACES);
  const once = new Float32Array(PLACES);
  const twice = new Float32Array(PLACES);

  // The mean of `from` over `reach` places to either side of each, the row going on past
  // either end as its own mirror image, as it does round the disk.
  function mean(from, to, reach) {
    const last = PLACES - 1;
    const read = (i) => from[i < 0 ? -i : i > last ? 2 * last - i : i];
    let sum = 0;
    for (let i = -reach; i <= reach; i++) sum += read(i);
    for (let i = 0; i <= last; i++) {
      // The running sum can end a hair under nothing.
      to[i] = Math.max(sum, 0) / (2 * reach + 1);
      sum += read(i + reach + 1) - read(i - reach);
    }
  }

  return function lay(from, start, to, end) {
    let loudest = 0;
    for (let i = 0; i < PLACES; i++) {
      const j = Math.min(Math.floor(at[i]), width - 2);
      const t = at[i] - j;
      const here = from[start + j] * (1 - t) + from[start + j + 1] * t;
      level[i] = here;
      if (here > loudest) loudest = here;
    }
    if (loudest <= 0) {
      to.fill(0, end, end + PLACES);
      return;
    }
    mean(level, once, ROUNDED);
    mean(once, level, ROUNDED);
    soft.fill(0);
    for (const share of REACHES) {
      // Twice over, so that it falls away from the middle at once and not only at the ends.
      const reach = Math.round((share * PLACES) / 2);
      mean(level, once, reach);
      mean(once, twice, reach);
      for (let i = 0; i < PLACES; i++) soft[i] += twice[i] / REACHES.length;
    }
    let tallest = 0;
    for (let i = 0; i < PLACES; i++) {
      soft[i] = level[i] * (1 - WEIGHED + WEIGHED * (soft[i] / loudest) ** SHARP);
      if (soft[i] > tallest) tallest = soft[i];
    }
    const up = loudest / tallest;
    for (let i = 0; i < PLACES; i++) to[end + i] = soft[i] * up;
  };
}
