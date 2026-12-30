import { APP_PAGE, setupOf } from '../ways.js';
import { createTrail } from './trail.js';

const $ = (id) => document.getElementById(id);

// What goes with a share besides its sound, for each way of sharing. The page asks for the
// picture only because the browser gives no sound without one; it is never read.
const PRIVATE = 'pulsr only listens: the picture is never used, and nothing you share leaves your computer';

// For each way of sharing: what to do, what the browser's picker shows and what to do in it,
// and the words that lead to the other way.
export const GUIDES = {
  tab: {
    private: `chrome sends the tab’s picture along with its sound. ${PRIVATE}`,
    other: 'music in an app, not a tab? share your whole screen instead',
    panes: ['Chrome tab', 'Window'],
    chosen: 0,
    row: 'The tab your music is in',
    audio: 'Share with tab audio',
    lead: 'put some music on in another tab. then click share, pick that tab and click “Share with audio”',
    steps: ['pick the tab your music is in', 'leave “Share with tab audio” on', 'click “Share with audio”'],
    note: '',
  },
  screen: {
    private: `chrome sends your screen’s picture along with the computer’s sound. ${PRIVATE}`,
    other: 'music in a tab? share just that tab instead',
    panes: ['Chrome tab', 'Window', 'Entire screen'],
    chosen: 2,
    row: 'Your screen',
    audio: 'Share with system audio',
    lead: 'put some music on in any app or player. then click share, pick your whole screen, switch its audio on and click “Share with audio”',
    steps: ['pick “Entire screen”, then your screen', 'switch on the audio along the bottom; it starts off', 'click “Share with audio”'],
    note: 'A Mac asks once for permission in System Settings, and Chrome may need a restart afterwards.',
  },
};

// Why the desktop app could not hear the computer, by system.
const UNHEARD = {
  macos:
    'pulsr could not hear this computer. Allow it under System Settings, Privacy & Security, Screen & System Audio ' +
    'Recording, System Audio Recording Only, then start again. It needs macOS 14.2 or later.',
  other: 'pulsr could not hear this computer. Your own files and sound inputs still work.',
};

// Says what went wrong with a share and what to do about it, on the setup `where` (from
// `detect`).
export function explainFailure(where, route, result) {
  if (result.why === 'nofiles') return 'None of those were music files.';
  if (route === 'system') return UNHEARD[where.system] ?? UNHEARD.other;
  if (result.why === 'cancelled') return route === 'mic' ? 'No input was allowed.' : 'Nothing was shared.';
  if (result.why === 'blocked') {
    return (
      'macOS blocked the share. Allow Chrome under System Settings, Privacy & Security, ' +
      'Screen & System Audio Recording, then restart Chrome.'
    );
  }
  if (result.why === 'noaudio') {
    if (route === 'mic') return where.desktop ? 'That input gave no sound.' : 'The microphone gave no sound.';
    if (route === 'tab' && result.surface !== 'browser') {
      return 'A window was shared, and a window comes without sound here. Pick from the “Chrome tab” list instead.';
    }
    if (route === 'tab') {
      return 'That tab came through without sound: “Share with tab audio” was off. It is the switch along the bottom of Chrome’s box.';
    }
    return 'That came through without sound: the audio switch along the bottom of Chrome’s box starts off.';
  }
  return result.error ? `That did not work: ${result.error.message}` : 'That did not work.';
}

const make = (tag, props = {}, ...children) => {
  const element = Object.assign(document.createElement(tag), props);
  element.append(...children);
  return element;
};

// The steps, each a question or a thing to do, one on screen at a time:
// - 'what': what the visitor came for: to watch, the desktop app (inside it, its control desk)
//   or the discord;
// - 'where': where the music is. What works on this setup is a button; what does not is said
//   under those, with why not and what would;
// - 'guide': a picture of the browser's own picker, for a tab or the screen, whose share
//   button opens the real one;
// - 'input': which of the sound inputs, for a line in, once the browser has allowed them.
const STEPS = ['what', 'where', 'guide', 'input'];
// Where `back` goes from each where the browser's history has nothing to go back to.
const BEFORE = { what: null, where: 'what', guide: 'where', input: 'where' };

// The introduction. `where` is the setup (from `detect`), `sources` the places the music may
// be (`sourcesFor`), `desk` whether the control desk can be had (`deskFor`), or null in a
// browser, and `app` what to say of the desktop app (`appFor`), or null inside it. `onStart(route, source)` gets
// 'tab', 'screen', 'system', 'files' or 'mic' and the name of the place it is for;
// `onDesk()` opens the control desk; `onInput(input)` gets the input picked; and `onStep(step)`
// is told when the visitor goes back or forward to a step, with null for the cover: it is for
// the page to open the introduction there, or not.
export function createIntro({ where, sources, desk, app = null, onStart, onDesk = () => {}, onInput = () => {}, onStep }) {
  // The way of sharing the guide describes and its button starts.
  let chosen = 'tab';
  let step = 'what';

  // Steps gone to through the browser. A guide is for one way of sharing, and an input can
  // only be picked while one is in use.
  const come = (to, route) => {
    if (to === 'guide' && Object.hasOwn(GUIDES, route)) showGuide(route);
    onStep(to === 'input' || (to && !STEPS.includes(to)) ? 'where' : to);
  };
  const trail = createTrail({ onStep: come });

  function showGuide(route) {
    const guide = GUIDES[route];
    chosen = route;
    $('private').textContent = guide.private;
    $('switch').textContent = guide.other;
    $('lead').textContent = guide.lead;
    // The mock of the picker: its panes, the row to pick and the audio switch.
    $('m-panes').replaceChildren(...guide.panes.map((name, i) => make('span', { textContent: name, className: i === guide.chosen ? 'on' : '' })));
    $('m-row').textContent = guide.row;
    $('m-audio').textContent = guide.audio;
    $('steps').replaceChildren(...guide.steps.map((text) => make('li', { textContent: text })));
    $('note').textContent = guide.note;
    $('note').hidden = !guide.note;
  }

  function say(notice) {
    $('notice').textContent = notice;
    $('notice').hidden = !notice;
  }

  function setStep(to) {
    step = to;
    for (const name of STEPS) $(`step-${name}`).hidden = name !== to;
    $('about').hidden = true;
    $('intro').scrollTop = 0;
    if (!$('intro').hidden) $(`step-${to}`).querySelector('button:not([hidden])')?.focus({ preventScroll: true });
  }

  // Goes on to `to` from a click, which leaves behind what went wrong before it.
  function go(to) {
    say('');
    setStep(to);
    trail.visit(to, to === 'guide' ? chosen : null);
  }

  function setBusy(busy) {
    for (const button of $('card').querySelectorAll('button')) button.disabled = busy;
  }

  // Opens at `at`, the first step unless told. `notice` is a line about what just went wrong.
  function open({ notice = '', at = 'what' } = {}) {
    $('intro').hidden = false;
    say(notice);
    setBusy(false);
    setStep(at);
    trail.visit(at, at === 'guide' ? chosen : null);
  }

  // Shows only the opening words and `notice`, with no way to start: for when nothing can be drawn.
  function fail(notice) {
    $('intro').hidden = false;
    say(notice);
    for (const name of STEPS) $(`step-${name}`).hidden = true;
    $('about').hidden = false;
    $('back').hidden = true;
  }

  function hide() {
    $('intro').hidden = true;
    setBusy(false);
  }

  const back = () => {
    if (!trail.back()) onStep(BEFORE[step]);
  };

  const explain = (route, result) => explainFailure(where, route, result);

  // The inputs to pick from ({ id, label, loopback } each), the one whose id is `current` first
  // filled in, as it is the one being heard.
  function askInput(inputs, current, notice = '') {
    $('which').replaceChildren(
      ...inputs.map((input) => {
        const on = input.id === current;
        const said = [on && 'the one pulsr is hearing now', input.loopback && 'this computer’s own sound'].filter(Boolean).join('. ');
        const button = make('button', { className: on ? 'way main' : 'way' }, make('b', { textContent: input.label }), ...(said ? [make('span', { textContent: said })] : []));
        button.addEventListener('click', () => onInput(input));
        return button;
      }),
    );
    open({ notice, at: 'input' });
  }

  const appLink = (text) => make('a', { className: 'link', href: APP_PAGE, target: '_blank', rel: 'noopener', textContent: text });

  // The places the music may be: what works here first, the first of it filled in, then what
  // does not, as plain words.
  function listSources() {
    const works = sources.filter(({ ok }) => ok);
    const lacking = sources.filter(({ ok }) => !ok);
    $('sources').replaceChildren(
      ...works.map(({ name, route, label, blurb }, i) => {
        const button = make('button', { className: i === 0 ? 'way main' : 'way', id: `from-${name}` }, make('b', { textContent: label }), make('span', { textContent: blurb }));
        button.addEventListener('click', () => {
          // Sharing is walked through first; everything else starts at once.
          if (route === 'tab' || route === 'screen') {
            showGuide(route);
            go('guide');
          } else onStart(route, name);
        });
        return button;
      }),
    );
    $('cannot').hidden = lacking.length === 0;
    $('cannot-who').textContent = `${setupOf(where)} can’t do ${lacking.length === 1 ? 'this' : 'these'}`;
    $('lacking').replaceChildren(
      ...lacking.map(({ name, label, why, fix }) => {
        const words = make('span', { textContent: why });
        if (fix.includes('app')) words.append('. ', appLink('get it here'));
        return make('div', { className: 'way off', id: `no-${name}` }, make('b', { textContent: label }), words);
      }),
    );
    $('copylink').hidden = !navigator.clipboard || !lacking.some(({ fix }) => fix.includes('browser'));
  }

  $('watch').addEventListener('click', () => go('where'));
  $('godesk').addEventListener('click', () => onDesk());
  // From the picture of one picker to the picture of the other.
  $('switch').addEventListener('click', () => {
    showGuide(chosen === 'tab' ? 'screen' : 'tab');
    go('guide');
  });
  $('sharenow').addEventListener('click', () => onStart(chosen, chosen === 'tab' ? 'tab' : 'app'));
  $('back').addEventListener('click', back);
  $('copylink').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(location.href);
      $('copylink').textContent = 'copied, now paste it there';
    } catch {
      $('copylink').textContent = 'copy it from the address bar';
    }
  });

  // In a browser the app is offered in the desk's place.
  if (desk) {
    $('godesk').hidden = !desk.ok;
    $('nodesk').hidden = desk.ok;
    $('nodesk-why').textContent = desk.why;
  }
  if (app) {
    for (const id of ['appnote', 'getapp']) {
      $(id).href = APP_PAGE;
      $(id).hidden = false;
    }
    $('getapp-for').textContent = app.blurb;
  }
  $('m-site').textContent = location.host;
  showGuide('tab');
  listSources();
  $('other').hidden = !['tab', 'screen'].every((route) => sources.some((source) => source.route === route));

  return {
    open, hide, fail, setBusy, showGuide, askInput, explain, back,
    // The step the page was on when it was loaded again, or null for the cover.
    left() {
      const was = trail.left();
      if (was?.step === 'guide' && Object.hasOwn(GUIDES, was.route)) showGuide(was.route);
      if (!was) return null;
      return was.step === 'input' || !STEPS.includes(was.step) ? 'where' : was.step;
    },
    // The visitor is on the cover again, or past the way in: its steps leave the browser's history.
    leave: trail.leave,
  };
}
