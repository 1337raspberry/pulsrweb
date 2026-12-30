// The one whose eyes the corridor game is seen through: how they run along the walk, look about,
// bob up and down and keep out of the walls. What they want (how fast, where to look, which side
// to keep to) is decided in idkfa-game.js; how a person gets from one to the other is here.
import { follow } from './idkfa-build.js';
import { roomRound, STEP } from './idkfa-sight.js';

const TURN = Math.PI * 2;
// How far into the first room they start, past its own door, in units.
const START = 64;
// How high the eye is over the floor, and how near it may come to a ceiling or a wall, in units.
export const EYE = 41;
const UNDER = 3;
const CLEAR_OF = 13;
// How much of the way before and behind is evened out into the runner's own line, in units.
const ROUNDS = 26;
// A full run, in units a second, against which the bob is measured.
export const RUN = 265;
// Seconds to get up to a speed, and to slow to one.
const GETS_UP = 0.32;
const SLOWS = 0.2;
// Stepping to the side: the fastest, in units a second, and how much room it needs, in units.
const SIDESTEP = 135;
const SIDE_ROOM = 19;
// The most the view turns in a second, in radians: on the way along, and to a target. More than
// this is hard to watch on a large screen.
const EASY_TURN = 2.3;
const FLICK_TURN = 3.7;
// How far ahead is looked at, in units and in seconds of running, and over how much of the way
// that is evened out, in units: far enough that a corner is looked into well before it comes.
const LOOKS_AHEAD = 150;
const LOOKS_BY = 0.42;
const LOOKS_OVER = 105;
// How the hand follows what it looks at: how quick (in radians a second, as a spring) and how
// evenly (1 comes to rest without passing it, less goes past and back).
const EASY = { quick: 6.5, even: 1, most: EASY_TURN };
const FLICK = { quick: 12.5, even: 0.7, most: FLICK_TURN };
const IDLE = { quick: 2.4, even: 1, most: 0.6 };
// How soon the most it may turn by changes from one of these to another, in seconds.
const EASES = 0.12;
// Standing still they breathe: how far the eye goes up and down, in units, and how long one breath
// takes, in seconds.
const BREATH = 0.5;
const BREATHES = 3;
// The eye's rise and fall, in units either way, and the gun's swing, in pixels.
const BOB = 7.5;
const SWAY = 16;
// A stride lasts between these many seconds, whatever the beat; with no beat to go by, one
// covers STRIDE units.
const QUICKEST_STRIDE = 0.28;
const LONGEST_STRIDE = 0.55;
const STRIDE = 98;
// How hard the feet are drawn to the beat: the share of a stride made up in a second for each
// stride they are off, and the most their pace changes by for it.
const DRAWN = 2.6;
const MOST_DRAWN = 0.4;
// Going up a step takes this long (a time constant, in seconds); going down is a fall.
const CLIMBS = 0.075;
const FALLING = 950;
// How far a landing dips the view for each unit a second of the fall, and the spring it comes
// back on.
const DIPS = 0.55;
const DIP_SPRING = 15;
// The longest a single step of all this is, in seconds.
const FINEST = 1 / 100;

const share = (dt, tau) => 1 - Math.exp(-dt / tau);
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const wrapped = (a) => a - TURN * Math.round(a / TURN);

// `walk` is the way through the level (idkfa-walk.js), `sector` where it starts, and `find(x, y)`
// gives the sector a place is in, for when following on from the last one has not.
export function createRunner({ walk, sector, random, find }) {
  const first = walk.at(START, ROUNDS);
  const heading = walk.along(START, ROUNDS);
  const phase = random() * 100;
  let floor = 0;
  let falling = 0;
  let dip = 0;
  let dipping = 0;
  let turning = 0;
  let most = EASY_TURN;
  let resting = 0;
  let sideways = 0;
  let foot = 0;
  let swings = 0;
  let time = 0;

  const runner = {
    s: START, side: 0, speed: 0, x: first.x, y: first.y, z: 0, sector: follow(sector, first.x, first.y) ?? sector,
    angle: Math.atan2(heading.y, heading.x),
    // Which way the walk runs here, and how much of a full bob there is, 0 to 1.
    dir: heading, bobbing: 0, turning: 0,
    // Where the gun is held, in pixels from its place.
    gunX: 0, gunY: 0,
    move, jolt,
  };
  floor = runner.sector.floor;
  runner.z = floor + EYE;

  // How many beats go to a stride, or 0 with no beat to go by.
  function beatsToStride(period) {
    if (!period) return 0;
    let beats = 1;
    while (period * beats > LONGEST_STRIDE) beats /= 2;
    while (period * beats < QUICKEST_STRIDE) beats *= 2;
    return beats;
  }

  // What is wanted of the runner:
  //   speed   units a second along the walk, below 0 to back away
  //   hold    how far along the walk they may go and no further (a door still shut)
  //   side    how far to the left of the walk they would like to be, in units
  //   look    { x, y } to look at, or null for the way ahead
  //   idle    whether they are only standing about
  //   busy    whether the gun is being fired or worked
  function move(dt, want, pace) {
    const times = Math.max(1, Math.ceil(dt / FINEST - 1e-6));
    for (let i = 0; i < times; i++) part(dt / times, want, pace);
  }

  function part(dt, want, pace) {
    time += dt;
    runner.speed += (want.speed - runner.speed) * share(dt, Math.abs(want.speed) > Math.abs(runner.speed) ? GETS_UP : SLOWS);
    if (Math.abs(runner.speed) < 0.5 && want.speed === 0) runner.speed = 0;
    const next = runner.s + runner.speed * dt;
    runner.s = Math.max(walk.start() + START, Math.min(next, Math.max(want.hold, runner.s)));
    if (next > want.hold && runner.speed > 0) runner.speed *= 1 - share(dt, 0.05);
    step(dt, want);
    look(dt, want);
    bob(dt, want, pace);
    height(dt);
  }

  function step(dt, want) {
    const before = Math.hypot(runner.speed, sideways) > 1;
    const pull = clamp((want.side - runner.side) * 4.5, -SIDESTEP, SIDESTEP);
    sideways += (pull - sideways) * share(dt, 0.09);
    if (!before && Math.abs(want.side - runner.side) < 1) sideways = 0;
    runner.side += sideways * dt;
    const dir = walk.along(runner.s, ROUNDS);
    const middle = walk.at(runner.s, ROUNDS);
    let { side } = runner;
    let x = 0;
    let y = 0;
    let found = null;
    // Drawn back in towards the walk, which is clear all along, until there is room.
    for (let i = 0; i < 12; i++) {
      x = middle.x - dir.y * side;
      y = middle.y + dir.x * side;
      found = follow(runner.sector, x, y, 6);
      if (found && (Math.abs(side) < 0.5 || roomRound(found, x, y, CLEAR_OF + 1, STEP) > CLEAR_OF)) break;
      side = Math.abs(side) < 1 ? 0 : side * 0.75;
    }
    if (side !== runner.side) {
      runner.side = side;
      sideways = 0;
    }
    if (!found) {
      // Right on the line between two sectors.
      [x, y] = [x + 0.02, y + 0.013];
      found = follow(runner.sector, x, y, 6) ?? find(x, y) ?? runner.sector;
    }
    runner.dir = dir;
    [runner.x, runner.y, runner.sector] = [x, y, found];
  }

  function look(dt, want) {
    const at = want.look ?? walk.at(runner.s + LOOKS_AHEAD + Math.max(0, runner.speed) * LOOKS_BY, LOOKS_OVER);
    let aim = Math.atan2(at.y - runner.y, at.x - runner.x);
    if (!want.look && Math.hypot(at.x - runner.x, at.y - runner.y) < 20) aim = Math.atan2(runner.dir.y, runner.dir.x);
    if (want.idle) aim += Math.sin(time * 0.43 + phase) * 0.3 * Math.max(0, Math.sin(time * 0.31 + phase * 2)) + Math.sin(time * 0.9 + phase) * 0.03;
    // No hand is quite still.
    aim += Math.sin(time * 1.7 + phase) * 0.006 + Math.sin(time * 2.9 + phase * 3) * 0.004;
    const hand = want.idle ? IDLE : want.look && !want.look.easy ? FLICK : EASY;
    const { quick, even } = hand;
    most += (hand.most - most) * share(dt, EASES);
    turning += (wrapped(aim - runner.angle) * quick * quick - 2 * even * quick * turning) * dt;
    turning = clamp(turning, -most, most);
    runner.angle += turning * dt;
    runner.turning = turning;
  }

  function bob(dt, want, pace) {
    const pacing = Math.min(1, Math.hypot(runner.speed, sideways * 0.7) / (RUN * 0.92));
    runner.bobbing += (pacing - runner.bobbing) * share(dt, 0.16);
    resting += ((want.idle ? 1 - pacing : 0) - resting) * share(dt, 0.6);
    const beats = beatsToStride(pace.period);
    if (beats) {
      const off = pace.clock / beats - foot;
      const short = off - Math.round(off);
      foot += (dt / (pace.period * beats)) * clamp(1 + short * DRAWN * pace.period * beats, 1 - MOST_DRAWN, 1 + MOST_DRAWN);
    } else foot += dt * clamp(Math.abs(runner.speed) / STRIDE, 0.8, 1 / QUICKEST_STRIDE);
    swings += ((want.busy ? 0 : runner.bobbing) - swings) * share(dt, want.busy ? 0.05 : 0.14);
    // Each footfall is the lowest point; the gun is then in the middle, and out to one side
    // between two of them.
    runner.gunX = -SWAY * swings * Math.sin(foot * Math.PI);
    runner.gunY = SWAY * 0.8 * swings * Math.abs(Math.cos(foot * Math.PI));
  }

  function height(dt) {
    const ground = runner.sector.floor;
    if (ground >= floor) {
      if (falling > 60) dipping -= falling * DIPS;
      falling = 0;
      floor += (ground - floor) * share(dt, CLIMBS);
    } else {
      falling += FALLING * dt;
      floor -= falling * dt;
      if (floor <= ground) {
        floor = ground;
        dipping -= falling * DIPS;
        falling = 0;
      }
    }
    dipping += (-dip * DIP_SPRING * DIP_SPRING - 2 * 0.8 * DIP_SPRING * dipping) * dt;
    dip = clamp(dip + dipping * dt, -14, 6);
    const z = floor + EYE + dip - Math.cos(foot * TURN) * BOB * runner.bobbing + Math.sin((time * TURN) / BREATHES) * BREATH * resting;
    runner.z = clamp(z, runner.sector.floor + 10, Math.max(runner.sector.floor + 10, runner.sector.ceil - UNDER));
  }

  // Knocks the view aside by about `turn` radians and down by `down` units.
  function jolt(turn, down) {
    turning += turn * 14;
    dipping -= down * DIP_SPRING * 1.6;
  }

  // Whether the runner could keep to `side` for the next stretch of the walk.
  runner.roomFor = (side) => {
    for (const on of [0, 28, 60]) {
      const dir = walk.along(runner.s + on, ROUNDS);
      if (dir.x * runner.dir.x + dir.y * runner.dir.y < 0.9) return false;
      const middle = walk.at(runner.s + on, ROUNDS);
      const x = middle.x - dir.y * side;
      const y = middle.y + dir.x * side;
      const found = follow(runner.sector, x, y, 6);
      if (!found || roomRound(found, x, y, SIDE_ROOM + 1, STEP, STEP) < SIDE_ROOM) return false;
    }
    return true;
  };
  return runner;
}
