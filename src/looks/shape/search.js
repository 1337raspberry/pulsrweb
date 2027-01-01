// A box of cut acrylic with a lamp at the back of it. The hole nearest the lamp is the spectrum
// as it is heard, a petal to a band, standing at its full reach at once; every sheet in front
// is that hole as it was cut a moment before, coming towards you and growing until it runs off
// the picture. The lamp is the bass, and its light runs out along the cut edges one after the
// other. Three great letters stand in the box: two in front of everything, and one so deep that
// the sheets cover it until the music is loud enough to push them aside. A drop throws every
// sheet past you, and another stack comes up behind in another order of colours.
import { Color, DataTexture, FloatType, Group, NearestFilter, RGBAFormat, RepeatWrapping, Vector2, Vector4 } from 'three/webgpu';
import {
  Fn, If, abs, atan, clamp, cos, dot, exp, float, floor, fract, int, ivec2, length, max, min, mix, select, sin, smoothstep, sqrt, texture, textureLoad, uniform, uniformArray, vec2, vec3, vec4,
} from 'three/tsl';
import { follow } from '../lib/backdrop-kit.js';
import { ANGLES, BANDS, MOST, createStack, soften } from '../print/search-sheets.js';
import { FIRST, SECOND, cover, penOn, plateAt } from '../print/poster.js';
import { FLAT, createEars, createPage, sheetOf } from '../print/print.js';

// Rows of sound to one sheet.
const ROWS = 6;
// The least pace of the stack, against its full one, when there is nothing to hear.
const IDLES = 0.07;
// The orders the three colours come in from the lamp outwards, one stack after the next. The
// first and the last are never neighbours, because colours that far apart mix to mud.
const ORDERS = [[0, 1, 2], [2, 1, 0], [1, 0, 1, 2]];
// How many places from the lamp the last colour is reached, and how far on it has gone dark.
const [LAST, DARK] = [5.2, 11];
// How far a sheet slides for each place it is in front, for a full lean of the camera and for
// the box's own slow sway, in heights.
const [LEANS, SWAYS] = [0.035, 0.005];
// How long the light takes from one sheet's edge to the next, in seconds.
const RUNS = 0.035;
// The tile the sheets are printed from: its size in pixels, and in heights at the lamp.
const TILE = 1024;
const TILED = 0.42;
// The letters' box is this many times wider than it is tall. Two of them are in front of
// everything, by this many places.
const LONG = 1.77;
const FRONT = 9;
// How far from its edge a sheet's shadow and cut face reach at the most, in heights.
const NEARBY = 0.11;
// The third letter stands this many places from the lamp.
const DEEP = 3;

export default {
  name: 'search',
  ridge: false,
  page: true,
  layout: FLAT,
  place: ({ along, height }) => vec3(along, height, 0),
  extras(c) {
    const { background, stops, ink, light, signals, u } = c;
    const group = new Group();
    const page = createPage(c);
    const { px } = page;
    const ears = createEars(BANDS, { keeps: 4 });
    const stack = createStack();

    // ---- what the shader is told ----
    // The holes, four sheets to a texel: three rows of how far each edge is, three of how fast
    // that changes with the angle, and the same six for the edge softened,
    // which its shadow and its light go by.
    const packs = Math.ceil(MOST / 4);
    const data = new Float32Array(ANGLES * packs * 4 * 4).fill(99);
    const holes = new DataTexture(data, ANGLES, packs * 4, RGBAFormat, FloatType);
    holes.minFilter = NearestFilter;
    holes.magFilter = NearestFilter;
    const centre = uniform(new Vector2(0.3, 0.07));
    const lean = uniform(new Vector2());
    const bass = uniform(0);
    const flash = uniform(0);
    const time = uniform(0);
    // For each sheet: how many places in front, how brightly its edge is lit, how much larger, its
    // number; and its colour.
    const about = uniformArray(Array.from({ length: MOST }, () => new Vector4(0, 0, 1, 0)), 'vec4');
    const tints = uniformArray(Array.from({ length: MOST }, () => new Vector4()), 'vec4');
    // The three letters' box: its left foot, and how tall it is.
    const block = uniform(new Vector4(0, 0, 0.5, 0));

    // The printing on the sheets: small marks on a tile that repeats, larger the nearer a sheet is.
    const printed = sheetOf((ctx, w, h) => {
      const pen = penOn(ctx, w, h, 1);
      pen.ink(FIRST);
      for (const x of [-0.375, -0.125, 0.125, 0.375]) for (const y of [-0.375, -0.125, 0.125, 0.375]) pen.cross(x, y, 0.009);
      pen.text('BROKEN MEMORIES ENGINEERING', -0.33, 0.24, 0.022);
      pen.text('DO NOT CLEAR', 0.0, -0.06, 0.022);
      pen.text('UNDERSTOOD', -0.42, -0.27, 0.022);
      pen.text('3 MM', 0.27, 0.27, 0.034, { face: 'wide', weight: 0.2 });
      pen.decal('arrowlong', 0.1, -0.24, 0.03, [FIRST, FIRST, FIRST]);
      pen.decal('hazard', -0.2, 0.05, 0.024, [FIRST, FIRST, FIRST]);
      pen.target(-0.29, -0.06, 0.028);
      pen.dots(0.2, 0.12, 6, 4, 0.02, 0.004);
      pen.ruler(-0.06, 0.43, 12, 0.012, 0.03);
    });
    printed.texture.wrapS = RepeatWrapping;
    printed.texture.wrapT = RepeatWrapping;
    printed.fit(TILE, TILE);

    // ---- the letters ----
    // Each is a few plates; how far outside it a point is, for a letter as tall as 1.
    const plate = (q, x, y, w, h, cuts = [0, 0, 0, 0]) => plateAt(q.sub(vec2(x + w / 2, y + h / 2)), vec2(w / 2, h / 2), vec4(...cuts));
    const H = (q) => min(min(plate(q, 0, 0, 0.21, 1, [0.07, 0, 0, 0]), plate(q, 0.47, 0, 0.21, 1, [0, 0, 0.07, 0])), plate(q, 0.1, 0.4, 0.5, 0.2));
    const I = (q) => plate(q, 0.78, 0, 0.21, 1, [0, 0.07, 0, 0.07]);
    const T = (q) => min(plate(q, 1.09, 0.8, 0.68, 0.2, [0.07, 0, 0.07, 0]), plate(q, 1.325, 0, 0.21, 0.9, [0, 0, 0, 0.07]));

    // What is printed on the front two, in a box as wide as all three: two inks.
    const labels = sheetOf((ctx, w, h) => {
      const pen = penOn(ctx, w, h, Math.max(1, h / 540));
      const [x, y] = [-LONG / 2, -0.5];
      pen.ink(FIRST).text('SEARCH', x + 0.045, y + 0.485, 0.052, { face: 'wide', weight: 0.2 });
      pen.text('FALSIFY WITHOUT UNDERSTANDING', x + 0.045, y + 0.448, 0.0195);
      pen.decal('barcode', x + 0.05, y + 0.105, 0.05, [FIRST, FIRST, FIRST]);
      pen.decal('loudtri', x + 0.523, y + 0.945, 0.092, [FIRST, FIRST, SECOND]);
      pen.text('UNBROKEN LINEAGE WILL NOT CREATE LIGHT', x + 0.866, y + 0.115, 0.0235, { turn: 1 });
      pen.text('FORCIBLE CREATION OF ENLIGHTEN', x + 0.91, y + 0.115, 0.0235, { turn: 1 });
      pen.ink(SECOND);
      for (let i = 0; i < 4; i++) pen.box(x + 0.835 + i * 0.026, y + 0.8, 0.018, 0.018);
      pen.ink(FIRST);
      pen.cross(x + 0.885, y + 0.88, 0.014);
      pen.cross(x + 0.575, y + 0.12, 0.014);
      pen.cross(x + 0.105, y + 0.88, 0.014);
    }, { mipmaps: false });

    group.add(page.sheet((p) => Fn(() => {
      const q = p.sub(centre).toVar();
      const r = length(q).max(1e-4).toVar();
      const out = q.div(r).toVar();
      const round = vec2(out.y.negate(), out.x);
      const turn = fract(atan(q.y, q.x).div(Math.PI * 2).add(1)).mul(ANGLES).toVar();
      const from = floor(turn).toVar();
      const t = turn.sub(from).toVar();
      const [here, next] = [int(from).mod(ANGLES), int(from).add(1).mod(ANGLES)];
      // Every edge at this angle, a smooth curve between one direction and the next.
      const step = (Math.PI * 2) / ANGLES;
      const [t2, t3] = [t.mul(t).toVar(), t.mul(t).mul(t).toVar()];
      const [h0, h1, h2, h3] = [t3.mul(2).sub(t2.mul(3)).add(1), t3.sub(t2.mul(2)).add(t).mul(step), t2.mul(3).sub(t3.mul(2)), t3.sub(t2).mul(step)];
      const far = [];
      const lies = [];
      const softs = [];
      const slants = [];
      for (let k = 0; k < packs; k++) {
        const [a, b] = [textureLoad(holes, ivec2(here, k)), textureLoad(holes, ivec2(next, k))];
        const [sa, sb] = [textureLoad(holes, ivec2(here, k + packs)).toVar(), textureLoad(holes, ivec2(next, k + packs)).toVar()];
        far.push(a.mul(h0).add(sa.mul(h1)).add(b.mul(h2)).add(sb.mul(h3)).toVar());
        lies.push(mix(sa, sb, t).toVar());
        const [ya, yb] = [textureLoad(holes, ivec2(here, k + packs * 2)).toVar(), textureLoad(holes, ivec2(next, k + packs * 2)).toVar()];
        softs.push(mix(ya, yb, t).toVar());
        slants.push(mix(textureLoad(holes, ivec2(here, k + packs * 3)), textureLoad(holes, ivec2(next, k + packs * 3)), t).toVar());
      }

      // The lamp and its glass: tubes side by side, each a band.
      const across = q.x.mul(0.94).add(q.y.mul(0.34)).div(0.062).toVar();
      const tube = ears.step(int(abs(floor(across)).min(BANDS - 1)));
      const rounded = cos(fract(across).sub(0.5).mul(Math.PI));
      const lampTint = tints.element(0).rgb;
      const hot = exp(r.mul(r).mul(-7)).mul(bass.mul(0.6).add(0.55)).add(flash).toVar();
      const glass = mix(lampTint, vec3(1), mix(0.42, 0, light)).mul(rounded.mul(0.22).mul(tube.mul(0.7).add(0.5)).add(0.86));
      const rgb = mix(glass, mix(vec3(1.3, 1.26, 1.18), mix(lampTint, vec3(1), 0.75), light), clamp(hot, 0, 1)).toVar();

      // What lights the front of the sheets hangs up and to the left, and the sheets stand further
      // off one another with the bass, so their shadows lengthen.
      const lamp = vec2(-0.45, 0.89);
      const cast = bass.mul(0.5).add(0.8).toVar();
      // How far the front one of all has covered the deep letter, and what the topmost sheet is.
      const over = float(0).toVar();
      const top = vec4(0, 0, 1, 0).toVar();
      const within = float(1).toVar();
      const slope = float(1).toVar();
      const edgeOf = (k) => far[k >> 2]['xyzw'[k % 4]];
      // One sheet, laid over those behind it.
      const lay = (k) => {
        const me = about.element(k);
        const tint = tints.element(k).rgb;
        const lane = 'xyzw'[k % 4];
        const edge = edgeOf(k);
        const lie = lies[k >> 2][lane].div(max(edge, 0.05)).toVar();
        const long = sqrt(lie.mul(lie).add(1)).toVar();
        // The way out of the hole, square to its edge.
        const normal = out.sub(round.mul(lie)).div(long).toVar();
        const d = r.sub(edge).div(long).sub(dot(lean, normal).mul(me.x)).toVar();
        const size = me.z;

        // Its shadow on whatever is behind it.
        const lift = size.min(3).mul(0.012).mul(cast);
        const soft = softs[k >> 2][lane];
        const slant = slants[k >> 2][lane].div(max(soft, 0.05)).clamp(-2, 2).toVar();
        const stretch = sqrt(slant.mul(slant).add(1)).toVar();
        const thrown = r.sub(soft).add(dot(lamp, out.sub(round.mul(slant))).mul(lift)).div(stretch);
        const shade = smoothstep(lift.mul(-2.6), lift.mul(0.4), thrown).mul(0.62).mul(me.x.mul(3).clamp(0.35, 1));
        rgb.mulAssign(mix(vec3(1), mix(tint.mul(0.42), tint.mul(0.5).add(0.32), light), shade));

        // Lit from behind: brightest where the light comes past the edge, and it dies away inside.
        const inside = max(r.sub(soft).div(stretch), 0).toVar();
        const spill = exp(inside.div(size.mul(0.055)).negate()).mul(me.y).toVar();
        const near = exp(inside.div(size.mul(mix(0.13, 0.19, light))).negate());
        const deep = tint.mul(inside.div(size).mul(1.1).oneMinus().max(0.62)).add(mix(tint, vec3(1), 0.35).mul(spill).mul(0.6));
        const paper = mix(vec3(0.97, 0.965, 0.955), tint, near.mul(me.y.mul(0.35).add(0.62)));
        // The light falls off towards the corners.
        const body = mix(deep.mul(smoothstep(0.25, 1.3, r).mul(-0.34).add(1)), paper, light);
        // The cut face, as thick as the sheet is near, which takes the light whole.
        const thick = px.mul(size.sqrt().mul(1.5).mul(u.lineWidth.div(1.5).clamp(0.4, 3))).toVar();
        const faces = dot(normal, lamp).mul(-0.25).add(0.75);
        const face = mix(mix(tint, vec3(1), 0.45), vec3(1.18), me.y.mul(faces)).mul(mix(faces, float(1), light));
        const has = cover(d.negate().sub(thick), px).toVar();
        rgb.assign(mix(rgb, mix(face, body, cover(d.negate().add(px.mul(0.5)), px)), has));

        over.assign(max(over, has.mul(smoothstep(DEEP - 0.3, DEEP + 0.3, me.x))));
        If(d.greaterThan(0), () => {
          top.assign(vec4(d, me.x, size, me.w));
          slope.assign(long);
          within.assign(0);
        });
      };
      // Each sheet lies outside the one behind it, so a point has only the few to do with it
      // whose edge or shadow is near: not those it is well inside, nor those the next one hides.
      for (let k = 0; k < MOST; k++) {
        const nearby = r.greaterThan(min(edgeOf(k), softs[k >> 2]['xyzw'[k % 4]]).sub(NEARBY));
        const bare = k + 1 < MOST ? r.lessThan(edgeOf(k + 1).add(NEARBY)) : nearby;
        If(nearby.and(bare), () => lay(k));
      }

      // Engraved along the topmost sheet's edge: a line that follows the cut, and its degrees.
      const onSheet = within.oneMinus();
      const size = top.z;
      const degree = fract(turn.div(ANGLES).mul(180)).sub(0.5).abs().mul((Math.PI * 2) / 180).mul(r);
      const fifth = select(fract(floor(turn.div(ANGLES).mul(180)).div(5)).lessThan(0.1), float(1.8), float(1));
      const inset = size.mul(0.014);
      const steep = smoothstep(1.3, 1.9, slope).oneMinus();
      const line = cover(abs(top.x.sub(inset)).sub(px.mul(0.45)), px).mul(0.8);
      const ticks = cover(max(degree.sub(px.mul(0.45)), abs(top.x.sub(inset).sub(size.mul(0.0035).mul(fifth))).sub(size.mul(0.0035).mul(fifth))), px).mul(steep);
      // And the printing, which rides on each sheet and so parts from its neighbours'.
      const spun = sin(top.w.mul(2.4)).mul(0.5);
      const flat = q.sub(lean.mul(top.y)).div(size.mul(TILED));
      const on = vec2(flat.x.mul(cos(spun)).sub(flat.y.mul(sin(spun))), flat.x.mul(sin(spun)).add(flat.y.mul(cos(spun)))).add(top.w.mul(0.37));
      const fine = px.div(size.mul(TILED)).mul(TILE).div(c.pixelRatio);
      const read = texture(printed.texture, on).level(fine.log2().max(0)).r.mul(smoothstep(1.4, 2.6, fine).oneMinus()).mul(select(top.x.greaterThan(size.mul(0.03)), float(1), float(0)));
      const marked = max(max(line, ticks).mul(smoothstep(1.2, 1.6, size)), read).mul(onSheet).mul(0.55);
      rgb.assign(mix(rgb, mix(mix(rgb.mul(1.5).add(0.12), vec3(1), 0.25), rgb.mul(0.45), light), marked));

      // The letters, the deep one first: a shadow, a dark face, and an edge that catches the lamp.
      const tall = block.z;
      const toLamp = centre.sub(p).normalize().toVar();
      const seen = over.oneMinus().toVar();
      const set = (shape, depth, whole, marks = null) => {
        const at = p.sub(block.xy).sub(lean.mul(depth)).div(tall).toVar();
        const d = shape(at).mul(tall).toVar();
        const thrown = shape(at.add(lamp.mul(cast).mul(0.045)).sub(toLamp.mul(0.03).negate())).mul(tall);
        rgb.mulAssign(smoothstep(-0.03, 0.045, thrown).oneMinus().mul(0.6).mul(whole).oneMinus());
        const facing = shape(at.add(toLamp.mul(0.004))).mul(tall).sub(d).div(tall.mul(0.004)).clamp(0, 1);
        const wall = smoothstep(-0.012, -0.002, d).mul(facing).mul(bass.mul(0.6).add(0.5));
        const hair = cover(abs(d.add(0.017)).sub(px.mul(0.4)), px).mul(0.35);
        const plain = mix(background.mul(0.6), ink, light);
        const face = marks ? mix(plain, mix(mix(ink, stops[0], marks.g), background, light), max(marks.r, marks.g)) : plain;
        rgb.assign(mix(rgb, mix(mix(face, mix(face, vec3(1), 0.4), hair), mix(lampTint, vec3(1.2), 0.5), wall), cover(d, px).mul(whole)));
      };
      const onFront = p.sub(block.xy).sub(lean.mul(FRONT)).div(tall).toVar();
      // How far each letter's own box and its shadow reach, in the letters' own heights.
      const nearTo = (from, to) => onFront.x.greaterThan(from - 0.15).and(onFront.x.lessThan(to + 0.15)).and(abs(onFront.y.sub(0.5)).lessThan(0.65));
      If(nearTo(1.09, 1.77), () => set(T, DEEP, seen));
      If(nearTo(0, 0.99), () => {
        const small = texture(labels.texture, onFront.div(vec2(LONG, 1))).level(0).toVar();
        set(H, FRONT, float(1), small);
        set(I, FRONT, float(1), small);
      });
      return rgb;
    })(), { order: 0 }));

    // ---- once a frame ----
    const black = new Color(0, 0, 0);
    const [one, two] = [new Color(), new Color()];
    // The colour of a sheet `at` places from the lamp in the stack `kin`.
    function tintOf(at, kin, into) {
      const order = ORDERS[kin % ORDERS.length].map((i) => stops[i].value);
      const along = Math.min(at / LAST, 0.9999) * (order.length - 1);
      one.copy(order[Math.floor(along)]).lerp(order[Math.floor(along) + 1], along % 1);
      two.copy(background.value).lerp(black, light.value > 0.5 ? 0 : 0.2);
      one.lerp(two, Math.max(0, Math.min(1, (at - LAST) / (DARK - LAST))) * 0.7);
      // Where the palette's colours are all one, the sheets are told apart by how light they are.
      one.multiplyScalar(1 - 0.62 * alike * Math.min(1, at / LAST));
      into.set(one.r, one.g, one.b, 1);
    }
    let alike = 0;
    const softened = new Float32Array(ANGLES);
    const heard = [];
    let gone = null;
    let awake = 0;
    let shown = 1;
    let rested = 9;
    let count = 0;
    let newest = null;
    return [{
      object: group,
      setRows: (many) => { shown = Math.min(2, Math.max(0.6, 100 / Math.max(many, 1))); },
      frame: ({ dt }, ridge) => {
        page.frame();
        ears.update(ridge, dt);
        const aspect = c.resolution.value.x / Math.max(1, c.resolution.value.y);
        const e = aspect / 2;
        const upright = aspect < 1.1;
        centre.value.set(upright ? 0.04 : Math.min(e * 0.4, 0.5), upright ? 0.16 : 0.07);
        const tall = Math.min(0.54, (aspect - 0.09) / LONG);
        labels.fit(tall * LONG * c.resolution.value.y, tall * c.resolution.value.y);
        block.value.set(-e + 0.045, upright ? -0.42 : -0.43, tall, 0);

        const low = Math.max(ears.now[0], ears.now[1]);
        awake = follow(awake, Math.max(...ears.now), dt, 0.5);
        time.value = signals.clock.value;
        bass.value = low;
        rested += dt;
        const drop = signals.drop.value > 0.95 && rested > 3;
        if (drop) rested = 0;
        flash.value = Math.exp(-rested * 5);

        const run = (ridge?.cuts ?? 0) + (ridge?.phase ?? 0);
        const by = gone === null ? 0 : Math.min(Math.max(run - gone, 0) / ROWS, 0.5) * (IDLES + (1 - IDLES) * Math.min(1, awake * 1.6));
        gone = run;
        const away = Math.hypot(e + Math.abs(centre.value.x), 0.5 + Math.abs(centre.value.y)) + 0.1;
        stack.update({ levels: ears.now, by, dt, reach: Math.min(Math.max(u.peak.value / 0.6, 0.3), 1.5), grows: shown, away, drop });

        // The light runs outwards: each edge is lit as the bass was a moment before.
        heard.unshift([time.value, low]);
        while (heard.length > 2 && time.value - heard.at(-1)[0] > 1) heard.pop();
        const lit = (ago) => (heard.find(([when]) => time.value - when >= ago) ?? heard.at(-1))[1];

        const [a, b, d] = stops.map((stop) => stop.value);
        const apart = Math.max(...['r', 'g', 'b'].map((k) => Math.max(a[k], b[k], d[k]) - Math.min(a[k], b[k], d[k])));
        alike = Math.max(0, 1 - apart * 4);
        const sheets = stack.sheets;
        if (sheets[0] !== newest) { newest = sheets[0]; count += 1; }
        for (let k = 0; k < MOST; k++) {
          const each = k ? sheets[k - 1] : null;
          const [row, lane] = [k >> 2, k % 4];
          const edge = stack.edges[k];
          const there = k === 0 || each;
          soften(edge, softened);
          for (let i = 0; i < ANGLES; i++) {
            const to = (row * ANGLES + i) * 4 + lane;
            data[to] = there ? edge[i] : 99;
            data[to + packs * ANGLES * 4] = there ? (edge[(i + 1) % ANGLES] - edge[(i + ANGLES - 1) % ANGLES]) / ((4 * Math.PI) / ANGLES) : 0;
            data[to + packs * 2 * ANGLES * 4] = there ? softened[i] : 99;
            data[to + packs * 3 * ANGLES * 4] = there ? (softened[(i + 1) % ANGLES] - softened[(i + ANGLES - 1) % ANGLES]) / ((4 * Math.PI) / ANGLES) : 0;
          }
          if (!there) continue;
          const at = each?.at ?? 0;
          about.array[k].set(at, 0.25 + 0.75 * lit(at * RUNS), each?.scale ?? 1, (count - k + 4096) % 64);
          tintOf(at, each?.kin ?? stack.kin, tints.array[k]);
        }
        holes.needsUpdate = true;
        lean.value.copy(page.slide.value).multiplyScalar(-LEANS);
        lean.value.x += Math.sin(time.value * 0.31) * SWAYS;
        lean.value.y += Math.cos(time.value * 0.23) * SWAYS;
      },
      dispose: () => {
        page.dispose();
        ears.dispose();
        labels.dispose();
        printed.dispose();
        holes.dispose();
      },
    }];
  },
};
