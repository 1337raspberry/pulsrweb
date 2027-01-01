// A great metal shell, its mouth turned to the reader. A shell grows at its lip, so its winding
// is its past: the lip is the live spectrum at full size, a kick is a row of spines, and all of
// it winds away round the spire, smaller at every turn. The inside is mother of pearl. A drop
// sends one great ruffle from the lip to the tip.
import { Group, Vector3 } from 'three/webgpu';
import { Fn, abs, clamp, cos, dot, exp, float, fract, length, mix, normalize, pow, reflect, sin, smoothstep, texture, uniform, vec2, vec3 } from 'three/tsl';
import { FLAT, createEars, createPage, sheetOf } from '../print/print.js';
import { DOWN, FOOT, LONG, OUT, SEAM, SHRINKS, TURNS, sizeAt, windingAt } from '../print/conch-winding.js';
import { formOf, netOf } from '../print/metal-form.js';
import { createSoftPast } from '../print/soft-past.js';
import { createFigures } from '../print/metal-figures.js';
import { taking } from '../lib/ridge-rays.js';
import { pen } from '../print/metal-hud.js';
import { letter } from '../print/lettering.js';

const BANDS = 11;
const KEEPS = 420;
// Rows of sound to one turn of the shell, and the rows setting that shows them all.
const ROWS = 88;
const WHOLE = 150;
// The mouth's size in units, and how the shell lies: turned about each axis, and its tip's place.
const SIZE = 3.35;
const LIES = { x: 0.3, y: -0.08, z: 0.86, at: [-3.5, 3.0, -1.5] };
// How far a spine stands out at its loudest, on the shoulder and at the foot, and how far the
// ribs do in silence, for a section of 1.
const STANDS = [1.05, 0.5];
const RIBS = 0.07;
const USUAL_PEAK = 0.6;
const USUAL_SPACING = 0.38;
// A drop's ruffle: how fast it winds, in turns a second, how long it is and how far it stands out.
const RUFFLE = { fast: 1.9, long: 0.045, stands: 0.55 };

// The places told of beside it, in turns back from the lip.
const TOLD = [0, 2.5, 1.5, 0.5];
// The band whose spines they are the points of.
const TOLD_BAND = 3;

export default {
  name: 'conch',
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
    const past = createSoftPast(ears);
    const { stops, background, light, ink } = c;
    const rows = c.u.spacing.div(USUAL_SPACING).mul(1 / ROWS);
    const peak = c.u.peak.div(USUAL_PEAK);
    const shown = uniform(KEEPS);
    const ruffle = uniform(99);

    // The band of a place round the section, bass on the shoulder; the level heard there so many
    // turns back; and how far a spine stands out.
    const bandOf = (u) => clamp(u.mul(1.45).sub(0.04), 0, 1);
    const levelAt = (u, turns) => {
      const back = turns.div(rows).toVar();
      return past.at(bandOf(u), back).mul(smoothstep(shown.mul(0.75), shown, back).oneMinus());
    };
    const struckAt = (turns) => exp(turns.sub(ruffle).div(RUFFLE.long).pow(2).negate());
    const spines = (u, turns) => {
      const band = bandOf(u).toVar();
      const x = fract(band.mul(BANDS).min(BANDS - 0.01)).sub(0.5).mul(2);
      const ridge = pow(x.mul(x).oneMinus().max(0), 1.5);
      const outer = smoothstep(0, 0.06, u).mul(smoothstep(0.66, 0.76, u).oneMinus());
      const stands = levelAt(u, turns).pow(1.7).mul(peak).mul(mix(...STANDS, band)).add(RIBS);
      return ridge.mul(stands.add(struckAt(turns).mul(RUFFLE.stands))).mul(outer);
    };
    // The winding runs a little slower near the lip, where it is seen from nearest.
    const turnsAt = (v) => v.mul(v).mul(0.4).add(v.mul(0.6)).mul(TURNS);
    const shell = (u, v) => {
      const turns = turnsAt(v).toVar();
      const g = exp(turns.mul(Math.log(SHRINKS))).mul(SIZE).toVar();
      const a = u.mul(-Math.PI * 2).add(SEAM).toVar();
      const flare = exp(turns.max(0).mul(-16)).mul(0.22);
      const r = spines(u, turns).add(1).add(flare).toVar();
      const x = cos(a).mul(r).add(OUT).toVar();
      const y = sin(a).mul(r).mul(LONG).sub(smoothstep(-1, 0.2, sin(a)).oneMinus().mul(FOOT)).sub(DOWN);
      const t = turns.mul(Math.PI * 2).toVar();
      return vec3(cos(t).mul(x), y, sin(t).negate().mul(x)).mul(g);
    };

    // The room it lies in, looking along `d`: an evening sky down to a bright, hard horizon, a
    // dark ground that is lit again from far below, a window and a long lamp.
    const dark = mix(background.mul(0.22), ink.mul(0.35), light);
    const pale = mix(stops[2], vec3(1), light.mul(0.7));
    // Where a palette's colours are much the same, its lower two are taken darker, or there is
    // nothing for the metal to mirror.
    const alike = smoothstep(0.2, 0.75, length(stops[2].sub(stops[0]))).oneMinus();
    const [low, middle] = [stops[0].mul(mix(1, 0.1, alike)), stops[1].mul(mix(1, 0.42, alike))];
    const room = Fn(([d, soft]) => {
      const y = d.y.add(sin(d.x.mul(4).add(1)).mul(0.07)).toVar();
      const above = mix(mix(pale.mul(1.15), middle, smoothstep(0.02, 0.32, y)), low, smoothstep(0.24, 0.8, y)).toVar();
      const below = mix(dark, low.mul(0.62), smoothstep(0.08, 0.7, y.negate())).toVar();
      below.addAssign(middle.mul(smoothstep(0, soft.add(0.09), abs(y.add(0.6).add(d.x.mul(0.25)))).oneMinus()).mul(0.85));
      below.addAssign(pale.mul(smoothstep(0.01, soft.add(0.022), abs(y.add(0.66).add(d.x.mul(0.25)))).oneMinus()).mul(0.8));
      const lamp = smoothstep(float(0.9).sub(soft), 0.94, dot(d, normalize(vec3(-0.5, 0.75, 0.45))));
      const pane = smoothstep(0.1, soft.add(0.1), abs(d.x.sub(0.55))).oneMinus().mul(smoothstep(0.16, soft.add(0.16), abs(y.sub(0.36))).oneMinus()).mul(smoothstep(0.012, soft.add(0.022), abs(d.x.sub(0.55))));
      return mix(below, above, smoothstep(soft.negate(), soft, y)).add(vec3(1).mul(lamp)).add(pale.mul(pane).mul(0.75));
    }).setLayout(taking('eveningRoom', 'vec3', { d: 'vec3', soft: 'float' }));

    const body = formOf(netOf(BANDS * 24, 900), {
      place: shell,
      near: [0.0015, 0.0006],
      colour: (m) => {
        const turns = turnsAt(m.at.y).toVar();
        const facing = clamp(dot(m.n, m.toEye), 0, 1).toVar();
        const d = reflect(m.toEye.negate(), m.n).toVar();
        const level = levelAt(m.at.x, turns).toVar();
        const struck = struckAt(turns).toVar();
        const metal = room(d, float(0.02)).toVar();
        // Oil on the metal: a breath of the other colours where it turns away.
        const oil = sin(facing.mul(9).add(turns.mul(4))).mul(0.5).add(0.5);
        metal.assign(mix(metal, metal.mul(mix(stops[1], stops[0], oil).mul(1.5).add(0.25)), pow(facing.oneMinus(), 2).mul(0.5)));
        metal.addAssign(mix(stops[1], pale, struck).mul(level.pow(4).mul(0.22).add(struck.mul(0.8))));
        // Mother of pearl: its colours go round as it turns from the eye, and it is lit by the
        // sound at the lip and dark further in.
        const film = facing.mul(7).add(m.at.x.mul(8)).add(turns.mul(16)).toVar();
        const sheen = mix(mix(pale, middle, sin(film).mul(0.5).add(0.5)), low.mul(1.5), sin(film.add(2.1)).mul(0.5).add(0.5).pow(2).mul(0.75));
        const deep = exp(turns.mul(-9)).toVar();
        const inside = sheen.mul(facing.mul(0.75).add(0.3)).mul(deep).mul(level.mul(0.7).add(0.62)).add(room(d, float(0.12)).mul(0.22).mul(deep)).add(pale.mul(struck).mul(0.6)).toVar();
        const out = mix(inside, metal, m.outer).mul(mix(0.45, 1, smoothstep(0, 0.25, facing))).toVar();
        // The lip itself, where it is growing.
        const lip = smoothstep(0.004, 0.012, turns).oneMinus().mul(smoothstep(0.02, 0.08, m.at.x)).mul(smoothstep(0.7, 0.8, m.at.x).oneMinus());
        return mix(out, pale.mul(1.25), lip.mul(level.mul(0.8).add(0.2)));
      },
    });
    body.rotation.set(LIES.x, LIES.y, LIES.z, 'ZXY');
    group.add(body);

    // ---- the page ------------------------------------------------------------------------------

    const print = sheetOf(draw);
    group.add(page.sheet((p) => Fn(() => {
      const marks = texture(print.texture, vec2(p.x.div(page.aspect), p.y).add(0.5)).toVar();
      const haze = exp(p.sub(vec2(0.25, -0.12)).length().mul(-2)).toVar();
      const ground = mix(background, mix(stops[0], vec3(1), light.mul(0.55)), haze.mul(mix(0.42, 0.8, light)));
      return mix(mix(ground, mix(stops[1], ink, light.mul(0.4)), marks.r.mul(0.42)), mix(stops[2], ink, light), marks.b);
    })(), { order: 0, depth: 1 }));
    const strong = mix(stops[2], ink, light);
    const notes = createFigures(page, { inks: [mix(background, strong, 0.7), strong, strong], order: 6, lines: 16, rings: 6, figures: 160 });
    group.add(...notes.meshes);

    function draw(ctx, w, h) {
      ctx.globalCompositeOperation = 'lighter';
      const d = pen(ctx, w, h, c.pixelRatio.value * c.u.lineWidth.value);
      const half = w / h / 2;
      // The rule it grows by: one curve, and the squares it is stepped out on.
      d.ink('#ff0000');
      const [x0, y0] = [half * 0.3, -0.02];
      const out = (turns) => 0.92 * sizeAt(turns);
      const at = (turns) => [x0 + Math.cos(turns * Math.PI * 2 + 0.5) * out(turns), y0 + Math.sin(turns * Math.PI * 2 + 0.5) * out(turns)];
      d.line(Array.from({ length: 700 }, (_, i) => at((i / 700) * 6 - 0.8)));
      for (let k = -3; k < 20; k++) {
        const t = k / 4;
        d.line([at(t), at(t + 0.25)]);
        if (k % 2 === 0) d.line([at(t), at(t + 0.5)]);
      }
      for (let k = 0; k < 4; k++) {
        const [x, y] = at(k / 4);
        d.ring(x, y, 0.008);
      }
      d.ink('#0000ff');
      const say = (text, x, y, size, face = 'tiny', align = 'left') => letter(ctx, text, { x: d.X(x), y: d.Y(y), size: size * h, face, align });
      say('CONCH', -half + 0.045, -0.425, 0.04, 'wide');
      say('INNER SIGNAL POSITION LOST', -half + 0.045, -0.452, 0.0105);
      say('TRACKING RESONANCE CASCADE', -half + 0.045, -0.471, 0.0105);
    }

    // Where a place on the shell is on the page, in heights.
    const at = new Vector3();
    function seenAt(camera, u, turns, stands) {
      at.fromArray(windingAt(u, turns, stands)).multiplyScalar(SIZE).applyMatrix4(body.matrixWorld).project(camera);
      return [(at.x * c.resolution.value.x) / c.resolution.value.y / 2, at.y / 2];
    }
    // How long ago each turn was heard, told at its shoulder.
    function tell(camera, seconds) {
      notes.begin(c.pixelRatio.value / c.resolution.value.y);
      const half = c.resolution.value.x / c.resolution.value.y / 2;
      if (half > 0.62) TOLD.forEach((turns, k) => {
        const back = (turns * ROWS * USUAL_SPACING) / c.u.spacing.value;
        const level = [-2, -1, 0, 1, 2].reduce((sum, m) => sum + ears.was(TOLD_BAND, Math.max(0, back + m)) / 5, 0);
        const stands = RIBS + (STANDS[0] + (STANDS[1] - STANDS[0]) * (TOLD_BAND / BANDS)) * level ** 1.7 * (c.u.peak.value / USUAL_PEAK);
        const [x, y] = seenAt(camera, ((TOLD_BAND + 0.5) / BANDS + 0.04) / 1.45, turns, stands);
        const ago = (turns * ROWS * (USUAL_SPACING / c.u.spacing.value)) / Math.max(c.u.speed.value, 1);
        const [tx, ty] = k ? [-half + 0.045, 0.43 - (k - 1) * 0.045] : [half - 0.2, -0.43];
        const text = k ? `${turns.toFixed(1)} WHORLS: ${ago.toFixed(1)}S GONE` : 'TRACE: LIVE';
        notes.ring(x, y, 0.02, 1, seconds * 0.1);
        const wide = notes.say(text, tx, ty, 0.0105, 0);
        const from = k ? tx + wide + 0.012 : tx - 0.012;
        const bend = k ? from + 0.03 : from - 0.03;
        notes.line([[from, ty + 0.005], [bend, ty + 0.005], [x, y]]);
      });
      notes.end();
    }

    let dropped = 99;
    let was = 0;
    let laid = '';
    return [{
      object: group,
      setRows: (count) => { shown.value = Math.min((count / WHOLE) * KEEPS, KEEPS - 4); },
      frame: ({ dt, seconds, camera }, ridge) => {
        page.frame();
        ears.update(ridge, dt);
        past.update();
        const { x, y } = c.resolution.value;
        const drop = c.signals.drop.value;
        dropped = drop > was + 0.3 ? 0 : dropped + dt;
        was = drop;
        ruffle.value = dropped * RUFFLE.fast - 0.05;
        // A narrow picture has the shell smaller and more upright.
        const narrow = Math.min(1, x / y / 1.45);
        body.scale.setScalar(narrow);
        body.position.set(LIES.at[0] * narrow, LIES.at[1] * (0.5 + narrow * 0.5), LIES.at[2]);
        body.updateMatrixWorld(true);
        const now = `${x} ${y} ${c.u.lineWidth.value}`;
        if (now !== laid && !print.fit(x, y)) print.paint();
        laid = now;
        tell(camera, seconds);
      },
      dispose: () => {
        for (const each of [page, ears, past, print, notes, body.geometry, body.material]) each.dispose();
      },
    }];
  },
};
