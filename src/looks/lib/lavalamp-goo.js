// What bursts out of the lava lamp on a drop: a few dozen lumps on baked paths, run together into one
// surface that is walked to per pixel, and loose drops thrown ahead of it.
import { DoubleSide, Group, IcosahedronGeometry, InstancedBufferAttribute, InstancedMesh, InterpolationSamplingMode, InterpolationSamplingType, Mesh, MeshBasicNodeMaterial, Object3D } from 'three/webgpu';
import {
  Break, Discard, Fn, If, Loop, abs, attribute, cameraFar, cameraNear, cameraPosition, cameraProjectionMatrixInverse, cameraViewMatrix, cameraWorldMatrix, clamp, countTrailingZeros, dot, exp, float, inverseSqrt, instancedBufferAttribute, int, length, log, max, min, mix, normalLocal, normalize,
  positionGeometry, positionLocal, positionWorld, pow, property, reflect, select, smoothstep, sqrt, uint, uniform, uniformArray, uvec2, uvec4, varying, vec2, vec3, vec4, viewZToPerspectiveDepth,
} from 'three/tsl';
import { onFilm } from './hall.js';
import { HORNED, MOST, createLumps } from './lavalamp-lumps.js';
import { createShade } from './lavalamp-shade.js';
import { AMP, DROP, GLASS, TABLE } from './lavalamp-sizes.js';
import { createTiles } from './lavalamp-tiles.js';
import { taking } from './ridge-rays.js';

// The most steps a ray takes.
const STEPS = 48;
// How softly the lumps run into one another, and how far beyond itself one still draws the others
// to it, in world units.
const MELD = 0.1;
const REACH = 0.34;
const REST = Math.exp(-REACH / MELD);
// How far past what is known to be clear a step goes, the share of the distance that is trusted,
// and the nearest a ray must come to have arrived, in pixels.
const BOLD = 1.35;
const TRUST = 0.94;
const NEAR = 0.35;
// The least a ray moves on, in world units, so that one that only grazes a lump gets past it.
const LEAST = 0.02;
// Within this of the goo a ray goes by how fast it is closing in, but no more than so many times what
// is clear, and not at all when it is going past.
const CLOSE = 0.08;
const FURTHEST = 3;
// Nor further past what is clear than this, in world units, so that it cannot step over a thin rope.
const PAST = 0.03;
// How many steps the net's corners take, and how far off nothing is looked for any more.
const CONE_STEPS = 20;
const FAR = 40;
// How far beyond the lumps the surface they make together may stand, in world units.
const SWELL = 0.2;
// Where the goo leaves the glass.
const NECK = GLASS.at(-1)[0];
// Loose drops, and how fast things fall, in units a second each second, as the baked paths do.
const DROPS = 260;
const GRAVITY = 13;
// One that has landed dries away between these seconds after, and what is still about thins to
// nothing in this many before the goo is gone.
const DRIES = [0.3, 0.8];
const THINS = 0.6;

// The goo for the look being built with the context `c`, lit by the lamp's `light`, `{ glow, colour }`.
export function createGoo(c, light) {
  const group = new Group();

  const lumps = createLumps();
  const heads = uniformArray(lumps.heads, 'vec4');
  const spans = uniformArray(lumps.spans, 'vec4');
  // How wide a pixel is at a distance of one.
  const pixel = uniform(0.001);
  const flash = uniform(0);
  const { glow, colour: thrown } = light;
  const [lowest, middle, highest] = c.stops;
  // A palette may be one colour three times over: there the goo is shaped by light and shade alone,
  // so it is lit less, or it would all be white.
  const alike = clamp(length(highest.sub(lowest)).mul(1.6), 0, 1).oneMinus();

  // ---- the light on it --------------------------------------------------------------------
  // The goo at `p`, facing `n`, seen along `look`: `thin` is how much light comes through it,
  // `open` how much of the room it sees, `tone` 0 to 1 its own place in the palette.
  const lit = Fn(([p, n, look, thin, open, tone]) => {
    const base = mix(highest, middle, smoothstep(0.25, 0.95, tone)).toVar();
    const up = p.sub(vec3(0, NECK - 0.5, 0)).toVar();
    const far = length(up).toVar();
    // The bulb shines up out of the open neck, and through the glass at what falls past it.
    const near = float(1).div(far.mul(far).mul(0.42).add(1)).toVar();
    const wrap = dot(n, up.div(far).negate()).mul(0.5).add(0.5).toVar();
    const bright = glow.mul(1.5).add(flash.mul(2.2)).toVar();
    // Out of the neck light runs up inside the goo itself.
    const within = exp(length(p.sub(vec3(0, NECK, 0))).mul(-1.15)).mul(1.5).add(thin.mul(near).mul(0.8)).toVar();
    const beside = float(1).div(dot(p.xz, p.xz).mul(0.5).add(1)).mul(smoothstep(NECK - 1.5, NECK + 0.3, p.y).oneMinus()).toVar();
    const inwards = dot(n.xz, normalize(p.xz.add(1e-3)).negate()).mul(0.5).add(0.5).toVar();
    const shone = vec3(0).toVar();
    shone.addAssign(mix(thrown, vec3(1), 0.25).mul(bright).mul(wrap.mul(wrap).mul(near).mul(1.5).add(within).add(beside.mul(inwards.mul(inwards)).mul(0.9))));
    // The window's cool light, the room's own, and the lamp's come back off the walls.
    const key = clamp(dot(n, normalize(vec3(-0.55, 0.6, 0.6))).mul(0.6).add(0.4), 0, 1).toVar();
    shone.addAssign(mix(vec3(0.3, 0.34, 0.42), vec3(1.25), c.light).mul(key.mul(key)).mul(open));
    shone.addAssign(mix(vec3(0.05), vec3(0.5), c.light).add(thrown.mul(bright).mul(0.07)).mul(n.y.mul(0.25).add(0.75)).mul(open));
    // As the wax in the glass: one plain strong colour, deeper where light has a long way through it.
    const deep = clamp(float(1).sub(thin.mul(0.5)).sub(within.mul(0.4)), 0, 1);
    const seen = pow(max(base, 1e-3), vec3(deep.mul(1.1).add(1.2))).mul(shone).mul(alike.mul(0.6).oneMinus()).mul(1.25).toVar();
    // Darker where it meets what it lies on.
    const under = p.y.sub(select(p.x.lessThan(-1.2).and(p.y.greaterThan(1.4)), 1.55, 0)).toVar();
    seen.mulAssign(smoothstep(-0.12, 0.3, under).mul(0.65).add(0.35));
    // The window, soft on its shoulder.
    const shine = pow(clamp(dot(reflect(look, n), normalize(vec3(-0.75, 0.55, 0.5))), 0, 1), 26).mul(open).mul(mix(0.12, 0.3, c.light));
    seen.addAssign(mix(base, vec3(1), 0.6).mul(shine));
    // The film pales strong light: it is given more of its own colour to make up for it.
    seen.assign(max(mix(vec3(dot(seen, vec3(0.2126, 0.7152, 0.0722))), seen, 1.3), 0));
    return onFilm(seen);
  }).setLayout(taking('gooLit', 'vec3', { p: 'vec3', n: 'vec3', look: 'vec3', thin: 'float', open: 'float', tone: 'float' }));

  // ---- the surface ------------------------------------------------------------------------
  const found = property('vec4', 'gooSeen');
  const tiles = createTiles(REACH, SWELL);
  const placed = attribute('placed', 'vec2');
  const corner = placed.add(positionGeometry.xy.mul(vec2(...tiles.size)));
  // The way each pixel looks. It is even across the picture, so the corners' own will do.
  const seenFrom = varying(cameraWorldMatrix.mul(vec4(cameraProjectionMatrixInverse.mul(vec4(corner, 0.5, 1)).xyz, 0)).xyz, 'gooWay');
  // Which lumps a tile is given, a bit for each, sixteen to a number so that they come through whole.
  const given = attribute('given', 'vec4');
  // Taken from one corner and not run between them, which would upset the lowest bits.
  const givenHere = varying(given, 'gooGiven').setInterpolation(InterpolationSamplingType.FLAT, InterpolationSamplingMode.EITHER);
  const bits = (v) => { const u = uvec4(v.add(0.5)); return uvec2(u.x.bitOr(u.y.shiftLeft(uint(16))), u.z.bitOr(u.w.shiftLeft(uint(16)))); };
  // Goes through the lumps whose bits are set, lowest first. Bits, for a list of numbers kept by
  // each pixel is slow to read.
  const through = (set, body) => {
    const low = set.x.toVar();
    const high = set.y.toVar();
    Loop({ start: int(0), end: int(MOST), type: 'int', condition: '<', name: 'nth' }, () => {
      If(low.bitOr(high).equal(uint(0)), () => { Break(); });
      const first = low.notEqual(uint(0)).toVar();
      const word = select(first, low, high).toVar();
      const k = int(countTrailingZeros(word)).add(select(first, int(0), int(32))).toVar();
      word.assign(word.bitAnd(word.sub(uint(1))));
      If(first, () => { low.assign(word); }).Else(() => { high.assign(word); });
      body(k);
    });
  };
  // How strongly lump `k` pulls on `p`, 1 on its own bare surface and nothing from REACH on, with
  // how far off it is and the way out of it. The pulls are added up, so it does not matter which
  // lump comes first.
  const pull = (p, k) => {
    const a = heads.element(k).toVar();
    const b = spans.element(k).toVar();
    const q = p.sub(a.xyz).toVar();
    const square = max(dot(b.xyz, b.xyz), 1e-5).toVar();
    const s = clamp(dot(q, b.xyz).div(square), 0, 1).toVar();
    const thin = b.w.fract().toVar();
    // Where it narrows, its side is nearer than it seems from the rope's own line.
    const slope = a.w.mul(thin.oneMinus()).mul(3).toVar();
    q.subAssign(b.xyz.mul(s));
    const l = max(length(q), 1e-4).toVar();
    const e = l.sub(a.w.mul(mix(1, thin, smoothstep(0, 0.5, s)))).mul(inverseSqrt(slope.mul(slope).div(square).add(1))).toVar();
    return { e, share: max(exp(e.div(-MELD)).sub(REST), 0), out: q.div(l), tone: b.w.floor().mod(HORNED).mul(0.618).fract() };
  };
  // How far `p` is from the goo that the lumps in `set` make together.
  const meet = (p, set) => {
    const nearest = float(1e3).toVar();
    const all = float(REST).toVar();
    through(set, (k) => {
      const { e, share } = pull(p, k);
      nearest.assign(min(nearest, e));
      all.addAssign(share);
    });
    const d = log(all).mul(-MELD).toVar();
    // Further off it is only known to be no nearer than this.
    return max(d, nearest.sub(SWELL));
  };
  // How far every pixel round a corner of the net may go before it can meet the goo: a cone as
  // wide as the squares that meet there is followed until something is in it. What lies between
  // corners is clear for the furthest of them, so whatever is read between them is safe.
  const spread = uniform(0.01);
  const clear = varying(Fn(() => {
    const way = normalize(cameraWorldMatrix.mul(vec4(cameraProjectionMatrixInverse.mul(vec4(corner, 0.5, 1)).xyz, 0)).xyz).toVar();
    const all = bits(given).toVar();
    const t = float(0.15).toVar();
    Loop({ start: int(0), end: int(CONE_STEPS), type: 'int', condition: '<' }, () => {
      const d = meet(cameraPosition.add(way.mul(t)), all).toVar();
      const free = d.sub(t.mul(spread)).toVar();
      If(free.lessThan(t.mul(spread).mul(0.15)).or(t.greaterThan(FAR)), () => { Break(); });
      t.addAssign(free.mul(TRUST));
    });
    return t;
  })(), 'gooClear');
  const march = Fn(() => {
    const eye = cameraPosition;
    const way = normalize(seenFrom).toVar();
    // Which of its tile's lumps this ray comes near enough to for them to matter, and between
    // where it may meet the goo.
    const all = bits(givenHere).toVar();
    const kept = uvec2(0, 0).toVar();
    const from = float(1e4).toVar();
    const start = clear.toVar();
    const to = float(0).toVar();
    through(all, (k) => {
      const a = heads.element(k).toVar();
      const b = spans.element(k).toVar();
      const rel = a.xyz.sub(eye).toVar();
      // Where on its rope the ray comes nearest.
      const slant = dot(way, b.xyz).toVar();
      const square = dot(b.xyz, b.xyz).toVar();
      const s = clamp(slant.mul(dot(way, rel)).sub(dot(b.xyz, rel)).div(max(square.sub(slant.mul(slant)), 1e-5)), 0, 1);
      const at = rel.add(b.xyz.mul(s)).toVar();
      const along = dot(at, way).toVar();
      const miss = dot(at, at).sub(along.mul(along)).toVar();
      const round = a.w.add(REACH).toVar();
      If(miss.lessThan(round.mul(round)).and(along.add(round).greaterThan(start)), () => {
        const bit = uint(1).shiftLeft(uint(k).bitAnd(uint(31))).toVar();
        If(k.lessThan(32), () => { kept.x.assign(kept.x.bitOr(bit)); }).Else(() => { kept.y.assign(kept.y.bitOr(bit)); });
        // The goo stands no further out from it than this: as far as the ray goes along the rope,
        // and round it.
        const inside = a.w.add(SWELL).mul(a.w.add(SWELL)).sub(miss).toVar();
        If(inside.greaterThan(0), () => {
          const half = sqrt(inside).add(abs(slant)).toVar();
          from.assign(min(from, along.sub(half)));
          to.assign(max(to, along.add(half)));
        });
      });
    });
    from.assign(max(from, start));
    // Nothing is seen under the table's top.
    const down = eye.y.negate().div(min(way.y, -1e-4)).toVar();
    const onto = eye.xz.add(way.xz.mul(down)).toVar();
    If(way.y.lessThan(0).and(onto.x.greaterThan(TABLE.x[0])).and(onto.x.lessThan(TABLE.x[1])).and(onto.y.greaterThan(TABLE.z[0])).and(onto.y.lessThan(TABLE.z[1])), () => { to.assign(min(to, down)); });
    Discard(from.greaterThan(to));

    // How far `p` is from the goo.
    const field = (p) => meet(p, kept);

    const t = from.toVar();
    const best = float(1e3).toVar();
    const bestAt = from.toVar();
    const spent = int(0).toVar();
    // Each step goes further than is known to be clear, and is taken back when the clear room round
    // where it lands does not meet that round where it left. Close to the goo it goes as far as the
    // way it is closing in says: the goo is round, so that seldom takes it through.
    const bold = float(BOLD).toVar();
    const room_ = float(0).toVar();
    const stride = float(0).toVar();
    const sure = float(0).toVar();
    Loop({ start: int(0), end: int(STEPS), type: 'int', condition: '<' }, () => {
      const d = field(eye.add(way.mul(t))).toVar();
      spent.addAssign(int(1));
      If(sure.lessThan(0.5).and(bold.greaterThan(1)).and(d.add(room_).lessThan(stride)), () => {
        t.addAssign(room_.mul(TRUST).sub(stride));
        stride.assign(0);
        bold.assign(1);
      }).Else(() => {
        // The nearest it came, in pixels: a near miss is part of a softened edge.
        const by = d.div(t.mul(pixel)).toVar();
        If(by.lessThan(best), () => { best.assign(by); bestAt.assign(t); });
        // What is left to go, or what it overshot by, is made up at the end.
        If(by.lessThan(NEAR), () => { bestAt.assign(t.add(d)); Break(); });
        const closing = room_.sub(d).div(max(stride, 1e-4)).toVar();
        // Further off than this the distance is only a guess, and says nothing of how fast.
        sure.assign(select(d.lessThan(CLOSE).and(room_.lessThan(REACH * 0.7)).and(stride.greaterThan(0)).and(closing.greaterThan(1 / FURTHEST)), 1, 0));
        const next = select(sure.greaterThan(0.5), min(d.div(min(closing, 1)), d.add(PAST)), d.mul(TRUST).mul(bold));
        room_.assign(d);
        stride.assign(max(next, LEAST));
        t.addAssign(stride);
        If(t.greaterThan(to), () => { Break(); });
      });
    });
    const cover = clamp(float(1 + NEAR).sub(best), 0, 1).toVar();
    // One that ran out of steps while creeping along the goo's side is taken to have met it.
    If(spent.equal(int(STEPS)).and(best.lessThan(8)), () => { cover.assign(1); });
    Discard(cover.lessThan(0.02));

    // The way it faces, worked out in the same pass over the lumps as the distance, with where
    // it stands in the palette: each lump has a tone of its own, and they run together.
    const p = eye.add(way.mul(bestAt)).toVar();
    const n = vec3(0).toVar();
    const tone = float(0).toVar();
    const sum = float(1e-4).toVar();
    through(kept, (k) => {
      const { share, out, tone: own } = pull(p, k);
      const much = share.toVar();
      n.addAssign(out.mul(much));
      tone.addAssign(own.mul(much));
      sum.addAssign(much);
    });
    tone.divAssign(sum);
    n.assign(normalize(n));

    // How thick it is behind this point, and how shut in.
    const thin = exp(max(field(p.sub(n.mul(0.22))).negate(), 0).mul(-9)).toVar();
    const open = clamp(field(p.add(n.mul(0.28))).div(0.28), 0, 1).mul(0.75).add(0.25).toVar();
    const grain = clamp(tone.mul(0.55).add(clamp(length(p.sub(vec3(0, NECK, 0))).mul(0.17), 0, 0.5)), 0, 1);
    found.assign(vec4(lit(p, n, way, thin, open, grain), cover));
    return viewZToPerspectiveDepth(cameraViewMatrix.mul(vec4(p, 1)).z, cameraNear, cameraFar);
  });
  // The depth is worked out first and the colour comes with it.
  const goo = new MeshBasicNodeMaterial({ side: DoubleSide });
  goo.vertexNode = vec4(corner, 0.5, 1);
  goo.depthNode = march();
  goo.colorNode = found;
  goo.alphaToCoverage = true;
  const surface = new Mesh(tiles.geometry, goo);
  surface.frustumCulled = false;
  // Laid out for the camera it is drawn by, which may have moved since the update.
  let drawn = false;
  surface.onBeforeRender = (renderer, scene, camera) => {
    spread.value = tiles.spread(camera);
    if (lumps.count) tiles.lay(lumps, camera);
    drawn = true;
  };
  tiles.blank();
  group.add(surface);

  const shade = createShade(c, light, flash);
  group.add(shade.mesh);

  // ---- the loose drops --------------------------------------------------------------------
  // Each is thrown once and flies by formula, drawn out along its way, until it lands and lies.
  const since = uniform(0);
  group.add(createDrops());
  function createDrops() {
    let seed = 7;
    const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const throwns = new Float32Array(DROPS * 4);
    const sizes = new Float32Array(DROPS * 4);
    for (let i = 0; i < DROPS; i++) {
      // Most go at once; the rest follow with the gulps.
      const late = i < DROPS * 0.6 ? 0 : random() * 0.7;
      const turn = random() * Math.PI * 2;
      const rise = 0.35 + random() * 0.95;
      const speed = (late ? 4.5 : 6) + random() * 4.5;
      const v = [Math.cos(turn) * Math.cos(rise) * speed, Math.sin(rise) * speed, Math.sin(turn) * Math.cos(rise) * speed + 0.8];
      const y0 = NECK + 0.45;
      // When it is down on the amplifier, or on the table, if it is over either.
      const lands = (y) => (v[1] + Math.sqrt(v[1] ** 2 + 2 * GRAVITY * (y0 - y))) / GRAVITY;
      let end = lands(AMP.size[1] + 0.01);
      const on = (t) => [v[0] * t, v[2] * t];
      const [ax, az] = on(end);
      if (!(ax < -1.25 && ax > -5.5 && az < 0.3 && az > -2.7)) {
        end = lands(0.01);
        const [x, z] = on(end);
        if (x > TABLE.x[1] || z > TABLE.z[1] || z < TABLE.z[0]) end = 9;
      }
      throwns.set([...v, late], i * 4);
      sizes.set([0.013 + 0.065 * random() ** 4, end, random(), y0], i * 4);
    }
    const a = instancedBufferAttribute(new InstancedBufferAttribute(throwns, 4));
    const b = instancedBufferAttribute(new InstancedBufferAttribute(sizes, 4));
    const material = new MeshBasicNodeMaterial();
    const place = Fn(() => {
      const t = since.sub(a.w).toVar();
      const flown = clamp(t, 0, b.y).toVar();
      const v = vec3(a.x, a.y.sub(flown.mul(GRAVITY)), a.z).toVar();
      const at = vec3(0, b.w, 0).add(vec3(a.x, a.y.sub(flown.mul(GRAVITY / 2)), a.z).mul(flown)).toVar();
      const lying = t.greaterThan(b.y);
      const fast = length(v).toVar();
      const long = clamp(fast.mul(0.09), 0, 1.1).toVar();
      const dir = v.div(max(fast, 1e-3));
      const q = positionLocal.toVar();
      // Drawn out as it flies, flat where it has landed, then drying away.
      const flying = q.add(dir.mul(dot(q, dir)).mul(long));
      const flat = q.mul(vec3(1.5, 0.35, 1.5));
      const size = b.x.mul(smoothstep(0, 0.05, t)).mul(smoothstep(DRIES[0], DRIES[1], t.sub(b.y)).oneMinus()).mul(smoothstep(DROP.clear - THINS, DROP.clear, since).oneMinus());
      return at.add(select(lying, flat, flying).mul(size));
    });
    material.positionNode = place();
    material.colorNode = Fn(() => {
      const n = normalize(varying(normalLocal)).toVar();
      const p = positionWorld.toVar();
      const look = normalize(p.sub(cameraPosition)).toVar();
      return lit(p, n, look, float(0.75), float(1), varying(b.z).mul(0.8));
    })();
    const mesh = new InstancedMesh(new IcosahedronGeometry(1, 2), material, DROPS);
    const still = new Object3D();
    for (let i = 0; i < DROPS; i++) mesh.setMatrixAt(i, still.matrix);
    mesh.frustumCulled = false;
    return mesh;
  }

  // `t` is the seconds since the last drop, `camera` what it is seen by and `music` what its horns
  // follow (see lavalamp-horns.js).
  function frame({ dt, t, camera, music }) {
    // It is drawn once before it is needed, with nothing of it to see, though its shaders may have
    // been compiled ahead: a look that is the first on the page is not compiled so, and WebGL
    // holds back the last of the work until a thing is first drawn, which would be on the drop.
    const bursting = t < DROP.clear;
    group.visible = bursting || !drawn;
    if (!group.visible) return;
    lumps.count = lumps.lumps = 0;
    if (bursting) {
      lumps.at(t);
      lumps.horns(dt, music, t);
    }
    shade.lay(lumps);
    since.value = t;
    flash.value = Math.exp(-t / 0.28);
    pixel.value = (2 * Math.tan((camera.fov * Math.PI) / 360)) / c.resolution.value.y;
    surface.visible = lumps.count > 0 || !drawn;
  }
  return { group, frame };
}
