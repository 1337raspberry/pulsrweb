import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { AGAIN, FIRST, FOLDS, LIGHTER, deal } from '../src/milky.js';
import { LISTED } from '../src/looks/manifest.js';
import { PRESETS, defaults } from '../src/settings.js';

// The same numbers from 0 up to 1 for the same seed.
function seeded(seed) {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Every preset's look dealt to `times` over, each time told what the one before got.
function dealt({ times = 60, single = false, seed = 7 } = {}) {
  const random = seeded(seed);
  const all = [];
  let last = [];
  for (let i = 0; i < times; i++) {
    for (const preset of PRESETS) {
      const look = defaults(preset);
      const over = deal(look, { random, last, single });
      all.push({ look, over, last });
      last = over;
    }
  }
  return all;
}

const own = (look) => [look.filter, look.filter2];

test('every filter it deals is in the list, and one a scene takes', () => {
  for (const name of [...FOLDS, ...LIGHTER]) {
    const entry = LISTED.filter.find((each) => each.name === name);
    expect(entry, name).toBeTruthy();
    expect(entry.scene, name).not.toBe(false);
    expect(entry.home ?? entry.needs, name).toBeUndefined();
  }
});

test('every look is folded, and a second filter goes over the first only now and then', () => {
  const all = dealt();
  for (const { over } of all) {
    expect(FIRST).toContain(over[0]);
    expect(over.length).toBeLessThanOrEqual(2);
    expect(new Set(over).size).toBe(over.length);
    if (over[1]) expect([...AGAIN, ...LIGHTER]).toContain(over[1]);
  }
  const share = all.filter(({ over }) => over.length === 2).length / all.length;
  expect(share).toBeGreaterThan(0.37);
  expect(share).toBeLessThan(0.43);
});

test('everything it can deal comes up, each first fold about as often as any other', () => {
  const all = dealt();
  for (const name of FIRST) {
    const share = all.filter(({ over }) => over[0] === name).length / all.length;
    expect(share, name).toBeGreaterThan(0.13);
    expect(share, name).toBeLessThan(0.21);
  }
  const seconds = new Set(all.map(({ over }) => over[1]).filter(Boolean));
  expect([...seconds].sort()).toEqual([...new Set([...AGAIN, ...LIGHTER])].sort());
});

test('the same fold never comes first twice running', () => {
  for (const { over, last } of dealt()) expect(over[0]).not.toBe(last[0]);
});

test('a look is never given a filter it has already', () => {
  for (const { look, over } of dealt()) for (const name of over) expect(own(look)).not.toContain(name);
});

test('a look that folds by itself is folded once more and no further', () => {
  const folding = dealt().filter(({ look }) => own(look).some((name) => FOLDS.includes(name)));
  expect(folding.length).toBeGreaterThan(0);
  for (const { over } of folding) if (over[1]) expect(LIGHTER).toContain(over[1]);
});

test('glowup keeps off the looks it would fill in', () => {
  const glowing = dealt({ times: 200 }).filter(({ over }) => over[1] === 'glowup');
  expect(glowing.length).toBeGreaterThan(0);
  for (const { look, over } of glowing) {
    expect(over[0]).not.toBe('doily');
    expect(own(look)).not.toContain('echo');
  }
});

test('asked for one alone, it never deals a second', () => {
  for (const { over } of dealt({ single: true, times: 5 })) expect(over.length).toBe(1);
});

test('the ends of what a random number can be still give a filter', () => {
  for (const stuck of [0, 0.999999999]) {
    const over = deal({ filter: 'none', filter2: 'none' }, { random: () => stuck });
    expect(FIRST).toContain(over[0]);
  }
});

test('the look is left as it was', () => {
  const look = Object.freeze({ ...defaults('llama') });
  expect(() => deal(look)).not.toThrow();
});

test('it reads nothing but names, so anything that draws looks can use it', () => {
  const source = readFileSync(new URL('../src/milky.js', import.meta.url), 'utf8');
  expect(source).not.toMatch(/^\s*import\b/m);
});
