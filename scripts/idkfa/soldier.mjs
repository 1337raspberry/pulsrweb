// The trooper: something that used to be a man, in dirty fatigues, dented plate and a gas mask
// with burning lenses, a short heavy rifle held across it.
import { ball, both, box, egg, joined, less, limb, melted, noise, put, ring, tube, worn } from './kit.mjs';
import { GORE, along, apart, bend, bone, lump, place, plank, pool, rib, shot, spray, stained, stride, thrown } from './body.mjs';

// Lengths of its limbs from joint to joint, in units.
const THIGH = 12;
const SHIN = 11.5;
const UPPER = 9.5;
const FORE = 9;
const HIPS = 25.5;
// How far the barrel's end is from the grip.
const MUZZLE = 19;

const CLOTH = { ramp: 'olive', light: 0.46, gain: 0.85, mottle: 0.22 };
const PLATE = { ramp: 'steel', light: 0.36, gain: 0.72, shine: 0.45, mottle: 0.22 };
const LEATHER = { ramp: 'brown', light: 0.42, gain: 0.8, mottle: 0.12 };
const BOOT = { ramp: 'grey', light: 0.2, gain: 0.4, shine: 0.3, mottle: 0.06 };
const RUBBER = { ramp: 'grey', light: 0.3, gain: 0.6, shine: 0.35 };
const GUN = { ramp: 'grey', light: 0.3, gain: 0.65, shine: 0.6 };
const LENS = { ramp: 'treble', light: 0.95, gain: 0.2, glow: 0.85, weight: 3 };
const blood = { light: 0.24, gain: 0.42, shine: 0.2 };

// Folds of cloth.
const folds = (shape, seed = 0) => worn(shape, (x, y, z) => noise(x * 0.3 + seed, y * 0.62, z * 0.3) * 0.75, 0.8);

function gun(at, dir, up, flash = 0) {
  const p = along(at, dir, up);
  const parts = [
    { shape: joined([p.put(box(1.5, 2.3, 5.5, 0.5), [0, 1.2, 2]), p.put(box(1, 3.6, 1.4, 0.5), [0, -2.4, 4.5], [0.3, 0, 0]), p.put(box(0.6, 1, 2.6, 0.3), [0, 4, 2])]), ...GUN },
    { shape: joined([p.put(tube(1.15, 6.5, 0.2), [0, 1.8, 12], [Math.PI / 2, 0, 0]), p.put(tube(1.8, 1.8, 0.3), [0, 1.8, 17.5], [Math.PI / 2, 0, 0])]), ...GUN, light: 0.42 },
    { shape: joined([p.put(box(1.2, 2.2, 4, 0.8), [0, 0, -6.5], [0.12, 0, 0]), p.put(box(1.7, 1.6, 3.4, 0.7), [0, 0.6, 10])]), ramp: 'rust', light: 0.45, gain: 0.8, shine: 0.3, mottle: 0.12, local: p.local },
  ];
  if (flash) {
    const m = p.hang([0, 1.8, MUZZLE + 1.5]);
    const rays = Array.from({ length: 7 }, (_, i) => {
      const a = (i / 7) * Math.PI * 2 + 0.3;
      const r = (i % 2 ? 7.5 : 11.5) * flash;
      return limb([0, 0, 0], [Math.cos(a) * r, Math.sin(a) * r, 4 + (i % 3)], 3.4 * flash, 0.3);
    });
    parts.push({
      shape: m.put(melted(2, [ball(5 * flash), limb([0, 0, 0], [0, 0, 11 * flash], 4 * flash, 0.8), ...rays])),
      ramp: 'fire', light: 1, glow: 1, weight: 1.5, local: m.local,
      paint: (x, y, z) => ({ light: 1.12 - Math.hypot(x, y, z * 0.35) / (12.5 * flash) }),
    });
  }
  return parts;
}

function helmet(h) {
  return [
    { shape: less(h.put(egg(7, 6.6, 7.6), [0, 5.6, -0.6]), h.put(box(9, 5, 9), [0, -0.6, 1.5], [-0.1, 0, 0])), ...PLATE, light: 0.42, local: h.local, paint: (x, y, z) => (Math.abs(x) < 1 ? { light: 0.6 } : noise(x * 0.4 + 4, y * 0.4, z * 0.4) > 0.3 ? { ramp: 'rust', light: 0.45 } : null) },
    { shape: both(h.put(ring(7.3, 1), [0, 4.7, -0.4], [-0.1, 0, 0]), h.put(box(9, 3, 9), [0, 5, 0])), ...PLATE, light: 0.38 },
  ];
}

function mask(h, dead = false) {
  return [
    { shape: h.put(melted(1.5, [put(egg(5, 5.4, 5.2), [0, 3, 0.8]), put(egg(3.4, 2.8, 3), [0, 0.2, 4.6])])), ...RUBBER },
    { shape: joined([h.put(tube(2.5, 1.7, 0.4), [0, -0.6, 7.6], [1.25, 0, 0]), h.put(tube(1.7, 1.5, 0.3), [4.3, -0.4, 4.4], [1.2, 0, -0.9])]), ramp: 'olive', light: 0.62, gain: 0.8, local: h.local, paint: (x, y, z) => (z > 8.4 && Math.hypot(x, y + 1) < 1.4 ? { ramp: 'grey', light: 0.12 } : null) },
    { shape: joined([-1, 1].map((s) => h.put(tube(2.3, 0.9, 0.3), [s * 2.7, 3.7, 5], [Math.PI / 2, 0, 0].map((v, i) => (i === 1 ? s * 0.4 : v))))), ramp: 'grey', light: 0.55, gain: 0.7, shine: 0.4 },
    { shape: joined([-1, 1].map((s) => h.put(egg(1.75, 1.75, 1), [s * 2.75, 3.7, 5.8]))), ...LENS, ...(dead ? { ramp: 'grey', light: 0.15, glow: 0, shine: 0.8 } : {}) },
  ];
}

// The whole figure as parts. All of `pose` is optional:
//   root    [at, turn] of the whole of it
//   hips    [at, turn] measured from standing
//   chest, head    turns
//   feet    left and right, [x, y, z, tilt, splay], from the ground under it
//   hands   left and right in the chest's own measure, used when it is not holding the gun
//   rifle   { at, dir, up, flash } in the chest's own measure, or null
//   gore    how much of it is covered in blood, 0 to 1
function trooper({
  root = [[0, 0, 0], []], hips = [[0, 0, 0], []], chest = [], head = [], feet = [[6, 0, 0, 0], [-6, 0, 0, 0]],
  hands = null, rifle = { at: [-7, 4, 9], dir: [0.86, 0.42, 0.2] }, gore = 0.27, dead = false, bare = false,
} = {}) {
  const world = place(...root);
  const h = world.hang([hips[0][0], HIPS + hips[0][1], hips[0][2]], hips[1]);
  const c = h.hang([0, 3, 0], chest);
  const top = c.hang([0, 16.5, 1.6], head);
  const parts = [];
  const add = (part, local) => parts.push({ local, ...part });

  // Legs.
  for (const [side, foot] of [[1, feet[0]], [-1, feet[1]]]) {
    const hip = h.to([side * 4.6, -0.5, 0]);
    const [fx, fy, fz, tilt = 0, splay = 0.25] = foot;
    const ankle = world.to([fx, fy + 4.2, fz]);
    const way = world.hang([0, 0, 0], hips[1]).to([side * 0.35, 0.1, 1]).map((v, i) => v - world.to([0, 0, 0])[i]);
    const { joint, end } = bend(hip, ankle, THIGH, SHIN, way);
    const f = world.hang([0, 0, 0], [tilt, side * splay, 0]);
    const e = f.local(...end);
    const boot = { put: (shape, [x, y, z], turn) => f.put(shape, [e[0] + x, e[1] + y, e[2] + z], turn) };
    add({ shape: folds(melted(2, [limb(hip, joint, 5.3, 4.2), limb(joint, end, 4.1, 3.5)]), side * 5), ...CLOTH, paint: stained(gore * 0.8, 'red', blood, null, side * 3) }, world.local);
    add({ shape: put(egg(3.6, 4, 3.4), joint.map((v, i) => v + (way[i] * 1.5) / Math.hypot(...way))), ...PLATE }, world.local);
    add({ shape: melted(1.2, [boot.put(tube(3.7, 3, 0.8), [0, 0.4, -0.4]), boot.put(box(3.7, 2.3, 5.6, 1.6), [0, -1.8, 2]), boot.put(egg(3.9, 2.6, 3.4), [0, -1.6, 5])]), ...BOOT }, world.local);
    add({ shape: joined([boot.put(box(4.1, 0.8, 7, 0.4), [0, -3.6, 1.8]), boot.put(tube(4.1, 0.7, 0.3), [0, 3, -0.4])]), ...LEATHER, light: 0.3 }, world.local);
  }

  // Hips, belt and what hangs from it.
  add({ shape: folds(h.put(egg(7.8, 5.6, 5.8), [0, 0, 0])), ...CLOTH, light: 0.5 }, h.local);
  add({ shape: h.put(box(8, 1.5, 6, 1.4), [0, 3.4, 0]), ...LEATHER, light: 0.34 }, h.local);
  add({ shape: joined([h.put(box(2.4, 2.6, 1.6, 0.7), [5.6, 1.4, 5.2], [0, 0.4, 0]), h.put(box(2.4, 2.6, 1.6, 0.7), [-5.6, 1.4, 5.2], [0, -0.4, 0]), h.put(box(1.6, 3.2, 2.6, 0.7), [8.6, 0, 0]), h.put(box(3.6, 2.2, 1.8, 0.7), [0, 1, -6.4])]), ...LEATHER, light: 0.56 }, h.local);
  add({ shape: h.put(box(1.7, 1.3, 0.8, 0.3), [0, 3.4, 6.1]), ramp: 'gold', light: 0.55, gain: 0.7, shine: 0.6 }, h.local);

  // Chest: cloth, a plate over it front and back, straps over that.
  add({ shape: folds(c.put(melted(3, [put(egg(9.6, 7.6, 6.4), [0, 10.5, 0]), put(egg(7.4, 6.5, 5.4), [0, 3, 0])]))), ...CLOTH, paint: stained(gore, 'red', blood, null, 1) }, c.local);
  const shell = c.put(egg(9.4, 8.6, 7.6), [0, 9.6, 0]);
  add({
    shape: joined([both(shell, c.put(box(7.2, 5.6, 6, 1.5), [0, 9.4, 6.5])), both(shell, c.put(box(7.4, 6, 6, 1.5), [0, 9.6, -6.5]))]), ...PLATE,
    paint: stained(gore * 1.25, 'red', blood, (x, y) => (Math.abs(x) < 0.6 || Math.abs(y - 7.2) < 0.55 ? { light: 0.14, shine: 0 } : y > 13.6 ? { light: 0.75 } : null), 2.3, 0.26),
  }, c.local);
  add({ shape: joined([1, -1].map((s) => both(c.put(egg(10.2, 9.6, 8.4), [0, 9.2, 0]), c.put(box(1.2, 9, 10), [s * 5.4, 11, 0], [0, 0, s * 0.12])))), ...LEATHER, light: 0.38 }, c.local);
  // The pack: two bottles and a roll.
  if (!bare) {
    add({ shape: c.put(box(5.6, 5.4, 2.6, 1), [0, 8.4, -8.6]), ...LEATHER, light: 0.42, paint: (x, y) => (Math.abs(y - 10) < 0.6 || Math.abs(Math.abs(x) - 3) < 0.5 ? { light: 0.2 } : null) }, c.local);
    add({ shape: joined([1, -1].map((s) => c.put(tube(2.3, 6, 1.8), [s * 3, 9.5, -12]))), ramp: 'rust', light: 0.55, gain: 0.9, shine: 0.6, paint: (x, y) => (Math.abs(y - 11.5) < 1 ? { ramp: 'grey', light: 0.25 } : null) }, c.local);
    add({ shape: c.put(tube(2.6, 7.6, 1), [0, 16.4, -8], [0, 0, Math.PI / 2]), ramp: 'olive', light: 0.68, gain: 0.8, paint: (x) => (Math.abs(Math.abs(x) - 4) < 0.7 ? { ramp: 'brown', light: 0.2 } : null) }, c.local);
  }

  // Arms, to the gun if it has one.
  const g = rifle && along(c.to(rifle.at), apart(c.to(rifle.dir), c.to([0, 0, 0])), rifle.up ? apart(c.to(rifle.up), c.to([0, 0, 0])) : undefined);
  const holds = rifle && !hands ? [g.to([0, 0, 9.5]), g.to([0, -1.2, -1])] : hands.map((p) => c.to(p));
  for (const [side, hold] of [[1, holds[0]], [-1, holds[1]]]) {
    const joint0 = c.to([side * 10, 13.4, 0]);
    const out = apart(c.to([side * 0.9, -1, -0.45]), c.to([0, 0, 0]));
    const { joint, end } = bend(joint0, hold, UPPER, FORE, out);
    const wrist = joint.map((v, i) => v + (end[i] - v) * 0.55);
    add({ shape: folds(limb(joint0, joint, 4.3, 3.5), side * 8), ...CLOTH, light: 0.58, paint: stained(gore * 0.8, 'red', blood, null, side * 6) }, c.local);
    add({ shape: melted(1.5, [limb(joint, wrist, 3.6, 3), put(ball(3.5), joint)]), ...CLOTH, light: 0.46 }, c.local);
    add({ shape: joined([limb(wrist, end, 3.3, 2.7), put(egg(3.3, 3.1, 3.3), end)]), ...LEATHER, light: 0.4, gain: 0.95 }, c.local);
    const pad = c.hang([side * 11, 14.6, 0], [0, 0, side * -0.35]);
    add({
      shape: joined([less(pad.put(egg(6, 4.8, 6.2)), pad.put(box(9, 4, 9), [0, -4.8, 0])), pad.put(egg(4.8, 3.6, 5), [side * 1.6, -2.6, 0])]), ...PLATE, light: 0.42,
      paint: stained(gore * (side > 0 ? 1.3 : 0.6), 'red', blood, (x, y, z) => (side < 0 && Math.abs(z - x * 0.2) < 1.3 && y > -0.5 ? { ramp: 'gold', light: 0.5 } : null), side * 4),
    }, pad.local);
    if (side > 0) add({ shape: joined([0, 1].map((i) => pad.put(limb([0, 0, 0], [0, 4.4, 0], 1.3, 0.2), [1 + i * 3.2, 3.6 - i * 1.6, 0], [0, 0, -0.3 - i * 0.5]))), ...PLATE, light: 0.7 }, pad.local);
  }
  if (rifle) parts.push(...gun(g.to([0, 0, 0]), apart(g.to([0, 0, 1]), g.to([0, 0, 0])), apart(g.to([0, 1, 0]), g.to([0, 0, 0])), rifle.flash));

  // Neck and head, with the hose from the mask round to the pack.
  add({ shape: limb(c.to([0, 14, 0]), top.to([0, 3, 0]), 4.2, 3.6), ...CLOTH, light: 0.3 }, c.local);
  parts.push(...mask(top, dead).map((p) => ({ local: top.local, ...p })), ...helmet(top));
  if (!bare) add({ shape: joined([limb(top.to([4.4, -0.8, 4]), c.to([8.4, 12, 7]), 1.2), limb(c.to([8.4, 12, 7]), c.to([7, 7, 7.6]), 1.2)]), ramp: 'grey', light: 0.42, gain: 0.7, paint: (x, y) => (Math.abs(((y * 0.8) % 1.6) - 0.8) < 0.35 ? { light: 0.15 } : null) }, c.local);
  return parts;
}

function walk(n) {
  const s = stride(n, { step: 9.5, lift: 6.5 });
  return trooper({
    hips: [[s.sway * 1.3, -s.drop - 0.6, 0], [0.06, -s.swing * 0.22, s.sway * -0.05]],
    chest: [0.16, s.swing * 0.42, s.sway * 0.07],
    head: [-0.1, -s.swing * 0.22, 0],
    feet: [[6.2, s.left[1], s.left[0], s.left[2]], [-6.2, s.right[1], s.right[0], s.right[2]]],
    rifle: { at: [-7.5, 3.6 + s.swing * 0.6, 9], dir: [0.86, 0.45 + s.swing * 0.1, 0.24] },
  });
}

const STANCE = [[8, 0, 7, 0, 0.1], [-8, 0, -6, 0, 0.7]];
const AIM = { chest: [0.12, -0.5, 0], head: [0.05, 0.42, -0.12] };
const attack = [
  () => trooper({ ...AIM, hips: [[0, -2.4, 0], [0, -0.2, 0]], feet: STANCE, rifle: { at: [-2.5, 9.6, 9.5], dir: [0.42, -0.02, 0.9] } }),
  () => trooper({ ...AIM, chest: [-0.04, -0.56, 0], hips: [[0, -2.8, -1], [0, -0.2, 0]], feet: STANCE, rifle: { at: [-2.5, 10, 7.6], dir: [0.46, 0, 0.88], flash: 1 } }),
  () => trooper({ ...AIM, chest: [-0.12, -0.36, 0], head: [0.1, 0.3, -0.1], hips: [[0, -2, -1], [0, -0.2, 0]], feet: STANCE, rifle: { at: [-4, 7.5, 9], dir: [0.3, 0.75, 0.7] } }),
];

const hurt = () => [
  ...trooper({
    hips: [[1, -4, -2], [-0.1, 0.25, 0.12]], chest: [-0.26, 0.5, 0.26], head: [-0.15, -0.5, 0.34], feet: [[9, 0, 5], [-8, 0, -5]],
    hands: [[19, 20, 2], [-14, 3, 9]], rifle: { at: [-14, 3, 9], dir: [-0.8, -0.35, 0.45] }, gore: 0.38,
  }),
  spray([5, 38, 8], 7, 150, 0.08, 4, { size: 1, up: 0.3 }),
];

const die = [
  () => [
    ...trooper({
      hips: [[2, -5, -3], [-0.2, 0.3, 0.1]], chest: [-0.36, 0.3, 0.16], head: [-0.3, -0.2, 0.36], feet: [[9, 0, 5, -0.3], [-9, 0, 0]],
      hands: [[19, 21, 2], [-20, 15, 4]], rifle: null, gore: 0.46,
    }),
    ...gun([-26, 41, 6], [-0.35, 0.9, 0.3]),
    spray([1, 38, 8], 13, 170, 0.08, 9, { size: 1.3, up: 0.3 }),
  ],
  () => [
    ...trooper({
      root: [[1, 0, 0], [-0.1, 0.35, -0.3]], hips: [[-3, -10, -5], [-0.2, 0, -0.1]], chest: [-0.2, 0.2, -0.25], head: [0.1, 0, -0.4], feet: [[9, 1, 8, -0.4], [-7, 0, 3, 0]],
      hands: [[16, 20, 2], [-16, 19, 6]], rifle: null, gore: 0.52,
    }),
    ...gun([-25, 22, 6], [-0.8, 0.3, 0.4]),
    spray([6, 34, 8], 10, 120, 0.13, 12, { size: 1.3, up: 0.2 }),
    pool(10, 6, 2),
  ],
  () => [
    ...trooper({
      root: [[2, -1, 0], [-0.1, 0.5, -0.85]], hips: [[-3, -13, -2], [0.2, 0, 0]], chest: [0.35, 0, -0.15], head: [0.4, 0, -0.3], feet: [[9, 1, 9, -0.2], [-4, 2, 8, -0.4]],
      hands: [[15, 3, 9], [-8, 0, 12]], rifle: null, gore: 0.56,
    }),
    ...gun([-20, 4, 9], [-0.9, -0.12, 0.3]),
    pool(20, 11, 2),
  ],
  // On its side with a knee up, then flat.
  () => [
    ...trooper({
      root: [[-23, 7, 0], [0, 0.1, -1.45]], hips: [[0, 0, 0], [0, 0.6, 0]], chest: [0.1, 0.4, -0.05], head: [0, 0.5, -0.1],
      feet: [[7, 11, 6, 0.4], [-2, 0, 2, 0.5]], hands: [[17, 14, 6], [2, 22, 9]], rifle: null, gore: 0.58, dead: true, bare: true,
    }),
    ...gun([-14, 1.6, 15], [-0.85, 0, 0.3], [0.2, 0.3, 1]),
    pool(29, 15, 4),
  ],
  () => [
    ...trooper({
      root: [[-24, 4.4, -2], [0, 0.1, -1.56]], hips: [[0, 0, 0], [0, 0.25, 0]], chest: [0, 0.2, -0.04], head: [0, 0.7, -0.06],
      feet: [[4.5, 2, 5, 0.9], [-2, -2, 6, 0.7]], hands: [[2, 0, 15], [0, 27, 8]], rifle: null, gore: 0.62, dead: true, bare: true,
    }),
    ...gun([-14, 1.4, 17], [-0.85, 0, 0.3], [0.2, 0.3, 1]),
    pool(36, 20, 4),
  ],
];

const PIECES = [
  [(p) => [...helmet(p), ...mask(p, true), { shape: p.put(egg(3.6, 2.4, 3.6), [0, -2, 0]), ramp: 'red', ...GORE }], [26, 95, 12], 3, [0.5, 0.5, 0.5]],
  [rib(3), [-22, 60, 14], 2, [0.2, 0.4, 0.1]],
  [bone(10), [62, 62, 4], 2, [0, 0.4, 0.15]],
  [bone(8), [-60, 84, -4], 2, [0, -0.6, -0.1]],
  [(p) => [{ shape: joined([p.put(tube(3.6, 4, 0.8), [0, 3, 0]), p.put(box(3.7, 2.3, 6, 1.6), [0, -1, 2.4])]), ...BOOT, light: 0.26 }, { shape: p.put(egg(3.2, 2, 3.2), [0, 7, 0]), ramp: 'red', ...GORE }], [-46, 40, 16], 3.4, [0.2, 0.9, 0.2]],
  [(p) => [{ shape: joined([p.put(tube(3.6, 4, 0.8), [0, 3, 0]), p.put(box(3.7, 2.3, 6, 1.6), [0, -1, 2.4])]), ...BOOT, light: 0.26 }, { shape: p.put(egg(3.2, 2, 3.2), [0, 7, 0]), ramp: 'red', ...GORE }], [40, 30, 10], 3.6, [0.3, -0.7, 1.4]],
  [plank(6, 1.2, 5, { ...PLATE, paint: stained(0.45, 'red', blood) }), [10, 74, 24], 1.8, [0.35, 0.5, 0.2]],
  [plank(5, 3.4, 4, { ...CLOTH, paint: stained(0.55, 'red', blood) }), [-8, 34, -6], 3, [0.1, 0.4, 0]],
  [lump(3.8, 1), [34, 70, 6], 2, [0, 0, 0]],
  [lump(3.4, 2), [-38, 52, 8], 2, [0, 1, 0]],
  [lump(4.4, 3), [4, 44, 12], 2.4, [0, 2, 0]],
  [lump(2.8, 4), [-16, 100, 2], 1.6, [0, 0, 1]],
];
const GIB_TIMES = [0, 0.1, 0.22, 0.4, 0.68, 1.6]; // seconds after it bursts
const gib = GIB_TIMES.map((t, n) => () => {
  if (n === 0) {
    return [
      ...trooper({ root: [[0, 2, 0], []], hips: [[0, 0, -1], [-0.2, 0, 0]], chest: [-0.5, 0.2, 0.1], head: [-0.8, 0, 0.3], feet: [[11, 2, 3, 0.4], [-10, 3, 2, 0.4]], hands: [[21, 17, 3], [-21, 14, 4]], rifle: null, gore: 0.75 }),
      { shape: worn(put(egg(11, 12, 9), [0, 35, 3]), (x, y, z) => noise(x * 0.35, y * 0.35, z * 0.35) * 3.6, 3.6), ramp: 'red', ...GORE, mottle: 0.25 },
      spray([0, 36, 6], 24, 270, 0.07, 21, { size: 1.6, up: 0.3 }),
    ];
  }
  const parts = thrown(PIECES, t, 0.72);
  if (n < 4) parts.push(spray([0, 32, 4], 36 - n * 6, 190 - n * 30, t, 22, { size: 2.4 - n * 0.3 }));
  if (n === 1) parts.push({ shape: worn(put(egg(15, 11, 9), [0, 27, 0]), (x, y, z) => noise(x * 0.26, y * 0.26, z * 0.26) * 8, 8), ramp: 'red', ...GORE, mottle: 0.25 });
  if (n > 1) parts.push(pool(8 + n * 5, 4 + n * 2.2, 7));
  return parts;
});

const TURNS = [0, 1, 2, 3, 4];
const LOW = { from: 0.3 };
const BURN = { lamp: [0.1, 0.35, 0.9], contrast: 1.3 };
export const sprites = [
  ...[0, 1, 2, 3].flatMap((n) => TURNS.map((turn) => [`soldier-walk-${n}-${turn}`, () => shot(walk(n), { turn })])),
  ...attack.flatMap((make, n) => TURNS.map((turn) => [`soldier-attack-${n}-${turn}`, () => shot(make(), { turn, ...(n === 1 && turn < 3 ? BURN : {}) })])),
  ...TURNS.map((turn) => [`soldier-hurt-0-${turn}`, () => shot(hurt(), { turn })]),
  ...die.map((make, n) => [`soldier-die-${n}`, () => shot(make(), n > 1 ? LOW : {})]),
  ...gib.map((make, n) => [`soldier-gib-${n}`, () => shot(make(), n > 2 ? LOW : {})]),
];
