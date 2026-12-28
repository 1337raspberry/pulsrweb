// What an engineer rules round each stroke of the `afterimage` look, and its title.
import { PIECES } from './afterimage-strokes.js';
import { randomFrom } from '../lib/random.js';
import { createStamps } from './stamps.js';

// How thick a ruled line is, in heights.
const FINE = 0.0011;

// The scale the head is read against, the times along the stroke, and the title. `flies` is
// how far the loudest hair goes, `lasts` how many seconds the whole stroke is.
export function strokeNotes(stroke, laid, { flies, lasts, count }) {
  const [stamps, title] = [createStamps(), createStamps()];
  const random = randomFrom(3);
  const { onHead, wide, line, ways } = laid;
  const red = { tint: 2, map: onHead };
  const scale = flies + 0.03;
  const reach = wide * 1.02;
  stamps.line([scale, -reach], [scale, reach], 0.0013, red);
  for (let i = 0; i <= 48; i++) {
    const w = -wide + (i / 48) * 2 * wide;
    stamps.line([scale, w], [scale + (i % 8 ? (i % 4 ? 0.005 : 0.009) : 0.017), w], FINE, red);
  }
  // Lettering is never upside down, whichever way the stroke went.
  const flipped = Math.cos(laid.turn) < -0.2;
  ['50', '130', '340', '900', '2K3', '6K', '16K'].forEach((name, i) => {
    const w = -wide + (i / 6) * 2 * wide;
    const [x, y] = onHead([scale + 0.024, w]);
    stamps.text(name, { x, y: y - 0.0038, size: 0.0076, tint: 2, align: flipped ? 'right' : 'left' });
  });
  for (const side of [-1, 1]) stamps.line([-0.06, reach * 1.05 * side], [scale + 0.05, reach * 1.05 * side], FINE, red);
  for (const share of [0.25, 0.5, 0.75, 1]) for (let i = 0; i < 26; i++) stamps.bar(flies * share, -wide + (i / 26) * 2 * wide, 0.0009, 0.006, { ...red, alpha: 0.6 });
  for (let i = 1; i < 8; i++) {
    const k = Math.round((i / 8) * PIECES);
    const p = line[k];
    const n = [-ways[k][1], ways[k][0]];
    const [near, far] = [p[2] * 1.06 + 0.008, p[2] * 1.06 + 0.032];
    const at = [p[0] + n[0] * (far + 0.012), p[1] + n[1] * (far + 0.012)];
    if (Math.abs(at[0]) > 0.72 || Math.abs(at[1]) > 0.47 || line.some((q) => Math.hypot(at[0] - q[0], at[1] - q[1]) < q[2] + 0.012)) continue;
    stamps.line([p[0] + n[0] * near, p[1] + n[1] * near], [p[0] + n[0] * far, p[1] + n[1] * far], FINE, { tint: 2 });
    stamps.text(`-${((i / 8) * lasts).toFixed(1)} S`, { x: at[0], y: at[1] - 0.0036, size: 0.0074, align: 'centre' });
  }
  const [x, y] = stroke.title;
  const align = x > 0 ? 'right' : 'left';
  const from = (w) => (x > 0 ? x - w : x);
  title.pin(Math.sign(x), -1);
  const w = title.text('AFTERIMAGE', { x, y, size: 0.034, face: 'wide', align });
  title.bar(from(w), y - 0.014, w, 0.0024);
  title.text(`STROKE ${count + 1} OF 6 / ${stroke.name} / 72 HAIRS / NOT TO SCALE`, { x, y: y - 0.0285, size: 0.0072, align });
  title.text('INSPECTED WET. RESULTS MAY DRY.', { x, y: y - 0.0415, size: 0.0072, tint: 1, align });
  title.barcode(from(0.13), y - 0.064, 0.13, 0.014, random);
  title.hatch(x > 0 ? x - 0.21 : x + 0.14, y - 0.064, 0.07, 0.014, { stripe: 0.006, tint: 2 });
  for (const [u, v] of [[-0.735, 0.46], [0.735, 0.46], [-x, -0.464]]) title.register(u, v, 0.011);
  return { rules: stamps, title };
}
