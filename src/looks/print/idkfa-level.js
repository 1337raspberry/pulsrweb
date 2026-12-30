// The corridor game's level: an endless chain of rooms, laid out a little ahead of the runner and
// let go of behind. It goes through one biome after another, with a big door between each and the
// next, which keeps what is behind it from being drawn until it opens.
//
// The map only ever goes on: a room's way out faces ahead, or a quarter turn to one side of that,
// and the turn after is back again, so the chain never comes round on itself. How far out it gets
// does no harm: every place on it is a whole number, which stays exact for longer than anyone
// will watch, and the renderer works from distances to the eye. Its height is kept within RISES.
import { follow, joinRooms, partRooms, placed, sectorAt } from './idkfa-build.js';
import { BIOMES, dressFor, varied } from './idkfa-dress.js';
import { createMason } from './idkfa-mason.js';
import { KINDS, kindsOf } from './idkfa-rooms.js';

// How far ahead of the runner there are always rooms, in units of walk, and how many rooms are
// kept behind the one the runner is in.
const AHEAD = 2200;
const BEHIND = 2;
// How long a biome is, in units of walk: a runner does about 230 a second.
const SHORTEST = 6900;
const LONGEST = 9600;
// The furthest the ground may be above or below where it started, in units.
const RISES = 256;
// How many rooms must go by before a kind comes up again, and how likely a door is at the end of
// a room that is not the last of its biome.
const APART = 4;
const DOORS = 0.3;
// The way into the first room, in units.
const FIRST = 128;

// How many patches of ground there may be in a straight line before a door has to come. Each ray
// of the renderer walks through so many and no more.
const STRAIGHT = 9;
const STRIDE = 12;

const lengthOf = (walk) => walk.reduce((sum, [x, y], i) => (i ? sum + Math.hypot(x - walk[i - 1][0], y - walk[i - 1][1]) : 0), 0);

// How many patches of ground `room`'s walk goes through, feeling its way along it STRIDE at a time.
function patchesOf(room) {
  let [px, py] = room.walk[0];
  let sector = null;
  let count = 0;
  for (const [x, y] of room.walk) {
    const strides = Math.ceil(Math.hypot(x - px, y - py) / STRIDE);
    for (let i = 1; i <= strides; i++) {
      const at = [px + ((x - px) * (i - 0.5)) / strides, py + ((y - py) * (i - 0.5)) / strides];
      const now = (sector && follow(sector, ...at, 2)) ?? sectorAt(room.sectors, ...at);
      if (now !== sector) count += 1;
      sector = now;
    }
    [px, py] = [x, y];
  }
  return count;
}

// `random` gives numbers from 0 to 1. `choose`, for trying rooms out, is called with each room's
// number and gives its [biome, kind, last of its biome] in place of chance.
//
// Gives:
//   rooms          those there are now, first to last, each as idkfa-mason.js makes it, with also
//       `index` (its number in the whole run), `long` (units of walk) and `last` (of its biome)
//   start          { x, y, z, angle, sector }, where a runner starts, on the ground
//   grow()         lays out one more room at the end and gives it
//   forget(room)   lets go of rooms more than BEHIND before `room`, and gives those
//   keep(room)     for a runner now in `room`: forgets what is behind and lays out what is wanted
//       ahead, one room at most each time it is called. Gives whether it laid one out.
export function createLevel({ textures, random, choose = null }) {
  const rooms = [];
  let made = 0;
  let next = { x: 0, y: 0, z: 0, angle: 0, wide: FIRST };
  // Which way the chain is off its main heading, in quarter turns.
  let heading = 0;
  let biome = null;
  let dress = null;
  let left = 0;
  // How many patches there are in a line since the last door or turn.
  let straight = 0;
  let turnedAt = 0;
  let played = false;
  const lately = [];
  // The biomes not yet come to this time round: all are, in any order, before one comes again.
  let toCome = [...BIOMES];
  const pick = (list) => list[Math.min(list.length - 1, Math.floor(random() * list.length))];

  function enterBiome(name) {
    biome = name;
    dress = dressFor(biome, textures, random);
    left = SHORTEST + random() * (LONGEST - SHORTEST);
    played = false;
    toCome = toCome.filter((other) => other !== name);
    if (toCome.length === 0) toCome = BIOMES.filter((other) => other !== name);
  }

  // The next kind of room: ways and halls take turns, nothing comes back too soon, one built for
  // the music has to come up in every biome, and a turn is due after a while without.
  function nextKind() {
    const before = lately.at(-1);
    const all = kindsOf(biome).filter((kind) => !lately.includes(kind));
    let some = all.filter((kind) => Boolean(KINDS[kind].big) !== Boolean(KINDS[before]?.big));
    if (some.length === 0) some = all;
    if (!played && left < SHORTEST * 0.65) {
      const music = all.filter((kind) => KINDS[kind].music);
      if (music.length > 0) some = music;
    } else if (made - turnedAt > 2) {
      const turning = some.filter((kind) => KINDS[kind].turns);
      if (turning.length > 0) some = turning;
    }
    return pick(some);
  }

  function grow() {
    let kind;
    let last;
    if (choose) {
      const [name, wanted, ends] = choose(made);
      if (name !== biome || !dress) enterBiome(name);
      kind = wanted;
      last = Boolean(ends);
    } else {
      if (!dress) enterBiome('base');
      kind = nextKind();
      last = left < 1100;
    }
    const mirrored = KINDS[kind].turns && heading !== 0 ? heading > 0 : random() < 0.5;
    const place = placed(next.x, next.y, next.angle, next.z, mirrored);
    const door = last || straight > STRAIGHT || random() < DOORS;
    const lean = next.z >= RISES * 0.5 ? -1 : next.z <= -RISES * 0.5 ? 1 : random() < 0.5 ? 1 : -1;
    const mason = createMason({ place, dress: varied(dress, random), random, enter: next, door, lean });
    const out = KINDS[kind].lay(mason);
    const room = mason.done(kind, out);
    room.index = made;
    room.long = lengthOf(room.walk);
    room.last = last;
    straight = door || out.turn ? 0 : straight + patchesOf(room);
    if (out.turn) {
      heading += mirrored ? -1 : 1;
      turnedAt = made;
    }
    if (rooms.length > 0) joinRooms(rooms.at(-1), room);
    for (const sector of room.sectors) sector.room = room;
    next = room.out;
    rooms.push(room);
    made += 1;
    left -= room.long;
    played ||= Boolean(KINDS[kind].music);
    lately.push(kind);
    if (lately.length > APART) lately.shift();
    if (last && !choose) enterBiome(pick(toCome));
    return room;
  }

  function forget(room) {
    const gone = [];
    while (rooms.length > 1 && rooms[0].index < room.index - BEHIND) {
      const old = rooms.shift();
      partRooms(old);
      gone.push(old);
    }
    return gone;
  }

  function wanting(room) {
    let ahead = 0;
    for (const each of rooms) if (each.index > room.index) ahead += each.long;
    return ahead < AHEAD;
  }

  function keep(room) {
    forget(room);
    if (!wanting(room)) return false;
    grow();
    return true;
  }

  grow();
  while (wanting(rooms[0])) grow();
  const [first] = rooms;
  const [x, y] = first.place.at(24, 0);
  const sector = sectorAt(first.sectors, x, y);
  return { rooms, grow, forget, keep, start: { x, y, z: sector.floor, angle: first.place.angle, sector } };
}
