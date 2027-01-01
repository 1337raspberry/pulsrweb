import { readFileSync, readdirSync } from 'node:fs';
import { expect, test, vi } from 'vitest';
import { anyPreset, FINISHES, PANEL_LEFT_OUT, ROLLED, ROLLED_WILD, ROLL_MOST, WALLED, WASHED_OUT, roll, rollPanel, rollView } from '../src/roll.js';
import { PRESET_GROUPS } from '../src/settings.js';
import { OBJECTS, PRESET_COLOURS, SCENE_LINES, SETTINGS, UNLISTED, defaults, fitted } from '../src/settings.js';
import { SLOTS } from '../src/looks/index.js';
import { PALETTES, findGradient, findPalette, isLight } from '../src/palettes.js';
import { LISTED, listedAs } from '../src/looks/manifest.js';
import { distanceFor, poseToPosition, roamedPose } from '../src/scene/view-math.js';

// The presets that a roll into some scenes starts from, in place of a plain one, and what it
// leaves as that preset has it.
const STAGED_BY = { minidisc: 'md', coldstart: 'bios', campsite: 'marshmallow', nave: 'vespers' };
const KEPT = ['rows', 'spacing', 'span'];

// The shapes that draw in place of the ridge, which a roll lands on only in their own presets.
const IN_PLACE = LISTED.shape.filter((entry) => entry.ridge === false).map((entry) => entry.name);

const byName = Object.fromEntries(SETTINGS.map((s) => [s.name, s]));

// These tests roll thousands of looks to check the shares, and on a shared CI runner
// one can take longer than the default limit of 5 s.
vi.setConfig({ testTimeout: 30_000 });

// A repeatable stand-in for Math.random (mulberry32).
function seeded(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A look put together, passing over the rolls that are a preset as it is.
const together = (random, ...rest) => {
  let look = roll(random, ...rest);
  while (look.whole) look = roll(random, ...rest);
  return look;
};

const many = (count, seed = 1) => {
  const random = seeded(seed);
  return Array.from({ length: count }, () => together(random));
};

test('a roll sets the look and the colours, and nothing else', () => {
  expect(ROLLED).toEqual(['preset', 'scene', 'shape', 'line', 'tint', 'backdrop', 'filter', 'filter2', 'palette', 'colours', 'peak', 'speed', 'rows', ...OBJECTS]);
  for (const look of many(200)) expect(Object.keys(look)).toEqual(ROLLED);
  // Of the sliders only the three main ones move: none of those under `more`, and how the
  // ridge answers the music above all.
  for (const s of SETTINGS) if (s.group === 'more') expect(ROLLED, s.name).not.toContain(s.name);
  for (const name of ['gamma', 'floorCut', 'gain', 'attack', 'decay']) expect(ROLLED).not.toContain(name);
  expect(ROLLED).not.toContain('flow');
  expect(ROLLED[0]).toBe('preset');
  expect(ROLLED.indexOf('palette')).toBeLessThan(ROLLED.indexOf('colours'));
});

test('every value rolled is one the options offer', () => {
  for (const look of many(500)) {
    for (const name of ['shape', 'line', 'tint', 'backdrop', 'filter', 'filter2', 'palette']) {
      expect(byName[name].choices, `${name} ${look[name]}`).toContain(look[name]);
    }
    expect(findPalette(look.palette).gradients.map((g) => g.name)).toContain(look.colours);
  }
});

// Where an entry that is at `home` in one place may be rolled: the scenes of the presets that
// have it.
const OWN = byName.preset.choices.map((preset) => defaults(preset));
const homesOf = (setting, name) => new Set(OWN.filter((look) => look[setting] === name).map((look) => look.scene));

test('an entry made for one preset or scene is rolled only there', () => {
  const kept = { line: LISTED.line, backdrop: LISTED.backdrop, filter: LISTED.filter, filter2: LISTED.filter };
  for (const wild of [false, true]) {
    const random = seeded(37);
    const seen = new Set();
    for (let i = 0; i < 12000; i++) {
      const look = together(random, wild);
      if (IN_PLACE.includes(look.shape)) expect([wild, look.shape]).toEqual([true, defaults(look.preset).shape]);
      for (const [setting, entries] of Object.entries(kept)) {
        if (!entries.find((entry) => entry.name === look[setting]).home) continue;
        // One made for a picture with no scene goes with that picture.
        if (IN_PLACE.includes(look.shape) && defaults(look.preset)[setting] === look[setting]) continue;
        expect(look.scene, look[setting]).not.toBe('none');
        expect(homesOf(setting, look[setting]).has(look.scene), `${look[setting]} in ${look.scene}`).toBe(true);
        if (setting === 'line') seen.add(look.line);
      }
    }
    // The lines made for a scene all turn up in it.
    const scenic = LISTED.line.filter((entry) => entry.home && !homesOf('line', entry.name).has('none')).map((entry) => entry.name);
    expect([...seen].sort(), `${wild}`).toEqual(scenic.sort());
  }
  // One that is held is held all the same.
  expect(roll(seeded(1), true, { scene: 'none', line: 'obsidian' }).line).toBe('obsidian');
});

test('a filter that needs the ridge is never put over a shape that draws in its place', () => {
  const needing = LISTED.filter.filter((entry) => entry.needs === 'ridge').map((entry) => entry.name);
  expect(needing).toEqual(expect.arrayContaining(['deepend', 'pressrun', 'bonfire']));
  const random = seeded(43);
  const over = new Set();
  for (let i = 0; i < 12000; i++) {
    const look = roll(random);
    if (!IN_PLACE.includes(look.shape)) continue;
    expect(needing, look.preset).not.toContain(look.filter);
    expect(needing, look.preset).not.toContain(look.filter2);
    over.add(look.filter);
  }
  expect(over.size).toBeGreaterThan(20);
  // Held on such a shape, it is held; rolled round one, it is not.
  for (let i = 0; i < 500; i++) expect(needing).not.toContain(roll(random, true, { shape: 'hazard' }).filter);
});

test('washi, which needs a scene, is rolled only in one', () => {
  const random = seeded(45);
  let times = 0;
  for (let i = 0; i < 12000; i++) {
    const look = roll(random, i % 2 === 0);
    if (look.filter !== 'washi' && look.filter2 !== 'washi') continue;
    expect(look.scene).not.toBe('none');
    times++;
  }
  expect(times).toBeGreaterThan(5);
});

test('a second filter is a light one, and only over a first', () => {
  const looks = many(2000);
  for (const look of looks) {
    if (look.filter2 === 'none') continue;
    expect(['glowup', 'vignette', 'fringe', 'telly', 'tiltshift', 'spot']).toContain(look.filter2);
    expect(look.filter).not.toBe('none');
    expect(look.filter2).not.toBe(look.filter);
  }
  const share = looks.filter((look) => look.filter2 !== 'none').length / looks.length;
  expect(share).toBeGreaterThan(0.05);
  expect(share).toBeLessThan(0.25);
});

test('three rolls in four take a usual shape, which makes every shape about as likely', () => {
  const usual = ['barrel', 'canyon', 'flat', 'hallway', 'joyride', 'puddle', 'radar', 'rollup', 'sandwich', 'smallworld', 'twirl', 'vinyl', 'wormhole'];
  // Both kinds are there to roll from, and every usual shape is a real one.
  for (const name of usual) expect(byName.shape.choices, name).toContain(name);
  // The shapes made for one preset are never rolled.
  const rolled = byName.shape.choices.filter((name) => !IN_PLACE.includes(name));
  const strange = rolled.filter((name) => !usual.includes(name));
  expect(strange.length).toBeGreaterThan(0);
  // A scene takes the shapes it lists, so the shares hold for the rolls with none.
  const looks = many(10000).filter((look) => look.scene === 'none');
  const share = (names) => looks.filter((look) => names.includes(look.shape)).length / looks.length;
  expect(share(usual)).toBeGreaterThan(0.72);
  expect(share(usual)).toBeLessThan(0.8);
  // Within its kind no shape is favoured: the flat one is one usual shape among the rest.
  for (const [names, all] of [[usual, 0.76], [strange, 0.24]]) {
    for (const name of names) {
      expect(share([name]), name).toBeGreaterThan(all / names.length - 0.012);
      expect(share([name]), name).toBeLessThan(all / names.length + 0.012);
    }
  }
  // No shape comes up much more often than any other.
  expect(share(IN_PLACE)).toBe(0);
  const shares = rolled.map((name) => share([name]));
  expect(Math.max(...shares) / Math.min(...shares)).toBeLessThan(1.6);
});

test('about half the rolls go unfiltered, and fewer keep a plain backdrop or tint', () => {
  const looks = many(4000);
  const share = (name, value) => looks.filter((look) => look[name] === value).length / looks.length;
  expect(share('filter', 'none')).toBeGreaterThan(0.4);
  expect(share('filter', 'none')).toBeLessThan(0.6);
  expect(share('backdrop', 'plain')).toBeGreaterThan(0.3);
  expect(share('backdrop', 'plain')).toBeLessThan(0.5);
  // A quarter leave the palette untinted.
  expect(share('tint', 'none')).toBeGreaterThan(0.18);
  expect(share('tint', 'none')).toBeLessThan(0.32);
});

test('every entry that is not kept out turns up', () => {
  // Many of them, as a backdrop that only one scene takes comes up about once in 5000.
  const looks = many(20000);
  for (const name of ['shape', 'line', 'tint', 'backdrop', 'filter']) {
    const seen = new Set(looks.map((look) => look[name]));
    // An entry made for a preset with no scene is left to that preset.
    const out = name === 'shape' ? IN_PLACE : LISTED[name].filter((entry) => entry.home && homesOf(name, entry.name).has('none')).map((entry) => entry.name);
    const kept = byName[name].choices.filter((choice) => !out.includes(choice));
    expect([...seen].sort(), name).toEqual([...kept].sort());
  }
  expect(new Set(looks.map((look) => look.palette)).size).toBe(byName.palette.choices.length);
});

test('the same run of numbers rolls the same looks, and the top of the range is safe', () => {
  expect(many(20, 7)).toEqual(many(20, 7));
  expect(many(20, 7)).not.toEqual(many(20, 8));
  const look = roll(() => 0.9999999999999999);
  for (const name of ROLLED.slice(0, 9)) expect(look[name], name).toEqual(expect.any(String));
  expect(Object.keys(roll(() => 0.5))).toEqual(ROLLED);
  expect(roll(() => 0).whole).toBe(true);
});

test('a roll starts from one of the three plain presets, the immersive one three times in four', () => {
  // But for a roll into a scene that is laid out by a preset of its own.
  const looks = many(4000).filter((look) => !Object.hasOwn(STAGED_BY, look.scene));
  for (const preset of ['division', 'immersive', 'closeup']) {
    const share = looks.filter((look) => look.preset === preset).length / looks.length;
    const [low, high] = preset === 'immersive' ? [0.71, 0.79] : [0.095, 0.155];
    expect(share, preset).toBeGreaterThan(low);
    expect(share, preset).toBeLessThan(high);
    // None of them is a whole look, which would bring colours of its own.
    expect(PRESET_COLOURS[preset], preset).toBeUndefined();
    for (const name of ['shape', 'line', 'tint', 'backdrop', 'filter', 'filter2']) {
      expect(defaults(preset)[name], `${preset} ${name}`).toBe(defaults()[name]);
    }
  }
  expect(new Set(looks.map((look) => look.preset)).size).toBe(3);
});

test('the three sliders stay near what the rolled preset gives them', () => {
  {
    for (const look of many(3000, 3)) {
      const preset = look.preset;
      const base = defaults(preset);
      // Half a step of slack for landing on the slider's own steps.
      expect(look.peak, preset).toBeGreaterThanOrEqual(Math.max(0.05, base.peak * 0.85 - 0.005));
      expect(look.peak, preset).toBeLessThanOrEqual(base.peak * 1.25 + 0.005);
      expect(look.speed, preset).toBeGreaterThanOrEqual(Math.max(2, base.speed * 0.4 - 0.5));
      expect(look.speed, preset).toBeLessThanOrEqual(base.speed * 1.2 + 0.5);
      // Where the rows are the scene itself there are as many as its own preset has.
      const own = Object.hasOwn(STAGED_BY, look.scene);
      if (own) expect(look.rows).toBe(base.rows);
      expect(look.rows, preset).toBeGreaterThanOrEqual(Math.max(10, base.rows * 0.5 - 0.5));
      if (!own) expect(look.rows, preset).toBeLessThanOrEqual(Math.min(120, base.rows * 1.5 + 0.5));
      expect(Number.isInteger(look.speed) && Number.isInteger(look.rows), preset).toBe(true);
      expect(look.peak, preset).toBe(Number(look.peak.toFixed(2)));
    }
  }
});

test('the sliders do move, to both sides of the preset’s value', () => {
  const base = defaults('immersive');
  const looks = many(1500).filter((look) => look.preset === 'immersive');
  for (const name of ['peak', 'speed', 'rows']) {
    expect(looks.some((look) => look[name] < base[name]), name).toBe(true);
    expect(looks.some((look) => look[name] > base[name]), name).toBe(true);
  }
  // Slower more often than faster.
  expect(looks.filter((look) => look.speed < base.speed).length).toBeGreaterThan(looks.length * 0.6);
  expect(Math.max(...looks.map((look) => look.speed))).toBeLessThanOrEqual(36);
});

test('a scene laid out by a preset of its own is rolled from it, and no other scene is', () => {
  for (const wild of [false, true]) {
    const random = seeded(31);
    for (const [scene, preset] of Object.entries(STAGED_BY)) {
      const base = defaults(preset);
      expect(base.scene).toBe(scene);
      for (let i = 0; i < 100; i++) {
        const look = together(random, wild, { scene });
        expect(look.preset).toBe(preset);
        for (const name of KEPT) if (name in look) expect(look[name], `${scene} ${name}`).toBe(base[name]);
        if (wild) expect(look.flow, scene).toBe(base.flow);
      }
    }
  }
  for (const look of many(4000)) if (!Object.hasOwn(STAGED_BY, look.scene)) expect(['immersive', 'closeup', 'division']).toContain(look.preset);
});

test('a scene in light colours is never rolled with a filter that washes it out', () => {
  const lit = (look) => isLight(findGradient(findPalette(look.palette), look.colours));
  for (const name of WASHED_OUT) expect(byName.filter.choices).toContain(name);
  for (const wild of [false, true]) {
    const random = seeded(41);
    const elsewhere = new Set();
    for (let i = 0; i < 12000; i++) {
      const look = roll(random, wild);
      const scenic = look.scene !== 'none' && look.scene !== 'highway';
      for (const filter of [look.filter, look.filter2]) {
        if (!WASHED_OUT.includes(filter)) continue;
        expect(scenic && lit(look), `${look.scene} ${look.colours} ${filter}`).toBe(false);
        elsewhere.add(filter);
      }
    }
    // They still come up where they work.
    expect([...elsewhere].sort()).toEqual([...WASHED_OUT].sort());
    // Colours that are held are the ones that count.
    for (let i = 0; i < 1000; i++) {
      const look = roll(random, wild, { scene: 'haar', palette: 'catppuccin', colours: 'latte blue-pink' });
      expect(WASHED_OUT).not.toContain(look.filter);
      expect(WASHED_OUT).not.toContain(look.filter2);
    }
  }
});

test('every palette is plainly light or plainly dark', () => {
  const kinds = PALETTES.flatMap((palette) => palette.gradients).map((gradient) => [gradient.name, isLight(gradient)]);
  for (const [name, light] of kinds) if (/^(latte|light|mocha)\b/.test(name)) expect(light, name).toBe(!name.startsWith('mocha'));
  expect(kinds.some(([, light]) => light)).toBe(true);
});

const manyWild = (count, seed = 1) => {
  const random = seeded(seed);
  return Array.from({ length: count }, () => roll(random, true));
};
// What sets how the ridge answers the music.
const REACTIVITY = ['gamma', 'floorCut', 'gain', 'attack', 'decay'];

test('a wild roll sets the look, the shape, the depth and the lens, and never the music reactivity', () => {
  expect(ROLLED_WILD.slice(0, ROLLED.length)).toEqual(ROLLED);
  for (const look of manyWild(200)) expect(Object.keys(look)).toEqual(ROLLED_WILD);
  for (const name of REACTIVITY) expect(ROLLED_WILD, name).not.toContain(name);
  for (const s of SETTINGS) {
    if (s.folder === 'music reactivity' || s.folder === 'cover' || s.sticky) expect(ROLLED_WILD, s.name).not.toContain(s.name);
    if (s.kind === 'number' && ['shape', 'depth', 'camera'].includes(s.folder)) expect(ROLLED_WILD, s.name).toContain(s.name);
  }
  expect(ROLLED_WILD).toEqual(expect.arrayContaining(['flow', 'rising', 'tilt', 'fov', 'lineWidth', 'spacing']));
  expect(ROLLED_WILD).not.toContain('drift');
});

test('every value of a wild roll is one the options allow', () => {
  for (const look of manyWild(1500)) {
    for (const name of ROLLED_WILD) {
      const s = byName[name];
      if (s.kind === 'number') {
        expect(look[name], name).toBeGreaterThanOrEqual(s.min);
        expect(look[name], name).toBeLessThanOrEqual(s.max);
        // On one of the slider's own steps.
        expect(Math.abs(look[name] / s.step - Math.round(look[name] / s.step)), `${name} ${look[name]}`).toBeLessThan(1e-6);
      } else if (s.kind === 'boolean') {
        expect(look[name], name).toEqual(expect.any(Boolean));
      } else if (name === 'colours') {
        expect(findPalette(look.palette).gradients.map((g) => g.name)).toContain(look.colours);
      } else {
        // A look put together stands on a preset that is not listed but opens from a link.
        expect(name === 'preset' ? [...s.choices, ...UNLISTED] : s.choices, `${name} ${look[name]}`).toContain(look[name]);
      }
    }
    if (look.filter !== 'none') expect(look.filter2).not.toBe(look.filter);
  }
});

test('a wild roll reaches the whole of every slider, yet leaves most near the preset', () => {
  // Many of them, as the last twentieth of a slider that most presets have at its other end comes up
  // only a few times in a thousand.
  const looks = manyWild(15000, 2);
  for (const name of ROLLED_WILD) {
    const s = byName[name];
    if (s.kind !== 'number') continue;
    // A scene laid out by a preset of its own keeps its rows as that has them.
    const seen = looks.filter((look) => !Object.hasOwn(STAGED_BY, look.scene) || !KEPT.includes(name)).map((look) => look[name]);
    // A roll stops short of the top of a slider it is kept from the whole of.
    const most = ROLL_MOST[name] ?? s.max;
    const reach = most - s.min;
    expect(Math.min(...seen), name).toBeLessThanOrEqual(s.min + reach * 0.05);
    expect(Math.max(...seen), name).toBeGreaterThanOrEqual(most - reach * 0.05);
    expect(Math.max(...seen), name).toBeLessThanOrEqual(most);
    // More than half land within a quarter of the slider of where the rolled preset has it.
    const near = looks.filter((look) => Math.abs(look[name] - defaults(look.preset)[name]) <= reach * 0.25).length;
    expect(near / looks.length, name).toBeGreaterThan(0.5);
  }
});

test('a wild roll puts any entry in any slot, with no leaning to the plain ones', () => {
  const looks = manyWild(6000);
  const share = (name, value, among = looks) => among.filter((look) => look[name] === value).length / among.length;
  // A scene takes the shapes and skies it lists, so these hold for the rolls with none.
  // So do the pictures that draw in place of the ridge, whose slots are mostly their own.
  const plain = looks.filter((look) => look.scene === 'none' && !IN_PLACE.includes(look.shape));
  expect(share('shape', 'flat', plain)).toBeLessThan(0.15);
  expect(share('filter', 'none', plain)).toBeLessThan(0.1);
  expect(share('backdrop', 'plain', plain)).toBeLessThan(0.12);
  // Two heavy filters at once can come up, as a plain roll never allows.
  expect(looks.some((look) => look.filter !== 'none' && look.filter2 !== 'none' && ![look.filter, look.filter2].some((name) => FINISHES.includes(name)))).toBe(true);
  expect(new Set(looks.map((look) => look.filter2)).size).toBe(byName.filter.choices.filter((choice) => !['plotarea', 'teletext'].includes(choice)).length);
  // A picture in place of the ridge keeps its own flow.
  const ridged = looks.filter((look) => !IN_PLACE.includes(look.shape));
  expect(share('flow', 'towards live', ridged)).toBeGreaterThan(0.28);
  expect(share('flow', 'towards live', ridged)).toBeLessThan(0.39);
  expect(share('rising', true)).toBeGreaterThan(0.45);
  expect(share('rising', true)).toBeLessThan(0.55);
});

test('some wild rolls land on a picture that draws in place of the ridge, and leave it whole', () => {
  const pictures = byName.preset.choices.filter((name) => IN_PLACE.includes(defaults(name).shape));
  for (const flat of [false, true]) {
    const random = seeded(19);
    const looks = Array.from({ length: 6000 }, () => roll(random, true, {}, { flat }));
    const landed = looks.filter((look) => IN_PLACE.includes(look.shape));
    expect(landed.length / looks.length).toBeGreaterThan(0.14);
    expect(landed.length / looks.length).toBeLessThan(0.2);
    expect(new Set(landed.map((look) => look.preset))).toEqual(new Set(pictures));
    for (const look of landed) {
      const own = defaults(look.preset);
      // Its shape, what it hears and the slots that change nothing there stay as the preset has them.
      const kept = ['shape', 'line', 'tint', 'spread', 'smooth', 'grain', 'noise', 'edgeTaper', 'flow'];
      if (listedAs('shape', look.shape).page) kept.push('backdrop');
      for (const name of kept) expect(look[name], `${look.preset} ${name}`).toBe(own[name]);
      expect(look.scene).toBe('none');
      expect(fitted({ ...own, ...look })).toMatchObject(look);
    }
    // The colours and the filters are rolled like any other look's.
    expect(new Set(landed.map((look) => look.palette)).size).toBe(PALETTES.length);
    expect(new Set(landed.map((look) => look.filter)).size).toBeGreaterThan(20);
  }
  // None comes up where a held scene or shape is not its own.
  const random = seeded(20);
  for (let i = 0; i < 1000; i++) {
    expect(IN_PLACE).not.toContain(roll(random, true, { scene: 'sea' }).shape);
    expect(IN_PLACE).not.toContain(defaults(roll(random, true, { shape: 'mobius' }).preset).shape);
  }
});

test('a plain roll is as it was beside a wild one', () => {
  expect(Object.keys(together(seeded(5), false))).toEqual(ROLLED);
  expect(roll(seeded(5))).toEqual(roll(seeded(5), false));
  expect(manyWild(10, 4)).toEqual(manyWild(10, 4));
});

test('some rolls land in a scene, and stay within what it takes', () => {
  const random = seeded(7);
  const looks = Array.from({ length: 4000 }, () => together(random));
  const scenic = looks.filter((look) => look.scene !== 'none');
  expect(scenic.length / looks.length).toBeGreaterThan(0.15);
  expect(scenic.length / looks.length).toBeLessThan(0.25);
  for (const look of looks) {
    expect(fitted({ ...defaults(look.preset), ...look })).toMatchObject(look);
    for (const name of OBJECTS) {
      expect(Number.isInteger(look[name])).toBe(true);
      expect(look[name]).toBeGreaterThanOrEqual(0);
      expect(look[name]).toBeLessThanOrEqual(byName[name].max);
      if (!SLOTS.scene.find((entry) => entry.name === look.scene).objects?.includes(name)) expect(look[name]).toBe(0);
    }
  }
  expect(scenic.some((look) => OBJECTS.some((name) => look[name] > 0))).toBe(true);
  expect(scenic.some((look) => OBJECTS.every((name) => look[name] === 0))).toBe(true);
});
test('a roll respects what is locked', () => {
  const random = seeded(11);
  for (let i = 0; i < 500; i++) {
    expect(roll(random, false, { scene: 'sea' }).scene).toBe('sea');
    expect(roll(random, false, { scene: 'none' }).scene).toBe('none');
    expect(roll(random, true, { shape: 'mobius' }).scene).toBe('none');
    expect(roll(random, false, { line: 'petrol' }).scene).toMatch(/^(none|sea)$/);
  }
});

test('a panel is a plain roll with no scene, no objects and nothing that cannot be drawn twice', () => {
  const random = seeded(1);
  for (let i = 0; i < 300; i++) {
    const look = rollPanel(random, i % 3 === 0 ? { palette: 'nord', colours: 'frost', shape: 'bounce', scene: 'sea', balls: 3 } : {});
    expect(look.scene).toBe('none');
    for (const name of OBJECTS) expect(look[name]).toBe(0);
    for (const [slot, names] of Object.entries(PANEL_LEFT_OUT)) expect(names).not.toContain(look[slot]);
    if (i % 3 === 0) expect([look.palette, look.colours]).toEqual(['nord', 'frost']);
    // As the options would leave it: nothing in it is out of what its settings allow.
    const fit = fitted({ ...defaults(look.preset, look.palette), ...look });
    for (const name of Object.keys(look)) expect(fit[name], name).toEqual(look[name]);
  }
});

test('a panel leaves out every entry that keeps state at module level', () => {
  const kept = [];
  for (const slot of ['shape', 'line', 'tint', 'backdrop', 'filter']) {
    const folder = new URL(`../src/looks/${slot}/`, import.meta.url);
    for (const file of readdirSync(folder)) {
      if (!file.endsWith('.js') || file === 'index.js') continue;
      const source = readFileSync(new URL(file, folder), 'utf8');
      // A variable or a uniform of the module's own, a hook on the entry itself that is told
      // every frame or asked where the camera is to look.
      const own = /^let /m.test(source) || /^const \w+ = uniform(Array)?\(/m.test(source) || /^ {2}(frame|lead)\b/m.test(source);
      if (own) kept.push(`${slot} ${file.slice(0, -3)}`);
    }
  }
  expect(kept.sort()).toEqual(['line zap', 'shape bounce', 'tint chameleon']);
  for (const entry of kept) {
    const [slot, name] = entry.split(' ');
    expect(PANEL_LEFT_OUT[slot], entry).toContain(name);
  }
});

test('a panel never takes a scene\'s finish for its line, and still has lines enough', () => {
  expect(PANEL_LEFT_OUT.line).toEqual(expect.arrayContaining(SCENE_LINES));
  // Every name left out is an entry of its slot, and every slot keeps entries to roll.
  for (const [slot, names] of Object.entries(PANEL_LEFT_OUT)) {
    const all = SLOTS[slot].map((entry) => entry.name);
    for (const name of names) expect(all, `${slot} ${name}`).toContain(name);
    expect(all.filter((name) => !names.includes(name)).length, slot).toBeGreaterThan(5);
  }
  const random = seeded(12);
  const lines = new Map();
  for (let i = 0; i < 3000; i++) {
    // A held line that is left out is rolled afresh; one that is not is kept.
    const look = rollPanel(random, i % 10 === 0 ? { line: 'lava' } : i % 10 === 1 ? { line: 'neon' } : {});
    expect(PANEL_LEFT_OUT.line).not.toContain(look.line);
    if (i % 10 === 1) expect(look.line).toBe('neon');
    else lines.set(look.line, (lines.get(look.line) ?? 0) + 1);
  }
  // Every line not left out comes up, none of them rarely but one that is only in its preset.
  const kept = SLOTS.line.filter((entry) => !entry.home || homesOf('line', entry.name).has('none')).map((entry) => entry.name).filter((name) => !PANEL_LEFT_OUT.line.includes(name));
  expect([...lines.keys()].sort()).toEqual([...kept].sort());
  const fair = 2700 / kept.length;
  for (const [name, count] of lines) if (!listedAs('line', name).home) expect(count, name).toBeGreaterThan(fair / 2);
});

test('a panel\'s roll always ends, whatever its random numbers', () => {
  // Numbers stuck at one end would roll the same left-out entry for ever.
  for (const stuck of [0, 0.5, 0.999999]) {
    const look = rollPanel(() => stuck, { line: 'lava', shape: 'bounce', tint: 'chameleon' });
    for (const [slot, names] of Object.entries(PANEL_LEFT_OUT)) expect(names, `${stuck}`).not.toContain(look[slot]);
  }
});

test('the camera is sent to either side, in and out, and its target a little way off', () => {
  const random = seeded(9);
  const views = Array.from({ length: 2000 }, () => rollView(random));
  for (const view of views) {
    expect(Math.abs(view.turn)).toBeLessThanOrEqual(0.7);
    expect(view.zoom).toBeGreaterThanOrEqual(1 / 1.6 - 1e-9);
    expect(view.zoom).toBeLessThanOrEqual(1.6 + 1e-9);
    expect(Math.abs(view.pan[0])).toBeLessThanOrEqual(3);
    expect(Math.abs(view.pan[1])).toBeLessThanOrEqual(1.5);
    expect(view.pan[2]).toBe(0);
  }
  expect(views.some((view) => view.turn < -0.5) && views.some((view) => view.turn > 0.5)).toBe(true);
  expect(views.some((view) => view.zoom < 0.7) && views.some((view) => view.zoom > 1.45)).toBe(true);
});

test('in a scene with walls the camera is sent no further to the side than they stand', () => {
  const random = seeded(47);
  const rad = Math.PI / 180;
  for (const [scene, room] of Object.entries(WALLED)) {
    const { framing, target, azimuth, tilt, orbit } = listedAs('scene', scene).layout;
    const home = { azimuth: azimuth * rad, polar: (90 - tilt) * rad, framing };
    const limits = { azimuth: orbit.azimuth.map((n) => n * rad), framing: [5, 70] };
    const turns = [];
    for (let i = 0; i < 2000; i++) {
      const fov = 15 + random() * 60;
      const view = rollView(random, { scene, fov });
      expect(Math.abs(view.turn)).toBeLessThanOrEqual(1);
      const pose = roamedPose(home, view, limits);
      const [x] = poseToPosition(pose, target.map((n, k) => n + view.pan[k]), fov);
      expect(Math.abs(x), `${scene} ${fov}`).toBeLessThanOrEqual(room + 1e-6);
      expect(distanceFor(pose.framing, fov)).toBeGreaterThan(0);
      turns.push(view.turn);
    }
    // It still goes to both sides.
    expect(Math.min(...turns), scene).toBeLessThan(-0.3);
    expect(Math.max(...turns), scene).toBeGreaterThan(0.3);
  }
});

test('some rolls are a preset as it is, a 2D one more often than a 3D one, with at most one filter added', () => {
  const random = seeded(13);
  const looks = Array.from({ length: 6000 }, () => roll(random));
  const whole = looks.filter((look) => look.whole);
  const flat = whole.filter((look) => look.scene === 'none');
  const scenic = whole.filter((look) => look.scene !== 'none');
  expect(flat.length / looks.length).toBeGreaterThan(0.26);
  expect(flat.length / looks.length).toBeLessThan(0.34);
  expect(scenic.length / looks.length).toBeGreaterThan(0.075);
  expect(scenic.length / looks.length).toBeLessThan(0.125);
  for (const { whole: _, ...look } of whole) {
    // Never one of the plain presets a look is put together from.
    expect(['immersive', 'closeup', 'division']).not.toContain(look.preset);
    expect(Object.keys(look).sort()).toEqual(SETTINGS.map((s) => s.name).sort());
    const base = defaults(look.preset);
    const changed = Object.keys(look).filter((name) => look[name] !== base[name]);
    expect(changed.length, look.preset).toBeLessThanOrEqual(1);
    if (changed[0] === 'filter') expect(base.filter).toBe('none');
    if (changed[0] === 'filter2') {
      expect(base.filter).not.toBe('none');
      expect(FINISHES).toContain(look.filter2);
      expect(look.filter2).not.toBe(look.filter);
    }
    if (changed.length) expect(changed[0]).toMatch(/^filter2?$/);
    const fit = fitted({ ...defaults(look.preset, look.palette), ...look });
    for (const name of Object.keys(look)) expect(fit[name], name).toEqual(look[name]);
  }
  const added = whole.filter((look) => look.filter !== defaults(look.preset).filter || look.filter2 !== defaults(look.preset).filter2);
  expect(added.length / whole.length).toBeGreaterThan(0.25);
  expect(added.length / whole.length).toBeLessThan(0.5);
  // Every preset turns up.
  expect(new Set(whole.map((look) => look.preset)).size).toBe(byName.preset.choices.length - 1);
});

test('a wild roll is always put together', () => {
  const random = seeded(17);
  for (let i = 0; i < 1000; i++) expect(roll(random, true).whole).toBeUndefined();
});

test('a preset as it is keeps to what is locked', () => {
  const random = seeded(19);
  for (let i = 0; i < 1000; i++) {
    const look = roll(random, false, { palette: 'nord', colours: 'frost', scene: 'none' });
    expect(look.scene).toBe('none');
    // A look put together leaves held colours to be kept by what puts it on.
    if (look.whole) expect([look.palette, look.colours]).toEqual(['nord', 'frost']);
    const sea = roll(random, false, { scene: 'sea' });
    if (sea.whole) expect(sea.preset).toBe('bathtime');
  }
});

test('rolls that keep out of the 3D scenes never land in one', () => {
  const random = seeded(23);
  for (let i = 0; i < 2000; i++) {
    for (const wild of [false, true]) {
      const look = roll(random, wild, {}, { flat: true });
      // Not even a flat scene such as the highway, nor a preset that is in one.
      expect(look.scene, look.preset).toBe('none');
      // Nor the lines the scenes take, the heaviest to draw.
      expect(['mercury', 'petrol', 'turf', 'sand', 'tiles', 'dust', 'skin', 'dirt', 'snow', 'lava'], `${wild}`).not.toContain(look.line);
      for (const name of OBJECTS) if (name !== 'sparks') expect(look[name], name).toBe(0);
    }
  }
  // A scene or line that is held is held all the same.
  expect(roll(random, false, { scene: 'hills' }, { flat: true }).scene).toBe('hills');
  expect(roll(random, false, { line: 'lava' }, { flat: true }).line).toBe('lava');
});

test('no scene comes up more often than the others', () => {
  for (const wild of [false, true]) {
    const random = seeded(29);
    const times = {};
    for (let i = 0; i < 20000; i++) {
      const { scene } = roll(random, wild);
      if (scene !== 'none') times[scene] = (times[scene] ?? 0) + 1;
    }
    const counts = Object.values(times);
    expect(Object.keys(times).sort(), `${wild}`).toEqual(SLOTS.scene.map((entry) => entry.name).filter((name) => name !== 'none').sort());
    expect(Math.max(...counts) / Math.min(...counts), `${wild}`).toBeLessThan(1.6);
  }
});

test('a preset at random is a listed one, never the one that is on, and keeps out of the scenes when asked', () => {
  const listed = PRESET_GROUPS.flatMap((group) => group.choices);
  const drawn = (options) => Array.from({ length: 1000 }, (_, i) => anyPreset('division', { ...options, random: () => i / 1000 }));
  expect(new Set(drawn({}))).toEqual(new Set(listed.filter((name) => name !== 'division')));
  for (const name of drawn({ flat: true })) expect(defaults(name).scene, name).toBe('none');
});
