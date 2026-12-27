// The machine that stands in the dock (see scene/launchbay.js): a giant in armour, held
// up to its chest in coolant, modelled piece by piece in ordinary code. A dark inner frame
// carries it, and plates stand off that with gaps between, each layered with a smaller one.
// The helmet is long, narrow and small for the body: a beak of a brow with the eyes far
// back in its shade, guards laid one over another down the cheeks, and three blades folded
// back from each temple like the plumes of a heron, one of them a spare that never got its
// paint. It faces along +z, its middle over x = 0 and the coolant's level at y = 0. Nothing
// here draws or needs three.js.
import { createKit, mirrored, turned } from './dock-kit.js';

// The paints a surface may have, by number (see dock-light.js for what each is).
export const PAINT = {
  steel: 0, slab: 1, armour: 2, trim: 3, frame: 4, caution: 5, chrome: 6, rubber: 7, meter: 8, eye: 9, bone: 10, lens: 11, vent: 12, bulb: 13, cloth: 14, helmet: 15,
};
const P = PAINT;

// Where the head turns on the neck.
export const NECK = [0, 17, -0.4];
// Where each clamp grips, and which way its arm runs back to what carries it: the
// shoulders, the arms and the helmet, left and right, in the order they let go.
export const GRIPS = [
  { at: [15.4, 5.0, 0.4], turn: 0, size: 1 }, { at: [-15.4, 5.0, 0.4], turn: 180, size: 1 },
  { at: [16.9, 17.2, -0.4], turn: 0, size: 1.15 }, { at: [-16.9, 17.2, -0.4], turn: 180, size: 1.15 },
  { at: [3.5, 20.7, -1.4], turn: 0, size: 0.66 }, { at: [-3.5, 20.7, -1.4], turn: 180, size: 0.66 },
];

// The lamp of the chest and the small lenses are told apart by `glow`: this one is a pilot
// lamp, lit a little even while the machine sleeps.
const PILOT = 3;

function torso(kit) {
  const { solid, box, slab, turnedOn, rod, pipe, hung, within } = kit;
  const both = (build) => {
    build(1);
    within(mirrored, () => build(-1));
  };

  // ---- the inner frame, seen wherever the plates part ------------------------------------

  solid([[-3.4, -4, 1.4], [3.4, -4, 1.4], [-6.4, 13.2, 1.8], [6.4, 13.2, 1.8], [-3.4, -4, -3.6], [3.4, -4, -3.6], [-6.4, 13.6, -3.8], [6.4, 13.6, -3.8]], { paint: P.frame, bevel: 0.15 });
  for (let i = 0; i < 6; i++) turnedOn([0, -3 + i * 0.95, 0.6], [0, 1, 0], [[0, 2.4], [0.2, 2.9], [0.6, 2.9], [0.8, 2.4]], { paint: P.rubber, sides: 28 });
  // The spine of the chest, a keel that runs down between the plates, with the lamp in it.
  slab([[-0.5, 14.4, 4.5], [0.5, 14.4, 4.5], [1.05, 11.6, 6.9], [-1.05, 11.6, 6.9]], 1.2, { paint: P.bone, bevel: 0.1 });
  slab([[-1.0, 11.2, 7.0], [1.0, 11.2, 7.0], [0.42, 6.0, 5.9], [-0.42, 6.0, 5.9]], 1.2, { paint: P.bone, bevel: 0.1, raise: 0.12 });
  within(turned('x', -41, [0, 12.6, 6.1]), () => {
    turnedOn([0, 12.6, 5.9], [0, 0, 1], [[0, 0], [0, 0.86], [0.34, 0.86], [0.42, 0.78], [0.42, 0.62], [0.16, 0.56]], { paint: P.trim, sides: 28 });
    turnedOn([0, 12.6, 6.05], [0, 0, 1], [[0, 0.6], [0.12, 0.48], [0.18, 0]], { paint: P.lens, sides: 24 });
  });

  both((side) => {
    // Ribs of the frame, and the pistons that brace the waist.
    for (let i = 0; i < 4; i++) solid([[0.6, 13.0 - i * 2.1, 3.6], [7.0 - i * 0.8, 13.4 - i * 2.0, 2.4], [0.6, 12.4 - i * 2.1, 3.8], [6.9 - i * 0.8, 12.8 - i * 2.0, 2.5], [0.6, 13.0 - i * 2.1, 1], [7.0 - i * 0.8, 13.4 - i * 2.0, 0], [0.6, 12.4 - i * 2.1, 1], [6.9 - i * 0.8, 12.8 - i * 2.0, 0]], { paint: P.trim, bevel: 0.08 });
    rod([3.0, 0.6, 2.9], [5.9, 8.4, 2.5], 0.2, { paint: P.chrome, sides: 12 });
    rod([4.2, 3.8, 2.75], [5.9, 8.4, 2.5], 0.36, { paint: P.frame, sides: 12 });

    // ---- the chest -----------------------------------------------------------------------

    // Two plates a side, leaning together like the bows of a boat: the upper sweeps up into
    // the shoulder, the lower tucks in under it, and between them is the mouth of an intake.
    slab([[1.05, 14.5, 4.6], [7.9, 15.7, 2.4], [9.1, 13.3, 3.7], [1.5, 12.0, 6.7]], 0.8, { paint: P.armour, bevel: 0.13, raise: 0.2, inset: 0.8 });
    slab([[1.45, 10.4, 6.8], [8.9, 11.9, 4.2], [6.9, 8.5, 4.1], [1.0, 7.0, 6.0]], 0.8, { paint: P.armour, bevel: 0.13, raise: 0.2, inset: 0.78 });
    // Down inside the intake: louvres one behind another, lit from the back.
    solid([[1.7, 10.4, 4.3], [8.4, 11.8, 2.9], [1.7, 12.2, 4.3], [8.4, 13.3, 2.7], [1.7, 10.4, 3.9], [8.4, 11.8, 2.5], [1.7, 12.2, 3.9], [8.4, 13.3, 2.3]], { paint: P.vent, bevel: 0.02 });
    for (let i = 0; i < 4; i++) {
      const t = i / 3;
      const y = 10.65 + t * 1.15;
      solid([[1.65, y, 6.2 - t * 0.2], [8.6, y + 1.35 - t * 0.12, 3.9 - t * 0.2], [1.65, y + 0.1, 6.15 - t * 0.2], [8.6, y + 1.45 - t * 0.12, 3.85 - t * 0.2], [1.65, y + 0.3, 5.0], [8.6, y + 1.62 - t * 0.12, 2.9], [1.65, y + 0.38, 5.0], [8.6, y + 1.7 - t * 0.12, 2.9]], { paint: P.trim, bevel: 0.03 });
    }
    // The flank: a blade behind both, that carries the line down to the waist.
    slab([[8.5, 14.6, 1.8], [9.8, 12.4, 2.6], [7.4, 7.4, 2.7], [6.6, 8.0, 2.8]], 3.4, { paint: P.trim, bevel: 0.12 });
    // The belly: bands that overlap downwards, each a shallow arrow, narrower as they go.
    const bands = [[6.5, 6.2, 5.9, 2.1, P.armour], [4.2, 5.3, 5.4, 2.0, P.bone], [2.0, 4.5, 4.9, 2.0, P.armour], [-0.2, 4.0, 4.5, 2.4, P.trim]];
    for (const [y, out, z, tall, paint] of bands) slab([[0.25, y, z], [out, y + 1.35, z - 2.1], [out - 0.75, y - 0.5, z - 1.7], [0.25, y - tall, z + 0.15]], 0.6, { paint, bevel: 0.1 });
    // The hip, going down into the coolant.
    slab([[5.0, 4.4, 2.5], [7.7, 3.2, 1.2], [8.6, -2.4, 2.2], [5.2, -3.6, 3.6]], 0.8, { paint: P.armour, bevel: 0.13, raise: 0.18, inset: 0.72 });

    // ---- the collar and the neck -----------------------------------------------------------

    // Three plates lean out from the throat, each higher and further back than the last.
    slab([[0.9, 14.9, 4.5], [4.6, 17.0, 2.6], [5.6, 15.4, 3.1], [1.3, 14.0, 5.0]], 0.5, { paint: P.bone, bevel: 0.09 });
    slab([[3.6, 16.6, 2.0], [6.4, 19.3, -0.4], [7.9, 16.2, 1.7], [5.2, 15.3, 2.6]], 0.55, { paint: P.armour, bevel: 0.1, raise: 0.14, inset: 0.7 });
    slab([[4.6, 17.0, -1.2], [6.6, 20.4, -4.4], [8.6, 16.4, -1.4], [6.4, 15.2, 0.2]], 0.55, { paint: P.trim, bevel: 0.1 });
    solid([[0, 14, -4.2], [6.2, 14, -4.2], [0, 17.4, -4.6], [5.8, 18.8, -4.6], [0, 14, -5.2], [6.2, 14, -5.2], [0, 17.4, -5.4], [5.8, 18.8, -5.4]], { paint: P.trim, bevel: 0.1 });
    // The pistons that carry the neck, and looms from the skull down into the chest.
    rod([2.5, 14.2, 1.9], [1.0, 18.2, 0.1], 0.17, { paint: P.chrome, sides: 12 });
    rod([2.5, 14.2, 1.9], [1.75, 16.2, 1.0], 0.32, { paint: P.frame, sides: 12 });
    for (let i = 0; i < 4; i++) pipe([[0.7 + i * 0.22, 18.6, -0.9 - i * 0.3], [1.5 + i * 0.3, 17.4, 0.2 - i * 0.4], [2.3 + i * 0.4, 16.0, 0.9 - i * 0.5], [2.9 + i * 0.5, 14.2, 0.6 - i * 0.5]], 0.13 + (i % 2) * 0.05, { paint: i === 2 ? P.caution : P.rubber });

    // ---- the shoulder ----------------------------------------------------------------------

    turnedOn([6.8, 12.9, -0.6], [1, 0, 0], [[0, 2.2], [1.5, 2.2], [1.6, 2.6], [2.2, 2.6], [2.3, 2.1], [5, 2.1]], { paint: P.frame, sides: 28 });
    // Looms and a piston across the armpit.
    for (let i = 0; i < 4; i++) pipe([[7.6, 11.6 - i * 0.55, 1.9], [8.8, 11.0 - i * 0.6, 3.1 - i * 0.1], [10.0, 10.5 - i * 0.6, 2.9 - i * 0.1], [11.0, 10.4 - i * 0.6, 1.6]], 0.17, { paint: i === 1 ? P.caution : P.rubber });
    rod([7.9, 8.6, 0.8], [11.2, 11.2, 0.8], 0.22, { paint: P.chrome, sides: 12 });
    // The pauldron: a shell that leans out and up to a point, three plates down its front
    // like the slats of a fan, and a rail along its top edge that stands clear of it.
    const shell = [[9.5, 12.2], [9.7, 16.7], [12.0, 19.1], [17.7, 21.8], [17.9, 19.6], [16.5, 13.8], [13.4, 10.8]];
    kit.plate(shell, 'z', -4.8, 2.2, { paint: P.trim, bevel: 0.14 });
    slab([[9.9, 16.3, 2.9], [12.3, 18.7, 2.7], [17.4, 21.1, 1.9], [17.4, 19.3, 2.4], [12.0, 15.5, 3.9]], 0.7, { paint: P.armour, bevel: 0.14, raise: 0.16, inset: 0.74 });
    // The lower two bend round a crease that runs down the front of the shoulder.
    slab([[9.7, 15.8, 3.1], [12.0, 15.1, 4.3], [12.4, 12.3, 4.7], [9.7, 13.2, 3.6]], 0.8, { paint: P.armour, bevel: 0.12 });
    slab([[12.0, 15.1, 4.3], [17.3, 18.8, 2.7], [16.8, 15.5, 3.1], [12.4, 12.3, 4.7]], 0.8, { paint: P.armour, bevel: 0.12 });
    slab([[9.8, 12.7, 3.5], [12.4, 11.8, 4.5], [13.2, 9.3, 3.9], [10.3, 10.5, 3.6]], 0.8, { paint: P.bone, bevel: 0.11 });
    slab([[12.4, 11.8, 4.5], [16.7, 14.9, 3.0], [15.4, 11.4, 2.9], [13.2, 9.3, 3.9]], 0.8, { paint: P.bone, bevel: 0.11 });
    slab([[11.6, 19.7, -4.0], [18.2, 22.8, -4.6], [18.2, 22.8, 1.0], [11.6, 19.7, 2.2]], 0.35, { paint: P.bone, bevel: 0.09, out: [-0.4, 1, 0] });
    slab([[18.2, 19.6, 1.6], [16.9, 13.4, 2.2], [16.9, 13.4, -4], [18.2, 19.6, -4.2]], 0.5, { paint: P.armour, bevel: 0.1, out: [1, 0, 0], raise: 0.14, inset: 0.7 });
    // A jet sunk into the middle plate, behind three vanes.
    within(turned('y', 14, [13.3, 14.9, 3.9]), () => {
      turnedOn([13.3, 14.9, 3.5], [0, 0, 1], [[0, 0], [0, 1.0], [0.72, 1.0], [0.8, 0.9], [0.8, 0.76], [0.2, 0.62], [0.2, 0]], { paint: P.frame, sides: 26 });
      turnedOn([13.3, 14.9, 3.72], [0, 0, 1], [[0, 0.58], [0.04, 0]], { paint: P.vent, sides: 20 });
      for (let i = -1; i < 2; i++) box([12.62, 14.86 + i * 0.4, 3.8], [13.98, 14.94 + i * 0.4, 4.16], { paint: P.trim, bevel: 0.02 });
    });
    // Its number, on a plate let into the topmost.
    within(turned('z', 24, [14.6, 18.9, 3]), () => within(turned('y', 9, [14.6, 18.9, 3]), () => box([13.3, 18.2, 3.0], [15.9, 19.5, 3.38], { paint: P.bone, glow: side > 0 ? 1 : 2, bevel: 0.05 })));

    // ---- the arm ---------------------------------------------------------------------------

    turnedOn([12.6, -4, -0.4], [0, 1, 0], [[0, 1.3], [14, 1.3]], { paint: P.frame, sides: 20 });
    for (let i = 0; i < 3; i++) turnedOn([12.6, 7.9 + i * 0.55, -0.4], [0, 1, 0], [[0, 1.5], [0.1, 1.8], [0.34, 1.8], [0.44, 1.5]], { paint: P.rubber, sides: 24 });
    for (const x of [11.2, 14.0]) rod([x, 6.0, 1.0], [x + (x < 12 ? 0.3 : -0.3), 10.6, 1.0], 0.19, { paint: P.chrome, sides: 10 });
    // The forearm swells down to the wrist: a shell, a long plate laid on it, and a fin.
    solid([[11.0, 7.6, 1.8], [14.2, 7.6, 1.6], [9.7, 2.6, 2.7], [15.7, 2.6, 2.3], [10.2, -4, 2.5], [15.2, -4, 2.3], [11.0, 7.6, -2.6], [14.2, 7.6, -2.6], [9.7, 2.6, -3.2], [15.7, 2.6, -3.2], [10.2, -4, -3], [15.2, -4, -3]], { paint: P.trim, bevel: 0.14 });
    slab([[10.9, 7.9, 2.5], [12.9, 8.3, 2.7], [13.1, 2.0, 3.9], [11.9, -0.4, 4.1], [9.6, 2.4, 3.4]], 0.6, { paint: P.armour, bevel: 0.13, raise: 0.18, inset: 0.7 });
    slab([[13.2, 8.2, 2.7], [14.6, 7.6, 2.2], [16.0, 2.2, 2.7], [14.5, -1.6, 3.7], [13.4, 1.8, 3.9]], 0.6, { paint: P.armour, bevel: 0.13 });
    slab([[9.8, 1.8, 3.7], [11.9, -1.0, 4.5], [14.4, -2.2, 4.1], [14.2, -4, 4.1], [10.2, -4, 4.1]], 0.7, { paint: P.bone, bevel: 0.12 });

    // ---- its back ----------------------------------------------------------------------------

    // Two stacks lean out behind the shoulders, well clear of the head.
    solid([[4.6, 9, -5.4], [7.6, 9, -5.4], [6.2, 20.0, -5.8], [9.6, 21.2, -5.8], [4.6, 9, -8.4], [7.6, 9, -8.4], [6.2, 20.0, -8.8], [9.6, 21.2, -8.8]], { paint: P.steel, bevel: 0.2 });
    turnedOn([7.4, 20.0, -7.3], [0.16, 1, 0], [[0, 1.25], [0.5, 1.25], [0.6, 1.0], [1.7, 1.0], [1.8, 1.2], [2.2, 1.2], [2.2, 0.8], [1.2, 0.7], [1.2, 0]], { paint: P.frame, sides: 24 });
    for (let i = 0; i < 4; i++) hung([8.8 - i * 0.2, 9.0 - i * 0.7, -1 - i * 0.4], [17.6, 10.6 - i * 0.9, 7 + i * 1.2], 2.4 + i * 0.5, 0.15 + (i % 2) * 0.07, { paint: i === 1 ? P.caution : P.rubber, steps: 16 });
  });
  // The neck: a thin dark column of bellows.
  turnedOn([0, 12.5, -0.6], [0, 1, 0], [[0, 1.7], [1.4, 1.7], [1.5, 1.0], [6.5, 1.0]], { paint: P.frame, sides: 24 });
  for (let i = 0; i < 6; i++) turnedOn([0, 14.1 + i * 0.6, -0.6], [0, 1, 0], [[0, 1.1], [0.12, 1.3], [0.32, 1.3], [0.44, 1.1]], { paint: P.rubber, sides: 24 });
}

function head(kit) {
  const { solid, slab, box, turnedOn, rod, pipe, within } = kit;
  const both = (build) => {
    build(1);
    within(mirrored, () => build(-1));
  };
  // The skull, narrow and dark, and the hollow the eyes are set in.
  solid([[-0.9, 18.0, -2.4], [0.9, 18.0, -2.4], [-1.5, 22.8, -3.2], [1.5, 22.8, -3.2], [-1.2, 23.6, -1], [1.2, 23.6, -1], [-1.35, 21.0, 1.1], [1.35, 21.0, 1.1], [-0.7, 17.8, 1.0], [0.7, 17.8, 1.0]], { paint: P.trim, bevel: 0.08 });
  solid([[-1.7, 20.1, 0.6], [1.7, 20.1, 0.6], [-1.7, 22.2, 0.3], [1.7, 22.2, 0.3], [-0.3, 20.1, 1.55], [0.3, 20.1, 1.55], [-0.3, 21.9, 1.5], [0.3, 21.9, 1.5]], { paint: P.rubber, bevel: 0.03 });
  // The muzzle: a dark, narrow grille from the eyes down to the chin, cut across by slats,
  // and the chin itself, small and drawn in under it.
  solid([[-0.36, 20.3, 2.35], [0.36, 20.3, 2.35], [-0.42, 18.3, 2.25], [0.42, 18.3, 2.25], [-0.5, 20.5, 0.5], [0.5, 20.5, 0.5], [-0.5, 18.0, 0.5], [0.5, 18.0, 0.5]], { paint: P.frame, bevel: 0.05 });
  for (let i = 0; i < 5; i++) box([-0.4, 18.5 + i * 0.36, 2.15], [0.4, 18.6 + i * 0.36, 2.52 - Math.abs(i - 2) * 0.03], { paint: P.trim, bevel: 0.02 });
  solid([[0, 18.35, 2.95], [-0.62, 18.45, 2.1], [0.62, 18.45, 2.1], [0, 17.35, 2.3], [-0.45, 17.5, 1.5], [0.45, 17.5, 1.5], [0, 18.3, 1.2], [0, 17.3, 1.2]], { paint: P.armour, bevel: 0.05 });
  // The beak: the middle of the helmet, one long wedge from its point over the muzzle, up
  // the forehead and down the back.
  solid([[0, 21.0, 4.05], [-0.42, 21.9, 3.0], [0.42, 21.9, 3.0], [-0.62, 23.5, 1.3], [0.62, 23.5, 1.3], [-0.5, 24.3, -1.6], [0.5, 24.3, -1.6], [-0.3, 23.6, -4.6], [0.3, 23.6, -4.6], [0, 21.2, 2.4], [-0.5, 22.4, -1], [0.5, 22.4, -1]], { paint: P.bone, bevel: 0.05 });
  // A lens under a hood of its own, let into the forehead.
  within(turned('x', -46, [0, 22.65, 2.2]), () => {
    turnedOn([0, 22.65, 2.05], [0, 0, 1], [[0, 0.3], [0.2, 0.3], [0.24, 0.25], [0.1, 0.2]], { paint: P.trim, sides: 18 });
    turnedOn([0, 22.65, 2.1], [0, 0, 1], [[0, 0.21], [0.08, 0]], { paint: P.lens, glow: PILOT, sides: 14 });
  });
  both((side) => {
    // The eye: a slim slit, slanted, well back under the brow.
    solid([[0.4, 20.62, 2.0], [1.62, 21.0, 1.3], [0.4, 20.74, 2.0], [1.72, 21.3, 1.24], [0.4, 20.62, 1.3], [1.62, 21.0, 0.6], [0.4, 20.74, 1.3], [1.72, 21.3, 0.6]], { paint: P.eye, bevel: 0.015 });
    // The brow: a plate from the beak back over the eye to the temple, and one above it,
    // set back, that closes the crown.
    solid([[0.1, 21.2, 3.75], [2.12, 21.95, 0.7], [0.4, 21.75, 3.0], [2.05, 22.55, 0.5], [2.2, 22.5, -1.8], [1.9, 23.1, -1.7], [0.16, 21.25, 2.6], [1.8, 22.0, 0.2], [1.8, 22.2, -1.8]], { paint: P.armour, bevel: 0.05 });
    solid([[0.52, 22.1, 2.6], [1.9, 22.75, 0.4], [0.7, 23.4, 1.1], [1.5, 23.5, -0.2], [0.58, 24.05, -1.6], [1.4, 23.7, -1.9], [0.4, 23.3, -4.3], [1.5, 22.8, -3.9], [0.6, 21.9, 1.6], [1.6, 22.2, -0.4], [0.6, 22.2, -3.6]], { paint: P.armour, bevel: 0.05 });
    // Guards down the cheek, one over another like feathers, each swept further back.
    slab([[0.46, 20.2, 2.62], [1.5, 20.55, 1.66], [1.18, 18.8, 1.75], [0.5, 17.75, 2.35]], 0.22, { paint: P.bone, bevel: 0.045 });
    slab([[1.5, 20.85, 1.5], [2.14, 21.5, 0.3], [1.72, 18.6, 0.35], [0.98, 17.2, 1.5], [1.24, 18.8, 1.75]], 0.24, { paint: P.armour, bevel: 0.05, out: [1, 0, 1] });
    slab([[2.1, 21.9, 0.2], [2.3, 22.2, -1.9], [1.9, 18.9, -1.7], [1.35, 17.2, 0.0], [1.76, 18.7, 0.3]], 0.24, { paint: P.trim, bevel: 0.05, out: [1, 0, 0.3] });
    slab([[2.25, 22.0, -1.8], [1.9, 22.4, -3.8], [1.4, 19.2, -3.2], [1.8, 18.9, -1.8]], 0.24, { paint: P.armour, bevel: 0.05, out: [1, 0, -0.2] });
    // The blades: three a side from one root on the temple, bent once along their length so
    // that they rise as they run back. The spare is on the machine's left.
    const blade = (root, knee, tip, wide, paint) => {
      const [rx, ry, rz] = root;
      const [kx, ky, kz] = knee;
      const [tx, ty, tz] = tip;
      const at = (x, y, z, across, up, back) => [[x + across, y + up, z + back], [x - across, y - up, z - back]];
      solid([...at(rx, ry, rz, 0.1, 0, 0), ...at(rx - 0.08, ry + wide, rz - wide * 0.7, 0.06, 0, 0), ...at(kx, ky, kz, 0.1, 0, 0), ...at(kx - 0.12, ky + wide * 0.9, kz - wide * 0.35, 0.05, 0, 0)], { paint, bevel: 0.03 });
      solid([...at(kx, ky, kz, 0.1, 0, 0), ...at(kx - 0.12, ky + wide * 0.9, kz - wide * 0.35, 0.05, 0, 0), ...at(tx, ty, tz, 0.025, 0.02, 0.05)], { paint, bevel: 0.02 });
    };
    blade([1.85, 22.4, 0.5], [2.75, 24.5, -2.3], [4.3, 28.8, -7.6], 1.35, side > 0 ? P.armour : P.bone);
    blade([2.05, 22.0, 0.1], [3.1, 23.6, -2.5], [5.0, 26.9, -7.4], 1.15, P.armour);
    blade([2.2, 21.6, -0.3], [3.35, 22.7, -2.7], [5.5, 25.1, -7.0], 0.95, P.trim);
    // The pod on the temple the blades are rooted in.
    turnedOn([2.0, 21.75, -0.7], [1, 0, 0], [[0, 0.86], [0.34, 0.86], [0.44, 0.74], [0.6, 0.74], [0.66, 0.6], [0.6, 0.48], [0.5, 0]], { paint: P.trim, sides: 24 });
    turnedOn([2.5, 21.75, -0.7], [1, 0, 0], [[0, 0.3], [0.22, 0.26], [0.24, 0]], { paint: P.chrome, sides: 16 });
    pipe([[1.7, 20.0, -2.2], [2.1, 19.0, -2.4], [1.7, 18.0, -2.2], [1.0, 17.2, -1.6]], 0.11, { paint: P.rubber });
    if (side > 0) {
      // A second eye on the pod, on this side alone, that looks where the head does.
      turnedOn([2.62, 21.2, -0.2], [0.06, 0.02, 1], [[0, 0.3], [0.9, 0.36], [1.02, 0.36], [1.06, 0.3], [0.9, 0.24]], { paint: P.frame, sides: 18 });
      turnedOn([2.67, 21.22, 0.66], [0.06, 0.02, 1], [[0, 0.25], [0.08, 0]], { paint: P.lens, glow: PILOT, sides: 14 });
    } else rod([2.4, 22.2, -1.4], [2.9, 27.2, -3.2], 0.035, { paint: P.trim });
  });
  // A low keel along the back of the crown.
  solid([[-0.09, 23.6, 1.0], [0.09, 23.6, 1.0], [-0.09, 25.0, -2.4], [0.09, 25.0, -2.4], [-0.05, 25.1, -5.6], [0.05, 25.1, -5.6], [-0.09, 23.4, -4], [0.09, 23.4, -4]], { paint: P.trim, bevel: 0.03 });
}

// A clamp, gripping at its origin with its arm running off along +x: a fork of two padded
// jaws on a boxed beam, with the rams that close them.
function clamp(kit) {
  const { solid, box, rod, turnedOn, within } = kit;
  box([1.6, -1.1, -1.2], [12, 1.1, 1.2], { paint: P.steel, panel: 1.3, bevel: 0.14 });
  box([2.2, -1.3, -0.8], [2.9, 1.3, 1.36], { paint: P.caution, glow: 1, bevel: 0.06 });
  box([5.6, -1.3, -1.36], [6.1, 1.3, 1.36], { paint: P.trim, bevel: 0.06 });
  const flipped = { point: ([x, y, z]) => [x, -y, z], way: ([x, y, z]) => [x, -y, z] };
  const jaw = () => {
    solid([[2.4, 0.7, 1.0], [2.4, 1.9, 1.0], [0.4, 2.7, 1.0], [-1.2, 2.6, 1.0], [-1.2, 1.9, 1.0], [0.6, 1.6, 1.0], [2.4, 0.7, -1.0], [2.4, 1.9, -1.0], [0.4, 2.7, -1.0], [-1.2, 2.6, -1.0], [-1.2, 1.9, -1.0], [0.6, 1.6, -1.0]], { paint: P.caution, glow: 1, panel: 0, bevel: 0.1 });
    box([-1.5, 1.35, -0.85], [-0.1, 1.95, 0.85], { paint: P.rubber, bevel: 0.08 });
    rod([5.4, 1.7, 0], [1.4, 2.1, 0], 0.17, { paint: P.chrome, sides: 12 });
    turnedOn([7.6, 1.5, 0], [-1, 0.06, 0], [[0, 0.34], [3, 0.34], [3.05, 0.42], [3.4, 0.42]], { paint: P.trim, sides: 14 });
  };
  jaw();
  within(flipped, jaw);
}

const made = new Map();
// One of the machine's meshes, by name, worked out once: `{ key, arrays, solids, shade }`, the last
// working out how much open air each of its points sees.
export function giantPart(name) {
  if (!made.has(name)) {
    const kit = createKit({ torso: 11, head: 23, clamp: 37 }[name], { plated: name !== 'clamp' });
    ({ torso, head, clamp })[name](kit);
    const shade = () => kit.shade(name === 'torso' ? { cell: 0.3, reach: 2.6 } : { cell: 0.12, reach: 1 });
    made.set(name, { key: name, arrays: kit.arrays(), solids: kit.solids, shade });
  }
  return made.get(name);
}
