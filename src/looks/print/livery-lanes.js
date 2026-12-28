// The livery's lanes. Plain arithmetic, with nothing of three.js in it.

// The stripes' lanes from the foot up, bass first: `tall` is a lane's height as a share of
// the picture's, `ink` what it is painted in: 1 the palette's second stop, 2 its third.
const PLAN = [[0.3, 2], [0.145, 1], [0.115, 2], [0.085, 2], [0.062, 1], [0.05, 2], [0.04, 1], [0.031, 2], [0.025, 2], [0.02, 1], [0.017, 2]];
// Where the lowest lane begins, in heights from the picture's middle.
export const FOOT = -0.462;
export const HEAD = PLAN.reduce((sum, [tall]) => sum + tall, FOOT);
export const LANES = PLAN.map(([tall, ink], i) => {
  const foot = PLAN.slice(0, i).reduce((sum, [each]) => sum + each, FOOT);
  return { tall, ink, foot, middle: foot + tall / 2 };
});
