import { describe, expect, it, vi } from 'vitest';
import { createTextures } from '../src/looks/print/idkfa-textures.js';
import { CLEAR } from '../src/looks/print/idkfa-palette.js';

const WALLS = `plate plateworn panel panelstripe pipes vent computer screens lightstrip lightbars doortech doorframe support hazard
  brown brownpipe slimefall crate cratebig brick bricklow concrete rock rockmoss woodwall stone stonecarved marble marblerelief marbleskull
  doorwood doorhell flesh fleshribs lavarock hellbrick runes firewall stepgrey stepbrown stepstone stephell switch`.split(/\s+/);
const FLATS = `floorplate floortile floorgrate floorcarpet ceiltech ceillight ceilpanel slime0 mud grass gravel concretefloor woodfloor
  flagstone marblefloor ceilstone lava0 blood0 hellfloor fleshfloor rune teleport hazardfloor`.split(/\s+/);
const SKIES = ['dusk', 'night', 'hell'];
const LIVE = ['screens', 'computer', 'lightbars', 'slimefall', 'firewall', 'slime0', 'lava0', 'blood0'];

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
});
