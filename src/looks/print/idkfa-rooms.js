// Every kind of room the corridor game's level has, and where each comes up. A room is laid out
// by a function that takes what idkfa-mason.js gives and says where its way out is.
import { balcony, bars, channel, pillars, round, store } from './idkfa-rooms-halls.js';
import { bridge, fort, ravine, yard } from './idkfa-rooms-out.js';
import { control, gullet, nave, pumps } from './idkfa-rooms-own.js';
import { corner, crawl, hall, run, stairs, windows, zigzag } from './idkfa-rooms-ways.js';

// lay      lays it out
// biomes   where it may be
// big      a hall rather than a way between two; the two sorts take turns
// music    built to show the music: each biome has one at least every time round
// turns    its way out may be to the side
export const KINDS = {
  hall: { lay: hall, biomes: ['base', 'works', 'crypt', 'pit'] },
  run: { lay: run, biomes: ['base', 'works', 'crypt', 'pit'], music: true, turns: true },
  zigzag: { lay: zigzag, biomes: ['base', 'works', 'crypt', 'pit'] },
  corner: { lay: corner, biomes: ['base', 'works', 'yard', 'crypt', 'pit'], turns: true },
  crawl: { lay: crawl, biomes: ['base', 'works', 'crypt'] },
  stairs: { lay: stairs, biomes: ['base', 'works', 'yard', 'crypt', 'pit'], climbs: true },
  windows: { lay: windows, biomes: ['base', 'works', 'yard', 'crypt', 'pit'] },
  bars: { lay: bars, biomes: ['base', 'works', 'crypt', 'pit'], big: true, music: true },
  pillars: { lay: pillars, biomes: ['base', 'works', 'crypt', 'pit'], big: true },
  channel: { lay: channel, biomes: ['works', 'crypt', 'pit'], big: true },
  round: { lay: round, biomes: ['base', 'works', 'crypt', 'pit'], big: true, turns: true },
  store: { lay: store, biomes: ['base', 'works', 'yard'], big: true },
  balcony: { lay: balcony, biomes: ['base', 'works', 'crypt', 'pit'], big: true },
  yard: { lay: yard, biomes: ['yard'], big: true },
  ravine: { lay: ravine, biomes: ['yard', 'pit'], big: true },
  bridge: { lay: bridge, biomes: ['yard', 'pit'], big: true, music: true },
  fort: { lay: fort, biomes: ['yard'], big: true },
  control: { lay: control, biomes: ['base'], big: true, turns: true },
  nave: { lay: nave, biomes: ['crypt'], big: true },
  gullet: { lay: gullet, biomes: ['pit'], big: true },
  pumps: { lay: pumps, biomes: ['works'], big: true },
};

export const kindsOf = (biome) => Object.keys(KINDS).filter((kind) => KINDS[kind].biomes.includes(biome));
