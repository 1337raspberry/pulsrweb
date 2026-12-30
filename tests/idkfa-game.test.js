// The corridor game playing itself (src/looks/print/idkfa-game.js), in a small level made here,
// with no pictures: that it keeps going, keeps out of the walls and keeps time.
import { describe, expect, it } from 'vitest';
import { WORDS } from '../src/looks/print/idkfa-bar.js';
import { createRoom, inside, joinRooms, partRooms, placed } from '../src/looks/print/idkfa-build.js';
import { createFoes } from '../src/looks/print/idkfa-foes.js';
import { createGame } from '../src/looks/print/idkfa-game.js';
import { sees } from '../src/looks/print/idkfa-sight.js';

const chance = (seed) => {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

// Rooms with a door each, in turn: one with a hollow behind a panel, one that turns a corner, and
// one up or down some steps.
function smallLevel() {
  const bare = { w: 64, h: 64, data: new Uint8Array(4096) };
  const rooms = [];
  let place = placed(0, 0, 0);
  let floor = 0;
  let made = 0;
  const look = (more) => ({ wall: bare, floorTex: bare, ceilTex: bare, floor, ceil: floor + 144, ...more });
  function grow() {
    const kind = made % 3;
    made += 1;
    const room = createRoom(place);
    const own = place;
    const at = (x, y) => { const [a, b] = own.at(x, y); return { x: a, y: b }; };
    const doors = [{ sector: room.sector([[0, -64], [0, 64], [32, 64], [32, -64]], look({ ceil: floor })), shut: floor, open: floor + 120, ...at(16, 0) }];
    const spots = [];
    let main;
    let out;
    if (kind === 0) {
      main = room.sector([[32, -64], [32, 64], [32, 200], [640, 200], [640, 64], [640, -64], [640, -176], [420, -176], [300, -176], [32, -176]], look(), [[[180, 80], [220, 80], [220, 120], [180, 120]]]);
      const panel = room.sector([[300, -176], [420, -176], [420, -192], [300, -192]], look({ ceil: floor }));
      const back = room.sector([[300, -192], [420, -192], [420, -290], [300, -290]], look());
      doors.push({ sector: panel, shut: floor, open: floor + 110, ...at(360, -184) });
      spots.push({ ...at(360, -240), sector: back, sort: 'closet' });
      room.way([[0, 0], [640, 0]]);
      out = [640, 0, 0];
    } else if (kind === 1) {
      main = room.sector([[32, -64], [32, 64], [128, 128], [320, 320], [320, 480], [448, 480], [512, 384], [512, 0], [440, -64]], look());
      room.way([[0, 0], [300, 0], [384, 90], [384, 480]]);
      out = [384, 480, Math.PI / 2];
    } else {
      const up = floor > 60 ? -16 : 16;
      room.sector([[32, -64], [32, 64], [32, 128], [200, 128], [200, -128], [32, -128]], look());
      for (let i = 0; i < 5; i++) {
        floor += up;
        const x = 200 + i * 32;
        room.sector([[x, -128], [x, 128], [x + 32, 128], [x + 32, -128]], look());
      }
      main = room.sector([[360, -128], [360, 128], [360, 256], [760, 256], [760, 64], [760, -64], [760, -256], [360, -256]], look());
      room.way([[0, 0], [760, 0]]);
      out = [760, 0, 0];
    }
    const [x, y] = kind === 1 ? [440, 250] : [560, 90];
    spots.push({ ...at(x, y), sector: main, sort: 'floor' }, { ...at(x - 60, y - 30), sector: main, sort: 'floor' });
    const done = { ...room.done(), biome: 'base', kind: `${kind}`, spots, doors, movers: [], goodsAt: [{ ...at(x - 100, y - 60), sector: main }] };
    place = placed(...own.at(out[0], out[1]), own.angle + out[2]);
    if (rooms.length) joinRooms(rooms[rooms.length - 1], done);
    rooms.push(done);
    return done;
  }
  grow();
  return { rooms, grow, forget() { partRooms(rooms.shift()); } };
}

const BEAT = 60 / 124;

// Plays for `seconds` with a kick on every beat. `long()` gives the length of each step, and
// `each` is called after it. A time in `quiet` ([from, to]) is silent.
function play({ seconds, seed = 1, energy = 0.6, long = () => 1 / 60, quiet = null, each = () => {} }) {
  const game = createGame({ level: smallLevel(), art: {}, random: chance(seed) });
  const heard = { beat: 0, beats: 0, sinceBeat: 99, energy, level: 0.6, nearing: 0, silence: 0, drop: 0 };
  let last = -1;
  for (let t = 0; t < seconds;) {
    const dt = long();
    t += dt;
    const silent = quiet && t > quiet[0] && t < quiet[1];
    const n = Math.floor(t / BEAT);
    heard.sinceBeat += dt;
    heard.silence = silent ? 1 : 0;
    heard.drop *= Math.exp(-dt / 1.2);
    if (n !== last && !silent) {
      heard.beats += 1;
      heard.sinceBeat = t - n * BEAT;
      if (n > 0 && n % 128 === 0) heard.drop = 1;
    }
    last = n;
    game.step(dt, heard);
    each(game, t, dt);
  }
  return game;
}

const awayFrom = ({ x1, y1, ex, ey, len }, x, y) => {
  const t = Math.max(0, Math.min(1, ((x - x1) * ex + (y - y1) * ey) / (len * len)));
  return Math.hypot(x - x1 - ex * t, y - y1 - ey * t);
};

function sound(game) {
  const { eye } = game;
  if (![eye.x, eye.y, eye.z, eye.angle].every(Number.isFinite)) throw new Error('the eye is nowhere');
  if (!inside(eye.sector, eye.x, eye.y)) throw new Error('the eye is not in its sector');
  if (eye.z <= eye.sector.floor || eye.z >= eye.sector.ceil) throw new Error('the eye is in the floor or the ceiling');
  for (const wall of eye.sector.walls) {
    if (!wall.next && awayFrom(wall, eye.x, eye.y) < 12) throw new Error('the eye is in a wall');
  }
  if (!(game.health > 0)) throw new Error('health ran out');
  if (game.message !== null && !Object.hasOwn(WORDS, game.message)) throw new Error(`the bar has no words for ${game.message}`);
}

describe('the corridor game', () => {
  it('plays for five minutes, out of the walls and alive', () => {
    const game = play({ seconds: 300, each: sound });
    expect(game.walked).toBeGreaterThan(300 * 110);
    expect(game.tally.kills).toBeGreaterThan(50);
    expect(game.tally.hits).toBeGreaterThan(5);
    expect(game.tally.got).toBeGreaterThan(10);
  });

  it('plays on at steps of any length', () => {
    const random = chance(9);
    const uneven = () => (random() < 0.05 ? 0.25 : random() < 0.1 ? 0 : 0.002 + random() * 0.05);
    const game = play({ seconds: 300, seed: 2, long: uneven, each: sound });
    expect(game.walked).toBeGreaterThan(300 * 100);
  });

  it('fires the shotgun on the beat', () => {
    let shots = 0;
    const off = [];
    play({
      seconds: 120, seed: 3, each(game, t) {
        if (game.tally.shots === shots) return;
        shots = game.tally.shots;
        if (game.gun.name === 'shotgun' && t > 4) off.push(Math.abs(t - Math.round(t / BEAT) * BEAT));
      },
    });
    expect(off.length).toBeGreaterThan(40);
    expect(off.filter((s) => s < 0.04).length / off.length).toBeGreaterThan(0.85);
  });

  it('meets an enemy every few seconds, and no more', () => {
    for (const seed of [4, 5, 6]) {
      const { tally } = play({ seconds: 180, seed });
      expect(180 / tally.met).toBeGreaterThan(2);
      expect(180 / tally.met).toBeLessThan(6);
    }
  });

  // Whether somebody alive is in the picture and not behind a wall.
  const someone = ({ eye, foes }) => foes.some((foe) => {
    if (!foe.alive || foe.shut || foe.state === 'coming') return false;
    const [x, y] = [foe.x - eye.x, foe.y - eye.y];
    const off = Math.atan2(y, x) - eye.angle;
    return Math.abs(off - Math.PI * 2 * Math.round(off / (Math.PI * 2))) < 0.86 && sees(eye, eye.z, foe, foe.tall * 0.7);
  });

  it('leaves the picture to the place itself most of the time, more so in calm music', () => {
    const shareOf = (energy) => {
      let [seen, all] = [0, 0];
      for (const seed of [11, 12, 13]) play({ seconds: 120, seed, energy, each(game) { all += 1; if (someone(game)) seen += 1; } });
      return seen / all;
    };
    const [busy, calm] = [shareOf(0.8), shareOf(0.4)];
    expect(busy).toBeLessThan(0.5);
    expect(calm).toBeGreaterThan(0.08);
    expect(busy).toBeGreaterThan(calm);
  });

  it('fells the big one with a single hit', () => {
    const foes = createFoes({ art: {}, random: chance(1), on: {} });
    const sector = { floor: 0, ceil: 128, walls: [] };
    const bull = foes.add('bull', 200, 0, sector, { heading: Math.PI });
    expect(foes.hit(bull, 1, 0, false)).toBe(true);
    expect(bull.alive).toBe(false);
  });

  it('turns no faster than is good to watch', () => {
    const turns = [];
    let angle = null;
    play({ seconds: 240, seed: 14, energy: 0.8, each({ eye }) { if (angle !== null) turns.push((Math.abs(eye.angle - angle) * 60 * 180) / Math.PI); angle = eye.angle; } });
    turns.sort((a, b) => a - b);
    expect(turns[Math.floor(turns.length * 0.9)]).toBeLessThan(170);
    expect(turns[Math.floor(turns.length * 0.99)]).toBeLessThan(260);
  });

  it('wears its armour down and finds more', () => {
    const had = [];
    for (const seed of [15, 16, 17]) play({ seconds: 300, seed, energy: 0.8, each: (game) => had.push(game.armour) });
    had.sort((a, b) => a - b);
    expect(had[0]).toBeGreaterThanOrEqual(10);
    expect(had.at(-1)).toBeLessThanOrEqual(110);
    expect(had[Math.floor(had.length * 0.9)] - had[Math.floor(had.length * 0.1)]).toBeGreaterThan(20);
  });

  it('stands still in silence and goes on after it', () => {
    let before = 0;
    let during = 0;
    let after = 0;
    let shots = 0;
    play({
      seconds: 40, seed: 7, quiet: [20, 30], each(game, t) {
        if (t < 22) { before = game.walked; shots = game.tally.shots; } else if (t < 29.9) {
          during = game.walked;
          expect(game.tally.shots).toBe(shots);
        } else after = game.walked;
      },
    });
    expect(Math.abs(during - before)).toBeLessThan(3);
    expect(after - during).toBeGreaterThan(500);
  });

  it('brings out the big gun on a drop, and puts it away again', () => {
    const held = [];
    const game = play({ seconds: 128 * BEAT + 14, seed: 8, each: (now) => { if (held.at(-1) !== now.gun.name) held.push(now.gun.name); } });
    expect(held).toEqual(['shotgun', 'chaingun', 'shotgun']);
    expect(game.arms).toEqual([2, 3, 4]);
  });
});
