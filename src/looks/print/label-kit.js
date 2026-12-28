// What the looks made of labels share: cut-cornered plates measured in the shader, crisp
// edges, and how a layer is laid over the ones below it.
import { AddEquation, CustomBlending, OneFactor, OneMinusSrcAlphaFactor, Vector2 } from 'three/webgpu';
import { abs, clamp, dot, exp, float, max, mix, select, sign, smoothstep, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { drawHand } from './handwriting.js';
import { letter, measure } from './lettering.js';
import { createPage, sheetOf } from './print.js';

// A layer whose colour already has its opacity multiplied in, so that one mark can cover what
// is below it in one place and only add light to it in another (an opacity of 0).
export const LAID = {
  transparent: true, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
};

// The distance from `p` to the edge of a rectangle `half` as wide and high, its corners cut at
// 45 degrees `cut` in from each side: below 0 inside.
export const chamfered = (p, half, cut) => {
  const q = abs(p).sub(half).toVar();
  return max(max(q.x, q.y), q.x.add(q.y).add(cut).mul(Math.SQRT1_2));
};

// Which way the nearest edge of the same plate faces.
export const facing = (p, half, cut) => {
  const q = abs(p).sub(half).toVar();
  const slope = q.x.add(q.y).add(cut).mul(Math.SQRT1_2);
  const flat = select(q.x.greaterThan(q.y), vec2(1, 0), vec2(0, 1));
  return select(slope.greaterThan(max(q.x, q.y)), vec2(Math.SQRT1_2), flat).mul(vec2(sign(p.x), sign(p.y)));
};

// How much of a pixel is inside an edge, `fine` being a device pixel in the same units.
export const inside = (d, fine) => clamp(float(0.5).sub(d.div(fine)), 0, 1);

// A bell curve: 1 at 0 and nearly nothing past 2 either way.
export const bell = (x) => exp(x.mul(x).negate());

// `colour` where it stands out from `ground`, and `instead` where the two are as dark as each other.
export const tellable = (colour, ground, instead) => {
  const weight = vec3(0.2126, 0.7152, 0.0722);
  return mix(instead, colour, smoothstep(0.008, 0.04, abs(dot(colour, weight).sub(dot(ground, weight)))));
};

// `top` laid over `under`, both with their opacity multiplied in.
export const over = (under, top) => under.mul(top.a.oneMinus()).add(top);
export const ink = (colour, opacity) => vec4(colour.mul(opacity), opacity);

// Lines of lettering drawn once on a canvas, to be laid down like decals. `lines` is
// `{ name: [text, face, options] }`, `tall` in the options being the height of its capitals in
// pixels, TALL if not said; `rect(name)` is its place in the texture (bottom left, top right)
// and `aspect(name)` its width over its height, cut close round the capitals. Coverage is in
// the opacity and in red. In place of a text there can be a line written by hand
// (handwriting.js), `tall` from top to bottom, and `more` how much thicker its pen is.
const TALL = 170;
const GAP = 8;
export function createWords(lines, { size = 2048 } = {}) {
  const set = Object.entries(lines).map(([name, [text, face, { tall = TALL, ...rest } = {}]]) => {
    const wide = text.loops ? (tall * text.wide) / text.tall : measure(text, { size: tall, face, ...rest });
    const k = Math.min(1, (size - GAP * 2) / wide);
    return { name, text, face, rest, w: wide * k, h: tall * k };
  }).sort((a, b) => b.h - a.h);
  // In rows, the tallest first.
  const places = {};
  let [x, y, row] = [GAP, GAP, 0];
  for (const one of set) {
    if (x + one.w + GAP > size) [x, y, row] = [GAP, y + row + GAP * 2, 0];
    places[one.name] = { ...one, x, y };
    x += one.w + GAP * 2;
    row = Math.max(row, one.h);
  }
  const high = 2 ** Math.ceil(Math.log2(y + row + GAP));
  const sheet = sheetOf((ctx) => {
    ctx.fillStyle = '#f00';
    for (const { text, face, rest, x: left, y: top, h } of Object.values(places)) {
      if (text.loops) drawHand(ctx, text, left, top, h / text.tall, rest.more);
      else letter(ctx, text, { ...rest, face, size: h, x: left, y: top + h });
    }
  });
  sheet.fit(size, high);
  return {
    texture: sheet.texture,
    aspect: (name) => places[name].w / places[name].h,
    rect: (name) => {
      const at = places[name];
      return [(at.x - 2) / size, 1 - (at.y + at.h + 2) / high, (at.x + at.w + 2) / size, 1 - (at.y - 2) / high];
    },
    dispose: sheet.dispose,
  };
}

// A page for a picture that needs `least` of its height across: where the window is narrower
// than that everything on it is made smaller, to fit, and the page is taller by as much, for
// more of the same above and below. `fit()` works it out and gives `[width, height]`, in the
// page's own units, whenever they have changed, and null otherwise.
export function createFitted(c, least) {
  const seen = uniform(new Vector2(1, 1));
  const share = uniform(1);
  const page = createPage({ ...c, resolution: seen });
  let last = '';
  return {
    ...page, share,
    sheet(colour, options) {
      return page.sheet((p) => colour(vec2(p.x, p.y.div(share))), options);
    },
    marks(most, options) {
      const made = page.marks(most, options);
      made.mesh.material.vertexNode = made.mesh.material.vertexNode.mul(vec4(1, share, 1, 1));
      return made;
    },
    fit() {
      const { x, y } = c.resolution.value;
      const now = `${x} ${y}`;
      if (now === last || !x || !y) return null;
      last = now;
      share.value = Math.min(1, x / y / least);
      seen.value.set(x, y * share.value);
      return [x / (y * share.value), 1 / share.value];
    },
  };
}
