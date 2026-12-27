// Things seen past a black hole at the world's origin: where on the picture a point near it is
// seen, by the short way round and by the long way, and where a line of sight that passes it
// ends up. Both are read from tables worked out for where the camera stands (lib/lensing.js),
// so a thing is drawn as ordinary geometry, put where its light seems to come from, and is as
// sharp as any other.
import { DataTexture, FloatType, NearestFilter, RedFormat } from 'three/webgpu';
import { Fn, atan, clamp, cos, dot, exp, float, floor, int, ivec2, length, log, max, mix, normalize, select, sin, textureLoad, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { EXIT_LEAST, EXIT_STEPS, FURTHEST, NEAREST, PHI_STEPS, R_STEPS, TURN, createLensTables, shadowAngle } from './lensing.js';

// How far the camera has to move, as a share of its distance, for the tables to be worked out
// again: well under what shows.
const MOVED = 0.0004;
// The closest the eye is taken to stand.
const CLOSEST = 1.6;

const tableOf = (data, width, height) => {
  const texture = new DataTexture(data, width, height, RedFormat, FloatType);
  texture.minFilter = NearestFilter;
  texture.magFilter = NearestFilter;
  texture.needsUpdate = true;
  return texture;
};

// `eye` is the camera's place, a vec3 node; `distance` where it stands to begin with.
export function createBentLight(eye, distance = 24) {
  const tables = createLensTables();
  const image = tableOf(tables.image, R_STEPS, PHI_STEPS);
  const exits = tableOf(tables.exits, EXIT_STEPS, 1);
  const edge = uniform(0.1);
  let stood = 0;

  // Works the tables out for an eye `from` the hole, if it has moved.
  function stand(from) {
    const next = Math.max(from, CLOSEST);
    if (Math.abs(next - stood) < MOVED * next) return;
    stood = next;
    tables.stand(next);
    edge.value = shadowAngle(next);
    image.needsUpdate = true;
    exits.needsUpdate = true;
  }
  stand(distance);

  // How much further from the hole's middle than straight a point is seen, for (r, phi).
  // Read between the entries by hand: not every device filters whole floats.
  const further = Fn(([r, phi]) => {
    const across = clamp(log(r.div(NEAREST)).div(Math.log(FURTHEST / NEAREST)).mul(R_STEPS - 1), 0, R_STEPS - 1.001).toVar();
    const turned = phi.div(TURN).mul(PHI_STEPS).toVar();
    const down = clamp(turned.sub(1), 0, PHI_STEPS - 1.001).toVar();
    const at = ivec2(int(floor(across)), int(floor(down))).toVar();
    const t = vec2(across.sub(floor(across)), down.sub(floor(down))).toVar();
    const read = (x, y) => textureLoad(image, at.add(ivec2(x, y))).x;
    const found = mix(mix(read(0, 0), read(1, 0), t.x), mix(read(0, 1), read(1, 1), t.x), t.y);
    // Nothing is bent right in front of the hole.
    return found.mul(clamp(turned, 0, 1));
  });

  // Where the point `p` seems to be: along the way its light comes from, about as far off as
  // it is. `long` says the light went round the far side of the hole.
  const seen = Fn(([p, long]) => {
    const away = length(eye).toVar();
    const out = eye.div(away).toVar();
    const r = max(length(p), NEAREST).toVar();
    const along = dot(p, out).toVar();
    const side = p.sub(out.mul(along)).toVar();
    const off = max(length(side), 1e-5).toVar();
    const near = atan(off, along).toVar();
    const phi = mix(near, float(TURN).sub(near), long).toVar();
    const aside = side.div(off).mul(long.mul(-2).add(1)).toVar();
    const direct = atan(r.mul(sin(phi)), away.sub(r.mul(cos(phi))));
    const alpha = direct.add(further(r, phi)).toVar();
    const reach = mix(length(p.sub(eye)), away.add(r), long);
    return eye.add(out.mul(cos(alpha).negate()).add(aside.mul(sin(alpha))).mul(reach));
  });

  // What becomes of the line of sight `ray` (a direction): `xyz` is the way it is going once
  // it has left the hole behind and `w` how far outside the shadow it passed, in radians,
  // under 0 for one that fell in. The second is the way across the picture from the hole.
  const past = (ray) => {
    const away = length(eye);
    const out = eye.div(away).toVar();
    const along = dot(ray, out).toVar();
    const side = ray.sub(out.mul(along)).toVar();
    const off = max(length(side), 1e-6).toVar();
    const aside = side.div(off).toVar();
    const outside = atan(off, along.negate()).sub(edge).toVar();
    const x = clamp(log(max(outside, EXIT_LEAST).div(EXIT_LEAST)).div(log(float(Math.PI).sub(edge).div(EXIT_LEAST))).mul(EXIT_STEPS - 1), 0, EXIT_STEPS - 1.001).toVar();
    const i = int(floor(x)).toVar();
    const phi = mix(textureLoad(exits, ivec2(i, 0)).x, textureLoad(exits, ivec2(i.add(1), 0)).x, x.sub(floor(x))).toVar();
    return { gone: vec4(out.mul(cos(phi)).add(aside.mul(sin(phi))), outside), aside };
  };

  function dispose() {
    image.dispose();
    exits.dispose();
  }

  return { seen, past, edge, stand, dispose };
}
