// How the wax moves: a small heat model on the processor, one step a frame. Each blob is a head
// and a tail joined by a neck. A head warms only near the foot of the glass and cools only near
// its top, and rises or sinks by how far it is from the heat at which it floats. It keeps to a
// pool until it is hot (or cold) enough, and as it goes it leaves its tail behind in the pool,
// so that a long neck is drawn out, thins, and lets go. Most trips stop short of the other pool:
// the blob has come to the height it floats at, hangs about there for a while and makes for
// another, slowing and going round as it passes the rest, so that some are always in the middle.
import { Vector4 } from 'three/webgpu';
import { createHorns } from './lavalamp-horns.js';
import { DROP, GLASS, glassAt } from './lavalamp-sizes.js';
import { TUNE } from './lavalamp-tune.js';

// The blobs' radii in world units: few, so that there is clear liquid between them.
const RADII = [0.205, 0.185, 0.165, 0.135, 0.09];
export const BLOBS = RADII.length;
export const FOOT = GLASS[0][0];
export const TOP = GLASS.at(-1)[0];
// Where the pools' faces are at rest, and where a head lies when it is part of one.
const POOL = FOOT + 0.16;
const CROWN = TOP - 0.03;
const REST = FOOT + 0.2;
const HUNG = TOP - 0.31;
// Heat runs 0 to 1. Shares a second taken up at the foot and given off at the top, how far
// from each that reaches, the heat at which wax floats, and how sharply it turns.
const WARMS = 0.5;
const COOLS = 0.52;
const REACH = 0.2;
const FLOATS = 0.5;
const TURN = 0.13;
const LEAVES_HOT = 0.8;
const LEAVES_COLD = 0.2;
// The radius a blob has that goes at just the speed tuned, and the seconds it takes to get to it.
const USUAL = 0.22;
const ANSWERS = 0.9;
// The heights a blob may stop at, clear of the pools' own faces; how much nearer than this one is
// to the height it makes for before it slows; the least a move from one to another is, all in world
// units; and how much longer or shorter than the time tuned it hangs there, as a share of it.
const HOVERS = [FOOT + 0.62, TOP - 0.68];
const SETTLES = 0.3;
const MOVES = 0.3;
const VARIES = 0.5;
// How many heights a blob looks at before it picks one.
const TRIES = 4;
// Two blobs drag on each other from this many times the distance at which they touch, and at the
// full drag each loses its speed past the other at this share a second.
const DRAGS_FROM = 1.7;
const DRAGS = 6;
// How hard they are pushed apart sideways as they pass, in units a second for each second.
const PARTS = 0.55;
// The most a ball narrows toward its tail, by the square of the units between the two: it has to
// go to nothing faster than they close up, or one whose tail has all but caught up has a crease
// round it.
const NARROWS = 0.6;
// A neck lets go at this length, and a loose tail catches up in this many seconds.
const NECK = 0.95;
const CATCHES = 0.75;
// Seconds to a step, and the most one frame moves it on by.
const STEP = 1 / 60;
const MOST = 0.5;
// As a drop comes near every blob makes for a place of its own under the cap: how far apart
// those are in height, and the units a second it may go there at.
const PACKED = 0.2;
const HURRIES = 0.75;
// Among others a blob swells less on a beat and is drawn a little smaller, so that each stays a
// shape of its own: they count as beside it within this many world units, and with this many of
// them there it is as shut in as can be.
const BESIDE = 0.45;
const CROWDED = 1.1;
// After a drop the bottom pool is back this many seconds after the lamp begins to fill. The first
// blob shoots up out of it this long after that beginning, the others this long after one another,
// and each climbs for this long, fast at first.
const POOLS = 0.6;
const FIRST = 0.2;
const APART = 0.2;
const CLIMBS = 0.75;
// Where each comes up, in the order they do, `[x, z]` in world units: well apart, so that they
// stand as columns. With it how high it climbs, in units, and the heat it has as it does, which
// says whether it goes on up from there or sinks: all different, as in a lamp that has long been on.
const COLUMNS = [
  { x: -0.27, z: 0.05, climbs: 1.95, heat: 0.8 },
  { x: 0.27, z: -0.03, climbs: 1.35, heat: 0.4 },
  { x: 0, z: 0.22, climbs: 0.75, heat: 0.75 },
  { x: -0.2, z: -0.18, climbs: 1.7, heat: 0.6 },
  { x: 0.2, z: 0.2, climbs: 0.4, heat: 0.9 },
];

function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x9e3779b9) >>> 0;
    let t = s ^ (s >>> 16);
    t = Math.imul(t, 0x21f0aaad);
    t ^= t >>> 15;
    t = Math.imul(t, 0x735a2d97);
    return ((t ^ (t >>> 15)) >>> 0) / 4294967296;
  };
}
const clamp = (x, a, b) => Math.min(Math.max(x, a), b);
const ease = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// The wax, set going from `seed` and already well mixed.
export function createWax(seed) {
  const random = seeded(seed);
  // What the shader is given: a head and a tail to a blob, `xyz` and a radius.
  const heads = RADII.map(() => new Vector4());
  const tails = RADII.map(() => new Vector4());
  // How far its horns reach past its radius, and how many of them are out.
  const reaches = RADII.map(() => new Vector4());
  const pools = { foot: POOL, crown: CROWN };
  const horns = createHorns(BLOBS, seeded(seed + 77));
  let clock = 0;
  const blobs = RADII.map((r, i) => {
    const y = FOOT + 0.2 + random() * (TOP - FOOT - 0.4);
    const a = random() * 6.283;
    return { r, i, x: Math.cos(a) * 0.15, y, z: Math.sin(a) * 0.15, vx: 0, vy: 0, vz: 0, tx: 0, ty: y, tz: 0, heat: random(), held: 0, turn: random() * 6.283, size: 1, thin: 1, aim: null, waits: 0, home: true };
  });

  // Sends a blob on: to a pool, by its heat, or to a height of its own in the glass, by way of one
  // far enough off to be worth the going.
  function sendOn(b) {
    b.waits = TUNE.hangs * (1 + (random() * 2 - 1) * VARIES);
    if (random() < TUNE.absorbs) {
      b.aim = null;
      // One already in the glass is given the heat to go; one leaving a pool has it.
      if (!b.home) b.heat = random() < 0.5 ? 0.05 : 0.95;
      return;
    }
    const [low, high] = HOVERS;
    const below = Math.max(b.y - MOVES - low, 0);
    const above = Math.max(high - b.y - MOVES, 0);
    // Of a few such heights it takes the one with the most room about it.
    let roomiest = -1;
    for (let tries = 0; tries < TRIES; tries++) {
      const pick = random() * (below + above);
      const y = below + above === 0 ? (low + high) / 2 : pick < below ? low + pick : high - (pick - below);
      const room = Math.min(...blobs.map((o) => (o === b ? Infinity : Math.abs((o.aim ?? o.y) - y))));
      if (room > roomiest) { roomiest = room; b.aim = y; }
    }
  }

  function step(dt, near) {
    clock += dt;
    for (const b of blobs) {
      const quick = (USUAL / b.r) ** 0.45;
      const low = Math.exp(-Math.max(b.y - REST, 0) / REACH);
      const high = Math.exp(-Math.max(HUNG - b.y, 0) / REACH);
      b.heat += (low * WARMS * (1.08 - b.heat) - high * COOLS * (1 - near) * (b.heat + 0.08)) * quick * dt;
      // Pressure building: everything is driven up and held there.
      b.heat = clamp(b.heat + near * 0.55 * dt, 0, 1);
      let lift = Math.tanh((b.heat - FLOATS) / TURN);
      if (b.y < REST + 0.06 && b.heat < LEAVES_HOT && near < 0.3) lift = Math.min(lift, 0);
      if (b.y > HUNG - 0.06 && b.heat > LEAVES_COLD) lift = Math.max(lift, 0);
      // Leaving a pool, or done with hanging where it is, it is sent on.
      const pooled = b.y < REST + 0.06 || b.y > HUNG - 0.06;
      if (pooled && Math.abs(lift) < 0.2) { b.home = true; b.aim = null; }
      else if (b.home) { sendOn(b); b.home = false; }
      if (b.aim !== null) {
        const off = b.aim - b.y;
        lift = clamp(off / SETTLES, -1, 1);
        if (Math.abs(off) < SETTLES / 2) {
          // There, it has the heat of the liquid about it and only bobs.
          b.heat += (FLOATS - b.heat) * Math.min(dt * 2, 1);
          lift += Math.sin(clock * 0.9 + b.turn * 3) * 0.12;
          b.waits -= dt;
          if (b.waits < 0) sendOn(b);
        }
      }
      // A neck pulls back, more so the thinner the blob it holds.
      const drag = b.held ? 0.75 : 1;
      const want = lift * TUNE.speed * quick * drag * (1 + near * 0.9);
      b.vy += (want - b.vy) * (1 - Math.exp(-dt / ANSWERS));
      if (near > 0.05) {
        // Pressed up under the cap, each to its own place there.
        const pull = 1 - Math.exp(-dt * near * 5);
        const a = b.i * 2.4 + 0.6;
        const y = HUNG + 0.08 - b.i * PACKED;
        const aside = b.i ? 0.13 : 0.03;
        b.vy += (clamp((y - b.y) * 2.2, -HURRIES, HURRIES) - b.vy) * pull;
        b.vx += (clamp((Math.cos(a) * aside - b.x) * 2, -0.3, 0.3) - b.vx) * pull;
        b.vz += (clamp((Math.sin(a) * aside - b.z) * 2, -0.3, 0.3) - b.vz) * pull;
      }
      // Slow wandering about the glass, and away from its walls.
      const wx = Math.sin(clock * 0.21 + b.turn) * 0.05;
      const wz = Math.cos(clock * 0.17 + b.turn * 1.7) * 0.05;
      b.vx += (wx - b.vx) * dt;
      b.vz += (wz - b.vz) * dt;
      const room = Math.max(glassAt(b.y) - b.r - 0.07, 0.015);
      const out = Math.hypot(b.x, b.z);
      if (out > room) {
        const back = (out - room) * 3;
        b.vx -= (b.x / out) * back * dt * 4;
        b.vz -= (b.z / out) * back * dt * 4;
        b.x *= 1 - 2 * dt;
        b.z *= 1 - 2 * dt;
      }
    }
    // Heads keep apart sideways, and a small one goes round a large one.
    for (let i = 0; i < blobs.length; i++) for (let j = i + 1; j < blobs.length; j++) {
      const a = blobs[i];
      const b = blobs[j];
      const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
      const far = Math.hypot(dx, dy, dz) || 1e-4;
      const touch = (a.r + b.r) * 0.95;
      // Close by, each drags on the other: what they lose is their speed past one another.
      if (far < touch * DRAGS_FROM && near < 0.05) {
        const close = 1 - ease(touch * 0.8, touch * DRAGS_FROM, far);
        const lost = ((a.vy - b.vy) / 2) * (1 - Math.exp(-dt * DRAGS * TUNE.friction * close));
        a.vy -= lost;
        b.vy += lost;
      }
      const from = touch * (1 + TUNE.aloof * 0.5);
      if (far > from) continue;
      const push = ((from - far) / from) * PARTS * (1 + TUNE.aloof * 2) * dt;
      const flat = Math.hypot(dx, dz) || 1e-4;
      const share = (b.r ** 3) / (a.r ** 3 + b.r ** 3);
      a.vx -= (dx / flat) * push * share; a.vz -= (dz / flat) * push * share;
      b.vx += (dx / flat) * push * (1 - share); b.vz += (dz / flat) * push * (1 - share);
    }
    for (const b of blobs) {
      b.x += b.vx * dt;
      b.y = clamp(b.y + b.vy * dt, REST, HUNG);
      b.z += b.vz * dt;
      // In a pool the tail lies with the head; on leaving, it stays.
      const inFoot = b.y < REST + 0.1;
      const inCrown = b.y > HUNG - 0.1;
      if (inFoot || inCrown) {
        b.held = inFoot ? -1 : 1;
        b.tx = b.x; b.tz = b.z;
        b.ty = inFoot ? REST : HUNG;
        b.thin = 1;
      } else if (b.held) {
        const long = Math.abs(b.y - b.ty);
        b.thin = clamp(1 - long / NECK, 0, 1);
        b.tx += (b.x - b.tx) * dt * 0.25;
        b.tz += (b.z - b.tz) * dt * 0.25;
        if (long > NECK || (b.held < 0 ? b.vy < 0 : b.vy > 0)) b.held = 0;
      } else {
        // Loose, the tail trails the head a little: a moving blob is an egg, not a ball.
        const f = 1 - Math.exp(-dt / CATCHES);
        b.tx += (b.x - b.tx) * f; b.ty += (b.y - b.ty) * f; b.tz += (b.z - b.tz) * f;
        b.thin = Math.max(b.thin - dt * 0.6, 0);
      }
    }
  }

  // How much of the wax is there: 1, but for the seconds after a drop. `since` is the seconds
  // since the last one.
  let gone = false;
  function refill(since) {
    const [from, to] = DROP.fill;
    if (since < DROP.white) { gone = false; return; }
    if (since > to + 1) {
      // All of it is back, even where the lamp was out of sight while it filled.
      gone = false;
      for (const b of blobs) b.size = 1;
      return;
    }
    if (since < from) { gone = true; for (const b of blobs) b.size = 0; return; }
    if (gone) {
      // The first of it to come up goes as columns, one after another out of the middle.
      gone = false;
      blobs.forEach((b, i) => {
        const rank = [1, 3, 0, 2, 4][i];
        const { x, z, climbs, heat } = COLUMNS[rank];
        Object.assign(b, { x, z, y: FOOT, vx: 0, vy: 0, vz: 0, heat, climbs, held: -1, thin: 1, size: 0, home: false, waits: TUNE.hangs * (0.5 + rank * 0.25) });
        // Each stays about where its climb leaves it, for a while.
        b.aim = clamp(FOOT + climbs, ...HOVERS);
        b.tx = b.x; b.ty = b.y; b.tz = b.z;
        b.due = from + FIRST + rank * APART;
      });
    }
    for (const b of blobs) {
      const left = 1 - (since - b.due) / CLIMBS;
      if (left > 0 && left < 1) b.vy = Math.max((b.climbs / CLIMBS) * 2 * left, b.vy * 0.5);
      b.size = ease(b.due - 0.1, b.due + 0.35, since);
    }
  }

  // Moves the wax on by `dt` seconds, drifting `pace` times as fast as it was made to. `since` is
  // the seconds since the last drop, `near` how close the next seems, 0 to 1, and `music` what
  // the horns follow (see lavalamp-horns.js).
  function update(dt, { pace, since, near, music }) {
    refill(since);
    // Filling again after a drop is timed, so it goes at one pace, and crowding up before one is
    // never slowed.
    const quick = since < DROP.fill[1] ? 1 : Math.max(pace, near);
    for (let left = Math.min(dt * quick, MOST); left > 1e-6; left -= STEP) step(Math.min(left, STEP), near);
    const [from, to] = DROP.fill;
    const empty = since >= DROP.white && since < from;
    const full = since < DROP.white || since > from + POOLS ? 1 : empty ? 0 : ease(from, from + POOLS, since);
    const shake = near * near * 0.012;
    let foot = 0;
    let crown = 0;
    let all = 0;
    blobs.forEach((b) => {
      const v = b.r ** 3;
      all += v;
      foot += v * (1 - ease(FOOT + 0.2, FOOT + 0.65, b.y));
      crown += v * ease(TOP - 0.8, TOP - 0.4, b.y);
    });
    // The pools hold what the blobs do not: they swell as heads come home. After a drop there
    // is none at the top until some has climbed there.
    pools.foot = full ? FOOT - 0.12 + (POOL - FOOT + 0.12 + 0.12 * (foot / all) - near * 0.12) * full : FOOT - 1;
    const home = since > DROP.white ? ease(from + FIRST + CLIMBS * 0.8, to, since) : 1;
    pools.crown = CROWN + 0.7 * (1 - home) - 0.1 * (crown / all) - near * 0.22 + Math.sin(clock * 67) * shake;
    const slim = (b) => 1 - 0.16 * clamp(Math.hypot(b.x - b.tx, b.y - b.ty, b.z - b.tz) / NECK, 0, 1);
    // How shut in each is by the others, 0 to 1.
    const crowd = blobs.map((b) => {
      let near = 0;
      for (const o of blobs) if (o !== b) near += o.size * (1 - ease(0, BESIDE, Math.hypot(b.x - o.x, b.y - o.y, b.z - o.z) - b.r - o.r));
      return Math.min(near / CROWDED, 1);
    });
    const bare = (i) => (empty ? 0 : blobs[i].r * slim(blobs[i]) * blobs[i].size);
    const size = (i) => bare(i) * (1 - TUNE.shrinks * crowd[i]) * (1 + horns.swell * (1 - crowd[i]));
    // What its horns are measured by, so that they lose nothing by what it gives up to the crowd.
    const alone = (i) => bare(i) * (1 + horns.swell);
    horns.update(dt, { ...music, near }, blobs, { size, alone, crowd }, pools, [full > 0.5, home > 0.5, !empty]);
    blobs.forEach((b, i) => {
      const jx = Math.sin(clock * 83 + i * 2.1) * shake;
      const jy = Math.sin(clock * 71 + i * 4.7) * shake;
      // A blob drawn out is thinner; what it gives up is in its neck.
      const r = size(i);
      const neck = b.held ? 0.26 + 0.42 * b.thin : 0.55;
      heads[i].set(b.x + jx, b.y + jy, b.z, r > 0.004 ? r : -1);
      const long = Math.hypot(b.x - b.tx, b.y - b.ty, b.z - b.tz);
      tails[i].set(b.tx + jx, b.ty + jy, b.tz, Math.max(r * neck, r - long * long * NARROWS));
      reaches[i].set(horns.reaches[i], horns.counts.blobs[i], 0, 0);
    });
  }

  for (let t = 0; t < 45; t += 1 / 30) step(1 / 30, 0);
  return { heads, tails, reaches, pools, horns, update };
}
