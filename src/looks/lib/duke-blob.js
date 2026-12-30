// The blob that hangs in the reactor chamber: a ball that swells with the loudness and the beat,
// a horn to each stretch of the live spectrum, and globules thrown off it that are drawn back. A
// horn is out at full length on the very frame its stretch rises, snaps back within a few frames,
// and comes out somewhere else the next time. It hears the music as the lava lamp's wax does
// (lavalamp-heard.js), with numbers of its own. Plain arithmetic; the shader that draws it is in
// duke-march.js. Lengths are in world units unless said otherwise.
import { Vector3, Vector4 } from 'three/webgpu';
import { createHearing, createStretch } from './lavalamp-heard.js';

export const TUNE = {
  // The ball's radius at rest, and the shares of it that the loudness and a beat add.
  body: 0.54,
  level: 0.2,
  beat: 0.32,
  // How much of it is left when a drop is as near as it can seem, and what a drop adds to it.
  tight: 0.55,
  bursts: 0.55,
  // How far a whole horn stands out, and the longest one may be, whatever is asked of it.
  long: 1.06,
  longest: 1.3,
  // A horn's radius at its tip, for the lowest stretch and for the highest, and how many times
  // that it is at its foot.
  thick: [0.28, 0.145],
  foot: 1.6,
  // How much longer the lowest stretch's horns are than the highest's.
  low: [1.2, 0.78],
  // Seconds a horn takes to go back in, from any length.
  fall: 0.21,
  // How far a horn stands out with nothing to hear, on the slow swell that keeps the blob from ever
  // being a plain ball, and how much further with the loudness.
  idle: 0.13,
  stirs: 0.2,
  // With little to hear, a few of the stretches keep a low round lobe each: how far it stands out at
  // its most, and about how long it takes to swell and sink, in seconds.
  lobe: 0.5,
  breathes: 7,
  // How firmly a horn is kept from pointing at the eye or straight away from it, where it would be
  // seen only as a bump, and how far away from the eye every so many of them lean instead, to
  // stand dark behind the ball: the cosine of the angle, and one in how many.
  across: 0.55,
  behind: -0.55,
  each: 3,
  // How fast the horns' directions drift, in radians a second.
  drift: 0.5,
  // What the hearing goes by (see lavalamp-tune.js): the shares of a horn that are for a rise and
  // for the level it stands at, how long a level is a rise, in seconds, how far each rise is
  // measured against the strongest of late, how full the row is at its calmest and its wildest,
  // and what share of a horn is left to the calmest.
  rise: 0.95,
  hold: 0.42,
  forgets: 0.14,
  evens: 0.8,
  calm: 0.03,
  wild: 0.45,
  least: 0.3,
};
// The stretches of the spectrum, each with a horn, and how many horns there are in all, so that
// one still out can finish sinking while its stretch throws the next.
export const STRETCHES = 12;
export const HORNS = 17;
export const GLOBULES = 7;
// The stretches that keep a lobe out in the quiet.
const LOBES = [1, 4, 6];
// The most one may face the eye or face away from it, as the cosine of the angle.
const ASIDE = 0.5;
export const MOST = 1 + HORNS + GLOBULES;
// Added to a globule's share of narrowing, by which the shader knows it.
export const LOOSE = 1;
// A horn shorter than this lies wholly inside the ball and is left out.
const FAINT = 0.03;
// How much longer a horn has to be asked for than it stands for its stretch to throw a new one.
const ANEW = 0.2;
// A stretch reaches this share of its own width to either side.
const WIDE = 0.9;
// A cone may narrow no faster than this, in units of radius to a unit of length, or a ray cannot
// tell how near it is.
const STEEPEST = 0.55;
// Globules: how fast they leave, how soon the air stops them, how long they hang, how large they
// are, and how strongly they are drawn back, in units, seconds and units a second each second.
// `draws` is how far one is drawn out along its way, in its own radii, at rest, for each unit a
// second it goes at, and at most.
const LOOSED = { speed: [4.6, 7.8], stops: 0.17, hangs: [0.3, 1], size: [0.05, 0.155], pull: 9, draws: [0.55, 0.32, 1.9] };
// A globule's tail against its head, and the least time between one throw and the next, in seconds.
const TAIL = 0.62;
const THROWS = 0.24;
// The furthest anything of the blob's goes from its middle.
export const FURTHEST = 2.55;

const mix = (a, b, t) => a + (b - a) * t;

// `random` gives numbers from 0 to 1. update() moves the blob on, and everything else given back
// is read.
export function createBlob(random) {
  // Each part for the shader: its middle and its radius there, and where it runs to from there with
  // what share of that radius it has at that end. The ball is first, then the horns, then the
  // globules, which have LOOSE added to the share.
  const heads = Array.from({ length: MOST }, () => new Vector4(0, 0, 0, 0));
  const spans = Array.from({ length: MOST }, () => new Vector4(0, 0, 0, 0.999));
  const blob = { heads, spans, count: 1, radius: TUNE.body, middle: new Vector3(), reach: TUNE.body, tips: [], update };

  const hearing = createHearing({ ...TUNE, level: TUNE.hold });
  const horns = Array.from({ length: HORNS }, () => ({ n: new Vector3(0, 1, 0), spin: new Vector3(), long: 0, from: 0, since: 9, at: 0, gain: 1, thick: 1 }));
  const stretches = Array.from({ length: STRETCHES }, (_, i) => ({ ...createStretch((i + 0.5) / STRETCHES), horn: horns[i] }));
  const loose = Array.from({ length: GLOBULES }, () => ({ on: false, p: new Vector3(), v: new Vector3(), way: new Vector3(1, 0, 0), age: 0, r: 0, hangs: 1 }));
  let since = 0;
  let age = 0;
  let aimed = 0;

  const way = new Vector3();
  const side = new Vector3();
  for (const h of horns) aim(h, null);
  // Points a horn somewhere new: away from those that are out, from where it was and from `last`, the
  // way its stretch's last one went, and rather across the picture, or behind the ball, than at
  // the eye.
  function aim(h, eye, last = h.n) {
    let best = -9;
    const lean = aimed++ % TUNE.each === 0 ? TUNE.behind : 0;
    side.set(0, 1, 0);
    for (let i = 0; i < 10; i++) {
      const y = random() * 2 - 1;
      const a = random() * 6.283;
      const s = Math.sqrt(1 - y * y);
      way.set(Math.cos(a) * s, y, Math.sin(a) * s);
      let near = Math.max(way.dot(h.n) * 0.7, way.dot(last) * 1.1);
      for (const o of horns) if (o !== h && o.long > 0.1) near = Math.max(near, way.dot(o.n));
      const score = -near - (eye ? (lean ? 2 : 1) * TUNE.across * Math.abs(way.dot(eye) - lean) : 0) + random() * 0.3;
      if (score > best) { best = score; side.copy(way); }
    }
    h.n.copy(side);
    h.spin.set(random() - 0.5, random() - 0.5, random() - 0.5).multiplyScalar(2 * TUNE.drift);
    // A few are long and most are middling, so that they do not come out as a star.
    h.gain = 0.42 + 0.78 * random() ** 1.4;
    h.thick = 0.85 + 0.4 * random();
  }

  const between = ([a, b]) => mix(a, b, random());
  function throwOff(n, from, share = 1) {
    const d = loose.find((o) => !o.on);
    if (!d) return;
    d.on = true;
    d.age = 0;
    d.p.copy(n).multiplyScalar(from).add(blob.middle);
    d.v.copy(n).multiplyScalar(between(LOOSED.speed) * share);
    d.v.x += (random() - 0.5) * 1.5;
    d.v.y += (random() - 0.5) * 1.5;
    d.v.z += (random() - 0.5) * 1.5;
    // Most are small.
    d.r = mix(LOOSED.size[0], LOOSED.size[1], random() ** 1.5);
    d.way.copy(n);
    d.hangs = between(LOOSED.hangs);
  }

  const eye = new Vector3();
  // `music` is what it follows: the `ridge`, the `signals`, as plain numbers, the `strength` of it
  // all, how `tight` a coming drop draws it in, and how long ago the last one was (`since`). `from`
  // is where it is looked at from, and `pace` how fast it drifts, 1 as it was made to.
  function update(dt, { ridge, signals: s, strength, tight, since: ago }, from, pace = 1) {
    age += dt * pace;
    const dropped = ago === 0;
    const burst = ago < 3 ? Math.exp(-ago / 0.22) : 0;
    eye.copy(from).normalize();
    hearing.listen(ridge, strength);
    const { middle } = blob;
    middle.set(Math.sin(age * 0.71) * 0.05, Math.sin(age * 0.53 + 1) * 0.07, Math.sin(age * 0.43 + 2) * 0.05);
    const swell = Math.min(strength, 1.5);
    const radius = TUNE.body * (1 + swell * (TUNE.level * s.level + TUNE.beat * s.beat)) * mix(1, TUNE.tight, tight) * (1 + TUNE.bursts * burst);
    blob.radius = radius;
    heads[0].set(middle.x, middle.y, middle.z, radius);

    // ---- the horns --------------------------------------------------------------------------
    let shots = 0;
    for (const h of horns) h.want = 0;
    stretches.forEach((stretch, i) => {
      let want = hearing.asks(stretch, WIDE / STRETCHES, dt) * mix(1, 0.62, tight);
      const slow = 0.5 + 0.5 * Math.sin(age * (0.9 + 0.23 * ((i * 5) % 7)) + i * 2.4);
      want = Math.max(want, (TUNE.idle + TUNE.stirs * s.level) * slow * (1 - 0.6 * tight));
      const lobe = LOBES.indexOf(i);
      if (lobe >= 0) {
        // Each in its turn, so that there are always two out.
        const breath = 0.68 + 0.32 * Math.sin((age * 6.283) / (TUNE.breathes * (1 + 0.23 * lobe)) + lobe * 2.1);
        want = Math.max(want, (TUNE.lobe * breath * (1 - 0.35 * tight)) / stretch.horn.gain);
      }
      // A drop throws every one of them.
      if (dropped) want = Math.max(want, 1.15 * strength);
      const h = stretch.horn;
      if (want * h.gain > h.long + ANEW) {
        const idle = h.long > 0.1 ? horns.find((o) => o.long < 0.05 && !stretches.some((other) => other.horn === o)) : null;
        const next = idle ?? h;
        if (idle || h.long <= 0.1) aim(next, eye, h.n);
        next.at = stretch.at;
        stretch.horn = next;
      }
      stretch.horn.want = Math.min(want * stretch.horn.gain, TUNE.longest);
      if (stretch.horn.want > stretch.horn.long + 0.3 && i % 3 === 0) shots++;
    });
    // A lobe that has drifted round to point at the eye, or straight away from it, is led back to
    // where it shows against the dark.
    for (const i of LOBES) {
      const h = stretches[i].horn;
      const facing = h.n.dot(eye);
      if (Math.abs(facing) > ASIDE && h.long < 0.9) h.n.addScaledVector(eye, -facing * Math.min(dt * 1.6, 1)).normalize();
    }
    let n = 1;
    let reach = radius;
    blob.tips.length = 0;
    for (const h of horns) {
      h.since += dt;
      if (h.want >= h.long) {
        h.long = h.from = h.want;
        h.since = 0;
      } else {
        // It goes back slowly at first and then fast, as something stretched lets go.
        h.long = Math.max(h.from * (1 - (h.since / TUNE.fall) ** 2), h.want, 0);
      }
      way.copy(h.spin).cross(h.n).multiplyScalar(dt * pace);
      h.n.add(way).normalize();
      if (h.long < FAINT) continue;
      // On its way in it shrinks into the ball, so that nothing pops when it is left out.
      const out = Math.min(h.long / 0.3, 1);
      const tip = mix(TUNE.thick[0], TUNE.thick[1], h.at) * h.thick * mix(0.7, 1, out) * mix(1, 0.75, tight);
      const asked = radius * 1.02 + TUNE.long * mix(TUNE.low[0], TUNE.low[1], h.at) * h.long - tip - (1 - out) * 0.12;
      const far = Math.min(Math.max(asked, 0.01), FURTHEST - tip);
      const foot = Math.min(tip * TUNE.foot, tip + far * STEEPEST, radius * 0.92);
      heads[n].set(middle.x, middle.y, middle.z, Math.max(foot, tip));
      spans[n].set(h.n.x * far, h.n.y * far, h.n.z * far, Math.min(tip / Math.max(foot, tip), 0.999));
      reach = Math.max(reach, far + tip);
      if (h.long > 0.35) blob.tips.push({ n: h.n, far: far + tip * 0.8 });
      n++;
    }

    // ---- the globules -----------------------------------------------------------------------
    since += dt;
    const strong = s.beat > 0.78 || s.hit > 0.84;
    if (dropped) for (let i = 0; i < GLOBULES; i++) { aim(horns[HORNS - 1], null); throwOff(horns[HORNS - 1].n, radius, 1.25); }
    else if (strong && since > THROWS && tight < 0.5) {
      since = 0;
      for (let i = 0; i <= Math.min(shots, 1); i++) {
        const from_ = blob.tips[Math.floor(random() * blob.tips.length)];
        if (from_) throwOff(from_.n, from_.far * 0.9);
      }
    }
    for (const d of loose) {
      if (!d.on) continue;
      d.age += dt;
      d.v.multiplyScalar(Math.exp(-dt / LOOSED.stops));
      way.copy(d.p).sub(middle);
      const off = way.length();
      way.divideScalar(Math.max(off, 1e-3));
      const drawn = Math.max(d.age - d.hangs, 0) + tight * 2.5;
      if (drawn > 0) d.v.addScaledVector(way, -dt * LOOSED.pull * (0.6 + 4 * drawn));
      // While it hangs it goes slowly round, and a beat puts it out a little further.
      side.set(way.z, 0.25 * Math.sin(d.age * 2 + d.r * 90), -way.x);
      d.p.addScaledVector(side, dt * 0.35 * pace).addScaledVector(d.v, dt);
      // Drawn out along the way it goes, and the thinner for it.
      const long = Math.min(LOOSED.draws[0] + LOOSED.draws[1] * d.v.length(), LOOSED.draws[2]);
      side.multiplyScalar(0.35).add(d.v);
      if (side.lengthSq() > 1e-6) d.way.lerp(side.normalize(), 1 - Math.exp(-dt / 0.06)).normalize();
      const size = (d.r / (1 + long * 0.35)) * Math.min(0.4 + d.age * 9, 1);
      const half = size * long;
      const away = way.copy(d.p).sub(middle).length();
      const most = FURTHEST - size - half;
      if (away > most) d.p.sub(middle).multiplyScalar(most / away).add(middle);
      if (d.age > 0.12 && away < radius - d.r * 1.3) { d.on = false; continue; }
      // It comes out of the ball as a drop does, growing as it clears it.
      heads[n].set(d.p.x + d.way.x * half, d.p.y + d.way.y * half, d.p.z + d.way.z * half, size);
      spans[n].set(-2 * half * d.way.x, -2 * half * d.way.y, -2 * half * d.way.z, LOOSE + TAIL);
      reach = Math.max(reach, Math.min(away, most) + half + size);
      n++;
    }
    blob.count = n;
    blob.reach = Math.min(reach, FURTHEST + 0.2);
  }
  // How much of it stands clear of the machines, for whoever asks: the place on the blob nearest a
  // point `at`, written into `to`: a horn's tip that reaches that way, or the ball's own skin.
  blob.nearest = (at, to) => {
    way.copy(at).sub(blob.middle).normalize();
    let best = blob.radius * 0.95;
    to.copy(way).multiplyScalar(best);
    for (const { n, far } of blob.tips) {
      const along = n.dot(way) * far;
      if (along > best) { best = along; to.copy(n).multiplyScalar(far); }
    }
    return to.add(blob.middle);
  };
  return blob;
}
