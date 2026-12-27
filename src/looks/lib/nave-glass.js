// The glass of the rose window (see nave-plan.js for its drawing), and the window as a lamp.
//
// `glaze` draws the glass once: every petal glazed as stained glass is, a medallion to each
// row of panes on a diapered ground, inside a border of small bright pieces, all of it leaded,
// streaked, bubbled and painted over in dark line, with the stone's bars left black. That
// picture only changes with the palette.
//
// Each frame the picture is lit from behind by the music and kept, small and with all its
// blurred copies (its mipmaps), as `shining`: what the window gives off this very frame. It
// is a spectrum in rings: each petal is a band of the sound, its panes lit from the eye out
// to the band's level; the small lights between the petals hold the band's last peak, and the
// eye beats with the kick. The window's glow and its mirror images are read from that picture.
//
// What it throws is read from another, `cast`. Glass in pieces this small mixes to one mauve a
// little way off, so each petal is glazed round a colour of its own, and in `cast` the whole
// petal is mostly that colour: its beam stays ruby, or gold, all the way down the nave.
import { HalfFloatType, LinearFilter, LinearMipmapLinearFilter, MeshBasicNodeMaterial, NoColorSpace, QuadMesh, RenderTarget, UnsignedByteType, Vector4 } from 'three/webgpu';
import { Fn, If, abs, atan, clamp, cos, exp, float, floor, fract, int, length, max, min, mix, mod, select, sin, smoothstep, sqrt, step, texture, uniform, uniformArray, uv, vec2, vec3, vec4 } from 'three/tsl';
import { hash21 } from './backdrop-kit.js';
import { BANDS, CLIMB, EYE, INNER, OUTER, PANES, READ, RIM, RING, bandsOf, climbOf } from './nave-plan.js';
import { mx_noise_float } from './noise.js';

// How far past the glass's edge the pictures reach, as a share of its radius: a dark margin
// that keeps the blurred copies from smearing the edge.
export const MARGIN = 1.12;
// The size of the drawn glass and of the picture of it lit, in texels.
const DRAWN = 2048;
const LIT = 512;
// The size of the picture of what it throws, which is never seen but blurred.
export const THROWS = 256;
// How much of a petal's ground is glass of its own colour, and how much of the light it throws.
const KEYED = 0.5;
const CASTS = 0.82;
// Glass of the window's own, whatever the palette: the deep blue and the ruby that old glass
// is known for, and a white with a little green in it. As the light they let through.
const COBALT = [0.012, 0.055, 0.62];
const RUBY = [0.62, 0.006, 0.022];
const HORN = [0.86, 0.9, 0.66];
// The yellow that silver painted on the glass is fired to.
const STAIN = [0.95, 0.5, 0.045];
const VIOLET = [0.3, 0.03, 0.72];
// What goes in with the palette's own by day: light palettes keep to a few dark colours close to
// each other, and beams of those alone would all be one.
const NOON = [[0.02, 0.4, 0.5], [0.04, 0.22, 0.9], [0.4, 0.06, 0.8]];
const NOON_SHARE = 0.75;
// What the palette's three colours are replaced by where they have none of their own (black).
const SPARE = [[0.02, 0.42, 0.46], [0.92, 0.5, 0.06], [0.78, 0.1, 0.02]];

// How brightly the panes are lit from behind: with nothing playing, by night and by day; and
// at the most the music adds. The front of a petal's light is brighter by `TIP`.
const REST = [0.2, 0.42];
// The same for the light it throws, over that: the whole rose is to be made out on the floor.
const CAST_REST = [0.12, 0.2];
const GLOW = [2.5, 2.3];
const TIP = 1.5;
// How quickly a pane goes dark once its band falls, in seconds, how long a peak hangs in the
// small lights, and how quickly the eye's beat dies away. All light up at once.
// The ridge stands many bands up at once. The window keeps more between its quiet and its loud
// ones, so that its petals still stand apart: a band's level is raised to this power for it.
const PICKS = 2;
const PANE_FALLS = 0.13;
const PEAK_HANGS = 0.35;
const PEAK_FALLS = 0.5;
const EYE_FALLS = 0.16;
// Lightning behind the whole window on a drop: how bright, how fast it goes, and the least
// time between one flash and the next, in seconds.
const BOLT = 4;
const BOLT_FALLS = 0.3;
const BOLT_APART = 1.6;

const TURN = Math.PI * 2;

// Where on the pictures a point of the window is, given in shares of its radius from its
// middle, and back.
export const onGlass = (p) => p.div(2 * MARGIN).add(0.5);

export function createRose({ stops, light: day, signals, ridge }) {
  // Each band's climb, its peak, how loud it is, and nothing.
  const bands = uniformArray(Array.from({ length: BANDS }, () => new Vector4()), 'vec4');
  const eyeBeat = uniform(0);
  const bolt = uniform(0);
  const target = (size, type, minFilter) => {
    const made = new RenderTarget(size, size, { type, depthBuffer: false, generateMipmaps: true, magFilter: LinearFilter, minFilter, colorSpace: NoColorSpace });
    made.texture.anisotropy = 4;
    return made;
  };
  const drawn = target(DRAWN, UnsignedByteType, LinearMipmapLinearFilter);
  const shining = target(LIT, HalfFloatType, LinearMipmapLinearFilter);
  const cast = target(THROWS, HalfFloatType, LinearMipmapLinearFilter);

  // ---- the drawing ---------------------------------------------------------------------

  // Which petal the point `p` is in and where: `a` along it, out from the middle, `b` across
  // it, `turn` the petal's number counted from the top, `edge` how far in from its side, and
  // `inner` whether it is one of the inner ones.
  const petalAt = (p) => {
    const r = length(p).max(1e-4).toVar();
    const angle = atan(p.x, p.y).toVar();
    const inner = r.lessThan(RING.at).toVar();
    const wide = select(inner, float(TURN / INNER.count), float(TURN / OUTER.count)).toVar();
    const turn = select(inner, floor(angle.div(wide).add(0.5)), floor(angle.div(wide))).toVar();
    const off = angle.sub(select(inner, turn, turn.add(0.5)).mul(wide)).toVar();
    return { r, angle, inner, turn, wide, off, a: r.mul(cos(off)).toVar(), b: r.mul(sin(off)).toVar(), edge: r.mul(sin(wide.mul(0.5).sub(abs(off)))).toVar() };
  };
  // A petal's rows of panes: how long one is, and which one `a` is in.
  const rowOf = ({ inner, a }) => {
    const foot = select(inner, float(INNER.foot), float(OUTER.foot));
    const long = select(inner, float((INNER.head + INNER.round - INNER.foot) / PANES.inner), float((OUTER.head + OUTER.round - OUTER.foot) / PANES.outer));
    const at = a.sub(foot).div(long).toVar();
    return { long, at, row: floor(at).toVar() };
  };
  // How far from the middle of the nearest of the small lights between the heads, and its size.
  const betweenAt = ({ r, angle, inner }) => {
    const gap = select(inner, float(TURN / INNER.count), float(TURN / OUTER.count));
    const half = select(inner, float(0.5), float(0));
    const near = floor(angle.div(gap).sub(half).add(0.5)).add(half).mul(gap);
    const off = angle.sub(near);
    const at = select(inner, float(INNER.between.at), float(OUTER.between.at));
    return { d: length(vec2(r.mul(cos(off)).sub(at), r.mul(sin(off)))), size: select(inner, float(INNER.between.radius), float(OUTER.between.radius)), near };
  };

  const pure = (stop, i) => {
    const most = max(stop.r, max(stop.g, stop.b)).toVar();
    // The palette's colour as glass: the same hue, deeper.
    const deep = stop.div(most.max(1e-3)).pow(vec3(1.75));
    return mix(vec3(...SPARE[i]), deep.mul(0.92), smoothstep(0.02, 0.1, most));
  };

  // The colour a petal is glazed round: the window's own glass and the palette's by turns, so
  // that no two neighbours are alike, and the same up either side.
  const keyOf = ({ inner, turn }) => {
    const own = stops.map(pure).map((colour, i) => mix(colour, vec3(...NOON[i]), day.mul(NOON_SHARE)));
    const order = [vec3(...COBALT), vec3(...RUBY), own[0], vec3(...STAIN), vec3(...VIOLET), own[1], vec3(...RUBY), vec3(...COBALT), vec3(...STAIN), own[2]];
    const count = select(inner, abs(turn).add(3), select(turn.lessThan(0), turn.negate().sub(1), turn)).toVar();
    const at = mod(count, order.length).toVar();
    return order.slice(1).reduce((c, next, i) => mix(c, next, step(i + 0.5, at)), order[0]);
  };

  const glaze = Fn(() => {
    const p = uv().sub(0.5).mul(2 * MARGIN).toVar();
    const petal = petalAt(p);
    const { r, inner, turn, a, b, edge, angle } = petal;
    const px = float((2 * MARGIN) / DRAWN);
    const line = (d, half) => smoothstep(half, float(half).add(px.mul(1.4)), abs(d)).oneMinus();
    const own = stops.map(pure);
    const cobalt = vec3(...COBALT);
    const ruby = vec3(...RUBY);
    const horn = vec3(...HORN);
    const stain = vec3(...STAIN);
    const even = mod(turn.add(64), 2).toVar();
    const colour = vec3(0).toVar();
    // Lead, and dark paint, 0 to 1.
    const lead = float(0).toVar();
    const paint = float(0).toVar();
    // The stone's bars, 1 where the light comes through.
    const bar = select(inner, float(INNER.bar), float(OUTER.bar));
    const open = float(0).toVar();
    const headAt = select(inner, float(INNER.head), float(OUTER.head));
    const headRound = select(inner, float(INNER.round), float(OUTER.round));
    const { long, at, row } = rowOf(petal);
    const fromHead = vec2(a.sub(headAt), b).toVar();

    // A petal: straight sided to its head, and the head cut in three leaves.
    const lobe = (turned) => length(fromHead.sub(vec2(Math.cos(turned), Math.sin(turned)).mul(headRound.mul(0.5)))).sub(headRound.mul(0.47).sub(bar.mul(0.5)));
    const leaves = min(lobe(0), min(lobe(1.62), lobe(-1.62)), length(fromHead).sub(headRound.mul(0.42)));
    const inHead = select(a.greaterThan(headAt.sub(headRound.mul(0.05))), leaves, bar.sub(edge)).toVar();
    const foot = select(inner, float(INNER.foot), float(OUTER.foot));
    const inside = smoothstep(px.negate(), px, inHead).oneMinus().mul(step(foot, a)).toVar();
    // Its border, of short pieces; then a medallion to each row on a diaper of small squares.
    const side = min(edge.sub(bar), select(a.greaterThan(headAt), inHead.negate(), float(1))).toVar();
    const strip = select(inner, float(0.0125), float(0.012));
    const piece = floor(a.div(0.0165)).toVar();
    const inRow = vec2(at.sub(row).sub(0.5).mul(long), b).toVar();
    const wide = r.mul(sin(petal.wide.mul(0.5))).sub(bar).sub(strip).toVar();
    const size = min(long.mul(0.47), wide.mul(0.9)).toVar();
    const off = length(inRow).toVar();
    const lozenge = abs(inRow.x).add(abs(inRow.y)).toVar();
    const round = mod(row.add(even), 2).toVar();
    const shape = mix(lozenge.mul(0.86), off, round).toVar();
    const cell = vec2(a.add(b), a.sub(b)).div(0.0235).toVar();
    const chance = hash21(floor(cell).add(vec2(turn.abs().mul(0), row.mul(3)))).toVar();
    const ground = mix(cobalt, mix(ruby, own[0].mul(0.6), 0.12), select(inner, float(0), even)).toVar();
    const spot = mix(ruby, cobalt, select(inner, float(0), even)).toVar();
    const key = keyOf(petal).toVar();
    ground.assign(mix(ground, key, KEYED));
    colour.assign(ground.mul(chance.mul(0.8).add(0.6)));
    // A small bright stud where the squares meet.
    const stud = length(fract(cell.add(0.5)).sub(0.5));
    colour.assign(mix(colour, mix(stain, horn, 0.3), smoothstep(0.14, 0.2, stud).oneMinus().mul(0.85)));
    lead.assign(max(line(fract(cell.x).sub(0.5).abs().sub(0.5).mul(0.0235), 0.0009), line(fract(cell.y).sub(0.5).abs().sub(0.5).mul(0.0235), 0.0009)).mul(0.9));
    If(shape.lessThan(size), () => {
      const ring = shape.div(size).toVar();
      const inmost = mix(own[2], own[1], round).toVar();
      colour.assign(select(ring.greaterThan(0.86), horn.mul(0.8), select(ring.greaterThan(0.5), mix(spot, own[0], mod(row, 2).mul(0.75)), inmost)));
      // Leaves painted in the medallion, and rays round them.
      const about = atan(inRow.y, inRow.x);
      const petals = abs(sin(about.mul(4))).mul(0.17).add(0.19);
      paint.assign(line(ring.sub(petals), 0.022).mul(0.85));
      paint.assign(max(paint, smoothstep(0.75, 0.95, sin(about.mul(16))).mul(step(0.58, ring)).mul(step(ring, 0.8)).mul(0.6)));
      lead.assign(max(line(ring.sub(0.5).mul(size), 0.0013), line(ring.sub(0.86).mul(size), 0.001)));
    });
    lead.assign(max(lead, line(shape.sub(size), 0.0017)));
    lead.assign(max(lead, line(at.sub(floor(at.add(0.5))).mul(long), 0.0014).mul(step(size, shape))));
    If(side.lessThan(strip), () => {
      const pick = mod(piece.add(200), 4).toVar();
      colour.assign(select(pick.lessThan(0.5), stain, select(pick.lessThan(1.5), ground, select(pick.lessThan(2.5), horn.mul(0.75), spot))));
      paint.assign(0);
      lead.assign(line(fract(a.div(0.0165)).sub(0.5).abs().sub(0.5).mul(0.0165), 0.0009));
    });
    lead.assign(max(lead, line(side.sub(strip), 0.0013)));
    open.assign(inside);

    // The small lights between the heads.
    const between = betweenAt(petal);
    const small = between.d.sub(between.size.sub(bar.mul(0.9))).toVar();
    If(small.lessThan(0), () => {
      const share = between.d.div(between.size).toVar();
      open.assign(smoothstep(px.negate().mul(2), 0, small).oneMinus());
      colour.assign(select(share.lessThan(0.34), stain, select(inner, own[2], mix(own[2], ruby, 0.35))));
      lead.assign(line(share.sub(0.34).mul(between.size), 0.0012));
      paint.assign(0);
      // Four leaves in the outer ones, cut in stone.
      const q = angle.sub(between.near).toVar();
      const local = vec2(r.mul(cos(q)).sub(OUTER.between.at), r.mul(sin(q))).toVar();
      const leaf = (x, y) => length(local.sub(vec2(x, y).mul(0.0175))).sub(0.0155);
      const cut = min(min(leaf(1, 0), leaf(-1, 0)), min(leaf(0, 1), min(leaf(0, -1), length(local).sub(0.012))));
      open.mulAssign(select(inner, float(1), smoothstep(px.negate(), px, cut).oneMinus()));
    });
    // Slivers of plain blue in the corners the drawing leaves.
    const corner = select(inner, a.greaterThan(INNER.head).and(length(fromHead).greaterThan(headRound.add(bar.mul(2)))), a.greaterThan(OUTER.head).and(length(fromHead).greaterThan(headRound.add(bar.mul(2))))).and(small.greaterThan(bar.mul(2.2)));
    const beyond = select(inner, r.lessThan(RING.at - RING.bar - 0.003), r.lessThan(RIM.at - RIM.bar - 0.003));
    If(corner.and(beyond), () => {
      const sliver = angle.div(TURN / 256).toVar();
      const some = hash21(vec2(floor(sliver.add(0.5)), select(inner, float(1), float(2))));
      colour.assign(mix(cobalt.mul(some.mul(0.7).add(0.3)), own[0].mul(0.5), step(0.8, some)));
      lead.assign(0);
      paint.assign(0);
      open.assign(1);
    });

    // The eye: a flower of eight leaves.
    If(r.lessThan(EYE.radius), () => {
      const eighth = floor(angle.div(TURN / 8)).add(0.5).mul(TURN / 8);
      const q = angle.sub(eighth).toVar();
      const leaf = length(vec2(r.mul(cos(q)).sub(0.068), r.mul(sin(q)))).sub(0.028).toVar();
      open.assign(smoothstep(px.negate(), px, min(leaf, r.sub(0.031))).oneMinus());
      colour.assign(select(r.lessThan(0.031), horn, select(leaf.lessThan(-0.011), stain, mix(own[2], ruby, 0.3))));
      lead.assign(max(line(leaf.add(0.011), 0.0011), line(r.sub(0.017), 0.001)));
      paint.assign(0);
    });
    // 1 inside the rim.
    const rim = smoothstep(float(RIM.at - RIM.bar).sub(px.mul(2)), RIM.at - RIM.bar, r).oneMinus();
    open.assign(clamp(open, 0, 1).mul(rim).mul(smoothstep(RING.bar, float(RING.bar).add(px.mul(2)), abs(r.sub(RING.at)))));

    // The glass itself: uneven in thickness, streaked where it was blown, with small bubbles,
    // and grime gathered along the leads.
    const streak = mx_noise_float(vec3(p.x.mul(38).add(p.y.mul(9)), p.y.mul(210), 3)).mul(0.24);
    const cloud = mx_noise_float(vec3(p.mul(34), 9)).mul(0.3).add(mx_noise_float(vec3(p.mul(95), 2)).mul(0.14));
    const bubble = smoothstep(0.55, 0.75, mx_noise_float(vec3(p.mul(330), 5))).mul(0.5);
    colour.mulAssign(streak.add(cloud).add(1).add(bubble).max(0.15));
    colour.mulAssign(paint.mul(0.93).oneMinus());
    colour.mulAssign(lead.mul(0.97).oneMinus());
    return vec4(sqrt(clamp(colour.mul(open), 0, 1)), open);
  });

  // ---- the music behind it -------------------------------------------------------------

  // How strongly the light behind the window shines through at the point `p` of it.
  const behind = Fn(([p]) => {
    const petal = petalAt(p);
    const { r, inner, angle } = petal;
    // The bands run from the foot of the window up either side to its head.
    const from = abs(angle).div(Math.PI).oneMinus();
    const band = bands.element(int(clamp(floor(from.mul(BANDS)), 0, BANDS - 1))).toVar();
    const { long, at } = rowOf(petal);
    // Each row lights in two halves, so that the climb has more steps than there are panes.
    const step2 = floor(at.mul(2)).add(0.5).mul(0.5).mul(long).add(select(inner, float(INNER.foot), float(OUTER.foot)));
    const share = step2.sub(CLIMB[0]).div(CLIMB[1] - CLIMB[0]).toVar();
    const short = band.x.sub(share).toVar();
    const on = smoothstep(-0.05, 0.02, short);
    const front = exp(short.max(0).mul(-7)).mul(TIP);
    const lit = on.mul(front.add(0.75)).mul(band.z.mul(0.7).add(0.45)).toVar();
    const between = betweenAt(petal);
    If(between.d.lessThan(between.size), () => { lit.assign(band.y.mul(band.y).mul(select(inner, float(1.5), float(2.4)))); });
    If(r.lessThan(EYE.radius), () => { lit.assign(eyeBeat.mul(3.4).add(0.12)); });
    // Whatever is behind the glass is never quite even.
    const uneven = mx_noise_float(vec3(p.mul(2.3), 1.5)).mul(0.22).add(1);
    return mix(float(REST[0]), float(REST[1]), day).add(lit.mul(mix(float(GLOW[0]), float(GLOW[1]), day))).mul(uneven);
  });

  // Lightning through the glass, near white: too strong for the glass to hold its colour.
  const strike = (seen) => mix(vec3(0.8, 0.88, 1).mul(seen.a), seen.rgb.mul(seen.rgb), 0.45).mul(bolt.mul(BOLT));

  const pass = (into, node) => {
    const material = new MeshBasicNodeMaterial();
    material.fragmentNode = node;
    return { into, material, quad: new QuadMesh(material) };
  };
  const drawing = pass(drawn, glaze());
  const lighting = pass(shining, Fn(() => {
    const p = uv().sub(0.5).mul(2 * MARGIN).toVar();
    // Read at the picture's own size, one step down for each halving.
    const seen = texture(drawn.texture, uv()).level(Math.log2(DRAWN / LIT));
    return vec4(seen.rgb.mul(seen.rgb).mul(behind(p)).add(strike(seen)), 1);
  })());
  const casting = pass(cast, Fn(() => {
    const p = uv().sub(0.5).mul(2 * MARGIN).toVar();
    const seen = texture(drawn.texture, uv()).level(Math.log2(DRAWN / THROWS)).toVar();
    const petal = petalAt(p);
    const { d, size } = betweenAt(petal);
    const plain = petal.r.lessThan(EYE.radius).or(d.lessThan(size));
    const glass = seen.rgb.mul(seen.rgb);
    const colour = mix(glass.mul(1.6), keyOf(petal).mul(seen.a), select(plain, float(0), float(CASTS))).toVar();
    // By day blue has the pale stone to show against, and is thrown more strongly.
    colour.mulAssign(mix(vec3(1), vec3(0.85, 1, 1.45), day));
    // Beside it, where the stone lets light by: the shadows lightning throws.
    return vec4(colour.mul(behind(p).add(mix(float(CAST_REST[0]), float(CAST_REST[1]), day))), seen.a);
  })());

  const draw = (renderer, { into, quad }) => {
    const was = renderer.getRenderTarget();
    const mrt = renderer.getMRT();
    renderer.setMRT(null);
    renderer.setRenderTarget(into);
    quad.render(renderer);
    renderer.setRenderTarget(was);
    renderer.setMRT(mrt);
  };

  // ---- each frame ----------------------------------------------------------------------

  const levels = new Float32Array(BANDS);
  const nows = new Float32Array(BANDS);
  const peaks = Array.from({ length: BANDS }, () => ({ level: 0, since: 0 }));
  let last = null;
  let glazed = '';
  let dropWas = 0;
  let sinceBolt = BOLT_APART;

  // Lights the window by the music and draws it. Asked twice for one moment it does nothing
  // the second time.
  function shine({ seconds, dt, renderer }) {
    if (last === seconds) return;
    last = seconds;
    const step = Math.max(dt, 0);
    const row = ridge.texture.image.data;
    // The music fills this share of the row.
    const span = Math.min(ridge.u.span.value, 1) * READ;
    bandsOf(row, ridge.points, span, nows);
    for (let i = 0; i < BANDS; i++) {
      const now = Math.min(nows[i], 1.2) ** PICKS;
      levels[i] = Math.max(now, levels[i] * Math.exp(-step / PANE_FALLS));
      const peak = peaks[i];
      peak.since += step;
      if (now >= peak.level) {
        peak.level = now;
        peak.since = 0;
      } else if (peak.since > PEAK_HANGS) peak.level *= Math.exp(-step / PEAK_FALLS);
      bands.array[i].set(climbOf(levels[i]), Math.min(peak.level * 1.15, 1), Math.min(levels[i], 1), 0);
    }
    eyeBeat.value = Math.max(signals.beat.value, eyeBeat.value * Math.exp(-step / EYE_FALLS));
    sinceBolt += step;
    const drop = signals.drop.value;
    if (drop > 0.6 && dropWas <= 0.6 && sinceBolt >= BOLT_APART) {
      bolt.value = 1;
      sinceBolt = 0;
    } else bolt.value *= Math.exp(-step / BOLT_FALLS);
    dropWas = drop;
    if (!renderer) return;
    const colours = stops.map(({ value }) => value.getHexString()).join() + day.value;
    if (colours !== glazed) {
      glazed = colours;
      draw(renderer, drawing);
    }
    draw(renderer, lighting);
    draw(renderer, casting);
  }

  // Lets the pictures go. They are drawn afresh when the window is next lit.
  function rest() {
    drawn.dispose();
    shining.dispose();
    cast.dispose();
    glazed = '';
    last = null;
  }

  return { rest, drawn, shining, cast, behind, strike, bolt, eyeBeat, bands, levels, shine };
}
