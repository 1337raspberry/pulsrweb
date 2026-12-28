// The posters of `flyposted`: a dozen things somebody thought were worth a wall. Each is
// drawn at whatever size it is asked for, on black, in two inks and a metal: red is the first
// ink, green the second, and blue the staples it was put up with, as bright as they shine.
import { letter, measure } from './lettering.js';

const FIRST = '#f00';
const SECOND = '#0f0';

// `text` as wide as `share` of a poster `w` wide, no taller than `most`, stretched to fit where
// it is short. Gives its height.
function fill(ctx, text, w, y, share, most, { face = 'wide', ...more } = {}) {
  const wide = w * share;
  const size = Math.min(wide / measure(text, { face, size: 1, ...more }), most);
  const stretch = Math.min(wide / measure(text, { face, size, ...more }), 2.4);
  letter(ctx, text, { x: w / 2, y: y + size, size, face, stretch, align: 'centre', ...more });
  return size;
}
const small = (ctx, text, x, y, size, more = {}) => letter(ctx, text, { x, y, size, face: 'tight', track: 0.08, ...more });
function disc(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, Math.max(r, 0), 0, Math.PI * 2);
  ctx.fill();
}
function shape(ctx, ...points) {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.fill();
}

const POSTERS = [
  // Slips to tear off along the foot, some gone already.
  (ctx, w, h) => {
    fill(ctx, 'LOST', w, h * 0.05, 0.94, h * 0.36, { face: 'block' });
    ctx.fillStyle = SECOND;
    ctx.fillRect(0, h * 0.45, w, h * 0.19);
    ctx.fillStyle = FIRST;
    fill(ctx, 'ONE CHILD', w, h * 0.475, 0.92, h * 0.14, { face: 'tight' });
    small(ctx, 'LAST SEEN WITHIN EARLIER DIMENSIONS', w / 2, h * 0.71, h * 0.024, { align: 'centre' });
    for (let i = 0; i < 12; i++) {
      if (i === 3 || i === 7 || i === 8) continue;
      ctx.fillRect(((i + 1) * w) / 12 - w * 0.001, h * 0.78, w * 0.002, h * 0.22);
      ctx.save();
      ctx.translate(((i + 0.62) * w) / 12, h * 0.98);
      ctx.rotate(-Math.PI / 2);
      small(ctx, 'HEARD IT', 0, 0, h * 0.036);
      ctx.restore();
    }
  },
  // A sale.
  (ctx, w, h) => {
    ctx.fillStyle = SECOND;
    for (let i = 0; i < 36; i += 2) {
      const at = (k) => [w / 2 + Math.cos((k / 36) * Math.PI * 2) * w, h / 2 + Math.sin((k / 36) * Math.PI * 2) * w];
      shape(ctx, [w / 2, h / 2], at(i), at(i + 1));
    }
    ctx.fillStyle = FIRST;
    fill(ctx, 'EVERYTHING', w, h * 0.06, 0.94, h * 0.2, { face: 'tight' });
    fill(ctx, 'MUST GO', w, h * 0.27, 0.94, h * 0.2, { face: 'tight' });
    fill(ctx, 'DOOM', w, h * 0.5, 0.96, h * 0.42, { face: 'block' });
  },
  // A test chart for ears.
  (ctx, w, h) => {
    ['B', 'A S', 'S L I N', 'E I S N O', 'T A F E E L I', 'N G I T I S A P L A'].forEach((row, i) => {
      const size = h * [0.3, 0.17, 0.115, 0.078, 0.052, 0.034][i];
      letter(ctx, row, { x: w / 2, y: h * [0.35, 0.55, 0.69, 0.79, 0.865, 0.92][i], size, face: 'block', align: 'centre', track: 0.12 });
    });
    ctx.fillStyle = SECOND;
    ctx.fillRect(w * 0.06, h * 0.05, w * 0.2, h * 0.9);
    ctx.fillRect(w * 0.74, h * 0.05, w * 0.2, h * 0.9);
    ctx.fillStyle = FIRST;
    for (const x of [0.16, 0.84]) {
      ctx.save();
      ctx.translate(w * x + h * 0.04, h * 0.92);
      ctx.rotate(-Math.PI / 2);
      letter(ctx, x < 0.5 ? 'ABOLISH' : 'THE MONARCHY', { x: 0, y: 0, size: h * 0.085, face: 'tight' });
      ctx.restore();
    }
  },
  // A cat, not very well drawn, and what it answers to.
  (ctx, w, h) => {
    const [x, y, r] = [w * 0.27, h * 0.56, h * 0.27];
    ctx.fillStyle = SECOND;
    ctx.fillRect(0, 0, w * 0.54, h);
    ctx.fillStyle = FIRST;
    disc(ctx, x, y, r);
    shape(ctx, [x - r * 0.98, y - r * 0.1], [x - r * 0.92, y - r * 1.5], [x - r * 0.1, y - r * 0.95]);
    shape(ctx, [x + r * 0.98, y - r * 0.1], [x + r * 0.92, y - r * 1.5], [x + r * 0.1, y - r * 0.95]);
    ctx.globalCompositeOperation = 'source-over';
    for (const s of [-1, 1]) {
      ctx.fillStyle = SECOND;
      disc(ctx, x + s * r * 0.42, y - r * 0.12, r * 0.26);
      ctx.fillStyle = FIRST;
      ctx.fillRect(x + s * r * 0.42 - r * 0.05, y - r * 0.34, r * 0.1, r * 0.44);
      ctx.fillStyle = SECOND;
      for (const k of [-1, 0, 1]) shape(ctx, [x + s * r * 0.3, y + r * (0.42 + k * 0.05)], [x + s * r * 1.5, y + r * (0.36 + k * 0.24)], [x + s * r * 1.5, y + r * (0.39 + k * 0.24)]);
    }
    shape(ctx, [x - r * 0.12, y + r * 0.24], [x + r * 0.12, y + r * 0.24], [x, y + r * 0.4]);
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = FIRST;
    const beside = (text, y0, most, face) => {
      const size = Math.min((w * 0.4) / measure(text, { face, size: 1 }), most);
      letter(ctx, text, { x: w * 0.57, y: h * y0 + size, size, face, stretch: Math.min((w * 0.4) / measure(text, { face, size }), 2) });
    };
    beside('MISSING', 0.08, h * 0.2, 'wide');
    beside('ANSWERS', 0.32, h * 0.13, 'tight');
    beside('TO', 0.47, h * 0.13, 'tight');
    beside('CAT', 0.62, h * 0.3, 'block');
  },
  // Plain speaking.
  (ctx, w, h) => {
    ctx.fillStyle = SECOND;
    for (let i = 0; i < 13; i++) ctx.fillRect(0, (h * i) / 13, w, h * 0.012 * (1 + i * 0.38));
    ctx.fillStyle = FIRST;
    fill(ctx, 'SORRY', w, h * 0.08, 0.96, h * 0.42);
    fill(ctx, 'YOU SHOULD HAVE KNOWN', w, h * 0.6, 0.94, h * 0.13, { face: 'tight' });
    fill(ctx, 'I WAS LIKE THIS', w, h * 0.78, 0.94, h * 0.13, { face: 'tight' });
  },
  // An election.
  (ctx, w, h) => {
    ctx.fillStyle = SECOND;
    shape(ctx, [0, 0], [w * 0.62, 0], [w * 0.4, h], [0, h]);
    ctx.fillStyle = FIRST;
    for (let i = 0; i < 5; i++) {
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = i % 2 ? SECOND : FIRST;
      disc(ctx, w * 0.24, h * 0.5, h * (0.4 - i * 0.075));
    }
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = FIRST;
    const right = (text, y, size, face) => letter(ctx, text, { x: w * 0.96, y: h * y, size: h * size, face, align: 'right', stretch: Math.min((w * 0.4) / measure(text, { face, size: h * size }), 1.5) });
    right('VOTE', 0.33, 0.24, 'block');
    right('SUB', 0.64, 0.24, 'block');
    right('A LOWER VOICE', 0.76, 0.055, 'tight');
    right('IN HIGH PLACES', 0.84, 0.055, 'tight');
  },
  // Lessons.
  (ctx, w, h) => {
    fill(ctx, 'LEARN DRUMS', w, h * 0.07, 0.94, h * 0.25);
    ctx.fillStyle = SECOND;
    for (let i = 0; i < 4; i++) ctx.fillRect(0, h * (0.44 + i * 0.045), w, h * (0.004 + i * 0.005));
    ctx.fillStyle = FIRST;
    fill(ctx, 'ITS FUN', w, h * 0.66, 0.94, h * 0.17, { face: 'tight' });
    small(ctx, 'HIT THINGS HARD AND MAKE NOISE', w / 2, h * 0.93, h * 0.032, { align: 'centre' });
  },
  // Dots, from a long way back an ear.
  (ctx, w, h) => {
    ctx.fillStyle = SECOND;
    const step = h / 38;
    for (let j = 0; j < 39; j++) {
      for (let i = 0; i < Math.ceil(w / step) + 1; i++) {
        const [x, y] = [(i + (j % 2) / 2) * step, j * step];
        const d = Math.hypot((x - w / 2) / 1.3, y - h / 2) / h;
        disc(ctx, x, y, step * 0.62 * Math.abs(Math.cos(d * 13)) ** 0.8);
      }
    }
    ctx.fillStyle = FIRST;
    fill(ctx, 'EGALITE', w, h * 0.16, 0.95, h * 0.34, { face: 'block' });
    fill(ctx, 'FOR THEE AND ME', w, h * 0.66, 0.94, h * 0.16, { face: 'tight' });
  },
  // Pasted the wrong way up, on purpose.
  (ctx, w, h) => {
    ctx.save();
    ctx.translate(w, h);
    ctx.rotate(Math.PI);
    fill(ctx, 'THIS WAY UP', w, h * 0.1, 0.94, h * 0.24, { face: 'tight' });
    ctx.fillStyle = SECOND;
    for (const x of [0.24, 0.5, 0.76]) {
      shape(ctx, [w * x, h * 0.44], [w * x + h * 0.17, h * 0.66], [w * x - h * 0.17, h * 0.66]);
      ctx.fillRect(w * x - h * 0.07, h * 0.65, h * 0.14, h * 0.28);
    }
    ctx.restore();
  },
  // Outlines, thicker and thicker.
  (ctx, w, h) => {
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i === 4 ? FIRST : SECOND;
      const size = Math.min((w * 0.95) / measure('ALWAYS', { size: 1 }), h * 0.17);
      letter(ctx, 'ALWAYS', { x: w / 2, y: h * (0.2 + i * 0.19), size, align: 'centre', stretch: (w * 0.95) / measure('ALWAYS', { size }), weight: 0.05 + i * 0.05 });
    }
  },
  // A small ad on a very large sheet.
  (ctx, w, h) => {
    ctx.fillStyle = SECOND;
    ctx.fillRect(0, 0, w, h * 0.08);
    ctx.fillRect(0, h * 0.92, w, h * 0.08);
    ctx.fillStyle = FIRST;
    fill(ctx, 'FORCED', w, h * 0.16, 0.94, h * 0.26);
    fill(ctx, 'FEMINISATION', w, h * 0.5, 0.94, h * 0.26, { face: 'block' });
    small(ctx, 'WHY DID I WRITE THIS', w / 2, h * 0.86, h * 0.03, { align: 'centre' });
  },
  // The night itself.
  (ctx, w, h) => {
    ctx.fillStyle = SECOND;
    for (let k = -10; k < 26; k += 2) shape(ctx, [(k / 16) * w, 0], [((k + 1) / 16) * w, 0], [((k + 7) / 16) * w, h], [((k + 6) / 16) * w, h]);
    ctx.fillStyle = FIRST;
    fill(ctx, 'UNCLEAR', w, h * 0.07, 0.95, h * 0.33);
    fill(ctx, 'INSTRUCTIONS', w, h * 0.47, 0.94, h * 0.14, { face: 'tight' });
    fill(ctx, 'FOR ABORTION', w, h * 0.66, 0.95, h * 0.27, { face: 'block' });
  },
];

export const POSTER_COUNT = POSTERS.length;

// Staples: [across, down, how far turned], in shares of the poster.
const STAPLES = [[0.022, 0.04, 0.5], [0.978, 0.035, -0.7], [0.025, 0.955, -0.3], [0.975, 0.96, 0.9], [0.5, 0.022, 0.08], [0.33, 0.978, -0.12], [0.015, 0.47, 1.4], [0.982, 0.57, 1.75], [0.72, 0.028, 0.3]];

// Draws poster number `i` at `x`, `y`, `w` by `h` pixels, on black.
export function drawPoster(ctx, i, x, y, w, h) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.clip();
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = FIRST;
  POSTERS[i % POSTERS.length](ctx, w, h);
  for (const [u, v, turn] of STAPLES) {
    ctx.save();
    ctx.translate(w * u, h * v);
    ctx.rotate(turn + i);
    ctx.fillStyle = '#009';
    ctx.fillRect(-h * 0.015, -h * 0.0018, h * 0.03, h * 0.0036);
    ctx.fillStyle = '#006';
    ctx.fillRect(-h * 0.015, -h * 0.0018, h * 0.03, h * 0.0013);
    ctx.restore();
  }
  ctx.restore();
}
