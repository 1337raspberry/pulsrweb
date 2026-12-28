import { describe, expect, it } from 'vitest';
import { inset } from '../src/looks/print/sprue-parts.js';
import { KITS, PARTS } from '../src/looks/print/sprue-kits.js';
import { DECALS } from '../src/looks/print/decals.js';
import { RAILS, UNIT, acrossOf, bandAt, lay, machine } from '../src/looks/print/sprue-plan.js';

describe.each(KITS.map((kit, i) => [i + 1, kit]))('kit %i on its runners', (_, kit) => {
  const plan = lay(1.6, 44, kit);
  it('seats every part of the machine once, and gives it its own name', () => {
    const names = machine(kit).map(({ name }) => name);
    expect(new Set(names).size).toBe(names.length);
    const seated = plan.parts.filter(({ spare }) => !spare).map(({ name }) => name);
    expect(seated.sort()).toEqual(names.sort());
    for (const name of [kit.grand, kit.rows, kit.strip, kit.clears].flat(3)) expect(names).toContain(name);
  });
  it('has a drawing for every part, and hangs none that is longer than its rails are apart', () => {
    for (const { kind } of plan.parts) expect(PARTS[kind], kind).toBeDefined();
    const kinds = Object.fromEntries(machine(kit).map(({ name, kind }) => [name, PARTS[kind]]));
    kit.rows.forEach((row, r) => row.forEach((column) => {
      const high = [column].flat().reduce((sum, name) => sum + (kinds[name].laid ? kinds[name].w : kinds[name].h), 0);
      expect(high * UNIT, String(column)).toBeLessThan(RAILS[r] - RAILS[r + 1]);
    }));
  });
  it('hangs large parts at the bass and small ones at the treble', () => {
    const mean = (from, to) => {
      const some = plan.parts.filter(({ seat }) => seat.on === 0 && seat.y > -0.3 && seat.x > from && seat.x < to).map(({ kind, seat }) => PARTS[kind].w * seat.unit);
      return some.reduce((sum, w) => sum + w, 0) / some.length;
    };
    expect(mean(-0.8, -0.2)).toBeGreaterThan(2.5 * mean(0.55, 0.8));
  });
  it('fills a wide sheet with spares, and no more than can be drawn', () => {
    const wide = lay(2.5, 44, kit);
    expect(wide.parts.length).toBeGreaterThan(plan.parts.length);
    expect(wide.parts.length + wide.tags.length).toBeLessThan(500);
    expect(wide.gates.length + wide.bars.length + 44).toBeLessThan(550);
    expect(Math.max(...wide.parts.map(({ seat }) => seat.x))).toBeGreaterThan(1.1);
  });
});

describe('the runners', () => {
  const plan = lay(1.6, 44, KITS[0]);
  it('knows every decal it asks for', () => {
    for (const [name, { decals }] of Object.entries(PARTS)) for (const [decal] of decals) expect(DECALS[decal], `${decal} on ${name}`).toBeDefined();
  });
  it('finds the band back from where it stands', () => {
    for (let band = 0; band <= 1; band += 0.1) expect(bandAt(acrossOf(band))).toBeCloseTo(band, 6);
    expect(plan.feeds).toHaveLength(44);
  });
  it('draws an outline in by the same distance all round', () => {
    expect(inset([[0, 0], [10, 0], [10, 10], [0, 10]], 2)).toEqual([[2, 2], [8, 2], [8, 8], [2, 8]]);
  });
});
