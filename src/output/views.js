// What the page draws, by where it is. The desktop app's output page is drawn hidden and
// sends each frame it paints to other software, and it paints only what it draws.

// What a frozen frame draws:
// - 'capture': the look, once, into a held copy that is then shown. The output page does
//   this on its first frozen frame, and again after a resize;
// - 'show': the held copy alone. The output page has to keep painting, or its picture
//   stops going out, and drawing the look again would move feedback filters and the camera
//   on, so it shows the same frame, pixel for pixel;
// - 'redraw': the look again, as it was held. The single window does this after a resize
//   wipes its canvas;
// - 'nothing': the single window's canvas keeps the held picture by itself.
export function frozenDraw({ output, held, resized }) {
  if (output) return held && !resized ? 'show' : 'capture';
  return resized ? 'redraw' : 'nothing';
}
