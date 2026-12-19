// Blown-up PVC, for pool toys: plastic that the light comes through, clear seen straight on
// and deep in its colour at its edges, with the far wall showing through the near one, and
// welds where its panels meet. A thing made of it is drawn two-sided and see-through, from
// a geometry whose points say what they are painted with and how far they are from a weld
// (`painted`, `joined`).
import { BufferAttribute, BufferGeometry } from 'three/webgpu';
import { attribute, cameraPosition, clamp, dot, exp, faceDirection, float, max, mix, normalize, positionWorld, pow, reflect, select, smoothstep, vec3 } from 'three/tsl';
import { KEY, daylight } from './flock.js';

// The plastic. How much light a wall seen straight on stops, as an exponent: seen at a
// glance the light goes through more of it, though never more than at this cosine.
const WALL = 0.85;
const GLANCE_LEAST = 0.1;
// Print, and a weld, stop this much of the light whatever the angle.
const PRINT = 0.94;
const WELDED = 0.85;
// A weld is this wide to each side, in the thing's own units, with a soft edge this wide.
const WELD = [0.012, 0.03];
// How far the pink deepens at a glance, where more plastic is looked through.
const DEEPENS = 0.55;
// The light on it: how much of the key light a wall facing it takes, how far round the
// wall the key reaches, how much comes through a wall turned from it, how much of the
// sky's own light it takes, and the least light there is.
const KEY_LIT = 0.85;
const WRAP = 0.35;
const COMES_THROUGH = 0.5;
const SKY_LIT = 0.55;
const LEAST = 0.03;
// Its gloss: how much of the sky it mirrors straight on, and at a glance; how tight the
// key light's spark is on it and how bright, and the same for the soft light round the spark.
const MIRROR_LEAST = 0.04;
const MIRROR_MOST = 0.85;
const SPARK = [320, 2.2];
const SHEEN = [22, 0.22];
// The far wall, seen from inside through the near one, shows this much of what it would.
const INSIDE = 0.8;

// One part of a thing made of it: a geometry, what each of its points is painted with
// (`paint(x, y, z)`, a colour and then how much it is print, 0 for the clear plastic), and
// how far each is from the part's weld (`weld(x, y, z)`, in the thing's own units), if it
// has one.
export function painted(geometry, paint, weld = null) {
  const at = geometry.attributes.position;
  const paints = new Float32Array(at.count * 4);
  const welds = new Float32Array(at.count);
  for (let i = 0; i < at.count; i++) {
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
    paints.set(typeof paint === 'function' ? paint(x, y, z) : paint, i * 4);
    welds[i] = weld ? weld(x, y, z) : 1;
  }
  geometry.setAttribute('paint', new BufferAttribute(paints, 4));
  geometry.setAttribute('weld', new BufferAttribute(welds, 1));
  return geometry;
}


// Painted parts as one geometry. The parts are let go.
export function joined(parts) {
  const count = parts.reduce((n, g) => n + g.attributes.position.count, 0);
  const lists = { position: new Float32Array(count * 3), normal: new Float32Array(count * 3), paint: new Float32Array(count * 4), weld: new Float32Array(count) };
  const index = [];
  let from = 0;
  for (const g of parts) {
    for (const [name, list] of Object.entries(lists)) list.set(g.attributes[name].array, from * g.attributes[name].itemSize);
    for (const i of g.index.array) index.push(i + from);
    from += g.attributes.position.count;
    g.dispose();
  }
  const whole = new BufferGeometry();
  whole.setAttribute('position', new BufferAttribute(lists.position, 3));
  whole.setAttribute('normal', new BufferAttribute(lists.normal, 3));
  whole.setAttribute('paint', new BufferAttribute(lists.paint, 4));
  whole.setAttribute('weld', new BufferAttribute(lists.weld, 1));
  whole.setIndex(index);
  return whole;
}

// Blown-up PVC, at a point whose normal in the world is `normal`: what it shows, and how
// much of what is behind it it hides. `sky(d)` is the scene's sky along a direction.
export function pvc(normal, sky) {
  const out = normalize(normal);
  const eye = normalize(cameraPosition.sub(positionWorld));
  // Seen from inside, the far wall: its normal turned to the eye.
  const near = faceDirection.greaterThan(0);
  const n = out.mul(faceDirection);
  const facing = clamp(dot(n, eye), 0, 1);
  const paint = attribute('paint', 'vec4');
  const weld = smoothstep(WELD[0], WELD[1], attribute('weld', 'float').abs()).oneMinus().mul(paint.w.oneMinus());

  // How much of the light behind it the wall stops: more at a glance, where more plastic
  // is looked through, and nearly all of it where it is printed or welded.
  const stopped = max(exp(float(-WALL).div(max(facing, GLANCE_LEAST))).oneMinus(), max(paint.w.mul(PRINT), weld.mul(WELDED)));
  const glance = facing.oneMinus();
  const clear = mix(paint.rgb, paint.rgb.mul(paint.rgb), glance.mul(DEEPENS)).mul(weld.mul(0.2).oneMinus());
  const dye = mix(clear, paint.rgb, paint.w);

  // The light on it: the key round the side that faces it, and through the side that
  // does not; and the sky's own.
  const { above, sun } = daylight(sky);
  const key = normalize(vec3(...KEY));
  const turned = dot(out, key);
  const lit = clamp(turned.add(WRAP).div(1 + WRAP), 0, 1).mul(KEY_LIT).add(clamp(turned.negate(), 0, 1).mul(COMES_THROUGH));
  const body = dye.mul(sun.mul(lit).add(above.mul(SKY_LIT)).add(LEAST));

  // Its gloss, on the outside only: the sky mirrored, and the key light's spark.
  const bounce = reflect(eye.negate(), n);
  const mirrored = pow(glance, 5).mul(MIRROR_MOST - MIRROR_LEAST).add(MIRROR_LEAST);
  const struck = max(dot(bounce, key), 0);
  const spark = sun.mul(pow(struck, SPARK[0]).mul(SPARK[1]).add(pow(struck, SHEEN[0]).mul(SHEEN[1])));
  const outside = mix(body, sky(bounce), mirrored).add(spark);
  return {
    colour: select(near, outside, body),
    opacity: select(near, clamp(stopped.add(stopped.oneMinus().mul(mirrored.add(spark.g))), 0, 1), stopped.mul(INSIDE)),
  };
}
