// The small printed things of the `molars` look: the numbers over the teeth and the patient's
// card. Drawn on canvases at the size they are shown, `h` canvas pixels to a height, y down, in
// three inks: red is the card's dark print, green its paper and blue the accent.
import { letter } from './lettering.js';
import { TEETH } from './molars-jaw.js';

const [PRINT, PAPER, ACCENT] = ['#ff0000', '#00ff00', '#0000ff'];

function shape(ctx, colour, points) {
  ctx.fillStyle = colour;
  ctx.beginPath();
  points.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](x, y));
  ctx.fill();
}
const plate = (ctx, colour, x, y, w, h, cut = 0) => shape(ctx, colour, [[x + cut, y], [x + w - cut, y], [x + w, y + cut], [x + w, y + h - cut], [x + w - cut, y + h], [x + cut, y + h], [x, y + h - cut], [x, y + cut]]);
const say = (ctx, text, x, y, size, options = {}) => letter(ctx, text, { x, y, size, face: 'tight', ...options });

// How wide and how tall each is, in heights.
export const CARD = { wide: 0.43, tall: 0.152 };
// Where the card's chart is on it, from its upper left: two rows of a box to each tooth.
export const CHART = { left: 0.014, top: 0.083, step: 0.0309, side: 0.0255, down: 0.03 };
export const NUMBER = { wide: 0.034, tall: 0.017 };

// The numbers, a row to each tooth.
export function paintNumbers(ctx, w, h) {
  ctx.fillStyle = PRINT;
  for (let n = 0; n < TEETH; n++) say(ctx, String(n + 1).padStart(2, '0'), w / 2, ((n + 0.94) * h) / TEETH, (h / TEETH) * 0.86, { align: 'centre' });
}

export function paintCard(ctx, h) {
  plate(ctx, PRINT, 0, 0, CARD.wide * h, CARD.tall * h, 0.012 * h);
  plate(ctx, PAPER, 0.005 * h, 0.005 * h, (CARD.wide - 0.01) * h, (CARD.tall - 0.01) * h, 0.01 * h);
  ctx.fillStyle = PRINT;
  say(ctx, 'OPEN WIDE', 0.014 * h, 0.04 * h, 0.024 * h);
  say(ctx, 'THIS WILL BE LOUD', 0.014 * h, 0.0585 * h, 0.0115 * h, { track: 0.05 });
  say(ctx, 'LAST CHECK-UP', 0.215 * h, 0.0255 * h, 0.0095 * h, { track: 0.05 });
  say(ctx, 'NEVER', 0.3 * h, 0.0255 * h, 0.0095 * h, { track: 0.05 });
  say(ctx, 'DAILY SUGAR', 0.215 * h, 0.042 * h, 0.0095 * h, { track: 0.05 });
  say(ctx, 'YES', 0.3 * h, 0.042 * h, 0.0095 * h, { track: 0.05 });
  say(ctx, 'BITES WHEN PLAYED', 0.215 * h, 0.0585 * h, 0.0095 * h, { track: 0.05 });
  plate(ctx, ACCENT, 0.372 * h, 0.016 * h, 0.044 * h, 0.044 * h, 0.008 * h);
  ctx.fillStyle = PAPER;
  plate(ctx, PAPER, 0.389 * h, 0.023 * h, 0.01 * h, 0.03 * h);
  plate(ctx, PAPER, 0.379 * h, 0.033 * h, 0.03 * h, 0.01 * h);
  plate(ctx, PRINT, 0.014 * h, 0.07 * h, (CARD.wide - 0.028) * h, 0.003 * h);
  for (let row = 0; row < 2; row++) {
    for (let n = 0; n < TEETH; n++) {
      const [x, y] = [CHART.left + n * CHART.step, CHART.top + row * CHART.down];
      plate(ctx, PRINT, x * h, y * h, CHART.side * h, CHART.side * h, 0.005 * h);
      plate(ctx, PAPER, (x + 0.0025) * h, (y + 0.0025) * h, (CHART.side - 0.005) * h, (CHART.side - 0.005) * h, 0.004 * h);
    }
  }
}
