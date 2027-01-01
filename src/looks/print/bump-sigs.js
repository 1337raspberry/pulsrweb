// The signatures under the posts of the `bump` thread: banners in the manners of their time,
// each a drawing of the sound with what is heard now standing at its full size, and what was
// heard running on through the picture. `createPictures` gives the flat ones as shaders, one to
// a kind; `strandsOf` the spikes and blades of the two that come out of their boxes.
//
// A banner is worked out as if it were TALL high, whatever size it is shown at: `p` is the
// point in it, from its top left with y down, and `W` how wide that makes it.
import { NearestFilter } from 'three/webgpu';
import {
  abs, atan, clamp, cos, dot, exp, float, floor, fract, length, max, min, mix, mod, pow, select, sin, smoothstep, sqrt, texture, vec2, vec3, vec4,
} from 'three/tsl';
import { letter, measure, outlinesOf } from './lettering.js';
import { mx_fractal_noise_float, mx_noise_float } from '../lib/noise.js';
import { sheetOf } from './print.js';
import { widthOf } from './bump-thread.js';

export const TALL = 188;
export const BANDS = 24;
const TAU = Math.PI * 2;
// The spiked signature shows a level to this power, so that a quiet passage still stands up in it;
// a level at its full is at its full height either way.
export const RAISED = 0.68;
// Where on its banner the spikes come from, as shares of it, and the same for the wings.
export const HUB = [0.635, 0.53];
export const CHEST = [0.5, 0.5];

const roll = (i, k) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };

// ---- what comes out of the box -------------------------------------------------------------

// Each strand: the band it stands for, its angle, its length at rest and how much further it
// goes when loud, its half width and its bend, where its root is from the middle of the
// figure (y up), and whether it is a blade (1) or a round spike (0). In the thread's pixels.
export function spikes() {
  const made = [];
  for (let i = 0; i < BANDS; i++) {
    const treble = i / (BANDS - 1);
    // Neighbouring bands stand well apart round the hub: a golden angle on from the last.
    const angle = 0.5 + i * 2.39996 + (roll(i, 1) - 0.5) * 0.35;
    // Along the banner there is more room than out of it.
    const lies = Math.abs(Math.cos(angle));
    made.push({ band: i, angle, rest: 34 + 46 * lies, reach: (120 + 135 * lies) * (1 - 0.35 * treble), half: 15 * (1 - treble) ** 1.3 + 3.2, bend: (roll(i, 2) - 0.5) * 1.5, root: [0, 0], blade: 0 });
  }
  // The bass has the heavy ones, drawn last, over the rest.
  return made.reverse();
}

// A pair of wings, the bass at the shoulders and the treble at the tips, the same to both
// sides, as a tattoo is: long feathers under the arm of the wing and short thorns over it.
const FEATHERS = 12;
export function wings() {
  const made = [];
  for (const side of [1, -1]) {
    const put = (band, angle, rest, reach, half, bend, x, y) => made.push({
      band, rest, reach, half, blade: 1, angle: side > 0 ? angle : Math.PI - angle, bend: bend * side, root: [x * side, y],
    });
    // Where along the arm, 0 at the shoulder and 1 at the wrist, something has its root.
    const arm = (t) => [18 + 168 * t, -6 + 52 * Math.sin(t * 2.1)];
    for (let i = FEATHERS - 1; i >= 0; i--) {
      const t = i / (FEATHERS - 1);
      const band = Math.round(t * (BANDS - 1));
      const [x, y] = arm(t);
      // Those of the hand spread out along the banner, those of the arm hang down.
      put(band, -1.62 + 1.5 * t ** 1.25, 30 + 26 * t, 104 + 24 * Math.sin(t * Math.PI), 14.5 - 6 * t, 0.62 - 0.35 * t, x - 4, y + 5);
      if (i % 2 === 0) put(band, 1.05 - 0.35 * t, 16, 62 * (1 - 0.25 * t), 7.5 - 2.5 * t, -0.8, x - 4, y - 2);
    }
    // The arm itself, over the roots of the feathers.
    put(0, 0.42, 118, 8, 15, -0.42, 2, -12);
    put(4, 0.1, 112, 10, 11, -0.8, 82, 40);
  }
  return made;
}

// ---- lettering for the banners ---------------------------------------------------------------

// A typewriter's small letters, as strokes on a grid 6 wide with the small letters 6 high, y
// down from their top; the ends have their slabs.
const slab = (x, y, half = 1.5) => [[x - half, y], [x + half, y]];
const bowl = (x, y, r, from = 0, to = 1) => Array.from({ length: 15 }, (_, k) => { const a = (from + ((to - from) * k) / 14) * TAU; return [x + Math.cos(a) * r, y + Math.sin(a) * r]; });
const TYPED = {
  n: [[[1, 0], [1, 6]], [[0, 0], [1, 0]], ...[bowl(3, 2, 2, 0.5, 1)], [[5, 2], [5, 6]], slab(1, 6), slab(5, 6)],
  o: [bowl(3, 3, 2.9)],
  t: [[[2, -2.4], [2, 4.6], [2.8, 5.8], [4.2, 5.9], [5.2, 5]], [[0.3, 0], [4.8, 0]]],
  h: [[[1, -3.4], [1, 6]], [[-0.2, -3.4], [1, -3.4]], bowl(3, 2, 2, 0.5, 1), [[5, 2], [5, 6]], slab(1, 6), slab(5, 6)],
  i: [[[3, 0], [3, 6]], [[1.4, 0], [3, 0]], slab(3, 6, 2.2), [[2.9, -2.6], [3.1, -2.6]]],
  g: [bowl(2.7, 2.4, 2.3), [[5, 0.1], [5, 6.8], [4.2, 8.2], [2.4, 8.5], [0.8, 7.9]], [[5, 0.1], [6, 0.1]]],
  e: [[[0.2, 2.9], [5.7, 2.9]], bowl(3, 3, 2.8, 0.99, 0.12)],
  l: [[[3, -3.4], [3, 6]], [[1.4, -3.4], [3, -3.4]], slab(3, 6, 2.2)],
  p: [[[1, 0], [1, 8.8]], [[0, 0], [1, 0]], bowl(3.2, 3, 2.6), slab(1, 8.8)],
  s: [[[5, 1], [4, 0.2], [2, 0.1], [0.9, 1], [1.2, 2.4], [4.6, 3.6], [5.2, 4.8], [4.2, 5.9], [1.8, 5.9], [0.7, 4.9]]],
  a: [[[1, 1], [2, 0.2], [3.4, 0.1], [4.4, 0.8], [4.6, 1.8], [4.6, 5.2], [5.2, 5.9], [6, 5.9]], [[4.6, 2.7], [2.2, 2.8], [0.8, 3.6], [0.6, 4.8], [1.4, 5.9], [2.8, 5.9], [4.6, 4.7]]],
  c: [bowl(3.1, 3, 2.8, 0.9, 0.12), [[5.3, 0.1], [5.3, 1.6]]],
  r: [[[1.6, 0], [1.6, 6]], [[0.2, 0], [1.6, 0]], [[1.6, 2.2], [2.8, 0.7], [4.2, 0.1], [5.6, 0.6]], slab(1.6, 6, 1.7)],
  y: [[[0.9, 0], [3.1, 5.6]], [[5.3, 0], [3.1, 5.6], [2, 8], [0.4, 8.5]], slab(0.9, 0, 1.2), slab(5.3, 0, 1.2)],
};
function typewriter(ctx, text, x, y, size) {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  [...text].forEach((character, i) => {
    if (!Object.hasOwn(TYPED, character)) return;
    ctx.save();
    // No two keys strike alike: one high, one low, one crooked, one hard.
    ctx.translate(x + i * size * 7.4, y + (roll(i, 5) - 0.5) * size * 2);
    ctx.rotate((roll(i, 6) - 0.5) * 0.16);
    ctx.lineWidth = size * (0.95 + roll(i, 7) * 0.5);
    for (const points of TYPED[character]) {
      ctx.beginPath();
      points.forEach(([px, py], k) => (k ? ctx.lineTo(px * size, py * size) : ctx.moveTo(px * size, py * size)));
      ctx.stroke();
    }
    ctx.restore();
  });
}

// Display letters whose feet and shoulders run out into thorns.
function thorned(ctx, text, x, y, size, look) {
  letter(ctx, text, { x, y, size, ...look });
  for (const { x: at, width, character } of outlinesOf(text, look)) {
    const [l, r] = [x + at * size, x + (at + width) * size];
    const stem = look.weight * size;
    const thorn = (px, py, dx, dy) => { ctx.beginPath(); ctx.moveTo(px, py); ctx.quadraticCurveTo(px + dx * 0.1, py + dy * 0.6, px + dx, py + dy); ctx.quadraticCurveTo(px + stem * Math.sign(dx || 1) + dx * 0.3, py + dy * 0.4, px + stem * Math.sign(dx || 1), py); ctx.fill(); };
    const lean = look.lean * size;
    if ('NHRMKAF'.includes(character)) thorn(l, y, -size * 0.12, size * (0.3 + 0.2 * roll(at, 1)));
    if ('NHRMKYW'.includes(character)) thorn(r + lean, y - size, size * 0.14, -size * (0.28 + 0.2 * roll(at, 2)));
    if ('IT'.includes(character)) thorn((l + r) / 2 - stem / 2, y, size * 0.03, size * 0.42);
    if ('G'.includes(character)) thorn(l + stem, y - size * 0.05, -size * 0.3, size * 0.3);
  }
}

// The names, one to a row of a canvas: red the letters, green a line round their edges.
const NAME_WIDE = 1536;
const NAME_TALL = 256;
const NAMES = ['spikes', 'grim', 'flare', 'swoosh', 'tribal', 'dragon'];
function paintNames(ctx, w, h) {
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'lighter';
  const row = (kind) => NAMES.indexOf(kind) * NAME_TALL;
  const set = (kind, text, look, size) => {
    const y = row(kind) + NAME_TALL * 0.76;
    const fits = Math.min(size, (NAME_WIDE - 24 - size * (look.lean ?? 0)) / measure(text, { size: 1, ...look }));
    ctx.fillStyle = '#f00';
    if (look.thorns) thorned(ctx, text, 30, y, fits, look); else letter(ctx, text, { x: 8, y, size: fits, ...look });
    ctx.fillStyle = '#0f0';
    if (!look.thorns) letter(ctx, text, { x: 8, y, size: fits, outline: 5, ...look });
  };
  set('spikes', 'LOWPASS', { face: 'wide', weight: 0.26, track: 0.07, stretch: 0.6, lean: 0.18 }, 210);
  set('flare', 'sunbeam', { face: 'wide', weight: 0.1, track: 0.22, stretch: 0.62, lean: 0.24 }, 130);
  set('swoosh', 'CURVE', { face: 'wide', weight: 0.32, track: 0.03, stretch: 0.62, lean: 0.3 }, 180);
  set('tribal', 'NIGHTWYRM', { face: 'wide', weight: 0.17, track: 0.12, stretch: 0.42, lean: 0.12, thorns: true }, 120);
  ctx.strokeStyle = '#f00';
  typewriter(ctx, 'grey carpet', 24, row('grim') + 96, 15);
  dragon(ctx, NAME_TALL / 2, row('dragon') + NAME_TALL / 2, NAME_TALL / 128);
  ctx.globalCompositeOperation = 'source-over';
}

// A dragon's mask from the front, drawn as a tattoo is, half of it and the same turned over:
// red its shape, green the faces turned to the light, blue the eyes.
function dragon(ctx, x, y, size) {
  const poly = (ink, points) => {
    for (const side of [1, -1]) {
      ctx.fillStyle = ink;
      ctx.beginPath();
      points.forEach(([px, py], i) => (i ? ctx.lineTo(x + px * side * size, y + py * size) : ctx.moveTo(x + px * side * size, y + py * size)));
      ctx.closePath();
      ctx.fill();
    }
  };
  ctx.globalCompositeOperation = 'source-over';
  const shape = [[-0.3, -30], [7, -27], [15, -34], [25, -46], [29, -62], [35, -46], [32, -31], [25, -20], [39, -26], [46, -36], [45, -21], [36, -10], [27, -5], [37, -3], [42, 4], [30, 6], [22, 9], [25, 18], [20, 17], [15, 24], [16, 35], [12, 33], [9, 44], [4, 54], [-0.3, 58]];
  poly('#f00', shape);
  poly('#ff0', [[-0.3, -25], [6, -22], [9, -12], [5, 6], [7, 26], [3, 42], [-0.3, 46]]);
  poly('#ff0', [[15, -27], [25, -41], [29, -55], [30, -40], [25, -28], [17, -20]]);
  poly('#ff0', [[14, -14], [25, -16], [38, -25], [33, -14], [22, -8]]);
  poly('#ff0', [[14, 6], [20, 9], [17, 16], [11, 24], [10, 14]]);
  poly('#000', [[8, -3], [21, -11], [23, -7], [15, 1], [9, 1]]);
  poly('#00f', [[10, -2], [20, -8.5], [15, -1], [11, 0]]);
  poly('#000', [[4, 33], [8, 28], [8, 34], [5, 38]]);
  ctx.globalCompositeOperation = 'lighter';
}

// ---- the banners ---------------------------------------------------------------------------------

// `typed(p, line, x, y, big)` sets a line of dots; `dot` is how many of the screen's pixels one
// of the thread's is; `past` stretches how long ago things were by the rows setting; `burst` is
// a drop's, 1 falling to 0.
export function createPictures({ c, ears, typed, dot, past, burst }) {
  const { stops, ink, time, signals } = c;
  const [deep, teal, hot] = stops;
  const H = TALL;
  const ago = (d) => d.mul(past);
  const names = sheetOf(paintNames, {});
  names.fit(NAME_WIDE, NAME_TALL * NAMES.length);
  // A name `tall` high (its whole row), its row's left end at `x` and top at `y`.
  const named = (p, kind, x, y, tall) => {
    const at = p.sub(vec2(x, y)).div(vec2((tall * NAME_WIDE) / NAME_TALL, tall)).toVar();
    const inside = at.x.greaterThan(0).and(at.x.lessThan(1)).and(at.y.greaterThan(0.005)).and(at.y.lessThan(0.995));
    const row = NAMES.indexOf(kind);
    // Read before the choice is made: in a branch it would not be known how fine to read it.
    const read = texture(names.texture, vec2(at.x, at.y.clamp(0.005, 0.995).add(row).div(NAMES.length).oneMinus())).rgb.toVar();
    return select(inside, read, vec3(0));
  };
  const lay = (under, type, letters, edge) => mix(mix(under, edge, type.y), letters, type.x);

  // ---- a hub of chrome in a machine's light: what is behind the spikes ----
  const directions = Array(BANDS).fill(0);
  for (const s of spikes()) directions[s.band] = ((s.angle % TAU) + TAU) % TAU;
  // Round the hub, which band each direction belongs to: red its number, green how far off it is.
  const turns = sheetOf((ctx, w) => {
    for (let x = 0; x < w; x++) {
      const a = ((x + 0.5) / w) * TAU;
      let [best, near] = [0, 9];
      directions.forEach((b, i) => {
        const d = Math.abs(((a - b + Math.PI * 3) % TAU) - Math.PI);
        if (d < near) [best, near] = [i, d];
      });
      ctx.fillStyle = `rgb(${best * 10}, ${Math.round(Math.min(near / 0.16, 1) * 255)}, 0)`;
      ctx.fillRect(x, 0, 1, 4);
    }
  }, { mipmaps: false });
  turns.texture.magFilter = NearestFilter;
  turns.texture.minFilter = NearestFilter;
  turns.fit(2048, 4);
  // For a direction from the hub, x to the right and y up: its band, 0 to 1, and how far it is
  // from pointing along that band's spike, 0 to 1.
  const pointsTo = (x, y) => {
    const turn = fract(atan(y, x).div(TAU).add(1)).toVar();
    const told = texture(turns.texture, vec2(turn, 0.5)).level(0);
    return { turn, band: floor(told.r.mul(25.5).add(0.5)).add(0.5).div(BANDS), off: told.g };
  };

  const pictures = {
    spikes: ({ p, W, dots }) => {
      const from = p.sub(vec2(W.mul(HUB[0]), H * HUB[1])).toVar();
      const r = length(from).toVar();
      const { turn, band, off } = pointsTo(from.x, from.y.negate());
      const smoke = mx_fractal_noise_float(vec3(p.mul(vec2(0.008, 0.02)), time.mul(0.06)), 4).mul(0.5).add(0.5).toVar();
      const lit = mix(deep, teal, 0.45);
      const rgb = lit.mul(0.05).add(lit.mul(smoke.pow(2.2)).mul(exp(r.mul(-0.006))).mul(1.1)).toVar();
      // What was heard, going out between the spikes.
      const was = ears.at(band, ago(r.sub(20).max(0).mul(0.2))).toVar();
      const ring = smoothstep(0.2, 0.75, abs(fract(r.div(7)).sub(0.5)).mul(2)).oneMinus();
      rgb.addAssign(mix(teal, vec3(1), was.pow(4).mul(0.3)).mul(was.pow(2.2)).mul(smoothstep(0, 0.95, off).oneMinus().mul(0.92).add(0.08)).mul(ring.mul(0.75).add(0.25)).mul(exp(r.mul(-0.0045))).mul(0.95));
      // Hairlines: rings, some of them broken and slowly turning.
      for (const [size, gap, strong, way] of [[58, 0, 0.5, 0], [83, 0.4, 0.35, 1], [131, 0.55, 0.5, -1], [176, 0.2, 0.3, 1], [238, 0.5, 0.4, -1], [300, 0.3, 0.3, 1]]) {
        const broken = smoothstep(gap - 0.01, gap + 0.01, fract(turn.mul(3).add(size * 0.137).add(time.mul(0.02 * way))));
        rgb.addAssign(mix(teal, ink, 0.4).mul(clamp(float(1).sub(abs(r.sub(size)).mul(dots).mul(0.8)), 0, 1)).mul(broken).mul(strong));
      }
      // A band across the top and one across the foot left black, as wide pictures had.
      const bars = smoothstep(13.4, 14, p.y).mul(smoothstep(H - 14, H - 13.4, p.y).oneMinus());
      rgb.mulAssign(mix(0.06, 1, bars));
      rgb.mulAssign(mod(floor(p.y), 2).mul(0.24).add(0.76));
      // The hub burns with the beat.
      rgb.addAssign(mix(hot, vec3(1, 0.9, 0.7), exp(r.mul(-0.08))).mul(exp(r.div(signals.beat.mul(28).add(burst.mul(60)).add(12)).negate())).mul(1.6));
      // The sound once more as a machine would have it, in strokes along the foot.
      const lane = p.x.sub(10).div(4).toVar();
      const of = floor(lane).add(0.5).div(48);
      const up = float(H - 18).sub(p.y);
      const tick = of.greaterThan(0).and(of.lessThan(1)).and(fract(lane).lessThan(0.75)).and(up.greaterThan(0)).and(up.lessThan(ears.heard(of).pow(RAISED).mul(60).add(1.5)));
      rgb.assign(mix(rgb, mix(teal, vec3(1), 0.65), select(tick, float(0.95), float(0))));
      // The name, its metal lit by what was heard as it goes by.
      const name = named(p, 'spikes', 9, 41, 54).toVar();
      const lift = p.y.sub(46).div(37);
      const plate = mix(mix(vec3(1), teal.mul(0.5), smoothstep(0, 0.48, lift)), mix(teal.mul(0.06), teal, smoothstep(0.5, 1, lift)), smoothstep(0.46, 0.5, lift)).mul(was.mul(0.9).add(0.55));
      rgb.assign(mix(rgb, plate, name.r));
      rgb.assign(mix(rgb, mix(teal, vec3(1), 0.7), name.g.mul(0.8)));
      const right = (line) => W.sub(12 + widthOf(line));
      const type = typed(p, 'v7 final final 2', float(10), 3.5).x.add(typed(p, 'do not hotlink', right('do not hotlink'), 3.5).x).add(typed(p, 'rendered in 4 hours', right('rendered in 4 hours'), H - 10.5).x);
      return mix(rgb, mix(teal, vec3(1), 0.6), type);
    },

    // ---- torn paper on a wall, one sheet over another, and something red ----
    grim: ({ p, W }) => {
      const x = p.x.div(W).toVar();
      const rough = mx_fractal_noise_float(vec3(p.mul(vec2(0.017, 0.03)), 2), 5).toVar();
      const grit = mx_noise_float(p.mul(0.83)).toVar();
      const fine = mx_noise_float(p.mul(vec2(0.31, 0.37)).add(40)).toVar();
      // The wall: wet concrete, scored.
      const scored = smoothstep(0.42, 0.62, mx_noise_float(vec2(p.x.add(p.y.mul(0.35)).mul(0.5), p.y.mul(0.011)))).mul(smoothstep(-0.2, 0.5, rough));
      const rgb = vec3(0.075, 0.07, 0.066).mul(rough.mul(0.9).add(1)).add(grit.mul(0.008)).add(scored.mul(0.07)).toVar();
      // A dry brush dragged across it in red: every bristle a band, the newest at the right.
      const lie = p.y.sub(rough.mul(9)).sub(12).div(84).add(x.sub(0.5).mul(0.16)).toVar();
      const bristle = mx_noise_float(vec2(p.x.mul(0.013), p.y.mul(0.93))).mul(0.5).add(0.5).toVar();
      const was = ears.at(lie.oneMinus(), ago(W.sub(p.x).mul(0.16)));
      const paint = was.mul(1.25).sub(bristle.mul(0.85)).add(0.06).sub(grit.mul(0.12)).mul(smoothstep(-0.08, 0.06, lie)).mul(smoothstep(0.92, 1.06, lie).oneMinus());
      rgb.assign(mix(rgb, vec3(0.17, 0.006, 0.004).mul(bristle.mul(1.1).add(0.45)), smoothstep(0.02, 0.2, paint).mul(0.95)));
      // It ran: from the top, a run to every other band, as far down as that is loud now.
      const lane = x.mul(15).add(mx_noise_float(vec2(p.x.mul(0.02), p.y.mul(0.012))).mul(0.22)).toVar();
      const n = floor(lane).toVar();
      const long = ears.heard(n.add(0.5).div(15)).mul(H * 0.72).mul(sin(n.mul(5.3)).mul(0.12).add(0.88)).add(3).toVar();
      const tip = long.sub(p.y).toVar();
      const wide = float(0.055).add(sin(n.mul(2.7)).mul(0.02)).add(smoothstep(0, 12, tip).oneMinus().mul(0.055)).mul(sqrt(clamp(tip.div(5), 0, 1)));
      const run = smoothstep(0, 0.018, abs(fract(lane).sub(0.5).add(sin(n.mul(9.1)).mul(0.2))).sub(wide)).oneMinus().toVar();
      rgb.assign(mix(rgb, vec3(0.2, 0.006, 0.004).add(vec3(0.3, 0.02, 0.015).mul(smoothstep(0, 10, tip).oneMinus())), run));
      // The sheets: the oldest at the back, and at the front a clean one, torn along what is
      // heard now. Each throws a shadow on what is behind it and shows its white core at the tear.
      const sheets = [
        vec3(0.4, 0.375, 0.33), vec3(0.2, 0.012, 0.01), vec3(0.17, 0.165, 0.155), vec3(0.075, 0.075, 0.072),
      ];
      for (let k = sheets.length - 1; k >= 0; k--) {
        const tear = mx_noise_float(vec2(p.x.mul(0.055), 7.3 * k)).mul(7).add(mx_noise_float(vec2(p.x.mul(0.31), 3.1 * k)).mul(2.6)).add(mx_noise_float(vec2(p.x.mul(1.1), 5.7 * k)).mul(1.1)).toVar();
        const top = float(H - 46 - k * 5).sub(ears.at(x.mul(0.94).add(0.03), ago(float(k * 7))).mul(H * 0.67)).sub(tear).toVar();
        const over = p.y.sub(top).toVar();
        rgb.mulAssign(exp(over.min(0).div(k ? 6 : 9)).mul(0.72).oneMinus().max(smoothstep(0, 1, over)));
        const core = float(3.4).add(mx_noise_float(vec2(p.x.mul(0.21), 11 + k)).mul(3)).add(fine.mul(1.4));
        const face = sheets[k].mul(rough.mul(0.5).add(0.95)).mul(fine.mul(0.1).add(1)).toVar();
        // Print on the older ones: rows of small type, too worn to read.
        if (k > 1) face.mulAssign(select(mod(p.y, 5).lessThan(2.2).and(mx_noise_float(vec2(p.x.mul(0.6), floor(p.y.div(5)).mul(3.7))).greaterThan(-0.12)), float(1.8), float(1)));
        // The front one has been folded, and stood under a cup.
        if (!k) {
          face.mulAssign(smoothstep(0, 1.4, abs(p.x.sub(W.mul(0.71)).add(p.y.mul(0.06)))).mul(0.16).add(0.84));
          const cup = length(p.sub(vec2(W.mul(0.86), H - 14)));
          face.assign(mix(face, vec3(0.16, 0.085, 0.03), smoothstep(0.6, 2.6, abs(cup.sub(25).add(fine))).oneMinus().mul(smoothstep(-0.3, 0.3, rough.add(0.1))).mul(0.45)));
        }
        const paper = mix(face, vec3(0.6, 0.58, 0.54).mul(fine.mul(0.16).add(0.92)), smoothstep(core, core.add(0.8), over).oneMinus().mul(k ? 0.55 : 1));
        rgb.assign(mix(rgb, paper, smoothstep(-0.4, 0.4, over)));
      }
      // A word, hammered in by somebody.
      const word = named(p, 'grim', 8, 119, 78).r;
      const struck = smoothstep(0.35, 0.62, word.sub(grit.mul(0.2)).sub(rough.mul(0.12)));
      rgb.assign(mix(rgb, vec3(0.018, 0.015, 0.015), struck.mul(0.92)));
      const type = typed(p, 'grey carpet', W.sub(12 + widthOf('grey carpet')), 6);
      rgb.assign(lay(rgb, type.mul(vec2(1, 0.6)), vec3(0.45), vec3(0.01)));
      // Dark all round, and dust.
      const off = vec2(x.sub(0.5), p.y.div(H).sub(0.5)).mul(vec2(1.7, 1.35));
      rgb.mulAssign(smoothstep(0.3, 1.02, length(off)).oneMinus().mul(0.86).add(0.14));
      return rgb.mul(1.18).add(smoothstep(0.62, 0.7, grit).mul(0.05));
    },

    // ---- a burst of light on blue: a ray to a band, and what was heard as rings about it ----
    flare: ({ p, W }) => {
      const from = p.sub(vec2(W.mul(0.66), H * 0.47)).toVar();
      const r = length(from).toVar();
      const turn = atan(from.y, from.x).div(TAU).add(0.5).toVar();
      const band = abs(fract(turn.mul(3).add(0.25)).sub(0.5)).mul(2).toVar();
      const ray = ears.heard(band).toVar();
      const rgb = mix(vec3(0.0, 0.012, 0.075), vec3(0.01, 0.13, 0.55), smoothstep(0, 330, r).oneMinus()).toVar();
      const cloud = mx_fractal_noise_float(vec3(p.mul(vec2(0.008, 0.013)), time.mul(0.05)), 5).mul(0.5).add(0.5).toVar();
      rgb.addAssign(vec3(0.02, 0.17, 0.52).mul(cloud.pow(3)).mul(1.3));
      // A field of small lines going to the burst.
      rgb.addAssign(vec3(0.05, 0.2, 0.5).mul(pow(abs(sin(turn.mul(TAU * 18))), 24)).mul(smoothstep(20, 260, r)).mul(0.22));
      const was = ears.at(band, ago(r.mul(0.2))).toVar();
      rgb.addAssign(vec3(0.2, 0.55, 1).mul(was.pow(2)).mul(exp(r.mul(-0.006))).mul(0.6));
      // The rays, each to its full length and there cut off.
      const long = ray.mul(148).add(6);
      const beam = smoothstep(0.02, 0.2, ray).mul(smoothstep(long.mul(0.82), long, r).oneMinus()).mul(exp(r.div(ray.mul(120).add(14)).negate()));
      rgb.addAssign(vec3(0.7, 0.9, 1).mul(beam).mul(1.1));
      rgb.addAssign(vec3(0.8, 0.94, 1).mul(exp(r.div(signals.beat.mul(16).add(burst.mul(40)).add(8)).negate())).mul(1.7));
      const streak = ears.heard(0.05).mul(250).add(30);
      rgb.addAssign(vec3(0.5, 0.8, 1).mul(exp(abs(from.y).mul(-0.55))).mul(exp(abs(from.x).div(streak).negate())));
      // What the lens adds: discs in a line through the middle, a band to each.
      [[48, 7, [1, 0.6, 0.2]], [86, 16, [0.3, 1, 0.7]], [128, 10, [1, 0.4, 0.3]], [190, 34, [0.4, 0.6, 1]], [262, 14, [1, 0.9, 0.4]], [330, 48, [0.6, 0.4, 1]], [-70, 22, [0.3, 0.8, 1]], [-128, 40, [1, 0.6, 0.4]]].forEach(([far, size, tint], k) => {
        const ghost = length(from.sub(vec2(-1, 0.13).mul(far))).toVar();
        rgb.addAssign(vec3(...tint).mul(smoothstep(size - 0.6, size + 0.6, ghost).oneMinus()).mul(smoothstep(0, size, ghost).mul(0.75).add(0.25)).mul(ears.heard((k + 0.5) / 8).mul(0.32).add(0.03)));
      });
      const halo = r.sub(104).div(5);
      rgb.addAssign(exp(vec3(halo.sub(0.9), halo, halo.add(0.9)).pow(2).negate()).mul(vec3(1, 0.8, 0.9)).mul(0.1));
      const name = named(p, 'flare', 14, 64, 74).r;
      rgb.addAssign(vec3(0.75, 0.9, 1).mul(name).mul(0.95));
      const type = typed(p, 'sunbeam2k // made of light', float(18), H - 16);
      return mix(rgb, vec3(0.75, 0.88, 1), type.x);
    },

    // ---- flat curves laid one over another, each the whole spectrum a little longer ago ----
    swoosh: ({ p, W, dots }) => {
      const x = p.x.div(W).toVar();
      const rgb = mix(vec3(0.96, 0.97, 0.99), vec3(0.62, 0.72, 0.86), smoothstep(0, H, p.y.add(p.x.mul(0.12)))).toVar();
      // Rings and a screen of dots, for depth.
      const far = length(p.sub(vec2(W.mul(0.83), 34))).toVar();
      rgb.assign(mix(rgb, mix(deep, vec3(1), 0.35), clamp(float(0.8).sub(abs(mod(far, 15).sub(7.5)).mul(dots)), 0, 1).mul(smoothstep(40, 150, far).oneMinus()).mul(0.5)));
      const spot = p.div(7).toVar();
      const size = ears.at(x, ago(float(H).sub(p.y).mul(0.3))).mul(0.42).add(0.05);
      rgb.assign(mix(rgb, hot, clamp(size.sub(length(fract(spot).sub(0.5))).mul(dots.mul(7)).add(0.5), 0, 1).mul(smoothstep(0.35, 1, x)).mul(0.55)));
      const navy = vec3(0.016, 0.05, 0.17);
      const tones = [navy, hot, vec3(0.98), vec3(0.06, 0.24, 0.68), hot.mul(0.55), vec3(0.72, 0.82, 0.94), vec3(0.03, 0.12, 0.38)];
      for (let k = tones.length - 1; k >= 0; k--) {
        const level = ears.at(x.mul(0.95).add(0.025), ago(float(k * 5)));
        // Behind, the curves sweep up to the right; the front one lies along the foot.
        const sweep = sin(x.mul(2.9).add(k * 0.4).add(time.mul(0.1))).mul(0.05 * k).add(x.mul(x).mul(0.055 * k)).add(k * 0.018);
        const top = float(H - 9).sub(level.mul(H * 0.78)).sub(sweep.mul(H * 0.62)).toVar();
        const below = p.y.sub(top).toVar();
        const cover = clamp(below.mul(dots).add(0.5), 0, 1);
        // Gloss: a paler half, cut off along its own curve.
        const gloss = smoothstep(-0.5, 0.5, below.sub(float(H).sub(top).mul(0.36)).sub(sin(x.mul(5).add(k)).mul(6))).oneMinus();
        const tone = tones[k].mul(gloss.mul(0.75).add(1)).add(gloss.mul(k % 3 === 2 ? 0 : 0.012)).mul(smoothstep(0, H, below).mul(-0.35).add(1));
        rgb.mulAssign(mix(float(1), exp(below.min(0).div(5)).mul(-0.3).add(1), k < 6 ? 1 : 0));
        const rim = clamp(float(1.5).sub(abs(below)).mul(dots).add(0.5), 0, 1);
        rgb.assign(mix(mix(rgb, tone, cover), vec3(1), rim.mul(k % 3 === 2 ? 0 : 0.95)));
      }
      // Three strokes of a broad pen over it all, thick in the middle and sharp at both ends, as
      // heavy as the sound that is passing under them.
      [[0.9, 34, 96, 9, hot], [1.15, 20, 118, 6, vec3(1)], [0.7, 58, 84, 4, vec3(0.06, 0.24, 0.68)]].forEach(([turn, high, deepest, thick, tone], i) => {
        const s = x.mul(1.04).sub(0.02).toVar();
        const lies = float(high).add(sin(s.mul(Math.PI * turn).add(0.35 * i)).oneMinus().mul(deepest));
        const swell = sin(s.clamp(0, 1).mul(Math.PI)).pow(1.6).mul(ears.at(s, ago(float(10 + i * 9))).mul(thick * 1.6).add(thick));
        const d = abs(p.y.sub(lies)).sub(swell).toVar();
        rgb.assign(mix(rgb, vec3(1), clamp(float(1.4).sub(d).mul(dots), 0, 1).mul(0.9).mul(smoothstep(0, 0.6, swell))));
        rgb.assign(mix(rgb, tone.mul(smoothstep(swell.negate(), swell, p.y.sub(lies)).mul(-0.4).add(1.1)), clamp(d.negate().mul(dots).add(0.5), 0, 1)));
      });
      const name = named(p, 'swoosh', 10, 6, 74).toVar();
      const shade = named(p.sub(vec2(2, 3)), 'swoosh', 10, 6, 74).r;
      rgb.assign(mix(rgb, navy, shade.mul(0.35)));
      rgb.assign(mix(rgb, mix(vec3(0.1, 0.34, 0.85), navy, smoothstep(20, 62, p.y)), name.r));
      rgb.assign(mix(rgb, vec3(1), name.g));
      const line = 'curve_tool - 100% scalable';
      const type = typed(p, line, W.sub(12 + widthOf(line)), 7);
      return mix(rgb, navy, type.x);
    },

    // ---- the night behind the wings: a cold moon, smoke, and what was heard rising in shafts ----
    tribal: ({ p, W }) => {
      const from = p.sub(vec2(W.mul(CHEST[0]), H * CHEST[1])).toVar();
      const side = abs(from.x).div(W.mul(0.5)).toVar();
      const smoke = mx_fractal_noise_float(vec3(from.x.mul(0.009), p.y.mul(0.016).add(time.mul(0.05)), time.mul(0.04)), 5).mul(0.5).add(0.5).toVar();
      const rgb = mix(vec3(0.006, 0.003, 0.014), vec3(0.075, 0.018, 0.2), smoke.pow(2)).toVar();
      const was = ears.at(side, ago(float(H).sub(p.y).mul(0.24))).toVar();
      const shaft = smoothstep(0.1, 0.45, abs(fract(side.mul(BANDS)).sub(0.5))).oneMinus();
      rgb.addAssign(mix(vec3(0.2, 0.03, 0.75), vec3(0.9, 0.3, 1), was).mul(was.pow(2)).mul(shaft.mul(0.8).add(0.2)).mul(smoke.add(0.25)).mul(0.55));
      const moon = length(from.sub(vec2(0, -8))).toVar();
      rgb.addAssign(vec3(0.5, 0.35, 0.95).mul(exp(moon.sub(58).max(0).mul(-0.035))).mul(signals.beat.mul(0.3).add(0.34)).mul(smoke.mul(0.5).add(0.6)));
      rgb.addAssign(vec3(0.3, 0.22, 0.55).mul(smoothstep(57, 59, moon).oneMinus()).mul(mx_fractal_noise_float(vec3(from.mul(0.05), 1), 3).mul(0.35).add(0.5)).mul(0.7));
      // A knotted band along the foot, as such pictures always had.
      const knot = abs(sin(p.x.mul(0.11)).mul(4.2).add(H - 11).sub(p.y)).min(abs(sin(p.x.mul(0.11)).mul(-4.2).add(H - 11).sub(p.y)));
      rgb.assign(mix(rgb, vec3(0.42, 0.36, 0.6), smoothstep(0.7, 1.5, knot).oneMinus().mul(0.6)));
      const name = named(p, 'tribal', 6, 122, 50).r;
      rgb.assign(mix(rgb, mix(vec3(0.9, 0.86, 1), vec3(0.34, 0.2, 0.6), smoothstep(134, 162, p.y)), name));
      const type = typed(p, 'drawn with a mouse', W.sub(12 + widthOf('drawn with a mouse')), H - 28);
      return mix(rgb, vec3(0.55, 0.45, 0.8), type.x);
    },

    // ---- a column of pixels, and the ribbon it was pulled out into ----
    stretch: ({ p, W, dots }) => {
      const from = 26;
      const tones = (row) => {
        const a = fract(sin(row.mul(12.99)).mul(43758.5)).toVar();
        const own = mix(mix(deep, teal, smoothstep(0, 0.5, a)), hot, smoothstep(0.55, 0.9, a));
        return mix(own, vec3(1), fract(sin(row.mul(78.2)).mul(9631.7)).pow(5).mul(0.8));
      };
      const rgb = mix(deep.mul(0.05), deep.mul(0.24), smoothstep(0, H, p.y).oneMinus().mul(smoothstep(0, 1, p.x.div(W)))).toVar();
      // Two lengths of it, the far one turned over: each stripe a pixel of the column, and
      // along it what its band has done.
      const ribbon = (turnover) => {
        const x = p.x.sub(from).toVar();
        const s = x.div(W.sub(from)).toVar();
        const swing = sin(s.mul(6.4).add(turnover ? 2.6 : 0).add(time.mul(0.13))).mul(turnover ? 38 : 30).mul(smoothstep(0, 0.45, s));
        const middle = float(H / 2).add(swing);
        const half = mix(float(H / 2), abs(cos(s.mul(4.1).add(turnover ? 1.2 : 0.15).add(time.mul(0.09)))).mul(48).add(15), smoothstep(0, 0.42, s)).toVar();
        const v = p.y.sub(middle).div(half).mul(0.5).add(0.5).toVar();
        const row = floor(v.mul(BANDS * 2)).toVar();
        const band = (turnover ? row : float(BANDS * 2 - 1).sub(row)).add(0.5).div(BANDS * 2);
        const was = ears.at(band, ago(x.max(0).mul(turnover ? 0.3 : 0.17).add(turnover ? 14 : 0)));
        // Satin: light where it turns to the lamp.
        const fold = cos(s.mul(8.2).add(v.mul(1.6)).add(turnover ? 2.4 : 0).add(time.mul(0.18)));
        const shine = fold.mul(0.5).add(0.5);
        const lit = tones(row).mul(was.mul(1.35).add(0.16)).mul(shine.mul(1.05).add(0.32)).add(vec3(shine.pow(9)).mul(0.2)).mul(turnover ? 0.5 : 1);
        const cover = clamp(min(v, v.oneMinus()).mul(half).mul(2).mul(dots).add(0.5), 0, 1).mul(smoothstep(-0.5, 0.5, x));
        const shadow = smoothstep(0.95, 1.35, abs(p.y.sub(11).sub(middle)).div(half)).oneMinus().mul(smoothstep(0, 60, x));
        return { lit, cover, shadow };
      };
      const back = ribbon(true);
      rgb.assign(mix(rgb.mul(back.shadow.mul(0.6).oneMinus()), back.lit, back.cover));
      const front = ribbon(false);
      rgb.assign(mix(rgb.mul(front.shadow.mul(0.75).oneMinus()), front.lit, front.cover));
      // The column itself, and each of its pixels pulled out as far as its band is loud now.
      const y = p.y.sub(5).div(H - 10).toVar();
      const lane = y.mul(BANDS).toVar();
      const row = floor(lane);
      const inside = y.greaterThan(0).and(y.lessThan(1));
      const long = ears.heard(float(BANDS - 1).sub(row).add(0.5).div(BANDS)).mul(W.mul(0.62)).add(from).toVar();
      const slot = clamp(float(0.4).sub(abs(fract(lane).sub(0.5))).mul(dots.mul(7.4)).add(0.5), 0, 1);
      const pulled = select(inside, clamp(long.sub(p.x).mul(dots).add(0.5), 0, 1), float(0)).mul(smoothstep(from - 0.5, from + 0.5, p.x));
      const own = tones(row.mul(2)).toVar();
      // They lie over the ribbon, and shade it.
      rgb.mulAssign(select(inside, smoothstep(0, 9, p.x.sub(long)).oneMinus(), float(0)).mul(0.8).oneMinus());
      rgb.assign(mix(rgb, mix(own.mul(1.15).add(0.03), vec3(1), smoothstep(long.sub(4), long.sub(3.4), p.x)), pulled.mul(slot)));
      const column = select(inside.and(p.x.greaterThan(12)).and(p.x.lessThan(from - 3)), float(1), float(0));
      rgb.assign(mix(rgb, mix(own, vec3(1), 0.12), column));
      const frame = max(abs(p.x.sub(17.5)).sub(8.5), abs(p.y.sub(H / 2)).sub(H / 2 - 2.5));
      rgb.assign(mix(rgb, vec3(1), clamp(float(0.8).sub(abs(frame)).mul(dots).add(0.5), 0, 1)));
      const name = typed(p, 'eyedropper', W.sub(14 + widthOf('eyedropper') * 3), H - 44, 3);
      return lay(rgb, name, vec3(1), vec3(0.004));
    },

    // ---- strips of what the member owns and believes, a band to each ----
    bars: ({ q, w, h, big }) => {
      const across = select(big, float(2), float(1)).toVar();
      const down = select(big, float(8), float(4)).toVar();
      const cell = vec2(w.div(across), h.div(down)).toVar();
      const at = min(floor(q.div(cell)), vec2(across, down).sub(1)).toVar();
      const n = at.x.mul(down).add(at.y).toVar();
      const l = q.sub(at.mul(cell)).toVar();
      const long = cell.x.sub(select(at.x.lessThan(across.sub(1)), float(5), float(0))).toVar();
      const tall = cell.y.sub(3).toVar();
      const band = n.add(0.5).div(across.mul(down)).toVar();
      // Round the colour wheel, a strip at a time, as they were collected.
      const hue = n.mul(0.37);
      const tint = clamp(vec3(cos(hue.mul(TAU)), cos(hue.sub(0.33).mul(TAU)), cos(hue.sub(0.67).mul(TAU))).mul(0.5).add(0.42), 0.02, 1).pow(1.7).toVar();
      const filled = ears.heard(band).mul(long).toVar();
      const inFill = clamp(filled.sub(l.x).mul(dot).add(0.5), 0, 1);
      const was = ears.at(band, ago(l.x.mul(0.16)));
      const stripes = smoothstep(0.35, 0.65, abs(fract(l.x.add(l.y).sub(time.mul(9)).div(8)).sub(0.5)).mul(2));
      const rgb = mix(tint.mul(0.1).add(0.012), tint.mul(was.mul(0.95).add(0.4)), inFill).mul(stripes.mul(0.22).add(0.88)).toVar();
      rgb.addAssign(vec3(1).mul(smoothstep(0, 2.2, abs(filled.sub(1.5).sub(l.x))).oneMinus()).mul(inFill).mul(0.55));
      // The gloss, with its edge cut on the slant, and a glint that runs along now and then.
      const slant = l.y.sub(tall.mul(0.56)).add(l.x.sub(long.mul(0.5)).mul(0.03));
      rgb.addAssign(vec3(0.17).mul(smoothstep(-0.5, 0.5, slant).oneMinus()).mul(smoothstep(0, tall, l.y).oneMinus().mul(0.6).add(0.4)));
      const glint = fract(time.mul(0.16).sub(n.mul(0.055))).mul(4).mul(long).sub(l.x).sub(l.y);
      rgb.addAssign(vec3(0.4).mul(smoothstep(0, 9, abs(glint)).oneMinus()));
      const type = typed(vec2(l.x.sub(long), l.y), n, null, tall.sub(8).div(2));
      rgb.assign(lay(rgb, type, vec3(1), vec3(0.004)));
      const edge = min(min(l.x, long.sub(l.x)), min(l.y, tall.sub(l.y)));
      rgb.assign(mix(vec3(0.004), rgb, smoothstep(0.5, 1, edge)));
      return vec4(rgb, select(l.x.lessThan(long).and(l.y.lessThan(tall)), float(1), float(0)));
    },
  };

  // The dragon's mask, in its own rectangle, 0 to 1 both ways from its bottom left.
  const mask = (at) => {
    const read = texture(names.texture, vec2(at.x.mul(NAME_TALL / NAME_WIDE), at.y.oneMinus().add(NAMES.indexOf('dragon')).div(NAMES.length).oneMinus())).toVar();
    const left = at.x.lessThan(0.5);
    // Cold steel, one half in the light and one out of it.
    const facet = mix(vec3(0.06, 0.03, 0.13), mix(vec3(0.95, 0.93, 1), vec3(0.3, 0.2, 0.55), smoothstep(0.15, 0.95, at.y).oneMinus()), read.g.mul(select(left, float(1), float(0.42))));
    const eyes = mix(vec3(1, 0.25, 0.05), vec3(1, 0.9, 0.6), signals.beat).mul(signals.beat.mul(1.6).add(0.55));
    return vec4(mix(facet, eyes, read.b), max(read.r, read.b));
  };

  return { pictures, mask, pointsTo, dispose: () => { names.dispose(); turns.dispose(); } };
}

// The studio both kinds of metal stand in: a sky that is white on a hard horizon and dark
// above, one lamp overhead, and a floor that keeps `tint`. `y` is how far up a point mirrors,
// -1 to 1, and `soft` how much of that a pixel takes in.
export const mirrored = (y, soft, tint) => {
  const sky = mix(mix(vec3(1.25), tint.mul(0.42), smoothstep(0, 0.34, y)), tint.mul(0.06), smoothstep(0.25, 0.75, y));
  const ground = tint.mul(smoothstep(-1, -0.2, y).oneMinus().mul(0.32)).add(0.004);
  return mix(ground, sky, smoothstep(soft.negate(), soft, y)).add(vec3(1.4).mul(smoothstep(0.62, 0.74, y).mul(smoothstep(0.85, 0.93, y).oneMinus())));
};
