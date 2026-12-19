// The ridge as the surface of a sea, for line styles: the ridge's sheet (line-sheet.js) in
// sea water (lib/seawater.js), so that the rows are not lines but one body of water that
// the music lifts into waves.
import { float, max, mix, modelWorldMatrix, smoothstep, vec3, vec4 } from 'three/tsl';
import { sheetSkin } from './line-sheet.js';
import { seawater } from './seawater.js';

// How many points apart the levels a point is smoothed with are along its row: the rows'
// peaks are rounded into swells.
export const WATER_STEP = 3;
// With no scene to say how deep the sea is, it is this deep, in world units.
const DEPTH = 4;
// Foam lies on the sea, not on a wave standing over it: it is gone from water that stands
// between these heights, in world units.
const FOAM_LOST = [0.25, 1.2];
// The sheet's cut face, where it has one: the water's own colour seen into, at its top, and
// how much of that is left at its foot.
const CUT = [0.02, 0.16, 0.2];
const CUT_FOOT = 0.35;
// What the water keeps of its light right under a thing that is over it.
const SHADED = 0.5;

// What a line style gives back to be the sea's surface.
//
// In a scene, `c.scene` may change it, besides the sheet's form (each is optional):
// - `sky(d, blur)`: what the scene's sky shows along the direction `d`, which the water
//   mirrors and is lit by.
// - `sea(world)`: the sea the sheet is part of, at a world point: `{ level, depth, foam,
//   bottom }`, the height of the sea round the sheet there, its depth under that, the foam
//   that lies on it and the colour of its bed.
// - `haze(colour)`: the sheet's colour as the air between shows it, far from the camera.
// - `shade(position)`: how dark, 0 to 1, things over it make a world point of the sheet.
// Where the scene has an ebb the rows sink into the sea at the far end instead of fading
// with age.
export const waterSkin = (c) => sheetSkin(c, ({ normal, world, fade, tint, ebb }) => {
  const { sky = null, sea = null, haze = null, shade = null } = c.scene ?? {};
  const round = sea ? sea(world) : null;
  // The ridge's own floor, which is the sea's level where no scene says otherwise.
  const floor = modelWorldMatrix.mul(vec4(0, 0, 0, 1)).y;
  const stood = max(world.y.sub(round ? round.level : floor), 0);
  const { colour } = seawater(c, {
    world, normal, stood, tint, sky,
    depth: round ? round.depth : float(DEPTH),
    foam: round?.foam ? round.foam.mul(smoothstep(...FOAM_LOST, stood).oneMinus()) : null,
    bottom: round?.bottom ?? null,
  });
  const lit = shade ? colour.mul(mix(1, SHADED, shade(world))) : colour;
  const seen = haze ? haze(lit) : lit;
  return {
    colour: ebb > 0 ? seen : mix(c.ground, seen, fade),
    curtain: { colour: mix(c.ground, vec3(...CUT).mul(mix(CUT_FOOT, 1, c.up)), c.fade) },
  };
}, { step: WATER_STEP });
