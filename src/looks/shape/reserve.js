// Long slow waves over a clock. Each wave is a stretch of the spectrum: born at the right edge
// as tall as that stretch is loud, and carried off to the left. In thin music they drift apart;
// as it fills out they fall into step, until all of them lie together as one thick rope. Behind
// them, cropped by the page, the seconds of a clock that counts down only while there is music,
// faster the louder it is, and that a drop fills up again.
import { DataTexture, FloatType, Group, NearestFilter, RedFormat } from 'three/webgpu';
import { Fn, abs, float, floor, fract, int, ivec2, max, mix, sqrt, textureLoad, uniform, vec3, vec4 } from 'three/tsl';
import { FLAT, createEars, createPage } from '../print/print.js';
import { cover, createFigures, createStill, rim, tonesOf } from '../print/duty-room.js';
import { POINTS, SHEETS, TANK, WAVES, createWaves } from '../print/reserve-waves.js';

const SPEED = 0.95; // heights a second the waves travel, at a speed setting of 60
const TALL = 0.36; // the height of a wave at full level, in heights
const MIDDLE = 0.01; // where the waves' rest line lies
const THICK = 0.0062; // half a wave's thickness at a line width of 1, in heights
const SPILL = 0.02; // how far its light spills
const BAR = 0.062; // the height of the slabs at the head and foot
const SLOSH = 0.035; // how much of the longest wave the tank's surface shows, in heights
// The sheets the waves crossed before, nearest first: how far up each lies, how large and how plain.
const BEFORE = [{ up: 0.2, size: 0.5, seen: 0.36 }, { up: 0.33, size: 0.26, seen: 0.2 }];
const GAUGE = 0.0135; // the width of a bar of the live gauge at the right edge
const TONE = [1, 0, 0, 2, 0, 3, 2]; // each wave's tone, bass first
const [LIST, LIST_WIDE, LIST_TALL] = [0.418, 0.125, 0.13]; // the top of the list of levels, and its size
const NAMES = ['SUB', 'BASS', 'LOW MID', 'MID', 'HIGH MID', 'TREBLE', 'AIR'];
const LIT = [0x3f, 0x06, 0x5b, 0x4f, 0x66, 0x6d, 0x7d, 0x07, 0x7f, 0x6f]; // the bars of a figure: top, then clockwise, the middle last
const ALARM = 1.2; // seconds the picture stays turned after a drop

export default {
  name: 'reserve',
  ridge: false,
  page: true,
  layout: FLAT,
  place: ({ along, height }) => vec3(along, height, 0),
  extras(c) {
    const paper = c.light.value > 0.5;
    const group = new Group();
    const page = createPage(c);
    const ears = createEars(WAVES, { keeps: 2 });
    const waves = createWaves();
    const alarm = uniform(0);
    const tones = tonesOf(c, { alarm, lit: 1.15 });
    const made = new DataTexture(waves.state.points, POINTS, SHEETS * WAVES, RedFormat, FloatType);
    made.minFilter = NearestFilter;
    made.magFilter = NearestFilter;
    const edge = page.aspect.mul(0.5);
    const toneOf = (n) => [tones.main, tones.hot, tones.calm, tones.note][TONE[n]];

    const still = createStill(c, page, (pen, half) => {
      pen.ink(1).box(-half, 0.5 - BAR, half * 2, BAR);
      pen.ink(0).box(-half, -0.5, half * 2, BAR);
      pen.ink(0).box(-half, 0.5 - BAR - 0.009, half * 2, 0.0022).box(-half, -0.5 + BAR + 0.007, half * 2, 0.0022);
      for (let i = -4; i <= 4; i++) pen.ink(2, i ? 0.22 : 0.6).box(-half, MIDDLE + i * 0.09, half * 2, 0.0008);
      for (let x = -Math.floor(half / 0.09) * 0.09; x < half; x += 0.09) for (let i = -4; i <= 4; i++) pen.ink(2, 0.8).cross(x, MIDDLE + i * 0.09, 0.0045);
    });
    // The tank: the whole page between the slabs, as full as there is music left. Its surface
    // carries a little of the longest wave.
    const left = uniform(1);
    const [bottom, deep] = [-0.5 + BAR + 0.011, 1 - (BAR + 0.011) * 2];
    const surfaceAt = (x) => {
      const place = edge.sub(x).div(page.aspect).mul(POINTS - 1).clamp(0, POINTS - 1.01).toVar();
      const k = floor(place);
      const read = (n) => textureLoad(made, ivec2(int(n), 0)).x;
      return mix(read(k), read(k.add(1)), place.sub(k)).mul(SLOSH).add(left.mul(deep)).add(bottom);
    };
    group.add(page.sheet((p) => {
      const px = page.px;
      const words = still.at(p);
      const under = surfaceAt(p.x).sub(p.y).toVar(); // how far below the surface
      const wet = cover(under.negate(), px);
      // Lines across it, further apart the deeper it is.
      const root = sqrt(under.max(0)).toVar();
      const lines = cover(abs(fract(root.mul(17)).sub(0.5)).mul(root).div(8.5).sub(px.mul(0.5)), px);
      const tank = max(wet.mul(paper ? 0.05 : 0.01), wet.mul(lines).mul(paper ? 0.3 : 0.22));
      const brim = rim(under.negate(), px.mul(2), px);
      const colour = mix(mix(tones.ground, tones.hot, tank), tones.hot, brim);
      return mix(mix(mix(colour, tones.main, words.x), tones.calm, words.z.mul(0.6)), tones.hot, words.y);
    }));

    // The clock's bars, far larger than the page.
    const bars = page.marks(14, {
      order: 1, depth: 0.6,
      colour: (q) => {
        const px = page.px;
        const own = mix(q.from, q.from.yx, q.b.z);
        const d = max(abs(own.x).add(abs(own.y)).sub(q.b.x).mul(Math.SQRT1_2), abs(own.y).sub(q.b.y)).toVar();
        const hatch = cover(abs(fract(q.from.x.add(q.from.y).mul(46)).sub(0.5)).sub(0.32).div(46), px);
        const wet = cover(q.from.y.add(q.a.z).sub(surfaceAt(q.from.x.add(q.a.y))), px);
        const lit = cover(d, px).mul(paper ? 0.2 : 0.24).mul(hatch.mul(0.45).add(0.55)).mul(wet.mul(0.8).add(0.2));
        return vec4(tones.hot, mix(rim(d, px.mul(1.2), px).mul(0.3), max(lit, rim(d, px.mul(1.5), px).mul(0.8)), q.a.x));
      },
    });
    group.add(bars.mesh);

    group.add(page.sheet((p) => Fn(() => {
      const px = page.px;
      const place = edge.sub(p.x).div(page.aspect).mul(POINTS - 1).toVar();
      const k = floor(place.clamp(0, POINTS - 2)).toVar();
      const f = place.sub(k).clamp(0, 1).toVar();
      const run = page.aspect.div(POINTS - 1);
      const colour = vec3(0).toVar();
      const seen = float(0).toVar();
      const y = p.y.sub(MIDDLE).toVar();
      const tall = c.u.peak.div(0.6).mul(TALL);
      const thick = c.u.lineWidth.mul(THICK);
      const inside = cover(abs(p.y).sub(0.5 - BAR - 0.012), px);
      // What has left the page goes on behind it, smaller and further up, as thin lines.
      for (let sheet = BEFORE.length; sheet > 0; sheet--) for (let i = WAVES - 1; i >= 0; i--) {
        const { up, size, seen: plain } = BEFORE[sheet - 1];
        const read = (n) => textureLoad(made, ivec2(int(n), sheet * WAVES + i)).x;
        const [a, b] = [read(k).toVar(), read(k.add(1)).toVar()];
        const slope = b.sub(a).mul(tall).mul(size).div(run);
        const off = abs(y.sub(up).sub(mix(a, b, f).mul(tall).mul(size))).div(sqrt(slope.mul(slope).add(1)));
        const line = cover(off.sub(thick.mul(size * 0.4)), px).mul(plain);
        colour.assign(mix(colour, toneOf(i), line));
        seen.assign(max(seen, line));
      }
      for (let i = WAVES - 1; i >= 0; i--) {
        const read = (n) => textureLoad(made, ivec2(int(n.clamp(0, POINTS - 1)), i)).x;
        const [a, b, d0, d3] = [read(k), read(k.add(1)), read(k.sub(1)), read(k.add(2))];
        // Smooth between the points: a cubic through the two with the slope of their neighbours.
        const m0 = b.sub(d0).mul(0.5);
        const m1 = d3.sub(a).mul(0.5);
        const f2 = f.mul(f);
        const f3 = f2.mul(f);
        const h = a.mul(f3.mul(2).sub(f2.mul(3)).add(1)).add(m0.mul(f3.sub(f2.mul(2)).add(f))).add(b.mul(f2.mul(3).sub(f3.mul(2)))).add(m1.mul(f3.sub(f2))).mul(tall).toVar();
        const slope = mix(m0, m1, f).mul(tall).div(run);
        const lean = sqrt(slope.mul(slope).add(1)).toVar();
        const off = abs(y.sub(h)).div(lean).toVar();
        const tone = toneOf(i);
        const body = cover(off.sub(thick), px).toVar();
        // A dark casing keeps the lines apart where they cross.
        const casing = cover(off.sub(thick.add(0.004)), px);
        colour.assign(mix(colour, tones.ground, casing));
        seen.assign(max(seen, casing));
        if (!paper) {
          const spill = off.sub(thick).max(0).div(SPILL).negate().exp().mul(0.42).mul(casing.oneMinus());
          colour.assign(colour.add(tone.mul(spill)));
          seen.assign(max(seen, spill));
        }
        // Thin echoes of the wave lie inside it, at three quarters and at half its height.
        for (const share of [0.78, 0.56]) {
          const near = cover(abs(y.sub(h.mul(share))).div(lean).sub(px.mul(0.55)), px).mul(share * 0.8).mul(casing.oneMinus());
          colour.assign(mix(colour, tone, near));
          seen.assign(max(seen, near));
        }
        const core = paper ? tone : mix(tone, vec3(1), cover(off.sub(thick.mul(0.3)), px).mul(alarm.oneMinus()).mul(0.35));
        colour.assign(mix(colour, core, body));
        seen.assign(max(seen, body));
      }
      return vec4(colour.div(seen.max(1e-3)), seen.mul(inside));
    })(), { order: 2, transparent: true }));

    // The slabs again, over what runs behind them.
    group.add(page.sheet((p) => {
      const words = still.at(p);
      const px = page.px;
      const slabs = cover(float(0.5 - BAR - 0.011).sub(abs(p.y)), px);
      // The list of levels stands on a card of its own.
      const [x, y] = [p.x.add(edge).sub(0.012), p.y.sub(LIST - LIST_TALL / 2)];
      const card = max(abs(x.sub(LIST_WIDE / 2)).sub(LIST_WIDE / 2), abs(y).sub(LIST_TALL / 2)).toVar();
      const plate = mix(tones.ground, tones.main, rim(card, px, px));
      return vec4(mix(plate, mix(mix(tones.ground, tones.main, words.x), tones.hot, words.y), slabs), max(slabs, cover(card, px)));
    }, { order: 3, transparent: true }));

    // The live gauge: what each wave is born with this frame, either side of the rest line.
    const gauge = page.marks(WAVES, {
      order: 4,
      colour: (q) => {
        const px = page.px;
        const d = max(abs(q.from.x).sub(q.b.x), abs(q.from.y).sub(q.b.y)).toVar();
        const cut = cover(abs(fract(q.from.y.div(0.012)).sub(0.5)).sub(0.42).mul(0.012), px);
        // On a bed of the ground, so that the waves pass behind it.
        return vec4(mix(tones.ground, tones.pick(q.a.x), cover(d, px).mul(cut)), cover(d.sub(GAUGE * 0.3), px));
      },
    });
    group.add(gauge.mesh);
    const figures = createFigures(c, page, 260, {
      order: 5, tones, faces: { slab: { face: 'tight', weight: 0.24, cap: 90 }, tight: { face: 'tight', cap: 90 }, tiny: { face: 'tiny', cap: 40 } },
    });
    group.add(figures.mesh);

    let dropped = false;
    let rung = 0;
    function setClock(left) {
      const seconds = Math.floor(left) % 60;
      let n = 0;
      [Math.floor(seconds / 10), seconds % 10].forEach((value, i) => {
        const [x, y, w, h, stroke] = [(i ? 0.41 : -0.43) - 0.02, -0.06, 0.74, 1.16, 0.15];
        const long = h / 2 - stroke / 2;
        const across = w - stroke;
        const places = [[0, long, 0], [across / 2, long / 2, 1], [across / 2, -long / 2, 1], [0, -long, 0], [-across / 2, -long / 2, 1], [-across / 2, long / 2, 1], [0, 0, 0]];
        places.forEach(([dx, dy, upright], j) => {
          const length = (upright ? long : across) - 0.012;
          bars.set(n++, { x: x + dx, y: y + dy, w: upright ? stroke : length, h: upright ? length : stroke, a: [(LIT[value] >> j) & 1, x + dx, y + dy, 0], b: [length / 2, stroke / 2, upright, 0] });
        });
      });
      bars.count(n);
    }

    return [{
      object: group,
      frame: ({ dt }, ridge) => {
        const aspect = c.resolution.value.x / Math.max(c.resolution.value.y, 1);
        const half = aspect / 2;
        page.frame();
        still.frame();
        ears.update(ridge, dt);
        const s = c.signals;
        const quiet = s.silence.value > 0.5;
        const fell = s.drop.value > 0.6;
        const speed = SPEED * Math.max(0.2, c.u.speed.value / 60);
        const state = waves.update({ dt, heard: ears.now, quiet, drop: fell && !dropped, across: aspect / speed });
        if (fell && !dropped) rung = ALARM;
        dropped = fell;
        rung = Math.max(0, rung - dt);
        alarm.value = rung > 0 ? 1 : 0;
        left.value = state.left / TANK;
        made.needsUpdate = true;
        setClock(state.left);

        const reach = (c.u.peak.value / 0.6) * TALL * 2;
        for (let i = 0; i < WAVES; i++) gauge.set(i, { x: half - 0.014 - (WAVES - 1 - i) * GAUGE * 1.25, y: MIDDLE, w: GAUGE * 1.6, h: state.high[i] * reach + GAUGE * 0.6, a: [TONE[i], 0, 0, 0], b: [GAUGE / 2, (state.high[i] * reach) / 2, 0, 0] });
        gauge.count(WAVES);

        const [near, right] = [-half + 0.022, half - 0.022];
        const two = (n) => String(Math.floor(n)).padStart(2, '0');
        const clock = `${Math.floor(state.left / 60)}:${two(state.left % 60)}:${two((state.left * 100) % 100)}`;
        const top = 0.5 - BAR + 0.0135;
        const foot = -0.5 + 0.0135;
        const size = BAR - 0.027;
        figures.begin(1);
        figures.text('INTERNAL USAGE ONLY', { x: near, y: top, size, face: 'slab', tone: 4, most: aspect * 0.6 });
        figures.text(clock, { x: right, y: top, size, most: aspect * 0.29, face: 'slab', tone: 4, align: 'right' });
        const say = quiet ? 'LCL OPERATIVE' : state.step > 0.93 ? 'ALL IN STEP' : state.step > 0.7 ? 'FALLING IN' : 'AT ODDS';
        figures.text(quiet ? say : `${say} / ${Math.round(state.step * 100)}%`, { x: near, y: foot, size, most: aspect * 0.4, face: 'slab', tone: 4 });
        figures.text(`TANK ${two(state.tanks)} / ${Math.ceil(left.value * 100)}% LEFT`, { x: right, y: foot, size, most: aspect * 0.48, face: 'slab', tone: 4, align: 'right' });
        NAMES.forEach((name, i) => {
          figures.text(name, { x: near, y: 0.402 - i * 0.017, size: 0.0095, face: 'tiny', tone: TONE[i] });
          figures.text(String(Math.round(state.high[i] * 100)).padStart(3, '0'), { x: near + 0.105, y: 0.402 - i * 0.017, size: 0.0095, face: 'tiny', tone: TONE[i], align: 'right' });
        });
        figures.end();
      },
      dispose: () => { page.dispose(); ears.dispose(); still.dispose(); figures.dispose(); made.dispose(); },
    }];
  },
};
