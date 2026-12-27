// A great cantilever railway bridge coming out of the sea fog before dawn, seen from low on
// the water beside its nearest tower: tubes the size of a train, ties of lattice, granite
// piers, and two more towers further off, each fainter than the last. The ridge is the sea
// running away under it. Its lamps are a bar visualiser, a run of them for every band up the
// face of the bridge; each beat sends lights racing out along the great tube, a train of lit
// windows goes over now and then, and the fog thins as the music fills.
import {
  BoxGeometry, BufferAttribute, BufferGeometry, ClampToEdgeWrapping, Color, CustomBlending, DataTexture, DoubleSide, BackSide, Group, InstancedBufferAttribute, InstancedMesh, LatheGeometry,
  LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, MeshBasicNodeMaterial, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, Quaternion, RedFormat, SphereGeometry, Vector2, Vector3,
} from 'three/webgpu';
import {
  Fn, If, abs, attribute, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, clamp, cos, cross, dFdx, dFdy, dot, exp, float, floor, fract, fwidth, int, length, max, min, mix, normalWorld, normalize,
  positionGeometry, positionLocal, positionWorld, pow, reflect, select, sign, sin, smoothstep, texture, uv, varying, vec2, vec3, vec4,
} from 'three/tsl';
import { randoms } from '../lib/basalt.js';
import { dither } from '../lib/backdrop-kit.js';
import { ACROSS, ALONG, LAMPS, MIDDLE, PIER_PROFILE, RAILS, SIDE, fittings, latticePiece, members, pieces, piers, sideView, tubeLamps, tubePiece } from '../lib/cantilever.js';
import { BUOY_AT, BUOY_LAMP, RACE, TRAIN_LONG, TRAIN_RUN, createLight } from '../lib/haar-light.js';
import { mx_noise_float } from '../lib/noise.js';
import { seawater } from '../lib/seawater.js';

// How far past what it looks at the camera sees, in world units; how far off the fog closes
// everything in; and how far the sea reaches, past that.
const SEEN = 1500;
const DOME = 1300;
const REACH = 2600;
// The noise that hides the steps in a smooth dark: less than the screen's own step, as the
// night's darks are drawn far apart.
const evened = () => dither().mul(0.2);
const SEA = 0;
// Rows in front of the live row, which its peaks round off into, and the rows at the far
// end that sink into the sea.
const APRON = 6;
const EBB = 14;
// Where the bridge is seen from, near enough, for what is made plainer with distance.
const EYE = [0, 6, 16];
// Members further off than this are drawn as plain boxes with their lattice painted on.
const NEAR = 175;
// How things afloat move here, and what keeps them in.
const GRAVITY = 26;
const BESIDE = 1.2;

// Colours by their nature: the bridge's red oxide paint, fresh and weathered, the rust that
// runs from its joints, and the granite of the piers with the weed at their feet.
const rgb = (hex) => {
  const c = new Color(hex);
  return [c.r, c.g, c.b];
};
const PAINT = [rgb('#a03a26'), rgb('#74281d')];
const RUST = rgb('#3a1a12');
const GRANITE = [rgb('#6f6c68'), rgb('#99948c')];
const WEED = rgb('#20261a');

// The wind's small waves: which way each runs (x, up, z), its length in world units, how
// fast it runs, in radians a second, and how far it leans the water.
const CHOP = [
  [0.85, -0.3, 0.45, 4.3, 1.2, 0.06],
  [-0.6, 0.45, 0.7, 2.5, 1.7, 0.055],
  [0.35, -0.7, 0.8, 1.35, 2.5, 0.055],
  [-0.8, -0.55, 0.3, 0.74, 3.4, 0.05],
  [0.6, 0.75, -0.4, 0.41, 4.6, 0.05],
  [-0.35, 0.8, 0.6, 0.24, 6.3, 0.045],
];
// A small wave is let go where a pixel covers this much of its turn, in radians (from, to).
const CHOP_LOST = [0.7, 2.2];
// How far the water spreads what it mirrors: the least, and more by the unit it is off.
const ROUGH = 0.042;
const ROUGH_FAR = 0.00011;

// The green that water stands in where little light comes through it, as it is, not as the
// palette has it: it is what the sodium light has to shine out of.
const GREEN = [0.012, 0.26, 0.23];
// How high, in world units, a wave stands before its top breaks into foam, and for it to be
// white all over.
const BREAKS = [0.7, 2.7];

// Spindrift: how many drops are torn off the tops of the waves, how many rows each goes back
// with the water that threw it, about how long a row takes, in seconds, and how fast a drop
// goes up and over to the side, in world units a second. How big they are, from the most to
// the few, and how much a drop falls by.
const SPRAY = { drops: 2600, rows: 8, row: 0.08, up: 2.4, blown: 1.7, falls: 6.5, size: [0.013, 0.042] };

// The shore the bridge is making for, off to the right: how far off, from where to where, how
// high, and where its few lights are (x, height over the water).
const SHORE = { z: -820, from: 150, to: 1500, high: 34 };
const SHORE_LIGHTS = [[318, 9], [352, 13], [361, 8], [402, 10], [447, 17], [455, 8], [498, 9], [540, 12]];

// Rivets: how far apart they are and how big across, in world units, and how far each stands
// proud. They are let go where one is smaller than about two pixels.
const RIVET = { apart: 0.34, size: 0.075, proud: 0.05 };

// What is worked out once and kept for as long as the page is: the bridge, in its pieces, and
// its side view.
let kept = null;
function keep() {
  if (kept) return kept;
  const all = members();
  kept = { pieces: pieces(all, { eye: EYE, near: NEAR }), side: sideView(all) };
  return kept;
}

// From 0 to 1 as `x` goes from 0 to 1, and level at both.
const ease01 = (x) => {
  const t = Math.min(Math.max(x, 0), 1);
  return t * t * (3 - 2 * t);
};

const geometryOf = ({ position, normal, uv: at, index }) => {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setAttribute('normal', new BufferAttribute(normal, 3));
  geometry.setAttribute('uv', new BufferAttribute(at, 2));
  geometry.setIndex(new BufferAttribute(index, 1));
  return geometry;
};

export default {
  name: 'haar',
  shapes: ['flat'],
  lines: ['surf'],
  objects: ['ducks', 'balls'],
  flows: ['away'],
  rules: {
    gravity: GRAVITY,
    liquid: true,
    ground: SEA,
    bounds: ({ left, right }) => ({ minX: left - BESIDE, maxX: right + BESIDE, minZ: -70, maxZ: 9 }),
  },
  // Seen from low on the water, looking level along the bridge as it goes over.
  layout: { sleeve: false, azimuth: 0, tilt: 0.5, framing: 19.5, target: [0.6, 6.6, -5], reach: SEEN, orbit: { azimuth: [-26, 30], polar: [70, 90] } },
  build: (s) => {
    const { surroundings, world } = s.more;
    const { pieces: parts, side } = keep();
    const light = createLight(s, { eye: EYE });
    const { inFog, airAlong, shedOn, shoulder } = light;
    const made = [light];
    const keepFor = (thing) => {
      made.push(thing);
      return thing;
    };
    surroundings.place({ centre: [0, 2.5, -5], level: SEA, dome: null });

    // ---- steel -------------------------------------------------------------------------

    const p = positionWorld;
    // The light of the fog itself on a face that looks along `n`: more from above than below.
    const fogLight = (n) => airAlong(normalize(vec3(n.x, 0.12, n.z))).mul(mix(0.42, 1.25, n.y.mul(0.5).add(0.5))).mul(mix(1.15, 1.1, s.light));

    // `n` leant by the height `h`, in world units, that a pattern stands up at each pixel.
    const embossed = (n, h) => {
      const [px, py] = [dFdx(p), dFdy(p)];
      const [a, b] = [cross(py, n), cross(n, px)];
      const size = dot(px, a);
      const lean = a.mul(dFdx(h)).add(b.mul(dFdy(h))).mul(sign(size));
      return normalize(n.mul(abs(size).max(1e-9)).sub(lean));
    };
    // Rivets in a row: `along` in world units along it and `across` from its middle. How far
    // the steel stands up there.
    const rivets = (along, across, shown) => {
      const off = length(vec2(fract(along.div(RIVET.apart)).sub(0.5).mul(RIVET.apart), across));
      return smoothstep(RIVET.size, RIVET.size * 0.35, off).mul(RIVET.proud).mul(shown);
    };

    // The bridge's steel at the pixel, its paint worn, streaked and lit by the lamps.
    // `bump` is how far it stands up in rivets and plates, and `seam` 1 beside a joint, where
    // water lies and rust starts.
    const steel = (bump, seam) => {
      const eye = normalize(cameraPosition.sub(p)).toVar();
      const smooth = normalize(normalWorld);
      const n = (bump ? embossed(smooth, bump) : smooth).toVar();
      const broad = mx_noise_float(p.mul(0.23)).toVar();
      const mottle = mx_noise_float(p.mul(vec3(1.9, 0.6, 1.9))).toVar();
      const runs = smoothstep(0.05, 0.55, mx_noise_float(p.mul(vec3(2.6, 0.17, 2.6)).add(17)).add(seam.mul(0.35)));
      const paint = mix(vec3(...PAINT[0]), vec3(...PAINT[1]), clamp(broad.mul(0.7).add(mottle.mul(0.5)).add(0.5), 0, 1)).toVar();
      paint.assign(mix(paint, vec3(...RUST), runs.mul(0.4)));
      // The dirt and salt that the sea throws up at the feet.
      paint.mulAssign(mix(0.62, 1, smoothstep(4, 13, p.y.add(broad.mul(4)))));
      const bounce = reflect(eye.negate(), n).toVar();
      const { matt, sheen } = shedOn(p, n, bounce, float(7));
      const glance = pow(max(dot(n, eye), 0).oneMinus(), 4).mul(0.4).add(0.03);
      const gloss = mottle.mul(0.35).add(0.75);
      return paint.mul(fogLight(n).add(matt.mul(1.15)))
        .add(airAlong(bounce).mul(glance).mul(0.5))
        .add(sheen.mul(glance.add(0.035)).mul(gloss).mul(mix(1, 0.4, s.light)));
    };
    const pixel = length(fwidth(p));
    const nearEnough = smoothstep(RIVET.size * 1.3, RIVET.size * 0.45, pixel);

    // Each piece's size in the world, and a number of its own.
    const size = varying(attribute('size', 'vec4'));
    const tubes = keepFor(new MeshBasicNodeMaterial());
    tubes.colorNode = Fn(() => {
      const at = uv();
      const girth = size.x.mul(Math.PI * 2);
      const along = at.y.mul(size.y).toVar();
      const around = at.x.mul(girth).toVar();
      // Two rows of rivets round each lap, one each side of the rib, and seams along the tube.
      const fromEnd = min(at.y, at.y.oneMinus()).mul(size.y);
      const lap = size.y.mul(0.085);
      const fits = floor(girth.div(RIVET.apart)).mul(RIVET.apart).div(girth);
      const h = rivets(around.mul(fits), fromEnd.sub(lap.mul(0.3)), nearEnough)
        .add(rivets(around.mul(fits).add(RIVET.apart / 2), fromEnd.sub(lap.mul(0.75)), nearEnough))
        .add(rivets(around.mul(fits), abs(at.y.sub(0.5)).mul(size.y).sub(0.17), nearEnough))
        .add(rivets(along, abs(fract(at.x.mul(4)).sub(0.5)).mul(girth.div(4)).sub(0.12), nearEnough.mul(smoothstep(lap, lap.add(0.1), fromEnd))));
      const seam = smoothstep(1.2, 0, fromEnd.sub(lap).abs());
      return inFog(steel(h, seam)).add(evened());
    })();
    const flats = keepFor(new MeshBasicNodeMaterial());
    flats.colorNode = Fn(() => {
      const at = uv();
      const h = rivets(at.y.mul(size.y), at.x.sub(0.5).mul(size.x).mul(0.15), nearEnough);
      return inFog(steel(h, smoothstep(0.2, 0, at.y))).add(evened());
    })();
    const plainTubes = keepFor(new MeshBasicNodeMaterial());
    plainTubes.colorNode = Fn(() => inFog(steel(null, float(0))).add(evened()))();
    // Far off a box of lattice is a plain box with its angles and its crosses painted on, as
    // much of each pixel as they cover: they thin into an even haze where they are too fine to
    // draw, instead of crawling. They are laid over the fog behind them, after it.
    const laced = keepFor(new MeshBasicNodeMaterial({ side: DoubleSide, transparent: true, depthWrite: false }));
    laced.colorNode = Fn(() => inFog(steel(null, float(0))).add(evened()))();
    laced.opacityNode = Fn(() => {
      const at = uv();
      const y = at.y.mul(size.w);
      const [wx, wy] = [fwidth(at.x).max(1e-4), fwidth(y).max(1e-4)];
      const band = (off, half, soft) => clamp(half.sub(off).div(soft).add(0.5), 0, 1);
      const angle = band(abs(at.x.sub(0.5)).negate().add(0.5), float(0.17), wx);
      const slope = abs(fract(y).sub(at.x)).min(abs(fract(y).oneMinus().sub(at.x)));
      const crosses = band(slope, float(0.085), wx.add(wy));
      const batten = band(abs(fract(y.add(0.5)).sub(0.5)), float(0.09), wy);
      const drawn = max(angle, max(crosses, batten));
      return mix(drawn, 0.66, smoothstep(0.25, 0.7, max(wx, wy)));
    })();

    const bridge = new Group();
    const matrix = new Matrix4();
    const lay = (list, geometry, material) => {
      if (!list.length) return null;
      keepFor(geometry);
      geometry.setAttribute('size', new InstancedBufferAttribute(Float32Array.from(list.flatMap((piece) => piece.size)), 4));
      const mesh = new InstancedMesh(geometry, material, list.length);
      list.forEach((piece, i) => mesh.setMatrixAt(i, matrix.fromArray(piece.matrix)));
      mesh.frustumCulled = false;
      bridge.add(keepFor(mesh));
      return mesh;
    };
    const box = () => {
      // A box round the line from its foot to its top, open at the ends.
      const geometry = new BoxGeometry(1, 1, 1);
      geometry.translate(0, 0.5, 0);
      geometry.setIndex([...geometry.index.array].filter((_, i) => i < 12 || i >= 24));
      return geometry;
    };
    lay(parts.tube, geometryOf(tubePiece(40)), tubes);
    lay(parts.farTube, geometryOf(tubePiece(12, true)), plainTubes);
    lay(parts.lattice, geometryOf(latticePiece()), flats);
    lay(parts.farLattice, box(), laced).renderOrder = 2.5;

    // ---- the piers ---------------------------------------------------------------------

    const stands = piers();
    const granite = keepFor(new MeshBasicNodeMaterial());
    granite.colorNode = Fn(() => {
      const n0 = normalize(normalWorld);
      const eye = normalize(cameraPosition.sub(p)).toVar();
      const about = uv().x.mul(44);
      const course = p.y.div(0.62);
      const row = floor(course);
      const across = about.add(row.mod(2).mul(0.5));
      const joint = min(abs(fract(across).sub(0.5)).negate().add(0.5).mul(1.15), abs(fract(course).sub(0.5)).negate().add(0.5).mul(0.62));
      const upright = smoothstep(0.7, 0.3, n0.y.abs());
      const cut = smoothstep(0.0, 0.055, joint).mul(upright).add(upright.oneMinus());
      const own = mx_noise_float(vec3(floor(across).mul(3.7), row.mul(5.3), 2)).toVar();
      const rough = mx_noise_float(p.mul(3.1)).mul(0.5).add(mx_noise_float(p.mul(9)).mul(0.3)).toVar();
      const close = smoothstep(0.12, 0.03, pixel);
      const n = embossed(n0, cut.mul(0.05).add(rough.mul(0.014)).mul(close).mul(upright)).toVar();
      const stone = mix(vec3(...GRANITE[0]), vec3(...GRANITE[1]), clamp(own.mul(0.8).add(rough.mul(0.4)).add(0.45), 0, 1)).mul(cut.mul(0.55).add(0.45)).toVar();
      const tide = p.y.add(mx_noise_float(p.mul(0.8)).mul(0.5));
      const wet = smoothstep(2.3, 1.2, tide).toVar();
      stone.assign(mix(stone, vec3(...WEED), smoothstep(1.7, 0.7, tide).mul(0.8)));
      stone.mulAssign(mix(1, 0.45, wet));
      // Rust off the steel overhead has run down it.
      stone.assign(mix(stone, vec3(...RUST).mul(1.5), smoothstep(0.1, 0.6, mx_noise_float(vec3(about.mul(0.9), p.y.mul(0.12), 5))).mul(0.4)));
      const bounce = reflect(eye.negate(), n).toVar();
      const { matt, sheen } = shedOn(p, n, bounce, float(5));
      return inFog(stone.mul(fogLight(n).mul(1.5).add(matt.mul(1.3))).add(sheen.mul(mix(0.015, 0.09, wet)))).add(evened());
    })();
    const drum = keepFor(new LatheGeometry(PIER_PROFILE.map(([x, y]) => new Vector2(x, y)), 72));
    const drums = keepFor(new InstancedMesh(drum, granite, stands.length));
    stands.forEach(([x, y, z], i) => drums.setMatrixAt(i, matrix.makeTranslation(x, y, z)));
    drums.frustumCulled = false;
    bridge.add(drums);

    // ---- the train ---------------------------------------------------------------------

    // Old coaches with a row of windows each, every window as bright as the part of the sound
    // that is its own, bass at the front.
    const train = new Group();
    const coachwork = keepFor(new MeshBasicNodeMaterial());
    coachwork.colorNode = Fn(() => {
      const from = positionLocal.x.add(TRAIN_LONG).div(TRAIN_LONG).oneMinus().toVar();
      const n = normalize(normalWorld);
      const windows = TRAIN_RUN.coaches * 9;
      const w = from.mul(windows);
      const inCoach = fract(from.mul(TRAIN_RUN.coaches));
      const y = positionLocal.y;
      const soft = max(fwidth(w), 0.02);
      const pane = smoothstep(float(0.34).add(soft), float(0.34).sub(soft), abs(fract(w).sub(0.5)))
        .mul(smoothstep(1.2, 1.35, y)).mul(smoothstep(2.85, 2.7, y))
        .mul(smoothstep(0.03, 0.05, min(inCoach, inCoach.oneMinus()))).mul(smoothstep(0.6, 0.8, abs(positionLocal.z)));
      const heard = s.ridge.levelAt(floor(w).add(0.5).div(windows).mul(0.86).add(0.07), int(0));
      const body = vec3(0.09, 0.03, 0.028).mul(fogLight(n));
      const lamp = vec3(1, 0.74, 0.4).mul(heard.mul(4.2).add(0.55));
      return inFog(mix(body, lamp, pane));
    })();
    const coach = keepFor(new BoxGeometry(TRAIN_RUN.coach - 0.7, 3.1, 2.3));
    for (let n = 0; n < TRAIN_RUN.coaches; n++) {
      const shape = keepFor(coach.clone().translate(-(n + 0.5) * TRAIN_RUN.coach, 1.75, 0));
      train.add(new Mesh(shape, coachwork));
    }
    train.rotation.y = Math.atan2(-ALONG[1], ALONG[0]);

    // ---- the lamps ---------------------------------------------------------------------

    // Every lamp is a small round light that faces the eye, no smaller than a pixel or so: far
    // off it dims instead. `who` says which it is: for a band's, the band and its place up the
    // run, 0 to 1; for one on the great tube, -1 and how far along the bridge it is;
    // for a floodlight, -2; for one on the far shore, -3; and for the buoy's, -4.
    const at = [], who = [];
    light.hung.forEach(({ from, way, long }, n) => {
      for (let i = 0; i < LAMPS; i++) {
        const u = (i + 0.5) / LAMPS;
        at.push(...from.map((x, k) => x + way[k] * long * u));
        who.push(n, u, Math.min(0.42, (long / LAMPS) * 0.36));
      }
    });
    for (const lamp of tubeLamps()) {
      at.push(...lamp.at);
      who.push(-1, lamp.s, 0.26);
    }
    for (const spot of light.floods) {
      at.push(...spot);
      who.push(-2, 0, 0.3);
    }
    for (const [x, y] of SHORE_LIGHTS) {
      at.push(x, y, SHORE.z + 4);
      who.push(-3, 0, 1.5);
    }
    at.push(0, 0, 0);
    who.push(-4, 0, 0.2);
    const card = keepFor(new PlaneGeometry(2, 2));
    card.setAttribute('at', new InstancedBufferAttribute(Float32Array.from(at), 3));
    card.setAttribute('who', new InstancedBufferAttribute(Float32Array.from(who), 3));
    const bulbs = keepFor(new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor }));
    // A card is this many times as wide as its lamp, for the glare round it.
    const GLARE = 4.5;
    const mine = attribute('who', 'vec3');
    const place = select(mine.x.lessThan(-3.5), light.buoyAt, attribute('at', 'vec3')).toVar();
    const seen = cameraViewMatrix.mul(vec4(place, 1)).toVar();
    // How wide a pixel is there, in world units.
    const fine = seen.z.negate().div(cameraProjectionMatrix.element(1).element(1)).mul(2).div(s.resolution.y);
    const radius = max(mine.z, fine.mul(0.9));
    bulbs.vertexNode = cameraProjectionMatrix.mul(seen.add(vec4(positionGeometry.xy.mul(radius).mul(GLARE), select(mine.x.lessThan(-3.5), 0, 0.4), 0)));
    // Its colour and how bright it is alight, dimmed for a lamp drawn larger than it is.
    const burning = Fn(() => {
      const band = light.lit.element(int(max(mine.x, 0)));
      const step = 1 / LAMPS;
      const up = smoothstep(-0.5 * step, 0.5 * step, band.x.sub(mine.y).add(step * 0.25));
      const top = smoothstep(step * 0.75, step * 0.3, abs(band.y.sub(mine.y))).mul(smoothstep(0.03, 0.08, band.y));
      let race = float(0.07);
      for (const since of ['x', 'y', 'z', 'w']) {
        const ago = s.signals.pings[since];
        const behind = ago.mul(RACE.fast).add(20).sub(mine.y);
        race = race.add(smoothstep(-3, 0, behind).mul(exp(behind.max(0).div(-RACE.long))).mul(exp(ago.div(-RACE.dies))).mul(1.7));
      }
      const flooding = mine.x.lessThan(-1.5);
      const ashore = mine.x.lessThan(-2.5);
      const afloat = mine.x.lessThan(-3.5);
      const racing = mine.x.lessThan(-0.5);
      const bright = select(afloat, light.flash.mul(2.2).add(0.05), select(ashore, float(1.3), select(flooding, light.flood.mul(0.9).add(0.1), select(racing, race, mix(up.mul(band.z.mul(1.1).add(0.75)).add(0.006), 1.5, top)))));
      const own = select(flooding, float(0), select(racing, float(1), top));
      const dimmed = min(mine.z.div(radius), 1);
      return vec4(select(afloat, light.red, mix(light.sodium, light.second, own)), bright.mul(dimmed.mul(dimmed).mul(0.75).add(0.25)).mul(light.through(place).pow(0.8)));
    });
    const burns = varying(burning());
    const apart = length(uv().sub(0.5).mul(2)).mul(GLARE);
    const core = exp(apart.mul(apart).mul(-1.6));
    const glare = exp(apart.mul(-1.25)).mul(0.5).mul(smoothstep(GLARE, GLARE * 0.5, apart));
    // By night a lamp adds its light, hottest in the middle. By day, against white fog, it can
    // only be a spot of strong colour, laid over what is there.
    const spot = core.mul(1.5).add(glare).mul(smoothstep(0.02, 0.45, burns.w)).min(1);
    bulbs.colorNode = mix(
      burns.rgb.mul(core.mul(2.2).add(glare)).add(core.mul(core).mul(0.75)).mul(burns.w),
      mix(burns.rgb.mul(vec3(1, 0.8, 0.3)), vec3(1, 0.93, 0.75), core.mul(core).mul(0.35)).mul(spot),
      s.light,
    );
    bulbs.opacityNode = spot.mul(s.light);
    const lamps = keepFor(new InstancedMesh(card, bulbs, who.length / 3));
    lamps.frustumCulled = false;
    lamps.renderOrder = 3;
    // The ladders they hang on, and the walk along the great tube.
    lay(fittings(light.hung), box(), plainTubes);

    // ---- the buoy and the shore --------------------------------------------------------

    // A channel buoy: a drum afloat with a frame of angles on it that holds its lamp up.
    const buoy = new Group();
    const buoyPaint = keepFor(new MeshBasicNodeMaterial({ side: DoubleSide }));
    buoyPaint.colorNode = Fn(() => {
      const eye = normalize(cameraPosition.sub(p)).toVar();
      const n = normalize(normalWorld).toVar();
      const worn = mx_noise_float(positionLocal.mul(vec3(2.6, 0.9, 2.6))).toVar();
      const paint = mix(vec3(...PAINT[0]).mul(1.15), vec3(...RUST), smoothstep(0.05, 0.6, worn).mul(0.65)).toVar();
      // Weed and wet as far up as it is awash.
      paint.assign(mix(vec3(...WEED).mul(0.6), paint, smoothstep(0.1, 0.45, p.y.add(worn.mul(0.2)))));
      const { matt, sheen } = shedOn(p, n, reflect(eye.negate(), n), float(6));
      const rim = pow(max(dot(n, eye), 0).oneMinus(), 3).mul(0.5);
      return inFog(paint.mul(fogLight(n).mul(1.2).add(matt.mul(1.2))).add(airAlong(n).mul(rim)).add(sheen.mul(0.12))).add(evened());
    })();
    const hull = keepFor(new LatheGeometry([[0, -1], [0.95, -0.95], [1.25, -0.3], [1.3, 0.35], [1.22, 0.55], [0.5, 0.66], [0, 0.66]].map(([x, y]) => new Vector2(x, y)), 36));
    buoy.add(new Mesh(hull, buoyPaint));
    const frame = [];
    const corner = (i, y) => {
      const r = 0.85 - (y - 0.6) * 0.17;
      const turn = (i * Math.PI) / 2 + 0.5;
      return new Vector3(Math.cos(turn) * r, y, Math.sin(turn) * r);
    };
    for (let i = 0; i < 4; i++) {
      frame.push([corner(i, 0.55), corner(i, 3.9), 0.1]);
      for (const [a, b] of [[1.6, 1.6], [2.8, 2.8], [3.9, 3.9], [1.6, 2.8]]) frame.push([corner(i, a), corner(i + 1, b), 0.07]);
    }
    frame.push([new Vector3(0, 3.85, 0), new Vector3(0, BUOY_LAMP - 0.12, 0), 0.3]);
    const angle = keepFor(new BoxGeometry(1, 1, 1));
    const bars = keepFor(new InstancedMesh(angle, buoyPaint, frame.length));
    const straight = new Vector3(0, 1, 0);
    frame.forEach(([a, b, wide], i) => {
      const way = b.clone().sub(a);
      const turned = new Quaternion().setFromUnitVectors(straight, way.clone().normalize());
      bars.setMatrixAt(i, matrix.compose(a.clone().add(b).multiplyScalar(0.5), turned, new Vector3(wide, way.length(), wide)));
    });
    bars.frustumCulled = false;
    buoy.add(bars);

    // The far shore: a low strip of hills, all but lost.
    const hills = keepFor(new PlaneGeometry(SHORE.to - SHORE.from, 1, 160, 1));
    const rise = hills.attributes.position;
    for (let i = 0; i < rise.count; i++) {
      const u = rise.getX(i) / (SHORE.to - SHORE.from) + 0.5;
      const high = (0.45 + 0.3 * Math.sin(u * 9 + 1) + 0.17 * Math.sin(u * 23) + 0.06 * Math.sin(u * 61)) * SHORE.high * ease01(u * 5);
      rise.setY(i, rise.getY(i) > 0 ? high : -2);
    }
    const land = keepFor(new MeshBasicNodeMaterial());
    land.colorNode = Fn(() => inFog(airAlong(vec3(0, 0, -1)).mul(0.25)).add(evened()))();
    const shore = new Mesh(hills, land);
    shore.position.set((SHORE.from + SHORE.to) / 2, 0, SHORE.z);

    // ---- the spindrift -----------------------------------------------------------------

    // Drops torn off the tops of the waves. Each belongs to a place on a row and goes back
    // with it, thrown up and blown aside, and is only seen where that row stands high.
    const drop = keepFor(new PlaneGeometry(2, 2));
    const next = randoms(77);
    drop.setAttribute('lot', new InstancedBufferAttribute(Float32Array.from({ length: SPRAY.drops * 4 }, () => next()), 4));
    const spray = keepFor(new MeshBasicNodeMaterial({ transparent: true, depthWrite: false }));
    const lot = attribute('lot', 'vec4');
    const flown = (() => {
      const { cuts, phase, u, levelAt, wide, WIDTH, HEIGHT } = s.ridge;
      const turns = cuts.add(phase).div(SPRAY.rows).add(lot.x).toVar();
      const back = fract(turns).mul(SPRAY.rows).toVar();
      // It is thrown up from somewhere else each time.
      const along = fract(lot.y.add(floor(turns).mul(0.618))).mul(0.84).add(0.08).toVar();
      const level = levelAt(along, int(floor(back))).toVar();
      const beside = max(levelAt(along.sub(0.02), int(floor(back))), levelAt(along.add(0.02), int(floor(back))));
      const went = back.mul(SPRAY.row);
      const throwUp = lot.z.mul(lot.z).mul(SPRAY.up).add(0.25);
      const spot = vec3(
        along.sub(0.5).mul(wide).mul(WIDTH).add(went.mul(lot.w.mul(0.8).add(0.2)).mul(SPRAY.blown)),
        level.mul(u.peak).mul(HEIGHT).mul(0.96).add(went.mul(throwUp)).sub(went.mul(went).mul(SPRAY.falls * 0.5)),
        back.mul(u.spacing).negate().add(lot.w.sub(0.3).mul(0.5)),
      );
      // Only a top throws any: a place with a higher one beside it does not.
      const shown = smoothstep(0.2, 0.5, level).mul(smoothstep(-0.09, -0.01, level.sub(beside))).mul(smoothstep(0, 0.3, back)).mul(smoothstep(SPRAY.rows, SPRAY.rows * 0.35, back));
      return { spot, shown, along };
    })();
    const from = cameraViewMatrix.mul(vec4(flown.spot, 1)).toVar();
    const grain = from.z.negate().div(cameraProjectionMatrix.element(1).element(1)).mul(2).div(s.resolution.y);
    const girth = mix(SPRAY.size[0], SPRAY.size[1], lot.z.mul(lot.w).pow(2));
    const drawnAt = max(girth, grain.mul(0.7));
    spray.vertexNode = cameraProjectionMatrix.mul(from.add(vec4(positionGeometry.xy.mul(drawnAt).mul(select(flown.shown.greaterThan(0.01), 1, 0)), 0, 0)));
    const lamplit = varying(airAlong(vec3(0, 0.2, -1)).mul(1.6).add(light.sodium.mul(light.lampsFor(flown.along)).mul(0.8)));
    const wet = varying(flown.shown.mul(min(girth.div(drawnAt), 1)));
    spray.colorNode = mix(lamplit, vec3(1), s.light.mul(0.8));
    spray.opacityNode = smoothstep(1, 0.3, length(uv().sub(0.5).mul(2))).mul(wet).mul(0.85);
    const drift = keepFor(new InstancedMesh(drop, spray, SPRAY.drops));
    drift.frustumCulled = false;
    drift.renderOrder = 4;

    // ---- the water ---------------------------------------------------------------------

    // The bridge as the water shows it: the way a mirrored ray goes meets the upright plane
    // the bridge stands in, and its side view is read there, softer the further off.
    const view = keepFor(new DataTexture(side, SIDE.across, SIDE.up, RedFormat));
    view.magFilter = LinearFilter;
    view.minFilter = LinearMipmapLinearFilter;
    view.generateMipmaps = true;
    view.wrapS = ClampToEdgeWrapping;
    view.wrapT = ClampToEdgeWrapping;
    view.unpackAlignment = 1;
    view.needsUpdate = true;
    const perTexel = (SIDE.to - SIDE.from) / SIDE.across;
    const bridgeAlong = (o, d, rough) => {
      const off = o.xz.sub(vec2(...MIDDLE));
      const towards = dot(d.xz, vec2(...ACROSS));
      const t = dot(off, vec2(...ACROSS)).negate().div(select(abs(towards).lessThan(1e-3), float(1e-3), towards)).toVar();
      const q = o.add(d.mul(t));
      const along = dot(off, vec2(...ALONG)).add(dot(d.xz, vec2(...ALONG)).mul(t)).toVar();
      const spot = vec2(along.sub(SIDE.from).div(SIDE.to - SIDE.from), q.y.div(SIDE.high));
      const inside = t.greaterThan(0).and(spot.y.lessThan(1)).and(spot.x.greaterThan(0)).and(spot.x.lessThan(1));
      const cover = texture(view, clamp(spot, 0, 1)).level(max(t.mul(rough).div(perTexel).mul(1.2).add(1).log2(), 0)).r;
      const far = length(q.sub(cameraPosition));
      return { cover: select(inside, cover, float(0)).mul(exp(far.mul(light.fog).negate())), along };
    };
    // What the water mirrors along the direction `d` from the pixel's own place.
    const waterSky = (d, blur = null) => {
      if (blur !== null) return airAlong(d).mul(mix(0.4, 1, s.light));
      return Fn(() => {
        const way = normalize(d).toVar();
        const rough = length(p.sub(cameraPosition)).mul(ROUGH_FAR).add(ROUGH).toVar();
        const { cover, along } = bridgeAlong(p, way, rough);
        const red = vec3(...PAINT[1]).mul(airAlong(vec3(0, 1, 0)).mul(0.8).add(light.sodium.mul(light.lampsAbout(along)).mul(0.5)));
        const back = mix(airAlong(way), red, cover);
        // In a low smooth wave a lamp is drawn out into a bright ring round its foot, so water that
        // stands at all shows less of them here; a tall face has its own (see `gleam`).
        const lamps = light.mirrored(p, way, rough).mul(mix(1, 0.3, smoothstep(0.08, 0.6, p.y)));
        return light.thrown(back, lamps).mul(mix(2, 1, s.light));
      })();
    };

    // The wind on the water: the normal `normal` at the world point `world`, leant by the small
    // waves there, each let go where it would be finer than the picture.
    const chop = ({ world: on, normal }) => {
      const up = normalize(normal);
      const covers = max(length(dFdx(on)), length(dFdy(on)));
      const bend = mx_noise_float(on.mul(0.31).add(vec3(0, s.time.mul(0.1), 0))).mul(5).add(mx_noise_float(on.mul(0.9).add(11)).mul(2.2));
      const other = mx_noise_float(on.mul(0.39).add(vec3(23, s.time.mul(-0.12), 5))).mul(5).add(mx_noise_float(on.mul(1.25).add(47)).mul(1.8));
      const gust = mx_noise_float(vec3(on.x.mul(0.07), s.time.mul(0.1), on.z.mul(0.07))).mul(0.75).add(0.85);
      let lean = vec3(0);
      CHOP.forEach(([x, y, z, long, fast, high], n) => {
        const whole = Math.hypot(x, y, z);
        const way = [x / whole, y / whole, z / whole];
        const turn = (Math.PI * 2) / long;
        const phase = dot(on, vec3(...way)).mul(turn).add(s.time.mul(fast)).add((n % 2 ? bend : other).mul(0.8 + n * 0.7));
        lean = lean.add(vec3(...way).mul(cos(phase).mul(sin(phase).mul(0.45).add(1)).mul(high).mul(smoothstep(...CHOP_LOST, covers.mul(turn)).oneMinus())));
      });
      return normalize(up.sub(lean.sub(up.mul(dot(lean, up))).mul(gust)));
    };

    // How far the world point `on` is from the nearest pier's side: only the near tower's are
    // near enough for the foam about them to be seen.
    const offPiers = (on) => {
      let least = float(1e3);
      for (const [x, , z] of stands.slice(0, 4)) least = min(least, length(on.xz.sub(vec2(x, z))));
      return min(least.sub(PIER_PROFILE[1][0]), length(on.xz.sub(vec2(...BUOY_AT))).sub(0.35));
    };
    const wash = (on) => {
      const lap = mx_noise_float(vec3(on.x.mul(0.5), s.time.mul(0.35), on.z.mul(0.5))).mul(0.8);
      const near = offPiers(on).add(lap);
      const web = mx_noise_float(vec3(on.x.mul(2.1), s.time.mul(0.25), on.z.mul(2.1))).abs().mul(2.4).oneMinus().mul(0.6).add(mx_noise_float(vec3(on.x.mul(5.7), s.time.mul(0.3), on.z.mul(5.7))).abs().mul(2.2).oneMinus().mul(0.4));
      const amount = smoothstep(3.4, 0.2, near).mul(0.95);
      return smoothstep(0, 0.45, web.sub(amount.oneMinus())).mul(smoothstep(0, 0.15, amount)).mul(0.75);
    };
    // Spindrift: foam in torn streaks over the tops of the waves that stand high, going with
    // them as they run away.
    const froth = ({ world: on, normal, stood }) => Fn(() => {
      const foam = wash(on).mul(smoothstep(0.4, 1.4, stood).oneMinus()).toVar();
      If(stood.greaterThan(0.1), () => { foam.assign(max(foam, breaking({ on, normal, stood }))); });
      return foam;
    })();
    const breaking = ({ on, normal, stood }) => {
      const { cuts, phase, u } = s.ridge;
      const went = on.z.add(cuts.add(phase).mul(u.spacing));
      const at3 = vec3(on.x, on.y.mul(0.32), went);
      const warp = vec3(mx_noise_float(at3.mul(1.2)), mx_noise_float(at3.mul(1.2).add(9)), mx_noise_float(at3.mul(1.2).add(21))).mul(0.5);
      const web = mx_noise_float(at3.mul(2.3).add(warp)).abs().mul(2.6).oneMinus();
      const fine = mx_noise_float(at3.mul(6.1).add(warp.mul(2.4))).abs().mul(2.2).oneMinus();
      const bubbles = mx_noise_float(at3.mul(vec3(15, 22, 15)));
      const lace = web.mul(0.5).add(fine.mul(0.36)).add(bubbles.mul(0.24));
      const old = clamp(on.z.div(-26), 0, 1);
      const slid = smoothstep(0, 0.4, old);
      const steep = normalize(normal).y.abs();
      const crest = smoothstep(mix(0.22, -0.1, slid), mix(0.85, 0.55, slid), steep).mul(smoothstep(...BREAKS, stood.add(slid.mul(0.9))));
      const patchy = mx_noise_float(at3.mul(vec3(0.7, 0.6, 0.4)).add(40)).mul(0.7).add(0.85);
      const amount = crest.mul(patchy).mul(mix(1, 0.82, slid)).mul(smoothstep(0.6, 1, old).oneMinus());
      return smoothstep(0.02, 0.36, lace.sub(amount.oneMinus())).mul(smoothstep(0, 0.2, amount)).mul(0.85);
    };
    // The light on and in the ridge's water. A wave lights with the run of lamps of its own
    // band, which stands behind it: their sodium comes through the thin of its top and is lost
    // in the green of its foot. The lamps run down its faces in long broken streaks, and the
    // pale of the fog lies on what leans up to it and along its rims.
    const gleam = ({ world: on, normal, smooth = normal, stood, tint, froth: foamed = null }) => Fn(() => {
      const eye = normalize(cameraPosition.sub(on)).toVar();
      const n = normalize(normal).toVar();
      const bounce = reflect(eye.negate(), n).toVar();
      const { matt } = shedOn(on, n);
      const thin = smoothstep(0.7, 6, stood).toVar();
      const standing = smoothstep(0.1, 1.4, stood).toVar();
      // Only a tall face shows the lamps whole: in a low one they would be rings about its foot.
      const tall = smoothstep(0.9, 3, stood).toVar();
      const facing = max(dot(n, eye), 0).toVar();
      const edge = pow(facing.oneMinus(), 2).toVar();
      // The side of each small wave that leans up to the pale sky catches it, and the other
      // is darker: without that a steep face would be as smooth as glass.
      const caught = clamp(dot(n.sub(normalize(smooth)), vec3(0.45, 0.85, -0.3)).mul(9).add(1), 0.1, 3.2).toVar();
      const pale = airAlong(normalize(vec3(n.x, 0.1, n.z)));
      const flare = light.lampsFor(on.x.div(s.ridge.wide.mul(s.ridge.WIDTH)).add(0.5)).toVar();
      // The water inside is never even: its light goes in slow curtains.
      const murk = mx_noise_float(on.mul(vec3(1.2, 0.4, 0.9)).add(vec3(0, s.time.mul(-0.5), 0))).mul(0.5).add(0.95);
      const inner = mix(vec3(...GREEN), light.sodium.mul(0.95).add(vec3(0.02, 0.06, 0.02)), thin.mul(thin).mul(0.85)).mul(mix(vec3(1), tint.mul(1.3), 0.25));
      const through = inner.mul(thin.mul(0.85).add(0.05)).mul(standing).mul(murk).mul(caught.mul(0.5).add(0.5)).mul(edge.mul(0.9).add(0.42)).mul(flare.mul(1.9).add(0.16));
      // What a face turned to the eye mirrors lies behind the eye, where the bridge goes on as
      // it does in front: so it is shown the same lamps.
      const ahead = normalize(vec3(bounce.x, bounce.y.abs(), bounce.z.abs().negate()));
      const streaks = vec3(0).toVar();
      If(tall.greaterThan(0.01), () => {
        streaks.assign(light.mirrored(on, ahead, float(0.042), true).mul(edge.mul(0.75).add(0.13)).mul(tall));
      });
      const sky = pale.mul(edge.mul(0.75).add(caught.sub(0.9).max(0).mul(0.3)).add(n.y.max(0).mul(0.25))).mul(standing);
      const clear = foamed ? foamed.oneMinus() : float(1);
      const white = foamed ? foamed.mul(foamed).mul(pale.mul(3.2).add(matt.mul(2.6)).add(light.sodium.add(0.12).mul(flare).mul(thin).mul(0.7))).mul(caught.mul(0.5).add(0.5)) : vec3(0);
      const deep = matt.mul(vec3(0.05, 0.14, 0.12)).mul(thin.mul(0.9).add(0.06)).mul(caught.mul(0.6).add(0.4));
      const dark = through.add(streaks).add(sky).add(deep).mul(clear).add(white);
      // By day the water is lit from all round, and the lamps only stain its thin tops.
      const day = tint.mul(thin).mul(0.16).mul(murk).add(pale.mul(edge.mul(0.2).add(caught.sub(0.9).max(0).mul(0.1)))).mul(standing).mul(clear)
        .add(light.sodium.mul(flare).mul(thin).mul(edge.add(0.25)).mul(0.22)).add(pale.mul(foamed ?? 0).mul(0.4));
      return mix(dark, day, s.light);
    })();
    const seaAt = () => ({ level: float(SEA), depth: float(6), foam: null, bottom: null });

    const sea = keepFor(new MeshBasicNodeMaterial({ polygonOffset: true, polygonOffsetFactor: 4, polygonOffsetUnits: 4 }));
    sea.colorNode = Fn(() => {
      const n = chop({ world: p, normal: vec3(0, 1, 0) }).toVar();
      const foamed = wash(p).toVar();
      const { colour } = seawater(s, { world: p, normal: n, froth: foamed, depth: float(6), sky: waterSky, rippled: true });
      // Lying flat it has none of a wave's own light: only what the lamps shed on its foam.
      const { matt } = shedOn(p, n);
      const pale = airAlong(normalize(vec3(n.x, 0.1, n.z)));
      const lit = foamed.mul(foamed).mul(mix(pale.mul(3.2).add(matt.mul(2.6)), pale.mul(0.4), s.light)).add(matt.mul(vec3(0.003, 0.008, 0.007)).mul(s.light.oneMinus()));
      return inFog(colour.mul(mix(0.5, 1, s.light)).add(lit).mul(mix(1, 0.5, world.shade(p)))).add(evened());
    })();
    const plane = keepFor(new PlaneGeometry(REACH * 2, REACH * 2));
    plane.rotateX(-Math.PI / 2);
    const water = new Mesh(plane, sea);
    water.frustumCulled = false;

    // The fog itself, where there is nothing else to see: drawn after all that is solid.
    const nothing = keepFor(new MeshBasicNodeMaterial({ side: BackSide, depthWrite: false }));
    nothing.colorNode = light.openFog(normalize(p.sub(cameraPosition))).add(evened());
    const dome = new Mesh(keepFor(new SphereGeometry(DOME, 32, 16)), nothing);
    dome.frustumCulled = false;
    dome.renderOrder = 2;

    const object = new Group();
    object.add(water, bridge, train, buoy, shore, dome, lamps, drift);
    // The all-round picture is drawn six times over: it goes without the lattice and the lamps.
    const unlisted = [lamps, drift, ...bridge.children.filter((mesh) => mesh.material === flats)].map((mesh) => surroundings.leaveOut(mesh));

    const [ax, az] = ALONG;
    return {
      colour: shoulder(airAlong(s.ray)).add(evened()),
      object,
      ridge: {
        inside: true,
        apron: APRON,
        ebb: EBB,
        sky: waterSky,
        sea: seaAt,
        gleam,
        chop,
        froth,
        haze: (colour) => inFog(colour),
        air: (colour) => inFog(colour),
        shade: (on) => max(world.shade(on), s.light.oneMinus()),
        reflect: surroundings.reflect,
        reader: surroundings.reader,
        light: { direction: new Vector3(-0.5, 0.6, -0.4), colour: new Color(1, 0.8, 0.6) },
      },
      frame: (tick) => {
        light.frame(tick);
        const { lift, x, z } = light.float;
        buoy.position.set(BUOY_AT[0], lift, BUOY_AT[1]);
        buoy.rotation.set(x, 0, z);
        const front = light.trainAt.value;
        train.visible = front > -999;
        train.position.set(MIDDLE[0] + ax * front, RAILS - 0.1, MIDDLE[1] + az * front);
      },
      dispose() {
        for (const off of unlisted) off();
        for (const thing of made) thing.dispose();
      },
    };
  },
};
