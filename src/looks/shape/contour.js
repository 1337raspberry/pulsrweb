// A survey map of a word. The letters are too large for the page and stand in terraces, and
// each terrace is the spectrum drawn round them: bass at a letter's foot, up both its sides to
// the treble at its crown, standing out from it as far as each band is loud. The newest lies
// highest, against the letters; the ones before have moved outwards and lie lower, each in the
// shadow of the next, and where two letters' terraces meet the newer covers the older. Peaks
// are marked with their heights. On a drop another word breaks through and buries the map.
import { DataTexture, DataUtils, Group, HalfFloatType, LinearFilter, RGBAFormat, RGFormat, Vector4 } from 'three/webgpu';
import { Break, Fn, If, Loop, abs, clamp, dot, float, floor, fract, int, length, max, min, mix, mod, normalize, select, smoothstep, sqrt, step, texture, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { FLAT, createEars, createPage, sheetOf } from '../print/print.js';
import { LAID } from '../print/label-kit.js';
import { letter } from '../print/lettering.js';
import { createField, layWord, placeOf } from '../print/survey.js';

const BANDS = 48;
// Rows of sound kept as terraces, and points to one.
const KEPT = 96;
const POINTS = 192;
// The words, and which point of each is in the page's middle. They need not mean anything.
const WORDS = [['QSLK', 0.36], ['FFTP', 0.6], ['SKJZ', 0.4], ['LKRT', 0.62]];
// The capitals' height, in heights, and the most of the page's width it may be.
const TALL = 0.43;
const SHARE = 0.36;
// How far the loudest band stands out, in heights, and the peak setting at which that holds.
const REACH = 0.125;
const FULL_AT = 0.6;
// Round a letter's very middle, in its counters, all the bands run together: there the sound
// dies away, from the second of these distances to the first, in heights.
const CORE = [0.02, 0.17];
// Where the middle of a letter that a shorter word lacks is put, in heights: far off any page.
const NOWHERE = 99;
// The most terraces that can lie over a point and have to be looked through.
const DEEP = 22;
// Which way the lamp is, how far a terrace throws its shadow, and which of the terraces above
// a point are asked whether they shade it.
const LAMP = [-0.6, 0.8];
const THROWS = 0.0085;
const ABOVE = [1, 2, 4, 8];
// Every so many lines one is heavier.
const HEAVY = 5;
// A drop: seconds in which the new word spreads over the page, and how far that is.
const SPREADS = 0.75;
const FAR = 1.3;
// Rows of the next word's field worked out in a frame.
const AHEAD = 6;
// Heights marked on peaks: how many at most, how loud a peak must be, and seconds between two.
const SPOTS = 24;
const PEAK = 0.38;
const EVERY = 0.1;
// The marks' numbers run from the quietest that is marked to the loudest, in decibels.
const LEAST = 90;
const NUMBERS = 32;

const half = DataUtils.toHalfFloat;
const smoothed = (data, w, h, format) => {
  const made = new DataTexture(data, w, h, format, HalfFloatType);
  made.minFilter = LinearFilter;
  made.magFilter = LinearFilter;
  made.needsUpdate = true;
  return made;
};

export default {
  name: 'contour',
  ridge: false,
  page: true,
  layout: FLAT,
  place: ({ along, height }) => vec3(along, height, 0),
  extras(c) {
    const { u } = c;
    const group = new Group();
    const page = createPage(c);
    const ears = createEars(BANDS, { keeps: 128 });
    const fine = page.px.div(c.pixelRatio);

    // The terraces: line 0 the live row, then the rows cut, over and over. Two numbers a point:
    // the level, and how fast it changes along the letter.
    const held = new Uint16Array(POINTS * (KEPT + 1) * 2);
    const terraces = smoothed(held, POINTS, KEPT + 1, RGFormat);
    const head = uniform(0);
    const phase = uniform(0);
    const cuts = uniform(0);
    const write = (line, read) => {
      for (let i = 0; i < POINTS; i++) {
        const x = Math.min(BANDS - 1, Math.max(0, ((i + 0.5) / POINTS) * BANDS - 0.5));
        const k = Math.min(BANDS - 2, Math.floor(x));
        const t = x - k;
        const [a, b] = [Math.min(read(k), 1), Math.min(read(k + 1), 1)];
        held[(line * POINTS + i) * 2] = half(a + (b - a) * t * t * (3 - 2 * t));
        held[(line * POINTS + i) * 2 + 1] = half((b - a) * 6 * t * (1 - t) * BANDS);
      }
    };
    const levelOf = (band, k) => {
      const line = select(k.lessThan(0.5), float(0), mod(head.sub(k).add(KEPT * 2), KEPT).add(1));
      return texture(terraces, vec2(band, line.add(0.5).div(KEPT + 1))).level(0).xy;
    };

    // Three words are held, each with its field and its letters drawn: the one on the page, the
    // one that it buries, and the next, made ready in quiet so that a drop has only to show it.
    const words = [0, 1, 2].map(() => {
      const held = { letters: [], field: null, made: smoothed(new Uint16Array(4), 1, 1, RGBAFormat), ready: false };
      held.face = sheetOf((ctx, w, h) => {
        ctx.fillStyle = '#f00';
        ctx.beginPath();
        for (const { contours } of held.letters) {
          for (const points of contours) {
            points.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](w / 2 + x * h, h / 2 - y * h));
            ctx.closePath();
          }
        }
        ctx.fill();
      });
      held.face.canvas.getContext('2d');
      return held;
    });
    // What the shader reads of the first two. `middles` are the letters' own along the page, the
    // two at even places and the two at odd.
    const maps = [0, 1].map((i) => ({ node: texture(words[i].made), seen: texture(words[i].face.texture), middles: uniform(new Vector4()) }));
    const extent = uniform(new Vector4(1, 1, 1, 1));
    // How far the new word has spread, in heights from its letters.
    const front = uniform(9);

    const reach = u.peak.div(FULL_AT).mul(REACH);
    const apart = float(1).div(u.rows);
    const lamp = vec2(...LAMP);
    const [bold, loud, low] = c.stops;

    group.add(page.sheet((p) => {
      const onField = (q) => q.div(extent.xy).add(0.5);
      const fresh = maps[0].node.sample(onField(p)).level(0).toVar();
      const buried = step(front, min(fresh.x, fresh.z)).toVar();
      const fieldAt = (q) => mix(maps[0].node.sample(onField(q)).level(0), maps[1].node.sample(onField(q)).level(0), buried);
      // How much of the sound there is so near a letter's middle, for the even ones and the odd.
      const middles = mix(maps[0].middles, maps[1].middles, buried);
      const strengthAt = (q) => {
        const near = (a, b) => smoothstep(CORE[0], CORE[1], min(length(q.sub(vec2(a, 0))), length(q.sub(vec2(b, 0)))));
        return vec2(near(middles.x, middles.y), near(middles.z, middles.w));
      };
      const baseOf = (k) => k.sub(1).add(phase).max(0).mul(apart);

      const drawn = Fn(() => {
        const f = fieldAt(p).toVar();
        const E = 0.004;
        const gx = fieldAt(p.add(vec2(E, 0))).sub(f).div(E).toVar();
        const gy = fieldAt(p.add(vec2(0, E))).sub(f).div(E).toVar();
        const turnA = length(vec2(gx.y, gy.y)).min(6).toVar();
        const turnB = length(vec2(gx.w, gy.w)).min(6).toVar();
        const strong = strengthAt(p).toVar();
        const nearest = min(f.x, f.z);
        const first = max(floor(nearest.sub(reach).div(apart).add(1).sub(phase)), 0).toVar();
        const colour = vec3(0).toVar();
        const left = float(1).toVar();
        const top = float(KEPT).toVar();
        const wide = page.px.mul(u.lineWidth);
        // From the highest terrace that can be here down to the first that is.
        Loop({ start: int(0), end: int(DEEP), type: 'int', condition: '<' }, ({ i }) => {
          const k = first.add(float(i)).toVar();
          const base = baseOf(k).toVar();
          const a = levelOf(f.y, k).mul(strong.x).toVar();
          const b = levelOf(f.w, k).mul(strong.y).toVar();
          // How far outside this terrace's edge, across the edge however steeply it runs.
          const offA = f.x.sub(base).sub(a.x.mul(reach)).div(sqrt(a.y.mul(reach).mul(turnA).pow2().add(1))).toVar();
          const offB = f.z.sub(base).sub(b.x.mul(reach)).div(sqrt(b.y.mul(reach).mul(turnB).pow2().add(1))).toVar();
          const isB = step(offB, offA).toVar();
          const off = min(offA, offB).toVar();
          const cover = smoothstep(fine.mul(-0.7), fine.mul(0.7), off).oneMinus().toVar();
          If(cover.greaterThan(0.004), () => {
            const level = mix(a.x, b.x, isB);
            const age = clamp(k.mul(apart).div(0.62), 0, 1);
            const inner = off.negate();
            // Tinted by height as a map is: the low ground plain, higher ground richer, and the
            // loud stretches of a terrace in the accent, the more the nearer its edge.
            const high = age.oneMinus();
            const ground = mix(c.background, low, high.mul(high).mul(0.85));
            const rise = smoothstep(0.12, 0.85, level).mul(high.mul(0.85).add(0.15));
            const face = mix(ground, loud, rise.mul(smoothstep(0, apart.mul(9), inner).oneMinus().mul(0.6).add(0.4))).toVar();
            // The rim catches the lamp where it faces it.
            const slope = mix(vec2(gx.x, gy.x).sub(vec2(gx.y, gy.y).mul(a.y).mul(reach)), vec2(gx.z, gy.z).sub(vec2(gx.w, gy.w).mul(b.y).mul(reach)), isB);
            const facing = dot(normalize(slope.add(1e-5)), lamp);
            const rim = smoothstep(wide.mul(2.2), wide.mul(5.5), inner).oneMinus().mul(clamp(facing, 0, 1)).mul(0.55);
            face.assign(mix(face, vec3(1), rim));
            const heavy = step(mod(cuts.sub(k), HEAVY), 0.5).mul(step(0.5, k));
            const line = wide.mul(mix(0.95, 2.3, max(heavy, step(k, 0.5))));
            face.assign(mix(face, bold, smoothstep(line, line.add(fine), inner).oneMinus().mul(mix(1, 0.75, age))));
            colour.addAssign(face.mul(cover).mul(left));
            If(cover.mul(left).greaterThan(0.45), () => { top.assign(k); });
            left.mulAssign(cover.oneMinus());
          });
          If(left.lessThan(0.01), () => { Break(); });
        });
        colour.addAssign(c.background.mul(left));

        // What stands over it towards the lamp.
        const light = float(1).toVar();
        for (const j of ABOVE) {
          const far = float(THROWS * j);
          const g = fieldAt(p.add(lamp.mul(far))).toVar();
          const s = strengthAt(p.add(lamp.mul(far))).toVar();
          const k = top.sub(j).toVar();
          const [a, b] = [levelOf(g.y, k.max(0)).x.mul(s.x), levelOf(g.w, k.max(0)).x.mul(s.y)];
          const isLetter = step(k, -0.5);
          const edge = baseOf(k);
          const off = min(g.x.sub(mix(edge.add(a.mul(reach)), 0, isLetter)), g.z.sub(mix(edge.add(b.mul(reach)), 0, isLetter)));
          const soft = far.mul(0.45);
          light.mulAssign(smoothstep(soft.negate(), soft, off).oneMinus().mul(0.27).oneMinus());
        }
        return colour.mul(light);
      })().toVar();

      // The new word's edge, as it goes over the old: a cliff with its own shadow before it.
      const lead = min(fresh.x, fresh.z).sub(front);
      const cliff = smoothstep(0, 0.05, lead).oneMinus().mul(step(0, lead)).mul(0.6);
      const lip = smoothstep(page.px.mul(3), page.px.mul(3).add(fine), abs(lead)).oneMinus();
      const spread = mix(drawn.mul(cliff.oneMinus()), bold, lip).toVar();
      // The letters, highest of all, with a lit edge.
      const seen = (q) => {
        const at = vec2(q.x.div(page.aspect).add(0.5), q.y.add(0.5));
        return mix(maps[0].seen.sample(at).r, maps[1].seen.sample(at).r, buried);
      };
      const face = seen(p).toVar();
      const edge = clamp(face.sub(seen(p.add(lamp.mul(page.px.mul(1.6))))), 0, 1);
      return mix(spread, mix(bold, mix(loud, vec3(1), 0.3), edge.mul(0.8)), face);
    }));

    // The surveyor's marks: a triangle on a peak and its height, on a paler edge.
    const numbers = sheetOf((ctx, w, h) => {
      const [cw, ch] = [w / 4, h / 8];
      ctx.lineJoin = 'round';
      for (let i = 0; i < NUMBERS; i++) {
        ctx.save();
        ctx.translate((i % 4) * cw, Math.floor(i / 4) * ch);
        const mark = (grow) => {
          ctx.beginPath();
          ctx.moveTo(ch * 0.5, ch * 0.2);
          ctx.lineTo(ch * 0.78, ch * 0.72);
          ctx.lineTo(ch * 0.22, ch * 0.72);
          ctx.closePath();
          if (grow) ctx.stroke();
          ctx.fill();
        };
        ctx.fillStyle = '#0f0';
        ctx.strokeStyle = '#0f0';
        ctx.lineWidth = ch * 0.22;
        mark(true);
        const text = String(LEAST + i);
        for (let k = 0; k < 12; k++) letter(ctx, text, { x: ch * 1.02 + Math.cos((k * Math.PI) / 6) * ch * 0.1, y: ch * 0.72 + Math.sin((k * Math.PI) / 6) * ch * 0.1, size: ch * 0.5, face: 'tight', track: 0.06 });
        ctx.fillStyle = '#f00';
        mark(false);
        letter(ctx, text, { x: ch * 1.02, y: ch * 0.72, size: ch * 0.5, face: 'tight', track: 0.06 });
        ctx.restore();
      }
    });
    numbers.fit(1024, 768);
    const marks = page.marks(SPOTS, {
      order: 3, material: LAID,
      colour: (q) => {
        const m = texture(numbers.texture, mix(q.a.xy, q.a.zw, q.at));
        return vec4(bold.mul(m.r).add(c.background.mul(m.g)), m.a);
      },
    });
    // The map's margin: crosses where its grid would be, and what the lines mean.
    const margin = sheetOf((ctx, w, h) => {
      ctx.fillStyle = '#f00';
      const type = (text, x, y, options) => letter(ctx, text, { x: x * h, y: y * h, size: 0.0115 * h, face: 'tight', track: 0.16, ...options });
      const right = w / h - 0.035;
      type('CONTOUR INTERVAL ONE ROW', 0.035, 0.967);
      if (right > 0.8) type('DECIBELS INFERRED', right, 0.967, { align: 'right' });
      if (right > 1.2) type('NOT FOR NAVIGATION', w / h / 2, 0.967, { align: 'centre' });
    });
    margin.canvas.getContext('2d');
    group.add(page.sheet((p) => {
      const m = texture(margin.texture, vec2(p.x.div(page.aspect).add(0.5), p.y.add(0.5))).a;
      const q = abs(fract(p.div(0.25)).sub(0.5)).mul(0.25);
      const cross = max(step(q.x, page.px.mul(0.5)).mul(step(q.y, 0.008)), step(q.y, page.px.mul(0.5)).mul(step(q.x, 0.008)));
      const strip = smoothstep(-0.4525, -0.452, p.y).oneMinus();
      const rule = smoothstep(page.px, page.px.add(fine), abs(p.y.add(0.452))).oneMinus();
      const all = max(max(m, rule), cross.mul(strip.oneMinus()).mul(0.55));
      return vec4(mix(c.background, bold, all).mul(max(strip, all)), max(strip, all));
    }, { order: 2, transparent: true, material: LAID }), marks.mesh);

    let shape = 0;
    let word = 0;
    let since = Infinity;
    let dropped = false;
    let last = null;
    let rest = 0;
    let turn = 0;
    const spots = [];
    const begin = (held, n, aspect) => {
      held.letters = layWord(WORDS[n][0], Math.min(TALL, aspect * SHARE), WORDS[n][1]);
      held.field = createField(held.letters, aspect);
      held.ready = false;
    };
    // Works a word's field out by so many more rows and, once it is all there, makes it ready.
    const work = (held, aspect, rows) => {
      if (held.ready || !held.field.work(rows)) return;
      const { field } = held;
      held.made.dispose();
      held.made = smoothed(Uint16Array.from(field.data, (v) => half(Math.min(v, 9))), field.w, field.h, RGBAFormat);
      if (!held.face.fit(Math.min(4096, 1964 * aspect), Math.min(1964, 4096 / aspect))) held.face.paint();
      held.ready = true;
    };
    const show = () => maps.forEach((map, i) => {
      const { letters, made, face } = words[i];
      map.node.value = made;
      map.seen.value = face.texture;
      const middle = (n) => letters[n]?.x ?? NOWHERE;
      map.middles.value.set(middle(0), middle(2), middle(1), middle(3));
    });

    return [{
      object: group,
      frame: ({ dt }, ridge) => {
        const aspect = c.resolution.value.x / c.resolution.value.y;
        page.frame();
        ears.update(ridge, dt);
        if (aspect !== shape) {
          shape = aspect;
          begin(words[0], word, aspect);
          work(words[0], aspect);
          const { wide, high } = words[0].field;
          extent.value.set(wide, high, 0, 0);
          begin(words[2], (word + 1) % WORDS.length, aspect);
          show();
          margin.fit(Math.min(4096, 1964 * aspect), Math.min(1964, 4096 / aspect));
          spots.length = 0;
          since = Infinity;
        }
        // Not while the last is still spreading, which would make that stutter.
        if (since > SPREADS) work(words[2], aspect, AHEAD);
        const hit = c.signals.drop.value > 0.8;
        if (hit && !dropped && words[2].ready && since > SPREADS) {
          words.unshift(words.pop());
          show();
          word = (word + 1) % WORDS.length;
          begin(words[2], (word + 1) % WORDS.length, aspect);
          spots.length = 0;
          since = 0;
        }
        dropped = hit;
        since += dt;
        const t = Math.min(since / SPREADS, 1);
        front.value = t < 1 ? FAR * t * t * (2 - t) : 9;

        // The rows cut since the last frame, then the live one.
        const cut = last === null ? KEPT : Math.min(KEPT, (ears.cuts.value - last + 1048576) % 1048576);
        last = ears.cuts.value;
        phase.value = ears.phase.value;
        for (let k = cut; k >= 1; k--) {
          head.value = (head.value + 1) % KEPT;
          write(((head.value + KEPT - 1) % KEPT) + 1, (i) => ears.was(i, k - 1 + ears.phase.value));
        }
        write(0, (i) => ears.now[i]);
        cuts.value = last % (HEAVY * 1000);
        terraces.needsUpdate = true;

        // A new mark where the newest row has a peak, on one letter after another.
        for (const spot of spots) spot.back += cut;
        while (spots.length && spots[0].back >= KEPT) spots.shift();
        rest -= dt;
        if (cut && rest <= 0) {
          let best = -1;
          for (let i = 2; i < BANDS - 2; i++) {
            const level = ears.was(i, ears.phase.value);
            const isPeak = level > PEAK && level >= ears.was(i - 1, ears.phase.value) && level >= ears.was(i + 1, ears.phase.value);
            if (isPeak && (best < 0 || (i * 7 + turn * 11) % 17 > (best * 7 + turn * 11) % 17)) best = i;
          }
          if (best >= 0) {
            turn++;
            const { letters } = words[0];
            const inSight = letters.map((_, i) => i).filter((i) => Math.abs(letters[i].x) < aspect / 2 + 0.1);
            const level = ears.was(best, ears.phase.value);
            const side = turn % 2 ? 1 : -1;
            // On two letters at once, and on their opposite sides.
            for (const way of [0, 1]) spots.push({ back: 1, band: (best + 0.5) / BANDS, level, side: way ? -side : side, n: inSight[((turn >> 1) + way) % inSight.length], number: Math.min(NUMBERS - 1, Math.round(((level - PEAK) / (1 - PEAK)) * 20 + (best % 9))) });
            while (spots.length > SPOTS) spots.shift();
            rest = EVERY;
          }
        }
        const { field, letters } = words[0];
        let n = 0;
        for (const { back, band, level, side, n: which, number } of spots) {
          const base = (back - 1 + phase.value) / u.rows.value;
          const stands = (u.peak.value / FULL_AT) * REACH;
          const off = base + level * stands - 0.008;
          const at = letters[which] && off < front.value ? placeOf(field, letters, which, band, side, off) : null;
          if (!at || at[1] < -0.43) continue;
          // Not where another letter's newer ground lies over it.
          const other = 2 - (which % 2) * 2;
          const heard = ears.was(Math.min(BANDS - 1, Math.floor(field.at(at[0], at[1], other + 1) * BANDS)), Math.max(back - 2 + phase.value, 0));
          if (field.at(at[0], at[1], other) < base - 1 / u.rows.value + heard * stands) continue;
          const [col, row] = [number % 4, Math.floor(number / 4)];
          const h = 0.031;
          marks.set(n++, { x: at[0] + (h * 8) / 6 - h / 2, y: at[1], w: (h * 8) / 3, h, a: [col / 4, 1 - (row + 1) / 8, (col + 1) / 4, 1 - row / 8] });
        }
        marks.count(n);
      },
      dispose: () => {
        for (const each of [page, ears, terraces, numbers, margin, ...words.flatMap(({ made, face }) => [made, face])]) each.dispose();
      },
    }];
  },
};
