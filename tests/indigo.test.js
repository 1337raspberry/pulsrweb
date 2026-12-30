import { describe, expect, test } from 'vitest';
import { createForm, layColumn, turned } from '../src/looks/lib/indigo-form.js';
import { createHeard } from '../src/looks/lib/indigo-heard.js';
import { shade, shadesOf } from '../src/looks/lib/indigo-paint.js';
import { makePath } from '../src/looks/lib/indigo-paths.js';
import { NO_TURN, add, angleOf, createShake, dot, rolled, tip, tipOver, underneath } from '../src/looks/lib/indigo-roll.js';
import { FALL, createRun } from '../src/looks/lib/indigo-run.js';
import { createAim, createSteps } from '../src/looks/lib/indigo-steps.js';
import { scaleOf } from '../src/looks/lib/indigo-show.js';
import { randomFrom } from '../src/looks/lib/random.js';
import { labOf } from '../src/looks/lib/colour.js';
import { PALETTES, isLight } from '../src/palettes.js';
import { Color } from 'three/webgpu';

const FRAME = 1 / 60;
const [X, Y, Z] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const near = (a, b, digits = 6) => a.forEach((x, i) => expect(x).toBeCloseTo(b[i], digits));
const cornersOf = ({ at, turn }) => [0, 1, 2, 3, 4, 5, 6, 7].map((i) => add(at, turned(turn, [i & 1 ? 0.5 : -0.5, i & 2 ? 0.5 : -0.5, i & 4 ? 0.5 : -0.5])));

// Music with a beat every `period` seconds, or with none if there is no `pace`.
const beating = (period = 0.5) => {
  const pace = { pos: 0.3, period, way: 'beat' };
  return { pace, on: (dt = FRAME) => { pace.pos += dt / period; } };
};
const onBeat = (pos) => Math.abs(pos - Math.round(pos));

describe('the roll', () => {
  test('a cube tips over its leading edge and comes to rest one cell further on', () => {
    const start = rolled([0, 0, 0], Y, X, 0);
    near(start.at, [0, 0.5, 0]);
    near(start.turn, NO_TURN);
    near(rolled([0, 0, 0], Y, X, Math.PI / 2).at, [1, 0.5, 0]);
    // Its edge stays where it is all the way, and nothing of the cube goes into the face.
    for (let a = 0; a <= Math.PI / 2; a += 0.05) {
      const corners = cornersOf(rolled([0, 0, 0], Y, X, a));
      expect(Math.min(...corners.map((c) => Math.hypot(c[0] - 0.5, c[1])))).toBeCloseTo(0, 6);
      expect(Math.min(...corners.map((c) => c[1]))).toBeGreaterThan(-1e-6);
    }
  });

  test('over an edge it goes two quarter turns, and lands on the first cell of the next face', () => {
    // The top's last cell towards +x, on a cube of 5: the next is the highest on the right.
    const { at } = rolled([2, 2.5, 0], Y, X, Math.PI);
    near(at, add([2.5, 2, 0], X, 0.5));
  });

  test('a tip is slow to lift, quick to fall and whole at its end, with a balance half way over an edge', () => {
    expect([tip(0), tip(1), tipOver(0), tipOver(0.5), tipOver(1)]).toEqual([0, 1, 0, 1, 2]);
    expect(tip(0.5)).toBeLessThan(0.25);
    expect(tip(1) - tip(0.95)).toBeGreaterThan(tip(0.1) * 5);
    expect(tipOver(0.55) - tipOver(0.5)).toBeLessThan(0.02);
    expect(angleOf(1, true)).toBeCloseTo(Math.PI);
  });

  test('what is under a lifting cube has more room the further it is from its edge', () => {
    expect(underneath(0.8, 0.3)).toBeGreaterThan(underneath(0.2, 0.3));
    expect(underneath(0.8, 0)).toBe(0);
    expect(underneath(0.8, Math.PI / 2)).toBe(Infinity);
  });

  test('a shake is at its full on the frame it is struck and dies away', () => {
    const shake = createShake();
    expect(shake.step(FRAME)).toBe(0);
    shake.strike(0.2);
    expect(shake.step(0)).toBe(0.2);
    for (let i = 0; i < 120; i++) shake.step(FRAME);
    expect(Math.abs(shake.step(FRAME))).toBeLessThan(0.001);
  });
});

describe('the steps', () => {
  const lands = (seconds, asked = () => ({}), period = 0.5) => {
    const { pace, on } = beating(period);
    const steps = createSteps();
    steps.restart(pace);
    const at = [];
    for (let t = 0; t < seconds; t += FRAME) {
      on();
      if (steps.step(FRAME, pace, asked(t))) at.push(pace.pos);
    }
    return at;
  };

  test('every step lands on a beat, to the nearest frame', () => {
    for (const period of [0.36, 0.5, 0.76]) {
      const at = lands(12, undefined, period);
      expect(at.length).toBeGreaterThan(12 / period - 3);
      for (const pos of at) expect(onBeat(pos) * period).toBeLessThan(FRAME * 0.51);
    }
  });

  test('half steps land on beats and halves, long ones on every other beat, and it comes back to the beat', () => {
    const at = lands(18, (t) => ({ length: t < 6 ? 0.5 : t < 12 ? 2 : 1 }));
    const gaps = at.slice(1).map((pos, i) => pos - at[i]);
    expect(gaps.slice(0, 8).every((g) => Math.abs(g - 0.5) < 0.05)).toBe(true);
    expect(gaps.some((g) => Math.abs(g - 2) < 0.05)).toBe(true);
    expect(gaps.slice(-4).every((g) => Math.abs(g - 1) < 0.05)).toBe(true);
    for (const pos of at) expect(onBeat(pos * 2)).toBeLessThan(0.08);
  });

  test('a step never goes back, though the pace is put right in the middle of it', () => {
    const { pace, on } = beating();
    const steps = createSteps();
    steps.restart(pace);
    let last = 0;
    for (let i = 0; i < 900; i++) {
      on();
      if (i % 47 === 0) pace.pos -= 0.12;
      const landed = steps.step(FRAME, pace, {});
      if (!landed) expect(steps.v).toBeGreaterThanOrEqual(last);
      last = steps.v;
    }
  });

  test('with no pace a step is begun by the sound itself and is soon over; in silence there is none', () => {
    const pace = { pos: 4, period: 0.24, way: 'onset' };
    const steps = createSteps();
    steps.restart(pace);
    expect(steps.step(FRAME, pace, {})).toBe(false);
    expect(steps.v).toBe(0);
    // Something is heard: the count sets off for the next whole number, and stops there.
    const on = () => { pace.pos = Math.min(pace.pos + FRAME / pace.period, 5); };
    on();
    expect(steps.step(FRAME, pace, {})).toBe(false);
    expect(steps.v).toBeGreaterThan(0);
    let landed = 0;
    let frames = 1;
    while (pace.pos < 5) {
      on();
      frames++;
      if (steps.step(FRAME, pace, {})) landed++;
    }
    expect(landed).toBe(1);
    expect(frames * FRAME).toBeLessThan(0.26);
    for (let i = 0; i < 600; i++) expect(steps.step(FRAME, pace, { sounding: false })).toBe(false);
    // Music with no beats in it moves it now and then all the same.
    landed = 0;
    for (let i = 0; i < 600; i++) landed += steps.step(FRAME, pace, {});
    expect(landed).toBeGreaterThan(2);
  });

  test('something aimed at a beat is no sooner than asked for, and falls on it', () => {
    const { pace, on } = beating();
    const aim = createAim();
    aim.set(pace, 0.8);
    expect(aim.left).toBeGreaterThan(0.75);
    do on(); while (!aim.step(FRAME, pace));
    expect(onBeat(pace.pos) * 0.5).toBeLessThan(FRAME);
  });
});

describe('a run', () => {
  const QUIET = { drop: false, nearing: 0, energy: 0.6, sounding: true };
  // Plays one run after another and tells `see` of every frame.
  const play = (seconds, { only = null, seed = 3, heard = () => ({}), see = () => {} } = {}) => {
    const { pace, on } = beating();
    const run = createRun({ random: randomFrom(seed), only });
    for (let t = 0; t < seconds; t += FRAME) {
      on();
      run.step(FRAME, pace, { ...QUIET, ...heard(run, t) });
      if (run.path) see(run, pace, t);
    }
    return run;
  };

  test('it lays, leaps, holds, clears and begins again, with every landing on the beat', () => {
    const phases = [];
    play(90, { see: (run, pace) => {
      if (phases.at(-1) !== run.phase) phases.push(run.phase);
      if ((run.lands && run.since > 0) || run.strikes) expect(onBeat(pace.pos) * pace.period).toBeLessThan(0.02);
    } });
    expect(phases.length).toBeGreaterThan(8);
    phases.forEach((phase, i) => expect(phase).toBe(['lay', 'leap', 'hold', 'clear'][i % 4]));
  });

  test('every kind of path is finished, with each of its cells laid once', () => {
    for (const only of ['ring', 'lopsided', 'stair', 'hook', 'both', 'meeting', 'strands']) {
      let finished = 0;
      play(45, { only, see: (run) => {
        if (run.phase !== 'hold' || run.since < 1) return;
        finished++;
        const laid = run.prints.map(({ by, k }) => `${by} ${k}`);
        expect(new Set(laid).size, only).toBe(laid.length);
        expect(laid.length, only).toBe(run.cubes.reduce((n, { cells }) => n + cells.length, 0));
      } });
      expect(finished, only).toBeGreaterThan(0);
    }
  });

  test('a drop brings the big cube down at once, wherever the path had got to, and the rest is laid by it', () => {
    let dropped = null;
    let took = null;
    play(12, { heard: (run, t) => {
      const drop = dropped === null && run.phase === 'lay' && run.cubes[0].at === 5;
      if (drop) dropped = t;
      return { drop };
    }, see: (run, pace, t) => {
      if (run.strikes && took === null) {
        took = t - dropped;
        expect(run.prints.length).toBe(run.cubes[0].cells.length);
        // Those that were laid already are there, and the others are on their way.
        expect(run.prints.filter((p) => p.since < 0).length).toBeGreaterThan(5);
        expect(Math.max(...run.prints.map((p) => -p.since))).toBeLessThan(0.7);
      }
    } });
    expect(took).toBeLessThan(0.11);
  });

  test('while a drop seems near the big cube hangs, and comes down on the beat if none lands', () => {
    let hung = 0;
    let lets = null;
    let struck = null;
    play(40, { heard: (run, t) => {
      const nearing = run.phase === 'leap' && hung < 4 ? 0.8 : 0;
      if (hung >= 4 && lets === null) lets = t;
      return { nearing };
    }, see: (run, pace, t) => {
      if (run.hangs) hung += FRAME;
      if (run.strikes && struck === null) {
        struck = t;
        expect(onBeat(pace.pos) * pace.period).toBeLessThan(0.02);
      }
    } });
    expect(hung).toBeGreaterThan(3.9);
    expect(struck - lets).toBeGreaterThan(FALL);
    expect(struck - lets).toBeLessThan(1.3);
  });

  test('a drop that lands while the form is cleared away, or stands, is still a landing', () => {
    for (const phase of ['clear', 'hold', 'leap']) {
      let at = null;
      let struck = false;
      play(60, { heard: (run, t) => {
        const drop = at === null && run.path && run.phase === phase && run.since > 0.2;
        if (drop) at = t;
        return { drop: Boolean(drop) };
      }, see: (run, pace, t) => { if (at !== null && t - at < 0.12 && run.strikes) struck = true; } });
      expect(struck, phase).toBe(true);
    }
  });
});

describe('the form', () => {
  const HEIGHTS = { x: 0.5, y: 0.8, z: 0.3 };
  const forms = ['ring', 'mirror', 'hook', 'stair', 'both', 'strands'].map((only, i) => createForm(makePath(randomFrom(i + 5), [], only)));
  // The space a column takes up, as its two far corners in the world.
  const blockOf = (form, i, heights) => {
    const { cell } = form.columns[i];
    const { p, n, face } = form.cells[cell];
    const { low, high } = layColumn(form, i, heights, 0.05, { low: [0, 0], high: [0, 0], open: [1, 1, 1, 1] });
    const [a, b] = [low, high].map((e, k) => add(add(add(p, face.u, e[0]), face.v, e[1]), n, k * form.talls[i]));
    return [0, 1, 2].map((k) => [Math.min(a[k], b[k]), Math.max(a[k], b[k])]);
  };
  const melt = (form, by) => {
    const heights = Float32Array.from(form.cells, ({ n }) => (n[0] ? HEIGHTS.x : n[1] ? HEIGHTS.y : HEIGHTS.z));
    form.melts.fill(by);
    form.columns.forEach(({ cell }, i) => { form.talls[i] = heights[cell]; });
    return heights;
  };

  test('nine columns to a cell, each with its neighbours the right way round', () => {
    for (const form of forms) {
      expect(form.columns.length).toBe(form.cells.length * 9);
      form.columns.forEach((c, i) => c.sides.forEach((side, s) => {
        if (side?.to == null) return;
        expect(form.columns[side.to].sides[s ^ 1].to).toBe(i);
        expect(dot(form.cells[side.cell].n, form.cells[c.cell].n)).toBe(1);
      }));
    }
  });

  test('as tiles no two columns touch, whichever tile or face they are of', () => {
    for (const form of forms) {
      const heights = melt(form, 0);
      const blocks = form.columns.map((_, i) => blockOf(form, i, heights));
      for (let i = 0; i < blocks.length; i++) for (let j = 0; j < i; j++) {
        expect(blocks[i].every(([from, to], k) => from < blocks[j][k][1] - 1e-6 && blocks[j][k][0] < to - 1e-6)).toBe(false);
      }
    }
  });

  test('melted, a column reaches every neighbour, and the corner over an edge is filled just once', () => {
    for (const form of forms) {
      const heights = melt(form, 1);
      form.columns.forEach((c, i) => c.sides.forEach((side, s) => {
        if (!side) return;
        const own = blockOf(form, i, heights);
        if (!side.over) {
          const other = blockOf(form, side.to, heights);
          expect(own.every(([from, to], k) => from <= other[k][1] && other[k][0] <= to)).toBe(true);
        } else if (side.fills) {
          // It comes out as far as the other face's form stands high, so that their ends are flush.
          const { n } = form.cells[side.cell];
          const axis = n.findIndex(Boolean);
          const { p } = form.cells[side.cell];
          expect(own[axis][1]).toBeCloseTo(p[axis] + heights[side.cell], 5);
        }
        const open = layColumn(form, i, heights, 0.05, { low: [0, 0], high: [0, 0], open: [1, 1, 1, 1] }).open[s];
        expect(open).toBe(side.over && side.fills ? 2 : 0);
      }));
      // Of two that meet over an edge one fills the corner, never both or neither.
      form.cells.forEach((c, i) => c.sides.forEach((side) => {
        if (side?.over) expect(form.cells[side.to].sides.find((back) => back?.over && back.to === i).fills).toBe(!side.fills);
      }));
    }
  });

  test('big cubes of every size stand nearly as large', () => {
    const wide = [4, 5, 6, 7].map((n) => n * scaleOf(n));
    expect(Math.max(...wide) / Math.min(...wide)).toBeLessThan(1.17);
  });
});

describe('what is heard', () => {
  const rowOf = (level) => ({ axis: Float32Array.from({ length: 256 }, (_, i) => i / 4), fine: Float32Array.from({ length: 256 }, (_, i) => level(i / 255)), raw: new Float32Array(128) });
  const SIGNALS = { hit: 0, beats: 0 };

  test('a rise is there in full on the frame it is heard, and only a fall is eased', () => {
    const heard = createHeard();
    heard.listen(rowOf(() => 0.9), SIGNALS, FRAME);
    for (let i = 0; i < 120; i++) heard.listen(rowOf(() => 0), SIGNALS, FRAME);
    expect(heard.level(0.4, 0.5)).toBeLessThan(0.01);
    heard.listen(rowOf(() => 0.9), SIGNALS, FRAME);
    expect(heard.level(0.4, 0.5)).toBe(1);
    expect(heard.mean(0, 0.3)).toBe(1);
    heard.listen(rowOf(() => 0), SIGNALS, FRAME);
    expect(heard.level(0.4, 0.5)).toBeGreaterThan(0.8);
  });

  test('a tile is the whole of the row in nine, its loudest at full height, and level in silence', () => {
    const heard = createHeard();
    heard.listen(rowOf((x) => (x > 0.45 && x < 0.55 ? 1 : 0)), SIGNALS, FRAME);
    const tile = heard.tile();
    expect(tile.indexOf(1)).toBe(4);
    expect(tile[0]).toBeLessThan(0.2);
    expect(new Set(createHeard().tile()).size).toBe(1);
  });

  test('a small hit is told by where in the spectrum it rose, and a beat is neither', () => {
    const heard = createHeard();
    const row = rowOf(() => 0.2);
    heard.listen(row, SIGNALS, FRAME);
    const with_ = (from, to) => ({ ...row, raw: row.raw.map((_, k) => (k >= from && k < to ? 0.8 : 0)) });
    heard.listen(with_(46, 64), { hit: 1, beats: 0 }, FRAME);
    expect([heard.hat, heard.clap]).toEqual([1, 0]);
    const other = createHeard();
    other.listen(row, SIGNALS, FRAME);
    other.listen(with_(20, 40), { hit: 1, beats: 0 }, FRAME);
    expect([other.hat, other.clap]).toEqual([0, 1]);
    other.listen(with_(0, 10), { hit: 0, beats: 0 }, FRAME);
    other.listen(with_(0, 10), { hit: 1, beats: 1 }, FRAME);
    expect([other.struck, other.hat, other.clap]).toEqual([true, 0, 0]);
  });
});

test('the sides of a cube are told apart in every palette, and stand out of the page', () => {
  const lab = (hex) => labOf(new Color(hex));
  for (const { name, gradients } of PALETTES) for (const g of gradients) {
    const page = lab(g.background);
    const light = isLight(g);
    const { sides: [top, left, right], glass, hot, edge } = shadesOf(g.stops.map(lab), page, light);
    const which = `${name} ${g.name}`;
    expect(top[0] - left[0], which).toBeGreaterThan(0.12);
    expect(left[0] - right[0], which).toBeGreaterThan(0.11);
    for (const side of [top, left, right]) expect(Math.abs(side[0] - page[0]), which).toBeGreaterThan(0.09);
    expect(edge[0], which).toBeGreaterThan(top[0]);
    expect(hot[0], which).toBeGreaterThan(top[0]);
    expect(glass[0][0], which).toBeGreaterThan(glass[2][0]);
  }
});

test('a shade keeps its hue at any lightness and is one a screen can show', () => {
  const violet = labOf(new Color('#7a66fb'));
  for (const L of [0.2, 0.5, 0.9]) {
    const [l, a, b] = shade(violet, L, 1, true);
    expect(l).toBe(L);
    expect(Math.atan2(b, a)).toBeCloseTo(Math.atan2(violet[2], violet[1]), 5);
    expect(Math.hypot(a, b)).toBeLessThan(0.3);
  }
});
