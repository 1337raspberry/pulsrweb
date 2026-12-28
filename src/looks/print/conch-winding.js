// How the `conch` shape's shell winds, as plain numbers: every turn is the last one over again,
// smaller, about one axis, with the spire's tip at the origin. No three.js here; the shader
// works out the same from the same numbers.

// How many times it winds, and how much smaller each turn is than the one before.
export const TURNS = 4.6;
export const SHRINKS = 0.56;
// For a mouth of 1: how far its middle is from the axis, how far below the tip, and how much
// longer it is than wide, with how much further its foot is drawn out.
export const OUT = 0.92;
export const DOWN = 2.35;
export const LONG = 1.35;
export const FOOT = 0.5;
// Where round the section its seam is, in radians above the level.
export const SEAM = Math.PI * 0.78;

// How big the section is `turns` back from the lip, for a mouth of 1.
export const sizeAt = (turns) => SHRINKS ** turns;

// The place `u` of the way round the section, `turns` back, standing `stands` further out than
// the plain shell.
export function windingAt(u, turns, stands = 0) {
  const a = SEAM - u * Math.PI * 2;
  const x = Math.cos(a) * (1 + stands) + OUT;
  const t = Math.min(1, Math.max(0, (0.2 - Math.sin(a)) / 1.2));
  const y = Math.sin(a) * (1 + stands) * LONG - t * t * (3 - 2 * t) * FOOT - DOWN;
  const g = sizeAt(turns);
  const w = turns * Math.PI * 2;
  return [Math.cos(w) * x * g, y * g, -Math.sin(w) * x * g];
}
