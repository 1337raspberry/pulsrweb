// The whole ridge as clear shallow water over pale sand: the bed bent by the surface, the
// sun's light running over it in a net, the water blue-green where it is deep, and the sky
// and the sun on top of it. On a dark palette the sun is a moon. The tint dyes the waves.
import { INK_SURFACE, inkSkin } from '../lib/line-ink.js';

export const CLEARWATER = {
  body: ['#12676b', '#0a2f3c'],
  bed: {
    depth: 2.1, sand: ['#efdfb6', '#8d99a4'], shaded: ['#cdb688', '#5f6c7c'],
    absorbs: [0.4, 0.085, 0.045], haze: ['#0b7fa8', '#06202f'], light: 0.9,
  },
  cells: { scale: 2.3, jitter: 0.42, sharp: 13, base: 0.35, patches: 0.9, strength: 0.85, warp: 2.2, halo: 0.36, average: 0.3 },
  mirror: { least: 0.02, most: 0.62, ripples: 0.3, blur: 2.5 },
  glint: { tint: ['#fff3d2', '#cfe0ff'], from: [-0.35, 0.3, -0.9], tight: 120, strength: 1 },
  foam: { tint: ['#f4fbfa', '#b9cbd8'], ring: 0.5, laps: 0, cap: [0.5, 1.3], lace: 0.9 },
  spray: { tint: ['#f4fbfa', '#b9cbd8'], size: 0.05 },
  land: {
    soft: {},
    coats: [
      [['#cbbd9f', '#5b6472'], ['#9c8f7a', '#3d4654'], ['#6b645b', '#232a36']],
      [['#f3e3bb', '#8a93a0'], ['#dcc798', '#656f7e'], ['#b09c74', '#414a59']],
      [['#8bab58', '#3e5f5a'], ['#5f8a45', '#294745'], ['#3f6440', '#172f33']],
      [['#5f8f47', '#2f514b'], ['#3f6d3d', '#1f3a3a'], ['#2a4f35', '#11262a']],
      [['#8f7355', '#454b57'], ['#6b5541', '#30353f'], ['#483b31', '#1b1f28']],
    ],
    wet: ['#5a5148', '#1a212c'],
  },
};

export default {
  name: 'clearwater',
  home: true,
  build: (c) => inkSkin(c, CLEARWATER),
  surface: INK_SURFACE,
};
