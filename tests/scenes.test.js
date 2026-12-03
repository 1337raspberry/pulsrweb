import { expect, test } from 'vitest';
import { OBJECTS, SETTINGS, allowed, decode, defaults, encode, fitted, inUse } from '../src/settings.js';
import { SLOTS } from '../src/looks/index.js';
import { dropper } from '../src/looks/lib/object-kit.js';
import { duneAt } from '../src/looks/scene/dunes.js';

test('the registries', () => {
  expect(SLOTS.scene[0].name).toBe('none');
  expect(SLOTS.scene.map((e) => e.name)).toEqual(['none', 'sea', 'hills', 'dunes']);
  expect(OBJECTS).toEqual(['ducks', 'balls', 'cubes', 'torus', 'tubecube', 'cones', 'columns', 'palms', 'islands', 'trees', 'worms', 'sparks']);
  // An object is a setting of its own name, so the names must not meet.
  const names = SETTINGS.map((s) => s.name);
  expect(new Set(names).size).toBe(names.length);
});
test('every name a scene lists is in the registry', () => {
  const lists = { shapes: 'shape', lines: 'line', backdrops: 'backdrop', filters: 'filter', objects: 'object' };
  for (const scene of SLOTS.scene) for (const [list, slot] of Object.entries(lists)) {
    for (const name of scene[list] ?? []) expect(SLOTS[slot].map((e) => e.name), `${scene.name} ${list}`).toContain(name);
  }
});
test('what a scene takes', () => {
  expect(allowed({ scene: 'none' }, 'shape')).toBeNull();
  expect(allowed({ scene: 'sea' }, 'line')).toEqual(['mercury', 'petrol']);
  expect(allowed({ scene: 'sea' }, 'filter')).toBeNull();
  expect(allowed({ scene: 'sea' }, 'tint')).toBeNull();
  const sea = fitted({ ...defaults('immersive'), scene: 'sea', shape: 'galaxy', line: 'zap', backdrop: 'studio' });
  expect([sea.shape, sea.line, sea.backdrop]).toEqual(['flat', 'mercury', 'plain']);
  const kept = fitted({ ...defaults('immersive'), scene: 'sea', line: 'petrol', backdrop: 'dusk' });
  expect([kept.line, kept.backdrop]).toEqual(['petrol', 'dusk']);
  expect(fitted({ ...defaults(), shape: 'galaxy' }).shape).toBe('galaxy');
  expect(allowed({ scene: 'hills' }, 'line')).toEqual(['turf']);
  const hills = fitted({ ...defaults('bathtime'), scene: 'hills' });
  expect([hills.shape, hills.line, hills.backdrop]).toEqual(['flat', 'turf', 'dusk']);
  expect(allowed({ scene: 'dunes' }, 'line')).toEqual(['sand']);
  const dunes = fitted({ ...defaults('bliss'), scene: 'dunes' });
  expect([dunes.shape, dunes.line, dunes.backdrop]).toEqual(['flat', 'sand', 'summer']);
});
test('what is in use', () => {
  const base = defaults('immersive');
  expect(inUse({ ...base, scene: 'none' }, 'ducks')).toBe(false);
  // Sparks are for the ridge on its own, and no scene takes them; what stands or floats
  // in a scene needs one.
  expect(inUse({ ...base, scene: 'none' }, 'sparks')).toBe(true);
  expect(inUse({ ...base, scene: 'sea', shape: 'flat' }, 'sparks')).toBe(false);
  expect(inUse({ ...base, scene: 'hills', shape: 'flat' }, 'sparks')).toBe(false);
  expect(inUse({ ...base, scene: 'none' }, 'torus')).toBe(false);
  expect(inUse({ ...base, scene: 'sea', shape: 'flat' }, 'torus')).toBe(true);
  // Each scene has scenery of its own.
  expect(inUse({ ...base, scene: 'hills', shape: 'flat' }, 'trees')).toBe(true);
  expect(inUse({ ...base, scene: 'sea', shape: 'flat' }, 'trees')).toBe(false);
  expect(inUse({ ...base, scene: 'dunes', shape: 'flat' }, 'worms')).toBe(true);
  expect(inUse({ ...base, scene: 'hills', shape: 'flat' }, 'worms')).toBe(false);
  expect(inUse({ ...base, scene: 'dunes', shape: 'flat' }, 'trees')).toBe(false);
  expect(inUse({ ...base, scene: 'hills', shape: 'flat' }, 'ducks')).toBe(false);
  expect(inUse({ ...base, scene: 'none' }, 'backdrop')).toBe(true);
  expect(inUse({ ...base, scene: 'sea', shape: 'flat' }, 'backdrop')).toBe(true);
});
test('the things in bathtime are in use on the flat ridge, and not on a shape with no faces', () => {
  expect(inUse({ ...defaults('bathtime') }, 'ducks')).toBe(true);
  expect(inUse({ ...defaults('bathtime') }, 'balls')).toBe(true);
  expect(inUse({ ...defaults('bathtime'), shape: 'galaxy' }, 'ducks')).toBe(false);
});
test('links', () => {
  expect(decode('scene=sea&shape=galaxy&line=zap&ducks=5').values).toEqual({ scene: 'sea', ducks: 5 });
  expect(decode('scene=nonsense&ducks=99').values).toEqual({ ducks: 8 });
  expect(decode('shape=galaxy&ducks=3').values).toEqual({ shape: 'galaxy', ducks: 3 });
  expect(encode({ ...defaults(), scene: 'sea', ducks: 5 })).toBe('scene=sea&ducks=5');
});

// A stand-in for what an object entry is handed: a level surface 16 wide, and the sound's
// signals, which the test moves by hand.
const handed = () => ({
  signals: { peakAt: { value: 0.5 }, beat: { value: 0 } },
  ridge: { WIDTH: 16, wide: { value: 1 } },
  surface: { reach: () => ({ near: 1.5, far: -19 }), heightOn: () => 0 },
  rules: { ground: 0 },
});
const bodyOf = () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, q: [0, 0, 0, 1], live: true, sunk: false });
const run = (frame, seconds, dt = 0.05) => {
  for (let t = 0; t < seconds - 1e-9; t += dt) frame({ dt });
};

test('the dropper drops one thing at a time, on a beat or after a while without one', () => {
  const o = handed();
  const items = [{ body: bodyOf() }, { body: bodyOf() }, { body: bodyOf() }];
  const frame = dropper(o, items);
  // Everything waits to be dropped, frozen out of the world.
  expect(items.every((item) => item.body.sunk && item.shown === 0)).toBe(true);
  run(frame, 2.3);
  expect(items.filter((item) => !item.body.sunk)).toHaveLength(0);
  run(frame, 0.2);
  const dropped = items.filter((item) => !item.body.sunk);
  expect(dropped).toHaveLength(1);
  expect(dropped[0].body.y).toBeGreaterThanOrEqual(9);
  expect(dropped[0].body.z).toBeLessThan(1.5);
  expect(dropped[0].body.z).toBeGreaterThan(-19);
  // A beat drops the next, but never sooner than the gap after the last.
  o.signals.beat.value = 1;
  run(frame, 0.5);
  expect(items.filter((item) => !item.body.sunk)).toHaveLength(1);
  run(frame, 0.2);
  expect(items.filter((item) => !item.body.sunk)).toHaveLength(2);
  frame({ dt: 0.05 });
  expect(items.every((item) => item.shown === (item.body.sunk ? 0 : 1))).toBe(true);
});

test('the dropper drops where the scene says, if it says', () => {
  const o = { ...handed(), rules: { ground: 0, drop: { from: 0.1, depth: 0.1 } } };
  const items = Array.from({ length: 8 }, () => ({ body: bodyOf() }));
  const frame = dropper(o, items, { every: 0.5, gap: 0.1 });
  run(frame, 6);
  const dropped = items.filter((item) => !item.body.sunk);
  expect(dropped.length).toBeGreaterThan(4);
  // The stand-in's ridge runs from 1.5 back to -19.
  for (const { body } of dropped) {
    expect(body.z).toBeLessThanOrEqual(1.5 - 20.5 * 0.1);
    expect(body.z).toBeGreaterThanOrEqual(1.5 - 20.5 * 0.2);
  }
});

test('the dropper sends back up what is lost, and shrinks out what has rested longest', () => {
  const o = handed();
  const items = [{ body: bodyOf() }, { body: bodyOf() }];
  const frame = dropper(o, items, { every: 1, gap: 0.5, stay: 3 });
  run(frame, 2.2);
  expect(items.every((item) => !item.body.sunk)).toBe(true);
  // Lost below the ground, or gone under the liquid: it waits to be dropped again.
  items[0].body.y = -10;
  frame({ dt: 0.05 });
  expect(items[0].body.sunk).toBe(true);
  run(frame, 1);
  expect(items[0].body.sunk).toBe(false);
  // Both come to rest; once one has rested for long enough, the next drop with nothing
  // waiting shrinks it out of the scene, and it waits its turn again.
  for (const item of items) item.body.y = 0.5;
  let waited = 0;
  let leaving = [];
  while (!leaving.length && waited < 5) {
    frame({ dt: 0.05 });
    waited += 0.05;
    leaving = items.filter((item) => item.shown < 1 && !item.body.sunk);
  }
  // The second has been down since before the first came back up, so it has rested longer.
  expect(leaving).toEqual([items[1]]);
  expect(waited).toBeGreaterThan(1.5);
  run(frame, 0.45);
  expect(items[1].body.sunk).toBe(true);
  expect(items[1].shown).toBe(0);
});

test('the dropper leaves alone what is not shown', () => {
  const items = [{ body: bodyOf() }];
  const frame = dropper(handed(), items);
  items[0].body.live = false;
  run(frame, 5);
  expect(items[0].body.sunk).toBe(true);
  expect(items[0].shown).toBe(0);
});

test('the hills draw what lies on the lawn to a place inside the ridge, the sea draws nothing', () => {
  const reach = { left: -8, right: 8, near: 2, far: -70 };
  const hills = SLOTS.scene.find((e) => e.name === 'hills');
  const to = hills.rules.pull(reach);
  expect(to.x).toBe(0);
  expect(to.z).toBeLessThan(0);
  expect(to.z).toBeGreaterThan(reach.far / 2);
  expect(to.by).toBeGreaterThan(0);
  expect(to.within).toBeGreaterThan(0);
  // And things are dropped over the ridge's front, nearer than the sea drops them.
  expect(hills.rules.drop.from + hills.rules.drop.depth).toBeLessThan(0.3);
  expect(SLOTS.scene.find((e) => e.name === 'sea').rules.pull).toBeUndefined();
});

test('the dunes are level where the ridge stands and rise beyond it, and keep the land\'s rules', () => {
  const dunes = SLOTS.scene.find((e) => e.name === 'dunes');
  for (const [x, z] of [[0, 0], [0, -150], [-20, -70], [20, 10]]) expect(duneAt(x, z)).toBe(dunes.rules.ground);
  expect(duneAt(-250, -300)).toBeGreaterThan(20);
  for (const [x, z] of [[4000, -4000], [-900, 60], [35, -400]]) {
    expect(Number.isFinite(duneAt(x, z))).toBe(true);
    expect(duneAt(x, z)).toBeGreaterThanOrEqual(dunes.rules.ground);
  }
  expect(dunes.rules.liquid).toBe(false);
  expect(dunes.rules.pull({ left: -8, right: 8, near: 2, far: -70 }).by).toBeGreaterThan(0);
});
