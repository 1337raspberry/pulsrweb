// How light gets about in the pool hall (see hall.js): what every lamp in it does to every
// surface, worked out once in ordinary code, so that each frame the light of the whole room
// is only a sum over the lamps. A lamp's share takes in what it throws straight at a
// surface, past the piers and the beams that stand in the way, and what comes back off the
// walls, the vault and the floor after it (three bounces of it), so when the music changes
// a lamp the room's bounced light changes with it, in the same frame and with no noise.
// This is the radiosity method, with the lamps for its columns.
//
// The surfaces are laid out in one small picture, the light map: the hall's cross-section
// unrolled down it, its length along it, and the two end walls beside that. Nothing here
// draws or needs three.js.

// The hall, in world units. The pool's water lies level at 0 and is `basin` to either side
// of the middle, from `front` (towards the camera) to `back`. Round it runs a deck at `deck`, with a
// row of piers down each side from `pier[0]` to `pier[1]` out, a pier every `bay`, each
// `pierHalf` to either side of its middle. They carry a beam from `lintel` to `spring`,
// from which a vault rises by `rise`, and behind them is an aisle out to `aisle`, as high as
// the beam's foot. The end walls stand at `near` and `far`.
export const HALL = {
  basin: 12.6, front: 5.4, back: -66, deck: 0.45, pier: [15, 16.4], pierHalf: 0.7, bay: 9,
  aisle: 20, lintel: 7.6, spring: 9, rise: 8, near: 40, far: -70,
};
// The bays down each side, by number: bay `n` has its middle at `n * bay`.
export const BAYS = { first: -7, last: 3 };
export const BAY_COUNT = BAYS.last - BAYS.first + 1;
// A glowing window in the back wall of each bay: half its length, and its foot and head.
export const WINDOW = { half: 2.7, low: 2, high: 6.5 };
// The tubes on the far wall: how many, how they are gathered into lamps for the light map,
// and their foot and head.
export const TUBES = 24;
export const TUBE_LAMPS = 8;
export const TUBE = { low: 1.5, high: 13.5 };
// The tall windows in the near wall, behind the camera.
export const NEAR_WINDOWS = 5;
export const NEAR_WINDOW = { half: 1.7, step: 6, low: 2.4, high: 12 };
// The starting blocks at the far end of the pool, one to a lane: how many, how far apart,
// where they stand along the hall, and half their size.
export const BLOCKS = { count: 6, step: 4.2, z: -67.3, half: [0.6, 0.5, 0.65] };
// The skylight along the top of the vault: half its width.
export const SKYLIGHT = 3;

// The lamps, in the order their light is given to `lightOf`: the tubes, the bays' windows
// (the left side's, then the right's), the near wall's, the strips along the beams, the
// lamps under the water and the skylight.
export const LAMPS = TUBE_LAMPS + BAY_COUNT * 2 + NEAR_WINDOWS + 3;
export const FIRST = {
  tubes: 0, left: TUBE_LAMPS, right: TUBE_LAMPS + BAY_COUNT, near: TUBE_LAMPS + BAY_COUNT * 2,
  cove: LAMPS - 3, water: LAMPS - 2, sky: LAMPS - 1,
};

// The light map: `ALONG` texels to the hall's length, and for each part of the
// cross-section where its texels start and how many they are; then the end walls, side by
// side with it, `ENDS` texels across and up.
export const ALONG = 40;
export const PARTS = {
  deckLeft: [0, 4], wallLeft: [4, 8], pierLeft: [12, 4], vault: [16, 16], pierRight: [32, 4], wallRight: [36, 8], deckRight: [44, 4], pool: [48, 6],
};
export const ENDS = [16, 14];
export const MAP = { width: ALONG + ENDS[0] * 2, height: 54 };
// Two places in the air over the pool where the light is known from all six sides, for
// things afloat there: over the live row, and well back.
export const PROBES = [[0, 2, -4], [0, 2, -40]];
const SIDES = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

// How much of the light that falls on it each part gives back.
const GIVES = { deckLeft: 0.3, deckRight: 0.3, wallLeft: 0.5, wallRight: 0.5, pierLeft: 0.55, pierRight: 0.55, vault: 0.7, pool: 0.22, ends: 0.5 };
const BOUNCES = 3;
// The bounced light is worked out between patches this many texels a side.
const PATCH = 4;
// Keeps a lamp's light finite on a surface it touches, in world units squared.
const TOUCHING = 0.35;

const mixed = (a, b, t) => a + (b - a) * t;

// Every texel of the map as a small piece of the hall: its middle, the way it faces, its
// area, the share of light it gives back and the patch it belongs to.
function pieces() {
  const H = HALL;
  const list = [];
  const length = H.near - H.far;
  const add = (x, y, at, normal, area, gives, patch) => list.push({ x, y, at, normal, area, gives, patch });
  for (const [name, [from, count]] of Object.entries(PARTS)) {
    for (let j = 0; j < count; j++) {
      const s = (j + 0.5) / count;
      for (let i = 0; i < ALONG; i++) {
        const z = H.near - ((i + 0.5) / ALONG) * length;
        const dz = length / ALONG;
        const side = name.endsWith('Left') ? -1 : 1;
        let at;
        let normal;
        let wide;
        if (name.startsWith('deck')) {
          at = [side * mixed(H.basin, H.aisle, s), H.deck, z];
          normal = [0, 1, 0];
          wide = (H.aisle - H.basin) / count;
        } else if (name.startsWith('wall')) {
          at = [side * H.aisle, mixed(H.deck, H.lintel, s), z];
          normal = [-side, 0, 0];
          wide = (H.lintel - H.deck) / count;
        } else if (name.startsWith('pier')) {
          at = [side * (H.pier[0] - 0.02), mixed(H.deck, H.spring, s), z];
          normal = [-side, 0, 0];
          wide = ((H.spring - H.deck) / count) * 0.3;
        } else if (name === 'pool') {
          at = [mixed(-H.basin, H.basin, s), 0, z];
          normal = [0, 1, 0];
          wide = z < H.front && z > H.back ? (H.basin * 2) / count : 0;
        } else {
          const a = Math.PI * (1 - s);
          at = [Math.cos(a) * H.pier[0], H.spring + Math.sin(a) * H.rise, z];
          const n = [-Math.cos(a) / H.pier[0], -Math.sin(a) / H.rise];
          const size = Math.hypot(...n);
          normal = [n[0] / size, n[1] / size, 0];
          wide = ((Math.PI / count) * Math.hypot(Math.sin(a) * H.pier[0], Math.cos(a) * H.rise));
        }
        add(i, from + j, at, normal, wide * dz, GIVES[name], `${name}/${Math.floor(j / PATCH)}/${Math.floor(i / PATCH)}`);
      }
    }
  }
  // The end walls: across from left to right, and up from the deck to the vault's top.
  const tall = H.spring + H.rise - H.deck;
  [H.near, H.far].forEach((z, end) => {
    for (let j = 0; j < ENDS[1]; j++) {
      for (let i = 0; i < ENDS[0]; i++) {
        const at = [mixed(-H.aisle, H.aisle, (i + 0.5) / ENDS[0]), H.deck + ((j + 0.5) / ENDS[1]) * tall, end ? z + 0.02 : z - 0.02];
        add(ALONG + end * ENDS[0] + i, j, at, [0, 0, end ? 1 : -1], ((H.aisle * 2) / ENDS[0]) * (tall / ENDS[1]), GIVES.ends, `end${end}/${Math.floor(j / PATCH)}/${Math.floor(i / PATCH)}`);
      }
    }
  });
  return list;
}

// The lamps as handfuls of points, each `{ at, normal, area }`, in the lamps' order.
function lamps() {
  const H = HALL;
  const list = [];
  const spread = (from, to, count) => Array.from({ length: count }, (_, i) => mixed(from, to, (i + 0.5) / count));
  const each = (to) => {
    const x0 = -H.basin + (to * H.basin * 2) / TUBE_LAMPS;
    const x1 = x0 + (H.basin * 2) / TUBE_LAMPS;
    return spread(TUBE.low, TUBE.high, 4).flatMap((y) => spread(x0, x1, 2).map((x) => ({ at: [x, y, H.far + 0.3], normal: [0, 0, 1], area: ((x1 - x0) * (TUBE.high - TUBE.low)) / 8 })));
  };
  for (let i = 0; i < TUBE_LAMPS; i++) list.push(each(i));
  for (const side of [-1, 1]) {
    for (let n = BAYS.first; n <= BAYS.last; n++) {
      list.push(spread(WINDOW.low, WINDOW.high, 2).flatMap((y) => spread(-WINDOW.half, WINDOW.half, 3).map((z) => ({ at: [side * (H.aisle - 0.05), y, n * H.bay + z], normal: [-side, 0, 0], area: (WINDOW.half * 2 * (WINDOW.high - WINDOW.low)) / 6 }))));
    }
  }
  for (let i = 0; i < NEAR_WINDOWS; i++) {
    const x = (i - (NEAR_WINDOWS - 1) / 2) * NEAR_WINDOW.step;
    list.push(spread(NEAR_WINDOW.low, NEAR_WINDOW.high, 4).map((y) => ({ at: [x, y, H.near - 0.05], normal: [0, 0, -1], area: (NEAR_WINDOW.half * 2 * (NEAR_WINDOW.high - NEAR_WINDOW.low)) / 4 })));
  }
  const length = H.near - H.far;
  // The strips lie along the tops of the beams and look up into the vault.
  list.push([-1, 1].flatMap((side) => spread(H.far, H.near, 22).map((z) => ({ at: [side * (H.pier[0] - 0.5), H.spring + 0.15, z], normal: [-side * 0.45, 0.893, 0], area: (length / 22) * 0.3 }))));
  // The lamps under the water, as the water's surface glowing with them.
  list.push(spread(H.back, H.front, 8).flatMap((z) => spread(-H.basin, H.basin, 3).map((x) => ({ at: [x, 0.02, z], normal: [0, 1, 0], area: ((H.front - H.back) * H.basin * 2) / 24 }))));
  list.push(spread(H.far, H.near, 14).flatMap((z) => [-1.5, 1.5].map((x) => ({ at: [x, H.spring + H.rise - 0.2, z], normal: [0, -1, 0], area: (length / 14) * SKYLIGHT }))));
  return list;
}

// Whether the piers, the beams or the aisles' ceilings stand between the points `a` and `b`.
function blocked(a, b) {
  const H = HALL;
  // Both stand between the two rows of piers, with nothing in the way.
  if (Math.abs(a[0]) <= H.pier[0] && Math.abs(b[0]) <= H.pier[0]) return false;
  for (const x of [H.pier[0] + 0.05, (H.pier[0] + H.pier[1]) / 2, H.pier[1] - 0.05]) {
    for (const side of [-x, x]) {
      const from = a[0] - side;
      const to = b[0] - side;
      if (from * to >= 0) continue;
      const t = from / (from - to);
      if (mixed(a[1], b[1], t) > H.lintel) return true;
      const z = mixed(a[2], b[2], t) / H.bay - 0.5;
      if (Math.abs(z - Math.round(z)) * H.bay < H.pierHalf) return true;
    }
  }
  return false;
}

// The light a point `at` facing `normal` gets from a source at `from` facing `out`, of
// `area` and of a brightness of 1.
function falls(at, normal, from, out, area) {
  const dx = from[0] - at[0];
  const dy = from[1] - at[1];
  const dz = from[2] - at[2];
  const square = dx * dx + dy * dy + dz * dz;
  const here = dx * normal[0] + dy * normal[1] + dz * normal[2];
  if (here <= 0) return 0;
  const there = -(dx * out[0] + dy * out[1] + dz * out[2]);
  if (there <= 0) return 0;
  if (blocked(at, from)) return 0;
  return (here * there * area) / (square * (square + TOUCHING));
}

// What each lamp does to each texel, `shares[lamp * texels + texel]`, and to each side of
// each probe, `sides[lamp * 12 + side]`. Worked out once and kept.
let solved = null;
export function solveHall() {
  if (solved) return solved;
  const texels = pieces();
  const sources = lamps();
  // The patches: texels gathered, for the bounced light.
  const patches = new Map();
  for (const texel of texels) {
    if (!(texel.area > 0)) continue;
    let patch = patches.get(texel.patch);
    if (!patch) patches.set(texel.patch, (patch = { at: [0, 0, 0], normal: [0, 0, 0], area: 0, gives: texel.gives, own: [] }));
    for (let i = 0; i < 3; i++) {
      patch.at[i] += texel.at[i] * texel.area;
      patch.normal[i] += texel.normal[i] * texel.area;
    }
    patch.area += texel.area;
    patch.own.push(texel);
  }
  const list = [...patches.values()];
  for (const patch of list) {
    const size = Math.hypot(...patch.normal) || 1;
    for (let i = 0; i < 3; i++) {
      patch.at[i] /= patch.area;
      patch.normal[i] /= size;
    }
  }
  const direct = (at, normal, lamp) => {
    let sum = 0;
    for (const point of sources[lamp]) sum += falls(at, normal, point.at, point.normal, point.area);
    return sum;
  };
  const P = list.length;
  const between = new Float32Array(P * P);
  for (let i = 0; i < P; i++) for (let j = 0; j < P; j++) if (i !== j) between[i * P + j] = falls(list[i].at, list[i].normal, list[j].at, list[j].normal, list[j].area) / Math.PI;
  // For each lamp, the light every patch gives back once it has been about the room.
  const given = new Float32Array(LAMPS * P);
  for (let lamp = 0; lamp < LAMPS; lamp++) {
    const first = list.map((patch) => direct(patch.at, patch.normal, lamp));
    let light = first;
    for (let n = 1; n < BOUNCES; n++) {
      light = first.map((own, i) => {
        let sum = own;
        for (let j = 0; j < P; j++) sum += between[i * P + j] * light[j] * list[j].gives;
        return sum;
      });
    }
    for (let i = 0; i < P; i++) given[lamp * P + i] = (light[i] * list[i].gives) / Math.PI;
  }
  // The light on a point from everything: each lamp straight, and off every patch.
  const from = new Float32Array(P);
  const light = (at, normal, into, offset, stride) => {
    for (let j = 0; j < P; j++) from[j] = falls(at, normal, list[j].at, list[j].normal, list[j].area);
    for (let lamp = 0; lamp < LAMPS; lamp++) {
      let sum = direct(at, normal, lamp);
      for (let j = 0; j < P; j++) if (from[j] > 0) sum += from[j] * given[lamp * P + j];
      into[lamp * stride + offset] = sum;
    }
  };
  const shares = new Float32Array(LAMPS * texels.length);
  texels.forEach((texel, i) => light(texel.at, texel.normal, shares, i, texels.length));
  const count = PROBES.length * SIDES.length;
  const sides = new Float32Array(LAMPS * count);
  PROBES.forEach((at, p) => SIDES.forEach((normal, s) => light(at, normal, sides, p * SIDES.length + s, count)));
  solved = { shares, sides, spots: texels.map(({ x, y }) => y * MAP.width + x), count };
  return solved;
}

// The room's light this frame. `lamps` holds each lamp's colour, three numbers each, as
// bright as it glows. Fills `map` (four numbers a texel: the light on it, and what share of
// that is from the tubes on the far wall, the light the ridge can stand in the way of) and
// `probes` (three numbers for each side of each probe).
export function lightHall(lamps, map, probes) {
  const { shares, sides, spots, count } = solveHall();
  const texels = spots.length;
  const lit = [];
  for (let lamp = 0; lamp < LAMPS; lamp++) if (lamps[lamp * 3] + lamps[lamp * 3 + 1] + lamps[lamp * 3 + 2] > 1e-5) lit.push(lamp);
  for (let i = 0; i < texels; i++) {
    let r = 0;
    let g = 0;
    let b = 0;
    let tubes = 0;
    for (const lamp of lit) {
      const share = shares[lamp * texels + i];
      r += share * lamps[lamp * 3];
      g += share * lamps[lamp * 3 + 1];
      b += share * lamps[lamp * 3 + 2];
      if (lamp < TUBE_LAMPS) tubes = r + g + b;
    }
    const at = spots[i] * 4;
    map[at] = r;
    map[at + 1] = g;
    map[at + 2] = b;
    map[at + 3] = tubes / Math.max(r + g + b, 1e-6);
  }
  probes.fill(0);
  for (const lamp of lit) {
    for (let i = 0; i < count; i++) {
      const share = sides[lamp * count + i];
      for (let j = 0; j < 3; j++) probes[i * 3 + j] += share * lamps[lamp * 3 + j];
    }
  }
}
