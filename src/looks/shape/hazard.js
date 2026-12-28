// Rings of hazard tape round a counter. The spectrum goes round them, bass at the foot and
// treble at the head on both sides: the live sound stands round the middle as one solid
// crown, and what was heard spreads outwards from it as relief that lifts the stripes and
// hides those behind it. Now and then a word goes out with it, made only of stripes that
// run the other way.
import { Group, Vector2 } from 'three/webgpu';
import { Fn, abs, atan, clamp, dFdx, dFdy, float, floor, fract, length, max, min, mix, select, smoothstep, step, texture, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { LABELS } from '../print/hazard-labels.js';
import { createRelief } from '../print/hazard-relief.js';
import { WORDS, labelScale, wordsIn } from '../print/hazard-words.js';
import { letter, measure } from '../print/lettering.js';
import { FIGURE_WIDE } from '../print/plate-figures.js';
import { createFigure } from '../print/plate-figure-shader.js';
import { FLAT, createEars, createPage, sheetOf } from '../print/print.js';

const BANDS = 26;
// Where the live row stands, from the middle, in heights, and how many rows of the past fill
// one height at a `rows` setting of ROWS.
const INNER = 0.185;
const PAST = 105;
const ROWS = 120;
// How far the loudest lifts the ground outwards, and how far the live crown reaches, in
// heights, at a `peak` setting of PEAK.
const LIFT = 0.1;
const CROWN = 0.17;
const PEAK = 0.6;
// Rings to a height at a `spacing` of SPACING, and how much of each is ink: at rest, and how
// much more at the loudest.
const RINGS = 27;
const SPACING = 0.38;
const INK = 0.4;
const SWELL = 0.42;
// How many rows along a line of sight are looked at. The ground is never lifted over more rows
// than that, whatever the settings, because what lies past the last one would tear.
const LOOKS = 18;
// The line along a crest has its whole width where the ground behind falls by this, in heights.
const HIDES = 0.008;

// The words: how many beats from one to the next, for how many rows each is lit, from the
// middle outwards, and how many rows it takes to come clear of the picture.
const BEATS_A_WORD = 8;
const LIT = 96;
const CLEARS = 70;
// The ground lies this much calmer round a word, so that it can be read whatever the sound,
// and is back to itself this far from it, in heights and in rows. ROUND is how much of the
// stripes round it is ink, which is more than in the word.
const CALM = 0.85;
const EASES = 0.07;
const EASED = 10;
const ROUND = 0.62;
// How many of the screen's pixels an edge is spread over.
const SOFT = 1.5;
const STEEPER = 2.5;

const BEATS_A_BAR = 4;
const COUNT = 0.15;

export default {
  name: 'hazard',
  says: {
    'HIGH BASS': 'NEVER MEANT',
    'KEEP LOOSE CLOTHING, LONG HAIR AND SMALL ORNAMENTS CLEAR OF THE SUB WHILE IT IS TURNING.': 'PURSUE ALL AVENUES OF RECOMPENSE DELAY FURTHER ACTIONS UNTIL HORIZON. DO NOT RETURN',
  },
  ridge: false,
  page: true,
  layout: FLAT,
  place: ({ along, height }) => vec3(along, height, 0),
  extras(c) {
    const group = new Group();
    const page = createPage(c);
    const ears = createEars(BANDS, { keeps: 128 });
    const relief = createRelief(ears);
    const dot = page.px.div(c.pixelRatio);
    const inside = (d) => clamp(float(0.5).sub(d.div(dot.mul(SOFT))), 0, 1);
    const count = [createFigure(), createFigure()];

    // Each word is a row of the sheet, its halves side by side and each spread to fill its own.
    const words = sheetOf((ctx, w, h) => {
      const tall = h / WORDS.length;
      ctx.fillStyle = '#fff';
      WORDS.forEach((word, i) => [word.slice(0, 2), word.slice(2)].forEach((half, side) => {
        const drawn = { size: tall * 0.96, face: 'tight', weight: 0.2 };
        ctx.save();
        ctx.translate((side * w) / 2 + 2, (i + 0.98) * tall);
        ctx.scale((w / 2 - 4) / measure(half, drawn), 1);
        letter(ctx, half, drawn);
        ctx.restore();
      }));
    }, { mipmaps: false });
    words.fit(1024, 512 * WORDS.length);
    // The word that is out, and the row it went out with.
    const word = uniform(0);
    const born = uniform(-1e6);
    const wordAt = uniform(new Vector2());
    const wordSize = uniform(new Vector2(1, 1));
    const wordAlong = uniform(new Vector2());
    const wordInk = uniform(0);

    const stretch = float(PAST).mul(c.ridge.u.rows).div(ROWS);
    const reach = c.ridge.u.peak.div(PEAK);
    const burst = uniform(0);

    const backOf = (s) => s.sub(INNER).mul(stretch);
    const most = min(reach.mul(LIFT), float(LOOKS - 1.5).div(stretch));
    // Half the width of the line along a crest.
    const line = c.ridge.u.lineWidth.mul(0.0012).max(dot.mul(1.3));

    // The ground is seen from the middle outwards, so what stands nearer hides what is
    // behind: of the rings lifted as far as `r` or further, the nearest is the one seen.
    // Gives how far out that ring lies, its height, how far this pixel is from a crest, and how
    // much ground there is to a height of the picture here.
    // The ground is straight from one row to the next, so it is enough to look at the rows.
    const ringSeen = Fn(([r, band, lift]) => {
      const first = max(floor(backOf(max(r.sub(lift), INNER)).sub(ears.phase)), -1).toVar();
      const rowAt = (i) => {
        const row = first.add(i);
        const back = select(row.lessThan(0), float(0), ears.phase.add(row));
        return vec2(back.div(stretch).add(INNER), relief.at(band, row)).toVar();
      };
      const seen = vec2(r, 0).toVar();
      const found = float(0).toVar();
      // How far this pixel is from the nearest crest that hides something, whichever side of
      // it the pixel is: `beyond` from those in front that fall short of it, and `under` from
      // the top of what is seen, if the ground falls away again behind that.
      const beyond = float(1).toVar();
      const under = float(1).toVar();
      const topped = float(0).toVar();
      const spread = float(1).toVar();
      let was = rowAt(0);
      let short = was.x.add(was.y.mul(lift)).sub(r).toVar();
      for (let i = 1; i <= LOOKS; i++) {
        const now = rowAt(i);
        const over = now.x.add(now.y.mul(lift)).sub(r).toVar();
        // The row before was a crest if the ground falls out of sight behind it.
        const crest = clamp(short.sub(over).div(HIDES), 0, 1).toVar();
        const thin = crest.oneMinus().mul(line).add(step(crest, 0)).toVar();
        under.assign(mix(under, short.add(thin), topped));
        beyond.assign(min(beyond, mix(1, short.negate().add(thin), found.oneMinus())));
        const met = step(0, over).mul(found.oneMinus()).toVar();
        const at = clamp(short.negate().div(max(over.sub(short), 1e-5)), 0, 1);
        seen.assign(mix(seen, mix(was, now, at), met));
        spread.assign(mix(spread, now.x.sub(was.x).div(max(over.sub(short), 1e-4)), met));
        found.assign(max(found, met));
        topped.assign(met);
        was = now;
        short = over;
      }
      return vec4(seen, min(beyond, under), spread);
    });

    group.add(page.sheet((p) => {
      const q = abs(p);
      // Rings with their corners cut.
      const r = max(max(q.x, q.y), q.x.add(q.y).mul(0.72)).toVar();
      const band = abs(atan(p.x, p.y.negate())).div(Math.PI).toVar();
      // The word, and how near this pixel is to where one is passing.
      const second = p.dot(wordAt).lessThan(0);
      const local = p.sub(select(second, wordAt.negate(), wordAt)).div(wordSize).add(0.5).toVar();
      const off = abs(local.sub(0.5)).sub(0.5).mul(wordSize);
      const age = ears.cuts.add(ears.phase).sub(born).toVar();
      const passed = age.sub(backOf(r)).toVar();
      const calm = smoothstep(0, EASES, max(off.x, off.y)).oneMinus()
        .mul(smoothstep(-EASED, 0, passed)).mul(smoothstep(LIT, LIT + EASED, passed).oneMinus()).toVar();
      const seen = ringSeen(r, band, most.mul(calm.mul(CALM).oneMinus())).toVar();
      const many = float(RINGS * SPACING).div(c.ridge.u.spacing);
      const rings = seen.x.mul(many).toVar();
      // How many rings to a pixel. Beside a crest the next pixel shows quite another ring, so it
      // is never taken as more than STEEPER times what the ground itself has.
      const wide = clamp(min(length(vec2(dFdx(rings), dFdy(rings))), dot.mul(many).mul(seen.w.max(1)).mul(STEEPER)).mul(SOFT), 1e-4, 1).toVar();
      const duty = clamp(seen.y.mul(SWELL).add(INK), 0.1, 0.9).toVar();
      const eased = mix(duty, ROUND, calm.mul(CALM));
      // The exact share of the pixel that is ink, so that rings too close to tell apart are an
      // even grey and never a pattern of their own.
      const inkOf = (x, much, across) => {
        const upTo = (v) => floor(v).mul(much).add(min(fract(v), much));
        return clamp(upTo(x.add(across.mul(0.5))).sub(upTo(x.sub(across.mul(0.5)))).div(across), 0, 1);
      };

      // Inside a letter the stripes run straight across the rings'.
      const gone = age.sub(backOf(seen.x)).toVar();
      const at = vec2(clamp(local.x, 0, 1).add(select(second, 1, 0)).mul(0.5), float(WORDS.length - 1).sub(word).add(clamp(local.y, 0.01, 0.99)).div(WORDS.length));
      const lettered = clamp(texture(words.texture, at).a.sub(0.5).mul(1.6).add(0.5), 0, 1).mul(step(0, gone)).mul(step(gone, LIT))
        .mul(step(max(off.x, off.y), 0));
      const plain = inkOf(rings, eased, wide);
      const turned = inkOf(p.dot(wordAlong).mul(many), wordInk, dot.mul(many).mul(SOFT));
      let colour = mix(c.stops[0], c.background, mix(plain, turned, lettered));
      // A line along every crest that hides something.
      colour = mix(colour, c.background, inside(seen.z.sub(line)).mul(lettered.oneMinus()));

      // The live crown, solid, with a line of ground round it.
      const live = relief.at(band, float(-1));
      const top = live.mul(reach).mul(burst.mul(3).add(1)).mul(CROWN).add(INNER);
      const crown = r.sub(top).toVar();
      const slope = clamp(length(vec2(dFdx(crown), dFdy(crown))), dot.mul(SOFT), dot.mul(6));
      colour = mix(colour, c.background, clamp(float(0.5).sub(crown.sub(0.007).div(slope)), 0, 1));
      colour = mix(colour, c.stops[1], clamp(float(0.5).sub(crown.div(slope)), 0, 1));

      // The middle: a dark plate with a line round it, and the count.
      colour = mix(colour, c.background, inside(r.sub(INNER)));
      colour = mix(colour, c.stops[0], inside(max(r.sub(INNER - 0.009), float(INNER - 0.0125).sub(r))));
      const wideCount = FIGURE_WIDE * 2 + 0.07;
      const box = p.sub(vec2(0, 0.004)).div(COUNT).add(vec2(wideCount / 2, 0.5));
      const figures = min(count[0].at(box), count[1].at(box.sub(vec2(FIGURE_WIDE + 0.07, 0)))).mul(COUNT);
      return mix(colour, c.stops[0], inside(figures));
    }));

    // The labels, drawn afresh at every size of picture so that they stay sharp.
    const labels = LABELS.map((label) => {
      const sheet = sheetOf((ctx, w) => label.draw(ctx, w / label.wide), { mipmaps: false });
      const mark = page.marks(1, {
        order: 1,
        colour: (q) => {
          const s = texture(sheet.texture, q.at);
          const all = s.r.add(s.g).add(s.b).max(1e-3);
          return vec4(c.stops[0].mul(s.r).add(c.background.mul(s.g)).add(c.stops[1].mul(s.b)).div(all), s.a);
        },
      });
      mark.count(1);
      group.add(mark.mesh);
      return { ...label, sheet, mark };
    });
    const fitLabels = (wide, high) => {
      const snap = (v) => Math.round(v * high) / high;
      const scale = labelScale(wide / high);
      for (const { from, wide: whole, tall: full, sheet, mark } of labels) {
        const by = from[0] ? scale : 1;
        const [w, tall] = [whole * by, full * by];
        sheet.fit(snap(w) * high, snap(tall) * high);
        const [left, foot] = [[wide / high, w], [1, tall]].map(([all, own], i) => snap((all - own) * (from[i] + 1) * 0.5) - all / 2);
        mark.set(0, { x: left + snap(w) / 2, y: foot + snap(tall) / 2, w: snap(w), h: snap(tall) });
      }
    };
    let fitted = '';

    let sent = -1;
    return [{
      object: group,
      frame: ({ dt }, ridge) => {
        page.frame();
        ears.update(ridge, dt);
        relief.update();
        const { x: wide, y: high } = c.resolution.value;
        if (fitted !== `${wide} ${high}`) {
          fitted = `${wide} ${high}`;
          fitLabels(wide, high);
          const { at, size, along, ink } = wordsIn(wide / high);
          wordInk.value = ink;
          wordAt.value.fromArray(at);
          wordSize.value.fromArray(size);
          wordAlong.value.fromArray(along);
        }
        const { beats, drop } = c.signals;
        const bars = Math.floor(beats.value / BEATS_A_BAR) % 100;
        count[0].set(Math.floor(bars / 10));
        count[1].set(bars % 10);
        burst.value = drop.value ** 2;
        const due = Math.floor(beats.value / BEATS_A_WORD);
        // One word at a time: the last must have gone by first.
        if (due !== sent && Math.abs(ears.cuts.value - born.value) > LIT + CLEARS) {
          sent = due;
          word.value = due % WORDS.length;
          born.value = ears.cuts.value;
        }
      },
      dispose: () => {
        page.dispose();
        ears.dispose();
        relief.dispose();
        words.dispose();
        for (const { sheet } of labels) sheet.dispose();
      },
    }];
  },
};
