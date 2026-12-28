// The map of the hexes look as plain numbers, without three.js: how loud each tile is, how it
// turns over to its next level, where the large plates are posted and what they say.
//
// Only half the map is kept, because the two halves mirror one another: column 0 is the
// front, in the middle, where the live sound stands, and what was heard steps outwards a
// column at a time. Rows are bands, bass first. Odd columns lie half a tile further up.

export const COLUMNS = 28;
export const MOST_ROWS = 17;
export const BANDS = 48; // how finely the sound is heard before the tiles share it out
export const PLATES = 3; // the most plates posted at once, to a half

// A tile's level and what it makes of it: nothing much, an outline, a labelled outline, held
// (solid) and lost (solid, hot).
export const RANKS = [0.15, 0.4, 0.65, 0.9];
export const rankOf = (level) => RANKS.filter((from) => level >= from).length;

// Seconds, all of these.
const SHRINKS = 0.07; // for a tile to go down to a lower level; it goes up at once
const RAGGED = 0.025; // how much later than the first the last tile of a column starts to
const SLOW = 1.4; // the time a place's own loudness is taken over, for the plates
const LOOKS = 0.36; // between one change of the plates and the next, so never three in a second
const STANDS = [1.4, 7]; // how long a plate stands at least, and at most
const OPENS = 0.16;
// How loud a place is over that time, as the mean of its level squared, for a plate to be posted
// and to come down again. Squared, because then a kick on its own is gone too soon to count.
const POSTED = 0.27;
const TAKEN = 0.15;
export const PLATE_SIZES = [2.45, 3.75, 5.3]; // a plate's corners from its middle, in tiles'

// The drop: the whole map is lost from the middle outwards, stays so, and is given back.
export const LOST = { over: 0.4, stays: 1.25, back: 0.35 };

// What a plate says, half of it on either side, by how high its band is.
export const WORDS = [
  [['LOW END', 'HAS LANDED'], ['TEAR', 'OUT SHEAR'], ['CLOSE IN', 'UPPER PREPARE'], ['FORCE', 'INGEST']],
  [['VOICES', 'INBOUND'], ['FLOAT', 'UNDONE'], ['MELODY', 'AT LARGE'], ['MIND', 'UPPER MIDDLE']],
  [['HATS', 'OVERHEAD'], ['TREBLE', 'FALLING'], ['SHORT', 'TORUS FLUX'], ['HARDEN', 'CUT SAWTOOTH']],
];

// What a single tile says when it is held and when it is lost, low bands first. Only some places
// on the map say anything: `tileWords` gives nothing for the others.
const HELD = [['FELT', 'FEAR', 'WARM', 'NULL'], ['FELT', 'SEEN', 'OVER', 'NOTED'], ['FELT', 'HISS', 'BRIGHT', 'AWAKE']];
const GONE = [['LOST', 'SUNK', 'LUST', 'SHORN'], ['LOST', 'TAKEN', 'HURT', 'OUT'], ['LOST', 'RUNG', 'GONE', 'ABSORB']];
const SPEAKS = 0.36; // the share of places that say something
export function tileWords(col, row, rows) {
  if (hash(col, row, 3) > SPEAKS) return null;
  const third = Math.min(2, Math.floor((row / rows) * 3));
  // The plain word comes up as often as the other three together.
  const which = (n) => Math.max(0, Math.floor(hash(col, row, n) * 6) - 2);
  return [HELD[third][which(5)], GONE[third][which(7)]];
}

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const hash = (a, b, d = 0) => { const s = Math.sin(a * 127.1 + b * 311.7 + d * 74.7) * 43758.5453; return s - Math.floor(s); };

// Tiles between two places of the lattice.
export function apart([c1, r1], [c2, r2]) {
  const slant = (c, r) => r - (c - (c & 1)) / 2; // rows that go straight across made slanting ones
  const [dq, dr] = [c1 - c2, slant(c1, r1) - slant(c2, r2)];
  return Math.max(Math.abs(dq), Math.abs(dr), Math.abs(dq + dr));
}

// The levels of a column of `rows` tiles from the finely heard bands: each the loudest of what
// it spans. `odd` for a column half a tile up.
export function columnOf(heard, rows, odd, out = new Float32Array(MOST_ROWS)) {
  const each = heard.length / (rows - 0.5);
  for (let r = 0; r < rows; r++) {
    const middle = (r + (odd ? 0.5 : 0)) * each;
    const from = Math.max(0, Math.floor(middle - each / 2));
    const to = Math.min(heard.length, Math.max(from + 1, Math.ceil(middle + each / 2)));
    let top = 0;
    for (let i = Math.min(from, heard.length - 1); i < to; i++) top = Math.max(top, heard[i]);
    out[r] = top;
  }
  return out;
}

// `levels` holds a number to a tile, at [column + row * COLUMNS]: its level as it is drawn now.
// `now` holds the front's own, a number to a row.
export function createField() {
  const size = COLUMNS * MOST_ROWS;
  const levels = new Float32Array(size);
  const was = new Float32Array(size);
  const next = new Float32Array(size);
  const slow = new Float32Array(size);
  const past = Array.from({ length: COLUMNS }, () => new Float32Array(BANDS));
  const gathered = new Float32Array(BANDS);
  // The same as means of the level squared, for the plates to go by.
  const usual = Array.from({ length: COLUMNS }, () => new Float32Array(BANDS));
  const summed = new Float32Array(BANDS);
  const steady = new Float32Array(size);
  let frames = 0;
  const column = new Float32Array(MOST_ROWS);
  const now = new Float32Array(MOST_ROWS); // what the front hears, whatever stands over it
  const plates = Array.from({ length: PLATES }, () => ({ on: false, open: 0, age: 0, at: [0, 0], size: 0, words: WORDS[0][0], leaving: false }));
  let steps = null;
  let since = 9;
  let sinceLook = 0;
  let posted = 0;
  let lost = null;
  let share = 0;

  const ringMean = (c, r, rows, reach) => {
    let [sum, n] = [0, 0];
    for (let dc = -reach; dc <= reach; dc++) for (let dr = -reach - 1; dr <= reach + 1; dr++) {
      const [cc, rr] = [c + dc, r + dr];
      if (rr < 0 || rr >= rows || cc < 0 || cc >= COLUMNS || apart([c, r], [cc, rr]) > reach) continue;
      sum += slow[cc + rr * COLUMNS];
      n += 1;
    }
    return sum / Math.max(n, 1);
  };

  function look(rows, columns, free) {
    for (const plate of plates) {
      if (!plate.on || plate.leaving) continue;
      const loud = ringMean(...plate.at, rows, plate.size + 1);
      if ((plate.age > STANDS[0] && loud < TAKEN) || plate.age > STANDS[1]) { plate.leaving = true; return; }
    }
    const plate = plates.find((each) => !each.on);
    if (!plate) return;
    let best = null;
    for (let c = 4; c < columns - 2; c++) for (let r = 1; r < rows - 1; r++) {
      const loud = ringMean(c, r, rows, 1);
      if (loud < POSTED) continue;
      // As large as the loud place it is in, if that much of the page is free.
      for (let large = 2; large >= 0; large--) {
        const reach = PLATE_SIZES[large];
        if (large && (r < reach * 0.8 || r > rows - 1 - reach * 0.8 || c < reach * 1.3 || ringMean(c, r, rows, large + 1) < POSTED)) continue;
        if (!free(c, r, reach) || plates.some((other) => other.on && apart(other.at, [c, r]) < PLATE_SIZES[other.size] + reach)) continue;
        const score = loud + large * 0.15 + hash(c, r, posted) * 0.25;
        if (!best || score > best.score) best = { score, at: [c, r], size: large };
        break;
      }
    }
    if (!best) return;
    posted += 1;
    const kind = WORDS[Math.min(2, Math.floor((best.at[1] / rows) * 3))];
    Object.assign(plate, { on: true, open: 0, age: 0, at: best.at, size: best.size, leaving: false, words: kind[posted % kind.length] });
  }

  // `free(column, row, reach)` says whether a plate that reaches so many tiles out may stand there.
  // `heard` is the sound as BANDS levels, `cuts` a count of the ridge's rows and `each` how many of
  // them a column holds; `rows` and `columns` are how much of the lattice is on the page.
  function update({ dt, heard, cuts, each, rows, columns, drop, free = () => true }) {
    for (let i = 0; i < BANDS; i++) {
      gathered[i] = Math.max(gathered[i], heard[i]);
      summed[i] += heard[i] * heard[i];
    }
    frames += 1;
    const step = Math.floor(cuts / each);
    if (steps === null) steps = step;
    since += dt;
    if (step !== steps) {
      const by = Math.min(Math.abs(step - steps), COLUMNS - 1);
      steps = step;
      since = 0;
      for (let n = 0; n < by; n++) {
        past.unshift(past.pop());
        past[0].set(gathered);
        usual.unshift(usual.pop());
        for (let i = 0; i < BANDS; i++) usual[0][i] = summed[i] / frames;
      }
      summed.fill(0);
      frames = 0;
      gathered.set(heard);
      was.set(levels);
      for (let c = 1; c < COLUMNS; c++) {
        columnOf(past[c - 1], rows, c & 1, column);
        for (let r = 0; r < rows; r++) next[c + r * COLUMNS] = column[r];
        columnOf(usual[c - 1], rows, c & 1, column);
        for (let r = 0; r < rows; r++) steady[c + r * COLUMNS] = column[r];
      }
    }
    columnOf(heard, rows, 0, column);

    if (drop && lost === null) lost = 0;
    now.set(column);
    if (lost !== null && (lost += dt) > LOST.over + LOST.stays + LOST.back) lost = null;
    const taken = lost === null ? 0 : lost < LOST.over + LOST.stays ? clamp01(lost / LOST.over) : 1 - clamp01((lost - LOST.over - LOST.stays) / LOST.back);

    const settle = 1 - Math.exp(-dt / SLOW);
    let count = 0;
    for (let r = 0; r < rows; r++) for (let c = 0; c < COLUMNS; c++) {
      const i = c + r * COLUMNS;
      if (c === 0) { levels[i] = lost !== null && lost < LOST.over + LOST.stays ? 1 : column[r]; continue; }
      const [a, b] = [was[i], next[i]];
      let level = b >= a ? b : a + (b - a) * clamp01((since - hash(c, r) * RAGGED) / SHRINKS);
      if (taken > 0 && apart([c, r], [0, rows >> 1]) <= taken * (columns + 3)) level = 1;
      levels[i] = level;
      slow[i] += (steady[i] - slow[i]) * settle;
      if (c < columns && level >= RANKS[3]) count += 1;
    }
    share = count / Math.max(1, (columns - 1) * rows);

    sinceLook += dt;
    if (sinceLook > LOOKS && lost === null) { sinceLook = 0; look(rows, columns, free); }
    for (const plate of plates) {
      if (!plate.on) continue;
      plate.age += dt;
      plate.open = clamp01(plate.open + (plate.leaving ? -dt : dt) / OPENS);
      if (plate.leaving && plate.open <= 0) plate.on = false;
    }
  }

  return { levels, now, plates, update, get lost() { return lost; }, get share() { return share; } };
}
