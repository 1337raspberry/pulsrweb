// The ridge as one sheet of a liquid that fills a pool (see scene/natatorium.js), for line
// styles: the ridge's sheet (line-sheet.js), its peaks rounder than the metal sea's so that
// what they mirror is drawn out over them in long clean curves. What the liquid is made of
// and what it mirrors is the scene's to work out.
import { Group } from 'three/webgpu';
import { mix } from 'three/tsl';
import { SHEET_SURFACE, sheetSkin } from './line-sheet.js';

// How many points apart the levels a point is smoothed with are along its row: more for
// metal, in which every small unevenness of a face shows as a streak.
const STEP = { metal: 4, water: 2 };

// The smoothing the sheet of the liquid `kind` gives its levels.
export const liquidSurface = (kind) => ({ ...SHEET_SURFACE, step: STEP[kind] });

// What a line style gives back to be the liquid `kind`: `metal` or `water`. The scene hands
// over `liquid`: `{ fill(kind), dress(kind, sheet), pour(kind) }`, the first told as a look is
// built what is to fill the rest of the pool, the second giving the sheet's colour from what
// `sheetSkin` hands its finish, and the last told every frame the look is on. With no such
// scene it is a plain sheet in the row's own colour.
export function liquidSkin(c, kind) {
  const { liquid = null } = c.scene ?? {};
  if (!liquid) return sheetSkin(c, ({ tint, fade }) => ({ colour: mix(c.ground, tint, fade) }), { step: STEP[kind] });
  liquid.fill(kind);
  const style = sheetSkin(c, (sheet) => ({ colour: liquid.dress(kind, sheet), curtain: false }), { step: STEP[kind], inside: true });
  if (style.extras) style.extras.push({ object: new Group(), frame: () => liquid.pour(kind) });
  return style;
}
