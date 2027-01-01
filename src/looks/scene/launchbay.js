// An underground dock where a giant machine stands up to its chest in coolant, held by
// clamps: the ridge is the coolant, dark and glossy, and the dock round it is an old-style
// visualiser. Down both walls every hydraulic ram is a band of the sound, punching out as
// it is heard; the lamps on the fins between them and behind the machine are bar meters
// with their peaks held, and they are what the place is lit by. A build-up arms the
// machine, its clamps letting go one after another, and a drop wakes it.
//
// The dock and the machine are modelled in ordinary code (lib/dock-site.js,
// lib/dock-giant.js); how they are lit, painted and mirrored is in lib/dock-light.js.
//
// What a scene takes is listed by slot, as in sea.js.
import { BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, Group, InstancedMesh, Matrix4, Mesh, MeshBasicNodeMaterial, PlaneGeometry, Quaternion, Vector3 } from 'three/webgpu';
import { Fn, If, abs, clamp, dot, float, fwidth, int, length, max, mix, normalWorld, normalize, positionWorld, reflect, sin, smoothstep, uniform, uv, vec2, vec3 } from 'three/tsl';
import { follow } from '../lib/backdrop-kit.js';
import { GRIPS, NECK, giantPart } from '../lib/dock-giant.js';
import { dockOf } from '../lib/dock-light.js';
import { BAYS, BRIDGE, CRANE_BAY, CREST, CRESTS, DOCK, GIANT_Z, QUAY, RAM, SMALL_RAM, WALK, WALLMETER, bayZ, crestedAt, dockPart, wallBays } from '../lib/dock-site.js';
import { createSteam } from '../lib/dock-steam.js';
import { NOWHERE, createRidgeRays } from '../lib/ridge-rays.js';
import { swellAt } from '../lib/swell.js';

// Rows in front of the live row, which its peaks round off into, and the rows at the far
// end that sink into the coolant before the machine.
const APRON = 6;
const EBB = 12;
// How far past what it looks at the camera sees, in world units.
const SEEN = 120;
// How far the coolant leans as it stands: long waves and fine ones, which are a smaller
// copy of the same, this many times over.
const SWELL = [0.012, 0.007];
const FINER = 4.7;
// How it answers light head on, as coolant and as metal.
const HEAD = { water: 0.11, metal: 0.75 };
// How far a clamp draws back once it lets go, how far it swings up, in degrees, and how
// fast, in seconds: it springs open and is a while closing.
const CLAMP = { back: 4.2, up: 9, opens: 0.16, closes: 1.6 };
// The machine's head hangs forward while it sleeps and lifts as it wakes, in degrees.
const NODS = { asleep: 7, awake: -3, lifts: 0.22, sinks: 2.6 };
// The pull on things here, in world units a second squared.
const GRAVITY = 26;

// Where the people stand, by what they are doing: x, height, z, and which way they face, in turns.
const PEOPLE = {
  waits: [[1.1, BRIDGE.y, BRIDGE.z - 0.3, 0.77], [-15.65, WALK.y, -9.3, 0.5], [15.6, WALK.y, -17.4, 0.02], [11, 9.84, -56, 0.25]],
  looks: [[2.2, BRIDGE.y, BRIDGE.z + 0.1, 0.72], [16.2, QUAY, -13.6, 0.9], [-16.2, QUAY, -28.5, 0.6]],
  walks: [[-9.4, BRIDGE.y, BRIDGE.z, 0.5], [-15.9, QUAY, -20.6, 0.25], [16, WALK.y, -31.8, 0.75]],
  points: [[-16.0, WALK.y, -8.2, 0.55], [16, QUAY, -27.2, 0.92]],
};

// How far the crests have run, in seconds, and `crestedAt` of dock-site.js for the shaders;
// the two must agree, for what floats stands on the other.
const rolled = uniform(0);
const crested = (x, z) => {
  let sum = float(0);
  for (const [across, back, fast, share] of CRESTS) sum = sum.add(sin(x.mul(across).add(z.mul(back)).add(rolled.mul(fast))).mul(share));
  return sum.div(2).add(0.5).mul(CREST).add(1);
};

const geometryOf = ({ arrays }) => {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(arrays.position, 3));
  geometry.setAttribute('normal', new BufferAttribute(arrays.normal, 3));
  geometry.setAttribute('skin', new BufferAttribute(arrays.skin, 4));
  geometry.setAttribute('make', new BufferAttribute(arrays.make, 4));
  geometry.setIndex(new BufferAttribute(arrays.index, 1));
  return geometry;
};

export default {
  name: 'launchbay',
  shapes: ['flat'],
  lines: ['poolwater'],
  objects: ['balls', 'ducks'],
  flows: ['away'],
  rules: {
    gravity: GRAVITY,
    liquid: true,
    rim: ({ width }) => ({ keep: (a, z) => crestedAt((a - 0.5) * width, z, rolled.value) }),
    ground: 0,
    bounds: ({ left, right }) => ({ minX: Math.max(left, -DOCK.basin + 0.6), maxX: Math.min(right, DOCK.basin - 0.6), minZ: BRIDGE.z, maxZ: 6 }),
  },
  // Seen from a gantry low over the coolant, looking down the dock and a little up at what
  // stands at the end of it.
  layout: { sleeve: false, azimuth: 4, tilt: 2, framing: 22, target: [-0.4, 8.2, -5], reach: SEEN, orbit: { azimuth: [-24, 24], polar: [66, 92] } },
  // It fills an upright screen as it is.
  stays: true,
  build: (s) => {
    const { ripples } = s.more;
    const { renderer } = s;
    const dock = dockOf(s);
    const rays = createRidgeRays(s.ridge);
    rays.follow({ apron: APRON });
    const eye = s.camera.position;
    const { stops, light: day, signals } = s;

    const group = new Group();
    const twins = { left: new Group(), right: new Group(), end: new Group(), giant: new Group() };
    const made = [];
    const parts = [];
    const painted = new MeshBasicNodeMaterial();
    painted.colorNode = dock.surface();
    const flat = new MeshBasicNodeMaterial();
    flat.colorNode = dock.surface({ plain: true });
    made.push(painted, flat);

    // Puts a part in the dock, `count` times over if given, and a plain twin of it in each
    // of the pictures that are mirrored named in `seen`.
    const put = (part, seen, count = 0) => {
      const geometry = geometryOf(part);
      // The people are too small for what hides what to be told on them.
      if (!Object.hasOwn(PEOPLE, part.key)) parts.push([part, geometry.getAttribute('make')]);
      made.push(geometry);
      const mesh = count ? new InstancedMesh(geometry, painted, count) : new Mesh(geometry, painted);
      mesh.frustumCulled = false;
      group.add(mesh);
      if (count) made.push(mesh);
      mesh.userData.twins = seen.map((name) => {
        const twin = count ? new InstancedMesh(geometry, flat, count) : new Mesh(geometry, flat);
        if (count) twin.instanceMatrix = mesh.instanceMatrix;
        twin.frustumCulled = false;
        twins[name].add(twin);
        return twin;
      });
      return mesh;
    };

    // ---- what stands still -------------------------------------------------------------

    const matrix = new Matrix4();
    for (const left of [false, true]) {
      for (const kind of ['a', 'b', 'c', 'plain']) {
        const where = wallBays().filter(([name]) => name === kind).map(([, n]) => bayZ(n));
        const bays = put(dockPart(kind, left), [left ? 'left' : 'right'], where.length);
        where.forEach((z, i) => bays.setMatrixAt(i, matrix.makeTranslation(0, 0, z)));
      }
    }
    put(dockPart('end'), ['end']);
    put(dockPart('bridge'), []);
    const over = wallBays().map(([, n]) => n).filter((n) => n !== CRANE_BAY);
    const roof = put(dockPart('roof'), [], over.length);
    over.forEach((n, i) => roof.setMatrixAt(i, matrix.makeTranslation(0, 0, bayZ(n))));
    put(dockPart('crane'), []).position.z = bayZ(CRANE_BAY);
    for (const [pose, where] of Object.entries(PEOPLE)) {
      const people = put(dockPart(pose), [], where.length);
      where.forEach(([x, y, z, turn], i) => people.setMatrixAt(i, matrix.makeRotationY(turn * Math.PI * 2).setPosition(x, y, z)));
    }

    // ---- what moves --------------------------------------------------------------------

    const torso = put(giantPart('torso'), ['giant']);
    torso.position.z = GIANT_Z;
    torso.userData.twins[0].position.z = GIANT_Z;
    const head = put(giantPart('head'), ['giant']);
    for (const mesh of [head, ...head.userData.twins]) mesh.matrixAutoUpdate = false;
    const clamps = put(giantPart('clamp'), ['giant'], GRIPS.length);
    clamps.instanceMatrix.setUsage(DynamicDrawUsage);
    const rams = put(dockPart('ram'), ['left', 'right'], BAYS.rams * 2 * 3);
    rams.instanceMatrix.setUsage(DynamicDrawUsage);

    const turn = new Quaternion();
    const about = new Vector3(0, 1, 0);
    const spot = new Vector3();
    const size = new Vector3();
    // The rams stand out by their bands' levels: a large one low on the wall and a pair of
    // small ones over the upper walk, which answer the same band a little less.
    function push() {
      dock.rams.forEach((level, i) => {
        const left = i < BAYS.rams;
        const z = bayZ(i % BAYS.rams);
        turn.setFromAxisAngle(about, left ? Math.PI : 0);
        const side = left ? -1 : 1;
        const set = (n, { y, out, travel, size: big = 1 }, off, by) => {
          spot.set(side * (out - by * travel), y, z + off);
          rams.setMatrixAt(i * 3 + n, matrix.compose(spot, turn, size.setScalar(big)));
        };
        set(0, RAM, 0, level);
        set(1, SMALL_RAM, -SMALL_RAM.apart, level * level);
        set(2, SMALL_RAM, SMALL_RAM.apart, level ** 3);
      });
      rams.instanceMatrix.needsUpdate = true;
    }

    // Each clamp's opening, 0 gripping to 1 let go.
    const opening = new Float32Array(GRIPS.length);
    const tip = new Quaternion();
    const forward = new Vector3(0, 0, 1);
    const pivot = new Matrix4();
    let nod = NODS.asleep;
    function hold(dt) {
      const { armed, awake } = dock.state;
      GRIPS.forEach(({ at, turn: way, size: big }, i) => {
        const wanted = armed > (i + 0.6) / GRIPS.length || awake > 0.4 ? 1 : 0;
        opening[i] = follow(opening[i], wanted, dt, wanted ? CLAMP.opens : CLAMP.closes);
        const open = opening[i];
        const side = way ? -1 : 1;
        turn.setFromAxisAngle(about, (way * Math.PI) / 180);
        turn.multiply(tip.setFromAxisAngle(forward, (open * CLAMP.up * Math.PI) / 180));
        spot.set(at[0] + side * open * CLAMP.back * big, at[1], at[2] + GIANT_Z);
        clamps.setMatrixAt(i, matrix.compose(spot, turn, size.setScalar(big)));
      });
      clamps.instanceMatrix.needsUpdate = true;
      nod = follow(nod, awake > 0.4 ? NODS.awake : NODS.asleep, dt, awake > 0.4 ? NODS.lifts : NODS.sinks);
      matrix.makeTranslation(NECK[0], NECK[1], NECK[2] + GIANT_Z);
      matrix.multiply(pivot.makeRotationX((nod * Math.PI) / 180)).multiply(pivot.makeTranslation(-NECK[0], -NECK[1], -NECK[2]));
      for (const mesh of [head, ...head.userData.twins]) {
        mesh.matrix.copy(matrix);
        mesh.matrixWorldNeedsUpdate = true;
      }
    }

    // ---- the coolant -------------------------------------------------------------------

    // Where along a row is in the world.
    const across = (along) => along.sub(0.5).mul(s.ridge.WIDTH).mul(s.ridge.wide);
    const ring = (x, z) => ripples.node(x, z);
    const ringLean = (p) => {
      const h = ring(p.x, p.z);
      return vec3(h.sub(ring(p.x.add(0.06), p.z)), 0, h.sub(ring(p.x, p.z.add(0.06)))).div(0.06);
    };
    const ramp = (level) => {
      const t = clamp(level.div(0.6), 0, 1).mul(2).toVar();
      return mix(mix(stops[0], stops[1], clamp(t, 0, 1)), stops[2], clamp(t.sub(1), 0, 1));
    };
    const fresnel = (first, facing) => first.add(float(1).sub(first).mul(float(1).sub(clamp(facing, 0, 1)).pow(5)));
    // The coolant's own colour at `p`, where the ridge's level is `level`: it is all but black
    // where it lies calm, and holds a little of the light behind it where it stands up thin.
    const own = (p, n, v, level) => {
      const tint = ramp(level);
      const column = dock.columns.element(int(clamp(p.x.div(WALLMETER.step).add(WALLMETER.count / 2), 0, WALLMETER.count - 1)));
      const thin = smoothstep(0.08, 0.75, level).toVar();
      const through = dock.meterTone(level).mul(column.x).mul(thin).mul(max(v.z, 0.2)).mul(float(1).sub(clamp(dot(n, v), 0, 1)).pow(1.6).mul(0.5).add(0.07));
      const matt = mix(stops[0].mul(mix(0.05, 0.5, day)).add(mix(vec3(0.002), vec3(0.25), day)), tint.mul(mix(0.09, 0.8, day)), thin);
      return dock.dim(p, n, matt, float(1)).add(tint.mul(through)).add(tint.mul(thin).mul(0.02));
    };
    const coolantAt = (kind, { p, normal, level = float(0) }) => {
      const v = normalize(eye.sub(p)).toVar();
      // The ripple is read by height as well as over the ground, or up a steep face it would
      // never change and what that mirrors would be drawn out in dead straight stripes.
      const lean = (at, by) => {
        const slope = swellAt(at.xz.add(vec2(at.y.mul(0.9), at.y.mul(1.35))), s.time).mul(signals.bass.mul(0.7).add(0.5)).mul(by);
        return vec3(slope.x, 0, slope.y);
      };
      // How far up a peak it is: there it is rougher, and what it mirrors softer.
      const up = smoothstep(0.12, 0.75, level).toVar();
      const leaning = normalize(normalize(normal).add(lean(p, up.mul(0.05).add(SWELL[0]))).add(lean(p.mul(FINER), up.mul(0.035).add(SWELL[1])))).toVar();
      const facing = dot(leaning, v);
      const n = normalize(leaning.add(v.mul(max(float(0.02).sub(facing), 0)))).toVar();
      const way = normalize(reflect(v.negate(), n)).toVar();
      const spread = clamp(length(fwidth(way)).mul(0.6).add(rays.bentAt(p).mul(0.03)).add(up.mul(0.085)).add(float(1).sub(clamp(normalize(normal).y, 0, 1)).mul(0.11)), 0.001, 0.4).toVar();
      const from = p.add(n.mul(0.03)).toVar();
      const head = float(HEAD[kind]);
      const answer = fresnel(head, dot(n, v)).toVar();
      const metal = kind === 'metal' ? mix(ramp(level), vec3(1), 0.35) : vec3(1);
      const seen = vec3(0).toVar();
      const met = rays.march(from, way, float(60)).toVar();
      If(met.lessThan(NOWHERE), () => {
        // Another peak, and what that shows in its turn.
        const q = from.add(way.mul(met)).toVar();
        const there = rays.surfaceAt(q).toVar();
        const m = normalize(vec3(there.y.negate(), 1, there.z.negate())).toVar();
        const again = normalize(reflect(way, m)).toVar();
        const onward = vec3(again.x, abs(again.y), again.z);
        const share = fresnel(head, dot(m, way).negate());
        seen.assign(dock.dockAlong(q.add(m.mul(0.03)), onward, spread.add(0.06)).mul(share).mul(metal));
        if (kind !== 'metal') seen.addAssign(own(q, m, way.negate(), there.w).mul(share.oneMinus()));
      }).Else(() => {
        seen.assign(dock.dockAlong(from, vec3(way.x, max(way.y, 0.003), way.z), spread));
      });
      const result = seen.mul(answer).mul(metal).toVar();
      if (kind !== 'metal') result.addAssign(own(p, n, v, level).mul(answer.oneMinus()));
      // The guide lamps, low along the quays, laid on the coolant beside them.
      const inwards = float(DOCK.basin).sub(abs(p.x)).max(0);
      result.addAssign(vec3(1, 0.95, 0.85).mul(dock.guide(p.z)).mul(day.oneMinus()).mul(float(0.05).div(inwards.mul(inwards).mul(0.4).add(0.2))));
      return dock.finished(result, p);
    };

    const calm = new MeshBasicNodeMaterial({ polygonOffset: true, polygonOffsetFactor: 4, polygonOffsetUnits: 4 });
    const liquid = {
      fill(kind) {
        calm.colorNode = Fn(() => coolantAt(kind, { p: positionWorld, normal: vec3(0, 1, 0).add(ringLean(positionWorld)) }))();
      },
      dress: (kind, { normal, world: p, height }) => Fn(() => coolantAt(kind, { p, normal, level: height }))(),
      pour() {},
    };
    const level = new PlaneGeometry(DOCK.wall * 2, DOCK.near - DOCK.far);
    level.rotateX(-Math.PI / 2);
    const pool = new Mesh(level, calm);
    pool.position.set(0, 0, (DOCK.near + DOCK.far) / 2);
    pool.frustumCulled = false;
    group.add(pool);
    made.push(level, calm);

    // The finish of a thing afloat: chrome, or something matt under a gloss.
    const coat = ({ colour, gloss = 0 }) => {
      const material = new MeshBasicNodeMaterial();
      material.colorNode = Fn(() => {
        const p = positionWorld;
        const n = normalize(normalWorld).toVar();
        const v = normalize(eye.sub(p)).toVar();
        const way = normalize(reflect(v.negate(), n)).toVar();
        const first = mix(vec3(0.045), colour, gloss);
        const answer = first.add(vec3(1).sub(first).mul(float(1).sub(clamp(dot(n, v), 0, 1)).pow(5)));
        const seen = dock.dockAlong(p.add(n.mul(0.02)), vec3(way.x, abs(way.y), way.z), length(fwidth(way)).add(0.01));
        return dock.finished(dock.lit(p, n, v, colour.mul(float(gloss).oneMinus()), vec3(0), float(0.4), float(1)).add(seen.mul(answer)), p);
      })();
      return { material, plain: material };
    };

    const steam = createSteam(s, dock);
    group.add(steam.object);
    made.push(steam);
    dock.ask(parts);
    push();
    hold(0);
    return {
      object: group,
      ridge: {
        apron: APRON,
        ebb: EBB,
        coat,
        liquid,
        keep: (along, row) => crested(across(along), row.z),
        // The rays lay the sheet out a point at a time, `along` it as their table runs.
        survey: (sheet) => rays.survey({ ...sheet, rowOf: (v) => { const row = sheet.rowOf(v); return { ...row, rise: row.rise.mul(crested(across(uv().x), row.z)) }; }, dent: (along, row) => ring(along.sub(0.5).mul(s.ridge.WIDTH).mul(s.ridge.wide), row.z) }),
        dent: (along, row) => ring(along.sub(0.5).mul(s.ridge.WIDTH).mul(s.ridge.wide), row.z),
        light: { direction: new Vector3(0, 0.6, -0.8), colour: new Color(1, 1, 1) },
      },
      frame(tick) {
        rays.follow({ apron: APRON });
        rolled.value = tick.seconds;
        dock.drive(tick);
        push();
        hold(tick.dt);
        dock.picture(renderer, twins);
      },
      dispose() {
        rays.dispose();
        for (const thing of made) thing.dispose();
      },
    };
  },
};
