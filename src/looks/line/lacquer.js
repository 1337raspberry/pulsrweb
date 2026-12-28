// The ridge as a sheet of polished lacquer with raised metal lines along its rows. What it
// mirrors and how its lines are laid is the scene's to work out (see scene/lacquer.js); with
// no such scene it is a plain sheet in the row's own colour.
import { mix } from 'three/tsl';
import { SHEET_SURFACE, sheetSkin } from '../lib/line-sheet.js';

// How many points apart the levels a point is smoothed with are along its row.
const STEP = 3;

export default {
  name: 'lacquer',
  home: true,
  build: (c) => sheetSkin(c, (sheet) => (c.scene?.dress ? { colour: c.scene.dress(sheet), curtain: false } : { colour: mix(c.ground, sheet.tint, sheet.fade) }), { step: STEP }),
  surface: { ...SHEET_SURFACE, step: STEP },
};
