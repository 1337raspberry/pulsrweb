// The whole ridge as a sea full of plankton at night: black water under the sky, which gives
// light only where the sound has just moved it. A wave flares as it is thrown up, full of
// sparks, and goes dark again as it runs away. The tint dyes the light. On a light palette
// it is an overcast morning, and the light is ink, staining the water where it moved.
import { INK_SURFACE, inkSkin } from '../lib/line-ink.js';

const LIGHT = ['#0f8fb4', '#1fb4ff'];

export const GLOWTIDE = {
  body: ['#c9d6da', '#020a18'],
  mirror: { least: 0.02, most: 0.3, ripples: 0.5 },
  cells: { scale: 2.6, jitter: 0.44, sharp: 16, base: 0.1, patches: 1, strength: 1, warp: 3.2, halo: 0.3 },
  glow: { tint: LIGHT, dye: 0.3, from: [0.02, 0.34], life: 12, still: 0.12 },
  spray: { tint: ['#0f8fb4', '#4fc3ff'], size: 0.042, glow: 1.6 },
  land: {
    coats: [
      [['#8d979c', '#141c2a'], ['#737e85', '#0c121e'], ['#59646c', '#070b14']],
      [['#b6bab6', '#1a2433'], ['#a0a6a4', '#111926'], ['#838b8c', '#0a101b']],
      [['#7d8d86', '#101c26'], ['#66776f', '#0a131c'], ['#4f5f5a', '#060c13']],
      [['#667870', '#0c1720'], ['#52645e', '#081018'], ['#3f4f4b', '#050a10']],
      [['#6e6a68', '#10151f'], ['#585553', '#0a0e16'], ['#444242', '#06090f']],
    ],
  },
};

export default {
  name: 'glowtide',
  home: true,
  build: (c) => inkSkin(c, GLOWTIDE),
  surface: INK_SURFACE,
};
