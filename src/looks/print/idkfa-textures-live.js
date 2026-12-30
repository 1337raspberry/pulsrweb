// The walls of the corridor game that show the music: a big monitor, a bank of machines and a
// column of lit cells. Each maker gives `{ texture, frame(heard) }`, with a picture of its own.
import { cloud, createSheet } from './idkfa-paint.js';
import { ink } from './idkfa-palette.js';

// How far a bar's highest mark falls in a second, as a share of the screen.
const FALL = 0.55;
// How often the machines' trace moves on, in seconds.
const TRACE = 1 / 15;

// The bars' colours from the bass up, as the lamps they are lit by.
const lampFor = (share) => (share < 0.34 ? 'bass' : share < 0.68 ? 'mid' : 'treble');

// Fills a box of a picture kept a column at a time.
function fill({ h, data }, x, y, w, tall, colour) {
  for (let i = x; i < x + w; i++) data.fill(colour, i * h + y, i * h + y + tall);
}

// The loudest of the bands that fall to bar `i` of `n`.
function barOf(bands, i, n) {
  const from = Math.floor((i * bands.length) / n);
  const to = Math.max(from + 1, Math.floor(((i + 1) * bands.length) / n));
  let most = 0;
  for (let b = from; b < to; b++) if (bands[b] > most) most = bands[b];
  return most;
}

const BARS = { x: 16, y: 18, count: 12, wide: 8, cells: 12, tall: 5 };

function screensStill() {
  const s = createSheet(128, 128, 'grey', 0.36);
  s.vary(cloud(128, 128, 4, 4, 121, 3), 0.06).bevel(0, 0, 128, 128, 2, 0.14);
  // The set stands proud of the wall in a deep housing.
  s.box(4, 5, 120, 90, 'steel', 0.6).bevel(4, 5, 120, 90, 3, 0.2);
  s.box(11, 12, 106, 74, 'steel', 0.3).bevel(11, 12, 106, 74, 3, -0.2);
  s.box(14, 15, 100, 68, 'steel', 0.03);
  // Under it, knobs and a grille.
  s.shade(4, 95, 120, 3, -0.2);
  s.box(8, 101, 112, 20, 'grey', 0.28).bevel(8, 101, 112, 20, 2, 0.15);
  for (let x = 14; x < 62; x += 12) {
    s.box(x, 106, 7, 8, 'grey', 0.12).box(x, 105, 6, 7, 'grey', 0.5).bevel(x, 105, 6, 7, 1, 0.22).box(x + 2, 106, 1, 3, 'grey', 0.1);
  }
  for (let y = 105; y < 118; y += 3) s.shade(66, y, 48, 1, -0.2).shade(66, y + 1, 48, 1, 0.16);
  for (const x of [7, 119]) for (const y of [8, 89]) s.bolt(x, y, 2);
  s.run(9, 95, 26, 2, 'rust', 0.08, 1).run(118, 95, 30, 2, 'rust', 0.08, 2);
  s.grime(20, 0.12, cloud(128, 128, 10, 3, 123, 2), 'brown', 6);
  return s.grit(0.02, 122, 0.008).done();
}

export function createScreens() {
  const texture = screensStill();
  const { x, y, count, wide, cells, tall } = BARS;
  const dark = ink('steel', 0);
  fill(texture, 14, 15, 100, 68, dark);
  // The faint grid the bars stand on.
  const faint = ink('steel', 0.18);
  for (let j = 0; j <= cells; j += 3) fill(texture, 14, y + j * tall - 1, 100, 1, faint);
  const marks = new Float32Array(count);
  const looks = Array.from({ length: count }, (_, i) => {
    const lamp = lampFor(i / count);
    return { lit: ink(lamp, 0.86), top: ink(lamp, 1), foot: ink(lamp, 0.6), mark: ink(lamp, 0.95) };
  });
  let was = 0;
  return {
    texture,
    frame({ bands, seconds }) {
      const dt = Math.min(0.1, Math.max(0, seconds - was));
      was = seconds;
      for (let i = 0; i < count; i++) {
        const loud = Math.min(1, barOf(bands, i, count));
        marks[i] = Math.max(loud, marks[i] - FALL * dt);
        const on = Math.max(1, Math.round(loud * cells));
        const mark = Math.round(marks[i] * cells);
        const { lit, top, foot, mark: line } = looks[i];
        for (let j = 0; j < cells; j++) {
          const from = cells - 1 - j;
          const colour = j < on ? (j === on - 1 ? top : j < 2 ? foot : lit) : j === mark - 1 && mark > on ? line : dark;
          fill(texture, x + i * wide, y + from * tall, wide - 1, tall - 1, colour);
        }
      }
    },
  };
}

// The machines: a trace of the last few seconds, a small spectrum, and rows of lamps.
const SCOPE = { x: 9, y: 13, w: 44, h: 26 };
const SMALL = { x: 72, y: 13, count: 16, tall: 26 };
const ROWS = { x: 10, y: 57, across: 16, down: 4, stepX: 7, stepY: 6 };

function computerStill() {
  const s = createSheet(128, 128, 'steel', 0.52);
  s.vary(cloud(128, 128, 4, 4, 131, 3), 0.04);
  for (const [x, w] of [[0, 62], [62, 66]]) {
    s.bevel(x, 0, w, 48, 2, 0.17);
    s.box(x + 5, 9, w - 14, 34, 'grey', 0.3).bevel(x + 5, 9, w - 14, 34, 2, -0.2);
  }
  s.box(SCOPE.x, SCOPE.y, SCOPE.w, SCOPE.h, 'steel', 0).box(SMALL.x - 1, SMALL.y, 49, SMALL.tall, 'steel', 0);
  for (const x of [55, 121]) {
    for (let y = 12; y < 40; y += 9) s.box(x, y, 4, 5, 'grey', 0.55).bevel(x, y, 4, 5, 1, 0.25);
  }
  // The bank of lamps.
  s.shade(0, 48, 128, 36, -0.12).bevel(0, 48, 128, 36, 2, 0.15);
  s.box(6, 53, 116, 26, 'grey', 0.14).bevel(6, 53, 116, 26, 1, -0.2);
  // Below, a shelf of keys, and doors to the works with slots in them.
  s.shade(0, 84, 128, 10, 0.12).bevel(0, 84, 128, 10, 2, 0.2).shade(0, 94, 128, 4, -0.2);
  for (let x = 8; x < 120; x += 5) {
    if (x > 56 && x < 72) continue;
    s.box(x, 87, 4, 3, 'grey', x % 7 === 3 ? 0.35 : 0.7).shade(x, 89, 4, 1, -0.3);
  }
  for (const x of [0, 64]) {
    s.shade(x, 96, 64, 32, -0.08).bevel(x, 96, 64, 32, 2, 0.14);
    for (let y = 103; y < 121; y += 4) s.shade(x + 8, y, 36, 2, -0.22).shade(x + 8, y + 2, 36, 1, 0.15);
    s.box(x + 52, 106, 4, 9, 'grey', 0.5).bevel(x + 52, 106, 4, 9, 1, 0.2).shade(x + 56, 107, 1, 9, -0.2);
  }
  s.run(3, 48, 40, 2, 'rust', 0.08, 1).run(124, 48, 50, 2, 'rust', 0.08, 2).run(60, 94, 26, 3, 'brown', 0.07, 3);
  s.grime(28, 0.12, cloud(128, 128, 10, 3, 133, 2), 'brown', 6);
  return s.grit(0.022, 132, 0.008).done();
}

export function createComputer() {
  const texture = computerStill();
  const { h, data } = texture;
  const dark = ink('steel', 0);
  const trace = new Float32Array(SCOPE.w);
  const names = ['bass', 'mid', 'treble'];
  const lit = names.map((name) => ink(name, 1));
  const under = names.map((name) => ink(name, 0.7));
  const out = names.map((name) => ink(name, 0.18));
  let moved = -1;
  return {
    texture,
    frame({ bands, bass, treble, level, seconds }) {
      if (moved < 0 || seconds < moved || seconds - moved > 1) moved = seconds - TRACE;
      let steps = 0;
      while (seconds - moved >= TRACE) {
        moved += TRACE;
        steps += 1;
        // The trace swings to either side in turn, so that a steady sound still shows as a wave.
        trace.copyWithin(0, 1);
        trace[SCOPE.w - 1] = (Math.round(moved / TRACE) & 1 ? -1 : 1) * Math.min(1, bass * 0.7 + level * 0.4);
      }
      if (steps > 0) {
        const middle = SCOPE.y + (SCOPE.h >> 1);
        fill(texture, SCOPE.x, SCOPE.y, SCOPE.w, SCOPE.h, dark);
        for (let i = 0; i < SCOPE.w; i++) {
          const a = middle + Math.round(trace[i] * 11);
          const b = middle + Math.round((trace[i - 1] ?? 0) * 11);
          const top = Math.min(a, b);
          data.fill(under[2], (SCOPE.x + i) * h + top, (SCOPE.x + i) * h + Math.max(a, b) + 1);
          data[(SCOPE.x + i) * h + a] = lit[2];
        }
      }
      for (let i = 0; i < SMALL.count; i++) {
        const tall = Math.max(1, Math.round(Math.min(1, barOf(bands, i, SMALL.count)) * SMALL.tall));
        const x = SMALL.x + i * 3;
        fill(texture, x, SMALL.y, 2, SMALL.tall - tall, dark);
        fill(texture, x, SMALL.y + SMALL.tall - tall, 2, tall, under[1]);
        fill(texture, x, SMALL.y + SMALL.tall - tall, 2, 1, lit[1]);
      }
      for (let i = 0; i < ROWS.across; i++) {
        const loud = barOf(bands, i, ROWS.across);
        for (let j = 0; j < ROWS.down; j++) {
          // Each lamp has a loudness of its own that it comes on at, out of order.
          const at = 0.12 + (((i * 5 + j * 11) % 16) / 16) * 0.7 - treble * 0.05;
          const which = j === 0 ? 2 : j === 3 ? 0 : 1;
          fill(texture, ROWS.x + i * ROWS.stepX, ROWS.y + j * ROWS.stepY, 4, 3, loud > at ? lit[which] : out[which]);
        }
      }
    },
  };
}

// A column of cells, from the foot up.
const CELLS = { x: 18, y: 8, wide: 28, tall: 8, count: 11, step: 10 };

function lightbarsStill() {
  const s = createSheet(64, 128, 'grey', 0.4);
  s.vary(cloud(64, 128, 3, 5, 141, 3), 0.05).bevel(0, 0, 64, 128, 2, 0.15);
  s.box(12, 3, 40, 122, 'grey', 0.24).bevel(12, 3, 40, 122, 3, 0.18);
  s.box(CELLS.x - 2, CELLS.y - 2, CELLS.wide + 4, CELLS.count * CELLS.step + 2, 'grey', 0.06);
  for (const y of [6, 40, 86, 119]) for (const x of [5, 56]) s.bolt(x, y, 2);
  s.run(6, 42, 40, 2, 'rust', 0.09, 1).run(57, 9, 30, 2, 'rust', 0.09, 2);
  s.grime(30, 0.12, cloud(64, 128, 6, 3, 143, 2), 'brown', 6);
  return s.grit(0.025, 142).done();
}

export function createLightbars() {
  const texture = lightbarsStill();
  const { x, y, wide, tall, count, step } = CELLS;
  const was = new Int8Array(count).fill(-1);
  const looks = Array.from({ length: count }, (_, i) => lampFor(i / count)).map((name) => [
    [ink(name, 0.22), ink(name, 0.16), ink(name, 0.1)],
    [ink(name, 1), ink(name, 0.88), ink(name, 0.62)],
  ]);
  return {
    texture,
    frame({ level, beat }) {
      const on = Math.round(Math.min(1, level * 1.05 + beat * 0.12) * count);
      for (let i = 0; i < count; i++) {
        const lit = i < on ? 1 : 0;
        if (was[i] === lit) continue;
        was[i] = lit;
        const [top, body, foot] = looks[i][lit];
        const at = y + (count - 1 - i) * step;
        fill(texture, x, at, wide, tall, body);
        fill(texture, x, at, wide, 2, top);
        fill(texture, x, at + tall - 2, wide, 2, foot);
        fill(texture, x + (wide >> 1) - 1, at, 2, tall, foot);
      }
    },
  };
}
