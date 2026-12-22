// The director of the splitclock: where its panes sit and on which clock tick each one cuts
// in or out. It only does arithmetic; the page draws a look into each rectangle it is given
// and a clock over the middle of the screen.
//
// Everything happens on the clock's ticks (each time the second it shows changes), and only
// as a hard cut: a pane appears at its full size, stays exactly where it is while it is shown,
// and is gone in one tick. Nothing glides, slides, grows or fades.
//
// The screen is laid out as two rows meeting at its middle, a thin black gap between them
// running behind the clock. Each row holds one pane or two side by side. A pane's inner edges
// touch the gaps, so the clock's box covers the corners round it; its outer edges are chosen
// for that pane alone, leaving uneven black margins, so that panes do not line up with each
// other. On a screen taller than wide the whole
// layout is turned on its side: two columns meeting at the middle, each holding one pane or
// two stacked, with every rule below holding with across and down swapped.
//
// Rectangles are in shares of the screen, x and y from the top left, 0 to 1.

// The most panes on screen at once.
export const PANES_MOST = 4;

// Black between neighbouring panes, in shares of the screen's shorter side, so that it is as
// many pixels across as down.
export const GAP = 0.018;

// Where a row with two panes is split, in shares of the width (measured from the left), and
// how far apart the two rows' splits are at least.
const SPLIT_LOW = 0.38;
const SPLIT_HIGH = 0.62;
const SPLIT_APART = 0.05;
// Black left and right of a pane in a row of two, in shares of the width, and above a top
// pane or below a bottom one, in shares of the height. A pane's shape wins over these where
// the two cannot both hold.
const SIDE_LOW = 0.07;
const SIDE_HIGH = 0.22;
const OUTER_LOW = 0;
const OUTER_HIGH = 0.06;
// A pane alone in its row: its width in shares of the screen's width, and how far it reaches
// past the middle on each side at least, so that it is always under the clock.
const LONE_LOW = 0.45;
const LONE_HIGH = 0.7;
const LONE_PAST = 0.1;
// A pane's width over its height, in pixels (turned over on a screen taller than wide).
const SHAPE_LOW = 0.9;
const SHAPE_HIGH = 2.6;
// How far apart, at least, the outer edges of two panes are kept, so that they do not line
// up: left or right edges of panes in different rows (shares of the width), and the top or
// bottom edges of two panes in one row (shares of the height).
const EDGES_APART_ACROSS = 0.012;
const EDGES_APART_DOWN = 0.008;
// Tries at a random cut or split that keeps its edges apart before taking the last one.
const TRIES = 32;

// Seconds (clock ticks) a pane is shown at least before it may be swapped out.
const STAY_LEAST = 8;
// Seconds between one swap and the next, at least; and the most there are without one while
// panes are old enough to go, which is what keeps it changing with no sound.
const SWAP_GAP_LEAST = 4;
const SWAP_GAP_MOST = 20;
// The chance (0 to 1) of a swap on a tick: with no sound, more with the music's energy at its
// fullest, and more again when a strong beat came since the last tick.
const SWAP_QUIET = 0.07;
const SWAP_ENERGY = 0.12;
const SWAP_KICK = 0.15;
// The chances (as weights) that a swapped-out pane's replacement cuts in on the same tick,
// one tick later or two ticks later.
const REPLACE_AFTER = [0.5, 0.3, 0.2];
// The chance (0 to 1) that, while the screen fills, an arrival is followed by an empty tick.
const SKIP_CHANCE = 0.2;
// The chance (0 to 1) that an arrangement aims for four panes rather than three, where four
// are allowed.
const FOUR_CHANCE = 0.7;
// The chance (0 to 1) that a row left with no pane is cut afresh (as one pane or two) rather
// than given a new cut of the same cell; and that a swap in a row of two takes the other pane
// out too, a tick later, so the row can be cut afresh.
const RECUT_CHANCE = 0.35;
const CLEAR_ROW_CHANCE = 0.12;
// Looks to keep ready once the screen is full, for the next swap.
const SPARE = 1;

const clamp = (v, low, high) => Math.min(high, Math.max(low, v));
const lerp = (a, b, t) => a + (b - a) * t;
const copyRect = (r) => ({ x: r.x, y: r.y, width: r.width, height: r.height });
const sameRect = (a, b) =>
  Math.abs(a.x - b.x) < 1e-12 &&
  Math.abs(a.y - b.y) < 1e-12 &&
  Math.abs(a.width - b.width) < 1e-12 &&
  Math.abs(a.height - b.height) < 1e-12;

// The black gaps for a screen of this aspect (width over height in pixels): `across`, the
// width of a gap between panes side by side, in shares of the screen's width, and `down`,
// the height of a gap between panes one over the other, in shares of its height.
export function gapsFor(aspect) {
  const shorter = Math.min(aspect, 1);
  return { across: (GAP * shorter) / aspect, down: GAP * shorter };
}

// The layout is worked out in a frame that is always at least as wide as it is high: the
// screen itself, or the screen turned on its side when it is taller than wide. In the frame,
// `wide` is its width over its height, the row gap is GAP of its height and a column gap is
// GAP / wide of its width.
const frameOf = (aspect) => ({ turned: aspect < 1, wide: aspect < 1 ? 1 / aspect : aspect });
const toScreen = (r, frame) =>
  frame.turned ? { x: r.y, y: r.x, width: r.height, height: r.width } : r;

// The height range of a pane in a row whose depth is `depth`, narrowed where it can be so
// that a width between `widthLow` and `widthHigh` gives a shape within the limits:
// `{ low, high }` if that is possible within the outer margins, or a single height `fit` if
// not (outside the margins, but the shape holds).
function heightsFor(depth, widthLow, widthHigh, wide) {
  const fitHigh = (widthHigh * wide) / SHAPE_LOW;
  const fitLow = (widthLow * wide) / SHAPE_HIGH;
  const low = Math.max(depth - OUTER_HIGH, fitLow);
  const high = Math.min(depth - OUTER_LOW, fitHigh);
  if (low <= high) return { low, high };
  // Too narrow for any height in the margins: lower the pane. Too wide: let it be as tall as
  // the row, and its width give way.
  return { fit: fitHigh < depth - OUTER_HIGH ? fitHigh : depth - OUTER_LOW };
}

// A pane's rectangle in the frame, from its row (0 the top, 1 the bottom), the row's kind and
// split, which cell of the row it is in, and its cut: three numbers from 0 to 1 that place
// its outer edges within whatever ranges the frame allows. The same cut always gives the same
// rectangle at the same aspect, and a nearby one at a nearby aspect.
function frameRect(rowIndex, row, cellIndex, cut, wide) {
  const gapDown = GAP;
  const gapAcross = GAP / wide;
  const depth = 0.5 - gapDown / 2;
  let height;
  let x;
  let width;
  if (row.kind === 'pair') {
    // The room from the screen's edge to the column gap.
    const room = cellIndex === 0 ? row.split - gapAcross / 2 : 1 - row.split - gapAcross / 2;
    const heights = heightsFor(depth, room - SIDE_HIGH, room - SIDE_LOW, wide);
    height = heights.fit ?? lerp(heights.high, heights.low, cut.outward);
    const sideLow = Math.max(SIDE_LOW, room - (SHAPE_HIGH * height) / wide);
    const sideHigh = Math.min(SIDE_HIGH, room - (SHAPE_LOW * height) / wide);
    const side =
      sideLow <= sideHigh
        ? lerp(sideLow, sideHigh, cut.side)
        : clamp(room - (SHAPE_HIGH * height) / wide, 0, room - (SHAPE_LOW * height) / wide);
    width = room - side;
    x = cellIndex === 0 ? side : 1 - side - width;
  } else {
    const most = Math.min(LONE_HIGH, 1 - 2 * SIDE_LOW);
    const heights = heightsFor(depth, LONE_LOW, most, wide);
    height = heights.fit ?? lerp(heights.high, heights.low, cut.outward);
    const shapeLow = (SHAPE_LOW * height) / wide;
    const shapeHigh = (SHAPE_HIGH * height) / wide;
    const widthLow = Math.max(LONE_LOW, shapeLow);
    const widthHigh = Math.min(most, shapeHigh);
    width = widthLow <= widthHigh ? lerp(widthLow, widthHigh, cut.width) : clamp(LONE_LOW, shapeLow, shapeHigh);
    const leftLow = Math.max(SIDE_LOW, 0.5 + LONE_PAST - width);
    const leftHigh = Math.min(1 - SIDE_LOW - width, 0.5 - LONE_PAST);
    x = leftLow <= leftHigh ? lerp(leftLow, leftHigh, cut.side) : 0.5 - width / 2;
  }
  const y = rowIndex === 0 ? 0.5 - gapDown / 2 - height : 0.5 + gapDown / 2;
  return { x, y, width, height };
}

// Whether two panes' outer edges are far enough apart not to line up. `sameRow` compares the
// top edges of two top panes (or bottoms of two bottom ones); otherwise their left edges and
// their right edges are compared.
function apart(a, b, rowIndex, sameRow) {
  if (sameRow) {
    const edgeA = rowIndex === 0 ? a.y : a.y + a.height;
    const edgeB = rowIndex === 0 ? b.y : b.y + b.height;
    return Math.abs(edgeA - edgeB) >= EDGES_APART_DOWN;
  }
  return (
    Math.abs(a.x - b.x) >= EDGES_APART_ACROSS &&
    Math.abs(a.x + a.width - (b.x + b.width)) >= EDGES_APART_ACROSS
  );
}

// Whether a new cut of a cell differs plainly from the cell's last one: its top (or bottom)
// edge moved, and its outer side edge (either side, for a pane alone in its row).
function freshCut(rect, before, rowIndex, row, cellIndex) {
  if (!apart(rect, before, rowIndex, true)) return false;
  const left = Math.abs(rect.x - before.x) >= EDGES_APART_ACROSS;
  const right = Math.abs(rect.x + rect.width - (before.x + before.width)) >= EDGES_APART_ACROSS;
  if (row.kind === 'pair') return cellIndex === 0 ? left : right;
  return left && right;
}

export function createDirector({ random = Math.random, aspect = 16 / 9 } = {}) {
  let screen = Number.isFinite(aspect) && aspect > 0 ? aspect : 16 / 9;
  let frame = frameOf(screen);
  let running = false;
  // Clock ticks since start.
  let now = 0;
  // Ticks to let pass before the next arrival may happen.
  let wait = 0;
  // The tick of the last swap (or of the start).
  let lastSwap = 0;
  // How many panes the arrangement is aiming for.
  let aim = 0;
  // Whether a swap has been asked for (reroll), to be made on the next tick it can be.
  let asked = false;
  // A row whose panes are being taken out one per tick before it is cut afresh, or null.
  let clearing = null;
  let nextId = 1;
  // The two rows. A row is `{ kind, split, cells }`: kind 'lone' or 'pair' ('none' before it
  // is first cut), the split in shares of the width (for a pair), and its cells, left to
  // right. A cell is `{ due, pane, last }`: due while a pane should arrive in it, the pane it
  // holds, and the cut of the pane it held last, which a new pane keeps away from.
  let rows = [];
  // A pane is `{ id, row, cell, cut, since, rect }`.
  const shown = new Map();

  const chance = (p) => random() < p;
  const pick = (list) => list[Math.min(list.length - 1, Math.floor(random() * list.length))];
  const cellCount = () => rows.reduce((sum, row) => sum + row.cells.length, 0);
  const dueCells = () =>
    rows.flatMap((row, r) => row.cells.flatMap((cell, c) => (cell.due ? [{ r, c }] : [])));

  // Four panes most often, sometimes three.
  const drawAim = () => (chance(FOUR_CHANCE) ? PANES_MOST : PANES_MOST - 1);

  // A split for a row of two, away from the other row's split, and leaving room for a pane
  // within the side margins and shape limits on each side at this aspect.
  function drawSplit(other) {
    const roomy = (s) => {
      const depth = 0.5 - GAP / 2;
      return [s, 1 - s].every((part) => {
        const room = part - GAP / frame.wide / 2;
        return room - SIDE_LOW >= (SHAPE_LOW * (depth - OUTER_HIGH)) / frame.wide;
      });
    };
    let split = 0.5;
    for (let n = 0; n < TRIES; n++) {
      split = lerp(SPLIT_LOW, SPLIT_HIGH, random());
      const away = other?.kind !== 'pair' || Math.abs(split - other.split) >= SPLIT_APART;
      if (away && roomy(split)) break;
    }
    return split;
  }

  const makeCells = (count) =>
    Array.from({ length: count }, () => ({ due: true, pane: null, last: null }));

  // Cuts a row afresh as `count` cells (1 or 2), all waiting for a pane.
  function cutRow(r, count) {
    const row = rows[r];
    row.kind = count === 2 ? 'pair' : 'lone';
    row.split = count === 2 ? drawSplit(rows[1 - r]) : 0.5;
    row.cells = makeCells(count);
  }

  // Cuts a row afresh once it holds no panes: one cell or two, towards a newly drawn aim.
  function recut(r) {
    aim = drawAim();
    cutRow(r, clamp(aim - rows[1 - r].cells.length, 1, 2));
  }

  // A cut for a pane arriving in a cell: its outer edges kept away from the panes shown and
  // from the pane the cell held last.
  function drawCut(r, c) {
    const row = rows[r];
    const cell = row.cells[c];
    let cut;
    for (let n = 0; n < TRIES; n++) {
      cut = { outward: random(), side: random(), width: random() };
      const rect = frameRect(r, row, c, cut, frame.wide);
      let fits = [...shown.values()].every((pane) =>
        apart(rect, frameRect(pane.row, rows[pane.row], pane.cell, pane.cut, frame.wide), r, pane.row === r),
      );
      if (fits && cell.last) fits = freshCut(rect, frameRect(r, row, c, cell.last, frame.wide), r, row, c);
      if (fits) break;
    }
    return cut;
  }

  const rectOf = (pane) => toScreen(frameRect(pane.row, rows[pane.row], pane.cell, pane.cut, frame.wide), frame);

  // Cuts a new pane into a cell that is due one, and gives back its id and rectangle.
  function bringIn(r, c) {
    const cell = rows[r].cells[c];
    const cut = drawCut(r, c);
    const pane = { id: nextId++, row: r, cell: c, cut, since: now, rect: null };
    pane.rect = rectOf(pane);
    cell.pane = pane;
    cell.due = false;
    shown.set(pane.id, pane);
    return { id: pane.id, rect: copyRect(pane.rect) };
  }

  // Takes a pane off the screen, leaving its cell empty and not due.
  function takeOut(pane, leave) {
    const cell = rows[pane.row].cells[pane.cell];
    cell.pane = null;
    cell.due = false;
    cell.last = pane.cut;
    shown.delete(pane.id);
    leave.push(pane.id);
  }

  // Ticks until a swapped-out pane's replacement cuts in: 0, 1 or 2.
  function drawDelay() {
    let roll = random() * REPLACE_AFTER.reduce((a, b) => a + b, 0);
    for (let ticks = 0; ticks < REPLACE_AFTER.length; ticks++) {
      roll -= REPLACE_AFTER[ticks];
      if (roll < 0) return ticks;
    }
    return REPLACE_AFTER.length - 1;
  }

  // On a tick with the screen full: perhaps takes one pane out, and plans what follows it.
  function maybeSwap(energy, kick, leave) {
    if (now - lastSwap < SWAP_GAP_LEAST) return;
    const old = [...shown.values()].filter((pane) => now - pane.since >= STAY_LEAST);
    if (!old.length) return;
    const odds = SWAP_QUIET + SWAP_ENERGY * energy + (kick ? SWAP_KICK : 0);
    if (now - lastSwap < SWAP_GAP_MOST && !chance(odds)) return;
    // Older panes are likelier to go.
    let roll = random() * old.reduce((sum, pane) => sum + (now - pane.since - STAY_LEAST + 1), 0);
    let pane = old[old.length - 1];
    for (const candidate of old) {
      roll -= now - candidate.since - STAY_LEAST + 1;
      if (roll < 0) {
        pane = candidate;
        break;
      }
    }
    lastSwap = now;
    const r = pane.row;
    const row = rows[r];
    takeOut(pane, leave);
    const cell = row.cells[pane.cell];
    const neighbour = row.cells.find((c) => c !== cell && c.pane)?.pane;
    if (neighbour && now + 1 - neighbour.since >= STAY_LEAST && chance(CLEAR_ROW_CHANCE)) {
      clearing = r;
      return;
    }
    const emptied = row.cells.length === 1;
    if (emptied && (cellCount() < aim || chance(RECUT_CHANCE))) recut(r);
    else cell.due = true;
    wait = drawDelay();
  }

  // Takes out a pane picked at random, however long it has been shown, and leaves its cell due
  // a new pane at once, with a cut of its own.
  function swapAny(leave) {
    const pane = pick([...shown.values()]);
    asked = false;
    lastSwap = now;
    takeOut(pane, leave);
    rows[pane.row].cells[pane.cell].due = true;
    wait = 0;
  }

  // Takes the next pane out of a row being cleared, and cuts the row afresh once it is empty.
  function clearRow(leave) {
    const row = rows[clearing];
    const pane = row.cells.find((c) => c.pane)?.pane;
    if (pane) takeOut(pane, leave);
    if (!row.cells.some((c) => c.pane)) {
      recut(clearing);
      clearing = null;
      wait = drawDelay();
    }
  }

  return {
    // Clears the screen to the clock alone; the ticks that follow fill it. Gives back the ids
    // of any panes that were shown, which are gone.
    start() {
      const gone = [...shown.keys()];
      shown.clear();
      running = true;
      now = 0;
      lastSwap = 0;
      asked = false;
      clearing = null;
      // The first tick shows the clock alone.
      wait = 1;
      aim = drawAim();
      rows = [
        { kind: 'none', split: 0.5, cells: [] },
        { kind: 'none', split: 0.5, cells: [] },
      ];
      const counts = aim === PANES_MOST ? [2, 2] : chance(0.5) ? [2, 1] : [1, 2];
      cutRow(0, counts[0]);
      cutRow(1, counts[1]);
      return gone;
    },

    // One clock tick: `ready` is how many looks the page has ready to go on now, `energy` the
    // music's level (0 to 1) and `kick` whether a strong beat came since the last tick.
    tick({ ready = 0, energy = 0, kick = false } = {}) {
      const leave = [];
      const arrive = [];
      if (!running) return { leave, arrive };
      now += 1;
      const level = Number.isFinite(energy) ? clamp(energy, 0, 1) : 0;
      if (clearing !== null) clearRow(leave);
      else if (!dueCells().length) {
        // A swap asked for waits for a screen with nothing still to arrive and a look ready to
        // cut straight in, so that the pane stays until its replacement can take its place.
        if (asked && shown.size) {
          if (ready > 0) swapAny(leave);
        } else maybeSwap(level, Boolean(kick), leave);
      }
      if (wait > 0) wait -= 1;
      else if (ready > 0) {
        const due = dueCells();
        if (due.length) {
          const { r, c } = pick(due);
          arrive.push(bringIn(r, c));
          wait = chance(SKIP_CHANCE) ? 1 : 0;
        }
      }
      return { leave, arrive };
    },

    // The panes shown now, oldest first.
    panes() {
      return [...shown.values()].map((pane) => ({ id: pane.id, rect: copyRect(pane.rect) }));
    },

    // How many looks the page should have ready: one for each pane due to arrive, or a spare
    // for the next swap once the screen is full.
    wanted() {
      if (!running) return 0;
      const due = dueCells().length;
      return due > 0 ? due : SPARE;
    },

    // Lays the panes shown out afresh for a screen of a new aspect (width over height in
    // pixels). Gives back the panes whose rectangles changed.
    setAspect(next) {
      if (!Number.isFinite(next) || next <= 0 || next === screen) return [];
      screen = next;
      frame = frameOf(screen);
      const changed = [];
      for (const pane of shown.values()) {
        const rect = rectOf(pane);
        if (!sameRect(rect, pane.rect)) {
          pane.rect = rect;
          changed.push({ id: pane.id, rect: copyRect(rect) });
        }
      }
      return changed;
    },

    // Asks for one pane, picked at random, to cut out on the next tick and a new one to cut
    // into its place, whatever the timing of swaps would have done. Asked again before then,
    // it is still the one swap; while panes are still arriving, or no look is ready, it waits.
    reroll() {
      if (running) asked = true;
    },
  };
}
