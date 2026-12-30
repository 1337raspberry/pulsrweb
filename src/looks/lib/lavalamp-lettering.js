// Hand-drawn lettering for a two-ink poster: five lines of very heavy cut-out capitals, packed
// until only hairlines of black are left between them.
//
// Each letter is drawn upright in a box 100 high (y down). A line of letters is packed so
// that neighbours are one thin gap apart at their closest, then bent to fit between the
// line's own top and bottom curves, with a tilt of its own to each letter's head and foot.

// An oval as a path, `tilt` radians round.
const oval = (x, y, a, b, tilt = 0) => {
  const at = (turn, far) => [x + far * (a * Math.cos(turn) * Math.cos(tilt) - b * Math.sin(turn) * Math.sin(tilt)), y + far * (a * Math.cos(turn) * Math.sin(tilt) + b * Math.sin(turn) * Math.cos(tilt))].map((v) => v.toFixed(1)).join(' ');
  const eighth = Math.PI / 4;
  return `M${at(0, 1)}${[1, 2, 3, 4, 5, 6, 7, 8].map((i) => `Q${at((i - 0.5) * eighth, 1 / Math.cos(eighth / 2))} ${at(i * eighth, 1)}`).join('')}Z`;
};

// Outlines: M start, L line, Q curve, Z close. The first path is the body, a second one the
// hole. Stems are nearly straight and two fifths of the height wide; holes and notches are slits.
const SHAPES = {
  A: 'M35 0L73 0Q88 50 107 100L69 100L66 91L41 91L37 100L0 100Q24 52 35 0ZM54 49L61 72L46 72Z',
  D: 'M1 0L40 0Q86 2 87 47Q88 99 42 100L0 100Q5 50 1 0ZM40 29Q49 31 49 50Q49 68 40 72Z',
  E: 'M1 0L66 0L69 27L41 29L41 37L61 36L61 62L41 63L41 72L72 70L67 100L0 100Q4 50 1 0Z',
  F: 'M1 0L69 0L68 27L41 29L41 39L61 37L62 65L41 65L40 100L0 100Q4 50 1 0Z',
  H: 'M0 0L38 0L38 35L50 35L51 0L89 1Q86 50 88 100L49 100L50 64L38 64L37 100L0 100Q4 50 0 0Z',
  I: 'M0 0L39 0Q36 50 39 100L0 100Q4 50 0 0Z',
  K: 'M0 0L38 0L37 35L51 0L92 0L69 45L91 100L50 100L37 66L37 100L0 100Q3 50 0 0Z',
  N: 'M0 0L37 0L55 43L54 0L91 0Q88 50 91 100L56 100L36 55L37 100L0 100Q4 50 0 0Z',
  O: `${oval(48, 50, 47, 51, -0.15)}${oval(49, 48, 9, 17, 0.35)}`,
  o: `${oval(56, 50, 58, 49, -0.35)}${oval(57, 45, 17, 11, -0.25)}`,
  P: 'M1 0L42 0Q84 2 84 34Q84 67 46 69L40 69L40 100L0 100Q4 50 1 0ZM40 27Q49 28 49 35Q49 43 40 44Z',
  R: 'M1 0L42 0Q82 2 82 32Q82 53 67 60L95 100L55 100L40 71L40 100L0 100Q4 50 1 0ZM40 27Q48 28 48 35Q48 43 40 44Z',
  S: 'M82 1L74 37Q66 34 63 27Q47 27 50 35Q52 40 63 47Q86 61 82 79Q76 101 38 101Q16 101 0 97L9 62Q17 65 19 74Q35 75 33 66Q31 61 20 54Q0 42 4 24Q10 -1 50 -1Q68 -1 82 1Z',
  T: 'M7 0L80 0L85 35L63 34Q61 66 63 100L23 100Q26 66 25 34L0 37Z',
  V: 'M0 0L40 0L51 53L60 0L99 0Q80 50 68 100L33 100Q21 50 0 0Z',
  W: 'M0 0L37 0L44 54L53 6L79 6L88 54L94 0L131 0Q118 50 109 100L73 100L65 63L57 100L21 100Q14 50 0 0Z',
  Y: 'M0 0L41 0L52 31L63 0L101 0L70 55L70 100L31 100L31 54Z',
};

const GAP = 0.0105; // between letters, as a share of the poster's width
const SOFT = 0.0035; // how wide the pen is that goes round each letter, to take the edge off its corners

// from, to: the line's ends. top, bottom: its two edges, as heights at even steps along it.
// widths: each letter's own width. leans: how far each letter's top is pushed right of its foot,
// in the letter's own units. tilts: what each letter's four corners (top left, top right, foot left,
// foot right) are moved down by, in hundredths of the poster.
export const lines = [
  {
    text: 'DARK', ink: 'purple', from: 0.17, to: 0.855, top: [0.135, 0.095, 0.062, 0.035], bottom: [0.293, 0.268, 0.243, 0.222], widths: [1, 1, 1, 1], leans: [6, 5, 2, 0],
    tilts: [[0, 0.4, 0.5, -0.5], [0.6, 0, 0, -0.4], [-0.7, 0.3, -0.2, 0.4], [0, 0, 0, -0.3]],
  },
  {
    text: 'WORSHIP', ink: 'purple', from: 0.035, to: 0.968, top: [0.352, 0.319, 0.29, 0.274, 0.257, 0.238, 0.234], bottom: [0.512, 0.482, 0.462, 0.447, 0.432, 0.421, 0.416], widths: [1.02, 1, 1, 1, 1, 1.05, 1.04], leans: [8, 0, 4, 6, 2, 0, 0],
    tilts: [[0.5, -0.2, 1.5, 0.2], [0, 0, 0, 0], [0.3, 0, 0, -0.5], [0, 0, 0.2, 0], [-0.2, 0, 0, 0.2], [0.2, -0.3, 0, 0], [0, 0.4, -0.2, 0.3]],
  },
  {
    text: 'SERVANT', ink: 'grey', from: 0.078, to: 0.93, top: [0.52, 0.492, 0.472, 0.459, 0.446, 0.435, 0.43], bottom: [0.68, 0.658, 0.64, 0.628, 0.617, 0.605, 0.594], widths: [1.03, 1, 1, 0.98, 0.98, 1, 1.04], leans: [8, 5, 3, 0, 4, 2, 0],
    tilts: [[0.3, -0.1, 1.2, 0], [0.2, 0, 0.5, -0.3], [0, 0.2, 0, 0.3], [0, 0, 0, 0], [0, 0, 0.3, 0.2], [0, 0.3, -0.2, 0], [-0.1, 0.2, 0.3, -0.2]],
  },
  { text: 'OF', ink: 'grey', from: 0.33, to: 0.622, top: [0.655, 0.652, 0.642], bottom: [0.78, 0.779, 0.774], widths: [1, 1.02], leans: [0, 4], tilts: [[0, 0, 0, 0], [0.1, -0.2, 0, 0]] },
  {
    text: 'FANTASY', ink: 'grey', from: 0.045, to: 0.968, top: [0.802, 0.796, 0.79, 0.79, 0.788, 0.786, 0.782], bottom: [0.962, 0.962, 0.962, 0.962, 0.962, 0.962, 0.962], widths: [1.02, 1, 1, 1, 0.97, 1.02, 1.02], leans: [0, 0, 0, 0, 2, 3, 0],
    tilts: [[-0.5, 0.8, 0, 0], [0, 0, 0, 0], [0.3, 0, 0, 0], [0, 0.2, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0.2, -0.2, 0, 0]],
  },
];

const STEPS = 10; // pieces each side is cut into, so that straight sides can bend too

function flatten(path) {
  const loops = [];
  let loop, x, y;
  for (const [, kind, rest] of path.matchAll(/([MLQZ])([^MLQZ]*)/g)) {
    const n = (rest.match(/-?[\d.]+/g) ?? []).map(Number);
    if (kind === 'M') loops.push((loop = [[...n]]));
    else {
      const [cx, cy, ex, ey] = kind === 'Q' ? n : kind === 'L' ? [(x + n[0]) / 2, (y + n[1]) / 2, ...n] : [(x + loop[0][0]) / 2, (y + loop[0][1]) / 2, ...loop[0]];
      if (kind !== 'Z' || Math.hypot(ex - x, ey - y) > 0.01) {
        for (let i = 1; i <= STEPS; i++) {
          const t = i / STEPS, u = 1 - t;
          loop.push([u * u * x + 2 * u * t * cx + t * t * ex, u * u * y + 2 * u * t * cy + t * t * ey]);
        }
      }
      if (kind === 'Z') { loop.pop(); continue; }
    }
    [x, y] = loop.at(-1);
  }
  return loops;
}

// A smooth curve through evenly spaced heights (Catmull-Rom), read at x from 0 to 1.
function along(heights, x) {
  const last = heights.length - 1;
  const at = Math.min(Math.max(x, 0), 1) * last, i = Math.min(Math.floor(at), last - 1), t = at - i;
  const [a, b, c, d] = [-1, 0, 1, 2].map((k) => heights[Math.min(Math.max(i + k, 0), last)]);
  return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
}

// How far right the second letter starts for the two to just touch. Each row is compared
// with the few above and below it, so that slanted sides keep their distance too.
const ROWS = 34, REACH = 2;
function touching(left, right) {
  const edge = (loops, side) => {
    const rows = Array(ROWS).fill(-Infinity);
    for (const [x, y] of dense(loops[0])) {
      const r = Math.min(Math.max(Math.round((y / 100) * (ROWS - 1)), 0), ROWS - 1);
      rows[r] = Math.max(rows[r], side * x);
    }
    return rows;
  };
  const a = edge(left, 1), b = edge(right, -1);
  let far = -Infinity;
  for (let i = 0; i < ROWS; i++) {
    for (let j = Math.max(0, i - REACH); j <= Math.min(ROWS - 1, i + REACH); j++) far = Math.max(far, a[i] + b[j]);
  }
  return far;
}
const dense = (loop) => loop.flatMap(([x, y], i) => {
  const [p, q] = loop[(i + 1) % loop.length];
  return [0, 0.25, 0.5, 0.75].map((t) => [x + (p - x) * t, y + (q - y) * t]);
});

// Every letter as { letter, line, ink, loops }: closed loops of [x, y] in a square from 0 to
// 1, y down, the body first and then its hole. Fill with the even-odd rule.
export function outlines() {
  return lines.flatMap(({ text, ink, from, to, top, bottom, widths, leans, tilts }, line) => {
    const letters = [...text].map((c, i) => flatten(SHAPES[text === 'OF' && c === 'O' ? 'o' : c]).map((loop) => loop.map(([x, y]) => [x * widths[i] + leans[i] * (1 - y / 100), y])));
    const starts = [0];
    for (let i = 1; i < letters.length; i++) starts.push(starts[i - 1] + touching(letters[i - 1], letters[i]));
    const end = starts.at(-1) + Math.max(...letters.at(-1)[0].map(([x]) => x));
    const scale = (to - from - GAP * (letters.length - 1)) / end;
    return letters.map((loops, i) => {
      const wide = Math.max(...loops[0].map(([x]) => x));
      const [a, b, c, d] = tilts[i].map((v) => v / 100);
      return {
        letter: text[i], line, ink,
        loops: loops.map((loop) => loop.map(([x, y]) => {
          const across = from + (starts[i] + x) * scale + GAP * i;
          const [u, v] = [(across - from) / (to - from), x / wide];
          const high = along(top, u) + a + (b - a) * v, low = along(bottom, u) + c + (d - c) * v;
          return [across, high + (low - high) * (y / 100)];
        })),
      };
    });
  });
}

// The same run of numbers from 0 to 1 every time, so that the wear never moves.
export function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const WEAVE = 240; // threads across the poster
const SPECKS = 1500; // pinholes in the ink
const NICKS = 420; // flecks of bare paper along the poster's edges

// Wear over a finished poster. Pinholes and weave are painted in the poster's own black, so
// they show only in the ink; creases and nicks are pale, so they show mostly on the black. The poster
// is `size` by `tall` pixels; `creases` are `[from x, from y, to x, to y, strength]` in shares of it.
const CREASES = [[0, 0.52, 1, 0.507, 0.16], [0.8, 0, 1, 0.17, 0.2], [0, 0.86, 0.13, 1, 0.18], [0.34, 0, 0.29, 0.4, 0.07]];
export function wear(context, size, tall, black, paper, { seed = 71, creases = CREASES } = {}) {
  const random = seeded(seed);
  const between = (a, b) => a + (b - a) * random();
  const dot = (x, y, r, squash = 1) => {
    context.beginPath();
    context.ellipse(x * size, y * tall, r * size, r * size * squash, between(0, 3), 0, 7);
    context.fill();
  };

  // The weave: each thread uneven in strength and broken into runs.
  context.fillStyle = black;
  const pitch = size / WEAVE;
  for (let i = 0; i < (WEAVE * tall) / size; i++) {
    for (const upright of i < WEAVE ? [true, false] : [false]) {
      for (let at = 0; at < 1; ) {
        const run = between(0.03, 0.2);
        context.globalAlpha = between(0.05, 0.12);
        context.fillRect(...(upright ? [i * pitch, at * tall, pitch * 0.45, run * tall] : [at * size, i * pitch, run * size, pitch * 0.45]));
        at += run;
      }
    }
  }

  for (let i = 0; i < SPECKS; i++) {
    context.globalAlpha = between(0.4, 1);
    dot(random(), random(), between(0.0003, 0.0013) * (random() < 0.03 ? 2 : 1), between(0.4, 1));
  }

  // Creases: a pale ridge with a dark line close beside it, wandering a little.
  for (const [x0, y0, x1, y1, strength] of creases) {
    const bends = Array.from({ length: 25 }, () => between(-0.0012, 0.0012));
    for (const [ink, shift, alpha] of [[black, 0.0014, strength * 1.6], [paper, 0, strength]]) {
      context.strokeStyle = ink;
      context.globalAlpha = alpha;
      context.lineWidth = size * 0.0013;
      context.beginPath();
      bends.forEach((bend, i) => context.lineTo((x0 + ((x1 - x0) * i) / 24 + bend + shift) * size, (y0 + ((y1 - y0) * i) / 24 + bend + shift) * tall));
      context.stroke();
    }
  }

  // Nicks keep close to the edge, and crowd towards the corners.
  context.fillStyle = paper;
  for (let i = 0; i < NICKS; i++) {
    const deep = 0.012 * random() ** 4, t = random(), run = random() < 0.5 ? t : t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) ** 2;
    const [x, y] = [[run, deep], [run, 1 - deep], [deep, run], [1 - deep, run]][i % 4];
    context.globalAlpha = between(0.1, 0.5);
    dot(x, y, between(0.0004, 0.002), between(0.3, 1));
  }
  context.globalAlpha = 1;
}

// Paints the whole poster over a square of `size` pixels. `worn` adds the wear of an old print,
// `paper` showing where the ink has gone. `letters` is how large the lettering is on the sheet and how far
// it is moved right and down, as shares of its side.
export function drawPoster(context, size, { purple = '#b850dc', grey = '#b3ba9d', black = '#0c0b0e', paper = grey, letters = [1, 0, 0], worn = false } = {}) {
  context.save();
  context.fillStyle = black;
  context.fillRect(0, 0, size, size);
  const [large, right, down] = letters;
  for (const { ink, loops } of outlines()) {
    context.fillStyle = ink === 'purple' ? purple : grey;
    context.beginPath();
    for (const loop of loops) {
      loop.forEach(([x, y], i) => context[i ? 'lineTo' : 'moveTo']((x * large + right) * size, (y * large + down) * size));
      context.closePath();
    }
    context.fill('evenodd');
    context.strokeStyle = context.fillStyle;
    context.lineWidth = SOFT * size;
    context.lineJoin = 'round';
    context.stroke();
  }
  if (worn) wear(context, size, size, black, paper);
  context.restore();
}
