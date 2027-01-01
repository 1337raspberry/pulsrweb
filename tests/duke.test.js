import { PerspectiveCamera, Vector3 } from 'three/webgpu';
import { describe, expect, test } from 'vitest';
import { stray } from '../src/looks/lib/duke-arcs.js';
import { FURTHEST, LOOSE, MOST, TUNE, createOrb } from '../src/looks/lib/duke-orb.js';
import { FLOOD, LONG_AGO, createBands, createClock, floodAt, knockedAt } from '../src/looks/lib/duke-clock.js';
import { MELD, squareOver } from '../src/looks/lib/duke-orb-drawn.js';
import { createRanks } from '../src/looks/lib/duke-ranks.js';
import { PIPES, POOL, RANKS, TUNED } from '../src/looks/lib/duke-sizes.js';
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
// How far anything of the orb stands from its middle.
const reachOf = (orb) => Math.max(...orb.heads.slice(0, orb.count).map((h, i) => {
  const s = orb.spans[i];
  return Math.hypot(h.x + s.x - orb.middle.x, h.y + s.y - orb.middle.y, h.z + s.z - orb.middle.z) + h.w * (s.x || s.y || s.z ? s.w % 1 : 1);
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

  test('the orb draws in while a drop seems near, lets go when none comes, and is let go of at once by one', () => {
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

describe('the orb', () => {
  const settled = () => {
    const orb = createOrb(randomFrom(3));
    for (let i = 0; i < 90; i++) orb.update(FRAME, heard(rowOf(0.02)), EYE);
    return orb;
  };

  test('a horn is out at full length on the frame its stretch is heard, and is back within a third of a second', () => {
    const orb = settled();
    const before = reachOf(orb);
    orb.update(FRAME, heard(rowOf(0.9)), EYE);
    const out = reachOf(orb);
    expect(out).toBeGreaterThan(before + 0.4);
    // Nothing of it was still on its way.
    orb.update(FRAME, heard(rowOf(0.9)), EYE);
    expect(reachOf(orb)).toBeLessThan(out + 0.02);
    for (let i = 0; i < 20; i++) orb.update(FRAME, heard(rowOf(0.02)), EYE);
    expect(reachOf(orb)).toBeLessThan(before + 0.2);
  });

  test('a stretch throws its next horn out another way', () => {
    const orb = settled();
    const ways = [];
    for (let k = 0; k < 6; k++) {
      // The one that has come furthest since the frame before is the one thrown: the others are low lobes.
      const was = new Map(orb.tips.map(({ n, far }) => [n, far]));
      orb.update(FRAME, heard(rowOf((a) => (a < 0.08 ? 0.9 : 0.02)), { strength: 3 }), EYE);
      const came = ({ n, far }) => far - (was.get(n) ?? 0.6);
      const thrown = orb.tips.toSorted((a, b) => came(b) - came(a))[0];
      ways.push(thrown.n.clone());
      for (let i = 0; i < 40; i++) orb.update(FRAME, heard(rowOf(0.02)), EYE);
    }
    ways.slice(1).forEach((n, i) => expect(n.dot(ways[i])).toBeLessThan(0.9));
  });

  test('whatever is played, it stays clear of the pipes and the water and within what the shader has room for', () => {
    const random = randomFrom(9);
    const orb = createOrb(randomFrom(5));
    for (let i = 0; i < 3000; i++) {
      const loud = random();
      const signals = { ...QUIET, level: random(), beat: i % 25 ? 0.2 : 1, hit: i % 11 ? 0.1 : 1 };
      orb.update(FRAME, heard(rowOf(() => loud * random()), { signals, strength: 1.6, since: i % 700 ? (i % 700) * FRAME : 0 }), EYE, 2);
      expect(orb.count).toBeLessThanOrEqual(MOST);
      expect(reachOf(orb)).toBeLessThan(FURTHEST + 0.05);
      for (let k = 0; k < orb.count; k++) {
        expect(orb.heads[k].w).toBeGreaterThan(0);
        expect(Number.isFinite(orb.spans[k].x + orb.spans[k].y + orb.spans[k].z)).toBe(true);
      }
    }
    expect(FURTHEST).toBeLessThan(RANKS[0].out - RANKS[0].fat);
    expect(-FURTHEST).toBeGreaterThan(POOL);
  });

  test('the square it is drawn in holds all of it, from wherever it is seen, and two globules in one place', () => {
    const camera = new PerspectiveCamera(42, 1.6, 0.5, 100);
    const orb = settled();
    orb.update(FRAME, heard(rowOf(0.9), { since: 0 }), EYE);
    // Two parts run together stand further out than either.
    const twin = orb.heads[orb.count - 1];
    orb.heads[orb.count - 2].copy(twin);
    const seen = new Vector3();
    const middle = new Vector3();
    for (const from of [[0, 0, 10], [3, 4, 8], [-9, -4, 1], [0, 1, 5]]) {
      camera.position.set(...from);
      camera.lookAt(0, 0, 0);
      camera.updateMatrixWorld();
      const { x, y, wide, tall } = squareOver(orb, camera);
      middle.copy(orb.middle).applyMatrix4(camera.matrixWorldInverse);
      const swollen = MELD * Math.log(2);
      for (let i = 0; i < 300; i++) {
        const k = i % orb.count;
        const r = orb.heads[k].w + (k >= orb.count - 2 ? swollen : 0);
        seen.randomDirection().multiplyScalar(r).add(orb.heads[k]).applyMatrix4(camera.matrixWorldInverse);
        const share = middle.z / seen.z;
        expect(Math.abs(seen.x * share - middle.x - x)).toBeLessThanOrEqual(wide);
        expect(Math.abs(seen.y * share - middle.y - y)).toBeLessThanOrEqual(tall);
      }
    }
  });

  test('in silence it is never a plain ball: low lobes stand out of it, and slowly come and go', () => {
    const orb = createOrb(randomFrom(3));
    const out = [];
    for (let i = 0; i < 1800; i++) {
      orb.update(FRAME, heard(rowOf(0)), EYE);
      if (i > 60) out.push(reachOf(orb) - orb.radius);
    }
    expect(Math.min(...out)).toBeGreaterThan(0.15);
    expect(Math.max(...out)).toBeLessThan(0.9);
    expect(Math.max(...out) - Math.min(...out)).toBeGreaterThan(0.05);
  });

  test('a globule is drawn out along the way it goes', () => {
    const orb = settled();
    orb.update(FRAME, heard(rowOf(0.9), { since: 0 }), EYE);
    const first = [...Array(orb.count).keys()].filter((i) => orb.spans[i].w >= LOOSE);
    expect(first.length).toBeGreaterThan(3);
    for (let i = 0; i < 3; i++) orb.update(FRAME, heard(rowOf(0.02)), EYE);
    for (let i = 0; i < orb.count; i++) {
      const [h, s] = [orb.heads[i], orb.spans[i]];
      if (s.w < LOOSE) continue;
      const away = new Vector3(h.x, h.y, h.z).sub(orb.middle).normalize();
      expect(new Vector3(-s.x, -s.y, -s.z).normalize().dot(away)).toBeGreaterThan(0.7);
      expect(Math.hypot(s.x, s.y, s.z)).toBeGreaterThan(h.w);
    }
  });

  test('it draws in for a drop and bursts on one', () => {
    const orb = settled();
    const rest = orb.radius;
    orb.update(FRAME, heard(rowOf(0.02), { tight: 1 }), EYE);
    expect(orb.radius).toBeCloseTo(rest * TUNE.tight);
    orb.update(FRAME, heard(rowOf(0.02), { since: 0 }), EYE);
    expect(orb.radius).toBeGreaterThan(rest * 1.4);
  });
});

describe('the pipes', () => {
  const HOME = new Vector3(-1.3, 1.9, 10.9);
  const still = { bands: new Float32Array(TUNED), strength: 1, tight: 0, shock: 99, shocked: 0 };
  const loud = { ...still, bands: new Float32Array(TUNED).fill(1) };
  const rankOf = (ranks, rank) => ranks.pipes.flatMap((p, i) => (p.rank === rank ? [i] : []));
  // Those behind the orb, which nothing sinks.
  const behind = (ranks, rank) => rankOf(ranks, rank).filter((i) => ranks.pipes[i].z < -1);
  const settled = (eye = HOME) => {
    const ranks = createRanks();
    for (let i = 0; i < 90; i++) ranks.frame(FRAME, still, eye);
    return ranks;
  };

  test('the innermost rank is at its full height on the frame a sound is heard, and the next ones follow in turn', () => {
    const ranks = settled();
    const before = ranks.tops.slice();
    const rose = (rank) => Math.min(...behind(ranks, rank).map((i) => ranks.tops[i] - before[i]));
    ranks.frame(FRAME, loud, HOME);
    const whole = rose(0);
    expect(whole).toBeGreaterThan(RANKS[0].rise * 0.85);
    expect(rose(1)).toBeLessThan(0.1);
    const came = [0];
    for (let i = 1; i < 60; i++) {
      ranks.frame(FRAME, loud, HOME);
      for (let rank = 1; rank < RANKS.length; rank++) if (came[rank] === undefined && rose(rank) > RANKS[rank].rise * 0.4) came[rank] = i;
    }
    expect(rose(0)).toBeCloseTo(whole, 0);
    expect(came).toHaveLength(RANKS.length);
    came.slice(1).forEach((at, i) => expect(at).toBeGreaterThan(came[i]));
  });

  test('the sound runs outwards as fast at any frame rate', () => {
    const reached = [30, 60, 144].map((fps) => {
      const ranks = createRanks();
      for (let i = 0; i < fps; i++) ranks.frame(1 / fps, still, HOME);
      const rest = ranks.tops.slice();
      for (let i = 1; i < fps; i++) {
        ranks.frame(1 / fps, loud, HOME);
        if (behind(ranks, 5).every((k) => ranks.tops[k] - rest[k] > RANKS[5].rise * 0.3)) return i / fps;
      }
      return Infinity;
    });
    for (const seconds of reached) expect(Math.abs(seconds - reached[1])).toBeLessThan(0.045);
    expect(reached[1]).toBeGreaterThan(0.35);
    expect(reached[1]).toBeLessThan(0.5);
  });

  test('a stretch lifts the pipes that are tuned to it and no others', () => {
    const ranks = settled();
    const before = ranks.tops.slice();
    const bands = new Float32Array(TUNED);
    bands[0] = 1;
    ranks.frame(FRAME, { ...still, bands }, HOME);
    for (const i of behind(ranks, 0)) {
      const rose = ranks.tops[i] - before[i];
      if (ranks.pipes[i].tuned < 0.1) expect(rose).toBeGreaterThan(1);
      if (ranks.pipes[i].tuned > 1.1) expect(rose).toBeLessThan(0.1);
    }
  });

  test('however loud it is and wherever it is seen from, none stands between the eye and the orb', () => {
    for (const [round, up] of [[0, 9], [2, 4], [3.9, 30]]) {
      const a = (up * Math.PI) / 180;
      const eye = new Vector3(Math.sin(round) * Math.cos(a), Math.sin(a), Math.cos(round) * Math.cos(a)).multiplyScalar(11.2);
      const ranks = settled(eye);
      for (let i = 0; i < 60; i++) ranks.frame(FRAME, loud, eye);
      const flat = Math.hypot(eye.x, eye.z);
      ranks.pipes.forEach(({ x, z }, i) => {
        const near = (x * eye.x + z * eye.z) / flat;
        const aside = Math.abs(x * eye.z - z * eye.x) / flat;
        // Only what lies before the foot of the orb, and no wider than it.
        if (near < 2 || aside > 1.2) return;
        expect(ranks.tops[i]).toBeLessThan(-0.9 + (eye.y + 0.9) * (near / flat));
      });
    }
  });

  test('they sink for a drop that seems near, and its shock throws them up as it passes', () => {
    const ranks = settled();
    const mean = (rank) => behind(ranks, rank).reduce((sum, i) => sum + ranks.tops[i], 0) / behind(ranks, rank).length;
    for (let i = 0; i < 60; i++) ranks.frame(FRAME, loud, HOME);
    const up = mean(0);
    ranks.frame(FRAME, { ...loud, tight: 1 }, HOME);
    expect(mean(0)).toBeLessThan(up - 0.3);
    const at = settled();
    const rest = at.tops.slice();
    at.frame(FRAME, { ...still, shock: RANKS[2].out, shocked: 1 }, HOME);
    for (const i of behind(at, 2)) expect(at.tops[i] - rest[i]).toBeGreaterThan(RANKS[2].rise);
  });

  test('every height and flame is a number, over a frame that takes no time and one that takes long', () => {
    const ranks = createRanks();
    for (const dt of [0, FRAME, 3]) ranks.frame(dt, loud, new Vector3(0, 9, 0));
    expect(ranks.tops).toHaveLength(PIPES);
    expect([...ranks.tops, ...ranks.burns].every(Number.isFinite)).toBe(true);
  });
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
