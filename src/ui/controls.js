// The page's controls, made in one place: the introduction, the status line and its keys,
// the input menu, the seek bar, the poster's prompt, the diagnostics panel, the control
// list, the looks, the file chooser and the options. The page reaches its controls only through what this hands back,
// so a page that shows none of its own can be handed stand-ins of the same shape.
import { createIntro } from './intro.js';
import { createPoster } from './poster.js';
import { createStatus } from './status.js';
import { createInputs } from './inputs.js';
import { createTransport } from './transport.js';
import { createDiagnostics } from './diagnostics.js';
import { createControlList } from './list.js';
import { createLooks } from './looks.js';
import { createColumn } from './column.js';
import { createHelp } from './help.js';
import { partsOf } from '../parts.js';
import { createPicker } from './picker.js';
import { createPanel } from './panel.js';

// The body's view (cover, intro, asking, live, stopped) and the classes that show or hide
// controls: `handled`, `files`, `options`, `looks`, `dropping`, `clearing`, `bare`,
// `choosing`, `sleeve`.
const page = {
  view: () => document.body.dataset.view,
  setView(view) {
    document.body.dataset.view = view;
  },
  flag(name, on) {
    document.body.classList.toggle(name, Boolean(on));
  },
  has: (name) => document.body.classList.contains(name),
};

// `where`, `sources`, `desk` and `app` are what the introduction offers; `desktop` is whether this is
// the desktop app, and `version` the pulsr this is, both for the control list. `on` holds
// each control's callbacks, by control: `intro`, `status`, `inputs`, `transport`, `poster`,
// `diagnostics` (with the capture it checks), `list`, `looks` and `picker`. They are made in this order, as some
// read the page as they are made. The options, and what makes the looks a panel of their own, are
// made later, by `makePanel`, once the graphics are up.
export function createControls({ where, sources, desk, app, desktop, version, on }) {
  const intro = createIntro({ where, sources, desk, app, ...on.intro });
  const status = createStatus(on.status);
  const inputs = createInputs(on.inputs);
  const transport = createTransport(on.transport);
  createPoster(on.poster);
  const diagnostics = createDiagnostics(on.diagnostics);
  // The control list, a sheet that opens beside the options.
  const list = createControlList({ desktop, version, ...on.list });
  // The looks, a sheet in the same place. What it shows of the look that is on, and what it changes,
  // is there once the options are.
  let given = null;
  let turned = () => {};
  const looks = createLooks({
    ...on.looks,
    parts: () => (given ? partsOf(given.values) : []),
    onTake: (changes) => given?.onChanges(changes),
    onTurn: (name) => turned(name),
  });
  const picker = createPicker(on.picker);

  // The options and the looks' column, which are told of everything together.
  function makePanel(args) {
    given = args;
    const help = createHelp();
    const column = createColumn({ ...args, looks, help });
    const stepped = (step) => (...by) => {
      step(...by);
      // Once the looks have been shown as they are now.
      queueMicrotask(looks.follow);
    };
    const panel = createPanel({ ...args, help, onPart: looks.swap, onStepPreset: stepped(args.onStepPreset), onStepPart: stepped(args.onStepPart) });
    turned = (name) => {
      column.turned(name);
      panel.pickPart(name);
    };
    const both = (name) => (...now) => {
      panel[name](...now);
      column[name](...now);
    };
    return { ...panel, ...Object.fromEntries(['refresh', 'showWanted', 'showLocked', 'showUndo', 'showRolling', 'showAuto'].map((name) => [name, both(name)])) };
  }

  return { status, intro, inputs, transport, diagnostics, list, looks, picker, page, makePanel };
}
