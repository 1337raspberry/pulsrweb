// A sheet of small printed marks, in the manner of the maintenance stencils on aircraft and
// the water-slide sheets that come with a model kit: warnings, hazard bands, arrows, crosses,
// plates, barcodes, squadron-like emblems and short words. All of it is drawn by code, in up
// to three inks, lettered with lettering.js.
//
//   DECALS                 every mark by name: `{ kind, w, h, draw(ctx, w, h, inks) }`
//   createDecals(options)  packs some or all of them into one texture for a look
//   inked(sample, ...)     the texture's three inks as colours, in a shader
//
// `w` and `h` are a mark's natural size: a line of its small print is about 4 high, so two
// marks shown at one scale have lettering of one size. `draw` fills from (0, 0) to the size it
// is given, y down, and never rubs out what is on the canvas already: whatever is knocked out
// of a mark is a real hole.
import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace } from 'three/webgpu';
import { float, vec4 } from 'three/tsl';
import { said } from '../says.js';
import { letter, measure, outlinesOf } from './lettering.js';

// ---- the pen the marks are drawn with ----

const TAU = Math.PI * 2;

// Drawing in a mark's natural units. Every call takes the number of its ink last (0 if left
// out).
function penOf(ctx, inks) {
  const use = (ink = 0) => {
    ctx.fillStyle = inks[ink] ?? inks[0];
    ctx.strokeStyle = ctx.fillStyle;
  };
  const trace = (points) => {
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
  };
  // What may stand in a `cut`: `[x, y, w, h]` a box, `{ poly }`, `{ disc: [x, y, r] }`, and
  // `{ type, x, y, size, ... }` lettering, with y its top.
  const add = (shape) => {
    if (Array.isArray(shape)) return ctx.rect(...shape);
    if (shape.poly) return trace(shape.poly);
    if (shape.disc) {
      const [x, y, r] = shape.disc;
      ctx.moveTo(x + r, y);
      return ctx.arc(x, y, r, 0, TAU);
    }
    const { type, x, y, size, align, ...rest } = shape;
    const from = x - (align === 'centre' ? 0.5 : align === 'right' ? 1 : 0) * measure(type, { size, ...rest });
    for (const { contours } of outlinesOf(type, rest)) {
      for (const points of contours) trace(points.map(([px, py]) => [from + px * size, y + size - py * size]));
    }
  };
  const pen = {
    ctx,
    box(x, y, w, h, ink) {
      use(ink);
      ctx.fillRect(x, y, w, h);
    },
    poly(points, ink) {
      use(ink);
      ctx.beginPath();
      trace(points);
      ctx.fill();
    },
    // The first shape with the others knocked out of it.
    cut(shapes, ink) {
      use(ink);
      ctx.beginPath();
      shapes.forEach(add);
      ctx.fill('evenodd');
    },
    line(points, width, ink, closed = false) {
      use(ink);
      ctx.lineWidth = width;
      ctx.lineJoin = 'miter';
      ctx.lineCap = 'butt';
      ctx.beginPath();
      points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      if (closed) ctx.closePath();
      ctx.stroke();
    },
    // An outline that keeps inside the box it is given.
    frame(x, y, w, h, width, ink) {
      pen.cut([[x, y, w, h], [x + width, y + width, w - 2 * width, h - 2 * width]], ink);
    },
    disc(x, y, r, ink) {
      use(ink);
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
    },
    // `r` is the ring's outer edge. `from` and `to` are in turns, clockwise from the top.
    ring(x, y, r, width, ink, from = 0, to = 1) {
      use(ink);
      ctx.lineWidth = width;
      ctx.lineCap = 'butt';
      ctx.beginPath();
      ctx.arc(x, y, r - width / 2, (from - 0.25) * TAU, (to - 0.25) * TAU);
      ctx.stroke();
    },
    // A wedge of a disc.
    wedge(x, y, r, from, to, ink) {
      use(ink);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.arc(x, y, r, (from - 0.25) * TAU, (to - 0.25) * TAU);
      ctx.closePath();
      ctx.fill();
    },
    // Lettering with its top at y.
    type(text, x, y, size, options = {}, ink) {
      use(ink);
      return letter(ctx, text, { face: 'tight', ...options, x, y: y + size, size });
    },
    // One line made to fill a width: gives back its height.
    fill(text, x, y, width, options = {}, ink) {
      const size = width / measure(text, { face: 'tight', ...options, size: 1 });
      pen.type(text, x, y, size, options, ink);
      return size;
    },
    // Slanting stripes inside a box, or inside a shape if one is given.
    stripes(x, y, w, h, { step, share = 0.5, lean = 1, shape = null }, ink) {
      use(ink);
      ctx.save();
      ctx.beginPath();
      add(shape ?? [x, y, w, h]);
      ctx.clip();
      ctx.beginPath();
      const slip = h * lean;
      for (let at = Math.min(0, -slip) - step; at < w + Math.max(0, -slip) + step; at += step) {
        trace([[x + at, y + h], [x + at + step * share, y + h], [x + at + step * share + slip, y], [x + at + slip, y]]);
      }
      ctx.fill();
      ctx.restore();
    },
    // Small print set to a width, every line but the last drawn out to fill it, so that from
    // afar it is an even grey block. Gives back how many lines there were.
    print(given, x, y, width, size, { lead = 1.75, most = Infinity, ragged = false, align = 'left' } = {}, ink) {
      const o = { face: 'tiny', size };
      const text = said(given);
      const lines = [];
      for (const word of text.split(' ')) {
        const longer = lines.length ? `${lines.at(-1)} ${word}` : word;
        if (lines.length && measure(longer, o) <= width) lines[lines.length - 1] = longer;
        else lines.push(word);
      }
      const shown = lines.slice(0, most);
      shown.forEach((line, i) => {
        const room = (width - measure(line, o)) / size / Math.max(1, line.length - 1);
        const last = i === lines.length - 1;
        pen.type(line, align === 'right' ? x + width : align === 'centre' ? x + width / 2 : x, y + i * size * lead, size, { face: 'tiny', align, track: ragged || last ? 0 : Math.min(0.22, Math.max(0, room)) }, ink);
      });
      return shown.length;
    },
  };
  return pen;
}

// A box with its corners cut at 45 degrees: the legs of the cuts from the top left, clockwise.
const chamfered = (x, y, w, h, a = 0, b = a, c = a, d = b) => [
  [x + a, y], [x + w - b, y], [x + w, y + b], [x + w, y + h - c], [x + w - c, y + h], [x + d, y + h], [x, y + h - d], [x, y + a],
].filter((p, i, all) => {
  const q = all.at(i - 1);
  return p[0] !== q[0] || p[1] !== q[1];
});
const mirrored = (points, about) => points.map(([x, y]) => [2 * about - x, y]);
const regular = (x, y, r, sides, turn = 0) => Array.from({ length: sides }, (_, i) => {
  const a = ((i / sides) + turn - 0.25) * TAU;
  return [x + Math.cos(a) * r, y + Math.sin(a) * r];
});
// The same row of numbers on every machine and every run, 0 to 1, for bars and codes.
const chance = (seed) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

// The small print, for whichever mark wants some.
const PRINT = {
  pressure: 'THIS PANEL IS UNDER PRESSURE AT ALL TIMES. RELEASE THE LOW END BEFORE OPENING. STAND TO ONE SIDE.',
  paint: 'DO NOT PAINT OVER THIS MARKING. IF IT CANNOT BE READ IT CANNOT BE OBEYED.',
  sub: 'KEEP LOOSE CLOTHING, LONG HAIR AND SMALL ORNAMENTS CLEAR OF THE SUB WHILE IT IS TURNING.',
  rattle: 'IF THE RATTLE PERSISTS IT IS THE ROOM. SECURE THE ROOM AND TRY AGAIN.',
  service: 'SERVICE EVERY 96 BARS. CHECK SEALS, CHECK LEVELS, CHECK THE NEIGHBOURS.',
  settle: 'CONTENTS MAY SETTLE DURING PLAYBACK. LEVEL BEFORE USE.',
  heat: 'EXHAUST AIR ABOVE THIS LINE IS LOUDER THAN IT LOOKS. ALLOW TO COOL FOR 16 BARS.',
  long: 'BEFORE FIRST USE RAISE THE MASTER TO THE MARK AND HOLD FOR FOUR BARS. LISTEN FOR LEAKS AT THE SEAM. A FAINT HISS IS NORMAL. SILENCE IS NOT. SHOULD THE NEEDLE PASS THE RED LINE CLOSE THE GATE, STAND CLEAR OF THE PORT AND LET THE TAIL RUN OUT. DO NOT OPEN THE CASE WHILE A NOTE IS STILL RINGING. PARTS INSIDE ARE TUNED IN PAIRS AND MUST BE CHANGED IN PAIRS.',
};

// ---- the marks ----

// An exclamation mark cut from straight pieces, `h` high with its middle at x.
const shout = (x, y, h) => {
  const w = h * 0.2;
  return [{ poly: [[x - w / 2, y], [x + w / 2, y], [x + w * 0.36, y + h * 0.66], [x - w * 0.36, y + h * 0.66]] }, [x - w * 0.42, y + h * 0.79, w * 0.84, h * 0.21]];
};
// A triangle standing on its base, its corners cut a little.
const wedgeUp = (x, y, w, h, nip = 0.07) => {
  const n = w * nip;
  const rise = (n * h) / w;
  return [[x + w / 2 - n / 2, y], [x + w / 2 + n / 2, y], [x + w, y + h - rise], [x + w - n / 2, y + h], [x + n / 2, y + h], [x, y + h - rise]];
};
// An arrow head pointing right with its tip at (x, y), and one that is only its two strokes.
const head = (x, y, s) => [[x, y], [x - s, y - s], [x - s, y + s]];
const chevron = (x, y, h, thick) => [[x, y], [x + thick, y], [x + thick + h / 2, y + h / 2], [x + thick, y + h], [x, y + h], [x + h / 2, y + h / 2]];

const list = {};
const mark = (kind, name, w, h, paint) => {
  list[name] = {
    kind, w, h,
    draw(ctx, wide, high, inks) {
      ctx.save();
      ctx.scale(wide / w, high / h);
      paint(penOf(ctx, inks), w, h);
      ctx.restore();
    },
  };
};

// Warnings.
mark('warning', 'caution', 120, 62, (p, w) => {
  p.cut([{ poly: chamfered(0, 0, w, 26, 0, 8, 0, 0) }, { type: 'CAUTION', face: 'tight', x: 6, y: 5, size: 16, track: 0.12 }], 1);
  p.box(w - 34, 5, 20, 2.4, 0);
  p.print(PRINT.pressure, 0, 32, w, 4);
  p.box(0, 59.4, w, 1, 0);
});
mark('warning', 'cautionbar', 260, 16, (p, w, h) => {
  p.stripes(0, 0, 78, h, { step: 13 }, 1);
  p.stripes(w - 78, 0, 78, h, { step: 13 }, 1);
  p.type('CAUTION', w / 2, 2, 12, { align: 'centre', track: 0.42 });
});
mark('warning', 'highbass', 176, 54, (p) => {
  p.cut([{ poly: wedgeUp(0, 0, 62, 54) }, ...shout(31, 17, 30)], 1);
  p.type('CAUTION', 70, 0, 9, { track: 0.5 });
  p.fill('HIGH BASS', 70, 13, 106, { stencil: true });
  p.print(PRINT.sub, 70, 43.4, 106, 3.4, { most: 2 });
});
mark('warning', 'nostep', 110, 40, (p, w, h) => {
  p.type('NO STEP', w / 2, 10, 20, { align: 'centre', stencil: true, track: 0.06 });
  for (const [x, y, a, b] of [[0, 0, 1, 1], [w, 0, -1, 1], [w, h, -1, -1], [0, h, 1, -1]]) p.poly([[x, y], [x + a * 18, y], [x + a * 18, y + b * 2.4], [x + a * 2.4, y + b * 2.4], [x + a * 2.4, y + b * 11], [x, y + b * 11]], 1);
});
mark('warning', 'nostepmark', 70, 88, (p, w) => {
  // The sole of a boot, struck out.
  const c = w / 2;
  p.ring(c, c, 35, 4.6, 1);
  const treads = [17, 22, 27, 32].map((y) => [c - 20, y, 40, 1.8]);
  p.cut([{ poly: [[c - 3, 9], [c + 5, 9], [c + 11, 15], [c + 11, 27], [c + 7, 40], [c - 7, 40], [c - 11, 27], [c - 11, 18]] }, ...treads.map(([, y, , h]) => [c - 6.6, y, 13.2, h])], 2);
  p.cut([{ poly: [[c - 7, 43], [c + 7, 43], [c + 7.6, 55], [c + 3, 61], [c - 3, 61], [c - 7.6, 55]] }, [c - 4, 48, 8, 1.8], [c - 4, 53, 8, 1.8]], 2);
  const s = 23;
  p.line([[c - s, c - s], [c + s, c + s]], 4.6, 1);
  p.type('NO STEP', c, 76, 12, { align: 'centre', track: 0.08 });
});
mark('warning', 'hotvent', 118, 60, (p, w) => {
  p.fill('HOT VENT', 0, 0, 78, { stencil: true });
  p.print(PRINT.heat, 0, 28, 78, 3.6);
  for (let i = 0; i < 6; i++) p.poly([[86, 6 + i * 10], [92, i * 10], [w, i * 10], [w, 2.2 + i * 10], [93, 2.2 + i * 10], [86, 9.2 + i * 10]], i % 2 ? 0 : 1);
});
mark('warning', 'keepclear', 170, 30, (p, w, h) => {
  p.frame(0, 0, w, h, 1.6);
  p.stripes(4, 4, 24, h - 8, { step: 8 }, 1);
  p.stripes(w - 28, 4, 24, h - 8, { step: 8, lean: -1 }, 1);
  p.type('KEEP CLEAR', w / 2, 7.5, 15, { align: 'centre', stencil: true, track: 0.08 });
});
mark('warning', 'lifthere', 60, 66, (p, w) => {
  p.poly([[30, 0], [52, 22], [40, 22], [40, 38], [20, 38], [20, 22], [8, 22]], 1);
  p.box(0, 42, w, 2.4, 1);
  p.fill('LIFT HERE', 0, 49, w);
});
mark('warning', 'remove', 300, 34, (p, w, h) => {
  // A streamer: a ribbon with an eyelet, and a swallow tail.
  const type = 'REMOVE BEFORE PLAYBACK';
  const size = 244 / measure(type, { face: 'tight', track: 0.14, size: 1 });
  p.cut([{ poly: [[8, 0], [w, 0], [w - h / 2, h / 2], [w, h], [8, h], [0, h - 8], [0, 8]] }, { disc: [15, h / 2, 6] }, { type, face: 'tight', track: 0.14, x: 30, y: (h - size) / 2, size }], 1);
  p.ring(15, h / 2, 4.4, 1.8, 2);
});
mark('warning', 'jackpoint', 74, 74, (p, w) => {
  const c = w / 2;
  p.ring(c, 25, 25, 2);
  p.ring(c, 25, 18, 7, 1);
  p.disc(c, 25, 5);
  p.box(0, 24.4, 12, 1.2);
  p.box(w - 12, 24.4, 12, 1.2);
  p.fill('JACK POINT', 0, 58, w);
});
mark('warning', 'shock', 66, 58, (p, w, h) => {
  const bolt = [[36, 15], [24, 35], [32, 35], [28, 52], [43, 30], [34.5, 30], [40, 15]];
  p.cut([{ poly: wedgeUp(0, 0, w, h) }, { poly: bolt }], 1);
});
mark('warning', 'loudtri', 66, 58, (p, w, h) => {
  // A loudspeaker and what comes out of it, in an outlined triangle.
  p.cut([{ poly: wedgeUp(0, 0, w, h) }, { poly: wedgeUp(7, 8.6, w - 14, h - 13.4, 0.05) }], 0);
  p.poly([[21, 34], [27, 34], [34, 27], [34, 49], [27, 42], [21, 42]], 1);
  p.poly([[37, 33], [39.4, 31.4], [42, 38], [39.4, 44.6], [37, 43], [39, 38]], 1);
  p.poly([[42, 30], [44.4, 28.4], [48, 38], [44.4, 47.6], [42, 46], [45, 38]], 1);
});
mark('warning', 'handsoff', 96, 48, (p, w) => {
  p.box(0, 0, 3, 30, 1);
  p.box(0, 32, 3, 16, 2);
  p.fill('DO NOT TOUCH', 8, 0, w - 8);
  p.fill('THE FADERS', 8, 19, w - 8, { stencil: true }, 1);
  p.print(PRINT.rattle, 8, 42, w - 8, 3.2, { most: 1 });
});
mark('warning', 'pull', 128, 36, (p, w, h) => {
  p.cut([{ poly: [[0, 7], [86, 7], [86, 0], [w - 24, 0], [w, h / 2], [w - 24, h], [86, h], [86, h - 7], [0, h - 7]].map(([x, y]) => [x, y]) }, { type: 'PULL TO MUTE', face: 'tight', x: 6, y: 12.5, size: 11, track: 0.24 }], 1);
});
mark('warning', 'danger', 112, 70, (p, w, h) => {
  p.cut([{ poly: chamfered(0, 0, w, h, 6) }, { poly: chamfered(3, 28, w - 6, h - 31, 0, 0, 4, 4) }, { type: 'DANGER', face: 'tight', x: w / 2, y: 5, size: 18, track: 0.2, align: 'centre' }], 1);
  p.type('LOW END', w / 2, 34, 17, { align: 'centre', stencil: true, track: 0.1 });
  p.print('AUTHORISED HANDS ONLY', 8, 58, w - 16, 4, { align: 'centre' });
});
mark('warning', 'notice', 92, 74, (p, w, h) => {
  p.frame(0, 0, w, h, 1);
  p.cut([[0, 0, w, 13], { type: 'NOTICE', face: 'tight', x: 5, y: 3, size: 7, track: 0.4 }, { type: 'NO.4', face: 'tight', x: w - 5, y: 3, size: 7, align: 'right' }], 0);
  p.print(PRINT.long, 5, 19, w - 10, 3.3, { most: 8 });
  p.box(5, h - 6.4, 14, 2, 1);
  p.box(21, h - 6.4, 5, 2, 2);
});
mark('warning', 'pressure', 150, 46, (p, w) => {
  p.type('MAX PRESSURE', 0, 0, 6, { track: 0.3 });
  const size = p.fill('118', 0, 10, 96, { face: 'wide' }, 1);
  p.type('DB', w, 10, 15, { face: 'wide', align: 'right' }, 2);
  p.print('AT ONE METRE', w - 44, 10 + size - 4, 44, 4, { most: 1, align: 'right' });
  p.box(0, 44, w, 1);
});
mark('warning', 'ground', 56, 66, (p, w) => {
  p.ring(28, 24, 24, 2);
  p.box(27, 8, 2, 16, 1);
  p.box(14, 24, 28, 2.4, 1);
  p.box(18.5, 29, 19, 2.4, 1);
  p.box(23, 34, 10, 2.4, 1);
  p.fill('GROUND HERE', 0, 54, w);
});
mark('warning', 'turn', 78, 78, (p, w) => {
  // Which way a catch turns.
  const c = w / 2;
  p.ring(c, c, 38, 5, 1, 0.08, 0.42);
  p.ring(c, c, 38, 5, 1, 0.58, 0.92);
  p.poly([[c - 1, 0], [c + 14, 7.5], [c - 1, 15]].map(([x, y]) => [2 * c - x + 6, y + 0.5]), 1);
  p.poly([[c + 1, w], [c - 14, w - 7.5], [c + 1, w - 15]].map(([x, y]) => [2 * c - x - 6, y - 0.5]), 1);
  p.type('OPEN', c, 24, 11, { align: 'centre', track: 0.1 });
  p.box(22, c - 0.6, w - 44, 1.2);
  p.type('SHUT', c, 43, 11, { align: 'centre', track: 0.1 });
});
mark('warning', 'intake', 190, 36, (p, w, h) => {
  p.poly(chevron(0, 0, h, 9), 1);
  p.poly(chevron(15, 0, h, 9), 1);
  p.type('BEWARE OF', 50, 0, 7, { track: 0.44 });
  p.fill('SUB INTAKE', 50, 10.5, 90, { stencil: true });
  p.poly(mirrored(chevron(0, 0, h, 9), w / 2), 1);
  p.poly(mirrored(chevron(15, 0, h, 9), w / 2), 1);
  p.box(50, h - 2, 90, 1);
});
mark('warning', 'fuse', 58, 30, (p, w, h) => {
  p.line(chamfered(0.7, 0.7, w - 1.4, h - 1.4, 5, 0), 1.4, 0, true);
  p.type('FUSE', 6, 6, 7, { track: 0.1 });
  p.type('10 AMP', 6, 17, 7, { track: 0.1 });
  p.cut([[35, 5, w - 40, h - 10], [38, 14, w - 46, 2]], 2);
});
mark('warning', 'stencilstack', 70, 49, (p, w) => {
  p.fill('THIS SIDE', 0, 0, w, { stencil: true });
  p.fill('LOUD', 0, 18.5, w, { stencil: true }, 1);
});

mark('warning', 'cautiontag', 82, 23, (p, w) => {
  // A small square with its note beside it.
  p.box(0, 0, 11, 11, 1);
  p.box(0, 13, 11, 3, 2);
  p.type('CAUTION', 16, 0, 7, { track: 0.3 });
  p.print(PRINT.settle, 16, 12.4, w - 16, 3.6, { ragged: true });
});
mark('warning', 'cautionround', 64, 64, (p, w) => {
  const c = w / 2;
  p.frame(0, 0, w, w, 3);
  p.ring(c, c, 25, 3, 0, 0.32, 0.68);
  p.ring(c, c, 25, 3, 0, 0.82, 1.18);
  p.cut([[0, 25, w, 14], { type: 'CAUTION', face: 'tight', x: c, y: 28, size: 8, align: 'centre', track: 0.2 }], 1);
});
mark('warning', 'cautionlean', 150, 44, (p, w) => {
  // A bar that turns up at the end and takes the word with it.
  p.cut([{ poly: [[0, 26], [92, 26], [118, 0], [w, 0], [106, 44], [0, 44]] }, { type: 'CAUTION', face: 'tight', x: 7, y: 30, size: 10, track: 0.5 }], 1);
  p.print('MIND THE GAIN STEP', 0, 10, 84, 4, { most: 1 });
  p.box(0, 19, 30, 2.4);
});
mark('warning', 'sidewarning', 26, 150, (p, w, h) => {
  // Set to be read from the side.
  p.ctx.save();
  p.ctx.translate(0, h);
  p.ctx.rotate(-Math.PI / 2);
  p.fill('MIND THE FEEDBACK', 0, 0, h, { stencil: true });
  p.stripes(0, w - 5, 90, 5, { step: 6 }, 1);
  p.box(94, w - 5, h - 94, 1);
  p.ctx.restore();
});

// Hatching.
mark('hatch', 'hazard', 240, 16, (p, w, h) => p.stripes(0, 0, w, h, { step: 16 }));
mark('hatch', 'hazardplate', 150, 24, (p, w, h) => p.stripes(0, 0, w, h, { step: 20, shape: { poly: chamfered(0, 0, w, h, 0, 12, 0, 12) } }, 1));
mark('hatch', 'hazardboxed', 160, 22, (p, w, h) => {
  p.box(0, 0, w, 1.4);
  p.box(0, h - 1.4, w, 1.4);
  p.stripes(0, 4, w, h - 8, { step: 14 }, 1);
});
mark('hatch', 'pinstripe', 100, 12, (p, w, h) => p.stripes(0, 0, w, h, { step: 5, share: 0.2 }));
mark('hatch', 'crosshatch', 64, 64, (p, w, h) => {
  p.stripes(0, 0, w, h, { step: 8, share: 0.13 });
  p.stripes(0, 0, w, h, { step: 8, share: 0.13, lean: -1 });
});
mark('hatch', 'chevrons', 132, 26, (p, w, h) => {
  for (let i = 0; i < 6; i++) p.poly(chevron(i * 21.8, 0, h, 10), i === 5 ? 1 : 0);
});
mark('hatch', 'chevronfade', 150, 20, (p, w, h) => {
  for (let i = 0; i < 10; i++) p.poly(chevron(i * 14, 0, h, 11 - i * 1.05), 0);
});
mark('hatch', 'fade', 180, 26, (p, w, h) => {
  // Stripes that thin out as they go.
  for (let i = 0; i < 13; i++) {
    const x = h + i * 11.8;
    const t = 9.6 * (1 - i / 13.5);
    p.poly([[x - h, h], [x - h + t, h], [x + t, 0], [x, 0]], i ? 0 : 1);
  }
});
mark('hatch', 'fadedown', 30, 120, (p, w) => {
  let y = 0;
  for (let i = 0; i < 16; i++) {
    const t = 7 * (1 - i / 16.6);
    p.box(0, y, w, t, i ? 0 : 1);
    y += 7.45;
  }
});
mark('hatch', 'hazardcorner', 84, 84, (p, w) => {
  const t = 13;
  p.stripes(0, 0, w, w, { step: 15, shape: { poly: [[0, 0], [w, 0], [w - t, t], [t, t], [t, w - t], [0, w]] } }, 1);
});
mark('hatch', 'blocks', 160, 8, (p, w, h) => {
  for (let i = 0; i < 14; i++) p.box(i * 11.66, 0, 8.4, h, i % 7 === 6 ? 1 : 0);
});
mark('hatch', 'hazardring', 90, 90, (p) => {
  for (let i = 0; i < 18; i++) p.ring(45, 45, 45, 9, i % 9 ? 0 : 1, i / 18, (i + 0.56) / 18);
  p.ring(45, 45, 33, 1.6, 2);
});
mark('hatch', 'slashes', 54, 40, (p, w, h) => {
  for (let i = 0; i < 3; i++) p.poly([[i * 12.4, h], [i * 12.4 + 9, h], [i * 12.4 + 29, 0], [i * 12.4 + 20, 0]], i === 2 ? 1 : 0);
});
mark('hatch', 'spread', 140, 30, (p, w, h) => {
  // Uprights drawing apart.
  for (let i = 0; i < 20; i++) p.box((i / 19) ** 1.9 * (w - 1.2), 0, 1.2, h, i > 17 ? 1 : 0);
});
mark('hatch', 'wingstripes', 150, 34, (p, w, h) => {
  // Two slabs leaning together over a line of print.
  const slab = [[0, 0], [22, 0], [44, 22], [22, 22]];
  p.poly(slab, 1);
  p.poly(slab.map(([x, y]) => [x + 28, y]), 1);
  p.poly(mirrored(slab, w / 2), 1);
  p.poly(mirrored(slab.map(([x, y]) => [x + 28, y]), w / 2), 1);
  p.print('KEEP HANDS INSIDE THE STEREO FIELD', 22, h - 7, w - 44, 4, { most: 1 });
});

// Arrows.
mark('arrow', 'arrow', 80, 40, (p, w, h) => p.poly([[0, 12], [50, 12], [38, 0], [60, 0], [w, 20], [60, h], [38, h], [50, 28], [0, 28]], 0));
mark('arrow', 'arrowhead', 30, 30, (p) => p.poly([[0, 0], [30, 0], [15, 26]].map(([x, y]) => [x, y + 2]), 1));
mark('arrow', 'arrowopen', 34, 30, (p) => p.cut([{ poly: [[0, 0], [34, 0], [17, 30]] }, { poly: [[8.8, 5], [25.2, 5], [17, 19.6]] }], 0));
mark('arrow', 'arrowlong', 170, 14, (p, w) => {
  p.box(0, 6.4, w - 10, 1.2);
  p.poly(head(w, 7, 7), 1);
  p.box(0, 2, 1.2, 10);
});
mark('arrow', 'arrowlabel', 128, 22, (p, w) => {
  p.type('SIGNAL FLOW', 0, 0, 8, { track: 0.2 });
  p.poly([[0, 14], [w - 22, 14], [w - 22, 8], [w - 8, 22 - 5], [w - 8, 17], [0, 17]].slice(0, 2).concat([[w - 11, 14], [w - 20, 5], [w - 14, 5], [w - 2, 17], [0, 17]]), 1);
  p.box(0, 20, 30, 1);
});
mark('arrow', 'arrowturn', 54, 62, (p, w) => p.poly([[0, 62], [0, 22], [10, 12], [32, 12], [32, 0], [w, 18.5], [32, 37], [32, 25], [16, 25], [13, 28], [13, 62]], 1));
mark('arrow', 'arrowpair', 70, 36, (p, w, h) => {
  const one = [[0, 7], [46, 7], [46, 0], [w, 15], [0, 15]];
  p.poly(one, 0);
  p.poly(one.map(([x, y]) => [w - x, h - y]), 1);
});
mark('arrow', 'arrowstack', 40, 70, (p) => {
  [[40, 0, 12], [32, 21, 9], [24, 38, 6.5], [16, 51, 4.5]].forEach(([w, y, t], i) => p.poly([[20 - w / 2, y + w / 2], [20, y], [20 + w / 2, y + w / 2], [20 + w / 2, y + w / 2 + t], [20, y + t], [20 - w / 2, y + w / 2 + t]], [1, 0, 0, 2][i]));
});
mark('arrow', 'arrowplate', 46, 60, (p, w, h) => p.cut([{ poly: chamfered(0, 0, w, h, 9, 0) }, { poly: [[23, 9], [37, 25], [28, 25], [28, 44], [18, 44], [18, 25], [9, 25]] }, [9, 49, 28, 3]], 0));
mark('arrow', 'arrowkink', 150, 44, (p, w, h) => {
  p.line([[0, 3], [70, 3], [104, 37], [w - 12, 37]], 6, 0);
  p.line([[0, 11.5], [66, 11.5], [90, 35.5]], 1.6, 2);
  p.poly([[w - 14, 30], [w, 37], [w - 14, h]], 1);
});
mark('arrow', 'arrowtick', 26, 40, (p) => {
  p.poly([[0, 0], [10, 0], [26, 20], [10, 40], [0, 40], [16, 20]], 1);
});

// Points of interest.
mark('point', 'cross', 60, 60, (p, w) => {
  p.box(0, 29.5, w, 1);
  p.box(29.5, 0, 1, w);
});
mark('point', 'crossgap', 36, 36, (p) => {
  for (const [x, y, w, h] of [[0, 17, 12, 2], [24, 17, 12, 2], [17, 0, 2, 12], [17, 24, 2, 12]]) p.box(x, y, w, h);
  p.box(16.5, 16.5, 3, 3, 1);
});
mark('point', 'register', 56, 56, (p, w) => {
  p.ring(28, 28, 19, 1.4);
  p.box(0, 27.4, w, 1.2);
  p.box(27.4, 0, 1.2, w);
  p.wedge(28, 28, 12, 0, 0.25);
  p.wedge(28, 28, 12, 0.5, 0.75);
});
mark('point', 'roundel', 48, 48, (p) => {
  p.ring(24, 24, 24, 7, 2);
  p.ring(24, 24, 15.6, 3.4, 0);
  p.disc(24, 24, 10.6, 1);
});
mark('point', 'quarter', 44, 44, (p) => {
  p.ring(22, 22, 22, 2);
  p.wedge(22, 22, 17, 0, 0.25, 1);
  p.wedge(22, 22, 17, 0.5, 0.75, 1);
});
mark('point', 'brackets', 60, 44, (p, w, h) => {
  for (const [x, y, a, b] of [[0, 0, 1, 1], [w, 0, -1, 1], [w, h, -1, -1], [0, h, 1, -1]]) p.poly([[x, y], [x + a * 11, y], [x + a * 11, y + b * 1.6], [x + a * 1.6, y + b * 1.6], [x + a * 1.6, y + b * 11], [x, y + b * 11]]);
  p.box(w / 2 - 1.5, h / 2 - 1.5, 3, 3, 1);
});
mark('point', 'square', 12, 12, (p) => p.box(0, 0, 12, 12, 1));
mark('point', 'squareopen', 16, 16, (p) => p.frame(0, 0, 16, 16, 1.8));
mark('point', 'ring', 20, 20, (p) => p.ring(10, 10, 10, 2.2, 1));
mark('point', 'ringdot', 24, 24, (p) => {
  p.ring(12, 12, 12, 1.5);
  p.disc(12, 12, 2.4, 1);
});
mark('point', 'trio', 34, 8, (p) => [0, 13, 26].forEach((x, i) => p.box(x, 0, 8, 8, i)));
mark('point', 'four', 14, 14, (p) => [[0, 0], [9, 0], [0, 9], [9, 9]].forEach(([x, y]) => p.box(x, y, 5, 5)));
mark('point', 'tick', 120, 18, (p, w) => {
  // A dimension: two ends, a line between, the figure in a gap.
  p.box(0, 0, 1, 18);
  p.box(w - 1, 0, 1, 18);
  p.box(1, 8.5, 38, 1);
  p.box(w - 39, 8.5, 38, 1);
  p.poly([[1, 9], [8, 6], [8, 12]], 1);
  p.poly([[w - 1, 9], [w - 8, 6], [w - 8, 12]], 1);
  p.type('48.0', w / 2, 5.5, 7, { face: 'tiny', align: 'centre' });
});
mark('point', 'diamond', 26, 26, (p) => p.cut([{ poly: [[13, 0], [26, 13], [13, 26], [0, 13]] }, { poly: [[13, 4.4], [21.6, 13], [13, 21.6], [4.4, 13]] }], 0));
mark('point', 'target', 80, 80, (p, w) => {
  const c = w / 2;
  p.ring(c, c, 34, 1);
  p.ring(c, c, 25, 5, 1, 0.03, 0.22);
  p.ring(c, c, 25, 5, 1, 0.28, 0.47);
  p.ring(c, c, 25, 5, 1, 0.53, 0.72);
  p.ring(c, c, 25, 5, 1, 0.78, 0.97);
  p.disc(c, c, 3);
  for (const [x, y, a, b] of [[c - 0.5, 0, 1, 14], [c - 0.5, w - 14, 1, 14], [0, c - 0.5, 14, 1], [w - 14, c - 0.5, 14, 1]]) p.box(x, y, a, b);
});
mark('point', 'pluses', 52, 52, (p) => {
  for (let i = 0; i < 9; i++) {
    const [x, y] = [(i % 3) * 22 + 4, Math.floor(i / 3) * 22 + 4];
    p.box(x - 4, y - 0.7, 8, 1.4, i === 4 ? 1 : 0);
    p.box(x - 0.7, y - 4, 1.4, 8, i === 4 ? 1 : 0);
  }
});
mark('point', 'corner', 30, 30, (p) => {
  p.poly([[0, 0], [30, 0], [27.6, 2.4], [2.4, 2.4], [2.4, 27.6], [0, 30]]);
  p.box(6, 6, 4, 4, 1);
});
mark('point', 'pointer', 120, 40, (p, w) => {
  // A callout: a ring on the spot, a leader and the part's number.
  p.ring(7, 33, 7, 1.4, 1);
  p.disc(7, 33, 2, 1);
  p.line([[11.6, 28], [30, 9.6], [w, 9.6]], 1);
  p.type('PART 07-B', 36, 0, 6.4, { face: 'tiny' });
  p.print('SEE SHEET 4', 36, 13.4, 60, 4, { ragged: true });
});

mark('point', 'spur', 40, 40, (p) => {
  p.poly([[0, 0], [16, 0], [0, 16]], 1);
  p.box(0, 20, 3, 20);
  p.box(20, 0, 20, 3);
  p.box(6, 37, 3, 3, 2);
  p.box(37, 6, 3, 3, 2);
});
mark('point', 'azimuth', 100, 100, (p, w) => {
  const c = w / 2;
  for (let i = 0; i < 72; i++) p.ring(c, c, 50, i % 6 ? 4 : 8, i % 18 ? 0 : 1, (i - 0.1) / 72, (i + 0.1) / 72);
  p.ring(c, c, 36, 1, 0);
  p.ring(c, c, 30, 6, 2, 0, 0.18);
  p.poly([[c, 6], [c + 4, 14], [c - 4, 14]].map(([x, y]) => [x, y + 5]), 1);
  p.box(c - 5, c - 0.5, 10, 1);
  p.box(c - 0.5, c - 5, 1, 10);
});

// Plates and outlines.
mark('panel', 'plate', 120, 60, (p, w, h) => p.poly(chamfered(0, 0, w, h, 0, 20, 0, 0)));
mark('panel', 'plateopen', 120, 60, (p, w, h) => p.line(chamfered(0.6, 0.6, w - 1.2, h - 1.2, 0, 20, 0, 8), 1.2, 0, true));
mark('panel', 'tab', 90, 14, (p, w, h) => {
  p.poly([[0, 0], [w, 0], [w - h, h], [h, h]], 0);
});
mark('panel', 'stepped', 160, 72, (p, w, h) => {
  // A plate with a bite out of its edge, and a thin one following it.
  p.poly([[12, 0], [90, 0], [102, 12], [w, 12], [w, h - 22], [w - 14, h - 8], [40, h - 8], [28, h - 20], [0, h - 20], [0, 12]], 0);
  p.line([[0, h - 14.6], [25.6, h - 14.6], [37.6, h - 2.6], [w - 11.6, h - 2.6], [w - 3, h - 11.2]], 1.4, 1);
});
mark('panel', 'window', 96, 64, (p, w, h) => p.cut([{ poly: chamfered(0, 0, w, h, 12, 0) }, { poly: chamfered(6, 12, w - 12, h - 18, 6, 0) }, [16, 4.6, 24, 2.6], [w - 14, 4.6, 8, 2.6]], 0));
mark('panel', 'track', 190, 60, (p, w) => {
  // Three conductors taking a bend together.
  [0, 7, 14].forEach((d, i) => p.line([[0, 4 + d], [70 - d * 0.42, 4 + d], [105 - d * 0.42, 39 + d], [w - 16 + d * 0.4, 39 + d]], i ? 1.4 : 3.4, [1, 0, 2][i]));
  p.ring(w - 6, 39, 6, 2.2, 1);
  p.disc(w - 7, 53, 2.4, 2);
  p.box(0, 24, 26, 1.4);
});
mark('panel', 'numberplate', 74, 34, (p, w, h) => {
  p.cut([{ poly: chamfered(0, 0, w, h, 0, 9, 0, 9) }, { type: '08', face: 'wide', x: w / 2, y: 8, size: 18, align: 'centre' }], 0);
});
mark('panel', 'nameplate', 150, 30, (p, w, h) => {
  p.line(chamfered(0.6, 0.6, w - 1.2, h - 1.2, 6, 0), 1.2, 0, true);
  p.poly([[1.2, 6], [6, 1.2], [20, 1.2], [20, h - 1.2], [1.2, h - 1.2]], 1);
  p.box(20, 1.2, 6, h - 2.4, 2);
  p.type('UNIT 3', 34, 6, 9, { track: 0.12 });
  p.print('LOWER REGISTER ASSEMBLY', 34, 20, 110, 4, { ragged: true });
});
mark('panel', 'shard', 80, 80, (p, w) => {
  p.poly([[0, 0], [w, 0], [0, w]].map(([x, y]) => [x, y]).slice(0, 2).concat([[w - 24, 24], [24, 24], [24, w - 24], [0, w]]), 0);
  p.poly([[30, 30], [w - 34, 30], [30, w - 34]], 1);
  p.poly([[w - 18, 30], [w - 12, 30], [30, w - 12], [30, w - 18]], 2);
});
mark('panel', 'fins', 100, 40, (p, w, h) => {
  for (let i = 0; i < 5; i++) p.poly([[i * 18, h], [i * 18 + 22 - i * 1.5 - 6, h - (16 - i * 1.5)], [i * 18 + 16 - i * 1.5, 0], [i * 18 + 28 - i * 3, 0], [i * 18 + 28 - i * 3, h - 18 + i * 1.5], [i * 18 + 12 - i, h]].slice(1).concat([[i * 18, h]]), i === 4 ? 1 : 0);
});
mark('panel', 'halfframe', 130, 80, (p, w, h) => {
  p.line([[0.6, 34], [0.6, 14], [14, 0.6], [w - 40, 0.6]], 1.2, 0);
  p.line([[w - 0.6, h - 34], [w - 0.6, h - 14], [w - 14, h - 0.6], [40, h - 0.6]], 1.2, 0);
  p.poly([[w - 36, 0], [w, 0], [w, 5], [w - 31, 5]], 1);
  p.poly([[0, h - 5], [31, h - 5], [36, h], [0, h]], 2);
});

// Data.
const bars = (p, seed, x, y, w, h, thin, ink = 0) => {
  const next = chance(seed);
  let at = 0;
  while (at < w - thin * 0.5) {
    const t = Math.min(thin * (1 + Math.floor(next() * next() * 4)), w - at);
    p.box(x + at, y, t, h, ink);
    at += t + thin * (1 + Math.floor(next() * 2.4));
  }
};
const cells = (p, x, y, across, down, size, seen, inkOf = () => 0) => {
  for (let r = 0; r < down; r++) {
    // A run of full cells is one box, so that no hairline shows between them.
    for (let c = 0; c < across; c++) {
      if (!seen(c, r)) continue;
      const ink = inkOf(c, r);
      let n = 1;
      while (c + n < across && seen(c + n, r) && inkOf(c + n, r) === ink) n++;
      p.box(x + c * size, y + r * size, n * size, size, ink);
      c += n - 1;
    }
  }
};
mark('data', 'barcode', 100, 44, (p, w) => {
  bars(p, 11, 0, 0, w, 34, 1.3);
  p.print('4 096 0117 8', 0, 38, w, 5);
});
mark('data', 'barcodetall', 34, 130, (p, w, h) => {
  const next = chance(5);
  for (let y = 0; y < h - 1.4;) {
    const t = Math.min(h - y, 1.4 * (1 + Math.floor(next() * next() * 4)));
    p.box(0, y, w - 8, t);
    y += t + 1.4 * (1 + Math.floor(next() * 2.4));
  }
  p.box(w - 5, 0, 5, 26, 1);
  p.box(w - 5, 30, 5, 5, 2);
});
mark('data', 'matrix', 63, 63, (p) => {
  // Square cells that say nothing.
  const next = chance(23);
  const grid = Array.from({ length: 21 * 21 }, () => next() < 0.47);
  const eye = (c, r) => c < 7 && r > 13;
  cells(p, 0, 0, 21, 21, 3, (c, r) => {
    if (c === 0 || r === 20) return true;
    if (eye(c, r)) return (c === 6 || r === 14 ? false : c > 1 && c < 5 && r > 15 && r < 19);
    if (r === 0) return c % 2 === 0;
    if (c === 20) return r % 2 === 0;
    return grid[r * 21 + c];
  }, (c, r) => (eye(c, r) && c > 1 && c < 5 && r > 15 && r < 19 ? 1 : 0));
});
mark('data', 'matrixsmall', 30, 30, (p) => {
  const next = chance(41);
  const grid = Array.from({ length: 36 }, () => next() < 0.55);
  cells(p, 0, 0, 6, 6, 5, (c, r) => c === 0 || r === 5 || (c === 5 && r % 2) || grid[r * 6 + c], (c, r) => (c > 3 && r < 2 ? 1 : c > 3 && r === 4 ? 2 : 0));
});
mark('data', 'checker', 60, 30, (p) => cells(p, 0, 0, 8, 4, 7.5, (c, r) => (c + r) % 2 === 0));
mark('data', 'checkfade', 120, 40, (p) => {
  // A chequer that falls apart to the right.
  const next = chance(8);
  cells(p, 0, 0, 24, 8, 5, (c, r) => (c + r) % 2 === 0 && next() > (c / 24) ** 1.6, (c) => (c > 17 ? 1 : c > 12 ? 2 : 0));
});
mark('data', 'dots', 84, 60, (p) => {
  for (let i = 0; i < 88; i++) {
    const [c, r] = [i % 11, Math.floor(i / 11)];
    if (c + (7 - r) > 1) p.box(c * 8.1, r * 8.2, 2.4, 2.4, c > 8 && r < 2 ? 1 : 0);
  }
});
mark('data', 'dotsfade', 140, 50, (p) => {
  for (let c = 0; c < 20; c++) for (let r = 0; r < 7; r++) p.disc(3.5 + c * 7, 4 + r * 7, 3.3 * (1 - c / 21));
});
mark('data', 'ruler', 200, 20, (p, w) => {
  p.box(0, 0, w, 1);
  for (let i = 0; i <= 40; i++) p.box(i * ((w - 1) / 40), 0, 1, i % 10 === 0 ? 11 : i % 5 === 0 ? 8 : 4, i % 10 ? 0 : 1);
  ['20', '200', '2K', '20K'].forEach((t, i) => p.type(t, 4 + i * 49.75, 14, 6, { face: 'tiny' }));
});
mark('data', 'rulertall', 26, 150, (p, w, h) => {
  p.box(0, 0, 1, h);
  for (let i = 0; i <= 30; i++) p.box(0, i * ((h - 1) / 30), i % 5 ? 5 : 10, 1, i % 5 ? 0 : 1);
  for (let i = 0; i < 6; i++) p.type(i ? `-${i * 6}` : '0', 12, 3 + i * ((h - 1) / 6), 5, { face: 'tiny' });
});
mark('data', 'table', 120, 62, (p, w) => {
  const rows = [['BAND', 'HZ', 'DB', 'OK'], ['SUB', '31.5', '-3.0', 'NO'], ['LOW', '125', '-1.5', 'YES'], ['MID', '1000', '0.0', 'YES'], ['TOP', '8000', '-6.0', 'YES'], ['AIR', '16000', '-12', 'MAYBE']];
  rows.forEach((row, r) => {
    row.forEach((cell, c) => p.type(cell, [0, 34, 64, 92][c], 3 + r * 10.4, 5, { face: 'tiny' }, r === 1 && c === 3 ? 1 : 0));
    p.box(0, r * 10.4, w, r < 2 ? 1 : 0.5);
  });
});
mark('data', 'paragraph', 130, 42, (p, w) => p.print(PRINT.long, 0, 0, w, 3.6, { most: 10 }));
mark('data', 'greeked', 90, 44, (p, w) => {
  // A paragraph too small to read, as printers show one: a bar a line.
  p.box(0, 0, 38, 5, 1);
  p.box(42, 0, 12, 5, 2);
  [1, 0.94, 0.98, 0.9, 1, 0.56].forEach((s, i) => p.box(0, 11 + i * 6, w * s, 2.4));
});
mark('data', 'levels', 130, 50, (p, w, h) => {
  const next = chance(3);
  for (let i = 0; i < 26; i++) {
    const t = i / 25;
    const v = 0.16 + 0.8 * Math.exp(-(((t - 0.16) / 0.17) ** 2)) + 0.36 * Math.exp(-(((t - 0.62) / 0.2) ** 2)) * (0.6 + 0.7 * next());
    const n = Math.max(1, Math.min(10, Math.round(v * 10)));
    for (let k = 0; k < n; k++) p.box(i * 5.04, h - 4 - k * 5.1, 3.6, 3.7, k > 7 ? 1 : k > 4 ? 2 : 0);
  }
});
mark('data', 'steps', 160, 18, (p, w, h) => {
  // A calibration strip: ten patches, each with less of it inked.
  for (let i = 0; i < 10; i++) {
    const x = i * 16;
    if (i === 9) p.frame(x, 0, 16, h, 1);
    else if (!i) p.box(x, 0, 16, h, 1);
    else for (let k = 0; k < 8; k++) p.box(x + k * 2, 0, 2 * (1 - i / 9.4), h, i > 4 ? 2 : 0);
  }
});
mark('data', 'dial', 90, 56, (p) => {
  for (let i = 0; i <= 20; i++) {
    const a = ((i / 20) * 0.5 - 0.5) * TAU;
    const [c, d] = [Math.cos(a), Math.sin(a)];
    const from = i % 5 ? 38 : 34;
    p.line([[45 + c * from, 46 + d * from], [45 + c * 44, 46 + d * 44]], i % 5 ? 0.9 : 1.8, i > 15 ? 1 : 0);
  }
  p.line([[45, 46], [66, 17]], 1.8, 1);
  p.disc(45, 46, 4);
  p.ring(45, 46, 31, 1.6, 2, 0.75, 0.94);
  p.type('VU', 45, 27, 6, { face: 'tiny', align: 'centre' });
});
mark('data', 'address', 110, 24, (p) => {
  p.cut([{ poly: [[9, 1], [17, 9], [9, 17], [1, 9]] }, { poly: [[9, 3.4], [14.6, 9], [9, 14.6], [3.4, 9]] }], 1);
  p.type('0.0117A8F', 24, 2, 5.4, { face: 'tiny', track: 0.08 });
  p.type('_=>', 92, 2, 5.4, { face: 'tiny' });
  p.type('3A1', 24, 11, 5.4, { face: 'tiny', track: 0.08 });
  p.type('5BF', 54, 11, 5.4, { face: 'tiny', track: 0.08 });
  p.type('001', 92, 11, 5.4, { face: 'tiny', track: 0.08 });
  for (const x of [24, 54, 92]) p.box(x, 19.4, 1, 4.6, 1);
});

// Emblems.
mark('emblem', 'kestrel', 120, 92, (p, w) => {
  const c = w / 2;
  const wing = [[c - 8, 40], [c - 30, 18], [0, 0], [6, 14], [18, 20], [12, 24], [22, 34], [31, 36], [26, 41], [c - 8, 66]];
  p.poly(wing);
  p.poly(mirrored(wing, c));
  p.poly([[c, 20], [c + 5, 26], [c + 5, 74], [c, 92], [c - 5, 74], [c - 5, 26]], 1);
  p.poly([[c - 9, 74], [c - 24, 60], [c - 24, 68], [c - 9, 84]], 2);
  p.poly(mirrored([[c - 9, 74], [c - 24, 60], [c - 24, 68], [c - 9, 84]], c), 2);
});
mark('emblem', 'keel', 84, 100, (p, w) => {
  const c = w / 2;
  p.cut([{ poly: [[10, 0], [w - 10, 0], [w, 10], [w, 62], [c, 100], [0, 62], [0, 10]] }, { poly: [[12.4, 5], [w - 12.4, 5], [w - 5, 12.4], [w - 5, 59.4], [c, 93.6], [5, 59.4], [5, 12.4]] }]);
  p.poly([[c - 26, 14], [c - 14, 14], [c - 2, 26], [c - 2, 82], [c - 14, 73], [c - 14, 34], [c - 26, 22]], 0);
  p.poly(mirrored([[c - 26, 14], [c - 14, 14], [c - 2, 26], [c - 2, 82], [c - 14, 73], [c - 14, 34], [c - 26, 22]], c), 1);
  p.box(10, 34, 13, 4, 2);
  p.box(10, 42, 13, 4, 2);
  p.box(w - 23, 34, 13, 4, 2);
  p.box(w - 23, 42, 13, 4, 2);
});
mark('emblem', 'anvil', 100, 84, (p, w) => {
  const c = w / 2;
  p.poly([[0, 0], [w, 0], [w - 22, 22], [c + 12, 22], [c + 12, 40], [c + 24, 52], [c - 24, 52], [c - 12, 40], [c - 12, 22], [22, 22]], 0);
  p.poly([[c - 30, 56], [c + 30, 56], [c + 26, 60], [c - 26, 60]], 1);
  p.poly([[c - 24, 62], [c + 24, 62], [c + 20, 66], [c - 20, 66]], 2);
  p.type('NO. 6 HEAVY', c, 74, 9, { align: 'centre', track: 0.12 });
});
mark('emblem', 'lantern', 80, 110, (p, w) => {
  const c = w / 2;
  p.poly([[c, 0], [c + 7, 12], [c, 24], [c - 7, 12]], 1);
  p.cut([{ poly: regular(c, 62, 40, 6) }, { poly: regular(c, 62, 33, 6) }], 0);
  for (const i of [0, 1, 2]) {
    const y = 44 + i * 13;
    const r = 10 + (i === 1 ? 10 : 4);
    p.poly([[c - r, y], [c + r, y], [c + r - 5, y + 8], [c - r + 5, y + 8]], i === 1 ? 1 : 0);
  }
  p.poly([[c - 20, 102], [c + 20, 102], [c + 12, 110], [c - 12, 110]], 2);
});
mark('emblem', 'pinwheel', 96, 96, (p) => {
  const blade = [[48, 44], [48, 0], [66, 0], [78, 12], [56, 34], [56, 44]];
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    p.poly(blade.map(([x, y]) => [48 + (x - 48) * Math.cos(a) - (y - 48) * Math.sin(a), 48 + (x - 48) * Math.sin(a) + (y - 48) * Math.cos(a)]), [0, 1, 0, 2][i]);
  }
});
mark('emblem', 'orbit', 110, 110, (p, w) => {
  const c = w / 2;
  p.ring(c, c, 55, 5, 0, 0.09, 0.41);
  p.ring(c, c, 55, 5, 0, 0.59, 0.91);
  p.ring(c, c, 46, 2.4, 2);
  const fin = [[c, 8], [c + 13, 34], [c + 5, 42], [c + 5, 68], [c + 13, 76], [c, 102], [c - 13, 76], [c - 5, 68], [c - 5, 42], [c - 13, 34]];
  p.poly(fin, 1);
  p.poly([[c - 38, c - 3.4], [c - 11, c - 3.4], [c - 11, c + 3.4], [c - 38, c + 3.4], [c - 34, c]], 0);
  p.poly([[c + 38, c - 3.4], [c + 11, c - 3.4], [c + 11, c + 3.4], [c + 38, c + 3.4], [c + 34, c]], 0);
});
mark('emblem', 'talon', 100, 90, (p, w) => {
  const claw = (x, y, s, ink) => p.poly([[x, y], [x + 14 * s, y], [x + 14 * s, y + 40 * s], [x - 12 * s, y + 66 * s], [x, y + 36 * s]], ink);
  claw(12, 0, 1, 0);
  claw(37, 8, 1.1, 1);
  claw(65, 0, 1, 0);
  p.poly([[86, 0], [w, 0], [w, 16], [86, 32]], 2);
  p.box(12, 84, 88, 6, 0);
});
mark('emblem', 'prow', 130, 70, (p, w) => {
  const c = w / 2;
  [[0, 0, 0], [20, 15, 1], [40, 30, 2]].forEach(([x, y, ink]) => {
    const wing = [[x, y], [x + 17, y], [c - 3, y + (c - 3 - x - 17) * 0.62], [c - 3, y + (c - 3 - x) * 0.62 + 0.6]];
    p.poly(wing, ink);
    p.poly(mirrored(wing, c), ink);
  });
  p.poly([[c, 46], [c + 6, 52], [c, 70], [c - 6, 52]], 0);
});

mark('emblem', 'mast', 90, 104, (p, w) => {
  const c = w / 2;
  p.ring(c, 40, 40, 4, 2, 0.12, 0.88);
  p.poly([[c - 5, 14], [c + 5, 14], [c + 5, 84], [c, 92], [c - 5, 84]], 0);
  for (const [y, r, ink] of [[24, 13, 1], [35, 20, 0], [46, 27, 1]]) {
    const yard = [[c - 7, y], [c - 7, y + 7], [c - 7 - r + 7, y + 7], [c - 7 - r, y]];
    p.poly(yard, ink);
    p.poly(mirrored(yard, c), ink);
  }
  p.fill('FOURTH BAND', 0, 95, w, { track: 0.5 });
});
mark('emblem', 'twofold', 110, 80, (p, w, h) => {
  // Two hooked shapes, each the other turned half round.
  const hook = [[0, 0], [62, 0], [62, 16], [46, 32], [46, 16], [16, 16], [16, 48], [30, 48], [30, 64], [16, 64], [0, 48]];
  p.poly(hook, 0);
  p.poly(hook.map(([x, y]) => [w - x, h - y]), 1);
  p.poly([[50, 34], [66, 34], [60, 46], [44, 46]], 2);
});

// Words.
const word = (name, text, w, more = null, options = {}) => {
  const size = w / measure(text, { face: 'wide', ...options, size: 1 });
  const h = size + (more ? more.room : 0);
  mark('word', name, w, h, (p) => {
    p.type(text, 0, 0, size, { face: 'wide', ...options }, more?.ink ?? 0);
    more?.draw(p, w, size);
  });
};
word('bass', 'BASS', 150, { room: 9, draw: (p, w, y) => p.print('LOWER REGISTER. HANDLE WITH BOTH HANDS.', 0, y + 5, w, 4, { most: 1 }) });
word('treble', 'TREBLE', 170);
word('signal', 'SIGNAL', 170, { room: 7, draw: (p, w, y) => { p.box(0, y + 4, w - 40, 3, 1); p.stripes(w - 36, y + 4, 36, 3, { step: 6 }, 1); } });
word('loud', 'LOUD', 140, null, { weight: 0.27 });
word('quiet', 'QUIET', 140, null, { weight: 0.08 });
word('mono', 'MonO', 130, { room: 0, ink: 1, draw: () => {} });
word('stereo', 'STEREO', 170, { room: 10, draw: (p, w, y) => { p.type('L', 0, y + 4, 6, { face: 'wide' }, 1); p.box(12, y + 6.4, w - 24, 1.2); p.type('R', w, y + 4, 6, { face: 'wide', align: 'right' }, 1); } });
word('decay', 'dECAy', 150, null, { weight: 0.15 });
word('peak', 'PEAK', 130, { room: 0, ink: 1, draw: () => {} });
word('gain', 'GAin', 120);
mark('word', 'bay', 146, 92, (p, w, h) => {
  // Big open figures over a floor of stripes.
  const size = 74;
  p.type('07', 0, 0, size, { face: 'block', outline: 2.4, lean: 0.16 });
  p.stripes(0, h - 10, 70, 10, { step: 8 }, 1);
  p.print('BAY SEVEN', 76, h - 10, w - 76, 4, { ragged: true });
  p.box(76, h - 2, w - 76, 2, 2);
});
mark('word', 'offair', 120, 30, (p, w, h) => {
  p.cut([{ poly: chamfered(0, 0, w, h, 8, 0) }, { type: 'OFF AIR', face: 'wide', weight: 0.24, x: w / 2, y: 9.5, size: 11, align: 'centre' }], 0);
});
mark('word', 'lowend', 150, 26, (p, w) => {
  const h = p.fill('LOW', 0, 0, 78, { face: 'wide' });
  p.cut([{ poly: chamfered(84, 0, w - 84, h, 0, 6, 0, 0) }, { type: 'END', face: 'wide', x: 84 + (w - 84) / 2, y: h * 0.23, size: h * 0.54, align: 'centre' }], 1);
  p.print('RATED BELOW 60 HZ', 0, h + 5, w, 5, { most: 1 });
});
mark('word', 'channel', 118, 60, (p, w) => {
  const size = p.fill('24', 0, 0, 78, { face: 'block' });
  p.type('CH', w, 0, 12, { face: 'wide', align: 'right' }, 1);
  p.print('LINE IN', 86, 18, 32, 4, { ragged: true, align: 'right' });
  p.box(84, 60 - 4, 34, 4, 1);
  p.box(84, 60 - 11, 34, 1);
  if (size < 60) p.box(0, 57, 78, 3);
});

export const DECALS = list;

// ---- packing ----

// Clear pixels round each mark, so that its neighbours do not bleed into it in the smaller
// copies of the texture (safe down to an eighth of the size).
const GAP = 8;
// The most pixels a mark is given along its longer side.
const MOST = 1400;
// Large marks are not given the whole of their size: a mark is packed at its natural size to
// this power, so the small ones still have pixels to be shown large with.
const EVENED = 0.6;

// Marks in rows, tallest first. Gives back where each lies, or null if they do not all fit.
function shelve(sizes, size) {
  const at = new Map();
  let [x, y, row] = [GAP, GAP, 0];
  for (const [name, w, h] of sizes) {
    if (x + w + GAP > size) [x, y, row] = [GAP, y + row + GAP * 2, 0];
    if (x + w + GAP > size || y + h + GAP > size) return null;
    at.set(name, [x, y, w, h]);
    x += w + GAP * 2;
    row = Math.max(row, h);
  }
  return at;
}

// Where each of the named marks goes on a square sheet, in pixels from its top left:
// `Map(name -> [x, y, w, h])`, as large as they will all go.
export function packDecals(names, size) {
  const sizesAt = (scale) => names.map((name) => {
    const { w, h } = DECALS[name];
    const own = scale * Math.sqrt(w * h) ** (EVENED - 1);
    const fit = Math.min(own, MOST / Math.max(w, h), (size - 2 * GAP) / Math.max(w, h));
    return [name, Math.max(1, Math.round(w * fit)), Math.max(1, Math.round(h * fit))];
  }).sort((a, b) => b[2] - a[2]);
  let [low, high] = [0.05, 400];
  let best = shelve(sizesAt(low), size);
  for (let i = 0; i < 24; i++) {
    const mid = Math.sqrt(low * high);
    const placed = shelve(sizesAt(mid), size);
    if (placed) [low, best] = [mid, placed];
    else high = mid;
  }
  return best;
}

// The named marks (all of them if none are named) on one square texture, `size` pixels a side.
// Red, green and blue are how much of the first, second and third ink covers a point, and
// alpha how much of any: read it through `inked`.
//
//   rect(name)     where it is on the texture: [u0, v0, u1, v1], bottom left and top right
//   aspect(name)   its width over its height
//   ofKind(kind)   the names of that kind that are on the sheet
export function createDecals({ names = Object.keys(DECALS), size = 2048 } = {}) {
  const known = [...new Set(names)].filter((name) => Object.hasOwn(DECALS, name));
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const placed = packDecals(known, size);
  for (const [name, [x, y, w, h]] of placed) {
    ctx.save();
    ctx.translate(x, y);
    DECALS[name].draw(ctx, w, h, ['#f00', '#0f0', '#00f']);
    ctx.restore();
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = NoColorSpace;
  // Multiplied by the cover, so that the inks fade out together at an edge and in the
  // smaller copies, with no dark rim.
  texture.premultiplyAlpha = true;
  texture.generateMipmaps = true;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.anisotropy = 4;
  return {
    texture,
    names: known,
    rect(name) {
      const [x, y, w, h] = placed.get(name);
      return [x / size, 1 - (y + h) / size, (x + w) / size, 1 - y / size];
    },
    aspect: (name) => DECALS[name].w / DECALS[name].h,
    ofKind: (kind) => known.filter((name) => DECALS[name].kind === kind),
    dispose: () => texture.dispose(),
  };
}

// A sample of the sheet as a colour and its opacity, not multiplied together. The colours are
// vec3 nodes; an ink left out is drawn as the first.
export function inked(sample, first, second = first, third = second) {
  const all = float(sample.r).add(sample.g).add(sample.b).max(1e-4);
  return vec4(first.mul(sample.r).add(second.mul(sample.g)).add(third.mul(sample.b)).div(all), sample.a);
}
