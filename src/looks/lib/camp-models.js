// The things at the camp, modelled in code as plain triangles: pines grown branch by branch, a
// tent with its poles and guys, the fire's stones and logs, a log to sit on with a mug on it,
// a stick with something sweet on the end, a spyglass on its legs, and the poles, cord and
// lanterns. All but the lanterns are laid into one mesh, each point with its own paint, so
// that the whole camp is one thing to draw and one shader to make.
import { FIRE, HANGS, LANTERNS, LOG, PINES, POLES, SPYGLASS, TENT, cordAt, groundAt, lanternAt, standAt } from './camp-site.js';
import { randomFrom } from './random.js';

// What a point is made of, for its finish.
export const MADE_OF = { matt: 0, needles: 1, canvas: 2, wood: 3, metal: 4, sweet: 5, coals: 6, stone: 7, lamp: 8 };

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b, by = 1) => [a[0] + b[0] * by, a[1] + b[1] * by, a[2] + b[2] * by];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (v) => {
  const size = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) || 1;
  return [v[0] / size, v[1] / size, v[2] / size];
};
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
// A colour picked by eye, in the linear light the shaders work in.
export const paint = (hex) => [1, 3, 5].map((i) => {
  const n = parseInt(hex.slice(i, i + 2), 16) / 255;
  return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
});

const BARK = paint('#4a4038');
const NEEDLES = [paint('#1f4a41'), paint('#3c6b4c')];
const CANVAS = paint('#d9b36a');
const HEM = paint('#a8743c');
const POLE = paint('#7d6c56');
const CORD = paint('#b8a88c');
const STONE = paint('#77787c');
const CHAR = paint('#1d1815');
const ENAMEL = paint('#b9cfd6');
const RIM = paint('#20303a');
const BRASS = paint('#c79a4a');
const RINGS = paint('#c79a6c');
const SWEET = paint('#fff4e6');

// A mesh as it is made: points with a way they face, a colour, what they are made of, and one
// number more for that (how far out on a branch, how deep in the tent, how burnt).
function heap() {
  // Points of eleven numbers in one array that doubles as it fills: there are hundreds of
  // thousands, and an array made for each would hold up the frame a look is made in.
  const EACH = 11;
  let all = new Float32Array(EACH * 65536);
  let count = 0;
  let place = null;
  const put = (p, n, c, kind, more) => {
    let to = count * EACH;
    if (to + EACH > all.length) {
      const larger = new Float32Array(all.length * 2);
      larger.set(all);
      all = larger;
    }
    if (place) {
      const { at, up, side, near } = place;
      for (let i = 0; i < 3; i++) {
        all[to + i] = at[i] + side[i] * p[0] + up[i] * p[1] + near[i] * p[2];
        all[to + 3 + i] = side[i] * n[0] + up[i] * n[1] + near[i] * n[2];
      }
    } else {
      for (let i = 0; i < 3; i++) {
        all[to + i] = p[i];
        all[to + 3 + i] = n[i];
      }
    }
    all[to + 6] = c[0];
    all[to + 7] = c[1];
    all[to + 8] = c[2];
    all[to + 9] = kind;
    all[to + 10] = more;
    count++;
  };
  // One kind of number out of every point, `size` of them from the `from`th on.
  const taken = (from, size) => {
    const out = new Float32Array(count * size);
    for (let n = 0; n < count; n++) for (let i = 0; i < size; i++) out[n * size + i] = all[n * EACH + from + i];
    return out;
  };
  const three = (a, b, c, n, tone, kind, more = [0, 0, 0]) => {
    const ns = n ?? (() => { const m = unit(cross(sub(b, a), sub(c, a))); return [m, m, m]; })();
    const tones = Array.isArray(tone[0]) ? tone : [tone, tone, tone];
    put(a, ns[0], tones[0], kind, more[0]);
    put(b, ns[1], tones[1], kind, more[1]);
    put(c, ns[2], tones[2], kind, more[2]);
  };
  return {
    three,
    // Everything in another of these, `size` times as big.
    copy(other, size) {
      const from = other.points();
      const [p, n, c] = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
      for (let k = 0; k < other.count; k++) {
        const at = k * EACH;
        for (let i = 0; i < 3; i++) {
          p[i] = from[at + i] * size;
          n[i] = from[at + 3 + i];
          c[i] = from[at + 6 + i];
        }
        put(p, n, c, from[at + 9], from[at + 10]);
      }
    },
    points: () => all,
    // Where, on the ground's own directions, what is put down next goes.
    stand(where) { place = where; },
    done: () => ({ position: taken(0, 3), normal: taken(3, 3), paint: taken(6, 3), stuff: taken(9, 2) }),
    get count() { return count; },
  };
}

// A round bar through `points`, `thick(t)` its radius at the share `t` of its length.
function bar(into, points, thick, tone, kind, { sides = 7, ends = true, more = () => 0, endTone = null } = {}) {
  const rings = points.map((p, i) => {
    const way = unit(sub(points[Math.min(i + 1, points.length - 1)], points[Math.max(i - 1, 0)]));
    const a = unit(cross(way, Math.abs(way[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
    const b = cross(way, a);
    const t = i / (points.length - 1);
    return { t, p, way, spokes: Array.from({ length: sides }, (_, k) => {
      const turn = (k / sides) * Math.PI * 2;
      return add([a[0] * Math.cos(turn), a[1] * Math.cos(turn), a[2] * Math.cos(turn)], b, Math.sin(turn));
    }) };
  });
  const at = (ring, k) => add(ring.p, ring.spokes[k % sides], thick(ring.t));
  const toneAt = (t) => (typeof tone === 'function' ? tone(t) : tone);
  for (let i = 0; i + 1 < rings.length; i++) {
    const [r, q] = [rings[i], rings[i + 1]];
    for (let k = 0; k < sides; k++) {
      const n = [r.spokes[k], r.spokes[(k + 1) % sides], q.spokes[(k + 1) % sides], q.spokes[k]];
      const c = [toneAt(r.t), toneAt(q.t)];
      const m = [more(r.t), more(q.t)];
      into.three(at(r, k), at(r, k + 1), at(q, k + 1), [n[0], n[1], n[2]], [c[0], c[0], c[1]], kind, [m[0], m[0], m[1]]);
      into.three(at(r, k), at(q, k + 1), at(q, k), [n[0], n[2], n[3]], [c[0], c[1], c[1]], kind, [m[0], m[1], m[1]]);
    }
  }
  if (!ends) return;
  for (const [ring, sign] of [[rings[0], -1], [rings[rings.length - 1], 1]]) {
    const n = ring.way.map((v) => v * sign);
    for (let k = 0; k < sides; k++) {
      const [p, q] = sign < 0 ? [at(ring, k + 1), at(ring, k)] : [at(ring, k), at(ring, k + 1)];
      into.three(ring.p, p, q, [n, n, n], endTone ?? toneAt(ring.t), kind, [more(ring.t), more(ring.t), more(ring.t)]);
    }
  }
}

// A shape turned about its own way up through `profile`, points of radius and height.
function turned(into, profile, tone, kind, { sides = 16, at = [0, 0, 0], more = 0 } = {}) {
  const spin = (r, y, k) => [at[0] + r * Math.cos((k / sides) * Math.PI * 2), at[1] + y, at[2] + r * Math.sin((k / sides) * Math.PI * 2)];
  for (let i = 0; i + 1 < profile.length; i++) {
    const [[r0, y0], [r1, y1]] = [profile[i], profile[i + 1]];
    const out = unit([y1 - y0, r0 - r1, 0]);
    for (let k = 0; k < sides; k++) {
      const n = [k, k + 1].map((j) => [out[0] * Math.cos((j / sides) * Math.PI * 2), out[1], out[0] * Math.sin((j / sides) * Math.PI * 2)]);
      into.three(spin(r0, y0, k), spin(r1, y1, k), spin(r1, y1, k + 1), [n[0], n[0], n[1]], tone, kind, [more, more, more]);
      into.three(spin(r0, y0, k), spin(r1, y1, k + 1), spin(r0, y0, k + 1), [n[0], n[1], n[1]], tone, kind, [more, more, more]);
    }
  }
}

// A stone: a ball knocked about, `size` across each way.
function stone(into, at, size, random, tone, kind = MADE_OF.stone, more = 0) {
  const rows = 6;
  const round = 9;
  const bumps = Array.from({ length: 5 }, () => ({ way: unit([random() - 0.5, random() - 0.5, random() - 0.5]), by: 0.12 + random() * 0.3 }));
  const point = (i, k) => {
    const [a, b] = [(i / rows) * Math.PI, ((k % round) / round) * Math.PI * 2];
    const d = [Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)];
    let r = 1;
    // Flats knocked off it.
    for (const { way, by } of bumps) r = Math.min(r, (1 - by) / Math.max(d[0] * way[0] + d[1] * way[1] + d[2] * way[2], 0.2));
    return { p: d.map((n, j) => at[j] + n * r * size[j]), n: d };
  };
  for (let i = 0; i < rows; i++) {
    for (let k = 0; k < round; k++) {
      const [a, b, c, d] = [point(i, k), point(i + 1, k), point(i + 1, k + 1), point(i, k + 1)];
      const face = (x, y, z) => {
        const flat = unit(cross(sub(z.p, x.p), sub(y.p, x.p)));
        const way = flat[0] * x.n[0] + flat[1] * x.n[1] + flat[2] * x.n[2] < 0 ? flat.map((n) => -n) : flat;
        into.three(x.p, z.p, y.p, [x, z, y].map((v) => unit(add(way, v.n, 0.5))), tone, kind, [more, more, more]);
      };
      if (i > 0) face(a, d, b);
      if (i < rows - 1) face(b, d, c);
    }
  }
}

// ---- the pines -----------------------------------------------------------------------------

// A pine `tall`: a trunk that leans a little this way and that, bare to a fifth of the way up but
// for a few dead snags, then boughs in layers, each layer a skirt of them that hangs over the
// one below. A bough is a long leaf of needles folded along its middle, its edge cut into
// fingers, that comes out level and droops. It is dark where it leaves the trunk and pale at
// its tips.
function pine(into, tall, random) {
  const bend = [(random() - 0.5) * 0.05, (random() - 0.5) * 0.05];
  const kink = random() * 6;
  const spine = (t) => [Math.sin(t * 3 + kink) * bend[0] * tall * t, t * tall, Math.sin(t * 2.3 + kink * 2) * bend[1] * tall * t];
  const thick = 0.019 * tall + 0.03;
  bar(into, Array.from({ length: 9 }, (_, i) => spine((i / 8) * 0.97 - 0.012)), (t) => thick * (1 - t * 0.93) * (1 + 0.55 * Math.exp(-t * 26)), BARK, MADE_OF.wood, { sides: 7, ends: false });
  for (let n = 0; n < 5; n++) {
    const t = 0.07 + n * 0.028 + random() * 0.02;
    const turn = random() * 7;
    const from = spine(t);
    bar(into, [from, add(from, [Math.cos(turn), -0.1, Math.sin(turn)], tall * (0.03 + random() * 0.04))], (s) => 0.022 * (1 - s * 0.7), BARK, MADE_OF.wood, { sides: 4, ends: false });
  }
  const bare = 0.17 + random() * 0.05;
  const layers = Math.round(13 + tall * 0.85);
  for (let layer = 0; layer < layers; layer++) {
    const up = (layer / layers) ** 0.94;
    const t = bare + (1 - bare) * up;
    const reach = tall * 0.25 * (1 - up) ** 0.86 * (0.7 + 0.3 * Math.min(up * 7 + 0.2, 1)) + 0.06;
    const boughs = Math.round(11 + 10 * (1 - up));
    const start = random() * 7;
    for (let b = 0; b < boughs; b++) {
      // Every other one a little higher and shorter, to fill between.
      const inner = b % 2;
      const turn = start + ((b + (random() - 0.5) * 0.5) / boughs) * Math.PI * 2;
      const long = reach * (inner ? 0.74 : 1) * (0.82 + random() * 0.34);
      const out = [Math.cos(turn), 0, Math.sin(turn)];
      const flat = [-out[2], 0, out[0]];
      const from = spine(Math.min(t + inner * 0.012 + (random() - 0.5) * 0.008, 0.985));
      const rise = 0.12 + 0.5 * up ** 2;
      const fall = 0.72 - 0.3 * up + random() * 0.12;
      const wide = long * (0.2 + random() * 0.06) + 0.025;
      const tone = mix(NEEDLES[0], NEEDLES[1], random());
      // A point of it: `s` along it, `w` to one side or the other from -1 to 1.
      const at = (s, w) => add(add([from[0], from[1] + long * (rise * s - fall * s * s) - Math.abs(w) * wide * 0.5, from[2]], out, long * s), flat, w * wide);
      const faces = (w, s) => unit([out[0] * (0.25 + s * 0.5) + flat[0] * w * 0.6, 0.8, out[2] * (0.25 + s * 0.5) + flat[2] * w * 0.6]);
      const shade = (s, w) => { const lit = 0.34 + 0.66 * s * (0.6 + 0.4 * Math.abs(w)); return [tone[0] * lit, tone[1] * lit, tone[2] * lit]; };
      const FINGERS = 6;
      for (let k = 0; k < FINGERS; k++) {
        const [s0, s1] = [0.04 + (k / FINGERS) * 0.86, 0.04 + ((k + 1) / FINGERS) * 0.86];
        // Broadest a third of the way out.
        const girth = Math.sin(Math.PI * Math.min(0.2 + ((k + 0.5) / FINGERS) * 0.72, 1)) * (0.85 + random() * 0.3);
        for (const hand of [-1, 1]) {
          const tip = at(Math.min(s1 + 0.16 + random() * 0.05, 1.04), hand * girth);
          const [ma, mb] = [at(s0, 0), at(s1, 0)];
          const corner = at(s0 + 0.03, hand * girth * 0.46);
          const [na, nb, nt] = [faces(0, s0), faces(0, s1), faces(hand, s1)];
          const [ca, cb, ct] = [shade(s0, 0), shade(s1, 0), shade(s1, 1)];
          into.three(ma, corner, tip, [na, faces(hand, s0), nt], [ca, shade(s0, 0.4), ct], MADE_OF.needles, [s0 * 0.7, s0 * 0.8, 0.3 + s1 * 0.7]);
          into.three(ma, tip, mb, [na, nt, nb], [ca, ct, cb], MADE_OF.needles, [s0 * 0.7, 0.3 + s1 * 0.7, s1 * 0.8]);
        }
      }
      into.three(at(0.86, -0.12), at(0.86, 0.12), at(1.12, 0), [faces(0, 1), faces(0, 1), faces(0, 1)], [shade(0.86, 0), shade(0.86, 0), shade(1, 1)], MADE_OF.needles, [0.7, 0.7, 1]);
    }
  }
}

// ---- the tent ------------------------------------------------------------------------------

// A ridge tent, its door towards its own near side: canvas that sags between its poles and
// is pulled out at its hems, one door flap tied back, guys to pegs.
function tent(into) {
  const [half, high, long] = [1.02, 1.62, 2.7];
  const side = (hand, u, v) => {
    // `u` from the door to the back, `v` from the ridge down to the hem.
    const sag = Math.sin(u * Math.PI) * 0.09 * (1 - v * 0.5);
    const dip = Math.sin(v * Math.PI) * 0.1 + Math.sin(u * Math.PI * 4) * Math.sin(v * Math.PI) * 0.018;
    return [hand * (half * v * (1 - dip * 0.4) + 0.012 - dip * 0.12), high * (1 - v) - sag * (1 - v) - dip * 0.55 + 0.03, long * (0.5 - u)];
  };
  const sheet = (at, across, down, flip, tone, more) => {
    const normalAt = (u, v) => {
      const e = 0.01;
      const n = unit(cross(sub(at(Math.min(u + e, 1), v), at(Math.max(u - e, 0), v)), sub(at(u, Math.min(v + e, 1)), at(u, Math.max(v - e, 0)))));
      return flip ? n.map((x) => -x) : n;
    };
    for (let i = 0; i < across; i++) {
      for (let k = 0; k < down; k++) {
        const corner = [[i, k], [i + 1, k], [i + 1, k + 1], [i, k + 1]].map(([a, b]) => [a / across, b / down]);
        const p = corner.map((c) => at(...c));
        const n = corner.map((c) => normalAt(...c));
        const m = corner.map(([u, v]) => more(u, v));
        const t = corner.map(([u, v]) => (typeof tone === 'function' ? tone(u, v) : tone));
        for (const [a, b, c] of flip ? [[0, 3, 2], [0, 2, 1]] : [[0, 1, 2], [0, 2, 3]]) into.three(p[a], p[b], p[c], [n[a], n[b], n[c]], [t[a], t[b], t[c]], MADE_OF.canvas, [m[a], m[b], m[c]]);
      }
    }
  };
  // How near the lamp inside each bit of canvas hangs, which is how brightly it shows through.
  const lit = (p) => 1 / (0.55 + ((p[0] ** 2 + (p[1] - 0.55) ** 2 + (p[2] - 0.15) ** 2) * 1.15));
  const seams = (u, v) => (v > 0.93 || Math.abs(((u * 3) % 1) - 0.5) > 0.475 ? HEM : CANVAS);
  sheet((u, v) => side(-1, u, v), 36, 12, false, seams, (u, v) => lit(side(-1, u, v)));
  sheet((u, v) => side(1, u, v), 36, 12, true, seams, (u, v) => lit(side(1, u, v)));
  // The back wall, and the door: one flap closed, the other rolled to its side.
  const wall = (z, from, to, bulge) => (u, v) => {
    const x = (from + (to - from) * u) * half * v;
    return [x, high * (1 - v) - 0.0 + 0.03, z + bulge * Math.sin(v * Math.PI) * Math.sin(u * Math.PI)];
  };
  sheet(wall(-long / 2, -1, 1, -0.06), 12, 10, false, CANVAS, (u, v) => lit(wall(-long / 2, -1, 1, 0)(u, v)));
  sheet(wall(long / 2, -1, 0.02, 0.05), 8, 10, true, (u, v) => (v > 0.93 || u > 0.94 ? HEM : CANVAS), (u, v) => lit(wall(long / 2, -1, 0, 0)(u, v)));
  bar(into, [[0.06, high - 0.1, long / 2 + 0.02], [0.44, high * 0.52, long / 2 + 0.09], [0.93, 0.06, long / 2 + 0.05]], (t) => 0.05 + 0.055 * Math.sin(t * Math.PI), CANVAS, MADE_OF.canvas, { sides: 8, more: () => 0.55 });
  // What is seen inside: a groundsheet, a roll of bedding and the lamp.
  sheet((u, v) => [(v * 2 - 1) * half * 0.97, 0.035, long * (0.5 - u)], 4, 4, false, paint('#4a3426'), () => 0.9);
  bar(into, [[-0.4, 0.15, 0.3], [0.42, 0.15, 0.2]], () => 0.12, paint('#8f3b34'), MADE_OF.canvas, { sides: 10, more: () => 1.3 });
  bar(into, [[0.32, 0.55, -0.1], [0.32, 0.78, -0.1]], () => 0.07, paint('#ffd9a0'), MADE_OF.lamp, { sides: 8, more: () => 1 });
  // Poles, guys and pegs.
  for (const end of [-1, 1]) {
    bar(into, [[0, 0, end * (long / 2 + 0.02)], [0, high + 0.16, end * (long / 2 + 0.02)]], () => 0.028, POLE, MADE_OF.wood, { sides: 6 });
    const peg = [0, 0.05, end * (long / 2 + 1.05)];
    bar(into, [[0, high + 0.1, end * (long / 2 + 0.02)], peg], () => 0.008, CORD, MADE_OF.matt, { sides: 3, ends: false });
    bar(into, [add(peg, [0, 0.07, end * 0.03]), add(peg, [0, -0.12, -end * 0.06])], () => 0.02, POLE, MADE_OF.wood, { sides: 4 });
  }
  for (const hand of [-1, 1]) for (const u of [0.02, 0.5, 0.98]) {
    const eye = side(hand, u, 0.93);
    const peg = [hand * (half + 0.42), 0.04, eye[2] * 1.06];
    bar(into, [eye, peg], () => 0.007, CORD, MADE_OF.matt, { sides: 3, ends: false });
    bar(into, [add(peg, [hand * 0.03, 0.06, 0]), add(peg, [-hand * 0.04, -0.1, 0])], () => 0.018, POLE, MADE_OF.wood, { sides: 4 });
  }
}

// ---- the rest ------------------------------------------------------------------------------

function hearth(into, random) {
  const ring = 11;
  for (let n = 0; n < ring; n++) {
    const turn = ((n + (random() - 0.5) * 0.35) / ring) * Math.PI * 2;
    const size = 0.15 + random() * 0.07;
    const out = 0.74 + (random() - 0.5) * 0.06;
    stone(into, [Math.cos(turn) * out, size * 0.35, Math.sin(turn) * out], [size * 1.15, size * 0.85, size], random, mix(STONE, CHAR, 0.15 + random() * 0.35));
  }
  // The logs, stood against each other, burning from their middles, and coals under them.
  const logs = 6;
  for (let n = 0; n < logs; n++) {
    const turn = (n / logs) * Math.PI * 2 + 0.4 + random() * 0.4;
    const foot = 0.56 + random() * 0.06;
    const top = [-Math.cos(turn) * 0.1, 0.52 + random() * 0.16, -Math.sin(turn) * 0.1];
    bar(into, Array.from({ length: 6 }, (_, i) => mix([Math.cos(turn) * foot, 0.05, Math.sin(turn) * foot], top, i / 5)), (t) => 0.075 - t * 0.02, (t) => mix(BARK, CHAR, Math.min(t * 2.2, 1)), MADE_OF.coals, { sides: 8, more: (t) => t });
  }
  for (let n = 0; n < 26; n++) {
    const turn = random() * 7;
    const out = Math.sqrt(random()) * 0.48;
    const size = 0.045 + random() * 0.05;
    stone(into, [Math.cos(turn) * out, 0.03 + (0.5 - out) * 0.16, Math.sin(turn) * out], [size, size * 0.8, size], random, CHAR, MADE_OF.coals, 0.85 + random() * 0.4);
  }
}

function seat(into, random) {
  const lie = (t) => [(t - 0.5) * 2.1, 0.26 + Math.sin(t * 5) * 0.015, Math.sin(t * 3) * 0.05];
  bar(into, Array.from({ length: 10 }, (_, i) => lie(i / 9)), (t) => 0.27 + Math.sin(t * 9) * 0.015 - t * 0.03, BARK, MADE_OF.wood, { sides: 14, endTone: RINGS });
  bar(into, [[-0.55, 0.42, 0.02], [-0.72, 0.68, 0.16]], (t) => 0.07 - t * 0.015, BARK, MADE_OF.wood, { sides: 7, endTone: RINGS });
  // The mug: enamel with a dark rim, and a handle.
  const at = [0.42, 0.5, 0.02];
  turned(into, [[0, 0.005], [0.105, 0], [0.115, 0.015], [0.12, 0.19]], ENAMEL, MADE_OF.metal, { at, sides: 18 });
  turned(into, [[0.12, 0.19], [0.128, 0.2], [0.122, 0.21], [0.112, 0.2]], RIM, MADE_OF.metal, { at, sides: 18 });
  turned(into, [[0.112, 0.2], [0.11, 0.15], [0, 0.15]], paint('#2b1a10'), MADE_OF.matt, { at, sides: 18 });
  bar(into, Array.from({ length: 9 }, (_, i) => {
    const turn = -Math.PI / 2 + (i / 8) * Math.PI;
    return [at[0] + 0.115 + Math.cos(turn) * 0.075, at[1] + 0.105 + Math.sin(turn) * 0.062, at[2] + 0.02];
  }), () => 0.013, ENAMEL, MADE_OF.metal, { sides: 6, ends: false });
  stone(into, [-0.9, 0.08, 0.38], [0.2, 0.15, 0.17], random, STONE);
  stone(into, [0.98, 0.06, -0.3], [0.15, 0.12, 0.14], random, STONE);
}

// The stick, from its foot by the seat, over a forked prop, to its end in the heat; and on the
// end of it, what it is for.
export const TOAST = { from: [2.5, 0.1, 1.35], to: [0.62, 1.16, 0.42] };
function toasting(into) {
  const { from, to } = TOAST;
  const way = unit(sub(to, from));
  const bow = (t) => add(mix(from, to, t), [0, 1, 0], -Math.sin(t * Math.PI) * 0.06);
  bar(into, Array.from({ length: 9 }, (_, i) => bow(i / 8)), (t) => 0.024 - t * 0.012, BARK, MADE_OF.wood, { sides: 6 });
  const prop = bow(0.42);
  bar(into, [[prop[0], -0.05, prop[2]], [prop[0], prop[1] - 0.03, prop[2]]], () => 0.022, BARK, MADE_OF.wood, { sides: 5 });
  for (const hand of [-1, 1]) bar(into, [[prop[0], prop[1] - 0.05, prop[2]], [prop[0] + hand * way[2] * 0.07, prop[1] + 0.09, prop[2] - hand * way[0] * 0.07]], () => 0.015, BARK, MADE_OF.wood, { sides: 5 });
  // A little drum with rounded shoulders.
  const middle = add(to, way, -0.05);
  const steps = 12;
  bar(into, Array.from({ length: steps + 1 }, (_, i) => add(middle, way, (i / steps - 0.5) * 0.27)), (t) => 0.115 * (1 - Math.abs(t * 2 - 1) ** 5) ** 0.45 + 0.001, SWEET, MADE_OF.sweet, { sides: 18, more: (t) => t });
}

function spyglass(into) {
  const head = [0, 1.12, 0];
  for (let leg = 0; leg < 3; leg++) {
    const turn = (leg / 3) * Math.PI * 2 + 0.3;
    bar(into, [head, [Math.cos(turn) * 0.46, 0, Math.sin(turn) * 0.46]], (t) => 0.026 - t * 0.01, POLE, MADE_OF.wood, { sides: 6 });
  }
  turned(into, [[0, 0.1], [0.05, 0.08], [0.06, -0.03], [0, -0.05]], BRASS, MADE_OF.metal, { at: head, sides: 10 });
  // Pointed up and away, at the sky behind.
  const way = unit([0.32, 0.62, -0.72]);
  const at = (t) => add(add(head, [0, 0.12, 0]), way, t);
  const tube = (a, b, r, tone) => bar(into, [at(a), at(b)], () => r, tone, MADE_OF.metal, { sides: 14 });
  tube(-0.42, 0.12, 0.062, RIM);
  tube(0.08, 0.6, 0.08, ENAMEL);
  for (const [a, r] of [[-0.44, 0.07], [0.08, 0.088], [0.58, 0.092]]) tube(a, a + 0.04, r, BRASS);
}

function poles(into) {
  for (const { x, y, z } of POLES) {
    into.stand(standAt(x, z, { lift: groundAt(x, z) }));
    bar(into, [[0, -0.1, 0], [0.02, y * 0.5, 0.01], [0, y + 0.06, 0]], (t) => 0.04 - t * 0.012, POLE, MADE_OF.wood, { sides: 7 });
  }
  into.stand(null);
  const steps = 90;
  const on = (t) => {
    const { x, y, z } = cordAt(t);
    return standAt(x, z, { lift: groundAt(x, z) * 0 + y }).at;
  };
  bar(into, Array.from({ length: steps + 1 }, (_, i) => on(i / steps)), () => 0.011, CORD, MADE_OF.matt, { sides: 4, ends: false });
  for (let n = 0; n < LANTERNS; n++) {
    const { x, y, z } = lanternAt(n);
    bar(into, [standAt(x, z, { lift: y + HANGS }).at, standAt(x, z, { lift: y + 0.17 }).at], () => 0.008, CORD, MADE_OF.matt, { sides: 3, ends: false });
  }
}

// Everything at the camp that stands still, as one mesh in the world.
export function campAt(seed = 7) {
  const random = randomFrom(seed);
  const all = heap();
  // A tree of each kind is grown once, and stood wherever one like it is, turned and at its size.
  const grown = new Map();
  for (const { x, z, tall, kind, turn } of PINES) {
    if (!grown.has(kind)) {
      const one = heap();
      pine(one, tall, randomFrom(seed * 31 + kind * 7));
      grown.set(kind, { one, tall });
    }
    const like = grown.get(kind);
    all.stand(standAt(x, z, { lift: groundAt(x, z) - 0.08, turn, lean: 0.1 }));
    all.copy(like.one, tall / like.tall);
  }
  const by = ({ x, z, turn = 0 }) => all.stand(standAt(x, z, { lift: groundAt(x, z), turn }));
  by(TENT);
  tent(all);
  by(FIRE);
  hearth(all, random);
  toasting(all);
  by(LOG);
  seat(all, random);
  by(SPYGLASS);
  spyglass(all);
  poles(all);
  return all.done();
}

// One lantern, its middle at 0: a paper globe with its ribs, a cap and a foot.
export function lanternPiece() {
  const all = heap();
  const rows = 12;
  turned(all, Array.from({ length: rows + 1 }, (_, i) => {
    const a = 0.32 + (i / rows) * (Math.PI - 0.64);
    return [Math.sin(a) * 0.185 * (i % 2 ? 1 : 0.965), -Math.cos(a) * 0.165];
  }), [1, 1, 1], MADE_OF.lamp, { sides: 18, more: 1 });
  turned(all, [[0.062, 0.15], [0.066, 0.18], [0, 0.185]], RIM, MADE_OF.matt, { sides: 12 });
  turned(all, [[0, -0.185], [0.05, -0.18], [0.062, -0.15]], RIM, MADE_OF.matt, { sides: 12 });
  return all.done();
}

// A boulder of radius 1, for scattering.
export function boulderPiece(seed) {
  const all = heap();
  stone(all, [0, 0, 0], [1, 0.72, 0.9], randomFrom(seed), STONE);
  return all.done();
}

// The shell of a cracked planet of radius 1, in pieces: each its own thick plate of the
// surface, with how far out along which way it moves as the shell opens. `piece` holds that
// way, and in its last number 1 on the outer face, going to 0 at the plate's inner edge.
export function shellPieces(seed = 5, plates = 17, fine = 28) {
  const random = randomFrom(seed);
  const middles = Array.from({ length: plates }, (_, n) => {
    const y = 1 - (2 * (n + 0.5)) / plates;
    const turn = n * 2.39996 + random() * 0.9;
    const r = Math.sqrt(1 - y * y);
    return unit([r * Math.cos(turn) + (random() - 0.5) * 0.35, y + (random() - 0.5) * 0.25, r * Math.sin(turn) + (random() - 0.5) * 0.35]);
  });
  // The surface as a cube's faces blown up, each point drawn in towards its own plate's edge.
  const owner = (p) => middles.reduce((best, m, i) => (p[0] * m[0] + p[1] * m[1] + p[2] * m[2] > p[0] * middles[best][0] + p[1] * middles[best][1] + p[2] * middles[best][2] ? i : best), 0);
  // The plates found a little way round `p`, the same whichever face of the cube asks.
  const about = (p, far) => {
    const side = unit(cross(p, Math.abs(p[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
    const up = cross(side, p);
    return Array.from({ length: 8 }, (_, n) => owner(add(add(p, side, Math.cos((n * Math.PI) / 4) * far), up, Math.sin((n * Math.PI) / 4) * far)));
  };
  const position = [];
  const normal = [];
  const piece = [];
  const put = (p, n, m, outer) => {
    position.push(...p);
    normal.push(...n);
    piece.push(...m, outer);
  };
  const INNER = 0.74;
  const faces = [[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 1, 0], [0, 0, 1], [1, 0, 0]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [0, 1, 0], [1, 0, 0]]];
  for (const [out, a, b] of faces) {
    const at = (i, k) => unit(add(add(out, a, Math.tan(((i / fine) * 2 - 1) * Math.PI / 4)), b, Math.tan(((k / fine) * 2 - 1) * Math.PI / 4)));
    const cells = Array.from({ length: fine }, (_, i) => Array.from({ length: fine }, (_, k) => owner(at(i + 0.5, k + 0.5))));
    // A corner where plates meet is moved onto the line half way between them, or where three
    // meet onto the point between all three: left on the grid, the edges would be drawn in steps.
    const settled = (i, k) => {
      const p = at(i, k);
      const onEdge = i === 0 || k === 0 || i === fine || k === fine;
      const round = onEdge ? about(p, 1 / fine) : [cells[i - 1][k - 1], cells[i][k - 1], cells[i - 1][k], cells[i][k]];
      const [x, y, z] = [...new Set(round)].map((n) => middles[n]);
      if (!y) return p;
      if (z) {
        const between = unit(cross(sub(x, y), sub(y, z)));
        const way = between[0] * p[0] + between[1] * p[1] + between[2] * p[2];
        return Math.abs(way) > 0.995 ? between.map((v) => v * Math.sign(way)) : p;
      }
      const over = unit(sub(x, y));
      return unit(add(p, over, -(p[0] * over[0] + p[1] * over[1] + p[2] * over[2])));
    };
    for (let i = 0; i < fine; i++) {
      for (let k = 0; k < fine; k++) {
        const mine = cells[i][k];
        const m = middles[mine];
        const c = [settled(i, k), settled(i + 1, k), settled(i + 1, k + 1), settled(i, k + 1)];
        for (const [x, y, z] of [[0, 1, 2], [0, 2, 3]]) for (const v of [x, y, z]) put(c[v], c[v], m, 1);
        // A wall inwards along each side that meets another plate, or the cube face's own edge.
        [[0, 1, i, k - 1], [1, 2, i + 1, k], [2, 3, i, k + 1], [3, 0, i - 1, k]].forEach(([x, y, ni, nk]) => {
          const inside = ni >= 0 && nk >= 0 && ni < fine && nk < fine;
          const beyond = inside ? cells[ni][nk] : owner(unit(add(add(out, a, Math.tan((((ni + 0.5) / fine) * 2 - 1) * Math.PI / 4)), b, Math.tan((((nk + 0.5) / fine) * 2 - 1) * Math.PI / 4))));
          if (beyond === mine) return;
          const [p, q] = [c[x], c[y]];
          const [pi, qi] = [p.map((n) => n * INNER), q.map((n) => n * INNER)];
          const n = unit(cross(sub(q, p), p));
          const facing = n[0] * m[0] + n[1] * m[1] + n[2] * m[2] > n[0] * p[0] + n[1] * p[1] + n[2] * p[2] ? n.map((v) => -v) : n;
          for (const [v, o] of [[p, 1], [pi, 0], [qi, 0], [p, 1], [qi, 0], [q, 1]]) put(v, facing, m, o);
        });
      }
    }
  }
  return { position: new Float32Array(position), normal: new Float32Array(normal), piece: new Float32Array(piece) };
}
