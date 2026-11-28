// Changing the look unasked: a count of seconds or of beats that comes due every so often.
// What happens when it does is the page's business: a look at random, or the bank's next slot.

export const AUTO_MODES = ['off', 'random', 'bank'];
export const AUTO_UNITS = ['seconds', 'beats'];
export const AUTO_DEFAULT = { mode: 'off', every: 20, unit: 'seconds' };
export const AUTO_EVERY = { min: 1, max: 600, step: 1 };

// A setup read from storage, with anything it does not hold, or holds wrongly, as the default.
export function readAuto(given) {
  const auto = { ...AUTO_DEFAULT };
  if (!given || typeof given !== 'object') return auto;
  if (AUTO_MODES.includes(given.mode)) auto.mode = given.mode;
  if (AUTO_UNITS.includes(given.unit)) auto.unit = given.unit;
  if (Number.isFinite(given.every)) auto.every = Math.min(AUTO_EVERY.max, Math.max(AUTO_EVERY.min, Math.round(given.every)));
  return auto;
}

export function createAuto() {
  let waited = 0;
  let lastBeats = null;

  // Starts the count again, as after a change made by hand. Beats that went by while
  // nothing was counting are not counted afterwards.
  function reset() {
    waited = 0;
    lastBeats = null;
  }

  // Called once a frame: `dt` seconds have passed and `beats` is the count of beats so
  // far. Nothing is counted while no sound is heard, so silence does not use up a turn.
  // Returns whether a change is due.
  function tick({ every, unit, dt, beats, heard }) {
    const since = lastBeats === null ? 0 : Math.max(beats - lastBeats, 0);
    lastBeats = beats;
    if (!heard) return false;
    waited += unit === 'beats' ? since : dt;
    if (waited < every) return false;
    waited = 0;
    return true;
  }

  return { tick, reset };
}
