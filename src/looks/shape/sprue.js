// A model kit still on its runners, thrown on a cutting mat. Molten plastic comes in along the
// top, a channel for every band with the bass at the left, each filled as high as its band is
// loud; from there it runs down through the whole frame and cools as it goes, so a gate
// further down glows with what was heard a while before. The parts hang in the order of the
// spectrum, large ones at the bass and bolts at the treble. Each is lifted by its band, and a
// hard hit snaps it off its gate: it comes up at you, tilts, catches the lamp, and shows how
// it looks painted and decalled. On a drop every part leaves the runners at once and they stand
// together as the machine they are the parts of, its lamps burning with the bands, bass at its
// feet. Two bars later it goes, and the next kit is pushed in: there are three.
import { Color, Group, SRGBColorSpace, Vector2 } from 'three/webgpu';
import {
  abs, clamp, cos, dot, float, floor, fract, int, max, min, mix, mod, select, sin, smoothstep, sqrt, step, texture, uniform, uniformArray, vec2, vec3, vec4,
} from 'three/tsl';
import { FLAT, createEars, createPage, sheetOf } from '../print/print.js';
import { LAID, ink } from '../print/label-kit.js';
import { letter } from '../print/lettering.js';
import { TAG, dress, penOn, tag } from '../print/sprue-parts.js';
import { KITS, PARTS } from '../print/sprue-kits.js';
import { FEED, RAILS, bandAt, lay } from '../print/sprue-plan.js';
import { NEARS, createCast, falloff, plastic } from '../print/sprue-cast.js';

const BANDS = 44;
// The atlas the parts of all the kits are drawn in: how wide it is in pixels, pixels to one of
// the drawing's units, and the empty room left round each for its shadow to blur into.
const WIDE = 4096;
const FINE = 2;
const PAD = 26;
// How the two runners and the mat lie, in radians, and where the clear one's middle is.
const LIES = -0.085;
const CLEAR_LIES = 0.16;
const CLEAR_AT = [0.5, -0.345];
// A picture narrower than this has everything smaller, and the clear runner at the foot.
const NARROW = 1.25;
const CLEAR_LOW = [-0.02, -0.29];
const MAT_LIES = 0.03;
// Half the thickness of a runner's bar and of a gate, in heights.
const BAR = 0.0088;
const GATE = 0.0033;
// Half a channel's thickness as a share of the way to the next.
const CHANNEL = 0.2;
// The heat loses this share of itself for each height it sinks.
const COOLS = 0.42;
// A part hops when its level comes up through HARD; for this long in seconds, this high in
// heights and this far tilted in radians, a small part quicker than a large one. It then stays
// painted for a while, and the paint takes this long to come off.
const HARD = 0.72;
const HOP = [0.36, 0.62];
const HOP_HIGH = [0.2, 0.17];
const HOP_TILT = 0.62;
const PAINTED = 1.5;
const STRIPS = 0.3;
// The peak setting at which the numbers here hold.
const FULL_AT = 0.6;
// How far a level alone lifts a part.
const LIFT = 0.055;
// The machine: seconds to come together, to stand (about two bars) and to go; and what the next
// kit takes to be pushed in, and how far behind this one it comes, in heights.
const GATHER = 0.42;
const HANG = 3.8;
const GOES = 0.75;
const COMES = 0.7;
const BEHIND = 0.12;
// How much further out from its middle a loud band pushes a stretch of the machine.
const PUSH = 0.16;
// In silence: seconds before the first part is picked up, between one and the next, and how
// long such a one stays painted.
const IDLE = 4;
const PICKS = 2.6;
const STAYS = 14;
// The most parts, and bars, gates and channels, that two kits have between them.
const MOST = 1000;
const BARS = 1100;
// How far round the colour wheel hot plastic goes from the accent, to either side.
const ROUND = 0.1;
// The second kit's plastic, a little further round the wheel towards yellow, and the third's.
const EARTH = { turn: 0.14, s: 0.3, l: 0.4 };
const OPPOSITE = { turn: 0.54, s: 0.6, l: 0.4 };
// What it glows in where the accent is a grey.
const EMBER = { h: 0.04, s: 1, l: 0.52 };
// How far off the page the machine stands, in heights, and how much smaller it is made for that.
const HANGS = 0.1;
const FARTHER = 1 - HANGS * NEARS;
// A picture this much wider than the machine, or less, has it smaller.
const ROOM = 1.16;

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const ease = (t) => t * t * (3 - 2 * t);
const spun = (x, y, a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];

// Rows of cells, tallest first: gives each its [x, y] in pixels from the top left.
function pack(cells, side) {
  let [x, y, high] = [0, 0, 0];
  for (const cell of [...cells].sort((a, b) => b.h - a.h)) {
    if (x + cell.w > side) [x, y, high] = [0, y + high, 0];
    Object.assign(cell, { x, y });
    x += cell.w;
    high = Math.max(high, cell.h);
  }
  return y + high;
}

export default {
  name: 'sprue',
  ridge: false,
  page: true,
  layout: FLAT,
  place: ({ along, height }) => vec3(along, height, 0),
  extras(c) {
    const group = new Group();
    const { u } = c;
    const page = createPage(c);
    const ears = createEars(BANDS, { keeps: 128 });
    const fine = page.px.div(c.pixelRatio);
    // How wide the runner is, in heights: past the picture's sides, as it lies askew.
    const wide = uniform(1.8);
    // A narrow picture has the whole of it smaller, drawn towards the head: by how much, and how
    // far that moves the middle.
    const small = uniform(1);
    const raised = uniform(0);
    const hush = uniform(0);
    // How far the kit on the mat and the one coming in are pushed along, and the height on the page
    // of the machine's feet and its own height.
    const pushed = [uniform(new Vector2()), uniform(new Vector2())];
    const foot = uniform(-0.45);
    const tall = uniform(0.9);

    // The accent's two neighbours on the colour wheel: the one towards yellow, which hot plastic
    // turns before it is white, and the one away from it, which it dies down through. And how
    // far the mat is from black, on which the accent is moulded clear to let the heat through.
    const warm = uniform(new Color());
    const dying = uniform(new Color());
    const molten = uniform(new Color());
    const shaded = uniform(1);
    const lets = uniform(0);

    const cells = Object.entries(PARTS).map(([kind, { w, h }]) => ({ kind, side: 1, w: Math.ceil(w * FINE) + PAD * 2, h: Math.ceil(h * FINE) + PAD * 2 }));
    // A part that is not the same on both sides has a cell of its own for its other hand.
    for (const cell of cells.slice()) if (PARTS[cell.kind].handed) cells.push({ ...cell, side: -1 });
    for (let i = 1; i <= 80; i++) cells.push({ kind: `tag${i}`, number: i, w: Math.ceil(TAG.w * FINE) + 16, h: Math.ceil(TAG.h * FINE) + 16 });
    const atlas = [WIDE, Math.ceil(pack(cells, WIDE) / 64) * 64];
    const cellOf = Object.fromEntries(cells.map((cell) => [`${cell.kind}${cell.side < 0 ? '-' : ''}`, cell]));
    const drawn = (draw) => sheetOf((ctx) => {
      for (const cell of cells) {
        ctx.save();
        ctx.translate(cell.x + cell.w / 2, cell.y + cell.h / 2);
        ctx.scale(FINE, FINE);
        draw(ctx, cell);
        ctx.restore();
      }
    });
    const heights = drawn((ctx, { kind, number, side }) => {
      if (side < 0) ctx.scale(-1, 1);
      if (number) tag(penOn(ctx), String(number));
      else PARTS[kind].mould(penOn(ctx));
    });
    const coats = drawn((ctx, { kind, number, side }) => { if (!number) dress(ctx, PARTS[kind], side); });
    heights.fit(...atlas);
    coats.fit(...atlas);

    // The kits' plastics, four to a kit, and what they are painted in.
    const [main, accent, dark] = c.stops;
    const dyes = () => uniformArray(Array.from({ length: KITS.length * 4 }, () => new Color()), 'color');
    const tints = dyes();
    const paints = [dyes(), dyes(), dyes(), dyes()];
    // Plastic by how hot it is: set, then a dull glow, the accent, and white at the hottest.
    const heat = (t) => {
      const low = mix(dying.mul(0.18), mix(dying, molten, 0.5), smoothstep(0.05, 0.4, t));
      const high = mix(low, warm.mul(1.25), smoothstep(0.38, 0.72, t));
      return mix(high, vec3(1.5, 1.35, 1.05), smoothstep(0.74, 1, t));
    };
    // The band and the row a point on the page hears, and how hot the plastic there is.
    const onRunner = (p) => vec2(p.x.mul(Math.cos(LIES)).add(p.y.mul(Math.sin(LIES))), p.y.mul(Math.cos(LIES)).sub(p.x.mul(Math.sin(LIES))));
    const WIDER = 0.5;
    const bandOf = (across) => float(1 + WIDER).sub(sqrt(max(float((1 + WIDER) ** 2).sub(clamp(across, 0, 1).mul(4 * WIDER)), 0))).div(2 * WIDER);
    const hotAt = (p) => {
      const q = onRunner(p).sub(vec2(0, raised)).div(small).toVar();
      const down = max(float(RAILS[0]).sub(q.y), 0).toVar();
      const level = ears.at(bandOf(q.x.div(wide).add(0.5)), down.mul(u.rows));
      return clamp(level.mul(down.mul(COOLS).oneMinus().max(0.35)), 0, 1);
    };

    // The mat: a fine grid, a heavier one, and its maker's small print.
    const print = sheetOf((ctx, w, h) => {
      ctx.fillStyle = '#f00';
      const type = (text, x, y, size, options) => letter(ctx, text, { x: x * h, y: y * h, size: size * h, face: 'tight', track: 0.14, ...options });
      const right = w / h;
      type('CUT AWAY FROM YOURSELF', right - 0.12, 0.93, 0.012, { align: 'right', track: 0.4 });
      type('SELF-HEALING', right - 0.12, 0.95, 0.0085, { align: 'right', face: 'tiny' });
      for (let i = 1; i < right * 20; i++) letter(ctx, String(i), { x: i * h * 0.05, y: h * 0.968, size: h * 0.008, face: 'tiny', align: 'centre' });
    });
    group.add(page.sheet((p) => {
      const q = vec2(p.x.mul(Math.cos(MAT_LIES)).add(p.y.mul(Math.sin(MAT_LIES))), p.y.mul(Math.cos(MAT_LIES)).sub(p.x.mul(Math.sin(MAT_LIES)))).toVar();
      const rule = (every, wideness) => {
        const d = abs(fract(q.add(vec2(page.aspect.mul(0.5), 0.5)).div(every).add(0.5)).sub(0.5)).mul(every);
        return smoothstep(page.px.mul(wideness), page.px.mul(wideness).add(fine), min(d.x, d.y)).oneMinus();
      };
      const grid = max(rule(0.05, u.lineWidth.mul(0.3)).mul(0.09), rule(0.25, u.lineWidth.mul(0.6)).mul(0.24));
      const small = texture(print.texture, vec2(q.x.div(page.aspect).add(0.5), q.y.add(0.5))).a;
      const lit = float(1).add(p.y.mul(0.3)).sub(p.x.mul(0.16));
      return mix(c.background.mul(lit), c.ink, max(grid, small.mul(0.6))).mul(hush.mul(mix(0.62, 0.36, c.light)).oneMinus());
    }, { depth: 0.25 }));

    // The bars, gates and channels: a = their middle on the page, their turn, and their sort
    // (0 a bar, 1 a gate, 2 a channel; 10 more on the clear runner). b = half length and half
    // thickness, a channel's band, and which of the two kits it is of, with 2 for each of KITS.
    const alongOf = (b) => select(mod(b.w, 2).lessThan(0.5), pushed[0], pushed[1]);
    const bars = (order, colour) => page.marks(BARS, { order, material: LAID, colour, move: (m) => ({ at: m.at.add(alongOf(m.b)) }) });
    const pointOf = (q) => {
      const [s, k] = [sin(q.a.z), cos(q.a.z)];
      return q.a.xy.add(vec2(q.from.x.mul(k).sub(q.from.y.mul(s)), q.from.x.mul(s).add(q.from.y.mul(k))));
    };
    // Below them their shadow, and the light of what runs in them on the mat.
    const under = bars(1, (q) => {
      const p = pointOf(q).toVar();
      const inX = max(abs(q.from.x).sub(q.b.x), 0);
      const out = vec2(inX, q.from.y);
      const beside = max(sqrt(dot(out, out)).sub(q.b.y), 0);
      const channel = step(1.5, q.a.w).mul(step(q.a.w, 2.5)).toVar();
      const full = ears.heard(q.b.z).mul(channel).toVar();
      const h = mix(hotAt(p), full, channel).toVar();
      const fall = vec2(0.006, -0.0095);
      const [s, k] = [sin(q.a.z), cos(q.a.z)];
      const slid = vec2(q.from.x.sub(fall.x.mul(k).add(fall.y.mul(s))), q.from.y.sub(fall.y.mul(k).sub(fall.x.mul(s))));
      const dim = smoothstep(-0.003, 0.004, max(abs(slid.x).sub(q.b.x), abs(slid.y).sub(q.b.y))).oneMinus();
      const reached = mix(1, smoothstep(-0.004, 0.012, q.from.x.add(q.b.x).sub(full.mul(q.b.x).mul(2))).oneMinus(), channel);
      const glow = falloff(beside, 0.012).mul(smoothstep(0.012, 0.042, beside).oneMinus()).mul(reached).mul(h.mul(h)).mul(0.62);
      const lit = heat(h.mul(0.62)).mul(glow);
      return ink(vec3(0), dim.mul(0.5).mul(shaded)).add(vec4(lit, glow.mul(mix(0.1, 0.75, shaded))));
    });
    const drawnBar = (q) => {
      const p = pointOf(q).toVar();
      const clearly = step(9.5, q.a.w);
      const sort = q.a.w.sub(clearly.mul(10));
      const across = q.from.y.div(q.b.y).toVar();
      const past = max(abs(q.from.x).sub(q.b.x), 0).div(q.b.y);
      const bound = vec2(past, across);
      const round = sqrt(dot(bound, bound)).toVar();
      const [s, k] = [sin(q.a.z), cos(q.a.z)];
      const level = float(1).sub(clamp(across.mul(across), 0, 1)).sqrt();
      const n = vec3(across.mul(s.negate()), across.mul(k), level.add(0.12)).normalize();
      // A channel is filled from its foot as far as its band is loud.
      const band = q.b.z;
      const full = ears.heard(band);
      const upTo = q.from.x.div(q.b.x.mul(2)).add(0.5);
      const filled = smoothstep(0, fine.div(q.b.x).mul(0.8), upTo.sub(full.mul(0.97))).oneMinus();
      const h = mix(hotAt(p), mix(float(0), full.mul(0.3).add(upTo.div(full.max(0.05)).mul(0.36)).add(0.34), filled).mul(step(0.03, full)), step(1.5, sort).mul(step(sort, 2.5))).toVar();
      const dye = floor(q.b.w.mul(0.5).add(0.01)).mul(4);
      const cold = plastic(mix(tints.element(int(dye.add(0.5))).mul(0.82), tints.element(int(dye.add(3.5))), clearly), n, float(0), 0.55);
      // Hottest along its middle.
      const hot = heat(clamp(h.add(level.mul(0.3)).sub(0.16), 0, 1)).mul(level.mul(0.3).add(0.8));
      const glowing = smoothstep(0.1, 0.36, h);
      // A gate's end, where the part breaks off it, is bruised pale.
      const bruise = smoothstep(0, 0.004, q.b.x.sub(q.from.x)).oneMinus().mul(step(0.5, sort)).mul(step(sort, 1.5)).mul(0.5);
      const solid = mix(mix(cold, hot, glowing), vec3(1), bruise.mul(glowing.oneMinus()));
      const cover = smoothstep(0, fine.div(q.b.y), round.sub(1)).oneMinus();
      const channel = step(1.5, sort).mul(step(sort, 2.5));
      const through = mix(mix(float(1), 0.62, clearly), 0.16, channel);
      const glass = mix(through, 1, max(glowing, level.oneMinus()));
      return ink(solid.mul(hush.mul(0.55).oneMinus()), glass).mul(cover);
    };
    const lower = bars(2.4, drawnBar);
    const over = bars(3, drawnBar);
    group.add(under.mesh, lower.mesh, over.mesh);

    const looks = {
      size: vec2(...atlas), atlas: texture(heights.texture), coat: texture(coats.texture), tints, paints, heat, soft: shaded, lets,
      lamps: (y) => ears.heard(clamp(y.sub(foot).div(tall), 0, 1)),
    };
    const cast = createCast(page, { ...looks, most: MOST, order: 4 });
    // What hangs on the lower runner lies under everything on the upper one, but not once it is
    // on the machine: it is there twice, and drawn one at a time.
    const below = createCast(page, { ...looks, most: 40, order: 2.6 });
    group.add(cast.shadows, cast.mesh, below.shadows, below.mesh);

    // Colours that depend on the palette: what hot plastic glows in, and the kits' plastics. The
    // first kit has the palette's own; the second is an earthier neighbour of the accent, and the
    // third its opposite.
    const hsl = {};
    const own = {};
    const colour = new Color();
    const near = new Color(0.012, 0.013, 0.018);
    const pale = new Color(0.9, 0.9, 0.9);
    const white = new Color(1, 1, 1);
    const red = new Color(0.78, 0.012, 0.02);
    const [earthy, opposite] = [new Color(), new Color()];
    const shades = [new Color(), new Color(), new Color(), new Color()];
    function mixInks() {
      colour.copy(accent.value).getHSL(hsl);
      const plain = hsl.s < 0.2;
      // Heat has a colour of its own where the accent has none.
      if (plain) Object.assign(hsl, EMBER);
      molten.value.setHSL(hsl.h, hsl.s, hsl.l);
      const toYellow = ((1 / 6 - hsl.h + 1.5) % 1) - 0.5;
      const bright = Math.min(0.62, Math.max(0.5, hsl.l));
      warm.value.setHSL((hsl.h + Math.max(-ROUND, Math.min(ROUND, toYellow)) + 1) % 1, hsl.s, bright);
      dying.value.setHSL((hsl.h - Math.sign(toYellow) * ROUND + 1) % 1, hsl.s, bright * 0.8);
      const ground = c.background.value;
      shaded.value = clamp01((ground.r + ground.g + ground.b) * 6 + 0.35);
      lets.value = shaded.value < 0.5 ? 1 : 0;

      accent.value.getHSL(own, SRGBColorSpace);
      const toward = ((1 / 6 - own.h + 1.5) % 1) - 0.5;
      if (plain) {
        earthy.copy(main.value).lerp(near, 0.55).lerp(pale, 0.12);
        opposite.copy(dark.value).lerp(pale, 0.16);
      } else {
        earthy.setHSL((own.h + Math.max(-EARTH.turn, Math.min(EARTH.turn, toward)) + 1) % 1, EARTH.s, EARTH.l, SRGBColorSpace);
        opposite.setHSL((own.h + OPPOSITE.turn) % 1, OPPOSITE.s, OPPOSITE.l, SRGBColorSpace);
      }
      const [light, sandy, deep, dull] = shades;
      light.copy(main.value).lerp(white, 0.35);
      sandy.copy(earthy).lerp(white, 0.1);
      deep.copy(opposite).lerp(white, 0.05);
      dull.copy(dark.value).multiplyScalar(0.45);
      const metal = [dull, accent.value, pale, warm.value];
      const glass = [accent.value, accent.value, accent.value, accent.value];
      // By kit: its four plastics, then what a part of each wears: [coat, second, lettering, bright].
      [
        [[main.value, accent.value, dark.value], [light, accent.value, near, red], [warm.value, near, near, near]],
        [[earthy, accent.value, dark.value], [sandy, light, near, red], [accent.value, near, light, near]],
        [[opposite, accent.value, dark.value], [deep, light, pale, warm.value], [accent.value, near, near, near]],
      ].forEach(([plastics, body, second], kit) => {
        [...plastics, accent.value].forEach((value, k) => tints.array[kit * 4 + k].copy(value));
        [body, second, metal, glass].forEach((four, k) => four.forEach((value, layer) => paints[layer].array[kit * 4 + k].copy(value)));
      });
    }

    const rectOf = ({ x, y, w, h }) => [x / atlas[0], 1 - (y + h) / atlas[1], (x + w) / atlas[0], 1 - y / atlas[1]];
    let plans = [];
    // The kits on the mat, the one coming in first: { number, tray, seen, tags }.
    let trays = [];
    let scale = 1;
    let kit = 0;

    // Everything that depends on the picture's shape.
    function make(aspect) {
      wide.value = Math.max(aspect, NARROW) + 0.05;
      scale = Math.min(1, aspect / NARROW);
      small.value = scale;
      raised.value = FEED * (1 - scale);
      plans = KITS.map((each) => {
        const plan = lay(wide.value, BANDS, each);
        // How far the finished machine reaches up and down.
        const homes = plan.parts.filter(({ spare }) => !spare);
        const reach = (way) => Math.max(...homes.map(({ kind, y, turn }) => y * way + (Math.abs(Math.cos(turn)) * PARTS[kind].h + Math.abs(Math.sin(turn)) * PARTS[kind].w) / 2));
        return { ...plan, kit: each, over: reach(-1), under: reach(1) };
      });
      print.fit(Math.min(4096, 1400 * aspect), 1400);
    }

    // Lays the runners of the kits named on the mat, [KITS' number, tray] each: tray 0 is where it
    // is pushed by the first of `pushed`, 1 by the second. The first of the list lies lowest.
    function put(list) {
      const clearAt = scale < 1 ? CLEAR_LOW : CLEAR_AT;
      // Where a point of either runner's own plan is on the page.
      const placed = (x, y, on) => {
        const [px, py] = spun(x * scale, y * scale + (on ? 0 : raised.value), on ? CLEAR_LIES : LIES);
        return on ? [px + clearAt[0], py + clearAt[1]] : [px, py];
      };
      const n = [0, 0];
      let k = 0;
      let lowest = 0;
      trays = list.map(([number, tray]) => {
        const plan = plans[number];
        const bar = (x, y, turn, long, broad, sort, on, band = 0) => {
          const [half, thick] = [long * scale, broad * scale];
          const at = placed(x, y, on);
          const angle = turn + (on ? CLEAR_LIES : LIES);
          const a = [...at, angle, sort + on * 10];
          const b = [half, thick, band, number * 2 + tray];
          const [w, h] = [half * 2 + thick * 2.4, thick * 2.4];
          under.set(n[0] + n[1], { x: at[0], y: at[1], w: half * 2 + 0.09, h: thick * 2 + 0.09, turn: angle, a, b });
          (on ? lower : over).set(n[on]++, { x: at[0], y: at[1], w, h, turn: angle, a, b });
        };
        for (const { x, from, to, on } of plan.gates) bar(x, (from + to) / 2, from > to ? -Math.PI / 2 : Math.PI / 2, Math.abs(from - to) / 2, GATE, 1, on);
        plan.feeds.forEach((x, i) => {
          const beside = Math.abs((plan.feeds[i + 1] ?? plan.feeds[i - 1]) - x);
          bar(x, (FEED + RAILS[0]) / 2, Math.PI / 2, (FEED - RAILS[0]) / 2, beside * CHANNEL, 2, 0, (i + 0.5) / BANDS);
        });
        for (const { x0, x1, y0, y1, on } of plan.bars) {
          const standing = x0 === x1;
          bar((x0 + x1) / 2, (y0 + y1) / 2, standing ? Math.PI / 2 : 0, (standing ? y1 - y0 : x1 - x0) / 2, BAR, 0, on);
        }

        const tags = plan.tags.filter((each) => cellOf[`tag${each.number}`]).map(({ number: text, x, y, on }) => {
          const cell = cellOf[`tag${text}`];
          const mesh = on ? below : cast;
          const slot = on ? lowest++ : k++;
          mesh.dress(slot, { rect: rectOf(cell), w: cell.w / FINE, h: cell.h / FINE, plastic: number * 4 + (on ? 3 : 0) });
          return { mesh, slot, at: placed(x, y, on), turn: on ? CLEAR_LIES : LIES };
        });
        // The spare ones first, so that the machine stands over them.
        const seen = [...plan.parts].sort((a, b) => Number(Boolean(b.spare)) - Number(Boolean(a.spare))).map((part) => {
          const cell = cellOf[`${part.kind}-`] && part.side < 0 ? cellOf[`${part.kind}-`] : cellOf[part.kind];
          const { x, y, on, turn } = part.seat;
          const unit = part.seat.unit * scale;
          const looks = { rect: rectOf(cell), w: cell.w / FINE, h: cell.h / FINE, plastic: number * 4 + part.plastic };
          cast.dress(k, looks);
          if (on) below.dress(lowest, looks);
          const at = placed(x, y, on);
          // What it hears: the band and the row of its place on the kit's own runner.
          const [hx, hy] = spun(at[0], at[1], -LIES);
          const large = PARTS[part.kind].w * PARTS[part.kind].h * unit * unit;
          return {
            part, at, unit, on, n: k++, turn: turn + (on ? CLEAR_LIES : LIES),
            band: Math.min(BANDS - 1, Math.floor(bandAt(hx / scale / wide.value + 0.5) * BANDS)), back: Math.max(0, RAILS[0] - (hy - raised.value) / scale - 0.14),
            homeBand: Math.min(BANDS - 1, Math.max(0, Math.floor(((plan.under - (part.y ?? 0)) / (plan.under + plan.over)) * BANDS))),
            lower: on ? lowest++ : -1, size: clamp01(Math.sqrt(large) / 0.2), last: 0, hop: Infinity, painted: 0, way: [Math.sin(k * 2.4), Math.cos(k * 1.7)],
          };
        });
        return { number, tray, plan, tags, seen };
      });
      under.count(n[0] + n[1]);
      over.count(n[0]);
      lower.count(n[1]);
      cast.count(k);
      below.count(lowest);
    }

    let shape = 0;
    let dropped = false;
    let waits = false;
    let since = Infinity;
    let still = 0;
    return [{
      object: group,
      frame: ({ dt }, ridge) => {
        const aspect = c.resolution.value.x / c.resolution.value.y;
        page.frame();
        ears.update(ridge, dt);
        mixInks();
        if (aspect !== shape) {
          shape = aspect;
          make(aspect);
          // A machine that was up when the picture changed its shape starts on the runners again.
          since = Infinity;
          put([[kit, 0]]);
        }

        // On a drop the machine comes together; one that comes while it stands keeps it there, and
        // one that comes while it is going is for the next.
        const drop = c.signals.drop.value > 0.8;
        if (drop && !dropped) {
          if (since > GATHER + HANG && since < Infinity) waits = true;
          else since = since < Infinity ? Math.min(since, GATHER) : 0;
        }
        dropped = drop;
        const stood = since > GATHER + HANG;
        since += dt;
        const next = (kit + 1) % KITS.length;
        if (!stood && since > GATHER + HANG && since < Infinity) put([[next, 1], [kit, 0]]);
        if (since < Infinity && since > GATHER + HANG + Math.max(GOES, COMES)) {
          kit = next;
          put([[kit, 0]]);
          since = waits ? 0 : Infinity;
          waits = false;
        }
        const going = since < Infinity ? clamp01((since - GATHER - HANG) / GOES) : 0;
        const coming = since < Infinity ? clamp01((since - GATHER - HANG) / COMES) : 0;
        const together = since < Infinity ? ease(clamp01(since / GATHER)) : 0;
        hush.value = together * (1 - ease(coming));
        // The next kit is pushed in along the rails, and pushes this one out before it.
        const apart = (wide.value + BEHIND) * scale;
        const slid = 1 - (1 - coming) ** 3;
        pushed[0].value.set(Math.cos(LIES), Math.sin(LIES)).multiplyScalar(-apart * slid);
        pushed[1].value.set(Math.cos(LIES), Math.sin(LIES)).multiplyScalar(apart * (1 - slid));

        const reach = u.peak.value / FULL_AT;
        // In a long silence somebody picks a part up now and then to see how it will look.
        still = ears.now.some((level) => level > 0.06) ? 0 : still + dt;
        if (still > IDLE) {
          still = IDLE - PICKS;
          const { seen } = trays.at(-1);
          const one = seen[Math.floor(Math.random() * seen.length)];
          one.hop = 0;
          one.painted = STAYS;
        }
        for (const { tray, plan, tags, seen } of trays) {
          const { x: px, y: py } = pushed[tray].value;
          for (const { mesh, slot, at, turn } of tags) mesh.set(slot, { x: at[0] + px, y: at[1] + py, z: 0, unit: 0.00095 * scale, turn, tiltX: 0, tiltY: 0, painted: 0, hot: 0 });
          const stands = tray ? 0 : together;
          const { leaves, broad } = plan.kit;
          const homeUnit = plan.kit.unit * FARTHER * Math.min(1, aspect / (broad * plan.kit.unit * ROOM));
          // It bends its knees before it goes.
          const away = going * going * going - Math.sin(Math.min(going * 3, 1) * Math.PI) * 0.02;
          const sway = Math.sin(going * 22) * leaves.sway * going;
          if (!tray) {
            foot.value = -plan.under * homeUnit + leaves.y * away;
            tall.value = (plan.under + plan.over) * homeUnit;
          }
          for (const one of seen) {
            const { part, at, unit, n, size, way } = one;
            const level = clamp01(ears.was(one.band, Math.min(one.back * u.rows.value, 126)));
            if (level > HARD && one.last <= HARD && one.hop > 1) {
              one.hop = 0;
              way[0] = -way[1];
            }
            if (level > HARD) one.painted = PAINTED + STRIPS;
            else one.painted = Math.max(0, one.painted - dt);
            one.last = level;
            one.hop += dt / (HOP[0] + (HOP[1] - HOP[0]) * size);
            const up = one.hop < 1 ? 4 * one.hop * (1 - one.hop) : 0;
            const rocking = one.hop < 1 ? Math.sin(one.hop * Math.PI) : 0;
            const tilt = HOP_TILT * (1 - size * 0.35) * rocking;
            let state = {
              x: at[0] + px, y: at[1] + py, z: (LIFT * level + (HOP_HIGH[0] + (HOP_HIGH[1] - HOP_HIGH[0]) * size) * up) * reach, unit,
              turn: one.turn + way[0] * 0.22 * rocking, tiltX: tilt * way[1], tiltY: tilt * way[0],
              painted: clamp01(one.painted / STRIPS), hot: level, stands: 0,
            };
            if (stands > 0 && !part.spare) {
              // Out of its seat to its place on the machine, small parts after the large.
              const late = 0.25 * (1 - size);
              const t = ease(clamp01((stands - late) / (1 - 0.25)));
              // The machine has the spectrum too, bass at its feet and treble at its head: a loud
              // band pushes what is at that height apart and forward.
              const live = clamp01(ears.now[one.homeBand]);
              const push = 1 + PUSH * live * (1 - going);
              const to = (a, b) => a + (b - a) * t;
              const arc = 4 * t * (1 - t);
              const high = HANGS + leaves.z * away;
              state = {
                x: to(state.x, part.x * homeUnit * push + leaves.x * away + sway), y: to(state.y, -part.y * homeUnit + leaves.y * away), z: to(state.z, high + 0.04 * live) + 0.16 * arc,
                unit: to(unit, homeUnit), turn: to(state.turn, -part.turn), tiltX: to(state.tiltX, 0) + way[1] * arc, tiltY: to(state.tiltY, 0) + way[0] * arc,
                painted: Math.max(state.painted, t), hot: to(level, live), stands: t,
              };
            }
            if (one.lower < 0) cast.set(n, state);
            else {
              below.set(one.lower, stands > 0.4 ? { ...state, unit: 0 } : state);
              cast.set(n, stands > 0.4 ? state : { ...state, unit: 0 });
            }
          }
        }
        cast.sent();
        below.sent();
      },
      dispose: () => {
        for (const each of [page, ears, heights, coats, print, cast, below]) each.dispose();
      },
    }];
  },
};
