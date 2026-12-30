import { describe, expect, it } from 'vitest';
import { createRoom, inside, joinRooms, moveCeil, partRooms, placed, sectorAt } from '../src/looks/print/idkfa-build.js';
import { BIOMES } from '../src/looks/print/idkfa-dress.js';
import { createLevel } from '../src/looks/print/idkfa-level.js';
import { playLights } from '../src/looks/print/idkfa-lights.js';
import { CLEARANCE } from '../src/looks/print/idkfa-mason.js';
import { KINDS, kindsOf } from '../src/looks/print/idkfa-rooms.js';
import { sees } from '../src/looks/print/idkfa-sight.js';
import { createTextures } from '../src/looks/print/idkfa-textures.js';

// What a test that walks a long level may take, in ms: a second alone, more on a busy machine.
const PATIENCE = 30000;

const textures = createTextures();

function chance(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A level of `count` rooms, all of them kept.
function levelOf(seed, count, choose) {
  const level = createLevel({ textures, random: chance(seed), choose });
  while (level.rooms.length < count) level.grow();
  return level;
}
const RUNS = [1, 2, 3, 4].map((seed) => levelOf(seed, 80));
// Every kind in every biome it may be in, each between two others.
const EACH = BIOMES.map((biome) => {
  const kinds = kindsOf(biome).flatMap((kind) => [kind, kind]);
  return levelOf(7, kinds.length, (n) => [biome, kinds[n % kinds.length], false]);
});
const ALL = [...RUNS, ...EACH];
const everyRoom = (test) => ALL.forEach(({ rooms }) => rooms.forEach((room, i) => test(room, rooms[i - 1], rooms[i + 1])));
const nameOf = (room) => `${room.biome} ${room.kind} ${room.index}`;

const RUNNER = 56;
const STEP = 24;
const APART = 20;

// How far (x, y) is from the wall.
function away({ x1, y1, ex, ey, len }, x, y) {
  const t = Math.min(1, Math.max(0, ((x - x1) * ex + (y - y1) * ey) / (len * len)));
  return Math.hypot(x - x1 - ex * t, y - y1 - ey * t);
}

describe('the level', () => {
  it('joins every room to the next, right across the way between them', () => {
    everyRoom((room, before) => {
      if (!before) return;
      const own = new Set(room.sectors);
      const ways = before.sectors.flatMap((sector) => sector.walls.filter((wall) => own.has(wall.next)));
      const wide = ways.reduce((sum, wall) => sum + wall.len, 0);
      expect(wide, nameOf(room)).toBeCloseTo(before.out.wide, 3);
      for (const wall of ways) {
        expect(wall.twin.next).toBe(wall.sector);
        expect(Math.abs(wall.next.floor - wall.sector.floor), nameOf(room)).toBeLessThanOrEqual(STEP);
      }
      expect(before.walk.at(-1)[0]).toBeCloseTo(room.walk[0][0], 6);
      expect(before.walk.at(-1)[1]).toBeCloseTo(room.walk[0][1], 6);
    });
  });

  it('keeps the walk inside, clear of what is solid, and under a high step', () => {
    everyRoom((room, before, after) => {
      const doors = new Set(room.doors.map((door) => door.sector));
      const rising = new Set(room.movers.filter(({ part }) => part !== 'ceil').map(({ sector }) => sector));
      const near = [room, before, after].filter(Boolean).flatMap((each) => each.sectors.flatMap((sector) => sector.walls));
      const solid = near.filter(({ sector, next }) => !next
        || (!sector.room.doors.some((door) => door.sector === next || door.sector === sector) && (next.floor - sector.floor > STEP || next.ceil - Math.max(next.floor, sector.floor) < RUNNER)));
      let last = null;
      for (let i = 1; i < room.walk.length; i++) {
        const [a, b] = [room.walk[i - 1], room.walk[i]];
        const strides = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 9);
        for (let j = 0; j < strides; j++) {
          const t = (j + 0.5) / strides;
          const [x, y] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
          const sector = sectorAt(room.sectors, x, y);
          expect(sector, `${nameOf(room)} at ${x}, ${y}`).not.toBeNull();
          expect(rising.has(sector), nameOf(room)).toBe(false);
          if (last) expect(sector.floor - last.floor, nameOf(room)).toBeLessThanOrEqual(STEP);
          // The first room has nothing behind it, and the last nothing after it.
          const [from, to] = [room.walk[0], room.walk.at(-1)];
          if (!before && Math.hypot(x - from[0], y - from[1]) < APART) continue;
          if (!after && Math.hypot(x - to[0], y - to[1]) < APART) continue;
          if (!doors.has(sector)) expect(sector.ceil - sector.floor, nameOf(room)).toBeGreaterThanOrEqual(RUNNER);
          // Only from the low side is a step up in the way.
          const nearest = Math.min(...solid.filter((wall) => wall.sector.floor <= sector.floor + STEP && (!wall.next || wall.next.floor > sector.floor + STEP || wall.next.ceil < sector.floor + RUNNER)).map((wall) => away(wall, x, y)));
          expect(nearest, `${nameOf(room)} at ${x}, ${y}`).toBeGreaterThanOrEqual(APART);
          last = sector;
        }
      }
    });
  }, PATIENCE);

  it('gives doors, movers, spots and goods sectors of the room that they are in', () => {
    everyRoom((room) => {
      const own = new Set(room.sectors);
      for (const { sector, shut, open, x, y } of room.doors) {
        expect(own.has(sector), nameOf(room)).toBe(true);
        expect(inside(sector, x, y), nameOf(room)).toBe(true);
        expect(shut).toBe(sector.floor);
        expect(open - shut, nameOf(room)).toBeGreaterThan(RUNNER);
      }
      for (const { sector, band, back, low, high, part } of room.movers) {
        expect(back).toBeGreaterThanOrEqual(0);
        expect(back).toBeLessThanOrEqual(1);
        expect(own.has(sector), nameOf(room)).toBe(true);
        expect(band).toBeGreaterThanOrEqual(0);
        expect(band).toBeLessThanOrEqual(1);
        // It goes far enough to be seen to.
        expect(part === 'ceil' ? low - high : high - low, nameOf(room)).toBeGreaterThanOrEqual(24);
      }
      expect(room.spots.length, nameOf(room)).toBeGreaterThan(1);
      expect(room.goodsAt.length, nameOf(room)).toBeGreaterThan(0);
      const rising = new Set(room.movers.filter(({ part }) => part !== 'ceil').map(({ sector }) => sector));
      for (const { sector, x, y, sort } of [...room.spots, ...room.goodsAt]) {
        expect(sector, `${nameOf(room)} ${sort} at ${x - room.place.x}, ${y - room.place.y}`).not.toBeNull();
        expect(own.has(sector) && inside(sector, x, y), nameOf(room)).toBe(true);
        expect(rising.has(sector), `${nameOf(room)} ${sort}`).toBe(false);
        expect(sector.ceil - sector.floor, `${nameOf(room)} ${sort} at ${x - room.place.x}, ${y - room.place.y}`).toBeGreaterThanOrEqual(RUNNER);
      }
      for (const thing of room.things) expect(thing.sector, `${nameOf(room)} ${thing.kind}`).not.toBeNull();
    });
  });

  it('brings nothing down on the walk nearer than CLEARANCE', () => {
    everyRoom((room) => {
      const lowest = new Map(room.movers.filter(({ part }) => part === 'ceil').map(({ sector, high }) => [sector, high]));
      for (let i = 1; i < room.walk.length; i++) {
        const [a, b] = [room.walk[i - 1], room.walk[i]];
        const strides = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 5);
        for (let j = 0; j < strides; j++) {
          const t = (j + 0.5) / strides;
          const sector = sectorAt(room.sectors, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t);
          if (lowest.has(sector)) expect(lowest.get(sector) - sector.floor, nameOf(room)).toBeGreaterThanOrEqual(CLEARANCE);
        }
      }
    });
  });

  it('has something that moves in sight all along the walk', () => {
    // How far off it may be, how far round from the way ahead, in radians, and how near a door is
    // when it opens (idkfa-game.js); and what share of the walk may be without.
    const [far, round, opens] = [520, 0.8, 200];
    for (const { rooms } of RUNS) {
      let [seen, all] = [0, 0];
      rooms.forEach((room, i) => {
        expect(room.movers.length, nameOf(room)).toBeGreaterThan(1);
        const next = rooms[i + 1];
        if (!next) return;
        const walk = [...room.walk, ...next.walk];
        const near = [room, next];
        for (let s = 10, k = 1, from = 0; k < room.walk.length; s += 40) {
          let long = Math.hypot(walk[k][0] - walk[k - 1][0], walk[k][1] - walk[k - 1][1]);
          while (k < room.walk.length && s > from + long) {
            from += long;
            k += 1;
            if (k < walk.length) long = Math.hypot(walk[k][0] - walk[k - 1][0], walk[k][1] - walk[k - 1][1]);
          }
          if (k >= room.walk.length) break;
          const [[ax, ay], [bx, by]] = [walk[k - 1], walk[k]];
          const t = (s - from) / long;
          const [x, y] = [ax + (bx - ax) * t, ay + (by - ay) * t];
          const sector = sectorAt(room.sectors, x, y);
          for (const { doors } of near) for (const door of doors) door.sector.ceil = Math.hypot(door.x - x, door.y - y) < opens && !door.closet ? door.open : door.shut;
          const [dx, dy] = [(bx - ax) / long, (by - ay) / long];
          const found = near.some(({ movers }) => movers.some(({ sector: moved, part }) => {
            const [mx, my] = moved.walls.reduce(([p, q], w) => [p + w.x1 / moved.walls.length, q + w.y1 / moved.walls.length], [0, 0]);
            const away = Math.hypot(mx - x, my - y);
            if (away > far || away < 20 || ((mx - x) * dx + (my - y) * dy) / away < Math.cos(round)) return false;
            const at = { x: mx, y: my, z: 0, sector: moved };
            return sees({ x, y, sector }, sector.floor + 41, at, part === 'ceil' ? moved.ceil - 4 : moved.floor + 4);
          }));
          all += 1;
          if (found) seen += 1;
        }
        for (const { doors } of near) for (const door of doors) door.sector.ceil = door.shut;
      });
      expect(seen / all).toBeGreaterThan(0.97);
    }
  }, PATIENCE);

  it('throws what moves with the sound, and lets it rest without one', () => {
    const { rooms } = levelOf(3, 6);
    const play = (level, heard, dt = 1 / 60) => playLights(rooms, { ears: { bands: 32, keeps: 128, was: () => level }, pace: 60, heard: { beat: 0, drop: 0, nearing: 0, silence: 0, ...heard }, dt });
    const movers = rooms.flatMap((room) => room.movers);
    const heights = () => movers.map(({ sector, part, low, high }) => ((part === 'ceil' ? sector.ceil : sector.floor) - low) / (high - low));
    for (let i = 0; i < 90; i++) play(0);
    for (const height of heights()) expect(height).toBeCloseTo(0, 1);
    for (let i = 0; i < 8; i++) play(0.9);
    for (const height of heights()) expect(height).toBeGreaterThan(0.9);
    // A sound that never lets up holds nothing up: what counts is how it rises and falls.
    for (let i = 0; i < 60 * 20; i++) play(0.9 - 0.3 * Math.abs(Math.sin(i / 9)));
    let [least, most] = [1, 0];
    for (let i = 0; i < 60; i++) {
      play(0.9 - 0.3 * Math.abs(Math.sin(i / 9)));
      least = Math.min(least, heights()[0]);
      most = Math.max(most, heights()[0]);
    }
    expect(most - least).toBeGreaterThan(0.6);
    for (let i = 0; i < 8; i++) play(0.3, { drop: 1 });
    for (const height of heights()) expect(height).toBeGreaterThan(0.9);
  });

  it('leaves no way for a ray to get out of it', () => {
    everyRoom((room) => {
      const [a, b] = [room.walk[0], room.walk.at(-1)];
      for (const share of [0.13, 0.52, 0.87]) {
        const reach = Math.floor(share * (room.walk.length - 1));
        const t = share * (room.walk.length - 1) - reach;
        const [p, q] = [room.walk[reach] ?? a, room.walk[reach + 1] ?? b];
        const [x, y] = [p[0] + (q[0] - p[0]) * t + 0.123, p[1] + (q[1] - p[1]) * t + 0.077];
        for (let k = 0; k < 90; k++) {
          const [dx, dy] = [Math.cos(k * 0.0698 + 0.01), Math.sin(k * 0.0698 + 0.01)];
          let sector = sectorAt(room.sectors, x, y);
          let far = 0;
          for (let hops = 0; sector && hops < 200; hops++) {
            let least = Infinity;
            let through = null;
            for (const wall of sector.walls) {
              const under = dx * wall.ey - dy * wall.ex;
              if (under >= 0) continue;
              const s = ((wall.x1 - x) * wall.ey - (wall.y1 - y) * wall.ex) / under;
              const along = ((wall.x1 - x) * dy - (wall.y1 - y) * dx) / under;
              if (s >= least || s < far - 1e-5 || along < -1e-7 || along > 1 + 1e-7) continue;
              least = s;
              through = wall;
            }
            expect(through, `${nameOf(room)} from ${x - room.place.x}, ${y - room.place.y} at ${far}`).not.toBeNull();
            far = Math.max(far, least);
            // Out of the room is another's business, and nothing is seen past what has no height.
            sector = through.next && through.next.room === room && through.next.ceil > through.next.floor ? through.next : null;
          }
        }
      }
    });
  }, PATIENCE);

  it('has light that is seen between sounds and plays most of them', () => {
    everyRoom((room) => {
      for (const { light, answers, band, back, ceil, floor } of room.sectors) {
        expect(light).toBeLessThanOrEqual(1);
        expect(answers).toBeGreaterThanOrEqual(0);
        expect(answers).toBeLessThanOrEqual(1);
        expect(band, nameOf(room)).toBeGreaterThanOrEqual(0);
        expect(band, nameOf(room)).toBeLessThanOrEqual(1);
        expect(back).toBeLessThanOrEqual(1);
        if (ceil > floor) expect(light >= 0.6 || answers <= 0.5, nameOf(room)).toBe(true);
      }
      const played = room.sectors.filter((sector) => sector.answers >= 0.35);
      expect(played.length / room.sectors.length, nameOf(room)).toBeGreaterThan(0.5);
      expect(new Set(played.map((sector) => sector.band)).size, nameOf(room)).toBeGreaterThan(3);
    });
  });

  it('comes to every biome, with a door between each and the next and music in each', () => {
    for (const { rooms } of RUNS) {
      expect(new Set(rooms.map((room) => room.biome)).size).toBe(BIOMES.length);
      rooms.forEach((room, i) => {
        const next = rooms[i + 1];
        if (!next || next.biome === room.biome) return;
        expect(room.doors.some((door) => !door.closet), nameOf(room)).toBe(true);
      });
    }
    const runs = RUNS.flatMap(({ rooms }) => rooms).reduce((all, room) => {
      if (all.at(-1)?.at(-1).biome === room.biome && room.index > 0) all.at(-1).push(room);
      else all.push([room]);
      return all;
    }, []);
    for (const run of runs.filter((each) => each.at(-1).last)) {
      const long = run.reduce((sum, room) => sum + room.long, 0);
      expect(long / 230).toBeGreaterThan(24);
      expect(long / 230).toBeLessThan(48);
      expect(run.some((room) => KINDS[room.kind].music), run.map(nameOf).join()).toBe(true);
    }
  });

  it('comes to all five biomes before any comes again', () => {
    for (const { rooms } of RUNS) {
      const order = rooms.filter((room, i) => room.biome !== rooms[i - 1]?.biome).map((room) => room.biome);
      expect(new Set(order.slice(0, BIOMES.length)).size, order.join()).toBe(BIOMES.length);
    }
  });

  it('never has a kind twice in a row, and uses them all', () => {
    const seen = new Set();
    for (const { rooms } of RUNS) {
      rooms.forEach((room, i) => {
        seen.add(room.kind);
        if (i > 0) expect(room.kind).not.toBe(rooms[i - 1].kind);
      });
    }
    expect([...seen].sort()).toEqual(Object.keys(KINDS).sort());
  });

  it('goes on ahead, and never far up or down', () => {
    everyRoom((room) => {
      expect(room.place.x % 64 === 0 && room.place.y % 64 === 0, nameOf(room)).toBe(true);
      expect(Math.abs(room.place.z)).toBeLessThanOrEqual(400);
      expect(Math.cos(room.place.angle)).toBeGreaterThan(-0.5);
    });
  });

  it('keeps rooms ahead and lets go of those behind', () => {
    const level = createLevel({ textures, random: chance(12) });
    for (let i = 0; i < 60; i++) {
      const at = level.rooms.find((room) => room.index === i);
      while (level.keep(at));
      expect(level.rooms[0].index).toBe(Math.max(0, i - 2));
      const ahead = level.rooms.filter((room) => room.index > i).reduce((sum, room) => sum + room.long, 0);
      expect(ahead).toBeGreaterThanOrEqual(1500);
      expect(level.rooms.length).toBeLessThan(10);
      const known = new Set(level.rooms.flatMap((room) => room.sectors));
      for (const sector of known) for (const wall of sector.walls) if (wall.next) expect(known.has(wall.next)).toBe(true);
    }
  });

  it('starts inside its first room', () => {
    for (const { rooms, start } of RUNS) {
      expect(inside(start.sector, start.x, start.y)).toBe(true);
      expect(rooms[0].sectors).toContain(start.sector);
    }
  });
});

describe('building', () => {
  const wall = textures.walls.plate;
  const look = { floor: 0, ceil: 128, wall, step: wall };

  it('joins walls that only partly lie along one another', () => {
    const room = createRoom(placed(0, 0, 0));
    const big = room.sector([[0, -100], [200, -100], [200, 100], [0, 100]], look);
    const small = room.sector([[200, -30], [260, -30], [260, 30], [200, 30]], look);
    room.done();
    const way = big.walls.filter((each) => each.next === small);
    expect(way).toHaveLength(1);
    expect(way[0].len).toBeCloseTo(60);
    expect(big.walls.filter((each) => each.x1 === 200 && each.ex === 0)).toHaveLength(3);
  });

  it('cuts a piece out at an edge', () => {
    const room = createRoom(placed(64, 0, Math.PI / 2, 0, true));
    const big = room.sector([[0, 0], [100, 0], [100, 100], [0, 100]], look);
    const piece = room.cut(big, [[40, 0], [60, 0], [60, 100], [40, 100]], { ...look, ceil: 96 });
    room.done();
    expect(big.walls.filter((each) => each.next === piece)).toHaveLength(2);
    expect(piece.walls.filter((each) => !each.next)).toHaveLength(2);
    // Each sector lies to the right of its walls.
    for (const { x1, y1, ex, ey, len } of [...big.walls, ...piece.walls].filter((each) => !each.next)) {
      const [x, y] = [x1 + ex / 2 + ey / len, y1 + ey / 2 - ex / len];
      expect(inside(big, x, y) || inside(piece, x, y)).toBe(true);
    }
  });

  it('joins a way out to a way in that is in several pieces, and parts them again', () => {
    const first = createRoom(placed(0, 0, 0));
    first.sector([[0, -96], [64, -96], [64, 96], [0, 96]], look);
    const a = first.done();
    const second = createRoom(placed(64, 0, 0));
    second.sector([[0, -96], [64, -96], [64, -32], [0, -32]], look);
    second.sector([[0, -32], [64, -32], [64, 32], [0, 32]], look);
    second.sector([[0, 32], [64, 32], [64, 96], [0, 96]], look);
    const b = second.done();
    expect(joinRooms(a, b)).toBe(3);
    partRooms(a);
    for (const sector of [...a.sectors, ...b.sectors]) for (const each of sector.walls) expect(a.sectors.includes(sector) && b.sectors.includes(each.next)).toBe(false);
  });

  it('leaves the picture on a door frame where it was as the door goes up', () => {
    const room = createRoom(placed(0, 0, 0));
    const door = room.sector([[0, 0], [16, 0], [16, 128], [0, 128]], { ...look, ceil: 0 });
    room.done();
    const top = () => (door.ceil + door.walls[0].v) % door.walls[0].mid.h;
    const before = top();
    moveCeil(door, 77);
    expect(door.ceil).toBe(77);
    expect(top()).toBeCloseTo(before);
  });
});
