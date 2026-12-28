// What the press of the `waterslide` shape prints, and where: plain arithmetic, no drawing.
// The sheet is a grid of cells, a column for each band of the sound and a row for each moment.
// A band that comes in loud is stamped at once, over whatever small marks its cells already
// hold, with a decal the bigger the louder it is; every row that is done gets its small marks,
// chosen the same way. The sheet is divided as a real one is, into blocks of different widths
// that end after a while under a ruled line with a heading, the next block starting over it.
import { chance } from './label-chance.js';

export const BANDS = 48;
// How many rows there are before their places are used again: more than are ever in the picture.
export const LOOP = 80;

// How the sheet is cut up, as the first band of each block; the plans take turns, each lasting
// at least so many rows, and a block within it so many before it can end.
const PLANS = [[0, 9, 17, 32, 39, BANDS], [0, 15, 23, 36, BANDS], [0, 7, 22, 31, BANDS], [0, 11, 29, 37, BANDS]];
const PLAN_LASTS = 27;
const BLOCK_LASTS = [9, 13, 11, 16, 8];
// A block with nothing louder than this in a row can end there; one that has gone on for this
// many times its length ends in any case.
const HUSH = 0.45;
const OVERDUE = 1.6;

// The stamps, loudest first: the least level, and what it is picked from: the kinds of decal
// (or names), how many cells wide and rows high, and 1 if it is laid on its side.
const EMBLEM = ['emblem'];
const BOARDS = ['stencilstack', 'danger', 'caution', 'highbass', 'handsoff', 'notice', 'pressure', 'hotvent'];
const SIGNS = ['loudtri', 'shock', 'nostepmark', 'cautionround', 'turn', 'jackpoint', 'ground', 'lifthere', 'roundel', 'target', 'hazardring', 'arrowplate', 'dial', 'matrix'];
const PLATES = ['keepclear', 'numberplate', 'nameplate', 'nostep', 'pull', 'cautionlean', 'cautiontag', 'fuse', 'intake', 'arrowlabel', 'arrowkink', 'arrowpair', 'plate', 'stepped', 'fins', 'sidewarning', 'cautionbar'];
const LINES = ['hazard', 'chevronfade', 'pinstripe', 'wingstripes', 'blocks', 'hazardboxed', 'slashes', 'levels', 'ruler', 'dotsfade', 'arrowlong', 'checkfade', 'barcode'];
export const STAMPS = [
  { from: 0.93, every: 26, of: [[EMBLEM, 9, 8, 0]] },
  { from: 0.8, of: [[EMBLEM, 5, 5, 0], [['word'], 9, 2, 0], [BOARDS, 6, 4, 0], [['word'], 2, 7, 1], [EMBLEM, 4, 4, 0], [BOARDS, 7, 4, 0]] },
  { from: 0.62, of: [[BOARDS, 4, 3, 0], [PLATES, 5, 2, 0], [SIGNS, 3, 3, 0], [LINES, 6, 1, 0], [['word'], 5, 1, 0], [LINES, 1, 5, 1], [EMBLEM, 3, 3, 0]] },
  { from: 0.42, of: [[SIGNS, 2, 2, 0], [PLATES, 3, 1, 0], [LINES, 4, 1, 0], [PLATES, 4, 1, 0], [SIGNS, 2, 2, 0]] },
];
// How far a band has to come up at once to be stamped, and how long before it can be again, in
// seconds; how soon the level it is measured against follows it.
const COMES_UP = 0.13;
const RESTS = 0.11;
const FOLLOWS = 0.11;

// The small marks, quietest first, as each block picks a few of every sort for itself.
const SMALL = [
  ['cross', 'crossgap', 'ringdot', 'register', 'tick', 'pluses', 'corner', 'diamond', 'squareopen', 'ring', 'quarter'],
  ['arrowhead', 'arrowopen', 'arrowstack', 'four', 'trio', 'square', 'dots', 'matrixsmall', 'arrowtick', 'azimuth', 'pointer', 'spur', 'hazardcorner', 'dial', 'halfframe'],
  ['loudtri', 'shock', 'lifthere', 'ground', 'turn', 'jackpoint', 'nostepmark', 'target', 'cautionround', 'roundel', 'arrowplate', 'matrixsmall', 'hazardplate'],
];
// Below this a cell holds a tick at the most, or a mark that is kept small.
const QUIET = 0.07;

// What the blocks are headed, as the names of lettering the shape has.
const HEADS = 10;

// `decals` gives `ofKind(kind)`. What is printed goes out through `lay(mark)`, whose answer is
// kept, and is taken back with `lift(answer)`. A mark has `sort` ('stamp', 'mark', 'rule',
// 'upright', 'head' or 'number'), `x` and `y` (its middle, in cells from the left edge and
// rows from the start, within LOOP), `w` and `h` in cells and rows, and by sort `name`, `ink`
// (0 to 3, or 4 for the sheet's rare one), `band`, `turned` and `level`.
export function createPress({ decals, lay, lift }) {
  const owner = new Array(LOOP * BANDS).fill(null);
  // How firmly each cell is taken: 0 free, 1 by a small mark, 2 by a stamp, 3 by a heading.
  const taken = new Uint8Array(LOOP * BANDS);
  const rows = Array.from({ length: LOOP }, () => []);
  const slow = new Float32Array(BANDS);
  const rested = new Float32Array(BANDS).fill(1);
  const loud = new Float32Array(BANDS);
  const lists = new Map();
  let row = 0;
  let keeps = LOOP - 1;
  let plan = 0;
  let planFrom = 0;
  let headed = 0;
  let sinceHuge = 99;
  let blocks = [];

  const cell = (r, band) => (r % LOOP) * BANDS + band;
  const add = (r, mark) => {
    const made = { at: lay({ ...mark, y: mark.y % LOOP }), gone: false };
    rows[r % LOOP].push(made);
    return made;
  };
  const drop = (made) => {
    if (made && !made.gone) lift(made.at);
    if (made) made.gone = true;
  };
  // The next decal of a list, going round it in an order of its own, so that the same one does
  // not come up again until all the others have.
  function next(kinds) {
    const key = kinds.join();
    if (!lists.has(key)) {
      const names = kinds.flatMap((kind) => (decals.ofKind(kind).length ? decals.ofKind(kind) : [kind]));
      lists.set(key, { at: 0, names: names.map((name, i) => [chance(i, key.length), name]).sort((a, b) => a[0] - b[0]).map(([, name]) => name) });
    }
    const list = lists.get(key);
    return list.names[list.at++ % list.names.length];
  }

  function open(from, to, i) {
    const n = plan * 7 + i + row;
    return {
      from, to, start: row, lasts: BLOCK_LASTS[(plan + i) % BLOCK_LASTS.length], colour: (plan + i) % 3,
      small: SMALL.map((names, k) => [0, 1, 2].map((j) => names[Math.floor(chance(n, k * 3 + j) * names.length)])),
    };
  }
  function start() {
    planFrom = row;
    const edges = PLANS[plan % PLANS.length];
    blocks = edges.slice(1).map((to, i) => open(edges[i], to, i));
  }
  start();

  // The ink for something printed in a block: mostly the block's own, and another now and then.
  const inkFor = (block, n) => {
    const roll = chance(n, 21);
    if (roll > 0.955) return 4;
    if (roll > 0.72) return (block.colour + 1) % 3;
    if (roll > 0.58) return (block.colour + 2) % 3;
    return block.colour;
  };

  // Where a stamp `w` by `h` can go in a block with `band` under it: the nearest place to its
  // middle where nothing firmer than small marks lies in the last `h` rows done.
  function room(block, band, w, h) {
    if (w > block.to - block.from || row - block.start < h) return -1;
    const middle = band - Math.floor(w / 2);
    for (let off = 0; off < w; off++) {
      for (const first of off ? [middle - off, middle + off] : [middle]) {
        if (first < block.from || first + w > block.to || first > band || first + w <= band) continue;
        let free = true;
        for (let r = row - h; free && r < row; r++) for (let b = first; b < first + w; b++) if (taken[cell(r, b)] > 1) free = false;
        if (free) return first;
      }
    }
    return -1;
  }

  function stamp(band, level) {
    const block = blocks.find((one) => band >= one.from && band < one.to);
    for (let k = STAMPS.findIndex((one) => level >= one.from); k >= 0 && k < STAMPS.length; k++) {
      const { of, every = 0 } = STAMPS[k];
      if (every && sinceHuge < every) continue;
      const turn = Math.floor(chance(row + band * 7, 31) * of.length);
      for (let j = 0; j < of.length; j++) {
        const [kinds, w, h, turned] = of[(turn + j) % of.length];
        const first = room(block, band, w, h);
        if (first < 0) continue;
        const made = add(row - 1, { sort: 'stamp', name: next(kinds), x: first + w / 2, y: row - h / 2, w, h, turned, ink: inkFor(block, row * 3 + band), band, level });
        for (let r = row - h; r < row; r++) {
          for (let b = first; b < first + w; b++) {
            drop(owner[cell(r, b)]);
            owner[cell(r, b)] = made;
            taken[cell(r, b)] = 2;
          }
        }
        if (every) sinceHuge = 0;
        for (let b = first; b < first + w; b++) rested[b] = 0;
        return true;
      }
    }
    return false;
  }

  // What a row's place held a whole loop ago, taken back before the paper gets there again.
  function clear(r) {
    for (const made of rows[r % LOOP]) drop(made);
    rows[r % LOOP] = [];
    for (let b = 0; b < BANDS; b++) {
      owner[cell(r, b)] = null;
      taken[cell(r, b)] = 0;
    }
  }

  // A row is done: its small marks, and a heading over any block that ends here.
  function finish() {
    const over = row - planFrom >= PLAN_LASTS && blocks.every((one) => row - one.start >= 6);
    const quietest = Math.max(...loud) < HUSH || row - planFrom > PLAN_LASTS * OVERDUE;
    const allEnd = over && quietest;
    blocks.forEach((block, i) => {
      const long = row - block.start;
      let most = 0;
      for (let b = block.from; b < block.to; b++) most = Math.max(most, loud[b]);
      const ends = allEnd || (long >= block.lasts && !over && (most < HUSH || long > block.lasts * OVERDUE));
      if (ends) {
        // The heading stands in this row and the line over it, at the row's top.
        add(row, { sort: 'head', name: headed++ % HEADS, x: block.from, y: row + 0.42, w: block.to - block.from, h: 1, band: block.from });
        add(row, { sort: 'rule', x: (block.from + block.to) / 2, y: row + 0.985, w: block.to - block.from, h: 0 });
        for (let b = block.from; b < block.to; b++) taken[cell(row, b)] = 3;
        blocks[i] = { ...open(block.from, block.to, i), start: row + 1 };
      } else marks(block);
    });
    for (const edge of [0, ...blocks.map((one) => one.to)]) add(row, { sort: 'upright', x: edge, y: row + 0.5, w: 0, h: 1 });
    if (row % 2 === 0) add(row, { sort: 'number', x: -1, y: row + 0.5, w: 1, h: 1, level: (row / 2) % 100 });
    loud.fill(0);
    row++;
    sinceHuge++;
    clear(row);
    if (row > keeps) clear(row - keeps);
    if (allEnd) {
      plan++;
      start();
    }
  }

  function marks(block) {
    for (let b = block.from; b < block.to; b++) {
      const level = loud[b];
      const column = b - block.from;
      if (level < QUIET) {
        // Next to nothing: a tick in every other cell, and here and there a mark kept small.
        const kept = chance(row * 5 + b, 41) < 0.2;
        if (!kept && (column + row) % 2) continue;
        const size = kept ? 0.42 : 0.22;
        owner[cell(row, b)] = add(row, { sort: 'mark', name: kept ? block.small[0][(column >> 1) % 3] : 'cross', x: b + 0.5, y: row + 0.5, w: size, h: size, ink: kept ? 2 : 3, band: b, level: 0 });
        continue;
      }
      const sort = level < 0.3 ? 0 : level < 0.55 ? 1 : 2;
      const name = block.small[sort][(column >> 1) % 3];
      const made = add(row, {
        sort: 'mark', name, x: b + 0.5, y: row + 0.5, w: 0.4 + level * 0.52, h: 0.4 + level * 0.46,
        ink: (block.colour + (column >> 1)) % 3, band: b, level,
      });
      owner[cell(row, b)] = made;
      taken[cell(row, b)] = 1;
    }
  }

  return {
    get row() {
      return row;
    },
    // How many rows are kept before they are taken back: as many as can be seen.
    keep(n) {
      keeps = Math.min(n, LOOP - 1);
    },
    // The sound as it is now, `dt` seconds after the last: stamps what has just come in loud.
    // Gives back the bands stamped.
    hear(now, dt) {
      const hits = [];
      for (let b = 0; b < BANDS; b++) {
        loud[b] = Math.max(loud[b], now[b]);
        rested[b] += dt;
        if (now[b] - slow[b] > COMES_UP && now[b] >= (now[b - 1] ?? 0) && now[b] >= (now[b + 1] ?? 0) && rested[b] > RESTS) hits.push(b);
        slow[b] = now[b] < slow[b] ? now[b] : slow[b] + (now[b] - slow[b]) * (1 - Math.exp(-dt / FOLLOWS));
      }
      hits.sort((a, b) => now[b] - now[a]);
      return hits.filter((b) => rested[b] > RESTS && stamp(b, now[b]));
    },
    // The paper has moved on by a row.
    finish,
    // Everything printed so far is let go of, still where it lies, and a fresh sheet begun.
    // Gives back what `lay` answered for all of it.
    let() {
      const all = rows.flat().filter((made) => !made.gone).map((made) => {
        made.gone = true;
        return made.at;
      });
      for (const line of rows) line.length = 0;
      owner.fill(null);
      taken.fill(0);
      plan++;
      start();
      return all;
    },
  };
}

// Levels for a sheet printed before there is any sound to print: a row of them, `n` rows on,
// with a beat in the bass and a tune that wanders over the rest.
export function madeUp(n, out) {
  for (let b = 0; b < BANDS; b++) {
    const beat = b < 8 && n % 5 < 1 ? 0.95 - b * 0.03 : 0;
    const tune = Math.max(0, Math.sin(b * 0.31 + Math.floor(n / 4) * 1.7) * 0.75 - (n % 4) * 0.14);
    out[b] = Math.min(1, Math.max(beat, tune, chance(n, b) ** 3 * 0.75));
  }
  return out;
}
