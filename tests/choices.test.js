import { expect, test } from 'vitest';
import { choiceOf, choicesOf, readChoice } from '../src/audio/choices.js';

const MICS = [{ id: 'a', label: 'Microphone', loopback: false }, { id: 'b', label: 'Line in', loopback: false }];

test('the computer\'s own sound comes first, then each input by name, then files', () => {
  expect(choicesOf(MICS, 'system')).toEqual([
    { id: 'system', label: 'this computer’s sound' },
    { id: 'mic:a', label: 'Microphone' },
    { id: 'mic:b', label: 'Line in' },
    { id: 'files', label: 'audio files' },
  ]);
  expect(choicesOf(MICS, 'system', { test: true }).at(-1)).toEqual({ id: 'test', label: 'test signal' });
});

test('inputs with no names yet, or one that cannot be told, are a single choice', () => {
  expect(choicesOf([], 'system').map(({ id }) => id)).toEqual(['system', 'mic', 'files']);
  expect(choicesOf(MICS, 'mic').map(({ id }) => id)).toEqual(['system', 'mic', 'mic:a', 'mic:b', 'files']);
});

test('a choice reads back as the source and input it stands for', () => {
  expect(readChoice(choiceOf('mic', 'a:b'))).toEqual({ route: 'mic', input: 'a:b' });
  expect(readChoice(choiceOf('mic', null))).toEqual({ route: 'mic', input: undefined });
  expect(readChoice(choiceOf('system', 'a'))).toEqual({ route: 'system', input: undefined });
  for (const id of ['', 'tab', 'mic:', 'constructor', null, 3]) expect(readChoice(id)).toBeNull();
});
