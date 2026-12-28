// A wall masked with tape and sprayed on the beat. A strip of tape stands for every band, as
// tall as it is loud; each beat a can of another colour goes over them, and where the tape
// stood the wall stays as it was, so the outline of that moment is left behind, crisp in the
// mist, and rises as the next ones are sprayed below it. Heavy bass makes the paint run. Now
// and then a coat covers everything but a huge word. On a drop all the tape is ripped off, the
// wall is left to look at for two beats, and then it is masked afresh for another set of cans.
import { Group, HalfFloatType, LinearFilter, OrthographicCamera, RenderTarget, Scene, Vector2, Vector3, Vector4 } from 'three/webgpu';
import {
  abs, clamp, dot, exp, float, floor, fract, fwidth, int, length, max, min, mix, normalize, select, sin, smoothstep, texture, uniform, uniformArray, varying, vec2, vec3,
} from 'three/tsl';
import { PENCILLED } from '../print/handwriting.js';
import { LAID, bell, createWords, ink, inside, over } from '../print/label-kit.js';
import { chance } from '../print/label-chance.js';
import { AFTER_WORD, BANDS, coat, madeUp, outline, ran, strips, wordCoat } from '../print/masking-plan.js';
import { mx_fractal_noise_float, mx_noise_float } from '../lib/noise.js';
import { FLAT, createEars, createPage } from '../print/print.js';

// Where the strips stand, how tall the loudest is at the height setting PEAK and the least that
// shows of one, in heights; how far below FOOT they start, under the strip along the bottom.
const FOOT = -0.42;
const STANDS = 0.76;
const PEAK = 0.6;
const STUB = 0.045;
const UNDER = 0.05;
// The bare wall between two strips, in heights.
const GAP = 0.007;
// Room round a piece of tape for its shadow and its knife marks, in heights.
const ROOM = 0.034;
// How fast the wall moves up behind the tape, in heights a second, at the speed setting SPEED
// and the spacing setting SPACED.
const RISES = 0.075;
const SPEED = 40;
const SPACED = 0.38;
// The least and the most there is between two coats, in seconds; how loud the loudest band has
// to be for one; and the setting for how many rows there are at which every beat has its coat.
const WAITS = [0.28, 0.95];
const HEARD = 0.15;
const ROWS = 60;
// How many coats a wall has had before it is first seen, and how far it rose between them.
const PRIMED = 10;
const PRIMED_RISE = 0.07;
// How many points the mist's edge is worked out at.
const POINTS = 48;
// Drips: how many there can be, how loud the bass has to be for some, how many run at once, how
// long they are in heights and when they are dry, in seconds.
const DRIPS = 40;
// The numbers that tell a drip and a piece of lettering from tape in a mark's own numbers, and
// how many marks there can be in all.
const DRIP = 3;
const WRITING = 4;
const MOST = 96;
const HEAVY = 0.72;
const RUN = 6;
const LONG = [0.06, 0.3];
const DRY = 2.6;
// How big the bead at a drip's end is, in thicknesses of the drip.
const BEAD = 0.88;
// The word a coat leaves: the height of its middle, how tall it is at most, in heights, and how
// much of the wall's width it takes at most.
const WORD_AT = 0.19;
const WORD_TALL = 0.5;
const WORD_WIDE = 0.94;
// The drop, in seconds: how long a strip takes to fly off and how far apart they go; the least
// and the most the bare wall is left for, and for how many beats; how long the new tape takes.
const FLIES = 0.5;
const APART = 0.14;
// When the strip along the bottom goes, 0 to 1 of the time they are apart.
const FOOT_GOES = 0.77;
const BARE = [0.95, 1.6];
const BARE_BEATS = 2;
const LAYS = 0.22;
// How soon a curled corner lies down again, the shine of a beat fades and the flash of a drop is
// over, in seconds.
const SETTLES = 0.35;
const SHINES = 0.3;
const FLASHES = 0.07;
// How high up a coat that leaves a word covers the wall, in heights.
const COVERS = 0.47;

const WORDS = ['loud', 'bass', 'wet'];
// How tall the pencil's writing is on its sheet, in pixels, and how much thicker than it was
// written, to be seen from across a room.
const PENCIL = { tall: 120, more: 5 };
const NOTES = {
  loud: ['FEAR', 'block', { tall: 440 }],
  bass: ['SCRY', 'block', { tall: 440 }],
  wet: ['WORN', 'block', { tall: 440 }],
  layer: [PENCILLED.layer, null, PENCIL],
  gloss: [PENCILLED.gloss, null, PENCIL],
  emblem: [PENCILLED.emblem, null, PENCIL],
  order: [PENCILLED.order, null, PENCIL],
};
// Which band's strip has what written up it, and how tall the writing is, in heights and at most
// in half widths of its strip; and the same along the foot, with where it starts from the left.
const WRITTEN = { 1: 'order', 6: 'emblem', 9: 'gloss' };
const TALL = 0.045;
const FITS = 1.5;
const FOOT_NOTE = { name: 'layer', tall: 0.044, from: 0.16 };

export default {
  name: 'masking',
  ridge: false,
  page: true,
  layout: FLAT,
  place: ({ along, height }) => vec3(along, height, 0),
  extras(c) {
    const group = new Group();
    const page = createPage(c);
    // The wall is painted on a page of its own, which does not slide as the camera turns.
    const booth = createPage(c);
    const ears = createEars(BANDS, { keeps: 8 });
    const words = createWords(NOTES);
    const { px, aspect } = page;
    const fine = px.div(c.pixelRatio);
    const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const walls = [0, 1].map(() => new RenderTarget(4, 4, { type: HalfFloatType, magFilter: LinearFilter, minFilter: LinearFilter, depthBuffer: false }));
    // The wall as it is, and how far it has moved up since it was painted.
    const wall = texture(walls[0].texture);
    const moved = uniform(0);
    // 1 while nothing has been painted at this size.
    const blank = uniform(1);

    // The coat being sprayed: its colour; the reach of its mist, the middle and half the width of
    // the pass, how hard the can was pressed; a burst from close to: where, how big, how strong.
    const can = uniform(new Vector3());
    const pass = uniform(new Vector4(0.1, 0, 1, 1));
    const burst = uniform(new Vector4(0, 0, 0.1, 0));
    const shake = uniform(0);
    const edge = uniformArray(new Array(POINTS).fill(0), 'float');
    const thick = uniform(1);
    const ripped = uniform(-1);
    const flash = uniform(0);
    const glare = uniform(new Vector2(0, 0));

    const wallAt = (p) => wall.sample(vec2(p.x.div(aspect).add(0.5), float(0.5).sub(p.y))).rgb;
    const plaster = (p) => c.background.mul(mx_fractal_noise_float(vec3(p.mul(6), 1.5), 3).mul(0.035).add(1));
    const before = (p) => {
      const at = p.sub(vec2(0, moved)).toVar();
      return select(blank.greaterThan(0.5).or(at.y.lessThan(-0.5)), plaster(p), wallAt(at));
    };

    // ---- a coat of paint ---------------------------------------------------------------------

    const spraying = new Scene();
    spraying.add(booth.sheet((p) => {
      const at = clamp(p.x.div(aspect).add(0.5), 0, 1).mul(POINTS - 1).toVar();
      const i = floor(at).min(POINTS - 2).toVar();
      const top = mix(edge.element(int(i)), edge.element(int(i).add(1)), smoothstep(0, 1, at.sub(i))).toVar();
      const cloud = mx_fractal_noise_float(vec3(p.mul(4.5), shake), 3).toVar();
      const off = p.y.sub(top).add(cloud.mul(pass.x.mul(0.55))).toVar();
      // Up to the edge, and thinning out past it and to the sides of the pass.
      const up = smoothstep(pass.x.mul(-0.3), pass.x, off).oneMinus();
      const aside = abs(p.x.sub(pass.y)).sub(pass.z).add(cloud.mul(0.1)).toVar();
      const sides = smoothstep(pass.x.mul(-0.5), pass.x.mul(0.9).add(0.02), aside).oneMinus();
      // The burst: a solid heart, a soft halo, and a ring of spatter round it.
      const from = length(p.sub(burst.xy)).div(burst.z).add(cloud.mul(0.12)).toVar();
      const heart = smoothstep(0.35, 1.25, from).oneMinus().mul(1.15).add(bell(from.sub(1.35).div(0.3)).mul(0.16)).mul(burst.w);
      const amount = clamp(max(up.mul(sides), heart), 0, 1).mul(pass.w).toVar();
      // Paint lands in droplets: none where there is little of it, all run together where there
      // is much.
      const grain = mx_noise_float(vec3(p.mul(420), shake.mul(9))).mul(0.42).add(mx_noise_float(vec3(p.mul(190), shake.mul(7))).mul(0.3)).add(0.5);
      const drops = smoothstep(-0.02, 0.16, amount.mul(1.35).sub(grain));
      const laid = clamp(mix(drops, 1, amount.mul(amount).mul(amount)).mul(smoothstep(0, 0.07, amount)).add(amount.mul(0.12)), 0, 1);
      // Nothing lands below the strip along the bottom.
      return mix(before(p), can, laid.mul(smoothstep(FOOT - 0.03, FOOT - 0.025, p.y)));
    }));

    // How far `p` is outside a piece of tape `half` as wide and high: torn off at its top end if
    // `torn`, and at both if it is 2.
    const tapeEdge = (p, half, seed, torn) => {
      const rag = mx_noise_float(vec3(p.x.mul(75), seed.mul(90), 0.5)).mul(0.0055).add(mx_noise_float(vec3(p.x.mul(330), seed.mul(90), 4.5)).mul(0.0024)).add(0.004).add(p.x.mul(sin(seed.mul(41)).mul(0.22)));
      const high = p.y.sub(half.y).add(select(torn.greaterThan(0.5), rag, 0));
      const low = p.y.negate().sub(half.y).add(select(torn.greaterThan(1.5), rag, 0));
      return max(abs(p.x).sub(half.x), max(high, low));
    };

    // Paint that has run: a = [how far, a number of its own, DRIP, which can], b = [how thick, how
    // big the bead at its end is, 0, 0].
    const inkOf = (n) => select(n.lessThan(0.5), c.stops[0], select(n.lessThan(1.5), c.stops[1], select(n.lessThan(2.5), c.stops[2], c.background)));
    const drip = (q) => {
      const [long, thickness] = [q.a.x, q.b.x];
      const y = q.size.y.mul(0.5).sub(q.from.y).sub(0.01).toVar();
      const x = q.from.x.add(mx_noise_float(vec3(y.mul(13), q.a.y.mul(70), 2.5)).mul(0.0016)).toVar();
      const line = max(abs(x).sub(thickness.mul(mix(1, 0.62, smoothstep(0, 0.03, y)))), max(y.negate(), y.sub(long)));
      const bead = length(vec2(x, y.sub(long).mul(0.6))).sub(thickness.mul(q.b.y));
      const d = min(line, bead).toVar();
      const shine = bell(x.add(thickness.mul(0.35)).div(max(thickness, 1e-5).mul(0.22))).mul(smoothstep(0.004, 0.03, y)).mul(0.22);
      const wet = inkOf(q.a.w).toVar();
      return over(ink(vec3(0), inside(d.sub(0.0012), fine.mul(3)).mul(0.2)), ink(wet.add(wet.mul(1.6).add(0.05).mul(shine)), inside(d, fine)));
    };

    // Everything that is drawn over a coat, in one draw. What the tape was over is put back as it was. The paint stands a little proud along its
    // edge, and a strip that was cut on the wall leaves the knife's mark, if it stood high enough
    // for that to be seen. A word that is left out of a coat is put back in the same way.
    let placed;
    let turning;
    const masks = booth.marks(MOST, {
      order: 1, material: LAID,
      move: (m) => {
        placed = varying(m.at);
        turning = varying(vec2(m.turn.cos(), m.turn.sin()));
        return {};
      },
      colour: (q) => {
        const p = q.from.toVar();
        const half = q.size.mul(0.5).sub(ROOM);
        const d = tapeEdge(p, half, q.a.y, q.a.z).toVar();
        const on = placed.add(vec2(p.x.mul(turning.x).sub(p.y.mul(turning.y)), p.x.mul(turning.y).add(p.y.mul(turning.x))));
        const ridge = smoothstep(0, 0.0022, d).oneMinus().mul(smoothstep(-0.0008, 0, d)).mul(0.17);
        const knife = smoothstep(fine.mul(0.5), fine.mul(1.6), abs(p.y.sub(half.y).add(p.x.mul(0.03))).div(thick)).oneMinus()
          .mul(smoothstep(half.x.add(0.012), half.x.add(0.03), abs(p.x)).oneMinus()).mul(select(q.a.z.lessThan(0.5), 0.6, 0)).mul(smoothstep(0.12, 0.3, q.a.x));
        const old = before(on).toVar();
        const taped = over(over(ink(vec3(0), ridge), ink(old, inside(d, fine))), ink(vec3(0.012), knife)).toVar();
        const seen = texture(words.texture, mix(q.b.xy, q.b.zw, q.at)).a.toVar();
        const blur = fwidth(seen).mul(0.7).add(0.01).toVar();
        const word = ink(old, smoothstep(blur.negate(), blur, seen.sub(0.5))).toVar();
        return select(q.a.z.lessThan(DRIP - 0.5), taped, select(q.a.z.lessThan(DRIP + 0.5), drip(q).toVar(), word));
      },
    });
    spraying.add(masks.mesh);

    // ---- the picture -------------------------------------------------------------------------

    group.add(page.sheet((p) => {
      const lamp = p.y.mul(0.1).sub(p.x.mul(0.05)).add(0.98);
      const seen = wallAt(p.sub(vec2(0, moved)));
      return seen.mul(mx_noise_float(vec3(p.mul(260), 2.5)).mul(0.025).add(lamp)).mul(flash.mul(0.35).add(1));
    }));

    // Tape is whiter than anything on a dark wall, and yellow on a light one or where the first
    // can is as white as the tape. a = [its band's
    // level, a number of its own, how it ends (1 torn at the top, 2 at both ends), how far a
    // corner has come away], b = the place in the sheet of words of what is written up it. The
    // same draw holds the drips, under the tape, and what is written on the strip along the
    // bottom: a = [0, 0, WRITING, 0], b = its place in the sheet.
    const bright = (colour) => dot(colour, vec3(0.2126, 0.7152, 0.0722));
    const paper = mix(vec3(0.93, 0.88, 0.76), vec3(0.96, 0.6, 0.045), max(c.light, smoothstep(0.86, 0.95, bright(c.stops[0]))));
    // How well the pencil takes on the crepe: it skips the hollows.
    const GRAPHITE = vec3(0.028, 0.028, 0.036);
    const lead = (p) => smoothstep(-0.5, 0.15, mx_noise_float(vec3(p.mul(520), 3.5))).mul(0.36).add(0.62);
    const shape = uniform(1);
    let gone;
    const tape = page.marks(MOST, {
      order: 3, depth: -0.05, material: LAID,
      move: (m) => {
        const t = select(m.a.z.lessThan(DRIP - 0.5), max(ripped.sub(m.a.y.mul(APART)), 0).div(FLIES), 0).toVar();
        gone = varying(t);
        const way = vec2(sin(m.a.y.mul(47)).mul(0.55), m.a.y.mul(0.5).add(0.75));
        return { at: m.at.add(way.mul(t.mul(t).mul(1.5))), turn: m.turn.add(sin(m.a.y.mul(71)).mul(t).mul(1.5)), size: m.size.mul(t.mul(0.35).add(1)) };
      },
      colour: (q) => {
        const grown = gone.mul(0.35).add(1);
        const p = q.from.div(grown).toVar();
        const half = q.size.div(grown).mul(0.5).sub(ROOM).toVar();
        const seed = q.a.y;
        const d = tapeEdge(p, half, seed, q.a.z).toVar();
        const y = p.y.add(half.y).toVar();

        // A corner at the top has let go and folds over.
        const lean = normalize(vec2(select(fract(seed.mul(7)).greaterThan(0.5), 1, -1), fract(seed.mul(13)).mul(0.5).add(0.55)));
        const loose = min(half.x, 0.024).mul(q.a.w).mul(1.5).toVar();
        const past = dot(p, lean).sub(dot(half, abs(lean)).sub(loose)).toVar();
        const back = tapeEdge(p.sub(lean.mul(past.mul(2))), half, seed, q.a.z).toVar();
        const lifted = select(loose.greaterThan(0.001), 1, 0);
        const flap = inside(back, fine).mul(inside(past, fine)).mul(lifted).toVar();
        const body = inside(d, fine).mul(inside(past, fine)).toVar();

        // Its shadow, deeper where it stands off the wall and as it flies.
        const high = gone.mul(0.05).add(loose.mul(bell(dot(p, lean).sub(dot(half, abs(lean))).div(0.05))).mul(0.6)).add(0.0055).toVar();
        const cast = tapeEdge(p.sub(vec2(high.mul(0.75), high.mul(-1.1))), half, seed, q.a.z);
        const shade = smoothstep(high.mul(-0.9), high.mul(1.5), cast).oneMinus().mul(0.62);

        // Crepe: fine wrinkles across the strip, a thickness at its edges, and a wet shine.
        const wrinkles = mx_noise_float(vec3(p.x.mul(24), y.mul(310), seed.mul(50))).mul(0.055).add(mx_noise_float(vec3(p.x.mul(8), y.mul(64), seed.mul(90))).mul(0.05)).toVar();
        const lit = smoothstep(0, 0.0022, p.x.add(half.x)).oneMinus().mul(0.16).sub(smoothstep(0, 0.003, half.x.sub(p.x)).oneMinus().mul(0.2));
        const wet = bell(y.add(p.x.mul(0.9)).sub(glare.x.add(seed.mul(0.18))).div(0.05)).mul(glare.y).mul(select(q.a.z.equal(1).or(half.y.lessThan(half.x.mul(12))), 1, 0.4)).mul(wrinkles.mul(5).add(1));
        // What the cans have left on it, away from the fresh end.
        const specks = smoothstep(0.36, 0.46, mx_noise_float(vec3(p.x.mul(430), y.mul(430), seed.mul(30))).add(mx_noise_float(vec3(p.x.mul(20), y.mul(12), seed.mul(60))).mul(0.45)));
        const dusted = specks.mul(smoothstep(0.03, 0.14, half.y.sub(p.y))).mul(0.4);
        // The lettering that runs up it.
        const tall = min(half.x.mul(FITS), TALL).toVar();
        const wide = q.b.z.sub(q.b.x).div(max(q.b.w.sub(q.b.y), 1e-5)).mul(shape).mul(tall).toVar();
        const u = y.sub(UNDER + 0.066).div(max(wide, 1e-4)).toVar();
        const v = p.x.negate().div(tall).add(0.5).toVar();
        const there = select(u.greaterThan(0).and(u.lessThan(1)).and(v.greaterThan(0)).and(v.lessThan(1)).and(q.b.z.greaterThan(0)), 1, 0);
        const word = texture(words.texture, vec2(mix(q.b.x, q.b.z, u), mix(q.b.y, q.b.w, v))).a.mul(there).mul(lead(vec2(p.x, y)));

        const face = mix(mix(paper, can, dusted), GRAPHITE, word).mul(wrinkles.add(lit).add(1)).add(wet);
        const crease = smoothstep(0, 0.012, back.add(0.004)).oneMinus().mul(inside(past, fine)).mul(lifted).mul(flap.oneMinus()).mul(0.4);
        const under = paper.mul(mix(vec3(0.5), vec3(0.98, 0.95, 0.88), smoothstep(0, loose.mul(0.8).add(0.001), past.negate())));
        const taped = over(over(over(ink(vec3(0), shade), ink(face, body)), ink(vec3(0), crease.mul(body))), ink(under, flap)).toVar();
        const note = ink(GRAPHITE, texture(words.texture, mix(q.b.xy, q.b.zw, q.at)).a.mul(lead(q.from))).toVar();
        return select(q.a.z.lessThan(DRIP - 0.5), taped, select(q.a.z.lessThan(DRIP + 0.5), drip(q).toVar(), note));
      },
    });
    group.add(tape.mesh);

    // ---- from here on ordinary code ----------------------------------------------------------

    let laid = [];
    let extra = [];
    let notes = [];
    let tops = [];
    let wide = 0;
    let size = '';
    let which = 0;
    let coats = 0;
    let said = 0;
    let inkNow = 0;
    let primed = PRIMED;
    let drops = 0;
    let beats = 0;
    let skipped = 0;
    let waited = 9;
    // The drop: seconds since it, how many beats since, when the new tape went on, if it has.
    let since = Infinity;
    let counted = 0;
    let laidAt = 0;
    const shown = new Float32Array(BANDS);
    const curls = new Float32Array(BANDS);
    const drips = [];
    const inks = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];

    function dress() {
      laid = strips(wide, GAP);
      tops = new Array(laid.length).fill(FOOT);
      // Short pieces that hold the feet of several strips, and one along the bottom of all.
      extra = [[-0.31, 0.2, -0.385, 0.03], [0.06, 0.13, -0.392, -0.05], [0.33, 0.24, -0.38, 0.02]].map(([x, long, y, turn], i) => ({
        x: (x - long / 2) * wide, y, long: long * wide, w: 0.026, turn: turn - Math.PI / 2, torn: 2, seed: 0.13 + i * 0.29,
      }));
      extra.push({ x: -wide / 2 - 0.06, y: -0.455, long: wide + 0.12, w: 0.062, turn: 0.004 - Math.PI / 2, torn: 0, seed: FOOT_GOES });
      const { name, tall, from } = FOOT_NOTE;
      const long = tall * words.aspect(name);
      notes = [{ x: -wide / 2 + from + long / 2, y: -0.455, w: long, h: tall, turn: 0.012, a: [0, 0, WRITING, 0], b: words.rect(name) }];
      const [x0, y0, x1, y1] = words.rect('loud');
      shape.value = (words.aspect('loud') * (y1 - y0)) / (x1 - x0);
    }

    // Lays all the tape as high as `levels` have it on `marks`, from number `start` on, works out
    // where it ends and gives back the number after its last.
    function stick(marks, start, levels, stands, grown = 1) {
      const piece = (i, { x, y, w, turn, torn, seed }, long, level, curl, name) => marks.set(start + i, {
        x: x - Math.sin(turn) * (long / 2), y: y + Math.cos(turn) * (long / 2), w: w + ROOM * 2, h: long + ROOM * 2, turn,
        a: [level, seed, torn, curl], b: name ? words.rect(name) : [0, 0, 0, 0],
      });
      laid.forEach((one, i) => {
        // New tape goes on one strip after another.
        const on = Math.min(1, Math.max(0, grown * 1.6 - one.seed * 0.6));
        const reach = (STUB + levels[one.band] * stands * one.share) * on;
        tops[i] = FOOT + reach;
        const curl = 0.2 + one.seed * 0.5 + curls[one.band] * 0.6;
        piece(i, { ...one, y: FOOT - UNDER }, UNDER + reach / Math.cos(one.turn), levels[one.band], one.seed > 0.28 ? curl : 0, one.first ? WRITTEN[one.band] : null);
      });
      extra.forEach((one, i) => piece(laid.length + i, one, one.long, 0, 0, null));
      return start + laid.length + extra.length;
    }

    function paint(renderer, scene, target) {
      const [target0, mrt, clears] = [renderer.getRenderTarget(), renderer.getMRT(), renderer.autoClear];
      renderer.setMRT(null);
      renderer.autoClear = true;
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.setRenderTarget(target0);
      renderer.autoClear = clears;
      renderer.setMRT(mrt);
    }

    // One coat over the tape as it stands.
    function spray(renderer, { levels, stands, hard, as = coat(coats, drops) }) {
      const { can: chosen, soft, wide: across, at, word } = as;
      coats++;
      let n = stick(masks, 0, levels, stands);
      outline(laid, tops, wide, edge.array);
      if (word) for (let k = 0; k < POINTS; k++) edge.array[k] = Math.max(edge.array[k], COVERS);
      can.value.copy(inks[chosen]);
      inkNow = chosen;
      pass.value.set(soft, at * wide, across * wide * 0.5, hard);
      shake.value = (coats * 0.37) % 20;
      // The can is held close to where it is loudest.
      let most = 0;
      laid.forEach((one, i) => { if (one.first && levels[one.band] > levels[laid[most].band]) most = i; });
      const strength = !word && coats % 3 === 0 ? Math.min(1, levels[laid[most].band]) : 0;
      burst.value.set(laid[most].x + laid[most].w * 0.8, Math.min(0.4, tops[most] + 0.07), 0.05 + 0.07 * strength, strength);
      if (word) {
        const name = WORDS[said++ % WORDS.length];
        const h = Math.min(WORD_TALL, (wide * WORD_WIDE) / words.aspect(name));
        masks.set(n++, { x: 0, y: WORD_AT, w: h * words.aspect(name), h, a: [0, 0, WRITING, 0], b: words.rect(name) });
      }
      // What has run goes into the wall as far as it has got, with no bead where it is to go on.
      masks.count(show(masks, n, 0.5));
      // The wall moves by whole pixels when it is painted again, or the mist would soften a
      // little with every coat.
      const pixel = 1 / c.resolution.value.y;
      const rest = moved.value % pixel;
      moved.value -= rest;
      paint(renderer, spraying, walls[1 - which]);
      which = 1 - which;
      wall.value = walls[which].texture;
      moved.value = rest;
      blank.value = 0;
      waited = 0;
      for (let i = drips.length - 1; i >= 0; i--) if (drips[i].age > DRY) drips.splice(i, 1);
    }

    // Sets the drips as far as they have run on `marks`, from number `start` on, and gives back the
    // number after the last.
    function show(marks, start, bead) {
      drips.forEach((one, i) => {
        const long = ran(one.long, one.age);
        marks.set(start + i, { x: one.x, y: one.y - long / 2, w: 0.03, h: long + 0.02 + one.thick * 3, turn: 0, a: [long, one.seed, DRIP, one.can], b: [one.thick, one.age > DRY ? BEAD : bead, 0, 0] });
      });
      return start + drips.length;
    }

    // Paint gathers on the upper ends of the tape and runs down from there.
    function run(levels) {
      for (let k = 0; k < RUN && drips.length < DRIPS; k++) {
        const i = Math.floor(chance(coats, k + 20) * laid.length);
        const one = laid[i];
        if (levels[one.band] < 0.3) continue;
        const off = (chance(coats, k + 40) - 0.5) * one.w * 0.8;
        const long = LONG[0] + (LONG[1] - LONG[0]) * chance(coats, k + 60) ** 2;
        drips.push({
          x: one.x - Math.sin(one.turn) * (tops[i] - FOOT) + off, y: tops[i] + 0.004, long, age: 0, thick: (0.0016 + 0.0022 * chance(coats, k + 80)) * thick.value, seed: chance(coats, k + 90), can: inkNow,
        });
      }
    }

    return [{
      object: group,
      frame: ({ renderer, dt }, ridge) => {
        page.frame();
        ears.update(ridge, dt);
        const { x, y } = c.resolution.value;
        if (!x || !y) return;
        if (x / y !== wide) {
          wide = x / y;
          dress();
        }
        thick.value = Math.max(0.4, c.u.lineWidth.value);
        const stands = (STANDS * c.u.peak.value) / PEAK;
        const { beats: beatsNow, beat, level, drop } = c.signals;
        const onBeat = beatsNow.value !== beats;
        beats = beatsNow.value;
        waited += dt;
        since += dt;

        // A strip whose band has just fallen away lets go of a corner.
        for (let i = 0; i < BANDS; i++) {
          curls[i] = Math.max(0, Math.min(1, curls[i] * Math.exp(-dt / SETTLES) + Math.max(0, shown[i] - ears.now[i]) * 1.6));
          shown[i] = since < BARE[1] && !laidAt ? shown[i] : ears.now[i];
        }
        const loud = ears.now.reduce((so, one) => Math.max(so, one), 0);
        const rise = loud > 0.05 ? (dt * RISES * c.u.speed.value * c.u.spacing.value) / (SPEED * SPACED) : 0;
        moved.value += rise;
        for (const one of drips) {
          one.y += rise;
          one.age += dt;
        }
        glare.value.set(((glare.value.x + dt * 0.5) % 1.4), Math.max(glare.value.y * Math.exp(-dt / SHINES), (beat.value || 0) * 0.3, 0.05));
        flash.value *= Math.exp(-dt / FLASHES);

        // The bare wall is looked at for a few beats, and then masked again.
        const dropped = since < Infinity;
        if (dropped && !laidAt) {
          if (onBeat) counted++;
          if (since > BARE[1] || (since > BARE[0] && counted >= BARE_BEATS)) laidAt = since;
        }
        const off = dropped && !laidAt;
        ripped.value = off ? since : -1;
        // The drips lie under the tape and the lettering on it, which goes with the strip it is on,
        // just as that comes away.
        let n = stick(tape, show(tape, 0, BEAD), shown, stands, dropped && laidAt ? Math.min(1, (since - laidAt) / LAYS) : 1);
        if (!off || since < APART * FOOT_GOES) for (const note of notes) tape.set(n++, note);
        tape.count(n);
        if (!renderer) return;

        [c.stops[0], c.stops[1], c.stops[2], c.background].forEach((one, i) => inks[i].set(one.value.r, one.value.g, one.value.b));
        if (size !== `${x} ${y}`) {
          size = `${x} ${y}`;
          for (const each of walls) each.setSize(x, y);
          blank.value = 1;
          moved.value = 0;
          primed = 0;
          coats = 0;
          said = 0;
          drips.length = 0;
        }
        // A new wall has a past, a coat of it a frame.
        if (primed < PRIMED) {
          const heard = Array.from({ length: BANDS }, (_, i) => madeUp(i, primed));
          moved.value += primed ? PRIMED_RISE : 0;
          spray(renderer, { levels: heard, stands: STANDS, hard: 1 });
          primed++;
          return;
        }
        if (drop.value > 0.95 && since > BARE[1] + 1) {
          drops++;
          spray(renderer, { levels: shown, stands, hard: 1, as: wordCoat(0, drops) });
          run(shown);
          // The next word is as far off as it can be.
          coats = AFTER_WORD;
          flash.value = 1;
          since = 0;
          counted = 0;
          laidAt = 0;
          return;
        }
        if (off || waited < WAITS[0] || loud < HEARD) return;
        const every = Math.max(1, Math.round(ROWS / Math.max(1, c.u.rows.value)));
        if (onBeat) skipped++;
        if (!(onBeat && skipped >= every) && waited < WAITS[1] * every) return;
        skipped = 0;
        spray(renderer, { levels: shown, stands, hard: 0.86 + 0.14 * Math.min(1, level.value || 0) });
        if (Math.max(shown[0], shown[1], shown[2]) > HEAVY) run(shown);
      },
      dispose: () => {
        for (const each of [page, booth, ears, words, ...walls]) each.dispose();
      },
    }];
  },
};
