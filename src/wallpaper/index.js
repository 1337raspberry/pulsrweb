// pulsr as a desktop wallpaper: one look over the whole screen, moving to what the computer
// is playing, with none of the page's controls. The program showing it gives it the sound
// and the settings, which wallpaper.html takes in. The look is a view, as the splitclock's
// panes are (src/splitclock/view.js), so only looks with no scene can be shown.

import { Vector2 } from 'three/webgpu';
import { FrameRing } from '../audio/frame-ring.js';
import { createDemo } from '../audio/demo-source.js';
import { fetchEntries } from '../looks/entries.js';
import { noiseReady } from '../looks/lib/noise.js';
import { findGradient, findPalette } from '../palettes.js';
import { createStage } from '../scene/stage.js';
import { defaults, fitted } from '../settings.js';
import { createCompose } from '../splitclock/compose.js';
import { createView, viewEntries } from '../splitclock/view.js';
import { LOOKS, SIZE, backFor, densityFor, lookFor, lookOn, shareFor } from './looks.js';
import { createPicker } from './picker.js';
import { BANDS, SOUND_RATE, WIDTH, createFeed, createIdling, paceAt, tuningFor } from './sound.js';

// A frame is drawn this much early, as a share of its time, so that a screen whose clock
// wobbles does not make it miss its turn and wait for the next.
const EARLY = 0.1;
// If the graphics are lost the page is loaded again, but not sooner than this after it was
// last loaded, in ms, so that a graphics card that cannot draw it is not asked for ever.
const RELOAD_AFTER_MS = 30000;
// How long after its last row has left a ridge is taken to be flat, in seconds: its levels
// take a moment to fall.
const FALLS_SEC = 1.5;
// Where the look picked on the page is kept. Wallpapers can share one store, so the name is long.
const KEPT = 'pulsr-wallpaper-look';

const host = window.wallpaperHost;
const query = new URLSearchParams(location.search);
const ring = new FrameRing(WIDTH, SOUND_RATE);
const feed = createFeed(ring, tuningFor(navigator.userAgent));
// The made-up signal is shaped by the opening look's settings, as the page's own cover is.
const idling = createIdling({ source: feed, demo: createDemo(defaults(), BANDS) });

host.onSound = (given) => {
  const at = performance.now() / 1000;
  if (feed.hear(given, at)) idling.heard(at);
};

function lost() {
  setTimeout(() => location.reload(), Math.max(RELOAD_AFTER_MS - performance.now(), 0));
}

const [stage] = await Promise.all([
  createStage(document.getElementById('ridge'), { forceWebGL: query.has('webgl'), onLost: lost }),
  noiseReady,
]);
stage.controls.enabled = false;
const compose = createCompose(stage.renderer);
const buffer = new Vector2();
// How many of the canvas's pixels go to one of pulsr's, whose sizes are all in the latter,
// and the share of the screen's resolution the canvas is drawn at.
let ratio = 1;
let share = 1;

// The view on the screen and the size it is drawn at, and one being made to take its place.
let shown = null;
let next = null;
let size = { width: 0, height: 0, ratio: 0 };
// The look last asked for, and whether one is being made.
let wanted = '';
let making = false;
// For being still on silence: how long the looks' time has been held back, when the last
// frame was, and when something other than sound last changed the picture, all in seconds.
let held = 0;
let last = 0;
let stirred = 0;
const stir = () => { stirred = performance.now() / 1000; };
// The looks' time falls behind the clock by `held`, and the sound keeps to the clock.
const source = { read: (t, out) => idling.read(t + held, out) };

const seenAt = () => ({ width: size.width / ratio, height: size.height / ratio });
const letGo = (view) => view?.dispose().catch((error) => console.error(error));

// The colours a look is drawn in.
const coloursOf = (values) => findGradient(findPalette(values.palette), values.colours);

// What was last picked on the page, kept from one start to the next where the store works.
let kept = null;
try {
  kept = JSON.parse(localStorage.getItem(KEPT));
} catch {}
const setLook = () => host.user.look ?? query.get('look');
const picker = createPicker({
  looks: LOOKS,
  onPick(look) {
    kept = { look, set: lookFor(setLook()) };
    try {
      localStorage.setItem(KEPT, JSON.stringify(kept));
    } catch {}
    settle();
  },
});

// Makes the look asked for and puts it on once it is compiled, the one before staying up
// until then. If another has been asked for meanwhile, that is made after it.
async function change() {
  if (making) return;
  making = true;
  while (shown?.values.preset !== wanted) {
    const name = wanted;
    try {
      const values = fitted(defaults(name));
      await fetchEntries(viewEntries(values));
      next = createView({ renderer: stage.renderer, chains: stage.chains, ring, values, pixelRatio: () => ratio, size, seen: seenAt(), back: () => backFor(name, host.user.distance) });
      await next.prepare();
      letGo(shown);
      shown = next;
      stir();
      document.body.style.background = coloursOf(values).background;
    } catch (error) {
      console.error(`the look ${name} could not be made`, error);
      letGo(next);
      // The look that is on stays, unless another has been asked for.
      if (wanted === name) break;
    } finally {
      next = null;
    }
  }
  making = false;
}

function follow() {
  stage.renderer.getDrawingBufferSize(buffer);
  const density = densityFor(buffer.x / share, buffer.y / share);
  ratio = density * share * shareFor(host.user.size, SIZE);
  if (buffer.x === size.width && buffer.y === size.height && ratio === size.ratio) return;
  size = { width: buffer.x, height: buffer.y, ratio };
  stir();
  // The picker is laid out in the page's pixels, which may be the screen's or not. It keeps
  // its size whatever the look's, so that it can always be pressed.
  picker.scale((density * window.innerWidth * share) / buffer.x);
  for (const view of [shown, next]) view?.setSize(size.width, size.height, seenAt());
}

// Takes up the settings as they are now.
function settle() {
  share = shareFor(host.user.resolution);
  stage.setScale(share);
  follow();
  picker.enable(host.user.picker !== false);
  idling.setStill(host.user.still === true);
  stir();
  const name = lookOn(setLook(), kept);
  if (name === wanted) return;
  wanted = name;
  picker.show(name, coloursOf(defaults(name)));
  change();
}

// How fast the looks' time is to go at `seconds`, 0 to 1.
function pace(seconds) {
  if (host.user.still !== true || making || !shown) return 1;
  const { rows, speed } = shown.values;
  return paceAt(seconds - Math.max(idling.quietFrom, stirred), rows / speed + FALLS_SEC);
}

let drawnAt = -Infinity;
function frame(stamp) {
  if (host.paused) return;
  // The page holds itself to the frame rate asked for; no program is bound to do it.
  const least = host.general.fps > 0 ? 1000 / host.general.fps : 0;
  const since = stamp - drawnAt;
  if (since < least * (1 - EARLY)) return;
  // Kept in step with the rate asked for, unless it has fallen a whole frame behind.
  drawnAt = since < least * 2 ? drawnAt + least : stamp;
  stage.takeSize();
  follow();
  const clock = stamp / 1000;
  const going = pace(clock);
  held += (clock - last) * (1 - going);
  last = clock;
  // Nothing moves, so nothing is drawn: the canvas keeps the last picture.
  if (going === 0) return;
  const seconds = clock - held;
  // A look being compiled has to be drawn, unseen, for its compiling to go on.
  for (const view of [shown, next]) {
    view?.frame(seconds, true, source);
    view?.draw();
  }
  if (shown) compose.draw([{ picture: shown.target.texture, box: { x: 0, y: 0, width: size.width, height: size.height } }], '', null, size.width, size.height);
}

host.onChange = settle;
settle();
stage.renderer.setAnimationLoop(frame);

// A hook for checking the page from a console.
window.pulsrWallpaper = { stage, ring, idling, size: () => size, shown: () => shown?.values.preset, making: () => making, pace: () => pace(performance.now() / 1000) };
