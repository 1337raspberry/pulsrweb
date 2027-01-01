// Chrome tentacles bursting from a mass of fused metal over a ground of grids, hairlines and
// small type: smooth ones, ribbed ones, jointed ones, some that part in two, one so near the
// lens that it is a blur. Each is a band. What is heard swells it at the root at once, and the
// swelling runs down it and off the picture, with the whole spectrum mirrored along its flank;
// behind, the same sound goes out as rings of broken hairlines, and in a panel it is a chart.
import { Group, Vector3 } from 'three/webgpu';
import {
  Fn, abs, atan, cameraProjectionMatrix, cameraViewMatrix, clamp, exp, float, floor, fract, length, max, min, mix, positionGeometry, smoothstep, step, texture, uniform, uv, vec2, vec3, vec4,
} from 'three/tsl';
import { FLAT, createEars, createPage, sheetOf } from '../print/print.js';
import { HOSE, JOINT, LIVE, createTubes } from '../print/metal-tubes.js';
import { createHub } from '../print/metal-hub.js';
import { metalOf } from '../print/metal-shine.js';
import { createFigures } from '../print/metal-figures.js';
import { cut, pen } from '../print/metal-hud.js';
import { randomFrom } from '../lib/random.js';
import { letter, measure as measureOf } from '../print/lettering.js';
import { DECALS, createDecals } from '../print/decals.js';

const BANDS = 24;
const KEEPS = 200;
// How far the eye stands from the page, in units, when ten units of it fill the picture's
// height through 60 degrees, which is the lens the picture is composed for.
const EYE = 5 / Math.tan(Math.PI / 6);
// The picture's width over its height it is composed for.
const COMPOSED = 1.54;
// The middle of the mass: in heights on the picture, and its depth in units.
const HUB = [-0.2, 0.055, -0.4];
// A point given by where it falls on the picture (in heights) and its depth (in units).
const placed = ([x, y, z]) => new Vector3(x * 10 * ((EYE - z) / EYE), y * 10 * ((EYE - z) / EYE), z);

// The great tubes: the places each goes through after the hub, how thick it is at the root and
// at the end (units), its band and what is turned into it.
const GREAT = [
  { name: 'A', band: 0, thick: [0.24, 0.44], round: 60, through: [[-0.06, 0.25, 0.7], [0.16, 0.31, 2.2], [0.42, 0.14, 4.2], [0.62, -0.26, 5.8], [0.74, -0.95, 6.4]], cuffs: [2.3] },
  { name: 'B', band: 1, thick: [0.21, 0.32], round: 52, through: [[-0.3, -0.09, 0.8], [-0.45, -0.28, 2.6], [-0.53, -0.62, 4.6], [-0.5, -1.2, 5.4]], sort: JOINT, from: 2.2, to: 14, pitch: 0.78, depth: 0.34 },
  { name: 'C', band: 3, thick: [0.18, 0.28], round: 48, through: [[-0.32, 0.17, 0.7], [-0.52, 0.27, 2.4], [-0.85, 0.2, 4.2], [-1.3, 0.05, 5]], cuffs: [2.1, 6.2] },
  { name: 'D', band: 4, thick: [0.19, 0.25], round: 44, through: [[-0.15, -0.1, 0.8], [-0.02, -0.28, 2], [0.0, -0.62, 3.4], [-0.04, -1, 4.2]], sort: HOSE, from: 2.0, to: 12, pitch: 0.15, depth: 0.3, cuffs: [1.95] },
  { name: 'E', band: 6, thick: [0.17, 0.22], round: 44, seed: 4, still: 4.6, through: [[-0.03, 0.04, 0.6], [0.18, -0.045, 1.5], [0.36, -0.1, 2], [0.62, 0.02, 2.4], [1.0, 0.3, 2.8]], cuffs: [2.0, 4.1] },
  { name: 'E', band: 8, thick: [0.17, 0.2], round: 44, seed: 4, still: 4.6, twin: { band: 6, at: 4.4 }, through: [[-0.03, 0.04, 0.6], [0.18, -0.045, 1.5], [0.36, -0.14, 2.3], [0.66, -0.16, 3.4], [1.1, -0.02, 4.4]] },
  { name: 'F', band: 9, thick: [0.15, 0.2], round: 40, through: [[-0.22, 0.24, -0.2], [-0.16, 0.5, 0.4], [-0.02, 0.95, 1.2]], sort: HOSE, from: 1.9, to: 9, pitch: 0.12, depth: 0.26 },
  { name: 'G', band: 11, thick: [0.13, 0.17], round: 40, through: [[-0.4, 0.03, -0.6], [-0.7, 0.07, -0.4], [-1.2, -0.03, 0.4]], sort: JOINT, from: 1.9, to: 11, pitch: 0.55, depth: 0.3 },
  { name: 'H', band: 13, thick: [0.11, 0.11], round: 36, through: [[-0.16, -0.14, 0.4], [0.06, -0.31, 1.1], [0.24, -0.2, 1.2], [0.18, 0.02, -0.6], [0.36, 0.26, -2.6], [0.74, 0.56, -3.6]] },
  { name: 'I', band: 15, thick: [0.12, 0.11], round: 36, sways: 0.2, tip: 0.8, through: [[-0.28, 0.17, 0.9], [-0.36, 0.32, 1.9], [-0.33, 0.42, 2.9]] },
  { name: 'J', band: 17, thick: [0.11, 0.1], round: 36, sways: 0.2, tip: 0.8, through: [[-0.12, 0.13, 1], [0.02, 0.16, 2.2], [0.1, 0.1, 3.3]] },
  { name: 'K', band: 19, thick: [0.1, 0.1], round: 36, sways: 0.2, tip: 0.8, through: [[-0.3, -0.0, 1], [-0.41, -0.06, 2.3], [-0.5, -0.03, 3.2]] },
  { name: 'L', band: 10, thick: [0.1, 0.13], round: 32, still: 3, seed: 12, through: [[-0.08, 0.15, -0.8], [0.12, 0.38, -1.6], [0.4, 0.7, -1]] },
  { name: 'L', band: 12, thick: [0.1, 0.1], round: 32, still: 3, seed: 12, twin: { band: 10, at: 3.4 }, through: [[-0.08, 0.15, -0.8], [0.12, 0.35, -1.7], [0.44, 0.44, -2.4], [0.95, 0.4, -2]] },
  { name: 'M', band: 16, thick: [0.1, 0.14], round: 32, through: [[-0.27, -0.12, -0.6], [-0.2, -0.38, -0.9], [-0.28, -0.8, 0]] },
  { name: 'N', band: 21, thick: [0.08, 0.13], round: 32, through: [[-0.06, 0.02, -1], [0.22, 0.08, -2.2], [0.62, 0.3, -2.6], [1.1, 0.46, -1]] },
];
// Tubes that are only there for a moment after a drop, each so many seconds after the first.
const SPROUTS = [
  [[-0.1, 0.2, 1.2], [0.06, 0.42, 3], [0.36, 0.66, 5]], [[-0.36, 0.12, 1.2], [-0.6, 0.02, 3.2], [-0.9, -0.3, 5]], [[-0.08, -0.06, 1.4], [0.2, -0.24, 3.4], [0.34, -0.66, 5.4]],
  [[-0.3, 0.26, 0.9], [-0.44, 0.5, 2.2], [-0.5, 0.9, 3.6]], [[-0.24, -0.16, 1.2], [-0.26, -0.44, 3.2], [-0.16, -0.95, 4.8]], [[-0.02, 0.1, 1.2], [0.3, 0.16, 2.8], [0.8, 0.02, 4.6]],
];
// The decals on the great tubes: which tube, how far along it starts and how long it is (in
// units), and how much of the way round it goes (radians).
const PRINTS = [
  { name: 'highbass', tube: 0, s: 6.6, long: 1.7, round: 1.15 },
  { name: 'keepclear', tube: 1, s: 3.2, long: 0.6, round: 0.52 },
  { name: 'nostep', tube: 2, s: 2.7, long: 0.75, round: 1.25, turned: true },
  { name: 'hazard', tube: 4, s: 3.0, long: 0.9, round: 0.7 },
];
// One so close to the lens that it is out of focus, across the corner; the sound in it is as
// old as if it had come from the hub round behind the eye.
const NEAREST = { points: [[-1.05, -0.02, 6.6], [-0.78, 0.26, 7], [-0.46, 0.49, 7.05], [0.05, 0.72, 6.6]], thick: [0.2, 0.22], band: 2, round: 56, ahead: 6 };
// Fine ones behind, by chance: from the hub, or from a second one deeper in.
const FINE = 36;
const DEEPER = [0.44, -0.24, -7];

// Units from the hub to where a tube leaves the mass, which is where its root is measured.
const ROOT = 1.15;
// The mass's ball, in units, with nothing playing and how much a kick adds; how far a drop
// clenches it before it is let go, and how quickly (seconds).
const BALL = [0.72, 0.36];
const CLENCH = 0.55;
const CLENCHED = 0.13;

// How far ahead of a beat's own signal the bulge it makes is by then, in units.
const LEADS = 1.05;

// The word across the corner, by the name of the palette's entry.
const WORDS = { sodium: 'SLOW PULL', verdigris: 'DEEP END', copybook: 'COLD PRESS', slime: 'SIDE EFFECT' };
const WORD = 'TENDRILS';

// The panel: its corner and size in heights, its depth in units, and its squares each way.
const PANEL = { x: 0.13, y: 0.325, w: 0.52, h: 0.4, z: 0.35 };
const SQUARES = 44;
// The most of any one of red, green and blue in the ground's own ink.
const DIMMEST = 0.26;
// How far a ring of hairlines is from the next, and how far one goes out in a row's time.
const RING = 0.0135;
const RING_ROW = 0.0068;

function fine() {
  const random = randomFrom(41);
  return Array.from({ length: FINE }, (_, i) => {
    const far = i % 2;
    const from = far ? DEEPER : HUB;
    const angle = (i / FINE) * Math.PI * 2 * 5 + random() * 0.8;
    const bend = (random() - 0.5) * 2.4;
    const z = far ? -7 : -1.2 - random() * 2;
    const reach = [0.16, 0.42, 1.15].map((r, k) => {
      const a = angle + bend * [0, 0.45, 1][k];
      return [from[0] + Math.cos(a) * r, from[1] + Math.sin(a) * r * 0.85, z + (random() - 0.5) * 1.5 * k];
    });
    const thin = far ? 0.075 : 0.022;
    return { band: 2 + ((i * 5) % 22), thick: [thin, thin * (0.7 + random())], round: far ? 14 : 8, sways: 0.6, fine: true, points: [from, ...reach].map(placed) };
  });
}
// A great tube sets out straight, so that it leaves the mass where the mass expects it.
function rooted(through) {
  const from = placed(HUB);
  const rest = through.map(placed);
  const way = rest[0].clone().sub(from).normalize();
  const straight = [0.5, 1, 1.5].map((s) => from.clone().addScaledVector(way, s));
  if (rest[0].distanceTo(from) < 2.1) rest.shift();
  return [from, ...straight, ...rest];
}

export default {
  name: 'tendrils',
  says: {
    'HIGH BASS': 'BIOLOGICAL',
    'KEEP LOOSE CLOTHING, LONG HAIR AND SMALL ORNAMENTS CLEAR OF THE SUB WHILE IT IS TURNING.': 'UNCLEAR MENISCUS MUST BE MAINTAINED BEFORE ORBITAL ENTRY',
  },
  ridge: false,
  page: true,
  layout: FLAT,
  // It fills an upright screen as it is.
  stays: true,
  place: ({ along, height }) => vec3(along, height, 0),
  extras(c) {
    const group = new Group();
    const page = createPage(c);
    const ears = createEars(BANDS, { keeps: KEEPS });
    const { stops, background, light, ink: lettering } = c;
    const narrow = uniform(1);

    // ---- the metal -------------------------------------------------------------------------

    // One ink from black through the palette's colours to white; on a light palette silver,
    // from a thin dark edge to white, with the palette's colour in between.
    const ramp = (v) => {
      const x = clamp(v, 0, 2.6).toVar();
      const low = mix(background.mul(0.12), stops[0], smoothstep(0.02, 0.4, x));
      const mid = mix(low, stops[1], smoothstep(0.24, 0.74, x));
      const high = mix(mid, stops[2], smoothstep(0.66, 1.05, x));
      const dark = mix(high, vec3(1.7), smoothstep(1.05, 2.1, x));
      const grey = mix(vec3(0.012), vec3(0.34), smoothstep(0, 0.2, x));
      const silver = mix(mix(grey, stops[1], smoothstep(0.02, 0.22, x).mul(smoothstep(0.25, 0.55, x).oneMinus()).mul(0.45)), vec3(0.98), smoothstep(0.18, 0.75, x));
      return mix(dark, silver, light);
    };
    // The cold light on the rims: what the palette's own colour lacks, made pale.
    const most = max(stops[1].x, max(stops[1].y, stops[1].z));
    const cold = mix(vec3(1), most.sub(stops[1]).div(max(most, 0.05)), 0.62).mul(vec3(0.72, 0.9, 1)).mul(mix(1.05, 0.9, light));
    const glow = mix(mix(stops[1], stops[2], 0.6), stops[1], light);
    const metal = metalOf(c, { ears, ramp, cold, glow });

    const sprouts = SPROUTS.map((through, i) => ({ name: '', band: [0, 5, 2, 9, 1, 7][i], thick: [0.13, 0.26], round: 32, shoots: 0.1 + i * 0.035, through }));
    const great = [...GREAT, ...sprouts].map((tube) => ({ ...tube, points: rooted(tube.through) }));
    const labels = createDecals({ names: PRINTS.map(({ name }) => name), size: 1024 });
    const paint = mix(mix(stops[2], vec3(1), 0.35), mix(stops[2], vec3(0), 0.3), light);
    const tubes = createTubes(c, [...great, ...fine()], { ears, metal, sheet: labels.texture, ink: paint, prints: PRINTS.map((print) => ({ ...print, rect: labels.rect(print.name) })) });
    const nearest = createTubes(c, [{ ...NEAREST, points: NEAREST.points.map(placed) }], { ears, metal, blurred: true });
    // The roots two tubes share are one.
    const roots = great.map((tube, i) => i).filter((i) => !great[i].twin);
    const hub = createHub({ roots: roots.map(() => new Vector3(0, 0, 1)), middle: placed(HUB), metal });
    tubes.cast.renderOrder = 1;
    tubes.mesh.renderOrder = 2;
    hub.mesh.renderOrder = 2;
    nearest.mesh.renderOrder = 8;
    group.add(tubes.cast, tubes.mesh, hub.mesh, nearest.mesh);

    // ---- the ground ----------------------------------------------------------------------

    const middle = vec2(narrow.mul(HUB[0]), HUB[1]);
    // The ground's own ink stays dim whatever the palette's first colour is.
    const dim = stops[0].mul(min(float(DIMMEST).div(max(stops[0].x, max(stops[0].y, stops[0].z)).max(0.01)), 1));
    const line = mix(dim.mul(3), stops[1], 0.5);
    const behind = sheetOf(drawBehind);
    group.add(page.sheet((p) => Fn(() => {
      const ink = texture(behind.texture, vec2(p.x.div(page.aspect), p.y).add(0.5)).toVar();
      const off = p.sub(middle).toVar();
      const r = length(off).toVar();
      // Rings of broken hairlines, each ring a moment and each arc of it a band: they set out
      // from the hub with the sound and are as strong as it was.
      const ring = r.sub(0.07).div(RING).toVar();
      const back = floor(ring).add(0.5).mul(RING / RING_ROW).max(0);
      const turn = atan(off.y, off.x).div(Math.PI * 2).add(0.5).toVar();
      const sector = floor(turn.mul(BANDS * 3));
      const band = fract(sector.mul(7 / BANDS)).mul(BANDS).add(0.5);
      const heard = smoothstep(0.3, 0.9, ears.stepAt(band.toInt(), back)).toVar();
      const w = page.px.mul(heard.mul(0.9).add(0.6));
      const hair = smoothstep(w.mul(0.5), w.mul(1.5), abs(fract(ring).sub(0.5)).mul(RING)).oneMinus();
      const arcs = hair.mul(step(0.03, fract(turn.mul(BANDS * 3)))).mul(heard).mul(exp(r.mul(-1.9))).mul(step(0.5, ring));
      const spill = ears.at(float(0.06), r.div(RING_ROW)).mul(exp(r.mul(-4))).toVar();
      const dark = mix(background, dim, clamp(exp(r.mul(-2.6)).mul(0.14).add(spill.mul(0.42)), 0, 1))
        .add(line.mul(ink.r.mul(0.14))).add(dim.mul(ink.g.mul(0.26))).add(line.mul(ink.b.mul(0.6))).add(mix(stops[1], stops[2], heard.mul(0.6)).mul(arcs));
      // On paper: a white haze, clearest round the hub, with the same marks in ink.
      const haze = mix(background, vec3(1), exp(r.mul(-3)).mul(0.8)).sub(stops[0].oneMinus().mul(spill.mul(0.1)));
      const paper = mix(mix(haze, stops[0], ink.r.mul(0.2).add(ink.g.mul(0.12))), stops[1], max(ink.b.mul(0.7), arcs));
      return mix(dark, paper, light);
    })(), { order: 0, depth: 1.5 }));

    // ---- the panel the tubes run through ---------------------------------------------------

    // It stands in the space of the tubes, so that those behind show through it and those in
    // front pass over it.
    const mid = sheetOf(drawMid);
    const panel = page.sheet(() => Fn(() => {
      const at = uv();
      const ink = texture(mid.texture, at).toVar();
      const q = vec2(at.x.sub(0.5).mul(page.aspect).div(narrow), at.y.sub(0.5));
      // It is a chart: each square is a band at a moment, the newest to the left.
      const cell = vec2(q.x.sub(PANEL.x + 0.02).div(PANEL.w - 0.04).mul(SQUARES), q.y.sub(PANEL.y - PANEL.h + 0.055).div(PANEL.h - 0.1).mul(BANDS)).toVar();
      const inside = step(0, cell.x).mul(step(cell.x, SQUARES)).mul(step(0, cell.y)).mul(step(cell.y, BANDS));
      const level = ears.stepAt(clamp(floor(cell.y), 0, BANDS - 1).toInt(), floor(cell.x).mul(2)).toVar();
      const within = abs(fract(cell).sub(0.5));
      const half = smoothstep(0.15, 0.95, level).mul(0.42);
      const lit = step(within.x, half).mul(step(within.y, half)).mul(inside).mul(smoothstep(0.12, 0.3, level)).toVar();
      const lines = max(max(ink.r.mul(0.8), ink.b), lit);
      const shade = mix(mix(stops[0], stops[1], 0.3), mix(stops[1], stops[2], max(ink.b, lit.mul(level))), lines);
      return vec4(shade, clamp(ink.g.mul(mix(0.42, 0.16, light)).add(lines), 0, 1));
    })(), { order: 5, transparent: true, material: { depthTest: true } });
    const flat = positionGeometry.xy;
    const spread = (5 / EYE) * (EYE - PANEL.z);
    panel.material.vertexNode = cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(flat.x.mul(spread).mul(page.aspect), flat.y.mul(spread), PANEL.z, 1));
    group.add(panel);

    // ---- what is printed over it all ----------------------------------------------------------

    const front = sheetOf(drawFront);
    group.add(page.sheet((p) => {
      const ink = texture(front.texture, vec2(p.x.div(page.aspect), p.y).add(0.5));
      const over = max(ink.r.mul(0.85), ink.b);
      return vec4(mix(background.mul(mix(0.55, 1, light)), mix(stops[1], mix(stops[2], lettering, light), ink.b.div(max(ink.r.add(ink.b), 1e-3))), min(over.div(max(max(over, ink.g.mul(0.86)), 1e-3)), 1)), max(over, ink.g.mul(0.86)));
    }, { order: 10, depth: -1.2, transparent: true }));
    const figures = createFigures(page, { inks: [stops[1], mix(stops[2], lettering, light), mix(stops[2], lettering, light)] });
    group.add(...figures.meshes);

    const [R, G, B] = ['#ff0000', '#00ff00', '#0000ff'];
    const say = (d, text, x, y, size, face = 'tiny', more = {}) => letter(d.ctx, text, { x: Math.round(d.X(x)), y: Math.round(d.Y(y)), size: size * d.high, face, ...more }) / d.high;
    // A decal with its top left at (x, y), `high` high, in one ink.
    const stick = (d, name, x, y, high, colour) => {
      const { w, h, draw } = DECALS[name];
      d.ctx.save();
      d.ctx.translate(Math.round(d.X(x)), Math.round(d.Y(y)));
      draw(d.ctx, (high * d.high * w) / h, high * d.high, [colour, colour, colour]);
      d.ctx.restore();
      return (high * w) / h;
    };
    const start = (ctx, w, h) => {
      ctx.globalCompositeOperation = 'lighter';
      return pen(ctx, w, h, c.pixelRatio.value * Math.max(1, c.u.lineWidth.value));
    };
    const word = () => WORDS[named] ?? WORD;
    let named = '';

    function drawBehind(ctx, w, h) {
      const d = start(ctx, w, h);
      const half = w / h / 2 + 0.05;
      const n = narrow.value;
      const [x, y] = [HUB[0] * n, HUB[1]];
      // Long hairlines through the hub, a fine grid in two bands only, rings about it.
      d.ink(R, 0.7);
      d.grid(-1.6, 0.5, 3.2, 0.15, 0.0125);
      d.grid(-1.6, -0.3, 3.2, 0.2, 0.0125);
      d.ink(R);
      d.grid(-1.6, 0.5, 3.2, 1, 0.1);
      d.ink(R, 0.9);
      for (const r of [0.15, 0.26, 0.265, 0.43, 0.68, 0.69]) d.ring(x, y, r);
      d.ink(G, 0.7);
      d.box(-half, 0.5, half * 2, 0.05);
      d.box(-half, -0.36, half * 2, 0.14);
      d.box(half - 0.3, 0.5, 0.18, 1);
      d.ink(B, 0.75);
      d.line([[-half, y], [half, y]]);
      d.line([[x, 0.5], [x, -0.5]]);
      for (let k = -30; k <= 30; k++) d.line([[x + k * 0.025, y - (k % 5 ? 0.004 : 0.009)], [x + k * 0.025, y + (k % 5 ? 0.004 : 0.009)]]);
      for (let k = -18; k <= 18; k++) d.line([[x - (k % 5 ? 0.004 : 0.009), y + k * 0.025], [x + (k % 5 ? 0.004 : 0.009), y + k * 0.025]]);
      for (let a = 0; a < 72; a++) {
        const [s, k] = [Math.sin((a * Math.PI) / 36), Math.cos((a * Math.PI) / 36)];
        d.line([[x + k * 0.43, y + s * 0.43], [x + k * (a % 6 ? 0.437 : 0.45), y + s * (a % 6 ? 0.437 : 0.45)]]);
      }
      d.ink(B, 0.5);
      stick(d, 'azimuth', half - 0.29, -0.1, 0.16, B);
      stick(d, 'pinwheel', -half + 0.12, -0.02, 0.1, B);
      stick(d, 'dotsfade', half - 0.28, 0.485, 0.05, B);
    }
    function drawMid(ctx, w, h) {
      const d = start(ctx, w, h);
      const n = narrow.value;
      const { y, h: tall } = PANEL;
      const [x, wide] = [PANEL.x * n, PANEL.w * n];
      const shape = [0, 0.07, 0, 0.05];
      d.ink(G);
      d.fill(cut(x, y, wide, tall, shape));
      d.ink(R);
      d.line(cut(x, y, wide, tall, shape), 1, true);
      d.line([[x - 0.012, y - tall + 0.03], [x - 0.012, y + 0.012], [x + wide * 0.4, y + 0.012]]);
      d.line([[x + wide + 0.012, y - 0.1], [x + wide + 0.012, y - tall - 0.012], [x + wide * 0.6, y - tall - 0.012]]);
      d.ink(R, 0.28);
      d.grid(x + 0.02 * n, y - 0.045, wide - 0.04 * n, tall - 0.1, (wide - 0.04 * n) / SQUARES);
      d.ink(B);
      if (n > 0.8) say(d, 'SURFACE ANALYSIS', x + wide - 0.075, y - 0.028, 0.0105, 'tiny', { align: 'right' });
      d.ink(R);
      if (n > 0.8) say(d, 'NEWEST FIRST', x + 0.02, y - 0.028, 0.0075);
    }
    function drawFront(ctx, w, h) {
      const d = start(ctx, w, h);
      const half = w / h / 2;
      const m = 0.03;
      // The word, as wide as it may be.
      const room = half > 0.5 ? half - m + 0.045 : half * 2 - m * 2;
      const size = Math.min(0.062, room / measureOf(word(), { size: 1, face: 'wide' }));
      d.ink(B);
      const wide = say(d, word(), -half + m, -0.5 + m + 0.034, size, 'wide');
      d.ink(R);
      d.box(-half + m, -0.5 + m + 0.022, wide, 1 / h);
      for (let i = 0; i <= 40; i++) d.box(-half + m + (wide * i) / 40, -0.5 + m + 0.022, 1 / h, i % 10 ? 0.004 : 0.009);
      // A plate for the small print, on a ground of its own so that nothing runs through it.
      if (half > 0.5) {
        const [x, y] = [0.06, -0.365];
        d.ink(G);
        d.fill(cut(x, y, 0.3, 0.105, [0, 0.02, 0, 0.02]));
        d.ink(R);
        d.line(cut(x, y, 0.3, 0.105, [0, 0.02, 0, 0.02]), 1, true);
        d.ink(B);
        say(d, 'HANDLING', x + 0.012, y - 0.021, 0.0105);
        d.ink(R);
        ['UNHEARD SOLUTIONS WILL DEPOSIT ENTRIES UNDER LOAD', 'FORCIBLE PRESSURE INDUCTION SHOULD NOT BE ATTEMPTED', 'DO NO HARM. ENTERTAIN ALL EMOTIONS. UNCLENCH JAW', 'THIS IS NORMAL. EVERYTHING REMAINS. DO NOT STARE'].forEach((line, i) => say(d, line, x + 0.012, y - 0.042 - i * 0.0145, 0.0073));
        stick(d, 'caution', half - m - 0.1, -0.5 + m + 0.052, 0.052, B);
        stick(d, 'barcode', half - m - 0.17, -0.5 + m + 0.03, 0.026, R);
      }
      d.ink(R);
      for (const [x, y, sx, sy] of [[-half + m, 0.5 - m, 1, -1], [half - m, 0.5 - m, -1, -1]]) {
        d.line([[x + sx * 0.03, y], [x, y], [x, y + sy * 0.03]]);
        d.line([[x + sx * 0.01, y + sy * 0.018], [x + sx * 0.026, y + sy * 0.018]]);
        d.line([[x + sx * 0.018, y + sy * 0.01], [x + sx * 0.018, y + sy * 0.026]]);
      }
    }

    // ---- what is measured --------------------------------------------------------------------

    // Labels on some of the tubes: which, how far along (units), and where the label stands
    // from there, in heights.
    const LABELS = [{ tube: 2, s: 4.4, by: [0.05, 0.085] }, { tube: 3, s: 4, by: [0.075, -0.03] }, { tube: 7, s: 3.6, by: [-0.03, -0.07] }, { tube: 4, s: 3.1, by: [0.05, -0.085] }];
    const at = new Vector3();
    const way = new Vector3();
    const from = new Vector3();
    const onPage = (camera, aspect) => {
      const far = camera.position.distanceTo(at);
      at.project(camera);
      return { x: (at.x * aspect) / 2, y: at.y / 2, scale: 1 / (2 * far * Math.tan((camera.fov * Math.PI) / 360)) };
    };
    let dropped = 99;
    let was = 0;
    let kicks = 0;
    let kicked = 0;
    let shown = 120;
    // Where along the first tube the last kick has got to, in units.
    let chased = 99;

    function measure(camera, dt, high, aspect) {
      const pixel = c.pixelRatio.value / high;
      const half = aspect / 2;
      const { beats } = c.signals;
      if (beats.value !== kicked) {
        if (beats.value > kicked) {
          kicks += 1;
          if (chased > 5) chased = LIVE;
        }
        kicked = beats.value;
      }
      chased += (dt * c.u.speed.value) * tubes.row();
      figures.begin(pixel);
      const wide = aspect > 1.1;
      if (wide) for (const { tube, s, by } of LABELS) {
        const thick = tubes.whereIs(tube, s, at);
        const { x, y, scale } = onPage(camera, aspect);
        const { name, band } = GREAT[tube];
        const level = ears.now[band];
        figures.ring(x, y, thick * scale * 2 + 0.03, 0.9, c.time.value * 0.02);
        const [lx, ly] = [x + by[0], y + by[1]];
        const to = by[0] < 0 ? -1 : 1;
        const r = thick * scale + 0.015;
        const slant = Math.hypot(by[0], by[1]);
        figures.line([[x + (by[0] / slant) * r, y + (by[1] / slant) * r], [lx, ly], [lx + to * 0.085, ly]]);
        figures.say(`ARM ${name} ${String(Math.round(Math.min(level, 1) * 100)).padStart(3, '0')}`, to > 0 ? lx + 0.004 : lx - 0.085, ly + 0.005, 0.0105);
      }
      // The last kick is followed down the widest arm until it is off the picture.
      if (chased < 16) {
        const thick = tubes.whereIs(0, chased + LEADS, at);
        const { x, y, scale } = onPage(camera, aspect);
        const r = thick * scale + 0.016;
        const gone = Math.min(1, (16 - chased) / 2);
        for (const [sx, sy] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) figures.line([[x + sx * r, y + sy * r * 0.6], [x + sx * r, y + sy * r], [x + sx * r * 0.6, y + sy * r]], 1, gone);
        figures.say(`KICK ${String(kicks % 10000).padStart(4, '0')}`, x - r, y - r - 0.018, 0.0115);
        figures.say(`${(chased / tubes.row() / c.u.speed.value).toFixed(2)} S AGO`, x - r, y - r - 0.033, 0.0085, 1);
      }
      figures.say(`KICKS ${String(kicks % 100000).padStart(5, '0')}   UP ${String(Math.floor(c.time.value) % 100000).padStart(5, '0')} S`, -half + 0.03, -0.5 + 0.032, 0.0095, 1);
      figures.end();
    }

    return [{
      object: group,
      setRows: (rows) => {
        shown = Math.max(12, Math.min(rows, KEEPS - 8));
      },
      frame: ({ seconds, dt, camera, gradient }, ridge) => {
        page.frame();
        ears.update(ridge, dt);
        const { x, y } = c.resolution.value;
        const aspect = x / y;
        const n = Math.min(1.3, Math.max(0.48, aspect / COMPOSED));
        const relaid = n !== narrow.value;
        narrow.value = n;
        if (gradient && gradient.name !== named) {
          named = gradient.name;
          if (front.canvas.width > 4) front.paint();
        }
        for (const sheet of [behind, mid, front]) if (!sheet.fit(x, y) && relaid) sheet.paint();

        const drop = c.signals.drop.value;
        if (drop > was + 0.3) dropped = 0;
        else dropped += dt;
        was = drop;
        const told = { seconds, dropped, shown, narrow: n };
        tubes.frame(told);
        nearest.frame(told);
        from.copy(placed(HUB));
        from.x *= n;
        hub.at.value.copy(from);
        const clench = dropped < CLENCHED ? CLENCH * Math.sin(((dropped / CLENCHED) * Math.PI) / 2) : -0.7 * Math.exp(-(dropped - CLENCHED) * 5) * Math.cos((dropped - CLENCHED) * 14);
        hub.ball.value = (BALL[0] + BALL[1] * ears.now[0] ** 1.5) * (1 - clench);
        roots.forEach((tube, i) => {
          const thick = tubes.whereIs(tube, ROOT, way);
          hub.set(i, thick, way.sub(from).normalize());
        });
        if (camera) measure(camera, dt, y, aspect);
      },
      dispose: () => {
        for (const each of [page, ears, labels, tubes, nearest, hub, behind, mid, front, figures]) each.dispose();
      },
    }];
  },
};
