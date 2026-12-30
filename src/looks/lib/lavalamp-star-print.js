// A tall poster of a night sky, painted on two canvases of the same size: its colours, and which of
// its inks are fluorescent. A word in wide slab capitals stands over a number, each with a black line
// round it and a pale one round that. Under them a raspberry in a ring lies on wet ground, seen aslant
// and broken up by the water.
import { seeded, wear } from './lavalamp-lettering.js';

// The sheet's height over its width. Everything below is in shares of its width, y down.
export const TALL = 1.5;

// Slab letters and figures in a box 100 high, y down: `wide` is how far on the next one starts.
const GLYPHS = {
  R: { wide: 103, path: 'M2 0H58C84 0 97 10 97 27C97 42 87 50 71 53C84 56 88 64 88 76C88 84 89 88 92 88C95 88 96 85 97 81L106 83C105 95 98 101 86 101C68 101 62 92 62 78C62 64 60 57 48 57H42V87H54V100H2V87H14V13H2ZM42 13V45H52C63 45 68 40 68 29C68 18 63 13 52 13Z' },
  A: { wide: 106, path: 'M35 0H69L97 87H107V100H60V87H69L65 74H36L32 87H43V100H0V87H10L37 0ZM51 25L40 61H61Z' },
  S: { wide: 88, path: 'M75 0V34H64C60 19 52 11 41 11C33 11 29 15 29 20C29 27 36 30 50 34C71 40 83 48 83 68C83 89 69 102 49 102C38 102 30 98 24 92L20 100H8V63H19C23 80 32 90 45 90C54 90 59 86 59 80C59 73 52 70 39 66C18 60 6 51 6 32C6 12 20 -2 39 -2C49 -2 57 2 62 8L66 0Z' },
  P: { wide: 98, path: 'M2 0H58C84 0 97 11 97 32C97 53 84 64 58 64H42V87H56V100H2V87H14V13H2ZM42 13V51H52C63 51 68 45 68 32C68 19 63 13 52 13Z' },
  1: { wide: 62, path: 'M42 -1V86H59V100H0V86H14V26C10 28 5 29 0 29V16C10 15 19 9 23 -1Z' },
  3: { wide: 91, path: 'M45 -2C69 -2 83 8 83 25C83 37 76 45 63 48C79 51 88 59 88 73C88 91 71 102 45 102C20 102 3 91 3 75C3 66 9 60 18 60C27 60 33 66 33 74C33 80 30 82 30 85C30 89 35 91 42 91C54 91 59 84 59 73C59 60 52 54 39 54H32V43H39C50 43 56 37 56 26C56 15 51 9 42 9C36 9 33 11 33 14C33 17 35 19 35 24C35 32 29 37 21 37C12 37 6 31 6 23C6 8 22 -2 45 -2Z' },
  7: { wide: 86, path: 'M5 -1H14C16 2 18 3 24 3H85V16C67 36 57 60 56 101H27C28 70 40 48 61 26H31C21 26 17 30 15 39H5Z' },
};
// The two lines: where each stands, how wide it is, how much taller than drawn, and its lines round
// the letters: how far out the black one goes, and the pale one round that.
const WORD = { text: 'RASP', top: 0.33, wide: 0.6, stretch: 1.04, lines: [0.011, 0.0185] };
const NUMBER = { text: '1337', top: 0.53, wide: 0.72, stretch: 1.02, lines: [0.013, 0.0205] };

const BLACK = '#07070b';
const CYAN = ['#4fd3e6', '#1fa9cf'];
const BLUE = ['#3f68dc', '#2a2fae', '#241c86'];
const WHITE = '#e9f6f4';
const PINK = '#f0a3cf';
const RASPBERRY = '#e3175f';
const PAPER = '#b9b29c';

// The stars: how many, the band they crowd into (its height on the left edge and on the right, and how
// thick it is), and the few large ones, each `[x, y, radius, colour]`.
const STARS = 760;
const BAND = [0.47, 0.13, 0.17];
const LARGE = [[0.91, 0.79, 0.0105, '#38c6d4'], [0.49, 0.135, 0.007, '#e8893c'], [0.09, 0.06, 0.006, '#49c9cf'], [0.93, 0.27, 0.006, '#3fb9c9'], [0.13, 0.63, 0.005, '#3fb9c9'], [0.3, 0.05, 0.005, '#49c9cf']];
// Glints on the lettering: where, how long and how strong.
const GLINTS = [[0.2, 0.325, 0.095, 1], [0.795, 0.325, 0.03, 0.8], [0.8, 0.475, 0.045, 0.7], [0.205, 0.478, 0.03, 0.6]];

// The raspberry, drawn flat in its ring and then laid on the ground: the ring's middle across the sheet,
// where its far edge and its near one come, how wide it is at the near side, and how much smaller things
// are at the far one.
const GROUND = { x: 0.5, far: 0.9, near: 1.335, wide: 1.02, shrinks: 0.62 };
// Drawn flat it is this many times the sheet's width. Its lines, and the light inside the ring.
const FLAT = 0.9;
const LINE = 0.052;
const INSIDE = 0.055;
// How far the water shifts it to and fro, how many streaks of its light lie loose on the water, how many
// strokes of dark break it up, and how many of those are bold ones.
const WAVERS = 0.006;
const LOOSE = 90;
const STROKES = 230;
const BOLD = 26;
// The rows of drupelets from the top, each `[how many, how far down]` in shares of the ring's radius, with
// a drupelet's radius.
const ROWS = [[3, -0.2], [4, 0.03], [4, 0.28], [3, 0.5], [2, 0.69]];
const DRUPELET = 0.165;
const LEAVES = [[-1.95, 0.5], [1.95, 0.5], [-1.05, 0.5], [1.05, 0.5], [Math.PI, 0.36]]; // each one's turn from upright and its length

// Calls `draw(path)` for each letter of a line, the canvas moved to where the letter stands.
function letters(context, { text, top, wide, stretch }, draw) {
  const long = [...text].reduce((sum, c) => sum + GLYPHS[c].wide, 0);
  const k = wide / long;
  let x = 0.5 - wide / 2;
  for (const c of text) {
    context.save();
    context.translate(x, top);
    context.scale(k, k * stretch);
    draw(new Path2D(GLYPHS[c].path), k);
    context.restore();
    x += GLYPHS[c].wide * k;
  }
}

// One line of lettering, filled with `ink` (light to dark, from its top down), in its two lines.
function lettering(context, line, ink, pale) {
  const { lines: [near, far] } = line;
  context.lineJoin = 'round';
  for (const [colour, out] of [[pale, far], [BLACK, near]]) {
    context.strokeStyle = colour;
    letters(context, line, (path, k) => { context.lineWidth = (out * 2) / k; context.stroke(path); });
  }
  const fill = context.createLinearGradient(0, 0, 0, 100);
  ink.forEach((colour, i) => fill.addColorStop(i / (ink.length - 1), colour));
  context.fillStyle = fill;
  letters(context, line, (path) => context.fill(path, 'evenodd'));
}

// A soft round light.
function haze(context, x, y, r, colour, strength, squash = 1) {
  context.save();
  context.translate(x, y);
  context.scale(1, squash);
  const light = context.createRadialGradient(0, 0, 0, 0, 0, r);
  light.addColorStop(0, colour);
  light.addColorStop(1, `${colour}00`);
  context.globalAlpha = strength;
  context.fillStyle = light;
  context.fillRect(-r, -r, r * 2, r * 2);
  context.restore();
}

function sky(context) {
  const random = seeded(2112);
  const bell = () => (random() + random() + random()) / 1.5 - 1;
  const star = (x, y, r, colour, strength) => {
    haze(context, x, y, r * 3.2, colour, strength * 0.35);
    context.globalAlpha = strength;
    context.fillStyle = colour;
    context.beginPath();
    context.arc(x, y, r, 0, 7);
    context.fill();
  };
  for (let i = 0; i < STARS; i++) {
    const x = random();
    const banded = random() < 0.78;
    const y = banded ? BAND[0] + (BAND[1] - BAND[0]) * x + bell() * BAND[2] * (1.35 - x * 0.5) : random() * 0.86;
    if (y < 0 || y > 0.9) continue;
    star(x, y, 0.0016 + 0.0046 * random() ** 3, ['#3fb8bd', '#57ccc6', '#2f97ab', '#8fdcd2'][Math.floor(random() * 4)], 0.35 + 0.6 * random());
  }
  for (const [x, y, r, colour] of LARGE) star(x, y, r, colour, 0.95);
  // Blue light and embers on the water beyond the ring, in short wavering lines.
  context.lineCap = 'round';
  for (let i = 0; i < 150; i++) {
    const [x, y, long] = [0.5 + bell() * 0.36, 0.865 + bell() * 0.075, 0.008 + 0.05 * random() ** 2];
    const red = random() < 0.3;
    if (i % 3 === 0) haze(context, x, y, 0.02 + 0.05 * random(), red ? '#7d1524' : '#16268a', 0.12 + 0.2 * random(), 0.2);
    context.globalAlpha = 0.15 + 0.5 * random();
    context.strokeStyle = red ? '#d2433a' : '#2f4fd0';
    context.lineWidth = 0.0008 + 0.0014 * random();
    context.beginPath();
    context.moveTo(x - long, y);
    context.bezierCurveTo(x - long * 0.3, y - 0.004 * random(), x + long * 0.3, y + 0.005 * random(), x + long, y + 0.002 * (random() - 0.5));
    context.stroke();
  }
  context.globalAlpha = 1;
}

function glints(context) {
  for (const [x, y, long, strength] of GLINTS) {
    haze(context, x, y, long * 0.34, '#dffcff', strength * 0.9);
    context.fillStyle = '#f2ffff';
    context.globalAlpha = strength;
    // Eight points, the slanting ones longest one way.
    [1, 0.42, 0.75, 0.42, 1, 0.42, 0.75, 0.42].forEach((far, i) => {
      const turn = (i * Math.PI) / 4 + 0.95;
      const thick = long * 0.024;
      context.beginPath();
      context.moveTo(x + Math.cos(turn) * long * far, y + Math.sin(turn) * long * far);
      context.lineTo(x - Math.sin(turn) * thick, y + Math.cos(turn) * thick);
      context.lineTo(x + Math.sin(turn) * thick, y - Math.cos(turn) * thick);
      context.fill();
    });
  }
  context.globalAlpha = 1;
}

const canvasOf = (width, height) => Object.assign(document.createElement('canvas'), { width: Math.round(width), height: Math.round(height) });

// The raspberry in its ring from straight above, on a canvas of its own, clear but for its lines and a
// faint light inside the ring.
function raspberry(across) {
  const canvas = canvasOf(across, across);
  const context = canvas.getContext('2d');
  const r = 0.92;
  context.scale(across / 2, across / 2);
  context.translate(1, 1);
  context.strokeStyle = context.fillStyle = '#fff';
  context.lineJoin = context.lineCap = 'round';
  context.beginPath();
  context.arc(0, 0, r, 0, 7);
  context.globalAlpha = INSIDE;
  context.fill();
  context.globalAlpha = 1;
  context.lineWidth = LINE * 1.9;
  context.stroke();
  context.lineWidth = LINE;
  // Each drupelet and leaf clears what is behind it.
  const line = () => {
    context.globalCompositeOperation = 'destination-out';
    context.fill();
    context.globalCompositeOperation = 'source-over';
    context.stroke();
  };
  // From the foot up, so that each row lies over the one under it.
  for (const [many, down] of [...ROWS].reverse()) {
    for (let i = 0; i < many; i++) {
      const aside = (i - (many - 1) / 2) * DRUPELET * 1.72;
      context.beginPath();
      context.arc(aside * r, (down - Math.abs(aside) * 0.07) * r, DRUPELET * r, 0, 7);
      line();
    }
  }
  const crown = -0.36 * r;
  context.beginPath();
  context.moveTo(0, crown);
  context.quadraticCurveTo(0, crown - 0.2 * r, 0.1 * r, crown - 0.4 * r);
  context.stroke();
  for (const [turn, long] of LEAVES) {
    context.save();
    context.translate(0, crown);
    context.rotate(turn);
    context.beginPath();
    context.moveTo(0, 0);
    context.quadraticCurveTo(-0.24 * r, -long * 0.45 * r, 0, -long * r);
    context.quadraticCurveTo(0.24 * r, -long * 0.45 * r, 0, 0);
    line();
    context.restore();
  }
  return canvas;
}

// The raspberry as it lies on the ground, on a clear canvas the size of the sheet, `size` pixels wide.
function onGround(size) {
  const random = seeded(77);
  const between = (a, b) => a + (b - a) * random();
  const { x, far, near, wide, shrinks } = GROUND;
  const flat = raspberry(size * FLAT);
  const [laid, brushed] = [0, 1].map(() => canvasOf(size, size * TALL));
  const context = laid.getContext('2d');
  // Laid a row of pixels at a time: things grow evenly down the sheet as they come nearer, and how far
  // off a row is goes by one over that.
  const [top, foot] = [Math.round(far * size), Math.round(near * size)];
  for (let y = top; y < foot; y++) {
    const t = (y + 0.5 - top) / (foot - top);
    const large = shrinks + (1 - shrinks) * t;
    const ripple = Math.sin(t * 61 + Math.sin(t * 17) * 2) * 0.6 + Math.sin(t * 143 + 1) * 0.4;
    const down = 1 - (1 / large - 1) / (1 / shrinks - 1) + ripple * 0.004;
    const tall = 1 / (large * large * (1 / shrinks - 1)) * ((1 - shrinks) / (foot - top)) * flat.height;
    const across = wide * large * size;
    context.drawImage(flat, 0, Math.min(Math.max(down * flat.height - tall / 2, 0), flat.height - tall), flat.width, tall, x * size - across / 2 + ripple * WAVERS * large * size, y, across, 1);
  }

  // Dragged sideways, as if by a wide dry brush.
  const smear = brushed.getContext('2d');
  smear.drawImage(laid, 0, 0);
  for (const [aside, share] of [[0.005, 0.25], [-0.006, 0.25], [0.012, 0.1], [-0.013, 0.1]]) {
    smear.globalAlpha = share;
    smear.drawImage(laid, aside * size, 0);
  }

  // Strokes of dark water over it, each a bundle of bristles that lift off here and there; the bold ones
  // cut right through the lines. They lie level, bowed a little round the ring's middle.
  smear.scale(size, size);
  smear.lineCap = 'round';
  // Loose streaks of its light, close about the ring.
  smear.strokeStyle = '#fff';
  for (let i = 0; i < LOOSE; i++) {
    const [turn, out, long] = [between(0, 7), between(0.93, 1.12), between(0.01, 0.055)];
    const t = 0.5 + 0.5 * Math.sin(turn) * out;
    const [px, y] = [x + Math.cos(turn) * out * 0.45 * wide * (shrinks + (1 - shrinks) * t), far + (near - far) * t];
    smear.globalAlpha = between(0.15, 0.65);
    smear.lineWidth = between(0.001, 0.0034);
    smear.beginPath();
    smear.moveTo(px - long, y);
    smear.quadraticCurveTo(px, y + between(-0.005, 0.005), px + long, y);
    smear.stroke();
  }
  smear.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < STROKES; i++) {
    const bold = i < BOLD;
    const t = bold ? (i + random()) / BOLD : random();
    const y = far - 0.01 + (near - far + 0.02) * t;
    const large = shrinks + (1 - shrinks) * t;
    const long = (bold ? between(0.12, 0.4) : between(0.04, 0.2)) * large;
    const from = x + (random() - 0.5) * wide * large - long / 2;
    const bow = (t - 0.45) * 0.05 * long * 4 + between(-0.004, 0.004);
    const deep = (bold ? between(0.013, 0.034) : between(0.002, 0.008)) * large;
    const bristles = bold ? 13 : 4;
    for (let b = 0; b < bristles; b++) {
      // The outer bristles are the shorter, so that a stroke comes to a point at each end.
      const out = Math.abs(b / (bristles - 1) - 0.5);
      const [start, end] = [between(0, 0.16) + out * 0.5, 1 - between(0, 0.16) - out * 0.5];
      const down = y + (b / (bristles - 1) - 0.5) * deep;
      smear.globalAlpha = bold ? between(0.75, 1) : between(0.25, 0.8);
      smear.lineWidth = (deep / bristles) * between(0.7, 1.7);
      smear.beginPath();
      smear.moveTo(from + start * long, down);
      smear.quadraticCurveTo(from + long / 2, down + bow, from + end * long, down + between(-0.001, 0.001));
      smear.stroke();
    }
  }
  return brushed;
}

// Paints what is on the clear canvas `shape` over `context`, all in `ink`.
function inked(context, shape, ink, strength = 1) {
  const tint = canvasOf(shape.width, shape.height);
  const paint = tint.getContext('2d');
  paint.drawImage(shape, 0, 0);
  paint.globalCompositeOperation = 'source-in';
  paint.fillStyle = ink;
  paint.fillRect(0, 0, tint.width, tint.height);
  context.save();
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.globalAlpha = strength;
  context.drawImage(tint, 0, 0);
  context.restore();
}

const CREASES = [[0, 0.502, 1, 0.497, 0.2], [0.503, 0, 0.497, 1, 0.13], [0, 0.07, 0.12, 0, 0.2], [0.86, 1, 1, 0.9, 0.22], [0.7, 0.2, 1, 0.235, 0.07]];

// Paints the poster `size` pixels wide on `colours`, and on `lit` which of it is fluorescent: red the
// word, green the raspberry, blue bare paper.
export function drawStarPoster(colours, lit, size) {
  colours.save();
  colours.scale(size, size);
  colours.fillStyle = BLACK;
  colours.fillRect(0, 0, 1, TALL);
  sky(colours);
  haze(colours, GROUND.x, (GROUND.far + GROUND.near) / 2, 0.52, RASPBERRY, 0.26, 0.58);
  haze(colours, 0.5, 0.5, 0.5, '#2a56b8', 0.16, 0.5);
  lettering(colours, WORD, CYAN, WHITE);
  lettering(colours, NUMBER, BLUE, PINK);
  glints(colours);
  const ground = onGround(size);
  inked(colours, ground, RASPBERRY);
  // Old ink has gone a little milky.
  colours.globalAlpha = 0.045;
  colours.fillStyle = '#9fb0c8';
  colours.fillRect(0, 0, 1, TALL);
  colours.restore();

  lit.save();
  lit.scale(size, size);
  lit.fillStyle = '#000';
  lit.fillRect(0, 0, 1, TALL);
  lit.fillStyle = '#f00';
  letters(lit, WORD, (path) => lit.fill(path, 'evenodd'));
  inked(lit, ground, '#0f0');
  lit.restore();

  const worn = { seed: 1337, creases: CREASES };
  wear(colours, size, size * TALL, BLACK, PAPER, worn);
  wear(lit, size, size * TALL, '#000', '#00f', worn);
}
