// The ridge as a sound: a stereo signal that draws the ridge's rows when the left channel
// moves a spot of light across a screen and the right moves it up and down. The rows are the
// ridge's own, laid out as the flat ridge is and seen through the look's own camera, and are
// drawn one after another, nearest first, the whole figure over and over.
//
// A signal has only so many samples a second, so a figure has only so many points, and every
// row and every jump is paid for out of them. There is no lifting the pen, either: where a
// nearer row hides part of one behind it, or a row is done, the signal can only leap to the
// next place, and the spot draws that leap too. Plain arithmetic, tested without a renderer.

// Samples a second, as the finest sound cards play, and how many times a second the whole
// figure is drawn; and so the points in a figure.
export const RATE = 192000;
export const FIGURES = 40;
export const POINTS = RATE / FIGURES;

// How far the signal may go either way, of 1: what lies outside is not drawn.
export const LIMIT = 0.985;
// Every how many of the ridge's points along a row is looked at.
const STRIDE = 2;
// The screen is this many columns across for working out what nearer rows hide, and a point
// this little over them counts as clear of them (a screen is 2 tall).
const COLUMNS = 1024;
const CLEAR = 0.002;
// How much of a climb counts towards a stretch's share of the points: 0 would give a peak no
// more than flat ground, and draw its sides coarse and faint, and 1 would draw all alike.
const CLIMB = 0.45;
// A row drawn this faintly gets this share of the points it would have at full strength.
const FAINTEST = 0.12;
// The samples a leap is given to arrive and settle: one for each LEAP across, up to SETTLE;
// and the most of a figure's points that may go on leaps.
const LEAP = 0.12;
const SETTLE = 5;
const MOST_ON_LEAPS = 0.45;
// A stretch shorter than this, on a screen 2 tall, is left out.
const SCRAP = 0.012;

const clamp01 = (v) => Math.min(Math.max(v, 0), 1);
const ease = (from, to, v) => {
  const t = clamp01((v - from) / (to - from));
  return t * t * (3 - 2 * t);
};

// The rows of `ridge` (a Ridge) that are showing, as the ridge's mesh lays them out: `set`
// holds the settings the mesh was given (rows, peak, spacing, depthScale, fadeCurve, alpha,
// trench, flow: 0 away, 1 towards live), `rising`, and the mesh's own HEIGHT, LEAD, EMERGE and
// LIVE_FULL. Each is `{ z, strength, count, heightAt(i) }`: its place in depth, how strongly
// it is drawn (0 to 1), and the world height of each of its points.
export function rowsOf(ridge, set) {
  const rows = [];
  const away = set.flow < 0.5;
  const slides = away && set.rising;
  const last = ridge.fineCount - 1;
  const phase = ridge.phase;
  for (let k = 0; k <= Math.round(set.rows); k++) {
    if (k === 1 && !slides && phase < set.EMERGE) continue;
    const depth = k === 0 ? 0 : k - 1 + phase;
    const age = clamp01(depth / Math.max(set.rows - 1, 1));
    const far = away ? age : 1 - age;
    const near = 1 - far;
    const leaving = clamp01(set.rows - 1 - depth);
    const strength = clamp01(set.alpha * Math.max(near, 1e-4) ** set.fadeCurve * leaving);
    if (strength <= 0) continue;
    let z = set.LEAD - (set.rows - 1 - depth) * set.spacing;
    if (away) z = k === 0 && slides ? set.spacing * (1 - phase) : -depth * set.spacing;
    const rise = set.peak * set.HEIGHT * ((set.depthScale - 1) * far + 1) * (away ? 1 : ease(0, set.LIVE_FULL, near));
    const levels = k === 0 || !away ? ridge.grained : ridge.historyRow(k - 1);
    const heightAt = (i) => {
      const wall = set.trench > 0 ? ease(set.trench * 0.3, set.trench, Math.abs(i / last - 0.5) * 2) : 1;
      return levels[i] * rise * wall;
    };
    rows.push({ z, strength, count: ridge.fineCount, heightAt });
  }
  return rows;
}

// Makes figures of `points` samples each. draw() fills `left` and `right` with one.
export function createFigure(points = POINTS) {
  const left = new Float32Array(points);
  const right = new Float32Array(points);
  const highest = new Float32Array(COLUMNS);
  // The stretches in view: every point of them, one after another, and for each stretch
  // where its points start and end and how much of the figure it asks for.
  let xs = new Float32Array(4096);
  let ys = new Float32Array(4096);
  let used = 0;
  let stretches = [];
  // Where the last figure left the spot.
  let lastX = 0;
  let lastY = 0;

  const add = (x, y) => {
    if (used === xs.length) {
      const [moreX, moreY] = [new Float32Array(used * 2), new Float32Array(used * 2)];
      moreX.set(xs);
      moreY.set(ys);
      [xs, ys] = [moreX, moreY];
    }
    xs[used] = x;
    ys[used] = y;
    used += 1;
  };
  const columnOf = (x) => Math.min(Math.max(Math.round((x * 0.5 + 0.5) * (COLUMNS - 1)), 0), COLUMNS - 1);

  // How far the spot goes over a stretch of a line, counting a climb for less.
  const lengthOf = (i, aspect) => Math.abs(xs[i + 1] - xs[i]) * aspect + Math.abs(ys[i + 1] - ys[i]) * CLIMB;

  // Finds what can be seen of `row`, then lets it hide what is behind it.
  function look(row, m, width, aspect, seen) {
    const count = Math.floor((row.count - 1) / STRIDE) + 1;
    let from = -1;
    const close = () => {
      if (from < 0) return;
      let long = 0;
      for (let i = from; i < used - 1; i++) long += lengthOf(i, aspect);
      if (long > SCRAP) stretches.push({ from, to: used - 1, asks: long * Math.max(row.strength, FAINTEST), long });
      else used = from;
      from = -1;
    };
    let wasX = 0;
    let wasY = 0;
    let wasOver = -1;
    for (let j = 0; j < count; j++) {
      const i = j * STRIDE;
      const x = (i / (row.count - 1) - 0.5) * width;
      const y = row.heightAt(i);
      const w = m[3] * x + m[7] * y + m[11] * row.z + m[15];
      let over = -1;
      let sx = 0;
      let sy = 0;
      if (w > 1e-3) {
        sx = (m[0] * x + m[4] * y + m[8] * row.z + m[12]) / w;
        sy = (m[1] * x + m[5] * y + m[9] * row.z + m[13]) / w;
        // Over 0 where it shows: the least of how far it is over the rows in front of it
        // and how far it is inside the screen.
        over = Math.min(LIMIT - Math.abs(sx), LIMIT - Math.abs(sy));
        if (over > 0) over = Math.min(over, sy - highest[columnOf(sx)] - CLEAR);
      }
      seen[j * 3] = sx;
      seen[j * 3 + 1] = sy;
      seen[j * 3 + 2] = w;
      const before = j > 0 && seen[j * 3 - 1] > 1e-3 && w > 1e-3;
      // Where it comes into view or goes out of it, between the two points.
      const crossing = () => {
        const t = Number.isFinite(over - wasOver) ? clamp01(wasOver / (wasOver - over)) : over > wasOver ? 1 : 0;
        add(wasX + (sx - wasX) * t, wasY + (sy - wasY) * t);
      };
      if (over > 0) {
        if (from < 0) {
          from = used;
          if (before && Math.max(Math.abs(wasX), Math.abs(wasY)) <= LIMIT) crossing();
        }
        add(sx, sy);
      } else if (from >= 0) {
        if (before && Math.max(Math.abs(sx), Math.abs(sy)) <= LIMIT) crossing();
        close();
      }
      wasX = sx;
      wasY = sy;
      wasOver = over;
    }
    close();
    // Everything under the row's line is behind its curtain.
    for (let j = 1; j < count; j++) {
      const [ax, ay, aw, bx, by, bw] = seen.subarray(j * 3 - 3, j * 3 + 3);
      if (aw <= 1e-3 || bw <= 1e-3 || Math.max(ax, bx) < -1 || Math.min(ax, bx) > 1) continue;
      const a = columnOf(Math.min(ax, bx));
      const b = columnOf(Math.max(ax, bx));
      for (let at = a; at <= b; at++) {
        const y = a === b ? Math.max(ay, by) : ay + (by - ay) * clamp01(((at / (COLUMNS - 1)) * 2 - 1 - ax) / (bx - ax));
        if (y > highest[at]) highest[at] = y;
      }
    }
  }
  let seen = new Float32Array(0);

  // Draws `rows` (from rowsOf) as one figure. `matrix` is the camera's, from the world to the
  // screen (16 numbers, column by column); `width` the width of a row in the world; `aspect`
  // the screen's width over its height. With `turning`, every other row is drawn from right
  // to left, else all from left to right. Gives back how many stretches were drawn.
  function draw(rows, { matrix: m, width, aspect, turning = true }) {
    used = 0;
    stretches = [];
    highest.fill(-Infinity);
    const wOf = (row) => m[11] * row.z + m[15];
    const nearFirst = [...rows].sort((a, b) => wOf(a) - wOf(b));
    const ordered = [];
    nearFirst.forEach((row, n) => {
      const most = Math.ceil(row.count / STRIDE) * 3 + 3;
      if (seen.length < most) seen = new Float32Array(most);
      stretches = [];
      look(row, m, width, aspect, seen);
      const back = turning && n % 2 === 1;
      if (back) stretches.reverse();
      for (const each of stretches) ordered.push({ ...each, back });
    });
    if (ordered.length === 0) {
      left.fill(0);
      right.fill(0);
      lastX = 0;
      lastY = 0;
      return 0;
    }

    // What each leap costs, then what is left for the rows.
    let leaps = 0;
    let asked = 0;
    let [x, y] = [lastX, lastY];
    for (const each of ordered) {
      const [first, final] = each.back ? [each.to, each.from] : [each.from, each.to];
      each.settle = Math.min(Math.ceil(Math.hypot((xs[first] - x) * aspect, ys[first] - y) / LEAP), SETTLE);
      leaps += each.settle;
      asked += each.asks;
      x = xs[final];
      y = ys[final];
    }
    const thrift = Math.min(1, (points * MOST_ON_LEAPS) / Math.max(leaps, 1));
    const each1 = (points - leaps * thrift) / asked;

    // Shares are kept as running totals, so that they come to the whole figure exactly.
    let due = 0;
    let at = 0;
    ordered.forEach((each, n) => {
      const step = each.back ? -1 : 1;
      let i = each.back ? each.to : each.from;
      const end = each.back ? each.from : each.to;
      due += each.settle * thrift;
      const settled = Math.min(Math.round(due), points);
      for (; at < settled; at++) {
        left[at] = xs[i];
        right[at] = ys[i];
      }
      due += each.asks * each1;
      const until = n === ordered.length - 1 ? points : Math.min(Math.round(due), points);
      const count = until - at;
      let gone = 0;
      let next = lengthOf(Math.min(i, i + step), aspect);
      for (let s = 0; s < count; s++, at++) {
        const want = count > 1 ? (each.long * s) / (count - 1) : 0;
        while (gone + next < want && i + step !== end) {
          gone += next;
          i += step;
          next = lengthOf(Math.min(i, i + step), aspect);
        }
        const t = next > 0 ? clamp01((want - gone) / next) : 0;
        left[at] = xs[i] + (xs[i + step] - xs[i]) * t;
        right[at] = ys[i] + (ys[i + step] - ys[i]) * t;
      }
    });
    lastX = left[points - 1];
    lastY = right[points - 1];
    return ordered.length;
  }

  return { left, right, points, draw };
}

// Plays figures end to end: read(count, x, y) fills the start of `x` and `y` with the next
// `count` samples, calling `redraw()` for a new figure each time the last has been played.
export function createPlayer(figure, redraw) {
  let at = figure.points;
  return function read(count, x, y) {
    for (let i = 0; i < count; i++) {
      if (at >= figure.points) {
        redraw();
        at = 0;
      }
      x[i] = figure.left[at];
      y[i] = figure.right[at];
      at += 1;
    }
  };
}
