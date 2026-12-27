// The plan of the ruined nave (see nave.js): how big it is, how its rose window is set out,
// what of its roof and walls has fallen, and what each light of the window shows of the
// sound. Plain numbers and arithmetic, so that the stone, the glass, the light and the tests
// all read the same drawing. Lengths are in world units, x across, y up from the water and z
// along, the rose at the far end.

// The nave runs from `near`, behind the camera, to the wall with the rose at `west`. Its
// walls stand at `half` to either side with the aisles behind them out to `aisle`. A pier
// stands every `bay` from `first` on, the last of them against the end wall. The arches
// between the piers spring at `arch`; the vault springs at `spring`, and rises as two arcs
// as wide as the nave, each struck from the foot of the other.
export const NAVE = {
  half: 13.4, aisle: 21.5, near: 26, west: -54, bay: 8.5, first: 14, piers: 8, arch: 8.2, spring: 17.2, clear: 2.85, thick: 1.9,
};
export const CROWN = NAVE.spring + NAVE.half * Math.sqrt(3);
export const pierAt = (k) => NAVE.first - k * NAVE.bay;
export const BAY_COUNT = NAVE.piers;

// The lancets low in the aisles stand in an even row, three to a bay.
export const LANCETS = 3;

// The rose: the middle of its glass and how far the glass reaches.
export const ROSE = { x: 0, y: 21.8, radius: 11 };
// The light behind it stands low in the sky: for every unit further from the window it has
// moved this far across and fallen this far.
export const FALLS = { x: 0.09, y: 0.43 };

// The rose's drawing, in shares of its radius. Sixteen petals round an eye, a ring, and
// thirty-two petals round that with a quatrefoil between each pair of heads: `foot` is where
// a petal's shafts start, `head` the middle of its round head and `round` that head's
// radius. `bar` is half the width of the stone there. The small lights between the heads are
// `between`: how far out they lie and how big they are.
export const EYE = { radius: 0.112, bar: 0.011 };
export const INNER = { count: 16, foot: 0.125, head: 0.455, round: 0.0835, bar: 0.0075, between: { at: 0.5315, radius: 0.031 } };
export const RING = { at: 0.581, bar: 0.0125 };
export const OUTER = { count: 32, foot: 0.594, head: 0.8, round: 0.0725, bar: 0.0068, between: { at: 0.8875, radius: 0.042 } };
export const RIM = { at: 0.948, bar: 0.016 };
// Rows of panes to a petal, one medallion to each, from its foot to the top of its head.
export const PANES = { inner: 5, outer: 4 };

// The rose shows the sound mirrored about its upright middle, the bass at its foot and the
// treble at its head: this many bands up each side, one to an outer petal.
export const BANDS = OUTER.count / 2;
// How far a loud band lights the petals either side of it, as a share of its own level.
const SPILLS = 0.6;
// The row's ends are eased down to level, so the bands are read from this share of its middle.
export const READ = 0.8;
// How far out the first pane begins and the last ends, for a band's level to climb.
export const CLIMB = [INNER.foot, OUTER.head + OUTER.round];

// The loudest of the band `band` in a row of `points` levels, whose music fills the share
// `span` of the row from its middle out.
export function bandOf(levels, points, band, span = 1) {
  const at = (share) => (0.5 + (share - 0.5) * span) * (points - 1);
  const from = Math.max(Math.floor(at(band / BANDS)), 0);
  const to = Math.min(Math.ceil(at((band + 1) / BANDS)), points - 1);
  let most = 0;
  for (let i = from; i <= to; i++) if (levels[i] > most) most = levels[i];
  return most;
}
// Every band of the row, each at least a share of the bands beside it, into `into`.
export function bandsOf(levels, points, span, into) {
  let before = 0;
  let own = bandOf(levels, points, 0, span);
  for (let i = 0; i < BANDS; i++) {
    const after = i + 1 < BANDS ? bandOf(levels, points, i + 1, span) : 0;
    into[i] = Math.max(own, before * SPILLS, after * SPILLS);
    before = own;
    own = after;
  }
  return into;
}

// How far out its petal a band at `level` (0 to about 1) lights the panes, 0 to 1. A quiet
// band still shows its first pane, and the climb is steepest at the start, where most music is.
export const climbOf = (level) => (level <= 0.01 ? 0 : Math.min(0.08 + 0.98 * Math.min(level, 1.1) ** 0.62, 1.05));

// A pointed arch `half` wide at its foot, each side an arc struck from `sharp` half-widths
// beyond the middle: how high it stands over its foot at `u` from its middle.
export function archAt(u, half, sharp = 1) {
  const radius = half * (1 + sharp);
  const off = Math.abs(u) + half * sharp;
  return Math.sqrt(Math.max(radius * radius - off * off, 0));
}

// How high the vault stands over the point (x, z): two pointed barrels that cross in each bay.
export function vaultAt(x, z) {
  const along = (((z - NAVE.first) / NAVE.bay) % 1 + 1) % 1;
  const across = archAt(Math.min(Math.abs(x), NAVE.half), NAVE.half);
  const tall = CROWN - NAVE.spring;
  const half = NAVE.bay / 2;
  const cross = (archAt((along - 0.5) * NAVE.bay, half) / (half * Math.sqrt(3))) * tall;
  return NAVE.spring + Math.max(across, cross);
}

// ---- what has fallen --------------------------------------------------------------------

const wave = (x, seed) => Math.sin(x * 1.7 + seed) * 0.5 + Math.sin(x * 4.3 + seed * 2.7) * 0.3 + Math.sin(x * 9.1 + seed * 5.1) * 0.2;
const eased = (from, to, x) => {
  const t = Math.min(Math.max((x - from) / (to - from), 0), 1);
  return t * t * (3 - 2 * t);
};

// How high the wall on the side `side` (-1 left, 1 right) still stands at `z`: the right one
// is broken down through the middle bays, in steps the height of its courses.
export const COURSE = 0.56;
export function standsTo(side, z) {
  if (side < 0) return CROWN + 1;
  const gone = eased(-34, -29, z) * eased(3, -1, z);
  if (gone <= 0) return CROWN + 1;
  const low = 20.5 + 3.2 * Math.cos((z + 14) * 0.24) + 2.1 * wave(Math.round(z / 0.9) * 0.9, 2);
  return Math.round((CROWN + 1 + (low - CROWN - 1) * gone ** 0.35) / COURSE) * COURSE;
}
// Whether the vault's web still hangs over (x, z). The hole opens over the right wall and
// reaches across the middle, with its edge broken stone by stone.
export function webAt(x, z) {
  const along = eased(-35.5, -30, z) * eased(9, 3, z);
  if (along <= 0) return true;
  const edge = 14 - 23.5 * along ** 0.6 + 1.5 * wave(z * 0.8, 4);
  return x < edge + 0.8 * wave(x * 1.3 + z * 2.1, 1);
}
