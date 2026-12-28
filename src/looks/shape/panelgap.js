// One painted panel, so close that a single stencilled warning runs out of the picture on
// every side. Its toothed lower edge is the spectrum: where a band is loud the edge draws back
// and bares the metal under it, and what it leaves above it are the scratches it has worn into
// the paint. A lamp low over the panel rakes across it on the beat and picks out everything
// that has a thickness: the paint's chipped rim, the scratches, the rivets. On a drop the paint
// is blasted off and another warning is sprayed on.
import { DataTexture, FloatType, Group, NearestFilter, RedFormat, Vector2 } from 'three/webgpu';
import {
  abs, clamp, dFdx, dFdy, dot, exp, float, fwidth, floor, fract, int, ivec2, length, max, min, mix, normalize, select, smoothstep, sqrt, texture, textureLoad, uniform, varying, vec2, vec3,
} from 'three/tsl';
import { createDecals, inked } from '../print/decals.js';
import { LAID, bell, createWords, ink, inside } from '../print/label-kit.js';
import { mx_fractal_noise_float, mx_noise_float } from '../lib/noise.js';
import { HIGH, NOTES, SPAN, WIDE, createStencil } from '../print/panelgap-marks.js';
import { FLAT, createEars, createPage } from '../print/print.js';

const BANDS = 22;
// Where the edge lies at rest and how far the loudest band draws it back at the height setting
// PEAK, in heights; the share of a band's width that is level, the rest being the slopes.
const EDGE = -0.2;
const DRAWS = 0.33;
const PEAK = 0.6;
const LEVEL = 0.56;
// Where the bare metal ends and the paint of the next panel begins, in heights.
const BARE = -0.325;
// How many old edges are scratched into the paint, how many of the sound's rows apart, and how
// far each has crept from the one after it, in heights, at the spacing setting SPACED.
const SCRATCHES = 11;
const ROWS_APART = 9;
const CREEPS = 0.034;
const SPACED = 0.38;
// How far to either side of an old edge its hairlines reach, in heights.
const SCRAPES = 0.0085;
// The setting for how many rows there are at which every scratch is kept.
const ROWS = 60;
// The rivets: how far apart along the seam, how big, and the row they lie in, in heights.
const RIVETS = 0.128;
const RIVET = 0.0125;
const RIVETED = -0.365;
// The seam that crosses the panel upright, in heights from the middle.
const SEAM = 0.44;
// How much what is on the panel bends, in heights at one height from the middle.
const BENDS = 0.14;
// How high over the panel the lamp is, in heights, how long a sweep takes and how soon the
// flare of a beat sinks, in seconds.
const LAMP = 0.3;
const SWEEPS = 0.34;
const FADES = 0.32;
// How bright a thing is before the lamp's light on it is held back, white being 1.
const SOFTENS = 0.62;
// The drop, in seconds: the paint is off, the new coat starts, and it is all on.
const BLASTED = 0.42;
const SPRAYS = 0.75;
const SPRAYED = 1.7;

export default {
  name: 'panelgap',
  ridge: false,
  page: true,
  layout: FLAT,
  place: ({ along, height }) => vec3(along, height, 0),
  extras(c) {
    const group = new Group();
    const page = createPage(c);
    const ears = createEars(BANDS, { keeps: 8 });
    const decals = createDecals();
    const words = createWords(NOTES);
    const stencil = createStencil();
    const { px, aspect } = page;
    const fine = px.div(c.pixelRatio);
    const lamp = uniform(new Vector2(0, 0.3));
    const flare = uniform(0);
    const draws = uniform(DRAWS);
    // How far the newest scratch has crept, 0 to 1 of a step, and how far apart they lie.
    const crept = uniform(0);
    const creeps = uniform(CREEPS);
    // How wide a scratch is, and how many are kept, both as shares of what is usual.
    const broad = uniform(1);
    const lasts = uniform(1);
    // How far the blast has gone up the panel, and how far across it the new coat has come and
    // the marking after it: all of it is past 2, none short of -2.
    const blast = uniform(-2);
    const spray = uniform(9);
    const marks = uniform(9);
    const worn = new Float32Array(BANDS * SCRATCHES);
    const scratched = new DataTexture(worn, BANDS, SCRATCHES, RedFormat, FloatType);
    scratched.minFilter = NearestFilter;
    scratched.magFilter = NearestFilter;
    scratched.needsUpdate = true;

    const paint = c.background;
    const mark = c.stops[0];
    const primer = c.stops[2];
    const steel = mix(vec3(0.42, 0.44, 0.47), vec3(0.62, 0.63, 0.64), c.light);

    // The outline of an old edge at `x`, from the level of each band, its corners worn round:
    // [height, slope].
    const teeth = (x, levelOf) => {
      const at = x.div(aspect).add(0.5).mul(BANDS).toVar();
      const i = floor(at).toVar();
      const off = at.sub(i).sub(0.5).toVar();
      const here = levelOf(i).toVar();
      const beside = levelOf(i.add(select(off.lessThan(0), -1, 1))).toVar();
      // From the middle of the slope, which two bands share, out to where this one is level.
      const k = clamp(abs(off).sub(LEVEL / 2).div(1 - LEVEL), 0, 1).toVar();
      const eased = k.mul(k).mul(k.mul(-2).add(3));
      const slope = beside.sub(here).mul(k.mul(k.oneMinus()).mul(6 * BANDS / (1 - LEVEL))).div(aspect);
      return vec2(mix(here, beside, eased), slope);
    };
    // How far `p` is from the live edge, above 0 over it: the nearest of the level of its own
    // band, the two slopes beside it and the levels beyond them.
    const reach = (p) => {
      const cell = aspect.div(BANDS).toVar();
      const at = p.x.div(aspect).add(0.5).mul(BANDS).toVar();
      const i = floor(at).toVar();
      const x = at.sub(i).sub(0.5).mul(cell).toVar();
      const [before, here, after] = [-1, 0, 1].map((k) => live(i.add(k)).mul(draws).add(EDGE).toVar());
      const flat = cell.mul(LEVEL / 2).toVar();
      const from = vec2(x, p.y).toVar();
      const span = (ax, ay, bx, by) => {
        const a = vec2(ax, ay).toVar();
        const way = vec2(bx, by).sub(a).toVar();
        const off = from.sub(a).toVar();
        return length(off.sub(way.mul(clamp(dot(off, way).div(max(dot(way, way), 1e-9)), 0, 1))));
      };
      const near = min(span(flat.negate(), here, flat, here), min(
        min(span(flat.sub(cell), before, flat.negate(), here), span(flat, here, cell.sub(flat), after)),
        min(span(cell.negate().sub(flat), before, flat.sub(cell), before), span(cell.sub(flat), after, cell.add(flat), after)),
      ));
      const k = clamp(abs(x).sub(flat).div(cell.sub(flat.mul(2))), 0, 1);
      return select(p.y.greaterThan(mix(here, select(x.lessThan(0), before, after), k)), near, near.negate());
    };
    const live = (i) => ears.step(int(i.clamp(0, BANDS - 1)));
    const old = (row) => (i) => textureLoad(scratched, ivec2(int(i.clamp(0, BANDS - 1)), row)).x;

    // The light at a point whose surface leans by `lean`: [diffuse, the shine of a gloss that
    // tight].
    const lit = (p, lean, gloss) => {
      const normal = normalize(vec3(lean.negate(), 1)).toVar();
      const to = vec3(lamp.sub(p), LAMP).toVar();
      const near = float(1).div(dot(to, to).mul(1.7).add(0.42)).toVar();
      const way = normalize(to).toVar();
      const half = normalize(way.add(vec3(0, 0, 1)));
      return vec2(max(dot(normal, way), 0).mul(near), max(dot(normal, half), 0).pow(gloss).mul(near));
    };
    // The panel is a piece of something round: it falls away above and below, and whatever is
    // set out on it bends with it.
    const round = (p) => vec2(p.x.mul(0.2), p.y.sub(0.06).mul(0.72));
    const bent = (p) => vec2(p.x.sub(p.y.mul(p.y).mul(BENDS)), p.y.add(p.x.mul(p.x).mul(BENDS / 2)));
    const brightness = flare.mul(0.34).add(0.44);

    // Grain of the paint at several sizes, one and the same for everything that chips or wears.
    const grainOf = (p) => mx_noise_float(vec3(p.mul(7), 2.5)).mul(0.55).add(mx_noise_float(vec3(p.mul(24), 7.5)).mul(0.5)).add(mx_noise_float(vec3(p.mul(83), 4.5)).mul(0.28));
    // How much of it paint so far in from its edge can take before it is off.
    const holds = (inland) => smoothstep(0, 0.085, inland).mul(0.62).add(0.1);

    // Where a point comes in the sweep of the can across the panel, and how bare it is, blasted
    // and not yet sprayed again.
    const sweepOf = (p) => p.x.div(aspect).mul(2).add(p.y.mul(0.35)).add(mx_noise_float(vec3(p.mul(7), 2.5)).mul(0.1));
    const blownAt = (p, rough, swept) => smoothstep(-0.04, 0.02, blast.sub(p.y.mul(1.7)).add(rough.mul(0.35))).mul(smoothstep(-0.12, 0.12, spray.sub(swept)).oneMinus());

    group.add(page.sheet((p) => {
      const over = reach(p).toVar();

      const coarse = mx_noise_float(vec3(p.mul(7), 2.5)).toVar();
      const rough = grainOf(p).toVar();

      // The scratches: each point belongs to the old edge that has marked it most, and what that
      // one left is a bundle of hairlines where it lay level, with a deep one in the middle.
      // [how marked, which edge and how far from it, how steep it was]
      let most = vec3(0);
      for (let k = 0; k < SCRATCHES; k++) {
        const was = teeth(p.x, old(k)).toVar();
        const y = was.x.mul(draws).add(EDGE).add(float(k).add(crept).mul(creeps));
        const off = p.y.sub(y).div(sqrt(was.y.mul(draws).mul(was.y.mul(draws)).add(1))).add(rough.mul(0.003)).toVar();
        const age = min(float(k).add(crept).div(lasts.mul(SCRATCHES)), 1);
        // Cut where it lay level, and only grazed where it ran steeply.
        const deep = smoothstep(0.1, 0.45, was.x).mul(age.oneMinus()).div(abs(was.y).mul(draws).mul(0.35).add(1));
        const here = deep.mul(bell(off.div(broad.mul(SCRAPES)))).toVar();
        most = select(here.greaterThan(most.x), vec3(here, off.add(k), abs(was.y).mul(draws)), most).toVar();
      }
      const astray = fract(most.y.add(0.5)).sub(0.5).toVar();
      const hairs = mx_noise_float(vec3(p.x.mul(7), astray.mul(620), floor(most.y.add(0.5)).mul(3.7))).add(mx_noise_float(vec3(p.x.mul(31), astray.mul(900), 5.5)).mul(0.4)).sub(most.z.mul(1.2));
      const core = smoothstep(0.0004, 0.0017, abs(astray).div(broad)).oneMinus().mul(most.x).mul(1.5);
      const furrow = clamp(core.mul(smoothstep(-0.35, 0, rough.add(most.x.mul(0.3)))), 0, 1).toVar();
      const scratch = clamp(max(furrow, smoothstep(0.62, 0.9, hairs.add(most.x.mul(0.85)))), 0, 1).mul(smoothstep(0.02, 0.12, most.x)).toVar();

      const upper = step01(p.y.sub(BARE));
      // Where there is paint: over the edge, but for its chips, and on the panel below.
      const below = float(BARE).sub(p.y).toVar();
      const inland = max(over, below).toVar();
      const on = bent(p).toVar();
      const seam = on.x.sub(SEAM).toVar();
      const tough = min(holds(inland), smoothstep(0.004, 0.05, abs(seam)).mul(0.36).add(0.4)).toVar();
      const chip = rough.sub(tough).toVar();
      const sprayedOn = sweepOf(p).toVar();
      const blown = blownAt(p, rough, sprayedOn).mul(upper).toVar();
      const coat = smoothstep(0.002, 0.0055, inland.add(rough.mul(0.006))).mul(smoothstep(0, 0.03, chip).oneMinus()).mul(blown.oneMinus()).toVar();
      const undercoat = smoothstep(-0.003, 0.006, inland).mul(smoothstep(0.05, 0.09, chip).oneMinus()).mul(blown.oneMinus()).toVar();

      // The marking: crisp where the stencil lay close, with a haze of overspray and its specks.
      const turned = vec2(on.x.mul(0.9925).sub(on.y.mul(0.1219)), on.x.mul(0.1219).add(on.y.mul(0.9925))).div(max(aspect.div(SPAN), 1).mul(1.03)).toVar();
      const at = vec2(turned.x.div(SPAN).add(0.5), turned.y.mul(WIDE / HIGH / SPAN).add(0.5)).toVar();
      const close = texture(stencil.texture, at).a.toVar();
      const blur = fwidth(close).mul(0.7).add(0.02);
      const crisp = smoothstep(blur.negate(), blur, close.sub(0.5));
      const haze = texture(stencil.texture, at).level(5).a.toVar();
      const speck = smoothstep(0.52, 0.6, mx_noise_float(vec3(p.mul(340), 1.5)).add(haze.mul(0.75)).add(mx_noise_float(vec3(p.mul(160), 5.5)).mul(0.35)));
      const marking = smoothstep(-0.1, 0.1, marks.sub(sprayedOn)).toVar();
      const covered = max(crisp.mul(0.985), haze.mul(haze).mul(0.22).add(speck.mul(0.5).mul(smoothstep(0.02, 0.3, haze)))).mul(marking).mul(upper).toVar();

      // Rivets in a row under the bare strip and up both sides of the seam.
      const along = vec2(fract(p.x.div(RIVETS)).sub(0.5).mul(RIVETS), p.y.sub(RIVETED));
      const beside = vec2(abs(seam).sub(0.03), fract(p.y.div(RIVETS).add(0.3)).sub(0.5).mul(RIVETS));
      const riveted = min(length(along), max(length(beside), smoothstep(0.02, 0.04, over).oneMinus())).toVar();
      const head = smoothstep(RIVET * 0.72, RIVET, riveted).oneMinus().toVar();
      const ring = bell(riveted.sub(RIVET * 1.08).div(0.0016)).toVar();
      const groove = bell(seam.div(0.0024)).mul(step01(over)).toVar();

      // Everything's height over the bare metal, in heights, and from it how the surface leans.
      const peel = mx_noise_float(vec3(p.mul(120), 3.5)).mul(0.0001);
      const plate = smoothstep(-0.0016, 0.0016, over).mul(0.0042);
      const height = plate.add(coat.mul(peel.add(0.0011))).add(undercoat.mul(0.0004)).sub(furrow.mul(coat).mul(0.0013)).add(head.mul(0.0022)).sub(ring.mul(0.0012)).sub(groove.mul(0.003)).toVar();
      const lean = vec2(dFdx(height), dFdy(height)).div(fine);
      const leans = lean.div(max(length(lean).mul(0.55), 1)).add(round(p)).toVar();

      // Bare metal is brushed along the panel, so its shine is drawn out across the brushing.
      const brushed = mx_noise_float(vec3(p.x.mul(5), p.y.mul(420), 6.5)).mul(0.16).add(mx_noise_float(vec3(p.x.mul(2), p.y.mul(90), 8.5)).mul(0.1)).toVar();
      const metalLight = lit(p, leans.add(vec2(0, brushed)), float(13)).toVar();
      const bare = steel.mul(metalLight.x.mul(brightness).mul(0.8).add(0.12).add(brushed.mul(0.05))).add(vec3(1, 0.985, 0.96).mul(metalLight.y.mul(brightness).mul(1.15)));

      const light = lit(p, leans, float(46)).toVar();
      const dust = mx_fractal_noise_float(vec3(p.mul(3.2), 9.5), 3).mul(0.09).add(coarse.mul(0.03)).add(1);
      const coloured = mix(mix(primer.mul(0.8), paint, coat), mark, covered.mul(coat)).mul(dust).toVar();
      // A long lamp overhead lies mirrored along the panel, bent by its curve and by every dent.
      const tube = on.y.sub(0.36).sub(lamp.x.mul(0.03)).add(leans.y.sub(round(p).y).mul(0.05)).toVar();
      const mirrored = smoothstep(-0.045, -0.02, tube).mul(smoothstep(0.02, 0.06, tube).oneMinus()).mul(0.085).mul(brightness);
      const painted = coloured.mul(light.x.mul(brightness).mul(1.05).add(0.27)).add(light.y.mul(brightness).mul(0.24)).add(mirrored);
      const surface = mix(bare, painted, max(coat, undercoat).mul(scratch.oneMinus())).toVar();

      // The gap itself, dark.
      const gap = bell(over.add(0.0022).div(0.0019));
      // The painted panel throws its shadow away from the lamp, on to the metal below it.
      const thrown = reach(p.add(normalize(lamp.sub(p)).mul(0.024)));
      const shadow = smoothstep(-0.012, 0.01, thrown).oneMinus().mul(0.7).add(0.3).mul(smoothstep(0, 0.02, over.negate()).mul(0.45).add(0.55));
      const shown = surface.mul(select(over.lessThan(0), shadow, 1)).mul(gap.mul(0.92).oneMinus()).mul(groove.mul(0.72).oneMinus()).mul(ring.mul(0.5).oneMinus()).toVar();
      // Bright paint close to the lamp eases towards white and does not go flat.
      const spare = max(shown.sub(SOFTENS), 0);
      return min(shown, SOFTENS).add(exp(spare.div(SOFTENS - 1)).oneMinus().mul(1 - SOFTENS));
    }));

    // The small markings along the gap, under the same lamp: a = its place in the sheet of
    // decals or of words, b = [ink, 1 for lettering, 1 on the panel
    // that moves, 0].
    let place;
    const plain = mix(c.ink, paint, 0.12);
    const small = page.marks(140, {
      order: 1, material: LAID,
      move: (m) => {
        place = varying(m.at);
        return {};
      },
      colour: (q) => {
        const p = place.add(q.from).toVar();
        const rough = grainOf(p).toVar();
        const own = select(q.b.x.lessThan(0.5), plain, mark);
        const uv = mix(q.a.xy, q.a.zw, q.at);
        const seen = inked(texture(decals.texture, uv), own, mark, own);
        const word = texture(words.texture, uv).a;
        const shade = lit(p, round(p), float(46)).x.mul(brightness).mul(1.05).add(0.27);
        const kept = smoothstep(-0.72, -0.5, mx_noise_float(vec3(p.mul(150), 2.5)).add(mx_noise_float(vec3(p.mul(24), 7.5)).mul(0.3))).mul(smoothstep(-0.01, 0.015, rough.sub(holds(abs(p.y.sub(BARE))))).oneMinus());
        const there = select(q.b.z.greaterThan(0.5), blownAt(p, rough, sweepOf(p)).oneMinus(), inside(p.y.sub(BARE), fine));
        return ink(select(q.b.y.greaterThan(0.5), own, seen.rgb).mul(shade), select(q.b.y.greaterThan(0.5), word, seen.a).mul(kept.mul(0.92)).mul(there));
      },
    });
    group.add(small.mesh);

    // ---- from here on ordinary code ----------------------------------------------------------

    function dress(wide) {
      let n = 0;
      const put = (from, name, x, y, h, colour = 0, { middle = false, upper = false } = {}) => {
        const w = h * from.aspect(name);
        small.set(n++, { x: middle ? x : x + w / 2, y, w, h, a: from.rect(name), b: [colour, from === words ? 1 : 0, upper ? 1 : 0, 0] });
        return w;
      };
      const left = -wide / 2;
      // A scale of the bands along the lower panel's edge.
      for (let i = 0; i < BANDS; i++) {
        const x = left + ((i + 0.5) / BANDS) * wide;
        const [a, b] = [Math.floor((i + 1) / 10), (i + 1) % 10];
        put(words, `d${a}`, x - 0.0048, BARE - 0.0155, 0.0098, 0, { middle: true });
        put(words, `d${b}`, x + 0.0048, BARE - 0.0155, 0.0098, 0, { middle: true });
      }
      const row = -0.4185;
      let x = left + 0.05;
      const next = (from, name, h, colour, space = 0.03) => {
        const w = h * from.aspect(name);
        if (x + w > wide / 2 - 0.04) return;
        put(from, name, x, row, h, colour);
        x += w + space;
      };
      next(decals, 'loudtri', 0.046, 0, 0.018);
      put(words, 'slide', x, row + 0.0125, 0.0155, 1);
      put(words, 'gap', x, row - 0.0125, 0.0098, 0);
      x += 0.0155 * words.aspect('slide') + 0.045;
      next(decals, 'hazard', 0.02, 1);
      next(decals, 'register', 0.026, 0);
      next(decals, 'keepclear', 0.026, 1);
      next(decals, 'arrowlabel', 0.028, 0);
      next(decals, 'target', 0.03, 0);
      next(decals, 'cautiontag', 0.036, 1);
      next(decals, 'ruler', 0.022, 0);
      next(decals, 'pull', 0.026, 1);
      next(decals, 'barcode', 0.03, 0);
      put(words, 'part', left + 0.05, -0.4685, 0.0105, 0);
      put(words, 'touch', left + 0.05 + 0.0105 * words.aspect('part') + 0.03, -0.4685, 0.0092, 0);
      // And beside the seam, where there is room for them.
      const aside = SEAM + 0.075;
      if (aside + 0.2 < wide / 2) {
        const upper = { upper: true };
        put(decals, 'register', aside, 0.452, 0.026, 0, upper);
        put(words, 'seam', aside + 0.04, 0.4585, 0.0125, 0, upper);
        put(words, 'pry', aside + 0.04, 0.4415, 0.0092, 0, upper);
      }
      small.count(n);
    }

    let across = 0;
    let since = Infinity;
    let cuts = null;
    let recut = false;
    let beats = 0;
    let [from, to, swept] = [0.3, 0.3, 1];
    const loudest = new Float32Array(BANDS);

    return [{
      object: group,
      frame: ({ dt }, ridge) => {
        page.frame();
        ears.update(ridge, dt);
        const { beats: counted, beat, level, centroid, drop } = c.signals;
        const wide = c.resolution.value.x / c.resolution.value.y;
        if (wide && wide !== across) {
          across = wide;
          dress(wide);
        }
        draws.value = (DRAWS * c.u.peak.value) / PEAK;
        creeps.value = (CREEPS * c.u.spacing.value) / SPACED;
        broad.value = Math.max(0.3, c.u.lineWidth.value);
        lasts.value = Math.min(1, Math.max(0.1, c.u.rows.value / ROWS));

        // Every few rows the furthest the edge has drawn back is scratched in.
        for (let i = 0; i < BANDS; i++) loudest[i] = Math.max(loudest[i], ears.now[i]);
        if (ridge) {
          cuts ??= ridge.cuts;
          if (ridge.cuts - cuts >= ROWS_APART) {
            cuts = ridge.cuts;
            worn.copyWithin(BANDS, 0, BANDS * (SCRATCHES - 1));
            worn.set(loudest, 0);
            loudest.fill(0);
            scratched.needsUpdate = true;
          }
          crept.value = Math.min(1, (ridge.cuts - cuts + ridge.phase) / ROWS_APART);
        }

        if (counted.value !== beats) {
          beats = counted.value;
          from = lamp.value.x;
          to = (beats % 2 ? 1 : -1) * across * (0.2 + 0.2 * (level.value || 0));
          swept = 0;
        }
        swept = Math.min(1, swept + dt / SWEEPS);
        lamp.value.set(from + (to - from) * (1 - (1 - swept) ** 3), 0.12 + (centroid.value || 0) * 0.34);
        flare.value = Math.max(flare.value * Math.exp(-dt / FADES), beat.value || 0, (level.value || 0) * 0.8);

        // The blast runs up the panel, and the new coat and its marking come from the left.
        since += dt;
        if (drop.value > 0.95 && since > SPRAYED + 0.5) {
          since = 0;
          recut = true;
        }
        if (since > BLASTED + 0.1 && recut) {
          recut = false;
          stencil.next();
          worn.fill(0);
          scratched.needsUpdate = true;
        }
        blast.value = since < SPRAYED + 0.3 ? -1.3 + (since / BLASTED) * 2.8 : -2;
        const come = since > SPRAYED ? 9 : -1.7 + Math.max(0, (since - SPRAYS) / (SPRAYED - SPRAYS)) * 4.4;
        spray.value = come;
        marks.value = since < BLASTED + 0.1 ? 9 : come - 0.7;
      },
      dispose: () => {
        for (const each of [page, ears, decals, words, stencil, scratched]) each.dispose();
      },
    }];
  },
};

// 1 above nothing and 0 below it.
function step01(x) {
  return select(x.greaterThan(0), 1, 0);
}
