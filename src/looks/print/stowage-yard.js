// How the yard of the `stowage` look is laid out and how it is thrown about, in plain numbers.
// Two directions lie along the ground: `a` runs down the loading edge from bass to treble, and
// `b` away from it along the conveyors, into the past. `z` is up. All are in heights of a
// picture of the ordinary shape.
export const BANDS = 20;
// The side of one band's plot, and how many rows of boxes make a bay: containers are set out
// a bay at a time, so that nothing ever has to be drawn half in front of its neighbour.
export const CELL = 0.092;
export const BAY = 4;
// How tall one container is.
export const UNIT = 0.09;

// Where the containers stand in each bay, over and over: the first band, and whether they are
// `broad` (four bands wide and two rows deep, two behind one another) or `long` (two bands
// wide and the whole bay deep). Single boxes fill the rest.
const BAYS = [
  [[3, 'broad'], [13, 'long']],
  [[9, 'long']],
  [[0, 'long'], [15, 'broad']],
  [[6, 'broad']],
  [[4, 'long'], [11, 'broad'], [18, 'long']],
  [[1, 'broad'], [16, 'long']],
];
export const SPANS = { broad: { wide: 4, deep: 2 }, long: { wide: 2, deep: 4 } };

// The lanes of bay number `bay`, bass first: [{ band, wide, deep, kind }], one after another
// over all the bands.
export function lanesOf(bay) {
  const set = new Map(BAYS[((bay % BAYS.length) + BAYS.length) % BAYS.length]);
  const lanes = [];
  for (let band = 0; band < BANDS;) {
    const kind = set.get(band) ?? 'box';
    const { wide, deep } = SPANS[kind] ?? { wide: 1, deep: 1 };
    lanes.push({ band, wide, deep, kind });
    band += wide;
  }
  return lanes;
}

// How many containers a stack is for a loudness that a box would be `tall` for: never none,
// so that a silent yard is not an empty one.
export const stackOf = (tall) => Math.max(1, Math.round(tall / UNIT));

// A shock runs out over the yard at RUNS heights a second, and throws what it passes up at
// THROWN heights a second. It falls back at FALLS heights a second each second, and hops once
// more with BOUNCE of the speed.
const RUNS = 2.4;
const THROWN = 1.8;
const FALLS = 5.2;
const BOUNCE = 0.4;

// How high something `far` from where the shock began is off the ground, `t` seconds after.
export function thrown(t, far) {
  let since = t - far / RUNS;
  for (const speed of [THROWN, THROWN * BOUNCE]) {
    const lands = (2 * speed) / FALLS;
    if (since > 0 && since < lands) return speed * since - (FALLS * since * since) / 2;
    since -= lands;
  }
  return 0;
}

// The crane's load, which hangs HANGS above the ground. A drop lets go of it: it is down in
// DOWN seconds, lies there until LIES and is hoisted up again by HOISTED.
export const HANGS = 0.17;
const DOWN = 0.05;
const LIES = 0.7;
const HOISTED = 1.9;
export function loadAt(t) {
  if (t < DOWN) return HANGS * (1 - (t / DOWN) ** 2);
  const up = Math.min(Math.max((t - LIES) / (HOISTED - LIES), 0), 1);
  return HANGS * up * up * (3 - 2 * up);
}
