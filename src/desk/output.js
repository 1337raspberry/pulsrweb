// The desk's output section: the size the picture goes out at, the display a projector
// window shows it on (any but the desk's own) and the rate it shows frames at, the name
// other apps see it under (fixed), and the way back to the single window. The size and the display are the app's to change, not the output page's.
import { OUTPUT_SIZES } from '../../desktop/sizes.js';
import { senderName } from './preview.js';

// The frame rate the picture goes out at, which is fixed, in frames a second.
const FRAME_RATE = 60;

const $ = (id) => document.getElementById(id);

// A size as the list shows it, such as "1920×1080", with the tall one called portrait.
export const sizeLabel = ({ width, height }) => `${width}×${height}${height > width ? ' portrait' : ''}`;

// What the output section says under the projector's list, given the displays it may be
// opened on (every one but the desk's): '' while there is one.
export const projectorNone = (displays, sender) => (displays.length ? '' : `No other display, so the picture is going out to ${senderName(sender)} only.`);

// `desktop` is the app's `pulsrDesktop`, and `sender` 'syphon' or 'spout'. Returns
// `{ facts(facts) }`, to be handed each report on the output as it comes.
export function createOutput({ desktop, sender }) {
  const select = $('output-size');
  select.replaceChildren(...OUTPUT_SIZES.map((size) => new Option(sizeLabel(size), size.name)));
  let current = null;
  // Set while a size asked for has not been answered, so a report on the old size does not
  // pull the list back meanwhile.
  let asking = false;

  select.addEventListener('change', async () => {
    asking = true;
    select.disabled = true;
    try {
      // A size that is refused says why in a notice, which the notices line shows.
      const result = await desktop.setOutput({ size: select.value });
      if (!result?.ok && current) select.value = current;
    } catch {
      // The app could not be asked: the list goes back to the size that is going out.
      if (current) select.value = current;
    } finally {
      asking = false;
      select.disabled = false;
    }
  });
  $('to-single').addEventListener('click', () => desktop.switchMode({ mode: 'single' }));

  // The projector: off, or a display other than the desk's, by its id.
  const projector = $('projector');
  let shownOn = '';
  let picking = false;
  function offer(displays) {
    const list = Array.isArray(displays) ? displays : [];
    projector.replaceChildren(new Option('off', ''), ...list.map(({ id, label }) => new Option(label || `display ${id}`, String(id))));
    projector.disabled = list.length === 0;
    // A projector open on a display that is still offered stays picked.
    projector.value = list.some(({ id }) => String(id) === shownOn) ? shownOn : '';
    const none = projectorNone(list, sender);
    $('projector-none').textContent = none;
    $('projector-none').hidden = none === '';
  }
  desktop.displays().then(offer, () => offer([]));
  desktop.onDisplays?.(offer);
  projector.addEventListener('change', async () => {
    picking = true;
    try {
      const result = await desktop.setOutput({ projector: projector.value === '' ? null : Number(projector.value) });
      if (!result?.ok) projector.value = shownOn;
    } catch {
      projector.value = shownOn;
    } finally {
      picking = false;
    }
  });

  return {
    facts(facts) {
      if (!facts?.size) return;
      current = facts.size.name;
      if (!asking) select.value = current;
      $('output-name').textContent = `${sender} on · "${facts.name}" · ${FRAME_RATE} fps`;
      // The graphics adapters, with the one drawn on marked where there are two.
      $('output-graphics').textContent = facts.graphics ? `graphics: ${facts.graphics}` : '';
      $('output-graphics').hidden = !facts.graphics;
      // The rate beside the projector is the one it shows frames at, which a slow look or
      // a busy computer can bring below the rate sent.
      shownOn = facts.projector ? String(facts.projector.id) : '';
      if (!picking && [...projector.options].some((option) => option.value === shownOn)) projector.value = shownOn;
      $('projector-rate').textContent = facts.projector ? `${facts.projector.fps} fps` : '';
    },
  };
}
