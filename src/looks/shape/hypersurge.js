// The front end of a great polished engine, far too big for the picture, on cold white. Its fan
// is the live spectrum: each blade stretches out to the wall as its band is loud, and the
// louvres round its waist open with them. What was heard before runs out over the chrome of the
// intake and back along the engine as dents in the reflections.
import { CatmullRomCurve3, Group, Vector3 } from 'three/webgpu';
import { Fn, abs, clamp, cos, cross, dot, exp, float, floor, fract, length, max, mix, modelWorldMatrix, normalize, pow, reflect, sin, smoothstep, step, texture, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { FLAT, createEars, createPage, sheetOf } from '../print/print.js';
import { formOf, netOf, turnedOf } from '../print/metal-form.js';
import { createSoftPast } from '../print/soft-past.js';
import { createFigures } from '../print/metal-figures.js';
import { taking } from '../lib/ridge-rays.js';
import { mx_noise_float } from '../lib/noise.js';
import { pen } from '../print/metal-hud.js';
import { letter } from '../print/lettering.js';

const BANDS = 14;
const KEEPS = 200;
// The rows setting that shows the past to the engine's tail.
const WHOLE = 78;
// Two blades to a band, one on either side, so that the spectrum goes round without a break.
const BLADES = BANDS * 2;
const VANES = 44;
// The engine's outline, [radius, z] in units, from the fan out over the lip and back.
const WALL = [[3.54, -0.1], [3.52, 0.4], [3.52, 0.9], [3.6, 1.45], [3.76, 1.8], [3.96, 1.92], [4.14, 1.76], [4.28, 1.4], [4.42, 1]];
const GLASS = [[4.4, 0.92], [4.56, 0.2], [4.62, -0.5], [4.62, -0.9]];
const WAIST = [[4.7, -0.98], [4.72, -1.4], [4.72, -1.8]];
const TAIL = [[4.7, -3.6], [4.6, -4.4], [4.3, -5.8], [3.8, -7.4], [3.3, -9], [2.9, -10.4], [2.7, -10.6]];
const NOSE = [[1.06, -0.1], [1.04, 0.1], [0.9, 0.6], [0.66, 1.08], [0.36, 1.44], [0.12, 1.58], [0.001, 1.6]];
const [HUB, TIP] = [1, 3.46];
// How the engine lies: turned about the upright, tipped, and where its fan's middle is.
const LIES = { y: -0.72, x: 0.2, at: [-0.95, -0.2, 0.7] };
// How far a row of the past is behind the next along the metal, in units.
const ROW = 0.085;
// Where the stamp on the lip lies: from which turn and over how much of one, and from how far
// along the outline, towards the front, in units.
const STAMP = { turn: [0.005, 0.115], way: [3.2, 0.6] };
const USUAL_SPACING = 0.38;
const USUAL_PEAK = 0.6;

const smooth = (points, steps) => {
  const curve = new CatmullRomCurve3(points.map(([r, z]) => new Vector3(r, z, 0)), false, 'centripetal');
  return curve.getSpacedPoints(steps).map(({ x, y }) => [x, y]);
};

const lengthOf = (points) => points.reduce((sum, [r, z], i) => sum + (i ? Math.hypot(r - points[i - 1][0], z - points[i - 1][1]) : 0), 0);

export default {
  name: 'hypersurge',
  ridge: false,
  page: true,
  layout: FLAT,
  place: ({ along, height }) => vec3(along, height, 0),
  extras(c) {
    const group = new Group();
    const page = createPage(c);
    const ears = createEars(BANDS, { keeps: KEEPS });
    const past = createSoftPast(ears);
    const { stops, background, light, ink } = c;
    // A drop's ring of light: how far along the metal it is, in units; and how struck the fan is.
    const ring = uniform(-9);
    const struck = uniform(0);
    const spin = uniform(0);
    const shown = uniform(KEEPS);
    const row = c.u.spacing.mul(ROW / USUAL_SPACING);
    const reach = c.u.peak.div(USUAL_PEAK);
    const hot = stops[1];

    const white = mix(stops[2], vec3(1.02), light);
    const frost = mix(stops[0], mix(stops[0], vec3(1), 0.25), light);
    const deep = mix(background.mul(0.3), stops[2].mul(0.55), light);
    // The cold room the metal mirrors, looking along `d`: a white sky going blue overhead, a
    // hard dark horizon, an icy floor, two dark screens and a lamp.
    const room = Fn(([d, soft]) => {
      const y = d.y.add(sin(d.x.mul(3)).mul(0.05)).toVar();
      const above = mix(white, frost, smoothstep(0.12, 0.9, y)).toVar();
      const below = mix(deep, mix(frost, white, 0.5), smoothstep(0.02, 0.72, y.negate()));
      const screen = smoothstep(0.07, soft.add(0.07), abs(d.x.sub(0.36))).oneMinus().add(smoothstep(0.03, soft.add(0.03), abs(d.x.add(0.62))).oneMinus()).min(1);
      above.assign(mix(above, deep, screen.mul(smoothstep(0.5, 0.95, y).oneMinus()).mul(0.92)));
      const lamp = smoothstep(float(0.93).sub(soft), 0.96, dot(d, normalize(vec3(-0.45, 0.72, 0.52))));
      return mix(below, above, smoothstep(soft.negate(), soft, y)).add(white.mul(lamp).mul(0.9));
    }).setLayout(taking('coldRoom', 'vec3', { d: 'vec3', soft: 'float' }));
    const axis = normalize(modelWorldMatrix.mul(vec4(0, 0, 1, 0)).xyz);
    // The past on the metal: which band is `turn` of the way round, `way` units from the fan.
    const bandAt = (turn) => abs(fract(turn).mul(2).sub(1));
    const pastAt = (turn, way) => {
      const back = way.div(row).toVar();
      return past.at(bandAt(turn.sub(spin).add(way.mul(0.012))), back).mul(smoothstep(shown.mul(0.7), shown, back).oneMinus());
    };
    const dented = ({ n, at }, way, much) => {
      const e = 0.05;
      const slope = pastAt(at.x, way.add(e)).sub(pastAt(at.x, way.sub(e))).div(e * 2);
      const round = normalize(cross(axis, n));
      const along = cross(round, n);
      const turned = pastAt(at.x.add(0.008), way).sub(pastAt(at.x.sub(0.008), way)).mul(4);
      return normalize(n.sub(along.mul(slope.mul(much))).sub(round.mul(turned.mul(much))));
    };
    const chrome = (m, n, soft = float(0.012)) => {
      const d = reflect(m.toEye.negate(), n).toVar();
      const rim = pow(float(1).sub(clamp(dot(n, m.toEye), 0, 1)), 4);
      return mix(room(d, soft), white, rim.mul(0.22)).mul(mix(1, 0.85, struck));
    };

    // What is stamped on the lip.
    const stamp = sheetOf((ctx, w, h) => {
      ctx.fillStyle = '#ff0000';
      letter(ctx, 'LOUD SIDE', { x: 0.17 * w, y: 0.66 * h, size: 0.42 * h, face: 'tight' });
      letter(ctx, 'APPROACH WITH DUE REVERENCE. UNCLEAR INTENTIONS CAN BE SEEN', { x: 0.17 * w, y: 0.86 * h, size: 0.1 * h, face: 'tiny' });
      ctx.fillStyle = '#0000ff';
      ctx.beginPath();
      for (const [x, y] of [[0.08, 0.2], [0.135, 0.52], [0.1, 0.52], [0.1, 0.86], [0.06, 0.86], [0.06, 0.52], [0.025, 0.52]]) ctx.lineTo(x * w, y * h);
      ctx.fill();
    });
    stamp.fit(1280, 256);
    const engine = new Group();
    engine.rotation.set(LIES.x, LIES.y, 0, 'XYZ');
    engine.position.set(...LIES.at);
    const meshes = [];
    const add = (geometry, options) => {
      const mesh = formOf(geometry, options);
      engine.add(mesh);
      meshes.push(mesh);
    };

    // The shell, all in one: the intake with its lip, a belt of frosted glass, the waist and the
    // tail. The way along it is counted from the fan, so that the past runs over it from end to
    // end, on under the louvres too.
    const shell = [smooth(WALL, 90), smooth(GLASS, 30), smooth(WAIST, 10), smooth(TAIL, 70)];
    const louvred = shell.slice(0, 3).reduce((sum, points) => sum + lengthOf(points), 0) + WAIST.at(-1)[1] - TAIL[0][1];
    add(turnedOf(shell.map((points, i) => (i === 3 ? { points, from: louvred } : { points })), 220), { colour: (m) => {
      const [turn, s, part] = [m.at.x, m.at.y, m.at.z];
      const isWall = step(part, 0.5);
      const isGlass = step(0.5, part).mul(step(part, 1.5));
      const isTail = step(2.5, part);
      const heard = pastAt(turn, s).toVar();
      const metal = chrome(m, dented(m, s, mix(float(0.12), float(0.18), isWall.add(isTail)))).toVar();
      // The wall is in deep shade inside, and lit by what has just gone by.
      const inside = smoothstep(0, 2.3, s).oneMinus().mul(isWall).toVar();
      metal.mulAssign(inside.mul(0.75).oneMinus());
      const q = vec2(turn.sub(STAMP.turn[0]).div(STAMP.turn[1]), float(STAMP.way[0]).sub(s).div(STAMP.way[1])).toVar();
      const stamped = texture(stamp.texture, q).toVar();
      const on = step(abs(q.x.sub(0.5)), 0.5).mul(step(abs(q.y.sub(0.5)), 0.5)).mul(isWall);
      metal.assign(mix(metal, mix(deep, hot, stamped.b), stamped.a.mul(on).mul(0.92)));
      metal.addAssign(mix(frost, hot, smoothstep(0.7, 1, heard)).mul(heard.pow(3)).mul(inside).mul(0.9));
      const seam = smoothstep(0.012, 0.02, abs(fract(s.div(1.9)).sub(0.5)).mul(1.9)).oneMinus().add(smoothstep(0.012, 0.02, abs(fract(turn.mul(6)).sub(0.5)).mul(4)).oneMinus());
      metal.mulAssign(seam.min(1).mul(0.8).mul(isTail).oneMinus());
      // The glass has the past lit behind it.
      const bars = smoothstep(0.18, 0.32, abs(fract(turn.mul(BLADES * 2)).sub(0.5))).oneMinus();
      const facing = clamp(dot(m.n, m.toEye), 0, 1).toVar();
      const body = mix(mix(stops[0].mul(0.8), stops[2], 0.3), stops[0], bars.mul(0.4)).add(white.mul(heard.pow(2)).mul(bars).mul(0.8)).mul(smoothstep(0.2, 0.9, facing).mul(0.35).add(0.75));
      const glass = mix(body, room(reflect(m.toEye.negate(), m.n), float(0.05)), pow(facing.oneMinus(), 2).mul(0.6).add(0.2));
      const struckHere = hot.mul(exp(s.sub(ring).div(0.16).pow(2).negate())).mul(1.6).add(vec3(exp(s.sub(ring).div(0.05).pow(2).negate())));
      return mix(metal, glass, isGlass).add(struckHere);
    } });

    // What is under it, in one as well: a dark drum, hot below the louvres where they are open;
    // the burner round the fan, as hot as what goes in; and still blades behind the fan.
    add(turnedOf([[[4.3, 1], [4.3, -3.7]], [[3.54, -0.95], [3.54, -0.1]], [[3.3, -0.9], [0.9, -0.9]]].map((points) => ({ points, from: 0 })), 200), { colour: (m) => {
      const [turn, s, part] = [m.at.x, m.at.y, m.at.z];
      const isBurner = step(0.5, part).mul(step(part, 1.5)).toVar();
      const live = ears.heard(bandAt(turn.sub(spin.mul(isBurner)))).max(struck).toVar();
      const drum = mix(deep, hot.mul(1.3), smoothstep(0.1, 0.9, live).mul(smoothstep(2.6, 2.8, s)).mul(smoothstep(3, 4.6, s).oneMinus()));
      const cell = smoothstep(0.44, 0.47, abs(fract(turn.mul(BLADES * 2)).sub(0.5))).oneMinus();
      const burner = mix(deep, mix(hot.mul(0.7), mix(hot, vec3(1), 0.35).mul(1.3), smoothstep(0.55, 1, live)), cell.mul(live.mul(0.5).add(0.5)));
      const vane = smoothstep(0.2, 0.5, abs(fract(turn.mul(40).add(s.mul(0.5))).sub(0.5)));
      const still = mix(deep.mul(0.4), frost.mul(0.55), vane.mul(smoothstep(0, 2.4, s).oneMinus()).mul(0.7));
      return mix(mix(drum, burner, isBurner), still, step(1.5, part));
    } });

    // The fan. A blade stands from the hub to as far as it is loud.
    const bladeLevel = (k) => ears.heard(bandAt(k.add(0.5).div(BLADES))).max(struck);
    const blade = (u, v, k) => {
      const long = mix(float(0.5), float(1), bladeLevel(k).min(1).mul(reach).min(1));
      const w = v.mul(long).toVar();
      const r = mix(float(HUB - 0.05), float(TIP), w).toVar();
      const x = u.sub(0.5).toVar();
      const tip = float(1).sub(pow(v, 9)).max(0).sqrt();
      const chord = mix(float(0.62), float(1.12), smoothstep(0, 0.8, w)).mul(tip.mul(0.9).add(0.1));
      const steep = mix(float(0.5), float(1.05), w);
      const swept = sin(w.mul(3.4)).mul(0.16).sub(w.mul(w).mul(0.34));
      const camber = x.mul(x).mul(4).oneMinus().mul(0.14).mul(chord);
      const side = x.mul(chord).mul(sin(steep)).add(camber.mul(cos(steep))).add(swept);
      const deepness = x.mul(chord).mul(cos(steep)).negate().add(camber.mul(sin(steep))).sub(0.35);
      const turn = k.div(BLADES).add(spin).mul(Math.PI * 2).add(side.div(r)).toVar();
      return vec3(cos(turn).mul(r), sin(turn).mul(r), deepness);
    };
    add(netOf(8, 26, BLADES), { place: blade, colour: (m) => {
      const level = bladeLevel(floor(m.at.z.add(0.5))).toVar();
      const lit = chrome(m, m.n, float(0.05)).mul(smoothstep(0, 0.35, m.at.y).mul(0.5).add(0.5));
      const edge = smoothstep(0.93, 0.97, m.at.y).mul(smoothstep(0.5, 0.9, level));
      return mix(lit, hot.mul(1.1), edge);
    } });
    // Its hub, with a turn of paint on it, to see from afar whether it goes round.
    add(turnedOf([{ points: smooth(NOSE, 40) }], 120), { colour: (m) => {
      const swirl = fract(m.at.x.sub(spin).add(m.at.y.mul(0.42))).toVar();
      const wide = m.at.y.mul(0.09).add(0.05);
      const paint = smoothstep(-0.004, 0.004, abs(swirl.sub(0.5)).sub(wide)).oneMinus().mul(step(m.at.y, 1.75));
      const shine = chrome(m, m.n, float(0.02));
      return mix(shine, hot.mul(dot(m.n, normalize(vec3(-0.4, 0.8, 0.5))).mul(0.4).add(0.75)).add(shine.mul(0.12)), paint);
    } });
    // The louvres, hinged at the front.
    const vane = (u, v, k) => {
      const live = ears.heard(bandAt(k.add(0.5).div(VANES))).max(struck).min(1.1).mul(reach);
      const open = live.mul(0.8).add(0.03);
      const long = v.mul(1.78);
      const r = sin(open).mul(long).add(4.7).toVar();
      const turn = k.add(0.5).add(u.sub(0.5).mul(0.9)).div(VANES).mul(Math.PI * 2);
      return vec3(cos(turn).mul(r), sin(turn).mul(r), cos(open).mul(long).negate().sub(1.8));
    };
    add(netOf(4, 6, VANES), { place: vane, colour: (m) => {
      // Each has a pressed edge, and two rivets by its hinge.
      const [x, y] = [abs(m.at.x.sub(0.5)), m.at.y];
      const pressed = smoothstep(0.006, 0.012, abs(max(x.sub(0.4).mul(0.35), abs(y.sub(0.5)).sub(0.44)))).oneMinus();
      const rivet = smoothstep(0.035, 0.05, length(vec2(x.sub(0.28).mul(0.36), y.sub(0.13))).mul(2)).oneMinus();
      const top = chrome(m, m.n, float(0.02)).mul(pressed.mul(0.45).oneMinus()).mul(rivet.mul(0.5).oneMinus());
      return mix(mix(deep, hot, y.oneMinus().mul(0.8)), top, m.outer.oneMinus());
    } });
    group.add(engine);

    // ---- the page ----------------------------------------------------------------------------

    const print = sheetOf(draw);
    group.add(page.sheet((p) => Fn(() => {
      const marks = texture(print.texture, vec2(p.x.div(page.aspect), p.y).add(0.5)).toVar();
      const far = smoothstep(-0.7, 0.75, p.y.negate().add(p.x.mul(0.35))).toVar();
      const mist = mx_noise_float(vec2(p.x.mul(1.2).add(p.y), p.y.mul(3))).mul(0.12);
      const ground = mix(mix(background, vec3(1), light.mul(0.8)), mix(background, stops[0], mix(0.3, 0.75, light)), far.add(mist).clamp(0, 1));
      return mix(mix(ground, mix(stops[0], stops[2], 0.45), marks.r.mul(0.6)), mix(ink, background, light.mul(0.25).add(0.08)), marks.b);
    })(), { order: 0, depth: 1 }));

    function draw(ctx, w, h) {
      ctx.globalCompositeOperation = 'lighter';
      const d = pen(ctx, w, h, c.pixelRatio.value * c.u.lineWidth.value);
      const half = w / h / 2;
      d.ink('#ff0000');
      // The engine from the side, larger than life.
      const s = 0.12;
      const [x0, y0] = [half - 0.95, 0.12];
      for (const outline of [WALL, GLASS, WAIST, TAIL, NOSE]) for (const up of [1, -1]) d.line(smooth(outline, 40).map(([r, z]) => [x0 - z * s, y0 + r * s * up]));
      for (let x = -half; x < half; x += 0.06) {
        d.line([[x, y0], [x + 0.04, y0]]);
        d.line([[x + 0.048, y0], [x + 0.052, y0]]);
      }
      for (const z of [2.2, 0.95, -1, -1.8, -3.6, -10.6]) d.line([[x0 - z * s, y0 - 0.62], [x0 - z * s, y0 + 0.62]]);
      d.ink('#0000ff');
      const say = (text, x, y, size, face = 'tiny', align = 'left') => letter(ctx, text, { x: d.X(x), y: d.Y(y), size: size * h, face, align });
      say('HYPER', -half + 0.045, -0.375, 0.04, 'wide');
      say('SURGE', -half + 0.045, -0.427, 0.04, 'wide');
    }

    const grey = mix(ink, background, light.mul(0.15).add(0.05));
    const notes = createFigures(page, { inks: [mix(ink, background, 0.4), grey, grey], order: 6, lines: 40, rings: 2, figures: 200 });
    group.add(...notes.meshes);
    // Its instruments: how fast it goes, and what each stretch of the fan is taking in.
    function tell(pixel) {
      const half = c.resolution.value.x / c.resolution.value.y / 2;
      notes.begin(pixel);
      const right = half - 0.045;
      notes.say(`FAN ${(speed * 60).toFixed(1).padStart(4, '0')} RPM`, right - 0.13, 0.44, 0.0105);
      if (half > 0.62) for (let i = 0; i < BANDS; i++) {
        const y = 0.41 - i * 0.0165;
        notes.say(String(i + 1).padStart(2, '0'), right - 0.13, y, 0.0085, 1);
        notes.line([[right - 0.105, y + 0.004], [right - 0.105 + 0.105 * Math.min(ears.now[i], 1), y + 0.004]]);
      }
      notes.end();
    }

    let dropped = 99;
    let was = 0;
    let laid = '';
    let speed = 0;
    return [{
      object: group,
      setRows: (count) => { shown.value = Math.min((count / WHOLE) * KEEPS, KEEPS - 4); },
      frame: ({ dt }, ridge) => {
        page.frame();
        ears.update(ridge, dt);
        past.update();
        const drop = c.signals.drop.value;
        dropped = drop > was + 0.3 ? 0 : dropped + dt;
        was = drop;
        ring.value = dropped * 11;
        struck.value = Math.max(0, 1 - Math.max(0, dropped - 0.25) / 0.7) ** 1.5;
        const { x, y } = c.resolution.value;
        const now = `${x} ${y} ${c.u.lineWidth.value}`;
        if (now !== laid && !print.fit(x, y)) print.paint();
        laid = now;
        const loud = ears.now.reduce((a, b) => a + b, 0) / BANDS;
        speed += (0.03 + loud * 0.16 + struck.value * 0.5 - speed) * (1 - Math.exp(-dt / 0.6));
        spin.value = (spin.value + speed * dt) % 1;
        tell(c.pixelRatio.value / y);
      },
      dispose: () => {
        for (const each of [page, ears, past, print, stamp, notes]) each.dispose();
        for (const { geometry, material } of meshes) { geometry.dispose(); material.dispose(); }
      },
    }];
  },
};
