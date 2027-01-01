// The looks: a sheet of pictures to change the look from. It has a page with a picture of every
// preset, set out by kind, and one for each part of a look with a picture of everything that
// part can be in the look that is on (src/parts.js says what; the colours are drawn). The page
// shows it down its left side, with the parts in a column beside the pictures (column.js), and the
// control desk in its lower row. A press puts a thing on and leaves the sheet open, and the
// picture of a preset that is still being made has a light running round its edge. A preset can be
// kept from here: it goes into the bank's first empty slot, so the number keys, pads and auto
// mode have it too. The bank's own looks are the first row, under any presets that are new. A page
// is built the first time it is opened, and each picture is fetched as it comes into sight. On the
// way in the sheet asks for a first look, over the middle of the page, with a button that picks
// one at random.
import { NEW_LABEL, PRESET_GROUPS, PRESET_KINDS, SETTINGS, defaults, offered, readLook } from '../settings.js';
import { findGradient, findPalette } from '../palettes.js';

const PUBLIC = import.meta.env?.BASE_URL ?? '/';
// What a look is made from: two looks alike in all of these are taken for the same picture.
const MADE_FROM = ['shape', 'line', 'tint', 'backdrop', 'filter', 'filter2', 'scene', 'palette', 'colours'];
// The settings whose choices a search finds a look by, and the choices that say nothing.
const FOUND_BY = ['shape', 'line', 'tint', 'backdrop', 'filter', 'filter2', 'scene'];
const PLAIN = new Set(['none', 'plain', 'flat', 'solid']);
const OBJECTS = SETTINGS.filter((s) => s.group === 'objects').map((s) => s.name);
const PRESETS = PRESET_GROUPS.flatMap((group) => group.choices);
const LISTED = new Set(PRESETS);
const SETTING = new Map(SETTINGS.map((s) => [s.name, s]));
// The presets' page, and what each page's find box says it finds.
const PRESET = 'preset';
const FINDS = { preset: 'a look', colours: 'colours', scene: 'a 3d scene', filter2: 'a second filter' };
// The colours of every palette, each palette under its own name.
const COLOURS = SETTING.get('palette').choices.map((palette) => ({
  label: palette,
  choices: SETTING.get('colours').choicesFor(palette).map((colours) => `${palette}/${colours}`),
}));
// The shapes a plain ridge can be bent into, which have pictures of their own. Any other belongs to
// one preset and is that preset's picture, and so is a scene.
const BENT = new Set(offered(defaults('immersive'), 'shape'));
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

// The address of the picture of `choice`, one of the choices for the setting or the part `name`.
export function pictureOf(name, choice) {
  if (name === PRESET) return `looks/${choice}.webp`;
  if (name === 'scene' ? choice !== 'none' : name === 'shape' && !BENT.has(choice)) return `looks/${PRESETS.find((preset) => defaults(preset)[name] === choice)}.webp`;
  return `parts/${name === 'filter2' ? 'filter' : name}/${choice}.webp`;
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
// slot. `parts()` gives the parts of the look that is on, as partsOf (src/parts.js) does, and
// `onTake(changes)` is given the settings a picture of one changes. `onShow(open)`, if given, is told as
// the sheet opens and closes, and `onTurn(name)` which page it is at. `onRandom()`, given where the
// sheet can ask for a first look, is what its random button does.
export function createLooks({ parent = document.body, onPick, onSlot, onKeep, onEmpty, parts = () => [], onTake = () => {}, onRandom = null, onShow = () => {}, onTurn = () => {} }) {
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
  let main = null;
  let find = null;
  let title = null;
  let kinds = null;
  let close = null;
  let random = null;
  // The pages built so far, by name, and the one that is open. Each is `{ name, shelf, sections,
  // cards, nothing, seen }`: the part that scrolls, its headings with what is under them, its
  // pictures by what they are of, its words for when it has none to show, and the heading in sight.
  // A page of `rows` has only a name and a shelf with the rows in.
  const pages = new Map();
  let page = null;
  // The column beside the pages, where there is one: its `element`, and the pages of rows it
  // has, by name.
  let column = null;

  function build() {
    find = make('input', { type: 'search', autocomplete: 'off', spellcheck: false });
    find.addEventListener('input', () => {
      page.shelf.scrollTop = 0;
      sift();
    });
    title = make('h2', { className: 'page' });
    close = make('button', { className: 'link', textContent: 'close' });
    close.addEventListener('click', hide);
    kinds = make('nav');
    kinds.setAttribute('aria-label', 'kinds');
    const header = make('header', {}, make('div', { className: 'top' }, find, title, close), kinds);
    if (onRandom) {
      random = make('button', { className: 'cta', textContent: 'random' });
      random.addEventListener('click', () => onRandom());
      header.prepend(make('div', { className: 'ask' }, make('h2', { textContent: 'pick a look' }), random));
    }
    main = make('div', { className: 'main' }, header);
    sheet.append(...(column ? [column.element] : []), main);
  }

  // ---- the pages ----

  function shelfOf(...children) {
    const shelf = make('div', { className: 'shelf', hidden: true }, ...children);
    main.append(shelf);
    return shelf;
  }

  function makePage(name) {
    const rows = column?.rows.get(name);
    const made = rows ? { name, rows: true, shelf: shelfOf(rows.element) } : { name, sections: [], cards: new Map(), nothing: make('p', { hidden: true }), seen: null };
    pages.set(name, made);
    if (rows) return made;
    made.shelf = shelfOf(made.nothing);
    made.shelf.addEventListener('scroll', () => mark());
    if (name === PRESET) {
      const labels = PRESET_GROUPS.map((group) => group.label);
      labels.splice(labels[0] === NEW_LABEL ? 1 : 0, 0, KEPT);
      layOut(made, labels.map((label) => ({ label, choices: PRESET_GROUPS.find((group) => group.label === label)?.choices ?? [] })));
      layKept();
    } else {
      made.shelf.classList.add(name === 'scene' ? 'wide' : name === 'colours' ? 'swatches' : 'small');
    }
    return made;
  }

  // Sets out `groups` of choices on a page, each under its heading. The pictures it has are
  // used again, so that none is fetched or flashes again.
  function layOut(to, groups) {
    to.sections = groups.map(({ label, choices }) => {
      const grid = make('div', { className: 'grid' }, ...choices.map((choice) => cardOf(to, choice, label).element));
      const way = make('button', { textContent: label });
      const section = make('section', {}, ...(label ? [make('h3', { textContent: label })] : []), grid);
      way.addEventListener('click', () => {
        to.shelf.scrollTop = section.offsetTop - to.shelf.offsetTop;
        mark(label);
      });
      return { label, section, grid, way };
    });
    to.shelf.replaceChildren(...to.sections.map(({ section }) => section), to.nothing);
  }

  // The picture of `choice` on a page, under the heading `label`.
  function cardOf(to, choice, label) {
    if (to.cards.has(choice)) return to.cards.get(choice);
    let made;
    if (to.name === PRESET) made = { ...card({ name: choice, picture: pictureOf(PRESET, choice), corner: true, press: () => onPick(choice) }), words: wordsOf(choice) };
    else if (to.name === 'colours') {
      const [palette, colours] = choice.split('/');
      made = { ...card({ name: colours, title: `${palette} ${colours}`, values: { palette, colours }, press: () => onTake({ palette, colours }) }), words: `${palette} ${colours}` };
    } else made = { ...card({ name: choice, picture: pictureOf(to.name, choice), press: () => onTake({ [to.name]: choice }) }), words: `${choice} ${label}`.toLowerCase() };
    to.cards.set(choice, made);
    return made;
  }

  // Shows the part that is open as it is in the look that is on. Its pictures are set out again
  // when what suits the look has changed.
  function showPart() {
    const part = parts().find((each) => each.name === page.name);
    page.on = part?.on;
    page.works = Boolean(part?.works);
    const groups = page.name === 'colours' ? COLOURS : (part?.groups ?? []);
    const laid = JSON.stringify(groups);
    if (laid !== page.laid) {
      const held = [...page.cards.values()].find(({ put }) => put === document.activeElement);
      const at = page.shelf.scrollTop;
      page.laid = laid;
      layOut(page, groups);
      page.shelf.scrollTop = at;
      if (held?.put.isConnected) held.put.focus({ preventScroll: true });
      setKinds();
      sift();
    }
  }

  function setKinds() {
    kinds.replaceChildren(...(page.sections ?? []).filter(({ label }) => label).map(({ way }) => way));
    kinds.hidden = kinds.childElementCount < 2;
  }

  // Opens the page `name`, at what is on.
  function turn(name) {
    if (page?.name !== name) {
      if (page) page.shelf.hidden = true;
      page = pages.get(name) ?? makePage(name);
      page.shelf.hidden = false;
      find.hidden = Boolean(page.rows);
      title.hidden = !page.rows;
      title.textContent = page.rows ? name : '';
      find.value = '';
      const finds = FINDS[name] ?? `a ${name}`;
      find.placeholder = `find ${finds}`;
      find.setAttribute('aria-label', `find ${finds}`);
      setKinds();
    }
    onTurn(name);
    if (page.rows) return;
    if (name !== PRESET) showPart();
    showMarks();
    sift();
    cardOn()?.put.scrollIntoView({ block: 'center' });
    mark();
  }

  const cardOn = () => page?.cards?.get(page.name === PRESET ? on : page.on) ?? null;

  // A picture with its name under it. `picture` is its address, or null for one that is drawn
  // from the colours in `values`. With `corner` it has in its corner what keeps the look or takes it
  // out of the bank.
  function card({ name, title: said = name, picture = null, values = null, corner: cornered = false, press }) {
    const face = make('span', { className: 'pic' });
    if (picture) face.append(make('img', { src: `${PUBLIC}${picture}`, alt: '', loading: 'lazy', decoding: 'async', draggable: false }));
    else if (values) {
      const { background, stops } = findGradient(findPalette(values.palette), values.colours);
      face.style.background = background;
      face.append(...stops.map((colour) => {
        const bar = make('i');
        bar.style.background = colour;
        return bar;
      }));
    }
    const put = make('button', { className: 'put', title: said }, face, make('span', { className: 'name', textContent: name }));
    put.addEventListener('click', press);
    const corner = cornered ? make('button', { className: 'keep' }) : null;
    const element = make('div', { className: 'card' }, put, ...(corner ? [corner] : []));
    return { element, put, corner };
  }

  const sectionOf = (label) => pages.get(PRESET).sections.find((section) => section.label === label);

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
      const { element, put, corner } = card({ name: kept.name, picture: preset && pictureOf(PRESET, preset), values, corner: true, press: () => onSlot(n) });
      put.disabled = !values;
      element.dataset.slot = n;
      element.dataset.preset = values?.preset ?? '';
      number(corner, n, whole);
      return [element];
    });
    grid.replaceChildren(...(made.length ? made : [make('p', { textContent: 'nothing yet. keep on a picture puts it in the bank' })]));
    for (const part of [section, way]) part.classList.toggle('empty', made.length === 0);
    for (const [name, { element, corner }] of pages.get(PRESET).cards) {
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

  // Marks what is on, and the look that is being made.
  function showMarks() {
    if (!page || page.rows) return;
    const lit = cardOn();
    for (const [name, made] of page.cards) {
      made.element.toggleAttribute('data-on', made === lit);
      made.element.toggleAttribute('data-wanted', page.name === PRESET && name === wanted?.preset);
    }
    if (page.name !== PRESET) return;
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
    for (const { element, words } of page.cards.values()) element.hidden = !answers(words, asked);
    let any = false;
    for (const { label, section, grid, way } of page.sections) {
      const empty = page.name === PRESET && label === KEPT ? asked !== '' : [...grid.children].every((element) => element.hidden);
      section.hidden = way.hidden = empty;
      any ||= !empty;
    }
    page.nothing.textContent = page.name === PRESET || page.works ? 'nothing by that name' : 'changes nothing in this look';
    page.nothing.hidden = any;
    mark();
  }

  // Marks the kind that is in sight, or the one just gone to.
  function mark(gone = null) {
    const { shelf, sections } = page;
    const seen = sections.filter(({ section }) => !section.hidden);
    const line = shelf.scrollTop + shelf.offsetTop + IN_SIGHT;
    const label = gone ?? (seen.filter(({ section }) => section.offsetTop <= line).at(-1) ?? seen[0])?.label;
    for (const { label: own, way } of sections) way.setAttribute('aria-current', String(own === label));
    if (label === page.seen) return;
    page.seen = label;
    // Where there are more kinds than fit, the one in sight is kept in the middle of them.
    const way = sections.find((each) => each.label === label)?.way;
    if (way?.isConnected) kinds.scrollLeft = way.offsetLeft - kinds.offsetLeft - (kinds.clientWidth - way.offsetWidth) / 2;
  }

  // ---- the keys ----

  // The pictures that can be gone to, in order.
  const puts = () => [...page.shelf.querySelectorAll('.put')].filter((put) => put.offsetParent && !put.disabled);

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
  // in the box enter puts on the first thing found. Every other key is the window's, and so are
  // they all in the column and in a page of rows.
  sheet.addEventListener('keydown', (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey || page.rows || !main.contains(event.target)) return;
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

  // ---- opening and closing ----

  // With `first` the sheet asks for the look to start with.
  function show(name = PRESET, first = false) {
    if (!main) build();
    const opening = sheet.hidden;
    if (opening) {
      sheet.classList.toggle('first', first);
      close.textContent = first ? 'skip' : 'close';
      sheet.hidden = false;
      onShow(true);
    }
    turn(name);
    if (first && opening) {
      page.shelf.scrollTop = 0;
      random.focus({ preventScroll: true });
      mark();
    } else if (opening) cardOn()?.put.focus({ preventScroll: true });
  }
  function hide() {
    if (sheet.hidden) return;
    // The keys go back to the window at once.
    if (sheet.contains(document.activeElement)) document.activeElement.blur();
    sheet.hidden = true;
    onShow(false);
  }

  return {
    sheet,
    show: () => show(),
    // Opens it where it was left, at the presets to begin with, or closes it.
    resume: () => (sheet.hidden ? show(page?.name) : hide()),
    // Asks for the look to start with.
    choose: () => show(PRESET, true),
    hide,
    get isOpen() {
      return !sheet.hidden;
    },
    // The name of the page it is at, if it is open.
    get at() {
      return sheet.hidden ? null : page.name;
    },
    // Opens the sheet at the page for the part `name`, or turns to it. `swap` closes the
    // sheet where it is at that page already.
    open: (name) => show(name),
    swap(name) {
      if (!sheet.hidden && page.name === name) hide();
      else show(name);
    },
    // Puts a column beside the pages: its `element`, and `rows`, the pages of rows by name, each with its
    // `element`. Called before the sheet is first opened.
    addColumn(next) { column = next; },
    // Brings the preset `name` into sight, whatever the find box was asking for.
    goTo(name) {
      if (page?.name !== PRESET) return;
      find.value = '';
      sift();
      page.cards.get(name)?.element.scrollIntoView({ block: 'center' });
    },
    // Keeps what is on, or is being made, in sight as the keys step through it.
    follow() {
      if (sheet.hidden || page.rows) return;
      (page.cards.get(page.name === PRESET && wanted?.preset) ?? cardOn())?.element.scrollIntoView({ block: 'nearest' });
    },
    toggle: () => (sheet.hidden ? show() : hide()),
    // The preset that is on.
    showPreset(name) {
      if (name === on) return;
      on = name;
      showMarks();
    },
    // The look that is on has changed: shows the part that is open as it is now.
    showParts() {
      if (sheet.hidden || page.rows || page.name === PRESET) return;
      showPart();
      showMarks();
    },
    // The bank's slots, the empty ones null, and the number of the one that is on, 0 for none.
    showBank(next, n) {
      slots = next;
      slotOn = n;
      if (!pages.has(PRESET)) return;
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
