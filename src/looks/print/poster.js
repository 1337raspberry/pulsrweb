// What the poster looks share on top of print/print.js: tracks that carry the sound round 45
// degree corners, plates with their corners cut, and a pen for the art that stands still.
//
// Everything is in heights, as in print/print.js: the middle of the picture is the origin, y up.
import { abs, clamp, float, floor, fract, int, max, min, mix, mod, select, texture, vec2, vec4 } from 'three/tsl';
import { DECALS } from './decals.js';
import { letter } from './lettering.js';
import { sheetOf } from './print.js';

// How much of a pixel something covers, from how far outside its edge the pixel's middle is.
export const cover = (d, px) => clamp(float(0.5).sub(d.div(px)), 0, 1);

// How far outside a box with cut corners `p` is. `half` is half its size and `cuts` how much
// is cut from each corner: top left, top right, bottom right, bottom left.
export function plateAt(p, half, cuts) {
  const cut = select(p.x.lessThan(0), select(p.y.greaterThan(0), cuts.x, cuts.w), select(p.y.greaterThan(0), cuts.y, cuts.z));
  const q = abs(p).sub(half);
  return max(max(q.x, q.y), q.x.add(q.y).add(cut).mul(Math.SQRT1_2));
}

// Which part of a track a pixel of one of its straight pieces shows. `from` is the pixel in heights
// from the piece's middle, along it and to its left; `piece` is (from, long, start, end) as
// `piecesOf` gives them, and `reach` what it was given. Gives `s`, how much sound has gone by
// there, and `within`: whether the pixel belongs to this piece at all. Pieces lap over each
// other by `lap` pixels.
export function alongPiece(from, piece, reach, px, lap = float(0.7)) {
  const x = from.x.add(piece.y.mul(0.5)).toVar();
  const within = x.sub(from.y.mul(piece.z)).greaterThan(px.mul(lap).negate())
    .and(x.sub(piece.y).sub(from.y.mul(piece.w)).lessThan(px.mul(lap)));
  const before = abs(piece.z).mul(reach);
  const run = max(piece.y.sub(before).sub(abs(piece.w).mul(reach)), 0);
  return { s: piece.x.add(clamp(x.sub(before), 0, run)), within };
}

// How far out one edge stood `back` (int) rows ago, 0 to 1, by `band` (a float, a whole
// number), in `steps` even steps. What is dying away is held in blocks a few rows long, no two
// alike, each as wide as the row it began with, so that a tail is cut and not ruled; a row
// that is louder than that stands out at once. Rows further back than `shown` are silent.
const BLOCK = 9;
export function heldIn(ears, { keeps, steps, shown }) {
  return (band, back) => {
    const row = ears.cuts.sub(float(back)).add(BLOCK * 64).toVar();
    const block = floor(row.div(BLOCK));
    const split = floor(fract(mod(block, 512).mul(0.7548777).add(band.mul(0.5698403))).mul(BLOCK - 3)).add(2);
    const into = row.sub(block.mul(BLOCK));
    const began = into.sub(select(into.greaterThanEqual(split), split, float(0)));
    const own = ears.step(int(band.add(0.5)), back).toVar();
    const first = ears.step(int(band.add(0.5)), int(float(back).add(began)).min(keeps));
    const level = select(own.greaterThan(first.add(0.06)), own, max(first, own));
    return select(float(back).greaterThan(shown), float(0), clamp(floor(level.mul(steps).add(0.5)).div(steps), 0, 1));
  };
}

// The sound along an edge as blocks, one to a row, that step from width to width by 45
// degree cuts, steeper only where a step is higher than a block is long. `widthOf(back)`
// gives how far out the row `back` (int) rows ago stands, `cell` is a block's length and `head` how
// many blocks long the live one always is, so that it shows in full on the frame it is
// heard. Gives how far out the edge is at `s` as x, and as y how steeply it changes there.
export function stepped(s, { cell, head, phase, widthOf, keeps }) {
  const b = s.div(cell).sub(phase).sub(head).toVar();
  const at = floor(b.add(0.5)).max(0).toVar();
  const before = widthOf(int(at).min(keeps)).toVar();
  const after = widthOf(int(at).add(1).min(keeps)).toVar();
  const by = after.sub(before).toVar();
  const run = min(abs(by), cell.mul(0.98)).max(1e-5).toVar();
  const t = b.sub(at).mul(cell).div(run).add(0.5).toVar();
  const steep = select(t.greaterThan(0).and(t.lessThan(1)), abs(by).div(run), float(0));
  return vec2(mix(before, after, clamp(t, 0, 1)), steep);
}

// A pen for a canvas, working in heights with y up. `hair` is one CSS pixel.
export function penOn(ctx, w, h, ratio) {
  const hair = ratio / h;
  const snap = (v, middle) => (Math.round(v * h + middle) - middle) / h;
  const X = (x) => snap(x, w / 2);
  const Y = (y) => snap(-y, h / 2);
  ctx.setTransform(h, 0, 0, h, w / 2, h / 2);
  const trace = (points, close) => {
    ctx.beginPath();
    points.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](x, -y));
    if (close) ctx.closePath();
  };
  // A box from its bottom left, with its corners cut as `plateAt` has them.
  const outline = (x, y, wide, tall, cuts = []) => {
    const [a = 0, b = 0, c = 0, d = 0] = cuts;
    const [l, r, t, u] = [X(x), X(x + wide), -Y(y + tall), -Y(y)];
    const all = [[l, t - a], [l + a, t], [r - b, t], [r, t - b], [r, u + c], [r - c, u], [l + d, u], [l, u + d]];
    return all.filter((p, i) => i === 0 || p[0] !== all[i - 1][0] || p[1] !== all[i - 1][1]);
  };
  const pen = {
    ctx, hair, aspect: w / h,
    ink(colour, much = 1) {
      ctx.fillStyle = colour;
      ctx.strokeStyle = colour;
      ctx.globalAlpha = much;
      return pen;
    },
    shape(points) { trace(points, true); ctx.fill(); },
    line(points, wide = hair, close = false) { trace(points, close); ctx.lineWidth = wide; ctx.lineJoin = 'miter'; ctx.stroke(); },
    box(x, y, wide, tall, cuts) { trace(outline(x, y, wide, tall, cuts), true); ctx.fill(); },
    frame(x, y, wide, tall, cuts, line = hair) { pen.line(outline(x + hair / 2, y + hair / 2, wide - hair, tall - hair, cuts), line, true); },
    disc(x, y, r) { ctx.beginPath(); ctx.arc(x, -y, r, 0, Math.PI * 2); ctx.fill(); },
    ring(x, y, r, line = hair, from = 0, to = Math.PI * 2) { ctx.beginPath(); ctx.arc(x, -y, r, -to, -from); ctx.lineWidth = line; ctx.stroke(); },
    // The tiny ones, by their middle.
    dot(x, y, size = 0.005) { ctx.fillRect(X(x - size / 2), Y(y + size / 2), Math.max(1, Math.round(size * h)) / h, Math.max(1, Math.round(size * h)) / h); },
    dash(x, y, wide = 0.012, tall = hair) { ctx.fillRect(X(x - wide / 2), Y(y + tall / 2), wide, tall); },
    cross(x, y, r) { pen.dash(x, y, r * 2, hair); pen.dash(x, y, hair, r * 2); },
    ex(x, y, r) { pen.line([[x - r, y - r], [x + r, y + r]]); pen.line([[x - r, y + r], [x + r, y - r]]); },
    target(x, y, r) { pen.ring(x, y, r); pen.disc(x, y, hair * 1.3); },
    corner(x, y, r, sx = 1, sy = 1) { pen.line([[x + r * sx, y], [x, y], [x, y - r * sy]]); },
    flag(x, y, size) { pen.shape([[x, y], [x + size, y], [x + size, y - size * 0.7], [x + size * 0.45, y - size * 0.7], [x, y - size * 0.25]]); },
    dots(x, y, across, down, gap, r = hair) { for (let i = 0; i < across; i++) for (let j = 0; j < down; j++) if (i + (down - j) > 3) pen.dot(x + i * gap, y - j * gap, r); },
    hatch(x, y, wide, tall, gap, line = hair) {
      ctx.save();
      trace(outline(x, y, wide, tall), true);
      ctx.clip();
      for (let at = x - tall; at < x + wide; at += gap) pen.line([[at, y], [at + tall, y + tall]], line);
      ctx.restore();
    },
    // Lettering from the left end of its baseline; `turn` in quarters of a turn to the left.
    text(words, x, y, size, { turn = 0, ...rest } = {}) {
      ctx.save();
      ctx.translate(X(x), Y(y));
      ctx.rotate((-turn * Math.PI) / 2);
      const wide = letter(ctx, words, { x: 0, y: 0, size, face: 'tiny', ...rest });
      ctx.restore();
      return wide;
    },
    // A mark off the decal sheet from its top left, `tall` high.
    decal(name, x, y, tall, inks, turn = 0) {
      const { w, h, draw: paint } = DECALS[name];
      const size = tall / h;
      ctx.save();
      ctx.globalAlpha = 1;
      ctx.translate(X(x), Y(y));
      ctx.rotate((-turn * Math.PI) / 2);
      ctx.scale(size, size);
      paint(ctx, w, h, inks);
      ctx.restore();
    },
    checks(x, y, across, down, size) { for (let i = 0; i < across; i++) for (let j = 0; j < down; j++) if ((i + j) % 2 === 0) ctx.fillRect(x + i * size, -y + j * size, size, size); },
    ruler(x, y, many, gap, wide) { for (let i = 0; i < many; i++) pen.dash(x + wide / 2, y - i * gap, i % 5 ? wide * 0.6 : wide); },
  };
  return pen;
}

// The four inks a canvas of still art is drawn with: what is drawn is which ink, and the
// colours are put in as the picture is drawn, so another palette needs no new canvas.
export const FIRST = '#ff0000';
export const SECOND = '#00ff00';
export const THIRD = '#0000ff';
export const FOURTH = '#000000';

// A layer of still art over the whole picture. `draw(pen)` draws it, again when the picture
// changes size; `inks` are the four colours. Call `fit()` once a frame.
export function artOn(c, page, draw, { inks, order = 1, depth = 0 }) {
  const sheet = sheetOf((ctx, w, h) => {
    ctx.save();
    draw(penOn(ctx, w, h, c.pixelRatio.value ?? 1));
    ctx.restore();
  }, { mipmaps: false });
  const mesh = page.sheet((p) => {
    const read = texture(sheet.texture, p.div(vec2(page.aspect, 1)).add(0.5)).toVar();
    // The canvas arrives multiplied by its cover: what is covered and none of the three is the fourth.
    const rest = max(read.a.sub(read.r).sub(read.g).sub(read.b), 0);
    const all = inks[0].mul(read.r).add(inks[1].mul(read.g)).add(inks[2].mul(read.b)).add(inks[3].mul(rest));
    return vec4(all.div(max(read.a, 1e-4)), read.a);
  }, { order, depth, transparent: true });
  return { mesh, fit: () => sheet.fit(c.resolution.value.x, c.resolution.value.y), dispose: () => sheet.dispose() };
}
