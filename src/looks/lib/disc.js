// Moving about in a hyperbolic plane drawn as a disc, in plain arithmetic: the plane the
// `doily` filter tiles. Points and numbers are complex, as [real, imaginary] pairs, and the
// disc's rim, at 1 from its middle, is endlessly far away.
//
// A view of the plane is the pair (a, b) of z -> (a z + b) / (b* z + a*), where * is the
// complex conjugate and |a|² - |b|² is 1.

const times = ([a, b], [c, d]) => [a * c - b * d, a * d + b * c];
const plus = ([a, b], [c, d]) => [a + c, b + d];
const conjugate = ([a, b]) => [a, -b];

// The view that is `second` after `first`.
export const after = (second, first) => ({
  a: plus(times(second.a, first.a), times(second.b, conjugate(first.b))),
  b: plus(times(second.a, first.b), times(second.b, conjugate(first.a))),
});

// Where the view takes the point `z`.
export function moved({ a, b }, z) {
  const [x, y] = plus(times(a, z), b);
  const [u, v] = plus(times(conjugate(b), z), conjugate(a));
  const size = u * u + v * v;
  return [(x * u + y * v) / size, (y * u - x * v) / size];
}

// The mirrors of a tiling of the plane by figures of `sides` sides, `corners` of them at every
// corner: one through the middle across, one through the middle at an angle of half a side,
// and one that is a circle, `from` the middle along the first and of the radius whose square
// is `square`.
export function mirrorsOf(sides, corners) {
  const half = Math.sin(Math.PI / sides) ** 2;
  const corner = Math.cos(Math.PI / corners) ** 2;
  return { from: Math.sqrt(corner / (corner - half)), square: half / (corner - half) };
}

// A view of the tiling moved on by `step`, a small step as a pair. As the tiling looks the same
// from the middle of every figure, a view that has wandered into the next figure is taken back
// into the first by half a turn about the middle of the side it crossed, and so never gets far
// enough out for its numbers to run away.
export function onward(view, step, sides, { from, square }) {
  const size = Math.sqrt(1 - step[0] ** 2 - step[1] ** 2);
  let next = after(view, { a: [1 / size, 0], b: [step[0] / size, step[1] / size] });
  for (let i = 0; i < 4; i++) {
    const [x, y] = moved(next, [0, 0]);
    const side = Math.round((Math.atan2(y, x) / (2 * Math.PI)) * sides) * ((2 * Math.PI) / sides);
    const to = [Math.cos(side), Math.sin(side)];
    if ((x - from * to[0]) ** 2 + (y - from * to[1]) ** 2 >= square) break;
    const middle = from - Math.sqrt(square);
    const by = 1 / (1 - middle ** 2);
    next = after({ a: [0, (1 + middle ** 2) * by], b: times([0, -2 * by * middle], to) }, next);
  }
  const { a, b } = next;
  const drift = Math.sqrt(a[0] ** 2 + a[1] ** 2 - b[0] ** 2 - b[1] ** 2);
  return { a: [a[0] / drift, a[1] / drift], b: [b[0] / drift, b[1] / drift] };
}
