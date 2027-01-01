// A look as the parts it is changed by hand in: what each can be in the look that is on, a
// roll of one part alone, and a new preset put under the parts that are locked. Lists and
// arithmetic only: nothing here draws, so whatever shows a look's parts can use it.
import { PALETTES } from './palettes.js';
import { anyPreset, lockedNames, roll } from './roll.js';
import { OBJECTS, PRESET_COLOURS, SETTINGS, defaults, fitted, offered, shown } from './settings.js';

const BY_NAME = new Map(SETTINGS.map((s) => [s.name, s]));

// The parts, in the order the options have them. `sets` is the settings a part is made of, and
// `locks` the names from LOCKS (roll.js) that hold it still while the rest is rolled: the two
// filters are held as one, and the preset by what it stands in.
export const PARTS = [
  { name: 'preset', sets: ['preset'], locks: ['scene', 'shape'] },
  { name: 'colours', sets: ['palette', 'colours'], locks: ['colours'] },
  { name: 'scene', sets: ['scene'], locks: ['scene'] },
  { name: 'shape', sets: ['shape'], locks: ['shape'] },
  { name: 'line', sets: ['line'], locks: ['line'] },
  { name: 'tint', sets: ['tint'], locks: ['tint'] },
  { name: 'backdrop', sets: ['backdrop'], locks: ['backdrop'] },
  { name: 'filter', sets: ['filter'], locks: ['filters'] },
  { name: 'filter2', sets: ['filter2'], locks: ['filters'] },
  { name: 'objects', sets: OBJECTS, locks: ['objects'] },
];
// The parts that are one list of entries.
const LISTS = new Set(['scene', 'shape', 'line', 'tint', 'backdrop', 'filter', 'filter2']);
// How many times the objects are rolled for counts other than the ones that are on.
const MOST_ROLLS = 20;

export const partOf = (name) => PARTS.find((part) => part.name === name) ?? null;

// Whether `part` is held still by `locked`, a list of names from LOCKS.
export const isLocked = (part, locked) => part.locks.every((name) => locked.includes(name));

// Whether the part changes anything in the look: one shape has no line, another no sky.
const works = ({ name, sets }, values) => name === 'preset' || name === 'colours' || sets.some((each) => shown(values, each));

const choicesOf = (setting, values) => offered(values, setting) ?? BY_NAME.get(setting).choices;

// The choices for a setting under its own headings. What is under none of them comes first, under ''.
function grouped(setting, values) {
  const choices = choicesOf(setting, values);
  const groups = BY_NAME.get(setting).groups ?? [];
  const placed = new Set(groups.flatMap((group) => group.choices));
  return [
    { label: '', choices: choices.filter((choice) => !placed.has(choice)) },
    ...groups.map(({ label, choices: own }) => ({ label, choices: own.filter((choice) => choices.includes(choice)) })),
  ].filter((group) => group.choices.length > 0);
}

// Every part as it stands in the look in `values`: whether it `works` there, whether it is
// `locked`, what is `on`, and its `groups` of choices, or for the objects how many there are of
// each and the most there can be. The presets and the colours are the same in every look, and
// are not listed.
export const partsOf = (values, locked = []) => PARTS.map((part) => ({
  name: part.name,
  works: works(part, values),
  locked: isLocked(part, locked),
  on: part.name === 'colours' ? `${values.palette}/${values.colours}` : part.name === 'objects' ? '' : values[part.sets[0]],
  groups: LISTS.has(part.name) && works(part, values) ? grouped(part.sets[0], values) : [],
  objects: part.name === 'objects' ? OBJECTS.filter((name) => shown(values, name)).map((name) => ({ name, count: values[name], most: BY_NAME.get(name).max })) : [],
}));

// The whole look with `preset` under it and what is in `locked` left as it is, but for the scene
// and the shape, which are the preset's own. As when a preset is picked, the colours stay unless
// it has some of its own, and the settings about the device always do. What is locked and
// does not fit the new scene goes, as in any change of scene.
export function basedOn(preset, values, locked = []) {
  const own = partOf('preset').locks;
  const kept = lockedNames(locked.filter((name) => !own.includes(name)));
  const base = defaults(preset, PRESET_COLOURS[preset] ? undefined : values.palette);
  const next = { ...base, preset };
  if (!PRESET_COLOURS[preset]) Object.assign(next, { palette: values.palette, colours: values.colours });
  for (const s of SETTINGS) if (s.sticky || kept.has(s.name)) next[s.name] = values[s.name];
  return fitted(next);
}

// One part at random, as the settings to change and what each is to be: always something other
// than what is on, out of what the part's list offers, and never none. Empty where there is
// nothing else to have, or no such part. With `flat`, a preset is never one in a scene.
export function rollPart(name, values, { random = Math.random, flat = false } = {}) {
  const any = (list) => list[Math.min(list.length - 1, Math.floor(random() * list.length))];
  const part = partOf(name);
  if (!part || !works(part, values)) return {};
  if (name === 'preset') return { preset: anyPreset(values.preset, { random, flat }) };
  if (name === 'colours') {
    const palette = any(PALETTES.filter(({ name: each }) => each !== values.palette));
    return { palette: palette.name, colours: any(palette.gradients).name };
  }
  if (name === 'objects') {
    const shownHere = OBJECTS.filter((each) => shown(values, each));
    for (let tries = 0; tries < MOST_ROLLS; tries++) {
      const next = roll(random, true, { scene: values.scene, shape: values.shape });
      if (shownHere.some((each) => next[each] !== values[each])) return Object.fromEntries(shownHere.map((each) => [each, next[each]]));
    }
    // What no roll ever puts there, as with the sparks where there is no scene.
    const one = any(shownHere);
    const counts = Array.from({ length: BY_NAME.get(one).max + 1 }, (_, count) => count).filter((count) => count !== values[one]);
    return { [one]: any(counts) };
  }
  const [setting] = part.sets;
  const rest = choicesOf(setting, values).filter((choice) => choice !== values[setting] && choice !== 'none');
  return rest.length ? { [setting]: any(rest) } : {};
}

// Every colour of every palette, in the order the lists have them, as `[palette, colours]`.
const everyColour = () => BY_NAME.get('palette').choices.flatMap((palette) => BY_NAME.get('colours').choicesFor(palette).map((colours) => [palette, colours]));

// The choice `by` places along a part's list from the one that is on, coming round at either end, as
// the settings to change and what each is to be. The colours go on from one palette into the next.
// Empty where there is nothing else to have, or the part is not a list.
export function stepPart(name, by, values) {
  const part = partOf(name);
  if (!part || !works(part, values)) return {};
  const along = (list, at) => list[(at + by + list.length) % list.length];
  if (name === 'colours') {
    const all = everyColour();
    const [palette, colours] = along(all, all.findIndex(([each, its]) => each === values.palette && its === values.colours));
    return { palette, colours };
  }
  if (!LISTS.has(name)) return {};
  const [setting] = part.sets;
  const choices = grouped(setting, values).flatMap((group) => group.choices);
  const next = along(choices, choices.indexOf(values[setting]));
  return next === values[setting] ? {} : { [setting]: next };
}
