// The two ways a path over the sheet is grown: a loop, as the outline of an area that is added to
// and cut from, and a walk, laid down run by run. Both give lists of cell numbers and neither
// ever touches itself: two cells share so much as a corner only when they are next to one
// another in the path, or either side of a turn.

const between = (random, a, b) => a + Math.floor(random() * (b - a + 1));

// ---- loops ----

// The outline of the area `inside` (a flag for each grid point) as cells in order, or null when
// it is in several pieces or touches itself.
function outline(grid, inside, work) {
  const { count, corner, next, around } = grid;
  const { out, at, list } = work;
  let total = 0;
  let first = -1;
  for (let c = 0; c < count; c++) {
    let way = -1;
    for (let h = 0; h < 4; h++) if (inside[corner[c * 4 + h]] && !inside[corner[c * 4 + ((h + 3) & 3)]]) { if (way >= 0) return 0; way = h; }
    out[c] = way;
    at[c] = -1;
    if (way >= 0) { total++; first = c; }
  }
  if (total < 8) return 0;
  let c = first;
  let i = 0;
  do { at[c] = i; list[i++] = c; c = next[c * 4 + out[c]]; } while (c !== first && i <= total);
  if (i !== total) return 0;
  for (let k = 0; k < total; k++) {
    const near = around[list[k]];
    for (let j = 0; j < near.length; j++) {
      const t = at[near[j]];
      if (t < 0) continue;
      const apart = Math.abs(t - k);
      if (Math.min(apart, total - apart) > 2) return 0;
    }
    // The three cells about the near corner all lie side by side: a path takes two at most.
    if (grid.beside[list[k]].has(list[(k + 2) % total])) return 0;
  }
  return total;
}

// What the liking counts for, against being a cell or two off the length asked for.
const LIKING = 0.7;

// `want`: what is asked of the loop: `length`, `shares` (of the three faces), `turns` and
// `run`, the longest straight stretch. `same`: the symmetries it is to keep, by number.
// Every cell is also given a liking of its own, new each time, so that the same wants lead
// somewhere else on another day.
// The area is changed a rectangle at a time and changes for the worse are taken less and less.
export function growLoop(grid, random, want, same = [0], tries = 260) {
  const { n, pointAt, pointDeep, pointImage, rim, face, turned, over } = grid;
  const inside = new Uint8Array(rim + 1);
  const kept = new Uint8Array(rim + 1);
  const liking = Float32Array.from({ length: grid.count }, () => random() - 0.5);
  const work = { out: new Int8Array(grid.count), at: new Int16Array(grid.count), list: new Int16Array(grid.count + 1) };
  const block = (f, i0, i1, j0, j1, on) => {
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (const s of same) inside[pointImage[s][pointAt[f][i][j]]] = on;
  };
  // Begin about the near corner, or for a loop that keeps to two faces along the edge they share.
  const start = Math.min(n - 1, between(random, 1, Math.max(1, n - 2)));
  for (let i = 0; i < rim; i++) inside[i] = pointDeep[i] < start ? 1 : 0;
  const cost = (total) => {
    const { list, out } = work;
    const on = [0, 0, 0];
    let turns = 0;
    let run = 1;
    let longest = 0;
    let short = 0;
    let liked = 0;
    for (let k = 0; k < total; k++) {
      const c = list[k];
      liked += liking[c];
      const to = list[(k + 1) % total];
      on[face[c]]++;
      if (turned[c * 4 + out[c]] !== out[to]) { turns++; if (run === 1) short++; run = 1; } else if (over[c * 4 + out[c]]) run = 1; else run++;
      longest = Math.max(longest, run);
    }
    let e = ((total - want.length) / 3) ** 2 + ((turns - want.turns) / 2) ** 2 + Math.max(0, want.run - longest) ** 2 + (short / 2) ** 2 / 2 - LIKING * liked;
    for (let f = 0; f < 3; f++) e += ((on[f] / total - want.shares[f]) / 0.09) ** 2;
    return e;
  };
  let total = outline(grid, inside, work);
  let now = total ? cost(total) : 1e6;
  let best = null;
  let least = 1e6;
  for (let t = 0; t < tries; t++) {
    kept.set(inside);
    const f = between(random, 0, 2);
    const wide = between(random, 1, 3);
    const tall = between(random, 1, 3);
    const i = between(random, 2 - wide, n);
    const j = between(random, 2 - tall, n);
    block(f, Math.max(1, i), Math.min(n, i + wide - 1), Math.max(1, j), Math.min(n, j + tall - 1), random() < 0.5 ? 1 : 0);
    inside[rim] = 0;
    total = outline(grid, inside, work);
    const e = total ? cost(total) : Infinity;
    const heat = 6 * (1 - t / tries) ** 2 + 0.05;
    if (e <= now || random() < Math.exp((now - e) / heat)) {
      now = e;
      if (e < least) { least = e; best = Array.from(work.list.subarray(0, total)); }
    } else inside.set(kept);
  }
  return best;
}

// ---- walks ----

// The cells taken so far, by one walk or by several that must keep clear of one another.
export function createGround(grid) {
  const at = new Int32Array(grid.count).fill(-1);
  return {
    at,
    // Whether step `k` of a walk may stand on `c`: `k` counts on from the walk's own base, and
    // walks are based so far apart that no step of one is ever near a step of another.
    free(c, k) {
      if (c < 0 || at[c] >= 0) return false;
      const near = grid.around[c];
      for (let j = 0; j < near.length; j++) {
        const t = at[near[j]];
        if (t < 0) continue;
        if (k - t > 2 || t > k) return false;
        if (k - t === 2 && grid.beside[c].has(near[j])) return false;
      }
      return true;
    },
  };
}

const APART = 1000;

// One walk: from `start` along heading `h`, then the runs of `plan` in turn, each `{ turn, run }`:
// `turn` is 1 for left, -1 for right and 0 for straight on, `run` how many steps, or Infinity to
// go on until something is in the way, with `keep` cells left clear in front of it. `rim` cells
// are left clear along the outline. `mirror`, a symmetry's number, lays the walk's mirror
// image down with it. Gives the cells, or null when a run could not be walked.
export function walk(grid, ground, { start, h, plan, most, rim = 0, mirror = 0, base = 0 }) {
  const { next, turned, deep, n, image } = grid;
  const { at } = ground;
  const other = mirror ? image[mirror] : null;
  const list = [];
  const undo = () => { for (const c of list) { at[c] = -1; if (other) at[other[c]] = -1; } return null; };
  const put = (c) => {
    const k = base + list.length;
    if (!ground.free(c, k) || deep[c] > n - 1 - rim) return false;
    if (other) {
      // The image keeps clear of the walk itself, but for where the two set off side by side.
      const m = other[c];
      if (m === c) return false;
      at[c] = k;
      const ok = grid.beside[c].has(m) ? list.length === 0 : ground.free(m, k + APART);
      if (!ok) { at[c] = -1; return false; }
      at[m] = k + APART;
    } else at[c] = k;
    list.push(c);
    return true;
  };
  if (!put(start)) return null;
  let c = start;
  for (const { turn, run, keep = 1 } of plan) {
    h = (h + turn + 4) & 3;
    let gone = 0;
    while (gone < run && list.length < most) {
      if (run === Infinity) {
        // Look on past the next cell, so that a strand is left as wide a gap as it asks for.
        let a = c;
        let way = h;
        let clear = true;
        for (let k = 0; k < keep && clear; k++) {
          const to = next[a * 4 + way];
          if (to < 0 || deep[to] > n - 1 - rim) { clear = k > 0; break; }
          way = turned[a * 4 + way];
          a = to;
          if (at[a] >= 0) clear = false;
          else if (k > 0) for (const x of grid.beside[a]) if (at[x] >= 0 && x !== c) clear = false;
        }
        if (!clear) break;
      }
      const to = next[c * 4 + h];
      if (to < 0 || !put(to)) { if (run === Infinity) break; return undo(); }
      h = turned[c * 4 + h];
      c = to;
      gone++;
    }
    if (list.length >= most) break;
    if (run === Infinity && gone < 2) break;
  }
  return list;
}

// Takes a walk back off the ground.
export function lift(grid, ground, list, mirror = 0) {
  for (const c of list) { ground.at[c] = -1; if (mirror) ground.at[grid.image[mirror][c]] = -1; }
}
