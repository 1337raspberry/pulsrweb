// A mouth too close to the picture and running off its edges, in flat sweet-shop colours. Each
// stretch of the spectrum is a tooth above and one below, out at its whole length on the frame
// it is heard, so that the loudest bite shut and turn gold. The past is row upon row of teeth
// hurrying away down the throat. The upper teeth wear a brace and one of them is loose. A tongue
// lies in the middle with a mind of its own, and a drop puts it out.
import { Color, Group } from 'three/webgpu';
import { Fn, If, Loop, abs, clamp, cos, float, floor, fract, int, length, max, min, mix, mod, pow, select, sign, sin, smoothstep, step, texture, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { GREED, HIGH, LOWER, REST, ROUND, SQUARE, TEETH, UPPER, YAWN, middleOf, rimAt, tongueAt } from '../print/molars-jaw.js';
import { CARD, CHART, NUMBER, paintCard, paintNumbers } from '../print/molars-paint.js';
import { FLAT, createEars, createPage, sheetOf } from '../print/print.js';

// How the mouth is cropped: how much larger than the picture it is, where its middle is, in
// heights, and how far it is tilted, in radians.
const CLOSER = 1.19;
const MIDDLE = [0.07, -0.05];
const TILT = -0.075;
// Half its width before the crop, as a share of the picture's, and the least it is, in heights.
const WIDE = 0.485;
const LEAST = 0.36;
// Rows of teeth behind the live one; the cuts from one to the next at a `rows` setting of
// ROWS; each one's size beside the one before at a `spacing` of SPACING; and where the throat
// they go down is, from the mouth's middle.
const RINGS = 10;
const CUTS = 9;
const ROWS = 120;
const SHRINKS = 0.74;
const SPACING = 0.38;
const THROAT = [0.1, 0.035];
// The `peak` setting at which the loudest teeth just meet.
const PEAK = 0.6;
// How loud a tooth has to be to be gold, against its band's loudest lately.
const GOLDEN = 0.965;
// The outline at a `lineWidth` of 1, the gum shown round the live row before the lips begin,
// and how far down a tooth the brace is, all in the mouth's own measure.
const LINE = 0.0062;
const GUM = 0.06;
const BRACE = 0.05;
// Which upper tooth is loose, counted from the bass.
const LOOSE = 4;
// How far a tooth at the very side leans outwards, as a share of how far down it is.
const LEANS = 0.09;
// How deep the two cusps of a back tooth are, in the mouth's measure, and the most of half the
// tooth's width that may be, so that on a narrow tooth they do not become spikes; and how steep
// the sides of a pointed one's tip are.
const CUSPS = 0.0065;
const SPIKY = 0.12;
const POINT = 0.55;
// The tongue lies behind this many rows of teeth.
const BEHIND = 2;
// The tongue a drop puts out: half its width, and how far down it hangs, in heights.
const TONGUE = 0.23;
const HANGS = 0.47;
// How large the card is, beside how it is drawn.
const CARDED = 0.86;
// Two inks nearer than this (in linear light, all three channels) cannot be told apart, and one
// dimmer than DIMMEST (0 to 1) cannot be shaded.
const NEAR = 0.12;
const DIMMEST = 0.015;

export default {
  name: 'molars',
  ridge: false,
  page: true,
  layout: FLAT,
  place: ({ along, height }) => vec3(along, height, 0),
  extras(c) {
    const group = new Group();
    const page = createPage(c);
    const ears = createEars(TEETH, { keeps: 192 });
    const dot = page.px.div(c.pixelRatio);
    const one = (value = 0) => uniform(value);
    const [wide, open, wobble, sway, heave, out, wag, each, shrinks] = [one(1), one(1), one(), one(), one(), one(), one(), one(CUTS), one(SHRINKS)];
    // The mouth's own inks, set each frame from the palette's: see `mixInks`.
    const [gumInk, lipInk, enamelInk, goldInk, dark] = Array.from({ length: 5 }, () => uniform(new Color()));
    const white = vec3(1);
    const line = c.ridge.u.lineWidth.mul(LINE);
    const metal = mix(dark, white, 0.5);

    const isOne = (n, of) => of.reduce((sum, each) => sum.add(step(abs(n.sub(each)), 0.5)), float(0));
    const rim = (x) => pow(max(float(1).sub(pow(abs(x), SQUARE)), 1e-4), ROUND).mul(HIGH).mul(open);
    const lies = (n) => n.add(0.5).mul(2 / TEETH).sub(1);
    const lengthOf = (level, gap, upper) => {
      const least = min(REST, gap.mul(0.5));
      return mix(least, gap.mul(mix(LOWER, UPPER, upper)), pow(level.mul(c.ridge.u.peak.div(PEAK)).min(1), GREED));
    };

    // The outline of tooth `n` at `across` from its root's middle and `down` from the gum. `d` is
    // how far outside the tooth a point is, below 0 inside it.
    const shapeOf = ({ across, down, reach, n, upper }) => {
      const half = wide.div(TEETH).mul(mix(0.9, 0.955, step(0.5, fract(n.mul(0.618)))));
      const u = across.sub(down.mul(lies(n)).mul(LEANS)).toVar();
      const back = step(0.42, abs(lies(n)));
      const point = isOne(n, [4, 8]).mul(upper);
      // Those at the back end in two cusps, and two of the upper ones in a point.
      const cusps = min(half.mul(SPIKY), CUSPS).mul(back);
      const turns = u.div(half).mul(Math.PI * 2);
      const tip = reach.sub(down).sub(cos(turns).add(1).mul(cusps)).sub(abs(u).mul(POINT).mul(point));
      const bend = half.mul(mix(0.5, 0.34, back));
      const waist = half.sub(smoothstep(0.0, 0.16, reach.sub(down)).mul(half).mul(0.1));
      const out = max(vec2(abs(u).sub(waist).add(bend), bend.sub(tip)), 0).toVar();
      const far = length(out).toVar();
      // Down the side of a cusp or a point, `far` grows faster than the distance does, which would
      // draw the line thin there: dividing by its slope keeps the line one width all round.
      const falls = sin(turns).mul(cusps).mul(Math.PI * 2).div(half).sub(sign(u).mul(POINT).mul(point));
      const way = out.div(far.max(1e-5));
      const slope = length(vec2(way.x.mul(sign(u)).sub(way.y.mul(falls)), way.y)).max(1);
      return { d: far.sub(bend).div(slope), u, half };
    };
    // What is inside the outline, `u` and `half` as `shapeOf` gives them.
    const paintOf = ({ u, half, down, reach, level, inside, flesh }) => {
      const enamel = mix(enamelInk, goldInk, step(GOLDEN, level));
      const shade = mix(enamel, flesh, 0.3);
      const paint = mix(enamel, shade, step(half.mul(0.44), u.add(down.mul(0.06))));
      // A wet shine down one side, and a dot of it below.
      const shine = max(
        inside(max(abs(u.add(half.mul(0.5))).sub(half.mul(0.105)), abs(down.sub(reach.mul(0.46))).sub(reach.mul(0.17)))),
        inside(length(vec2(u.add(half.mul(0.5)), down.sub(reach.mul(0.74)))).sub(half.mul(0.105))),
      );
      return mix(paint, white, shine.mul(0.92));
    };

    // The tongue, `q` from its root and `long` to its tip, up the picture. `lean` is how far
    // its tip is off to the side.
    const tongueOf = (q, half, long, lean, inside) => {
      const up = clamp(q.y.div(long), 0, 1.2).toVar();
      const x = q.x.sub(lean.mul(up).mul(up)).toVar();
      const broad = mix(half.mul(0.62), half, smoothstep(0, 0.7, up)).toVar();
      const end = long.sub(half);
      const d = select(q.y.greaterThan(end), length(vec2(x, q.y.sub(end))).sub(broad), abs(x).sub(broad)).toVar();
      const flesh = mix(gumInk, white, 0.16);
      const deep = mix(flesh, dark, 0.3);
      const crease = inside(max(abs(x).sub(half.mul(0.03).mul(up)), q.y.sub(end.add(half.mul(0.1)))));
      // Rows of buds, larger towards the root.
      const cell = vec2(x.div(half).mul(4.5).add(floor(q.y.div(half).mul(4.5)).mul(0.5)), q.y.div(half).mul(4.5)).toVar();
      const bud = inside(length(fract(cell).sub(0.5)).sub(mix(0.2, 0.09, up)).mul(half).div(4.5)).mul(step(half.mul(0.16), abs(x))).mul(step(abs(x), broad.mul(0.78)));
      const side = step(broad.mul(0.6), x);
      const wet = max(
        inside(max(abs(x.add(broad.mul(0.62))).sub(half.mul(0.07)), abs(q.y.sub(end)).sub(half.mul(0.42)))),
        inside(length(vec2(x.add(broad.mul(0.58)), q.y.sub(end.add(half.mul(0.56))))).sub(half.mul(0.07))),
      );
      const paint = mix(mix(flesh, deep, max(max(crease, side.mul(0.55)), bud.mul(0.6))), white, wet.mul(0.92));
      return { paint: mix(dark, paint, inside(d)), cover: inside(d.sub(line)).mul(step(0, q.y)) };
    };

    const [cs, sn] = [Math.cos(TILT), Math.sin(TILT)];
    const mouthOf = (p) => {
      const q = p.sub(vec2(...MIDDLE)).div(CLOSER);
      return vec2(q.x.mul(cs).add(q.y.mul(sn)), q.y.mul(cs).sub(q.x.mul(sn)));
    };

    const picture = Fn(([p]) => {
      const at = mouthOf(p).toVar();
      const into = mod(ears.cuts, each).add(ears.phase).div(each).toVar();
      const number = floor(ears.cuts.div(each)).toVar();
      const seen = vec4(0).toVar();
      const over = (colour, much) => {
        const left = seen.a.oneMinus().mul(much).toVar();
        seen.assign(vec4(seen.rgb.add(vec3(colour).mul(left)), seen.a.add(left)));
      };
      // From the front backwards, for as long as anything can still be seen through.
      Loop(RINGS + 1, ({ i }) => {
        If(seen.a.lessThan(0.995), () => {
          const k = float(i).toVar();
          const live = step(k, 0.5).toVar();
          const deep = max(k.sub(1).add(into), 0).toVar();
          const size = pow(shrinks, deep).toVar();
          const fine = dot.div(size.mul(CLOSER)).toVar();
          const inside = (d) => clamp(float(0.5).sub(d.div(fine)), 0, 1);
          const shade = deep.div(RINGS).mul(0.72);

          If(i.equal(BEHIND), () => {
            const lying = tongueOf(vec2(at.x.sub(0.02), at.y.add(0.33)), float(0.15), heave, sway, (d) => clamp(float(0.5).sub(d.mul(CLOSER).div(dot)), 0, 1));
            over(mix(lying.paint, dark, 0.12), lying.cover.mul(step(out, 0.02)));
          });

          const q = at.sub(vec2(...THROAT).mul(size.oneMinus())).div(size).toVar();
          const x = q.x.div(wide).toVar();
          const n = clamp(floor(x.add(1).mul(TEETH / 2)), 0, TEETH - 1).toVar();
          const upper = step(0, q.y).toVar();
          const y = abs(q.y).toVar();
          const levelOf = (m) => select(live.greaterThan(0.5), ears.step(int(m)), ears.stepAt(int(m), deep.mul(each).max(0.01))).min(1);
          const u = q.x.sub(lies(n).mul(wide)).toVar();
          const half = wide.div(TEETH);
          const turn = mod(number.sub(k), 2);
          const flesh = mix(gumInk, lipInk, mix(turn, 0, live)).toVar();

          // The gum: up in a bow round each tooth, and down between two.
          const edge = rim(x).toVar();
          const slope = rim(x.add(0.01)).sub(rim(x.sub(0.01))).div(wide.mul(0.02));
          const bow = cos(u.div(half).mul(Math.PI)).add(1).mul(0.013).sub(0.026);
          const gum = min(edge.add(bow).sub(y).div(length(vec2(1, slope))), abs(x).oneMinus().mul(wide)).toVar();
          const isGum = inside(gum).toVar();

          // The tooth nearest a point is not always the one rooted above it: teeth lean, their
          // outlines are wider than the space between them, and the upper ones reach past the
          // middle line. So the one over the point is asked, its neighbour on the side the point
          // is on, and near the middle line the same two of the other jaw. `nearest` is how far
          // off the nearest is, `next` the one after it.
          const nearest = float(1).toVar();
          const next = float(1).toVar();
          const tooth = { u: float(0).toVar(), half: float(1).toVar(), down: float(0).toVar(), reach: float(1).toVar(), level: float(0).toVar() };
          const first = clamp(floor(q.x.div(wide.add(edge.sub(y).max(0).mul(LEANS))).add(1).mul(TEETH / 2)), 0, TEETH - 1).toVar();
          const ask = (m, jaw, past) => {
            const gap = rim(lies(m)).toVar();
            const level = levelOf(m).toVar();
            const reach = lengthOf(level, gap, jaw).toVar();
            const down = gap.sub(past).toVar();
            const across = q.x.sub(lies(m).mul(wide));
            const shape = shapeOf({ across, down, reach, n: m, upper: jaw });
            // The loose tooth is drawn by itself.
            const d = shape.d.add(live.mul(jaw).mul(step(abs(m.sub(LOOSE)), 0.5))).toVar();
            If(d.lessThan(nearest), () => {
              next.assign(nearest);
              nearest.assign(d);
              for (const [name, value] of Object.entries({ u: shape.u, half: shape.half, down, reach, level })) tooth[name].assign(value);
            }).Else(() => {
              next.assign(min(next, d));
            });
            return shape.u;
          };
          const askTwo = (jaw, past) => {
            const beside = first.add(sign(ask(first, jaw, past))).toVar();
            If(beside.greaterThan(-0.5).and(beside.lessThan(TEETH - 0.5)), () => {
              ask(beside, jaw, past);
            });
          };
          askTwo(upper, y);
          If(y.lessThan(open.mul(HIGH * (UPPER - 1)).add(line.mul(2))), () => askTwo(upper.oneMinus(), y.negate()));
          // Where two teeth stand closer than a line, they share one whole line between them.
          const body = inside(max(nearest, nearest.sub(next).add(line).mul(0.5)));

          // The loose tooth of the live row, turned about its root, goes before the rest.
          If(live.greaterThan(0.5), () => {
            const own = float(LOOSE);
            const hold = rim(lies(own));
            const by = ears.step(int(LOOSE)).min(1);
            const [cw, sw] = [cos(wobble), sin(wobble)];
            const [lu, ld] = [q.x.sub(lies(own).mul(wide)), hold.sub(q.y)];
            const at = { across: lu.mul(cw).add(ld.mul(sw)), down: ld.mul(cw).sub(lu.mul(sw)), reach: lengthOf(by, hold, float(1)) };
            const loose = shapeOf({ ...at, n: own, upper: float(1) });
            const paint = paintOf({ ...loose, ...at, level: by, inside, flesh });
            // The gum's line is drawn over its root here as well, and it ends under the middle of
            // that line, so that no seam shows where the two meet.
            const body = inside(loose.d).mul(inside(gum.sub(line)).oneMinus());
            over(mix(dark, paint, body), inside(loose.d.sub(line)).mul(inside(gum.sub(line.mul(0.5))).oneMinus()));
          });

          // The brace: a wire along the upper teeth and a bracket on each, on the nearer rows.
          If(k.lessThan(4.5).and(q.y.greaterThan(0)), () => {
            const hangs = edge.sub(y).sub(BRACE).toVar();
            const bracket = max(abs(u).sub(0.0165), abs(hangs).sub(0.0125));
            const wire = abs(hangs.add(cos(u.div(half).mul(Math.PI)).mul(0.0025))).sub(0.0024);
            const worn = step(abs(x), 0.86);
            const elastic = abs(max(abs(u), abs(hangs).mul(1.25)).sub(0.0085)).sub(0.0022);
            const face = mix(mix(metal, white, step(hangs, 0).mul(0.45)), lipInk, inside(elastic));
            over(mix(mix(dark, face, inside(bracket)), dark, shade), inside(bracket.sub(line.mul(0.7))).mul(worn));
            over(mix(mix(dark, metal, inside(wire)), dark, shade), inside(wire.sub(line.mul(0.5))).mul(worn));
          });

          // The gum lies over the roots, with a wet shine to each tooth of it.
          const bead = max(
            inside(max(abs(gum.add(0.026)).sub(0.0052), abs(u.add(half.mul(0.08))).sub(half.mul(0.46)))),
            inside(length(vec2(u.sub(half.mul(0.66)), gum.add(0.026))).sub(0.0058)),
          );
          let coat = mix(flesh, white, bead.mul(0.72));
          // Outside the live row, the lips.
          const f = pow(abs(q.x).div(wide.add(GUM)), 3.1).add(pow(y.div(float(HIGH).mul(open).add(GUM)), 3.1)).toVar();
          const lips = float(1).sub(pow(f, 1 / 3.1)).mul(HIGH + GUM).toVar();
          const gloss = max(
            inside(abs(lips.add(0.034)).sub(0.0085)).mul(step(abs(x.add(0.36)), 0.2)),
            inside(abs(lips.add(0.034)).sub(0.0085)).mul(step(abs(x.sub(0.02)), 0.035)),
          );
          coat = mix(coat, dark, inside(lips.sub(line)).mul(live));
          coat = mix(coat, mix(lipInk, white, gloss.mul(0.9)), inside(lips).mul(live));
          over(mix(coat, dark, shade), isGum);
          over(dark, inside(gum.sub(line)));
          over(mix(mix(dark, paintOf({ ...tooth, inside, flesh }), body), dark, shade), inside(nearest.sub(line)));
        });
      });
      return seen.rgb.add(dark.mul(seen.a.oneMinus()));
    });
    group.add(page.sheet((p) => picture(p)));

    // The printed things, drawn afresh at every size of picture so that they stay sharp.
    const printed = (sheet, order, most = 1, at = (q) => q.at) => {
      const marks = page.marks(most, {
        order,
        colour: (q) => {
          const s = texture(sheet.texture, at(q));
          const all = s.r.add(s.g).add(s.b).max(1e-3);
          return vec4(dark.mul(s.r).add(enamelInk.mul(s.g)).add(lipInk.mul(s.b)).div(all), s.a);
        },
      });
      marks.count(most);
      group.add(marks.mesh);
      return marks;
    };
    const sheets = {
      numbers: sheetOf(paintNumbers),
      card: sheetOf((ctx, w) => paintCard(ctx, w / CARD.wide), { mipmaps: false }),
    };
    const numbers = printed(sheets.numbers, 2, TEETH, (q) => vec2(q.at.x, float(TEETH - 1).sub(q.n).add(clamp(q.at.y, 0.01, 0.99)).div(TEETH)));
    // The tongue that a drop puts out, over everything but the card, and the dark it comes from.
    const front = page.marks(1, {
      order: 3,
      colour: (q) => {
        const p = q.from.toVar();
        const inside = (d) => clamp(float(0.5).sub(d.div(dot)), 0, 1);
        const root = vec2(p.x, float(0.17).sub(p.y));
        const drawn = tongueOf(root, float(TONGUE), out.mul(HANGS + 0.1).max(TONGUE * 1.02), wag, inside);
        const hole = inside(length(vec2(root.x.mul(0.52), root.y)).sub(out.min(1).mul(0.1)));
        const much = drawn.cover.mul(step(0.02, out));
        // Where it comes out of the throat it is in the dark.
        const deep = inside(length(vec2(root.x.mul(0.52), root.y)).sub(out.min(1).mul(0.082)));
        const colour = mix(dark, drawn.paint, much.mul(deep.oneMinus()));
        const cover = max(much, hole.mul(step(0.02, out)));
        return vec4(colour, cover);
      },
    });
    front.count(1);
    group.add(front.mesh);
    const card = printed(sheets.card, 4);
    // The chart on the card: a box to each tooth, filled as far as it is out.
    const chart = page.marks(TEETH * 2, { order: 5, colour: (q) => vec4(mix(lipInk, dark, step(GOLDEN, q.a.x)), 1) });
    chart.count(TEETH * 2);
    group.add(chart.mesh);

    const bright = ({ r, g, b }) => r * 0.2126 + g * 0.7152 + b * 0.0722;
    const near = (a, b) => Math.abs(a.r - b.r) + Math.abs(a.g - b.g) + Math.abs(a.b - b.b) < NEAR;
    // The gums are the first stop, the enamel the second and the lips the third. What is dark
    // is the ground, or the ink on a light palette. Where the palette has one ink only, the
    // flesh is that ink half put out, so that the teeth still show in it.
    const mixInks = () => {
      const [first, second, third] = c.stops.map((stop) => stop.value);
      const light = c.light.value > 0.5;
      dark.value.copy(light ? c.ink.value : c.background.value).multiplyScalar(light ? Math.min(1, DIMMEST / Math.max(bright(c.ink.value), 1e-4)) : 0.45);
      enamelInk.value.copy(bright(second) < DIMMEST ? c.background.value : second);
      gumInk.value.copy(first);
      lipInk.value.copy(third);
      if (near(first, enamelInk.value)) gumInk.value.lerp(dark.value, 0.72);
      if (near(third, enamelInk.value) || near(third, gumInk.value)) lipInk.value.copy(gumInk.value).lerp(dark.value, 0.6);
      if (near(first, second) && near(first, third)) goldInk.value.copy(gumInk.value).lerp(enamelInk.value, 0.35);
      else goldInk.value.setRGB(1, 0.66, 0.015);
    };

    let fitted = '';
    // A place in the mouth on the page, in heights.
    const place = (x, y) => ({ x: MIDDLE[0] + (x * cs - y * sn) * CLOSER, y: MIDDLE[1] + (x * sn + y * cs) * CLOSER });

    return [{
      object: group,
      frame: ({ dt }, ridge) => {
        page.frame();
        ears.update(ridge, dt);
        mixInks();
        const { x: across, y: high } = c.resolution.value;
        const aspect = across / high;
        if (fitted !== `${across} ${high}`) {
          fitted = `${across} ${high}`;
          sheets.numbers.fit(NUMBER.wide * high, Math.round(NUMBER.tall * high) * TEETH);
          const small = Math.min(CARDED, (aspect - 0.05) / CARD.wide);
          sheets.card.fit(Math.round(CARD.wide * small * high), Math.round(CARD.tall * small * high));
        }
        const { u } = c.ridge;
        const { drop, clock, pings } = c.signals;
        const since = drop.value > 0.02 ? -1.2 * Math.log(Math.min(drop.value, 1)) : 1e3;
        wide.value = Math.max(aspect * WIDE, LEAST);
        open.value = 1 + drop.value * YAWN;
        each.value = Math.max(Math.round((CUTS * u.rows.value) / ROWS), 2);
        shrinks.value = SHRINKS ** (u.spacing.value / SPACING);
        // The loose tooth is knocked by the beat, and rocks until it is still.
        const beat = Math.min(pings.value.x, 10);
        const kick = Math.exp(-4 * beat) * Math.sin(beat * 26);
        wobble.value = 0.16 * kick + 0.03 * Math.sin(clock.value * 2.1);
        // The tongue lolls about in its own time, and the bass heaves it up.
        const bass = Math.min(Math.max(ears.now[0], ears.now[1]), 1);
        sway.value = 0.11 * Math.sin(clock.value * 1.3) + 0.05 * Math.sin(clock.value * 3.7) + 0.03 * kick;
        heave.value = 0.25 + 0.09 * bass + 0.025 * Math.sin(clock.value * 2.3);
        const put = tongueAt(since);
        out.value = put.out;
        wag.value = put.wag * 0.2;

        const level = (n) => Math.min(ears.now[n], 1) * (u.peak.value / PEAK);
        for (let n = 0; n < TEETH; n++) {
          numbers.set(n, { ...place(middleOf(n) * wide.value, rimAt(middleOf(n), open.value) + 0.043), w: NUMBER.wide, h: NUMBER.tall, turn: TILT });
        }
        front.set(0, { x: MIDDLE[0] + 0.06, y: -0.13, w: 1.6, h: 0.9 });

        const snap = (v) => Math.round(v * high) / high;
        const scale = Math.min(CARDED, (aspect - 0.05) / CARD.wide);
        const [cardWide, cardTall] = [snap(CARD.wide * scale), snap(CARD.tall * scale)];
        const [left, top] = [aspect / 2 - snap(0.026) - cardWide, snap(0.026) + cardTall - 0.5];
        card.set(0, { x: left + cardWide / 2, y: top - cardTall / 2, w: cardWide, h: cardTall });
        for (let n = 0; n < TEETH; n++) {
          for (const row of [0, 1]) {
            const share = Math.min(level(n), 1) ** GREED;
            const tall = (CHART.side - 0.006) * share;
            const x = CHART.left + n * CHART.step + CHART.side / 2;
            // Upper teeth fill downwards and lower ones up, as they do in the mouth.
            const y = CHART.top + row * CHART.down + (row ? CHART.side - 0.003 - tall / 2 : 0.003 + tall / 2);
            chart.set(row * TEETH + n, { x: left + x * scale, y: top - y * scale, w: (CHART.side - 0.006) * scale, h: tall * scale, a: [ears.now[n], 0, 0, 0] });
          }
        }
      },
      dispose: () => {
        page.dispose();
        ears.dispose();
        for (const sheet of Object.values(sheets)) sheet.dispose();
      },
    }];
  },
};
