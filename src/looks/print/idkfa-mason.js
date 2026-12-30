// What the rooms of the corridor game's level are built with: idkfa-build.js with the parts such
// places are made of (niches with lamps, beams, light wells, doors, closets, banks of earth under
// an open sky), dressed for the biome the room is in (idkfa-dress.js).
//
// A room is laid out with its way in at (0, 0), running along x, with y to its left and heights
// above its own ground. Everything is kept to a grid of 64 units, a flat's size, so that a lamp in
// a ceiling comes out whole.
import { createRoom, sectorAt } from './idkfa-build.js';

// How deep the way out of a room is, and the trim on either end of it.
export const DEEP = 64;
const JAMB = 16;
// How thick a big door is, and how far short of the lintel it stops when it is open.
const DOOR = 16;
const LIP = 4;
// A closet: how thick the panel before it is, and how deep and how high it is behind.
const PANEL = 8;
const CLOSET = 96;
const CLOSET_TALL = 88;
// A bank with the sky over it is never seen into, so it need only be this thick.
const BANK = 8;
// What may stand on either side of a way out, and how often a broad wall has a broader one.
const BESET = ['lamps', 'lamps', 'panels', 'stands'];
const WIDER = 0.3;
// How much the music moves the light of an ordinary bit of floor, and which stretch of it (0 the
// bass, 1 the highest): each piece laid takes the next of BANDS, so that neighbours differ and
// a room plays the whole of the sound.
const ANSWERS = 0.45;
const BANDS = [0.05, 0.45, 0.2, 0.7, 0.1, 0.55, 0.3, 0.85];
// How light a place has to stay between sounds for its shape to be seen, and how much of its
// light one that answers in full loses then (idkfa-lights.js).
const REST = 0.52;
const LOSES = 0.58;

export const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const outlineOf = (shape) => (typeof shape[0] === 'number' ? rect(...shape) : shape);

// Eight sides round (x, y): `reach` from the middle to the four that face along the axes, which
// are twice `half` long.
export const octagon = (x, y, reach, half = reach * 0.4142) => [
  [x - half, y - reach], [x + half, y - reach], [x + reach, y - half], [x + reach, y + half],
  [x + half, y + reach], [x - half, y + reach], [x - reach, y + half], [x - reach, y - half],
];

// `enter` is the way in, { wide }, and `door` whether the way out has a door across it. `lean` is
// which way stairs had better go, 1 up or -1 down.
export function createMason({ place, dress, random, enter, door = false, lean = 1 }) {
  const room = createRoom(place);
  const looks = new Map();
  let laid = Math.floor(random() * BANDS.length);
  const spots = [];
  const goodsAt = [];
  const doors = [];
  const movers = [];
  const plain = {
    floor: 0, ceil: 128, wall: dress.wall, step: dress.step, floorTex: dress.floor, ceilTex: dress.ceil,
    light: dress.light, answers: ANSWERS, back: 0,
  };
  room.corner(0, -enter.wide / 2);
  room.corner(0, enter.wide / 2);

  // `rise` and `lift` in a look are its floor and its ceiling above those round it.
  function settled(under, look) {
    const all = { ...under, front: undefined, hang: undefined, ...look };
    if (look.rise !== undefined) all.floor = under.floor + look.rise;
    if (look.lift !== undefined) all.ceil = under.ceil + look.lift;
    if (look.brighter !== undefined) all.light = Math.min(1, under.light + look.brighter);
    if (look.wall && !look.top) all.top = look.wall;
    all.top ??= all.wall;
    if (look.band === undefined) all.band = BANDS[laid % BANDS.length];
    laid += 1;
    all.light = Math.min(1, Math.max(all.light, REST / (1 - LOSES * all.answers)));
    return all;
  }
  const keep = (made, look) => { looks.set(made, look); return made; };

  const mason = {
    dress, enter, lean, doored: door,
    // Chance.
    chance: (share) => random() < share,
    pick: (list) => list[Math.min(list.length - 1, Math.floor(random() * list.length))],
    // A number from `low` to `high` in steps of `by`.
    some: (low, high, by = 1) => low + by * Math.floor(random() * (Math.floor((high - low) / by) + 1)),
    accent: () => mason.pick(dress.accents),

    // Ground of its own.
    floor(shape, look = {}) {
      const all = settled(plain, look);
      return keep(room.sector(outlineOf(shape), all), all);
    },
    // A piece of `from`, the same as it but for `look`.
    cut(from, shape, look) {
      const all = settled(looks.get(from), look);
      return keep(room.cut(from, outlineOf(shape), all), all);
    },
    // Something solid from floor to ceiling.
    solid(from, shape, texture = dress.trim) { room.cut(from, outlineOf(shape), null, texture); },
    face: room.face,

    // A hollow in the wall from `a` to `b`, `deep` to its left as one goes (to its right below 0).
    // `look.mid` is its far wall and `look.ends` its two sides.
    recess(a, b, deep, look = {}) {
      const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const out = [(-(b[1] - a[1]) / long) * deep, ((b[0] - a[0]) / long) * deep];
      const c = [b[0] + out[0], b[1] + out[1]];
      const d = [a[0] + out[0], a[1] + out[1]];
      const made = mason.floor([a, b, c, d], look);
      if (look.mid) room.face(d, c, { mid: look.mid, centred: true });
      if (look.ends) {
        room.face(a, d, { mid: look.ends, u: 0 });
        room.face(b, c, { mid: look.ends, u: 0 });
      }
      return made;
    },
    // A lamp let into a wall.
    lampIn(a, b, deep, look = {}) {
      return mason.recess(a, b, deep, { floor: 24, ceil: 104, mid: dress.strip, ends: dress.trim, light: 1, answers: 0.9, band: 0.5, ...look });
    },
    // A patch of ceiling that is a lamp, with its light on the floor below. Ceiling flats lie to
    // the grid, so it does too.
    lampOver(from, shape, look = {}) {
      return mason.cut(from, shape, { lift: 8, ceilTex: dress.glow, light: 1, answers: 0.7, band: 0.5, top: dress.trim, ...look });
    },
    beam(from, shape, look = {}) {
      return mason.cut(from, shape, { lift: -24, ceilTex: dress.ceil2, wall: dress.trim, hang: dress.trim, brighter: -0.14, ...look });
    },

    // A bank of earth or a wall with the sky over it, from `a` to `b`, the open ground being to
    // the right as one goes, or to the left with `side` -1: nothing is seen past it.
    bank(a, b, high, texture = dress.bank, side = 1) {
      return mason.recess(a, b, BANK * side, { floor: high, ceil: high, front: texture, wall: texture, sky: dress.sky, light: 0.7 });
    },
    // The same standing free: a boulder, a hut, a wall.
    block(from, shape, high, texture = dress.bank) {
      return mason.cut(from, shape, { floor: high, ceil: high, front: texture, wall: texture, sky: dress.sky });
    },

    // A small dark room behind a panel in the wall from `a` to `b`, with a place for an enemy.
    closet(a, b, side, look = {}) {
      const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const n = [(-(b[1] - a[1]) / long) * side, ((b[0] - a[0]) / long) * side];
      const off = ([x, y], by) => [x + n[0] * by, y + n[1] * by];
      const ground = look.floor ?? 0;
      const wall = look.wall ?? dress.wall;
      const panel = mason.recess(a, b, PANEL * side, { floor: ground, ceil: ground, hang: look.panel ?? wall, wall: dress.trim, light: 0.4, answers: 0 });
      mason.recess(off(a, PANEL), off(b, PANEL), (CLOSET - PANEL) * side, { floor: ground, ceil: ground + CLOSET_TALL, wall, light: 0.6, band: 0.1 });
      const middle = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const [x, y] = place.at(...off(middle, PANEL / 2));
      const made = { sector: panel, shut: ground, open: ground + CLOSET_TALL - LIP, x, y, closet: true };
      doors.push(made);
      mason.spot(...off(middle, PANEL + 40), 'closet', { door: made });
      return made;
    },
    mover(sector, band, low, high, part = 'floor') {
      movers.push({ sector, band, low, high, part });
      return sector;
    },

    spot(x, y, sort = 'floor', more = {}) { spots.push({ at: place.at(x, y), sort, more }); },
    goods(x, y) { goodsAt.push(place.at(x, y)); },
    thing: room.thing,
    lamp(x, y, kind = mason.pick(dress.lamps)) { room.thing(kind, x, y); },
    stand(x, y) { room.thing(mason.pick(dress.stands), x, y); },
    litter(x, y) { room.thing(mason.pick(dress.litter), x, y); },
    way(...points) { room.way(points); },

    // The way out, DEEP long, ending in the middle of its far edge at (x, y): 0 straight on, 1 to
    // the left. `beside` is how much wall there is on either side of it, for trim and lamps, and
    // `z` the height of its floor.
    exit(x, y, turn = 0, { z = 0, wide = 128, tall = 112, beside = 0, wall = dress.wall, lamps = beside >= 80, head = null, outside = false } = {}) {
      if (wide === 128 && !door && beside >= 128 && mason.chance(WIDER)) [wide, beside] = [192, beside - 32];
      const beset = !lamps ? 'none' : outside ? 'stands' : mason.pick(BESET);
      const at = turn === 0 ? (u, v) => [x + u, y + v] : (u, v) => [x - v, y + u];
      const half = wide / 2;
      const piece = (from, to, look) => mason.floor([at(from, -half), at(to, -half), at(to, half), at(from, half)], { floor: z, ceil: z + tall, wall, ...look });
      const dim = { light: dress.light - 0.1, floorTex: dress.floor2 };
      if (door) {
        const leaf = (DEEP - DOOR) / 2;
        const foot = -DEEP + leaf;
        piece(-DEEP, foot, { ...dim, wall: dress.trim, light: 0.95, answers: 0.8, band: 0.1 });
        const shut = piece(foot, foot + DOOR, { ...dim, ceil: z, hang: dress.door, wall: dress.trim, floorTex: dress.floor2 });
        piece(foot + DOOR, 0, { ...dim, wall: dress.trim });
        for (const u of [foot, foot + DOOR]) room.face(at(u, -half), at(u, half), { u: 0 });
        const [dx, dy] = place.at(...at(foot + DOOR / 2, 0));
        doors.push({ sector: shut, shut: z, open: z + tall - LIP, x: dx, y: dy, closet: false });
      } else {
        piece(-DEEP, -DEEP + JAMB, { ...dim, wall: dress.trim });
        piece(-DEEP + JAMB, -JAMB, { ...dim, ceil: z + tall + 16, light: dress.light + 0.1, answers: 0.6 });
        piece(-JAMB, 0, { ...dim, wall: dress.trim });
      }
      for (const side of [-1, 1]) {
        if (beside >= JAMB) room.face(at(-DEEP, side * half), at(-DEEP, side * (half + JAMB)), { mid: dress.trim, u: 0 });
        if (beset === 'none') continue;
        if (beset === 'stands') {
          mason.lamp(...at(-DEEP - 24, side * (half + 48)));
          continue;
        }
        if (beset === 'panels' && beside >= 128) {
          room.face(at(-DEEP, side * (half + 32)), at(-DEEP, side * (half + 128)), { mid: mason.accent(), centred: true });
          continue;
        }
        const [a, b] = [at(-DEEP, side * (half + 32)), at(-DEEP, side * (half + 64))];
        mason.lampIn(a, b, 8 * -side, { floor: z + 16, ceil: z + tall, band: 0.15, ends: null });
      }
      if (head) room.face(at(-DEEP, -half), at(-DEEP, half), { top: head, centred: true });
      mason.way(at(-DEEP, 0), at(0, 0));
      return { x, y, z, turn, wide };
    },

    done(kind, out) {
      const made = room.done();
      const { sectors } = made;
      const up = place.z;
      for (const each of doors) { each.shut += up; each.open += up; }
      for (const each of movers) { each.low += up; each.high += up; }
      const [ox, oy] = place.at(out.x, out.y);
      return Object.assign(made, {
        kind, biome: dress.biome, doors, movers,
        spots: spots.map(({ at: [x, y], sort, more }) => ({ x, y, sector: sectorAt(sectors, x, y), sort, ...more })),
        goodsAt: goodsAt.map(([x, y]) => ({ x, y, sector: sectorAt(sectors, x, y) })),
        out: { x: ox, y: oy, z: out.z + up, angle: place.angle + (out.turn * (place.mirrored ? -1 : 1) * Math.PI) / 2, wide: out.wide },
      });
    },
  };
  return mason;
}
