// THROWAWAY (a spike, not for release): the ridge's surface worked out in ordinary code,
// so things can be stood on it and knocked about by it. It follows what the liquid metal
// sheet draws (lib/line-metal.js) on the `flat` shape only: each row's levels smoothed
// along the row and with the rows either side, and a straight join from one row to the next.

import { APRON_LEAST, APRON_REACH } from './line-metal.js';

// As the ridge draws its rows (scene/ridge-mesh.js).
const HEIGHT = 10;
const EMERGE = 0.1;
const LEAD = 6.4;
const LIVE_FULL = 0.7;
const BLUR = [1, 6, 15, 20, 15, 6, 1];

const ease = (from, to, x) => {
  const t = Math.min(Math.max((x - from) / (to - from), 0), 1);
  return t * t * (3 - 2 * t);
};

export function createSurface(ridge) {
  const points = ridge.points;
  // Room for an apron as well.
  const most = ridge.capacity + 1 + 32;
  // For each row drawn, nearest the live row first: its levels smoothed along it, then its
  // heights in the world, and where it stands.
  const smoothed = Array.from({ length: most }, () => new Float32Array(points));
  const heights = Array.from({ length: most }, () => new Float32Array(points));
  const zs = new Float32Array(most);
  const rises = new Float32Array(most);
  const walls = new Float32Array(points);
  const live = new Float32Array(points);
  let drawn = 0;

  // Brings the surface up to this frame. `rising` is the setting of that name, `apron`
  // the rows of calm metal the sheet has in front of the live row, `back` how far back
  // the whole sheet stands.
  function update(rising, apron = 0, back = 0) {
    const levels = ridge.texture.image.data;
    const { u, capacity } = ridge;
    const away = u.flow.value < 0.5;
    const slides = away && rising;
    const phase = ridge.phase.value;
    const shown = Math.min(Math.max(Math.round(u.rows.value), 1), ridge.capacity + 1);
    const trench = u.trench.value;
    for (let i = 0; i < points; i++) {
      const across = Math.abs(i / (points - 1) - 0.5) * 2;
      walls[i] = trench > 0 ? ease(trench * 0.3, trench, across) : 1;
    }
    drawn = 0;
    for (let k = 0; k < shown; k++) {
      // The newest history row is hidden for a moment after a cut.
      if (k === 1 && !slides && phase < EMERGE) continue;
      const depth = k === 0 ? 0 : k - 1 + phase;
      const age = Math.min(Math.max(depth / Math.max(u.rows.value - 1, 1), 0), 1);
      const far = away ? age : 1 - age;
      const z = away
        ? (k === 0 && slides ? u.spacing.value * (1 - phase) : -depth * u.spacing.value)
        : LEAD - (u.rows.value - 1 - depth) * u.spacing.value;
      const row = k === 0 ? 0 : ((ridge.newest.value - (k - 1) + capacity) % capacity) + 1;
      const from = (away ? row : 0) * points;
      const scale = away ? 1 : ease(0, LIVE_FULL, 1 - far);
      const into = k === 0 ? live : smoothed[drawn];
      for (let i = 0; i < points; i++) {
        let sum = 0;
        for (let j = 0; j < 7; j++) {
          const at = Math.min(Math.max(i + j - 3, 0), points - 1);
          sum += levels[from + at] * walls[at] * BLUR[j];
        }
        into[i] = (sum / 64) * scale;
      }
      const rise = u.peak.value * HEIGHT * ((u.depthScale.value - 1) * far + 1);
      if (k === 0 && away && apron) {
        // The apron: the live row again, further forward and sunk further, front edge first.
        for (let v = 0; v < apron; v++) {
          for (let i = 0; i < points; i++) {
            const t = Math.min((apron - v) / Math.min(into[i] * APRON_REACH + APRON_LEAST, apron - 1), 1);
            smoothed[v][i] = into[i] * (1 - t * t) ** 2;
          }
          zs[v] = z + (apron - v) * u.spacing.value;
          rises[v] = rise;
        }
        drawn = apron;
      }
      if (k === 0) smoothed[drawn].set(live);
      zs[drawn] = z;
      rises[drawn] = rise;
      drawn++;
    }
    for (let n = 0; n < drawn; n++) zs[n] -= back;
    for (let n = 0; n < drawn; n++) {
      const before = smoothed[Math.max(n - 1, 0)];
      const here = smoothed[n];
      const after = smoothed[Math.min(n + 1, drawn - 1)];
      const into = heights[n];
      const rise = rises[n];
      for (let i = 0; i < points; i++) into[i] = ((before[i] + here[i] * 2 + after[i]) / 4) * rise;
    }
  }

  // How high the surface stands at a point of the world, or null where there is none.
  function heightAt(x, z) {
    if (drawn < 2) return null;
    const along = x / ridge.WIDTH + 0.5;
    if (along < 0 || along > 1) return null;
    const first = zs[0];
    const last = zs[drawn - 1];
    if ((z - first) * (z - last) > 0) return null;
    let n = 0;
    while (n < drawn - 2 && (z - zs[n + 1]) * (zs[n + 1] - zs[n]) > 0) n++;
    const span = zs[n + 1] - zs[n];
    const t = Math.abs(span) < 1e-6 ? 0 : Math.min(Math.max((z - zs[n]) / span, 0), 1);
    const f = along * (points - 1);
    const i = Math.min(Math.floor(f), points - 2);
    const s = f - i;
    const a = heights[n][i] * (1 - s) + heights[n][i + 1] * s;
    const b = heights[n + 1][i] * (1 - s) + heights[n + 1][i + 1] * s;
    return a * (1 - t) + b * t;
  }

  // The ends of the sheet along z: the camera's end and the far one.
  const reach = () => (drawn ? [Math.max(zs[0], zs[drawn - 1]), Math.min(zs[0], zs[drawn - 1])] : [0, 0]);

  return { update, heightAt, reach, WIDTH: ridge.WIDTH };
}
