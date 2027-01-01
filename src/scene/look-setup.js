// What the parts of a look are told of its settings, worked out alike for the look that is
// on and for any other look drawn on its own (src/splitclock/view.js): its layout, what its
// ridge mesh, camera rig and filters are told, and whether it is built for a light
// background. Nothing here draws.

import { listedAs } from '../looks/manifest.js';
import { LAYOUTS } from '../settings.js';
import { posterWidth } from './view-math.js';

// On the sleeve the line setting is the width at a poster of this many pixels; it is scaled
// with the poster, within these shares of the setting, so the ridge keeps its weight from a
// phone to a large screen.
const LINE_AT_POSTER = 560;
const THINNEST_LINE = 0.7;
const THICKEST_LINE = 1.6;
// A background lighter than this (its relative luminance in linear colour, 0 to 1) has a
// look built for a light background.
const LIGHT_FROM = 0.18;

// A sleeve layout is fitted to the poster and seen flat on the cover; the others are open.
// A shape that is not the flat ridge brings its own, and a scene may. For the settings `of`.
export function layoutOf(of) {
  const own = listedAs('shape', of.shape).layout ?? listedAs('scene', of.scene).layout;
  const staged = LAYOUTS[of.preset] ?? LAYOUTS.division;
  // A shape's own layout is tuned for a long lens; a preset with a wide one stands back from it.
  return own ? { ...own, framing: own.framing * (staged.back ?? 1) } : staged;
}

// What a ridge mesh is told of the settings `of`, shown at `seen` ({ width, height } in CSS
// pixels), which the weight of a sleeve's lines follows.
export function meshValues(of, seen) {
  const scale = Math.min(THICKEST_LINE, Math.max(THINNEST_LINE, posterWidth(seen.width, seen.height) / LINE_AT_POSTER));
  // The ridge's `flow` is 0 away, 1 towards live.
  const flow = of.flow === 'towards live' ? 1 : 0;
  return { ...of, flow, lineWidth: of.lineWidth * (layoutOf(of).sleeve ? scale : 1) };
}

// What a camera rig is told of the layout for the settings `of` (see rig.js setLayout).
export function rigLayout(of) {
  const own = layoutOf(of);
  return {
    depth: (of.rows - 1) * of.spacing, sleeve: own.sleeve, framing: own.framing, target: own.target, orbit: own.orbit, spin: own.spin, sway: own.sway, fits: own.fits, reach: own.reach, azimuth: own.azimuth, nearest: own.nearest, furthest: own.furthest, upright: own.upright, knock: own.knock,
    stays: Boolean(listedAs('shape', of.shape).stays || listedAs('scene', of.scene).stays),
    tilt: own.tilt ?? of.tilt, ownTilt: own.tilt !== undefined,
  };
}

// The tiltshift filter's lens for the settings `of`, as `shared.lens` keeps it.
export const lensOf = (of) => ({
  focus: of.lensFocus, depth: of.lensDepth, angle: of.lensAngle, blur: of.lensBlur, ramp: of.lensRamp, sway: of.lensSway,
});

// What the ridge is made from: the look's entries, and what the backdrop or scene `set` gives it.
export const ridgeLook = (look, set) => ({
  ...look, ground: set.behindRidge, veil: set.veil, solid: set.solid, groundAt: set.pictured ? set.groundAt : null, scene: set.ridge,
});

// What every filter is given beside the picture: the look's `shared` uniforms, `ground`,
// what is behind the ridge at a screen point, and `scenic`, whether the look `of` is in a
// scene, where there is no such ground.
export const filterContext = (shared, of, ground) => ({ ...shared, ground, scenic: of.scene !== 'none' });

// 1 for a look built for the background `colour` (a three.js Color) as a light one, else 0.
export const lightOf = (colour) => (0.2126 * colour.r + 0.7152 * colour.g + 0.0722 * colour.b > LIGHT_FROM ? 1 : 0);
