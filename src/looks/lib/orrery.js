// A small sun with planets going round it, and embers thrown up among them. The planets go
// round on ellipses, worked out exactly from the time; an ember is pulled by every one of them,
// by the sun and by the ground it was thrown from, and is moved in small equal steps by a
// scheme that neither gains nor loses energy over time, so that one that finds an orbit keeps
// it. Plain arithmetic, so that it can be tested without a renderer.
//
// Lengths are in world units and times in seconds. The ground is a ball of radius RADIUS
// (see camp-site.js), its middle at CENTRE, and the sun stays where it is: what is seen goes
// round it, as from the ground of a world that keeps its face to its sun.
import { CENTRE, RADIUS } from './camp-site.js';

// Where the sun is, and how big it is when it is calm.
export const SUN_AT = [27, 11, -92];
export const SUN_RADIUS = 7.2;
// How hard each thing pulls: its mass, times the constant of gravity. The ground's is set for
// an ember that is thrown as high as the trees to be back in a few seconds.
export const SUN_PULL = 9000;
export const GROUND_PULL = 1300;
// The planets keep the pace their sun's pull gives them, on a clock this many times slower
// than the embers': an orbit that took five seconds would be a toy's.
const STATELY = 40;

// The planets: how far from the sun each goes at its mean, how far from round its path is, how
// much its path is tilted and which way, where along it it starts, how big it is and how hard
// it pulls. All angles are in radians. The two of a pair share a path, and circle each other
// `apart` from their shared middle, once every `every` seconds, the lighter the further out.
export const PLANETS = [
  { name: 'cinder', far: 12.5, round: 0.12, tilt: 0.05, node: 0.4, start: 2.4, radius: 1.2, pull: 6 },
  { name: 'shell', far: 20, round: 0.05, tilt: -0.07, node: 1.2, start: 0.7, radius: 3.5, pull: 60 },
  { name: 'elder', far: 30, round: 0.08, tilt: 0.09, node: 2.6, start: 4.3, radius: 2.5, pull: 40, apart: 2.2, every: 13 },
  { name: 'younger', far: 30, round: 0.08, tilt: 0.09, node: 2.6, start: 4.3, radius: 1.65, pull: 18, apart: -4.2, every: 13 },
  { name: 'ringed', far: 43, round: 0.06, tilt: -0.05, node: 0.2, start: 5.2, radius: 4.9, pull: 260 },
  { name: 'storm', far: 56, round: 0.04, tilt: 0.06, node: 1.9, start: 2.35, radius: 6.2, pull: 420 },
];
// The plane the paths lie near: tipped this far up on our side of the sun, so that they are
// seen from under and a planet on the near side stands high in the sky.
const TIPPED = 0.15;

const normal = (v) => {
  const size = Math.hypot(...v);
  return v.map((n) => n / size);
};
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// The plane's own directions: towards us from the sun, to the side, and square to both.
export const PLANE = (() => {
  const toUs = normal([CENTRE[0] - SUN_AT[0], 0, CENTRE[2] - SUN_AT[2]]);
  const side = normal(cross([0, 1, 0], toUs));
  const near = toUs.map((n, i) => n * Math.cos(TIPPED) + (i === 1 ? Math.sin(TIPPED) : 0));
  return { near, side, up: normal(cross(near, side)) };
})();

// How long the planet takes to go round once.
export const yearOf = ({ far }) => 2 * Math.PI * Math.sqrt(far ** 3 / SUN_PULL) * STATELY;

// The angle an ellipse `round` from a circle is at, measured from its middle, when the share
// of its year gone by is `mean` (as an angle).
export function eccentric(mean, round) {
  let at = mean;
  for (let i = 0; i < 6; i++) at -= (at - round * Math.sin(at) - mean) / (1 - round * Math.cos(at));
  return at;
}

// A point on the planet's path, `turned` (an angle) of its year on from its start.
export function onPath(planet, turned, out = [0, 0, 0]) {
  const { far, round, tilt, node } = planet;
  const at = eccentric(turned, round);
  // On the path's own plane, the sun at one focus.
  const x = far * (Math.cos(at) - round);
  const y = far * Math.sqrt(1 - round * round) * Math.sin(at);
  // Tilted about a line through the sun, `node` round from our side.
  const [c, s] = [Math.cos(node), Math.sin(node)];
  const along = x * c + y * s;
  const over = -x * s + y * c;
  const flat = [along * c - over * Math.cos(tilt) * s, along * s + over * Math.cos(tilt) * c, over * Math.sin(tilt)];
  for (let i = 0; i < 3; i++) out[i] = SUN_AT[i] + PLANE.near[i] * flat[0] + PLANE.side[i] * flat[1] + PLANE.up[i] * flat[2];
  return out;
}

// Where every planet is at the time `seconds`, three numbers each, one after another.
export function placePlanets(seconds, out = new Float32Array(PLANETS.length * 3)) {
  const at = [0, 0, 0];
  PLANETS.forEach((planet, n) => {
    onPath(planet, planet.start + (seconds / yearOf(planet)) * 2 * Math.PI, at);
    if (planet.apart) {
      const turn = (seconds / planet.every) * 2 * Math.PI;
      for (let i = 0; i < 3; i++) at[i] += planet.apart * (PLANE.near[i] * Math.cos(turn) * 0.55 + PLANE.side[i] * Math.cos(turn) * 0.835 + PLANE.up[i] * Math.sin(turn));
    }
    out.set(at, n * 3);
  });
  return out;
}

// ---- the embers ------------------------------------------------------------------------

// The most there are at once, and how many places of each one's way are kept for its trail,
// one every so many seconds.
export const MOST_EMBERS = 20;
export const TRAIL = 72;
const TRAIL_EVERY = 1 / 20;
// The length of a step, and the most steps to a frame: after a stall the rest is let go.
const STEP = 1 / 120;
const MOST_STEPS = 10;
// How long an ember burns, and how long its trail takes to fade once it has gone out.
const BURNS = [13, 22];
const FADES = 2.4;
// How far from the ground's middle an ember is lost to sight.
const LOST = 130;
// The share of them that pop a second time at the top of their way, as resin does, and are
// thrown sideways by it: this many times as fast as would carry them round the ground for ever.
const POPS = 0.42;
const POPPED = [0.97, 1.13];

// How hard everything in `masses` (x, y, z and pull, four numbers each) pulls at `x`, `y`, `z`.
function pulled(x, y, z, masses, out) {
  let [ax, ay, az] = [0, 0, 0];
  for (let i = 0; i < masses.length; i += 4) {
    const dx = masses[i] - x;
    const dy = masses[i + 1] - y;
    const dz = masses[i + 2] - z;
    // Never nearer than a little way in: a hit is seen to elsewhere.
    const square = Math.max(dx * dx + dy * dy + dz * dz, 0.25);
    const by = masses[i + 3] / (square * Math.sqrt(square));
    ax += dx * by;
    ay += dy * by;
    az += dz * by;
  }
  out[0] = ax;
  out[1] = ay;
  out[2] = az;
  return out;
}

// Moves `body` ({ x, y, z, vx, vy, vz }) on by `dt`: half the pull, the whole of the way, then
// half the pull from there.
const force = [0, 0, 0];
export function leap(body, dt, masses) {
  pulled(body.x, body.y, body.z, masses, force);
  body.vx += force[0] * dt * 0.5;
  body.vy += force[1] * dt * 0.5;
  body.vz += force[2] * dt * 0.5;
  body.x += body.vx * dt;
  body.y += body.vy * dt;
  body.z += body.vz * dt;
  pulled(body.x, body.y, body.z, masses, force);
  body.vx += force[0] * dt * 0.5;
  body.vy += force[1] * dt * 0.5;
  body.vz += force[2] * dt * 0.5;
}

// What an ember has of energy, for each unit of its mass.
export function energyOf(body, masses) {
  let energy = (body.vx ** 2 + body.vy ** 2 + body.vz ** 2) / 2;
  for (let i = 0; i < masses.length; i += 4) energy -= masses[i + 3] / Math.hypot(masses[i] - body.x, masses[i + 1] - body.y, masses[i + 2] - body.z);
  return energy;
}

export function createEmbers(random = Math.random) {
  const list = Array.from({ length: MOST_EMBERS }, () => ({
    x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: 0, burns: 0, alive: false, out: 0, pops: false, rising: false, heat: 0,
    // Where it has been, newest first from `head` on, round and round.
    trail: new Float32Array(TRAIL * 3), head: 0, since: 0,
  }));
  // The sun, the ground, then the planets.
  const masses = new Float64Array((2 + PLANETS.length) * 4);
  masses.set([...SUN_AT, SUN_PULL, ...CENTRE, GROUND_PULL]);
  const radii = [SUN_RADIUS, RADIUS, ...PLANETS.map((planet) => planet.radius)];
  let owed = 0;

  function follow(planets) {
    PLANETS.forEach((planet, n) => {
      masses[(n + 2) * 4] = planets[n * 3];
      masses[(n + 2) * 4 + 1] = planets[n * 3 + 1];
      masses[(n + 2) * 4 + 2] = planets[n * 3 + 2];
      masses[(n + 2) * 4 + 3] = planet.pull;
    });
  }

  // Throws one from the point `from`, whose own way up is `up`, as hard as `strength` (0 to 1),
  // in the place of the one that has been out longest, or else the oldest.
  function toss(from, up, strength) {
    const ember = list.reduce((best, each) => {
      const worth = (e) => (e.alive ? e.age - 1000 : 1000 + e.out);
      return worth(each) > worth(best) ? each : best;
    });
    const speed = 5.2 + strength * 1.6 + random() ** 2 * 4.2;
    // Leaning a little off straight up, more to the sides than towards or away.
    const side = random() < 0.5 ? -1 : 1;
    const lean = [side * (0.08 + random() * 0.6), 0, (random() - 0.62) * 0.45];
    const way = normal(up.map((n, i) => n + lean[i]));
    Object.assign(ember, {
      x: from[0], y: from[1], z: from[2], vx: way[0] * speed, vy: way[1] * speed, vz: way[2] * speed,
      age: 0, burns: BURNS[0] + random() * (BURNS[1] - BURNS[0]), alive: true, out: 0, pops: random() < POPS, rising: true, heat: 1, head: 0, since: 0,
    });
    for (let i = 0; i < TRAIL; i++) ember.trail.set(from, i * 3);
    return ember;
  }

  // At the top of its way: how fast it goes away from the ground's middle has fallen to nothing.
  function pop(ember) {
    const [x, y, z] = [ember.x - CENTRE[0], ember.y - CENTRE[1], ember.z - CENTRE[2]];
    const far = Math.hypot(x, y, z);
    if (x * ember.vx + y * ember.vy + z * ember.vz > 0) return;
    ember.rising = false;
    if (!ember.pops) return;
    const fast = Math.sqrt(GROUND_PULL / far) * (POPPED[0] + random() * (POPPED[1] - POPPED[0]));
    // On the way it was already drifting, with a little to one side.
    const up = [x / far, y / far, z / far];
    const way = normal(cross(cross(up, [ember.vx + (random() - 0.5) * 0.5, ember.vy, ember.vz + (random() - 0.5) * 0.5]), up));
    [ember.vx, ember.vy, ember.vz] = way.map((n) => n * fast);
    ember.heat = 1.6;
  }

  function advance(dt, planets) {
    follow(planets);
    owed = Math.min(owed + dt, STEP * MOST_STEPS);
    while (owed >= STEP) {
      owed -= STEP;
      for (const ember of list) {
        if (!ember.alive) continue;
        leap(ember, STEP, masses);
        ember.age += STEP;
        if (ember.rising) pop(ember);
        for (let i = 0; i < radii.length; i++) {
          const [dx, dy, dz] = [ember.x - masses[i * 4], ember.y - masses[i * 4 + 1], ember.z - masses[i * 4 + 2]];
          if (dx * dx + dy * dy + dz * dz < radii[i] ** 2 && ember.age > 0.4) ember.alive = false;
        }
        if (ember.age > ember.burns || Math.hypot(ember.x - CENTRE[0], ember.y - CENTRE[1], ember.z - CENTRE[2]) > LOST) ember.alive = false;
      }
    }
    for (const ember of list) {
      ember.heat += ((ember.alive ? Math.max(1 - ember.age / ember.burns, 0) * 0.75 + 0.25 : 0) - ember.heat) * (1 - Math.exp(-dt / 0.35));
      if (!ember.alive) ember.out += dt;
      ember.since += dt;
      if (ember.since >= TRAIL_EVERY) {
        ember.since %= TRAIL_EVERY;
        ember.head = (ember.head + TRAIL - 1) % TRAIL;
      }
      ember.trail[ember.head * 3] = ember.x;
      ember.trail[ember.head * 3 + 1] = ember.y;
      ember.trail[ember.head * 3 + 2] = ember.z;
    }
  }

  // Writes every ember's way into `out`, a row of TRAIL points of four numbers for each: where
  // it was, newest first, and how bright its trail is there.
  function write(out) {
    list.forEach((ember, n) => {
      const left = ember.burns === 0 ? 0 : Math.max(1 - ember.out / FADES, 0);
      for (let i = 0; i < TRAIL; i++) {
        const from = ((ember.head + i) % TRAIL) * 3;
        const to = (n * TRAIL + i) * 4;
        out[to] = ember.trail[from];
        out[to + 1] = ember.trail[from + 1];
        out[to + 2] = ember.trail[from + 2];
        out[to + 3] = left * (1 - i / (TRAIL - 1)) ** 2.4;
      }
    });
    return out;
  }

  return { list, masses, toss, advance, write };
}

// ---- the sun's life ----------------------------------------------------------------------

// How long the sun takes to swell with the music's energy, and to shrink back.
const SWELLS = 5;
const SETTLES = 9;
// It goes at most once in this long.
const RESTS = 40;
// Nor does it go before this much of the music has been heard: the first loud bar is no drop.
const HEARD = 7;
// How strong a drop has to be.
const DROPPED = 0.55;
// Much music is loud from end to end and never drops. The sun is under strain for as long as
// it is swollen past STRAINED, and swells on with it; after this long it can hold no more, and
// goes on the next beat this strong, or shortly after if none comes. Calm eases the strain.
const STRAINED = 0.6;
const BEARS = 50;
const BEAT = 0.6;
const WAITS = 1.05;
// How much of its calm size it gains by the energy, and by the strain.
const GAINS = { energy: 0.45, strain: 0.4 };
// After it goes: how long it takes to fall in, how fast the light runs out from it in world
// units a second, when the night is over and how long the morning takes to come.
const FALLS_IN = 0.3;
export const BLAST = { fast: 46, lasts: 5 };
const NIGHT = 4.2;
const DAWNS = 4.5;

const ease = (from, to, x) => {
  const t = Math.min(Math.max((x - from) / (to - from), 0), 1);
  return t * t * (3 - 2 * t);
};

// The sun as the music has it. `state` is what is to be drawn: `size`, how many times its calm
// size it is; `heat`, how red it has grown, 0 to 1; `shines`, how much light it gives, 1 when
// calm; `core`, how much of the hard blue light of its fall there is; `front`, how far the light of its
// going has run out, or -1 when it has not; `left`, how much of that light is left; and
// `morning`, 1 at the height of the dawn after it.
export function createSun() {
  const state = { size: 1, heat: 0, shines: 1, core: 0, front: -1, left: 0, morning: 0 };
  let swollen = 0;
  // How much of what it can bear it has borne, 1 when it is ready to go.
  let strain = 0;
  // Seconds since it last went.
  let gone = Infinity;
  let heard = 0;
  // How big it was as it went.
  let burst = 1;

  function go() {
    gone = 0;
    burst = 1 + swollen * GAINS.energy + strain * GAINS.strain;
    strain = 0;
  }

  function advance(dt, { energy = 0, drop = 0, beat = 0 }) {
    gone += dt;
    if (energy > 0.02) heard += dt;
    if (gone > RESTS) strain = Math.max(strain + (swollen > STRAINED ? dt : -2 * dt) / BEARS, 0);
    const over = strain >= WAITS || (strain >= 1 && beat > BEAT);
    if ((over || drop > DROPPED) && gone > RESTS && heard > HEARD) go();
    const calm = gone > NIGHT + DAWNS;
    const wanted = calm ? ease(0.35, 0.95, energy) : 0;
    if (gone >= FALLS_IN) swollen += (wanted - swollen) * (1 - Math.exp(-dt / (wanted > swollen ? SWELLS : gone < NIGHT ? 0.1 : SETTLES)));
    const full = 1 + swollen * GAINS.energy + Math.min(strain, 1) * GAINS.strain;
    const back = ease(NIGHT, NIGHT + DAWNS, gone);
    const fell = ease(0, FALLS_IN, gone);
    state.size = gone === Infinity ? full : gone < NIGHT ? burst + (0.16 - burst) * fell : 0.16 + (full - 0.16) * back;
    state.heat = gone < NIGHT ? swollen : Math.max(swollen, (1 - ease(0.3, 1, back)) * 0.8);
    state.shines = gone < NIGHT ? 1 - fell : back;
    state.core = gone < NIGHT + DAWNS ? fell * (Math.exp(-gone / 0.9) + 0.18) * (1 - back) : 0;
    const out = (gone - FALLS_IN * 0.7) * BLAST.fast;
    const running = out >= 0 && gone < BLAST.lasts;
    state.front = running ? out : -1;
    state.left = running ? (1 - gone / BLAST.lasts) ** 1.5 : 0;
    state.morning = gone < NIGHT + DAWNS * 2.2 ? ease(NIGHT, NIGHT + DAWNS * 0.8, gone) * (1 - ease(NIGHT + DAWNS * 0.9, NIGHT + DAWNS * 2.2, gone)) : 0;
    return state;
  }

  return { state, advance, go };
}
