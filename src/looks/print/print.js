// The ground floor of the flat pictures: looks laid straight on the screen like a printed
// sheet instead of standing in the world, each a shape that draws in place of the ridge.
//
// Everything is placed in heights: the picture's middle is the origin, x to the right and y
// up, and 1 is the picture's own height. So y runs from -0.5 to 0.5 and x as far as the
// picture is wide.
//
// Three pieces: `createPage` for sheets that fill the picture and marks set on it, in layers
// that slide over one another as the camera is turned; `createEars` for the sound as so many
// bands, now and as far back as is kept; `sheetOf` for a texture drawn on a canvas.
import {
  CanvasTexture, DataTexture, DynamicDrawUsage, FloatType, InstancedBufferAttribute, InstancedBufferGeometry, LinearFilter,
  LinearMipmapLinearFilter, Mesh, NearestFilter, NoColorSpace, NodeMaterial, PlaneGeometry, RedFormat, Vector2, Vector3,
} from 'three/webgpu';
import {
  attribute, clamp, cos, float, floor, fract, int, ivec2, mix, mod, positionGeometry, sin, smoothstep, textureLoad, uniform, varying, vec2, vec4,
} from 'three/tsl';

// How a flat picture is laid out for the camera: straight on, with room to turn it a little,
// which slides its layers apart.
export const FLAT = { sleeve: false, tilt: 0, framing: 10, target: [0, 0, 0], orbit: { azimuth: [-30, 30], polar: [66, 114] } };

// How far a layer one unit deep slides, in heights, for each unit the camera's gaze leans.
const SLIDES = 0.35;

// `c` is the shape's own context, as its `extras` is handed it.
//
//   aspect      the picture's width over its height, a node
//   px          one CSS pixel in heights, a node
//   sheet(colour, options)   a sheet over the whole picture; `colour(p)` is given the point
//                            in heights and gives a colour (vec3 or vec4)
//   marks(most, options)     many small rectangles in one draw, set from ordinary code
//   frame()     call once a frame, before anything reads the layers' slide
//   group       holds nothing of itself: add what is made to the shape's own group
//
// `depth` in either's options is how far behind the page (above 0) or in front (below 0) it
// lies, for the slide. `order` is what it is drawn over: lower first.
export function createPage(c) {
  const aspect = c.resolution.x.div(c.resolution.y);
  const px = c.pixelRatio.div(c.resolution.y);
  const slide = uniform(new Vector2());
  const gaze = new Vector3();
  const made = [];

  const plain = ({ transparent = true, ...rest } = {}) => {
    const material = new NodeMaterial();
    material.transparent = transparent;
    material.depthTest = false;
    material.depthWrite = false;
    material.fog = false;
    material.lights = false;
    Object.assign(material, rest);
    return material;
  };
  // Where a point in heights lands in clip space, for a layer `depth` deep.
  const onPage = (at, depth = 0) => {
    const moved = at.add(slide.mul(float(depth).mul(SLIDES)));
    return vec4(moved.x.mul(2).div(aspect), moved.y.mul(2), 0.5, 1);
  };

  function sheet(colour, { order = 0, depth = 0, transparent = false, material: flags = {} } = {}) {
    const geometry = new PlaneGeometry(2, 2);
    const material = plain({ transparent, ...flags });
    material.vertexNode = vec4(positionGeometry.xy, 0.5, 1);
    const p = varying(positionGeometry.xy.mul(vec2(aspect.mul(0.5), 0.5)).sub(slide.mul(float(depth).mul(SLIDES))));
    const out = colour(p);
    material.fragmentNode = transparent ? vec4(out) : vec4(out.rgb ?? out, 1);
    const mesh = new Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    made.push(geometry, material);
    return mesh;
  }

  // Rectangles, up to `most` of them. `colour(q)` gives each pixel's colour with its opacity
  // (vec4, not multiplied together), from
  //   q.at      where in the rectangle, 0 to 1 from its bottom left
  //   q.from    the same in heights from its middle, before it was turned
  //   q.size    the rectangle's width and height, in heights
  //   q.a, q.b  four numbers of its own each, as set
  //   q.n       its number
  // `move(m)`, if given, works in the vertex stage: handed `{ at, size, turn, a, b, n }` it
  // gives back any of `at`, `size` and `turn` changed, for marks the sound moves on the GPU.
  // `set(i, { x, y, w, h, turn, a, b })` places one, and `count(n)` says how many are drawn.
  function marks(most, { colour, move = null, order = 1, depth = 0, material: flags = {} }) {
    const geometry = new InstancedBufferGeometry();
    const corner = new PlaneGeometry(1, 1);
    geometry.setAttribute('position', corner.getAttribute('position'));
    geometry.setIndex(corner.getIndex());
    const held = Object.fromEntries(['box', 'own', 'more', 'spun'].map((name) => {
      const made = new InstancedBufferAttribute(new Float32Array(most * 4), 4).setUsage(DynamicDrawUsage);
      geometry.setAttribute(name, made);
      return [name, made];
    }));
    for (let i = 0; i < most; i++) held.spun.array[i * 4 + 1] = i;
    geometry.instanceCount = 0;
    const [box, own, more, spun] = ['box', 'own', 'more', 'spun'].map((name) => attribute(name, 'vec4'));
    const asSet = { at: box.xy, size: box.zw, turn: spun.x, a: own, b: more, n: spun.y };
    const now = { ...asSet, ...(move?.(asSet) ?? {}) };
    const from = positionGeometry.xy.mul(now.size);
    const [s, k] = [sin(now.turn), cos(now.turn)];
    const turned = vec2(from.x.mul(k).sub(from.y.mul(s)), from.x.mul(s).add(from.y.mul(k)));
    const material = plain(flags);
    material.vertexNode = onPage(now.at.add(turned), depth);
    material.fragmentNode = vec4(colour({
      at: varying(positionGeometry.xy.add(0.5)), from: varying(from), size: varying(now.size), a: varying(own), b: varying(more), n: varying(spun.y),
    }));
    const mesh = new Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    made.push(geometry, material, corner);
    return {
      mesh,
      count(n) {
        geometry.instanceCount = Math.min(n, most);
      },
      set(i, { x = 0, y = 0, w = 0, h = 0, turn = 0, a = null, b = null }) {
        held.box.setXYZW(i, x, y, w, h);
        held.spun.setX(i, turn);
        if (a) held.own.array.set(a, i * 4);
        if (b) held.more.array.set(b, i * 4);
        for (const each of Object.values(held)) each.needsUpdate = true;
      },
    };
  }

  return {
    aspect, px, slide, onPage, plain, sheet, marks,
    frame() {
      const e = c.camera.world.value.elements;
      gaze.set(-e[8], -e[9], -e[10]);
      slide.value.set(gaze.x, gaze.y).clampScalar(-1, 1);
    },
    dispose() {
      for (const each of made) each.dispose();
    },
  };
}

// A stretch's recent loudest is forgotten over this many seconds, and never taken as less
// than LEAST (in the ridge's levels), so near silence does not fill the picture.
const FORGET = 5;
const LEAST = 0.16;

// The sound as `bands` stretches of the spectrum, bass first, each against its own recent
// loudest, so 1 is as loud as it has been lately whatever stretch it is. A stretch reads its
// loudest point, on the frame it is heard. `keeps` is how many past rows are held; they are
// cut as the ridge's own are, so the speed setting sets their pace.
//
//   update(ridge, dt)   once a frame
//   now                 the levels this frame, for ordinary code
//   heard(band)         the live level in a shader, `band` 0 to 1 across, smooth between
//   at(band, back)      the level `back` rows ago (a float, 0 the live row) the same way:
//                       a picture that reads it at a fixed place sees the rows go by smoothly
//   step(i, back)       the level of band number `i` (int) with no smoothing across
//   was(i, back)        band number `i` `back` rows ago (a float) for ordinary code, smooth
//                       between rows
//   phase, cuts         as the ridge's own
export function createEars(bands, { keeps = 128, forget = FORGET, least = LEAST } = {}) {
  const data = new Float32Array(bands * (keeps + 1));
  const made = new DataTexture(data, bands, keeps + 1, RedFormat, FloatType);
  made.minFilter = NearestFilter;
  made.magFilter = NearestFilter;
  made.generateMipmaps = false;
  made.needsUpdate = true;
  const newest = uniform(1, 'int');
  const phase = uniform(0);
  const cuts = uniform(0);
  const now = data.subarray(0, bands);
  const loudest = new Float32Array(bands).fill(least);
  const row = new Float32Array(bands);
  let seen = null;
  let head = 0;

  // The loudest of each stretch of one of the ridge's rows. A stretch narrower than the gap
  // between two of the row's points takes what lies between them.
  function hear(heights, { axis, bands: heardBands }, out) {
    out.fill(0);
    let last = -1;
    let lastValue = 0;
    for (let j = 0; j < heights.length; j++) {
      if (axis[j] < 0) continue;
      const place = Math.min(bands - 1, Math.floor((axis[j] / (heardBands - 1)) * bands));
      if (last >= 0) for (let k = last + 1; k < place; k++) out[k] = Math.max(out[k], lastValue + ((heights[j] - lastValue) * (k - last)) / (place - last));
      if (heights[j] > out[place]) out[place] = heights[j];
      last = place;
      lastValue = heights[j];
    }
  }

  // Row `back` (int) of the texture: 0 the live one, then the newest cut.
  const lineOf = (back) => back.equal(0).select(int(0), mod(newest.sub(back).add(int(keeps * 2)), int(keeps)).add(1));
  const step = (i, back = int(0)) => textureLoad(made, ivec2(i, lineOf(int(back)))).x;
  const across = (band, back) => {
    const x = clamp(float(band), 0, 1).mul(bands).sub(0.5).clamp(0, bands - 1);
    const i = floor(x);
    return mix(step(int(i), back), step(int(i.add(1).min(bands - 1)), back), smoothstep(0, 1, fract(x)));
  };
  // A cut row is `phase` further back than its number says, as the ridge's own are.
  const between = (back, read) => {
    const from = float(back).add(phase.oneMinus()).max(0).toVar();
    const near = floor(from).toVar();
    const early = float(back).lessThan(phase);
    const slid = mix(read(int(near).min(keeps)), read(int(near).add(1).min(keeps)), fract(from));
    // Between the live row and the newest cut one, straight from the one to the other.
    const lead = mix(read(int(0)), read(int(1)), clamp(float(back).div(phase.max(1e-3)), 0, 1));
    return early.select(lead, slid);
  };

  return {
    texture: made, bands, keeps, now, phase, cuts, step,
    heard: (band) => across(band, int(0)),
    at: (band, back) => between(back, (k) => across(band, k)),
    stepAt: (i, back) => between(back, (k) => step(i, k)),
    was(i, back) {
      const line = (k) => data[(k <= 0 ? 0 : ((head - Math.min(k, keeps) + keeps * 2) % keeps) + 1) * bands + i];
      if (back < phase.value) return now[i] + (line(1) - now[i]) * (back / Math.max(phase.value, 1e-3));
      const from = back - phase.value + 1;
      const k = Math.floor(from);
      return line(k) + (line(k + 1) - line(k)) * (from - k);
    },
    update(ridge, dt) {
      if (!ridge) return;
      hear(ridge.grained, ridge, now);
      const kept = Math.exp(-Math.max(dt, 0) / forget);
      for (let i = 0; i < bands; i++) loudest[i] = Math.max(now[i], loudest[i] * kept, least);
      // Rows cut since the last frame, the oldest first; at the start, all there are.
      const fresh = Math.min(seen === null ? keeps : ridge.cuts - seen, keeps);
      for (let k = Math.max(fresh, 0) - 1; k >= 0; k--) {
        hear(ridge.historyRow(k), ridge, row);
        head = (head % keeps) + 1;
        for (let i = 0; i < bands; i++) data[head * bands + i] = Math.min(row[i] / loudest[i], 1);
      }
      seen = ridge.cuts;
      for (let i = 0; i < bands; i++) now[i] /= loudest[i];
      newest.value = head || 1;
      phase.value = ridge.phase;
      cuts.value = ridge.cuts % 1048576;
      made.needsUpdate = true;
    },
    dispose: () => made.dispose(),
  };
}

// A canvas as a texture, read as plain numbers: what is drawn is how much of each ink covers
// a point (red, green and blue are three inks) and never a colour. `draw(ctx, w, h)` paints
// it. `fit(w, h)` sizes and paints it again when the size has changed; a texture keeps the
// size it was first drawn at, so a new size needs `dispose` first.
export function sheetOf(draw, { mipmaps = true, colorSpace = NoColorSpace } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 4;
  const made = new CanvasTexture(canvas);
  made.colorSpace = colorSpace;
  // Without this an ink's edge pixels are handed over at full strength, and every edge is jagged.
  made.premultiplyAlpha = true;
  made.generateMipmaps = mipmaps;
  made.minFilter = mipmaps ? LinearMipmapLinearFilter : LinearFilter;
  made.magFilter = LinearFilter;
  made.anisotropy = 4;
  const paint = () => {
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    draw(ctx, canvas.width, canvas.height);
    made.needsUpdate = true;
  };
  return {
    texture: made, canvas, paint,
    fit(w, h) {
      const [wide, high] = [Math.max(4, Math.round(w)), Math.max(4, Math.round(h))];
      if (canvas.width === wide && canvas.height === high) return false;
      made.dispose();
      canvas.width = wide;
      canvas.height = high;
      paint();
      return true;
    },
    dispose: () => made.dispose(),
  };
}
