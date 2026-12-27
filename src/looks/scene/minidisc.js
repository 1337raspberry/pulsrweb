// The inside of a minidisc deck, seen from close to: a small disc turning in its cartridge over
// the rails, gears and boards that serve it, and behind it the deck's glass display with a bar
// for each band of the sound. The cartridge's lid is cut away where the music stands and left
// whole over the front, with the shutter slid open on it. The ridge is written round the
// disc: the live row stands along a radius of it, at its full height as it is heard, over the
// laser that writes it, and the disc carries it off round the turn, sinking, to be written
// over when it comes back. The display's light falls on everything, as much of it as there
// are segments lit, and the disc's grooves break it into colours (see lib/deck-light.js).
//
// What a scene takes is listed by slot, as in sea.js.
import { AdditiveBlending, BackSide, BoxGeometry, CanvasTexture, Color, CustomBlending, CylinderGeometry, FrontSide, Group, InstancedMesh, Mesh, MeshBasicNodeMaterial, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, RingGeometry, SRGBColorSpace, Vector3 } from 'three/webgpu';
import { Break, Discard, Fn, If, Loop, abs, atan, cameraProjectionMatrix, cameraViewMatrix, clamp, dot, exp, float, floor, fract, fwidth, instanceIndex, int, length, max, min, mix, mod, normalWorld, normalize, positionGeometry, positionWorld, reflect, refract, select, smoothstep, texture, uniform, uniformArray, uv, varying, vec2, vec3, vec4 } from 'three/tsl';
import { dither, follow } from '../lib/backdrop-kit.js';
import { createDeckLight, LASER, onFilm } from '../lib/deck-light.js';
import { GEARS, LABEL, SHELL, SHUTTER, WORM, buildLid, buildParts, buildShell, buildShutter, pinionAt } from '../lib/deck-parts.js';
import { APRON, BARS, DISC, GLASS, LIVE_AT, PITCH, SINKS, THINS, createBars, createSled, figures, shutterAt } from '../lib/deck-works.js';
import { mx_noise_float } from '../lib/noise.js';
import { taking } from '../lib/ridge-rays.js';

// How many of the oldest rows are sinking back into the disc.
const EBB = 95;
// How far past what it looks at the camera sees, in world units.
const SEEN = 120;
// Where the lens stands along the live row at the inner end of its travel, and how far that is.
const SLED = [5.1, 4.6];
// How much of what is under the disc shows through it, and how much it mirrors head on.
const CLEAR = 0.62;
const FILM = 0.2;
// A ray off the disc looks this many times for the ridge in its way.
const LOOKS = 12;
// The window's light looks this many times for the ridge in its way, by day, and the plastic
// holds back this much of a colour it is not for each unit of it crossed, and at each face of
// a ridge at full height.
const CASTS = 10;
const HOLDS = 1.1;
const FACE = 0.85;
// The line the laser draws as the sled runs trails it by this many seconds.
const TRAILS = 0.2;
// The lens jumps this far up on a beat, in world units, on a spring this stiff (turns a
// second) that settles in about this many seconds.
const TWITCH = 0.3;
const SPRING = 9;
const SETTLES = 0.13;
// How quickly the laser and the display's lamps follow the sound down, in seconds; up, at once.
const FALLS = 0.12;
// The display is this far out of focus, for each share of its distance past what is sharp.
const APERTURE = 0.26;
// The pilot lamps, in a row in the display's frame under the clock: how far along the frame
// each is from the glass's middle, which of the palette's colours it is and which part of the
// sound lights it. `PILOT` is how large each is, and the square it and its glow are drawn on.
const PILOTS = [[9.4, 0, 'bass'], [10.3, 1, 'mid'], [11.2, 2, 'treble']];
const PILOT = { radius: 0.13, square: 1.5 };
// The dust in the air: how many motes, and the box they drift in, as its middle and half its
// size.
const MOTES = 150;
const AIR = { at: [2.5, 3.6, 1], half: [15, 3.8, 12] };

// The label somebody wrote for the disc, in felt pen, `LABEL_PIXELS` to a world unit.
const LABEL_PIXELS = 150;
function writtenLabel() {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [LABEL.wide * LABEL_PIXELS, LABEL.high * LABEL_PIXELS];
  const g = canvas.getContext('2d');
  const [w, h] = [canvas.width, canvas.height];
  g.fillStyle = '#efece2';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#d4583a';
  g.fillRect(0, 0, w, h * 0.1);
  g.fillStyle = '#9db4c4';
  for (const y of [0.55, 0.88]) g.fillRect(w * 0.04, h * y, w * 0.92, 3);
  g.fillStyle = '#1b2350';
  const pen = (text, x, y, size, lean) => {
    g.save();
    g.translate(w * x, h * y);
    g.rotate(lean);
    g.font = `${size * h}px "Marker Felt", "Segoe Print", "Comic Neue", cursive`;
    g.fillText(text, 0, 0);
    g.restore();
  };
  pen('LOUD ONES', 0.06, 0.52, 0.38, -0.012);
  pen('do not tape over (again)', 0.07, 0.84, 0.23, -0.008);
  const drawn = new CanvasTexture(canvas);
  drawn.colorSpace = SRGBColorSpace;
  drawn.anisotropy = 8;
  return drawn;
}

const clear = () => ({ transparent: true, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: OneFactor, blendDstAlpha: OneMinusSrcAlphaFactor });

export default {
  name: 'minidisc',
  shapes: ['flat'],
  lines: ['polycarb'],
  objects: [],
  flows: ['away'],
  rules: { gravity: 26, liquid: false, ground: 0 },
  // From over the front of the cartridge, far enough back for all four of its corners.
  layout: { sleeve: false, azimuth: 3, tilt: 32, framing: 21, target: [0.9, 1.6, 0], reach: SEEN, orbit: { azimuth: [-60, 60], polar: [25, 86] } },
  build: (s) => {
    const { stops, ridge, signals } = s;
    const eye = s.camera.position;
    const { u } = ridge;
    const parts = buildParts(s.light.value > 0.5);
    const light = createDeckLight(s, { still: parts.still, random: s.random });
    const { day, pure, luma } = light;

    // ---- how the disc lies ---------------------------------------------------------------

    // How far round one row is from the next, and the disc's own turn: it goes round exactly
    // as fast as the rows do, so the relief is fixed to it.
    const share = max(u.rows.sub(1).add(APRON), 1);
    const step = float(Math.PI * 2).div(share);
    const turned = mod(ridge.cuts, share).add(ridge.phase).mul(step);
    const width = float(ridge.WIDTH).mul(ridge.wide);
    const rise = u.peak.mul(ridge.HEIGHT);
    const ringOf = (along) => mix(float(DISC.inner), float(DISC.outer), along);
    const roundOf = (x, z) => atan(z.negate(), x);
    // How much of its height a row `depth` rows back keeps as it is carried round (`sunkAt`).
    const sunk = (depth) => clamp(depth.div(max(u.rows.sub(1), 1)), 0, 1).oneMinus().pow(SINKS);
    // How far the plastic over the point `p` has thinned away to the bare disc, 0 to 1.
    const thinned = (p) => smoothstep(THINS[0], THINS[1], mod(roundOf(p.x, p.z).sub(LIVE_AT).add(0.25), Math.PI * 2).sub(0.25).div(Math.PI * 2));
    // The rows of a level `depth` rows back, as the sheet holds them: easing down at the end.
    const kept = (depth) => {
      const t = clamp(u.rows.sub(2).sub(depth).div(min(float(EBB), u.rows.sub(2).max(1))), 0, 1);
      return t.mul(t).mul(float(3).sub(t.mul(2)));
    };
    // How high the ridge stands over the point `p` of the disc.
    const standing = (p) => {
      const along = length(p.xz).sub(DISC.inner).div(DISC.outer - DISC.inner).toVar();
      const depth = mod(roundOf(p.x, p.z).sub(LIVE_AT), Math.PI * 2).div(step).toVar();
      const k = depth.sub(ridge.phase).toVar();
      const back = max(floor(k), 0).toVar();
      const a = ridge.levelAt(along, int(back).add(1));
      const b = ridge.levelAt(along, int(back).add(2));
      const level = mix(a, b, clamp(k.sub(back), 0, 1));
      const inside = along.greaterThan(0).and(along.lessThan(1)).and(depth.lessThan(u.rows.sub(1)));
      return select(inside, level.mul(kept(depth)).mul(sunk(depth)), float(0));
    };
    const ramp = (t) => mix(mix(stops[0], stops[1], smoothstep(0, 0.42, t)), stops[2], smoothstep(0.36, 0.85, t));

    // ---- the disc and what is written on it -------------------------------------------------

    const spot = light.spot;
    const heat = uniform(0);
    const trail = uniform(0);
    // The light the laser leaves on the disc round its point, and the line it draws along the
    // disc's radius as the sled runs, `trail` long and behind it.
    const written = (p) => {
      const from = p.xz.sub(spot.xz).toVar();
      const off = length(from);
      const e = vec2(Math.cos(LIVE_AT), -Math.sin(LIVE_AT));
      const along = dot(from, e).toVar();
      const beside = length(from.sub(e.mul(clamp(along, min(trail, 0), max(trail, 0)))));
      const line = exp(beside.mul(beside).mul(-26)).mul(4.5).add(exp(beside.mul(-2.4)).mul(0.5)).mul(smoothstep(0.15, 0.8, abs(trail)));
      return vec3(...LASER).mul(light.laser).mul(exp(off.mul(off).mul(-7)).mul(3.2).add(exp(off.mul(-1.9)).mul(0.3)).add(line));
    };

    // How far behind the live row a point is, in world units round the disc.
    const behind = (p) => mod(roundOf(p.x, p.z).sub(LIVE_AT).add(0.25), Math.PI * 2).sub(0.25).mul(length(p.xz));

    // ---- the window's light through it, by day ----------------------------------------------

    // `c` made as bright as can be, or `other` where it is only a grey.
    const hueOr = (c, other) => {
      const full = pure(c).toVar();
      return mix(full, other, smoothstep(0.1, 0.45, max(full.r, max(full.g, full.b)).sub(min(full.r, min(full.g, full.b)))).oneMinus());
    };
    // The colour the plastic is at a level. Where the palette has only a grey there it is the
    // blue-green that clear polycarbonate has of its own, seen through its edge, as grey plastic
    // would only look dirty.
    const plastic = (level) => hueOr(ramp(level), mix(vec3(0.4, 0.95, 0.96), vec3(0.16, 0.62, 0.98), smoothstep(0.1, 0.8, level)));
    // How newly written the plastic over `p` is, 1 at the live row, which is dyed by the laser's
    // red, or the palette's last colour.
    const freshAt = (p) => {
      const age = behind(p).toVar();
      return exp(max(age, 0).mul(-0.62)).mul(smoothstep(-0.9, -0.02, age));
    };
    // How much of each colour gets through `thick` of it.
    const through = (level, fresh, thick) => exp(mix(plastic(level), hueOr(stops[2], vec3(1, 0.13, 0.16)), fresh).oneMinus().add(0.04).mul(thick).negate());
    // The window's light at `p` once it has been through the ridge, and under the disc: dyed,
    // and beyond the disc's rim broken into colours by its grooves, which turn each wavelength
    // out by its own angle, d sin a = w, so that the shadow of the rim has a rainbow round it.
    // The shutter's shade falls through the window beside it. `drawn` is the x of its left end.
    const drawn = uniform(SHUTTER.open);
    const past = Fn(([p]) => {
      const k = light.key;
      const from = max(p.y.negate(), 0).div(k.y).add(0.05).toVar();
      const each = rise.div(k.y).div(CASTS).toVar();
      const thick = float(0).toVar();
      const most = float(0).toVar();
      Loop({ start: int(0), end: int(CASTS), type: 'int', condition: '<', name: 'look' }, ({ look }) => {
        const q = p.add(k.mul(from.add(each.mul(float(look).add(0.5))))).toVar();
        const level = standing(q).toVar();
        const held = smoothstep(-0.25, 0.25, level.mul(rise).sub(q.y)).mul(thinned(q).oneMinus()).toVar();
        thick.addAssign(held.mul(each));
        most.assign(max(most, level.mul(held)));
      });
      const got = through(most, freshAt(p.add(k.mul(from))), thick.mul(HOLDS)).toVar();
      If(p.y.lessThan(-0.3), () => {
        const out = length(p.add(k.mul(from)).xz).sub(DISC.radius).toVar();
        const nm = out.div(length(vec2(out, from))).mul(PITCH).toVar();
        const hump = (at, wide) => max(nm.sub(at).div(wide).pow(2).oneMinus(), 0);
        got.mulAssign(smoothstep(-0.1, 0.1, out).oneMinus().mul(-0.22).add(1));
        got.addAssign(vec3(hump(615, 75), hump(540, 70), hump(455, 65)).mul(select(out.greaterThan(0), float(0.85), float(0))));
      });
      const up = max(float(SHUTTER.at).sub(p.y), 0).div(k.y).toVar();
      const q = p.xz.add(k.xz.mul(up)).sub(vec2(drawn.add(SHUTTER.wide / 2), SHELL.half[1] - SHUTTER.deep / 2)).toVar();
      const beside = abs(q).sub(vec2(SHUTTER.wide / 2, SHUTTER.deep / 2)).toVar();
      const shaded = smoothstep(up.mul(-0.12).sub(0.02), up.mul(0.12).add(0.02), max(beside.x, beside.y)).oneMinus().mul(smoothstep(0, 0.08, up));
      return got.mul(shaded.mul(-0.62).add(1));
    }).setLayout(taking('pastRidge', 'vec3', { p: 'vec3' }));

    // What a ray off the disc meets of the ridge: how much of it is stopped, and at what level.
    const inTheWay = Fn(([o, d]) => {
      const stopped = float(0).toVar();
      const at = float(0).toVar();
      const t = float(0.12).toVar();
      Loop({ start: int(0), end: int(LOOKS), type: 'int', condition: '<', name: 'look' }, () => {
        const q = o.add(d.mul(t)).toVar();
        const level = standing(q).toVar();
        const deep = smoothstep(-0.03, float(0.1).add(t.mul(0.05)), level.mul(rise).sub(q.y));
        const more = deep.mul(stopped.oneMinus()).toVar();
        at.addAssign(level.mul(more));
        stopped.addAssign(more);
        t.mulAssign(1.46);
        If(stopped.greaterThan(0.97).or(q.y.greaterThan(rise)), () => { Break(); });
      });
      return vec2(stopped, at);
    }).setLayout(taking('ridgeOverDisc', 'vec2', { o: 'vec3', d: 'vec3' }));

    // The level disc at `p`: a clear plate with a thin film of metal in it, that mirrors, turns
    // colours with its grooves and lets something of the deck under it through.
    const plate = Fn(() => {
      const p = positionWorld;
      const toEye = normalize(eye.sub(p)).toVar();
      const r = length(p.xz).toVar();
      const out = vec3(p.x, 0, p.z).div(r).toVar();
      const own = roundOf(p.x, p.z).sub(turned).toVar();
      // No disc lies quite true: it leans by a hair, and the lean goes round with it.
      const n = normalize(vec3(turned.cos().mul(0.012), 1, turned.sin().mul(-0.012)).add(out.mul(mx_noise_float(vec2(r.mul(0.7), own.cos().mul(0.6))).mul(0.012)))).toVar();
      const bounce = normalize(reflect(toEye.negate(), n)).toVar();
      const grooved = smoothstep(DISC.inner - 0.16, DISC.inner - 0.1, r).mul(smoothstep(DISC.outer, DISC.outer + 0.06, r).oneMinus()).toVar();
      const way = inTheWay(p, bounce).toVar();
      const facing = clamp(dot(n, toEye), 0, 1);
      const answer = mix(float(0.05), float(day ? FILM * 0.55 : FILM), grooved).add(facing.oneMinus().pow(5).mul(0.75)).toVar();
      // The long lamp over the tray would lie across it as a white bar, so by night only the
      // display is mirrored: the lamp's light is in the rainbow.
      const mirrored = (day ? light.seenAlong(p, bounce, float(0.014)).min(1.6).mul(0.6) : light.glassAlong(p, bounce, float(0.014)).add(s.background.mul(0.12))).mul(way.x.mul(0.86).oneMinus());
      const peaks = ramp(way.y).mul(way.x).mul(light.fromGlass(p, vec3(0, 0.5, -0.85)).add(day ? 0.5 : 0.05));
      const thrown = light.rainbow(p, n, out, toEye, int(4)).mul(mix(1, 0.45, way.x)).mul(grooved).toVar();
      // By day the disc is pale already, so the rainbow is held down before it burns to white.
      const bow = day ? thrown.div(luma(thrown).mul(1.1).add(1)) : thrown;
      // The zones of its face: a bare rim, the grooves, and a clear band by the hub with a
      // printed code round it.
      const wide = fwidth(r).max(1e-4);
      const line = (at, half) => smoothstep(wide.mul(0.2).add(half), wide.add(half), abs(r.sub(at))).oneMinus();
      const code = smoothstep(0.09, 0.1, abs(r.sub(DISC.inner - 0.27))).oneMinus().mul(floor(fract(own.mul(23)).mul(2).add(mx_noise_float(vec2(floor(own.mul(46)), 0.5)).mul(0.9))).clamp(0, 1));
      const etched = line(DISC.outer + 0.08, 0.012).add(line(DISC.inner - 0.13, 0.01)).mul(0.5).add(code.mul(0.3));
      const got = (day ? past(p) : vec3(1)).toVar();
      const lit = light.fromRoom(p, n, got).add(light.fromGlass(p, n)).toVar();
      const body = day ? got.mul(0.21) : mix(mix(stops[1], stops[0], 0.3), vec3(1), 0.1).mul(lit).mul(0.1);
      const edge = smoothstep(DISC.radius - 0.1, DISC.radius - 0.02, r);
      const seen = mirrored.mul(answer).add(peaks.mul(answer).mul(1.5)).add(bow.mul(day ? 1.9 : 1.5)).add(body).add(lit.mul(etched)).add(edge.mul(lit).mul(0.5))
        .add(written(p).mul(day ? 0.5 : 1));
      const covers = mix(float(0.22), float(day ? 0.46 : 1 - CLEAR), grooved).add(edge.mul(0.2)).add(etched.mul(0.3)).min(0.95);
      return vec4(onFilm(seen).add(dither()), covers);
    });

    // Where the relief hides what is under it: where it stands, and has not begun to thin.
    const hides = ({ world: p, height }) => height.greaterThan(0.1).and(thinned(p).lessThan(0.001));
    // By day it is seen through, and dyes what is behind it: the more the higher it stands and
    // the further through it one looks.
    const dyes = ({ normal, world: p, height }) => Fn(() => {
      const left = thinned(p).oneMinus().mul(smoothstep(0.01, 0.16, height)).toVar();
      Discard(left.lessThan(0.002));
      const facing = abs(dot(normalize(normal), normalize(eye.sub(p))));
      return through(height, freshAt(p), height.mul(0.8).add(0.2).mul(left).mul(FACE).div(facing.mul(0.75).add(0.25)));
    })();

    // The relief at a pixel of the sheet: clear plastic, dyed by how high it stands.
    const relief = ({ normal, world: p, height }) => Fn(() => {
      // Where the sheet lies level there is only the disc to see.
      const left = thinned(p).oneMinus().toVar();
      Discard(height.lessThan(0.012).or(left.lessThan(0.002)));
      const toEye = normalize(eye.sub(p)).toVar();
      const n = normalize(normal).toVar();
      n.assign(normalize(n.add(toEye.mul(max(float(0.03).sub(dot(n, toEye)), 0)))));
      const level = height.toVar();
      const r = length(p.xz).toVar();
      const out = vec3(p.x, 0, p.z).div(r.max(1e-3)).toVar();
      const facing = clamp(dot(n, toEye), 0, 1).toVar();
      const bounce = normalize(reflect(toEye.negate(), n)).toVar();
      const answer = facing.oneMinus().pow(5).mul(0.93).add(0.06).toVar();
      // Where it bends within a pixel, that pixel's rays spread, and what it mirrors blurs: it
      // would glitter along every crest otherwise.
      const parts = length(fwidth(bounce)).mul(0.9).add(0.025).min(1.5).toVar();
      // Seen edge on, a face turns too fast from pixel to pixel to mirror anything steadily.
      const steady = smoothstep(0.1, 0.42, facing).mul(smoothstep(0.1, 0.5, parts).oneMinus()).toVar();
      const mirrored = light.seenAlong(p, bounce, parts).min(steady.mul(2.6).add(0.25)).mul(smoothstep(-0.25, 0.1, bounce.y).mul(0.85).add(0.15)).mul(smoothstep(0.04, 0.32, level)).mul(day ? 0.8 : 1);
      const bow = light.rainbow(p, n, out, toEye, int(2)).mul(smoothstep(0.03, 0.25, level)).mul(steady).min(1.7);
      // Light from behind comes through bent, and dyed the more the more plastic it crosses.
      const bent = normalize(refract(toEye.negate(), n, float(1 / 1.42))).toVar();
      const dye = ramp(level).toVar();
      const behindIt = day ? vec3(0) : light.seenAlong(p, normalize(vec3(bent.x, max(bent.y, bent.y.mul(0.25)), bent.z)), float(0.07)).min(20).mul(mix(vec3(1), pure(dye), smoothstep(0, 0.4, level).mul(0.3).add(0.5)));
      // What gets about inside it comes out again wherever it thins: at the crests and the
      // outlines.
      const inside = light.fromGlass(p, vec3(0, 0.25, -0.97), 0.4).mul(0.9).add(light.fromRoom(p, vec3(0, 1, 0)).mul(0.5));
      const rim = facing.oneMinus().pow(2).mul(1.5).add(0.32);
      const age = behind(p).toVar();
      // It is written hot, and cools as it is carried off.
      const fresh = exp(max(age, 0).mul(-0.62)).mul(smoothstep(-0.9, -0.02, age)).toVar();
      const hot = vec3(...LASER).mul(0.75).add(pure(stops[2]).mul(0.35)).mul(fresh).mul(level).mul(heat).mul(day ? 0.5 : 1.5);
      // The live row itself, a thin bright line over its crest.
      const wide = fwidth(age).max(1e-4);
      const live = smoothstep(wide.mul(0.2).add(0.008), wide.mul(0.7).add(0.035), abs(age)).oneMinus().mul(smoothstep(0.03, 0.12, level));
      // The grooves, as fine lines round it, where they are wide enough to be seen.
      const ripple = r.mul(9);
      const seenWide = fwidth(ripple);
      const groove = smoothstep(0.35, 0.5, abs(fract(ripple).sub(0.5))).mul(smoothstep(0.15, 0.5, seenWide).oneMinus());
      const colour = mirrored.mul(answer).mul(smoothstep(0.08, 0.7, parts).mul(-0.75).add(1))
        .add(bow.mul(day ? 0.9 : 1.25))
        .add(behindIt.mul(answer.oneMinus()).mul(0.62))
        .add((day ? plastic(level).mul(0.05) : dye.mul(inside)).mul(rim).mul(groove.mul(-0.3).add(1)))
        .add(hot)
        .add(mix(pure(stops[2]), vec3(1), 0.45).mul(live).mul(level.mul(3).add(0.6)).mul(day ? 0.4 : 1.4))
        .add(written(p).mul(exp(p.y.mul(-1.1))));
      // By day what is behind it is dyed already (`dyes`), and this is only what it shines.
      const there = smoothstep(0.012, 0.1, level).mul(left).toVar();
      const covers = day ? float(0) : there.mul(mix(0.91, 0.97, smoothstep(0.1, 0.6, level).max(facing.oneMinus().pow(2))));
      return vec4(onFilm(colour.mul(there)).add(dither().mul(covers)), covers);
    })();
    Object.assign(relief, { hides, dyes: day ? dyes : null });

    // ---- what is put in it ----------------------------------------------------------------------

    const group = new Group();
    const made = [];
    const put = (geometry, material, order = 0, into = group) => {
      const mesh = new Mesh(geometry, material);
      mesh.frustumCulled = false;
      mesh.renderOrder = order;
      into.add(mesh);
      if (!made.includes(geometry)) made.push(geometry);
      if (!made.includes(material)) made.push(material);
      return mesh;
    };

    const solid = new MeshBasicNodeMaterial();
    solid.colorNode = Fn(() => onFilm(light.partAt({ p: positionWorld, normal: normalWorld, past })).add(dither()))();
    put(parts.still, solid, 1);
    const transport = new Group();
    transport.rotation.y = LIVE_AT;
    group.add(transport);
    const sled = put(parts.sled, solid, 0, transport);
    const lens = put(parts.lens, solid, 0, transport);
    const gears = parts.gears.map((geometry, i) => {
      const gear = put(geometry, solid, 0, transport);
      gear.position.set(GEARS[i].at[0], GEARS[i].y, GEARS[i].at[1]);
      return gear;
    });
    const worm = put(parts.worm, solid);
    worm.position.set(...WORM.at);
    const hub = put(parts.hub, solid);

    // The display's glass, out of focus by how much further off it is than the live row.
    const glass = new MeshBasicNodeMaterial();
    const toLive = uniform(28);
    glass.colorNode = Fn(() => {
      const p = positionWorld;
      const at = uv();
      const toEye = normalize(eye.sub(p)).toVar();
      const soft = abs(length(eye.sub(p)).sub(toLive)).div(toLive).mul(day ? APERTURE * 0.45 : APERTURE).toVar();
      // The lens's round opening, looked through at twelve places.
      const sum = vec3(0).toVar();
      for (let i = 0; i < 12; i++) {
        const turn = i * 2.39996;
        const far = Math.sqrt((i + 0.5) / 12);
        const off = vec2(Math.cos(turn) * far, Math.sin(turn) * far).mul(soft).div(vec2(GLASS.wide, GLASS.high));
        sum.addAssign(light.glassAt(clamp(at.add(off), 0.001, 0.999), soft.mul(0.5).add(0.02)));
      }
      // Its light spreads in the glass, and the glass has a gloss of its own.
      const halo = light.glassAt(at, float(1.1)).mul(0.09).add(light.glassAt(at, float(3)).mul(0.05));
      const gloss = light.roomAlong(p, reflect(toEye.negate(), light.faces), float(0.02)).mul(0.05);
      return onFilm(sum.div(12).add(day ? 0 : halo).add(gloss)).add(dither());
    })();
    const front = put(new PlaneGeometry(GLASS.wide, GLASS.high), glass, 2);
    front.position.set(...GLASS.at);
    front.rotation.x = -GLASS.lean;

    // The inside of the case, far out of focus: dark walls, or by day pale paper all round.
    const wall = new MeshBasicNodeMaterial({ side: BackSide });
    wall.colorNode = Fn(() => {
      const q = positionWorld;
      const spread = exp(length(q.xy.sub(vec2(GLASS.at[0], 3.5)).mul(vec2(0.055, 0.1))).pow(2).negate());
      const lit = light.glassAt(clamp(vec2(q.x.div(GLASS.wide * 1.6).add(0.42), 0.45), 0.02, 0.98), float(9));
      if (day) return onFilm(mix(s.background, vec3(1), 0.25).mul(smoothstep(-6, 16, q.y).mul(0.35).add(0.75)).mul(0.9)).add(dither());
      return onFilm(s.background.mul(0.05).add(lit.mul(spread).mul(0.075))).add(dither());
    })();
    put(new BoxGeometry(110, 60, 90), wall, 2).position.set(0, 12, 15);

    // The pilot lamps: a small round lens each, and by night the glow about it.
    const pilots = uniformArray(PILOTS.map(() => 0), 'float');
    PILOTS.forEach(([x, hue], i) => {
      const jewel = new MeshBasicNodeMaterial({ ...clear(), depthWrite: false });
      jewel.colorNode = Fn(() => {
        const off = length(positionGeometry.xy).toVar();
        const lens = smoothstep(PILOT.radius - 0.06, PILOT.radius + 0.06, off).oneMinus().toVar();
        const lit = pilots.element(int(i));
        const colour = pure(mix(stops[hue], vec3(1), 0.12));
        const glows = exp(off.mul(-7)).mul(smoothstep(0.2, PILOT.square / 2, off).oneMinus()).mul(day ? 0 : 0.5);
        return vec4(onFilm(colour.mul(lens.mul(lit.mul(3.2).add(0.12)).add(glows.mul(lit)))), lens);
      })();
      const lamp = put(new PlaneGeometry(PILOT.square, PILOT.square), jewel, 2.5);
      lamp.rotation.x = -GLASS.lean;
      const [low, fore] = [-GLASS.high / 2 - 0.33, 0.6];
      const [c, s1] = [Math.cos(GLASS.lean), Math.sin(GLASS.lean)];
      lamp.position.set(GLASS.at[0] + x, GLASS.at[1] + low * c + fore * s1, GLASS.at[2] - low * s1 + fore * c);
    });

    // The cartridge: thin tinted plastic, brightest along its edges, where the light that
    // gets into it comes out. `flat` and `upright` are how much a level face of it and a wall
    // cover what is behind them, and `side` which of its faces are drawn.
    const cartridge = ({ flat, upright, glows = 1, side = FrontSide, ...rest }) => {
      const material = new MeshBasicNodeMaterial({ ...clear(), side, ...rest });
      material.colorNode = Fn(() => {
        const p = positionWorld;
        const toEye = normalize(eye.sub(p)).toVar();
        // A far wall is seen from inside the plastic, and lit from outside it.
        const n = normalize(normalWorld).mul(side === BackSide ? -1 : 1).toVar();
        const facing = clamp(abs(dot(n, toEye)), 0, 1).toVar();
        const bounce = normalize(reflect(toEye.negate(), n)).toVar();
        const answer = facing.oneMinus().pow(5).mul(0.9).add(0.05);
        const tint = day ? plastic(float(0.45)) : mix(pure(stops[1]), vec3(1), 0.06);
        const lit = light.fromGlass(p, n, 0.5).add(light.fromRoom(p, n)).add(light.fromLaser(p, n).mul(0.6)).mul(day ? past(p) : 1);
        // A bevel turns neither up nor out: it is where the edge glow leaves.
        const bevel = smoothstep(0.2, 0.6, abs(n.y)).mul(smoothstep(0.8, 0.98, abs(n.y)).oneMinus());
        const wallward = smoothstep(0.5, 0.9, abs(n.y)).oneMinus();
        const colour = light.seenAlong(p, bounce, float(0.03)).mul(answer).add(tint.mul(lit).mul(bevel.mul(1.3).add(wallward.mul(0.3)).mul(glows).add(flat * 0.48)));
        return vec4(onFilm(colour).add(dither()), mix(float(flat), upright, wallward).add(bevel.mul(0.15)));
      })();
      return material;
    };
    put(buildShell(), cartridge({ flat: 0.42, upright: 0.7 }), 3);
    // Its lid, over the disc and the music: its far walls first, seen through its face.
    const lid = buildLid();
    put(lid, cartridge({ flat: 0.1, upright: 0.6, glows: 6, side: BackSide, depthWrite: false }), 8);
    put(lid, cartridge({ flat: 0.17, upright: 0.6, glows: 4 }), 8.1);

    const writing = writtenLabel();
    made.push(writing);
    const paper = new MeshBasicNodeMaterial({ polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
    paper.colorNode = Fn(() => {
      const p = positionWorld;
      const n = vec3(0, 1, 0);
      const lit = light.fromGlass(p, n, 0.4).add(light.fromRoom(p, n)).add(light.fromLaser(p, n).mul(0.3));
      return onFilm(texture(writing, uv()).rgb.mul(lit)).add(dither());
    })();
    put(new PlaneGeometry(LABEL.wide, LABEL.high).rotateX(-Math.PI / 2), paper).position.set(LABEL.at[0], SHELL.top + 0.015, LABEL.at[1]);

    // The disc's face, and the clear edge under it.
    const disc = new MeshBasicNodeMaterial({ ...clear(), polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 4 });
    disc.colorNode = plate();
    put(new RingGeometry(DISC.hub - 0.03, DISC.radius, 192, 1).rotateX(-Math.PI / 2), disc, day ? 5 : 6.5);
    const edge = new MeshBasicNodeMaterial(clear());
    edge.colorNode = Fn(() => {
      const p = positionWorld;
      const n = normalize(normalWorld);
      const lit = light.fromGlass(p, n, 0.8).add(light.fromRoom(p, n).mul(0.8)).add(light.fromLaser(p, n));
      return vec4(onFilm(mix(stops[0], vec3(1), 0.35).mul(lit).mul(0.9)), 0.6);
    })();
    put(new CylinderGeometry(DISC.radius, DISC.radius - 0.03, DISC.thick, 192, 1, true).translate(0, -DISC.thick / 2, 0), edge, 4);

    // The shutter, drawn over the disc that runs under it: brushed along the edge it slides on.
    // Sheet as thin as this is never quite flat, and by day it is the bow in it that shows it
    // for metal, as the pale room and the dark gap in it are drawn out across its face.
    const spring = new MeshBasicNodeMaterial();
    spring.colorNode = Fn(() => {
      const p = positionWorld;
      const toEye = normalize(eye.sub(p)).toVar();
      const at = vec2(p.x.sub(drawn), p.z);
      const scratch = mx_noise_float(vec2(at.x.mul(0.35), at.y.mul(11))).add(mx_noise_float(vec2(at.x.mul(0.8).add(5), at.y.mul(37))).mul(0.6)).toVar();
      const n = normalize(normalWorld).toVar();
      const level = smoothstep(0.7, 0.95, n.y);
      const bow = day ? vec3(at.x.div(SHUTTER.wide).sub(0.5).mul(0.16), 0, at.y.sub(SHELL.half[1] - SHUTTER.deep / 2).div(SHUTTER.deep).mul(0.62).sub(0.14)).mul(level) : vec3(0);
      n.assign(normalize(n.add(bow).add(vec3(0, 0, scratch.mul(day ? 0.03 : 0.006)))));
      const base = vec3(0.78, 0.79, 0.8).mul(scratch.mul(0.07).add(1));
      const lit = light.fromGlass(p, n).add(light.fromRoom(p, n)).add(light.fromLaser(p, n)).add(day ? 0 : light.white.mul(max(dot(n, normalize(vec3(0.5, 0.4, 0.77))), 0)).mul(0.3));
      return onFilm(light.seenAlong(p, normalize(reflect(toEye.negate(), n)), float(0.16)).mul(light.mirrors(base, dot(n, toEye))).mul(day ? 0.8 : 1).add(base.mul(lit).mul(day ? 0.16 : 0.3))).add(dither());
    })();
    const shutter = put(buildShutter(), spring);

    // The laser's cone, from the lens up to its point on the disc, seen in the dust.
    const beam = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending });
    beam.colorNode = Fn(() => {
      const up = positionGeometry.y.add(1).toVar();
      const across = abs(dot(normalize(normalWorld), normalize(eye.sub(positionWorld)))).toVar();
      return vec3(...LASER).mul(light.laser).mul(across.mul(across)).mul(up.mul(up).mul(0.5).add(0.05)).mul(day ? 0.3 : 0.6);
    })();
    const cone = put(new CylinderGeometry(0.03, 0.62, 1, 40, 1, true).translate(0, -0.5, 0), beam, 2, transport);

    // Dust, lit from behind by the display: each mote a small soft disc, the wider and fainter
    // the further it is from what is sharp.
    const motes = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending });
    const which = float(instanceIndex);
    const by = (k) => fract(which.mul(k).add(0.31));
    const drift = vec3(by(0.61803).add(s.time.mul(0.0031)), by(0.7548).add(s.time.mul(by(0.37).mul(0.004).sub(0.001))), by(0.5698).add(s.time.mul(0.0023)));
    const mote = vec3(...AIR.at).add(fract(drift).sub(0.5).mul(2).mul(vec3(...AIR.half)));
    const away = length(eye.sub(mote));
    const blur = abs(away.sub(toLive)).div(toLive).mul(APERTURE);
    const size = blur.mul(0.9).add(0.022);
    const seen = cameraViewMatrix.mul(vec4(mote, 1));
    motes.vertexNode = cameraProjectionMatrix.mul(vec4(seen.xy.add(positionGeometry.xy.mul(size)), seen.z, 1));
    const given = varying(float(0.0009).div(size.mul(size)).min(1).mul(by(0.271).mul(0.8).add(0.2)));
    const lights = varying(light.fromGlass(mote, vec3(0, 0, -1), 0.6).add(light.fromLaser(mote, vec3(0, -1, 0))));
    motes.colorNode = lights.mul(given).mul(smoothstep(0.38, 0.5, length(positionGeometry.xy)).oneMinus()).mul(day ? 0 : 1.6);
    const dust = new InstancedMesh(new PlaneGeometry(1, 1), motes, MOTES);
    dust.frustumCulled = false;
    dust.renderOrder = 9;
    if (!day) group.add(dust);
    made.push(dust, dust.geometry, motes);

    // ---- its works, from frame to frame -----------------------------------------------------------

    const bars = createBars();
    const works = createSled();
    let last = null;
    let hop = 0;
    let hopping = 0;
    let sat = 0;
    let glowing = 0;
    let going = 0.4;
    let tail = null;
    const eyeAt = new Vector3();
    const liveAt = new Vector3(Math.cos(LIVE_AT) * 6.4, 1.2, -Math.sin(LIVE_AT) * 6.4);

    function frame({ seconds, dt, camera, renderer }) {
      if (last !== seconds) {
        last = seconds;
        const heard = (name) => signals[name]?.value ?? 0;
        bars.update(ridge.texture.image.data, ridge.points, dt);
        for (let i = 0; i < BARS.count; i++) light.bars.array[i].set(bars.level[i], bars.peak[i]);
        light.shine(bars.level);
        works.update({ peakAt: heard('peakAt'), drop: heard('drop'), dt });
        figures(works.track, seconds).forEach((bits, i) => { light.shows.array[i] = bits; });
        drawn.value = SHUTTER.shut + (SHUTTER.open - SHUTTER.shut) * shutterAt(works.seeking);
        shutter.position.x = drawn.value;
        const beat = heard('beat');
        light.beat.value = beat;
        light.loud.value = Math.max(heard('level') > 0.86 ? 1 : 0, light.loud.value * Math.exp(-dt / FALLS));
        glowing = Math.max(heard('level'), glowing * Math.exp(-dt / FALLS));
        going = follow(going, heard('energy'), dt, 0.4);
        light.lamp.value = day ? 1 : 0.5 + 0.8 * going + 0.8 * beat;
        // The laser is driven harder the louder it is, and never quite still.
        light.laser.value = 0.55 + glowing * 1.1 + beat * 1.5;
        heat.value = 0.75 + beat * 1.3;
        PILOTS.forEach(([, , by], i) => { pilots.array[i] = Math.max(0.05 + 0.75 * heard(by) ** 2, pilots.array[i] * Math.exp(-dt / FALLS)); });
        // The lens on its springs.
        const w = SPRING * Math.PI * 2;
        const pull = -w * w * hop - (2 / SETTLES) * hopping;
        if (beat > sat + 0.25) hopping = Math.max(hopping, TWITCH * w * beat);
        sat = beat;
        const steps = Math.max(Math.ceil(dt / 0.004), 1);
        for (let i = 0; i < steps; i++) {
          const h = dt / steps;
          hopping += (i ? -w * w * hop - (2 / SETTLES) * hopping : pull) * h;
          hop += hopping * h;
        }
        const x = SLED[0] + works.at * SLED[1];
        sled.position.x = x;
        cone.position.set(x, -0.02, 0);
        lens.position.set(x + hop * 0.35, Math.max(hop, -0.12), 0);
        const pushed = pinionAt(x);
        for (const gear of gears) gear.rotation.y = pushed;
        worm.rotation.x = (pushed * GEARS[0].teeth) % (Math.PI * 2);
        tail = follow(tail ?? x, x, dt, TRAILS);
        trail.value = tail - x;
        spot.value.set(Math.cos(LIVE_AT) * x, 0, -Math.sin(LIVE_AT) * x);
        const rows = Math.max(u.rows.value - 1 + APRON, 1);
        hub.rotation.y = (((ridge.cuts.value % rows) + ridge.phase.value) / rows) * Math.PI * 2;
        eyeAt.setFromMatrixPosition(camera.matrixWorld);
        toLive.value = Math.max(eyeAt.distanceTo(liveAt), 1);
      }
      light.draw(renderer ?? s.renderer);
    }

    return {
      object: group,
      ridge: {
        apron: APRON,
        ebb: EBB,
        keep: (along, r) => sunk(r.depth),
        // The flat rows laid round the disc: across them is out from the hub, and back is round.
        lay: (at) => {
          const r = ringOf(at.x.div(width).add(0.5));
          const round = at.z.negate().div(u.spacing).mul(step).add(LIVE_AT);
          return vec3(round.cos().mul(r), at.y, round.sin().mul(r).negate());
        },
        clear: relief,
        light: { direction: new Vector3(0, 0.4, -0.9), colour: new Color(1, 1, 1) },
      },
      frame,
      dispose() {
        light.dispose();
        for (const thing of made) thing.dispose();
      },
    };
  },
};
