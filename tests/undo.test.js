import { expect, test } from 'vitest';
import { createUndo } from '../src/undo.js';

test('changes come back one at a time, the newest first', () => {
  const undo = createUndo();
  expect(undo.any).toBe(false);
  expect(undo.take()).toBe(null);
  undo.note({ line: 'solid', tint: 'none' }, { line: 'neon', tint: 'none' }, 0);
  undo.note({ line: 'neon', tint: 'none' }, { line: 'neon', tint: 'prism' }, 10);
  expect(undo.any).toBe(true);
  expect(undo.take()).toEqual({ tint: 'none' });
  expect(undo.take()).toEqual({ line: 'solid' });
  expect(undo.any).toBe(false);
});

test('a change that changed nothing is not kept, and one that changed several is one', () => {
  const undo = createUndo();
  undo.note({ gain: 1 }, { gain: 1 }, 0);
  expect(undo.any).toBe(false);
  undo.note({ scene: 'none', line: 'neon', gain: 1 }, { scene: 'hills', line: 'turf', gain: 1 }, 0);
  expect(undo.take()).toEqual({ scene: 'none', line: 'neon' });
});

test('a change of palette keeps its colours with it, though the new one has some of the same name', () => {
  const undo = createUndo();
  undo.note({ palette: 'nord', colours: 'white', gain: 1 }, { palette: 'gotham', colours: 'white', gain: 1 }, 0);
  expect(undo.take()).toEqual({ palette: 'nord', colours: 'white' });
  undo.note({ palette: 'nord', colours: 'white' }, { palette: 'nord', colours: 'aurora' }, 10);
  expect(undo.take()).toEqual({ colours: 'white' });
});

test('a slider dragged is one change, and dragged again later another', () => {
  const undo = createUndo();
  undo.note({ gain: 1 }, { gain: 1.1 }, 0, 'gain');
  undo.note({ gain: 1.1 }, { gain: 1.2 }, 300, 'gain');
  undo.note({ gain: 1.2 }, { gain: 1.3 }, 900, 'gain');
  undo.note({ gain: 1.3 }, { gain: 2 }, 5000, 'gain');
  undo.note({ rows: 60 }, { rows: 61 }, 5100, 'rows');
  expect([undo.take(), undo.take(), undo.take(), undo.take()]).toEqual([{ rows: 60 }, { gain: 1.3 }, { gain: 1 }, null]);
  // Two picks from a list are two changes, however quick.
  undo.note({ line: 'a' }, { line: 'b' }, 0);
  undo.note({ line: 'b' }, { line: 'c' }, 1);
  expect([undo.take(), undo.take()]).toEqual([{ line: 'b' }, { line: 'a' }]);
});

test('only so many are kept, and they can be put aside and brought back', () => {
  const undo = createUndo();
  for (let n = 0; n < 200; n++) undo.note({ n }, { n: n + 1 }, n);
  const aside = undo.all();
  expect(aside.length).toBe(60);
  undo.put();
  expect(undo.any).toBe(false);
  undo.put(aside);
  expect(undo.take()).toEqual({ n: 199 });
});
