// Nothing but type: one word across the whole picture, a letter to a stretch of the spectrum.
// The live row is at the foot, as tall as the sound is loud, and a loud band's letter is wide
// and black on the frame it is heard, squeezing the others, so that a row is always full.
// What was heard opens out of the live row's top edge and runs up the sheet, each row lower
// than the last and keeping the setting it had, until its letters close up into plain bars.
// The loudest letter of a row is in the accent, so the tune climbs the sheet in one colour.
// A drop throws the live row over the whole picture and changes the word.
import { DataTexture, FloatType, Group, NearestFilter, RGBAFormat } from 'three/webgpu';
import { abs, clamp, distance, float, int, ivec2, max, min, mix, select, step, texture, textureLoad, vec2, vec3, vec4 } from 'three/tsl';
import { ALPHABET, LETTERS, LEVEL_STROKE, LONGEST, STROKES, WORDS, heapedTo, setLine } from '../print/kerning-type.js';
import { letter, measure } from '../print/lettering.js';
import { FLAT, createEars, createPage, sheetOf } from '../print/print.js';

// The most rows of the past on the sheet, and how many of the ridge's rows go to one.
const ROWS = 26;
const EACH = 5;
// All heights below are in picture heights. The live row's, from near silence to the loudest,
// and the tallest it is for each height the picture is wide, so that a narrow one still reads.
const LIVE = [0.25, 0.43];
const LIVE_ACROSS = 0.3;
// The margin round the sheet, and the bar of small type at its head.
const MARGIN = 0.015;
const HEAD = 0.046;
// The least room between two pieces of that type, in the bar's own heights, and how many of
// those the bar has to be long for the type to be set at its larger size.
const APART = 1;
const WIDE_HEAD = 22;
// The gap over a row, as a share of its height, and the most it comes to.
const LEADING = 0.055;
const MOST_LEADING = 0.026;
// The oldest row on the sheet comes to this share of the room there is for them all.
const LAST = 0.05;
// How a loud moment's row stands against a quiet one's.
const STANDS = [0.6, 1.5];
// A row lower than the first of these grows heavier, and under the second is solid bars. How
// heavy its strokes come to by then: the level ones for its height, the upright for a letter's width.
const CLOSES = [0.052, 0.026];
const HEAVIEST = [0.2, 0.2];
// A new word comes after this many beats, and never sooner than so many seconds after the last.
const BEATS = 32;
const WORD_GAP = 4;
// Between these two values of the drop signal, which falls from 1, the live row goes from
// the whole picture back to its own height.
const THROWN = [0.3, 0.8];
// The settings' values in the look's own preset, against which others are measured.
const OWN = { peak: 0.6, lineWidth: 1.25, spacing: 0.38 };
// How deep the second plate lies behind the letters, for the slide (see print/print.js).
const BEHIND = 0.16;

const smooth = (from, to, x) => {
  const t = Math.min(Math.max((x - from) / (to - from), 0), 1);
  return t * t * (3 - 2 * t);
};

// Every letter's strokes: two texels to a stroke, its two ends, and a row to a letter.
function strokesTexture() {
  const data = new Float32Array(STROKES * 2 * ALPHABET.length * 4).fill(-9);
  ALPHABET.forEach((name, i) => {
    let k = i * STROKES;
    for (const path of LETTERS[name]) for (let j = 1; j < path.length; j++, k++) data.set([...path[j - 1], ...path[j]], k * 8);
  });
  const made = new DataTexture(data, STROKES * 2, ALPHABET.length, RGBAFormat, FloatType);
  made.minFilter = made.magFilter = NearestFilter;
  made.needsUpdate = true;
  return made;
}

// The line of small type at the head, `w` by `h` pixels: as much of it as fits side by side,
// the first piece before the last and the last before the one in the middle.
function headline(ctx, w, h) {
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#fff';
  const [first, middle, last] = ['TYPOGRAPHICAL ANOMALYSER', 'SET SOURCE', 'OUTCRY INTO NOTHING'];
  const side = (MARGIN / HEAD) * h;
  const room = w - side * 2;
  const clear = APART * h;
  const face = { face: 'wide', track: 0.12 };
  const usual = h * (w / h > WIDE_HEAD ? 0.3 : 0.22);
  const size = usual * Math.min(1, room / measure(first, { ...face, size: usual }));
  const set = { ...face, size, y: (h + size) / 2 };
  const [a, b, c] = [first, middle, last].map((text) => measure(text, set));
  letter(ctx, first, { ...set, x: side });
  if (a + clear + c > room) return;
  letter(ctx, last, { ...set, x: w - side, align: 'right' });
  if (Math.max(a, c) + clear + b / 2 < room / 2) letter(ctx, middle, { ...set, x: w * 0.5, align: 'centre' });
}

export default {
  name: 'kerning',
  ridge: false,
  page: true,
  layout: FLAT,
  place: ({ along, height }) => vec3(along, height, 0),
  extras(c) {
    const group = new Group();
    const page = createPage(c);
    const paths = strokesTexture();
    // The sound in as many bands as each length of word has letters.
    const ears = new Map([...new Set(WORDS.map((word) => word.length))].map((n) => [n, createEars(n, { keeps: 1 })]));

    const black = c.stops[0];
    // A palette whose colours are all one still has an accent: the same ink, half as strong.
    const accent = select(distance(c.stops[0], c.stops[1]).lessThan(0.06), mix(c.background, c.stops[0], mix(0.42, 0.78, c.light)), c.stops[1]);

    // How far outside a letter a pixel is, in heights. `a` holds half the strokes' widths, the
    // cut corner and the letter's number, `b` its colour and whether it is a plain bar.
    const outside = (q) => {
      const nib = q.a.xy;
      const room = q.size.sub(nib.mul(2)).toVar();
      const p = q.from.add(q.size.mul(0.5)).sub(nib).toVar();
      const name = int(q.a.w.add(0.5));
      let d = float(9);
      for (let k = 0; k < STROKES; k++) {
        const [s, e] = [0, 1].map((j) => textureLoad(paths, ivec2(k * 2 + j, name)));
        const from = s.xz.mul(room).add(s.yw.mul(q.a.z)).toVar();
        const to = e.xz.mul(room).add(e.yw.mul(q.a.z)).toVar();
        const run = to.sub(from).toVar();
        const off = p.sub(from.add(to).mul(0.5)).toVar();
        const n = vec2(run.y.negate(), run.x).div(max(run.length(), 1e-5)).toVar();
        const box = abs(off).sub(abs(run).mul(0.5)).sub(nib).toVar();
        const side = abs(off.dot(n)).sub(nib.dot(abs(n)));
        d = min(d, max(max(box.x, box.y), side));
      }
      const block = abs(q.from).sub(q.size.mul(0.5)).toVar();
      return min(d, max(max(block.x, block.y), q.b.y.oneMinus().mul(9).sub(1)));
    };
    const inside = (q) => clamp(outside(q).div(page.px).negate().add(0.5), 0, 1);
    const type = page.marks((ROWS + 1) * LONGEST, {
      order: 2,
      colour: (q) => vec4(select(q.b.x.greaterThan(1.5), c.background, mix(black, accent, step(0.5, q.b.x))), inside(q)),
    });
    type.count((ROWS + 1) * LONGEST);
    // The same letters again on a plate behind, the two inks the other way about. It lies
    // wholly hidden until the camera is turned, and then slides out of register.
    const behind = page.marks((ROWS + 1) * LONGEST, {
      order: 1.5, depth: BEHIND, colour: (q) => vec4(mix(accent, black, step(0.5, q.b.x)), inside(q)),
    });

    const small = sheetOf(headline, { mipmaps: false });
    const smallAt = texture(small.texture);
    const bar = page.marks(1, { order: 4, colour: (q) => vec4(mix(black, c.background, smallAt.sample(q.at).x), 1) });
    bar.count(1);
    // What a drop's row is thrown over the picture on.
    const thrown = page.marks(1, { order: 1, colour: () => vec4(accent, 1) });
    thrown.count(1);
    group.add(page.sheet(() => c.background), type.mesh, behind.mesh, bar.mesh, thrown.mesh);

    // ---- the past, newest first ----------------------------------------------------------
    const kept = Array.from({ length: ROWS }, () => ({ word: WORDS[0], levels: new Float32Array(LONGEST), stands: 1 }));
    const now = { word: WORDS[0], levels: null, stands: 1 };
    const held = new Float32Array(LONGEST);
    const line = Array.from({ length: LONGEST }, () => ({ x: 0, w: 0, hx: 0, cut: 0, share: 0 }));
    let heldLevel = 0;
    let word = 0;
    let born = null;
    let wordFor = 0;
    let wordBeats = 0;
    let lastDrop = 0;

    // Keeps what was loudest since the last row as a row of its own.
    function cut(cuts) {
      const row = kept.pop();
      row.word = now.word;
      row.levels.set(held);
      row.stands = STANDS[0] + (STANDS[1] - STANDS[0]) * heldLevel;
      kept.unshift(row);
      held.fill(0);
      heldLevel = 0;
      born = cuts;
    }

    // Draws one row, number `k` among the marks, its foot at `y` and `high` with its gap.
    function draw(k, { word: letters, levels }, y, high, wide, style, onAccent) {
      const h = high - Math.min(high * style.leading, MOST_LEADING);
      const loudest = h > 0 ? setLine(letters, levels, wide, h, line, style) : -1;
      const closed = 1 - smooth(CLOSES[1], CLOSES[0], h);
      for (let i = 0; i < LONGEST; i++) {
        const each = line[i];
        const there = h > 0 && i < letters.length;
        const set = there ? {
          x: each.x + each.w / 2 - wide / 2, y: y + h / 2, w: each.w, h,
          a: [
            each.hx + Math.max(each.w * HEAVIEST[1] - each.hx, 0) * closed, (LEVEL_STROKE + (HEAVIEST[0] - LEVEL_STROKE) * closed) * h,
            each.cut * (1 - closed), ALPHABET.indexOf(letters[i]),
          ],
          b: [i === loudest ? (onAccent ? 2 : 1) : 0, closed >= 1 ? 1 : 0, 0, 0],
        } : {};
        type.set(k * LONGEST + i, set);
        behind.set(k * LONGEST + i, set);
      }
    }

    return [{
      object: group,
      frame: ({ dt }, ridge) => {
        page.frame();
        behind.count(page.slide.value.length() > 1e-3 ? (ROWS + 1) * LONGEST : 0);
        const [across, down] = [c.resolution.value.x, c.resolution.value.y];
        small.fit(across, down * HEAD);
        if (!ridge) return;
        for (const each of ears.values()) each.update(ridge, dt);

        const { drop, beats, level } = c.signals;
        wordFor += dt;
        const dropped = drop.value > 0.9 && lastDrop <= 0.9;
        lastDrop = drop.value;
        if (wordFor > WORD_GAP && (dropped || beats.value - wordBeats >= BEATS)) {
          cut(ridge.cuts);
          word = (word + 1) % WORDS.length;
          wordFor = 0;
          wordBeats = beats.value;
        }
        now.word = WORDS[word];
        now.levels = ears.get(now.word.length).now;
        if (born === null || ridge.cuts - born >= EACH || ridge.cuts < born) cut(ridge.cuts);
        for (let i = 0; i < now.word.length; i++) held[i] = Math.max(held[i], now.levels[i]);
        heldLevel = Math.max(heldLevel, level.value);

        const { peak, lineWidth, spacing, rows } = c.u;
        const style = {
          favour: 1 + 0.7 * (peak.value / OWN.peak),
          weight: Math.min(Math.max(lineWidth.value / OWN.lineWidth, 0.4), 1.8),
          leading: LEADING * Math.min(spacing.value / OWN.spacing, 4),
        };
        const aspect = across / down;
        const wide = aspect - MARGIN * 2;
        const most = Math.min(LIVE[0] + (LIVE[1] - LIVE[0]) * level.value * Math.min(peak.value / OWN.peak, 1.4), aspect * LIVE_ACROSS);
        const whole = 1 - HEAD - MARGIN;
        const cover = smooth(THROWN[0], THROWN[1], drop.value);
        const live = most + (whole - most) * cover;
        const foot = -0.5 + MARGIN;
        draw(0, now, foot, live, wide, style, cover > 0);
        thrown.set(0, cover > 0 ? { x: 0, y: -0.5 + (live + MARGIN) / 2, w: aspect * 1.2, h: live + MARGIN } : {});

        const shrinks = LAST ** (1 / Math.min(Math.max(rows.value / EACH, 3), ROWS - 1));
        const phase = Math.min((ridge.cuts - born + ridge.phase) / EACH, 1);
        const heap = kept.reduce((sum, row, k) => sum + row.stands * (k === 0 ? phase : 1), 0);
        const room = (whole - live) / heapedTo(heap, shrinks);
        let heaped = 0;
        for (let k = 0; k < ROWS; k++) {
          const from = room * heapedTo(heaped, shrinks);
          heaped += kept[k].stands * (k === 0 ? phase : 1);
          const high = room * heapedTo(heaped, shrinks) - from;
          draw(k + 1, kept[k], foot + live + from, high > 0.4 / down ? high : 0, wide, style, false);
        }
        bar.set(0, { x: 0, y: 0.5 - HEAD / 2, w: aspect, h: HEAD });
      },
      dispose: () => {
        page.dispose();
        paths.dispose();
        small.dispose();
        for (const each of ears.values()) each.dispose();
      },
    }];
  },
};
