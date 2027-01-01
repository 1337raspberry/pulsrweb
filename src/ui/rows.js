// A setting's row in a tweakpane pane, as the looks' panel and the control desk both show it: a
// slider, a box or a list, with what it does on hover and, for a slider, a right click on its name
// that puts it back as the look had it. The panel's sliders in their folders, and its rows for how a
// random look is rolled and how the look changes by itself, are here too.
import { SETTINGS, allowed } from '../settings.js';
import { AUTO_EVERY, AUTO_MODES, AUTO_UNITS } from '../auto.js';

// The folders of sliders, in order, and whether each starts open. The first has the ones to reach for.
const MAIN = 'main tweaks';
const FOLDERS = [[MAIN, true], ['music reactivity', true], ['motion', false], ['shape', false], ['depth', false], ['camera', false], ['lens', false]];

// A heading in a list of choices, over the group named `label`: a choice that cannot be
// picked. Its value is one no setting has.
export const heading = (label, n) => ({ text: `──── ${label} ────`, value: `\u0000heading ${n}` });

// Adds the row for the setting `s` (an entry of SETTINGS) to `parent`, bound to `model[s.name]`,
// and returns its binding. The options:
// - `index`: where among `parent`'s rows it goes, at the end if not given;
// - `only`: the choices to offer in place of the setting's own;
// - `onChange(name, value)`: a change made in the row;
// - `onPutBack(name)`: a right click on a slider's name;
// - `isRefreshing()`: true while the rows catch up with the values, so that does not echo back;
// - `explain(row, text)`: gives the row its words on what the setting does;
// - `pickable(row, name, headings)`: makes a list one the up and down keys can step through,
//   with the choices numbered in `headings` headings that cannot be chosen.
export function bindSetting(parent, model, s, { index, only = null, onChange, onPutBack, isRefreshing, explain, pickable }) {
  const params = { label: s.label, index };
  if (s.kind === 'number') Object.assign(params, { min: s.min, max: s.max, step: s.step });
  const choices = only ?? s.choices ?? s.choicesFor?.(model.palette);
  const option = (c) => ({ text: c, value: c });
  // A setting whose choices are in groups has each group under its heading, after any
  // choice that is in no group. A group none of whose choices are offered is left out.
  const groups = s.groups ?? [];
  const grouped = new Set(groups.flatMap((group) => group.choices));
  const options = (choices ?? []).filter((c) => !grouped.has(c)).map(option);
  // Which of the options are headings, by number.
  const headings = [];
  groups.forEach((group, n) => {
    const offered = group.choices.filter((c) => choices.includes(c));
    if (offered.length === 0) return;
    headings.push(options.length);
    options.push(heading(group.label, n), ...offered.map(option));
  });
  if (choices) params.options = options;
  const binding = parent.addBinding(model, s.name, params).on('change', (event) => {
    if (!isRefreshing()) onChange(s.name, event.value);
  });
  if (choices) pickable(binding.element, s.name, headings);
  explain(binding.element, s.kind === 'number' ? [s.help, 'right click the name to put it back as the look had it'].filter(Boolean).join('. ') : s.help);
  // A right click on a slider's name puts it back as the look that is on brought it.
  if (s.kind === 'number') {
    binding.element.querySelector('.tp-lblv_l')?.addEventListener('contextmenu', (event) => {
      event.preventDefault();
      onPutBack(s.name);
    });
  }
  return binding;
}

// Every slider, in `pane`, a folder for each kind. What a change of look leaves be (`sticky`) is about
// the device and is not among them. `bind(folder, s, index, only)` adds a row, and `model` is what the
// rows are bound to. The scene limits which way the rows may flow: `limit()` builds that row
// again if its choices have changed.
export function sliderFolders(pane, bind, model) {
  let flow = null;
  for (const [title, expanded] of FOLDERS) {
    const folder = pane.addFolder({ title, expanded });
    const its = title === MAIN ? (s) => s.group === 'basic' && s.kind === 'number' : (s) => s.folder === title && !s.sticky;
    for (const s of SETTINGS.filter(its)) {
      if (s.name !== 'flow') bind(folder, s);
      else flow = { folder, s, only: allowed(model, s.name), binding: bind(folder, s, undefined, allowed(model, s.name)) };
    }
  }
  return {
    limit() {
      const only = allowed(model, 'flow');
      if (String(only) === String(flow.only)) return;
      const index = flow.folder.children.indexOf(flow.binding);
      flow.folder.remove(flow.binding);
      Object.assign(flow, { only, binding: bind(flow.folder, flow.s, index, only) });
    },
  };
}

// The boxes for how a random look is rolled, whether the music sets off drops and whether every look
// is folded, none of which is part of a look. `rolled` has where each stands and what is told of a
// change (`flat` and `onFlat`, and so on). `show(change)` shows any of them as it is now.
export function rollingRows(parent, rolled, explain) {
  const model = { wild: false, flat: rolled.flat, chill: rolled.chill, milky: rolled.milky };
  let showing = false;
  const rows = [
    ['wild', 'even more random', rolled.onWild, 'R rolls every shape, depth and camera slider and moves the camera: all but music reactivity'],
    ['flat', 'no 3D worlds', rolled.onFlat, 'random looks and auto mode keep out of the 3D scenes and the lines made for them, the heaviest to draw'],
    ['chill', 'chill mode', rolled.onChill, 'the music sets off no drops, however hard it hits. the H key still does'],
    ['milky', 'milky mode', rolled.onMilky, 'every look, picked or random, gets a filter that folds it up, and sometimes a second. links and the bank keep the look without them'],
  ].map(([name, label, onChange, help]) => {
    const row = parent.addBinding(model, name, { label }).on('change', (event) => { if (!showing) onChange(event.value); });
    explain(row.element, help);
    return row;
  });
  return {
    show(change) {
      Object.assign(model, change);
      showing = true;
      for (const row of rows) row.refresh();
      showing = false;
    },
  };
}

// How the look changes by itself: to what, how often and counted in what. `auto` is how that stands
// and `onAuto(auto)` is told of a change. `show(auto)` shows it as it is now.
export function autoRows(parent, { auto, onAuto }, explain) {
  const model = { ...auto };
  let showing = false;
  const list = (choices) => choices.map((c) => ({ text: c, value: c }));
  const rows = [
    [parent.addBinding(model, 'mode', { label: 'auto', options: list(AUTO_MODES) }), 'changes the look by itself: to a random one, or to the bank’s next slot. the A key turns it on and off'],
    [parent.addBinding(model, 'every', { label: 'every', ...AUTO_EVERY }), 'how long each look stays'],
    [parent.addBinding(model, 'unit', { label: 'counted in', options: list(AUTO_UNITS) }), 'seconds, or beats as pulsr hears them (kicks, mostly) or as they are tapped with M. nothing is counted in silence'],
  ];
  for (const [row, help] of rows) {
    row.on('change', () => { if (!showing) onAuto({ ...model }); });
    explain(row.element, help);
  }
  return {
    show(next) {
      Object.assign(model, next);
      showing = true;
      for (const [row] of rows) row.refresh();
      showing = false;
    },
  };
}
