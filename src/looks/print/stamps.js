// Small printed marks for the flat pictures as exact shapes: lettering, bars, hatching, rings
// and crosses, gathered into one mesh. Each may be laid through a `map` of its own, from the
// plane it is set out on to the page, so that a number can lie on the side of a drawn machine.
import { BufferAttribute, BufferGeometry, Mesh, ShapeUtils, Vector2 } from 'three/webgpu';
import { Fn, attribute, float, mix, select, smoothstep, varying, vec4 } from 'three/tsl';
import { mx_noise_float } from '../lib/noise.js';
import { measure, outlinesOf } from './lettering.js';

const plain = (p) => p;
const inside = ([x, y], loop) => {
  let hit = false;
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
    const [a, b] = [loop[i], loop[j]];
    if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) hit = !hit;
  }
  return hit;
};

// `ink` in every option: 0 the ink, 1 the grey, 2 the accent, 3 the paper.
export function createStamps() {
  const at = [];
  const ink = [];
  const pins = [];
  // The corner that what comes next is pinned to: -1 or 1 across and up, 0 to stay where it is.
  let corner = [0, 0];
  function pin(x, y) {
    corner = [x, y];
  }
  function poly(loops, { map = plain, tint = 0, alpha = 1 } = {}) {
    // A loop inside an odd number of others is a hole in the smallest round it.
    const deep = loops.map((loop, i) => loops.filter((other, j) => j !== i && inside(loop[0], other)).length);
    loops.forEach((loop, i) => {
      if (deep[i] % 2) return;
      const holes = loops.filter((other, j) => deep[j] === deep[i] + 1 && inside(other[0], loop));
      const [outer, ...rest] = [loop, ...holes].map((each) => each.map(([x, y]) => new Vector2(x, y)));
      if (ShapeUtils.isClockWise(outer)) outer.reverse();
      for (const hole of rest) if (!ShapeUtils.isClockWise(hole)) hole.reverse();
      const all = [outer, ...rest].flat();
      for (const face of ShapeUtils.triangulateShape(outer, rest)) {
        for (const k of face) {
          at.push(...map([all[k].x, all[k].y]).slice(0, 2), 0);
          ink.push(tint, alpha);
          pins.push(...corner);
        }
      }
    });
  }
  // A line of lettering, `size` its capitals' height, (x, y) the start of its baseline.
  function text(words, { x = 0, y = 0, size = 0.01, face = 'tiny', align = 'left', turn = 0, map = plain, tint, alpha, ...rest } = {}) {
    const wide = measure(words, { size, face, ...rest });
    const from = align === 'right' ? -wide : align === 'centre' ? -wide / 2 : 0;
    const [s, k] = [Math.sin(turn), Math.cos(turn)];
    const set = ([u, v]) => { const [a, b] = [u * size + from, v * size]; return map([x + a * k - b * s, y + a * s + b * k]); };
    for (const { contours } of outlinesOf(words, { face, ...rest })) if (contours.length) poly(contours, { map: set, tint, alpha });
    return wide;
  }
  const bar = (x, y, w, h, options) => poly([[[x, y], [x + w, y], [x + w, y + h], [x, y + h]]], options);
  // A line from a to b, `w` thick.
  function line(a, b, w = 0.001, options = {}) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const n = [(-(b[1] - a[1]) / l) * (w / 2), ((b[0] - a[0]) / l) * (w / 2)];
    poly([[[a[0] + n[0], a[1] + n[1]], [b[0] + n[0], b[1] + n[1]], [b[0] - n[0], b[1] - n[1]], [a[0] - n[0], a[1] - n[1]]]], options);
  }
  function path(points, w, options) {
    for (let i = 0; i < points.length - 1; i++) line(points[i], points[i + 1], w, options);
  }
  function ring(x, y, r, w = 0.001, { from = 0, to = Math.PI * 2, ...options } = {}) {
    const n = Math.max(12, Math.round(r * 500));
    path(Array.from({ length: n + 1 }, (_, i) => { const a = from + ((to - from) * i) / n; return [x + Math.cos(a) * r, y + Math.sin(a) * r]; }), w, options);
  }
  function cross(x, y, r, w = 0.001, options) {
    line([x - r, y], [x + r, y], w, options);
    line([x, y - r], [x, y + r], w, options);
  }
  // A printer's registration mark, in the corner it is nearest to.
  function register(x, y, r = 0.012, options) {
    const was = corner;
    pin(Math.sign(x), Math.sign(y));
    cross(x, y, r, 0.001, options);
    ring(x, y, r * 0.55, 0.001, options);
    pin(...was);
  }
  // A slanting band of stripes, w by h.
  function hatch(x, y, w, h, { stripe = h * 0.6, ...options } = {}) {
    for (let k = -h; k < w; k += stripe * 2) {
      const loop = [[x + k, y], [x + k + stripe, y], [x + k + stripe + h, y + h], [x + k + h, y + h]].map(([a, b]) => [Math.min(Math.max(a, x), x + w), b]);
      poly([loop], options);
    }
  }
  function barcode(x, y, w, h, random, options) {
    for (let u = 0; u < w;) {
      const thick = (0.0007 + Math.floor(random() * 3) * 0.0007);
      bar(x + u, y, Math.min(thick, w - u), h, options);
      u += thick + 0.0007 + Math.floor(random() * 3) * 0.0007;
    }
  }
  // `shown`, a node, is how much of it is to be seen.
  function build(c, page, { order = 5, depth = 0, worn = 0.35, shown = float(1) } = {}) {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
    geometry.setAttribute('inked', new BufferAttribute(new Float32Array(ink), 2));
    geometry.setAttribute('pinned', new BufferAttribute(new Float32Array(pins), 2));
    const material = page.plain({});
    material.side = 2;
    const spot = attribute('position', 'vec3').xy;
    material.vertexNode = page.onPage(page.pinned(spot, attribute('pinned', 'vec2')), depth);
    const p = varying(spot);
    const inked = varying(attribute('inked', 'vec2'));
    material.fragmentNode = Fn(() => {
      const which = inked.x;
      const colour = select(which.lessThan(0.5), c.ink, select(which.lessThan(1.5), c.stops[1], select(which.lessThan(2.5), c.stops[2], c.background)));
      const wear = mx_noise_float(p.mul(230)).mul(0.6).add(mx_noise_float(p.mul(38)).mul(0.5));
      return vec4(colour, inked.y.mul(shown).mul(mix(1, smoothstep(-0.62, -0.34, wear), float(worn))));
    })();
    const mesh = new Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    return { mesh, dispose() { geometry.dispose(); material.dispose(); } };
  }
  return { pin, poly, text, bar, line, path, ring, cross, register, hatch, barcode, build };
}
