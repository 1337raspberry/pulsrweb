// The orb of the `duke` look as it is drawn (its shape is worked out in duke-orb.js): a ball, its horns
// and its globules run together into one surface, which is walked to in each pixel of a square laid
// over it. The side that faces the eye burns white and turns to the glow's colour at its edges; what
// stands out behind is dark glass with a bright edge.
import { BufferGeometry, Float32BufferAttribute, Mesh, MeshBasicNodeMaterial, Vector2, Vector3 } from 'three/webgpu';
import {
  Break, Discard, Fn, If, Loop, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, clamp, countTrailingZeros, dot, exp, float, inverseSqrt, int, length, log, max, min, mix, normalize, positionGeometry, reflect, smoothstep, sqrt, uint, uniform, uniformArray, varying, vec3, vec4,
} from 'three/tsl';
import { LOOSE, MOST } from './duke-orb.js';

// How softly the parts run into one another, how far beyond itself one still draws the others to
// it, and how far beyond them all the surface they make together may stand, in world units.
export const MELD = 0.13;
const REACH = 0.52;
const REST = Math.exp(-REACH / MELD);
const SWELL = 0.33;
// How much fatter three parts in one place are than one, which is as many as meet away from the ball.
const CROWDED = MELD * Math.log(3);
// The most steps a ray takes, the share of the distance it trusts, the least it moves on, in world
// units, and how near it must come to have arrived, in pixels.
const STEPS = 72;
const TRUST = 0.9;
const LEAST = 0.004;
// Nor does it move on by less than this many pixels, or one that runs along a horn's side spends its
// steps there and never comes to what lies behind.
const STRIDE = 1.2;
const NEAR = 0.4;
// How bright the side that faces the eye is, against a glow of 1, and how much more it is in a
// flood of light.
const BURNS = 1.9;
const FLOODED = 2.6;
// How much of the ball's light comes through a globule that passes before it, 1 all of it.
const THROUGH = 0.8;

const at = new Vector3();
const centre = new Vector3();
// The square that holds all that `camera` sees of the orb, laid through the orb's middle and facing
// the camera: its own middle, across and up from the orb's, and half its width and height.
export function squareOver(orb, camera) {
  let [x0, x1, y0, y1] = [9, -9, 9, -9];
  centre.copy(orb.middle).applyMatrix4(camera.matrixWorldInverse);
  const deep = Math.max(-centre.z, 1);
  const take = (x, y, z, r) => {
    at.set(x, y, z).applyMatrix4(camera.matrixWorldInverse);
    // Brought to the plane the square lies in, as the lens has it.
    const share = deep / Math.max(-at.z - r, 0.4);
    const wide = r * share * 1.06;
    x0 = Math.min(x0, at.x * share - wide);
    x1 = Math.max(x1, at.x * share + wide);
    y0 = Math.min(y0, at.y * share - wide);
    y1 = Math.max(y1, at.y * share + wide);
  };
  for (let i = 0; i < orb.count; i++) {
    const [h, s] = [orb.heads[i], orb.spans[i]];
    take(h.x, h.y, h.z, h.w + CROWDED);
    if (s.x || s.y || s.z) take(h.x + s.x, h.y + s.y, h.z + s.z, h.w * (s.w % 1) + CROWDED);
  }
  return { x: (x0 + x1) / 2 - centre.x, y: (y0 + y1) / 2 - centre.y, wide: (x1 - x0) / 2, tall: (y1 - y0) / 2 };
}

export function createMarch(orb, light, paint) {
  const heads = uniformArray(orb.heads, 'vec4');
  const spans = uniformArray(orb.spans, 'vec4');
  const count = uniform(1, 'int');
  // How wide a pixel is at a distance of one, and the square the orb is in: its middle in the
  // camera's own axes about the orb's middle, and half its size.
  const pixel = uniform(0.001);
  const boxAt = uniform(new Vector2());
  const boxHalf = uniform(new Vector2(1, 1));
  const { glow, flood, middle, radius } = light;
  const { day } = paint;

  // How strongly part `k` pulls on `p`, 1 on its own bare surface and nothing from REACH on, with
  // how far off it is and the way out of it.
  const pull = (p, k) => {
    const a = heads.element(k).toVar();
    const b = spans.element(k).toVar();
    const q = p.sub(a.xyz).toVar();
    const square = max(dot(b.xyz, b.xyz), 1e-5).toVar();
    const s = clamp(dot(q, b.xyz).div(square), 0, 1).toVar();
    const thin = b.w.fract().toVar();
    const slope = a.w.mul(thin.oneMinus()).toVar();
    q.subAssign(b.xyz.mul(s));
    const l = max(length(q), 1e-4).toVar();
    // A side that narrows is nearer than it seems from the horn's own line.
    const e = l.sub(a.w.mul(mix(1, thin, s))).mul(inverseSqrt(slope.mul(slope).div(square).add(1))).toVar();
    return { e, share: max(exp(e.div(-MELD)).sub(REST), 0), out: q.div(l), loose: b.w.div(LOOSE).floor() };
  };
  // Goes through the parts whose bits are set in `set`.
  const through = (set, body) => {
    const left = set.toVar();
    Loop({ start: int(0), end: int(MOST), type: 'int', condition: '<', name: 'nth' }, () => {
      If(left.equal(uint(0)), () => { Break(); });
      const k = int(countTrailingZeros(left)).toVar();
      left.assign(left.bitAnd(left.sub(uint(1))));
      body(k);
    });
  };

  const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  const inView = vec4(cameraViewMatrix.mul(vec4(middle, 1)).xyz.add(vec3(boxAt.add(positionGeometry.xy.mul(boxHalf)), 0)), 1);
  material.vertexNode = cameraProjectionMatrix.mul(inView);
  const seenAt = varying(middle.add(vec4(vec3(boxAt.add(positionGeometry.xy.mul(boxHalf)), 0), 0).mul(cameraViewMatrix).xyz), 'dukeOrbAt');

  const seen = Fn(() => {
    const eye = cameraPosition;
    const way = normalize(seenAt.sub(eye)).toVar();
    // Which parts this ray comes near enough to for them to matter, and between where it may meet
    // the surface.
    const kept = uint(0).toVar();
    const from = float(1e4).toVar();
    const to = float(0).toVar();
    Loop({ start: int(0), end: count, type: 'int', condition: '<', name: 'k' }, ({ k }) => {
      const a = heads.element(k).toVar();
      const b = spans.element(k).toVar();
      const rel = a.xyz.sub(eye).toVar();
      const slant = dot(way, b.xyz).toVar();
      const square = dot(b.xyz, b.xyz).toVar();
      const s = clamp(slant.mul(dot(way, rel)).sub(dot(b.xyz, rel)).div(max(square.sub(slant.mul(slant)), 1e-5)), 0, 1);
      const at = rel.add(b.xyz.mul(s)).toVar();
      const along = dot(at, way).toVar();
      const miss = dot(at, at).sub(along.mul(along)).toVar();
      const round = a.w.add(REACH).toVar();
      If(miss.lessThan(round.mul(round)), () => {
        kept.assign(kept.bitOr(uint(1).shiftLeft(uint(k))));
        const swell = a.w.add(SWELL).toVar();
        const inside = swell.mul(swell).sub(miss).toVar();
        If(inside.greaterThan(0), () => {
          const half = sqrt(inside).add(slant.abs()).toVar();
          from.assign(min(from, along.sub(half)));
          to.assign(max(to, along.add(half)));
        });
      });
    });
    Discard(from.greaterThan(to));

    const field = (p) => {
      const nearest = float(1e3).toVar();
      const all = float(REST).toVar();
      through(kept, (k) => {
        const { e, share } = pull(p, k);
        nearest.assign(min(nearest, e));
        all.addAssign(share);
      });
      // Further off it is only known to be no nearer than this.
      return max(log(all).mul(-MELD), nearest.sub(SWELL));
    };
    const t = from.toVar();
    const best = float(1e3).toVar();
    const bestAt = from.toVar();
    Loop({ start: int(0), end: int(STEPS), type: 'int', condition: '<', name: 'step' }, () => {
      const d = field(eye.add(way.mul(t))).toVar();
      const by = d.div(t.mul(pixel)).toVar();
      If(by.lessThan(best), () => { best.assign(by); bestAt.assign(t); });
      If(by.lessThan(NEAR), () => { Break(); });
      t.addAssign(max(d.mul(TRUST), max(t.mul(pixel).mul(STRIDE), LEAST)));
      If(t.greaterThan(to), () => { Break(); });
    });
    // Back out to the skin from where the last step came through it: twice, as a ray that skims it
    // goes a long way in for a little depth.
    for (let i = 0; i < 2; i++) If(best.lessThan(0), () => { bestAt.addAssign(field(eye.add(way.mul(bestAt))).min(0).mul(1.5)); });
    // A near miss is part of a softened edge.
    const cover = clamp(float(1 + NEAR).sub(best), 0, 1).toVar();
    Discard(cover.lessThan(0.02));

    const p = eye.add(way.mul(bestAt)).toVar();
    const out = vec3(0).toVar();
    const loose = float(0).toVar();
    const sum = float(1e-4).toVar();
    through(kept, (k) => {
      const { share, out: own, loose: free } = pull(p, k);
      out.addAssign(own.mul(share));
      loose.addAssign(free.mul(share));
      sum.addAssign(share);
    });
    loose.divAssign(sum);
    const n = normalize(out).toVar();
    const facing = clamp(dot(n, way).negate(), 0, 1).toVar();
    // How far towards the eye it stands from the orb's middle, in the ball's own radii.
    const front = dot(p.sub(middle), way).negate().div(radius).toVar();
    const lit = (day ? smoothstep(-0.62, 0.06, front.add(facing.mul(0.3))) : smoothstep(-0.42, -0.06, front.add(facing.mul(0.12)))).toVar();
    const edge = float(1).sub(facing).toVar();

    if (day) {
      // In a white room it is a thing of strong colour: deepest where it turns away, and wet with
      // the light overhead.
      const deep = paint.core.mul(paint.core).mul(0.45);
      const body = mix(deep, paint.core, smoothstep(0.05, 0.75, facing).mul(lit.mul(0.65).add(0.35))).toVar();
      body.assign(mix(body, mix(paint.core, vec3(1), 0.35), glow.mul(0.4).mul(smoothstep(0.35, 1, facing)).mul(lit)));
      const shine = clamp(dot(reflect(way, n), normalize(vec3(0.35, 0.86, 0.38))), 0, 1);
      body.addAssign(shine.pow(30).mul(0.55).add(shine.pow(4).mul(0.08)));
      // A drop burns it white, but for its edges, which keep its colour. The globules stay as they are.
      const globule = mix(body, mix(deep, paint.glow, 0.4), 0.6);
      const white = mix(vec3(1), paint.core, smoothstep(0.35, 1, edge).mul(0.55));
      return vec4(mix(mix(body, white, flood.mul(0.85)), globule, loose), cover);
    }
    // White with light where it faces the eye and the glow's own colour where it turns away or stands
    // further back, so that it is round and one horn reads before another.
    const bright = glow.mul(BURNS).add(0.6).add(flood.mul(FLOODED)).toVar();
    const burning = mix(paint.glow.mul(0.8), paint.core, smoothstep(0.22, 0.98, facing).mul(0.72).add(smoothstep(-0.2, 1.3, front).mul(0.28))).mul(bright).toVar();
    // A low flame is nearer the glow's colour, and a high one is all its own.
    burning.assign(mix(paint.glow.mul(bright).mul(facing.mul(0.4).add(0.7)), burning, smoothstep(0.5, 2.1, bright).mul(0.65).add(0.35)));
    // Behind, all but black glass: a very little of the light inside comes through where it is looked
    // at squarely, and the glow about it runs along the rim.
    const glass = paint.metal.mul(bright).mul(facing.pow(4).mul(0.045).add(0.003)).toVar();
    glass.addAssign(paint.glow.mul(bright).mul(edge.pow(3.6)).mul(0.6));
    const colour = mix(glass, burning, lit).toVar();
    // A globule is out of the light, and only takes its colour from it: a deep green bead, brighter
    // on the side the orb is on, that lets through a little of what is behind it.
    const free = smoothstep(0.55, 0.95, loose).toVar();
    const turned = clamp(dot(n, normalize(middle.sub(p))).mul(0.5).add(0.5), 0, 1);
    colour.assign(mix(colour, paint.metal.mul(glow.mul(0.4).add(0.07).add(flood.mul(1.1))).mul(turned.mul(turned).mul(1.1).add(facing.mul(0.4)).add(0.5)), free));
    // One that passes before the ball is lit through by it, or it would be a dark hole in the light.
    const ahead = middle.sub(eye).toVar();
    const past = length(ahead.sub(way.mul(dot(ahead, way)))).div(radius);
    const before = free.mul(smoothstep(0.85, 1.3, past).oneMinus()).mul(smoothstep(0, 0.6, front));
    colour.assign(mix(colour, burning, before.mul(THROUGH)));
    return vec4(light.finish(colour), cover.mul(mix(1, facing.mul(0.3).add(0.62), free)));
  })().toVar();
  material.colorNode = seen.rgb;
  material.opacityNode = seen.a;

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;

  // Lays the square over the orb for `camera`, `high` pixels high.
  function lay(camera, high) {
    count.value = orb.count;
    pixel.value = (2 * Math.tan((camera.fov * Math.PI) / 360)) / high;
    const { x, y, wide, tall } = squareOver(orb, camera);
    boxAt.value.set(x, y);
    boxHalf.value.set(wide, tall);
  }
  return { mesh, lay };
}
