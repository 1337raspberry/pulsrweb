// The spectrum taking a map over. Down the middle stands the front: a tile to a band, bass at the
// foot, each as long as its band is loud on the frame it is heard. From there what was heard goes
// outwards both ways, a tile at a time, so the last second or two of the music lies across the
// map: nothing where it was quiet, an outline, a hatched tile, a solid one, and red where it was
// loudest. Loud neighbours run together, the ground's contours rise round them, and where it
// stays loud a large plate is posted. A drop loses the whole map for a moment.
//
// On a dark ground it is a wall screen; on a light one the same map printed, folded and carried.
import { DataTexture, FloatType, Group, NearestFilter, RedFormat, Vector4 } from 'three/webgpu';
import {
  Fn, If, abs, clamp, dFdx, dFdy, float, floor, fract, int, ivec2, length, max, min, mix, mod, sin, smoothstep, step, textureLoad, uniform, uniformArray, vec2, vec3, vec4,
} from 'three/tsl';
import { FLAT, createEars, createPage } from '../print/print.js';
import { cover, createFigures, createStill, rim, tonesOf } from '../print/duty-room.js';
import { BANDS, COLUMNS, LOST, MOST_ROWS, PLATES, PLATE_SIZES, RANKS, createField, tileWords } from '../print/hexes-field.js';
import { hertzText } from '../print/quorum-sitting.js';

const ROWS = { wide: 15, tall: 9 }; // tiles from edge to edge along the front
const ROOT3 = Math.sqrt(3);
const COLUMN_HOLDS = 6; // rows of the ridge to a column of tiles, at a spacing of USUAL_SPACING
const USUAL_SPACING = 0.38;
const LEAST_SIZE = 0.5; // a silent tile's size, as a share of a loud one's
const GAP = 0.045; // the gap left round a tile, as a share of its height
const REACH = 3.6; // how far the front's tiles reach out at full level, in tiles' corners
const LIT = 1.12; // how much over its own colour a tube is lit
const FRONT_LIT = 1.3; // and the front over that
const QUIET_FOR = 1.5; // seconds of silence before the map says so
const LINES = 5.2; // contours to a unit of the ground's height
const RISES = 2.1; // how far the loudest place lifts the ground, in the same units
const LIFT_TIME = 0.14; // seconds it takes to rise or sink
// The bars on the plate a drop puts up, in shares of its corners' reach: their half width, their
// height at full level and how far their foot is under its middle.
const METER = { wide: 0.4, high: 0.27, foot: 0.74 };
const TAKEN_UP = 0.13; // how much of the page's height the panels take, in heights

export default {
  name: 'hexes',
  ridge: false,
  page: true,
  layout: FLAT,
  place: ({ along, height }) => vec3(along, height, 0),
  extras(c) {
    const paper = c.light.value > 0.5;
    const group = new Group();
    const page = createPage(c);
    const ears = createEars(BANDS, { keeps: 2 });
    const field = createField();
    const tones = tonesOf(c, { lit: LIT });

    const data = new Float32Array(COLUMNS * MOST_ROWS);
    const tiles = new DataTexture(data, COLUMNS, MOST_ROWS, RedFormat, FloatType);
    tiles.minFilter = NearestFilter;
    tiles.magFilter = NearestFilter;
    const rise = new Float32Array(COLUMNS * MOST_ROWS);
    const lifts = new DataTexture(rise, COLUMNS, MOST_ROWS, RedFormat, FloatType);
    lifts.minFilter = NearestFilter;
    lifts.magFilter = NearestFilter;
    // The live levels as the front hears them, for the large plate to show while it covers it.
    const heard = uniformArray(new Array(MOST_ROWS).fill(0), 'float');
    const gone = uniform(0); // 1 while the map is lost

    // The lattice for this page: how long the front is, a tile's height along it, its corners from
    // its middle, and from one column to the next.
    const front = uniform(1);
    const high = uniform(0.07);
    const tall = uniform(0);
    const rows = uniform(ROWS.wide);
    const corner = high.div(ROOT3);
    const pitch = corner.mul(1.5);
    const posted = uniformArray(Array.from({ length: PLATES + 2 }, () => new Vector4()), 'vec4'); // along, across, corner, open: the posted ones, the lost map's, and the one for silence
    const lay = { tall: false, rows: ROWS.wide, high: 0.07, corner: 0.04, pitch: 0.06, columns: 13, aspect: 1.5 };

    function fit(aspect) {
      lay.aspect = aspect;
      lay.tall = aspect < 0.95;
      lay.rows = lay.tall ? ROWS.tall : ROWS.wide;
      lay.front = lay.tall ? aspect : 1;
      lay.high = lay.front / (lay.rows - 0.5);
      lay.corner = lay.high / ROOT3;
      lay.pitch = lay.corner * 1.5;
      lay.columns = Math.min(COLUMNS, Math.ceil((lay.tall ? 0.5 : aspect / 2) / lay.pitch) + 1);
      front.value = lay.front;
      high.value = lay.high;
      rows.value = lay.rows;
      tall.value = lay.tall ? 1 : 0;
    }
    // Where a tile's middle is on the page.
    const middleOf = (col, row) => {
      const [along, up] = [col * lay.pitch, (row + (Math.abs(col) & 1) * 0.5) * lay.high - lay.front / 2];
      return lay.tall ? [up, along] : [along, up];
    };
    const hertzAt = (row, odd) => 50 * 320 ** Math.min(1, Math.max(0, (row + odd * 0.5) / (lay.rows - 0.5)));

    // Red: every tile's own small print. Green: what a held tile says. Blue: what a lost one
    // says. In the panels and along a printed map's border they are the three tones instead.
    const still = createStill(c, page, (pen, half, aspect) => {
      fit(aspect);
      const s = lay.corner / 0.04;
      for (let col = -lay.columns; col <= lay.columns; col++) for (let row = 0; row < lay.rows; row++) {
        const [x, y] = middleOf(col, row);
        const hz = hertzText(hertzAt(row, Math.abs(col) & 1));
        if (col === 0) {
          pen.ink(0).text(hz, { x, y: y - 0.0045 * s, size: 0.009 * s, face: 'tiny', align: 'center' });
          continue;
        }
        pen.ink(0).text(`${String.fromCharCode(64 + Math.abs(col))}${col < 0 ? 0 : 1}${String(row).padStart(2, '0')}`, { x, y: y + 0.0155 * s, size: 0.0062 * s, face: 'tiny', align: 'center' });
        pen.text(`${hz} HZ`, { x, y: y - 0.0215 * s, size: 0.0056 * s, face: 'tiny', align: 'center' });
        const words = tileWords(col, row, lay.rows);
        if (words) words.forEach((word, i) => pen.ink(1 + i).text(word, { x, y: y - 0.0065 * s, size: 0.014 * s, most: 0.058 * s, align: 'center' }));
      }
      drawPanels(pen, half, paper);
    });

    const [panelW, inset] = [uniform(0.3), paper ? 0.03 : 0.02];

    group.add(page.sheet((p) => Fn(() => {
      const px = page.px;
      const line = c.u.lineWidth;
      const colour = tones.ground.toVar();
      const print = (tone, amount) => colour.assign(paper ? colour.mul(mix(vec3(1), tone, amount)) : mix(colour, tone, amount));
      const over = (tone, amount) => colour.assign(mix(colour, tone, amount));
      const words = still.at(p).toVar();

      const turned = tall.greaterThan(0.5).select(p.yx, p).toVar();
      const q = vec2(abs(turned.x), turned.y.add(front.mul(0.5))).toVar();

      // The tile a point is in, by the two nearest columns.
      const nearest = (col) => {
        const odd = mod(col, 2).mul(0.5);
        const row = floor(q.y.div(high).sub(odd).add(0.5));
        return vec4(col, row, q.x.sub(col.mul(pitch)), q.y.sub(row.add(odd).mul(high)));
      };
      const left = floor(q.x.div(pitch));
      const [one, two] = [nearest(left).toVar(), nearest(left.add(1)).toVar()];
      const tile = length(one.zw).lessThan(length(two.zw)).select(one, two).toVar();
      const [col, row, local] = [tile.x, tile.y, tile.zw];
      const inside = step(-0.5, row).mul(step(row, rows.sub(0.5)));
      const read = (cc, rr) => {
        const on = step(-0.5, rr).mul(step(rr, rows.sub(0.5)));
        return textureLoad(tiles, ivec2(int(abs(cc)), int(rr.clamp(0, MOST_ROWS - 1)))).x.mul(on);
      };
      const level = read(col, row).mul(inside).toVar();

      // The ground: a survey's contours over slow hills, which rise where the tiles are loud.
      const hills = p.mul(2.3).add(vec2(sin(p.y.mul(4.1).add(1.3)), sin(p.x.mul(3.3).add(0.4))).mul(0.32)).toVar();
      const ground = sin(hills.x.mul(1.7).add(0.3)).mul(sin(hills.y.mul(1.9).add(1.1)))
        .add(sin(hills.x.mul(2.9).add(hills.y.mul(2.3)).add(2)).mul(0.5))
        .add(sin(hills.y.mul(4.7).sub(hills.x.mul(1.9)).add(0.7)).mul(0.27))
        .add(sin(hills.x.mul(5.9).add(hills.y.mul(1.3)).add(4)).mul(0.17));
      const lifted = smoothly(lifts, vec2(q.x.div(pitch), q.y.div(high).sub(0.25))).toVar();
      const survey = ground.add(lifted.mul(RISES)).mul(LINES).toVar();
      const slope = length(vec2(dFdx(survey), dFdy(survey))).max(1e-5).toVar();
      const falls = smoothstep(0.006, 0.02, slope.div(px).div(LINES * 40)); // no line where the ground is flat: it would be a blot
      const contour = (every, width) => cover(abs(fract(survey.div(every)).sub(0.5)).mul(every).div(slope).sub(line.mul(width)).mul(px), px).mul(falls);
      const raised = smoothstep(0.1, 0.5, lifted);
      if (paper) {
        print(tones.calm, clamp(survey.div(LINES * 5).add(0.35), 0, 1).mul(0.12));
        print(mix(tones.calm, tones.main, raised), max(contour(1, 0.35).mul(0.45), contour(5, 0.75).mul(0.8)));
      } else {
        over(mix(tones.calm, tones.main, raised.mul(0.75)), max(contour(1, 0.35).mul(0.24), contour(5, 0.7).mul(0.6)));
      }

      // A tile grows with its level. A side it shares with a neighbour as loud is left open, so
      // that loud ones run together into one piece.
      const solid = step(RANKS[2], level).toVar();
      const size = mix(float(LEAST_SIZE), float(1), smoothstep(0.05, RANKS[2], level)).toVar();
      const mine = high.mul(0.5 - GAP).mul(size).toVar();
      const lower = mod(col, 2).lessThan(0.5).select(float(-1), float(0)); // the row beside and below, in the next column
      let d = float(-1);
      const sides = [[0, 1, 0, 1], [0, -1, 0, -1], [ROOT3 / 2, 0.5, 1, 1], [ROOT3 / 2, -0.5, 1, 0], [-ROOT3 / 2, 0.5, -1, 1], [-ROOT3 / 2, -0.5, -1, 0]];
      for (const [nx, ny, dc, up] of sides) {
        const there = read(col.add(dc), dc === 0 ? row.add(up) : row.add(lower).add(up));
        const open = solid.mul(step(RANKS[2], there)).mul(max(step(0.5, abs(col.add(dc))), gone));
        d = max(d, local.x.mul(nx).add(local.y.mul(ny)).sub(mix(mine, high.mul(0.6), open)));
      }
      d = d.toVar();
      const here = inside.mul(max(step(0.5, col), gone)).toVar();
      const body = cover(d, px).mul(here).toVar();
      const is = (n) => step(n === 0 ? -1 : RANKS[n - 1], level).mul(n === 4 ? float(1) : step(RANKS[n], level).oneMinus());
      const hatch = cover(abs(fract(p.x.add(p.y).mul(95)).sub(0.5)).sub(0.23).div(95), px.mul(0.7));

      over(tones.ground, body.mul(is(1).add(is(2))).mul(paper ? 0.6 : 0.85));
      print(tones.main, rim(d, px.mul(1.2).mul(line), px).mul(here).mul(is(1)).mul(0.8));
      print(tones.main, max(rim(d, high.mul(0.045).mul(line), px), cover(d.add(high.mul(0.085)), px).mul(hatch).mul(0.6)).mul(here).mul(is(2)));
      const lettered = max(words.x, is(3).mul(words.y), is(4).mul(words.z));
      over(tones.ground, body.mul(solid).mul(paper ? 0.5 : 1));
      print(is(4).greaterThan(0.5).select(tones.hot, tones.main), body.mul(solid).mul(lettered.oneMinus()));

      // The front: a tile to a band down the middle, drawn out as long as the band is loud. When
      // the map is lost it goes under with the rest.
      const kept = gone.oneMinus();
      const beside = floor(q.y.div(high).add(0.5)).toVar();
      const now = read(float(0), beside).toVar();
      const from = vec2(q.x, q.y.sub(beside.mul(high)));
      const flare = now.mul(corner).mul(REACH).mul(c.u.peak.div(0.6)).toVar();
      const grown = mix(float(LEAST_SIZE), float(1), smoothstep(0, 0.2, now)).mul(high.mul(0.5 - GAP)).toVar();
      const drawn = vec2(from.x.sub(flare).max(0), abs(from.y));
      const tip = max(drawn.y, drawn.x.mul(ROOT3 / 2).add(drawn.y.mul(0.5))).sub(grown).toVar();
      if (!paper) {
        // Its light is gone by the edge of its own row, or the row next to it would cut it short.
        const shut = smoothstep(0.38, 0.5, abs(from.y).div(high)).oneMinus();
        colour.addAssign(tones.main.mul(tip.max(0).div(high.mul(0.3)).negate().exp()).mul(step(RANKS[0], now)).mul(now).mul(shut).mul(kept).mul(0.45));
      }
      over(tones.ground, cover(tip.sub(high.mul(0.075)), px).mul(kept));
      const heat = step(RANKS[3], q.x.div(corner.mul(REACH).mul(c.u.peak.div(0.6)).add(corner)));
      const notch = cover(abs(fract(q.x.div(corner).mul(2.5)).sub(0.5)).sub(0.46).mul(corner).div(2.5), px);
      const loud = step(RANKS[0], now);
      const live = paper ? tones.main : tones.main.mul(FRONT_LIT);
      const label = words.x.mul(step(q.x, corner.mul(0.6)));
      over(mix(live, tones.hot, heat), cover(tip, px).mul(kept).mul(loud.greaterThan(0.5).select(notch.mul(label.oneMinus()), rim(tip, px.mul(1.2), px))));

      // The large plates.
      for (let i = 0; i <= PLATES + 1; i++) {
        const plate = posted.element(i);
        If(plate.w.greaterThan(0.01), () => {
          const away = vec2(q.x.sub(plate.x), q.y.sub(plate.y));
          const [ax, ay] = [abs(away.x), abs(away.y)];
          const e = max(ay, ax.mul(ROOT3 / 2).add(ay.mul(0.5))).sub(plate.z.mul(ROOT3 / 2)).toVar();
          const edge = plate.z.mul(0.035);
          over(tones.ground, cover(e.sub(high.mul(0.13)), px));
          if (i > PLATES) {
            over(tones.calm, max(rim(e, edge.mul(0.8), px), rim(e.add(edge.mul(1.5)), px, px)));
            return;
          }
          over(tones.hot, cover(e, px));
          over(tones.ground, rim(e.add(edge), edge.mul(0.7), px));
          if (i < PLATES) return;
          // On the largest the sound goes on as bars, bass in the middle.
          const bar = abs(p.x).div(plate.z.mul(METER.wide)).mul(rows).toVar();
          const tallest = heard.element(int(bar.clamp(0, MOST_ROWS - 1))).mul(plate.z.mul(METER.high)).max(px.mul(2));
          const up = p.y.add(plate.z.mul(METER.foot));
          const gap = abs(fract(bar).sub(0.5)).sub(0.36).mul(plate.z).mul(METER.wide).div(rows);
          over(tones.ground, cover(max(up.negate(), up.sub(tallest)), px).mul(cover(gap, px)).mul(step(bar, rows)));
        });
      }

      // The panels in the upper corners, and on paper the border round the sheet.
      const top = float(0.5 - inset);
      const outer = page.aspect.mul(0.5).sub(inset);
      const inPanel = max(abs(abs(p.x).sub(outer.sub(panelW.mul(0.5)))).sub(panelW.mul(0.5)), abs(p.y.sub(top).add(TAKEN_UP / 2)).sub(TAKEN_UP / 2)).toVar();
      const cut = max(inPanel, abs(p.x).sub(outer).add(panelW).negate().sub(p.y.sub(top).add(TAKEN_UP)).add(0.03).mul(Math.SQRT1_2)).toVar();
      over(tones.ground, cover(cut.sub(0.007), px));
      over(tones.main, max(rim(cut, 0.0045, px), rim(cut.add(0.008), px, px)));
      let furniture = cover(cut.add(0.01), px);
      if (paper) {
        const border = max(abs(p.x).sub(page.aspect.mul(0.5)), abs(p.y).sub(0.5)).add(0.021).toVar();
        over(tones.ground, step(0, border));
        over(tones.note, rim(border, px.mul(1.3), px));
        furniture = max(furniture, step(0.001, border));
      }
      over(tones.main, words.x.mul(furniture));
      over(tones.calm, words.z.mul(furniture));
      over(tones.hot, words.y.mul(furniture));

      if (paper) {
        // Folded three times across and once down: each panel lies a little differently to the
        // light, and the ink has worn off along the folds.
        const across = p.x.div(page.aspect).add(0.5).mul(4).toVar();
        const down = p.y.add(0.5).mul(2).toVar();
        const lean = mod(floor(across).add(floor(down)), 2).mul(2).sub(1);
        const shade = fract(across).sub(0.5).mul(lean).mul(0.055).add(fract(down).sub(0.5).mul(0.04).mul(lean));
        const nearFold = min(abs(fract(across.add(0.5)).sub(0.5)).mul(page.aspect).div(4), abs(fract(down.add(0.5)).sub(0.5)).div(2)).toVar();
        const wobble = sin(p.x.mul(311)).mul(sin(p.y.mul(287))).mul(0.5).add(0.5);
        const within = step(0.5, across).mul(step(across, 3.5)).max(step(abs(p.y), 0.1));
        colour.mulAssign(shade.add(1).sub(smoothstep(0, 0.012, nearFold).oneMinus().mul(0.05).mul(within)));
        colour.assign(mix(colour, tones.ground, cover(nearFold.sub(px.mul(0.7)), px).mul(within).mul(wobble.mul(0.6).add(0.2))));
      }
      return colour;
    })()));

    const figures = createFigures(c, page, 420, {
      order: 5, tones, sheet: 2048,
      faces: { slab: { face: 'tight', weight: 0.27, cap: 230, glyphs: 'ABCDEFGHIJKLMNOPQRSTUVWXY' }, tight: { face: 'tight', cap: 110, glyphs: '0123456789%' }, tiny: { face: 'tiny', cap: 40 } },
    });
    group.add(figures.mesh);

    // A plate keeps clear of the panels in the upper corners.
    const free = (col, row, reach) => {
      const [x, y] = middleOf(col, row);
      const wide = reach * lay.corner;
      return x + wide < lay.aspect / 2 - inset - panelW.value || y + wide * 0.87 < 0.5 - inset - TAKEN_UP;
    };

    // The column the words for silence stand on.
    const quietAt = () => Math.max(2, Math.round((lay.columns - 1) * 0.5));
    let quietFor = 0;
    let quietOpen = 0;
    let dropped = false;
    let shown = 0;
    let sinceShown = 1;
    function setFigures() {
      figures.begin(1);
      const still = posted.array[PLATES + 1];
      if (still.w > 0.05) ['ALL', 'GONE'].forEach((word, i) => {
        const [x, y] = middleOf(quietAt() * (i ? 1 : -1), lay.rows >> 1);
        const size = (still.z * 1.35) / figures.widthOf('GONE', 'slab');
        figures.text(word, { x, y: y - size / 2, size, face: 'slab', align: 'center', tone: 2 });
      });
      field.plates.forEach((plate) => {
        if (!plate.on || field.lost !== null) return;
        const size = PLATE_SIZES[plate.size] * lay.corner * opening(plate.open);
        for (const side of [-1, 1]) {
          const [x, y] = middleOf(plate.at[0] * side, plate.at[1]);
          const line = plate.words[side < 0 ? 0 : 1].split(' ');
          const deep = Math.min(...line.map((word) => (size * 1.42) / figures.widthOf(word, 'slab')), size * (line.length > 1 ? 0.48 : 0.72));
          line.forEach((word, i) => figures.text(word, { x, y: y + (line.length > 1 ? (i ? -deep * 1.09 : deep * 0.09) : -deep / 2), size: deep, face: 'slab', align: 'center', tone: 4 }));
          const under = y - (line.length > 1 ? deep * 1.09 : deep / 2);
          figures.text(`${hertzText(hertzAt(plate.at[1], plate.at[0] & 1))} HZ`, { x, y: under - size * 0.17, size: size * 0.09, face: 'tiny', align: 'center', tone: 4 });
          figures.text(`UP ${plate.age.toFixed(1)} S`, { x, y: under + (y - under) * 2 + size * 0.08, size: size * 0.09, face: 'tiny', align: 'center', tone: 4 });
        }
      });
      const whole = posted.array[PLATES];
      if (whole.w > 0) {
        const size = whole.z * 0.4;
        figures.text('MAP', { x: 0, y: size * 0.42, size, face: 'slab', align: 'center', tone: 4 });
        figures.text('LOST', { x: 0, y: -size * 0.82, size, face: 'slab', align: 'center', tone: 4 });
        figures.text('PLEASE REMAIN IN TIME', { x: 0, y: -size * 1.1, size: size * 0.12, face: 'tiny', align: 'center', tone: 4 });
      }
      const right = lay.aspect / 2 - inset - 0.018;
      const under = 0.5 - inset;
      figures.text(`${Math.round(shown * 100)}%`, { x: right, y: under - 0.088, size: 0.066, most: panelW.value * 0.45, face: 'tight', align: 'right', tone: shown > 0.15 ? 1 : 0 });
      figures.end();
    }

    return [{
      object: group,
      frame: ({ dt }, ridge) => {
        const aspect = c.resolution.value.x / Math.max(c.resolution.value.y, 1);
        fit(aspect);
        panelW.value = panelWidth(aspect / 2);
        page.frame();
        still.frame();
        ears.update(ridge, dt);
        const drop = c.signals.drop.value > 0.6;
        const each = Math.max(2, Math.round((COLUMN_HOLDS * c.u.spacing.value) / USUAL_SPACING));
        field.update({ dt, heard: ears.now, cuts: ridge?.cuts ?? 0, each, rows: lay.rows, columns: lay.columns, drop: drop && !dropped, free });
        dropped = drop;

        const ease = 1 - Math.exp(-dt / LIFT_TIME);
        for (let r = 0; r < MOST_ROWS; r++) for (let col = 0; col < COLUMNS; col++) {
          const i = col + r * COLUMNS;
          data[i] = field.levels[i];
          const up = r < lay.rows ? field.levels[i] ** 2 : 0;
          rise[i] += (up - rise[i]) * ease;
        }
        tiles.needsUpdate = true;
        lifts.needsUpdate = true;

        field.plates.forEach((plate, i) => {
          const [col, row] = plate.at;
          posted.array[i].set(col * lay.pitch, (row + (col & 1) * 0.5) * lay.high, PLATE_SIZES[plate.size] * lay.corner * opening(plate.open), plate.on && field.lost === null ? 1 : 0);
        });
        const { lost } = field;
        const opened = lost === null ? 0 : Math.min(1, Math.max(0, (lost - 0.12) / 0.16), Math.max(0, (LOST.over + LOST.stays - lost) / 0.16));
        posted.array[PLATES].set(0, lay.front / 2, lay.front * 0.42 * opening(opened), opened > 0 ? 1 : 0);
        gone.value = lost !== null && lost < LOST.over + LOST.stays ? 1 : 0;
        for (let r = 0; r < MOST_ROWS; r++) heard.array[r] = field.now[r];

        quietFor = c.signals.silence.value > 0.5 ? quietFor + dt : 0;
        quietOpen = Math.min(1, Math.max(0, quietOpen + (quietFor > QUIET_FOR ? dt : -dt) / 0.16));
        const col = quietAt();
        posted.array[PLATES + 1].set(col * lay.pitch, ((lay.rows >> 1) + (col & 1) * 0.5) * lay.high, lay.corner * (lay.tall ? 2.6 : 3.75) * opening(quietOpen), quietOpen);

        sinceShown += dt;
        if (sinceShown > 0.1) { sinceShown = 0; shown = field.share; }
        setFigures();
      },
      dispose: () => { page.dispose(); ears.dispose(); still.dispose(); figures.dispose(); tiles.dispose(); lifts.dispose(); },
    }];
  },
};

// A plate's size as it opens, as a share: it is there at once, small, and springs to its full size.
const opening = (t) => 0.3 + 0.7 * (1 - (1 - t) ** 3);

const panelWidth = (half) => Math.min(0.31, half - 0.045);

// A small picture read smoothly, as a cubic curve through its sixteen nearest points, with no edge
// where one gives way to the next. Every point is read as it is and weighed here: a sampler's own
// smoothing goes in steps, and contours drawn from it wobble. `at` is in the picture's own
// points, its first point's middle at 0.
function smoothly(picture, at) {
  const whole = floor(at).toVar();
  const f = at.sub(whole).toVar();
  const [f2, f3] = [f.mul(f).toVar(), f.mul(f).mul(f).toVar()];
  const weights = [
    f2.mul(3).sub(f3).sub(f.mul(3)).add(1).div(6), f3.mul(3).sub(f2.mul(6)).add(4).div(6),
    f3.mul(-3).add(f2.mul(3)).add(f.mul(3)).add(1).div(6), f3.div(6),
  ].map((weight) => weight.toVar());
  let sum = float(0);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
    const point = whole.add(vec2(x - 1, y - 1)).clamp(vec2(0), vec2(COLUMNS - 1, MOST_ROWS - 1));
    sum = sum.add(textureLoad(picture, ivec2(int(point.x), int(point.y))).x.mul(weights[x].x).mul(weights[y].y));
  }
  return sum;
}

// What stands in the two upper corners: which map this is and how to read it, and how much of it
// is lost.
function drawPanels(pen, half, paper) {
  const inset = paper ? 0.03 : 0.02;
  const wide = panelWidth(half);
  const [left, right, top] = [-half + inset + 0.018, half - inset - 0.018, 0.5 - inset];
  pen.wipe(-half + inset, top - TAKEN_UP, wide, TAKEN_UP).wipe(half - inset - wide, top - TAKEN_UP, wide, TAKEN_UP);
  pen.ink(0).text('WAVEFORM TABLE', { x: left, y: top - 0.042, size: 0.0265, most: wide - 0.09 });
  const hex = (x, y, r) => Array.from({ length: 6 }, (_, i) => [x + r * Math.cos((i * Math.PI) / 3), y + r * Math.sin((i * Math.PI) / 3)]);
  const each = (wide - 0.05) / 4;
  ['GONE', 'SEEN', 'FELT', 'LOST'].forEach((word, i) => {
    const [x, y] = [left + 0.012 + i * each, top - 0.076];
    if (i === 0) pen.ink(0).loop(hex(x, y, 0.007));
    if (i === 1) pen.ink(0).loop(hex(x, y, 0.0095), 2.2);
    if (i === 2) pen.ink(0).shape(hex(x, y, 0.0115));
    if (i === 3) pen.ink(1).shape(hex(x, y, 0.0115));
    pen.ink(i === 3 ? 1 : 0).text(word, { x: x - 0.0115, y: y - 0.0275, size: 0.0085, face: 'tiny' });
  });
  pen.ink(2).text('SHEET 19', { x: left + wide - 0.036, y: top - 0.023, size: 0.0075, face: 'tiny', align: 'right' });
  pen.ink(0).text('FORGOTTEN SOURCE', { x: right - wide + 0.036 + 0.022, y: top - 0.043, size: 0.0125, most: wide * 0.36 });
  pen.text('UNDER SCOPE', { x: right - wide + 0.036 + 0.022, y: top - 0.063, size: 0.0125, most: wide * 0.36 });
  pen.text('NO SUCH KNOWN', { x: right - wide + 0.036 + 0.022, y: top - 0.083, size: 0.0125, most: wide * 0.36 });
  pen.ink(2).text(paper ? 'WAY OUT EITHER SIDE' : 'HONORABLE SYNCRONIS', { x: right, y: top - 0.112, size: 0.0075, face: 'tiny', align: 'right', most: wide - 0.07 });
  if (!paper) return;
  // The border's letters and numbers, by which a place on the map is told.
  pen.wipe(-half, 0.479, half * 2, 0.021).wipe(-half, -0.5, half * 2, 0.021).wipe(-half, -0.5, 0.021, 1).wipe(half - 0.021, -0.5, 0.021, 1);
  const cells = Math.round(half * 8);
  for (let i = 0; i < cells; i++) {
    const x = -half + ((i + 0.5) / cells) * half * 2;
    for (const y of [0.4855, -0.4945]) pen.ink(2).text(String.fromCharCode(65 + i), { x, y, size: 0.009, face: 'tiny', align: 'center' });
    if (i) for (const y of [0.479, -0.5]) pen.box(-half + (i / cells) * half * 2, y, 0.0008, 0.021);
  }
  for (let i = 0; i < 6; i++) {
    const y = -0.5 + (i + 0.5) / 6;
    for (const x of [-half + 0.0105, half - 0.0105]) pen.text(String(6 - i), { x, y: y - 0.0045, size: 0.009, face: 'tiny', align: 'center' });
    if (i) for (const x of [-half, half - 0.021]) pen.box(x, -0.5 + i / 6, 0.021, 0.0008);
  }
}
