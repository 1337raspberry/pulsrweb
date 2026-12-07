// The control desk: the desktop app's window for running a show while the picture goes out
// from a hidden output page. It draws nothing itself and listens to nothing: it shows the
// output page's state, sent over a channel the app opens between the two pages, and sends
// the page its actions. The app itself tells it about the output (its size, frame rate and
// failures) and hands it a small copy of each frame for the preview.
//
// The desk is a grid of regions (see desk.html): the preview, then columns, each looked
// after by a module made with `(context)` that finds its own elements by id. A column
// module returns any of:
// - `render(state, changed)`: called at most once a frame after the page's state changes,
//   with the set of part names changed since the last call (every part after a new link);
// - `facts(facts)`: called with each report on the output from the app.
// `context` is `{ link, desktop, sender, prefs }`: `link` is the channel to the output page
// as it is now (`send`, `post`, `ask`, `state`), `desktop` the app's `pulsrDesktop`,
// `sender` 'syphon' or 'spout', and `prefs` the desk's own layout (`read()`, `write(change)`).
import { createDeskLink } from './link.js';
import { createPreview, senderKind } from './preview.js';
import { createNotices } from './notices.js';
import { createSound } from './sound.js';
import { createOutput } from './output.js';
import { readDeskPrefs, writeDeskPrefs } from './prefs.js';

// How long a column's scroll must rest before it is kept, in ms.
const SCROLL_KEPT_MS = 300;

const desktop = window.pulsrDesktop;
const notices = createNotices();

if (!desktop) {
  notices.notice('This is the control desk of pulsr’s desktop app, and works only there.', { lasting: true });
} else {
  start();
}

function start() {
  const prefs = {
    read: () => readDeskPrefs(localStorage),
    write: (change) => writeDeskPrefs(localStorage, change),
  };

  // The channel to the output page is made again whenever either page loads again, so the
  // columns are given this, which always goes through the newest.
  let current = null;
  const link = {
    get state() {
      return current?.state ?? {};
    },
    send: (...args) => current?.send(...args),
    post: (...args) => current?.post(...args),
    ask: (...args) => current?.ask(...args) ?? Promise.resolve(null),
  };

  const sender = senderKind(navigator.userAgent);
  const context = { link, desktop, sender, prefs };
  const preview = createPreview(context);
  const columns = [notices, createSound(context), createOutput(context)];

  // The state loop: changes are gathered as they arrive and shown once a frame.
  let changed = new Set();
  let asked = false;
  function changes(_state, parts) {
    for (const part of parts) changed.add(part);
    if (asked) return;
    asked = true;
    requestAnimationFrame(() => {
      asked = false;
      const parts = changed;
      changed = new Set();
      for (const column of columns) column.render?.(link.state, parts);
    });
  }

  desktop.onLink((port) => {
    current?.close();
    current = createDeskLink(port);
    current.onChange(changes);
    notices.connected(true);
  });
  desktop.onFacts((facts) => {
    preview.facts(facts);
    for (const column of columns) column.facts?.(facts);
  });
  desktop.onNotice((text) => notices.notice(text));

  keepScroll(prefs);
}

// Each column scrolls on its own, and is put back where it was left.
function keepScroll(prefs) {
  const kept = prefs.read().scroll ?? {};
  for (const column of document.querySelectorAll('.column[id]')) {
    if (Number.isFinite(kept[column.id])) column.scrollTop = kept[column.id];
    let timer = null;
    column.addEventListener('scroll', () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        prefs.write({ scroll: { ...(prefs.read().scroll ?? {}), [column.id]: Math.round(column.scrollTop) } });
      }, SCROLL_KEPT_MS);
    });
  }
}
