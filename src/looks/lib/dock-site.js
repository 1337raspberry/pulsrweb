// The dock of scene/launchbay.js, set out in ordinary code: its measurements, the pieces its
// walls, far end and roof are built from, where its lamps are, and how much of each lamp
// every place in it can see past the machine and the ironwork. The walls are made of bays,
// one like another but for their fittings: great slabs first, then boxes and beams on them,
// then pipes, rails and ladders at the size of a person, which is what tells how large the
// rest is. A unit is about a metre. Nothing here draws or needs three.js.
import { GRIPS, NECK, PAINT as P, giantPart } from './dock-giant.js';
import { createKit, gridOf, mirrored, shifted } from './dock-kit.js';

// The dock: its walls stand `wall` to either side, the quays along them reach in to `basin`,
// and it runs from `near`, behind the camera, to `far`. The roof is at `roof`. A bay is `bay`
// long; bay 0 has its middle at `first`, and the next ones follow away from the camera.
export const DOCK = { wall: 18.4, basin: 14.6, near: 27.5, far: -63.5, roof: 41, bay: 7, first: 3 };
// The bays there are, by number, and how many of them carry rams, from bay 0 on: the rest
// stand to either side of the machine.
export const BAYS = { from: -3, to: 9, rams: 7 };
export const bayZ = (n) => DOCK.first - n * DOCK.bay;
// Where the machine stands.
export const GIANT_Z = -47.5;
// The walks: the quay, and the upper walk, each as `[height, how far it reaches in]`.
export const QUAY = 2.4;
export const WALK = { y: 14.2, x: 15.3 };
// The meters. On the fin between two bays a strip of lamps runs from `low` to `high`; on the
// far wall `count` columns of them do.
export const FIN = { low: 4.2, high: 33, from: 16.1, to: 17.3 };
export const WALLMETER = { count: 24, step: 1.42, wide: 0.92, low: 15, high: 38.4 };
// A lamp in a meter is this tall with its gap.
export const SEGMENT = 0.62;
// A ram's axis: its height over the coolant, and how far in its barrel ends; how far its
// rod runs out of that. The smaller pair over the upper walk is the same at another size.
export const RAM = { y: 8.6, out: 14.2, travel: 4.6 };
export const SMALL_RAM = { y: 19.4, out: 15.4, travel: 3, apart: 1.5, size: 0.52 };

// Where several bands are loud together the coolant would stand up in a flat-topped slab: it
// is broken into crests, each `[across, back, how fast, share]`, a wave of that many radians
// a world unit across the dock and along it. They only ever add to its height, by `CREST`
// of it at the most.
export const CREST = 0.24;
export const CRESTS = [[3.3, 0.5, 0.9, 0.6], [5.7, -0.8, -1.3, 0.4]];
// How much higher the coolant stands at the world point `x`, `z`, `seconds` in, as a share of
// what the music alone makes it, 1 or more.
export const crestedAt = (x, z, seconds) => {
  let sum = 0;
  for (const [across, back, fast, share] of CRESTS) sum += Math.sin(x * across + z * back + seconds * fast) * share;
  return 1 + CREST * (0.5 + sum / 2);
};

// ---- the pieces ------------------------------------------------------------------------

// A handrail from z0 to z1 at `x`, standing on `y`.
function rail(kit, x, y, z0, z1, { every = 1.75, high = 1.05 } = {}) {
  const { rod, box } = kit;
  const count = Math.max(Math.round(Math.abs(z1 - z0) / every), 1);
  for (let i = 0; i <= count; i++) rod([x, y, z0 + ((z1 - z0) * i) / count], [x, y + high, z0 + ((z1 - z0) * i) / count], 0.035, { paint: P.caution, sides: 5 });
  for (const h of [high, high * 0.55]) rod([x, y + h, z0], [x, y + h, z1], 0.035, { paint: P.caution, sides: 5 });
  box([x - 0.03, y, Math.min(z0, z1)], [x + 0.03, y + 0.16, Math.max(z0, z1)], { paint: P.caution, bevel: 0.01 });
}

// A ladder up the wall at `x`, `z`, its rungs along z.
function ladder(kit, x, z, from, to, caged = false) {
  const { rod, pipe } = kit;
  for (const side of [-0.26, 0.26]) rod([x, from, z + side], [x, to, z + side], 0.04, { paint: P.caution, sides: 5 });
  for (let y = from + 0.3; y < to; y += 0.36) rod([x, y, z - 0.26], [x, y, z + 0.26], 0.025, { paint: P.steel, sides: 4 });
  if (!caged) return;
  for (let y = from + 2.4; y < to; y += 1.1) pipe(Array.from({ length: 7 }, (_, i) => [x - Math.sin((i / 6) * Math.PI) * 0.62, y, z - Math.cos((i / 6) * Math.PI) * 0.4]), 0.028, { paint: P.caution, sides: 4 });
}

// A bay of the right-hand wall, its middle at z = 0, facing in along -x. `kind` picks its
// fittings; one with rams has their barrels. The left-hand wall is the mirror image.
function bay(kit, kind) {
  const { solid, box, turnedOn, rod, pipe, hung, random } = kit;
  const W = DOCK.wall;
  const half = DOCK.bay / 2;
  const rams = kind !== 'plain';
  // The wall behind everything, in slabs that step in and out.
  const steps = [[-3, 6.2, 0], [6.3, 12.6, 0.3], [12.7, 22.3, 0], [22.4, 30.4, 0.55], [30.5, 41.5, 0.1]];
  for (const [low, high, out] of steps) box([W - out, low, -half + 0.05], [W + 1.5, high, half - 0.05], { paint: P.slab, panel: 2.6, bevel: 0.12 });
  // The fin at the bay's near end, with the strip of lamps set in the face the camera sees.
  const fin = half - 0.42;
  box([W - 2.7, -3, fin - 0.42], [W + 0.6, 41, fin + 0.3], { paint: P.steel, panel: 1.9, bevel: 0.12 });
  box([FIN.from - 0.24, FIN.low - 0.3, fin + 0.26], [FIN.to + 0.24, FIN.high + 0.3, fin + 0.44], { paint: P.frame, bevel: 0.05 });
  box([FIN.from, FIN.low, fin + 0.36], [FIN.to, FIN.high, fin + 0.5], { paint: P.meter, bevel: 0.02, rim: 0.04 });
  // Its flange, and gussets where the walks meet it.
  box([W - 3.0, -3, fin - 0.7], [W - 2.62, 41, fin + 0.56], { paint: P.steel, panel: 2.4, bevel: 0.08 });
  for (const y of [QUAY + 0.1, WALK.y - 1.7, 24.6, 34]) solid([[W - 2.6, y, fin - 0.4], [W - 0.2, y, fin - 0.4], [W - 0.2, y + 1.5, fin - 0.4], [W - 2.6, y, fin - 0.62], [W - 0.2, y, fin - 0.62], [W - 0.2, y + 1.5, fin - 0.62]], { paint: P.steel, bevel: 0.03 });

  if (rams) {
    // The ram's house: a cradle on the quay, the block, and the barrel with its gland.
    solid([[W - 2.4, QUAY, -1.9], [W, QUAY, -1.9], [W - 1.9, 6.6, -1.7], [W, 6.6, -1.7], [W - 2.4, QUAY, 1.9], [W, QUAY, 1.9], [W - 1.9, 6.6, 1.7], [W, 6.6, 1.7]], { paint: P.steel, panel: 1.2, bevel: 0.12 });
    solid([[W - 2.2, 6.5, -2.1], [W - 2.2, 10.8, -2.1], [W, 6.2, -2.1], [W, 11.2, -2.1], [W - 2.2, 6.5, 2.1], [W - 2.2, 10.8, 2.1], [W, 6.2, 2.1], [W, 11.2, 2.1], [W - 2.75, 7.2, -1.5], [W - 2.75, 10.1, -1.5], [W - 2.75, 7.2, 1.5], [W - 2.75, 10.1, 1.5]], { paint: P.armour, panel: 1.5, bevel: 0.13 });
    turnedOn([W - 2.6, RAM.y, 0], [-1, 0, 0], [[0, 1.42], [0.2, 1.42], [0.28, 1.25], [0.9, 1.25], [0.95, 1.36], [1.15, 1.36], [1.2, 1.25], [1.35, 1.25], [1.4, 1.4], [1.62, 1.4], [1.7, 1.28], [1.7, 0.66], [1.3, 0.62]], { paint: P.trim, sides: 30 });
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      rod([W - 2.7, RAM.y + Math.sin(a) * 1.33, Math.cos(a) * 1.33], [W - 4.26, RAM.y + Math.sin(a) * 1.33, Math.cos(a) * 1.33], 0.055, { paint: P.chrome, sides: 5 });
    }
    // The feed: two hoses into the top of the barrel, and the valves on the block.
    for (const z of [-0.75, 0.75]) pipe([[W - 0.6, 12.6, z * 1.8], [W - 1.2, 12.7, z * 1.7], [W - 2.4, 12.2, z * 1.2], [W - 3.1, 11, z * 0.8], [W - 3.3, 9.9, z * 0.7]], 0.14, { paint: P.rubber });
    for (const z of [-1.3, 0, 1.3]) {
      turnedOn([W - 1.3, 10.9, z], [0, 1, 0], [[0, 0.3], [0.5, 0.3], [0.55, 0.2], [0.8, 0.2]], { paint: P.trim, sides: 12 });
      turnedOn([W - 1.3, 11.72, z], [0, 1, 0], [[0, 0.44], [0.08, 0.44], [0.12, 0.36]], { paint: P.caution, sides: 14 });
    }
    // The small pair over the upper walk.
    for (const z of [-SMALL_RAM.apart, SMALL_RAM.apart]) {
      box([W - 1.6, SMALL_RAM.y - 1.1, z - 1.05], [W, SMALL_RAM.y + 1.1, z + 1.05], { paint: P.steel, panel: 0.9, bevel: 0.1 });
      turnedOn([W - 1.5, SMALL_RAM.y, z], [-1, 0, 0], [[0, 0.74], [0.12, 0.74], [0.18, 0.62], [1.2, 0.62], [1.25, 0.72], [1.45, 0.72], [1.5, 0.62], [1.5, 0.34]], { paint: P.trim, sides: 20 });
    }
  } else {
    // Buttresses that hold the wall by the machine.
    for (const [low, high, out] of [[5, 12.4, 1.5], [14, 21.6, 1.1], [23, 29.6, 1.9]]) solid([[W, low, -2.6], [W - out, low + 0.9, -1.9], [W - out, high - 0.9, -1.9], [W, high, -2.6], [W, low, 1.9], [W - out, low + 0.9, 1.3], [W - out, high - 0.9, 1.3], [W, high, 1.9]], { paint: low > 20 ? P.steel : P.armour, panel: 1.7, bevel: 0.14 });
  }

  // The quay: a wall down into the coolant, its deck, and the kerb the guide lamps are set in.
  const deep = rams ? DOCK.basin : DOCK.basin + 2.2;
  box([deep, -4, -half], [W, QUAY - 0.25, half], { paint: P.slab, panel: 2.2, bevel: 0.08 });
  box([deep - 0.12, QUAY - 0.28, -half], [W, QUAY, half], { paint: P.steel, panel: 1.2, bevel: 0.05 });
  box([deep - 0.2, QUAY - 0.62, -half], [deep + 0.05, QUAY - 0.2, half], { paint: P.steel, bevel: 0.03 });
  for (const z of [-2.63, -0.88, 0.88, 2.63]) {
    turnedOn([deep - 0.16, 1.35, z], [-1, 0, 0], [[0, 0.24], [0.12, 0.24], [0.16, 0.18]], { paint: P.frame, sides: 10 });
    turnedOn([deep - 0.3, 1.35, z], [-1, 0, 0], [[0, 0.18], [0.1, 0]], { paint: P.bulb, glow: 2, sides: 10 });
  }
  if (rams) rail(kit, deep + 0.12, QUAY, -half, half);
  // Fenders, and a ladder down into the coolant.
  for (const z of [-1.75, 1.75]) box([deep - 0.34, -3, z - 0.22], [deep, 1.0, z + 0.22], { paint: P.rubber, bevel: 0.08 });
  if (kind === 'b') ladder(kit, deep - 0.3, 0, -2, QUAY + 1);

  // The upper walk on its brackets, with the pipes that run under it.
  if (rams) {
    box([WALK.x, WALK.y - 0.22, -half], [W, WALK.y, half], { paint: P.steel, panel: 1.2, bevel: 0.05 });
    box([WALK.x - 0.06, WALK.y - 0.5, -half], [WALK.x + 0.1, WALK.y + 0.02, half], { paint: P.steel, bevel: 0.03 });
    rail(kit, WALK.x + 0.06, WALK.y, -half, half);
    for (const z of [-2.4, 0, 2.4]) solid([[WALK.x + 0.3, WALK.y - 0.24, z - 0.09], [W, WALK.y - 0.24, z - 0.09], [W, WALK.y - 1.6, z - 0.09], [WALK.x + 0.3, WALK.y - 0.24, z + 0.09], [W, WALK.y - 0.24, z + 0.09], [W, WALK.y - 1.6, z + 0.09]], { paint: P.steel, bevel: 0.02 });
    for (const [x, y, r, paint] of [[W - 0.55, 12.95, 0.2, P.bone], [W - 1.05, 13.25, 0.14, P.trim], [W - 1.45, 13.4, 0.1, P.steel]]) rod([x, y, -half], [x, y, half], r, { paint, sides: 10 });
    // Small lamps in cages along its underside, that light the quay.
    for (const z of [-1.9, 1.9]) {
      turnedOn([WALK.x + 1.0, WALK.y - 0.25, z], [0, -1, 0], [[0, 0.2], [0.12, 0.2], [0.14, 0.13]], { paint: P.frame, sides: 10 });
      turnedOn([WALK.x + 1.0, WALK.y - 0.38, z], [0, -1, 0], [[0, 0.13], [0.22, 0.11], [0.28, 0]], { paint: P.bulb, sides: 8 });
    }
  }
  // Pipes up the wall, a drum of switchgear, boxes, and a grille.
  const s = kind === 'b' ? -1 : 1;
  for (const [i, r] of [0.22, 0.16, 0.16, 0.1].entries()) {
    const z = s * (-2.7 + i * 0.48);
    rod([W - 0.7, 14.3, z], [W - 0.7, 30.5, z], r, { paint: [P.bone, P.steel, P.armour, P.trim][i], sides: 10 });
    for (const y of [16.2, 23.6, 28.8]) box([W - 0.98, y, z - r - 0.05], [W - 0.3, y + 0.18, z + r + 0.05], { paint: P.frame, bevel: 0.02 });
  }
  if (kind === 'a') {
    box([W - 1.3, 23, -0.4], [W, 26.4, 2.3], { paint: P.steel, panel: 0.8, bevel: 0.1 });
    box([W - 1.38, 25.2, 0], [W - 1.2, 26, 1.9], { paint: P.caution, glow: 1, bevel: 0.04 });
    ladder(kit, W - 0.5, 2.6, WALK.y, 31, true);
  } else if (kind === 'b') {
    turnedOn([W - 1.1, 23, 0.4], [0, 1, 0], [[0, 0.7], [0.15, 0.95], [3.6, 0.95], [3.75, 0.7]], { paint: P.bone, sides: 20 });
    turnedOn([W - 1.1, 24, 0.4], [0, 1, 0], [[0, 1.02], [0.2, 1.02]], { paint: P.caution, sides: 20 });
    box([W - 0.9, 27.2, -1], [W, 29.4, 1.6], { paint: P.steel, panel: 0.6, bevel: 0.08 });
    // A stair from the quay to the upper walk.
    for (let i = 0; i < 17; i++) box([W - 3.0, QUAY + 0.55 + i * 0.67, 2.75 - i * 0.29], [W - 2.35, QUAY + 0.62 + i * 0.67, 3.05 - i * 0.29], { paint: P.steel, bevel: 0.015 });
    for (const x of [W - 3.04, W - 2.31]) {
      rod([x, QUAY, 3.2], [x, WALK.y, -1.9], 0.075, { paint: P.caution, sides: 5 });
      rod([x, QUAY + 1, 3.2], [x, WALK.y + 1, -1.9], 0.035, { paint: P.caution, sides: 5 });
    }
  } else {
    for (let i = 0; i < 7; i++) solid([[W - 0.9, 23.4 + i * 0.85, -1.9], [W - 0.9, 23.4 + i * 0.85, 2.2], [W - 0.5, 24.05 + i * 0.85, -1.9], [W - 0.5, 24.05 + i * 0.85, 2.2], [W - 0.86, 23.3 + i * 0.85, -1.9], [W - 0.86, 23.3 + i * 0.85, 2.2]], { paint: P.steel, bevel: 0.02 });
    box([W - 1.05, 23, -2.2], [W, 23.3, 2.5], { paint: P.trim, bevel: 0.05 });
    box([W - 1.05, 29.4, -2.2], [W, 29.7, 2.5], { paint: P.trim, bevel: 0.05 });
  }
  // Small boxes with their conduits, a few to a bay.
  for (let i = 0; i < 6; i++) {
    const z = -2.4 + random() * 4.6;
    const y = [3.4, 15.4, 16.6, 21.2, 31.4, 33][i] + random() * 0.6;
    const [w, h] = [0.3 + random() * 0.35, 0.45 + random() * 0.5];
    box([W - 0.55 - random() * 0.4, y, z - w], [W, y + h * 2, z + w], { paint: [P.steel, P.bone, P.trim][Math.floor(random() * 3)], panel: 0.5, bevel: 0.05 });
    rod([W - 0.35, y + h * 2, z], [W - 0.35, y + h * 2 + 2 + random() * 2, z], 0.05, { paint: P.steel, sides: 5 });
  }
  // The crane's rail and what holds it, and looms slung from fin to fin.
  box([W - 2.9, 34.6, -half], [W - 2.0, 35, half], { paint: P.steel, bevel: 0.05 });
  box([W - 2.6, 33.9, -half], [W - 2.3, 34.6, half], { paint: P.steel, bevel: 0.03 });
  box([W - 2.75, 35, -half], [W - 2.15, 35.2, half], { paint: P.caution, bevel: 0.03 });
  for (let i = 0; i < 4; i++) hung([W - 2.4 + i * 0.22, 31.6 - i * 0.5, half - 0.6], [W - 2.4 + i * 0.22, 31.4 - i * 0.5, -half - 0.6], 1.1 + i * 0.35 + random() * 0.4, 0.07 + (i % 2) * 0.05, { paint: i === 2 ? P.trim : P.rubber, steps: 10, sides: 6 });
  // Two floodlamps on a bracket, turned down the dock at the machine.
  if (rams) {
    for (const y of [29.2, 30.7]) {
      rod([W - 2.4, y, half - 0.8], [W - 3.4, y, half - 1.2], 0.09, { paint: P.steel, sides: 6 });
      const way = [-0.42, -0.36, -0.83];
      turnedOn([W - 3.5, y + 0.1, half - 1.0], way, [[0, 0.3], [0.3, 0.5], [0.8, 0.62], [0.9, 0.62], [0.9, 0.55]], { paint: P.frame, sides: 16 });
      turnedOn([W - 3.5 + way[0] * 0.8, y + 0.1 + way[1] * 0.8, half - 1.0 + way[2] * 0.8], way, [[0, 0.55], [0.06, 0]], { paint: P.bulb, sides: 14, glow: 1 });
    }
  }
}

// The far wall: the columns of lamps between ribs, a walk across the foot of them, and the
// gantry that stands behind the machine.
function end(kit) {
  const { solid, box, rod, turnedOn, hung, within } = kit;
  const z = DOCK.far;
  const W = DOCK.wall;
  box([-W, -4, z - 1.5], [W, 6.2, z], { paint: P.slab, panel: 2.6, bevel: 0.1 });
  box([-W, 6.3, z - 1.5], [W, 41, z - 0.5], { paint: P.slab, panel: 2.6, bevel: 0.1 });
  const { count, step, wide, low, high } = WALLMETER;
  for (let i = 0; i < count; i++) {
    const x = (i - (count - 1) / 2) * step;
    box([x - wide / 2, low, z - 0.6], [x + wide / 2, high, z - 0.3], { paint: P.meter, bevel: 0.02, rim: 0.04 });
  }
  for (let i = 0; i <= count; i++) {
    const x = (i - count / 2) * step;
    const main = i % 4 === 0;
    box([x - (main ? 0.24 : 0.15), 6.2, z - 0.6], [x + (main ? 0.24 : 0.15), 41, z + (main ? 0.55 : 0.02)], { paint: P.steel, panel: main ? 1.6 : 0, bevel: 0.05 });
  }
  for (const y of [14.4, 22.6, 30.8]) box([-W, y, z - 0.6], [W, y + 0.4, z + 0.3], { paint: P.steel, panel: 1.6, bevel: 0.06 });
  box([-W, high + 0.3, z - 0.6], [W, 41, z + 0.5], { paint: P.steel, panel: 1.9, bevel: 0.1 });
  const both = (build) => {
    build();
    within(mirrored, build);
  };
  both(() => {
    // The gantry's legs and braces.
    box([8.2, -4, -57.2], [9.6, 26, -55.8], { paint: P.steel, panel: 1.6, bevel: 0.1 });
    box([0, 21.4, -57.2], [9.6, 22.8, -55.6], { paint: P.armour, panel: 1.8, bevel: 0.1 });
    for (let i = 0; i < 4; i++) rod([8.9, 3 + i * 5, -56.5], [15.6, 7.6 + i * 5, -58.5], 0.18, { paint: P.steel, sides: 6 });
    box([15.2, -4, -59.2], [16.4, 30, -58], { paint: P.steel, panel: 1.6, bevel: 0.1 });
    for (const y of [9.6, 25.4]) box([8, y, -59], [16.4, y + 0.24, -55.4], { paint: P.steel, panel: 1.2, bevel: 0.04 });
    for (const y of [9.84, 25.64]) {
      for (const h of [0.55, 1.05]) rod([8, y + h, -55.5], [16.4, y + h, -55.5], 0.035, { paint: P.caution, sides: 5 });
      for (let i = 0; i <= 5; i++) rod([8 + i * 1.68, y, -55.5], [8 + i * 1.68, y + 1.05, -55.5], 0.035, { paint: P.caution, sides: 5 });
    }
  });
}

// A length of the roof over one bay: a truss from wall to wall and the deck over it, with
// the lamps' trays and, over one bay, the crane.
function roof(kit, crane) {
  const { box, rod, turnedOn, hung } = kit;
  const W = DOCK.wall;
  box([-W - 1, 41, -DOCK.bay / 2], [W + 1, 42.5, DOCK.bay / 2], { paint: P.slab, panel: 2.6, bevel: 0.05 });
  for (const y of [37.6, 40.4]) box([-W, y, -0.35], [W, y + 0.5, 0.35], { paint: P.steel, panel: 1.8, bevel: 0.05 });
  for (let i = 0; i < 12; i++) {
    const x = -W + ((i + 0.5) / 12) * W * 2;
    const to = x + (i % 2 ? 1 : -1) * (W / 12);
    rod([x, 38, 0], [to, 40.5, 0], 0.13, { paint: P.steel, sides: 5 });
    rod([x, 38, 0], [x * 2 - to, 40.5, 0], 0.13, { paint: P.steel, sides: 5 });
  }
  for (const x of [-6, 6]) {
    box([x - 0.6, 37.2, -DOCK.bay / 2], [x + 0.6, 37.5, DOCK.bay / 2], { paint: P.steel, bevel: 0.05 });
    for (const off of [-0.35, 0, 0.35]) rod([x + off, 37.6, -DOCK.bay / 2], [x + off, 37.6, DOCK.bay / 2], 0.13, { paint: P.rubber, sides: 5 });
  }
  if (!crane) return;
  for (const z of [-1.5, 1.5]) box([-W + 2, 35.2, z - 0.5], [W - 2, 36.8, z + 0.5], { paint: P.caution, glow: 1, panel: 0, bevel: 0.1 });
  box([5.4, 34.2, -2.3], [9, 36.4, 2.3], { paint: P.armour, panel: 1.1, bevel: 0.12 });
  for (const [x, z] of [[6.6, -0.4], [6.6, 0.4], [7.8, -0.4], [7.8, 0.4]]) rod([x, 34.4, z], [7.2 + (x - 7.2) * 0.6, 28.4, z], 0.045, { paint: P.chrome, sides: 5 });
  box([6.6, 27.3, -0.6], [7.8, 28.6, 0.6], { paint: P.caution, bevel: 0.1 });
  turnedOn([7.2, 27.3, 0], [0, -1, 0], [[0, 0.3], [0.4, 0.3], [0.5, 0.16], [0.9, 0.16]], { paint: P.chrome, sides: 12 });
  hung([-9, 36.4, 0], [5.4, 35.4, 0], 2.6, 0.09, { paint: P.rubber, steps: 16, sides: 6 });
}

// The moving part of a ram, from where its barrel ends (the origin) in along -x: the rod,
// long enough to reach back into the barrel when it is out, and the head it pushes with.
function ram(kit) {
  const { box, solid, turnedOn } = kit;
  turnedOn([RAM.travel + 0.6, 0, 0], [-1, 0, 0], [[0, 0.62], [RAM.travel + 0.7, 0.62]], { paint: P.chrome, sides: 30 });
  turnedOn([0, 0, 0], [-1, 0, 0], [[0, 0.62], [0.06, 0.95], [0.4, 0.95], [0.46, 0.8]], { paint: P.trim, sides: 26 });
  solid([[-0.4, 1.0, 1.35], [-0.4, 1.35, 1.0], [-0.4, 1.35, -1.0], [-0.4, 1.0, -1.35], [-0.4, -1.0, -1.35], [-0.4, -1.35, -1.0], [-0.4, -1.35, 1.0], [-0.4, -1.0, 1.35], [-0.85, 1.1, 1.5], [-0.85, 1.5, 1.1], [-0.85, 1.5, -1.1], [-0.85, 1.1, -1.5], [-0.85, -1.1, -1.5], [-0.85, -1.5, -1.1], [-0.85, -1.5, 1.1], [-0.85, -1.1, 1.5]], { paint: P.armour, panel: 0, bevel: 0.07 });
  box([-1.15, -1.15, -1.15], [-0.84, 1.15, 1.15], { paint: P.rubber, bevel: 0.1 });
}

// A person, standing at the origin and facing -x, about seven and a half heads tall: boots,
// overalls, a jacket and a helmet. `pose` is how they stand: 'waits' with a hand on the rail,
// 'looks' up with hands on hips, 'walks', or 'points' at what is going on.
const POSES = {
  waits: { legs: [0.02, -0.02], arms: [[[-0.1, 1.18, 0.25], [-0.36, 1.08, 0.18]], [[0.02, 1.13, 0.24], [-0.04, 0.88, 0.2]]], leans: -0.06, nods: 0 },
  looks: { legs: [0.05, -0.05], arms: [[[0.1, 1.17, 0.33], [-0.04, 0.99, 0.18]], [[0.1, 1.17, 0.33], [-0.04, 0.99, 0.18]]], leans: 0.03, nods: 0.05 },
  walks: { legs: [-0.2, 0.2], arms: [[[0.12, 1.16, 0.23], [0.1, 0.92, 0.22]], [[-0.1, 1.15, 0.23], [-0.24, 0.96, 0.2]]], leans: -0.05, nods: 0 },
  points: { legs: [0.04, -0.06], arms: [[[-0.24, 1.36, 0.25], [-0.5, 1.5, 0.24]], [[0.03, 1.14, 0.24], [-0.02, 0.88, 0.22]]], leans: 0, nods: 0.03 },
};
function person(kit, pose) {
  const { solid, turnedOn, rod } = kit;
  const { legs, arms, leans, nods } = POSES[pose];
  [-1, 1].forEach((side, i) => {
    const foot = legs[i];
    const at = (x, y, z) => [x, y, z * side];
    solid([at(foot - 0.17, 0, 0.05), at(foot + 0.09, 0, 0.05), at(foot - 0.17, 0, 0.15), at(foot + 0.09, 0, 0.15), at(foot - 0.06, 0.12, 0.05), at(foot + 0.08, 0.12, 0.05), at(foot - 0.06, 0.12, 0.15), at(foot + 0.08, 0.12, 0.15)], { paint: P.rubber, bevel: 0.01 });
    rod(at(foot, 0.08, 0.1), at(foot * 0.35 - 0.04, 0.48, 0.1), 0.062, { paint: P.cloth, sides: 7 });
    rod(at(foot * 0.35 - 0.04, 0.46, 0.1), at(leans * 0.3, 0.9, 0.09), 0.082, { paint: P.cloth, sides: 7 });
    const [elbow, hand] = arms[i];
    const shoulder = at(leans, 1.4, 0.2);
    rod(shoulder, at(...elbow), 0.052, { paint: P.helmet, sides: 6 });
    rod(at(...elbow), at(...hand), 0.042, { paint: P.helmet, sides: 6 });
  });
  const l = leans;
  solid([[-0.1, 0.84, -0.14], [0.1, 0.84, -0.14], [-0.1, 0.84, 0.14], [0.1, 0.84, 0.14], [l - 0.12, 1.3, -0.2], [l + 0.11, 1.3, -0.2], [l - 0.12, 1.3, 0.2], [l + 0.11, 1.3, 0.2], [l - 0.07, 1.47, -0.12], [l + 0.08, 1.47, -0.12], [l - 0.07, 1.47, 0.12], [l + 0.08, 1.47, 0.12]], { paint: P.helmet, bevel: 0.02 });
  turnedOn([l, 1.45, 0], [nods, 1, 0], [[0, 0.05], [0.07, 0.055], [0.12, 0.085], [0.2, 0.09]], { paint: P.cloth, sides: 8 });
  turnedOn([l + nods * 0.2, 1.62, 0], [nods * 2, 1, 0], [[0, 0.13], [0.02, 0.118], [0.08, 0.105], [0.13, 0.065], [0.145, 0]], { paint: P.caution, sides: 10 });
}

// The bridge across the dock in front of the machine, at `y`.
export const BRIDGE = { y: 6.4, z: -37.6 };
function bridge(kit) {
  const { box, rod } = kit;
  const { y, z } = BRIDGE;
  const W = DOCK.basin + 0.4;
  box([-W, y - 0.2, z - 0.75], [W, y, z + 0.75], { paint: P.steel, panel: 1.2, bevel: 0.04 });
  for (const side of [-0.75, 0.75]) {
    box([-W, y - 0.62, z + side - 0.07], [W, y + 0.02, z + side + 0.07], { paint: P.caution, glow: 1, bevel: 0.03 });
    for (const h of [0.55, 1.05]) rod([-W, y + h, z + side], [W, y + h, z + side], 0.035, { paint: P.caution, sides: 5 });
    for (let i = 0; i <= 18; i++) rod([-W + (i / 18) * W * 2, y, z + side], [-W + (i / 18) * W * 2, y + 1.05, z + side], 0.035, { paint: P.caution, sides: 5 });
  }
  for (const side of [-1, 1]) {
    for (const off of [-0.6, 0.6]) box([side * W - 0.2, -3, z + off - 0.2], [side * W + 0.2, y - 0.1, z + off + 0.2], { paint: P.steel, bevel: 0.05 });
    // A desk with a lit face, where whoever minds the machine stands.
    box([side * 2.2 - 0.5, y, z - 0.62], [side * 2.2 + 0.5, y + 0.95, z - 0.3], { paint: P.bone, panel: 0.4, bevel: 0.05 });
  }
}

const BUILD = {
  a: [(kit) => bay(kit, 'a'), 101], b: [(kit) => bay(kit, 'b'), 211], c: [(kit) => bay(kit, 'c'), 307], plain: [(kit) => bay(kit, 'plain'), 401],
  end: [end, 53], roof: [(kit) => roof(kit, false), 61], crane: [(kit) => roof(kit, true), 61], ram: [ram, 71], ...Object.fromEntries(Object.keys(POSES).map((pose, i) => [pose, [(kit) => person(kit, pose), 83 + i]])), bridge: [bridge, 97],
};
const made = new Map();
// One of the dock's meshes, by name, worked out once, as `giantPart` gives the machine's. `left` gives a
// bay as it stands on the left-hand wall.
export function dockPart(name, left = false) {
  const key = left ? `${name}/left` : name;
  if (!made.has(key)) {
    const [build, seed] = BUILD[name];
    const kit = createKit(seed);
    if (left) kit.within(mirrored, () => build(kit));
    else build(kit);
    const shade = () => kit.shade({ cell: name === 'end' ? 0.45 : 0.28, reach: name === 'end' ? 2.6 : 2 });
    made.set(key, { key, arrays: kit.arrays(), solids: kit.solids, shade });
  }
  return made.get(key);
}

// Which bay stands where along a wall: `[name, number]` each.
export const wallBays = () => Array.from({ length: BAYS.to - BAYS.from + 1 }, (_, i) => {
  const n = BAYS.from + i;
  return [n >= BAYS.rams ? 'plain' : ['a', 'c', 'b'][((n % 3) + 3) % 3], n];
});
// The bays the roof's crane hangs over.
export const CRANE_BAY = 4;

// ---- the light -------------------------------------------------------------------------

// The lamps the dock is lit by, each a line of light from `at` up by `tall`: the far wall's
// meters in three groups, the walls' in two a side, the floodlamps, two pairs of them, and the
// lamp on the machine's chest.
export const LAMPS = [
  ...[-12, 0, 12].map((x) => ({ at: [x, 8, DOCK.far + 0.8], tall: 30 })),
  ...[-1, 1].flatMap((side) => [-9, -36].map((z) => ({ at: [side * 15.4, 5, z], tall: 26, long: 24 }))),
  ...[-6, -27].flatMap((z) => [-1, 1].map((side) => ({ at: [side * 14, 29.5, z], tall: 0.5 }))),
  { at: [0, 12.3, GIANT_Z + 7.4], tall: 0.1 },
];
export const FIRST = { far: 0, left: 3, right: 5, floods: 7, chest: 11 };
// The rows of the table of what sees what: a place for each lamp but the chest's, which has
// nothing in front of it, and in that lamp's place how open
// the air is about it.
export const SHARES = 12;
export const SIGHT = { from: [-18.8, -2, -65], to: [18.8, 42, 27], cell: 1.15 };

// Every solid of the dock where it stands, as it is with its moving parts drawn back.
export function standing() {
  const list = [];
  const take = (solids, x = 0, y = 0, z = 0) => {
    const move = shifted(x, y, z);
    for (const { planes, corners } of solids) list.push({ planes: planes.map(([a, b, c, off]) => [a, b, c, off + a * x + b * y + c * z]), corners: corners.map(move.point) });
  };
  for (const [name, n] of wallBays()) for (const left of [false, true]) take(dockPart(name, left).solids, 0, 0, bayZ(n));
  take(dockPart('end').solids);
  take(dockPart('bridge').solids);
  take(giantPart('torso').solids, 0, 0, GIANT_Z);
  take(giantPart('head').solids, 0, 0, GIANT_Z);
  return list;
}

// How much of each lamp every place in the dock sees, 0 to 255, `SHARES` numbers to a cell
// in four lots of four: a table for each lot, which a picture in three dimensions can hold.
export function sightLines(solids = standing()) {
  const { from, to, cell } = SIGHT;
  const grid = gridOf(solids, cell, from, to);
  const [w, h, d] = grid.count;
  const tables = Array.from({ length: SHARES / 4 }, () => new Uint8Array(w * h * d * 4));
  // The points a lamp is looked for at: a few along it.
  const spots = LAMPS.map(({ at, tall, long = 0 }) => {
    const ups = tall > 5 ? [0.12, 0.5, 0.88] : [0.5];
    const along = long ? [-0.35, 0.35] : [0];
    return ups.flatMap((u) => along.map((l) => [at[0], at[1] + tall * u, at[2] + l * long]));
  });
  const { cells } = grid;
  // Whether anything stands between two points, both in cells: walked from one to the other
  // a cell at a time, clear of the ends.
  const clear = (ax, ay, az, bx, by, bz) => {
    const [dx, dy, dz] = [bx - ax, by - ay, bz - az];
    const steps = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz)));
    for (let i = 1; i < steps - 1; i++) {
      const t = i / steps;
      const x = Math.floor(ax + dx * t);
      const y = Math.floor(ay + dy * t);
      const z = Math.floor(az + dz * t);
      if (x < 0 || y < 0 || z < 0 || x >= w || y >= h || z >= d) continue;
      if (cells[(z * h + y) * w + x]) return false;
    }
    return true;
  };
  const inCells = (p) => p.map((x, i) => (x - from[i]) / cell);
  const aims = spots.map((list) => list.map(inCells));
  const about = [];
  for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1]) if (x || y || z) about.push([x * 3.2, y * 3.2, z * 3.2]);
  for (let z = 0; z < d; z++) {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (z * h + y) * w + x;
        const [cx, cy, cz] = [x + 0.5, y + 0.5, z + 0.5];
        aims.forEach((list, lamp) => {
          if (lamp === FIRST.chest) return;
          let seen = 0;
          for (const [ax, ay, az] of list) if (clear(cx, cy, cz, ax, ay, az)) seen += 1;
          tables[lamp >> 2][i * 4 + (lamp & 3)] = Math.round((seen / list.length) * 255);
        });
        let open = 0;
        for (const [dx, dy, dz] of about) if (clear(cx, cy, cz, cx + dx, cy + dy, cz + dz)) open += 1;
        tables[2][i * 4 + 3] = Math.round((open / about.length) * 255);
      }
    }
  }
  // Inside something solid nothing is seen, which would darken the surfaces round it: such a
  // cell takes the mean of the open ones beside it.
  for (const table of tables) {
    const was = table.slice();
    for (let z = 0; z < d; z++) {
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = (z * h + y) * w + x;
          if (!cells[i]) continue;
          let count = 0;
          const sum = [0, 0, 0, 0];
          for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
            const [a, b, c] = [x + dx, y + dy, z + dz];
            if (a < 0 || b < 0 || c < 0 || a >= w || b >= h || c >= d) continue;
            const j = (c * h + b) * w + a;
            if (cells[j]) continue;
            count += 1;
            for (let k = 0; k < 4; k++) sum[k] += was[j * 4 + k];
          }
          if (count) for (let k = 0; k < 4; k++) table[i * 4 + k] = sum[k] / count;
        }
      }
    }
  }
  return { count: [w, h, d], tables };
}

export { GRIPS, NECK };
