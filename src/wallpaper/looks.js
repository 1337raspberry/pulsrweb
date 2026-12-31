// What the wallpaper offers: its looks, each a preset by name, and the settings the
// program showing it puts in front of people. Nothing here draws, so the build reads it too
// (scripts/wallpaper-project.mjs).

import { nowCalled } from '../settings.js';

// The looks in the order they are listed, the first being the one it opens on.
export const LOOKS = [
  'division', 'borealis', 'bside', 'camino', 'diorama', 'greenlcd', 'harmonics', 'lighthole', 'llama',
  'polygraph', 'sillyscope', 'struggler', 'sumi', 'tspin', 'ttyworld', 'vlookup',
];

// How many times its own distance the camera stands back for a look, where that look is
// framed so close that its ridge runs off the picture: on the page the view can be moved
// back by hand, and here it cannot.
const BACK = {
  borealis: 1.25, camino: 1.15, diorama: 1.35, greenlcd: 1.1, llama: 1.15, sumi: 1.35, tspin: 1.2,
};
// The looks whose ridge is laid over a chart or a ruler that fills the picture. The camera
// keeps its place for them, because the two part when it moves.
const RULED = ['harmonics', 'polygraph', 'vlookup'];

// How far back the camera stands, in percent of the look's own distance.
export const DISTANCE = { min: 60, max: 200, value: 100 };

// How many times its own distance the camera stands back for the look `name`, `percent`
// being the setting.
export function backFor(name, percent) {
  if (RULED.includes(name)) return 1;
  return (Object.hasOwn(BACK, name) ? BACK[name] : 1) * shareFor(percent, DISTANCE);
}

// The share of the screen's own resolution to draw at, in percent.
export const RESOLUTION = { min: 50, max: 100, value: 100 };

// How large things are drawn, in percent of the size worked out for the screen.
export const SIZE = { min: 50, max: 200, value: 100 };
// A screen is taken to be this many of the page's own pixels across its short side, as a
// laptop's or an ordinary monitor's is, and things are drawn in whole steps of DENSITY_STEP.
const SHORT_SIDE = 1080;
const DENSITY_STEP = 0.25;

// How many of the screen's pixels go to one of pulsr's, for a screen of `width` by `height`
// pixels. It is worked out from the size because the page is not told: the programs that
// show wallpapers say 1 on every screen, a fine one too, and lay the page out in the
// screen's own pixels, which draws everything on a fine screen at half its size.
export function densityFor(width, height) {
  const steps = Math.round(Math.min(width, height) / SHORT_SIDE / DENSITY_STEP);
  return Math.max(steps * DENSITY_STEP, DENSITY_STEP);
}

// The look `name` is, whichever of its names it goes by, or null for one not known: what a program
// or the page kept can be older than a look's name.
const known = (name) => (LOOKS.includes(nowCalled('preset', name)) ? nowCalled('preset', name) : null);

// The look to show for `name`, as the program gives it: the first for a name not known.
export const lookFor = (name) => known(name) ?? LOOKS[0];

// The look to show, where one can be picked both in the program's settings and on the page,
// which cannot change the program's. `set` is the one set there, and `kept` what the page
// kept when one was last picked on it: `{ look, set }`, `set` being the setting at the
// time. Whichever was changed last holds.
export const lookOn = (set, kept) => (kept && known(kept.look) && lookFor(kept.set) === lookFor(set) ? known(kept.look) : lookFor(set));

// What `percent` comes to as a share, as the program gives it for the setting `of`
// (RESOLUTION, SIZE or DISTANCE), kept within its limits.
export function shareFor(percent, of = RESOLUTION) {
  const given = Number(percent ?? of.value);
  const asked = Number.isFinite(given) ? given : of.value;
  return Math.min(Math.max(asked, of.min), of.max) / 100;
}

// The wallpaper's project file, which says what it is and lists its settings.
export const project = () => ({
  title: 'pulsr',
  type: 'web',
  file: 'wallpaper.html',
  tags: ['Abstract'],
  general: {
    supportsaudioprocessing: true,
    properties: {
      look: { order: 0, text: 'look', type: 'combo', value: LOOKS[0], options: LOOKS.map((name) => ({ label: name, value: name })) },
      size: { order: 1, text: 'size %', type: 'slider', min: SIZE.min, max: SIZE.max, step: 5, fraction: false, value: SIZE.value },
      distance: { order: 2, text: 'camera distance %', type: 'slider', min: DISTANCE.min, max: DISTANCE.max, step: 5, fraction: false, value: DISTANCE.value },
      resolution: { order: 3, text: 'resolution %', type: 'slider', min: RESOLUTION.min, max: RESOLUTION.max, step: 5, fraction: false, value: RESOLUTION.value },
      still: { order: 4, text: 'still on silence', type: 'bool', value: false },
      picker: { order: 5, text: 'look picker on the desktop', type: 'bool', value: true },
    },
  },
});
