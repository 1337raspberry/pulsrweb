// The light and the air of the bridge in the fog (scene/haar.js): what each run of lamps, the
// lights that race down the span and the passing train throw into the fog, on the steel and
// on the water, and how thick the fog is. Every light is a straight length of lamps, so what
// it gives a point, or adds to a ray that goes by it, is worked out from the nearest point of
// that length, with nothing sampled and so no noise.
import { Vector4 } from 'three/webgpu';
import { Fn, If, Loop, atan, clamp, cameraPosition, dot, exp, float, floor, int, length, log, max, min, mix, normalize, positionWorld, rtt, screenUV, smoothstep, uniform, uniformArray, uv, vec2, vec3, vec4 } from 'three/tsl';
import { rayThrough } from './camera.js';
import { ALONG, BANDS, HALF_FOOT, MIDDLE, NEAR_ARM, PIER_PROFILE, RAILS, RUN_AT, TOWERS, faceAt, runs, worldAt } from './cantilever.js';
import { mx_noise_float } from './noise.js';

// Where the lights are listed: a run for each band, then one for each of the last four
// beats, then the train, then the floodlight on the nearest pier, then the buoy.
const RACERS = 4;
const TRAIN = BANDS + RACERS;
const FLOOD = TRAIN + 1;
const BUOY = FLOOD + 1;
const LIGHTS = BUOY + 1;

// A band's lamps: how fast they rise and fall to its level, in seconds; how long the lamp at
// the highest it has been hangs there, and how fast that then falls, in runs a second. The
// outermost of the row are left out, where its ends are eased down; the level that fills a run.
const RISE = 0.018;
const FALL = 0.22;
const HANGS = 0.45;
const DROPS = 0.55;
const HEARD = [0.07, 0.93];
const FULL = 0.8;
// The lights a beat sends down the span: how fast, in world units a second, how long a
// stretch is alight behind the first, and how soon they die, in seconds.
export const RACE = { fast: 175, long: 16, dies: 1.5 };
// The train: how often one comes, in seconds, how fast it goes, how long it is, and how far
// into the first of those times the first one comes.
export const TRAIN_RUN = { every: 40, fast: 27, coaches: 6, coach: 15.6, first: 34 };
export const TRAIN_LONG = TRAIN_RUN.coaches * TRAIN_RUN.coach;

// The floodlights that stand in a row on the nearest pier, in the bridge's own axes.
const FLOODS = [-2.6, -0.9, 0.8, 2.5].map((s) => [NEAR_ARM[0] + s, PIER_PROFILE[6][1] + 0.5, HALF_FOOT + 4.6]);

// The fog: how much of the light each world unit of it takes at its thinnest and its
// thickest, and how soon it opens and closes, in seconds.
const THIN = 0.0027;
const THICK = 0.024;
const OPENS = 0.5;
const CLOSES = 2.6;
// How much of the light that a lamp gives out the fog throws back at the eye, and how far
// from the lamp that is halved.
const SCATTERS = 0.42;
const HALO = 1.1;
// How soon a light falls away over a face: the more, the less of it gets far.
const REACHES = 0.03;

// The buoy off to the side: where it lies (x, z), how high its lamp is over the water, and how
// long its flash takes to die, in seconds. It flashes on the first beat of every four, and
// when there has been no beat for the second of `waits`, once in that time.
export const BUOY_AT = [10.8, -13];
export const BUOY_LAMP = 4.35;
const FLASH = { dies: 0.42, waits: 5 };
// How it rides: how far the treble end of the ridge lifts it, in world units, and leans it, in
// radians; how fast it rocks of itself, in radians a second, and how soon that is damped; and
// the least it rocks in a calm.
const RIDES = { from: 0.62, to: 0.9, lift: 1.1, lean: 0.55, rocks: 2.3, damped: 0.7, calm: 0.045 };
// Its light is red by what it is for, and not the palette's: the mark of one side of a channel.
const RED = [1, 0.09, 0.05];

// Sodium light, by its nature and not the palette's: the deep yellow of the street lamps
// that lit such places.
const SODIUM = [1, 0.46, 0.09];

// The ridge's rows are eased down towards their two ends (see ridge/ridge.js), which would
// leave the bass, the nearest and largest of the lamps, dark. How many times its level a
// point `along` the row, 0 to 1, stands for without that.
const MOST_UNTAPERED = 5;
export const untapered = (along, { edgeTaper = 0, span = 1 } = {}) => {
  const over = Math.min(Math.max(span, 0.05), 1);
  const within = Math.min(Math.max((along - (1 - over) / 2) / over, 0), 1);
  const fromEdge = Math.min(within, 1 - within);
  if (fromEdge >= edgeTaper) return 1;
  return Math.min(1 / Math.max(0.5 - 0.5 * Math.cos((Math.PI * fromEdge) / edgeTaper), 1e-3), MOST_UNTAPERED);
};

const ease = (from, to, x) => {
  const t = Math.min(Math.max((x - from) / (to - from), 0), 1);
  return t * t * (3 - 2 * t);
};

export function createLight(s, { eye }) {
  const hung = runs(eye);
  // Each light: where it starts and how much of its length is lit; which way it goes and how
  // bright it is; and its colour.
  const starts = Array.from({ length: LIGHTS }, () => new Vector4(0, -500, 0, 0.1));
  const ways = Array.from({ length: LIGHTS }, () => new Vector4(0, 1, 0, 0));
  hung.forEach(({ from, way }, n) => {
    starts[n].set(...from, 0.1);
    ways[n].set(...way, 0);
  });
  const floods = FLOODS.map(worldAt);
  const row = floods[floods.length - 1].map((x, i) => x - floods[0][i]);
  const wide = Math.hypot(...row);
  starts[FLOOD].set(...floods[0], wide);
  ways[FLOOD].set(...row.map((x) => x / wide), 0);
  const flood = uniform(0);
  const start = uniformArray(starts, 'vec4');
  const going = uniformArray(ways, 'vec4');
  // How high each band's lamps are lit, 0 to 1 of the run, and where its highest hangs.
  const levels = new Float32Array(BANDS);
  const tops = new Float32Array(BANDS);
  const hanging = new Float32Array(BANDS);
  const lit = uniformArray(Array.from({ length: BANDS }, () => new Vector4()), 'vec4');
  const fog = uniform(THICK);
  const trainAt = uniform(-1000);
  let movedAt = null;

  // Sodium, and the palette's own lamp: its last colour, all but white by night.
  const sodium = vec3(...SODIUM);
  const second = mix(mix(s.stops[2], vec3(1), 0.35), s.stops[2].mul(0.8), s.light);
  const hueOf = (i) => mix(lampOf(i), vec3(...RED), float(i.equal(BUOY)));
  const lampOf = (i) => mix(mix(second, vec3(1, 0.78, 0.45), float(i.greaterThanEqual(TRAIN))), sodium, float(i.lessThan(BANDS).or(i.equal(FLOOD))));

  // ---- the air -----------------------------------------------------------------------

  // The fog's own colour along the direction `d`: cold blue-grey before the dawn, a little
  // paler low down on the side where the day will come; by day white, all but.
  const DAWN = normalize(vec3(0.62, 0.06, -0.78));
  const airAlong = (d) => {
    const cold = mix(vec3(dot(s.stops[0], vec3(0.33))), s.stops[0], 0.55);
    const night = s.background.mul(0.55).add(cold.mul(vec3(0.085, 0.1, 0.115)));
    const up = max(d.y, 0);
    const toDawn = max(dot(d, DAWN), 0);
    const dark = night.mul(exp(up.mul(-2.1)).mul(0.85).add(0.15)).mul(toDawn.pow(6).mul(2.3).add(0.72));
    const day = mix(s.background, vec3(0.8, 0.86, 0.9), 0.28).mul(mix(0.9, 1, smoothstep(-0.05, 0.5, d.y))).mul(toDawn.pow(4).mul(0.08).add(0.94));
    return mix(dark, day, s.light);
  };

  // How much of the light comes through from the world point `p` to the eye: the fog lies
  // thicker on the water, and drifts by in banks.
  const through = (p) => {
    const away = p.sub(cameraPosition);
    const far = length(away);
    const drift = vec3(s.time.mul(1.9), 0, s.time.mul(0.7));
    const at = (t) => {
      const q = cameraPosition.add(away.mul(t)).add(drift);
      return mx_noise_float(q.mul(vec3(0.014, 0.03, 0.014)));
    };
    const banks = at(0.35).add(at(0.8).mul(0.8)).mul(0.95).add(1).max(0.12);
    const low = exp(max(p.y, 0).mul(-0.03)).mul(0.55).add(0.72);
    return exp(far.mul(fog).mul(banks).mul(low).negate());
  };

  // ---- the lights --------------------------------------------------------------------

  // The point of light `i` nearest the ray from `o` along `d`, let to run on past its ends by
  // `over` for each unit of the ray: how far along the ray that is, and how far off it.
  const passing = (o, d, i, over = 0) => {
    const a = start.element(i).toVar();
    const v = going.element(i).toVar();
    const w = o.sub(a.xyz).toVar();
    const b = dot(d, v.xyz).toVar();
    const e = dot(v.xyz, w).toVar();
    const t = dot(d, w).negate().add(b.mul(e)).div(max(b.mul(b).oneMinus(), 1e-3)).toVar();
    const more = max(t, 0).mul(over);
    const u = clamp(e.add(b.mul(t)), more.negate(), a.w.add(more));
    const q = v.xyz.mul(u).sub(w).toVar();
    t.assign(max(dot(q, d), 0));
    return { t, off: length(d.mul(t).sub(q)).toVar(), long: a.w, bright: v.w, more };
  };

  // What the fog lit by the lamps adds along each ray from the eye, and how far off that
  // light is, on the whole: a small picture, drawn once a frame, that everything reads.
  const shed = Fn(() => {
    const d = rayThrough(uv(), s.camera).toVar();
    const o = s.camera.position;
    const sum = vec3(0).toVar();
    const weight = float(1e-4).toVar();
    const away = float(0).toVar();
    Loop({ start: int(0), end: int(LIGHTS), type: 'int', condition: '<' }, ({ i }) => {
      If(going.element(i).w.greaterThan(0.002), () => {
        const { t, off, bright } = passing(o, d, i);
        const part = bright.mul(SCATTERS * HALO).div(off.add(HALO)).mul(exp(off.mul(fog.mul(3).add(0.035)).add(t.mul(fog)).negate())).mul(smoothstep(0, 9, t)).toVar();
        sum.addAssign(hueOf(i).mul(part));
        weight.addAssign(part);
        away.addAssign(part.mul(t));
      });
    });
    // Thick fog throws back more of it.
    return vec4(sum.mul(fog.mul(75).add(0.3)), away.div(weight));
  });
  const glow = rtt(shed(), null, null, { resolutionScale: 0.25, depthBuffer: false });
  const glowHere = () => glow.sample(vec2(screenUV.x, screenUV.y.oneMinus()));

  // `base` with the light `more` thrown over it: added by night, and by day, where the fog is
  // white already, the lamps' colour stained into it.
  const thrown = (base, more) => {
    const most = max(more.r, max(more.g, more.b));
    return mix(base.add(more), base.mul(exp(more.sub(most).mul(0.9))), s.light);
  };

  // Eases what is over the screen's brightest back under it, keeping its colour.
  const shoulder = (colour) => {
    const most = max(colour.r, max(colour.g, colour.b));
    return colour.mul(most.lessThan(0.6).select(1, most.sub(0.6).div(0.9).negate().exp().oneMinus().mul(0.62).add(0.6).div(most.max(1e-3))));
  };

  // `colour` at the world point `p`, as it is seen through the fog and its lights.
  const inFog = (colour, p = positionWorld) => {
    const away = p.sub(cameraPosition);
    const far = length(away);
    const held = glowHere().toVar();
    const before = atan(far.sub(held.a).div(13)).div(Math.PI).add(0.5);
    const seen = mix(airAlong(away.div(far)), colour, through(p));
    return shoulder(thrown(seen, held.rgb.mul(before)));
  };
  // The fog with nothing in it, along `d`.
  const openFog = (d) => shoulder(thrown(airAlong(d), glowHere().rgb));

  // What the lamps shed on a face at the world point `p` that looks along `n`: `matt`, and
  // `sheen`, their gleam on it seen along `bounce`, for a finish of the tightness `tight`.
  // Without `bounce` there is no `sheen` to be had. Only the runs near enough to count are
  // looked at.
  const shedOn = (p, n, bounce = null, tight = null) => {
    const matt = vec3(0).toVar();
    const sheen = vec3(0).toVar();
    const spread = p.xz.sub(vec2(...MIDDLE));
    const along = dot(spread, vec2(...ALONG));
    const near = floor(log(max(along.sub(RUN_AT.first), 0).mul(RUN_AT.grows).add(1)).div(RUN_AT.rate)).toVar();
    const add = (i) => {
      const a = start.element(i).toVar();
      const v = going.element(i).toVar();
      If(v.w.greaterThan(0.002), () => {
        const w = p.sub(a.xyz).toVar();
        const to = v.xyz.mul(clamp(dot(v.xyz, w), 0, a.w)).sub(w).toVar();
        const r = max(length(to), 0.4).toVar();
        const facing = dot(n, to).div(r).mul(0.75).add(0.25).max(0);
        const strong = hueOf(i).mul(v.w).div(r.mul(r.mul(REACHES).add(1))).toVar();
        matt.addAssign(strong.mul(facing));
        if (!bounce) return;
        const { t, off } = passing(p, bounce, i);
        const wide = off.div(max(t, 0.3)).mul(tight);
        sheen.addAssign(strong.mul(exp(wide.mul(wide).negate())).mul(smoothstep(0, 0.2, t)));
      });
    };
    Loop({ start: int(-1), end: int(3), type: 'int', condition: '<' }, ({ i: n4 }) => {
      const i = int(near).add(n4).toVar();
      If(i.greaterThanEqual(0).and(i.lessThan(BANDS)), () => { add(i); });
    });
    Loop({ start: int(BANDS), end: int(LIGHTS), type: 'int', condition: '<', name: 'racer' }, ({ racer }) => { add(racer); });
    return { matt: matt.mul(2.1), sheen: sheen.mul(2.4) };
  };

  // The lamps as the water shows them along `d` from the world point `o`: long streaks, drawn
  // out up and down the further off they are, as every small wave between turns one of them
  // to the eye. `rough` is how far the water spreads them.
  const mirrored = Fn(([o, d, rough, count]) => {
    const sum = vec3(0).toVar();
    const come = length(o.sub(cameraPosition)).toVar();
    Loop({ start: int(0), end: count, type: 'int', condition: '<' }, ({ i }) => {
      If(going.element(i).w.greaterThan(0.002), () => {
        const { t, off, long, bright, more } = passing(o, d, i, 0.16);
        const wide = t.mul(rough).add(0.3).toVar();
        const core = exp(off.div(wide).pow(2).negate()).mul(min(float(0.75).div(wide), 1.5)).mul(4.2);
        const halo = float(0.42).div(off.add(1.2)).mul(exp(off.mul(-0.05)));
        // The floodlight looks up at the steel, so less of it falls on the water.
        const thin = long.add(2).div(long.add(2).add(more.mul(0.7))).mul(i.equal(FLOOD).select(0.45, 1));
        sum.addAssign(hueOf(i).mul(bright).mul(core.mul(thin).add(halo)).mul(1.9).mul(exp(t.add(come).mul(fog).negate())).mul(smoothstep(0, 1.5, t)));
      });
    });
    return sum;
  }).setLayout({ name: 'lampsInWater', type: 'vec3', inputs: [{ name: 'o', type: 'vec3' }, { name: 'd', type: 'vec3' }, { name: 'rough', type: 'float' }, { name: 'count', type: 'int' }] });

  // How bright the lamps about the place `along` the bridge are, for steel seen only in the
  // water.
  const lampsAbout = (along) => {
    const k = clamp(log(max(along.sub(RUN_AT.first), 0).mul(RUN_AT.grows).add(1)).div(RUN_AT.rate), 0, BANDS - 1);
    return mix(lit.element(int(floor(k))).z, lit.element(min(int(floor(k)).add(1), BANDS - 1)).z, k.fract());
  };

  // How bright the lamps of the band at `along` the ridge's row, 0 to 1, are, so that a wave
  // and the run of lamps that stand for the same sound light together.
  const lampsFor = (along) => {
    const k = clamp(along.sub(HEARD[0]).div(HEARD[1] - HEARD[0]).mul(BANDS).sub(0.5), 0, BANDS - 1).toVar();
    return mix(lit.element(int(floor(k))).z, lit.element(min(int(floor(k)).add(1), BANDS - 1)).z, k.fract());
  };

  // ---- the music ---------------------------------------------------------------------

  // How the buoy rides, for its mesh: how far it is lifted and how far it leans, along x and z.
  const riding = { lift: 0, x: 0, z: 0 };
  const flash = uniform(0);
  const rock = { x: 0, z: 0 };
  let beats = -1;
  let flashed = 0;
  function ride(tick, data, points) {
    let swell = 0;
    const [a, b] = [RIDES.from, RIDES.to].map((x) => Math.floor(x * points));
    for (let i = a; i < b; i++) swell = Math.max(swell, data[i]);
    const t = tick.seconds;
    const dt = Math.min(tick.dt, 1 / 30);
    riding.lift += (swell * RIDES.lift + Math.sin(t * 0.9) * 0.12 - riding.lift) * (1 - Math.exp(-dt / 0.22));
    // A weight on a spring, pushed by the swell.
    for (const [axis, push] of [['x', Math.sin(t * 1.27) * RIDES.calm - swell * RIDES.lean * 0.6], ['z', Math.sin(t * 0.83 + 1) * RIDES.calm + swell * RIDES.lean]]) {
      rock[axis] += ((push - riding[axis]) * RIDES.rocks ** 2 - rock[axis] / RIDES.damped) * dt;
      riding[axis] += rock[axis] * dt;
    }
    const count = Math.round(s.signals.beats.value);
    if ((count !== beats && count % 4 === 1) || t - flashed > FLASH.waits) {
      flash.value = 1;
      flashed = t;
    } else flash.value *= Math.exp(-tick.dt / FLASH.dies);
    beats = count;
    const [x, z] = BUOY_AT;
    starts[BUOY].set(x - Math.sin(riding.z) * BUOY_LAMP, riding.lift + BUOY_LAMP, z + Math.sin(riding.x) * BUOY_LAMP, 0.2);
    ways[BUOY].w = flash.value < 0.01 ? 0 : flash.value * 1.5;
  }

  // Where the train's front is along the bridge, or null between one and the next.
  const trainNow = (seconds) => {
    const gone = (seconds + TRAIN_RUN.first) % TRAIN_RUN.every;
    const at = -90 + gone * TRAIN_RUN.fast;
    return at - TRAIN_LONG > TOWERS[2] ? null : at;
  };

  function frame(tick) {
    if (movedAt === tick.seconds) return;
    const first = movedAt === null;
    movedAt = tick.seconds;
    const { data } = s.ridge.texture.image;
    const { points } = s.ridge;
    const signals = s.signals;
    const beat = signals.beat.value;
    let loud = 0;
    for (let n = 0; n < BANDS; n++) {
      const [a, b] = [n, n + 1].map((x) => Math.floor((HEARD[0] + (HEARD[1] - HEARD[0]) * (x / BANDS)) * points));
      let most = 0;
      for (let i = a; i < Math.max(b, a + 1); i++) most = Math.max(most, data[i]);
      const want = Math.min((most * untapered((HEARD[0] + (HEARD[1] - HEARD[0]) * ((n + 0.5) / BANDS)), tick.values)) / FULL, 1);
      levels[n] += (want - levels[n]) * (1 - Math.exp(-tick.dt / (want > levels[n] ? RISE : FALL)));
      if (levels[n] >= tops[n]) {
        tops[n] = levels[n];
        hanging[n] = HANGS;
      } else if ((hanging[n] -= tick.dt) < 0) tops[n] = Math.max(levels[n], tops[n] - DROPS * tick.dt);
      loud += levels[n] / BANDS;
      // The bass end is lifted by the beat itself.
      const bright = levels[n] * (0.85 + 1.1 * beat * Math.exp(-n / 5));
      lit.array[n].set(levels[n], tops[n], bright, 0);
      starts[n].w = Math.max(levels[n] * hung[n].long, 0.1);
      ways[n].w = bright < 0.02 ? 0 : bright;
    }
    // The lights running down the span.
    signals.pings.value.toArray().forEach((ago, n) => {
      const at = faceRace(ago);
      const dying = Math.exp(-ago / RACE.dies) * ease(0, 0.03, ago);
      starts[BANDS + n].set(...at.from, at.long);
      ways[BANDS + n].set(...at.way, dying < 0.01 || !at.long ? 0 : dying * 1.5);
    });
    ride(tick, data, points);
    // The train.
    const front = trainNow(tick.seconds);
    trainAt.value = front ?? -1000;
    if (front === null) ways[TRAIN].w = 0;
    else {
      starts[TRAIN].set(...worldAt([front - TRAIN_LONG, RAILS + 2.1, 3]), TRAIN_LONG);
      ways[TRAIN].set(ALONG[0], 0, ALONG[1], 0.45 + loud * 0.9);
    }
    // The floodlight at the tower's foot, which burns low and leaps with every beat.
    flood.value += (0.22 * Math.min(loud * 4, 1) + 2.6 * beat - flood.value) * (1 - Math.exp(-tick.dt / (beat > 0.5 ? 0.012 : 0.09)));
    ways[FLOOD].w = flood.value < 0.01 ? 0 : flood.value;
    // The fog opens as the music fills, at once on a drop, and closes slowly after it.
    const full = Math.max(ease(0.12, 0.8, signals.energy.value * 0.75 + signals.level.value * 0.35), signals.drop.value);
    const want = THICK * (THIN / THICK) ** full;
    fog.value = first ? want : fog.value * (want / fog.value) ** (1 - Math.exp(-tick.dt / (want < fog.value ? OPENS : CLOSES)));
  }

  // Where the light that a beat sent `ago` seconds ago is: a length of the great tube.
  function faceRace(ago) {
    const front = Math.min(RUN_AT.first + ago * RACE.fast, TOWERS[1]);
    const back = Math.max(front - RACE.long, RUN_AT.first - 2);
    const point = (at) => {
      const { foot } = faceAt(at);
      return worldAt([at, foot[0] + 1.2, foot[1] + 1.8]);
    };
    const [a, b] = [point(back), point(front)];
    const way = b.map((x, i) => x - a[i]);
    const long = Math.hypot(...way);
    return { from: a, way: long > 1e-3 ? way.map((x) => x / long) : [0, 1, 0], long: front >= TOWERS[1] ? 0 : long };
  }

  return {
    hung, floods, flood, float: riding, flash, buoyAt: start.element(BUOY).xyz, red: vec3(...RED), lampsFor, lit, fog, behind: () => glowHere().rgb, trainAt, sodium, second, airAlong, through, inFog, openFog, thrown, shoulder, shedOn,
    // With `bridge`, only the lights that are on it.
    mirrored: (o, d, rough, bridge = false) => mirrored(o, d, rough, int(bridge ? BUOY : LIGHTS)), lampsAbout, frame,
    dispose: () => glow.dispose(),
  };
}
