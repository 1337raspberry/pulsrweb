// A lava lamp on a sideboard in the corner of a dim room, beside a valve amplifier. Each ball of
// wax throws out horns, one to a stretch of the live spectrum, the bulb under it follows the
// loudness and lights the room, the amplifier's needles stand at how loud the left and the right
// are, and each of its valves glows with a quarter of the spectrum. As the bass goes missing from
// the music the wax crowds up and the cap trembles; when it comes back, on the drop, the cap is
// blown off, the wax bursts out and runs down over everything, the camera is knocked back, and
// then the cap falls home and the lamp fills again from its base. It is the `floatylamp` preset's
// own shape and fills the picture, so no line, tint or backdrop shows.
import { Color, Group } from 'three/webgpu';
import { uniform, vec3 } from 'three/tsl';
import { createAmpState } from '../lib/lavalamp-amp.js';
import { fetchBurst } from '../lib/lavalamp-burst.js';
import { createCap } from '../lib/lavalamp-cap.js';
import { createDropClock } from '../lib/lavalamp-drop.js';
import { createGoo } from '../lib/lavalamp-goo.js';
import { createLamp } from '../lib/lavalamp-lamp.js';
import { createRoom } from '../lib/lavalamp-room.js';
import { createWax } from '../lib/lavalamp-wax.js';

// The height and the speed settings' values at which the wax throws its horns out and drifts as
// it was made to: its preset's own. The horns' own numbers are in lib/lavalamp-tune.js.
const STRONG_AT = 0.6;
const PACE_AT = 40;
// What the wax is set going from: another number is another lamp.
const SEED = 11;

// What a lamp keeps while its look is built again, as it is for a change between a dark and a
// light palette: where its wax is, how long ago the drop was, how its needles stand. It is kept
// by the signals it moves to, which each picture on the page has its own of, so that the lamps in
// two panes of a splitclock are two lamps.
const lamps = new WeakMap();
function keptFor(signals) {
  if (!lamps.has(signals)) lamps.set(signals, { clock: createDropClock(), amp: createAmpState(), wax: createWax(SEED) });
  return lamps.get(signals);
}

export default {
  name: 'lavalamp',
  // The ridge and its line are not drawn: the wax wears it.
  ridge: false,
  page: true,
  // Over the lamp's shoulder at the amplifier. The room is open only towards the eye.
  layout: {
    sleeve: false, azimuth: 20, framing: 6, nearest: 2.4, target: [-1, 2.4, -0.6], orbit: { azimuth: [-50, 40], polar: [42, 92] },
    // A drop knocks the camera back far enough for the whole burst to be in the picture, and a
    // little to the left, or it would go out through the side wall.
    knock: { back: 0.38, up: 1.25, side: -0.6 },
    // In a picture taller than it is wide, all of the amplifier and the sideboard under it.
    upright: { azimuth: 13.5, framing: 12, target: [-2.35, 2.7, -0.5], knock: { back: 0.21, up: 0.45, side: 1.15 } },
  },
  // The rows are laid out as the plain ridge's are, though nothing of them shows.
  place: ({ along, height, row, WIDTH }) => vec3(along.sub(0.5).mul(WIDTH), height, row.z),
  extras: (c) => {
    fetchBurst();
    const kept = keptFor(c.signals);
    const { clock } = kept;
    // How brightly the lamp glows (1 at the loudest beat, up to 2) and the colour of what it
    // throws: the lamp writes them and the rest read them.
    const light = { glow: uniform(0.5), colour: uniform(new Color(1, 0.7, 0.4)) };
    // What the wax and the goo follow. The ridge and the eye are set as each frame comes.
    const music = { ridge: null, signals: c.signals, strength: 1, eye: null };
    const group = new Group();
    const lamp = createLamp(c, kept.wax, light);
    const cap = createCap(c, light);
    const room = createRoom(c, light, kept.amp);
    const goo = createGoo(c, light);
    for (const part of [room, lamp, cap, goo]) group.add(part.group);

    return [{
      object: group,
      frame({ seconds, dt, heard, camera }, ridge) {
        const { signals } = c;
        clock.step(seconds, { drop: signals.drop.value, nearing: signals.nearing.value });
        music.ridge = ridge;
        music.eye = camera.position;
        music.strength = c.u.peak.value / STRONG_AT;
        const { since: t, near } = clock;
        lamp.frame({ dt, since: t, near, pace: c.u.speed.value / PACE_AT, music });
        cap.frame({ dt, t, near });
        room.frame({ dt, heard, since: t }, ridge);
        goo.frame({ dt, t, camera, music });
      },
      // How far the camera is knocked from its own place.
      knock: () => clock.knocked,
      dispose() {
        room.dispose();
        for (const part of [lamp, cap, goo]) {
          part.group.traverse(({ geometry, material }) => {
            geometry?.dispose();
            material?.dispose();
          });
        }
      },
    }];
  },
};
