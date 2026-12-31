// Rolls kept by hand: while looks change at random, one key keeps the look on screen as a
// line of a file in the repo, so that a list of rolls checked by eye builds up. Each line is
// a JSON object of its own (JSON Lines), so the file grows by appending and is read a line
// at a time. The look is kept as the text a link to it carries, which is what puts it back
// on: decode() reads old names through to new ones, so a line written today still opens
// after a rename. The settings are written out beside it as well, to be read by eye or
// searched; the counts below go by the look, never by them.
import { LISTED } from './looks/manifest.js';
import { ROLLED, ROLLED_WILD } from './roll.js';
import { OBJECTS, SETTINGS, decode, defaults, inUse } from './settings.js';

// Where the dev server keeps them, from the repo's top, and the rest of what it shares with
// the page; scripts/save-rolls.mjs has its own copies, which a test holds to these.
export const SAVED_ROLLS_FILE = 'rolls/saved.jsonl';
// Where the page sends one for the dev server to keep.
export const SAVE_ROLL_PATH = '/__save-roll';
// The longest line kept, in characters: a look is at most 2000, and the rest is small.
export const MOST_LINE = 8000;

const BY_NAME = new Map(SETTINGS.map((s) => [s.name, s]));
const NO_SCENE = LISTED.scene[0].name;
const SCENE_OF = new Map(LISTED.scene.map((entry) => [entry.name, entry]));

// What kind of picture a look is: the ridge on its own ground, a scene that stays flat on
// the screen (the highway), or a 3D world.
export function depthOf(look) {
  if (look.scene === NO_SCENE) return '2D';
  return SCENE_OF.get(look.scene)?.flat ? 'flat scene' : '3D world';
}

// The entries a look is made of, as one line of text: two looks with the same are alike
// whatever their colours and sliders. The two filters count as a set, in either order.
export function makeup(look) {
  const filters = [...new Set([look.filter, look.filter2])].filter((name) => name !== 'none').sort();
  const parts = [look.scene, look.shape, look.line, look.tint, inUse(look, 'backdrop') ? look.backdrop : '-', filters.join('+') || 'no filter'];
  return parts.join(' / ');
}

// The settings counted by the value they hold, beyond what a roll sets: how the rows flow,
// which a wild roll moves.
const ALSO_COUNTED = ['flow'];

// The settings a roll set, as a look in `values` has them: those of a wild roll, less any
// that make no difference to it and any object it has none of.
function spelledOut(values) {
  const names = ROLLED_WILD.filter((name) => inUse(values, name) && !(OBJECTS.includes(name) && !(values[name] > 0)));
  return Object.fromEntries(names.map((name) => [name, values[name]]));
}

// The line to keep for the look in `values`, as an object. `look` is that look as text,
// with its view; `how` is how rolls were being made: { wild, flat, locked }, as the
// options had them, with what milky mode laid `over` the look, if anything, and the version of pulsr.
export function savedRoll(values, look, { wild = false, flat = false, locked = [], over = [], version = '', saved = new Date() } = {}) {
  return {
    saved: saved.toISOString(),
    version,
    look,
    wild,
    flat,
    locked: [...locked],
    ...(over.length > 0 && { over: [...over] }),
    settings: spelledOut(values),
  };
}

// The saved roll a line holds, or null for a blank line or anything that is not one.
export function readSavedRoll(line) {
  if (typeof line !== 'string' || !line.trim() || line.length > MOST_LINE) return null;
  try {
    const kept = JSON.parse(line);
    return kept && typeof kept === 'object' && typeof kept.look === 'string' ? kept : null;
  } catch {
    return null;
  }
}

// Every setting of the look a saved roll keeps, as pulsr reads it today.
export function lookOf(kept) {
  const { values } = decode(kept.look);
  const preset = values.preset;
  return { ...defaults(preset, values.palette ?? defaults(preset).palette), ...values };
}

// A list's share of each value, most common first: [[value, count, share], ...].
function tally(seen, of) {
  const counts = new Map();
  for (const value of seen) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]))).map(([value, count]) => [value, count, of ? count / of : 0]);
}

const middle = (sorted) => (sorted.length % 2 ? sorted[(sorted.length - 1) / 2] : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2);

// What a file of saved rolls holds, for seeing whether one thing has taken over the list.
// `text` is the whole file. Every share is of all the rolls kept, unless it says otherwise:
//   rolls      how many lines hold a roll
//   choices    for each setting a roll picks from a list, [value, count, share] most common
//              first, counting only the rolls where the setting makes a difference; each
//              setting's `listed` says how many values it could have held, for telling a
//              value that is common from one that is only one of few
//   depth      2D, flat scene or 3D world, as [value, count, share]
//   alike      the makeups (see makeup) more than one roll shares, as [makeup, count, share]
//   filters    each filter's share of the rolls that have it in either filter slot
//   objects    each object's share of the rolls that have any of it
//   sliders    for each slider a roll moves, its least, middle and most
//   scened     the share of rolls in a scene at all
//   wild, flat the shares of rolls made with those boxes ticked
export function rollStats(text) {
  const kept = String(text).split('\n').map(readSavedRoll).filter(Boolean);
  const looks = kept.map(lookOf);
  const of = looks.length;
  const choices = {};
  const sliders = {};
  for (const name of [...ROLLED, ...ALSO_COUNTED]) {
    const s = BY_NAME.get(name);
    if (OBJECTS.includes(name)) continue;
    const using = looks.filter((look) => inUse(look, name));
    if (s.kind === 'number') {
      const sorted = using.map((look) => look[name]).sort((a, b) => a - b);
      if (sorted.length) sliders[name] = { least: sorted[0], middle: middle(sorted), most: sorted.at(-1) };
    } else {
      choices[name] = Object.assign(tally(using.map((look) => look[name]), using.length), { listed: s.choices?.length ?? 0 });
    }
  }
  const filters = tally(looks.flatMap((look) => [...new Set([look.filter, look.filter2])].filter((name) => name !== 'none')), of);
  const objects = tally(looks.flatMap((look) => OBJECTS.filter((name) => inUse(look, name) && look[name] > 0)), of);
  const share = (test) => (of ? looks.filter(test).length / of : 0);
  return {
    rolls: of,
    depth: tally(looks.map(depthOf), of),
    choices,
    alike: tally(looks.map(makeup), of).filter(([, count]) => count > 1),
    filters,
    objects,
    sliders,
    scened: share((look) => look.scene !== NO_SCENE),
    wild: of ? kept.filter((k) => k.wild === true).length / of : 0,
    flat: of ? kept.filter((k) => k.flat === true).length / of : 0,
  };
}
