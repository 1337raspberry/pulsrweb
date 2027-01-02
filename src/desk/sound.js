// The desk's sound section: where the output page's sound comes from (this computer, the
// person's own files, a microphone or line in, or the test signal), how loud it is, stop
// and start, and for files back, a seek bar and next. All of it acts on the output page,
// which does the listening; the desk only shows what the page says.
import { toTransfer } from '../link/files.js';
import { clock } from '../ui/transport.js';

// The quietest level the meter shows, in dB below full scale; quieter reads as empty.
const METER_FLOOR_DB = -48;
// How long a source picked is shown while the page has not yet said it is on, in ms.
const PICK_WAIT_MS = 3000;

const $ = (id) => document.getElementById(id);

// A level (linear, 0 to 1) as the share of the meter lit, on a scale of decibels, so that
// quiet sound still shows.
export function meterShare(level) {
  if (!(level > 0)) return 0;
  const db = 20 * Math.log10(level);
  return Math.min(1, Math.max(0, 1 - db / METER_FLOOR_DB));
}

// `link` sends the desk's actions to the output page. Returns `{ render(state, changed) }`.
export function createSound({ link }) {
  const picker = $('file-picker');
  const select = $('source-list');
  const seek = $('seek-bar');

  // What the page last said is on, or that its start button would start; and a source picked
  // here that it has not yet answered, with when it was picked.
  let current = '';
  let picked = null;
  $('open-files').addEventListener('click', () => picker.click());
  // A source starts as it is picked. Files have to be chosen first, so the list goes back to
  // what is on until they play.
  select.addEventListener('change', () => {
    if (select.value === 'files') {
      select.value = current;
      picker.click();
      return;
    }
    picked = { id: select.value, at: performance.now() };
    link.send('chooseSound', select.value);
  });
  // The chosen files' bytes are moved across to the output page, which plays them.
  picker.addEventListener('change', async () => {
    const files = [...picker.files];
    // Emptied, so that picking the same files again counts as a change.
    picker.value = '';
    if (files.length === 0) return;
    const { list, transfer } = await toTransfer(files);
    link.post('playFiles', [list], transfer);
  });
  $('start-stop').addEventListener('click', () => link.send('startOrStop'));
  $('file-back').addEventListener('click', () => link.send('previousFile'));
  $('file-next').addEventListener('click', () => link.send('nextFile'));

  // Set while the seek bar is held, so the file's own progress does not pull it back.
  let seeking = false;
  seek.addEventListener('pointerdown', () => (seeking = true));
  seek.addEventListener('input', () => {
    $('seek-at').textContent = clock(Number(seek.value));
    link.send('seek', Number(seek.value));
  });
  seek.addEventListener('change', () => {
    seeking = false;
    seek.blur();
  });
  for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, () => (seeking = false));

  // Fills the list only when it has changed, and moves it only when it is wrong, since either
  // would disturb a list that is open.
  function showSources(offered) {
    if (!offered?.list?.length) return;
    const wanted = JSON.stringify(offered.list);
    if (select.dataset.list !== wanted) {
      select.dataset.list = wanted;
      select.replaceChildren(...offered.list.map(({ id, label }) => new Option(label, id)));
      select.value = current;
    }
    current = offered.current ?? '';
    if (picked && (picked.id === current || performance.now() - picked.at > PICK_WAIT_MS)) picked = null;
    const shown = picked?.id ?? current;
    if (select.value !== shown) select.value = shown;
  }

  function showProgress(progress) {
    $('seek-row').hidden = !progress;
    if (!progress || seeking) return;
    seek.max = String(progress.duration || 1);
    seek.disabled = !(progress.duration > 0);
    seek.value = String(progress.time);
    $('seek-at').textContent = clock(progress.time);
    $('seek-length').textContent = progress.duration > 0 ? clock(progress.duration) : '-:--';
  }

  return {
    render(state, changed) {
      if (!changed.has('sound') && !changed.has('view')) return;
      const sound = state.sound ?? {};
      $('meter-level').style.width = `${(meterShare(sound.level) * 100).toFixed(1)}%`;
      $('start-stop').textContent = sound.status?.label || 'listen';
      // Files are bytes the desk handed over, so they do not come across a switch of mode.
      $('files-again').hidden = state.view !== 'waiting';
      $('file-back').hidden = !sound.files;
      $('file-next').hidden = !sound.files;
      showSources(sound.inputs);
      showProgress(sound.files ? sound.progress : null);
    },
  };
}
