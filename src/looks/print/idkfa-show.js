// The corridor game put together: the level, the game that plays itself in it, the lights that
// play the music, and the picture of it all, one byte a pixel, with the 256 colours to show it
// in. Nothing here needs a graphics card or a page, so a run can be drawn from the tests or from
// the command line as it is in the look (src/looks/shape/idkfa.js).
import { BAR, createBar } from './idkfa-bar.js';
import { createDraw } from './idkfa-draw.js';
import { createGame } from './idkfa-game.js';
import { createLevel } from './idkfa-level.js';
import { playLights } from './idkfa-lights.js';
import { lightMaps, showColours } from './idkfa-palette.js';
import { createTextures } from './idkfa-textures.js';

// How many rows the picture has, and how much taller than wide its pixels are, as on the screens
// such games were made for. It is never narrower than NARROWEST pixels, a tall picture having
// more rows instead, nor wider than WIDEST.
const ROWS = 200;
const TALL = 1.2;
const NARROWEST = 240;
const WIDEST = 860;
// How far the view turns when the camera is dragged as far round as it goes, in radians.
const LOOKS_ROUND = 1.3;
// How fast the lamps die down after a sound, in seconds; they light at once.
const LAMP_DIES = 0.11;

// The picture's size in pixels for one `aspect` times as wide as it is high.
export function sizeFor(aspect) {
  const wide = Math.min(WIDEST, Math.max(NARROWEST, Math.round((ROWS * TALL * aspect) / 2) * 2));
  return { wide, high: Math.max(ROWS, Math.min(640, Math.round(wide / TALL / aspect))) };
}

// Numbers from 0 to 1 that look like chance, the same every time for the same `seed`.
export function chance(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// `art` is the sprites by name, which may still be empty: they can come later into the same
// object. `seed` picks the run.
export function createShow({ art, seed }) {
  const random = chance(seed);
  const textures = createTextures();
  const level = createLevel({ textures, random });
  const game = createGame({ level, art, random });
  const draw = createDraw();
  const bar = createBar({ art, draw });
  const lamps = [0, 0, 0];
  const colours = new Uint8Array(256 * 4);
  let maps = null;
  let mapped = '';
  const eye = { x: 0, y: 0, z: 0, angle: 0, sector: null };
  let seconds = 0;

  // Moves the game on by `dt` seconds to what is `heard` (see idkfa-game.js), `ears` being the
  // sound as bands and `pace` how many of their rows go by in a second.
  function step(dt, heard, ears, pace) {
    seconds += dt;
    game.step(dt, heard);
    playLights(level.rooms, { ears, pace, heard, dt });
    const dying = Math.exp(-dt / LAMP_DIES);
    ['bass', 'mid', 'treble'].forEach((name, i) => { lamps[i] = Math.max(heard[name] ** 1.5, lamps[i] * dying); });
    textures.frame({ ...heard, bands: ears.now, seconds });
  }

  // Draws where things stand now.
  //   aspect    the picture's width over its height as shown
  //   stops     the palette's three colours, [r, g, b] each, 0 to 255
  //   negative  null, or { ground, ink } for a light palette
  //   round     how far the camera has been dragged round, -1 to 1
  function paint({ aspect, stops, negative = null, round = 0, ears }) {
    const { wide, high } = sizeFor(aspect);
    draw.size(wide, high, high - BAR);
    const now = stops.join();
    if (now !== mapped) {
      maps = lightMaps(stops);
      mapped = now;
    }
    Object.assign(eye, game.eye);
    eye.angle -= round * LOOKS_ROUND;
    draw.world(eye, maps, game.light);
    draw.figures(eye, game.things, maps, game.light);
    const { gun } = game;
    const held = art[`${gun.name}-${gun.frame}`];
    if (held && eye.sector) {
      const [x, y] = [wide / 2 + gun.x, draw.view + gun.y];
      const fire = gun.flash >= 0 ? art[`${gun.name}-flash-${gun.flash}`] : null;
      if (fire) draw.stamp(fire, x - fire.ox, y - fire.oy, { foot: draw.view });
      const { lit, tint } = eye.sector;
      draw.stamp(held, x - held.ox, y - held.oy, { maps, tint, shade: draw.shadeAt(lit + game.light), foot: draw.view });
    }
    bar.paint({ game, ears, seconds, negative: negative !== null });
    showColours(colours, { stops, lamps, flash: game.flash, negative });
    return draw.picture;
  }

  return { step, paint, colours, draw, game, level, get wide() { return draw.wide; }, get high() { return draw.high; } };
}
