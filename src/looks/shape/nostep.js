// An armour panel seen straight on: painted plates, seams and fasteners, covered in warnings.
// Across its middle stands a row of shutters, a pair for every band, that part as far as the
// band is loud over the hot light inside, and lift, so their shadows lengthen. The heat then
// runs off down a seam of each band's own, across the armour and past its decals, to a louvre
// at the panel's edge, so what was just heard is still on its way out. On a drop every shutter
// slams open, and they close again one by one while the panel's number counts on.
//
// How it is all laid out is in print/nostep-plan.js, and its decals in print/nostep-dress.js.
import { BufferGeometry, DataTexture, DoubleSide, Float32BufferAttribute, FloatType, Group, Mesh, NearestFilter, RGBAFormat } from 'three/webgpu';
import {
  abs, attribute, clamp, dot, exp, float, floor, fract, int, ivec2, length, max, min, mix, positionGeometry, select, sign, smoothstep, texture, textureLoad, uniform, varying, vec2, vec3, vec4,
} from 'three/tsl';
import { createDecals, inked } from '../print/decals.js';
import { LAID, chamfered, createFitted, createWords, facing, ink, inside, over } from '../print/label-kit.js';
import { mx_fractal_noise_float, mx_noise_float } from '../lib/noise.js';
import { WORDS, dress } from '../print/nostep-dress.js';
import { BANDS, LETTERED, lengthOf, ribbonOf, rowOf, seamsOf } from '../print/nostep-plan.js';
import { FLAT, createEars } from '../print/print.js';

// How far each half of the loudest pair opens, in heights, at the height setting PEAK.
const OPENS = 0.15;
const PEAK = 0.6;
// The lower halves go this share of it, and no further than so many heights.
const LOWER = 0.4;
const STOPS = 0.062;
// How many rows of the past there are to a height of seam at the spacing setting SPACED, and how far light from a seam falls
// on the paint to either side, in heights.
const ROWS_A_HEIGHT = 112;
const SPACED = 0.38;
const GLOWS = 0.045;
const SLATS = 7;
// The colours of heat for a gradient that is all greys, in linear light, coolest first.
const HOT = [[1, 0.012, 0.06], [1, 0.15, 0.007], [1, 0.75, 0.26]];
// Room round a shutter for its shadow, in heights.
const ROOM = 0.05;
// The light the open shutters throw, in so many steps across the row, each lit by the bands
// near it, and how near, in heights.
const STEPS = 96;
const NEAR = 0.045;
// A drop: how long everything stands open, how long there is from one pair's closing to the
// next's, and how soon a pair is shut, in seconds; and how fast the wave of heat runs out, in
// heights a second.
const HELD = 0.5;
const APART = 0.052;
const SHUTS = 0.07;
const WAVE = 1.5;
// The narrowest picture the whole panel is laid out for, as its width over its height.
const LEAST = 1.32;

export default {
  name: 'nostep',
  ridge: false,
  page: true,
  layout: FLAT,
  place: ({ along, height }) => vec3(along, height, 0),
  extras(c) {
    const group = new Group();
    const page = createFitted(c, LEAST);
    const ears = createEars(BANDS, { keeps: 128 });
    const decals = createDecals();
    const words = createWords(WORDS);
    const { px } = page;
    const fine = px.div(c.pixelRatio);
    const lamp = vec2(-0.55, 0.83);
    const paint = c.background;
    const reach = uniform(1);
    const closeness = uniform(ROWS_A_HEIGHT);
    // How far each pair stands open, 0 to 1 and more on a drop, for this frame.
    const openData = new Float32Array(BANDS * 4);
    const openness = new DataTexture(openData, BANDS, 1, RGBAFormat, FloatType);
    // What light there is along the row: how strong, and how far the pairs there stand open.
    const spillData = new Float32Array(STEPS * 4);
    const spill = new DataTexture(spillData, STEPS, 1, RGBAFormat, FloatType);
    for (const each of [openness, spill]) {
      each.minFilter = NearestFilter;
      each.magFilter = NearestFilter;
      each.needsUpdate = true;
    }
    const flood = uniform(0);
    const wave = uniform(-9);
    const openOf = (band) => textureLoad(openness, ivec2(int(band.add(0.5)), 0)).x;
    // The upper half goes all the way and the lower one stops short of the lettering under it.
    const opened = (level, side) => select(side.greaterThan(0), level.mul(OPENS), min(level.mul(OPENS * LOWER), STOPS)).mul(reach);
    // How much colour the gradient has: 0 for greys.
    const coloured = c.stops.reduce((so, stop) => max(so, max(stop.r, max(stop.g, stop.b)).sub(min(stop.r, min(stop.g, stop.b)))), float(0));
    const dark = mix(paint.mul(0.2), mix(c.ink, vec3(0.012), 0.78), c.light);
    // How heat looks: a deep glow, then the middle colour, then nearly white, brighter than paint.
    // A gradient with no colour of its own still has hot metal behind it.
    const [deep, warm, hottest] = c.stops.map((stop, i) => mix(vec3(...HOT[i]), stop, smoothstep(0.04, 0.14, coloured)));
    const heat = (h) => mix(mix(deep, warm, smoothstep(0.25, 0.65, h)), hottest, smoothstep(0.6, 1, h)).mul(h.mul(1.9).add(0.35));
    const metal = mix(paint.mul(2.2).add(0.09), mix(c.ink, paint, 0.42), c.light);
    // The coats a plate can have: the panel's own, the hot colour, a dark one, a tone between.
    const coats = [paint, deep.mul(mix(0.62, 0.9, c.light)), mix(paint.mul(0.36), mix(c.ink, paint, 0.07), c.light), mix(paint.mul(1.5), mix(paint, c.ink, 0.13), c.light)];
    const coatOf = (n) => coats.reduce((so, one, i) => (i ? select(n.greaterThan(i - 0.5), one, so) : one), null);

    // What years of use leave on paint: a thin uneven wash, and runs of it down from the top.
    const wash = (p) => mx_fractal_noise_float(vec3(p.mul(5.5), 0.5), 3).mul(0.035).add(mx_noise_float(vec3(p.x.mul(46), p.y.mul(2.6), 3.5)).mul(0.022)).add(1);
    // Where paint has chipped off an edge, `d` being how far inside it a point is (below 0).
    const chipped = (p, d, seed) => {
      const rough = mx_noise_float(vec3(p.mul(62), seed)).mul(0.6).add(mx_noise_float(vec3(p.mul(170), seed)).mul(0.4)).add(mx_noise_float(vec3(p.mul(9), seed)).mul(0.5));
      return smoothstep(0.02, 0.07, rough.sub(0.42).sub(d.negate().mul(34)));
    };

    // The panel itself.
    group.add(page.sheet((p) => paint.mul(float(0.9).add(p.y.mul(0.14)).sub(p.x.mul(0.05))).mul(wash(p))));

    // Plates that do not move: a = [cut, fasteners, coat, tone], b = [how proud it stands, a
    // number of its own, 1 for a diagonal block of another tone, 0].
    const plates = page.marks(90, {
      order: 1, material: LAID,
      colour: (q) => {
        const half = q.size.mul(0.5);
        const d = chamfered(q.from, half, q.a.x).toVar();
        const n = facing(q.from, half, q.a.x);
        const rim = smoothstep(-0.0052, -0.0044, d).toVar();
        const at = q.from.add(q.b.y.mul(3.7)).toVar();
        const coat = coatOf(q.a.z).toVar();
        const block = select(q.from.x.add(q.from.y).greaterThan(half.x.mul(0.18)), 1, 0).mul(q.b.z);
        const soiled = exp(d.div(0.016)).mul(0.1).mul(mx_noise_float(vec3(at.mul(13), 1)).add(0.8));
        const face = coat.mul(q.a.w.add(q.from.y.mul(0.1)).sub(block.mul(0.075)).sub(soiled)).mul(wash(at)).add(dot(n, lamp).mul(rim).mul(q.b.x.mul(0.2)).mul(coat.add(0.06)));
        const worn = mix(face, metal, chipped(at, d, q.b.y).mul(0.85));
        // As far in from a cut corner as from the sides.
        const corner = abs(q.from).sub(half.sub(max(0.0135, q.a.x.add(0.02).mul(0.5)))).toVar();
        const bolt = length(corner).sub(0.0042);
        const slot = abs(corner.x.add(corner.y)).sub(0.0007);
        const bolts = inside(abs(bolt).sub(px.mul(0.5)), fine).max(inside(max(bolt, slot), fine)).mul(q.a.y);
        const seam = inside(abs(d).sub(px.mul(0.8)), fine);
        return over(over(ink(worn, inside(d, fine)), ink(c.ink.mul(mix(0.4, 1, c.light)), bolts.mul(0.5))), ink(dark, seam.mul(0.75)));
      },
    });
    group.add(plates.mesh);

    // The decals on the armour and those on the shutters, and the lettering: a = its place in
    // the sheet, b = [ink, and LETTERED more for lettering, the band it rides on, which half,
    // 1 if in that ink alone]. The inks: a grey, the hot colour, a paler grey, the darkest, one
    // for painted plates and a faint one for the big number.
    const inks = [mix(c.ink, paint, 0.22), c.stops[0], mix(c.ink, paint, 0.58), c.ink, mix(c.ink, paint, c.light), mix(c.ink, paint, 0.63)];
    const inkOf = (n) => inks.reduce((so, one, i) => (i ? select(n.greaterThan(i - 0.5), one, so) : one), null);
    // A decal has been on for years too: rubbed thin in places.
    const rubbed = (q) => mix(0.8, 0.97, smoothstep(-0.55, -0.3, mx_noise_float(vec3(q.from.mul(150), q.n.mul(0.37)))));
    // One material does for all of them, because each one more has to be compiled before the
    // look can be shown: what stands still is on a half that never opens.
    const marked = (most, order) => page.marks(most, {
      order, material: LAID,
      move: (m) => ({ at: m.at.add(vec2(0, opened(openOf(m.b.y), m.b.z).mul(m.b.z))) }),
      colour: (q) => {
        const place = mix(q.a.xy, q.a.zw, q.at);
        const lettered = q.b.x.greaterThan(LETTERED - 0.5);
        const plain = q.b.w.greaterThan(0.5);
        const first = inkOf(select(lettered, q.b.x.sub(LETTERED), q.b.x));
        const seen = inked(texture(decals.texture, place), first, select(plain, first, c.stops[0]), select(plain, first, inks[2]));
        const word = texture(words.texture, place).a;
        return ink(select(lettered, first, seen.rgb), select(lettered, word, seen.a).mul(rubbed(q)));
      },
    });
    const sets = { still: marked(1020, 2), riding: marked(290, 9), digits: marked(2, 2) };
    for (const set of Object.values(sets)) group.add(set.mesh);

    // The seams, twice over: the channels themselves, with the heat in them, and over the decals
    // beside them the light it throws on what it passes.
    const seams = new BufferGeometry();
    const seamPoint = attribute('point', 'vec4');
    const seamOwn = attribute('own', 'vec3');
    const ribbon = (colour, order) => {
      const material = page.plain({ ...LAID, side: DoubleSide });
      const [at, band] = [varying(seamPoint), varying(seamOwn)];
      material.vertexNode = page.onPage(seamPoint.xy).mul(vec4(1, page.share, 1, 1)).add(positionGeometry.mul(0).x);
      material.fragmentNode = colour({ run: at.z, across: at.w, band: band.x, half: band.y.mul(clamp(c.u.lineWidth, 0.5, 1.7)), left: band.z.sub(at.z) });
      const mesh = new Mesh(seams, material);
      mesh.frustumCulled = false;
      mesh.renderOrder = order;
      group.add(mesh);
      return material;
    };
    const heatAt = (band, run) => {
      const off = run.sub(wave).div(0.09).toVar();
      const passing = exp(off.mul(off).negate());
      return max(ears.at(band.add(0.5).div(BANDS), run.mul(closeness)), passing);
    };
    const seamMaterials = [
      ribbon((q) => {
        const d = abs(q.across).sub(q.half).toVar();
        const h = heatAt(q.band, q.run).toVar();
        const lip = inside(abs(d.sub(px)).sub(px.mul(0.8)), fine);
        const off = q.across.div(q.half).mul(1.1);
        const core = exp(off.mul(off).negate());
        // Ribs across the channel, for the heat to be seen moving past.
        const rib = smoothstep(0.36, 0.44, abs(fract(q.run.mul(90)).sub(0.5))).mul(0.45);
        const channel = mix(dark, heat(h).mul(rib.oneMinus()), core.mul(smoothstep(0.07, 0.36, h)));
        const edge = mix(paint.mul(float(0.94).sub(sign(q.across).mul(0.28))), heat(h), h.mul(h).mul(0.8));
        return over(ink(edge, lip.mul(0.85)), ink(channel, inside(d, fine)));
      }, 3),
      ribbon((q) => {
        const d = max(abs(q.across).sub(q.half), 0);
        const h = heatAt(q.band, q.run);
        const near = exp(d.div(-0.0085)).mul(0.55).add(exp(d.div(-0.021)).mul(0.22)).mul(smoothstep(GLOWS * 0.6, GLOWS, abs(q.across)).oneMinus());
        return ink(mix(deep, warm, h.mul(0.5)).mul(1.15), near.mul(h.mul(h)).mul(smoothstep(-0.5, 0.5, d.div(fine))).mul(smoothstep(0, GLOWS * 0.8, q.left)));
      }, 4),
    ];

    // Louvres: a = [band, how far down its seam it is, the way it faces: x, y], b = [its cut, 0, 0, 0].
    const louvres = page.marks(BANDS, {
      order: 3, material: LAID,
      colour: (q) => {
        const half = q.size.mul(0.5);
        const way = q.a.zw;
        const d = chamfered(q.from, half, q.b.x).toVar();
        const long = dot(q.size, abs(way));
        const t = dot(q.from, way).div(long).add(0.5).mul(SLATS).toVar();
        const h = heatAt(q.a.x, q.a.y.add(floor(t).add(0.5).mul(long.div(SLATS)))).toVar();
        const k = fract(t);
        const blade = smoothstep(0.5, 0.6, k);
        const slit = heat(h).mul(smoothstep(0, 0.45, h)).mul(smoothstep(0, 0.35, k).mul(0.7).add(0.3)).add(dark);
        const lipped = mix(paint.mul(float(0.66).add(k.mul(0.34))), heat(h), h.mul(0.4).mul(smoothstep(0.6, 1, k).oneMinus()));
        return over(ink(paint.mul(0.8), inside(d, fine)), ink(mix(slit, lipped, blade), inside(d.add(px.mul(2.5)), fine)));
      },
    });
    group.add(louvres.mesh);

    // The room behind the shutters, a mark for each band: a = [band, 1 if bare, half
    // its width, how far up and down it is seen while the shutters are closed].
    const slots = page.marks(BANDS, {
      order: 5, depth: 0.25, material: LAID,
      colour: (q) => {
        const level = openOf(q.a.x).toVar();
        const y = abs(q.from.y).toVar();
        const open = opened(level, q.from.y);
        const grille = smoothstep(0.3, 0.42, abs(fract(q.from.y.div(0.0105)).sub(0.5)).mul(2));
        const strut = smoothstep(px.mul(0.6), px.mul(1.6), abs(abs(q.from.x).sub(q.a.z.mul(0.56)))).oneMinus();
        const near = exp(y.div(open.mul(0.62).add(0.012)).negate());
        const hot = heat(clamp(level.mul(0.44).add(near.mul(0.7)), 0, 1.1)).mul(smoothstep(0.02, 0.2, level));
        // One without its covers shows what is behind them: ribs, and the light only where it is loud.
        const works = mix(dark, metal.mul(0.5), smoothstep(0.55, 0.62, abs(fract(q.from.y.mul(38)).sub(0.5)).mul(2)).mul(0.5));
        const lit = smoothstep(open, open.add(0.012), y).oneMinus();
        const shown = mix(mix(dark, hot, mix(0.15, 1, grille).mul(strut.mul(0.6).oneMinus())), mix(works.add(hot.mul(exp(y.sub(open).max(0).div(-0.02))).mul(0.25)), hot.mul(mix(0.15, 1, grille)), lit), q.a.y);
        return ink(shown, inside(y.sub(max(q.a.w, open)), fine));
      },
    });
    group.add(slots.mesh);

    // The shutters: a = [upper or lower, its cut, band, how steeply the pair meets], b = [coat,
    // the share of the way it goes, a number of its own, 1 for the piston of a bare one].
    const shutters = page.marks(BANDS * 4, {
      order: 6, depth: -0.12, material: LAID,
      move: (m) => ({ at: m.at.add(vec2(0, opened(openOf(m.a.z), m.a.x).mul(m.a.x).mul(m.b.y))) }),
      colour: (q) => {
        const level = openOf(q.a.z).mul(q.b.y).toVar();
        const half = q.size.mul(0.5).sub(ROOM).toVar();
        // The edge it meets the other half on, where that slants through the pair's middle.
        const meetsAt = (p) => q.a.w.mul(p.x).sub(p.y.add(half.y.mul(q.a.x))).mul(q.a.x).mul(0.9);
        const shape = (p) => max(chamfered(p, half, q.a.y), select(abs(q.a.w).greaterThan(0.01), meetsAt(p), -1));
        const d = shape(q.from).toVar();
        const cast = shape(q.from.sub(vec2(0.013, -0.024).mul(level)));
        const soft = level.mul(0.022).add(0.0015);
        const shade = smoothstep(soft.negate(), soft, cast).oneMinus().mul(0.55);
        // Which way its nearest edge faces.
        const onMeet = select(abs(q.a.w).greaterThan(0.01).and(meetsAt(q.from).greaterThan(chamfered(q.from, half, q.a.y))), 1, 0);
        const n = mix(facing(q.from, half, q.a.y), vec2(q.a.w, -1).mul(q.a.x).mul(0.9), onMeet).toVar();
        const bevel = smoothstep(-0.0064, -0.0054, d).toVar();
        const coat = mix(coatOf(q.b.x), metal, q.b.w).toVar();
        const at = q.from.add(q.b.z.mul(2.3)).toVar();
        const face = coat.mul(float(0.985).add(q.from.y.mul(0.2)).sub(exp(d.add(0.006).div(0.012)).mul(0.07))).mul(wash(at));
        const edge = coat.mul(1.04).add(0.02).mul(float(0.86).add(dot(n, lamp).mul(0.27)));
        // The side towards the light inside catches it.
        const toward = q.from.y.mul(q.a.x).add(half.y).toVar();
        const caught = exp(max(toward, 0).div(level.mul(0.03).add(0.004)).negate()).mul(min(level, 1));
        const facingIn = clamp(n.y.mul(q.a.x).negate(), 0, 1);
        const body = mix(mix(face, edge, bevel), metal.mul(float(0.8).add(dot(n, lamp).mul(0.2))), chipped(at, d, q.b.z).mul(0.9));
        const warmed = mix(body, heat(min(level, 1)).mul(mix(0.8, 1.25, bevel)), caught.mul(mix(0.55, facingIn.mul(0.6).add(0.4), bevel)));
        const seam = inside(abs(d).sub(px.mul(0.5)), fine);
        return over(over(ink(vec3(0), shade), ink(warmed, inside(d, fine))), ink(dark, seam.mul(0.55)));
      },
    });
    group.add(shutters.mesh);

    // What the open shutters throw on the paint round them, and on a drop on all of it.
    const row = uniform(1.6);
    group.add(page.sheet((p) => {
      const x = clamp(p.x.div(row).add(0.5), 0, 1).mul(STEPS - 1).toVar();
      const i = floor(x);
      const read = (n) => textureLoad(spill, ivec2(int(n.min(STEPS - 1)), 0));
      const here = mix(read(i), read(i.add(1)), fract(x)).toVar();
      const beyond = max(abs(p.y).sub(opened(here.y, p.y)), 0);
      const off = max(abs(p.x).sub(row.mul(0.5)), 0);
      const falls = exp(beyond.div(-0.07)).mul(0.52).add(exp(beyond.div(-0.26)).mul(flood).mul(0.5));
      const k = here.x.mul(falls).mul(exp(off.div(-0.045))).mul(smoothstep(-0.004, 0.012, abs(p.y).sub(opened(here.y, p.y))));
      return ink(mix(deep, warm, flood.mul(0.5).add(0.35)).mul(1.1), clamp(k, 0, 0.85));
    }, { order: 10, transparent: true, material: LAID }));


    // ---- from here on ordinary code ----------------------------------------------------------

    let plan = null;
    let numbered = null;
    let shows = 8;
    function number(n) {
      if (!numbered) return;
      const { x, y, h } = numbered;
      let at = x;
      [Math.floor(n / 10) % 10, n % 10].forEach((one, i) => {
        const w = h * words.aspect(`d${one}`);
        sets.digits.set(i, { x: at + w / 2, y: y + h / 2, w, h, a: words.rect(`d${one}`), b: [LETTERED + 5, 0, 0, 0] });
        at += w + h * 0.07;
      });
      sets.digits.count(2);
    }

    function layOut([across, tall]) {
      const set = rowOf(across);
      plan = { ...set, across, tall, seams: seamsOf(across, set) };
      row.value = set.right - set.left;
      const points = [];
      const own = [];
      const index = [];
      plan.seams.forEach(({ points: line, louvre, band }, i) => {
        const first = points.length / 4;
        const corners = ribbonOf(line, GLOWS);
        const half = band < 4 ? 0.0056 : 0.0042;
        const reaches = lengthOf(line);
        for (const corner of corners) {
          points.push(...corner);
          own.push(band, half, reaches);
        }
        for (let k = 0; k < corners.length; k += 4) index.push(first + k, first + k + 1, first + k + 2, first + k + 1, first + k + 3, first + k + 2);
        louvres.set(i, { ...louvre, a: [band, reaches, ...louvre.way], b: [Math.min(louvre.w, louvre.h) * 0.22, 0, 0, 0] });
      });
      louvres.count(BANDS);
      seams.setAttribute('point', new Float32BufferAttribute(points, 4));
      seams.setAttribute('own', new Float32BufferAttribute(own, 3));
      seams.setAttribute('position', new Float32BufferAttribute(new Float32Array((points.length / 4) * 3), 3));
      seams.setIndex(index);

      let n = 0;
      const shutter = (one, i, side, { share = 1, tallness, w = one.w, y = 0, piston = 0, coat = one.coat }) => shutters.set(n++, {
        x: one.x, y: side * (y + tallness / 2), w: w + ROOM * 2 - 0.0026, h: tallness + ROOM * 2,
        a: [side, piston ? 0.004 : side > 0 ? 0.0095 : 0.0065, i, piston ? 0 : one.slant], b: [coat, share, i * 0.31 + side, piston],
      });
      // The leaves behind come first, so that those in front lie over them.
      plan.shutters.forEach((one, i) => {
        slots.set(i, { x: one.x, y: 0, w: one.w + 0.001, h: 0.5, a: [i, one.bare ? 1 : 0, one.w / 2, Math.min(one.up, one.down) - 0.002] });
        if (one.leaf) for (const side of [1, -1]) shutter(one, i, side, { share: 0.5, tallness: (side > 0 ? one.up : one.down) + 0.012, coat: 3 });
      });
      plan.shutters.forEach((one, i) => {
        for (const side of [1, -1]) {
          const tallness = side > 0 ? one.up : one.down;
          if (one.bare) {
            // Only what the covers hung on is left: a head on two rods.
            for (const lean of [-0.24, 0.24]) shutters.set(n++, {
              x: one.x + one.w * lean, y: side * 0.075, w: 0.006 + ROOM * 2, h: 0.125 + ROOM * 2, a: [side, 0.0005, i, 0], b: [0, 1, i + lean, 1],
            });
            shutter(one, i, side, { tallness: 0.02, w: one.w * 0.8, piston: 1 });
          } else shutter(one, i, side, { tallness });
        }
      });
      shutters.count(n);
      slots.count(BANDS);

      // Which bands light each step along the row.
      near = Array.from({ length: STEPS }, (_, k) => {
        const x = set.left + ((k + 0.5) / STEPS) * row.value;
        return plan.shutters.map((one) => {
          const off = Math.max(0, Math.abs(one.x - x) - one.w / 2);
          return Math.exp(-((off / NEAR) ** 2) * 2);
        });
      });
      numbered = dress(plan, { plates, sets, decals, words });
      number(shows);
    }

    let near = [];
    let dropped = Infinity;
    let counted = 8;
    function openUp(dt) {
      dropped += dt;
      let most = 0;
      for (let i = 0; i < BANDS; i++) {
        // On a drop they all stand open, and close one after the other from the bass up.
        const since = dropped - HELD - i * APART;
        const forced = dropped < 60 ? (since < 0 ? 1.12 : 1.12 * Math.exp(-since / SHUTS)) : 0;
        const level = Math.max(ears.now[i] ** 1.25, forced);
        openData[i * 4] = level;
        most = Math.max(most, forced);
      }
      openness.needsUpdate = true;
      for (let k = 0; k < STEPS; k++) {
        let light = 0;
        let open = 0;
        let sum = 0;
        for (let i = 0; i < BANDS; i++) {
          const w = near[k]?.[i] ?? 0;
          light = Math.max(light, openData[i * 4] * w);
          open += openData[i * 4] * w * w;
          sum += w * w;
        }
        spillData[k * 4] = Math.min(light, 1.1) ** 1.6;
        spillData[k * 4 + 1] = sum ? open / sum : 0;
      }
      spill.needsUpdate = true;
      flood.value = dropped < HELD ? Math.exp(-dropped * 1.2) : Math.max(0, flood.value - dt * 1.6);
      wave.value = dropped < 3 ? dropped * WAVE - 0.05 : -9;
      // The number runs on by one for every pair that shuts, and stops at the next panel's.
      const shut = Math.floor((dropped - HELD) / APART);
      const now = dropped < HELD ? 0 : shut < BANDS ? shut + 1 : counted;
      if (dropped < 60 && now !== shows) {
        shows = now;
        number(now);
      }
    }

    return [{
      object: group,
      frame: ({ dt }, ridge) => {
        page.frame();
        ears.update(ridge, dt);
        const size = page.fit();
        if (size) layOut(size);
        reach.value = c.u.peak.value / PEAK;
        closeness.value = (ROWS_A_HEIGHT * SPACED) / c.u.spacing.value;
        if (c.signals.drop.value > 0.95 && dropped > HELD + BANDS * APART + 0.5) {
          dropped = 0;
          counted = (counted % 99) + 1;
        }
        openUp(dt);
      },
      dispose: () => {
        for (const each of [page, ears, decals, words, openness, spill, seams, ...seamMaterials]) each.dispose();
      },
    }];
  },
};
