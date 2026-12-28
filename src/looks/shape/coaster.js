// Burning a disc on an old home computer: over a desktop of coarse pixels a burner program is
// open, and out of its window hangs the disc itself, seen from below and far finer than anything
// round it. The live sound flares from the ring the laser has got to, the spectrum laid round
// the disc with the bass at its foot, and what was heard runs in from there as burnt tracks that
// throw the light back in all its colours the louder they were. The buffer holds the bass, each
// song on the list is a band, and a small window shows the levels plain. On a drop the burn
// fails: a mug of coffee lands on the disc, which is a coaster now, and a fresh one is put in.
import { AdditiveBlending, Group, NearestFilter, Vector2 } from 'three/webgpu';
import { Fn, abs, atan, clamp, dot, exp, float, floor, fract, fwidth, length, max, min, mix, mod, select, sin, smoothstep, sqrt, step, texture, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { follow } from '../lib/backdrop-kit.js';
import { DIALOG, FACE, FOOT, GAUGE, LINE, PAINT, SONGS, TITLE, TOP, WELL, deskOf, paintLabel, paintTop } from '../print/coaster-desk.js';
import { FLAT, createEars, createPage, sheetOf } from '../print/print.js';

const BANDS = 40;
const TAU = Math.PI * 2;
// The disc, in shares of its own half width: its hole, the end of its clear middle, where the
// tracks begin and where they end.
const HOLE = 0.125;
const CLEAR = 0.3;
const FIRST = 0.4;
const LAST = 0.86;
// How far the first disc has got when the look comes on.
const OPENS = 0.62;
// How far past the disc its picture reaches, for the flares, and how far a loud band flares.
const PAST = 1.36;
const FLARE = 0.34;
// How many rows of history lie across a disc's half width.
const TRACKS = 120;
// How many seconds a disc takes to fill, if nothing spoils it.
const FILLS = 100;
// When, in seconds after a drop, the mug has landed, the disc is taken away with it, and a new
// one has come in; and how long the burst of light takes to fade to a third.
const LANDS = 0.2;
const TAKEN = 1.75;
const FRESH = 2.5;
const BURST = 0.4;
// The mug's place on the disc and its size, in the disc's half widths.
const MUG = [0.17, 0.12, 0.47];
// The ink of the pen the good disc is written on with, in linear light.
const MARKER = [0.012, 0.012, 0.015];
// How many discs had been spoilt before anybody was looking.
const SPOILT = 31;
// The reach and rows settings at which things are as large and as long as is said here.
const PEAK = 0.6;
const ROWS = 100;

export default {
  name: 'coaster',
  // The ridge is not drawn: the disc stands in for it.
  ridge: false,
  page: true,
  layout: FLAT,
  place: ({ along, height }) => vec3(along, height, 0),
  extras(c) {
    const { background, stops, ink, light, time, signals, u } = c;
    const white = vec3(1);
    // A title bar is let down where its colour is so pale that its lettering would be lost, and
    // what is lit is lifted where its colour is nearly black.
    const lightness = (rgb) => dot(rgb, vec3(0.21, 0.72, 0.07));
    const bar = stops[0].mul(smoothstep(0.2, 0.75, lightness(stops[0])).mul(-0.72).add(1));
    const lifted = (rgb) => mix(mix(rgb, white, 0.55), rgb, smoothstep(0.005, 0.05, lightness(rgb)));
    const [dye, hot] = [lifted(stops[1]), lifted(stops[2])];
    const group = new Group();
    const page = createPage(c);
    const ears = createEars(BANDS, { keeps: 192 });
    const reach = u.peak.div(PEAK);
    const past = uniform(1);
    const burst = uniform(0);
    // The ring the laser has got to, and the desktop's size in its own pixels.
    const edge = uniform(OPENS);
    const desk = uniform(new Vector2(560, 360));

    // ---- the desktop's own colours -------------------------------------------------------------

    // Windows are pale whatever the palette is: on a dark one they are the lettering's colour.
    const face = mix(mix(ink, vec3(0.5), 0.45), mix(background, white, 0.35), light);
    const print = mix(background.mul(0.18), ink, light);
    const lit = mix(mix(ink, white, 0.7), white, light);
    // The colour of a point of a painted window, from its inks.
    const coloured = (inks) => {
      const plain = mix(mix(print, face, inks.r.div(FACE).min(1)), lit, inks.r.sub(FACE).div(1 - FACE).max(0));
      return mix(mix(plain, bar.mul(inks.r.mul(1.1).add(0.25)), inks.g), hot.mul(inks.r.add(0.5)), inks.b);
    };
    const well = mix(background.mul(0.12), print.mul(0.25), light);

    // The colours of the light a fine grating throws back, `x` 0 to 1 from violet to red.
    const spectral = (x) => {
      const v = x.mul(4).toVar();
      const hump = (at) => float(1).sub(v.sub(at).mul(v.sub(at)).mul(0.95)).max(0);
      return vec3(hump(3), hump(2.05), hump(1.1)).add(vec3(0.16, 0, 0.2).mul(smoothstep(0, 0.35, x).oneMinus()));
    };
    // What a disc throws back at an angle and a distance from its middle: fans of colour, which
    // stand where the lamps of the room do while it turns under them.
    const LAMPS = [[0.75, 1, 16], [2.35, 0.8, 11], [-0.35, 0.6, 60], [1.6, 0.5, 26]];
    const rainbow = (angle, r) => {
      const sum = vec3(0).toVar();
      LAMPS.forEach(([at, strong, narrow], i) => {
        const off = sin(angle.sub(at).sub(sin(time.mul(0.11 + i * 0.03)).mul(0.22)).sub(page.slide.x)).toVar();
        const fan = exp(off.mul(off).mul(-narrow));
        sum.addAssign(spectral(fract(r.mul(1.55 + i * 0.35).add(off.mul(0.6)).add(i * 0.31).add(time.mul(0.015)))).mul(fan).mul(strong));
      });
      return sum;
    };

    // ---- the desktop ------------------------------------------------------------------------------

    const spot = uniform(new Vector2());
    const round = uniform(0.4);
    group.add(page.sheet((p) => Fn(() => {
      const at = floor(vec2(p.x.div(page.aspect).add(0.5), float(0.5).sub(p.y)).mul(desk)).toVar();
      // A tile of little rings, as such desktops were papered with.
      const tile = mod(at, 24).sub(11.5).toVar();
      const row = mod(floor(at.x.div(24)).add(floor(at.y.div(24))), 2);
      const r = length(tile);
      const ring = select(r.lessThan(8).and(r.greaterThan(6.4)).or(r.lessThan(2)), float(1), float(0)).mul(row);
      const check = mod(at.x.add(at.y), 2);
      const rgb = background.mul(check.mul(0.07).add(0.95)).toVar();
      rgb.assign(mix(rgb, mix(background, mix(bar, white, 0.35), 0.4), ring.mul(0.6)));
      // Lit by the disc.
      const from = p.sub(spot).toVar();
      const off = length(from).sub(round).max(0);
      const angle = atan(from.y, from.x);
      rgb.addAssign(rainbow(angle, off.mul(0.8).add(0.3)).mul(exp(off.mul(-7))).mul(signals.level.mul(0.3).add(burst.mul(0.4))).mul(0.5));
      return rgb;
    })(), { order: 0 }));

    // ---- the windows ------------------------------------------------------------------------------

    const crisp = (draw) => {
      const sheet = sheetOf(draw, { mipmaps: false });
      sheet.texture.magFilter = NearestFilter;
      sheet.texture.minFilter = NearestFilter;
      return sheet;
    };
    // A window: its painted sheet, over which `over(at, rgb, size, inks)` may lay what moves, `at`
    // being the desktop's pixel in the window from its top left.
    const windowOf = (draw, order, over = null) => {
      const sheet = crisp(draw);
      const size = uniform(new Vector2(100, 100));
      const marks = page.marks(2, {
        order,
        colour: ({ at: q, a }) => Fn(() => {
          const at = floor(vec2(q.x, q.y.oneMinus()).mul(size).clamp(vec2(0), size.sub(0.01))).toVar();
          const inks = texture(sheet.texture, vec2(at.x.add(0.5).div(size.x), at.y.add(0.5).div(size.y).oneMinus())).level(0).rgb.toVar();
          const rgb = coloured(inks).toVar();
          if (over) rgb.assign(over(at, rgb, size, inks));
          // The first of the two is the window's shadow.
          return mix(vec4(0, 0, 0, 0.34), vec4(rgb, a.y), a.x);
        })(),
      });
      group.add(marks.mesh);
      return {
        sheet, marks,
        put({ x, y, w, h }, { shows = 1, drops = 3 } = {}) {
          sheet.fit(w, h);
          size.value.set(w, h);
          marks.set(0, { ...boxOf(x + drops, y + drops, w, h), a: [0, 0, 0, 0] });
          marks.set(1, { ...boxOf(x, y, w, h), a: [1, 1, 0, 0] });
          marks.count(shows ? 2 : 0);
        },
      };
    };
    // A box of the desktop's pixels as a place on the page.
    const boxOf = (x, y, w, h) => {
      const { x: W, y: H } = desk.value;
      return { x: (x + w / 2 - W / 2) / H, y: (H / 2 - y - h / 2) / H, w: w / H, h: h / H };
    };
    const inside = (at, size, [x, y, right, foot]) => {
      const q = at.sub(vec2(x, y)).toVar();
      const room = size.sub(vec2(x + right, y + foot)).toVar();
      return { q, room, within: q.x.greaterThanEqual(0).and(q.y.greaterThanEqual(0)).and(q.x.lessThan(room.x)).and(q.y.lessThan(room.y)) };
    };

    const progress = edge.sub(FIRST).div(LAST - FIRST);
    const app = windowOf(PAINT.app, 1, (at, rgb, size) => {
      // The well is lined like the inside of a machine.
      const line = mod(at.y, 4).lessThan(1).and(at.x.greaterThan(5)).and(at.x.lessThan(size.x.sub(6))).and(at.y.greaterThan(TITLE + 17)).and(at.y.lessThan(size.y.sub(23)));
      return mix(rgb, bar, select(line, float(0.35), float(0)));
    });
    const list = windowOf(PAINT.list, 6, (at, rgb, size, inks) => {
      const { q, room, within } = inside(at, size, [5, TITLE + 3, 5, FOOT + 1]);
      const n = floor(q.y.div(LINE)).toVar();
      const level = ears.heard(n.add(0.5).div(SONGS.length));
      const filled = q.x.lessThan(level.mul(room.x)).and(mod(q.y, LINE).lessThan(LINE - 1));
      const now = n.equal(floor(progress.mul(SONGS.length).min(SONGS.length - 1)));
      const paper = select(filled, mix(lit, mix(dye, hot, n.div(SONGS.length)), 0.62), lit);
      const plain = mix(print, paper, inks.r);
      const chosen = mix(lit, select(filled, mix(bar, dye, 0.45), bar), inks.r);
      return select(within.and(n.lessThan(SONGS.length)), select(now, chosen, plain), rgb);
    });
    const meter = windowOf(PAINT.meter, 7, (at, rgb, size) => {
      const { q, room, within } = inside(at, size, WELL);
      const lanes = 34;
      const wide = floor(room.x.div(lanes)).toVar();
      const lane = floor(q.x.div(wide)).toVar();
      const up = room.y.sub(q.y).toVar();
      const band = lane.add(0.5).div(lanes);
      const gap = mod(q.x, wide).lessThan(wide.sub(1)).and(mod(up, 3).greaterThan(0.5));
      const share = up.div(room.y).toVar();
      const on = share.lessThanEqual(ears.heard(band).mul(0.98).add(0.03));
      // Over the live columns, the moments before go up like smoke.
      const was = ears.at(band, share.mul(46).mul(past)).toVar();
      const smoke = mix(well, mix(bar, dye, was), was.mul(was).mul(0.75));
      const bright = mix(dye.mul(1.05), hot, smoothstep(0.45, 0.95, share));
      return select(within, select(gap.and(lane.lessThan(lanes)), select(on, bright, smoke), well), rgb);
    });
    const buffer = windowOf(PAINT.buffer, 8, (at, rgb, size) => {
      const { q, room, within } = inside(at, size, GAUGE);
      const full = ears.heard(0.06).toVar();
      const on = q.x.lessThan(floor(full.mul(room.x).div(6)).mul(6).add(2));
      const cell = mod(q.x, 6).lessThan(5).and(q.y.greaterThan(1)).and(q.y.lessThan(room.y.sub(2)));
      const tone = mix(hot, dye, smoothstep(0.15, 0.4, q.x.div(room.x)));
      const gloss = smoothstep(0, 1, q.y.div(room.y)).oneMinus().mul(0.5).add(0.75);
      return select(within, select(cell, select(on, tone.mul(gloss), mix(well, bar, 0.22)), well), rgb);
    });
    const dialog = windowOf(PAINT.dialog, 12);
    let spoilt = SPOILT;
    const top = windowOf((ctx, w) => paintTop(ctx, w, spoilt), 13);

    // ---- the disc ------------------------------------------------------------------------------------

    // Which band stands at an angle: the bass at the foot, the treble at the top, the same to both
    // sides.
    const bandOf = (angle) => abs(fract(angle.div(TAU).add(1.25)).sub(0.5)).mul(2).oneMinus().mul(0.96).add(0.02);
    const disc = page.marks(1, {
      order: 4,
      colour: ({ from, size }) => Fn(() => {
        const half = size.x.mul(0.5 / PAST).toVar();
        const p = from.div(half).toVar();
        const r = length(p).toVar();
        const angle = atan(p.y, p.x).toVar();
        const px = fwidth(r).max(1e-4).toVar();
        const cut = (at) => clamp(r.sub(at).div(px).add(0.5), 0, 1);
        const band = bandOf(angle).toVar();
        const colours = rainbow(angle, r).toVar();
        // The dye before it is burnt: one deep colour, with the fans soft on it.
        const blank = mix(dye, bar, 0.4).mul(0.13).add(colours.mul(mix(dye, white, 0.6)).mul(0.62)).toVar();
        // Burnt: dark where it was quiet, a blaze where it was loud. The lines are tracks.
        const was = ears.at(band, edge.sub(r).max(0).mul(TRACKS).mul(past)).toVar();
        const track = abs(fract(r.mul(64)).sub(0.5)).mul(2);
        const groove = mix(1, track.mul(0.7).add(0.55), smoothstep(0.004, 0.012, px).oneMinus());
        const burnt = dye.mul(0.035).add(colours.mul(was.pow(1.2).mul(2.3).add(0.07).add(burst.mul(0.8)))).add(mix(dye, white, 0.25).mul(was.pow(2)).mul(0.55)).mul(groove);
        const rgb = mix(burnt, blank, cut(edge)).toVar();
        // A shine laid over all of it by the lacquer.
        const shine = exp(sin(angle.sub(0.95)).pow(2).mul(-60)).mul(0.22).add(exp(sin(angle.sub(2.6)).pow(2).mul(-160)).mul(0.14));
        rgb.addAssign(shine);
        // The clear middle, with its moulded rings, and the clear rim.
        const clear = mix(face, white, 0.3).mul(0.55).add(shine.mul(1.4)).add(colours.mul(0.08)).toVar();
        for (const at of [0.155, 0.215, 0.232]) clear.addAssign(exp(r.sub(at).div(px.mul(1.2).max(0.004)).pow(2).negate()).mul(0.4));
        rgb.assign(mix(clear, rgb, cut(CLEAR)));
        rgb.assign(mix(rgb, mix(face, white, 0.5).mul(0.7).add(shine), cut(0.972)));
        rgb.addAssign(exp(r.sub(0.99).div(px.mul(1.3)).pow(2).negate()).mul(0.6));
        const solid = mix(float(0.62), 1, cut(CLEAR)).mul(cut(HOLE)).mul(cut(1).oneMinus()).toVar();
        // The live sound: a ring at white heat, and out from it a needle to every step round.
        const level = ears.heard(band).toVar();
        const lanes = angle.div(TAU).add(1).mul(160).toVar();
        const soft = fwidth(lanes);
        const needle = smoothstep(soft.negate(), soft, float(0.34).sub(abs(fract(lanes).sub(0.5)))).mul(select(soft.lessThan(0.5), float(1), float(0)));
        const own = bandOf(floor(lanes).add(0.5).div(160).sub(1).mul(TAU));
        const stands = ears.heard(own).mul(FLARE).mul(reach).mul(burst.mul(0.4).add(1)).toVar();
        const out = r.sub(edge).toVar();
        const lights = needle.mul(clamp(stands.sub(out).div(px).add(0.5), 0, 1)).mul(clamp(out.div(px), 0, 1)).toVar();
        const heat = mix(vec3(1, 0.97, 0.9), hot.mul(1.1), clamp(out.div(stands.max(0.02)), 0, 1).pow(0.7));
        const glow = exp(abs(out).mul(-26)).mul(level.mul(0.7).add(0.12)).toVar();
        const ring = exp(out.div(px.mul(1.2).max(0.006)).pow(2).negate());
        // The laser itself, going round.
        const spun = fract(angle.div(TAU).sub(time.mul(0.55)).add(1)).toVar();
        const tail = exp(spun.mul(-9)).mul(exp(abs(out).mul(-60)));
        const all = max(solid, max(lights, max(ring, glow.mul(0.8)))).toVar();
        const shown = mix(rgb.add(hot.mul(glow).mul(select(out.greaterThan(0), float(0.9), float(0.3)))), heat, max(lights, ring)).add(white.mul(tail).mul(0.8));
        return vec4(mix(hot, shown, max(solid, max(lights, ring)).div(all.max(1e-3)).clamp(0, 1)), all.clamp(0, 1));
      })(),
    });
    disc.count(1);
    group.add(disc.mesh);
    // Its shadow in the well.
    const shade = page.marks(1, { order: 3, colour: ({ from, size }) => vec4(0, 0, 0, smoothstep(0.82, 1.08, length(from).div(size.x.mul(0.5 / PAST))).oneMinus().mul(0.6)) });
    shade.count(1);
    group.add(shade.mesh);

    // ---- the mug -------------------------------------------------------------------------------------

    // Seen from above: `a.x` is how high over the disc it still is, 1 as it comes in and 0 landed.
    const mug = page.marks(1, {
      order: 5,
      colour: ({ from, size, a }) => Fn(() => {
        const p = from.div(size.x.mul(0.25)).toVar();
        const px = fwidth(p.x).max(1e-4).toVar();
        const cover = (d) => clamp(float(0.5).sub(d.div(px)), 0, 1);
        const r = length(p).toVar();
        const angle = atan(p.y, p.x).toVar();
        // The handle, from above, is a stub out to one side.
        const h = vec2(p.x.sub(clamp(p.x, 0.9, 1.42)), p.y).toVar();
        const handle = length(h).sub(0.13).toVar();
        const shape = min(r.sub(1), handle).toVar();
        const china = mix(white, dye, 0.06).toVar();
        const lamp = p.y.mul(0.6).sub(p.x.mul(0.5)).toVar();
        const body = china.mul(lamp.mul(0.16).add(0.74)).toVar();
        const rounded = sqrt(clamp(h.y.div(0.13).pow(2).oneMinus(), 0, 1));
        body.assign(mix(china.mul(rounded.mul(0.5).add(0.38)), body, cover(r.sub(1))));
        // The rim, round and glazed, and the wall going down inside.
        const rim = r.sub(0.93).div(0.07).toVar();
        body.addAssign(cover(abs(rim).sub(1).mul(0.07)).mul(sin(angle.sub(2.2)).mul(0.5).add(0.5).pow(5)).mul(0.5));
        const wall = china.mul(mix(0.25, 0.68, smoothstep(-0.8, 0.9, p.x.mul(0.6).sub(p.y.mul(0.7)))));
        body.assign(mix(body, wall, cover(r.sub(0.86))));
        // The coffee rings with the sound, going in from the wall.
        const level = r.div(0.8).toVar();
        const wave = (at) => ears.at(bandOf(angle), at.oneMinus().max(0).mul(34)).mul(sin(at.mul(34).add(time.mul(9))));
        const slope = wave(level.add(0.02)).sub(wave(level.sub(0.02))).toVar();
        const coffee = vec3(0.045, 0.014, 0.005).add(vec3(0.5, 0.24, 0.09).mul(slope.max(0)).mul(0.55)).add(vec3(0.22, 0.1, 0.035).mul(smoothstep(0.82, 1, level))).toVar();
        const window = smoothstep(0, 0.03, max(abs(p.x.add(0.3).add(slope.mul(0.025))).sub(0.14), abs(p.y.sub(0.34).add(slope.mul(0.025))).sub(0.17))).oneMinus();
        coffee.addAssign(white.mul(window).mul(0.42));
        body.assign(mix(body, coffee, cover(r.sub(0.8))));
        const cast = min(length(p.add(vec2(-0.12, 0.16).mul(a.x.mul(4).add(1)))).sub(1), 0.6);
        const dark = smoothstep(0.02, a.x.mul(0.5).add(0.22), cast).oneMinus().mul(a.x.mul(-0.3).add(0.55));
        const on = cover(shape).toVar();
        const all = on.add(dark.mul(on.oneMinus())).toVar();
        return vec4(body.mul(on.div(all.max(1e-3))), all);
      })(),
    });
    group.add(mug.mesh);

    // ---- the disc that worked ------------------------------------------------------------------------

    const label = sheetOf((ctx, w) => paintLabel(ctx, w), {});
    label.fit(768, 768);
    const good = page.marks(1, {
      order: 9,
      colour: ({ at, from, size }) => Fn(() => {
        const p = from.div(size.x.mul(0.5 / 1.08)).toVar();
        const r = length(p).toVar();
        const angle = atan(p.y, p.x).toVar();
        const px = fwidth(r).max(1e-4);
        const cut = (e) => clamp(r.sub(e).div(px).add(0.5), 0, 1);
        const metal = mix(face, white, 0.35).mul(sin(angle.sub(0.7)).pow(2).mul(0.35).add(0.62)).toVar();
        metal.addAssign(rainbow(angle.add(0.6), r).mul(signals.treble.mul(0.35).add(0.1)));
        const written = texture(label.texture, at.sub(0.5).mul(1.08).add(0.5)).r;
        metal.assign(mix(metal, vec3(...MARKER), written.mul(cut(0.3)).mul(0.96)));
        metal.mulAssign(exp(r.sub(0.3).div(px.mul(1.2)).pow(2).negate()).mul(-0.35).add(1));
        const body = mix(mix(face, white, 0.4).mul(0.8), metal, cut(0.27)).toVar();
        body.addAssign(exp(r.sub(0.985).div(px.mul(1.5)).pow(2).negate()).mul(0.4));
        const on = cut(1).oneMinus().mul(cut(HOLE)).toVar();
        const dark = smoothstep(0.95, 1.07, length(p.add(vec2(-0.02, 0.035)))).oneMinus().mul(0.42).mul(cut(HOLE));
        const all = max(on, dark).toVar();
        return vec4(body.mul(on.div(all.max(1e-3))), all);
      })(),
    });
    good.count(1);
    group.add(good.mesh);

    // The flash of a drop, and the light the burning throws over the windows round it.
    group.add(page.sheet((p) => Fn(() => {
      const from = p.sub(spot).toVar();
      const r = length(from).div(round).toVar();
      const near = exp(abs(r.sub(edge)).mul(-2.4)).mul(signals.beat.mul(0.09).add(burst.mul(0.3)).add(0.025));
      return vec4(hot.mul(near), 1);
    })(), { order: 14, transparent: true, material: { blending: AdditiveBlending } }));

    // ---- from frame to frame ---------------------------------------------------------------------------

    let plan = null;
    let seen = '';
    let falling = false;
    // Seconds since the disc was spoilt, or since a full one was finished with; past FRESH there is
    // nothing the matter.
    let since = 99;
    let mugged = false;
    let swapped = true;
    let nudge = 0;

    function move(dt) {
      const falls = signals.drop.value > 0.8 && !falling;
      falling = signals.drop.value > 0.3;
      if (since > FRESH) {
        if (falls) {
          since = 0;
          mugged = true;
          swapped = false;
          spoilt++;
          top.sheet.paint();
        } else if (edge.value >= LAST) {
          since = TAKEN;
          mugged = false;
          swapped = false;
        }
      }
      if (falls) burst.value = 1;
      burst.value = follow(burst.value, 0, dt, BURST);
      since += dt;
      const middle = (TAKEN + FRESH) / 2;
      if (!swapped && since > middle) { swapped = true; edge.value = FIRST; }
      if (since > FRESH || since < LANDS) edge.value += ((LAST - FIRST) / FILLS) * dt * (signals.silence.value > 0.5 ? 0 : 1);
      nudge = follow(nudge, signals.beat.value, dt, 0.05);
    }

    function lay() {
      const { x, y } = c.resolution.value;
      const key = `${x} ${y}`;
      if (key !== seen) {
        seen = key;
        plan = deskOf(x, y);
        desk.value.set(plan.W, plan.H);
        app.put(plan.app);
        list.put(plan.list);
        meter.put(plan.meter);
        buffer.put(plan.buffer);
        top.put({ x: 0, y: 0, w: Math.ceil(plan.W), h: TOP }, { drops: 1 });
      }
      const { W, H, disc: d, label: l } = plan;
      const at = (px, py) => [(px - W / 2) / H, (H / 2 - py) / H];
      const r = d.r / H;
      // Taken away downwards, faster and faster; the new one comes in from above and settles.
      const middle = (TAKEN + FRESH) / 2;
      let shift = 0;
      if (since > TAKEN && since < middle) shift = -(((since - TAKEN) / (middle - TAKEN)) ** 2) * 1.6;
      else if (since >= middle && since < FRESH) shift = (1 - (since - middle) / (FRESH - middle)) ** 3 * 1.5;
      const jolt = mugged && since > LANDS && since < LANDS + 0.35 ? Math.sin((since - LANDS) * 42) * 0.007 * Math.exp((LANDS - since) * 9) : 0;
      const [dx, dy] = at(d.x, d.y);
      const spotY = dy + shift + jolt;
      spot.value.set(dx, spotY);
      round.value = r;
      disc.set(0, { x: dx, y: spotY, w: r * 2 * PAST, h: r * 2 * PAST });
      shade.set(0, { x: dx + 0.012, y: spotY - 0.018, w: r * 2 * PAST, h: r * 2 * PAST });
      const here = mugged && since < middle;
      mug.count(here ? 1 : 0);
      if (here) {
        const high = Math.max(0, 1 - since / LANDS) ** 1.5;
        const m = MUG[2] * r * (1 + high * 1.3);
        mug.set(0, { x: dx + MUG[0] * r, y: spotY + (MUG[1] + high * 0.9) * r, w: m * 4, h: m * 4, turn: 0.35 - high * 0.5, a: [high, 0, 0, 0] });
      }
      const told = mugged && since > 0.3 && since < TAKEN + 0.25;
      dialog.put({ x: Math.round(Math.min(d.x - 176, W - DIALOG[0] - 8) < 6 ? 6 : d.x - 176), y: Math.round(d.y + d.r * 0.42), w: DIALOG[0], h: DIALOG[1] }, { shows: told ? 1 : 0 });
      const [lx, ly] = at(l.x, l.y);
      good.set(0, { x: lx, y: ly, w: (l.r / H) * 2 * 1.08, h: (l.r / H) * 2 * 1.08, turn: nudge * 0.03 });
    }

    return [{
      object: group,
      setRows: (rows) => { past.value = rows / ROWS; },
      frame: ({ dt }, ridge) => {
        page.frame();
        ears.update(ridge, dt);
        move(Math.max(dt, 0));
        lay();
      },
      dispose: () => {
        page.dispose();
        ears.dispose();
        for (const { sheet } of [app, list, meter, buffer, dialog, top]) sheet.dispose();
        label.dispose();
      },
    }];
  },
};
