// Works round three faults in WebKit's WebGPU, seen in Safari 27.2, which everything else
// built on the same WebKit shares: web views, and every browser on an iPhone.
//
// It loses the graphics device over memoryless textures: ones with no memory behind them,
// only a tile's own while a pass is drawn (`TRANSIENT_ATTACHMENT`), as the samples of a
// multisampled picture are where they are not kept (`unstored` in chain.js). When commands
// are submitted while a pass is recorded but not yet submitted, as happens whenever a
// picture is drawn into a texture part way through a scene, WebKit fills that pass's
// textures with zeros. One with no memory cannot be filled: the GPU refuses the commands
// and WebKit ends the process that draws, saying only "Unknown reason". WebKit's own source
// passes over such textures from 28 on.
//
// And it never shows a canvas that was already on the page, empty, when its WebGPU context
// was made: the frames are drawn and nothing appears, unless the page's styles happen to
// change in the same frame.
//
// And it changes a shader each time it makes a pipeline from it: every index into an array
// is wrapped in its bounds check once more, inside the checks already there. Making pipelines
// from it gets slower and slower, and the 255th is refused, as the brackets are nested too
// deep for the GPU's own compiler. What it was for is then not drawn. Every pass that fills
// the picture shares one small vertex shader with an array in it, so some fifty changes of
// look were enough.

// The first version of WebKit that does not lose the device.
const MENDED = 28;
// How many pipelines are made from one copy of a shader before it is given a new one.
const PIPELINES_EACH = 16;

// Whether the browser that says `userAgent` of itself is built on WebKit. Chromium says
// AppleWebKit of itself too.
export function isWebKit(userAgent) {
  return /AppleWebKit\//.test(userAgent) && !/Chrome\//.test(userAgent);
}

// Whether that browser loses the device over memoryless textures. A WebKit that gives no
// version (a web view, or another browser on an iPhone) is taken to, because a wrong guess
// costs only memory.
export function losesMemoryless(userAgent) {
  if (!isWebKit(userAgent)) return false;
  const version = /Version\/(\d+)/.exec(userAgent);
  return !version || Number(version[1]) < MENDED;
}

// Has `device` give memory to every texture asked for without. `transient` is the usage bit
// that asks for none. Passes still throw such a texture's samples away as they end.
export function keepMemory(device, transient) {
  const createTexture = device.createTexture.bind(device);
  device.createTexture = (descriptor) => (
    createTexture(descriptor.usage & transient ? { ...descriptor, usage: descriptor.usage & ~transient } : descriptor)
  );
}

// Has `device` make its pipelines from fresh copies of their shaders, a new one every
// `PIPELINES_EACH` pipelines. Whoever made a shader goes on using the one it was given.
export function freshShaders(device) {
  const copies = new WeakMap();
  const createShaderModule = device.createShaderModule.bind(device);
  device.createShaderModule = (descriptor) => {
    const shader = createShaderModule(descriptor);
    // Kept as it is now, because three describes every shader in the one object.
    copies.set(shader, { descriptor: { ...descriptor }, copy: shader, used: 0 });
    return shader;
  };
  const freshStage = (stage) => {
    const known = stage && copies.get(stage.module);
    if (!known) return stage;
    if (known.used === PIPELINES_EACH) {
      known.copy = createShaderModule(known.descriptor);
      known.used = 0;
    }
    known.used += 1;
    return { ...stage, module: known.copy };
  };
  for (const name of ['createRenderPipeline', 'createRenderPipelineAsync', 'createComputePipeline', 'createComputePipelineAsync']) {
    const create = device[name].bind(device);
    device[name] = (descriptor) => {
      const fresh = { ...descriptor };
      for (const stage of ['vertex', 'fragment', 'compute']) {
        if (descriptor[stage]) fresh[stage] = freshStage(descriptor[stage]);
      }
      return create(fresh);
    };
  }
}

// Lays `canvas` out afresh, so that it is given a layer that shows what its context draws.
// Its context has to have been made. Nothing is painted between the two steps.
export function layAgain(canvas) {
  const { display } = canvas.style;
  canvas.style.display = 'none';
  // Reading a size makes the page lay itself out, without the canvas.
  void canvas.offsetWidth;
  canvas.style.display = display;
}
