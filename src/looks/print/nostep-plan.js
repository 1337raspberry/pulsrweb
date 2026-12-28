// How the armour of the `nostep` shape is laid out: its row of shutters, no two groups of them
// alike, and the seams that carry the heat off from each to a louvre at the panel's edge.
// Plain arithmetic, in heights, with the picture's middle as the origin.

export const BANDS = 22;
// Added to an ink's number for lettering, which is read from a sheet of its own.
export const LETTERED = 10;

// The shutters, bass first, in groups with a rib between: how wide each is beside the others,
// how tall its upper and lower halves are, in heights, and what is particular about it:
// `slant` is how steeply its halves meet, `leaf` a second leaf behind the first that follows
// half as far, `bare` one that has lost its covers, `coat` another paint (1 the hot colour, 2 dark).
const GROUPS = [
  [
    { wide: 1.55, up: 0.17, down: 0.114, leaf: true },
    { wide: 1.55, up: 0.17, down: 0.114, leaf: true },
    { wide: 1.1, up: 0.14, down: 0.128 },
    { wide: 1.1, up: 0.14, down: 0.128, coat: 1 },
  ], [
    { wide: 0.95, up: 0.112, down: 0.118 },
    { wide: 0.78, up: 0.112, down: 0.118 },
    { wide: 0.78, up: 0.128, down: 0.102, coat: 2 },
    { wide: 1.35, up: 0.128, down: 0.118, bare: true },
  ], [
    { wide: 1, up: 0.146, down: 0.11, slant: 0.5 },
    { wide: 1, up: 0.146, down: 0.11, slant: 0.5 },
    { wide: 0.78, up: 0.122, down: 0.138, slant: 0.5, coat: 2 },
    { wide: 0.78, up: 0.122, down: 0.138, slant: 0.5 },
    { wide: 0.78, up: 0.122, down: 0.138, slant: 0.5 },
  ], [
    { wide: 1.25, up: 0.108, down: 0.142 },
    { wide: 0.82, up: 0.134, down: 0.118 },
    { wide: 0.82, up: 0.134, down: 0.118, coat: 1 },
    { wide: 1.2, up: 0.108, down: 0.108, bare: true },
  ], [
    { wide: 0.92, up: 0.15, down: 0.126, slant: -0.5 },
    { wide: 0.92, up: 0.15, down: 0.126, slant: -0.5 },
    { wide: 0.72, up: 0.118, down: 0.126 },
    { wide: 0.72, up: 0.118, down: 0.144, coat: 2 },
    { wide: 0.72, up: 0.118, down: 0.144 },
  ],
];
const SHUTTERS = GROUPS.flatMap((group, k) => group.map((one, i) => ({ slant: 0, leaf: false, bare: false, coat: 0, ...one, group: k, first: i === 0 })));
const RIBS = GROUPS.length + 1;

// The widest the row gets and what is left beside it; a rib's width beside a shutter's.
const WIDEST = 1.66;
const MARGIN = 0.035;
const RIB = 0.42;

// `across` is the picture's width. Gives each shutter `x` (its middle) and `w`, and the ribs' own.
export function rowOf(across) {
  const wide = Math.min(across - MARGIN * 2, WIDEST);
  const parts = SHUTTERS.reduce((sum, one) => sum + one.wide, 0) + RIBS * RIB;
  const unit = wide / parts;
  const shutters = [];
  const ribs = [];
  let x = -wide / 2;
  const rib = () => {
    ribs.push({ x: x + (RIB * unit) / 2, w: RIB * unit });
    x += RIB * unit;
  };
  for (const one of SHUTTERS) {
    if (one.first) rib();
    shutters.push({ ...one, x: x + (one.wide * unit) / 2, w: one.wide * unit });
    x += one.wide * unit;
  }
  rib();
  return { left: -wide / 2, right: wide / 2, shutters, ribs };
}

// The first bands' seams run up and the rest down. Of those that run up the last few turn along
// the top to the right-hand edge, and of the others the first few along the bottom to the left.
export const UP = 11;
const ALONG_TOP = 4;
const ALONG_FOOT = 3;
// The lines along the top and the foot: where the outermost lies and how far apart they are.
const RAIL = 0.474;
const RAILS = 0.0205;
// Where a seam that goes straight out meets its louvre, and how long louvres are.
export const VENT = 0.4;
const LOUVRE = 0.078;
// How far out from the row a seam starts to bend, and how much later each next one does.
const BENDS = 0.178;
const LATER = 0.0065;
// How the bundles close up as they lean over, as a share of their spacing, and how far over
// they go at the least.
const CLOSES = 0.16;
const LEANS = 0.045;
const CORNER = 0.034;

// Every band's seam as the points of a line from under its shutter to its louvre, with the
// louvre's middle, the way it faces and its size.
export function seamsOf(across, { shutters }) {
  const half = across / 2;
  const [upLast, downFirst] = [shutters[UP - 1].x, shutters[UP].x];
  return shutters.map(({ x, w }, i) => {
    const up = i < UP;
    const side = up ? 1 : -1;
    // Up goes over to the right and down to the left, each bundle closing up as it goes.
    const out = up ? x + (upLast - x) * CLOSES + LEANS : x - (x - downFirst) * CLOSES - LEANS;
    const over = Math.abs(out - x);
    const bend = BENDS + (up ? i : BANDS - 1 - i) * LATER * (up ? 1 : 0.8);
    const points = [[x, side * 0.085], [x, side * bend], [out, side * (bend + over)]];
    const along = up ? i - (UP - ALONG_TOP) : ALONG_FOOT - 1 - (i - UP);
    if (along >= 0) {
      const y = RAIL - along * RAILS;
      const end = half - 0.03 - LOUVRE;
      points.push([out, side * (y - CORNER)], [out + side * CORNER, side * y], [side * end, side * y]);
      return { points, louvre: { x: side * (end + LOUVRE / 2), y: side * y, w: LOUVRE, h: RAILS * 0.86, way: [side, 0] }, band: i };
    }
    points.push([out, side * VENT]);
    return { points, louvre: { x: out, y: side * (VENT + LOUVRE / 2), w: Math.min(w * 0.62, 0.05), h: LOUVRE, way: [0, side] }, band: i };
  });
}

export const lengthOf = (points) => points.slice(1).reduce((sum, [x, y], i) => sum + Math.hypot(x - points[i][0], y - points[i][1]), 0);

// A line as a ribbon `wide` to either side: four corners for each stretch of it, `[x, y, how
// far along, how far across]`, the two sides of a bend meeting where they would if cut to fit.
// How far along is measured square to the line, so that what is drawn by it is not skewed.
export function ribbonOf(points, wide) {
  const ways = points.slice(1).map(([x, y], i) => {
    const l = Math.hypot(x - points[i][0], y - points[i][1]) || 1;
    return [(x - points[i][0]) / l, (y - points[i][1]) / l];
  });
  const corners = [];
  let run = 0;
  ways.forEach((way, i) => {
    const next = run + Math.hypot(points[i + 1][0] - points[i][0], points[i + 1][1] - points[i][1]);
    for (const [k, at, other] of [[i, run, ways[i - 1] ?? way], [i + 1, next, ways[i + 1] ?? way]]) {
      const [mx, my] = [-(way[1] + other[1]), way[0] + other[0]];
      const l = Math.hypot(mx, my) || 1;
      // The corner stands further out the sharper the bend.
      const reach = wide / Math.max(0.3, (mx * -way[1] + my * way[0]) / l);
      for (const side of [-1, 1]) {
        const [dx, dy] = [(mx / l) * reach * side, (my / l) * reach * side];
        corners.push([points[k][0] + dx, points[k][1] + dy, at + dx * way[0] + dy * way[1], side * wide]);
      }
    }
    run = next;
  });
  return corners;
}
