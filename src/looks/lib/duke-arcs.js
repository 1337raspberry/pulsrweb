// The lightning of the `duke` look: on a hit a thin branching arc jumps from the mouth of a pipe that
// burns high to the nearest part of the orb, and is gone within a tenth of a second or so. Never a
// steady crackle: there is a pause after each, and only the hits that stand out throw one.
import { AdditiveBlending, BufferGeometry, DoubleSide, DynamicDrawUsage, Float32BufferAttribute, Mesh, MeshBasicNodeMaterial, NormalBlending, Vector3 } from 'three/webgpu';
import { Fn, attribute, exp, mix, positionLocal, varying, vec3, vec4 } from 'three/tsl';
import { POOL, RANKS } from './duke-sizes.js';

// How many arcs there may be at once, the branches of each, and the points along an arc and a branch.
const ARCS = 7;
const BRANCHES = 3;
const POINTS = 17;
const TWIGS = 7;
// Seconds an arc lasts, from the least to the most, and how long it holds one path before it jumps to
// the next.
const LASTS = [0.07, 0.15];
const HOLDS = 0.045;
// The least time between one strike and the next, in seconds, and how strong a hit has to be.
const PAUSE = 0.3;
const STRONG = 0.72;
// How often a hit that is not a beat throws one, 0 to 1.
const OFTEN = 0.4;
// How far an arc strays from the straight, as a share of its length, and half the width it is drawn
// at, glow and all, in world units; its core is about a tenth of that.
const STRAYS = 0.15;
const HALF_WIDTH = 0.1;
// How long after a drop arcs jump from everywhere, and how far apart in time.
const STORM = { lasts: 0.55, every: 0.07 };
// How many of the pipes, counted from the innermost, they may leave.
const NEAR = RANKS[0].count + RANKS[1].count;

// A path from `from` to `to` through `out.length` points, each strayed from the one before it by
// halves: the middle first, then the middles of the two parts, and so on. `out` holds Vector3s.
export function stray(from, to, out, share, random) {
  const last = out.length - 1;
  out[0].copy(from);
  out[last].copy(to);
  const reach = from.distanceTo(to) * share;
  const part = (a, b, by) => {
    if (b - a < 2) return;
    const m = (a + b) >> 1;
    out[m].copy(out[a]).lerp(out[b], (m - a) / (b - a));
    out[m].x += (random() - 0.5) * 2 * by;
    out[m].y += (random() - 0.5) * 2 * by;
    out[m].z += (random() - 0.5) * 2 * by;
    part(a, m, by * 0.52);
    part(m, b, by * 0.52);
  };
  part(0, last, reach);
  return out;
}

export function createArcs(light, paint, ranks, random) {
  const EACH = POINTS + BRANCHES * TWIGS;
  const most = ARCS * EACH;
  const places = new Float32BufferAttribute(new Float32Array(most * 2 * 3), 3).setUsage(DynamicDrawUsage);
  // Which side of the arc a corner is on, -1 to 1, and how bright the arc is there.
  const strand = new Float32BufferAttribute(new Float32Array(most * 2 * 2), 2).setUsage(DynamicDrawUsage);
  const index = [];
  for (let k = 0; k < ARCS; k++) {
    for (const [first, long] of [[0, POINTS], ...Array.from({ length: BRANCHES }, (_, b) => [POINTS + b * TWIGS, TWIGS])]) {
      for (let i = 0; i < long - 1; i++) {
        const a = (k * EACH + first + i) * 2;
        index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', places);
  geometry.setAttribute('strand', strand);
  geometry.setIndex(index);
  const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: DoubleSide, forceSinglePass: true, blending: paint.day ? NormalBlending : AdditiveBlending });
  material.positionNode = positionLocal;
  const seen = Fn(() => {
    const on = varying(attribute('strand', 'vec2')).toVar();
    const x = on.x.mul(on.x).toVar();
    const core = exp(x.mul(-130)).toVar();
    const round = exp(x.mul(-9)).mul(x.oneMinus()).toVar();
    if (paint.day) return vec4(mix(paint.core, paint.core.mul(paint.core).mul(0.35), core), core.mul(1.6).add(round.mul(0.5)).mul(on.y).clamp(0, 1));
    return vec4(light.finish(mix(paint.core, vec3(1), 0.45).mul(core).mul(5).add(paint.glow.mul(round).mul(0.42)).mul(on.y)), 1);
  })().toVar();
  material.colorNode = seen.rgb;
  material.opacityNode = seen.a;
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;

  const arcs = Array.from({ length: ARCS }, () => ({
    age: 9, lasts: 0, held: 0, from: new Vector3(), to: new Vector3(), power: 0,
    path: Array.from({ length: POINTS }, () => new Vector3()),
    twigs: Array.from({ length: BRANCHES }, () => ({ at: 0, path: Array.from({ length: TWIGS }, () => new Vector3()) })),
  }));
  let since = 9;
  let was = 0;
  let stormed = 0;
  const to = new Vector3();
  const end = new Vector3();
  const spark = light.spark.value;

  function lay(arc, orb) {
    orb.nearest(arc.from, to);
    arc.to.copy(to);
    stray(arc.from, to, arc.path, STRAYS, random);
    for (const twig of arc.twigs) {
      twig.at = 3 + Math.floor(random() * (POINTS - 7));
      const root = arc.path[twig.at];
      end.copy(to).sub(arc.from).multiplyScalar(0.16 + 0.2 * random());
      const wide = end.length() * 0.9;
      end.x += (random() - 0.5) * 2 * wide;
      end.y += (random() - 0.5) * 1.2 * wide;
      end.z += (random() - 0.5) * 2 * wide;
      stray(root, end.add(root), twig.path, STRAYS * 1.3, random);
    }
  }
  // The pipe an arc leaves: of a few picked at random from the two innermost ranks, the one that burns highest.
  function pick() {
    let best = 0;
    let most = -1;
    for (let i = 0; i < 6; i++) {
      const k = Math.floor(random() * NEAR);
      const burns = ranks.tops[k] > POOL + 0.4 ? ranks.burns[k] + random() * 0.2 : -1;
      if (burns > most) { most = burns; best = k; }
    }
    return best;
  }
  function strike(orb, power) {
    const arc = arcs.find((a) => a.age >= a.lasts);
    if (!arc) return;
    const k = pick();
    arc.from.set(ranks.pipes[k].x, ranks.tops[k], ranks.pipes[k].z);
    arc.age = 0;
    arc.held = 0;
    arc.lasts = LASTS[0] + (LASTS[1] - LASTS[0]) * random();
    arc.power = power;
    lay(arc, orb);
    spark.set(arc.from.x, arc.from.y, arc.from.z, power);
  }

  const way = new Vector3();
  const look = new Vector3();
  const side = new Vector3();
  // Writes one line of points into the mesh from its point `first` on, as a ribbon turned to `eye`.
  function draw(path, first, eye, bright, from, upto, wide) {
    const last = path.length - 1;
    path.forEach((p, i) => {
      way.copy(path[Math.min(i + 1, last)]).sub(path[Math.max(i - 1, 0)]);
      side.crossVectors(way, look.copy(eye).sub(p)).normalize().multiplyScalar(HALF_WIDTH * wide);
      const n = (first + i) * 2;
      places.setXYZ(n, p.x + side.x, p.y + side.y, p.z + side.z);
      places.setXYZ(n + 1, p.x - side.x, p.y - side.y, p.z - side.z);
      const b = bright * (from + (upto - from) * (i / last));
      strand.setXY(n, 1, b);
      strand.setXY(n + 1, -1, b);
    });
  }

  // `hit` and `beat` are the signals of those names, `ago` the seconds since the last drop and
  // `tight` how near the next seems.
  function frame(dt, { hit, beat, ago, tight }, orb, eye) {
    since += dt;
    const jump = Math.max(hit, beat);
    // The frame a hit lands on, and not those it fades over.
    if (jump > STRONG && jump > was + 0.12 && since > PAUSE && (beat > STRONG || random() < OFTEN)) {
      since = 0;
      const many = 1 + (random() < 0.45 ? 1 : 0) + (jump > 0.92 && random() < 0.4 ? 1 : 0);
      for (let i = 0; i < many; i++) strike(orb, 0.7 + 0.5 * jump);
    }
    was = jump;
    // As a drop draws near the pipes feel for the orb, now and then.
    if (tight > 0.35 && random() < dt * 5 * tight) strike(orb, 0.55 * tight + 0.2);
    if (ago === 0) { stormed = 0; for (let i = 0; i < 4; i++) strike(orb, 1.6); }
    else if (ago < STORM.lasts && (stormed += dt) > STORM.every) { stormed = 0; strike(orb, 1.4); }
    spark.w *= Math.exp(-dt / 0.045);
    let any = false;
    arcs.forEach((arc, k) => {
      const first = k * EACH;
      if (arc.age >= arc.lasts) {
        for (let i = first * 2; i < (first + EACH) * 2; i++) { places.setXYZ(i, 0, 0, 0); strand.setXY(i, 0, 0); }
        return;
      }
      any = true;
      arc.held += dt;
      if (arc.held > HOLDS) { arc.held = 0; lay(arc, orb); }
      // Its end stays on the orb, which moves under it.
      orb.nearest(arc.from, to).sub(arc.to);
      arc.path.forEach((p, i) => p.addScaledVector(to, i / (POINTS - 1)));
      for (const twig of arc.twigs) for (const p of twig.path) p.addScaledVector(to, twig.at / (POINTS - 1));
      arc.to.add(to);
      const left = 1 - arc.age / arc.lasts;
      const bright = arc.power * (0.35 + 0.65 * left);
      draw(arc.path, first, eye, bright, 1, 1, 1);
      arc.twigs.forEach((twig, b) => draw(twig.path, first + POINTS + b * TWIGS, eye, bright, 0.7, 0, 0.7));
      arc.age += dt;
    });
    places.needsUpdate = strand.needsUpdate = true;
    // With none to draw it is still drawn, as nothing, so that its shaders are ready for the first.
    return any;
  }
  return { mesh, frame, strike };
}
