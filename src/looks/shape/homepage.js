// Somebody's home page, never finished: over a tiled wallpaper that shimmers with what was heard
// stands WELCOME in swollen letters whose tops are the live spectrum, drawn out behind them in
// rainbow by what the spectrum has just been. Under it is a page of coarse pixels, on which every
// lamp, meter and button belongs to a band, navvies dig on the beat, a counter counts it and the
// foot of the page is on fire. On a drop the page congratulates its visitor.
import { Group, NearestFilter, Vector2 } from 'three/webgpu';
import { Break, Fn, If, Loop, abs, clamp, dot, float, floor, fract, int, max, mix, mod, select, smoothstep, texture, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { follow } from '../lib/backdrop-kit.js';
import { BANDS, COUNTER, DIGGER, FIRE, INKS, MARQUEE, NOTICE, RUNNING, TAPE, pageOf, paintCounter, paintMarquee, paintNavvies, paintNotice, paintPage } from '../print/homepage-art.js';
import { dots } from '../print/bump-thread.js';
import { letter, measure } from '../print/lettering.js';
import { mx_fractal_noise_float } from '../lib/noise.js';
import { FLAT, createEars, createPage, sheetOf } from '../print/print.js';

const WORD = 'WELCOME';
const LOOK = { face: 'block', track: 0.04, stretch: 1 };
// The edge round the letters, as a share of their height.
const EDGE = 0.06;
// How many copies of the word stand behind it, how many rows of history lie between two, and how
// far the last stands to the right and up, in the page's pixels.
const DEEP = 26;
const ROWS_EACH = 1.6;
const BACK = [30, 34];
// How tall the word is in silence, as a share of its full height.
const LOWEST = 0.3;
// A tile of the wallpaper, in the page's pixels, and how fast it slides, in those a second.
const TILE = 32;
const SLIDES = 9;
// How fast the marquee runs, and the tape at rest and with the bass at its loudest, in the same.
const RUNS = 46;
const TAPE_RUNS = [14, 150];
// The guestbook moves on by a guest after so many beats.
const READS = 8;
// How many had come before.
const VISITORS = 412;
// How long the notice stays after a drop, and how long the burst takes to fade to a third, in seconds.
const NOTICED = 1.7;
const BURST = 0.5;
// The reach and rows settings at which things are as large and as long as is said here.
const PEAK = 0.6;
const ROWS = 100;

export default {
  name: 'homepage',
  // The ridge is not drawn: the page stands in for it.
  ridge: false,
  page: true,
  layout: FLAT,
  place: ({ along, height }) => vec3(along, height, 0),
  extras(c) {
    const { background, ink, light, time, signals, u } = c;
    // A colour that is nearly black is lifted, or nothing drawn in it would show as lit, and one that
    // is nearly white let down, so that white lettering can stand on it.
    const lightness = (rgb) => dot(rgb, vec3(0.21, 0.72, 0.07));
    const stops = c.stops.map((rgb) => mix(mix(rgb, vec3(1), 0.4), rgb, smoothstep(0.004, 0.04, lightness(rgb))).mul(smoothstep(0.75, 1, lightness(rgb)).mul(-0.45).add(1)));
    const group = new Group();
    const page = createPage(c);
    const ears = createEars(BANDS, { keeps: 96 });
    const past = uniform(1);
    const burst = uniform(0);
    const size = uniform(new Vector2(600, 390));
    const reach = u.peak.div(PEAK);
    const white = vec3(1);
    const night = mix(background.mul(0.22), mix(background, stops[0], 0.9).mul(0.12), light);

    // The page's colours, in the order of INKS.
    const table = [
      background, ink, stops[0], stops[1], stops[2], night, white,
      mix(background.mul(0.45), mix(background, white, 0.6), light), mix(vec3(0.42), stops[1], 0.12),
      mix(stops[1], stops[2], 0.6), mix(stops[0], stops[2], 0.5), mix(mix(stops[1], white, 0.35), stops[0].mul(0.7), light),
    ];
    const tone = (n) => table.reduce((last, colour, i) => (i ? select(n.equal(i), colour, last) : vec3(colour)), vec3(0));
    // A painted pixel's colour with its cover: one with a band is dark until that is loud enough.
    const shown = (read) => {
      const n = floor(read.r.mul(255 / 16).add(0.5));
      const band = floor(read.g.mul(255 / 8).add(0.5)).sub(1);
      const on = select(ears.heard(band.add(0.5).div(BANDS)).add(0.02).greaterThan(read.b), float(1.12), float(0.2));
      return vec4(tone(n).mul(select(band.greaterThan(-0.5), on, float(1))), select(n.greaterThan(INKS.none), float(1), float(0)));
    };
    const crisp = (draw) => {
      const sheet = sheetOf(draw, { mipmaps: false });
      sheet.texture.magFilter = NearestFilter;
      sheet.texture.minFilter = NearestFilter;
      return sheet;
    };
    // A box of the page's pixels, from its top left, as a place in the picture.
    const boxOf = (x, y, w, h) => {
      const { x: W, y: H } = size.value;
      return { x: (x + w / 2 - W / 2) / H, y: (H / 2 - y - h / 2) / H, w: w / H, h: h / H };
    };

    // ---- the page, with its wallpaper and its fire ---------------------------------------------

    let plan = pageOf(c.resolution.value.x, c.resolution.value.y);
    // Which guest the book is open at.
    let guest = 0;
    const whole = crisp((ctx) => paintPage(ctx, plan, guest));
    whole.fit(plan.W, plan.H);
    const running = crisp(paintMarquee);
    const long = dots(null, RUNNING, 0, 0) + 6;
    running.fit(long, MARQUEE);
    const [tape, belt, run] = [uniform(0), uniform(0), uniform(0)];
    const sheetSize = uniform(new Vector2(plan.W, plan.H));
    group.add(page.sheet((p) => Fn(() => {
      const at = floor(vec2(p.x.div(page.aspect).add(0.5), float(0.5).sub(p.y)).mul(size)).toVar();
      // The wallpaper: stars and diamonds in tiles, a column of them to a band, and each row of
      // them older than the one below.
      const slid = at.add(floor(vec2(time.mul(SLIDES), time.mul(SLIDES * 0.6)))).toVar();
      const q = abs(mod(slid, TILE).sub(TILE / 2 - 0.5)).toVar();
      const kind = mod(floor(slid.x.div(TILE)).add(floor(slid.y.div(TILE))), 3).toVar();
      const was = ears.at(abs(at.x.div(size.x).sub(0.5)).mul(2), size.y.sub(at.y).div(size.y).mul(34).mul(past)).toVar();
      const star = q.x.mul(q.y).add(max(q.x, q.y).mul(0.5)).lessThan(5.5).and(kind.lessThan(0.5));
      const diamond = abs(q.x.add(q.y).sub(10)).lessThan(1.6).and(kind.greaterThan(0.5)).and(kind.lessThan(1.5));
      const checked = mod(floor(slid.x.div(TILE / 2)).add(floor(slid.y.div(TILE / 2))), 2);
      const rgb = mix(background, mix(background, stops[0], 0.13), checked).toVar();
      rgb.assign(mix(rgb, mix(stops[2], stops[1], kind.min(1)), select(star.or(diamond), was.mul(0.75).add(0.16), float(0))));
      // The tape under the title goes by with the bass.
      const onTape = at.y.greaterThanEqual(tape).and(at.y.lessThan(tape.add(TAPE)));
      const stripe = fract(at.x.add(at.y).sub(floor(run)).div(16)).lessThan(0.5);
      rgb.assign(select(onTape, select(stripe, stops[2], night), rgb));
      // The marquee.
      const inBelt = at.y.greaterThanEqual(belt).and(at.y.lessThan(belt.add(MARQUEE)));
      const along = mod(at.x.add(floor(time.mul(RUNS))), long);
      const said = shown(texture(running.texture, vec2(along.add(0.5).div(long), at.y.sub(belt).add(0.5).div(MARQUEE).oneMinus())).level(0)).toVar();
      const across = mix(stops[0], stops[1], at.x.div(size.x));
      const belted = mix(across.mul(0.42), mix(across, white, 0.55), light);
      rgb.assign(select(inBelt, mix(belted, said.rgb, said.a), rgb));
      // The fire along the foot: as high as the sound is now, licked into tongues, and over it in
      // embers what it has just been.
      const up = size.y.sub(at.y).div(FIRE).toVar();
      const x = at.x.div(size.x).toVar();
      const lick = mx_fractal_noise_float(vec3(at.x.mul(0.09), up.mul(3).sub(time.mul(3.2)), time.mul(0.7)), 2).mul(0.24).mul(up.add(0.35));
      const inside = ears.heard(x).mul(0.86).add(0.12).add(lick).sub(up).toVar();
      const heat = floor(clamp(inside.mul(1.15), 0, 1).mul(5).add(mod(at.x.add(at.y), 2).mul(0.5))).div(5).toVar();
      const flame = mix(stops[0].mul(0.75), mix(stops[2], white, smoothstep(0.55, 1, heat)), smoothstep(0.05, 0.55, heat));
      const low = up.lessThan(1);
      const embers = select(low, ears.at(x, up.mul(16)).mul(up.oneMinus().max(0)).mul(0.5), float(0));
      rgb.assign(mix(rgb, mix(night, stops[0], embers), select(low, up.oneMinus().mul(0.9), float(0))));
      rgb.assign(select(inside.greaterThan(0), flame, rgb));
      const over = shown(texture(whole.texture, vec2(at.x.add(0.5).div(sheetSize.x), at.y.add(0.5).div(sheetSize.y).oneMinus())).level(0)).toVar();
      return mix(rgb, over.rgb, over.a);
    })()));

    // ---- the word ------------------------------------------------------------------------------------

    // Red is the letters, green the letters with an edge round them; they fill the canvas from its
    // foot to its top but for a margin.
    const full = measure(WORD, { size: 1, ...LOOK });
    const word = sheetOf((ctx, w, h) => {
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, w, h);
      const tall = h / (1 + EDGE * 2);
      ctx.setTransform(w / (full + EDGE * 2) / tall, 0, 0, 1, 0, 0);
      const where = { x: EDGE * tall, y: h - EDGE * tall, size: tall, ...LOOK };
      ctx.globalCompositeOperation = 'lighten';
      ctx.fillStyle = '#0f0';
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2;
        letter(ctx, WORD, { ...where, x: where.x + Math.cos(a) * EDGE * tall * 0.8, y: where.y + Math.sin(a) * EDGE * tall * 0.8 });
      }
      ctx.fillStyle = '#ff0';
      letter(ctx, WORD, where);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'source-over';
    });
    word.fit(1600, 480);
    const title = page.marks(1, {
      order: 3,
      // `a` is the word's own width and height in the page's pixels, without what stands behind.
      colour: ({ at, size: box, a }) => Fn(() => {
        const p = at.mul(box).mul(size.y).toVar();
        // What shows so far, its colour already covered by so much: from the front one back, until
        // nothing more can be seen past them.
        const out = vec4(0).toVar();
        Loop({ start: int(0), end: int(DEEP + 1), type: 'int', condition: '<', name: 'copy' }, ({ copy }) => {
          const k = float(copy).toVar();
          const share = k.div(DEEP).toVar();
          const q = p.sub(vec2(...BACK).mul(share).mul(burst.mul(0.25).add(0.75))).div(a.xy).toVar();
          If(q.x.greaterThan(0).and(q.x.lessThan(1)).and(q.y.greaterThan(0)).and(q.y.lessThan(1)), () => {
            const level = ears.at(q.x, k.mul(ROWS_EACH).mul(past)).toVar();
            const v = q.y.div(level.mul(reach).mul(1 - LOWEST).add(LOWEST).min(1)).toVar();
            If(v.lessThan(1), () => {
              const read = texture(word.texture, vec2(q.x, v).clamp(0.001, 0.999)).level(0.5).rg.toVar();
              const shine = smoothstep(0.42, 0.5, v).mul(smoothstep(0.5, 0.95, v).oneMinus()).mul(0.75).add(smoothstep(0.8, 1, v).mul(0.3));
              const front = mix(night, mix(mix(stops[0], stops[2], smoothstep(0, 0.6, v)), white, shine), smoothstep(0.35, 0.65, read.r));
              // Behind: the page's colours one after another, darker the further back.
              const turn = fract(share.mul(2.2).sub(time.mul(0.25))).mul(3).toVar();
              const rainbow = mix(mix(mix(stops[0], stops[1], smoothstep(0.7, 1, turn)), stops[2], smoothstep(1.7, 2, turn)), stops[0], smoothstep(2.7, 3, turn));
              const behind = rainbow.mul(share.mul(-0.66).add(1)).mul(level.mul(0.4).add(0.72));
              const rgb = select(k.lessThan(0.5), front, select(k.lessThan(1.5), night, behind));
              const cover = smoothstep(0.35, 0.65, read.g).mul(out.a.oneMinus()).toVar();
              out.addAssign(vec4(rgb.mul(cover), cover));
            });
            If(out.a.greaterThan(0.99), () => { Break(); });
          });
        });
        return vec4(out.rgb.div(out.a.max(1e-3)), out.a);
      })(),
    });
    title.count(1);
    group.add(title.mesh);

    // ---- what moves on the page -------------------------------------------------------------------------

    // The navvies: `a` is which attitude, and whether it is turned round.
    const navvies = crisp(paintNavvies);
    navvies.fit(DIGGER * 2, DIGGER);
    const diggers = page.marks(3, {
      order: 4,
      colour: ({ at, a }) => Fn(() => {
        const q = floor(vec2(select(a.y.greaterThan(0.5), at.x.oneMinus(), at.x), at.y).mul(DIGGER)).clamp(0, DIGGER - 1).add(0.5).div(DIGGER).toVar();
        return shown(texture(navvies.texture, vec2(q.x.add(a.x).mul(0.5), q.y)).level(0));
      })(),
    });
    diggers.count(3);
    group.add(diggers.mesh);
    let visitors = VISITORS;
    const plateOf = (draw, [w, h], order) => {
      const sheet = crisp(draw);
      sheet.fit(w, h);
      const marks = page.marks(1, { order, colour: ({ at }) => Fn(() => shown(texture(sheet.texture, floor(at.mul(vec2(w, h))).add(0.5).div(vec2(w, h))).level(0)))() });
      group.add(marks.mesh);
      return { sheet, marks };
    };
    const counter = plateOf((ctx) => paintCounter(ctx, visitors), COUNTER, 4);
    const notice = plateOf((ctx) => paintNotice(ctx, visitors), NOTICE, 9);

    // ---- from frame to frame ------------------------------------------------------------------------------

    let seen = '';
    let falling = false;
    // Seconds since the last drop.
    let since = 99;
    let beatsSeen = null;

    function fit() {
      const { x, y } = c.resolution.value;
      if (seen === `${x} ${y}`) return;
      seen = `${x} ${y}`;
      plan = pageOf(x, y);
      size.value.set(x / plan.size, y / plan.size);
      sheetSize.value.set(plan.W, plan.H);
      whole.fit(plan.W, plan.H);
      tape.value = plan.tape;
      belt.value = plan.marquee;
    }

    function move(dt) {
      const falls = signals.drop.value > 0.8 && !falling;
      falling = signals.drop.value > 0.3;
      const beats = signals.beats.value;
      const fresh = Math.max(0, beats - (beatsSeen ?? beats));
      beatsSeen = beats;
      if (fresh) {
        const read = Math.floor(visitors / READS);
        visitors += fresh;
        counter.sheet.paint();
        if (Math.floor(visitors / READS) !== read) { guest++; whole.paint(); }
      }
      if (falls) { since = 0; burst.value = 1; notice.sheet.paint(); }
      since += dt;
      burst.value = follow(burst.value, 0, dt, BURST);
      run.value = (run.value + dt * (TAPE_RUNS[0] + signals.bass.value * TAPE_RUNS[1])) % 1600;
    }

    function lay() {
      const t = plan.title;
      title.set(0, { ...boxOf(t.x, t.y, t.w + BACK[0], t.h), a: [t.w, t.h - BACK[1], 0, 0] });
      const middle = 10 + plan.works / 2;
      // They swing in turn, one down while the next is up.
      const swung = signals.beats.value % 2;
      [[-46, swung, 0], [-12, 1 - swung, 0], [22, swung, 1]].forEach(([off, frame, back], i) => {
        diggers.set(i, { ...boxOf(Math.round(middle + off), plan.body + 1 - frame, DIGGER, DIGGER), a: [frame, back, 0, 0] });
      });
      counter.marks.set(0, boxOf(plan.counter.x, plan.counter.y, ...COUNTER));
      counter.marks.count(plan.upright || plan.column ? 1 : 0);
      // The notice drops the last little way into its place.
      const falls = Math.round(Math.max(0, 1 - since / 0.12) * 20);
      notice.marks.set(0, boxOf(Math.round((plan.W - NOTICE[0]) / 2), Math.round(plan.H * 0.4) - falls, ...NOTICE));
      notice.marks.count(since < NOTICED ? 1 : 0);
    }

    return [{
      object: group,
      setRows: (rows) => { past.value = rows / ROWS; },
      frame: ({ dt }, ridge) => {
        page.frame();
        ears.update(ridge, dt);
        fit();
        move(Math.max(dt, 0));
        lay();
      },
      dispose: () => {
        page.dispose();
        ears.dispose();
        for (const sheet of [whole, running, word, navvies, counter.sheet, notice.sheet]) sheet.dispose();
      },
    }];
  },
};
