// The cover of a dance compilation: under a clean blue sky a dolphin of polished chrome leaps
// through a hoop that is the spectrum drawn round a circle, and the hoops of the moments just
// gone trail away behind it down its own leap. Below stands the title in enormous soft tubes of
// glass, filled with liquid as high as each band is loud right now. Bubbles rise, each the size
// of its band, and the sun is in the lens. On a drop the dolphin goes once round, down behind
// the title and up again through its hoops.
import { AdditiveBlending, BufferGeometry, DoubleSide, Float32BufferAttribute, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshBasicNodeMaterial } from 'three/webgpu';
import {
  Fn, abs, attribute, atan, clamp, cos, dot, exp, float, fract, fwidth, length, max, mix, modelWorldMatrix, normalize, positionGeometry, positionWorld, pow, reflect, select, sin, smoothstep, sqrt, texture,
  uniform, varying, vec2, vec3, vec4,
} from 'three/tsl';
import { follow } from '../lib/backdrop-kit.js';
import { letter, measure, strokesOf } from '../print/lettering.js';
import { LONG, bodyOf } from '../print/porpoisus-body.js';
import { FLAT, createEars, createPage, sheetOf } from '../print/print.js';

const BANDS = 48;
const TAU = Math.PI * 2;
// The leap: how wide a circle it follows, where its top stands on the page, how it is turned
// from the page and tipped, in units (the picture is ten tall) and radians, and how much larger
// than life it all is.
const LEAP = 3.5;
const TOP = [1.15, 2.3];
const FACES = -0.5;
const TIPS = 0.2;
const SCALE = 1.3;
// How long the way once round takes on a drop, in seconds, and how long its burst takes to fade
// to a third.
const ROUND_SEC = 1.7;
const BURST = 0.5;
// The hoops: how many there are, how many rows of history lie between two, how far each has
// gone for each row, how wide they are and how far a loud band stands out from one, in units.
const HOOPS = 16;
const ROWS_EACH = 5;
const FLIES = 0.092;
const HOOP = 1.42;
const STANDS = 1.05;
const BUBBLES = 34;
// The reach and rows settings at which things are as large and as long as is said here.
const PEAK = 0.6;
const ROWS = 100;
// The title, how its letters are drawn, how wide it is and where its middle lies, in picture
// heights, and the glass standing out round the liquid, as a share of the letters' height.
const TITLE = 'PORPOISUS';
const LOOK = { face: 'wide', weight: 0.27, track: 0.07, stretch: 0.42 };
const TITLE_WIDE = 1.42;
const TITLE_AT = -0.27;
// On a screen narrower than this for its height the title goes on two lines, broken after so
// many letters.
const NARROW = 0.85;
const BROKEN = 3;
// How far up the tubes the liquid stands in silence.
const RESTS = 0.15;
const GLASS = 0.045;
const ROUNDED = 0.3;
// In how many steps the tubes' depth is drawn, from the edge to the middle line.
const DEPTHS = 56;
// Where the sun stands, in heights from the middle.
const SUN = [-0.47, 0.335];

export default {
  name: 'porpoisus',
  // The ridge is not drawn: the hoops and the title stand in for it.
  ridge: false,
  page: true,
  layout: FLAT,
  // It fills an upright screen as it is.
  stays: true,
  place: ({ along, height }) => vec3(along, height, 0),
  extras(c) {
    const { background, stops, time, signals, u } = c;
    const group = new Group();
    const page = createPage(c);
    const ears = createEars(BANDS, { keeps: 128 });
    const made = [];
    const white = vec3(1);
    const lightness = (rgb) => dot(rgb, vec3(0.21, 0.72, 0.07));
    const [first, pale, warm] = stops;
    // The first stop is the deep of the sky and the liquid; one that is itself nearly white is
    // let down, or there would be nothing for the white things to stand against.
    const deep = first.mul(smoothstep(0.45, 0.9, lightness(first)).mul(-0.65).add(1));
    // The haze about the sun: white by day, and on a dark ground a colour, where white would
    // only be grey.
    const haze = mix(mix(pale, deep, 0.25), white, smoothstep(0.04, 0.25, lightness(background)));
    // A blue liquid is lit from within towards sea green; any other keeps its own colour.
    const sea = mix(deep.mul(1.35).add(0.03), vec3(0.02, 0.5, 0.85), first.z.sub(first.x.mul(2)).mul(1.6).clamp(0, 0.75));
    const navy = deep.mul(0.09);
    const sun = vec2(...SUN);
    const burst = uniform(0);
    const past = uniform(1);
    const reach = u.peak.div(PEAK);

    const put = (geometry, material, order) => {
      const mesh = new Mesh(geometry, material);
      mesh.frustumCulled = false;
      mesh.renderOrder = order;
      made.push(geometry, material);
      return mesh;
    };

    // ---- the sky ---------------------------------------------------------------------------

    group.add(page.sheet((p) => Fn(() => {
      const from = p.sub(sun).toVar();
      const r = length(from).toVar();
      const rgb = mix(background, deep, smoothstep(0.35, 1.35, r.add(p.y.mul(0.4)))).toVar();
      rgb.assign(mix(rgb, mix(background, pale, 0.8), smoothstep(-0.62, 0.12, p.y).oneMinus().mul(0.8)));
      // Broad soft shafts of light out of the sun, which stand still.
      const turn = atan(from.y, from.x);
      const shafts = sin(turn.mul(9)).mul(0.5).add(sin(turn.mul(23).add(1)).mul(0.5)).mul(0.5).add(0.5);
      rgb.assign(mix(rgb, haze, shafts.pow(2).mul(exp(r.mul(-1.5))).mul(0.2)));
      rgb.assign(mix(rgb, haze, exp(r.mul(-4.2)).mul(signals.level.mul(0.2).add(burst.mul(0.25)).add(0.6)).clamp(0, 1)));
      return rgb;
    })(), { order: 0, depth: 1.5 }));

    // ---- the metal -------------------------------------------------------------------------

    // What the chrome mirrors: a white sky deepening overhead, a hard navy horizon and a bright
    // sea, with the bands standing up out of the horizon as a lit town would.
    const studio = (d, soft) => {
      const y = d.y.add(d.x.mul(0.1)).toVar();
      const up = mix(vec3(1.15), mix(background, deep, 0.55), smoothstep(0.03, 0.55, y));
      const over = mix(up, mix(deep, navy, 0.55), smoothstep(0.55, 0.97, y));
      const under = mix(navy, mix(background, white, 0.45), smoothstep(0.06, 0.8, y.negate()));
      const rgb = mix(under, over, smoothstep(soft.negate(), soft, y)).toVar();
      const lane = d.x.mul(0.5).add(0.5).clamp(0, 1).toVar();
      const level = ears.heard(lane).toVar();
      const glow = smoothstep(level.mul(-0.85).sub(0.08), -0.04, y).mul(smoothstep(-0.02, 0.05, y).oneMinus()).mul(level);
      rgb.addAssign(mix(mix(sea, white, 0.25), warm, smoothstep(0.55, 1, lane)).mul(glow).mul(1.4));
      return rgb;
    };
    const chrome = (p, n) => {
      const eye = normalize(c.camera.position.sub(p)).toVar();
      const facing = max(dot(n, eye), 0);
      const d = reflect(eye.negate(), n).toVar();
      const soft = clamp(length(fwidth(n)).mul(1.2), 0.012, 0.4);
      return mix(studio(d, soft).mul(vec3(0.88, 0.94, 1)), white, facing.oneMinus().pow(4).mul(0.55));
    };

    // Everything on the leap hangs from the middle of its circle, so that turning it there goes
    // round the leap.
    const leap = new Group();
    const goer = new Group();
    leap.add(goer);
    group.add(leap);

    {
      const body = bodyOf();
      const geometry = new BufferGeometry();
      geometry.setAttribute('position', new Float32BufferAttribute(body.positions, 3));
      geometry.setAttribute('normal', new Float32BufferAttribute(body.normals, 3));
      geometry.setIndex(body.index);
      const material = new MeshBasicNodeMaterial({ side: DoubleSide });
      const s = positionGeometry.x;
      // The tail beats: up and down more the nearer its end.
      const behind = max(s.negate().sub(0.4), 0);
      const beats = sin(time.mul(2.3)).mul(0.018).sub(signals.bass.mul(0.055));
      const lift = beats.mul(behind.mul(behind));
      const slope = beats.mul(behind).mul(-2);
      const n = attribute('normal', 'vec3');
      const nx = n.x.sub(slope.mul(n.y));
      const turn = s.div(LEAP);
      const out = positionGeometry.y.add(lift).add(LEAP);
      material.positionNode = vec3(sin(turn).mul(out), cos(turn).mul(out), positionGeometry.z);
      const bent = vec3(cos(turn).mul(nx).add(sin(turn).mul(n.y)), cos(turn).mul(n.y).sub(sin(turn).mul(nx)), n.z);
      const vFace = varying(modelWorldMatrix.mul(vec4(bent, 0)).xyz);
      const vAt = varying(positionGeometry.div(LONG));
      const vUp = varying(n.y);
      material.colorNode = Fn(() => {
        const rgb = chrome(positionWorld, normalize(vFace)).toVar();
        // A darker back and a pearl belly, as the animal has them.
        rgb.mulAssign(mix(vec3(1), mix(background, deep, 0.35).add(0.25), smoothstep(0.1, 0.75, vUp).mul(0.55)));
        rgb.assign(mix(rgb, white, smoothstep(0.25, 0.9, vUp.negate()).mul(0.4)));
        // Its eye, and the line of its mouth, which turns up at the end.
        const x = float(0.42).sub(vAt.x).toVar();
        const px = fwidth(x).max(1e-5);
        const eye = length(vec2(x.sub(0.152), vAt.y.add(0.004)));
        const near = smoothstep(0.03, 0.036, abs(vAt.z));
        const lid = smoothstep(px.negate(), px, float(0.0085).sub(eye)).mul(near);
        rgb.assign(mix(rgb, navy.mul(0.5), lid));
        rgb.assign(mix(rgb, white, smoothstep(px.negate(), px, float(0.0026).sub(length(vec2(x.sub(0.149), vAt.y.add(0.001))))).mul(near)));
        const mouth = float(-0.016).add(smoothstep(0.1, 0.142, x).mul(0.012)).sub(smoothstep(0.03, 0.1, x).mul(0.006));
        const line = smoothstep(px.mul(-0.7), px.mul(0.7), float(0.0014).sub(abs(vAt.y.sub(mouth)))).mul(smoothstep(0.134, 0.138, x).oneMinus());
        return mix(rgb, navy, line.mul(0.85));
      })();
      goer.add(put(geometry, material, 2));
    }

    // ---- the hoops ---------------------------------------------------------------------------

    const since = uniform(0);
    {
      const ROUND = 180;
      const geometry = new InstancedBufferGeometry();
      const at = [];
      const index = [];
      for (let j = 0; j <= ROUND; j++) at.push(j / ROUND, 0, 0, j / ROUND, 1, 0);
      for (let j = 0; j < ROUND; j++) { const i = j * 2; index.push(i, i + 1, i + 2, i + 1, i + 3, i + 2); }
      geometry.setAttribute('position', new Float32BufferAttribute(at, 3));
      geometry.setAttribute('nth', new InstancedBufferAttribute(new Float32Array(Array.from({ length: HOOPS }, (_, k) => k)), 1));
      geometry.setIndex(index);
      geometry.instanceCount = HOOPS;
      const material = new MeshBasicNodeMaterial({ side: DoubleSide, transparent: true, depthWrite: false });
      const vHoop = varying(vec4(0), 'vHoop');
      // The bass is at the foot of a hoop and the treble at its top, the same to both sides.
      const bandOf = (turn) => abs(fract(turn).sub(0.5)).mul(2).mul(0.96).add(0.02);
      material.positionNode = Fn(() => {
        const nth = attribute('nth', 'float');
        // The first is the live sound, still about the body; the others keep the row they left with.
        const back = nth.sub(1).mul(ROWS_EACH).add(since).max(0).toVar();
        const live = nth.lessThan(0.5);
        const round = positionGeometry.x;
        const level = select(live, ears.heard(bandOf(round)), ears.at(bandOf(round), back)).toVar();
        const gone = select(live, float(0), back.mul(FLIES).mul(past)).toVar();
        const wide = gone.mul(0.09).add(HOOP);
        const stands = level.mul(STANDS).mul(reach).mul(burst.mul(0.5).add(1)).add(0.035).toVar();
        const r = wide.add(positionGeometry.y.mul(stands)).toVar();
        const t = round.mul(TAU);
        const turn = gone.div(-LEAP).toVar();
        vHoop.assign(vec4(positionGeometry.y.mul(stands), select(live, float(0), back.div(HOOPS * ROWS_EACH).mul(0.9).add(0.08)), stands, round));
        const out = cos(t).mul(r).add(LEAP);
        return vec3(sin(turn).mul(out), cos(turn).mul(out), sin(t).mul(r));
      })();
      const tone = Fn(() => {
        const live = smoothstep(0.02, 0.07, vHoop.y).oneMinus();
        const up = vHoop.x.div(vHoop.z).clamp(0, 1);
        return mix(mix(white, pale, vHoop.y), mix(white, warm, up.pow(1.5)), live.mul(0.9));
      });
      material.colorNode = tone();
      material.opacityNode = Fn(() => {
        // A crisp hoop, and the sound standing out from it in bars.
        const px = fwidth(vHoop.x).max(1e-4);
        const hoop = smoothstep(px.negate(), px, float(0.032).sub(vHoop.x));
        const lane = vHoop.w.mul(96).toVar();
        const soft = fwidth(lane).clamp(1e-4, 0.4);
        const bars = smoothstep(soft.negate(), soft, float(0.34).sub(abs(fract(lane).sub(0.5))));
        const fades = vHoop.y.oneMinus().clamp(0, 1).pow(1.4);
        return max(hoop, bars.mul(mix(0.95, 0.78, smoothstep(0.02, 0.07, vHoop.y)))).mul(fades);
      })();
      leap.add(put(geometry, material, 3));
    }

    // ---- the bubbles --------------------------------------------------------------------------

    const bubbles = page.marks(BUBBLES, {
      order: 4, depth: 0.4,
      colour: ({ at }) => Fn(() => {
        const q = at.sub(0.5).mul(2).toVar();
        const r = length(q).toVar();
        const px = fwidth(r).max(1e-4);
        const inside = smoothstep(px.negate(), px, float(0.94).sub(r));
        const rim = smoothstep(0.55, 0.95, r).pow(2);
        const glint = smoothstep(0.12, 0.24, length(q.sub(vec2(-0.38, 0.42)))).oneMinus();
        const foot = smoothstep(0.4, 0.85, r).mul(smoothstep(0.2, 0.9, dot(q, vec2(0.5, -0.8))));
        return vec4(mix(white, pale, foot.mul(0.4)), max(max(rim.mul(0.75), glint), foot.mul(0.7)).add(0.06).clamp(0, 1).mul(inside));
      })(),
    });
    bubbles.count(BUBBLES);
    group.add(bubbles.mesh);
    // Where each bubble goes up, how fast, how large it is and which band it swells with.
    const rises = Array.from({ length: BUBBLES }, (_, i) => {
      const chance = (k) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
      return { x: chance(1) - 0.5, from: chance(2), pace: 0.025 + chance(3) * 0.05, size: 0.008 + 0.034 * chance(4) ** 3, sways: chance(5) * TAU, band: Math.floor(((i * 7) % BUBBLES) / BUBBLES * BANDS) };
    });

    // ---- the title ------------------------------------------------------------------------------

    const full = measure(TITLE, { size: 1, ...LOOK });
    const MARGIN = GLASS * 2;
    const TALL = (1 + MARGIN * 2) / (full + MARGIN * 2);
    // Half the width of a tube with its glass, as a share of the letters' height.
    const TUBE = LOOK.weight / 2 + GLASS;
    // The letters' middle lines, bent round their corners, to be drawn with a round pen.
    const middles = (ctx, size, x, y) => {
      ctx.beginPath();
      for (const { points, closed } of strokesOf(TITLE, LOOK)) {
        const p = points.map(([px, py]) => [x + px * size, y - py * size]);
        const n = p.length;
        // A round pen reaches past the end of its line, so an open line stops short by as much.
        if (!closed) {
          for (const [end, next] of [[p[0], p[1]], [p[n - 1], p[n - 2]]]) {
            const far = Math.hypot(next[0] - end[0], next[1] - end[1]) || 1;
            const by = Math.min(LOOK.weight * size * 0.5, far * 0.8) / far;
            end[0] += (next[0] - end[0]) * by;
            end[1] += (next[1] - end[1]) * by;
          }
        }
        // So far short of a corner the bend begins, no more than half way to the next.
        const short = (i, j) => {
          const [dx, dy] = [p[j][0] - p[i][0], p[j][1] - p[i][1]];
          const far = Math.hypot(dx, dy) || 1;
          const by = Math.min(ROUNDED * size, far / 2) / far;
          return [p[i][0] + dx * by, p[i][1] + dy * by];
        };
        if (closed) ctx.moveTo(...short(0, n - 1)); else ctx.moveTo(...p[0]);
        for (let i = closed ? 0 : 1; i < (closed ? n : n - 1); i++) {
          ctx.lineTo(...short(i, (i + n - 1) % n));
          ctx.quadraticCurveTo(...p[i], ...short(i, (i + 1) % n));
        }
        if (closed) ctx.closePath(); else ctx.lineTo(...p[n - 1]);
      }
    };
    // How deep into its tube every point lies: nothing at the edge, full on the middle line.
    const title = sheetOf((ctx, w, h) => {
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, w, h);
      const size = w / (full + MARGIN * 2);
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      middles(ctx, size, MARGIN * size, h - MARGIN * size);
      for (let k = 1; k <= DEPTHS; k++) {
        const grey = Math.round((k / DEPTHS) * 255);
        ctx.strokeStyle = `rgb(${grey},${grey},${grey})`;
        ctx.lineWidth = Math.max(1, 2 * TUBE * size * (1 - (k - 1) / DEPTHS));
        ctx.globalCompositeOperation = 'lighten';
        ctx.stroke();
      }
      ctx.globalCompositeOperation = 'source-over';
    });
    title.fit(2400, Math.round(2400 * TALL));
    const PAD = MARGIN / (full + MARGIN * 2);
    // Where between its letters the title is broken in two, as a share of the sheet.
    const CUT = (MARGIN + (measure(TITLE.slice(0, BROKEN), { size: 1, ...LOOK }) + full - measure(TITLE.slice(BROKEN), { size: 1, ...LOOK })) / 2) / (full + MARGIN * 2);
    const tubes = page.marks(2, {
      order: 10, depth: -0.5,
      // `a` is which stretch of the title, from and to, a line of it shows.
      colour: ({ at: own, a }) => Fn(() => {
        const at = vec2(mix(a.x, a.y, own.x), own.y).toVar();
        const read = (x, y) => texture(title.texture, at.add(vec2(x, y))).r;
        const d = read(0, 0).toVar();
        // Which way the middle of the tube lies, from the depth to either side.
        const E = 0.0028;
        const smooth = (x, y) => texture(title.texture, at.add(vec2(x, y))).level(1.6).r;
        const to = vec2(smooth(E, 0).sub(smooth(-E, 0)), smooth(0, E / TALL).sub(smooth(0, -E / TALL))).toVar();
        const off = smooth(0, 0).oneMinus().clamp(0, 1).toVar();
        const side = to.div(length(to).max(1e-3)).mul(off).negate().toVar();
        const n = vec3(side, sqrt(off.mul(off).oneMinus().max(0.0001))).toVar();
        const x = at.x.sub(PAD).div(1 - PAD * 2).clamp(0, 1).toVar();
        const y = at.y.sub(PAD / TALL).div(1 - (PAD * 2) / TALL).toVar();
        // The liquid is seen through the round of the glass, so its top is bowed a little.
        const surface = (level) => level.mul(1 - RESTS).add(RESTS).add(side.x.mul(0.02));
        const fy = fwidth(y).max(1e-4).toVar();
        const upTo = (level) => clamp(surface(level).sub(y).div(fy).add(0.5), 0, 1);
        // Empty glass is the sky let through, paler at the foot.
        const rgb = mix(mix(background, haze, 0.35), mix(background, deep, 0.5), y.add(side.y.mul(0.5)).clamp(0, 1)).toVar();
        // What the glass still shows of the moments before: tide marks, paler with age.
        for (let k = 4; k >= 1; k--) {
          const was = surface(ears.at(x, float(k * 5)));
          rgb.assign(mix(rgb, white, exp(abs(y.sub(was)).mul(-70)).mul(0.5 - k * 0.09)));
        }
        const level = ears.heard(x).toVar();
        const liquid = mix(mix(deep.mul(0.55), sea, y.mul(1.1).clamp(0, 1)), warm, smoothstep(0.62, 0.98, y));
        const lit = liquid.mul(n.z.mul(0.45).add(0.65)).add(liquid.mul(smoothstep(0.1, 0.9, side.y.negate())).mul(0.6));
        rgb.assign(mix(rgb, lit, upTo(level)));
        // The bright skin on top of it.
        rgb.assign(mix(rgb, white, exp(abs(y.sub(surface(level))).div(fy.mul(1.6).max(0.012)).pow(2).negate()).mul(0.95)));
        // The glass itself: chrome at its edge, and the sky's windows lying along its top.
        const wall = float((GLASS / TUBE) * 0.95);
        const px = fwidth(d).max(1e-3).toVar();
        const rim = smoothstep(px.negate(), px, wall.sub(d)).toVar();
        const metal = studio(reflect(vec3(0, 0, -1), n), float(0.05));
        rgb.assign(mix(rgb, mix(metal, white, 0.35), rim));
        rgb.assign(mix(rgb, white, off.pow(5).mul(0.5).mul(rim.oneMinus())));
        const lamp = dot(n, normalize(vec3(-0.35, 0.72, 0.62)));
        rgb.assign(mix(rgb, white, smoothstep(0.93, 0.965, lamp).mul(0.92)));
        rgb.assign(mix(rgb, white, smoothstep(0.9, 0.97, dot(n, normalize(vec3(0.45, -0.7, 0.6)))).mul(0.3)));
        const alpha = clamp(d.div(px.mul(1.4)), 0, 1).toVar();
        // A soft shadow on what is behind.
        const cast = smoothstep(0, 0.9, texture(title.texture, at.add(vec2(-0.003, 0.05))).level(4).r).mul(0.36).mul(alpha.oneMinus()).toVar();
        const all = alpha.add(cast).toVar();
        return vec4(mix(deep.mul(0.25), rgb, alpha.div(all.max(1e-3))), all);
      })(),
    });
    group.add(tubes.mesh);

    // ---- the small print ---------------------------------------------------------------------------

    const LINES = 100;
    // How many times as wide as tall it is, and how much of its width either half of it takes.
    const PRINTED = 24;
    const HALF = 0.42;
    const small = sheetOf((ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#fff';
      const unit = h / LINES;
      const type = { face: 'wide', weight: 0.2, track: 0.14 };
      letter(ctx, 'LIQUID JUNGLE FOR SUNNY DISPOSITIONS', { x: 0, y: 30 * unit, size: 24 * unit, ...type });
      letter(ctx, 'REF: CHROMEOGRAPHY', { x: 0, y: 72 * unit, size: 24 * unit, ...type });
      letter(ctx, 'DISC 1 OF 2', { x: w, y: 30 * unit, size: 24 * unit, align: 'right', ...type });
    });
    small.fit(2400, 100);
    const print = page.marks(2, { order: 11, depth: -0.5, colour: ({ at: own, a }) => vec4(mix(white, deep.mul(0.4), smoothstep(0.1, 0.25, lightness(background))), texture(small.texture, vec2(mix(a.x, a.y, own.x), own.y)).a) });
    group.add(print.mesh);

    // ---- the sun in the lens -------------------------------------------------------------------------

    group.add(page.sheet((p) => Fn(() => {
      const from = p.sub(sun).toVar();
      const r = length(from).toVar();
      const long = ears.heard(0.05).mul(0.3).add(burst.mul(0.5)).add(0.1);
      const glow = exp(abs(from.y).mul(-190)).mul(exp(abs(from.x).div(long).negate())).mul(0.9).toVar();
      glow.addAssign(exp(r.mul(-24)).mul(burst.add(1)));
      glow.addAssign(pow(abs(sin(atan(from.y, from.x).mul(6).add(0.4))), 40).mul(exp(r.mul(-9))).mul(0.45));
      const rgb = white.mul(glow).toVar();
      const line = normalize(sun.negate());
      [[0.2, 0.022, 0.1], [0.31, 0.05, 0.3], [0.42, 0.014, 0.5], [0.6, 0.085, 0.7], [0.84, 0.03, 0.9], [1.3, 0.07, 0.2], [-0.12, 0.03, 0.4]].forEach(([far, size, band], i) => {
        const g = length(from.sub(line.mul(far))).div(size).toVar();
        const tint = [vec3(1, 0.8, 0.5), vec3(0.5, 1, 0.85), vec3(1, 0.6, 0.4), vec3(0.7, 0.85, 1)][i % 4];
        rgb.addAssign(tint.mul(smoothstep(0.97, 1.02, g).oneMinus()).mul(smoothstep(0, 1, g).mul(0.7).add(0.3)).mul(ears.heard(band).mul(0.17).add(0.045)));
      });
      const ring = r.sub(0.4).div(0.012);
      rgb.addAssign(vec3(ring.sub(0.9), ring, ring.add(0.9)).pow(2).negate().exp().mul(0.08));
      return vec4(rgb, 1);
    })(), { order: 20, transparent: true, material: { blending: AdditiveBlending } }));

    // ---- from frame to frame -------------------------------------------------------------------

    let hung = 0;
    // How far through its way round the dolphin is, 1 when it is not on it.
    let round = 1;
    let falling = false;
    return [{
      object: group,
      setRows: (rows) => { past.value = rows / ROWS; },
      frame: ({ dt }, ridge) => {
        const passed = Math.max(dt, 0);
        page.frame();
        ears.update(ridge, dt);
        hung += passed;
        if (ridge) since.value = (ridge.cuts % ROWS_EACH) + ridge.phase;
        if (signals.drop.value > 0.8 && !falling) {
          burst.value = 1;
          if (round >= 1) round = 0;
        }
        falling = signals.drop.value > 0.3;
        burst.value = follow(burst.value, 0, dt, BURST);
        round = Math.min(1, round + passed / ROUND_SEC);
        // Away fast and easing back into its place.
        const gone = 1 - (1 - round) ** 2.4;
        goer.rotation.z = -TAU * gone + Math.sin(hung * 0.6) * 0.03;

        const aspect = c.resolution.value.x / Math.max(1, c.resolution.value.y);
        const wide = Math.min(1, (aspect * 0.94) / TITLE_WIDE) * Math.max(1, Math.min(aspect / 1.54, 1.15));
        const upright = Math.max(0, 1 - aspect);
        const large = SCALE * Math.max(0.66, Math.min(1, wide * 1.1));
        leap.scale.setScalar(large);
        leap.rotation.set(Math.sin(hung * 0.23) * 0.04 + 0.1, FACES + Math.sin(hung * 0.31) * 0.06, TIPS);
        leap.position.set(TOP[0] * Math.min(1, wide) + Math.sin(TIPS) * LEAP * large, TOP[1] - upright * 1.2 - LEAP * large * Math.cos(TIPS), 0);

        rises.forEach(({ x, from, pace, size, sways, band }, i) => {
          const up = (from + hung * pace) % 1;
          const swell = size * (0.75 + ears.now[band] * 0.9);
          bubbles.set(i, { x: x * aspect * 1.05 + Math.sin(hung * 0.8 + sways) * 0.008, y: up * 1.16 - 0.58, w: swell * 2, h: swell * 2 });
        });

        const w = TITLE_WIDE * wide;
        const h = w * TALL;
        const middle = TITLE_AT + upright * 0.08;
        if (aspect >= NARROW) {
          tubes.set(0, { x: 0, y: middle, w, h, a: [0, 1, 0, 0] });
          print.set(0, { x: 0, y: middle - h / 2 - 0.036 * wide, w: w * (1 - PAD * 3), h: (w * (1 - PAD * 3)) / PRINTED, a: [0, 1, 0, 0] });
        } else {
          // Two lines, the second as wide as the screen has room for, and the small print under them
          // in two halves as well.
          const room = aspect * 0.94;
          const all = room / (1 - CUT);
          const line = all * TALL;
          tubes.set(0, { x: (all * CUT - room) / 2, y: middle + line * 0.46, w: all * CUT, h: line, a: [0, CUT, 0, 0] });
          tubes.set(1, { x: 0, y: middle - line * 0.46, w: room, h: line, a: [CUT, 1, 0, 0] });
          const tall = (room * 0.9) / (PRINTED * HALF);
          for (const k of [0, 1]) print.set(k, { x: 0, y: middle - line - tall * (0.6 + k), w: room * 0.9, h: tall, a: k ? [1 - HALF, 1, 0, 0] : [0, HALF, 0, 0] });
        }
        const lines = aspect < NARROW ? 2 : 1;
        tubes.count(lines);
        print.count(lines);
      },
      dispose: () => {
        page.dispose();
        ears.dispose();
        for (const each of [title, small, ...made]) each.dispose();
      },
    }];
  },
};
