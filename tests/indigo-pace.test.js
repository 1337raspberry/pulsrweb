import { expect, test } from 'vitest';
import { createPace } from '../src/looks/lib/indigo-pace.js';

// Made-up songs, as the levels an analyser would give: decibels in each band, laid under the
// loudest and raised to a power as level-mapper.js does it.
const BANDS = 64;
const level = (db) => Math.max((db + 55) / 55, 0) ** 0.6;
// How long the levels take to get half way up from the start of a sound, in seconds.
const HALF_UP = 0.006;

// A sound struck at each time of `times`: which bands it is in, how loud, and how fast it falls.
const struck = (times, from, to, db, fall) => ({ times, from, to, db, fall });

// The levels at `t`, both channels, of sounds that rise over 12 ms and then fall.
function levelsAt(sounds, t, row) {
  const powers = new Float64Array(BANDS).fill(1e-6);
  for (const { times, from, to, db, fall } of sounds) {
    let i = times.length - 1;
    while (i >= 0 && times[i] > t) i--;
    if (i < 0) continue;
    const since = t - times[i];
    const power = 10 ** ((db - fall * since - 40 * Math.max(1 - since / 0.012, 0)) / 10);
    for (let k = from; k < to; k++) powers[k] += power;
  }
  for (let k = 0; k < BANDS; k++) row[k] = row[k + BANDS] = level(Math.min(10 * Math.log10(powers[k]), 0));
}

const even = (from, period, count) => Array.from({ length: count }, (_, i) => from + i * period);
const between = (beats, share) => beats.slice(1).map((t, i) => beats[i] + (t - beats[i]) * share);
const every = (beats, n, from = 0) => beats.filter((_, i) => i % n === from);
const kick = (times) => struck(times, 0, 14, -3, 60);
const snare = (times) => struck(times, 18, 50, -9, 120);
const hats = (times, db = -18) => struck(times, 48, 64, db, 260);
const band = (beats, swing = 0.5) => [kick(every(beats, 2)), snare(every(beats, 2, 1)), hats(beats), hats(between(beats, swing))];

const quiet = { beats: 0, hit: 0, level: 0.8, silence: 0, drop: 0 };

// Plays `sounds` for `secs` seconds at `fps` frames a second. Gives when each beat was landed on,
// and holds every frame to what is promised: never back, and never far in one frame.
function play(sounds, secs, { fps = 60, pace = createPace(), signals = () => quiet, cadence = () => null, frame = () => 1 / fps } = {}) {
  const row = new Float32Array(BANDS * 2);
  const landings = [];
  let pos = null;
  let last = null;
  for (let t = 0.001, n = 0, dt = 0; t < secs; n++, dt = frame(n), t += dt) {
    levelsAt(sounds, t, row);
    last = pace.step(dt, { row, signals: signals(t), cadence: cadence(t) });
    if (pos !== null) {
      expect(last.pos).toBeGreaterThanOrEqual(pos);
      expect(last.pos - pos).toBeLessThanOrEqual(0.2501);
      if (Math.floor(last.pos) > Math.floor(pos)) landings.push({ t: t - dt * ((last.pos % 1) / (last.pos - pos)), ...last });
    }
    pos = last.pos;
  }
  return { landings, last: { ...last } };
}

// How far the landings from `from` to `to` are from the nearest of `beats`, at the worst.
function worst(landings, beats, from, to = Infinity) {
  const due = landings.filter(({ t }) => t > from && t < to);
  expect(due.length).toBeGreaterThan(3);
  return Math.max(...due.map(({ t }) => Math.min(...beats.map((b) => Math.abs(t - HALF_UP - b)))));
}

test('lands on the beat within four seconds, at any pace', () => {
  for (const tempo of [70, 84, 100, 120, 138, 160, 180]) {
    const beats = even(0.3, 60 / tempo, Math.ceil((13 * tempo) / 60));
    const { landings, last } = play(band(beats), 12);
    // A pace too slow or too quick for a step is taken at its double or its half.
    const steps = tempo < 79 ? [...beats, ...between(beats, 0.5)] : beats;
    expect(worst(landings, steps, 4), `${tempo} a minute`).toBeLessThan(0.03);
    expect(last.way).toBe('beat');
    expect(last.period).toBeGreaterThanOrEqual(0.36);
    expect(last.period).toBeLessThanOrEqual(0.76);
    const ratio = last.period / (60 / tempo);
    expect(Math.min(...[0.5, 1, 2].map((r) => Math.abs(ratio / r - 1)))).toBeLessThan(0.02);
    expect(last.sure).toBeGreaterThan(0.6);
  }
});

test('is not drawn off the beat by louder hats between the beats, nor by a swing', () => {
  const beats = even(0.3, 0.48, 30);
  const off = [kick(beats), hats(between(beats, 0.5), -2)];
  expect(worst(play(off, 12).landings, beats, 4)).toBeLessThan(0.03);
  expect(worst(play(band(beats, 0.66), 12).landings, beats, 4)).toBeLessThan(0.03);
});

test('tells the beat from two thirds of it, where as many sounds fall on either', () => {
  const beats = even(0.3, 0.57, 26);
  const quarters = beats.flatMap((t) => [0, 1, 2, 3].map((q) => t + (q * 0.57) / 4));
  // Struck three, three and two quarters apart, over an even run of hats.
  const uneven = quarters.filter((_, i) => [0, 3, 6].includes(i % 8));
  const { last } = play([kick(uneven), snare(every(beats, 2, 1)), hats(quarters)], 13);
  expect(last.period).toBeCloseTo(0.57, 2);
});

test('three beats to the bar', () => {
  const beats = even(0.3, 0.5, 26);
  const sounds = [kick(every(beats, 3)), snare([...every(beats, 3, 1), ...every(beats, 3, 2)].sort((a, b) => a - b)), hats(beats)];
  expect(worst(play(sounds, 12).landings, beats, 5)).toBeLessThan(0.03);
});

test('keeps with a drummer who drifts', () => {
  const beats = [0.3];
  while (beats.at(-1) < 25) beats.push(beats.at(-1) + 60 / (112 + 5 * Math.sin(beats.at(-1) * 0.25)));
  expect(worst(play(band(beats), 24).landings, beats, 5)).toBeLessThan(0.045);
});

test('rides through eight bars with no drums and is on the beat when they come back', () => {
  const beats = even(0.3, 0.5, 72);
  const drums = beats.filter((_, i) => i < 24 || i >= 56);
  const { landings } = play(band(drums).slice(0, 3), 34);
  expect(worst(landings, beats, 4)).toBeLessThan(0.05);
});

test('goes over to another pace when the song changes', () => {
  const first = even(0.3, 0.6, 21);
  const second = even(first.at(-1) + 0.35, 0.45, 40);
  const { landings, last } = play(band([...first, ...second]), 28);
  expect(worst(landings, second, second[0] + 7)).toBeLessThan(0.03);
  expect(last.period).toBeCloseTo(0.45, 2);
});

test('is the same at any frame rate, and with frames dropped', () => {
  const beats = even(0.3, 0.52, 24);
  const at = (fps, frame) => play(band(beats), 11, { fps, ...(frame && { frame }) }).landings.filter(({ t }) => t > 4);
  const usual = at(240);
  for (const other of [at(30), at(60), at(144), at(60, (n) => (n % 37 === 0 ? 5 : 1) / 60)]) {
    expect(other.length).toBe(usual.length);
    other.forEach(({ t }, i) => expect(Math.abs(t - usual[i].t)).toBeLessThan(0.02));
  }
});

test('comes back in step after a tab has been hidden', () => {
  const beats = even(0.3, 0.5, 40);
  const { landings } = play(band(beats), 19, { frame: (n) => (n === 480 ? 5.3 : 1 / 60) });
  expect(worst(landings, beats, 14.5)).toBeLessThan(0.03);
});

test('a tapped tempo wins, over the music and over silence', () => {
  const beats = even(0.3, 0.5, 30);
  const taps = even(6.1, 0.7, 12);
  const cadence = (t) => (t < 6.1 ? null : { period: 0.7, next: 0.7 - ((t - 6.1) % 0.7) });
  const silent = { ...quiet, level: 0, silence: 1 };
  const { landings, last } = play(band(beats), 13, { cadence, signals: (t) => (t > 9 ? silent : quiet) });
  const due = landings.filter(({ t }) => t > 7.5);
  expect(due.length).toBeGreaterThan(6);
  for (const { t } of due) expect(Math.min(...taps.map((b) => Math.abs(t - b)))).toBeLessThan(0.01);
  expect(last).toMatchObject({ way: 'beat', period: 0.7, sure: 1 });
});

test('comes to rest on a whole number in silence, and takes the beat up again after it', () => {
  const beats = [...even(0.3, 0.5, 16), ...even(12.4, 0.5, 14)];
  const silent = (t) => t > 9 && t < 12.4;
  const { landings } = play(band(beats), 18, { signals: (t) => (silent(t) ? { ...quiet, level: 0, silence: 1 } : quiet) });
  expect(landings.filter(({ t }) => t > 9.6 && t < 12.4)).toEqual([]);
  expect(worst(landings, beats, 15.5)).toBeLessThan(0.03);

  const pace = createPace();
  expect(play([], 2, { pace, signals: () => ({ ...quiet, level: 0, silence: 1 }) }).last).toMatchObject({ pos: 0, sure: 0, way: 'rest' });
});

test('with no steady beat, a step begins as something is heard and is over soon', () => {
  const heard = [1, 2.3, 2.9, 4.6, 5.7, 7.9, 8.6];
  let beats = 0;
  const signals = (t) => {
    beats = heard.filter((h) => h <= t).length;
    return { ...quiet, beats };
  };
  const { landings, last } = play([], 10, { signals });
  expect(landings.length).toBe(heard.length);
  landings.forEach(({ t, way, period, sure }, i) => {
    expect(way).toBe('onset');
    expect(sure).toBe(0);
    expect(t - heard[i]).toBeGreaterThan(period - 0.02);
    expect(t - heard[i]).toBeLessThan(period + 0.02);
  });
  expect(last.pos).toBe(heard.length);
});

test('sounds at no regular times are not taken for a sure beat', () => {
  let at = 0.4;
  let seed = 5;
  const times = Array.from({ length: 40 }, () => {
    seed = (seed * 16807) % 2147483647;
    return (at += 0.2 + 0.9 * (seed / 2147483647));
  });
  const { landings } = play([struck(times, 6, 40, -4, 50)], 18);
  expect(landings.length).toBeGreaterThan(8);
  const sure = landings.reduce((sum, l) => sum + l.sure, 0) / Math.max(landings.length, 1);
  expect(sure).toBeLessThan(0.25);
});

test('the same object is given each time, and nothing odd comes of odd frames', () => {
  const pace = createPace();
  const row = new Float32Array(BANDS * 2);
  const first = pace.step(0, { row, signals: quiet });
  for (const dt of [0, -1, NaN, 1e-6, 0.4, 3600]) {
    expect(pace.step(dt, { row, signals: quiet })).toBe(first);
    expect(Number.isFinite(first.pos) && Number.isFinite(first.period)).toBe(true);
  }
});
