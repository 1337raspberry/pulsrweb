import { expect, test } from 'vitest';
import { LANES, createTempo, layLanes } from '../src/looks/print/dubplate-lanes.js';

test('the lanes fill the sheet with none over another, and are the same every time', () => {
  const lanes = layLanes();
  expect(lanes.length).toBe(LANES);
  expect(lanes[0].from).toBe(0);
  expect(lanes.at(-1).to).toBeCloseTo(1, 9);
  lanes.forEach((lane, i) => {
    if (i) expect(lane.from).toBe(lanes[i - 1].to);
    expect(lane.middle - lane.half).toBeGreaterThan(lane.from);
    expect(lane.middle + lane.half).toBeLessThan(lane.to);
  });
  expect(layLanes()).toEqual(lanes);
});

test('a few bars are blocks, most are thin, and some come from the right', () => {
  const lanes = layLanes();
  const blocks = lanes.filter((lane) => lane.block);
  const thickest = Math.max(...lanes.filter((lane) => !lane.block).map((lane) => lane.half));
  expect(blocks.length).toBe(4);
  for (const block of blocks) expect(block.half).toBeGreaterThan(thickest);
  expect(new Set(blocks.map((lane) => lane.side)).size).toBe(2);
  const right = lanes.filter((lane) => lane.side < 0).length;
  expect(right).toBeGreaterThan(LANES * 0.2);
  expect(right).toBeLessThan(LANES * 0.6);
});

// The tempo found from beats at these places in a bar, counted in beats, for some bars of it.
function found(tempo, places, { bars = 6, uneven = 0 } = {}) {
  const heard = createTempo();
  let out = null;
  for (let bar = 0; bar < bars; bar++) {
    for (const [i, place] of places.entries()) out = heard.beat(3 + ((bar * 4 + place) * 60) / tempo + uneven * ((i + bar) % 2 ? 1 : -1));
  }
  return out;
}

test('the tempo is found from a beat on every beat, and from a broken one', () => {
  expect(found(128, [0, 1, 2, 3])).toBeCloseTo(128, 0);
  expect(found(100, [0, 1, 2, 3], { uneven: 0.006 })).toBeCloseTo(100, -0.5);
  expect(Math.abs(found(174, [0, 1, 2.5, 3]) - 174)).toBeLessThanOrEqual(1);
});

test('nothing is called a tempo until enough beats are heard, nor beats that keep none', () => {
  const tempo = createTempo();
  for (let i = 0; i < 6; i++) expect(tempo.beat(i * 0.5)).toBeNull();
  const loose = createTempo();
  let out = null;
  for (const at of [0, 0.31, 0.97, 1.2, 1.99, 2.42, 3.3, 3.55, 4.48, 5.21]) out = loose.beat(at);
  expect(out).toBeNull();
});
