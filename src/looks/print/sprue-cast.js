// What `sprue` is moulded of: plastic under a studio lamp, for the round bars of the runners
// and for the parts, which are flat drawings of a height that tilt and jump in depth.
import {
  DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, NodeMaterial, PlaneGeometry,
} from 'three/webgpu';
import {
  abs, attribute, clamp, cos, dot, exp, float, floor, fract, fwidth, int, max, min, mix, mod, normalize, positionGeometry, sin, smoothstep, step, varying, vec2, vec3, vec4,
} from 'three/tsl';
import { mx_noise_float } from '../lib/noise.js';
import { LAID, ink } from './label-kit.js';

// The lamp: a wide soft box up to the left. Which way it lies from the page, and where and how
// large its reflection is, by how far a surface leans.
const LAMP = normalize(vec3(-0.5, 0.78, 0.95));
const BOX_AT = vec2(-0.36, 0.5);
const BOX_HALF = vec2(0.34, 0.15);
// How much nearer a thing one height above the page looks.
export const NEARS = 1.15;
// How far a part's shadow falls for each height it stands off the page.
const FALLS = vec2(0.42, -0.62);

// Plastic of a colour, its surface leaning as `n` says (z towards the reader). `hollow` is how
// deep in a groove the point lies, and `gloss` from satin at 0 to polished at 1.
export function plastic(colour, n, hollow, gloss) {
  const lit = dot(n, LAMP).toVar();
  const lean = n.xy.mul(n.z).mul(2).toVar();
  const off = lean.sub(BOX_AT).toVar();
  // The box hangs askew.
  const at = abs(vec2(off.x.mul(0.82).add(off.y.mul(0.57)), off.y.mul(0.82).sub(off.x.mul(0.57)))).sub(BOX_HALF);
  const box = smoothstep(-0.05, 0.1, max(at.x, at.y)).oneMinus();
  const body = colour.mul(clamp(lit, 0, 1).mul(0.92).add(0.24).add(n.y.mul(0.1)));
  const dark = clamp(hollow, 0, 1).mul(0.72).oneMinus();
  return body.mul(dark).add(vec3(1, 0.985, 0.95).mul(box.mul(mix(0.16, 0.62, gloss)).mul(dark)));
}

// The parts, drawn from `atlas` (heights in red) and `coat` (three inks). `most` is how many at
// once. `set(i, state)` moves one and `dress(i, looks)` says what it is; `mesh` draws the parts
// and `shadows` what they throw on the page.
//
//   tints      colours by plastic, four to a kit, the last of them clear
//   paints     the same for what a part is painted in: [coat, second, lettering, bright]
//   heat       heat(x), the colour of plastic at a temperature from 0 to 1
//   soft       a node, how dark a shadow is on this page
//   lets       a node, 1 where the accent too is moulded clear
//   lamps      lamps(y), how bright the lamps of a machine burn at a height on the page
export function createCast(page, { most, order, atlas, coat, size, tints, paints, heat, soft, lets, lamps }) {
  const geometry = new InstancedBufferGeometry();
  const corner = new PlaneGeometry(1, 1);
  geometry.setAttribute('position', corner.getAttribute('position'));
  geometry.setIndex(corner.getIndex());
  const held = Object.fromEntries(['place', 'spin', 'cell', 'sort'].map((name) => {
    const made = new InstancedBufferAttribute(new Float32Array(most * 4), 4).setUsage(DynamicDrawUsage);
    geometry.setAttribute(name, made);
    return [name, made];
  }));
  geometry.instanceCount = 0;
  // Where it is on the page, how high over it, and heights to one of the drawing's units;
  // its turn, its tilts and how far painted; its cell; the drawn cell's size in the drawing's
  // units, its plastic (and, as a fraction, half of how far it is part of a machine that stands),
  // and how hot its gate is.
  const [place, spin, cell, sort] = ['place', 'spin', 'cell', 'sort'].map((name) => attribute(name, 'vec4'));
  const flat = positionGeometry.xy.mul(sort.xy).mul(place.w).toVar();
  const [ct, st, cx, sx, cy, sy] = [cos(spin.x), sin(spin.x), cos(spin.y), sin(spin.y), cos(spin.z), sin(spin.z)];
  // The part's own right, up and front after it has been tilted and turned.
  const turned = (v) => {
    const a = vec3(v.x.mul(cy).add(v.z.mul(sy)), v.y, v.z.mul(cy).sub(v.x.mul(sy)));
    const b = vec3(a.x, a.y.mul(cx).sub(a.z.mul(sx)), a.y.mul(sx).add(a.z.mul(cx)));
    return vec3(b.x.mul(ct).sub(b.y.mul(st)), b.x.mul(st).add(b.y.mul(ct)), b.z);
  };
  const [right, up, front] = [vec3(1, 0, 0), vec3(0, 1, 0), vec3(0, 0, 1)].map((v) => varying(turned(v)));
  const out = turned(vec3(flat, 0)).toVar();
  const near = place.z.add(out.z).mul(NEARS).clamp(-0.5, 0.75).oneMinus();
  const at = place.xy.add(out.xy);

  const made = [geometry, corner];
  const material = (renderOrder, vertexNode, fragmentNode) => {
    const m = new NodeMaterial();
    Object.assign(m, { depthTest: false, depthWrite: false, fog: false, lights: false, ...LAID });
    m.vertexNode = vertexNode;
    m.fragmentNode = fragmentNode;
    const mesh = new Mesh(geometry, m);
    mesh.frustumCulled = false;
    mesh.renderOrder = renderOrder;
    made.push(m);
    return mesh;
  };
  const uv = varying(mix(cell.xy, cell.zw, positionGeometry.xy.add(0.5)));
  const from = varying(positionGeometry.xy);
  const [vPlace, vSpin, vCell, vSort] = [varying(place), varying(spin), varying(cell), varying(sort)];
  const height = varying(at.y);
  // Its number among all the kits' plastics, that number within its kit, and its clear one.
  const dye = floor(vSort.z.add(0.001)).toVar();
  const kind = mod(dye, 4);
  const seen = tints.element(int(dye.sub(kind).add(3.5)));
  const joined = fract(vSort.z.add(0.001)).mul(2).clamp(0, 1);
  const own = (p) => {
    const q = min(p.sub(vCell.xy), vCell.zw.sub(p)).mul(size);
    return smoothstep(0, 10, min(q.x, q.y));
  };
  const texel = float(1).div(size);

  // Their shadows: softer and further off the higher they stand.
  const cast = at.add(FALLS.mul(max(place.z.add(out.z), 0).add(0.008)));
  const shadows = material(order - 0.3, vec4(page.onPage(cast, 0)), (() => {
    const z = max(vPlace.z, 0);
    const spread = clamp(z.mul(16).add(1), 1, 4.6);
    const a = atlas.sample(uv).level(spread).a.mul(own(uv));
    const clear = step(2.5, kind);
    const thick = mix(0.62, 0.3, clamp(z.mul(3), 0, 1)).mul(soft);
    const through = seen.mul(clamp(vSort.w, 0, 1).mul(1.2).add(0.35));
    return mix(ink(vec3(0), a.mul(thick)), ink(through, a.mul(joined.oneMinus()).mul(0.45)), clear);
  })());

  const mesh = material(order, (() => {
    const p = page.onPage(at, 0);
    return vec4(p.xy, float(0.5).mul(near), near);
  })(), (() => {
    const m = atlas.sample(uv).toVar();
    // Which way the surface leans, from the heights round about: fine edges from close by, and
    // the softness of a moulding from further off.
    const read = (x, y, r, l) => atlas.sample(uv.add(vec2(x * r, y * r).mul(texel))).level(l).r;
    const slope = (r, l) => vec2(read(-1, 0, r, l).sub(read(1, 0, r, l)), read(0, -1, r, l).sub(read(0, 1, r, l)));
    const lean = slope(1.4, 0.4).mul(1.5).add(slope(4.5, 1.8).mul(0.9)).toVar();
    // Every face is a little domed, which draws the lamp out into a streak as it goes by.
    const dome = from.mul(0.34);
    const local = normalize(vec3(lean.add(dome), 1)).toVar();
    const n = normalize(right.mul(local.x).add(up.mul(local.y)).add(front.mul(local.z))).toVar();
    const hollow = atlas.sample(uv).level(3).r.sub(m.r).mul(1.7);
    const pick = (all) => all.element(int(dye.add(0.5)));
    // Plastic runs into a mould from the gate at its head and sets in faint streaks.
    const q = from.mul(vSort.xy).mul(0.012).toVar();
    const flow = mx_noise_float(vec3(q.x.mul(5).add(mx_noise_float(vec3(q.mul(1.6), 3)).mul(1.8)), q.y.mul(0.8), vCell.x.mul(97))).mul(0.045).add(1);
    const bare = plastic(pick(tints).mul(flow), n, hollow, 0.6);

    const worn = coat.sample(uv);
    const [under, second, type, bright] = paints.map(pick);
    const coated = under.mul(worn.a.oneMinus()).add(second.mul(worn.r)).add(type.mul(worn.g)).add(bright.mul(worn.b));
    // Paint sits dark in the lines and has worn off the sharpest edges.
    const finished = plastic(coated, n, hollow.mul(1.5), 0.42);
    // It comes on across the part on a slant.
    const wiped = smoothstep(-0.05, 0.05, vSpin.w.mul(2.2).sub(from.x.mul(0.8).sub(from.y.mul(0.5)).add(1)));
    const solid = mix(bare, finished, wiped).toVar();
    // The gate's heat runs a little way into the part, and shines up on edges that face it.
    const hot = clamp(vSort.w, 0, 1);
    const warmed = solid.add(heat(hot.mul(0.5)).mul(hot).mul(clamp(n.y, 0, 1).mul(0.5).add(smoothstep(0.1, 0.62, from.y).mul(0.1))));

    // Clear plastic: what is under it shows, tinted, its edges are full of colour, and heat
    // lights it from below.
    const rim = clamp(float(1).sub(n.z).mul(2.6).add(hollow.mul(0.6)), 0, 1);
    const glow = seen.mul(rim.mul(1.1).add(0.28)).add(seen.mul(hot.mul(0.7))).add(heat(hot).mul(hot.mul(hot)).mul(0.3));
    const shine = plastic(vec3(0), n, float(0), 1);
    // On the machine there is a dark cockpit behind it, and a lamp in there.
    const inside = seen.mul(hot.mul(0.9).add(0.55)).add(heat(hot).mul(hot).mul(0.45)).mul(m.r.mul(m.r).mul(1.1).add(0.3)).add(shine);
    const glass = mix(vec4(glow.add(shine), rim.mul(0.45).add(0.42)), vec4(inside, 1), joined).toVar();

    const edge = clamp(m.a.sub(0.5).div(max(fwidth(m.a), 0.02)).add(0.5), 0, 1);
    // The shadow a part of the machine throws on the parts behind it.
    const behind = atlas.sample(uv.add(vec2(-7, 11).mul(texel))).level(2).a.mul(own(uv)).mul(joined).mul(0.6).mul(edge.oneMinus());
    const clearly = max(step(2.5, kind), step(0.5, kind).mul(step(kind, 1.5)).mul(lets));
    // Its lamps, which are out until the machine stands: where the drawing has less blue than red.
    const lampAt = (l) => {
      const k = l ? atlas.sample(uv).level(l) : m;
      return clamp(k.r.sub(k.b).div(max(k.r, 0.12)), 0, 1).mul(l ? k.a : 1);
    };
    const burns = lamps(height).toVar();
    const lamp = lampAt(0).mul(joined).toVar();
    const lit = mix(warmed, heat(burns.mul(0.86).add(0.1)).mul(burns.mul(1.05).add(0.1)).mul(m.r.mul(0.5).add(0.6)), lamp);
    const halo = heat(burns.mul(0.6).add(0.1)).mul(lampAt(4).mul(0.55).add(lampAt(5.3).mul(0.5))).mul(burns.mul(burns)).mul(joined).mul(own(uv)).mul(lamp.oneMinus());
    const face = mix(ink(lit, edge), glass.mul(edge), clearly);
    return face.add(vec4(halo, behind));
  })());

  return {
    mesh, shadows,
    count(n) {
      geometry.instanceCount = Math.min(n, most);
    },
    // What part number `i` is: its cell in the atlas, that cell's size in the drawing's units,
    // and its plastic, counted through all the kits.
    dress(i, { rect, w, h, plastic: kind }) {
      held.cell.setXYZW(i, ...rect);
      held.sort.setXYZW(i, w, h, kind, 0);
      held.cell.needsUpdate = true;
    },
    set(i, { x, y, z, unit, turn, tiltX, tiltY, painted, hot, stands = 0 }) {
      held.place.setXYZW(i, x, y, z, unit);
      held.spin.setXYZW(i, turn, tiltX, tiltY, painted);
      held.sort.setZ(i, Math.floor(held.sort.getZ(i) + 0.001) + 0.49 * stands);
      held.sort.setW(i, hot);
    },
    sent() {
      for (const name of ['place', 'spin', 'sort']) held[name].needsUpdate = true;
    },
    dispose() {
      for (const each of made) each.dispose();
    },
  };
}
// Light falling off from a bar `d` away, over about `reach`.
export const falloff = (d, reach) => exp(d.div(reach).negate());
