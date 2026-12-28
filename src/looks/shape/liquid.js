// Chrome poured over a white sheet, like the front of a record sleeve: a finger of liquid
// metal to each stretch of the spectrum, the bass the thickest and lowest, shot out to its
// full length on the frame it is heard. Loud neighbours run together into one body. What was
// heard runs back from the fingers as ribbons, which neck, swell into drops and thin out as
// they cross the picture. The metal mirrors a studio of three coloured lamps, each as bright
// as its own part of the sound, and the great black word printed under it, on which it lays a
// hard shadow. A drop floods the sheet, and it drains.
//
// The metal is a field worked out once a frame into a texture: how deep inside the liquid a
// point is, and how fast that changes. The sheet reads its edge, its shadow and the way it
// faces from that. On paper of a strong colour the metal is black chrome instead of white.
import { DataTexture, FloatType, Group, HalfFloatType, LinearFilter, Mesh, NearestFilter, NodeMaterial, OrthographicCamera, PlaneGeometry, RedFormat, RenderTarget, Scene } from 'three/webgpu';
import {
  abs, clamp, exp, float, floor, fwidth, int, ivec2, log, max, min, mix, normalize, positionGeometry, sign, sin, smoothstep, sqrt, texture, textureLoad, uniform, varying, vec2, vec3, vec4,
} from 'three/tsl';
import { letter, measure } from '../print/lettering.js';
import { FLAT, createEars, createPage, sheetOf } from '../print/print.js';

const FINGERS = 10;
// Lengths here are in picture heights. The way the liquid runs, in radians from level, and
// where its fingers start, to the right of the middle, in a picture this wide.
const SLOPE = 0.24;
const MOUTH = 0.12;
const WIDE = 1.54;
// How far across the flow the fingers are spread and where the middle of them is, and how much
// more room the lowest takes than the highest.
const SPAN = 1.1;
const CENTRE = 0;
const BASS_ROOM = 2.3;
// How far a finger reaches in silence and at its loudest.
const REACH = [0.05, 0.66];
// The highest finger reaches this share of that, and those between by degrees, which leaves the
// small print in the corner clear.
const HIGHEST = 0.6;
// In shares of a finger's room: the size of its head and the thickness of its neck, in silence
// and at its loudest, and the thickest a ribbon comes to.
const HEAD = [0.3, 0.62];
const NECK = [0.16, 0.36];
const RIBBON = 0.62;
// A head is longer than it is wide by this much.
const LONG = 1.35;
// How soon a ribbon fills to its thickest as it is louder, evening out towards it.
const FILLS = 2.1;
// How many rows of the past there are to a height.
const ROWS_A_HEIGHT = 34;
// How far either side of the roots the fingers turn into ribbons.
const TURN = 0.09;
// The thread that is left between two drops, at the fingers.
const THREAD = 0.0065;
// How softly neighbours run together, and how round the metal stands.
const JOINS = 0.021;
const ROUND = 0.13;
// The past is laid out afresh each frame for the ribbons: how many steps along them, and over
// how many rows either way it is evened out, so that a drop is round.
const ALONG = 192;
const EVENS = 3;
// The most rows of the past that are kept.
const KEEPS = 200;
// The field's height in pixels, and how much more than the picture it covers, for the shadow.
const TALL = 960;
const MARGIN = 1.12;
// Where the shadow falls from what throws it.
const SHADOW = [0.03, -0.042];
// How much deeper the metal is everywhere at the height of a drop.
const FLOOD = 0.23;
// How far down the pool lies that a flood brings up, and how high its rings stand.
const POOL = 0.14;
const RINGS = 0.011;
// At the start of each bar the metal over the great word goes clear and the word is read
// straight through it: how many beats a bar is, the longest it waits where no beat is found,
// and how fast it clouds over again, all in seconds but the first.
const BAR = 4;
const LONGEST_WAIT = 3;
const CLOUDS = 0.55;
// The settings' values in the look's own preset, against which others are measured.
const OWN = { peak: 0.6, lineWidth: 1.25 };

// Each finger's room and its middle across the flow, lowest first.
const LANES = (() => {
  const rooms = Array.from({ length: FINGERS }, (_, i) => BASS_ROOM ** (1 - i / (FINGERS - 1)));
  const all = rooms.reduce((a, b) => a + b, 0);
  let from = CENTRE - SPAN / 2;
  return rooms.map((room) => {
    const wide = (room / all) * SPAN;
    from += wide;
    return { room: wide, middle: from - wide / 2 };
  });
})();

// The studio by which way a reflection looks up or down, -1 to 1, for white chrome and for
// black: a floor, a black horizon, and a sky with a dark beam across it. Each step is [from
// where, its colour (linear), how soft].
const WHITE = [
  [-1.1, [0.95, 0.96, 1], 0.05], [-0.8, [0.42, 0.46, 0.55], 0.25], [-0.5, [0.03, 0.03, 0.05], 0.2], [-0.16, [0.75, 0.78, 0.86], 0.025], [-0.06, [0.005, 0.005, 0.01], 0.03],
  [0.05, [1.15, 1.15, 1.15], 0.02], [0.4, [0.6, 0.65, 0.74], 0.18], [0.62, [0.02, 0.02, 0.03], 0.03], [0.7, [1.1, 1.1, 1.1], 0.03], [0.93, [0.3, 0.33, 0.4], 0.06],
];
const BLACK = [
  [-1.1, [0.02, 0.02, 0.025], 0.05], [-0.8, [0.1, 0.1, 0.12], 0.2], [-0.5, [0.008, 0.008, 0.01], 0.2], [-0.16, [0.12, 0.12, 0.14], 0.025], [-0.06, [0, 0, 0], 0.03],
  [0.05, [0.9, 0.9, 0.95], 0.02], [0.14, [0.02, 0.02, 0.025], 0.03], [0.62, [0, 0, 0], 0.03], [0.7, [0.75, 0.75, 0.8], 0.03], [0.8, [0.03, 0.03, 0.035], 0.05],
];
// The lamps: between which two directions each shines, and the band of the sound it goes by.
const LAMPS = [[-0.62, -0.3, 0.12], [-1.1, -0.74, 0.45], [0.3, 0.55, 0.85]];
// How much of each lamp black chrome swallows.
const SWALLOWED = [0, 0.25, 0.86];
// On a dark sheet there is no shadow to see: the lamps' light spills off the metal instead, this
// far, and this strongly.
const SPILLS = 0.1;
const SPILL = 0.3;

// The print on the sheet, `w` by `h` pixels: red is the great word, green the small print.
function sleeve(ctx, w, h) {
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'lighter';
  const side = h * 0.05;
  const right = w - side;
  const hair = Math.max(1, h / 982);
  // The word is as wide as the sheet; up a tall one it stands on its end.
  const word = { face: 'wide', weight: 0.21 };
  const upright = h > w * 1.25;
  const [long, short] = upright ? [h * 0.72, w] : [w - side * 2, h];
  const tall = Math.min(long / measure('MELT', { ...word, size: 1 }), short * 0.62);
  ctx.save();
  ctx.translate(w / 2, h / 2);
  if (upright) ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = '#f00';
  letter(ctx, 'MELT', { ...word, x: 0, align: 'centre', y: tall * 0.5, size: tall });
  ctx.restore();

  ctx.fillStyle = ctx.strokeStyle = '#0f0';
  const set = (text, x, y, high, more = {}) => letter(ctx, text, { x, y, size: h * high, ...more });
  const top = side;
  set('POUR 19', right, top + h * 0.03, 0.03, { align: 'right' });
  ctx.fillRect(right - h * 0.24, top + h * 0.043, h * 0.24, hair);
  ['DECIMAL ABRICTION BETWEEN SOURCE', 'UNBALANCED KETONES ', 'MEASURING IN PROGRESS'].forEach((line, i) => (
    set(line, right, top + h * (0.062 + i * 0.0155), 0.0082, { align: 'right', face: 'tiny', track: 0.12 })));
  set('SHORTEN MERCURIAL TRANSFER', right, h - h * 0.026, 0.0105, { align: 'right', face: 'tight', track: 0.1 });
  // A target and a scale, up with the rest, where the lowest fingers do not reach.
  const [x, y] = [right - h * 0.02, top + h * 0.135];
  ctx.lineWidth = hair;
  for (const r of [0.02, 0.012]) { ctx.beginPath(); ctx.arc(x, y, h * r, 0, Math.PI * 2); ctx.stroke(); }
  ctx.fillRect(x - h * 0.028, y - hair / 2, h * 0.056, hair);
  ctx.fillRect(x - hair / 2, y - h * 0.028, hair, h * 0.056);
  for (let i = 0; i <= 40; i++) ctx.fillRect(right - h * 0.26 + i * h * 0.005, y + h * 0.014, hair, -h * (i % 10 ? 0.006 : 0.014));
  ctx.globalCompositeOperation = 'source-over';
}

export default {
  name: 'liquid',
  ridge: false,
  page: true,
  layout: FLAT,
  place: ({ along, height }) => vec3(along, height, 0),
  extras(c) {
    const group = new Group();
    const page = createPage(c);
    const ears = createEars(FINGERS, { keeps: KEEPS });
    const past = new Float32Array(ALONG * FINGERS);
    const pastTexture = new DataTexture(past, ALONG, FINGERS, RedFormat, FloatType);
    pastTexture.minFilter = pastTexture.magFilter = NearestFilter;
    // How far back the ribbons go, how much the whole is drawn in for a narrow picture, how
    // far fingers reach and how thick they are against the look's own, and how high the flood is.
    const thins = uniform(1.9);
    const fits = uniform(1);
    const reaches = uniform(1);
    const heavy = uniform(1);
    const flood = uniform(0);
    const clears = uniform(0);

    // ---- the field ---------------------------------------------------------------------
    // How loud finger `i` was `gone` of the way along its ribbon, on a curve with no corners.
    const wasAt = (i, gone) => {
      const x = gone.mul(ALONG - 1).toVar();
      const k = floor(x.add(0.5)).toVar();
      const f = x.sub(k).toVar();
      const read = (by) => textureLoad(pastTexture, ivec2(int(clamp(k.add(by), 0, ALONG - 1)), i)).x;
      const [a, b] = [float(0.5).sub(f), float(0.5).add(f)];
      return read(-1).mul(a.mul(a).mul(0.5)).add(read(0).mul(float(0.75).sub(f.mul(f)))).add(read(1).mul(b.mul(b).mul(0.5)));
    };
    const [cs, sn] = [Math.cos(SLOPE), Math.sin(SLOPE)];
    // A round thing's depth: a distance near its edge, with no crease along its middle.
    const within = (radius, square) => radius.mul(radius).sub(square).div(radius.mul(2));
    const depthAt = (p) => {
      // `s` runs back from the fingers' roots, `t` across them, bass lowest.
      const s = p.x.mul(cs).add(p.y.mul(sn)).sub(fits.mul(MOUTH)).negate().toVar();
      const t = p.y.mul(cs).sub(p.x.mul(sn)).toVar();
      // Nothing ahead of the roots and as `s` behind them, turning from one to the other with no corner.
      const age = s.add(sqrt(s.mul(s).add(TURN * TURN))).mul(0.5).toVar();
      const gone = age.div(thins).min(1).toVar();
      // Far from any finger the metal lies in a pool under the sheet, with rings running out over
      // it, that only a flood brings up.
      const out = sqrt(s.mul(s).add(t.mul(t)).add(0.02)).toVar();
      const rings = sin(out.mul(17).sub(c.time.mul(6))).add(sin(out.mul(9).add(t.mul(7)).sub(c.time.mul(3.4)))).mul(RINGS);
      let sum = exp(rings.sub(POOL).div(JOINS));
      LANES.forEach(({ room, middle }, i) => {
        const thick = heavy.mul(room);
        const sway = sin(age.mul(3.4 + i * 0.23).sub(c.time.mul(0.45)).add(i * 1.9)).mul(gone).mul(0.075);
        const lean = sin(s.mul(5).add(c.time.mul(0.6 + i * 0.07)).add(i * 2.3)).mul(s.negate().max(0)).mul(0.05);
        const off = t.sub(float(middle).mul(gone.mul(0.2).add(1))).sub(sway).sub(lean).toVar();
        const live = ears.step(i).toVar();
        const tip = live.mul((REACH[1] - REACH[0]) * (1 - (1 - HIGHEST) * (i / (FINGERS - 1)) ** 1.5)).mul(reaches).add(REACH[0]).mul(fits).toVar();
        const bulk = live.pow(0.6).toVar();
        const head = thick.mul(bulk.mul(HEAD[1] - HEAD[0]).add(HEAD[0])).toVar();
        const neck = thick.mul(bulk.mul(NECK[1] - NECK[0]).add(NECK[0]));
        const ribbon = exp(wasAt(i, gone).pow(1.3).mul(-FILLS)).oneMinus().mul(thick.mul(RIBBON)).mul(gone.oneMinus().pow(0.6)).add(gone.oneMinus().mul(THREAD));
        // The shaft: a neck behind the head, swelling back into the ribbon the whole way.
        const shaft = max(mix(neck, ribbon, smoothstep(tip.sub(head.mul(1.5)).negate(), 0.16, s)), 0.002).toVar();
        const beyond = max(s.negate().sub(tip.sub(head)), 0);
        const ahead = s.add(tip.sub(head.mul(LONG))).div(LONG);
        sum = sum.add(exp(max(within(shaft, off.mul(off).add(beyond.mul(beyond))).div(JOINS), -40)));
        sum = sum.add(exp(max(within(head, off.mul(off).add(ahead.mul(ahead))).div(JOINS), -40)));
      });
      return log(sum).mul(JOINS).add(flood);
    };
    const quad = new PlaneGeometry(2, 2);
    const fieldMaterial = new NodeMaterial();
    Object.assign(fieldMaterial, { depthTest: false, depthWrite: false, fog: false, lights: false });
    fieldMaterial.vertexNode = vec4(positionGeometry.xy, 0.5, 1);
    const seen = varying(positionGeometry.xy.mul(vec2(page.aspect.mul(0.5), 0.5).mul(MARGIN)));
    // How deep, and how fast that changes across and up: worked out here in full, since a half
    // float is too coarse to take the slope of a mirror from.
    const E = 0.002;
    const here = depthAt(seen).toVar();
    fieldMaterial.fragmentNode = vec4(here, depthAt(seen.add(vec2(E, 0))).sub(here).div(E), depthAt(seen.add(vec2(0, E))).sub(here).div(E), 1);
    const fieldMesh = new Mesh(quad, fieldMaterial);
    fieldMesh.frustumCulled = false;
    const fieldScene = new Scene();
    fieldScene.add(fieldMesh);
    const fieldCamera = new OrthographicCamera();
    const target = new RenderTarget(TALL * WIDE, TALL, { depthBuffer: false, type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, generateMipmaps: false });
    const field = texture(target.texture);
    const at = (p) => field.sample(vec2(p.x.div(page.aspect).div(MARGIN).add(0.5), float(0.5).sub(p.y.div(MARGIN))));

    // ---- the sheet ---------------------------------------------------------------------
    const type = sheetOf(sleeve, { mipmaps: false });
    const typeAt = texture(type.texture);
    const print = (p) => typeAt.sample(vec2(p.x.div(page.aspect).add(0.5), p.y.add(0.5)));
    const paper = c.background;
    const most = max(paper.x, max(paper.y, paper.z));
    const coloured = smoothstep(0.55, 0.85, most.sub(min(paper.x, min(paper.y, paper.z))).div(max(most, 0.05))).mul(c.light);

    // What the metal shows facing `n` at the point `p`.
    const studio = (n, p) => {
      // A mirror turned on its side looks behind itself, where it would show the horizon
      // again, crushed into its edge: it is held at the lamp's light instead.
      const up = n.y.mul(n.z).mul(2);
      const turned = smoothstep(0.7, 0.72, abs(n.y));
      const held = mix(up, sign(n.y).mul(max(abs(up), 0.42)), turned);
      const y = held.add(n.x.mul(n.z).mul(0.44)).add(sin(p.x.mul(3.1).add(p.y.mul(2.3)).add(c.time.mul(0.3))).mul(0.07)).toVar();
      // Where it turns too fast for the pixels, it is softened over what one of them takes in.
      const blur = min(fwidth(y), 0.5).toVar();
      const step = (from, soft) => smoothstep(blur.add(soft).negate().add(from), blur.add(soft).add(from), y);
      const chrome = (steps) => {
        let out = vec3(...steps[0][1]);
        for (const [from, colour, soft] of steps.slice(1)) out = mix(out, vec3(...colour), step(from, soft));
        return out;
      };
      const base = mix(chrome(WHITE), chrome(BLACK), coloured).toVar();
      // The word on the sheet, as the metal turned towards it shows it: small and bent.
      const word = print(p.add(n.xy.mul(vec2(0.4, -0.34)))).x;
      let out = base.mul(word.mul(0.93).mul(smoothstep(0.08, 0.3, blur).oneMinus()).oneMinus());
      LAMPS.forEach(([from, to, band], i) => {
        const there = step(from, 0.02).mul(step(to, 0.02).oneMinus());
        out = mix(out, c.stops[i].mul(1.1), there.mul(ears.heard(band).mul(0.45).add(0.55)).mul(coloured.mul(SWALLOWED[i]).oneMinus()));
      });
      // The word read through it, hardly bent, dark on bright metal and bright on black.
      const through = print(p.add(n.xy.mul(-0.012))).x;
      return mix(out, mix(paper, c.ink, c.light.mul(coloured.oneMinus())), through.mul(clears));
    };
    group.add(page.sheet((p) => {
      const under = p.add(page.slide.mul(0.05)).toVar();
      const ink = print(under);
      const read = at(p).toVar();
      const deep = read.x;
      // The metal stands as the root of how deep it is, so it is upright at its edge.
      const slope = read.yz.mul(ROUND).div(sqrt(max(deep, 2e-4).mul(ROUND * 2)));
      const n = normalize(vec3(slope.negate(), 1)).toVar();
      const metal = studio(n, p);
      const edge = page.px.mul(0.7);
      const inside = smoothstep(edge.negate(), edge, deep);
      const thrown = at(p.sub(vec2(...SHADOW)).sub(page.slide.mul(0.05))).x;
      const shade = smoothstep(edge.negate(), edge, thrown).mul(smoothstep(0.02, 0.05, flood).oneMinus());
      const sheet = mix(paper, c.ink, max(ink.x, ink.y));
      const shaded = sheet.mul(mix(vec3(0.72, 0.74, 0.8), vec3(0.62), coloured));
      const near = smoothstep(-SPILLS, 0, deep);
      const lamp = mix(c.stops[2].mul(ears.heard(LAMPS[2][2])), c.stops[0].mul(ears.heard(LAMPS[0][2]).add(0.12)), smoothstep(-0.2, 0.2, read.z));
      const lit = sheet.add(lamp.mul(near.mul(near).mul(SPILL)));
      return mix(mix(lit, mix(sheet, shaded, shade), c.light), metal, inside);
    }));

    // ---- from frame to frame -------------------------------------------------------------
    // The rows heard, newest first, and the ribbons' levels worked out from them.
    const rows = new Float32Array(KEEPS * FINGERS);
    function lay(ridge) {
      const kept = Math.min(Math.ceil(thins.value * ROWS_A_HEIGHT) + 8, KEEPS);
      for (let k = 0; k < kept; k++) for (let i = 0; i < FINGERS; i++) rows[k * FINGERS + i] = ears.was(i, k + ridge.phase);
      const reach = Math.ceil(EVENS * 2);
      for (let j = 0; j < ALONG; j++) {
        const back = (j / (ALONG - 1)) * thins.value * ROWS_A_HEIGHT - ridge.phase;
        const middle = Math.round(back);
        for (let i = 0; i < FINGERS; i++) {
          let sum = 0;
          let shares = 0;
          for (let k = Math.max(middle - reach, 0); k <= Math.min(middle + reach, kept - 1); k++) {
            const share = Math.exp(-(((k - back) / EVENS) ** 2));
            sum += rows[k * FINGERS + i] * share;
            shares += share;
          }
          past[i * ALONG + j] = sum / shares;
        }
      }
      pastTexture.needsUpdate = true;
    }

    let since = 0;
    let bar = 0;
    return [{
      object: group,
      frame: ({ dt, renderer }, ridge) => {
        page.frame();
        ears.update(ridge, dt);
        since += dt;
        const now = Math.floor(c.signals.beats.value / BAR);
        if (now !== bar || since > LONGEST_WAIT) [bar, since] = [now, 0];
        clears.value = Math.exp(-((since / CLOUDS) ** 4));
        const [across, down] = [c.resolution.value.x, c.resolution.value.y];
        type.fit(across, down);
        fits.value = Math.min(across / down / WIDE, 1.25);
        thins.value = Math.min(Math.max(c.u.rows.value, 12), KEEPS - 12) / ROWS_A_HEIGHT;
        reaches.value = Math.min(c.u.peak.value / OWN.peak, 1.6);
        heavy.value = Math.min(Math.max(c.u.lineWidth.value / OWN.lineWidth, 0.4), 1.7);
        flood.value = c.signals.drop.value ** 1.5 * FLOOD;
        if (ridge) lay(ridge);
        if (!renderer) return;
        const wide = Math.round((TALL * across) / down);
        if (target.width !== wide) target.setSize(wide, TALL);
        const before = renderer.getRenderTarget();
        const mrt = renderer.getMRT();
        renderer.setMRT(null);
        renderer.setRenderTarget(target);
        renderer.render(fieldScene, fieldCamera);
        renderer.setRenderTarget(before);
        renderer.setMRT(mrt);
      },
      dispose: () => {
        page.dispose();
        ears.dispose();
        pastTexture.dispose();
        type.dispose();
        target.dispose();
        quad.dispose();
        fieldMaterial.dispose();
      },
    }];
  },
};
