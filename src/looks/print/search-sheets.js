// The stack of cut sheets in the `search` look, as plain numbers: no three.js here.
//
// Every sheet has a hole in it, given as how far its edge is from the lamp in each of ANGLES
// directions, in picture heights. The hole at the back is the spectrum as it is heard: a petal
// to a band, the bass widest and longest. While it stands there the next sheet in front is
// being cut, to the furthest each direction has reached since the last one; then it moves off
// towards the viewer, growing all the way, and another is begun.

export const ANGLES = 512;
export const BANDS = 8;
// The most sheets there can be, the live one with them.
export const MOST = 12;
// How far the hole's edge is from the lamp with no sound, and how much further sound cuts it, for the
// bass and for the top.
const REST = 0.1;
const [REACH_LOW, REACH_HIGH] = [0.44, 0.2];
// How wide the petals are, bass first, against one another; which way the first one points, in
// turns from the right and against the clock, and that they follow one another with the clock.
const WIDTHS = [1.3, 1.05, 0.9, 0.8, 0.72, 0.62, 0.54, 0.48];
const POINTS = 0.585;
// A petal laps over its neighbours by this much of its own width.
const LAPS = 1.24;
// How many times larger a sheet is for each place it has come forward.
const GROWS = 1.27;
// The least that is seen of a sheet in front of the one behind, in heights at the lamp.
const SHOWS = 0.016;
// How far round a sheet has turned for each place it has come forward, in directions.
const TURNS = 5;
// A drop: places a second the old sheets fly at, how many times quicker the new ones follow,
// and for how long, in seconds.
const FLIES = 11;
const HURRIES = 2.4;
const HURRIED = 0.9;

// How much of band `b`'s petal there is in each direction, 0 to 1.
export const PETALS = (() => {
  const all = WIDTHS.reduce((a, b) => a + b, 0);
  let from = POINTS + WIDTHS[0] / all / 2;
  return WIDTHS.map((width) => {
    const share = width / all;
    const middle = from - share / 2;
    from -= share;
    return Float32Array.from({ length: ANGLES }, (_, i) => {
      const off = i / ANGLES - middle;
      const near = Math.abs(off - Math.round(off)) / (share * LAPS * 0.5);
      return near >= 1 ? 0 : (0.5 + 0.5 * Math.cos(near * Math.PI)) ** 0.75;
    });
  });
})();

// The hole for `levels`, 0 to 1 each, into `out`. `reach` scales what sound does.
export function cutInto(out, levels, reach = 1) {
  out.fill(REST);
  for (let b = 0; b < BANDS; b++) {
    const far = (REACH_LOW + ((REACH_HIGH - REACH_LOW) * b) / (BANDS - 1)) * reach * levels[b];
    if (far > 0) for (let i = 0; i < ANGLES; i++) out[i] += far * PETALS[b][i];
  }
  return out;
}

// `edge` evened out over SOFT directions either way, into `out`, twice over: what its shadow
// is thrown from, because a shadow has no sharp notches.
const SOFT = 9;
const once = new Float32Array(ANGLES);
export function soften(edge, out) {
  for (const [from, to] of [[edge, once], [once, out]]) {
    let sum = 0;
    for (let i = -SOFT; i <= SOFT; i++) sum += from[(i + ANGLES) % ANGLES];
    for (let i = 0; i < ANGLES; i++) {
      to[i] = sum / (SOFT * 2 + 1);
      sum += from[(i + SOFT + 1) % ANGLES] - from[(i - SOFT + ANGLES) % ANGLES];
    }
  }
  return out;
}

// The stack itself. `sheets` are those in front of the live one, the newest first: `at` is how
// many places each has come forward, `kin` which stack it belongs to.
//
//   update({ levels, by, dt, reach, grows, away, drop })
//       `by` is how many places the stack comes forward this frame and `grows` how
//       much of GROWS a place is worth; a sheet whose whole edge is further than `away` is gone
//   edges[k]   the hole of sheet k as it is seen, the live one first
export function createStack() {
  const live = new Float32Array(ANGLES);
  const edges = Array.from({ length: MOST }, () => new Float32Array(ANGLES));
  let sheets = [];
  let kin = 0;
  let hurried = 0;
  let begun = false;
  const sheet = (at) => ({ at, kin, scale: 1, cut: Float32Array.from(live) });

  return {
    edges,
    get sheets() { return sheets; },
    get kin() { return kin; },
    update({ levels, by, dt, reach = 1, grows = 1, away = 2, drop = false }) {
      cutInto(live, levels, reach);
      const larger = GROWS ** grows;
      if (!begun) {
        begun = true;
        sheets = Array.from({ length: MOST - 1 }, (_, k) => sheet(k + 1)).filter(({ at }) => REST * larger ** at < away);
      }
      if (drop) {
        kin += 1;
        hurried = HURRIED;
        sheets.unshift(sheet(0));
      }
      hurried = Math.max(0, hurried - dt);
      for (const each of sheets) each.at += each.kin === kin ? by * (hurried > 0 ? HURRIES : 1) : FLIES * dt;
      const [first] = sheets;
      // The one being cut takes the furthest each direction has reached.
      if (first && first.at < 1) for (let i = 0; i < ANGLES; i++) first.cut[i] = Math.max(first.cut[i], live[i]);
      else sheets.unshift(sheet(first ? Math.min(first.at - 1, 0.5) : 0));

      edges[0].set(live);
      sheets.forEach((each, k) => {
        if (k + 1 >= MOST) return;
        each.scale = larger ** each.at;
        const [out, behind] = [edges[k + 1], edges[k]];
        const turned = each.at * TURNS;
        const whole = Math.floor(turned);
        const part = turned - whole;
        const shows = SHOWS * each.scale * Math.min(1, each.at);
        let least = Infinity;
        for (let i = 0; i < ANGLES; i++) {
          const a = each.cut[(i + whole) % ANGLES];
          const b = each.cut[(i + whole + 1) % ANGLES];
          // Never inside the one behind it, so that the live hole is always seen whole.
          out[i] = Math.max((a + (b - a) * part) * each.scale, behind[i] + shows);
          least = Math.min(least, out[i]);
        }
        each.gone = least > away;
      });
      // Only from the front, so that none is taken from between two others.
      while (sheets.length > MOST - 1 || sheets.at(-1)?.gone) sheets.pop();
    },
  };
}
