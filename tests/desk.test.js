import { readFileSync, readdirSync } from 'node:fs';
import { expect, test, vi } from 'vitest';
import { pictureBox, shareOnPicture, shareOf } from '../src/desk/letterbox.js';
import { createDeskLink } from '../src/desk/link.js';
import { tagText, standingText, FACTS_SILENT_MS } from '../src/desk/preview.js';
import { routeOf, meterShare } from '../src/desk/sound.js';
import { sizeLabel } from '../src/desk/output.js';
import { DESK_KEY, readDeskPrefs, writeDeskPrefs } from '../src/desk/prefs.js';
import { LINK_VERSION } from '../src/link/state.js';
import { OUTPUT_SIZES } from '../desktop/sizes.js';

// A stand-in for a MessagePort: what is posted is kept, and `hear` delivers a message.
function fakePort() {
  const port = {
    posted: [],
    onmessage: null,
    closed: false,
    postMessage(message, transfer) {
      port.posted.push({ message, transfer });
    },
    close() {
      port.closed = true;
    },
    hear(data) {
      port.onmessage?.({ data });
    },
  };
  return port;
}

test('the picture sits in the preview letterboxed, and a point in the bars is nowhere', () => {
  const wide = { width: 1920, height: 1080 };
  expect(pictureBox({ width: 960, height: 600 }, wide)).toEqual({ left: 0, top: 30, width: 960, height: 540 });
  expect(shareOnPicture({ x: 480, y: 300 }, { width: 960, height: 600 }, wide)).toEqual({ x: 0.5, y: 0.5 });
  expect(shareOnPicture({ x: 480, y: 10 }, { width: 960, height: 600 }, wide)).toBeNull();
  const tall = { width: 1080, height: 1920 };
  expect(pictureBox({ width: 960, height: 540 }, tall).width).toBeCloseTo(303.75);
});

test('a drag that has left the picture still has a place, past its edge', () => {
  const wide = { width: 1920, height: 1080 };
  expect(shareOf({ x: 480, y: 0 }, { width: 960, height: 600 }, wide)).toEqual({ x: 0.5, y: -30 / 540 });
  expect(shareOf({ x: 1200, y: 300 }, { width: 960, height: 600 }, wide).x).toBeCloseTo(1.25);
  // An empty box or an unknown output shape has no picture to be on.
  expect(shareOnPicture({ x: 0, y: 0 }, { width: 0, height: 0 }, wide)).toBeNull();
  expect(shareOnPicture({ x: 0, y: 0 }, { width: 960, height: 540 }, null)).toBeNull();
});

test('the desk asks for the whole state when it connects', () => {
  const port = fakePort();
  createDeskLink(port);
  expect(port.posted[0].message).toEqual({ name: 'hello', args: [] });
  expect(port.posted).toHaveLength(1);
});

test('an answer goes to the request that asked for it', async () => {
  const port = fakePort();
  const link = createDeskLink(port);
  const look = link.ask('copyLook');
  const bank = link.ask('exportBank');
  const [, first, second] = port.posted.map((p) => p.message);
  expect(first.name).toBe('copyLook');
  expect(second.name).toBe('exportBank');
  expect(first.id).not.toEqual(second.id);
  // Answered the other way round, each still gets its own.
  port.hear({ v: LINK_VERSION, kind: 'answer', id: second.id, value: '{"slots":[]}' });
  port.hear({ v: LINK_VERSION, kind: 'answer', id: first.id, value: 'preset=moon' });
  await expect(look).resolves.toBe('preset=moon');
  await expect(bank).resolves.toBe('{"slots":[]}');
});

test('the desk keeps the state it is sent and says which parts changed', () => {
  const port = fakePort();
  const link = createDeskLink(port);
  const heard = vi.fn();
  link.onChange(heard);
  port.hear({ v: LINK_VERSION, kind: 'changes', parts: { view: 'live' } });
  expect(link.state).toEqual({ view: 'live' });
  port.hear({ v: LINK_VERSION, kind: 'state', state: { view: 'waiting', sound: { level: 0 } } });
  expect(link.state).toEqual({ view: 'waiting', sound: { level: 0 } });
  port.hear({ v: LINK_VERSION, kind: 'changes', parts: { sound: { level: 0.5 } } });
  expect(heard.mock.calls.map(([, changed]) => [...changed])).toEqual([['view'], ['view', 'sound'], ['sound']]);
  // A message from another build, and an answer nobody asked for, change nothing.
  port.hear({ v: LINK_VERSION + 1, kind: 'state', state: {} });
  port.hear({ v: LINK_VERSION, kind: 'answer', id: 99, value: 'x' });
  expect(heard).toHaveBeenCalledTimes(3);
  expect(link.state.sound.level).toBe(0.5);
});

test('files go across moved rather than copied, and a closed link answers nothing', async () => {
  const port = fakePort();
  const link = createDeskLink(port);
  const bytes = new ArrayBuffer(4);
  link.post('playFiles', [[{ name: 'a.wav', type: 'audio/wav', lastModified: 1, bytes }]], [bytes]);
  expect(port.posted[1].message.name).toBe('playFiles');
  expect(port.posted[1].transfer).toEqual([bytes]);
  link.send('seek', 12);
  expect(port.posted[2].message).toEqual({ name: 'seek', args: [12] });
  const waiting = link.ask('copyLook');
  link.close();
  expect(port.closed).toBe(true);
  await expect(waiting).resolves.toBeNull();
});

test('the corner tag says where the picture goes, at its real size and measured rate', () => {
  const facts = { size: { name: '1920x1080', width: 1920, height: 1080 }, name: 'pulsr', fps: 60, projector: null, failure: null };
  expect(tagText(facts, 'syphon')).toBe('out: syphon "pulsr" 1920×1080 60 fps · projector off');
  expect(tagText({ ...facts, size: { name: '1080x1920', width: 1080, height: 1920 }, fps: 47 }, 'syphon')).toBe('out: syphon "pulsr" 1080×1920 47 fps · projector off');
  expect(tagText(null, 'syphon')).toBe('out: syphon, waiting for the app');
});

test('the standing line has words for every failure, and for an app gone quiet', () => {
  for (const kind of ['sender', 'crashed', 'stalled', 'dropping', 'binding']) {
    const text = standingText({ failure: { kind, detail: 'because' } });
    expect(text, kind).toMatch(/\S/);
    expect(text, kind).toContain('because');
  }
  expect(standingText({ failure: { kind: 'something new', detail: '' } })).toMatch(/\S/);
  expect(standingText({ failure: null })).toBe('');
  expect(standingText({ failure: null, silent: true })).toMatch(/2 s/);
  expect(FACTS_SILENT_MS).toBe(2000);
});

test('the sound column knows the source that is on from what the page calls it', () => {
  expect(routeOf('computer audio')).toBe('system');
  expect(routeOf('computer audio (screen)')).toBe('system');
  expect(routeOf('microphone')).toBe('mic');
  expect(routeOf('files')).toBe('files');
  expect(routeOf('test signal')).toBe('test');
  expect(routeOf('none')).toBeNull();
  expect(routeOf(undefined)).toBeNull();
  expect(meterShare(0)).toBe(0);
  expect(meterShare(1)).toBe(1);
  expect(meterShare(2)).toBe(1);
  expect(meterShare(0.1)).toBeGreaterThan(0.1);
  expect(meterShare(Number.NaN)).toBe(0);
});

test('the output column lists the five sizes, the portrait one last', () => {
  expect(OUTPUT_SIZES.map(sizeLabel)).toEqual(['1280×720', '1920×1080', '2560×1440', '3840×2160', '1080×1920 portrait']);
});

test('the desk keeps its own layout under one key, and never the page\'s prefs', () => {
  const kept = new Map();
  const storage = { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value) };
  expect(readDeskPrefs(storage)).toEqual({});
  writeDeskPrefs(storage, { scroll: { 'sound-column': 40 } });
  writeDeskPrefs(storage, { page: 2 });
  expect([...kept.keys()]).toEqual([DESK_KEY]);
  expect(DESK_KEY).toBe('pulsrDesk');
  expect(readDeskPrefs(storage)).toEqual({ scroll: { 'sound-column': 40 }, page: 2 });
  kept.set(DESK_KEY, '{not json');
  expect(readDeskPrefs(storage)).toEqual({});
  const broken = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); } };
  expect(readDeskPrefs(broken)).toEqual({});
  expect(() => writeDeskPrefs(broken, { page: 1 })).not.toThrow();
});

test('the desk loads no renderer, no sound and none of the page\'s own wiring', () => {
  const folder = new URL('../src/desk/', import.meta.url);
  for (const name of readdirSync(folder).filter((file) => file.endsWith('.js'))) {
    const source = readFileSync(new URL(name, folder), 'utf8');
    const imports = [...source.matchAll(/from\s+'([^']+)'/g)].map((match) => match[1]);
    // The desk's own './prefs.js' is allowed; the page's '../prefs.js' is not.
    for (const path of imports) expect(path, `${name} imports ${path}`).not.toMatch(/(^|\/)main\.js$|\/scene\/|\/audio\/|^\.\.\/prefs\.js$|^three/);
    expect(source, name).not.toMatch(/localStorage\.setItem\(\s*['"]pulsr['"]/);
  }
});
