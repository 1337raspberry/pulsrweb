// A view: one flat look drawn on its own, into a render target of its own size, beside the
// page's own look or in place of it. It has everything a look is drawn with that the page
// has only one of: its settings, its own uniforms (palette colours, `light`, the signals,
// time, the camera), a ridge with its own rows read from the one sound ring, the ridge's
// mesh, a backdrop, a scene, a camera that keeps to its front view, and a chain of filters.
// Only flat looks are made this way: no scene, and so no objects.
//
// A view is made ahead of when it is shown. Its ridge gathers rows from the moment it is
// first framed; its look is compiled in the background by prepare(), and put on when that
// is done.

import { Color, Group, PerspectiveCamera, Scene, Vector2 } from 'three/webgpu';
import { uniform } from 'three/tsl';
import { Ridge } from '../ridge/ridge.js';
import { PARAMS } from '../ridge/params.js';
import { HistoryRows } from '../scene/history-rows.js';
import { createRidgeMesh } from '../scene/ridge-mesh.js';
import { createBackdrop } from '../scene/backdrop.js';
import { pictureTarget } from '../scene/chain.js';
import { COVER_FOV, createRig } from '../scene/rig.js';
import { filterContext, lensOf, lightOf, meshValues, ridgeLook, rigLayout } from '../scene/look-setup.js';
import { createShared } from '../looks/shared.js';
import { entryOf } from '../looks/entries.js';
import { findGradient, findPalette } from '../palettes.js';
import { LAYOUTS, defaults } from '../settings.js';

// Levels in each frame of the sound ring, for each of its two channels.
const CHANNELS = 2;
// The scene a view's look is in: none.
const NO_SCENE = 'none';
// What a look being compiled for a view is failed with when the view is let go.
const LET_GO = 'the view was let go before its look was compiled';

// The entries a view of the settings `of` is built from, as `[slot, name]` pairs, to be
// fetched (fetchEntries) before the view is made. `over` is as for createView().
export const viewEntries = (of, over = []) => [
  ['scene', NO_SCENE], ['shape', of.shape], ['line', of.line], ['tint', of.tint], ['backdrop', of.backdrop],
  ...[of.filter, of.filter2, ...over].map((name) => ['filter', name]),
];

// Makes a view of the look `values` (every setting, as fitted() leaves them, with no scene)
// drawn with `renderer`, whose chains are `chains` (from createChains, the stage's
// `chains`), reading sound from `ring`, the page's FrameRing. Its entries must have been
// fetched (viewEntries). `pixelRatio()` gives the canvas's pixels to a CSS pixel. `size` is
// the picture's size in pixels, the drawing buffer's if not given, and `seen` the size it is
// shown at in CSS pixels ({ width, height }), which the weight of a sleeve's lines follows,
// the window's if not given. `back()`, if given, is how many times its own distance the
// camera is drawn from. `over` names filters to lay over the look's own two, in the order
// they are put on (milky mode's, from src/milky.js). Throws if the look cannot be built,
// having let go of what it had made.
//
// Gives back the view: `values`; `shared`, its own uniforms (its signals among them, for a
// tapped tempo to be handed on); `light`, whether its look is built for a light background
// (1) or a dark one (0); `target`, the render target it is drawn into, in linear colour;
// prepare(), frame(), layOver(), draw(), setSize(), isReady() and dispose().
export function createView({ renderer, chains, ring, values, pixelRatio: ratioNow, size: sized = null, seen = null, back = null, over = [] }) {
  if (values.scene !== NO_SCENE) throw new Error(`a view draws only looks with no scene, not ${values.scene}`);
  const bands = ring.width / CHANNELS;
  const shared = createShared(bands);
  Object.assign(shared.lens, lensOf(values));
  let shown = seen ?? { width: window.innerWidth, height: window.innerHeight };

  // The ridge, with the settings that are its params.
  const params = { ...PARAMS };
  for (const name of Object.keys(PARAMS)) if (Object.hasOwn(values, name)) params[name] = values[name];
  params.rowMs = 1000 / values.speed;
  const ridge = new Ridge(params, bands);

  // Its picture's size in pixels, and the canvas's pixels to a CSS pixel, for its shaders;
  // and the shape-filling stretch, which a view of its own size has none of.
  const buffer = sized ? null : renderer.getDrawingBufferSize(new Vector2());
  const size = { width: Math.max(1, Math.round(sized ? sized.width : buffer.x)), height: Math.max(1, Math.round(sized ? sized.height : buffer.y)) };
  const resolution = uniform(new Vector2(size.width, size.height));
  const pixelRatio = uniform(ratioNow());
  const fit = uniform(new Vector2(1, 1));

  // Drawn as every view's picture is (pictureTarget): whatever lays it onto the canvas
  // converts its colour.
  const target = pictureTarget(renderer, size.width, size.height);

  // The palette's colours. A look is built for a light background or a dark one, once.
  const palette = findPalette(values.palette);
  const gradient = findGradient(palette, values.colours);
  const scene = new Scene();
  scene.background = new Color();
  // As the page's own setColours, for an entry that moves the colours as it goes. A move
  // across from dark to light keeps the look as it was built.
  function setColours({ background, stops, ink }) {
    if (background !== undefined) {
      shared.background.value.set(background);
      scene.background.copy(shared.background.value);
    }
    if (stops) stops.forEach((colour, i) => shared.stops[i].value.set(colour));
    if (ink !== undefined) shared.ink.value.set(ink);
  }
  setColours({ background: gradient.background, stops: gradient.stops, ink: gradient.text });
  const light = lightOf(shared.background.value);
  shared.light.value = light;

  // The camera keeps to its look's front view, or the view its preset brings while the
  // preset's own shape is on, with the drift as the settings have it and no hand on it.
  const camera = new PerspectiveCamera(COVER_FOV, size.width / size.height, 1, 1000);
  const rig = createRig(camera);
  rig.setLayout(rigLayout(values));
  rig.setFov(values.fov);
  rig.goLive({ drift: values.drift, snap: true });
  const presetView = LAYOUTS[values.preset]?.view;
  if (presetView && values.shape === defaults(values.preset).shape) rig.setView(presetView);

  const chain = chains.forView({ scene, camera, lead: rig.lead, resolution, pixelRatio, target: rig.target, into: target });
  chain.setSize(size.width, size.height);

  // Everything the look draws is in `group`, kept out of the scene until it is compiled.
  const group = new Group();
  const look = { shape: entryOf('shape', values.shape), line: entryOf('line', values.line), tint: entryOf('tint', values.tint) };
  const sky = entryOf('backdrop', values.backdrop);
  const filtersWith = (names) => [values.filter, values.filter2, ...names].map((name) => entryOf('filter', name));
  // What each part of the look is told once a frame, as the page's own look tells its own.
  const entries = [look.shape, look.line, look.tint, sky, entryOf('scene', NO_SCENE), entryOf('filter', values.filter), entryOf('filter', values.filter2)];
  let mesh = null;
  let backdrop = null;
  // The ridge's look, made and put on the mesh once it is compiled, and the chain of
  // filters, put on the view then too.
  let ridged = null;
  let filters = null;
  // What is behind the ridge at a point, for the filters to read.
  let groundAt = null;
  try {
    mesh = createRidgeMesh({ history: new HistoryRows(ridge.fineCount, ridge.capacity), resolution, pixelRatio, fit, shared });
    mesh.setValues(meshValues(values, shown));
    group.add(mesh.object);
    // The backdrop puts what it is made of into the group, not straight into the scene.
    backdrop = createBackdrop({ scene: group, shared, resolution, pixelRatio, renderer });
    const set = backdrop.put(backdrop.make(sky));
    ridged = mesh.makeLook(ridgeLook(look, set));
    groundAt = set.groundAt;
    filters = chain.makeFilters(filtersWith(over), filterContext(shared, values, groundAt));
  } catch (error) {
    ridged?.dispose();
    mesh?.dispose();
    backdrop?.dispose();
    chain.dispose();
    target.dispose();
    throw error;
  }

  let gone = false;
  let ready = null;
  let readied = false;
  // The time of the frame last told, in milliseconds, which the camera moves on to.
  let stamp = performance.now();

  // Compiles the look in the background, with the view's own frames, and puts it on once
  // it is ready. The view must be drawn meanwhile (into its target, unseen), or this waits.
  // Only one look at a time is compiled on a renderer, the page's own among them, so this
  // may wait for others first. Resolves once the look is on; rejects if it could not be
  // compiled, or if the view is let go first.
  function prepare() {
    if (gone && !ready) return Promise.reject(new Error(LET_GO));
    ready ??= chain.prepare([group, ridged.group], filters, (tick) => ridged.ready(tick)).then(() => {
      if (gone) throw new Error(LET_GO);
      mesh.putLook(ridged);
      ridged = null;
      scene.add(group);
      chain.putFilters(filters);
      filters = null;
      readied = true;
    });
    return ready;
  }

  // Whether the look has been compiled and put on, and so shows when the view is drawn.
  const isReady = () => readied;

  // Brings the view up to `seconds` (the frame's time, as the page has it): the ridge takes
  // the sound in, and every part of the look is told the frame. `heard` says whether any
  // sound is arriving, and `source` is what the ridge reads it from (the sound ring unless
  // another is given, read as the ring is), or null for the ridge to hold still.
  function frame(seconds, heard, source = ring) {
    if (gone) return;
    stamp = seconds * 1000;
    pixelRatio.value = ratioNow();
    if (source) ridge.advance(seconds, source);
    const dt = shared.update(ridge, seconds, heard);
    const tick = { seconds, dt, heard, shared, values, camera, renderer, palette, gradient, setColours };
    for (const entry of entries) entry.frame?.(tick);
    mesh.frame(ridge, tick);
    // A shape that travels says where the camera should keep looking.
    rig.setLead(look.shape.lead?.() ?? null);
    rig.setKnock(mesh.knock());
    backdrop.frame(tick);
    chain.frameFilters(tick);
  }

  // Lays the filters `names` over the look's own two in place of what was laid there, once the
  // look is on. They are compiled as the view is next drawn, and must have been fetched.
  function layOver(names) {
    if (gone || !readied) return;
    chain.setFilters(filtersWith(names), filterContext(shared, values, groundAt));
  }

  // Draws the view into `into`, a render target: its own unless another is given, which is
  // to be made as pictureTarget() makes them, so that what is compiled for one serves both.
  function draw(into = target) {
    if (gone) return;
    if (back) rig.setBack(back());
    rig.place(stamp);
    shared.updateCamera(camera);
    chain.draw(into);
    rig.release();
  }

  // Draws the view at `width` by `height` pixels from now on. A change of shape fits the
  // camera's front view to the new shape where it depends on it, the drift going on as it
  // was (rig.reshape). `seen`, if given, is the size it is shown at in CSS pixels
  // ({ width, height }), which the weight of a sleeve's lines follows.
  function setSize(width, height, seenAt = null) {
    if (gone) return;
    const w = Math.max(1, Math.round(width));
    const h = Math.max(1, Math.round(height));
    const reshaped = w * size.height !== size.width * h;
    size.width = w;
    size.height = h;
    target.setSize(w, h);
    chain.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (reshaped) rig.reshape();
    if (seenAt) {
      shown = seenAt;
      mesh.setValues(meshValues(values, shown));
    }
  }

  // Lets go of the view: any compiling of its look is given up, so that other looks on the
  // renderer go on being made ready, and what it was made of is let go once that has
  // settled. Resolves when it has been.
  function dispose() {
    if (gone) return Promise.resolve();
    gone = true;
    return chain.dispose().then(() => {
      scene.remove(group);
      ridged?.dispose();
      ridged = null;
      mesh.dispose();
      backdrop.dispose();
      target.dispose();
    });
  }

  return { values, shared, light, target, prepare, isReady, frame, layOver, draw, setSize, dispose };
}
