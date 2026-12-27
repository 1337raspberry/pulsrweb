// The campfire's flames, its sparks, and the embers the music throws up off the world, with the
// trails they leave.
//
// The flames are a small volume, walked through a step at a time: heat that rises, torn by
// noise that runs up through it, red at its edge and gold at its heart. They stand as tall as the
// bass is loud.
import { AdditiveBlending, BoxGeometry, CustomBlending, DataTexture, FloatType, InstancedBufferAttribute, InstancedBufferGeometry, Matrix4, Mesh, MeshBasicNodeMaterial, NearestFilter, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, RGBAFormat, Vector3 } from 'three/webgpu';
import { Fn, Loop, abs, attribute, clamp, exp, float, floor, fract, instanceIndex, int, ivec2, length, max, min, mix, normalize, positionGeometry, positionWorld, screenCoordinate, select, sin, smoothstep, textureLoad, uniform, varying, vec2, vec3, vec4 } from 'three/tsl';
import { hash21 } from './backdrop-kit.js';
import { FIRELIGHT, lights } from './camp-light.js';
import { FIRE, groundAt, standAt } from './camp-site.js';
import { mx_noise_float } from './noise.js';
import { MOST_EMBERS, TRAIL } from './orrery.js';

// The box the flames burn in: half as wide as this, and this tall, in world units, its foot
// a little into the coals; and how many steps a ray takes through it.
const WIDE = 1.35;
const HIGH = 5.2;
const STEPS = 36;
// How many tongues the flames have.
const TONGUES = 6;
// The sparks: how many, how high they go and how long each takes.
const SPARKS = 90;
const SPARK_LIVES = [1.6, 3.6];
// Half how wide an ember's trail is at its head, in world units, and the least it shows as, as
// a share of its distance from the eye.
const TRAIL_WIDE = 0.016;
const TRAIL_LEAST = 0.0012;

const stand = standAt(FIRE.x, FIRE.z, { lift: groundAt(FIRE.x, FIRE.z) });

// A quad to each instance, drawn `count` times.
function many(quad, count) {
  const geometry = new InstancedBufferGeometry();
  geometry.index = quad.index;
  for (const name of ['position', 'uv']) geometry.setAttribute(name, quad.getAttribute(name));
  geometry.instanceCount = count;
  return geometry;
}
const adding = () => new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending });

export function campFire(s) {
  const { time, signals, light: day } = s;
  const eye = s.camera.position;
  const made = [];
  const put = (geometry, material, order) => {
    const mesh = new Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    made.push(geometry, material);
    return mesh;
  };

  // ---- the flames ----------------------------------------------------------------------

  const matrix = new Matrix4().makeBasis(new Vector3(...stand.side), new Vector3(...stand.up), new Vector3(...stand.near)).setPosition(...stand.at);
  const back = uniform(matrix.clone().invert());
  // How hot it is at `q`, in the fire's own directions, its foot at 0: the hottest of a few
  // tongues that rise from round the logs, each at a height and with a sway of its own, so that
  // they part and close again.
  const heatAt = Fn(([q]) => {
    const run = lights.runs;
    const torn = mx_noise_float(vec3(q.x.mul(3.1), q.y.mul(1.5).sub(run.mul(2.9)), q.z.mul(3.1))).mul(0.5).add(mx_noise_float(vec3(q.x.mul(7.3), q.y.mul(3.1).sub(run.mul(5.1)), q.z.mul(7.3))).mul(0.26)).toVar();
    const hottest = float(0).toVar();
    for (let n = 0; n < TONGUES; n++) {
      const turn = n * 2.39996;
      const out = n === 0 ? 0 : 0.27 + 0.09 * (n % 3);
      const reach = lights.tall.mul(mx_noise_float(vec3(n * 7.31, run.mul(0.9), 3.5)).mul(0.62).add(n === 0 ? 0.98 : 0.66)).max(0.3);
      const up = q.y.div(reach).toVar();
      const sway = mx_noise_float(vec3(q.y.mul(0.8).sub(run.mul(1.5)), n * 5.7, run.mul(0.2))).mul(q.y.mul(0.3)).toVar();
      // They lean in to one another as they rise.
      const drawn = float(1).sub(up.mul(0.45));
      const middle = vec2(drawn.mul(Math.cos(turn) * out).add(sway), drawn.mul(Math.sin(turn) * out).add(sway.mul(Math.cos(n * 4.1))));
      const wide = up.add(0.1).max(0).pow(0.4).mul(up.oneMinus().max(0).pow(0.85)).mul(n === 0 ? 0.52 : 0.4).max(1e-3);
      const off = length(q.xz.sub(middle)).add(torn.mul(up.mul(0.2).add(0.07)));
      hottest.assign(max(hottest, off.div(wide).oneMinus().max(0).mul(up.mul(-0.35).add(1).max(0)).mul(smoothstep(0.94, 1, up).oneMinus())));
    }
    // It burns clear at its foot, where the logs show through it.
    return hottest.clamp(0, 1).mul(smoothstep(0.02, 0.55, q.y).mul(0.85).add(0.15)).mul(smoothstep(-0.05, 0.05, q.y)).mul(torn.mul(0.7).add(0.95).clamp(0.2, 1.3));
  }).setLayout({ name: 'heatInFire', type: 'float', inputs: [{ name: 'q', type: 'vec3' }] });

  const flames = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor });
  flames.colorNode = Fn(() => {
    const o = back.mul(vec4(eye, 1)).xyz.toVar();
    const far = back.mul(vec4(positionWorld, 1)).xyz.toVar();
    const d = normalize(far.sub(o)).toVar();
    const way = select(abs(d).lessThan(vec3(1e-4)), vec3(1e-4), d).toVar();
    const a = vec3(-WIDE, -0.05, -WIDE).sub(o).div(way).toVar();
    const b = vec3(WIDE, HIGH, WIDE).sub(o).div(way).toVar();
    const lo = min(a, b).toVar();
    const hi = max(a, b).toVar();
    const from = max(max(lo.x, lo.y), max(lo.z, 0)).toVar();
    const to = min(min(hi.x, hi.y), hi.z).toVar();
    const step = to.sub(from).max(0).div(STEPS).toVar();
    // Each pixel starts a different part of a step in, or the steps would show as sheets.
    const at = from.add(step.mul(hash21(screenCoordinate.xy))).toVar();
    // How much flame the ray goes through, the hottest it meets, and how high that was.
    const through = float(0).toVar();
    const most = float(0).toVar();
    const low = float(0).toVar();
    Loop({ start: int(0), end: int(STEPS), type: 'int', condition: '<', name: 'walk' }, () => {
      const q = o.add(d.mul(at)).toVar();
      const heat = heatAt(q).toVar();
      through.addAssign(heat.mul(step));
      low.addAssign(heat.mul(step).mul(exp(q.y.max(0).mul(-5))));
      most.assign(max(most, heat));
      at.addAssign(step);
    });
    // Its colour is painted, not filmed: film would take the whole heart of it to white. Red at
    // its thin edges, orange, then yellow, and a pale gold is the hottest it goes.
    const body = through.mul(-3.4).exp().oneMinus().toVar();
    const hot = body.mul(0.55).add(most.mul(0.62)).toVar();
    const tone = mix(mix(mix(vec3(0.5, 0.03, 0.006), vec3(0.95, 0.16, 0.012), smoothstep(0.08, 0.36, hot)), vec3(1, 0.42, 0.035), smoothstep(0.36, 0.66, hot)), vec3(1, 0.76, 0.26), smoothstep(0.68, 1.02, hot)).toVar();
    tone.assign(mix(tone, vec3(0.12, 0.2, 0.75), low.div(through.max(1e-4)).clamp(0, 1).mul(hot.oneMinus().max(0)).mul(0.6)));
    const thick = smoothstep(0, 0.5, body);
    return vec4(tone.mul(thick).mul(mix(1, 0.98, day)), thick.mul(mix(0.72, 1, day)));
  })();
  const box = new BoxGeometry(WIDE * 2, HIGH + 0.05, WIDE * 2).translate(0, HIGH / 2 - 0.025, 0).applyMatrix4(matrix);
  const fire = put(box, flames, 6);

  // The glow round it, as an eye or a lens spreads a strong light.
  const quad = new PlaneGeometry(2, 2);
  const facing = (middle, wide) => {
    const to = normalize(eye.sub(middle));
    const side = normalize(vec3(to.z, 0, to.x.negate()));
    const up = to.cross(side);
    return middle.add(side.mul(positionGeometry.x).mul(wide)).add(up.mul(positionGeometry.y).mul(wide));
  };
  const halo = adding();
  halo.depthTest = false;
  const heart = vec3(...stand.at).add(vec3(...stand.up).mul(lights.tall.mul(0.36)));
  halo.positionNode = facing(heart, float(7));
  const out = length(positionGeometry.xy);
  halo.colorNode = vec3(...FIRELIGHT).mul(exp(out.mul(-5)).mul(0.12).add(exp(out.mul(-2.6)).mul(0.045))).mul(smoothstep(0.5, 1, out).oneMinus()).mul(lights.fire).mul(mix(1, 0.3, day));
  const glow = put(quad, halo, 7);

  // ---- the sparks ----------------------------------------------------------------------

  // Each goes up a way of its own over and over; how many are lit follows how loud it is, and
  // a beat sends up a rush of them.
  const seeds = new Float32Array(SPARKS * 4).map(() => Math.random());
  const specks = many(new PlaneGeometry(1, 1), SPARKS);
  specks.setAttribute('seed', new InstancedBufferAttribute(seeds, 4));
  const seed = attribute('seed', 'vec4');
  const life = mix(SPARK_LIVES[0], SPARK_LIVES[1], seed.x);
  const turn = time.div(life).add(seed.y.mul(17));
  const gone = fract(turn);
  const round = floor(turn);
  const other = fract(sin(round.mul(12.99).add(seed.z.mul(78.2))).mul(4375.5));
  const lit = smoothstep(other, other.add(0.12), signals.level.mul(0.55).add(signals.beat.mul(0.6)).add(0.12));
  const lift = gone.mul(mix(2.6, 6.4, other)).mul(gone.mul(-0.35).add(1.2)).add(0.4);
  const wander = (n) => mx_noise_float(vec3(lift.mul(0.55), seed.w.mul(40).add(round.mul(3.7)), n)).mul(lift.mul(0.42)).add(fract(other.mul(n * 7.13)).sub(0.5).mul(0.5));
  const spot = vec3(...stand.at).add(vec3(...stand.up).mul(lift)).add(vec3(...stand.side).mul(wander(1.5))).add(vec3(...stand.near).mul(wander(8.5)));
  const span = length(eye.sub(spot));
  const spark = adding();
  spark.positionNode = facing(spot, max(mix(0.02, 0.045, seed.z), span.mul(0.0016)).mul(smoothstep(0.5, 1, gone).oneMinus()).mul(step01(lit)));
  spark.colorNode = varying(mix(vec3(1, 0.5, 0.14), vec3(1, 0.16, 0.02), gone).mul(lit).mul(gone.oneMinus()).mul(4)).mul(smoothstep(0.1, 0.5, length(positionGeometry.xy)).oneMinus()).min(1);
  const sparks = put(specks, spark, 8);

  // ---- the embers ----------------------------------------------------------------------

  const ways = new DataTexture(new Float32Array(MOST_EMBERS * TRAIL * 4), TRAIL, MOST_EMBERS, RGBAFormat, FloatType);
  ways.minFilter = NearestFilter;
  ways.magFilter = NearestFilter;
  ways.needsUpdate = true;
  const strip = new PlaneGeometry(1, 1, TRAIL - 1, 1);
  const tails = many(strip, MOST_EMBERS);
  const n = int(positionGeometry.x.add(0.5).mul(TRAIL - 1).round());
  const read = (i) => textureLoad(ways, ivec2(clamp(i, 0, TRAIL - 1), int(instanceIndex)));
  const here = read(n).toVar();
  const run = read(n.sub(1)).xyz.sub(read(n.add(1)).xyz).toVar();
  const toEye = eye.sub(here.xyz).toVar();
  const across = run.cross(toEye).toVar();
  const reach = length(toEye);
  const share = float(n).div(TRAIL - 1);
  const wide = max(share.oneMinus().mul(TRAIL_WIDE), reach.mul(TRAIL_LEAST));
  // At night they are light, added to what is behind; on paper they are ink laid over it.
  const inked = () => new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor });
  const tail = inked();
  tail.side = 2;
  // Where it has not moved there is no trail to lay.
  tail.positionNode = here.xyz.add(across.div(max(length(across), 1e-5)).mul(positionGeometry.y.mul(2)).mul(wide).mul(select(length(run).lessThan(1e-4).or(here.w.lessThanEqual(0)), float(0), float(1))));
  const strength = varying(here.w);
  const old = varying(share);
  const tones = mix(vec3(1, 0.62, 0.24), mix(vec3(1, 0.22, 0.05), s.stops[2], 0.35), smoothstep(0, 0.35, old));
  const laid = strength.mul(positionGeometry.y.abs().mul(2).oneMinus().max(0).pow(0.8)).toVar();
  const drawnInk = laid.mul(1.5).min(1).mul(day);
  tail.colorNode = vec4(mix(tones.mul(laid), vec3(0.78, 0.13, 0.025).mul(drawnInk), day), drawnInk);
  const trails = put(tails, tail, 9);

  // The embers themselves: a hot bead and the light round it.
  const beads = many(new PlaneGeometry(2, 2), MOST_EMBERS);
  const head = textureLoad(ways, ivec2(0, int(instanceIndex))).toVar();
  const heats = new InstancedBufferAttribute(new Float32Array(MOST_EMBERS), 1);
  beads.setAttribute('heat', heats);
  const heat = attribute('heat', 'float');
  const bead = inked();
  bead.positionNode = facing(head.xyz, max(length(eye.sub(head.xyz)).mul(0.011), 0.34).mul(heat.greaterThan(0.01).select(heat.mul(0.4).add(0.6), 0)));
  const from = length(positionGeometry.xy);
  const lightOf = mix(vec3(1, 0.42, 0.1), vec3(1, 0.86, 0.6), smoothstep(0.08, 0.2, from).oneMinus()).mul(smoothstep(0.1, 0.17, from).oneMinus().add(exp(from.mul(-6)).mul(0.5))).mul(smoothstep(0.6, 1, from).oneMinus()).mul(varying(heat).min(1.2));
  const dot = smoothstep(0.15, 0.2, from).oneMinus().mul(day);
  bead.colorNode = vec4(mix(lightOf, vec3(0.9, 0.22, 0.03).mul(dot), day), dot);
  const embers = put(beads, bead, 9);

  return {
    objects: [fire, glow, sparks, trails, embers],
    show(thrown) {
      thrown.write(ways.image.data);
      ways.needsUpdate = true;
      thrown.list.forEach((ember, i) => { heats.array[i] = ember.heat; });
      heats.needsUpdate = true;
    },
    dispose() {
      ways.dispose();
      for (const thing of made) thing.dispose();
    },
  };
}

// 1 where there is any of `x`, else 0: a spark that is out is drawn with no size.
function step01(x) {
  return x.greaterThan(0.01).select(1, 0);
}
