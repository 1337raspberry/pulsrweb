// Shallow water on a grid, for a beach: waves that run in over a sloping bed, break, run up
// the sand and drain back. It needs no compute shaders, only pictures drawn into float
// textures that take turns as input and output, so it runs on WebGPU and WebGL 2 alike.
//
// The method is that of Zicore/swash (MIT, src/sim/water.wgsl there), which follows Stelling
// & Duinmeijer (2003): the depth is kept at the middle of each cell and the velocity through
// its faces, and the depth that can pass a face is taken from the upstream side. Run-up,
// bores and drying then need no special cases. A step is two passes, momentum and then
// continuity.
//
// A texel of the state holds: x the water's depth, y the velocity through the cell's +x
// face, z the velocity through its +z face (towards the beach), w the bed's height. The
// grid lies level in the world with its middle at the origin: the open sea is towards -z,
// where row 0 of the grid is its rim, and the beach towards +z. Lengths are world units,
// taken as metres, and times seconds.
import { DataTexture, FloatType, HalfFloatType, LinearFilter, NearestFilter, NodeMaterial, QuadMesh, RedFormat, RenderTarget, Vector4 } from 'three/webgpu';
import { Fn, abs, clamp, dot, exp, float, floor, length, max, min, mix, pow, select, sin, smoothstep, sqrt, texture, uniform, uniformArray, uv, vec2, vec4 } from 'three/tsl';

// Gravity, in metres a second squared.
const GRAVITY = 9.81;
// Water thinner than this, in metres, counts as none.
const DRY = 0.0004;
// The share of a cell that a gravity wave may cross in a step before it is slowed, and that
// the flow may cross in thin and in deep water.
const WAVE_COURANT = 0.66;
const FLOW_COURANT_THIN = 0.45;
const FLOW_COURANT_DEEP = 0.3;
// The share of a cell the fastest wave crosses in a step, which sets how many steps a frame takes.
const STEP_COURANT = 0.5;
// Roughness of the bed (Manning's n), and how strongly short jitter in converging flow is damped.
const MANNING = 0.021;
const CALM = 0.01;
// How far in from the sea's rim, in metres, the water is led by the swell that comes in.
const RIM = 3;
// Seconds over which the bed follows what lifts it: a bed that jumps knocks the water about.
const BED_EASE = 0.05;
// Most pokes taken in one frame.
const POKES = 4;
// Seconds for foam to fade on water and on sand left dry, and for wet sand to dry.
const FOAM_LIFE = 1.9;
const FOAM_LIFE_DRY = 0.7;
const DRYING = 7;
// Foam is made where the flow runs together faster than the first of these, in metres a
// second per metre, and fully at the second; and along the thin edge of water running
// faster than these speeds, in metres a second.
const BREAKING = [1.1, 4];
const RUSHING = [0.9, 2.6];
// The longest frame, in seconds, and the most steps in one.
const LONGEST = 1 / 30;
const MOST_STEPS = 6;
// The water is the solver's own well inside the grid and the still sea's at its edges: over
// this many cells in from each side and from the rim.
const SIDE_CELLS = 10;
const RIM_CELLS = 6;
// The softened surface is a bell curve's worth of the surface along z: this many reads each
// side of a point, out to this many of the curve's widths.
const SOFT_TAPS = 6;
const SOFT_REACH = 2.5;

// Makes the water: `across` by `deep` cells of `cell` metres. `bedAt(x, z)` is the bed's
// height at a world point, in ordinary code; `sea` the still sea's level and `deepest` its
// greatest depth. `under(xz)`, if given, is a node: how far, 0 to 1, something under the
// water at the world point `xz` (a vec2 of x and z) lifts the bed there, a full 1 lifting it
// by the share `u.lift` of the still water's depth. The water rides up on a lifted bed at
// once, and what it sheds runs on as waves.
export function createShallows({ across = 256, deep = 192, cell = 0.25, bedAt, sea = 0, deepest = 2.2, under = null }) {
  const size = vec2(across, deep);
  const texel = vec2(1 / across, 1 / deep);
  const span = { x: across * cell, z: deep * cell };
  const reach = vec2(span.x, span.z);

  // The still bed, a texel a cell.
  const beds = new Float32Array(across * deep);
  for (let j = 0; j < deep; j++) {
    for (let i = 0; i < across; i++) beds[j * across + i] = bedAt((i + 0.5 - across / 2) * cell, (j + 0.5 - deep / 2) * cell);
  }
  const bedMap = new DataTexture(beds, across, deep, RedFormat, FloatType);
  bedMap.magFilter = bedMap.minFilter = NearestFilter;
  bedMap.needsUpdate = true;

  const whole = { type: FloatType, depthBuffer: false, magFilter: NearestFilter, minFilter: NearestFilter };
  const half = { type: HalfFloatType, depthBuffer: false, magFilter: LinearFilter, minFilter: LinearFilter };
  let state = new RenderTarget(across, deep, whole);
  let stateNext = new RenderTarget(across, deep, whole);
  // What is drawn from, read between texels: the height of the water's surface (of the bed,
  // where it is dry), the surface's slope along x and along z, and the water's depth.
  const surface = new RenderTarget(across, deep, half);
  // The surface's height again, softened along z: see `swellAt`.
  const soft = new RenderTarget(across, deep, half);
  // Foam, and how wet the sand is, each remembered from the frame before.
  let skin = new RenderTarget(across, deep, half);
  let skinNext = new RenderTarget(across, deep, half);

  const u = {
    dt: uniform(1 / 120),
    frame: uniform(1 / 60),
    time: uniform(0),
    // Metres of swell that comes in at the rim, and its period in seconds.
    swell: uniform(0),
    period: uniform(2.6),
    // The share of the still water's depth that a full `under` lifts the bed by.
    lift: uniform(0),
    // How wide, in metres, the bell curve is that the softened surface is taken over.
    soft: uniform(0.5),
  };
  // A poke: x and z where, in metres, its radius, and the metres it lifts the water there.
  const pokes = uniformArray(Array.from({ length: POKES }, () => new Vector4(0, 0, 1, 0)), 'vec4');
  let poked = 0;

  const S = texture(state.texture);
  const K = texture(skin.texture);

  const deepShare = (h) => smoothstep(0.6, 1.5, h);
  // The depth that can pass the face between cells `a` and `b`, from the upstream side.
  const faceDepth = (a, b, vel) => {
    const bed = max(a.w, b.w);
    const za = a.x.add(a.w);
    const zb = b.x.add(b.w);
    const up = select(vel.greaterThan(0), za, select(vel.lessThan(0), zb, max(za, zb)));
    return max(up.sub(bed), 0);
  };
  // Gravity on a face: the true one unless the water is too deep for the step.
  const faceGravity = (a, b, k) => {
    const h = max(max(a.x.add(a.w), b.x.add(b.w)).sub(max(a.w, b.w)), 1e-4);
    return min(GRAVITY, k.mul(k).mul(h).reciprocal().mul(WAVE_COURANT * WAVE_COURANT));
  };
  const cellOf = () => floor(uv().mul(size));

  const momentum = Fn(() => {
    const at = uv();
    const tap = (i, j) => S.sample(at.add(vec2(i, j).mul(texel))).toVar();
    const C = tap(0, 0);
    const E = tap(1, 0);
    const W = tap(-1, 0);
    const So = tap(0, 1);
    const N = tap(0, -1);
    const EE = tap(2, 0);
    const SS = tap(0, 2);
    const SE = tap(1, 1);
    const NE = tap(1, -1);
    const SW = tap(-1, 1);

    const k = u.dt.div(cell).toVar();
    const headC = C.x.add(C.w).toVar();

    // The volume that passes each face round both velocity points.
    const qxW = faceDepth(W, C, W.y).mul(W.y).toVar();
    const hE = faceDepth(C, E, C.y).toVar();
    const qxC = hE.mul(C.y).toVar();
    const qxE = faceDepth(E, EE, E.y).mul(E.y).toVar();
    const qzN = faceDepth(N, C, N.z).mul(N.z).toVar();
    const hS = faceDepth(C, So, C.z).toVar();
    const qzC = hS.mul(C.z).toVar();
    const qzS = faceDepth(So, SS, So.z).mul(So.z).toVar();
    const qzE = faceDepth(E, SE, E.z).mul(E.z).toVar();
    const qzNE = faceDepth(NE, E, NE.z).mul(NE.z).toVar();
    const qxS = faceDepth(So, SE, So.y).mul(So.y).toVar();
    const qxSW = faceDepth(SW, So, SW.y).mul(SW.y).toVar();

    const calm = min(float(CALM), u.dt.reciprocal().mul(0.07 * cell * cell)).mul(u.dt).div(cell * cell).toVar();
    const outC = qxC.sub(qxW).add(qzC).sub(qzN).toVar();
    const outE = qxE.sub(qxC).add(qzE).sub(qzNE).toVar();
    const outS = qxS.sub(qxSW).add(qzS).sub(qzC).toVar();

    // One face's new velocity: what it carries in, the slope of the surface, a little
    // smoothing where the flow runs together, the drag of the bed, and a limit.
    const moved = ({ own, depth, other, carried, gap, gravity, converging, cross }) => {
      const hm = max(C.x.add(other.x).mul(0.5), depth.mul(0.5)).toVar();
      const pushed = own
        .sub(k.mul(carried).div(max(hm, 0.004)))
        .sub(gravity.mul(k).mul(gap))
        .add(calm.mul(smoothstep(0.015, 0.12, min(C.x, other.x))).mul(converging).div(max(hm, 0.004)))
        .toVar();
      const speed = sqrt(pushed.mul(pushed).add(cross.mul(cross)));
      const hf = max(hm, 0.002).toVar();
      const drag = u.dt.mul(speed.mul(GRAVITY * MANNING * MANNING).div(pow(hf, 4 / 3)).add(hf.mul(hf).reciprocal().mul(3e-6))).add(1);
      const most = min(mix(float(FLOW_COURANT_THIN), float(FLOW_COURANT_DEEP), deepShare(hf)).div(k), sqrt(hf.add(0.02).mul(GRAVITY)).mul(3.2));
      return select(depth.greaterThan(DRY), clamp(pushed.div(drag), most.negate(), most), 0);
    };

    const along = moved({
      own: C.y,
      depth: hE,
      other: E,
      carried: max(qxW.add(qxC).mul(0.5), 0).mul(C.y.sub(W.y))
        .add(min(qxC.add(qxE).mul(0.5), 0).mul(E.y.sub(C.y)))
        .add(max(qzN.add(qzNE).mul(0.5), 0).mul(C.y.sub(N.y)))
        .add(min(qzC.add(qzE).mul(0.5), 0).mul(So.y.sub(C.y))),
      gap: E.x.add(E.w).sub(headC),
      gravity: faceGravity(C, E, k),
      converging: outE.sub(outC),
      cross: C.z.add(E.z).add(N.z).add(NE.z).mul(0.25),
    });
    const inward = moved({
      own: C.z,
      depth: hS,
      other: So,
      carried: max(qzN.add(qzC).mul(0.5), 0).mul(C.z.sub(N.z))
        .add(min(qzC.add(qzS).mul(0.5), 0).mul(So.z.sub(C.z)))
        .add(max(qxW.add(qxSW).mul(0.5), 0).mul(C.z.sub(W.z)))
        .add(min(qxC.add(qxS).mul(0.5), 0).mul(E.z.sub(C.z))),
      gap: So.x.add(So.w).sub(headC),
      gravity: faceGravity(C, So, k),
      converging: outS.sub(outC),
      cross: C.y.add(So.y).add(W.y).add(SW.y).mul(0.25),
    });

    const here = cellOf();
    const still = C.x.add(E.x).add(So.x).lessThan(DRY);
    return vec4(
      C.x,
      select(still.or(here.x.greaterThan(across - 1.5)), 0, along),
      select(still.or(here.y.greaterThan(deep - 1.5)), 0, inward),
      C.w,
    );
  });

  // The swell that comes in at the rim, at a point 0 to 1 across it: its height in metres.
  const incoming = (across01) => u.swell.mul(sin(u.time.div(u.period).mul(Math.PI * 2).add(across01.mul(2.4))));

  const continuity = Fn(() => {
    const at = uv();
    const tap = (i, j) => S.sample(at.add(vec2(i, j).mul(texel))).toVar();
    const C = tap(0, 0);
    const E = tap(1, 0);
    const So = tap(0, 1);
    const W = tap(-1, 0);
    const N = tap(0, -1);
    const here = cellOf().toVar();

    const out = faceDepth(C, E, C.y).mul(C.y)
      .sub(select(here.x.lessThan(0.5), 0, faceDepth(W, C, W.y).mul(W.y)))
      .add(faceDepth(C, So, C.z).mul(C.z))
      .sub(select(here.y.lessThan(0.5), 0, faceDepth(N, C, N.z).mul(N.z)));
    const s = vec4(max(C.x.sub(u.dt.div(cell).mul(out)), 0), C.y, C.z, C.w).toVar();
    // The bed moves under the water, which rides up and down on it.
    if (under) {
      const base = texture(bedMap, at).x.toVar();
      const raised = base.add(u.lift.mul(under(at.sub(0.5).mul(reach))).mul(clamp(base.negate().add(sea), 0, deepest)));
      s.w.assign(mix(raised, C.w, exp(u.dt.div(-BED_EASE))));
    }

    // The rim follows the swell that comes in and takes up the waves going out.
    const fromRim = here.y.add(0.5).mul(cell);
    const q = max(fromRim.div(RIM).oneMinus(), 0);
    const led = exp(u.dt.mul(-14).mul(q).mul(q)).oneMinus().mul(smoothstep(0.1, 0.6, float(sea).sub(C.w)));
    const wave = incoming(at.x);
    const rest = max(float(sea).sub(C.w), 0.2);
    s.x.assign(mix(s.x, max(wave.add(sea).sub(C.w), 0), led));
    s.y.assign(mix(s.y, 0, led));
    s.z.assign(mix(s.z, wave.mul(sqrt(rest.reciprocal().mul(GRAVITY))), led));

    const p = at.sub(0.5).mul(reach);
    for (let n = 0; n < POKES; n++) {
      const poke = pokes.element(n);
      const d = p.sub(poke.xy);
      const r2 = dot(d, d).div(poke.z.mul(poke.z));
      const w = exp(r2.negate()).mul(select(r2.lessThan(6).and(s.x.greaterThan(0.002)), 1, 0));
      s.x.assign(max(s.x.add(poke.w.mul(w).mul(min(s.x.div(0.05), 1))), 0));
    }

    // A cell whose numbers broke is still water again, not the seed of a blow-up.
    const sound = abs(s.x).lessThan(1e3).and(abs(s.y).lessThan(1e3)).and(abs(s.z).lessThan(1e3));
    return select(sound, s, vec4(max(float(sea).sub(C.w), 0), 0, 0, C.w));
  });

  const reset = Fn(() => {
    const bed = texture(bedMap, uv()).x;
    return vec4(max(float(sea).sub(bed), 0), 0, 0, bed);
  });

  const surfaced = Fn(() => {
    const at = uv();
    const tap = (i, j) => S.sample(at.add(vec2(i, j).mul(texel))).toVar();
    const C = tap(0, 0);
    const E = tap(1, 0);
    const W = tap(-1, 0);
    const So = tap(0, 1);
    const N = tap(0, -1);
    const top = C.x.add(C.w).toVar();
    // A dry neighbour says nothing about the water's slope.
    const topOf = (n) => select(n.x.greaterThan(DRY), n.x.add(n.w), top);
    const wet = select(C.x.greaterThan(DRY), 1, 0);
    const slopeX = topOf(E).sub(topOf(W)).div(2 * cell).mul(wet);
    const slopeZ = topOf(So).sub(topOf(N)).div(2 * cell).mul(wet);
    return vec4(top, slopeX, slopeZ, C.x);
  });

  // The surface's height with whatever is shorter along z than `u.soft` smoothed out of it.
  const softened = Fn(() => {
    const at = uv();
    const stride = u.soft.mul(SOFT_REACH / SOFT_TAPS / span.z);
    const sum = float(0).toVar();
    let total = 0;
    for (let n = -SOFT_TAPS; n <= SOFT_TAPS; n++) {
      const weight = Math.exp(-0.5 * ((n / SOFT_TAPS) * SOFT_REACH) ** 2);
      total += weight;
      sum.addAssign(texture(surface.texture, at.add(vec2(0, stride.mul(n)))).x.mul(weight));
    }
    return vec4(sum.div(total), 0, 0, 1);
  });

  const skinned = Fn(() => {
    const at = uv();
    const tap = (i, j) => S.sample(at.add(vec2(i, j).mul(texel))).toVar();
    const C = tap(0, 0);
    const W = tap(-1, 0);
    const N = tap(0, -1);
    const flow = vec2(C.y.add(W.y), C.z.add(N.z)).mul(0.5).toVar();
    const speed = length(flow);
    // Foam rides the current: what was upstream a frame ago is here now.
    const before = K.sample(at.sub(flow.mul(u.frame).div(reach)));
    const stayed = K.sample(at);
    const spreading = C.y.sub(W.y).add(C.z).sub(N.z).div(cell);
    const breaking = smoothstep(...BREAKING, spreading.negate()).mul(smoothstep(0.02, 0.15, C.x));
    const edge = smoothstep(...RUSHING, speed).mul(smoothstep(0.03, 0.12, C.x).oneMinus()).mul(select(C.x.greaterThan(DRY), 1, 0));
    const life = select(C.x.greaterThan(DRY), FOAM_LIFE, FOAM_LIFE_DRY);
    const foam = clamp(before.x.mul(exp(u.frame.div(life).negate())).add(breaking.mul(5).add(edge.mul(1.6)).mul(u.frame)), 0, 1);
    const damp = max(stayed.y.sub(u.frame.div(DRYING)), smoothstep(0.001, 0.01, C.x));
    return vec4(foam, damp, 0, 1);
  });

  const pass = (node) => {
    const material = new NodeMaterial();
    material.fragmentNode = node;
    material.depthTest = false;
    material.depthWrite = false;
    return new QuadMesh(material);
  };
  const quads = { reset: pass(reset()), momentum: pass(momentum()), continuity: pass(continuity()), surface: pass(surfaced()), soft: pass(softened()), skin: pass(skinned()) };
  const draw = (renderer, quad, target) => {
    renderer.setRenderTarget(target);
    quad.render(renderer);
  };

  const skinRead = texture(skin.texture);
  // The fastest a wave runs here, which a step has to keep inside a cell.
  const fastest = Math.sqrt(GRAVITY * (deepest + 0.6)) + 1;
  const longestStep = (STEP_COURANT * cell) / fastest;
  let fresh = true;

  // Moves the water on by `seconds`, and draws the pictures it is read from.
  function step(renderer, seconds) {
    const before = renderer.getRenderTarget();
    const mrt = renderer.getMRT();
    renderer.setMRT(null);
    if (fresh) {
      draw(renderer, quads.reset, state);
      fresh = false;
    }
    const frame = Math.min(Math.max(seconds, 0), LONGEST);
    const steps = frame > 0 ? Math.min(Math.max(Math.ceil(frame / longestStep), 1), MOST_STEPS) : 0;
    u.frame.value = frame;
    u.dt.value = steps ? Math.min(frame / steps, longestStep) : 0;
    for (let n = 0; n < steps; n++) {
      u.time.value += u.dt.value;
      S.value = state.texture;
      draw(renderer, quads.momentum, stateNext);
      [state, stateNext] = [stateNext, state];
      S.value = state.texture;
      draw(renderer, quads.continuity, stateNext);
      [state, stateNext] = [stateNext, state];
      if (poked) {
        for (const poke of pokes.array) poke.w = 0;
        poked = 0;
      }
    }
    S.value = state.texture;
    draw(renderer, quads.surface, surface);
    draw(renderer, quads.soft, soft);
    K.value = skin.texture;
    draw(renderer, quads.skin, skinNext);
    [skin, skinNext] = [skinNext, skin];
    skinRead.value = skin.texture;
    renderer.setRenderTarget(before);
    renderer.setMRT(mrt);
  }

  // Lifts the water round the world point `x`, `z` by `lift` metres at the middle (or digs
  // it, if negative), over about `radius` metres.
  function poke(x, z, radius = 1.5, lift = 0.4) {
    pokes.array[poked % POKES].set(x, z, radius, lift);
    poked++;
  }

  // Where the world point `xz` (a vec2 of x and z) is in the water's pictures, and how much
  // of the water there is the solver's own: 1 well inside the grid, 0 at its sides and its
  // rim and beyond them, where the sea lies still.
  const placeOf = (xz) => xz.div(reach).add(0.5);
  const shareAt = (at) => {
    const side = SIDE_CELLS / across;
    const sides = smoothstep(0, side, at.x).mul(smoothstep(0, side, at.x.oneMinus()));
    const ends = smoothstep(0, RIM_CELLS / deep, at.y).mul(smoothstep(-0.02, 0, at.y.oneMinus()));
    return sides.mul(ends);
  };
  // The water at the world point `xz`, over a bed whose height there is `bed`: the height of
  // its `surface`, its `depth`, its `slope` (along x and along z), and `share`, as above.
  // Read in a vertex shader it has to be told so (`vertex`), and has no `foam` or `damp`:
  // how much foam lies on the water, and how wet the sand is, each 0 to 1.
  const at = (xz, bed, { vertex = false } = {}) => {
    const place = placeOf(xz);
    const share = shareAt(place);
    const surf = vertex ? texture(surface.texture, place, 0) : texture(surface.texture, place);
    const still = max(float(sea).sub(bed), 0);
    const lifted = mix(still, max(surf.x.sub(bed), 0), share);
    const read = { surface: lifted.add(bed), depth: mix(still, surf.w, share), slope: surf.yz.mul(share), share };
    if (vertex) return read;
    const lain = skinRead.sample(place);
    return { ...read, foam: lain.x.mul(share), damp: lain.y.mul(share) };
  };
  // The height of the water's surface over the still sea at the world point `xz`, where the
  // sea is deep, softened along z over `u.soft` metres: for a surface whose points move
  // along z and stand further apart than the water's cells. Such points pass through a
  // steep wave in a frame or two, and what they draw of it changes with where they happen
  // to stand, so it shakes though the water does not; softened over about the distance
  // between them, they draw the same shape wherever they stand. For either shader stage.
  const swellAt = (xz) => {
    const place = placeOf(xz);
    return texture(soft.texture, place, 0).x.sub(sea).mul(shareAt(place));
  };

  return {
    across, deep, cell, span, sea, deepest, u, step, poke, at, swellAt,
    // Still water again, at the next step.
    restart: () => { fresh = true; },
    dispose() {
      for (const target of [state, stateNext, surface, soft, skin, skinNext]) target.dispose();
      for (const quad of Object.values(quads)) quad.material.dispose();
      bedMap.dispose();
    },
  };
}
