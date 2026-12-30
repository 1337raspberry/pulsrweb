// Sets out one run of the `indigo` look (indigo-run.js) as boxes, a frame at a time: the small cubes and
// the big one, the tiles they lay and the form those melt into, and what the music does to all of
// them. Lengths are in cells, unless they say otherwise; times are in seconds.
import { AT } from './indigo-boxes.js';
import { ACROSS, createForm, layColumn, placeOn } from './indigo-form.js';
import { ringAt } from './indigo-glass.js';
import { createHeard } from './indigo-heard.js';
import { createPace } from './indigo-pace.js';
import { NO_TURN, add, angleOf, clamp01, createShake, dot, mix, mixAt, rolled, smooth, turnAbout, turnBoth, underneath } from './indigo-roll.js';
import { createRun } from './indigo-run.js';

// Big cubes of any number of cells stand nearly as large on the picture: SIZE world units for one of
// so many cells and ROOM more.
const SIZE = 6.6;
const ROOM = 1.6;
export const scaleOf = (n) => SIZE / (n + ROOM);
// How far edges are rounded, in world units: a cube's, and a column's.
const ROUND = { cube: 0.062, column: 0.02 };
// A tile's columns: the least they stand, how much more the loudest does, and the share of that
// which the shortest column of a tile goes by.
const TALL = { least: 0.055, most: 1.15, shortest: 0.16, bend: 1.5 };
// The melted form: how high it stands, and how much more it does on each of the three faces when the
// part of the spectrum that face goes by is at its loudest: the bass on the left, the middle on the
// right and the treble on top. A face goes up and down as one, so that the form stays one solid
// thing with no step in it.
const SOLID = { stands: 0.24, most: 0.85, bend: 1.3 };
const FACES_HEAR = { left: [0, 0.28], right: [0.28, 0.64], top: [0.64, 1] };
// The form melts in the wake of the band of light that crosses it: from this long after the landing,
// over so long at each place, the band crossing `from` to `to` (world units) in `takes` seconds.
const MELTS = { from: 0.22, over: 0.5 };
const SWEEP = { from: -4.4, to: 5.4, takes: 1.05, every: 8 };
// Where the big cube hangs before it comes down: how high over the middle, how much nearer the eye,
// and how large it is there, against its full size.
const HOVER = { up: 4, near: 1.7, size: 0.52 };
// How hard the big cube presses everything down as it lands, usually, on a drop and made of rubber;
// what a beat and the landing of a small cube do to a cube and to the whole.
const PRESS = { usual: 0.15, drop: 0.24, rubber: 0.3, beat: 0.02 };
const SHAKES = { firm: { swings: 17, dies: 6.5 }, rubber: { swings: 15, dies: 3.4 } };
const GIVES = { plain: 0.07, rubber: 0.36 };
const NUDGE = 0.075;
// A tile that has just been laid is hot, and cools with this time constant.
const COOLS = 0.3;
// The light that runs back along the path: how fast, in cells a second, how long its nose and its tail
// are, how long
// it lasts, and how many run at once.
const RUNNERS = { speed: 30, nose: 0.8, tail: 2.6, lasts: 1.1, most: 8 };
// How much of that light the solid form shows, against a tile.
const LIT = 0.4;
// The end of a column that blinks on a hat goes out with this time constant, and a little cube that a
// clap throws off its column goes so high and is back after so long. At most so many of each at once.
const BLINKS = { dies: 0.09, most: 6 };
const HOPS = { up: 0.7, takes: 0.34, most: 4 };
// How long a tile takes to go when the form is cleared away, as a share of the clearing.
const GOES = 0.22;

const UP = [0, 1, 0];
const AHEAD = [1, 1, 1];
const QUARTER = Math.PI / 2;
const HALF = 0.5 / ACROSS;

// `random` gives numbers from 0 to 1; `only` names the one kind of path to lay (see indigo-run.js).
export function createShow({ random, only = null }) {
  const heard = createHeard();
  const pace = createPace();
  const run = createRun({ random, only, take: heard.tile });
  const shakes = { firm: createShake(SHAKES.firm), rubber: createShake(SHAKES.rubber) };
  const give = createShake({ swings: 24, dies: 7.5 });
  const nudge = createShake({ swings: 26, dies: 11 });
  const formOf = new WeakMap();
  const column = { low: [0, 0], high: [0, 0], open: [1, 1, 1, 1] };
  const runners = [];
  const blinks = [];
  const hops = [];
  let [time, spin, swept, scale, pushed, cooled] = [0, 0, Infinity, scaleOf(5), UP, 0];
  // The time of the last frame, null before the first.
  let last = null;

  const show = { run, pace: null, heard, knocked: 0, frame, scale, steps: 0 };

  const form = (path) => {
    if (!formOf.has(path)) formOf.set(path, createForm(path));
    return formOf.get(path);
  };

  function box(boxes, at, size, turn, looks = {}, round = ROUND.cube / scale) {
    const half = size.map ? size.map((x) => x / 2) : [size / 2, size / 2, size / 2];
    const o = boxes.add(at, half, Math.min(round, half[0] * 0.5), turn);
    for (const name in looks) boxes.data[o + AT[name]] = looks[name];
    return o;
  }

  // ---- the tiles and the form ----

  // How much the lights that are running light up a place in cell `c`, `runs` cells along its path.
  function lit(c, runs) {
    let sum = 0;
    for (const r of runners) {
      if (r.by !== c.by || r.way * (c.k - r.from) < 0) continue;
      // How far the light has gone past it.
      const past = r.since * RUNNERS.speed - r.way * (runs - r.from);
      sum += r.strength * (past < 0 ? Math.exp(-((past / RUNNERS.nose) ** 2)) : Math.exp(-past / RUNNERS.tail));
    }
    return sum;
  }

  function layTiles(boxes, signals, strength) {
    const laid = form(run.path);
    const { cells, columns, talls, melts } = laid;
    const firsts = [0, run.cubes[0].cells.length];
    const melting = run.phase === 'hold' || (run.phase === 'leap' && run.lifted) || run.phase === 'clear';
    const prints = new Array(cells.length);
    for (const p of run.prints) if (p.since >= 0) prints[firsts[p.by] + p.k] = p;

    // How far each cell has melted, by where it is under the band of light, and how high it stands then.
    const heights = new Float32Array(cells.length);
    const { left, right, top } = FACES_HEAR;
    const [onRight, onTop, onLeft] = [right, top, left].map(([from, to]) => (SOLID.stands + SOLID.most * heard.mean(from, to) ** SOLID.bend * strength));
    cells.forEach((c, i) => {
      const lies = (dot(c.p, [0.45, -0.35, 0.25]) * scale - SWEEP.from) / (SWEEP.to - SWEEP.from);
      const since = run.struck - MELTS.from - lies * SWEEP.takes * 0.8;
      melts[i] = melting ? smooth(0, MELTS.over, since) * (1 - smooth(0, 0.16, run.cleared)) : 0;
      heights[i] = c.n[0] ? onRight : c.n[1] ? onTop : onLeft;
    });

    columns.forEach(({ cell, nth, u, v }, i) => {
      const p = prints[cell];
      if (!p) { talls[i] = 0; return; }
      const c = cells[cell];
      const wide = c.wide * 1.25;
      const loud = 0.7 * heard.level(c.along, c.along + wide) + 0.3 * heard.level(c.along + (wide * nth) / 9, c.along + (wide * (nth + 1)) / 9);
      const shape = p.took[nth];
      let tall = TALL.least + TALL.most * strength * loud ** TALL.bend * (TALL.shortest + (1 - TALL.shortest) * shape);
      tall = mix(tall, heights[cell], melts[cell]);
      // Nothing stands higher than the underside of the cube that is still over it.
      const cube = run.cubes[c.by];
      if (run.phase === 'lay' && cube.at === c.k) {
        if (!c.d || cube.v === 0) tall = Math.min(tall, 0.01);
        else {
          const behind = 0.5 - (dot(c.face.u, c.d) * u + dot(c.face.v, c.d) * v) - 0.5 / ACROSS;
          tall = Math.min(tall, Math.max(0.01, underneath(Math.max(behind, 0), angleOf(cube.v, c.over)) - 0.015));
        }
      }
      talls[i] = tall;
    });

    columns.forEach(({ cell, nth, u, v }, i) => {
      const p = prints[cell];
      const c = cells[cell];
      if (!p) return;
      // The tiles go in the order they were laid.
      const gone = run.phase === 'clear' ? smooth(0, 1, (run.cleared - 0.14 - c.along * (0.8 - GOES)) / GOES) : 0;
      if (gone >= 1) return;
      const { n, face } = c;
      const melt = melts[cell];
      const { low, high, open } = layColumn(laid, i, heights, ROUND.column / scale, column);
      const tall = talls[i] * (1 - gone);
      const shrunk = 1 - gone ** 2;
      const mid = [(low[0] + high[0]) / 2, (low[1] + high[1]) / 2];
      const at = add(add(add(c.p, face.u, mix(u, mid[0], shrunk)), face.v, mix(v, mid[1], shrunk)), n, tall / 2);
      const o = boxes.add(at, [((high[0] - low[0]) / 2) * shrunk, tall / 2, ((high[1] - low[1]) / 2) * shrunk], mix(ROUND.column, ROUND.cube * 0.7, melt) / scale, face.turn);
      const d = boxes.data;
      d[o + AT.foot] = 0;
      for (let s = 0; s < 4; s++) d[o + AT.open + s] = open[s];
      d[o + AT.tile] = 1 - melt;
      d[o + AT.metal] = melt;
      d[o + AT.along] = c.along;
      const loud = heard.level(c.along, c.along + c.wide * 1.25);
      const runs = placeOn(c, u, v);
      let hot = 0.6 * Math.exp(-Math.max(p.since - 0.12, 0) / COOLS);
      hot += lit(c, runs);
      if (melt > 0.999) {
        const [x, z] = [[HALF, 0], [0, HALF]].map(([a, b]) => lit(c, placeOn(c, u + a, v + b)) - lit(c, placeOn(c, u - a, v - b)));
        d[o + AT.ramp] = (LIT * x) / 2;
        d[o + AT.along] = (LIT * z) / 2;
      }
      for (const b of blinks) if (b.column === i) hot += b.strength * Math.exp(-b.since / BLINKS.dies) * (1 - melt);
      hot = mix(hot + 0.3 * smooth(0.55, 1.1, tall) * p.took[nth], hot * LIT, melt) + cooled * (run.dropped ? 0.7 : 0.42);
      d[o + AT.hot] = Math.min(hot, 1);
      d[o + AT.bright] = mix(0.84 + 0.34 * loud, 0.97 + 0.1 * signals.beat, melt);
      // The shadow of the cube that is lifting off it.
      const cube = run.cubes[c.by];
      if (run.phase === 'lay' && cube.at === c.k && c.d) d[o + AT.shade] = 0.75 * (1 - smooth(0.1, 0.85, underneath(Math.max(0.5 - dot(c.face.u, c.d) * u - dot(c.face.v, c.d) * v, 0), Math.min(angleOf(cube.v, c.over), 1.5)) - tall));
    });

    // The little cubes that are up in the air over their columns.
    for (const h of hops) {
      const { cell, u, v } = columns[h.column];
      const c = cells[cell];
      if (!prints[cell] || melts[cell] > 0.3) continue;
      const t = h.since / HOPS.takes;
      const up = talls[h.column] + 0.14 + HOPS.up * h.strength * 4 * t * (1 - t);
      const over = turnBoth(turnAbout(c.n, t * QUARTER), turnBoth(turnAbout(c.face.u, t * Math.PI), c.face.turn));
      box(boxes, add(add(add(c.p, c.face.u, u), c.face.v, v), c.n, up), 0.27, over, { bright: 1.08, hot: 0.5 * (1 - t) }, ROUND.column / scale);
    }
  }

  // ---- the cubes ----

  function layCubes(boxes, signals) {
    const { n } = run.path;
    const bright = 1 + 0.14 * signals.beat;
    if (run.phase === 'lay') {
      for (const { cells, at, v } of run.cubes) {
        const c = cells[at];
        const { at: middle, turn } = rolled(c.p, c.n, c.d ?? UP, c.d ? angleOf(v, c.over) : 0);
        // It is pressed towards the face it lands on, and spreads as it is.
        const by = v < 0.3 ? give.now : 0;
        const size = [0, 1, 2].map((i) => (c.n[i] ? 1 - by : 1 + by * 0.42));
        box(boxes, add(middle, c.n, -by / 2), size, v === 0 ? NO_TURN : turn, { bright });
      }
      return;
    }
    const over = AHEAD.map((x) => x * HOVER.near);
    const hover = add([0, HOVER.up / scale, 0], over, 1 / scale);
    if (run.phase === 'leap') {
      const rise = run.dropped ? run.leapt : 1 - (1 - run.leapt) ** 2.4;
      const falls = run.fallen ** 2;
      // It gathers itself before it goes up, and draws out as it falls.
      const gathers = run.lifted || run.dropped ? 0 : Math.sin(clamp01(run.since / 0.16) * Math.PI) * (run.manner === 'rubber' ? 0.3 : 0.13);
      const drawn = run.dropped ? 0 : 0.1 * Math.sin(run.fallen * Math.PI);
      const bob = run.hangs ? 0.16 * Math.sin(time * 1.7) : 0;
      // Turned on as it goes, and square again by the time it lands.
      const quarter = Math.round(spin / QUARTER) * QUARTER;
      const swings = mix(spin, quarter, smooth(0, 0.7, run.fallen));
      const tumble = run.lifted ? 0 : smooth(0, 0.85, run.leapt) * Math.PI;
      const turn = turnBoth(turnAbout(UP, swings), turnAbout([1, 0, 0], tumble));
      run.cubes.forEach(({ cells, at }, by) => {
        const c = cells[at];
        const from = run.lifted ? [0, 0, 0] : rolled(c.p, c.n, UP, 0).at;
        const start = run.lifted ? n : 1;
        // Two cubes become one on the way up.
        const grown = mix(start, n * HOVER.size, smooth(0, 1, rise));
        if (by && rise > 0.985) return;
        const size = mix(grown, n, falls);
        const place = mixAt(mixAt(from, add(hover, UP, bob), rise), [0, 0, 0], falls);
        const glass = run.lifted ? Math.max(1 - smooth(0.1, 0.7, run.leapt), smooth(0.55, 1, run.fallen)) : smooth(0.55, 1, run.fallen);
        box(boxes, add(place, UP, (-gathers * size) / 2), [size * (1 + gathers * 0.4 - drawn * 0.5), size * (1 - gathers + drawn), size * (1 + gathers * 0.4 - drawn * 0.5)], turn, { bright, glass });
      });
      return;
    }
    if (run.phase === 'hold') {
      box(boxes, [0, 0, 0], n, NO_TURN, { glass: 1 - 0.55 * cooled, bright: 1 + 0.35 * signals.beat });
      return;
    }
    // Clearing away: it shrinks where it is, and makes for the first cell of the next path.
    const t = run.cleared;
    if (!run.next) return;
    [run.next.cells, run.next.second].filter(Boolean).forEach((cells, by) => {
      const c = cells[0];
      const goes = smooth(0.38, 0.96, t);
      const size = mix(n, 1, smooth(0, 0.62, t));
      const up = 1.5 * Math.sin(clamp01((t - 0.36) / 0.64) * Math.PI) * (1 - 0.4 * t);
      const near = Math.sin(clamp01((t - 0.36) / 0.64) * Math.PI) * 2.6;
      const to = rolled(c.p, c.n, UP, 0).at;
      if (by && goes <= 0) return;
      const turns = smooth(0.24, 1, t) * Math.PI;
      box(boxes, add(add(mixAt([0, 0, 0], to, goes), c.n, up), AHEAD, near), size, turnBoth(turnAbout(UP, by ? -turns : turns), turnAbout([0, 0, 1], turns / 2)), { glass: 1 - smooth(0, 0.35, t), bright });
    });
  }

  // ---- what the music sets off ----

  function setOff(signals) {
    const { hat, clap } = heard;
    const laid = run.path && form(run.path);
    const pick = () => {
      const p = run.prints[Math.floor(random() * run.prints.length)];
      if (!p || p.since < 0.2) return null;
      return ((p.by ? run.cubes[0].cells.length : 0) + p.k) * ACROSS ** 2 + Math.floor(random() * ACROSS ** 2);
    };
    if (hat && laid && run.phase !== 'clear') {
      for (let i = 0; i < 2; i++) {
        const column = pick();
        if (column !== null) blinks.push({ column, since: 0, strength: 0.5 + 0.5 * hat });
      }
      runner(0.12 + 0.2 * hat * signals.treble);
    }
    if (clap && laid && run.phase !== 'clear' && run.phase !== 'hold') {
      const column = pick();
      if (column !== null) hops.push({ column, since: 0, strength: 0.6 + 0.5 * clap });
    }
    if (heard.struck && run.phase === 'hold') runner(0.55);
    while (blinks.length > BLINKS.most) blinks.shift();
    while (hops.length > HOPS.most) hops.shift();
  }
  // Sets a light running back along the path from where the cube is, or on along a finished form.
  function runner(strength) {
    const going = run.phase === 'lay';
    run.cubes.forEach(({ at }, by) => runners.push({ by, from: going ? at : 0, way: going ? -1 : 1, since: 0, strength }));
    while (runners.length > RUNNERS.most) runners.shift();
  }
  function age(list, dt, lasts) {
    for (const x of list) x.since += dt;
    while (list.length && list[0].since > lasts) list.shift();
  }

  // One frame. `signals` are the sound's as plain numbers, `cadence` a tapped tempo or null, `strength` how
  // tall the height setting makes things, 1 as the preset has it. `boxes` and `glass` are what it
  // is drawn by.
  // `seconds` is the time of the frame. The beat is counted by that and not by `dt`, which is kept
  // short after a page has been hidden and would leave the count out of step.
  function frame(dt, { seconds, ridge, signals, cadence, strength }, { boxes, glass }) {
    time += dt;
    heard.listen(ridge, signals, dt);
    show.pace = pace.step(last === null ? dt : Math.max(seconds - last, 0), { row: ridge.raw, signals, cadence });
    last = seconds;
    const before = run.phase;
    run.step(dt, show.pace, { drop: signals.drop >= 1, nearing: signals.nearing, energy: signals.energy, sounding: signals.silence < 0.5 });
    if (!run.path) return;
    if (before !== run.phase && run.phase !== 'leap') spin = 0;
    if (run.phase === 'leap') {
      // It turns on for as long as it is up there.
      spin += dt * (run.hangs ? 0.9 : run.fallen ? 0 : 1.9);
    }

    // The size of a cell goes over to the next path's while the last one is cleared away.
    scale = run.phase === 'clear' && run.next ? mix(scaleOf(run.path.n), scaleOf(run.next.n), smooth(0.1, 0.9, run.cleared)) : scaleOf(run.path.n);
    show.scale = scale;

    if (run.lands) {
      show.steps++;
      give.strike(run.manner === 'rubber' ? GIVES.rubber : GIVES.plain * (0.5 + signals.bass));
      nudge.strike(NUDGE * (0.25 + signals.bass));
      const cube = run.cubes[0];
      pushed = cube.cells[cube.at].n;
      runner(0.2 + 0.35 * signals.bass);
    }
    const rubber = run.manner === 'rubber';
    if (run.strikes) {
      shakes[rubber ? 'rubber' : 'firm'].strike(run.dropped ? PRESS.drop : rubber ? PRESS.rubber : PRESS.usual);
      swept = 0;
      cooled = 1;
      hops.length = 0;
    }
    setOff(signals);
    age(runners, dt, RUNNERS.lasts);
    age(blinks, dt, 0.6);
    age(hops, dt, HOPS.takes);
    give.now = give.step(dt);
    const shakesNow = shakes.firm.step(dt) + shakes.rubber.step(dt) + (run.phase === 'hold' ? PRESS.beat * signals.beat : 0);
    const pushes = nudge.step(dt);
    cooled = run.strikes ? 1 : cooled * Math.exp(-dt / (run.dropped ? 0.3 : 0.16));
    show.knocked = run.dropped && run.phase === 'hold' ? Math.exp(-run.struck / 0.22) : 0;
    swept += dt;
    if (run.phase === 'hold' && swept > SWEEP.every * show.pace.period && heard.struck) swept = 0;

    boxes.all.scale.value = scale;
    boxes.all.squash.value = shakesNow;
    boxes.all.foot.value = (-run.path.n / 2) * scale;
    boxes.all.nudge.value.set(...pushed).multiplyScalar(-pushes);
    boxes.all.sweep.value = mix(SWEEP.from, SWEEP.to, swept / SWEEP.takes);
    boxes.all.glare.value.set(run.phase === 'hold' ? 0.8 : 0, 0);
    boxes.clear();
    layTiles(boxes, signals, strength);
    layCubes(boxes, signals);
    boxes.send();

    // The panes turn in as the big cube leaves, and are square as the path begins.
    const n = run.phase === 'clear' && run.next ? mix(run.path.n, run.next.n, smooth(0.1, 0.9, run.cleared)) : run.path.n;
    const comes = run.phase === 'clear' ? run.cleared : 1;
    const since = run.phase === 'lay' ? run.since : run.phase === 'clear' ? 0 : 9;
    const settles = run.phase === 'clear' ? 1 : Math.exp(-since * 1.5) * Math.cos(since * 2.6);
    const strong = run.phase === 'clear' ? smooth(0.25, 1, comes) : 0.13 + 0.87 * Math.exp(-since * 0.9);
    glass.u.size.value = (n / 2) * scale * Math.sqrt(8 / 3);
    glass.u.panes.value.set(0.4 * settles + (run.phase === 'clear' ? (1 - comes) * 0.8 : 0), run.phase === 'hold' ? 0 : strong + 0.07 * signals.beat, time * 0.35, 0);
    const ring = ringAt(run.struck);
    glass.u.ring.value.set(ring.out, ring.strength * (run.dropped ? 0.75 : 0.4), run.dropped ? 0.1 : 0.05, 0);
  }
  return show;
}
