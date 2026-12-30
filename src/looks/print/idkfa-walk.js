// The runner's way through the corridor game's level: the walks of its rooms laid end to end, and
// where a distance along them is on the map. Distances count on from the level's first room and
// are never set back, whatever is let go of behind.

// Two corners of the way nearer than this, in units, are one.
const SAME = 0.5;

export function createWalk() {
  // The corners: { x, y, s }, s being how far along they are.
  let corners = [];
  // Which room has which stretch: { room, from, to }.
  let stretches = [];
  let hint = 0;

  const end = () => (corners.length ? corners[corners.length - 1].s : 0);
  const start = () => (corners.length ? corners[0].s : 0);

  function add(room) {
    const from = end();
    for (const [x, y] of room.walk) {
      const last = corners[corners.length - 1];
      if (!last) { corners.push({ x, y, s: 0 }); continue; }
      const long = Math.hypot(x - last.x, y - last.y);
      if (long > SAME) corners.push({ x, y, s: last.s + long });
    }
    stretches.push({ room, from, to: end() });
  }

  function drop(room) {
    stretches = stretches.filter((each) => each.room !== room);
    const from = stretches[0]?.from ?? 0;
    // The corner the first stretch starts at is kept, and one before it.
    while (corners.length > 3 && corners[2].s <= from) corners.shift();
    hint = 0;
  }

  // The corner that begins the part of the way `s` is on.
  function partOf(s) {
    let i = Math.min(hint, corners.length - 2);
    while (i > 0 && corners[i].s > s) i -= 1;
    while (i < corners.length - 2 && corners[i + 1].s <= s) i += 1;
    hint = i;
    return i;
  }

  // The middle of the stretch from `s - reach` to `s + reach`: the way with its corners rounded
  // off. A square corner is cut by about a third of `reach`.
  function at(s, reach) {
    const from = Math.max(start(), s - reach);
    const to = Math.min(end(), Math.max(from + 0.01, s + reach));
    let i = partOf(Math.min(from, to - 0.01));
    let [x, y, sum] = [0, 0, 0];
    for (; i < corners.length - 1 && corners[i].s < to; i++) {
      const [a, b] = [corners[i], corners[i + 1]];
      const t0 = Math.max(0, (from - a.s) / (b.s - a.s));
      const t1 = Math.min(1, (to - a.s) / (b.s - a.s));
      if (t1 <= t0) continue;
      const weight = (t1 - t0) * (b.s - a.s);
      const t = (t0 + t1) / 2;
      x += (a.x + (b.x - a.x) * t) * weight;
      y += (a.y + (b.y - a.y) * t) * weight;
      sum += weight;
    }
    if (sum === 0) return { x: corners[corners.length - 1].x, y: corners[corners.length - 1].y };
    return { x: x / sum, y: y / sum };
  }

  // The direction the way runs in at `s`, one unit long.
  function along(s, reach) {
    const a = at(s - 6, reach);
    const b = at(s + 6, reach);
    const long = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return { x: (b.x - a.x) / long, y: (b.y - a.y) / long };
  }

  // How far along the way (x, y) is, and how far to its left (below 0 to its right), looked for
  // between `from` and `to`.
  function nearest(x, y, from = start(), to = end()) {
    let best = { s: from, side: 0, away: Infinity };
    for (let i = 0; i < corners.length - 1; i++) {
      const [a, b] = [corners[i], corners[i + 1]];
      if (b.s < from || a.s > to) continue;
      const long = b.s - a.s;
      const [ex, ey] = [(b.x - a.x) / long, (b.y - a.y) / long];
      const t = Math.max(0, Math.min(long, (x - a.x) * ex + (y - a.y) * ey));
      const away = Math.hypot(x - a.x - ex * t, y - a.y - ey * t);
      if (away < best.away) best = { s: a.s + t, away, side: (y - a.y) * ex - (x - a.x) * ey >= 0 ? away : -away };
    }
    return best;
  }

  const stretchAt = (s) => stretches.find((each) => s < each.to) ?? stretches[stretches.length - 1];
  const stretchOf = (room) => stretches.find((each) => each.room === room);

  return { add, drop, at, along, nearest, stretchAt, stretchOf, start, end };
}
