// A drum break being edited: which slices of what was heard lie where on the bench, and what
// has been done to each. No drawing here. Lengths are in picture heights and times in seconds.
//
// The slice at the right hand end is the live one: it always ends now, and runs back as far as
// it is wide. As the beat goes by it is cut, and the piece is carried off into the edit. The
// pieces there are of very unequal width and always fill the bench exactly. Every beat one of
// them is worked on: moved, turned back to front, played as a roll of hair-thin repeats,
// stretched to half time or dropped in pitch. Every four bars they are put back in the order
// they were played. A drop throws the live slice over the whole bench as one unbroken take,
// which is then cut up afresh.

// What can have been done to a slice.
export const PLAIN = 0;
export const TURNED = 1;
export const ROLLED = 2;
export const HALVED = 3;
export const DROPPED = 4;
export const HUGE = 5;

// How much time a height of the live slice, or of a take, holds in the look's own setting.
export const HOLDS = 2.3;
// How wide the live slice is, and how much of the bench at the most.
const LIVE = 0.42;
const LIVE_SHARE = 0.34;
// How far the bench runs off the picture on the left, so that the first slice is cropped.
const OFF = 0.09;
// The least a slice is wide, but for those of a roll.
const LEAST = 0.014;
// How wide the first slice of a roll is; each after it is a little wider.
const HAIRS = [0.009, 0.021];
// A slice is moved by a spring: how stiff and how damped, so that it snaps home and barely
// overshoots; and how far from home it counts as moving, and is held up over the rest.
const STIFF = 820;
const DAMPED = 43;
const MOVING = 0.012;
const RISES = 0.05;
const LOWERS = 0.09;
// How far a slice is lifted that only makes way, against one that is carried.
const PUSHED = 0.16;
// How many beats there are between the times everything is put back in order, and how many it
// is then left alone.
const ORDERLY = 16;
const RESTS = 2;
// A drop: how long the take needs to run over the bench, and how long until it is cut.
const RUNS = 0.13;
const TAKES = 1.7;
// A beat where none is heard, the longest a slice waits to be cut, and what counts as silence.
const BEAT = 0.5;
const PATIENCE = 0.75;
const QUIET = 0.03;
// How many beats a slice stays blown up.
const LINGERS = 5;
// Ways to cut up a beat, as shares of it.
const CUTS = [[1], [1], [0.5, 0.5], [0.75, 0.25], [0.25, 0.75], [0.5, 0.25, 0.25], []];
// How wide a slice is made for its length, by turns, before all are made to fit.
const WIDTHS = [0.35, 0.6, 1, 1, 1.7, 2.6, 4.2];

const between = (chance, low, high) => low + (high - low) * chance();
const oneOf = (chance, from) => from[Math.min(Math.floor(chance() * from.length), from.length - 1)];

// `chance` gives numbers from 0 to 1, as Math.random does.
export function createEdit({ chance = Math.random } = {}) {
  let slabs = [];
  const live = { x: 0, w: LIVE, taking: 0 };
  let made = 0;
  let cutFrom = null;
  let cuts = [];
  let beatAt = null;
  let period = BEAT;
  let beats = 0;
  let resting = 0;
  let taken = null;

  const slab = (from, to, weight, more = {}) => ({
    from, to, weight, how: PLAIN, tone: made % 4, number: made++, part: null, x: 0, w: 0, y: 0, up: 0, speed: 0, wide: 0, lift: 0, carried: false, leaving: false, ...more,
  });

  // Where each belongs: side by side from `left` to `right`, filling the room. A roll's slices
  // are as thin as they were made, and the rest share what that leaves, by weight.
  function layOut(left, right) {
    const room = Math.max(right - left, 0.01);
    const staying = slabs.filter((each) => !each.leaving);
    const sum = (from) => from.reduce((total, each) => total + each.weight, 0);
    const rolls = sum(staying.filter((each) => each.how === ROLLED));
    const others = staying.filter((each) => each.how !== ROLLED);
    const squeezed = others.length ? Math.min((room * 0.6) / Math.max(rolls, 1e-6), 1) : room / Math.max(rolls, 1e-6);
    const spare = room - rolls * squeezed - others.length * LEAST;
    const all = sum(others) || 1;
    let from = left;
    for (const each of slabs) {
      const wide = each.leaving ? 0 : each.how === ROLLED ? each.weight * squeezed : LEAST + (each.weight / all) * spare;
      each.homeW = wide;
      each.homeX = from + wide / 2;
      from += wide;
    }
  }

  // Each slice is given the piece of the word that lies where it does: the word runs over the
  // picture from edge to edge.
  function readOut(aspect, all = true) {
    for (const each of slabs) if (all || !each.part) each.part = [-1, 1].map((side) => (each.homeX + (side * each.homeW) / 2) / aspect + 0.5);
  }

  // Cuts the live slice at `now` and carries the piece off into the edit.
  function cut(now, most, liveX) {
    const from = Math.max(cutFrom ?? now - period, now - 2.5);
    cutFrom = now;
    if (now - from < 0.05) return;
    const place = Math.floor(between(chance, 0.15, 1.001) * slabs.length);
    const start = { x: liveX, w: 0.12, lift: 1, carried: true };
    if (chance() < 0.2) {
      // A roll: the first of it again and again, thinner than a finger.
      const times = oneOf(chance, [4, 6, 8]);
      const bit = (now - from) / oneOf(chance, [2, 4]);
      const tone = made;
      const thin = between(chance, ...HAIRS);
      slabs.splice(place, 0, ...Array.from({ length: times }, (_, i) => slab(from, from + bit, thin * (1 + i * 0.14), { how: ROLLED, tone: (tone + (i % 2)) % 4, ...start })));
    } else {
      const huge = chance() < 0.16;
      slabs.splice(place, 0, slab(from, now, (huge ? 0.5 : 0.11) * oneOf(chance, WIDTHS), { how: huge ? HUGE : PLAIN, ...start }));
    }
    // The oldest make way.
    let staying = slabs.filter((each) => !each.leaving);
    for (const each of [...staying].sort((a, b) => a.number - b.number)) {
      if (staying.length <= most) break;
      each.leaving = true;
      staying = staying.filter((other) => other !== each);
    }
  }

  // Works on one slice.
  function work() {
    const free = slabs.filter((each) => !each.leaving && each.how !== ROLLED);
    if (!free.length) return;
    const each = oneOf(chance, free);
    const kind = chance();
    if (kind < 0.34) {
      const to = Math.floor(chance() * slabs.length);
      slabs = slabs.filter((other) => other !== each);
      slabs.splice(to, 0, each);
      each.lift = 1;
      each.carried = true;
    } else if (kind < 0.56) each.how = each.how === TURNED ? PLAIN : TURNED;
    else if (kind < 0.76) {
      each.weight *= each.how === HALVED ? 0.5 : 2;
      each.how = each.how === HALVED ? PLAIN : HALVED;
    } else if (kind < 0.92) {
      each.how = each.how === DROPPED ? PLAIN : DROPPED;
      each.up = each.how === DROPPED ? -between(chance, 0.06, 0.2) : 0;
    } else each.weight *= oneOf(chance, [0.3, 3]);
    each.weight = Math.min(Math.max(each.weight, 0.02), 2.2);
  }

  function putInOrder() {
    slabs.sort((a, b) => a.from - b.from || a.number - b.number);
    for (const each of slabs) {
      each.up = 0;
      if (each.how === TURNED || each.how === DROPPED) each.how = PLAIN;
    }
  }

  // The take is cut into pieces of very unequal width, each where it lay.
  function cutTake(now, left, right, liveLeft, holds) {
    slabs = [];
    const count = 9;
    const weights = Array.from({ length: count }, () => 0.1 * oneOf(chance, WIDTHS));
    const all = weights.reduce((a, b) => a + b, 0);
    let x = left;
    for (const weight of weights) {
      const w = (weight / all) * (liveLeft - left);
      slabs.push(slab(now - (right - x) * holds, now - (right - x - w) * holds, weight, { x: x + w / 2, w, lift: 0.8 }));
      x += w;
    }
  }

  return {
    live,
    get slabs() { return slabs; },
    // Moves everything on. `beat` is true on a beat, `loud` is the level now, `drop` is true as one
    // lands, `aspect` the picture's width, `most` how many slices are kept and `holds` the time a height holds.
    step({ now, dt, beat = false, loud = 1, drop = false, aspect = 1.54, most = 13, holds = HOLDS }) {
      const left = -aspect / 2 - OFF;
      const right = aspect / 2;
      const usual = Math.min(LIVE, (right - left) * LIVE_SHARE);
      const liveLeft = right - usual;
      // There is an edit on the bench from the first, in order, though nothing was heard yet.
      if (cutFrom === null) {
        cutFrom = now;
        cutTake(now, left, right, liveLeft, holds);
      }

      if (drop) taken = 0;
      if (taken !== null) {
        taken += dt;
        const share = Math.min(taken / RUNS, 1);
        live.taking = share * share * (3 - 2 * share);
        if (taken >= TAKES) {
          taken = null;
          live.taking = 0;
          cutTake(now, left, right, liveLeft, holds);
          layOut(left, liveLeft);
          readOut(aspect);
          cutFrom = now;
          cuts = [];
          resting = 1;
        }
      }
      live.w = usual + (right - left - usual) * live.taking;
      live.x = right - live.w / 2;

      const quiet = loud < QUIET;
      const late = beatAt === null || now - beatAt > PATIENCE;
      if (taken === null && !quiet && (beat || late)) {
        if (beatAt !== null && now - beatAt < 1) period = Math.min(Math.max(now - beatAt, 0.28), 0.8);
        beatAt = now;
        beats += 1;
        // Nothing stays blown up for long.
        for (const each of slabs) {
          if (each.how !== HUGE) continue;
          each.age = (each.age ?? 0) + 1;
          if (each.age > LINGERS) [each.how, each.weight] = [PLAIN, Math.min(each.weight, 0.18)];
        }
        if (beats % ORDERLY === 0) {
          putInOrder();
          layOut(left, liveLeft);
          readOut(aspect);
          resting = RESTS;
        }
        resting -= 1;
        if (resting < 0) {
          work();
          let at = now;
          cuts = oneOf(chance, CUTS).map((share) => { at += share * period * 0.98; return at; });
        } else cuts = [];
      }
      while (taken === null && cuts.length && now >= cuts[0]) {
        cuts.shift();
        cut(now, most, liveLeft + 0.06);
      }

      layOut(left, liveLeft);
      readOut(aspect, false);
      // Small steps, so that the springs hold at any frame rate.
      const steps = Math.max(Math.ceil(dt / 0.006), 1);
      const h = Math.min(dt, 0.1) / steps;
      for (const each of slabs) {
        for (let i = 0; i < steps; i++) {
          each.speed += ((each.homeX - each.x) * STIFF - each.speed * DAMPED) * h;
          each.x += each.speed * h;
          each.wide += ((each.homeW - each.w) * STIFF - each.wide * DAMPED) * h;
          each.w = Math.max(each.w + each.wide * h, 0);
        }
        each.y += (each.up - each.y) * (1 - Math.exp(-dt / 0.05));
        const far = Math.abs(each.homeX - each.x) > Math.max(MOVING, each.homeW * 0.12);
        // The one carried is held up high, and those that make way for it slide along the bench.
        if (!far) each.carried = false;
        const wants = each.carried ? 1 : far ? PUSHED : 0;
        each.lift += (wants - each.lift) * (1 - Math.exp(-dt / (far ? RISES : LOWERS)));
      }
      slabs = slabs.filter((each) => !(each.leaving && each.w < 0.004));
    },
  };
}
