// Works round two faults in WebKit's WebGPU, seen in Safari 27.2, which everything else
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

// The first version of WebKit that does not lose the device.
const MENDED = 28;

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

// Lays `canvas` out afresh, so that it is given a layer that shows what its context draws.
// Its context has to have been made. Nothing is painted between the two steps.
export function layAgain(canvas) {
  const { display } = canvas.style;
  canvas.style.display = 'none';
  // Reading a size makes the page lay itself out, without the canvas.
  void canvas.offsetWidth;
  canvas.style.display = display;
}
