// What is printed on the pages of `manual`: where everything goes for a picture of any shape,
// and the lettering, rules, warnings and pictograms. Heights of the page throughout, the
// origin in its middle and y up; the drawing itself is on a canvas, y down.
import { DECALS } from './decals.js';
import { letter, measure } from './lettering.js';

const MARGIN = 0.045;
const HEAD = 0.072;
const GAP = 0.014;
// Narrower than this and the steps gone by lie in a row instead of down the side.
const NARROW = 1.15;

// The pages: the step's number, its title and what is said under it, which corners the number
// and the warning are in, where the machine stands in its field and how large, and how much
// smaller it is in the steps' boxes. `arrows` say which way the parts go and how many of them
// there are: { at, to, count, label }, `at` the tail and `to` the way it points, from the
// middle of the machine's field and as large as the machine is, and `label` where the count is.
export const PAGES = [
  {
    step: 12, sheet: 31, title: 'LIFT ALL COVERS', under: 'FOR FURTHER ATTACHMENT', number: 'top', warning: 'foot', at: [0.03, -0.043], size: 0.77, small: 1,
    arrows: [{ at: [-0.3, 0.2], to: [0, 1], count: 22, label: [0.034, 0.03] }, { at: [0.42, -0.06], to: [0.866, -0.5], count: 2, label: [-0.02, -0.088] }],
    caution: ['DO NOT FORCE A COVER BACK ON', 'UNTIL SEPARATION HAS BEEN', 'MAINTAINED. FAILURE WILL LEAD TO', 'FASTER DISSOLVEMENT'],
  },
  {
    step: 13, sheet: 32, title: 'KEEP TO ONE AXIS', under: 'PUSH FROM THE SOUTH END', number: 'foot', warning: 'top', at: [0, -0.025], size: 0.74, small: 0.86,
    arrows: [{ at: [-0.21, -0.235], to: [0.866, -0.5], count: 24, label: [-0.03, -0.088] }],
    caution: ['THE CONE MOVES. THIS IS NOT A', 'FAULT. SPARE WASHERS INDICATE', 'LACK OF CREATIVITY'],
  },
  {
    step: 14, sheet: 33, title: 'PRESS EVERYTHING', under: 'THEN HOLD UNTIL SET', number: 'foot', warning: 'top', at: [0.02, -0.034], size: 0.77, small: 1,
    arrows: [{ at: [0.12, 0.33], to: [0, -1], count: 126, label: [0.034, -0.05] }],
    caution: ['KEYS RISE WITHOUT WARNING.', 'KEEP FINGERS, SLEEVES AND', 'V-FINS CLEAR OF BOARD'],
  },
];

// Every box as [x, y, w, h] from its lower left corner.
export function layOut(aspect) {
  const [left, right] = [-aspect / 2 + MARGIN, aspect / 2 - MARGIN];
  const [top, foot] = [0.5 - MARGIN, -0.5 + MARGIN];
  const wide = aspect >= NARROW;
  const list = [left, foot + 0.02, right - left, wide ? 0.088 : 0.036];
  const over = list[1] + list[3] + 0.022;
  const under = top - HEAD;
  let steps;
  let main;
  if (wide) {
    const w = Math.min(0.32, aspect * 0.2);
    const h = (under - over - GAP * 2) / 3;
    steps = [0, 1, 2].map((i) => [right - w, under - h - i * (h + GAP), w, h]);
    main = [left, over, right - left - w - 0.02, under - over];
  } else {
    const w = (right - left - GAP * 2) / 3;
    const h = Math.min(w * 0.8, 0.15);
    steps = [0, 1, 2].map((i) => [left + i * (w + GAP), over, w, h]);
    main = [left, over + h + 0.02, right - left, under - over - h - 0.02];
  }
  return { left, right, top, foot, list, steps, main, wide, scale: Math.min(main[2] / 1.13, main[3] / 0.68) };
}

const [INK, SPOT] = ['#f00', '#0f0'];

// An arrow cut out of thick card, along x from its tail: half its outline, its length being 1,
// and how far its side shows below it.
const ARROW = [[0, 0.13], [0.52, 0.13], [0.52, 0.34], [1, 0]];
const THICK = 0.09;
const LONG = 0.09;

// Pictograms, each in a square of 1 from its top left.
const PICTURES = {
  nippers(ctx) {
    ctx.lineWidth = 0.075;
    ctx.beginPath();
    ctx.moveTo(0.22, 0.88);
    ctx.quadraticCurveTo(0.2, 0.6, 0.5, 0.45);
    ctx.lineTo(0.66, 0.16);
    ctx.moveTo(0.78, 0.88);
    ctx.quadraticCurveTo(0.8, 0.6, 0.5, 0.45);
    ctx.lineTo(0.34, 0.16);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0.3, 0.12);
    ctx.lineTo(0.485, 0.14);
    ctx.lineTo(0.485, 0.44);
    ctx.lineTo(0.38, 0.36);
    ctx.moveTo(0.7, 0.12);
    ctx.lineTo(0.515, 0.14);
    ctx.lineTo(0.515, 0.44);
    ctx.lineTo(0.62, 0.36);
    ctx.fill();
  },
  driver(ctx) {
    ctx.translate(0.5, 0.5);
    ctx.rotate(Math.PI / 4);
    ctx.fillRect(-0.09, -0.52, 0.18, 0.44);
    ctx.fillRect(-0.035, -0.08, 0.07, 0.42);
    ctx.beginPath();
    ctx.moveTo(-0.035, 0.32);
    ctx.lineTo(0.035, 0.32);
    ctx.lineTo(0.07, 0.42);
    ctx.lineTo(0.03, 0.52);
    ctx.lineTo(-0.03, 0.52);
    ctx.lineTo(-0.07, 0.42);
    ctx.fill();
  },
  headphones(ctx) {
    ctx.lineWidth = 0.075;
    ctx.beginPath();
    ctx.arc(0.5, 0.52, 0.31, Math.PI, 0);
    ctx.stroke();
    ctx.fillRect(0.13, 0.5, 0.17, 0.32);
    ctx.fillRect(0.7, 0.5, 0.17, 0.32);
  },
  glue(ctx) {
    ctx.beginPath();
    ctx.moveTo(0.46, 0.12);
    ctx.lineTo(0.54, 0.12);
    ctx.lineTo(0.57, 0.3);
    ctx.lineTo(0.7, 0.38);
    ctx.lineTo(0.7, 0.84);
    ctx.lineTo(0.3, 0.84);
    ctx.lineTo(0.3, 0.38);
    ctx.lineTo(0.43, 0.3);
    ctx.fill();
    ctx.strokeStyle = SPOT;
    ctx.lineWidth = 0.085;
    ctx.beginPath();
    ctx.moveTo(0.12, 0.1);
    ctx.lineTo(0.88, 0.9);
    ctx.stroke();
  },
};

// One page's print, on a canvas `w` by `h`: red is black ink and green the spot colour.
export function print(ctx, w, h, { step, sheet, title, under, number, warning, caution, arrows }, bands) {
  const at = layOut(w / h);
  const X = (x) => w / 2 + x * h;
  const Y = (y) => h / 2 - y * h;
  const type = (text, x, y, size, options = {}, colour = INK) => {
    ctx.fillStyle = colour;
    return letter(ctx, text, { x: X(x), y: Y(y), size: size * h, face: 'tight', ...options }) / h;
  };
  const fill = (x, y, a, b, colour = INK) => {
    ctx.fillStyle = colour;
    ctx.fillRect(X(x), Y(y) - b * h, a * h, b * h);
  };
  const frame = (x, y, a, b, line, colour = INK) => {
    ctx.strokeStyle = colour;
    ctx.lineWidth = line * h;
    ctx.strokeRect(X(x), Y(y) - b * h, a * h, b * h);
  };
  const { left, right, top, list, main, wide } = at;
  const shrink = wide ? 1 : 0.62;

  // The head.
  const name = 'LOUD MACHINE';
  const big = 0.034 * shrink;
  type(name, left, top - 0.036, big, { face: 'wide' });
  const past = left + measure(name, { size: big, face: 'wide' }) + 0.022;
  if (wide) {
    type('ASSEMBLY OF THE MAIN BODY', past, top - 0.0135, 0.0125, { track: 0.1 });
    type('READ THIS BEFORE ADJUSTING. NO GLUE NEEDED', past, top - 0.036, 0.009, { face: 'tiny' });
  }
  type(String(sheet), right, top - 0.036, big, { face: 'block', align: 'right' });
  fill(left, top - 0.052, right - left, 0.0032);

  // The step's number, with its title and the tools it needs.
  const tall = 0.13 * shrink;
  const high = number === 'top' ? main[1] + main[3] - tall : main[1] + 0.105 * shrink;
  type(String(step), left, high, tall, { face: 'block' });
  type(title, left, high - 0.032 * shrink, 0.0195 * shrink, { track: 0.04 });
  type(under, left, high - 0.053 * shrink, 0.0112 * shrink, { track: 0.06 });
  const side = 0.042 * shrink;
  Object.values(PICTURES).forEach((draw, i) => {
    const [x, y] = [left + i * (side + 0.007), high - 0.107 * shrink];
    frame(x, y, side, side, 0.0013);
    ctx.save();
    ctx.translate(X(x), Y(y) - side * h);
    ctx.scale(side * h, side * h);
    ctx.translate(0.1, 0.1);
    ctx.scale(0.8, 0.8);
    ctx.fillStyle = INK;
    ctx.strokeStyle = INK;
    draw(ctx);
    ctx.restore();
  });

  // Which way the parts go, and how many.
  const middle = [main[0] + main[2] / 2, main[1] + main[3] / 2];
  for (const { at: [ax, ay], to, count, label } of arrows) {
    const [tx, ty] = [middle[0] + ax * at.scale, middle[1] + ay * at.scale];
    const long = LONG * at.scale * h;
    const outline = [...ARROW, ...ARROW.slice(0, -1).reverse().map(([a, b]) => [a, -b])]
      .map(([a, b]) => [X(tx) + (a * to[0] - b * to[1]) * long, Y(ty) - (a * to[1] + b * to[0]) * long]);
    const trace = (drop) => {
      ctx.beginPath();
      outline.forEach(([px, py]) => ctx.lineTo(px, py + drop));
      ctx.closePath();
    };
    ctx.fillStyle = INK;
    ctx.strokeStyle = INK;
    ctx.lineJoin = 'round';
    ctx.lineWidth = 0.0024 * h;
    for (let drop = Math.round(THICK * long); drop > 0; drop--) {
      trace(drop);
      ctx.fill();
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'destination-out';
    trace(0);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    trace(0);
    ctx.stroke();
    type(`X${count}`, tx + label[0] * at.scale, ty + label[1] * at.scale, 0.024 * at.scale, { track: 0.04 });
  }

  // The warning, in its box.
  {
    const s = wide ? 1 : 0.8;
    const [a, b, bar] = [0.3 * s, (0.062 + 0.02 * caution.length) * s, 0.03 * s];
    const x = main[0] + main[2] - a;
    const y = warning === 'top' ? main[1] + main[3] - b : main[1];
    fill(x, y + b - bar, a, bar, SPOT);
    frame(x, y, a, b, 0.0016);
    ctx.globalCompositeOperation = 'destination-out';
    type('CAUTION', x + 0.011 * s, y + b - 0.0225 * s, 0.015 * s, { track: 0.3 });
    ctx.globalCompositeOperation = 'source-over';
    const mark = DECALS.loudtri;
    ctx.save();
    ctx.translate(X(x + 0.011 * s), Y(y + (b - bar) / 2) - 0.031 * s * h);
    mark.draw(ctx, 0.066 * s * h, ((0.066 * s * mark.h) / mark.w) * h, [INK, SPOT, INK]);
    ctx.restore();
    caution.forEach((text, i) => type(text, x + 0.089 * s, y + b - (0.055 + i * 0.0185) * s, 0.0088 * s, { face: 'tiny' }));
  }

  // The steps before, each in a box: the drawings in them are the machine itself.
  at.steps.forEach(([x, y, a, b], i) => {
    frame(x, y, a, b, 0.0014);
    const size = 0.026 * shrink;
    const digits = String(step - 1 - i);
    type(digits, x + 0.01, y + b - size - 0.01, size, { face: 'block' });
  });
  const [sx, sy, sa] = at.steps[0];
  if (wide) type('PRESENTLY', sx + sa - 0.01, sy + at.steps[0][3] - 0.018, 0.0085, { align: 'right', track: 0.16 });

  // The list of parts along the foot.
  const cell = list[2] / bands;
  for (let i = 0; i < bands; i++) {
    type(String(i + 1), list[0] + (i + 0.5) * cell, list[1] - 0.013, 0.0085 * (wide ? 1 : 0.8), { align: 'centre' });
  }
  return at;
}

// Printed on the back of every page.
export function printBack(ctx, w, h) {
  ctx.fillStyle = INK;
  letter(ctx, 'THIS SIDE', { x: w / 2, y: h * 0.45, size: h * 0.3, face: 'wide', align: 'centre' });
  letter(ctx, 'INTENTIONALLY LEFT EMPTY', { x: w / 2, y: h * 0.8, size: h * 0.14, face: 'tight', align: 'centre', track: 0.12 });
}
