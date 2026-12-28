// A slit of white-hot light down a black page. The live spectrum bursts from it sideways, the
// bass at the foot, and what was heard streams off as hundreds of thin lines, smeared by their
// own speed. Whatever is loudest burns red, all the way out, and is written down in the corner.
import { Group } from 'three/webgpu';
import { Fn, abs, clamp, exp, float, floor, fract, hash, length, max, min, mix, smoothstep, step, texture, uniform, vec2, vec3 } from 'three/tsl';
import { FLAT, createEars, createPage, sheetOf } from '../print/print.js';
import { createFigures } from '../print/metal-figures.js';
import { pen } from '../print/metal-hud.js';
import { taking } from '../lib/ridge-rays.js';
import { letter, measure } from '../print/lettering.js';

const BANDS = 32;
const KEEPS = 180;
// Where the slit stands across the picture, in heights, for a picture as wide as it is
// composed for; and where the lowest and the highest band leave it.
const SLIT = -0.42;
const COMPOSED = 1.54;
const FOOT = -0.4;
const TALL = 0.8;
// How far the light goes in a row's time, in heights, and how much the lines open out from one
// another for each height they have gone.
const ROW = 0.0105;
// The settings all these are for: how high the peaks are, and how far apart two rows.
const USUAL_PEAK = 0.6;
const USUAL_SPACING = 0.38;
const OPENS = 0.16;
// The lines, in three weights: how many of them, how much of its place each fills, how
// bright, over how many rows it is smeared, and a number to tell them apart by.
const LINES = [[22, 0.34, 0.42, 7, 3], [84, 0.2, 1.15, 4, 11], [230, 0.24, 1.35, 2.5, 29]];
// The glow is read four times, each this many rows further back than the last.
const SPREAD = 5;
// How much of the light is red, in heights at the slit: round nothing, and how much more round
// the loudest.
const RED = [0.012, 0.125];
// How quickly the red follows, in seconds, how long it keeps to one band, and how much louder
// another has to be for it to leave sooner.
const FOLLOWS = 0.032;
const STAYS = 0.34;
const LOUDER = 0.3;
// On a drop it is thrown open this far, in heights, and closes again over so many seconds.
const THROWN = 0.72;
const CLOSES = 0.9;
// How many of the last loudest are listed.
const LISTED = 9;
// The ends of the spectrum, in hertz.
const [LOW, HIGH] = [50, 16000];

const follow = (from, to, dt, tau) => from + (to - from) * (1 - Math.exp(-dt / tau));

export default {
  name: 'collisions',
  ridge: false,
  page: true,
  layout: FLAT,
  place: ({ along, height }) => vec3(along, height, 0),
  extras(c) {
    const group = new Group();
    const page = createPage(c);
    const ears = createEars(BANDS, { keeps: KEEPS });
    const { stops, background, light, ink } = c;
    const slit = uniform(SLIT);
    // The middle of the red where it leaves the slit, and how much there is of it, in heights.
    const middle = uniform(0);
    const wide = uniform(RED[0]);
    const px = page.px;
    // The levels are read in a dozen places, so as a function and not written out at each.
    const sound = Fn(([band, back]) => ears.at(band, back)).setLayout(taking('measuredSound', 'float', { band: 'float', back: 'float' }));
    const row = c.u.spacing.mul(ROW / USUAL_SPACING);
    const reach = c.u.peak.div(USUAL_PEAK);
    // The light's own colours: dim, white-hot, and the one ember, for the loudest.
    const [dim, ember, hot] = stops;

    // Where a line that is at a height so far out left the slit, and which band that is, 0 to 1.
    const leftAt = (y, out) => y.div(out.mul(OPENS).add(1));
    const bandAt = (y, out) => leftAt(y, out).sub(FOOT).div(TALL);
    // The light near a point with none of its lines, for the glow.
    const near = (p) => {
      const out = p.x.sub(slit).toVar();
      const v = bandAt(p.y, abs(out)).toVar();
      const back = abs(out).div(row).toVar();
      // Each pixel reads a little further back or forward than its neighbours, so that the
      // glow's edges are grain and not steps.
      const strewn = hash(floor(p.x.div(px)).add(floor(p.y.div(px)).mul(4099)).add(9e6)).mul(SPREAD);
      const read = (dv, db) => sound(clamp(v.add(dv), 0, 1), back.add(strewn).add(db * SPREAD));
      const level = read(0, 0).mul(0.28).add(read(0.04, 1).mul(0.26)).add(read(-0.04, 2).mul(0.24)).add(read(0.015, 3).mul(0.22));
      const ends = smoothstep(-0.09, 0.03, v).mul(smoothstep(0.97, 1.09, v).oneMinus());
      return level.mul(level).mul(ends).mul(mix(exp(out.mul(9)), exp(out.mul(-0.75)), step(0, out)));
    };
    // Whether a line that left the slit at a height is red, 0 or 1 but for a soft edge.
    const reddened = (y) => smoothstep(wide.mul(0.5).sub(0.002), wide.mul(0.5).add(0.004), abs(y.sub(middle))).oneMinus();
    const tinted = (all, held) => {
      const plain = mix(mix(dim.mul(0.35), dim, smoothstep(0, 0.35, all)), mix(hot, vec3(1.7), smoothstep(0.95, 2.1, all)), smoothstep(0.3, 1, all));
      const red = mix(mix(ember.mul(0.4), ember, smoothstep(0, 0.4, all)), mix(ember.mul(1.3), hot.mul(1.6), smoothstep(1.2, 2.3, all)), smoothstep(0.35, 1, all));
      return mix(plain, red, held);
    };

    const print = sheetOf(drawPrint);
    group.add(page.sheet((p) => Fn(() => {
      const x = p.x.sub(slit).toVar();
      const out = abs(x).toVar();
      const right = step(0, x).toVar();
      const v = bandAt(p.y, out).toVar();
      const back = out.div(row).toVar();
      const ends = smoothstep(-0.012, 0.012, v).mul(smoothstep(0.988, 1.012, v).oneMinus()).toVar();
      const total = float(0).toVar();
      for (const [lines, wide, gain, smear, seed] of LINES) {
        const place = v.mul(lines).toVar();
        const own = floor(place).add(seed * 131).add(1000).toVar();
        const chance = hash(own).toVar();
        const lies = fract(place).sub(hash(own.add(7)).mul(0.4).add(0.3)).toVar();
        // They do not all set out at once, so a beat has a ragged front; and the further
        // out, the longer the smear.
        const late = hash(own.add(19)).mul(14).mul(smoothstep(0, 16, back));
        const from = back.sub(late).max(0).toVar();
        const long = float(smear).mul(back.mul(0.022).add(0.6)).toVar();
        const band = floor(place).add(0.5).div(lines);
        const heard = sound(band, from).mul(0.4).add(sound(band, from.add(long)).mul(0.35)).add(sound(band, from.add(long.mul(2))).mul(0.25)).toVar();
        const pixel = px.mul(lines).div(out.mul(OPENS).add(1).mul(TALL));
        const half = max(float(wide).mul(chance.mul(0.8).add(0.35)), pixel.mul(0.62)).min(0.3);
        total.addAssign(exp(lies.div(half).pow(2).mul(-2.5)).mul(min(float(wide).div(half).mul(1.2), 1)).mul(heard.pow(2)).mul(chance.mul(chance).mul(1.5).add(0.12)).mul(gain));
      }
      total.mulAssign(ends.mul(smoothstep(c.u.rows.mul(0.75), c.u.rows, back).oneMinus()).mul(mix(exp(out.mul(-24)), exp(out.mul(-0.5)), right)));

      // The burst: every band flares out of the slit the moment it is heard, as far as it is
      // loud, both ways; and the slit itself, a hair of light, wide where it is loud.
      const now = ears.heard(v).mul(ends).toVar();
      const flare = exp(out.div(now.pow(1.7).mul(mix(0.1, 0.3, right)).mul(reach).add(0.004)).negate()).mul(now.pow(1.4)).mul(1.5);
      const hair = exp(out.div(px.mul(0.9).add(now.mul(now).mul(0.006))).pow(1.5).negate()).mul(now.mul(2.2).add(0.42)).mul(smoothstep(0.4, 0.62, abs(p.y)).oneMinus());
      const haze = near(p).mul(0.42);
      // The list in the corner is kept clear.
      const corner = abs(p.sub(vec2(page.aspect.mul(0.5).sub(0.15), 0.385))).sub(vec2(0.12, 0.08));
      const clear = mix(1, smoothstep(0, 0.09, length(max(corner, 0))).mul(0.88).add(0.12), step(1.48, page.aspect));
      const all = total.mul(2.3).add(flare).add(hair).add(haze).mul(clear).toVar();
      const held = reddened(leftAt(p.y, out)).mul(smoothstep(-0.02, 0.05, x)).toVar();

      const marks = texture(print.texture, vec2(p.x.div(page.aspect), p.y).add(0.5)).toVar();
      const strength = clamp(all.mul(1.7), 0, 1);
      const dark = mix(background, tinted(all, held), strength).add(dim.mul(marks.r).mul(0.5)).add(hot.mul(marks.b).mul(0.9));
      // On paper the light is ink.
      const wet = mix(mix(dim, ink, smoothstep(0.04, 0.5, all)), ember, held);
      const paper = mix(mix(background, wet, clamp(all.max(1e-4).pow(0.62).mul(1.25).sub(0.03), 0, 0.97)), ink, max(marks.r.mul(0.62), marks.b));
      return mix(dark, paper, light);
    })(), { order: 0, depth: 0.6 }));

    const list = createFigures(page, { inks: [mix(dim.mul(1.6), dim, light), mix(hot, ink, light), mix(hot, ink, light)], order: 2, lines: 24, rings: 1, figures: 260 });
    group.add(...list.meshes);

    // ---- what is printed ------------------------------------------------------------------------

    function drawPrint(ctx, w, h) {
      ctx.globalCompositeOperation = 'lighter';
      const d = pen(ctx, w, h, c.pixelRatio.value * Math.max(1, c.u.lineWidth.value));
      const half = w / h / 2;
      const x = slit.value;
      // The word, up the edge of the page.
      const word = 'COLLISIONS';
      const size = Math.min(0.94 / measure(word, { size: 1, face: 'wide' }), Math.max(0.03, (x + half - 0.09) * 0.55));
      ctx.save();
      ctx.translate(d.X(-half + 0.03 + size), d.Y(-0.47));
      ctx.rotate(-Math.PI / 2);
      ctx.fillStyle = '#0000ff';
      letter(ctx, word, { x: 0, y: 0, size: size * h, face: 'wide' });
      ctx.fillStyle = '#ff0000';
      // On a narrow page the bands' names stand where this would go.
      if (x + half > 0.03 + size + 0.1) letter(ctx, 'FEWER RESOURCES ARE KNOWN THAN CAN BE SEEN. NO OBSERVANCES ARE ABSOLUTE. CREATE ALL MECHANISMS TO SERVE THE SINGULAR. DO NOT REPEAT DEMIHERTZ.', { x: 0, y: 0.021 * h, size: 0.0085 * h, face: 'tiny' });
      ctx.restore();
      // The bands' names beside the slit.
      d.ink('#ff0000');
      for (const hz of [50, 100, 200, 400, 800, 1600, 3200, 6400, 12800]) {
        const y = FOOT + (Math.log(hz / LOW) / Math.log(HIGH / LOW)) * TALL;
        d.box(x - 0.052, y, 0.012, 1 / h);
        letter(ctx, hz >= 1000 ? `${hz / 1000}K` : String(hz), { x: d.X(x - 0.057), y: d.Y(y - 0.0036), size: 0.0078 * h, face: 'tiny', align: 'right' });
      }
    }

    // ---- what is loudest -------------------------------------------------------------------------

    const taken = [];
    let band = 4;
    let kept = 0;
    let open = 0;
    let dropped = 99;
    let was = 0;
    let count = 0;

    function look(dt) {
      const drop = c.signals.drop.value;
      dropped = drop > was + 0.3 ? 0 : dropped + dt;
      was = drop;
      kept += dt;
      let best = 0;
      for (let b = 1; b < BANDS; b++) if (ears.now[b] > ears.now[best]) best = b;
      if (best !== band && ears.now[best] > 0.35 && (kept > STAYS || ears.now[best] > ears.now[band] + LOUDER)) {
        band = best;
        kept = 0;
      }
      const around = RED[0] + RED[1] * ears.now[band] * (c.u.peak.value / USUAL_PEAK);
      // It is written down once it has been the loudest for a while: how loud it is, as a
      // share of the loudest it has been lately, and its pitch.
      if (kept < STAYS / 2 && kept + dt >= STAYS / 2) {
        taken.unshift({ n: (count += 1), loud: Math.round(ears.now[band] * 100), hz: LOW * (HIGH / LOW) ** ((band + 0.5) / BANDS) });
        taken.length = Math.min(taken.length, LISTED);
      }
      const away = dropped < CLOSES ? (1 - dropped / CLOSES) ** 3 : 0;
      open = follow(open, around, dt, FOLLOWS);
      wide.value = open + (THROWN - open) * away;
      middle.value = follow(middle.value, (FOOT + ((band + 0.5) / BANDS) * TALL) * (1 - away), dt, FOLLOWS);
    }

    function write(high, half) {
      const pixel = c.pixelRatio.value / high;
      list.begin(pixel);
      const x = half - 0.03;
      if (half > 0.74) {
        const top = 0.455;
        list.say('TAKEN', x - 0.235, top, 0.0105);
        list.line([[x - 0.235, top - 0.012], [x, top - 0.012]], 0.4);
        taken.forEach(({ n, loud, hz }, i) => {
          const y = top - 0.034 - i * 0.0165;
          list.say(String(n % 10000).padStart(4, '0'), x - 0.235, y, 0.0088, 1);
          list.say(`${String(loud).padStart(3, ' ')} %`, x - 0.16, y, 0.0088, i ? 0.55 : 0);
          list.say(`${String(Math.round(hz)).padStart(5, ' ')} HZ`, x - 0.062, y, 0.0088, 1);
        });
      }
      list.end();
    }

    let laid = '';
    return [{
      object: group,
      frame: ({ dt }, ridge) => {
        page.frame();
        ears.update(ridge, dt);
        const { x, y } = c.resolution.value;
        const half = x / y / 2;
        const n = Math.min(1.35, x / y / COMPOSED);
        slit.value = Math.max(SLIT * n, -half + 0.13);
        const now = `${x} ${y} ${c.pixelRatio.value} ${c.u.lineWidth.value}`;
        if (now !== laid && !print.fit(x, y)) print.paint();
        laid = now;
        look(dt);
        write(y, half);
      },
      dispose: () => {
        for (const each of [page, ears, print, list]) each.dispose();
      },
    }];
  },
};
