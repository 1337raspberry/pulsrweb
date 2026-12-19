// The whole ridge as the surface of a sea: every row joined to the next in one body of
// water, which mirrors the sky, shows its own blue-green where it stands up in a wave and
// carries the foam of the shore it runs in to. The tint dyes its waves.
import { SHEET_SURFACE } from '../lib/line-sheet.js';
import { WATER_STEP, waterSkin } from '../lib/line-water.js';

export default {
  name: 'surf',
  build: (c) => waterSkin(c),
  surface: { ...SHEET_SURFACE, step: WATER_STEP },
};
