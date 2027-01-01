// The pipes of the `duke` look and their flames, each drawn twice: as it stands, and upside down below
// the water, for the pool to show (duke-pool.js). A pipe is one shape moved up and down whole, and
// what of it is on the wrong side of the water is not drawn.
import { AdditiveBlending, DoubleSide, DynamicDrawUsage, Float32BufferAttribute, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshBasicNodeMaterial, NormalBlending } from 'three/webgpu';
import { Discard, Fn, attribute, cameraPosition, exp, float, length, max, min, mix, normalGeometry, normalize, positionGeometry, sin, smoothstep, varying, vec3, vec4 } from 'three/tsl';
import { mx_noise_float } from './noise.js';
import { LONG, MOUTH, PIPES, POOL, RANKS } from './duke-sizes.js';

// A pipe's outline, `[radius, height]` in its own radius across and in units up from its mouth: up the
// outside, over a rolled lip and down inside, where the last number says how deep in the fire it is.
const OUTLINE = [
  [1, -LONG, 0], [1, -6, 0], [1, -3, 0], [1, -1.2, 0], [1, -0.62, 0], [1.14, -0.6, 0], [1.14, -0.5, 0], [1, -0.48, 0], [0.98, -0.42, 0], [0.64, -0.1, 0], [0.64, -0.03, 0], [0.58, 0, 0.05], [0.5, -0.03, 0.3], [0.48, -0.1, 0.7], [0.48, -MOUTH, 1], [0, -MOUTH, 1],
];
const SIDES = 14;
// How much steel blurs what it mirrors, and how pale it is (see duke-light.js).
const STEEL = [0.15, 0.8];
// How high a flame stands at its full height, and half its width, in its pipe's own radii.
const FLAME = { tall: 10, half: 1.25 };
// How far the water shakes what it shows, in units at its deepest.
const SHAKES = 0.07;

function pipeShape(g) {
  const at = [];
  const facing = [];
  const fire = [];
  const index = [];
  const outs = OUTLINE.map((_, i) => {
    const [a, b] = [OUTLINE[Math.max(i - 1, 0)], OUTLINE[Math.min(i + 1, OUTLINE.length - 1)]];
    // Across in radii and up in units: near enough at the lip for the pipes there are.
    const [x, y] = [(b[0] - a[0]) * 0.2, b[1] - a[1]];
    const l = Math.hypot(x, y);
    return [y / l, -x / l];
  });
  OUTLINE.forEach(([r, y, deep], i) => {
    for (let j = 0; j <= SIDES; j++) {
      const a = (j / SIDES) * Math.PI * 2;
      at.push(Math.sin(a) * r, y, Math.cos(a) * r);
      facing.push(Math.sin(a) * outs[i][0], outs[i][1], Math.cos(a) * outs[i][0]);
      fire.push(deep);
    }
    if (!i) return;
    const [b, c] = [(i - 1) * (SIDES + 1), i * (SIDES + 1)];
    for (let j = 0; j < SIDES; j++) index.push(b + j, b + j + 1, c + j, c + j, b + j + 1, c + j + 1);
  });
  g.setAttribute('position', new Float32BufferAttribute(at, 3));
  g.setAttribute('normal', new Float32BufferAttribute(facing, 3));
  g.setAttribute('fire', new Float32BufferAttribute(fire, 1));
  g.setIndex(index);
  return g;
}
function flameShape(g) {
  const at = [];
  const index = [];
  const rows = 8;
  for (let i = 0; i <= rows; i++) for (const x of [-1, 1]) at.push(x, i / rows, 0);
  for (let i = 0; i < rows; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  g.setAttribute('position', new Float32BufferAttribute(at, 3));
  g.setIndex(index);
  return g;
}

export function createPipes(c, light, paint, ranks) {
  const group = new Group();
  // Where a pipe stands, how high and how fat; and how high it burns, below what height the ranks
  // within it keep the orb's light off it, and a number of its own.
  const stands = new InstancedBufferAttribute(new Float32Array(PIPES * 4), 4).setUsage(DynamicDrawUsage);
  const tones = new InstancedBufferAttribute(new Float32Array(PIPES * 3), 3).setUsage(DynamicDrawUsage);
  ranks.pipes.forEach(({ rank, x, z }, i) => {
    const inner = RANKS[rank - 1];
    stands.setXYZW(i, x, ranks.tops[i], z, RANKS[rank].fat);
    tones.setXYZ(i, 0, inner ? ((inner.low + inner.rise * 0.3) * RANKS[rank].out) / inner.out : -9, (i * 0.618) % 1);
  });
  const geometryOf = (shape) => {
    const g = shape(new InstancedBufferGeometry());
    g.setAttribute('stands', stands);
    g.setAttribute('tones', tones);
    g.instanceCount = PIPES;
    return g;
  };
  const [pipe, flame] = [geometryOf(pipeShape), geometryOf(flameShape)];
  const stand = attribute('stands', 'vec4');
  const tone = attribute('tones', 'vec3');
  const turned = (p) => vec3(p.x, float(POOL * 2).sub(p.y), p.z);

  for (const mirrored of [false, true]) {
    // Everything is lit where it truly stands, by an eye that is under the water for what is seen in it.
    const eye = mirrored ? turned(cameraPosition) : cameraPosition;
    const laid = (p) => {
      if (!mirrored) return p;
      const deep = p.y.sub(POOL);
      const shake = sin(deep.mul(5.3).add(c.time.mul(2.7)).add(p.x)).add(sin(deep.mul(9.1).sub(c.time.mul(3.9)).add(p.z))).mul(SHAKES * 0.5).mul(smoothstep(0, 2, deep));
      return turned(p).add(vec3(shake, 0, 0));
    };

    const material = new MeshBasicNodeMaterial({ side: DoubleSide });
    const real = stand.xyz.add(positionGeometry.mul(vec3(stand.w, 1, stand.w)));
    material.positionNode = laid(real);
    const p = varying(real);
    const facing = varying(normalGeometry);
    const held = varying(vec4(tone.x, tone.y, attribute('fire', 'float'), positionGeometry.y));
    material.colorNode = Fn(() => {
      Discard(p.y.lessThan(POOL));
      const open = mix(0.16, 1, smoothstep(held.y.sub(0.5), held.y.add(1.3), p.y)).mul(held.z.oneMinus().mul(0.9).add(0.1));
      // The flame lights the neck it stands on.
      const neck = exp(held.w.mul(3.2)).mul(0.5).mul(held.z.oneMinus());
      const fire = held.z.mul(1.2).add(neck).mul(min(held.x, 1.3));
      return light.finish(light.surface(eye, p, facing, vec3(...STEEL, open), fire));
    })();
    const mesh = new Mesh(pipe, material);
    mesh.frustumCulled = false;
    group.add(mesh);

    // A flame always turns its broad side to the eye.
    const gas = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: DoubleSide, forceSinglePass: true, blending: paint.day ? NormalBlending : AdditiveBlending });
    const from = cameraPosition.sub(stand.xyz);
    const side = normalize(vec3(from.z, 0, from.x.negate()));
    const tall = stand.w.mul(FLAME.tall).mul(tone.x);
    const at = vec3(stand.x, stand.y.sub(0.1), stand.z).add(side.mul(positionGeometry.x.mul(stand.w).mul(FLAME.half))).add(vec3(0, positionGeometry.y.mul(tall), 0));
    gas.positionNode = laid(at);
    const spot = varying(positionGeometry.xy);
    const far = varying(mix(1, 0.3, smoothstep(7, 23, length(from))));
    const own = varying(vec3(tone.x, tone.z, at.y));
    const seen = Fn(() => {
      Discard(own.z.lessThan(POOL));
      const y = spot.y.toVar();
      const sway = mx_noise_float(vec3(y.mul(1.6).sub(c.time.mul(3.2)), own.y.mul(40), c.time.mul(0.7))).mul(y).mul(0.55);
      // A gas flame: widest a little way up, drawn out to a point, clear at its root.
      const wide = max(smoothstep(-0.25, 0.22, y).mul(y.oneMinus().max(0).pow(0.75)).mul(0.72), 0.001);
      const x = spot.x.add(sway).div(wide).toVar();
      const body = exp(x.mul(x).mul(-2.2)).mul(smoothstep(0.72, 1, y).oneMinus()).toVar();
      const inner = exp(x.mul(x).mul(-9)).mul(smoothstep(0.02, 0.16, y)).mul(smoothstep(0.3, 0.62, y).oneMinus());
      const strong = smoothstep(0.05, 0.5, own.x).mul(mirrored ? 0.55 : 1).mul(smoothstep(0, 0.1, y));
      if (paint.day) return vec4(mix(paint.glow, paint.core.mul(0.6), inner), body.mul(strong).mul(0.85).clamp(0, 1));
      const lit = paint.glow.mul(body.mul(1.5)).add(paint.core.mul(inner.mul(inner)).mul(0.75)).mul(strong).mul(own.x.mul(0.5).add(0.6)).mul(far);
      return vec4(light.finish(lit), 1);
    })().toVar();
    gas.colorNode = seen.rgb;
    gas.opacityNode = seen.a;
    const flames = new Mesh(flame, gas);
    flames.frustumCulled = false;
    // What is in the water is there before the water is laid over it.
    flames.renderOrder = mirrored ? 0.5 : 1.5;
    group.add(flames);
  }

  // Takes up how the ranks stand.
  function frame() {
    for (let i = 0; i < PIPES; i++) {
      stands.setY(i, ranks.tops[i]);
      tones.setX(i, ranks.burns[i]);
    }
    stands.needsUpdate = tones.needsUpdate = true;
  }
  return { group, frame };
}
