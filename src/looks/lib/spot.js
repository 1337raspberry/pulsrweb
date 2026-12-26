// The spot of light on a tube's screen, pushed about by two signals, one across and one up.
// It has weight, in a manner of speaking: the amplifiers that push it can only move it so
// fast, so it rounds off corners, and after a leap it runs a little past and settles back.
// It is one spot, always lit and never lifted, so everywhere it goes is drawn, the leaps
// too; they are faint only because it is so soon over them. Plain arithmetic, tested without
// a renderer.

// The fastest wiggle the amplifiers follow, in Hz, and how well a swing is damped: 1 would
// settle without running past.
const FOLLOWS_HZ = 34000;
const DAMPED = 0.62;
// Steps the spot is moved in for each sample of the signals.
export const STEPS = 2;

// Numbers to a segment: from x and y, to x and y; and to its light: the seconds the spot
// spent on it, and how long before the end of the run that was.
export const SEGMENT = 4;
export const LIGHT = 2;

// A spot that can be moved by up to `most` samples at once.
export function createSpot(most) {
  const segments = new Float32Array(most * STEPS * SEGMENT);
  const lights = new Float32Array(most * STEPS * LIGHT);
  let x = 0;
  let y = 0;
  let speedX = 0;
  let speedY = 0;
  let wasLeft = 0;
  let wasRight = 0;

  // Moves the spot by `count` samples of `left` and `right` (-1 to 1) at `rate` a second.
  // Gives back how many segments that made.
  function run(left, right, count, rate) {
    const dt = 1 / (rate * STEPS);
    const pull = (2 * Math.PI * FOLLOWS_HZ * dt) ** 2;
    const drag = 1 / (1 + 2 * DAMPED * 2 * Math.PI * FOLLOWS_HZ * dt);
    const n = Math.min(count, most) * STEPS;
    for (let i = 0; i < n; i++) {
      const sample = Math.floor(i / STEPS);
      const t = ((i % STEPS) + 1) / STEPS;
      const fromX = x;
      const fromY = y;
      // Speeds are in screens a step, so that no step's length comes into them.
      speedX = (speedX + pull * (wasLeft + (left[sample] - wasLeft) * t - x)) * drag;
      speedY = (speedY + pull * (wasRight + (right[sample] - wasRight) * t - y)) * drag;
      x += speedX;
      y += speedY;
      if (t === 1) {
        wasLeft = left[sample];
        wasRight = right[sample];
      }
      const at = i * SEGMENT;
      segments[at] = fromX;
      segments[at + 1] = fromY;
      segments[at + 2] = x;
      segments[at + 3] = y;
      lights[i * LIGHT] = dt;
      lights[i * LIGHT + 1] = (n - 1 - i) * dt;
    }
    return n;
  }

  return { segments, lights, run };
}
