// All the walls, floors, ceilings and skies of the corridor game, by name. A picture is
// `{ w, h, data }`, kept a column at a time (`data[x * h + y]`), its sizes powers of two, in the
// inks of idkfa-palette.js. Everything repeats both ways without a seam.
//
// Walls are 64 or 128 wide and 128 tall, made to stand on the floor; the fronts of steps are 64
// by 32 and hang from the step's edge. Floors and ceilings are 64 square. Skies are 256 by 128.
import { forgetNoise } from './idkfa-paint.js';
import * as base from './idkfa-textures-base.js';
import * as crypt from './idkfa-textures-crypt.js';
import * as flat from './idkfa-textures-flats.js';
import * as flow from './idkfa-textures-flow.js';
import * as live from './idkfa-textures-live.js';
import { createBounce } from './idkfa-textures-bounce.js';
import * as panel from './idkfa-textures-panels.js';
import * as piston from './idkfa-textures-pistons.js';
import * as pit from './idkfa-textures-pit.js';
import * as sky from './idkfa-textures-skies.js';
import * as works from './idkfa-textures-works.js';

// What paints each of the pictures that never change.
const STILL_WALLS = {
  plate: base.plate, plateworn: base.plateworn, panel: base.panel, panelstripe: base.panelstripe, pipes: base.pipes, vent: base.vent,
  doortech: base.doortech, doorframe: base.doorframe, support: base.support, hazard: base.hazard, switch: base.switchbox,
  brown: works.brown, brownpipe: works.brownpipe, crate: works.crate, cratebig: works.cratebig, brick: works.brick, bricklow: works.bricklow,
  concrete: works.concrete, rock: works.rock, rockmoss: works.rockmoss, woodwall: works.woodwall, doorwood: works.doorwood,
  stone: crypt.stone, stonecarved: crypt.stonecarved, marble: crypt.marble, marblerelief: crypt.marblerelief, marbleskull: crypt.marbleskull,
  flesh: pit.flesh, fleshribs: pit.fleshribs, lavarock: pit.lavarock, hellbrick: pit.hellbrick, signs: pit.runes, doorhell: pit.doorhell,
  stepgrey: flat.stepgrey, stepbrown: flat.stepbrown, stepstone: flat.stepstone, stephell: flat.stephell,
  pistonsteel: piston.pistonsteel, pistonwood: piston.pistonwood, pistonstone: piston.pistonstone, pistonbone: piston.pistonbone,
};
const STILL_FLATS = {
  floorplate: flat.floorplate, floortile: flat.floortile, floorgrate: flat.floorgrate, floorcarpet: flat.floorcarpet,
  ceiltech: flat.ceiltech, ceillight: flat.ceillight, ceilpanel: flat.ceilpanel, mud: flat.mud, grass: flat.grass, gravel: flat.gravel,
  concretefloor: flat.concretefloor, woodfloor: flat.woodfloor, flagstone: flat.flagstone, marblefloor: flat.marblefloor, ceilstone: flat.ceilstone,
  hellfloor: flat.hellfloor, fleshfloor: flat.fleshfloor, rune: flat.rune, teleport: flat.teleport, hazardfloor: flat.hazardfloor,
};
const SKIES = { dusk: sky.dusk, night: sky.night, hell: sky.hell };
// Those that move or show the music.
const LIVE_WALLS = {
  screens: live.createScreens, computer: live.createComputer, lightbars: live.createLightbars, slimefall: flow.createSlimefall, firewall: flow.createFirewall,
  lightstrip: panel.createLightstrip, runes: panel.createRunes, gauges: panel.createGauges, plungers: panel.createPlungers, stainedglass: panel.createStainedglass,
  choir: panel.createChoir, furnace: panel.createFurnace, eyes: panel.createEyes, waterfall: panel.createWaterfall,
};
const LIVE_FLATS = { slime0: flow.createSlime, lava0: flow.createLava, blood0: flow.createBlood };

const made = (makers) => Object.fromEntries(Object.entries(makers).map(([name, make]) => [name, make()]));

// The still ones are painted once for the page and shared, since nothing ever writes to them.
let still = null;

// Gives `{ walls, flats, skies, frame(heard) }`. The ones that move are this copy's own, and
// `frame` moves them on: `heard` has `bands` (32 levels 0 to 1, bass first), `bass`, `mid`,
// `treble`, `level`, `beat` and `seconds`.
export function createTextures() {
  still ??= { walls: made(STILL_WALLS), flats: made(STILL_FLATS), skies: made(SKIES) };
  const walls = made(LIVE_WALLS);
  const flats = made(LIVE_FLATS);
  forgetNoise();
  const bounce = createBounce();
  const moving = [...Object.values(walls), ...Object.values(flats)];
  const pictures = (movers) => Object.fromEntries(Object.entries(movers).map(([name, { texture }]) => [name, texture]));
  return {
    walls: { ...still.walls, ...pictures(walls) },
    flats: { ...still.flats, ...pictures(flats) },
    skies: still.skies,
    frame(heard) {
      bounce.hear(heard);
      const all = { ...heard, parts: bounce.parts, bounce: bounce.bounce };
      for (const each of moving) each.frame(all);
    },
  };
}
