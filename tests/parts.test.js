import { expect, test, vi } from 'vitest';
import { PALETTES } from '../src/palettes.js';
import { LOCKS } from '../src/roll.js';
import { PARTS, basedOn, isLocked, partOf, partsOf, rollPart, stepPart } from '../src/parts.js';
import { PRESET_COLOURS, SETTINGS, allowed, defaults } from '../src/settings.js';

const PRESETS = SETTINGS.find((s) => s.name === 'preset').choices;
const NUMBERS = new Map(SETTINGS.filter((s) => s.kind === 'number').map((s) => [s.name, s]));

// Thousands of rolls, which a shared CI runner can take longer over than the default limit of 5 s.
vi.setConfig({ testTimeout: 30_000 });

// A repeatable stand-in for Math.random (mulberry32).
function seeded(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('every part is made of settings there are and held by locks there are', () => {
  const names = new Set(SETTINGS.map((s) => s.name));
  for (const part of PARTS) {
    for (const name of part.sets) expect(names, part.name).toContain(name);
    for (const name of part.locks) expect(Object.keys(LOCKS), part.name).toContain(name);
  }
  // Every lock is some part's, so that whatever can be locked can be locked beside its list.
  for (const name of Object.keys(LOCKS)) expect(PARTS.some((part) => part.locks.includes(name)), name).toBe(true);
  expect(partOf('constructor')).toBe(null);
});

test('a part lists what is on among its choices, and nothing where it changes nothing', () => {
  for (const preset of PRESETS) {
    for (const part of partsOf(defaults(preset))) {
      const choices = part.groups.flatMap((group) => group.choices);
      if (!part.works) expect(choices, `${preset} ${part.name}`).toEqual([]);
      else if (choices.length > 0) expect(choices, `${preset} ${part.name}`).toContain(part.on);
      expect(new Set(choices).size).toBe(choices.length);
    }
  }
});

test('the two filters are locked as one', () => {
  const locked = (names) => partsOf(defaults(), names).filter((part) => part.locked).map((part) => part.name);
  expect(locked([])).toEqual([]);
  expect(locked(['filters'])).toEqual(['filter', 'filter2']);
  expect(locked(['scene'])).toEqual(['scene']);
  expect(locked(['scene', 'shape'])).toEqual(['preset', 'scene', 'shape']);
  expect(isLocked(partOf('line'), ['tint'])).toBe(false);
});

test('a part rolled is something else that the look can have', () => {
  const random = seeded(4);
  const wrong = [];
  for (const preset of PRESETS) {
    const values = defaults(preset);
    for (const part of PARTS) {
      for (let i = 0; i < 3; i++) {
        const next = rollPart(part.name, values, { random });
        const names = Object.keys(next);
        if (names.length === 0) continue;
        if (!names.every((name) => part.sets.includes(name))) wrong.push(`${preset} ${part.name}: sets something else`);
        if (names.every((name) => next[name] === values[name])) wrong.push(`${preset} ${part.name}: the same`);
        for (const [name, value] of Object.entries(next)) {
          const taken = allowed(values, name);
          if (taken && !taken.includes(value)) wrong.push(`${preset} ${name}: ${value} is not taken`);
          const number = NUMBERS.get(name);
          if (number && !(value >= number.min && value <= number.max)) wrong.push(`${preset} ${name}: ${value}`);
        }
      }
    }
  }
  expect(wrong).toEqual([]);
});

test('the palette and its colours are rolled together', () => {
  const random = seeded(9);
  for (let i = 0; i < 60; i++) {
    const { palette, colours } = rollPart('colours', defaults('borealis'), { random });
    expect(PALETTES.find((each) => each.name === palette).gradients.map((each) => each.name)).toContain(colours);
  }
});

test('the objects roll even where no random look has any', () => {
  const values = defaults('borealis');
  expect(rollPart('objects', values, { random: seeded(2) }).sparks).toBeGreaterThan(0);
});

test('a preset rolled with no 3D worlds is in no scene, and a part that is not there rolls nothing', () => {
  const random = seeded(7);
  for (let i = 0; i < 80; i++) expect(defaults(rollPart('preset', defaults(), { random, flat: true }).preset).scene).toBe('none');
  expect(rollPart('constructor', defaults())).toEqual({});
  // The line makes no difference to a shape that draws in place of the ridge.
  expect(rollPart('line', defaults('livery'))).toEqual({});
});

test('a preset goes under what is locked', () => {
  const on = { ...defaults('borealis'), filter: 'vhs', line: 'neon', gain: 2.5, pause: true, sync: 40 };
  const free = basedOn('elevate', on);
  const own = defaults('elevate', PRESET_COLOURS.elevate ? undefined : on.palette);
  expect(free).toMatchObject({ preset: 'elevate', filter: own.filter, line: own.line, gain: own.gain });
  // What is about the device stays, whatever is locked.
  expect(free).toMatchObject({ pause: true, sync: 40 });
  const held = basedOn('elevate', on, ['filters', 'line', 'colours']);
  expect(held).toMatchObject({ preset: 'elevate', filter: 'vhs', line: 'neon', palette: on.palette, colours: on.colours, shape: own.shape });
  // The scene and the shape are the preset's, even locked.
  expect(basedOn('plaza', on, ['scene', 'shape'])).toMatchObject({ scene: defaults('plaza').scene, shape: defaults('plaza').shape });
  // What the new scene does not take goes.
  const inScene = basedOn('blissful', on, ['line']);
  expect(allowed(inScene, 'line')).toContain(inScene.line);
});

test('stepping through a part goes round everything its list has, and back', () => {
  for (const [preset, name] of [['borealis', 'filter'], ['borealis', 'shape'], ['plaza', 'backdrop'], ['blissful', 'filter2']]) {
    const values = defaults(preset);
    const choices = partsOf(values).find((part) => part.name === name).groups.flatMap((group) => group.choices);
    const seen = [];
    for (let i = 0; i < choices.length; i++) {
      Object.assign(values, stepPart(name, 1, values));
      seen.push(values[name]);
    }
    expect([...seen].sort(), `${preset} ${name}`).toEqual([...choices].sort());
    expect(values[name]).toBe(defaults(preset)[name]);
    expect(stepPart(name, -1, { ...values, ...stepPart(name, 1, values) })).toEqual({ [name]: values[name] });
  }
});

test('the colours step on from one palette into the next', () => {
  const values = defaults('borealis');
  const seen = new Set();
  const all = PALETTES.reduce((count, palette) => count + palette.gradients.length, 0);
  for (let i = 0; i < all; i++) {
    Object.assign(values, stepPart('colours', 1, values));
    seen.add(`${values.palette}/${values.colours}`);
  }
  expect(seen.size).toBe(all);
  expect(values).toEqual(defaults('borealis'));
});

test('a part with nothing else to be, or that is not a list, steps nowhere', () => {
  // The plaza takes one line, and the line makes no difference to a shape drawn in place of the ridge.
  expect(stepPart('line', 1, defaults('plaza'))).toEqual({});
  expect(stepPart('line', 1, defaults('livery'))).toEqual({});
  for (const name of ['objects', 'preset', 'constructor']) expect(stepPart(name, 1, defaults())).toEqual({});
});
