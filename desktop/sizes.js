// The sizes the picture can be sent out at, in pixels, in the order the desk lists them:
// the common video sizes, and a tall one for phone screens and portrait displays. The sizes
// of the displays connected are offered after them.

export const OUTPUT_SIZES = [
  [1280, 720],
  [1920, 1080],
  [2560, 1440],
  [3840, 2160],
  [1080, 1920],
].map(([width, height]) => ({ name: `${width}x${height}`, width, height }));

export const DEFAULT_SIZE = OUTPUT_SIZES[1];

// The least and the most, in pixels, either side of a size that is not listed may be.
const LEAST_SIDE = 200;
const MOST_SIDE = 8192;
const sane = (side) => side >= LEAST_SIDE && side <= MOST_SIDE;

// The size with this name, such as "1920x1080", or the default for anything that is not one.
// A size need not be listed: one taken from a display is kept after the display has gone.
export function sizeOf(text) {
  const listed = OUTPUT_SIZES.find((size) => size.name === text);
  if (listed) return listed;
  const [, width, height] = (typeof text === 'string' && /^([1-9]\d*)x([1-9]\d*)$/.exec(text)) || [];
  return sane(Number(width)) && sane(Number(height)) ? { name: text, width: Number(width), height: Number(height) } : DEFAULT_SIZE;
}

// The sizes of `displays` (Electron's), in pixels, each with the name of the display or
// displays of that size as its `label`. Electron gives a display's size divided by its scale
// and rounded, so the pixels are the nearest even number to what that multiplies back to.
export function displaySizes(displays) {
  const sizes = new Map();
  for (const { bounds, scaleFactor = 1, label } of displays) {
    const [width, height] = [bounds.width, bounds.height].map((side) => 2 * Math.round((side * scaleFactor) / 2));
    if (!sane(width) || !sane(height)) continue;
    const name = `${width}x${height}`;
    const shown = label || 'display';
    const same = sizes.get(name);
    sizes.set(name, { name, width, height, label: same ? `${same.label}, ${shown}` : shown });
  }
  return [...sizes.values()];
}
