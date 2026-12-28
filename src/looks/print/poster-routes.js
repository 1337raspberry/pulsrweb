// Lines that run over a poster and turn at 45 degrees, as plain numbers: no three.js here.
// Points are [x, y] in heights, y up.

// A line moved `by` to its left all along, corners and all.
export function beside(points, by) {
  if (!by) return points;
  const ways = points.slice(1).map(([x, y], i) => {
    const [dx, dy] = [x - points[i][0], y - points[i][1]];
    const long = Math.hypot(dx, dy) || 1;
    return [dx / long, dy / long];
  });
  return points.map(([x, y], i) => {
    const a = ways[Math.max(0, i - 1)];
    const b = ways[Math.min(ways.length - 1, i)];
    const k = by / (1 + a[0] * b[0] + a[1] * b[1]);
    return [x - (a[1] + b[1]) * k, y + (a[0] + b[0]) * k];
  });
}

// The straight pieces of a line for a track that reaches `reach` to either side of it. Each is
// its middle, its turn and its length; `start` and `end`, how its two ends are cut to meet
// the pieces beside it (how far the cut moves along for each height to the left); and `from`,
// how much sound has gone by where it starts. Sound stands still in a corner, from where the
// inner edge begins to turn to where it has turned, so that a track holds one width all
// through it and its two edges are true mitres; `start` and `end` times `reach` is how long.
export function piecesOf(points, reach) {
  const turnOf = (i) => Math.atan2(points[i + 1][1] - points[i][1], points[i + 1][0] - points[i][0]);
  const lean = (i) => {
    let by = turnOf(i) - turnOf(i - 1);
    if (by > Math.PI) by -= Math.PI * 2;
    if (by < -Math.PI) by += Math.PI * 2;
    return Math.tan(by / 2);
  };
  const out = [];
  let from = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const [[ax, ay], [bx, by]] = [points[i], points[i + 1]];
    const long = Math.hypot(bx - ax, by - ay);
    const start = i > 0 ? lean(i) : 0;
    const end = i < points.length - 2 ? -lean(i + 1) : 0;
    out.push({ x: (ax + bx) / 2, y: (ay + by) / 2, turn: turnOf(i), long, from, start, end });
    from += Math.max(0, long - (Math.abs(start) + Math.abs(end)) * reach);
  }
  return out;
}

// The place `sound` heights of sound along the pieces of a track: { x, y, turn }, or null
// where the track is not that long.
export function placeAt(pieces, sound, reach) {
  for (const piece of pieces) {
    const long = piece.long - (Math.abs(piece.start) + Math.abs(piece.end)) * reach;
    const at = sound - piece.from;
    if (at < 0 || at > long) continue;
    const along = at + Math.abs(piece.start) * reach - piece.long / 2;
    return { x: piece.x + Math.cos(piece.turn) * along, y: piece.y + Math.sin(piece.turn) * along, turn: piece.turn };
  }
  return null;
}

// How the sheet lies on a picture `aspect` wide for its height: `unit`, how many heights of the picture the sheet's
// short side takes, `e`, half its length in its own measure, and `stands`, whether it is
// turned on end; `on` takes a point of the sheet to the picture and `turn` is by how much.
export function turnedTo(aspect) {
  if (aspect >= 1) return { unit: 1, e: aspect / 2, stands: false, turn: 0, on: (x, y) => [x, y] };
  return { unit: aspect, e: 0.5 / aspect, stands: true, turn: -Math.PI / 2, on: (x, y) => [y * aspect, -x * aspect] };
}
