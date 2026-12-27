// How light bends round a black hole that does not turn, worked out as tables for an eye
// standing at some distance from it. Plain arithmetic, so it can be tested without a renderer.
//
// Lengths are in units of the hole's own radius (its horizon). A ray stays in the plane that
// holds the hole, the eye and the way it sets out, so all there is to know of it is `alpha`,
// the angle at the eye between the ray and the hole's middle, and `phi`, how far round the
// hole from the eye it has got. With u one over the distance from the hole, its path is
//   u'' = 1.5 u^2 - u
// along phi. A ray that sets out within `shadowAngle` of the middle falls in.

// The closest a ray can pass the hole and leave again, as the distance it would have missed
// the middle by on a straight line.
export const CAPTURE = Math.sqrt(27) / 2;

// How far round a ray is followed, and in how many steps.
export const TURN = Math.PI * 2;
export const PHI_STEPS = 256;
// The distances the image table covers, evenly in their logarithm, and how many.
export const NEAREST = 1;
export const FURTHEST = 40;
export const R_STEPS = 64;
// Rays sent out: this many that fall in, and this many that miss. Both crowd up to the edge
// of the shadow, where a hair's breadth is another turn round the hole.
const FALLING = 120;
const MISSING = 220;
// Of those that fall in, this many are sent almost straight at the hole, from HEAD_ON radians
// off its middle to this share of the shadow, for what is right in front of it.
const AIMED = 45;
const HEAD_ON = 2e-5;
const STRAIGHT_IN = 0.3;
// The closest a ray is sent to the shadow's edge, in radians.
const HAIR = 2e-6;
// A ray this deep in is taken to be gone (as u).
const GONE = 4;
// The table of where a ray that misses ends up: how many entries, over the logarithm of how
// far outside the shadow it passes, from this many radians to half a turn.
export const EXIT_STEPS = 512;
export const EXIT_LEAST = 1e-5;
// How far round a ray may go before it is taken never to leave.
const MOST_TURNS = Math.PI * 5;

// The angle the shadow reaches from the hole's middle, seen from `distance`. Under a
// distance of 1.5 the shadow is more than half of all there is to see.
export function shadowAngle(distance) {
  const s = Math.min(1, (CAPTURE * Math.sqrt(1 - 1 / distance)) / distance);
  return distance >= 1.5 ? Math.asin(s) : Math.PI - Math.asin(s);
}

// What u changes by along phi for a ray that sets out at `alpha`, for an eye at rest there.
const setOut = (distance, alpha) => Math.sqrt(1 - 1 / distance) / (distance * Math.tan(alpha));

// One step of `h` along a path: [u, du], the classical fourth order rule written out.
function step(u, v, h, out) {
  const a1 = (1.5 * u - 1) * u;
  const u2 = u + 0.5 * h * v;
  const v2 = v + 0.5 * h * a1;
  const a2 = (1.5 * u2 - 1) * u2;
  const u3 = u + 0.5 * h * v2;
  const v3 = v + 0.5 * h * a2;
  const a3 = (1.5 * u3 - 1) * u3;
  const u4 = u + h * v3;
  const v4 = v + h * a3;
  const a4 = (1.5 * u4 - 1) * u4;
  out[0] = u + (h / 6) * (v + 2 * v2 + 2 * v3 + v4);
  out[1] = v + (h / 6) * (a1 + 2 * a2 + 2 * a3 + a4);
}

// The angles the rays set out at, least first.
function fan(distance, out) {
  const edge = shadowAngle(distance);
  const straightIn = edge * STRAIGHT_IN;
  for (let i = 0; i < AIMED; i++) out[i] = HEAD_ON * (straightIn / HEAD_ON) ** (i / AIMED);
  const crowd = FALLING - AIMED;
  for (let i = 0; i < crowd; i++) out[AIMED + i] = edge - HAIR * ((edge - straightIn) / HAIR) ** (1 - i / (crowd - 1));
  const rest = Math.PI - edge - 1e-3;
  for (let i = 0; i < MISSING; i++) out[FALLING + i] = edge + HAIR * (rest / HAIR) ** (i / (MISSING - 1));
}

// The angle a point `r` from the hole and `phi` round it would be seen at if light went
// straight: negative on the far way round.
export const straight = (distance, r, phi) => Math.atan2(r * Math.sin(phi), distance - r * Math.cos(phi));

// The tables, and the means to work them out for another distance. `image` holds, for each
// distance from the hole (across) and each phi (down), how much further from the middle
// than `straight` a point there is seen. `exits` holds how far round a ray has gone by the
// time it has left for good, for how far outside the shadow it passes.
export function createLensTables() {
  const rays = FALLING + MISSING;
  const alphas = new Float64Array(rays);
  const paths = new Float32Array(rays * PHI_STEPS);
  const image = new Float32Array(R_STEPS * PHI_STEPS);
  const exits = new Float32Array(EXIT_STEPS);
  const at = [0, 0];
  const h = TURN / PHI_STEPS;
  const wanted = Array.from({ length: R_STEPS }, (_, i) => NEAREST * (FURTHEST / NEAREST) ** (i / (R_STEPS - 1)));

  function follow(distance) {
    fan(distance, alphas);
    for (let i = 0; i < rays; i++) {
      at[0] = 1 / distance;
      at[1] = setOut(distance, alphas[i]);
      let gone = false;
      for (let j = 0; j < PHI_STEPS; j++) {
        if (!gone) {
          step(at[0], at[1], h, at);
          gone = !(at[0] < GONE);
        }
        paths[i * PHI_STEPS + j] = gone ? GONE : at[0];
      }
    }
  }

  // At any one phi, the further out a ray sets off the further from the hole it is, so the
  // ray that goes through a point is found by walking out through them.
  function invert(distance) {
    for (let j = 0; j < PHI_STEPS; j++) {
      const phi = (j + 1) * h;
      let i = 0;
      for (let k = 0; k < R_STEPS; k++) {
        const u = 1 / wanted[k];
        while (i < rays - 2 && paths[(i + 1) * PHI_STEPS + j] > u) i++;
        const a = paths[i * PHI_STEPS + j];
        const b = paths[(i + 1) * PHI_STEPS + j];
        const t = a > b ? Math.min(1, Math.max(0, (a - u) / (a - b))) : 0;
        const alpha = alphas[i] + (alphas[i + 1] - alphas[i]) * t;
        image[j * R_STEPS + k] = alpha - straight(distance, wanted[k], phi);
      }
    }
  }

  function leave(distance) {
    const edge = shadowAngle(distance);
    const rest = Math.PI - edge;
    for (let i = 0; i < EXIT_STEPS; i++) {
      const alpha = Math.min(edge + EXIT_LEAST * (rest / EXIT_LEAST) ** (i / (EXIT_STEPS - 1)), Math.PI - 1e-4);
      at[0] = 1 / distance;
      at[1] = setOut(distance, alpha);
      let phi = 0;
      // A ray sent almost straight away from the hole has gone before it has turned at all.
      let stride = Math.min(0.03, (Math.PI - alpha) / 8);
      let before = at[0];
      while (at[0] > 0 && phi < MOST_TURNS) {
        before = at[0];
        step(at[0], at[1], stride, at);
        phi += stride;
      }
      exits[i] = at[0] > 0 ? phi : phi - stride * (1 - before / (before - at[0]));
    }
  }

  function stand(distance) {
    follow(distance);
    invert(distance);
    leave(distance);
  }

  return { image, exits, stand };
}
