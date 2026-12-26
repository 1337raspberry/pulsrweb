// The coating on the inside of a picture tube's glass: a picture of how brightly each point is
// glowing, kept from frame to frame. The spot's segments (lib/spot.js) are added to it as light
// and all of it fades with time. Two glows are kept apart, a quick flash in red and a long dim
// one in green, because a coating gives off both and they are coloured apart.
//
// A segment's light is the time the spot spent on it, spread along its length through a round
// soft spot. So a slow stretch is bright and a leap faint, a spot standing still burns, and
// the light is the same however the time is cut into frames.
import {
  AddEquation, CustomBlending, DoubleSide, DynamicDrawUsage, HalfFloatType, InstancedBufferAttribute, InstancedBufferGeometry,
  LinearFilter, Mesh, NodeMaterial, OneFactor, OrthographicCamera, PlaneGeometry, RGFormat, RenderTarget, Scene, SrcColorFactor, Vector2, ZeroFactor,
} from 'three/webgpu';
import { attribute, exp, float, length, max, positionGeometry, select, sign, sqrt, uniform, varying, vec2, vec4 } from 'three/tsl';
import { LIGHT, SEGMENT } from './spot.js';

// The tallest the picture is kept, in pixels: a soft line needs no more on a larger screen.
const TALLEST = 1440;
// Lengths here are in half heights of the picture. The spot's size, as the spread of its
// light at a line width of 1, and the least it may be in the picture's pixels, under which it
// would break into dots.
const SPOT = 0.0022;
const LEAST_SPOT = 0.7;
// How far from its middle a spot is drawn, in spreads.
const EDGE = 3.2;
// The seconds the spot takes over a half height when a line drawn once has a flash of 1.
const PACE = 0.00048;
// The time each glow takes to fall to about a third, in seconds, and the long one's light
// where the flash's is 1.
const FLASH_SEC = 0.022;
const LONG_SEC = 0.12;
const LONG = 0.045;

// The share of a normal spread's light on the near side of `s` (in spreads).
const upTo = (s) => sign(s).mul(sqrt(float(1).sub(exp(s.mul(s).mul(-2 / Math.PI))))).mul(0.5).add(0.5);

// `spot` is what createSpot() gave. `resolution` is the size in pixels of the picture the
// coating fills, `aspect` its width over its height and `lineWidth` the line width setting,
// all nodes.
export function createPhosphor({ spot, resolution, aspect, lineWidth }) {
  const target = new RenderTarget(1, 1, { depthBuffer: false, type: HalfFloatType, format: RGFormat, minFilter: LinearFilter, magFilter: LinearFilter, generateMipmaps: false });
  const plane = new PlaneGeometry(2, 2);
  const camera = new OrthographicCamera();
  const scene = new Scene();
  const drawn = (material, order, geometry) => {
    material.transparent = true;
    material.depthTest = false;
    material.depthWrite = false;
    material.fog = false;
    material.lights = false;
    material.side = DoubleSide;
    material.blending = CustomBlending;
    material.blendEquation = AddEquation;
    const mesh = new Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    scene.add(mesh);
    return mesh;
  };

  // The fade: what is there times what is left of each glow.
  const left = uniform(new Vector2());
  const fading = new NodeMaterial();
  fading.vertexNode = vec4(positionGeometry.xy, 0.5, 1);
  fading.fragmentNode = vec4(left, 1, 1);
  drawn(fading, 0, plane);
  fading.blendSrc = ZeroFactor;
  fading.blendDst = SrcColorFactor;

  // The segments, each a quad round the stretch the spot covered.
  const quads = new InstancedBufferGeometry();
  quads.index = plane.index;
  quads.setAttribute('position', plane.getAttribute('position'));
  const segments = new InstancedBufferAttribute(spot.segments, SEGMENT).setUsage(DynamicDrawUsage);
  const lights = new InstancedBufferAttribute(spot.lights, LIGHT).setUsage(DynamicDrawUsage);
  quads.setAttribute('segment', segments);
  quads.setAttribute('shine', lights);
  quads.instanceCount = 0;

  const segment = attribute('segment', 'vec4');
  const shine = attribute('shine', 'vec2');
  const square = vec2(aspect, 1);
  const from = segment.xy.mul(square);
  const way = segment.zw.mul(square).sub(from);
  // The spot as asked for, and as wide as the picture can show.
  const pixel = uniform(1);
  const asked = lineWidth.mul(SPOT);
  const wide = max(asked, pixel.mul(LEAST_SPOT));
  const far = length(way);
  const along = select(far.lessThan(1e-7), vec2(1, 0), way.div(max(far, 1e-7)));
  // Never quite nothing long, so that there is always a length to spread the light over.
  const long = max(far, wide.mul(0.05));
  const reach = wide.mul(EDGE);
  const s = positionGeometry.x.mul(long.mul(0.5).add(reach)).add(long.mul(0.5));
  const t = positionGeometry.y.mul(reach);
  const at = from.add(along.mul(s)).add(vec2(along.y.negate(), along.x).mul(t));
  const seen = varying(vec4(s.div(wide), t.div(wide), long.div(wide), 0));
  // How bright the segment is on its middle line, and how much of it is left in each glow at
  // the end of the frame.
  const strength = shine.x.div(long).div(PACE).mul(asked.div(wide));
  const glows = varying(vec2(exp(shine.y.div(-FLASH_SEC)), exp(shine.y.div(-LONG_SEC)).mul(LONG)).mul(strength));
  const lit = new NodeMaterial();
  lit.vertexNode = vec4(at.div(square), 0.5, 1);
  const cover = upTo(seen.x).sub(upTo(seen.x.sub(seen.z))).mul(exp(seen.y.mul(seen.y).mul(-0.5)));
  lit.fragmentNode = vec4(glows.mul(max(cover, 0)), 0, 0);
  const spots = drawn(lit, 1, quads);
  lit.blendSrc = OneFactor;
  lit.blendDst = OneFactor;

  let fresh = true;

  // Draws `count` of the spot's segments over what is left of the glow after `dt` seconds.
  // With `rehearsing` the picture is left as it was: it is drawn only for what draws it to
  // be compiled.
  function draw(renderer, count, dt, rehearsing = false) {
    const share = Math.min(1, TALLEST / Math.max(1, resolution.value.y));
    const w = Math.max(1, Math.round(resolution.value.x * share));
    const h = Math.max(1, Math.round(resolution.value.y * share));
    if (target.width !== w || target.height !== h) {
      target.setSize(w, h);
      pixel.value = 2 / h;
      fresh = true;
    }
    if (fresh) left.value.set(0, 0);
    else if (rehearsing) left.value.set(1, 1);
    else left.value.set(Math.exp(-dt / FLASH_SEC), Math.exp(-dt / LONG_SEC));
    fresh = false;
    quads.instanceCount = rehearsing ? 1 : count;
    spots.visible = quads.instanceCount > 0;
    if (rehearsing) spot.lights.fill(0, 0, LIGHT);
    if (spots.visible) {
      for (const each of [segments, lights]) {
        each.clearUpdateRanges();
        each.addUpdateRange(0, quads.instanceCount * each.itemSize);
        each.needsUpdate = true;
      }
    }
    const before = renderer.getRenderTarget();
    const mrt = renderer.getMRT();
    const clears = renderer.autoClear;
    renderer.setMRT(null);
    renderer.autoClear = false;
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(before);
    renderer.autoClear = clears;
    renderer.setMRT(mrt);
  }

  function dispose() {
    target.dispose();
    fading.dispose();
    lit.dispose();
    quads.dispose();
    plane.dispose();
  }

  return { texture: target.texture, target, draw, dispose };
}
