// What the desktop app can listen to, as one list for the control desk and the single
// window: this computer's own sound, each input by name, the visitor's files and, for the
// desk, the test signal. Each is { id, label }, where the id says which source it is and, for
// an input, which one.

// What an input's id in the list starts with, before the input's own.
const INPUT = 'mic:';

// The list, given the inputs as `listInputs` gives them and the id of the choice that is on.
// Inputs have no names until the system gives them, and the one in use cannot always be told:
// then one choice stands for whichever input the system offers.
export function choicesOf(inputs, current, { test = false } = {}) {
  const any = inputs.length === 0 || current === 'mic';
  return [
    { id: 'system', label: 'this computer’s sound' },
    ...(any ? [{ id: 'mic', label: 'mic / line in' }] : []),
    ...inputs.map(({ id, label }) => ({ id: INPUT + id, label })),
    { id: 'files', label: 'audio files' },
    ...(test ? [{ id: 'test', label: 'test signal' }] : []),
  ];
}

// The id a source has in the list, `input` being the input's own id where it is known.
export const choiceOf = (route, input) => (route === 'mic' && input ? INPUT + input : route);

// The source an id stands for, as { route, input }, or null for anything not in a list.
export function readChoice(id) {
  if (typeof id !== 'string') return null;
  if (id.startsWith(INPUT)) return id.length > INPUT.length ? { route: 'mic', input: id.slice(INPUT.length) } : null;
  return ['system', 'mic', 'files', 'test'].includes(id) ? { route: id, input: undefined } : null;
}

// The source that the capture's name for its sound belongs to, or null for none.
export function routeOf(source) {
  if (typeof source !== 'string') return null;
  if (source.startsWith('computer audio')) return 'system';
  return { microphone: 'mic', files: 'files', 'test signal': 'test' }[source] ?? null;
}
