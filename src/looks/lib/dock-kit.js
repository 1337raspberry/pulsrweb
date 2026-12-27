// A kit of parts for modelling machinery in ordinary code: solid pieces with rounded-off
// edges, turned pieces and pipes, gathered into one mesh. Each point carries what a painted
// surface is made of besides its place: where it lies on its own face, in world units, how
// near an edge it is (paint wears off there first), which paint it has, how finely its face
// is cut into panels, and how much of the open air it sees. Nothing here draws or needs
// three.js.

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const times = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const size = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => {
  const l = size(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const middle = (points) => times(points.reduce(add, [0, 0, 0]), 1 / points.length);

// Points nearer a plane than this lie on it, in world units.
const FLAT = 1e-4;
// How wide the band along a face's edge is, in world units, over which `edge` falls to 0.
const RIM = 0.16;
// How far in from its edge a plate knows how far that is, in world units (see `sunk`).
const DEEP = 0.7;
// What a turned piece or a pipe of plated work gives for its size: too small for any lines.
const ROUND = -0.5;

// The faces of the smallest solid without hollows round `points`, each a list of their
// numbers in order round it, with the way it looks.
export function hullOf(points) {
  const faces = [];
  const n = points.length;
  const inside = middle(points);
  for (let a = 0; a < n; a++) {
    for (let b = a + 1; b < n; b++) {
      for (let c = b + 1; c < n; c++) {
        let normal = cross(sub(points[b], points[a]), sub(points[c], points[a]));
        if (size(normal) < 1e-9) continue;
        normal = unit(normal);
        let off = dot(normal, points[a]);
        if (dot(normal, inside) > off) {
          normal = times(normal, -1);
          off = -off;
        }
        if (faces.some((face) => dot(face.normal, normal) > 0.99999 && Math.abs(face.off - off) < FLAT * 4)) continue;
        const on = [];
        let outer = true;
        for (let i = 0; i < n && outer; i++) {
          const over = dot(normal, points[i]) - off;
          if (over > FLAT) outer = false;
          else if (over > -FLAT) on.push(i);
        }
        if (!outer) continue;
        const centre = middle(on.map((i) => points[i]));
        const right = unit(sub(points[on[0]], centre));
        const up = cross(normal, right);
        const angle = (i) => {
          const from = sub(points[i], centre);
          return Math.atan2(dot(from, up), dot(from, right));
        };
        on.sort((i, j) => angle(i) - angle(j));
        faces.push({ normal, off, loop: on });
      }
    }
  }
  return faces;
}

// Moves for `within`: each takes a point to a point; `turned` is the same for a direction.
export const shifted = (x, y, z) => ({ point: (p) => [p[0] + x, p[1] + y, p[2] + z], way: (d) => d });
export const mirrored = { point: (p) => [-p[0], p[1], p[2]], way: (d) => [-d[0], d[1], d[2]] };
export function turned(axis, degrees, about = [0, 0, 0]) {
  const [c, s] = [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)];
  const [a, b] = { x: [1, 2], y: [2, 0], z: [0, 1] }[axis];
  const way = (d) => {
    const out = [...d];
    out[a] = d[a] * c - d[b] * s;
    out[b] = d[a] * s + d[b] * c;
    return out;
  };
  return { point: (p) => add(way(sub(p, about)), about), way };
}

// A mesh being put together. Every piece takes `paint`, the number of its paint, `panel`,
// how large the panels its faces are cut into are, in world units (0 for none), and `glow`,
// a number for the paint's own use.
export function createKit(seed = 1, { plated = false } = {}) {
  const position = [];
  const normals = [];
  const skin = [];
  const make = [];
  const index = [];
  // The solid pieces, as the planes round them, for working out what hides what.
  const solids = [];
  const moves = [];
  let next = seed;
  const random = () => {
    next = (next * 16807) % 2147483647;
    return next / 2147483647;
  };

  const placed = (p) => moves.reduceRight((at, move) => move.point(at), p);
  const facing = (d) => moves.reduceRight((at, move) => move.way(at), d);

  const vertex = (p, n, [u, v, edge, own], [paint, panel, glow]) => {
    position.push(...p);
    normals.push(...n);
    skin.push(u, v, edge, own);
    make.push(paint, panel, glow, 1);
    return position.length / 3 - 1;
  };
  const at = (i) => position.slice(i * 3, i * 3 + 3);
  // A triangle turned to be seen from the side `out` looks to.
  const triangle = (a, b, c, out) => {
    const [i, j, k] = [a * 3, b * 3, c * 3];
    const [ax, ay, az] = [position[i], position[i + 1], position[i + 2]];
    const [bx, by, bz] = [position[j] - ax, position[j + 1] - ay, position[j + 2] - az];
    const [cx, cy, cz] = [position[k] - ax, position[k + 1] - ay, position[k + 2] - az];
    const [x, y, z] = [by * cz - bz * cy, bz * cx - bx * cz, bx * cy - by * cx];
    if (x * x + y * y + z * z < 1e-18) return;
    if (x * out[0] + y * out[1] + z * out[2] >= 0) index.push(a, b, c);
    else index.push(a, c, b);
  };

  // On plated work the nearness to an edge is told truly, and further in than the rim: past
  // it `edge` goes on falling below 0 at the same rate, to `DEEP` world units from the edge,
  // so that lines can be drawn that follow a plate's own outline. This adds that ring.
  function sunk(inner, inset, b, r, spots, centre, normal, place, own, coat) {
    const count = spots.length;
    let within = Infinity;
    let least = Infinity;
    spots.forEach((p, i) => {
      const along = sub(spots[(i + 1) % count], p);
      const long = size(along);
      least = Math.min(least, long);
      within = Math.min(within, Math.abs(dot(sub(centre, p), unit(cross(normal, along)))));
    });
    const deep = Math.min(DEEP, within * 0.6, least * 0.4);
    if (deep < r * 1.5) return inner;
    const ring = inset(b + deep).map((p) => vertex(p, normal, [...place(p), 1 - deep / RIM, own], coat));
    for (let i = 0; i < count; i++) {
      const j = (i + 1) % count;
      triangle(inner[i], inner[j], ring[j], normal);
      triangle(inner[i], ring[j], ring[i], normal);
    }
    return ring;
  }

  // A solid with no hollows round `points`, its edges rounded off by `bevel`.
  function solid(points, { paint = 0, panel = 0, glow = 0, bevel = 0.06, faces = null, rim = RIM } = {}) {
    const corners = points.map(placed);
    const shape = faces
      ? faces.map((loop) => {
        const [a, b, c] = loop.map((i) => corners[i]);
        const normal = unit(cross(sub(b, a), sub(c, a)));
        const inside = middle(corners);
        const flip = dot(normal, sub(a, inside)) < 0;
        const out = flip ? times(normal, -1) : normal;
        return { normal: out, off: dot(out, a), loop: flip ? [...loop].reverse() : loop };
      })
      : hullOf(corners);
    solids.push({ planes: shape.map(({ normal, off }) => [...normal, off]), corners });
    const own = random();
    const coat = [paint, panel, glow];
    const edges = new Map();
    const tips = new Map();
    for (const { normal, loop } of shape) {
      const spots = loop.map((i) => corners[i]);
      const count = spots.length;
      const lengths = spots.map((p, i) => size(sub(spots[(i + 1) % count], p)));
      const least = Math.min(...lengths);
      const b = Math.min(bevel, least * 0.3);
      const r = Math.min(rim, least * 0.3);
      const centre = middle(spots);
      const above = Math.abs(normal[1]) > 0.9 ? [0, 0, -1] : [0, 1, 0];
      const right = unit(cross(above, normal));
      const up = cross(normal, right);
      const place = (p) => [dot(sub(p, centre), right), dot(sub(p, centre), up)];
      // The face drawn in from its edges by `by`.
      const inset = (by) => spots.map((p, i) => {
        const before = unit(sub(p, spots[(i + count - 1) % count]));
        const after = unit(sub(spots[(i + 1) % count], p));
        const [m, n] = [cross(normal, before), cross(normal, after)];
        return add(p, times(add(m, n), by / Math.max(1 + dot(m, n), 0.3)));
      });
      // On plated work a face tells its own number, and how large it is, below 0.
      const faceOwn = plated ? random() : own;
      const faceCoat = plated ? [paint, -Math.max(...spots.map((p) => size(sub(p, centre)))), glow] : coat;
      const outer = inset(b).map((p) => vertex(p, normal, [...place(p), 1, faceOwn], faceCoat));
      const inner = inset(b + r).map((p) => vertex(p, normal, [...place(p), plated ? 1 - r / RIM : 0, faceOwn], faceCoat));
      for (let i = 0; i < count; i++) {
        const j = (i + 1) % count;
        triangle(outer[i], outer[j], inner[j], normal);
        triangle(outer[i], inner[j], inner[i], normal);
        const [from, to] = [loop[i], loop[j]];
        const key = from < to ? `${from}/${to}` : `${to}/${from}`;
        const side = from < to ? [outer[i], outer[j]] : [outer[j], outer[i]];
        const other = edges.get(key);
        if (other) {
          const out = add(other.normal, normal);
          triangle(other.side[0], other.side[1], side[1], out);
          triangle(other.side[0], side[1], side[0], out);
        } else edges.set(key, { side, normal });
        if (!tips.has(from)) tips.set(from, []);
        tips.get(from).push({ v: outer[i], normal });
      }
      const floor = plated ? sunk(inner, inset, b, r, spots, centre, normal, place, faceOwn, faceCoat) : inner;
      for (let i = 2; i < count; i++) triangle(floor[0], floor[i - 1], floor[i], normal);
    }
    // The corners, each a small patch between the faces that meet there.
    for (const list of tips.values()) {
      if (list.length < 3) continue;
      const out = unit(list.reduce((sum, { normal }) => add(sum, normal), [0, 0, 0]));
      const centre = middle(list.map(({ v }) => at(v)));
      const right = unit(sub(at(list[0].v), centre));
      const up = cross(out, right);
      const angle = ({ v }) => Math.atan2(dot(sub(at(v), centre), up), dot(sub(at(v), centre), right));
      const round = [...list].sort((a, b) => angle(a) - angle(b));
      for (let i = 2; i < round.length; i++) triangle(round[0].v, round[i - 1].v, round[i].v, out);
    }
  }

  const CUBE = [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]];
  // A block from the corner `low` to the corner `high`.
  function box(low, high, options) {
    const points = [];
    for (const x of [low[0], high[0]]) for (const y of [low[1], high[1]]) for (const z of [low[2], high[2]]) points.push([x, y, z]);
    solid(points, { faces: CUBE, ...options });
  }

  // A plate of armour: a face given by its corners in order, `thick` deep, looking the way
  // `out` does. With `raise` a second, smaller plate lies on it that far proud, `inset`
  // times its size.
  function slab(loop, thick, { out = [0, 0, 1], raise = 0, inset = 0.76, ...options } = {}) {
    const centre = middle(loop);
    let normal = [0, 0, 0];
    loop.forEach((p, i) => { normal = add(normal, cross(sub(p, centre), sub(loop[(i + 1) % loop.length], centre))); });
    normal = unit(normal);
    if (dot(normal, out) < 0) normal = times(normal, -1);
    // Its corners are brought onto one plane, or it would be creased from corner to corner.
    const level = loop.map((p) => sub(p, times(normal, dot(sub(p, centre), normal))));
    const back = (p, by) => add(p, times(normal, -by));
    solid([...level, ...level.map((p) => back(p, thick))], options);
    if (!raise) return;
    const drawn = (share, by) => level.map((p) => back(add(centre, times(sub(p, centre), share)), -by));
    solid([...drawn(inset, -0.05), ...drawn(inset * 0.96, raise)], { ...options, bevel: Math.min(options.bevel ?? 0.06, raise * 0.4) });
  }

  // A flat outline `[a, b]` pairs, carried from `from` to `to` along `axis`; the other two
  // axes, in the order x, y, z, take the pairs. `shrunk` is how much smaller it ends.
  function plate(outline, axis, from, to, { shrunk = 1, about = null, ...options } = {}) {
    const put = (a, b, along) => (axis === 'x' ? [along, a, b] : axis === 'y' ? [a, along, b] : [a, b, along]);
    const centre = about ?? [outline.reduce((s, p) => s + p[0], 0) / outline.length, outline.reduce((s, p) => s + p[1], 0) / outline.length];
    solid([
      ...outline.map(([a, b]) => put(a, b, from)),
      ...outline.map(([a, b]) => put(centre[0] + (a - centre[0]) * shrunk, centre[1] + (b - centre[1]) * shrunk, to)),
    ], options);
  }

  // A piece turned on a lathe: `profile` lists `[along, radius]` from the point `from`
  // towards `way`; two in one place make a hard step. Its corners are hard where the
  // profile turns by more than a little.
  function turnedOn(from, way, profile, { paint = 0, panel = 0, glow = 0, sides = 16 } = {}) {
    const axis = unit(way);
    const right = unit(cross(Math.abs(axis[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], axis));
    const up = cross(axis, right);
    const own = random();
    const coat = [paint, plated ? ROUND : panel, glow];
    const spot = (along, radius, a) => placed(add(add(from, times(axis, along)), add(times(right, Math.cos(a) * radius), times(up, Math.sin(a) * radius))));
    let run = 0;
    for (let i = 1; i < profile.length; i++) {
      const [[s0, r0], [s1, r1]] = [profile[i - 1], profile[i]];
      const long = Math.hypot(s1 - s0, r1 - r0);
      if (long < 1e-6) continue;
      const [lean, out] = [(r0 - r1) / long, (s1 - s0) / long];
      const lines = [[s0, r0, run], [s1, r1, run + long]].map(([s, r, v]) => Array.from({ length: sides + 1 }, (_, k) => {
        const a = (k / sides) * Math.PI * 2;
        const n = unit(facing(add(times(axis, lean), times(add(times(right, Math.cos(a)), times(up, Math.sin(a))), out))));
        return vertex(spot(s, r, a), n, [a * Math.max(r0, r1), v, Math.abs(s1 - s0) < 0.12 ? 0.8 : 0.1, own], coat);
      }));
      for (let k = 0; k < sides; k++) {
        const out3 = normals.slice(lines[0][k] * 3, lines[0][k] * 3 + 3);
        if (r0 > 1e-6) triangle(lines[0][k], lines[0][k + 1], lines[1][k + 1], out3);
        if (r1 > 1e-6) triangle(lines[0][k], lines[1][k + 1], lines[1][k], out3);
      }
      run += long;
    }
    // What hides what takes it as an eight-sided bar.
    const most = Math.max(...profile.map(([, r]) => r));
    const [low, high] = [Math.min(...profile.map(([s]) => s)), Math.max(...profile.map(([s]) => s))];
    const ends = [placed(add(from, times(axis, low))), placed(add(from, times(axis, high)))];
    const along = unit(sub(ends[1], ends[0]));
    const planes = [[...along, dot(along, ends[1])], [...times(along, -1), -dot(along, ends[0])]];
    const corners = [];
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      const n = unit(facing(add(times(right, Math.cos(a)), times(up, Math.sin(a)))));
      planes.push([...n, dot(n, ends[0]) + most * 0.96]);
      for (const end of [low, high]) corners.push(spot(end, most, a));
    }
    solids.push({ planes, corners });
  }

  // A round bar between two points.
  const rod = (from, to, radius, options) => turnedOn(from, sub(to, from), [[0, radius], [size(sub(to, from)), radius]], { sides: 8, ...options });

  // A pipe or a cable through `points`, smooth all along.
  function pipe(points, radius, { paint = 0, glow = 0, sides = 8 } = {}) {
    const own = random();
    const spots = points.map(placed);
    let right = null;
    let run = 0;
    let last = null;
    spots.forEach((p, i) => {
      const way = unit(sub(spots[Math.min(i + 1, spots.length - 1)], spots[Math.max(i - 1, 0)]));
      const beside = right ?? (Math.abs(way[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]);
      right = unit(sub(beside, times(way, dot(beside, way))));
      const up = cross(way, right);
      if (i) run += size(sub(p, spots[i - 1]));
      const ring = Array.from({ length: sides + 1 }, (_, k) => {
        const a = (k / sides) * Math.PI * 2;
        const n = add(times(right, Math.cos(a)), times(up, Math.sin(a)));
        return vertex(add(p, times(n, radius)), n, [a * radius, run, 0.1, own], [paint, plated ? ROUND : 0, glow]);
      });
      if (last) {
        for (let k = 0; k < sides; k++) {
          const out = normals.slice(ring[k] * 3, ring[k] * 3 + 3);
          triangle(last[k], last[k + 1], ring[k + 1], out);
          triangle(last[k], ring[k + 1], ring[k], out);
        }
      }
      last = ring;
    });
  }

  // A cable hung between two points, `sag` lower at its middle.
  function hung(from, to, sag, radius, options = {}) {
    const { steps = 12, ...rest } = options;
    pipe(Array.from({ length: steps + 1 }, (_, i) => {
      const t = i / steps;
      const p = add(from, times(sub(to, from), t));
      p[1] -= 4 * sag * t * (1 - t);
      return p;
    }), radius, rest);
  }

  // Runs `build` with everything it makes moved by `move`.
  function within(move, build) {
    moves.push(move);
    build();
    moves.pop();
  }

  // Works out how much open air each point sees, from the pieces near it: the kit's solids
  // are laid out on a grid of cells `cell` across, and each point looks about it over
  // `reach` world units. Written out number by number, because it is most of the work of a
  // part, and is done away from the page (dock-worker.js). Gives a share for each point.
  function shade({ cell = 0.3, reach = 2.4 } = {}) {
    const { cells, from, count: [w, h, d] } = gridOf(solids, cell);
    const fars = [0.35, 0.8, 1.4, 2.1, 3].filter((s) => s * cell * 2 <= reach * 1.2).map((s) => cell * 1.1 + s * cell * 2);
    const off = cell * 0.9;
    const opens = new Float32Array(position.length / 3);
    for (let v = 0; v < opens.length; v++) {
      const [nx, ny, nz] = [normals[v * 3], normals[v * 3 + 1], normals[v * 3 + 2]];
      const px = position[v * 3] + nx * off - from[0];
      const py = position[v * 3 + 1] + ny * off - from[1];
      const pz = position[v * 3 + 2] + nz * off - from[2];
      let open = 0;
      let all = 0;
      for (let k = 0; k < LOOKS.length; k++) {
        let [dx, dy, dz] = LOOKS[k];
        const facingIt = dx * nx + dy * ny + dz * nz;
        if (facingIt < 0) {
          dx -= nx * 2 * facingIt;
          dy -= ny * 2 * facingIt;
          dz -= nz * 2 * facingIt;
        }
        const weight = Math.abs(facingIt) + 0.15;
        let left = 1;
        for (let s = 0; s < fars.length; s++) {
          const far = fars[s];
          const x = Math.floor((px + dx * far) / cell);
          const y = Math.floor((py + dy * far) / cell);
          const z = Math.floor((pz + dz * far) / cell);
          if (x >= 0 && y >= 0 && z >= 0 && x < w && y < h && z < d && cells[(z * h + y) * w + x] === 1) {
            left = Math.min(far / reach, 1) * 0.6;
            break;
          }
        }
        open += left * weight;
        all += weight;
      }
      opens[v] = open / all;
    }
    return opens;
  }

  const arrays = () => ({
    position: new Float32Array(position), normal: new Float32Array(normals), skin: new Float32Array(skin), make: new Float32Array(make), index: new Uint32Array(index),
  });

  return { solid, box, slab, plate, turnedOn, rod, pipe, hung, within, shade, solids, random, arrays, get triangles() { return index.length / 3; } };
}

// Fourteen ways to look from a point: the middles of a cube's faces and its corners.
const LOOKS = [];
for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1]) if (Math.abs(x) + Math.abs(y) + Math.abs(z) !== 2 && (x || y || z)) LOOKS.push(unit([x, y, z]));

// The cells of a grid, `cell` across, that the middle of lies in one of `solids`. The grid
// is as large as they are, or from `low` to `high`.
export function gridOf(solids, cell, low = null, high = null) {
  const from = low ? [...low] : [Infinity, Infinity, Infinity];
  const to = high ? [...high] : [-Infinity, -Infinity, -Infinity];
  if (!low) {
    for (const { corners } of solids) {
      for (const p of corners) {
        for (let i = 0; i < 3; i++) {
          from[i] = Math.min(from[i], p[i]);
          to[i] = Math.max(to[i], p[i]);
        }
      }
    }
  }
  const count = from.map((x, i) => Math.max(Math.ceil((to[i] - x) / cell), 1));
  const [w, h, d] = count;
  const cells = new Uint8Array(w * h * d);
  const near = cell * 0.2;
  for (const { planes, corners } of solids) {
    const first = [];
    const last = [];
    for (let i = 0; i < 3; i++) {
      const line = corners.map((p) => p[i]);
      first.push(Math.max(Math.floor((Math.min(...line) - from[i]) / cell - 0.5), 0));
      last.push(Math.min(Math.ceil((Math.max(...line) - from[i]) / cell - 0.5), count[i] - 1));
    }
    // Along a row of cells such a solid is met in one stretch, whose ends its planes give.
    for (let z = first[2]; z <= last[2]; z++) {
      const pz = from[2] + (z + 0.5) * cell;
      for (let y = first[1]; y <= last[1]; y++) {
        const py = from[1] + (y + 0.5) * cell;
        let start = from[0] + (first[0] + 0.5) * cell;
        let end = from[0] + (last[0] + 0.5) * cell;
        for (let i = 0; i < planes.length && start <= end; i++) {
          const plane = planes[i];
          const rest = plane[3] + near - plane[1] * py - plane[2] * pz;
          if (plane[0] > 1e-9) end = Math.min(end, rest / plane[0]);
          else if (plane[0] < -1e-9) start = Math.max(start, rest / plane[0]);
          else if (rest < 0) end = -Infinity;
        }
        if (start > end) continue;
        const row = (z * h + y) * w;
        const to = Math.floor((end - from[0]) / cell - 0.5 + 1e-6);
        for (let x = Math.ceil((start - from[0]) / cell - 0.5 - 1e-6); x <= to; x++) cells[row + x] = 1;
      }
    }
  }
  return { cells, from, count };
}
