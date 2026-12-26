// The chain of filters a view's picture goes through, and the compiling of a look ahead of
// time, for every view drawn with one renderer. A view is a scene seen through a camera,
// drawn either to the canvas or into a render target of its own.

import { Group, HalfFloatType, LinearFilter, LinearSRGBColorSpace, RGBAFormat, RenderPipeline, RenderTarget, Vector2 } from 'three/webgpu';
import { pass, rtt, screenUV, vec4 } from 'three/tsl';
import { forget, gather } from '../looks/lib/filter-feedback.js';
import { handOn, handedBy, inScene } from '../looks/lib/filter-ground.js';

// The most a look is drawn ahead of time to have all it needs compiled.
const MOST_REHEARSALS = 4;
// What a look being made ready for a view is failed with when the view is let go, and when
// the view stops making looks ready.
const LET_GO = 'the view was let go before its look was ready';
const STOPPED = 'the view stopped making its look ready';

// What each renderer's chains are: the hooks they put on its backend are put on once.
const chainsOf = new WeakMap();
// The renderer's drawing buffer size, in pixels, read when a view of a size of its own is drawn.
const buffer = new Vector2();

// Marks a multisampled target's samples as not kept once its pass has resolved them, and
// its depth too where `depth` says nothing reads it later. Left unstored, a tiled GPU
// (Apple's, and most phones') keeps them in tile memory and never writes them out.
// Returns the target.
export function unstored(target, depth) {
  if (!target) return target;
  target.storeMultisampledColorBuffer = false;
  if (depth) target.storeMultisampledDepthBuffer = false;
  return target;
}

// The targets that are drawn afresh every frame, so that their textures can be thrown away
// at any moment between two and are made again as they are next drawn into.
const redrawn = new Set();
const met = new WeakSet();

// Counts `target` among them. Returns the target.
export function drawnAfresh(target) {
  if (target && !met.has(target)) {
    met.add(target);
    redrawn.add(new WeakRef(target));
  }
  return target;
}

// Has every one of them make its textures again.
export function remakeDrawn() {
  for (const ref of redrawn) {
    const target = ref.deref();
    if (target) target.dispose();
    else redrawn.delete(ref);
  }
}

// A render target for a view's picture, `width` by `height` pixels, drawn with `renderer`:
// in linear colour, as the canvas's picture is before it is converted for the screen, with
// the canvas's depth, stencil and antialiasing, and filtered for being stretched. Whatever
// lays it onto the canvas converts its colour once. Every such picture is made here alike,
// because a shader's pipeline is compiled for the format and samples of what it draws into:
// made alike, one compiled for one picture serves every other, and a view arriving in a
// panel compiles nothing. With `drawn` false the target is only read, never drawn into, as
// a stand-in for a picture: it has no depth and no samples, and its texture reads as the
// others' do, so that a shader reading it reads theirs too. Only the resolved picture is
// read afterwards, never its samples or its depth.
export function pictureTarget(renderer, width, height, { drawn = true } = {}) {
  const target = new RenderTarget(width, height, {
    type: HalfFloatType,
    format: RGBAFormat,
    colorSpace: LinearSRGBColorSpace,
    depthBuffer: drawn ? renderer.depth : false,
    stencilBuffer: drawn ? renderer.stencil : false,
    generateMipmaps: false,
    minFilter: LinearFilter,
    magFilter: LinearFilter,
    samples: drawn ? renderer.samples : 0,
  });
  return unstored(target, true);
}

// Takes over compiling for `renderer` (`backend` is 'webgpu' or 'webgl2') and gives back
// `forView`, which makes the filter chain and the compiling ahead of one view. Asked again
// for the same renderer, gives back what it gave the first time.
export function createChains({ renderer, backend }) {
  const known = chainsOf.get(renderer);
  if (known) return known;

  // Compiling a look's shaders holds the picture still for as long as it takes, unless the
  // compiling is asked for ahead of time and left to finish in the background. While a look
  // is being made ready that way, every pipeline its own draws ask for is asked for so,
  // and collected here. A draw whose pipeline is not ready yet is left out.
  let ahead = null;
  let rehearsing = false;
  // Draws of the look being made ready, to be done once with the next frame of the view it
  // is made for: `{ view, before, after }`, either side of that view's own picture.
  let rehearsal = null;
  // The look being made ready, settled either way, while there is one: the next waits for it.
  let preparing = null;
  const createPipeline = renderer.backend.createRenderPipeline.bind(renderer.backend);
  // WebGL 2 programs still being linked in the background, each with the promise of its end.
  const linking = new Map();
  renderer.backend.createRenderPipeline = (renderObject, promises) => {
    // `_precompilationState` is set while the renderer works through `compileAsync()`,
    // where a draw nested in another (a picture drawn into a texture) would otherwise
    // compile its pipeline at once.
    const early = ahead && (rehearsing || renderer._precompilationState) ? ahead : null;
    const asked = promises ?? early;
    const before = asked ? asked.length : 0;
    createPipeline(renderObject, asked);
    if (backend === 'webgl2' && asked && asked.length > before) {
      const { pipeline } = renderObject;
      const linked = asked[asked.length - 1];
      linking.set(pipeline, linked);
      linked.then(() => linking.delete(pipeline));
    }
  };
  // The WebGL 2 backend asks about a program every frame until it is linked, and would go
  // on asking for ever about one destroyed meanwhile: a material set up again before its
  // first program is ready has that program dropped for the next. Such a program is
  // destroyed once it has been linked.
  if (backend === 'webgl2') {
    const destroyPipeline = renderer.backend.destroyPipeline.bind(renderer.backend);
    renderer.backend.destroyPipeline = (pipeline) => {
      const linked = linking.get(pipeline);
      if (linked) linked.then(() => destroyPipeline(pipeline));
      else destroyPipeline(pipeline);
    };
  }

  function rehearse(draw) {
    rehearsing = true;
    try {
      draw();
    } finally {
      rehearsing = false;
    }
  }

  // Runs `start` (which gives a promise) now, or once the look being made ready before it
  // is done, so that only one look is made ready at a time on this renderer.
  function inTurn(start) {
    const run = preparing ? preparing.then(start) : start();
    const settled = run.then(() => {}, () => {});
    preparing = settled;
    settled.then(() => {
      if (preparing === settled) preparing = null;
    });
    return run;
  }

  // The filter chain and compiling ahead of one view: `scene` seen through `camera`.
  // `resolution` and `pixelRatio` are the uniforms its filters size things by. `controls`
  // are the orbit controls on its camera, or null, and `target` the point the camera turns
  // about (the controls' own, where there are any); `lead` is how far the camera is carried
  // after a shape that travels. Filters that follow the camera read these. `into` is where
  // the view is drawn: a render target, or null for the canvas. Its looks are compiled for
  // that, and its chains convert their colour for the screen only where it is the canvas:
  // a view drawn into a target leaves its picture in linear colour, to be converted once,
  // where the target's picture reaches the canvas.
  function forView({ scene, camera, controls = null, lead = null, resolution, pixelRatio, target: turnsAbout = controls ? controls.target : null, into = null }) {
    // The finished picture goes through a chain of filters in turn (filter entries, see
    // src/looks/filter), each reading the one before as a texture. With none that do
    // anything, the scene is drawn straight to where the view is drawn.
    // The scene is drawn into a pass while any chain that reads it exists.
    let scenePass = null;
    // The chain in use, if any, and those made but not yet put on.
    let chain = null;
    const waiting = new Set();
    // The last frame's tick, for a look's own doings to be tried with.
    let lastTick = null;
    // A size the view is drawn at, as { width, height } in pixels, or null to follow the canvas.
    let own = null;
    // Whether the view has been let go, and its looks being made ready: the one under way, if
    // any, and those waiting their turn, each with the means to fail it at once.
    let gone = false;
    let running = null;
    const queued = new Set();
    // How many times the view has been told to stop making looks ready: a look asked for
    // before the last time is failed.
    let stops = 0;

    const view = {};

    // The share of the canvas's resolution the view's pass and the pictures its filters hand
    // on are drawn at. A view of a size of its own is drawn into pictures of the canvas's
    // shape, at the larger of the two shares its size is of the canvas's: its camera has the
    // view's own shape, so the picture comes right once it is laid into that size, and no
    // way across is drawn with fewer pixels than it is shown with.
    function shareNow() {
      if (!own) return 1;
      renderer.getDrawingBufferSize(buffer);
      return Math.max(own.width / Math.max(buffer.x, 1), own.height / Math.max(buffer.y, 1));
    }

    function scaleTo(share, made) {
      if (scenePass && scenePass.getResolutionScale() !== share) scenePass.setResolutionScale(share);
      if (made) for (const part of made.handed) if (part.getResolutionScale() !== share) part.setResolutionScale(share);
    }

    // With no chain left to read it, the pass's own picture of the scene, as large as the
    // screen and antialiased, is given back.
    function tidyPass() {
      if (!scenePass || chain || waiting.size > 0) return;
      scenePass.dispose();
      scenePass = null;
    }

    // Makes the chain for `entries` without putting it on: null where none of them does
    // anything. `context` is what every filter is given beside the picture. The chain goes
    // to putFilters(), or to dropFilters() if it is never used.
    function makeFilters(entries, context) {
      const filters = entries.filter((entry) => entry.build);
      if (filters.length === 0) return null;
      if (!scenePass) {
        scenePass = pass(scene, camera);
        // The filters read the resolved picture, never its samples; the first may read the
        // samples' depth, which is kept.
        drawnAfresh(unstored(scenePass.renderTarget, false));
      }
      let colour = scenePass.getTextureNode('output');
      let output = colour;
      // What the filters made beside their output, each `{ frame?, dispose? }`, and the
      // textures made to hand one filter's result to the next.
      const built = [];
      const handed = [];
      let memories = [];
      try {
        memories = gather(() => filters.forEach((entry, i) => {
          // Each filter after the first reads the one before from a texture of its own, so a
          // filter that bends the picture is not lost under the next.
          if (i > 0) {
            // The same goes for the ground the one before hands on, which may be as much
            // work as its picture: left as a formula, the next filter would work it out
            // afresh at every point it asks about, several times a pixel.
            const ground = handedBy(output)?.(screenUV);
            if (ground && !ground.isUniformNode && !ground.isConstNode) {
              const drawn = rtt(vec4(ground, 1), null, null, { depthBuffer: false });
              handed.push(drawn);
              handOn(output, (at) => drawn.sample(at).rgb);
            }
            colour = rtt(output, null, null, { depthBuffer: false });
            handed.push(colour);
          }
          // A filter gives back its output node, or `{ output, frame?, dispose? }`.
          const made = entry.build({ ...context, ...inScene(entry, context, colour), pass: scenePass, colour, depth: scenePass.getTextureNode('depth'), uv: screenUV, resolution, pixelRatio, renderer, scene, camera: context.camera, sceneCamera: camera, sceneTarget: turnsAbout, sceneLead: lead });
          output = made.isNode ? made : made.output;
          if (!made.isNode) built.push(made);
        }));
      } catch (error) {
        for (const made of [...built, ...handed]) made.dispose?.();
        tidyPass();
        throw error;
      }
      const made = {
        built,
        handed,
        memories,
        pipeline: new RenderPipeline(renderer, output),
        dispose() {
          for (const part of [...built, ...handed]) part.dispose?.();
          made.pipeline.dispose();
        },
      };
      made.pipeline.outputColorTransform = into === null;
      waiting.add(made);
      return made;
    }

    // Puts on a chain that makeFilters() made, or none, in place of the one in use.
    function putFilters(made) {
      const old = chain;
      chain = made;
      if (made) waiting.delete(made);
      // A chain made ahead has been drawn over the look before it, which it is not to
      // remember. Other chains on the renderer, other views' among them, remember on.
      if (made) forget(made.memories);
      old?.dispose();
      tidyPass();
    }

    // Lets go of a chain that was made and never put on.
    function dropFilters(made) {
      if (!made) return;
      waiting.delete(made);
      made.dispose();
      tidyPass();
    }

    // The new chain is made before the old one is let go, so a filter that fails to build
    // leaves the picture as it was.
    function setFilters(entries, context) {
      putFilters(makeFilters(entries, context));
    }

    // `tick` is the frame's `{ seconds, dt, ... }`, for filters that keep time of their own.
    function frameFilters(tick) {
      lastTick = tick;
      if (chain) for (const made of chain.built) made.frame?.(tick);
    }

    // Makes a look ready to be put on this view without a pause: `groups` hold what it adds
    // to the scene, `made` is its chain of filters, from makeFilters(), or null, and
    // `frame(tick)`, if given, is what else of the look is told once a frame. Resolves when
    // everything the look needs has been compiled, with the picture carrying on meanwhile.
    // Its rehearsals are drawn with the view's own frames, so it goes on only while the view
    // is drawn. One look at a time on a renderer: one asked for while another is being made
    // ready is started when that one is done. `groups` are not to be in the view's scene
    // already: they are added to it and taken out again for each rehearsal. A view let go
    // meanwhile fails the look it was making ready.
    function prepare(groups, made, frame = null) {
      if (gone) return Promise.reject(new Error(LET_GO));
      const asked = stops;
      let drop = null;
      const dropped = new Promise((_, fail) => {
        drop = fail;
      });
      queued.add(drop);
      const run = inTurn(() => {
        queued.delete(drop);
        if (gone) return Promise.reject(new Error(LET_GO));
        if (asked !== stops) return Promise.reject(new Error(STOPPED));
        const now = prepareNow(groups, made, frame, asked);
        running = now;
        const over = () => {
          if (running === now) running = null;
        };
        now.then(over, over);
        return now;
      });
      return Promise.race([run, dropped]);
    }

    async function prepareNow(groups, made, frame, since) {
      const group = new Group();
      group.add(...groups);
      const asked = [];
      ahead = asked;
      const compiled = async () => {
        while (asked.length > 0) await Promise.all(asked.splice(0));
      };
      // The look is drawn the way it will be, which builds every shader it uses and asks for
      // their pipelines. Its chain is drawn over the scene as it is now, just before the
      // frame's own picture, which then covers it.
      const chained = () => {
        scaleTo(shareNow(), made);
        made.pipeline.render();
      };
      // Its scene is drawn with its own things in place of those that are on, and with
      // whatever it does for itself each frame done once: into the pass after the frame's
      // picture has been taken from it, or, where the look has no chain, to where the view
      // is drawn before the frame's picture covers it.
      const scened = () => {
        const shown = scene.children.filter((child) => child.visible);
        for (const child of shown) child.visible = false;
        scene.add(...groups);
        try {
          if (lastTick) {
            frame?.(lastTick);
            if (made) for (const part of made.built) part.frame?.(lastTick);
          }
          renderer.setRenderTarget(made ? scenePass.renderTarget : into);
          renderer.render(scene, camera);
        } finally {
          renderer.setRenderTarget(null);
          scene.remove(...groups);
          for (const child of shown) child.visible = true;
        }
      };
      const drawn = (before, after) => new Promise((done, failed) => {
        if (gone) failed(new Error(LET_GO));
        else if (since !== stops) failed(new Error(STOPPED));
        else rehearsal = { view, before, after, done, failed };
      });
      try {
        // The chain first, which also sets the pass up for the scene to be compiled into.
        if (made) await drawn(chained, null);
        // The scene's own things are compiled a piece at a time, as they will be drawn:
        // into the pass where there is a chain, else as the view's own picture takes them.
        const compiledInto = made ? scenePass.renderTarget : into;
        if (compiledInto) renderer.setRenderTarget(compiledInto);
        const pieces = renderer.compileAsync(group, camera, scene);
        renderer.setRenderTarget(null);
        await pieces;
        await compiled();
        // A draw left out for want of its pipeline hides what the draws after it need. The
        // look is drawn again, with what it has now, until a draw asks for nothing more.
        for (let i = 0; i < MOST_REHEARSALS; i++) {
          await (made ? drawn(chained, scened) : drawn(scened, null));
          if (asked.length === 0) break;
          await compiled();
        }
      } finally {
        if (ahead === asked) ahead = null;
        rehearsal = null;
      }
    }

    // Draws the view's scene, through its chain where it has one, together with any
    // rehearsal of a look being made ready for it. It is drawn where the view is drawn
    // unless `target` names another render target, as for a copy of a frame to be kept: the
    // colour is converted as it is where the view is drawn, whatever the target. `again`, if
    // given, is called after a rehearsal has drawn, to draw again whatever of the frame's own
    // the rehearsal may have drawn in place of (the pictures of the surroundings), before
    // the frame's picture is drawn.
    function draw(target = into, again = null) {
      // Compiling ahead may leave the renderer pointed at a texture between its steps.
      if (renderer.getRenderTarget() !== target) renderer.setRenderTarget(target);
      scaleTo(shareNow(), chain);
      const tried = rehearsal?.view === view ? rehearsal : null;
      if (tried) rehearsal = null;
      let failure = null;
      try {
        if (tried?.before) rehearse(tried.before);
      } catch (error) {
        failure = error;
      }
      if (tried?.before) {
        if (again) again();
        // A rehearsed scene is drawn and the renderer pointed back at where the view is drawn.
        if (renderer.getRenderTarget() !== target) renderer.setRenderTarget(target);
      }
      if (chain) {
        chain.pipeline.render();
      } else {
        renderer.render(scene, camera);
      }
      try {
        if (tried?.after && !failure) rehearse(tried.after);
      } catch (error) {
        failure = error;
      }
      if (failure) tried.failed(failure);
      else tried?.done();
      if (target !== null) renderer.setRenderTarget(null);
    }

    // Draws the view at `width` by `height` pixels whatever the canvas's size, which its
    // filters' `resolution` follows; with no size, the pass follows the canvas again and
    // `resolution` is left for the canvas's owner to set.
    function setSize(width, height) {
      own = width && height ? { width, height } : null;
      if (own) resolution.value.set(width, height);
    }

    // Whether a chain of filters is on, whose last step gives the picture's finished colours.
    const filtered = () => chain !== null;

    // Fails the look the view is making ready, and any waiting their turn, at once, so that
    // looks for other views go on being made ready while this one is not drawn. The view
    // and what is on it stay as they are.
    function stopPreparing() {
      stops += 1;
      for (const drop of queued) drop(new Error(STOPPED));
      queued.clear();
      if (rehearsal?.view === view) {
        const { failed } = rehearsal;
        rehearsal = null;
        failed(new Error(STOPPED));
      }
    }

    // Lets the view go: the look it is making ready is failed, along with any waiting their
    // turn, so that looks for other views go on being made ready, and it is no longer drawn
    // or compiled for anywhere. Its chains and pass are let go once whatever it was compiling
    // has settled. Resolves when they have been.
    function dispose() {
      gone = true;
      for (const drop of queued) drop(new Error(LET_GO));
      queued.clear();
      if (rehearsal?.view === view) {
        const { failed } = rehearsal;
        rehearsal = null;
        failed(new Error(LET_GO));
      }
      const tidy = () => {
        const old = chain;
        chain = null;
        old?.dispose();
        for (const made of waiting) made.dispose();
        waiting.clear();
        tidyPass();
      };
      return (running ?? Promise.resolve()).then(tidy, tidy);
    }

    Object.assign(view, { makeFilters, putFilters, dropFilters, setFilters, frameFilters, prepare, stopPreparing, draw, setSize, filtered, dispose });
    return view;
  }

  const chains = { forView };
  chainsOf.set(renderer, chains);
  return chains;
}
