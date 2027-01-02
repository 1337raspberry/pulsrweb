// Which browser and system the page is on, and which ways of getting music in are known to
// work there. The introduction asks where the music is and says, of each answer that cannot
// work here, why not and what would. The page also runs inside the desktop app, which hears
// the computer's own sound without anything being shared.

// Where the desktop app's installers are: the newest release.
export const APP_PAGE = 'https://github.com/1337raspberry/pulsrweb/releases/latest';
// The systems the desktop app is built for, as the page names them.
const APP_FOR = { macos: 'mac', windows: 'windows', linux: 'linux' };

// What the page says of the desktop app at `where`: null inside the app itself, otherwise
// `{ system, blurb }`: the visitor's own system where the app runs on it and '' where it does
// not (a phone, a tablet, anything unknown), and what the app runs on. The control desk is not
// in the Linux one, which only those it is for need telling.
export function appFor(where) {
  if (where.desktop) return null;
  const system = where.mobile ? '' : (APP_FOR[where.system] ?? '');
  const runs = 'for mac, windows and linux';
  if (system === 'linux') return { system, blurb: `${runs}. VJ control mode is on mac and windows only` };
  return { system, blurb: isHandheld(where) ? 'for your computer: mac, windows or linux' : runs };
}

// Browsers built on Chromium, by the names they are shown under.
const CHROMIUM = ['chrome', 'edge', 'brave', 'opera', 'vivaldi', 'arc', 'chromium'];
const MOBILE = ['android', 'ios', 'ipados'];

const BRANDS = { 'Google Chrome': 'chrome', 'Microsoft Edge': 'edge', 'Chromium': 'chromium' };
const PLATFORMS = { 'macOS': 'macos', 'Windows': 'windows', 'Linux': 'linux', 'Chrome OS': 'chromeos', 'Chromium OS': 'chromeos', 'Android': 'android' };
// The made-up brand Chromium lists beside the real ones ("Not A;Brand" and the like).
const FILLER = /^not[^a-z]*a[^a-z]*brand$/i;

function browserOf(userAgent, brands) {
  if (brands.some((entry) => entry.brand === 'Chromium')) {
    const named = brands.find((entry) => entry.brand !== 'Chromium' && !FILLER.test(entry.brand));
    return named ? (BRANDS[named.brand] ?? named.brand.toLowerCase()) : 'chromium';
  }
  if (/Firefox\/|FxiOS\//.test(userAgent)) return 'firefox';
  if (/EdgiOS\//.test(userAgent)) return 'edge';
  if (/CriOS\//.test(userAgent)) return 'chrome';
  if (/Safari\//.test(userAgent) && /Version\//.test(userAgent)) return 'safari';
  return '';
}

function systemOf(userAgent, platform, maxTouchPoints) {
  if (PLATFORMS[platform]) return PLATFORMS[platform];
  if (/Android/.test(userAgent)) return 'android';
  if (/iPhone|iPod/.test(userAgent)) return 'ios';
  // An iPad says it is a Mac, and is told from one by its touch screen.
  if (/iPad/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1)) return 'ipados';
  if (/Macintosh|Mac OS X/.test(userAgent)) return 'macos';
  if (/Windows/.test(userAgent)) return 'windows';
  if (/CrOS/.test(userAgent)) return 'chromeos';
  if (/Linux|X11/.test(userAgent)) return 'linux';
  return '';
}

// Where the page is, from what the browser says of itself: { browser, system, chromium,
// mobile, desktop }, the names lower-case and empty where they cannot be told. `chromium`
// is about the engine, so Chrome on an iPhone, which is Safari underneath, is not.
// `desktop` is the desktop app, which is no browser and so has no name for one.
export function detect({ userAgent = '', userAgentData = null, maxTouchPoints = 0 } = {}) {
  const brands = userAgentData?.brands ?? [];
  const system = systemOf(userAgent, userAgentData?.platform ?? '', maxTouchPoints);
  const desktop = /\bElectron\//.test(userAgent);
  return {
    browser: desktop ? '' : browserOf(userAgent, brands),
    system,
    chromium: brands.some((entry) => entry.brand === 'Chromium'),
    mobile: userAgentData?.mobile ?? MOBILE.includes(system),
    desktop,
  };
}

// A browser and system by name, as in "firefox-linux", for seeing the page as another
// setup does; "desktop-linux" and the like are the desktop app. Null for anything else.
export function named(text) {
  const [browser, system] = (text || '').toLowerCase().split('-');
  if (!browser || !system) return null;
  const mobile = MOBILE.includes(system);
  if (browser === 'desktop') return { browser: '', system, chromium: true, mobile: false, desktop: true };
  return { browser, system, chromium: CHROMIUM.includes(browser) && system !== 'ios' && system !== 'ipados', mobile, desktop: false };
}

// What the visitor would call what they are on.
const isHandheld = (where) => where.mobile || MOBILE.includes(where.system);
function machineOf(where) {
  if (!isHandheld(where)) return 'pc';
  // A tablet with Android says it is not a mobile.
  return where.system === 'ipados' || !where.mobile ? 'tablet' : 'phone';
}

// The setup in words, as in "firefox on macos", with what stands in for a name not known.
export function setupOf(where) {
  const browser = where.desktop ? 'pulsr' : where.browser || 'this browser';
  return where.system ? `${browser} on ${where.system}` : browser;
}

const EVERYTHING = 'hears everything this computer plays, other streaming apps included';

// The places the music may be, in the order they are asked about, each as it stands at
// `where`: `{ name, route, ok, label, blurb, why, fix }`. `route` is what starting it asks the
// capture for, `label` is the answer in the visitor's own words and `blurb` a word on what
// happens. One that cannot work here has `ok` false, `why`, which says so and what would, and
// `fix`, the ways round it that the page can help with: 'browser', another browser on this
// computer, and 'app', the desktop app. `displayMedia` says the browser has the sharing call
// at all, and `inputs` that it lets a page ask for a microphone.
export function sourcesFor(where, { displayMedia = true, inputs = true } = {}) {
  const machine = machineOf(where);
  const handheld = isHandheld(where);
  const browser = where.browser || 'this browser';
  const linux = where.system === 'linux';
  const app = appFor(where)?.system ? ['app'] : [];
  const works = (name, route, label, blurb) => ({ name, route, ok: true, label, blurb, why: '', fix: [] });
  const cannot = (name, label, why, fix = []) => ({ name, route: null, ok: false, label, blurb: '', why, fix });
  const sources = [];

  // The app has no tabs, and to it a browser is another app like any other.
  const tab = `on my ${machine} in another tab of this browser`;
  if (!where.desktop) {
    if (handheld) sources.push(cannot('tab', tab, `a ${machine} won’t let a page hear another tab. a computer will, in chrome, edge or brave`));
    else if (!where.chromium) sources.push(cannot('tab', tab, `${browser} won’t share a tab’s sound. chrome, edge and brave will`, ['browser']));
    else if (!displayMedia) sources.push(cannot('tab', tab, 'sharing is switched off in this browser. another one built on chromium should have it', ['browser']));
    else sources.push(works('tab', 'tab', tab, 'pulsr listens in on the tab you pick'));
  }

  const other = `on my ${machine} in another app`;
  if (where.desktop) sources.push(works('app', 'system', other, 'hears everything this computer plays, browsers and other streaming apps included'));
  else if (handheld) sources.push(cannot('app', other, `a ${machine} won’t let a page hear its other apps. a computer will, in chrome or the desktop app`));
  // Firefox on Linux lists the monitor of each sound output among its microphones.
  else if (where.browser === 'firefox' && linux && inputs) {
    sources.push(works('app', 'mic', other, 'when firefox asks which microphone, pick “Monitor of <your output device>”, it mirrors everything your computer plays'));
  } else if (where.chromium && linux) sources.push(cannot('app', other, `${browser} on linux only passes on a tab’s sound. the desktop app hears everything`, app));
  // The whole computer's sound comes with a shared screen on every other system.
  else if (where.chromium && displayMedia) sources.push(works('app', 'screen', other, `${EVERYTHING}. you share your screen to do it`));
  else sources.push(cannot('app', other, `${where.chromium ? 'this browser' : browser} won’t share the computer’s sound. chrome, edge and brave will${app.length > 0 ? ', and so will the desktop app' : ''}`, ['browser', ...app]));

  sources.push(works('files', 'files', `on my ${machine} as audio files (flac/mp3 etc)`, handheld
    // On a phone or tablet there is nothing to drop.
    ? 'pick them from this device. they never leave it'
    : 'pick them, or drop them on this page. they never leave your computer'));

  const room = 'in this room, use my mic';
  const line = 'coming in via line-in';
  const deaf = 'this browser gives a page no microphone. chrome, firefox and safari do';
  sources.push(inputs ? works('mic', 'mic', room, 'pulsr listens to the room') : cannot('mic', room, deaf, handheld ? [] : ['browser']));
  if (handheld) sources.push(cannot('line', line, `a ${machine} has no line in. with an audio interface plugged in, use the mic one`));
  else sources.push(inputs ? works('line', 'mic', line, 'from a mixer, a deck or a sound card. you pick which input') : cannot('line', line, deaf, ['browser']));
  return sources;
}

// What the start button starts before anything has been chosen, given the places `sourcesFor`
// gives: a shared tab, in the app the computer's own sound, and elsewhere an input.
export function startOf(sources) {
  const offers = (route) => sources.some((source) => source.ok && source.route === route);
  return ['tab', 'system'].find(offers) ?? 'mic';
}

// Whether the control desk can be had in the desktop app, as `{ ok, why }`, or null in a browser,
// which never has it. `outputOffered` is the app's own word on it.
export function deskFor(where, outputOffered = false) {
  if (!where.desktop) return null;
  return outputOffered ? { ok: true, why: '' } : { ok: false, why: 'mac and windows only' };
}
