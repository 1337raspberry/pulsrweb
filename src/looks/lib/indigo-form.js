// The form the tiles of the `indigo` look make: every tile is a relief of nine small columns, and
// once the big cube has landed the columns even out, close up and join into one solid thing with
// no seam in it. This works out which column stands beside which, and from their heights where
// each of them ends and which of its edges are open to be seen. Plain arithmetic, in cells.
import { add, clamp01, cross, dot, mix, negate, smooth, turnBoth } from './indigo-roll.js';

// Columns along each side of a tile.
export const ACROSS = 3;
const PITCH = 1 / ACROSS;
// The room left at the rim of a tile and between its columns, on each side of both.
const RIM = 0.034;
const GAP = 0.013;
// Columns that have joined reach this far into one another, so that no pixel falls between them.
const LAP = 0.0012;

const same = (a, b) => dot(a, b) > 0.5;
const keyOf = (p) => p.map((x) => Math.round(x * 2)).join();

// The three faces that are seen, each with the way up from it (`n`), the two ways across it and
// the turn that lays x, y and z along `u`, `n` and `v`.
const CORNER = 1 / Math.sqrt(3);
const third = (sign) => [CORNER * Math.sin(Math.PI / 3) * sign, CORNER * Math.sin(Math.PI / 3) * sign, CORNER * Math.sin(Math.PI / 3) * sign, Math.cos(Math.PI / 3)];
const FACES = [
  { n: [0, 1, 0], u: [1, 0, 0], turn: [0, 0, 0, 1] },
  { n: [1, 0, 0], u: [0, 0, 1], turn: third(-1) },
  { n: [0, 0, 1], u: [0, 1, 0], turn: third(1) },
].map((face) => ({ ...face, v: cross(face.u, face.n) }));
export const faceOf = (n) => FACES.find((face) => same(face.n, n));

// Turns a vector by a quaternion.
export function turned([x, y, z, w], a) {
  const t = turnBoth(turnBoth([x, y, z, w], [...a, 0]), [-x, -y, -z, w]);
  return [t[0], t[1], t[2]];
}

// Lays the form out for a path: `cells`, every cell of it, and `columns`, nine to a cell in the same
// order. A cell's `sides` and a column's are those towards -u, +u, -v and +v.
export function createForm({ cells: one, second }) {
  const cells = [];
  [one, second].filter(Boolean).forEach((list, by) => {
    list.forEach((c, k) => {
      const face = faceOf(c.n);
      const before = list[k - 1];
      const comes = !before ? c.d : before.over ? negate(before.n) : before.d;
      cells.push({
        ...c, by, k, face, along: k / list.length, wide: 1 / list.length,
        // Which way the path comes in over this face and which way it goes on, the same at a loose end.
        comes, goes: c.d ?? comes,
        ways: [face.u.map((x) => 0 - x), face.u, face.v.map((x) => 0 - x), face.v],
      });
    });
  });
  const byKey = new Map(cells.map((c, i) => [keyOf(c.p), i]));
  cells.forEach((c, i) => {
    c.sides = c.ways.map((d) => {
      const flat = byKey.get(keyOf(add(c.p, d)));
      if (flat !== undefined) return { to: flat, over: false };
      const over = byKey.get(keyOf(add(add(c.p, d, 0.5), c.n, -0.5)));
      // Of two that meet over an edge one fills the corner that both leave open.
      return over === undefined ? null : { to: over, over: true, fills: i < over };
    });
  });
  const columns = [];
  cells.forEach((c, cell) => {
    for (let i = 0; i < ACROSS; i++) for (let j = 0; j < ACROSS; j++) {
      const sides = [[i - 1, j, i === 0], [i + 1, j, i === ACROSS - 1], [i, j - 1, j === 0], [i, j + 1, j === ACROSS - 1]].map(([a, b, rim], s) => {
        if (!rim) return { to: cell * ACROSS ** 2 + a * ACROSS + b, cell, over: false, rim: false };
        const beside = c.sides[s];
        if (!beside) return null;
        if (beside.over) return { to: null, cell: beside.to, over: true, fills: beside.fills, rim: true };
        // The column across the join, on a tile of the same face and so laid out the same way.
        const [x, y] = [(a + ACROSS) % ACROSS, (b + ACROSS) % ACROSS];
        return { to: beside.to * ACROSS ** 2 + x * ACROSS + y, cell: beside.to, over: false, rim: true };
      });
      columns.push({ cell, i, j, nth: i * ACROSS + j, u: (i + 0.5) * PITCH - 0.5, v: (j + 0.5) * PITCH - 0.5, sides });
    }
  });
  return { cells, columns, talls: new Float32Array(columns.length), melts: new Float32Array(cells.length) };
}

// How far along the path a place on cell `c` is, in cells, `u` and `v` across the face from its middle:
// half a cell short of the cell's own number where the path comes in and half past it where it goes
// on, turning about the corner in between where the path does.
export function placeOn({ k, comes, goes, face }, u, v) {
  const [goneIn, toGo] = [dot(face.u, comes) * u + dot(face.v, comes) * v + 0.5, 0.5 - dot(face.u, goes) * u - dot(face.v, goes) * v];
  return k - 0.5 + goneIn / Math.max(goneIn + toGo, 1e-6);
}

// Where a column stands and ends, by the heights in `form.talls` and how far each cell has melted
// into the next in `form.melts`, 0 to 1. Written into `out`: `low` and `high`, its ends across
// the face as `[u, v]` from the middle of its tile, and `open`, how far each of its four upper edges
// is there to be seen, 0 to 1, and up to 1 more where the side under it runs on into the face
// round the corner. `heights` gives the height of a whole cell once it has melted, and
// `round` how far an edge is rounded.
export function layColumn(form, index, heights, round, out) {
  const column = form.columns[index];
  const tall = form.talls[index];
  const own = form.melts[column.cell];
  for (let s = 0; s < 4; s++) {
    const side = column.sides[s];
    const axis = s >> 1;
    const outward = s % 2 ? 1 : -1;
    const edge = (axis ? column.v : column.u) + (outward * PITCH) / 2;
    const atRim = outward < 0 ? (axis ? column.j : column.i) === 0 : (axis ? column.j : column.i) === ACROSS - 1;
    let at = edge - outward * (atRim ? RIM : GAP) * (1 - own);
    let open = 1;
    if (side) {
      const joined = side.cell === column.cell ? own : (own + form.melts[side.cell]) / 2;
      at = edge - outward * mix(atRim ? RIM : GAP, 0 - LAP, joined);
      if (side.over) {
        if (side.fills) {
          at = edge - outward * mix(RIM, 0 - heights[side.cell], smooth(0, 1, joined));
          open = 1 + joined;
        }
        else open = 1 - joined;
      } else {
        open = Math.max(1 - joined, clamp01((tall - form.talls[side.to]) / round));
      }
    }
    out.open[s] = open;
    (outward < 0 ? out.low : out.high)[axis] = at;
  }
  return out;
}
