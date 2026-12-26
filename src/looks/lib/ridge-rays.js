// Rays through the ridge as it stands this very frame, for scenes whose surfaces mirror and
// shade one another: where a ray meets the ridge's sheet, the balls and the boxes a scene
// lists, how much of a light the ridge hides from a point, and how much of the sky it does.
//
// The ridge is a heightfield, so a ray is walked over it from above. The sheet's own table
// of levels (see line-sheet.js) is laid out afresh each frame on an even grid in the world
// (`heights`), with its slopes beside it (`slopes`), and then the highest point of each
// block of that grid is kept in a small table (`blocks`) and the highest of each block of
// blocks in a smaller one (`regions`). A ray that passes over a block's highest point skips
// the whole block; only where it dips under one is the surface itself looked at. All of it
// is fragment passes and texture reads, so it runs on WebGPU and WebGL 2 alike, and nothing
// is kept from one frame to the next, so what is mirrored never trails the sound.
//
// The rays keep to the flat shape with its rows flowing away from the camera, laid out as
// the sheet lays them, the apron and the live row's own place included.
import { FloatType, HalfFloatType, LinearFilter, MeshBasicNodeMaterial, NearestFilter, QuadMesh, RenderTarget, Vector4 } from 'three/webgpu';
import { Break, Fn, If, Loop, abs, atan, clamp, dot, exp, float, floor, fract, int, ivec2, max, min, mix, select, sign, smoothstep, sqrt, texture, textureLoad, uniform, uniformArray, uv, vec2, vec3, vec4 } from 'three/tsl';

// The grid the ridge is laid out on, in texels: across the rows, and from the front of the
// apron to the last row; and as fine as a scene may ask for, where thin crisp things on the
// ridge are mirrored. It is cut into this many blocks each way whichever it is, and a region
// is this many blocks a side.
const GRID = [256, 384];
const FINE_GRID = [512, 768];
const BLOCKS_ACROSS = 32;
const BLOCKS_BACK = 48;
const REGION = 8;
const REGIONS_ACROSS = BLOCKS_ACROSS / REGION;
const REGIONS_BACK = BLOCKS_BACK / REGION;
// The most blocks and regions one ray looks at, the points it looks for the surface at
// inside a block it dips into, and how many times it then closes in on where they met.
export const RAY_STEPS = 40;
const LOOKS = 6;
const CLOSER = 3;
// How many times it closes in on the lowest of a dip between two looks.
const DIPS = 4;
// How far over a crest a ray has to be taken to pass, in world units, for it to be let go.
const MISSED = 0.15;
// The most balls and boxes a scene may list.
export const MOST_BALLS = 24;
export const MOST_BOXES = 8;
// What a ray that meets nothing is given as its distance, in world units.
export const NOWHERE = 1e5;
// How many points the way to a light is looked over at for a shadow, how much closer
// together they are near its start (a power), and how far the ridge can throw one.
const SHADOW_LOOKS = 14;
const SHADOW_BUNCHED = 1.6;
const SHADOW_REACH = 44;
// How far from a point the ridge round it is looked at for how much of the sky it hides.
const NEARBY = [0.35, 1.1];
// The size of the table of that, in texels.
const HOLLOWS = [256, 192];
// How far either side of a point its bend is taken over, in world units.
const BENT_OVER = 0.12;

// The table of the sun's shade reaches this far past the ridge's sides and in front of it, in
// world units, where shadows fall; its size, in texels; the first step it takes towards the
// sun, in world units, and how many times that is doubled; and the softest a shadow's edge
// is where it begins, half its height in world units.
const SHADE_BESIDE = 7;
const SHADE_BEFORE = 20;
const SHADE_ACROSS = 384;
const SHADE_BACK = 384;
const SHADE_STEP = 0.17;
const SHADE_DOUBLES = 8;
const SHADE_EDGE = 0.05;
// The lowest a shadow is said to stand, a little under the ground: were it lower where there
// is none, the table would drop too far from one texel to the next to be read between them.
const SHADE_LEAST = -0.25;

// What a function of the shader is called, gives and takes. With this said it is written into
// the shader once and called, where otherwise it is written out afresh at every use, which
// makes the shaders longer and, on WebGL 2, slower to compile.
export const taking = (name, type, inputs) => ({ name, type, inputs: Object.entries(inputs).map(([of, kind]) => ({ name: of, type: kind })) });

// `sun`, for a scene lit by one from a fixed way, is `{ way, rises, wide }`: the way to it
// over the ground, `[x, z]` of length 1, how steeply it stands over that, as a slope, and how
// far it reaches either side of its middle, as a slope too. `fine` lays the ridge out on the
// finer grid.
export function createRidgeRays(ridge, { sun = null, fine = false } = {}) {
  const [ACROSS, BACK] = fine ? FINE_GRID : GRID;
  const BLOCK = ACROSS / BLOCKS_ACROSS;
  const target = (width, height, type, filter) => new RenderTarget(width, height, { type, depthBuffer: false, magFilter: filter, minFilter: filter, generateMipmaps: false });
  // Whole floats: the slopes are differences of neighbours, which anything coarser shows as facets.
  const heights = target(ACROSS, BACK, FloatType, NearestFilter);
  // The height, the slope along x and along z, and the level that gave the height.
  const slopes = target(ACROSS, BACK, HalfFloatType, LinearFilter);
  const blocks = target(BLOCKS_ACROSS, BLOCKS_BACK, HalfFloatType, NearestFilter);
  const regions = target(REGIONS_ACROSS, REGIONS_BACK, HalfFloatType, NearestFilter);

  const hollows = target(...HOLLOWS, HalfFloatType, LinearFilter);
  const shades = sun ? [0, 1].map(() => target(SHADE_ACROSS, SHADE_BACK, HalfFloatType, LinearFilter)) : [];

  // Half the ridge's width, the z of its near and far edges, and a height over all of it.
  const half = uniform(8);
  const near = uniform(0);
  const far = uniform(-10);
  const top = uniform(10);
  const spanBack = near.sub(far);

  // ---- the tables --------------------------------------------------------------------

  // Makes the passes that lay the ridge out, from what the sheet knows of itself:
  // `{ levelAt(v, j), rowOf(v), apron, hidden, points, dent }`, `levelAt` the sheet's level
  // at point `j` of its row `v`, counted from the apron's front, `rowOf` that row as
  // `rowAt` in ridge-mesh.js describes it, `hidden` whether the newest history row is
  // folded away, and `dent(along, row)` what the scene adds to the height, if anything.
  // Gives back `{ table, quad, material, lent }` for each, in the order to draw them.
  function survey({ levelAt, rowOf, apron, hidden, points, dent = null }) {
    const { u } = ridge;
    const pass = (table, colour) => {
      const material = new MeshBasicNodeMaterial();
      material.colorNode = colour;
      return { table, quad: new QuadMesh(material), material, lent: true };
    };
    const texelOf = (across, back) => ivec2(int(floor(uv().x.mul(across))), int(floor(uv().y.mul(back))));

    const lay = Fn(() => {
      const along = uv().x;
      const z = near.sub(uv().y.mul(spanBack)).toVar();
      // The two rows of the sheet the point lies between, and how far from the first.
      const live = rowOf(int(apron)).z.toVar();
      const first = select(hidden, float(2), float(1)).toVar();
      const firstZ = first.sub(1).add(ridge.phase).mul(u.spacing).negate().toVar();
      const v0 = float(0).toVar();
      const v1 = float(0).toVar();
      const t = float(0).toVar();
      If(z.greaterThanEqual(live), () => {
        const ahead = clamp(z.sub(live).div(u.spacing), 0, apron).toVar();
        v0.assign(float(apron).sub(floor(ahead)));
        v1.assign(max(v0.sub(1), 0));
        t.assign(fract(ahead));
      }).ElseIf(z.greaterThanEqual(firstZ), () => {
        v0.assign(float(apron));
        v1.assign(first.add(apron));
        t.assign(live.sub(z).div(max(live.sub(firstZ), 1e-4)));
      }).Else(() => {
        const k = z.negate().div(u.spacing).sub(ridge.phase).add(1).toVar();
        v0.assign(floor(k).add(apron));
        v1.assign(v0.add(1));
        t.assign(fract(k));
      });
      const last = max(u.rows.sub(1), 0).add(apron);
      const at = along.mul(points - 1).toVar();
      const j = int(min(floor(at), points - 2)).toVar();
      const s = at.sub(float(j)).toVar();
      const levelOn = (v) => {
        const row = int(clamp(v, 0, last)).toVar();
        const level = mix(levelAt(row, j), levelAt(row, j.add(1)), s);
        return vec2(level.mul(rowOf(row).rise), level).mul(v.lessThanEqual(last).select(1, 0));
      };
      const met = mix(levelOn(v0), levelOn(v1), t).toVar();
      if (dent) met.x.addAssign(dent(along, { z }));
      return vec4(met, 0, 1);
    });

    const lean = Fn(() => {
      const at = texelOf(ACROSS, BACK).toVar();
      const read = (dx, dz) => textureLoad(heights.texture, ivec2(clamp(at.x.add(dx), 0, ACROSS - 1), clamp(at.y.add(dz), 0, BACK - 1))).xy;
      const here = read(0, 0).toVar();
      const stepX = half.mul(2 / ACROSS);
      const stepZ = spanBack.div(BACK);
      // Over the same stretch of the world on either grid. Along z the rows lie further apart
      // than the texels, and a slope taken closer would step from one row to the next.
      const by = fine ? 2 : 1;
      const alongX = (fine ? read(2, 0).x.sub(read(-2, 0).x).add(read(1, 0).x.sub(read(-1, 0).x)).div(3) : read(1, 0).x.sub(read(-1, 0).x)).div(stepX.mul(2));
      const alongZ = read(0, -2 * by).x.sub(read(0, 2 * by).x).add(read(0, -by).x.sub(read(0, by).x)).div(stepZ.mul(6 * by));
      return vec4(here.x, alongX, alongZ, here.y);
    });

    // The highest of a block of `size` a side, with the texels `rim` round it that a
    // filtered read inside it reaches.
    const highest = (from, across, back, width, height, size, rim) => Fn(() => {
      const at = texelOf(width, height).mul(size).toVar();
      const most = float(-10).toVar();
      Loop({ start: int(-rim), end: int(size + rim), type: 'int', condition: '<', name: 'q' }, ({ q }) => {
        Loop({ start: int(-rim), end: int(size + rim), type: 'int', condition: '<', name: 'p' }, ({ p }) => {
          most.assign(max(most, textureLoad(from, ivec2(clamp(at.x.add(p), 0, across - 1), clamp(at.y.add(q), 0, back - 1))).x));
        });
      });
      return vec4(most, 0, 0, 1);
    });

    // How open the sky is over each point of the ridge, 1 with nothing round it, from how high
    // the ridge stands round about.
    const hollow = Fn(() => {
      const at = uv();
      const p = vec3(at.x.mul(2).sub(1).mul(half), 0, near.sub(at.y.mul(spanBack))).toVar();
      const y = heightAt(p).toVar();
      let sum = float(0);
      for (const r of NEARBY) {
        for (const [x, z] of [[1, 0.4], [-0.4, 1], [-1, -0.4], [0.4, -1]]) {
          sum = sum.add(clamp(heightAt(p.add(vec3(x * r, 0, z * r))).sub(y).div(r), 0, 2.5));
        }
      }
      return vec4(exp(sum.mul(-0.7 / (NEARBY.length * 4))), 0, 0, 1);
    });

    // The height the ridge's shadow reaches over each point of the ground, and how far off
    // what throws it stands. It is found by doubling: the first pass looks one short step
    // towards the sun, and each after it takes the higher of what it has and what the point
    // twice as far off has, less what the light falls on the way. So nothing on the way is
    // stepped over, however far off it is.
    const nearest = Fn(() => {
      const from = groundOf(uv()).toVar();
      const spot = from.add(vec2(...sun.way).mul(SHADE_STEP));
      return vec4(heightAt(vec3(spot.x, 0, spot.y)).sub(SHADE_STEP * sun.rises).max(SHADE_LEAST), SHADE_STEP, 0, 1);
    });
    // The step is a uniform, so that the passes share one shader instead of having one each.
    const further = (was, step, falls) => Fn(() => {
      const here = texture(was.texture, uv(), 0).toVar();
      const at = shadeAt(groundOf(uv()).add(vec2(...sun.way).mul(step))).toVar();
      const there = texture(was.texture, clamp(at, 0, 1), 0).toVar();
      const reach = there.x.sub(falls).toVar();
      const inside = at.x.greaterThan(0).and(at.x.lessThan(1)).and(at.y.greaterThan(0)).and(at.y.lessThan(1));
      return select(inside.and(reach.greaterThan(here.x)), vec4(reach, there.y.add(step), 0, 1), vec4(here.xy, 0, 1));
    });
    // Last it is softened across the way of the light, by as much as the sun's width blurs an
    // edge that far off, as a shadow's side would otherwise be a step from texel to texel.
    const softened = (was) => Fn(() => {
      const at = ivec2(int(floor(uv().x.mul(SHADE_ACROSS))), int(floor(uv().y.mul(SHADE_BACK)))).toVar();
      const read = (dx) => textureLoad(was.texture, ivec2(clamp(at.x.add(dx), 0, SHADE_ACROSS - 1), at.y)).xy;
      const beside = [-4, -3, -2, -1, 0, 1, 2, 3, 4].map((dx) => ({ dx, value: read(dx).toVar() }));
      let off = float(0);
      for (const { value } of beside) off = max(off, select(value.x.greaterThan(0), value.y, float(0)));
      const wide = clamp(off.mul(sun.wide).div(half.add(SHADE_BESIDE).mul(2 / SHADE_ACROSS)), 0.4, 3).toVar();
      let sum = vec2(0);
      let share = float(0);
      for (const { dx, value } of beside) {
        const part = exp(float(-0.5 * dx * dx).div(wide.mul(wide)));
        sum = sum.add(value.mul(part));
        share = share.add(part);
      }
      return vec4(sum.div(share), 0, 1);
    });
    const shadows = () => {
      const list = [pass(shades[(SHADE_DOUBLES + 1) % 2], nearest())];
      for (let k = 0; k < SHADE_DOUBLES; k++) {
        const [was, into] = (SHADE_DOUBLES - k) % 2 ? [shades[0], shades[1]] : [shades[1], shades[0]];
        const step = SHADE_STEP * 2 ** k;
        list.push(pass(into, further(was, uniform(step), uniform(step * sun.rises))()));
      }
      list.push(pass(shades[0], softened(shades[1])()));
      return list;
    };

    return [
      pass(heights, lay()),
      pass(slopes, lean()),
      pass(hollows, hollow()),
      ...(sun ? shadows() : []),
      pass(blocks, highest(heights.texture, ACROSS, BACK, BLOCKS_ACROSS, BLOCKS_BACK, BLOCK, 1)()),
      pass(regions, highest(blocks.texture, BLOCKS_ACROSS, BLOCKS_BACK, REGIONS_ACROSS, REGIONS_BACK, REGION, 0)()),
    ];
  }

  // Brings the grid to the ridge as it is set out this frame. Call it before the tables are drawn.
  function follow({ apron }) {
    const { u } = ridge;
    half.value = (ridge.WIDTH * ridge.wide.value) / 2;
    far.value = -(Math.max(u.rows.value - 1, 1) * u.spacing.value);
    // The front edge is moved out by up to a texel, so that a line of texels lies just on the
    // live row, at a z of 0: its crest is a crease, and between two texels it would be cut off.
    const front = (apron + 1) * u.spacing.value;
    const texel = Math.ceil((front / (front - far.value)) * BACK - 0.5) + 0.5;
    near.value = (-far.value * texel) / (BACK - texel);
    // Rows stand at most this high: the loudest level the ridge's shaping lets through, with room.
    top.value = u.peak.value * ridge.HEIGHT * Math.max(u.depthScale.value, 1) * 1.6 + 1;
  }

  // Where the ground at `spot`, its x and z, is in the table of the sun's shade, and back.
  const shadeAt = (spot) => vec2(spot.x.div(half.add(SHADE_BESIDE)).mul(0.5).add(0.5), near.add(SHADE_BEFORE).sub(spot.y).div(spanBack.add(SHADE_BEFORE)));
  const groundOf = (at) => vec2(at.x.mul(2).sub(1).mul(half.add(SHADE_BESIDE)), near.add(SHADE_BEFORE).sub(at.y.mul(spanBack.add(SHADE_BEFORE))));

  // ---- the ridge ---------------------------------------------------------------------

  const gridAt = (x, z) => vec2(x.add(half).div(half.mul(2)), near.sub(z).div(spanBack));
  // 1 over the ridge, 0 off its edges.
  const over = (at) => select(at.x.greaterThan(0).and(at.x.lessThan(1)).and(at.y.greaterThan(0)).and(at.y.lessThan(1)), float(1), float(0));
  // The surface at the world point `p`: its height, its slope along x and z, and its level,
  // all 0 off the ridge.
  const surfaceAt = (p) => {
    const at = gridAt(p.x, p.z).toVar();
    return texture(slopes.texture, clamp(at, 0, 1), 0).mul(over(at));
  };
  const heightAt = (p) => surfaceAt(p).x;

  // How far along the ray from `o` along `d` it goes under the ridge's surface, no further
  // than `reach`; NOWHERE where it does not.
  const march = Fn(([o, d, reach]) => {
    const met = float(NOWHERE).toVar();
    // The stretch of the ray inside the box the ridge stands in.
    const way = select(abs(d).lessThan(vec3(1e-5)), vec3(1e-5), d).toVar();
    const a = vec3(half.negate(), -0.5, far).sub(o).div(way).toVar();
    const b = vec3(half, top, near).sub(o).div(way).toVar();
    const lo = min(a, b).toVar();
    const hi = max(a, b).toVar();
    const t = max(max(lo.x, lo.y), max(lo.z, 0)).toVar();
    const end = min(min(hi.x, hi.y), min(hi.z, reach)).toVar();
    // The ray in blocks: where it is at a distance of 0, and how fast it crosses them.
    const from = gridAt(o.x, o.z).mul(vec2(BLOCKS_ACROSS, BLOCKS_BACK)).toVar();
    const speed = vec2(way.x.div(half.mul(2)).mul(BLOCKS_ACROSS), way.z.negate().div(spanBack).mul(BLOCKS_BACK)).toVar();
    const ahead = select(speed.greaterThan(vec2(0)), vec2(1), vec2(0)).toVar();
    // How much further the ray runs in the cell `cell` of cells `size` blocks a side.
    const leaving = (cell, size, at) => {
      const out = cell.add(ahead).mul(size).sub(from).div(speed);
      return max(min(out.x, out.y), at.add(1e-4));
    };
    Loop({ start: int(0), end: int(RAY_STEPS), type: 'int', condition: '<', name: 'step' }, () => {
      If(t.greaterThanEqual(end), () => { Break(); });
      // A touch over the edge the last step ended on, whichever way the ray crosses it: one
      // that runs along an edge would otherwise stay on it until its steps ran out.
      const at = from.add(speed.mul(t)).add(ahead.mul(2e-3).sub(1e-3)).toVar();
      const region = floor(at.div(REGION)).toVar();
      const out = min(leaving(region, float(REGION), t), end).toVar();
      const lowest = o.y.add(way.y.mul(select(way.y.lessThan(0), out, t))).toVar();
      const high = textureLoad(regions.texture, ivec2(clamp(int(region.x), 0, REGIONS_ACROSS - 1), clamp(int(region.y), 0, REGIONS_BACK - 1))).x;
      If(lowest.lessThan(high), () => {
        const block = floor(at).toVar();
        out.assign(min(leaving(block, float(1), t), end));
        lowest.assign(o.y.add(way.y.mul(select(way.y.lessThan(0), out, t))));
        const tall = textureLoad(blocks.texture, ivec2(clamp(int(block.x), 0, BLOCKS_ACROSS - 1), clamp(int(block.y), 0, BLOCKS_BACK - 1))).x;
        If(lowest.lessThan(tall), () => {
          // It may meet the surface in here: look along it for where it goes from over to under.
          // `clear` is how far over the surface the last look was, and `falls` how fast the
          // ray was nearing it there, by the surface's slope: where it nears at one look and
          // draws away at the next it may have dipped under between the two, over a narrow
          // crest, and the lowest of the dip is looked at as well.
          const overAt = (s) => {
            const p = o.add(way.mul(s)).toVar();
            const there = surfaceAt(p).toVar();
            return vec2(p.y.sub(there.x), way.y.sub(there.y.mul(way.x)).sub(there.z.mul(way.z)));
          };
          const above = t.toVar();
          const first = overAt(t).toVar();
          const clear = first.x.toVar();
          const falls = first.y.toVar();
          Loop({ start: int(1), end: int(LOOKS + 1), type: 'int', condition: '<', name: 'look' }, ({ look }) => {
            const s = mix(t, out, float(look).div(LOOKS)).toVar();
            const now = overAt(s).toVar();
            const gap = now.x.toVar();
            const under = s.toVar();
            If(clear.greaterThan(0).and(gap.greaterThanEqual(0)).and(falls.lessThan(0)).and(now.y.greaterThan(0)), () => {
              // Closed in on from both sides by where the two slopes would cross, which is
              // the crest itself where it is a crease. A rounded one is never lower than
              // that crossing, so a ray that is over it there has missed.
              const from = vec3(above, clear, falls).toVar();
              const to = vec3(s, now).toVar();
              Loop({ start: int(0), end: int(DIPS), type: 'int', condition: '<', name: 'dip' }, () => {
                const wide = to.x.sub(from.x).toVar();
                const cross = clamp(to.y.sub(from.y).sub(to.z.mul(wide)).div(from.z.sub(to.z).mul(wide)), 0.02, 0.98).mul(wide).toVar();
                If(from.y.add(from.z.mul(cross)).greaterThan(MISSED), () => { Break(); });
                const low = from.x.add(cross).toVar();
                const lowest = overAt(low).toVar();
                If(lowest.x.lessThan(gap), () => {
                  under.assign(low);
                  gap.assign(lowest.x);
                });
                If(lowest.x.lessThan(0), () => { Break(); });
                If(lowest.y.lessThan(0), () => {
                  from.assign(vec3(low, lowest));
                }).Else(() => {
                  to.assign(vec3(low, lowest));
                });
              });
            });
            If(gap.lessThan(0).and(clear.greaterThan(0)), () => {
              Loop({ start: int(0), end: int(CLOSER), type: 'int', condition: '<', name: 'closer' }, () => {
                const guess = mix(above, under, clamp(clear.div(max(clear.sub(gap), 1e-5)), 0.05, 0.95)).toVar();
                const q = o.add(way.mul(guess)).toVar();
                const there = q.y.sub(heightAt(q)).toVar();
                If(there.lessThan(0), () => {
                  under.assign(guess);
                  gap.assign(there);
                }).Else(() => {
                  above.assign(guess);
                  clear.assign(there);
                });
              });
              met.assign(mix(above, under, clamp(clear.div(max(clear.sub(gap), 1e-5)), 0, 1)));
              Break();
            });
            above.assign(s);
            clear.assign(gap);
            falls.assign(now.y);
          });
        });
      });
      If(met.lessThan(NOWHERE), () => { Break(); });
      t.assign(out);
    });
    return met;
  }).setLayout(taking('rayMeetsRidge', 'float', { o: 'vec3', d: 'vec3', reach: 'float' }));

  // ---- balls and boxes ---------------------------------------------------------------

  // Each ball's middle and radius, and its colour with how it answers light: 1 for polished
  // metal, 0 for something matt under a gloss. Each box's middle and half its size.
  const places = uniformArray(Array.from({ length: MOST_BALLS }, () => new Vector4(0, -1000, 0, 0)), 'vec4');
  const paints = uniformArray(Array.from({ length: MOST_BALLS }, () => new Vector4(1, 1, 1, 0)), 'vec4');
  const balls = uniform(0, 'int');
  const boxAt = uniformArray(Array.from({ length: MOST_BOXES }, () => new Vector4()), 'vec4');
  const boxHalf = uniformArray(Array.from({ length: MOST_BOXES }, () => new Vector4()), 'vec4');
  const boxes = uniform(0, 'int');

  // Lists the balls there are this frame: `[{ x, y, z, radius, colour, metal }]`.
  function listBalls(list) {
    const n = Math.min(list.length, MOST_BALLS);
    for (let i = 0; i < n; i++) {
      const { x, y, z, radius, colour, metal } = list[i];
      places.array[i].set(x, y, z, radius);
      paints.array[i].set(colour[0], colour[1], colour[2], metal ? 1 : 0);
    }
    balls.value = n;
  }
  // Lists the boxes, each `{ at: [x, y, z], half: [x, y, z] }`, square to the world.
  function listBoxes(list) {
    const n = Math.min(list.length, MOST_BOXES);
    for (let i = 0; i < n; i++) {
      boxAt.array[i].set(...list[i].at, 0);
      boxHalf.array[i].set(...list[i].half, 0);
    }
    boxes.value = n;
  }

  // The nearest ball the ray meets from outside, no nearer than a hair: its distance
  // (NOWHERE for none) and its number.
  const meetBalls = Fn(([o, d]) => {
    const best = vec2(NOWHERE, -1).toVar();
    Loop({ start: int(0), end: balls, type: 'int', condition: '<', name: 'ball' }, ({ ball }) => {
      const at = places.element(ball);
      const to = o.sub(at.xyz).toVar();
      const b = dot(to, d).toVar();
      const inside = b.mul(b).sub(dot(to, to).sub(at.w.mul(at.w))).toVar();
      const t = b.negate().sub(sqrt(max(inside, 0))).toVar();
      If(inside.greaterThan(0).and(t.greaterThan(1e-3)).and(t.lessThan(best.x)), () => { best.assign(vec2(t, float(ball))); });
    });
    return best;
  }).setLayout(taking('rayMeetsBalls', 'vec2', { o: 'vec3', d: 'vec3' }));

  // The nearest box the ray meets from outside: its distance, and the way its face looks
  // (as `vec4(normal, distance)`).
  const meetBoxes = Fn(([o, d]) => {
    const best = vec4(0, 1, 0, NOWHERE).toVar();
    const way = select(abs(d).lessThan(vec3(1e-5)), vec3(1e-5), d).toVar();
    Loop({ start: int(0), end: boxes, type: 'int', condition: '<', name: 'box' }, ({ box }) => {
      const to = o.sub(boxAt.element(box).xyz).toVar();
      const mid = to.negate().div(way).toVar();
      const reach = abs(boxHalf.element(box).xyz.div(way)).toVar();
      const enter = mid.sub(reach).toVar();
      const leave = mid.add(reach).toVar();
      const t = max(max(enter.x, enter.y), enter.z).toVar();
      If(t.greaterThan(1e-3).and(t.lessThan(min(min(leave.x, leave.y), leave.z))).and(t.lessThan(best.w)), () => {
        const face = select(enter.greaterThanEqual(vec3(t)), vec3(1), vec3(0)).mul(sign(way)).negate();
        best.assign(vec4(face, t));
      });
    });
    return best;
  }).setLayout(taking('rayMeetsBoxes', 'vec4', { o: 'vec3', d: 'vec3' }));

  // ---- shade -------------------------------------------------------------------------

  // The share of an upright light the ridge leaves in sight of the point `p`: a light that
  // stands over the world point `foot` on x and z, from the height `low` to `high`. The
  // ridge's skyline towards it is found, and what of the light stands over that is what is
  // seen, so the shadow is as soft as the light is tall, with no noise to hide.
  const seenOver = Fn(([p, foot, low, high]) => {
    const across = foot.sub(p.xz).toVar();
    const reach = across.length().toVar();
    const way = across.div(max(reach, 1e-3)).toVar();
    const skyline = float(-10).toVar();
    const most = min(reach, SHADOW_REACH).toVar();
    Loop({ start: int(1), end: int(SHADOW_LOOKS + 1), type: 'int', condition: '<', name: 'far' }, ({ far: n }) => {
      const s = float(n).div(SHADOW_LOOKS).pow(SHADOW_BUNCHED).mul(most).toVar();
      const at = p.xz.add(way.mul(s));
      skyline.assign(max(skyline, heightAt(vec3(at.x, 0, at.y)).sub(p.y).div(s)));
    });
    const hidden = skyline.mul(reach).add(p.y);
    return smoothstep(low, high, hidden).oneMinus();
  }).setLayout(taking('seenOverRidge', 'float', { p: 'vec3', foot: 'vec2', low: 'float', high: 'float' }));

  // How much of what a ball hides of the light `towards` the point `p` is left, for a light
  // `wide` across as a share of its distance: a ball's shadow, sharp where it touches and
  // softer the further it falls.
  const pastBalls = Fn(([p, towards, wide]) => {
    const left = float(1).toVar();
    Loop({ start: int(0), end: balls, type: 'int', condition: '<', name: 'caster' }, ({ caster }) => {
      const at = places.element(caster);
      const to = at.xyz.sub(p).toVar();
      const along = dot(to, towards).toVar();
      const off = to.sub(towards.mul(along)).length();
      const soft = along.mul(wide).max(0.02).toVar();
      const hidden = smoothstep(at.w.sub(soft), at.w.add(soft), off).oneMinus().mul(clamp(at.w.div(soft), 0, 1)).mul(smoothstep(0, at.w, along));
      left.mulAssign(hidden.oneMinus());
    });
    return left;
  }).setLayout(taking('lightPastBalls', 'float', { p: 'vec3', towards: 'vec3', wide: 'float' }));

  // How open the sky over the point `p` is, 1 with nothing round it, for a point on the
  // ridge or over it: the higher over it, the less it stands in the way.
  const openAt = (p) => {
    const at = gridAt(p.x, p.z).toVar();
    const hidden = texture(hollows.texture, clamp(at, 0, 1), 0).x.oneMinus().mul(over(at));
    return hidden.mul(smoothstep(0.1, NEARBY[1], p.y.sub(heightAt(p))).oneMinus()).oneMinus();
  };

  // How much of the sun given as `sun` reaches the point `p`, past the ridge: one look at
  // the table of how high its shadow stands.
  const sunPast = (p) => {
    const at = shadeAt(p.xz).toVar();
    const inside = at.x.greaterThan(0).and(at.x.lessThan(1)).and(at.y.greaterThan(0)).and(at.y.lessThan(1));
    const shade = texture(shades[0].texture, clamp(at, 0, 1), 0).toVar();
    const soft = shade.y.mul(sun.wide).add(SHADE_EDGE);
    return select(inside, smoothstep(shade.x.sub(soft), shade.x.add(soft), p.y), float(1));
  };

  // How far the ridge turns from level to level about the point `p`, as an angle to each
  // world unit along `x`, which is the way its peaks are narrow: how much it opens out a
  // ray that it mirrors.
  const bentAt = (p) => {
    const reach = vec3(BENT_OVER, 0, 0);
    const [a, b] = [surfaceAt(p.sub(reach)).y, surfaceAt(p.add(reach)).y];
    return atan(b).sub(atan(a)).abs().div(BENT_OVER * 2);
  };

  // The dark a ball leaves at the point `p` with the normal `n` where it stands close: the
  // share of the half of the world that `n` faces which the balls fill.
  const underBalls = Fn(([p, n]) => {
    const open = float(1).toVar();
    Loop({ start: int(0), end: balls, type: 'int', condition: '<', name: 'close' }, ({ close }) => {
      const at = places.element(close);
      const to = at.xyz.sub(p).toVar();
      const away = max(to.length(), 1e-3).toVar();
      const share = min(at.w.div(away), 1);
      open.mulAssign(clamp(dot(n, to).div(away).mul(0.5).add(0.5), 0, 1).mul(share.mul(share)).oneMinus());
    });
    return open;
  }).setLayout(taking('openUnderBalls', 'float', { p: 'vec3', n: 'vec3' }));

  function dispose() {
    for (const table of [heights, slopes, hollows, ...shades, blocks, regions]) table.dispose();
  }

  return { survey, follow, march, surfaceAt, heightAt, listBalls, listBoxes, meetBalls, meetBoxes, places, paints, balls, boxes, seenOver, sunPast, pastBalls, underBalls, openAt, bentAt, half, near, far, top, dispose };
}
