// The page cut into flat plots, one to each stretch of the spectrum, that share the ground out
// by how loud each is: the loudest can hold half the page, the quietest a sliver. In sparse
// music the shares follow every sound at once, and in busy music they are steadied. Four of the
// plots are letters that stretch with them, and every plot is filled with its own band's last
// seconds, each in its own way. Every few bars the page is cut up afresh, and on a drop one
// letter takes all of it.
import { Color, Group } from 'three/webgpu';
import { clamp, float, floor, int, max, mix, select, step, texture, vec2, vec3, vec4 } from 'three/tsl';
import { BANDS, createWall, nameOf, roomIn } from '../print/allotment-cut.js';
import * as fillings from '../print/allotment-fillings.js';
import { DECALS, createDecals, inked } from '../print/decals.js';
import { letter, measure } from '../print/lettering.js';
import { FLAT, createEars, createPage, sheetOf } from '../print/print.js';

// How many rows of the past are kept, and the `rows` setting at which the fillings are drawn
// at their own scale: more rows, finer print and a longer past.
const KEEPS = 256;
const ROWS = 120;
// Between plots, and between them and the picture's edge, in heights, at a `spacing` of 0.38.
const GUTTER = 0.011;
const SPACING = 0.38;
// The `peak` setting at which loudness has its ordinary share of the page.
const PEAK = 0.6;
// Two inks nearer than this (in linear light, all three channels) cannot be told apart, and
// the print is put in the ground colour instead.
const APART = 0.12;

// Each band's plot: its filling, the colour of its ground and that of the print. 0 to 2 are
// the palette's stops and 3 its background.
const PLOTS = [
  ['letterL', 0, 3], ['rest', 1, 3], ['chart', 3, 1], ['tape', 2, 3], ['letterO', 3, 1], ['log', 0, 3], ['rest', 0, 3],
  ['letterU', 2, 3], ['barcode', 1, 3], ['wall', 3, 1], ['letterD', 1, 3], ['dots', 0, 3], ['nest', 3, 2], ['rest', 3, 1],
];

// Decals on the plots: on which, the mark, the corner it is set from (-1 left or foot, 1 right
// or head), how far in from it, and heights to one of the sheet's own units.
const MARKS = [
  { plot: 0, name: 'highbass', from: [1, 1], in: [0.045, 0.045], scale: 0.00125 },
  { plot: 0, name: 'arrowpair', from: [1, 1], in: [0.045, 0.14], scale: 0.0009 },
  { plot: 1, name: 'caution', from: [-1, 1], in: [0.03, 0.06], scale: 0.0016 },
  { plot: 1, name: 'register', from: [1, -1], in: [0.03, 0.085], scale: 0.001 },
  { plot: 6, name: 'nostep', from: [-1, 1], in: [0.03, 0.06], scale: 0.0016 },
  { plot: 6, name: 'chevrons', from: [1, -1], in: [0.03, 0.085], scale: 0.0011 },
  { plot: 13, name: 'handsoff', from: [-1, 1], in: [0.03, 0.06], scale: 0.0013 },
  { plot: 13, name: 'ringdot', from: [1, -1], in: [0.03, 0.085], scale: 0.0013 },
];
// The least space round a mark, in heights.
const EDGE = 0.012;
// In the busiest music a mark that had no room stays away this many seconds, or it would blink
// on a plot that is just about its size.
const AWAY = 1.5;
// The wall of decals: a cell's side in heights, the marks in it over and over, and how many
// rows pass from one cell to the next.
const CELL = 0.115;
const WALL = ['nostepmark', 'shock', 'jackpoint', 'turn', 'cautionround', 'ground', 'arrowplate', 'loudtri', 'target', 'lantern', 'pinwheel', 'quarter', 'hazardring', 'keel', 'matrix', 'orbit', 'arrowstack', 'twofold'];
const MOST_CELLS = 160;
const ROWS_A_CELL = 3;

// The labels: a tab in each plot's upper left corner, `TAB` heights high, with the band's Hz
// and its level now as a share of its loudest lately.
const TAB = 0.026;
const CAP = 0.0125;
const FIGURE = 0.0088;

export default {
  name: 'allotment',
  says: {
    'THIS PANEL IS UNDER PRESSURE AT ALL TIMES. RELEASE THE LOW END BEFORE OPENING. STAND TO ONE SIDE.': 'THIS PANEL IS UNDER PRESSURE AT ALL TIMES. RELEASE BEFORE OPENING. STAND TO ONE SIDE. BEWARE VENTING',
    'KEEP LOOSE CLOTHING, LONG HAIR AND SMALL ORNAMENTS CLEAR OF THE SUB WHILE IT IS TURNING.': 'KEEP LOOSE CLOTHING, LONG HAIR AND SMALL ORNAMENTS CLEAR WHILE TURNING.',
    'IF THE RATTLE PERSISTS IT IS THE ROOM. SECURE THE ROOM AND TRY AGAIN.': 'SIBILANCE EXPECTED WITHIN 12 ASPECT POINTS',
    'THE FADERS': 'CONTROL SURFACE',
  },
  ridge: false,
  page: true,
  layout: FLAT,
  place: ({ along, height }) => vec3(along, height, 0),
  extras(c) {
    const group = new Group();
    const page = createPage(c);
    const ears = createEars(BANDS, { keeps: KEEPS });
    const dot = page.px.div(c.pixelRatio);
    const finer = float(ROWS).div(c.ridge.u.rows);

    // The past of `band`, laid out as print/allotment-fillings.js asks for it. A piece keeps its
    // own rows as it moves, and the one coming in at the edge has the live row in it.
    const pastOf = (band, scale) => (along, pitch, every) => {
      const wide = float(pitch).mul(scale);
      const t = ears.cuts.add(ears.phase).sub(along.div(wide).mul(every)).div(every).toVar();
      const piece = floor(t).toVar();
      let level = float(0);
      for (let j = 1; j <= every; j++) level = max(level, ears.step(band, int(max(ears.cuts.sub(piece.mul(every)).sub(j).add(1), 0)).min(KEEPS)));
      const oldest = ears.cuts.sub(piece.mul(every));
      return { level: level.mul(step(oldest, KEEPS)).toVar(), within: piece.add(1).sub(t), pitch: wide };
    };

    // The lettering is drawn at the size it is shown, a canvas pixel to a pixel of the screen.
    const figures = sheetOf((ctx, w, h) => {
      ctx.fillStyle = '#fff';
      for (let n = 0; n < 10; n++) letter(ctx, String(n), { x: ((n + 0.5) * w) / 10, y: h, size: h, face: 'tight', align: 'centre' });
    }, { mipmaps: false });
    const figure = (cell, n) => texture(figures.texture, vec2(floor(float(n).add(0.5)).add(clamp(cell.x, 0.02, 0.98)).div(10), clamp(cell.y, 0.01, 0.99))).a
      .mul(step(0, cell.x)).mul(step(cell.x, 1)).mul(step(0, cell.y)).mul(step(cell.y, 1));
    const names = Array.from({ length: BANDS }, (_, i) => nameOf(i));
    const tabWide = Math.max(...names.map((name) => measure(name, { size: CAP, face: 'tight', track: 0.05 }))) + 0.022;
    const lettered = sheetOf((ctx, w, h) => {
      const tall = h / BANDS;
      ctx.fillStyle = '#fff';
      names.forEach((name, i) => letter(ctx, name, { x: (0.007 / tabWide) * w, y: Math.round((i + 0.5 + CAP / TAB / 2) * tall), size: (CAP / TAB) * tall, face: 'tight', track: 0.05 }));
    }, { mipmaps: false });

    // The plots, a draw to each kind of filling. a: the ground's colour, and the band; b: the
    // print's colour.
    const drawn = { ...fillings, log: fillings.logWith(figure), wall: () => float(0) };
    const kinds = [...new Set(PLOTS.map(([kind]) => kind))];
    const beds = Object.fromEntries(kinds.map((kind) => {
      const bands = PLOTS.flatMap(([own], i) => (own === kind ? [i] : []));
      const made = page.marks(bands.length, {
        order: 1,
        material: { transparent: false },
        colour: (q) => {
          const band = int(q.a.w.add(0.5));
          const at = q.from.add(q.size.mul(0.5));
          const print = drawn[kind]({ at, size: q.size, dot, past: pastOf(band, kind === 'log' ? 1 : finer) });
          return vec4(mix(q.a.rgb, q.b.rgb, print), 1);
        },
      });
      made.count(bands.length);
      group.add(made.mesh);
      return [kind, { made, bands }];
    }));

    const inkAt = (n) => select(n.lessThan(0.5), c.stops[0], select(n.lessThan(1.5), c.stops[1], select(n.lessThan(2.5), c.stops[2], c.background)));
    // The wall's cells: each lights as the sound that is so many rows old is heard to have been
    // loud, so the past runs through the wall from cell to cell in reading order.
    const sheet = createDecals({ names: [...new Set([...WALL, ...MARKS.map(({ name }) => name)])] });
    const cells = page.marks(MOST_CELLS, {
      order: 2,
      colour: (q) => {
        const { level } = pastOf(int(PLOTS.findIndex(([kind]) => kind === 'wall')), 1)(q.b.x.mul(ROWS_A_CELL), 1, ROWS_A_CELL);
        return vec4(c.stops[0], step(0.3, level));
      },
    });
    // Decals, cut off at their plots' edges. a: the part of the sheet; b: a wall cell's number
    // (or -1), and the colours of the mark's first and second inks, numbered as in PLOTS.
    const decals = page.marks(MOST_CELLS + MARKS.length, {
      order: 3,
      colour: (q) => {
        const { level } = pastOf(int(PLOTS.findIndex(([kind]) => kind === 'wall')), 1)(max(q.b.x, 0).mul(ROWS_A_CELL), 1, ROWS_A_CELL);
        const lit = step(0.3, level).mul(step(0, q.b.x));
        const [first, second] = [q.b.y, q.b.z].map((n) => mix(inkAt(n), c.background, lit));
        return inked(texture(sheet.texture, mix(q.a.xy, q.a.zw, q.at)), first, second, first);
      },
    });
    const tabs = page.marks(BANDS, {
      order: 4,
      material: { transparent: false },
      colour: (q) => {
        const at = vec2(q.from.x.add(q.size.x.mul(0.5)), q.from.y.sub(q.size.y.mul(0.5)).add(q.a.y));
        const name = texture(lettered.texture, vec2(at.x.div(tabWide), at.y.div(TAB).add(BANDS - 1).sub(q.n).div(BANDS))).a.mul(step(at.x, tabWide));
        const { level } = pastOf(int(q.n.add(0.5)), 1)(float(0), 1, 4);
        const shown = clamp(level, 0, 0.99).mul(100);
        const cell = vec2(at.x.sub(tabWide).div(FIGURE), at.y.sub((TAB - CAP) / 2).div(CAP));
        const count = max(figure(cell, floor(shown.div(10))), figure(cell.sub(vec2(1, 0)), floor(shown).mod(10)));
        return vec4(mix(c.background, mix(c.ink, c.stops[0], step(tabWide, at.x)), max(name, count)), 1);
      },
    });
    tabs.count(BANDS);
    group.add(page.sheet(() => c.background), cells.mesh, decals.mesh, tabs.mesh);

    const wall = createWall();
    const inks = [new Color(), new Color(), new Color(), new Color()];
    const near = (a, b) => Math.abs(a.r - b.r) + Math.abs(a.g - b.g) + Math.abs(a.b - b.b) < APART;
    // Seconds since each mark last had no room.
    const roomy = new Float32Array(MARKS.length).fill(AWAY);
    let fitted = 0;

    // Sets decal `i` in a box in heights, y up, cut off by the plot's edges.
    function setDecal(i, [left, foot, right, head], name, plot, b) {
      const [u0, v0, u1, v1] = sheet.rect(name);
      const [l, f, r, h] = [Math.max(left, plot[0]), Math.max(foot, plot[1]), Math.min(right, plot[2]), Math.min(head, plot[3])];
      if (r <= l || h <= f) return decals.set(i, {});
      const [u, v] = [(x) => u0 + ((u1 - u0) * (x - left)) / (right - left), (y) => v0 + ((v1 - v0) * (y - foot)) / (head - foot)];
      return decals.set(i, { x: (l + r) / 2, y: (f + h) / 2, w: r - l, h: h - f, a: [u(l), v(f), u(r), v(h)], b });
    }

    return [{
      object: group,
      frame: ({ dt }, ridge) => {
        page.frame();
        ears.update(ridge, dt);
        const { x: wide, y: high } = c.resolution.value;
        if (fitted !== high) {
          fitted = high;
          figures.fit(FIGURE * high * 10, CAP * high);
          lettered.fit(tabWide * high, Math.round(TAB * high) * BANDS);
        }
        [...c.stops, c.background].forEach((stop, i) => inks[i].copy(stop.value));
        const gutter = GUTTER * (c.ridge.u.spacing.value / SPACING);
        const aspect = wide / high;
        // In heights from the upper left; the outer gutter is as wide as those between.
        const boxes = wall.update({
          levels: ears.now, dt, beats: c.signals.beats.value, drop: c.signals.drop.value, reach: c.ridge.u.peak.value / PEAK,
          tall: aspect < 1, box: [gutter / 2, gutter / 2, aspect - gutter / 2, 1 - gutter / 2],
        });
        // Every edge falls between two of the screen's pixels, so that all of them are sharp.
        const snap = (v) => Math.round(v * high) / high;
        const plots = boxes.map(([l, t, r, b]) => [
          snap(l + gutter / 2) - aspect / 2, 0.5 - Math.max(snap(b - gutter / 2), snap(t + gutter / 2)),
          Math.max(snap(r - gutter / 2), snap(l + gutter / 2)) - aspect / 2, 0.5 - snap(t + gutter / 2),
        ]);
        const place = ([l, f, r, h]) => ({ x: (l + r) / 2, y: (f + h) / 2, w: r - l, h: h - f });
        for (const { made, bands } of Object.values(beds)) {
          bands.forEach((band, i) => {
            const [, on, printed] = PLOTS[band];
            const ground = inks[on];
            const print = near(ground, inks[printed]) ? inks[on === 3 ? 0 : 3] : inks[printed];
            made.set(i, { ...place(plots[band]), a: [ground.r, ground.g, ground.b, band], b: [print.r, print.g, print.b, 0] });
          });
        }
        const whole = tabWide + FIGURE * 2 + 0.008;
        plots.forEach(([l, f, r, h], i) => {
          // A plot too small for its label goes without.
          const [w, tall] = r - l >= whole && h - f >= TAB ? [snap(whole), snap(TAB)] : [0, 0];
          tabs.set(i, { x: l + w / 2, y: h - tall / 2, w, h: tall, a: [whole, TAB, 0, 0] });
        });
        // The wall, laid from its plot's upper left, and the marks on the other plots.
        const patch = plots[PLOTS.findIndex(([kind]) => kind === 'wall')];
        const across = Math.max(1, Math.floor((patch[2] - patch[0]) / CELL + 0.6));
        const side = (patch[2] - patch[0]) / across;
        const down = Math.ceil((patch[3] - patch[1] - TAB) / side);
        const many = side > CELL * 0.3 ? Math.min(MOST_CELLS, Math.max(across * down, 0)) : 0;
        for (let i = 0; i < many; i++) {
          const left = patch[0] + (i % across) * side;
          const head = patch[3] - TAB - Math.floor(i / across) * side;
          const cell = [left, Math.max(head - side, patch[1]), left + side, head];
          cells.set(i, { ...place(cell), b: [i, 0, 0, 0] });
          const name = WALL[i % WALL.length];
          const ratio = sheet.aspect(name);
          const size = side * 0.74;
          const [w, h] = [Math.min(size, size * ratio), Math.min(size, size / ratio)];
          const middle = [left + side / 2, head - side / 2];
          setDecal(i, [middle[0] - w / 2, middle[1] - h / 2, middle[0] + w / 2, middle[1] + h / 2], name, patch, [i, 1, 1, 0]);
        }
        cells.count(many);
        // A mark stands only where there is room for all of it, clear of the print, the tab and
        // the marks set before it.
        const set = [];
        MARKS.forEach(({ plot, name, from, in: inset, scale }, i) => {
          const [l, f, r, h] = plots[plot];
          const tall = scale * DECALS[name].h;
          const w = tall * sheet.aspect(name);
          const x = from[0] < 0 ? l + inset[0] : r - inset[0] - w;
          const y = from[1] < 0 ? f + inset[1] : h - inset[1] - tall;
          const free = roomIn(PLOTS[plot][0], r - l, h - f);
          const fits = x >= l + free[0] && y >= f + free[1] && x + w <= r - EDGE && y + tall <= h - TAB - EDGE
            && set.every((o) => o.plot !== plot || x > o.x + o.w + EDGE || o.x > x + w + EDGE || y > o.y + o.tall + EDGE || o.y > y + tall + EDGE);
          roomy[i] = fits ? roomy[i] + dt : 0;
          if (roomy[i] < AWAY * wall.busy || !fits) return decals.set(many + i, {});
          set.push({ plot, x, y, w, tall });
          const ink = PLOTS[plot][2];
          const ground = PLOTS[plot][1];
          const second = (ground === 1 || ground === 3) && !near(inks[ground], inks[2]) ? 2 : ink;
          return setDecal(many + i, [x, y, x + w, y + tall], name, plots[plot], [-1, ink, second, 0]);
        });
        decals.count(many + MARKS.length);
      },
      dispose: () => {
        page.dispose();
        ears.dispose();
        figures.dispose();
        lettered.dispose();
        sheet.dispose();
      },
    }];
  },
};
