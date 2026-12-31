// The splitclock: the screen split between up to four looks rolled at random, each in a pane of its
// own over black, with a clock of the time of day fixed in the middle over everything. The
// page's own look is not drawn meanwhile. Where the panes are and when each comes and goes
// is the director's (director.js); every change lands on a tick of the clock, as a hard cut.
//
// Each pane's look is a view (view.js), made and compiled ahead of when it is needed, so a
// pane cuts in with its look ready. Only one look is compiled at a time on the renderer, so
// views are made one after another, and the page's own look-making is stopped while the mode
// is on (stage.stopPreparing).

import { Vector2 } from 'three/webgpu';
import { createView, viewEntries } from './view.js';
import { createDirector } from './director.js';
import { createCompose } from './compose.js';
import { clockText } from './clock.js';
import { clockBox, createKick, pixelRect } from './layout.js';
import { fetchEntries } from '../looks/entries.js';
import { deal } from '../milky.js';
import { rollPanel } from '../roll.js';
import { defaults, fitted } from '../settings.js';

// The size a view is made at before it is known which pane it will fill, as a share of the
// canvas each way: about the size of an average pane. It is drawn at its pane's own size
// once it arrives.
const GUESS = 0.42;

// `stage` is the page's stage, `ring` its sound ring and `signals` its shared signals, which
// the director's pace follows. `held()` gives the settings a roll is to leave as they are
// (the locks, as the page has them), `carried()` the settings every pane takes from the
// page's own (how the ridge answers the music), `chilled()` whether chill mode is on as a pane
// is made, `milked()` whether milky mode is, and `log(text)` is told what failed.
export function createSplitclock({ stage, ring, signals, held = () => ({}), carried = () => ({}), chilled = () => false, milked = () => false, log = () => {} }) {
  const { renderer } = stage;
  const compose = createCompose(renderer);
  const kick = createKick();
  // The canvas's drawing buffer size, read each frame.
  const buffer = new Vector2();
  let director = null;
  // Each time the mode is turned on is a run of its own, and so is each time milky mode is
  // turned on or off in it; a view made for an earlier run is let go as soon as it is made.
  let run = 0;
  // The panes shown, by the director's id: `{ view, rect, box }`, `rect` in shares of the
  // screen and `box` in pixels.
  const shown = new Map();
  // Views made ahead for panes to come, each `{ view, ready }`, and whether one is being
  // made now.
  const spare = [];
  let making = false;
  // What milky mode laid over the last pane made.
  let laid = [];
  // The clock's text as last shown, the canvas's size in pixels, and the clock's box on it.
  let text = '';
  let size = { width: 0, height: 0 };
  let box = null;

  const isOn = () => director !== null;
  const letGo = (view) => view.dispose().catch((error) => log(`a pane could not be let go: ${error && error.message}`));
  const ratio = () => stage.pixelRatio.value || 1;

  // Draws `view` at the pixel size of `box`, the size it is seen at following.
  function fit(view, at) {
    view.setSize(at.width, at.height, { width: at.width / ratio(), height: at.height / ratio() });
  }

  // What to lay over the look `of` of a pane. One fold and no more: a pane is small, and there
  // are up to four of them to draw.
  function nextOver(of) {
    if (!milked()) return [];
    laid = deal(of, { last: laid, single: true });
    return laid;
  }

  // Makes the next view ahead, and starts compiling it. One at a time: the renderer compiles
  // one look at a time, and making a look's materials holds the page a moment too.
  async function makeOne() {
    making = true;
    const mine = run;
    try {
      const look = rollPanel(Math.random, held());
      const values = fitted({ ...defaults(look.preset, look.palette), ...carried(), ...look });
      const over = nextOver(values);
      await fetchEntries(viewEntries(values, over));
      if (mine !== run) return;
      const guess = { width: Math.max(1, Math.round(size.width * GUESS)), height: Math.max(1, Math.round(size.height * GUESS)) };
      const view = createView({
        renderer, chains: stage.chains, ring, values, over, pixelRatio: ratio, size: guess,
        seen: { width: guess.width / ratio(), height: guess.height / ratio() },
      });
      view.shared.measured.chill(chilled());
      const made = { view, ready: false };
      spare.push(made);
      try {
        await view.prepare();
        made.ready = true;
      } catch (error) {
        const at = spare.indexOf(made);
        if (at >= 0) spare.splice(at, 1);
        letGo(view);
        if (mine === run) log(`a pane's look could not be compiled: ${error && error.message}`);
      }
    } catch (error) {
      log(`a pane's look could not be made: ${error && error.message}`);
    } finally {
      making = false;
    }
  }

  // Follows a canvas that has changed size: the director lays the panes out for its shape,
  // and every pane is drawn at its new size in pixels.
  function follow(width, height) {
    size = { width, height };
    director.setAspect(width / height);
    for (const { id, rect } of director.panes()) {
      const pane = shown.get(id);
      if (!pane) continue;
      pane.rect = rect;
      const at = pixelRect(rect, width, height);
      if (at.width !== pane.box.width || at.height !== pane.box.height) fit(pane.view, at);
      pane.box = at;
    }
    box = clockBox(width, height, text || clockText(new Date()));
  }

  // One tick of the clock: the panes the director takes out are let go, and those it brings
  // in take the views that are ready, at their panes' sizes, all in this frame.
  function tick() {
    const ready = spare.filter((made) => made.ready);
    const { leave, arrive } = director.tick({ ready: ready.length, energy: signals.energy.value, kick: kick.take() });
    for (const id of leave) {
      const pane = shown.get(id);
      if (!pane) continue;
      shown.delete(id);
      letGo(pane.view);
    }
    for (const { id, rect } of arrive) {
      const made = ready.shift();
      if (!made) break;
      spare.splice(spare.indexOf(made), 1);
      const at = pixelRect(rect, size.width, size.height);
      fit(made.view, at);
      shown.set(id, { view: made.view, rect, box: at });
    }
  }

  // Lays what is shown onto the canvas.
  function lay() {
    const pictures = [...shown.values()].map(({ view, box: at }) => ({ picture: view.target.texture, box: at }));
    compose.draw(pictures, text, box, size.width, size.height);
  }

  // A frame of the mode at `seconds` (the frame's time, as the page has it): `heard` says
  // whether sound is arriving, and `source` is what the panes' ridges read it from, as the
  // page's own ridge does (null to hold them still).
  function frame({ seconds, heard, source }) {
    if (!isOn()) return;
    renderer.getDrawingBufferSize(buffer);
    if (buffer.x !== size.width || buffer.y !== size.height) follow(buffer.x, buffer.y);
    kick.hear({ beat: signals.beat.value, drop: signals.drop.value });
    const now = clockText(new Date());
    if (now !== text) {
      text = now;
      box = clockBox(size.width, size.height, text);
      tick();
    }
    if (!making && spare.length < director.wanted()) makeOne();
    for (const { view } of shown.values()) {
      view.frame(seconds, heard, source);
      view.draw();
    }
    // A view still compiling is drawn, unseen, for its compiling to go on; one that is ready
    // gathers rows until it is shown.
    for (const { view, ready } of spare) {
      view.frame(seconds, heard, source);
      if (!ready) view.draw();
    }
    lay();
  }

  // Lays the panes onto the canvas again as they were last drawn, the clock as it was: for a
  // frozen picture that has to be drawn again.
  function redraw() {
    if (!isOn() || !box) return;
    lay();
  }

  // Sets off a drop in every pane, each of which hears the music for itself.
  function drop() {
    for (const { view } of shown.values()) view.shared.measured.drop();
  }

  // Starts the mode: the clock alone over black, then the panes, one tick after another.
  function on() {
    if (isOn()) return;
    run += 1;
    // The page's own look is not drawn while the mode is on, so a look being made ready for
    // it would wait for ever, and every pane's with it.
    stage.stopPreparing();
    renderer.getDrawingBufferSize(buffer);
    size = { width: buffer.x, height: buffer.y };
    director = createDirector({ aspect: size.width / size.height });
    director.start();
    text = '';
    kick.take();
  }

  // Ends the mode at once: every pane and every view made ahead is let go.
  function off() {
    if (!isOn()) return;
    run += 1;
    director = null;
    for (const { view } of shown.values()) letGo(view);
    shown.clear();
    for (const { view } of spare.splice(0)) letGo(view);
    box = null;
  }

  // One pane, picked at random, cuts out on the next tick and a new roll cuts into its place.
  function reroll() {
    director?.reroll();
  }

  // Turns chill mode on or off in every pane, those made ahead too.
  function chill(on) {
    for (const { view } of [...shown.values(), ...spare]) view.shared.measured.chill(on);
  }

  // Milky mode has been turned on or off. The panes shown are folded, or put back as they were,
  // where they stand, one a frame, as each has shaders to compile; the views made ahead are
  // given up for ones made with it as it is now.
  async function milky() {
    if (!isOn()) return;
    run += 1;
    const mine = run;
    for (const { view } of spare.splice(0)) letGo(view);
    for (const { view } of [...shown.values()]) {
      try {
        const over = nextOver(view.values);
        await fetchEntries(over.map((name) => ['filter', name]));
        if (mine !== run) return;
        view.layOver(over);
      } catch (error) {
        log(`a pane could not be folded: ${error && error.message}`);
      }
      await new Promise((next) => requestAnimationFrame(next));
    }
  }

  return { on, off, isOn, frame, drop, chill, milky, redraw, reroll, panes: () => [...shown.values()].map(({ view, box: at }) => ({ values: view.values, box: at })) };
}
