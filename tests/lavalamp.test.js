import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { LUMPS, readPaths } from '../src/looks/lib/lavalamp-burst.js';
import { LONG_AGO, bakedAt, createDropClock, knockedAt } from '../src/looks/lib/lavalamp-drop.js';
import { PIN, REST, createChannels, placeOf, swing } from '../src/looks/lib/lavalamp-needles.js';
import { DROP, GLASS, glassAt } from '../src/looks/lib/lavalamp-sizes.js';
import { TUNE } from '../src/looks/lib/lavalamp-tune.js';
import { createWax } from '../src/looks/lib/lavalamp-wax.js';

const FRAME = 1 / 60;

describe('the needles', () => {
  test('one comes within 1% of a new level in 0.3 s and runs a little past it, at any frame rate', () => {
    for (const fps of [30, 60, 144]) {
      const needle = { at: 0, speed: 0 };
      let most = 0;
      let there = null;
      for (let i = 1; i <= fps; i++) {
        swing(needle, 0.8, 1 / fps);
        most = Math.max(most, needle.at);
        if (there === null && needle.at >= 0.8 * 0.99) there = i / fps;
      }
      expect(there, `${fps}`).toBeGreaterThan(0.24);
      expect(there, `${fps}`).toBeLessThan(0.34);
      expect(most / 0.8, `${fps}`).toBeGreaterThan(1.008);
      expect(most / 0.8, `${fps}`).toBeLessThan(1.02);
      expect(needle.at).toBeCloseTo(0.8, 2);
    }
  });

  test('neither goes past its pins', () => {
    const needle = { at: REST, speed: 0 };
    for (let i = 0; i < 60; i++) {
      swing(needle, 3, FRAME);
      expect(needle.at).toBeLessThanOrEqual(PIN);
    }
    for (let i = 0; i < 60; i++) {
      swing(needle, -3, FRAME);
      expect(needle.at).toBeGreaterThanOrEqual(REST);
    }
  });

  test('the scale runs from -20 to +3, crowded at the quiet end', () => {
    expect(placeOf(-20)).toBeCloseTo(0);
    expect(placeOf(3)).toBeCloseTo(1);
    expect(placeOf(0)).toBeGreaterThan(0.65);
    expect(placeOf(-10)).toBeLessThan(0.2);
  });

  // Levels for both channels, `low` in the lower half of the bands and `high` in the upper.
  const sound = (low, high) => Float32Array.from({ length: 128 }, (_, i) => (i % 64 < 32 ? low : high));
  const heard = (channels, raw, seconds) => {
    let places;
    for (let t = 0; t < seconds; t += FRAME) places = channels.read(raw, FRAME);
    return [...places];
  };

  test('a steady sound stands at 0 on the scale, and a quiet passage after it lies low and stays there', () => {
    const channels = createChannels();
    for (const place of heard(channels, sound(0.8, 0.8), 4)) expect(place).toBeCloseTo(placeOf(0), 1);
    for (const seconds of [1, 6]) for (const place of heard(channels, sound(0.55, 0.55), seconds)) expect(place).toBeLessThan(placeOf(-8));
    expect([...channels.read(null, FRAME)]).toEqual([REST, REST]);
  });

  test('the left listens lower and the right higher, each to its own channel', () => {
    const channels = createChannels();
    heard(channels, sound(0.8, 0.8), 4);
    const [left, right] = heard(channels, sound(0.8, 0.5), 0.1);
    expect(left).toBeGreaterThan(right + 0.2);
    // Nothing on the left leaves the left needle at rest, whatever is on the right.
    const oneSided = sound(0.8, 0.8).fill(0, 0, 64);
    expect(channels.read(oneSided, FRAME)[0]).toBe(REST);
    expect(channels.read(oneSided, FRAME)[1]).toBeGreaterThan(0.5);
  });
});

describe('the clock of drops', () => {
  const run = (clock, from, seconds, heard = {}) => {
    let t = from;
    for (; t < from + seconds; t += FRAME) clock.step(t, { drop: 0, nearing: 0, ...heard });
    return t;
  };

  test('there has been no drop until one lands, and then it is told by the seconds since', () => {
    const clock = createDropClock();
    let t = run(clock, 100, 1);
    expect(clock.since).toBe(LONG_AGO);
    expect(clock.knocked).toBe(0);
    clock.step(t, { drop: 1, nearing: 0 });
    expect(clock.since).toBe(0);
    t = run(clock, t + FRAME, 2);
    expect(clock.since).toBeCloseTo(2, 1);
  });

  test('the camera is thrown back at once, is held there, and is home again before the lamp has filled', () => {
    expect(knockedAt(0)).toBe(0);
    // The goo is high over the lamp by the next frame, and all of it is to be in the picture.
    expect(knockedAt(1 / 60)).toBeGreaterThan(0.9);
    expect(knockedAt(1)).toBeGreaterThan(0.99);
    expect(knockedAt(DROP.fill[1])).toBeCloseTo(0);
  });

  test('a second drop during the first starts everything again, but for the camera, which does not jump', () => {
    for (const later of [0.05, 1, 1.7, 2.5]) {
      const clock = createDropClock();
      clock.step(0, { drop: 1, nearing: 0 });
      const t = run(clock, FRAME, later);
      const before = clock.knocked;
      clock.step(t, { drop: 1, nearing: 0 });
      expect(clock.since).toBe(0);
      expect(clock.knocked).toBeCloseTo(before, 5);
    }
  });

  test('the baked paths run at their own speed while the goo flies, then faster, with no jump', () => {
    expect(bakedAt(0)).toBe(0);
    expect(bakedAt(1)).toBe(1);
    let was = 1;
    for (let t = 1; t < DROP.clear; t += FRAME) {
      const speed = (bakedAt(t + FRAME) - bakedAt(t)) / FRAME;
      expect(speed).toBeGreaterThan(was - 1e-6);
      expect(speed - was).toBeLessThan(0.1);
      was = speed;
    }
  });

  test('nothing builds up again until the lamp has filled', () => {
    const clock = createDropClock();
    clock.step(0, { drop: 1, nearing: 1 });
    const t = run(clock, FRAME, DROP.clear, { nearing: 1 });
    expect(clock.near).toBeLessThan(0.01);
    run(clock, t, DROP.fill[1] - DROP.clear, { nearing: 1 });
    expect(clock.near).toBeGreaterThan(0.98);
  });

  test('a look put back on after a while off is as far on as the time that has gone by', () => {
    const clock = createDropClock();
    clock.step(0, { drop: 1, nearing: 0 });
    clock.step(20, { drop: 0, nearing: 0 });
    expect(clock.since).toBeCloseTo(20);
    expect(clock.knocked).toBe(0);
  });
});

describe('the wax', () => {
  // A lamp and a live row of one height, moved on by hand.
  function lampOn({ strength = 1 } = {}) {
    const ridge = { fine: new Float32Array(253), axis: new Float32Array(253) };
    const signals = Object.fromEntries(['level', 'energy', 'beat', 'hit', 'bass'].map((name) => [name, { value: 0 }]));
    const wax = createWax(11);
    const frame = (height, { since = LONG_AGO, near = 0, dt = FRAME } = {}) => {
      ridge.fine.fill(height);
      wax.update(dt, { pace: 1, since, near, music: { ridge, signals, strength, eye: { x: 2, z: 8 } } });
      return Math.max(...wax.reaches.map((reach) => reach.x));
    };
    return { wax, frame };
  }

  test('its horns are out on the very frame a sound is heard, and gone again soon after', () => {
    const { frame } = lampOn();
    for (let i = 0; i < 60; i++) frame(0);
    expect(frame(0)).toBeLessThan(0.01);
    const first = frame(0.9);
    expect(first).toBeGreaterThan(0.1);
    // No later frame of the same sound has them longer: they do not grow into it.
    for (let i = 0; i < 6; i++) expect(frame(0.9)).toBeLessThan(first * 1.1);
    for (let i = 0; i < 30; i++) frame(0);
    expect(frame(0)).toBeLessThan(0.01);
  });

  test('a quiet passage leaves it calm and a loud one does not, and the strength scales both', () => {
    const beaten = (height, strength) => {
      const { frame } = lampOn({ strength });
      let sum = 0;
      for (let i = 0; i < 600; i++) sum += frame(i % 30 < 4 ? height : height * 0.4);
      return sum / 600;
    };
    expect(beaten(0.12, 1)).toBeLessThan(beaten(0.9, 1) * 0.4);
    expect(beaten(0.9, 0.3)).toBeLessThan(beaten(0.9, 1) * 0.7);
    expect(beaten(0.9, 0)).toBeLessThan(0.01);
  });

  test('all of it stays inside the glass, horns and all', () => {
    const { wax, frame } = lampOn({ strength: 2.5 });
    for (let i = 0; i < 1200; i++) {
      frame(i % 20 < 3 ? 1 : 0.1, { near: i > 900 ? 1 : 0 });
      wax.heads.forEach((head, b) => {
        for (let j = 0; j < wax.reaches[b].y; j++) {
          const tip = wax.horns.tips[b * (wax.horns.tips.length / wax.heads.length) + j];
          const out = Math.hypot(head.x + tip.x, head.z + tip.z);
          expect(out).toBeLessThan(glassAt(head.y + tip.y) + 0.001);
          expect(head.y + tip.y).toBeGreaterThan(GLASS[0][0]);
          expect(head.y + tip.y).toBeLessThan(GLASS.at(-1)[0]);
        }
      });
    }
  });

  test('there is nearly always some of it hanging about in the middle of the glass', () => {
    const { wax, frame } = lampOn();
    const [low, high] = [GLASS[0][0], GLASS.at(-1)[0]];
    let there = 0;
    let bare = 0;
    const frames = 60 * 120;
    for (let i = 0; i < frames; i++) {
      frame(0);
      const now = wax.heads.filter(({ y }) => Math.abs((y - low) / (high - low) - 0.5) < 0.25).length;
      there += now;
      if (now === 0) bare++;
    }
    expect(there / frames).toBeGreaterThan(2.5);
    expect(bare / frames).toBeLessThan(0.05);
  });

  test('it is gone on a drop and all back once the lamp has filled, even where that was out of sight', () => {
    const { wax, frame } = lampOn();
    const there = () => wax.heads.filter((head) => head.w > 0).length;
    const all = there();
    frame(0.5, { since: 0 });
    frame(0.5, { since: 1 });
    expect(there()).toBe(0);
    frame(0.5, { since: DROP.fill[1] + 5 });
    expect(there()).toBe(all);
  });

  test('it shoots up out of the base after a drop and is spread through the glass by the time the lamp is full', () => {
    const { wax, frame } = lampOn();
    const out = [];
    for (let t = 0; t < DROP.fill[1]; t += FRAME) {
      const reach = frame(Math.floor(t * 60) % 20 < 3 ? 0.9 : 0.1, { since: t });
      if (t > (DROP.fill[0] + DROP.fill[1]) / 2) out.push(reach);
    }
    const heights = wax.heads.map((head) => head.y);
    expect(wax.heads.every((head) => head.w > 0)).toBe(true);
    expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(1);
    // What has come up wears horns again before the last of it has.
    expect(Math.max(...out)).toBeGreaterThan(0.1);
  });

  test('every number to tune it by is one', () => {
    for (const [name, value] of Object.entries(TUNE)) expect(Number.isFinite(value), name).toBe(true);
  });
});

test('the goo’s file holds as many lumps as the shader is written for, and all it says it does', () => {
  const file = readFileSync(new URL('../src/looks/lib/lavalamp-goo.bin', import.meta.url));
  const paths = readPaths(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));
  expect(paths.hangs.length).toBe(LUMPS);
  expect(paths.radii.length).toBe(paths.frames * LUMPS);
  expect(paths.middles.length).toBe(paths.frames * LUMPS * 3);
  expect(paths.radii.byteOffset + paths.radii.length).toBe(file.byteLength);
  expect(paths.frames / paths.fps).toBeGreaterThan(bakedAt(DROP.clear));
});
