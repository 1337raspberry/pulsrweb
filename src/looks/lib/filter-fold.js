// What the filters that fold the whole picture share. Each is a map: for a point of the screen
// it says which point of the picture is shown there. Here is what turns such a map into a
// filter: the units it works in, where in the picture the ridge is, a clean read wherever the
// map squeezes the picture small, and the ground handed on to the next filter.
import { LinearMipmapLinearFilter, Vector2 } from 'three/webgpu';
import { Fn, clamp, log2, max, min, mix, rtt, screenUV, smoothstep, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { groundOf, handOn } from './filter-ground.js';

// Where the picture is squeezed this many times over or more it fades into its ground, and by
// the second number it is gone: copies that small are only a shimmer.
const LOST = [14, 90];
// Squeezed lines go pale, as each pixel is then part line and part gap. This much of how far a
// place stands from what is round it is added back.
const CRISP = 0.7;
// Which of the smaller copies has the colour of a place at large: each is half the one before.
const PLACE = 6;
// How far from the middle of the picture the ridge may be aimed at, as shares of the picture's
// width and height from its top left.
const ACROSS = [0.36, 0.64];
const DOWN = [0.42, 0.7];
// How far back along its rows the ridge is aimed at (0 the front row, 1 the furthest).
const BACK = 0.3;
// How long the aim takes to follow the camera, in seconds.
const FOLLOW = 0.5;

// `at` taken back into 0 to 1 as if there were a mirror at 0 and another at 1.
export const mirrored = (at) => at.mul(0.5).fract().mul(2).sub(1).abs().oneMinus();

// `p` turned by the angle whose cosine and sine are `by`.
export const turned = (p, by) => vec2(p.x.mul(by.x).sub(p.y.mul(by.y)), p.x.mul(by.y).add(p.y.mul(by.x)));

// The plane folded along the line through `on` that `facing` (a direction of length 1) stands
// square to: what lies behind the line is laid over onto the side `facing` points to.
export const foldedOver = (p, facing, on = vec2(0)) => p.sub(facing.mul(min(p.sub(on).dot(facing), 0).mul(2)));

// The sound's own time: `advance(tick)` gives how far to move on this frame, for a motion that
// goes at `rest` a second in silence and up to `loud` more in loud music, and that every beat
// and every drop hurries along, by `beat` and `drop` more a second as they land.
export function paceOf({ rest, loud, beat = 0, drop = 0 }) {
  let level = 0;
  return ({ dt, shared: { signals } }) => {
    level += ((signals.level?.value ?? 0) - level) * (1 - Math.exp(-dt / 0.25));
    return dt * (rest + loud * level + beat * (signals.beat?.value ?? 0) + drop * (signals.drop?.value ?? 0));
  };
}

// Makes a filter's `{ output, frame, dispose }` from `map(p, units)`. `p` is a point of the
// screen from its middle, x to the right and y down, in units of the picture's shorter side, so
// that a figure keeps its shape on a wide screen and on an upright one. The map gives either
// `from`, how far from the ridge the point to show lies, in the same units, or `at`, that point
// itself (0 to 1 from the top left); and `squeeze`, how many times smaller than life the
// picture is drawn there. The squeeze is worked out by the map, never from the pixels next to
// one another, which are far apart in the picture on either side of a crease.
//
// `units` has `whole`, the picture's width and height, and `aim`, where the ridge is on it (0
// to 1). `each(tick)` is what the filter does for itself every frame.
export function folded(context, map, each = null) {
  const { colour, uv, resolution, camera, scenic } = context;
  const ground = groundOf(context);
  const whole = resolution.div(min(resolution.x, resolution.y));
  const aim = uniform(new Vector2(0.5, 0.52));

  // A copy at half the size with ever smaller ones under it, for places that are squeezed:
  // read here and there from the picture itself, thin lines would sparkle there.
  const small = rtt(vec4(colour.sample(screenUV).rgb, 1), null, null, { depthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter });
  small.setResolutionScale(0.5);

  // Where a screen point looks (x and y) and how far the picture is squeezed there (z).
  const look = Fn(([point]) => {
    const { from, at, squeeze } = map(point.sub(0.5).mul(whole), { whole, aim });
    return vec3(mirrored(at ?? from.div(whole).add(aim)), squeeze);
  });

  const output = Fn(() => {
    const seen = look(uv).toVar();
    // Four reads, each of half a screen pixel's width of the picture, stay sharper than one.
    const half = seen.z.mul(0.5);
    const level = log2(max(half, 1)).toVar();
    const apart = max(seen.z, 0.5).mul(0.25).div(resolution).toVar();
    const sum = vec3(0).toVar();
    for (const [x, y] of [[1, 0.4], [-0.4, 1], [-1, -0.4], [0.4, -1]]) {
      const at = clamp(seen.xy.add(apart.mul(vec2(x, y))), 0, 1);
      const sharp = colour.sample(at).level(0).rgb;
      const soft = small.sample(at).level(max(level.sub(1), 0)).rgb;
      sum.addAssign(mix(sharp, soft, min(level, 1)));
    }
    const round = small.sample(seen.xy).level(level.add(1.5)).rgb;
    const mean = sum.mul(0.25).toVar();
    const crisp = max(mean.add(mean.sub(round).mul(min(log2(max(seen.z, 1)), 1).mul(CRISP))), 0);
    // A scene has no ground to fade into, only the colour of the place at large.
    const lost = scenic ? small.sample(seen.xy).level(PLACE).rgb : ground(seen.xy);
    return vec4(mix(crisp, lost, smoothstep(LOST[0], LOST[1], seen.z)), 1);
  })();

  // The ridge is aimed at where the camera sees it, or at the middle where it is out of sight.
  let aimed = false;
  function follow({ dt, shared }) {
    const u = shared.ridge?.u;
    let x = NaN;
    let y = NaN;
    if (u?.rows && u.spacing && camera) {
      const e = camera.viewProjection.value.elements;
      const z = -(u.rows.value - 1) * u.spacing.value * BACK;
      const w = e[11] * z + e[15];
      if (w > 0) {
        x = 0.5 + ((e[8] * z + e[12]) / w) * 0.5;
        y = 0.5 - ((e[9] * z + e[13]) / w) * 0.5;
      }
    }
    const held = (value, [low, high]) => (Number.isFinite(value) ? Math.min(high, Math.max(low, value)) : (low + high) / 2);
    const share = aimed ? 1 - Math.exp(-dt / FOLLOW) : 1;
    aimed = true;
    aim.value.x += (held(x, ACROSS) - aim.value.x) * share;
    aim.value.y += (held(y, DOWN) - aim.value.y) * share;
  }

  function frame(tick) {
    follow(tick);
    each?.(tick);
  }

  // The backdrop is folded with everything else, and a filter after this one is told so.
  return { output: handOn(output, (at) => ground(look(at).xy)), frame, dispose: () => small.dispose() };
}

// A map made of a complex logarithm lays the picture round points of the screen: across the
// picture is once round a point, up and down it is nearer to and further from it. This is what
// such maps share: which part of the picture is laid, `reach` of its height and `width` of its
// width, and how large. `times` is how often the width goes into half a turn.
export function laidRound({ whole, aim }, { times, width, reach }) {
  // The picture's width and height, in units of its shorter side, and how much of it goes by
  // for each unit of the logarithm.
  const scale = whole.x.mul(width).mul(times).div(Math.PI);
  const tall = whole.y.mul(reach);
  // How much of the logarithm the height covers.
  const deep = tall.div(scale);
  const top = clamp(aim.y.sub(reach / 2), 0, 1 - reach);
  return {
    scale,
    deep,
    // The point of the picture at `round` (radians) and `out` (0 at the picture's top edge, 1
    // at its bottom, and on from there mirrored for ever).
    at: (round, out) => vec2(
      mirrored(round.mul(times).div(Math.PI)).sub(0.5).mul(width).add(0.5),
      mirrored(out).mul(reach).add(top),
    ),
  };
}
