// The shelter of the bulkhead look as plain numbers, without three.js: where its walls stand and
// how far each door is shut.
//
// The plan is round, ring inside ring, each ring's wall cut into sectors by band, bass at the foot
// and treble at the head, the same on both sides. A loud moment sets out from the middle at a
// steady pace and shuts each door as it comes by.

export const SECTORS = 12; // to a side
export const CORE = 0.082; // the middle's size, in heights
export const BARS = 0.185; // how far a bar at full level stands out of it
export const START = CORE + BARS + 0.018; // where the first passage begins

// The rings from the inside out: the passage before a wall, and the wall's own thickness, both in
// heights. No two neighbours alike, so that the plan has halls, corridors and blast doors.
const PLAN = [
  [0.012, 0.026], [0.03, 0.05], [0.022, 0.014], [0.05, 0.034], [0.018, 0.014], [0.03, 0.068], [0.052, 0.02],
  [0.024, 0.036], [0.02, 0.014], [0.058, 0.05], [0.026, 0.022], [0.036, 0.074], [0.05, 0.03], [0.03, 0.05], [0.05, 0.03], [0.04, 0.08],
];
export const RINGS = PLAN.length;
// Each wall's inner side, its outer side and the passage before it, in heights from the middle.
export const WALLS = (() => {
  let at = START;
  return PLAN.map(([passage, thick]) => { const from = at + passage; at = from + thick; return { from, to: at, passage }; });
})();

const PACE = 0.5; // heights a second that a moment travels outwards, at a speed setting of 60
const KEEPS = 256; // moments kept
const EVERY = 1 / 60; // seconds between two of them
const [OPEN, SHUT] = [0.16, 0.62]; // the level at which a door begins to close, and at which it is shut
export const HOT = 0.8; // the level from which a shut door is a hot one
const SHUTS = 0.035; // seconds a door is followed over as it closes
const OPENS = 0.26; // and as it opens again
const CLOSED = 0.985; // from here on a door counts as shut
const LIT = 0.3; // seconds the light in a sector takes to go down again

// The drop: every door shuts from the outermost in, they stay so, then all are thrown open.
export const DROP = { over: 0.6, stays: 0.95, open: 1.1 };

const clamp01 = (x) => Math.min(1, Math.max(0, x));

export function createPlan() {
  const past = Array.from({ length: KEEPS }, () => new Float32Array(SECTORS));
  // For every wall and sector: how far its door is shut, and how loud what shut it was.
  const shut = new Float32Array(RINGS * SECTORS);
  const heat = new Float32Array(RINGS * SECTORS);
  const light = new Float32Array(SECTORS); // how bright the middle shines into each sector
  const state = { shut, heat, light, count: 0, drop: null, flood: 0 };
  let head = 0;
  let owed = 0;

  // The loudest of a sector's moments between two times ago, in seconds.
  const loudest = (i, from, to) => {
    let top = 0;
    const last = Math.min(KEEPS - 1, Math.ceil(to / EVERY));
    for (let k = Math.max(0, Math.floor(from / EVERY)); k <= last; k++) top = Math.max(top, past[(head - k + KEEPS) % KEEPS][i]);
    return top;
  };

  // `heard` is each sector's level; `reach` how far from the middle the page goes, in heights.
  function update({ dt, heard, drop, speed = 1, reach = 1 }) {
    owed = Math.min(owed + dt, 0.25);
    while (owed >= EVERY) { head = (head + 1) % KEEPS; past[head].set(heard); owed -= EVERY; }

    if (drop && state.drop === null) state.drop = 0;
    const { drop: since } = state;
    const outer = WALLS.findIndex((wall) => wall.from > reach);
    const rings = outer < 0 ? RINGS : outer;
    const pace = PACE * speed;
    state.count = 0;
    for (let k = 0; k < RINGS; k++) {
      const wall = WALLS[k];
      const away = (wall.from - START) / pace;
      const lasts = (wall.to - wall.from) / pace;
      const slammed = since !== null && since < DROP.over + DROP.stays && since >= ((rings - 1 - Math.min(k, rings - 1)) / rings) * DROP.over;
      const thrown = since !== null && since >= DROP.over + DROP.stays;
      for (let i = 0; i < SECTORS; i++) {
        const n = k * SECTORS + i;
        const level = slammed ? 1 : thrown ? 0 : loudest(i, away, away + lasts + 0.05);
        const aim = clamp01((level - OPEN) / (SHUT - OPEN));
        shut[n] += (aim - shut[n]) * (1 - Math.exp(-dt / (aim > shut[n] ? SHUTS : thrown ? SHUTS * 2 : OPENS)));
        heat[n] = Math.max(level, heat[n] - (heat[n] - level) * (1 - Math.exp(-dt / OPENS)));
        if (k < rings && shut[n] > CLOSED) state.count += 2;
      }
    }
    for (let i = 0; i < SECTORS; i++) light[i] = Math.max(heard[i], light[i] - (light[i] - heard[i]) * (1 - Math.exp(-dt / LIT)));
    state.flood = 0;
    if (since !== null) {
      const thrown = since - DROP.over - DROP.stays;
      if (thrown >= 0) state.flood = (1 - clamp01(thrown / DROP.open)) ** 2;
      state.drop = thrown > DROP.open ? null : since + dt;
    }
    return state;
  }

  return { state, update };
}
