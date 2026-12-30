// A run of the `indigo` look from beginning to end, with nothing of how it is drawn: a small cube
// lays a path of tiles, a step to a beat; it leaps, grows and comes down as the big cube inside
// the form it has made; the form is held; and it is cleared away as the cube makes for the start of the
// next path. A drop brings the big cube down at once, wherever the path had got to, and while one
// seems near it hangs in the air. Plain arithmetic, in seconds and in beats.
import { seekPath } from './indigo-paths.js';
import { clamp01 } from './indigo-roll.js';
import { createAim, createSteps, isKnown } from './indigo-steps.js';

// The least time from the last step to the big cube's landing, in seconds. Like the times below
// that are said to be the least, it is then drawn out to the next beat.
const LEAP = 0.85;
// How long the big cube takes to fall: usually, and on a drop.
export const FALL = 0.17;
const DROPPED = 0.075;
// From how near a drop seems, 0 to 1, the steps go to half beats, the big cube is held up in the
// air, and (for a form that is finished) lifted out again; and how unlikely one has to look for the
// cube to be let down.
const NEAR = { halves: 0.55, hangs: 0.35, lifts: 0.4, lets: 0.18 };
// How many slices of the search for the first path are done in a frame, each well under a millisecond.
const FIRST = 8;
// How long the big cube is held up at the most, in seconds, and how long at least a form that has
// just landed is left alone.
const HANGS = 26;
const LEFT_ALONE = 2.5;
// How long a finished form is held: this many beats, and no less than this many seconds.
const HELD = { beats: 8, least: 4.2 };
// The least time clearing away takes, in seconds.
const CLEARS = 1.15;
// The music counts as calm below this much energy, 0 to 1, and then steps are two beats long, if a
// beat is no longer than this many seconds.
const CALM = 0.3;
const CALM_BEAT = 0.75;
// Half beats are only stepped on if a beat is at least this long, in seconds.
const HALF_BEAT = 0.34;
// The tiles that a drop leaves to be laid all at once run out along the path this many seconds apart.
const RIPPLES = 0.014;
// One run in so many is laid by a cube of rubber.
const RUBBER = 5;
// How many of the paths before the next one it is to be unlike.
const REMEMBERS = 6;

// `random` gives numbers from 0 to 1, `take()` hands over what is heard at the moment of a landing,
// to be kept with its tile, and `only` names the one kind of path to lay, for trying it out.
export function createRun({ random, take = () => null, only = null }) {
  const recent = [];
  const steps = createSteps();
  const aim = createAim();
  let seek = null;
  let runs = 0;
  let near = false;
  let hungFor = 0;

  const run = {
    phase: 'clear',
    // The path being laid, or of the form that stands (null for the first few frames of all), and the
    // one after it once it is known.
    path: null,
    next: null,
    manner: 'plain',
    // Each small cube: the cells it goes along, which it is on, and `v`, how far through its step.
    cubes: [],
    // The tiles laid so far: `{ by, k, since, took }`: whose, which of its cells, how many seconds
    // ago (below zero for one still to come) and what take() gave.
    prints: [],
    // Seconds since this phase began and since the last landing of a small cube and of the big one.
    since: 0,
    landed: Infinity,
    struck: Infinity,
    // How far through the leap it is and through its fall, and whether it began from a form that stood
    // already; how far through clearing away; all 0 to 1.
    leapt: 0,
    fallen: 0,
    lifted: false,
    hangs: false,
    cleared: 0,
    // Whether the last landing of the big cube was a drop's.
    dropped: false,
    // What happened on this very frame: a small cube landed, the big one did.
    lands: false,
    strikes: false,
    step,
    begin,
  };

  function found() {
    seek ??= seekPath(random, recent, only);
    const { done, value } = seek.next();
    if (done) {
      seek = null;
      run.next = value;
      recent.push(value.mark);
      if (recent.length > REMEMBERS) recent.shift();
    }
    return done;
  }
  const print = (by, k, wait = 0) => run.prints.push({ by, k, since: 0 - wait, took: take() });

  function to(phase) {
    run.phase = phase;
    run.since = 0;
  }

  // Begins to lay the next path, with a cube just landed on its first cell.
  function begin(pace) {
    while (!run.next) found();
    run.path = run.next;
    run.next = null;
    runs++;
    run.manner = run.path.second ? 'pair' : runs > 1 && random() < 1 / RUBBER ? 'rubber' : 'plain';
    run.cubes = [run.path.cells, run.path.second].filter(Boolean).map((cells) => ({ cells, at: 0, v: 0 }));
    run.prints = [];
    run.cubes.forEach((_, by) => print(by, 0));
    run.cleared = 0;
    run.landed = 0;
    run.lands = true;
    run.lifted = false;
    steps.restart(pace);
    to('lay');
  }

  function leap(lifted) {
    run.lifted = lifted;
    run.leapt = 0;
    run.fallen = 0;
    run.hangs = false;
    hungFor = 0;
    to('leap');
  }

  function strike(dropped) {
    // What the path had still to lay is laid by the landing, on from where the cubes had got to.
    const laid = new Set(run.prints.map(({ by, k }) => `${by} ${k}`));
    run.cubes.forEach(({ cells, at }, by) => cells.forEach((_, k) => { if (!laid.has(`${by} ${k}`)) print(by, k, (k - at) * RIPPLES); }));
    run.dropped = dropped;
    run.struck = 0;
    run.strikes = true;
    run.hangs = false;
    run.fallen = 1;
    run.leapt = 1;
    run.cleared = 0;
    to('hold');
  }

  // One frame on. `heard`: `drop`, one has just landed; `nearing`, how near one seems;
  // `energy`, how much is going on; `sounding`, whether there is any sound.
  function step(dt, pace, heard) {
    run.lands = false;
    run.strikes = false;
    run.since += dt;
    run.landed += dt;
    run.struck += dt;
    for (const p of run.prints) p.since += dt;
    near = heard.nearing > (near ? NEAR.lets : NEAR.hangs);
    // The next path is looked for a little in each frame. The first of all is looked for faster, as
    // there is nothing to see until it is found.
    if (!run.next && run.phase !== 'lay') for (let i = run.path ? 1 : FIRST; i > 0 && !found(); i--);
    if (!run.path) {
      if (!run.next) return;
      begin(pace);
    }

    if (heard.drop && run.phase !== 'hold') {
      if (run.phase !== 'leap') leap(run.phase === 'clear');
      aim.soon(DROPPED);
      run.dropped = true;
    } else if (heard.drop) {
      strike(true);
      aim.set(pace, Math.max(HELD.beats * pace.period, HELD.least));
      return;
    }

    if (run.phase === 'lay') lay(dt, pace, heard);
    else if (run.phase === 'leap') fall(dt, pace, heard);
    else if (run.phase === 'hold') {
      if (near && heard.nearing > NEAR.lifts && run.since > LEFT_ALONE) {
        leap(true);
        run.dropped = false;
        aim.set(pace, LEAP);
      } else if (aim.step(dt, pace) && heard.sounding && run.next) {
        to('clear');
        aim.set(pace, CLEARS);
      }
    } else if (aim.step(dt, pace)) begin(pace);
    if (run.phase === 'clear') run.cleared = clamp01(1 - aim.left / aim.takes);
  }

  function lay(dt, pace, heard) {
    const going = run.cubes.filter(({ cells, at }) => at < cells.length - 1);
    const length = heard.nearing > NEAR.halves && pace.period > HALF_BEAT ? 0.5 : heard.energy < CALM && pace.period < CALM_BEAT ? 2 : 1;
    const lands = steps.step(dt, pace, { ...heard, length, over: going.some(({ cells, at }) => cells[at].over) });
    if (lands) {
      run.lands = true;
      run.landed = 0;
      for (const cube of going) {
        cube.at++;
        print(run.cubes.indexOf(cube), cube.at);
      }
    }
    for (const cube of run.cubes) cube.v = going.includes(cube) ? steps.v : 0;
    if (run.cubes.every(({ cells, at }) => at === cells.length - 1)) {
      leap(false);
      run.dropped = false;
      aim.set(pace, LEAP);
    }
  }

  function fall(dt, pace, heard) {
    const over = aim.step(dt, pace);
    const falls = run.dropped ? DROPPED : FALL;
    // It goes on hanging as long as a drop seems near, and then comes down on the next beat.
    if (!run.dropped && near && hungFor < HANGS && aim.left < FALL + 0.12) {
      run.hangs = true;
      hungFor += dt;
      run.leapt = 1;
      run.fallen = 0;
      return;
    }
    if (run.hangs && !run.dropped && aim.left < FALL) {
      run.hangs = false;
      aim.set(pace, FALL * 2);
      return;
    }
    run.leapt = Math.max(run.leapt, clamp01((aim.takes - aim.left) / Math.max(aim.takes - falls, falls)));
    run.fallen = clamp01(1 - aim.left / falls);
    if (!over) return;
    strike(run.dropped);
    aim.set(pace, isKnown(pace) ? Math.max(HELD.beats * pace.period, HELD.least) : HELD.least);
  }
  return run;
}
