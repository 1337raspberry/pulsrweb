// A campfire on a very small round world, at night, with a sun and its planets close behind it.
// The ridge is the world's mountains: the live row stands across its crown, just behind the
// camp, and older rows are carried back over the edge of the world and out of sight. The fire
// burns as high as the bass and lights the camp and the nearest slopes; a string of lanterns
// round the camp has one for each band; and every beat throws an ember up off the world, to
// fall back, to go round it, or to be lost among the planets, as gravity has it.
//
// Over a long rise in the music the sun swells and reddens. On a drop, or when it has been
// swollen for as long as it can bear, it goes: a ring of blue light runs out from it past every
// planet, and in a while it is morning.
import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Color, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshBasicNodeMaterial, PlaneGeometry, SphereGeometry, Vector3,
} from 'three/webgpu';
import {
  Fn, If, Loop, abs, atan, attribute, clamp, cos, dot, exp, float, floor, fract, int, length, max, min, mix, normalWorld, normalize, positionGeometry, positionWorld, reflect, select, sin, smoothstep, sqrt, uniform, varying, vec3,
} from 'three/tsl';
import { dither, follow, hash11 } from '../lib/backdrop-kit.js';
import { campFire } from '../lib/camp-fire.js';
import { blastOn, fireAt, fireColour, fireShadows, lanternsOn, lights, overGround, sunAt, sunColour, sunSeen, unwrapped, upOver, wrapped } from '../lib/camp-light.js';
import { MADE_OF, boulderPiece, campAt, lanternPiece } from '../lib/camp-models.js';
import { FIRE, LANTERNS, LOG, RADIUS, TENT, groundAt, offWorld, standAt } from '../lib/camp-site.js';
import { campSky } from '../lib/camp-sky.js';
import { onFilm } from '../lib/hall.js';
import { mx_noise_float } from '../lib/noise.js';
import { createEmbers, createSun, placePlanets } from '../lib/orrery.js';
import { randomFrom } from '../lib/random.js';
import { createRidgeRays, taking } from '../lib/ridge-rays.js';

// Rows in front of the live row that its peaks round off into, and rows at the far end that
// sink into the ground: by then they are over the edge of the world.
const APRON = 11;
const EBB = 30;
// How far past what it looks at the camera sees, in world units.
const SEEN = 420;
// How finely the ground is laid out, round and from pole to pole.
const GROUND = [300, 200];
// The grass: how many tufts, how many blades to each, and where they are looked for, flat.
const TUFTS = 12500;
const BLADES = 6;
const MEADOW = { x: [-19, 19], z: [-7, 14.5] };
const BOULDERS = 54;
// How brightly the sun and the lanterns shine on the ground, and the night's own light.
const SUNLIGHT = 2.3;
const LANTERNLIGHT = 1.5;
// How fast a beat runs along the lanterns, in lanterns a second.
const RUNS = 34;
const NIGHTLIGHT = 0.13;
// The fire: its light with no music and at its fullest, what a beat adds, and how tall it
// stands with none and with all of the bass, in world units.
const FIRE_LIGHT = [2.6, 27];
const FIRE_BEATS = 12;
const FIRE_TALL = [1.7, 4.3];
// How soon the flames rise and fall after the bass, in seconds.
const FLAMES_RISE = 0.03;
const FLAMES_FALL = 0.2;
// Over how many seconds the bass's running mean is taken.
const USUAL = 2.5;
// Beats closer together than this throw no second ember, in seconds.
const BETWEEN = 0.2;
// The mountains' planes: how many ways round they face and how many ways up; and over how many
// world units back the air takes hold of them.
const FACETS = 7;
const RISES = 5;
const AIR = 9;
// How fast a beat's gust runs out through the grass from the fire, in world units a second.
const GUST = 17;

// What is going on in the sky and by the fire, kept for as long as the page is: it outlives a
// change of look, and is moved on once for each moment, whoever asks.
const sun = createSun();
const thrown = createEmbers();
const planets = placePlanets(0);
const now = { at: null, beats: null, tossed: 0, bass: 0, usual: 0, mid: 0, run: 0, toast: 0, opened: 0.08, bands: new Float32Array(LANTERNS) };
const toast = uniform(0);
// How far the ridge's rows have been carried back since the start, in world units, begun again
// after every so many: the noises read by it repeat over that length, so the join is not seen.
const carried = uniform(0);
const CARRIED_OVER = 320;
// The rays through the ridge, for its shadows, kept too.
let rays = null;
// The camp's own mesh is the same every time.
let modelled = null;
let grown = null;

const mouth = standAt(FIRE.x, FIRE.z, { lift: groundAt(FIRE.x, FIRE.z) + 0.7 });

// Moves everything on to the frame `tick`.
function carryOn(tick, ridge) {
  if (now.at === tick.seconds) return;
  now.at = tick.seconds;
  carried.value = ((ridge.cuts.value + ridge.phase.value) * ridge.u.spacing.value) % CARRIED_OVER;
  const { dt } = tick;
  const heard = tick.shared.signals;
  const [bass, mid, beat] = [heard.bass.value, heard.mid.value, heard.beat.value];

  now.bass = follow(now.bass, bass, dt, bass > now.bass ? FLAMES_RISE : FLAMES_FALL);
  // What the bass does over its own running mean counts for more than how loud it is: music
  // with a bass that never stops still has the fire leap on every note of it.
  now.usual = follow(now.usual, bass, dt, USUAL);
  const leap = Math.min(Math.max(now.bass * 0.45 + Math.max(now.bass - now.usual, 0) * 1.9, 0), 1);
  now.mid = follow(now.mid, mid, dt, mid > now.mid ? 0.04 : 0.2);
  now.run += dt * (0.62 + now.bass * 0.75 + beat * 0.5);
  const lick = Math.sin(now.run * 9.1) * 0.5 + Math.sin(now.run * 15.7 + 1.3) * 0.3 + Math.sin(now.run * 27.3 + 0.4) * 0.2;
  lights.fire.value = (FIRE_LIGHT[0] + (FIRE_LIGHT[1] - FIRE_LIGHT[0]) * leap ** 1.2 + FIRE_BEATS * beat ** 1.5) * (1 + lick * (0.06 + 0.2 * now.mid)) / 14;
  lights.tall.value = FIRE_TALL[0] + (FIRE_TALL[1] - FIRE_TALL[0]) * leap + beat * 0.65;
  lights.runs.value = now.run % 4096;
  const sway = 0.045 + now.mid * 0.1;
  lights.leans.value.set(Math.sin(now.run * 6.3) * sway + Math.sin(now.run * 13.9) * sway * 0.4, lick * 0.09 + now.bass * 0.35, Math.cos(now.run * 7.7 + 0.6) * sway);

  // Each lantern follows the loudest of its share of the live row.
  const { data } = ridge.texture.image;
  for (let n = 0; n < LANTERNS; n++) {
    const from = Math.floor((n / LANTERNS) * ridge.points);
    const to = Math.floor(((n + 1) / LANTERNS) * ridge.points);
    let loudest = 0;
    for (let i = from; i < to; i++) loudest = Math.max(loudest, data[i]);
    now.bands[n] = follow(now.bands[n], loudest, dt, loudest > now.bands[n] ? 0.02 : 0.24);
    // A beat runs along the string from the middle to both ends.
    const passing = (Math.abs(n - (LANTERNS - 1) / 2) - (tick.seconds - now.tossed) * RUNS) / 1.3;
    lights.lanterns.array[n].w = 0.012 + Math.min(now.bands[n], 1.1) ** 1.35 * 2 + Math.exp(-passing * passing) * 0.4;
  }

  // The sun.
  const was = sun.state.front;
  const state = sun.advance(dt, { energy: heard.energy.value, drop: heard.drop.value, beat });
  for (const name of Object.keys(lights.sun)) lights.sun[name].value = state[name];
  // What is on the stick browns while the music is loud, and is a fresh one after the sun goes.
  if (was < 0 && state.front >= 0) now.toast = 0;
  now.toast = Math.min(now.toast + dt * (0.002 + now.bass * 0.012), 1);
  toast.value = now.toast;

  placePlanets(tick.seconds, planets);
  for (let n = 0; n * 3 < planets.length; n++) {
    const ball = lights.balls.array[n + 1];
    ball.x = planets[n * 3];
    ball.y = planets[n * 3 + 1];
    ball.z = planets[n * 3 + 2];
  }
  now.opened = follow(now.opened, 0.06 + now.mid * 0.2 + beat * 0.12, dt, 0.06);

  const { value: beats } = heard.beats;
  if (now.beats !== null && beats > now.beats && tick.seconds - now.tossed > BETWEEN) {
    now.tossed = tick.seconds;
    thrown.toss(mouth.at, mouth.up, Math.min(beat, 1));
  }
  now.beats = beats;
  thrown.advance(dt, planets);
}

function geometryOf({ position, normal, paint, stuff }) {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setAttribute('normal', new BufferAttribute(normal, 3));
  if (paint) geometry.setAttribute('paint', new BufferAttribute(paint, 3));
  if (stuff) geometry.setAttribute('stuff', new BufferAttribute(stuff, 2));
  return geometry;
}

// The ground: a ball, its land raised as `groundAt` says.
function groundPiece() {
  const ball = new SphereGeometry(1, ...GROUND);
  // Its poles lie to the sides, out of sight, so that its strips run evenly under the camp.
  ball.rotateZ(Math.PI / 2);
  const at = ball.getAttribute('position');
  for (let i = 0; i < at.count; i++) {
    const [x, , z] = offWorld([at.getX(i) * RADIUS, at.getY(i) * RADIUS - RADIUS, at.getZ(i) * RADIUS]);
    const far = RADIUS + groundAt(x, z);
    at.setXYZ(i, at.getX(i) * far, at.getY(i) * far - RADIUS, at.getZ(i) * far);
  }
  ball.computeVertexNormals();
  return ball;
}

// A tuft: a few blades, each two joints and a point, leaning out from its middle. A point's `y`
// is how far up its blade it is, 0 to 1.
function tuftPiece() {
  const random = randomFrom(3);
  const at = [];
  for (let n = 0; n < BLADES; n++) {
    const turn = (n / BLADES) * Math.PI * 2 + random();
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    const out = 0.12 + random() * 0.3;
    const lean = 0.25 + random() * 0.5;
    const tall = 0.65 + random() * 0.45;
    const wide = 0.05 + random() * 0.02;
    const point = (t, hand) => [c * (out + lean * t * t) - s * wide * hand * (1 - t * 0.55), tall * t, s * (out + lean * t * t) + c * wide * hand * (1 - t * 0.55)];
    const [a, b, d, e, f] = [point(0, -1), point(0, 1), point(0.55, -1), point(0.55, 1), point(1, 0)];
    at.push(...a, ...b, ...e, ...a, ...e, ...d, ...d, ...e, ...f);
  }
  return new Float32Array(at);
}

// Where the grass grows: each tuft's flat place, size and turn, and how high the ground is
// there with a number of its own. None grows through the tent, the log or the hearth.
function meadow() {
  const random = randomFrom(23);
  const roots = new Float32Array(TUFTS * 4);
  const lifts = new Float32Array(TUFTS * 2);
  const tent = standAt(TENT.x, TENT.z, { turn: TENT.turn });
  const kept = (x, z) => {
    const { at } = standAt(x, z);
    const off = at.map((v, i) => v - tent.at[i]);
    const [a, b] = [tent.side, tent.near].map((way) => off[0] * way[0] + off[1] * way[1] + off[2] * way[2]);
    if (Math.abs(a) < 1.05 && Math.abs(b) < 1.45) return false;
    if (Math.hypot(x - LOG.x, z - LOG.z) < 0.55) return false;
    // Worn away towards the fire.
    return Math.hypot(x - FIRE.x, z - FIRE.z) > 1.3 + random() * 1.5;
  };
  for (let n = 0; n < TUFTS; n++) {
    let [x, z] = [0, 0];
    do {
      x = MEADOW.x[0] + random() * (MEADOW.x[1] - MEADOW.x[0]);
      z = MEADOW.z[0] + random() * (MEADOW.z[1] - MEADOW.z[0]);
    } while (!kept(x, z));
    // In clumps: taller here, shorter there.
    const clump = Math.sin(x * 1.9 + Math.sin(z * 1.3)) * Math.sin(z * 2.3 + Math.sin(x * 0.9)) * 0.5 + 0.5;
    roots.set([x, z, 0.13 + 0.17 * clump * (0.5 + random() * 0.7) + random() * 0.05, random() * Math.PI * 2], n * 4);
    lifts.set([groundAt(x, z), random()], n * 2);
  }
  return { roots, lifts };
}

// The boulders, half sunk in the turf where nothing else stands, as one mesh.
function boulderField() {
  const random = randomFrom(41);
  const parts = [0, 1, 2].map((n) => boulderPiece(n + 60));
  const position = [];
  const normal = [];
  for (let n = 0; n < BOULDERS; n++) {
    let [x, z] = [0, 0];
    do {
      x = -18 + random() * 36;
      z = -5 + random() * 18;
    } while (Math.hypot(x - FIRE.x, z - FIRE.z) < 3.4 || (Math.abs(x) < 9.5 && z < 1.6) || Math.hypot(x - TENT.x, z - TENT.z) < 2);
    const size = 0.12 + random() ** 3 * 0.75;
    const { at, up, side, near } = standAt(x, z, { lift: groundAt(x, z) + size * 0.12, turn: random() * 7 });
    const part = parts[n % 3];
    for (let i = 0; i < part.position.length; i += 3) {
      for (let k = 0; k < 3; k++) {
        position.push(at[k] + size * (side[k] * part.position[i] + up[k] * part.position[i + 1] + near[k] * part.position[i + 2]));
        normal.push(side[k] * part.normal[i] + up[k] * part.normal[i + 1] + near[k] * part.normal[i + 2]);
      }
    }
  }
  return geometryOf({ position: new Float32Array(position), normal: new Float32Array(normal) });
}

export default {
  name: 'campsite',
  shapes: ['flat'],
  lines: ['heath'],
  // It has its own sky, and what is thrown about in it goes by its own gravity.
  backdrops: ['plain'],
  objects: [],
  flows: ['away'],
  // From in front of the camp and a little over it, the edge of the world across the middle of
  // the picture and the sun behind to the right.
  layout: { sleeve: false, azimuth: 0, tilt: 11, framing: 15.2, target: [0, 2.1, 0], reach: SEEN, orbit: { azimuth: [-32, 32], polar: [58, 90] } },
  build: (s) => {
    rays ??= createRidgeRays(s.ridge);
    rays.follow({ apron: APRON });
    modelled ??= campAt();
    const { signals, stops, background, light: day, time } = s;
    const eye = s.camera.position;
    const { sun: sunny } = lights;

    const group = new Group();
    const made = [];
    const put = (geometry, colour, material = new MeshBasicNodeMaterial()) => {
      material.colorNode = colour;
      const mesh = new Mesh(geometry, material);
      mesh.frustumCulled = false;
      group.add(mesh);
      made.push(geometry, material);
      return mesh;
    };

    const camp = geometryOf(modelled);
    const shadows = fireShadows(camp);

    // ---- the light -------------------------------------------------------------------

    const teal = mix(stops[0], vec3(0.02, 0.32, 0.36), 0.5);
    // A band's colour, `n` its lantern's number: the palette from end to end, warmed.
    const lampColour = (n) => {
      const t = n.div(LANTERNS - 1);
      return mix(mix(mix(stops[0], stops[1], smoothstep(0, 0.5, t)), stops[2], smoothstep(0.5, 1, t)), vec3(1, 0.6, 0.25), 0.1);
    };
    // The same made strong: what is grey in it taken out, and brought up to full.
    const strong = (own) => {
      const pure = own.sub(min(own.x, min(own.y, own.z)).mul(0.8)).max(0);
      return pure.div(max(max(pure.x, max(pure.y, pure.z)), 0.02));
    };
    const lamplight = lanternsOn((n) => strong(lampColour(n)));

    // How much of the fire the ridge leaves in sight of a point on it, at the flat place `f`.
    const flatFire = vec3(FIRE.x, 0.75, FIRE.z);
    const pastRidge = Fn(([f]) => {
      const seen = float(1).toVar();
      If(f.z.lessThan(-0.15), () => {
        const way = flatFire.add(vec3(0, lights.tall.mul(0.3), 0)).sub(f).toVar();
        const over = float(-1).toVar();
        const end = f.z.div(way.z).negate().add(0.04).min(1).toVar();
        Loop({ start: int(1), end: int(9), type: 'int', condition: '<', name: 'nearer' }, ({ nearer }) => {
          const t = float(nearer).div(8).mul(end).toVar();
          const q = f.add(way.mul(t));
          over.assign(max(over, rays.heightAt(q).sub(q.y).div(t.mul(3).add(0.35))));
        });
        seen.assign(smoothstep(0.05, 0.75, over).oneMinus());
      });
      return seen;
    }).setLayout(taking('firePastRidge', 'float', { f: 'vec3' }));

    // By day there is a second light, soft and broad, from over the eye's left shoulder, as a
    // picture book is lit; at night the same way is where the stars' light is thickest.
    const shoulder = vec3(-0.5, 0.62, 0.6).normalize();
    // The light on a face `n` at `p`, but for the fire and the lanterns.
    // `lies` is the way the thing itself faces, where `n` has its fine detail as well: the sun
    // does not reach round a hill to a bump on its far side.
    const skyOn = (p, n, lies = n) => {
      const sunward = normalize(sunAt.sub(p)).toVar();
      const facing = max(dot(n, sunward), 0).mul(smoothstep(-0.02, 0.2, dot(lies, sunward))).toVar();
      const straight = float(0).toVar();
      If(facing.greaterThan(0), () => { straight.assign(facing.mul(sunSeen(p.add(n.mul(0.06))))); });
      const up = normalize(p.add(vec3(0, RADIUS, 0)));
      const night = teal.mul(dot(n, up).mul(0.35).add(0.65)).add(mix(teal, vec3(0.5, 0.75, 1), 0.45).mul(max(dot(n, shoulder), 0)).mul(1.15)).mul(NIGHTLIGHT)
        .add(mix(stops[2], vec3(1, 0.6, 0.42), 0.5).mul(sunny.morning).mul(dot(n, vec3(0.25, 0.75, -0.6)).mul(0.5).add(0.5)).mul(0.5));
      const dayed = mix(background, vec3(0.62, 0.78, 1), 0.55).mul(dot(n, up).mul(0.2).add(0.36)).add(vec3(1, 0.9, 0.74).mul(max(dot(n, shoulder), 0)).mul(1.45));
      return mix(night, dayed, day).add(sunColour.mul(straight).mul(SUNLIGHT).mul(sunny.shines)).add(blastOn(p, n).mul(1.7)).add(vec3(0.5, 0.78, 1).mul(straight).mul(sunny.core));
    };
    // The fire's light at `p`, with no thought to which way anything faces.
    const fireNear = (p) => {
      const to = fireAt.add(lights.leans).sub(p);
      return fireColour.mul(lights.fire).mul(14).div(dot(to, to).mul(0.52).add(2)).mul(overGround(p)).mul(mix(1, 0.3, day));
    };
    const toFire = (p) => normalize(fireAt.add(lights.leans).sub(p));
    const lamped = mix(LANTERNLIGHT, LANTERNLIGHT * 0.35, day);

    const finished = (light) => onFilm(light).add(dither());

    // ---- the ground ------------------------------------------------------------------

    // The ground's own colour at the flat place `f`: turf in two greens and worn earth, before
    // any light. The grass takes its colour from it too.
    const TURF = mix(mix(vec3(0.042, 0.082, 0.06), stops[0].mul(0.26), 0.55), vec3(0.2, 0.42, 0.1), day);
    const STRAW = mix(vec3(0.2, 0.17, 0.07), vec3(0.62, 0.55, 0.16), day);
    const turfAt = (f) => {
      const broad = mx_noise_float(vec3(f.x.mul(0.45), 1.5, f.z.mul(0.45)));
      const patch = mx_noise_float(vec3(f.x.mul(1.6), 5.5, f.z.mul(1.6)));
      return mix(TURF, STRAW, smoothstep(-0.25, 0.6, broad.add(patch.mul(0.5))).mul(0.6)).mul(patch.mul(0.25).add(1));
    };
    const fromFire = (f) => length(vec3(f.x.sub(FIRE.x), 0, f.z.sub(FIRE.z)));

    // The way to the side along the ground, at the flat place `f`.
    const sideOver = (f) => vec3(cos(f.x.div(RADIUS)), sin(f.x.div(RADIUS)).mul(cos(f.z.div(RADIUS))).negate(), sin(f.x.div(RADIUS)).mul(sin(f.z.div(RADIUS))).negate());
    // The turf facing `normal` at the flat place `f`, `high` how far the ridge has raised it: the
    // way it faces, and its colour.
    const groundOf = ({ normal, f, high = float(0) }) => {
      const up = upOver(f.x, f.z).toVar();
      const q = vec3(f.x, high.mul(0.85), f.z).toVar();
      const coarse = mx_noise_float(q.mul(1.2).add(3)).toVar();
      const rough = mx_noise_float(q.mul(3.3)).toVar();
      const fine = mx_noise_float(q.mul(10.5)).toVar();
      const grit = mx_noise_float(q.mul(25.1)).toVar();
      const worn = smoothstep(0.9, 2.35, fromFire(f).add(coarse.mul(0.5))).oneMinus().toVar();
      const earth = mix(vec3(0.1, 0.07, 0.048), vec3(0.5, 0.38, 0.26), day);
      const colour = mix(turfAt(f).mul(grit.mul(0.25).add(1)), earth.mul(grit.mul(0.4).add(fine.mul(0.35)).add(1)), worn).toVar();
      // Ash and scorched ground round the hearth.
      colour.mulAssign(smoothstep(0.55, 1.35, fromFire(f).add(rough.mul(0.2))).mul(0.75).add(0.25));
      // The lie of it, finer than its mesh: each noise read again a little to each side.
      const e = 0.04;
      const lumps = (v) => mx_noise_float(v.mul(3.3)).mul(worn.mul(-0.3).add(0.5)).add(mx_noise_float(v.mul(10.5)).mul(0.16));
      const here = lumps(q).toVar();
      const lean = vec3(lumps(q.add(vec3(e, 0, 0))).sub(here), 0, lumps(q.add(vec3(0, 0, e))).sub(here)).div(e).toVar();
      const side = sideOver(f).toVar();
      const near = side.cross(up);
      return { n: normalize(normalize(normal).sub(side.mul(lean.x).add(near.mul(lean.z)).mul(0.12))).toVar(), colour };
    };
    // A thing of the colour `colour` at `p`, facing `n`, in all the light there is.
    const shone = ({ p, n, lies = n, colour }) => {
      const fire = float(0).toVar();
      const facing = dot(n, toFire(p)).mul(0.86).add(0.14).max(0).toVar();
      If(facing.greaterThan(0), () => { fire.assign(facing.mul(shadows.past(p))); });
      const light = skyOn(p, n, lies).add(fireNear(p).mul(fire.add(0.02))).add(lamplight(p, n).mul(lamped));
      return colour.mul(light);
    };

    // The ridge's sheet lies just over the ground where it is calm, and wins there.
    put(groundPiece(), Fn(() => {
      const p = positionWorld;
      const f = unwrapped(p).toVar();
      const { n, colour } = groundOf({ normal: normalWorld, f });
      return finished(shone({ p, n, lies: normalize(normalWorld), colour }));
    })(), new MeshBasicNodeMaterial({ polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 }));

    // The mountains, as they would be painted: planes of rock with an edge between them, beds that
    // run round each hill, dark gullies down it, snow on what faces up, and in the snow a light
    // of the palette's own that burns as bright as the band is loud.
    const heath = ({ normal, world: p, height, tint }) => Fn(() => {
      const f = unwrapped(p).toVar();
      const high = max(f.y, 0).toVar();
      const back = max(f.z.negate(), 0).toVar();
      const toEye = normalize(eye.sub(p)).toVar();
      const raw = normalize(normal).toVar();
      const up = upOver(f.x, f.z).toVar();
      const side = sideOver(f).toVar();
      const near = side.cross(up).toVar();
      // Where it is on its hill, which is carried off with it.
      const q = vec3(f.x, high, f.z.add(carried)).toVar();
      const broad = mx_noise_float(q.mul(vec3(0.9, 0.6, 0.9)).add(3)).toVar();
      const rough = mx_noise_float(q.mul(vec3(2.4, 1.5, 2.4)).add(11)).toVar();
      const fine = mx_noise_float(q.mul(vec3(7.1, 3.9, 7.1)).add(5)).toVar();

      // The way it faces, in a few ways only, so that a slope is made of planes that turn with it.
      const a = dot(raw, side).add(rough.mul(0.62)).add(broad.mul(0.25)).toVar();
      const b = dot(raw, near).add(mx_noise_float(q.mul(vec3(2.4, 1.5, 2.4)).add(31)).mul(0.62)).toVar();
      const about = atan(b, a).div(Math.PI * 2).mul(FACETS).add(fine.mul(0.16)).toVar();
      const turn = floor(about).add(smoothstep(0.42, 0.58, fract(about))).div(FACETS).mul(Math.PI * 2).toVar();
      const rise = dot(raw, up).add(broad.mul(0.12)).clamp(0, 1).mul(RISES).toVar();
      const stood = floor(rise).add(smoothstep(0.4, 0.6, fract(rise))).div(RISES).toVar();
      const bed = high.mul(2.7).add(broad.mul(1.1)).add(f.x.mul(0.18)).toVar();
      // Each bed stands out a little over the one below.
      const ledge = smoothstep(0.1, 0.32, fract(bed)).sub(smoothstep(0.75, 1, fract(bed))).toVar();
      const flat = sqrt(stood.mul(stood).oneMinus().max(0.02)).toVar();
      const cut = normalize(side.mul(cos(turn)).add(near.mul(sin(turn))).mul(flat).add(up.mul(stood.add(ledge.mul(0.16)).sub(0.04)))).toVar();
      const steep = smoothstep(0.1, 0.5, high.add(rough.mul(0.12))).toVar();

      // Its own colour, bed by bed, darker down its gullies.
      const layer = hash11(floor(bed).add(40)).toVar();
      const nightRock = mix(mix(vec3(0.05, 0.075, 0.115), vec3(0.17, 0.15, 0.2), layer), vec3(0.24, 0.17, 0.15), smoothstep(0, 0.5, broad).mul(0.6));
      const dayRock = mix(mix(vec3(0.42, 0.085, 0.07), vec3(0.8, 0.29, 0.07), layer), vec3(0.3, 0.12, 0.33), smoothstep(0, 0.45, broad).mul(0.8));
      const gully = smoothstep(0, 0.16, mx_noise_float(q.mul(vec3(2.1, 0.42, 2.1)).add(vec3(rough.mul(0.35), 9, 0))).abs()).toVar();
      const rock = mix(nightRock, dayRock, day).mul(fine.mul(0.22).add(1)).mul(ledge.mul(0.3).add(0.8)).mul(gully.mul(0.62).add(0.38)).toVar();
      // Snow: over a line that wanders, thickest on what lies back, and left down in the gullies.
      // It runs down the slope in points, and the rock comes up through it in ribs.
      const points = (wide, tall, salt) => mx_noise_float(q.mul(vec3(wide, tall, wide)).add(vec3(rough.mul(0.3), salt, broad.mul(0.5)))).abs();
      const tongues = points(2.3, 0.3, 17).mul(-3.2).add(0.75).add(points(5.3, 0.7, 23).mul(-1.6).add(0.35)).toVar();
      const rib = smoothstep(0.012, 0.075, points(1.9, 0.26, 41).add(high.mul(0.006))).oneMinus().mul(smoothstep(2.2, 4.6, high).oneMinus()).toVar();
      const line = high.sub(1.75).mul(1.7).add(tongues.mul(1.15)).add(fine.mul(0.3)).add(broad.mul(0.3)).sub(rib.mul(1.1)).add(stood.sub(0.4).mul(0.8)).add(cos(turn.sub(0.7)).mul(0.3)).add(ledge.sub(0.5).mul(0.2)).toVar();
      const snow = smoothstep(-0.05, 0.12, line).toVar();
      const turf = turfAt(f);
      const white = mix(vec3(0.5, 0.62, 0.78), vec3(1.12, 1.07, 1), day);
      // In shadow the snow is blue.
      const colour = mix(mix(turf, rock, steep), mix(white, tint, mix(0.18, 0, day)).mul(mix(mix(vec3(0.13, 0.22, 0.5), vec3(0.4, 0.5, 0.86), day), vec3(1), smoothstep(-0.55, 0.5, cos(turn.sub(0.35))))), snow.mul(steep)).toVar();
      const n = normalize(mix(raw, cut, steep)).toVar();

      // The light: the sky's, the fire's on the foot of the nearest, and the sun's along one side.
      const open = rays.openAt(f).toVar();
      const facing = dot(n, toFire(p)).max(0).toVar();
      const warmed = float(0).toVar();
      If(facing.greaterThan(0), () => { warmed.assign(facing.mul(shadows.past(p)).mul(pastRidge(f))); });
      const fire = fireNear(p).mul(warmed.add(0.015)).mul(exp(high.mul(-0.42))).mul(1.7);
      const sunward = normalize(sunAt.sub(p)).toVar();
      const aside = smoothstep(-0.35, 0.75, dot(n, normalize(sunward.add(up.mul(0.35))))).mul(sunSeen(p.add(up.mul(0.8))));
      const cool = mix(vec3(0.5, 0.68, 1), sunColour, 0.25).mul(aside).mul(day.oneMinus()).mul(sunny.shines.mul(0.95)).mul(steep);
      const lit = colour.mul(skyOn(p, n, raw).mul(open.mul(0.75).add(0.25)).add(cool).add(fire).add(lamplight(p, n).mul(lamped).mul(mix(1, 0.42, steep)))).toVar();
      const edge = clamp(dot(raw, toEye), 0, 1).oneMinus().pow(4).mul(smoothstep(0.1, 0.8, dot(raw, sunward).add(0.55))).mul(smoothstep(0.3, 1.6, high));
      lit.addAssign(sunColour.mul(edge).mul(sunny.shines).mul(mix(0.5, 0.15, day)));
      // Its band, burning in its crest: brightest in the row that is heard now, and going out as
      // the row is carried away.
      const loud = smoothstep(0.22, 0.95, height).toVar();
      const fresh = exp(back.div(-1.5)).mul(1.5).add(exp(back.div(-7)).mul(0.4)).toVar();
      const burning = loud.mul(loud).mul(snow.mul(0.75).add(0.1)).mul(gully.oneMinus().mul(0.8).add(0.55)).mul(fresh).toVar();
      lit.addAssign(tint.mul(burning).mul(mix(1.7, 0.3, day)));
      // Air between: the further back the more of the sky is in it.
      const air = exp(back.sub(1.2).max(0).div(-AIR)).oneMinus().mul(mix(0.85, 0.62, day)).toVar();
      const beyond = mix(teal.mul(0.5).add(vec3(0.05, 0.035, 0.09)).add(sunColour.mul(max(dot(toEye.negate(), sunward), 0).pow(9)).mul(0.22).mul(sunny.shines)), mix(background, mix(stops[0], vec3(0.36, 0.56, 0.88), 0.8), 0.7), day);
      return finished(mix(lit, beyond, air));
    })();

    // ---- the grass -------------------------------------------------------------------

    const blades = new InstancedBufferGeometry();
    blades.setAttribute('position', new BufferAttribute(tuftPiece(), 3));
    grown ??= meadow();
    const { roots, lifts } = grown;
    blades.setAttribute('root', new InstancedBufferAttribute(roots, 4));
    blades.setAttribute('lift', new InstancedBufferAttribute(lifts, 2));
    blades.instanceCount = TUFTS;
    const root = attribute('root', 'vec4');
    const lift = attribute('lift', 'vec2');
    const bladeUp = positionGeometry.y;
    const grass = new MeshBasicNodeMaterial({ side: 2 });
    grass.positionNode = Fn(() => {
      const raised = rays.heightAt(vec3(root.x, 0, root.y)).toVar();
      const f = vec3(root.x, lift.x.add(raised), root.y).toVar();
      // On the ridge it thins out as the ground is heaved up to rock.
      const size = root.z.mul(smoothstep(0.3, 1.5, raised).oneMinus()).toVar();
      const [c, sn] = [cos(root.w), sin(root.w)];
      const local = vec3(positionGeometry.x.mul(c).sub(positionGeometry.z.mul(sn)), bladeUp, positionGeometry.x.mul(sn).add(positionGeometry.z.mul(c))).mul(size).toVar();
      // The air: a slow drift over all of it, and each beat's gust running out from the fire.
      const out = vec3(root.x.sub(FIRE.x), 0, root.y.sub(FIRE.z)).toVar();
      const far = length(out).toVar();
      const drift = mx_noise_float(vec3(root.x.mul(0.35).sub(time.mul(0.6)), time.mul(0.35), root.y.mul(0.35))).toVar();
      const gust = float(0).toVar();
      for (const since of ['x', 'y']) gust.addAssign(exp(far.sub(signals.pings[since].mul(GUST)).div(1.1).pow(2).negate()).mul(exp(signals.pings[since].mul(-1.8))));
      const push = out.div(far.max(0.1)).mul(gust.mul(0.95)).add(vec3(drift.mul(0.5).add(0.12), 0, drift.mul(0.2))).mul(size).mul(bladeUp.mul(bladeUp));
      return wrapped(f.add(local).add(push));
    })();
    // Lit at its foot, a tuft at a time, as if it were the turf it grows from.
    const vLight = varying(Fn(() => {
      const foot = wrapped(vec3(root.x, lift.x.add(rays.heightAt(vec3(root.x, 0, root.y))).add(0.14), root.y)).toVar();
      const up = upOver(root.x, root.y).toVar();
      const through = dot(up, toFire(foot)).mul(0.4).add(0.6);
      return skyOn(foot, up).add(fireNear(foot).mul(shadows.past(foot)).mul(through)).add(lamplight(foot, up).mul(lamped));
    })());
    const vTurf = varying(turfAt(vec3(root.x, 0, root.y)).mul(lift.y.mul(0.5).add(0.85)));
    put(blades, finished(vTurf.mul(mix(0.42, 1.75, varying(bladeUp))).mul(vLight)), grass);

    // ---- the camp --------------------------------------------------------------------

    const p = positionWorld;
    const stuff = varying(attribute('stuff', 'vec2'));
    const is = (kind) => abs(stuff.x.sub(MADE_OF[kind])).lessThan(0.5);
    put(camp, Fn(() => {
      const toEye = normalize(eye.sub(p)).toVar();
      const n = normalize(normalWorld).toVar();
      const behind = dot(n, toEye).lessThan(0).toVar();
      n.assign(select(behind, n.negate(), n));
      const colour = varying(attribute('paint', 'vec3')).toVar();
      const more = stuff.y.toVar();
      const glow = vec3(0).toVar();
      const gloss = float(0).toVar();
      // How much light goes through it, and how soft its shading is.
      const thin = float(0).toVar();
      If(is('needles'), () => {
        colour.assign(mix(colour, mix(stops[0], vec3(0.4, 0.6, 0.3), 0.5).mul(0.4), 0.28).mul(mix(1, 1.9, day)));
        // Deep in the bough little light gets in.
        colour.mulAssign(more.mul(0.75).add(0.3));
        thin.assign(0.5);
      }).ElseIf(is('canvas'), () => {
        colour.mulAssign(mx_noise_float(p.mul(31)).mul(0.1).add(mx_noise_float(p.mul(3.1)).mul(0.14)).add(1));
        thin.assign(0.22);
        // The lamp inside, showing through the canvas.
        glow.assign(colour.mul(vec3(1, 0.56, 0.2)).mul(more.pow(1.6)).mul(signals.mid.mul(1.1).add(0.85)).mul(mix(1.0, 0.25, day)).mul(select(behind, float(0.4), float(1))));
      }).ElseIf(is('wood'), () => {
        const grain = mx_noise_float(p.mul(vec3(17, 3.6, 17))).mul(0.4).add(mx_noise_float(p.mul(vec3(41, 9, 41))).mul(0.25)).add(1);
        colour.mulAssign(grain.max(0.2));
      }).ElseIf(is('metal'), () => {
        gloss.assign(0.55);
        // Enamel, chipped here and there.
        colour.mulAssign(smoothstep(0.62, 0.68, mx_noise_float(p.mul(15))).oneMinus().mul(0.8).add(0.2));
      }).ElseIf(is('sweet'), () => {
        // Browning from the end nearest the heat, in blotches, then blistering black.
        const done = toast.mul(1.25).add(more.mul(0.35)).add(mx_noise_float(p.mul(16)).mul(0.13)).sub(0.32).toVar();
        colour.assign(mix(mix(mix(colour, vec3(0.82, 0.5, 0.2), smoothstep(0, 0.35, done)), vec3(0.32, 0.12, 0.035), smoothstep(0.3, 0.62, done)), vec3(0.03, 0.022, 0.02), smoothstep(0.66, 0.92, done)));
        thin.assign(0.45);
      }).ElseIf(is('coals'), () => {
        const crack = mx_noise_float(p.mul(11)).abs();
        const live = smoothstep(0.35, 0.95, more).mul(smoothstep(0.02, 0.24, crack).oneMinus().mul(0.85).add(0.22)).mul(mx_noise_float(vec3(p.x.mul(5), lights.runs.mul(1.3), p.z.mul(5))).mul(0.5).add(0.75));
        glow.assign(vec3(1, 0.17, 0.022).mul(live).mul(lights.fire.mul(1.6).add(1.6)));
      }).ElseIf(is('stone'), () => {
        colour.mulAssign(mx_noise_float(p.mul(9)).mul(0.35).add(mx_noise_float(p.mul(27)).mul(0.25)).add(1));
      }).ElseIf(is('lamp'), () => {
        glow.assign(vec3(1, 0.62, 0.26).mul(signals.mid.mul(2.5).add(3)));
      });
      const way = toFire(p).toVar();
      const facing = dot(n, way).toVar();
      const front = mix(facing.max(0), facing.abs().mul(0.55).add(0.45), thin);
      const fire = fireNear(p).mul(shadows.past(p.add(n.mul(0.03)))).toVar();
      const light = skyOn(p, n).add(fire.mul(front.add(0.03))).add(lamplight(p, n).mul(lamped));
      const lit = colour.mul(light).add(glow).toVar();
      // The fire in what is polished.
      const bounce = reflect(toEye.negate(), n);
      lit.addAssign(fire.mul(dot(bounce, way).max(0).pow(28)).mul(gloss).mul(0.5));
      // Boughs between us and the sun light up at their edges.
      lit.addAssign(sunColour.mul(max(dot(toEye.negate(), normalize(sunAt.sub(p))), 0).pow(7)).mul(thin).mul(sunSeen(p)).mul(colour).mul(5).mul(sunny.shines).mul(day.oneMinus()));
      return finished(lit);
    })(), new MeshBasicNodeMaterial({ side: 2 }));

    put(boulderField(), Fn(() => {
      const f = unwrapped(p).toVar();
      const rough = mx_noise_float(p.mul(3.7)).toVar();
      const fine = mx_noise_float(p.mul(13)).toVar();
      const n = normalize(normalize(normalWorld).add(vec3(fine, mx_noise_float(p.mul(13).add(9)), mx_noise_float(p.mul(13).add(21))).mul(0.2))).toVar();
      const bare = mix(mix(vec3(0.06, 0.066, 0.07), vec3(0.2, 0.2, 0.19), smoothstep(-0.5, 0.6, rough.add(fine.mul(0.5)))), vec3(0.66, 0.64, 0.6), day.mul(0.6));
      const moss = smoothstep(0.35, 0.75, dot(normalize(normalWorld), upOver(f.x, f.z)).add(rough.mul(0.45)));
      return finished(shone({ p, n, colour: mix(bare, turfAt(f).mul(1.15), moss.mul(0.8)), f }));
    })());

    // The lanterns: paper globes, each as bright as its band.
    const globe = geometryOf(lanternPiece());
    const papers = new InstancedBufferGeometry();
    for (const name of ['position', 'normal', 'stuff']) papers.setAttribute(name, globe.getAttribute(name));
    papers.setAttribute('number', new InstancedBufferAttribute(Float32Array.from({ length: LANTERNS }, (_, n) => n), 1));
    papers.instanceCount = LANTERNS;
    const number = attribute('number', 'float');
    const hung = lights.lanterns.element(number.toInt());
    // It hangs from its world's own up, and swings a little.
    const lampUp = normalize(hung.xyz.add(vec3(0, RADIUS, 0)));
    const lampSide = normalize(lampUp.cross(vec3(0, 0, 1)));
    const lampNear = lampSide.cross(lampUp);
    const swing = sin(time.mul(1.7).add(number.mul(2.4))).mul(0.05).mul(positionGeometry.y.sub(0.3));
    const lamp = new MeshBasicNodeMaterial({ side: 2 });
    lamp.positionNode = hung.xyz.add(lampSide.mul(positionGeometry.x.add(swing))).add(lampUp.mul(positionGeometry.y)).add(lampNear.mul(positionGeometry.z));
    const vNumber = varying(number);
    const vLit = varying(hung.w);
    const vAt = varying(positionGeometry);
    put(papers, Fn(() => {
      const own = lampColour(vNumber).toVar();
      const ribs = abs(fract(vAt.y.add(0.165).mul(18.2)).sub(0.5)).mul(2);
      const n = normalize(vec3(vAt.x, 0, vAt.z).add(vec3(0, 0, 1e-4))).toVar();
      const lit = skyOn(p, n).add(fireNear(p).mul(dot(n, toFire(p)).max(0).mul(0.7).add(0.1)));
      // By day, when a light palette may be all greys, each has a paint of its own, from red round
      // to blue.
      const t = vNumber.div(LANTERNS - 1);
      const painted = mix(mix(mix(vec3(0.72, 0.12, 0.08), vec3(0.9, 0.46, 0.08), smoothstep(0, 0.35, t)), vec3(0.2, 0.5, 0.3), smoothstep(0.35, 0.7, t)), vec3(0.1, 0.3, 0.55), smoothstep(0.7, 1, t));
      own.assign(mix(own, painted, day.mul(0.8)));
      const sheet = mix(vec3(0.75, 0.68, 0.56), own, mix(0.5, 0.75, day)).mul(lit).mul(mix(0.2, 0.75, day));
      const pure = strong(own).toVar();
      const bulb = exp(vAt.y.add(0.03).mul(6.5).pow(2).negate()).mul(0.6).add(0.55).mul(mix(0.75, 1, ribs)).toVar();
      const on = smoothstep(0.03, 0.75, vLit).toVar();
      // Lit, it is laid over the film, which would wash the colour out of it; only the loudest
      // go pale at the heart.
      const shining = mix(pure, vec3(1, 0.95, 0.84), smoothstep(0.5, 1.7, vLit).mul(bulb).mul(0.7)).mul(bulb).mul(mix(0.4, 1.1, on)).min(1);
      return mix(finished(select(is('lamp'), sheet, vec3(0.03).mul(lit))), shining, select(is('lamp'), on.mul(0.92), float(0)));
    })(), lamp);

    // The light in the air round each, wider the louder.
    const haloes = new InstancedBufferGeometry();
    const card = new PlaneGeometry(2, 2);
    haloes.index = card.index;
    haloes.setAttribute('position', card.getAttribute('position'));
    haloes.setAttribute('number', papers.getAttribute('number'));
    haloes.instanceCount = LANTERNS;
    const halo = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending });
    const toLamp = normalize(eye.sub(hung.xyz));
    const cardSide = normalize(vec3(toLamp.z, 0, toLamp.x.negate()));
    const spread = hung.w.min(2).mul(0.42).add(0.42);
    halo.positionNode = hung.xyz.add(toLamp.mul(0.3)).add(cardSide.mul(positionGeometry.x).add(toLamp.cross(cardSide).mul(positionGeometry.y)).mul(spread));
    const outward = length(positionGeometry.xy);
    put(haloes, varying(strong(lampColour(number)).mul(smoothstep(0.12, 1.3, hung.w))).mul(exp(outward.mul(-3.6)).sub(0.027).max(0)).mul(mix(0.85, 0.3, day)), halo).renderOrder = 5;

    // ---- the sky and the fire --------------------------------------------------------

    const sky = campSky(s);
    const fire = campFire(s);
    for (const object of [...sky.objects, ...fire.objects]) group.add(object);

    return {
      colour: sky.along(s.ray),
      object: group,
      ridge: {
        apron: APRON,
        ebb: EBB,
        // The rows, wrapped round the world.
        lay: wrapped,
        heath,
        // Only what the shadows need of the tables: the ground's heights, its slopes and hollows.
        survey: (sheet) => rays.survey(sheet).slice(0, 3),
        light: { direction: new Vector3(0, 0.5, -0.8), colour: new Color(1, 1, 1) },
      },
      frame(tick) {
        rays.follow({ apron: APRON });
        carryOn(tick, s.ridge);
        shadows.draw(tick.renderer);
        sky.frame(now);
        fire.show(thrown);
      },
      dispose() {
        shadows.dispose();
        sky.dispose();
        fire.dispose();
        globe.dispose();
        for (const thing of made) thing.dispose();
      },
    };
  },
};
