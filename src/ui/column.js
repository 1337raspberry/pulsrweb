// The column down the side of the looks' sheet (looks.js), which makes of it a panel that stands
// alone: every part of the look with what is on in it, a button that rolls it and one that locks it;
// then the sliders, and how looks are rolled and change by themselves; and at the foot a random
// look, the ways back and the way to everything else. What is picked here shows in the
// sheet beside it: pictures, which are the sheet's own, or the options' own rows, which are made here.
import { Pane } from 'tweakpane';
import { OBJECTS, SETTINGS, shown } from '../settings.js';
import { PARTS, partsOf } from '../parts.js';
import { createPartButtons } from './part-buttons.js';
import { autoRows, bindSetting, rollingRows, sliderFolders } from './rows.js';

const SETTING = new Map(SETTINGS.map((s) => [s.name, s]));
// What each part is called, where that is not its name.
const SAID = { scene: SETTING.get('scene').label, filter2: SETTING.get('filter2').label };
const SLIDERS = 'sliders';
const ROLLING = 'random + auto';
// The sliders that are over the folders of the rest.
const FIRST = ['peak', 'speed', 'rows'];
// How long the copy button shows what happened, in ms.
const COPIED_MS = 2000;

// What a part has on, in a word or two, out of what partsOf gives for it and the preset being made,
// if there is one.
export function saidOf(part, values, wanted = null) {
  if (part.name === 'preset') return wanted ?? values.preset;
  if (part.name === 'colours') return values.colours;
  if (part.name !== 'objects') return part.on;
  const there = part.objects.filter(({ count }) => count > 0);
  return there.length > 1 ? `${there.length} kinds` : (there[0]?.name ?? 'none');
}

// `looks` is the sheet, `help` the page's bubble (help.js) and the rest as createPanel (panel.js) has
// it, with `onRoll()` for a random look, `onBack()` for the one before and `onOptions()` for the
// options.
export function createColumn({ looks, help, values, onChange, onPutBack, onRollPart, onUndo, onRoll, onBack, onCopyLook, onOptions, onWild, rolling: rolled }) {
  const explain = help.beside(looks.sheet, 'right');
  let locked = [...rolled.locked];
  let wanted = null;
  const buttons = createPartButtons({ locked, onRoll: onRollPart, onLock: rolled.onLock });

  // ---- the parts ----

  const rows = new Map();
  function addRow(name, part = null) {
    const said = make('b');
    const open = make('button', { className: 'open' }, ...(part ? [make('small', { textContent: SAID[name] ?? name })] : []), said);
    open.addEventListener('click', () => looks.open(name));
    const row = make('div', { className: part ? 'part' : 'part short' }, open);
    if (part) buttons.dress(row, part.name === 'objects' ? 'objects' : part.sets[0]);
    else said.textContent = name;
    rows.set(name, { row, open, said });
    return row;
  }
  const parts = make('div', { className: 'parts' }, ...PARTS.map((part) => addRow(part.name, part)), make('hr'), addRow(SLIDERS), addRow(ROLLING));

  function showParts() {
    for (const part of partsOf(values, locked)) {
      const { row, open, said } = rows.get(part.name);
      said.textContent = saidOf(part, values, wanted);
      row.classList.toggle('off', !part.works);
      open.disabled = !part.works;
      const choices = part.groups.reduce((count, group) => count + group.choices.length, 0);
      const list = part.name !== 'preset' && part.name !== 'colours' && part.name !== 'objects';
      buttons.limit(part.name === 'objects' ? 'objects' : PARTS.find(({ name }) => name === part.name).sets[0], !part.works || (list && choices < 2));
    }
  }

  // ---- the foot ----

  function press(text, hint, onPress) {
    const button = make('button', { textContent: text, title: hint });
    button.addEventListener('click', () => onPress(button));
    return button;
  }
  let copied = null;
  const random = press('random', 'a random look, but for what is locked. the R key', () => onRoll());
  random.className = 'main-one';
  const undo = press('undo', 'takes back the last change made by hand, one at a time. cmd or ctrl + Z', () => onUndo());
  undo.disabled = true;
  const foot = make('div', { className: 'does' }, random, undo,
    press('back a look', 'the look before this one. shift+R', () => onBack()),
    press('copy look', 'copies this look as text, to keep or to send to someone', async (button) => {
      button.textContent = (await onCopyLook()) || 'copy look';
      clearTimeout(copied);
      copied = setTimeout(() => { button.textContent = 'copy look'; }, COPIED_MS);
    }),
    press('all options', 'the options, with everything else there is. the P key', () => onOptions()));

  // ---- the pages of rows ----

  // Each is made the first time it is opened, as `{ refresh() }`.
  const made = new Map();
  function rowsPage(name, fill) {
    return () => {
      const container = make('div', { className: 'rows' });
      const pane = new Pane({ container });
      // Tweakpane writes into this copy; changes reach the page only through onChange.
      const model = { ...values };
      let refreshing = false;
      const bind = (parent, s, index, only = null) => bindSetting(parent, model, s, {
        index, only, onChange, onPutBack, isRefreshing: () => refreshing, explain, pickable: () => {},
      });
      const limit = fill(pane, bind, model, container);
      made.set(name, {
        refresh() {
          refreshing = true;
          try {
            Object.assign(model, values);
            limit?.();
            pane.refresh();
          } finally {
            refreshing = false;
          }
        },
      });
      return container;
    };
  }
  // How looks are rolled and change, as last shown, for a page of it that is made later.
  const rollingNow = { wild: false, flat: rolled.flat, chill: rolled.chill, milky: rolled.milky };
  let autoNow = { ...rolled.auto };
  let rollRows = null;
  let auto = null;
  const pages = new Map([
    ['objects', rowsPage('objects', (pane, bind, model, container) => {
      const bindings = OBJECTS.map((name) => [name, bind(pane, SETTING.get(name))]);
      const none = make('p', { textContent: 'changes nothing in this look' });
      container.append(none);
      return () => {
        for (const [name, binding] of bindings) binding.hidden = !shown(model, name);
        none.hidden = bindings.some(([, binding]) => !binding.hidden);
        pane.hidden = !none.hidden;
      };
    })],
    [SLIDERS, rowsPage(SLIDERS, (pane, bind, model) => {
      for (const name of FIRST) bind(pane, SETTING.get(name));
      return sliderFolders(pane, bind, model, true).limit;
    })],
    [ROLLING, rowsPage(ROLLING, (pane) => {
      rollRows = rollingRows(pane, { ...rolled, onWild }, explain);
      auto = autoRows(pane, { auto: autoNow, onAuto: rolled.onAuto }, explain);
      rollRows.show(rollingNow);
    })],
  ]);

  // ---- keeping up with the look ----

  function show() {
    if (!looks.isOpen) return;
    showParts();
    made.get(looks.at)?.refresh();
    looks.showParts();
  }
  // A change of look moves many settings one after another, so they are shown once, after the last.
  let due = false;
  function refresh() {
    if (due || !looks.isOpen) return;
    due = true;
    queueMicrotask(() => {
      due = false;
      show();
    });
  }

  looks.addColumn({ element: make('div', { className: 'side' }, parts, foot), rows: pages });

  return {
    refresh,
    // The sheet is at the page `name`.
    turned(name) {
      help.hide();
      for (const [each, { row, open }] of rows) {
        row.classList.toggle('current', each === name);
        open.setAttribute('aria-current', String(each === name));
      }
      rows.get(name)?.row.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      showParts();
      made.get(name)?.refresh();
    },
    showWanted(next) {
      wanted = next?.preset ?? null;
      refresh();
    },
    showLocked(next) {
      locked = [...next];
      buttons.show(locked);
    },
    showUndo(any) { undo.disabled = !any; },
    showRolling(change) {
      Object.assign(rollingNow, change);
      rollRows?.show(rollingNow);
    },
    showAuto(next) {
      autoNow = { ...next };
      auto?.show(autoNow);
    },
  };
}

function make(tag, props = {}, ...children) {
  const element = Object.assign(document.createElement(tag), props);
  element.append(...children);
  return element;
}
