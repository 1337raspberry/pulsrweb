// The three.js stage: renderer, scene, camera and orbit controls on the ridge canvas.
// WebGPU where the browser has it, WebGL 2 otherwise. Where the camera stands is its rig's
// (rig.js), and the filter chain and compiling ahead are its view's (chain.js); the stage's
// own functions for those pass through to them.

import { Color, HalfFloatType, NearestFilter, PerspectiveCamera, RTTNode, RenderPipeline, RenderTarget, Scene, UnsignedByteType, Vector2, WebGPURenderer } from 'three/webgpu';
import { texture, uniform } from 'three/tsl';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { canvasSize, fitTo } from './view-math.js';
import { COVER_FOV, createRig } from './rig.js';
import { createChains, drawnAfresh, unstored } from './chain.js';
import { freshShaders, isWebKit, keepMemory, layAgain, losesMemoryless } from './webkit.js';

// A picture drawn into a texture (`rtt`) is drawn with a material of its own, handed the
// context of the material that first read it. That context carries the reader's own vertex
// stage (`position`, `clipSpace` and the functions that set them up), which the picture's
// material sets up again for itself before anything reads them, so they change nothing in
// its shader. They do cost: each time the picture's material is built, its context is
// walked node by node, a shared node once for every way it is reached, and the vertex stage
// of a reader such as the sea is a graph walked a hundred thousand times over. They are
// left out of the picture's context.
//
// This works round how three itself hands the context on: the shared context a picture's
// material is given carries the reader's vertex stage. It reaches into fields three keeps
// to itself (`_quadMesh` and its material's `contextNode`), as they are in three 0.188, so
// it is worth checking again on an upgrade. Should those fields be renamed it does nothing,
// rather than throw, and the cost comes back.
const READER_ONLY = ['setupNormal', 'setupPositionView', 'setupModelViewProjection', 'position', 'clipSpace'];
const rttSetup = RTTNode.prototype.setup;
RTTNode.prototype.setup = function setup(builder) {
  const result = rttSetup.call(this, builder);
  const shared = this._quadMesh?.material?.contextNode?.value;
  if (shared) for (const key of READER_ONLY) delete shared[key];
  return result;
};

// Starts the renderer on `canvas`; rejects if neither backend starts. `onLost(info)` is
// called if the graphics device or context is lost later, after which nothing draws.
export async function createStage(canvas, { forceWebGL = false, onLost } = {}) {
  const renderer = new WebGPURenderer({ canvas, antialias: true, forceWebGL });
  try {
    await renderer.init();
  } catch (error) {
    // Releasing a renderer that never started can itself fail; the first error is the one to report.
    try {
      Promise.resolve(renderer.dispose()).catch(() => {});
    } catch {}
    throw error;
  }
  const backend = renderer.backend.isWebGPUBackend ? 'webgpu' : 'webgl2';
  if (backend === 'webgpu' && losesMemoryless(navigator.userAgent)) {
    keepMemory(renderer.backend.device, GPUTextureUsage.TRANSIENT_ATTACHMENT ?? 0);
  }
  if (backend === 'webgpu' && isWebKit(navigator.userAgent)) {
    freshShaders(renderer.backend.device);
    // Asking for the context makes it.
    renderer.getContext();
    layAgain(canvas);
  }
  // The picture is drawn multisampled into a target of three's own and resolved as the pass
  // ends; nothing reads its samples or its depth afterwards.
  const frameBufferTarget = renderer._getFrameBufferTarget.bind(renderer);
  renderer._getFrameBufferTarget = () => drawnAfresh(unstored(frameBufferTarget(), true));
  // Both backends report a lost device or context through this hook.
  const reportLoss = renderer.onDeviceLost;
  renderer.onDeviceLost = (info) => {
    reportLoss.call(renderer, info);
    if (onLost) onLost(info);
  };

  const scene = new Scene();
  scene.background = new Color();
  const camera = new PerspectiveCamera(COVER_FOV, 1, 1, 1000);

  // Canvas size in device pixels, and the pixel ratio behind it, for shaders.
  const resolution = uniform(new Vector2(1, 1));
  const pixelRatio = uniform(1);
  // How much narrower and taller than it was drawn a shape that fills the picture is made,
  // for shaders: 1 and 1 unless the picture is taller than it was drawn for.
  const fit = uniform(new Vector2(1, 1));

  // The share of the screen's own resolution the picture is drawn at, each way.
  let scale = 1;
  // A size the picture is drawn at whatever the page's size, as { width, height } in
  // pixels, or null to follow the page.
  let fixed = null;
  // Set by a resize, which wipes the canvas, until takeResized() reads it.
  let resized = false;
  // Whether the page has given the canvas another size that it has not taken yet.
  let sizeDue = false;
  // Whether the picture was taller than it is wide at its last size, or null before it had one.
  let stood = null;

  // The page's own size, which is framed as a fixed size of that shape is, or null before it has one.
  const pageSize = () => (canvas.clientHeight ? { width: canvas.clientWidth || 1, height: canvas.clientHeight } : null);

  // Dragging moves the camera; the rig sets the controls up and hands the camera to them
  // between its own moves.
  const controls = new OrbitControls(camera, canvas);
  const rig = createRig(camera, {
    controls,
    shape: () => ({ width: canvas.clientWidth || 1, height: canvas.clientHeight || 1, fixed, page: pageSize(), tall: fit.value.y }),
  });

  // The backing store follows the CSS size, or the fixed size where one is set, which is
  // drawn whole and never scaled down; the stylesheet owns the CSS size either way.
  function sizeAt(share) {
    if (!fixed) return canvasSize(canvas.clientWidth, canvas.clientHeight, window.devicePixelRatio, share);
    return { width: fixed.width, height: fixed.height, ratio: fixed.width / Math.max(canvas.clientWidth, 1) };
  }

  function resize() {
    const size = sizeAt(scale);
    renderer.setPixelRatio(1);
    renderer.setSize(size.width, size.height, false);
    camera.aspect = size.width / size.height;
    camera.updateProjectionMatrix();
    resolution.value.set(size.width, size.height);
    pixelRatio.value = size.ratio;
    const { wide, tall } = fitTo(fixed ?? pageSize());
    const refitted = tall !== fit.value.y;
    fit.value.set(wide, tall);
    // A page turned on its side, or back, is brought to the front view for its new shape.
    const stands = size.height > size.width;
    const turned = stood !== null && stands !== stood;
    stood = stands;
    if (turned) rig.refit();
    else if (!rig.turn() && refitted) rig.follow();
    resized = true;
  }

  // Takes the page's new size, if it has one. Called as a frame starts, before anything is drawn:
  // the page tells of a new size only once its frame is drawn, and a canvas wiped then is shown
  // empty. Until the next frame the picture is stretched to fit instead.
  function takeSize() {
    if (!sizeDue) return;
    sizeDue = false;
    resize();
  }

  // Whether the canvas has been resized, and so wiped, since this was last asked.
  function takeResized() {
    const was = resized;
    resized = false;
    return was;
  }

  // Draws at `share` of the full resolution from now on; the page stretches it to fit.
  function setScale(share) {
    if (share === scale) return;
    scale = share;
    resize();
  }

  // Draws at exactly `size` ({ width, height }), or with null back to the page's size, and
  // brings the camera to the front view for the new shape.
  function setFixedSize(size) {
    fixed = size ? { width: size.width, height: size.height } : null;
    resize();
    rig.refit();
  }

  new ResizeObserver(() => { sizeDue = true; }).observe(canvas);
  // A pixel-ratio query matches only one ratio, so it is renewed after each change.
  function watchRatio() {
    const query = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
    query.addEventListener(
      'change',
      () => {
        sizeDue = true;
        watchRatio();
      },
      { once: true },
    );
  }
  watchRatio();
  resize();

  function setBackground(hex) {
    scene.background.set(hex);
  }

  // The scene's filter chain and the compiling of looks ahead are the chain's (chain.js),
  // which takes over compiling for the renderer; the stage's own picture is its one view.
  const chains = createChains({ renderer, backend });
  const view = chains.forView({ scene, camera, controls, lead: rig.lead, resolution, pixelRatio });

  // Runs `make` with the canvas's size as it is at full resolution, for a look made while
  // the picture is drawn smaller: it is put on at full resolution.
  function atFullSize(make) {
    const kept = [resolution.value.clone(), pixelRatio.value];
    const size = sizeAt(1);
    resolution.value.set(size.width, size.height);
    pixelRatio.value = size.ratio;
    try {
      return make();
    } finally {
      resolution.value.copy(kept[0]);
      pixelRatio.value = kept[1];
    }
  }

  // A frame held as it was drawn, for a page that must go on painting it while frozen: the
  // look drawn once into a target of its own, and a pipeline that puts that on the canvas.
  let held = null;

  // Draws the look once more, into the held copy, and shows it. With filters, the chain's
  // last step already gives the finished colours, which are kept as they are; without, the
  // scene is kept as drawn and finished on the way out, as a draw to the canvas would be.
  function hold(now, placed) {
    letGo();
    const size = renderer.getDrawingBufferSize(new Vector2());
    const finished = view.filtered();
    const target = new RenderTarget(size.x, size.y, {
      type: finished ? UnsignedByteType : HalfFloatType,
      samples: finished ? 0 : renderer.samples,
      depthBuffer: !finished,
      minFilter: NearestFilter,
      magFilter: NearestFilter,
      generateMipmaps: false,
    });
    unstored(target, true);
    render(now, placed, target);
    const show = new RenderPipeline(renderer, texture(target.texture));
    show.outputColorTransform = !finished;
    held = { target, show };
    showHeld();
  }

  // Puts the held copy on the canvas again, unchanged.
  function showHeld() {
    held?.show.render();
  }

  function letGo() {
    if (!held) return;
    held.show.dispose();
    held.target.dispose();
    held = null;
  }

  const isHeld = () => held !== null;

  // Moves the lens and the camera on to `now` (ms), then draws. `placed`, if given, is
  // called once the camera is where this frame sees from, before anything is drawn. `into`,
  // if given, is the target drawn into in place of the canvas.
  function render(now = performance.now(), placed = null, into = null) {
    rig.place(now);
    if (placed) placed(camera);
    // What a rehearsal drew may have taken the place of this frame's own pictures of the
    // surroundings, which are drawn again for the frame's picture.
    view.draw(into, placed && (() => placed(camera)));
    rig.release();
  }

  rig.showCover();

  return {
    renderer, scene, camera, controls, backend, resolution, pixelRatio, fit, chains,
    resize, takeSize, takeResized, setScale, setFixedSize, setBackground, atFullSize, render, hold, showHeld, letGo, isHeld,
    setFilters: view.setFilters, makeFilters: view.makeFilters, putFilters: view.putFilters, dropFilters: view.dropFilters, prepare: view.prepare, stopPreparing: view.stopPreparing, frameFilters: view.frameFilters,
    setFov: rig.setFov, setDrift: rig.setDrift, isDrifting: rig.isDrifting, setLayout: rig.setLayout, setLead: rig.setLead, setKnock: rig.setKnock, timesBack: rig.timesBack,
    getView: rig.getView, setView: rig.setView, roam: rig.roam, resetView: rig.resetView, showCover: rig.showCover, goLive: rig.goLive,
  };
}
