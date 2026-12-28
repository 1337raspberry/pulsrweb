// What is painted on the panel of the `panelgap` shape: one warning at a time, so big that the
// picture only holds a part of it, sprayed through a stencil.
import { letter, measure } from './lettering.js';
import { sheetOf } from './print.js';

// The stencils' size in pixels, and how wide a picture they are drawn for, in heights.
export const WIDE = 2048;
export const HIGH = 1328;
export const SPAN = 1.542;

const poly = (ctx, points) => {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fill();
};
// A word `wide` across from `x`, standing on `y`.
const word = (ctx, text, x, y, wide, options = {}) => {
  const o = { face: 'block', ...options };
  const size = wide / measure(text, { ...o, size: 1 });
  letter(ctx, text, { ...o, size, x, y });
  // The bridges that hold the middles of a stencil's round letters.
  ctx.globalCompositeOperation = 'destination-out';
  [...text].forEach((one, i) => {
    if (!'OD0689'.includes(one)) return;
    const [before, after] = [i, i + 1].map((n) => (n ? measure(text.slice(0, n), { ...o, size }) : 0));
    ctx.fillRect(x + (before + after) / 2 - size * 0.018, y - size * 1.1, size * 0.036, size * 1.2);
  });
  ctx.globalCompositeOperation = 'source-over';
  return size;
};

const STENCILS = [
  (ctx) => {
    const size = word(ctx, 'FEAR', -210, 1010, 2660);
    ctx.fillRect(-10, 1010 - size - 96, WIDE + 20, 46);
  },
  (ctx) => {
    // A triangle with its call to attention cut out.
    poly(ctx, [[1040, -190], [2330, 1130], [-250, 1130]]);
    ctx.globalCompositeOperation = 'destination-out';
    poly(ctx, [[930, 330], [1150, 330], [1100, 780], [980, 780]]);
    poly(ctx, [[960, 850], [1120, 850], [1120, 1000], [960, 1000]]);
    ctx.fillRect(1022, -200, 36, 540);
    ctx.globalCompositeOperation = 'source-over';
  },
  (ctx) => {
    // Arrows that point the way the sound goes, up and out.
    for (const y of [-60, 420, 900]) poly(ctx, [[1024, y], [2200, y + 520], [2200, y + 800], [1024, y + 280], [-152, y + 800], [-152, y + 520]]);
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillRect(1004, -100, 40, 1500);
    ctx.globalCompositeOperation = 'source-over';
  },
  (ctx) => {
    word(ctx, '118', 70, 1010, 1500);
    word(ctx, 'DB', 1640, 520, 560);
  },
];

// The stencil in use, as how much paint each point has. `next()` cuts the following one.
export function createStencil() {
  let at = 0;
  const sheet = sheetOf((ctx) => {
    ctx.fillStyle = '#f00';
    STENCILS[at](ctx);
  });
  sheet.fit(WIDE, HIGH);
  return {
    texture: sheet.texture,
    next() {
      at = (at + 1) % STENCILS.length;
      sheet.paint();
    },
    dispose: sheet.dispose,
  };
}

// The small lettering beside the gap, as `createWords` takes it.
export const NOTES = {
  slide: ['THIS EDGE MOVES. KEEP IT CLEAN.', 'tight', { track: 0.06, tall: 60 }],
  gap: ['GAP TOLERANCE 0.3 AT REST, 30 WHEN LOUD', 'tiny', { tall: 46 }],
  touch: ['TOUCH UP AFTER EVERY DROP', 'tiny', { tall: 46 }],
  part: ['PANEL 22-A / SPECTRUM SIDE', 'tight', { track: 0.06, tall: 60 }],
  seam: ['SEAM 4 / 60 HZ TO 8 KHZ', 'tight', { track: 0.06, tall: 60 }],
  pry: ['OPENS BY ITSELF. DO NOT PRY.', 'tiny', { tall: 46 }],
  ...Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`d${i}`, [String(i), 'tight', { tall: 60 }]])),
};
