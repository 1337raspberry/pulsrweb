// What a setting does, in a bubble beside its name while the pointer is on it. There is one
// bubble for the whole page, which the options and the looks' panel both use.

// How much room, in pixels, the bubble needs beside a panel. With less it goes over the name.
const ROOM = 200;
// How far it stands off the panel or the name, in pixels.
const GAP = 8;

export function createHelp() {
  const bubble = document.createElement('div');
  bubble.id = 'help';
  bubble.setAttribute('role', 'tooltip');
  bubble.hidden = true;
  document.body.append(bubble);

  function place(label, panel, side) {
    const at = label.getBoundingClientRect();
    const box = panel.getBoundingClientRect();
    const beside = (side === 'left' ? box.left : window.innerWidth - box.right) > ROOM;
    bubble.classList.toggle('over', !beside);
    Object.assign(bubble.style, {
      top: `${beside ? at.top + at.height / 2 : at.top - GAP}px`,
      left: beside && side === 'left' ? 'auto' : `${beside ? box.right + GAP : at.left}px`,
      right: beside && side === 'left' ? `${window.innerWidth - box.left + GAP}px` : 'auto',
    });
  }

  return {
    // For the rows of `panel`, with the bubble on its `side` ('left' or 'right'): gives
    // `explain(row, text)`, which has the name of `row` say `text`.
    beside: (panel, side) => (row, text) => {
      const label = row.querySelector('.tp-lblv_l');
      if (!label || !text) return;
      label.classList.add('explained');
      label.addEventListener('pointerenter', () => {
        bubble.textContent = text;
        place(label, panel, side);
        bubble.hidden = false;
      });
      label.addEventListener('pointerleave', () => { bubble.hidden = true; });
    },
    hide() { bubble.hidden = true; },
  };
}
