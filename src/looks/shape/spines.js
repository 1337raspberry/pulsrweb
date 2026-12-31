// A shelf of records, boxed sets, disc cases and tapes, close enough to read. It runs away to
// the right from right beside the viewer, bass at the near end. Each thing on it shoots out
// towards the viewer as far as its band is loud, on the frame it is heard, so that its cover
// shows and its shadow falls along its neighbours; the loudest is tipped forward too. What is
// printed on a cover is the spectrum at the moment it was filed: every beat a new one is
// pushed in at the near end and shoves the rest along. A lamp swings along the shelf, faster
// with the highs, and rakes the glossy spines. A drop flicks through the whole shelf in one
// ripple, and leaves it in another order.
//
// The shelf is real geometry with a view of its own, not the page's camera, so that it lies on
// the page like a photograph; dragging the page moves the viewer's head a little.
import { BufferAttribute, DataTexture, FloatType, InstancedBufferGeometry, InstancedBufferAttribute, Group, Mesh, NearestFilter, RGBAFormat, RedFormat, Vector3 } from 'three/webgpu';
import { Fn, abs, attribute, clamp, cos, dot, exp, float, floor, fract, int, ivec2, length, max, mix, mod, normalize, positionGeometry, pow, select, sin, smoothstep, step, texture, textureLoad, uniform, varying, vec2, vec3, vec4 } from 'three/tsl';
import { letter, measure } from '../print/lettering.js';
import { mx_noise_float } from '../lib/noise.js';
import { FLAT, createEars, createPage, sheetOf } from '../print/print.js';
import { DETAIL, SHEET, SPINES, dressOf, drawSpine, layOutSpines } from '../print/spines-art.js';
import { COMES, FIRST, createShelf } from '../print/spines-shelf.js';

// How many bands are heard, and how many of them a cover is printed with.
const BANDS = 32;
const PRINTS = 16;
const SLOTS = 64;
// The most boxes drawn, on all three shelves, with the boards, and on the main one alone.
const MOST = 256;
const ROOM = 120;
// Lengths are in record heights. How deep a thing is, how thick a board, how far its lip
// stands out before the spines, and how far apart the shelves are.
const DEEP = 0.96;
const BOARD = 0.062;
const LIP = 0.075;
const APART = 1.2;
// The viewer's eye, at a picture of the shape below, and half the height of the view, as the
// tangent of its angle.
const EYE = [0.02, 0.5, 1.12];
const SHAPE = 1.54;
const VIEW = 0.43;
// How far the eye moves for the page being dragged as far as it goes.
const HEAD = [0.5, 0.3];
// The nearest and the furthest that is drawn.
const NEAR = 0.05;
const FAR = 14;
// How many neighbours a shadow is looked for in.
const CASTS = 7;
// The lamp: how high it hangs and how far before the shelf, how far along it swings either
// way, how fast in radians a second in silence, and how much faster with the highs.
const LAMP = [0.7, 1.25, 0.8];
const SWINGS = 0.95;
const SWAYS = 0.35;
const HASTE = 2.4;
// The settings' values in the look's own preset, against which others are measured.
const OWN = { peak: 0.6, spacing: 0.38, speed: 60, rows: 78, lineWidth: 1.25 };
// The cat's tail that hangs in at the top: how many points it is drawn through, how long and
// how thick it is in picture heights, and where it comes in, as a share of the way across.
const JOINTS = 14;
const TAIL = { long: 0.4, thick: 0.026, across: 0.655 };
const FLICK = 0.22;

const DIVIDERS = ['LOUD', 'LOUDER', 'MISC.', 'MORE MISC.', 'A TO Z-ISH', 'QUIET', 'BORROWED', 'OTHER'];
const STICKERS = ['2.50', 'YES', 'NEW-ISH', '1.00'];

// The slips of card and the price stickers: dividers' words in the left half, one under
// another, and stickers in the right.
function slips(ctx, w, h) {
  ctx.fillStyle = '#f00';
  DIVIDERS.forEach((text, i) => {
    const set = { face: 'tight', weight: 0.19 };
    const high = h / DIVIDERS.length;
    const size = Math.min(high * 0.62, (w * 0.46) / measure(text, { size: 1, ...set }));
    letter(ctx, text, { ...set, x: w * 0.25, y: high * (i + 0.5) + size / 2, size, align: 'centre' });
  });
  STICKERS.forEach((text, i) => {
    const high = h / STICKERS.length;
    const set = { face: 'tight', weight: 0.2 };
    const size = Math.min(high * 0.4, (high * 0.74) / measure(text, { size: 1, ...set }));
    letter(ctx, text, { ...set, x: w * 0.75, y: high * (i + 0.5) + size / 2, size, align: 'centre', lean: 0.1 });
  });
}

// The label along the shelf's lip.
function lipLabels(ctx, w, h) {
  ctx.fillStyle = '#f00';
  const set = { face: 'tight', track: 0.12, size: h * 0.42 };
  ['PLEASE RETURN TO WHERE YOU THINK IT WENT', 'BASS THIS END', 'ALPHABETICAL BY MOOD', 'DO NOT LEAN', 'TREBLE, MIND YOUR HEAD'].forEach((text, i) => letter(ctx, text, { ...set, x: w * (0.09 + i * 0.19), y: h * 0.71 }));
}

// One box as four faces: its front, its left side, its top and its foot. `position` is the
// corner, 0 or 1 each way, and `facing` which face it belongs to.
function boxes(most) {
  const faces = [
    [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]],
    [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]],
    [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]],
    [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]],
  ];
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(faces.flat(2)), 3));
  geometry.setAttribute('facing', new BufferAttribute(new Float32Array(faces.flatMap((_, i) => [i, i, i, i])), 1));
  geometry.setAttribute('number', new InstancedBufferAttribute(new Float32Array(Array.from({ length: most }, (_, i) => i)), 1));
  // Set from the start, because a look made ahead is drawn before its first frame, and WebGPU
  // refuses three's own default of Infinity. Not 0, or nothing would be drawn to compile.
  geometry.instanceCount = most;
  geometry.setIndex(faces.flatMap((_, i) => [0, 1, 2, 0, 2, 3].map((k) => k + i * 4)));
  return geometry;
}

const plainTexture = (data, w, h, format) => {
  const made = new DataTexture(data, w, h, format, FloatType);
  made.minFilter = made.magFilter = NearestFilter;
  made.needsUpdate = true;
  return made;
};

export default {
  name: 'spines',
  ridge: false,
  page: true,
  layout: FLAT,
  place: ({ along, height }) => vec3(along, height, 0),
  extras(c) {
    const group = new Group();
    const page = createPage(c);
    const ears = createEars(BANDS, { keeps: 1 });

    // ---- what is printed ---------------------------------------------------------------
    const places = layOutSpines();
    const art = sheetOf((ctx) => places.forEach(([x, y, w, h], i) => {
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();
      ctx.translate(x, y);
      drawSpine(ctx, i, w, h);
      ctx.restore();
    }));
    const slip = sheetOf(slips);
    const lip = sheetOf(lipLabels);
    art.fit(...SHEET);
    slip.fit(1024, 1024);
    lip.fit(4096, 56);

    // ---- what stands where --------------------------------------------------------------
    // Four rows of numbers for each box: [left, width, height, how far its front is out],
    // [tilt, colours in octal, what it is, the spectrum it was filed with], [foot, how it is laid
    // out, upside down, a number of its own], [its place on the art sheet].
    const facts = new Float32Array(MOST * 4 * 4);
    const factsAt = plainTexture(facts, MOST, 4, RGBAFormat);
    const fact = (i, row) => textureLoad(factsAt, ivec2(int(i), row));
    const filed = new Float32Array(PRINTS * SLOTS);
    const filedAt = plainTexture(filed, PRINTS, SLOTS, RedFormat);
    const count = uniform(1);

    const file = (slot) => {
      for (let k = 0; k < PRINTS; k++) {
        const heard = Math.max(ears.now[k * 2], ears.now[k * 2 + 1]);
        // One filed in silence is printed with a swell of its own.
        filed[slot * PRINTS + k] = heard > 0.02 ? heard : 0.3 + 0.6 * Math.abs(Math.sin(k * (0.35 + (slot % 5) * 0.13) + slot));
      }
      filedAt.needsUpdate = true;
    };
    const shelf = createShelf({ slots: SLOTS, file });

    // ---- the view ------------------------------------------------------------------------
    const eye = uniform(new Vector3(...EYE));
    const right = uniform(new Vector3(1, 0, 0));
    const up = uniform(new Vector3(0, 1, 0));
    const ahead = uniform(new Vector3(0, 0, -1));
    const view = uniform(VIEW);
    const seen = (p) => {
      const from = p.sub(eye).toVar();
      const away = dot(from, ahead).toVar();
      return vec4(dot(from, right).div(view.mul(page.aspect)), dot(from, up).div(view), away.sub(NEAR).mul(FAR / (FAR - NEAR)), away);
    };

    // ---- light -----------------------------------------------------------------------------
    const lamp = uniform(new Vector3(...LAMP));
    const highs = uniform(0);
    // How bold the sound is printed.
    const bold = uniform(1);

    // How much of the lamp reaches `p`, on or before box `i`: each neighbour on the lamp's
    // side may stand in the way, as far out as it is and as high.
    const lit = (p, i, foot) => {
      const toLamp = lamp.sub(p).toVar();
      const way = select(toLamp.x.lessThan(0), float(-1), float(1)).toVar();
      let out = float(1);
      for (let k = 1; k <= CASTS; k++) {
        const j = i.add(way.mul(k)).toVar();
        const there = step(-0.5, j).mul(step(j, count.sub(0.5)));
        const a = fact(clamp(j, 0, count.sub(1)), 0).toVar();
        const b = fact(clamp(j, 0, count.sub(1)), 1).toVar();
        const wall = a.x.add(a.y.mul(step(way, 0)));
        const t = clamp(wall.sub(p.x).div(select(abs(toLamp.x).lessThan(1e-3), way.mul(1e-3), toLamp.x)), 0, 1).toVar();
        const at = p.add(toLamp.mul(t)).toVar();
        const soft = abs(wall.sub(p.x)).mul(0.16).add(0.004).toVar();
        const front = a.w.add(at.y.mul(b.x));
        const behind = smoothstep(soft.negate(), soft, front.sub(at.z).sub(soft.mul(0.6)));
        const below = smoothstep(soft.negate(), soft, a.z.sub(at.y));
        out = out.mul(behind.mul(below).mul(there).oneMinus());
      }
      return mix(1, out, step(abs(foot), 0.5));
    };

    // ---- inks ----------------------------------------------------------------------------
    const lightOf = (ink) => ink.dot(vec3(0.21, 0.72, 0.07));
    const isDark = step(lightOf(c.background), 0.2).toVar();
    const black = vec3(0.012, 0.011, 0.013);
    const white = vec3(0.9, 0.88, 0.83);
    const colours = [c.background, black, ...c.stops, white];
    const role = (n) => colours.reduce((out, colour, i) => select(abs(n.sub(i)).lessThan(0.5), colour, out), vec3(0));
    const digit = (packed, k) => mod(floor(packed.div(8 ** k).add(0.01)), 8);

    const geometry = boxes(MOST);
    const material = page.plain({ transparent: false, depthTest: true, depthWrite: true, side: 2 });
    const number = attribute('number', 'float');
    const facing = attribute('facing', 'float');
    const corner = positionGeometry;
    const A = fact(number, 0);
    const B = fact(number, 1);
    const C = fact(number, 2);
    const deep = corner.z.sub(1).mul(DEEP);
    const high = corner.y.mul(A.z);
    // Tipped about its foot at the front.
    const spot = vec3(
      A.x.add(corner.x.mul(A.y)),
      high.mul(cos(B.x)).sub(deep.mul(sin(B.x))).add(C.x),
      deep.mul(cos(B.x)).add(high.mul(sin(B.x))).add(A.w),
    );
    material.vertexNode = seen(spot);
    const at = varying(vec4(spot, number));
    const own = varying(vec4(corner.x, corner.y, deep.negate(), facing));

    material.fragmentNode = Fn(() => {
      const i = floor(at.w.add(0.5)).toVar();
      const p = at.xyz.toVar();
      const side = floor(own.w.add(0.5)).toVar();
      const a = fact(i, 0).toVar();
      const b = fact(i, 1).toVar();
      const d = fact(i, 2).toVar();
      const place = fact(i, 3).toVar();
      const is = (n) => step(abs(side.sub(n)), 0.5);
      const what = floor(b.z.add(0.5)).toVar();
      const isBoard = step(abs(what.add(2)), 0.5).toVar();
      const isCard = step(abs(what.add(1)), 0.5).toVar();
      const rand = d.w;
      const paper = role(digit(b.y, 0)).toVar();
      // An ink that would not show on its paper is swapped for black or white.
      const shows = (ink, on) => select(length(ink.sub(on)).lessThan(0.25), select(lightOf(on).greaterThan(0.25), black, white), ink);
      const under = shows(role(digit(b.y, 2)), paper).toVar();
      // The title is on the paper, or on a card laid over it.
      const first = shows(role(digit(b.y, 1)), mix(paper, under, step(1.5, d.y))).toVar();
      const inks = [first, under, shows(role(digit(b.y, 3)), under).toVar()];
      const u = mix(own.x, own.x.oneMinus(), d.z).toVar();
      const v = mix(own.y, own.y.oneMinus(), d.z).toVar();
      const width = a.y;
      const height = a.z;
      const heard = (k) => textureLoad(filedAt, ivec2(int(clamp(k, 0, PRINTS - 1)), int(b.w))).x;
      // One pixel in record heights, near enough, for soft edges.
      const fine = length(p.sub(eye)).mul(view).mul(page.px).mul(1.6).toVar();
      const line = (x) => clamp(x.div(fine).negate().add(0.5), 0, 1);

      // ---- the spine ---------------------------------------------------------------------
      const printed = texture(art.texture, vec2(place.x.add(u.mul(place.z)), place.y.add(v.mul(place.w)))).toVar();
      let spine = paper.mul(printed.a.oneMinus()).add(inks[0].mul(printed.r)).add(inks[1].mul(printed.g)).add(inks[2].mul(printed.b));
      // The sound it was filed with, as a stack of strokes under the title.
      const stack = v.sub(0.18).div(0.13).toVar();
      const stroke = floor(stack.mul(PRINTS)).toVar();
      const marked = step(0, stack).mul(step(stack, 1)).mul(step(abs(d.y.sub(1)), 0.5));
      const wide = heard(stroke).mul(0.43).max(0.03);
      const struck = line(abs(u.sub(0.5)).sub(wide).mul(width)).mul(line(abs(fract(stack.mul(PRINTS)).sub(0.5)).sub(bold.mul(0.3).min(0.46)).mul(0.13 / PRINTS)));
      spine = mix(spine, inks[0], struck.mul(marked)).toVar();
      const card = mix(white, c.stops[1], step(0.5, fract(rand.mul(3.7)))).toVar();
      spine = mix(spine, card, isCard).toVar();

      // ---- the cover ---------------------------------------------------------------------
      // Printed with the same sound, one of four ways. `x` runs back from the spine.
      const x = own.z.toVar();
      const y = v.mul(height).toVar();
      const way = floor(fract(rand.mul(7.31)).mul(4)).toVar();
      const isWay = (n) => step(abs(way.sub(n)), 0.5);
      // Bars, one to a band, bass at the foot.
      const bandUp = v.sub(0.04).div(0.92).mul(PRINTS).toVar();
      const bars = line(x.sub(heard(floor(bandUp)).mul(0.5))).mul(line(abs(fract(bandUp).sub(0.5)).sub(bold.mul(0.36).min(0.5)).mul(height).div(PRINTS))).mul(step(0, bandUp)).mul(step(bandUp, PRINTS));
      // Rings round the middle of the spine's edge, each as thick as its band was loud.
      const r = length(vec2(x, y.sub(height.mul(0.5)))).toVar();
      const ring = r.div(0.46).mul(PRINTS).toVar();
      const rings = line(abs(fract(ring).sub(0.5)).sub(heard(floor(ring)).mul(0.5)).mul(0.46 / PRINTS)).mul(step(ring, PRINTS));
      // Columns standing up from the foot.
      const col = x.div(0.52).mul(PRINTS).toVar();
      const columns = line(y.sub(heard(floor(col)).mul(height).mul(0.92))).mul(line(abs(fract(col).sub(0.5)).sub(bold.mul(0.38).min(0.5)).mul(0.52 / PRINTS)));
      // Dots, larger where it was louder.
      const grid = vec2(x, y).mul(17).toVar();
      const dots = line(length(fract(grid).sub(0.5)).sub(heard(floor(floor(grid.y).div(height.mul(17)).mul(PRINTS))).mul(0.62)).div(17));
      const figure = bars.mul(isWay(0)).add(rings.mul(isWay(1))).add(columns.mul(isWay(2))).add(dots.mul(isWay(3))).toVar();
      const second = step(0.5, fract(floor(mix(mix(bandUp, ring, isWay(1)), mix(col, grid.x, isWay(3)), step(1.5, way))).mul(0.5)));
      let cover = mix(paper, mix(inks[0], inks[1], second), figure).toVar();
      // A price, on some.
      const priced = step(0.55, fract(rand.mul(5.3))).mul(isCard.oneMinus());
      const spotAt = vec2(x.sub(0.105), y.sub(height.sub(0.13))).toVar();
      const kind = floor(fract(rand.mul(11.7)).mul(STICKERS.length));
      const word = texture(slip.texture, vec2(float(0.75).sub(spotAt.x.div(0.15).mul(0.25)), kind.add(0.5).add(spotAt.y.div(0.15).negate()).div(STICKERS.length).oneMinus())).r;
      const sticker = line(length(spotAt).sub(0.062)).mul(priced);
      cover = mix(cover, mix(vec3(1, 0.72, 0.02), black, word), sticker).toVar();
      // A divider says what it divides.
      const says = floor(fract(rand.mul(13.1)).mul(DIVIDERS.length));
      const onCard = vec2(y.sub(height.sub(0.36)).div(0.6).add(0.5), x.sub(0.055).div(0.088).add(0.5)).toVar();
      const inCard = step(0, onCard.x).mul(step(onCard.x, 1)).mul(step(0, onCard.y)).mul(step(onCard.y, 1));
      const said = texture(slip.texture, vec2(onCard.x.oneMinus().mul(0.5), says.add(onCard.y).div(DIVIDERS.length).oneMinus())).r.mul(inCard);
      cover = mix(cover, mix(card, black, said), isCard).toVar();

      // ---- the boards ----------------------------------------------------------------------
      const wood = mix(c.background.mul(0.92), mix(c.background, c.stops[0], 0.12).mul(1.6).add(0.02), isDark).toVar();
      const written = texture(lip.texture, vec2(p.x.div(4.2), own.y)).r;
      const board = mix(wood, mix(c.ink, wood, 0.1), written.mul(is(0)).mul(step(abs(d.x.add(BOARD)), 0.01))).toVar();

      // Sleeves and pages seen from above, evened out where they are too fine to draw.
      const edges = white.mul(mix(mix(0.6, 0.9, step(0.4, fract(own.x.mul(width).mul(160)))), 0.78, smoothstep(0.0012, 0.003, fine)));
      let base = mix(spine, cover, is(1)).toVar();
      base = mix(base, edges, step(1.5, side)).toVar();
      base = mix(base, board, isBoard).toVar();

      // ---- light ----------------------------------------------------------------------------
      // A spine is a little round, and a cover flat.
      const bow = own.x.sub(0.5).mul(2);
      const round = bow.mul(abs(bow).pow(3)).mul(0.9);
      const n = normalize(vec3(round.mul(isBoard.oneMinus()), sin(b.x).negate(), 1)).mul(is(0)).add(vec3(-1, 0, 0).mul(is(1))).add(vec3(0, 1, 0).mul(is(2))).add(vec3(0, -1, 0).mul(is(3))).toVar();
      const toLamp = lamp.sub(p).toVar();
      const far = length(toLamp).toVar();
      const l = toLamp.div(far).toVar();
      const e = normalize(eye.sub(p)).toVar();
      const falls = max(dot(n, l), 0);
      // For a board, the thing above the point: found by where it is along the shelf.
      const reaches = lit(p, i, d.x.add(isBoard.mul(99))).toVar();
      const pool = exp(far.mul(far).mul(-0.42)).mul(3.3).toVar();
      const warm = vec3(1.12, 1, 0.84);
      const ambient = mix(0.55, 0.13, isDark);
      // Between two covers it is dark, however bright the room.
      const left = fact(clamp(i.sub(1), 0, MOST - 1), 0).toVar();
      const gap = mix(1, smoothstep(-0.05, 0.13, p.z.sub(left.w.add(p.y.mul(fact(clamp(i.sub(1), 0, MOST - 1), 1).x)))).mul(0.75).add(0.25), is(1).mul(isBoard.oneMinus()));
      const strong = mix(0.62, 1.05, isDark);
      const glow = warm.mul(pool.mul(falls.mul(0.9).add(0.1)).mul(reaches).mul(strong)).add(vec3(ambient).mul(gap)).toVar();
      // Held back where it is brightest, or the inks there turn into others.
      const held = glow.div(glow.mul(glow).mul(0.16).add(0.9)).toVar();
      // Gloss: the lamp in a sleeve's plastic, and a bright line where a spine turns away.
      const half = normalize(l.add(e));
      const shine = pow(max(dot(n, half), 0), 90).mul(1.1).add(pow(max(dot(n, half), 0), 14).mul(0.1)).mul(reaches).mul(isBoard.mul(-0.85).add(1)).mul(highs.mul(0.9).add(0.45)).mul(step(side, 1.5)).toVar();
      const turned = line(own.x.mul(width).sub(0.0022)).add(line(own.x.oneMinus().mul(width).sub(0.0016)).mul(0.3)).mul(is(0)).mul(isBoard.oneMinus());
      const out = base.mul(held).add(warm.mul(shine)).add(base.mul(0.5).add(0.1).mul(turned).mul(pool).mul(reaches).mul(0.6));
      // Other shelves, and the far end, are out of the light.
      const other = step(0.6, abs(d.x)).mul(isBoard.oneMinus()).toVar();
      return vec4(out.mul(other.mul(mix(0.35, 0.65, isDark)).oneMinus()), 1);
    })();
    const mesh = new Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = 2;
    // The dark at the back of the shelf.
    group.add(page.sheet((p) => mix(mix(c.background, c.ink, 0.35).mul(0.5), c.background.mul(0.25), isDark).mul(p.y.add(1).mul(0.5))), mesh);

    // ---- the cat ----------------------------------------------------------------------------
    // Only its tail, hanging in from the shelf above that. It is a string of tapering lengths,
    // and its fur is a ragged edge and strokes along it.
    const joints = new Float32Array(JOINTS * 4);
    const jointsAt = plainTexture(joints, JOINTS, 1, RGBAFormat);
    const tail = page.marks(1, {
      order: 3,
      colour: (q) => Fn(() => {
        const spotted = (p) => {
          let near = vec4(9, 0, 0, 1);
          for (let k = 0; k < JOINTS - 1; k++) {
            const [from, to] = [textureLoad(jointsAt, ivec2(k, 0)).toVar(), textureLoad(jointsAt, ivec2(k + 1, 0)).toVar()];
            const along = to.xy.sub(from.xy).toVar();
            const t = clamp(dot(p.sub(from.xy), along).div(dot(along, along)), 0, 1).toVar();
            const off = p.sub(from.xy).sub(along.mul(t)).toVar();
            const thick = mix(from.z, to.z, t);
            const sided = along.x.mul(off.y).sub(along.y.mul(off.x)).div(length(along)).div(thick);
            const it = vec4(length(off).sub(thick), sided, t.add(k).div(JOINTS - 1), thick);
            near = select(it.x.lessThan(near.x), it, near).toVar();
          }
          return near;
        };
        const it = spotted(q.from).toVar();
        const fur = mx_noise_float(vec2(it.z.mul(150).sub(abs(it.y).mul(6)), it.y.mul(2))).mul(0.006).add(mx_noise_float(vec2(it.z.mul(70), it.y.mul(9).add(7))).mul(0.0045));
        const inside = clamp(it.x.add(fur).div(page.px).negate().add(0.5), 0, 1);
        const hair = mx_noise_float(vec2(it.z.mul(26), it.y.mul(6))).mul(0.5).add(0.5);
        const tip = smoothstep(0.77, 0.8, it.z.add(hair.mul(0.05)).sub(abs(it.y).mul(0.03)));
        const coat = mix(vec3(0.016, 0.014, 0.018), white, tip);
        const round = clamp(it.y.mul(it.y).oneMinus(), 0, 1).sqrt();
        const rim = smoothstep(0.35, 0.95, it.y).mul(hair.mul(0.6).add(0.4));
        const furry = coat.mul(round.mul(0.6).add(0.4)).add(vec3(1, 0.86, 0.68).mul(rim).mul(mix(0.2, 0.3, tip))).add(hair.mul(0.012));
        const cast = spotted(q.from.sub(vec2(0.03, -0.028))).x;
        const shade = smoothstep(-0.02, 0.022, cast).oneMinus().mul(0.5);
        return vec4(furry.mul(inside), max(inside, shade));
      })(),
    });
    group.add(tail.mesh);
    let wagged = 0;
    let flicked = 0;
    function wag(dt, beat, loud, aspect) {
      flicked = (beat ? 1 : flicked) * Math.exp(-dt / 0.16);
      wagged += dt * (0.7 + loud * 1.6);
      const size = 0.62;
      let [x, y] = [0, size / 2 + 0.02];
      let turn = 0.12 * Math.sin(wagged);
      const step = TAIL.long / (JOINTS - 1);
      for (let k = 0; k < JOINTS; k++) {
        const t = k / (JOINTS - 1);
        joints.set([x, y, TAIL.thick * (0.86 + 0.22 * Math.sin(t * 2.6)) * (1 - Math.max(t - 0.8, 0) * 2.6), 0], k * 4);
        turn += (0.09 * Math.sin(wagged - t * 2.6) + 0.34 * t * t * (1 + 0.35 * Math.sin(wagged * 0.6)) + FLICK * flicked * t * t * Math.sin(wagged * 1.7)) * 1.05;
        x += Math.sin(turn) * step;
        y -= Math.cos(turn) * step;
      }
      jointsAt.needsUpdate = true;
      tail.set(0, { x: aspect * (TAIL.across - 0.5), y: 0.5 - size / 2, w: size, h: size });
      tail.count(1);
    }

    // ---- from frame to frame -------------------------------------------------------------
    let clock = 0;
    let swung = 1;
    let beats = null;
    let last = 0;
    let bright = 0;
    const [r0, u0, f0] = [new Vector3(), new Vector3(), new Vector3()];
    // The shelves above and below, which only stand there.
    const others = [-1, 1].map((level) => {
      let x = -0.1;
      const row = [];
      for (let k = 0; x < 4.4; k++) {
        const spine = (k * 7 + (level > 0 ? 3 : 16)) % places.length;
        row.push({ art: spine, x, turn: k + level });
        x += places[spine][2] / DETAIL;
      }
      return { level, row };
    });
    // And those that stand before the near end, for a head that leans out that way.
    const before = [];
    const records = places.map((_, i) => i).filter((i) => SPINES[i].kind === 'record');
    for (let k = 0, x = FIRST; x > -1.2; k++) {
      const spine = records[k % records.length];
      x -= places[spine][2] / DETAIL;
      before.push({ art: spine, x, turn: k });
    }
    others.push({ level: 0, row: before });

    function write(n, { x, w, h, z, tilt = 0, dress = 0, what, slot = 0, foot = 0, marked = 0, upside = 0, rand = 0, art: from = null }) {
      const put = (row, ...four) => facts.set(four, (row * MOST + n) * 4);
      put(0, x, w, h, z);
      put(1, tilt, dress, what, slot);
      put(2, foot, marked, upside, rand);
      const [ax, ay, aw, ah] = from ?? [0, 0, 1, 1];
      put(3, ax / SHEET[0], 1 - (ay + ah) / SHEET[1], aw / SHEET[0], ah / SHEET[1]);
    }
    const packed = (art, turn) => dressOf(art, turn).reduce((sum, n, j) => sum + n * 8 ** j, 0);
    // 1 if there is room under the title for the sound it was filed with, and 2 if the title is
    // on a card of another colour.
    const LAID = { plain: 1, full: 1, case: 2, ruled: 2 };
    const laidOut = (art) => (art < 0 ? 0 : LAID[SPINES[art].design] ?? 0);
    const spread = (n) => {
      const s = Math.sin(n * 12.9898 + 4.1) * 43758.5453;
      return s - Math.floor(s);
    };

    return [{
      object: group,
      frame: ({ dt }, ridge) => {
        page.frame();
        ears.update(ridge, dt);
        clock += dt;
        const aspect = c.resolution.value.x / c.resolution.value.y;

        // The eye, and which way it looks: always so that the near end stands at the left.
        view.value = Math.min(Math.max(VIEW * (SHAPE / aspect) ** (aspect > SHAPE ? 0.75 : 0.45), 0.26), 0.7);
        const across = Math.atan(view.value * aspect);
        const { x: leanX, y: leanY } = page.slide.value;
        const back = EYE[2] + Math.max(aspect - SHAPE, 0) * 0.12;
        eye.value.set(EYE[0] - leanX * HEAD[0], EYE[1] - leanY * HEAD[1], back);
        const yaw = across - 0.03 + leanX * 0.12;
        const pitch = -0.02 + leanY * 0.1;
        f0.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
        r0.set(Math.cos(yaw), 0, Math.sin(yaw));
        u0.crossVectors(r0, f0);
        // The head held a little to one side.
        const roll = 0.035;
        right.value.copy(r0).multiplyScalar(Math.cos(roll)).addScaledVector(u0, Math.sin(roll));
        up.value.copy(u0).multiplyScalar(Math.cos(roll)).addScaledVector(r0, -Math.sin(roll));
        ahead.value.copy(f0);

        // A place on the shelf stands before the band that is as far across the picture.
        const far = Math.tan(across * 2 - 0.03) * back;
        const bandAt = (x) => {
          const angle = Math.atan((x - EYE[0]) / back) - yaw;
          return Math.min(Math.max(Math.tan(angle) / (view.value * aspect) * 0.5 + 0.5, 0), 1) * (BANDS - 1);
        };
        const heard = (x) => {
          const band = bandAt(x);
          const k = Math.min(Math.floor(band), BANDS - 2);
          return ears.now[k] + (ears.now[k + 1] - ears.now[k]) * (band - k);
        };

        const { beats: counted, drop, level } = c.signals;
        const beat = beats !== null && counted.value !== beats;
        beats = counted.value;
        const struck = drop.value > 0.9 && last <= 0.9;
        last = drop.value;
        const { peak, spacing, speed, rows, lineWidth } = c.u;
        const reach = COMES * Math.min(peak.value / OWN.peak, 1.6);
        const haste = Math.min(Math.max(speed.value / OWN.speed, 0.3), 2.5);
        bold.value = Math.min(Math.max(lineWidth.value / OWN.lineWidth, 0.4), 1.8);
        shelf.step({
          now: clock, dt, beat, loud: level.value, drop: struck, heard, reach, far: Math.min(far, 3.4), haste,
          filing: Math.min(rows.value / OWN.rows, 3), gap: Math.max(spacing.value - OWN.spacing, 0) * 0.05,
        });

        const top = ears.now.subarray(Math.floor(BANDS * 0.7));
        const loudTop = top.reduce((sum, x) => sum + x, 0) / top.length;
        bright = Math.max(loudTop, bright * Math.exp(-dt / 0.12));
        highs.value = bright;
        swung += dt * haste * (SWAYS + HASTE * loudTop);
        lamp.value.set(LAMP[0] + Math.sin(swung) * SWINGS, LAMP[1], LAMP[2]);

        wag(dt, beat, level.value, aspect);

        let n = 0;
        for (const each of shelf.row.slice(0, ROOM)) {
          const card = each.art < 0;
          write(n++, {
            x: each.x, w: each.w - 0.0015, h: each.h, z: each.z, tilt: each.tilt, dress: card ? 5 : packed(each.art, each.turn), what: card ? -1 : 1, slot: each.slot,
            marked: laidOut(each.art), upside: each.upside ? 1 : 0, rand: spread(each.number + each.turn * 0.37), art: card ? null : places[each.art],
          });
        }
        count.value = n;
        for (const { level: up1, row } of others) {
          for (const { art: which, x, turn } of row) {
            const [, , w, h] = places[which];
            write(n++, { x, w: w / DETAIL - 0.0015, h: h / DETAIL, z: 0.01 * spread(which), dress: packed(which, turn), what: 1, slot: which, foot: up1 * APART, marked: laidOut(which), rand: spread(which + 7), art: places[which] });
          }
        }
        for (const foot of [-BOARD, APART - BOARD, -APART - BOARD]) write(n++, { x: -1.5, w: 9, h: BOARD, z: LIP, what: -2, foot });
        factsAt.needsUpdate = true;
        geometry.instanceCount = n;
      },
      dispose: () => {
        for (const each of [page, ears, art, slip, lip, geometry, material, factsAt, filedAt, jointsAt]) each.dispose();
      },
    }];
  },
};
