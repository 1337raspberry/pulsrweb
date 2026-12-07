// What the page can ask of the desktop app: to listen for OSC messages on a port, to stop,
// to be handed each message that arrives, and to be told the addresses this computer has
// on its networks, which a sender needs; to keep a recorded take; and, in output mode, what
// the hidden output page and the desk need of each other and of the app. Loaded before the
// page, in a world of its own; the page sees only `pulsrDesktop` below.
const { contextBridge, ipcRenderer } = require('electron');

// The message a channel to the other output-mode page arrives under, in the page's world.
const LINK = 'pulsr:link';

// Which mode the app is in, read from the page's own address: the hidden output page
// (`?output`), the desk and the projector are output mode's; the plain page is the single
// window's.
const here = new URL(location.href);
const mode = here.searchParams.has('output') || here.pathname === '/desk.html' || here.pathname === '/projector.html' ? 'output' : 'single';

// The last notice the app sent, kept for a page that asks for it after it arrived.
let notice = null;
const noticeHandlers = [];
ipcRenderer.on('notice', (_event, text) => {
  notice = text;
  for (const handler of noticeHandlers) handler(text);
});

const api = {
  mode,
  // Whether this system can open output mode.
  outputOffered: process.argv.includes('--pulsr-output-offered'),

  // Resolves to { ok, port }, or { ok: false, why }.
  listenOsc: (port) => ipcRenderer.invoke('osc:listen', port),
  closeOsc: () => ipcRenderer.invoke('osc:close'),
  // `handler` is called with each message: { address, args }.
  onOsc: (handler) => {
    ipcRenderer.on('osc', (_event, message) => handler(message));
  },
  // Resolves to a list of addresses such as "192.168.1.20", empty with no network.
  addresses: () => ipcRenderer.invoke('osc:addresses'),
  // Keeps a recorded take, { bytes, name, ending, text }, in the videos folder. Resolves to
  // { ok, path }, or { ok: false, why }.
  saveTake: (take) => ipcRenderer.invoke('take:save', take),

  // Switches the app to `mode`, 'single' or 'output', opening on `fragment` (the look, as a
  // link's fragment) with `sound`: { route: 'system' }, { route: 'mic', input: id }, or null.
  // From the desk it asks the output page for those first. Resolves to { ok } or
  // { ok: false, why }.
  switchMode: ({ mode: to, fragment = '', sound = null } = {}) => ipcRenderer.invoke('mode:switch', { mode: to, fragment, sound }),
  // `handler` is called with { mode } when the app is about to switch to that mode, and
  // answers through switchMode with the look and the sound.
  onSwitchAsked: (handler) => {
    ipcRenderer.on('mode:ask', (_event, ask) => handler(ask));
  },
  // `handler` is called with a text saying why something the app tried did not happen,
  // such as output mode not starting. A notice that came first is handed over at once.
  onNotice: (handler) => {
    noticeHandlers.push(handler);
    if (notice !== null) handler(notice);
  },

  // The desk's pointer on its preview, for the hidden page's camera: { type, x, y, button,
  // deltaX, deltaY }, with `type` 'down', 'move', 'up' or 'wheel', `x` and `y` shares from
  // 0 to 1 of the picture, `button` a pointer event's and the deltas a wheel event's.
  drag: (event) => ipcRenderer.send('output:drag', event),
  // `handler` is called every second, and on any change, with the output's facts:
  // { size: { name, width, height }, name, fps, projector, failure }.
  onFacts: (handler) => {
    ipcRenderer.on('facts', (_event, facts) => handler(facts));
  },
  // `handler` is called with each preview of the picture: { width, height, data }, the data
  // tightly packed RGBA.
  onPreview: (handler) => {
    ipcRenderer.on('preview', (_event, frame) => handler(frame));
  },
  // Changes the output: `size` is one of the listed sizes' names, such as "1920x1080".
  setOutput: ({ size, projector } = {}) => ipcRenderer.invoke('output:set', { size, projector }),
  // Resolves to the displays this computer has: [{ id, label }].
  displays: () => ipcRenderer.invoke('output:displays'),
  // Makes the hidden output page again, after it has crashed or stalled.
  restartOutput: () => ipcRenderer.invoke('output:restart'),
};

// The channel between the output page and the desk is a MessagePort, which cannot cross
// from this world into the page's as an argument. So `pulsrDesktop` is put together in the
// page's own world, with an `onLink` there that hears the port posted to the window.
contextBridge.executeInMainWorld({
  func: (bridged, message) => {
    let port = null;
    const handlers = [];
    window.addEventListener('message', (event) => {
      if (event.source !== window || event.data !== message || !event.ports?.[0]) return;
      port = event.ports[0];
      for (const handler of handlers) handler(port);
    });
    const desktop = Object.freeze({
      ...bridged,
      // `handler` is called with the MessagePort to the other page, now if there is one,
      // and again with a new one whenever either page loads again.
      onLink(handler) {
        handlers.push(handler);
        if (port) handler(port);
      },
    });
    // Fixed in place, as an exposed API would be.
    Object.defineProperty(window, 'pulsrDesktop', { value: desktop, enumerable: true });
  },
  args: [api, LINK],
});

ipcRenderer.on('link', (event) => window.postMessage(LINK, '*', event.ports));
