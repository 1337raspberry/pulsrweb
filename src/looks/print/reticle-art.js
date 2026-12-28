// What stands still on the `reticle` sheet: the frame, the words and the figures of an engraved
// certificate, drawn once on a canvas in four inks (see `artOn` in poster.js).
import { DECALS } from './decals.js';
import { FIRST, FOURTH, SECOND } from './poster.js';

// How far in from both sides the plates keep.
export const MARGIN = 0.07;
// The plates of clean paper the words stand on, in heights: how far in from the left edge (from
// the right one if below 0) and from the top, with how much is cut from each corner: top left, top right, bottom right, bottom left.
export const CARTOUCHES = [
  { left: MARGIN, top: 0.07, wide: 0.525, tall: 0.166, cuts: [0, 0.03, 0.03, 0] },
  { left: MARGIN, top: 0.806, wide: 0.4, tall: 0.124, cuts: [0, 0.03, 0, 0] },
  { left: -0.39, top: 0.836, wide: 0.32, tall: 0.094, cuts: [0.03, 0, 0, 0], onlyWide: true },
];

// A plaited band along a line from (x, y): `many` strands of waves `tall` high, one wave each
// `wave` heights. `down` runs it downwards.
function plait(pen, x, y, long, { many = 4, tall = 0.011, wave = 0.034, down = false } = {}) {
  const steps = Math.ceil((long / wave) * 14);
  for (let i = 0; i < many; i++) {
    const points = [];
    for (let j = 0; j <= steps; j++) {
      const along = (j / steps) * long;
      const turn = (along / wave + i / many) * Math.PI * 2;
      const off = Math.sin(turn) * tall * (0.72 + 0.28 * Math.cos(turn * 0.5 + i));
      points.push(down ? [x + off, y - along] : [x + along, y + off]);
    }
    pen.line(points, pen.hair * 0.8);
  }
}

export function drawArt(pen) {
  const [e, t] = [pen.aspect / 2, 0.5];
  const small = Math.min(1, pen.aspect);
  const m = 0.032;
  const decal = (name, x, y, tall, inks) => pen.decal(name, x, y, tall, inks);
  const wide = (name, tall) => (DECALS[name].w / DECALS[name].h) * tall;

  // The frame: a plait between two rules on all four sides, with cut corners.
  pen.ink(FIRST, 0.85);
  plait(pen, -e + 0.075, t - m, 2 * e - 0.15);
  plait(pen, -e + 0.075, -t + m, 2 * e - 0.15);
  plait(pen, -e + m, t - 0.075, 2 * t - 0.15, { down: true });
  plait(pen, e - m, t - 0.075, 2 * t - 0.15, { down: true });
  pen.ink(FOURTH, 0.9);
  const cut = 0.045;
  for (const inset of [0.0125, 0.0505]) pen.frame(-e + inset, -t + inset, 2 * (e - inset), 2 * (t - inset), Array(4).fill(cut - inset * 0.55));
  pen.ink(SECOND);
  for (const x of [-1, 1]) for (const y of [-1, 1]) {
    pen.ring(x * (e - m), y * (t - m), 0.0085, pen.hair * 1.3);
    pen.disc(x * (e - m), y * (t - m), 0.0035);
  }

  // The words, from the top left.
  const l = -e + 0.085;
  const title = 0.052 * small;
  pen.ink(FOURTH).text('RETICLE', l, t - 0.085 - title, title, { face: 'wide', weight: 0.13 });
  pen.text('SWORN BEARER TO PAY OUTER LIMIT OF VIOLENCE', l, t - 0.112 - title, 0.0088);
  pen.text('NON TRANSFERRABLE ON PENALTY OF MASS CORONAL EXCURSION', l, t - 0.1265 - title, 0.0088);
  pen.ink(SECOND).text('NO. 0117 048', l, t - 0.158 - title, 0.0135, { face: 'tight', track: 0.12 });
  pen.ink(FIRST).box(l, t - 0.172 - title, 0.2 * small, pen.hair);

  // The value, at the foot on the left.
  pen.ink(FOURTH).text('10', l, -t + 0.085, 0.082 * small, { face: 'wide', outline: pen.hair * 1.2, weight: 0.2 });
  pen.ink(SECOND).text('DB', l + 0.245 * small, -t + 0.085, 0.03 * small, { face: 'wide' });
  pen.ink(FOURTH).text('TEN DECIBELS', l + 0.245 * small, -t + 0.097 + 0.03 * small, 0.0088);

  // Down the right and along the foot, where the lines thin out.
  if (pen.aspect > 1.2) {
    const x = e - 0.375;
    decal('mast', e - 0.082 - wide('mast', 0.068), -t + 0.153, 0.068, [FOURTH, SECOND, FIRST]);
    decal('greeked', x + 0.022, -t + 0.148, 0.026, [FIRST, FOURTH, SECOND]);
    pen.ink(SECOND).text('SIGNED IN HASTE', x, -t + 0.083, 0.0088);
    pen.ink(FOURTH, 0.8).box(x, -t + 0.099, 0.17, pen.hair);
    pen.ink(FOURTH, 1).line([[x + 0.1, -t + 0.105], [x + 0.112, -t + 0.128], [x + 0.108, -t + 0.1], [x + 0.126, -t + 0.122], [x + 0.13, -t + 0.104], [x + 0.166, -t + 0.112]], pen.hair * 1.2);
  }
}
