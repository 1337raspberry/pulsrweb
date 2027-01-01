// Changes made to a look by hand, to be taken back one at a time, the newest first. Each is
// kept as the settings it changed and what they were, so that taking it back leaves
// everything else alone.

// How many are kept.
const MOST = 60;
// A slider being dragged changes its setting many times over. Changes to one slider no further
// apart than this, in ms, are one change.
const TOGETHER_MS = 700;

// The settings that differ between two looks, each with its value in the first. A palette put on
// starts at its own first colours, so one that changed has its colours with it, even where both
// palettes have colours of that name.
function changedFrom(before, after) {
  const repainted = after.palette !== before.palette;
  return Object.fromEntries(Object.entries(before).filter(([name, value]) => after[name] !== value || (repainted && name === 'colours')));
}

export function createUndo() {
  let kept = [];
  return {
    // Keeps the change that took the look from `before` to `after`, at `now` in ms. `slider`
    // names the slider that made it, where one did.
    note(before, after, now, slider = null) {
      const was = changedFrom(before, after);
      if (Object.keys(was).length === 0) return;
      const last = kept.at(-1);
      if (slider && last?.slider === slider && now - last.at < TOGETHER_MS) {
        last.was = { ...was, ...last.was };
        last.at = now;
        return;
      }
      kept.push({ was, slider, at: now });
      if (kept.length > MOST) kept.shift();
    },
    // The newest change, as the settings to put back and what each was, or null for none.
    take: () => kept.pop()?.was ?? null,
    get any() { return kept.length > 0; },
    // All there are, to be handed to `put` again when the look they were made to comes back.
    all: () => [...kept],
    put(changes = []) { kept = [...changes]; },
  };
}
