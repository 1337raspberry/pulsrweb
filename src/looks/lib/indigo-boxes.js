// Every box of the `indigo` look, cubes and columns alike, as one mesh drawn once: a box whose edges
// are rounded by the same width whatever its size, and any of whose upper edges may be left square so
// that it runs on into the box beside it. Its sides have a colour each, by which way they look, and
// slide from one to the next as it turns.
//
// It is seen from the corner with no perspective: the lines of the picture run along only three
// ways, and sizes do not change with distance. The page's camera has a perspective, so the picture is
// laid flat here, at the camera's own scale for what stands at the middle; opening the lens
// setting up lets the perspective back in.
import { BufferAttribute, DynamicDrawUsage, InstancedBufferGeometry, InstancedInterleavedBuffer, InterleavedBufferAttribute, Mesh, MeshBasicNodeMaterial, Vector2, Vector3 } from 'three/webgpu';
import {
  Fn, abs, attribute, cameraProjectionMatrix, cameraViewMatrix, clamp, cross, dot, exp, float, fract, max, min, mix, normalLocal, normalize, positionGeometry, pow, screenCoordinate, select, smoothstep,
  uniform, varying, vec2, vec3, vec4,
} from 'three/tsl';
import { toLinear } from './filter-kit.js';

// The most boxes at once: the columns of the longest path, and what else there is.
export const MOST = 640;
// The numbers of one box, by where each begins: its middle and how far its edges are rounded; half
// its size, and how much of that its foot is rounded; its turn; how far each upper edge
// is open, and by how much more than 1 the side under it has no foot to be dark at; its looks; and
// more of them. `along` is how far along the path it is, for the colour of a tile; in the solid
// form, where that has none, it is how much hotter the box is towards +z than in its middle, as
// `ramp` is towards +x, so that light runs over the joins without a step.
const EACH = 24;
export const AT = { middle: 0, round: 3, half: 4, foot: 7, turn: 8, open: 12, bright: 16, tile: 17, glass: 18, hot: 19, metal: 20, shade: 21, along: 22, ramp: 23 };
// Steps in the rounding of an edge, from the middle of it to the flat.
const ROUNDED = 2;
// The lens, as the tangent of half its angle, up to which the picture is quite flat, and from which it
// has all of its perspective.
const FLAT_TO = 0.15;
const DEEP_FROM = 0.75;
// A picture narrower than this share of its height is drawn smaller, so that the whole width of the
// form, some 9.4 world units, still fits in it at the framing the look opens with.
const NARROW = 0.84;
// How far a side is shaded as if it were cushioned: a cube's, and a column's.
const CUSHION = { cube: 0.46, tile: 0.2 };

// A box with sides of 2, each side a grid that takes in half of the roundings along its edges. The
// place of a corner is in `position`, and the way out of it in `normal`.
function boxGeometry() {
  const at = [];
  const facing = [];
  const index = [];
  const places = [];
  for (const end of [-1, 1]) for (let i = 0; i <= ROUNDED; i++) places.push([end, end < 0 ? Math.tan((-Math.PI / 4) * (1 - i / ROUNDED)) : Math.tan((Math.PI / 4) * (i / ROUNDED))]);
  const m = places.length;
  for (let axis = 0; axis < 3; axis++) for (const sign of [-1, 1]) {
    const first = at.length / 3;
    const [u, v] = [(axis + 1) % 3, (axis + 2) % 3];
    for (const [cu, nu] of places) for (const [cv, nv] of places) {
      const c = [0, 0, 0];
      const n = [0, 0, 0];
      [c[axis], c[u], c[v]] = [sign, cu, cv];
      [n[axis], n[u], n[v]] = [sign, nu, nv];
      const l = Math.hypot(...n);
      at.push(...c);
      facing.push(...n.map((x) => x / l));
    }
    for (let i = 0; i < m - 1; i++) for (let j = 0; j < m - 1; j++) {
      const a = first + i * m + j;
      const [b, c, d] = [a + 1, a + m, a + m + 1];
      // Counter-clockwise seen from outside.
      if (sign > 0) index.push(a, c, b, b, c, d);
      else index.push(a, b, c, b, d, c);
    }
  }
  return { at: new Float32Array(at), facing: new Float32Array(facing), index: new Uint16Array(index) };
}

const turnedBy = (q, v) => v.add(cross(q.xyz, cross(q.xyz, v).add(v.mul(q.w))).mul(2));

// Where a point of the world is on the picture, laid flat.
export const flatly = Fn(([at]) => {
  const seen = cameraViewMatrix.mul(vec4(at, 1)).toVar();
  const away = seen.z.negate();
  // How far off the middle of the look is.
  const middle = cameraViewMatrix.element(3).z.negate().toVar();
  const deep = smoothstep(FLAT_TO, DEEP_FROM, float(1).div(cameraProjectionMatrix.element(1).y));
  const [a, b] = [cameraProjectionMatrix.element(2).z, cameraProjectionMatrix.element(3).z];
  // The depth the camera would have given it, as a straight line through the middle.
  const lined = a.negate().add(b.div(middle)).sub(b.div(middle.mul(middle)).mul(away.sub(middle))).mul(middle);
  const fitted = vec2(cameraProjectionMatrix.element(0).x, cameraProjectionMatrix.element(1).y).toVar();
  fitted.mulAssign(min(fitted.y.div(fitted.x).div(NARROW), 1));
  return vec4(
    seen.xy.mul(fitted),
    mix(lined, a.mul(seen.z).add(b), deep), mix(middle, away, deep),
  );
});

// Moves each pixel by up to half a step, too fine to see, so that slow falls do not show bands.
export const evened = (shown) => shown.add(fract(fract(dot(screenCoordinate.xy, vec2(0.06711056, 0.00583715))).mul(52.9829189)).sub(0.5).div(255));

// `paint` is from indigo-paint.js. What moves everything at once is in `all`: `scale`, how large
// a cell is; `squash`, how far it is pressed down towards `foot`; `nudge`, how far it is pushed;
// `sweep`, where a band of light stands that crosses it, and `glare`, how strong that is.
export function createBoxes(paint) {
  const shape = boxGeometry();
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(shape.at, 3));
  geometry.setAttribute('normal', new BufferAttribute(shape.facing, 3));
  geometry.setIndex(new BufferAttribute(shape.index, 1));
  const data = new Float32Array(MOST * EACH);
  const held = new InstancedInterleavedBuffer(data, EACH, 1).setUsage(DynamicDrawUsage);
  const NAMES = ['laid', 'sized', 'swung', 'opened', 'looks', 'more'];
  NAMES.forEach((name, i) => geometry.setAttribute(name, new InterleavedBufferAttribute(held, 4, i * 4)));
  geometry.instanceCount = 0;
  const [laid, sized, swung, opened, looks, more] = NAMES.map((name) => attribute(name, 'vec4'));
  const all = { scale: uniform(1), squash: uniform(0), foot: uniform(-2.5), nudge: uniform(new Vector3()), sweep: uniform(-99), glare: uniform(new Vector2(0.65, 0)) };

  const corner = positionGeometry;
  const turning = swung.toVar();
  const round = vec3(select(corner.x.lessThan(0), opened.x, opened.y).min(1), select(corner.y.lessThan(0), sized.w, float(1)), select(corner.z.lessThan(0), opened.z, opened.w).min(1)).mul(laid.w);
  const own = Fn(() => {
    const r = min(round, sized.xyz).toVar();
    return corner.mul(sized.xyz.sub(r)).add(normalLocal.mul(r));
  })().toVar();
  const free = turnedBy(turning, own).add(laid.xyz).toVar();
  const world = Fn(() => {
    const p = free.mul(all.scale).add(all.nudge).toVar();
    return vec3(p.x.mul(all.squash.mul(0.35).add(1)), all.foot.add(p.y.sub(all.foot).mul(all.squash.oneMinus())), p.z.mul(all.squash.mul(0.35).add(1)));
  })();

  const material = new MeshBasicNodeMaterial();
  // It is drawn with what is transparent only to come after the glass behind it.
  material.transparent = true;
  material.depthWrite = true;
  material.vertexNode = flatly(world);
  // What a pixel is told: which way it looks, which way out of the box that is, where between the
  // box's corners it lies, how high it is over the foot, and where along the band of light.
  const facing = varying(turnedBy(turning, normalLocal));
  const out = varying(vec4(normalLocal, own.y.add(sized.y)));
  const pillow = varying(vec4(turnedBy(turning, corner), dot(free, vec3(0.45, -0.35, 0.25)).mul(all.scale)));
  const [seen, told] = [varying(looks), varying(more)];
  const slope = varying(corner.x.mul(more.w).add(corner.z.mul(more.z)).mul(more.x.greaterThan(0.999).toFloat()));

  const past = (open, towards) => open.sub(1).max(0).mul(towards.greaterThan(0.8).toFloat());
  const footless = varying(past(opened.x, normalLocal.x.negate()).add(past(opened.y, normalLocal.x)).add(past(opened.z, normalLocal.z.negate())).add(past(opened.w, normalLocal.z)));

  // The six sides' colours, by the square of how far a side looks each way: these add up to 1.
  const six = (n, [top, left, right]) => {
    const a = n.mul(n);
    // Seen from below, or from behind while it turns, a side is in the shade.
    const under = right.mul(0.62);
    return mix(under, top, smoothstep(-0.12, 0.12, n.y)).mul(a.y).add(mix(mix(under, right, 0.75), left, smoothstep(-0.12, 0.12, n.z)).mul(a.z)).add(mix(mix(left, right, 0.3), right, smoothstep(-0.12, 0.12, n.x)).mul(a.x));
  };

  material.colorNode = Fn(() => {
    const n = normalize(facing).toVar();
    const way = abs(out.xyz);
    const [bright, tile, glass, hot] = [seen.x, seen.y, seen.z, seen.w];
    const [metal, shaded, along, high] = [told.x, told.y, told.z, out.w];
    const edge = max(way.x, max(way.y, way.z)).oneMinus();
    const soft = normalize(n.add(pillow.xyz.mul(mix(CUSHION.cube, CUSHION.tile, tile)).mul(metal.oneMinus()))).toVar();
    const lit = max(dot(soft, normalize(vec3(-0.25, 0.95, 0.55))), 0).toVar();
    const glint = pow(max(dot(soft, normalize(vec3(0.05, 0.8, 0.6))), 0), 14).toVar();
    const rim = smoothstep(0.02, 0.26, edge).toVar();
    const sides = paint.sides;

    const c = mix(six(n, sides), six(soft, sides), 0.75).toVar();
    c.addAssign(sides[0].sub(c).mul(glint.mul(0.45)));
    c.assign(mix(c, paint.edge, rim.mul(lit.mul(0.6).add(0.16))));
    // A tile is a flat print of one colour on its end, and its sides fall away from that into the dark.
    const printed = mix(mix(paint.tiles[0], paint.tiles[1], clamp(along.mul(2), 0, 1)), paint.tiles[2], clamp(along.mul(2).sub(1), 0, 1));
    const cap = smoothstep(0.8, 0.98, out.y);
    const foot = smoothstep(0, 0.9, high);
    const tiled = mix(c.mul(mix(foot.mul(0.66).add(0.34), foot.mul(0.25).add(0.75), paint.day)), mix(c, printed, rim.mul(0.55).oneMinus()), cap);
    c.assign(mix(c, tiled, tile));

    const g = mix(six(n, paint.glass), six(soft, paint.glass), 0.8).toVar();
    g.addAssign(paint.edge.sub(g).mul(rim.mul(lit.mul(0.34).add(0.1)).add(glint.mul(0.14))));
    c.assign(mix(c, g, glass));

    // The one solid thing: a slow fall of light over the whole of it, pale edges, and a dark foot.
    const slow = pillow.w.mul(0.5).add(0.7).sin().mul(0.5).add(0.5);
    const m = mix(c.mul(0.74), mix(c, paint.edge, 0.42), slow.mul(lit.mul(0.75).add(0.25))).toVar();
    m.assign(mix(m, paint.edge, rim.mul(0.55)));
    m.mulAssign(mix(1, smoothstep(-0.3, 0.55, high), mix(0.55, 0.2, paint.day).mul(cap.oneMinus()).mul(footless.oneMinus())));
    c.assign(mix(c, m, metal));
    const off = pillow.w.sub(all.sweep);
    const band = exp(off.mul(off).mul(-0.75)).mul(all.glare.x).mul(lit.mul(0.6).add(0.4)).mul(mix(0.4, 1, metal));
    const shine = mix(paint.hot, vec3(1), paint.day);
    c.assign(mix(c, shine, clamp(band.add(all.glare.y), 0, 1)));

    // What is hot goes through the palette's palest colour on its way to white.
    const heat = clamp(hot.add(slope).mul(mix(1, mix(foot.mul(foot).mul(0.6), 1, cap), tile)), 0, 1).toVar();
    c.assign(mix(c, mix(mix(sides[0], paint.edge, clamp(heat.mul(2), 0, 1)), paint.hot, clamp(heat.mul(2).sub(1), 0, 1)), smoothstep(0, 0.75, heat)));
    // Glass on a light page is all but white already.
    c.mulAssign(mix(bright, 1, glass.mul(paint.day)));
    c.assign(mix(c, mix(paint.page, sides[2], paint.day.mul(0.5)).mul(0.9), shaded));
    return toLinear(evened(clamp(c, 0, 1)));
  })();

  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;

  const boxes = {
    mesh, all, data, count: 0,
    clear() { boxes.count = 0; },
    // Adds a box with everything at its usual value and gives back where its numbers begin.
    add(at, half, round, turn) {
      const o = Math.min(boxes.count, MOST - 1) * EACH;
      boxes.count = Math.min(boxes.count + 1, MOST);
      data.set([at[0], at[1], at[2], round, half[0], half[1], half[2], 1, turn[0], turn[1], turn[2], turn[3], 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0], o);
      return o;
    },
    send() {
      geometry.instanceCount = boxes.count;
      held.needsUpdate = true;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
  return boxes;
}
