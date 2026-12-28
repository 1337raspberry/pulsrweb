// What stands on the shelf of `spines` and how it moves. No drawing here. The height of a
// record is 1; x runs along the shelf from its near end, and z out of it, towards the viewer.
//
// A thing on the shelf comes out as far as the band it stands in front of is loud, on the
// frame it is heard. The loudest is tipped forward as well. Every beat a new one is filed at
// the near end and all the others are shoved along, so the shelf is a history: each keeps the
// spectrum it was filed with. A drop goes along the shelf as one ripple that flicks through
// everything, and leaves something else standing in each place.
import { SPINES } from './spines-art.js';

// Where the row begins and how far along it is still kept.
export const FIRST = -0.02;
const LAST = 4.4;
// How far the loudest comes out, how far a divider always sticks out, and how far things
// stand from true, being put back by hand.
export const COMES = 0.52;
const DIVIDER = 0.07;
const UNEVEN = 0.022;
// How far the loudest is tipped, in radians, and how quickly, in seconds.
const TIPS = 0.17;
const TIPPING = 0.05;
// How quickly the row is shoved along, and a new one pushed home, in seconds, and how far out
// it starts.
const SHOVES = 0.055;
const FILES = 0.075;
const FROM = 0.5;
// A beat where none is heard, in seconds, and the least between two.
const PATIENCE = 0.85;
const LEAST = 0.2;
const QUIET = 0.03;
// A drop's ripple: how long it takes over the shelf, how long one thing is out, how far, and
// how far it is tipped.
const RUNS = 0.95;
const FLICKS = 0.5;
const FLUNG = 0.5;
const FLOPS = 0.5;
// One in so many stands on its head, and one in so many is a divider.
const HEADLONG = 13;
const DIVIDED = 17;

const ease = (x) => {
  const t = Math.min(Math.max(x, 0), 1);
  return t * t * (3 - 2 * t);
};

// The divider has no printed spine: it is not one of SPINES.
export const CARD = { kind: 'card', w: 0.014, h: 1.05 };

// `chance` gives numbers from 0 to 1, as Math.random does. `file(slot)` is called when a new
// spectrum is to be kept as number `slot`, of `slots`.
export function createShelf({ chance = Math.random, slots = 64, file = () => {} } = {}) {
  let row = [];
  let made = 0;
  let shove = 0;
  let beatAt = -9;
  let ripple = null;
  let deck = [];
  let owed = 0;

  // Every spine comes round once before any comes again.
  function deal(like = null) {
    if (!deck.length) {
      deck = SPINES.map((_, i) => i);
      for (let i = deck.length - 1; i > 0; i--) {
        const j = Math.floor(chance() * (i + 1));
        [deck[i], deck[j]] = [deck[j], deck[i]];
      }
    }
    if (!like) {
      // Two boxed sets side by side are one too many.
      const at = deck.findIndex((i) => row[0]?.kind !== SPINES[i].kind || SPINES[i].kind === 'record');
      return deck.splice(Math.max(at, 0), 1)[0];
    }
    // One that is not on the shelf already, if there is any.
    const alike = SPINES.map((_, i) => i).filter((i) => SPINES[i].kind === like.kind && i !== like.art);
    const absent = alike.filter((i) => !row.some((each) => each.art === i));
    const same = absent.length ? absent : alike;
    return same[Math.floor(chance() * same.length)];
  }

  function put(art) {
    const { kind, w, h } = art < 0 ? CARD : SPINES[art];
    const slot = made % slots;
    const thing = {
      art, kind, w, h, slot, number: made, turn: Math.floor(chance() * 10), upside: made % HEADLONG === 6 && art >= 0,
      rests: UNEVEN * chance() ** 2 + (art < 0 ? DIVIDER : 0), coming: 0, tip: 0, x: 0, z: 0, tilt: 0, swapped: false,
    };
    made += 1;
    file(slot);
    row.unshift(thing);
    return thing;
  }
  const next = () => (made % DIVIDED === 4 ? -1 : deal());

  // A full shelf to begin with.
  for (let x = FIRST; x < LAST;) x += put(next()).w;

  return {
    get row() { return row; },
    // Moves everything on. `heard(x)` is the level in front of a place on the shelf, `reach`
    // how far out the loudest comes, `near` and `far` the part of it that is seen, `filing` how
    // many are filed a beat, `haste` how quickly, and `gap` the room left between two.
    step({ now, dt, beat = false, loud = 1, drop = false, heard, reach = COMES, near = 0, far = 2.5, filing = 1, haste = 1, gap = 0 }) {
      if (drop) {
        ripple = 0;
        for (const each of row) each.swapped = false;
      }
      if (ripple !== null) {
        ripple += dt;
        if (ripple > RUNS + FLICKS) ripple = null;
      }
      if (ripple === null && loud > QUIET && now - beatAt > LEAST && (beat || now - beatAt > PATIENCE)) {
        beatAt = now;
        for (owed += filing; owed >= 1; owed -= 1) {
          const filed = put(next());
          filed.coming = 1;
          shove -= filed.w + gap;
        }
      }
      shove *= Math.exp((-dt * haste) / SHOVES);

      let x = FIRST + shove;
      let loudest = null;
      for (const each of row) {
        each.x = x;
        x += each.w + gap;
        each.level = Math.min(Math.max(heard(each.x + each.w / 2), 0), 1);
        each.coming *= Math.exp((-dt * haste) / FILES);
        const seen = each.x > near && each.x < far && each.art >= 0;
        if (seen && each.level > 0.3 && (!loudest || each.level * (0.6 + each.w * 2) > loudest.level * (0.6 + loudest.w * 2))) loudest = each;
      }
      row = row.filter((each) => each.x < LAST);
      for (const each of row) {
        each.tip += ((each === loudest ? 1 : 0) - each.tip) * (1 - Math.exp(-dt / TIPPING));
        // (Never both, or it would come past the viewer's eye.)
        each.z = each.rests + Math.max(each.level * reach, each.coming * FROM);
        each.tilt = each.tip * TIPS * each.level;
        if (ripple === null) continue;
        // Its own part in the ripple: out quickly, back again as something else.
        const along = Math.min(Math.max((each.x - near) / (far - near), 0), 1.2);
        const own = (ripple - along * RUNS) / FLICKS;
        if (own <= 0 || own >= 1) continue;
        const out = ease(own / 0.35) * ease((1 - own) / 0.5);
        if (own > 0.4 && !each.swapped) {
          each.swapped = true;
          if (each.art >= 0) each.art = deal(each);
          each.turn = Math.floor(chance() * 10);
          file(each.slot);
        }
        each.z = Math.max(each.z, each.rests + out * FLUNG);
        each.tilt += out * FLOPS;
      }
    },
  };
}
