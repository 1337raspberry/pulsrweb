// A great cantilever railway bridge of the 1880s, member by member: three towers of steel
// tube on granite piers, arms of tube and lattice reaching out from each, and lighter spans
// hung between the arms' ends. The measurements are those of a real one over a Scottish
// firth, whose towers stand 110 metres over high water and whose two great spans are 521.
// Plain arithmetic, with nothing of three.js in it, so that it can be checked in tests.
//
// The bridge has its own axes: `s` along it from the middle of the nearest tower, `y` up from
// the water, and `c` across it, over 0 on the side that is seen. Lengths are in world units
// unless they are said to be metres.
import { randoms } from './basalt.js';

// How many metres a world unit is.
export const METRES = 1.25;
const m = (metres) => metres / METRES;

// The way the bridge runs over the ground, in degrees to the right of straight ahead, and
// where the seen foot of the nearest tower's far end stands (x, z).
const HEADING = (32 * Math.PI) / 180;
const FOOT_AT = [-17.5, -14];

// Heights: the piers' tops, the towers' tops, the rails, and the top and foot of an arm's end.
const PIER = m(5.5);
const TOP = m(110);
export const RAILS = m(48.2);
const END_TOP = m(58);
const END_FOOT = m(44.5);
// Half the width across, at the towers' feet, at their tops, and all along the top.
export const HALF_FOOT = m(18.3);
const HALF_TOP = m(5);
// Half the length of each tower along the bridge, how far an arm reaches, and the hung span.
const TOWER_HALF = [m(22.1), m(39.6), m(22.1)];
const ARM = m(207.3);
const HUNG = m(106.7);
// An arm's bays, each shorter than the last, as shares of its reach.
const BAYS = [0, 0.222, 0.42, 0.594, 0.748, 0.883, 1];
// How sharply the foot of an arm curves up from the pier.
const ARCHED = 1.75;
// The radius of the great tubes at a tower and at an arm's end.
const TUBE = [m(1.83), m(0.8)];

export const ALONG = [Math.sin(HEADING), -Math.cos(HEADING)];
export const ACROSS = [Math.cos(HEADING), Math.sin(HEADING)];
// The middle of the nearest tower, over the ground.
export const MIDDLE = [0, 1].map((i) => FOOT_AT[i] - TOWER_HALF[0] * ALONG[i] - HALF_FOOT * ACROSS[i]);
// The middles of the three towers along the bridge.
export const TOWERS = (() => {
  const at = [0];
  for (const n of [1, 2]) at.push(at[n - 1] + TOWER_HALF[n - 1] + ARM * 2 + HUNG + TOWER_HALF[n]);
  return at;
})();
// The seen face's nearest arm: from where along the bridge it starts to where it ends.
export const NEAR_ARM = [TOWER_HALF[0], TOWER_HALF[0] + ARM];

// The world point at `s`, `y`, `c` of the bridge's own axes.
export const worldAt = ([s, y, c]) => [
  MIDDLE[0] + ALONG[0] * s + ACROSS[0] * c, y, MIDDLE[1] + ALONG[1] * s + ACROSS[1] * c,
];

const mixed = (a, b, t) => a + (b - a) * t;

// The arm at the share `u` of its reach out from the tower: the height and half width of its
// foot and of its top.
const footOf = (u) => [PIER + (END_FOOT - PIER) * (1 - (1 - u) ** ARCHED), mixed(HALF_FOOT, HALF_TOP * 0.98, u)];
const topOf = (u) => [mixed(TOP, END_TOP, u), HALF_TOP];

// The foot and the top of the bridge's seen face at `s`, each `[y, c]`, wherever along it.
export function faceAt(s) {
  for (let n = 0; n < 3; n++) {
    const out = Math.abs(s - TOWERS[n]) - TOWER_HALF[n];
    if (out <= 0) return { foot: [PIER, HALF_FOOT], top: [TOP, HALF_TOP] };
    if (out <= ARM) return { foot: footOf(out / ARM), top: topOf(out / ARM) };
  }
  return { foot: footOf(1), top: topOf(1) };
}

// Every member, as `{ kind, from, to, wide, deep }`: `kind` is `tube` (then `wide` is
// its radius at either end), or `lattice`, a box of four angles laced together (then `wide` is
// how wide it is in the plane of the truss and `deep` across that); `from` and `to` are in
// the bridge's own axes.
export function members() {
  const all = [];
  const tube = (from, to, a, b = a) => all.push({ kind: 'tube', from, to, wide: [a, b], deep: 0 });
  const lattice = (from, to, wide, deep = wide) => all.push({ kind: 'lattice', from, to, wide: [wide, wide], deep });
  const SIDES = [1, -1];

  TOWERS.forEach((middle, n) => {
    const half = TOWER_HALF[n];
    const foot = (end, side) => [middle + end * half, PIER, side * HALF_FOOT];
    const head = (end, side) => [middle + end * half, TOP, side * HALF_TOP];
    const up = (end, side, t) => foot(end, side).map((x, i) => mixed(x, head(end, side)[i], t));
    for (const side of SIDES) {
      for (const end of [-1, 1]) tube(foot(end, side), head(end, side), TUBE[0], TUBE[0] * 0.92);
      // The tower's own side: a cross of tubes from foot to head, tied along its foot and top.
      tube(foot(-1, side), head(1, side), TUBE[0] * 0.66);
      tube(foot(1, side), head(-1, side), TUBE[0] * 0.66);
      tube(foot(-1, side), foot(1, side), TUBE[0] * 0.62);
      lattice(head(-1, side), head(1, side), m(3.6), m(2.6));
      lattice(up(-1, side, 0.5), up(1, side, 0.5), m(2.2), m(1.8));
    }
    // Across the bridge the legs lean in to one another, crossed with lattice in stages.
    const stages = [0, 0.27, 0.5, 0.72, 0.9, 1];
    for (const end of [-1, 1]) {
      stages.forEach((t, i) => {
        lattice(up(end, 1, t), up(end, -1, t), m(i === 0 ? 2.4 : 1.9), m(1.9));
        if (!i) return;
        lattice(up(end, 1, stages[i - 1]), up(end, -1, t), m(1.5), m(1.3));
        lattice(up(end, -1, stages[i - 1]), up(end, 1, t), m(1.5), m(1.3));
      });
    }

    for (const way of [-1, 1]) {
      const out = (u) => middle + way * (half + ARM * u);
      const low = (u, side) => [out(u), footOf(u)[0], side * footOf(u)[1]];
      const high = (u, side) => [out(u), topOf(u)[0], side * topOf(u)[1]];
      const radius = (u) => mixed(TUBE[0], TUBE[1], u);
      BAYS.slice(1).forEach((u, i) => {
        const was = BAYS[i];
        const thin = 1 - 0.55 * was;
        for (const side of SIDES) {
          // The great tube underneath, in straight lengths that follow the arch.
          const lengths = 3;
          for (let k = 0; k < lengths; k++) {
            const [a, b] = [k, k + 1].map((x) => mixed(was, u, x / lengths));
            tube(low(a, side), low(b, side), radius(a), radius(b));
          }
          // The top, pulled on, is lattice; so are the ties that slope down from it. What is
          // pressed on, sloping up from the foot, is tube.
          lattice(high(was, side), high(u, side), m(3.4) * thin, m(2.6) * thin);
          tube(low(was, side), high(u, side), m(1.25) * thin, m(1.05) * thin);
          lattice(high(was, side), low(u, side), m(2.3) * thin, m(1.7) * thin);
        }
        // Between the two sides: a brace straight across at each joint, and a cross in the bay.
        lattice(low(u, 1), low(u, -1), m(1.8) * thin, m(1.6) * thin);
        lattice(low(was, 1), low(u, -1), m(1.35) * thin, m(1.2) * thin);
        lattice(low(was, -1), low(u, 1), m(1.35) * thin, m(1.2) * thin);
        lattice(high(u, 1), high(u, -1), m(1.3) * thin, m(1.1) * thin);
        lattice(high(was, 1), high(u, -1), m(0.9) * thin, m(0.9) * thin);
        // Where strut and tie cross, a frame carries the railway between the sides.
        const cross = mixed(was, u, 0.52);
        const at = (side) => [out(cross), RAILS - m(4.4), side * mixed(footOf(cross)[1], HALF_TOP, 0.55)];
        lattice(at(1), at(-1), m(1.9) * thin, m(1.4) * thin);
        if (i < 3) {
          for (const side of SIDES) lattice([out(cross), RAILS - m(4.4), side * m(3.4)], [out(cross), footOf(cross)[0], side * m(3.4)], m(1.2), m(1.2));
          lattice([out(cross), footOf(cross)[0], footOf(cross)[1]], [out(cross), footOf(cross)[0], -footOf(cross)[1]], m(1.5), m(1.4));
        }
      });
    }

    // The span hung from this tower's arm and the next one's.
    if (n === 2) return;
    const start = middle + half + ARM;
    const parts = 8;
    const bow = (t) => END_TOP + m(4.5) * 4 * t * (1 - t);
    for (const side of SIDES) {
      const c = side * HALF_TOP * 0.98;
      for (let k = 0; k < parts; k++) {
        const [a, b] = [k / parts, (k + 1) / parts];
        const [p, q] = [start + HUNG * a, start + HUNG * b];
        lattice([p, bow(a), c], [q, bow(b), c], m(1.5), m(1.3));
        lattice([p, END_FOOT, c], [q, END_FOOT, c], m(1.5), m(1.3));
        lattice([p, END_FOOT, c], [q, bow(b), c], m(1), m(0.8));
        lattice([p, bow(a), c], [q, END_FOOT, c], m(1), m(0.8));
        if (k) lattice([p, END_FOOT, c], [p, bow(a), c], m(1), m(0.8));
      }
    }
    for (let k = 1; k < parts; k++) lattice([start + (HUNG * k) / parts, bow(k / parts), HALF_TOP], [start + (HUNG * k) / parts, bow(k / parts), -HALF_TOP], m(0.8), m(0.8));
  });

  // The railway's own girders, right through the bridge from end to end.
  const ends = [TOWERS[0] - TOWER_HALF[0] - ARM, TOWERS[2] + TOWER_HALF[2] + ARM];
  const length = m(24);
  for (let s = ends[0]; s < ends[1] - 1; s += length) {
    for (const side of SIDES) lattice([s, RAILS - m(2.6), side * m(3.1)], [Math.min(s + length, ends[1]), RAILS - m(2.6), side * m(3.1)], m(3.4), m(0.7));
  }
  return all;
}

const sub = (a, b) => a.map((x, i) => x - b[i]);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => {
  const size = Math.hypot(...a) || 1;
  return a.map((x) => x / size);
};

// The members cut into the pieces they are drawn from, as `{ tube, lattice, far }`, each a
// list of `{ matrix, size, middle }`: `matrix`, sixteen numbers, takes a piece one unit long
// and one wide to its place in the world; `size` is how wide, long and deep it is, and a number
// of its own from 0 to 1; and `far`, for a box of lattice drawn plain, has how many panels it
// is instead. A member further than `near` from the world point `eye` is `far`.
export function pieces(all, { eye, near }) {
  const made = { tube: [], lattice: [], farTube: [], farLattice: [] };
  const next = randoms(1890);
  const side = [ACROSS[0], 0, ACROSS[1]];
  for (const { kind, from, to, wide, deep } of all) {
    const a = worldAt(from), b = worldAt(to);
    const way = sub(b, a);
    const length = Math.hypot(...way);
    const y = unit(way);
    // The box lies with its sides in the plane of the truss, or upright where it runs across.
    const flat = Math.abs(y[0] * side[0] + y[2] * side[2]) > 0.8 ? [0, 1, 0] : side;
    const x = unit(cross(y, flat));
    const z = cross(x, y);
    const put = (into, t0, t1, w, d, last) => {
      const long = length * (t1 - t0);
      const at = a.map((p, i) => p + way[i] * t0);
      into.push({
        matrix: [x[0] * w, x[1] * w, x[2] * w, 0, y[0] * long, y[1] * long, y[2] * long, 0, z[0] * d, z[1] * d, z[2] * d, 0, ...at, 1],
        size: [w, long, d, last],
        middle: at.map((p, i) => p + way[i] * (t1 - t0) * 0.5),
      });
    };
    const isFar = (t) => Math.hypot(...a.map((p, i) => p + way[i] * t - eye[i])) > near;
    if (kind === 'tube') {
      const count = Math.max(1, Math.round(length / m(4.9)));
      for (let n = 0; n < count; n++) {
        const w = mixed(wide[0], wide[1], (n + 0.5) / count);
        put(isFar((n + 0.5) / count) ? made.farTube : made.tube, n / count, (n + 1) / count, w, w, next());
      }
    } else {
      const count = Math.max(1, Math.round(length / (wide[0] * 1.12)));
      const far = isFar(0.5);
      if (far) put(made.farLattice, 0, 1, wide[0], deep, count);
      else for (let n = 0; n < count; n++) put(made.lattice, n / count, (n + 1) / count, wide[0], deep, next());
    }
  }
  return made;
}

// A mesh being put together: flat pieces, each with corners of its own.
function sheet() {
  const position = [], normal = [], uv = [], index = [];
  return {
    // Four corners in order round it, counter-clockwise as it is seen, and where each is in
    // the plate it belongs to: across it and along it.
    quad(corners, at) {
      const n = unit(cross(sub(corners[1], corners[0]), sub(corners[2], corners[0])));
      const first = position.length / 3;
      corners.forEach((p, i) => {
        position.push(...p);
        normal.push(...n);
        uv.push(...at[i]);
      });
      index.push(first, first + 1, first + 2, first, first + 2, first + 3);
    },
    // A plate from `a` to `b`, `wide` across along `over`, and `thick` out along `out`: its
    // four long faces.
    plate(a, b, over, out, wide, thick, ends = [0, 1]) {
      const y = unit(sub(b, a));
      const corner = (p, u, v) => p.map((x, i) => x + over[i] * wide * u + out[i] * thick * v);
      const right = cross(over, out);
      const turned = right[0] * y[0] + right[1] * y[1] + right[2] * y[2] > 0;
      const face = (p, q, across) => {
        const ring = [corner(a, ...p), corner(a, ...q), corner(b, ...q), corner(b, ...p)];
        const at = [[across[0], ends[0]], [across[1], ends[0]], [across[1], ends[1]], [across[0], ends[1]]];
        if (turned) this.quad(ring, at);
        else this.quad(ring.reverse(), at.reverse());
      };
      face([0.5, 0.5], [-0.5, 0.5], [1, 0]);
      face([-0.5, -0.5], [0.5, -0.5], [0, 1]);
      face([-0.5, 0.5], [-0.5, -0.5], [0, 0]);
      face([0.5, -0.5], [0.5, 0.5], [0, 0]);
    },
    done: () => ({ position: Float32Array.from(position), normal: Float32Array.from(normal), uv: Float32Array.from(uv), index: Uint32Array.from(index) }),
  };
}

// How wide the angles at a lattice box's corners and the flats that lace it are, as shares of
// the box, and how thick.
const ANGLE = 0.17;
const FLAT = 0.105;
const THICK = 0.022;

// One panel of a lattice box, a unit each way, standing on its middle: angles up its
// corners, a cross of flats on each face with a plate where they meet, and a batten round
// its foot.
export function latticePiece() {
  const made = sheet();
  const faces = [[[1, 0, 0], [0, 0, 1]], [[0, 0, 1], [1, 0, 0]], [[-1, 0, 0], [0, 0, -1]], [[0, 0, -1], [-1, 0, 0]]];
  for (const [out, over] of faces) {
    const at = (u, y, lift = 0) => [0, 1, 2].map((i) => out[i] * (0.5 - THICK + lift) + over[i] * u + (i === 1 ? y : 0));
    for (const end of [-1, 1]) made.plate(at(end * (0.5 - ANGLE / 2), 0), at(end * (0.5 - ANGLE / 2), 1), over, out, ANGLE, THICK * 2);
    // One flat of the cross lies inside the angles and the other inside that.
    const reach = 0.5 - ANGLE * 0.6;
    for (const [end, lift] of [[1, -THICK * 1.6], [-1, -THICK * 3.4]]) {
      const a = at(-reach * end, 0.03, lift), b = at(reach * end, 0.97, lift);
      const y = unit(sub(b, a));
      made.plate(a, b, unit(cross(y, out)), out, FLAT, THICK * 1.5);
    }
    made.plate(at(-0.36, 0.06, -THICK * 0.8), at(0.36, 0.06, -THICK * 0.8), [0, 1, 0], out, 0.13, THICK * 1.4, [0, 1]);
    made.plate(at(-0.09, 0.5, -THICK * 0.6), at(0.09, 0.5, -THICK * 0.6), [0, 1, 0], out, 0.18, THICK * 1.2, [0.3, 0.6]);
  }
  return made.done();
}

// The profile of a length of tube: how far along it, and how far out, as a share of its
// radius. A lap plate goes round the joint and stands proud of it, and a rib half way.
const PROFILE = [[0, 1.02], [0.085, 1.02], [0.088, 1], [0.485, 1], [0.488, 1.016], [0.512, 1.016], [0.515, 1], [0.912, 1], [0.915, 1.02], [1, 1.02]];

// A length of tube with a radius of 1 and a length of 1, `around` sides to it.
export function tubePiece(around, plain = false) {
  const profile = plain ? [[0, 1], [1, 1]] : PROFILE;
  const position = [], normal = [], uv = [], index = [];
  for (let n = 0; n < profile.length - 1; n++) {
    const [[y0, r0], [y1, r1]] = [profile[n], profile[n + 1]];
    // What stands up from the tube faces along it, all but.
    const lean = r0 === r1 ? 0 : Math.sign(r0 - r1);
    const first = position.length / 3;
    for (let i = 0; i <= around; i++) {
      const turn = (i / around) * Math.PI * 2;
      const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
      for (const [y, r] of [[y0, r0], [y1, r1]]) {
        position.push(cos * r, y, sin * r);
        normal.push(...unit([cos * (lean ? 0.3 : 1), lean, sin * (lean ? 0.3 : 1)]));
        uv.push(i / around, y);
      }
    }
    for (let i = 0; i < around; i++) {
      const at = first + i * 2;
      index.push(at, at + 1, at + 2, at + 2, at + 1, at + 3);
    }
  }
  return { position: Float32Array.from(position), normal: Float32Array.from(normal), uv: Float32Array.from(uv), index: Uint32Array.from(index) };
}

// The piers, a drum of granite under every foot: each its middle over the ground.
export function piers() {
  const all = [];
  TOWERS.forEach((middle, n) => {
    for (const end of [-1, 1]) for (const side of [1, -1]) all.push(worldAt([middle + end * TOWER_HALF[n], 0, side * HALF_FOOT]));
  });
  return all;
}
// A pier from its foot under the water to its top: `[radius, height]`, out and up.
export const PIER_PROFILE = [
  [m(8.6), -m(4)], [m(8.2), m(1.4)], [m(7.95), m(3.7)], [m(8.35), m(3.75)], [m(8.35), m(4.5)], [m(7.7), m(4.6)], [m(7.7), m(5)], [m(3.2), m(5.1)], [m(2.7), m(6.2)], [0, m(6.2)],
];

// ---- the lamps -----------------------------------------------------------------------

// The bar visualiser: a run of lamps up the seen face for each band, the bass nearest. The
// first stands this far out along the arm, and each gap is this many times the last, so
// that they keep apart on the screen as they go away.
export const BANDS = 24;
const FIRST = NEAR_ARM[0] + 3.4;
const GAP = 5.6;
const WIDENS = 1.1;
// How far off the face they hang, how far over the tube a run starts, and how high a run
// may be, `away` ahead of the eye and with its foot `over` higher than that: no higher than
// is in the picture, with a little over for the camera's drift.
const OFF = 0.9;
const OVER = 2.6;
const TALLEST = (away, over) => away * 0.385 - over;
// Lamps to a run.
export const LAMPS = 18;

export const runAt = (n) => FIRST + (GAP * (WIDENS ** n - 1)) / (WIDENS - 1);
// Which run is at `s`, as a number that may lie between two: the numbers that go into it,
// for a shader to work it out as `log(max(s - first, 0) * grows + 1) / rate`.
export const RUN_AT = { first: FIRST, grows: (WIDENS - 1) / GAP, rate: Math.log(WIDENS) };

// The runs: each `{ from, way, long }`, its foot in the world, which way it goes, of length
// 1, and its length. `eye` is where it is seen from.
export function runs(eye) {
  return Array.from({ length: BANDS }, (_, n) => {
    const s = runAt(n);
    const { foot, top } = faceAt(s);
    const low = worldAt([s, foot[0] + OVER, foot[1] + OFF]);
    const high = worldAt([s, top[0], top[1] + OFF]);
    const way = sub(high, low);
    const whole = Math.hypot(...way);
    const tallest = TALLEST(eye[2] - low[2], low[1] - eye[1]);
    return { from: low, way: unit(way), long: Math.min(whole - 1.5, tallest) };
  });
}

// The lamps along the great tube, which light one after another on a beat: from the pier out
// to the arm's end, along the hung span and down the next arm. Each its place in the world
// and how far along the bridge it is.
const TUBE_LAMPS = m(4.6);
export function tubeLamps() {
  const all = [];
  for (let s = NEAR_ARM[0] + 1.6; s < TOWERS[1] - TOWER_HALF[1]; s += TUBE_LAMPS) {
    const { foot } = faceAt(s);
    all.push({ at: worldAt([s, foot[0] + TUBE[0] * 0.75, foot[1] + TUBE[0] * 0.95]), s });
  }
  return all;
}

// ---- the small things ----------------------------------------------------------------

// Bars of the thickness `wide` from one world point to another, as `pieces` has them.
const bar = (a, b, wide, deep = wide) => {
  const way = sub(b, a);
  const y = unit(way);
  const x = unit(cross(y, Math.abs(y[1]) > 0.9 ? [ACROSS[0], 0, ACROSS[1]] : [0, 1, 0]));
  const z = cross(x, y);
  return { matrix: [...x.map((n) => n * wide), 0, ...way, 0, ...z.map((n) => n * deep), 0, ...a, 1], size: [wide, Math.hypot(...way), deep, 0], middle: a };
};
// The ladders the runs of lamps hang on, with rungs on the nearest `RUNGED` of them, and the
// painters' walk on top of the seen tube: a hand rail either side of it on posts.
const RUNGED = 12;
const LADDER = 0.62;
const WALK = { half: 0.62, high: 1.05, post: m(2.3) };
export function fittings(hung) {
  const all = [];
  hung.forEach(({ from, way, long }, n) => {
    const at = (up, over) => from.map((x, i) => x + way[i] * up + [ALONG[0], 0, ALONG[1]][i] * over - [ACROSS[0], 0, ACROSS[1]][i] * 0.28);
    for (const over of [-LADDER / 2, LADDER / 2]) all.push(bar(at(-OVER * 0.7, over), at(long + 1, over), 0.075));
    if (n >= RUNGED) return;
    const every = long / LAMPS / 2;
    for (let up = every / 2 - OVER * 0.5; up < long; up += every) all.push(bar(at(up, -LADDER / 2), at(up, LADDER / 2), 0.05));
  });
  const spots = [];
  for (let s = NEAR_ARM[0] + 2.4; s < NEAR_ARM[1]; s += WALK.post) spots.push(s);
  for (const side of [-1, 1]) {
    const at = (s, up) => {
      const { foot } = faceAt(s);
      const radius = mixed(TUBE[0], TUBE[1], (s - NEAR_ARM[0]) / ARM);
      return worldAt([s, foot[0] + radius * 0.93 + up, foot[1] + side * WALK.half * (radius / TUBE[0])]);
    };
    spots.forEach((s, i) => {
      all.push(bar(at(s, -0.2), at(s, WALK.high), 0.06));
      if (!i) return;
      for (const up of [WALK.high, WALK.high * 0.55]) all.push(bar(at(spots[i - 1], up), at(s, up), 0.05));
    });
  }
  return all;
}

// ---- the bridge as the water shows it ------------------------------------------------

// A picture of the bridge from the side: how much of what is behind it is hidden at each
// point, from `from` to `to` along it and up from the water to `high`.
export const SIDE = { from: -60, to: TOWERS[2] + 60, high: TOP + 4, across: 3072, up: 224 };
// How much of a lattice box is steel, seen from the side.
const LACED = 0.62;
export function sideView(all) {
  const { from, to, high, across, up } = SIDE;
  const open = new Float32Array(across * up).fill(1);
  const perS = across / (to - from), perY = up / high;
  for (const { kind, from: a, to: b, wide } of all) {
    const p = [(a[0] - from) * perS, a[1] * perY], q = [(b[0] - from) * perS, b[1] * perY];
    const solid = kind === 'tube' ? 1 : LACED;
    const half = kind === 'tube' ? Math.max(...wide) : wide[0] / 2;
    // The picture's cells are not square: distances are worked out in world units.
    const reach = half + 1 / Math.min(perS, perY);
    const [i0, i1] = [Math.min(p[0], q[0]) - reach * perS, Math.max(p[0], q[0]) + reach * perS];
    const [j0, j1] = [Math.min(p[1], q[1]) - reach * perY, Math.max(p[1], q[1]) + reach * perY];
    const ds = b[0] - a[0], dy = b[1] - a[1];
    const size = ds * ds + dy * dy;
    if (size < 1e-6) continue;
    const soft = 0.5 / Math.min(perS, perY);
    for (let i = Math.max(0, Math.floor(i0)); i <= Math.min(across - 1, i1); i++) {
      const s = (i + 0.5) / perS + from - a[0];
      for (let j = Math.max(0, Math.floor(j0)); j <= Math.min(up - 1, j1); j++) {
        const y = (j + 0.5) / perY - a[1];
        const t = Math.min(Math.max((s * ds + y * dy) / size, 0), 1);
        const off = Math.hypot(s - ds * t, y - dy * t);
        const cover = Math.min(Math.max((half - off) / (2 * soft) + 0.5, 0), 1) * solid;
        if (cover > 0) open[j * across + i] *= 1 - cover;
      }
    }
  }
  return Uint8Array.from(open, (x) => Math.round((1 - x) * 255));
}
