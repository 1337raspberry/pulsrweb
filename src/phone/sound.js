// Stands in for src/audio/capture.js in an app on a phone (vite.phone.config.js): the sound is the
// samples the app hands to `window.hear`. It has the parts of the real one that the page reads, and
// no AudioContext, which would take the phone's sound over from the app.
import { HOLD, createHeard } from './heard.js';

export const db = (value) => `${value.toFixed(1)} dB`;
export const ms = (value) => `${value.toFixed(0)} ms`;

export function createCapture({ onFrames }) {
  let on = false;
  const hear = createHeard((position, levels) => {
    let peak = 0;
    for (const v of levels) peak = Math.max(peak, v);
    onFrames({ positions: [position], levels, peak });
  });
  window.hear = (text) => { if (on) hear(text); };
  // The same where the app's page has worked it out already, in a thread of its own: a list of
  // { positions, levels, peak }.
  window.heard = (frames) => { if (on) for (const frame of frames) onFrames(frame); };
  const start = async () => {
    on = true;
    return { ok: true };
  };
  return {
    testSignal: start, microphone: start, files: start, share: start, switchInput: start,
    stop() { on = false; },
    get kind() { return on ? 'app' : 'none'; },
    // The app says for itself when nothing is coming through.
    stream: null, context: null, label: '', inputId: null, queued: 0, progress: null,
    get heardAfter() { return on ? HOLD : 0; },
    inputs: async () => [], wake: async () => true, record: () => null,
    seek() {}, nextFile() {}, previousFile() {},
  };
}
