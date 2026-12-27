// The minidisc deck's plain arithmetic: how it is laid out, what its display shows, where its
// sled stands, and the map of heights its shadows are read from. Nothing here draws or needs
// three.js.

// The disc, in world units: ten to its radius, so a unit is 3.2 mm of the real thing. Its top
// lies level at 0, and the music is written on the ring from `inner` to `outer`, the bass
// at the hub's end.
export const DISC = { radius: 10, inner: 2.95, outer: 9.75, thick: 0.36, hub: 2.45, hole: 0.62 };
// How far round from the world's x the live row lies, in radians, the rows going on round from
// it away from the camera, over the back and in again on the left. A little towards the
// camera, so that the live row is seen nearly face on.
export const LIVE_AT = -0.55;
// The rows of level sheet in front of the live row, which its peaks come down over.
export const APRON = 6;
// The display's glass: its middle, how far it leans back (radians), and its size.
export const GLASS = { at: [3.4, 3.7, -15.2], lean: 0.3, wide: 25, high: 6.6 };
// Its bars: how many, where the first starts, how far apart they are and how wide; how many
// segments stand in each, where the lowest starts, how far apart and how tall they are.
export const BARS = { count: 22, left: 6.75, step: 0.52, wide: 0.4, rows: 15, low: 1.05, rise: 0.3, tall: 0.2 };
// Its figures, each `{ x, y, wide, high }`: two for the track, then minutes and seconds.
export const FIGURES = [
  { x: 1.3, y: 1.5, wide: 1.5, high: 2.9 }, { x: 3.5, y: 1.5, wide: 1.5, high: 2.9 },
  { x: 18.95, y: 1.5, wide: 1.0, high: 2.0 }, { x: 20.4, y: 1.5, wide: 1.0, high: 2.0 },
  { x: 22.15, y: 1.5, wide: 1.0, high: 2.0 }, { x: 23.5, y: 1.5, wide: 1.0, high: 2.0 },
];
// The lamp over the tray, a long white strip: its middle and half its size.
export const STRIP = { at: [-2, 13, -8], half: [10, 0.55] };

// How far apart the disc's grooves are, in nanometres.
export const PITCH = 1600;

// How far round one row is from the next, in radians, for `rows` of them: the turn is shared
// between the rows and the apron, so the last row to be shown meets the apron's front edge.
export const turnOf = (rows) => (2 * Math.PI) / Math.max(rows - 1 + APRON, 1);

// How much of its height a row keeps `share` of the way round from the live row, 0 to 1: all of
// it at the live row, then steadily less, so that over the back of the disc, a third of the way
// round, it stands at half and the display is seen over it.
export const SINKS = 1.7;
export const sunkAt = (share) => (1 - Math.min(Math.max(share, 0), 1)) ** SINKS;
// From where to where round the turn the plastic thins away to the bare disc, as shares of it.
export const THINS = [0.42, 0.59];

// Light of the wavelength `nm` as red, green and blue, each 0 to 1: three smooth humps that
// follow how the eye's own colours lie along the spectrum.
export const spectral = (nm) => {
  const hump = (middle, wide) => Math.max(1 - ((nm - middle) / wide) ** 2, 0) ** 1.5;
  return [Math.min(hump(610, 75) + 0.32 * hump(425, 45), 1), hump(540, 75), hump(460, 65)];
};

// The way light must come in to a grating to leave along `out`, as the sine of its angle to
// the surface's own upright, measured across the grooves: the grating's law,
// d (sin a + sin b) = n lambda. Null where no light can.
export const comesFrom = (out, order, nm) => {
  const sine = (order * nm) / PITCH - out;
  return Math.abs(sine) <= 1 ? sine : null;
};

// The segments of a figure, in the order top, upper right, lower right, foot, lower left,
// upper left, middle: which are lit for each digit, as bits from the first up.
const LIT = [0x3f, 0x06, 0x5b, 0x4f, 0x66, 0x6d, 0x7d, 0x07, 0x7f, 0x6f];
export const segmentsOf = (digit) => LIT[((Math.floor(digit) % 10) + 10) % 10];

// What the figures show for the track `track` and `seconds` played: segments for each.
export function figures(track, seconds) {
  const whole = Math.max(Math.floor(seconds), 0);
  const minutes = Math.floor(whole / 60) % 100;
  const rest = whole % 60;
  return [Math.floor(track / 10) % 10, track % 10, Math.floor(minutes / 10), minutes % 10, Math.floor(rest / 10), rest % 10].map(segmentsOf);
}

// How soon a bar falls, in shares of its height a second, how long its peak is held, in
// seconds, and how the peak then drops, in shares a second for each second.
const FALLS = 2.6;
const HOLDS = 0.55;
const DROPS = 1.8;

// The bars, kept from frame to frame: `level` and `peak` for each, 0 to 1.
export function createBars(count = BARS.count) {
  const level = new Float32Array(count);
  const peak = new Float32Array(count);
  const held = new Float32Array(count);
  // Takes the live row's `data`, `points` long, and moves on by `dt` seconds. A bar jumps up
  // the moment its band is heard, and falls at a steady pace.
  function update(data, points, dt) {
    for (let i = 0; i < count; i++) {
      let loud = 0;
      const to = Math.min(Math.ceil(((i + 1) / count) * (points - 1)), points - 1);
      for (let j = Math.floor((i / count) * (points - 1)); j <= to; j++) loud = Math.max(loud, data[j]);
      const now = Math.min(loud, 1);
      level[i] = Math.max(now, level[i] - FALLS * dt, 0);
      if (level[i] >= peak[i]) {
        peak[i] = level[i];
        held[i] = 0;
      } else {
        held[i] += dt;
        if (held[i] > HOLDS) peak[i] = Math.max(peak[i] - DROPS * (held[i] - HOLDS) * dt, level[i]);
      }
    }
  }
  return { level, peak, update };
}

// The sled: it follows what is loudest along the row, at its own unhurried pace, and on a
// drop seeks: out past the rim to the end of its rails, in to the hub, and back to its place.
// Where it is, 0 at the hub to 1 at the rim. `SEEK` is where it goes and by when, in seconds
// from the drop, null being its place.
const SEEK = [[0, null], [0.3, 1.25], [0.42, 1.25], [0.95, 0], [1.05, 0], [1.4, null]];
const SEEKS = SEEK[SEEK.length - 1][0];
const FOLLOWS = 0.5;
export function createSled() {
  const sled = { at: 0.35, seeking: SEEKS, track: 1 };
  let rest = 0.35;
  let armed = true;
  sled.update = ({ peakAt, drop, dt }) => {
    rest += (Math.min(Math.max(peakAt, 0.05), 0.95) - rest) * (1 - Math.exp(-dt / FOLLOWS));
    if (drop > 0.8 && armed) {
      sled.seeking = 0;
      sled.track = (sled.track % 99) + 1;
      armed = false;
    }
    if (drop < 0.3) armed = true;
    sled.seeking = Math.min(sled.seeking + dt, SEEKS);
    const next = Math.max(SEEK.findIndex(([by]) => by >= sled.seeking), 1);
    const [[since, from], [by, to]] = [SEEK[next - 1], SEEK[next]];
    const t = (sled.seeking - since) / (by - since);
    sled.at = (from ?? rest) + ((to ?? rest) - (from ?? rest)) * t * t * (3 - 2 * t);
  };
  return sled;
}

// How far open the cartridge's shutter stands `since` seconds after a drop, 0 shut to 1: it
// snaps shut in `SHUTS[0]`, is held until `SHUTS[1]`, and is let go against its stop, where it
// bounces `BOUNCES` times a second, less by `CALMS` each second.
const SHUTS = [0.06, 0.2];
const BOUNCES = 4;
const CALMS = 7;
export function shutterAt(since) {
  if (since < SHUTS[0]) return 1 - since / SHUTS[0];
  if (since < SHUTS[1]) return 0;
  const free = since - SHUTS[1];
  return 1 - Math.abs(Math.cos(free * BOUNCES * Math.PI)) * Math.exp(-free * CALMS);
}

// The map of heights: the highest thing over each place on the deck, for the shade that parts
// throw on one another. `size` squares a side, over the square of the world `from` to
// `from + across` in x and z.
export const MAP = { size: 512, from: [-22, -24], across: 44 };

// Fills a map from triangles, `at` holding nine numbers to each (three corners of x, y, z).
// Anything higher than `most` is left out. Starts from `floor`.
export function heightsOf(at, floor, most = Infinity) {
  const { size, from, across } = MAP;
  const map = new Float32Array(size * size).fill(floor);
  const s = size / across;
  for (let t = 0; t + 8 < at.length; t += 9) {
    const ax = (at[t] - from[0]) * s - 0.5;
    const az = (at[t + 2] - from[1]) * s - 0.5;
    const bx = (at[t + 3] - from[0]) * s - 0.5;
    const bz = (at[t + 5] - from[1]) * s - 0.5;
    const cx = (at[t + 6] - from[0]) * s - 0.5;
    const cz = (at[t + 8] - from[1]) * s - 0.5;
    const [ay, by, cy] = [at[t + 1], at[t + 4], at[t + 7]];
    if (Math.max(ay, by, cy) > most) continue;
    const area = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
    if (Math.abs(area) < 1e-6) continue;
    const x0 = Math.max(Math.ceil(Math.min(ax, bx, cx)), 0);
    const x1 = Math.min(Math.floor(Math.max(ax, bx, cx)), size - 1);
    const z0 = Math.max(Math.ceil(Math.min(az, bz, cz)), 0);
    const z1 = Math.min(Math.floor(Math.max(az, bz, cz)), size - 1);
    for (let z = z0; z <= z1; z++) {
      for (let x = x0; x <= x1; x++) {
        const v = ((x - ax) * (cz - az) - (cx - ax) * (z - az)) / area;
        const w = ((bx - ax) * (z - az) - (x - ax) * (bz - az)) / area;
        if (v < 0 || w < 0 || v + w > 1) continue;
        const y = ay + (by - ay) * v + (cy - ay) * w;
        const i = z * size + x;
        if (y > map[i]) map[i] = y;
      }
    }
  }
  return map;
}

// The map averaged over a square `reach` texels to either side, across and then down.
export function softened(map, reach) {
  const { size } = MAP;
  const pass = (from, along, down) => {
    const to = new Float32Array(from.length);
    for (let j = 0; j < size; j++) {
      let sum = 0;
      const read = (i) => from[Math.min(Math.max(i, 0), size - 1) * along + j * down];
      for (let i = -reach; i <= reach; i++) sum += read(i);
      for (let i = 0; i < size; i++) {
        to[i * along + j * down] = sum / (reach * 2 + 1);
        sum += read(i + reach + 1) - read(i - reach);
      }
    }
    return to;
  };
  return pass(pass(map, 1, size), size, 1);
}
