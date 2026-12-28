// What is on the television in the `smallhours` look: a music video of about 1999, made by a
// computer in one afternoon. A chrome head cut into level slices sings by shooting them out to the
// sides, a slice to a band of the sound with the bass at the neck, while hoops made of what was heard
// fly out from behind it. Over it lie the channel's captions. It is drawn small, at a television's
// own fineness, and kept with its blurred copies, by which it lights the room.
import { HalfFloatType, LinearFilter, LinearMipmapLinearFilter, NearestFilter, NodeMaterial, QuadMesh, RenderTarget } from 'three/webgpu';
import {
  Break, Fn, If, Loop, abs, atan, clamp, cos, dot, float, floor, fract, length, log, max, min, mix, normalize, reflect, sin, smoothstep, step, texture, uniform, uv, vec2, vec3, vec4,
} from 'three/tsl';
import { taking } from '../lib/ridge-rays.js';
import { BANDS, STRIP, VIDEO } from './smallhours-room.js';

// How many slices the head has, and how far from the neck's foot to the crown, in its units.
const SLICES = BANDS;
const [LOW, HIGH] = [-1.08, 0.94];
const EACH = (HIGH - LOW) / SLICES;
// Half a slice's thickness as a share of what it has, and how many times its width it is at the
// loudest, less one.
const THICK = 0.36;
const SPREADS = 1.6;
const STEPS = 44;
// How many hoops are out at once, and how many rows of history lie between two.
const HOOPS = 3.4;
const ROWS_EACH = 7;

// The glass lights the room in so many patches across and down, and what each gives off follows the
// picture over this many seconds: the room glows on a little, and does not flash at every beat.
export const PATCHES = [4, 3];
const AFTERGLOW = 0.11;

const ellipsoid = (p, r) => {
  const a = length(p.div(r));
  return a.mul(a.sub(1)).div(length(p.div(r.mul(r))).max(1e-3));
};
const join = (a, b, k) => {
  const h = clamp(b.sub(a).div(k).mul(0.5).add(0.5), 0, 1);
  return mix(b, a, h).sub(h.mul(h.oneMinus()).mul(k));
};
const cut = (a, b, k) => join(a.negate(), b, k).negate();

export function createVideo({ ears, stops, background, reach, past, time, captions, ticker, tickerWide, ident }) {
  const target = new RenderTarget(...VIDEO, { type: HalfFloatType, depthBuffer: false, magFilter: LinearFilter, minFilter: LinearMipmapLinearFilter, generateMipmaps: true });
  // Which way the head looks, in radians; how far a drop's card has come in; how far the ticker is.
  const [turn, bow, card, run] = [uniform(0), uniform(0), uniform(0), uniform(0)];
  const [first, second, third] = stops;

  // The head whole, looking along z.
  const headOf = Fn(([p]) => {
    const f = vec3(abs(p.x), p.yz);
    const skull = ellipsoid(p.sub(vec3(0, 0.3, -0.07)), vec3(0.52, 0.62, 0.62));
    const jaw = ellipsoid(p.sub(vec3(0, -0.24, 0.1)), vec3(0.35, 0.44, 0.42));
    const neck = length(p.xz.sub(vec2(0, -0.12))).sub(p.y.add(0.75).negate().max(0).mul(0.75).add(0.25));
    const socket = ellipsoid(f.sub(vec3(0.19, 0.14, 0.56)), vec3(0.14, 0.09, 0.16));
    const nose = ellipsoid(p.sub(vec3(0, -0.03, 0.54)), vec3(0.075, 0.2, 0.15));
    const lips = ellipsoid(p.sub(vec3(0, -0.32, 0.47)), vec3(0.15, 0.06, 0.1));
    const ear = ellipsoid(f.sub(vec3(0.51, 0.08, -0.08)), vec3(0.07, 0.17, 0.12));
    const whole = join(join(skull, jaw, float(0.16)), neck, float(0.1));
    return join(join(join(cut(whole, socket, float(0.07)), nose, float(0.05)), lips, float(0.04)), ear, float(0.04));
  }).setLayout(taking('chromeHead', 'float', { p: 'vec3' }));
  const spun = (p) => {
    const [s, k] = [sin(turn), cos(turn)];
    const y = p.y.mul(cos(bow)).sub(p.z.mul(sin(bow)));
    const z = p.y.mul(sin(bow)).add(p.z.mul(cos(bow)));
    return vec3(p.x.mul(k).sub(z.mul(s)), y, p.x.mul(s).add(z.mul(k)));
  };
  const sliceAt = Fn(([p, i]) => {
    const level = ears.heard(i.add(0.5).div(SLICES));
    const wide = level.mul(reach).mul(SPREADS).add(1).toVar();
    const middle = i.add(0.5).mul(EACH).add(LOW);
    // The slice shoots out to the sides more than it does to the front.
    const deep = wide.sub(1).mul(0.35).add(1);
    const q = vec3(p.x.div(wide), clamp(p.y, middle.sub(EACH * 0.5), middle.add(EACH * 0.5)), p.z.div(deep));
    const flat = abs(p.y.sub(middle)).sub(EACH * THICK);
    const round = headOf(q).mul(0.8);
    return max(round, flat);
  }).setLayout(taking('sliceOf', 'float', { p: 'vec3', i: 'float' }));
  const map = Fn(([at]) => {
    const p = spun(at).toVar();
    const i = floor(p.y.sub(LOW).div(EACH)).clamp(0, SLICES - 1).toVar();
    const beside = i.add(p.y.sub(LOW).div(EACH).sub(i).sub(0.5).sign()).clamp(0, SLICES - 1);
    return min(sliceAt(p, i), sliceAt(p, beside));
  }).setLayout(taking('slicedHead', 'float', { at: 'vec3' }));
  // What the chrome has round it: a floor, a bright line where that ends, and a sky of two lamps.
  const room = (d) => {
    const up = d.y;
    const floorOf = mix(background.mul(0.4), first.mul(0.7), smoothstep(-0.7, -0.05, up));
    const sky = mix(mix(vec3(1), second, 0.25), mix(first, background, 0.45), smoothstep(0.02, 0.62, up));
    const rgb = mix(floorOf, sky, smoothstep(-0.03, 0.03, up));
    const lamp = smoothstep(0.72, 0.95, dot(d, normalize(vec3(0.75, 0.35, 0.55))));
    const strip = smoothstep(0.78, 0.86, dot(d, normalize(vec3(-0.8, 0.3, 0.5))));
    return rgb.add(third.mul(lamp).mul(1.6)).add(vec3(1.2).mul(strip));
  };

  const material = new NodeMaterial();
  material.depthTest = false;
  material.depthWrite = false;
  material.fragmentNode = Fn(() => {
    const v = uv();
    const at = v.sub(0.5).mul(vec2(VIDEO[0] / VIDEO[1], 1)).toVar();
    // The hoops: each a moment, flying out from the middle, lit round its edge by what was heard
    // then, the bass at its foot and the treble at its top.
    const far = at.sub(vec2(0, 0.02)).toVar();
    const r = length(far.mul(vec2(0.86, 1))).max(0.004).toVar();
    const depth = log(r.div(0.86)).mul(-HOOPS).toVar();
    const flown = depth.add(ears.cuts.mod(ROWS_EACH * 64).add(ears.phase).div(past.mul(ROWS_EACH))).toVar();
    const ring = fract(flown).toVar();
    const back = depth.sub(ring).add(0.5).max(0).mul(ROWS_EACH).mul(past);
    const band = atan(abs(far.x), far.y.negate()).div(Math.PI);
    const was = ears.at(band, back).toVar();
    const tube = abs(ring.sub(0.5)).mul(2).div(was.mul(0.62).add(0.12)).toVar();
    const lit = tube.lessThan(1).select(1, 0);
    // Round like a tube: dark at its rims, with a hard bright line.
    const shade = tube.mul(tube).oneMinus().max(0).sqrt();
    const gleam = smoothstep(0.0, 0.2, abs(ring.sub(0.42)).div(was.mul(0.3).add(0.06))).oneMinus();
    const odd = fract(floor(flown).mul(0.5)).mul(2);
    const paint = mix(mix(first, second, was), mix(second, third, was.mul(0.8)), odd);
    const near = smoothstep(0.4, 4.5, depth).oneMinus();
    const rgb = mix(background.mul(0.5), first, smoothstep(0.1, 1, r).mul(0.17).add(0.02)).toVar();
    rgb.assign(mix(rgb, paint.mul(shade.mul(1.05).add(0.12)).mul(was.mul(0.7).add(0.7)).add(gleam.mul(was).mul(0.9)), lit.mul(near.mul(0.85).add(0.1)).mul(was.mul(0.8).add(0.2))));

    // The head.
    const from = vec3(0, 0, 4.4);
    const ray = normalize(vec3(at.x, at.y, -1.72)).toVar();
    const p = from.add(ray.mul(2.9)).toVar();
    const met = float(0).toVar();
    If(abs(at.x).lessThan(0.64).and(abs(at.y).lessThan(0.5)), () => {
      Loop(STEPS, () => {
        const d = map(p).toVar();
        If(d.lessThan(0.004), () => { met.assign(1); Break(); });
        If(p.z.lessThan(-1.3), () => { Break(); });
        p.addAssign(ray.mul(d.mul(0.75)));
      });
    });
    If(met.greaterThan(0.5), () => {
      const n = vec3(0).toVar();
      Loop(4, ({ i }) => {
        const k = float(i);
        const e = vec3(k.equal(0).or(k.equal(3)).select(1, -1), k.equal(1).or(k.equal(3)).select(1, -1), k.equal(2).or(k.equal(3)).select(1, -1)).mul(0.577).toVar();
        n.addAssign(e.mul(map(p.add(e.mul(0.012)))));
      });
      n.assign(normalize(n.add(vec3(0, 0, 1e-5))));
      const own = spun(p);
      const level = ears.heard(own.y.sub(LOW).div(HIGH - LOW));
      const chrome = room(reflect(ray, n)).toVar();
      const facing = max(dot(n, ray.negate()), 0);
      chrome.mulAssign(facing.mul(0.55).add(0.45));
      // A slice that is out glows at its rim in the hot colour.
      rgb.assign(chrome.add(mix(second, third, level).mul(level.mul(level)).mul(facing.oneMinus()).mul(0.9)));
    });

    // The station's card, thrown in over it by a drop.
    const grown = at.div(mix(float(2.4), float(1), card)).div(vec2(VIDEO[0] / VIDEO[1], 1)).add(0.5);
    const cardRead = texture(ident, grown.clamp(0.002, 0.998)).level(0).mul(card);
    rgb.assign(mix(rgb, mix(background, first, 0.75).mul(0.8), card.mul(0.72)));
    rgb.assign(mix(rgb, mix(third, second, v.y), cardRead.g));
    rgb.assign(mix(rgb, vec3(1), max(cardRead.r.mul(smoothstep(0.42, 0.62, v.y).mul(0.25).add(0.75)), cardRead.b)));

    // The captions and the ticker.
    const read = texture(captions, v).level(0).mul(card.oneMinus());
    rgb.assign(mix(rgb, background.mul(0.35), read.g.mul(read.r.max(read.b).oneMinus()).mul(0.62)));
    rgb.assign(mix(rgb, vec3(1), read.r));
    rgb.assign(mix(rgb, third, read.b));
    const line = v.y.mul(VIDEO[1]);
    const onStrip = step(line, STRIP + 6).mul(step(6, line));
    const x = floor(v.x.mul(VIDEO[0])).add(floor(run)).mod(tickerWide).add(0.5).div(tickerWide);
    const said = texture(ticker, vec2(x, line.sub(6).div(STRIP).clamp(0.02, 0.98))).level(0).r;
    rgb.assign(mix(rgb, mix(second.mul(0.75), vec3(1), said), onStrip));
    return vec4(rgb.max(0).min(4), 1);
  })();
  const quad = new QuadMesh(material);

  // The patches' light, a pixel to each, laid over what was there by as much as `share`.
  const glow = new RenderTarget(...PATCHES, { type: HalfFloatType, depthBuffer: false, magFilter: NearestFilter, minFilter: NearestFilter, generateMipmaps: false });
  const share = uniform(1);
  const glowing = new NodeMaterial();
  glowing.depthTest = false;
  glowing.depthWrite = false;
  glowing.transparent = true;
  glowing.fragmentNode = Fn(() => {
    // What is bright lights the room far more than what is only not dark.
    const lit = texture(target.texture, uv()).level(5.2).rgb.toVar();
    lit.assign(mix(vec3(dot(lit, vec3(0.3, 0.5, 0.2))), lit, 1.5).max(0));
    return vec4(lit.mul(dot(lit, vec3(0.45, 0.45, 0.1)).mul(2.4).add(0.12)), share);
  })();
  const patches = new QuadMesh(glowing);
  let fresh = true;

  return {
    texture: target.texture, glow: glow.texture, turn, bow, card, run,
    draw(renderer, dt = 0) {
      const was = renderer.getRenderTarget();
      const mrt = renderer.getMRT();
      renderer.setMRT(null);
      renderer.setRenderTarget(target);
      quad.render(renderer);
      const clears = renderer.autoClear;
      share.value = fresh ? 1 : 1 - Math.exp(-dt / AFTERGLOW);
      renderer.autoClear = fresh;
      renderer.setRenderTarget(glow);
      patches.render(renderer);
      renderer.autoClear = clears;
      fresh = false;
      renderer.setRenderTarget(was);
      renderer.setMRT(mrt);
    },
    dispose() {
      target.dispose();
      material.dispose();
      glow.dispose();
      glowing.dispose();
    },
  };
}
