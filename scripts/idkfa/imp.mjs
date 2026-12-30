// The thrower: a lean, stooping thing on hoofed legs that bend twice, its brown hide split by
// cracks with embers showing through, a long face of bare bone under horns that sweep back and
// up, and a tail. It gathers fire in one hand and throws it.
import { ball, box, egg, horn, joined, less, limb, melted, noise, put, tube, worn } from './kit.mjs';
import { GORE, apart, bend, bone, chance, lump, place, pool, rib, shot, spray, stained, stride, sunk, thrown } from './body.mjs';

// Lengths of its limbs from joint to joint, in units.
const THIGH = 11.5;
const SHIN = 10;
const UPPER = 12;
const FORE = 11.5;
const HIPS = 26;
// How high its heel is off the ground, and how far behind the hoof.
const HEEL = [8.5, -5];

const HIDE = { ramp: 'brown', light: 0.5, gain: 0.56, shine: 0.2, mottle: 0.2 };
const BONE = { ramp: 'skin', light: 0.66, gain: 0.8, shine: 0.2, mottle: 0.1 };
const HORN = { ramp: 'olive', light: 0.6, gain: 0.85, shine: 0.3 };
const CLAW = { ramp: 'grey', light: 0.2, gain: 0.5, shine: 0.6 };
const EMBER = { ramp: 'fire', light: 0.46, glow: 0.9 };
// Ash caked on the hide in patches.
const ASH = { ramp: 'rust', light: 0.34, gain: 0.7, shine: 0 };
const blood = { light: 0.24, gain: 0.42, shine: 0.2 };

// The cracks: thin lines where a slow noise passes through nought.
const cracked = (seed, wide = 0.045, under) => (x, y, z) => {
  const n = noise(x * 0.17 + seed, y * 0.17, z * 0.17 + seed);
  if (Math.abs(n) < wide) return EMBER;
  return under?.(x, y, z) ?? (noise(x * 0.24 + seed * 3, y * 0.24, z * 0.24) > 0.12 ? ASH : null);
};

// A ball of fire about `size` across, streaming towards `trail`.
export function flame(at, size, trail = [0, 1, 0], seed = 0) {
  const tongues = Array.from({ length: 7 }, (_, i) => {
    const a = (i / 7) * Math.PI * 2 + seed;
    const r = size * 0.55;
    const from = [Math.cos(a) * r, Math.sin(a) * r, 0];
    const reach = size * (1 + chance(i, seed + 3) * 0.9);
    return limb(from, from.map((v, k) => v * 1.25 + trail[k] * reach), size * 0.5, 0.3);
  });
  const p = place(at);
  return {
    shape: p.put(melted(size * 0.4, [ball(size), ...tongues])), ramp: 'fire', light: 1, glow: 1, weight: 1.4, local: p.local,
    paint: (x, y, z) => ({ light: 1.16 - (Math.hypot(x, y, z * 0.3) / size) * 0.52 }),
  };
}

function face(h, { dead = false, jaw = 0.1 } = {}) {
  const horns = [-1, 1].map((s) => horn([s * 3.4, 6, -1], [s * 11.5, 13.5, -13], 2.5, [s * 4.5, 2.5, 1], 6));
  return [
    // A long skull, narrow at the muzzle, with a jaw under it.
    { shape: h.put(less(melted(2, [put(egg(4.8, 4.6, 5), [0, 4, 0]), limb([0, 3, 2], [0, -3, 8.5], 3.4, 1.7), limb([-3.4, 5, 3.4], [3.4, 5, 3.4], 1.5)]), joined([-1, 1].map((s) => put(egg(1.9, 1.5, 3), [s * 2.7, 3.2, 5]))))), ...BONE, light: 0.6, paint: (x, y, z) => (z > 2 && Math.hypot(Math.abs(x) - 2.7, (y - 3.2) * 1.15) < 2.5 ? { ramp: 'brown', light: 0.02, gain: 0.2 } : Math.abs(x) > 0.5 && Math.abs(x) < 1.4 && y < -1.6 && z > 7.6 ? { light: 0.12, ramp: 'brown' } : noise(x * 0.5, y * 0.5, z * 0.5) > 0.42 ? { ramp: 'brown', light: 0.42 } : null) },
    { shape: h.put(joined([limb([0, 0, 1], [0, -5.4 - jaw * 4, 6.4 - jaw * 3], 2.2, 1.2), limb([-1.2, -4 - jaw * 3, 6.6 - jaw * 3], [-1.4, -2, 7.4 - jaw * 2], 0.6, 0.3), limb([1.2, -4 - jaw * 3, 6.6 - jaw * 3], [1.4, -2, 7.4 - jaw * 2], 0.6, 0.3)])), ...BONE, light: 0.52 },
    { shape: h.put(joined([-1, 1].map((s) => put(ball(1.3), [s * 2.7, 3.1, 4.3])))), ramp: 'fire', light: 0.68, glow: 1, weight: 3, ...(dead ? { ramp: 'brown', light: 0, glow: 0 } : {}) },
    { shape: h.put(joined(horns)), ...HORN, paint: (x, y, z) => (Math.sin((Math.abs(x) + y - z) * 1.25) > 0.45 ? { light: 0.36 } : null) },
  ];
}

const FINGERS = [-0.75, 0, 0.75];
// A hand at `at` reaching along `dir`; `open` spreads its three claws.
function hand(at, dir, side, open = 0.5) {
  const d = dir.map((v) => v / Math.hypot(...dir));
  const tips = FINGERS.map((f) => {
    const spread = f * open;
    return [d[0] + spread * 0.9, d[1] - 0.12, d[2] + 0.35 + Math.abs(spread) * 0.2];
  });
  const knuckle = (t) => at.map((v, i) => v + t[i] * 3.6);
  return [
    { shape: melted(1, [put(egg(2.9, 2.7, 2.6), at), ...tips.map((t) => limb(at, knuckle(t), 1.5, 1.2)), limb(at, [at[0] - side * 2.8, at[1] - 0.6, at[2] + 1.8], 1.3, 1)]), ...HIDE, light: 0.36 },
    { shape: joined([...tips.map((t) => limb(knuckle(t), at.map((v, i) => v + t[i] * 7 + (i === 1 ? -1 : 0)), 1.1, 0.25)), limb([at[0] - side * 2.8, at[1] - 0.6, at[2] + 1.8], [at[0] - side * 4, at[1] - 2.6, at[2] + 3.4], 1, 0.2)]), ...CLAW, light: 0.62, ramp: 'skin' },
  ];
}

// The whole figure as parts. All of `pose` is optional:
//   root    [at, turn] of the whole of it
//   hips    [at, turn] measured from standing
//   chest, head    turns
//   feet    left and right, [x, y, z, tilt]
//   hands   left and right in the chest's own measure
//   reach   the way each hand points, in the chest's own measure
//   tail    how far it swings to its left, -1 to 1
//   fire    { hand: 0 or 1, size, trail } for the fire it holds
function thrower({
  root = [[0, 0, 0], []], hips = [[0, 0, 0], []], chest = [0.55, 0, 0], head = [-0.35, 0, 0], feet = [[6, 0, 2, 0], [-6, 0, 2, 0]],
  hands = [[15, -5, 11], [-15, -5, 11]], reach = [[0.1, -0.7, 0.6], [-0.1, -0.7, 0.6]], open = [0.6, 0.6], tail = 0.4, fire = null, gore = 0.04, dead = false, jaw = 0.1,
} = {}) {
  const world = place(...root);
  const h = world.hang([hips[0][0], HIPS + hips[0][1], hips[0][2]], hips[1]);
  const c = h.hang([0, 3, 0], chest);
  const top = c.hang([0, 18.5, 4.5], head);
  const parts = [];
  const add = (part, local) => parts.push({ local, ...part });
  const bloody = (seed, under) => stained(gore, 'red', blood, under, seed);
  const wayOf = (p, v) => apart(p.to(v), p.to([0, 0, 0]));

  for (const [side, [fx, fy, fz, tilt = 0]] of [[1, feet[0]], [-1, feet[1]]]) {
    const f = world.hang([fx, fy, fz], [tilt, side * 0.2, 0]);
    const hip = h.to([side * 4, -1, 0]);
    const heel = f.to([0, HEEL[0], HEEL[1]]);
    const { joint, end } = bend(hip, heel, THIGH, SHIN, wayOf(h, [side * 0.45, 0.1, 1]));
    const low = world.to([fx, fy, fz]).map((v, i) => v + end[i] - heel[i]);
    const g = f.hang(f.local(...low));
    add({ shape: melted(2, [limb(hip, joint, 5, 3.3), limb(joint, end, 3.1, 1.9)]), ...HIDE, paint: bloody(side, cracked(side * 3)) }, world.local);
    add({ shape: joined([limb(end, g.to([0, 2.4, 0.4]), 2, 1.7), put(ball(2.2), end)]), ...HIDE, light: 0.3 }, world.local);
    add({ shape: less(melted(1, [g.put(tube(2.8, 1.9, 0.8), [0, 1.8, 0.6]), g.put(egg(3, 1.9, 3.4), [0, 1.5, 2.2])]), g.put(box(0.45, 4, 3), [0, 0, 5])), ...CLAW }, world.local);
    add({ shape: joined([0, 1, 2].map((i) => limb(joint, joint.map((v, k) => v + wayOf(h, [side * (i - 0.6) * 2, 2.4 + (i % 2), 2.6])[k]), 1.1, 0.2))), ...BONE }, world.local);
  }

  // Tail.
  const back = [h.to([0, 0, -3]), h.to([tail * 4, -5, -11]), h.to([tail * 11, -8, -16]), h.to([tail * 17, -3, -19])];
  add({ shape: joined([limb(back[0], back[1], 2.6, 1.9), limb(back[1], back[2], 1.9, 1.3), limb(back[2], back[3], 1.3, 0.9)]), ...HIDE, light: 0.36 }, world.local);
  add({ shape: joined([limb(back[3], h.to([tail * 21, 2, -20]), 2, 0.3), limb(back[3], h.to([tail * 21, -4, -20]), 1.4, 0.2)]), ...BONE }, world.local);

  // Trunk: narrow at the waist, ribs showing, wide at the shoulders.
  const ribbed = (x, y, z) => (z > 1 && y > 2 && y < 12 && Math.sin(y * 1.75 - Math.abs(x) * 0.5) > 0.35 ? { light: 0.18 } : z > 3 && Math.abs(x) < 4.5 ? { ramp: 'rust', light: 0.52 } : null);
  add({
    shape: c.put(melted(3, [put(egg(9, 7, 6.4), [0, 11, 0]), put(egg(5.4, 6, 4.4), [0, 3, -0.4]), put(egg(5.8, 4.4, 4.8), [0, -3, 0]), limb([-8, 14.5, -0.5], [8, 14.5, -0.5], 4)])), ...HIDE,
    paint: stained(gore * 1.4, 'red', blood, cracked(7, 0.045, ribbed), 5),
  }, c.local);
  // Blades of bone down the back.
  add({ shape: joined([0, 1, 2, 3, 4].map((i) => c.put(limb([0, 0, 0], [0, 2.2, -5.4 + Math.abs(i - 3) * 0.8], 1.6, 0.25), [0, 17 - i * 4.2, -4.6 + (i > 2 ? (i - 2) * 0.8 : 0)]))), ...BONE }, c.local);
  add({ shape: joined([-1, 1].map((s) => c.put(horn([s * 10, 16, -1], [s * 14.5, 22, -4], 1.9, [s * 1, 0, 0], 3)))), ...BONE }, c.local);

  // Arms.
  hands.forEach((spot, i) => {
    const side = i ? -1 : 1;
    const from = c.to([side * 9.6, 14, 0]);
    const { joint, end } = bend(from, c.to(spot), UPPER, FORE, wayOf(c, [side * 0.8, -0.25, -0.8]));
    add({ shape: melted(1.6, [put(ball(4.5), from), limb(from, joint, 3.4, 2.4), limb(joint, joint.map((v, k) => v + (end[k] - v) * 0.4), 2.8, 3), limb(joint, end, 2.6, 2.1)]), ...HIDE, paint: bloody(side * 6, cracked(side * 9)) }, c.local);
    add({ shape: limb(joint, joint.map((v, k) => v + wayOf(c, [side * 1.5, 1.5, -4.6])[k]), 1.7, 0.2), ...BONE }, c.local);
    parts.push(...hand(end, wayOf(c, reach[i]), side, open[i]).map((p) => ({ local: c.local, ...p })));
    if (fire && fire.hand === i) parts.push(flame(end.map((v, k) => v + wayOf(c, fire.off ?? reach[i])[k] * 5), fire.size, fire.trail, 2));
  });

  add({ shape: melted(1.5, [limb(c.to([0, 15, 1]), top.to([0, 2, -1]), 4.2, 3.4)]), ...HIDE, light: 0.34 }, c.local);
  parts.push(...face(top, { dead, jaw }).map((p) => ({ local: top.local, ...p })));
  return parts;
}

function walk(n) {
  const s = stride(n, { step: 10, lift: 6.5 });
  const swing = s.swing;
  return thrower({
    hips: [[s.sway * 1.2, -s.drop - 0.4, -1], [0, -swing * 0.2, s.sway * -0.06]],
    chest: [0.5, swing * 0.38, s.sway * 0.08],
    head: [-0.34, -swing * 0.24, 0],
    feet: [[5.8, s.left[1], s.left[0] + 2, s.left[2]], [-5.8, s.right[1], s.right[0] + 2, s.right[2]]],
    hands: [[15.5, -3 - swing * 1.5, 6 - swing * 8], [-15.5, -3 + swing * 1.5, 6 + swing * 8]],
    tail: 0.25 + swing * 0.7,
  });
}

const STANCE = [[8, 0, 9, 0], [-8, 0, -4, 0]];
const attack = [
  // Wound right back, the fire high behind its head.
  () => thrower({
    hips: [[-1, -2, -2], [0, -0.35, 0]], chest: [0.12, -0.6, -0.16], head: [0, 0.7, 0.1], feet: STANCE, jaw: 0.6,
    hands: [[15, 6, 15], [-25, 21, 4]], reach: [[0.4, 0.3, 0.9], [-0.25, 0.9, 0.1]], open: [1, 0.7], fire: { hand: 1, size: 5, trail: [0, 1, 0] }, tail: -0.8,
  }),
  // The throw: the arm out at us, the fire just leaving it.
  () => thrower({
    hips: [[0, -4, 3], [0.1, 0.3, 0]], chest: [0.62, 0.6, 0.1], head: [-0.5, -0.5, 0], feet: STANCE, jaw: 1,
    hands: [[18, 2, -8], [-8, 15, 20]], reach: [[0.3, -0.5, -0.6], [0.3, 0.1, 0.9]], open: [0.8, 1.2], fire: { hand: 1, size: 6.4, trail: [-0.35, 0.5, -0.5] }, tail: 0.9,
  }),
  // Followed through, low, sparks falling from the claws.
  () => [
    ...thrower({
      hips: [[1, -6, 3], [0.1, 0.35, 0]], chest: [0.8, 0.55, 0.12], head: [-0.7, -0.5, 0], feet: STANCE, jaw: 0.4,
      hands: [[19, 5, -6], [2, -4, 17]], reach: [[0.5, -0.3, -0.6], [0.6, -0.8, 0.3]], open: [0.8, 0.6], tail: 0.6,
    }),
    { ...spray([15, 15, 18], 5, 50, 0.09, 31, { size: 1 }), ramp: 'fire', light: 0.62, glow: 1 },
  ],
];

const hurt = () => [
  ...thrower({
    hips: [[1, -3, -3], [-0.15, 0.3, 0.14]], chest: [-0.15, 0.5, 0.3], head: [-0.2, -0.6, 0.22], feet: [[8, 0, 6], [-7, 0, -3]], jaw: 1.2,
    hands: [[19, 20, 6], [-20, 3, 5]], reach: [[0.5, 0.8, 0.1], [-0.8, 0.1, 0.4]], open: [1.1, 1.1], tail: -0.7, gore: 0.2,
  }),
  spray([3, 38, 8], 9, 150, 0.08, 5, { size: 1.1, up: 0.3 }),
];

const die = [
  () => [
    ...thrower({
      hips: [[2, -4, -4], [-0.3, 0.2, 0.14]], chest: [-0.3, 0.25, 0.2], head: [-0.6, 0, 0.3], feet: [[9, 0, 7, -0.3], [-8, 0, 0]], jaw: 1.4,
      hands: [[20, 22, 3], [-21, 19, 2]], reach: [[0.7, 0.7, 0], [-0.7, 0.7, 0]], open: [1.2, 1.2], tail: -1, gore: 0.32,
    }),
    spray([0, 38, 8], 15, 170, 0.08, 8, { size: 1.4, up: 0.3 }),
  ],
  () => [
    ...thrower({
      root: [[2, 0, 0], [-0.1, 0.3, -0.35]], hips: [[-3, -10, -4], [-0.1, 0, -0.1]], chest: [-0.05, 0.2, -0.2], head: [-0.2, 0, -0.5], feet: [[9, 1, 8, -0.4], [-7, 0, 5]], jaw: 1.2,
      hands: [[17, 18, 6], [-19, 17, 7]], reach: [[0.6, 0.6, 0.3], [-0.6, 0.8, 0]], open: [1, 1], tail: -0.8, gore: 0.4,
    }),
    spray([6, 32, 8], 11, 120, 0.13, 12, { size: 1.3, up: 0.2 }),
    pool(10, 6, 2),
  ],
  () => [
    ...thrower({
      root: [[2, -1, 0], [0, 0.4, -0.8]], hips: [[-3, -14, -2], [0.2, 0, 0]], chest: [0.5, 0, -0.2], head: [0.1, -0.2, -0.3], feet: [[9, 1, 9, -0.2], [-3, 1, 9, -0.3]], jaw: 0.9,
      hands: [[17, 4, 9], [-10, 0, 14]], reach: [[0.5, -0.4, 0.6], [-0.2, -0.6, 0.6]], tail: -0.5, gore: 0.44,
    }),
    pool(20, 11, 2),
  ],
  () => [
    ...sunk(thrower({
      root: [[-22, 7, 0], [0, 0.1, -1.42]], hips: [[0, -1, 0], [0, 0.6, 0]], chest: [0.25, 0.4, -0.05], head: [-0.1, 0.4, -0.1], feet: [[8, 8, 8, 0.4], [-2, 2, 6, 0.5]], dead: true, jaw: 1,
      hands: [[17, 6, 9], [0, 14, 16]], reach: [[0.3, -0.6, 0.6], [0.2, 0.5, 0.8]], tail: -0.2, gore: 0.46,
    }), 0.9),
    pool(30, 15, 4),
  ],
  () => [
    ...sunk(thrower({
      root: [[-24, 6, -2], [0, 0.1, -1.55]], hips: [[0, -2, 0], [0, 0.3, 0]], chest: [0.1, 0.25, -0.04], head: [0, 0.6, 0], feet: [[5, 3, 7, 0.7], [-2, 0, 8, 0.6]], dead: true, jaw: 1.4,
      hands: [[4, -2, 15], [-3, 22, 14]], reach: [[0.1, -0.7, 0.7], [0, 0.8, 0.5]], tail: 0.1, gore: 0.52,
    }), 0.66),
    pool(36, 19, 4),
  ],
];

const PIECES = [
  [(p) => [...face(p, { dead: true, jaw: 0 }), { shape: p.put(egg(3.6, 3, 3.4), [0, 1.6, -4]), ramp: 'red', ...GORE }], [24, 98, 12], 4, [0.4, 0.6, 0.3]],
  [rib(4), [-24, 62, 14], 2, [0.2, 0.4, 0.1]],
  [bone(11), [60, 66, 4], 2, [0, 0.4, 0.15]],
  [bone(8), [-58, 86, -4], 2, [0, -0.6, -0.1]],
  [(p) => [{ shape: p.put(limb([0, 9, -4], [0, 3, 0], 2.2, 1.7)), ...HIDE }, { shape: joined([p.put(tube(2.8, 1.9, 0.8), [0, 1.8, 0.6]), p.put(egg(3, 1.9, 3.4), [0, 1.5, 2.2])]), ...CLAW }, { shape: p.put(ball(2.9), [0, 10, -4.6]), ramp: 'red', ...GORE }], [-44, 42, 16], 2.6, [0.2, 0.9, 1.2]],
  [(p) => [...hand(p.to([0, 0, 0]), apart(p.to([1, 0, 0.4]), p.to([0, 0, 0])), 1, 0.9), { shape: p.put(limb([0, 0, 0], [-7, 1, 0], 2.3, 2.8)), ...HIDE }, { shape: p.put(ball(3), [-8, 1, 0]), ramp: 'red', ...GORE }], [42, 34, 10], 2.6, [0, -0.3, 0]],
  [lump(4, 1), [34, 74, 6], 2, [0, 0, 0]],
  [lump(3.4, 2), [-38, 54, 8], 2, [0, 1, 0]],
  [lump(4.6, 3), [4, 46, 14], 2.4, [0, 2, 0]],
  [lump(3.2, 4), [-12, 98, 2], 1.8, [0, 0, 1]],
  [(p) => [{ shape: p.put(egg(5.5, 3, 4.5)), ...HIDE, local: p.local, paint: stained(0.5, 'red', blood, cracked(2)) }], [-8, 34, -4], 2.4, [0.1, 0.4, 0]],
];
const GIB_TIMES = [0, 0.1, 0.22, 0.4, 0.68, 1.6]; // seconds after it bursts
const gib = GIB_TIMES.map((t, n) => () => {
  if (n === 0) {
    return [
      ...thrower({ hips: [[0, 1, -1], [-0.2, 0, 0]], chest: [-0.35, 0.2, 0.1], head: [-0.7, 0, 0.3], feet: [[11, 2, 3, 0.4], [-10, 3, 2, 0.4]], hands: [[22, 19, 3], [-22, 14, 4]], reach: [[0.8, 0.5, 0], [-0.8, 0.4, 0]], open: [1.2, 1.2], gore: 0.55, jaw: 1.4 }),
      { shape: worn(put(egg(10, 12, 8), [0, 35, 3]), (x, y, z) => noise(x * 0.35, y * 0.35, z * 0.35) * 3.6, 3.6), ramp: 'red', ...GORE, mottle: 0.25 },
      spray([0, 36, 6], 24, 270, 0.07, 23, { size: 1.6, up: 0.3 }),
    ];
  }
  const parts = thrown(PIECES, t, 0.72);
  if (n < 4) parts.push(spray([0, 32, 4], 36 - n * 6, 190 - n * 30, t, 24, { size: 2.4 - n * 0.3 }));
  if (n === 1) parts.push({ shape: worn(put(egg(15, 11, 9), [0, 27, 0]), (x, y, z) => noise(x * 0.26, y * 0.26 + 5, z * 0.26) * 8, 8), ramp: 'red', ...GORE, mottle: 0.25 });
  if (n > 1) parts.push(pool(8 + n * 5, 4 + n * 2.2, 9));
  return parts;
});

const TURNS = [0, 1, 2, 3, 4];
const LOW = { from: 0.3 };
export const sprites = [
  ...[0, 1, 2, 3].flatMap((n) => TURNS.map((turn) => [`imp-walk-${n}-${turn}`, () => shot(walk(n), { turn })])),
  ...attack.flatMap((make, n) => TURNS.map((turn) => [`imp-attack-${n}-${turn}`, () => shot(make(), { turn })])),
  ...TURNS.map((turn) => [`imp-hurt-0-${turn}`, () => shot(hurt(), { turn })]),
  ...die.map((make, n) => [`imp-die-${n}`, () => shot(make(), n > 1 ? LOW : {})]),
  ...gib.map((make, n) => [`imp-gib-${n}`, () => shot(make(), n > 2 ? LOW : {})]),
];
