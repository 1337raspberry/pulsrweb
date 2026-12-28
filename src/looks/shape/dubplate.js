// A club-night poster still on the printer's bench. Every bar is a band of the sound, bass
// lowest, a few of them thick blocks and most of them hairlines, shot across the sheet from
// one side or the other to the length of its level on the frame it is heard. How long they
// were a moment ago is printed beside them in cyan, magenta and yellow passes out of
// register, and every hit runs on along its lane and off the far side. The great number is the
// music's tempo, cut into slices by the lanes and each slice knocked aside as its band
// sounds. Behind it all, out of focus, a photograph of a lit window, whose lights are the
// bands again, and along the top the printer's own strip of patches, each as full as its band
// is loud. On a drop the plates slip, and slide back into register.
//
// On a dark sheet the inks are light and add up to white; on paper they are inks, and
// multiply down to black.
import { DataTexture, FloatType, Group, NearestFilter, RGBAFormat } from 'three/webgpu';
import {
  Fn, abs, clamp, dot, exp, float, floor, fract, int, ivec2, length, max, min, mix, mod, screenCoordinate, select, sin, smoothstep, sqrt, step, texture, textureLoad, uniform, vec2, vec3, vec4,
} from 'three/tsl';
import { LANES, createTempo, layLanes } from '../print/dubplate-lanes.js';
import { letter, measure } from '../print/lettering.js';
import { mx_noise_float, mx_worley_noise_vec2 } from '../lib/noise.js';
import { FLAT, createEars, createPage, sheetOf } from '../print/print.js';

// Lengths are in picture heights. The lanes' foot and top on the sheet.
const FOOT = -0.435;
const TOP = 0.315;
// How much of the way across the loudest bar shoots, at the look's own height setting.
const REACH = 0.96;
const OWN_PEAK = 0.6;
// The look's own line width and rows, at which the bars and the runs are as set out here, and
// the least and the most either setting makes of them.
const OWN_WIDTH = 1.25;
const OWN_ROWS = 78;
const LEAST_MOST = [0.4, 1.6];
// How many rows of the past there are to a height as they run off along the lanes, how many
// rows apart the three passes are there, and how many rows late each is on the bars.
const ROWS_A_HEIGHT = 34;
const PASS_APART = 2.4;
const LATE = [3, 7, 12];
// How far out of register the passes lie up and down, as a share of a lane, and the least.
const OFF = 0.17;
const LEAST_OFF = 0.0022;
// How far the plates slip on a beat and on a drop, and which way each goes.
const SLIPS = [0.0035, 0.1];
const WAYS = [[-1, 0.35], [0.25, -0.5], [1, 0.3]];
// How far a slice of the number is knocked aside when its band is loudest.
const KNOCK = 0.17;
// How full the lanes are, as a share of their room, when the number begins to come forward of
// the passes and thin bars that cross it, and when it is wholly in front; and over how many
// seconds it does.
const CROWDED = [0.32, 0.42];
const COMES = 0.35;
// The number: its height, its foot and the width it is set to, as a share of the sheet's.
const NUMBER = { high: 0.5, foot: -0.27, wide: 0.93 };
// The blocks in the thick bars where the inks change places: how wide, and how many rows of the past one steps over.
const BLOCK_WIDE = 0.04;
const BLOCK_ROWS = 2;
// The strip of patches along the top, its foot and top, and the paper under it.
const PATCHES = 30;
const STRIP = [0.432, 0.482];
const STRIP_FOOT = 0.412;
// The lookup from a height on the sheet to its lane.
const FINE = 2048;

// The window in the photograph: its panes across and up, its middle, its size, how much it
// leans away, and how far out of focus it is at its near and its far side.
const PANES = [3, 4];
const WINDOW = { x: 0.44, y: 0.03, w: 0.6, h: 0.88, leans: 0.34 };
const BLUR = [0.012, 0.045];
// The pane the camera was set for, and how much brighter it is than the others.
const BRIGHT = [1, 2];
const BRIGHTER = 1.9;
// The lights further off, thrown quite out of focus: [x, y, how large, its band].
const LIGHTS = [[-0.62, 0.2, 0.06, 0.72], [-0.5, 0.27, 0.042, 0.5], [-0.34, 0.12, 0.075, 0.3], [-0.12, 0.24, 0.05, 0.84], [0.02, 0.05, 0.034, 0.6], [-0.7, -0.03, 0.05, 0.16], [-0.24, -0.1, 0.04, 0.93]];
const INKS = [[0, 1, 1], [1, 0, 1], [1, 1, 0]];

// The poster's line work, `w` by `h` pixels: green is printed in the first ink, blue in the
// second or, on the strip, in black.
function lineWork(ctx, w, h, lanes) {
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'lighter';
  const hair = Math.max(1, h / 982);
  const Y = (y) => h / 2 - y * h;
  const side = h * 0.014;
  const right = w - side;
  const set = (ink, text, x, y, size, more = {}) => {
    ctx.fillStyle = ink;
    return letter(ctx, text, { x, y: Y(y), size: h * size, ...more });
  };
  const [first, second] = ['#0f0', '#00f'];
  const note = (ink, text, x, y, more = {}) => set(ink, text, x, y, 0.0105, { face: 'tight', track: 0.08, ...more });
  const tight = w < h * 1.1;

  const title = tight ? 0.036 : 0.06;
  const titled = set(first, 'SCRY FACE', side, 0.335, title);
  set(second, `${LANES}`, side + titled + h * 0.014, 0.335 + title - 0.022, 0.022);
  if (!tight) {
    const from = side + titled + h * 0.085;
    [[first, 'UNFOUND SYSTEMS ANALYSIS'], [first, 'NO XEINOKS OR PRISMS'], [second, 'FOX AND MALIEL APPEAR UNHARMED'], [first, 'DO NOT INGEST OR OBSERVE']]
      .forEach(([ink, text], i) => note(ink, text, from, 0.3845 - i * 0.0165));
    // The row of small signs.
    for (let i = 0; i < 9; i++) {
      const [x, y, r] = [right - h * (0.012 + i * 0.03), Y(0.365), h * 0.0095];
      ctx.strokeStyle = ctx.fillStyle = i % 4 === 1 ? second : first;
      ctx.lineWidth = hair * 1.5;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.stroke();
      if (i % 3 === 0) { ctx.fillRect(x - r * 1.5, y - hair / 2, r * 3, hair); ctx.fillRect(x - hair / 2, y - r * 1.5, hair, r * 3); }
      if (i % 3 === 1) { ctx.beginPath(); ctx.arc(x, y, r * 0.45, 0, Math.PI * 2); ctx.fill(); }
      if (i % 3 === 2) ctx.fillRect(x - r * 0.35, y - r * 0.6, r * 0.7, r * 1.2);
    }
    note(first, 'REGISTRATION BY EAR', w / 2, -0.4675, { align: 'centre' });
  }
  note(first, 'PLATE 03 OF 03   KEEP FACE DOWN   SUB SIDE UP', side, -0.4675);
  // A bar code that says nothing.
  ctx.fillStyle = first;
  let x = right;
  for (let i = 0; i < 40; i++) {
    const wide = h * [0.0011, 0.0022, 0.0011, 0.0034, 0.0011][(i * 7) % 5];
    x -= wide + h * [0.0011, 0.0022, 0.0016][(i * 5) % 3];
    ctx.fillRect(x, Y(-0.452), wide, h * 0.026);
  }
  // Registration crosses in the margin, where the lanes begin and end.
  for (const [u, v] of [[0.25, FOOT - 0.012], [0.75, FOOT - 0.012], [0.5, TOP + 0.008]]) {
    ctx.fillRect(w * u - h * 0.007, Y(v) - hair / 2, h * 0.014, hair);
    ctx.fillRect(w * u - hair / 2, Y(v) - h * 0.007, hair, h * 0.014);
  }
  // Over the strip of patches, what each is, in black.
  const names = ['C', 'M', 'Y', 'K', 'R'];
  if (!tight) for (let i = 0; i < PATCHES; i++) set(second, `${names[i % 5]} ${[25, 50, 75, 100][i % 4]}%`, ((i + 0.04) * w) / PATCHES, 0.4885, 0.0068, { face: 'tiny' });
  // The number of every block's lane, at the end its bar comes from.
  lanes.forEach((lane, i) => {
    if (!lane.block) return;
    const y = FOOT + (TOP - FOOT) * lane.from;
    set(first, String(i + 1).padStart(2, '0'), lane.side > 0 ? side : right, y - 0.0005, 0.0085, { face: 'tiny', align: lane.side > 0 ? 'left' : 'right' });
  });
  ctx.globalCompositeOperation = 'source-over';
}

// The great number, set to fill the sheet it is drawn on: its letters are widened to fit, and
// not their strokes.
function numberOn(ctx, w, h, text) {
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#fff';
  const set = { face: 'wide', weight: 0.2 };
  let stretch = 1;
  for (let i = 0; i < 4; i++) stretch *= (w / h) / measure(text, { ...set, stretch, size: 1 });
  letter(ctx, text, { ...set, stretch, x: 0, y: h, size: h });
}

export default {
  name: 'dubplate',
  ridge: false,
  page: true,
  layout: FLAT,
  place: ({ along, height }) => vec3(along, height, 0),
  extras(c) {
    const group = new Group();
    const page = createPage(c);
    const ears = createEars(LANES, { keeps: 128 });
    const lanes = layLanes();
    const line = (d) => clamp(d.div(page.px).negate().add(0.5), 0, 1);
    const reaches = uniform(1);
    const thick = uniform(1);
    const crowded = uniform(1);
    const forward = uniform(0);
    const slip = uniform(0);
    const paper = c.light;
    const [blue, red, white] = c.stops;

    // ---- the lanes -----------------------------------------------------------------------
    // Two texels a lane: its middle, half its bar, its side and its ink, then half its room
    // and whether it is a block. And every height's lane, by number.
    const tall = TOP - FOOT;
    const laneData = new Float32Array(LANES * 8);
    lanes.forEach((lane, i) => laneData.set([FOOT + lane.middle * tall, lane.half * tall, lane.side, lane.ink, ((lane.to - lane.from) / 2) * tall, lane.block ? 1 : 0, 0, 0], i * 8));
    const laneTexture = new DataTexture(laneData, 2, LANES, RGBAFormat, FloatType);
    const whose = new Float32Array(FINE * 4);
    for (let i = 0; i < FINE; i++) whose[i * 4] = Math.max(lanes.findIndex((lane) => (i + 0.5) / FINE < lane.to), 0);
    const whoseTexture = new DataTexture(whose, 1, FINE, RGBAFormat, FloatType);
    for (const each of [laneTexture, whoseTexture]) {
      each.minFilter = each.magFilter = NearestFilter;
      each.needsUpdate = true;
    }
    const laneAt = (y) => int(textureLoad(whoseTexture, ivec2(0, int(clamp(y.sub(FOOT).div(tall).mul(FINE), 0, FINE - 1)))).x.add(0.5));

    // ---- the lettering ---------------------------------------------------------------------
    const type = sheetOf((ctx, w, h) => lineWork(ctx, w, h, lanes), { mipmaps: false });
    const typeAt = texture(type.texture);
    const printed = (p) => typeAt.sample(vec2(p.x.div(page.aspect).add(0.5), p.y.add(0.5)));
    let figure = '000';
    const number = sheetOf((ctx, w, h) => numberOn(ctx, w, h, figure), { mipmaps: false });
    const numberAt = texture(number.texture);
    // How much of the number covers a point, its slices where their bands have knocked them.
    const sliced = (p) => {
      const lane = laneAt(p.y).toVar();
      const side = textureLoad(laneTexture, ivec2(0, lane)).z;
      const inLanes = step(FOOT, p.y).mul(step(p.y, TOP));
      const x = p.x.sub(side.mul(ears.step(lane).pow(1.6)).mul(KNOCK).mul(inLanes));
      const at = vec2(x.div(page.aspect.mul(NUMBER.wide)).add(0.5), p.y.sub(NUMBER.foot).div(NUMBER.high)).toVar();
      const inside = step(0, at.x).mul(step(at.x, 1)).mul(step(0, at.y)).mul(step(at.y, 1));
      return numberAt.sample(at).x.mul(inside);
    };

    // Whether a point is in the band the number stands in.
    const numbered = (p) => step(NUMBER.foot, p.y).mul(step(p.y, NUMBER.foot + NUMBER.high));

    // ---- the photograph --------------------------------------------------------------------
    // How much light there is at a point, in three parts: the window and the lights, what they
    // spill, and the wall they fall on.
    const photograph = Fn(([p]) => {
      const flat = p.sub(vec2(WINDOW.x, WINDOW.y)).toVar();
      // The wall the window is in leans away to the left.
      const q = vec2(flat.x.mul(flat.x.mul(0.35).oneMinus()), flat.y.mul(flat.x.mul(-WINDOW.leans).add(1))).toVar();
      const blur = mix(BLUR[1], BLUR[0], smoothstep(-0.35, 0.3, flat.x)).toVar();
      const size = [WINDOW.w / PANES[0], WINDOW.h / PANES[1]];
      let panes = float(0);
      let glow = float(0);
      for (let i = 0; i < PANES[0]; i++) {
        for (let j = 0; j < PANES[1]; j++) {
          const bright = i === BRIGHT[0] && j === BRIGHT[1];
          const loud = bright ? c.signals.level.mul(0.75).add(0.3) : ears.heard(((j * PANES[0] + i) * 0.618 + 0.1) % 1).pow(1.5).mul(0.7).add(0.035);
          const strong = loud.mul(bright ? BRIGHTER : 1).toVar();
          const off = abs(q.sub(vec2((i + 0.5 - PANES[0] / 2) * size[0], (j + 0.5 - PANES[1] / 2) * size[1])));
          const past = off.sub(vec2(size[0] / 2 - 0.014, size[1] / 2 - 0.014)).toVar();
          const open = smoothstep(blur.negate(), blur, past).oneMinus();
          panes = panes.add(open.x.mul(open.y).mul(strong));
          glow = glow.add(exp(length(max(past, 0)).mul(-6.5)).mul(strong).mul(0.14));
        }
      }
      // A light out of focus is a disc as sharp as the lens's own edge, a little brighter there.
      let discs = float(0);
      LIGHTS.forEach(([x, y, r, band], i) => {
        const d = length(p.sub(vec2(x, y)).sub(vec2(sin(c.time.mul(0.11 + i * 0.013).add(i)).mul(0.012), 0)));
        const disc = smoothstep(r - 0.006, r + 0.006, d).oneMinus();
        discs = discs.add(disc.mul(smoothstep(r * 0.6, r, d).mul(0.5).add(0.5)).mul(ears.heard(band).pow(1.3).mul(0.75).add(0.05)));
        glow = glow.add(exp(d.mul(-7)).mul(ears.heard(band)).mul(0.07));
      });
      // The wall, wet, its cells catching the light.
      const wander = vec2(mx_noise_float(p.mul(3)), mx_noise_float(p.mul(3).add(9))).mul(0.06);
      const cells = mx_worley_noise_vec2(p.add(wander).mul(vec2(17, 23)).add(vec2(c.time.mul(0.02), 0)));
      const near = smoothstep(-0.44, 0.12, p.y.add(mx_noise_float(p.mul(2.2)).mul(0.3)).add(p.x.mul(0.14))).oneMinus().toVar();
      const skin = smoothstep(0.02, mix(0.9, 0.35, near), sqrt(cells.y).sub(sqrt(cells.x))).mul(smoothstep(0, 0.75, sqrt(cells.x)).oneMinus().mul(0.8).add(0.2));
      return vec4(panes, glow, skin.mul(near), discs);
    });
    const grain = Fn(([at]) => fract(sin(dot(floor(at), vec2(12.9898, 78.233)).mod(3.14159)).mul(43758.5453)).sub(0.5));

    group.add(page.sheet((p) => {
      const lit = photograph(p.add(page.slide.mul(-0.1))).toVar();
      const [panes, glow, wall, discs] = [lit.x, lit.y, lit.z, lit.w];
      const cloud = smoothstep(-0.35, 0.7, mx_noise_float(p.mul(vec2(0.9, 3.5)).add(vec2(3, 0)))).toVar();
      const speck = grain(screenCoordinate.div(c.pixelRatio)).toVar();

      // In the dark: a night photograph, blue going to violet in its shadows and to white in its lights.
      // In another colour it keeps to that one, deeper and paler.
      const isBlue = smoothstep(0.1, 0.5, blue.z.sub(max(blue.x, blue.y))).toVar();
      const cold = mix(mix(blue, vec3(1), 0.4), mix(blue, vec3(0.25, 0.85, 1), 0.55), isBlue).toVar();
      const dusk = mix(blue.mul(0.8), mix(blue, vec3(0.5, 0.05, 0.9), 0.5), isBlue);
      const night = c.background.add(dusk.mul(cloud.mul(0.09).add(0.015))).add(blue.mul(glow.mul(1.15)))
        .add(mix(blue, cold, 0.7).mul(wall).mul(glow.mul(2.2).add(0.1)))
        .add(cold.mul(panes.min(1.2)).mul(cloud.mul(0.4).add(0.5))).add(mix(cold, vec3(1), 0.6).mul(max(panes.sub(1), 0)).mul(0.55))
        .add(mix(cold, white, 0.35).mul(discs).mul(0.55)).toVar();
      const edges = smoothstep(0.35, 1.05, length(p.mul(vec2(0.8, 1)))).mul(0.55).oneMinus();
      const screen = abs(fract(p.y.div(page.px).div(4)).sub(0.5)).mul(2);
      const dark = night.mul(edges).mul(speck.mul(0.36).add(1)).mul(screen.mul(0.3).add(0.78)).add(speck.mul(0.006)).max(0);

      // On paper: the same photograph in one ink, its lights the darkest, screened into dots.
      const tone = clamp(panes.mul(0.42).add(glow.mul(0.32)).add(wall.mul(glow.mul(0.9).add(0.16))).add(discs.mul(0.35)).add(cloud.mul(0.05)).add(speck.mul(0.05)), 0, 0.92);
      const turned = vec2(p.x.add(p.y), p.y.sub(p.x)).mul(Math.SQRT1_2 / 0.0068);
      const dot45 = length(fract(turned).sub(0.5));
      const soft = page.px.div(0.0068);
      const dots = smoothstep(soft.negate(), soft, sqrt(tone.div(Math.PI)).mul(1.18).sub(dot45));
      const day = c.background.mul(mix(vec3(1), blue, dots.mul(0.8)));

      // The number, a plate for each ink: a red film where they fall together.
      const plates = vec3(...WAYS.map(([x, y]) => sliced(p.add(vec2(x, y).mul(slip))))).toVar();
      const all = min(plates.x, min(plates.y, plates.z)).toVar();
      const bright = max(night.x, max(night.y, night.z));
      const film = mix(red.mul(bright.mul(0.85).add(0.5)), mix(red, white, 0.75), smoothstep(0.6, 1.5, bright).mul(0.8)).mul(speck.mul(0.16).add(1));
      let apart = vec3(0);
      let laid = vec3(1);
      INKS.forEach((ink, j) => {
        const covers = [plates.x, plates.y, plates.z][j].mul(all.oneMinus());
        apart = apart.add(vec3(...ink).mul(covers));
        laid = laid.mul(mix(vec3(1), vec3(...ink), covers));
      });
      const onDark = mix(dark.add(min(apart, 1).mul(0.8)), film, all);
      const onPaper = mix(day.mul(laid), day.mul(red), all);
      return mix(onDark, onPaper, paper);
    }));

    // ---- the bars --------------------------------------------------------------------------
    // Light on a dark sheet, so the passes add up over what is below. On paper they multiply,
    // with one another and with the red of the number under them, all worked out here because
    // the sheet itself is laid on as an opaque colour.
    const bars = (p) => {
      const lane = laneAt(p.y).toVar();
      const [a, b] = [0, 1].map((k) => textureLoad(laneTexture, ivec2(k, lane)).toVar());
      const [side, room] = [a.z, b.x];
      // However thick, a bar keeps to its lane.
      const half = min(a.y.mul(thick), room).toVar();
      const band = float(lane).add(0.5).div(LANES).toVar();
      const from = p.y.sub(a.x).toVar();
      // How far along its lane from where the bar springs.
      const along = p.x.mul(side).add(page.aspect.mul(0.5)).toVar();
      const full = page.aspect.mul(REACH).mul(reaches).toVar();
      const inside = step(FOOT, p.y).mul(step(p.y, TOP)).toVar();
      const solid = line(max(along.sub(ears.step(lane).mul(full)), abs(from).sub(max(half, page.px.mul(0.5))))).mul(inside).toVar();

      const out = max(room.mul(OFF * 2), LEAST_OFF);
      const covers = LATE.map((late, j) => {
        const off = from.sub(out.mul(j - 1)).sub(slip.mul(WAYS[j][1] * 0.25));
        const was = ears.stepAt(lane, float(late));
        const tail = line(max(along.sub(was.mul(full)).sub(0.012 * (j + 1)), abs(off).sub(max(half.mul(0.42), page.px.mul(0.5)))));
        const then = ears.stepAt(lane, max(along.mul(crowded).mul(ROWS_A_HEIGHT).add((j - 1) * PASS_APART), 0)).toVar();
        const run = line(abs(off).sub(then.pow(1.5).mul(min(room.mul(0.62), 0.0085)))).mul(step(0.07, then));
        return max(tail, run).mul(inside).toVar();
      });

      // Blocks where the two inks change places: what was loud a moment ago, in steps.
      const block = floor(along.div(BLOCK_WIDE)).toVar();
      const heard = ears.stepAt(lane, block.mul(BLOCK_ROWS).add(1));
      const swapped = step(0.45, heard).mul(b.y).mul(step(0.5, mod(block, 2))).mul(step(0.5, forward.mul(numbered(p))).oneMinus());
      // They change places over the number too, so that it reads through the bars.
      const under = sliced(p).toVar();
      // On a crowded sheet the number stands in front of all but the blocks.
      const clear = under.mul(forward).oneMinus().toVar();
      const over = step(0.5, under);
      const ink = mod(a.w.add(swapped).add(over), 2);
      return { solid: solid.mul(mix(clear, 1, b.y)), covers: covers.map((each) => each.mul(clear)), ink, under };
    };
    const add = (covers) => min(INKS.reduce((sum, ink, j) => sum.add(vec3(...ink).mul(covers[j])), vec3(0)), 1);
    const multiply = (covers) => INKS.reduce((all, ink, j) => all.mul(mix(vec3(1), vec3(...ink), covers[j])), vec3(1));
    group.add(page.sheet((p) => {
      const { solid, covers, ink, under } = bars(p);
      const passes = add(covers);
      const there = max(passes.x, max(passes.y, passes.z));
      const inked = mix(white, red, ink);
      const onPaper = mix(multiply(covers).mul(mix(vec3(1), red, under)), inked, solid);
      const onDark = mix(passes, inked, solid);
      return vec4(mix(onDark, onPaper.mul(c.background), paper), max(there, solid));
    }, { order: 2, transparent: true }));

    // ---- the lettering and the strip ---------------------------------------------------------
    group.add(page.sheet((p) => {
      const inks = printed(p).toVar();
      return vec4(mix(mix(white, c.ink, paper), red, step(inks.y, inks.z)), max(inks.y, inks.z).mul(step(p.y, STRIP_FOOT)));
    }, { order: 4, transparent: true }));
    group.add(page.sheet((p) => {
      const across = p.x.div(page.aspect).add(0.5).mul(PATCHES).toVar();
      const n = floor(across);
      const loud = ears.heard(n.add(0.5).div(PATCHES));
      const which = n.mod(5);
      const ink = select(which.lessThan(0.5), vec3(0, 0.65, 0.95), select(which.lessThan(1.5), vec3(0.95, 0, 0.4), select(which.lessThan(2.5), vec3(1, 0.88, 0), select(which.lessThan(3.5), vec3(0.02), red))));
      const up = p.y.sub(STRIP[0]).div(STRIP[1] - STRIP[0]);
      const patch = step(0, up).mul(step(up, 1)).mul(step(0.04, fract(across))).mul(step(fract(across), 0.96));
      const tint = mix(vec3(1), ink, step(up, loud).mul(0.85).add(0.15));
      return vec4(mix(mix(vec3(0.95), tint, patch), vec3(0.02), printed(p).z), step(STRIP_FOOT, p.y));
    }, { order: 3, transparent: true }));

    // ---- from frame to frame -------------------------------------------------------------
    const tempo = createTempo();
    let measured = null;
    let beats = null;
    return [{
      object: group,
      frame: ({ dt, seconds, shared }, ridge) => {
        page.frame();
        ears.update(ridge, dt);
        const { beat, drop } = c.signals;
        slip.value = beat.value * SLIPS[0] + drop.value ** 2 * SLIPS[1];
        const share = (value, own) => Math.min(Math.max(value / own, LEAST_MOST[0]), LEAST_MOST[1]);
        reaches.value = Math.min(c.u.peak.value / OWN_PEAK, LEAST_MOST[1]);
        thick.value = share(c.u.lineWidth.value, OWN_WIDTH);
        crowded.value = share(c.u.rows.value, OWN_ROWS);
        const full = lanes.reduce((sum, lane, i) => sum + Math.min(ears.now[i], 1) * (lane.to - lane.from), 0);
        const wanted = Math.min(Math.max((full - CROWDED[0]) / (CROWDED[1] - CROWDED[0]), 0), 1);
        forward.value += (wanted - forward.value) * (1 - Math.exp(-dt / COMES));
        const counted = c.signals.beats.value;
        if (beats !== null && counted !== beats) measured = tempo.beat(seconds);
        beats = counted;
        // The tempo tapped or measured; until there is one, the beats are counted.
        const found = shared.measured.tempo() || measured;
        const now = String(Math.round(found ?? counted) % 1000).padStart(3, '0');
        const [w, h] = [c.resolution.value.x, c.resolution.value.y];
        type.fit(w, h);
        if (now !== figure) {
          figure = now;
          number.paint();
        }
        number.fit(w * NUMBER.wide, h * NUMBER.high);
      },
      dispose: () => {
        page.dispose();
        ears.dispose();
        type.dispose();
        number.dispose();
        laneTexture.dispose();
        whoseTexture.dispose();
      },
    }];
  },
};
