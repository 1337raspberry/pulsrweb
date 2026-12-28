// A council of three that sits on the music. Bass, middle and treble each hold a bench and watch
// their own third of the spectrum: its bands stand on the bench at full height as they are
// heard, and run out of its far side along their own lanes to the edge of the page. Every few
// beats a motion is put, the benches waver, and each votes by whether its part has been louder
// or quieter than usual. A drop is carried by all three at once and locks the room.
//
// On a dark ground it is a wall of tubes; on a light one the ballot paper for the same sitting.
import { Group, Vector2, Vector3, Vector4 } from 'three/webgpu';
import { Fn, If, abs, float, floor, fract, int, max, min, mix, step, uniform, uniformArray, vec2, vec3, vec4 } from 'three/tsl';
import { FLAT, createEars, createPage } from '../print/print.js';
import { cover, createFigures, createStill, cutBox, fitOf, rim, tonesOf } from '../print/duty-room.js';
import {
  ABSTAIN, AYE, BAND, BIG, EACH, LANES, LOCKED, NAY, RECORD, SETTLE, VERDICTS, createSitting, decibelsInto, hertzOf, hertzText, layoutFor,
} from '../print/quorum-sitting.js';

const KEEPS = 256; // rows of the past held
const PACKED = 0.92; // how many rows go to a height of lane, for each row the setting asks for
const LIT = 1.15; // how much over its own colour a tube is lit
const SPILL = 0.013; // how far the light of an outline spills, in heights, and how strong it is at rest and with its bench loud
const SPILLS = [0.1, 0.3];
const FRAME = 0.0075; // the thickness of a bench's outline at a line width of 1, in heights
const CELLS = 30; // a band's bar is cut into this many
const HOT = 0.8; // the share of full height from which a bar is hot
const CAP_HELD = 0.12; // seconds a peak's cap stays where it is
const CAP_FALLS = 2; // and how much of the full height it then falls by in a second
const BAND_REACH = 0.24; // how far from the page's middle a bench's answer is hidden by the word across it, in heights
const REDRAWN = 0.1; // seconds between two readings of the small figures

const BENCHES = [
  { name: 'BASS', code: 'BENCH 1', range: '50-340 HZ' },
  { name: 'MIDDLE', code: 'BENCH 2', range: '340-2300 HZ' },
  { name: 'TREBLE', code: 'BENCH 3', range: '2.3-16 KHZ' },
];
const TONE = { [ABSTAIN]: 0, [AYE]: 1, [NAY]: 2 };
const pad = (n, long) => String(Math.max(0, Math.round(n))).padStart(long, '0');
const signed = (n) => `${n < 0 ? '-' : '+'}${pad(Math.abs(n), 2)}`;

export default {
  name: 'quorum',
  ridge: false,
  page: true,
  layout: FLAT,
  place: ({ along, height }) => vec3(along, height, 0),
  extras(c) {
    const paper = c.light.value > 0.5;
    const group = new Group();
    const page = createPage(c);
    const ears = createEars(EACH * 3, { keeps: KEEPS });
    const thirds = createEars(3, { keeps: 64 });
    const caps = uniformArray(Array.from({ length: EACH * 3 }, () => 0), 'float');
    const alarm = uniform(0);
    const k = uniform(1);
    // On paper the printing is black, with red for what matters; a tube has its own colours.
    const tones = tonesOf(c, { alarm, lit: LIT, inks: paper ? [c.ink, c.stops[1], c.ink, c.ink] : undefined });

    const benches = BENCHES.map(() => ({
      at: uniform(new Vector4()), side: uniform(0), cuts: uniform(new Vector4()), field: uniform(new Vector2()), slab: uniform(0), bend: uniform(new Vector3()),
      answer: uniform(0), sure: uniform(0), flood: uniform(0), shown: uniform(0), word: uniform(new Vector4()),
    }));
    const hub = { at: uniform(new Vector4()), cut: uniform(0) };
    const links = BENCHES.map(() => ({ from: uniform(new Vector2()), to: uniform(new Vector2()), bench: uniform(0) }));
    let layout = null;

    function lay(aspect) {
      k.value = fitOf(aspect, layoutFor(aspect).wide);
      if (layout === layoutFor(aspect)) return;
      layout = layoutFor(aspect);
      layout.benches.forEach((from, i) => {
        const to = benches[i];
        to.at.value.set(from.x, from.y, from.hw, from.hh);
        to.side.value = from.side;
        to.cuts.value.fromArray(from.cuts);
        to.field.value.fromArray(from.field);
        to.slab.value = from.slab[1];
        to.bend.value.fromArray(from.bend);
      });
      hub.at.value.set(layout.hub.x, layout.hub.y, layout.hub.hw, layout.hub.hh);
      hub.cut.value = layout.hub.hh * 0.64;
      layout.links.forEach((link, i) => {
        links[i].from.value.fromArray(link.from);
        links[i].to.value.fromArray(link.to);
        links[i].bench.value = link.bench;
      });
    }

    const still = createStill(c, page, (pen, half, aspect) => (paper ? printBallot : printRoom)(pen, half, layoutFor(aspect)), (aspect) => layoutFor(aspect).wide);

    const answerTone = (n) => n.lessThan(0.5).select(tones.main, n.lessThan(1.5).select(tones.hot, tones.calm));
    const reach = c.u.peak.div(0.6);
    const perHeight = c.u.rows.mul(PACKED);

    group.add(page.sheet((at) => Fn(() => {
      const p = at.div(k).toVar();
      const px = page.px.div(k).toVar();
      const colour = tones.ground.toVar();
      const over = (tone, amount) => colour.assign(mix(colour, tone, amount));
      const words = still.at(at).toVar();
      const line = c.u.lineWidth.mul(FRAME).toVar();

      // The way from each bench to the hub: five wires, more of them thick the louder it was.
      for (const link of links) {
        const way = link.to.sub(link.from);
        const long = way.length();
        const ahead = way.div(long);
        const q = p.sub(link.from);
        const along = q.dot(ahead).toVar();
        const wire = abs(q.x.mul(ahead.y).sub(q.y.mul(ahead.x))).div(0.0125).toVar();
        If(wire.lessThan(3).and(along.greaterThan(-0.03)).and(along.lessThan(long.add(0.03))), () => {
          const heard = thirds.stepAt(int(link.bench), along.mul(perHeight).max(0));
          const thick = step(floor(wire.add(0.5)).mul(0.3).add(0.1), heard);
          const body = cover(abs(fract(wire.add(0.5)).sub(0.5)).mul(0.0125).sub(mix(px.mul(0.5), float(0.0045), thick)), px).mul(step(wire, 2.5));
          over(tones.main, body);
        });
      }

      benches.forEach((bench, i) => {
        const [hw, hh] = [bench.at.z, bench.at.w];
        const q = p.sub(bench.at.xy).toVar();
        const both = bench.side.abs().lessThan(0.5);
        const u = both.select(abs(q.x), q.x.mul(bench.side)).toVar();
        const high = bench.field.y.sub(bench.field.x).toVar();
        const answer = answerTone(bench.answer);

        // Its lanes, running out to the edge with two bends on the way. `run` is how far
        // along a lane a point is and `v` how far across the whole band of them.
        If(u.greaterThan(hw), () => {
          const dir = bench.bend.z;
          const middle = bench.field.x.add(bench.field.y).mul(0.5);
          const [cs, sn] = [Math.SQRT1_2, Math.SQRT1_2];
          const [halfC, halfS] = [Math.cos(Math.PI / 8), Math.sin(Math.PI / 8)];
          const run = u.sub(hw).toVar();
          const v = q.y.sub(middle).mul(dir).toVar();
          const s1 = run.sub(bench.bend.x).toVar();
          If(s1.mul(halfC).add(v.mul(halfS)).greaterThan(0), () => {
            const r1 = vec2(s1.mul(cs).add(v.mul(sn)), v.mul(cs).sub(s1.mul(sn))).toVar();
            const s2 = r1.x.sub(bench.bend.y).toVar();
            // A lane on the inside of a bend is shorter; the slant takes up the difference.
            run.assign(bench.bend.x.add(r1.x).sub(r1.y.mul(0.828)));
            v.assign(r1.y);
            If(s2.mul(halfC).sub(r1.y.mul(halfS)).greaterThan(0), () => {
              run.assign(bench.bend.x.add(bench.bend.y).add(s2.mul(cs)).sub(r1.y.mul(sn)));
              v.assign(s2.mul(sn).add(r1.y.mul(cs)));
            });
          });
          const pitch = high.div(LANES);
          const lane = v.mul(dir).add(high.mul(0.5)).div(pitch).toVar();
          If(lane.greaterThan(0).and(lane.lessThan(LANES)), () => {
            const back = run.mul(perHeight).max(0).toVar();
            const first = int(floor(lane)).mul(2).add(i * EACH).toVar();
            const level = max(ears.stepAt(first, back), ears.stepAt(first.add(1), back)).clamp(0, 1).toVar();
            const off = abs(fract(lane).sub(0.5)).mul(pitch).toVar();
            const trough = cover(off.sub(pitch.mul(0.42)), px);
            over(tones.main, trough.mul(paper ? 0.09 : 0.026));
            const thick = max(level.pow(1.15).mul(0.42).mul(pitch), px.mul(0.6));
            over(mix(tones.main, tones.hot, step(HOT, level)), cover(off.sub(thick), px));
          });
        });

        const body = cutBox(vec2(u, q.y), hw, hh, bench.cuts).toVar();
        const edge = bench.shown.mul(bench.sure).greaterThan(0.5).select(answer, tones.main).toVar();
        const spillOf = (d) => d.max(0).div(SPILL).negate().exp();
        if (!paper) colour.addAssign(edge.mul(spillOf(body)).mul(mix(SPILLS[0], SPILLS[1], thirds.step(int(i)))).mul(step(0, body)).mul(alarm.oneMinus()));
        If(body.lessThan(px), () => {
          over(tones.ground, cover(body, px));

          // The bands as they are now, each a bar of cells from the near side, with the cap its
          // last peak left; cells not reached are just to be seen.
          const start = both.select(float(0.009), hw.negate().add(0.021));
          const long = hw.sub(0.021).sub(start).toVar();
          const pitch = high.div(EACH);
          const row = q.y.sub(bench.field.x).div(pitch).toVar();
          const band = int(floor(row.clamp(0, EACH - 0.001))).add(i * EACH).toVar();
          const out = u.sub(start).div(long).toVar();
          const inField = step(0, row).mul(step(row, EACH)).mul(step(0, out)).mul(step(out, 1));
          const inRow = cover(abs(fract(row).sub(0.5)).sub(0.41).mul(pitch), px);
          const cell = out.mul(CELLS).toVar();
          const grid = inField.mul(inRow).mul(cover(abs(fract(cell).sub(0.5)).sub(0.43).mul(long).div(CELLS), px)).toVar();
          const live = ears.step(band).mul(reach).clamp(0, 1).pow(0.85).toVar();
          const bar = grid.mul(step(floor(cell).add(0.5).div(CELLS), live)).toVar();
          const cap = inField.mul(inRow).mul(cover(abs(out.sub(caps.element(band))).mul(long).sub(0.0024), px)).mul(step(0.03, caps.element(band)));
          const tone = mix(tones.main, tones.hot, step(HOT, out)).toVar();
          over(tone, grid.mul(paper ? 0.07 : 0.024));
          over(tone, bar);
          over(paper ? tones.hot : tone, cap);

          // Its answer: a slab along the foot, hatched while it wavers and solid once it has
          // voted, which fills the whole bench for a moment as the vote lands.
          const inner = cover(body.add(0.0125), px).toVar();
          const top = mix(bench.slab, hh, bench.flood);
          const slab = inner.mul(cover(q.y.sub(top), px)).mul(bench.shown).toVar();
          const hatch = cover(abs(fract(p.x.add(p.y).mul(58)).sub(0.5)).sub(0.24).div(58), px.mul(0.7));
          const flooded = slab.mul(step(0.01, bench.flood)).toVar();
          // An abstention is only ever hatched, with room left for its word.
          const abstained = bench.answer.lessThan(0.5);
          const clear = cover(max(abs(q.x.sub(bench.word.x)).sub(bench.word.z), abs(q.y.sub(bench.word.y)).sub(bench.word.w)), px).oneMinus();
          const unsure = hatch.mul(clear).mul(abstained.select(float(0.7), float(0.35)));
          const solid = paper ? flooded : bench.sure;
          over(tones.ground, paper ? flooded : slab);
          over(answer, slab.mul(paper ? flooded : 1).mul(mix(unsure, abstained.select(unsure, float(1)), solid)));
          // Under a flood the bands are still there, a shade darker than the colour.
          over(tones.ground, flooded.mul(max(bar, cap)).mul(abstained.select(float(0), float(0.3))));

          words.mulAssign(flooded.oneMinus());
          if (!paper) colour.addAssign(edge.mul(spillOf(body.add(line).add(0.005).negate())).mul(mix(SPILLS[0], SPILLS[1], thirds.step(int(i)))).mul(alarm.oneMinus()));
          over(edge, max(rim(body, line, px), rim(body.add(line).add(0.003), px.mul(1.1), px)));
        });
      });

      const middle = cutBox(p.sub(hub.at.xy), hub.at.z, hub.at.w, vec4(hub.cut, 0, 0, hub.cut)).toVar();
      over(tones.ground, cover(middle, px));
      over(tones.main, max(rim(middle, line, px), rim(middle.add(line).add(0.003), px.mul(1.1), px)));

      over(tones.main, words.x);
      over(tones.calm, words.z);
      over(tones.hot, words.y);
      return colour;
    })()));

    // Past votes, and on a ballot paper the crosses in the boxes.
    const votes = page.marks(RECORD * 3 + 3, {
      order: 3,
      colour: (q) => {
        const px = page.px;
        const d = max(abs(q.from.x).sub(q.size.x.mul(0.5)), abs(q.from.y).sub(q.size.y.mul(0.5)));
        const stroke = min(abs(q.from.x.sub(q.from.y)), abs(q.from.x.add(q.from.y))).mul(Math.SQRT1_2);
        const crossed = cover(stroke.sub(q.size.x.mul(0.085)), px);
        const kind = q.a.x; // 0 to 2 an answer, 3 not yet voted, 4 a cross
        const plain = kind.greaterThan(3.5).select(crossed, kind.sub(3).abs().lessThan(0.5).select(rim(d, px, px).mul(0.35), kind.lessThan(0.5).select(rim(d, px.mul(1.2), px), cover(d, px))));
        return vec4(kind.greaterThan(3.5).select(tones.hot, answerTone(kind.greaterThan(2.5).select(float(0), kind))), plain.mul(q.a.y));
      },
    });
    group.add(votes.mesh);

    // The word that stands across the whole picture, on its own band with hazard edges.
    const band = page.marks(1, {
      order: 6, depth: -0.12,
      colour: (q) => {
        const px = page.px;
        const y = abs(q.from.y).sub(q.size.y.mul(0.5)).toVar();
        const edge = step(-0.03, y).mul(step(y, -0.008));
        const slant = cover(abs(fract(q.from.x.add(q.from.y).mul(14)).sub(0.5)).sub(0.25).div(14), px);
        const tone = answerTone(q.a.x);
        return vec4(mix(tone, tones.ground, edge.mul(slant)), cover(y, px));
      },
    });
    group.add(band.mesh);

    const small = createFigures(c, page, 1100, {
      order: 5, tones, faces: { tight: { face: 'tight', cap: 130 }, tiny: { face: 'tiny', cap: 44 } },
    });
    const large = createFigures(c, page, 60, {
      order: 7, depth: -0.12, tones, faces: { slab: { face: 'tight', weight: 0.29, cap: 370, glyphs: 'ABCDEFIJKLMNORSTUVY' } },
    });
    group.add(small.mesh, large.mesh);

    const sitting = createSitting();
    const decibels = new Float32Array(EACH * 3).fill(-55);
    const held = new Float32Array(EACH * 3);
    let clock = 0;
    let redrawn = REDRAWN;
    let tables = { hertz: [], level: [] };
    const hertz = Array.from({ length: EACH * 3 }, (_, i) => hertzText(hertzOf(i)));

    function setFigures(state, half, beats) {
      const waiting = state.phase === 'waiting';
      const edge = half - 0.02;
      small.begin(k.value);
      large.begin(k.value);
      const tight = (what, x, y, size, tone, align, most) => small.text(what, { x, y, size, tone, align, most, face: 'tight' });
      const tiny = (what, x, y, size, tone, align) => small.text(what, { x, y, size, tone, align, face: 'tiny' });

      // Each bench's answer: as large as the bench when it lands, then in its slab.
      layout.benches.forEach((b, i) => {
        const age = state.landed[i];
        const word = waiting ? 'ADJOURNED' : VERDICTS[state.answers[i]];
        const landed = state.phase === 'voted' && age >= 0;
        const small01 = landed ? Math.min(1, Math.max(0, (age - BIG) / SETTLE)) : 1;
        const ease = small01 * small01 * (3 - 2 * small01);
        const wide = large.widthOf(word, 'slab');
        const cut = b.side ? b.cuts[2] : 0;
        const tall = Math.min(b.slab[1] - b.slab[0] - 0.012, (b.hw * 2 - cut - 0.05) / wide);
        const full = Math.min(b.hh * 1.25, ((b.hw - 0.035) * 2) / wide);
        const size = full + (tall - full) * ease;
        const [x, y] = [b.x + (b.side * cut * ease) / 2, b.y - (1 - ease) * size * 0.5 + ease * ((b.slab[0] + b.slab[1] - tall) / 2)];
        const solid = landed && state.answers[i] !== ABSTAIN;
        benches[i].word.value.set(x - b.x, y + size / 2 - b.y, (wide * size) / 2 + 0.012, size / 2 + 0.012);
        if (paper && ease >= 1) return;
        if (state.across?.age >= 0 && (ease < 1 || Math.abs(y + size / 2) < BAND_REACH)) return;
        large.text(word, { x, y, size, face: 'slab', align: 'center', tone: solid ? 4 : TONE[state.answers[i]], turn: paper ? 0.07 : 0 });
      });

      const result = state.result;
      const tone = result ? TONE[result.leans] : 0;
      const [m, r] = [layout.motion, layout.result];
      const [left, right] = [m.x * edge, r.x * edge];
      tiny('THE MOTION IS', left, m.y + m.size * 1.24, 0.0105, 3);
      tight(state.title, left, m.y, m.size, 0, 'left', m.most);
      tiny('THE COUNCIL FINDS', right, r.y + r.size * 1.24, 0.0105, 3, 'right');
      tight(waiting ? 'NO QUORUM' : result ? result.word : 'STILL OPEN', right, r.y, r.size, tone, 'right', r.most);

      const h = layout.hub;
      if (h.hh > 0.05) tiny('MOTION', h.x, h.y + h.hh * 0.6, 0.0095, 3, 'center');
      tight(pad(state.number % 10000, 4), h.x, h.y - h.hh * 0.28, h.hh * 0.66, tone, 'center');
      const cast = state.record[0];
      const count = (v) => (result && cast ? cast.filter((n) => n === v).length : '-');
      tiny(`${count(AYE)} FOR ${count(NAY)} AGAINST`, h.x, h.y - h.hh * 0.62, 0.0078, 3, 'center');

      if (layout.benches[1].x < 0) {
        // Every band of every bench: where it lies and how far under the loudest it is.
        for (let i = 0; i < 3; i++) {
          const y = m.y - 0.02 - i * 0.0235;
          tiny(BENCHES[i].name, left, y, 0.0068, 0);
          for (let j = 0; j < EACH; j++) {
            const x = left + 0.05 + j * 0.0212;
            const n = i * EACH + j;
            tiny(hertz[n], x + 0.0165, y, 0.0068, 2, 'right');
            tiny(tables.level[n] ?? '-55', x + 0.0165, y - 0.0105, 0.0068, decibels[n] > -8 ? 1 : 0, 'right');
          }
          const total = (v) => state.record.filter((vote) => vote[i] === v).length;
          tiny(`${BENCHES[i].name}   LEAN ${signed(state.lean[i] * 100)}%   FOR ${pad(total(AYE), 2)}   AGAINST ${pad(total(NAY), 2)}   ABSTAINED ${pad(total(ABSTAIN), 2)}`, right, y, 0.0068, TONE[state.answers[i]], 'right');
          tiny(`LOUDEST BAND ${tables.top?.[i] ?? '-'} HZ`, right, y - 0.0105, 0.0068, 2, 'right');
        }
        const y = 0.1;
        tiny('SITTING FOR', left, y + 0.028, 0.0085, 3);
        tight(`${pad(Math.floor(clock / 60) % 100, 2)}:${pad(Math.floor(clock) % 60, 2)}`, left, y - 0.008, 0.028, 0);
        tiny('BEATS HEARD', left + 0.092, y + 0.028, 0.0085, 3);
        tight(pad(beats % 10000, 4), left + 0.092, y - 0.008, 0.028, 0);
        tiny('BEATS A MINUTE', right, y + 0.028, 0.0085, 3, 'right');
        tight(state.tempo ? pad(state.tempo, 3) : '---', right, y - 0.008, 0.028, 0, 'right');
      }

      if (state.across && state.across.age >= 0) {
        const { age, leans } = state.across;
        const word = state.locked > 0 && age > LOCKED / 2 ? 'ROOM LOCKED' : state.across.word;
        const size = Math.min(0.3, (half * 2 - 0.08) / large.widthOf(word, 'slab'));
        const open = Math.min(1, age / 0.07, ((state.locked > 0 ? LOCKED : BAND) - age) / 0.07);
        band.set(0, { x: 0, y: 0, w: half * 2.4 * k.value, h: (size + 0.12) * Math.max(open, 0) * k.value, a: [TONE[leans] === 0 ? 0 : leans, 0, 0, 0] });
        band.count(1);
        if (open >= 1) large.text(word, { x: 0, y: -size / 2, size, face: 'slab', align: 'center', tone: 4 });
      } else band.count(0);
      small.end();
      large.end();
    }

    function setVotes(state) {
      const { x, y, down, pitch, cell, gap } = layout.record;
      let n = 0;
      for (let i = 0; i < RECORD; i++) {
        const vote = state.record[i];
        [1, 0, 2].forEach((bench, j) => {
          const [dx, dy] = down ? [(j - 1) * gap, i * pitch] : [-i * pitch, (1 - j) * gap];
          votes.set(n++, { x: (x + dx) * k.value, y: (y + dy) * k.value, w: cell[0] * k.value, h: cell[1] * k.value, a: [vote ? vote[bench] : 3, 1, 0, 0] });
        });
      }
      if (paper && state.phase !== 'waiting') {
        layout.benches.forEach((b, i) => {
          if (state.phase === 'voted' && state.landed[i] < BIG + SETTLE) return;
          const box = ballotBox(b, [AYE, NAY, ABSTAIN].indexOf(state.answers[i]));
          votes.set(n++, { x: box.x * k.value, y: box.y * k.value, w: box.size * 1.5 * k.value, h: box.size * 1.5 * k.value, a: [4, state.phase === 'voted' ? 1 : 0.35, 0, 0] });
        });
      }
      votes.count(n);
    }

    return [{
      object: group,
      frame: ({ dt }, ridge) => {
        const s = c.signals;
        const aspect = c.resolution.value.x / Math.max(c.resolution.value.y, 1);
        lay(aspect);
        page.frame();
        still.frame();
        ears.update(ridge, dt);
        thirds.update(ridge, dt);
        const quiet = s.silence.value > 0.5;
        const state = sitting.update({ dt, beats: s.beats.value, quiet, heard: [s.bass.value, s.mid.value, s.treble.value], drop: s.drop.value > 0.6 });
        if (!quiet) clock += dt;
        alarm.value = state.locked > 0 ? 1 : 0;

        for (let i = 0; i < EACH * 3; i++) {
          const level = Math.min(1, ears.now[i] * reachOf(c)) ** 0.85;
          if (level >= caps.array[i]) { caps.array[i] = level; held[i] = CAP_HELD; } else if ((held[i] -= dt) < 0) caps.array[i] = Math.max(level, caps.array[i] - CAP_FALLS * dt);
        }
        benches.forEach((bench, i) => {
          const voted = state.phase === 'voted' && state.landed[i] >= 0;
          bench.answer.value = state.answers[i];
          bench.shown.value = state.phase === 'waiting' ? 0 : 1;
          bench.sure.value = voted ? 1 : 0;
          const settled = Math.min(1, Math.max(0, (state.landed[i] - BIG) / SETTLE));
          bench.flood.value = voted ? 1 - settled * settled * (3 - 2 * settled) : 0;
        });

        redrawn += dt;
        if (redrawn >= REDRAWN && ridge) {
          redrawn = 0;
          if (quiet) decibels.fill(-55);
          else decibelsInto(decibels, ridge.raw);
          tables = {
            level: Array.from(decibels, (d) => String(Math.round(d))),
            top: BENCHES.map((_, i) => {
              let best = i * EACH;
              for (let j = 1; j < EACH; j++) if (decibels[i * EACH + j] > decibels[best]) best = i * EACH + j;
              return decibels[best] > -54 ? hertz[best] : '-';
            }),
          };
        }
        setFigures(state, aspect / 2 / k.value, s.beats.value);
        setVotes(state);
      },
      dispose: () => { page.dispose(); ears.dispose(); thirds.dispose(); still.dispose(); small.dispose(); large.dispose(); },
    }];
  },
};

const reachOf = (c) => c.u.peak.value / 0.6;

// Where the three boxes of a bench's ballot stand, in the order AYE, NAY, ABSTAIN: shared out
// over what its cut corners leave of the foot.
const BOX_WORDS = ['AYE', 'NAY', 'ABSTAIN'];
const BOX_TAKES = [0.3, 0.3, 0.4];
function ballotBox(b, i) {
  const high = b.slab[1] - b.slab[0];
  const size = high * 0.46;
  const from = b.x - b.hw + (b.side > 0 ? b.cuts[2] : 0) + 0.026;
  const room = b.hw * 2 - (b.side ? b.cuts[2] : 0) - 0.04;
  const before = BOX_TAKES.slice(0, i).reduce((sum, take) => sum + take, 0);
  return { x: from + before * room + size / 2, y: b.y + (b.slab[0] + b.slab[1]) / 2, size };
}

// The names, ranges and codes every version of the page has on its benches.
function nameBenches(pen, layout) {
  layout.benches.forEach((b, i) => {
    const { name, code, range } = BENCHES[i];
    const y = b.y + b.field[1];
    const room = b.hh - b.field[1] - 0.011;
    const size = room * 0.56;
    if (b.side === 0) {
      pen.ink(0).text(name, { x: b.x, y: y + room * 0.2, size, align: 'center' });
      pen.ink(2).text(code, { x: b.x - b.hw + 0.055, y: y + room * 0.24, size: 0.0095, face: 'tiny' });
      pen.text(range, { x: b.x + b.hw - 0.055, y: y + room * 0.24, size: 0.0095, face: 'tiny', align: 'right' });
      return;
    }
    const [far, near] = [b.x + b.side * (b.hw - 0.022), b.x - b.side * (b.hw - 0.022)];
    const [outer, inner] = b.side < 0 ? ['left', 'right'] : ['right', 'left'];
    pen.ink(0).text(name, { x: far, y: y + room * 0.2, size, align: outer });
    if (room > 0.04) pen.ink(2).text(code, { x: near, y: y + room * 0.5, size: 0.0095, face: 'tiny', align: inner });
    pen.ink(2).text(range, { x: near, y: y + room * 0.2, size: 0.0085, face: 'tiny', align: inner });
  });
}

function printRoom(pen, half, layout) {
  nameBenches(pen, layout);
  const edge = half - 0.02;
  const tall = layout.wide < 1;
  if (!tall) pen.ink(0).text('QUORUM', { x: 0, y: 0.4665, size: 0.022, align: 'center' });
  for (const side of [-1, 1]) {
    if (!tall) pen.ink(0).box(side < 0 ? -edge : 0.075, 0.468, edge - 0.075, 0.013);
    pen.ink(0).box(side < 0 ? -edge : 0.006, -0.489, edge - 0.006, 0.003);
  }
  if (tall) return;
  pen.ink(0).text('UNFOUND ELECTRONS WILL NOT BE ENTERED', { x: -edge, y: -0.479, size: 0.0075, face: 'tiny' });
  pen.text('MINUTES ARE NOT KEPT', { x: edge, y: -0.479, size: 0.0075, face: 'tiny', align: 'right' });
  pen.decal('hazard', -edge, -0.462, 0.012);
  pen.decal('hazard', edge - 0.18, -0.462, 0.012);
  pen.decal('barcode', edge - 0.25, -0.466, 0.022, [0, 0, 2]);
}

function printBallot(pen, half, layout) {
  nameBenches(pen, layout);
  const edge = half - 0.02;
  const tall = layout.wide < 1;
  if (!tall) pen.ink(0).text('BALLOT PAPER', { x: 0, y: 0.4665, size: 0.022, align: 'center' });
  const gap = 0.12;
  if (!tall) for (const side of [-1, 1]) {
    pen.box(side < 0 ? -edge : gap, 0.48, edge - gap, 0.0032);
    pen.box(side < 0 ? -edge : gap, 0.4685, edge - gap, 0.0012);
  }
  // Where it is torn off: a row of holes along the foot.
  for (let x = -Math.floor(half / 0.0125) * 0.0125; x < half; x += 0.0125) pen.disc(x, -0.4875, 0.0016);
  layout.benches.forEach((b) => {
    pen.ink(0).box(b.x - b.hw + 0.012, b.y + b.slab[1], b.hw * 2 - 0.024, 0.0012);
    BOX_WORDS.forEach((word, i) => {
      const { x, y, size } = ballotBox(b, i);
      const s = size / 2;
      pen.loop([[x - s, y - s], [x + s, y - s], [x + s, y + s], [x - s, y + s]], 1.6);
      pen.text(word, { x: x + s + 0.007, y: y - size * 0.25, size: size * 0.5 });
    });
  });
  if (tall) return;
  pen.ink(0).text('MARK ONE BOX ONLY. DO NOT SIGN. DO NOT HUM.', { x: -edge, y: -0.476, size: 0.0075, face: 'tiny' });
  pen.text('TEAR ALONG THE LINE WHEN THE MUSIC STOPS', { x: edge, y: -0.476, size: 0.0075, face: 'tiny', align: 'right' });
  pen.decal('barcode', -edge, -0.462, 0.026, [0, 0, 0]);
  pen.ink(1).text('FORM 3B', { x: -edge + 0.075, y: -0.46, size: 0.022 });
  pen.decal('register', edge - 0.03, -0.464, 0.03, [0, 0, 1]);
}
