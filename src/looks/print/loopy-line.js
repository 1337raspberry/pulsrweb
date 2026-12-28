// How the line of the `loopy` look behaves, in plain numbers.
export const LOOPS = 11;

// A line moving on by `adv` heights a loop comes to a point where a loop is this large: any
// smaller and it is a wave, any larger and it crosses itself. A tube cannot turn on a point,
// so the sizes round it are stepped over.
const SHY = 0.42;
const PAST = 0.9;
export function sizeOf(level, loudest, adv, least = 0.004) {
  const grown = Math.min(level, 1) ** 1.1 * loudest + least;
  const cusp = adv / (Math.PI * 2);
  return grown < cusp ? Math.min(grown, cusp * SHY) : grown + cusp * PAST;
}

// How much of its loops the line has, `t` seconds after a drop, on the line `behind` the live
// one: it is pulled tight in PULLED seconds, held straight until LET, and springs back past
// where it was before it settles. The lines behind follow one after another.
const PULLED = 0.05;
const LET = 0.5;
const LAG = 0.045;
export function slackAt(t, behind = 0) {
  const since = t - behind * LAG;
  if (since <= 0) return 1;
  if (since < PULLED) return (1 - since / PULLED) ** 2;
  if (since < LET) return 0;
  const free = since - LET;
  return 1 - Math.exp(-4.5 * free) * Math.cos(15 * free);
}
// How far the tight line shakes, as a plucked string does, as a share of its widest.
export function humAt(t) {
  if (t <= PULLED || t > LET + 0.25) return 0;
  return Math.exp(-3.4 * (t - PULLED)) * Math.cos((t - PULLED) * 62);
}

// How far the stripes have slid along the line: always a little, and a lurch at each beat,
// which is `since` seconds old. In stripes a second.
const CREEPS = 1.1;
const LURCH = 15;
export const slideRate = (since) => CREEPS + LURCH * Math.exp(-7 * Math.max(since, 0));

