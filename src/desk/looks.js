// The desk's pictures of the looks and of the parts of one: the page's own sheet (src/ui/looks.js),
// over the two columns of settings on the right, so that the preview, the sound, the show, the
// bank and the look's own column stay in sight. That column has every part on a row of its
// own, so the sheet needs no column of its own here. What is picked and kept is sent to the
// output page, and the marks follow what the page publishes.
import { createLooks } from '../ui/looks.js';
import { partsOf } from '../parts.js';

// `link` is the channel to the output page. Returns `{ render(state, changed), swap(part), toggle(),
// hide() }`, where `swap` opens the pictures of a part, or closes them if they are open.
export function createDeskLooks({ link }) {
  const looks = createLooks({
    parent: document.getElementById('desk'),
    onPick: (name) => link.send('pickPreset', name),
    onSlot: (n) => link.send('pickSlot', n),
    onKeep: (name) => link.send('keepPreset', name),
    onEmpty: (n) => link.send('remove', n),
    parts: () => (link.state.values ? partsOf(link.state.values) : []),
    // The colours, two settings in one, have lists of their own in the look's column.
    onTake: (changes) => Object.entries(changes).forEach(([name, value]) => link.send('set', name, value)),
  });
  return {
    render(state, changed) {
      if (changed.has('values') && state.values) {
        looks.showPreset(state.values.preset);
        looks.showParts();
      }
      if (changed.has('bank')) looks.showBank(state.bank?.slots ?? [], state.bank?.on ?? 0);
      if (changed.has('wanted')) looks.showWanted(state.wanted ?? null);
    },
    swap: looks.swap,
    toggle: looks.toggle,
    hide: looks.hide,
  };
}
