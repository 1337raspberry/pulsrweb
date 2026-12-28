import { expect, test } from 'vitest';
import { FACES, HUGE, LINES, MEMBERS, SMALL, STRIPS, THREAD, ENCORE, ENDS, dueAt, endsAt, pageOf, postAt } from '../src/looks/print/bump-thread.js';
import { GLYPHS } from '../src/looks/lib/dotmatrix.js';

test('every post is by a member, and the thread goes round without end', () => {
  for (const { by } of THREAD) expect(Object.hasOwn(MEMBERS, by), by).toBe(true);
  for (const n of [0, 5, THREAD.length - 1, THREAD.length, THREAD.length * 7 + 3]) {
    const post = postAt(n);
    expect(post.by, n).toBe(THREAD[n % THREAD.length].by);
    expect(post.tall, n).toBeGreaterThan(100);
  }
});

test('a later post is never on an earlier page', () => {
  for (let n = 1; n < 100; n++) expect(pageOf(n)).toBeGreaterThanOrEqual(pageOf(n - 1));
});

test('there is a strip and a face for all, and a large signature is wider than a small one', () => {
  expect(new Set(STRIPS).size).toBe(STRIPS.length);
  expect(LINES.length).toBeGreaterThan(0);
  expect(HUGE[0]).toBeGreaterThan(SMALL[0]);
  for (const face of Object.values(FACES)) expect(JSON.stringify(face).length).toBeGreaterThan(20);
});

test('a blank post is an empty line, and there are some', () => {
  expect(THREAD.filter(({ says }) => says.join('') === '').length).toBeGreaterThan(0);
  for (const { says } of THREAD) expect(says.length).toBeGreaterThan(0);
});

test('the dot font has every character the strips are set in', () => {
  for (const line of LINES) for (const character of line) expect(GLYPHS.has(character) || GLYPHS.has(character.toUpperCase()), `${character} in ${line}`).toBe(true);
});

test('the whole thread is up in good time before it goes round, and every post can be read', () => {
  const last = THREAD.length - 1;
  expect(dueAt(0)).toBe(0);
  expect(dueAt(last)).toBeCloseTo(ENDS);
  expect(dueAt(last + 1)).toBeCloseTo(ENCORE);
  expect(ENCORE).toBeLessThanOrEqual(105);
  expect(endsAt(last) && endsAt(last * 2 + 1) && !endsAt(0)).toBe(true);
  for (let n = 0; n < last * 2; n++) {
    const stays = dueAt(n + 1) - dueAt(n);
    expect(stays, `post ${n}`).toBeGreaterThan(1.5);
    expect(THREAD[n % THREAD.length].says.join(' ').length / stays, `post ${n}`).toBeLessThan(30);
  }
});
