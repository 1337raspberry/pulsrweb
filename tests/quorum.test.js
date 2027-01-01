import { expect, test } from 'vitest';
import { AYE, LOCKED, MOTIONS, NAY, RECORD, createSitting, decibelsInto, hertzOf, layoutFor, resultOf } from '../src/looks/print/quorum-sitting.js';

const run = (sitting, seconds, at) => {
  const seen = [];
  for (let t = 0; t < seconds; t += 1 / 60) {
    const { heard = [0.5, 0.5, 0.5], quiet = false, drop = false } = at(t);
    sitting.update({ dt: 1 / 60, beats: Math.floor(t * 2), quiet, heard, drop });
    seen.push(structuredClone(sitting.state));
  }
  return seen;
};

test('nothing is on the record until something has been voted on, and it is never overfull', () => {
  const sitting = createSitting();
  expect(run(sitting, 2, () => ({ quiet: true })).at(-1).record).toEqual([]);
  const seen = run(sitting, 120, () => ({}));
  expect(seen.at(-1).record).toHaveLength(RECORD);
  expect(seen.at(-1).number).toBeGreaterThan(15);
});

test('a bench louder than usual votes for and a quieter one against', () => {
  const sitting = createSitting();
  let turned = null;
  const seen = run(sitting, 30, (t) => {
    if (t > 20 && turned === null && sitting.state.phase === 'open') turned = t;
    return { heard: turned === null ? [0.4, 0.4, 0.4] : [0.8, 0.1, 0.4] };
  });
  const votes = seen.filter((s, i) => i / 60 > turned && s.phase === 'voted');
  expect(votes[0].record[0].slice(0, 2)).toEqual([AYE, NAY]);
});

test('no bench changes its answer more than three times a second while a motion is open', () => {
  const seen = run(createSitting(), 60, (t) => ({ heard: [0.5 + 0.3 * Math.sin(t * 9), 0.5, 0.5 + 0.3 * Math.sin(t * 5)] })).filter((s) => s.phase === 'open');
  for (let bench = 0; bench < 3; bench++) {
    for (let i = 60; i < seen.length; i++) {
      const second = seen.slice(i - 60, i);
      if (second[0].number !== second.at(-1).number) continue;
      expect(second.filter((s, k) => k && s.answers[bench] !== second[k - 1].answers[bench]).length).toBeLessThanOrEqual(3);
    }
  }
});

test('a first frame that takes no time leaves no figure undefined', () => {
  const sitting = createSitting();
  sitting.update({ dt: 0, beats: 0, quiet: false, heard: [0.2, 0.2, 0.2], drop: false });
  sitting.update({ dt: 1 / 60, beats: 0, quiet: false, heard: [0.2, 0.2, 0.2], drop: false });
  expect(sitting.state.lean.every(Number.isFinite)).toBe(true);
});

test('a drop is carried by all at once and locks the room for a while', () => {
  const sitting = createSitting();
  run(sitting, 10, () => ({}));
  const seen = run(sitting, 4, (t) => ({ drop: t < 0.5 }));
  expect(seen[0].result.word).toBe('UNANIMOUS');
  expect(seen[0].locked).toBe(LOCKED);
  expect(seen.filter((s) => s.locked > 0).length / 60).toBeCloseTo(LOCKED, 1);
});

test('an even beat gives its tempo and an uneven one gives none', () => {
  const sitting = createSitting();
  expect(run(sitting, 12, () => ({})).at(-1).tempo).toBeCloseTo(120, 0);
  const uneven = createSitting();
  let beats = 0;
  let next = 0;
  for (let t = 0; t < 12; t += 1 / 60) {
    if (t > next) { next = t + [0.45, 0.8, 0.55, 0.7][beats % 4]; beats += 1; }
    uneven.update({ dt: 1 / 60, beats, quiet: false, heard: [0.5, 0.5, 0.5], drop: false });
  }
  expect(uneven.state.tempo).toBe(0);
});

test('every motion comes round, is short enough to be set large, and can be lettered', () => {
  expect(new Set(MOTIONS).size).toBe(MOTIONS.length);
  for (const motion of MOTIONS) expect(motion).toMatch(/^[A-Z ]{4,23}$/);
  const sitting = createSitting();
  const seen = new Set();
  for (let t = 0; t < 400; t += 1 / 30) { sitting.update({ dt: 1 / 30, beats: 0, quiet: false, heard: [0.5, 0.5, 0.5], drop: false }); seen.add(sitting.state.title); }
  expect(seen.size).toBe(MOTIONS.length);
});

test('the motions come in an order of their own each sitting, and none comes again before the rest have', () => {
  // The first `count` motions of a sitting.
  const motions = (count) => {
    const sitting = createSitting();
    const seen = [];
    for (let t = 0; seen.length < count; t += 1 / 30) {
      const { number, title } = sitting.update({ dt: 1 / 30, beats: 0, quiet: false, heard: [0.5, 0.5, 0.5], drop: false });
      if (number > seen.length) seen.push(title);
    }
    return seen;
  };
  const length = MOTIONS.length;
  const orders = Array.from({ length: 12 }, () => motions(length * 2));
  for (const order of orders) {
    expect(new Set(order.slice(0, length)).size).toBe(length);
    expect(new Set(order.slice(length)).size).toBe(length);
    expect(order[length]).not.toBe(order[length - 1]);
  }
  expect(new Set(orders.map((order) => order.join())).size).toBe(orders.length);
  expect(new Set(orders.map(([first]) => first)).size).toBeGreaterThan(3);
});

test('results, hertz and decibels', () => {
  expect(resultOf([1, 1, 0]).word).toBe('CARRIED');
  expect(resultOf([2, 0, 1]).word).toBe('TIED');
  expect(hertzOf(0)).toBeGreaterThan(50);
  expect(hertzOf(47)).toBeLessThan(16000);
  const out = decibelsInto(new Float32Array(2), new Float32Array([0, 1, 0, 0]));
  expect([...out]).toEqual([-55, 0]);
});

test('benches keep clear of one another and of the page’s edge', () => {
  for (const aspect of [0.5625, 1.54]) {
    const { benches, wide } = layoutFor(aspect);
    for (const b of benches) expect(Math.abs(b.x) + b.hw).toBeLessThan(wide / 2);
    for (const a of benches) for (const b of benches) {
      if (a !== b) expect(Math.abs(a.x - b.x) > a.hw + b.hw || Math.abs(a.y - b.y) > a.hh + b.hh).toBe(true);
    }
  }
});
