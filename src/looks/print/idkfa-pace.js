// Keeping time for the corridor game: how long there is from one beat to the next, worked out
// from the last few beats heard, and a clock that counts beats smoothly between them, so that
// footsteps can be made to fall on a beat before it has been heard.

// How many gaps between beats are remembered, and how many it takes to trust them.
const KEEPS = 8;
const ENOUGH = 4;
// Gaps outside this range, in seconds, are not from one beat to the next.
const SHORTEST = 0.18;
const LONGEST = 2.2;
// How far a gap may be off the usual one and still agree with it, as a share, and what share of
// the gaps must agree for the beat to be steady.
const OFF = 0.12;
const AGREE = 0.65;
// A beat this far off the clock, in beats, is taken for one that falls between, unless as many
// as STRAYS in a row do.
const STRAY = 0.28;
const STRAYS = 3;
// The beat goes on being counted for this many beats after the last one heard.
const GOES_ON = 6;

export function createPace() {
  let gaps = [];
  let count = null;
  let strays = 0;
  const pace = {
    // Whether a beat came with the last call, seconds since the last one, seconds from one to the
    // next (0 for no steady beat), and how many there have been, counted smoothly.
    struck: false, since: 99, period: 0, clock: 0,
    hear,
  };

  function periodOf() {
    if (gaps.length < ENOUGH) return 0;
    const usual = [...gaps].sort((a, b) => a - b)[gaps.length >> 1];
    let [sum, of, agreed] = [0, 0, 0];
    for (const gap of gaps) {
      // A beat that was missed leaves a gap twice as long.
      const times = Math.max(1, Math.min(3, Math.round(gap / usual)));
      if (Math.abs(gap / times / usual - 1) > OFF) continue;
      sum += gap;
      of += times;
      agreed += 1;
    }
    return agreed / gaps.length >= AGREE ? sum / of : 0;
  }

  function hear(dt, heard) {
    pace.since += dt;
    if (pace.period) pace.clock += dt / pace.period;
    pace.struck = count !== null && heard.beats !== count;
    count = heard.beats;
    if (pace.struck) {
      const ago = Math.min(heard.sinceBeat ?? 0, dt);
      const gap = pace.since - ago;
      pace.since = ago;
      if (gap > LONGEST) gaps = [];
      else if (gap > SHORTEST) {
        gaps.push(gap);
        if (gaps.length > KEEPS) gaps.shift();
      }
      pace.period = periodOf();
      if (pace.period) {
        const off = pace.clock - ago / pace.period - Math.round(pace.clock - ago / pace.period);
        strays = Math.abs(off) > STRAY ? strays + 1 : 0;
        if (strays === 0 || strays >= STRAYS) {
          pace.clock -= off;
          strays = 0;
        }
      }
    } else if (pace.period && pace.since > pace.period * GOES_ON) pace.period = 0;
  }
  return pace;
}
