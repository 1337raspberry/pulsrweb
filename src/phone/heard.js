// The samples an app hands over, through the filter bank and the level mapper, as the audio worklet
// does it, but with no AudioContext. They come as text, as that is all an app can hand a page quickly
// on every system: 32-bit floats at 48 kHz, left and right in turn, in base64.
import { BANDS, CHANNELS, FRAME_RATE, FilterBank } from '../../public/audio/filter-bank.js';
import { LevelMapper } from '../../public/audio/level-mapper.js';

export const WIDTH = BANDS * CHANNELS;
// How far behind the newest the picture reads, in seconds, to glide over buffers coming in lumps.
export const HOLD = 0.03;
const RATE = 48000;
const BLOCK = 128;

// Takes the samples, and gives `each(position, levels)` every frame of levels they fill, `position` in seconds.
export function createHeard(each) {
  const bank = new FilterBank(BANDS, FRAME_RATE, RATE);
  const mapper = new LevelMapper(FRAME_RATE, BANDS);
  const left = new Float32Array(BLOCK);
  const right = new Float32Array(BLOCK);
  let filled = 0;
  let position = 0;
  return (text) => {
    const bytes = Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
    const samples = new Float32Array(bytes.buffer);
    for (let i = 0; i < samples.length; i += 2) {
      left[filled] = samples[i];
      right[filled] = samples[i + 1];
      if (++filled < BLOCK) continue;
      filled = 0;
      bank.process(left, right, BLOCK, (done, db) => {
        const levels = new Float32Array(WIDTH);
        mapper.map(db, levels);
        each((position + done) / RATE, levels);
      });
      position += BLOCK;
    }
  };
}
