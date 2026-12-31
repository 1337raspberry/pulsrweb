import { describe, expect, it } from 'vitest';
import { LOOKS, SIZE, backFor, densityFor, lookFor, lookOn, project, shareFor } from '../src/wallpaper/looks.js';
import { BANDS, EDGES, SOUND_RATE, createFeed, createIdling, TUNING, TUNING_PLAIN, createSound, givenHz, paceAt, plainHz, tuningFor } from '../src/wallpaper/sound.js';
import { FrameRing } from '../src/audio/frame-ring.js';
import { SETTINGS, defaults, fitted } from '../src/settings.js';

const WIDTH = BANDS * 2;

describe('the looks a wallpaper offers', () => {
  it('are presets with no scene, since a view draws no other', () => {
    const presets = SETTINGS.find((s) => s.name === 'preset').choices;
    for (const name of LOOKS) {
      expect(presets).toContain(name);
      expect(fitted(defaults(name)).scene, name).toBe('none');
    }
  });

  it('keep the camera still', () => {
    for (const name of LOOKS) expect(defaults(name).drift, name).toBe(false);
  });

  it('fall back to the first for a name not known', () => {
    expect(lookFor('lighthole')).toBe('lighthole');
    expect(lookFor('dmg')).toBe('greenlcd');
    for (const name of ['constructor', undefined, 3]) expect(lookFor(name)).toBe(LOOKS[0]);
  });

  it('come from the page or the settings, whichever was changed last', () => {
    const [first, second, third] = LOOKS;
    expect(lookOn(undefined, null)).toBe(first);
    expect(lookOn(second, null)).toBe(second);
    expect(lookOn(second, { look: third, set: second })).toBe(third);
    expect(lookOn(first, { look: third, set: second })).toBe(first);
    expect(lookOn(second, { look: 'gone', set: second })).toBe(second);
    // Kept under a name since changed.
    expect(lookOn('dmg', { look: third, set: 'dmg' })).toBe(third);
    expect(lookOn(second, { look: 'dmg', set: second })).toBe('greenlcd');
  });

  it('are all listed in the project file, which asks for sound', () => {
    const { general, type, file } = project();
    expect([type, file]).toEqual(['web', 'wallpaper.html']);
    expect(general.supportsaudioprocessing).toBe(true);
    expect(general.properties.look.options.map((o) => o.value)).toEqual(LOOKS);
  });

  it('are drawn as large on a fine screen as on an ordinary one', () => {
    const screens = [[1920, 1080], [3456, 2234], [3840, 2160], [2560, 1440], [5120, 1440], [2160, 3840], [300, 200]];
    expect(screens.map(([width, height]) => densityFor(width, height))).toEqual([1, 2, 2, 1.25, 1.25, 2, 0.25]);
    expect([undefined, 200, 10, 900].map((percent) => shareFor(percent, SIZE))).toEqual([1, 2, 0.5, 2]);
  });

  it('are seen from further back where they are framed close, but not where they are laid over a ruler', () => {
    expect(backFor('division')).toBe(1);
    expect(backFor('diorama')).toBeGreaterThan(1.2);
    expect(backFor('diorama', 200)).toBeCloseTo(backFor('diorama') * 2);
    for (const percent of [undefined, 60, 200]) expect(backFor('vlookup', percent)).toBe(1);
  });

  it('are drawn at a share of the resolution within its limits', () => {
    expect([undefined, 75, '60', 5, 400, 'x'].map((percent) => shareFor(percent))).toEqual([1, 0.75, 0.6, 0.5, 1, 1]);
  });
});

describe('the sound a wallpaper is given', () => {
  const heard = (given) => {
    const out = new Float32Array(WIDTH);
    return { sound: createSound()(given, out), out };
  };

  it('is silent for silence, and for values that are not numbers', () => {
    for (const given of [new Array(WIDTH).fill(0), new Array(WIDTH).fill(NaN), []]) {
      const { sound, out } = heard(given);
      expect(sound).toBe(false);
      expect([...out].every((v) => v === 0)).toBe(true);
    }
  });

  it('stays within 0 to 1, past full scale too', () => {
    const { out } = heard(Array.from({ length: WIDTH }, (_, i) => (i % 7) / 3));
    expect(Math.min(...out)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...out)).toBeLessThanOrEqual(1);
    expect(Math.max(...out)).toBeGreaterThan(0.9);
  });

  it('keeps the ears apart and puts a tone at its own pitch', () => {
    const at = 40;
    const given = new Array(WIDTH).fill(0);
    given[BANDS + at] = 0.8;
    const { out } = heard(given);
    expect([...out.subarray(0, BANDS)].every((v) => v === 0)).toBe(true);
    const right = [...out.subarray(BANDS)];
    const band = right.indexOf(Math.max(...right));
    const hz = 50 * 320 ** (band / (BANDS - 1));
    expect(Math.abs(Math.log2(hz / givenHz(at)))).toBeLessThan(0.15);
  });

  it('takes the given bands to go up without a gap to about 15 kHz', () => {
    expect(EDGES).toHaveLength(BANDS + 1);
    for (let i = 0; i < BANDS; i++) expect(EDGES[i + 1]).toBeGreaterThan(EDGES[i]);
    expect(EDGES[BANDS] * (48000 / 2048)).toBeCloseTo(15000, 0);
  });

  it('shows a level that has risen at once, and lets it fall over the next spectra', () => {
    const feed = createFeed(new FrameRing(WIDTH, SOUND_RATE));
    const out = new Float32Array(WIDTH);
    const loud = new Array(WIDTH).fill(0.8);
    const at = (n) => 10 + n / SOUND_RATE;
    feed.hear(new Array(WIDTH).fill(0), at(0));
    feed.hear(loud, at(1));
    feed.read(at(1), out);
    const top = out[40];
    expect(top).toBeGreaterThan(0.8);
    feed.hear(new Array(WIDTH).fill(0), at(2));
    feed.read(at(2), out);
    expect(out[40]).toBeGreaterThan(0.2);
    expect(out[40]).toBeLessThanOrEqual(top);
  });

  it('is read as plain loudness on Windows and as decibels elsewhere', () => {
    expect(tuningFor('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/156.0.0.0')).toBe(TUNING_PLAIN);
    expect(tuningFor('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15')).toBe(TUNING);
  });

  it('comes out the same at any volume of the computer, as plain loudness', () => {
    const at = 32;
    const heardAt = (volume) => {
      const given = new Array(WIDTH).fill(0);
      given[at] = given[BANDS + at] = 0.5 * volume;
      given[at + 8] = 0.05 * volume;
      const take = createSound(TUNING_PLAIN);
      const out = new Float32Array(WIDTH);
      for (let n = 0; n < 60; n++) expect(take(given, out)).toBe(true);
      return [...out.subarray(0, BANDS)];
    };
    const loud = heardAt(1);
    const band = loud.indexOf(Math.max(...loud));
    expect(Math.abs(Math.log2((50 * 320 ** (band / (BANDS - 1))) / plainHz(at)))).toBeLessThan(0.15);
    heardAt(0.005).forEach((level, i) => expect(level).toBeCloseTo(loud[i], 4));
  });

  it('comes back within seconds of the volume being turned down, as plain loudness', () => {
    const take = createSound(TUNING_PLAIN);
    const out = new Float32Array(WIDTH);
    const play = (level, seconds) => {
      for (let n = 0; n < seconds * SOUND_RATE; n++) take(new Array(WIDTH).fill(level), out);
      return Math.max(...out);
    };
    const before = play(0.5, 5);
    play(0.02, 6);
    expect(play(0.02, 1)).toBeGreaterThan(before * 0.9);
    expect(take(new Array(WIDTH).fill(0), out)).toBe(false);
    expect(take(new Array(WIDTH).fill(NaN), out)).toBe(false);
  });

  it('gives way to the made-up signal after a silence, and comes straight back', () => {
    const ring = { read: (t, out) => { out.fill(1); return true; } };
    const demo = { read: (t, out) => { out.fill(0.25); return true; } };
    const idling = createIdling({ source: ring, demo, after: 4, over: 1 });
    const out = new Float32Array(WIDTH);
    const at = (t) => { idling.read(t, out); return out[0]; };
    expect(at(0)).toBe(0.25);
    idling.heard(0);
    at(1);
    expect(at(2)).toBe(1);
    expect(at(4)).toBe(1);
    expect(at(4.5)).toBeLessThan(1);
    expect(at(6)).toBe(0.25);
  });

  it('is left silent when it is to be still, and the made-up signal goes if it was on', () => {
    const quiet = { read: () => false };
    const demo = { read: (t, out) => { out.fill(0.25); return true; } };
    const out = new Float32Array(WIDTH);
    const at = (idling, t) => { idling.read(t, out); return out[0]; };
    const still = createIdling({ source: quiet, demo, after: 4, over: 1 });
    still.setStill(true);
    expect([at(still, 0), at(still, 9)]).toEqual([0, 0]);
    still.heard(10);
    expect(still.quietFrom).toBe(10);
    const turned = createIdling({ source: quiet, demo, after: 4, over: 1 });
    expect(at(turned, 5)).toBe(0.25);
    turned.setStill(true);
    expect(at(turned, 5.5)).toBeCloseTo(0.125);
    expect(at(turned, 7)).toBe(0);
    expect(turned.quietFrom).toBe(5.5);
    turned.setStill(false);
    at(turned, 7.5);
    expect(at(turned, 9)).toBe(0.25);
  });

  it('slows to a stop only once the ridge has run flat', () => {
    expect([0, 5, 6, 7, 60, Infinity].map((quiet) => paceAt(quiet, 5, 2))).toEqual([1, 1, 0.5, 0, 0, 0]);
  });
});
