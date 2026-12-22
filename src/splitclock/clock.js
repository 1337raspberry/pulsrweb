// The splitclock's clock: the time as hh:mm:ss in leaning seven-segment digits on a
// plain black box. It is plain arithmetic giving the shapes as polygons, so that it can be
// tested and drawn anywhere; drawClock() fills them into a 2D canvas.
//
// Lengths are in digit heights (the height of a lit digit from its top edge to its bottom
// edge), x to the right and y down, with the origin at the box's top left.
//
// A digit is seven bars (segments) with pointed, hexagonal ends: where two meet at a joint
// their points sit side by side, split by a thin diagonal seam. Where a bar's end
// meets nothing it still ends in a point, and an upright bar that ends at the top or bottom
// of the digit reaches the outline with that point. A few corners are drawn square instead, the seam then running from the
// outer corner to the inner one (the 7's, for one). The 1 is the two right-hand bars and a
// short flag at the top, set near the middle of a cell as wide as any other digit's, so that
// the box is the same size whatever the time.
//
// Everything is drawn upright first, then sheared to the right by LEAN.

// The digits' colour (sRGB), and their height as a share of the screen's height.
export const CLOCK_COLOUR = '#b9b045';
export const CLOCK_HEIGHT = 0.1163;

// Across a digit's cell, from the outer edge of its left bars to that of its right bars, in
// digit heights.
const DIGIT_WIDTH = 0.577;
// Thickness of a bar, in digit heights.
const STROKE = 0.118;
// Width of the seam between two bars meeting at a joint, across the seam, in digit heights.
const SEAM = 0.016;
// How far the digits lean: across per unit up.
const LEAN = 0.192;
// Height of the middle bar's centre line below the digit's top, in digit heights.
const MIDDLE = 0.499;
// Black between the cells of two digits side by side, in digit heights.
const DIGIT_GAP = 0.217;
// Black between the cells of the digits either side of a colon, in digit heights.
const COLON_SPACE = 0.636;
// How far the colon's dots sit right of the middle of that space, in digit heights.
const COLON_SHIFT = -0.006;
// Side of a colon's dot (a square, leaning with the digits), in digit heights.
const DOT = 0.114;
// Heights of the centres of the colon's upper and lower dots below the digits' top, in digit
// heights: the upper level with the middle bar, the lower resting on the digits' foot.
const DOT_UPPER = 0.5;
const DOT_LOWER = 0.943;
// How far a 1's bars sit left of where a full digit's right-hand bars are, in digit heights.
const ONE_SHIFT = 0.235;
// Length of a 1's flag, from its point to the centre line of the 1's bars, in digit heights.
const FLAG = 0.213;
// Black round the digits, in digit heights: left of the first cell at its foot, right of the
// last cell at its top, above the digits' top and below their foot.
const PAD_LEFT = 0.117;
const PAD_RIGHT = 0.124;
const PAD_TOP = 0.165;
const PAD_BOTTOM = 0.136;

// The bars each digit lights: a top, b upper right, c lower right, d bottom, e lower left,
// f upper left, g middle; and the corners each draws square (top left, top right, bottom left,
// bottom right) instead of meeting in points.
const DIGITS = {
  0: { lit: 'abcdef', square: '' },
  1: { lit: 'bc', square: 'tr' },
  2: { lit: 'abged', square: 'bl' },
  3: { lit: 'abgcd', square: '' },
  4: { lit: 'fgbc', square: '' },
  5: { lit: 'afgcd', square: 'tl' },
  6: { lit: 'afgedc', square: '' },
  7: { lit: 'abc', square: 'tr' },
  8: { lit: 'abcdefg', square: '' },
  9: { lit: 'abcdfg', square: '' },
};

// The time on `date` as the clock shows it: hours on the 12-hour clock with a leading zero
// (midnight and noon are 12), minutes and seconds, and no am or pm.
export function clockText(date) {
  const hours = date.getHours() % 12 || 12;
  const two = (n) => String(n).padStart(2, '0');
  return `${two(hours)}:${two(date.getMinutes())}:${two(date.getSeconds())}`;
}

// The segments `digit` lights, as letters a to g, and for a 1 its flag as 'flag'.
export function litSegments(digit) {
  const glyph = DIGITS[digit];
  if (!glyph) return [];
  const names = [...glyph.lit];
  if (digit === '1' || digit === 1) names.push('flag');
  return names;
}

// The polygons of one digit, upright, in a cell whose top left is (0, 0).
function digitShapes(digit) {
  const glyph = DIGITS[digit];
  const lit = new Set(glyph.lit);
  const square = new Set(glyph.square.match(/../g) ?? []);
  const half = STROKE / 2;
  // How far a bar's end draws back from the joint along the bar, so that the seam between
  // two bars meeting at 45 degrees is SEAM across.
  const back = SEAM / Math.SQRT2;
  const shift = digit === '1' ? -ONE_SHIFT : 0;
  const left = half + shift;
  const right = DIGIT_WIDTH - half + shift;
  const top = half;
  const bottom = 1 - half;
  const polygons = [];

  // An across bar on the line y between joints at x0 and x1. Each end is a point at its joint,
  // drawn back from it by the seam, or with `squareStart` or `squareEnd` cut by the diagonal
  // of a square corner, which runs from the digit's outline (`outer`) to the bar's inner edge.
  const across = (y, x0, x1, squareStart, squareEnd) => {
    const outer = y < 0.5 ? 0 : 1;
    const inner = y < 0.5 ? STROKE : 1 - STROKE;
    const points = [];
    if (squareStart) points.push([x0 - half + back, outer], [x0 + half + back, inner]);
    else points.push([x0 + back, y], [x0 + back + half, y - half], [x0 + back + half, y + half]);
    if (squareEnd) points.push([x1 + half - back, outer], [x1 - half - back, inner]);
    else points.push([x1 - back, y], [x1 - back - half, y - half], [x1 - back - half, y + half]);
    polygons.push(hull(points));
  };

  // An upright bar on the line x between y0 and y1 (y0 above). Each end is a point at its
  // joint, drawn back from it by the seam; `meet` puts the point on the joint itself, `free`
  // stretches it out to the digit's outline, and `square` cuts the end by the diagonal of a
  // square corner, from the bar's outer edge at the outline to its inner edge.
  const upright = (x, y0, y1, startKind, endKind) => {
    const outer = x < DIGIT_WIDTH / 2 + shift ? x - half : x + half;
    const inner = x < DIGIT_WIDTH / 2 + shift ? x + half : x - half;
    const points = [];
    if (startKind === 'square') points.push([outer, back], [inner, STROKE + back]);
    else {
      const tip = startKind === 'free' ? 0 : startKind === 'meet' ? y0 : y0 + back;
      points.push([x, tip], [x - half, tip + half], [x + half, tip + half]);
    }
    if (endKind === 'square') points.push([outer, 1 - back], [inner, 1 - STROKE - back]);
    else {
      const tip = endKind === 'free' ? 1 : endKind === 'meet' ? y1 : y1 - back;
      points.push([x, tip], [x - half, tip - half], [x + half, tip - half]);
    }
    polygons.push(hull(points));
  };

  const end = (corner, bar) => (square.has(corner) ? 'square' : lit.has(bar) ? 'joint' : 'free');
  if (lit.has('a')) across(top, left, right, square.has('tl'), square.has('tr'));
  if (lit.has('g')) across(MIDDLE, left, right, false, false);
  if (lit.has('d')) across(bottom, left, right, square.has('bl'), square.has('br'));
  // With the middle bar dark, the upright bars above and below it meet point to point.
  const middle = lit.has('g') ? 'joint' : 'meet';
  if (lit.has('f')) upright(left, top, MIDDLE, end('tl', 'a'), middle);
  if (lit.has('e')) upright(left, MIDDLE, bottom, middle, end('bl', 'd'));
  if (lit.has('b')) upright(right, top, MIDDLE, end('tr', 'a'), middle);
  if (lit.has('c')) upright(right, MIDDLE, bottom, middle, end('br', 'd'));
  if (digit === '1') across(top, right - FLAG, right, false, square.has('tr'));
  return polygons;
}

// The convex hull of `points`, so that each polygon is given once round in order, all the
// same way round, whatever order its corners were listed in.
function hull(points) {
  const sorted = [...points].sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = [];
  for (const p of sorted) {
    while (lower.length >= 2 && cross(lower.at(-2), lower.at(-1), p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper = [];
  for (const p of sorted.reverse()) {
    while (upper.length >= 2 && cross(upper.at(-2), upper.at(-1), p) <= 0) upper.pop();
    upper.push(p);
  }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}

// A colon's two dots, upright, centred across on x.
function colonShapes(x) {
  const half = DOT / 2;
  return [DOT_UPPER, DOT_LOWER].map((y) => [
    [x - half, y - half],
    [x + half, y - half],
    [x + half, y + half],
    [x - half, y + half],
  ]);
}

// The whole clock showing `text` (digits and colons, as clockText gives): the box's size and
// the polygons of every lit segment and colon dot, each a list of [x, y] points, in digit
// heights from the box's top left.
export function clockShapes(text) {
  const polygons = [];
  // Where the next cell starts, at the digits' foot, before leaning.
  let x = PAD_LEFT;
  let previous = null;
  const lean = (cell) => ([px, py]) => [cell + px + LEAN * (1 - py), PAD_TOP + py];
  for (const character of text) {
    if (character === ':') {
      polygons.push(...colonShapes(x + COLON_SPACE / 2 + COLON_SHIFT).map((p) => p.map(lean(0))));
      x += COLON_SPACE;
    } else if (DIGITS[character]) {
      if (previous !== null && previous !== ':') x += DIGIT_GAP;
      polygons.push(...digitShapes(character).map((p) => p.map(lean(x))));
      x += DIGIT_WIDTH;
    }
    previous = character;
  }
  return { width: x + LEAN + PAD_RIGHT, height: PAD_TOP + 1 + PAD_BOTTOM, polygons };
}

// Draws the clock showing `text` into the 2D canvas `context` from (0, 0), `digitHeight`
// pixels to the digit height: the box in black, then the digits in the clock's colour. Gives
// back the box's size in pixels.
export function drawClock(context, text, digitHeight) {
  const { width, height, polygons } = clockShapes(text);
  context.save();
  context.fillStyle = '#000000';
  context.fillRect(0, 0, width * digitHeight, height * digitHeight);
  context.fillStyle = CLOCK_COLOUR;
  context.beginPath();
  for (const polygon of polygons) {
    polygon.forEach(([px, py], i) => {
      if (i === 0) context.moveTo(px * digitHeight, py * digitHeight);
      else context.lineTo(px * digitHeight, py * digitHeight);
    });
    context.closePath();
  }
  context.fill();
  context.restore();
  return { width: width * digitHeight, height: height * digitHeight };
}
