// What is behind the reactor chamber's machinery: darkness with slow fog in it, lit by the blob. It
// is laid through the room itself, on two shells round the blob, so that it moves as it should
// when the camera does. By day it is a white room with a little of the blob's colour in the air.
import { BufferGeometry, Float32BufferAttribute, Mesh, MeshBasicNodeMaterial } from 'three/webgpu';
import {
  Fn, cameraPosition, cameraProjectionMatrixInverse, cameraWorldMatrix, clamp, dot, exp, float, length, max, mix, normalize, positionGeometry, smoothstep, sqrt, varying, vec3, vec4,
} from 'three/tsl';
import { mx_noise_float } from './noise.js';

// How far from the blob each shell of fog is, how finely it is drawn, in folds to a unit, how fast
// it drifts, in units a second, and how much of the light it has.
const SHELLS = [{ far: 8.5, folds: 0.17, drifts: 0.16, share: 1 }, { far: 17, folds: 0.1, drifts: 0.22, share: 0.6 }];
// How bright the fog is against a glow of 1, and how much of that is there with no sound at all.
const LIT = 0.062;
const REST = 0.07;
// The same by day, when the air only takes a tint.
const DAY_REST = 0.4;
// How far a line of sight may keep from the blob before the fog on it has half the light.
const SPREAD = 5.5;

export function createFog(c, light, paint) {
  const material = new MeshBasicNodeMaterial({ depthTest: false, depthWrite: false });
  material.vertexNode = vec4(positionGeometry.xy, 0.5, 1);
  const ways = varying(cameraWorldMatrix.mul(vec4(cameraProjectionMatrixInverse.mul(vec4(positionGeometry.xy, 0.5, 1)).xyz, 0)).xyz, 'dukeFogWay');
  material.colorNode = Fn(() => {
    const eye = cameraPosition;
    const way = normalize(ways).toVar();
    const to = light.middle.sub(eye).toVar();
    const along = dot(to, way).toVar();
    const off = length(to.sub(way.mul(along))).toVar();
    const thick = float(0).toVar();
    SHELLS.forEach(({ far, folds, drifts, share }, i) => {
      // Where the ray leaves the shell, behind the blob.
      const reach = along.add(sqrt(max(float(far * far).sub(off.mul(off)), 0))).toVar();
      const p = eye.add(way.mul(reach)).toVar();
      const q = p.mul(folds).add(vec3(c.time.mul(drifts * folds), c.time.mul(-0.02), i * 7.3)).toVar();
      const bend = mx_noise_float(q).toVar();
      // One fold laid over another, bent by the first, so that it hangs in wisps and not in clots.
      const wisp = mx_noise_float(q.mul(vec3(2.1, 3.1, 2.1)).add(bend.mul(0.9)).add(vec3(3.7, 1.3, 8.1))).toVar();
      // Seen from outside it, a shell thins out before its edge.
      thick.addAssign(smoothstep(paint.day ? -0.42 : -0.25, 0.75, bend.add(wisp.mul(0.55))).mul(share).mul(smoothstep(far * 0.6, far * 0.98, off).oneMinus()));
    });
    const spread = float(1).div(off.mul(off).div(SPREAD * SPREAD).add(1)).toVar();
    const rest = paint.day ? DAY_REST : REST;
    const power = light.power.mul(1 - rest).add(rest).toVar();
    const air = light.airlight(eye, way, float(60)).toVar();
    // A drop's shock presses the fog bright where it passes.
    const passing = off.sub(light.shock).mul(0.55).toVar();
    const pressed = exp(passing.mul(passing).negate()).mul(light.shocked).toVar();
    if (paint.day) {
      const body = mix(paint.room, paint.room.mul(0.74), clamp(thick.mul(0.5), 0, 1).mul(mix(0.6, 1, way.y.mul(-0.5).add(0.5)))).toVar();
      body.assign(mix(body, paint.glow, clamp(thick.mul(spread).mul(power).mul(0.09).add(pressed.mul(0.4)), 0, 0.6)));
      return mix(body, paint.glow, light.inkOf(air));
    }
    const body = paint.room.mul(0.5).toVar();
    body.addAssign(mix(paint.far, paint.metal, 0.55).mul(thick.mul(thick).mul(spread)).mul(power.mul(LIT).add(pressed.mul(0.35))));
    body.addAssign(light.hazed(air).mul(thick.mul(0.16).add(0.9)));
    return light.finish(body);
  })();
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  // Over the page's own plain backdrop, which is at -1, and behind everything else.
  mesh.renderOrder = -0.5;
  return { mesh };
}
