// The wall of the `slaps` shape: stickers stuck over one another on a poster. A sticker is
// drawn afresh each frame only while it is among the newest; then it is drawn once more into
// a picture of the wall, and stays there at no cost. Beside that picture is another that says
// where the foil is and how each sticker lies, so that the light can go on moving over all of
// them. On a drop the picture is torn off, over another wall made ready behind it.
import { ClampToEdgeWrapping, LinearFilter, NoColorSpace, OrthographicCamera, RGBAFormat, RenderTarget, Scene, UnsignedByteType, Vector4 } from 'three/webgpu';
import {
  Fn, abs, atan, clamp, cos, dot, exp, float, floor, fract, fwidth, length, max, min, mix, mod, normalize, select, sin, smoothstep, sqrt, texture, uniform, uniformArray, varying, vec2, vec3, vec4,
} from 'three/tsl';
import { LAID, bell, ink, inside, over, tellable } from './label-kit.js';
import { mx_fractal_noise_float, mx_noise_float } from '../lib/noise.js';
import { createPage } from './print.js';
import { taking } from '../lib/ridge-rays.js';
import { CUT } from './slaps-prints.js';

// How many stickers are still drawn each frame, how many of the older ones are remembered for
// when the wall has to be drawn again, and how many can go into the picture at a time.
export const FRESH = 22;
export const KEPT = 240;
// Room round a sticker for its shadow, and the white border inside its edge, in heights.
const ROOM = 0.045;
const BORDER = 0.0052;
// How many of the last slaps shake their neighbours, how far off, in heights, and for how long,
// in seconds.
const SLAPS = 4;
const SHAKES = 0.3;
const SHAKEN = 0.22;
// How soon a sticker is down, and how soon it has stopped giving, in seconds.
const LANDS = 0.035;
const GIVES = 0.09;
// How wide the flap of the torn-off wall is where it folds back, in heights.
const FLAP = 0.42;

// `prints` and `strips` are what print/slaps-prints.js draws; `lamp` is where the light stands
// (vec2, in heights) and `shine` how strong it is; `quiet` is how far the wall is dimmed.
export function createWall(c, { prints, strips, lamp, shine, quiet }) {
  const page = createPage(c);
  const fine = page.px.div(c.pixelRatio);
  const clock = uniform(0);
  const torn = uniform(-1);
  const poster = uniform(1);
  const slaps = Array.from({ length: SLAPS }, () => new Vector4(0, 0, -99, 0));
  const shaken = uniformArray(slaps, 'vec4');
  const paper = vec3(0.9, 0.895, 0.88);
  const black = mix(mix(c.background, vec3(0), 0.35), c.ink.mul(0.1), c.light);
  // A gradient as black as the ink is given greys in its place, or nothing printed on it shows.
  const stops = c.stops.map((stop, i) => tellable(stop, black, paper.mul([0.5, 0.86, 0.26][i])));
  const colours = [paper, ...stops, black];
  const pick = (n) => colours.reduce((so, one, i) => (i ? select(n.greaterThan(i - 0.5), one, so) : one), null);

  // Foil: a lattice of small facets, each scored at an angle of its own, so that they catch
  // the lamp one after another, over a spectrum that spreads out from under it.
  const foil = (p, lie) => {
    const grid = vec2(p.x.add(p.y), p.x.sub(p.y)).mul(105).toVar();
    const cell = floor(grid).toVar();
    const half = select(fract(grid.x).add(fract(grid.y)).greaterThan(1), 0.5, 0);
    const score = fract(sin(dot(cell, vec2(12.9898, 78.233)).add(half.mul(37))).mul(4375.85)).toVar();
    const from = p.sub(lamp).toVar();
    const off = length(from);
    const angle = atan(from.y, from.x);
    const t = off.mul(1.9).add(cos(angle.mul(2).add(lie.mul(6.283))).mul(0.28)).add(score.mul(0.16)).add(lie);
    const hue = cos(vec3(0, 2.1, 4.2).add(t.mul(6.283))).mul(0.5).add(0.5);
    const silver = mix(0.22, 0.66, score).add(p.y.mul(0.25));
    const glint = max(cos(angle.mul(3).add(score.mul(6.283)).add(off.mul(9))), 0).pow(18).mul(exp(off.mul(-1.2)));
    const base = mix(vec3(silver), hue.mul(hue).mul(mix(0.75, 1.2, score)), 0.62);
    return base.add(glint.mul(shine.mul(1.3).add(0.45))).add(mix(hue, vec3(1), 0.6).mul(exp(off.mul(off).mul(-7))).mul(shine.mul(0.8).add(0.12)));
  };
  // What a colour on the wall looks like in the lamp's light. `data` is how much foil there is,
  // how the sticker lies and how glossy it is; each catches the passing light a little apart.
  const lit = (colour, data, p) => {
    const across = p.x.sub(lamp.x).add(p.y.mul(0.45)).add(data.g.sub(0.5).mul(0.5));
    const bar = bell(across.div(0.05)).add(bell(across.sub(0.12).div(0.014)).mul(0.6));
    const shown = mix(colour, foil(p, data.g), data.r);
    const grey = dot(shown, vec3(0.3, 0.6, 0.1));
    return mix(shown, vec3(grey), quiet.mul(0.2)).mul(quiet.mul(-0.5).add(1)).add(bar.mul(data.b).mul(shine.mul(0.32).add(0.07)));
  };

  // The distance to a sticker's edge, by the number of its cut. Kept as one function, because
  // every sticker asks four times over and it would be written out afresh for each.
  const edgeOf = Fn(([p, half, cut, seed]) => {
    const small = min(half.x, half.y).toVar();
    const q = abs(p).sub(half).toVar();
    const box = max(q.x, q.y).toVar();
    const rounded = (r) => length(max(q.add(r), 0)).add(min(max(q.x, q.y).add(r), 0)).sub(r);
    const round = length(p).toVar();
    const plate = max(box, q.x.add(q.y).add(small.mul(0.34)).mul(Math.SQRT1_2));
    const hexagon = max(abs(p.y).sub(half.y), abs(p.x).mul(0.866).add(abs(p.y).mul(0.5)).sub(half.y));
    const burst = round.sub(small.mul(abs(fract(atan(p.y, p.x).mul(20 / (Math.PI * 2))).sub(0.5)).mul(0.17).add(0.9)));
    const tag = max(max(rounded(0.006), abs(p.y).sub(p.x.add(half.x).add(half.y.mul(0.45))).mul(Math.SQRT1_2)), half.y.mul(0.13).sub(length(p.add(vec2(half.x.sub(half.y.mul(0.46)), 0)))));
    const teeth = abs(fract(p.y.div(0.011)).sub(0.5)).mul(0.011);
    const tape = max(box, q.x.add(teeth));
    const ragged = mx_noise_float(vec3(p.x.mul(30), seed.mul(40), 0.5)).mul(0.008).add(mx_noise_float(vec3(p.x.mul(130), seed.mul(40), 7.5)).mul(0.0022));
    const tear = max(box, abs(p.y.add(p.x.mul(seed.sub(0.5)).mul(0.12))).sub(half.y.mul(0.84)).add(ragged));
    const triangle = max(p.y.negate().sub(half.y), abs(p.x).mul(0.868).add(p.y.mul(0.496)).sub(half.y.mul(0.496)));
    const bitten = vec2(abs(fract(p.x.div(0.0105)).sub(0.5)), abs(fract(p.y.div(0.0105)).sub(0.5))).mul(0.0105);
    const stamp = max(box, max(float(0.0032).sub(length(vec2(bitten.x, q.y))), float(0.0032).sub(length(vec2(q.x, bitten.y)))));
    const ticket = max(rounded(0.004), half.y.mul(0.2).sub(length(vec2(q.x, p.y))));
    const by = {
      plate, card: rounded(0.012), disc: round.sub(small), hexagon, burst, tag, tape, torn: tear, triangle: max(triangle, abs(p.x).sub(half.x.mul(0.93))), stamp, pill: rounded(small), ticket,
    };
    return Object.entries(CUT).reduce((so, [name, n]) => (n ? select(cut.greaterThan(n - 0.5), by[name], so) : by[name]), null);
  }).setLayout(taking('stickerEdge', 'float', { p: 'vec2', wide: 'vec2', cut: 'float', seed: 'float' }));

  // A sticker's marks: a = its print's place on the sheet of them, b = [its colours: the face
  // and three inks, base 8, the smallest first; its cut + 16 if foil + 32 * how worn (0 to 3);
  // when it landed; a number of its own].
  const digit = (n, at) => mod(floor(n.div(8 ** at)), 8);
  // `middle` is where it is on the wall, if it is to move, and null for one that is down.
  function surface(q, middle) {
    const how = floor(q.b.y.add(0.5)).toVar();
    const cut = mod(how, 16).toVar();
    const foiled = mod(floor(how.div(16)), 2);
    const wear = floor(how.div(32)).div(3).toVar();
    const inks = floor(q.b.x.add(0.5)).toVar();
    const seed = q.b.w;
    const half = q.size.mul(0.5).sub(ROOM).toVar();
    const age = !middle ? float(9) : max(clock.sub(q.b.z), 0);
    const p = q.from.toVar();
    const d = edgeOf(p, half, cut, seed).toVar();

    // One corner has come away and folds back on itself; more, for a moment, when something
    // is slapped down beside it.
    const flutter = !middle ? float(0) : slaps.map((_, i) => {
      const one = shaken.element(i);
      const since = clock.sub(one.z);
      return exp(length(one.xy.sub(middle)).div(-SHAKES)).mul(exp(since.div(-SHAKEN))).mul(abs(sin(since.mul(34)))).mul(one.w);
    }).reduce((a, b) => a.add(b));
    const lean = normalize(vec2(select(fract(seed.mul(7)).greaterThan(0.4), 1, -1), select(fract(seed.mul(13)).greaterThan(0.5), 0.8, -0.8)));
    const small = min(half.x, half.y);
    const reach = select(cut.greaterThan(1.5).and(cut.lessThan(4.5)), small, dot(half, abs(lean)));
    const loose = small.mul(max(fract(seed.mul(3)).sub(0.3), 0).mul(0.62).add(flutter.mul(0.55))).toVar();
    const past = dot(p, lean).sub(reach.sub(loose)).toVar();
    const back = edgeOf(p.sub(lean.mul(past.mul(2))), half, cut, seed);
    const flap = inside(back, fine).mul(inside(past, fine)).mul(select(loose.greaterThan(0.001), 1, 0)).toVar();
    const kept = inside(past, fine);

    // Scratched and rubbed: gone in places down to what is under it, with a rim of bare paper.
    const rub = mx_fractal_noise_float(vec3(p.x.mul(16), p.y.mul(16), seed.mul(50)), 3).add(mx_noise_float(vec3(p.x.add(p.y.mul(0.4)).mul(9), p.y.mul(150), seed.mul(20))).mul(0.32)).toVar();
    const gone = wear.mul(0.5).sub(0.6).add(rub).toVar();
    const holes = smoothstep(0.02, 0.05, gone).mul(select(wear.greaterThan(0.1), 1, 0)).toVar();
    const bared = smoothstep(-0.06, -0.03, gone).mul(select(wear.greaterThan(0.1), 1, 0)).toVar();
    const body = inside(d, fine).mul(kept).mul(holes.oneMinus()).toVar();

    // The shadow snaps shut as the sticker comes down, and stands a little under loose corners.
    const high = exp(age.div(-LANDS)).toVar();
    const soft = high.mul(0.03).add(0.0065);
    const cast = edgeOf(p.sub(vec2(0.0026, -0.0042).sub(vec2(-0.02, 0.03).mul(high))), half, cut, seed);
    const shade = smoothstep(soft.mul(-0.6), soft, cast).oneMinus().mul(0.52);

    // What is printed on it, over the whole of its face.
    const art = texture(prints.texture, mix(q.a.xy, q.a.zw, p.div(half.mul(2)).add(0.5))).toVar();
    const amounts = max(art.r.add(art.g).add(art.b), 1e-3);
    const inked = pick(digit(inks, 1)).mul(art.r).add(pick(digit(inks, 2)).mul(art.g)).add(pick(digit(inks, 3)).mul(art.b)).div(amounts);
    const border = select(cut.greaterThan(5.5).and(cut.lessThan(7.5)), 0, BORDER);
    const onFace = inside(d.add(border), fine).toVar();
    const printed = art.a.mul(onFace).toVar();
    const face = mix(paper, pick(digit(inks, 0)), onFace);
    const whole = mix(face, inked, printed);
    const rim = inside(abs(d.add(page.px.mul(0.8))).sub(page.px.mul(0.8)), fine).mul(0.16);
    const worn = mix(whole.mul(rim.oneMinus()), paper.mul(rub.mul(0.12).add(0.86)), bared);
    const under = paper.mul(mix(0.36, 0.98, smoothstep(0, loose.mul(0.75).add(0.0015), past.negate())));
    // Where the flap's shadow falls on the sticker itself.
    const fold = smoothstep(-0.002, 0.012, back).oneMinus().mul(inside(past, fine)).mul(flap.oneMinus()).mul(select(loose.greaterThan(0.001), 0.34, 0));
    const colour = over(over(over(ink(vec3(0), shade.mul(holes.mul(0.7).oneMinus())), ink(worn, body)), ink(vec3(0), fold.mul(body))), ink(under, flap));

    const shiny = foiled.mul(onFace).mul(printed.oneMinus()).mul(bared.oneMinus());
    const plain = select(cut.greaterThan(5.5).and(cut.lessThan(7.5)), 0.2, 1).mul(bared.oneMinus());
    const cover = max(body, flap);
    const data = vec4(vec3(shiny, seed, plain).mul(mix(vec3(1), vec3(0, 1, 0.3), flap)).mul(cover), cover);
    return { colour, data };
  }

  // The newest, on the screen, lit as they are drawn.
  let middle = null;
  let spun = null;
  const fresh = page.marks(FRESH, {
    order: 1, material: LAID,
    move: (m) => {
      const age = max(clock.sub(m.b.z), 0);
      middle = varying(m.at);
      spun = varying(m.turn);
      // It is first seen large and near, and is down two frames on; then it gives a little.
      const near = exp(age.div(-LANDS)).mul(0.34);
      const give = exp(age.div(-GIVES)).mul(sin(age.mul(46))).mul(0.09);
      return { size: m.size.mul(near.add(1)).mul(vec2(give.add(1), give.oneMinus())) };
    },
    colour: (q) => {
      const { colour, data } = surface(q, middle);
      const [s, k] = [sin(spun), cos(spun)];
      const p = middle.add(vec2(q.from.x.mul(k).sub(q.from.y.mul(s)), q.from.x.mul(s).add(q.from.y.mul(k))));
      const whole = lit(colour.rgb.div(max(colour.a, 1e-3)), data.div(max(data.a, 1e-3)), p);
      return ink(mix(whole, vec3(0), smoothstep(0, 0.02, data.a).oneMinus()), colour.a);
    },
  });

  // ---- the picture of the wall ------------------------------------------------------------

  const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const target = () => {
    const made = new RenderTarget(4, 4, { type: UnsignedByteType, format: RGBAFormat, depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter });
    made.texture.colorSpace = NoColorSpace;
    made.texture.generateMipmaps = false;
    made.texture.wrapS = ClampToEdgeWrapping;
    made.texture.wrapT = ClampToEdgeWrapping;
    return made;
  };
  // Two walls, the one that shows and the one a drop uncovers, each a picture of its colours,
  // kept as their square roots so that eight bits will do, and one of how it takes the light.
  const walls = [0, 1].map(() => ({ colour: target(), data: target() }));
  let front = 0;
  const swapped = uniform(0);

  // The poster under the stickers: huge lettering in rows, on a colour that changes with
  // each drop: 0 the dark one, 1 to 3 the palette's.
  const [foot, head] = strips.strip('words');
  const posted = (p) => {
    const tall = 0.31;
    const row = floor(p.y.add(0.5).div(tall)).toVar();
    const v = fract(p.y.add(0.5).div(tall)).toVar();
    const u = p.x.div(tall * (2048 / 288)).add(row.mul(0.37)).add(0.1);
    const sample = texture(strips.texture, vec2(u, mix(foot, head, v))).a;
    const crisp = smoothstep(fwidth(sample).mul(-0.7).add(0.5), fwidth(sample).mul(0.7).add(0.5), sample);
    const ground = select(poster.lessThan(0.5), black, select(poster.lessThan(1.5), stops[1], select(poster.lessThan(2.5), stops[0], stops[2])));
    const type = select(poster.lessThan(0.5), mix(black, stops[2], 0.13), black);
    const wear = mx_fractal_noise_float(vec3(p.mul(9), poster.mul(3)), 3).mul(0.09).add(0.95);
    const crease = exp(abs(mx_noise_float(vec3(p.mul(2.2), poster.add(9)))).mul(-60)).mul(0.14);
    return mix(ground, type, crisp).mul(wear).add(crease.mul(select(poster.lessThan(0.5), 0.2, 1)));
  };
  const scenes = ['colour', 'data'].map((which) => {
    const scene = new Scene();
    const ground = page.sheet((p) => (which === 'colour' ? vec4(sqrt(max(posted(p), 0)), 1) : vec4(0, 0.5, 0.12, 1)), { order: 0 });
    const stuck = page.marks(KEPT, {
      material: LAID,
      colour: (q) => {
        const { colour, data } = surface(q, null);
        return which === 'colour' ? ink(sqrt(max(colour.rgb.div(max(colour.a, 1e-3)), 0)), colour.a) : data;
      },
    });
    stuck.mesh.renderOrder = 1;
    scene.add(ground, stuck.mesh);
    return { which, scene, ground, stuck };
  });

  function draw(renderer, wall, stickers, afresh) {
    const before = renderer.getRenderTarget();
    const mrt = renderer.getMRT();
    const clears = renderer.autoClear;
    renderer.setMRT(null);
    renderer.autoClear = afresh;
    for (const { which, scene, ground, stuck } of scenes) {
      ground.visible = afresh;
      stickers.forEach((one, i) => stuck.set(i, one));
      stuck.count(stickers.length);
      renderer.setRenderTarget(wall[which]);
      renderer.render(scene, camera);
    }
    renderer.setRenderTarget(before);
    renderer.autoClear = clears;
    renderer.setMRT(mrt);
  }

  const uvOf = (p) => vec2(p.x.div(page.aspect).add(0.5), float(0.5).sub(p.y));
  const seen = (which, first, p) => {
    const uv = uvOf(p);
    const [a, b] = [texture(walls[0][which].texture, uv), texture(walls[1][which].texture, uv)];
    return first ? mix(a, b, swapped) : mix(b, a, swapped);
  };
  const colourAt = (first, p) => {
    const kept = seen('colour', first, p).rgb;
    return lit(kept.mul(kept), seen('data', first, p).rgb, p);
  };

  // The wall as it shows, and while it is being torn off, from the top right to the bottom
  // left, the sheet still up, its flap folded back over it, and what it uncovers.
  const across = normalize(vec2(-0.86, -0.5));
  const far = page.aspect.mul(0.43).add(0.25);
  const sheet = page.sheet((p) => {
    const s = dot(p, across).add(far).toVar();
    const along = dot(p, vec2(across.y.negate(), across.x)).toVar();
    const jag = mx_noise_float(vec3(along.mul(5), 3.3, 0.5)).mul(0.07).add(mx_noise_float(vec3(along.mul(34), 8.1, 2.5)).mul(0.014));
    const line = torn.mul(far.mul(2).add(FLAP + 0.3)).sub(0.1).toVar();
    const up = s.sub(line).toVar();
    const rolled = clamp(line.mul(0.5), 0, FLAP).toVar();
    const end = up.sub(rolled).add(jag).toVar();
    const on = select(torn.greaterThan(-0.5), 1, 0);
    // Still up, or bare.
    const old = colourAt(true, p).mul(mix(1, smoothstep(-0.02, 0.16, end).mul(0.55).add(0.45), on));
    const under = seen('colour', false, p).rgb;
    const uncovered = lit(under.mul(under), seen('data', false, p).rgb, p).mul(smoothstep(-0.22, 0, up).oneMinus().mul(0.75).add(0.25));
    // The back of the sheet: paper, with a ghost of the print and the sheen of the bend.
    const round = clamp(up.div(max(rolled, 0.01)), 0, 1);
    const ghost = seen('colour', true, p.sub(across.mul(up.mul(2)))).rgb;
    const bend = sin(round.mul(2.2).add(0.25)).mul(0.62).add(0.42).add(bell(round.sub(0.3).div(0.07)).mul(0.3));
    const fibres = mx_fractal_noise_float(vec3(p.mul(vec2(60, 60)), 1.5), 2).mul(0.05).add(1);
    const reverse = paper.mul(mix(vec3(1), ghost, 0.14)).mul(bend).mul(fibres);
    const rim = smoothstep(-0.016, -0.004, end);
    const flap = mix(reverse, paper.mul(1.12), rim);
    const whole = mix(old, mix(flap, uncovered, inside(up, fine)), inside(end, fine));
    return mix(old, whole, on);
  }, { order: 0 });

  // ---- what is kept in ordinary code --------------------------------------------------------

  // Stickers on the front wall, the oldest first; the last FRESH of them are not in the
  // picture yet. `size` is the canvas's as it was last drawn for.
  let stuck = [];
  let drawn = 0;
  let stale = true;
  let next = null;
  const size = [0, 0];
  let slapped = 0;

  const mark = (one) => ({ ...one, w: one.w + ROOM * 2, h: one.h + ROOM * 2 });

  return {
    group: [sheet, fresh.mesh], foil, black, paper, stops, clock,
    get tearing() { return torn.value >= 0; },
    // Starts again with these stickers on the first poster.
    begin(stickers) {
      stuck = stickers.map(mark);
      drawn = 0;
      stale = true;
    },
    slap(one, strength) {
      stuck.push(mark({ ...one, b: [one.b[0], one.b[1], clock.value, one.b[3]] }));
      if (stuck.length > KEPT + FRESH) {
        const spare = stuck.length - KEPT - FRESH;
        // Only those already in the picture can be forgotten.
        const lost = Math.min(spare, drawn);
        stuck.splice(0, lost);
        drawn -= lost;
      }
      slaps[slapped++ % SLAPS].set(one.x, one.y, clock.value, strength);
    },
    // Tears the front wall off, over a poster with `stickers` on it.
    tear(stickers) {
      if (torn.value >= 0) return;
      next = stickers.map(mark);
      torn.value = 0;
    },
    // `share` is how far the tear has got, 0 to 1; at 1 the new wall is the wall.
    tornTo(share) {
      torn.value = share;
      if (share < 1) return;
      torn.value = -1;
      front = 1 - front;
      swapped.value = front;
    },
    frame(renderer, dt) {
      clock.value += dt;
      const { x, y } = c.resolution.value;
      if (size[0] !== x || size[1] !== y) {
        [size[0], size[1]] = [x, y];
        for (const wall of walls) for (const one of [wall.colour, wall.data]) one.setSize(Math.max(1, x), Math.max(1, y));
        stale = true;
      }
      if (!renderer) return;
      if (stale) {
        stale = false;
        // A tear under way when the window changes size is over at once.
        if (torn.value >= 0) this.tornTo(1);
        drawn = Math.max(0, stuck.length - FRESH);
        draw(renderer, walls[front], stuck.slice(0, drawn), true);
      }
      if (next) {
        // Everything is stuck fast to the sheet that comes off, and the wall behind made.
        draw(renderer, walls[front], stuck.slice(drawn), false);
        poster.value = (poster.value + 1) % 4;
        draw(renderer, walls[1 - front], next, true);
        stuck = next;
        drawn = stuck.length;
        next = null;
      }
      if (stuck.length - drawn > FRESH) {
        const upTo = stuck.length - FRESH;
        draw(renderer, walls[front], stuck.slice(drawn, upTo), false);
        drawn = upTo;
      }
      stuck.slice(drawn).forEach((one, i) => fresh.set(i, one));
      fresh.count(stuck.length - drawn);
    },
    dispose() {
      page.dispose();
      for (const wall of walls) for (const one of [wall.colour, wall.data]) one.dispose();
    },
  };
}
