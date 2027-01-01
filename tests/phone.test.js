import { readFileSync } from 'node:fs';
import { afterEach, beforeAll, expect, test, vi } from 'vitest';
import { SWAPPED } from '../vite.phone.config.js';
import { HOLD, createHeard, WIDTH } from '../src/phone/heard.js';
import { createCapture } from '../src/phone/sound.js';
import { createRemoteControls } from '../src/output/controls.js';
import { defaults } from '../src/settings.js';

const where = { system: 'android', mobile: true };
let createControls;

// The stand-ins listen to the page from the moment they are loaded.
beforeAll(async () => {
  vi.stubGlobal('requestAnimationFrame', () => 0);
  globalThis.document ??= { body: { dataset: {} }, getElementById: () => ({ width: 640, height: 360 }) };
  globalThis.window ??= globalThis;
  window.addEventListener ??= () => {};
  ({ createControls } = await import('../src/phone/controls.js'));
});

afterEach(() => {
  delete window.webkit;
  delete window.pulsrApp;
});

// A second of a steady note as an app hands it over: 32-bit floats, left and right in turn, in base64.
function note(hz, from, count) {
  const samples = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) samples[i * 2] = samples[i * 2 + 1] = 0.5 * Math.sin((2 * Math.PI * hz * (from + i)) / 48000);
  return Buffer.from(samples.buffer).toString('base64');
}

test('what an app has its own of is what the page imports', () => {
  const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  for (const [from, to] of Object.entries(SWAPPED)) {
    expect(main).toContain(`from '${from}'`);
    expect(() => readFileSync(new URL(`../${to.slice(2)}`, import.meta.url))).not.toThrow();
  }
});

test('the samples an app hands over come out as frames of levels, however they are cut up', () => {
  const heard = (lumps) => {
    const frames = [];
    const hear = createHeard((position, levels) => frames.push({ position, levels: [...levels] }));
    let from = 0;
    for (const count of lumps) {
      hear(note(440, from, count));
      from += count;
    }
    return frames;
  };
  const whole = heard([48000]);
  expect(whole.length).toBeGreaterThan(100);
  expect(whole[0].levels).toHaveLength(WIDTH);
  expect(whole.at(-1).position).toBeCloseTo(1, 1);
  expect(Math.max(...whole.at(-1).levels)).toBeGreaterThan(0.3);
  expect(heard(Array(100).fill(480))).toEqual(whole);
});

test('the sound an app gives has all that the page reads from a real one', () => {
  const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  const read = new Set([...main.matchAll(/\bcapture\.(?!js')(\w+)/g)].map(([, name]) => name));
  expect(read.size).toBeGreaterThan(5);
  const own = createCapture({ onFrames() {} });
  for (const name of read) expect(own, name).toHaveProperty(name);
});

test('sound is only taken while the page listens', async () => {
  const frames = [];
  const capture = createCapture({ onFrames: (frame) => frames.push(frame) });
  window.hear(note(440, 0, 4800));
  expect(frames).toHaveLength(0);
  await capture.testSignal();
  window.hear(note(440, 0, 4800));
  expect(frames.length).toBeGreaterThan(5);
  capture.stop();
  const before = frames.length;
  window.hear(note(440, 0, 4800));
  expect(frames).toHaveLength(before);
});

test('an app says how far behind its sound the picture is to read', async () => {
  const capture = createCapture({ onFrames() {} });
  expect(capture.heardAfter).toBe(0);
  await capture.testSignal();
  window.hear(note(440, 0, 480));
  expect(capture.heardAfter).toBe(HOLD);
  window.hear(note(440, 480, 480), 0.015);
  expect(capture.heardAfter).toBe(0.015);
  capture.stop();
  expect(capture.heardAfter).toBe(0);
});

test('a phone’s controls have the same keys as the output page’s', () => {
  const publisher = { put() {}, set() {}, publish() {} };
  expect(Object.keys(createControls({ where, on: {} })).sort()).toEqual(Object.keys(createRemoteControls({ publisher, where, on: {} })).sort());
});

test('either kind of app is told what changes, once', () => {
  const ios = [];
  const android = [];
  window.webkit = { messageHandlers: { told: { postMessage: (what) => ios.push(what) } } };
  window.pulsrApp = { postMessage: (what) => android.push(what) };
  const controls = createControls({ where, on: {} });
  controls.page.setView('live');
  controls.page.setView('live');
  expect(ios).toEqual([{ view: 'live' }]);
  expect(android).toEqual(['{"view":"live"}']);
});

test('an app is given the look and may ask for another', () => {
  const ios = [];
  window.webkit = { messageHandlers: { told: { postMessage: (what) => ios.push(what) } } };
  const values = defaults('borealis');
  const asked = [];
  createControls({ where, on: {} }).makePanel({ values, rolling: { locked: [], onFlat: (set) => asked.push(['flat', set]) }, onPreset: (name) => { asked.push(['preset', name]); Object.assign(values, defaults(name)); } });
  expect(ios.find(({ look }) => look)?.look).toMatchObject({ name: 'borealis', whole: true, called: 'borealis' });
  window.phone.flat(true);
  window.phone.base('og');
  expect(asked).toEqual([['flat', true], ['preset', 'og']]);
  expect(ios.findLast(({ look }) => look)?.look).toMatchObject({ name: 'og', whole: true });
});
