// The lumps of goo that burst out of the lava lamp: where each is at any time after the drop, by
// its baked path (lavalamp-burst.js), the rope by which it hangs from another, and the horns the
// live sound throws out of the big ones.
import { Vector4 } from 'three/webgpu';
import { LUMPS, burst } from './lavalamp-burst.js';
import { createHearing, createStretch } from './lavalamp-heard.js';
import { bakedAt } from './lavalamp-drop.js';
import { AMP, DROP, GLASS } from './lavalamp-sizes.js';
import { TUNE } from './lavalamp-tune.js';

// The least radius that is drawn, in world units.
const LEAST = 0.02;
// The stem in the neck of the glass, which holds the goo to the lamp while it pours: its middle,
// its radius, and the seconds of the baked paths between which it thins and is gone.
const [NECK, BORE] = GLASS.at(-1);
const STEM = { y: NECK - 0.12, r: BORE - 0.02, ends: [0.9, 1.7] };
const STEM_ROPE = 0.85;
// A rope is this share of its lump's radius at first and thins as it is drawn out, by this much a
// unit; between these lengths it lets go of the lump it hangs from and draws back into its own.
const ROPE = 0.8;
const THINS = 1.05;
const PARTS = [1.05, 1.75];
// The thinnest a rope is drawn, in world units: any thinner and it breaks into dots.
const THINNEST = 0.03;
// The most a rope or a horn may narrow, in radii for each unit of its length: any steeper and a ray
// cannot tell how near it is.
const STEEPEST = 0.25;

// The horns: tuned as the wax's own are (lavalamp-tune.js, in radii of the lump that throws one), so
// that both are plainly the same stuff. How many there may be at once, the least lump that throws
// one, and how much of a horn's leaning towards the eye, or away, is taken out of it, where it would
// be only a bump.
const HORNS = 14;
const HORN_FROM = 0.17;
const TURNED = 0.75;
// A horn's number is its lump's with this added, by which the shader knows it.
export const HORNED = 100;
// How much longer and thicker they are than the wax's, which has the glass round it, and how much
// thicker again at the foot than at the tip. The drop itself throws them all, whatever the row
// does: one every so many seconds, for this long, this far out.
const FREE = { long: 1.6, thick: 1.25, foot: 1.95 };
const BURST = { every: 0.037, lasts: 0.8, long: 1.9 };
// They are thrown only this high over whatever is under the lump, between none and all of them.
const HORN_AIR = [0.2, 0.7];
export const MOST = LUMPS + 1 + HORNS;
// What lies about sinks away from this many seconds after the drop until DROP.clear. A lump no
// higher than this over what is under it, in world units, goes down as it shrinks.
const SINKS = 1.4;
const LIES = 0.8;

const narrowed = (thick, long, r) => Math.min(Math.max(thick, 1 - (STEEPEST * long) / r), 0.999);
const smooth = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };

// The height of what is under a place: the amplifier's top, or the table.
export function under(x, z) {
  const [ax, , az] = AMP.at;
  const [dx, dz, c, s] = [x - ax, z - az, Math.cos(AMP.turn), Math.sin(AMP.turn)];
  return Math.abs(dx * c - dz * s) < AMP.size[0] / 2 && Math.abs(dx * s + dz * c) < AMP.size[2] / 2 ? AMP.size[1] : 0;
}

export function createLumps() {
  // Each lump: its middle and radius, and its rope: which way and how far it goes, with the
  // lump's own number and, after the point, how thick the rope is as a share of the lump.
  // A horn is told the same way: its root in the lump, and its reach outwards.
  const heads = Array.from({ length: MOST }, () => new Vector4(0, -99, 0, 0));
  const spans = Array.from({ length: MOST }, () => new Vector4());
  const places = Array.from({ length: LUMPS }, () => new Vector4());
  // `lumps` of the `count` are the goo itself; the horns come after them.
  const lumps = { heads, spans, count: 0, lumps: 0, at, horns };

  // Lays the lumps out `t` seconds after the drop, those that are there first. Between frames a
  // lump goes by a smooth curve through four of them. There are none until the paths have come.
  function at(t) {
    lumps.count = lumps.lumps = 0;
    if (!burst.paths) return;
    const { frames, fps, reach, fat, hangs, middles, radii } = burst.paths;
    const baked = bakedAt(t);
    const f = Math.min(Math.max(baked * fps, 0), frames - 1.001);
    const i = Math.floor(f);
    const s = f - i;
    const [a, b, c, d] = [Math.max(i - 1, 0), i, i + 1, Math.min(i + 2, frames - 1)].map((k) => k * LUMPS);
    const curve = (k, q) => {
      const [p0, p1, p2, p3] = [middles[(a + k) * 3 + q], middles[(b + k) * 3 + q], middles[(c + k) * 3 + q], middles[(d + k) * 3 + q]];
      return ((p1 * 2 + (p2 - p0) * s + (2 * p0 - 5 * p1 + 4 * p2 - p3) * s * s + (3 * p1 - p0 - 3 * p2 + p3) * s * s * s) / 2) * (reach / 32767);
    };
    for (let k = 0; k < LUMPS; k++) places[k].set(curve(k, 0), curve(k, 1), curve(k, 2), (radii[b + k] + (radii[c + k] - radii[b + k]) * s) * (fat / 255));
    // What is still in the neck is the stem's to show: many lumps in one place would swell it far
    // beyond the glass.
    for (const p of places) if (Math.hypot(p.x, p.z) < BORE) p.w *= smooth(NECK - 0.15, NECK + 0.12, p.y);
    const left = 1 - smooth(SINKS, DROP.clear, t);
    if (left < 1) for (const p of places) {
      p.w *= left;
      const floor = under(p.x, p.z);
      if (p.y > floor && p.y < floor + LIES) p.y = floor + (p.y - floor) * left;
    }
    let n = 0;
    for (let k = 0; k < LUMPS; k++) {
      const p = places[k];
      if (p.w < LEAST || p.y < -3.5) continue;
      heads[n].copy(p);
      const on = places[hangs[k]];
      const [x, y, z] = [on.x - p.x, on.y - p.y, on.z - p.z];
      const far = Math.hypot(x, y, z);
      const holds = on.w < LEAST ? 0 : 1 - smooth(PARTS[0], PARTS[1], far);
      const thick = ROPE * Math.exp(-far * THINS) * (0.35 + 0.65 * holds);
      spans[n].set(x * holds, y * holds, z * holds, k + narrowed(Math.max(thick, THINNEST / p.w), far * holds, p.w));
      n++;
    }
    // The stem reaches for whatever is just over it.
    const stem = STEM.r * (1 - smooth(STEM.ends[0], STEM.ends[1], baked));
    if (stem > LEAST) {
      let best = null;
      let least = 1.6;
      for (let k = 0; k < n; k++) {
        const far = Math.hypot(heads[k].x, (heads[k].y - STEM.y - 0.3) * 0.8, heads[k].z);
        if (heads[k].y > STEM.y && far < least) { least = far; best = heads[k]; }
      }
      heads[n].set(0, STEM.y, 0, stem);
      spans[n].set((best?.x ?? 0) * 0.8, best ? (best.y - STEM.y) * 0.8 : 0.05, (best?.z ?? 0) * 0.8, LUMPS + STEM_ROPE);
      n++;
    }
    lumps.count = lumps.lumps = n;
  }

  // ---- the horns --------------------------------------------------------------------------
  let seed = 23;
  const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  // Each hears a stretch of the row of its own, gone round the lumps from the same start each time.
  const thrown = Array.from({ length: HORNS }, (_, i) => ({ ...createStretch(0.03 + (0.97 * (i + 0.5)) / HORNS), long: 0, from: 0, since: 9, on: -1, way: [0, 1, 0], gain: 1, thick: 1 }));
  const PASSED = ['long', 'from', 'since', 'on', 'way', 'gain', 'thick'];
  const hearing = createHearing();
  const airOf = (p) => smooth(HORN_AIR[0], HORN_AIR[1], p.y - p.w - under(p.x, p.z));
  // Moves the horns on by `dt` seconds, `t` seconds into the burst, and adds them to the lumps. They
  // follow `music` as the wax's do (see lavalamp-horns.js). A horn is out at full length on the
  // very frame its stretch jumps, and lets go slowly and then fast.
  function horns(dt, music, t) {
    if (!lumps.count) return;
    hearing.listen(music.ridge, music.strength);
    for (const [i, h] of thrown.entries()) {
      let asked = FREE.long * TUNE.length * hearing.asks(h, 0.9 / HORNS, dt) * (1.12 - 0.38 * h.at);
      // Its turn in the burst: a horn's number says when it comes round, not side by side.
      const turn = ((i * 5) % HORNS) * BURST.every;
      const round = HORNS * BURST.every;
      if (t < BURST.lasts && t > 0 && (t - turn + round * 9) % round < dt) asked = Math.max(asked, BURST.long * (1 - (0.5 * t) / BURST.lasts) * music.strength);
      // One still out when its stretch jumps again is handed to an idle one to finish sinking, and
      // the new one comes out somewhere else.
      if (asked * h.gain > h.long + 0.2) {
        const idle = h.long > 0.1 && thrown.find((o) => o !== h && o.long < 0.06);
        if (idle) for (const key of PASSED) [h[key], idle[key]] = [idle[key], h[key]];
        if (idle || h.long <= 0.1) aim(h, music.eye);
      }
      const want = Math.min(asked * h.gain, TUNE.longest);
      h.since += dt;
      if (want >= h.long) { h.long = h.from = want; h.since = 0; } else h.long = Math.max(h.from * (1 - (h.since / TUNE.fall) ** 2), want, 0);
      if (h.on < 0) continue;
      const p = places[h.on];
      const long = h.long * airOf(p) * smooth(HORN_FROM * 0.8, HORN_FROM * 1.2, p.w);
      if (long < 0.04) continue;
      const n = lumps.count++;
      // On its way in it shrinks into the lump, so that nothing pops when it is left out.
      const out = smooth(0, 0.3, long);
      const tip = p.w * TUNE.width * FREE.thick * h.thick * (0.7 + 0.3 * out);
      const reach = Math.max(p.w * (1 + long) - tip - (1 - out) * 0.08, 0.01);
      heads[n].set(p.x, p.y, p.z, tip * FREE.foot);
      spans[n].set(h.way[0] * reach, h.way[1] * reach, h.way[2] * reach, HORNED + h.on + narrowed(1 / FREE.foot, reach, tip * FREE.foot));
    }
  }
  // Finds a horn a lump to come out of, one that stands on the outside of the goo, and a way out.
  function aim(h, eye) {
    let most = -1;
    h.on = -1;
    for (let tries = 0; tries < 30; tries++) {
      const k = Math.floor(random() * LUMPS);
      const p = places[k];
      if (p.w < HORN_FROM || airOf(p) < 0.3 || thrown.some((o) => o !== h && o.on === k && o.long > 0.1)) continue;
      // Away from what is near it.
      let [x, y, z] = [0, 0, 0];
      for (const q of places) {
        if (q === p || q.w < LEAST) continue;
        const [dx, dy, dz] = [p.x - q.x, p.y - q.y, p.z - q.z];
        const near = q.w * Math.exp(-(dx * dx + dy * dy + dz * dz) / 0.5);
        x += dx * near; y += dy * near; z += dz * near;
      }
      const clear = Math.hypot(x, y, z);
      const score = p.w * (0.5 + Math.min(clear * 2, 1)) * (0.6 + 0.4 * random());
      if (score <= most) continue;
      const [i, j, l] = [random() - 0.5, random() - 0.4, random() - 0.5];
      const way = [x / (clear + 0.05) + i * 0.9, y / (clear + 0.05) + j * 0.9, z / (clear + 0.05) + l * 0.9];
      // One that points at the eye is seen only as a bump, so they are turned to the side.
      const to = [eye.x - p.x, eye.y - p.y, eye.z - p.z];
      const off = Math.hypot(...to);
      const at = (way[0] * to[0] + way[1] * to[1] + way[2] * to[2]) / off;
      for (let q = 0; q < 3; q++) way[q] -= (TURNED * at * to[q]) / off;
      const size = Math.hypot(...way) || 1;
      // Two side by side the same way would look like fingers.
      const beside = thrown.some((o) => o !== h && o.on >= 0 && o.long > 0.1 && Math.hypot(places[o.on].x - p.x, places[o.on].y - p.y, places[o.on].z - p.z) < 0.9 && (o.way[0] * way[0] + o.way[1] * way[1] + o.way[2] * way[2]) / size > 0.55);
      if (beside) continue;
      most = score;
      h.on = k;
      h.way = way.map((v) => v / size);
      h.gain = 0.6 + 0.62 * random();
      h.thick = 0.9 + 0.35 * random();
    }
  }
  return lumps;
}
