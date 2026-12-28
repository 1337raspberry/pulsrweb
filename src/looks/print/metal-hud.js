// The linework of turn-of-the-century desktop art, drawn on a canvas: boxes with cut corners,
// grids, rows of crosses, leaders with a small square at the end. All sizes are in heights of
// the picture and y runs up, as in print/print.js; hairlines are given in CSS pixels.
export function pen(ctx, wide, high, pixel) {
  const X = (x) => wide / 2 + x * high;
  const Y = (y) => high / 2 - y * high;
  // A hairline's middle falls on a pixel's middle, so that it is one pixel and not two.
  const snap = (v, w) => (Math.round(w) % 2 ? Math.floor(v) + 0.5 : Math.round(v));
  const width = (w) => Math.max(1, Math.round(w * pixel));
  const path = (points, closed) => {
    const w = ctx.lineWidth;
    ctx.beginPath();
    points.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](snap(X(x), w), snap(Y(y), w)));
    if (closed) ctx.closePath();
  };
  return {
    ctx, X, Y, high, pixel,
    ink(colour, alpha = 1) {
      ctx.globalAlpha = alpha;
      ctx.fillStyle = colour;
      ctx.strokeStyle = colour;
    },
    line(points, w = 1, closed = false) {
      ctx.lineWidth = width(w);
      path(points, closed);
      ctx.stroke();
    },
    fill(points) {
      ctx.lineWidth = 2;
      path(points, true);
      ctx.fill();
    },
    box(x, y, w, h) {
      ctx.fillRect(Math.round(X(x)), Math.round(Y(y)), Math.max(1, Math.round(w * high)), Math.max(1, Math.round(h * high)));
    },
    ring(x, y, r, w = 1, from = 0, to = Math.PI * 2) {
      ctx.lineWidth = Math.max(1, w * pixel);
      ctx.beginPath();
      ctx.arc(X(x), Y(y), r * high, -to, -from);
      ctx.stroke();
    },
    grid(x, y, w, h, step, thick = 1) {
      ctx.lineWidth = width(thick);
      ctx.beginPath();
      for (let k = 0; k * step <= w + 1e-6; k++) {
        ctx.moveTo(snap(X(x + k * step), ctx.lineWidth), Y(y));
        ctx.lineTo(snap(X(x + k * step), ctx.lineWidth), Y(y - h));
      }
      for (let k = 0; k * step <= h + 1e-6; k++) {
        ctx.moveTo(X(x), snap(Y(y - k * step), ctx.lineWidth));
        ctx.lineTo(X(x + w), snap(Y(y - k * step), ctx.lineWidth));
      }
      ctx.stroke();
    },
    crosses(x, y, across, down, step, size) {
      ctx.lineWidth = width(1);
      ctx.beginPath();
      for (let i = 0; i < across; i++) for (let j = 0; j < down; j++) {
        const [a, b] = [snap(X(x + i * step), 1), snap(Y(y - j * step), 1)];
        ctx.moveTo(a - size * high, b);
        ctx.lineTo(a + size * high, b);
        ctx.moveTo(a, b - size * high);
        ctx.lineTo(a, b + size * high);
      }
      ctx.stroke();
    },
    // An arrow at 45 degrees, `size` across, pointing to the corner (`sx`, `sy`).
    arrow(x, y, size, sx = 1, sy = 1) {
      const t = size * 0.3;
      const at = (a, b) => [x + a * sx, y + b * sy];
      this.fill([at(size, size), at(size, 0), at(size - t, t), at(size - t, size - t * 2.4), at(t, 0), at(0, t), at(size - t * 2.4, size - t), at(t, size - t), at(0, size)]);
    },
  };
}

// The corners of a box from its top left, each cut by its own amount: top left, top right,
// bottom right, bottom left.
export function cut(x, y, w, h, [a = 0, b = 0, c = 0, d = 0]) {
  const out = [[x + a, y], [x + w - b, y]];
  if (b) out.push([x + w, y - b]);
  out.push([x + w, y - h + c]);
  if (c) out.push([x + w - c, y - h]);
  out.push([x + d, y - h]);
  if (d) out.push([x, y - h + d]);
  out.push([x, y - a]);
  return out;
}
