// The control list as a sheet down the left of the page, across from the options: the keys,
// what a controller does, and, in the desktop app, the OSC addresses and the settings they
// can name. It is built the first time it is opened. Its text can be selected, so an
// address can be copied out.
import { KEYS, MIDI, OSC, OSC_NOTES, TIES, settingRows } from '../control/list.js';

const el = (tag, text, parent) => {
  const made = document.createElement(tag);
  if (text) made.textContent = text;
  parent?.append(made);
  return made;
};

// A table of [what is pressed or sent, what it does], the first of each in the code face.
function table(rows, parent) {
  const made = el('table', '', parent);
  for (const [first, second] of rows) {
    const row = el('tr', '', made);
    const head = el('th', '', row);
    head.scope = 'row';
    el('code', first, head);
    el('td', second, row);
  }
  return made;
}

// `desktop`: whether OSC is on offer. `where` resolves to a line on where messages are to
// be sent just now, asked for again each time the sheet is opened.
export function createControlList({ desktop, where }) {
  const sheet = el('section');
  sheet.id = 'list';
  sheet.hidden = true;
  sheet.setAttribute('aria-label', 'control list');
  document.body.append(sheet);
  let sending = null;

  function build() {
    // The heading stays in sight as the list scrolls, and with it the way out.
    const head = el('header', '', sheet);
    el('h2', 'control list', head);
    const close = el('button', 'close', head);
    close.className = 'link';
    close.addEventListener('click', hide);

    el('h3', 'keys', sheet);
    table(KEYS, sheet);

    el('h3', 'midi', sheet);
    el('p', '“connect midi” in the options starts listening. Before anything is tied:', sheet);
    table(MIDI, sheet);
    el('p', `Learn ties a pad, a key or a button to any of: ${TIES.join(', ')}; to a slot; or to any setting. It ties a knob or a fader to any slider or list.`, sheet);

    if (!desktop) return;
    el('h3', 'osc', sheet);
    sending = el('p', '', sheet);
    sending.className = 'where';
    el('p', 'The sender has to be on the same network. The first time, the computer’s firewall may ask whether pulsr may accept incoming connections: until it is allowed, only this computer gets through.', sheet);
    table(OSC.map((entry) => [entry.takes ? `${entry.address} ${entry.takes}` : entry.address, entry.does]), sheet);
    for (const note of OSC_NOTES) el('p', note, sheet);

    el('h3', 'settings, for /pulsr/set and /pulsr/knob', sheet);
    table(settingRows().map((s) => [s.name, s.label === s.name ? s.takes : `${s.label}: ${s.takes}`]), sheet);
  }

  // Brings the line on where to send up to date, while the sheet is open.
  async function refresh() {
    if (sending && !sheet.hidden) sending.textContent = await where();
  }
  function show() {
    if (!sheet.firstChild) build();
    sheet.hidden = false;
    sheet.scrollTop = 0;
    refresh();
  }
  function hide() {
    sheet.hidden = true;
  }
  const toggle = () => (sheet.hidden ? show() : hide());

  return { show, hide, toggle, refresh };
}
