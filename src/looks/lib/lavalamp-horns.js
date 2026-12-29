// The horns the music throws out of the wax. Each blob has a handful, spread over its ball in
// quite different directions, and each listens to its own stretch of the live spectrum: it is
// out at full length on the frame its stretch rises, snaps back within a few frames, and comes
// out somewhere else the next time. The pools at the two ends throw up horns of their own.
// Lengths are in radii of the blob that wears them unless said otherwise. The numbers to tune
// all of it by are in lavalamp-tune.js.
import { Vector3, Vector4 } from 'three/webgpu';
import { createHearing, createStretch } from './lavalamp-heard.js';
import { GLASS, glassAt } from './lavalamp-sizes.js';
import { TUNE } from './lavalamp-tune.js';

export const HORNS = 8;
export const POOL_HORNS = 5;
export const DROPLETS = 7;
// The stretches begin this far along the spectrum, whose very edge is always still, and each
// reaches this share of its own width to either side, so that neighbours overlap a little.
const FIRST = 0.035;
const WIDE = 0.9;
// Bass horns are longer and thicker than treble ones: the first and the last stretch's share.
const LONG = [1.12, 0.74];
const THICK = [1.15, 0.82];
// A blob smaller than this wears horns as long as one of this radius does, in world units.
const SMALL = 0.16;
// A horn shorter than this lies wholly inside its body and is left out.
const FAINT = 0.04;
// What keeps a blob shut in by others a shape of its own, or every horn out at once would fill the
// glass from side to side: the share of its horns that are held to a stub, how long a stub is, how
// much thinner all of them are, and how much longer the rest, to stand clear of what is about them.
const FEWER = 0.6;
const STUB = 0.2;
const THINNER = 0.25;
const LONGER = 0.16;
// The most of a pool's own horns that are out at once: the bottom one's, and the top one's, where
// the glass is half as wide.
const POOL_OUT = [3, 1];
// How much a direction across the picture is liked over one straight at the eye.
const ACROSS = 0.5;
// How much one with room to go before the glass is liked over one straight at it.
const ROOMY = 1.1;
// Wax and horns keep this far off the glass, in world units.
const OFF_GLASS = 0.035;
const BOTTOM = GLASS[0][0];
const TOP = GLASS.at(-1)[0];

const clamp = (x, a, b) => Math.min(Math.max(x, a), b);
const ease = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

// What is handed on with a horn that has still to sink.
const PASSED = ['n', 'spin', 'long', 'from', 'since', 'was', 'gain', 'thick', 'x', 'z'];

// The horns of `count` blobs, `random` giving their numbers, 0 to 1. update() moves them on, and
// everything else given back is read: by the shader (lavalamp-march.js) and by the wax.
export function createHorns(count, random) {
  // For the shader. A blob's horn is where the middle of its tip is, from the blob's own middle,
  // and the tip's radius. A pool's has a foot as well.
  const tips = Array.from({ length: count * HORNS }, () => new Vector4(0, 0, 0, -1));
  const poolFeet = Array.from({ length: 2 * POOL_HORNS }, () => new Vector4());
  const poolTips = Array.from({ length: 2 * POOL_HORNS }, () => new Vector4(0, 0, 0, -1));
  const droplets = Array.from({ length: DROPLETS }, () => new Vector4(0, 0, 0, -1));
  // How far a blob's horns reach from its middle, past its radius, in world units.
  const reaches = new Float32Array(count);
  // The same for the pools' faces, the bottom one's first.
  const poolReach = [0, 0];
  // Those that are out are kept together at the front of each list; how many there are.
  const counts = { blobs: new Uint8Array(count), pools: [0, 0], droplets: 0 };
  let swell = 0;

  const horn = (at) => ({
    ...createStretch(at), n: new Vector3(0, 1, 0), spin: new Vector3(), long: 0, from: 0, since: 9, was: false,
    gain: 1, thick: 1, tremble: random() * 6.283, x: 0, z: 0, rest: 0,
  });
  const onBlobs = Array.from({ length: count }, (_, i) => Array.from({ length: HORNS }, (_, j) => horn(FIRST + (1 - FIRST) * (j + (i + 0.5) / count) / HORNS)));
  const onPools = [0, 1].map((side) => Array.from({ length: POOL_HORNS }, (_, j) => horn((j + (side ? 0.3 : 0.7)) / POOL_HORNS)));
  const loose = Array.from({ length: DROPLETS }, () => ({ on: false, p: new Vector3(), v: new Vector3(), age: 0, r: 0, host: 0, hangs: 1 }));

  const way = new Vector3();
  const eye = new Vector3();
  // A direction on the ball at random, away from the horns that are out and from where this one
  // was, and more across the picture than at the eye.
  function choose(h, others, b) {
    let best = -9;
    let bx = 0, by = 1, bz = 0;
    for (let i = 0; i < 9; i++) {
      const y = random() * 2 - 1;
      const a = random() * 6.283;
      const s = Math.sqrt(1 - y * y);
      way.set(Math.cos(a) * s, y, Math.sin(a) * s);
      let near = way.dot(h.n) * 0.7;
      for (const o of others) if (o !== h) near = Math.max(near, way.dot(o.n) - (o.long > 0.1 ? 0 : 0.35));
      const far = b.r * 2.4;
      const score = -near - ACROSS * Math.abs(way.dot(eye)) * 1.2 + ROOMY * room(b.x, b.y, b.z, way, far, b.r * 0.3) / far + random() * 0.25;
      if (score > best) { best = score; bx = way.x; by = way.y; bz = way.z; }
    }
    h.n.set(bx, by, bz);
    h.spin.set(random() - 0.5, random() - 0.5, random() - 0.5).multiplyScalar(2 * TUNE.drift);
    // A few are long and most are middling, so that they do not come out as a star.
    h.gain = 0.5 + 0.72 * random() ** 1.3;
    h.thick = 0.85 + 0.35 * random();
  }

  const hearing = createHearing();
  // How strong all of it is this frame.
  let strength = 1;

  // Moves one horn on. Gives true on the frame it shoots out.
  // `set` is the horns beside it, and `renew` sends one out another way: one still out when its
  // stretch rises again is handed on to an idle one to finish sinking, so that the new one can come
  // out somewhere else. Unless it `may`, it is held to a stub.
  function follow(h, dt, wide, near, set, renew, may = true) {
    let want = TUNE.length * h.gain * mix(LONG[0], LONG[1], h.at) * hearing.asks(h, wide, dt);
    // Before a drop everything bristles: each throbs in and out on its own, somewhere new each time.
    h.tremble += dt * (13 + 9 * h.gain);
    want = Math.max(want, near * near * strength * TUNE.bristle * h.gain * Math.sqrt(Math.max(Math.sin(h.tremble), 0)));
    // Past the longest it only creeps on.
    if (want > TUNE.longest * 0.7) want = TUNE.longest * (0.7 + 0.3 * (1 - Math.exp(-(want / TUNE.longest - 0.7) / 0.3)));
    if (!may) want = Math.min(want, STUB);
    h.since += dt;
    // It goes back slowly at first and then fast, as something stretched lets go.
    const back = h.from * (1 - (h.since / Math.max(TUNE.fall, 1e-3)) ** 2);
    let shot = false;
    if (h.long > 0.12 && want > h.long + 0.22) {
      const idle = set.find((o) => o !== h && o.long < 0.06);
      if (idle) {
        for (const key of PASSED) { const mine = h[key]; h[key] = idle[key]; idle[key] = mine; }
        renew(h);
      }
    }
    if (want >= h.long) {
      shot = want > h.long + 0.25;
      h.long = TUNE.attack > 0 ? h.long + (want - h.long) * (1 - Math.exp(-dt / TUNE.attack)) : want;
      h.from = h.long;
      h.since = 0;
    } else h.long = Math.max(back, want, 0);
    return shot;
  }

  // How far along `n` from a place the middle of a tip of radius `r` may be before it is
  // against the glass.
  function room(x, y, z, n, far, r) {
    const fits = (d) => {
      const h = y + n.y * d;
      return Math.hypot(x + n.x * d, z + n.z * d) < glassAt(h) - OFF_GLASS - r * 0.9 && h > BOTTOM + r * 0.6 && h < TOP - r * 0.6;
    };
    if (fits(far)) return far;
    let a = 0;
    let b = far;
    for (let i = 0; i < 7; i++) { const m = (a + b) / 2; if (fits(m)) a = m; else b = m; }
    return a;
  }

  function throwOff(x, y, z, n, i, long) {
    const d = loose.find((o) => !o.on);
    if (!d) return;
    d.on = true;
    d.age = 0;
    d.host = i;
    d.p.set(x, y, z);
    d.v.copy(n).multiplyScalar(TUNE.dropSpeed * (0.7 + 0.5 * random()) * Math.min(long, 1.3));
    d.v.y += 0.25;
    d.r = TUNE.dropSize * (0.7 + 0.6 * random());
    d.hangs = TUNE.dropHangs * (0.7 + 0.7 * random());
  }

  // `music` is what they follow: the `ridge`, the `signals`, how `near` a drop seems, the
  // `strength` of it all and the `eye`, a place in the world. `blobs` are the wax's own (see
  // lavalamp-wax.js), `size` a blob's radius now by its number, `alone` what that would be with no
  // others about it, and `crowd` how shut in by them it is, 0 to 1. `pools` are the heights of the
  // two faces, and `there` whether the bottom pool, the top one and any loose wax are there at all.
  function update(dt, music, blobs, { size, alone, crowd }, pools, there) {
    const { signals: s, near } = music;
    strength = music.strength;
    hearing.listen(music.ridge, strength);
    eye.set(music.eye.x, 0, music.eye.z).normalize();
    swell = TUNE.swell * Math.min(strength, 1.6) * s.beat.value;
    const strong = s.hit.value > 0.55 || s.beat.value > 0.55;
    blobs.forEach((b, i) => {
      const r = size(i);
      let far = 0;
      let shown = 0;
      // One that is out goes back in its own time: only those still in are held to a stub.
      let out = onBlobs[i].filter((h) => h.long > STUB).length;
      const most = Math.round(HORNS * (1 - FEWER * crowd[i]));
      onBlobs[i].forEach((h, j) => {
        const was = h.long > STUB;
        const shot = follow(h, dt, WIDE / HORNS, near, onBlobs[i], (o) => choose(o, onBlobs[i], b), was || out < most);
        if (!was && h.long > STUB) out++;
        if (h.long < 0.05 && h.was) { h.was = false; choose(h, onBlobs[i], b); }
        if (h.rest === 0) { h.rest = 1; choose(h, onBlobs[i], b); }
        if (h.long > 0.18) h.was = true;
        way.copy(h.spin).cross(h.n).multiplyScalar(dt);
        h.n.add(way).normalize();
        if (j >= TUNE.many || r <= 0.02 || h.long < FAINT) return;
        const tip = tips[i * HORNS + shown++];
        // A horn on its way in shrinks into the body before it is left out, so nothing pops.
        const grown = ease(0, 0.3, h.long);
        const full = alone(i);
        let thick = full * (1 - THINNER * crowd[i]) * TUNE.width * mix(THICK[0], THICK[1], h.at) * h.thick * mix(0.8, 1, grown);
        const whole = full + Math.max(b.r, SMALL) * b.size * h.long * (1 + LONGER * crowd[i]) - thick - (1 - grown) * (TUNE.soft * 0.6);
        const fits = room(b.x, b.y, b.z, h.n, whole, thick);
        // What the glass keeps back spreads out against it.
        thick *= 1 + 0.35 * clamp((whole - fits) / Math.max(b.r, 0.05), 0, 1);
        tip.set(h.n.x * fits, h.n.y * fits, h.n.z * fits, thick);
        far = Math.max(far, fits + thick - r);
        if (shot && strong && h.long > TUNE.dropFrom && b.r > 0.12 && whole - fits < 0.1 && random() < TUNE.dropOften) {
          throwOff(b.x + tip.x, b.y + tip.y, b.z + tip.z, h.n, i, h.long);
        }
      });
      reaches[i] = Math.max(far, 0);
      counts.blobs[i] = shown;
    });
    onPools.forEach((set, side) => {
      const up = side ? -1 : 1;
      const face = side ? pools.crown : pools.foot;
      poolReach[side] = 0;
      counts.pools[side] = 0;
      const sprout = (h) => {
        const a = random() * 6.283;
        const out = Math.sqrt(random()) * 0.62 * glassAt(face);
        h.x = Math.cos(a) * out;
        h.z = Math.sin(a) * out;
        // They lean outwards from the middle, as a crown does.
        h.n.set(h.x * 0.9 + (random() - 0.5) * 0.5, up, h.z * 0.9 + (random() - 0.5) * 0.5).normalize();
        h.gain = 0.5 + 0.7 * random();
        h.thick = 0.85 + 0.35 * random();
      };
      let out = set.filter((h) => h.long > STUB).length;
      set.forEach((h, j) => {
        const was = h.long > STUB;
        const shot = follow(h, dt, WIDE / POOL_HORNS, near * (side ? 1 : 0.3), set, sprout, was || out < POOL_OUT[side]);
        if (!was && h.long > STUB) out++;
        if ((h.long < 0.05 && h.was) || h.rest === 0) { h.was = false; h.rest = 1; sprout(h); }
        if (h.long > 0.18) h.was = true;
        if (j >= TUNE.poolMany || !there[side] || h.long < FAINT) return;
        const k = side * POOL_HORNS + counts.pools[side]++;
        // A pool's horns are as large as those of a middling blob.
        const r = 0.23;
        const grown = ease(0, 0.3, h.long);
        const thick = r * TUNE.width * 1.05 * mix(THICK[0], THICK[1], h.at) * h.thick;
        const deep = 0.06 + thick;
        const y = face - up * deep;
        const whole = deep + r * h.long * 1.25 - thick - (1 - grown) * 0.08;
        const fits = whole > 0 ? room(h.x, y, h.z, h.n, whole, thick) : whole;
        poolReach[side] = Math.max(poolReach[side], fits + thick - deep + 0.02);
        poolFeet[k].set(h.x, y, h.z, thick * 1.5);
        poolTips[k].set(h.n.x * fits, h.n.y * fits, h.n.z * fits, thick);
        if (shot && strong && h.long > TUNE.dropFrom * 1.05 && random() < TUNE.dropOften) throwOff(h.x + h.n.x * fits, y + h.n.y * fits, h.z + h.n.z * fits, h.n, -1 - side, h.long);
      });
    });
    counts.droplets = 0;
    loose.forEach((d, k) => {
      // They go with the rest of the wax on a drop.
      if (!there[2]) d.on = false;
      if (!d.on) return;
      d.age += dt;
      d.v.multiplyScalar(Math.exp(-dt / 0.09));
      // Once it has hung a while it is drawn to the nearest body and melts into it.
      let best = 9;
      let to = null;
      blobs.forEach((b, i) => { const f = Math.hypot(b.x - d.p.x, b.y - d.p.y, b.z - d.p.z) - size(i); if (size(i) > 0.05 && f < best) { best = f; to = b; } });
      if (d.age > d.hangs && to) {
        way.set(to.x - d.p.x, to.y - d.p.y, to.z - d.p.z).normalize();
        d.v.addScaledVector(way, dt * (3 + 9 * (d.age - d.hangs)));
      }
      d.p.addScaledVector(d.v, dt);
      d.p.y += Math.sin(d.age * 3 + k) * 0.02 * dt;
      const wall = glassAt(d.p.y) - OFF_GLASS - d.r - 0.06;
      const out = Math.hypot(d.p.x, d.p.z);
      if (out > wall) { d.p.x *= wall / out; d.p.z *= wall / out; }
      d.p.y = clamp(d.p.y, BOTTOM + d.r, TOP - d.r);
      const melted = best < -d.r * 1.2 || d.p.y < pools.foot - d.r || d.p.y > pools.crown + d.r;
      if ((d.age > 0.12 && melted) || d.age > 5) d.on = false;
      if (d.on) droplets[counts.droplets++].set(d.p.x, d.p.y, d.p.z, d.r);
    });
  }
  return { tips, poolFeet, poolTips, droplets, reaches, poolReach, counts, update, get swell() { return swell; } };
}
