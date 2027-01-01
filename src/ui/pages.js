// The pages of rows in the looks' panel (column.js), for everything that is not picked from pictures:
// the objects, the sliders, how looks are rolled and change by themselves, the bank, what controls
// pulsr from outside, and the settings that are about this device rather than about a look.
// Each is a tweakpane pane, and the rows that are settings are made by rows.js.
import { Pane } from 'tweakpane';
import { OBJECTS, SETTINGS, shown } from '../settings.js';
import { targets } from '../control/targets.js';
import { autoRows, bindSetting, rollingRows, sliderFolders } from './rows.js';

export const OBJECTS_PAGE = 'objects';
// The pages that are no part of a look, in the order the column has them.
export const PAGES = ['advanced sliders', 'random + auto', 'bank', 'control', 'settings'];
const [SLIDERS, ROLLING, BANK, CONTROL, DEVICE] = PAGES;
// The settings that a change of look leaves be, which are on a page of their own.
const STICKY = SETTINGS.filter((s) => s.sticky);
// What the resolution can be held to, as shares of the screen's own each way.
const RESOLUTIONS = [['full', 1], ['three quarters', 0.75], ['half', 0.5]];

// `explain(row, text)` has a row's name say what it does (help.js); the rest is what the page hands the
// panel (main.js). Returns `pages`, by name, each `{ element, refresh() }`, where `refresh` brings its
// rows up to date, and what shows each thing that is not in `values` as it is now.
export function createPages({ values, explain, onChange, onPutBack, onWild, rolling: rolled, bank, lookText, onPasteLook, control, device }) {
  const pages = new Map();
  // Makes the page `name`: `fill(pane, tools)` puts its rows in and may give back what else is to be
  // done as it is refreshed.
  function page(name, fill) {
    const element = document.createElement('div');
    element.className = 'rows';
    const pane = new Pane({ container: element });
    // Tweakpane writes into this copy; changes reach the page only through onChange.
    const model = { ...values };
    // Set while the rows catch up with what is so, so that does not echo back.
    let refreshing = false;
    const quietly = (change) => {
      const was = refreshing;
      refreshing = true;
      try { change(); } finally { refreshing = was; }
    };
    const bind = (parent, s, index, only = null) => bindSetting(parent, model, s, {
      index, only, onChange, onPutBack, isRefreshing: () => refreshing, explain, pickable: () => {},
    });
    const press = (parent, title, hint, onPress) => {
      const button = parent.addButton({ title }).on('click', onPress);
      button.element.title = hint;
      return button;
    };
    const more = fill(pane, { element, model, bind, press, quietly, isRefreshing: () => refreshing });
    pages.set(name, {
      element,
      refresh: () => quietly(() => {
        Object.assign(model, values);
        more?.();
        pane.refresh();
      }),
    });
  }

  page(OBJECTS_PAGE, (pane, { element, model, bind }) => {
    const rows = OBJECTS.map((name) => [name, bind(pane, SETTINGS.find((s) => s.name === name))]);
    const none = Object.assign(document.createElement('p'), { textContent: 'changes nothing in this look' });
    element.append(none);
    return () => {
      for (const [name, row] of rows) row.hidden = !shown(model, name);
      none.hidden = rows.some(([, row]) => !row.hidden);
      pane.hidden = !none.hidden;
    };
  });

  page(SLIDERS, (pane, { model, bind }) => sliderFolders(pane, bind, model).limit);

  let rollRows = null;
  let auto = null;
  page(ROLLING, (pane) => {
    rollRows = rollingRows(pane, { ...rolled, onWild }, explain);
    auto = autoRows(pane, rolled, explain);
  });

  // ---- the bank: the looks kept, by slot, and the look as text ----
  let showBank = null;
  page(BANK, (pane, { press, quietly, isRefreshing }) => {
    const banked = { slot: 0, name: '' };
    // The bank's slots as last shown, the empty ones null.
    let slots = [];
    let list = null;
    function listSlots() {
      if (list) pane.remove(list);
      const options = [
        { text: slots.some(Boolean) ? 'pick a look' : 'nothing kept yet', value: 0 },
        ...slots.flatMap((kept, i) => (kept ? [{ text: `${i + 1} · ${kept.name}`, value: i + 1 }] : [])),
      ];
      list = pane.addBinding(banked, 'slot', { label: 'slot', options, index: 0 }).on('change', (event) => {
        // Putting a look on shows the bank again, which rebuilds this list: not from inside its own change.
        if (!isRefreshing() && event.value) queueMicrotask(() => bank.onLoad(event.value));
      });
      // The first choice only says what the list is for.
      list.element.querySelector('select').options[0].disabled = true;
      explain(list.element, 'the looks you have kept. picking one puts it on. keys 1 to 0 put on the first ten, and shift with the key keeps the current look in that slot. the left and right arrows go back and forward through them');
    }
    listSlots();
    // The slot a name is being typed for, while the name field has focus: a look put on
    // meanwhile neither takes the name nor wipes it.
    let renaming = 0;
    const naming = pane.addBinding(banked, 'name', { label: 'name' }).on('change', (event) => {
      const slot = renaming || banked.slot;
      if (!isRefreshing() && slot) bank.onRename(slot, event.value);
    });
    explain(naming.element, 'what the picked slot is called: type another name and press enter');
    naming.element.addEventListener('focusin', () => { renaming = banked.slot; });
    // Left, the field shows the name of the slot that is picked now.
    naming.element.addEventListener('focusout', () => {
      renaming = 0;
      quietly(() => {
        banked.name = slots[banked.slot - 1]?.name ?? '';
        naming.refresh();
      });
    });
    press(pane, 'keep as new', 'keeps the current look in the first empty slot', () => bank.onNew());
    const over = press(pane, 'keep over this slot', 'replaces the picked slot’s look with the current one', () => banked.slot && bank.onSave(banked.slot));
    const drop = press(pane, 'empty this slot', 'takes the picked slot’s look out of the bank', () => banked.slot && bank.onRemove(banked.slot));
    const file = pane.addFolder({ title: 'as a file' });
    press(file, 'export bank', 'saves the whole bank as a file, to keep or to open in another pulsr', () => bank.onExport());
    press(file, 'import bank', 'adds the looks from a bank file to this bank', () => bank.onImport());

    // The look as text. Typing or pasting another over it and pressing enter puts that one on.
    const written = { look: '' };
    const text = pane.addFolder({ title: 'as text' });
    const box = text.addBinding(written, 'look', { label: 'paste look' }).on('change', (event) => {
      if (!isRefreshing()) onPasteLook(event.value);
    });
    explain(box.element, 'this look as text: copy it out, or paste another in and press enter');
    function showLook() {
      if (written.look === lookText()) return;
      quietly(() => {
        written.look = lookText();
        box.refresh();
      });
    }
    // The camera moves without the panel hearing of it, so the text is brought up to date as
    // the box is entered, and as it is left, since it is not changed while it is in use.
    box.element.addEventListener('focusin', showLook);
    box.element.addEventListener('focusout', showLook);

    // Shows the bank's slots, with slot `on` (0 for none) as the one picked.
    showBank = (next, on) => quietly(() => {
      slots = next;
      banked.slot = slots[on - 1] ? on : 0;
      if (!renaming) banked.name = slots[banked.slot - 1]?.name ?? '';
      listSlots();
      naming.disabled = over.disabled = drop.disabled = !banked.slot;
      naming.refresh();
    });
    showBank([], 0);
    return () => {
      // Text being typed or pasted into the box stays until it is put on or the box is left.
      if (!box.element.contains(document.activeElement)) showLook();
    };
  });

  // ---- performing, and control from outside ----
  let switches = null;
  let connect = null;
  let learn = null;
  page(CONTROL, (pane, { press }) => {
    const live = pane.addFolder({ title: 'live' });
    if (control.onDrop) press(live, 'drop', 'sets off a drop now, as if the bass had just come in. the H key', () => control.onDrop());
    // The buttons that switch something show whether it is on.
    switches = {
      blackout: press(live, 'blackout', 'fades the picture to black and back. the X key', () => control.onBlackout()),
      freeze: press(live, 'freeze', 'holds the picture still, and lets it go. the Z key', () => control.onFreeze()),
    };
    press(live, 'clear screen', 'fills the screen and keeps everything else off the picture. shift+F, and esc to leave', () => control.onClear());
    if (control.onOutput) press(live, 'output mode', 'sends the picture to other software, through Syphon on a Mac and Spout on Windows, and opens a desk with the controls and a preview in place of this window', () => control.onOutput());

    if (control.onTake) {
      const takes = pane.addFolder({ title: 'recording' });
      press(takes, 'portrait / sideways', 'steps from off to portrait (the picture at 1080 × 1920 for a phone video) to sideways (a 1920 × 1080 picture recorded on its side, for watching with the phone turned, opening on a phone turning), and shades where a video app puts its buttons. shift+C', () => control.onPortrait());
      press(takes, 'start recording', 'records a take now, of the picture and whatever sound is heard, until it is stopped. the K key', () => control.onTakeStart());
      press(takes, 'stop recording', 'stops a take started by hand and saves it. the L key', () => control.onTakeStop());
      press(takes, 'record a take', 'arms a recording: the next sound file opened or dropped is recorded from its start to its end, then saved. the C key, again to cancel', () => control.onTake());
    }

    const midi = pane.addFolder({ title: 'midi' });
    connect = press(midi, 'connect midi', 'listens to a midi controller: its pads put on the bank’s slots, and anything else can be tied below', async () => {
      connect.title = await control.onConnect();
    });
    explain(midi.addBinding(control.heard, 'midi', { label: 'midi', readonly: true, interval: 250 }).element, 'the last thing a controller sent, and what it did');
    const all = targets();
    const tying = { target: all[0].target };
    const tied = midi.addBinding(tying, 'target', { label: 'tie', options: all.map((t) => ({ text: t.label, value: t.target })) });
    explain(tied.element, 'what to tie a pad, a key or a knob to: pick it here, press learn, then move the control');
    learn = press(midi, 'learn', 'the next pad, key or knob you move is tied to what is picked above', async () => {
      learn.title = await control.onLearn(tying.target);
    });
    press(midi, 'forget', 'unties every control from what is picked above', () => { learn.title = control.onForget(tying.target); });

    if (control.desktop) {
      const folder = pane.addFolder({ title: 'osc' });
      const osc = { ...control.osc };
      const rows = [
        [folder.addBinding(osc, 'on', { label: 'osc in' }), 'listens for osc messages from a control surface or other software on this network, such as /pulsr/roll or /pulsr/slot 3'],
        [folder.addBinding(osc, 'port', { label: 'osc port', min: 1024, max: 65535, step: 1, format: (n) => String(Math.round(n)) }), 'the port to listen on: set whatever sends to the same one'],
      ];
      for (const [row, help] of rows) {
        row.on('change', (event) => { if (event.last !== false) control.onOsc({ ...osc }); });
        explain(row.element, help);
      }
      explain(folder.addBinding(control.heard, 'osc', { label: 'osc', readonly: true, interval: 250 }).element, 'whether osc is listening, and the last message that arrived');
    }
    press(pane, 'control list', 'every key, what a controller does untied, and every osc address, in a list beside this', () => control.onList());
  });
  const showSwitches = (on) => {
    for (const [name, button] of Object.entries(switches)) button.element.querySelector('button')?.setAttribute('aria-pressed', String(!!on[name]));
  };
  showSwitches({});

  // ---- this device ----
  page(DEVICE, (pane, { bind, press }) => {
    const sound = pane.addFolder({ title: 'sound' });
    for (const s of STICKY) bind(sound, s);
    const picture = pane.addFolder({ title: 'picture' });
    const held = { resolution: device.resolution };
    const resolution = picture.addBinding(held, 'resolution', { label: 'resolution', options: RESOLUTIONS.map(([text, value]) => ({ text, value })) })
      .on('change', (event) => device.onResolution(event.value));
    explain(resolution.element, 'the most detail the picture is drawn with. lower is easier on the computer. a look that is too slow goes lower by itself either way');
    press(picture, 'full screen', 'fills the screen with the page. the F key', () => device.onFullScreen());
    press(pane, 'diagnostics', 'what pulsr is hearing and drawing, for when something is wrong. the D key', () => device.onDiagnostics());
  });

  return {
    pages,
    showBank,
    showAuto: auto.show,
    showRolling: rollRows.show,
    showSwitches,
    // What the midi and learn buttons say.
    showMidi(text) { connect.title = text; },
    showLearn(text) { learn.title = text; },
  };
}
