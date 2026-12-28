// Pages out of an instruction manual: a machine drawn in black line and taken to pieces. Every
// part belongs to a band and has gone from its seat, along its axis, as far as that band is
// loud, turning red; faint outlines hang where it was a moment ago. The row of parts along
// the foot is the spectrum again as a list, each box filled as high as its band. Down the
// side, where a manual shows the steps before this one, is the machine as it stood a while
// ago. On a drop the page is turned, to another machine.
import { Group, Vector4 } from 'three/webgpu';
import { abs, clamp, float, fract, max, mix, screenUV, select, smoothstep, step, texture, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { FLAT, createEars, createPage, sheetOf } from '../print/print.js';
import { LAID, ink } from '../print/label-kit.js';
import { letter } from '../print/lettering.js';
import { pencil, reachOf } from '../print/isometric.js';
import { MACHINES } from '../print/manual-machines.js';
import { PAGES, layOut, print, printBack } from '../print/manual-page.js';

const BANDS = 24;
// Pixels to a height in the drawings of the parts, how wide their sheet is, and the room left
// round each.
const FINE = 1500;
const SHEET = 4096;
const ROOM = 4;
// The two weights of line, in heights.
const HEAVY = 0.0029;
const THIN = 0.00115;
// How many rows ago the faint outlines are from, and the steps before.
const GHOSTS = [5, 11];
const STEPS_BACK = [16, 34, 54];
// The machine's size in a step's box, to the box's height.
const SMALL = 1.2;
// Seconds a page takes to turn, how soon another may, and how long after it the new machine
// takes to settle.
const TURN = 0.6;
const RESTS = 3;
const SETTLES = 1.1;
const MOST = 700;
// The peak setting at which the numbers here hold, and the room left under the page's head, in
// heights, for parts that are pushed along the machine as well.
const FULL_AT = 0.6;
const CLEAR = 0.012;

const clamp01 = (v) => Math.min(1, Math.max(0, v));

export default {
  name: 'manual',
  ridge: false,
  page: true,
  layout: FLAT,
  place: ({ along, height }) => vec3(along, height, 0),
  extras(c) {
    const { u } = c;
    const group = new Group();
    const page = createPage(c);
    const ears = createEars(BANDS, { keeps: 128 });
    // Where the page being turned is folded, across the picture in heights.
    const fold = uniform(9);
    const across = screenUV.x.sub(0.5).mul(page.aspect);
    const right = page.aspect.mul(0.5);

    const paper = mix(mix(c.background, c.ink, 0.018), vec3(1), c.light);
    const [tone, spot] = c.stops;
    const shade = mix(mix(c.background, c.stops[2], 0.55), c.stops[2], c.light);

    // One page with its machine. `shows` is 0 with the whole of it in sight, 1 to the left of
    // the page that is being turned over it, and 2 to the right of the fold.
    function createSheet(index) {
      const about = PAGES[index];
      const machine = MACHINES[index]();
      const { pieces, bands } = machine;
      const shows = uniform(0);
      const mine = select(shows.lessThan(0.5), float(1), select(shows.lessThan(1.5), step(across, fold.mul(2).sub(right)), step(fold, across)));
      const own = new Group();

      // Every drawing once, packed in rows.
      const drawn = new Map();
      const cells = [];
      pieces.forEach((piece) => {
        const key = piece.same ?? piece;
        if (!drawn.has(key)) {
          const [x0, y0, x1, y1] = reachOf(piece.draw);
          const cell = { draw: piece.draw, x0, y0, w: Math.ceil((x1 - x0 + HEAVY * 2) * FINE) + ROOM * 2, h: Math.ceil((y1 - y0 + HEAVY * 2) * FINE) + ROOM * 2 };
          drawn.set(key, cell);
          cells.push(cell);
        }
        piece.cell = drawn.get(key);
      });
      let [x, y, high] = [0, 0, 0];
      for (const cell of [...cells].sort((a, b) => b.h - a.h)) {
        if (x + cell.w > SHEET) [x, y, high] = [0, y + high, 0];
        Object.assign(cell, { x, y });
        x += cell.w;
        high = Math.max(high, cell.h);
      }
      const deep = y + high;
      const art = sheetOf((ctx) => {
        for (const cell of cells) {
          ctx.save();
          // The drawing's own origin in its cell.
          cell.ox = ROOM + (HEAVY - cell.x0) * FINE;
          cell.oy = ROOM + (HEAVY - cell.y0) * FINE;
          ctx.translate(cell.x + cell.ox, cell.y + cell.oy);
          cell.draw(pencil(ctx, FINE, { heavy: HEAVY * FINE, thin: THIN * FINE }));
          ctx.restore();
        }
      });
      for (const cell of cells) {
        cell.rect = [cell.x / SHEET, 1 - (cell.y + cell.h) / deep, (cell.x + cell.w) / SHEET, 1 - cell.y / deep];
      }

      // It is painted a few frames later, and a canvas without a context cannot be read till then.
      art.canvas.getContext('2d');
      const printed = sheetOf((ctx, w, h) => print(ctx, w, h, about, bands));
      // The machine's middle and size, and which way its axis leans.
      const field = uniform(new Vector4());
      own.add(page.sheet((p) => {
        const inks = texture(printed.texture, vec2(p.x.div(page.aspect).add(0.5), p.y.add(0.5)));
        // A band of the page's tone behind the machine, along its axis.
        const lean = p.x.sub(field.x).mul(field.w).add(p.y.sub(field.y));
        const edge = page.px.div(c.pixelRatio);
        const block = smoothstep(edge.negate(), edge, abs(lean).sub(field.z.mul(0.2))).oneMinus();
        const ground = mix(c.background, mix(c.background, tone, 0.34), block);
        const colour = ground.mul(inks.a.oneMinus()).add(c.ink.mul(inks.r)).add(spot.mul(inks.g));
        return ink(colour, mine);
      }, { order: index * 10, transparent: true, material: LAID }));

      // The parts: a = the drawing's place on its sheet; b = [how loud, 1 a ghost or 2 one in a
      // list or a step, how far it shows, how far it is sunk in the board].
      const marks = page.marks(MOST, {
        order: index * 10 + 3, material: LAID,
        colour: (q) => {
          const m = texture(art.texture, mix(q.a.xy, q.a.zw, q.at));
          const [face, line, dark] = [m.r, m.g, m.b];
          const loud = smoothstep(0.1, 0.62, q.b.x);
          const fill = mix(mix(paper, shade, dark), mix(spot, spot.mul(0.42), dark), loud);
          const whole = vec4(fill.mul(max(face.sub(line), 0)).add(c.ink.mul(line)), m.a);
          const ghost = ink(spot, line.mul(q.b.z));
          // What is still down in the board does not show.
          const under = q.b.w.greaterThan(0).select(step(abs(q.from.x).mul(0.5774).sub(q.b.w), q.from.y.add(q.b.y)), 1);
          return q.b.z.greaterThan(0).select(ghost, whole.mul(under)).mul(mine);
        },
      });
      // Lines from a part to its seat, dashed: a = [how long a dash and its gap are, 0, 0, 0].
      const leads = page.marks(120, {
        order: index * 10 + 2, material: LAID,
        colour: (q) => ink(c.ink, step(fract(q.from.y.add(q.size.y.mul(0.5)).div(q.a.x)), 0.6).mul(mine)),
      });
      // The boxes of the list along the foot: b = [its level].
      const list = page.marks(BANDS, {
        order: index * 10 + 1, material: LAID,
        colour: (q) => {
          const line = page.px;
          const out = max(abs(q.from.x).sub(q.size.x.mul(0.5)), abs(q.from.y).sub(q.size.y.mul(0.5)));
          const full = step(q.at.y, q.b.x);
          const lip = smoothstep(0, line, abs(q.at.y.sub(q.b.x).mul(q.size.y))).oneMinus().mul(step(0.02, q.b.x));
          return ink(mix(mix(paper, spot, full), c.ink, max(step(line.negate(), out), lip)), mine);
        },
      });
      // Numbers in circles, each on a line to its part.
      const numbers = sheetOf((ctx, w) => {
        const side = w / 8;
        for (let i = 0; i < BANDS; i++) {
          const [cx, cy] = [(i % 8 + 0.5) * side, (Math.floor(i / 8) + 0.5) * side];
          ctx.fillStyle = '#f00';
          ctx.beginPath();
          ctx.arc(cx, cy, side * 0.46, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#0f0';
          ctx.beginPath();
          ctx.arc(cx, cy, side * 0.4, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#f00';
          letter(ctx, String(i + 1), { x: cx, y: cy + side * 0.19, size: side * 0.38, face: 'tight', align: 'centre' });
        }
      });
      numbers.canvas.getContext('2d');
      const tags = page.marks(BANDS, {
        order: index * 10 + 4, material: LAID,
        colour: (q) => {
          const m = texture(numbers.texture, mix(q.a.xy, q.a.zw, q.at));
          return vec4(c.ink.mul(m.r).add(paper.mul(m.g)), m.a).mul(mine);
        },
      });
      own.add(marks.mesh, leads.mesh, list.mesh, tags.mesh);
      group.add(own);

      const levels = new Float32Array(bands);
      const out = new Float32Array(pieces.length * 2);
      // The loudest of the ears' bands that a band of the machine's lies over.
      const hear = (i, back) => {
        const from = Math.floor((i * BANDS) / bands);
        const to = Math.max(from + 1, Math.floor(((i + 1) * BANDS) / bands));
        let loudest = 0;
        for (let k = from; k < to; k++) loudest = Math.max(loudest, back ? ears.was(k, back) : ears.now[k]);
        return clamp01(loudest);
      };
      const posed = (back, burst) => {
        for (let i = 0; i < bands; i++) levels[i] = Math.max(hear(i, back), burst);
        machine.pose(levels, out, (i, row) => Math.max(hear(i, back + row * 6), burst * 0.7), Math.min(1, room / (u.peak.value / FULL_AT)));
      };

      let at = null;
      let made = false;
      // The share of their way up that the parts can go and stay under the page's head.
      let room = 1;
      return {
        shows, own,
        get made() { return made; },
        make() {
          art.fit(SHEET, deep);
          numbers.fit(1024, 384);
          made = true;
        },
        fit(aspect) {
          printed.fit(Math.min(4096, 1964 * aspect), Math.min(1964, 4096 / aspect));
          at = layOut(aspect);
          const [mx, my, mw, mh] = at.main;
          const size = at.scale * about.size;
          at.centre = [mx + mw / 2 + about.at[0] * at.scale, my + mh / 2 + about.at[1] * at.scale];
          at.size = size;
          const roof = (at.main[1] + at.main[3] - CLEAR - at.centre[1]) / size;
          room = Math.min(...pieces.filter((piece) => machine.rises(piece) > 0).map((piece) => (roof - piece.at[1] + piece.cell.y0) / machine.rises(piece)), 1e3);
          field.value.set(at.centre[0], at.centre[1], size, index === 0 ? -0.5774 : 0.5774);
        },
        frame(burst) {
          let n = 0;
          const reach = u.peak.value / FULL_AT;
          const put = (k, [cx, cy], size, level, ghost = 0) => {
            const { cell, at: seat, sunk = 0, kind } = pieces[k];
            const [w, h] = [cell.w / FINE, cell.h / FINE];
            const up = seat[1] + out[k * 2 + 1] * reach;
            const dy = (cell.oy - cell.h / 2) / FINE;
            marks.set(n++, {
              x: cx + (seat[0] + out[k * 2] * reach + (cell.w / 2 - cell.ox) / FINE) * size, y: cy + (up + dy) * size, w: w * size, h: h * size,
              a: cell.rect, b: [kind === 'core' || kind === 'board' ? 0 : level, (out[k * 2 + 1] * reach + dy) * size, ghost, sunk * size],
            });
          };
          const levelOf = ({ band, row }, back) => (row ? hear(band, back + row * 6) : hear(band, back));

          // The steps before, the oldest at the foot.
          at.steps.forEach(([x, y, w, h], i) => {
            const back = Math.min(120, STEPS_BACK[i] * (u.rows.value / 60));
            posed(back, 0);
            const size = Math.min(h * SMALL, w * 0.76) * about.small;
            pieces.forEach((piece, k) => {
              if (piece.kind === 'inner' || piece.kind === 'knob') return;
              put(k, [x + w * 0.53, y + h * 0.43], size, levelOf(piece, back));
            });
          });
          // Where the parts were a moment ago.
          posed(0, burst);
          const moved = out.slice();
          GHOSTS.forEach((back, g) => {
            posed(back, 0);
            for (const k of machine.ghosts) {
              const far = Math.hypot(out[k * 2] - moved[k * 2], out[k * 2 + 1] - moved[k * 2 + 1]);
              if (far > 0.012) put(k, at.centre, at.size, 0, 0.42 - g * 0.18);
            }
          });
          posed(0, burst);
          pieces.forEach((piece, k) => put(k, at.centre, at.size, Math.max(levelOf(piece, 0), burst)));

          // The list: a box for each band with its part in it.
          const [lx, ly, lw, lh] = at.list;
          const cellWide = lw / bands;
          for (let i = 0; i < bands; i++) {
            list.set(i, { x: lx + (i + 0.5) * cellWide, y: ly + lh / 2, w: cellWide - 0.004, h: lh, b: [hear(i, 0), 0, 0, 0] });
            const k = machine.shown[i];
            const { cell } = pieces[k];
            // A key's long shaft is cut off a little way down.
            const key = pieces[k].kind === 'key';
            const high = key ? 0.075 : cell.h / FINE;
            const size = Math.min((cellWide - 0.012) / (cell.w / FINE), (lh * 0.72) / high);
            const [w, h] = [(cell.w / FINE) * size, (cell.h / FINE) * size];
            marks.set(n++, { x: lx + (i + 0.5) * cellWide, y: ly + lh / 2 - (key ? (h - high * size) / 2 : 0), w, h, a: cell.rect, b: [0, key ? 0.058 * size - h / 2 : 0, 0, key ? 0.014 * size : 0] });
          }
          list.count(bands);
          marks.count(n);

          // The dashed axes.
          let m = 0;
          const line = (x0, y0, x1, y1, dash) => {
            leads.set(m++, { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: 0.0013 * u.lineWidth.value, h: Math.hypot(x1 - x0, y1 - y0), turn: Math.atan2(x0 - x1, y1 - y0), a: [dash, 0, 0, 0] });
          };
          const [cx, cy] = at.centre;
          for (const { piece, seat, from } of machine.leads) {
            const end = (k) => [cx + (from[0] + out[k * 2] * reach) * at.size, cy + (from[1] + out[k * 2 + 1] * reach) * at.size];
            line(...end(seat), ...end(piece), 0.0085);
          }
          if (machine.axis) {
            const far = machine.axis.reach * at.size;
            line(cx - far * 0.866, cy + far * 0.5, cx + far * 0.866, cy - far * 0.5, 0.02);
          }
          // The numbers.
          let t = 0;
          const tag = (i, x, y) => {
            const [col, row] = [i % 8, Math.floor(i / 8)];
            tags.set(t++, { x, y, w: 0.0225 * at.scale, h: 0.0225 * at.scale, a: [col / 8, 1 - (row + 1) / 3, (col + 1) / 8, 1 - row / 3] });
          };
          if (index === 0) {
            pieces.forEach((piece, k) => {
              if (piece.kind !== 'knob' || piece.band % 2) return;
              const [x, y] = [cx + (piece.at[0] + out[k * 2] * reach) * at.size, cy + (piece.at[1] + out[k * 2 + 1] * reach) * at.size];
              const [tx, ty] = [x + 0.05 * at.scale, y - 0.029 * at.scale];
              line(x + 0.012, y - 0.007, tx, ty, 1);
              tag(piece.band, tx, ty);
            });
          }
          if (index === 1) {
            pieces.forEach((piece, k) => {
              if (piece.band % 2) return;
              const [x, y] = [cx + (piece.at[0] + out[k * 2] * reach) * at.size, cy + (piece.at[1] + out[k * 2 + 1] * reach) * at.size];
              // All on two lines along the axis, clear of the widest part.
              const row = piece.band % 4 ? 0.032 : 0;
              const roof = at.main[1] + at.main[3] - (0.055 - row) * at.scale;
              const high = Math.min((0.255 + row) * at.size, roof - y);
              line(x, y, x, y + high, 1);
              tag(piece.band, x, y + high + 0.01 * at.scale);
            });
          }
          leads.count(m);
          tags.count(t);
        },
        dispose() {
          for (const each of [art, printed, numbers]) each.dispose();
        },
      };
    }

    const sheets = PAGES.map((_, i) => createSheet(i));
    // The page that is being turned, from the back: it is wound round the fold.
    const back = sheetOf(printBack);
    const leaf = page.sheet((p) => {
      const wide = right.sub(fold);
      const from = fold.sub(p.x);
      const on = step(0, from).mul(step(from, wide));
      const curl = clamp(from.div(0.16), 0, 1);
      const light = mix(0.55, 1, smoothstep(0, 0.75, curl)).add(smoothstep(0.35, 0.6, curl).mul(smoothstep(0.6, 1, curl).oneMinus()).mul(0.12));
      const at = vec2(wide.mul(0.5).sub(from).div(0.9).add(0.5), p.y.div(0.16).add(0.5));
      const inside = step(abs(at.x.sub(0.5)), 0.5).mul(step(abs(at.y.sub(0.5)), 0.5));
      const type = texture(back.texture, clamp(at, 0, 1)).a.mul(inside).mul(0.2);
      const face = mix(mix(c.background, paper, 0.5), c.ink, type).mul(light);
      // What it throws on the page under it, on either side.
      const ahead = smoothstep(0, 0.09, from.sub(wide)).oneMinus().mul(step(wide, from)).mul(0.34);
      const behind = smoothstep(0, 0.12, from.negate()).oneMinus().mul(step(from, 0)).mul(0.42);
      return ink(face, on).add(vec4(0, 0, 0, max(ahead, behind)));
    }, { order: 40, transparent: true, material: LAID });
    group.add(leaf);
    back.fit(1440, 256);

    let open = 0;
    let next = 0;
    let since = Infinity;
    let dropped = false;
    let shape = 0;
    let frames = 0;
    return [{
      object: group,
      frame: ({ dt }, ridge) => {
        const aspect = c.resolution.value.x / c.resolution.value.y;
        page.frame();
        ears.update(ridge, dt);
        // One page's drawings a frame, so that none of them is waited for at the drop.
        const waiting = sheets.find((sheet, i) => !sheet.made && i <= frames);
        waiting?.make();
        frames++;
        if (aspect !== shape) {
          for (const sheet of sheets) sheet.fit(aspect);
          shape = aspect;
        }
        const hit = c.signals.drop.value > 0.8;
        if (hit && !dropped && since > RESTS) {
          next = (open + 1) % sheets.length;
          since = 0;
        }
        dropped = hit;
        since += dt;
        const turning = since < TURN;
        if (!turning) open = next;
        const t = clamp01(since / TURN);
        fold.value = turning ? aspect / 2 - aspect * (t * t * (3 - 2 * t)) : 9;
        leaf.visible = turning || frames < 4;
        const burst = 0.9 * clamp01(1 - (since - TURN * 0.4) / SETTLES) ** 2 * (since < SETTLES + TURN ? 1 : 0);
        sheets.forEach((sheet, i) => {
          sheet.own.visible = i === open || (turning && i === next) || frames < 4;
          sheet.shows.value = !turning ? (i === open ? 0 : 1) : i === next ? 2 : 1;
          if (sheet.own.visible && sheet.made) sheet.frame(turning && i === open ? 0 : burst);
        });
      },
      dispose: () => {
        for (const each of [page, ears, back, ...sheets]) each.dispose();
      },
    }];
  },
};
