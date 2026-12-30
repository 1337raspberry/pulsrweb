// The corridor game playing itself, in time with the music: what the runner wants from moment to
// moment, who comes and when, what is shot, picked up and opened. It draws nothing: it gives
// where the eye is and what stands where, for idkfa-draw.js to draw.
//
// Whatever acts does so by tics of 1/35 s, and what is seen glides between them, so that it is
// as smooth as the screen it is on. Shots, doors and arrivals wait for a beat where there is one.
import { follow, inside, moveCeil } from './idkfa-build.js';
import { createFoes, KINDS } from './idkfa-foes.js';
import { createGun } from './idkfa-gun.js';
import { createPace } from './idkfa-pace.js';
import { createRunner, RUN, wrapped } from './idkfa-runner.js';
import { HEADROOM, roomRound, sees, STEP, trace } from './idkfa-sight.js';
import { createWalk } from './idkfa-walk.js';

const TIC = 1 / 35;
const LONGEST = 0.25;
// How many rooms are kept ready ahead of the runner and behind.
const AHEAD = 4;
const BEHIND = 2;

// ---- enemies: how many, and where ---------------------------------------------------------------
// Seconds between one enemy and the next, in calm music and in busy, and how much longer that
// gets as a drop draws near (as a share of itself).
const EVERY = [13, 8];
const HELD_BACK = 1.8;
// The share of them that stand about in the rooms already; the rest arrive as they are wanted.
const STANDING = 0.55;
// How far ahead along the walk they arrive, in units.
const ARRIVE = [310, 720];
const ARRIVE_NEAREST = 270;
// How long the view may be empty of anyone alive before more arrive, in seconds, in calm music and
// in busy; and the least time from one arrival to the next.
const BARE = [10, 6];
const ARRIVALS_APART = 0.9;
// How many wait behind the door to another biome, and how far past it, in units. They are kept
// few throughout, because it is the place they are in that plays the music.
const GREETERS = 1;
const GREET = [230, 480];
// The most alive at once, and the most in a crowd.
const MOST_FOES = 5;
const MOST_IN_CROWD = 7;
// The most in one group, and how likely a panel is to have somebody behind it.
const TOGETHER = 2;
const BEHIND_PANELS = 0.22;
// How many of a hundred are bulls, how many imps (the rest are soldiers), and how many of any
// kind can be seen through.
const BULLS = 10;
const IMPS = 45;
const SEEN_THROUGH = 4;
// ---- a drop -------------------------------------------------------------------------------------
// How long the big gun stays, in seconds: at least, at most, and how many come to meet it.
const SPREE = [6, 10];
const CROWD = 3;
// More keep coming, up to so many in sight at once, until this long before the last of it.
const CROWD_KEPT = 2;
const CROWD_ENDS = 1.5;
// The least time from one of them to the next, in seconds.
const CROWD_APART = 1.3;
// The big gun's place among the arms on the bar.
const BIG_GUN = 4;
// ---- shooting -----------------------------------------------------------------------------------
const PELLETS = 7;
// How far pellets stray to either side, in radians, and up and down as a rise per unit.
const STRAYS = 0.085;
const STRAYS_UP = 0.035;
const RANGE = 1400;
// Blood nearer the eye than this, in units, would be a few huge squares.
const TOO_NEAR = 95;
// How far off the aim may be for a shot, in radians, beyond the target's own width.
const AIMED = 0.07;
// With no beat for this long, in seconds, the gun is fired without one.
const WAITS = 0.7;
// The big gun: seconds from one shot to the next with no beat to go by, shots to a beat, how
// many pellets each is worth, and the share of its kills that go to pieces.
const RATTLE = 0.115;
const TO_A_BEAT = 4;
const HEAVY = 2;
const SHREDS = 0.35;
// It is fired while it swings from one to the next: how far off it may point, in radians, and for
// how long after the last was in sight, in seconds.
const RAKES = 0.5;
const RAKES_ON = 0.3;
// Nearer than this, in units, a shotgun's kill goes to pieces, now and then.
const POINT_BLANK = 170;
const BURSTS = 0.34;
// And this share of its other kills.
const BURSTS_ANYWAY = 0.18;
// It is not fired at anything further off than this, in units: they are let come.
const IN_RANGE = 540;
const HEAVY_RANGE = 800;
// The furthest off a barrel is shot at, and the nearest, in units.
const BARREL_RANGE = [170, 620];
// ---- the runner ---------------------------------------------------------------------------------
// How far off a target may be, in units, and how far round from the way ahead, in radians.
const TARGETS = 1000;
const TURNS_TO = 1.9;
// Further round than this from where they look, in radians, only somebody near is turned to.
const GLANCES_TO = 1.05;
const BESIDE = 260;
// Seconds before a new target is noticed.
const NOTICES = 0.17;
// Seconds of a fight before they press on regardless.
const PATIENCE = 2.5;
// After this many seconds of one a shot does more, so that nothing holds them up for long, and by
// how many times.
const DRAGS = 2.2;
const HARDER = 1.8;
// ---- being hit, and getting better --------------------------------------------------------------
// Seconds from one hit to the next, and what one takes.
const HIT_EVERY = [2, 5];
const HURTS = [14, 32];
const LOWEST = 25;
// Armour takes this many times what a hit takes, before health takes any more than a part of it,
// and is never quite gone.
const ARMOUR_TAKES = 1.1;
const ARMOUR_LEAST = 10;
// Small armour is left out of the trails above this much of it.
const ARMOUR_ENOUGH = 65;
const HIGHEST = 120;
const RED = [225, 20, 10];
const GOLD = [230, 190, 80];
const HIT_FLASH = 0.42;
const HIT_FADES = 0.4;
const GOT_FLASH = 0.18;
const GOT_FADES = 0.35;
const REACHES = 24;
const SAYS_FOR = 1.2;
// What each thing picked up gives.
const GOODS = {
  medkit: { health: 25, most: 100, big: true },
  stim: { health: 10, most: 100 },
  flask: { health: 1, most: HIGHEST },
  helmet: { armour: 3, most: 110 },
  vest: { armour: 55, most: 110, big: true },
  shells: { shells: 10, most: 60 },
  shellbox: { shells: 20, most: 60, big: true },
};
// ---- doors, flying things and the rest ----------------------------------------------------------
// How near a door is when it begins to open, in units and in seconds of running, and how long it
// takes, in seconds.
const OPENS_AT = 165;
const OPENS_BY = 0.78;
const OPENS_IN = 0.6;
const CLOSET_FROM = 340;
const BALL_SPEED = 350;
const BLAST = 125;
// Pictures of what moves by itself, and tics to each: { how many, tics }.
const STIRS = { torch: [4, 4], torchlow: [4, 4], barrel: [2, 9] };
// What flares up and is gone: how many pictures and tics to each.
const PUFFS = { puff: [4, 3], blood: [3, 5], 'ball-burst': [3, 4], fog: [8, 4], 'barrel-burst': [5, 4] };

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// `level` gives `rooms`, `grow()` and `forget(room)` (idkfa-level.js), `art` the sprites by name
// (idkfa-art.js), which may come later into the same object, and `random` numbers from 0 to 1.
export function createGame({ level, art, random }) {
  const among = ([a, b]) => a + random() * (b - a);
  const oneOf = (list) => list[Math.floor(random() * list.length)];

  const walk = createWalk();
  const pace = createPace();
  const gun = createGun();
  // Each room as the game knows it: { room, from, to, filled, doors, goods, props, spots }.
  const rooms = [];
  const roomOf = new Map();
  const flares = [];
  const balls = [];
  const things = [];

  let seconds = 0;
  let part = 0;
  let tics = 0;
  let here = 0;
  let heard = { beats: 0, energy: 0.5, level: 0, nearing: 0, silence: 1, drop: 0, beat: 0 };
  // Enemies owed: grows with time and falls as each is first seen.
  let owed = 0.5;
  let crowd = 0;
  let spree = 0;
  let dropWas = 0;
  let target = null;
  let soon = null;
  let last = null;
  let noticing = 0;
  let fight = 0;
  let waited = 0;
  let stroke = 0;
  let rattled = 0;
  let raking = 0;
  let hitWas = 0;
  let beatWas = 0;
  let bare = 0;
  let arrivedAgo = 9;
  let biome = null;
  let glance = null;
  let glanceIn = 2;
  let sidling = 0;
  let sidlingFor = 0;
  let hitIn = 5;
  let red = 0;
  let gold = 0;
  let face = { look: 'ahead', left: 1 };
  let said = 0;
  let boom = 0;

  const foes = createFoes({
    art, random,
    on: {
      met() { tally.met += 1; owed -= 1; },
      shoots(foe) { if (mayHurt(foe)) hurt(foe); },
      bites(foe) { if (foe.far < KINDS.bull.reach + 20 && hitIn < 4) hurt(foe); },
      throws(foe) { throwBall(foe); },
    },
  });
  // What has happened so far, for tests and trials.
  const tally = { shots: 0, bursts: 0, kills: 0, hits: 0, met: 0, got: 0 };

  // ---- rooms -------------------------------------------------------------------------------------

  function learn(room) {
    const before = walk.end();
    walk.add(room);
    const to = walk.end();
    for (const sector of room.sectors) roomOf.set(sector, room);
    const known = { room, from: before, to, filled: false, doors: [], goods: [], props: [], solid: [], spots: [] };
    for (const door of room.doors ?? []) {
      // A door the walk goes through, or a panel at its side with someone behind it.
      let [first, last] = [Infinity, -Infinity];
      for (let s = before; s <= to; s += 6) {
        const at = walk.at(s, 0.5);
        if (!inside(door.sector, at.x, at.y)) continue;
        first = Math.min(first, s);
        last = s;
      }
      const near = walk.nearest(door.x, door.y, before, to);
      known.doors.push({ ...door, through: last >= first, from: last >= first ? first - 6 : near.s, away: near.away, moved: 0, opening: false });
      moveCeil(door.sector, door.shut);
    }
    for (const thing of room.things ?? []) if (thing.sector) known.props.push(propOf(thing));
    // A place that turned out to be inside something solid has no sector.
    known.spots = (room.spots ?? []).filter((spot) => spot.sector).map((spot) => ({ ...spot, ...walk.nearest(spot.x, spot.y, before, to), taken: false }));
    rooms.push(known);
    return known;
  }

  function propOf(thing) {
    return { ...thing, z: thing.z ?? thing.sector.floor, stirs: STIRS[thing.kind] ?? null, offset: Math.floor(random() * 8), hung: thing.kind === 'hanging' && thing.z === undefined };
  }

  function keepRooms() {
    while (here < rooms.length - 1 && runner.s >= rooms[here].to) here += 1;
    for (let i = 0; i < 12 && rooms.length - 1 - here < AHEAD; i++) {
      level.grow();
      for (const room of level.rooms) if (!rooms.some((each) => each.room === room)) learn(room);
    }
    if (here > BEHIND) {
      level.forget(rooms[here].room);
      let lost = false;
      while (rooms.length && here > 0 && !level.rooms.includes(rooms[0].room)) {
        const { room } = rooms.shift();
        for (const sector of room.sectors) roomOf.delete(sector);
        walk.drop(room);
        here -= 1;
        lost = true;
      }
      if (lost) {
        const gone = (each) => !roomOf.has(each.sector);
        foes.forget(gone);
        for (const list of [flares, balls]) keepOnly(list, (each) => !gone(each));
        if (target && gone(target)) target = null;
      }
    }
    for (let i = 0; i <= here + 1 && i < rooms.length; i++) if (!rooms[i].filled) fill(rooms[i], i === 0 && tics === 0);
  }

  const every = () => (EVERY[0] + (EVERY[1] - EVERY[0]) * smooth(0.2, 0.75, heard.energy ?? 0.5)) * (1 + HELD_BACK * (heard.nearing ?? 0));

  const kindOf = () => {
    const n = random() * 100;
    return n < BULLS ? 'bull' : n < BULLS + IMPS ? 'imp' : 'soldier';
  };
  const nature = () => ({ fuzz: random() * 100 < SEEN_THROUGH });

  // Peoples a room the runner is about to come to, and lays out what is to be found there.
  function fill(known, first) {
    known.filled = true;
    const { spots, from, to } = known;
    const clear = spots.filter((spot) => !first || spot.s > from + 260);
    let wanted = Math.round(((to - from) / 165 / every()) * STANDING + random() * 0.6);
    // Whoever is behind a panel is over and above, and comes out as it opens.
    const closets = clear.filter((spot) => spot.sort === 'closet');
    const opens = random() < BEHIND_PANELS;
    for (const spot of closets) {
      if (!opens) break;
      put(spot, { shut: true, awake: true });
      wanted -= 1;
    }
    const others = clear.filter((spot) => spot.sort !== 'closet');
    // In groups: one place is picked, then those nearest to it.
    while (wanted > 0) {
      const open = others.filter((spot) => !spot.taken);
      if (!open.length) break;
      const lead = oneOf(open);
      const size = Math.min(wanted, 1 + Math.floor(random() * TOGETHER));
      open.sort((a, b) => Math.hypot(a.x - lead.x, a.y - lead.y) - Math.hypot(b.x - lead.x, b.y - lead.y));
      for (const spot of open.slice(0, size)) put(spot);
      wanted -= size;
    }
    const spare = others.filter((spot) => !spot.taken && spot.sort === 'floor' && spot.away > 60);
    // Barrels: at places nobody has, or anywhere there is room beside the walk.
    let barrels = Math.floor(random() * 1.5 + (to - from) / 2200);
    for (let s = from + 140 + random() * 120; barrels > 0 && s < to - 90; s += 170 + random() * 200) {
      const spot = spare.pop();
      const at = spot ?? placeBy(s, 330);
      if (!at || walk.nearest(at.x, at.y, from, to).away < 48) continue;
      if (spot) spot.taken = true;
      setBarrel(known, at.x, at.y, at.sector);
      barrels -= 1;
    }
    stock(known);
  }

  function put(spot, more = {}) {
    spot.taken = true;
    const back = walk.at(Math.max(walk.start(), spot.s - 120), 20);
    const ledge = spot.sort === 'ledge';
    let kind = kindOf();
    if (kind === 'bull' && ledge) kind = 'imp';
    // Turned more or less to where the runner will come from.
    const heading = Math.atan2(back.y - spot.y, back.x - spot.x) + (random() - 0.5) * 3;
    return foes.add(kind, spot.x, spot.y, spot.sector, { heading, ledge, spot, ...nature(), ...more });
  }

  function stock(known) {
    const { room, from, to } = known;
    const lay = (kind, x, y, sector) => {
      const near = walk.nearest(x, y, from, to);
      known.goods.push({ kind, x, y, z: sector.floor, sector, s: near.s, side: near.side, away: near.away, sprite: undefined });
    };
    const places = (room.goodsAt ?? []).filter((at) => at.sector);
    let wanted = (game.health < 45 ? 1 : 0) + Math.floor(random() * 2.4);
    while (wanted > 0 && places.length) {
      const [at] = places.splice(Math.floor(random() * places.length), 1);
      const chances = [
        ['medkit', game.health < 50 ? 6 : game.health < 70 ? 1.6 : 0.12], ['stim', game.health < 50 ? 2 : 0.25],
        ['shells', gun.shells < 20 ? 6 : 1.6], ['shellbox', gun.shells < 15 ? 6 : 0.5], ['vest', game.armour < 40 ? 1.6 : 0],
      ];
      let n = random() * chances.reduce((sum, [, c]) => sum + c, 0);
      const [kind] = chances.find(([, c]) => (n -= c) < 0) ?? chances[0];
      lay(kind, at.x, at.y, at.sector);
      wanted -= 1;
    }
    // A trail of small things down the middle of the walk.
    if (to - from > 260 && random() < 0.4) {
      const kind = random() < 0.3 || game.armour > ARMOUR_ENOUGH ? 'flask' : 'helmet';
      const many = 3 + Math.floor(random() * 3);
      const s0 = from + 60 + random() * (to - from - 80 - many * 38);
      let sector = room.sectors[0];
      for (let i = 0; i < many; i++) {
        const at = walk.at(s0 + i * 38, 26);
        sector = room.sectors.find((each) => inside(each, at.x, at.y));
        if (sector && !known.goods.some((each) => Math.hypot(each.x - at.x, each.y - at.y) < 26)) lay(kind, at.x, at.y, sector);
      }
    }
  }

  // ---- arrivals ---------------------------------------------------------------------------------

  // Somewhere ahead for one to arrive, or null. `near` keeps a group together.
  function placeAhead(near, inSight) {
    const stop = holdAt();
    for (let tries = 0; tries < 14; tries++) {
      const s = near ? near.s + (random() - 0.5) * 170 : runner.s + among(ARRIVE);
      if (s > walk.end() - 40 || s > stop + 40 || s < runner.s + ARRIVE_NEAREST) continue;
      const at = placeBy(s, 300);
      // Somewhere they will be seen from the first, if there is any such place.
      if (at && (!inSight || tries > 9 || sees(runner, runner.z, { ...at, z: at.sector.floor }, 40))) return at;
    }
    return null;
  }

  // Somewhere to stand within `wide` units across, at `s` along the walk, or null.
  function placeBy(s, wide) {
    for (let tries = 0; tries < 2; tries++) {
      const side = (random() - 0.5) * wide;
      const [middle, dir] = [walk.at(s, 20), walk.along(s, 20)];
      const from = sectorOn(s, middle);
      if (!from) continue;
      const [x, y] = [middle.x - dir.y * side, middle.y + dir.x * side];
      const sector = follow(from, x, y, 3);
      if (!sector || Math.abs(sector.floor - from.floor) > 60 || sector.ceil - sector.floor < 64) continue;
      if (roomRound(sector, x, y, 30, STEP, STEP) < 28) continue;
      if (Math.hypot(x - runner.x, y - runner.y) < ARRIVE_NEAREST) continue;
      if (foes.list.some((foe) => foe.alive && Math.hypot(foe.x - x, foe.y - y) < 46)) continue;
      return { x, y, s, sector };
    }
    return null;
  }

  // The sector (x, y) is in, wherever that is, or null.
  function anywhere(x, y) {
    for (let i = Math.max(0, here - 1); i < Math.min(rooms.length, here + 3); i++) {
      const found = rooms[i].room.sectors.find((sector) => inside(sector, x, y));
      if (found) return found;
    }
    return null;
  }

  // A barrel in sight at a good distance to shoot at, or null: the first of them, or with `beside`
  // only one with somebody next to it.
  function barrelAhead(beside = false) {
    for (let i = here; i < Math.min(rooms.length, here + 3); i++) {
      for (const prop of rooms[i].props) {
        if (!prop.live || !prop.sighted || prop.far < BARREL_RANGE[0] || prop.far > BARREL_RANGE[1]) continue;
        if (Math.abs(wrapped(Math.atan2(prop.y - runner.y, prop.x - runner.x) - runner.angle)) > GLANCES_TO * 0.8) continue;
        if (!beside || foes.list.some((foe) => foe.alive && !foe.shut && foe.state !== 'coming' && Math.hypot(foe.x - prop.x, foe.y - prop.y) < BLAST * 0.85)) return prop;
      }
    }
    return null;
  }

  // Somewhere to stand next to `barrel`, or null.
  function besideBarrel(barrel) {
    for (let tries = 0; tries < 6; tries++) {
      const angle = random() * Math.PI * 2;
      const far = 42 + random() * 45;
      const [x, y] = [barrel.x + Math.cos(angle) * far, barrel.y + Math.sin(angle) * far];
      const sector = follow(barrel.sector, x, y, 3);
      if (!sector || sector.ceil - sector.floor < 64 || roomRound(sector, x, y, 24, STEP, STEP) < 22) continue;
      if (Math.hypot(x - runner.x, y - runner.y) < ARRIVE_NEAREST || foes.list.some((foe) => foe.alive && Math.hypot(foe.x - x, foe.y - y) < 40)) continue;
      return { x, y, s: walk.nearest(x, y, runner.s, runner.s + 900).s, sector };
    }
    return null;
  }

  function setBarrel(known, x, y, sector) {
    const barrel = propOf({ kind: 'barrel', x, y, sector });
    // What a target has to have (see idkfa-foes.js).
    Object.assign(barrel, { live: true, alive: true, sighted: false, far: 9999, unseen: 0, state: 'standing', wide: 14, tall: 32 });
    known.props.push(barrel);
    return barrel;
  }

  // Those who wait behind the door to another biome, for it to open on.
  function greet(door) {
    for (let i = 0; i < GREETERS; i++) {
      const s = door.from + among(GREET);
      if (s > walk.end() - 40) continue;
      const at = placeBy(s, 220);
      if (!at) continue;
      foes.add(random() < 0.5 ? 'imp' : 'soldier', at.x, at.y, at.sector, { awake: true, heading: Math.atan2(runner.y - at.y, runner.x - at.x), ...nature() });
    }
  }

  function sectorOn(s, at) {
    const known = rooms.find((each) => s < each.to) ?? rooms[rooms.length - 1];
    return known.room.sectors.find((sector) => inside(sector, at.x, at.y)) ?? null;
  }

  function arrive(many, { crowded = false } = {}) {
    // Enough to be going on with.
    if (foes.list.reduce((sum, foe) => sum + (foe.alive && foe.sighted && foe.far < 420 ? 1 : 0), 0) >= (crowded ? 3 : 2)) return 0;
    const alive = foes.list.reduce((sum, foe) => sum + (foe.alive ? 1 : 0), 0);
    let left = Math.min(many, (crowded ? MOST_IN_CROWD : MOST_FOES) - alive);
    // As likely as not beside a barrel, if one is in sight.
    const barrel = crowded || random() < 0.55 ? null : barrelAhead();
    let near = barrel ? { s: walk.nearest(barrel.x, barrel.y, runner.s, runner.s + ARRIVE[1] + 100).s } : null;
    let came = 0;
    while (left > 0) {
      left -= 1;
      const at = (barrel && besideBarrel(barrel)) || placeAhead(crowded && random() < 0.5 ? null : near, true);
      if (!at) continue;
      near = at;
      came += 1;
      let kind = kindOf();
      if (crowded && kind === 'bull' && random() < 0.4) kind = 'imp';
      const heading = Math.atan2(runner.y - at.y, runner.x - at.x);
      const spot = { ...at, z: at.sector.floor };
      if (sees(runner, runner.z, spot, 40)) {
        foes.add(kind, at.x, at.y, at.sector, { fog: true, heading, ...nature() });
        flare('fog', at.x, at.y, at.sector.floor + 30, at.sector, { bright: true });
      } else foes.add(kind, at.x, at.y, at.sector, { heading, ...nature() });
    }
    if (came) arrivedAgo = 0;
    return came;
  }

  function flare(kind, x, y, z, sector, more = {}) {
    const [many, takes] = PUFFS[kind];
    flares.push({ kind, x, y, z, fromZ: z, at: z, sector, many, takes, tic: 0, frame: 0, rises: 0, sprite: undefined, ...more });
  }

  // ---- shooting ----------------------------------------------------------------------------------

  // The height a shot is meant for on `foe`.
  const heart = (foe) => foe.z + foe.tall * 0.7;

  // One pellet, flying at `angle` and rising by `rise`. Gives who it hits, or null.
  function pellet(angle, rise, marks) {
    const [dx, dy] = [Math.cos(angle), Math.sin(angle)];
    const end = trace(runner.sector, runner.x, runner.y, runner.z, dx, dy, rise, RANGE);
    let met = null;
    let best = end.far;
    for (const foe of foes.list) {
      if (!foe.alive || foe.shut || foe.state === 'coming') continue;
      const [rx, ry] = [foe.x - runner.x, foe.y - runner.y];
      const on = rx * dx + ry * dy;
      if (on < 8 || on >= best || Math.abs(rx * dy - ry * dx) > foe.wide) continue;
      const z = runner.z + rise * on;
      if (z < foe.z - 4 || z > foe.z + foe.tall + 6) continue;
      best = on;
      met = foe;
    }
    const barrel = barrelOn(dx, dy, best);
    if (barrel) { burst(barrel); return null; }
    const [x, y, z] = [runner.x + dx * (best - 5), runner.y + dy * (best - 5), runner.z + rise * (best - 5)];
    if (met) {
      if (marks && best > TOO_NEAR) flare('blood', x, y, z, met.sector, { rises: -34 });
    } else if (!end.open && marks && !(end.wall === null && end.sector.sky && rise > 0)) {
      flare('puff', x, y, z, end.sector, { rises: 22, bright: true });
    }
    return met;
  }

  function barrelOn(dx, dy, before) {
    for (let i = Math.max(0, here - 1); i < Math.min(rooms.length, here + 3); i++) {
      for (const prop of rooms[i].props) {
        if (!prop.live) continue;
        const [rx, ry] = [prop.x - runner.x, prop.y - runner.y];
        const on = rx * dx + ry * dy;
        if (on > 60 && on < before && Math.abs(rx * dy - ry * dx) < 12) return prop;
      }
    }
    return null;
  }

  function burst(barrel) {
    barrel.live = false;
    barrel.alive = false;
    barrel.gone = true;
    tally.bursts += 1;
    flare('barrel-burst', barrel.x, barrel.y, barrel.z, barrel.sector, { bright: true });
    boom = 1;
    for (const foe of foes.list) {
      const far = Math.hypot(foe.x - barrel.x, foe.y - barrel.y);
      if (foe.alive && !foe.shut && foe.state !== 'coming' && far < BLAST) strike(foe, 9, Math.atan2(foe.y - barrel.y, foe.x - barrel.x), far < BLAST * 0.5);
    }
  }

  function strike(foe, pellets, angle, toPieces) {
    if (!foes.hit(foe, pellets, angle, toPieces)) return;
    tally.kills += 1;
  }

  function shoot() {
    const heavy = gun.name === 'chaingun';
    gun.fire(pace.period);
    tally.shots += 1;
    waited = 0;
    let angle = runner.angle;
    let rise = 0;
    if (target) {
      // Near enough is good enough: the shot is drawn most of the way onto what it is meant for.
      const far = Math.max(20, Math.hypot(target.x - runner.x, target.y - runner.y));
      const off = wrapped(Math.atan2(target.y - runner.y, target.x - runner.x) - angle);
      if (Math.abs(off) < 0.25) angle += off * 0.8;
      rise = (heart(target) - runner.z) / far;
    }
    const found = new Map();
    const many = heavy ? 1 : PELLETS;
    for (let i = 0; i < many; i++) {
      const wide = (random() - random()) * STRAYS * (heavy ? 0.45 : 1);
      const met = pellet(angle + wide, rise + (random() - random()) * STRAYS_UP, heavy || i % 2 === 0);
      if (met) found.set(met, (found.get(met) ?? 0) + (heavy ? HEAVY : 1));
    }
    for (const [foe, met] of found) {
      const pellets = fight > DRAGS ? met * HARDER : met;
      const near = Math.hypot(foe.x - runner.x, foe.y - runner.y) < POINT_BLANK;
      strike(foe, pellets, angle, heavy ? random() < SHREDS : random() < (near && pellets >= 5 ? BURSTS : BURSTS_ANYWAY));
    }
  }

  // Whether the gun points near enough at the target.
  function onTarget() {
    if (!target || !target.sighted || target.state === 'coming') return false;
    const far = Math.hypot(target.x - runner.x, target.y - runner.y);
    if (far > (target.live ? BARREL_RANGE[1] : IN_RANGE)) return false;
    return Math.abs(wrapped(Math.atan2(target.y - runner.y, target.x - runner.x) - runner.angle)) < AIMED + target.wide / Math.max(40, far);
  }

  function pull(dt, struck) {
    if (calm()) return;
    if (gun.name === 'chaingun') {
      rattled += dt;
      raking = target ? RAKES_ON : raking - dt;
      const swung = target ? target.far < HEAVY_RANGE && Math.abs(wrapped(Math.atan2(target.y - runner.y, target.x - runner.x) - runner.angle)) < RAKES : raking > 0;
      const now = Math.floor(pace.clock * TO_A_BEAT);
      const sound = heard.hit ?? 0;
      const due = (pace.period ? now !== stroke : rattled >= RATTLE) || (sound > 0.5 && sound > hitWas + 0.15);
      hitWas = sound;
      stroke = now;
      if (gun.ready && (due || struck) && rattled > 0.05 && swung) {
        rattled = 0;
        shoot();
      }
      return;
    }
    const set = onTarget();
    if (!set || !gun.ready) beatWas = Math.floor(pace.clock);
    waited = set && gun.ready ? waited + dt : 0;
    if (!set || !gun.ready) return;
    // On the beat; or where a beat would have been, if one is missed; or with no beat to go by at
    // all, after a while. So never just before one that is due.
    const counted = Math.floor(pace.clock);
    const missed = pace.period > 0 && pace.since > pace.period * 1.3 && counted !== beatWas;
    beatWas = counted;
    if (struck || missed || (!pace.period && pace.since > WAITS && waited > WAITS * 0.6)) shoot();
  }

  // ---- what the enemies do to the runner --------------------------------------------------------

  const mayHurt = (foe) => hitIn <= 0 && foe.sighted && foe.inView;

  function hurt(foe) {
    hitIn = among(HIT_EVERY);
    let takes = Math.round(among(HURTS));
    // The worse things are, the less there is still to lose.
    if (game.health < 45) takes = Math.min(takes, 5);
    const worn = Math.min(Math.round(takes * ARMOUR_TAKES), game.armour - ARMOUR_LEAST);
    const saved = worn > 0 ? Math.floor(worn / ARMOUR_TAKES / 2) : 0;
    game.armour -= Math.max(0, worn);
    game.health = Math.max(LOWEST, game.health - takes + saved);
    tally.hits += 1;
    red = 0.6 + 0.4 * Math.min(1, takes / 12);
    const off = wrapped(Math.atan2(foe.y - runner.y, foe.x - runner.x) - runner.angle);
    runner.jolt((off > 0 ? -1 : 1) * 0.035, 3 + takes * 0.15);
    face = { look: takes > 8 ? 'ouch' : off > 0.35 ? 'left' : off < -0.35 ? 'right' : random() < 0.5 ? 'rage' : 'ouch', left: 0.8 };
  }

  function throwBall(foe) {
    const hits = mayHurt(foe);
    const far = Math.max(40, Math.hypot(foe.x - runner.x, foe.y - runner.y));
    let angle = Math.atan2(runner.y - foe.y, runner.x - foe.x);
    // One that is to miss goes by at arm's length, on the side away from where the runner is headed.
    if (!hits) angle += ((random() < 0.5 ? -1 : 1) * (48 + random() * 40)) / far;
    else hitIn = 2.5;
    const z = foe.z + foe.tall * 0.62;
    balls.push({
      x: foe.x, y: foe.y, z, fromX: foe.x, fromY: foe.y, fromZ: z, sector: foe.sector, foe, hits, tic: 0,
      dx: Math.cos(angle) * BALL_SPEED * TIC, dy: Math.sin(angle) * BALL_SPEED * TIC, dz: ((runner.z - 10 - z) / far) * BALL_SPEED * TIC, sprite: undefined, bright: true,
    });
  }

  function flyBalls() {
    keepOnly(balls, (ball) => {
      [ball.fromX, ball.fromY, ball.fromZ] = [ball.x, ball.y, ball.z];
      ball.tic += 1;
      const [x, y, z] = [ball.x + ball.dx, ball.y + ball.dy, ball.z + ball.dz];
      const sector = follow(ball.sector, x, y, 3);
      const near = Math.hypot(x - runner.x, y - runner.y);
      if (ball.hits && near < 26) {
        hurt(ball.foe);
        flare('ball-burst', ball.x, ball.y, ball.z, ball.sector, { bright: true });
        return false;
      }
      if (!sector || z < sector.floor + 2 || (z > sector.ceil - 2 && !sector.sky) || roomRound(sector, x, y, 6, z - sector.floor) < 5) {
        flare('ball-burst', ball.x, ball.y, ball.z, ball.sector, { bright: true });
        return false;
      }
      [ball.x, ball.y, ball.z, ball.sector] = [x, y, z, sector];
      return ball.tic < 160;
    });
  }

  // ---- what is picked up -------------------------------------------------------------------------

  const useful = ({ kind }) => {
    const { most, health, armour } = GOODS[kind];
    return health ? game.health < most : armour ? game.armour < most : gun.shells < most;
  };

  function gather() {
    for (const known of [rooms[here - 1], rooms[here], rooms[here + 1]]) {
      if (!known) continue;
      for (const each of known.goods) {
        if (each.gone || Math.hypot(each.x - runner.x, each.y - runner.y) > REACHES || !useful(each)) continue;
        each.gone = true;
        const { health = 0, armour = 0, shells = 0, most, big } = GOODS[each.kind];
        if (health) game.health = Math.min(most, game.health + health);
        if (armour) game.armour = Math.min(most, game.armour + armour);
        if (shells) gun.shells = Math.min(most, gun.shells + shells);
        gold = 1;
        tally.got += 1;
        game.message = each.kind;
        said = SAYS_FOR;
        if (big) face = { look: 'grin', left: 1.1 };
      }
    }
  }

  // ---- doors -------------------------------------------------------------------------------------

  // How far along the walk the runner may go: up to the first door not open enough yet.
  function holdAt() {
    for (let i = here; i < Math.min(rooms.length, here + 3); i++) {
      for (const door of rooms[i].doors) {
        if (door.through && door.from > runner.s - 20 && door.sector.ceil - door.shut < HEADROOM + 2) return door.from - 20;
      }
    }
    return Infinity;
  }

  function openDoors(dt, struck) {
    for (let i = here; i < Math.min(rooms.length, here + 3); i++) {
      const known = rooms[i];
      for (const door of known.doors) {
        if (door.moved >= 1) continue;
        if (!door.opening) {
          const before = door.from - runner.s;
          if (door.through) {
            // One to another biome opens on a beat, a little sooner, on those who wait behind it.
            const near = Math.max(OPENS_AT, runner.speed * OPENS_BY);
            const between = rooms[i + 1] !== undefined && rooms[i + 1].room.biome !== known.room.biome && door.from > known.to - 200;
            door.opening = before < near || (between && struck && before < near + 110);
            if (door.opening && between && !calm()) greet(door);
          }
          else {
            const close = Math.hypot(door.x - runner.x, door.y - runner.y);
            const well = (runner.s - known.from) / (known.to - known.from) > 0.3 || close < 150;
            // Nobody behind it: it stays a wall.
            door.opening = i === here && well && close < CLOSET_FROM && (struck || pace.since > 1.2) && !calm() && behind(door).length > 0;
          }
          if (door.opening && !door.through) for (const foe of behind(door)) foe.waking = true;
        }
        if (!door.opening) continue;
        door.moved = Math.min(1, door.moved + dt / OPENS_IN);
        moveCeil(door.sector, door.shut + (door.open - door.shut) * door.moved);
        if (door.moved > 0.02 && !door.through) for (const foe of behind(door)) { foe.shut = false; foes.wake(foe, runner); }
      }
    }
  }

  // Those shut in behind a panel: in its own sector or in one that opens onto it.
  function behind(door) {
    return foes.list.filter((foe) => foe.shut && (foe.sector === door.sector || Math.hypot(foe.x - door.x, foe.y - door.y) < 110 || door.sector.walls.some((wall) => wall.next === foe.sector)));
  }

  // ---- what the runner wants ---------------------------------------------------------------------

  const calm = () => (heard.silence ?? 0) > 0.5;

  function pickTarget() {
    let best = null;
    let least = Infinity;
    const ahead = Math.atan2(runner.dir.y, runner.dir.x);
    for (const foe of foes.list) {
      if (!foe.alive || foe.shut || !foe.sighted || foe.far > TARGETS) continue;
      const toward = Math.atan2(foe.y - runner.y, foe.x - runner.x);
      if (Math.abs(wrapped(toward - ahead)) > TURNS_TO) continue;
      if (foe.far > BESIDE && Math.abs(wrapped(toward - runner.angle)) > GLANCES_TO) continue;
      const cost = foe.far * 1.3 + Math.abs(wrapped(toward - runner.angle)) * 200 - (foe === target ? 130 : 0) + (foe.state === 'coming' ? 150 : 0);
      if (cost < least) { least = cost; best = foe; }
    }
    // A barrel with somebody beside it comes before anyone else, and any barrel before nobody.
    if (gun.name === 'shotgun' && (!best || best.far > BESIDE)) return barrelAhead(best !== null) ?? best;
    return best;
  }

  const want = { speed: 0, hold: Infinity, side: 0, look: null, idle: true, busy: false };

  function decide() {
    const still = calm();
    if (target && (still || !target.alive || (!target.sighted && target.unseen > 0.35))) {
      // Looks on for a moment at where it was, before looking for the next.
      last = { x: target.x, y: target.y, easy: true };
      noticing = still ? 0 : NOTICES * (0.6 + random());
      target = null;
      soon = null;
    }
    if (noticing > 0) noticing -= TIC;
    else if (!still && (!target || tics % 7 === 0)) {
      const next = pickTarget();
      if (!next) last = null;
      if (next && !target && next !== soon && fight <= 0) {
        soon = next;
        noticing = NOTICES * (0.6 + random());
      } else {
        target = next ?? target;
        soon = null;
      }
    }
    fight = target && !target.live && target.far < 420 ? fight + TIC : Math.max(0, fight - TIC * 2);

    const energy = heard.energy ?? 0.5;
    let speed = still ? 0 : RUN * (0.82 + 0.38 * energy) * (1 - 0.3 * (heard.nearing ?? 0));
    let look = null;
    let side = 0;
    if (target) {
      const press = Math.min(1, fight / PATIENCE);
      let share = target.live ? 0.85 : 0.42 + 0.55 * smooth(150, 430, target.far);
      share = Math.max(share, 0.42 + 0.4 * press);
      if (target.far < 135 && press < 0.5 && !target.live) share = -0.2;
      speed *= share;
      look = { of: target, x: target.x, y: target.y };
      sidlingFor -= TIC;
      if (sidlingFor <= 0) {
        sidlingFor = 0.55 + random() * 0.8;
        sidling = (sidling > 0 ? -1 : 1) * (18 + random() * 30);
      }
      side = sidling;
    } else if (last && (noticing > 0 || soon)) {
      look = last;
      side = sidling;
    } else {
      sidlingFor = 0;
      const good = still ? null : nextGood();
      if (good) side = good.side;
      look = glancing(still);
    }
    // Nobody is run into.
    for (const foe of foes.list) {
      if (!foe.alive || !foe.sighted || foe.state === 'coming' || Math.abs(foe.z - runner.sector.floor) > 40 || !(foe.far < 90)) continue;
      const far = Math.hypot(foe.x - runner.x, foe.y - runner.y);
      const on = ((foe.x - runner.x) * runner.dir.x + (foe.y - runner.y) * runner.dir.y) / Math.max(1, far);
      if (far < 66 && on > 0.35) speed = Math.min(speed, far < 50 ? -60 : 0);
    }
    want.hold = holdAt();
    // A step slower as a door goes up.
    if (want.hold - runner.s < 90) speed *= 0.8;
    want.speed = speed;
    want.look = look;
    want.idle = still;
    want.side = side && runner.roomFor(side) ? side : side && runner.roomFor(side * 0.5) ? side * 0.5 : 0;
    want.busy = gun.busy;
  }

  // Something worth going out of the way for, a little ahead.
  function nextGood() {
    let best = null;
    for (const known of [rooms[here], rooms[here + 1]]) {
      for (const each of known?.goods ?? []) {
        const on = each.s - runner.s;
        if (each.gone || on < 4 || on > 200 || each.away > 90 || !useful(each)) continue;
        if (!best || each.s < best.s) best = each;
      }
    }
    return best;
  }

  // A look aside now and then, into an alcove or at something lying about.
  function glancing(still) {
    if (glance) {
      glance.left -= TIC;
      if (glance.left > 0 && !still) return glance.at;
      glance = null;
      glanceIn = 3.5 + random() * 4;
    }
    if (still) return null;
    glanceIn -= TIC;
    if (glanceIn > 0) return null;
    glanceIn = 0.4;
    const ahead = Math.atan2(runner.dir.y, runner.dir.x);
    const found = [];
    for (const known of [rooms[here], rooms[here + 1]]) {
      for (const list of [known?.spots, known?.goods, known?.props]) {
        for (const at of list ?? []) {
          const far = Math.hypot(at.x - runner.x, at.y - runner.y);
          const off = Math.abs(wrapped(Math.atan2(at.y - runner.y, at.x - runner.x) - ahead));
          if (far > 110 && far < 420 && off > 0.25 && off < 0.6) found.push(at);
        }
      }
    }
    if (!found.length) return null;
    const at = oneOf(found);
    if (!sees(runner, runner.z, { x: at.x, y: at.y, z: at.sector.floor }, 30)) return null;
    glance = { left: 0.6 + random() * 0.4, at: { x: at.x, y: at.y, easy: true } };
    return glance.at;
  }

  // ---- the music's say -------------------------------------------------------------------------

  function direct(dt, struck) {
    arrivedAgo += dt;
    if (calm()) { dropWas = heard.drop ?? 0; return; }
    const drop = heard.drop ?? 0;
    if (drop > 0.9 && drop > dropWas + 0.3) {
      spree = 1e-6;
      crowd = CROWD;
      gun.change('chaingun');
      if (!game.arms.includes(BIG_GUN)) {
        game.arms.push(BIG_GUN);
        game.message = 'chaingun';
        said = SAYS_FOR;
        gold = 1;
        face = { look: 'grin', left: 0.9 };
      }
      gun.bullets = Math.max(gun.bullets, 120);
      arrive(crowd, { crowded: true });
      crowd = 0;
    }
    dropWas = drop;
    if (spree > 0) {
      spree += dt;
      const sighted = foes.list.reduce((sum, foe) => sum + (foe.alive && (foe.sighted || foe.state === 'coming') ? 1 : 0), 0);
      if ((struck || pace.since > 1) && arrivedAgo > CROWD_APART && spree < SPREE[1] - CROWD_ENDS && sighted < CROWD_KEPT) arrive(CROWD_KEPT - sighted, { crowded: true });
      const over = spree > SPREE[1] || (spree > SPREE[1] - CROWD_ENDS && !target);
      if (over) {
        spree = 0;
        crowd = 0;
        // The crowd was over and above what was owed.
        owed = Math.max(owed, 0);
        gun.change('shotgun');
      }
      return;
    }
    owed = clamp(owed + dt / every(), -2, 3);
    const empty = (BARE[0] + (BARE[1] - BARE[0]) * smooth(0.35, 0.75, heard.energy ?? 0.5)) * (1 + 2 * HELD_BACK * (heard.nearing ?? 0));
    if ((struck || pace.since > 1.2) && arrivedAgo > ARRIVALS_APART && (owed > 2.4 || bare > empty)) {
      // Tried again on the next beat if there was no room; owed falls as they are seen.
      const came = arrive(Math.max(1, Math.min(TOGETHER, Math.round(owed))));
      if (came) owed -= 0.4;
    }
  }

  // ---- time ------------------------------------------------------------------------------------

  // Keeps count of how long nobody alive has been in the picture, what barrels can be seen, and
  // which biome this is.
  function watch() {
    bare = foes.list.some((foe) => foe.alive && (foe.inView || (foe.state === 'coming' && foe.far === undefined)) && !(foe.far > 1000)) ? 0 : bare + TIC;
    if (tics % 4 === 0) {
      for (let i = here; i < Math.min(rooms.length, here + 3); i++) {
        for (const prop of rooms[i].props) {
          if (!prop.live) continue;
          prop.far = Math.hypot(prop.x - runner.x, prop.y - runner.y);
          prop.sighted = prop.far < BARREL_RANGE[1] && sees(runner, runner.z, prop, prop.tall * 0.7);
          prop.unseen = prop.sighted ? 0 : prop.unseen + 4 * TIC;
        }
      }
    }
    const now = rooms[here].room.biome;
    if (biome !== null && now !== biome) {
      const next = game.keys.indexOf(false);
      if (next >= 0) game.keys[next] = true;
    }
    biome = now;
  }

  function tic() {
    tics += 1;
    keepRooms();
    foes.tic(runner, calm(), fight > DRAGS);
    flyBalls();
    keepOnly(flares, (each) => {
      each.tic += 1;
      each.fromZ = each.z;
      each.z += each.rises * TIC;
      if (each.tic >= each.takes) {
        each.tic = 0;
        each.frame += 1;
      }
      return each.frame < each.many;
    });
    watch();
    gather();
    decide();
    // Whoever is left far behind and out of sight is let go of.
    if (tics % 35 === 0) foes.forget((foe) => foe.alive && foe.met && foe.unseen > 5 && walk.nearest(foe.x, foe.y, runner.s - 1500, runner.s + 300).s < runner.s - 120);
  }

  function moods(dt) {
    red *= Math.exp(-dt / (HIT_FADES * 0.42));
    if (red < 0.02) red = 0;
    gold = Math.max(0, gold - dt / GOT_FADES);
    boom = Math.max(0, boom - dt / 0.22);
    if (!calm()) hitIn -= dt;
    said -= dt;
    if (said <= 0) game.message = null;
    face.left -= dt;
    if (face.left <= 0) {
      const looks = face.look === 'ahead' ? ['left', 'right', 'ahead'] : ['ahead', 'ahead', 'left', 'right'];
      face = { look: oneOf(looks), left: 0.5 + random() * 0.5 };
    }
    if (spree > 1 && gun.busy && face.look !== 'ouch') face = { look: 'rage', left: 0.3 };
    game.face = `face-${clamp(Math.floor((100 - game.health) / 20), 0, 4)}-${face.look}`;
  }

  // Moves everything on by `dt` seconds (0 to 0.25) to what is `heard` (src/looks/signals.js).
  function step(dt, now) {
    heard = now;
    const long = clamp(dt || 0, 0, LONGEST);
    seconds += long;
    pace.hear(long, now);
    let { struck } = pace;
    if (struck) foes.beat();
    direct(long, struck);
    // A long step is taken in short ones, so that nothing is walked or shot through.
    const times = Math.max(1, Math.ceil(long / 0.02));
    for (let i = 0; i < times; i++) {
      const bit = long / times;
      part += bit / TIC;
      while (part >= 1) {
        part -= 1;
        tic();
      }
      if (want.look?.of) { want.look.x = want.look.of.x; want.look.y = want.look.of.y; }
      runner.move(bit, want, pace);
      openDoors(bit, struck);
      gun.step(bit, runner.gunX, runner.gunY);
      pull(bit, struck);
      struck = false;
    }
    moods(long);
    show();
  }

  // ---- what is given -----------------------------------------------------------------------------

  function show() {
    const { eye } = game;
    [eye.x, eye.y, eye.z, eye.angle, eye.sector] = [runner.x, runner.y, runner.z, runner.angle, runner.sector];
    things.length = 0;
    for (const { props, goods } of rooms) {
      for (const prop of props) {
        if (prop.gone) continue;
        const { stirs } = prop;
        prop.sprite = art[stirs ? `${prop.kind}-${Math.floor((tics + prop.offset) / stirs[1]) % stirs[0]}` : prop.kind];
        if (prop.hung && prop.sprite) prop.z = prop.sector.ceil - prop.sprite.oy;
        things.push(prop);
      }
      for (const each of goods) {
        if (each.gone) continue;
        each.sprite = art[each.kind];
        things.push(each);
      }
    }
    foes.show(eye, part, things);
    for (const each of flares) {
      each.sprite = art[`${each.kind}-${each.frame}`];
      things.push(each);
    }
    for (const ball of balls) {
      ball.sprite = art[`ball-${(ball.tic >> 2) & 1}`];
      things.push({ ...ball, x: ball.fromX + (ball.x - ball.fromX) * part, y: ball.fromY + (ball.y - ball.fromY) * part, z: ball.fromZ + (ball.z - ball.fromZ) * part });
    }
    game.light = Math.max(gun.light, boom * 0.3);
    game.shells = gun.shells;
    game.bullets = gun.bullets;
    game.ammo = gun.name === 'shotgun' ? gun.shells : gun.bullets;
    const hit = red * HIT_FLASH;
    const got = gold * GOT_FLASH;
    game.flash.colour = hit >= got ? RED : GOLD;
    game.flash.share = Math.max(hit, got);
  }

  // Drops what `keep` says no to from `list`, in place.
  function keepOnly(list, keep) {
    let kept = 0;
    // Whatever is added while this goes on is kept.
    for (let i = 0; i < list.length; i++) if (keep(list[i])) list[kept++] = list[i];
    list.length = kept;
  }

  const game = {
    step,
    eye: { x: 0, y: 0, z: 0, angle: 0, sector: null },
    things, gun,
    light: 0,
    flash: { colour: RED, share: 0 },
    health: 100, armour: 25, ammo: gun.shells, shells: gun.shells, bullets: gun.bullets,
    // The face's picture, by name, and the guns there are, by number: the big one comes with the
    // first drop.
    face: 'face-0-ahead', arms: [2, 3],
    // What was just picked up, for two seconds, or null: a key of the bar's WORDS (idkfa-bar.js).
    message: null,
    keys: [false, false, false],
    tally,
    get walked() { return runner.s; },
    get room() { return rooms[here].room; },
    get foes() { return foes.list; },
    get spree() { return spree > 0; },
    get fighting() { return target !== null; },
    // How much further the runner may go before a door still shut, in units.
    get held() { return want.hold - runner.s; },
    get bobbing() { return runner.bobbing; },
  };
  for (const room of level.rooms) learn(room);
  if (!rooms.length) {
    level.grow();
    for (const room of level.rooms) learn(room);
  }
  const runner = createRunner({ walk, sector: rooms[0].room.sectors[0], random, find: anywhere });
  runner.sector = sectorOn(runner.s, runner) ?? runner.sector;
  keepRooms();
  decide();
  show();
  return game;
}
