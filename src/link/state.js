// What the output page tells its control desk over the link: the page's
// state in named parts, sent whole when a desk connects and as changes after.

// Bumped when the shape of a message changes, so a page and a desk from
// different builds ignore each other instead of misreading.
export const LINK_VERSION = 1;

// The parts of the state, each a plain value that can be structured-cloned.
export const PARTS = ['values', 'bank', 'rolling', 'switches', 'control', 'sound', 'view', 'output'];

const isObject = (x) => typeof x === 'object' && x !== null && !Array.isArray(x);

// The page's end. `put` records a part without sending; `flush` (once a frame)
// sends only the parts changed since the last flush; `whole` sends everything.
export function createPublisher(post) {
  const state = {};
  let changed = {};
  return {
    put(part, value) {
      // Copied now so a later change by the caller is neither lost nor half sent.
      const copy = structuredClone(value);
      state[part] = copy;
      changed[part] = copy;
    },
    flush() {
      if (Object.keys(changed).length === 0) return;
      const parts = changed;
      changed = {};
      post({ v: LINK_VERSION, kind: 'changes', parts });
    },
    whole() {
      post({ v: LINK_VERSION, kind: 'state', state: structuredClone(state) });
    },
    get state() { return state; },
  };
}

// The desk's end: the next state after a message. Anything it does not
// understand, and answers (which belong to whoever asked), leave it as it was.
export function applyMessage(state, message) {
  if (!isObject(message) || message.v !== LINK_VERSION) return state;
  if (message.kind === 'state') return isObject(message.state) ? { ...message.state } : state;
  if (message.kind === 'changes') return isObject(message.parts) ? { ...state, ...message.parts } : state;
  return state;
}
