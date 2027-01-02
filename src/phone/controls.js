// Stand-ins for the page's controls, for an app on a phone that draws its own round the page
// (vite.phone.config.js). They have the shape of what `createControls` makes, but they draw nothing:
// what the real controls would show is told to the app, part by part as it changes, and what the
// app asks for comes in through `window.phone`.
//
// Told to the app, each as { part: value }:
// - `ready`: true once looks can be put on; `broken`: why nothing can be drawn;
// - `view`: cover, live or stopped;
// - `look`: { text, name, whole, called }: the look as a link carries it, its preset, whether it is that preset
//   as it is, and what to call it: the preset, "random", or either with ", tweaked" once changed by hand;
// - `locked`: how many parts are kept as they are while the rest is rolled, the two filters as one;
// - `parts`: each part of the look and what it can be (src/parts.js), only while the app asks for it with `tweaking`;
// - `making`: the preset still being made, or '' for none;
// - `back`: whether there may be a look to go back to;
// - `drawn`: { fps, width, height }, twice a second; `tap`: the picture was tapped;
// - `pasted`: `on`, or why what was pasted was not put on: `none` or `lacking` (pasted.js);
// - `laid`: { width, height }, the size the page is laid out at, once it is drawn at it.
import { SETTINGS, readLook, writeLook } from '../settings.js';
import { explainFailure } from '../ui/intro.js';
import { PALETTES } from '../palettes.js';
import { PARTS, isLocked, partOf, partsOf } from '../parts.js';
import { post } from './host.js';
import { readPasted } from './pasted.js';

// How far a finger may move, in pixels, and how long it may stay down, in ms, and still tap.
const TAP_REACH_PX = 10;
const TAP_MS = 350;
// What changes in a look without its being another one.
const ASIDE = new Set(['preset', 'palette', 'colours', 'drift', ...SETTINGS.filter((s) => s.sticky).map((s) => s.name)]);
// What an app calls the parts of a look where it has words of its own, in the order it shows them. The scene and the shape
// come with the base.
const CALLED = { preset: 'base', line: 'line', colours: 'colours', tint: 'tint', backdrop: 'sky', filter: 'filter', filter2: 'filter 2', objects: 'things' };
const named = (said) => Object.keys(CALLED).find((name) => CALLED[name] === said);
const allColours = () => PALETTES.map(({ name, gradients }) => ({ label: name, colours: gradients.map((g) => ({ name: g.name, background: g.background, stops: g.stops })) }));
const none = () => {};

const sent = {};
function tell(part, value) {
  const text = JSON.stringify(value);
  if (sent[part] === text) return;
  sent[part] = text;
  post({ [part]: value });
}

// The screen's fineness as the page sees it, so that the app can have less drawn. The stage takes no more than 2.
const FINEST = Math.min(window.devicePixelRatio || 1, 2);
let share = 1;
Object.defineProperty(window, 'devicePixelRatio', { configurable: true, get: () => FINEST * share });

// Two frames on, when that size is on the screen.
const laid = () => requestAnimationFrame(() => requestAnimationFrame(() => tell('laid', { width: window.innerWidth, height: window.innerHeight })));
window.addEventListener('resize', laid);
laid();

let down = null;
window.addEventListener('pointerdown', (event) => {
  // A second finger makes it a pinch.
  down = event.isPrimary ? { x: event.clientX, y: event.clientY, since: event.timeStamp } : null;
});
window.addEventListener('pointerup', (event) => {
  if (down && event.isPrimary && Math.hypot(event.clientX - down.x, event.clientY - down.y) < TAP_REACH_PX && event.timeStamp - down.since < TAP_MS) post({ tap: true });
  down = null;
});

export function createControls({ where, on }) {
  const keys = {};
  let view = '';
  let hint = '';
  let values = null;
  const flags = new Set();
  // What each look made by hand was made from, by its text.
  const madeFrom = new Map();
  let tweaking = false;
  let locked = [];
  let due = false;

  // Whether the camera drifts is no part of it, as a finger on the picture ends that.
  const textOf = (look) => writeLook({ ...look, drift: false }, null);
  const callIt = () => {
    if (isWhole()) return values.preset;
    const from = madeFrom.get(textOf(values));
    return from ? `${from}, tweaked` : 'random';
  };
  const isWhole = () => writeLook(values, null).split('&').every((part) => ASIDE.has(part.split('=')[0]));

  const showLook = () => {
    if (!values) return;
    const before = sent.look;
    tell('look', { text: writeLook(values, null), name: values.preset, whole: isWhole(), called: callIt() });
    if (before && before !== sent.look) tell('back', true);
    showParts();
  };
  // Once for a look's many settings, not once for each.
  const showParts = () => {
    if (!tweaking || due) return;
    due = true;
    setTimeout(() => {
      due = false;
      if (!tweaking) return;
      const parts = new Map(partsOf(values, locked).map((part) => [part.name, part]));
      tell('parts', Object.entries(CALLED).map(([name, said]) => {
        const { objects, ...part } = parts.get(name);
        return { ...part, name: said, things: objects };
      }));
    }, 0);
  };
  const showLocked = () => tell('locked', new Set(PARTS.filter((part) => Object.hasOwn(CALLED, part.name) && isLocked(part, locked)).map((part) => part.locks.join())).size);

  return {
    status: {
      show: none, say: none, hide: none, stand: none, stir: none,
      hint(text) {
        if (text === undefined) return hint;
        hint = text;
        if (text) console.log(`hint: ${text}`);
      },
      addKey(letter, label, press) {
        keys[letter] = press;
        const key = { show: () => key, press: () => key, tip: () => key };
        return key;
      },
    },
    intro: {
      open: none, hide: none, setBusy: none, showGuide: none, askInput: none, back: none, leave: none,
      left: () => null,
      fail: (notice) => tell('broken', notice),
      explain: (route, result) => explainFailure(where, route, result),
    },
    inputs: { open: none, close: none, isOpen: false },
    transport: { update: none },
    diagnostics: {
      isOpen: false,
      toggle: none,
      log: (text) => console.log(text),
      tick({ paints }) {
        const { canvas } = this;
        tell('drawn', { fps: paints * 2, width: canvas.width, height: canvas.height });
      },
      canvas: document.getElementById('ridge'),
      report: () => '',
    },
    list: { show: none, hide: none, toggle: none, refresh: none },
    looks: {
      isOpen: false, show: none, hide: none, choose: none, goTo: none, toggle: none, showBank: none,
      showPreset: () => showLook(),
      showWanted: (wanted) => tell('making', wanted?.preset ?? ''),
    },
    picker: { open: none },
    page: {
      view: () => view,
      setView(next) {
        view = next;
        document.body.dataset.view = next;
        tell('view', next);
      },
      flag(name, set) {
        if (set) flags.add(name);
        else flags.delete(name);
      },
      has: (name) => flags.has(name),
    },
    makePanel(args) {
      values = args.values;
      const { rolling } = args;
      locked = [...rolling.locked];
      // Does `change`, and remembers what the look it leaves was made from: `from`, or what the one before was.
      const making = (change, from = callIt().replace(/, tweaked$/, '')) => {
        const before = textOf(values);
        change();
        const after = textOf(values);
        if (after !== before) madeFrom.set(after, from);
        showLook();
      };
      const putBase = (preset) => making(() => args.onPreset(preset), preset);
      window.phone = {
        start: () => on.diagnostics.onStart('test'),
        stop: () => on.diagnostics.onStop(),
        pick: (name) => on.looks.onPick(name),
        roll: () => keys.r(),
        back() {
          // First the changes made by hand, one at a time.
          if (args.onUndo()) {
            showLook();
            return;
          }
          const was = sent.look;
          window.pulsr.unrollLook();
          showLook();
          if (sent.look === was) tell('back', false);
        },
        auto: (change) => rolling.onAuto(change),
        flat: (set) => rolling.onFlat(set),
        chill: (set) => rolling.onChill(set),
        milky: (set) => rolling.onMilky(set),
        wild: (set) => args.onWild(set),
        front: () => args.onResetView(),
        // Whether the app is showing the parts of the look.
        tweaking(set) {
          tweaking = set;
          delete sent.parts;
          showParts();
        },
        colours: () => allColours(),
        base: putBase,
        set: (changes) => making(() => args.onChanges(changes)),
        rollPart(name) {
          const was = values.preset;
          making(() => args.onRollPart(named(name)));
          // Under what is locked a new base is on at once, and the look is made from that.
          if (values.preset !== was) {
            madeFrom.set(textOf(values), values.preset);
            showLook();
          }
        },
        lock(part, set) {
          for (const name of partOf(named(part)).locks) rolling.onLock(name, set);
        },
        // Puts on a look from its text, as it was before the page had to be loaded again.
        put: (text) => args.onPasteLook(text),
        // Puts on a look that came from somewhere else, and tells the app as `pasted` how that went.
        paste(text) {
          const { look, why } = readPasted(text);
          if (look) making(() => args.onPasteLook(look), readLook(look).values.preset);
          post({ pasted: why ?? 'on' });
        },
        // How much of the screen's fineness is drawn, each way.
        share(next) {
          if (next === share) return;
          share = next;
          window.pulsr.stage.resize();
        },
      };
      // The rest of the page is up once this frame is over.
      const ready = () => (window.pulsr ? tell('ready', true) : setTimeout(ready, 10));
      setTimeout(ready, 0);
      showLook();
      showLocked();
      return { show: none, hide: none, toggle: none, step: none, pickPresets: none, refresh: showLook, showBank: none, showWanted: none, showAuto: none, showMilky: none, showRolling: none, showUndo: none,
        showLocked(next) {
          locked = [...next];
          showLocked();
          showParts();
        },
        showMidi: none, showLearn: none, showTempo: none, showSwitches: none };
    },
  };
}
