// A small cube that rolls over the faces of a bigger one nobody sees yet, a step to the beat, and lays a
// tile wherever it lands: a little relief of what was heard just then, which goes on moving with its own
// stretch of the spectrum. When the path is done the cube leaps, grows, and comes down as the big
// one inside the form it has made, whose seams melt until it is one solid thing. A drop brings it
// down at once. It is the `indigo` preset's own shape and fills the picture, so no line, tint or
// backdrop shows.
import { Group } from 'three/webgpu';
import { vec3 } from 'three/tsl';
import { createBoxes } from '../lib/indigo-boxes.js';
import { createGlass } from '../lib/indigo-glass.js';
import { createPaint } from '../lib/indigo-paint.js';
import { createShow } from '../lib/indigo-show.js';

// The height setting's value at which tiles stand as tall as they were made to: the preset's own.
const STRONG_AT = 0.6;
// The share of its own distance that the camera is knocked back by on a drop.
const KNOCK = 0.05;

// What a run keeps while its look is built again, as it is for a change between a dark and a light
// palette. It is kept by the signals it moves to, which each picture on the page has its own of, so
// that two panes of a splitclock lay two paths.
const shows = new WeakMap();
export function keptFor(signals) {
  if (!shows.has(signals)) shows.set(signals, createShow({ random: Math.random }));
  return shows.get(signals);
}

export default {
  name: 'indigo',
  // The ridge and its line are not drawn: the tiles are the live row.
  ridge: false,
  page: true,
  // From straight in front of the near corner, where the three sides of a cube are alike. It may be
  // turned a little either way, no further than the faces that are not there stay out of sight.
  layout: {
    sleeve: false, azimuth: 45, tilt: 35.2644, framing: 11.4, nearest: 5, furthest: 24, target: [0, 0, 0], orbit: { azimuth: [31, 59], polar: [43, 67] },
    sway: { azimuth: 1.4, polar: 0.9 },
    knock: { back: KNOCK },
    // A picture taller than it is wide needs no framing of its own: see NARROW in indigo-boxes.js.
  },
  // The rows are laid out as the plain ridge's are, though nothing of them shows.
  place: ({ along, height, row, WIDTH }) => vec3(along.sub(0.5).mul(WIDTH), height, row.z),
  extras: (c) => {
    const show = keptFor(c.signals);
    const paint = createPaint(c);
    const boxes = createBoxes(paint);
    const glass = createGlass(paint);
    const group = new Group();
    group.add(glass.mesh, boxes.mesh);
    // The sound's signals as plain numbers.
    const signals = {};
    return [{
      object: group,
      frame({ dt, seconds }, ridge) {
        for (const name in c.signals) signals[name] = c.signals[name].value;
        paint.update();
        show.frame(dt, { seconds, ridge, signals, cadence: c.measured.cadence(), strength: c.u.peak.value / STRONG_AT }, { boxes, glass });
      },
      // How far the camera is knocked from its own place.
      knock: () => show.knocked,
      dispose() {
        boxes.dispose();
        glass.dispose();
      },
    }];
  },
};
