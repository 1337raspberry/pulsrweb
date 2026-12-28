// The metal of the media player in `skinned`: its shape, worked out once for a size of picture
// and kept, since none of it moves. What is kept of every point is which way it faces, how
// brushed it is and which way, how shut in it is, and how far outside the body it lies; the
// light on it is worked out afresh each frame from that (print/skin-light.js).
//
// All places are in the player's own heights: its middle is the origin, y up, before it is
// turned and scaled for the picture.
import { HalfFloatType, LinearFilter, Mesh, NodeMaterial, OrthographicCamera, PlaneGeometry, RGBAFormat, RenderTarget, Scene } from 'three/webgpu';
import { Fn, abs, atan, clamp, cos, dot, float, floor, length, max, min, mix, normalize, positionGeometry, select, sin, smoothstep, sqrt, varying, vec2, vec3, vec4 } from 'three/tsl';
import { mx_noise_float } from '../lib/noise.js';

// The window: its middle, and the size of the pane.
export const EYE = [-0.29, 0.035];
export const PANE = 0.215;
// The tray of sliders and the display: middle, and half their size.
export const TRAY = [0.235, -0.14, 0.205, 0.092];
export const SCREEN = [0.215, 0.05, 0.178, 0.041];
// Where a jelly button sits, and its size.
export const BUTTONS = [...[0, 1, 2, 3, 4].map((i) => [-0.178 + i * 0.05, -0.297 + i * 0.0155, i === 2 ? 0.024 : 0.016]), [0.515, 0.09, 0.047]];
// The vents: middle, and how many slats to either side.
export const VENTS = [0.335, 0.122, 5];

// The rails: arcs of round bar. Middle, radius, from and to (radians, anticlockwise), how
// thick at each end. The first ones lie behind the body, the last over it.
const BEHIND = [
  { at: [-0.05, -0.32], r: 0.62, from: 0.55, to: 2.25, thick: [0.005, 0.032] },
  { at: [-0.62, -0.62], r: 0.62, from: 0.75, to: 2.7, thick: [0.034, 0.003] },
  { at: [-0.42, -0.12], r: 0.22, from: 2.1, to: 5.3, thick: [0.03, 0.003] },
  { at: [0.36, 0.02], r: 0.27, from: -1.9, to: 1.05, thick: [0.028, 0.003] },
  { at: [0.95, -0.4], r: 0.52, from: 1.6, to: 3.0, thick: [0.034, 0.003] },
  { at: [0.1, 0.62], r: 0.4, from: 3.2, to: 4.5, thick: [0.03, 0.003] },
];
const OVER = [{ at: [-0.02, 0.05], r: 0.375, from: 3.9, to: 5.6, thick: [0.024, 0.012] }];
const SCREWS = [[-0.012, 0.075, 0.5], [0.462, -0.135, 2], [-0.222, -0.312, 1.1], [0.012, -0.12, 2.6], [0.43, 0.115, 0.9]];
// How wide the polished edge of the body is.
const EDGE = 0.052;
// The window's ring: how thick the bar is it is bent from.
const RIM = 0.034;

const circle = (p, [x, y], r) => length(p.sub(vec2(x, y))).sub(r);
export const block = (p, [x, y], [w, h], r, turn = 0) => {
  const q = p.sub(vec2(x, y));
  const [s, k] = [Math.sin(turn), Math.cos(turn)];
  const t = abs(vec2(q.x.mul(k).add(q.y.mul(s)), q.y.mul(k).sub(q.x.mul(s)))).sub(vec2(w - r, h - r));
  return length(max(t, 0)).add(min(max(t.x, t.y), 0)).sub(r);
};
// Two shapes run together over `k`.
const melt = (a, b, k) => {
  const h = clamp(float(0.5).add(b.sub(a).mul(0.5 / k)), 0, 1);
  return mix(b, a, h).sub(h.mul(h.oneMinus()).mul(k));
};

// `local(p)` turns a point of the picture into the player's own heights; `px` is one CSS
// pixel in them, and `aspect` the picture's width over its height.
export function createBody({ aspect, local, px }) {
  const bodyOf = Fn(([p]) => {
    let d = circle(p, EYE, 0.3);
    d = melt(d, block(p, [0.2, -0.05], [0.3, 0.185], 0.14, -0.08), 0.1);
    d = melt(d, circle(p, [0.5, 0.085], 0.102), 0.12);
    d = melt(d, block(p, [-0.09, -0.268], [0.175, 0.072], 0.07, 0.3), 0.09);
    return d;
  });
  const covers = (d) => smoothstep(px.mul(-0.75), px.mul(0.75), d).oneMinus();
  // A round bar's or ball's normal, `x` how far across it from its middle (1 at its edge).
  const round = (x) => normalize(vec3(x, sqrt(max(float(1).sub(dot(x, x)), 0.002))));

  // Both pictures come out of the same sums: `which` 0 is the normal (x, y), the shade and the
  // distance from the body, 1 is how brushed, along which way, the grain, and the cover.
  const paint = (which) => Fn(() => {
    const p = local(varying(positionGeometry.xy.mul(vec2(aspect.mul(0.5), 0.5)))).toVar();
    const n = vec3(0, 0, 1).toVar();
    const shade = float(1).toVar();
    const rough = float(0).toVar();
    const brush = float(0).toVar();
    const grain = float(0.5).toVar();
    const cover = float(0).toVar();
    // Lays metal over what is there; `s` is the shade it starts with.
    const lay = (way, on, { r = 0, b = null, g = null, s = 1 } = {}) => {
      const at = on.toVar();
      n.assign(mix(n, way, at));
      // A pixel that is half one piece and half the next faces neither way, and would catch the
      // light at random: it is a gap, and dark.
      shade.assign(mix(shade, float(s), at).mul(at.mul(at.oneMinus()).mul(3).oneMinus()));
      rough.assign(mix(rough, float(r), at));
      if (b) brush.assign(select(at.greaterThan(0.5), b, brush));
      grain.assign(mix(grain, g ?? float(0.5), at));
      cover.assign(max(cover, at));
    };
    // A dark or a light hairline.
    const score = (d, w, to) => shade.mulAssign(mix(1, to, smoothstep(px.mul(w * 0.5), px.mul(w + 0.8), abs(d)).oneMinus()));

    const d = bodyOf(p).toVar();
    const e = 0.0015;
    const g = normalize(vec2(bodyOf(p.add(vec2(e, 0))).sub(d), bodyOf(p.add(vec2(0, e))).sub(d)).add(1e-6)).toVar();
    const thrown = smoothstep(-0.05, 0.11, bodyOf(p.add(vec2(-0.03, 0.06)))).toVar();
    shade.mulAssign(thrown.mul(0.8).add(0.2));

    const rail = ({ at, r, from, to, thick }) => {
      const q = p.sub(vec2(...at)).toVar();
      const middle = (from + to) / 2;
      const half = (to - from) / 2;
      const [s, k] = [Math.sin(middle), Math.cos(middle)];
      const a = atan(q.y.mul(k).sub(q.x.mul(s)), q.x.mul(k).add(q.y.mul(s)));
      const held = clamp(a, -half, half).toVar();
      const wide = mix(float(thick[0]), float(thick[1]), held.div(half * 2).add(0.5)).toVar();
      const near = vec2(cos(held.add(middle)), sin(held.add(middle))).mul(r);
      const off = q.sub(near).toVar();
      shade.mulAssign(smoothstep(-0.004, 0.045, length(off.add(vec2(-0.012, 0.03))).sub(wide)).oneMinus().mul(smoothstep(0.002, 0.024, wide)).mul(0.6).oneMinus());
      lay(round(off.div(wide)), covers(length(off).sub(wide)));
    };
    BEHIND.forEach(rail);

    // The body: a polished edge, a groove, brushed metal inside it.
    const q = p.sub(vec2(...EYE)).toVar();
    const r = length(q).toVar();
    const away = q.div(max(r, 1e-3)).toVar();
    const t = clamp(d.negate().div(EDGE), 0, 1).oneMinus().toVar();
    lay(normalize(vec3(g.mul(t), sqrt(max(float(1).sub(t.mul(t)), 0.0004)))), covers(d));
    const inner = d.add(EDGE).toVar();
    // Turned round the window near it, drawn from side to side on the rest.
    const turned = smoothstep(-0.004, 0.004, r.sub(0.33)).oneMinus().toVar();
    const ways = turned.greaterThan(0.5);
    const rings = mx_noise_float(vec2(r.mul(1100), 3)).mul(0.6).add(mx_noise_float(vec2(r.mul(2600), atan(q.y, q.x).mul(3))).mul(0.6));
    const level = mx_noise_float(vec2(p.x.mul(9), p.y.mul(1300))).mul(0.6).add(mx_noise_float(vec2(p.x.mul(40), p.y.mul(2600))).mul(0.6));
    lay(vec3(0, 0, 1), covers(inner), {
      r: 1, b: select(ways, atan(away.x, away.y.negate()).div(Math.PI).add(1).fract(), float(0.03)), g: select(ways, rings, level).mul(0.5).add(0.5), s: 0.96,
    });
    score(inner, 1.6, 0.06);
    score(inner.add(px.mul(3)), 0.7, 1.7);
    // Where the turned metal meets the drawn, a seam.
    const seam = max(abs(r.sub(0.33)), inner).toVar();
    score(seam, 1.1, 0.12);
    score(max(abs(r.sub(0.33).sub(px.mul(2.4))), inner), 0.6, 1.5);

    OVER.forEach(rail);

    // The window's ring, with a second, finer one inside it, and the dark behind the pane.
    const ring = (at, thick) => {
      const x = r.sub(at).div(thick).toVar();
      shade.mulAssign(smoothstep(-0.002, 0.034, r.sub(at + thick).add(q.y.mul(0.03))).mul(0.55).add(0.45).max(smoothstep(at - thick, at, r).oneMinus()));
      lay(round(away.mul(x)), covers(abs(x).sub(1).mul(thick)));
    };
    ring(PANE + RIM + 0.012, RIM);
    lay(vec3(0, 0, 1), covers(r.sub(PANE + 0.014)), { s: 0.02 });
    ring(PANE + 0.0075, 0.0075);

    // What the tray, the display and the buttons sit in: a lip turned inwards round each.
    const sunk = (dist, wide, slope) => {
      const x = clamp(dist.div(wide), -1, 1);
      lay(normalize(vec3(slope.mul(x.oneMinus().mul(-0.7)), 0.7)), covers(dist.sub(wide)));
      lay(vec3(0, 0, 1), covers(dist), { s: 0.02 });
    };
    const around = (at, half, corner) => {
      const f = (o) => block(p.add(o), at, half, corner);
      const dist = f(vec2(0, 0)).toVar();
      return [dist, normalize(vec2(f(vec2(e, 0)).sub(dist), f(vec2(0, e)).sub(dist)).add(1e-6))];
    };
    const tray = around([TRAY[0], TRAY[1]], [TRAY[2], TRAY[3]], 0.03);
    sunk(tray[0], 0.009, tray[1]);
    const lcd = around([SCREEN[0], SCREEN[1]], [SCREEN[2], SCREEN[3]], SCREEN[3]);
    sunk(lcd[0], 0.008, lcd[1]);
    for (const [x, y, size] of BUTTONS) {
      const o = p.sub(vec2(x, y)).div(size).toVar();
      shade.mulAssign(smoothstep(1, 1.75, length(o.add(vec2(-0.15, 0.35)))).mul(0.55).add(0.45));
      const far = length(o).toVar();
      const x2 = far.sub(1.16).div(0.17);
      lay(round(o.div(far.max(1e-3)).mul(x2)), covers(abs(x2).sub(1).mul(0.17 * size)));
    }
    // The vents: slots cut at a slant.
    {
      const v = p.sub(vec2(VENTS[0], VENTS[1])).toVar();
      const slat = v.x.sub(v.y.mul(0.5)).div(0.0135).toVar();
      const k = clamp(floor(slat), -VENTS[2], VENTS[2] - 1);
      const slot = length(vec2(slat.sub(k).sub(0.5).mul(0.0135), v.y.sub(clamp(v.y, -0.013, 0.013)))).sub(0.0038).toVar();
      // Only dark: turned to face the eye as well, its edge would mirror all there is between.
      shade.mulAssign(covers(slot.sub(px.mul(0.5))).mul(0.98).oneMinus());
    }
    for (const [x, y, turn] of SCREWS) {
      const o = p.sub(vec2(x, y)).toVar();
      const far = length(o).toVar();
      shade.mulAssign(smoothstep(0.011, 0.017, far).mul(0.85).add(0.15));
      lay(normalize(vec3(o.mul(55), 1)), covers(far.sub(0.0115)), { r: 0.15 });
      const slit = abs(o.x.mul(Math.sin(turn)).sub(o.y.mul(Math.cos(turn)))).sub(0.0017).max(far.sub(0.0095));
      shade.mulAssign(covers(slit).mul(0.93).oneMinus());
    }
    return which ? vec4(rough, brush, clamp(grain, 0, 1), cover) : vec4(n.xy, shade, d);
  })();

  const scene = new Scene();
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new PlaneGeometry(2, 2);
  const made = [0, 1].map((which) => {
    const material = new NodeMaterial();
    Object.assign(material, { depthTest: false, depthWrite: false, fog: false, lights: false });
    material.vertexNode = vec4(positionGeometry.xy, 0.5, 1);
    material.fragmentNode = paint(which);
    const target = new RenderTarget(4, 4, { depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter, generateMipmaps: false, format: RGBAFormat, ...(which ? {} : { type: HalfFloatType }) });
    return { material, target };
  });
  const mesh = new Mesh(quad, made[0].material);
  mesh.frustumCulled = false;
  scene.add(mesh);
  let drawn = '';

  return {
    faces: made[0].target.texture,
    kinds: made[1].target.texture,
    // Draws both again if the picture has another size, or the player another place, than last
    // time: `key` says which.
    draw(renderer, w, h, key) {
      const now = `${w} ${h} ${key}`;
      if (now === drawn) return;
      drawn = now;
      const before = renderer.getRenderTarget();
      const mrt = renderer.getMRT();
      renderer.setMRT(null);
      for (const { material, target } of made) {
        target.setSize(w, h);
        mesh.material = material;
        renderer.setRenderTarget(target);
        renderer.render(scene, camera);
      }
      renderer.setRenderTarget(before);
      renderer.setMRT(mrt);
    },
    dispose: () => {
      quad.dispose();
      for (const { material, target } of made) {
        material.dispose();
        target.dispose();
      }
    },
  };
}
