import { describe, expect, it, vi } from 'vitest';
import { createTextures } from '../src/looks/print/idkfa-textures.js';
import { BIOMES, dressFor } from '../src/looks/print/idkfa-dress.js';
import { CLEAR, RAMP } from '../src/looks/print/idkfa-palette.js';

const WALLS = `plate plateworn panel panelstripe pipes vent computer screens lightstrip lightbars doortech doorframe support hazard
  brown brownpipe slimefall crate cratebig brick bricklow concrete rock rockmoss woodwall stone stonecarved marble marblerelief marbleskull
  doorwood doorhell flesh fleshribs lavarock hellbrick runes signs firewall gauges plungers waterfall stainedglass choir furnace eyes
  pistonsteel pistonwood pistonstone pistonbone stepgrey stepbrown stepstone stephell switch`.split(/\s+/);
const FLATS = `floorplate floortile floorgrate floorcarpet ceiltech ceillight ceilpanel slime0 mud grass gravel concretefloor woodfloor
  flagstone marblefloor ceilstone lava0 blood0 hellfloor fleshfloor rune teleport hazardfloor`.split(/\s+/);
const SKIES = ['dusk', 'night', 'hell'];
const PANELS = ['lightstrip', 'runes', 'gauges', 'plungers', 'waterfall', 'stainedglass', 'choir', 'furnace', 'eyes'];
const LIVE = [...PANELS, 'screens', 'computer', 'lightbars', 'slimefall', 'firewall', 'slime0', 'lava0', 'blood0'];

const isPower = (n) => Number.isInteger(Math.log2(n));
const heardAt = (seconds, loud = 0.7) => ({
  seconds, bass: loud, mid: loud, treble: loud, level: loud, beat: 0.5, bands: Float32Array.from({ length: 32 }, (_, i) => loud * (1 - i / 40)),
});
const everyOf = ({ walls, flats, skies }) => ({ ...walls, ...flats, ...skies });

describe('the corridor game\'s textures', () => {
  const textures = createTextures();

  it('has every one, by name', () => {
    expect(Object.keys(textures.walls).sort()).toEqual([...WALLS].sort());
    expect(Object.keys(textures.flats).sort()).toEqual([...FLATS].sort());
    expect(Object.keys(textures.skies).sort()).toEqual([...SKIES].sort());
  });

  it('has them in sizes the renderer can repeat, with nothing clear', () => {
    textures.frame(heardAt(1));
    for (const [name, { w, h, data }] of Object.entries(everyOf(textures))) {
      expect(isPower(w) && isPower(h), name).toBe(true);
      expect(data.length, name).toBe(w * h);
      expect(data.includes(CLEAR), name).toBe(false);
    }
    for (const { w, h } of Object.values(textures.flats)) expect([w, h]).toEqual([64, 64]);
    for (const { w, h, turns } of Object.values(textures.skies)) expect([w, h, turns]).toEqual([256, 128, 4]);
  });

  it('paints them the same every time, by no chance', async () => {
    vi.resetModules();
    const random = vi.spyOn(Math, 'random');
    const again = (await import('../src/looks/print/idkfa-textures.js')).createTextures();
    again.frame(heardAt(1));
    expect(random).not.toHaveBeenCalled();
    random.mockRestore();
    const first = everyOf(textures);
    for (const [name, { data }] of Object.entries(everyOf(again))) expect(Buffer.compare(Buffer.from(data), Buffer.from(first[name].data)), name).toBe(0);
  });

  it('gives each copy its own of those that move, and moves them', () => {
    const [a, b] = [createTextures(), createTextures()];
    a.frame(heardAt(1, 0.2));
    const before = LIVE.map((name) => everyOf(a)[name].data.slice());
    a.frame(heardAt(1.5, 0.9));
    LIVE.forEach((name, i) => {
      expect(everyOf(a)[name], name).not.toBe(everyOf(b)[name]);
      expect(Buffer.compare(Buffer.from(before[i]), Buffer.from(everyOf(a)[name].data)), name).not.toBe(0);
    });
    expect(a.walls.brick).toBe(b.walls.brick);
  });

  // How many rows of the tube are lit after each frame of `seconds` of music, 60 to a second.
  function heights(own, from, seconds, bandsAt) {
    const { h, data } = own.walls.lightstrip;
    const { at, size } = RAMP.mid;
    return Array.from({ length: seconds * 60 }, (_, i) => {
      const t = from + i / 60;
      const bands = bandsAt(t);
      const level = Math.max(...bands);
      own.frame({ seconds: t, bands, bass: bands[1], mid: bands[14], treble: bands[29], level, beat: 0 });
      return data.subarray(31 * h, 32 * h).reduce((sum, colour) => sum + (colour >= at && colour < at + size ? 1 : 0), 0);
    });
  }

  it('bounces the light in a tube the whole way in loud music that never lets up', () => {
    // Never under 0.6: a kick twice a second over a great deal of everything.
    const loud = (t) => Float32Array.from({ length: 32 }, (_, i) => (i < 5 ? 0.62 + 0.35 * Math.exp(-((t * 2) % 1) * 5) : 0.7 + 0.02 * Math.sin(t * 9 + i)));
    const seen = heights(createTextures(), 1, 8, loud).slice(4 * 60);
    for (let i = 0; i < seen.length; i += 30) {
      const beat = seen.slice(i, i + 30);
      expect(Math.max(...beat)).toBeGreaterThan(70);
      expect(Math.min(...beat)).toBeLessThan(48);
    }
    // It comes down smoothly.
    for (let i = 1; i < seen.length; i++) expect(seen[i - 1] - seen[i]).toBeLessThan(16);
  });

  it('lets the light rest low in silence', () => {
    const own = createTextures();
    heights(own, 1, 2, (t) => new Float32Array(32).fill(0.4 + 0.4 * Math.abs(Math.sin(t * 7))));
    const seen = heights(own, 3, 2, () => new Float32Array(32));
    expect(seen.at(-1)).toBeLessThan(30);
    expect(seen.at(-1)).toBeGreaterThan(5);
  });

  it('dresses every biome with a side for what moves, and mostly with walls that show the music', () => {
    const live = new Set([...PANELS, 'screens', 'computer', 'lightbars', 'slimefall'].map((name) => textures.walls[name]));
    for (const biome of BIOMES) {
      for (const share of [0, 0.4, 0.99]) {
        const { piston, accents } = dressFor(biome, textures, () => share);
        expect(piston.data, biome).toBeDefined();
        expect(accents.filter((wall) => live.has(wall)).length / accents.length, biome).toBeGreaterThan(0.7);
      }
    }
  });
});
