import { describe, expect, test } from 'vitest';
import { Group, PerspectiveCamera, Scene, Vector2 } from 'three/webgpu';
import { createChains, pictureTarget } from '../src/scene/chain.js';
import { feedback, forget, gather } from '../src/looks/lib/filter-feedback.js';

// A renderer that draws nothing, keeping only what the chains ask of it: where it is
// pointed, and where it was pointed whenever something was compiled.
function quietRenderer() {
  const renderer = {
    pointed: null,
    compiledInto: [],
    backend: { createRenderPipeline() {}, destroyPipeline() {} },
    getRenderTarget: () => renderer.pointed,
    setRenderTarget: (target) => {
      renderer.pointed = target;
    },
    compileAsync: async () => {
      renderer.compiledInto.push(renderer.pointed);
    },
    render() {},
    getDrawingBufferSize: (out) => out.set(100, 100),
  };
  return renderer;
}

function viewOn(chains, options = {}) {
  return chains.forView({
    scene: new Scene(), camera: new PerspectiveCamera(), resolution: { value: new Vector2() }, pixelRatio: { value: 1 }, ...options,
  });
}

// Lets every promise that can settle do so.
const settle = () => new Promise((done) => setTimeout(done, 0));

// What has become of `promise` so far: 'waiting', 'done' or 'failed'.
function watch(promise) {
  const seen = { state: 'waiting' };
  promise.then(() => { seen.state = 'done'; }, () => { seen.state = 'failed'; });
  return seen;
}

// Draws `view` until `seen` is no longer waiting, or gives up.
async function drawUntil(view, seen, most = 20) {
  for (let i = 0; i < most && seen.state === 'waiting'; i++) {
    view.draw(null);
    await settle();
  }
}

describe('a view let go while a look is made ready for it', () => {
  test('fails the look it was making ready, and the next view’s look is made ready', async () => {
    const chains = createChains({ renderer: quietRenderer(), backend: 'webgpu' });
    const leaving = viewOn(chains);
    const staying = viewOn(chains);
    const left = watch(leaving.prepare([new Group()], null));
    const next = watch(staying.prepare([new Group()], null));
    await settle();
    // The first is waiting to be drawn, which it never will be; the second waits its turn.
    expect(left.state).toBe('waiting');
    expect(next.state).toBe('waiting');
    await leaving.dispose();
    await settle();
    expect(left.state).toBe('failed');
    await drawUntil(staying, next);
    expect(next.state).toBe('done');
  });

  test('fails a look still waiting its turn at once, and the one under way goes on', async () => {
    const chains = createChains({ renderer: quietRenderer(), backend: 'webgpu' });
    const first = viewOn(chains);
    const leaving = viewOn(chains);
    const later = viewOn(chains);
    const under = watch(first.prepare([new Group()], null));
    const queued = watch(leaving.prepare([new Group()], null));
    await settle();
    await leaving.dispose();
    await settle();
    expect(queued.state).toBe('failed');
    expect(under.state).toBe('waiting');
    await drawUntil(first, under);
    expect(under.state).toBe('done');
    const after = watch(later.prepare([new Group()], null));
    await drawUntil(later, after);
    expect(after.state).toBe('done');
  });

  test('fails anything asked of it once it has gone', async () => {
    const chains = createChains({ renderer: quietRenderer(), backend: 'webgpu' });
    const view = viewOn(chains);
    await view.dispose();
    await expect(view.prepare([new Group()], null)).rejects.toThrow();
  });
});

describe('a view that stops making its looks ready', () => {
  test('fails the one under way and those waiting, then makes ready a look asked for after', async () => {
    const chains = createChains({ renderer: quietRenderer(), backend: 'webgpu' });
    const stopping = viewOn(chains);
    const other = viewOn(chains);
    const under = watch(stopping.prepare([new Group()], null));
    const queued = watch(stopping.prepare([new Group()], null));
    const theirs = watch(other.prepare([new Group()], null));
    await settle();
    stopping.stopPreparing();
    await settle();
    expect(under.state).toBe('failed');
    expect(queued.state).toBe('failed');
    // Another view's look goes on being made ready, never having drawn this one.
    await drawUntil(other, theirs);
    expect(theirs.state).toBe('done');
    const later = watch(stopping.prepare([new Group()], null));
    await drawUntil(stopping, later);
    expect(later.state).toBe('done');
  });
});

describe('where a view is compiled for', () => {
  test('a view made for a target is compiled for it before it is first drawn', async () => {
    const renderer = quietRenderer();
    const chains = createChains({ renderer, backend: 'webgpu' });
    const target = { isRenderTarget: true };
    const view = viewOn(chains, { into: target });
    view.prepare([new Group()], null);
    await settle();
    expect(renderer.compiledInto).toEqual([target]);
  });

  test('a view drawn once into another target is still compiled for its own', async () => {
    const renderer = quietRenderer();
    const chains = createChains({ renderer, backend: 'webgpu' });
    const own = { isRenderTarget: true };
    const view = viewOn(chains, { into: own });
    view.draw({ isRenderTarget: true });
    view.prepare([new Group()], null);
    await settle();
    expect(renderer.compiledInto).toEqual([own]);
  });

  test('a view drawn into a target leaves its picture in linear colour, and one on the canvas converts it', () => {
    const chains = createChains({ renderer: quietRenderer(), backend: 'webgpu' });
    const passing = [{ build: ({ colour }) => colour }];
    const onCanvas = viewOn(chains).makeFilters(passing, {});
    const inTarget = viewOn(chains, { into: { isRenderTarget: true } }).makeFilters(passing, {});
    expect(onCanvas.pipeline.outputColorTransform).toBe(true);
    expect(inTarget.pipeline.outputColorTransform).toBe(false);
  });

  test('a view says whether a chain of filters is on', () => {
    const chains = createChains({ renderer: quietRenderer(), backend: 'webgpu' });
    const view = viewOn(chains);
    expect(view.filtered()).toBe(false);
    view.setFilters([{ build: ({ colour }) => colour }], {});
    expect(view.filtered()).toBe(true);
    view.setFilters([{}], {});
    expect(view.filtered()).toBe(false);
  });
});

describe('a picture drawn for a view', () => {
  const renderer = { depth: true, stencil: false, samples: 4 };

  test('is drawn as the canvas is, its samples and depth not kept once resolved', () => {
    const target = pictureTarget(renderer, 320, 180);
    expect([target.width, target.height, target.samples]).toEqual([320, 180, 4]);
    expect(target.depthBuffer).toBe(true);
    expect(target.storeMultisampledColorBuffer).toBe(false);
    expect(target.storeMultisampledDepthBuffer).toBe(false);
  });

  test('a stand-in that is only read has no samples and no depth', () => {
    const target = pictureTarget(renderer, 320, 180, { drawn: false });
    expect(target.samples).toBe(0);
    expect(target.depthBuffer).toBe(false);
  });
});

describe('the memories of filters', () => {
  const still = ({ previous, uv }) => previous.sample(uv);

  test('a chain gathers the memories made as it is built, and no others', () => {
    const outside = feedback(still);
    let inside = null;
    const gathered = gather(() => {
      inside = feedback(still);
    });
    expect(gathered).toEqual([inside]);
    expect(gathered).not.toContain(outside);
  });

  test('a chain told to forget leaves the memories of other chains alone', () => {
    const mine = gather(() => feedback(still));
    const theirs = gather(() => feedback(still));
    forget(mine);
    expect(mine[0].forgotten).toBe(true);
    expect(theirs[0].forgotten).toBe(false);
  });
});
