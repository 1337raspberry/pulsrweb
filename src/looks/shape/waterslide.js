// A sheet of water decals on glossy backing paper, printed by the music as it plays. Along the
// printing line each band stands as a strip of stripes, chevrons or blocks as tall as it is
// loud, with labels riding on the strips; a band that comes in loud is stamped below the line
// on that very frame, the louder the bigger, and the paper carries it off downwards among the
// small marks of the quieter ones. A lamp passes over the gloss on every beat, and a decal
// just printed lifts off in its clear film as its band is heard again. On a drop the whole
// sheet soaks loose and slides away, and a fresh one is stamped in. In silence the paper stops.
//
// What is printed where is worked out in print/waterslide-press.js.
import { Group, Vector2 } from 'three/webgpu';
import {
  abs, clamp, exp, float, floor, fract, int, length, max, min, mix, mod, select, sin, smoothstep, step, texture, uniform, varying, vec2, vec3,
} from 'three/tsl';
import { createDecals, inked } from '../print/decals.js';
import { LAID, bell, createFitted, createWords, ink, inside, over } from '../print/label-kit.js';
import { mx_noise_float } from '../lib/noise.js';
import { FLAT, createEars } from '../print/print.js';
import { BANDS, LOOP, createPress, madeUp } from '../print/waterslide-press.js';

// A row's height and the margins at the sides, in heights; how many of the sound's rows
// go to it at the spacing setting SPACED.
const ROW = 0.0262;
const SIDE = 0.06;
const CUTS_A_ROW = 6;
const SPACED = 0.38;
// How far below the picture's top the printing line is, how tall the loudest strip over it is
// at the height setting PEAK, and the most there is room for, in heights.
const LINE = 0.425;
const STANDS = 0.268;
const PEAK = 0.6;
// Below 1 this lifts the quiet bands towards the loud ones, so that a soft passage still fills the row.
const FULLER = 0.7;
const ROOM = 0.285;
// The labels riding on the strips, in heights, and how strongly the ghost of where a strip has
// just been is drawn, of so many of the sound's rows.
const RIDES = 0.046;
const GHOST = 0.4;
const GHOST_ROWS = [3, 6, 10, 15, 21];
// One stripe of a strip and what goes between, in heights.
const UNIT = 0.0158;
// The most decals, stamped ones, headings and lines there are at once, a fresh sheet and the
// one sliding off counted together.
const MOST = 8000;
const STAMPED = 900;
const WRITTEN = 520;
const RULED = 1300;
// Room round a stamped decal for its film and its shadow, in heights.
const FILM = 0.006;
const CASTS = 0.022;
// How far down the sheet a decal is still wet and bright, in heights, and how strong it is dry.
const FRESH_FOR = 0.3;
const DRIED = 0.76;
// What is added to an ink's number for lettering, for a plain block and for a ring, and the
// printing time of what stands still.
const WORD = 10;
const BLOCK = 20;
const RING = 30;
const PINNED = -1e5;
// How long a decal takes to be pressed on, in seconds, and how much too big it starts.
const PRESSED = 0.1;
const STARTS = 0.5;
// The drop, in seconds: how long the old sheet takes to slide off, when the new one starts to
// be printed and how long that takes.
const SLIDES = 1.25;
const FRESH = 0.55;
const PRINTS = 0.5;
// How long a pass of the lamp takes and how soon its light sinks, in seconds.
const PASSES = 0.42;
const FADES = 0.5;
// How fast the labels on the strips sink, in strips' heights a second.
const SINKS = 1.5;
// Below this level the paper stops, and how soon, in seconds.
const STILL = 0.05;
const STOPS = 0.25;
// The narrowest picture the sheet is laid out for, as its width over its height.
const LEAST = 1;

// The strips along the line, bass first: how many bands share a kind, the kind (chevrons,
// blocks, slashes, triangles, rungs, dots), the ink and how much of the band's width they take.
const STRIPS = [
  [4, 0, 0, 0.84], [2, 1, 1, 0.6], [3, 2, 0, 0.8], [4, 0, 2, 0.84], [2, 4, 0, 0.5], [3, 3, 1, 0.84], [4, 1, 0, 0.7], [2, 5, 2, 0.6],
  [4, 0, 1, 0.84], [3, 4, 2, 0.62], [4, 2, 0, 0.8], [2, 1, 2, 0.5], [4, 0, 0, 0.84], [3, 3, 2, 0.84], [4, 0, 1, 0.84],
].flatMap(([n, ...rest]) => Array.from({ length: n }, () => rest));
// The labels riding on them, each over so many bands.
const RIDERS = [
  [7, 'highbass', 0], [6, 'danger', 0], [5, 'keepclear', 2], [6, 'pressure', 1], [5, 'nameplate', 0], [6, 'cautiontag', 0], [6, 'pull', 1], [7, 'intake', 2],
];

// What the strips of the sheet are headed.
const HEADS = ['LOW END', 'BODY', 'SNARE SIDE', 'VOICE', 'PRESENCE', 'EDGE', 'AIR', 'SPARES', 'KICK PLATE', 'TAIL'];
const WORDS = {
  title: ['DETAIL UP MARKINGS', 'wide'],
  scale: ['FOR 1/1 SCALE', 'tight', { track: 0.08, tall: 80 }],
  how: ['REQUIRES TOP COAT FOR PROPER ADHESION. RECOMMEND G-SCALE LACQUER', 'tiny', { tall: 60 }],
  sheet: ['SHEET', 'tight', { track: 0.08, tall: 80 }],
  ...Object.fromEntries(HEADS.map((head, i) => [`h${i}`, [head, 'tight', { track: 0.08, tall: 70 }]])),
  ...Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`d${i}`, [String(i), 'tight', { tall: 80 }]])),
};

// Places for so many marks, handed out and taken back.
function createPool(most, set) {
  const free = Array.from({ length: most }, (_, i) => most - 1 - i);
  let used = 0;
  return {
    take(mark) {
      const i = free.pop();
      if (i === undefined) return -1;
      set.set(i, mark);
      used = Math.max(used, i + 1);
      set.count(used);
      return i;
    },
    back(i) {
      if (i < 0) return;
      set.set(i, {});
      free.push(i);
    },
  };
}

export default {
  name: 'waterslide',
  ridge: false,
  page: true,
  layout: FLAT,
  place: ({ along, height }) => vec3(along, height, 0),
  extras(c) {
    const group = new Group();
    const page = createFitted(c, LEAST);
    const ears = createEars(BANDS, { keeps: 32 });
    const decals = createDecals();
    const words = createWords(WORDS);
    const { px } = page;
    const fine = px.div(c.pixelRatio);
    // The printing line's height, how far the paper has been fed (within the loop of rows), a
    // band's width, the height of the loudest strip, all in heights.
    const line = uniform(0.2);
    const fed = uniform(0);
    // The same as it stood when the sheet came loose, for what drifts off it.
    const fedThen = uniform(0);
    const column = uniform(0.03);
    const stands = uniform(STANDS);
    // Seconds since the look began, and when the sheet last came loose.
    const clock = uniform(0);
    const loosed = uniform(-99);
    const lamp = uniform(new Vector2(0, 0));
    const wet = uniform(0);
    const [first, second, third] = c.stops;
    const paper = c.background;
    const grey = mix(c.ink, paper, 0.42);
    const inks = [first, second, grey, c.ink, third];
    const inkOf = (n) => inks.reduce((so, one, i) => (i ? select(n.greaterThan(i - 0.5), one, so) : one), null);

    // The lamp's light on the gloss: a broad band across the sheet and a thin one beside it,
    // bent where the paper is wet.
    const ripple = (p) => mx_noise_float(vec3(p.mul(vec2(5, 9)), clock.mul(0.35)));
    const shine = (p) => {
      const off = p.x.add(p.y.mul(0.55)).sub(lamp.x).add(ripple(p).mul(wet.mul(0.16).add(0.03))).toVar();
      return bell(off.div(0.15)).mul(0.6).add(bell(off.sub(0.25).div(0.02)).mul(0.7)).mul(lamp.y);
    };
    group.add(page.sheet((p) => {
      const flat = paper.mul(float(0.97).add(p.y.mul(0.05)));
      // Water on it draws bright threads, few while it is only damp and all over once it is soaked.
      const threads = exp(abs(mx_noise_float(vec3(p.mul(vec2(7, 10)).add(ripple(p).mul(0.7)), clock.mul(0.5)))).mul(-26)).mul(wet.mul(0.5).add(c.signals.level.mul(mix(0.03, 0.05, c.light))));
      // Under the line it is still damp from the press, and the louder it is the damper.
      const down = line.sub(p.y);
      const damp = smoothstep(0, FRESH_FOR, down).oneMinus().mul(step(0, down)).mul(c.signals.level.mul(0.5).add(0.4));
      const soaked = mix(flat, flat.mul(mix(0.55, 0.74, c.light)), smoothstep(0, 1, max(wet.mul(0.6), damp)));
      return mix(soaked, mix(vec3(1), first, c.light.oneMinus().mul(0.35)), clamp(shine(p).mul(mix(0.2, 0.42, c.light)).add(threads.mul(damp.mul(4).add(1))), 0, 0.8));
    }));

    // Where something printed is now: carried down by the paper from the line, and once the
    // sheet is loose adrift, each piece its own way.
    const ageOf = (y, born) => mod(select(born.lessThanEqual(loosed), fedThen, fed).sub(y).add(LOOP * ROW), LOOP * ROW);
    const carried = (m, born) => {
      const age = ageOf(m.at.y, born).toVar();
      const t = max(clock.sub(loosed), 0).mul(step(born, loosed)).toVar();
      const own = fract(sin(m.n.mul(12.9898)).mul(4375.5453)).toVar();
      const drift = t.mul(t).mul(own.mul(0.9).add(0.75));
      const sway = sin(t.mul(own.mul(3).add(2)).add(own.mul(6.28))).mul(t).mul(0.07);
      return {
        age, t,
        at: vec2(m.at.x, line.sub(age)).add(vec2(sway.add(m.at.x.mul(t).mul(0.12)), drift.negate())),
        turn: m.turn.add(own.sub(0.5).mul(t).mul(1.7)),
        // Pressed on from a little above the paper.
        shown: clamp(clock.sub(born).div(PRESSED), 0, 1),
      };
    };
    // How far a stamped decal has come off the paper: the last few, with their bands.
    const liftOf = (m, now) => {
      const level = ears.heard(m.b.y.add(0.5).div(BANDS));
      const recent = smoothstep(0.02, 0.24, now.age).oneMinus();
      return level.mul(level).mul(recent).mul(m.b.z).add(smoothstep(0, 0.5, now.t).mul(m.b.z));
    };
    const grown = (now, lift) => now.shown.oneMinus().mul(now.shown.oneMinus()).mul(STARTS).add(lift.mul(0.09)).add(1).mul(step(0.0001, now.shown));

    // Under the stamped ones, their shadows and the clear film they are cut out with: a = its
    // place in the sheet of decals, b = [ink, band, how readily it lifts, when it was printed].
    const under = page.marks(STAMPED, {
      order: 1, material: LAID,
      move: (m) => {
        const now = carried(m, m.b.w);
        const lift = liftOf(m, now);
        return { at: now.at.add(vec2(-0.001, 0.003).mul(lift)), turn: now.turn, size: m.size.mul(grown(now, lift)) };
      },
      colour: (q) => {
        const half = q.size.mul(0.5).sub(CASTS);
        const lift = ears.heard(q.b.y.add(0.5).div(BANDS)).mul(0.6).add(0.25);
        const cast = q.from.sub(vec2(0.0055, -0.009).mul(lift)).div(half.mul(2)).add(0.5);
        const inner = step(abs(cast.sub(0.5)).x.max(abs(cast.sub(0.5)).y), 0.5);
        const shade = texture(decals.texture, mix(q.a.xy, q.a.zw, clamp(cast, 0, 1))).level(2.4).a.mul(inner);
        const off = abs(q.from).sub(half.add(FILM - 0.004)).toVar();
        const film = length(max(off, 0)).add(min(max(off.x, off.y), 0)).sub(0.004).toVar();
        const rim = inside(abs(film).sub(px.mul(0.45)), fine);
        const glint = shine(q.from.mul(1.6).add(vec2(lamp.x, 0)));
        const clear = mix(vec3(1), first, c.light.oneMinus().mul(0.4));
        return over(ink(paper.mul(0.24), shade.mul(0.5)), ink(clear, inside(film, fine).mul(glint.mul(mix(0.1, 0.3, c.light)).add(0.05)).add(rim.mul(lift.mul(0.35)))));
      },
    });
    group.add(under.mesh);
    // The decals and the lettering, all in one material, because each one more has to be
    // compiled before the look can be shown: a = its place in the sheet of decals or in that of
    // words, b = [ink, and WORD, BLOCK or RING more for one of those, band, how readily it
    // lifts, when it was printed, or PINNED for what stands still].
    const marked = (most, order) => {
      let fresh;
      let hot;
      return page.marks(most, {
        order, material: LAID,
        move: (m) => {
          const now = carried(m, m.b.w);
          const lift = liftOf(m, now);
          const pinned = m.b.w.lessThan(PINNED / 2).toVar();
          fresh = varying(select(pinned, 1, smoothstep(FRESH_FOR * 0.25, FRESH_FOR, now.age).oneMinus()));
          hot = varying(select(pinned, 0, exp(clock.sub(m.b.w).max(0).mul(-15))));
          return {
            at: select(pinned, m.at, now.at.add(vec2(-0.0015, 0.005).mul(lift))),
            turn: select(pinned, m.turn, now.turn), size: select(pinned, m.size, m.size.mul(grown(now, lift))),
          };
        },
        colour: (q) => {
          const kind = floor(q.b.x.add(0.5).div(WORD)).toVar();
          const n = q.b.x.sub(kind.mul(WORD)).toVar();
          const own = select(n.greaterThan(4.5), paper, inkOf(n)).toVar();
          const place = mix(q.a.xy, q.a.zw, q.at);
          const seen = inked(texture(decals.texture, place), own, select(n.greaterThan(0.5).and(n.lessThan(1.5)), first, second), first);
          const word = texture(words.texture, place).a;
          const ring = inside(abs(length(q.from).sub(q.size.x.mul(0.5).sub(px))).sub(px.mul(0.5)), fine);
          const cover = select(kind.lessThan(0.5), seen.a, select(kind.lessThan(1.5), word, select(kind.lessThan(2.5), 1, ring)));
          // Just printed it is wet and bright; dry, it has sunk into the paper.
          const colour = mix(select(kind.lessThan(0.5), seen.rgb, own), mix(vec3(1), first, c.light.oneMinus()), hot.mul(0.6).mul(step(kind, 0.5)));
          return ink(colour, cover.mul(mix(DRIED, 1, fresh)));
        },
      });
    };
    const printed = marked(MOST, 2);
    group.add(printed.mesh);

    // Lines and headings printed with the rest: a line's a = [1 if upright, 1 if level, 0, 0],
    // b = [0, 0, 0, when].
    const slid = (m) => {
      const now = carried(m, m.b.w);
      return { at: now.at, turn: now.turn, size: m.size.mul(step(0.0001, now.shown)) };
    };
    const rules = page.marks(RULED, {
      order: 3, material: LAID, colour: () => ink(c.ink, float(1)),
      move: (m) => {
        const now = slid(m);
        return { ...now, size: now.size.mul(mix(vec2(1), vec2(c.u.lineWidth), m.a.xy)) };
      },
    });
    const written = marked(WRITTEN, 3);
    const standing = marked(16, 3);
    group.add(rules.mesh, written.mesh, standing.mesh);

    // The strips on the line: a = [band, ink, kind, the share of its width].
    const strips = page.marks(BANDS, {
      order: 4, material: LAID,
      colour: (q) => {
        const high = min(ears.step(int(q.a.x.add(0.5))).pow(FULLER).mul(stands), ROOM).toVar();
        const v = q.from.y.add(q.size.y.mul(0.5)).toVar();
        const half = q.size.x.mul(0.5).mul(q.a.w).toVar();
        const x = q.from.x.toVar();
        const rises = v.sub(half.sub(abs(x)).mul(0.62)).toVar();
        const in1 = (at, share) => inside(abs(fract(at.div(UNIT)).sub(0.5)).sub(share / 2).mul(UNIT), fine);
        const kinds = [
          in1(rises, 0.68),
          in1(v, 0.74),
          in1(v.add(x), 0.5),
          inside(abs(x).sub(half.mul(fract(v.div(UNIT)).oneMinus().mul(1.15))), fine),
          in1(v.mul(2), 0.5),
          inside(length(vec2(x, fract(v.div(UNIT)).sub(0.5).mul(UNIT))).sub(UNIT * 0.36), fine),
        ];
        const pattern = kinds.reduce((so, one, i) => (i ? select(q.a.z.greaterThan(i - 0.5), one, so) : one), null);
        const at = select(q.a.z.lessThan(0.5), rises, v).toVar();
        const ghost = GHOST_ROWS.reduce((so, back) => max(so, ears.step(int(q.a.x.add(0.5)), int(back)).mul(1 - back / 26)), float(0)).pow(FULLER).mul(stands).min(ROOM);
        const cut = max(inside(at.sub(high), fine), inside(at.sub(ghost), fine).mul(GHOST)).mul(inside(at.negate(), fine)).mul(inside(abs(x).sub(half), fine));
        // The last stripe of each is the hot one.
        const tip = step(floor(high.div(UNIT)).sub(0.2), at.div(UNIT)).mul(smoothstep(0.25, 0.4, high.div(stands)));
        const colour = mix(inkOf(q.a.y), select(q.a.y.greaterThan(0.5).and(q.a.y.lessThan(1.5)), first, second), tip);
        const ticks = inside(abs(x).sub(px.mul(1.5)), fine).mul(inside(abs(fract(v.div(UNIT * 2)).sub(0.5)).mul(UNIT * 2).sub(px.mul(0.5)), fine)).mul(inside(v.sub(ROOM), fine));
        const glint = shine(vec2(q.a.x.add(0.5).div(BANDS).sub(0.5).mul(column).mul(BANDS).add(x), v));
        return over(ink(c.ink, ticks.mul(0.32)), ink(mix(colour, vec3(1), glint.mul(0.5)), pattern.mul(cut)));
      },
    });
    group.add(strips.mesh);
    // The labels riding on them.
    const riders = marked(RIDERS.length, 5);
    group.add(riders.mesh);

    // ---- from here on ordinary code ----------------------------------------------------------

    const pools = { printed: createPool(MOST, printed), under: createPool(STAMPED, under), written: createPool(WRITTEN, written), rules: createPool(RULED, rules) };
    let across = 1.4;
    let each = 0.03;
    let born = 0;
    const left = () => -across / 2 + SIDE;
    const word = (name, x, y, h, colour, when) => {
      const w = h * words.aspect(name);
      return ['written', pools.written.take({ x: x + w / 2, y, w, h, a: words.rect(name), b: [WORD + colour, 0, 0, when] })];
    };
    const decal = (name, x, y, most, tallest, { turned = 0, colour, band = 0, lifts = 0 }) => {
      const aspect = decals.aspect(name);
      const h = turned ? Math.min(most, tallest / aspect) : Math.min(tallest, most / aspect);
      const mark = { x, y, w: h * aspect, h, turn: turned ? Math.PI / 2 : 0, a: decals.rect(name), b: [colour, band, lifts, born] };
      const made = [['printed', pools.printed.take(mark)]];
      if (lifts) made.push(['under', pools.under.take({ ...mark, w: mark.w + CASTS * 2, h: mark.h + CASTS * 2 })]);
      return made;
    };
    const press = createPress({
      decals,
      lift: (made) => made.forEach(([pool, i]) => pools[pool].back(i)),
      lay({ sort, name, x, y, w, h, ink: colour, band, turned, level }) {
        const [at, up] = [left() + x * each, y * ROW];
        if (sort === 'stamp') return decal(name, at, up, w * each - 0.008, h * ROW - 0.007, { turned, colour, band, lifts: 1 });
        if (sort === 'mark') {
          // A wide cell has room for two of the same side by side.
          const side = each > ROW * 1.7 ? 2 : 1;
          return Array.from({ length: side }, (_, k) => decal(name, at + ((k + 0.5) / side - 0.5) * each, up, (w * each) / side, h * ROW, { colour, band })).flat();
        }
        if (sort === 'rule' || sort === 'upright') {
          const flat = sort === 'rule';
          return [['rules', pools.rules.take({ x: at, y: up, w: flat ? w * each : 0.0014, h: flat ? 0.0014 : ROW, a: [flat ? 0 : 1, flat ? 1 : 0, 0, 0], b: [0, 0, 0, born] })]];
        }
        if (sort === 'head') {
          const high = Math.min(0.0118, (w * each * 0.42) / words.aspect(`h${name}`));
          return [word(`h${name}`, at + 0.008, up, high, 3, born)];
        }
        // A ring in the margin with the row's number in it.
        const middle = left() - 0.026;
        return [
          ['written', pools.written.take({ x: middle, y: up, w: 0.0205, h: 0.0205, b: [RING + 3, 0, 0, born] })],
          word(`d${Math.floor(level / 10)}`, middle - 0.0056, up, 0.0088, 3, born), word(`d${level % 10}`, middle + 0.0007, up, 0.0088, 3, born),
        ];
      },
    });

    let count = 1;
    function head(top) {
      let n = 0;
      const stand = (name, x, y, h, colour = 3) => {
        const w = h * words.aspect(name);
        standing.set(n++, { x: x + w / 2, y, w, h, a: words.rect(name), b: [WORD + colour, 0, 0, PINNED] });
        return w;
      };
      const block = (x, y, w, h, colour) => standing.set(n++, { x: x + w / 2, y, w, h, b: [BLOCK + colour, 0, 0, PINNED] });
      const [from, to] = [left(), across / 2 - SIDE];
      const y = top - 0.047;
      block(from, y - 0.0215, to - from, 0.0026, 3);
      // The printing line.
      block(from, line.value + 0.0012, to - from, 0.0026, 3);
      const plate = 0.114;
      block(to - plate, y + 0.002, plate, 0.03, 3);
      stand('sheet', to - plate + 0.01, y + 0.002, 0.0125, 5);
      stand(`d${Math.floor(count / 10) % 10}`, to - 0.0385, y + 0.002, 0.018, 5);
      stand(`d${count % 10}`, to - 0.0235, y + 0.002, 0.018, 5);
      block(to - plate - 0.052, y + 0.002, 0.024, 0.03, 1);
      block(to - plate - 0.026, y + 0.002, 0.024, 0.03, 0);
      const room = to - from - plate - 0.08;
      const title = Math.min(0.027, (room * 0.62) / words.aspect('title'));
      let x = from + stand('title', from, y + 0.002, title) + 0.022;
      const tag = 0.0135 * words.aspect('scale') + 0.022;
      if (x + tag < from + room) {
        block(x, y + 0.002, tag, 0.027, 3);
        stand('scale', x + 0.011, y + 0.002, 0.0135, 5);
        x += tag + 0.018;
      }
      if (x + 0.0088 * words.aspect('how') < from + room) stand('how', x, y + 0.002, 0.0088);
      standing.count(n);
    }

    // A whole sheet at once, as many rows as are in the picture, printed from the line down over
    // `lasts` seconds from `when` on.
    const levels = new Float32Array(BANDS);
    let rowsSeen = 30;
    let started = 0;
    function fill(when, lasts) {
      for (let k = rowsSeen; k > 0; k--) {
        born = when + (k / rowsSeen) * lasts;
        started++;
        press.hear(madeUp(started, levels), 0.125);
        press.finish();
      }
      born = clock.value;
    }

    let loose = [];
    let moved = 0;
    let before = null;
    let going = 0;
    const held = new Float32Array(RIDERS.length);
    let beats = 0;
    let [from, to, swept] = [0, 0, 1];
    let fits = [];

    // The new sheet takes the old one's place, which is let go of and lies on under it.
    function soak() {
      loose.push(...press.let());
      loosed.value = clock.value;
      fedThen.value = fed.value;
      count = (count % 99) + 1;
      head(fits[1] / 2);
      fill(clock.value + FRESH, PRINTS);
    }

    return [{
      object: group,
      frame: ({ dt }, ridge) => {
        page.frame();
        ears.update(ridge, dt);
        clock.value += dt;
        born = clock.value;
        const { beats: counted, beat, level, drop } = c.signals;
        const size = page.fit();
        if (size) {
          fits = size;
          across = size[0];
          each = (across - SIDE * 2) / BANDS;
          column.value = each;
          line.value = size[1] / 2 - LINE;
          rowsSeen = Math.min(Math.ceil((line.value + size[1] / 2) / ROW) + 2, LOOP - 12);
          for (const made of [...press.let(), ...loose]) made.forEach(([pool, i]) => pools[pool].back(i));
          loose = [];
          press.keep(rowsSeen + 9);
          head(size[1] / 2);
          STRIPS.forEach(([kind, colour, share], i) => strips.set(i, { x: left() + (i + 0.5) * each, y: line.value + 0.004 + (ROOM + 0.02) / 2, w: each, h: ROOM + 0.02, a: [i, colour, kind, Math.min(0.9, share * 1.16)] }));
          strips.count(BANDS);
          fill(clock.value - 9, 0);
        }
        if (!fits.length) return;
        stands.value = (STANDS * c.u.peak.value) / PEAK;

        // The paper goes on only while there is something to print on it.
        const loudest = ears.now.reduce((so, one) => Math.max(so, one), 0);
        going += ((loudest > STILL ? 1 : 0) - going) * (1 - Math.exp(-dt / STOPS));
        const at = ridge ? ridge.cuts + ridge.phase : 0;
        moved += (Math.max(0, Math.min(at - (before ?? at), 24)) / CUTS_A_ROW) * (c.u.spacing.value / SPACED) * (going > 0.02 ? going : 0);
        before = at;
        press.hear(ears.now, dt);
        while (moved >= 1) {
          moved -= 1;
          press.finish();
        }
        fed.value = ((press.row % LOOP) + moved) * ROW;

        // What came loose is out of the picture by now.
        if (loose.length && clock.value - loosed.value > SLIDES + 0.2) {
          for (const made of loose) made.forEach(([pool, i]) => pools[pool].back(i));
          loose = [];
        }
        if (drop.value > 0.95 && clock.value - loosed.value > SLIDES * 2) soak();
        const since = clock.value - loosed.value;
        wet.value = since < SLIDES * 2 ? Math.min(1, since * 9) * Math.exp(-Math.max(0, since - 0.5) * 2.2) : 0;

        if (counted.value !== beats) {
          beats = counted.value;
          [from, to, swept] = [-across * 0.75, across * 0.75, 0];
        }
        swept = Math.min(1, swept + dt / PASSES);
        const strength = Math.max(lamp.value.y * Math.exp(-dt / FADES), (beat.value || 0) * 0.75, wet.value * 0.8, 0.2 + (level.value || 0) * 0.15);
        lamp.value.set(swept < 1 ? from + (to - from) * swept * swept * (3 - 2 * swept) : to, strength);

        let band = 0;
        RIDERS.forEach(([wide, name, colour], i) => {
          let most = 0;
          for (let b = band; b < band + wide; b++) most = Math.max(most, ears.now[b]);
          held[i] = Math.max(most, held[i] - dt * SINKS);
          const h = Math.min(RIDES, (wide * each * 0.9) / decals.aspect(name));
          const w = h * decals.aspect(name);
          riders.set(i, { x: left() + (band + wide / 2) * each, y: line.value + 0.012 + Math.min(held[i] ** FULLER * stands.value, ROOM - 0.006) + h / 2, w, h, a: decals.rect(name), b: [colour, 0, 0, PINNED] });
          band += wide;
        });
        riders.count(RIDERS.length);
      },
      dispose: () => {
        for (const each of [page, ears, decals, words]) each.dispose();
      },
    }];
  },
};
