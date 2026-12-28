// A drum break on the bench, being cut up as it plays. The slice at the right hand end is the
// one being recorded: a fat head stands at its edge as tall as the sound is on the frame it is
// heard, bass, middle and top in three inks, and what was heard runs back from it. As the beat
// goes by it is cut, and the piece is lifted out and slapped into the edit beside it, among
// slices of every width, which slide over one another with a shadow and snap home. What has
// been done to a slice shows: turned back to front it is hatched, a roll is a stack of hairs,
// at half time it is coarse and slatted, dropped in pitch it sags to the right, and some are blown up too
// large for the picture. Along the foot runs the tape itself, with a splice at every cut.
//
// One great word is printed across the lot and is cut up with it, so that it reads only when
// the edit is in order: for two beats every four bars, and on a drop, when the whole edit gives
// way to one long unbroken take, which is then cut up again.
import { DataTexture, FloatType, Group, NearestFilter, RGBAFormat } from 'three/webgpu';
import { Fn, abs, clamp, exp, float, floor, fract, int, ivec2, length, max, mix, mod, select, smoothstep, step, texture, textureLoad, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { DROPPED, HALVED, HOLDS, HUGE, ROLLED, TURNED, createEdit } from '../print/chopped-edit.js';
import { letter, measure } from '../print/lettering.js';
import { FLAT, createEars, createPage, sheetOf } from '../print/print.js';

// How many slices are kept at the look's own setting, and the most there can ever be, the ones
// on their way out and the live one with them.
const SLICES = 15;
const MOST = 48;
// The recording: how many columns a second, and how many are kept.
const RATE = 90;
const COLUMNS = 2048;
// Lengths are in picture heights. The bench's foot and top.
const FOOT = -0.405;
const TOP = 0.425;
// The gap a cut leaves.
const GAP = 0.0055;
// A bar of the waveform holds this many columns of the recording, and is as wide as the live
// slice gives them.
const HELD = 2;
// A slice cut from a quiet moment is brought up to full height, but by no more than this.
const LOUDER = 2.6;
// The power the levels are drawn at.
const BENT = 1.3;
// How tall the waveform's three parts stand at their loudest, as shares of the bench's height.
const TALL = [0.96, 0.62, 0.3];
// The recording head: how wide.
const HEAD = 0.05;
// How far a slice is lifted: how much larger it looks, and how far its shadow falls and spreads.
const NEARER = 0.045;
const FALLS = [0.022, -0.034];
const SPREAD = 0.045;
// How much taller than the bench a slice is that is blown up.
const BLOWN = 1.32;
// The small labels on the slices.
const LABELS = ['CUT', 'REV', 'ROLL', 'HALF TIME', 'PITCH', 'LOUDER', 'LIVE', 'ONE TAKE'];
const LABEL = [0.088, 0.0225];
const TAPE = [-0.487, -0.428];
// The settings' values in the look's own preset, against which others are measured.
const OWN = { peak: 0.6, lineWidth: 1.25, spacing: 0.38, rows: 78, speed: 60 };
const WORD = 'CHOPPED';

// The great word, edge to edge on `w` by `h` pixels.
function greatWord(ctx, w, h) {
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#fff';
  // Stretched as a whole, so that it fills the bench whatever its width.
  const set = { face: 'tight', weight: 0.2, track: 0.03, size: h * 0.92 };
  ctx.save();
  ctx.translate(w * 0.01, h * 0.96);
  ctx.scale((w * 0.98) / measure(WORD, set), 1);
  letter(ctx, WORD, { ...set, x: 0, y: 0 });
  ctx.restore();
}

// The labels, one under another.
function labels(ctx, w, h) {
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#fff';
  const high = h / LABELS.length;
  LABELS.forEach((text, i) => letter(ctx, text, { x: w * 0.06, y: high * (i + 0.76), size: high * 0.52, face: 'tight', track: 0.06 }));
}

// The margins, `w` by `h` pixels, the size of the picture.
function margins(ctx, w, h) {
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#fff';
  const side = h * 0.018;
  const tight = w < h * 1.1;
  const put = (text, x, y, size, more = {}) => letter(ctx, text, { x, y: h * y, size: h * size, face: 'tight', track: 0.08, ...more });
  put('REEL 19', side, 0.0535, 0.03, { face: 'wide', track: 0 });
  if (!tight) {
    put('DO NOT QUANTISE.', w * 0.52, 0.038, 0.0125);
    put('PRAISE BE TO AMEN.', w * 0.52, 0.056, 0.0125);
  }
  put(tight ? 'REC' : 'RECORDING', w - side, 0.0535, 0.03, { face: 'wide', track: 0, align: 'right' });
}

export default {
  name: 'chopped',
  ridge: false,
  page: true,
  layout: FLAT,
  place: ({ along, height }) => vec3(along, height, 0),
  extras(c) {
    const group = new Group();
    const page = createPage(c);
    const ears = createEars(3, { keeps: 1, forget: 8 });
    const edit = createEdit();
    const reel = new Float32Array(COLUMNS * 4);
    const reelTexture = new DataTexture(reel, COLUMNS, 1, RGBAFormat, FloatType);
    reelTexture.minFilter = reelTexture.magFilter = NearestFilter;
    const peaks = uniform(1);
    const coarse = uniform(1);
    const gaps = uniform(GAP);
    // How many columns of the recording a height of the live slice takes.
    const packed = uniform(RATE * HOLDS);
    const barWide = float(HELD).div(packed);

    const word = sheetOf(greatWord);
    const wordAt = texture(word.texture);
    const tags = sheetOf(labels);
    const tagsAt = texture(tags.texture);
    const print = sheetOf(margins, { mipmaps: false });
    const printAt = texture(print.texture);

    // ---- inks --------------------------------------------------------------------------
    const lightOf = (ink) => ink.dot(vec3(0.21, 0.72, 0.07));
    // An ink that would not show on what it is printed over is swapped for one that does.
    const dark = select(lightOf(c.ink).lessThan(lightOf(c.background)), c.ink, c.background);
    const pale = select(lightOf(c.ink).lessThan(lightOf(c.background)), c.background, c.ink);
    const shows = (ink, on) => mix(select(lightOf(on).greaterThan(0.2), dark, pale), ink, smoothstep(0.05, 0.12, length(ink.sub(on))));
    const [one, two, three] = c.stops;
    // Each slice is printed one of four ways: its ground, and the word's, bass's, middle's and top's ink.
    const printed = (tone) => {
      const pick = (...from) => from.reduce((out, each, i) => (i ? mix(out, each, step(i - 0.5, tone)) : each), from[0]);
      const ground = pick(shows(one, c.background), c.background, three, shows(one, c.background)).toVar();
      const type = shows(pick(c.background, shows(one, c.background), c.background, three), ground).toVar();
      return {
        ground, type,
        low: pick(two, two, dark, two),
        mid: pick(three, three, two, pale),
        top: pick(pale, pale, pale, dark),
      };
    };

    // ---- the slices -----------------------------------------------------------------------
    // In `a` the time a slice starts and how long it is, in columns of the reel, what was done to
    // it with an eighth of how much louder it is played, and how it is printed (the live one is above 3). In `b` how far it is lifted, which piece of the word it
    // carries, and 1 if this is only its shadow; below 0 it is how much of it is off the picture.
    const slices = page.marks(MOST * 2, {
      order: 1,
      colour: (q) => Fn(() => {
        const how = floor(q.a.z).toVar();
        const louder = fract(q.a.z).mul(8);
        const live = step(3.5, q.a.w).toVar();
        const is = (kind) => step(abs(how.sub(kind)), 0.5).mul(live.oneMinus());
        const [u, v] = [q.at.x, q.at.y];
        const line = (d) => clamp(d.div(page.px).negate().add(0.5), 0, 1);
        const inks = printed(q.a.w.min(3));
        const ground = mix(inks.ground, two, live).toVar();

        // ---- the word ----------------------------------------------------------------------
        const at = vec2(mix(q.b.y, q.b.z, u), v.sub(0.5).div(mix(1, 1.25, is(HUGE))).add(0.5)).toVar();
        const cast = wordAt.sample(at).x.mul(step(0, at.x)).mul(step(at.x, 1)).toVar();
        const type = mix(inks.type, shows(dark, two), live).toVar();
        let out = mix(ground, type, cast).toVar();

        // ---- the waveform --------------------------------------------------------------------
        // At half time the bars are four times as coarse, in a roll as fine as they go, and
        // dropped in pitch they get wider as they go on.
        const wide = barWide.mul(coarse).mul(is(HALVED).mul(3).add(1)).mul(is(ROLLED).mul(-0.45).add(1)).toVar();
        const x = u.mul(q.size.x).toVar();
        // The live slice's bars go along with the sound, so that none of them flickers.
        const late = mod(q.a.x, coarse.mul(HELD)).div(packed).mul(live);
        const sags = is(DROPPED);
        const slowed = mix(x, x.div(q.size.x.max(1e-3)).pow(0.6).mul(q.size.x), sags).add(late);
        const bar = floor(slowed.div(wide)).toVar();
        const inBar = fract(slowed.div(wide)).toVar();
        const share = clamp(bar.add(0.25).mul(wide).sub(late).div(q.size.x.max(1e-3)), 0, 1).toVar();
        const column = mod(floor(q.a.x.add(share.mul(q.a.y))), COLUMNS);
        const read = (x) => textureLoad(reelTexture, ivec2(int(mod(x, COLUMNS)), 0)).xyz;
        const heard = max(read(column), read(column.add(1))).mul(louder).min(1).toVar();
        // The head of the live slice is one wide block, at the level now.
        const inHead = live.mul(step(q.size.x.sub(HEAD), x)).toVar();
        const now = vec3(ears.step(int(0)), ears.step(int(1)), ears.step(int(2)));
        // Bent a little, so that under dense sound the hits still stand clear of the rest.
        const levels = mix(heard, now, inHead).pow(BENT).toVar();
        const y = v.sub(0.5).add(sags.mul(u.mul(u)).mul(0.2)).toVar();
        const off = abs(y).mul(q.size.y).toVar();
        const slats = mix(1, step(0.3, fract(off.mul(46))), is(HALVED));
        const between = mix(line(abs(inBar.sub(0.5)).sub(0.43).mul(wide)), 1, inHead);
        const stands = (level, tall) => line(off.sub(level.mul(q.size.y).mul(tall * 0.5).mul(peaks).mul(mix(1, 1.15, is(HUGE))).add(0.0022)));
        const under = out;
        const lows = stands(levels.x, TALL[0]).toVar();
        const mids = stands(levels.y, TALL[1]).toVar();
        const tops = stands(levels.z, TALL[2]).toVar();
        const low = mix(shows(inks.low, out), shows(dark, out), live);
        out = mix(out, low, lows).toVar();
        out = mix(out, shows(mix(inks.mid, pale, live), out), mids).toVar();
        out = mix(out, shows(mix(inks.top, three, live), out), tops).toVar();

        out = mix(under, out, between.mul(slats)).toVar();

        // ---- what was done to it ---------------------------------------------------------------
        // Turned back to front: hatched where it is bare. A blown up one has a frame.
        const bare = lows.oneMinus().mul(cast.oneMinus());
        const hatch = line(abs(fract(q.from.x.add(q.from.y).mul(34)).sub(0.5)).sub(0.17).div(34));
        out = mix(out, mix(ground, type, 0.75), hatch.mul(is(TURNED)).mul(bare));
        // Beside the head, a hairline either side.
        const rule = line(abs(x.sub(q.size.x.sub(HEAD))).sub(0.0016)).mul(live);
        out = mix(out, pale, rule);

        // ---- its label -------------------------------------------------------------------------
        // A slice that starts off the picture has its label moved in with it.
        const starts = q.b.w.negate().max(0);
        const corner = vec2(x.sub(starts).sub(0.009), v.oneMinus().mul(q.size.y).sub(is(HUGE).mul((TOP - FOOT) * (BLOWN - 1) * 0.5)).sub(0.011)).div(vec2(...LABEL)).toVar();
        const inLabel = step(0, corner.x).mul(step(corner.x, 1)).mul(step(0, corner.y)).mul(step(corner.y, 1)).mul(step(LABEL[0] + 0.018, q.size.x));
        const row = mix(how, mix(6, 7, step(0.9, q.size.x)), live);
        const tag = tagsAt.sample(vec2(corner.x, float(1).sub(row.add(corner.y).div(LABELS.length)))).x;
        out = mix(out, mix(pale, dark, tag), inLabel);
        // Lifted, it catches the light a little.
        const lifted = out.add(vec3(0.012).mul(q.b.x));

        // ---- or only its shadow ------------------------------------------------------------------
        const inside = q.size.mul(0.5).sub(SPREAD * 2);
        const away = length(max(abs(q.from).sub(inside), 0));
        const fall = exp(away.mul(away).mul(-1).div(SPREAD * SPREAD)).mul(q.b.x).mul(0.5);
        return mix(vec4(lifted, 1), vec4(0, 0, 0, fall), step(0.5, q.b.w));
      })(),
    });

    // ---- the bench and the tape --------------------------------------------------------------
    const run = uniform(0);
    const bench = mix(c.background, c.ink, 0.07);
    group.add(page.sheet(() => bench), slices.mesh);
    group.add(page.sheet((p) => {
      const line = (d) => clamp(d.div(page.px).negate().add(0.5), 0, 1);
      // Brown tape, with the sound on it as magnetic stripes, going by.
      const middle = (TAPE[0] + TAPE[1]) / 2;
      const half = (TAPE[1] - TAPE[0]) / 2;
      const off = p.y.sub(middle).toVar();
      // Each stripe is as wide as the sound was loud: bass on the upper track, the middle on the lower.
      const along = p.x.sub(page.aspect.mul(0.5)).mul(packed).add(run).div(HELD).toVar();
      const heard = textureLoad(reelTexture, ivec2(int(mod(floor(along).mul(HELD), COLUMNS)), 0));
      const loud = mix(heard.y, heard.x, step(0, off)).mul(0.9);
      const track = line(abs(abs(off).sub(half * 0.48)).sub(half * 0.32)).mul(clamp(loud.mul(0.5).sub(abs(fract(along).sub(0.5))).mul(barWide).div(page.px).add(0.5), 0, 1));
      const shine = smoothstep(-half, half, off).mul(0.05);
      const brown = vec3(0.028, 0.014, 0.009).add(vec3(0.2, 0.1, 0.06).mul(track)).add(shine);
      const tape = line(abs(off).sub(half));
      const small = printAt.sample(vec2(p.x.div(page.aspect).add(0.5), p.y.add(0.5))).x;
      return vec4(mix(brown, c.ink, small), max(tape, small));
    }, { order: 0.5, transparent: true }));
    // The splices: slips of white tape laid on at a slant, one to a cut.
    const slips = page.marks(MOST, {
      order: 0.7,
      colour: (q) => {
        const slant = abs(q.from.x.sub(q.from.y.mul(0.5))).sub(0.0085);
        return vec4(vec3(0.8, 0.79, 0.74).mul(smoothstep(0, 0.9, q.at.y).mul(0.14).add(0.88)), clamp(slant.div(page.px).negate().add(0.5), 0, 1).mul(0.94));
      },
    });
    group.add(slips.mesh);

    // How much louder a slice is played for its loudest moment to stand at full height.
    const louderFor = ({ from, to }) => {
      let most = 0;
      for (let k = Math.floor(from * RATE); k <= to * RATE; k++) most = Math.max(most, reel[(((k % COLUMNS) + COLUMNS) % COLUMNS) * 4]);
      return Math.min(Math.max(1 / Math.max(most, 0.01), 1), LOUDER);
    };

    // ---- from frame to frame -------------------------------------------------------------
    let clock = 0;
    let written = 0;
    let beats = null;
    let last = 0;
    return [{
      object: group,
      frame: ({ dt }, ridge) => {
        page.frame();
        ears.update(ridge, dt);
        const [w, h] = [c.resolution.value.x, c.resolution.value.y];
        const aspect = w / h;
        word.fit(3072, (3072 * (TOP - FOOT)) / 1.63);
        tags.fit(512, 1048);
        print.fit(w, h);
        const { peak, lineWidth, spacing, rows, speed } = c.u;
        const holds = HOLDS * Math.min(Math.max(OWN.speed / Math.max(speed.value, 1), 0.5), 2.2);
        packed.value = RATE * holds;
        peaks.value = Math.min(peak.value / OWN.peak, 1.5);
        coarse.value = Math.min(Math.max(lineWidth.value / OWN.lineWidth, 0.5), 4);
        gaps.value = GAP * Math.min(spacing.value / OWN.spacing, 4);

        // The reel: every column since the last frame takes the level now.
        clock += dt;
        const head = Math.floor(clock * RATE);
        for (let k = Math.max(written + 1, head - COLUMNS + 1); k <= head; k++) reel.set(ears.now, (k % COLUMNS) * 4);
        if (head > written) reelTexture.needsUpdate = true;
        written = head;
        run.value = (clock * RATE) % COLUMNS;

        const { beats: counted, drop, level } = c.signals;
        const beat = beats !== null && counted.value !== beats;
        beats = counted.value;
        const struck = drop.value > 0.9 && last <= 0.9;
        last = drop.value;
        const most = Math.round(Math.min(Math.max((SLICES * rows.value) / OWN.rows, 5), 26) * Math.min(Math.max(aspect / 1.54, 0.6), 1.3));
        edit.step({ now: clock, dt, beat, loud: level.value, drop: struck, aspect, most, holds });

        // Laid down first to last, the ones held up over the rest, each on its own shadow.
        let n = 0;
        let cuts = 0;
        const middle = (FOOT + TOP) / 2;
        const lay = ({ x, w: across, y, lift, how, tone, from, to, part, turned, louder = 1 }) => {
          const near = 1 + lift * NEARER;
          const high = (TOP - FOOT) * (how === HUGE && tone < 4 ? BLOWN : 1) * near;
          const wide = Math.max(across * near - gaps.value, across * 0.5);
          const [up, over] = [middle + y + lift * 0.016 + page.slide.value.y * lift * 0.05, x + page.slide.value.x * lift * 0.05];
          if (lift > 0.02) {
            slices.set(n++, {
              x: over + FALLS[0] * (0.4 + lift), y: up + FALLS[1] * (0.4 + lift), w: wide + SPREAD * 3, h: high + SPREAD * 3, a: [0, 0, 0, 0], b: [Math.min(lift, 1), 0, 0, 1],
            });
          }
          const start = (((turned ? to : from) * RATE) % COLUMNS + COLUMNS) % COLUMNS;
          slices.set(n++, {
            x: over, y: up, w: wide, h: high,
            a: [start + COLUMNS, (turned ? from - to : to - from) * RATE, how + louder / 8, tone],
            b: [lift, turned ? part[1] : part[0], turned ? part[0] : part[1], -Math.max(0, wide / 2 - over - aspect / 2)],
          });
        };
        const { slabs, live } = edit;
        // The take covers them all.
        for (const each of live.taking >= 1 ? [] : [...slabs].sort((a, b) => a.lift - b.lift)) {
          if (n > MOST * 2 - 6) break;
          each.louder ??= louderFor(each);
          lay({ ...each, turned: each.how === TURNED });
          if (cuts < MOST - 1) slips.set(cuts++, { x: each.x + each.w / 2, y: (TAPE[0] + TAPE[1]) / 2, w: 0.055, h: TAPE[1] - TAPE[0] + 0.006 });
        }
        lay({
          x: live.x, w: live.w, y: 0, lift: live.taking > 0 && live.taking < 1 ? 1 : 0.25, how: 0, tone: 4, from: clock - live.w * holds, to: clock, part: [1 - live.w / aspect, 1],
        });
        slices.count(n);
        slips.count(cuts);
      },
      dispose: () => {
        page.dispose();
        ears.dispose();
        for (const each of [reelTexture, word, tags, print]) each.dispose();
      },
    }];
  },
};
