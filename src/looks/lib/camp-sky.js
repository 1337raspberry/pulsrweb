// What is over the camp: a clear night of stars, a sun close enough to feel, the little planets
// that go round it, each a thing of its own, and the ring of light that runs out from the sun
// when it goes. On a light palette it is a day in a picture book instead: a paper sky, and the
// sun and planets laid on it in flat paint.
import { AdditiveBlending, BufferAttribute, BufferGeometry, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshBasicNodeMaterial, PlaneGeometry, SphereGeometry } from 'three/webgpu';
import { Fn, If, abs, acos, atan, attribute, clamp, cos, cross, dot, exp, float, floor, fract, fwidth, length, max, mix, normalize, positionGeometry, positionWorld, screenCoordinate, select, sin, smoothstep, uniform, varying, vec2, vec3, vec4 } from 'three/tsl';
import { dither, hash21 } from './backdrop-kit.js';
import { BLUE, blastOn, lights, sunAt, sunColour, sunSeen } from './camp-light.js';
import { shellPieces } from './camp-models.js';
import { onFilm } from './hall.js';
import { mx_fractal_noise_float, mx_noise_float } from './noise.js';
import { PLANE, PLANETS, SUN_RADIUS } from './orrery.js';
import { randomFrom } from './random.js';

const STARS = 7000;
// The way square to the band of far stars, which crosses the sky behind the hills and rises to
// the left.
const BAND = (() => {
  const v = [-0.52, -0.78, -0.3];
  const size = Math.hypot(...v);
  return v.map((n) => n / size);
})();
// The planets' rings: from and to, in the planet's radii, and which way they are tipped.
const RINGS = [1.32, 2.25];
const RING_UP = (() => {
  const v = [0.34, 0.86, 0.38];
  const size = Math.hypot(...v);
  return v.map((n) => n / size);
})();
const RINGED = PLANETS.findIndex((planet) => planet.name === 'ringed');
const SHELL = PLANETS.findIndex((planet) => planet.name === 'shell');
const ROUND = PLANETS.map((planet, i) => ({ ...planet, i })).filter((planet) => planet.i !== SHELL);
// The colour of the air round each.
const AIRS = { cinder: [0.5, 0.12, 0.04], shell: [0.6, 0.4, 0.3], elder: [1, 0.45, 0.3], younger: [0.35, 0.75, 1], ringed: [1, 0.72, 0.42], storm: [0.3, 0.85, 0.95] };
// How bright the sun is on a planet.
const SUNLIGHT = 3.4;
// How far the ring of light runs before it is lost, in world units.
const BLAST_WIDE = 200;

// The cracked planet's plates, made once: they are the same every time.
let broken = null;

export function campSky(s) {
  const { time, signals, light: day, stops, background } = s;
  const eye = s.camera.position;
  const { sun } = lights;
  const made = [];
  const objects = [];
  const put = (geometry, material, order = 0) => {
    const mesh = new Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    made.push(geometry, material);
    objects.push(mesh);
    return mesh;
  };
  const finished = (light) => onFilm(light).add(dither());

  // Paper: how rough it is under the paint at this pixel, about 0.
  const paper = mx_noise_float(screenCoordinate.xy.mul(0.21)).mul(0.5).add(mx_noise_float(screenCoordinate.xy.mul(0.047)).mul(0.5));
  // Paint laid on in flat tones: `lit` from 0 to 1 in three steps, their edges a little ragged.
  const inTones = (lit) => {
    const x = lit.add(paper.mul(0.07));
    return smoothstep(0.1, 0.16, x).mul(0.45).add(smoothstep(0.46, 0.52, x).mul(0.33)).add(smoothstep(0.8, 0.86, x).mul(0.22));
  };

  // ---- the night, or the paper -------------------------------------------------------

  const teal = mix(stops[0], vec3(0.02, 0.32, 0.36), 0.5);
  // Only the one of the two that is on is worked out.
  const along = (way) => Fn(() => {
    const d = vec3(way).toVar();
    const seen = vec3(0).toVar();
    const toSun = normalize(sunAt.sub(eye));
    const about = max(dot(d, toSun), 0).toVar();
    const off = acos(clamp(about, 0, 0.99999)).sub(sun.size.mul(SUN_RADIUS / 100)).max(0).toVar();
    If(day.lessThan(0.5), () => {
      // The night: near black overhead, blue and then teal low down.
      const low = smoothstep(-0.22, 0.62, d.y).oneMinus().toVar();
      const deep = mix(vec3(0.0035, 0.006, 0.016), mix(vec3(0.012, 0.03, 0.07), teal.mul(0.15), low.mul(0.75)), low);
      // A band of far stars, seen as a mist with dark lanes in it, and clouds of the palette's own
      // colours lying along it.
      const across = dot(d, vec3(...BAND)).toVar();
      const dust = mx_fractal_noise_float(d.mul(3.1).add(4), 4, 2.2, 0.55).toVar();
      const wisps = mx_fractal_noise_float(d.mul(7.3).add(vec3(dust.mul(1.6), 3, dust)), 4, 2.1, 0.55).toVar();
      const band = exp(across.sub(dust.mul(0.13)).div(0.15).pow(2).negate()).toVar();
      const lanes = smoothstep(0.02, 0.3, abs(across.sub(dust.mul(0.2)).add(wisps.mul(0.13))).mul(2.4).add(wisps.mul(0.3))).toVar();
      const mist = mix(vec3(0.4, 0.62, 0.9), vec3(1, 0.82, 0.7), exp(across.div(0.07).pow(2).negate())).mul(band.mul(band)).mul(wisps.mul(0.7).add(0.62).max(0)).mul(lanes.mul(0.4).add(0.6)).mul(0.26);
      const near = exp(across.div(0.42).pow(2).negate());
      const cloudy = smoothstep(-0.5, 0.75, dust.add(wisps.mul(0.4))).mul(near).toVar();
      const hue = smoothstep(-0.3, 0.3, mx_noise_float(d.mul(1.7).add(21)));
      const nebula = mix(mix(stops[0], vec3(0.02, 0.42, 0.62), 0.65), mix(stops[2], vec3(0.6, 0.04, 0.4), 0.78), hue).mul(cloudy.pow(1.6)).mul(0.3);
      const milk = mist.add(nebula).mul(signals.energy.mul(0.4).add(0.8));
      // The sun's light spread about it. As it thins it goes through rose to violet, as dusk does: an
      // orange let fall straight to dark is brown.
      const spin = atan(d.y.sub(toSun.y), d.x.sub(toSun.x));
      const rays = mx_noise_float(vec3(cos(spin).mul(2.2), sin(spin).mul(2.2), time.mul(0.05))).mul(0.5).add(mx_noise_float(vec3(cos(spin).mul(6.1), sin(spin).mul(6.1), time.mul(0.09).add(7))).mul(0.3)).add(0.8);
      const corona = vec3(1, 0.42, 0.1).mul(exp(off.mul(-30)).mul(0.95).mul(rays)).add(vec3(1, 0.17, 0.07).mul(exp(off.mul(-13)).mul(0.24).mul(rays.mul(0.5).add(0.5)))).add(vec3(0.42, 0.05, 0.3).mul(exp(off.mul(-5.5)).mul(0.05)));
      // Added over the film, which would wash a colour as strong as this out to grey.
      const warm = corona.mul(mix(vec3(1), vec3(1, 0.5, 0.6), sun.heat)).mul(sun.shines).mul(signals.level.mul(0.35).add(0.8));
      const hard = vec3(...BLUE).mul(exp(acos(clamp(about, 0, 0.99999)).mul(-13)).mul(2.6).add(exp(acos(clamp(about, 0, 0.99999)).mul(-3)).mul(0.16))).mul(sun.core);
      // The morning after: light coming up all along the sky, warm low down and towards the sun.
      const dawn = mix(mix(stops[2], vec3(1, 0.42, 0.36), 0.6).mul(0.34), teal.mul(0.3), smoothstep(-0.32, 0.12, d.y)).mul(about.mul(about).mul(0.9).add(0.2)).mul(sun.morning);
      seen.assign(finished(deep.mul(1.15).add(milk.mul(0.42)).add(hard).add(dawn)).add(warm.negate().exp().oneMinus()));
    }).Else(() => {

      // The day: the palette's paper, a wash of its first colour gathered overhead and at the edges
      // of a few flat clouds, warm about the sun.
      const wash = mx_fractal_noise_float(vec3(d.x.mul(1.7), d.y.mul(2.6), d.z.mul(1.7)), 3, 2.1, 0.5);
      const sheet = mix(background, mix(background, mix(stops[0], vec3(0.16, 0.5, 0.82), 0.85), 0.66), smoothstep(-0.3, 0.42, d.y.add(wash.mul(0.16))));
      const cloud = smoothstep(0.1, 0.13, mx_noise_float(vec3(d.x.mul(3.6).add(time.mul(0.006)), d.y.mul(11), d.z.mul(3.6))).sub(d.y.mul(0.35)).add(wash.mul(0.1)));
      const clouded = mix(sheet, mix(background, vec3(1), 0.65), cloud.mul(0.8));
      const ringed = smoothstep(0.0, 0.02, abs(fract(off.mul(9).sub(time.mul(0.08))).sub(0.5)).sub(0.36)).oneMinus().mul(exp(off.mul(-5))).mul(0.24);
      const sunny = mix(clouded, vec3(1, 0.72, 0.36), exp(off.mul(-5)).mul(0.42).add(ringed).mul(sun.shines).clamp(0, 1));
      const paled = mix(sunny, vec3(0.62, 0.84, 1), exp(off.mul(-3)).mul(sun.core).clamp(0, 0.8));
      seen.assign(paled.mul(paper.mul(0.035).add(1)).add(dither()));
    });
    return seen;
  })();

  // ---- the stars ---------------------------------------------------------------------

  const random = randomFrom(11);
  const spots = new Float32Array(STARS * 4);
  const kinds = new Float32Array(STARS * 2);
  for (let n = 0; n < STARS; n++) {
    let way = null;
    do {
      way = [random() * 2 - 1, random() * 2 - 1, random() * 2 - 1];
      const size = Math.hypot(...way);
      way = size > 1 || size < 0.05 ? null : way.map((x) => x / size);
      // Closer together along the band of dust.
      if (way && random() > 0.24 + 0.76 * Math.exp(-(((way[0] * BAND[0] + way[1] * BAND[1] + way[2] * BAND[2]) / 0.16) ** 2))) way = null;
    } while (!way);
    spots.set([...way, random() ** 7], n * 4);
    kinds.set([random(), random()], n * 2);
  }
  const quad = new PlaneGeometry(2, 2);
  const field = new InstancedBufferGeometry();
  field.index = quad.index;
  field.setAttribute('position', quad.getAttribute('position'));
  field.setAttribute('spot', new InstancedBufferAttribute(spots, 4));
  field.setAttribute('kind', new InstancedBufferAttribute(kinds, 2));
  field.instanceCount = STARS;
  const spot = attribute('spot', 'vec4');
  const kind = attribute('kind', 'vec2');
  const star = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending });
  const clip = s.camera.viewProjection.mul(vec4(eye.add(spot.xyz.mul(300)), 1));
  const pixels = spot.w.mul(2.1).add(0.85).mul(s.resolution.y.div(900).max(0.8));
  star.vertexNode = vec4(clip.xy.add(positionGeometry.xy.mul(pixels).mul(2).div(s.resolution).mul(clip.w)), clip.zw);
  const winks = sin(time.mul(kind.x.mul(3).add(1.2)).add(kind.y.mul(40))).mul(0.5).add(0.5).mul(signals.treble.mul(0.55).add(0.15)).oneMinus();
  const tone = mix(mix(vec3(1, 0.72, 0.5), vec3(1), smoothstep(0, 0.4, kind.y)), vec3(0.62, 0.82, 1), smoothstep(0.5, 1, kind.y));
  const bright = varying(tone.mul(spot.w.add(0.2).add(kind.x.mul(0.25))).mul(winks).mul(day.oneMinus()).mul(sun.morning.mul(0.6).oneMinus()));
  star.colorNode = bright.mul(smoothstep(0.15, 1, length(positionGeometry.xy)).oneMinus());
  put(field, star, -0.5);
  made.push(quad);

  // ---- the sun -----------------------------------------------------------------------

  const ball = new SphereGeometry(1, 96, 64);
  const blaze = new MeshBasicNodeMaterial();
  blaze.positionNode = positionGeometry.mul(sun.size.mul(SUN_RADIUS)).add(sunAt);
  blaze.colorNode = Fn(() => {
    const n = normalize(positionGeometry).toVar();
    const facing = max(dot(n, normalize(eye.sub(positionWorld))), 0).toVar();
    const slow = time.mul(0.05);
    const cells = mx_noise_float(n.mul(9).add(vec3(0, slow, slow.mul(2)))).mul(0.5).add(mx_noise_float(n.mul(21).sub(vec3(slow.mul(3), 0, slow))).mul(0.35)).toVar();
    const spotted = smoothstep(0.34, 0.6, mx_noise_float(n.mul(2.6).add(vec3(slow, 3, 0)))).mul(0.5);
    const hot = facing.pow(0.45).mul(0.72).add(0.34).add(cells.mul(0.3)).sub(spotted).toVar();
    // Its colour as it is seen, not filmed: it is what the eye takes for white here.
    const cool = mix(vec3(0.95, 0.3, 0.05), vec3(0.62, 0.06, 0.02), sun.heat);
    const bright = mix(vec3(1, 0.8, 0.45), vec3(1, 0.34, 0.09), sun.heat);
    const lit = mix(cool, bright, smoothstep(0.35, 1.15, hot)).mul(hot.mul(0.35).add(0.75)).mul(sun.shines).add(vec3(...BLUE).mul(2.4).mul(sun.core).mul(facing.mul(0.5).add(0.6))).min(1);
    // Painted: a flat warm disc with a paler middle.
    const flat = mix(vec3(0.95, 0.45, 0.16), vec3(1, 0.74, 0.36), inTones(facing.mul(1.05)));
    const painted = mix(mix(flat, vec3(0.86, 0.2, 0.1), sun.heat.mul(0.6)), vec3(0.8, 0.93, 1), sun.core.clamp(0, 1)).mul(paper.mul(0.05).add(1));
    return mix(lit.add(dither()), painted, day);
  })();
  put(ball, blaze);

  // ---- the planets -------------------------------------------------------------------

  // The sun's light on a planet at `p`, whose face is `n`: lit from the sun with a soft edge to
  // the night, shaded by the others, and with a little light on the far side.
  const lightOn = (p, n, wide, soft = 0.42) => {
    const sunward = normalize(sunAt.sub(p));
    const faces = dot(n, sunward);
    // Looked at from past its own ball, `wide` in radius, whose night comes on softly by itself.
    const seen = sunSeen(p.add(sunward.mul(wide.mul(2.1))));
    const lit = smoothstep(-soft, 1.05, faces).pow(1.35).mul(seen);
    return { lit, light: sunColour.mul(lit).mul(SUNLIGHT).mul(sun.shines).add(mix(teal, vec3(0.35, 0.5, 0.9), 0.55).mul(n.y.mul(0.3).add(0.7)).mul(0.3)).add(blastOn(p, n).mul(3.4)).add(vec3(...BLUE).mul(lit).mul(sun.core).mul(0.8)) };
  };
  // Paint for the day: the planet's own colour in flat tones, shaded with a deeper one.
  const gouache = (colour, lit) => {
    const grey = dot(colour, vec3(0.3, 0.6, 0.1));
    const pale = mix(vec3(grey), colour, 0.95).mul(1.25).add(0.05);
    return mix(pale.mul(vec3(0.42, 0.44, 0.58)), pale, inTones(lit.mul(0.8).add(0.18))).mul(paper.mul(0.09).add(1)).min(1);
  };

  const which = new Float32Array(ROUND.map((planet) => planet.i));
  const globes = new InstancedBufferGeometry();
  globes.index = ball.index;
  globes.setAttribute('position', ball.getAttribute('position'));
  globes.setAttribute('which', new InstancedBufferAttribute(which, 1));
  globes.instanceCount = which.length;
  const number = attribute('which', 'float');
  const at = lights.balls.element(number.add(1).toInt());
  const globe = new MeshBasicNodeMaterial();
  globe.positionNode = positionGeometry.mul(at.w).add(at.xyz);
  const vWhich = varying(number);
  const vMiddle = varying(at);
  const isOne = (name) => abs(vWhich.sub(PLANETS.findIndex((planet) => planet.name === name))).lessThan(0.5);
  globe.colorNode = Fn(() => {
    const raw = normalize(positionGeometry).toVar();
    const n = raw.toVar();
    const p = positionWorld.toVar();
    const colour = vec3(0.4).toVar();
    const glow = vec3(0).toVar();
    const shade = float(1).toVar();
    const spin = (rate) => {
      const a = time.mul(rate);
      return vec3(raw.x.mul(cos(a)).sub(raw.z.mul(sin(a))), raw.y, raw.x.mul(sin(a)).add(raw.z.mul(cos(a))));
    };
    // How a face of it leans, for a height `h` over the ball read near by.
    const rough = (q, h, by) => {
      const e = 0.02;
      const here = h(q);
      const lean = vec3(h(q.add(vec3(e, 0, 0))).sub(here), h(q.add(vec3(0, e, 0))).sub(here), h(q.add(vec3(0, 0, e))).sub(here)).div(e);
      n.assign(normalize(raw.sub(lean.sub(raw.mul(dot(lean, raw))).mul(by))));
    };
    If(isOne('ringed'), () => {
      // Cream and ochre bands about its own tipped middle, their edges curled.
      const up = dot(raw, vec3(...RING_UP)).toVar();
      const q = spin(0.05).toVar();
      const curl = mx_noise_float(vec3(q.x.mul(3.2), up.mul(13), q.z.mul(3.2))).mul(0.045).add(mx_noise_float(q.mul(8)).mul(0.012));
      const bands = mx_noise_float(vec2(up.add(curl).mul(6.5), 2.5)).add(mx_noise_float(vec2(up.add(curl).mul(17), 8.5)).mul(0.5)).toVar();
      colour.assign(mix(mix(vec3(0.62, 0.38, 0.2), vec3(0.9, 0.74, 0.5), smoothstep(-0.5, 0.35, bands)), vec3(0.96, 0.88, 0.7), smoothstep(0.25, 0.7, bands)));
      // Its rings' shadow on it: where the way to the sun crosses their plane.
      const way = normalize(sunAt.sub(p)).toVar();
      const t = dot(vMiddle.xyz.sub(p), vec3(...RING_UP)).div(dot(way, vec3(...RING_UP))).toVar();
      const out = length(p.add(way.mul(t)).sub(vMiddle.xyz)).div(vMiddle.w);
      shade.assign(t.greaterThan(0).select(ringThick(out).mul(0.78).oneMinus(), float(1)));
    }).ElseIf(isOne('storm'), () => {
      // Nothing but weather: broad belts wound into one great eye, and lightning down in it.
      const q = spin(0.09).toVar();
      const eyeAt = vec3(0.35, -0.18, 0.92).normalize();
      const off = length(q.sub(eyeAt)).toVar();
      const wind = exp(off.mul(-2.4)).mul(7).add(time.mul(0.02)).toVar();
      const about = cross(eyeAt, q);
      const wound = normalize(q.mul(cos(wind)).add(about.mul(sin(wind))).add(eyeAt.mul(dot(eyeAt, q)).mul(cos(wind).oneMinus()))).toVar();
      const warp = vec3(mx_noise_float(wound.mul(2.6)), mx_noise_float(wound.mul(2.6).add(17)), mx_noise_float(wound.mul(2.6).add(31))).toVar();
      const flow = mx_fractal_noise_float(vec3(wound.x.mul(2.2), wound.y.mul(6.5), wound.z.mul(2.2)).add(warp.mul(0.85)), 4, 2.1, 0.55).toVar();
      colour.assign(mix(mix(vec3(0.05, 0.13, 0.2), vec3(0.14, 0.42, 0.46), smoothstep(-0.45, 0.1, flow)), vec3(0.72, 0.86, 0.8), smoothstep(0.08, 0.6, flow)));
      colour.mulAssign(smoothstep(0.03, 0.14, off).mul(0.75).add(0.25));
      const beat = floor(time.mul(5));
      const cell = floor(q.mul(3.2));
      const struck = smoothstep(0.9, 0.97, hash21(cell.xy.add(cell.z.mul(7.7)).add(beat.mul(3.1)).add(50)));
      glow.assign(vec3(0.6, 0.8, 1).mul(struck).mul(signals.hit).mul(smoothstep(-0.25, 0.25, flow).oneMinus()).mul(3.2));
      n.assign(normalize(raw.add(warp.mul(0.1))));
    }).ElseIf(isOne('elder'), () => {
      // Of the pair, the bigger: dry rust, pitted, with a cap of frost.
      const q = spin(0.12).toVar();
      const high = (v) => mx_noise_float(v.mul(3.3)).mul(0.6).sub(smoothstep(0.2, 0.5, mx_noise_float(v.mul(6.1).add(5))).mul(0.35));
      rough(raw, high, 0.1);
      const tall = high(raw);
      colour.assign(mix(vec3(0.34, 0.12, 0.07), vec3(0.72, 0.34, 0.18), smoothstep(-0.4, 0.45, tall)));
      colour.assign(mix(colour, vec3(0.92, 0.95, 0.96), smoothstep(0.74, 0.8, raw.y.add(mx_noise_float(q.mul(6)).mul(0.08)))));
    }).ElseIf(isOne('younger'), () => {
      // The smaller: all sea, with a few green islands and thin cloud.
      const q = spin(0.2).toVar();
      const land = mx_fractal_noise_float(q.mul(1.5).add(3), 3, 2.1, 0.45).toVar();
      const cloud = smoothstep(0.08, 0.35, mx_fractal_noise_float(q.mul(vec3(1.7, 3.6, 1.7)).add(time.mul(0.02)), 3, 2.1, 0.5));
      colour.assign(mix(mix(vec3(0.02, 0.16, 0.3), vec3(0.1, 0.5, 0.55), smoothstep(-0.12, 0.13, land)), vec3(0.3, 0.42, 0.16), smoothstep(0.14, 0.17, land)));
      colour.assign(mix(colour, vec3(0.95), cloud.mul(0.8)));
    }).Else(() => {
      // The nearest the sun: a clinker, its cracks still hot.
      const high = (v) => mx_noise_float(v.mul(1.6)).abs();
      rough(raw, high, 0.07);
      colour.assign(mix(vec3(0.2, 0.12, 0.1), vec3(0.36, 0.22, 0.17), high(raw).mul(2).clamp(0, 1)));
      glow.assign(vec3(1, 0.2, 0.03).mul(smoothstep(0.0, 0.16, high(raw)).oneMinus()).mul(0.5));
    });
    const { lit, light } = lightOn(p, n, vMiddle.w);
    const facing = max(dot(raw, normalize(eye.sub(p))), 0);
    // A thin air round them, that catches the light at the edge.
    const rim = facing.oneMinus().pow(2.4).mul(smoothstep(-0.35, 0.6, dot(raw, normalize(sunAt.sub(p))))).mul(0.55);
    const night = finished(colour.mul(light).mul(shade).add(colour.add(0.15).mul(sunColour).mul(rim).mul(sun.shines).mul(shade)).add(glow));
    return mix(night, gouache(colour, lit.mul(shade)).add(glow.mul(0.4)), day);
  })();
  put(globes, globe);

  // The air of each, lying past its edge: a ring of light on a card that faces us, strongest on
  // the side the sun is.
  const card = new PlaneGeometry(2, 2);
  const airs = new InstancedBufferGeometry();
  airs.index = card.index;
  airs.setAttribute('position', card.getAttribute('position'));
  airs.setAttribute('which', new InstancedBufferAttribute(Float32Array.from(PLANETS, (_, n) => n), 1));
  airs.instanceCount = PLANETS.length;
  made.push(card);
  const whose = lights.balls.element(number.add(1).toInt());
  const back = normalize(eye.sub(whose.xyz));
  const over = normalize(vec3(back.z, 0, back.x.negate()));
  const above = back.cross(over);
  const air = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending });
  const AIR_WIDE = 1.7;
  air.positionNode = whose.xyz.add(over.mul(positionGeometry.x).add(above.mul(positionGeometry.y)).mul(whose.w.mul(AIR_WIDE)));
  const sunFrom = normalize(sunAt.sub(whose.xyz));
  const vSunny = varying(vec2(dot(sunFrom, over), dot(sunFrom, above)));
  const hues = PLANETS.map((planet) => vec3(...AIRS[planet.name]));
  const vHue = varying(hues.slice(1).reduce((sum, hue, n) => select(number.equal(n + 1), hue, sum), hues[0]));
  const outside = length(positionGeometry.xy).mul(AIR_WIDE);
  const towards = dot(positionGeometry.xy.div(length(positionGeometry.xy).max(1e-3)), vSunny).mul(0.55).add(0.5).max(0.04);
  air.colorNode = vHue.mul(exp(outside.sub(1).max(0).mul(-9)).sub(0.002).max(0)).mul(smoothstep(0.94, 1.0, outside)).mul(towards.mul(towards)).mul(sun.shines.add(sun.core).min(1.2)).mul(0.55).mul(day.oneMinus());
  put(airs, air, 1);

  // The rings: how thick they are at `out` radii from the middle, 0 to 1, in fine bands.
  // `blur` is how much of `out` one pixel takes in: bands finer than that would break into dots.
  function ringThick(out, blur = float(0)) {
    const keeps = (across) => smoothstep(0.2, 0.7, blur.mul(across)).oneMinus();
    const bands = mx_noise_float(vec2(out.mul(16), 4.5)).mul(0.5).mul(keeps(16)).add(mx_noise_float(vec2(out.mul(47), 1.5)).mul(0.3).mul(keeps(47))).add(0.62);
    const gap = mix(0.75, smoothstep(0.012, 0.03, abs(out.sub(1.86))), keeps(20));
    return bands.clamp(0.05, 1).mul(gap).mul(smoothstep(RINGS[0], RINGS[0] + 0.05, out)).mul(smoothstep(RINGS[1] - 0.06, RINGS[1], out).oneMinus());
  }
  const hoop = new PlaneGeometry(2 * RINGS[1], 2 * RINGS[1]);
  const middle = lights.balls.element(RINGED + 1);
  const up = vec3(...RING_UP);
  const side = normalize(cross(up, vec3(0, 0, 1)));
  const front = cross(side, up);
  const band = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: 2 });
  band.positionNode = side.mul(positionGeometry.x).add(front.mul(positionGeometry.y)).mul(middle.w).add(middle.xyz);
  const ringOut = length(positionGeometry.xy);
  const thick = ringThick(ringOut, fwidth(ringOut)).toVar();
  const { lit: ringLit, light: ringLight } = (() => {
    const p = positionWorld;
    const seen = sunSeen(p.add(normalize(sunAt.sub(p)).mul(0.02)));
    return { lit: seen, light: sunColour.mul(seen).mul(1.7).mul(sun.shines).add(teal.mul(0.1)).add(blastOn(p, up).mul(2.4)) };
  })();
  const dusty = mix(vec3(0.86, 0.66, 0.42), vec3(0.95, 0.87, 0.74), mx_noise_float(vec2(ringOut.mul(9), 6.5)).mul(0.5).add(0.5));
  band.colorNode = mix(finished(dusty.mul(ringLight)), gouache(dusty, ringLit), day);
  band.opacityNode = thick.mul(0.92);
  put(hoop, band, 2);

  // The cracked one: plates of shell that stand further off its bright middle as the mids
  // swell, and jump on the beat.
  broken ??= shellPieces();
  const pieces = broken;
  const plates = new BufferGeometry();
  plates.setAttribute('position', new BufferAttribute(pieces.position, 3));
  plates.setAttribute('normal', new BufferAttribute(pieces.normal, 3));
  plates.setAttribute('piece', new BufferAttribute(pieces.piece, 4));
  const piece = attribute('piece', 'vec4');
  const opens = uniform(0.1);
  const nut = lights.balls.element(SHELL + 1);
  const crust = new MeshBasicNodeMaterial({ side: 2 });
  crust.positionNode = positionGeometry.mul(0.93).add(piece.xyz.mul(opens)).mul(nut.w).add(nut.xyz);
  const vPiece = varying(piece);
  const vFace = varying(attribute('normal', 'vec3'));
  const vRaw = varying(positionGeometry);
  const inner = mix(vec3(1, 0.36, 0.07), stops[1], 0.25);
  crust.colorNode = Fn(() => {
    const p = positionWorld;
    const q = normalize(vRaw).toVar();
    const grain = mx_fractal_noise_float(q.mul(5), 3, 2.2, 0.5).toVar();
    const n = normalize(normalize(vFace).add(vec3(mx_noise_float(q.mul(7)), mx_noise_float(q.mul(7).add(9)), mx_noise_float(q.mul(7).add(21))).mul(0.22))).toVar();
    const colour = mix(vec3(0.15, 0.13, 0.17), vec3(0.42, 0.36, 0.4), smoothstep(-0.4, 0.5, grain));
    const { lit, light } = lightOn(p, n, nut.w);
    const deep = vPiece.w.oneMinus();
    const hot = inner.mul(deep.pow(1.4).mul(2.6).add(exp(deep.mul(-7).add(-2.6)))).mul(signals.mid.mul(0.9).add(0.7));
    return mix(finished(colour.mul(light)).add(hot.mul(0.6).negate().exp().oneMinus()).min(1), mix(gouache(colour.mul(1.3), lit), inner, deep.pow(0.7).mul(0.8)), day);
  })();
  put(plates, crust);
  const yolk = new MeshBasicNodeMaterial();
  yolk.positionNode = positionGeometry.mul(nut.w.mul(0.66)).add(nut.xyz);
  yolk.colorNode = Fn(() => {
    const n = normalize(positionGeometry);
    const swirl = mx_noise_float(n.mul(3).add(vec3(0, time.mul(0.3), 0))).mul(0.35).add(1);
    return mix(inner.mul(swirl).mul(signals.mid.mul(1.2).add(signals.beat.mul(0.8)).add(0.9)).negate().exp().oneMinus().mul(1.1).min(1), inner.mul(0.35).add(0.6), day);
  })();
  put(ball, yolk);

  // ---- when the sun goes -------------------------------------------------------------

  // A ring of light run out along the plane the planets go round in, thin and bright at its
  // edge with a torn veil behind it, and over the whole of it a faint round shell.
  const sheet = new PlaneGeometry(2 * BLAST_WIDE, 2 * BLAST_WIDE);
  const blast = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, side: 2 });
  blast.positionNode = vec3(...PLANE.near).mul(positionGeometry.y).add(vec3(...PLANE.side).mul(positionGeometry.x)).add(sunAt);
  const flat = positionGeometry.xy;
  const blown = length(flat);
  const angle = atan(flat.y, flat.x);
  blast.colorNode = Fn(() => {
    const torn = mx_noise_float(vec3(cos(angle).mul(5), sin(angle).mul(5), blown.mul(0.05))).mul(0.6).add(mx_noise_float(vec3(cos(angle).mul(17), sin(angle).mul(17), blown.mul(0.12))).mul(0.4)).toVar();
    const behind = sun.front.add(torn.mul(1.6)).sub(blown).toVar();
    const edge = exp(behind.div(select(behind.greaterThan(0), float(1.5), float(0.5))).pow(2).negate());
    const veil = smoothstep(0, 3, behind).mul(exp(behind.max(0).mul(-0.075))).mul(torn.mul(0.75).add(0.5).max(0)).mul(0.24);
    const tones = mix(vec3(...BLUE), stops[2], smoothstep(4, 40, behind).mul(0.55));
    const strength = sun.left.mul(sun.front.greaterThan(0).select(1, 0)).mul(smoothstep(BLAST_WIDE * 0.6, BLAST_WIDE, blown).oneMinus());
    return tones.mul(edge.mul(1.15).add(veil)).mul(strength).mul(mix(1, 0.5, day));
  })();
  const ring = put(sheet, blast, 3);
  ring.visible = false;

  return {
    objects,
    along,
    // `loud` is how far the mids have the shell open, followed.
    frame({ opened }) {
      opens.value = opened;
      ring.visible = sun.front.value > 0;
    },
    dispose() {
      for (const thing of new Set(made)) thing.dispose();
    },
  };
}
