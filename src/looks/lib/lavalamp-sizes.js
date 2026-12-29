// What the parts of the lava lamp's room agree on: how large things are, where they stand, and
// when each thing happens after a drop. One world unit is ten centimetres; the table's top is
// y = 0, the lamp stands on it at the origin, and +z is towards the eye.

// The lamp's outline, `[y, radius]` from the foot up, in the proportions such lamps have: of its
// height the base is 39%, the glass 49% and the cap 12%, and its foot is 0.3 of the height
// across. The base is two straight cones meeting at a sharp waist; the glass is two straight
// cones as well, meeting at a soft shoulder a quarter of the way up it.
export const BASE = [[0, 0.74], [0.13, 0.73], [1.23, 0.38], [1.905, 0.53]];
export const GLASS = [[1.905, 0.52], [2.378, 0.648], [4.276, 0.365]];
export const CAP = [[4.25, 0.375], [4.87, 0.263]];
// The glass's radius at a height, straight between the points above.
export function glassAt(y) {
  for (let i = 1; i < GLASS.length; i++) {
    const [y0, r0] = GLASS[i - 1];
    const [y1, r1] = GLASS[i];
    if (y <= y1) return r0 + (r1 - r0) * Math.min(Math.max((y - y0) / (y1 - y0), 0), 1);
  }
  return GLASS.at(-1)[1];
}

// The amplifier: its middle on the table, how far it is turned towards the lamp in radians,
// and its width, height and depth. It is set back so that the lamp lights its face.
export const AMP = { at: [-3.4, 0, -1.2], turn: 0.17, size: [4.5, 1.55, 3.3] };
// The table's top reaches this far, and the room's two walls meet at this corner behind it.
export const TABLE = { x: [-7.2, 2.6], z: [-3.1, 2.2] };
export const CORNER = [2.9, -3.5];

// Seconds after a drop. The drop is known of only as it lands, so nothing leads up to it but
// what the slow `nearing` signal guesses at: the bulb whites the glass out on the very frame,
// and behind that the live wax is swapped for the burst.
export const DROP = {
  // The glass is nothing but light until here, and the wax inside is gone from here on.
  white: 0.1,
  // The cap leaves at `cap[0]` and lands back on the glass at `cap[1]`.
  cap: [0.03, 1.5],
  // The goo stands out of the neck between these, and the last of it is gone by `clear`.
  spout: [0.03, 1.5],
  clear: 2,
  // The lamp fills again from its base between these.
  fill: [1.2, 3],
};
