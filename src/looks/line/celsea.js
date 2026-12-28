// The whole ridge as a cartoon's sea: flat bright blue, with crisp white lines of foam
// wandering over it and a darker set of the same lines showing under them, white caps on
// its waves, and rings and shore lines round whatever stands in it. On a dark palette it is
// the same sea by moonlight. The tint dyes the waves where they stand up thin.
import { INK_SURFACE, inkSkin } from '../lib/line-ink.js';

const FOAM = ['#f6fcff', '#cfe6ff'];

export const CELSEA = {
  body: ['#1a72e0', '#10264f'],
  tones: { shade: ['#0e4cb4', '#0a1735'], raised: ['#38b6ee', '#2d62a4'], dye: 0.25 },
  cells: { scale: 1.35, jitter: 0.44, sharp: 25, base: 0, patches: 1.15, strength: 3.2, warp: 3.2 },
  under: { depth: 0.2, tint: ['#0f56be', '#0b1b3e'] },
  foam: { tint: FOAM, ring: 0.55, laps: 1.5, cap: [1.0, 1.1] },
  spray: { tint: FOAM, size: 0.2 },
  land: {
    coats: [
      [['#d8c3a0', '#5f6c8c'], ['#a98d78', '#3f4a6c'], ['#745f66', '#262f4e']],
      [['#ffedb8', '#8b93a8'], ['#f3d58e', '#6a7390'], ['#c9a676', '#434d6e']],
      [['#8bd84a', '#3f7a6c'], ['#4fb23f', '#285a58'], ['#2b8450', '#1a3e48']],
      [['#5cc24a', '#2f6a62'], ['#2f9447', '#1f4d50'], ['#1c6b4a', '#14343f']],
      [['#b07a4e', '#4c4c64'], ['#875a3e', '#37384f'], ['#5c3d38', '#23263c']],
    ],
    wet: ['#6d5a68', '#1f2947'],
  },
};

export default {
  name: 'celsea',
  home: true,
  build: (c) => inkSkin(c, CELSEA),
  surface: INK_SURFACE,
};
