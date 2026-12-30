// What can be seen, shot or stood in, in the corridor game's level: straight lines walked from
// one sector to the next (idkfa-draw.js says what a sector is), and how much room there is round
// a point. Whoever moves or shoots in the game asks here.

// The most sectors a line is followed through.
const THROUGH = 48;
// A way through lower than this, in units, is no way through for anything on foot.
export const HEADROOM = 56;
// The highest step anything on foot can take, in units.
export const STEP = 24.5;

// Follows a line from (x, y, z) in `sector` along (dx, dy), a direction one unit long, rising by
// `rise` a unit, for up to `most` units. Gives { far, sector, wall, open }: how far it got, where,
// the wall it met (null for a floor, a ceiling or nothing), and whether it met nothing at all.
export function trace(sector, x, y, z, dx, dy, rise, most) {
  let at = 0;
  for (let i = 0; i < THROUGH; i++) {
    let wall = null;
    let best = Infinity;
    const { walls } = sector;
    for (let k = 0; k < walls.length; k++) {
      const w = walls[k];
      const under = dx * w.ey - dy * w.ex;
      if (under >= 0) continue;
      const rx = w.x1 - x;
      const ry = w.y1 - y;
      const s = (rx * w.ey - ry * w.ex) / under;
      if (s >= best || s < at - 0.01) continue;
      const along = (rx * dy - ry * dx) / under;
      if (along < -1e-7 || along > 1 + 1e-7) continue;
      best = s;
      wall = w;
    }
    const end = Math.min(best, most);
    const height = z + rise * end;
    if (height < sector.floor && rise < 0) return { far: Math.max(at, (sector.floor - z) / rise), sector, wall: null, open: false };
    if (height > sector.ceil && rise > 0) return { far: Math.max(at, (sector.ceil - z) / rise), sector, wall: null, open: false };
    if (best >= most) return { far: most, sector, wall: null, open: true };
    const { next } = wall;
    if (!next || height < next.floor || (height > next.ceil && !(next.sky && sector.sky))) return { far: best, sector, wall, open: false };
    at = best;
    sector = next;
  }
  return { far: at, sector, wall: null, open: false };
}

// Whether a point `high` above the foot of `b` can be seen from `a` at height `z`. Both are
// { x, y, sector }, and `b` has its foot at `b.z`.
export function sees(a, z, b, high) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const far = Math.hypot(dx, dy);
  if (far < 1) return true;
  return trace(a.sector, a.x, a.y, z, dx / far, dy / far, (b.z + high - z) / far, far - 0.5).open;
}

// Whether `wall` stops someone in `sector` who climbs no more than `step` and goes down no more
// than `drop`.
export function stops(wall, sector, step, drop) {
  const { next } = wall;
  if (!next) return true;
  if (next.floor - sector.floor > step || sector.floor - next.floor > drop) return true;
  return Math.min(next.ceil, sector.ceil) - Math.max(next.floor, sector.floor) < HEADROOM;
}

// How far (x, y), a point of `sector`, is from the nearest thing that stops someone on foot, up
// to `most` units.
export function roomRound(sector, x, y, most, step = STEP, drop = Infinity, been = []) {
  let least = most;
  been.push(sector);
  for (const wall of sector.walls) {
    const rx = x - wall.x1;
    const ry = y - wall.y1;
    const t = Math.max(0, Math.min(1, (rx * wall.ex + ry * wall.ey) / (wall.len * wall.len)));
    const far = Math.hypot(rx - wall.ex * t, ry - wall.ey * t);
    if (far >= least) continue;
    if (stops(wall, sector, step, drop)) least = far;
    else if (!been.includes(wall.next)) least = roomRound(wall.next, x, y, least, step, drop, been);
  }
  return least;
}
