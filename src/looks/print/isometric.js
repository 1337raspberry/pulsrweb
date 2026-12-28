// Solids in the manner of an instruction manual: isometric, black line on white, a heavy
// outline and thin inner edges, with whatever is behind hidden. A solid is a profile pushed
// through a length along one axis; several, back to front, make a piece.
//
// The axes: x runs down to the right, y down to the left and z up, all at the same scale.
const [C, S] = [Math.cos(Math.PI / 6), 0.5];
export const iso = ([x, y, z]) => [(x - y) * C, (x + y) * S - z];

const TAU = Math.PI * 2;
export const round = (r, n = 40, from = 0) => Array.from({ length: n }, (_, i) => [Math.cos(from + (i / n) * TAU) * r, Math.sin(from + (i / n) * TAU) * r]);
export const rect = (w, h, cut = 0) => (cut ? [
  [-w / 2 + cut, -h / 2], [w / 2 - cut, -h / 2], [w / 2, -h / 2 + cut], [w / 2, h / 2 - cut], [w / 2 - cut, h / 2], [-w / 2 + cut, h / 2], [-w / 2, h / 2 - cut], [-w / 2, -h / 2 + cut],
] : [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]]);

// Where a point of a profile lies: the profile's own two directions and how far along the
// axis. For x the profile is (y, z), for y (x, z) and for z (x, y).
const put = { x: ([a, b], t) => [t, a, b], y: ([a, b], t) => [a, t, b], z: ([a, b], t) => [a, b, t] };
// Twice the area on the page, above or below 0 by which way round the points run.
const area = (points) => points.reduce((sum, p, i) => {
  const q = points[(i + 1) % points.length];
  return sum + p[0] * q[1] - q[0] * p[1];
}, 0);

// Draws on two canvases' worth of ink in one: red is what the piece covers, green its lines
// and blue its tone (0 white to 1 shaded). `k` is pixels to a unit.
export function pencil(ctx, k, { heavy, thin }) {
  const flat = (points) => points.map((p) => iso(p).map((v) => v * k));
  const trace = (points) => {
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  };
  const fill = (points, tone) => {
    trace(points);
    ctx.closePath();
    ctx.fillStyle = `rgb(255,0,${Math.round(tone * 255)})`;
    ctx.fill();
    ctx.strokeStyle = ctx.fillStyle;
    ctx.lineWidth = 1;
    ctx.stroke();
  };
  const stroke = (points, width, closed = false) => {
    trace(points);
    if (closed) ctx.closePath();
    ctx.strokeStyle = 'rgb(255,255,0)';
    ctx.lineWidth = width;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();
  };
  // A profile pushed from `from` to `to` along `axis`, its middle at `at` in the other two
  // directions. `smooth` leaves out the edges between its sides, for something round.
  function solid(axis, profile, from, to, { at = [0, 0], smooth = false, tones = [0.34, 0.1], taper = 1 } = {}) {
    const [near, far] = [Math.max(from, to), Math.min(from, to)];
    const placed = (t, s) => flat(profile.map(([a, b]) => put[axis]([a * s + at[0], b * s + at[1]], t)));
    const front = placed(near, taper);
    const back = placed(far, 1);
    const turn = Math.sign(area(front)) || 1;
    const n = profile.length;
    const seen = profile.map((_, i) => {
      const j = (i + 1) % n;
      // Its edges run the same way round as the end's do when it faces the reader too.
      return area([back[i], back[j], front[j], front[i]]) * turn > 1e-6;
    });
    profile.forEach((_, i) => {
      if (!seen[i]) return;
      const j = (i + 1) % n;
      // Sides are shaded by which way they lie on the page.
      const [dx, dy] = [front[j][0] - front[i][0], front[j][1] - front[i][1]];
      const lean = Math.abs(dy) / (Math.hypot(dx, dy) || 1);
      fill([back[i], back[j], front[j], front[i]], tones[0] * lean + (dy * turn > 0 ? 0.04 : 0));
    });
    profile.forEach((_, i) => {
      const before = seen[(i - 1 + n) % n];
      const j = (i + 1) % n;
      if (seen[i]) stroke([back[i], back[j]], heavy);
      if (seen[i] || before) {
        const rim = seen[i] !== before;
        if (rim || !smooth) stroke([back[i], front[i]], rim ? heavy : thin);
      }
    });
    fill(front, tones[1]);
    profile.forEach((_, i) => stroke([front[i], front[(i + 1) % n]], seen[i] ? thin : heavy));
    return { front, near };
  }
  // Lines and shapes lying on a plane that faces the reader, `t` along its axis.
  const mark = (axis, t, points, { width = thin, closed = false, tone = null } = {}) => {
    const on = flat(points.map((p) => put[axis](p, t)));
    if (tone !== null) fill(on, tone);
    stroke(on, width, closed);
  };
  // A ring pushed along an axis: as `solid`, with a round hole in its near end. One that is
  // `open` is seen through.
  const ring = (axis, big, small, from, to, options = {}) => {
    solid(axis, round(big, 56), from, to, { smooth: true, ...options });
    const near = Math.max(from, to);
    const { at: [x, y] = [0, 0] } = options;
    const hole = round(small, 44).map(([a, b]) => [a + x, b + y]);
    if (options.open) {
      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      trace(flat(hole.map((p) => put[axis](p, near))));
      ctx.fill();
      ctx.restore();
    }
    mark(axis, near, hole, { closed: true, tone: options.open ? null : 0.85, width: heavy * 0.7 });
  };
  return { solid, mark, ring, ctx, k, heavy, thin };
}

// How far a drawing reaches from its middle on the page, [left, top, right, bottom] in its own
// units (y down), found by drawing it with a pencil that only takes note.
export function reachOf(draw) {
  const found = [Infinity, Infinity, -Infinity, -Infinity];
  const note = (x, y) => {
    found[0] = Math.min(found[0], x);
    found[1] = Math.min(found[1], y);
    found[2] = Math.max(found[2], x);
    found[3] = Math.max(found[3], y);
  };
  const nothing = () => {};
  const ctx = { save: nothing, restore: nothing, beginPath: nothing, closePath: nothing, fill: nothing, stroke: nothing, moveTo: note, lineTo: note };
  draw(pencil(ctx, 1, { heavy: 0, thin: 0 }));
  return found;
}
