// A blob of light hung in a dark chamber between two machines. It throws out a horn for each stretch
// of the live spectrum, and is the one lamp in the place: it glows with the loudness and kicks on
// the beat, and the metal, the hoses and the fog round it are seen only by it. The domes in the
// machines' dishes are driven by eight stretches of the spectrum, the slits of the pillars light up
// with a quarter of it each, and hits send arcs of lightning from the caged pins to the blob. While
// a drop seems near the blob draws in, tight and hot; on the drop it floods the chamber with light,
// a shock runs out through the fog and the metal, and the camera is knocked back. It is the `duke`
// preset's own shape and fills the picture, so no line, tint or backdrop shows.
import { Group } from 'three/webgpu';
import { vec3 } from 'three/tsl';
import { createArcs } from '../lib/duke-arcs.js';
import { createBlob } from '../lib/duke-blob.js';
import { SHOCK, createBands, createClock } from '../lib/duke-clock.js';
import { createFog } from '../lib/duke-fog.js';
import { createLight } from '../lib/duke-light.js';
import { createMarch } from '../lib/duke-march.js';
import { createNearHoses } from '../lib/duke-near.js';
import { createPaint } from '../lib/duke-paint.js';
import { DOMES } from '../lib/duke-sizes.js';
import { createWorks } from '../lib/duke-works.js';
import { randomFrom } from '../lib/random.js';

// The height and the speed settings' values at which the blob throws its horns out and drifts as it
// was made to: its preset's own.
const STRONG_AT = 0.6;
const PACE_AT = 40;
// The share of its own distance that the camera is knocked back by on a drop.
const KNOCK = 0.16;
// How fast the cages turn, in radians a second: always, and what the treble and a hit add.
const TURNS = { rest: 0.5, treble: 1.4, hit: 5 };
// What the blob is set going from: another number is another blob.
const SEED = 29;

// What a chamber keeps while its look is built again, as it is for a change between a dark and a
// light palette. It is kept by the signals it moves to, which each picture on the page has its own
// of, so that the chambers in two panes of a splitclock are two chambers.
const chambers = new WeakMap();
function keptFor(signals) {
  if (!chambers.has(signals)) chambers.set(signals, { clock: createClock(), blob: createBlob(randomFrom(SEED)), bands: createBands(DOMES.round), quarters: createBands(4) });
  return chambers.get(signals);
}

export default {
  name: 'duke',
  // The ridge and its line are not drawn: the blob wears it.
  ridge: false,
  page: true,
  // A little to one side, all but level with the blob, and let to rise and sink slowly between
  // looking down into the lower dish and up into the upper one. The machinery is whole all the way
  // round. It may not be looked at from so high or so low that an arm would come between.
  layout: {
    sleeve: false, azimuth: -9, tilt: 3, framing: 7.7, nearest: 3.4, furthest: 17, target: [0, 0, 0], orbit: { azimuth: 'free', polar: [66, 114] },
    sway: { azimuth: 15, polar: 14 },
    knock: { back: KNOCK },
    // In a picture taller than it is wide, both machines to their full width.
    upright: { azimuth: 0, framing: 11.5, knock: { back: 0.1 } },
  },
  // The rows are laid out as the plain ridge's are, though nothing of them shows.
  place: ({ along, height, row, WIDTH }) => vec3(along.sub(0.5).mul(WIDTH), height, row.z),
  extras: (c) => {
    const { clock, blob, bands, quarters } = keptFor(c.signals);
    const paint = createPaint(c);
    const light = createLight(c, paint);
    const group = new Group();
    const fog = createFog(c, light, paint);
    const works = createWorks(light);
    // In a white room they would only be dark smears over the picture.
    const near = paint.day ? null : createNearHoses(light);
    const march = createMarch(blob, light, paint);
    const arcs = createArcs(light, paint, randomFrom(SEED + 1));
    group.add(fog.mesh, works.group, march.mesh, arcs.mesh);
    if (near) group.add(near.group);
    // Laid out for the camera it is drawn by, which may have moved since the update.
    march.mesh.onBeforeRender = (renderer, scene, camera) => march.lay(camera, c.resolution.value.y);
    // The sound's signals as plain numbers.
    const heard = {};

    return [{
      object: group,
      frame({ seconds, dt, camera }, ridge) {
        for (const name of ['level', 'bass', 'treble', 'beat', 'hit', 'drop', 'nearing']) heard[name] = c.signals[name].value;
        clock.step(seconds, heard);
        paint.update();
        const { since, tight, flood, glow } = clock;
        const strength = c.u.peak.value / STRONG_AT;
        const pace = c.u.speed.value / PACE_AT;
        blob.update(dt, { ridge, signals: heard, strength, tight, since }, camera.position, pace);
        // Drawn in, it is smaller and burns the hotter for it.
        light.glow.value = glow * (1 + 0.5 * tight) + 0.25 * tight;
        light.flood.value = flood;
        light.radius.value = blob.radius;
        light.middle.value.copy(blob.middle);
        light.shock.value = since * SHOCK.speed;
        light.shocked.value = since < SHOCK.lasts ? (1 - since / SHOCK.lasts) ** 1.5 : 0;
        bands.listen(ridge, dt);
        quarters.listen(ridge, dt);
        works.frame(dt, { bands: bands.at, bass: Math.max(heard.bass * 0.6, heard.beat), quarters: quarters.at, turns: (TURNS.rest + TURNS.treble * heard.treble + TURNS.hit * heard.hit) * pace });
        near?.frame(dt, camera.position, clock.knocked * KNOCK);
        arcs.frame(dt, { hit: heard.hit, beat: heard.beat, ago: since, tight }, blob, camera.position);
      },
      // How far the camera is knocked from its own place.
      knock: () => clock.knocked,
      dispose() {
        group.traverse(({ geometry, material }) => {
          geometry?.dispose();
          material?.dispose();
        });
      },
    }];
  },
};
