// The heavy: a hunched, pink mountain that walks on its knuckles, slabs of slate grown
// over its back, an iron collar with a broken chain round its neck. Its jaw is in three, shut
// like a bud, and opens outwards on a red throat ringed with teeth. Two small eyes a side.
import { ball, both, box, egg, joined, less, limb, melted, noise, put, ring, tube, worn } from './kit.mjs';
import { GORE, apart, bend, place, pool, shot, spray, stained, stride, sunk } from './body.mjs';

// Lengths of its limbs from joint to joint, in units.
const THIGH = 9;
const SHIN = 9;
const UPPER = 15;
const FORE = 16;
const HIPS = 20;
// Pixels to a unit: it is modelled a little small.
const SIZE = 1.1;

const HIDE = { ramp: 'pink', light: 0.42, gain: 0.76, shine: 0.25, mottle: 0.09 };
const SLATE = { ramp: 'steel', light: 0.3, gain: 0.7, shine: 0.3, mottle: 0.07 };
const FLESH = { ramp: 'pink', light: 0.5, gain: 0.75, shine: 0.6, mottle: 0.14 };
const TOOTH = { ramp: 'skin', light: 0.86, gain: 0.7, shine: 0.3, weight: 1.6 };
const IRON = { ramp: 'grey', light: 0.24, gain: 0.55, shine: 0.7, mottle: 0.1 };
const NAIL = { ramp: 'grey', light: 0.3, gain: 0.55, shine: 0.4 };
const blood = { light: 0.24, gain: 0.42, shine: 0.2 };

const wrinkled = (shape, seed = 0, deep = 0.9) => worn(shape, (x, y, z) => noise(x * 0.17 + seed, y * 0.3, z * 0.17) * deep, deep);

// The head, facing its own +z. `open` is 0 shut to 1 as wide as it goes.
function maw(h, open, dead) {
  const parts = [];
  const add = (part, local = h.local) => parts.push({ local, ...part });
  add({ shape: wrinkled(h.put(melted(3, [put(egg(9.5, 9, 8), [0, 0.5, -2]), limb([-7, 6, 1], [7, 6, 1], 3.2)])), 3), ...HIDE, light: 0.46 });
  // The throat.
  add({ shape: h.put(egg(7.2, 7, 3.4), [0, -0.5, 4.4]), ramp: 'red', light: 0.24, gain: 0.5, shine: 0.5, paint: (x, y) => (Math.hypot(x, y + 0.5) < 3.6 ? { light: 0 } : null) });
  // The three leaves of the jaw: one above, two below.
  for (const [i, round] of [0, 2.15, -2.15].entries()) {
    const leaf = h.hang([Math.sin(round) * -6.6, Math.cos(round) * 6.4 - 0.5, 3.4], [0, 0, round]).hang([0, 0, 0], [0.5 - open * 1.35, 0, 0]);
    const wide = i ? 6 : 6.8;
    add({
      shape: leaf.put(both(put(egg(wide, 3.4, 11), [0, 0, 3]), box(20, 20, 12))), ...HIDE, light: 0.48,
      paint: (x, y, z) => (y < -0.7 ? { ...FLESH, light: Math.abs(x) < 0.7 ? 0.2 : 0.5 } : z > 10.4 ? { ramp: 'pink', light: 0.34 } : Math.abs(x) < 0.8 || noise(x * 0.4, z * 0.4, i * 5) > 0.3 ? { light: 0.22 } : null),
    }, leaf.local);
    const teeth = [];
    for (const s of [-1, 1]) {
      for (let k = 0; k < 4; k++) {
        const z = 2.6 + k * 2.9;
        const x = s * wide * Math.sqrt(Math.max(0.02, 1 - ((z - 3) / 11) ** 2)) * 0.9;
        teeth.push(limb([x, -0.4, z], [x * 0.86, -4.6 + (k % 2) * 1.2, z + 0.8], 1.15, 0.2));
      }
    }
    teeth.push(limb([0, -0.2, 13], [0, -4.4, 14], 1.4, 0.25));
    add({ shape: leaf.put(joined(teeth)), ...TOOTH }, leaf.local);
  }
  // Eyes, under a heavy brow.
  const eyes = [-1, 1].flatMap((s) => [[s * 5.4, 6.6, 4], [s * 8.4, 4.4, 2.2]]);
  add({ shape: joined(eyes.map((e) => h.put(ball(2.1), e))), ramp: 'brown', light: 0.1, gain: 0.3 });
  add({ shape: joined(eyes.map(([x, y, z]) => h.put(ball(1.25), [x * 1.06, y + 0.3, z + 1.5]))), ramp: 'gold', light: 0.85, glow: 0.9, weight: 3, ...(dead ? { ramp: 'brown', light: 0, glow: 0 } : {}) });
  add({ shape: joined([-1, 1].map((s) => h.put(box(4.4, 1.4, 2.6, 0.9), [s * 5, 9, 2.4], [0.2, s * 0.4, s * -0.3]))), ...SLATE });
  return parts;
}

// The whole figure as parts. All of `pose` is optional:
//   root    [at, turn] of the whole of it
//   hips    [at, turn] measured from standing
//   chest, head    turns; `out` how far the head is pushed forward, in units
//   feet    left and right, [x, y, z, tilt]
//   fists   left and right, [x, y, z], from the ground under it
//   open    how wide its jaw is, 0 to 1
function heavy({
  root = [[0, 0, 0], []], hips = [[0, 0, 0], []], chest = [0.75, 0, 0], head = [-0.6, 0, 0], out = 0,
  feet = [[8, 0, -11, 0], [-8, 0, -11, 0]], fists = [[17.5, 0, 9], [-17.5, 0, 9]], open = 0.12, gore = 0.05, dead = false,
} = {}) {
  const world = place(...root);
  const h = world.hang([hips[0][0], HIPS + hips[0][1], -9 + hips[0][2]], hips[1]);
  const c = h.hang([0, 2, 1], chest);
  const parts = [];
  const add = (part, local) => parts.push({ local, ...part });
  const bloody = (seed, much = gore) => stained(much, 'red', blood, (x, y, z) => (noise(x * 0.2 + seed, y * 0.2, z * 0.2) > 0.4 ? { ramp: 'brown', light: 0.3 } : null), seed);
  const wayOf = (p, v) => apart(p.to(v), p.to([0, 0, 0]));

  // Short back legs.
  for (const [side, [fx, fy, fz, tilt = 0]] of [[1, feet[0]], [-1, feet[1]]]) {
    const f = world.hang([fx, fy, fz], [tilt, side * 0.35, 0]);
    const { joint, end } = bend(h.to([side * 6.5, -2, 0]), f.to([0, 4, 0]), THIGH, SHIN, wayOf(h, [side * 0.7, 0, 1]));
    const g = f.hang(f.local(...end));
    add({ shape: wrinkled(melted(3, [limb(h.to([side * 6.5, -2, 0]), joint, 7, 5.4), limb(joint, end, 5.2, 4)]), side), ...HIDE, paint: bloody(side) }, world.local);
    add({ shape: g.put(melted(1.5, [put(egg(5.4, 3, 6), [0, -1.4, 2]), put(tube(4.2, 2, 1), [0, 0.6, 0])])), ...HIDE, light: 0.32 }, world.local);
    add({ shape: joined([-1, 0, 1].map((i) => g.put(egg(1.7, 1.5, 2), [i * 3.2, -2.2, 7.4 - Math.abs(i)]))), ...NAIL }, world.local);
  }

  // The trunk: a wedge from narrow hips up to huge shoulders.
  add({
    shape: wrinkled(melted(5, [h.put(egg(9.5, 8, 8)), c.put(egg(13, 11, 10.5), [0, 11, 0]), c.put(egg(8.5, 7, 7), [11, 16.5, 0]), c.put(egg(8.5, 7, 7), [-11, 16.5, 0])]), 1, 1.1), ...HIDE,
    paint: (x, y, z) => (z > 5.5 && Math.abs(x) < 8 ? { ramp: 'pink', light: Math.sin(y * 1.3) > 0.5 ? 0.24 : 0.42 } : bloody(4, gore * 1.5)(x, y, z)),
  }, c.local);
  // Slabs of slate over its back, overlapping downwards, and one on each shoulder.
  const slabs = [];
  for (let row = 0; row < 4; row++) {
    for (const s of row % 2 ? [-1, 1] : [-1, 0, 1]) {
      const x = s * (row % 2 ? 5 : 8.6);
      slabs.push(c.put(box(4.9, 4.4, 1.9, 1), [x, 19.5 - row * 5.6, -9.4 + Math.abs(x) * 0.36 + (row > 2 ? 1.2 : 0)], [0.42, x * -0.055, s * 0.12]));
    }
  }
  add({ shape: joined(slabs), ...SLATE, paint: (x, y, z) => (noise(x * 0.28, y * 0.28, z * 0.28) > 0.42 ? { ramp: 'olive', light: 0.32 } : null) }, c.local);
  add({
    shape: joined([-1, 1].flatMap((s) => [c.put(box(5.6, 2.4, 5.6, 1.4), [s * 14, 22, -1.5], [-0.3, 0, s * -0.5]), c.put(box(3.6, 2, 4.4, 1.2), [s * 19, 17.6, -1], [-0.2, 0, s * -1.05])])), ...SLATE, light: 0.38,
    paint: stained(gore * 1.1, 'red', blood, (x, y, z) => (noise(x * 0.28, y * 0.28, z * 0.28) > 0.42 ? { ramp: 'olive', light: 0.36 } : null), 3),
  }, c.local);

  // Arms like pillars, down to the knuckles.
  fists.forEach(([x, y, z], i) => {
    const side = i ? -1 : 1;
    const from = c.to([side * 14, 16.5, 1]);
    const { joint, end } = bend(from, world.to([x, y + 5.4, z]), UPPER, FORE, wayOf(h, [side * 1, 0.1, -0.35]));
    add({ shape: wrinkled(melted(3, [limb(from, joint, 6.6, 5), limb(joint, joint.map((v, k) => v + (end[k] - v) * 0.5), 5, 6.4), limb(joint, end, 5, 5.2)]), side * 4), ...HIDE, paint: bloody(side * 7) }, world.local);
    add({ shape: melted(1.4, [put(egg(6.2, 5, 5.4), end), ...[-1, 0, 1].map((k) => put(ball(2.6), [end[0] + k * 3.7, end[1] - 2.2, end[2] + 4]))]), ...HIDE, light: 0.32 }, world.local);
    add({ shape: joined([-1, 0, 1].map((k) => put(egg(1.7, 1.3, 1.2), [end[0] + k * 3.7, end[1] - 1.2, end[2] + 6.2]))), ...NAIL, light: 0.42 }, world.local);
    // An iron cuff on its right wrist.
    if (i) add({ shape: limb(joint.map((v, k) => v + (end[k] - v) * 0.72), joint.map((v, k) => v + (end[k] - v) * 0.86), 6.5), ...IRON }, world.local);
  });

  // Neck, collar, chain and head.
  const n = c.hang([0, 14.5, 9.5 + out], head);
  add({ shape: wrinkled(limb(c.to([0, 13, 3]), n.to([0, 0, 0]), 9, 8), 6), ...HIDE, light: 0.34 }, c.local);
  add({ shape: n.put(ring(9.8, 1.9), [0, 0, -4], [Math.PI / 2, 0, 0]), ...IRON, paint: (x, y) => (Math.sin(Math.atan2(y, x) * 8) > 0.72 ? { light: 0.5 } : null) }, n.local);
  add({ shape: joined([0, 1, 2, 3].map((i) => put(i % 2 ? egg(1, 1.9, 1.7) : egg(1.7, 1.9, 1), n.to([-9.5, -6, -2]).map((v, k) => v + [-0.4 * i, -3 * i, 0.4 * i][k])))), ...IRON, light: 0.3 }, n.local);
  parts.push(...maw(n.hang([0, 0, 2.5]), open, dead));
  return parts;
}

function walk(n) {
  const s = stride(n, { step: 6.5, lift: 4.5 });
  const lift = [[0, 1.6], [4.5, 0], [1.6, 0], [0, 4.5]][n];
  return heavy({
    hips: [[s.sway * 1.6, -s.drop * 0.8, 0], [0, -s.swing * 0.2, s.sway * -0.07]],
    chest: [0.75, s.swing * 0.26, s.sway * 0.08],
    head: [-0.6, -s.swing * 0.16, s.sway * 0.06],
    feet: [[8, s.left[1], s.left[0] - 11, s.left[2]], [-8, s.right[1], s.right[0] - 11, s.right[2]]],
    fists: [[15.8, lift[0], 9 - s.swing * 7], [-15.8, lift[1], 9 + s.swing * 7]],
    open: [0.2, 0.34, 0.2, 0.34][n],
  });
}

const attack = [
  // Reared up, one fist off the ground, the jaw starting to part.
  () => heavy({ hips: [[0, -1.4, 1], [-0.1, 0, 0]], chest: [0.26, 0.12, 0], head: [-0.42, 0, 0.1], open: 0.5, fists: [[21, 9, 11], [-20, 4, 10]] }),
  // The bite: down on both fists, the head shot forward, as wide as it goes.
  () => heavy({ hips: [[0, -1, 5], [0.05, 0, 0]], chest: [0.86, 0, 0], head: [-0.84, 0, 0], out: 6, open: 1, fists: [[18, 0, 13], [-18, 0, 13]] }),
  () => heavy({ hips: [[0, -2, 4], [0, 0, 0]], chest: [0.94, -0.12, 0], head: [-0.62, 0.1, -0.16], out: 3, open: 0.3, fists: [[17, 0, 12], [-17, 0, 12]], gore: 0.1 }),
];

const hurt = () => [
  ...heavy({ hips: [[2, -4, -2], [-0.1, 0.2, 0.1]], chest: [0.4, 0.4, 0.2], head: [-0.5, -0.7, 0.3], open: 0.62, fists: [[22, 0, 3], [-19, 11, 12]], gore: 0.2 }),
  spray([-4, 38, 14], 10, 150, 0.08, 6, { size: 1.3, up: 0.3 }),
];

const die = [
  () => [
    ...heavy({ hips: [[2, -4.4, -3], [-0.2, 0.15, 0.1]], chest: [0.2, 0.2, 0.16], head: [-0.7, -0.2, 0.3], open: 0.85, fists: [[24, 12, 3], [-24, 17, 6]], gore: 0.3 }),
    spray([0, 38, 14], 17, 180, 0.08, 7, { size: 1.6, up: 0.3 }),
  ],
  () => [
    ...heavy({ root: [[0, 0, 0], [0, 0.15, -0.14]], hips: [[0, -7, 0], [0, 0, -0.1]], chest: [0.55, 0.1, -0.14], head: [-0.5, 0, -0.4], open: 0.7, fists: [[21, 0, 8], [-23, 5, 7]], gore: 0.36 }),
    spray([3, 32, 14], 12, 130, 0.13, 13, { size: 1.5, up: 0.2 }),
    pool(18, 10, 2),
  ],
  () => [
    ...sunk(heavy({ hips: [[0, -9, 0], [0.1, 0, -0.1]], chest: [1.05, 0, -0.16], head: [-0.7, 0, -0.5], open: 0.6, fists: [[25, 0, 8], [-24, 0, 11]], feet: [[12, 0, -9, 0], [-12, 0, -9, 0]], gore: 0.4 }), 0.82),
    pool(27, 15, 4),
  ],
  () => [
    ...sunk(heavy({ hips: [[0, -11, 0], [0.2, 0, -0.12]], chest: [1.25, 0, -0.2], head: [-0.75, 0.2, -0.8], open: 0.5, fists: [[30, -2, 6], [-30, -2, 12]], feet: [[15, 0, -8, 0], [-15, 0, -8, 0]], gore: 0.44, dead: true }), 0.56),
    pool(35, 19, 5),
  ],
  () => [
    ...sunk(heavy({ hips: [[0, -12, 0], [0.25, 0, -0.12]], chest: [1.35, 0, -0.2], head: [-0.8, 0.25, -0.95], open: 0.66, fists: [[33, -3, 6], [-32, -3, 13]], feet: [[17, 0, -8, 0], [-17, 0, -8, 0]], gore: 0.5, dead: true }), 0.36),
    pool(40, 23, 5),
  ],
];

const TURNS = [0, 1, 2, 3, 4];
const LOW = { from: 0.3 };
export const sprites = [
  ...[0, 1, 2, 3].flatMap((n) => TURNS.map((turn) => [`bull-walk-${n}-${turn}`, () => shot(walk(n), { turn, scale: SIZE, steps: 8 })])),
  ...attack.flatMap((make, n) => TURNS.map((turn) => [`bull-attack-${n}-${turn}`, () => shot(make(), { turn, scale: SIZE, steps: 8 })])),
  ...TURNS.map((turn) => [`bull-hurt-0-${turn}`, () => shot(hurt(), { turn, scale: SIZE, steps: 8 })]),
  ...die.map((make, n) => [`bull-die-${n}`, () => shot(make(), { scale: SIZE, steps: 8, ...(n > 1 ? LOW : {}) })]),
];
