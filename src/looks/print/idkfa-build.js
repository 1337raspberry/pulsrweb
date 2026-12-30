// Puts rooms of the corridor game's level together and joins them end to end. A room is laid
// out by itself, as the outlines of its sectors, with its way in along the x axis from (0, 0);
// what the renderer (idkfa-draw.js) reads is worked out from those here.
//
// Outlines are joined wherever they run along one another, whether or not their corners meet,
// and a piece may be cut out of a sector anywhere, its edge included: an alcove, a beam across a
// corridor, a crate, a patch of light. An edge with nothing on its other side is a solid wall.

// Two corners this near one another, in units, are the same corner.
const SAME = 0.25;
// A step up higher than this, in units, is a wall, and shows the wall's texture.
const STEP = 32;
const keyOf = (x1, y1, x2, y2) => `${Math.round(x1 / SAME)},${Math.round(y1 / SAME)},${Math.round(x2 / SAME)},${Math.round(y2 / SAME)}`;
const cornerOf = (x, y) => `${Math.round(x / SAME)},${Math.round(y / SAME)}`;

const modulo = (v, n) => ((v % n) + n) % n;

// Twice the area inside a loop of points, above 0 where it runs anticlockwise.
const turning = (loop) => loop.reduce((sum, [x, y], i) => {
  const [nx, ny] = loop[(i + 1) % loop.length];
  return sum + x * ny - nx * y;
}, 0);

// A place a room can be set down: where its (0, 0) goes, which way its x axis runs, how high its
// ground is, and whether it is turned over left to right. `at(x, y)` is a point of the room on
// the map.
export function placed(x, y, angle, z = 0, mirrored = false) {
  // Quarter turns come out exact, so that rooms meet corner to corner however far they go.
  const tidy = (v) => (Math.abs(v - Math.round(v)) < 1e-9 ? Math.round(v) : v);
  const cos = tidy(Math.cos(angle));
  const sin = tidy(Math.sin(angle));
  const side = mirrored ? -1 : 1;
  return { x, y, z, angle, mirrored, at: (lx, ly) => [x + lx * cos - ly * side * sin, y + lx * sin + ly * side * cos] };
}

// Makes the pieces of one room set down at `place`.
//
//   sector(outline, look, holes)   a patch of ground with the corners `outline`, either way
//       round, less any `holes` (each an outline). `look` is what idkfa-draw.js reads of a sector
//       (floor, ceil, floorTex, ceilTex or sky, light, tint) with `wall`, the texture on its
//       solid walls, and `step`, that on the front of a step up and over a way through (or
//       `low` and `top` for each by itself). `front` and `hang` are the same two as the sector
//       shows them to its neighbours: the front of a crate, the picture on a door. Heights are
//       above the room's own ground. Any other keys are kept as they are.
//   cut(from, outline, look)       takes a piece out of sector `from`, and with a `look` fills it
//       with a sector of its own. Without one it is solid, with the wall `solid`. Pieces may
//       touch one another and the edge of `from`, but not lie over one another.
//   face(a, b, what)               dresses the walls that lie between two points: { mid, low,
//       top, u, v, shade }. `u` counts from `a` or from `b`, whichever is on the left as seen;
//       with `centred` the texture's middle is in the middle instead.
//   corner(x, y)                   a corner walls are to be parted at
//   thing(kind, x, y, more)        something standing in the room
//   way(points)                    the walk through it, a list of [x, y]
//   done()                         joins the sectors and gives the room
export function createRoom(place) {
  const sectors = [];
  const things = [];
  const walk = [];
  const faces = [];
  const corners = new Map();
  let edges = [];

  const corner = (x, y) => corners.set(cornerOf(x, y), [x, y]);

  function loopOf(sector, outline, inside, solid) {
    // A sector lies to the right of its walls: outside loops run clockwise, holes the other way.
    const clockwise = turning(outline) * (place.mirrored ? -1 : 1) < 0;
    const turned = clockwise !== inside;
    const n = outline.length;
    for (let i = 0; i < n; i++) {
      const p = outline[i];
      const q = outline[(i + 1) % n];
      corner(p[0], p[1]);
      const [a, b] = turned ? [q, p] : [p, q];
      edges.push({ ax: a[0], ay: a[1], bx: b[0], by: b[1], sector, solid });
    }
  }

  function sector(outline, look, holes = []) {
    const made = { tint: 0, shiftX: 0, shiftY: 0, sky: null, ...look, walls: [], seen: -1 };
    made.light = look.light ?? 0.6;
    made.lit = made.light;
    loopOf(made, outline, true, null);
    for (const hole of holes) loopOf(made, hole, false, null);
    sectors.push(made);
    return made;
  }

  function cut(from, outline, look = null, solid = null) {
    loopOf(from, outline, false, solid);
    return look ? sector(outline, look) : null;
  }

  // Parts every edge at the corners that lie along it.
  function part() {
    const points = [...corners.values()];
    const parted = [];
    for (const edge of edges) {
      const { ax, ay, bx, by } = edge;
      const ex = bx - ax;
      const ey = by - ay;
      const square = ex * ex + ey * ey;
      const slack = SAME * 0.5 * Math.sqrt(square);
      const x0 = Math.min(ax, bx) - SAME;
      const x1 = Math.max(ax, bx) + SAME;
      const y0 = Math.min(ay, by) - SAME;
      const y1 = Math.max(ay, by) + SAME;
      let on = null;
      for (let i = 0; i < points.length; i++) {
        const [x, y] = points[i];
        if (x < x0 || x > x1 || y < y0 || y > y1) continue;
        if (Math.abs((x - ax) * ey - (y - ay) * ex) > slack) continue;
        const t = ((x - ax) * ex + (y - ay) * ey) / square;
        if (t * t * square < SAME * SAME || (1 - t) * (1 - t) * square < SAME * SAME) continue;
        (on ??= []).push([t, x, y]);
      }
      if (!on) { parted.push(edge); continue; }
      on.sort((p, q) => p[0] - q[0]);
      let [fx, fy] = [ax, ay];
      for (const [, x, y] of [...on, [1, bx, by]]) {
        parted.push({ ...edge, ax: fx, ay: fy, bx: x, by: y });
        [fx, fy] = [x, y];
      }
    }
    return parted;
  }

  // Leaves out the edges a sector has on both sides of the same line: where a piece was cut out
  // of it right at its edge, or two pieces touch.
  function tidied(parted) {
    const byKey = new Map();
    const left = new Set();
    for (const edge of parted) {
      const back = keyOf(edge.bx, edge.by, edge.ax, edge.ay);
      const others = byKey.get(back);
      const i = others ? others.findIndex((other) => other.sector === edge.sector) : -1;
      if (i >= 0) {
        left.delete(others[i]);
        others.splice(i, 1);
        continue;
      }
      const key = keyOf(edge.ax, edge.ay, edge.bx, edge.by);
      if (byKey.has(key)) byKey.get(key).push(edge);
      else byKey.set(key, [edge]);
      left.add(edge);
    }
    return left;
  }

  // What was asked for of the wall from (ax, ay) to (bx, by), if anything.
  function faceOf(ax, ay, bx, by) {
    let found = null;
    for (const face of faces) {
      const { x0, y0, ex, ey, len } = face;
      const away = (x, y) => Math.abs((x - x0) * ey - (y - y0) * ex) / len;
      if (away(ax, ay) > SAME || away(bx, by) > SAME) continue;
      const from = ((ax - x0) * ex + (ay - y0) * ey) / len;
      const to = ((bx - x0) * ex + (by - y0) * ey) / len;
      if (Math.min(from, to) < -SAME || Math.max(from, to) > len + SAME) continue;
      found = { ...found, ...face.what };
      if (face.what.u !== undefined || face.what.centred) {
        const along = to > from ? from : len - from;
        const width = (face.what.mid ?? face.what.low ?? face.what.top)?.w ?? 64;
        found.u = face.what.centred ? along - len / 2 + width / 2 : along + face.what.u;
      }
    }
    return found ?? {};
  }

  return {
    sector, cut, corner,
    face(a, b, what) {
      const ex = b[0] - a[0];
      const ey = b[1] - a[1];
      faces.push({ x0: a[0], y0: a[1], ex, ey, len: Math.hypot(ex, ey), what });
      corner(...a);
      corner(...b);
    },
    thing(kind, x, y, more = {}) {
      const [mx, my] = place.at(x, y);
      const made = { kind, x: mx, y: my, ...more };
      things.push(made);
      return made;
    },
    way(points) {
      for (const [x, y] of points) walk.push(place.at(x, y));
    },
    done() {
      const open = new Map();
      for (const made of sectors) {
        made.floor += place.z;
        made.ceil += place.z;
      }
      for (const edge of tidied(part())) {
        const { ax, ay, bx, by, sector: own } = edge;
        const [x1, y1] = place.at(ax, ay);
        const [x2, y2] = place.at(bx, by);
        const ex = x2 - x1;
        const ey = y2 - y1;
        const len = Math.hypot(ex, ey);
        const what = faceOf(ax, ay, bx, by);
        const wall = {
          x1, y1, ex, ey, len, sector: own, next: null, twin: null,
          mid: what.mid ?? edge.solid ?? own.wall, top: null, low: null,
          // Counted from the room's own corner, so that a picture runs on past a parting.
          u: modulo(what.u ?? (ax * (bx - ax) + ay * (by - ay)) / len, 1024),
          v: 0,
          shade: what.shade ?? (Math.abs(ey) < 1e-6 ? -1 : Math.abs(ex) < 1e-6 ? 1 : 0),
          frame: -1, rx: 0, ry: 0, cross: 0,
          what, ground: place.z,
        };
        hang(wall);
        own.walls.push(wall);
        join(wall, open);
      }
      edges = [];
      for (const each of things) each.sector ??= sectorAt(sectors, each.x, each.y);
      return { place, sectors, things, walk, open };
    },
  };
}

// Settles which textures `wall` shows and how high they hang. A plain wall's picture stands on
// the room's ground whatever the heights of the floor and the ceiling there, so that it runs on
// from one sector to the next; a step's hangs from its edge and a door's stands on its foot.
function hang(wall) {
  const { sector, next, what, ground } = wall;
  const step = sector.step ?? sector.wall;
  const under = next ? next.floor - sector.floor : 0;
  wall.top = what.top ?? next?.hang ?? sector.top ?? step;
  wall.low = what.low ?? next?.front ?? sector.low ?? (under > STEP ? sector.wall : step);
  if (what.v !== undefined) {
    wall.v = what.v;
    return;
  }
  wall.v = 0;
  if (!next) {
    wall.v = modulo(ground + wall.mid.h - sector.ceil, wall.mid.h);
    return;
  }
  // One offset has to do for what is over a way through and what is under it: the larger wins.
  const over = sector.sky && next.sky ? 0 : sector.ceil - next.ceil;
  if (over > 0 && over >= under) {
    if (wall.top === sector.wall) wall.v = modulo(ground - next.ceil, wall.top.h);
  } else if (under > 0 && wall.low === sector.wall) wall.v = modulo(ground + wall.low.h - next.floor, wall.low.h);
}

// Joins `wall` to the one that lies along it the other way, if `open` has it; otherwise leaves
// it there for another to find.
export function join(wall, open) {
  const { x1, y1, ex, ey } = wall;
  const back = keyOf(x1 + ex, y1 + ey, x1, y1);
  const other = open.get(back);
  if (!other) {
    open.set(keyOf(x1, y1, x1 + ex, y1 + ey), wall);
    return false;
  }
  open.delete(back);
  [wall.next, other.next] = [other.sector, wall.sector];
  [wall.twin, other.twin] = [other, wall];
  hang(wall);
  hang(other);
  return true;
}

// Parts `wall`, one with nothing on its other side, at the point `t` (0 to 1) of the way along it,
// and gives the further part.
function partAt(wall, t) {
  const further = {
    ...wall, x1: wall.x1 + wall.ex * t, y1: wall.y1 + wall.ey * t, ex: wall.ex * (1 - t), ey: wall.ey * (1 - t), len: wall.len * (1 - t),
    u: modulo(wall.u + wall.len * t, 1024),
  };
  wall.ex *= t;
  wall.ey *= t;
  wall.len *= t;
  wall.sector.walls.push(further);
  return further;
}

// Parts the open edges of room `a` at the corners of the open edges of room `b` that lie on them, so
// that a way out meets a way in however the floor on either side of it is laid.
function matchEdges(a, b, between) {
  const corners = [];
  for (const wall of b.open.values()) if (between(wall)) corners.push([wall.x1, wall.y1], [wall.x1 + wall.ex, wall.y1 + wall.ey]);
  const waiting = [...a.open.values()].filter(between);
  while (waiting.length > 0) {
    const wall = waiting.pop();
    const { x1, y1, ex, ey, len } = wall;
    for (const [x, y] of corners) {
      const along = ((x - x1) * ex + (y - y1) * ey) / len;
      if (along < SAME || along > len - SAME || Math.abs((x - x1) * ey - (y - y1) * ex) > SAME * 0.5 * len) continue;
      a.open.delete(keyOf(x1, y1, x1 + ex, y1 + ey));
      const further = partAt(wall, along / len);
      for (const each of [wall, further]) {
        a.open.set(keyOf(each.x1, each.y1, each.x1 + each.ex, each.y1 + each.ey), each);
        waiting.push(each);
      }
      break;
    }
  }
}

// Joins the edges that room `b` has on the line of its way in to those room `a` has there. Other
// walls of theirs may touch, the map being free to lie over itself, and stay solid. Gives how
// many it joined.
export function joinRooms(a, b) {
  let joined = 0;
  const { x, y, angle } = b.place;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  const onLine = (px, py) => Math.abs((px - x) * cos + (py - y) * sin) < SAME;
  const between = ({ x1, y1, ex, ey }) => onLine(x1, y1) && onLine(x1 + ex, y1 + ey);
  matchEdges(a, b, between);
  matchEdges(b, a, between);
  for (const [key, wall] of [...b.open]) {
    if (wall.next || !between(wall)) continue;
    const { x1, y1, ex, ey } = wall;
    const back = keyOf(x1 + ex, y1 + ey, x1, y1);
    if (!a.open.has(back)) continue;
    join(wall, a.open);
    b.open.delete(key);
    joined += 1;
  }
  return joined;
}

// Takes room `a` away from what it was joined to, so that it can be let go of: the ways into it
// become solid.
export function partRooms(a) {
  const own = new Set(a.sectors);
  for (const sector of a.sectors) {
    for (const wall of sector.walls) {
      if (!wall.next || own.has(wall.next)) continue;
      const { twin } = wall;
      twin.next = null;
      twin.twin = null;
      hang(twin);
      wall.next = null;
      wall.twin = null;
    }
  }
}

// Moves a sector's ceiling (a door, a block that hangs) and leaves the pictures on its own walls
// where they were, rather than taking them along.
export function moveCeil(sector, ceil) {
  const by = ceil - sector.ceil;
  if (by === 0) return;
  sector.ceil = ceil;
  for (const wall of sector.walls) if (!wall.next) wall.v = modulo(wall.v - by, wall.mid.h);
}

// Whether (x, y) is inside `sector`.
export function inside(sector, x, y) {
  let odd = false;
  for (const { x1, y1, ex, ey } of sector.walls) {
    const y2 = y1 + ey;
    if ((y1 > y) !== (y2 > y) && x < x1 + (ex * (y - y1)) / ey) odd = !odd;
  }
  return odd;
}

export const sectorAt = (sectors, x, y) => sectors.find((sector) => inside(sector, x, y)) ?? null;

// The sector (x, y) is in for something that was last in `from`: looked for there first, then
// through the ways out of it, up to `deep` sectors on. Null if it is in none of them.
export function follow(from, x, y, deep = 4) {
  if (inside(from, x, y)) return from;
  let edge = [from];
  const looked = new Set(edge);
  for (let i = 0; i < deep; i++) {
    const further = [];
    for (const sector of edge) {
      for (const { next } of sector.walls) {
        if (!next || looked.has(next)) continue;
        if (inside(next, x, y)) return next;
        looked.add(next);
        further.push(next);
      }
    }
    edge = further;
  }
  return null;
}
