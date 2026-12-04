import { expect, test } from 'vitest';
import { OBJECTS, SETTINGS, allowed, decode, defaults, encode, fitted, inUse } from '../src/settings.js';
import { SLOTS } from '../src/looks/index.js';
import { dropper } from '../src/looks/lib/object-kit.js';
import { duneAt } from '../src/looks/scene/dunes.js';
import { moonAt } from '../src/looks/scene/moon.js';

test('the registries', () => {
  expect(SLOTS.scene[0].name).toBe('none');
  expect(SLOTS.scene.map((e) => e.name)).toEqual(['none', 'sea', 'hills', 'dunes', 'vapor', 'moon']);
  expect(OBJECTS).toEqual(['ducks', 'balls', 'cubes', 'torus', 'tubecube', 'cones', 'columns', 'palms', 'islands', 'trees', 'worms', 'teapots', 'prisms', 'busts', 'ships', 'landers', 'sparks']);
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
  expect(allowed({ scene: 'vapor' }, 'line')).toEqual(['tiles']);
  const vapor = fitted({ ...defaults('immersive'), scene: 'vapor', shape: 'galaxy', line: 'zap', backdrop: 'studio' });
  expect([vapor.shape, vapor.line, vapor.backdrop]).toEqual(['flat', 'tiles', 'retrosun']);
  expect(allowed({ scene: 'moon' }, 'line')).toEqual(['dust']);
  const moon = fitted({ ...defaults('immersive'), scene: 'moon', shape: 'galaxy', line: 'zap', backdrop: 'studio' });
  expect([moon.shape, moon.line, moon.backdrop]).toEqual(['flat', 'dust', 'earthrise']);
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
  for (const name of ['teapots', 'prisms', 'busts']) {
    expect(inUse({ ...base, scene: 'vapor', shape: 'flat' }, name)).toBe(true);
    expect(inUse({ ...base, scene: 'sea', shape: 'flat' }, name)).toBe(false);
  }
  for (const name of ['ships', 'landers']) {
    expect(inUse({ ...base, scene: 'moon', shape: 'flat' }, name)).toBe(true);
    expect(inUse({ ...base, scene: 'hills', shape: 'flat' }, name)).toBe(false);
  }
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

test('the dropper shrinks out what has strayed to the back or the side, where the scene says', () => {
  const o = { ...handed(), surface: { reach: () => ({ near: 0, far: -20, left: -8, right: 8 }), heightOn: () => 0 }, rules: { ground: 0, drop: { from: 0.1, depth: 0.1 }, strays: { back: 0.5, side: 0.75, after: 2 } } };
  const items = [{ body: bodyOf() }, { body: bodyOf() }, { body: bodyOf() }];
  const frame = dropper(o, items, { every: 1, gap: 0.5, stay: 60 });
  run(frame, 3.2);
  expect(items.every((item) => !item.body.sunk)).toBe(true);
  // All three keep moving, so none is at rest: one in among the peaks, one carried to the
  // back and one thrown out to the side.
  const hold = () => {
    Object.assign(items[0].body, { x: 0, y: 0.5, z: -4, vx: 5 });
    Object.assign(items[1].body, { x: 0, y: 0.5, z: -15, vx: 5 });
    Object.assign(items[2].body, { x: 7, y: 0.5, z: -4, vx: 5 });
  };
  const left = new Set();
  for (let t = 0; t < 8; t += 0.05) {
    hold();
    frame({ dt: 0.05 });
    // Not before it has strayed for long enough.
    if (t < 1.9) expect(items.every((item) => item.shown === 1)).toBe(true);
    for (const item of items) if (item.shown < 1) left.add(item);
  }
  expect(left.has(items[0])).toBe(false);
  expect(left.has(items[1])).toBe(true);
  expect(left.has(items[2])).toBe(true);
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

test('the moon is level where the ridge stands, and things weigh less there than on the other lands', () => {
  const moon = SLOTS.scene.find((e) => e.name === 'moon');
  const hills = SLOTS.scene.find((e) => e.name === 'hills');
  for (const [x, z] of [[0, 0], [0, -150], [-20, -70], [20, 10]]) expect(moonAt(x, z)).toBe(moon.rules.ground);
  // Beyond the plain the ground both rises and falls: there are craters in it.
  const heights = [];
  for (let x = -1500; x <= 1500; x += 50) for (let z = -1500; z <= 600; z += 50) heights.push(moonAt(x, z));
  expect(Math.max(...heights)).toBeGreaterThan(40);
  expect(Math.min(...heights)).toBeLessThan(-10);
  expect(heights.every(Number.isFinite)).toBe(true);
  expect(moon.rules.liquid).toBe(false);
  expect(moon.rules.gravity).toBeLessThan(hills.rules.gravity / 2);
  // The pull that draws things back in is as much weaker as they are lighter.
  const reach = { left: -8, right: 8, near: 2, far: -70 };
  expect(moon.rules.pull(reach).by / hills.rules.pull(reach).by).toBeCloseTo(moon.rules.gravity / hills.rules.gravity, 5);
  expect(moon.rules.pull(reach).aloft).toBe(true);
  expect(moon.objects).toEqual(expect.arrayContaining(['balls', 'ships', 'landers']));
});

test('the floor of vapor is solid and level, and keeps the land\'s rules', () => {
  const vapor = SLOTS.scene.find((e) => e.name === 'vapor');
  expect(vapor.rules.liquid).toBe(false);
  expect(vapor.rules.ground).toBe(0);
  expect(vapor.rules.pull({ left: -8, right: 8, near: 2, far: -70 }).by).toBeGreaterThan(0);
  // The pull reaches what is in the air, and what strays to the back or the side is dropped again.
  expect(vapor.rules.pull({ left: -8, right: 8, near: 2, far: -70 }).aloft).toBe(true);
  expect(vapor.rules.strays).toMatchObject({ back: expect.any(Number), side: expect.any(Number), after: expect.any(Number) });
  expect(vapor.objects).toEqual(expect.arrayContaining(['balls', 'teapots', 'prisms', 'busts']));
});
