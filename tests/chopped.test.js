import { describe, expect, it } from 'vitest';
import { HUGE, PLAIN, ROLLED, TURNED, createEdit } from '../src/looks/print/chopped-edit.js';

// The same numbers every time, so that a fault can be found again.
function dice(seed) {
  let n = seed;
  return () => {
    n = (n * 16807) % 2147483647;
    return n / 2147483647;
  };
}

const DT = 1 / 60;
const ASPECT = 1.6;

// Runs an edit for `seconds` at two beats a second, and looks at it on every frame.
function play(edit, seconds, each = () => {}, more = {}) {
  for (let i = 0; i < seconds * 60; i++) {
    const now = i * DT;
    edit.step({ now, dt: DT, beat: i % 30 === 0, loud: 1, aspect: ASPECT, ...more, drop: more.dropAt === i });
    each(now, i);
  }
}

describe('the cut-up break', () => {
  it('has a whole edit on the bench from the first frame', () => {
    const edit = createEdit({ chance: dice(7) });
    edit.step({ now: 0, dt: DT, loud: 0, aspect: ASPECT });
    expect(edit.slabs.length).toBeGreaterThan(5);
  });

  it('fills the bench exactly, whatever is cut', () => {
    for (const seed of [3, 11, 200]) {
      const edit = createEdit({ chance: dice(seed) });
      play(edit, 40, () => {
        const wide = edit.slabs.reduce((sum, each) => sum + each.homeW, 0);
        const left = Math.min(...edit.slabs.map((each) => each.homeX - each.homeW / 2));
        expect(left + wide).toBeCloseTo(edit.live.x - edit.live.w / 2, 5);
        for (const each of edit.slabs) expect(each.homeW).toBeGreaterThanOrEqual(0);
      });
    }
  });

  it('keeps the live slice at the right hand edge', () => {
    const edit = createEdit({ chance: dice(5) });
    play(edit, 20, () => expect(edit.live.x + edit.live.w / 2).toBeCloseTo(ASPECT / 2, 6), { dropAt: 300 });
  });

  it('makes slices of very unequal width, and does everything there is to them', () => {
    const edit = createEdit({ chance: dice(42) });
    const seen = new Set();
    let widest = 0;
    let least = 1;
    play(edit, 60, (now) => {
      for (const each of edit.slabs) {
        seen.add(each.how);
        if (each.leaving || now < 5) continue;
        widest = Math.max(widest, each.homeW);
        least = Math.min(least, each.homeW);
      }
    });
    for (const how of [PLAIN, TURNED, ROLLED, HUGE]) expect(seen).toContain(how);
    expect(widest / least).toBeGreaterThan(15);
  });

  it('gives way to one take on a drop, and is cut again after it', () => {
    const edit = createEdit({ chance: dice(9) });
    let whole = 0;
    play(edit, 9, () => { if (edit.live.taking === 1) whole += DT; }, { dropAt: 300 });
    expect(whole).toBeGreaterThan(1.2);
    expect(whole).toBeLessThan(2);
    expect(edit.live.taking).toBe(0);
    expect(edit.slabs.length).toBeGreaterThan(5);
  });

  it('is left alone in silence', () => {
    const edit = createEdit({ chance: dice(9) });
    play(edit, 2, undefined, { loud: 0 });
    const before = edit.slabs.map((each) => each.number);
    play(edit, 6, undefined, { loud: 0 });
    expect(edit.slabs.map((each) => each.number)).toEqual(before);
  });
});
