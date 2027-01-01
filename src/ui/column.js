// The column down the side of the looks' sheet (looks.js), which makes of it the page's one panel:
// every part of the look with what is on in it, a button that rolls it and one that locks it; then
// the pages for everything else (pages.js); and at the foot a random look, the ways back and a copy of
// the look. What is picked here shows in the sheet beside it: pictures, which are the sheet's own,
// or a page of rows.
import { SETTINGS } from '../settings.js';
import { PARTS, partsOf } from '../parts.js';
import { createPartButtons } from './part-buttons.js';
import { OBJECTS_PAGE, PAGES, createPages } from './pages.js';

const SETTING = new Map(SETTINGS.map((s) => [s.name, s]));
// What each part is called, where that is not its name.
const SAID = { scene: SETTING.get('scene').label, filter2: SETTING.get('filter2').label };
// The parts that the up and down keys step through: all but the objects, which are not one list.
const STEPPED = new Set(PARTS.map(({ name }) => name).filter((name) => name !== OBJECTS_PAGE));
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

// `looks` is the sheet and `help` the page's bubble (help.js). `onRollPart(part)` rolls one part of the
// look (src/parts.js), `onStepPreset(by)` steps through the presets and `onStepPart(part, by)` through
// another part, `onUndo()` takes back the last change made by hand, `onRoll()` is for a random look and
// `onBack()` for the one before. The rest is for the pages of rows.
export function createColumn({ looks, help, values, onRollPart, onStepPreset, onStepPart, onUndo, onRoll, onBack, onCopyLook, onResetView, rolling: rolled, ...rest }) {
  const rowPages = createPages({ ...rest, values, rolling: rolled, explain: help.beside(looks.sheet, 'right') });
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
  const parts = make('div', { className: 'parts' }, ...PARTS.map((part) => addRow(part.name, part)), make('hr'), ...PAGES.map((name) => addRow(name)));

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
    press('reset view', 'puts the camera back at the front view. the V key', () => onResetView()));

  // ---- keeping up with the look ----

  function show() {
    if (!looks.isOpen) return;
    showParts();
    rowPages.pages.get(looks.at)?.refresh();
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

  looks.addColumn({ element: make('div', { className: 'side' }, parts, foot), rows: rowPages.pages });

  // The part that the up and down keys step through: the one last opened.
  let picked = 'preset';

  return {
    ...rowPages,
    refresh,
    // Moves the picked part `by` choices on, round at either end.
    step(by) {
      if (picked === 'preset') onStepPreset(by);
      else onStepPart(picked, by);
      // Kept in sight once the sheet has been shown as it is now.
      queueMicrotask(looks.follow);
    },
    // The sheet is at the page `name`.
    turned(name) {
      help.hide();
      if (STEPPED.has(name)) picked = name;
      for (const [each, { row, open }] of rows) {
        row.classList.toggle('current', each === name);
        open.setAttribute('aria-current', String(each === name));
      }
      rows.get(name)?.row.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      showParts();
      rowPages.pages.get(name)?.refresh();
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
  };
}

function make(tag, props = {}, ...children) {
  const element = Object.assign(document.createElement(tag), props);
  element.append(...children);
  return element;
}
