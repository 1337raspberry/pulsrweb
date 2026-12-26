// Heavy polished balls, chrome and gold with one or two in coloured gloss, dropped on the
// beat to roll among the peaks. Larger than `balls`, for a scene that mirrors them truly.
import { SphereGeometry, Vector4 } from 'three/webgpu';
import { instanceIndex, uniformArray, vec3 } from 'three/tsl';
import { dropped, shiny } from '../lib/object-kit.js';

// Each ball's radius, in the order they are shown, and its paint: a colour in linear light,
// with 1 beside it for metal and 0 for gloss.
const SIZES = [1.35, 1.05, 0.8, 1.15, 0.7, 0.95, 0.85, 1.2];
const CHROME = [0.9, 0.91, 0.93, 1];
const GOLD = [1, 0.69, 0.27, 1];
const RED = [0.72, 0.045, 0.03, 0];
const BLUE = [0.02, 0.13, 0.55, 0];
const PAINTS = [CHROME, GOLD, RED, CHROME, BLUE, GOLD, CHROME, CHROME];
const BOUNCE = 0.42;

export default {
  name: 'orbs',
  most: SIZES.length,
  needs: 'surface',
  build: (o) => {
    const paints = uniformArray(PAINTS.map((paint) => new Vector4(...paint)), 'vec4');
    const shine = o.coat ? o.coat({ paint: paints.element(instanceIndex) }) : shiny(o, { colour: vec3(...CHROME.slice(0, 3)), gloss: 1 });
    // Each body carries its paint, for the scene to mirror it in.
    return dropped(o, new SphereGeometry(1, 64, 40), shine, SIZES, { bounce: BOUNCE, paints: PAINTS });
  },
};
