// A tape of the sound the analyser hears, for a take recorded by hand: once told to start,
// it copies every block that comes in (silence where nothing does) and posts the copies in
// batches; told to stop, it posts what it has left and says it is done.

// Samples a channel gathers before a batch is posted: about a tenth of a second.
const BATCH = 4096;

class PulsrTape extends AudioWorkletProcessor {
  constructor() {
    super();
    this.running = false;
    this.left = new Float32Array(BATCH);
    this.right = new Float32Array(BATCH);
    this.filled = 0;
    this.port.onmessage = (event) => {
      if (event.data === 'start') {
        this.filled = 0;
        this.running = true;
      } else if (event.data === 'stop' && this.running) {
        this.post();
        this.running = false;
        this.port.postMessage('done');
      }
    };
  }

  post() {
    if (this.filled === 0) return;
    const left = this.left.slice(0, this.filled);
    const right = this.right.slice(0, this.filled);
    this.port.postMessage([left, right], [left.buffer, right.buffer]);
    this.filled = 0;
  }

  process(inputs) {
    if (!this.running) return true;
    const input = inputs[0];
    const left = input && input[0];
    const right = input && (input[1] || input[0]);
    const count = left ? left.length : 128;
    for (let n = 0; n < count; n++) {
      this.left[this.filled] = left ? left[n] : 0;
      this.right[this.filled] = right ? right[n] : 0;
      this.filled += 1;
      if (this.filled === BATCH) this.post();
    }
    return true;
  }
}

registerProcessor('pulsr-tape', PulsrTape);
