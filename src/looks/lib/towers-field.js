// The field of glass towers as numbers: how tall each stands, how brightly it is lit from
// inside, and how much light reaches every part of the field from the lit ones and from the
// orbs that circle over it. Plain arithmetic with no three.js in it, so it can be tested;
// what draws the field reads these lists as textures (see towers.js).
//
// The field is an even grid. It slides away from the eye with the ridge's rows, and each
// cell of it keeps the few rows that were cut while it came out from behind the live
// towers: a tower is as tall as the loudest of its band was in those rows, and never
// changes after. The live towers stand still at the front, in a gap the grid passes
// through. Where the grid is, is one number, `at`: how many cells have come out so far. Its
// whole part names the cell that is coming out now, and its fraction how far out that is.

// The grid's size in cells: across, and front to back, of which this many are in front of
// the live towers. A cell's place front to back wraps round the lists.
export const COLS = 96;
export const ROWS = 128;
export const AHEAD = 34;
// The lists hold one row more, for the live towers.
export const LIVE_ROW = ROWS;
export const HEIGHT = ROWS + 1;
// How wide a cell is meant to be, in world units: it is as many whole rows as come nearest.
const CELL = 0.72;

// How much light a lit tower gives, for one lit by the live row and for one just cut; and
// how far back that has cooled to about a third, in cells.
const LIVE_GLOW = 1.25;
const CUT_GLOW = 0.62;
const COOLS = 8;
// What is left of it for as long as the tower is in sight.
const EMBER = 0.07;
// Levels under this give no light, and by the second the tower is fully lit.
const LIT_FROM = [0.06, 0.85];
// The oldest rows sink into the mist over this many cells.
const EBB = 9;
// The towers beside the ridge, which are silent: the lowest, the tallest, and over how many
// cells out from the ridge they come up to that.
const LOW = [-0.5, 1.1];
const TALL = 16;
const BANKS = [2, 20];
// The share of the silent towers that have a light of their own, and how strong.
const KEPT_LIT = 0.045;
const KEPT_GLOW = 0.2;
// How much of the light in a cell its neighbour gets, going out from it.
const SPREADS = 0.62;
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const ease = (from, to, x) => {
  const t = clamp01((x - from) / (to - from));
  return t * t * (3 - 2 * t);
};

// A number from 0 to 1 that looks random and is always the same for the same cell. Rows
// repeat with the grid, so a silent tower is the same one each time it comes round.
export function chance(col, row, seed = 0) {
  let h = Math.imul(col + 101, 374761393) ^ Math.imul((((row % ROWS) + ROWS) % ROWS) + 1013, 668265263) ^ Math.imul(seed + 7, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 16), 1597334677);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

// Every other row of the grid stands this far to one side of its place and the rest as far to
// the other, as a share of a cell: laid square, the gaps between the towers would line up
// from front to back into one long seam wherever the eye is in line with them.
export const STAGGER = 0.13;

// How many rows make a cell, and how wide that makes one, for rows `spacing` apart.
export function cellOf(spacing) {
  const rows = Math.max(1, Math.round(CELL / spacing));
  return { rows, size: rows * spacing };
}

// How tall a silent tower is, `out` cells outside the ridge's edge (below zero inside it).
export function silentAt(col, row, out) {
  const round = ((row % ROWS) + ROWS) % ROWS;
  const pick = chance(col, round);
  const low = LOW[0] + (LOW[1] - LOW[0]) * pick ** 1.7;
  // Tall ones stand in clumps: a slow wave of chance over the fine one.
  const clump = chance(col >> 2, round >> 2, 3) * 0.6 + chance(col >> 1, round >> 1, 5) * 0.4;
  return low + ease(BANKS[0], BANKS[1], out) * TALL * (pick ** 1.6 * 0.6 + clump ** 2 * 0.6);
}

// Which point of a row (0 to `points` - 1) each edge of column `col` falls on, for a ridge
// `width` world units wide in cells `size` wide. Null for a column outside the ridge.
export function pointsUnder(col, size, width, points) {
  const from = ((col - COLS / 2) * size) / width + 0.5;
  const to = ((col + 1 - COLS / 2) * size) / width + 0.5;
  if (to <= 1e-6 || from >= 1 - 1e-6) return null;
  return [Math.max(0, Math.round(from * (points - 1))), Math.min(points - 1, Math.round(to * (points - 1)))];
}

// Spreads the light in `list` (four numbers to a cell, the first three of them light) out
// to the cells about it, each getting `share` of its neighbour's, both ways along both
// sides of the grid. Front to back the grid wraps round. What is there in all is kept.
export function spreadLight(list, share = SPREADS) {
  const keep = (1 - share) / (1 + share);
  const line = (start, step, count, wraps) => {
    for (let k = 0; k < 3; k++) {
      let run = 0;
      const at = (i) => start + i * step + k;
      if (wraps) for (let i = count - 12; i < count; i++) run = run * share + list[at(i)];
      // Out and back in one: what comes from before is kept aside in the fourth number.
      for (let i = 0; i < count; i++) {
        run = run * share + list[at(i)];
        list[start + i * step + 3] = run;
      }
      run = 0;
      if (wraps) for (let i = 11; i >= 0; i--) run = (run + list[at(i)]) * share;
      for (let i = count - 1; i >= 0; i--) {
        const own = list[at(i)];
        list[at(i)] = (list[start + i * step + 3] + run) * keep;
        run = (run + own) * share;
      }
    }
  };
  for (let r = 0; r < ROWS; r++) line(r * COLS * 4, 4, COLS, false);
  for (let c = 0; c < COLS; c++) line(c * 4, COLS * 4, ROWS, true);
}

export function createField() {
  // Four numbers to a tower: the light it gives, red, green and blue, and its height.
  const towers = new Float32Array(COLS * HEIGHT * 4);
  // The light that reaches each cell.
  const light = new Float32Array(COLS * ROWS * 4);
  // The loudest level of each cell's rows.
  const kept = new Float32Array(COLS * ROWS);
  // The silent towers: how tall each is, and the light it has of its own, if any.
  const silent = new Float32Array(COLS * ROWS);
  const own = new Float32Array(COLS * ROWS);
  // How it was last laid out, which a change of settings makes out of date.
  let laid = '';
  let seen = 0;
  const now = { towers, light, size: 1, at: 0, whole: 0, part: 0 };

  const loudest = (data, start, under) => {
    let most = 0;
    for (let i = under[0]; i <= under[1]; i++) if (data[start + i] > most) most = data[start + i];
    return most;
  };
  const wrapped = (n) => ((n % ROWS) + ROWS) % ROWS;

  // Brings the field up to this frame. `data` holds the levels, `points` to a row: the live
  // row first and then the ring of rows cut, the newest in slot `newest` of `capacity`.
  // `cuts` is how many rows have been cut and `phase` how far the next has got; `width` is
  // the ridge's in world units, `rise` the height of a level of 1, `rows` how many rows the
  // ridge shows. `colourOf(heat, into)` gives the light of a tower: `heat` 1 as it is heard,
  // 0 long after. `lamps` are lights over the field, each `{ x, z, colour, power }`.
  function update({ data, points, capacity, newest, cuts, phase, spacing, width, rise, rows, colourOf, lamps = [] }) {
    const cell = cellOf(spacing);
    const { size } = cell;
    const under = Array.from({ length: COLS }, (_, c) => pointsUnder(c, size, width, points));
    const layout = `${cell.rows} ${size} ${width} ${points}`;
    // A row's number is how many had been cut before it; the newest is `cuts` - 1.
    let fresh = cuts - seen;
    if (layout !== laid || fresh < 0 || fresh > capacity) {
      laid = layout;
      kept.fill(0);
      for (let row = 0; row < ROWS; row++) for (let c = 0; c < COLS; c++) {
        const out = Math.abs(c + 0.5 - COLS / 2) - width / size / 2;
        silent[row * COLS + c] = silentAt(c, row, out);
        own[row * COLS + c] = out > 1 && chance(c, row, 11) < KEPT_LIT ? KEPT_GLOW * (0.4 + chance(c, row, 12)) : 0;
      }
      fresh = Math.min(cuts, capacity, (ROWS - AHEAD) * cell.rows);
    }
    seen = cuts;
    for (let k = fresh; k >= 1; k--) {
      const serial = cuts - k;
      const row = wrapped(Math.floor(serial / cell.rows)) * COLS;
      // The first row of a cell clears what its place held a whole grid ago.
      if (serial % cell.rows === 0 || k === fresh && fresh > cell.rows) kept.fill(0, row, row + COLS);
      const start = ((((newest - (k - 1)) % capacity) + capacity) % capacity + 1) * points;
      for (let c = 0; c < COLS; c++) if (under[c]) kept[row + c] = Math.max(kept[row + c], loudest(data, start, under[c]));
    }

    now.size = size;
    now.at = (cuts - 1 + phase) / cell.rows;
    now.whole = Math.floor(now.at);
    now.part = now.at - now.whole;
    light.fill(0);
    const tone = [0, 0, 0];
    const deep = rows / cell.rows;
    const shine = (c, place, by) => {
      // `place` is where along the grid the light is; it is shared between the two rows
      // it lies between, so that it moves smoothly over them.
      const from = Math.floor(place - 0.5);
      const over = place - 0.5 - from;
      for (const [row, share] of [[from, 1 - over], [from + 1, over]]) {
        const i = (wrapped(row) * COLS + c) * 4;
        for (let k = 0; k < 3; k++) light[i + k] += tone[k] * by * share;
      }
    };
    const put = (i, glow, height) => {
      for (let k = 0; k < 3; k++) towers[i + k] = tone[k] * glow;
      towers[i + 3] = height;
    };
    for (let r = AHEAD - ROWS + 1; r <= AHEAD; r++) {
      const n = now.whole + r;
      const row = wrapped(n);
      // How many cells back from the live towers this one is.
      const back = now.part - r;
      const heat = Math.exp(-Math.max(back, 0) / COOLS);
      const sinks = 1 - ease(deep - EBB, deep, back);
      for (let c = 0; c < COLS; c++) {
        const level = r <= 0 && under[c] ? kept[row * COLS + c] : 0;
        const lit = ease(LIT_FROM[0], LIT_FROM[1], level);
        let glow = level > 0 ? lit * (CUT_GLOW * heat + EMBER) * sinks : 0;
        let warm = heat * (0.3 + 0.7 * lit);
        if (own[row * COLS + c] > 0) {
          glow = own[row * COLS + c];
          warm = 0.1;
        }
        colourOf(warm, tone);
        put((row * COLS + c) * 4, glow, Math.max(silent[row * COLS + c], level * rise * sinks));
        if (glow > 0.002) shine(c, n + 0.5, glow * Math.min(level * rise, 5) * 0.2 + (level > 0 ? 0 : glow));
      }
    }
    // The live towers: as tall as what is heard now, at once.
    for (let c = 0; c < COLS; c++) {
      const level = under[c] ? loudest(data, 0, under[c]) : 0;
      const lit = ease(LIT_FROM[0], LIT_FROM[1], level);
      const glow = lit * LIVE_GLOW;
      colourOf(0.3 + 0.7 * lit, tone);
      put((LIVE_ROW * COLS + c) * 4, glow, Math.max(silent[c], level * rise));
      if (glow > 0.002) shine(c, now.at + 0.5, glow * Math.min(level * rise, 6) * 0.3);
    }
    for (const lamp of lamps) {
      const c = Math.floor(lamp.x / size + COLS / 2);
      const place = now.at + lamp.z / size;
      if (c < 0 || c >= COLS || place < now.whole - ROWS + AHEAD + 2 || place > now.whole + AHEAD - 1) continue;
      for (let k = 0; k < 3; k++) tone[k] = lamp.colour[k];
      // Shared between columns too, for one that glides across them.
      const over = lamp.x / size + COLS / 2 - 0.5;
      const left = Math.floor(over);
      if (left >= 0) shine(left, place, lamp.power * (1 - over + left));
      if (left + 1 < COLS) shine(left + 1, place, lamp.power * (over - left));
    }
    spreadLight(light);
    spreadLight(light);
    return now;
  }

  return { update, now };
}
