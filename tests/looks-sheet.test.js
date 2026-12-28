import { expect, test } from 'vitest';
import { answers, heldIn, wordsOf } from '../src/ui/looks.js';
import { PRESET_GROUPS, SETTINGS, defaults, encode } from '../src/settings.js';
import { createBank } from '../src/bank.js';

const PRESETS = PRESET_GROUPS.flatMap((group) => group.choices);

test('a look is found by its name, its kind and what it is made of', () => {
  const found = (asked) => PRESETS.filter((name) => answers(wordsOf(name), asked));
  for (const name of PRESETS) expect(found(name), name).toContain(name);
  for (const { label, choices } of PRESET_GROUPS) for (const name of choices) expect(found(label), label).toContain(name);
  // Something set down in a scene finds the looks that have it there.
  const things = SETTINGS.filter((s) => s.group === 'objects').map((s) => s.name);
  for (const thing of things) {
    const having = PRESETS.filter((name) => defaults(name)[thing] > 0);
    for (const name of having) expect(found(thing), thing).toContain(name);
  }
  // Every word typed has to be there, in any order and any case.
  expect(found('')).toEqual(PRESETS);
  expect(found('  HAZARD abstract ')).toEqual(['hazard']);
  expect(found('hazard ridges')).toEqual([]);
});

test('every preset kept from its picture is known again in the bank, and loses nothing by being taken out', () => {
  const bank = createBank();
  for (const name of PRESETS.slice(0, 60)) {
    const n = bank.add(`preset=${name}`, name);
    expect(heldIn(bank.get(n)), name).toMatchObject({ preset: name, whole: true });
  }
});

test('a look changed by hand is not taken for its preset', () => {
  const held = (values, view) => heldIn({ name: 'mine', look: encode(values, view) });
  const own = defaults('hazard');
  // Another slider or a view of its own: the same picture, but more than the preset.
  expect(held({ ...own, peak: own.peak + 0.1 })).toMatchObject({ preset: 'hazard', whole: false });
  expect(held(own, { position: [1, 2, 3], target: [0, 0, 0] })).toMatchObject({ preset: 'hazard', whole: false });
  // Another filter or other colours: another picture.
  const other = SETTINGS.find((s) => s.name === 'filter').choices.find((filter) => filter !== own.filter && filter !== 'none');
  expect(held({ ...own, filter: other })).toMatchObject({ preset: null, whole: false });
  expect(held({ ...own, palette: 'nord' }).preset).toBeNull();
  // What cannot be read has no picture and cannot be put on.
  expect(heldIn({ name: 'x', look: 'nothing=here' })).toEqual({ preset: null, whole: false, values: null });
  expect(heldIn(null)).toEqual({ preset: null, whole: false, values: null });
});
