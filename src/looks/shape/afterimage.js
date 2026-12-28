// The spectrum struck across the paper as one stroke of an enormous brush. Each hair is a
// place in the spectrum, bass at one edge and treble at the other, and what it lays down is
// how loud that was: at the head hairs and ink fly as far as they are loud now, and back along
// the sweep is what was heard before, drying to grey. Over it an engineer's sights, locked on
// to the loudest hairs. A drop, or enough bars, and the next stroke is struck over this one,
// which stays where it is and dries.
import { BufferAttribute, BufferGeometry, DataTexture, FloatType, Group, Mesh, RedFormat } from 'three/webgpu';
import { Fn, abs, attribute, clamp, float, int, ivec2, max, min, mix, smoothstep, step, texture, textureLoad, uniform, varying, vec2, vec3, vec4 } from 'three/tsl';
import { FLAT, createEars, sheetOf } from '../print/print.js';
import { createFitted } from '../print/fitted.js';
import { createSpray, hitsOf, paperOf } from '../print/brush.js';
import { AHEAD, PIECES, STROKES, layStroke } from '../print/afterimage-strokes.js';
import { strokeNotes } from '../print/afterimage-notes.js';
import { letter } from '../print/lettering.js';
import { mx_noise_float } from '../lib/noise.js';

// How many bands the hairs share, and how many hairs' worth of streaks there are.
const BANDS = 72;
const HAIRS = 170;
// How far the loudest hair flies past the head, in heights, at the peak setting the look was
// drawn for.
const FLIES = 0.34;
const PEAK = 0.6;
// How many rows the stroke holds from head to tail for each of the rows setting, and how many
// are kept, so that a stroke that is over still has its own to be drawn from while it dries.
const HOLDS = 2;
const KEEPS = 384;
// How long a new stroke takes to strike, how long the old one takes to dry away, in seconds,
// and how many beats a stroke is held for if there is no drop.
const STRIKING = 0.5;
const DRYING = 3.2;
const HELD = 32;
// How dry the old stroke is when the new one's title is written, of 1.
const DRY_ENOUGH = 0.55;
// The notes are over everything, and stand a little in front of the page.
const LETTERED = { order: 5, depth: -0.2 };
// How wide and high the title is with what is under it, in heights.
const WORDS = [0.48, 0.105];
// How much is left to be seen of a stroke that has been struck over, of 1.
const GHOST = 0.5;
// How loaded a brush is dipped for a strike: the least any hair has, and what the loudest has
// more; and how far back the sound is asked for which hairs those are, in rows.
const DIPPED = [0.4, 0.5];
const ASKED = 40;
// How unevenly the hairs of a strike leave off where the sound begins, in rows.
const FRAYED = 9;
// How long the hairs in flight from the strike take to come down, in seconds.
const SETTLES = 0.3;
// How many hairs the sights follow, and how near one another two of them may be, in bands.
const LOCKS = 5;
const APART = 6;

export default {
  name: 'afterimage',
  ridge: false,
  page: true,
  layout: FLAT,
  place: ({ along, height }) => vec3(along, height, 0),
  extras(c) {
    const group = new Group();
    const page = createFitted(c, { close: 0.78 });
    const ears = createEars(BANDS, { keeps: KEEPS });
    const paper = paperOf(c);
    group.add(page.sheet((p) => vec4(paper(p), 1)));
    const flies = c.u.peak.mul(FLIES / PEAK);
    const holds = c.u.rows.mul(HOLDS);

    // One stroke: the ribbon it lies on, how far along it the head has got (`head`, a share
    // of its length still to go), how many rows ago it was finished, and how dry it is.
    function strokeOf(order) {
      const geometry = new BufferGeometry();
      const spots = new BufferAttribute(new Float32Array((PIECES + 1 + AHEAD) * 2 * 3), 3);
      const lies = new BufferAttribute(new Float32Array((PIECES + 1 + AHEAD) * 2 * 4), 4);
      geometry.setAttribute('position', spots);
      geometry.setAttribute('lies', lies);
      const faces = [];
      // From the tail to the head, so that where a stroke crosses itself the newer part is on top.
      for (let i = PIECES + AHEAD - 1; i >= 0; i--) faces.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
      geometry.setIndex(faces);
      const [head, ended, dry, long, since, full] = [uniform(0), uniform(0), uniform(0), uniform(1), uniform(1e6), uniform(0)];
      const charge = new Float32Array(BANDS);
      const charged = new DataTexture(charge, BANDS, 1, RedFormat, FloatType);
      const chargeOf = (i) => textureLoad(charged, ivec2(int(i.clamp(0, BANDS - 1)), int(0))).x;
      const material = page.plain({});
      material.side = 2;
      const spot = attribute('position', 'vec3').xy;
      material.vertexNode = page.onPage(spot, 0);
      const at = varying(attribute('lies', 'vec4'));
      const p = varying(spot);
      material.fragmentNode = Fn(() => {
        const [v, half] = [at.x, at.w];
        // Struck over, it is dry at once, a ghost of what it was, and then fades out slowly.
        const gone = smoothstep(0, 0.07, dry);
        // How far behind the head this is, and the same as a share of the stroke.
        const u = at.y.sub(head.mul(long)).toVar();
        const t = u.div(long).toVar();
        const flown = u.negate().max(0).toVar();
        const hair = v.mul(HAIRS / 2);
        // Hairs cling together in tufts, and wander a little as the brush is dragged.
        const wander = mx_noise_float(vec2(at.y.mul(3.1), v.mul(2.2))).mul(0.016);
        const band = v.add(wander).mul(0.5).add(0.5).clamp(0, 1).toVar();
        const fine = mx_noise_float(vec2(hair.mul(0.9), at.y.mul(2.6))).toVar();
        const tuft = mx_noise_float(vec2(hair.mul(0.22).add(9), at.y.mul(1.1))).toVar();
        const own = mx_noise_float(vec2(hair.mul(0.7).add(31), 4.2)).toVar();
        const tooth = mx_noise_float(p.mul(vec2(480, 500))).mul(0.55).add(mx_noise_float(p.mul(190)).mul(0.45)).toVar();
        const back = t.max(0).mul(holds).add(own.mul(1.4).mul(smoothstep(0, 0.05, t))).max(0);
        // Further back than the sound since it was struck, it is the strike itself that lies
        // there: one loaded sweep, each hair with the ink it was dipped in. As sound comes the
        // sweep moves back along the stroke and off its end.
        const place = band.mul(BANDS).sub(0.5);
        const dipped = mix(chargeOf(place.floor()), chargeOf(place.floor().add(1)), place.sub(place.floor()));
        const lifts = back.add(own.add(tuft).mul(FRAYED));
        const swept = step(since, lifts).max(full).toVar();
        const level = max(ears.at(band, back.add(ended)).mul(step(lifts, since)), dipped.mul(swept)).toVar();
        // A sweep that long runs the brush dry: hair by hair it skips, more the further it went.
        const skips = swept.mul(tuft.mul(0.75).add(own.mul(0.6)).add(tooth.mul(0.25)).add(0.16).mul(float(1).sub(t.max(0)).mul(0.95).add(0.3)));
        // One rule from the tips of the flying hairs to the tail: there is ink where a hair is
        // loaded with more than the paper takes off it. Past the head it thins with how far it
        // has flown for how loud it is, and there is no step where the one becomes the other.
        const reach = level.mul(flies).mul(own.mul(0.5).add(0.86)).max(1e-3);
        const spent = flown.div(reach);
        const loaded = level.mul(1.75).sub(0.34).toVar();
        const load = loaded.max(0).mul(spent.mul(spent).oneMinus()).add(loaded.min(0)).sub(t.max(0).mul(0.42)).sub(skips).add(fine.mul(0.4).add(tuft.mul(0.28)).mul(spent.mul(0.6).oneMinus().max(0.2)))
          .add(tooth.mul(t.max(0).mul(0.3).add(0.14))).sub(smoothstep(0.1, 0.9, spent).mul(own.mul(0.35).add(0.12)))
          // Where it was set down the hairs came to the paper one after another.
          .sub(smoothstep(0.9, 1, t.add(own.mul(0.07))).mul(1.6));
        const edge = float(1).add(own.mul(0.08)).add(mx_noise_float(vec2(at.y.mul(26), v.sign().mul(5))).mul(0.025)).sub(abs(v));
        const inBrush = clamp(edge.mul(half).div(page.px).add(0.5), 0, 1);
        const laid = smoothstep(0, 0.09, load).mul(inBrush).mul(step(spent, 1.25)).toVar();
        // What thin ink the brush leaves whatever it heard, wet near the head and drying to a
        // stain: the whole sweep is still on the paper in silence.
        const settled = smoothstep(-0.5, 0.35, tuft.mul(0.5).add(fine.mul(0.35)).add(tooth.mul(0.2)).add(0.12).sub(t.mul(0.5)));
        const tide = smoothstep(0, 0.05, edge).oneMinus().mul(0.3);
        const thin = settled.mul(tide.add(0.24)).mul(c.light.mul(0.5).add(0.5)).mul(t.mul(0.55).oneMinus()).mul(inBrush).mul(smoothstep(0, 0.07, u.add(own.mul(0.06)).add(tuft.mul(0.03)).add(0.03)));
        const age = smoothstep(0.05, 0.85, t).max(gone.mul(0.9)).toVar();
        const ink = mix(c.ink, c.stops[1], age.mul(0.88)).mul(fine.mul(0.12).add(1));
        const strength = max(laid.mul(age.mul(0.25).oneMinus()), thin).toVar();
        const left = mix(1, GHOST, gone).mul(smoothstep(0.35, 1, dry.add(tooth.mul(0.12)).add(fine.mul(0.1))).oneMinus());
        return vec4(mix(c.stops[1], ink, laid.div(strength.max(1e-3)).min(1)), min(strength, 1).mul(left));
      })();
      const mesh = new Mesh(geometry, material);
      mesh.frustumCulled = false;
      mesh.renderOrder = order;
      return {
        mesh, head, ended, dry, since, full,
        // The ink it is dipped in, for each band.
        dip(levels) {
          charge.set(levels);
          charged.needsUpdate = true;
        },
        charge,
        lay(laid) {
          spots.array.set(laid.spots);
          lies.array.set(laid.lies);
          spots.needsUpdate = true;
          lies.needsUpdate = true;
          long.value = laid.long;
        },
        dispose() { geometry.dispose(); material.dispose(); charged.dispose(); },
      };
    }
    const [over, live] = [strokeOf(1), strokeOf(2)];
    over.mesh.visible = false;

    // The instruments' figures: one line of lettering for each band.
    const figures = sheetOf((ctx, w, h) => {
      ctx.fillStyle = '#fff';
      const high = h / BANDS;
      for (let i = 0; i < BANDS; i++) {
        const hz = 50 * 320 ** (i / (BANDS - 1));
        letter(ctx, `${hz < 1000 ? Math.round(hz) : `${(hz / 1000).toFixed(1)}K`} HZ`, { x: 2, y: (i + 0.82) * high, size: high * 0.62, face: 'tight' });
      }
    });
    figures.fit(256, BANDS * 28);
    const read = texture(figures.texture);
    // For each lock a sight, a line on to the scale, and its figure. a: which of the three,
    // the band, how plainly it is seen.
    const sights = page.marks(LOCKS * 3, {
      order: 6, depth: -0.2,
      colour: (q) => {
        const { px } = page;
        const d = abs(q.from);
        const thin = (x) => clamp(px.mul(0.75).sub(abs(x)).div(px).add(0.5), 0, 1);
        const s = q.size.x.mul(0.5).sub(px.mul(2));
        const corners = thin(max(d.x, d.y).sub(s)).mul(step(s.mul(0.45), min(d.x, d.y)));
        const middle = max(thin(d.x).mul(step(d.y, s.mul(0.32))), thin(d.y).mul(step(d.x, s.mul(0.32))));
        const row = float(BANDS).sub(q.a.y).sub(1).add(q.at.y).div(BANDS);
        const figure = read.sample(vec2(q.at.x, row)).a;
        return vec4(c.stops[2], q.a.x.lessThan(0.5).select(max(corners, middle), q.a.x.lessThan(1.5).select(thin(d.y), figure)).mul(q.a.z));
      },
    });
    sights.count(LOCKS * 3);
    const locks = Array.from({ length: LOCKS }, () => ({ band: -1, across: 0, out: 0, held: 0, seen: 0 }));
    const spray = createSpray(c, page, { most: 420, order: 3, clear: 1 });
    group.add(over.mesh, live.mesh, spray.mesh, sights.mesh);

    let which = 0;
    let laid = null;
    let notes = [];
    let ruled = '';
    // How plainly the title is seen: it waits until the ink under it has dried.
    const written = uniform(1);
    let struck = 1;
    let beatsThen = 0;
    let dropped = 0;
    let clock = 0;
    let cutsThen = null;
    // How many rows have been cut since the last strike was over.
    let rowsSince = 1e6;
    // The notes are ruled for the settings as they are: how far hairs fly, how long it lasts.
    function write() {
      const measures = { flies: (c.u.peak.value * FLIES) / PEAK, lasts: (c.u.rows.value * HOLDS) / Math.max(c.u.speed.value, 1), count: which };
      const key = JSON.stringify(measures);
      if (key === ruled) return;
      ruled = key;
      for (const { mesh, dispose } of notes) {
        group.remove(mesh);
        dispose();
      }
      const { rules, title } = strokeNotes(STROKES[which], laid, measures);
      notes = [rules.build(c, page, LETTERED), title.build(c, page, { ...LETTERED, shown: written })];
      for (const { mesh } of notes) group.add(mesh);
    }
    // The brush is dipped for a strike in what has just been heard: its loudest hairs are the
    // bands that were, and none is empty, so that the stroke is one gesture.
    function dipped() {
      const heard = Array.from({ length: BANDS }, (_, i) => { let most = ears.now[i]; for (let back = 1; back < ASKED; back += 3) most = Math.max(most, ears.was(i, back)); return most; });
      const loudest = Math.max(...heard, 0.2);
      return heard.map((level, i) => DIPPED[0] + (DIPPED[1] * (level + (heard[i - 1] ?? level) + (heard[i + 1] ?? level))) / 3 / loudest);
    }
    function strike(k) {
      if (laid) {
        over.lay(laid);
        over.ended.value = 0;
        over.dry.value = 0;
        over.head.value = live.head.value;
        over.since.value = live.since.value;
        over.full.value = live.full.value;
        over.dip(live.charge);
        over.mesh.visible = true;
        live.dip(dipped());
        struck = 0;
        rowsSince = 0;
      }
      which = k;
      laid = layStroke(STROKES[k], FLIES * 1.9);
      live.lay(laid);
      live.head.value = struck < 1 ? 1 : 0;
      page.focus.value.set(...laid.focus);
      const [x, y] = STROKES[k].title;
      spray.keep(0, [x > 0 ? x - WORDS[0] : x, y - 0.066, ...WORDS], [Math.sign(x), -1]);
      write();
    }
    strike(0);

    // Which hairs the sights are on: the peaks of the live edge, the loudest first.
    function follow(dt) {
      const { now } = ears;
      const peaks = [];
      const order = Array.from(now, (level, i) => i).filter((i) => now[i] > 0.28 && now[i] >= (now[i - 1] ?? 0) && now[i] >= (now[i + 1] ?? 0)).sort((a, b) => now[b] - now[a]);
      for (const i of order) if (peaks.length < LOCKS && peaks.every((j) => Math.abs(i - j) >= APART)) peaks.push(i);
      const across = (band) => (((band + 0.5) / BANDS) * 2 - 1) * laid.wide;
      for (const lock of locks) {
        lock.held -= dt;
        const k = lock.band < 0 ? -1 : peaks.findIndex((i) => Math.abs(i - lock.band) < APART * 0.7);
        if (k >= 0) { [lock.band] = peaks.splice(k, 1); lock.held = 0.3; }
      }
      for (const lock of locks) {
        if (lock.held > 0 || !peaks.length) continue;
        lock.band = peaks.shift();
        lock.held = 0.3;
        lock.across = across(lock.band);
      }
      const far = (c.u.peak.value * FLIES) / PEAK;
      locks.forEach((lock, i) => {
        const band = Math.max(lock.band, 0);
        lock.across += (across(band) - lock.across) * (1 - Math.exp(-dt / 0.035));
        lock.out = now[band] * far;
        lock.seen = struck < 1 ? 0 : lock.held > 0 ? 1 : lock.seen * Math.exp(-dt / 0.15);
        const [x, y] = laid.onHead([lock.out, lock.across]);
        const size = 0.03;
        const { turn } = laid;
        sights.set(i * 3, { x, y, w: size, h: size, turn, a: [0, band, lock.seen, 0] });
        const run = Math.max(far + 0.03 - lock.out - size / 2, 0);
        const [bx, by] = laid.onHead([far + 0.03 - run / 2, lock.across]);
        sights.set(i * 3 + 1, { x: bx, y: by, w: run, h: 0.004, turn, a: [1, band, lock.seen, 0] });
        // The figure stands level, above and to the right of its sight.
        lock.at = [x, y];
        // Of two sights side by side only one has its figure written.
        const crowded = locks.slice(0, i).some((other) => other.seen > 0.5 && Math.abs(other.at[0] - x) < 0.09 && Math.abs(other.at[1] - y) < 0.017);
        sights.set(i * 3 + 2, { x: x + 0.083, y: y + 0.021, w: 0.128, h: 0.014, turn: 0, a: [2, band, crowded ? 0 : lock.seen, 0] });
      });
    }

    // Each stretch of the brush throws ink of its own.
    const throwers = [[0, 0.16, 0.0115, 20], [0.2, 0.5, 0.008, 13], [0.5, 0.78, 0.006, 11], [0.8, 1, 0.0042, 12]].map(([from, to, size, count]) => ({ from, to, size, count, hit: hitsOf(ears, from, to, { rest: 0.11 }) }));

    return [{
      object: group,
      frame: ({ dt }, ridge) => {
        page.frame();
        ears.update(ridge, dt);
        spray.update(dt);
        clock += dt;
        const drop = c.signals.drop.value;
        const beats = c.signals.beats.value;
        if (beats < beatsThen) beatsThen = beats;
        if (struck >= 1 && clock > 1.5 && ((drop > 0.9 && dropped < 0.5) || beats - beatsThen >= HELD)) {
          beatsThen = beats;
          strike((which + 1) % STROKES.length);
        }
        dropped = drop;
        write();

        // The new stroke is struck from where it begins to its head, and the old one stays
        // where it was: the rows it is made of go further back as new ones are cut.
        struck = Math.min(1, struck + dt / STRIKING);
        live.head.value = (1 - struck) ** 2;
        const cuts = ears.cuts.value;
        if (struck >= 1 && cutsThen !== null) rowsSince += Math.max(0, cuts - cutsThen);
        live.since.value = struck < 1 ? 0 : rowsSince + ears.phase.value;
        live.full.value = struck < 1 ? 1 : rowsSince > 1e5 ? 0 : live.full.value * Math.exp(-dt / SETTLES);
        if (over.mesh.visible) {
          over.ended.value += cutsThen === null ? 0 : Math.max(0, cuts - cutsThen);
          over.dry.value = Math.min(1, over.dry.value + dt / DRYING);
          if (over.dry.value >= 1) over.mesh.visible = false;
        }
        cutsThen = cuts;
        written.value = over.mesh.visible ? Math.min(1, Math.max(0, over.dry.value - DRY_ENOUGH) / 0.1) : 1;

        for (const { from, to, size, count, hit } of throwers) {
          const loud = hit(dt);
          if (!loud || struck < 1) continue;
          const mid = ((from + to) / 2) * 2 - 1;
          for (const off of [-0.6, 0, 0.6]) {
            const w = (mid + off * (to - from)) * laid.wide;
            spray.fling(laid.onHead([0.04 * loud, w]), { way: laid.turn + mid * 0.22, open: 0.3, speed: 1.5 * loud, count: Math.round((count * loud) / 3), size, spread: 0.03 });
          }
        }
        follow(dt);
      },
      dispose: () => { for (const each of [page, ears, over, live, figures, ...notes]) each.dispose(); },
    }];
  },
};
