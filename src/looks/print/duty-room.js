// What the control-room pictures share: a full-page sheet of still lettering and rules, figures
// that are set afresh every frame, boxes with their corners cut, and the tones a picture is set in.
//
// Tones go by number: 0 the main one, 1 the hot one, 2 the calm one, 3 the small print's, and
// 4 the ground, for lettering cut out of something solid.
import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace } from 'three/webgpu';
import { abs, clamp, float, max, mix, texture, vec2, vec4 } from 'three/tsl';
import { sheetOf } from './print.js';
import { letter, measure } from './lettering.js';
import { DECALS } from './decals.js';

// The still sheet is drawn at the screen's own size, up to this many pixels high.
const FINEST = 2000;
// How long a frame may be kept painting one, in milliseconds.
const PAINTS = 3;
// Room left round each letter on the sheet of letters, as a share of the height of a capital.
const ROOM = 0.12;
const FOOT = 0.2; // the same under it, for a comma's tail
const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.,:;-+/()[]<>%#!?=';

// How sure a point `d` outside an edge is covered, `px` one pixel: hard, with one pixel's softening.
export const cover = (d, px) => clamp(float(0.5).sub(d.div(px)), 0, 1);
// A line `w` wide just inside the edge `d`.
export const rim = (d, w, px) => cover(abs(d.add(float(w).mul(0.5))).sub(float(w).mul(0.5)), px);
// How far outside a box a point is, its corners cut at 45 degrees by `cuts` (a vec4 node, or four
// numbers): [top right, bottom right, bottom left, top left], in heights.
export function cutBox(q, hw, hh, cuts) {
  const [w, h] = [float(hw), float(hh)];
  const cut = Array.isArray(cuts) ? cuts.map((n) => float(n)) : [cuts.x, cuts.y, cuts.z, cuts.w];
  let d = max(abs(q.x).sub(w), abs(q.y).sub(h));
  [[1, 1], [1, -1], [-1, -1], [-1, 1]].forEach(([sx, sy], i) => {
    d = max(d, q.x.mul(sx).add(q.y.mul(sy)).sub(w.add(h).sub(cut[i])).mul(Math.SQRT1_2));
  });
  return d;
}

// How much a layout made for a picture `wide` heights across is scaled to fit one `aspect` across.
export const fitOf = (aspect, wide) => Math.min(1, aspect / wide);

// The tones of a picture as nodes, by number. `alarm` (a node, 0 to 1) turns the picture inside out: the
// ground goes hot and everything on it the ground's own colour. `lit` is how much brighter than
// itself a tone is drawn on a dark ground, for a filter to spill; on paper nothing is lit.
export function tonesOf(c, { alarm = float(0), lit = 1, inks = [c.stops[0], c.stops[1], c.stops[2], c.ink] } = {}) {
  const strength = mix(float(lit), float(1), c.light);
  const ground = mix(c.background, c.stops[1], alarm);
  const tones = [...inks.map((ink) => mix(ink.mul(strength), c.background, alarm)), ground];
  const pick = (n) => {
    let out = tones[4];
    for (let i = 3; i >= 0; i--) out = n.lessThan(i + 0.5).select(tones[i], out);
    return out;
  };
  return { main: tones[0], hot: tones[1], calm: tones[2], note: tones[3], ground, pick };
}

// Still lettering and rules over the whole page, painted afresh when its size changes: a little in
// every frame, so that a large page never holds one up, and shown once all of it is there.
// `draw(pen, half, aspect)` works in heights from the page's middle, y up, already scaled to fit;
// `half` is how far the page's side edges are from the middle in those units. The pen's three
// inks are the sheet's red, green and blue, read back by `at(p)`. `wideOf(aspect)` is how wide
// the layout is.
export function createStill(c, page, draw, wideOf = () => 0.01) {
  let aspect = 1.5;
  let waiting = []; // strokes not painted yet, in order
  let next = 0;
  const sheet = sheetOf((ctx, w, h) => {
    const fit = fitOf(aspect, wideOf(aspect));
    const k = fit * h;
    const X = (x) => w / 2 + x * k;
    const Y = (y) => h / 2 - y * k;
    const thin = Math.max(1, h / 980);
    const inks = ['#f00', '#0f0', '#00f'];
    waiting = [];
    next = 0;
    const later = (stroke) => { waiting.push(stroke); return pen; };
    const run = (points) => { ctx.beginPath(); points.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](X(x), Y(y))); };
    const pen = {
      thin: thin / k,
      ink: (n, strength = 1) => later(() => { ctx.fillStyle = inks[n]; ctx.strokeStyle = inks[n]; ctx.globalAlpha = strength; }),
      box: (x, y, bw, bh) => later(() => ctx.fillRect(Math.round(X(x)), Math.round(Y(y + bh)), Math.max(thin, Math.round(bw * k)), Math.max(thin, Math.round(bh * k)))),
      line: (points, width = 1) => later(() => { ctx.lineWidth = width * thin; run(points); ctx.stroke(); }),
      loop: (points, width = 1) => later(() => { ctx.lineWidth = width * thin; run(points); ctx.closePath(); ctx.stroke(); }),
      shape: (points) => later(() => { run(points); ctx.closePath(); ctx.fill(); }),
      // Clears a stretch of all three inks.
      wipe: (x, y, bw, bh) => later(() => { ctx.save(); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.fillStyle = '#000'; ctx.fillRect(X(x), Y(y + bh), bw * k, bh * k); ctx.restore(); }),
      disc: (x, y, r) => later(() => { ctx.beginPath(); ctx.arc(X(x), Y(y), r * k, 0, Math.PI * 2); ctx.fill(); }),
      cross: (x, y, r, width = 1) => pen.line([[x - r, y], [x + r, y]], width).line([[x, y - r], [x, y + r]], width),
      hatch: (x, y, bw, bh, step) => later(() => {
        ctx.save();
        ctx.beginPath();
        ctx.rect(X(x), Y(y + bh), bw * k, bh * k);
        ctx.clip();
        for (let at = -bh; at < bw; at += step) {
          run([[x + at, y], [x + at + step / 2, y], [x + at + step / 2 + bh, y + bh], [x + at + bh, y + bh]]);
          ctx.fill();
        }
        ctx.restore();
      }),
      // `most` is the widest it may come out; anything longer is set smaller. Gives its width.
      text(what, { x, y, size, turn = 0, most = Infinity, face = 'tight', ...rest }) {
        const natural = measure(what, { size, face, ...rest });
        const share = Math.min(1, most / natural);
        later(() => {
          ctx.save();
          ctx.translate(X(x), Y(y));
          ctx.rotate(-turn);
          letter(ctx, what, { face, ...rest, x: 0, y: 0, size: size * share * k });
          ctx.restore();
        });
        return natural * share;
      },
      // One of the small printed marks, `high` tall, its bottom left at (x, y). Gives its width.
      decal(name, x, y, high, order = [0, 1, 2]) {
        const { w: dw, h: dh, draw: paint } = DECALS[name];
        later(() => {
          ctx.save();
          ctx.translate(X(x), Y(y + high));
          paint(ctx, (high * k * dw) / dh, high * k, order.map((n) => inks[n]));
          ctx.restore();
        });
        return (high * dw) / dh;
      },
    };
    later(() => {
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'lighter';
    });
    draw(pen, aspect / fit / 2, aspect);
  });
  return {
    at: (p) => texture(sheet.texture, vec2(p.x.div(page.aspect), p.y).add(0.5)).rgb,
    frame() {
      const { x, y } = c.resolution.value;
      if (x < 2 || y < 2) return;
      aspect = x / y;
      const high = Math.min(y, FINEST);
      if (sheet.fit(high * aspect, high) || next >= waiting.length) return;
      const until = performance.now() + PAINTS;
      while (next < waiting.length && performance.now() < until) waiting[next++]();
      if (next < waiting.length) return;
      waiting = [];
      next = 0;
      sheet.texture.needsUpdate = true;
    },
    dispose: sheet.dispose,
  };
}

// Lettering set afresh every frame: `begin(fit)`, then `text(what, { x, y, size, face, tone, align,
// lit, most, turn })` for each line, then `end()`. `faces` names the faces it can be set in: each
// the options lettering.js takes, with `cap` how many pixels high its capitals are kept and
// `glyphs` which letters. `turn` leans a whole line about its own middle.
export function createFigures(c, page, most, { order = 5, depth = 0, sheet: side = 2048, faces, tones }) {
  const canvas = document.createElement('canvas');
  canvas.width = side;
  canvas.height = side;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, side, side);
  ctx.fillStyle = '#fff';
  const cells = new Map();
  let [x, y] = [0, 0];
  for (const [name, { cap = 80, glyphs = GLYPHS, ...own }] of Object.entries(faces)) {
    const room = Math.ceil(cap * ROOM);
    const h = Math.ceil(cap * (1 + ROOM + FOOT));
    x = 0;
    const alone = measure('H', { size: 1, ...own });
    for (const ch of glyphs) {
      const w = Math.ceil(measure(ch, { size: cap, ...own })) + room * 2;
      if (x + w > side) { x = 0; y += h; }
      letter(ctx, ch, { x: x + room, y: y + room + cap, size: cap, ...own });
      cells.set(name + ch, {
        rect: [x / side, 1 - (y + h) / side, (x + w) / side, 1 - y / side], w: w / cap, h: h / cap, room: room / cap,
        on: measure(`${ch}H`, { size: 1, ...own }) - alone,
      });
      x += w;
    }
    y += h;
  }
  const sheet = new CanvasTexture(canvas);
  sheet.colorSpace = NoColorSpace;
  sheet.minFilter = LinearMipmapLinearFilter;
  sheet.magFilter = LinearFilter;
  sheet.anisotropy = 4;
  const marks = page.marks(most, {
    order, depth,
    colour: (q) => vec4(tones.pick(q.b.x), texture(sheet, mix(q.a.xy, q.a.zw, q.at)).r.mul(q.b.y)),
  });
  let n = 0;
  let k = 1;
  const advance = (face, ch) => cells.get(face + ch)?.on ?? 0.42;
  const widthOf = (what, face) => { let sum = 0; for (const ch of what) sum += advance(face, ch); return sum; };
  return {
    mesh: marks.mesh,
    begin(fit = 1) { n = 0; k = fit; },
    // The width of a line for a size of 1.
    widthOf,
    text(what, { x: from, y: base, size, face, tone = 0, align = 'left', lit = 1, most: widest = Infinity, turn = 0 }) {
      const natural = widthOf(what, face);
      const set = Math.min(size, widest / Math.max(natural, 1e-6));
      const wide = natural * set;
      const start = align === 'center' ? from - wide / 2 : align === 'right' ? from - wide : from;
      const [mx, my] = [start + wide / 2, base + set / 2];
      const [s, co] = [Math.sin(turn), Math.cos(turn)];
      let at = start;
      for (const ch of what) {
        const cell = cells.get(face + ch);
        if (cell && n < most) {
          const [w, h] = [cell.w * set, cell.h * set];
          const [dx, dy] = [at - cell.room * set + w / 2 - mx, base - FOOT * set + h / 2 - my];
          marks.set(n++, { x: (mx + dx * co - dy * s) * k, y: (my + dx * s + dy * co) * k, w: w * k, h: h * k, turn, a: cell.rect, b: [tone, lit, 0, 0] });
        }
        at += advance(face, ch) * set;
      }
      return wide;
    },
    end() { marks.count(n); },
    dispose: () => sheet.dispose(),
  };
}
