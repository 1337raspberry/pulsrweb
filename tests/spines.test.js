import { describe, expect, it } from 'vitest';
import { SHEET, SPINES, dressOf, layOutSpines } from '../src/looks/print/spines-art.js';
import { COMES, FIRST, createShelf } from '../src/looks/print/spines-shelf.js';

function dice(seed) {
  let n = seed;
  return () => {
    n = (n * 16807) % 2147483647;
    return n / 2147483647;
  };
}

const DT = 1 / 60;
const run = (shelf, seconds, step = {}, each = () => {}) => {
  for (let i = 0; i < seconds * 60; i++) {
    shelf.step({ now: i * DT, dt: DT, beat: i % 30 === 0, loud: 1, heard: () => 0, ...step, drop: step.dropAt === i });
    each(i);
  }
};

describe('what is printed on the spines', () => {
  it('finds room for all of them, none over another', () => {
    const places = layOutSpines();
    expect(places).toHaveLength(SPINES.length);
    places.forEach(([x, y, w, h], i) => {
      expect(x + w).toBeLessThanOrEqual(SHEET[0]);
      expect(y + h).toBeLessThanOrEqual(SHEET[1]);
      places.forEach(([ax, ay, aw, ah], j) => {
        if (i !== j) expect(x + w <= ax || ax + aw <= x || y + h <= ay || ay + ah <= y).toBe(true);
      });
    });
  });

  it('never prints a title in the colour of its paper', () => {
    SPINES.forEach((spine, i) => {
      for (let turn = 0; turn < 10; turn++) {
        const [paper, first, second, third] = dressOf(i, turn);
        // A tape's title is on its card, which is the second ink.
        if (spine.kind === 'tape') expect(second).not.toBe(first);
        else expect(first).not.toBe(paper);
        expect(third).toBeLessThan(6);
      }
    });
  });
});

describe('the shelf', () => {
  it('is full from the first, and stays packed with no gaps', () => {
    const shelf = createShelf({ chance: dice(4) });
    run(shelf, 20, {}, () => {
      const { row } = shelf;
      for (let i = 1; i < row.length; i++) expect(row[i].x).toBeCloseTo(row[i - 1].x + row[i - 1].w, 6);
      expect(row.at(-1).x + row.at(-1).w).toBeGreaterThan(4);
    });
    expect(shelf.row[0].x).toBeCloseTo(FIRST, 1);
  });

  it('brings one out to its full reach on the frame it is heard', () => {
    const shelf = createShelf({ chance: dice(4) });
    run(shelf, 1);
    shelf.step({ now: 1, dt: DT, heard: (x) => (x > 1 && x < 1.3 ? 1 : 0) });
    const out = shelf.row.filter((each) => each.x + each.w / 2 > 1 && each.x + each.w / 2 < 1.3);
    expect(out.length).toBeGreaterThan(0);
    for (const each of out) expect(each.z).toBeGreaterThanOrEqual(COMES);
  });

  it('files one a beat at the near end, and none in silence', () => {
    const shelf = createShelf({ chance: dice(8) });
    const before = shelf.row[0].number;
    run(shelf, 4, { loud: 0 });
    expect(shelf.row[0].number).toBe(before);
    run(shelf, 4);
    expect(shelf.row[0].number).toBe(before + 8);
  });

  it('has something else in nearly every place after a drop', () => {
    const shelf = createShelf({ chance: dice(8) });
    run(shelf, 1, { loud: 0 });
    const before = new Map(shelf.row.map((each) => [each.number, each.art]));
    run(shelf, 2, { loud: 0, dropAt: 0 });
    const seen = shelf.row.filter((each) => each.art >= 0 && each.x < 2.5);
    expect(seen.filter((each) => before.get(each.number) !== each.art).length).toBe(seen.length);
    for (const each of shelf.row) expect(each.tilt).toBeLessThan(0.01);
  });
});
