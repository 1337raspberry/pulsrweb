// The spectrum written out by hand as one long line of loops, a loop to each band and as large
// as it is loud, in a fat tube that passes over itself at every turn. The live line is striped
// like a stick of rock, casts a shadow and lies in front of everything; the last few before it
// lie behind, plainer and paler. Each beat sends a whip along the line and shoves its stripes
// on. A drop pulls it tight into one straight humming line, which then springs back.
import { BufferAttribute, BufferGeometry, Color, Group, LessDepth, Mesh } from 'three/webgpu';
import { abs, attribute, clamp, cos, exp, float, floor, fract, fwidth, int, mix, mod, pow, select, sin, smoothstep, step, uniform, uniformArray, varying, vec2, vec3, vec4 } from 'three/tsl';
import { LOOPS, humAt, slackAt, slideRate } from '../print/loopy-line.js';
import { FLAT, createEars, createPage } from '../print/print.js';

// Pieces the tube has to a loop, and lines of it, the live one with them.
const PIECES = 112;
const LINES = 5;
// The ridge's cuts from one line to the next at a `rows` setting of ROWS.
const CUTS = 13;
const ROWS = 120;
// Half the tube's width, the radius of the loudest loop at a `peak` setting of PEAK and of the
// quietest, and the outline at a `lineWidth` of 1, in heights.
const FAT = 0.04;
const LOUDEST = 0.32;
const PEAK = 0.6;
const LEAST = 0.004;
const LINE = 0.0075;
// How long the live line is, as a share of the picture's width, where its foot is, in heights
// from the middle, and the size of the line behind (NARROWS along the picture, so that its
// ends stay out of it) and how far up it lies, in heights at a `spacing` of SPACING.
const LONG = 1.12;
const FOOT = -0.4;
const SHRINKS = 0.9;
const NARROWS = 0.985;
const RISES = 0.14;
const SPACING = 0.38;
// How long a stripe and its gap are, in heights.
const STRIPE = 0.125;
// The whip: how far it throws the line, in heights, how many times its own length it runs in a
// second, and how long it is, as a share of the line.
const WHIP = 0.075;
const RUNS = 1.7;
const WAVE = 0.07;
// How far a plucked line shakes, in heights.
const HUMS = 0.06;
// Where the shadow falls, in heights, and how dark it is.
const FALLS = [0.022, -0.03];
const DARKENS = 0.5;
// How far the oldest line has gone into the ground's colour.
const PALES = 0.6;
// How far the pen is moved on to find which way it is going, in loops.
const AHEAD = 0.004;
const DIMMEST = 0.015;

export default {
  name: 'loopy',
  ridge: false,
  page: true,
  layout: FLAT,
  place: ({ along, height }) => vec3(along, height, 0),
  extras(c) {
    const group = new Group();
    const page = createPage(c);
    const ears = createEars(LOOPS, { keeps: 192 });
    const dot = page.px.div(c.pixelRatio);
    const [each, slide, hum] = [uniform(CUTS), uniform(0), uniform(0)];
    const slacks = uniformArray(new Array(LINES).fill(1));
    const dark = uniform(new Color());
    const rope = uniform(new Color());
    const barred = uniform(0);
    const { pings } = c.signals;
    const line = c.ridge.u.lineWidth.mul(LINE);

    // Broad slanting bars of the ground's two tones, coming round with the sound's clock.
    group.add(page.sheet((p) => {
      const slant = p.x.mul(0.9).add(p.y).mul(2.4).sub(c.signals.clock.mul(0.35));
      const bar = clamp(abs(fract(slant).sub(0.5)).sub(0.25).div(2.4 * 1.35).div(dot).add(0.5), 0, 1);
      return mix(c.background, mix(vec3(1), c.ink, c.light), bar.mul(barred));
    }));

    const into = mod(ears.cuts, each).add(ears.phase).div(each);
    const newest = floor(ears.cuts.div(each));
    const adv = page.aspect.mul(LONG / LOOPS);
    const cusp = adv.div(Math.PI * 2);
    const deepOf = (k) => select(k.lessThan(0.5), float(0), k.sub(1).add(into).add(0.35));
    // How large loop `n` of line `k` is, by the same rule as print/loopy-line.js's `sizeOf`.
    const sizeOf = (n, k) => {
      const i = int(clamp(n, 0, LOOPS - 1));
      const level = select(k.lessThan(0.5), ears.step(i), ears.stepAt(i, k.sub(1).add(into).mul(each).max(0.01))).min(1);
      const slack = slacks.element(int(k.add(0.5)));
      const grown = pow(level, 1.1).mul(LOUDEST).mul(c.ridge.u.peak.div(PEAK))
        .add(LEAST).mul(slack).toVar();
      return select(grown.lessThan(cusp), grown.min(cusp.mul(0.42)), grown.add(cusp.mul(0.9)));
    };
    // Where the pen is after `t` loops on line `k` (0 the live one).
    const pen = (t, k) => {
      const at = t.sub(0.5);
      const f = fract(at);
      // A loop shrinks to the next one's size on its way down and grows to it on its way up:
      // the other way about, the change drives the pen backwards and ties a knot in the line.
      const [one, next] = [sizeOf(floor(at), k).toVar(), sizeOf(floor(at).add(1), k).toVar()];
      const least = one.min(next).toVar();
      const r = select(f.lessThan(0.5), mix(one, least, smoothstep(0, 0.5, f)), mix(least, next, smoothstep(0.5, 1, f))).toVar();
      const turn = t.mul(Math.PI * 2);
      const share = t.div(LOOPS).toVar();
      const live = step(k, 0.5);
      let thrown = sin(share.mul(Math.PI)).mul(hum).mul(HUMS);
      for (const each of ['x', 'y']) {
        const off = share.sub(pings[each].mul(RUNS)).add(0.04).div(WAVE);
        thrown = thrown.add(exp(off.mul(off).negate()).mul(WHIP).mul(exp(pings[each].mul(-1.4))));
      }
      const deep = deepOf(k);
      const size = pow(float(SHRINKS), deep);
      const y = float(1).sub(cos(turn)).mul(r).add(thrown.mul(live)).add(FOOT);
      return vec2(share.sub(0.5).mul(page.aspect.mul(LONG)).mul(pow(float(NARROWS), deep)).add(sin(turn).mul(r).mul(size)), y.mul(size).add(deep.mul(RISES).mul(c.ridge.u.spacing.div(SPACING))));
    };

    // A strip of tube for each of `lines`, one after another and each from left to right, so
    // that whatever is written later lies over what is there.
    const strip = (lines) => {
      const many = (LOOPS + 1) * PIECES + 1;
      const spots = new Float32Array(many * 2 * lines.length * 3);
      const order = [];
      lines.forEach((k, l) => {
        for (let i = 0; i < many; i++) {
          for (const side of [0, 1]) spots.set([i / PIECES - 0.5, side * 2 - 1, k], (l * many + i) * 6 + side * 3);
          const n = (l * many + i) * 2;
          if (i) order.push(n - 2, n - 1, n, n, n - 1, n + 1);
        }
      });
      const geometry = new BufferGeometry();
      geometry.setAttribute('position', new BufferAttribute(spots, 3));
      geometry.setIndex(order);
      return geometry;
    };
    const spot = attribute('position', 'vec3');
    // The edge of the tube, `wide` from the pen, and how far across the tube that is.
    const tubeOf = (wide) => {
      const [t, side, k] = [spot.x, spot.y, spot.z];
      const [a, middle, b] = [pen(t.sub(AHEAD), k).toVar(), pen(t, k).toVar(), pen(t.add(AHEAD), k).toVar()];
      const way = b.sub(a).normalize();
      const [to, from] = [middle.sub(a), b.sub(middle)];
      // On the inside of a bend tighter than the tube is wide, only as far in as its middle.
      const bend = to.x.mul(from.y).sub(to.y.mul(from.x));
      const round = to.length().pow(3).div(abs(bend).max(1e-12));
      const reach = wide.mul(pow(float(SHRINKS), deepOf(k)));
      const off = select(bend.mul(side).greaterThan(0), round.min(reach), reach).mul(side).toVar();
      return { at: middle.add(vec2(way.y.negate(), way.x).mul(off)), off };
    };
    const made = [];
    const drawn = (lines, order, material) => {
      const geometry = strip(lines);
      const mesh = new Mesh(geometry, material);
      mesh.frustumCulled = false;
      mesh.renderOrder = order;
      group.add(mesh);
      made.push(geometry, material);
    };

    const tube = tubeOf(float(FAT + 0.002));
    const inked = page.plain();
    inked.side = 2;
    inked.vertexNode = page.onPage(tube.at);
    const [t, across, k] = [varying(spot.x), varying(tube.off), varying(spot.z)];
    const deep = varying(deepOf(spot.z));
    // A loop has a whole number of stripes, so that they meet from one loop to the next.
    const stripes = varying(floor(sizeOf(floor(spot.x), spot.z).mul(Math.PI * 2).add(adv).div(STRIPE).add(0.5)).max(1), 'v_stripes').setInterpolation('flat');
    const inside = (d) => clamp(float(0.5).sub(d.div(dot)), 0, 1);
    const live = step(k, 0.5);
    const half = pow(float(SHRINKS), deep).mul(FAT);
    const which = mod(newest.sub(floor(k.add(0.5))), 3);
    const own = select(which.lessThan(0.5), c.stops[0], select(which.lessThan(1.5), c.stops[1], c.stops[2]));
    const along = t.mul(stripes).add(varying(spot.y).mul(FAT / STRIPE * 0.9)).sub(slide).toVar();
    const stripe = clamp(float(0.25).sub(abs(fract(along).sub(0.5))).div(fwidth(along).max(1e-5)).add(0.5), 0, 1);
    const paint = mix(own, mix(rope, c.stops[0], stripe), live);
    const shaded = mix(paint, mix(paint, dark, 0.34), step(across.div(half), -0.28));
    const gloss = inside(abs(across.sub(half.mul(0.4))).sub(half.mul(0.11))).mul(mix(0.3, 0.9, live));
    const pale = mix(deep.div(LINES).mul(PALES), 0, live);
    const fill = inside(abs(across).sub(half.sub(line)));
    // The lines behind are outlined in a darker shade of their own colour, not in the dark.
    const ink = mix(mix(mix(own, dark, 0.62), dark, live), mix(shaded, vec3(1), gloss), fill);
    inked.fragmentNode = vec4(mix(ink, c.background, pale), inside(abs(across).sub(half)));
    drawn(Array.from({ length: LINES - 1 }, (_, i) => LINES - 1 - i), 2, inked);

    // The live line's shadow on the pile. It is written into the depth as it is drawn, so that
    // where the line crosses itself the shadow is not laid twice.
    const cast = page.plain({ depthTest: true, depthWrite: true, depthFunc: LessDepth });
    cast.side = 2;
    cast.vertexNode = page.onPage(tubeOf(float(FAT)).at.add(vec2(...FALLS)));
    cast.fragmentNode = vec4(dark, DARKENS);
    drawn([0], 3, cast);
    drawn([0], 4, inked);

    const bright = ({ r, g, b }) => r * 0.2126 + g * 0.7152 + b * 0.0722;
    let shoved = 0;
    return [{
      object: group,
      frame: ({ dt }, ridge) => {
        page.frame();
        ears.update(ridge, dt);
        const { drop } = c.signals;
        const { u } = c.ridge;
        const lit = c.light.value > 0.5;
        const [ink, ground] = [c.ink.value, c.background.value];
        dark.value.copy(lit ? ink : ground).multiplyScalar(lit ? Math.min(1, DIMMEST / Math.max(bright(ink), 1e-4)) : 0.14);
        rope.value.setRGB(1, 1, 1);
        // White stripes would be lost beside a first stop that is white itself.
        if (bright(c.stops[0].value) > 0.9) rope.value.copy(ground).lerp(ink, 0.12);
        // The bars show as much on black as on a bright ground, where the same step is lost.
        barred.value = lit ? 0.055 : 0.012 + 0.12 * Math.min(1, bright(ground) * 2.5);
        each.value = Math.max(Math.round((CUTS * u.rows.value) / ROWS), 2);
        const since = drop.value > 0.02 ? -1.2 * Math.log(Math.min(drop.value, 1)) : 1e3;
        for (let k = 0; k < LINES; k++) slacks.array[k] = slackAt(since, k);
        hum.value = humAt(since);
        shoved = (shoved + slideRate(pings.value.x) * Math.min(dt, 0.1)) % 1000;
        slide.value = shoved;
      },
      dispose: () => {
        page.dispose();
        ears.dispose();
        for (const each of made) each.dispose();
      },
    }];
  },
};
