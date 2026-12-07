// The desk's output section: the size the picture goes out at, the display a projector
// window shows it on, the name other apps see it under (fixed), and the way back to the
// single window. The size and the display are the app's to change, not the output page's.
import { OUTPUT_SIZES } from '../../desktop/sizes.js';

// The frame rate the picture goes out at, which is fixed, in frames a second.
const FRAME_RATE = 60;

const $ = (id) => document.getElementById(id);

// A size as the list shows it, such as "1920×1080", with the tall one called portrait.
export const sizeLabel = ({ width, height }) => `${width}×${height}${height > width ? ' portrait' : ''}`;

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

  return {
    facts(facts) {
      if (!facts?.size) return;
      current = facts.size.name;
      if (!asking) select.value = current;
      $('output-name').textContent = `${sender} on · "${facts.name}" · ${FRAME_RATE} fps`;
    },
  };
}
