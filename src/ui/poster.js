// The two lines of large type around the ridge on the cover, set like a record sleeve: a
// title spread across the top and a line of the same width underneath, which is a button.
// Round any look but the sleeve's they are a small bar along the bottom (styles.css).
// Where the desktop app offers output mode, the cover also has a box in its corner that
// switches to it.

import { posterWidth } from '../scene/view-math.js';

const $ = (id) => document.getElementById(id);

// `onDesk`, given only where output mode is offered, is what the corner's box does.
export function createPoster({ onPrompt, onDesk = null }) {
  const title = $('title');
  const prompt = $('prompt');
  const toDesk = $('todesk');
  const words = document.createRange();

  // One span per letter, so the title can be spread to the poster's width.
  const text = title.textContent.trim();
  title.setAttribute('aria-label', text);
  title.replaceChildren(
    ...[...text].map((letter) => {
      const span = document.createElement('span');
      span.textContent = letter;
      span.setAttribute('aria-hidden', 'true');
      return span;
    }),
  );

  // Sizes the poster for the window, then the prompt's type so its text spans the poster.
  function fit() {
    const width = posterWidth(window.innerWidth, window.innerHeight);
    document.documentElement.style.setProperty('--poster', `${width}px`);
    // Measured as it is on the sleeve, which the bar has smaller and in lower case.
    Object.assign(prompt.style, { fontSize: '100px', textTransform: 'none' });
    words.selectNodeContents(prompt);
    const natural = words.getBoundingClientRect().width;
    Object.assign(prompt.style, { fontSize: '', textTransform: '' });
    if (natural > 0) prompt.style.setProperty('--wide', `${(100 * width) / natural}px`);
  }

  prompt.addEventListener('click', () => onPrompt());
  if (onDesk) {
    toDesk.hidden = false;
    toDesk.addEventListener('click', () => onDesk());
  }
  window.addEventListener('resize', fit);
  fit();

  return { fit };
}
