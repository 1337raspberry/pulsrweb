// Two small buttons on the row of a part of the look: one rolls that part alone, the other
// locks it, so that it stays as it is while the rest is rolled. The options, the looks' panel and the
// control desk all put them on their rows.
import { PARTS, isLocked } from '../parts.js';

const DICE = '<svg viewBox="0 0 16 16" aria-hidden="true"><path fill-rule="evenodd" d="M2 2h12v12H2zM4 4v2h2V4zM10 4v2h2V4zM7 7v2h2V7zM4 10v2h2v-2zM10 10v2h2v-2z"/></svg>';
const padlock = (shackle) => `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 7h10v7H3z"/><path fill="none" stroke="currentColor" stroke-width="1.6" d="${shackle}"/></svg>`;
const OPEN = padlock('M5 7V4.5a2.8 2.8 0 0 1 5.4-1');
const SHUT = padlock('M5 7V4.5a3 3 0 0 1 6 0V7');

// What each part is called in the buttons' words, and the row it is on, by the setting that row
// is for. The objects' are on the head of their folder.
const SAID = { preset: 'preset', colours: 'colours', scene: 'scene', shape: 'shape', line: 'line', tint: 'tint', backdrop: 'backdrop', filter: 'filter', filter2: 'second filter', objects: 'objects' };
const ON_ROW = new Map(PARTS.map((part) => [part.sets.length === 1 || part.name === 'colours' ? part.sets[0] : part.name, part]));

// `onRoll(part)` and `onLock(lock, on)` are told the name of the part, and of each lock
// that holds it. Returns `{ dress(element, name, one), limit(name, one), show(locked) }`.
export function createPartButtons({ locked = [], onRoll, onLock }) {
  let held = [...locked];
  const locks = new Map();
  // The dice, by the setting their row is for.
  const all = new Map();

  function button(className, title, press) {
    const element = document.createElement('button');
    element.type = 'button';
    element.className = className;
    element.title = title;
    element.setAttribute('aria-label', title);
    element.addEventListener('click', (event) => {
      event.stopPropagation();
      press();
    });
    // On a list's row a press picks the list for the up and down keys, which these are no part of.
    element.addEventListener('pointerdown', (event) => event.stopPropagation());
    return element;
  }

  function showLock(part, element) {
    const on = isLocked(part, held);
    element.innerHTML = on ? SHUT : OPEN;
    element.setAttribute('aria-pressed', String(on));
  }

  return {
    // Puts the buttons on `element`, the row or the folder for the setting `name`, if that is one of
    // the parts. A row built again takes the place of the one before. `one`: there is
    // only one choice in its list, so nothing to roll.
    dress(element, name, one = false) {
      const part = ON_ROW.get(name);
      if (!part) return;
      const said = SAID[part.name];
      const buttons = document.createElement('span');
      buttons.className = 'part-buttons';
      const dice = button('dice', part.name === 'preset' ? 'another preset at random, under whatever is locked' : `${said.endsWith('s') ? 'other' : 'another'} ${said} at random, and nothing else`, () => onRoll(part.name));
      dice.innerHTML = DICE;
      dice.disabled = one;
      all.set(name, dice);
      buttons.append(dice);
      // The preset has no lock of its own: what it is made of is locked part by part.
      if (part.name !== 'preset') {
        const filters = part.locks.includes('filters');
        const lock = button('lock', `a random look leaves ${filters ? 'both filters as they are' : `the ${said} as ${said.endsWith('s') ? 'they are' : 'it is'}`}`, () => {
          const on = !isLocked(part, held);
          for (const each of part.locks) onLock(each, on);
        });
        locks.set(part.name, { part, lock });
        showLock(part, lock);
        buttons.append(lock);
      }
      const value = element.querySelector(':scope > .tp-lblv_v');
      if (value) value.before(buttons);
      else element.append(buttons);
    },
    // Whether there is only one choice left in the list for `name`.
    limit(name, one) {
      if (all.has(name)) all.get(name).disabled = one;
    },
    // Shows which parts are locked, by `next`, a list of names from LOCKS.
    show(next) {
      held = [...next];
      for (const { part, lock } of locks.values()) showLock(part, lock);
    },
  };
}
