// The amplifier's two level meters, as plain arithmetic: how loud each channel is on their
// scale, and how a needle swings to it.

// The needle at rest and against the far pin, as shares of its scale (0 at -20 dB, 1 at +3).
export const REST = -0.05;
export const PIN = 1.05;
// A needle is a damped swing that comes within 1% of a new level in 0.3 s and runs a little
// over 1% past it, as the standard for such meters asks: its rate in radians a second, and its
// damping as a share of what would stop it dead.
const RATE = 13.45;
const DAMPING = 0.81;
// The longest step the swing is worked out in, in seconds, and how much of its speed a needle
// keeps as it comes off a pin.
const STEP = 0.004;
const BOUNCE = 0.32;

// The decibels the analyser's levels span, and the power they are raised by; kept in step with
// looks/signals.js.
const RANGE_DB = 55;
const EXPAND = 1 / 0.6;
// Each channel, evened out over EVENS seconds, is measured against its own recent loudest, which
// stands at 0 on the scale: so loud music swings about a little under that, a kick goes over it
// into the red, and a quiet passage lies low. The loudest is forgotten so slowly, in dB a second,
// that a quiet passage does not climb, and is never less than LEAST_DB under the analyser's peak.
const EVENS = 0.3;
const FORGET_DB = 0.3;
const LEAST_DB = -37;
// The left and the right of most music are all but the same, and two needles moving as one look
// like one meter drawn twice. So the left one listens lower and the right one higher: this many
// dB between the middle of the spectrum and its ends.
const LEANS_DB = 10;
const SILENT_DB = -60;
const decibels = (power) => (power > 0 ? 10 * Math.log10(power) : SILENT_DB);

// Where a level in decibels stands on the scale: a needle follows the voltage, so the marks
// crowd together at the quiet end.
const voltage = (db) => 10 ** (db / 20);
export const placeOf = (db) => (voltage(db) - voltage(-20)) / (voltage(3) - voltage(-20));

// Moves `needle`, `{ at, speed }`, on by `dt` seconds towards `target`.
export function swing(needle, target, dt) {
  // In steps short enough for the spring, whatever the frame rate.
  const steps = Math.max(1, Math.ceil(dt / STEP));
  const h = dt / steps;
  for (let i = 0; i < steps; i++) {
    needle.speed += (RATE ** 2 * (target - needle.at) - 2 * DAMPING * RATE * needle.speed) * h;
    needle.at += needle.speed * h;
    if (needle.at > PIN) {
      needle.at = PIN;
      needle.speed *= -BOUNCE;
    } else if (needle.at < REST) {
      needle.at = REST;
      needle.speed *= -BOUNCE;
    }
  }
}

// How loud the two channels are, on the scale: read(raw, dt) takes the analyser's latest
// levels, the left channel's bands then the right's, or null for silence, and gives a place for
// each.
export function createChannels() {
  const evened = [0, 0];
  const loudest = [LEAST_DB, LEAST_DB];
  const places = [REST, REST];
  function read(raw, dt) {
    const bands = raw ? raw.length / 2 : 0;
    for (const side of [0, 1]) {
      let power = 0;
      for (let k = 0; k < bands; k++) {
        const level = raw[side * bands + k];
        const leans = (side ? LEANS_DB : -LEANS_DB) * ((2 * k) / (bands - 1) - 1);
        if (level > 0) power += 10 ** ((RANGE_DB * (level ** EXPAND - 1) + leans) / 10) / bands;
      }
      evened[side] += (power - evened[side]) * (1 - Math.exp(-dt / EVENS));
      loudest[side] = Math.max(loudest[side] - FORGET_DB * dt, decibels(evened[side]), LEAST_DB);
      places[side] = Math.max(placeOf(decibels(power) - loudest[side]), REST);
    }
    return places;
  }
  return { read };
}
