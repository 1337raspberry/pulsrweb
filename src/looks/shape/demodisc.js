// The menu of a console magazine's demo disc: ribbons of chrome in very few polygons run away
// down a tunnel, each a band of the sound that is slammed in where it is loud, so what was
// heard travels off along the metal; in front turns a wheel of small screens, each showing the
// sound in its own crude way, the chosen one's number standing huge in the corner with the
// live spectrum in it. All of it is drawn a few hundred lines tall, its corners snapped to
// whole pixels and its textures laid on without perspective, in fifteen-bit colour with an
// ordered dither, then blown up in hard squares.
import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Group, HalfFloatType, Mesh, NearestFilter, PerspectiveCamera, PlaneGeometry, RenderTarget, Scene, Vector2 } from 'three/webgpu';
import {
  Fn, abs, atan, cameraProjectionMatrix, cameraViewMatrix, clamp, cos, cross, exp, float, floor, fract, length, max, mix, mod, modelWorldMatrix, normalize, positionGeometry, select, sin, smoothstep, texture, uniform, varying, varyingProperty,
  vec2, vec3, vec4,
} from 'three/tsl';
import { follow } from '../lib/backdrop-kit.js';
import { dots } from '../print/bump-thread.js';
import { DOTS, TITLES, createShows } from '../print/demodisc-shows.js';
import { bayer4, toDisplay, toLinear } from '../lib/filter-kit.js';
import { letter } from '../print/lettering.js';
import { FLAT, createEars, createPage, sheetOf } from '../print/print.js';

// How many lines the picture is drawn in, and the fewest pixels across: a screen too narrow
// for those is given more lines instead.
const LINES = 240;
const NARROWEST = 330;
// How many shades each of the three colours has.
const SHADES = 31;
const RIBBONS = 14;
const BANDS = 28;
// The tunnel: its rings and how far apart they are, how wide it is, how far a loud band
// pushes in and how much further where it is live, at the near end, how many of its rings
// show the live sound, and how many rows of history lie between two of the others.
const RINGS = 34;
const STEP = 0.95;
const ROUND = 2.75;
const PUSH = 1.65;
const SLAM = 0.3;
const LIVE = 2;
const ROWS_A_RING = 2.6;
const SCREENS = TITLES.length;
// The wheel turns on by a screen after this many beats, taking about TURN seconds, and on a
// drop goes the whole way round as well.
const BEATS = 16;
const TURN = 0.2;
// How long a drop's burst takes to fade to a third, in seconds, how much wider it throws the
// view open, in degrees, and how fast its light runs down the tunnel, in rings a second.
const BURST = 0.4;
const OPENS = 26;
const RUNS = 30;
// The view, in degrees, and how far the bass knocks the eye forward, in units.
const VIEW = 68;
const KNOCK = 0.34;
// The great figures: how tall, how far they stand from the left and the foot, in the small
// picture's pixels, and how long they take to slide in, in seconds.
const FIGURE = 86;
const INSET = 12;
const STANDS = 28;
const SLIDES = 0.09;
// The fewest pixels across that have room for a title beside the figures.
const ROOMY = 360;
// The reach setting's value at which the ribbons go as far as is said here, and the rows
// setting's at which the past is as long.
const PEAK = 0.6;
const ROWS = 100;

export default {
  name: 'demodisc',
  // The ridge is not drawn: the tunnel stands in for it.
  ridge: false,
  page: true,
  layout: FLAT,
  place: ({ along, height }) => vec3(along, height, 0),
  extras(c) {
    const { stops, background, ink, light, time, signals, u } = c;
    const group = new Group();
    const page = createPage(c);
    const ears = createEars(BANDS, { keeps: 128 });
    const made = [];
    const world = new Scene();
    world.background = new Color(0);
    const eye = new PerspectiveCamera(VIEW, 1.5, 0.05, 80);
    const target = new RenderTarget(360, LINES, { type: HalfFloatType, minFilter: NearestFilter, magFilter: NearestFilter, generateMipmaps: false, depthBuffer: true });
    // The small picture's own size, in its pixels.
    const grain = uniform(new Vector2(360, LINES));
    const past = uniform(1);
    const burst = uniform(0);
    // How many rings down the tunnel a drop's light has got.
    const running = uniform(1e3);
    const reach = u.peak.div(PEAK);

    // What the palette's colours are used for. On a dark one its first stop is the sky and the
    // others the heat; on a light one the same, let down with the ground's own, so that even a
    // palette of nothing but black comes out as metal.
    const roles = {
      cool: mix(stops[0], mix(background, stops[0], 0.62), light),
      hot: mix(stops[1], mix(background, stops[1], 0.86), light),
      gold: mix(stops[2], mix(background, stops[2], 0.6), light),
      night: mix(background, mix(background, stops[0], 0.92).mul(0.5), light),
      glare: mix(vec3(0.86, 0.93, 1), vec3(1), light),
    };
    const { cool, hot, gold, glare } = roles;
    // What things fade into far off.
    const haze = mix(mix(background, cool, 0.3), mix(background, vec3(1), 0.4), light);

    // ---- drawing as such machines did ----------------------------------------------------------

    // Corners land on whole pixels, so everything trembles as it moves. What is behind the eye
    // has no place on the screen, and is left as it is.
    const snapped = (clip) => {
      const to = floor(clip.xy.div(max(clip.w, 1e-3)).mul(grain).mul(0.5).add(0.5)).div(grain).mul(2);
      return select(clip.w.greaterThan(0.1), vec4(to.mul(clip.w), clip.zw), clip);
    };
    // The wheel stands in the near half of the depth and the tunnel in the far one, so that no
    // ribbon, however far in, comes across a screen.
    const before = (clip) => vec4(clip.xy, clip.z.mul(0.5), clip.w);
    const behind = (clip) => vec4(clip.xy, clip.z.add(clip.w).mul(0.5), clip.w);
    const material = (flags) => {
      const m = page.plain({ transparent: false, side: DoubleSide });
      Object.assign(m, { depthTest: true, depthWrite: true }, flags);
      made.push(m);
      return m;
    };
    const add = (geometry, m, order = 0) => {
      const mesh = new Mesh(geometry, m);
      mesh.frustumCulled = false;
      mesh.renderOrder = order;
      world.add(mesh);
      made.push(geometry);
      return mesh;
    };

    // What the chrome mirrors: a picture 32 dots square, a deep sky over a white-hot horizon and
    // burning ground.
    const mirrored = (uv) => {
      const q = floor(uv.mul(32)).add(0.5).div(32).toVar();
      const wavy = q.y.add(sin(q.x.mul(9)).mul(0.05)).toVar();
      const above = mix(mix(glare, cool.mul(1.5), smoothstep(0.5, 0.64, wavy)), mix(cool.mul(0.12), mix(background, cool, 0.7), light), smoothstep(0.62, 0.95, wavy));
      const under = mix(mix(vec3(0.05, 0, 0.02), stops[1].mul(0.45), light), mix(hot, gold.mul(1.25), smoothstep(0.4, 0.5, wavy)), smoothstep(0.05, 0.4, wavy));
      return select(wavy.greaterThan(0.5), above, under);
    };

    // ---- the tunnel -----------------------------------------------------------------------------

    {
      const at = [];
      const index = [];
      for (let r = 0; r < RIBBONS; r++) {
        for (let k = 0; k < RINGS; k++) {
          const first = at.length / 3;
          // Every length has corners of its own, so that each is shaded apart from the next.
          for (const [i, x] of [[k, -1], [k, 0], [k, 1], [k + 1, -1], [k + 1, 0], [k + 1, 1]]) at.push(r, i, x);
          index.push(first, first + 1, first + 3, first + 1, first + 4, first + 3, first + 1, first + 2, first + 4, first + 2, first + 5, first + 4);
        }
      }
      const geometry = new BufferGeometry();
      geometry.setAttribute('position', new Float32BufferAttribute(at, 3));
      geometry.setIndex(index);
      const m = material();
      // The bass is at the foot and the treble overhead, the same to both sides.
      const bandOf = (r) => abs(fract(r.add(0.5).div(RIBBONS).add(0.5)).sub(0.5)).mul(2);
      const backOf = (k) => k.sub(LIVE).max(0).mul(ROWS_A_RING).mul(past);
      const ribbon = (r, k, x) => {
        const level = ears.at(bandOf(r), backOf(k)).toVar();
        const far = k.mul(STEP).toVar();
        const angle = r.add(0.5).add(x.mul(0.36)).div(RIBBONS).mul(Math.PI * 2).sub(Math.PI / 2).add(far.mul(0.035)).add(sin(far.mul(0.09).add(time.mul(0.22))).mul(0.25));
        // At the near end it is slammed in further than it stands once it is on its way.
        const push = level.mul(PUSH).mul(reach).mul(smoothstep(LIVE, LIVE + 4, k).oneMinus().mul(SLAM).add(1));
        const radius = float(ROUND).sub(push).max(0.55).sub(abs(x).oneMinus().mul(level.mul(0.1).add(0.12)));
        const sway = vec2(sin(far.mul(0.13).add(time.mul(0.3))), cos(far.mul(0.11).add(time.mul(0.23)))).mul(far.mul(far).mul(0.0042));
        return vec3(cos(angle).mul(radius).add(sway.x), sin(angle).mul(radius).add(sway.y), far.negate().add(0.35));
      };
      const vMirror = varyingProperty('vec3', 'vMirror');
      const vPlate = varyingProperty('vec3', 'vPlate');
      const vFar = varyingProperty('vec3', 'vFar');
      m.vertexNode = Fn(() => {
        const [r, k, x] = [positionGeometry.x, positionGeometry.y, positionGeometry.z];
        const p = ribbon(r, k, x).toVar();
        const along = ribbon(r, k.add(1), x).sub(ribbon(r, k.sub(1).max(0), x));
        const across = ribbon(r, k, x.add(0.6)).sub(ribbon(r, k, x.sub(0.6)));
        const n = normalize(cross(across, along));
        const turned = cameraViewMatrix.mul(vec4(n, 0)).xyz;
        const clip = snapped(cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(p, 1)))).toVar();
        // Multiplied by the depth and divided by it again at each pixel, a texture's place runs
        // straight from corner to corner across the screen, as it did with no perspective: the
        // plates swim and buckle.
        const uv = turned.xy.mul(0.48).add(0.5).add(vec2(0, sin(k.mul(0.8).sub(time.mul(1.1))).mul(0.12)));
        vMirror.assign(vec3(uv, 1).mul(clip.w));
        vPlate.assign(vec3(x.mul(0.5).add(0.5), k.add(ears.phase.add(ears.cuts).mul(-1 / ROWS_A_RING).mod(64)), 1).mul(clip.w));
        vFar.assign(vec3(k, abs(x), ears.at(bandOf(r), backOf(k))));
        return behind(clip);
      })();
      m.fragmentNode = Fn(() => {
        const level = vFar.z;
        const rgb = mirrored(clamp(vMirror.xy.div(vMirror.z), 0, 0.999)).mul(0.86).toVar();
        // Its plates: a seam across every length, a chevron on every other, a rivet to a side, all
        // running with the sound.
        const plate = vPlate.xy.div(vPlate.z).toVar();
        const q = floor(vec2(plate.x, fract(plate.y)).mul(vec2(12, 16))).toVar();
        const seam = q.y.lessThan(1);
        const rivet = q.x.equal(1).or(q.x.equal(10)).and(q.y.equal(3).or(q.y.equal(13)));
        const chevron = mod(q.y.add(abs(q.x.sub(5.5))), 8).lessThan(3).and(mod(floor(plate.y), 4).lessThan(1)).and(q.x.greaterThan(1)).and(q.x.lessThan(10));
        rgb.mulAssign(select(seam, float(0.35), float(1)));
        rgb.assign(mix(rgb, gold.mul(1.1), select(chevron, float(0.6), float(0))));
        rgb.assign(mix(rgb, glare, select(rivet, float(0.4), float(0))));
        // Loud metal is hot along its edges, and hottest where it is live.
        const near = smoothstep(LIVE, LIVE + 3, vFar.x).oneMinus();
        rgb.assign(mix(rgb, mix(hot, gold, level).mul(1.35), smoothstep(0.55, 0.9, vFar.y).mul(smoothstep(0.25, 0.75, level))));
        rgb.addAssign(mix(hot, gold, 0.5).mul(near.mul(level.pow(2)).mul(mix(0.42, 0.12, light))));
        rgb.addAssign(glare.mul(exp(abs(vFar.x.sub(running)).mul(-0.55))).mul(burst.add(0.15)).mul(0.85));
        return vec4(mix(rgb, haze, smoothstep(RINGS * 0.35, RINGS, vFar.x)), 1);
      })();
      add(geometry, m);
    }

    // Behind it: the lamp at the tunnel's end, and the sound going out from it as a wheel of rays.
    {
      const m = material({ depthTest: false, depthWrite: false });
      m.vertexNode = vec4(positionGeometry.xy, 0.9999, 1);
      const p = varying(positionGeometry.xy);
      m.fragmentNode = Fn(() => {
        const q = vec2(p.x.mul(grain.x.div(grain.y)), p.y).sub(vec2(0.1, 0.02)).toVar();
        const r = length(q).toVar();
        const turn = fract(atan(q.y, q.x).div(Math.PI * 2).add(1).add(time.mul(0.01))).toVar();
        const ray = ears.at(abs(fract(turn.mul(4)).sub(0.5)).mul(2), r.mul(34).mul(past)).toVar();
        const rgb = mix(mix(cool.mul(0.75), cool, light), mix(background, vec3(1), light.mul(0.3)), smoothstep(0.1, 1.2, r)).toVar();
        rgb.addAssign(cool.mul(ray.pow(1.5)).mul(exp(r.mul(-1.2))).mul(mix(0.9, -0.45, light)));
        const lamp = exp(r.div(signals.level.mul(0.16).add(burst.mul(0.5)).add(0.1)).negate()).toVar();
        rgb.assign(mix(rgb.add(mix(hot, gold, exp(r.mul(-9))).mul(lamp).mul(1.8)), mix(rgb, mix(hot, gold, exp(r.mul(-6))), lamp.clamp(0, 1)), light));
        return vec4(rgb, 1);
      })();
      add(new PlaneGeometry(2, 2), m, -2);
    }

    // ---- the wheel of screens ---------------------------------------------------------------------

    const [across, down] = [DOTS[0] + 4, DOTS[1] + 4];
    const SIZE = [1.36, 1.02];
    const screens = createShows({ ears, time, signals, past, roles }).map((show) => {
      const m = material();
      const clip = snapped(cameraProjectionMatrix.mul(cameraViewMatrix).mul(modelWorldMatrix).mul(vec4(positionGeometry, 1)));
      const flat = varying(vec3(positionGeometry.xy.div(vec2(...SIZE)).add(0.5), 1).mul(clip.w));
      m.vertexNode = before(clip);
      const chosen = uniform(0);
      m.fragmentNode = Fn(() => {
        const uv = flat.xy.div(flat.z).toVar();
        const cell = floor(uv.mul(vec2(across, down))).toVar();
        const frame = cell.x.lessThan(2).or(cell.x.greaterThan(across - 3)).or(cell.y.lessThan(2)).or(cell.y.greaterThan(down - 3));
        const g = cell.sub(2).add(0.5).div(vec2(...DOTS)).clamp(0, 1).toVar();
        // Every other line of a screen a little darker, as a tube has it.
        const picture = show(g).mul(mix(0.62, 1.12, chosen)).mul(mod(cell.y, 2).mul(0.14).add(0.86));
        // The chosen one's frame burns, as bright as it is loud; the others' are steel.
        const steel = mix(cool, glare, uv.y).mul(0.9);
        const burning = mix(hot, gold, fract(uv.x.add(uv.y).sub(time.mul(0.8)))).mul(signals.level.mul(0.7).add(0.95));
        return vec4(select(frame, mix(steel, burning, chosen), picture), 1);
      })();
      return { mesh: add(new PlaneGeometry(...SIZE), m, 1), chosen };
    });

    // ---- lettering ----------------------------------------------------------------------------------

    // Set in the small picture's own pixels: red the plain letters, green the great figures and
    // blue what blinks. One sheet stays, and the other slides in with each screen.
    let now = 0;
    const sheets = [
      (ctx, w, h) => {
        ctx.fillStyle = '#f00';
        letter(ctx, 'DEMO DISC', { x: 14, y: 24, size: 12, weight: 0.24, track: 0.2 });
        dots(ctx, 'SEVEN OF THE HOTTEST NEW LOOKS', 14, 30);
        dots(ctx, 'EXCLUSIVE TO PULSRMAG', 14, 40);
        dots(ctx, 'NOT FOR RESALE', w - 14 - dots(null, 'NOT FOR RESALE', 0, 0), 12);
        ctx.fillStyle = '#00f';
        dots(ctx, 'PRESS START', w - 14 - dots(null, 'PRESS START', 0, 0), h - 19);
      },
      (ctx, w, h) => {
        const [title, note] = TITLES[now];
        ctx.fillStyle = '#0f0';
        letter(ctx, `0${now + 1}`, { x: INSET, y: h - STANDS, size: FIGURE, weight: 0.27, track: 0.09, stretch: 0.62, lean: 0.14 });
        ctx.fillStyle = '#f00';
        // Its words stand one under another beside the figures, or over them on a narrow screen.
        const foot = w < ROOMY ? h - STANDS - FIGURE - 20 : h - 40;
        const words = title.split(' ');
        words.forEach((word, i) => letter(ctx, word, { x: w - 14, y: foot - (words.length - 1 - i) * 16, size: 11, weight: 0.22, track: 0.2, align: 'right' }));
        dots(ctx, note, w - 14 - dots(null, note, 0, 0), foot + 5);
      },
    ].map((draw) => {
      const sheet = sheetOf((ctx, w, h) => {
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, w, h);
        ctx.globalCompositeOperation = 'lighter';
        draw(ctx, w, h);
        ctx.globalCompositeOperation = 'source-over';
      }, { mipmaps: false });
      sheet.texture.magFilter = NearestFilter;
      sheet.texture.minFilter = NearestFilter;
      sheet.fit(360, LINES);
      return sheet;
    });
    const slid = uniform(0);

    // ---- the picture ------------------------------------------------------------------------------------

    group.add(page.sheet((p) => Fn(() => {
      const uv = vec2(p.x.div(page.aspect).add(0.5), p.y.add(0.5)).clamp(0, 0.9999).toVar();
      const cell = floor(uv.mul(grain)).toVar();
      const seen = texture(target.texture, vec2(uv.x, uv.y.oneMinus())).level(0).rgb.toVar();
      // What is written at a pixel: red, green and blue as above. The figures come in from the left
      // and the title from the right.
      const blinks = select(fract(time.mul(0.8)).lessThan(0.62), float(1), float(0));
      const written = (from) => {
        const at = cell.add(0.5).add(from).toVar();
        const sliding = (by) => {
          const x = at.x.add(by).toVar();
          return texture(sheets[1].texture, vec2(x, at.y).div(grain)).level(0).rgb.mul(select(x.greaterThan(0).and(x.lessThan(grain.x)), float(1), float(0)));
        };
        const all = texture(sheets[0].texture, at.div(grain)).level(0).rgb.add(vec3(sliding(floor(slid).negate()).r, sliding(floor(slid)).g, 0));
        return all.greaterThan(0.45).select(vec3(1), vec3(0)).mul(vec3(1, 1, blinks));
      };
      const here = written(vec2(0)).toVar();
      const cast = written(vec2(-2, 2)).toVar();
      // The lettering throws a hard shadow; on a light palette a white one.
      const dark = max(cast.g, max(cast.r, cast.b).mul(0.85));
      seen.assign(mix(seen, mix(vec3(0), mix(background, vec3(1), 0.6), light), dark.mul(0.86)));
      // The great figures: hot at the foot and gold over, with the bands standing in them.
      const up = cell.y.sub(STANDS).div(FIGURE).toVar();
      const bars = mod(cell.x, 4).lessThan(3).and(up.lessThan(ears.heard(cell.x.sub(INSET - 2).div(FIGURE * 2.05).clamp(0, 1))));
      // White bars, or dark ones where the figures are themselves nearly white.
      const standing = mix(glare, background, smoothstep(0.7, 0.9, stops[1].dot(vec3(0.21, 0.72, 0.07))));
      const heavy = mix(mix(stops[1], stops[2], smoothstep(0.35, 1, up)).mul(mix(1.12, 1, light)), standing, select(bars, float(1), float(0)));
      seen.assign(mix(seen, heavy, here.g));
      seen.assign(mix(seen, mix(mix(ink, vec3(1), 0.6), ink, light), here.r));
      seen.assign(mix(seen, mix(gold, stops[1], light), here.b));
      const stepped = floor(toDisplay(clamp(seen, 0, 1)).mul(SHADES).add(bayer4(cell))).div(SHADES);
      return toLinear(stepped.clamp(0, 1));
    })()));

    // ---- from frame to frame ------------------------------------------------------------------------------

    let turned = 0;
    let goal = 0;
    let beatsSeen = null;
    let counted = 0;
    let falling = false;
    let knocked = 0;

    function move(dt) {
      const { beats, drop, beat } = signals;
      if (beatsSeen === null) beatsSeen = beats.value;
      counted += Math.max(beats.value - beatsSeen, 0);
      beatsSeen = beats.value;
      const falls = drop.value > 0.8 && !falling;
      falling = drop.value > 0.3;
      if (falls) {
        burst.value = 1;
        running.value = 0;
        goal += SCREENS;
      }
      if (counted >= BEATS || falls) { goal++; counted = 0; }
      burst.value = follow(burst.value, 0, dt, BURST);
      running.value = Math.min(running.value + RUNS * dt, 1e3);
      turned = follow(turned, goal, dt, TURN);
      slid.value = follow(slid.value, 0, dt, SLIDES);
      if (slid.value < 0.5) slid.value = 0;
      if (goal % SCREENS !== now) {
        now = goal % SCREENS;
        sheets[1].paint();
        slid.value = grain.value.x * 0.55;
      }
      // The eye is knocked forward by the bass, at once, and drawn back.
      knocked = Math.max(ears.now[1], ears.now[2], knocked * Math.exp(-dt / 0.12));
      screens.forEach(({ mesh, chosen }, i) => {
        const a = ((i - turned) / SCREENS) * Math.PI * 2;
        const near = Math.max(0, Math.cos(a)) ** 6;
        chosen.value = near > 0.6 ? 1 : 0;
        // The wheel lies tipped towards the eye, the chosen one to the fore.
        const narrow = Math.min(1, grain.value.x / grain.value.y / 1.45);
        mesh.position.set((0.66 * narrow) + Math.sin(a) * 2.3 * narrow, 0.32 + Math.cos(a) * -0.5 + Math.sin(a) * 0.5 + near * 0.42, -2.95 + Math.cos(a) * 1.35);
        mesh.rotation.set(-0.08 + beat.value * 0.05, Math.sin(a) * 0.75 - 0.12, Math.sin(a) * 0.22 - 0.05);
        mesh.scale.setScalar((0.95 + near * (0.3 + beat.value * 0.07)) * (0.5 + 0.5 * narrow));
      });
    }

    function draw(renderer) {
      const aspect = c.resolution.value.x / Math.max(1, c.resolution.value.y);
      const lines = Math.max(LINES, Math.round(NARROWEST / aspect));
      const wide = Math.round(lines * aspect);
      if (target.width !== wide || target.height !== lines) target.setSize(wide, lines);
      for (const sheet of sheets) sheet.fit(wide, lines);
      grain.value.set(wide, lines);
      eye.aspect = wide / lines;
      eye.fov = VIEW + OPENS * burst.value;
      eye.updateProjectionMatrix();
      eye.position.set(page.slide.value.x * -0.8, page.slide.value.y * -0.8, 1 - KNOCK * knocked);
      eye.rotation.set(page.slide.value.y * 0.3, page.slide.value.x * -0.3, 0);
      const was = renderer.getRenderTarget();
      const mrt = renderer.getMRT();
      renderer.setMRT(null);
      renderer.setRenderTarget(target);
      renderer.render(world, eye);
      renderer.setRenderTarget(was);
      renderer.setMRT(mrt);
    }

    return [{
      object: group,
      setRows: (rows) => { past.value = rows / ROWS; },
      frame: ({ renderer, dt }, ridge) => {
        page.frame();
        ears.update(ridge, dt);
        move(Math.max(dt, 0));
        if (renderer) draw(renderer);
      },
      ready: ({ renderer }) => { if (renderer) draw(renderer); },
      dispose: () => {
        page.dispose();
        ears.dispose();
        target.dispose();
        for (const each of [...sheets, ...made]) each.dispose();
      },
    }];
  },
};
