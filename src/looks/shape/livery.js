// The paintwork down the side of something quick, seen from close by. Each stretch of the
// spectrum is a stripe whose nose leaps forward with it on the very frame it is heard, the
// bass as broad as a third of the picture, and what was heard streams away behind as the
// stripe's own thickness. The enormous figure counts the bars; panels, decals and streaks go
// by beneath, faster the fuller the sound.
import { Group, RepeatWrapping } from 'three/webgpu';
import { abs, clamp, dFdx, dFdy, float, floor, fract, int, length, max, min, mix, select, step, texture, uniform, vec2, vec3 } from 'three/tsl';
import { FOOT, HEAD, LANES } from '../print/livery-lanes.js';
import { MARKS, PANELS, paintMarks, paintPanels } from '../print/livery-strips.js';
import { FIGURE_WIDE } from '../print/plate-figures.js';
import { createFigure } from '../print/plate-figure-shader.js';
import { FLAT, createEars, createPage, sheetOf } from '../print/print.js';

// The lean of everything, as heights sideways for each height up.
const LEAN = 0.34;
// How far in from the picture's right-hand edge the noses start, and how near to it the
// loudest comes, in heights.
const START = 0.5;
const SHORT = 0.05;
// How many rows of the past fill one height, at a `rows` setting of ROWS, and the `peak`
// setting at which the loudest comes all the way.
const PAST = 46;
const ROWS = 120;
const PEAK = 0.6;
// The count: its height, the space between its two figures and the width of its outline.
const COUNT = 0.98;
const APART = 0.045;
const LINE = 0.013;
// How far ahead of where the noses start the count ends, in heights.
const AHEAD = 0.2;
const BEATS_A_BAR = 4;
// The streaks: how many rows of them to a height, and how fast they go.
const STREAKS = 26;
const RUSH = 3.4;
// Two inks nearer than this (in linear light, all three channels) cannot be told apart.
const NEAR = 0.12;
const SLANT = Math.SQRT1_2;

export default {
  name: 'livery',
  says: {
    'HIGH BASS': 'VENTING GASES',
    'KEEP LOOSE CLOTHING, LONG HAIR AND SMALL ORNAMENTS CLEAR OF THE SUB WHILE IT IS TURNING.': 'VENTED GASES ARE EXTREMELY TOXIC DO NOT INHALE',
    'THIS PANEL IS UNDER PRESSURE AT ALL TIMES. RELEASE THE LOW END BEFORE OPENING. STAND TO ONE SIDE.': 'THIS PANEL IS UNDER PRESSURE AT ALL TIMES. TRIGGER GAS VENT BEFORE OPENING. KEEP BACK',
    'AT ONE METRE': 'AT ONE DECIMETRE',
    'EXHAUST AIR ABOVE THIS LINE IS LOUDER THAN IT LOOKS. ALLOW TO COOL FOR 16 BARS.': 'EXHAUST AIR ABOVE THIS LINE IS EXTREMELY HOT',
    'BEFORE FIRST USE RAISE THE MASTER TO THE MARK AND HOLD FOR FOUR BARS. LISTEN FOR LEAKS AT THE SEAM. A FAINT HISS IS NORMAL. SILENCE IS NOT. SHOULD THE NEEDLE PASS THE RED LINE CLOSE THE GATE, STAND CLEAR OF THE PORT AND LET THE TAIL RUN OUT. DO NOT OPEN THE CASE WHILE A NOTE IS STILL RINGING. PARTS INSIDE ARE TUNED IN PAIRS AND MUST BE CHANGED IN PAIRS.': 'BEFORE FIRST USE RAISE MASTER TO MARK AND HOLD FOR EIGHT MEASURES (TBR). LISTEN FOR LEAK AT SEAM. A FAINT HISS IS NORMAL. SILENCE IS NORMAL. REPEATED BREAKS CAN LEAD TO SOLVENCY. DO NOT CARPET. UNDERSTAND MANUAL BEFORE OPERATING. APPROACH FROM REAR. DO NOT ENGAGE. DO NOT DISENGAGE',
  },
  ridge: false,
  page: true,
  layout: FLAT,
  place: ({ along, height }) => vec3(along, height, 0),
  extras(c) {
    const group = new Group();
    const page = createPage(c);
    const ears = createEars(LANES.length, { keeps: 192 });
    const { aspect } = page;
    const dot = page.px.div(c.pixelRatio);
    const inside = (d) => clamp(float(0.5).sub(d.div(dot)), 0, 1);

    // A strip that goes by for ever: `on(under, u, y, inks)` prints it over a
    // colour, and tells `covers`, if given, how much of the point its second ink covers.
    const stripOf = ({ long, fine, pace }, paint) => {
      const strip = sheetOf((ctx, w, h) => paint(ctx, h));
      strip.texture.wrapS = RepeatWrapping;
      strip.fit(long * fine, fine);
      const gone = uniform(0);
      return {
        dispose: strip.dispose,
        run: (seconds) => { gone.value = (seconds * pace) % long; },
        on(under, u, y, [red, green, blue], covers = null) {
          const s = texture(strip.texture, vec2(u.add(gone).div(long), y.add(0.5))).toVar();
          const ink = red.mul(s.r).add(green.mul(s.g)).add(blue.mul(s.b)).div(s.r.add(s.g).add(s.b).max(1e-3));
          // Shown larger than it was painted, its edges are drawn in to a pixel again.
          const gain = max(float(1 / fine).div(dot), 1);
          const cover = clamp(s.a.sub(0.5).mul(gain).add(0.5), 0, 1).toVar();
          covers?.(cover.mul(step(0.5, s.g.div(s.a.max(1e-3)))));
          return mix(under, ink, cover);
        },
      };
    };
    const panels = stripOf(PANELS, paintPanels);
    const marks = stripOf(MARKS, paintMarks);

    const count = [createFigure(), createFigure()];

    const start = aspect.mul(0.5).sub(START);
    const rate = float(PAST).mul(c.ridge.u.rows).div(ROWS);
    // How much of the count is filled in, from its foot: a drop empties it.
    const filled = uniform(1);
    // 1 where the palette's stops are too alike for stripes to show on the count.
    const alike = uniform(0);
    const rushed = uniform(0);

    group.add(page.sheet((p) => {
      const u = p.x.sub(p.y.mul(LEAN)).toVar();

      // The body: its panels, and streaks going by on it.
      let blued = float(0);
      let under = panels.on(c.background, u, p.y, [c.ink, c.stops[1], mix(c.background, c.ink, mix(0.013, 0.075, c.light))], (much) => { blued = much.toVar(); });
      const row = floor(p.y.mul(STREAKS)).toVar();
      const chance = fract(row.mul(0.7548).add(0.31).add(floor(row.mul(0.37)).mul(0.5698))).toVar();
      const along = u.mul(0.42).add(rushed.mul(chance.mul(0.6).add(0.7))).add(chance.mul(17)).toVar();
      const thin = abs(fract(p.y.mul(STREAKS)).sub(0.5)).div(STREAKS).sub(0.0016);
      const streak = inside(max(thin, fract(along).sub(chance.mul(0.3).add(0.12))))
        .mul(step(0.45, fract(floor(along).mul(0.618).add(chance.mul(7)))));
      under = mix(under, mix(c.background, c.ink, mix(0.09, 0.3, c.light)), streak);

      // The count, solid from its foot as far as it is filled and in outline above.
      const size = min(aspect.mul(0.67), COUNT).toVar();
      const wide = FIGURE_WIDE + APART;
      const box = vec2(u.sub(start.add(AHEAD).sub(size.mul(wide * 2 - APART))), p.y.add(size.mul(0.5))).div(size).toVar();
      const shape = min(count[0].at(box), count[1].at(box.sub(vec2(wide, 0)))).mul(size).toVar();
      const outline = max(shape, shape.add(LINE).negate());
      const solid = max(shape, box.y.sub(filled).mul(size));
      const counted = inside(min(outline, solid)).toVar();
      under = mix(under, c.stops[0], counted);

      // On the count, marks are printed in whichever of the ground and the ink is dark.
      const dark = mix(c.background, c.ink, c.light);
      under = marks.on(under, u, p.y, [mix(c.ink, dark, counted), mix(c.stops[1], mix(c.background, c.stops[1], c.light), counted), c.background]);

      // A line across everything for each of the last beats, carried off with what was heard.
      const pace = c.ridge.u.speed.div(rate);
      for (const each of ['x', 'y', 'z', 'w']) {
        const at = start.sub(c.signals.pings[each].mul(pace));
        under = mix(under, c.ink, inside(abs(u.sub(at)).sub(0.0035)));
      }

      // The stripe whose lane this is.
      const own = (of) => LANES.reduce((found, lane, i) => (i ? select(p.y.greaterThan(lane.foot), float(of(lane, i)), found) : found), float(of(LANES[0], 0)));
      const n = int(own((_, i) => i).add(0.5)).toVar();
      const middle = own((lane) => lane.middle).toVar();
      const blue = own((lane) => lane.ink).lessThan(1.5);
      const back = start.sub(u).mul(rate).toVar();
      const live = ears.step(n).min(1).toVar();
      const level = select(back.greaterThan(0), ears.stepAt(n, back.max(0)), live);
      const half = level.mul(own((lane) => lane.tall)).mul(0.47).max(c.ridge.u.lineWidth.mul(0.0011)).toVar();
      const up = p.y.sub(middle).toVar();
      // The loudest of every lane ends on one upright line near the picture's edge. The front
      // is cut back from its upper corner.
      const reach = aspect.mul(0.5).sub(SHORT).sub(middle.mul(LEAN)).sub(start).mul(c.ridge.u.peak.div(PEAK));
      const front = u.sub(start.add(live.mul(reach))).add(max(up.add(half.mul(0.35)), 0).mul(1.05));
      const edge = max(abs(up).sub(half), front.mul(SLANT)).toVar();
      // A stripe that swells quickly has steep edges, so its edge is softened by its slope.
      const slope = length(vec2(dFdx(edge), dFdy(edge)));
      const striped = clamp(float(0.5).sub(edge.div(clamp(slope, dot.mul(0.7), dot.mul(4)))), 0, 1)
        .mul(step(FOOT, p.y)).mul(step(p.y, HEAD));
      // The second stop's stripes are left bare on the count and on panels of their own colour.
      const paint = select(blue, mix(c.stops[1], c.background, max(counted, blued)), mix(c.stops[2], c.background, alike.mul(counted)));
      under = mix(under, paint, striped);
      // A tip in the count's colour goes ahead of each front.
      const tip = max(max(abs(up).sub(half), float(0.009).sub(front.mul(SLANT))), front.mul(SLANT).sub(half.mul(0.16).add(0.009)));
      return mix(under, mix(c.stops[0], c.background, counted), inside(tip).mul(step(0.004, half)));
    }));

    const apart = (a, b) => Math.abs(a.r - b.r) + Math.abs(a.g - b.g) + Math.abs(a.b - b.b);
    return [{
      object: group,
      frame: ({ dt }, ridge) => {
        page.frame();
        ears.update(ridge, dt);
        const { clock, beats, drop } = c.signals;
        panels.run(clock.value);
        marks.run(clock.value);
        rushed.value = (clock.value * RUSH) % 1000;
        const bars = Math.floor(beats.value / BEATS_A_BAR) % 100;
        count[0].set(Math.floor(bars / 10));
        count[1].set(bars % 10);
        filled.value = drop.value > 0.02 ? Math.min(1, 1.25 * (1 - drop.value) ** 2) : 1;
        alike.value = apart(c.stops[0].value, c.stops[2].value) < NEAR ? 1 : 0;
      },
      dispose: () => {
        page.dispose();
        ears.dispose();
        panels.dispose();
        marks.dispose();
      },
    }];
  },
};
