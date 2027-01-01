// An orb of light hung over a dark pool, in rings of organ pipes that each burn a gas flame. The orb
// throws out a horn for each stretch of the live spectrum, and is the one lamp in the place: it glows
// with the loudness and kicks on the beat, and the pipes, the water and the fog are seen only by it.
// The innermost rank of pipes plays the live spectrum and each rank behind it what the one before
// played a moment ago, so that the ridge runs outwards in the round; beats send rings over the water,
// and hits send arcs of lightning from the pipes to the orb. While a drop seems near the orb draws in,
// tight and hot, and the pipes sink; on the drop it floods the place with light, a shock runs out that
// throws the pipes up as it passes, and the camera is knocked back. It is the `duke` preset's own
// shape and fills the picture, so no line, tint or backdrop shows.
import { Group } from 'three/webgpu';
import { vec3 } from 'three/tsl';
import { createArcs } from '../lib/duke-arcs.js';
import { createOrb } from '../lib/duke-orb.js';
import { SHOCK, createBands, createClock } from '../lib/duke-clock.js';
import { createFog } from '../lib/duke-fog.js';
import { createLight } from '../lib/duke-light.js';
import { createMarch } from '../lib/duke-orb-drawn.js';
import { createPaint } from '../lib/duke-paint.js';
import { createPipes } from '../lib/duke-pipes.js';
import { createPool } from '../lib/duke-pool.js';
import { createRanks } from '../lib/duke-ranks.js';
import { TUNED } from '../lib/duke-sizes.js';
import { randomFrom } from '../lib/random.js';

// The height and the speed settings' values at which the orb throws its horns out and drifts as it
// was made to: its preset's own.
const STRONG_AT = 0.6;
const PACE_AT = 40;
// The share of its own distance that the camera is knocked back by on a drop.
const KNOCK = 0.16;
// What the orb is set going from: another number is another orb.
const SEED = 29;

// What a hall keeps while its look is built again, as it is for a change between a dark and a
// light palette. It is kept by the signals it moves to, which each picture on the page has its own
// of, so that the halls in two panes of a splitclock are two halls.
const halls = new WeakMap();
function keptFor(signals) {
  if (!halls.has(signals)) halls.set(signals, { clock: createClock(), orb: createOrb(randomFrom(SEED)), bands: createBands(TUNED), ranks: createRanks() });
  return halls.get(signals);
}

export default {
  name: 'duke',
  // The ridge and its line are not drawn: the orb wears it.
  ridge: false,
  page: true,
  // A little to one side and a little above, so that the water is seen, and let to rise and sink
  // slowly. The ranks stand all the way round, and those in the way sink (duke-ranks.js). It may not
  // be looked at from under the water, nor from so high that the ranks come to nothing.
  layout: {
    sleeve: false, azimuth: -7, tilt: 9, framing: 8.6, nearest: 4.5, furthest: 15, target: [0, 0.15, 0], orbit: { azimuth: 'free', polar: [58, 86] },
    sway: { azimuth: 15, polar: 5 },
    knock: { back: KNOCK },
    // In a picture taller than it is wide, far enough back for the innermost rank to be seen whole.
    upright: { azimuth: 0, framing: 12.5, knock: { back: 0.1 } },
  },
  // The rows are laid out as the plain ridge's are, though nothing of them shows.
  place: ({ along, height, row, WIDTH }) => vec3(along.sub(0.5).mul(WIDTH), height, row.z),
  extras: (c) => {
    const { clock, orb, bands, ranks } = keptFor(c.signals);
    const paint = createPaint(c);
    const light = createLight(c, paint);
    const group = new Group();
    const fog = createFog(c, light, paint);
    const pool = createPool(c, light, paint);
    const pipes = createPipes(c, light, paint, ranks);
    const march = createMarch(orb, light, paint);
    const arcs = createArcs(light, paint, ranks, randomFrom(SEED + 1));
    group.add(fog.mesh, pipes.group, pool.mesh, march.mesh, arcs.mesh);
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
        orb.update(dt, { ridge, signals: heard, strength, tight, since }, camera.position, pace);
        // Drawn in, it is smaller and burns the hotter for it.
        light.glow.value = glow * (1 + 0.5 * tight) + 0.25 * tight;
        light.flood.value = flood;
        light.radius.value = orb.radius;
        light.middle.value.copy(orb.middle);
        light.shock.value = since * SHOCK.speed;
        light.shocked.value = since < SHOCK.lasts ? (1 - since / SHOCK.lasts) ** 1.5 : 0;
        bands.listen(ridge, dt);
        ranks.frame(dt, { bands: bands.at, strength, tight, shock: light.shock.value, shocked: light.shocked.value }, camera.position);
        pipes.frame();
        pool.frame(dt, { push: Math.max(heard.bass * 0.35, heard.beat) * Math.min(strength, 1.5) * 0.5 + (since < 0.1 ? 1 : 0) });
        arcs.frame(dt, { hit: heard.hit, beat: heard.beat, ago: since, tight }, orb, camera.position);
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
