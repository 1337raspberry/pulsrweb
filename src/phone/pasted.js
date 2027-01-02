// A look pasted into an app on a phone: the text of one, a link to one, or a message with either in it.
import { SETTINGS, decode, readLook } from '../settings.js';

// The look a link leaves unsaid is the one the site opens on, whatever this page opens on.
const UNSAID = 'preset=division';
const CHOSEN = new Map(SETTINGS.filter((s) => s.choices).map((s) => [s.name, s]));

// Whether `part` of a look asks for something that this pulsr has not got: an app may leave looks out, and a
// newer pulsr has more of them.
function isLacking(part) {
  const name = part.split('=')[0];
  return part.includes('=') && CHOSEN.has(name) && Object.keys(decode(part).values).length === 0;
}

// Returns { look }, the text to put on, or { why }: `none` where there is no look in `text`, `lacking` where
// it is made of something that is not here.
export function readPasted(text) {
  for (const word of String(text ?? '').split(/\s+/)) {
    const written = word.slice(word.indexOf('#') + 1);
    const parts = written.split('&');
    if (!readLook(written) && !parts.some(isLacking)) continue;
    const look = parts.some((part) => part.startsWith('preset=')) ? written : `${UNSAID}&${written}`;
    return look.split('&').some(isLacking) ? { why: 'lacking' } : { look };
  }
  return { why: 'none' };
}
