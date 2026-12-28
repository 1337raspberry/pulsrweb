// The three machines in `manual`, a page each, as pieces drawn in isometric projection
// (print/isometric.js) and the ways they come apart. Lengths are in heights of the page.
//
// A machine is
//   bands    how many stretches of the spectrum it hears
//   pieces   { draw(pencil), at: [x, y] on the page (y up), band, kind, extra... }, back to front
//   pose(levels, out, back, tame)   where each piece has moved to, two numbers a piece, for
//            these levels; `tame` is what share of its way up it goes
//   rises(piece)   how far up a piece goes at the loudest
//   leads    lines from a piece's seat, which is on another, to where it has gone: { piece,
//            seat, from: [x, y] }
//   ghosts   the pieces whose earlier places are shown faintly
//   shown    for each band, the piece that stands for it in the list of parts
import { iso, rect, round } from './isometric.js';

const page = (x, y, z) => {
  const [u, v] = iso([x, y, z]);
  return [u, -v];
};
const placed = (points, x, y) => points.map(([a, b]) => [a + x, b + y]);
const box = (w, h, x = 0, y = 0, cut = 0) => placed(rect(w, h, cut), x, y);
const mixed = (a, b, t) => a + (b - a) * t;

// The first: a long gun of a thing lying along the y axis, its great end at the lower left. A
// slice of it for every band: a core, what is let into its top, a cover over that, a cap on
// the cover, a panel at the side and the panel's fittings.
function cannon() {
  const n = 22;
  const LIFT = 0.25;
  const DRAWN = 0.2;
  const pieces = [];
  const leads = [];
  const ghosts = [];
  const shown = [];
  const slices = Array.from({ length: n }, (_, i) => {
    const t = i / (n - 1);
    // Three bodies one after another, each smaller: the breech, the housing and the barrel.
    const step = i < 7 ? 0 : i < 14 ? 1 : 2;
    const w = [0.285, 0.2, 0.105][step] * (1 - 0.1 * ((i * 5) % 3)) + (i === 6 || i === 13 ? -0.03 : 0);
    const h = [0.215, 0.155, 0.09][step] * (1 - 0.08 * ((i * 7) % 3));
    return { i, l: mixed(0.066, 0.034, t), w, h, step };
  });
  const long = slices.reduce((sum, { l }) => sum + l, 0);
  let from = long / 2;
  for (const slice of slices) {
    slice.y = from - slice.l / 2;
    from -= slice.l;
  }
  // Far slices first: the far end is the treble's.
  for (const slice of [...slices].reverse()) {
    const { i, l, w, h, y } = slice;
    const cut = Math.min(w, h) * 0.2;
    const at = page(0, y, 0);
    const kind = (i * 3 + (i >> 2)) % 6;
    const [a, b] = [(w - cut * 1.6), l * 0.94];
    const z = h / 2;
    const add = (name, draw, lift, out) => {
      pieces.push({ draw, at, band: i, kind: name, lift, out });
      return pieces.length - 1;
    };
    const core = add('core', (p) => {
      p.solid('y', rect(w, h, cut), -l / 2, l / 2);
      p.mark('z', z, box(a * 0.9, b * 0.82), { closed: true, tone: 0.7 });
      p.mark('x', w / 2, box(l * 0.7, h * 0.4), { closed: true, tone: 0.6 });
      if (i === 0) {
        p.mark('y', l / 2, round(h * 0.4, 44), { closed: true, tone: 0.5, width: p.heavy });
        for (let k = 0; k < 3; k++) p.mark('y', l / 2, round(h * (0.31 - k * 0.09), 40), { closed: true, tone: 0.7 + k * 0.1 });
        for (let k = 0; k < 8; k++) p.mark('y', l / 2, placed(round(0.004, 10), Math.cos((k * Math.PI) / 4 + 0.39) * h * 0.45, Math.sin((k * Math.PI) / 4 + 0.39) * h * 0.45), { closed: true });
      }
    }, 0, 0);
    const inner = add('inner', (p) => {
      const size = Math.min(a, b * 1.6);
      if (kind % 3 === 0) for (let k = -2; k <= 2; k++) p.solid('z', box(a * 0.12, b * 0.7, a * k * 0.17), 0, 0.028);
      if (kind % 3 === 1) {
        p.solid('z', box(a * 0.8, b * 0.72, 0, 0, 0.004), 0, 0.01);
        p.solid('z', round(size * 0.24, 32), 0.01, 0.036, { smooth: true });
        p.solid('z', round(size * 0.1, 24), 0.036, 0.052, { smooth: true });
      }
      if (kind % 3 === 2) for (let k = 0; k < 6; k++) p.solid('z', box(a * 0.24, b * 0.3, a * ((k % 3) - 1) * 0.3, b * (k > 2 ? 0.2 : -0.2)), 0, 0.018 + (k % 2) * 0.012);
    }, 0.3, 0);
    const cover = add('cover', (p) => {
      const top = 0.018;
      p.solid('z', rect(a, b, 0.008), 0, top);
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) p.mark('z', top, placed(round(0.0028, 10), sx * (a / 2 - 0.009), sy * (b / 2 - 0.009)), { closed: true });
      if (kind === 0) for (let k = 0; k < 7; k++) p.mark('z', top, box(a * 0.06, b * 0.6, a * (k - 3) * 0.105), { closed: true, tone: 0.8 });
      if (kind === 1) p.mark('z', top, rect(a * 0.72, b * 0.62, 0.006), { closed: true });
      if (kind === 2) for (let k = -3; k <= 3; k++) p.mark('z', top, [[a * k * 0.1 - a * 0.05, -b * 0.3], [a * k * 0.1, -b * 0.3], [a * k * 0.1 + a * 0.05, b * 0.3], [a * k * 0.1, b * 0.3]], { closed: true, tone: 0.8 });
      if (kind === 3) p.mark('z', top, [[-a / 2, b * 0.1], [a * 0.05, b * 0.1], [a * 0.18, -b * 0.18], [a / 2, -b * 0.18]]);
      if (kind === 4) for (const s of [-1, 1]) p.mark('z', top, box(a * 0.3, b * 0.5, s * a * 0.2, 0, 0.004), { closed: true, tone: 0.45 });
      if (kind === 5) p.mark('z', top, round(Math.min(a, b) * 0.36, 32), { closed: true, tone: 0.5 });
    }, 0.68, 0);
    const cap = add('cap', (p) => {
      const size = Math.min(a, b);
      if (kind === 0 || kind === 3) for (const s of [-1, 1]) {
        p.solid('z', placed(round(size * 0.16, 20), s * a * 0.3, 0), 0, 0.014, { smooth: true });
        p.solid('z', placed(round(size * 0.08, 16), s * a * 0.3, 0), 0.014, 0.034, { smooth: true });
      }
      if (kind === 1) {
        for (const s of [-1, 1]) p.solid('z', box(0.008, 0.008, s * a * 0.22), 0, 0.018);
        p.solid('z', box(a * 0.5, 0.008), 0.018, 0.026);
      }
      if (kind === 2) {
        p.solid('z', box(a * 0.4, b * 0.5, 0, 0, 0.004), 0, 0.012);
        p.solid('x', placed(round(size * 0.24, 28), 0, 0.012 + size * 0.24), -a * 0.24, a * 0.24, { smooth: true });
        p.mark('x', a * 0.24, placed(round(size * 0.15, 24), 0, 0.012 + size * 0.24), { closed: true, tone: 0.85 });
      }
      if (kind === 4) p.solid('x', [[-b * 0.4, 0], [b * 0.4, 0], [b * 0.28, 0.05], [b * 0.02, 0.075]], -0.004, 0.004);
      if (kind === 5) for (let k = 0; k < 3; k++) p.solid('z', round(size * (0.36 - k * 0.09), 32), k * 0.011, (k + 1) * 0.011, { smooth: true });
    }, 1, 0);
    const side = add('side', (p) => {
      const [c, d] = [l * 0.92, h - cut * 1.6];
      p.solid('x', rect(c, d, 0.007), 0, 0.012, { tones: [0.2, 0.3] });
      if (i % 3 === 0) for (let k = 0; k < 4; k++) p.mark('x', 0.012, box(c * 0.56, d * 0.07, 0, d * (k - 1.5) * 0.17), { closed: true, tone: 0.85 });
      if (i % 3 === 1) p.mark('x', 0.012, round(Math.min(c, d) * 0.3, 28), { closed: true, tone: 0.7 });
      if (i % 3 === 2) p.mark('x', 0.012, rect(c * 0.6, d * 0.56, 0.005), { closed: true });
    }, 0, 0.66);
    const knob = add('knob', (p) => {
      if (i % 3 === 1) {
        p.solid('x', round(Math.min(l, h) * 0.2, 24), 0, 0.02, { smooth: true });
        p.solid('x', round(Math.min(l, h) * 0.1, 18), 0.02, 0.036, { smooth: true });
      } else for (const s of [-1, 1]) p.solid('x', placed(round(0.0055, 14), 0, s * h * 0.24), 0, 0.02, { smooth: true });
    }, 0, 1);
    const seat = page(0, y, z);
    for (const k of [inner, cover, cap]) pieces[k].at = seat;
    for (const k of [side, knob]) pieces[k].at = page(w / 2, y, 0);
    ghosts.push(cover, side);
    shown[i] = cover;
    slice.reach = 0.62 + 0.38 * Math.min(1, w / 0.28);
    for (const s of [-1, 1]) leads.push({ piece: cap, seat: core, from: page((s * a * 0.8) / 2, y, z) });
    leads.push({ piece: knob, seat: core, from: page(w / 2, y, 0) });
  }
  const [ox, oy] = page(1, 0, 0);
  // All together a slice is also pushed along the machine by what is heard to either side.
  return {
    bands: n, pieces, leads, ghosts, shown,
    rises: ({ band, lift }) => lift * LIFT * slices[band].reach,
    pose(levels, out, back, tame = 1) {
      let total = 0;
      for (let i = 0; i < n; i++) total += levels[i];
      let run = 0;
      const slid = slices.map((_, i) => {
        const here = run + levels[i] / 2;
        run += levels[i];
        return (here - total / 2) * 0.0125;
      });
      pieces.forEach(({ band, lift, out: side }, k) => {
        const level = levels[band] * slices[band].reach;
        const [sx, sy] = page(0, -slid[band], 0);
        out[k * 2] = sx + ox * side * DRAWN * level;
        out[k * 2 + 1] = sy + lift * LIFT * level * tame + oy * side * DRAWN * level;
      });
    },
  };
}

// The second: a loudspeaker, everything on one axis. The parts stand along it from the great
// ones at the upper left to the last washer, and each band opens the gap at its own part.
function driver() {
  const parts = [
    ['cap', 0.1, 0.03], ['bolts', 0.105, 0.016], ['plate', 0.165, 0.012], ['magnet', 0.158, 0.05], ['gasket', 0.12, 0.005], ['magnet', 0.158, 0.03], ['plate', 0.165, 0.012],
    ['bolts', 0.13, 0.016], ['basket', 0.19, 0.046], ['coil', 0.06, 0.055], ['spider', 0.125, 0.007], ['cone', 0.19, 0.05], ['gasket', 0.195, 0.006], ['dome', 0.07, 0.022],
    ['grille', 0.18, 0.008], ['ring', 0.2, 0.014], ['bolts', 0.17, 0.014], ['tweeter', 0.085, 0.022], ['coil', 0.034, 0.026], ['dome', 0.036, 0.014], ['washer', 0.03, 0.004], ['nut', 0.024, 0.014], ['washer', 0.022, 0.004], ['screw', 0.016, 0.06],
  ];
  const n = parts.length;
  const REST = 0.02;
  const OPENS = 0.05;
  // What share of the opening goes towards the bass end: there is more room at the other.
  const ANCHOR = 0.36;
  const draws = {
    cap(p, r, t) {
      p.solid('x', round(r, 56), 0, t, { smooth: true, taper: 0.86 });
      p.mark('x', t, round(r * 0.6, 40), { closed: true });
      for (let k = 0; k < 3; k++) p.mark('x', t, box(r * 0.8, r * 0.07, 0, r * (k - 1) * 0.22), { closed: true, tone: 0.8 });
    },
    plate(p, r, t) {
      p.ring('x', r, r * 0.3, 0, t);
      for (let k = 0; k < 6; k++) p.mark('x', t, placed(round(r * 0.045, 12), Math.cos((k * Math.PI) / 3) * r * 0.82, Math.sin((k * Math.PI) / 3) * r * 0.82), { closed: true, tone: 0.85 });
      p.mark('x', t, round(r * 0.66, 48), { closed: true });
    },
    magnet(p, r, t) {
      p.ring('x', r, r * 0.42, 0, t, { tones: [0.7, 0.34] });
      p.mark('x', t, round(r * 0.92, 56), { closed: true });
    },
    gasket(p, r, t) { p.ring('x', r, r * 0.86, 0, t, { open: true }); },
    ring(p, r, t) {
      p.ring('x', r, r * 0.84, 0, t, { open: true });
      p.mark('x', t, round(r * 0.92, 56), { closed: true });
    },
    washer(p, r, t) { p.ring('x', r, r * 0.45, 0, t); },
    bolts(p, r, t) {
      for (let k = 0; k < 6; k++) {
        const at = [Math.cos((k * Math.PI) / 3 + 0.5) * r, Math.sin((k * Math.PI) / 3 + 0.5) * r];
        p.solid('x', placed(round(0.0045, 12), ...at), -t * 1.6, 0, { smooth: true });
        p.solid('x', placed(round(0.0095, 6), ...at), 0, t * 0.6);
      }
    },
    basket(p, r, t) {
      p.solid('x', round(r * 0.62, 48), -t, 0, { smooth: true, taper: 1.5 });
      p.solid('x', round(r, 56), 0, 0.012, { smooth: true });
      p.mark('x', 0.012, round(r * 0.88, 48), { closed: true });
      for (let k = 0; k < 6; k++) {
        const [c, s] = [Math.cos((k * Math.PI) / 3), Math.sin((k * Math.PI) / 3)];
        const [e, f] = [Math.cos((k * Math.PI) / 3 + 0.72), Math.sin((k * Math.PI) / 3 + 0.72)];
        p.mark('x', 0.012, [[c * r * 0.8, s * r * 0.8], [e * r * 0.8, f * r * 0.8], [e * r * 0.42, f * r * 0.42], [c * r * 0.42, s * r * 0.42]], { closed: true, tone: 0.75 });
      }
      p.mark('x', 0.012, round(r * 0.34, 40), { closed: true, tone: 0.9 });
    },
    coil(p, r, t) {
      p.solid('x', round(r, 40), 0, t, { smooth: true });
      for (let k = 1; k < 9; k++) p.mark('x', (t * k) / 11, round(r, 40).slice(9, 31));
      p.mark('x', t, round(r * 0.84, 36), { closed: true, tone: 0.85 });
    },
    spider(p, r, t) {
      p.ring('x', r, r * 0.4, 0, t);
      for (let k = 0; k < 5; k++) p.mark('x', t, round(r * (0.5 + k * 0.1), 48), { closed: true });
    },
    cone(p, r, t) {
      p.solid('x', round(r * 0.5, 48), -t, 0, { smooth: true, taper: 1.85 });
      p.solid('x', round(r, 56), 0, 0.004, { smooth: true });
      p.mark('x', 0.004, round(r * 0.9, 48), { closed: true, tone: 0.12 });
      for (let k = 0; k < 4; k++) p.mark('x', 0.004, round(r * (0.78 - k * 0.13), 48), { closed: true, tone: 0.2 + k * 0.08 });
      p.mark('x', 0.004, round(r * 0.26, 36), { closed: true, tone: 0.9 });
    },
    dome(p, r, t) {
      p.solid('x', round(r, 40), 0, t * 0.3, { smooth: true });
      for (let k = 0; k < 5; k++) p.solid('x', round(r * Math.cos(k * 0.3), 36), t * (0.3 + 0.7 * Math.sin(k * 0.3)), t * (0.3 + 0.7 * Math.sin((k + 1) * 0.3)), { smooth: true, tones: [0.1, 0.06] });
    },
    grille(p, r, t) {
      p.solid('x', round(r, 56), 0, t, { smooth: true });
      p.mark('x', t, round(r * 0.94, 56), { closed: true });
      const step = r * 0.155;
      for (let a = -6; a <= 6; a++) for (let b = -6; b <= 6; b++) {
        const [u, v] = [(a + (b % 2 ? 0.5 : 0)) * step, b * step * 0.87];
        if (Math.hypot(u, v) < r * 0.84) p.mark('x', t, placed(round(step * 0.3, 10), u, v), { closed: true, tone: 0.9 });
      }
    },
    tweeter(p, r, t) {
      p.solid('x', rect(r * 2, r * 2, r * 0.6), 0, t * 0.6);
      p.mark('x', t * 0.6, round(r * 0.72, 40), { closed: true, tone: 0.5 });
      p.mark('x', t * 0.6, round(r * 0.4, 32), { closed: true, tone: 0.9 });
      for (const a of [-1, 1]) for (const b of [-1, 1]) p.mark('x', t * 0.6, placed(round(r * 0.07, 10), a * r * 0.66, b * r * 0.66), { closed: true, tone: 0.8 });
    },
    nut(p, r, t) {
      p.solid('x', round(r, 6), 0, t);
      p.mark('x', t, round(r * 0.5, 24), { closed: true, tone: 0.85 });
    },
    screw(p, r, t) {
      p.solid('x', round(r * 0.5, 18), -t, 0, { smooth: true });
      for (let k = 1; k < 9; k++) p.mark('x', (-t * k) / 9, round(r * 0.5, 18).slice(4, 14));
      p.solid('x', round(r, 28), 0, r * 0.7, { smooth: true });
      p.mark('x', r * 0.7, box(r * 1.3, r * 0.2), { closed: true, tone: 0.9 });
    },
  };
  const along = [];
  let run = 0;
  parts.forEach(([, , t], i) => {
    along[i] = run;
    run += t + REST;
  });
  const middle = run / 2;
  const pieces = parts.map(([kind, r, t], i) => ({ draw: (p) => draws[kind](p, r, t), at: page(along[i] - middle, 0, 0), band: i, kind }));
  return {
    bands: n, pieces, ghosts: parts.map((_, i) => i).filter((i) => i % 2 === 0), shown: parts.map((_, i) => i), leads: [], axis: { reach: 0.62 },
    rises: () => 0,
    pose(levels, out) {
      let total = 0;
      for (let i = 0; i < n; i++) total += levels[i];
      let sum = 0;
      for (let i = 0; i < n; i++) {
        sum += levels[i];
        const [x, y] = page((sum - levels[i] / 2 - total * ANCHOR) * OPENS, 0, 0);
        out[i * 2] = x;
        out[i * 2 + 1] = y;
      }
    },
  };
}

// The third: a board of keys. A row of them is the spectrum, bass at the upper left, and the
// rows behind it are the rows before; a key stands out of the board as far as it was loud.
function board() {
  const [n, rows] = [18, 7];
  const PITCH = 0.0535;
  const RISE = 0.2;
  const at = (i, r) => page((i - (n - 1) / 2) * PITCH, ((rows - 1) / 2 - r) * PITCH, 0);
  const [w, d] = [n * PITCH + 0.03, rows * PITCH + 0.03];
  const pieces = [{
    kind: 'board', band: 0, at: [0, 0], draw(p) {
      p.solid('z', rect(w + 0.03, d + 0.03, 0.02), -0.075, -0.03);
      p.solid('z', rect(w, d, 0.012), -0.03, 0);
      for (let i = 0; i < n; i++) for (let r = 0; r < rows; r++) p.mark('z', 0, box(PITCH * 0.84, PITCH * 0.84, (i - (n - 1) / 2) * PITCH, ((rows - 1) / 2 - r) * PITCH), { closed: true, tone: 0.85 });
      for (let i = 0; i < 9; i++) p.mark('y', d / 2 + 0.015, placed(round(0.008, 20), (i - 4) * 0.045, -0.052), { closed: true, tone: 0.8 });
      for (let i = 0; i < 4; i++) p.mark('x', w / 2 + 0.015, box(0.05, 0.012, (i - 1.5) * 0.08, -0.052, 0.003), { closed: true, tone: 0.8 });
    },
  }];
  const half = PITCH * 0.38;
  const keys = Array.from({ length: 4 }, (_, k) => (p) => {
    p.solid('z', rect(half * 1.5, half * 1.5), -RISE - 0.02, -0.012);
    p.solid('z', rect(half * 2, half * 2, 0.004), -0.012, 0.012);
    if (k === 0) p.mark('z', 0.012, round(half * 0.6, 24), { closed: true });
    if (k === 1) p.mark('z', 0.012, rect(half * 1.2, half * 1.2, 0.003), { closed: true, tone: 0.5 });
    if (k === 2) for (let j = -1; j <= 1; j++) p.mark('z', 0.012, box(half * 1.2, half * 0.2, 0, j * half * 0.45), { closed: true, tone: 0.85 });
    if (k === 3) {
      p.solid('z', round(half * 0.6, 24), 0.012, 0.024, { smooth: true });
      p.mark('z', 0.024, [[0, 0], [half * 0.5, 0]]);
    }
  });
  const shown = [];
  for (let r = rows - 1; r >= 0; r--) for (let i = 0; i < n; i++) {
    if (r === 0) shown[i] = pieces.length;
    pieces.push({ kind: 'key', band: i, row: r, at: at(i, r), draw: keys[(i * 5 + r * 3) % 4], same: (i * 5 + r * 3) % 4, sunk: half * 0.75 });
  }
  return {
    bands: n, pieces, rows, leads: [], ghosts: [], shown,
    rises: ({ kind }) => (kind === 'key' ? RISE : 0),
    pose(levels, out, back, tame = 1) {
      pieces.forEach(({ kind, band, row }, k) => {
        out[k * 2] = 0;
        out[k * 2 + 1] = kind === 'key' ? RISE * tame * (row ? back(band, row) : levels[band]) + 0.004 : 0;
      });
    },
  };
}

export const MACHINES = [cannon, driver, board];
