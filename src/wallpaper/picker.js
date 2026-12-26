// The wallpaper's own control: the look's name with a step either side of it, low in the
// middle of the screen, and the list of looks when the name is pressed. It shows while the
// mouse is near it, and cannot be pressed while it does not, so a click meant for the
// desktop never changes the look.
//
// It is drawn by the page, and works by the mouse's moves and left clicks alone, because
// that is all a wallpaper can count on being given: no keys, no wheel, and no list of the
// system's own.

// How near the mouse has to come, in the control's own pixels, and how long the control
// stays once the mouse has gone or stopped, in ms: longer with the list open, which takes
// some reading.
const NEAR_PX = 140;
const STAYS_MS = 2500;
const LIST_STAYS_MS = 10000;

// Puts the control in `parent`. `onPick(name)` is called with the look picked from `looks`.
export function createPicker({ looks, onPick, parent = document.body }) {
  const root = document.createElement('div');
  root.id = 'picker';
  const list = document.createElement('div');
  list.className = 'list';
  list.hidden = true;
  const bar = document.createElement('div');
  bar.className = 'bar';
  const button = (text, label, press) => {
    const made = document.createElement('button');
    made.textContent = text;
    if (label) made.setAttribute('aria-label', label);
    made.addEventListener('click', press);
    return made;
  };

  let on = '';
  let enabled = true;
  let scale = 1;
  let timer = 0;

  const step = (by) => onPick(looks[(looks.indexOf(on) + by + looks.length) % looks.length]);
  const name = button('', '', () => {
    list.hidden = !list.hidden;
    stay();
  });
  name.className = 'name';
  bar.append(button('‹', 'previous look', () => step(-1)), name, button('›', 'next look', () => step(1)));
  const choices = looks.map((look) => button(look, '', () => {
    list.hidden = true;
    stay();
    onPick(look);
  }));
  list.append(...choices);
  root.append(list, bar);
  parent.append(root);

  function hide() {
    clearTimeout(timer);
    root.classList.remove('up');
    list.hidden = true;
  }

  function stay() {
    clearTimeout(timer);
    timer = setTimeout(hide, list.hidden ? STAYS_MS : LIST_STAYS_MS);
  }

  window.addEventListener('mousemove', (event) => {
    if (!enabled) return;
    const box = root.getBoundingClientRect();
    const away = Math.hypot(
      Math.max(box.left - event.clientX, event.clientX - box.right, 0),
      Math.max(box.top - event.clientY, event.clientY - box.bottom, 0),
    );
    if (away > NEAR_PX * scale) return;
    root.classList.add('up');
    stay();
  });

  return {
    // Shows `look` as the one that is on, in the colours it is drawn in.
    show(look, { background, text }) {
      on = look;
      name.textContent = look;
      choices.forEach((choice, i) => choice.classList.toggle('on', looks[i] === look));
      root.style.setProperty('--ground', background);
      root.style.setProperty('--ink', text);
    },
    // Draws the control `given` times its size.
    scale(given) {
      scale = given;
      root.style.setProperty('--scale', given);
    },
    enable(given) {
      enabled = given;
      if (!enabled) hide();
    },
  };
}
