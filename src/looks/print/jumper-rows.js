// What the `jumper` look knits, row by row, as plain numbers: no three.js here.

// Stretches of the spectrum, bass first.
export const BANDS = 12;
// The most rows of cloth that are remembered: more than hang in any picture.
export const KEPT = 34;

// The motifs, each a repeat MOTIF stitches wide, written from the top down.
export const MOTIF = 10;
export const MOTIFS = {
  mech: [
    '...#..#...',
    '..######..',
    '..#.##.#..',
    '..######..',
    '.##.##.##.',
    '.#.####.#.',
    '.#.#..#.#.',
    '...#..#...',
    '..##..##..',
  ],
  hazard: [
    '###..###..',
    '.###..###.',
    '..###..###',
    '#..###..##',
    '##..###..#',
  ],
  bolt: [
    '.....###..',
    '....###...',
    '...###....',
    '..######..',
    '.....##...',
    '....##....',
    '...##.....',
    '...#......',
  ],
  arrow: [
    '.##..##...',
    '..##..##..',
    '...##..##.',
    '....##..##',
    '...##..##.',
    '..##..##..',
    '.##..##...',
  ],
};
// All of them one under another, as the shader reads them, and where each begins.
export const ATLAS = Object.values(MOTIFS).flat();
const STARTS = Object.keys(MOTIFS).map((_, i, names) => names.slice(0, i).reduce((sum, name) => sum + MOTIFS[name].length, 0));

// What a row is: the sound drawn up into points, a motif, or the single stitches between, or plain.
export const SOUND = 0;
export const PICTURE = 1;
export const SEEDS = 2;
export const PLAIN = 3;
// How many rows of sound there are between two motifs.
const BETWEEN = 6;

// The pattern: what row number `n` is, and which row of ATLAS it shows. A motif is knitted from
// its foot up, because the cloth hangs from the row that was made last.
const PATTERN = Object.values(MOTIFS).flatMap((rows, i) => [
  ...Array.from({ length: BETWEEN }, () => ({ kind: SOUND, line: 0 })),
  { kind: SEEDS, line: 0 },
  { kind: PLAIN, line: 0 },
  ...rows.map((_, k) => ({ kind: PICTURE, line: STARTS[i] + rows.length - 1 - k })),
  { kind: PLAIN, line: 0 },
  { kind: SEEDS, line: 1 },
]);
export const patternAt = (n) => PATTERN[n % PATTERN.length];

// The rows themselves, the newest first. A row of sound remembers the loudest each band has been since
// the row before it. A motif is all one yarn, so its rows hold what each band has come to over
// the rows of sound before it. `hear(levels)` goes in every frame and `cut()` finishes a row.
const COMES_TO = 1.5;
export function createRows() {
  const rows = [];
  const making = new Float32Array(BANDS);
  const phrase = new Float32Array(BANDS);
  let made = 0;
  return {
    rows, making, phrase,
    get made() { return made; },
    hear(levels) {
      for (let i = 0; i < BANDS; i++) making[i] = Math.max(making[i], levels[i]);
    },
    cut() {
      const row = rows.length >= KEPT ? rows.pop() : { levels: new Float32Array(BANDS) };
      const { kind } = patternAt(made);
      if (kind === SOUND && patternAt(made + PATTERN.length - 1).kind !== SOUND) phrase.fill(0);
      if (kind === SOUND) for (let i = 0; i < BANDS; i++) phrase[i] += Math.min(1, making[i]) / BETWEEN;
      for (let i = 0; i < BANDS; i++) row.levels[i] = kind === SOUND ? making[i] : Math.min(1, phrase[i] * COMES_TO);
      row.n = made;
      rows.unshift(row);
      made += 1;
      making.fill(0);
    },
  };
}

// A drop: the cloth is pulled out row by row from the needle down, then cast on again in
// other yarns. `t` is in seconds since it began and `rows` how many hang. `gone` is how many rows
// have been pulled out, the last of them in part, `cast` how many there may be, and `again`
// whether the new yarn is on the needle.
export const UNRAVELS = 1.25;
export const CASTS = 0.75;
export function dropAt(t, rows) {
  if (t < 0 || t >= UNRAVELS + CASTS) return { gone: 0, cast: KEPT, again: t >= 0 };
  if (t < UNRAVELS) return { gone: (t / UNRAVELS) ** 1.25 * rows, cast: KEPT, again: false };
  return { gone: 0, cast: ((t - UNRAVELS) / CASTS) * rows, again: true };
}

// Which yarns are used for the ground, the quiet stitches, the louder and the loudest, one lot
// after another: 0 is the background's colour and 1 to 3 the palette's three.
export const YARNS = [[0, 1, 2, 3], [3, 1, 0, 2], [2, 3, 1, 0]];

// Something hung that is knocked and swings back: a step of `dt` seconds for `{ at, by }`, its place
// and its speed, with `beats` swings a second, dying away over `dies` seconds.
export function swing(state, dt, beats, dies) {
  const steps = Math.max(1, Math.ceil(dt / 0.008));
  const each = dt / steps;
  const stiff = (beats * Math.PI * 2) ** 2;
  for (let i = 0; i < steps; i++) {
    state.by += (-stiff * state.at - (2 / dies) * state.by) * each;
    state.at += state.by * each;
  }
}
