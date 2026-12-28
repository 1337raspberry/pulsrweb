// A jumper being knitted by the music. The spectrum as it is heard stands on the needle in
// columns of fat stitches, bass on the left, each as tall as it is loud at once. What it was
// hangs below, a row for every moment, and moves down as the cloth grows: rows of sound drawn
// up into points, and between them motifs whose stitches take the yarn of how loud their own
// band was. The bass sways the folds of the cloth, rolls the ball of yarn and knocks the needles' tips
// together. A drop pulls the whole thing out row by row and casts it on again in other yarns.
import { Color, DataTexture, FloatType, Group, NearestFilter, RGBAFormat, RedFormat, Vector2, Vector4 } from 'three/webgpu';
import {
  Fn, If, abs, atan, clamp, cos, dot, exp, float, floor, fract, int, ivec2, length, max, min, mix, mod, select, sign, sin, smoothstep, sqrt, texture, textureLoad, uniform, uniformArray, vec2, vec3, vec4,
} from 'three/tsl';
import {
  ATLAS, BANDS, CASTS, KEPT, MOTIF, PICTURE, PLAIN, SEEDS, SOUND, UNRAVELS, YARNS, createRows, dropAt, patternAt, swing,
} from '../print/jumper-rows.js';
import { mx_noise_float } from '../lib/noise.js';
import { FIRST, FOURTH, SECOND, THIRD, cover, penOn, plateAt } from '../print/poster.js';
import { FLAT, createEars, createPage, sheetOf } from '../print/print.js';

// A stitch, wide and tall, in heights, and how many of them there are to a bar.
const [WIDE, TALL] = [0.0418, 0.0336];
const EACH = 3;
// Each stitch out from the middle of its bar is worked as if it were this much quieter, which
// draws every sound up into a point.
const POINTS = 0.17;
// Where the needle lies, how thick it is, and how far above it the loudest stitches stand.
const NEEDLE = 0.1;
const THICK = 0.0185;
const REACH = 0.302;
// How far the motifs are moved along, in stitches, so that whole ones show between the ball and the
// label.
const MOVED = 502;
// Rows of sound to one of cloth.
const ROWS = 3;
// How many rows hang in the picture.
const HANG = Math.ceil((0.5 + NEEDLE) / TALL) + 2;
// The care label, in heights.
const LABEL = { w: 0.45, h: 0.218 };
// The ball of yarn.
const BALL = 0.138;
// A kick is the bass rising by this much over what it was a moment ago, and two are at least this
// many seconds apart.
const [KICKS, APART] = [0.3, 0.2];
const RESTS = 5;
// How far from the picture's right edge the cloth ends, in heights.
const EDGE = 0.15;

export default {
  name: 'jumper',
  says: { 'NO STEP': 'NO WASH' },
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
    const cloth = createRows();

    // ---- what the shader is told ----
    // The levels: the live ones, those of the row being made, then the rows, newest first.
    const data = new Float32Array(BANDS * (KEPT + 2) * 4);
    const levels = new DataTexture(data, BANDS, KEPT + 2, RGBAFormat, FloatType);
    levels.minFilter = NearestFilter;
    levels.magFilter = NearestFilter;
    const motifs = new DataTexture(Float32Array.from(ATLAS.join(''), (mark) => (mark === '#' ? 1 : 0)), MOTIF, ATLAS.length, RedFormat, FloatType);
    motifs.minFilter = NearestFilter;
    motifs.magFilter = NearestFilter;
    motifs.needsUpdate = true;
    // For the row being made and each after it: what it is, and which row of the motifs it shows.
    const kinds = uniformArray(Array.from({ length: KEPT + 1 }, () => new Vector4()), 'vec4');
    const yarns = uniformArray(Array.from({ length: 4 }, () => new Vector4()), 'vec4');
    const phase = uniform(0);
    const time = uniform(0);
    const sway = uniform(0);
    const knock = uniform(0);
    const clicks = uniform(0);
    const pulled = uniform(new Vector4(0, KEPT, 0, 0));
    const front = uniform(new Vector2());
    const ball = uniform(new Vector4(0, 0, BALL, 0));
    const sized = uniform(1);

    const label = sheetOf((ctx, w, h) => {
      const pen = penOn(ctx, w, h, 1);
      const e = pen.aspect / 2;
      pen.ink(FOURTH).text('PURE LYREXCA', -e + 0.12, 0.2, 0.096, { face: 'wide', weight: 0.2 });
      pen.text('WASH AT 40 HZ. DO NOT JOSTLE, BIOSTATIC SOFTENER ONLY', -e + 0.12, 0.08, 0.05);
      pen.text('KEEP FIRE AWAY FROM CHILDREN (GOOD ADVICE AT ALL TIMES)', -e + 0.12, 0, 0.05);
      pen.decal('loudtri', -e + 0.12, -0.11, 0.24, [FOURTH, FIRST, SECOND]);
      pen.decal('nostep', -e + 0.48, -0.14, 0.18, [FOURTH, FIRST, THIRD]);
      pen.ink(FOURTH).text('SIZE: 1440', e - 0.78, -0.3, 0.125, { face: 'tight', weight: 0.17 });
    });

    const night = light.oneMinus();
    const yarn = (n) => yarns.element(int(n)).rgb;

    group.add(page.sheet((p) => Fn(() => {
      const reaches = u.peak.div(0.6).clamp(0.4, 1.3);
      const e = page.aspect.mul(0.5);
      const above = p.y.greaterThan(NEEDLE).toVar();

      // ---- the cloth's folds: none at the needle, deepest at the foot ----
      const hang = float(NEEDLE).sub(p.y).div(0.5 + NEEDLE).clamp(0, 1).toVar();
      const deep = hang.mul(hang.mul(0.4).add(0.6)).toVar();
      const fold = p.x.mul(6.6).add(sin(p.x.mul(2.3).add(1)).mul(1.1)).add(sway.mul(2.6).mul(deep)).add(p.y.mul(0.9)).toVar();
      const ridge = sin(fold).add(sin(fold.mul(2.1).add(1.3)).mul(0.35)).mul(deep).toVar();
      const slope = cos(fold).add(cos(fold.mul(2.1).add(1.3)).mul(0.7)).mul(deep).toVar();
      const q = vec2(p.x.add(slope.mul(0.021)).add(sway.mul(0.045).mul(deep)), p.y.add(ridge.mul(0.007))).toVar();

      // ---- which stitch this is ----
      const across = q.x.div(WIDE).add(500).toVar();
      const column = floor(across).sub(500).toVar();
      const side = fract(across).sub(0.5).toVar();
      // The bars fill the cloth, from the picture's left edge to where the cloth ends.
      const start = floor(e.negate().div(WIDE)).toVar();
      const last = floor(e.sub(EDGE).div(WIDE)).toVar();
      const many = floor(last.sub(start).add(1).div(EACH)).toVar();
      const placed = column.sub(start).toVar();
      const bandOf = (n) => int(floor(n.div(EACH)).clamp(0, many.sub(1)).div(many).mul(BANDS)).clamp(0, BANDS - 1);
      // A motif is one yarn from side to side: that of the band in its middle.
      const repeat = floor(column.add(MOVED).div(MOTIF)).mul(MOTIF).add(MOTIF / 2 - MOVED).sub(start);
      // A stitch is a V whose arms bow a little, so its row is read further down towards its foot.
      const lean = abs(side).mul(1.12).sub(side.mul(side).mul(0.42)).toVar();
      const down = select(above, q.y.sub(NEEDLE).div(TALL).negate(), float(NEEDLE).sub(q.y).div(TALL).sub(phase)).add(lean).add(50).toVar();
      const row = floor(down).sub(50).toVar();
      const into = fract(down).toVar();
      const line = int(row.add(1).clamp(0, KEPT)).toVar();
      const kind = kinds.element(line).toVar();
      const picturing = kind.x.greaterThan(0.5).and(above.not()).toVar();
      const band = bandOf(select(picturing, repeat, placed)).toVar();
      const out = abs(mod(placed.add(EACH * 100), EACH).sub((EACH - 1) / 2)).mul(POINTS).toVar();
      const live = textureLoad(levels, ivec2(band, 0)).x.mul(reaches).toVar();
      const up = row.add(1).negate().toVar();
      const high = floor(live.mul(out.oneMinus()).mul(REACH / TALL).add(0.5)).toVar();
      const then = textureLoad(levels, ivec2(band, line.add(1))).x.mul(1.08).toVar();

      // How loud the stitch was, and from that its yarn.
      const drawn = textureLoad(motifs, ivec2(int(mod(column.add(MOVED), MOTIF)), int(kind.y))).x;
      const seeded = select(mod(column.add(kind.y).add(500), 2).lessThan(0.5), float(1), float(0));
      // No more than two yarns to a row of sound besides the ground, or the pattern is lost.
      const heard = then.sub(out).toVar();
      const sounded = select(heard.lessThan(0.26), float(0), select(heard.lessThan(0.62), float(0.3), float(1)));
      const isPicture = kind.x.equal(PICTURE);
      const isSeeds = kind.x.equal(SEEDS);
      const worked = select(isPicture, drawn.mul(then.max(0.2)), select(isSeeds, seeded.mul(0.6), select(kind.x.equal(PLAIN), float(0), sounded))).toVar();
      const loud = select(above, up.add(0.5).mul(TALL / REACH).add(out.mul(0.5)), worked).toVar();
      const which = select(loud.lessThan(select(above, float(0.17), float(0.2))), float(0), select(loud.lessThan(0.45), float(1), select(loud.lessThan(0.76), float(2), float(3)))).toVar();
      const wool = yarn(which).toVar();

      // ---- the yarn: round, of three strands wound together, and hairy ----
      const right = sign(side).toVar();
      const grain = mx_noise_float(q.mul(vec2(150, 90))).toVar();
      const fuzz = mx_noise_float(q.mul(420)).toVar();
      const fat = loud.clamp(0, 1).mul(0.025).add(sin(into.mul(2.7).add(0.25)).mul(0.055)).add(0.205).toVar();
      const a = abs(side).sub(0.245).add(into.sub(0.5).mul(-0.05)).add(fuzz.mul(0.014)).div(fat).toVar();
      const round = sqrt(a.mul(a).oneMinus().max(0)).toVar();
      const strands = into.mul(1.55).add(a.mul(0.42).mul(right)).add(grain.mul(0.08)).toVar();
      const ply = abs(fract(strands).sub(0.5)).mul(2).toVar();
      const groove = smoothstep(0.62, 1, ply).toVar();
      // The light rakes across from the left and above: it falls on each arm by which way it leans.
      const normal = vec3(a.mul(0.86), a.mul(right).mul(-0.42).add(into.sub(0.35).mul(-0.5)), round.add(0.12)).toVar();
      const lamp = vec3(-0.62, 0.5, 0.6);
      const falls = dot(vec3(normal.x.mul(right), normal.y, normal.z), lamp).toVar();
      // Each stitch comes up through the one below, so its foot lies in that one's shade.
      const tucked = smoothstep(0.62, 1, into).oneMinus().mul(smoothstep(0, 0.1, into).mul(0.3).add(0.7)).toVar();
      const hairs = smoothstep(0.3, 0.62, mx_noise_float(vec2(q.x.mul(330).add(q.y.mul(120)), q.y.mul(60).sub(q.x.mul(25))))).toVar();
      const lit = falls.max(0).mul(0.78).add(0.34).mul(tucked.mul(0.62).add(0.38)).mul(groove.mul(-0.27).add(1)).mul(grain.mul(0.16).add(1)).toVar();
      const thread = wool.mul(lit).add(mix(wool.mul(1.5), vec3(1), 0.1).mul(hairs.mul(0.1).add(falls.max(0).pow(6).mul(0.16))).mul(tucked)).toVar();
      const gap = wool.mul(0.2).toVar();
      const has = smoothstep(0.86, 1.02, abs(a)).oneMinus().toVar();
      const knitted = mix(gap, thread, has).toVar();

      // The folds' own light, and the shade in them.
      const folds = slope.mul(-0.44).add(ridge.mul(0.2)).add(0.98).clamp(0.3, 1.5);
      knitted.mulAssign(select(above, float(1), folds));

      // ---- the wall behind, with the live stitches' shadow on it ----
      const wall = mix(mix(background.mul(0.32), stops[1], 0.1), mix(stops[1], vec3(1), 0.52), light).mul(smoothstep(-0.1, 0.5, p.y).oneMinus().mul(0.12).add(0.92)).toVar();
      const shadowOf = (dx, dy) => {
        const x = p.x.sub(dx).div(WIDE).sub(start).div(EACH).sub(0.5).toVar();
        const read = (n) => textureLoad(levels, ivec2(bandOf(n.mul(EACH)), 0)).x;
        const tall = mix(read(floor(x)), read(floor(x).add(1)), smoothstep(0.2, 0.8, fract(x))).mul(reaches).mul(REACH);
        return smoothstep(-0.03, 0.03, p.y.add(dy).sub(NEEDLE).sub(tall)).oneMinus().mul(smoothstep(-0.02, 0.02, p.x.sub(dx).sub(last.add(1).mul(WIDE))).oneMinus());
      };
      wall.mulAssign(shadowOf(0.035, 0.035).mul(0.42).oneMinus());

      // Below the needle, where the cloth has been pulled out, or is not cast on yet.
      const along = q.x.div(page.aspect).add(0.5).clamp(0, 1).toVar();
      const turned = select(mod(floor(pulled.x), 2).lessThan(0.5), along, along.oneMinus());
      const out1 = row.lessThan(floor(pulled.x)).or(row.equal(floor(pulled.x)).and(turned.lessThan(fract(pulled.x)))).and(pulled.x.greaterThan(0));
      const missing = out1.or(row.greaterThanEqual(pulled.y));
      const hung = select(missing, wall, knitted);
      // The cloth's own side.
      const within = cover(q.x.sub(last.add(1).mul(WIDE)).add(px.mul(0.5)), px).toVar();

      // Above the needle a stitch stands or it does not; the top one's edge is its own.
      const rim = select(up.equal(high.sub(1)), smoothstep(0, px.mul(1.6).div(TALL), into), float(1));
      const stood = select(up.lessThan(high), mix(wall, knitted, rim), wall);
      const rgb = mix(wall, select(above, stood, hung), within).toVar();

      // ---- the needles ----
      // One holds every stitch; the other comes in from the right, and its tip knocks against the
      // first one's on the kick.
      const rod = (at, turn, tip) => {
        const s = p.sub(at).toVar();
        const [k, n] = [cos(turn), sin(turn)];
        const x = s.x.mul(k).add(s.y.mul(n)).toVar();
        const y = s.y.mul(k).sub(s.x.mul(n)).toVar();
        // Drawn in to a point over its last stretch.
        const t = tip.sub(x).div(0.15).clamp(0, 1).toVar();
        const wide = float(THICK).mul(t.mul(t.oneMinus().add(1)).pow(0.8)).toVar();
        return { x, y, wide, d: max(abs(y).sub(wide), x.sub(tip)).toVar() };
      };
      const metal = ({ x, y, wide }) => {
        const v = y.div(max(wide, 1e-4)).clamp(-1, 1).toVar();
        const base = mix(stops[2], vec3(1), 0.12);
        const body = base.mul(sqrt(v.mul(v).oneMinus()).mul(0.72).add(v.mul(0.24)).add(0.2));
        const shine = smoothstep(0.26, 0.4, v).mul(smoothstep(0.58, 0.72, v).oneMinus()).mul(0.85);
        return mix(body, vec3(1.05), shine.mul(mx_noise_float(vec2(x.mul(5), 3)).mul(0.25).add(0.8)));
      };
      const one = rod(vec2(0, NEEDLE), knock.mul(-0.006).sub(0.012), e.sub(0.025));
      const shade = (needle, dx, dy, much) => {
        const s = max(abs(needle.y.add(dy)).sub(needle.wide), needle.x.add(dx).sub(e));
        rgb.mulAssign(smoothstep(-0.012, 0.022, s).oneMinus().mul(much).oneMinus());
      };
      shade(one, 0, 0.026, 0.5);
      rgb.assign(mix(rgb, metal(one), cover(one.d, px)));
      // Every stitch's loop goes over it.
      const over = abs(fract(p.x.div(WIDE).add(500)).sub(0.5)).toVar();
      const o = over.sub(0.02).div(0.27).toVar();
      const bend = one.y.div(THICK * 1.28).toVar();
      const looped = cover(max(over.sub(0.29).mul(WIDE), abs(one.y).sub(THICK * 1.3).add(over.mul(over).mul(0.05))), px).mul(select(p.x.lessThan(last.add(1).mul(WIDE)), float(1), float(0)));
      const wound = abs(fract(one.y.mul(38).add(p.x.div(WIDE).mul(1.5))).sub(0.5)).mul(2);
      const first = yarn(0).toVar();
      const loop = first.mul(sqrt(o.mul(o).oneMinus().max(0)).mul(0.5).add(bend.mul(0.24)).add(0.34)).mul(smoothstep(0.6, 1, wound).mul(-0.25).add(1)).mul(grain.mul(0.14).add(1));
      rgb.assign(mix(rgb, loop, looped));

      const two = rod(vec2(e.add(0.12), 0.4), knock.mul(0.075).add(Math.PI + 0.56), float(0.56));
      rgb.mulAssign(smoothstep(-0.012, 0.03, max(abs(two.y.sub(0.03)).sub(two.wide), two.x.sub(0.55))).oneMinus().mul(0.42).oneMinus());
      rgb.assign(mix(rgb, metal(two), cover(two.d, px)));

      // Three short strokes where they have just met.
      const tip = p.sub(vec2(e.sub(0.355), 0.1)).toVar();
      const apart = length(tip).toVar();
      const ray = atan(tip.y, tip.x).sub(2.2).div(0.42).toVar();
      const stroke = max(abs(ray.sub(ray.round())).mul(0.42).mul(apart).sub(0.003), abs(apart.sub(clicks.oneMinus().mul(0.03).add(0.043))).sub(0.013));
      rgb.assign(mix(rgb, mix(vec3(1), ink, light), cover(stroke, px).mul(select(abs(ray).lessThan(1.5).and(clicks.greaterThan(0.3)), float(1), float(0)))));

      // ---- the yarn that is being pulled out, on its way back to the ball ----
      const strand = (d, wide, turn, colour) => {
        const v = d.div(wide).clamp(-1, 1);
        const twist = abs(fract(turn).sub(0.5)).mul(2);
        rgb.mulAssign(smoothstep(wide.mul(0.6), wide.mul(2.6), abs(d.add(wide.mul(0.9)))).oneMinus().mul(0.35).oneMinus());
        const body = colour.mul(sqrt(v.mul(v).oneMinus()).mul(0.65).add(0.4)).mul(smoothstep(0.55, 1, twist).mul(-0.28).add(1));
        rgb.assign(mix(rgb, body, cover(abs(d).sub(wide), px)));
      };
      const thin = float(0.0062);
      If(pulled.z.greaterThan(0.5), () => {
        const [from, to] = [front, ball.xy];
        const way = to.sub(from).toVar();
        const long = length(way).max(1e-3).toVar();
        const s = p.sub(from).toVar();
        const t = dot(s, way).div(long).toVar();
        const aside = s.x.mul(way.y).sub(s.y.mul(way.x)).div(long);
        // It keeps the crinkle of the stitches it was.
        const kinks = sin(t.mul(150).add(time.mul(30))).mul(0.0065);
        If(t.greaterThan(0).and(t.lessThan(long)), () => strand(aside.add(kinks), thin, t.mul(70), yarn(1)));
      });

      // ---- the loose thread, from the end of the row down to the ball, and the ball ----
      const size = ball.z;
      const t = float(NEEDLE).sub(p.y).div(float(NEEDLE).sub(ball.y)).toVar();
      const slack = sin(t.mul(Math.PI)).mul(sin(t.mul(5).add(time.mul(0.7))).mul(0.035).add(sway.mul(0.05)).add(0.07));
      const hangs = mix(e.negate().add(0.018), ball.x.sub(size.mul(0.5)), t.mul(t)).add(slack);
      If(t.greaterThan(-0.03).and(t.lessThan(1)), () => strand(p.x.sub(hangs).mul(0.93), thin, p.y.mul(70), yarn(1)));

      const b = p.sub(ball.xy).div(size).toVar();
      const far = length(b).toVar();
      rgb.mulAssign(smoothstep(0.86, 1.32, length(b.add(vec2(-0.1, 0.13)))).oneMinus().mul(0.5).oneMinus());
      If(far.lessThan(1.04), () => {
        // Wound in laps, each its own way: whichever is outermost at a point is seen.
        const turnBy = ball.w;
        const z = sqrt(far.mul(far).oneMinus().max(0)).toVar();
        const n = vec3(b.x.mul(cos(turnBy)).sub(b.y.mul(sin(turnBy))), b.x.mul(sin(turnBy)).add(b.y.mul(cos(turnBy))), z).toVar();
        const best = float(-9).toVar();
        const wind = float(0).toVar();
        const lap = float(0).toVar();
        [[0.2, 0.95, 0.25], [0.85, -0.35, 0.4], [-0.75, 0.3, 0.6], [0.3, -0.8, 0.52], [-0.25, 0.35, 0.9], [-0.62, -0.72, 0.3]].forEach(([x, y, w], i) => {
          const long = Math.hypot(x, y, w);
          const axis = vec3(x / long, y / long, w / long);
          const lies = dot(n, axis).toVar();
          // A lap is a belt round its axis, and lies over the others where it is nearest its middle.
          const height = abs(lies.sub(0.12)).mul(-1).add(i * 0.075);
          const inside = abs(lies.sub(0.12)).lessThan(0.55);
          If(inside.and(height.greaterThan(best)), () => {
            best.assign(height);
            wind.assign(lies.mul(15));
            lap.assign(i);
          });
        });
        const v = fract(wind).sub(0.5).mul(2).toVar();
        const bulge = sqrt(v.mul(v).mul(0.96).oneMinus()).toVar();
        const spun = atan(n.y, n.x).mul(9).add(v.mul(0.6)).add(lap.mul(1.7));
        const shine = dot(vec3(b, z), vec3(-0.5, 0.62, 0.6)).mul(0.62).add(0.42).max(0.12);
        const body = yarn(1).mul(shine).mul(bulge.mul(0.72).add(0.34)).mul(smoothstep(0.6, 1, abs(fract(spun).sub(0.5)).mul(2)).mul(-0.2).add(1)).mul(mx_noise_float(b.mul(46)).mul(0.13).add(1));
        const rough = far.sub(1).add(mx_noise_float(b.mul(38)).mul(0.012)).mul(size);
        rgb.assign(mix(rgb, body, cover(rough, px.mul(1.5))));
      });

      // ---- the care label, sewn on a little crooked ----
      const wide = vec2(LABEL.w / 2, LABEL.h / 2);
      const l0 = p.sub(vec2(e.sub(sized.mul(LABEL.w / 2).add(0.05)), sized.mul(LABEL.h / 2).sub(0.445))).sub(vec2(sway.mul(-0.018), 0)).div(sized).toVar();
      const lean2 = sway.mul(0.03).add(0.045).toVar();
      const l = vec2(l0.x.mul(cos(lean2)).add(l0.y.mul(sin(lean2))), l0.y.mul(cos(lean2)).sub(l0.x.mul(sin(lean2)))).toVar();
      const corner = vec4(0.004);
      const d = plateAt(l, wide, corner).mul(sized).toVar();
      const fall = plateAt(l.add(vec2(-0.008, 0.013)), wide, corner).mul(sized);
      rgb.mulAssign(smoothstep(-0.012, 0.02, fall).oneMinus().mul(0.55).oneMinus());
      const read = texture(label.texture, l.div(vec2(LABEL.w, LABEL.h)).add(0.5)).level(0).toVar();
      const satin = mix(vec3(0.93, 0.91, 0.86), stops[0], 0.03).mul(sin(l.y.mul(1500)).mul(0.025).add(sin(l.x.mul(13).add(sway.mul(3)).add(l.y.mul(4))).mul(0.045)).add(0.97));
      const dark = mix(background.mul(0.22), ink, light);
      const rest = max(read.a.sub(read.r).sub(read.g).sub(read.b), 0);
      const printed = stops[2].mul(read.r).add(stops[1].mul(read.g)).add(stops[0].mul(read.b)).add(dark.mul(rest)).add(satin.mul(read.a.oneMinus()));
      const sides = abs(l.x).div(LABEL.w).greaterThan(abs(l.y).div(LABEL.h));
      const run = select(sides, l.y, l.x);
      const sewn = abs(d.div(sized).add(0.0105)).toVar();
      const thread2 = cover(sewn.sub(0.0017).mul(sized), px).mul(select(fract(run.div(0.0165)).lessThan(0.62), float(1), float(0)));
      rgb.assign(mix(rgb, mix(printed, yarn(2).mul(sewn.div(0.0017).mul(-0.3).add(1)), thread2), cover(d, px)));

      // Darker towards the corners, the more so at night.
      const corners = exp(dot(p.mul(vec2(0.62, 1)), p.mul(vec2(0.62, 1))).mul(-1)).mul(0.4).add(0.6);
      return clamp(rgb.mul(mix(float(1), corners.mul(1.12), night.mul(0.7).add(0.3))), 0, 4);
    })(), { order: 0 }));

    // ---- once a frame ----
    const swaying = { at: 0, by: 0 };
    const rolling = { at: 0, by: 0 };
    let run = null;
    let bank = 0;
    let lot = 0;
    let due = false;
    let slow = 0;
    let kicked = 9;
    let since = 99;
    let foot = 1;
    let spun = 0;
    const wool = new Color();
    function fill(row, from) {
      for (let i = 0; i < BANDS; i++) data[(row * BANDS + i) * 4] = from[i];
    }
    return [{
      object: group,
      frame: ({ dt }, ridge) => {
        page.frame();
        ears.update(ridge, dt);
        time.value = signals.clock.value;
        const tall = c.resolution.value.y;
        const aspect = c.resolution.value.x / Math.max(1, tall);
        const e = aspect / 2;
        sized.value = Math.min(1, (aspect - 0.06) / (LABEL.w + BALL * 2));
        label.fit(tall * LABEL.w * sized.value, tall * LABEL.h * sized.value);

        // The cloth grows with the rows of sound, and every ROWS of them finish one of it.
        const now = (ridge?.cuts ?? 0) + (ridge?.phase ?? 0);
        // It opens on plain cloth, before anything is heard.
        if (run === null) for (let k = 0; k < HANG; k++) cloth.cut();
        else bank += Math.min(Math.max(now - run, 0) / ROWS, 2);
        run = now;
        cloth.hear(ears.now);
        // Each row starts from what is heard as the last is finished, because a long frame finishes
        // two at once and the second would otherwise be left without any sound in it.
        while (bank >= 1) {
          bank -= 1;
          cloth.cut();
          cloth.hear(ears.now);
        }
        phase.value = bank;

        // A kick knocks the tips together, sways the cloth and rolls the ball.
        const bass = Math.max(ears.now[0], ears.now[1]);
        kicked += dt;
        if (bass - slow > KICKS && kicked > APART) {
          kicked = 0;
          foot = -foot;
          swaying.by += foot * 5.2 * bass;
          rolling.by += foot * 1.5 * bass;
        }
        slow += (bass - slow) * Math.min(1, dt / 0.09);
        swing(swaying, dt, 0.85, 0.7);
        swing(rolling, dt, 0.5, 0.9);
        sway.value = Math.max(-1.4, Math.min(1.4, swaying.at + Math.sin(time.value * 0.6) * 0.12));
        knock.value = Math.exp(-kicked * 13);
        clicks.value = Math.exp(-kicked * 7);

        // A drop, and the yarns that come after it.
        since += dt;
        if (signals.drop.value > 0.95 && since > RESTS) {
          since = 0;
          due = true;
        }
        const drop = dropAt(since, HANG);
        if (due && drop.again) {
          due = false;
          lot = (lot + 1) % YARNS.length;
        }
        const unravels = since < UNRAVELS;
        pulled.value.set(drop.gone, drop.cast, unravels ? 1 : 0, 0);
        const part = drop.gone % 1;
        front.value.set((Math.floor(drop.gone) % 2 ? 0.5 - part : part - 0.5) * aspect, NEEDLE - (drop.gone + 0.3) * TALL);
        // What is pulled out is wound on the ball, and knitted off it again.
        const fuller = unravels ? since / UNRAVELS : Math.max(0, 1 - (since - UNRAVELS) / CASTS);
        const size = BALL * (1 + fuller * 0.35) * Math.min(1, aspect);
        if (unravels) spun += dt * 16;
        const x = rolling.at * 0.32;
        ball.value.set(-e + 0.235 * Math.min(1, aspect) + x, -0.5 + size * 0.86, size, x / size + spun);

        YARNS[lot].forEach((n, i) => {
          wool.copy(n ? stops[n - 1].value : background.value);
          yarns.array[i].set(wool.r, wool.g, wool.b, 1);
        });
        fill(0, ears.now);
        fill(1, patternAt(cloth.made).kind === SOUND ? cloth.making : cloth.phrase);
        cloth.rows.forEach((row, k) => fill(k + 2, row.levels));
        levels.needsUpdate = true;
        for (let k = 0; k <= cloth.rows.length; k++) {
          const n = cloth.made - k;
          if (k > KEPT || n < 0) break;
          const { kind, line } = patternAt(n);
          kinds.array[k].set(kind, line, 0, 0);
        }
      },
      dispose: () => {
        page.dispose();
        ears.dispose();
        label.dispose();
        levels.dispose();
        motifs.dispose();
      },
    }];
  },
};
