// The minidisc deck's parts, modelled: plate, boards, motor, rails, sled, gears, springs and
// screws, every edge with a bevel to catch the light. A part says what it is made of in two
// attributes of its own, so that all of them are drawn by one material: `paint` (red, green,
// blue, and 1 for metal) and `finish` (how rough, which pattern, and for a turned part the
// middle it was turned about). See deck-works.js for the measurements they share.
import { BoxGeometry, BufferGeometry, CapsuleGeometry, CatmullRomCurve3, CylinderGeometry, ExtrudeGeometry, Float32BufferAttribute, LatheGeometry, Matrix4, Path, Shape, TorusGeometry, TubeGeometry, Vector2, Vector3 } from 'three/webgpu';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { randomFrom } from './random.js';
import { DISC, GLASS, LIVE_AT } from './deck-works.js';

// The patterns a finish may have: none, brushed in straight lines, turned on a lathe, a
// circuit board's own print, or moulded in plastic, with the line where the mould's halves met.
export const PATTERN = { none: 0, brushed: 1, turned: 2, board: 3, moulded: 4 };
// The heights, in world units: the plate everything is screwed to, the boards' tops (the
// main one under the plate, seen through its window, and the display's behind the disc),
// the rails' middle, and the bottom of it all.
export const LEVEL = { plate: -3, board: -3.75, rear: -1.5, rail: -2.35, floor: -5.6 };
// The main board, the display's and the sled motor's, as x and z from and to, and how high the
// last one's top is.
export const BOARDS = { main: [[-16, 1.4], [-11.4, 9.5]], rear: [[-13.5, 17.5], [-15.4, -11.9]], side: [[13.1, 18.5], [-9.6, -2.6]] };
export const SIDE = -2.4;
// The cartridge, in world units: half its width and depth, how far its corners are rounded,
// the heights of its foot, its floor, the seam its two halves meet at and its top, and how
// thick the walls are.
export const SHELL = { half: [11.35, 10.95], corner: 0.9, foot: -0.75, floor: -0.56, seam: 0.5, top: 0.84, wall: 0.34 };
// Where its lid is cut away: at which z on the left and on the right, how far in front of the live row (radians),
// and at which radius it goes round the hub and round the disc's rim.
export const CUT = { left: 1.3, right: 3.2, beside: 0.21, hub: 2.95, rim: 10.4 };
// The recess in the lid the shutter slides in, from one x to the other and how far in from the
// front edge; the window in its floor, as x from and to and how far in from the edge it starts;
// and the shutter: its size, how high its face is, and the x of its left end open and shut.
export const RECESS = { from: -9.5, to: 2, deep: 7.3 };
export const WINDOW = { x: [-1.5, 1.6], edge: 0.5 };
export const SHUTTER = { wide: 7.2, deep: 7.25, thick: 0.07, at: 0.76, open: -9.35, shut: -5.3 };
// The paper label on the lid: its middle in x and z, and its size.
export const LABEL = { at: [6.6, 9.15], wide: 7.6, high: 2.5 };
// The gears, in the sled's own frame (x along the rails): each where it stands, how many
// teeth, how tall and at what height. Both are on one post: the worm on the motor's shaft turns
// the large one, and the brass one under it pushes the sled's rack. A gear is `TOOTH` in radius
// for each of its teeth.
export const TOOTH = 0.105;
// The motor's worm: its middle in the world, on the large gear's far side, its shaft along x.
export const WORM = { at: [12.39, -1.2, -0.61], radius: 0.42 };
// The rack on the sled: where along the sled it starts and ends, and how far from the sled's
// middle it lies. It reaches the pinion wherever the sled is.
export const RACK = { from: 0.5, to: 7.4, z: -2.45 };
export const GEARS = [
  { at: [11.9, -4.3], teeth: 26, tall: 0.34, y: -1.2, paint: 'nylon', spokes: 5 },
  { at: [11.9, -4.3], teeth: 16, tall: 0.46, y: -1.62, paint: 'brass', spokes: 0 },
];
// How far round the pinion is with the sled at `x`: its teeth stand in the rack's gaps.
export const pinionAt = (x) => (x + RACK.from - GEARS[1].at[0] - 0.02 * TOOTH * Math.PI * 2) / (GEARS[1].teeth * TOOTH);

// What the parts are made of, by night and by day: the deck is black and bare metal at night,
// and by day the same machine in white plastic.
const PAINTS = (day) => ({
  plate: { paint: day ? [0.36, 0.37, 0.39, 1] : [0.44, 0.45, 0.48, 1], rough: 0.3, pattern: PATTERN.brushed },
  steel: { paint: [0.78, 0.79, 0.81, 1], rough: 0.14 },
  casting: { paint: [0.74, 0.76, 0.8, 1], rough: 0.24, pattern: PATTERN.brushed },
  rail: { paint: [0.86, 0.87, 0.9, 1], rough: 0.035 },
  turned: { paint: [0.72, 0.73, 0.76, 1], rough: 0.17, pattern: PATTERN.turned },
  brass: { paint: [0.88, 0.62, 0.26, 1], rough: 0.2 },
  gold: { paint: [0.95, 0.68, 0.28, 1], rough: 0.24 },
  copper: { paint: [0.9, 0.4, 0.2, 1], rough: 0.24 },
  black: { paint: day ? [0.78, 0.77, 0.73, 0] : [0.026, 0.027, 0.032, 0], rough: 0.36, pattern: PATTERN.moulded },
  case: { paint: day ? [0.8, 0.79, 0.76, 0] : [0.012, 0.012, 0.015, 0], rough: 0.5 },
  chip: { paint: [0.02, 0.02, 0.023, 0], rough: 0.42 },
  magnet: { paint: [0.14, 0.14, 0.15, 1], rough: 0.4 },
  nylon: { paint: day ? [0.85, 0.84, 0.8, 0] : [0.7, 0.68, 0.62, 0], rough: 0.4, pattern: PATTERN.moulded },
  zinc: { paint: [0.72, 0.69, 0.56, 1], rough: 0.2 },
  red: { paint: [0.5, 0.02, 0.015, 0], rough: 0.3 },
  ribbon: { paint: [0.85, 0.27, 0.03, 0], rough: 0.24 },
  board: { paint: [0.012, 0.085, 0.045, 0], rough: 0.25, pattern: PATTERN.board },
  ceramic: { paint: [0.48, 0.36, 0.24, 0], rough: 0.45 },
  blue: { paint: [0.02, 0.06, 0.2, 0], rough: 0.3 },
  silver: { paint: [0.8, 0.8, 0.82, 1], rough: 0.28 },
  lens: { paint: [0.05, 0.02, 0.09, 0], rough: 0.02 },
  slot: { paint: [0.01, 0.01, 0.01, 0], rough: 0.7 },
});

const ROUND = 28;

const at = (geometry, x, y, z) => geometry.translate(x, y, z);
const box = (w, h, d, bevel = 0.05, steps = 2) => new RoundedBoxGeometry(w, h, d, steps, Math.min(bevel, w / 2.01, h / 2.01, d / 2.01));
// A shape turned about the upright, from points of radius and height, bottom first.
const lathe = (points, steps = ROUND) => new LatheGeometry(points.map(([r, y]) => new Vector2(Math.max(r, 1e-4), y)), steps);
// A cylinder from the height `foot` to `head`, its two rims bevelled.
const turnedRod = (radius, foot, head, bevel = 0.05, steps = ROUND) => {
  const b = Math.min(bevel, radius * 0.5, (head - foot) * 0.45);
  return lathe([[0, foot], [radius - b, foot], [radius - b, foot], [radius, foot + b], [radius, foot + b], [radius, head - b], [radius, head - b], [radius - b, head], [radius - b, head], [0, head]], steps);
};
// The outline `shape` (drawn in x and -z) as a slab whose top is at the height `top`.
const slab = (shape, top, tall, bevel = 0.05, curve = 10) => new ExtrudeGeometry(shape, {
  depth: Math.max(tall - bevel * 2, 0.001), bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: curve,
}).rotateX(-Math.PI / 2).translate(0, top - tall + bevel, 0);

const ring = (r) => new Path().absarc(0, 0, r, 0, Math.PI * 2, true);
export function roundedOutline(kind, x0, y0, x1, y1, r) {
  const s = new kind();
  s.moveTo(x0 + r, y0);
  s.lineTo(x1 - r, y0);
  s.absarc(x1 - r, y0 + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x1, y1 - r);
  s.absarc(x1 - r, y1 - r, r, 0, Math.PI / 2, false);
  s.lineTo(x0 + r, y1);
  s.absarc(x0 + r, y1 - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(x0, y0 + r);
  s.absarc(x0 + r, y0 + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}

// A gear's outline: teeth with sloping flanks and rounded-off tips, a bore, and holes between
// its spokes.
function gearOutline(teeth, spokes, bore) {
  const s = new Shape();
  const r = teeth * TOOTH;
  const step = (Math.PI * 2) / teeth;
  // Each tooth as shares of its step and of the tooth's own height about the pitch line.
  const flank = [[-0.29, -1.2], [-0.2, -0.35], [-0.13, 0.65], [-0.08, 0.95], [0.08, 0.95], [0.13, 0.65], [0.2, -0.35], [0.29, -1.2]];
  for (let i = 0; i < teeth; i++) {
    for (const [a, h] of flank) {
      const t = (i + a) * step;
      const out = r + h * TOOTH * 1.9;
      s[i === 0 && a === flank[0][0] ? 'moveTo' : 'lineTo'](Math.cos(t) * out, Math.sin(t) * out);
    }
  }
  s.closePath();
  s.holes.push(ring(bore));
  const [inner, outer] = [r * 0.34, r * 0.76];
  for (let i = 0; i < spokes; i++) {
    const hole = new Path();
    const [from, to] = [((i + 0.12) / spokes) * Math.PI * 2, ((i + 0.88) / spokes) * Math.PI * 2];
    hole.absarc(0, 0, outer, from, to, false);
    hole.absarc(0, 0, inner, to - 0.12, from + 0.12, true);
    hole.closePath();
    s.holes.push(hole);
  }
  return s;
}

// A coil spring between two points, `turns` times round.
function spring(a, b, radius, thick, turns) {
  const from = new Vector3(...a);
  const way = new Vector3(...b).sub(from);
  const long = way.length();
  way.normalize();
  const side = new Vector3(0, 1, 0).cross(way).normalize();
  const up = way.clone().cross(side);
  const points = [];
  const steps = turns * 14;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const turn = t * turns * Math.PI * 2;
    points.push(from.clone().addScaledVector(way, t * long).addScaledVector(side, Math.cos(turn) * radius).addScaledVector(up, Math.sin(turn) * radius));
  }
  return new TubeGeometry(new CatmullRomCurve3(points), steps * 2, thick, 6);
}

// A flat ribbon `wide` across along `path` (points of x and y), lying across z.
function ribbon(path, wide, z) {
  const curve = new CatmullRomCurve3(path.map(([x, y]) => new Vector3(x, y, z)));
  const steps = 60;
  const out = [];
  const points = curve.getPoints(steps);
  for (let i = 0; i < steps; i++) {
    const [p, q] = [points[i], points[i + 1]];
    for (const lift of [0, -0.05]) {
      const quad = [[p.x, p.y + lift, z - wide / 2], [p.x, p.y + lift, z + wide / 2], [q.x, q.y + lift, z + wide / 2], [q.x, q.y + lift, z - wide / 2]];
      const order = lift ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3];
      for (const n of order) out.push(...quad[n]);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(out, 3));
  geometry.computeVertexNormals();
  return geometry;
}

export function buildParts(day) {
  const paints = PAINTS(day);
  const random = randomFrom(1992);
  // A list parts are put into, each with what it is made of, to be joined into one shape.
  const gathering = () => {
    const parts = [];
    const put = (name, geometry, middle = null) => {
      const { paint, rough, pattern = PATTERN.none } = paints[name];
      let about = middle ?? [0, 0];
      // A mould parts half way up what it makes.
      if (pattern === PATTERN.moulded) {
        geometry.computeBoundingBox();
        about = [(geometry.boundingBox.min.y + geometry.boundingBox.max.y) / 2, 0];
      }
      const plain = geometry.index ? geometry.toNonIndexed() : geometry;
      if (plain !== geometry) geometry.dispose();
      for (const key of Object.keys(plain.attributes)) if (key !== 'position' && key !== 'normal') plain.deleteAttribute(key);
      const count = plain.attributes.position.count;
      const painted = new Float32Array(count * 4);
      const finished = new Float32Array(count * 4);
      const [red, green, blue, metal] = paint;
      const [across, back] = about;
      for (let i = 0; i < count * 4; i += 4) {
        painted[i] = red;
        painted[i + 1] = green;
        painted[i + 2] = blue;
        painted[i + 3] = metal;
        finished[i] = rough;
        finished[i + 1] = pattern;
        finished[i + 2] = across;
        finished[i + 3] = back;
      }
      plain.setAttribute('paint', new Float32BufferAttribute(painted, 4));
      plain.setAttribute('finish', new Float32BufferAttribute(finished, 4));
      parts.push(plain);
      return plain;
    };
    const join = () => {
      // What was put in last stands on what was put in first, and is drawn before it, so that
      // what it hides is not worked out for nothing.
      const whole = mergeGeometries([...parts].reverse());
      for (const part of parts) part.dispose();
      return whole;
    };
    return { put, join, parts };
  };

  // A pan-headed screw with a cross cut in it, its head's foot at the height `y`.
  const screw = (put, x, y, z, r = 0.42, paint = 'zinc') => {
    const head = new Shape().absarc(0, 0, r, 0, Math.PI * 2, false);
    const cut = new Path();
    const [a, b] = [r * 0.13, r * 0.62];
    const cross = [[a, a], [b, a], [b, -a], [a, -a], [a, -b], [-a, -b], [-a, -a], [-b, -a], [-b, a], [-a, a], [-a, b], [a, b]].reverse();
    cross.forEach(([u, v], i) => cut[i ? 'lineTo' : 'moveTo'](u, v));
    cut.closePath();
    head.holes.push(cut);
    const turn = random() * Math.PI;
    put(paint, at(slab(head, r * 0.55, r * 0.55, r * 0.14, 8).rotateY(turn), x, y, z));
    put('slot', at(new CylinderGeometry(r * 0.7, r * 0.7, 0.02, 12), x, y + r * 0.12, z));
    // The washer under it.
    put('steel', at(turnedRod(r * 1.35, 0, 0.06, 0.02, 20), x, y - 0.03, z));
  };

  // A chip `w` by `d` on a board at the height `y`, with legs on two sides or all four.
  const chip = (put, x, y, z, w, d, all, tall = 0.26, step = 0.2) => {
    put('chip', at(box(w, tall, d, 0.05, 1), x, y + tall / 2 + 0.05, z));
    const leg = (lx, lz, along) => {
      put('silver', at(new BoxGeometry(along ? 0.2 : 0.085, 0.04, along ? 0.085 : 0.2), lx, y + 0.03, lz));
      put('silver', at(new BoxGeometry(along ? 0.09 : 0.085, 0.05, along ? 0.085 : 0.09), lx - (along ? Math.sign(lx - x) * 0.12 : 0), y + 0.13, lz - (along ? 0 : Math.sign(lz - z) * 0.12)));
    };
    for (let i = -w / 2 + 0.2; i <= w / 2 - 0.15; i += step) for (const s of [-1, 1]) leg(x + i, z + s * (d / 2 + 0.17), false);
    if (all) for (let i = -d / 2 + 0.2; i <= d / 2 - 0.15; i += step) for (const s of [-1, 1]) leg(x + s * (w / 2 + 0.17), z + i, true);
    // The mark at its first leg.
    put('ceramic', at(new CylinderGeometry(0.06, 0.06, 0.012, 10), x - w / 2 + 0.2, y + tall + 0.052, z + d / 2 - 0.2));
  };
  // A small can on a board: an electrolytic capacitor, with a sleeve and a scored top.
  const can = (put, x, y, z, r, tall, paint = 'blue') => {
    put(paint, at(lathe([[r * 0.9, 0], [r, 0.06], [r, 0.2], [r * 0.95, 0.25], [r, 0.3], [r, tall - 0.07], [r * 0.93, tall]], 24), x, y, z));
    put('silver', at(turnedRod(r * 0.9, tall - 0.05, tall + 0.01, 0.02, 24), x, y, z));
    for (const turn of [0, Math.PI / 2]) put('slot', at(new BoxGeometry(r * 1.3, 0.012, 0.035).rotateY(turn + 0.4), x, y + tall + 0.012, z));
  };
  // A resistor or a capacitor the size of a grain of rice.
  const grain = (put, x, y, z, turn, dark) => {
    const quarter = turn ? Math.PI / 2 : 0;
    put(dark ? 'chip' : 'ceramic', at(new BoxGeometry(0.3, 0.13, 0.2).rotateY(quarter), x, y + 0.09, z));
    for (const s of [-1, 1]) {
      const off = 0.17 * s;
      put('silver', at(new BoxGeometry(0.08, 0.145, 0.21).rotateY(quarter), x + (turn ? 0 : off), y + 0.09, z + (turn ? off : 0)));
    }
  };

  const still = gathering();
  const { put } = still;
  // What stands in the sled's own frame is turned to lie along the live row.
  const turnedPut = (name, geometry, about) => {
    const turned = geometry.rotateY(LIVE_AT);
    const middle = about && [about[0] * Math.cos(LIVE_AT) + about[1] * Math.sin(LIVE_AT), about[1] * Math.cos(LIVE_AT) - about[0] * Math.sin(LIVE_AT)];
    return put(name, turned, middle);
  };

  // ---- the plate and what is under it ------------------------------------------------------

  const plate = new Shape([[-24, -20], [26, -20], [26, 26], [-24, 26]].map(([x, y]) => new Vector2(x, y)));
  plate.holes.push(roundedOutline(Path, -13.2, -7.2, -3.3, 9.2, 0.7));
  // The slot the sled runs in, turned with it.
  const slot = roundedOutline(Path, 2.4, -2.75, 17.6, 2.75, 0.6).getPoints(8).map((p) => new Vector2(
    p.x * Math.cos(LIVE_AT) - p.y * Math.sin(LIVE_AT), p.x * Math.sin(LIVE_AT) + p.y * Math.cos(LIVE_AT),
  ));
  plate.holes.push(new Path(slot));
  put('plate', slab(plate, LEVEL.plate, 0.3, 0.07, 8));
  put('case', at(new BoxGeometry(70, 0.2, 70), 0, LEVEL.floor, 0));

  // The main board, under the window, and what is on it.
  const [[x0, x1], [z0, z1]] = BOARDS.main;
  put('board', at(box(x1 - x0, 0.2, z1 - z0, 0.03, 1), (x0 + x1) / 2, LEVEL.board - 0.1, (z0 + z1) / 2));
  chip(put, -8.4, LEVEL.board, -2.6, 3.4, 3.4, true);
  chip(put, -9.9, LEVEL.board, 3.4, 3.0, 1.5, false);
  chip(put, -5.4, LEVEL.board, 3.9, 1.5, 2.2, false);
  chip(put, -11.1, LEVEL.board, -6.9, 1.6, 1.6, true);
  can(put, -5.0, LEVEL.board, -6.6, 0.55, 1.15);
  can(put, -6.7, LEVEL.board, -7.2, 0.42, 0.9, 'chip');
  put('silver', at(box(1.5, 0.45, 0.6, 0.2, 3), -4.9, LEVEL.board + 0.26, 0.9));
  for (let i = 0; i < 46; i++) grain(put, -12.4 + Math.floor(random() * 22) * 0.42, LEVEL.board, [-5.2, 0.6, 1.5, 5.7, 6.3][i % 5] + (random() < 0.5 ? 0 : 0.3), random() < 0.3, random() < 0.5);

  // ---- the display's board, behind the disc ------------------------------------------------

  const [[u0, u1], [w0, w1]] = BOARDS.rear;
  put('board', at(box(u1 - u0, 0.2, w1 - w0, 0.03, 1), (u0 + u1) / 2, LEVEL.rear - 0.1, (w0 + w1) / 2));
  for (const x of [u0 + 0.6, 1.6, u1 - 0.6]) {
    put('brass', at(new CylinderGeometry(0.34, 0.34, LEVEL.rear - LEVEL.plate - 0.2, 6), x, (LEVEL.rear + LEVEL.plate) / 2 - 0.1, w1 - 0.6));
    screw(put, x, LEVEL.rear + 0.03, w1 - 0.6, 0.36);
  }
  chip(put, 5.2, LEVEL.rear, -13.2, 3.2, 1.7, true);
  chip(put, -5.4, LEVEL.rear, -13.1, 2.6, 1.3, false);
  can(put, -8.6, LEVEL.rear, -13, 0.72, 1.7);
  can(put, -10.4, LEVEL.rear, -13.2, 0.6, 1.4);
  can(put, 9.4, LEVEL.rear, -12.9, 0.6, 1.5, 'chip');
  can(put, 10.9, LEVEL.rear, -13.3, 0.46, 1.1);
  // The coil of the display's own supply: copper wound round a ring.
  for (let i = 0; i < 26; i++) {
    const turn = (i / 26) * Math.PI * 2;
    const loop = new CapsuleGeometry(0.17, 0.32, 3, 8).rotateY(-turn);
    put('copper', at(loop, 13.4 + Math.cos(turn) * 0.72, LEVEL.rear + 0.42, -13.1 + Math.sin(turn) * 0.72));
  }
  for (let i = 0; i < 34; i++) grain(put, -3.4 + Math.floor(random() * 36) * 0.42, LEVEL.rear, -12.4 - (i % 3) * 0.55, random() < 0.4, random() < 0.5);
  // The display's pins, into the board.
  for (let i = 0; i < 44; i++) put('silver', at(new BoxGeometry(0.09, 1.5, 0.06).rotateX(-0.3), GLASS.at[0] - 11 + i * 0.51, LEVEL.rear + 0.6, -14.75));

  // ---- the display's frame -----------------------------------------------------------------

  const lean = new Matrix4().makeRotationX(-GLASS.lean).setPosition(...GLASS.at);
  const framed = (name, geometry) => put(name, geometry.applyMatrix4(lean));
  const [half, tall] = [GLASS.wide / 2, GLASS.high / 2];
  const bezel = roundedOutline(Shape, -half - 0.7, -tall - 0.65, half + 0.7, tall + 0.6, 0.45);
  bezel.holes.push(roundedOutline(Path, -half, -tall, half, tall, 0.2));
  framed('black', new ExtrudeGeometry(bezel, { depth: 0.7, bevelThickness: 0.09, bevelSize: 0.09, bevelOffset: -0.09, bevelSegments: 3, curveSegments: 6 }).translate(0, 0, -0.25));
  framed('case', at(new BoxGeometry(GLASS.wide + 1, GLASS.high + 1, 0.4), 0, 0, -0.6));
  for (const s of [-1, 1]) {
    // The brackets that hold it, bent from sheet.
    put('steel', at(box(0.16, 5.4, 2.2, 0.06, 2), GLASS.at[0] + s * (half + 0.85), 0.2, -15.9));
    put('steel', at(box(1.7, 0.16, 2.2, 0.06, 2), GLASS.at[0] + s * (half + 1.6), LEVEL.plate + 0.1, -15.9));
    screw(put, GLASS.at[0] + s * (half + 1.7), LEVEL.plate + 0.2, -15.6);
  }

  // ---- the motor and the rails ---------------------------------------------------------------

  put('magnet', turnedRod(2.55, LEVEL.plate, -1.75, 0.16, 56));
  put('turned', turnedRod(2.2, -1.75, -1.35, 0.1, 56));
  for (let i = 0; i < 3; i++) {
    const turn = i * (Math.PI * 2 / 3) + 1.05;
    screw(put, Math.cos(turn) * 3.25, LEVEL.plate + 0.03, Math.sin(turn) * 3.25, 0.34);
  }

  const rail = (z) => new CylinderGeometry(0.27, 0.27, 15.5, 32, 1).rotateZ(Math.PI / 2).translate(10.05, LEVEL.rail, z);
  for (const z of [-1.95, 1.95]) {
    turnedPut('rail', rail(z));
    // A saddle at each end, a clamp over the rail and the screw that holds it.
    for (const x of [2.75, 17.35]) {
      turnedPut('black', at(box(0.95, 1.15, 1.15, 0.12, 3), x, LEVEL.rail - 0.15, z));
      const s = Math.sign(z);
      turnedPut('steel', at(box(0.6, 0.09, 1.7, 0.03, 1), x, LEVEL.rail + 0.44, z + s * 0.4));
    }
  }
  const off = (x, z) => [x * Math.cos(LIVE_AT) + z * Math.sin(LIVE_AT), z * Math.cos(LIVE_AT) - x * Math.sin(LIVE_AT)];
  for (const z of [-3.0, 3.0]) {
    const [sx, sz] = off(17.35, z);
    screw(put, sx, LEVEL.plate + 0.03, sz, 0.34);
  }

  // ---- the gears' posts, and the motor that turns them ----------------------------------------

  const [post, high] = [GEARS[0].at, GEARS[0].y];
  turnedPut('steel', at(turnedRod(0.22, LEVEL.plate, high + 0.42, 0.05, 24), post[0], 0, post[1]), post);
  turnedPut('brass', at(turnedRod(0.4, 0, 0.08, 0.03, 24), post[0], high + 0.28, post[1]), post);
  // The motor lies along x behind the large gear: a drawn steel can with flats, its end cap
  // with two tags, a bearing, and the cradle that is screwed down over it.
  const [wx, wy, wz] = WORM.at;
  const along = (points, steps = 40) => lathe(points, steps).rotateZ(-Math.PI / 2);
  put('silver', at(along([[0.3, 0], [0.86, 0], [0.92, 0.06], [0.92, 2.3], [0.86, 2.36], [0.3, 2.36]]), wx + 1.6, wy, wz));
  put('brass', at(along([[0.18, -0.2], [0.34, -0.2], [0.38, -0.15], [0.38, 0.02]], 28), wx + 1.6, wy, wz));
  put('black', at(along([[0, 2.34], [0.84, 2.34], [0.84, 2.62], [0.76, 2.7], [0, 2.7]]), wx + 1.6, wy, wz));
  for (const s of [-1, 1]) put('gold', at(box(0.4, 0.05, 0.2, 0.02, 1), wx + 4.4, wy + 0.3, wz + s * 0.35));
  for (const x of [2.3, 3.4]) {
    put('steel', at(along([[0.93, 0], [0.99, 0.02], [0.99, 0.26], [0.93, 0.28]]), wx + x, wy, wz));
    for (const s of [-1, 1]) screw(put, wx + x + 0.14, LEVEL.plate + 0.05, wz + s * 1.35, 0.26, 'steel');
    put('steel', at(box(0.34, 0.08, 3.4, 0.03, 1), wx + x + 0.14, LEVEL.plate + 0.05, wz));
    put('steel', at(box(0.28, 1.1, 0.1, 0.03, 1), wx + x + 0.14, LEVEL.plate + 0.6, wz + 0.95));
  }
  // The far bearing of the worm's shaft, moulded.
  put('black', at(box(0.5, 1.5, 0.9, 0.1, 3), wx - 1.45, wy - 0.55, wz));

  // ---- the motor's own board --------------------------------------------------------------------

  const [[s0, s1], [v0, v1]] = BOARDS.side;
  put('board', at(box(s1 - s0, 0.16, v1 - v0, 0.03, 1), (s0 + s1) / 2, SIDE - 0.08, (v0 + v1) / 2));
  for (const [x, z] of [[s0 + 0.45, v0 + 0.45], [s0 + 0.45, v1 - 0.45], [s1 - 0.45, v1 - 0.45]]) {
    put('brass', at(new CylinderGeometry(0.3, 0.3, SIDE - LEVEL.plate - 0.16, 6), x, (SIDE + LEVEL.plate) / 2 - 0.08, z));
    screw(put, x, SIDE + 0.03, z, 0.28);
  }
  chip(put, 15.0, SIDE, -6.3, 1.5, 1.1, false, 0.24, 0.17);
  can(put, 14.0, SIDE, -8.2, 0.46, 1.15);
  can(put, 15.3, SIDE, -8.4, 0.38, 0.85, 'chip');
  // A choke: enamelled wire wound on a bobbin, every turn of it.
  put('chip', at(turnedRod(0.62, 0, 0.1, 0.03, 28), 16.7, SIDE, -7.4));
  for (let i = 0; i < 9; i++) put('copper', at(new TorusGeometry(0.46, 0.038, 6, 32).rotateX(Math.PI / 2), 16.7, SIDE + 0.15 + i * 0.076, -7.4));
  put('chip', at(turnedRod(0.62, 0.82, 0.92, 0.03, 28), 16.7, SIDE, -7.4));
  // A trimmer with a brass slot, a row of gold contacts, and small parts in rows.
  put('blue', at(box(0.62, 0.42, 0.62, 0.05, 2), 14.1, SIDE + 0.22, -4.6));
  put('brass', at(turnedRod(0.2, 0, 0.07, 0.02, 20), 14.1, SIDE + 0.42, -4.6), [14.1, -4.6]);
  put('slot', at(new BoxGeometry(0.3, 0.02, 0.05).rotateY(0.6), 14.1, SIDE + 0.49, -4.6));
  put('black', at(box(2.5, 0.42, 0.5, 0.06, 2), 15.9, SIDE + 0.21, -3.15));
  for (let i = 0; i < 9; i++) put('gold', at(box(0.13, 0.1, 0.36, 0.03, 1), 14.86 + i * 0.26, SIDE + 0.43, -3.1));
  for (let i = 0; i < 14; i++) grain(put, 13.9 + (i % 7) * 0.45, SIDE, i < 7 ? -5.25 : -7.15 + (i % 2) * 0.05, false, i % 3 === 0);
  // Its two wires to the motor's tags.
  [['red', 0.35], ['chip', -0.35]].forEach(([paint, side]) => {
    put(paint, new TubeGeometry(new CatmullRomCurve3([[wx + 4.5, wy + 0.3, wz + side], [wx + 4.6, wy + 0.8, wz + side - 0.5], [wx + 3.4 + side, wy + 0.35, -2.2], [16.4 + side, SIDE + 0.3, -2.9]].map((p) => new Vector3(...p))), 36, 0.075, 8));
  });

  // ---- odds and ends round the cartridge --------------------------------------------------------

  // The posts the cartridge sits on, brass with a coned tip.
  const { half: [hx, hz] } = SHELL;
  for (const [x, z] of [[-hx + 1, -hz + 1], [hx - 1, -hz + 1], [-hx + 1, hz - 1], [hx - 1, hz - 1]]) {
    put('brass', at(lathe([[0.62, LEVEL.plate], [0.62, SHELL.foot - 0.02], [0.3, SHELL.foot], [0.3, 0.12], [0.12, 0.42], [0, 0.44]], 28), x, 0, z), [x, z]);
  }
  // The tab in its front edge that keeps it from being written over, in its slot.
  put('slot', at(new BoxGeometry(1.7, 0.42, 0.05), 8.9, -0.12, hz));
  put('red', at(box(0.72, 0.4, 0.2, 0.04, 2), 9.38, -0.12, hz));
  // The arms of the holder that carries it in, down both sides, sheet steel bent up and drilled.
  for (const s of [-1, 1]) {
    const arm = roundedOutline(Shape, -10.4, -0.55, 10.8, 0.75, 0.35);
    for (let i = 0; i < 9; i++) arm.holes.push(new Path().absarc(-8.6 + i * 2.2, 0.12, i % 3 === 1 ? 0.3 : 0.2, 0, Math.PI * 2, true));
    const bent = new ExtrudeGeometry(arm, { depth: 0.08, bevelThickness: 0.03, bevelSize: 0.03, bevelOffset: -0.03, bevelSegments: 2, curveSegments: 12 });
    put('casting', at(bent.rotateY(Math.PI / 2), s * (hx + 0.62) - 0.05, -0.1, 0));
    // Its foot is cut away on the right, over the gear and the worm.
    for (const [from, to] of s > 0 ? [[-10.3, -2.0], [5.6, 10.3]] : [[-10.3, 10.3]]) put('steel', at(box(1.0, 0.1, to - from, 0.04, 1), s * (hx + 1.05), -0.62, (from + to) / 2));
    for (const z of [-8, -3, 7.2]) screw(put, s * (hx + 1.12), -0.55, z, 0.3, 'steel');
  }
  // Springs: two that pull the holder down, and one that takes the slack out of the gears.
  put('steel', spring([-13.6, -0.7, -7.2], [-13.6, -2.5, -11], 0.36, 0.075, 13));
  put('steel', spring([13.9, -0.7, -7.6], [14.1, -2.5, -11], 0.36, 0.075, 13));
  put('steel', spring([13.6, -2.2, 5.6], [15.6, -2.2, 3.7], 0.26, 0.05, 13));
  for (const [x, z] of [[13.5, 5.7], [15.7, 3.6]]) put('brass', at(turnedRod(0.13, LEVEL.plate, -1.95, 0.04, 16), x, 0, z), [x, z]);
  // Screws over the plate.
  for (const [x, z] of [[-14.6, -5.5], [-14.7, 4], [-2.3, -9.6], [6, -9.8], [15.6, -10.6], [1.2, 7.9], [-2.4, 11.8], [6.6, 12.2], [15.4, 2.6], [2.4, 6.4], [19.5, 3.5]]) screw(put, x, LEVEL.plate + 0.03, z, 0.46);
  // Wires from the motor to the board, laid in a bundle under the disc.
  [['ribbon', 0], ['nylon', 0.24], ['blue', 0.48]].forEach(([paint, over]) => {
    put(paint, new TubeGeometry(new CatmullRomCurve3([[-2.3, -2.6, 0.6 + over], [-3.6, -2.5, 1.4 + over], [-4.6, -3.1, 1.6 + over * 1.4], [-6.4, -3.55, 1.4 + over]].map((p) => new Vector3(...p))), 30, 0.1, 8));
  });

  // ---- the sled, in its own frame, its lens at the origin --------------------------------------

  const sled = gathering();
  const on = sled.put;
  // The casting, with a well in its middle for the lens.
  const casting = roundedOutline(Shape, -1.9, -2.55, 2.1, 2.55, 0.45);
  casting.holes.push(roundedOutline(Path, -1.15, -1.25, 1.15, 1.25, 0.2));
  on('casting', slab(casting, -1.7, 0.9, 0.1, 6));
  // A moulded cover over its hub end, stepped, with two ribs.
  on('black', at(box(0.62, 0.2, 3.9, 0.07, 3), -1.5, -1.62, 0));
  for (const z of [-0.5, 0.5]) on('black', at(box(0.5, 0.12, 0.12, 0.04, 2), -1.5, -1.5, z));
  on('case', at(new BoxGeometry(2.4, 0.1, 2.6), 0, -2.55, 0));
  // Bushes on the rails.
  for (const z of [-1.95, 1.95]) for (const x of [-1.55, 1.75]) on('brass', new CylinderGeometry(0.44, 0.44, 0.7, 28).rotateZ(Math.PI / 2).translate(x, LEVEL.rail, z));
  // The magnets on either side of the lens, in their yoke.
  for (const s of [-1, 1]) {
    on('steel', at(box(1.7, 0.9, 0.12, 0.03, 1), 0, -1.75, s * 1.12));
    on('magnet', at(box(1.4, 0.75, 0.26, 0.04, 1), 0, -1.75, s * 0.9));
  }
  // The board on its shoulder, a trimmer and a row of joints.
  on('board', at(box(0.8, 0.1, 3.4, 0.03, 1), 1.55, -1.62, 0));
  for (let i = 0; i < 14; i++) on('gold', at(box(0.22, 0.05, 0.1, 0.02, 1), 1.76, -1.55, -0.94 + i * 0.145));
  for (let i = 0; i < 4; i++) grain(on, 1.42, -1.57, -0.8 + i * 0.4, true, i % 2 === 0);
  on('brass', at(turnedRod(0.17, 0, 0.16, 0.03, 16), 1.4, -1.58, 1.2));
  for (const z of [-1.5, 1.5]) screw(on, -1.5, -1.5, z, 0.24);
  for (const z of [-2.02, 2.02]) screw(on, 0.7, -1.68, z, 0.27);
  // The spring that holds the lens's frame against its set screw.
  on('steel', spring([-0.6, -1.52, 1.62], [1.05, -1.52, 1.62], 0.13, 0.028, 11));
  // The rack the gears push it by, true teeth along its side.
  const rack = new Shape();
  rack.moveTo(RACK.from, 0);
  const pitch = TOOTH * Math.PI * 2;
  for (let x = RACK.from; x < RACK.to - pitch; x += pitch) {
    rack.lineTo(x + pitch * 0.18, 0);
    rack.lineTo(x + pitch * 0.36, 0.34);
    rack.lineTo(x + pitch * 0.6, 0.34);
    rack.lineTo(x + pitch * 0.78, 0);
  }
  rack.lineTo(RACK.to, 0);
  rack.lineTo(RACK.to, -0.36);
  rack.lineTo(RACK.from, -0.36);
  rack.closePath();
  on('nylon', at(slab(rack, 0, 0.3, 0.03), 0, -1.44, RACK.z));
  on('steel', at(box(RACK.to - RACK.from, 0.05, 0.34, 0.015, 1), (RACK.from + RACK.to) / 2, -1.77, RACK.z + 0.19));
  for (const x of [1.0, 1.75]) screw(on, x, -1.42, RACK.z + 0.18, 0.15, 'steel');
  // The flat ribbon that feeds it, folding back under itself.
  on('ribbon', ribbon([[1.7, -1.52], [2.6, -1.35], [3.7, -1.3], [4.8, -1.75], [5.3, -2.7], [4.7, -3.6], [3.2, -3.9], [0, -3.95]], 2.1, 0));
  for (let i = 0; i < 14; i++) on('copper', ribbon([[1.72, -1.505], [2.6, -1.335], [3.7, -1.285], [4.8, -1.735], [5.315, -2.7]], 0.07, -0.94 + i * 0.145));

  // The lens in its holder, hung on four wires, with the coil that lifts it wound round it.
  const lens = gathering();
  const hang = lens.put;
  hang('black', at(lathe([[0.98, -0.42], [0.98, 0.02], [0.9, 0.12], [0.76, 0.12], [0.72, 0.02]], 40), 0, -1.35, 0));
  hang('lens', at(lathe([[0, 0.27], [0.2, 0.255], [0.4, 0.2], [0.58, 0.1], [0.72, 0]].reverse(), 40), 0, -1.35, 0));
  hang('gold', at(lathe([[0.72, 0.03], [0.76, 0.1], [0.8, 0.13], [0.84, 0.1]].reverse(), 40), 0, -1.33, 0));
  for (let i = 0; i < 7; i++) hang('copper', at(new TorusGeometry(1.0, 0.03, 6, 56).rotateX(Math.PI / 2), 0, -1.72 + i * 0.058, 0));
  for (const s of [-1, 1]) {
    for (const y of [-1.62, -1.98]) hang('gold', new CylinderGeometry(0.018, 0.018, 1.5, 6).rotateZ(Math.PI / 2).translate(-0.85, y, s * 0.42));
  }

  // ---- the gears, the disc's hub and the spindle -------------------------------------------------

  const gears = GEARS.map(({ teeth, tall: high, paint, spokes }) => {
    const gear = gathering();
    gear.put(paint, slab(gearOutline(teeth, spokes, 0.24), high / 2, high, 0.035, 14));
    gear.put(paint, lathe([[0.26, -high / 2 - 0.08], [0.52, -high / 2 - 0.08], [0.52, high / 2 + 0.05], [0.47, high / 2 + 0.1], [0.26, high / 2 + 0.1]], 28));
    return gear.join();
  });

  const hub = gathering();
  // The disc's steel plate, pressed with a step, and its holes.
  hub.put('turned', lathe([[DISC.hole, 0.02], [DISC.hole + 0.03, 0.1], [1.35, 0.1], [1.45, 0.17], [2.05, 0.17], [2.16, 0.1], [DISC.hub - 0.05, 0.09], [DISC.hub, 0.03], [DISC.hub, -0.1]].reverse(), 96));
  // The spindle that carries it, turned from brass, its tip rounded off.
  hub.put('steel', lathe([[0.56, -1.4], [0.56, 0.12], [0.48, 0.3], [0.3, 0.42], [0.1, 0.46], [0, 0.46]], 40));
  for (let i = 0; i < 3; i++) {
    const turn = (i / 3) * Math.PI * 2;
    hub.put('slot', at(new CylinderGeometry(0.13, 0.13, 0.012, 18), Math.cos(turn) * 1.75, 0.177, Math.sin(turn) * 1.75));
  }

  // The worm on the motor's shaft, about the origin: a round-topped thread that goes forward by
  // one of the gear's teeth each turn.
  const worm = gathering();
  const turning = (points, steps = 24) => lathe(points, steps).rotateZ(-Math.PI / 2);
  const lead = TOOTH * Math.PI * 2;
  worm.put('brass', turning([[0, -1.75], [0.13, -1.75], [0.13, -1.02], [0.24, -0.98], [0.24, 0.98], [0.13, 1.02], [0.13, 1.65]]));
  const thread = [];
  for (let i = 0; i <= 84; i++) {
    const t = i / 84 - 0.5;
    const turn = (t * 1.9 * Math.PI * 2) / lead;
    const out = WORM.radius - 0.1 - 0.12 * Math.max(Math.abs(t) * 20 - 9, 0);
    thread.push(new Vector3(t * 1.9, Math.cos(turn) * out, Math.sin(turn) * out));
  }
  worm.put('brass', new TubeGeometry(new CatmullRomCurve3(thread), 150, 0.16, 8));

  return { still: still.join(), sled: sled.join(), lens: lens.join(), gears, worm: worm.join(), hub: hub.join() };
}

// Joins `parts` into one shape with positions and normals only, and lets go of them.
function joined(parts) {
  const plain = parts.map((part) => {
    const each = part.index ? part.toNonIndexed() : part;
    if (each !== part) part.dispose();
    each.deleteAttribute('uv');
    return each;
  });
  const whole = mergeGeometries(plain);
  for (const part of plain) part.dispose();
  return whole;
}

// The lower half of the cartridge the disc came in: a floor open under the disc, walls, ribs
// and the posts its screws go into. Seen through, so apart from the rest.
export function buildShell() {
  const { half: [hx, hz], corner, foot, floor, seam, wall } = SHELL;
  const outline = (kind, inset, r) => roundedOutline(kind, -hx + inset, -hz + inset, hx - inset, hz - inset, r);
  const parts = [];
  const base = outline(Shape, 0, corner);
  base.holes.push(ring(DISC.radius + 0.22));
  parts.push(slab(base, floor, floor - foot, 0.05, 40));
  const walls = outline(Shape, 0, corner);
  walls.holes.push(outline(Path, wall, corner - wall));
  parts.push(slab(walls, seam, seam - floor, 0.06, 12));
  // The low lip round the disc.
  const lip = new Shape().absarc(0, 0, DISC.radius + 0.42, 0, Math.PI * 2, false);
  lip.holes.push(ring(DISC.radius + 0.22));
  parts.push(slab(lip, floor + 0.32, 0.34, 0.05, 72));
  // Pillars for the screws at its corners, and ribs across them.
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    parts.push(lathe([[0.2, floor], [0.2, seam - 0.05], [0.24, seam], [0.46, seam], [0.52, seam - 0.06], [0.52, floor]].reverse(), 24).translate(sx * (hx - 1.95), 0, sz * (hz - 0.95)));
    parts.push(new RoundedBoxGeometry(0.14, 0.62, 1.7, 1, 0.04).translate(sx * (hx - 0.95), floor + 0.3, sz * (hz - 2.4)));
  }
  return joined(parts);
}

// The upper half, cut away where the music stands: clear plate over the front of the disc, with
// the recess the shutter slides in, the window in it, and what is moulded on its face. It is
// drawn in x and -z, so its angles are the disc's own.
export function buildLid() {
  const { half: [hx, hz], corner, seam, top } = SHELL;
  const { from, to, deep } = RECESS;
  const { left, right, beside, hub, rim } = CUT;
  const s = new Shape();
  s.moveTo(-hx, -left);
  s.lineTo(-hx, -hz + corner);
  s.absarc(-hx + corner, -hz + corner, corner, Math.PI, Math.PI * 1.5, false);
  s.lineTo(from, -hz);
  s.lineTo(from, -hz + deep);
  s.lineTo(to, -hz + deep);
  s.lineTo(to, -hz);
  s.lineTo(hx - corner, -hz);
  s.absarc(hx - corner, -hz + corner, corner, -Math.PI / 2, 0, false);
  // Up the right-hand side, and back round the disc's rim to the live row.
  const turn = LIVE_AT - beside;
  s.lineTo(hx, -right);
  s.absarc(0, 0, rim, -Math.asin(right / rim), turn, true);
  // In along the live row, and round the hub.
  s.absarc(0, 0, hub, turn, -Math.PI + Math.asin(left / hub), true);
  s.closePath();
  const parts = [slab(s, top, top - seam, 0.055, 40)];
  // The floor of the recess, and the window through it.
  const bed = roundedOutline(Shape, from, -hz, to, -hz + deep, 0.05);
  const [w0, w1] = WINDOW.x;
  bed.holes.push(roundedOutline(Path, w0, -hz + WINDOW.edge, w1, -hz + deep - 0.45, 0.28));
  parts.push(slab(bed, seam + 0.1, 0.1, 0.03, 10));
  // Grip ridges down both sides.
  const grip = (x, z) => parts.push(new RoundedBoxGeometry(1.05, 0.14, 0.17, 2, 0.06).translate(x, top + 0.03, z));
  for (let i = 0; i < 7; i++) for (const side of [-1, 1]) grip(side * (hx - 0.85), 4.3 + i * 0.38);
  // The arrow that says which way in it goes, at the back of the left-hand ridges.
  const arrow = new Shape();
  arrow.moveTo(-0.5, -0.4);
  arrow.lineTo(0.5, -0.4);
  arrow.lineTo(0, 0.55);
  arrow.closePath();
  parts.push(slab(arrow, top + 0.1, 0.14, 0.04).translate(-hx + 0.95, 0, 3.2));
  return joined(parts);
}

// The shutter: one strip of spring steel folded over the cartridge's front edge, with
// ridges pressed in it for a thumb. Its left end stands at x 0.
export function buildShutter() {
  const { wide, deep, thick, at: y } = SHUTTER;
  const [out, bend, foot] = [SHELL.half[1] + 0.1, 0.2, SHELL.foot - 0.06];
  // Its face, and then the bend and the fold down the front, as one outline from the side.
  const face = new Shape();
  const [near, far, round] = [bend - out, deep - out, 0.45];
  face.moveTo(0, near);
  face.lineTo(wide, near);
  face.lineTo(wide, far - round);
  face.absarc(wide - round, far - round, round, 0, Math.PI / 2, false);
  face.lineTo(round, far);
  face.absarc(round, far - round, round, Math.PI / 2, Math.PI, false);
  face.closePath();
  const fold = new Shape();
  fold.moveTo(out - bend, y - thick);
  fold.absarc(out - bend, y - bend, bend - thick, Math.PI / 2, 0, true);
  fold.lineTo(out - thick, foot);
  fold.lineTo(out, foot);
  fold.lineTo(out, y - bend);
  fold.absarc(out - bend, y - bend, bend, 0, Math.PI / 2, false);
  fold.closePath();
  const strip = new ExtrudeGeometry(fold, { depth: wide - 0.03, bevelThickness: 0.015, bevelSize: 0.015, bevelOffset: -0.015, bevelSegments: 1, curveSegments: 8 });
  const parts = [slab(face, y, thick, 0.015, 8), strip.rotateY(-Math.PI / 2).translate(wide - 0.015, 0, 0)];
  for (let i = 0; i < 5; i++) {
    parts.push(new CapsuleGeometry(0.085, deep * 0.5, 4, 10).rotateX(Math.PI / 2).translate(0.75 + i * 0.42, y - 0.01, out - deep * 0.5));
    parts.push(new CapsuleGeometry(0.07, 0.6, 4, 10).translate(0.75 + i * 0.42, (y + foot) / 2, out - 0.01));
  }
  return joined(parts);
}
