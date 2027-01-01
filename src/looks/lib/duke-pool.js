// The dark pool the pipes of the `duke` look stand in. It shows the orb and the glow about it, broken by
// rings that run out from under the orb with every beat, and lets through what has been drawn upside down
// below it (duke-pipes.js), which is what it shows of the pipes.
import { CustomBlending, Mesh, MeshBasicNodeMaterial, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry } from 'three/webgpu';
import { Fn, cameraPosition, clamp, dot, exp, float, length, max, mix, normalize, positionWorld, reflect, smoothstep, uniform, uniformArray, vec2, vec3, vec4 } from 'three/tsl';
import { mx_noise_float } from './noise.js';
import { POOL } from './duke-sizes.js';

// The rings: how fast they run out, in units a second, how many heights are kept of them and how
// far apart, in units, and how steep they are at their start.
const RUNS = 4.6;
const KEPT = 128;
const APART = 0.11;
const STEEP = 0.16;
// How much of a ring is left so many units out.
const DIES = 7;
// How fast the water under the orb swings, in radians a second, how soon that dies down, and how hard
// a beat pushes it.
const SWINGS = { rate: 30, damps: 7, push: 600 };
// How far out the water is lost in the dark.
const SHORE = [13, 21];

export function createPool(c, light, paint) {
  const heights = new Array(KEPT).fill(0);
  const kept = uniformArray(heights, 'float');
  // How far the newest height has gone towards the next one's place, 0 to 1.
  const shift = uniform(0);
  let [height, speed, left] = [0, 0, 0];

  // The water straight under the orb is pushed by the bass and the beats, and its height runs out.
  function frame(dt, { push }) {
    const steps = Math.min(Math.max(Math.round(dt * 240), 1), 24);
    for (let i = 0; i < steps; i++) {
      const h = dt / steps;
      speed += (push * SWINGS.push - height * SWINGS.rate * SWINGS.rate - speed * SWINGS.damps) * h;
      height += speed * h;
      left += (RUNS * h) / APART;
      if (left >= 1) {
        left -= 1;
        heights.pop();
        heights.unshift(height);
      }
    }
    heights[0] = height;
    shift.value = left;
  }

  const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor });
  const seen = Fn(() => {
    const p = positionWorld;
    const from = p.xz.sub(light.middle.xz).toVar();
    const out = max(length(from), 0.01).toVar();
    // How steep the rings are here, along the way out.
    const at = clamp(out.div(APART).sub(shift), 0, KEPT - 3).toVar();
    const i = at.floor().toInt().toVar();
    const f = at.fract();
    const [a, b, d] = [kept.element(i), kept.element(i.add(1)), kept.element(i.add(2))];
    const slope = mix(b.sub(a), d.sub(b), f).div(APART).mul(STEEP).mul(exp(out.div(-DIES))).mul(smoothstep(KEPT * APART * 0.7, KEPT * APART * 0.95, out).oneMinus()).toVar();
    const q = vec3(p.x.mul(0.9), c.time.mul(0.35), p.z.mul(0.9));
    const rough = vec2(mx_noise_float(q), mx_noise_float(q.add(vec3(9.1, 3.3, 5.7)))).mul(0.045);
    const tilt = from.div(out).mul(slope.negate()).add(rough).toVar();
    const n = normalize(vec3(tilt.x, 1, tilt.y)).toVar();
    const way = normalize(p.sub(cameraPosition)).toVar();
    const facing = clamp(dot(n, way).negate(), 0, 1);
    const shows = facing.oneMinus().pow(3).mul(0.72).add(0.2).toVar();
    const r = reflect(way, n).toVar();
    r.y.assign(max(r.y, 0.02));
    // The orb in the water, drawn out towards the eye as a light over water is.
    const to = light.middle.sub(p).toVar();
    const along = dot(to, r).toVar();
    const miss = length(to.sub(r.mul(along))).div(light.radius.mul(0.92).add(max(along, 0).mul(0.025)));
    const orb = exp(miss.mul(miss).mul(-1.6)).mul(smoothstep(0, 0.6, along)).toVar();
    const shore = smoothstep(SHORE[0], SHORE[1], out).oneMinus().toVar();
    const near = float(1).div(dot(to, to).mul(0.09).add(1));
    // A drop's shock runs over it as a bright ring.
    const passing = out.sub(light.shock).mul(0.9);
    const ring = exp(passing.mul(passing).negate()).mul(light.shocked);
    if (paint.day) {
      const body = mix(paint.room.mul(0.82), paint.room, shows).toVar();
      body.assign(mix(body, paint.glow, clamp(light.inkOf(light.airlight(p, r, float(60))).mul(0.5).add(slope.mul(1.5).clamp(-0.1, 0.35)).add(ring.mul(0.4)), 0, 1)));
      body.assign(mix(body, paint.core, orb.mul(0.8)));
      const over = shows.mul(0.8).oneMinus().mul(shore);
      return vec4(light.finish(body).mul(over), over);
    }
    const shown = light.hazed(light.airlight(p, r, float(60))).mul(shows).mul(1.1).toVar();
    shown.addAssign(mix(paint.glow, paint.core, orb).mul(orb).mul(light.glow.mul(2.1).add(0.3).add(light.flood.mul(3))).mul(shows.add(0.15)));
    // The side of a ring that faces the orb takes its light.
    shown.addAssign(paint.glow.mul(clamp(slope, 0, 0.6)).mul(near).mul(light.power).mul(1.1));
    shown.addAssign(paint.glow.mul(ring).mul(0.3));
    const ahead = p.sub(cameraPosition);
    shown.addAssign(light.hazed(light.airlight(cameraPosition, way, length(ahead))));
    return vec4(light.finish(shown.mul(shore)), shows.mul(1.1).clamp(0, 0.95).oneMinus().mul(shore));
  })().toVar();
  material.colorNode = seen.rgb;
  material.opacityNode = seen.a;
  const mesh = new Mesh(new PlaneGeometry(SHORE[1] * 2, SHORE[1] * 2).rotateX(-Math.PI / 2), material);
  mesh.position.y = POOL;
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  return { mesh, frame };
}
