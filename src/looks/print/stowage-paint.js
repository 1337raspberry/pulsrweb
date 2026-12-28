// What is painted in the `stowage` yard: the sides, ends and roofs of its containers, and the
// ground before the loading edge. Each is drawn flat on a canvas and laid on its face by the
// shader. Red is what is printed on a thing, green a second colour and blue a shade of the
// thing's own.
import { DECALS } from './decals.js';
import { letter, measure } from './lettering.js';
import { BANDS, CELL } from './stowage-yard.js';

const [PRINT, SECOND, SHADE] = ['#ff0000', '#00ff00', '#0000ff'];

// The containers' sheet: a row for each of its paint jobs, a side, an end and a roof across.
export const JOBS = [
  { name: 'SUB-BASS', number: '07', decal: 'highbass' },
  { name: 'SUBS', number: '40', decal: 'handsoff' },
  { name: 'LOOSE FLANGERS', number: '16', decal: 'caution' },
  { name: 'DRY MIX', number: '03', decal: 'lifthere' },
  { name: 'HEADROOM', number: '12', decal: 'nostep' },
  { name: 'SPARE PHASE', number: '88', decal: 'keepclear' },
];
export const ROW = 256;
// Where each face begins and ends across the sheet, as a share of its width.
export const FACES = { side: [0, 0.5], end: [0.5, 0.75], roof: [0.75, 1] };
export const WIDE = 2048;

const fill = (ctx, colour, x, y, w, h) => {
  ctx.fillStyle = colour;
  ctx.fillRect(x, y, w, h);
};
// One of the kit's marks in one ink, as large as fits a box, in the middle of it.
function decal(ctx, name, x, y, wide, tall, ink) {
  const { w, h, draw } = DECALS[name];
  const scale = Math.min(wide / w, tall / h);
  ctx.save();
  ctx.translate(x + (wide - w * scale) / 2, y + (tall - h * scale) / 2);
  draw(ctx, w * scale, h * scale, [ink, ink, ink]);
  ctx.restore();
}
function hazard(ctx, colour, x, y, w, h, step) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = colour;
  for (let at = x - h; at < x + w + h; at += step) {
    ctx.beginPath();
    [[at, y + h], [at + step / 2, y + h], [at + step / 2 + h, y], [at + h, y]].forEach(([px, py], i) => ctx[i ? 'lineTo' : 'moveTo'](px, py));
    ctx.fill();
  }
  ctx.restore();
}
// The frame round a face, with the cast corners a crane takes hold of.
function framed(ctx, w, h, corner) {
  const edge = 9;
  for (const [x, y, wide, tall] of [[0, 0, w, edge], [0, h - edge, w, edge], [0, 0, edge, h], [w - edge, 0, edge, h]]) fill(ctx, SHADE, x, y, wide, tall);
  for (const x of [0, w - corner]) {
    for (const y of [0, h - corner]) {
      fill(ctx, PRINT, x, y, corner, corner);
      ctx.clearRect(x + corner * 0.3, y + corner * 0.36, corner * 0.4, corner * 0.28);
    }
  }
}

// Marks for the lids of single boxes, in a last row of the sheet, a square each.
export const LIDS = ['arrowstack', 'loudtri', 'cross', 'nostepmark', 'quarter', 'shock', 'pinwheel', 'arrowplate'];

export function paintContainers(ctx) {
  LIDS.forEach((name, i) => decal(ctx, name, i * ROW + 34, JOBS.length * ROW + 34, ROW - 68, ROW - 68, PRINT));
  JOBS.forEach(({ name, number, decal: mark }, i) => {
    const y = i * ROW;
    ctx.save();
    ctx.translate(0, y);
    // The side: ribs, the name, a mark and a hazard band at one end.
    let w = WIDE * 0.5;
    for (let x = 24; x < w - 20; x += 26) fill(ctx, SHADE, x, 20, 9, ROW - 40);
    const drawn = { size: 104, face: 'tight', weight: 0.21, stencil: true };
    const long = Math.min(measure(name, drawn), 600);
    ctx.save();
    ctx.translate(62, 160);
    ctx.scale(long / measure(name, drawn), 1);
    ctx.fillStyle = PRINT;
    letter(ctx, name, drawn);
    ctx.restore();
    ctx.fillStyle = PRINT;
    letter(ctx, `PULSR ${number}4 1${number} 0`, { x: 62, y: 208, size: 24, face: 'tight', track: 0.1 });
    decal(ctx, mark, 700, 60, 210, 136, PRINT);
    hazard(ctx, PRINT, w - 92, 34, 56, ROW - 68, 44);
    framed(ctx, w, ROW, 34);
    // The end: two doors, their bars and the number.
    ctx.translate(w, 0);
    w = WIDE * 0.25;
    fill(ctx, SHADE, w / 2 - 4, 0, 8, ROW);
    // The right-hand door's bars stop short, below the number.
    for (const [x, from] of [[70, 18], [150, 18], [w - 158, 122], [w - 78, 122]]) fill(ctx, PRINT, x, from, 8, ROW - 18 - from);
    for (const x of [50, 130, w - 178, w - 98]) fill(ctx, PRINT, x, 160, 48, 14);
    ctx.fillStyle = PRINT;
    letter(ctx, number, { x: w * 0.75 - 2, y: 104, size: 58, face: 'block', align: 'centre' });
    decal(ctx, 'loudtri', 86, 40, 60, 66, PRINT);
    framed(ctx, w, ROW, 34);
    // The roof: ribs across it and the number as large as it goes.
    ctx.translate(w, 0);
    for (let x = 26; x < w - 20; x += 40) fill(ctx, SHADE, x, 16, 12, ROW - 32);
    ctx.fillStyle = PRINT;
    letter(ctx, number, { x: w * 0.5, y: 208, size: 160, face: 'block', align: 'centre' });
    framed(ctx, w, ROW, 34);
    ctx.restore();
  });
}

// The ground before the loading edge: how far out from it is painted, in heights, and canvas
// pixels to a height.
export const APRON = 0.8;
export const FINE = 1100;

export function paintApron(ctx, w) {
  const to = (v) => v * FINE;
  hazard(ctx, SECOND, 0, to(0.028), w, to(0.04), to(0.05));
  for (let i = 0; i < BANDS; i++) {
    ctx.fillStyle = PRINT;
    letter(ctx, String(i + 1).padStart(2, '0'), { x: to((i + 0.5) * CELL), y: to(0.122), size: to(0.03), face: 'tight', align: 'centre' });
  }
  const drawn = { size: to(0.255), face: 'tight', weight: 0.2 };
  ctx.save();
  ctx.translate(to(0.5), to(0.43));
  ctx.scale(to(0.78) / measure('LOADING', drawn), 1);
  ctx.fillStyle = PRINT;
  letter(ctx, 'LOADING', drawn);
  ctx.restore();
  fill(ctx, SECOND, to(0.02), to(0.475), w - to(0.04), to(0.006));
  ctx.fillStyle = SECOND;
  letter(ctx, '                NOTHING MATTERS', { x: to(0.6), y: to(0.522), size: to(0.024), face: 'tight', track: 0.08 });
  for (const [name, x, tall] of [['nostep', 0.72, 0.09], ['target', 1.05, 0.1], ['chevrons', 1.25, 0.08]]) decal(ctx, name, to(x), to(0.56), to(0.3), to(tall), SECOND);
}
