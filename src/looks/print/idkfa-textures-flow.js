// What flows in the corridor game: slime, lava and blood in their channels, slime down a wall,
// and a wall of fire. Each keeps one painted picture and shows it moved about, a step at a time
// as such games did, never smoothly. Makers give `{ texture, frame(heard) }`.
import { cells, chance, clamp, cloud, createSheet, lumps, rampOf } from './idkfa-paint.js';
import { createRelief } from './idkfa-relief.js';
import { ink } from './idkfa-palette.js';

// How often what flows takes a step, in seconds.
const STEP = 1 / 8;
// How often the fire does.
const FIRE_STEP = 1 / 12;

// Calls `move(n)` with the number of steps gone by, once for each new one that is seen.
function stepped(texture, every, move) {
  let was = -1;
  return {
    texture,
    frame(heard) {
      const n = Math.floor(Math.max(0, heard.seconds) / every);
      if (n === was) return;
      was = n;
      move(n, heard);
    },
  };
}

// A pool 64 square that swims: every pixel is read from a little to the side of where it is, by
// two slow waves, while the whole drifts.
function pool(kept) {
  const texture = { w: 64, h: 64, data: kept.data.slice() };
  const from = kept.data;
  const { data } = texture;
  const aside = new Int8Array(64);
  const along = new Int8Array(64);
  return stepped(texture, STEP, (n) => {
    for (let i = 0; i < 64; i++) {
      const a = (i / 64) * Math.PI * 2;
      aside[i] = Math.round(Math.sin(a * 2 + n * 0.42) * 2.4 + Math.sin(a - n * 0.27) * 1.6);
      along[i] = Math.round(Math.sin(a * 2 - n * 0.35) * 2.2 + Math.sin(a * 3 + n * 0.3));
    }
    const drift = n >> 2;
    for (let x = 0; x < 64; x++) {
      const down = along[x] + drift;
      for (let y = 0; y < 64; y++) data[x * 64 + y] = from[(((x + aside[y]) & 63) << 6) | ((y + down) & 63)];
    }
  });
}

function slimePicture() {
  const s = createSheet(64, 64, 'green', 0.38);
  const bend = cloud(64, 64, 4, 4, 1001, 3);
  const c = cells(64, 64, 5, 5, 1002, { bend, by: 7 });
  const r = createRelief(64, 64);
  for (let k = 0; k < r.high.length; k++) r.high[k] = -Math.sqrt(Math.min(1, c.edge[k] / 5)) * 4 + bend[k] * 6;
  r.onto(s, { light: 0.16, hollow: 0.05 });
  // A bright scum where the slow cells meet, and bubbles in some of them.
  s.all((k) => {
    s.tone[k] -= Math.min(5, c.edge[k]) * 0.03;
    if (c.edge[k] < 0.9 && bend[k] > 0.42) { s.ramp[k] = rampOf('acid'); s.tone[k] = 0.44 - c.edge[k] * 0.2; }
    if (c.edge[k] < 0.45 && bend[k] > 0.54) { s.ramp[k] = rampOf('treble'); s.tone[k] = 0.9; }
    if (c.own[k] > 0.7 && c.near[k] < 3.4) s.tone[k] = c.near[k] > 2.2 ? 0.62 : 0.22;
  });
  for (let n = 0; n < 9; n++) s.dot(Math.floor(chance(n, 0, 1003) * 64), Math.floor(chance(n, 1, 1003) * 64), 0.9, 'acid');
  return s.grit(0.02, 1004, 0).done();
}

function lavaPicture() {
  const s = createSheet(64, 64, 'fire', 0.4);
  const bend = cloud(64, 64, 4, 4, 1011, 3);
  const c = cells(64, 64, 4, 4, 1012, { bend, by: 7 });
  const small = cells(64, 64, 10, 10, 1013, { bend, by: 4 });
  const r = createRelief(64, 64);
  for (let k = 0; k < r.high.length; k++) r.high[k] = Math.min(5, c.edge[k]) * 0.9 + small.lean[k] * 0.5;
  // Plates of crust adrift on it, some of them thin enough for the heat to show through.
  s.all((k) => {
    const e = c.edge[k] - (bend[k] - 0.5) * 6;
    if (e > 2.6) {
      const thin = c.own[k] > 0.6;
      s.ramp[k] = rampOf(thin ? 'red' : 'brown');
      s.tone[k] = (thin ? 0.2 : 0.14) + (small.own[k] - 0.5) * 0.06;
      if (small.edge[k] < 0.7) { s.ramp[k] = rampOf('fire'); s.tone[k] = thin ? 0.24 : 0.1; }
    } else if (e > 1.4) s.tone[k] = 0.2;
    else if (e > 0.5) s.tone[k] = 0.46;
    else { s.ramp[k] = rampOf('bass'); s.tone[k] = e < -0.7 ? 1 : e < 0 ? 0.8 : 0.6; }
  });
  r.onto(s, { light: 0.08, hollow: 0 });
  return s.done();
}

function bloodPicture() {
  const s = createSheet(64, 64, 'red', 0.16);
  const bend = cloud(64, 64, 3, 3, 1021, 3);
  const c = cells(64, 64, 4, 5, 1022, { bend, by: 8 });
  const r = createRelief(64, 64);
  for (let k = 0; k < r.high.length; k++) r.high[k] = Math.sqrt(Math.min(1, c.edge[k] / 6)) * 4 + bend[k] * 8;
  r.onto(s, { light: 0.13, hollow: 0.04 });
  s.all((k) => { if (c.edge[k] < 0.7 && bend[k] > 0.5) s.tone[k] = 0.38; if (c.own[k] > 0.75 && c.near[k] < 2) s.tone[k] = 0.5; });
  return s.grit(0.015, 1024, 0).done();
}

export const createSlime = () => pool(slimePicture());
export const createLava = () => pool(lavaPicture());
export const createBlood = () => pool(bloodPicture());

// Slime down a wall in ropes, each falling at its own speed.
export function createSlimefall() {
  const s = createSheet(64, 128, 'green', 0.34);
  const thick = cloud(64, 128, 10, 3, 1031, 3);
  const r = createRelief(64, 128);
  const rope = lumps(64, 1, 13, 1, 1032);
  for (let x = 0; x < 64; x++) for (let y = 0; y < 128; y++) r.high[x * 128 + y] = rope[x] * 9 + thick[x * 128 + y] * 7;
  r.onto(s, { light: 0.26, hollow: 0.05 });
  s.all((k, x, y) => {
    const v = rope[x] * 0.5 + thick[k] * 0.7;
    if (v > 0.76) { s.ramp[k] = rampOf('acid'); s.tone[k] = 0.26 + (v - 0.76) * 1.6; }
    if (v > 0.82 && thick[s.at(x, y + 4)] < thick[k]) { s.ramp[k] = rampOf('treble'); s.tone[k] = 0.92; }
    if (v < 0.4) s.tone[k] -= 0.12;
  });
  const kept = s.grit(0.025, 1034, 0).done();
  const texture = { w: 64, h: 128, data: kept.data.slice() };
  // Whole turns of the picture in the same time, so that no rope ever parts from its neighbour.
  const speed = Array.from({ length: 64 }, (_, x) => 4 + Math.round(rope[x] * 3));
  return stepped(texture, STEP, (n) => {
    for (let x = 0; x < 64; x++) {
      const down = (n * speed[x]) & 127;
      const c = x * 128;
      texture.data.set(kept.data.subarray(c, c + 128 - down), c + down);
      if (down > 0) texture.data.set(kept.data.subarray(c + 128 - down, c + 128), c);
    }
  });
}

// A wall of fire. Two sheets of noise climb at different speeds and are multiplied, and the
// louder the music the higher the hot part of it stands.
export function createFirewall() {
  const w = 64;
  const h = 128;
  const slow = cloud(w, h, 5, 5, 1041, 3);
  const quick = cloud(w, h, 8, 6, 1042, 2);
  // The inks from cold to white hot, the hotter half of them lamps, so that it burns in the dark.
  const heat = new Uint8Array(256);
  for (let i = 0; i < 256; i++) {
    const v = i / 255;
    heat[i] = v < 0.3 ? ink('red', 0.02 + v * 0.7) : v < 0.56 ? ink('fire', (v - 0.3) * 1.5) : ink('bass', 0.58 + (v - 0.56) * 0.95);
  }
  // Fire burns lower between tongues of it, and the pattern comes round every 64 rows.
  const lift = Float32Array.from({ length: h }, (_, y) => 0.5 - 0.5 * Math.cos((y / 64) * Math.PI * 2));
  const a = Uint8Array.from(slow, (v) => clamp((v - 0.2) * 1.67) * 255);
  const b = Uint8Array.from(quick, (v) => clamp((v - 0.15) * 1.43) * 255);
  const texture = { w, h, data: new Uint8Array(w * h).fill(heat[60]) };
  return stepped(texture, FIRE_STEP, (n, { level }) => {
    const { data } = texture;
    const strong = 0.0058 + Math.min(1, level) * 0.0022;
    for (let x = 0; x < w; x++) {
      const c = x * h;
      const sway = (((x + (n >> 1)) & 63) * h);
      for (let y = 0; y < h; y++) {
        const v = a[c + ((y + n * 3) & 127)] * b[sway + ((y + n * 5) & 127)] * strong + lift[(y + n * 4) & 127] * 40;
        data[c + y] = heat[v > 255 ? 255 : v | 0];
      }
    }
  });
}
