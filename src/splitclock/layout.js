// The splitclock's arithmetic that is not the director's: where a pane and the clock fall
// on the canvas in whole pixels, when the clock ticks, and whether a strong beat came
// between two ticks. Plain numbers, so that it can be tested without a renderer.

import { CLOCK_HEIGHT, clockShapes } from './clock.js';

// A beat counts as strong from this pulse (shared.signals.beat jumps to 0.6..1 on a kick),
// and a drop (shared.signals.drop, 1 as the bass comes back) from this.
const STRONG_BEAT = 0.85;
const DROP_FROM = 0.5;

// The pane `rect` (shares of the screen from the top left, as the director gives them) in
// whole pixels on a canvas `width` by `height` pixels: each edge rounded on its own, so that
// two panes either side of a gap keep the gap whole, and at least a pixel each way.
export function pixelRect(rect, width, height) {
  const left = Math.round(rect.x * width);
  const right = Math.round((rect.x + rect.width) * width);
  const top = Math.round(rect.y * height);
  const bottom = Math.round((rect.y + rect.height) * height);
  return { x: left, y: top, width: Math.max(1, right - left), height: Math.max(1, bottom - top) };
}

// The clock's box on a canvas `width` by `height` pixels, showing `text`: `digit`, the digit
// height in pixels (CLOCK_HEIGHT of the canvas's shorter side, which is its height but on a
// canvas taller than wide, where the clock would not fit across), and the box in whole
// pixels, its middle on the canvas's middle.
export function clockBox(width, height, text) {
  const digit = CLOCK_HEIGHT * Math.min(width, height);
  const size = clockShapes(text);
  const across = Math.max(1, Math.ceil(size.width * digit));
  const down = Math.max(1, Math.ceil(size.height * digit));
  return { digit, x: Math.round((width - across) / 2), y: Math.round((height - down) / 2), width: across, height: down };
}

// Follows the beats between the clock's ticks: hear() is told the signals each frame, and
// take() says whether a strong beat or a drop came since it was last asked.
export function createKick() {
  let struck = false;
  return {
    hear({ beat = 0, drop = 0 }) {
      if (beat >= STRONG_BEAT || drop >= DROP_FROM) struck = true;
    },
    take() {
      const was = struck;
      struck = false;
      return was;
    },
  };
}
