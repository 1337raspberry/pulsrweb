// What is painted on the body of the livery, as two strips that go by for ever: broad panels
// with their intakes, and the small marks on them. Each is drawn on a canvas `h` pixels to a
// height, y down from the picture's head, in three inks: red is the lettering's colour and
// green the palette's second stop; blue is a tint of the ground in the panels, and in the
// marks the bare ground, for what is knocked out of a plate.
import { DECALS } from './decals.js';
import { letter } from './lettering.js';

const [RED, GREEN, BLUE] = ['#ff0000', '#00ff00', '#0000ff'];

// How long each strip is before it comes round again, in heights, how many canvas pixels to a
// height, and how many heights go by in a second of the sound's own clock.
export const PANELS = { long: 5, fine: 700, pace: 0.34 };
export const MARKS = { long: 4, fine: 1200, pace: 0.8 };

// The tools both are painted with; every measure is in heights.
function brushes(ctx, h) {
  return {
    // A plate with its corners cut: upper left, upper right, lower right, lower left.
    plate(colour, x, y, wide, tall, [a, b, d, e] = [0, 0, 0, 0]) {
      ctx.fillStyle = colour;
      ctx.beginPath();
      [[a, 0], [wide - b, 0], [wide, b], [wide, tall - d], [wide - d, tall], [e, tall], [0, tall - e], [0, a]]
        .forEach(([px, py], i) => ctx[i ? 'lineTo' : 'moveTo']((x + px) * h, (y + py) * h));
      ctx.fill();
    },
    say(text, x, y, size, face, colour) {
      ctx.fillStyle = colour;
      letter(ctx, text, { x: x * h, y: y * h, size: size * h, face });
    },
    decal(name, x, y, scale) {
      const { w, h: tall, draw } = DECALS[name];
      ctx.save();
      ctx.translate(x * h, y * h);
      draw(ctx, w * scale * h, tall * scale * h, [RED, GREEN, RED]);
      ctx.restore();
    },
  };
}

export function paintPanels(ctx, h) {
  const { plate } = brushes(ctx, h);
  plate(BLUE, 0.1, 0, 1.3, 0.62, [0, 0.2, 0, 0.12]);
  plate(BLUE, 1.75, 0.3, 0.8, 0.7, [0.16, 0, 0, 0]);
  plate(GREEN, 2.72, 0, 0.36, 1);
  plate(GREEN, 3.13, 0, 0.07, 1);
  plate(BLUE, 3.5, 0.12, 1.15, 0.5, [0, 0.14, 0.14, 0]);
  // Two hatched intakes, one closing and one opening.
  for (let i = 0; i < 9; i++) plate(BLUE, 1.72 + i * 0.062, 0.06, 0.044 - i * 0.004, 0.2);
  for (let i = 0; i < 16; i++) plate(GREEN, 3.55 + i * 0.062, 0.72, 0.006 + i * 0.0024, 0.16);
}

export function paintMarks(ctx, h) {
  const { plate, say, decal } = brushes(ctx, h);
  // Along the head.
  plate(GREEN, 0.05, 0.008, 0.66, 0.046, [0, 0.022, 0, 0.022]);
  say('PULSR', 0.08, 0.044, 0.026, 'wide', BLUE);
  say('BUILT FOR HYPER RACING', 0.36, 0.041, 0.019, 'tight', BLUE);
  decal('barcode', 0.82, 0.008, 0.0012);
  decal('cautionbar', 1.05, 0.02, 0.0019);
  decal('address', 1.68, 0.012, 0.0014);
  plate(RED, 1.98, 0.008, 0.5, 0.046, [0.022, 0, 0.022, 0]);
  say('NO USER SERVICEABLE PARTS', 2.02, 0.041, 0.019, 'tight', BLUE);
  decal('chevronfade', 2.62, 0.016, 0.0015);
  decal('nameplate', 2.98, 0.008, 0.0015);
  decal('steps', 3.34, 0.018, 0.0015);
  // Out on the panels.
  decal('highbass', 0.3, 0.13, 0.0014);
  decal('arrowlabel', 0.9, 0.3, 0.0013);
  decal('notice', 1.32, 0.12, 0.0015);
  decal('nostep', 1.95, 0.34, 0.0015);
  decal('crosshatch', 2.3, 0.1, 0.0016);
  decal('hotvent', 2.66, 0.3, 0.0015);
  decal('register', 3.1, 0.16, 0.0013);
  decal('jackpoint', 3.42, 0.28, 0.0014);
  decal('intake', 3.62, 0.12, 0.0013);
  decal('caution', 0.6, 0.45, 0.0013);
  decal('fuse', 1.6, 0.5, 0.0013);
  decal('pressure', 2.86, 0.52, 0.0012);
  // Along the foot.
  for (let i = 0; i < 27; i++) plate(RED, i * 0.05, 0.966, 0.03, 0.026);
  plate(RED, 1.5, 0.963, 0.86, 0.034, [0.017, 0, 0.017, 0]);
  say('NO STEP', 1.54, 0.987, 0.0175, 'tight', BLUE);
  say('REMOVE PLATE BEFORE SERVICE', 1.76, 0.987, 0.0175, 'tight', BLUE);
  decal('hazard', 2.5, 0.968, 0.0017);
  decal('ruler', 3.05, 0.966, 0.0016);
  decal('trio', 3.5, 0.974, 0.0016);
  say('LOAD LIMIT 118 DB', 3.62, 0.987, 0.0175, 'tight', RED);
}
