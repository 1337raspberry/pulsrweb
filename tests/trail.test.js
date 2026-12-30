import { expect, test } from 'vitest';
import { createTrail } from '../src/ui/trail.js';

// A window's history, as far as the steps use it: entries with a state and an address, and a
// `popstate` for every move along them.
function browser({ state = null, hash = '' } = {}) {
  const entries = [{ state: 'before', hash: '' }, { state, hash }];
  let i = 1;
  let heard = () => {};
  const location = { get hash() { return entries[i].hash; } };
  const go = (by) => {
    i += by;
    heard({ state: entries[i].state });
  };
  const history = {
    get state() { return entries[i].state; },
    pushState(next) { entries.splice(i + 1, Infinity, { state: next, hash: location.hash }); i += 1; },
    replaceState(next) { entries[i] = { ...entries[i], state: next }; },
    back: () => go(-1),
    go,
  };
  return {
    page: { history, location, addEventListener: (_name, handler) => { heard = handler; } },
    go,
    paste(to) {
      entries.splice(i + 1, Infinity, { state: null, hash: to });
      go(1);
    },
    get at() { return i; },
  };
}
function walk(...steps) {
  const it = browser();
  const seen = [];
  const trail = createTrail({ page: it.page, onStep: (step, route) => seen.push(route ? `${step}:${route}` : step) });
  for (const [step, route] of steps) trail.visit(step, route);
  return { it, seen, trail };
}

test('the browser goes back and forward through the steps, and back to the cover', () => {
  const { it, seen } = walk(['what'], ['where'], ['guide', 'tab']);
  expect(it.at).toBe(4);
  for (const by of [-1, -1, -1, 1, 1, 1]) it.go(by);
  expect(seen).toEqual(['where', 'what', null, 'what', 'where', 'guide:tab']);
});

test('the page\'s own back is the browser\'s, and says when there is nothing to go back to', () => {
  const { it, seen, trail } = walk(['what'], ['where']);
  expect([trail.back(), trail.back(), trail.back()]).toEqual([true, true, false]);
  expect(seen).toEqual(['what', null]);
  expect(it.at).toBe(1);
});

test('coming to the step one is on adds nothing, and a change of guide replaces it', () => {
  const { it, seen, trail } = walk(['what'], ['where'], ['guide', 'tab'], ['guide', 'tab'], ['guide', 'screen']);
  expect(it.at).toBe(4);
  trail.back();
  it.go(1);
  expect(seen).toEqual(['where', 'guide:screen']);
});

test('once the sound starts the steps are out of the way, without a step back being reported', () => {
  const { it, seen, trail } = walk(['what'], ['where'], ['guide', 'tab']);
  trail.leave();
  expect(it.at).toBe(1);
  expect(seen).toEqual([]);
  // And the next step is the first again.
  trail.visit('what');
  expect(it.at).toBe(2);
  it.go(-1);
  expect(seen).toEqual([null]);
  trail.leave();
  expect(it.at).toBe(1);
});

test('a link pasted part of the way in leaves the step where it is', () => {
  const { it, seen, trail } = walk(['what'], ['where']);
  it.paste('#preset=sumi');
  expect(seen).toEqual([]);
  expect(trail.back()).toBe(false);
  trail.visit('guide', 'tab');
  it.go(-1);
  expect(seen).toEqual(['where']);
  // Leaving goes no further back than the link.
  trail.visit('guide', 'tab');
  trail.leave();
  expect(it.page.location.hash).toBe('#preset=sumi');
});

test('a page loaded again part of the way in knows its step, and any other state is the cover', () => {
  const left = (state) => createTrail({ page: browser({ state }).page, onStep() {} }).left();
  expect(left({ step: 'guide', route: 'screen', depth: 3 })).toEqual({ step: 'guide', route: 'screen' });
  for (const state of [null, 7, 'what', {}, { step: 'what' }, { depth: 2 }]) expect(left(state)).toBe(null);
});
