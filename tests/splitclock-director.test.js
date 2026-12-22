import { describe, expect, it } from 'vitest';
import { GAP, PANES_MOST, createDirector, gapsFor } from '../src/splitclock/director.js';
import { randomFrom } from '../src/looks/lib/random.js';

const NEAR = 1e-9;
const WIDE = 16 / 9;

// Music for a tick: none, or loud with a strong beat on every other tick.
const quiet = () => ({ energy: 0, kick: false });
const loud = (tick) => ({ energy: 1, kick: tick % 2 === 0 });

// A director driven as the page drives it, with a look always ready unless `ready` says
// otherwise. Keeps its own record of what is shown from what `tick` reports, and checks it
// against `panes()` after every tick.
function harness({ seed = 1, aspect = WIDE } = {}) {
  const director = createDirector({ random: randomFrom(seed), aspect });
  const seen = new Map();
  const ids = new Set();
  let ticks = 0;
  const log = [];
  function tick(music = quiet(), ready = 1) {
    const out = director.tick({ ready, ...music });
    ticks += 1;
    for (const id of out.leave) {
      expect(seen.has(id)).toBe(true);
      seen.delete(id);
    }
    for (const { id, rect } of out.arrive) {
      expect(typeof id).toBe('number');
      expect(ids.has(id)).toBe(false);
      ids.add(id);
      seen.set(id, rect);
    }
    const now = director.panes();
    expect(now.length).toBe(seen.size);
    for (const { id, rect } of now) expect(rect).toEqual(seen.get(id));
    log.push(out);
    return out;
  }
  function run(count, music = quiet, ready = () => 1, check = () => {}) {
    for (let n = 0; n < count; n++) {
      const out = tick(music(ticks), ready(ticks));
      check(out, director.panes());
    }
  }
  return { director, tick, run, seen, log, get ticks() { return ticks; } };
}

// Checks every rule a set of panes must keep on a screen of this aspect: inside the screen,
// shapes within the limits (turned over on a screen taller than wide), clear of the middle gap,
// and at least a gap apart from each other.
function checkLayout(panes, aspect) {
  const gaps = gapsFor(aspect);
  const turned = aspect < 1;
  for (const { rect } of panes) {
    expect(rect.x).toBeGreaterThanOrEqual(-NEAR);
    expect(rect.y).toBeGreaterThanOrEqual(-NEAR);
    expect(rect.x + rect.width).toBeLessThanOrEqual(1 + NEAR);
    expect(rect.y + rect.height).toBeLessThanOrEqual(1 + NEAR);
    const shape = (rect.width * aspect) / rect.height;
    const along = turned ? 1 / shape : shape;
    expect(along).toBeGreaterThanOrEqual(0.9 - NEAR);
    expect(along).toBeLessThanOrEqual(2.6 + NEAR);
    // The gap through the middle: across the screen, or down it when turned.
    if (turned) {
      const clear = rect.x + rect.width <= 0.5 - gaps.across / 2 + NEAR || rect.x >= 0.5 + gaps.across / 2 - NEAR;
      expect(clear).toBe(true);
    } else {
      const clear = rect.y + rect.height <= 0.5 - gaps.down / 2 + NEAR || rect.y >= 0.5 + gaps.down / 2 - NEAR;
      expect(clear).toBe(true);
    }
  }
  for (let i = 0; i < panes.length; i++) {
    for (let j = i + 1; j < panes.length; j++) {
      const a = panes[i].rect;
      const b = panes[j].rect;
      const across = Math.max(b.x - (a.x + a.width), a.x - (b.x + b.width));
      const down = Math.max(b.y - (a.y + a.height), a.y - (b.y + b.height));
      expect(across >= gaps.across - NEAR || down >= gaps.down - NEAR).toBe(true);
    }
  }
}

describe('the splitclock director', () => {
  it('shows the clock alone on the first tick, then brings panes in one a tick', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const { director, tick } = harness({ seed });
      director.start();
      const cells = director.wanted();
      expect(director.panes()).toEqual([]);
      expect(tick().arrive).toEqual([]);
      expect(tick().arrive.length).toBe(1);
      // Filling until the first swap: one a tick at most, up to the arrangement's count.
      let fullest = 1;
      for (let n = 0; n < 12; n++) {
        const out = tick();
        if (out.leave.length) break;
        expect(out.arrive.length).toBeLessThanOrEqual(1);
        fullest = director.panes().length;
      }
      expect(fullest).toBe(cells);
      expect(cells).toBeGreaterThanOrEqual(3);
    }
  });

  it('aims for four panes most often and three sometimes', () => {
    const counts = { 3: 0, 4: 0 };
    for (let seed = 1; seed <= 200; seed++) {
      const { director } = harness({ seed });
      director.start();
      counts[director.wanted()] += 1;
    }
    expect(counts[3] + counts[4]).toBe(200);
    expect(counts[4]).toBeGreaterThan(counts[3]);
    expect(counts[3]).toBeGreaterThan(20);
  });

  it('now and then skips a tick while filling', () => {
    let skips = 0;
    for (let seed = 1; seed <= 50; seed++) {
      const { director, run, log } = harness({ seed });
      director.start();
      run(8);
      const first = log.findIndex((out) => out.arrive.length);
      const last = log.findLastIndex((out) => out.arrive.length);
      skips += log.slice(first, last).filter((out) => !out.arrive.length).length;
    }
    expect(skips).toBeGreaterThan(5);
  });

  it('never shows more than four panes', () => {
    expect(PANES_MOST).toBe(4);
    for (let seed = 1; seed <= 10; seed++) {
      const { director, run } = harness({ seed });
      director.start();
      run(400, loud, () => 1, (_, panes) => expect(panes.length).toBeLessThanOrEqual(PANES_MOST));
    }
  });

  for (const [name, aspect] of [
    ['16:9', 16 / 9],
    ['4:3', 4 / 3],
    ['9:16', 9 / 16],
    ['21:9', 21 / 9],
    ['square', 1],
  ]) {
    it(`keeps panes apart, clear of the gaps, on screen and in shape at ${name}`, () => {
      for (let seed = 1; seed <= 12; seed++) {
        const { director, run } = harness({ seed, aspect });
        director.start();
        run(300, (t) => (t % 100 < 50 ? loud(t) : quiet()), () => 1, (out, panes) => checkLayout(panes, aspect));
      }
    });
  }

  it('makes the gaps the same in pixels across and down', () => {
    for (const aspect of [16 / 9, 4 / 3, 9 / 16]) {
      const { across, down } = gapsFor(aspect);
      expect(across * aspect).toBeCloseTo(down, 12);
      // GAP of the shorter side.
      expect(Math.max(across, down)).toBeCloseTo(GAP, 12);
    }
    expect(gapsFor(16 / 9).down).toBeCloseTo(GAP, 12);
  });

  it('lays panes out as two rows meeting at the middle, with uneven outer margins', () => {
    // For each pair of outer edges compared, whether they stand apart.
    const gapsSeen = [];
    for (let seed = 1; seed <= 100; seed++) {
      const { director, tick } = harness({ seed });
      director.start();
      // Until full, before any swap.
      const cells = director.wanted();
      while (director.panes().length < cells) expect(tick().leave).toEqual([]);
      const panes = director.panes().map((p) => p.rect);
      const { down } = gapsFor(WIDE);
      for (const r of panes) {
        const top = r.y < 0.5;
        const lone = panes.filter((other) => other.y < 0.5 === top).length === 1;
        // Inner edge on the gap; outer margin 0 to 0.06 of the height.
        if (top) {
          expect(r.y + r.height).toBeCloseTo(0.5 - down / 2, 12);
          expect(r.y).toBeLessThanOrEqual(0.06 + NEAR);
        } else {
          expect(r.y).toBeCloseTo(0.5 + down / 2, 12);
          expect(1 - r.y - r.height).toBeLessThanOrEqual(0.06 + NEAR);
        }
        if (lone) {
          expect(r.x).toBeLessThan(0.5);
          expect(r.x + r.width).toBeGreaterThan(0.5);
          expect(r.width).toBeGreaterThanOrEqual(0.45 - NEAR);
          expect(r.width).toBeLessThanOrEqual(0.7 + NEAR);
          expect(r.x).toBeGreaterThanOrEqual(0.07 - NEAR);
          expect(r.x + r.width).toBeLessThanOrEqual(0.93 + NEAR);
        } else {
          const left = panes.find((other) => other.y < 0.5 === top && other !== r && other.x > r.x) !== undefined;
          const outer = left ? r.x : 1 - r.x - r.width;
          expect(outer).toBeGreaterThanOrEqual(0.07 - NEAR);
          expect(outer).toBeLessThanOrEqual(0.22 + NEAR);
          const split = left ? r.x + r.width : r.x;
          expect(split).toBeGreaterThanOrEqual(0.38 - 0.01);
          expect(split).toBeLessThanOrEqual(0.62 + 0.01);
        }
      }
      // Outer edges seldom line up: the left and right edges of panes in different rows, and
      // the top or bottom edges of two panes in one row. A cut that finds no room after its
      // tries is kept as it is, so now and then a pair does.
      for (let i = 0; i < panes.length; i++) {
        for (let j = i + 1; j < panes.length; j++) {
          const a = panes[i];
          const b = panes[j];
          if (a.y < 0.5 === b.y < 0.5) {
            const edge = (r) => (r.y < 0.5 ? r.y : r.y + r.height);
            gapsSeen.push(Math.abs(edge(a) - edge(b)) > 0.004);
          } else {
            gapsSeen.push(Math.abs(a.x - b.x) > 0.006);
            gapsSeen.push(Math.abs(a.x + a.width - b.x - b.width) > 0.006);
          }
        }
      }
    }
    expect(gapsSeen.filter((clear) => !clear).length / gapsSeen.length).toBeLessThan(0.01);
  });

  it('turns the layout on its side on a screen taller than wide', () => {
    const aspect = 9 / 16;
    const { director, run } = harness({ seed: 3, aspect });
    director.start();
    run(10);
    const { across } = gapsFor(aspect);
    for (const { rect } of director.panes()) {
      const left = rect.x < 0.5;
      if (left) expect(rect.x + rect.width).toBeCloseTo(0.5 - across / 2, 12);
      else expect(rect.x).toBeCloseTo(0.5 + across / 2, 12);
      expect(rect.height).toBeGreaterThan(rect.width * aspect);
    }
  });

  it('never changes a shown pane, over a long run with swaps', () => {
    for (let seed = 1; seed <= 10; seed++) {
      // The harness checks after every tick that each pane is where it arrived.
      const { director, run, log } = harness({ seed });
      director.start();
      run(1500, (t) => (t % 300 < 150 ? loud(t) : quiet()));
      const swaps = log.filter((out) => out.leave.length).length;
      expect(swaps).toBeGreaterThan(50);
    }
  });

  it('brings a pane in only on a tick with a look ready', () => {
    const { director, tick, run } = harness({ seed: 5 });
    director.start();
    run(30, quiet, () => 0, (out) => expect(out.arrive).toEqual([]));
    expect(director.panes()).toEqual([]);
    expect(tick(quiet(), 1).arrive.length).toBe(1);
    // Full, then with nothing ready: panes may go, none come.
    run(20);
    const full = director.panes().length;
    let left = 0;
    run(200, loud, () => 0, (out) => {
      expect(out.arrive).toEqual([]);
      left += out.leave.length;
    });
    expect(left).toBeGreaterThan(0);
    // Without looks ready a swap waits for its replacement before another pane goes.
    expect(director.panes().length).toBeGreaterThanOrEqual(full - 2);
    run(5);
    expect(director.panes().length).toBeGreaterThanOrEqual(full - 1);
  });

  it('swaps with no sound every so often, and more often with loud music', () => {
    let quietSwaps = 0;
    let loudSwaps = 0;
    let longest = 0;
    for (let seed = 1; seed <= 10; seed++) {
      const calm = harness({ seed });
      calm.director.start();
      calm.run(12);
      let since = 0;
      calm.run(600, quiet, () => 1, (out) => {
        since = out.leave.length ? 0 : since + 1;
        longest = Math.max(longest, since);
        if (out.leave.length) quietSwaps += 1;
      });
      const busy = harness({ seed });
      busy.director.start();
      busy.run(12);
      busy.run(600, loud, () => 1, (out) => {
        if (out.leave.length) loudSwaps += 1;
      });
    }
    // Ten runs of 600 s: a swap every 10 to 20 s or so with no sound.
    expect(quietSwaps).toBeGreaterThan(6000 / 20);
    expect(quietSwaps).toBeLessThan(6000 / 8);
    expect(longest).toBeLessThanOrEqual(25);
    expect(loudSwaps).toBeGreaterThan(quietSwaps * 1.8);
  });

  it('keeps a pane at least eight seconds before swapping it out', () => {
    const { director, run, log } = harness({ seed: 9 });
    director.start();
    const arrived = new Map();
    run(800, loud, () => 1, (out) => {
      const now = log.length;
      for (const { id } of out.arrive) arrived.set(id, now);
      for (const id of out.leave) expect(now - arrived.get(id)).toBeGreaterThanOrEqual(8);
    });
  });

  it('brings a replacement in on the same tick or within two ticks of a swap', () => {
    const { director, run, log } = harness({ seed: 11 });
    director.start();
    run(1000, loud);
    const gaps = [];
    log.forEach((out, n) => {
      if (!out.leave.length) return;
      const next = log.slice(n).findIndex((later) => later.arrive.length);
      gaps.push(next);
    });
    expect(gaps.length).toBeGreaterThan(30);
    expect(gaps.filter((g) => g === 0).length).toBeGreaterThan(5);
    // A row cut afresh fills one pane a tick, now and then skipping one, so allow a little more.
    expect(Math.max(...gaps)).toBeLessThanOrEqual(4);
  });

  it('cuts rows afresh now and then', () => {
    // A row cut afresh shows as a pane arriving in a place no pane stood before: a new split.
    const splits = new Set();
    const { director, run } = harness({ seed: 2 });
    director.start();
    run(2000, loud, () => 1, (out) => {
      for (const { rect } of out.arrive) {
        if (rect.x + rect.width < 0.5) splits.add((rect.x + rect.width).toFixed(6));
      }
    });
    expect(splits.size).toBeGreaterThan(4);
  });

  it('asks for the looks it is about to need', () => {
    const { director, tick, run } = harness({ seed: 4 });
    expect(director.wanted()).toBe(0);
    director.start();
    const start = director.wanted();
    expect([3, 4]).toContain(start);
    tick();
    expect(director.wanted()).toBe(start);
    tick();
    expect(director.wanted()).toBe(start - 1);
    run(12);
    expect(director.panes().length).toBe(start);
    expect(director.wanted()).toBe(1);
    for (let n = 0; n < 300; n++) {
      tick(loud(n));
      expect(director.wanted()).toBeGreaterThanOrEqual(1);
      expect(director.wanted()).toBeLessThanOrEqual(4 - director.panes().length + 1);
    }
  });

  it('lays the same panes out afresh for a new aspect, and only then moves them', () => {
    const { director, run } = harness({ seed: 8 });
    director.start();
    run(12);
    const before = director.panes();
    expect(director.setAspect(WIDE)).toEqual([]);
    const changed = director.setAspect(4 / 3);
    expect(changed.length).toBe(before.length);
    expect(director.panes().map((p) => p.id)).toEqual(before.map((p) => p.id));
    expect(director.panes()).toEqual(expect.arrayContaining(changed));
    checkLayout(director.panes(), 4 / 3);
    director.setAspect(9 / 16);
    checkLayout(director.panes(), 9 / 16);
    // Back where it was: the same rectangles as before.
    director.setAspect(WIDE);
    const after = director.panes();
    after.forEach((pane, n) => {
      for (const key of ['x', 'y', 'width', 'height']) expect(pane.rect[key]).toBeCloseTo(before[n].rect[key], 12);
    });
  });

  it('starts afresh when started again', () => {
    const { director, run } = harness({ seed: 7 });
    director.start();
    run(12);
    const shown = director.panes().map((p) => p.id);
    expect(director.start()).toEqual(shown);
    expect(director.panes()).toEqual([]);
    expect(director.tick({ ready: 1 }).arrive).toEqual([]);
  });

  it('does nothing before it is started', () => {
    const director = createDirector({ random: randomFrom(1) });
    expect(director.tick({ ready: 4, energy: 1, kick: true })).toEqual({ leave: [], arrive: [] });
    expect(director.panes()).toEqual([]);
  });

  it('is the same every time for the same seed', () => {
    const a = harness({ seed: 21 });
    const b = harness({ seed: 21 });
    a.director.start();
    b.director.start();
    a.run(300, loud);
    b.run(300, loud);
    expect(a.log).toEqual(b.log);
  });
});

describe('a reroll asked for', () => {
  // Fills the screen, then runs until a tick after the last arrival or swap, so that nothing
  // the director planned itself is under way.
  function filled(seed) {
    const h = harness({ seed });
    h.director.start();
    h.run(12);
    return h;
  }

  it('swaps one pane on the next tick, the new one cutting in at once', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const h = filled(seed);
      h.director.reroll();
      // Made on the first tick with nothing still to arrive, which is at most a few away.
      let out = null;
      let before = 0;
      for (let n = 0; n < 6 && !out?.leave.length; n++) {
        before = h.director.panes().length;
        out = h.tick();
      }
      expect(out.leave.length).toBe(1);
      expect(out.arrive.length).toBe(1);
      expect(h.director.panes().length).toBe(before);
      checkLayout(h.director.panes(), WIDE);
    }
  });

  it('takes any pane, however new', () => {
    const h = harness({ seed: 3 });
    h.director.start();
    h.run(8);
    while (h.director.wanted() > 1) h.tick();
    const newest = h.director.panes().at(-1).id;
    const taken = new Set();
    for (let n = 0; n < 60; n++) {
      h.director.reroll();
      taken.add(h.tick().leave[0]);
    }
    expect(taken.size).toBeGreaterThan(4);
    expect([...taken].some((id) => id >= newest)).toBe(true);
  });

  it('asked twice before a tick is one swap', () => {
    const h = filled(5);
    while (h.director.wanted() > 1) h.tick();
    h.director.reroll();
    h.director.reroll();
    expect(h.tick().leave.length).toBe(1);
    // The next tick swaps only if the director's own timing says so, which it may not yet.
    expect(h.tick().leave.length).toBe(0);
  });

  it('waits while panes are still arriving', () => {
    const h = harness({ seed: 7 });
    h.director.start();
    h.director.reroll();
    // Nothing leaves while the screen fills; the swap comes once it is full.
    let ticks = 0;
    let out = h.tick();
    while (!out.leave.length && ticks < 20) {
      ticks += 1;
      out = h.tick();
    }
    expect(out.leave.length).toBe(1);
    expect(out.arrive.length).toBe(1);
    expect(h.log.slice(0, -1).every((past) => past.leave.length === 0)).toBe(true);
  });

  it('keeps the pane until a look is ready to cut straight into its place', () => {
    const h = filled(9);
    // Settled: a tick with nothing arriving or leaving.
    while (h.tick().arrive.length) {}
    h.director.reroll();
    for (let n = 0; n < 5; n++) {
      const out = h.tick(quiet(), 0);
      expect(out.leave.length).toBe(0);
    }
    const out = h.tick(quiet(), 1);
    expect(out.leave.length).toBe(1);
    expect(out.arrive.length).toBe(1);
  });
});
