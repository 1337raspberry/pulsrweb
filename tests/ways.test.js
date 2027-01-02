import { expect, test } from 'vitest';
import { APP_PAGE, appFor, deskFor, detect, named, setupOf, sourcesFor, startOf } from '../src/ways.js';

const UA = {
  firefoxLinux: 'Mozilla/5.0 (X11; Linux x86_64; rv:161.0) Gecko/20100101 Firefox/161.0',
  firefoxMac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:161.0) Gecko/20100101 Firefox/161.0',
  safariMac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.2 Safari/605.1.15',
  safariPhone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 27_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.2 Mobile/15E148 Safari/604.1',
  chromePhone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 27_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/158.0.0.0 Mobile/15E148 Safari/604.1',
  chrome: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',
  desktop: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) pulsr/0.1.0 Chrome/158.0.0.0 Electron/45.5.0 Safari/537.36',
};
const chromium = (brand, platform, mobile = false) => ({
  brands: [{ brand: 'Not)A;Brand', version: '8' }, { brand: 'Chromium', version: '158' }, ...(brand ? [{ brand, version: '158' }] : [])],
  platform,
  mobile,
});

test('what the start button starts first is a tab, in the app the computer\'s own sound, and else an input', () => {
  const first = (name) => startOf(sourcesFor(named(name)));
  expect(['chrome-macos', 'desktop-windows', 'desktop-macos', 'desktop-linux', 'firefox-windows', 'safari-ios'].map(first)).toEqual(['tab', 'system', 'system', 'system', 'mic', 'mic']);
});

test('the browser and system are told from what the browser says of itself', () => {
  expect(detect({ userAgent: UA.firefoxLinux })).toEqual({ browser: 'firefox', system: 'linux', chromium: false, mobile: false, desktop: false });
  expect(detect({ userAgent: UA.firefoxMac })).toMatchObject({ browser: 'firefox', system: 'macos' });
  expect(detect({ userAgent: UA.safariMac })).toEqual({ browser: 'safari', system: 'macos', chromium: false, mobile: false, desktop: false });
  expect(detect({ userAgent: UA.safariMac, maxTouchPoints: 5 })).toMatchObject({ browser: 'safari', system: 'ipados', mobile: true });
  expect(detect({ userAgent: UA.safariPhone })).toEqual({ browser: 'safari', system: 'ios', chromium: false, mobile: true, desktop: false });
  // Chrome on an iPhone is Safari underneath.
  expect(detect({ userAgent: UA.chromePhone })).toEqual({ browser: 'chrome', system: 'ios', chromium: false, mobile: true, desktop: false });
  expect(detect({ userAgent: UA.chrome, userAgentData: chromium('Google Chrome', 'macOS') })).toEqual({
    browser: 'chrome', system: 'macos', chromium: true, mobile: false, desktop: false,
  });
  expect(detect({ userAgent: UA.chrome, userAgentData: chromium('Microsoft Edge', 'Windows') })).toMatchObject({ browser: 'edge', system: 'windows' });
  expect(detect({ userAgent: UA.chrome, userAgentData: chromium('Brave', 'Linux') })).toMatchObject({ browser: 'brave', system: 'linux' });
  expect(detect({ userAgent: UA.chrome, userAgentData: chromium('', 'Chrome OS') })).toMatchObject({ browser: 'chromium', system: 'chromeos' });
  expect(detect({ userAgent: UA.chrome, userAgentData: chromium('Google Chrome', 'Android', true) })).toMatchObject({ system: 'android', mobile: true });
  expect(detect()).toEqual({ browser: '', system: '', chromium: false, mobile: false, desktop: false });
});

test('the desktop app is told from a browser, and has no browser to name', () => {
  expect(detect({ userAgent: UA.desktop, userAgentData: chromium('', 'macOS') })).toEqual({
    browser: '', system: 'macos', chromium: true, mobile: false, desktop: true,
  });
  expect(named('desktop-linux')).toEqual({ browser: '', system: 'linux', chromium: true, mobile: false, desktop: true });
});

test('a setup can be named', () => {
  expect(named('firefox-linux')).toEqual({ browser: 'firefox', system: 'linux', chromium: false, mobile: false, desktop: false });
  expect(named('Edge-Windows')).toEqual({ browser: 'edge', system: 'windows', chromium: true, mobile: false, desktop: false });
  expect(named('chrome-ios')).toEqual({ browser: 'chrome', system: 'ios', chromium: false, mobile: true, desktop: false });
  expect(named('chrome-android')).toMatchObject({ chromium: true, mobile: true });
  for (const text of ['', null, 'other', 'firefox']) expect(named(text), String(text)).toBe(null);
});

// What works at a setup, as "name:route", and the names of what does not.
function at(text, options) {
  const sources = sourcesFor(typeof text === 'string' ? named(text) : text, options);
  return { works: sources.filter((s) => s.ok).map((s) => `${s.name}:${s.route}`), lacks: sources.filter((s) => !s.ok).map((s) => s.name), of: (name) => sources.find((s) => s.name === name) };
}
const SETUPS = ['chrome-macos', 'edge-windows', 'brave-linux', 'chrome-chromeos', 'firefox-macos', 'firefox-windows', 'firefox-linux', 'safari-macos', 'safari-ios', 'chrome-ios', 'safari-ipados', 'chrome-android', 'firefox-android', 'desktop-macos', 'desktop-windows', 'desktop-linux'];
const EVERY = ['tab:tab', 'app:screen', 'files:files', 'mic:mic', 'line:mic'];

test('each setup is offered only what works there, in the order it is asked about', () => {
  for (const setup of ['chrome-macos', 'edge-windows', 'chrome-chromeos']) expect(at(setup).works, setup).toEqual(EVERY);
  // Linux passes on a tab's sound and not the computer's.
  expect(at('brave-linux')).toMatchObject({ works: ['tab:tab', 'files:files', 'mic:mic', 'line:mic'], lacks: ['app'] });
  // Firefox on Linux hears the computer through a monitor, which it lists as a microphone.
  expect(at('firefox-linux')).toMatchObject({ works: ['app:mic', 'files:files', 'mic:mic', 'line:mic'], lacks: ['tab'] });
  for (const setup of ['firefox-macos', 'firefox-windows', 'safari-macos']) expect(at(setup), setup).toMatchObject({ works: ['files:files', 'mic:mic', 'line:mic'], lacks: ['tab', 'app'] });
  for (const setup of ['safari-ios', 'chrome-ios', 'safari-ipados', 'chrome-android', 'firefox-android']) expect(at(setup), setup).toMatchObject({ works: ['files:files', 'mic:mic'], lacks: ['tab', 'app', 'line'] });
  // The desktop app hears the computer for the asking, and has no tabs to speak of.
  for (const setup of ['desktop-macos', 'desktop-windows', 'desktop-linux']) expect(at(setup), setup).toMatchObject({ works: ['app:system', 'files:files', 'mic:mic', 'line:mic'], lacks: [] });
  expect(at(detect())).toMatchObject({ works: ['files:files', 'mic:mic', 'line:mic'], lacks: ['tab', 'app'] });
});

test('a browser without the sharing call or the microphone call is not offered what needs it', () => {
  expect(at('chrome-macos', { displayMedia: false })).toMatchObject({ works: ['files:files', 'mic:mic', 'line:mic'], lacks: ['tab', 'app'] });
  expect(at('chrome-macos', { inputs: false })).toMatchObject({ works: ['tab:tab', 'app:screen', 'files:files'], lacks: ['mic', 'line'] });
  expect(at('firefox-linux', { inputs: false })).toMatchObject({ works: ['files:files'], lacks: ['tab', 'app', 'mic', 'line'] });
  // Files always work.
  for (const setup of SETUPS) expect(at(setup, { displayMedia: false, inputs: false }).works, setup).toContain('files:files');
});

test('what does not work says why, and offers a way round only where there is one', () => {
  for (const setup of SETUPS) {
    for (const options of [{}, { displayMedia: false }, { inputs: false }]) {
      for (const source of sourcesFor(named(setup), options)) {
        const where = `${setup} ${source.name}`;
        expect(source.label.length, where).toBeGreaterThan(10);
        if (source.ok) expect([source.blurb.length > 10, source.why, source.fix], where).toEqual([true, '', []]);
        else expect([source.why.length > 15, source.route], where).toEqual([true, null]);
        for (const words of [source.blurb, source.why]) {
          expect(words.length, where).toBeLessThanOrEqual(150);
          expect(words, where).not.toMatch(/undefined|null|\.$/);
        }
      }
    }
  }
  expect(at('firefox-macos').of('tab')).toMatchObject({ why: 'firefox won’t share a tab’s sound. chrome, edge and brave will', fix: ['browser'] });
  expect(at('firefox-macos').of('app').fix).toEqual(['browser', 'app']);
  expect(at('brave-linux').of('app').fix).toEqual(['app']);
  // Another browser is no help on a phone, nor is an app that does not run there.
  for (const name of ['tab', 'app', 'line']) expect(at('safari-ios').of(name).fix, name).toEqual([]);
});

test('the answers name the machine the visitor is on', () => {
  const files = (where) => sourcesFor(where).find((s) => s.name === 'files').label;
  expect(files(named('chrome-macos'))).toBe('on my pc as audio files (flac/mp3 etc)');
  expect(files(named('safari-ios'))).toBe('on my phone as audio files (flac/mp3 etc)');
  expect(files(named('safari-ipados'))).toBe('on my tablet as audio files (flac/mp3 etc)');
  // A tablet with Android says it is not a mobile, and still has no tab to share.
  const tablet = detect({ userAgent: UA.chrome, userAgentData: chromium('Google Chrome', 'Android') });
  expect(files(tablet)).toMatch(/^on my tablet/);
  expect(at(tablet).works).toEqual(['files:files', 'mic:mic']);
  expect(setupOf(named('firefox-macos'))).toBe('firefox on macos');
  expect(setupOf(named('desktop-linux'))).toBe('pulsr on linux');
  expect(setupOf(detect())).toBe('this browser');
});

test('the control desk is had only in the desktop app, where it is offered', () => {
  expect(deskFor(named('desktop-macos'), true)).toEqual({ ok: true, why: '' });
  expect(deskFor(named('desktop-linux'), false)).toEqual({ ok: false, why: 'mac and windows only' });
  // A page is never offered it, whatever it is told.
  for (const setup of ['chrome-macos', 'chrome-linux', 'safari-ios']) expect(deskFor(named(setup), true), setup).toBeNull();
});

test('appFor: the desktop app is offered everywhere but inside itself, with what it runs on', () => {
  const systems = { 'chrome-macos': 'mac', 'firefox-linux': 'linux', 'edge-windows': 'windows', 'safari-ios': '', 'chrome-android': '', 'chrome-chromeos': '' };
  for (const [setup, system] of Object.entries(systems)) {
    expect(appFor(named(setup)).system, setup).toBe(system);
    expect(appFor(named(setup)).blurb, setup).toMatch(/^for (your computer: )?mac, windows (and|or) linux/);
  }
  expect(appFor(detect({})).system).toBe('');
  expect(appFor(named('safari-ios')).blurb).toMatch(/^for your computer/);
  // The app for Linux has no control desk, so it is not promised there.
  expect(appFor(named('chrome-linux')).blurb).toMatch(/VJ control mode is on mac and windows only$/);
  expect(appFor(named('desktop-macos'))).toBeNull();
  expect(APP_PAGE).toMatch(/^https:\/\/github\.com\/1337raspberry\/pulsrweb\/releases\/latest$/);
});
