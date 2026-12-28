import { expect, test } from 'vitest';
import { BANDS, CUTS, TALL_CUTS, asked, createWall, edgeOf, follow, nameOf, roomIn, settle, shareOut } from '../src/looks/print/allotment-cut.js';

const PAGE = [0, 0, 1.6, 1];
const areaOf = ([l, t, r, b]) => (r - l) * (b - t);
const levels = (of) => Array.from({ length: BANDS }, (_, i) => asked(i, of(i)));

test('every way of cutting the page gives each band one plot, and the plots fill the page', () => {
  for (const cut of [...CUTS, ...TALL_CUTS]) {
    expect(cut.flat(Infinity).filter((part) => typeof part === 'number').sort((a, b) => a - b)).toEqual(Array.from({ length: BANDS }, (_, i) => i));
    const weights = levels((i) => (i % 3) / 2);
    const boxes = shareOut(cut, weights, PAGE);
    const all = weights.reduce((sum, w) => sum + w, 0);
    boxes.forEach((box, i) => expect(areaOf(box) / areaOf(PAGE), `band ${i}`).toBeCloseTo(weights[i] / all, 6));
  }
});

test('the letters come in reading order', () => {
  for (const cut of [...CUTS, TALL_CUTS[0]]) {
    expect(cut.flat(Infinity).filter((part) => [0, 4, 7, 10].includes(part))).toEqual([0, 4, 7, 10]);
  }
  // Two columns, read across and then down.
  const [l, o, u, d] = [0, 4, 7, 10].map((band) => shareOut(TALL_CUTS[1], levels(() => 1), [0, 0, 0.56, 1])[band]);
  expect(o[0]).toBeGreaterThan(l[0]);
  expect(u[1]).toBeGreaterThanOrEqual(l[3]);
  expect(d[1]).toBeGreaterThanOrEqual(o[3]);
  expect(d[0]).toBeGreaterThan(u[0]);
});

test('one loud band takes half the page, and nothing is ever without ground', () => {
  for (const loud of [0, 4, 7, 10]) {
    const boxes = shareOut(CUTS[0], levels((i) => (i === loud ? 1 : 0)), PAGE);
    expect(areaOf(boxes[loud]) / areaOf(PAGE)).toBeGreaterThan(0.5);
    for (const box of boxes) expect(areaOf(box)).toBeGreaterThan(0);
  }
});

test('a size jumps up at once, holds through a wobble and falls after the sound', () => {
  expect(follow(0, 1, 1 / 60)).toBe(1);
  let shown = 0.8;
  for (let i = 0; i < 120; i++) shown = follow(shown, 0.77 + 0.04 * Math.sin(i), 1 / 60);
  expect(shown).toBe(0.8);
  const halfway = follow(1, 0, 0.1);
  expect(halfway).toBeLessThan(1);
  expect(halfway).toBeGreaterThan(0);
  // The same fall whatever the frame rate.
  expect(follow(follow(1, 0, 0.05), 0, 0.05)).toBeCloseTo(halfway, 9);
});

test('the bands run from 50 Hz to 16 kHz', () => {
  expect(edgeOf(0)).toBe(50);
  expect(edgeOf(BANDS)).toBeCloseTo(16000, 6);
  expect(nameOf(0)).toBe('50-75 HZ');
  expect(nameOf(BANDS - 1)).toBe('10.6K-16K HZ');
});

test('marks keep clear of the print they are set on', () => {
  const [left, foot] = roomIn('letterL', 0.6, 0.6);
  expect(left).toBeGreaterThan(0.6 * 0.33);
  expect(foot).toBeLessThan(0.6);
  expect(roomIn('rest', 0.6, 0.6)[1]).toBeLessThan(0.1);
});

// Runs a wall for `seconds` with the levels `of(band, time)` gives, and says how far its edges went
// and when it was cut afresh.
function run(of, seconds, beatsASecond = 3) {
  const wall = createWall();
  const cuts = [];
  let far = 0;
  let last = null;
  let way = null;
  for (let t = 0; t < seconds; t += 1 / 60) {
    const levels = Array.from({ length: BANDS }, (_, i) => of(i, t));
    wall.update({ levels, dt: 1 / 60, beats: t * beatsASecond, drop: 0, reach: 1, tall: false, box: PAGE });
    if (way !== null && wall.way !== way) cuts.push(t);
    else if (last) wall.boxes.forEach((box, i) => box.forEach((edge, k) => { far += Math.abs(edge - last[i][k]); }));
    way = wall.way;
    last = wall.boxes.map((box) => [...box]);
  }
  return { wall, far, cuts };
}
const flicker = (i, t) => (Math.sin(t * (40 + i * 7) + i) > 0 ? 0.9 : 0.1);
const sparse = (i, t) => (t % 2 < 0.05 && i % 5 === 0 ? 0.8 : 0.05);

test('in sparse music the plots are laid out by the sound just as it is heard', () => {
  expect(settle(0.2, 0.9, 1 / 60, 0)).toBeCloseTo(0.9);
  expect(run(sparse, 10).wall.busy).toBeLessThan(0.1);
});

test('in busy music the wall steadies, while the sound itself stays as quick', () => {
  const { wall, far, cuts } = run(flicker, 40);
  expect(wall.busy).toBeGreaterThan(0.9);
  let plain = 0;
  let last = null;
  const shown = new Array(BANDS).fill(0);
  for (let t = 0; t < 40; t += 1 / 60) {
    for (let i = 0; i < BANDS; i++) shown[i] = follow(shown[i], flicker(i, t), 1 / 60);
    const boxes = shareOut(CUTS[0], levels((i) => shown[i]), PAGE).map((box) => [...box]);
    if (last) boxes.forEach((box, i) => box.forEach((edge, k) => { plain += Math.abs(edge - last[i][k]); }));
    last = boxes;
  }
  expect(far).toBeLessThan(plain / 3);
  for (let i = 1; i < cuts.length; i++) expect(cuts[i] - cuts[i - 1]).toBeGreaterThan(10);
});

test('a drop gives the page over to one letter at once, however busy it was', () => {
  const { wall } = run(flicker, 12);
  wall.update({ levels: new Array(BANDS).fill(0.5), dt: 1 / 60, beats: 36, drop: 1, reach: 1, tall: false, box: PAGE });
  expect(Math.max(...wall.boxes.map(areaOf)) / areaOf(PAGE)).toBeGreaterThan(0.9);
});
