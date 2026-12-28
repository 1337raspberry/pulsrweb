// A forum thread of the early web, enlarged and hung a little askew: its members sign their
// posts with banners, and argue about them. One has made his of chrome spikes that have grown
// out of the box and over the page, and by and by everybody's is as large. Every signature is
// a drawing of the sound, each in a manner of its time, with what is heard now at its full
// size and what was heard running on through the picture; and each is a lamp to the page round
// it, so that the tables are lit by whoever is loud. A post comes every few bars, and at once
// on a drop, with a jolt.
//
// What is said is in print/bump-thread.js, the signatures in print/bump-sigs.js.
import { DoubleSide, DynamicDrawUsage, Float32BufferAttribute, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, NearestFilter, Vector3, Vector4 } from 'three/webgpu';
import {
  Fn, abs, attribute, clamp, cos, exp, float, floor, fract, fwidth, int, length, max, min, mix, mod, normalize, positionGeometry, select, sin, smoothstep, sqrt, texture, uniform, uniformArray, varyingProperty, varying, vec2, vec3, vec4,
} from 'three/tsl';
import { follow } from '../lib/backdrop-kit.js';
import { BANDS, CHEST, HUB, RAISED, TALL as BANNER, createPictures, mirrored, spikes, wings } from '../print/bump-sigs.js';
import { BAR, FACE, FACES, LINES, LINE_WIDE, MEMBER, MEMBERS, ROW, STRIP, TALLEST, WIDE, dueAt, endsAt, lineOf, paintFaces, paintLines, paintPost, paintStrip, postAt } from '../print/bump-thread.js';
import { FLAT, createEars, createPage, sheetOf } from '../print/print.js';

// How far the page is turned, in radians, and how many of the thread's pixels the picture is
// tall, on a screen of the usual shape. On one so narrow or so wide that fewer than NARROWEST
// or more than WIDEST of them would lie across it, that is what is held instead.
const TILT = 0.052;
const USUAL = 474;
const NARROWEST = 716;
const WIDEST = 850;
// The gap between posts, the room left under the strip below the newest, and the room over the
// first post while it is still in the picture, in the same.
const GAP = 7;
const UNDER = 13;
const ABOVE = 24;
// A new post comes on the first beat after it is due (`dueAt`), or this long after with no beat
// to come on; and on a drop early, if the last has stood for SETTLED and does not end the
// thread. In seconds.
const LATE = 0.6;
const SETTLED = 1;
// The thread scrolls as a weight on a spring: how quick, in radians a second, on a beat and on
// a drop, and how much of its swing is lost (1 would be none left over).
const SPRING = [7.5, 13];
const DAMPED = [0.78, 0.5];
// How long a drop's burst takes to fade to a third, in seconds, how much further it throws the
// spikes, and how fast its ring of light runs over the page, in the thread's pixels a second.
const BURST = 0.55;
const THROWN = 0.45;
const RUNS = 720;
// On a drop the view also leans in to the newest large signature: how much closer it comes, how
// far of the way to the middle it brings it, and how quickly, in seconds.
const CLOSER = 0.24;
const TOWARDS = 0.45;
const LEANS = 0.13;
// How long a round number of posts is made something of, in seconds.
const MILESTONE = 5;
// The most a post's canvas is drawn at, in canvas pixels for each of the thread's.
const SHARPEST = 3.2;
// How many posts can be on hand at once, and how many signatures light the page.
const SLOTS = 8;
const LAMPS = 3;
// A strand's steps along it and the points across it; how many of the ridge's rows it takes
// what was heard to run out along one; and how far in front of the page they stand.
const STEPS = 48;
const ACROSS = [-1, -0.8, -0.45, 0, 0.45, 0.8, 1];
const RUN_OUT = 26;
const STANDS = -0.35;
// The reach setting's value at which things are the size they are drawn here, and the rows
// setting's at which the past is as long.
const PEAK = 0.6;
const ROWS = 100;
// The light each kind of signature throws on the page. The others take the palette's own.
const LIGHTS = { grim: [0.75, 0.03, 0.015], flare: [0.16, 0.5, 1], tribal: [0.5, 0.16, 1], bars: [0.3, 0.75, 0.25] };
// The knot the spikes come out of: polished balls, each its place and its size.
const KNOT = [[0, 0, 19], [-19, 9, 12], [15, 13, 13], [12, -15, 11], [-13, -14, 13], [27, -2, 8], [-30, -4, 7], [2, 24, 7], [-3, -25, 6]];
// The dragon's mask, square, in the thread's pixels.
const MASK = 150;

export default {
  name: 'bump',
  // The ridge is not drawn: the page stands in for it.
  ridge: false,
  page: true,
  layout: FLAT,
  place: ({ along, height }) => vec3(along, height, 0),
  extras(c) {
    const { background, stops, ink, light, time, signals, u } = c;
    const [deep, teal, hot] = stops;
    const group = new Group();
    const page = createPage(c);
    const ears = createEars(BANDS, { keeps: 128 });
    const made = [];
    const [ct, st] = [Math.cos(TILT), Math.sin(TILT)];
    const tall = uniform(USUAL);
    const left = uniform(0);
    const past = uniform(1);
    const burst = uniform(0);
    // Where the last drop's ring of light set out from and how far it has run.
    const shock = uniform(new Vector3(0, 0, 1e4));
    const reach = u.peak.div(PEAK);
    // One of the thread's pixels in the screen's.
    const dot = float(1).div(tall).div(page.px).mul(c.pixelRatio);

    // ---- small lettering ---------------------------------------------------------------------

    const lines = sheetOf(paintLines, { mipmaps: false });
    lines.fit(LINE_WIDE, LINES.length * ROW);
    // How large a dot is in what is being lettered, in the thread's pixels. Under a whole one it
    // cannot be read, and is left out.
    let legible = { size: float(1), shown: float(1) };
    // A line set in dots, `p` in the space it stands in, with its first dot at (x, y): how much
    // the letters cover the point, and how much they and their edge do. A line given as a
    // number in the shader is one of those that stand against the right edge, which is x 0.
    const typed = (p, line, x, y, big = 1) => {
      const known = typeof line === 'string';
      const at = p.sub(vec2(known ? float(x) : float(0), y)).div(big).toVar();
      const across = known ? at.x.add(2) : at.x.add(LINE_WIDE + 6);
      const from = known ? 0 : LINE_WIDE - 170;
      const within = across.greaterThan(from).and(across.lessThan(LINE_WIDE)).and(at.y.greaterThan(-1)).and(at.y.lessThan(ROW - 2));
      const n = known ? lineOf(line) : line;
      // Read so that a dot is square and sharp however it is turned.
      const t = vec2(across, at.y.add(1).add(float(n).mul(ROW))).sub(0.5).toVar();
      const f = clamp(fract(t).sub(0.5).mul(dot.mul(legible.size).mul(big)).add(0.5), 0, 1);
      const uv = floor(t).add(f).add(0.5).div(vec2(LINE_WIDE, LINES.length * ROW));
      const read = texture(lines.texture, vec2(uv.x, uv.y.oneMinus())).level(0).rg;
      return select(within, read, vec2(0)).mul(legible.shown);
    };
    const { pictures, mask, pointsTo, dispose: forget } = createPictures({ c, ears, typed, dot, past, burst });

    // ---- the light on the page -----------------------------------------------------------------

    // The signatures in view, as lamps: each one's box on the page (its left, top, width and
    // height from the picture's middle, y down), its colour with how strongly it shines, and
    // whether it is the one of spikes.
    const lampBoxes = Array.from({ length: LAMPS }, () => new Vector4(0, 0, 1, 1));
    const lampTints = Array.from({ length: LAMPS }, () => new Vector4());
    const lampSpikes = Array.from({ length: LAMPS }, () => new Vector4());
    const boxes = uniformArray(lampBoxes);
    const tints = uniformArray(lampTints);
    const spiked = uniformArray(lampSpikes);
    // What reaches the point `t`: light, and in w how much of it a signature's shadow takes.
    const shone = Fn(([t]) => {
      const sum = vec3(0).toVar();
      const shade = float(0).toVar();
      for (let k = 0; k < LAMPS; k++) {
        const box = boxes.element(int(k)).toVar();
        const tint = tints.element(int(k)).toVar();
        const off = length(max(max(box.xy.sub(t), t.sub(box.xy.add(box.zw))), 0)).toVar();
        // Out of each part of its edge comes its own part of the spectrum, the bass at the left.
        // Further off they run together.
        const by = mix(ears.heard(t.x.sub(box.x).div(box.z)), signals.level.mul(0.75), smoothstep(0, 46, off)).toVar();
        const glow = exp(off.div(by.mul(34).add(6)).negate()).mul(by.mul(0.5).add(0.025)).toVar();
        // The spikes let light out between them, in rays that reach further on the beat, and each
        // lights the page about its point.
        const from = t.sub(box.xy.add(box.zw.mul(vec2(HUB[0], HUB[1])))).toVar();
        const r = length(from).toVar();
        const { band, off: aside } = pointsTo(from.x, from.y.negate());
        const own = ears.heard(band).toVar();
        const rays = aside.mul(signals.beat.add(burst.mul(1.4)).mul(0.62)).mul(exp(r.div(signals.beat.mul(90).add(110)).negate()));
        const pool = aside.oneMinus().mul(own.pow(2)).mul(exp(abs(r.sub(own.mul(190).add(50))).mul(-0.022))).mul(0.42);
        glow.addAssign(rays.add(pool).mul(spiked.element(int(k)).x));
        sum.addAssign(tint.rgb.mul(glow).mul(tint.w));
        // A picture lies a little proud of the page, more so on the beat.
        const lift = signals.beat.mul(5).add(4);
        const under = t.sub(vec2(lift.mul(0.7), lift)).toVar();
        const dark = length(max(max(box.xy.sub(under), under.sub(box.xy.add(box.zw))), 0));
        shade.assign(max(shade, smoothstep(0, lift.add(3), dark).oneMinus().mul(0.5).mul(smoothstep(0, 0.2, tint.w))));
      }
      // A drop's ring, running out.
      const ring = length(t.sub(shock.xy)).sub(shock.z).toVar();
      sum.addAssign(mix(tints.element(int(0)).rgb, vec3(1), 0.35).mul(exp(ring.max(0).mul(-0.09)).mul(exp(ring.min(0).mul(0.013)))).mul(burst).mul(0.8));
      return vec4(sum, shade);
    });
    // A surface of the page under that light: a dark page is lit, a light one stained.
    const lit = (rgb, t, edge) => {
      const lamp = shone(t).toVar();
      const strong = edge.mul(2.6).add(0.6);
      const night = rgb.mul(lamp.w.oneMinus()).add(lamp.rgb.mul(strong).mul(rgb.mul(2.2).add(0.45)));
      const most = max(lamp.r, max(lamp.g, lamp.b)).max(1e-3);
      const day = rgb.mul(lamp.w.mul(0.6).oneMinus()).mul(mix(vec3(1), lamp.rgb.div(most), clamp(most.mul(1.05), 0, 0.72)));
      return mix(night, day, light);
    };

    // The page round the thread, finely ruled.
    group.add(page.sheet((p) => Fn(() => {
      const q = p.mul(tall);
      const t = vec2(q.x.mul(ct).add(q.y.mul(st)), q.x.mul(st).sub(q.y.mul(ct))).toVar();
      const ruled = smoothstep(2, 3, mod(t.x.sub(t.y), 6));
      return lit(mix(background.mul(ruled.mul(-0.06).add(0.42)), mix(deep, background, ruled.mul(-0.06).add(0.62)), light), t, float(0));
    })(), { order: 0 }));

    // ---- the posts -----------------------------------------------------------------------------

    // A panel's tone, 0 to 1, as a colour. On a dark palette from well under the ground's to near
    // the ink's; on a light one the pale skin such pages came in: white and the ground's by turns,
    // and the bars over the posts in the palette's own.
    const toned = (v) => {
      const dark = mix(mix(background.mul(0.35), background.mul(1.5).add(deep.mul(0.06)), smoothstep(0, 0.5, v)), mix(background, mix(deep, ink, 0.3), 0.62), smoothstep(0.42, 1, v));
      const line = mix(deep, background, 0.25);
      const bar = deep.mul(v.sub(0.5).mul(3.4).add(0.75));
      const pale = mix(mix(mix(mix(line, mix(background, vec3(1), 0.72), smoothstep(0.1, 0.18, v)), background, smoothstep(0.27, 0.32, v)), bar, smoothstep(0.39, 0.44, v)), vec3(1), smoothstep(0.76, 0.83, v));
      return mix(dark, pale, light);
    };
    // A sheet of the page: `high` of its canvas's `canvas` pixels are shown, with its top at `at`
    // down the picture; `online`, if it is a post, is how brightly its lamp burns.
    const paneOf = ({ sheet, high, canvas, at: top, online }) => page.marks(1, {
      order: 1, material: { transparent: false },
      colour: ({ at }) => Fn(() => {
        const q = vec2(at.x.mul(WIDE), at.y.oneMinus().mul(high)).toVar();
        const read = texture(sheet.texture, vec2(at.x, q.y.div(canvas).oneMinus())).toVar();
        const rgb = lit(toned(read.g), vec2(q.x.add(left), q.y.add(top)), smoothstep(0.7, 0.86, read.g)).toVar();
        // Lettering on a bar is white where the bar is a colour.
        const onBar = online ? light.mul(smoothstep(BAR - 0.5, BAR, q.y).oneMinus()) : float(0);
        rgb.assign(mix(rgb, mix(ink, vec3(1), onBar), read.r.clamp(0, 1)));
        rgb.assign(mix(rgb, mix(mix(hot, ink, 0.12), vec3(1), onBar), read.b.clamp(0, 1)));
        if (online) {
          // The lamp by the name: on line, and lit by the beat.
          const lamp = length(q.sub(vec2(MEMBER - 13, BAR + 13))).toVar();
          const green = vec3(0.12, 0.85, 0.2);
          rgb.assign(mix(rgb, green.mul(signals.beat.mul(1.6).add(0.45)).mul(online), smoothstep(3, 3.6, lamp).oneMinus()));
          rgb.addAssign(green.mul(exp(lamp.mul(-0.22))).mul(signals.beat).mul(0.5).mul(light.oneMinus()).mul(online));
        }
        return vec4(rgb, 1);
      })(),
    });
    // The look is built again when the page turns from dark to light, so this holds.
    const pale = light.value > 0.5;
    // The posts on hand: each has a canvas, painted when a post is put there.
    const slots = Array.from({ length: SLOTS }, () => {
      const slot = { n: -1, post: null, smiles: [], scale: 0, at: uniform(0), high: uniform(TALLEST), online: uniform(1) };
      slot.sheet = sheetOf((ctx, w) => { if (slot.post) slot.smiles = paintPost(ctx, slot.post, w / WIDE, pale); });
      slot.sheet.fit(WIDE, TALLEST);
      slot.pane = paneOf({ sheet: slot.sheet, high: slot.high, canvas: TALLEST, at: slot.at, online: slot.online });
      group.add(slot.pane.mesh);
      return slot;
    });
    // The post the strip under the thread was painted for.
    let latest = 0;
    const strip = { at: uniform(0), sheet: sheetOf((ctx, w) => paintStrip(ctx, latest, w / WIDE, pale)) };
    strip.sheet.fit(WIDE, STRIP);
    strip.pane = paneOf({ sheet: strip.sheet, high: float(STRIP), canvas: STRIP, at: strip.at });
    group.add(strip.pane.mesh);

    // How many posts each member has, which goes up by one on every beat: a strip of figures for
    // every slot, laid over the page.
    const COUNT = [66, 13];
    let tally = 0;
    const milestones = new Map();
    const countOf = (post) => post.posts + tally;
    const counts = sheetOf((ctx, w, h) => {
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, w, h);
      const high = h / SLOTS;
      slots.forEach(({ post }, i) => {
        if (!post) return;
        const round = milestones.get(post.by);
        const words = (round ?? countOf(post)).toLocaleString('en-GB') + (round ? '!!' : '');
        ctx.fillStyle = round ? '#ff0' : '#f00';
        ctx.font = `bold ${high * 0.72}px Verdana, Tahoma, Geneva, sans-serif`;
        ctx.fillText(words, 2, (i + 0.78) * high, w - 4);
      });
    }, { mipmaps: false });
    counts.fit(COUNT[0] * 4, COUNT[1] * 4 * SLOTS);
    const figures = page.marks(SLOTS, {
      order: 2,
      colour: ({ at, n }) => Fn(() => {
        const read = texture(counts.texture, vec2(at.x, at.y.add(float(SLOTS - 1).sub(n)).div(SLOTS))).toVar();
        return vec4(mix(ink, hot, max(read.g, signals.beat.mul(light.oneMinus()))), read.r);
      })(),
    });
    figures.count(SLOTS);
    group.add(figures.mesh);

    // The faces, sixteen dots square, in a frame of FRAME: each stands before the sound in its
    // own colour, and hops on the beat. `a` is its number and `b` the colour.
    const FRAME = 22;
    const portraits = sheetOf(paintFaces, { mipmaps: false });
    portraits.texture.magFilter = NearestFilter;
    portraits.texture.minFilter = NearestFilter;
    portraits.fit(FACE * FACES.length, FACE);
    const faces = page.marks(SLOTS, {
      order: 2, material: { transparent: false },
      colour: ({ at, a, b }) => Fn(() => {
        const cell = floor(at.mul(FRAME)).toVar();
        const column = cell.x.add(0.5).div(FRAME);
        const level = ears.heard(abs(column.sub(0.5)).mul(2));
        const rgb = mix(b.rgb.mul(0.2), b.rgb.mul(0.85), select(cell.y.add(0.5).div(FRAME).lessThan(level.mul(0.94)), float(1), float(0))).toVar();
        const hop = floor(signals.beat.mul(2.4));
        const own = vec2(cell.x.sub(3), float(18).add(hop).sub(cell.y)).toVar();
        const inside = own.x.greaterThanEqual(0).and(own.x.lessThan(FACE)).and(own.y.greaterThanEqual(0)).and(own.y.lessThan(FACE));
        const read = texture(portraits.texture, vec2(own.x.add(0.5).add(a.x.mul(FACE)).div(FACE * FACES.length), own.y.add(0.5).div(FACE).oneMinus())).level(0).toVar();
        return vec4(mix(rgb, read.rgb.pow(2.2), select(inside, read.a, float(0))), 1);
      })(),
    });
    group.add(faces.mesh);
    // Beside each a ladder of green lamps, how well thought of they are: a band to a member.
    const PIPS = 9;
    const esteem = page.marks(SLOTS, {
      order: 2,
      colour: ({ at, size, a }) => Fn(() => {
        const rung = floor(at.y.mul(PIPS)).toVar();
        const f = at.mul(vec2(1, PIPS)).sub(vec2(0, rung)).toVar();
        const on = select(rung.add(0.5).div(PIPS).lessThan(ears.heard(a.x)), float(1), float(0.13));
        const tint = mix(vec3(0.1, 0.8, 0.16), hot, smoothstep(0.7, 0.8, rung.div(PIPS)));
        const edge = min(min(f.x, f.x.oneMinus()).mul(size.x), min(f.y, f.y.oneMinus()).mul(size.y.div(PIPS))).mul(tall);
        return vec4(mix(tint.mul(0.05), tint.mul(on), smoothstep(0.7, 1.1, edge)), smoothstep(0.2, 0.7, edge));
      })(),
    });
    group.add(esteem.mesh);

    // The emoticon: a yellow loudspeaker with eyes, whose mouth is its cone.
    const smiles = page.marks(6, {
      order: 2,
      colour: ({ at }) => Fn(() => {
        const g = floor(at.mul(17)).sub(8).toVar();
        const square = max(abs(g.x), abs(g.y)).toVar();
        const corner = abs(g.x).add(abs(g.y));
        const body = square.lessThan(8).and(corner.lessThan(13));
        const shell = square.lessThan(7).and(corner.lessThan(12));
        const cone = length(g.sub(vec2(0, -2))).toVar();
        const wide = floor(ears.heard(0.06).mul(3).add(2.2)).toVar();
        const rgb = mix(vec3(1, 0.42, 0.02), vec3(1, 0.74, 0.05), smoothstep(-7, 5, g.y)).toVar();
        rgb.assign(select(shell, rgb, vec3(0.16, 0.05, 0)));
        rgb.assign(select(cone.lessThan(wide.add(0.6)), vec3(0.09, 0.03, 0.01), rgb));
        rgb.assign(select(cone.lessThan(wide.sub(1.2)), vec3(0.6, 0.12, 0.06), rgb));
        rgb.assign(select(abs(abs(g.x).sub(3)).lessThan(0.6).and(abs(g.y.sub(4.5)).lessThan(1)), vec3(0.05, 0.02, 0), rgb));
        return vec4(rgb, select(body, float(1), float(0)));
      })(),
    });
    group.add(smiles.mesh);

    // ---- the signatures --------------------------------------------------------------------------

    // `a` is a banner's width and height in the thread's pixels, and whether it is a large one.
    const banners = Object.fromEntries(Object.entries(pictures).map(([kind, picture]) => {
      const mark = page.marks(2, {
        order: 3, depth: -0.08,
        colour: ({ at, a }) => Fn(() => {
          const q = vec2(at.x.mul(a.x), at.y.oneMinus().mul(a.y)).toVar();
          const k = a.y.div(BANNER).toVar();
          const strips = kind === 'bars';
          legible = strips ? { size: float(1), shown: float(1) } : { size: k, shown: smoothstep(0.7, 0.9, k) };
          const p = q.div(k).toVar();
          const seen = picture({ p, W: a.x.div(k).toVar(), dots: dot.mul(k).toVar(), q, w: a.x, h: a.y, big: a.z.greaterThan(0.5) });
          if (strips) return seen;
          const edge = min(min(q.x, a.x.sub(q.x)), min(q.y, a.y.sub(q.y)));
          const rim = kind === 'spikes' ? mix(teal, vec3(1), 0.3).mul(0.6) : vec3(0.004);
          return vec4(mix(rim, seen, smoothstep(0.7, 1.2, edge)), 1);
        })(),
      });
      group.add(mark.mesh);
      return [kind, mark];
    }));

    // ---- what comes out of its box -----------------------------------------------------------------

    // Strands laid along their curves in the vertex shader, two banners' worth. `finish` colours
    // the metal, from what a pixel needs to know.
    const strandsOf = (set, finish) => {
      const strip = new InstancedBufferGeometry();
      const at = [];
      const index = [];
      const n = ACROSS.length;
      for (let k = 0; k <= STEPS; k++) for (const x of ACROSS) at.push(k / STEPS, x, 0);
      for (let k = 0; k < STEPS; k++) for (let j = 0; j < n - 1; j++) { const a = k * n + j; index.push(a, a + 1, a + n, a + 1, a + n + 1, a + n); }
      strip.setAttribute('position', new Float32BufferAttribute(at, 3));
      strip.setIndex(index);
      const most = set.length * 2;
      const held = (each) => new InstancedBufferAttribute(new Float32Array(Array.from({ length: most }, (_, i) => each(set[i % set.length], i % set.length)).flat()), 4);
      strip.setAttribute('shaped', held((s) => [s.angle, s.rest, s.reach, s.half]));
      strip.setAttribute('hears', held((s, i) => [(s.band + 0.5) / BANDS, s.bend, i, s.blade]));
      strip.setAttribute('rooted', held((s) => [s.root[0], s.root[1], 0, 0]));
      const homes = held(() => [0, 0, 0, 0]).setUsage(DynamicDrawUsage);
      strip.setAttribute('home', homes);
      strip.instanceCount = most;
      made.push(strip);

      // Where a point of a strand is, in heights, and what its pixels need to know.
      const laid = (shadow) => {
        const s = positionGeometry.x;
        const x = positionGeometry.y;
        const own = attribute('shaped', 'vec4');
        const by = attribute('hears', 'vec4');
        const home = attribute('home', 'vec4');
        const root = attribute('rooted', 'vec4').xy;
        const blade = by.w;
        const level = ears.heard(by.x).pow(RAISED).toVar();
        const long = own.y.add(own.z.mul(level).mul(reach).mul(burst.mul(THROWN).add(1))).toVar();
        const a = own.x.add(TILT).add(sin(time.mul(0.31).add(by.z.mul(1.7))).mul(mix(0.05, 0.02, blade))).toVar();
        const way = vec2(cos(a), sin(a)).toVar();
        const side = vec2(way.y.negate(), way.x).toVar();
        const bend = by.y.add(sin(time.mul(0.43).add(by.z)).mul(0.12)).toVar();
        const at = way.mul(s.mul(long)).add(side.mul(bend.mul(s).mul(s).mul(long).mul(0.55))).toVar();
        at.addAssign(vec2(root.x.mul(ct).sub(root.y.mul(st)), root.x.mul(st).add(root.y.mul(ct))));
        const along = normalize(way.add(side.mul(bend.mul(s).mul(1.1)))).toVar();
        const beside = vec2(along.y.negate(), along.x).toVar();
        // It swells out of its root, thins to a point, and carries what its band did as swellings; a
        // blade is pointed at both ends.
        const widthAt = (v) => {
          const was = ears.at(by.x, v.mul(RUN_OUT).mul(past));
          const grown = mix(smoothstep(0, 0.16, v).mul(0.45).add(0.55), smoothstep(-0.05, 0.34, v), blade);
          return own.w.mul(grown).mul(max(v.oneMinus(), 0).pow(mix(0.85, 1.15, blade))).mul(was.mul(v).mul(mix(1.5, 0.8, blade)).add(0.8)).add(0.3);
        };
        const wide = widthAt(s).toVar();
        const thins = shadow ? float(0) : widthAt(s.add(0.012)).sub(widthAt(s.sub(0.012).max(0))).div(0.024).div(long);
        // A shadow falls further off the further a strand stands out, and spreads.
        const lift = shadow ? vec2(7, -12).mul(s.mul(level).mul(2).add(0.4)) : vec2(0);
        const drawn = shadow ? wide.mul(1.2).add(s.mul(level).mul(5)).add(2) : wide;
        return { spot: home.xy.add(at.add(beside.mul(x).mul(drawn)).add(lift).div(tall)), along, thins, level, show: home.z, band: by.x };
      };
      const strand = (build, order) => {
        const material = page.plain({ transparent: true, side: DoubleSide });
        build(material);
        const mesh = new Mesh(strip, material);
        mesh.frustumCulled = false;
        mesh.renderOrder = order;
        made.push(material);
        group.add(mesh);
      };
      const nowhere = vec4(2, 2, 2, 1);
      strand((material) => {
        const vDark = varyingProperty('float', 'vDark');
        material.vertexNode = Fn(() => {
          const l = laid(true);
          vDark.assign(mix(0.62, 0.36, positionGeometry.x.mul(l.level)));
          return select(l.show.greaterThan(0.5), page.onPage(l.spot), nowhere);
        })();
        const x = varying(positionGeometry.y);
        const s = varying(positionGeometry.x);
        material.fragmentNode = vec4(0, 0, 0, x.mul(x).oneMinus().mul(vDark).mul(smoothstep(0, 0.12, s)).mul(light.mul(-0.35).add(1)));
      }, 4);
      strand((material) => {
        const vWay = varyingProperty('vec4', 'vWay');
        const vOf = varyingProperty('vec3', 'vOf');
        material.vertexNode = Fn(() => {
          const l = laid(false);
          vWay.assign(vec4(l.along, l.thins, l.level));
          vOf.assign(vec3(positionGeometry.xy, l.band));
          return select(l.show.greaterThan(0.5), page.onPage(l.spot, STANDS), nowhere);
        })();
        material.fragmentNode = Fn(() => {
          const along = normalize(vWay.xy).toVar();
          const x = clamp(vOf.y, -1, 1).toVar();
          const rgb = finish({ s: vOf.x, x, along, beside: vec2(along.y.negate(), along.x), thins: vWay.z, band: vOf.z });
          return vec4(rgb, clamp(abs(vOf.y).oneMinus().div(fwidth(vOf.y).max(1e-4)), 0, 1));
        })();
      }, 5);
      // Puts banner number `k`'s strands at a point in heights, or takes them away.
      return (k, spot) => {
        for (let i = k * set.length; i < (k + 1) * set.length; i++) homes.array.set(spot ? [spot[0], spot[1], 1, 0] : [0, 0, 0, 0], i * 4);
        homes.needsUpdate = true;
      };
    };

    // Round chrome in a dark studio, lit from the hub, and along its lower edge by its own band.
    const standSpikes = strandsOf(spikes(), ({ s, x, along, beside, thins, band }) => {
      const nz = sqrt(max(x.mul(x).oneMinus(), 0)).toVar();
      const n = normalize(vec3(beside.mul(x).sub(along.mul(thins).mul(nz)), nz.add(0.02))).toVar();
      const d = n.xy.mul(n.z.mul(2)).toVar();
      const y = d.y.add(d.x.mul(0.35)).add(s.sub(0.5).mul(0.2)).toVar();
      const rgb = mirrored(y, clamp(fwidth(y).mul(0.8), 0.015, 0.5), teal).toVar();
      rgb.addAssign(hot.mul(exp(s.mul(-9))).mul(signals.beat.mul(1.2).add(0.35)).mul(smoothstep(-0.8, 0.2, d.x.mul(along.x).add(d.y.mul(along.y))).oneMinus()));
      rgb.addAssign(mix(teal, vec3(1), 0.2).mul(ears.at(band, s.mul(RUN_OUT).mul(past))).mul(smoothstep(-0.75, -0.25, y).oneMinus()).mul(0.9));
      return rgb.mul(smoothstep(0, 0.1, s).mul(0.75).add(0.25));
    });
    // Ground blades with a ridge down the middle: one face in the light and one out of it.
    const standWings = strandsOf(wings(), ({ s, x, along, beside, thins, band }) => {
      const to = smoothstep(-0.06, 0.06, x).mul(2).sub(1);
      const n = normalize(vec3(beside.mul(to).mul(0.62).sub(along.mul(thins)), 0.78)).toVar();
      const d = n.xy.mul(n.z.mul(2));
      const y = d.y.add(d.x.mul(0.3)).add(s.sub(0.4).mul(0.35)).toVar();
      const violet = vec3(0.42, 0.2, 0.95);
      const rgb = mirrored(y, float(0.09), violet).mul(0.85).toVar();
      rgb.addAssign(mix(violet, vec3(1, 0.5, 0.9), 0.35).mul(ears.at(band, s.mul(RUN_OUT).mul(past)).pow(1.5)).mul(smoothstep(-0.5, 0.1, y).oneMinus()).mul(1.15));
      // The edges are honed.
      rgb.addAssign(vec3(0.9, 0.85, 1).mul(smoothstep(0.72, 0.9, abs(x))).mul(0.35));
      return rgb.mul(smoothstep(0, 0.2, s).mul(0.7).add(0.3));
    });
    const knot = page.marks(KNOT.length * 2, {
      order: 6, depth: STANDS,
      colour: ({ from, size, a }) => Fn(() => {
        const p = from.div(size.x.mul(0.5)).toVar();
        const r = length(p).toVar();
        const nz = sqrt(max(r.mul(r).oneMinus(), 0)).toVar();
        const y = p.y.mul(nz).mul(2).add(p.x.mul(nz).mul(0.5)).add(sin(p.x.mul(5).add(a.x)).mul(0.05)).toVar();
        const rgb = mix(teal.mul(smoothstep(-1, -0.1, y).oneMinus().mul(0.35)).add(0.004), mix(vec3(1.2), teal.mul(0.12), smoothstep(0, 0.6, y)), smoothstep(-0.03, 0.03, y)).toVar();
        rgb.addAssign(vec3(1.5).mul(smoothstep(0.16, 0.24, length(p.sub(vec2(-0.3, 0.5)))).oneMinus()));
        rgb.addAssign(hot.mul(smoothstep(0.55, 1, r)).mul(signals.beat.mul(0.9).add(burst).add(0.2)));
        return vec4(rgb, clamp(r.oneMinus().div(fwidth(r)), 0, 1));
      })(),
    });
    group.add(knot.mesh);
    const masks = page.marks(2, { order: 6, depth: STANDS, colour: ({ at }) => Fn(() => mask(at))() });
    group.add(masks.mesh);

    // ---- from frame to frame ---------------------------------------------------------------------

    // Every post so far, laid out, each with where its top is down the whole thread.
    const thread = [];
    const known = (n) => {
      while (thread.length <= n) {
        const last = thread.at(-1);
        thread.push({ ...postAt(thread.length), top: last ? last.top + last.tall + GAP : 0 });
      }
      return thread[n];
    };
    let from = null;
    // Where the view stands down the thread once it has leant in, and how far in it is, 0 to 1.
    let view = 0;
    let leant = 0;
    let speed = 0;
    let stood = 0;
    // How much sound the thread has had, in seconds, and whether a beat has come this frame.
    let heard = 0;
    let struck = false;
    let beatsSeen = null;
    let falling = false;
    let held = 0;
    let scale = 1;
    // What each member's face stands before.
    const colours = Object.fromEntries(Object.keys(MEMBERS).map((name, i) => [name, [0.12 + 0.5 * ((i * 0.37) % 1), 0.18 + 0.4 * ((i * 0.61 + 0.3) % 1), 0.3 + 0.5 * ((i * 0.23 + 0.5) % 1), 0]]));

    // How large the thread is on this screen.
    function measure() {
      const { x, y } = c.resolution.value;
      const aspect = x / Math.max(1, y);
      tall.value = Math.min(Math.max(USUAL, NARROWEST / aspect), Math.max(WIDEST / aspect, 200));
      left.value = -Math.min((tall.value * aspect) / 2 + 1, WIDE / 2);
      scale = Math.max(1, Math.round(Math.min(SHARPEST, (y / tall.value) * 1.05) * 4) / 4);
    }

    function count(dt) {
      const { beats } = signals;
      if (beatsSeen === null) beatsSeen = beats.value;
      const fresh = Math.max(beats.value - beatsSeen, 0);
      beatsSeen = beats.value;
      struck = fresh > 0;
      let changed = fresh > 0;
      if (fresh) {
        for (const { post } of slots) {
          if (!post) continue;
          const round = Math.floor((countOf(post) + fresh) / 100) * 100;
          if (round > countOf(post)) { milestones.set(post.by, round); held = MILESTONE; }
        }
        tally += fresh;
      }
      if (held > 0) {
        held -= dt;
        if (held <= 0) { milestones.clear(); changed = true; }
      }
      if (changed) counts.paint();
    }

    function move(dt) {
      const { drop, silence } = signals;
      // In silence the thread stands still.
      const sounding = silence.value > 0.5 ? 0 : dt;
      stood += sounding;
      heard += sounding;
      const falls = drop.value > 0.8 && !falling;
      falling = drop.value > 0.3;
      if (falls) {
        burst.value = 1;
        const [box] = lampBoxes;
        shock.value.set(box.x + box.z * HUB[0], box.y + box.w * HUB[1], 0);
      }
      burst.value = follow(burst.value, 0, dt, BURST);
      shock.value.z += RUNS * dt;
      const late = heard - dueAt(latest + 1);
      if ((struck && late > 0) || late > LATE || (falls && stood > SETTLED && !endsAt(latest))) {
        latest++;
        stood = 0;
        strip.sheet.paint();
      }
      // The newest post stands at the foot, but the first is never drawn down off the top.
      const footOf = (n) => known(n).top + known(n).tall + GAP + STRIP + UNDER - tall.value;
      if (from === null) {
        // It opens at the top of the thread, with as many posts there as the picture has room for.
        const first = latest;
        while (footOf(latest + 1) <= -ABOVE) latest++;
        if (latest !== first) strip.sheet.paint();
        from = Math.max(footOf(latest), -ABOVE);
        heard = dueAt(latest);
      }
      const rest = Math.max(footOf(latest), -ABOVE);
      // The spring, in steps short enough for it to stay in hand after a stall.
      const hard = burst.value > 0.2 ? 1 : 0;
      for (let over = Math.min(dt, 0.25); over > 0; over -= 1 / 120) {
        const step = Math.min(over, 1 / 120);
        speed += ((rest - from) * SPRING[hard] ** 2 - 2 * DAMPED[hard] * SPRING[hard] * speed) * step;
        from += speed * step;
      }
    }

    // Turns the size and place `measure` and `move` have found into those of the view leant in.
    function lean(dt) {
      leant = follow(leant, burst.value > 0.12 ? 1 : 0, dt, LEANS);
      view = from;
      if (leant < 0.001) return;
      let star = latest;
      while (star > 0 && !known(star).big) star--;
      const { top, sig } = known(star);
      if (!sig) return;
      const closer = 1 + CLOSER * leant;
      const kept = (1 - TOWARDS * leant) / closer;
      const [x, y] = [sig.x + sig.w / 2, top + sig.y + sig.h / 2];
      const across = (left.value + x) * kept;
      const down = (y - from - tall.value / 2) * kept;
      tall.value /= closer;
      // The page's left edge stays out of the picture.
      left.value = Math.min(across - x, -Math.min((tall.value * c.resolution.value.x) / Math.max(1, c.resolution.value.y) / 2 + 1, WIDE / 2));
      view = y - down - tall.value / 2;
    }

    // The slot post `n` is in: one is painted for it if it is in none.
    function slotFor(n) {
      let slot = slots.find((s) => s.n === n);
      if (slot && slot.scale === scale) return slot;
      slot ??= slots.reduce((far, s) => (Math.abs(s.n - latest) > Math.abs(far.n - latest) ? s : far));
      Object.assign(slot, { n, post: known(n), scale });
      slot.high.value = slot.post.tall;
      slot.online.value = slot.post.sig?.kind === 'broken' ? 0.2 : 1;
      if (!slot.sheet.fit(WIDE * scale, TALLEST * scale)) slot.sheet.paint();
      counts.paint();
      return slot;
    }

    function lay() {
      const T = tall.value;
      // A point of the thread, from the picture's middle with y down, in heights.
      const put = (x, y) => [(x * ct + y * st) / T, (x * st - y * ct) / T];
      const box = (x, y, w, h) => { const [X, Y] = put(x + w / 2, y + h / 2); return { x: X, y: Y, w: w / T, h: h / T, turn: TILT }; };
      for (const banner of Object.values(banners)) banner.count(0);
      for (const { pane } of slots) pane.count(0);
      for (let i = 0; i < SLOTS; i++) figures.set(i, {});
      const shown = {};
      let [lamp, smile, face] = [0, 0, 0];
      for (let n = latest; n >= 0; n--) {
        const post = known(n);
        const top = post.top - view - T / 2;
        // A post out of the picture may still have its spikes in it.
        if (top + post.tall < T * -0.5 - 130 || face >= SLOTS - 1) break;
        if (top > T * 0.5 + 30) continue;
        const slot = slotFor(n);
        const own = (x, y, w, h) => box(left.value + x, top + y, w, h);
        slot.at.value = top;
        slot.pane.set(0, own(0, 0, WIDE, post.tall));
        slot.pane.count(1);
        figures.set(slots.indexOf(slot), own(37, BAR + 136, ...COUNT));
        faces.set(face, { ...own(11, BAR + 38, 64, 64), a: [post.face, 0, 0, 0], b: colours[post.by] });
        esteem.set(face, { ...own(82, BAR + 38, 9, 64), a: [(post.face * 0.37 + 0.08) % 1, 0, 0, 0] });
        face++;
        for (const [x, y] of slot.smiles) if (smile < 6) smiles.set(smile++, own(x - 8.5, y - 8.5, 17, 17));
        if (!post.sig || post.sig.kind === 'broken') continue;
        const { x, y, w, h, kind, big } = post.sig;
        const nth = shown[kind] ?? 0;
        if (nth > 1) continue;
        shown[kind] = nth + 1;
        banners[kind].set(nth, { ...own(x, y, w, h), a: [w, h, big ? 1 : 0, 0] });
        banners[kind].count(nth + 1);
        if (lamp < LAMPS) {
          lampBoxes[lamp].set(left.value + x, top + y, w, h);
          const [r, g, b] = LIGHTS[kind] ?? (kind === 'spikes' ? stops[1] : stops[2]).value.toArray();
          lampTints[lamp].set(r, g, b, big ? 1 : 0.55);
          lampSpikes[lamp].x = kind === 'spikes' ? 1 : 0;
          lamp++;
        }
        const middle = ([across, down]) => [left.value + x + w * across, top + y + h * down];
        if (kind === 'spikes') {
          const [X, Y] = middle(HUB);
          standSpikes(nth, put(X, Y));
          KNOT.forEach(([dx, dy, r], i) => { const [kx, ky] = put(X + dx, Y + dy); knot.set(nth * KNOT.length + i, { x: kx, y: ky, w: (r * 2) / T, h: (r * 2) / T, a: [i * 2.1, 0, 0, 0] }); });
        } else if (kind === 'tribal') {
          const [X, Y] = middle(CHEST);
          standWings(nth, put(X, Y));
          masks.set(nth, box(X - MASK / 2, Y - MASK / 2, MASK, MASK));
        }
      }
      for (let k = lamp; k < LAMPS; k++) lampTints[k].set(0, 0, 0, 0);
      const [spiky, winged] = [shown.spikes ?? 0, shown.tribal ?? 0];
      for (let k = spiky; k < 2; k++) standSpikes(k, null);
      for (let k = winged; k < 2; k++) standWings(k, null);
      knot.count(spiky * KNOT.length);
      masks.count(winged);
      faces.count(face);
      esteem.count(face);
      smiles.count(smile);
      const post = known(latest);
      strip.at.value = post.top + post.tall + GAP - view - T / 2;
      strip.sheet.fit(WIDE * scale, STRIP * scale);
      strip.pane.set(0, box(left.value, strip.at.value, WIDE, STRIP));
      strip.pane.count(1);
      // The next is painted while nothing moves, so that it is there when it is called for.
      if (stood > 1 && Math.abs(speed) < 1) slotFor(latest + 1);
    }

    return [{
      object: group,
      setRows: (rows) => { past.value = rows / ROWS; },
      frame: ({ dt }, ridge) => {
        const passed = Math.max(dt, 0);
        page.frame();
        ears.update(ridge, dt);
        measure();
        count(passed);
        move(passed);
        lean(passed);
        lay();
      },
      dispose: () => {
        page.dispose();
        ears.dispose();
        forget();
        for (const { sheet } of slots) sheet.dispose();
        for (const each of [lines, counts, portraits, strip.sheet, ...made]) each.dispose();
      },
    }];
  },
};
