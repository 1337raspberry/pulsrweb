// A wall pasted with years of posters, torn open: a great ragged hole through sheet after
// sheet of paper, with the sound behind the wall as columns of light. The hole in the front
// poster is the spectrum on the frame it is heard, bass at its foot and the top end at its
// head: the louder a band, the further it is torn, and strips of paper curl out from the tear.
// Every few rows what was heard is left behind as a torn edge of its own on the next sheet
// down, and sinks towards the light.
//
// On a drop somebody slaps a fresh poster over the lot, wet with paste, and it is torn open in
// its turn. Without one that happens every 48 beats, so that no poster is up for ever.
import { DataTexture, FloatType, Group, NearestFilter, RedFormat, Vector2 } from 'three/webgpu';
import {
  Fn, abs, atan, clamp, dot, exp, float, floor, fract, int, ivec2, length, max, mix, normalize, sin, smoothstep, step, texture, textureLoad, uniform, vec2, vec3,
} from 'three/tsl';
import { POSTER_COUNT, drawPoster } from '../print/flyposted-art.js';
import { mx_noise_float } from '../lib/noise.js';
import { FLAT, createEars, createPage, sheetOf } from '../print/print.js';

// How many sheets there are under the front poster, and how many stretches of the sound tear.
const SHEETS = 7;
const BANDS = 24;
// How many rows go by before the tear is left behind on a sheet of its own.
const EACH = 24;
// Lengths are in picture heights. The hole's middle in a picture this wide and in a tall one,
// how much wider it is than tall, its radius in the front poster and in the deepest sheet, and
// how much further a loud band tears each.
const WIDE = 1.54;
const MIDDLE = [0.27, -0.07];
const TALL_MIDDLE = [0.05, -0.06];
const WIDER = 1.3;
const RADII = [0.3, 0.15];
const TEARS = [0.36, 0.13];
// The way the bass lies from the hole's middle, in radians from straight down.
const LEANS = -0.45;
// The white of the torn paper at its widest, and how far a sheet's shade falls on the next.
const TORN = 0.026;
const SHADE = 0.055;
// The strips that curl out from a tear: how many there is room for round it, the longest, and
// where the shade of one falls from it.
const STRIPS = 19;
const STRIP = 0.21;
const FALLS = [-0.016, 0.022];
// The posters are drawn small, this many to a row and to a column, for the sheets underneath.
const ACROSS = 4;
const DOWN = 3;
// A fresh poster: how many seconds it takes to go up, how long after that the tear takes to
// open, and how many it takes to dry. And how many beats one stays up without a drop, and the
// least seconds between two.
const GOES_UP = 0.2;
const OPENS = 0.5;
const DRIES = 7;
const BEATS = 48;
const LEAST = 4;
// The settings' values in the look's own preset, against which others are measured.
const OWN = { peak: 0.6, lineWidth: 1.25, rows: 78 };

export default {
  name: 'flyposted',
  ridge: false,
  page: true,
  layout: FLAT,
  place: ({ along, height }) => vec3(along, height, 0),
  extras(c) {
    const group = new Group();
    const page = createPage(c);
    const ears = createEars(BANDS, { keeps: 1 });
    // The tears, a row to a sheet: first the one being torn now.
    const torn = new Float32Array(BANDS * (SHEETS + 1));
    const tornTexture = new DataTexture(torn, BANDS, SHEETS + 1, RedFormat, FloatType);
    tornTexture.minFilter = tornTexture.magFilter = NearestFilter;
    const middle = uniform(new Vector2(...MIDDLE));
    const wider = uniform(WIDER);
    // Sheets so far, how far the newest has sunk (0 to 1), how far a loud band tears and how
    // much curls, against the look's own, and how small the deepest hole is.
    const pasted = uniform(0);
    const sinks = uniform(0);
    const tears = uniform(1);
    const curls = uniform(1);
    const deepest = uniform(RADII[1]);
    // The front poster: which of the two canvases it is on, how far up it is, how far its hole
    // has opened, how wet it is, and the numbers of the two posters.
    const onSecond = uniform(0);
    const up = uniform(1);
    const open = uniform(1);
    const wet = uniform(0);
    // Any of them may be the first one up.
    const first = Math.floor(Math.random() * POSTER_COUNT);
    const numbers = [first, (first + 1) % POSTER_COUNT];
    const kinds = uniform(new Vector2(...numbers));

    const fronts = [0, 1].map((i) => sheetOf((ctx, w, h) => drawPoster(ctx, numbers[i], 0, 0, w, h)));
    const frontsAt = fronts.map((each) => texture(each.texture));
    const stack = sheetOf((ctx, w, h) => {
      for (let i = 0; i < POSTER_COUNT; i++) drawPoster(ctx, i, ((i % ACROSS) * w) / ACROSS, (Math.floor(i / ACROSS) * h) / DOWN, w / ACROSS, h / DOWN);
    });
    const stackAt = texture(stack.texture);

    // Paper is never quite white, and black ink never quite black.
    const white = vec3(0.86, 0.845, 0.79);
    const soot = vec3(0.012, 0.011, 0.012);
    const [one, two, three] = c.stops;
    // Which inks poster number `n` is printed in: its ground, its first ink and its second.
    const printed = (inks, n) => {
      const kind = n.mod(6).toVar();
      const pick = (...from) => from.reduce((out, each, i) => (i ? mix(out, each, step(i - 0.5, kind)) : each), from[0]);
      const ground = pick(two, white, one, white, soot, three.mul(0.94));
      const first = pick(soot, two, white, soot, two, soot);
      const second = pick(white, one.mul(0.9).add(0.02), soot, two, mix(one, white, 0.12), one);
      // An ink that would not show on what it is printed over is swapped for one that does.
      const shows = (ink, on) => {
        const plain = mix(white, soot, step(0.18, on.dot(vec3(0.21, 0.72, 0.07))));
        return mix(plain, ink, smoothstep(0.03, 0.06, length(ink.sub(on))));
      };
      const under = mix(ground, shows(second, ground), inks.y).toVar();
      return mix(under, shows(first, under), inks.x);
    };

    // ---- the tears ---------------------------------------------------------------------
    // How far outside sheet `k`'s tear a point is, how loud the band is that tore it there, and
    // the angle round the hole.
    const tearAt = (p, k, radius, reach) => {
      const q = p.sub(middle).div(vec2(wider, 1)).toVar();
      const angle = atan(q.x, q.y.negate()).add(LEANS).toVar();
      const round = abs(fract(angle.div(Math.PI * 2).add(0.5)).sub(0.5)).mul(2);
      const band = round.mul(BANDS).sub(0.5).clamp(0, BANDS - 1).toVar();
      const read = (by) => textureLoad(tornTexture, ivec2(int(floor(band).add(by).min(BANDS - 1)), k)).x;
      const loud = mix(read(0), read(1), smoothstep(0, 1, fract(band))).toVar();
      const rough = mx_noise_float(p.mul(8).add(k * 7.3)).mul(0.04).add(mx_noise_float(p.mul(31).add(k * 3.1)).mul(0.011));
      const edge = float(radius).add(loud.pow(1.3).mul(reach)).add(rough);
      return { d: length(q).sub(edge).toVar(), loud, angle };
    };
    // How far a strip of torn paper curls out over the sheet there: tongues, each its own length.
    const stripAt = ({ loud, angle }, k) => {
      const at = fract(angle.div(Math.PI * 2)).mul(STRIPS).add(sin(angle.mul(3).add(k * 2)).mul(0.3)).toVar();
      const own = fract(sin(floor(at).mod(STRIPS).mul(12.99).add(k * 4.1)).mul(43.7)).toVar();
      // Its tip leans to one side, and it comes down to nothing at either end.
      const tip = mix(0.33, 0.67, fract(own.mul(9))).toVar();
      const side = max(tip.sub(fract(at)).div(tip), fract(at).sub(tip).div(tip.oneMinus()));
      return side.pow(1.7).oneMinus().mul(loud.mul(0.8).add(0.24)).mul(smoothstep(0.32, 0.75, own)).mul(STRIP).mul(curls).toVar();
    };

    // Creases in a pasted sheet: how the light falls on them, about 1.
    const creasesAt = (p, k) => {
      const lie = (at) => {
        const long = mx_noise_float(at.mul(vec2(2.1, 3.4)).add(mx_noise_float(at.mul(1.7)).mul(0.9)).add(k * 5)).toVar();
        return abs(long).mul(9).min(1).oneMinus().pow(2).mul(0.6).add(mx_noise_float(at.mul(6).add(k * 2)).mul(0.35));
      };
      const e = 0.0035;
      const here = lie(p).toVar();
      return vec2(here.sub(lie(p.add(vec2(e, 0)))), here.sub(lie(p.add(vec2(0, e)))));
    };

    const wall = Fn(([p]) => {
      const fine = mx_noise_float(p.mul(150)).toVar();
      const from = p.sub(middle).toVar();
      const out = length(from.div(vec2(wider, 1))).toVar();
      const level = c.signals.level;

      // ---- the light behind the wall -----------------------------------------------------
      const across = from.x.div(wider).div(0.44).add(0.5).mul(BANDS).toVar();
      const band = clamp(floor(across), 0, BANDS - 1);
      const loud = ears.step(int(band)).toVar();
      const beam = abs(fract(across).sub(0.5)).toVar();
      const tall = loud.mul(0.27).add(0.012);
      const inBeam = smoothstep(0.3, 0.36, beam).oneMinus().mul(smoothstep(0, 0.012, tall.sub(abs(from.y))));
      const halo = exp(abs(from.y).sub(tall).max(0).mul(-16)).mul(exp(beam.mul(-1.6))).mul(loud);
      // It burns in the first ink, or in the third where that is black.
      const strong = (ink) => max(ink.x, max(ink.y, ink.z));
      const glare = mix(three, one, smoothstep(0.03, 0.2, strong(one))).mul(1.15).add(0.02).toVar();
      let picture = glare.mul(halo.mul(1.5).add(level.mul(0.42)).mul(exp(out.mul(-1.6)).mul(1.3)).add(0.05)).add(mix(glare, vec3(1), 0.8).mul(inBeam).mul(loud.mul(0.6).add(0.7))).toVar();

      // ---- the sheets under the front one --------------------------------------------------
      for (let k = SHEETS; k >= 1; k--) {
        const age = sinks.add(k - 1).div(SHEETS).clamp(0, 1).toVar();
        const tear = tearAt(p, k, mix(float(RADII[0]), deepest, age), mix(float(TEARS[0]).mul(tears), TEARS[1], age.sqrt()));
        const d = tear.d;
        const n = pasted.sub(k).add(600).toVar();
        const which = n.mod(POSTER_COUNT);
        const turn = sin(n.mul(2.4)).mul(0.07);
        const slid = p.add(page.slide.mul(0.05 * (k / SHEETS)));
        const at = vec2(slid.x.add(slid.y.mul(turn)), slid.y.sub(slid.x.mul(turn))).div(vec2(page.aspect, 1)).mul(0.9).add(0.5).clamp(0.003, 0.997);
        const cell = vec2(which.mod(ACROSS), float(DOWN - 1).sub(floor(which.div(ACROSS).add(0.001))));
        const inks = stackAt.sample(at.add(cell).div(vec2(ACROSS, DOWN)));
        const lies = mx_noise_float(p.mul(vec2(3, 7)).add(k * 3)).mul(0.13).add(0.9);
        const width = float(TORN).mul(mx_noise_float(p.mul(12).add(k * 3.1)).mul(0.9).add(0.6)).max(0.003);
        const fibre = white.mul(fine.mul(0.13).add(0.98)).mul(smoothstep(0, 0.02, d).mul(0.2).add(0.86));
        let sheet = mix(fibre, printed(inks, n).mul(lies), smoothstep(-0.0012, 0.0012, d.sub(width)));
        if (k <= 2) {
          const strip = stripAt(tear, k);
          const share = d.div(strip.max(1e-3)).toVar();
          sheet = sheet.mul(exp(d.sub(strip).max(0).mul(-38)).mul(smoothstep(0.004, 0.03, strip)).mul(0.5).oneMinus());
          const rolls = sin(share.clamp(0, 1).mul(2.5).add(0.35)).mul(0.62).add(0.4);
          sheet = mix(sheet, white.mul(rolls), smoothstep(page.px.negate(), page.px, strip.sub(d)).mul(step(0.004, strip)));
        }
        // The light from behind catches the edges nearest it.
        const warmed = sheet.mul(mix(0.98, 0.6, age)).add(sheet.mul(glare).mul(exp(d.max(0).mul(-30))).mul(level.mul(1.4).add(0.12)).mul(age.mul(0.8).add(0.25)));
        const shade = exp(d.negate().max(0).div(-SHADE)).mul(0.66);
        picture = mix(picture.mul(shade.oneMinus()), warmed, clamp(d.div(page.px).add(0.5), 0, 1)).toVar();
      }

      // ---- the front poster ------------------------------------------------------------------
      const frame = p.div(vec2(page.aspect, 1)).add(0.5).toVar();
      // It goes up from the top, a roll of it running down the wall.
      const rolled = frame.y.sub(up.mul(-1.16).add(1.08)).toVar();
      const fresh = step(0, rolled).toVar();
      const second = mix(onSecond.oneMinus(), onSecond, fresh).toVar();
      const slope = creasesAt(p, 0).toVar();
      const bent = frame.add(slope.mul(0.006));
      const inks = mix(frontsAt[0].sample(bent), frontsAt[1].sample(bent), second).toVar();
      const number = mix(kinds.x, kinds.y, second);
      const damp = wet.mul(fresh).toVar();
      const light = normalize(vec2(-0.6, 0.8));
      const falls = dot(slope, light).toVar();
      const blotch = smoothstep(-0.1, 0.5, mx_noise_float(p.mul(3.2).add(20))).mul(damp);
      const gloss = smoothstep(0.1, 0.34, falls.add(mx_noise_float(p.mul(vec2(4, 26))).mul(0.12))).mul(damp.mul(0.5).add(0.05));
      let front = printed(inks, number).mul(fine.mul(0.05).add(1)).mul(falls.mul(1.5).add(1).clamp(0.55, 1.35)).mul(blotch.mul(0.3).oneMinus()).add(vec3(gloss));
      const metal = smoothstep(0.1, 0.25, inks.z);
      front = mix(front, vec3(inks.z.mul(0.95).add(0.1)), metal);

      const opened = mix(1, open, fresh).toVar();
      const reach = float(TEARS[0]).mul(tears);
      const tear = tearAt(p, 0, float(RADII[0]), reach);
      const shut = opened.oneMinus().mul(0.95).toVar();
      const d = tear.d.add(shut).toVar();
      const strip = stripAt(tear, 0).mul(opened).toVar();
      const width = float(TORN).mul(mx_noise_float(p.mul(11)).mul(0.9).add(0.75)).max(0.004);
      const fibre = white.mul(fine.mul(0.13).add(1)).mul(smoothstep(0, 0.025, d).mul(0.16).add(0.92));
      front = mix(fibre, front, smoothstep(-0.0012, 0.0012, d.sub(width)));
      // The shade of the strips on it, from where the light has them a little up and to the left.
      const under = p.add(vec2(...FALLS)).toVar();
      const thrown = tearAt(under, 0, float(RADII[0]), reach);
      const lies = stripAt(thrown, 0).mul(opened).toVar();
      front = front.mul(smoothstep(-0.004, 0.022, lies.sub(thrown.d.add(shut))).mul(smoothstep(0.004, 0.03, lies)).mul(0.55).oneMinus());
      // The strips themselves: the back of the paper, rolled, with the print showing through.
      const share = d.div(strip.max(1e-3)).clamp(0, 1).toVar();
      const rolls = sin(share.mul(2.55).add(0.3)).mul(0.66).add(0.38);
      const back = white.mul(rolls).mul(inks.x.mul(0.07).oneMinus()).add(glare.mul(exp(share.mul(-5))).mul(level).mul(0.35));
      const lip = smoothstep(0.003, 0.0075, strip.sub(d).add(fine.mul(0.0025)));
      front = mix(front, mix(white.mul(1.06), back, lip), smoothstep(page.px.negate(), page.px, strip.sub(d)).mul(step(0.004, strip)));
      const shade = exp(d.negate().max(0).div(-SHADE * 1.3)).mul(0.72);
      picture = mix(picture.mul(shade.oneMinus()), front, clamp(d.div(page.px).add(0.5), 0, 1)).toVar();
      // The roll of the fresh one, and its shade on the old.
      const going = step(up, 0.999);
      const tube = sin(rolled.div(0.075).clamp(0, 1).mul(Math.PI)).mul(0.75).add(0.25);
      picture = mix(picture, white.mul(tube), step(0, rolled).mul(step(rolled, 0.075)).mul(going));
      picture = picture.mul(exp(rolled.negate().max(0).mul(-16)).mul(step(rolled, 0)).mul(going).mul(0.7).oneMinus());
      return picture;
    });
    // The whole wall shakes a little when a poster is slapped on it.
    const shaken = uniform(new Vector2());
    group.add(page.sheet((p) => wall(p.add(shaken))));

    // ---- from frame to frame -------------------------------------------------------------
    const held = new Float32Array(BANDS);
    let born = null;
    let since = 99;
    let beatsThen = 0;
    let last = 0;
    let order = first;

    // Puts up the next poster on whichever canvas is not showing.
    function putUp() {
      order = (order + 5) % POSTER_COUNT;
      const free = onSecond.value ? 0 : 1;
      numbers[free] = order;
      fronts[free].paint();
      if (free) kinds.value.y = order;
      else kinds.value.x = order;
      onSecond.value = free;
      since = 0;
    }

    return [{
      object: group,
      frame: ({ dt }, ridge) => {
        page.frame();
        ears.update(ridge, dt);
        const [w, h] = [c.resolution.value.x, c.resolution.value.y];
        const aspect = w / h;
        for (const each of fronts) each.fit(Math.min(w, 2400), Math.min(w, 2400) / aspect);
        stack.fit(3072, 1536);
        if (aspect < 1) middle.value.set(...TALL_MIDDLE);
        else middle.value.set(MIDDLE[0] * (aspect / WIDE), MIDDLE[1]);
        middle.value.addScaledVector(page.slide.value, 0.04);
        wider.value = WIDER * Math.min(Math.max(aspect / WIDE, 0.5), 1.4);
        tears.value = Math.min(c.u.peak.value / OWN.peak, 1.7);
        curls.value = Math.min(Math.max(c.u.lineWidth.value / OWN.lineWidth, 0), 1.8);
        deepest.value = RADII[1] * Math.min(Math.max(OWN.rows / Math.max(c.u.rows.value, 1), 0.4), 1.5);

        const { drop, beats } = c.signals;
        since += dt;
        const struck = drop.value > 0.9 && last <= 0.9;
        last = drop.value;
        if (since > LEAST && (struck || beats.value - beatsThen >= BEATS)) {
          putUp();
          beatsThen = beats.value;
        }
        up.value = Math.min(since / GOES_UP, 1);
        const opens = Math.min(Math.max((since - GOES_UP * 1.6) / OPENS, 0), 1);
        open.value = 1 - (1 - opens) ** 3;
        wet.value = Math.exp(-since / DRIES);
        const shakes = Math.exp(-Math.max(since - GOES_UP, 0) * 11) * (since > GOES_UP * 0.8 ? 0.009 : 0);
        shaken.value.set(Math.sin(since * 95) * shakes, Math.cos(since * 71) * shakes);

        if (!ridge) return;
        if (born === null || ridge.cuts - born >= EACH || ridge.cuts < born) {
          torn.copyWithin(BANDS * 2, BANDS, BANDS * SHEETS);
          torn.set(held, BANDS);
          held.fill(0);
          born = ridge.cuts;
          pasted.value = (pasted.value + 1) % 600;
        }
        sinks.value = Math.min((ridge.cuts - born + ridge.phase) / EACH, 1);
        for (let i = 0; i < BANDS; i++) {
          torn[i] = ears.now[i];
          held[i] = Math.max(held[i], ears.now[i]);
        }
        tornTexture.needsUpdate = true;
      },
      dispose: () => {
        page.dispose();
        ears.dispose();
        tornTexture.dispose();
        for (const each of fronts) each.dispose();
        stack.dispose();
      },
    }];
  },
};
