// Output mode's picture: a hidden page that draws pulsr at the output size, offscreen, and
// hands every frame it draws to Syphon as "pulsr", for VJ software and other apps on this
// computer to take. The frames stay on the GPU: Chromium shares each one as a texture,
// which the binding passes on without copying it.
//
// It also gives the desk a small copy of each frame to show (the sender's own preview,
// made on the GPU beside the send), turns the hidden page's camera from the desk's
// pointer, and says when the picture stops going out.

import { paintStep } from './paint.js';

// The name other software lists the picture under.
export const NAME = 'pulsr';
// Frames a second drawn and sent.
export const FRAME_RATE = 60;
// The most the desk's preview may be, in pixels; the picture is fitted inside it.
export const PREVIEW_WIDTH = 960;
export const PREVIEW_HEIGHT = 540;
// Milliseconds with no frame before the picture counts as stalled.
export const STALL_MS = 1000;
// Milliseconds a page that has just loaded may take to draw its first frame.
export const FIRST_FRAME_MS = 10000;
// Milliseconds between checks on whether frames are going out.
export const CHECK_MS = 250;
// Milliseconds over which the frame rate is measured.
export const RATE_MS = 1000;

// The mouse buttons, by the number a pointer event gives them.
const BUTTONS = ['left', 'middle', 'right'];
// Failures that last until a frame goes out again; any other is replaced by a newer one.
const LASTING = new Set(['crashed', 'sender']);

// `bridge` is the loaded binding; `size` is a listed output size; `url` is the page to
// show; `preload` the script it runs with, and `additionalArguments` what that script is
// told. `report(kind, detail)` hears of each failure as it starts, with these kinds:
// - 'sender': Syphon would not take a frame;
// - 'crashed': the hidden page's renderer has gone;
// - 'stalled': no frame for more than STALL_MS;
// - 'dropping': frames arrive but none goes out, with the binding's reasons;
// - 'resumed': frames are going out again.
// `onPreview({ width, height, data })` is handed each preview, tightly packed RGBA.
//
// Throws, having made nothing, when a sender cannot be made.
export function createOutput({ BrowserWindow, bridge, size, preload, url, report, onPreview, additionalArguments = [] }) {
  const { TextureSender, sendTextureFromPaintEvent } = bridge;
  let failure = null;
  // What has arrived and what has gone out since the frame rate was last measured.
  let arrived = 0;
  let sent = 0;
  let dropped = 0;
  const reasons = new Set();
  let measuredAt = Date.now();
  let fps = 0;
  // When the last frame arrived, and when the page last finished loading.
  let frameAt = null;
  let loadedAt = null;
  // The mouse button held down in a drag from the desk.
  let held = null;

  function fail(kind, detail = '') {
    if (failure?.kind === kind || LASTING.has(failure?.kind)) return;
    failure = { kind, detail };
    report?.(kind, detail);
  }

  function recover() {
    if (!failure) return;
    failure = null;
    report?.('resumed', '');
  }

  // A sender at `next`, with its preview tap, ready to send each frame through the binding.
  function makeSender(next) {
    const native = new TextureSender(NAME, next.width, next.height);
    try {
      native.setPreview(PREVIEW_WIDTH, PREVIEW_HEIGHT, (frame) => {
        if (sinks?.stopped) return;
        try {
          onPreview?.({ width: frame.width, height: frame.height, data: frame.data });
        } catch (error) {
          console.warn(`pulsr: the preview could not be passed on: ${error.message}`);
        }
      });
    } catch (error) {
      // Without the tap the desk shows no picture, but the output goes on.
      console.warn(`pulsr: no preview: ${error.message}`);
    }
    return {
      native,
      send(info) {
        const defect = sendTextureFromPaintEvent(native, info);
        if (defect) {
          dropped += 1;
          reasons.add(defect.reason);
          return;
        }
        sent += 1;
        recover();
      },
    };
  }

  let sinks = null;
  let sender = makeSender(size);
  sinks = {
    stopped: false,
    size,
    projector: null,
    sender,
    // The preview is made by the sender, in the same GPU work as the send: nothing more to
    // do for it here.
    preview: null,
    onFrame: () => {
      frameAt = Date.now();
      arrived += 1;
    },
    report: (sink, error) => {
      if (sink === 'sender') fail('sender', error.message);
      else console.warn(`pulsr: the output's ${sink} failed: ${error.message}`);
    },
  };

  const window = new BrowserWindow({
    width: size.width,
    height: size.height,
    show: false,
    title: NAME,
    backgroundColor: '#000000',
    webPreferences: {
      preload,
      offscreen: { useSharedTexture: true, deviceScaleFactor: 1 },
      // Hidden, the page would otherwise be slowed down as a background page is.
      backgroundThrottling: false,
      additionalArguments,
    },
  });
  const page = window.webContents;
  page.setFrameRate(FRAME_RATE);
  page.on('paint', (event) => paintStep(sinks, event));
  page.on('did-finish-load', () => {
    loadedAt = Date.now();
  });
  page.on('render-process-gone', (_event, details) => fail('crashed', details?.reason ?? ''));

  // Whether frames are going out, and how fast.
  const checking = setInterval(() => {
    if (sinks.stopped) return;
    const now = Date.now();
    const since = frameAt ?? loadedAt;
    const allowed = frameAt === null ? FIRST_FRAME_MS : STALL_MS;
    if (since !== null && now - since > allowed) fail('stalled', `no frame for ${((now - since) / 1000).toFixed(1)} s`);
    if (now - measuredAt < RATE_MS) return;
    // Only frames Syphon took count, not paints.
    fps = Math.round((sent * 1000) / (now - measuredAt));
    if (sent === 0 && (dropped > 0 || arrived > 0)) fail('dropping', [...reasons].join(', ') || 'no frame was sent');
    arrived = 0;
    sent = 0;
    dropped = 0;
    reasons.clear();
    measuredAt = now;
  }, CHECK_MS);
  checking.unref?.();

  window.loadURL(url);

  return {
    window,

    // Sends at `next` from now on: a new sender, the window at the new size, and paints at
    // the old one let go. Resolves to { ok }, or { ok: false, why } where a sender cannot be
    // made at the new size, in which case everything stays at the old one.
    resize(next) {
      if (sinks.stopped || (next.width === sinks.size.width && next.height === sinks.size.height)) return { ok: true };
      let made;
      try {
        made = makeSender(next);
      } catch (error) {
        return { ok: false, why: error.message };
      }
      const old = sender;
      sender = made;
      sinks.sender = made;
      sinks.size = next;
      old.native.stop();
      if (!window.isDestroyed()) window.setSize(next.width, next.height);
      return { ok: true };
    },

    // Replays a pointer or wheel event from the desk's preview on the hidden page, where the
    // page's own camera controls take it as they take a real mouse. `type` is 'down',
    // 'move', 'up' or 'wheel'; `x` and `y` are shares, 0 to 1, of the picture's width and
    // height; `button` is a pointer event's (0 left, 1 middle, 2 right); and the deltas are
    // a wheel event's own.
    drag({ type, x, y, button, deltaX = 0, deltaY = 0 } = {}) {
      if (sinks.stopped || window.isDestroyed() || !Number.isFinite(x) || !Number.isFinite(y)) return;
      const at = { x: Math.round(x * sinks.size.width), y: Math.round(y * sinks.size.height) };
      if (type === 'down') {
        held = BUTTONS[button] ?? 'left';
        page.sendInputEvent({ type: 'mouseDown', ...at, button: held, clickCount: 1 });
      } else if (type === 'up') {
        page.sendInputEvent({ type: 'mouseUp', ...at, button: held ?? BUTTONS[button] ?? 'left', clickCount: 1 });
        held = null;
      } else if (type === 'move') {
        page.sendInputEvent({ type: 'mouseMove', ...at, modifiers: held ? [`${held}ButtonDown`] : [] });
      } else if (type === 'wheel' && Number.isFinite(deltaX) && Number.isFinite(deltaY)) {
        // Electron's wheel runs the other way to the page's: a page's +120 is sent as -120.
        page.sendInputEvent({ type: 'mouseWheel', ...at, deltaX: -deltaX, deltaY: -deltaY, canScroll: true });
      }
    },

    // What the desk shows of the output.
    facts() {
      return {
        size: { name: sinks.size.name, width: sinks.size.width, height: sinks.size.height },
        name: NAME,
        fps,
        projector: null,
        failure,
      };
    },

    // In this order, so that nothing reaches a stopped sender: no more frames are taken,
    // the page goes, then the sender.
    stop() {
      if (sinks.stopped) return;
      sinks.stopped = true;
      clearInterval(checking);
      if (!window.isDestroyed()) window.destroy();
      sender.native.stop();
    },
  };
}
