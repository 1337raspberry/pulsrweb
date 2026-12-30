import { Euler, PerspectiveCamera, Vector3 } from 'three/webgpu';
import { describe, expect, test } from 'vitest';
import { stray } from '../src/looks/lib/duke-arcs.js';
import { FURTHEST, LOOSE, MOST, TUNE, createBlob } from '../src/looks/lib/duke-blob.js';
import { FLOOD, LONG_AGO, createBands, createClock, floodAt, knockedAt } from '../src/looks/lib/duke-clock.js';
import { squareOver } from '../src/looks/lib/duke-march.js';
import { ARMS, CAGES, DOMES, MOUTH, armWay, cageAt, domeAt } from '../src/looks/lib/duke-sizes.js';
import { NEAR_HOSES, alongHose, followed, passing } from '../src/looks/lib/duke-near.js';
import { gatherWorks } from '../src/looks/lib/duke-works.js';
import { randomFrom } from '../src/looks/lib/random.js';

const FRAME = 1 / 60;
const QUIET = { drop: 0, nearing: 0, level: 0, bass: 0, treble: 0, beat: 0, hit: 0 };
const EYE = new Vector3(0, 0, 10);
// A live row of 256 points at `level`, or by a function of how far along the point is, 0 to 1.
const rowOf = (level) => {
  const axis = Float32Array.from({ length: 256 }, (_, i) => i / 255);
  return { axis, fine: axis.map((a) => (typeof level === 'function' ? level(a) : level)) };
};
const heard = (ridge, more = {}) => ({ ridge, signals: QUIET, strength: 1, tight: 0, since: LONG_AGO, ...more });
// How far anything of the blob stands from its middle.
const reachOf = (blob) => Math.max(...blob.heads.slice(0, blob.count).map((h, i) => {
  const s = blob.spans[i];
  return Math.hypot(h.x + s.x - blob.middle.x, h.y + s.y - blob.middle.y, h.z + s.z - blob.middle.z) + h.w * (s.x || s.y || s.z ? s.w % 1 : 1);
}));

describe('the clock', () => {
  const run = (clock, from, seconds, more = {}) => {
    let t = from;
    for (; t < from + seconds; t += FRAME) clock.step(t, { ...QUIET, ...more });
    return t;
  };

  test('there has been no drop until one lands, and then the flood is whole on that very frame', () => {
    const clock = createClock();
    const t = run(clock, 10, 1);
    expect([clock.since, clock.flood, clock.knocked]).toEqual([LONG_AGO, 0, 0]);
    clock.step(t, { ...QUIET, drop: 1 });
    expect([clock.since, clock.flood]).toEqual([0, 1]);
    run(clock, t + FRAME, 5);
    expect(clock.flood).toBeLessThan(0.02);
    expect(clock.knocked).toBe(0);
  });

  test('the flood only ever eases off, and is still felt after a second', () => {
    let was = 1;
    for (let t = 0; t < 6; t += FRAME) {
      expect(floodAt(t)).toBeLessThanOrEqual(was);
      was = floodAt(t);
    }
    expect(floodAt(FLOOD.stands / 2)).toBe(1);
    expect(floodAt(1)).toBeGreaterThan(0.25);
  });

  test('a second drop does not make the camera jump', () => {
    for (const already of [0, 0.4, 1]) expect(knockedAt(0, already)).toBeCloseTo(already);
  });

  test('the blob draws in while a drop seems near, lets go when none comes, and is let go of at once by one', () => {
    const clock = createClock();
    let t = run(clock, 0, 2, { nearing: 1 });
    expect(clock.tight).toBeGreaterThan(0.95);
    t = run(clock, t, 1);
    expect(clock.tight).toBeLessThan(0.01);
    t = run(clock, t, 2, { nearing: 1 });
    clock.step(t, { ...QUIET, nearing: 1, drop: 1 });
    expect(clock.tight).toBe(0);
    // Nothing draws in again straight after.
    run(clock, t + FRAME, 1, { nearing: 1 });
    expect(clock.tight).toBe(0);
  });

  test('the light rises on the frame of a beat and falls away after it, at any frame rate', () => {
    for (const fps of [30, 60, 144]) {
      const clock = createClock();
      clock.step(0, QUIET);
      const rest = clock.glow;
      clock.step(1 / fps, { ...QUIET, beat: 1 });
      const lit = clock.glow;
      expect(lit, `${fps}`).toBeGreaterThan(rest + 0.5);
      for (let i = 2; i <= 1 + fps / 10; i++) clock.step(i / fps, QUIET);
      expect((clock.glow - rest) / (lit - rest), `${fps}`).toBeCloseTo(Math.exp(-0.1 / 0.11), 1);
    }
  });

  test('a stretch is heard on its own frame, against its own loudest', () => {
    const bands = createBands(4);
    bands.listen(rowOf(0), FRAME);
    expect(Math.max(...bands.at)).toBe(0);
    bands.listen(rowOf((a) => (a < 0.24 ? 0.8 : 0)), FRAME);
    expect(bands.at[0]).toBeCloseTo(1);
    expect(bands.at[3]).toBe(0);
  });
});

describe('the blob', () => {
  const settled = () => {
    const blob = createBlob(randomFrom(3));
    for (let i = 0; i < 90; i++) blob.update(FRAME, heard(rowOf(0.02)), EYE);
    return blob;
  };

  test('a horn is out at full length on the frame its stretch is heard, and is back within a third of a second', () => {
    const blob = settled();
    const before = reachOf(blob);
    blob.update(FRAME, heard(rowOf(0.9)), EYE);
    const out = reachOf(blob);
    expect(out).toBeGreaterThan(before + 0.4);
    // Nothing of it was still on its way.
    blob.update(FRAME, heard(rowOf(0.9)), EYE);
    expect(reachOf(blob)).toBeLessThan(out + 0.02);
    for (let i = 0; i < 20; i++) blob.update(FRAME, heard(rowOf(0.02)), EYE);
    expect(reachOf(blob)).toBeLessThan(before + 0.2);
  });

  test('a stretch throws its next horn out another way', () => {
    const blob = settled();
    const ways = [];
    for (let k = 0; k < 6; k++) {
      // The one that has come furthest since the frame before is the one thrown: the others are low lobes.
      const was = new Map(blob.tips.map(({ n, far }) => [n, far]));
      blob.update(FRAME, heard(rowOf((a) => (a < 0.08 ? 0.9 : 0.02)), { strength: 3 }), EYE);
      const came = ({ n, far }) => far - (was.get(n) ?? 0.6);
      const thrown = blob.tips.toSorted((a, b) => came(b) - came(a))[0];
      ways.push(thrown.n.clone());
      for (let i = 0; i < 40; i++) blob.update(FRAME, heard(rowOf(0.02)), EYE);
    }
    ways.slice(1).forEach((n, i) => expect(n.dot(ways[i])).toBeLessThan(0.9));
  });

  test('whatever is played, it stays clear of the machines and within what the shader has room for', () => {
    const random = randomFrom(9);
    const blob = createBlob(randomFrom(5));
    for (let i = 0; i < 3000; i++) {
      const loud = random();
      const signals = { ...QUIET, level: random(), beat: i % 25 ? 0.2 : 1, hit: i % 11 ? 0.1 : 1 };
      blob.update(FRAME, heard(rowOf(() => loud * random()), { signals, strength: 1.6, since: i % 700 ? (i % 700) * FRAME : 0 }), EYE, 2);
      expect(blob.count).toBeLessThanOrEqual(MOST);
      expect(reachOf(blob)).toBeLessThan(FURTHEST + 0.05);
      for (let k = 0; k < blob.count; k++) {
        expect(blob.heads[k].w).toBeGreaterThan(0);
        expect(Number.isFinite(blob.spans[k].x + blob.spans[k].y + blob.spans[k].z)).toBe(true);
      }
    }
    expect(FURTHEST).toBeLessThan(MOUTH - CAGES.pin);
  });

  test('the square it is drawn in holds all of it, from wherever it is seen, and two globules in one place', () => {
    const camera = new PerspectiveCamera(42, 1.6, 0.5, 100);
    const blob = settled();
    blob.update(FRAME, heard(rowOf(0.9), { since: 0 }), EYE);
    // Two parts run together stand further out than either.
    const twin = blob.heads[blob.count - 1];
    blob.heads[blob.count - 2].copy(twin);
    const seen = new Vector3();
    const middle = new Vector3();
    for (const from of [[0, 0, 10], [3, 4, 8], [-9, -4, 1], [0, 1, 5]]) {
      camera.position.set(...from);
      camera.lookAt(0, 0, 0);
      camera.updateMatrixWorld();
      const { x, y, wide, tall } = squareOver(blob, camera);
      middle.copy(blob.middle).applyMatrix4(camera.matrixWorldInverse);
      const swollen = 0.105 * Math.log(2);
      for (let i = 0; i < 300; i++) {
        const k = i % blob.count;
        const r = blob.heads[k].w + (k >= blob.count - 2 ? swollen : 0);
        seen.randomDirection().multiplyScalar(r).add(blob.heads[k]).applyMatrix4(camera.matrixWorldInverse);
        const share = middle.z / seen.z;
        expect(Math.abs(seen.x * share - middle.x - x)).toBeLessThanOrEqual(wide);
        expect(Math.abs(seen.y * share - middle.y - y)).toBeLessThanOrEqual(tall);
      }
    }
  });

  test('in silence it is never a plain ball: low lobes stand out of it, and slowly come and go', () => {
    const blob = createBlob(randomFrom(3));
    const out = [];
    for (let i = 0; i < 1800; i++) {
      blob.update(FRAME, heard(rowOf(0)), EYE);
      if (i > 60) out.push(reachOf(blob) - blob.radius);
    }
    expect(Math.min(...out)).toBeGreaterThan(0.15);
    expect(Math.max(...out)).toBeLessThan(0.7);
    expect(Math.max(...out) - Math.min(...out)).toBeGreaterThan(0.05);
  });

  test('a globule is drawn out along the way it goes', () => {
    const blob = settled();
    blob.update(FRAME, heard(rowOf(0.9), { since: 0 }), EYE);
    const first = [...Array(blob.count).keys()].filter((i) => blob.spans[i].w >= LOOSE);
    expect(first.length).toBeGreaterThan(3);
    for (let i = 0; i < 3; i++) blob.update(FRAME, heard(rowOf(0.02)), EYE);
    for (let i = 0; i < blob.count; i++) {
      const [h, s] = [blob.heads[i], blob.spans[i]];
      if (s.w < LOOSE) continue;
      const away = new Vector3(h.x, h.y, h.z).sub(blob.middle).normalize();
      expect(new Vector3(-s.x, -s.y, -s.z).normalize().dot(away)).toBeGreaterThan(0.7);
      expect(Math.hypot(s.x, s.y, s.z)).toBeGreaterThan(h.w);
    }
  });

  test('it draws in for a drop and bursts on one', () => {
    const blob = settled();
    const rest = blob.radius;
    blob.update(FRAME, heard(rowOf(0.02), { tight: 1 }), EYE);
    expect(blob.radius).toBeCloseTo(rest * TUNE.tight);
    blob.update(FRAME, heard(rowOf(0.02), { since: 0 }), EYE);
    expect(blob.radius).toBeGreaterThan(rest * 1.4);
  });
});

describe('the machines', () => {
  test('every caged pin points at the blob, and both machines are the same', () => {
    for (let i = 0; i < CAGES.count * 2; i++) {
      const { middle, tip } = cageAt(i);
      expect(Math.hypot(...middle) - Math.hypot(...tip)).toBeCloseTo(CAGES.pin);
      expect(Math.sign(middle[1])).toBe(i < CAGES.count ? -1 : 1);
    }
    for (let i = 0; i <= DOMES.round; i++) expect(domeAt(i)[1]).toBeCloseTo(-domeAt(i + DOMES.round + 1)[1]);
  });

  test('the arm left out is the one towards the eye', () => {
    const [x, z] = armWay(ARMS.open);
    expect(x).toBeCloseTo(0);
    expect(z).toBeCloseTo(1);
  });

  test('the mesh has a sound normal at every point and its near sides face outwards', () => {
    const g = gatherWorks();
    const [at, n] = [g.getAttribute('position'), g.getAttribute('normal')];
    const [a, b, c, out] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
    for (let i = 0; i < n.count; i++) expect(Math.abs(out.fromBufferAttribute(n, i).length() - 1)).toBeLessThan(1e-3);
    let wrong = 0;
    for (let i = 0; i < g.index.count; i += 3) {
      const [i0, i1, i2] = [0, 1, 2].map((k) => g.index.getX(i + k));
      a.fromBufferAttribute(at, i0);
      const face = b.fromBufferAttribute(at, i1).sub(a).cross(c.fromBufferAttribute(at, i2).sub(a));
      if (face.length() > 1e-7 && face.dot(out.fromBufferAttribute(n, i0)) < 0) wrong++;
    }
    expect(wrong).toBe(0);
  });
});

test('the near hoses keep clear of the blob in the look\'s own view, and come before it from one side', () => {
  const eyeAt = (round, up, far) => new Vector3(Math.sin(round) * Math.cos(up), Math.sin(up), Math.cos(round) * Math.cos(up)).multiplyScalar(far);
  const besides = (eye) => NEAR_HOSES.map((hose) => {
    const { round, up, out } = followed(eye);
    return passing(alongHose(hose, new Euler(-up, round, 0, 'YXZ'), out, Array.from({ length: 48 }, () => new Vector3())), hose.fat, eye).beside;
  });
  expect(Math.min(...besides(eyeAt(-0.157, 0.052, 10)))).toBeGreaterThan(2.85);
  expect(Math.min(...besides(eyeAt(-0.157, -0.42, 20)))).toBeLessThan(2.6);
  // Turned right round, they are behind the blob and cannot cover it.
  expect(Math.min(...besides(eyeAt(Math.PI - 0.157, 0, 10)))).toBe(99);
});

test('an arc runs from end to end and strays between', () => {
  const path = Array.from({ length: 17 }, () => new Vector3());
  const [from, to] = [new Vector3(0, -3, 0), new Vector3(0, -1, 0)];
  stray(from, to, path, 0.15, randomFrom(4));
  expect(path[0].equals(from)).toBe(true);
  expect(path.at(-1).equals(to)).toBe(true);
  const off = path.map((p) => Math.hypot(p.x, p.z));
  expect(Math.max(...off)).toBeGreaterThan(0.05);
  expect(Math.max(...off)).toBeLessThan(1);
});
