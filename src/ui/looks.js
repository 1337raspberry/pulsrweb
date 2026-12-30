// The looks: a sheet with a picture of every preset, set out by kind, to pick one from. The
// page shows it down its left side and the control desk over its lower row. A press puts a
// look on and leaves the sheet open, and the picture of a look that is still being made has
// a light running round its edge. A look can be kept from here: it goes into the bank's
// first empty slot, so the number keys, pads and auto mode have it too. The bank's own
// looks are the first row, under any presets that are new. The sheet is built the first time
// it is opened, and each picture is fetched as it comes into sight. On the way in it asks for a
// first look, over the middle of the page, with a button that picks one at random.
import { NEW_LABEL, PRESET_GROUPS, PRESET_KINDS, SETTINGS, defaults, readLook } from '../settings.js';
import { findGradient, findPalette } from '../palettes.js';

const PICTURES = `${import.meta.env?.BASE_URL ?? '/'}looks/`;
// What a look is made from: two looks alike in all of these are taken for the same picture.
const MADE_FROM = ['shape', 'line', 'tint', 'backdrop', 'filter', 'filter2', 'scene', 'palette', 'colours'];
// The settings whose choices a search finds a look by, and the choices that say nothing.
const FOUND_BY = ['shape', 'line', 'tint', 'backdrop', 'filter', 'filter2', 'scene'];
const PLAIN = new Set(['none', 'plain', 'flat', 'solid']);
const OBJECTS = SETTINGS.filter((s) => s.group === 'objects').map((s) => s.name);
const LISTED = new Set(PRESET_GROUPS.flatMap((group) => group.choices));
// The name of the section with what is in the bank: the first, but for the new presets.
const KEPT = 'kept';
// How far down the sheet, in pixels, a section's heading may be and still be the one in sight.
const IN_SIGHT = 40;
// How near two pictures' tops are, in pixels, when they are in the same row.
const SAME_ROW = 4;

// Everything a search can find the preset `name` by, as one line: its name, its kind, whether it
// is new, and the pieces and objects it is made of.
export function wordsOf(name) {
  const values = defaults(name);
  const kinds = new Set([...PRESET_KINDS, ...PRESET_GROUPS].filter((group) => group.choices.includes(name)).map((group) => group.label));
  const parts = FOUND_BY.map((slot) => values[slot]).filter((part) => !PLAIN.has(part));
  return [name, ...kinds, ...parts, ...OBJECTS.filter((object) => values[object] > 0)].join(' ').toLowerCase();
}

// Whether a look found by `words` answers to `asked`: every word typed is somewhere in it.
export const answers = (words, asked) => asked.trim().toLowerCase().split(/\s+/).every((word) => words.includes(word));

// What a slot of the bank holds, for its picture: `preset`, the preset it is a picture of or
// null; `whole`, whether it is that preset just as it comes, so that nothing is lost by
// emptying the slot; and `values`, the look's settings, or null where this version cannot read it.
export function heldIn(kept) {
  const look = readLook(kept?.look);
  if (!look) return { preset: null, whole: false, values: null };
  const own = defaults(look.values.preset);
  const values = { ...defaults(look.values.preset, look.values.palette), ...look.values };
  const same = LISTED.has(values.preset) && MADE_FROM.every((name) => values[name] === own[name]);
  const whole = same && !look.view && Object.keys(own).every((name) => values[name] === own[name]);
  return { preset: same ? values.preset : null, whole, values };
}

// `parent` is what the sheet goes into. `onPick(name)` puts a preset on and `onSlot(n)` a
// slot of the bank; `onKeep(name)` keeps a preset in the bank and `onEmpty(n)` empties a
// slot; `onShow(open)`, if given, is told as the sheet opens and closes. `onRandom()`, given where
// the sheet can ask for a first look, is what its random button does.
export function createLooks({ parent = document.body, onPick, onSlot, onKeep, onEmpty, onRandom = null, onShow = () => {} }) {
  const sheet = make('section', { id: 'looks', hidden: true });
  sheet.setAttribute('aria-label', 'looks');
  parent.append(sheet);
  // What the sheet shows, kept from before it is built: the preset that is on, the bank's
  // slots and the one that is on, and the look being made, `{ preset }` or `{ slot }`.
  let on = '';
  let slots = [];
  let slotOn = 0;
  let wanted = null;
  // The parts of the sheet, once it is built.
  let find = null;
  let kinds = null;
  let shelf = null;
  let nothing = null;
  let close = null;
  let random = null;
  let sections = [];
  const cards = new Map();

  function build() {
    find = make('input', { type: 'search', placeholder: 'find', autocomplete: 'off', spellcheck: false });
    find.setAttribute('aria-label', 'find a look');
    find.addEventListener('input', () => {
      shelf.scrollTop = 0;
      sift();
    });
    close = make('button', { className: 'link', textContent: 'close' });
    close.addEventListener('click', hide);
    kinds = make('nav');
    kinds.setAttribute('aria-label', 'kinds');
    shelf = make('div', { className: 'shelf' });
    shelf.addEventListener('scroll', mark);
    nothing = make('p', { textContent: 'nothing by that name', hidden: true });
    const labels = PRESET_GROUPS.map((group) => group.label);
    labels.splice(labels[0] === NEW_LABEL ? 1 : 0, 0, KEPT);
    sections = labels.map((label) => {
      const head = make('h3', { textContent: label });
      const grid = make('div', { className: 'grid' });
      const way = make('button', { textContent: label });
      const section = make('section', {}, head, grid);
      way.addEventListener('click', () => {
        shelf.scrollTop = section.offsetTop - shelf.offsetTop;
        mark(label);
      });
      return { label, section, grid, way };
    });
    for (const group of PRESET_GROUPS) {
      const { grid } = sectionOf(group.label);
      for (const name of group.choices) {
        const made = card({ name, picture: name, press: () => onPick(name) });
        made.words = wordsOf(name);
        cards.set(name, made);
        grid.append(made.element);
      }
    }
    kinds.append(...sections.map(({ way }) => way));
    shelf.append(...sections.map(({ section }) => section), nothing);
    const header = make('header', {}, make('div', { className: 'top' }, find, close), kinds);
    if (onRandom) {
      random = make('button', { className: 'cta', textContent: 'random' });
      random.addEventListener('click', () => onRandom());
      header.prepend(make('div', { className: 'ask' }, make('h2', { textContent: 'pick a look' }), random));
    }
    sheet.append(header, shelf);
    layKept();
    showMarks();
  }

  // A picture with its name under it, and in its corner what keeps the look or takes it out
  // of the bank. `picture` is the preset pictured, or null for a look with no picture, which
  // shows its colours instead, from `values`.
  function card({ name, picture, values = null, press }) {
    const face = make('span', { className: 'pic' });
    if (picture) face.append(make('img', { src: `${PICTURES}${picture}.webp`, alt: '', loading: 'lazy', decoding: 'async', draggable: false }));
    else if (values) {
      const { background, stops } = findGradient(findPalette(values.palette), values.colours);
      face.style.background = background;
      face.append(...stops.map((colour) => {
        const bar = make('i');
        bar.style.background = colour;
        return bar;
      }));
    }
    const put = make('button', { className: 'put', title: name }, face, make('span', { className: 'name', textContent: name }));
    put.addEventListener('click', press);
    const corner = make('button', { className: 'keep' });
    const element = make('div', { className: 'card' }, put, corner);
    return { element, put, corner };
  }

  const sectionOf = (label) => sections.find((section) => section.label === label);

  // The bank's row, made again whenever the bank changes.
  function layKept() {
    const { grid, section, way } = sectionOf(KEPT);
    // The slot each preset is kept in as it comes, the lowest where there are several.
    const at = new Map();
    const made = slots.flatMap((kept, i) => {
      if (!kept) return [];
      const n = i + 1;
      const { preset, whole, values } = heldIn(kept);
      if (whole && !at.has(preset)) at.set(preset, n);
      const { element, put, corner } = card({ name: kept.name, picture: preset, values, press: () => onSlot(n) });
      put.disabled = !values;
      element.dataset.slot = n;
      element.dataset.preset = values?.preset ?? '';
      number(corner, n, whole);
      return [element];
    });
    grid.replaceChildren(...(made.length ? made : [make('p', { textContent: 'nothing yet. keep on a picture puts it in the bank' })]));
    for (const part of [section, way]) part.classList.toggle('empty', made.length === 0);
    for (const [name, { element, corner }] of cards) {
      const n = at.get(name);
      if (n) element.dataset.kept = n;
      else delete element.dataset.kept;
      number(corner, n, true, () => onKeep(name));
    }
  }

  // What a picture's corner says and does: the number of the slot its look is in, which
  // empties the slot where the look can be had again from here (`whole`), or `keep`.
  function number(corner, n, whole, keep = null) {
    corner.textContent = n ? String(n) : 'keep';
    corner.disabled = Boolean(n) && !whole;
    if (!n) corner.title = 'keeps this look in the bank’s first empty slot';
    else corner.title = whole ? `in slot ${n} of the bank. press to take it out` : `slot ${n} of the bank`;
    corner.onclick = n ? () => onEmpty(n) : keep;
  }

  // Marks the look that is on, and the one that is being made.
  function showMarks() {
    if (!shelf) return;
    for (const [name, { element }] of cards) {
      element.toggleAttribute('data-on', name === on);
      element.toggleAttribute('data-wanted', name === wanted?.preset);
    }
    for (const element of sectionOf(KEPT).grid.children) {
      const n = Number(element.dataset.slot);
      element.toggleAttribute('data-on', n > 0 && n === slotOn && element.dataset.preset === on);
      element.toggleAttribute('data-wanted', n > 0 && n === wanted?.slot);
    }
  }

  // Leaves only what the find box asks for. The bank's row is put away meanwhile, since
  // what is in it is mostly in the rows below too.
  function sift() {
    const asked = find.value.trim();
    for (const { element, words } of cards.values()) element.hidden = !answers(words, asked);
    let any = false;
    for (const { label, section, grid, way } of sections) {
      const empty = label === KEPT ? asked !== '' : [...grid.children].every((element) => element.hidden);
      section.hidden = way.hidden = empty;
      any ||= !empty;
    }
    nothing.hidden = any;
    mark();
  }

  // Marks the kind that is in sight, or the one just gone to.
  function mark(gone) {
    const seen = sections.filter(({ section }) => !section.hidden);
    const line = shelf.scrollTop + shelf.offsetTop + IN_SIGHT;
    const label = typeof gone === 'string' ? gone : (seen.filter(({ section }) => section.offsetTop <= line).at(-1) ?? seen[0])?.label;
    for (const { label: own, way } of sections) way.setAttribute('aria-current', String(own === label));
  }

  // The pictures that can be gone to, in order.
  const puts = () => [...shelf.querySelectorAll('.put')].filter((put) => put.offsetParent && !put.disabled);

  // The picture an arrow key goes to from `from`, by where they are on the sheet, or null.
  function beside(from, key) {
    const all = puts();
    const i = all.indexOf(from);
    if (i < 0) return all[0] ?? null;
    if (key === 'ArrowLeft') return all[i - 1] ?? null;
    if (key === 'ArrowRight') return all[i + 1] ?? null;
    const down = key === 'ArrowDown';
    const box = from.getBoundingClientRect();
    const placed = all.map((put) => ({ put, at: put.getBoundingClientRect() }));
    const rest = placed.filter(({ at }) => (down ? at.top > box.top + SAME_ROW : at.top < box.top - SAME_ROW));
    if (rest.length === 0) return null;
    const row = down ? Math.min(...rest.map(({ at }) => at.top)) : Math.max(...rest.map(({ at }) => at.top));
    const away = ({ at }) => Math.abs(at.left - box.left);
    return rest.filter(({ at }) => Math.abs(at.top - row) < SAME_ROW).sort((a, b) => away(a) - away(b))[0].put;
  }

  function goTo(put) {
    put?.focus({ preventScroll: true });
    put?.scrollIntoView({ block: 'nearest' });
  }

  // The sheet's own keys. The arrows go from picture to picture, / goes to the find box, and
  // in the box enter puts on the first look found. Every other key is the window's.
  sheet.addEventListener('keydown', (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const typing = event.target === find;
    if (event.key === '/' && !typing) find.focus();
    else if (event.key === 'Escape' && typing) {
      if (find.value) {
        find.value = '';
        sift();
      } else hide();
    } else if (event.key === 'Enter' && typing) puts()[0]?.click();
    else if (event.key.startsWith('Arrow') && !event.shiftKey && (!typing || event.key === 'ArrowDown')) goTo(typing ? puts()[0] : beside(document.activeElement, event.key));
    else return;
    event.preventDefault();
    event.stopPropagation();
  });

  // With `first` the sheet asks for the look to start with.
  function show(first = false) {
    if (!shelf) build();
    if (!sheet.hidden) return;
    sheet.classList.toggle('first', first);
    close.textContent = first ? 'skip' : 'close';
    sheet.hidden = false;
    onShow(true);
    if (first) {
      shelf.scrollTop = 0;
      random.focus({ preventScroll: true });
      mark();
      return;
    }
    // Opened on the look that is on.
    const put = cards.get(on)?.put;
    if (put?.offsetParent) {
      put.scrollIntoView({ block: 'center' });
      put.focus({ preventScroll: true });
    }
    mark();
  }
  function hide() {
    if (sheet.hidden) return;
    // The keys go back to the window at once.
    if (sheet.contains(document.activeElement)) document.activeElement.blur();
    sheet.hidden = true;
    onShow(false);
  }

  return {
    show: () => show(),
    // Asks for the look to start with.
    choose: () => show(true),
    hide,
    get isOpen() {
      return !sheet.hidden;
    },
    // Brings the preset `name` into sight, whatever the find box was asking for.
    goTo(name) {
      if (!shelf) return;
      find.value = '';
      sift();
      cards.get(name)?.element.scrollIntoView({ block: 'center' });
    },
    toggle: () => (sheet.hidden ? show() : hide()),
    // The preset that is on.
    showPreset(name) {
      if (name === on) return;
      on = name;
      showMarks();
    },
    // The bank's slots, the empty ones null, and the number of the one that is on, 0 for none.
    showBank(next, n) {
      slots = next;
      slotOn = n;
      if (!shelf) return;
      layKept();
      showMarks();
    },
    // The look being made, `{ preset }` or `{ slot }`, or null once it is on.
    showWanted(next) {
      wanted = next;
      showMarks();
    },
  };
}

function make(tag, props = {}, ...children) {
  const element = Object.assign(document.createElement(tag), props);
  element.append(...children);
  return element;
}
