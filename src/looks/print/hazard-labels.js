// The labels that lie on the hazard rings: the lettering on the middle plate, and two plates
// in the picture's corners. Each is drawn on a canvas at the size it is shown, `h` canvas
// pixels to a height, y down, in three inks: red is the tape's bright colour, green its dark
// one and blue the accent.
import { DECALS } from './decals.js';
import { letter } from './lettering.js';

const [BRIGHT, DARK, ACCENT] = ['#ff0000', '#00ff00', '#0000ff'];

function plate(ctx, colour, x, y, wide, tall, [a, b, d, e]) {
  ctx.fillStyle = colour;
  ctx.beginPath();
  [[a, 0], [wide - b, 0], [wide, b], [wide, tall - d], [wide - d, tall], [e, tall], [0, tall - e], [0, a]]
    .forEach(([px, py], i) => ctx[i ? 'lineTo' : 'moveTo'](x + px, y + py));
  ctx.fill();
}

// Draws one of the decals with its upper left corner at x, y, `scale` heights to its unit.
function decal(ctx, h, name, x, y, scale, inks) {
  const { w, h: tall, draw } = DECALS[name];
  ctx.save();
  ctx.translate(x * h, y * h);
  draw(ctx, w * scale * h, tall * scale * h, inks);
  ctx.restore();
}

// `wide` and `tall` are in heights. `from` is the corner of the picture a label is set in,
// -1 left or foot, 1 right or head, 0 the middle.
export const LABELS = [
  {
    from: [0, 0], wide: 0.3, tall: 0.3,
    draw(ctx, h) {
      const say = (text, y, size, face, colour) => {
        ctx.fillStyle = colour;
        letter(ctx, text, { x: 0.15 * h, y: y * h, size: size * h, face, align: 'centre', track: 0.12 });
      };
      say('PRESENT', 0.048, 0.0135, 'tight', BRIGHT);
      say('SEGMENT', 0.267, 0.0155, 'wide', BRIGHT);
      ctx.fillStyle = ACCENT;
      for (const x of [0.106, 0.186]) ctx.fillRect(x * h, 0.275 * h, 0.008 * h, 0.004 * h);
    },
  },
  {
    from: [-1, -1], wide: 0.47, tall: 0.082,
    draw(ctx, h) {
      // Past the edge, so that no rounding leaves a line of stripes showing there.
      plate(ctx, DARK, 0, 0, 0.47 * h, 0.1 * h, [0, 0.036 * h, 0, 0]);
      ctx.fillStyle = BRIGHT;
      letter(ctx, 'UNDONE MEMORIES WITHOUT', { x: 0.03 * h, y: 0.054 * h, size: 0.0285 * h, face: 'tight' });
      ctx.fillStyle = ACCENT;
      ctx.fillRect(0, 0, 0.012 * h, 0.1 * h);
    },
  },
  {
    from: [1, 1], wide: 0.32, tall: 0.112,
    draw(ctx, h) {
      plate(ctx, DARK, 0, 0, 0.34 * h, 0.112 * h, [0, 0, 0, 0.036 * h]);
      decal(ctx, h, 'highbass', 0.04, 0.019, 0.00138, [BRIGHT, ACCENT, BRIGHT]);
    },
  },
];
