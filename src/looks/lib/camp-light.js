// What lights a camp on a small round world, and what stands in the way of it: the fire, one
// point of light with a shadow for everything round it; the lanterns, a light for each band of
// the sound; the sun, shaded by every ball in the sky; and the blue light that runs out from
// the sun when it goes. The numbers the lights are drawn with are kept here, one set for as
// long as the page is open, so that nothing jumps when the look is built again.
import { Color, HalfFloatType, Mesh, MeshBasicNodeMaterial, LinearFilter, RenderTarget, Scene, PerspectiveCamera, Vector3, Vector4, DoubleSide } from 'three/webgpu';
import { Fn, If, Loop, acos, asin, atan, clamp, cos, dot, exp, float, int, length, max, mix, normalize, positionGeometry, select, sin, smoothstep, sqrt, texture, uniform, uniformArray, varying, vec2, vec3, vec4 } from 'three/tsl';
import { CENTRE, FIRE, LANTERNS, RADIUS, groundAt, lanternAt, standAt } from './camp-site.js';
import { PLANETS, SUN_AT } from './orrery.js';
import { taking } from './ridge-rays.js';

// How wide the sun shows from the ground, half of it, as a slope: how soft its shadows are.
const SUN_WIDE = 0.06;
// The fire's shadows are drawn as the camp is built, from the fire, into a round picture of all that stands
// about it: the way up in the middle, and this far down from it, in radians, at the edge.
const SHADOW_SIZE = 1536;
const SHADOW_WIDE = 2.25;
// What stands nearer the fire than this throws no shadow: the hearth would shut its light in.
const SHADOW_FROM = 1.02;
const SHADOW_TO = 26;
// It is drawn over this many frames running: its shader may still be compiling for the first of
// them, which then draw nothing.
const SHADOW_DRAWN = 90;
const SHADOW_BIAS = 0.09;

const fireStand = standAt(FIRE.x, FIRE.z, { lift: groundAt(FIRE.x, FIRE.z) + FIRE.up });

export const lights = {
  // The fire: how much light it gives, where it leans to (which sets its shadows dancing), how
  // tall it burns, and how far its flames have run.
  fire: uniform(1),
  leans: uniform(new Vector3()),
  tall: uniform(1),
  runs: uniform(0),
  // Each lantern's place and how brightly it burns.
  lanterns: uniformArray(Array.from({ length: LANTERNS }, (_, n) => {
    const { x, y, z } = lanternAt(n);
    return new Vector4(...standAt(x, z, { lift: y }).at, 0);
  }), 'vec4'),
  // The balls in the sky, each its middle and radius: the ground first, then the planets.
  balls: uniformArray([new Vector4(...CENTRE, RADIUS), ...PLANETS.map((planet) => new Vector4(0, -900, 0, planet.radius))], 'vec4'),
  // The sun, as orrery.js has it.
  sun: { size: uniform(1), heat: uniform(0), shines: uniform(1), core: uniform(0), front: uniform(-1), left: uniform(0), morning: uniform(0) },
};
const { sun } = lights;

export const sunAt = vec3(...SUN_AT);
export const fireAt = vec3(...fireStand.at);

// ---- the ground's own shape -------------------------------------------------------------

// The flat point `p` wrapped round the world, and the way up at a flat place: as `onWorld` and
// `upAt` in camp-site.js.
export const upOver = (x, z) => {
  const a = x.div(RADIUS);
  const b = z.div(RADIUS);
  return vec3(sin(a), cos(a).mul(cos(b)), cos(a).mul(sin(b)));
};
export const wrapped = (p) => upOver(p.x, p.z).mul(p.y.add(RADIUS)).sub(vec3(0, RADIUS, 0));
export const unwrapped = (p) => {
  const from = p.add(vec3(0, RADIUS, 0)).toVar();
  const far = length(from).toVar();
  return vec3(asin(clamp(from.x.div(far), -1, 1)).mul(RADIUS), far.sub(RADIUS), atan(from.z, from.y).mul(RADIUS));
};

// ---- the fire's shadows -----------------------------------------------------------------

const inFire = (v) => vec3(dot(v, vec3(...fireStand.side)), dot(v, vec3(...fireStand.up)), dot(v, vec3(...fireStand.near)));
// Where in the picture of the shadows the way `d` from the fire lies, from -1 to 1.
const onShadows = (d) => d.xz.div(max(length(d.xz), 1e-5)).mul(acos(clamp(d.y, -1, 1)).div(SHADOW_WIDE));

// The picture of what stands about the fire, `geometry` being all of it: how far off the
// nearest thing is each way. Drawn by `draw(renderer)`, called each frame, and `past(p)` reads it.
export function fireShadows(geometry) {
  // Half floats with a filter: read unfiltered, a picture is looked up by its size, which a
  // shader function with a layout is never given on WebGPU, and every read lands on its corner.
  const target = new RenderTarget(SHADOW_SIZE, SHADOW_SIZE, { type: HalfFloatType, magFilter: LinearFilter, minFilter: LinearFilter, depthBuffer: true, generateMipmaps: false });
  const material = new MeshBasicNodeMaterial({ side: DoubleSide });
  const from = inFire(positionGeometry.sub(fireAt));
  const far = length(from);
  material.vertexNode = vec4(onShadows(from.div(far)), far.sub(SHADOW_FROM).div(SHADOW_TO), 1);
  // What is too near, the hearth itself, is left out a pixel at a time: under the fire the
  // picture is turned inside out, and a stone there would be drawn across all of it.
  material.colorNode = Fn(() => {
    const reach = varying(far);
    reach.lessThan(SHADOW_FROM).discard();
    return vec4(reach, 0, 0, 1);
  })();
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  const scene = new Scene();
  scene.background = new Color(SHADOW_TO, 0, 0);
  scene.add(mesh);
  const camera = new PerspectiveCamera();
  let drawn = 0;
  return {
    draw(renderer) {
      if (drawn >= SHADOW_DRAWN || !renderer) return;
      drawn += 1;
      const [was, mrt] = [renderer.getRenderTarget(), renderer.getMRT()];
      renderer.setMRT(null);
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.setRenderTarget(was);
      renderer.setMRT(mrt);
    },
    // How much of the fire's light gets to `p`. The flames lean and lick about, and the shadows
    // swing the other way.
    past: Fn(([p]) => {
      const d = p.sub(fireAt.add(lights.leans)).toVar();
      const long = length(d).toVar();
      const at = onShadows(inFire(d.div(long))).toVar();
      const wide = float(0.003).add(long.mul(0.0011)).toVar();
      const sum = float(0).toVar();
      for (const [x, y] of [[0, 0], [1, 0.35], [-0.35, 1], [-1, -0.35], [0.35, -1], [0.7, -0.75], [-0.75, 0.6]]) {
        const spot = at.add(vec2(x, y).mul(wide));
        // The picture's rows run down from its top.
        const near = texture(target.texture, vec2(spot.x.mul(0.5).add(0.5), spot.y.mul(-0.5).add(0.5)), 0).x;
        sum.addAssign(smoothstep(near.add(SHADOW_BIAS), near.add(SHADOW_BIAS * 2.5), long).oneMinus());
      }
      // The flames are tall and wide, so none of it is ever wholly dark.
      return mix(1, sum.div(7).mul(0.8).add(0.2), smoothstep(SHADOW_FROM, SHADOW_FROM + 0.12, long));
    }).setLayout(taking('firePastCamp', 'float', { p: 'vec3' })),
    dispose() {
      target.dispose();
      material.dispose();
    },
  };
}

// ---- the lights -------------------------------------------------------------------------

export const FIRELIGHT = [1, 0.36, 0.085];
export const fireColour = mix(vec3(...FIRELIGHT), vec3(1, 0.52, 0.19), clamp(lights.fire.sub(1).mul(0.5), 0, 1));
export const sunColour = mix(vec3(1, 0.74, 0.44), vec3(1, 0.3, 0.09), sun.heat).mul(mix(1, 0.8, sun.heat));
export const BLUE = [0.5, 0.78, 1];

// How much of the fire the ground's own curve leaves in sight of `p`.
export const overGround = Fn(([p]) => {
  const from = p.sub(vec3(...CENTRE)).toVar();
  const way = fireAt.sub(p).toVar();
  const t = clamp(dot(from, way).negate().div(max(dot(way, way), 1e-4)), 0, 1);
  return smoothstep(RADIUS - 0.4, RADIUS - 0.03, length(from.add(way.mul(t))));
}).setLayout(taking('fireOverGround', 'float', { p: 'vec3' }));

// How much of the sun is in sight of `p`, past every ball between: each hides as much of the
// sun's round face as lies behind it, so a shadow is sharp near what throws it and soft far off.
export const sunSeen = Fn(([p]) => {
  const to = sunAt.sub(p).toVar();
  const long = length(to).toVar();
  const way = to.div(long).toVar();
  const left = float(1).toVar();
  Loop({ start: int(0), end: int(PLANETS.length + 1), type: 'int', condition: '<', name: 'ball' }, ({ ball }) => {
    const at = lights.balls.element(ball).toVar();
    const there = at.xyz.sub(p).toVar();
    const along = dot(there, way).toVar();
    If(along.greaterThan(0.01).and(along.lessThan(long)), () => {
      const off = length(there.sub(way.mul(along)));
      const soft = along.mul(SUN_WIDE).max(0.02).toVar();
      left.mulAssign(smoothstep(at.w.sub(soft), at.w.add(soft), off).max(float(1).sub(at.w.div(soft).pow(2)).max(0)));
    });
  });
  return left;
}).setLayout(taking('sunPastBalls', 'float', { p: 'vec3' }));

// The light that runs out from the sun when it goes, on a face `n` at `p`: a shell of it, lit
// up as it passes and dying behind it. It is let round to the far side a little, or a ball
// between would keep it from everything we see.
export const blastOn = (p, n) => {
  const to = sunAt.sub(p);
  const far = length(to);
  const gone = far.sub(sun.front);
  const shell = exp(gone.div(select(gone.lessThan(0), float(13), float(3.2))).pow(2).negate());
  return vec3(...BLUE).mul(shell).mul(sun.left).mul(dot(n, to.div(far)).mul(0.5).add(0.62).max(0.1));
};

// The lanterns' light on a face `n` at `p`; `colourOf(n)` is each one's own, `n` its number.
export const lanternsOn = (colourOf) => Fn(([p, n]) => {
  const sum = vec3(0).toVar();
  Loop({ start: int(0), end: int(LANTERNS), type: 'int', condition: '<', name: 'lamp' }, ({ lamp }) => {
    const at = lights.lanterns.element(lamp).toVar();
    const to = at.xyz.sub(p).toVar();
    const square = dot(to, to).toVar();
    sum.addAssign(colourOf(float(lamp)).mul(at.w).mul(max(dot(n, to).div(sqrt(square)).mul(0.8).add(0.2), 0)).div(square.add(0.16)).mul(smoothstep(6, 20, square).oneMinus()));
  });
  return sum;
}).setLayout(taking('lanternsOnCamp', 'vec3', { p: 'vec3', n: 'vec3' }));

