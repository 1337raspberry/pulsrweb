// The ridge as one sheet of dark volcanic glass: it mirrors what is round it at a slant and
// glows from inside where strong light goes through it. What that light is, is the scene's to
// work out (see scene/nave.js); with no such scene it is a plain sheet in the row's own colour.
import { mix } from 'three/tsl';
import { SHEET_SURFACE, sheetSkin } from '../lib/line-sheet.js';

// How many points apart the levels a point is smoothed with are along its row.
const STEP = 3;

export default {
  name: 'obsidian',
  home: true,
  build: (c) => sheetSkin(c, (sheet) => ({ colour: c.scene?.dress ? c.scene.dress(sheet) : mix(c.ground, sheet.tint, sheet.fade), curtain: false }), { step: STEP, inside: true }),
  surface: { ...SHEET_SURFACE, step: STEP },
};
