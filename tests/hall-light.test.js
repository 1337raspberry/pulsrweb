import { expect, test } from 'vitest';
import { FIRST, LAMPS, MAP, PROBES, lightHall } from '../src/looks/lib/hall-light.js';

// The light map and the probes with the given lamps lit: `[lamp, brightness]` each.
function lit(...on) {
  const lamps = new Float32Array(LAMPS * 3);
  for (const [lamp, bright] of on) lamps.fill(bright, lamp * 3, lamp * 3 + 3);
  const map = new Float32Array(MAP.width * MAP.height * 4);
  const probes = new Float32Array(PROBES.length * 6 * 3);
  lightHall(lamps, map, probes);
  return { map, probes };
}
const redOf = ({ map }) => map.filter((_, i) => i % 4 === 0);

test('the hall is dark with no lamp lit', () => {
  const { map, probes } = lit();
  for (let i = 0; i < map.length; i += 4) expect(map[i] + map[i + 1] + map[i + 2]).toBe(0);
  expect(Math.max(...probes)).toBe(0);
});

test('every lamp lights some of the hall, none by less than nothing', () => {
  for (let lamp = 0; lamp < LAMPS; lamp++) {
    const red = redOf(lit([lamp, 1]));
    expect(red.every((x) => Number.isFinite(x) && x >= 0), lamp).toBe(true);
    expect(Math.max(...red), lamp).toBeGreaterThan(0);
  }
});

test('light adds up: two lamps together give what each gives alone', () => {
  const [a, b] = Object.values(FIRST);
  const [first, second, both] = [lit([a, 1]), lit([b, 2]), lit([a, 1], [b, 2])].map(redOf);
  both.forEach((x, i) => expect(x).toBeCloseTo(first[i] + second[i], 4));
});
