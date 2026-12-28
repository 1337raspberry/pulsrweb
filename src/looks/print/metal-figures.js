// Hairlines, small rings and running figures set from ordinary code once a frame, for
// callouts that follow what they measure. For the flat pictures' page (print/print.js); all
// places are in heights of the picture.
import { abs, float, fract, floor, length, max, mix, smoothstep, texture, vec2, vec4 } from 'three/tsl';
import { letter } from './lettering.js';
import { sheetOf } from './print.js';

const GLYPHS = '0123456789.%-+:/ABCDEFGHIJKLMNOPQRSTUVWXYZ ';
// The figures' sheet: glyphs to a row, and a cell's size in its pixels.
const ROW = 11;
const CELL = [64, 80];
// How much of a cell's height a capital fills, and how wide a figure stands for its height.
const FILLS = 0.7;
const STEP = 0.74;

// `inks` are three colours: a line's faint, its strong, and the figures'.
export function createFigures(page, { inks, order = 12, lines = 48, rings = 12, figures = 160 }) {
  const rows = Math.ceil(GLYPHS.length / ROW);
  const sheet = sheetOf((ctx) => {
    ctx.fillStyle = '#f00';
    [...GLYPHS].forEach((glyph, i) => letter(ctx, glyph, { x: ((i % ROW) + 0.5) * CELL[0], y: (Math.floor(i / ROW) + 0.5 + FILLS / 2) * CELL[1], size: CELL[1] * FILLS, face: 'tiny', align: 'centre' }));
  });
  sheet.fit(CELL[0] * ROW, CELL[1] * rows);
  const drawn = [
    page.marks(lines, { order, colour: (m) => vec4(mix(inks[0], inks[1], m.a.x), m.a.y) }),
    page.marks(rings, {
      order,
      colour: (m) => {
        const w = page.px.mul(0.6);
        const r = length(m.from);
        const edge = smoothstep(w, w.mul(2), abs(r.sub(m.size.x.mul(0.5).sub(w.mul(2))))).oneMinus();
        // Broken in four, and turning as it is told.
        const about = fract(m.from.y.atan(m.from.x).div(Math.PI * 2).add(m.a.y).mul(4));
        const broken = smoothstep(0.1, 0.12, abs(about.sub(0.5)));
        return vec4(inks[1], max(edge.mul(broken), smoothstep(page.px.mul(1.4), page.px.mul(2.4), r).oneMinus()).mul(m.a.x));
      },
    }),
    page.marks(figures, {
      order,
      colour: (m) => {
        const cell = vec2(m.a.x.mod(ROW), float(rows - 1).sub(floor(m.a.x.div(ROW).add(0.001))));
        return vec4(mix(inks[2], inks[0], m.a.y), texture(sheet.texture, m.at.add(cell).div(vec2(ROW, rows))).r);
      },
    }),
  ];
  const [line, ring, figure] = drawn;
  const counts = [0, 0, 0];
  let px = 0.001;
  const snap = (v) => (Math.floor(v / px) + 0.5) * px;
  return {
    meshes: drawn.map((each) => each.mesh),
    // Starts a frame, with the size of a pixel in heights.
    begin(pixel) {
      px = pixel;
      counts.fill(0);
    },
    line(points, strong = 1, seen = 1) {
      for (let i = 0; i < points.length - 1; i++) {
        const [[x0, y0], [x1, y1]] = [points[i].map(snap), points[i + 1].map(snap)];
        if (counts[0] >= lines) return;
        line.set(counts[0]++, { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: Math.hypot(x1 - x0, y1 - y0) + px, h: px, turn: Math.atan2(y1 - y0, x1 - x0), a: [strong, seen, 0, 0] });
      }
    },
    ring(x, y, across, seen = 1, turn = 0) {
      if (counts[1] < rings) ring.set(counts[1]++, { x: snap(x), y: snap(y), w: across, h: across, a: [seen, turn, 0, 0] });
    },
    // `size` is a capital's height; gives back the width.
    say(text, x, y, size, faint = 0) {
      const high = size / FILLS;
      const step = Math.max(Math.round((size * STEP) / px), 1) * px;
      [...text].forEach((glyph, k) => {
        if (counts[2] >= figures || glyph === ' ') return;
        figure.set(counts[2]++, { x: snap(x + (k + 0.5) * step), y: snap(y + size / 2), w: (high * CELL[0]) / CELL[1], h: high, a: [Math.max(0, GLYPHS.indexOf(glyph)), faint, 0, 0] });
      });
      return text.length * step;
    },
    end() {
      drawn.forEach((each, i) => each.count(counts[i]));
    },
    dispose: () => sheet.dispose(),
  };
}
