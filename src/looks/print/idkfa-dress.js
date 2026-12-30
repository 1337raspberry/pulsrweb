// What each part of the corridor game's level (a biome) is made of: which textures its walls,
// floors and ceilings have, how light it is and what stands about in it. The rooms themselves
// (idkfa-rooms*.js) are laid out without knowing, so the same hall comes up in plate, in stone
// and in flesh.

// Each biome has a few ways to be dressed, and one is picked each time it comes round.
//   wall, wall2      its plain wall and the one for a feature wall; `mates` are plain walls that
//                    a single room may have instead
//   accents          walls worth looking at, for the middle of a wall: three in four of them show
//                    the music
//   trim             the narrow one on the ends of walls, in doorways and on beams
//   step, floor, floor2, ceil, ceil2
//   strip            the wall that is a lamp; `glow` the flat that is one, for a ceiling
//   top              the flat on a block that rises to the music, `block` its front,
//                    and `piston` the side of a ram that is pushed up or down
//   pit, pitside, fall   what runs in channels, the wall down to it, and it pouring down a wall
//   goods, goodsTop  what a stack of stuff is made of
//   door             the big door out of it
//   ground, bank     the ground and the walls outdoors, seen from a window too, with `house` for a
//                    building there
//   light            of a plain room, 0 to 1
//   lamps            things that give light, `stands` those that take up room, `litter` those that lie about
const DRESSES = {
  base: [
    { wall: 'plate', mates: ['panel', 'plateworn'], wall2: 'panel', accents: ['computer', 'screens', 'plungers', 'waterfall', 'vent'], floor: 'floorplate', floor2: 'floortile', ceil: 'ceiltech', ceil2: 'ceilpanel' },
    { wall: 'panel', mates: ['plate', 'panelstripe'], wall2: 'panelstripe', accents: ['screens', 'waterfall', 'computer', 'pipes'], floor: 'floortile', floor2: 'floorcarpet', ceil: 'ceilpanel', ceil2: 'ceiltech' },
    { wall: 'plateworn', mates: ['brown', 'plate'], wall2: 'plate', accents: ['plungers', 'pipes', 'gauges', 'screens', 'waterfall'], floor: 'floorgrate', floor2: 'floorplate', ceil: 'ceiltech', ceil2: 'floorgrate' },
  ].map((own) => ({
    trim: 'support', step: 'stepgrey', strip: 'lightstrip', glow: 'ceillight', top: 'ceillight', block: 'lightbars', piston: 'pistonsteel',
    pit: 'slime0', pitside: 'plateworn', fall: 'slimefall', goods: ['crate', 'cratebig'], goodsTop: 'woodfloor', door: 'doortech',
    ground: 'gravel', bank: 'bricklow', house: 'concrete', sky: 'night', light: 0.88,
    lamps: ['techlamp', 'floorlamp'], stands: ['barrel-0', 'pillar'], litter: ['remains'], ...own,
  })),
  works: [
    { wall: 'brown', mates: ['concrete', 'brownpipe'], wall2: 'brownpipe', accents: ['gauges', 'plungers', 'gauges', 'pipes'], floor: 'concretefloor', floor2: 'floorgrate', ceil: 'ceilpanel', ceil2: 'ceiltech' },
    { wall: 'concrete', mates: ['brown', 'bricklow'], wall2: 'brown', accents: ['plungers', 'gauges', 'lightbars', 'brownpipe'], floor: 'floorgrate', floor2: 'concretefloor', ceil: 'concretefloor', ceil2: 'ceilpanel' },
    { wall: 'brownpipe', mates: ['plateworn', 'brown'], wall2: 'concrete', accents: ['gauges', 'slimefall', 'plungers', 'vent'], floor: 'mud', floor2: 'floorgrate', ceil: 'ceilpanel', ceil2: 'concretefloor' },
  ].map((own) => ({
    trim: 'support', step: 'stepbrown', strip: 'lightstrip', glow: 'ceillight', top: 'hazardfloor', block: 'lightbars', piston: 'pistonsteel',
    pit: 'slime0', pitside: 'brown', fall: 'slimefall', goods: ['crate', 'cratebig'], goodsTop: 'woodfloor', door: 'doortech',
    ground: 'mud', bank: 'bricklow', house: 'brown', sky: 'dusk', light: 0.86,
    lamps: ['floorlamp', 'techlamp'], stands: ['barrel-0', 'barrel-0', 'pillar'], litter: ['remains'], ...own,
  })),
  yard: [
    { wall: 'brick', mates: ['woodwall', 'concrete'], wall2: 'woodwall', accents: ['woodwall', 'gauges', 'stainedglass', 'plungers'], floor: 'flagstone', floor2: 'woodfloor', ceil: 'woodfloor', ceil2: 'ceilpanel', ground: 'grass', bank: 'rockmoss', house: 'brick', sky: 'dusk' },
    { wall: 'bricklow', mates: ['brick', 'rock'], wall2: 'brick', accents: ['woodwall', 'gauges', 'plungers', 'gauges'], floor: 'flagstone', floor2: 'concretefloor', ceil: 'concretefloor', ceil2: 'woodfloor', ground: 'gravel', bank: 'rock', house: 'bricklow', sky: 'night' },
  ].map((own) => ({
    trim: 'woodwall', step: 'stepbrown', strip: 'lightstrip', glow: 'ceillight', top: 'ceillight', block: 'lightbars', piston: 'pistonwood',
    pit: 'slime0', pitside: 'rock', fall: 'slimefall', goods: ['crate', 'cratebig'], goodsTop: 'woodfloor', door: 'doorwood', light: 0.86,
    lamps: ['torchlow-0', 'floorlamp'], stands: ['stump', 'deadtree', 'barrel-0'], litter: ['remains'], ...own,
  })),
  crypt: [
    { wall: 'stone', mates: ['marble', 'rock'], wall2: 'stonecarved', accents: ['stainedglass', 'choir', 'marblerelief', 'runes'], floor: 'flagstone', floor2: 'marblefloor', ceil: 'ceilstone', ceil2: 'flagstone', trim: 'stonecarved' },
    { wall: 'marble', mates: ['stone'], wall2: 'marblerelief', accents: ['choir', 'stainedglass', 'marbleskull', 'choir'], floor: 'marblefloor', floor2: 'flagstone', ceil: 'ceilstone', ceil2: 'marblefloor', trim: 'stonecarved' },
  ].map((own) => ({
    step: 'stepstone', strip: 'runes', glow: 'rune', top: 'rune', block: 'signs', piston: 'pistonstone',
    pit: 'blood0', pitside: 'stone', fall: 'marbleskull', goods: ['stonecarved', 'marbleskull'], goodsTop: 'marblefloor', door: 'doorwood',
    ground: 'grass', bank: 'rockmoss', house: 'stone', sky: 'night', light: 0.86,
    lamps: ['torch-0', 'candelabra', 'torchlow-0'], stands: ['pillar', 'skulls'], litter: ['candle', 'skulls', 'remains'], ...own,
  })),
  pit: [
    { wall: 'hellbrick', mates: ['lavarock', 'marble'], wall2: 'lavarock', accents: ['furnace', 'runes', 'furnace', 'marbleskull'], floor: 'hellfloor', floor2: 'flagstone', ceil: 'hellfloor', ceil2: 'ceilstone', trim: 'marbleskull' },
    { wall: 'lavarock', mates: ['hellbrick', 'flesh'], wall2: 'hellbrick', accents: ['furnace', 'eyes', 'runes', 'fleshribs'], floor: 'hellfloor', floor2: 'fleshfloor', ceil: 'ceilstone', ceil2: 'hellfloor', trim: 'hellbrick' },
    { wall: 'flesh', mates: ['hellbrick', 'marble'], wall2: 'fleshribs', accents: ['eyes', 'furnace', 'eyes', 'fleshribs'], floor: 'fleshfloor', floor2: 'hellfloor', ceil: 'fleshfloor', ceil2: 'hellfloor', trim: 'fleshribs' },
  ].map((own) => ({
    step: 'stephell', strip: 'runes', glow: 'lava0', top: 'lava0', block: 'firewall', piston: 'pistonbone',
    pit: 'lava0', pitside: 'lavarock', fall: 'firewall', goods: ['marbleskull', 'fleshribs'], goodsTop: 'hellfloor', door: 'doorhell',
    ground: 'hellfloor', bank: 'lavarock', house: 'hellbrick', sky: 'hell', light: 0.86,
    lamps: ['torch-0', 'torchlow-0', 'candelabra'], stands: ['skulls', 'pillar'], litter: ['skulls', 'remains'], ...own,
  })),
};

export const BIOMES = Object.keys(DRESSES);

// Which of a dress's entries are flats rather than walls.
const FLATS = new Set(['floor', 'floor2', 'ceil', 'ceil2', 'glow', 'top', 'pit', 'goodsTop', 'ground']);
const PLAIN = new Set(['light', 'lamps', 'stands', 'litter']);

// One way for `biome` to be dressed, with the textures themselves in place of their names.
export function dressFor(biome, { walls, flats, skies }, random) {
  const ways = DRESSES[biome];
  const own = ways[Math.min(ways.length - 1, Math.floor(random() * ways.length))];
  const dress = { biome };
  for (const [part, name] of Object.entries(own)) {
    const from = part === 'sky' ? skies : FLATS.has(part) ? flats : walls;
    if (PLAIN.has(part)) dress[part] = name;
    else dress[part] = Array.isArray(name) ? name.map((each) => from[each]) : from[name];
  }
  dress.walls = walls;
  dress.flats = flats;
  return dress;
}

// The same for a single room: now and then with another plain wall, or its floors changed about.
export function varied(dress, random) {
  const own = { ...dress };
  if (random() < 0.35) own.wall = dress.mates[Math.min(dress.mates.length - 1, Math.floor(random() * dress.mates.length))];
  if (random() < 0.3) [own.floor, own.floor2] = [dress.floor2, dress.floor];
  if (random() < 0.3) [own.ceil, own.ceil2] = [dress.ceil2, dress.ceil];
  return own;
}
