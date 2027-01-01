// A media player in an absurd skin, afloat on an old desktop: a lopsided body of polished and
// brushed metal with a round window in it. The picture in the window is the sound going round
// and outwards, and it goes on over the metal the window is set in and over the desktop under
// it; the equaliser's sliders are the bands. A drop brings another picture and other lamps.
import { Color, Group, Vector2 } from 'three/webgpu';
import { Fn, abs, clamp, exp, float, floor, fract, length, max, mix, normalize, smoothstep, step, texture, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { FLAT, createEars, createPage, sheetOf } from '../print/print.js';
import { createFigures } from '../print/metal-figures.js';
import { BUTTONS, EYE, PANE, SCREEN, TRAY, VENTS, block, createBody } from '../print/skin-body.js';
import { lightOf } from '../print/skin-light.js';
import { drawDesktop, ROWS as TRACKS, LIST } from '../print/skin-desktop.js';
import { letter, measure } from '../print/lettering.js';

const BANDS = 24;
const KEEPS = 160;
const SLIDERS = 12;
// How the player stands on the picture: its middle, its size and how far it is turned; and the
// same in a picture that is taller than wide.
const STANDS = { x: 0.035, y: 0.028, size: 1.2, turn: 0.075 };
const UPRIGHT = { x: 0.0, y: 0.03, size: 0.86, turn: 1.22 };
// The narrowest picture, width over height, that it lies down in, and the one it is sized for.
const LIES_FROM = 0.95;
const SIZED_FOR = 1.5;
// What the display says while each of the window's pictures is on.
const MODES = ['TREACLE TUNNEL', 'LINE THAT MOVES', 'BLOCK CITY', 'EXPLODING PEAS'];
const SAYS = MODES.map((name, i) => `*** VISUALISER ${i + 1} OF ${MODES.length}: ${name} *** NOW PLAYING: THE COMPUTER *** 128 KBPS *** 44 KHZ *** SKIN 4,012 OF 4,012 *** THE CLOSE BUTTON IS SOMEWHERE ON THE LEFT `);
// A dot of the display, in the player's heights; how many dots high the lettering is, and how
// many dots it moves in a second.
const DOT = 0.0027;
const TALL = 12;
const RUNS = 26;
// How many beats a picture is kept, and how many seconds where there are none.
const KEPT_BEATS = 32;
const KEPT_SECONDS = 24;
// How fast a new picture opens out of the middle, and new lamps spread over everything, in
// the player's heights a second.
const OPENS = 0.55;
const SPREADS = 2.6;
// How far round the colours each new set of lamps is from the palette's own.
const TURNS = [0, 0.42, 0.78, 0.17, 0.58];

// Where in a pixel the metal is looked at, in pixels from its middle; and how many of the
// metal's own pixels there are, at least, to a CSS pixel.
const CORNERS = [[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]];
const FINE = 2;

export default {
  name: 'skinned',
  ridge: false,
  page: true,
  layout: FLAT,
  place: ({ along, height }) => vec3(along, height, 0),
  extras(c) {
    const group = new Group();
    const page = createPage(c);
    const ears = createEars(BANDS, { keeps: KEEPS });
    const { time, light } = c;
    const at = uniform(new Vector2());
    const size = uniform(1);
    const turn = uniform(new Vector2(1, 0));
    const px = page.px.div(size);
    // A point of the picture in the player's own heights.
    const local = (p) => {
      const q = p.sub(at).div(size);
      return vec2(q.x.mul(turn.x).add(q.y.mul(turn.y)), q.y.mul(turn.x).sub(q.x.mul(turn.y)));
    };

    // The lamps: the set that was on, the set that is, and how far the new one has spread.
    const sets = [0, 1].map(() => [0, 1, 2].map(() => uniform(new Color())));
    const spread = uniform(9);
    const lamp = (i, r) => mix(sets[0][i], sets[1][i], smoothstep(spread.sub(0.05), spread, r).oneMinus());
    const body = createBody({ aspect: page.aspect, local, px });
    const shone = lightOf(c, { ears, lamp, px });
    const eye = vec2(...EYE);

    // ---- the desktop and the metal ---------------------------------------------------------

    const desk = sheetOf((ctx, w, h) => drawDesktop(ctx, w, h, { c, named, ratio: c.pixelRatio.value }), { mipmaps: false });
    const labels = sheetOf(drawLabels);
    group.add(page.sheet((p) => Fn(() => {
      const uv = vec2(p.x.div(page.aspect), p.y).add(0.5);
      const over = vec2(uv.x, uv.y.oneMinus());
      const face = texture(body.faces, over).toVar();
      const kind = texture(body.kinds, over).toVar();
      const q = local(p).toVar();
      const ground = texture(desk.texture, uv).rgb.pow(2.2).toVar();
      const shade = face.z;
      const glow = shone.underglow(q, face.w);
      const amount = glow.amount.toVar();
      const lit = mix(ground.mul(shade).add(glow.colour.mul(amount).mul(0.64)), ground.mul(shade).mul(mix(vec3(1), glow.colour, amount.mul(0.9))), light);
      // Which way the metal faces is read at four places within the pixel, and lit at each: a
      // bright edge thinner than a pixel is then a thin line, and not a row of dots.
      const ways = CORNERS.map(([x, y]) => texture(body.faces, over.add(vec2(x, y).div(c.resolution))).xyz.toVar());
      const mean = ways.reduce((sum, way) => sum.add(way.xy), vec2(0)).div(4).toVar();
      const soft = clamp(ways.reduce((most, way) => max(most, length(way.xy.sub(mean))), float(0)).mul(2.2), 0.02, 0.8).toVar();
      const metal = vec3(0).toVar();
      for (const way of ways) {
        const n = normalize(vec3(way.xy, max(float(1).sub(way.x.mul(way.x)).sub(way.y.mul(way.y)), 0.0004).sqrt()));
        metal.addAssign(shone.metal(q, n, kind.x, kind.y, kind.z, soft).mul(way.z).mul(0.25));
      }
      const ink = texture(labels.texture, uv);
      metal.assign(mix(metal, vec3(0.012), ink.r.mul(0.88)));
      return mix(lit, metal, kind.w);
    })(), { order: 0 }));

    // ---- what is set in it --------------------------------------------------------------------

    // Each is a rectangle turned with the player; `p` is a point in the player's heights.
    const covers = (d) => smoothstep(px.mul(-0.75), px.mul(0.75), d).oneMinus();
    const inset = (most, order, colour) => {
      const made = page.marks(most, { order, colour: (m) => Fn(() => colour(m.from.div(size), m))() });
      group.add(made.mesh);
      return made;
    };
    const mode = uniform(0, 'int');
    const modeWas = uniform(0, 'int');
    const opened = uniform(9);
    const window = inset(1, 2, (q) => {
      const r = length(q).toVar();
      const shows = r.lessThan(opened).select(mode, modeWas).toVar();
      const seen = shone.window(q, shows).toVar();
      seen.addAssign(lamp(2, r).mul(exp(abs(r.sub(opened)).mul(-90))).mul(step(opened, PANE * 1.2)));
      // Scan lines, and a pane that bulges: darker at its edge, the studio lying on it.
      seen.mulAssign(step(0.5, fract(q.y.div(px).div(3))).mul(0.2).add(0.8));
      seen.mulAssign(smoothstep(PANE * 0.6, PANE * 1.03, r).oneMinus().mul(0.6).add(0.4));
      const glare = smoothstep(0, 0.004, float(PANE * 0.92).sub(r)).mul(smoothstep(-0.003, 0.003, length(q.sub(vec2(0.055, -0.13))).sub(0.25)));
      seen.addAssign(vec3(0.72, 0.86, 1).mul(glare.mul(smoothstep(-0.02, 0.2, q.y).mul(0.13).add(0.05))));
      return vec4(seen, covers(r.sub(PANE)));
    });

    const [tx, ty, tw, th] = TRAY;
    const tray = inset(1, 2, (q) => {
      const p = q.add(vec2(tx, ty)).toVar();
      const r = length(p.sub(eye)).toVar();
      const edge = block(q, [0, 0], [tw, th], 0.03).toVar();
      const pitch = (tw * 2 - 0.036) / SLIDERS;
      const run = th * 2 - 0.054;
      const along = q.x.add(tw - 0.018).div(pitch).toVar();
      const which = clamp(floor(along), 0, SLIDERS - 1).toVar();
      const first = which.mul(BANDS / SLIDERS).toInt();
      const level = ears.step(first).max(ears.step(first.add(1))).min(1.08).toVar();
      const sx = along.sub(which).sub(0.5).mul(pitch).toVar();
      const sy = q.y.add(th - 0.027).toVar();
      const seen = vec3(0.012, 0.014, 0.018).mul(smoothstep(-th, th, q.y).oneMinus().add(0.5)).toVar();
      const up = clamp(sy.div(run), 0, 1).toVar();
      const hue = mix(lamp(0, r), lamp(1, r), up);
      const below = step(sy, level.mul(run)).toVar();
      // Rungs beside each slot, lit as far as it is up, and the light they give.
      const rung = step(abs(abs(sx).sub(0.0085)), 0.0025).mul(step(0.45, fract(sy.div(0.0068)))).mul(step(0, sy)).mul(step(sy, run));
      seen.addAssign(hue.mul(rung).mul(below.mul(0.9).add(0.045)));
      seen.addAssign(hue.mul(exp(abs(sx).mul(-150))).mul(below).mul(0.5).mul(smoothstep(-0.012, 0, sy)));
      const slot = abs(sx).sub(0.0022).max(abs(sy.sub(run / 2)).sub(run / 2));
      seen.assign(mix(seen, mix(vec3(0.001), hue.mul(1.5), below), covers(slot)));
      // The knob: a little bar of polished metal, lit from the window's side and from below.
      const knob = vec2(sx, sy.sub(level.mul(run))).toVar();
      const kd = length(max(abs(knob).sub(vec2(0.0075, 0.0035)), 0)).sub(0.0045).toVar();
      seen.mulAssign(smoothstep(-0.002, 0.012, length(max(abs(knob.add(vec2(-0.002, 0.006))).sub(vec2(0.0075, 0.0035)), 0)).sub(0.0045)).mul(0.75).add(0.25));
      const steel = shone.metal(p, normalize(vec3(knob.x.mul(48), knob.y.mul(115), 0.8)), float(0), float(0), float(0.5), float(0.05)).toVar();
      steel.addAssign(hue.mul(smoothstep(-0.008, 0.002, knob.y).oneMinus()).mul(level).mul(1.1));
      steel.mulAssign(smoothstep(0.0004, 0.0012, abs(knob.y)).mul(0.7).add(0.3));
      seen.assign(mix(seen, steel, covers(kd)));
      return vec4(seen, covers(edge));
    });

    // The display: running text in dots, and the bands under it in the same dots.
    const LONG = Math.max(...SAYS.map((text) => measure(text, { size: 0.62, face: 'tiny' })));
    const tape = sheetOf((ctx, w, h) => {
      const row = h / SAYS.length;
      ctx.fillStyle = '#f00';
      SAYS.forEach((text, i) => letter(ctx, text, { x: 0, y: (i + 0.82) * row, size: row * 0.62, face: 'tiny' }));
    });
    tape.fit(LONG * 36, 36 * SAYS.length);
    const lcd = inset(1, 2, (q) => {
      const [, , dw, dh] = SCREEN;
      const r = length(q.add(vec2(SCREEN[0], SCREEN[1])).sub(eye)).toVar();
      const edge = block(q, [0, 0], [dw, dh], dh).toVar();
      const seen = mix(vec3(0.003, 0.006, 0.005), lamp(1, r).mul(0.05), smoothstep(-0.04, 0.03, q.y).oneMinus()).toVar();
      const dots = q.div(DOT).toVar();
      const spot = floor(dots).add(0.5).toVar();
      const dot = smoothstep(0.36, 0.5, length(fract(dots).sub(0.5))).oneMinus().toVar();
      const line = spot.y.sub(5.5).toVar();
      const tapeAt = vec2(fract(spot.x.add(floor(time.mul(RUNS))).div(TALL * LONG)), line.div(TALL).add(0.5).add(float(SAYS.length - 1).sub(float(mode))).div(SAYS.length));
      const text = smoothstep(0.35, 0.6, texture(tape.texture, tapeAt).r).mul(step(abs(line), TALL / 2)).mul(step(abs(spot.x), 58));
      const column = floor(spot.x.add(48).div(4)).toVar();
      const high = ears.step(clamp(column, 0, BANDS - 1).toInt()).mul(7);
      const bars = step(spot.y.add(11), high.add(0.6)).mul(step(-11.2, spot.y)).mul(step(spot.y, -3)).mul(step(0, column)).mul(step(column, BANDS - 1)).mul(step(0.5, abs(fract(spot.x.add(48).div(4)).sub(0.125))).oneMinus()).mul(step(fract(spot.x.add(48).div(4)), 0.8));
      seen.addAssign(lamp(1, r).mul(dot).mul(max(text, bars).mul(1.35).add(0.02)));
      seen.addAssign(vec3(0.8, 0.9, 1).mul(covers(edge.add(0.004)).mul(smoothstep(0.002, 0.034, q.y)).mul(0.15)));
      return vec4(seen, covers(edge));
    });

    // Coloured glass: buttons, each lit from beneath by a band of its own.
    const jelly = inset(BUTTONS.length, 3, (q, m) => {
      const o = q.div(m.a.x).toVar();
      const far = length(o).toVar();
      const colour = mix(lamp(0, m.a.w), lamp(1, m.a.w), m.a.z);
      const on = ears.step(m.a.y.toInt()).toVar();
      const deep = colour.mul(smoothstep(-1, 0.75, o.y).oneMinus().mul(1.15).add(0.06)).mul(on.mul(1.5).add(0.42));
      const core = colour.mul(exp(length(o.sub(vec2(0, -0.35))).mul(-3.2))).mul(on).mul(1.6);
      const shine = smoothstep(0.52, 0.62, length(o.sub(vec2(0, 0.36)).mul(vec2(0.8, 1.35)))).oneMinus().mul(smoothstep(-0.05, 0.85, o.y)).mul(0.85);
      return vec4(deep.add(core).add(shine).mul(smoothstep(0.82, 1.02, far).oneMinus().mul(0.6).add(0.4)), covers(far.sub(1).mul(m.a.x)));
    });

    // What glows behind the vents: the bass, going from left to right as it ages.
    const vents = inset(1, 3, (q) => {
      const slat = q.x.sub(q.y.mul(0.5)).div(0.0135).toVar();
      const k = clamp(floor(slat), -VENTS[2], VENTS[2] - 1);
      const slot = length(vec2(slat.sub(k).sub(0.5).mul(0.0135), q.y.sub(clamp(q.y, -0.013, 0.013)))).sub(0.0038);
      const v = ears.at(float(0.05), k.add(VENTS[2]).mul(1.6));
      return vec4(mix(lamp(0, 0.6), lamp(1, 0.6), v.pow(3)).mul(v.pow(1.6)).mul(1.4), covers(slot));
    });

    // The track that is on, in the list on the desktop.
    const playing = page.marks(1, { order: 1, colour: () => vec4(sets[1][1], 0.36) });
    const clock = createFigures(page, { inks: [vec3(0), vec3(0), vec3(0)], order: 1, lines: 1, rings: 1, figures: 8 });
    group.add(playing.mesh, clock.meshes[2]);

    // ---- what is printed on the metal --------------------------------------------------------

    function drawLabels(ctx, w, h) {
      ctx.fillStyle = '#f00';
      ctx.translate(w / 2 + at.value.x * h, h / 2 - at.value.y * h);
      ctx.rotate(-Math.atan2(turn.value.y, turn.value.x));
      const s = h * size.value;
      const say = (text, x, y, high, more) => letter(ctx, text, { x: x * s, y: -y * s, size: high * s, face: 'tiny', ...more });
      const each = (tw * 2 - 0.036) / SLIDERS;
      ['50', '90', '150', '250', '400', '700', '1K', '2K', '3K', '6K', '10K', '16K'].forEach((text, i) => say(text, tx - tw + 0.018 + (i + 0.5) * each, ty + th + 0.013, 0.0062, { align: 'centre' }));
    }

    // ---- from frame to frame -------------------------------------------------------------------

    let named = '';
    let skin = 0;
    let shown = '';
    let dropped = 0;
    let since = 0;
    let beatsThen = 0;
    const base = [new Color(), new Color(), new Color()];
    const hsl = {};
    // A lamp's colour from one of the palette's: as bright as a lamp is, whatever it is on.
    const vivid = (from, out) => {
      const top = Math.max(from.r, from.g, from.b);
      if (top < 0.03) out.setRGB(0.9, 0.95, 1);
      else out.copy(from).multiplyScalar(1 / top);
      return out;
    };
    function lampsFor(set, k) {
      set.forEach((made, i) => {
        vivid(base[i], made.value);
        if (!TURNS[k]) return;
        made.value.getHSL(hsl);
        made.value.setHSL((hsl.h + TURNS[k]) % 1, hsl.s, hsl.l);
      });
    }
    function next(ofLamps) {
      modeWas.value = mode.value;
      mode.value = (mode.value + 1) % MODES.length;
      opened.value = 0;
      since = 0;
      beatsThen = c.signals.beats.value;
      if (!ofLamps) return;
      sets[0].forEach((made, i) => made.value.copy(sets[1][i].value));
      skin = (skin + 1) % TURNS.length;
      lampsFor(sets[1], skin);
      spread.value = 0;
    }
    const placeOn = (x, y) => {
      const [k, s] = [turn.value.x, turn.value.y];
      return { x: at.value.x + (x * k - y * s) * size.value, y: at.value.y + (x * s + y * k) * size.value };
    };
    const put = (mark, i, x, y, w, h, a) => mark.set(i, { ...placeOn(x, y), w: w * size.value, h: h * size.value, turn: Math.atan2(turn.value.y, turn.value.x), a });

    function layOut(renderer) {
      const { x, y } = c.resolution.value;
      const aspect = x / y;
      const stands = aspect < LIES_FROM ? UPRIGHT : STANDS;
      const fits = aspect < LIES_FROM ? Math.min(1, aspect / 0.5625) : Math.min(1.12, aspect / SIZED_FOR);
      at.value.set(stands.x * fits, stands.y);
      size.value = stands.size * fits;
      turn.value.set(Math.cos(stands.turn), Math.sin(stands.turn));
      const key = `${x} ${y} ${c.pixelRatio.value}`;
      if (key !== shown) {
        shown = key;
        if (!desk.fit(x, y)) desk.paint();
        if (!labels.fit(x, y)) labels.paint();
        put(window, 0, EYE[0], EYE[1], PANE * 2.02, PANE * 2.02);
        put(tray, 0, tx, ty, tw * 2.02, th * 2.02);
        put(lcd, 0, SCREEN[0], SCREEN[1], SCREEN[2] * 2.02, SCREEN[3] * 2.04);
        put(vents, 0, VENTS[0], VENTS[1], 0.2, 0.04);
        BUTTONS.forEach(([bx, by, wide], i) => put(jelly, i, bx, by, wide * 2.1, wide * 2.1, [wide, i === 5 ? 0 : i * 5, i === 2 ? 1 : 0, Math.hypot(bx - EYE[0], by - EYE[1])]));
        for (const each of [window, tray, lcd, vents]) each.count(1);
        jelly.count(BUTTONS.length);
      }
      const fine = Math.max(1, Math.round(FINE / c.pixelRatio.value));
      if (renderer) body.draw(renderer, x * fine, y * fine, key);
    }

    return [{
      object: group,
      // The metal is left to the first frame: its shaders are still being made when the look is made
      // ready, so nothing would come out, and it is drawn only once at a size.
      ready: () => layOut(),
      frame: ({ dt, renderer, gradient }, ridge) => {
        page.frame();
        ears.update(ridge, dt);
        const changed = c.stops.some((stop, i) => !base[i].equals(stop.value));
        if (changed) {
          c.stops.forEach((stop, i) => base[i].copy(stop.value));
          for (const set of sets) lampsFor(set, skin);
        }
        if (gradient && gradient.name !== named) {
          named = gradient.name;
          shown = '';
        } else if (changed) shown = '';
        layOut(renderer);

        const drop = c.signals.drop.value;
        since += dt * (1 - c.signals.silence.value);
        const { value: beats } = c.signals.beats;
        if (drop > dropped + 0.3) next(true);
        else if (beats < beatsThen) beatsThen = beats;
        else if (beats - beatsThen >= KEPT_BEATS || (since > KEPT_SECONDS && beats === beatsThen)) next(false);
        dropped = drop;
        opened.value = Math.min(9, opened.value + dt * OPENS);
        spread.value = Math.min(9, spread.value + dt * SPREADS);

        const { x, y } = c.resolution.value;
        const half = x / y / 2;
        const row = (mode.value + skin * MODES.length) % TRACKS.length;
        playing.set(0, LIST.row(half, row));
        playing.count(half > 0.6 ? 1 : 0);
        const now = new Date();
        clock.begin(c.pixelRatio.value / y);
        clock.say(`${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`, half - 0.067, -0.4865, 0.0105);
        clock.end();
      },
      dispose: () => {
        for (const each of [page, ears, body, desk, labels, tape, clock]) each.dispose();
      },
    }];
  },
};
