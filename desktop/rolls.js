// Keeping rolls by hand: a saved roll (see src/saved-rolls.js) added as a line to a file of
// them, unless a line there already keeps the same look. The dev server (scripts/save-rolls.mjs)
// and the desktop app run from the repo both write through this.
//
// Nothing here imports from src/: the dev server starts again whenever a file its config
// imports changes, which would turn every edit to the settings into a restart. The names
// below are the page's own, and a test holds them the same.
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

export const SAVE_ROLL_PATH = '/__save-roll';
export const SAVED_ROLLS_FILE = 'rolls/saved.jsonl';
export const MOST_LINE = 8000;

// A line's roll, or null: what the page sends and the file keeps is a JSON object with a look.
function read(line) {
  if (typeof line !== 'string' || !line.trim() || line.length > MOST_LINE) return null;
  try {
    const kept = JSON.parse(line);
    return kept && typeof kept === 'object' && typeof kept.look === 'string' && kept.look ? kept : null;
  } catch {
    return null;
  }
}

// Adds the roll `text` (a line of JSON) to `file`. Returns { ok, count, already }, count
// being how many rolls the file keeps now, or { ok: false, why } for a line that is not one.
export function keepRoll(file, text) {
  const kept = read(text);
  if (!kept) return { ok: false, why: 'not a saved roll' };
  const lines = existsSync(file) ? readFileSync(file, 'utf8').split('\n').map(read).filter(Boolean) : [];
  if (lines.some((line) => line.look === kept.look)) return { ok: true, count: lines.length, already: true };
  mkdirSync(path.dirname(file), { recursive: true });
  // Written again from what was read, so a line is always one line of JSON.
  appendFileSync(file, `${JSON.stringify(kept)}\n`);
  return { ok: true, count: lines.length + 1, already: false };
}
