// Which action a key press means. The page and the control desk both read this table,
// so a key does the same thing in either.

// Elements whose keystrokes belong to them: text fields, number fields and anything
// editable in place. Checkboxes are left out, since a letter typed there means nothing.
export const FIELD = 'textarea, input:not([type="checkbox"]), [contenteditable]';

// Letters, by key, to the action each means. Shift picks the second of a pair.
const LETTERS = {
  t: ['palette'],
  g: ['colours'],
  r: ['roll', 'back'],
  p: ['options'],
  e: ['looks'],
  f: ['full screen', 'clear'],
  a: ['auto'],
  x: ['blackout'],
  z: ['freeze'],
  m: ['tap', 'tap off'],
  h: ['drop'],
  '[': ['slot previous'],
  ']': ['slot next'],
  v: ['view reset'],
  q: ['pause'],
  d: ['diagnostics'],
  s: ['start or stop'],
  o: ['open files'],
  n: ['next file'],
  b: ['previous file'],
  i: ['input'],
  w: ['splitclock'],
  u: ['hide ui'],
};

// The digit keys are the first ten bank slots, the 0 key being the tenth.
const SLOT_MOST = 10;

// `saving` is whether the Y key keeps the look on screen as a saved roll (the dev server only).
// `output` is whether the desktop app offers output mode here: shift+O then switches to it
// from the single window, and back from the desk.
export function keyAction({ key, code, shiftKey }, { takes = false, inspect = false, output = false, saving = false } = {}) {
  // Digits are read by their place on the keyboard, since shift changes what they type.
  if (/^Digit\d$/.test(code || '')) return `${shiftKey ? 'keep' : 'slot'}:${Number(code.slice(5)) || SLOT_MOST}`;
  const lower = String(key).toLowerCase();
  if (lower === 'arrowup') return 'step:-1';
  if (lower === 'arrowdown') return 'step:1';
  if (!shiftKey && lower === 'arrowleft') return 'slot previous';
  if (!shiftKey && lower === 'arrowright') return 'slot next';
  if (lower === 'c' && takes) return shiftKey ? 'portrait' : 'take';
  if (lower === 'k' && takes) return 'take start';
  if (lower === 'l' && takes) return 'take stop';
  if (lower === 'w' && shiftKey && inspect) return 'sheet view';
  if (lower === 'y' && saving && !shiftKey) return 'save roll';
  if (lower === 'o' && shiftKey && output) return 'output mode';
  const pair = Object.hasOwn(LETTERS, lower) ? LETTERS[lower] : null;
  if (!pair) return null;
  return (shiftKey && pair[1]) || pair[0];
}

// True for cmd or ctrl + Z, which takes back a change made by hand. In a field it is the field's own.
export function undoes({ key, metaKey, ctrlKey, altKey, shiftKey, target }) {
  return Boolean(metaKey || ctrlKey) && !altKey && !shiftKey && String(key).toLowerCase() === 'z' && !fieldOwns(target);
}

// True when the key belongs to the element it was typed in.
export function fieldOwns(target) {
  return Boolean(target?.closest?.(FIELD));
}

// Elements whose arrow keys move them: a list, a menu, a slider's knob, and the pictures of the
// looks. The column beside the pictures leaves them be: they step through the part picked there.
export const ARROWS_OWNED = 'select, menu, .tp-sldv_t, #looks .main';

// True when the arrow keys belong to the element they were pressed in.
export function arrowsOwned(target) {
  return Boolean(target?.closest?.(ARROWS_OWNED));
}

// The letters that do not bring the status line back: trying looks one after another,
// tapping, a drop, the splitclock, the bank's steps and putting the controls away leave the
// picture clear.
export function QUIET_KEYS(takes) {
  return takes ? 'rxzmhcklwu[]' : 'rxzmhwu[]';
}
