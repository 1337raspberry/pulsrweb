// Chance that comes out the same every time, for laying out the looks made of labels.

// A number from 0 to 1 that is always the same for the same `i` and `k`.
export const chance = (i, k = 0) => {
  const s = Math.sin(i * 127.1 + k * 311.7 + 74.7) * 43758.5453;
  return s - Math.floor(s);
};
