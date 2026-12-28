// A crest of barbs burnt into a sheet of black steel, the same on the left as on the right, among
// the scratches of years of wear. Each barb is a stretch of the spectrum and stands out to its full
// length, white hot, on the frame it is heard; the heat of what was heard creeps outwards from its
// edge through the metal, and leaves it in thin bands of the colours hot steel takes, straw,
// bronze, purple and blue, going out to bare steel. A drop strikes it: the heat goes out in one
// wave, with sparks.
import { DataTexture, FloatType, Group, HalfFloatType, LinearFilter, NearestFilter, NodeMaterial, QuadMesh, RGBAFormat, RenderTarget, Vector2 } from 'three/webgpu';
import { Fn, Loop, abs, clamp, dot, exp, float, int, ivec2, length, max, min, mix, smoothstep, texture, textureLoad, uniform, uv, vec2, vec3, vec4 } from 'three/tsl';
import { FLAT, createEars, createPage, sheetOf } from '../print/print.js';
import { BARBS, POINTS, layOut } from '../print/exosigil-crest.js';
import { mx_fractal_noise_float, mx_noise_float } from '../lib/noise.js';
import { randomFrom } from '../lib/random.js';
import { letter, measure } from '../print/lettering.js';

const COUNT = BARBS.length;
const KEEPS = 200;
// How far the heat creeps in a row's time, in heights, and how soon it is lost, per height.
const ROW = 0.0044;
const COOLS = 11;
// What the heat leaves on the steel goes further: how soon that is lost, per height, and over how
// many rows each way the sound is evened out for it, so that its colours lie in smooth bands.
const TEMPERS = 2.4;
const EVENED = 2;
// Those colours, from the coolest to the hottest: blue, purple, bronze and straw, each with the
// heat it is reached at, from 0 to 1, and its colour in linear light. The cooler ones are the
// darker, because a dim straw or bronze on dark steel looks like rust.
const TEMPER = [[0.12, [0.01, 0.05, 0.2]], [0.34, [0.03, 0.16, 0.75]], [0.5, [0.32, 0.08, 0.72]], [0.62, [0.85, 0.2, 0.3]], [0.76, [1.9, 1.05, 0.3]]];
const USUAL_PEAK = 0.6;
const USUAL_SPACING = 0.38;
// Pictures narrower than this, width over height, have a smaller crest, of which only the
// loudest barbs reach over the sides.
const WHOLE_FROM = 1.05;
// How near an edge, in heights, a barb's heat is all its own; further out it goes over into its
// neighbours', the more the further.
const OWN = 0.02;
// How softly one barb's glow goes over into the next's where they lie across each other.
const MELTS = 0.0025;
// How far the two halves are rounded into each other where they meet, in heights.
const ROUNDED = 0.006;
// How deep the crest is cut: from its edge to the bottom of the cut, in heights.
const DEEP = 0.021;
// The distances to the crest are worked out beforehand, for one point to so many pixels of the
// screen each way.
const COARSE = 1.6;
// A drop's wave of heat: how fast it goes, in heights a second, and how long it is.
const WAVE = 0.62;
const WAVE_LONG = 0.05;
// Its sparks: how many, how fast at most (heights a second), how they fall, and for how long.
const SPARKS = 90;
const THROWN = 1.5;
const FALLS = 1.1;
const BURNS = 1.3;

export default {
  name: 'exosigil',
  ridge: false,
  page: true,
  layout: FLAT,
  place: ({ along, height }) => vec3(along, height, 0),
  extras(c) {
    const group = new Group();
    const page = createPage(c);
    const ears = createEars(COUNT, { keeps: KEEPS });
    const { stops, background, light, ink } = c;
    const px = page.px;
    const size = uniform(1);
    const wave = uniform(9);
    const struck = uniform(0);
    const row = c.u.spacing.mul(ROW / USUAL_SPACING);

    // The barbs' points, worked out once a frame in ordinary code.
    const data = new Float32Array(COUNT * POINTS * 4);
    const held = new DataTexture(data, POINTS, COUNT, RGBAFormat, FloatType);
    held.minFilter = held.magFilter = NearestFilter;
    // How far outside the crest a point is, how loud its nearest barb, and which stretch of the
    // spectrum the edge near there belongs to, going over from each barb to the next.
    const crest = (p) => {
      const q = vec2(p.x.mul(p.x).add(ROUNDED * ROUNDED).sqrt(), p.y).toVar();
      const d = float(9).toVar();
      const level = float(0).toVar();
      const near = float(0).toVar();
      const sum = float(0).toVar();
      const weight = float(0).toVar();
      Loop(COUNT, ({ i }) => {
        const own = float(9).toVar();
        const a = textureLoad(held, ivec2(int(0), int(i))).toVar();
        const loud = a.w.toVar();
        Loop({ start: int(1), end: int(POINTS), type: 'int', condition: '<', name: 'k' }, ({ k }) => {
          const b = textureLoad(held, ivec2(k, int(i))).toVar();
          const piece = b.xy.sub(a.xy).toVar();
          const off = q.sub(a.xy).toVar();
          const h = clamp(dot(off, piece).div(dot(piece, piece).add(1e-9)), 0, 1).toVar();
          own.assign(min(own, length(off.sub(piece.mul(h))).sub(mix(a.z, b.z, h))));
          a.assign(b);
        });
        const melted = exp(clamp(own, -0.08, 0.05).div(-MELTS)).toVar();
        level.addAssign(melted.mul(loud));
        near.addAssign(melted);
        d.assign(min(d, own));
        const w = own.max(0).add(OWN).div(OWN).pow(-6).toVar();
        sum.addAssign(w.mul(float(i)));
        weight.addAssign(w);
      });
      return vec4(d, level.div(near), sum.div(weight).add(0.5).div(COUNT), 1);
    };
    // All of that for the right half of the picture, drawn afresh each frame; the ground reads it
    // on both sides. A distance is as good read between two points, so it need not be fine.
    const field = new RenderTarget(4, 4, { type: HalfFloatType, format: RGBAFormat, minFilter: LinearFilter, magFilter: LinearFilter, generateMipmaps: false, depthBuffer: false });
    const covers = uniform(new Vector2(1, 1));
    const texel = uniform(new Vector2(1, 1));
    const quad = new QuadMesh(new NodeMaterial());
    quad.material.fragmentNode = Fn(() => crest(vec2(uv().x, uv().y.sub(0.5)).mul(covers)))();
    const fieldAt = (p) => texture(field.texture, vec2(abs(p.x), p.y).div(covers).add(vec2(0, 0.5)));

    // Heat as light: from nothing through the red and the yellow to white.
    const glowing = (heat) => mix(mix(mix(vec3(0), stops[0], smoothstep(0.1, 0.42, heat)), stops[1], smoothstep(0.32, 0.7, heat)), mix(stops[2], vec3(1), 0.45).mul(1.2), smoothstep(0.66, 1.05, heat));
    // The colour the heat leaves on the steel.
    const temper = (warm) => TEMPER.slice(1).reduce((made, [at, colour], i) => mix(made, vec3(...colour), smoothstep(TEMPER[i][0], at, warm)), vec3(...TEMPER[0][1]));

    const print = sheetOf(draw);
    group.add(page.sheet((page2) => Fn(() => {
      const p = page2.div(size).toVar();
      const found = fieldAt(p).toVar();
      const [d, level, band] = [found.x, found.y, found.z];
      // The way out of the crest there.
      const slope = (step) => fieldAt(p.add(step)).x.sub(fieldAt(p.sub(step)).x);
      const way = vec2(slope(vec2(texel.x, 0)).div(texel.x), slope(vec2(0, texel.y)).div(texel.y)).mul(0.5).toVar();
      const brushed = mx_noise_float(vec2(p.x.mul(5), p.y.mul(300)).add(mx_noise_float(p.mul(3)).mul(0.6))).mul(0.5).add(0.5).toVar();
      const blotch = mx_fractal_noise_float(p.mul(3.1).add(5), 3).mul(0.5).add(0.5).toVar();
      const grit = mx_noise_float(p.mul(170)).mul(0.5).add(0.5).toVar();
      // The heat: what was heard at the nearest edge, as long ago as it takes to get this far.
      const far = d.max(0).toVar();
      const back = far.div(row).toVar();
      const kept = smoothstep(c.u.rows, c.u.rows.mul(1.6), back).oneMinus();
      const heard = ears.at(band, back).toVar();
      const hit = exp(far.sub(wave).div(WAVE_LONG).pow(2).negate()).mul(smoothstep(0.35, 1, wave).oneMinus()).toVar();
      const heat = max(heard.mul(exp(far.mul(-COOLS))).mul(kept).mul(1.12), hit.mul(1.02)).toVar();
      const evened = heard.mul(2).add(ears.at(band, back.sub(EVENED).max(0))).add(ears.at(band, back.add(EVENED))).div(4);
      const warm = max(evened.mul(exp(far.mul(-TEMPERS))).mul(kept), hit).toVar();
      // The steel lies under a lamp at the top left; the scratches catch it.
      const marks = texture(print.texture, vec2(page2.x.div(page.aspect), page2.y).add(0.5).add(vec2(blotch.sub(0.5), 0).mul(heat).mul(0.004))).toVar();
      const sheen = exp(page2.x.mul(0.7).add(page2.y.mul(-1.2)).add(0.45).mul(1.7).pow(2).negate()).toVar();
      const steel = background.mul(brushed.mul(0.45).add(blotch.mul(0.9)).add(0.3)).add(background.mul(2.2).add(0.012).mul(sheen).mul(brushed.mul(0.7).add(0.5))).toVar();
      steel.mulAssign(marks.g.mul(0.92).oneMinus());
      steel.addAssign(background.mul(4).add(0.07).mul(marks.r).mul(sheen.add(0.5)));
      steel.addAssign(temper(warm).mul(smoothstep(0.04, 0.14, warm)).mul(brushed.mul(0.3).add(0.7)).mul(0.3));
      const out = steel.add(glowing(heat).mul(smoothstep(0.2, 0.75, heat)).mul(brushed.mul(0.4).add(0.75)).mul(marks.r.mul(0.3).add(1))).toVar();

      // The crest: cut to a point at the bottom, its walls lit from the side, the deepest the
      // hottest, with a crust of scale that breaks up where it is loud.
      const n = way.div(length(way).max(1)).toVar();
      const deep = clamp(d.negate().div(DEEP), 0, 1).toVar();
      const loud = max(level, struck).toVar();
      const wall = dot(n, vec2(-0.5, 0.86)).toVar();
      const hot = deep.mul(0.42).add(loud.mul(0.72)).add(0.2).add(wall.mul(0.07)).add(blotch.sub(0.5).mul(0.12)).toVar();
      const crust = smoothstep(0.42, 0.62, grit.mul(0.5).add(blotch.mul(0.35)).add(deep.mul(-0.6)).add(loud.mul(-0.5)).add(0.36)).toVar();
      const face = glowing(hot).mul(wall.mul(0.22).add(0.95)).mul(crust.mul(0.8).oneMinus()).toVar();
      const inside = smoothstep(px.mul(-0.7), px.mul(0.7), d.mul(size)).oneMinus().toVar();
      out.assign(mix(out, face, inside));
      // The burr thrown up round it, bright on the side of the lamp.
      const burr = smoothstep(px.mul(0.6), px.mul(2.4), abs(d.mul(size).sub(px.mul(1.3)))).oneMinus().toVar();
      out.addAssign(mix(background.mul(3).add(0.04), stops[2], loud.mul(0.85)).mul(burr).mul(wall.mul(-0.75).add(0.35).max(0)));

      // On a light palette the steel is bright, and the heat is only what it leaves on it.
      const bright = background.mul(brushed.mul(0.1).add(blotch.mul(0.08)).add(0.86)).mul(marks.r.mul(0.42).oneMinus()).add(marks.g.mul(0.03)).toVar();
      bright.assign(mix(bright, mix(temper(warm), stops[1], smoothstep(0.4, 0.8, heat)), smoothstep(0.1, 0.34, warm).mul(0.7)));
      const cut = mix(mix(ink.mul(0.35), stops[1], smoothstep(0.35, 0.95, hot)), vec3(1), smoothstep(1, 1.4, hot)).mul(wall.mul(0.2).add(0.95));
      bright.assign(mix(bright, cut, inside));
      bright.addAssign(vec3(0.3).mul(burr).mul(wall.mul(-1)));
      return mix(out.add(mix(stops[2], ink, 0.5).mul(marks.b).mul(0.85)), mix(bright, ink, marks.b), light);
    })(), { order: 0 }));

    // What a drop throws off: a short streak each, worked out from its number and the time.
    const sparks = page.marks(SPARKS, {
      order: 2,
      colour: (m) => {
        const x = m.at.x.sub(0.5).mul(2);
        const y = m.at.y.sub(0.5).mul(2);
        const body = smoothstep(0, 1, abs(y)).oneMinus().mul(smoothstep(-1, 0.7, x)).mul(smoothstep(0.85, 1, x).oneMinus());
        return vec4(mix(stops[1], stops[2].mul(1.6), m.a.x), body.mul(m.a.x.min(1)));
      },
    });
    group.add(sparks.mesh);
    const random = randomFrom(23);
    const thrown = Array.from({ length: SPARKS }, (_, i) => {
      const barb = i % COUNT;
      const side = random() > 0.5 ? 1 : -1;
      return { barb, side, along: random(), fast: 0.25 + random() ** 2 * THROWN, turn: (random() - 0.5) * 1.1, lives: 0.35 + random() * (BURNS - 0.35) };
    });
    let begun = [];

    function draw(ctx, w, h) {
      ctx.globalCompositeOperation = 'lighter';
      const by = randomFrom(7);
      const [R, G, B] = ['#ff0000', '#00ff00', '#0000ff'];
      const thin = Math.max(1, c.pixelRatio.value * c.u.lineWidth.value);
      const scratch = (points, wide, seen) => {
        // A groove, and beside it the edge that catches the light.
        for (const [colour, off] of [[G, thin * 0.8], [R, 0]]) {
          ctx.strokeStyle = colour;
          ctx.globalAlpha = seen;
          ctx.lineWidth = wide;
          ctx.beginPath();
          points.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](x + off, y + off));
          ctx.stroke();
        }
      };
      // Years of wear, mostly one way.
      for (let i = 0; i < 300; i++) {
        const [x, y, long] = [by() * w, by() * h, h * (0.015 + by() ** 3 * 0.55)];
        const a = (by() - 0.5) * 0.6 + (by() > 0.86 ? 1.2 : 0);
        const bow = (by() - 0.5) * 0.12;
        scratch([0, 0.25, 0.5, 0.75, 1].map((t) => [x + Math.cos(a + bow * t) * long * t, y + Math.sin(a + bow * t) * long * t]), Math.max(1, by() * 1.5 * thin), 0.1 + by() * 0.45);
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = B;
      const title = 'EXOSIGIL 3.7 [MESCHACH]';
      const size = Math.min(0.032 * h, (w - 0.09 * h) / measure(title, { size: 1, face: 'wide' }));
      letter(ctx, title, { x: 0.045 * h, y: h * 0.955, size, face: 'wide' });
    }

    let dropped = 99;
    let was = 0;
    let laid = '';
    function fly(dt) {
      let n = 0;
      if (dropped === 0) {
        begun = thrown.map(({ barb, side, along, fast, turn }) => {
          const k = (barb * POINTS + Math.min(POINTS - 2, Math.floor(along * (POINTS - 1)))) * 4;
          const [x, y] = [data[k] * side, data[k + 1]];
          const a = Math.atan2(y, x) + turn;
          return { x: x * size.value, y: y * size.value, vx: Math.cos(a) * fast, vy: Math.sin(a) * fast };
        });
      }
      if (dropped < BURNS) begun.forEach((one, i) => {
        const left = 1 - dropped / thrown[i].lives;
        if (left <= 0) return;
        one.vy -= FALLS * dt;
        const slow = Math.exp(-dt * 1.4);
        one.vx *= slow;
        one.vy *= slow;
        one.x += one.vx * dt;
        one.y += one.vy * dt;
        const fast = Math.hypot(one.vx, one.vy);
        sparks.set(n++, { x: one.x, y: one.y, w: 0.006 + fast * 0.045, h: 0.0032, turn: Math.atan2(one.vy, one.vx), a: [left ** 0.7, 0, 0, 0] });
      });
      sparks.count(n);
    }

    return [{
      object: group,
      frame: ({ dt, renderer }, ridge) => {
        page.frame();
        ears.update(ridge, dt);
        const { x, y } = c.resolution.value;
        size.value = Math.min(1, x / y / WHOLE_FROM);
        const now = `${x} ${y} ${c.pixelRatio.value} ${c.u.lineWidth.value}`;
        if (now !== laid && !print.fit(x, y)) print.paint();
        laid = now;
        const drop = c.signals.drop.value;
        dropped = drop > was + 0.3 ? 0 : dropped + dt;
        was = drop;
        wave.value = Math.min(9, dropped * WAVE);
        struck.value = Math.max(0, 1 - dropped / 0.7) ** 1.5;
        layOut(ears.now, data, c.u.peak.value / USUAL_PEAK);
        held.needsUpdate = true;
        covers.value.set(x / y / 2, 1).divideScalar(size.value);
        const [wide, high] = [Math.ceil(x / 2 / COARSE), Math.ceil(y / COARSE)];
        if (field.width !== wide || field.height !== high) field.setSize(wide, high);
        texel.value.set(covers.value.x / wide, covers.value.y / high);
        const before = renderer.getRenderTarget();
        renderer.setRenderTarget(field);
        quad.render(renderer);
        renderer.setRenderTarget(before);
        fly(dt);
      },
      dispose: () => {
        for (const each of [page, ears, print, held, field, quad.material]) each.dispose();
      },
    }];
  },
};
