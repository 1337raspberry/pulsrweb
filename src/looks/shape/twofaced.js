// Two posters cut into strips and folded together like a fan: seen from one side they say one
// word and from the other its opposite. The quiet word faces you in silence, and each band
// turns its own pleat as far as it is loud, so that the loud word comes round letter by
// letter. The upper line is the sound as it is heard; in the lower the turns run on down the
// pleats as time goes by, and leave them curved. A drop throws every pleat over at once, and
// they come back with another pair of words.
import { Color, Group, Vector2 } from 'three/webgpu';
import { abs, clamp, float, floor, fract, max, min, mix, select, smoothstep, sqrt, step, texture, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { FLAT, createEars, createPage, sheetOf } from '../print/print.js';
import { letter, measure } from '../print/lettering.js';

const PLEATS = 24;
// The quiet word and the loud one. Of one length, so that a half-turned line is still a word. The
// pleats turn one by one, so the last letters of either may stand alone: they must not spell
// anything unmeant.
const PAIRS = [['FEAR', 'GONE'], ['HIDE', 'TEAR'], ['COLD', 'RIOT']];
// The strips across the page, in heights: the small print along the foot and the ruler between
// the two lines. What is left is shared by the lines, the upper having this much of it.
const FOOT = 0.05;
const RULER = 0.022;
const UPPER = 0.5;
// How far the words are cropped by the edges of their line, as a share of its height.
const CROP = 0.02;
// Narrower than this, to its height, a line is lettered in the narrow face, with stems this
// share of a letter's room.
const NARROW = 1.9;
const STEM = 0.34;
// Pixels to a height in the words, and the weights of the two.
const FINE = 1500;
const WEIGHTS = [0.27, 0.33];
// The levels between which a pleat turns.
const TURNS = [0.14, 0.7];
// The drop: seconds until the last pleat is over, how long they stay, and to come back.
const OVER = 0.3;
const STAYS = 0.75;
const BACK = 0.5;
// Where the lamp is: how far to the left, of a length of one.
const LAMP = 0.42;

// How far apart in brightness a word and its ground have to be, of 1.
const ENOUGH = 0.3;
// Two inks closer than this, over their three channels together, pass for one.
const ALIKE = 0.12;

const clamp01 = (v) => Math.min(1, Math.max(0, v));

// A word stretched to fill a box. The stretch widens the letters and not their strokes, so it
// is found by trying.
function fill(ctx, text, x, y, w, h, weight) {
  // A line hardly wider than it is high takes the narrow face, whose strokes leave room.
  const narrow = w / h < NARROW;
  const [face, thick] = narrow ? ['tight', Math.min(0.155, (w / h / text.length) * STEM)] : ['wide', weight];
  const crop = CROP * h;
  const size = h + crop * 2;
  let [low, high] = [0.05, 8];
  for (let k = 0; k < 18; k++) {
    const mid = (low + high) / 2;
    if (measure(text, { size, face, weight: thick, stretch: mid }) < w + crop * 2) low = mid;
    else high = mid;
  }
  letter(ctx, text, { x: x - crop, y: y + size - crop, size, face, weight: thick, stretch: low });
}

export default {
  name: 'twofaced',
  ridge: false,
  page: true,
  layout: FLAT,
  place: ({ along, height }) => vec3(along, height, 0),
  extras(c) {
    const { u } = c;
    const group = new Group();
    const page = createPage(c);
    const ears = createEars(PLEATS, { keeps: 128 });
    const fine = page.px.div(c.pixelRatio);
    // One word to a row of the sheet, the quiet ones in red and the loud in green.
    const words = sheetOf((ctx, w, h) => {
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'lighter';
      const high = h / PAIRS.length;
      PAIRS.forEach((pair, i) => pair.forEach((word, k) => {
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, i * high, w, high);
        ctx.clip();
        ctx.fillStyle = k ? '#0f0' : '#f00';
        fill(ctx, word, 0, i * high, w, high, WEIGHTS[k]);
        ctx.restore();
      }));
      ctx.globalCompositeOperation = 'source-over';
    });
    // Which pair is up and which was before it, and how far the drop has got.
    const pair = uniform(new Vector2(0, 0));
    const thrown = uniform(0);
    const front = uniform(9);

    const quietGround = c.background;
    const quietWord = c.stops[0];
    // The loud word is in the accent, on whichever of the palette's other colours it stands out
    // from the most. A palette of one ink has it the other way round: the word is the ground.
    const loudWord = uniform(new Color());
    const loudGround = uniform(new Color());

    const top = float(0.5);
    const lines = 1 - FOOT - RULER;
    const upper = lines * UPPER;
    const lower = lines - upper;
    // How far pleat `i` is turned, `back` rows ago: 0 the quiet side, 1 the loud.
    const ridden = (i, back) => {
      const level = ears.stepAt(clamp(i, 0, PLEATS - 1).add(0.5).toInt(), max(back, 0));
      const over = smoothstep(i.div(PLEATS), i.div(PLEATS).add(0.1), front).mul(thrown);
      return max(smoothstep(TURNS[0], TURNS[1], level), over).mul(0.996).add(0.002);
    };
    // The same evened out over a row to either side, so that a pleat bends and does not kink:
    // [how far, how fast that changes in a row].
    const bending = (i, back) => {
      const [a, b, d, e, f] = [-1.1, -0.5, 0, 0.5, 1.1].map((k) => ridden(i, back.add(k)).toVar());
      return [a.add(b.mul(2)).add(d.mul(3)).add(e.mul(2)).add(f).div(9).toVar(), f.sub(a).div(2.2).toVar()];
    };
    const upright = Math.sqrt(1 - LAMP * LAMP);
    group.add(page.sheet((p) => {
      const across = p.x.div(page.aspect).add(0.5).mul(PLEATS).toVar();
      const i = clamp(floor(across), 0, PLEATS - 1).toVar();
      const x = fract(across).toVar();
      const down = top.sub(p.y).toVar();
      const past = step(upper + RULER / 2, down);
      const into = max(down.sub(upper + RULER), 0);
      const back = into.mul(u.rows).mul(past).toVar();
      const [turn, speed] = bending(i, back);
      // The fold stands where the first side ends, and each side is as wide as it faces you.
      const crease = turn.oneMinus().toVar();
      const line = select(past.greaterThan(0.5), into.div(lower), down.div(upper)).clamp(0.004, 0.996);
      const row = select(front.greaterThan(i.div(PLEATS)), pair.x, pair.y);
      const high = mix(upper, lower, past);

      // The fold before this one stands between it and the lamp.
      const before = bending(i.sub(1), back)[0].mul(step(0.5, i));
      const tall = sqrt(max(before.mul(before.oneMinus()), 0)).toVar();
      const reach = tall.mul(0.62).add(1e-3);
      const shadow = smoothstep(reach.mul(0.82), reach.mul(1.12), x).oneMinus().mul(smoothstep(0.01, 0.12, tall)).mul(0.62);
      // And the bottom of every fold is a little dark.
      const valley = min(x, x.oneMinus()).toVar();
      const nook = smoothstep(0, 0.1, valley).oneMinus().mul(0.6).mul(sqrt(max(turn.mul(crease), 0)));

      // One of the two sides as it is seen here, with the lamp on it. A side as wide as `share`
      // leans by the angle whose cosine that is: the first to the lamp, the second away from it.
      const side = (second) => {
        const share = max(second ? turn : crease, 1e-3).toVar();
        const v = (second ? x.sub(crease) : x).div(share).clamp(0, 1);
        const at = vec2(i.add(v).div(PLEATS), row.add(line).div(PAIRS.length).oneMinus());
        // The strips are squeezed by different amounts side by side, so how much of a word a
        // pixel covers is worked out here and not from its neighbours.
        const inks = texture(words.texture, at).grad(vec2(fine.div(page.aspect).div(share), 0), vec2(0, fine.div(high).div(PAIRS.length)));
        const face = second ? mix(loudGround, loudWord, inks.g) : mix(quietGround, quietWord, inks.r);
        const lean = sqrt(max(share.mul(share).oneMinus(), 0));
        const lit = share.mul(upright).add(lean.mul(second ? -LAMP : LAMP)).div(upright);
        // In the lower line a pleat is also bent along its length, which catches the light.
        const bent = speed.mul(past).mul(second ? 1.3 : -1.3);
        return face.mul(clamp(lit.mul(0.92).add(0.08).add(bent), 0.05, 1.18));
      };
      // How far from the crease, in pixels, across it however it runs.
      const pixel = fine.mul(PLEATS).div(page.aspect);
      const steep = speed.mul(past).mul(u.rows).mul(page.aspect).div(PLEATS);
      const off = x.sub(crease).div(pixel).div(sqrt(steep.mul(steep).add(1))).toVar();
      const colour = mix(side(false), side(true), clamp(off.add(0.5), 0, 1)).mul(shadow.oneMinus()).mul(nook.oneMinus());
      const lip = smoothstep(0.2, 1.5, abs(off)).oneMinus().mul(smoothstep(0.02, 0.12, turn)).mul(smoothstep(0.02, 0.12, crease));
      // Between two flat pleats there is a crease and nothing else.
      const slit = smoothstep(0, pixel.mul(1.2), valley).oneMinus().mul(0.3);
      return mix(colour.mul(slit.oneMinus()), vec3(1), lip.mul(0.5));
    }));

    const foot = sheetOf((ctx, w, h) => {
      ctx.fillStyle = '#f00';
      const size = h * 0.34;
      const y = h * 0.67;
      const gap = h * 0.7;
      letter(ctx, 'RENDER YOURSELF TO ALL', { x: gap, y, size, face: 'wide' });
      if (w > h * 22) letter(ctx, 'FORCE MULTIPLICATION INACTIVE', { x: w * 0.46, y, size, face: 'tight', track: 0.1 });
      if (w > h * 16) letter(ctx, 'MANIFOLD AWNING', { x: w - gap, y, size, face: 'wide', align: 'right' });
    });
    const ruler = sheetOf((ctx, w, h) => {
      ctx.fillStyle = '#f00';
      if (w > h * 40) for (let i = 0; i < PLEATS; i++) letter(ctx, String(i + 1).padStart(2, '0'), { x: ((i + 0.08) * w) / PLEATS, y: h * 0.75, size: h * 0.5, face: 'tight', track: 0.06 });
    });
    const strips = page.marks(2, {
      order: 3,
      colour: (q) => {
        const isRuler = step(0.5, q.a.x);
        const over = q.at.x.mul(PLEATS);
        const level = ears.step(clamp(floor(over), 0, PLEATS - 1).add(0.5).toInt());
        const bar = step(0.36, fract(over)).mul(step(fract(over), mix(0.36, 0.92, level))).mul(step(abs(q.at.y.sub(0.5)), 0.17)).mul(isRuler);
        const type = mix(texture(foot.texture, q.at).a, texture(ruler.texture, q.at).a, isRuler);
        return vec4(mix(mix(c.background, c.ink, type), c.stops[1], bar), 1);
      },
    });
    group.add(strips.mesh);
    strips.count(2);

    let at = 0;
    let since = Infinity;
    let dropped = false;
    const bright = ({ r, g, b }) => (0.2126 * r + 0.7152 * g + 0.0722 * b) ** (1 / 2.2);
    return [{
      object: group,
      frame: ({ dt }, ridge) => {
        const aspect = c.resolution.value.x / c.resolution.value.y;
        page.frame();
        ears.update(ridge, dt);
        const wide = Math.min(4096, FINE * aspect);
        words.fit(wide, FINE * (lines / 2) * PAIRS.length);
        foot.fit(Math.min(4096, 128 * (aspect / FOOT)), 128 * Math.min(1, 4096 / (128 * (aspect / FOOT))));
        ruler.fit(Math.min(4096, 2000 * aspect), 2000 * RULER);
        strips.set(0, { x: 0, y: -0.5 + FOOT / 2, w: aspect, h: FOOT, a: [0, 0, 0, 0] });
        strips.set(1, { x: 0, y: 0.5 - upper - RULER / 2, w: aspect, h: RULER, a: [1, 0, 0, 0] });

        const [quiet, accent] = [c.stops[0].value, c.stops[1].value];
        const alike = Math.abs(quiet.r - accent.r) + Math.abs(quiet.g - accent.g) + Math.abs(quiet.b - accent.b) < ALIKE;
        loudWord.value.copy(alike ? c.background.value : accent);
        const word = bright(loudWord.value);
        const far = (colour) => Math.abs(bright(colour) - word);
        const [first, ...others] = [c.stops[2].value, c.ink.value, c.background.value];
        loudGround.value.copy(alike ? accent : far(first) > ENOUGH ? first : others.reduce((a, b) => (far(b) > far(a) ? b : a)));

        const hit = c.signals.drop.value > 0.8;
        if (hit && !dropped && since > OVER + STAYS) {
          pair.value.set((at + 1) % PAIRS.length, at);
          at = pair.value.x;
          since = 0;
        }
        dropped = hit;
        since += dt;
        front.value = Math.min(since / OVER, 1) * 1.15;
        const left = clamp01((since - OVER - STAYS) / BACK);
        thrown.value = since < OVER + STAYS + BACK ? 1 - left * left * (3 - 2 * left) : 0;
      },
      dispose: () => {
        for (const each of [page, ears, words, foot, ruler]) each.dispose();
      },
    }];
  },
};
