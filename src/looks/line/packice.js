// The whole ridge as a frozen sea that the music heaves up: blue ice in plates that lean
// this way and that, white cracks between them whose walls go down into it, thin and bright
// where it is raised, and snow blown over it in patches. Nothing on it drifts: only the ice
// itself moves. On a dark palette it is the same ice under the moon. The tint dyes the
// light that comes through it.
import { INK_SURFACE, inkSkin } from '../lib/line-ink.js';

const SNOW = ['#fbfdff', '#a9c0dc'];

export const PACKICE = {
  body: ['#0d5478', '#061a30'],
  ice: {
    scale: 1.7, jitter: 0.46, sharp: 42, warp: 0.3, deep: 0.17,
    walls: ['#a5dcec', '#4c86ae'], cracks: ['#f2fbff', '#b4d2ee'], thin: ['#4db9d6', '#1f5f8c'], dye: 0.2,
    snow: { tint: SNOW, shaded: ['#93b6d3', '#2c4668'], from: 0.57 },
  },
  mirror: { least: 0.03, most: 0.55, ripples: 0.06, blur: 2 },
  spray: { tint: SNOW, size: 0.045 },
  land: {
    soft: { snow: SNOW },
    coats: [
      [['#8c9dad', '#4a5c76'], ['#657688', '#2e3e56'], ['#475667', '#1a263a']],
      [['#eef5fa', '#8ea7c4'], ['#c8d9e6', '#5f7896'], ['#a3b9cb', '#3a4f6c']],
      [['#f6fafd', '#9db5d0'], ['#cfdfeb', '#657f9f'], ['#a5bccf', '#3d5472']],
      [['#54766f', '#2c4a58'], ['#3d5c58', '#1d3442'], ['#294441', '#11212d']],
      [['#6f6257', '#363f4d'], ['#544a42', '#262d39'], ['#3a332e', '#181d27']],
    ],
  },
};

export default {
  name: 'packice',
  build: (c) => inkSkin(c, PACKICE),
  surface: INK_SURFACE,
};
