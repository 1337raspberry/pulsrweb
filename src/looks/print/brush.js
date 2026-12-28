// What a drawing in ink is made with besides its strokes: the paper it is on, drops of ink that
// fly off the brush, and an ear for the hits that fling them.
//
// Places are in heights, as `createPage` has them.
import { Vector2, Vector4 } from 'three/webgpu';
import { abs, atan, float, length, mix, select, smoothstep, step, uniform, vec2, vec4 } from 'three/tsl';
import { mx_noise_float } from '../lib/noise.js';

// The paper: off-white with a tooth, a few fibres and old damp, or black card on a dark
// background. `p` is a point in heights.
export const paperOf = (c) => (p) => {
  const damp = mx_noise_float(p.mul(1.7).add(3.1)).mul(0.6).add(mx_noise_float(p.mul(4.3)).mul(0.4));
  const tooth = mx_noise_float(p.mul(vec2(310, 330)));
  const fibre = smoothstep(0.52, 0.75, mx_noise_float(vec2(p.x.mul(24).add(p.y.mul(17)), p.y.mul(150).sub(p.x.mul(60)))));
  const shade = damp.mul(0.028).add(tooth.mul(0.022)).sub(fibre.mul(0.02));
  return mix(c.background.mul(shade.mul(2.6).add(1)).add(shade.max(0).mul(0.012)), c.background.mul(shade.add(0.995)), c.light);
};

// How fast a drop of ink falls, in heights a second a second, and how long one takes to dry
// away to nothing, in seconds.
const FALLS = 1.5;
const DRIES = 2.6;
// How far from lettering a drop is kept, in heights: as far as a large one spreads.
const CLEAR = 0.022;
// Drops of ink in the air and where they land: `fling` throws some, and each flies, falls,
// spatters where its flight ends and dries there.
// `clear` is how many places are kept clear of it, for lettering: no drop is seen in one, or
// lands there.
export function createSpray(c, page, { most = 320, order = 3, depth = 0, clear = 0 } = {}) {
  const places = Array.from({ length: clear }, () => ({ box: uniform(new Vector4(9, 9, 0, 0)), corner: uniform(new Vector2()) }));
  const covers = (at) => places.reduce((sum, { box, corner }) => {
    const off = abs(at.sub(page.pinned(box.xy, corner)));
    return sum.add(step(off.x, box.z).mul(step(off.y, box.w)));
  }, float(0));
  const clock = uniform(0);
  let next = 0;
  const marks = page.marks(most, {
    order, depth,
    // a: its speed along x and y, when it was thrown, how long it flies; b: its size, its
    // seed, how far it is drawn out where it lands, and which ink.
    move: (m) => {
      const age = clock.sub(m.a.z).max(0);
      const flown = age.min(m.a.w);
      const speed = vec2(m.a.x, m.a.y.sub(flown.mul(FALLS)));
      const landed = step(m.a.w, age);
      const at = m.at.add(m.a.xy.mul(flown)).sub(vec2(0, flown.mul(flown).mul(FALLS / 2)));
      const ends = m.at.add(m.a.xy.mul(m.a.w)).sub(vec2(0, m.a.w.mul(m.a.w).mul(FALLS / 2)));
      const left = smoothstep(DRIES * 0.55, DRIES, age).oneMinus().mul(step(covers(at).add(covers(ends)), 0.5));
      const stretch = mix(length(speed).mul(0.9).add(1), m.b.z, landed);
      return { at, turn: atan(speed.y, speed.x), size: vec2(stretch, 1).mul(m.b.x.mul(left).mul(landed.mul(0.35).add(1))) };
    },
    colour: (q) => {
      const from = q.at.sub(0.5).mul(2.6);
      const rim = length(from).add(mx_noise_float(from.mul(1.4).add(q.b.y)).mul(0.35));
      const soft = page.px.mul(2.6).div(q.size.y.max(1e-5));
      const age = clock.sub(q.a.z).div(DRIES);
      const ink = select(q.b.w.lessThan(0.5), c.ink, c.stops[2]);
      return vec4(mix(ink, c.stops[1], smoothstep(0.25, 0.9, age).mul(0.8)), smoothstep(float(1).sub(soft), soft.add(1), rim).oneMinus().mul(0.94));
    },
  });
  for (let i = 0; i < most; i++) marks.set(i, { a: [0, 0, -99, 0] });
  marks.count(most);
  return {
    mesh: marks.mesh,
    // Keeps place `i` clear: from (x, y) to (x + w, y + h) as set out, pinned to `corner`.
    keep(i, [x, y, w, h], corner) {
      places[i].box.value.set(x + w / 2, y + h / 2, w / 2 + CLEAR, h / 2 + CLEAR);
      places[i].corner.value.set(...corner);
    },
    // `count` drops from `from` towards `way` (radians) at about `speed` heights a second.
    fling(from, { way, open = 0.5, speed = 0.8, count = 12, size = 0.007, ink = 0, spread = 0.01 }) {
      for (let k = 0; k < count; k++) {
        const angle = way + (Math.random() + Math.random() - 1) * open;
        const fast = speed * (0.25 + Math.random());
        marks.set(next, {
          x: from[0] + (Math.random() - 0.5) * spread, y: from[1] + (Math.random() - 0.5) * spread, w: 1, h: 1,
          a: [Math.cos(angle) * fast, Math.sin(angle) * fast, clock.value, 0.08 + Math.random() * 0.42],
          b: [size * (0.16 + Math.random() ** 6) * 2.4, Math.random() * 100, 1 + Math.random() ** 2 * 1.6, ink ? 1 : 0],
        });
        next = (next + 1) % most;
      }
    },
    update(dt) { clock.value += dt; },
  };
}

// How far a level has to jump to be a hit.
const RISE = 0.22;
// Tells a sudden rise in the bands from `from` to `to` (0 to 1) from a slow swell: what it
// gives back, called once a frame, is how strong a hit it is, 0 most of the time. At least
// `rest` seconds pass between two.
export function hitsOf(ears, from, to, { rest = 0.12 } = {}) {
  const first = Math.floor(from * ears.bands);
  const last = Math.max(first + 1, Math.round(to * ears.bands));
  let slow = 0;
  let wait = 0;
  return (dt) => {
    let level = 0;
    for (let i = first; i < last; i++) level = Math.max(level, ears.now[i]);
    const jump = level - slow;
    slow += (level - slow) * (1 - Math.exp(-dt / (level < slow ? 0.09 : 0.05)));
    wait -= dt;
    if (jump < RISE || level < 0.35 || wait > 0) return 0;
    wait = rest;
    return Math.min(1, level);
  };
}
