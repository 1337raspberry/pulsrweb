// Where everything in `sprue` lies: the parts' homes on a finished machine, and their seats on
// the runners in the order of the spectrum. Plain arithmetic, without three.js.
import { ACCENT, DARK, PARTS } from './sprue-kits.js';

// Every part of a kit, with a name of its own: its kind, and which of that kind it is.
export function machine(kit) {
  const count = {};
  return kit.machine.flatMap(([kind, plastic, x, y, turn, both]) => (both ? [1, -1] : [1]).map((side) => {
    count[kind] = (count[kind] ?? 0) + 1;
    return { name: `${kind}${count[kind]}`, kind, plastic, x: x * side, y: y - kit.y, turn: ((turn * side) * Math.PI) / 180, side };
  }));
}

// The kinds that go on the runners' far end, small and many, in the order they are taken; what
// is left over of a row is filled with them.
const SMALL = ['tip', 'bolt', 'vernier', 'handle', 'tip', 'vent', 'bolt', 'hook', 'finger', 'tip', 'bolt', 'vernier'];

// In heights: a unit of the large parts and of the small on the runners; the rails; and how far
// apart the columns of parts stand.
export const UNIT = 0.00104;
const SMALL_UNIT = 0.00128;
export const RAILS = [0.262, -0.03, -0.3, -0.57, -0.84];
export const FEED = 0.47;
const GAP = 0.019;
const SMALL_HIGH = 5;
// How far the rails run on past the spectrum's two ends.
const PAST = 0.3;
// The clear parts are moulded larger than they are used: the long ones and the others.
const STRIP = 1.06;
const LARGER = 1.35;

// The bands stand wider at the bass than at the treble, as the parts do. `across` is 0 to 1
// from the runner's left end to its right, and so is a band.
const WIDER = 0.5;
export const acrossOf = (band) => band * (1 + WIDER) - band * band * WIDER;
export const bandAt = (across) => (1 + WIDER - Math.sqrt(Math.max((1 + WIDER) ** 2 - 4 * WIDER * Math.min(Math.max(across, 0), 1), 0))) / (2 * WIDER);

// Lays the runners out for a sheet `wide` heights across. Gives the parts with their seats
// (in heights, y up, about the picture's middle), the runners' bars, the gates and the number
// tags; `on` is which of the two runners each belongs to: 0 the kit's own, 1 the clear one.
export function lay(wide, bandCount, kit) {
  const left = -wide / 2;
  const { grand, rows, strip, clears } = kit;
  const parts = machine(kit);
  const byName = Object.fromEntries(parts.map((part) => [part.name, part]));
  const bars = [];
  const gates = [];
  const tags = [];
  const placed = new Set([grand, rows, strip, clears].flat(3));
  const large = parts.filter(({ kind, name }) => !SMALL.includes(kind) && !placed.has(name));
  const waiting = parts.filter(({ kind, name }) => SMALL.includes(kind) && !placed.has(name));
  const size = ({ kind }, unit) => (PARTS[kind].laid ? [PARTS[kind].h * unit, PARTS[kind].w * unit] : [PARTS[kind].w * unit, PARTS[kind].h * unit]);
  const broadest = (names, unit) => Math.max(...names.map((name) => size(byName[name], unit)[0]));
  const seat = (part, x, y, unit, on = 0) => Object.assign(part, { seat: { x, y, unit, on, turn: PARTS[part.kind].laid ? Math.PI / 2 : 0 } });

  // A column of parts hung between two rails.
  const hang = (names, x, top, foot, unit, on = 0) => {
    const list = names.map((name) => (typeof name === 'string' ? byName[name] : name));
    const high = list.reduce((sum, part) => sum + size(part, unit)[1], 0);
    const gap = (top - foot - high) / (list.length + 1);
    let y = top;
    list[0].tagged = top;
    for (const [i, part] of list.entries()) {
      const [w, h] = size(part, unit);
      const at = y - gap - h / 2;
      seat(part, x, at, unit, on);
      const spots = w > 0.13 ? [-0.27, 0.27] : [0];
      for (const spot of spots) gates.push({ x: x + spot * w, from: y + (i ? h * 0.12 : 0), to: at + h * 0.3, on });
      y -= gap + h;
      if (i === list.length - 1) gates.push({ x: x + (spots.length > 1 ? 0.1 * w : 0), from: foot, to: at - h * 0.3, on });
    }
    return list;
  };

  let turn = 0;
  const small = () => {
    for (let k = 0; k < SMALL.length; k++) {
      const kind = SMALL[(turn + k) % SMALL.length];
      const at = waiting.findIndex((part) => part.kind === kind && !part.seat);
      if (at >= 0) {
        turn += k + 1;
        return waiting.splice(at, 1)[0];
      }
    }
    // None left: a spare, which has a seat and no home.
    const kind = SMALL[turn++ % SMALL.length];
    const spare = { name: `spare${turn}`, kind, plastic: kind === 'tip' ? ACCENT : DARK, side: 1, turn: 0, spare: true };
    parts.push(spare);
    return spare;
  };

  // What the grand parts take of the two rows they hang over.
  const grandWide = grand.reduce((sum, name) => sum + broadest([name], UNIT) + GAP, 0);
  [...rows, large.map(({ name }) => name)].forEach((row, r) => {
    const [top, foot] = [RAILS[r], RAILS[r + 1]];
    let x = left + 0.03;
    if (r === 1) {
      for (const name of grand) {
        const broad = broadest([name], UNIT);
        hang([name], x + broad / 2, RAILS[1], RAILS[3], UNIT);
        x += broad + GAP;
      }
      bars.push({ x0: x, x1: x, y0: RAILS[3], y1: RAILS[1], on: 0 });
      x += 0.006;
    }
    if (r === 2) x += grandWide + 0.006;
    for (const column of row) {
      const names = [column].flat();
      const broad = broadest(names, UNIT);
      hang(names, x + broad / 2 + GAP / 2, top, foot, UNIT);
      x += broad + GAP;
    }
    if (r === 3) {
      // Whatever has no seat yet.
      while (waiting.length) {
        hang(Array.from({ length: Math.min(SMALL_HIGH, waiting.length) }, small), x + 0.02, top, foot, SMALL_UNIT);
        x += 0.05;
      }
      return;
    }
    bars.push({ x0: x + 0.004, x1: x + 0.004, y0: foot, y1: top, on: 0 });
    x += 0.012;
    // The small ones, in narrow columns to the end of the row.
    while (x < left + wide) {
      const list = Array.from({ length: SMALL_HIGH }, small);
      const broad = Math.max(0.026, ...list.map((part) => size(part, SMALL_UNIT)[0]));
      hang(list, x + broad / 2 + GAP / 2, top, foot, SMALL_UNIT);
      x += broad + GAP * 0.72;
    }
  });
  RAILS.forEach((y) => bars.push({ x0: left - PAST, x1: left + wide + PAST, y0: y, y1: y, on: 0 }));

  // The feed: a channel for every band, from the runner over the picture down to the first.
  const feeds = Array.from({ length: bandCount }, (_, i) => left + acrossOf((i + 0.5) / bandCount) * wide);
  bars.push({ x0: left - PAST, x1: left + wide + PAST, y0: FEED, y1: FEED, on: 0 });

  // The clear runner, about its own middle and lying another way.
  const [cw, ch] = [0.7, 0.29];
  strip.forEach((name, i) => hang([name], 0.02 + ((i + 0.5) / strip.length - 0.5) * cw, -ch / 2 + 0.105, -ch / 2, UNIT * STRIP, 1));
  let x = -cw / 2 + 0.03;
  for (const names of clears) {
    const broad = broadest(names, UNIT * LARGER);
    hang(names, x + broad / 2, ch / 2, -ch / 2 + 0.105, UNIT * LARGER, 1);
    x += broad + 0.05;
  }
  for (const y of [-ch / 2, -ch / 2 + 0.105, ch / 2]) bars.push({ x0: -cw / 2, x1: cw / 2, y0: y, y1: y, on: 1 });
  for (const at of [-cw / 2, cw / 2]) bars.push({ x0: at, x1: at, y0: -ch / 2, y1: ch / 2, on: 1 });
  bars.push({ x0: cw / 2, x1: cw / 2 + 0.6, y0: ch / 2 - 0.08, y1: ch / 2 - 0.08, on: 1 });

  parts.forEach((part, i) => {
    part.number = i + 1;
    if (part.tagged !== undefined) tags.push({ number: part.number, x: part.seat.x, y: part.tagged - 0.012, on: part.seat.on });
  });
  return { parts: parts.filter((part) => part.seat), bars, gates, tags, feeds };
}
