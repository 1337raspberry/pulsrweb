import { expect, test } from 'vitest';
import { CENTRE, RADIUS } from '../src/looks/lib/camp-site.js';
import { BLAST, GROUND_PULL, MOST_EMBERS, PLANE, PLANETS, SUN_AT, SUN_RADIUS, TRAIL, createEmbers, createSun, eccentric, energyOf, leap, onPath, placePlanets, yearOf } from '../src/looks/lib/orrery.js';

const off = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const ground = [...CENTRE, GROUND_PULL];

test('a planet keeps to an ellipse with the sun at one focus, and comes round again', () => {
  for (const planet of PLANETS) {
    // The point of the path nearest the sun and the point furthest are both on one line with it.
    expect(off(onPath(planet, 0), SUN_AT)).toBeCloseTo(planet.far * (1 - planet.round), 6);
    expect(off(onPath(planet, Math.PI), SUN_AT)).toBeCloseTo(planet.far * (1 + planet.round), 6);
    expect(off(onPath(planet, 1), onPath(planet, 1 + 2 * Math.PI))).toBeLessThan(1e-6);
    expect(planet.far * (1 - planet.round) - Math.abs(planet.apart ?? 0)).toBeGreaterThan(SUN_RADIUS * 1.2);
  }
});
test('the angle on an ellipse answers to the share of the year gone by', () => {
  for (const mean of [0, 0.5, 2, 4, 6]) {
    const at = eccentric(mean, 0.12);
    expect(at - 0.12 * Math.sin(at)).toBeCloseTo(mean, 9);
  }
});
test('years go by the cube of the distance, and none is hurried', () => {
  const [near, far] = [PLANETS[0], PLANETS.at(-1)];
  expect((yearOf(far) / yearOf(near)) ** 2).toBeCloseTo((far.far / near.far) ** 3, 6);
  for (const planet of PLANETS) expect(yearOf(planet)).toBeGreaterThan(20);
});
test('no two planets meet', () => {
  for (let t = 0; t < 1200; t += 0.7) {
    const at = placePlanets(t);
    for (let i = 0; i < PLANETS.length; i++) for (let k = 0; k < i; k++) {
      expect(off(at.slice(i * 3), at.slice(k * 3)), `${PLANETS[i].name} and ${PLANETS[k].name} at ${t}`).toBeGreaterThan(PLANETS[i].radius + PLANETS[k].radius);
    }
  }
});
test('the plane of the paths is square', () => {
  const dot = (a, b) => a.reduce((sum, n, i) => sum + n * b[i], 0);
  expect(dot(PLANE.near, PLANE.side)).toBeCloseTo(0, 9);
  expect(dot(PLANE.up, PLANE.side)).toBeCloseTo(0, 9);
  expect(dot(PLANE.up, PLANE.near)).toBeCloseTo(0, 9);
});
test('an ember in orbit keeps its energy for minutes', () => {
  const far = RADIUS + 6;
  const body = { x: far, y: CENTRE[1], z: 0, vx: 0, vy: 0, vz: Math.sqrt(GROUND_PULL / far) * 1.08 };
  const first = energyOf(body, ground);
  let worst = 0;
  for (let i = 0; i < 120 * 240; i++) {
    leap(body, 1 / 120, ground);
    worst = Math.max(worst, Math.abs(energyOf(body, ground) / first - 1));
  }
  expect(worst).toBeLessThan(1e-3);
});
test('embers are capped, stay finite through a stall, and burn out', () => {
  const embers = createEmbers(Math.random);
  for (let i = 0; i < 100; i++) {
    embers.toss([0, 0.8, 6], [0, 1, 0], Math.random());
    embers.advance(i === 50 ? 9 : 1 / 60, placePlanets(i / 60));
  }
  expect(embers.list).toHaveLength(MOST_EMBERS);
  expect(embers.write(new Float32Array(MOST_EMBERS * TRAIL * 4)).every(Number.isFinite)).toBe(true);
  for (let i = 0; i < 60 * 30; i++) embers.advance(1 / 60, placePlanets(i / 60));
  expect(embers.list.some((ember) => ember.alive)).toBe(false);
});
test('some embers fall back and some go on round', () => {
  // A plain run of numbers from 0 to 1, so that the test is the same every time.
  let seed = 1;
  const embers = createEmbers(() => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; });
  let [fell, round] = [0, 0];
  for (let n = 0; n < 60; n++) {
    const ember = embers.toss([0, 0.8, 6], [0, 0.93, 0.37], 0.5);
    for (let i = 0; i < 60 * 12 && ember.alive; i++) embers.advance(1 / 60, placePlanets(0));
    if (ember.alive) round++;
    else fell++;
  }
  expect(fell).toBeGreaterThan(10);
  expect(round).toBeGreaterThan(5);
});

const run = (sun, seconds, heard) => {
  let gone = 0;
  let was = false;
  for (let i = 0; i < seconds * 60; i++) {
    const { front, size, shines, left, morning } = sun.advance(1 / 60, heard);
    for (const n of [front, size, shines, left, morning]) expect(Number.isFinite(n)).toBe(true);
    if (front >= 0 && !was) gone++;
    was = front >= 0;
  }
  return gone;
};
test('the sun goes on a drop, not before some music has been heard, and not twice running', () => {
  const sun = createSun();
  expect(run(sun, 6, { energy: 0.8, drop: 1 })).toBe(0);
  expect(run(sun, 40, { energy: 0.8, drop: 1 })).toBe(1);
  expect(run(sun, 40, { energy: 0.8, drop: 1 })).toBe(1);
});
test('music that is loud throughout and never drops sends the sun too, on a beat, now and then', () => {
  const sun = createSun();
  expect(run(sun, 40, { energy: 1 })).toBe(0);
  // It has swelled on all the while.
  expect(sun.state.size).toBeGreaterThan(1.6);
  // Ready to go, it waits a little for a beat.
  while (!(run(sun, 1 / 60, { energy: 1, beat: 1 }))) expect(sun.state.size).toBeLessThan(1.9);
  // The rest of its going, then two more in four minutes.
  run(sun, BLAST.lasts, { energy: 1, beat: 1 });
  expect(run(sun, 240, { energy: 1, beat: 1 })).toBe(2);
});
test('calm music never sends the sun', () => {
  expect(run(createSun(), 300, { energy: 0.4, beat: 1 })).toBe(0);
});
test('the sun swells and reddens with the energy, and is whole again after it goes', () => {
  const sun = createSun();
  run(sun, 30, { energy: 1, drop: 0 });
  expect(sun.state.size).toBeGreaterThan(1.5);
  expect(sun.state.heat).toBeGreaterThan(0.8);
  sun.go();
  run(sun, 2, { energy: 0 });
  expect(sun.state.size).toBeLessThan(0.3);
  expect(sun.state.front).toBeGreaterThan(BLAST.fast);
  run(sun, 60, { energy: 0 });
  expect(sun.state.size).toBeCloseTo(1, 1);
  expect(sun.state.shines).toBe(1);
  expect(sun.state.front).toBe(-1);
});
