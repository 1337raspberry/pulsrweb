// The desk's pictures of the looks: the page's own sheet (src/ui/looks.js) over the desk's
// lower row, so that the preview, the sound and the show stay in sight. What is picked and
// kept is sent to the output page, and the marks follow what the page publishes.
import { createLooks } from '../ui/looks.js';

// `link` is the channel to the output page. Returns `{ render(state, changed), toggle(), hide() }`.
export function createDeskLooks({ link }) {
  const looks = createLooks({
    parent: document.getElementById('desk'),
    onPick: (name) => link.send('pickPreset', name),
    onSlot: (n) => link.send('pickSlot', n),
    onKeep: (name) => link.send('keepPreset', name),
    onEmpty: (n) => link.send('remove', n),
  });
  return {
    render(state, changed) {
      if (changed.has('values') && state.values) looks.showPreset(state.values.preset);
      if (changed.has('bank')) looks.showBank(state.bank?.slots ?? [], state.bank?.on ?? 0);
      if (changed.has('wanted')) looks.showWanted(state.wanted ?? null);
    },
    toggle: looks.toggle,
    hide: looks.hide,
  };
}
